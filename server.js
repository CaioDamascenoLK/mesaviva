'use strict';
/*
 * Mesa Viva — servidor.
 * Node.js puro, sem dependências: `node server.js`.
 * Serve o site (pasta public), recebe ações por POST /api/acao
 * e manda as mudanças ao vivo por Server-Sent Events em /api/eventos.
 * Cada mesa fica salva em dados/<CODIGO>.json.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const PORT = Number(process.env.PORT) || 3000;
const DADOS = process.env.DADOS_DIR || path.join(__dirname, 'dados');
const PUBLICO = path.join(__dirname, 'public');
const MAX_CORPO = 3 * 1024 * 1024;
const MAX_IMG_BYTES = 1900000;
const MAX_IMGS_MESA = 200;
const MAX_ROLAGENS = 150;
const MAX_MESAS = 1000;
const RX_IMG = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const RX_CODE = /^[A-Z0-9]{4,8}$/;
const RX_ID = /^[a-z0-9]{6,64}$/;
const SISTEMAS = ['dnd5e', 'op', 'classico', 'custom'];
const ESTADOS = ['normal', 'abalado', 'ferido', 'morrendo', 'enlouquecendo'];
const EFEITOS = ['glitch', 'tremor', 'apagao', 'sangue', 'susto', 'trovao', 'batidas', 'sussurro', 'vidro', 'tiro',
  'olhos', 'vulto', 'respingo', 'distorcao', 'flash', 'explosao', 'sino', 'passos', 'rangido', 'respiracao', 'inverter', 'mensagem'];
const AMBIENTES = ['chuva', 'tempestade', 'neve', 'neblina', 'coracao', 'brasas', 'estatica', 'luz', 'sangue', 'escuro', 'paranoia',
  'vento', 'cinzas', 'espiritos', 'aurora', 'fogo', 'submerso', 'vhs', 'relogio', 'grilos', 'olhos'];
const FILTROS = ['normal', 'frio', 'quente', 'sepia', 'pb', 'sangue', 'paranormal', 'noturna', 'vhs'];
const SUSPENSES = ['auto', 'rapido', 'normal', 'tenso', 'dramatico'];
const FORMAS = ['pentagrama', 'pentagrama-inv', 'hexagrama', 'heptagrama', 'octograma', 'eneagrama', 'triangulo', 'quadrados', 'nenhuma'];
const TEXTOS_SIG = ['glifos', 'runas', 'nome', 'custom', 'nenhum'];
const RX_COR = /^#[0-9a-fA-F]{6}$/;
const MAX_AUDIO_BYTES = 40 * 1024 * 1024;
const MAX_FAIXAS = 60;
const MIME_AUDIO = { mp3: 'audio/mpeg', ogg: 'audio/ogg', flac: 'audio/flac', wav: 'audio/wav', m4a: 'audio/mp4', webm: 'audio/webm', aac: 'audio/aac', mid: 'audio/midi' };
const CLIMAS_MUS = ['exploracao', 'misterio', 'tensao', 'combate', 'horror', 'taverna', 'nordico', 'descanso'];
const INSTRUMENTOS = ['acoustic_grand_piano', 'cello', 'contrabass', 'viola', 'violin', 'tremolo_strings', 'pizzicato_strings', 'string_ensemble_1',
  'choir_aahs', 'voice_oohs', 'timpani', 'taiko_drum', 'orchestral_harp', 'french_horn', 'trombone', 'flute', 'oboe', 'acoustic_guitar_nylon',
  'fiddle', 'celesta', 'music_box', 'pad_2_warm', 'church_organ'];
const TIPOS_NPC = ['inimigo', 'npc', 'aliado'];
const VIDA_MODOS = ['barra', 'numeros', 'oculta'];
const RX_ARQ_IMG = /^[a-f0-9]{8,40}\.(jpg|png|webp)$/;

fs.mkdirSync(DADOS, { recursive: true });

/* ---------- utilidades ---------- */
const hash = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const segredo = (n = 18) => crypto.randomBytes(n).toString('hex');
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const PROIBIDAS = new Set(['__proto__', 'constructor', 'prototype']);
function deepMerge(a, b) {
  if (b === undefined) return a;
  if (!isObj(a) || !isObj(b)) return b;
  const o = { ...a };
  for (const k of Object.keys(b)) { if (!PROIBIDAS.has(k)) o[k] = deepMerge(a[k], b[k]); }
  return o;
}
function limpaJSON(v, prof = 0) {
  if (prof > 8) return null;
  if (Array.isArray(v)) return v.slice(0, 200).map(x => limpaJSON(x, prof + 1));
  if (isObj(v)) { const o = {}; for (const k of Object.keys(v)) if (!PROIBIDAS.has(k)) o[k.slice(0, 60)] = limpaJSON(v[k], prof + 1); return o; }
  if (typeof v === 'string') return v.slice(0, 20000);
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'boolean' || v === null) return v;
  return null;
}
const tamanho = o => Buffer.byteLength(JSON.stringify(o));
const texto = (v, max) => String(v ?? '').slice(0, max);
const inteiro = (v, min, max, pad = 0) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : pad; };
function erro(status, msg) { const e = new Error(msg); e.status = status; return e; }
function gerarCodigo() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let t = 0; t < 50; t++) {
    let c = ''; for (let i = 0; i < 5; i++) c += A[crypto.randomInt(A.length)];
    if (!mesas.has(c)) return c;
  }
  throw erro(500, 'Não consegui gerar um código livre.');
}

/* ---------- armazenamento ---------- */
const PALCO_PAD = () => ({
  camadas: { titulo: true, pcs: true, npcs: true, ini: true, mapa: true, pista: true, dados: true, clima: true, turno: true },
  pcsPos: 'baixo', pcsTam: 'm', pcsEstilo: 'cards', chefePos: 'centro', filtro: 'normal',
  ocultos: [], foco: null, letreiro: null, cartela: null, cortina: null, limpa: false,
  suspense: { padrao: 'auto', segurar: false }, pos: {}
});
// elementos da transmissão que o mestre pode arrastar (além de cada ficha 'f:' e NPC 'n:')
const MOVEIS = ['titulo', 'ini', 'chefe', 'letreiro', 'pista', 'dados', 'mapa'];
function normPalco(p) {
  const d = PALCO_PAD(); p = isObj(p) ? p : {};
  const o = { ...d, ...p };
  o.camadas = { ...d.camadas, ...(isObj(p.camadas) ? p.camadas : {}) };
  o.suspense = { ...d.suspense, ...(isObj(p.suspense) ? p.suspense : {}) };
  if (!Array.isArray(o.ocultos)) o.ocultos = [];
  o.pos = isObj(p.pos) ? p.pos : {};
  return o;
}
const CHEFE_PAD = () => ({
  ativo: false, titulo: '', forma: 'pentagrama', aneis: 2, textoTipo: 'glifos', texto: '', cor: '#c8152f', cor2: '#8e6cff',
  vel: 3, sentido: 1, tam: 100, brilho: 6, pulsar: true, instavel: false, pontos: true, img: null, arte: null,
  musica: null, somEntrada: 'rugido', fase2Pct: 50, fase2Frase: '', derrotaFrase: '', autoDerrota: true
});
function garante(m) {
  m.palco = normPalco(m.palco);
  if (!Array.isArray(m.faixas)) m.faixas = [];
  if (m.trilha === undefined) m.trilha = null;
  if (!Array.isArray(m.ambSons)) m.ambSons = [];
  if (!isObj(m.vol)) m.vol = { musica: 0.8, amb: 0.6, efeitos: 1 };
  if (m.chefe === undefined) m.chefe = null;
  if (m.proc === undefined) m.proc = null;
  if (!Array.isArray(m.momentos)) m.momentos = [];
  if (!Array.isArray(m.cenas)) m.cenas = [];
  if (m.cenaAtiva === undefined) m.cenaAtiva = null;
  if (!isObj(m.npcs)) m.npcs = {};
  if (!isObj(m.pos)) m.pos = {};
  return m;
}
const dirImg = code => path.join(DADOS, 'img', code);
const urlOk = (m, u) => typeof u === 'string' && u.startsWith('/img/' + m.code + '/') && RX_ARQ_IMG.test(u.slice(m.code.length + 6));
function salvaImagem(m, dataUrl, max = MAX_IMG_BYTES) {
  const mm = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!mm) throw erro(400, 'Imagem em formato estranho.');
  const buf = Buffer.from(mm[2], 'base64');
  if (buf.length > max) throw erro(413, 'Imagem grande demais.');
  const dir = dirImg(m.code);
  fs.mkdirSync(dir, { recursive: true });
  if (fs.readdirSync(dir).length >= MAX_IMGS_MESA) throw erro(400, 'Esta mesa já tem imagens demais. Apague cenas ou NPCs que não usa.');
  const nome = segredo(10) + '.' + (mm[1] === 'jpeg' ? 'jpg' : mm[1]);
  fs.writeFileSync(path.join(dir, nome), buf);
  return '/img/' + m.code + '/' + nome;
}
function apagaImagem(m, url) {
  if (!urlOk(m, url)) return;
  if (m.cenas.some(c => c.img === url) || Object.values(m.npcs).some(n => n.img === url || (n.chefe && (n.chefe.img === url || n.chefe.arte === url)))) return;
  if (Object.values(m.retratos).some(r => r && Object.values(r).includes(url))) return;
  try { fs.unlinkSync(path.join(dirImg(m.code), path.basename(url))); } catch {}
}
const dirAudio = code => path.join(DADOS, 'audio', code);
const urlAudioOk = (m, u) => typeof u === 'string' && u.startsWith('/audio/' + m.code + '/') && /^[a-f0-9]{8,40}\.(mp3|ogg|flac|wav|m4a|webm|aac|mid)$/.test(u.slice(m.code.length + 8));
function tipoAudio(b) {
  if (!b || b.length < 12) return null;
  const s4 = b.toString('latin1', 0, 4);
  if (b.toString('latin1', 0, 3) === 'ID3') return 'mp3';
  if (s4 === 'OggS') return 'ogg';
  if (s4 === 'MThd') return 'mid';
  if (s4 === 'fLaC') return 'flac';
  if (s4 === 'RIFF' && b.toString('latin1', 8, 12) === 'WAVE') return 'wav';
  if (b.toString('latin1', 4, 8) === 'ftyp') return 'm4a';
  if (b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3) return 'webm';
  if (b[0] === 0xFF && (b[1] & 0xE0) === 0xE0) return (b[1] & 0x06) === 0 ? 'aac' : 'mp3';
  return null;
}
function apagaAudio(m, url) {
  if (!urlAudioOk(m, url) || m.faixas.some(f => f.url === url)) return;
  try { fs.unlinkSync(path.join(dirAudio(m.code), path.basename(url))); } catch {}
}
const mesas = new Map();
for (const f of fs.readdirSync(DADOS)) {
  if (!/^[A-Z0-9]{4,8}\.json$/.test(f)) continue;
  try { const m = JSON.parse(fs.readFileSync(path.join(DADOS, f), 'utf8')); if (m && m.code) mesas.set(m.code, garante(m)); }
  catch (e) { console.warn('Não consegui ler', f, '-', e.message); }
}
const sujas = new Set();
let salvarT = null;
function marcar(m) { m.atualizadoEm = Date.now(); sujas.add(m.code); clearTimeout(salvarT); salvarT = setTimeout(salvar, 1000); }
function salvar() {
  for (const code of sujas) {
    const m = mesas.get(code); if (!m) continue;
    const alvo = path.join(DADOS, code + '.json'), tmp = alvo + '.tmp';
    try { fs.writeFileSync(tmp, JSON.stringify(m)); fs.renameSync(tmp, alvo); }
    catch (e) { console.error('Erro ao salvar', code, '-', e.message); }
  }
  sujas.clear();
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { salvar(); process.exit(0); });

/* ---------- quem é quem ---------- */
const ehMestre = (m, chave) => !!chave && hash(chave) === m.mestreHash;
function contexto(m, id, chave, chaveMestre) {
  id = RX_ID.test(String(id || '')) ? String(id) : null;
  chave = typeof chave === 'string' && chave.length >= 16 ? chave.slice(0, 128) : null;
  let dono = false;
  if (id && chave) {
    if (!m.chaves[id]) { m.chaves[id] = hash(chave); marcar(m); }
    dono = m.chaves[id] === hash(chave);
  }
  return { id, dono, mestre: ehMestre(m, chaveMestre) };
}

/* ---------- o que cada um pode ver ---------- */
function mesaPublica(m, mestre) {
  let pedido = m.pedido;
  if (pedido && !mestre && !pedido.mostrarDt) pedido = { ...pedido, dt: null };
  let chefe = null;
  if (m.chefe) { const { trilhaAntes: _t, ...ch } = m.chefe; chefe = ch; }
  return {
    code: m.code, nome: m.nome, sistema: m.sistema, custom: m.custom, criadoEm: m.criadoEm, pedido, iniciativa: m.iniciativa,
    efeito: m.efeito, ambiente: m.ambiente || null, palco: m.palco, trilha: m.trilha, proc: m.proc, ambSons: m.ambSons, vol: m.vol, chefe,
    faixas: mestre ? m.faixas : m.faixas.map(({ nome: _n, ...f }) => f),
    momentos: mestre ? m.momentos : undefined, agora: Date.now()
  };
}
function rolagemPara(r, mestre) {
  if (mestre) return r;
  if (r.oculta) return { id: r.id, ts: r.ts, autorId: r.autorId, quem: r.quem, oculta: true, suspense: 'normal' };
  let o = r;
  if (r.segurada) o = { ...r, grupos: r.grupos.map(g => ({ ...g, v: null, kept: null })), total: null, sucesso: null, alvo: null };
  if (r.pedidoId && !r.dtVisivel) o = { ...o, dt: null, sucesso: null, alvo: r.modo === 'abaixo' ? null : o.alvo };
  return o;
}
function paraAlvo(c, alvo) {
  if (alvo === 'todos') return true;
  if (alvo === 'tela') return !!c.tela;
  if (alvo === 'celulares') return !c.tela;
  return !c.tela && c.id === alvo;
}
const alvoValido = (m, a) => ['todos', 'tela', 'celulares'].includes(a) ? a : (m.fichas[texto(a, 64)] ? texto(a, 64) : 'todos');
const entExiste = (m, e) => typeof e === 'string' && (e.startsWith('f:') ? !!m.fichas[e.slice(2)] : e.startsWith('n:') ? !!m.npcs[e.slice(2)] : false);

function npcsPara(m, mestre) {
  const o = {};
  for (const n of Object.values(m.npcs)) {
    if (mestre) { o[n.id] = n; continue; }
    if (!n.visivel) continue;
    const { notas: _n, pv, ...r } = n;
    r.caido = !!pv && pv.a <= 0;
    if (r.chefe) { const { fase2Frase: _a, derrotaFrase: _b, musica: _c, somEntrada: se, ...cs } = r.chefe; cs.somEntrada = se === 'rugido' || se === 'nenhum' ? se : 'faixa'; r.chefe = cs; }
    if (n.vida === 'numeros') r.pv = pv;
    else if (n.vida === 'barra') r.pct = pv && pv.m > 0 ? Math.max(0, Math.min(100, Math.round(pv.a / pv.m * 20) * 5)) : 100;
    o[n.id] = r;
  }
  return o;
}
function posPara(m, mestre) {
  if (mestre) return m.pos;
  const o = {};
  for (const [c, ents] of Object.entries(m.pos)) {
    o[c] = {};
    for (const [e, p] of Object.entries(ents)) {
      if (e.startsWith('n:')) { const n = m.npcs[e.slice(2)]; if (!n || !n.visivel) continue; }
      o[c][e] = p;
    }
  }
  return o;
}
const posVisivel = (m, ent, mestre) => mestre || !ent.startsWith('n:') || !!(m.npcs[ent.slice(2)] || {}).visivel;
function difundirCenas(m) { difundir(m, { tipo: 'cenas', cenas: m.cenas, cenaAtiva: m.cenaAtiva }); }
function difundirMesa(m) { difundir(m, c => ({ tipo: 'mesa', mesa: mesaPublica(m, c.mestre) })); }
function difundirNpcs(m) { difundir(m, c => ({ tipo: 'npcs', npcs: npcsPara(m, c.mestre), pos: posPara(m, c.mestre) })); }

/* ---------- conexões ao vivo ---------- */
const conexoes = new Map(); // code -> Set de {res, id, mestre, dono}
function enviar(c, obj) { try { c.res.write('data: ' + JSON.stringify(obj) + '\n\n'); } catch {} }
function difundir(m, fn) { const set = conexoes.get(m.code); if (!set) return; for (const c of set) { const o = typeof fn === 'function' ? fn(c) : fn; if (o) enviar(c, o); } }
function online(m) { const set = conexoes.get(m.code); return [...new Set([...(set || [])].map(c => c.id).filter(Boolean))]; }
function estadoCompleto(m, c) {
  return {
    tipo: 'estado', mesa: mesaPublica(m, c.mestre), souMestre: c.mestre,
    fichas: m.fichas, retratos: m.retratos, pista: m.pista, online: online(m),
    cenas: m.cenas, cenaAtiva: m.cenaAtiva, npcs: npcsPara(m, c.mestre), pos: posPara(m, c.mestre),
    rolagens: m.rolagens.slice(-60).map(r => rolagemPara(r, c.mestre)),
    nota: c.dono ? (m.notas[c.id] || '') : null
  };
}
function abrirEventos(req, res, url) {
  const code = String(url.searchParams.get('mesa') || '').toUpperCase();
  const m = mesas.get(code);
  if (!m) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('Mesa não encontrada'); }
  const ctx = contexto(m, url.searchParams.get('id'), url.searchParams.get('chave'), url.searchParams.get('mestre'));
  res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' });
  res.write('retry: 3000\n\n');
  const c = { res, ...ctx, tela: url.searchParams.get('modo') === 'tela' };
  if (!conexoes.has(code)) conexoes.set(code, new Set());
  conexoes.get(code).add(c);
  enviar(c, estadoCompleto(m, c));
  difundir(m, { tipo: 'online', ids: online(m) });
  const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 20000);
  req.on('close', () => {
    clearInterval(ping);
    const set = conexoes.get(code); if (set) { set.delete(c); if (!set.size) conexoes.delete(code); }
    difundir(m, { tipo: 'online', ids: online(m) });
  });
}

/* ---------- dados ---------- */
function rolarDados({ n, faces, keep, keepN }) {
  const v = Array.from({ length: n }, () => crypto.randomInt(1, faces + 1));
  const kept = v.map(() => !keep);
  if (keep) v.map((x, i) => i).sort((a, b) => keep === 'h' ? v[b] - v[a] : v[a] - v[b]).slice(0, keepN || 1).forEach(i => { kept[i] = true; });
  return { v, kept, soma: v.reduce((s, x, i) => s + (kept[i] ? x : 0), 0) };
}
function chanceDe(g, bonus, modo, alvo, dt) {
  if (!g || (g.keep && (g.keepN || 1) !== 1) || (!g.keep && g.n * g.faces > 600) || g.faces > 1000) return null;
  let dist;
  if (g.keep) {
    dist = new Map();
    for (let k = 1; k <= g.faces; k++) dist.set(k, g.keep === 'h' ? (k / g.faces) ** g.n - ((k - 1) / g.faces) ** g.n : ((g.faces - k + 1) / g.faces) ** g.n - ((g.faces - k) / g.faces) ** g.n);
  } else {
    dist = new Map([[0, 1]]);
    for (let i = 0; i < g.n; i++) { const nd = new Map(); for (const [s, p] of dist) for (let f = 1; f <= g.faces; f++) nd.set(s + f, (nd.get(s + f) || 0) + p / g.faces); dist = nd; }
  }
  let c = 0;
  for (const [v, p] of dist) if (modo === 'abaixo' ? v <= alvo : v + bonus >= dt) c += p;
  return c;
}
function vidaZerada(f) {
  const r = (f && f.rec) || {}, k = r.PV ? 'PV' : Object.keys(r)[0];
  return !!k && isObj(r[k]) && Number(r[k].a) <= 0;
}
function rolar(m, ctx, d) {
  const grupos = (Array.isArray(d.grupos) ? d.grupos : []).slice(0, 10).map(g => {
    const n = inteiro(g && g.n, 1, 100, 1), faces = inteiro(g && g.faces, 2, 1000, 20);
    let keep = g && (g.keep === 'h' || g.keep === 'l') ? g.keep : null, keepN = keep ? inteiro(g.keepN, 1, 99, 1) : null;
    if (keep && keepN >= n) { keep = null; keepN = null; }
    return { n, faces, keep, keepN, sign: g && g.sign < 0 ? -1 : 1 };
  });
  if (!grupos.length) throw erro(400, 'Rolagem vazia.');
  const modo = ['soma', 'abaixo', 'livre'].includes(d.modo) ? d.modo : 'livre';
  const bonus = modo === 'abaixo' ? 0 : inteiro(d.bonus, -1000, 1000, 0);
  const rs = grupos.map(g => ({ ...g, ...rolarDados(g) }));
  const soma = rs.reduce((s, g) => s + g.sign * g.soma, 0);
  const total = modo === 'abaixo' ? soma : soma + bonus;
  let dt = null, sucesso = null, alvo = null, dtVisivel = true, pedidoId = null;
  const p = m.pedido;
  if (d.pedidoId && p && p.id === d.pedidoId) { pedidoId = p.id; dt = inteiro(p.dt, -1000, 1000, 0); dtVisivel = !!p.mostrarDt; }
  if (modo === 'abaixo') { alvo = inteiro(d.alvo, -10000, 10000, 0) + (dt || 0); sucesso = total <= alvo; }
  else if (dt != null) sucesso = total >= dt;
  const oculta = !!(d.oculta && ctx.mestre), pal = m.palco.suspense;
  let nivel = pedidoId ? (p.suspense || 'auto') : (ctx.mestre && SUSPENSES.includes(d.suspense) ? d.suspense : pal.padrao);
  if (nivel === 'auto') {
    // o nível vem da chance de passar (antes do resultado), pra não entregar nada
    let k = 1;
    if (pedidoId && grupos.length === 1 && (dt != null || modo === 'abaixo')) {
      const ch = chanceDe(grupos[0], bonus, modo, alvo, dt);
      if (ch != null && ch > 0.2 && ch < 0.8) k = 2;
    }
    if (m.chefe && !m.chefe.derrotado && (pedidoId || ctx.mestre)) k = Math.min(3, k + 1);
    if (vidaZerada(m.fichas[ctx.id])) k = 3;
    nivel = ['rapido', 'normal', 'tenso', 'dramatico'][k];
  }
  if (oculta) nivel = 'normal';
  const segurada = !oculta && (pedidoId ? !!p.segurar : (!!pal.segurar || !!(ctx.mestre && d.segurar)));
  return {
    id: segredo(8), ts: Date.now(), autorId: ctx.id, quem: texto(d.quem, 60) || 'Alguém', rotulo: texto(d.rotulo, 90) || 'Rolagem',
    grupos: rs.map(({ soma: _s, ...g }) => g), bonus, total, modo, alvo, dt, dtVisivel, sucesso, pedidoId,
    oculta, extra: d.extra ? texto(d.extra, 40) : null, suspense: nivel, segurada
  };
}

/* ---------- limpeza do que chega ---------- */
function limpaCustom(c) {
  if (!isObj(c)) return null;
  const lista = (a, max) => (Array.isArray(a) ? a : []).map(x => texto(x, 24).replace(/\./g, '').trim()).filter(Boolean).slice(0, max);
  return {
    nome: texto(c.nome, 40) || 'Sistema próprio',
    dado: ['d20', 'd100', 'd12', 'd10', 'd6', '2d6', '3d6'].includes(c.dado) ? c.dado : 'd20',
    modo: c.modo === 'abaixo' ? 'abaixo' : 'soma',
    atributos: lista(c.atributos, 16), recursos: lista(c.recursos, 6)
  };
}
function limpaPedido(p) {
  if (!isObj(p)) return null;
  return { id: texto(p.id, 40), testeId: texto(p.testeId, 60), nome: texto(p.nome, 80), dt: inteiro(p.dt, -1000, 1000, 15), mostrarDt: !!p.mostrarDt, alvo: texto(p.alvo, 64) || 'todos', vant: ['normal', 'vant', 'desv'].includes(p.vant) ? p.vant : 'normal', suspense: SUSPENSES.includes(p.suspense) ? p.suspense : 'auto', segurar: !!p.segurar, ts: Date.now() };
}
function limpaChefe(m, c, atual) {
  const o = { ...CHEFE_PAD(), ...(isObj(atual) ? atual : {}) };
  if (!isObj(c)) return o;
  if ('ativo' in c) o.ativo = !!c.ativo;
  if ('titulo' in c) o.titulo = texto(c.titulo, 60);
  if (FORMAS.includes(c.forma)) o.forma = c.forma;
  if ('aneis' in c) o.aneis = inteiro(c.aneis, 0, 3, 2);
  if (TEXTOS_SIG.includes(c.textoTipo)) o.textoTipo = c.textoTipo;
  if ('texto' in c) o.texto = texto(c.texto, 80);
  if (RX_COR.test(c.cor || '')) o.cor = c.cor;
  if (RX_COR.test(c.cor2 || '')) o.cor2 = c.cor2;
  if ('vel' in c) o.vel = inteiro(c.vel, 0, 10, 3);
  if ('sentido' in c) o.sentido = Number(c.sentido) === -1 ? -1 : 1;
  if ('tam' in c) o.tam = inteiro(c.tam, 50, 160, 100);
  if ('brilho' in c) o.brilho = inteiro(c.brilho, 0, 10, 6);
  for (const k of ['pulsar', 'instavel', 'pontos', 'autoDerrota']) if (k in c) o[k] = !!c[k];
  for (const k of ['img', 'arte']) if (k in c) o[k] = c[k] === null ? null : (urlOk(m, c[k]) ? c[k] : o[k]);
  if ('musica' in c) o.musica = c.musica && m.faixas.some(f => f.id === c.musica) ? c.musica : null;
  if ('somEntrada' in c) o.somEntrada = ['rugido', 'nenhum'].includes(c.somEntrada) ? c.somEntrada : (m.faixas.some(f => f.id === c.somEntrada) ? c.somEntrada : 'rugido');
  if ('fase2Pct' in c) o.fase2Pct = inteiro(c.fase2Pct, 0, 95, 50);
  if ('fase2Frase' in c) o.fase2Frase = texto(c.fase2Frase, 80);
  if ('derrotaFrase' in c) o.derrotaFrase = texto(c.derrotaFrase, 60);
  return o;
}
function faseChefe(m, n) { m.chefe.fase = 2; m.chefe.tsFase = Date.now(); m.chefe.frase = (n && n.chefe && n.chefe.fase2Frase) || ''; }
function derrotaChefe(m, n) {
  m.chefe.derrotado = true; m.chefe.tsDerrota = Date.now(); m.chefe.frase = (n && n.chefe && n.chefe.derrotaFrase) || '';
  if (m.trilha && n && n.chefe && m.trilha.faixa === n.chefe.musica) m.trilha = null;
}
function limpaIni(i) {
  if (!isObj(i)) return { lista: [], turno: 0, rodada: 1 };
  const lista = (Array.isArray(i.lista) ? i.lista : []).slice(0, 40).map(x => ({ id: texto(x && x.id, 64), nome: texto(x && x.nome, 40), valor: inteiro(x && x.valor, -999, 999, 0), bonus: inteiro(x && x.bonus, -99, 99, 0), fichaId: x && x.fichaId ? texto(x.fichaId, 64) : null }));
  return { lista, turno: inteiro(i.turno, 0, Math.max(0, lista.length - 1), 0), rodada: inteiro(i.rodada, 1, 9999, 1) };
}

/* ---------- ações ---------- */
function soMestre(ctx) { if (!ctx.mestre) throw erro(403, 'Só o mestre pode fazer isso.'); }
function podeFicha(ctx, uid) { if (!(ctx.mestre || (ctx.dono && ctx.id === uid))) throw erro(403, 'Só o dono da ficha ou o mestre podem mudar isso.'); }
const ACOES = {
  'ficha.criar'(m, ctx, d) {
    if (!ctx.dono) throw erro(403, 'Não reconheci este aparelho. Recarregue a página.');
    if (m.fichas[ctx.id]) return { ok: true };
    if (Object.keys(m.fichas).length >= 30) throw erro(400, 'Esta mesa já tem personagens demais.');
    const f = limpaJSON(isObj(d.ficha) ? d.ficha : {});
    f.donoId = ctx.id; f.criadoEm = Date.now(); f.nome = texto(f.nome, 60) || 'Sem nome';
    if (tamanho(f) > 64000) throw erro(413, 'A ficha ficou grande demais.');
    m.fichas[ctx.id] = f; marcar(m);
    difundir(m, { tipo: 'ficha', uid: ctx.id, ficha: f });
    return { ok: true };
  },
  'ficha.patch'(m, ctx, d) {
    const uid = texto(d.uid, 64);
    if (!m.fichas[uid]) throw erro(404, 'Essa ficha não existe mais.');
    podeFicha(ctx, uid);
    if (!isObj(d.patch)) throw erro(400, 'Nada para mudar.');
    const { donoId: _a, criadoEm: _b, ...p } = limpaJSON(d.patch);
    const nova = deepMerge(m.fichas[uid], p);
    if (tamanho(nova) > 64000) throw erro(413, 'A ficha ficou grande demais.');
    m.fichas[uid] = nova; marcar(m);
    difundir(m, { tipo: 'ficha', uid, ficha: nova });
    return { ok: true };
  },
  'ficha.remover'(m, ctx, d) {
    const uid = texto(d.uid, 64);
    podeFicha(ctx, uid);
    const fotos = Object.values(m.retratos[uid] || {});
    delete m.fichas[uid]; delete m.retratos[uid];
    fotos.forEach(u => apagaImagem(m, u));
    for (const c of Object.values(m.pos)) delete c['f:' + uid];
    if (m.palco.foco && m.palco.foco.ent === 'f:' + uid) m.palco.foco = null;
    m.palco.ocultos = m.palco.ocultos.filter(e => e !== 'f:' + uid);
    delete m.palco.pos['f:' + uid];
    marcar(m);
    difundirMesa(m);
    difundir(m, { tipo: 'ficha', uid, ficha: null });
    difundirNpcs(m);
    difundir(m, { tipo: 'retrato', uid, r: null });
    return { ok: true };
  },
  'retrato'(m, ctx, d) {
    const uid = d.uid ? texto(d.uid, 64) : ctx.id;
    podeFicha(ctx, uid);
    if (!ESTADOS.includes(d.estado)) throw erro(400, 'Estado de retrato desconhecido.');
    const atual = (m.retratos[uid] || {})[d.estado];
    const novo = d.img == null ? null : salvaImagem(m, String(d.img), 160000);
    m.retratos[uid] = { ...(m.retratos[uid] || {}), [d.estado]: novo };
    apagaImagem(m, atual);
    marcar(m);
    difundir(m, { tipo: 'retrato', uid, r: m.retratos[uid] });
    return { ok: true };
  },
  'rolar'(m, ctx, d) {
    if (!ctx.dono && !ctx.mestre) throw erro(403, 'Não reconheci este aparelho. Recarregue a página.');
    const r = rolar(m, ctx, d);
    m.rolagens.push(r);
    if (m.rolagens.length > MAX_ROLAGENS) m.rolagens.splice(0, m.rolagens.length - MAX_ROLAGENS);
    marcar(m);
    difundir(m, c => ({ tipo: 'rolagem', r: rolagemPara(r, c.mestre) }));
    return { r: rolagemPara(r, ctx.mestre) };
  },
  'nota'(m, ctx, d) {
    if (!ctx.dono) throw erro(403, 'Não reconheci este aparelho. Recarregue a página.');
    m.notas[ctx.id] = texto(d.texto, 50000); marcar(m);
    return { ok: true };
  },
  'mesa.patch'(m, ctx, d) {
    soMestre(ctx);
    const p = isObj(d.patch) ? d.patch : {};
    if ('nome' in p) m.nome = texto(p.nome, 60) || 'Mesa sem nome';
    if ('sistema' in p && SISTEMAS.includes(p.sistema)) m.sistema = p.sistema;
    if ('custom' in p) m.custom = limpaCustom(p.custom);
    if ('pedido' in p) m.pedido = limpaPedido(p.pedido);
    if ('iniciativa' in p) m.iniciativa = limpaIni(p.iniciativa);
    if ('ambiente' in p) {
      const a = isObj(p.ambiente) ? p.ambiente : {};
      const lista = [...new Set((Array.isArray(a.lista) ? a.lista : []).filter(x => AMBIENTES.includes(x)))].slice(0, 6);
      m.ambiente = lista.length ? { lista, intensidade: inteiro(a.intensidade, 1, 3, 2), ts: Date.now() } : null;
    }
    if ('efeito' in p) m.efeito = isObj(p.efeito) && EFEITOS.includes(p.efeito.tipo) ? { tipo: p.efeito.tipo, ts: Date.now() } : null;
    marcar(m);
    difundir(m, c => ({ tipo: 'mesa', mesa: mesaPublica(m, c.mestre) }));
    return { ok: true };
  },
  'pista'(m, ctx, d) {
    soMestre(ctx);
    if (d.ativo === false) { if (m.pista) m.pista = { ...m.pista, ativo: false }; }
    else {
      const img = d.img == null ? null : String(d.img);
      if (img && (img.length > 400000 || !RX_IMG.test(img))) throw erro(413, 'Imagem grande demais ou em formato estranho.');
      m.pista = { img, legenda: texto(d.legenda, 160), ativo: true, ts: Date.now() };
    }
    marcar(m);
    difundir(m, { tipo: 'pista', pista: m.pista });
    return { ok: true };
  },
  'imagem'(m, ctx, d) {
    soMestre(ctx);
    return { url: salvaImagem(m, d.img) };
  },
  'cena.salvar'(m, ctx, d) {
    soMestre(ctx);
    const c = isObj(d.cena) ? d.cena : {};
    let alvo = c.id ? m.cenas.find(x => x.id === c.id) : null, velha = null;
    if (!alvo) {
      if (m.cenas.length >= 40) throw erro(400, 'Esta mesa já tem cenas demais.');
      if (!urlOk(m, c.img)) throw erro(400, 'Escolha uma imagem pra cena.');
      alvo = { id: segredo(6), img: c.img, nome: 'Cena', tipo: 'cenario', grade: 0, w: 16, h: 9 };
      m.cenas.push(alvo);
    } else if (c.img !== undefined && c.img !== alvo.img) {
      if (!urlOk(m, c.img)) throw erro(400, 'Imagem inválida.');
      velha = alvo.img; alvo.img = c.img;
    }
    if (c.nome !== undefined) alvo.nome = texto(c.nome, 50) || 'Cena';
    if (c.tipo !== undefined) alvo.tipo = c.tipo === 'mapa' ? 'mapa' : 'cenario';
    if (c.grade !== undefined) alvo.grade = inteiro(c.grade, 0, 80, 0);
    if (c.w !== undefined) alvo.w = inteiro(c.w, 1, 20000, 16);
    if (c.h !== undefined) alvo.h = inteiro(c.h, 1, 20000, 9);
    if (velha) apagaImagem(m, velha);
    marcar(m); difundirCenas(m);
    return { id: alvo.id };
  },
  'cena.remover'(m, ctx, d) {
    soMestre(ctx);
    const i = m.cenas.findIndex(x => x.id === d.id);
    if (i < 0) return { ok: true };
    const [c] = m.cenas.splice(i, 1);
    if (m.cenaAtiva === c.id) m.cenaAtiva = null;
    delete m.pos[c.id];
    apagaImagem(m, c.img);
    marcar(m); difundirCenas(m);
    return { ok: true };
  },
  'cena.ativar'(m, ctx, d) {
    soMestre(ctx);
    if (d.id != null && !m.cenas.some(x => x.id === d.id)) throw erro(404, 'Essa cena não existe mais.');
    m.cenaAtiva = d.id == null ? null : d.id;
    marcar(m); difundirCenas(m);
    return { ok: true };
  },
  'npc.salvar'(m, ctx, d) {
    soMestre(ctx);
    const n = isObj(d.npc) ? d.npc : {};
    let alvo = n.id ? m.npcs[n.id] : null, velha = null;
    const velhas = [];
    if (!alvo) {
      if (Object.keys(m.npcs).length >= 80) throw erro(400, 'Esta mesa já tem NPCs demais.');
      alvo = { id: segredo(6), criadoEm: Date.now(), nome: 'Sem nome', tipo: 'inimigo', pv: { a: 10, m: 10 }, def: 10, ini: 0, notas: '', visivel: false, vida: 'barra', img: null };
      m.npcs[alvo.id] = alvo;
    }
    if (n.nome !== undefined) alvo.nome = texto(n.nome, 40) || 'Sem nome';
    if (n.tipo !== undefined && TIPOS_NPC.includes(n.tipo)) alvo.tipo = n.tipo;
    if (isObj(n.pv)) {
      if (n.pv.m !== undefined) alvo.pv.m = inteiro(n.pv.m, 0, 99999, alvo.pv.m);
      if (n.pv.a !== undefined) alvo.pv.a = inteiro(n.pv.a, -9999, 99999, alvo.pv.a);
    }
    if (n.def !== undefined) alvo.def = inteiro(n.def, -99, 999, 10);
    if (n.ini !== undefined) alvo.ini = inteiro(n.ini, -99, 99, 0);
    if (n.notas !== undefined) alvo.notas = texto(n.notas, 3000);
    if (n.visivel !== undefined) alvo.visivel = !!n.visivel;
    if (n.vida !== undefined && VIDA_MODOS.includes(n.vida)) alvo.vida = n.vida;
    if (n.img !== undefined && n.img !== alvo.img) {
      if (n.img !== null && !urlOk(m, n.img)) throw erro(400, 'Imagem inválida.');
      velha = alvo.img; alvo.img = n.img;
    }
    if (isObj(n.chefe)) {
      const antes = alvo.chefe || {};
      alvo.chefe = limpaChefe(m, n.chefe, alvo.chefe);
      for (const k of ['img', 'arte']) if (antes[k] && antes[k] !== alvo.chefe[k]) velhas.push(antes[k]);
    }
    let mudouChefe = false;
    const ch = m.chefe;
    if (ch && ch.npcId === alvo.id && !ch.derrotado && alvo.chefe && isObj(n.pv)) {
      const pct = alvo.pv.m > 0 ? alvo.pv.a / alvo.pv.m * 100 : 100;
      if (alvo.pv.a <= 0 && alvo.chefe.autoDerrota) { derrotaChefe(m, alvo); mudouChefe = true; }
      else if (ch.fase === 1 && alvo.chefe.fase2Pct > 0 && pct <= alvo.chefe.fase2Pct) { faseChefe(m, alvo); mudouChefe = true; }
    }
    if (velha) velhas.push(velha);
    velhas.forEach(u => apagaImagem(m, u));
    marcar(m); difundirNpcs(m);
    if (mudouChefe) difundirMesa(m);
    return { id: alvo.id };
  },
  'npc.remover'(m, ctx, d) {
    soMestre(ctx);
    const n = m.npcs[d.id]; if (!n) return { ok: true };
    delete m.npcs[d.id];
    for (const c of Object.values(m.pos)) delete c['n:' + d.id];
    [n.img, n.chefe && n.chefe.img, n.chefe && n.chefe.arte].forEach(u => u && apagaImagem(m, u));
    if (m.chefe && m.chefe.npcId === d.id) m.chefe = null;
    if (m.palco.foco && m.palco.foco.ent === 'n:' + d.id) m.palco.foco = null;
    m.palco.ocultos = m.palco.ocultos.filter(e => e !== 'n:' + d.id);
    delete m.palco.pos['n:' + d.id];
    marcar(m); difundirNpcs(m); difundirMesa(m);
    return { ok: true };
  },
  'palco.patch'(m, ctx, d) {
    soMestre(ctx);
    const p = isObj(d.patch) ? d.patch : {}, pc = m.palco, agora = Date.now();
    let revelou = false;
    if (isObj(p.camadas)) for (const k of Object.keys(pc.camadas)) if (k in p.camadas) pc.camadas[k] = !!p.camadas[k];
    if (['baixo', 'cima', 'esquerda', 'direita'].includes(p.pcsPos)) pc.pcsPos = p.pcsPos;
    if (['p', 'm', 'g'].includes(p.pcsTam)) pc.pcsTam = p.pcsTam;
    if (['cards', 'retratos', 'barras'].includes(p.pcsEstilo)) pc.pcsEstilo = p.pcsEstilo;
    if (['centro', 'lado'].includes(p.chefePos)) pc.chefePos = p.chefePos;
    if (FILTROS.includes(p.filtro)) pc.filtro = p.filtro;
    if (Array.isArray(p.ocultos)) pc.ocultos = [...new Set(p.ocultos.map(x => texto(x, 80)))].filter(e => entExiste(m, e)).slice(0, 100);
    if ('foco' in p) {
      const e = isObj(p.foco) ? texto(p.foco.ent, 80) : '';
      pc.foco = entExiste(m, e) ? { ent: e, ts: agora } : null;
      if (pc.foco && e.startsWith('n:') && !m.npcs[e.slice(2)].visivel) { m.npcs[e.slice(2)].visivel = true; revelou = true; }
    }
    if ('letreiro' in p) {
      const l = p.letreiro;
      pc.letreiro = isObj(l) && texto(l.texto, 80).trim() ? { texto: texto(l.texto, 80), sub: texto(l.sub, 120), estilo: ['dossie', 'glitch', 'sangue', 'maquina'].includes(l.estilo) ? l.estilo : 'dossie', dur: inteiro(l.dur, 0, 600, 8), ts: agora } : null;
    }
    if ('cartela' in p) {
      const c = p.cartela;
      pc.cartela = isObj(c) && texto(c.texto, 80).trim() ? { texto: texto(c.texto, 80), sub: texto(c.sub, 120), dur: inteiro(c.dur, 2, 30, 6), ts: agora } : null;
    }
    if ('cortina' in p) pc.cortina = isObj(p.cortina) && p.cortina.ativa ? { ativa: true, texto: texto(p.cortina.texto, 60), sub: texto(p.cortina.sub, 120), ts: agora } : null;
    if ('limpa' in p) pc.limpa = !!p.limpa;
    // posição livre: x e y em % da tela (canto de cima à esquerda; nos dados, o centro), s é o tamanho
    if (p.pos === null) pc.pos = {};
    else if (isObj(p.pos)) for (const [k, v] of Object.entries(p.pos).slice(0, 100)) {
      if (!MOVEIS.includes(k) && !(/^[fn]:/.test(k) && entExiste(m, k))) continue;
      if (v === null) { delete pc.pos[k]; continue; }
      if (!isObj(v)) continue;
      const x = Number(v.x), y = Number(v.y), sc = Number(v.s);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      if (!(k in pc.pos) && Object.keys(pc.pos).length >= 80) continue;
      const lim = (n, a, b) => Math.round(Math.min(b, Math.max(a, n)) * 1000) / 1000;
      pc.pos[k] = { x: lim(x, -20, 110), y: lim(y, -20, 110), s: Number.isFinite(sc) ? lim(sc, .3, 3) : 1 };
    }
    if (isObj(p.suspense)) {
      if (SUSPENSES.includes(p.suspense.padrao)) pc.suspense.padrao = p.suspense.padrao;
      if ('segurar' in p.suspense) pc.suspense.segurar = !!p.suspense.segurar;
    }
    marcar(m); difundirMesa(m);
    if (revelou) difundirNpcs(m);
    return { ok: true };
  },
  'efeito'(m, ctx, d) {
    soMestre(ctx);
    if (!EFEITOS.includes(d.tipo)) throw erro(400, 'Efeito desconhecido.');
    const alvo = alvoValido(m, d.alvo);
    const e = { tipo: d.tipo, texto: d.tipo === 'mensagem' ? texto(d.texto, 120) : null, ts: Date.now(), alvo, eco: texto(d.eco, 24) };
    difundir(m, c => paraAlvo(c, alvo) ? { tipo: 'efeito', e } : null);
    return { ok: true };
  },
  'faixa.salvar'(m, ctx, d) {
    soMestre(ctx);
    const f = isObj(d.faixa) ? d.faixa : {};
    let alvo = f.id ? m.faixas.find(x => x.id === f.id) : null;
    if (!alvo) {
      if (m.faixas.length >= MAX_FAIXAS) throw erro(400, 'Esta mesa já tem faixas demais. Apague algumas.');
      if (!urlAudioOk(m, f.url)) throw erro(400, 'Envie o arquivo de áudio primeiro.');
      if (m.faixas.some(x => x.url === f.url)) throw erro(400, 'Essa faixa já está na lista.');
      alvo = { id: segredo(6), url: f.url, nome: 'Faixa', tipo: 'musica', dur: 0, loop: true, vol: 100, criadoEm: Date.now() };
      m.faixas.push(alvo);
    }
    if (f.nome !== undefined) alvo.nome = texto(f.nome, 60).trim() || 'Faixa';
    if (['musica', 'ambiente', 'efeito'].includes(f.tipo)) alvo.tipo = f.tipo;
    if (f.dur !== undefined) alvo.dur = Math.max(0, Math.min(36000, Number(f.dur) || 0));
    if (f.loop !== undefined) alvo.loop = !!f.loop;
    if (f.vol !== undefined) alvo.vol = inteiro(f.vol, 0, 100, 100);
    if (m.trilha && m.trilha.faixa === alvo.id) m.trilha.loop = alvo.loop;
    marcar(m); difundirMesa(m);
    return { id: alvo.id };
  },
  'faixa.remover'(m, ctx, d) {
    soMestre(ctx);
    const i = m.faixas.findIndex(x => x.id === d.id); if (i < 0) return { ok: true };
    const [f] = m.faixas.splice(i, 1);
    if (m.trilha && m.trilha.faixa === f.id) m.trilha = null;
    m.ambSons = m.ambSons.filter(a => a.id !== f.id);
    for (const n of Object.values(m.npcs)) if (n.chefe) { if (n.chefe.musica === f.id) n.chefe.musica = null; if (n.chefe.somEntrada === f.id) n.chefe.somEntrada = 'rugido'; }
    for (const mo of m.momentos) { if (mo.trilha && mo.trilha.faixa === f.id) mo.trilha = null; mo.ambSons = (mo.ambSons || []).filter(x => x !== f.id); }
    if (m.chefe && m.chefe.trilhaAntes && m.chefe.trilhaAntes.faixa === f.id) m.chefe.trilhaAntes = null;
    apagaAudio(m, f.url);
    marcar(m); difundirMesa(m); difundirNpcs(m);
    return { ok: true };
  },
  'som.trilha'(m, ctx, d) {
    soMestre(ctx);
    if (d.faixa == null) m.trilha = null;
    else {
      const f = m.faixas.find(x => x.id === d.faixa); if (!f) throw erro(404, 'Essa faixa não existe mais.');
      m.trilha = { faixa: f.id, ts: Date.now() - Math.max(0, Number(d.de) || 0) * 1000, loop: f.loop };
      m.proc = null;
    }
    marcar(m); difundirMesa(m);
    return { ok: true };
  },
  // trilha procedural: só o estado viaja; cada aparelho gera as mesmas notas a partir da semente e do relógio
  'proc.set'(m, ctx, d) {
    soMestre(ctx);
    const agora = Date.now();
    if (d.clima === null) { m.proc = null; marcar(m); difundirMesa(m); return { ok: true }; }
    const tens = d.tensao === undefined ? (m.proc ? m.proc.tensao : 30) : inteiro(d.tensao, 0, 100, 30);
    const clima = d.clima === undefined ? (m.proc && m.proc.clima) : (CLIMAS_MUS.includes(d.clima) ? d.clima : null);
    if (!clima) throw erro(400, 'Escolha um clima.');
    if (!m.proc || m.proc.clima !== clima || d.recomecar) {
      m.proc = { clima, tensao: tens, tAnt: tens, tsT: agora, ts: agora + 900, semente: crypto.randomInt(1, 2147483647) };
      m.trilha = null;
    } else if (tens !== m.proc.tensao) {
      // a mudança vale a partir do próximo compasso que ainda não foi agendado em nenhum aparelho
      m.proc = { ...m.proc, tAnt: m.proc.tensao, tensao: tens, tsT: agora };
    }
    marcar(m); difundirMesa(m);
    return { ok: true };
  },
  // notas tocadas ao vivo pelo mestre (teclado MIDI ou do PC): repassa direto, não salva nada
  midi(m, ctx, d) {
    soMestre(ctx);
    const inst = INSTRUMENTOS.includes(d.inst) ? d.inst : 'acoustic_grand_piano';
    const ev = (Array.isArray(d.ev) ? d.ev : []).slice(0, 64).map(e => Array.isArray(e) ? [e[0] ? 1 : 0, inteiro(e[1], 0, 127), inteiro(e[2], 0, 127), inteiro(e[3], 0, 2000)] : null).filter(Boolean);
    const vol = Math.max(0, Math.min(1, Number(d.vol) || 0.8));
    difundir(m, { tipo: 'midi', inst, ev, vol, eco: texto(d.eco, 24) });
    return { ok: true };
  },
  'som.amb'(m, ctx, d) {
    soMestre(ctx);
    const agora = Date.now();
    const ids = [...new Set((Array.isArray(d.lista) ? d.lista : []).map(x => texto(x, 40)))].filter(id => m.faixas.some(f => f.id === id)).slice(0, 4);
    m.ambSons = ids.map(id => m.ambSons.find(a => a.id === id) || { id, ts: agora });
    marcar(m); difundirMesa(m);
    return { ok: true };
  },
  'som.vol'(m, ctx, d) {
    soMestre(ctx);
    for (const k of ['musica', 'amb', 'efeitos']) if (d[k] !== undefined) m.vol[k] = Math.max(0, Math.min(1, Number(d[k]) || 0));
    marcar(m); difundirMesa(m);
    return { ok: true };
  },
  'som.tocar'(m, ctx, d) {
    soMestre(ctx);
    const f = m.faixas.find(x => x.id === d.faixa); if (!f) throw erro(404, 'Essa faixa não existe mais.');
    const alvo = alvoValido(m, d.alvo);
    const e = { faixa: f.id, url: f.url, vol: f.vol, ts: Date.now(), eco: texto(d.eco, 24) };
    difundir(m, c => paraAlvo(c, alvo) ? { tipo: 'somUnico', e } : null);
    return { ok: true };
  },
  'chefe.entrar'(m, ctx, d) {
    soMestre(ctx);
    const n = m.npcs[d.id]; if (!n) throw erro(404, 'Esse inimigo não existe mais.');
    n.chefe = limpaChefe(m, { ativo: true }, n.chefe);
    n.visivel = true;
    const agora = Date.now();
    const antes = m.chefe ? m.chefe.trilhaAntes : (m.trilha ? { faixa: m.trilha.faixa, loop: m.trilha.loop } : null);
    m.chefe = { npcId: n.id, fase: 1, ts: agora, tsFase: 0, derrotado: false, tsDerrota: 0, frase: '', trilhaAntes: antes || null };
    const mus = n.chefe.musica && m.faixas.find(f => f.id === n.chefe.musica);
    if (mus) { m.trilha = { faixa: mus.id, ts: agora + 1800, loop: mus.loop }; m.proc = null; }
    const se = n.chefe.somEntrada && m.faixas.find(f => f.id === n.chefe.somEntrada);
    if (se) difundir(m, { tipo: 'somUnico', e: { faixa: se.id, url: se.url, vol: se.vol, ts: agora } });
    marcar(m); difundirNpcs(m); difundirMesa(m);
    return { ok: true };
  },
  'chefe.fase'(m, ctx) {
    soMestre(ctx);
    if (!m.chefe || m.chefe.derrotado) throw erro(400, 'Nenhum chefe em cena.');
    faseChefe(m, m.npcs[m.chefe.npcId]);
    marcar(m); difundirMesa(m);
    return { ok: true };
  },
  'chefe.derrotar'(m, ctx) {
    soMestre(ctx);
    if (!m.chefe || m.chefe.derrotado) throw erro(400, 'Nenhum chefe em cena.');
    derrotaChefe(m, m.npcs[m.chefe.npcId]);
    marcar(m); difundirMesa(m);
    return { ok: true };
  },
  'chefe.encerrar'(m, ctx) {
    soMestre(ctx);
    const ch = m.chefe; if (!ch) return { ok: true };
    const n = m.npcs[ch.npcId];
    if (n && n.chefe && m.trilha && m.trilha.faixa === n.chefe.musica) m.trilha = null;
    if (!m.trilha && ch.trilhaAntes && m.faixas.some(f => f.id === ch.trilhaAntes.faixa)) m.trilha = { faixa: ch.trilhaAntes.faixa, ts: Date.now(), loop: ch.trilhaAntes.loop !== false };
    m.chefe = null;
    marcar(m); difundirMesa(m);
    return { ok: true };
  },
  'rolagem.revelar'(m, ctx, d) {
    soMestre(ctx);
    const lista = m.rolagens.filter(r => r.segurada && (d.todas || r.id === d.id));
    for (const r of lista) {
      r.segurada = false; r.reveladaEm = Date.now();
      if (SUSPENSES.includes(d.suspense) && d.suspense !== 'auto') r.suspense = d.suspense;
      difundir(m, c => ({ tipo: 'rolagemAtualizada', r: rolagemPara(r, c.mestre) }));
    }
    if (lista.length) marcar(m);
    return { n: lista.length };
  },
  'momento.salvar'(m, ctx, d) {
    soMestre(ctx);
    if (m.momentos.length >= 30) throw erro(400, 'Você já tem momentos demais salvos. Apague algum.');
    const mo = {
      id: segredo(6), nome: texto(d.nome, 40).trim() || 'Momento', comCena: d.comCena !== false, cenaAtiva: m.cenaAtiva,
      ambiente: m.ambiente ? { lista: [...m.ambiente.lista], intensidade: m.ambiente.intensidade } : null,
      filtro: m.palco.filtro, trilha: m.trilha ? { faixa: m.trilha.faixa } : null, ambSons: m.ambSons.map(a => a.id),
      proc: m.proc ? { clima: m.proc.clima, tensao: m.proc.tensao } : null
    };
    m.momentos.push(mo);
    marcar(m); difundirMesa(m);
    return { id: mo.id };
  },
  'momento.aplicar'(m, ctx, d) {
    soMestre(ctx);
    const mo = m.momentos.find(x => x.id === d.id); if (!mo) throw erro(404, 'Esse momento não existe mais.');
    const agora = Date.now();
    if (mo.comCena && (mo.cenaAtiva === null || m.cenas.some(c => c.id === mo.cenaAtiva))) m.cenaAtiva = mo.cenaAtiva;
    m.ambiente = mo.ambiente ? { lista: mo.ambiente.lista.filter(x => AMBIENTES.includes(x)), intensidade: mo.ambiente.intensidade, ts: agora } : null;
    m.palco.filtro = FILTROS.includes(mo.filtro) ? mo.filtro : 'normal';
    const f = mo.trilha && m.faixas.find(x => x.id === mo.trilha.faixa);
    if (f) { if (!m.trilha || m.trilha.faixa !== f.id) m.trilha = { faixa: f.id, ts: agora, loop: f.loop }; }
    else m.trilha = null;
    if (mo.proc && CLIMAS_MUS.includes(mo.proc.clima)) {
      const t = inteiro(mo.proc.tensao, 0, 100, 30);
      if (m.proc && m.proc.clima === mo.proc.clima) { if (m.proc.tensao !== t) m.proc = { ...m.proc, tAnt: m.proc.tensao, tensao: t, tsT: agora }; }
      else m.proc = { clima: mo.proc.clima, tensao: t, tAnt: t, tsT: agora, ts: agora + 900, semente: crypto.randomInt(1, 2147483647) };
      m.trilha = null;
    } else if (f || mo.proc === null) m.proc = null;
    m.ambSons = (mo.ambSons || []).filter(id => m.faixas.some(x => x.id === id)).map(id => m.ambSons.find(a => a.id === id) || { id, ts: agora });
    marcar(m); difundirCenas(m); difundirMesa(m);
    return { ok: true };
  },
  'momento.remover'(m, ctx, d) {
    soMestre(ctx);
    m.momentos = m.momentos.filter(x => x.id !== d.id);
    marcar(m); difundirMesa(m);
    return { ok: true };
  },
  'pos'(m, ctx, d) {
    const cena = texto(d.cena, 40), ent = texto(d.ent, 80);
    if (!m.cenas.some(c => c.id === cena)) throw erro(404, 'Essa cena não existe mais.');
    const existe = ent.startsWith('f:') ? !!m.fichas[ent.slice(2)] : ent.startsWith('n:') ? !!m.npcs[ent.slice(2)] : false;
    if (!existe) throw erro(404, 'Esse token não existe mais.');
    if (!(ctx.mestre || (ctx.dono && ent === 'f:' + ctx.id))) throw erro(403, 'Você só pode mover o seu personagem.');
    const f = v => Math.round(Math.min(100, Math.max(0, Number(v) || 0)) * 100) / 100;
    if (!m.pos[cena]) m.pos[cena] = {};
    const p = d.x == null ? null : { x: f(d.x), y: f(d.y) };
    if (p) m.pos[cena][ent] = p; else delete m.pos[cena][ent];
    marcar(m);
    difundir(m, c => posVisivel(m, ent, c.mestre) ? { tipo: 'pos', cena, ent, p } : null);
    return { ok: true };
  },
  'log.limpar'(m, ctx) {
    soMestre(ctx);
    m.rolagens = []; marcar(m);
    difundir(m, { tipo: 'log' });
    return { ok: true };
  }
};
function criarMesa(b) {
  if (mesas.size >= MAX_MESAS) throw erro(503, 'Este servidor já tem mesas demais.');
  const id = RX_ID.test(String(b.id || '')) ? String(b.id) : null;
  if (!id || typeof b.chave !== 'string' || b.chave.length < 16) throw erro(400, 'Não reconheci este aparelho. Recarregue a página.');
  const d = isObj(b.dados) ? b.dados : {};
  const code = gerarCodigo(), chaveMestre = segredo(18);
  const m = {
    code, nome: texto(d.nome, 60) || 'Nova campanha', sistema: SISTEMAS.includes(d.sistema) ? d.sistema : 'dnd5e',
    custom: d.sistema === 'custom' ? limpaCustom(d.custom) : null, mestreId: id, mestreHash: hash(chaveMestre),
    criadoEm: Date.now(), atualizadoEm: Date.now(), pedido: null, iniciativa: { lista: [], turno: 0, rodada: 1 }, efeito: null,
    fichas: {}, chaves: { [id]: hash(b.chave) }, rolagens: [], retratos: {}, pista: null, notas: {},
    cenas: [], cenaAtiva: null, npcs: {}, pos: {}
  };
  mesas.set(code, garante(m)); marcar(m);
  return { code, chaveMestre };
}
function executar(b) {
  if (!isObj(b)) throw erro(400, 'Pedido inválido.');
  if (b.tipo === 'mesa.criar') return criarMesa(b);
  const m = mesas.get(String(b.mesa || '').toUpperCase());
  if (!m) throw erro(404, 'Não achei essa mesa.');
  const fn = ACOES[b.tipo];
  if (!fn) throw erro(400, 'Ação desconhecida.');
  const ctx = contexto(m, b.id, b.chave, b.mestre);
  return fn(m, ctx, isObj(b.dados) ? b.dados : {}) || { ok: true };
}

/* ---------- HTTP ---------- */
function json(res, status, obj) {
  const corpo = JSON.stringify(obj);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(corpo);
}
function lerCorpo(req) {
  return new Promise((ok, falha) => {
    let tam = 0; const partes = [];
    req.on('data', p => { tam += p.length; if (tam > MAX_CORPO) { falha(erro(413, 'Envio grande demais.')); req.destroy(); } else partes.push(p); });
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(partes).toString('utf8') || '{}')); } catch { falha(erro(400, 'JSON inválido.')); } });
    req.on('error', falha);
  });
}
function lerBinario(req, max) {
  return new Promise((ok, falha) => {
    const declarado = Number(req.headers['content-length'] || 0);
    if (declarado > max) { req.resume(); return falha(erro(413, 'Arquivo grande demais. O limite é ' + Math.round(max / 1048576) + ' MB.')); }
    let tam = 0, estourou = false; const partes = [];
    req.on('data', p => { if (estourou) return; tam += p.length; if (tam > max) { estourou = true; partes.length = 0; falha(erro(413, 'Arquivo grande demais. O limite é ' + Math.round(max / 1048576) + ' MB.')); } else partes.push(p); });
    req.on('end', () => { if (!estourou) ok(Buffer.concat(partes)); });
    req.on('error', falha);
  });
}
async function receberUpload(req, res, url) {
  const m = mesas.get(String(url.searchParams.get('mesa') || '').toUpperCase());
  if (!m) { req.resume(); throw erro(404, 'Não achei essa mesa.'); }
  const ctx = contexto(m, req.headers['x-id'], req.headers['x-chave'], req.headers['x-mestre']);
  if (!ctx.mestre) { req.resume(); throw erro(403, 'Só o mestre pode enviar músicas.'); }
  if (m.faixas.length >= MAX_FAIXAS) { req.resume(); throw erro(400, 'Esta mesa já tem faixas demais. Apague algumas.'); }
  const buf = await lerBinario(req, MAX_AUDIO_BYTES);
  const ext = tipoAudio(buf);
  if (!ext) throw erro(400, 'Não reconheci esse arquivo de áudio. Use MP3, OGG, WAV, M4A, FLAC ou MIDI (.mid).');
  const dir = dirAudio(m.code);
  fs.mkdirSync(dir, { recursive: true });
  const nome = segredo(10) + '.' + ext;
  fs.writeFileSync(path.join(dir, nome), buf);
  return json(res, 200, { url: '/audio/' + m.code + '/' + nome });
}
function servirAudio(req, res, url) {
  const mm = /^\/audio\/([A-Z0-9]{4,8})\/([a-f0-9]{8,40}\.(mp3|ogg|flac|wav|m4a|webm|aac|mid))$/.exec(url.pathname);
  if (!mm) { res.writeHead(404); return res.end(); }
  const arq = path.join(dirAudio(mm[1]), mm[2]);
  fs.stat(arq, (e, st) => {
    if (e || !st.isFile()) { res.writeHead(404); return res.end(); }
    const tam = st.size, base = { 'content-type': MIME_AUDIO[mm[3]], 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' };
    const r = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || '').trim());
    if (r && (r[1] || r[2])) {
      let ini, fim;
      if (r[1]) { ini = Number(r[1]); fim = r[2] ? Math.min(Number(r[2]), tam - 1) : tam - 1; }
      else { ini = Math.max(0, tam - Number(r[2])); fim = tam - 1; }
      if (ini > fim || ini >= tam) { res.writeHead(416, { 'content-range': 'bytes */' + tam }); return res.end(); }
      res.writeHead(206, { ...base, 'content-range': 'bytes ' + ini + '-' + fim + '/' + tam, 'content-length': fim - ini + 1 });
      if (req.method === 'HEAD') return res.end();
      return fs.createReadStream(arq, { start: ini, end: fim }).pipe(res);
    }
    res.writeHead(200, { ...base, 'content-length': tam });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(arq).pipe(res);
  });
}
// o app do PC traz junto o APK do celular, pra os jogadores baixarem direto do computador do mestre
function apkArq() { const a = process.env.MESAVIVA_APK; try { return a && fs.statSync(a).isFile() ? a : null; } catch { return null; } }
const TIPOS = { '.mp3': 'audio/mpeg', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
function estatico(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/' || !path.extname(rel)) rel = '/index.html';
  const arq = path.normalize(path.join(PUBLICO, rel));
  if (!arq.startsWith(PUBLICO + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(arq, (e, buf) => {
    if (e) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('Não encontrado'); }
    res.writeHead(200, { 'content-type': TIPOS[path.extname(arq)] || 'application/octet-stream', 'cache-control': rel.startsWith('/sons/') ? 'public, max-age=2592000' : 'no-cache', 'x-content-type-options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : buf);
  });
}
const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (req.method === 'GET' && url.pathname === '/api/eventos') return abrirEventos(req, res, url);
    if (req.method === 'GET' && url.pathname.startsWith('/api/mesa/')) {
      const code = url.pathname.slice(10).toUpperCase();
      const m = RX_CODE.test(code) && mesas.get(code);
      if (!m) return json(res, 404, { erro: 'Não achei a mesa ' + code + '. Confira as letras com o mestre.' });
      return json(res, 200, { code: m.code, nome: m.nome, sistema: m.sistema });
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname.startsWith('/img/')) {
      const mm = /^\/img\/([A-Z0-9]{4,8})\/([a-f0-9]{8,40}\.(jpg|png|webp))$/.exec(url.pathname);
      if (!mm) { res.writeHead(404); return res.end(); }
      return fs.readFile(path.join(dirImg(mm[1]), mm[2]), (e, buf) => {
        if (e) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'content-type': mm[3] === 'jpg' ? 'image/jpeg' : 'image/' + mm[3], 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' });
        res.end(req.method === 'HEAD' ? undefined : buf);
      });
    }
    if (req.method === 'GET' && url.pathname === '/api/hora') return json(res, 200, { agora: Date.now() });
    if (req.method === 'GET' && url.pathname === '/api/rede') return json(res, 200, { porta: PORTA_ATUAL, ips: ipsLocais(), apk: !!apkArq(), app: process.env.MESAVIVA_APP || null });
    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname === '/mesaviva.apk') {
      const arq = apkArq(); if (!arq) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': 'application/vnd.android.package-archive', 'content-length': fs.statSync(arq).size, 'content-disposition': 'attachment; filename="MesaViva.apk"' });
      if (req.method === 'HEAD') return res.end();
      return fs.createReadStream(arq).pipe(res);
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname.startsWith('/audio/')) return servirAudio(req, res, url);
    if (req.method === 'POST' && url.pathname === '/api/upload') return await receberUpload(req, res, url);
    if (req.method === 'POST' && url.pathname === '/api/acao') return json(res, 200, executar(await lerCorpo(req)));
    if (req.method === 'GET' || req.method === 'HEAD') return estatico(req, res, url);
    json(res, 405, { erro: 'Método não permitido.' });
  } catch (e) {
    const st = e.status || 500;
    if (st === 500) console.error(e);
    json(res, st, { erro: e.status ? e.message : 'Deu um erro no servidor.' });
  }
});
servidor.keepAliveTimeout = 65000;

/* ---------- rede local ---------- */
function ipsLocais() {
  const out = [];
  for (const [nome, lista] of Object.entries(os.networkInterfaces())) for (const a of lista || []) {
    if (a.family !== 'IPv4' || a.internal) continue;
    // adaptadores virtuais (VirtualBox, WSL, VPN) quase nunca são a rede onde os celulares estão
    const virtual = /vethernet|virtual|vmware|vbox|hyper-v|wsl|loopback|tailscale|zerotier|hamachi|radmin/i.test(nome) || a.address.startsWith('169.254.');
    out.push({ ip: a.address, nome, virtual });
  }
  return out.sort((x, y) => x.virtual - y.virtual || (y.ip.startsWith('192.168.') - x.ip.startsWith('192.168.')));
}
let PORTA_ATUAL = PORT;
// O app do celular grita "MESAVIVA?" por broadcast nesta porta e quem tiver uma mesa responde.
const PORTA_ACHAR = 47830;
function abrirDescoberta(nomePc) {
  try {
    const dgram = require('dgram'), sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    sock.on('message', (msg, rinfo) => {
      if (!String(msg).startsWith('MESAVIVA?')) return;
      const lista = [...mesas.values()].sort((a, b) => (b.atualizadoEm || 0) - (a.atualizadoEm || 0)).slice(0, 5).map(m => ({ code: m.code, nome: m.nome }));
      const r = Buffer.from(JSON.stringify({ mesaviva: 1, nome: nomePc, porta: PORTA_ATUAL, mesas: lista }));
      sock.send(r, rinfo.port, rinfo.address);
    });
    sock.on('error', e => console.log('  (descoberta na rede desligada: ' + e.code + ')'));
    sock.bind(PORTA_ACHAR);
    return sock;
  } catch { return null; }
}

// Começa o servidor. Se a porta estiver ocupada, tenta as próximas.
function iniciar(porta = PORT, { tentativas = 10, quieto = false } = {}) {
  return new Promise((ok, falhou) => {
    const tenta = (p, resta) => {
      const err = e => {
        servidor.off('listening', ouvindo);
        if (e.code === 'EADDRINUSE' && resta > 0) return tenta(p + 1, resta - 1);
        falhou(e);
      };
      const ouvindo = () => {
        servidor.off('error', err);
        PORTA_ATUAL = p;
        abrirDescoberta(os.hostname());
        if (!quieto) {
          console.log('\n  Mesa Viva rodando!\n');
          console.log('  Neste computador:  http://localhost:' + p);
          for (const a of ipsLocais()) console.log('  Na mesma rede:     http://' + a.ip + ':' + p + (a.virtual ? '  (adaptador virtual)' : ''));
          console.log('\n  Mesas salvas em: ' + DADOS + '\n');
        }
        ok(p);
      };
      servidor.once('error', err); servidor.once('listening', ouvindo);
      servidor.listen(p);
    };
    tenta(porta, tentativas);
  });
}
module.exports = { iniciar, ipsLocais, porta: () => PORTA_ATUAL, salvarAgora: () => salvar() };
if (require.main === module) iniciar(PORT, { tentativas: 0 }).catch(e => { console.error('Não consegui abrir a porta ' + PORT + ': ' + e.message); process.exit(1); });
