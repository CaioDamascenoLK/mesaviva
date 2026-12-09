// Mesa Viva (PC): o mesmo site, mas como app. Liga o servidor dentro do próprio app,
// abre a tela do mestre e deixa os celulares da casa entrarem pelo Wi-Fi.
// As mesas ficam na pasta do usuário (não somem quando o app atualiza).
const { app, BrowserWindow, session, shell, Menu, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
let autoUpdater = null;
try { autoUpdater = require('electron-updater').autoUpdater; } catch { /* rodando sem o pacote */ }

// A música continua no compasso certo com a janela minimizada.
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

const DADOS = path.join(app.getPath('userData'), 'dados');
process.env.DADOS_DIR = DADOS;
process.env.MESAVIVA_APP = app.getVersion();
// o APK dos jogadores vem junto no instalador (o GitHub compila os dois)
const apk = path.join(process.resourcesPath || '', 'vendor', 'MesaViva.apk');
if (fs.existsSync(apk)) process.env.MESAVIVA_APK = apk;

const servidor = require('../server.js');
let win = null, porta = 0, saindo = false;
const janelas = new Set();

function novaJanela(url, opts = {}) {
  const w = new BrowserWindow({
    width: 1360, height: 860, minWidth: 380, minHeight: 500, backgroundColor: '#08070B', title: 'Mesa Viva', autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'public', 'icon-512.png'),
    webPreferences: { backgroundThrottling: false, contextIsolation: true, sandbox: true },
    ...opts
  });
  const local = u => { try { const x = new URL(u); return x.hostname === 'localhost' && +x.port === porta; } catch { return false; } };
  // links de fora abrem no navegador; links da própria mesa (ex.: tela de transmissão) numa janela nova do app
  w.webContents.setWindowOpenHandler(({ url: u }) => {
    if (local(u)) { novaJanela(u); return { action: 'deny' }; }
    if (/^https?:/.test(u)) shell.openExternal(u);
    return { action: 'deny' };
  });
  w.webContents.on('will-navigate', (ev, u) => { if (!local(u)) { ev.preventDefault(); if (/^https?:/.test(u)) shell.openExternal(u); } });
  w.loadURL(url);
  janelas.add(w); w.on('closed', () => janelas.delete(w));
  return w;
}

function menu() {
  const base = () => `http://localhost:${porta}/`;
  const atual = () => (BrowserWindow.getFocusedWindow() || win);
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Mesa', submenu: [
      { label: 'Início', accelerator: 'CmdOrCtrl+H', click: () => atual() && atual().loadURL(base()) },
      { label: 'Abrir a tela de transmissão numa janela', accelerator: 'CmdOrCtrl+T', click: () => {
        const w = atual(); const h = w ? new URL(w.webContents.getURL()).hash : '';
        const m = /#(?:mesa|tela)-([A-Z0-9]{4,8})/.exec(h);
        novaJanela(base() + (m ? '#tela-' + m[1] : ''), { width: 1280, height: 760 });
      } },
      { type: 'separator' },
      { label: 'Abrir a pasta das mesas', click: () => shell.openPath(DADOS) },
      { type: 'separator' },
      { label: 'Sair', role: 'quit' }
    ] },
    { label: 'Ver', submenu: [
      { role: 'reload', label: 'Recarregar' }, { role: 'togglefullscreen', label: 'Tela cheia' },
      { role: 'zoomIn', label: 'Aumentar' }, { role: 'zoomOut', label: 'Diminuir' }, { role: 'resetZoom', label: 'Tamanho normal' },
      { type: 'separator' }, { role: 'toggleDevTools', label: 'Ferramentas de desenvolvedor' }
    ] },
    { label: 'Ajuda', submenu: [
      { label: 'Procurar atualização', click: () => procurarAtualizacao(true) },
      { label: 'Página do projeto', click: () => shell.openExternal('https://github.com/CaioDamascenoLK/mesaviva') },
      { label: 'Versão ' + app.getVersion(), enabled: false }
    ] }
  ]));
}

let avisarAtualizacao = false;
function procurarAtualizacao(manual) {
  if (!autoUpdater || !app.isPackaged) { if (manual) dialog.showMessageBox(win, { message: 'Atualização automática só funciona no app instalado.' }); return; }
  avisarAtualizacao = !!manual;
  autoUpdater.checkForUpdates().catch(e => { if (manual) dialog.showMessageBox(win, { type: 'warning', message: 'Não consegui procurar atualização.', detail: String(e.message || e) }); });
}
function configurarAtualizacao() {
  if (!autoUpdater || !app.isPackaged) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-not-available', () => { if (avisarAtualizacao) dialog.showMessageBox(win, { message: 'Você já está na versão mais nova (' + app.getVersion() + ').' }); avisarAtualizacao = false; });
  autoUpdater.on('update-downloaded', async i => {
    const r = await dialog.showMessageBox(win, {
      type: 'info', buttons: ['Reiniciar agora', 'Depois'], defaultId: 1, cancelId: 1,
      message: 'A versão ' + i.version + ' da Mesa Viva está pronta.',
      detail: 'Se reiniciar agora, os jogadores reconectam sozinhos em alguns segundos. Se deixar pra depois, ela instala quando você fechar o app.'
    });
    if (r.response === 0) { saindo = true; servidor.salvarAgora(); autoUpdater.quitAndInstall(true, true); }
  });
  autoUpdater.on('error', () => {});
  procurarAtualizacao(false);
  setInterval(() => procurarAtualizacao(false), 6 * 3600 * 1000);
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

app.whenReady().then(async () => {
  // teclado MIDI do mestre
  const ok = new Set(['midi', 'midiSysex', 'clipboard-sanitized-write', 'fullscreen', 'notifications']);
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(ok.has(perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => ok.has(perm));
  try { porta = await servidor.iniciar(Number(process.env.PORT) || 3000, { tentativas: 20 }); }
  catch (e) { dialog.showErrorBox('Mesa Viva', 'Não consegui ligar o servidor da mesa: ' + e.message); app.quit(); return; }
  menu();
  win = novaJanela(`http://localhost:${porta}/`);
  win.on('close', async ev => {
    if (saindo || janelas.size > 1) return;
    ev.preventDefault();
    const r = await dialog.showMessageBox(win, {
      type: 'question', buttons: ['Fechar', 'Minimizar', 'Cancelar'], defaultId: 0, cancelId: 2,
      message: 'Fechar a Mesa Viva?', detail: 'A mesa fica salva, mas os jogadores perdem a conexão até você abrir de novo.'
    });
    if (r.response === 0) { saindo = true; app.quit(); }
    else if (r.response === 1) win.minimize();
  });
  win.on('closed', () => { win = null; });
  configurarAtualizacao();
});
app.on('before-quit', () => { saindo = true; try { servidor.salvarAgora(); } catch { } });
app.on('window-all-closed', () => app.quit());
