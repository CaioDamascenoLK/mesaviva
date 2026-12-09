(() => {
'use strict';

/* ================= utilidades ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, pad = 0) => { const x = Number(v); return (v === '' || v == null || !Number.isFinite(x)) ? pad : x; };
const clampN = (v, min, max, pad) => Math.min(max, Math.max(min, Math.round(num(v, pad))));
const sgn = n => (n >= 0 ? '+' : '−') + Math.abs(n);
const rid = () => { const a = new Uint32Array(2); crypto.getRandomValues(a); return a[0].toString(36) + a[1].toString(36); };
const slug = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x';
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
function deepMerge(a, b) { if (b === undefined) return a; if (!isObj(a) || !isObj(b)) return b; const o = { ...a }; for (const k in b) o[k] = deepMerge(a[k], b[k]); return o; }
const getP = (o, p) => p.split('.').reduce((a, k) => a == null ? undefined : a[k], o);
const mkP = (p, v) => p.split('.').reduceRight((acc, k) => ({ [k]: acc }), v);
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const lista = (s, max) => [...new Set(String(s || '').split(',').map(x => x.replace(/\./g, '').trim().slice(0, 24)).filter(Boolean))].slice(0, max);
const RX_IMG = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const imgOk = s => typeof s === 'string' && s.length < 500000 && RX_IMG.test(s) ? s : null;
const imgSrc = s => (typeof s === 'string' && /^\/img\/[A-Z0-9]{4,8}\/[a-f0-9]{8,40}\.(jpg|png|webp)$/.test(s)) ? s : imgOk(s);
function setHTML(el, h) { if (el && el._h !== h) { el.innerHTML = h; el._h = h; } }
const reduz = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let toastT;
function toast(msg, tipo = '') { const t = $('#toast'); t.textContent = msg; t.className = 'toast show ' + tipo; clearTimeout(toastT); toastT = setTimeout(() => t.className = 'toast', 3600); }
function copiar(txt, ok) {
  const fallback = () => toast(txt);
  try { navigator.clipboard.writeText(txt).then(() => toast(ok), fallback); } catch { fallback(); }
}
function quando(ts) {
  const d = (Date.now() - ts) / 1000;
  if (d < 45) return 'agora';
  if (d < 3600) return 'há ' + Math.round(d / 60) + ' min';
  if (d < 86400) return 'há ' + Math.round(d / 3600) + ' h';
  return new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

/* ================= identidade deste aparelho ================= */
const ME = (() => {
  // no app do celular, quem você é fica guardado no app (sobrevive à troca de IP do PC do mestre)
  let m = LS.get('mv.eu', null);
  try { if (window.MesaVivaApp) { const a = JSON.parse(MesaVivaApp.lerEu() || 'null'); if (a && /^[a-z0-9]{6,64}$/.test(a.id || '') && a.chave) { m = a; LS.set('mv.eu', a); } } } catch {}
  if (!m || !/^[a-z0-9]{6,64}$/.test(m.id || '') || !m.chave) { m = { id: 'u' + rid() + rid(), chave: rid() + rid() + rid() }; LS.set('mv.eu', m); }
  try { if (window.MesaVivaApp) MesaVivaApp.salvarEu(JSON.stringify(m)); } catch {}
  return m;
})();
const chaveMestre = code => code ? (LS.get('mv.mestre', {})[code] || null) : null;
function guardaMestre(code, k) { const m = LS.get('mv.mestre', {}); m[code] = k; LS.set('mv.mestre', m); }

/* ================= servidor ================= */
async function api(tipo, dados = {}, code = S.code) {
  let r;
  try { r = await fetch('/api/acao', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tipo, mesa: code, id: ME.id, chave: ME.chave, mestre: chaveMestre(code), dados }) }); }
  catch { const e = new Error('Sem conexão com o servidor. Confira a internet.'); e.status = 0; throw e; }
  let j = {}; try { j = await r.json(); } catch {}
  if (!r.ok) { const e = new Error(j.erro || 'Não deu certo. Tente de novo.'); e.status = r.status; throw e; }
  return j;
}
function falha(e) { toast((e && e.message) || 'Não deu certo. Tente de novo.', 'bad'); }

/* ================= matemática dos dados ================= */
function rnd(f) { const a = new Uint32Array(1); const lim = Math.floor(0x100000000 / f) * f; let x; do { crypto.getRandomValues(a); x = a[0]; } while (x >= lim); return x % f + 1; }
function rolarDados({ n, faces, keep, keepN }) {
  const v = Array.from({ length: n }, () => rnd(faces));
  const kept = v.map(() => !keep);
  if (keep) v.map((x, i) => i).sort((a, b) => keep === 'h' ? v[b] - v[a] : v[a] - v[b]).slice(0, keepN || 1).forEach(i => kept[i] = true);
  return { v, kept, soma: v.reduce((s, x, i) => s + (kept[i] ? x : 0), 0) };
}
function distrib({ n, faces, keep }) {
  const m = new Map();
  if (keep) {
    for (let k = 1; k <= faces; k++) m.set(k, keep === 'h' ? (k / faces) ** n - ((k - 1) / faces) ** n : ((faces - k + 1) / faces) ** n - ((faces - k) / faces) ** n);
    return m;
  }
  let d = new Map([[0, 1]]);
  for (let i = 0; i < n; i++) { const nd = new Map(); for (const [s, p] of d) for (let f = 1; f <= faces; f++) nd.set(s + f, (nd.get(s + f) || 0) + p / faces); d = nd; }
  return d;
}
function chance(t, dt) {
  let c = 0;
  for (const [v, p] of distrib(t.dice)) if (t.modo === 'abaixo' ? v <= t.alvo + dt : v + t.bonus >= dt) c += p;
  return Math.max(0, Math.min(1, c));
}
const nomeDado = d => (d.n > 1 ? d.n : '') + 'd' + d.faces;
function precisaTxt(t, dt) {
  const d = t.dice;
  if (t.modo === 'abaixo') {
    const a = t.alvo + dt;
    if (a < d.n) return 'Impossível: alvo abaixo do mínimo';
    if (a >= d.n * d.faces) return 'Passa com qualquer resultado';
    return `Tirar ${a} ou menos no ${nomeDado(d)}`;
  }
  const need = dt - t.bonus, max = d.keep ? d.faces : d.n * d.faces, min = d.keep ? 1 : d.n;
  if (need <= min) return 'Passa com qualquer resultado';
  if (need > max) return 'Impossível, nem no máximo';
  if (d.keep === 'h' && d.n > 1) return `Tirar ${need}+ em pelo menos 1 de ${d.n}d${d.faces}`;
  if (d.keep === 'l') return `Tirar ${need}+ nos ${d.n} dados (vale o menor)`;
  if (d.n > 1) return `Somar ${need}+ em ${nomeDado(d)}`;
  return `Tirar ${need}+ no d${d.faces}`;
}
function fmtBonus(t) {
  if (!t) return '';
  if (t.modo === 'abaixo') return '≤ ' + t.alvo;
  const d = t.dice;
  if (d.keep) return `${d.n}d${d.faces}${d.keep === 'l' ? '↓' : ''}${t.bonus ? ' ' + sgn(t.bonus) : ''}`;
  if (d.n > 1 || d.faces !== 20) return `${nomeDado(d)} ${sgn(t.bonus)}`;
  return sgn(t.bonus);
}
function parseExpr(raw) {
  const s = String(raw).replace(/\s+/g, '').toLowerCase().replace(/d%/g, 'd100');
  if (!s || !/^[+-]?(\d*d\d+(k[hl]\d*)?|\d+)([+-](\d*d\d+(k[hl]\d*)?|\d+))*$/.test(s)) return null;
  const grupos = []; let bonus = 0; const re = /([+-]?)(?:(\d*)d(\d+)(?:k([hl])(\d*))?|(\d+))/g; let m;
  while ((m = re.exec(s))) {
    const sign = m[1] === '-' ? -1 : 1;
    if (m[3]) {
      const n = m[2] ? +m[2] : 1, faces = +m[3];
      if (n < 1 || n > 100 || faces < 2 || faces > 1000) return null;
      let keep = m[4] || null, keepN = keep ? (m[5] ? +m[5] : 1) : null;
      if (keep && keepN < 1) return null;
      if (keep && keepN >= n) { keep = null; keepN = null; }
      grupos.push({ n, faces, keep, keepN, sign });
    } else bonus += sign * +m[6];
  }
  return grupos.length ? { grupos, bonus, texto: s } : null;
}

/* ================= sistemas ================= */
const DT_PADRAO = [['Muito fácil', 5], ['Fácil', 10], ['Média', 15], ['Difícil', 20], ['Muito difícil', 25], ['Quase impossível', 30]];
const DND_ATTR = [['FOR', 'Força'], ['DES', 'Destreza'], ['CON', 'Constituição'], ['INT', 'Inteligência'], ['SAB', 'Sabedoria'], ['CAR', 'Carisma']];
const DND_PER = [['acrobacia','Acrobacia','DES'],['adestrar','Adestrar Animais','SAB'],['arcanismo','Arcanismo','INT'],['atletismo','Atletismo','FOR'],['atuacao','Atuação','CAR'],['enganacao','Enganação','CAR'],['furtividade','Furtividade','DES'],['historia','História','INT'],['intimidacao','Intimidação','CAR'],['intuicao','Intuição','SAB'],['investigacao','Investigação','INT'],['medicina','Medicina','SAB'],['natureza','Natureza','INT'],['percepcao','Percepção','SAB'],['persuasao','Persuasão','CAR'],['prestidigitacao','Prestidigitação','DES'],['religiao','Religião','INT'],['sobrevivencia','Sobrevivência','SAB']];
const OP_ATTR = [['AGI', 'Agilidade'], ['FOR', 'Força'], ['INT', 'Intelecto'], ['PRE', 'Presença'], ['VIG', 'Vigor']];
const OP_PER = [['acrobacia','Acrobacia','AGI'],['adestramento','Adestramento','PRE'],['artes','Artes','PRE'],['atletismo','Atletismo','FOR'],['atualidades','Atualidades','INT'],['ciencias','Ciências','INT'],['crime','Crime','AGI'],['diplomacia','Diplomacia','PRE'],['enganacao','Enganação','PRE'],['fortitude','Fortitude','VIG'],['furtividade','Furtividade','AGI'],['iniciativa','Iniciativa','AGI'],['intimidacao','Intimidação','PRE'],['intuicao','Intuição','PRE'],['investigacao','Investigação','INT'],['luta','Luta','FOR'],['medicina','Medicina','INT'],['ocultismo','Ocultismo','INT'],['percepcao','Percepção','PRE'],['pilotagem','Pilotagem','AGI'],['pontaria','Pontaria','AGI'],['profissao','Profissão','INT'],['reflexos','Reflexos','AGI'],['religiao','Religião','PRE'],['sobrevivencia','Sobrevivência','INT'],['tatica','Tática','INT'],['tecnologia','Tecnologia','INT'],['vontade','Vontade','PRE']];
const OP_GRAUS = [[0, 'Destreinado'], [5, 'Treinado'], [10, 'Veterano'], [15, 'Expert']];
const AFINIDADES = ['Sangue', 'Morte', 'Conhecimento', 'Energia', 'Medo'];
const D20 = () => ({ n: 1, faces: 20, keep: null });
const T = (id, nome, grupo, dice, bonus, attr = null, modo = 'soma', alvo = null) => ({ id, nome, grupo, dice, bonus, attr, modo, alvo });

const SIS = {
  dnd5e: {
    id: 'dnd5e', nome: 'D&D 5e', desc: 'Seis atributos, bônus de proficiência, vantagem e desvantagem.',
    attrs: DND_ATTR, attrPad: 10, recursos: [['PV', 'PV']], vidaK: 'PV', sanK: null, defNome: 'CA', defPad: 10,
    extras: [{ k: 'classe', l: 'Classe' }, { k: 'raca', l: 'Raça' }, { k: 'nivel', l: 'Nível', num: 1, min: 1, max: 20, pad: 1 }],
    mostraMod: true, vantagem: true, salv: true, pericias: DND_PER, profTipo: 'check', dts: DT_PADRAO, dtPad: 15, dtNome: 'DT',
    mod: v => Math.floor((num(v, 10) - 10) / 2),
    pb(f) { return 2 + Math.floor((clampN(f.extras && f.extras.nivel, 1, 20, 1) - 1) / 4); },
    testes(f) {
      const pb = this.pb(f), m = k => this.mod(f.attrs && f.attrs[k]), L = [];
      for (const [k, n] of this.attrs) L.push(T('a:' + k, n, 'Atributos', D20(), m(k), k));
      for (const [k, n] of this.attrs) L.push(T('s:' + k, 'Resistência de ' + n, 'Testes de resistência', D20(), m(k) + (f.salv && f.salv[k] ? pb : 0), k));
      for (const [id, n, a] of this.pericias) L.push(T('p:' + id, n, 'Perícias', D20(), m(a) + (f.prof && f.prof[id] ? pb : 0), a));
      return L;
    },
    ini(f) { return T('ini', 'Iniciativa', '', D20(), this.mod(f.attrs && f.attrs.DES)); },
    sub(f) { const e = f.extras || {}; return [e.classe, e.nivel ? 'Nível ' + e.nivel : ''].filter(Boolean).join(' · '); }
  },
  op: {
    id: 'op', nome: 'Ordem Paranormal', desc: 'Um d20 por ponto de atributo, fica o maior. Perícias somam +5, +10 ou +15. PV, PE e Sanidade.',
    attrs: OP_ATTR, attrPad: 1, recursos: [['PV', 'PV'], ['SAN', 'SAN'], ['PE', 'PE']], vidaK: 'PV', sanK: 'SAN', defNome: 'Defesa', defPad: 10,
    extras: [{ k: 'classe', l: 'Classe' }, { k: 'origem', l: 'Origem' }, { k: 'nex', l: 'NEX %', num: 1, min: 0, max: 99, pad: 5 }, { k: 'afinidade', l: 'Afinidade', opts: AFINIDADES }],
    pericias: OP_PER, profTipo: 'grau', dts: [['Fácil', 10], ['Média', 15], ['Difícil', 20], ['Muito difícil', 25], ['Extrema', 30]], dtPad: 15, dtNome: 'DT',
    dadosAttr(v) { v = clampN(v, 0, 10, 1); return v <= 0 ? { n: 2, faces: 20, keep: 'l' } : { n: v, faces: 20, keep: 'h' }; },
    testes(f) {
      const a = k => f.attrs && f.attrs[k], L = [];
      for (const [k, n] of this.attrs) L.push(T('a:' + k, n, 'Atributos', this.dadosAttr(a(k)), 0, k));
      for (const [id, n, at] of this.pericias) L.push(T('p:' + id, n, 'Perícias', this.dadosAttr(a(at)), num(f.prof && f.prof[id]), at));
      return L;
    },
    ini(f) { return T('ini', 'Iniciativa', '', this.dadosAttr(f.attrs && f.attrs.AGI), num(f.prof && f.prof.iniciativa)); },
    sub(f) { const e = f.extras || {}; return [e.classe, e.nex != null && e.nex !== '' ? 'NEX ' + e.nex + '%' : ''].filter(Boolean).join(' · '); }
  },
  classico: {
    id: 'classico', nome: 'Clássico d20', desc: 'Atributo é o próprio bônus: d20 + atributo contra a DT. Bom pra mesas simples.',
    attrs: DND_ATTR, attrPad: 0, recursos: [['PV', 'PV'], ['PM', 'PM']], vidaK: 'PV', sanK: null, defNome: 'Defesa', defPad: 10,
    extras: [{ k: 'classe', l: 'Classe' }, { k: 'nivel', l: 'Nível', num: 1, min: 1, max: 30, pad: 1 }],
    dts: DT_PADRAO, dtPad: 15, dtNome: 'DT',
    testes(f) { return this.attrs.map(([k, n]) => T('a:' + k, n, 'Atributos', D20(), num(f.attrs && f.attrs[k]), k)); },
    ini(f) { return T('ini', 'Iniciativa', '', D20(), num(f.attrs && f.attrs.DES)); },
    sub(f) { const e = f.extras || {}; return [e.classe, e.nivel ? 'Nível ' + e.nivel : ''].filter(Boolean).join(' · '); }
  }
};
const SIS_DESC_CUSTOM = 'Você define o dado, como se passa no teste, os atributos e as barras.';
function parseDado(s) { const m = /^(\d*)d(\d+)$/.exec(String(s || '')); return m ? { n: m[1] ? +m[1] : 1, faces: +m[2], keep: null } : null; }
function chaves(nomes) { const us = new Set(); return nomes.map(n => { let k = slug(n).slice(0, 24), i = 2; while (us.has(k)) k = slug(n).slice(0, 20) + '-' + i++; us.add(k); return [k, n]; }); }
function sisCustom(c) {
  c = c || {};
  const dice = parseDado(c.dado) || D20(), abaixo = c.modo === 'abaixo';
  const attrs = chaves(c.atributos && c.atributos.length ? c.atributos : ['Força', 'Agilidade', 'Mente']);
  const recursos = chaves(c.recursos && c.recursos.length ? c.recursos : ['Vida']);
  const maxT = dice.n * dice.faces, minT = dice.n;
  let dts;
  if (abaixo) { const p = Math.max(1, Math.round(maxT / 10)); dts = [['Muito fácil', 2 * p], ['Fácil', p], ['Normal', 0], ['Difícil', -p], ['Muito difícil', -2 * p]]; }
  else if (dice.n === 1 && dice.faces === 20) dts = DT_PADRAO;
  else dts = [['Fácil', .35], ['Média', .5], ['Difícil', .65], ['Muito difícil', .8], ['Extrema', .95]].map(([l, r]) => [l, Math.round(minT + (maxT - minT) * r)]);
  const san = recursos.find(([, n]) => /san|ment|raz|louc|psi/i.test(n));
  return {
    id: 'custom', nome: c.nome || 'Sistema próprio', desc: SIS_DESC_CUSTOM,
    attrs, attrPad: abaixo ? Math.round(maxT / 2) : 0, recursos, vidaK: recursos[0][0], sanK: san && san[0] !== recursos[0][0] ? san[0] : null, defNome: 'Defesa', defPad: 10,
    extras: [{ k: 'classe', l: 'Classe ou papel' }, { k: 'nivel', l: 'Nível', num: 1, min: 0, max: 99, pad: 1 }],
    dts, dtPad: abaixo ? 0 : dts[1][1], dtNome: abaixo ? 'Ajuste' : 'DT', abaixo, dado: nomeDado(dice),
    testes(f) { return attrs.map(([k, n]) => abaixo ? T('a:' + k, n, 'Atributos', { ...dice }, 0, k, 'abaixo', num(f.attrs && f.attrs[k])) : T('a:' + k, n, 'Atributos', { ...dice }, num(f.attrs && f.attrs[k]), k)); },
    ini(f) { const a = attrs.find(([, n]) => /des|agi|rap|ref|vel/i.test(n)); return T('ini', 'Iniciativa', '', D20(), a && !abaixo ? num(f.attrs && f.attrs[a[0]]) : 0); },
    sub(f) { const e = f.extras || {}; return [e.classe, e.nivel ? 'Nível ' + e.nivel : ''].filter(Boolean).join(' · '); }
  };
}
let sisCache = { k: null, s: null };
const sisKey = m => { m = m || S.mesa || {}; return (m.sistema || '') + '|' + JSON.stringify(m.custom || null); };
function sisAtual() {
  const m = S.mesa || {}, k = sisKey(m);
  if (sisCache.k !== k) sisCache = { k, s: m.sistema === 'custom' ? sisCustom(m.custom) : (SIS[m.sistema] || SIS.classico) };
  return sisCache.s;
}
const nomeSis = (sistema, custom) => sistema === 'custom' ? ((custom && custom.nome) || 'Sistema próprio') : (SIS[sistema] || {}).nome || '';
function fichaNova(sis, nome, jogador) {
  const f = { nome, jogador: jogador || '', extras: {}, attrs: {}, rec: {}, def: sis.defPad, prof: {}, salv: {}, habilidades: '', inventario: '' };
  for (const x of sis.extras) f.extras[x.k] = x.num ? x.pad : '';
  for (const [k] of sis.attrs) f.attrs[k] = sis.attrPad;
  for (const [k] of sis.recursos) f.rec[k] = { a: 10, m: 10 };
  return f;
}
function testeDe(f, id, vant) {
  const sis = sisAtual();
  let t = id === 'ini' ? sis.ini(f) : sis.testes(f).find(x => x.id === id);
  if (!t) return null;
  t = { ...t, dice: { ...t.dice } };
  if (sis.vantagem && vant && vant !== 'normal' && t.dice.n === 1 && !t.dice.keep) {
    t.dice = { n: 2, faces: t.dice.faces, keep: vant === 'vant' ? 'h' : 'l' };
    t.extra = vant === 'vant' ? 'com vantagem' : 'com desvantagem';
  }
  return t;
}
const COR_REC = { PV: 'var(--pv)', SAN: 'var(--san)', PE: 'var(--pe)', PM: 'var(--pm)' };
const CORES = ['var(--pv)', 'var(--pe)', 'var(--san)', 'var(--c5)', 'var(--pm)', 'var(--c6)'];
const corRec = (k, i) => COR_REC[k] || CORES[i % CORES.length];
const AF_COR = { Sangue: 'var(--af-sangue)', Morte: 'var(--af-morte)', Conhecimento: 'var(--af-conhecimento)', Energia: 'var(--af-energia)', Medo: 'var(--af-medo)' };

/* ================= estado ================= */
const S = {
  modo: 'home', code: null, mesa: null, mesaSnap: null, fichasSnap: new Map(), retratos: new Map(), log: [], logLocal: [], vistos: new Set(),
  online: new Set(), pista: null, mestre: false, tab: null, es: null, pronto: false, fichaKey: null, mestreKey: null, vant: 'normal',
  abertos: new Set(), passo: 1, pedidosFeitos: new Set(), notaT: 0, notaBusy: false, notaDirty: false, dq: 1, dm: 0, pdDt: null,
  entrouEm: 0, efeitoVisto: 0, pistaVista: 0, prevRec: new Map(), som: LS.get('mv.som', false), pistaRascunho: null, ultimo: null,
  connT: 0, imgAlvo: null, remover: null,
  cenas: [], cenaAtiva: null, npcs: {}, pos: {}, cenaVista: null, zoom: 1, arrastando: null, selTok: null,
  cenaRascunho: null, npcImg: null, npcAbertos: new Set(), apagarCena: null, apagarNpc: null,
  chefeVisto: {}, chefeSel: null, chefeAberto: false, palcoKey: null, uploads: [], upBusy: false, apagarFaixa: null, apagarMomento: null, semAvisoSom: false
};

/* escrita: uma de cada vez por documento, juntando edições rápidas */
const W = {};
function patchDoc(key, patch, delay = 600) {
  const w = W[key] || (W[key] = { p: null, busy: false, t: 0, code: S.code });
  w.code = S.code;
  w.p = w.p ? deepMerge(w.p, patch) : patch;
  clearTimeout(w.t); w.t = setTimeout(() => flushDoc(key), delay);
}
async function flushDoc(key) {
  const w = W[key]; if (!w || w.busy || !w.p) return;
  const p = w.p; w.p = null; w.busy = true;
  try {
    if (key === 'mesa') await api('mesa.patch', { patch: p }, w.code);
    else if (key.startsWith('npc:')) await api('npc.salvar', { npc: { ...p, id: key.slice(4) } }, w.code);
    else await api('ficha.patch', { uid: key.slice(6), patch: p }, w.code);
  } catch (e) { falha(e); }
  finally { w.busy = false; if (w.p) flushDoc(key); }
}
const pendente = key => (W[key] && W[key].code === S.code && W[key].p) || undefined;
function atualizaMesa() { S.mesa = S.mesaSnap ? deepMerge(S.mesaSnap, pendente('mesa') || {}) : null; }
function writeMesa(patch) { patchDoc('mesa', patch, 0); atualizaMesa(); renderTudo(); }
const fichaDe = uid => S.fichasSnap.has(uid) ? deepMerge(S.fichasSnap.get(uid), pendente('ficha:' + uid) || {}) : null;
const minhaFicha = () => fichaDe(ME.id);
const npcDe = id => S.npcs[id] ? deepMerge(S.npcs[id], pendente('npc:' + id) || {}) : null;
const npcsArr = () => Object.keys(S.npcs).map(npcDe).sort((a, b) => num(a.criadoEm) - num(b.criadoEm));
const RX_URL = /^\/img\/[A-Z0-9]{4,8}\/[a-f0-9]{8,40}\.(jpg|png|webp)$/;
const urlImg = u => typeof u === 'string' && RX_URL.test(u) ? u : null;
const cenaAtual = () => { const c = S.cenas.find(x => x.id === S.cenaAtiva); return c && urlImg(c.img) ? c : null; };
const fichasArr = () => [...S.fichasSnap.keys()].map(fichaDe).sort((a, b) => num(a.criadoEm) - num(b.criadoEm));

/* ================= hora do servidor ================= */
// música, trovões, letreiros e a entrada do chefe usam o relógio do servidor, pra acontecer junto em todos os aparelhos
let DT_SERV = 0, DT_OK = false;
const agoraServ = () => Date.now() + DT_SERV;
async function sincronizaHora() {
  let melhor = null;
  for (let i = 0; i < 3; i++) {
    try {
      const w0 = Date.now(), t0 = performance.now();
      const r = await fetch('/api/hora', { cache: 'no-store' }), j = await r.json(), rtt = performance.now() - t0;
      if (typeof j.agora === 'number' && (!melhor || rtt < melhor.rtt)) melhor = { rtt, dt: j.agora - (w0 + rtt / 2) };
    } catch {}
  }
  if (!melhor) return;
  const mudou = !DT_OK || Math.abs(melhor.dt - DT_SERV) > 250;
  DT_SERV = melhor.dt; DT_OK = true;
  if (mudou && S.pronto) { AMB.chave = null; renderTudo(); sincronizaAudio(true); }
}

/* ================= som ================= */
// Efeitos e clima são sintetizados; a trilha sonora são arquivos que o mestre sobe.
// Tudo passa por três canais (música, ambiente, efeitos) com o volume que o mestre escolhe, e pelo volume deste aparelho.
const Q = new URLSearchParams(location.search);
const PREVIEW = Q.get('preview') === '1';
if (PREVIEW) S.som = false;
let AC = null, MASTER = null;
const CANAIS = {};
function ac() {
  try {
    if (!AC) { AC = new (window.AudioContext || window.webkitAudioContext)(); AC.onstatechange = () => mostraDesbloq(); }
    if (AC.state === 'suspended') { const r = AC.resume(); if (r && r.catch) r.catch(() => {}); }
    return AC;
  } catch { return null; }
}
const volLocal = () => clampN(LS.get('mv.vol', 100), 0, 100, 100) / 100;
function volCanal(c) {
  const v = (S.mesa && S.mesa.vol) || {}, k = c === 'mus' ? 'musica' : c === 'amb' ? 'amb' : 'efeitos', x = Number(v[k]);
  return Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : ({ musica: .8, amb: .6, efeitos: 1 })[k];
}
function saida(canal) {
  const a = ac(); if (!a) return null;
  if (!MASTER) { MASTER = a.createGain(); MASTER.gain.value = PREVIEW ? 0 : volLocal(); MASTER.connect(a.destination); }
  if (!CANAIS[canal]) { const g = a.createGain(); g.gain.value = volCanal(canal); g.connect(MASTER); CANAIS[canal] = g; }
  return CANAIS[canal];
}
TRILHA.init({ ac, saida, agora: () => agoraServ(), ligado: () => S.som && !PREVIEW && !!S.code });
function aplicaVolumes() {
  if (!AC) return;
  const t = AC.currentTime;
  for (const c of Object.keys(CANAIS)) CANAIS[c].gain.setTargetAtTime(volCanal(c), t, .08);
  if (MASTER) MASTER.gain.setTargetAtTime(PREVIEW ? 0 : volLocal(), t, .05);
  for (const p of Object.values(TOCANDO)) ajustaVolFaixa(p);
}
function envolve(a, node, t, ataque, dur, pico) { const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(pico, t + ataque); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); node.connect(g); g.connect(saida('fx') || a.destination); return g; }
function ruido(a, dur) { const b = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = a.createBufferSource(); s.buffer = b; return s; }
function tom(a, t, f, dur, tipo = 'sine', pico = .2, f2) { const o = a.createOscillator(); o.type = tipo; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); envolve(a, o, t, .01, dur, pico); o.start(t); o.stop(t + dur + .05); }
function ruidoF(a, t, dur, tipo, freq, pico, q = 1, at = .004) { const s = ruido(a, dur), f = a.createBiquadFilter(); f.type = tipo; f.frequency.value = freq; f.Q.value = q; s.connect(f); envolve(a, f, t, at, dur, pico); s.start(t); s.stop(t + dur + .02); }
function lfo(a, t, dur, freq, prof, param) { const o = a.createOscillator(); o.frequency.value = freq; const g = a.createGain(); g.gain.value = prof; o.connect(g); g.connect(param); o.start(t); o.stop(t + dur); return o; }
function varre(a, t, dur, f1, f2, f3, pico) { const s = ruido(a, dur + .05), f = a.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(f1, t); f.frequency.exponentialRampToValueAtTime(f2, t + dur * .4); f.frequency.exponentialRampToValueAtTime(f3, t + dur); s.connect(f); envolve(a, f, t, dur * .3, dur, pico); s.start(t); s.stop(t + dur + .05); }
function rugido(a, t, dur, k) {
  for (const [f0, p] of [[52, .22], [55.3, .18], [78, .1], [104, .06]]) {
    const o = a.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * 1.4, t); o.frequency.exponentialRampToValueAtTime(f0, t + .5); o.frequency.exponentialRampToValueAtTime(f0 * .7, t + dur);
    lfo(a, t, dur + .1, 7 + Math.random() * 6, f0 * .08, o.frequency);
    const fl = a.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 4;
    fl.frequency.setValueAtTime(300, t); fl.frequency.linearRampToValueAtTime(1400, t + .6); fl.frequency.exponentialRampToValueAtTime(200, t + dur);
    o.connect(fl); envolve(a, fl, t, .25, dur, p * k); o.start(t); o.stop(t + dur + .1);
  }
  ruidoF(a, t, dur, 'lowpass', 160, .8 * k, 1, .2); tom(a, t, 38, dur, 'sine', .5 * k, 26);
}
function rangido(a, t) {
  const o = a.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(70, t); o.frequency.linearRampToValueAtTime(140, t + .6); o.frequency.linearRampToValueAtTime(95, t + 1.1); o.frequency.linearRampToValueAtTime(165, t + 1.6);
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 6;
  const mod = a.createGain(); mod.gain.value = .5; lfo(a, t, 1.9, 23, .5, mod.gain);
  o.connect(f); f.connect(mod); envolve(a, mod, t, .1, 1.8, .4); o.start(t); o.stop(t + 1.9);
}
function som(tipo) {
  if (!S.som || PREVIEW) return; const a = ac(); if (!a) return; const t = a.currentTime + .02;
  switch (tipo) {
    case 'dado': for (let i = 0; i < 6; i++) ruidoF(a, t + i * .065 + Math.random() * .03, .06, 'bandpass', 1600 + Math.random() * 2600, .45 * (1 - i / 7), 3); break;
    case 'crit': [392, 523, 659, 784, 1047].forEach((f, i) => tom(a, t + i * .07, f, 1, 'triangle', .1)); tom(a, t, 196, 1.4, 'sine', .14); break;
    case 'desastre': tom(a, t, 110, 1.1, 'sawtooth', .1, 40); tom(a, t + .05, 117, 1, 'sawtooth', .07, 38); ruidoF(a, t, .6, 'lowpass', 300, .3); break;
    case 'glitch': for (let i = 0; i < 12; i++) tom(a, t + i * .05, 200 + Math.random() * 1800, .04, 'square', .05); break;
    case 'tremor': ruidoF(a, t, 1, 'lowpass', 110, .9); tom(a, t, 48, 1, 'sine', .3, 30); break;
    case 'apagao': tom(a, t, 440, 1.3, 'sawtooth', .07, 30); ruidoF(a, t + 1.9, .25, 'lowpass', 400, .2); break;
    case 'sangue': [0, .3, .95, 1.25].forEach(d => tom(a, t + d, 62, .24, 'sine', .55, 40)); break;
    case 'susto': ruidoF(a, t, .4, 'highpass', 900, .3); tom(a, t, 1100, .35, 'sawtooth', .07, 280); break;
    case 'trovao': ruidoF(a, t, .18, 'highpass', 1800, .5); ruidoF(a, t + .05, 3.2, 'lowpass', 180, .9); tom(a, t + .05, 50, 2.6, 'sine', .35, 28); break;
    case 'raio': ruidoF(a, t + .3 + Math.random() * .6, 2.6, 'lowpass', 140, .6); tom(a, t + .4, 44, 2, 'sine', .22, 28); break;
    case 'batidas': for (let i = 0; i < 3; i++) { tom(a, t + i * .33, 95, .16, 'sine', .8, 55); ruidoF(a, t + i * .33, .07, 'bandpass', 380, .55, 2); } break;
    case 'sussurro': for (let i = 0; i < 7; i++) ruidoF(a, t + i * .22 + Math.random() * .15, .35 + Math.random() * .35, 'bandpass', 1300 + Math.random() * 2400, .16, 9); ruidoF(a, t, 2.2, 'lowpass', 600, .08); break;
    case 'vidro': ruidoF(a, t, .3, 'highpass', 3500, .55); for (let i = 0; i < 10; i++) tom(a, t + .04 + Math.random() * .7, 2200 + Math.random() * 4000, .09, 'triangle', .05); break;
    case 'tiro': ruidoF(a, t, .35, 'lowpass', 1800, .95); tom(a, t, 140, .3, 'sine', .8, 38); ruidoF(a, t + .12, 1.2, 'lowpass', 300, .25); break;
    case 'batida': tom(a, t, 62, .2, 'sine', .55, 40); tom(a, t + .19, 55, .24, 'sine', .42, 36); break;
    case 'estalo': ruidoF(a, t, .03, 'highpass', 2500 + Math.random() * 3000, .12 + Math.random() * .12); break;
    case 'pingo': tom(a, t, 1300 + Math.random() * 500, .14, 'sine', .07, 450); break;
    case 'pista': tom(a, t, 330, .6, 'triangle', .08); tom(a, t + .12, 494, .7, 'triangle', .06); break;
    case 'clique': tom(a, t, 880, .08, 'sine', .1); break;
    // dados com suspense
    case 'tique': tom(a, t, 1900 + Math.random() * 300, .025, 'square', .035); break;
    case 'toque': ruidoF(a, t, .07, 'bandpass', 1100, .45, 2); tom(a, t, 170, .12, 'sine', .25, 90); break;
    case 'impacto': ruidoF(a, t, .55, 'lowpass', 220, .9); tom(a, t, 72, .9, 'sine', .55, 34); ruidoF(a, t, .05, 'highpass', 2600, .25); break;
    case 'sucesso': [523, 659, 784, 1047].forEach((f, i) => tom(a, t + i * .07, f, 1.1, 'triangle', .08)); tom(a, t, 262, 1.3, 'sine', .1); break;
    case 'falhou': tom(a, t, 330, 1, 'sawtooth', .06, 165); tom(a, t + .09, 311, 1, 'sawtooth', .05, 155); ruidoF(a, t, .5, 'lowpass', 420, .18); break;
    case 'tensao': tom(a, t, 55, 1.6, 'sine', .22, 52); tom(a, t, 82.4, 1.6, 'sine', .07, 80); ruidoF(a, t, 1.6, 'lowpass', 200, .12, 1, .8); break;
    // chefe e palco
    case 'rugido': rugido(a, t, 3.2, 1); break;
    case 'rosnado': rugido(a, t, 1.3, .35); break;
    case 'fase2': tom(a, t, 90, 1.5, 'sawtooth', .1, 460); tom(a, t, 93, 1.5, 'square', .05, 480); ruidoF(a, t + 1.35, 1.8, 'lowpass', 170, .9); tom(a, t + 1.35, 50, 1.8, 'sine', .55, 28); break;
    case 'derrota': ruidoF(a, t, .45, 'highpass', 3200, .5); for (let i = 0; i < 14; i++) tom(a, t + .03 + Math.random() * 1.1, 1800 + Math.random() * 4200, .1, 'triangle', .04); tom(a, t, 520, 2.6, 'sawtooth', .07, 55); ruidoF(a, t + .1, 2.8, 'lowpass', 160, .7); break;
    case 'cartela': tom(a, t, 55, 2.6, 'sine', .4, 41); ruidoF(a, t, 1.6, 'lowpass', 320, .25, 1, .35); tom(a, t + .05, 110, 2, 'triangle', .05, 82); break;
    case 'turno': tom(a, t, 392, 1.3, 'triangle', .06); tom(a, t, 196, 1.5, 'sine', .09); break;
    case 'tecla': ruidoF(a, t, .02, 'bandpass', 2400 + Math.random() * 1600, .2, 3); tom(a, t, 160 + Math.random() * 40, .03, 'square', .025); break;
    // efeitos novos
    case 'olhos': tom(a, t, 62, 2.6, 'sine', .28, 57); tom(a, t + .2, 1870, 2, 'sine', .022, 1740); ruidoF(a, t, 2.5, 'bandpass', 300, .1, 3, .6); break;
    case 'vulto': varre(a, t, 1.15, 280, 2700, 240, .75); break;
    case 'respingo': ruidoF(a, t, .28, 'lowpass', 700, .85); tom(a, t, 120, .22, 'sine', .45, 48); for (let i = 0; i < 5; i++) ruidoF(a, t + .15 + Math.random() * .6, .05, 'bandpass', 800 + Math.random() * 700, .2, 3); break;
    case 'distorcao': for (const f0 of [220, 223.5]) { const o = a.createOscillator(); o.type = 'triangle'; o.frequency.value = f0; lfo(a, t, 1.95, 5.5, 70, o.frequency); envolve(a, o, t, .3, 1.9, .08); o.start(t); o.stop(t + 2); } ruidoF(a, t, 1.9, 'bandpass', 800, .07, .7, .4); break;
    case 'flash': ruidoF(a, t, .03, 'highpass', 3000, .45); ruidoF(a, t + .07, .04, 'highpass', 2500, .3); tom(a, t + .02, 2400, 1, 'sine', .03, 5600); break;
    case 'explosao': ruidoF(a, t, .1, 'highpass', 1500, .6); ruidoF(a, t, 3.4, 'lowpass', 230, 1); tom(a, t, 62, 2.8, 'sine', .75, 24); ruidoF(a, t + .35, 2.6, 'lowpass', 90, .6, 1, .3); break;
    case 'sino': [[1, .17, 4.2], [2, .1, 3.2], [2.4, .08, 2.7], [3, .06, 2.1], [4.2, .04, 1.6], [5.4, .03, 1.2], [.5, .12, 4.6]].forEach(([k, p, d]) => tom(a, t, 196 * k, d, 'sine', p)); ruidoF(a, t, .05, 'bandpass', 2000, .2, 2); break;
    case 'passos': for (let i = 0; i < 6; i++) { const k = (i + 1) / 6, b = t + i * .44; tom(a, b, 72, .18, 'sine', .2 + .6 * k, 44); ruidoF(a, b, .09, 'lowpass', 520, .1 + .4 * k); } break;
    case 'rangido': rangido(a, t); break;
    case 'respiracao': for (let i = 0; i < 2; i++) { const b = t + i * 1.8; ruidoF(a, b, .95, 'bandpass', 1150, .32, 1.2, .6); ruidoF(a, b + .95, 1.1, 'bandpass', 620, .42, 1, .25); } break;
    case 'inverter': tom(a, t, 1800, .45, 'square', .045, 120); tom(a, t + .5, 120, .4, 'square', .04, 1800); break;
    case 'mensagem': ruidoF(a, t, .5, 'highpass', 2200, .14); ruidoF(a, t, 4.6, 'bandpass', 1700, .05, 1.4, .5); for (let i = 0; i < 8; i++) ruidoF(a, t + .4 + i * .45 + Math.random() * .2, .4 + Math.random() * .3, 'bandpass', 1400 + Math.random() * 2200, .12, 9); break;
    // clima
    case 'tic': ruidoF(a, t, .025, 'bandpass', 3300, .3, 4); tom(a, t, 1500, .03, 'square', .025); break;
    case 'tac': ruidoF(a, t, .025, 'bandpass', 2300, .3, 4); tom(a, t, 1100, .03, 'square', .025); break;
    case 'grilo': { const f0 = 4300 + Math.random() * 400; for (let i = 0; i < 3; i++) tom(a, t + i * .045, f0, .03, 'sine', .03); break; }
    case 'bolha': tom(a, t, 280 + Math.random() * 400, .14, 'sine', .07, 900 + Math.random() * 900); break;
    case 'lamento': { const o = a.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(300, t); o.frequency.linearRampToValueAtTime(250, t + 1.4); o.frequency.linearRampToValueAtTime(330, t + 3); lfo(a, t, 3.2, 5, 6, o.frequency); envolve(a, o, t, 1, 3.1, .05); o.start(t); o.stop(t + 3.2); break; }
  }
}

/* trilha sonora: arquivos do mestre, tocando no mesmo ponto em todos os aparelhos */
const TOCANDO = {};
let audioBloq = false;
const RX_AUDIO = /^\/audio\/[A-Z0-9]{4,8}\/[a-f0-9]{8,40}\.(mp3|ogg|flac|wav|m4a|webm|aac|mid)$/;
const faixaDe = id => ((S.mesa && S.mesa.faixas) || []).find(f => f.id === id && RX_AUDIO.test(f.url || '')) || null;
const avisados = new Set();
// O Safari do iPhone só deixa tocar som num elemento que já tocou depois de um toque.
// No primeiro toque, alguns elementos tocam um silêncio e ficam guardados pra música e os efeitos.
const SILENCIO = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
const POOL = [];
function destravaPool() {
  while (POOL.length < 8) { const el = new Audio(); el._livre = true; POOL.push(el); }
  for (const el of POOL) if (el._livre && !el._destravado && !el._tentando) {
    el._tentando = true; el.src = SILENCIO;
    let r; try { r = el.play(); } catch {}
    const fim = ok => { el._tentando = false; if (ok) el._destravado = true; if (el._livre) { try { el.pause(); } catch {} } };
    if (r && r.then) r.then(() => fim(true), () => fim(false)); else fim(true);
  }
}
function pegaAudio() { const el = POOL.find(x => x._livre && x._destravado && !x._tentando); if (el) { el._livre = false; return el; } const n = new Audio(); n._livre = false; return n; }
function soltaAudio(el) {
  el.onloadedmetadata = el.onended = el.onerror = null;
  try { el.pause(); el.removeAttribute('src'); el.load(); } catch {}
  el.loop = false; el.volume = 1;
  if (POOL.includes(el)) el._livre = true;
}
// liga o elemento num ganho do Web Audio; a fonte de cada elemento só pode ser criada uma vez
function ligaAudio(el, g) {
  const a = ac(); if (!a) return false;
  try { if (!el._src) el._src = a.createMediaElementSource(el); else el._src.disconnect(); el._src.connect(g); return true; } catch { return false; }
}
function toastUmaVez(k, msg, tipo = '') { if (avisados.has(k)) return; avisados.add(k); toast(msg, tipo); }
function desejadas() {
  const m = S.mesa, out = [];
  if (!m || !S.som || PREVIEW || !S.code) return out;
  if (m.trilha && faixaDe(m.trilha.faixa) && !ehMidi(faixaDe(m.trilha.faixa))) out.push({ chave: 'mus', faixa: m.trilha.faixa, ts: num(m.trilha.ts), loop: m.trilha.loop !== false, canal: 'mus' });
  for (const x of (m.ambSons || [])) if (x && faixaDe(x.id) && !ehMidi(faixaDe(x.id))) out.push({ chave: 'amb:' + x.id, faixa: x.id, ts: num(x.ts), loop: true, canal: 'amb' });
  return out;
}
const ehMidi = f => !!f && /\.mid$/.test(f.url || '');
function sincronizaAudio(forca) {
  TRILHA.estado(S.mesa && S.code && S.mesa.proc);
  { const m = S.mesa, f = m && S.code && m.trilha && faixaDe(m.trilha.faixa);
    TRILHA.midi(ehMidi(f) && S.som && !PREVIEW ? { url: f.url, ts: num(m.trilha.ts), loop: m.trilha.loop !== false, vol: num(f.vol, 100) / 100 } : null); }
  const quer = desejadas();
  for (const k of Object.keys(TOCANDO)) {
    const p = TOCANDO[k], q = quer.find(x => x.chave === k);
    if (!q || q.faixa !== p.faixa || q.ts !== p.ts) { pararFaixa(p, k === 'mus' ? 1.4 : 1); delete TOCANDO[k]; }
  }
  for (const q of quer) {
    const p = TOCANDO[q.chave];
    if (!p) { const np = tocarFaixa(q); if (np) TOCANDO[q.chave] = np; }
    else { if (p.loop !== q.loop) { p.loop = q.loop; p.el.loop = q.loop; } ajustaVolFaixa(p); if (forca) posiciona(p); }
  }
  mostraDesbloq();
}
function tocarFaixa(q) {
  const f = faixaDe(q.faixa), a = ac(); if (!f || !a) return null;
  const el = pegaAudio(); el.preload = 'auto'; el.loop = q.loop;
  const p = { ...q, el, g: null, src: null, vol: num(f.vol, 100) / 100, timer: 0, comecou: false, morto: false };
  p.g = a.createGain(); p.g.gain.value = 0.0001; p.g.connect(saida(q.canal));
  if (ligaAudio(el, p.g)) p.src = el._src; else el.volume = 0;
  el.onloadedmetadata = () => posiciona(p);
  el.onerror = () => { if (!p.morto) toastUmaVez('audio-' + f.id, 'Não consegui tocar uma das músicas.', 'bad'); };
  el.onended = null;
  el.src = f.url;
  return p;
}
// acha o ponto certo da música pelo relógio do servidor e toca dali
function posiciona(p) {
  if (p.morto) return;
  const el = p.el, dur = el.duration, dec = (agoraServ() - p.ts) / 1000;
  clearTimeout(p.timer);
  if (dec < -.05) { if (!el.paused) el.pause(); p.timer = setTimeout(() => posiciona(p), Math.min(-dec * 1000, 30000)); return; }
  if (Number.isFinite(dur) && dur > 0) {
    let pos;
    if (p.loop) pos = dec % dur;
    else { if (dec >= dur - .05) { el.pause(); return; } pos = dec; }
    if (Math.abs(el.currentTime - pos) > .35) { try { el.currentTime = pos; } catch {} }
  }
  if (el.paused) tocaEl(p, dec < 2.5);
}
function tocaEl(p, doInicio) {
  let r; try { r = p.el.play(); } catch (e) { r = Promise.reject(e); }
  const ok = () => { if (p.morto) return; audioBloq = false; if (!p.comecou) { p.comecou = true; fadeFaixa(p, p.vol, doInicio ? .25 : 1.6); } mostraDesbloq(); };
  if (r && r.then) r.then(ok, e => { if (e && e.name === 'NotAllowedError') { audioBloq = true; mostraDesbloq(); } });
  else ok();
}
function fadeFaixa(p, alvo, seg) {
  if (p.src && AC) { const g = p.g.gain, t = AC.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(Math.max(.0001, g.value), t); g.linearRampToValueAtTime(Math.max(.0001, alvo), t + seg); }
  else p.el.volume = Math.max(0, Math.min(1, alvo * volCanal(p.canal) * (PREVIEW ? 0 : volLocal())));
}
function ajustaVolFaixa(p) { const f = faixaDe(p.faixa); if (f) p.vol = num(f.vol, 100) / 100; if (p.comecou && !p.morto) fadeFaixa(p, p.vol, .3); }
function pararFaixa(p, seg = 1) {
  p.morto = true; clearTimeout(p.timer);
  if (p.comecou) fadeFaixa(p, 0, seg);
  setTimeout(() => { try { if (p.src) p.src.disconnect(); if (p.g) p.g.disconnect(); } catch {} soltaAudio(p.el); }, (p.comecou ? seg * 1000 : 0) + 150);
}
// corrige quem escorregou mais de 1,2 s do ponto certo
setInterval(() => {
  for (const p of Object.values(TOCANDO)) {
    if (p.morto || !p.comecou || p.el.paused) continue;
    const dur = p.el.duration; if (!Number.isFinite(dur) || dur <= 0) continue;
    const dec = (agoraServ() - p.ts) / 1000; if (!p.loop && dec >= dur) continue;
    const alvo = p.loop ? dec % dur : dec;
    let dif = p.el.currentTime - alvo;
    if (p.loop) { if (dif > dur / 2) dif -= dur; else if (dif < -dur / 2) dif += dur; }
    if (Math.abs(dif) > 1.2) { try { p.el.currentTime = alvo; } catch {} }
  }
}, 5000);
function tocaUnico(e) {
  if (!S.som || PREVIEW || !e || !RX_AUDIO.test(e.url || '')) return;
  const dec = (agoraServ() - num(e.ts)) / 1000; if (dec > 20) return;
  const a = ac(); if (!a) return;
  const el = pegaAudio(), v = Math.max(0, Math.min(1, num(e.vol, 100) / 100));
  el.preload = 'auto'; el.loop = false;
  const g = a.createGain(); g.gain.value = Math.max(.0001, v); g.connect(saida('fx'));
  if (!ligaAudio(el, g)) el.volume = Math.min(1, v * volCanal('fx') * volLocal());
  const fim = () => { try { if (el._src) el._src.disconnect(); g.disconnect(); } catch {} soltaAudio(el); };
  el.onloadedmetadata = () => { if (dec > .5 && Number.isFinite(el.duration)) { if (dec >= el.duration) { fim(); return; } try { el.currentTime = dec; } catch {} } };
  el.onended = fim; el.onerror = fim;
  el.src = e.url;
  let r; try { r = el.play(); } catch {}
  if (r && r.catch) r.catch(err => { if (err && err.name === 'NotAllowedError') { audioBloq = true; mostraDesbloq(); } });
}
// navegador bloqueia som até alguém tocar na página: o primeiro toque destrava
function desbloqueia() {
  const a = ac(); if (!a) return;
  if (S.som && !PREVIEW) destravaPool();
  const seguir = () => { audioBloq = false; for (const p of Object.values(TOCANDO)) if (!p.morto) posiciona(p); atualizaSonsAmb(); mostraDesbloq(); };
  const r = a.resume ? a.resume() : null;
  if (r && r.then) r.then(seguir, seguir); else seguir();
}
const precisaDesbloq = () => S.som && !PREVIEW && S.modo !== 'home' && (audioBloq || (!!AC && AC.state !== 'running'));
function mostraDesbloq() {
  const b = $('#som-desbloq'); if (!b) return;
  const tem = Object.keys(TOCANDO).length > 0 || AMB.ativos.size > 0 || !!(S.mesa && S.mesa.proc);
  b.hidden = !(tem && precisaDesbloq());
}
['pointerdown', 'keydown'].forEach(tipo => document.addEventListener(tipo, () => { if (precisaDesbloq()) desbloqueia(); else if (S.som && !PREVIEW && POOL.length < 8) destravaPool(); }, true));

const ICON_SOM = on => on
  ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>'
  : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
function pintaSom() { $$('.som-btn').forEach(b => { b.setAttribute('aria-pressed', String(S.som)); if (b.classList.contains('icon-btn')) b.innerHTML = ICON_SOM(S.som); else b.textContent = S.som ? 'Som ligado' : 'Som'; b.setAttribute('aria-label', S.som ? 'Desligar som' : 'Ligar som'); }); }
function alternaSom() {
  S.som = !S.som; LS.set('mv.som', S.som);
  if (S.som) { ac(); som('clique'); desbloqueia(); }
  pintaSom(); atualizaSonsAmb(); sincronizaAudio(); mostraDesbloq();
  if (S.modo === 'mesa') renderBanners();
}

/* ================= imagens ================= */
function carregaImg(file) {
  return new Promise((ok, falhou) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); falhou(new Error('Não consegui abrir essa imagem.')); };
    img.src = url;
  });
}
async function imgRetrato(file) {
  const img = await carregaImg(file), w = 240, h = 300, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), r = Math.max(w / img.width, h / img.height), dw = img.width * r, dh = img.height * r;
  x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  for (let q = .8; q >= .4; q -= .1) { const d = c.toDataURL('image/jpeg', q); if (d.length <= 60000) return d; }
  return c.toDataURL('image/jpeg', .35);
}
async function imgPista(file) {
  const img = await carregaImg(file);
  let lado = 1280;
  for (let t = 0; t < 6; t++) {
    const s = Math.min(1, lado / Math.max(img.width, img.height)), w = Math.round(img.width * s), h = Math.round(img.height * s);
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
    for (let q = .82; q >= .5; q -= .16) { const d = c.toDataURL('image/jpeg', q); if (d.length <= 380000) return d; }
    lado = Math.round(lado * .75);
  }
  throw new Error('A imagem é grande demais.');
}

/* ================= retratos ================= */
const ESTADOS = [['normal', 'Normal'], ['abalado', 'Abalado'], ['ferido', 'Ferido'], ['morrendo', 'Morrendo'], ['enlouquecendo', 'Louco']];
const FACES = [['', 'Automática (pela vida e sanidade)'], ['normal', 'Normal'], ['abalado', 'Abalado / chocado'], ['ferido', 'Ferido'], ['morrendo', 'Morrendo'], ['enlouquecendo', 'Enlouquecendo']];
const SILHUETA = '<svg viewBox="0 0 100 125" fill="currentColor" aria-hidden="true"><circle cx="50" cy="42" r="20"/><path d="M12 125c2-30 18-46 38-46s36 16 38 46z"/></svg>';
function estadoDe(f) {
  const sis = sisAtual(), rec = (f && f.rec) || {}, v = sis.vidaK ? rec[sis.vidaK] : null, s = sis.sanK ? rec[sis.sanK] : null;
  const frac = r => { const m = num(r.m, 0); return m > 0 ? num(r.a) / m : 1; };
  const face = f && f.face;
  if (face && FACES.some(([k]) => k === face)) return { morrendo: face === 'morrendo', ferido: face === 'ferido', louco: face === 'enlouquecendo', abalado: face === 'abalado', forcado: true };
  return { morrendo: !!v && num(v.a) <= 0, ferido: !!v && num(v.a) > 0 && frac(v) <= .5, louco: !!s && num(s.a) <= 0, abalado: !!s && num(s.a) > 0 && frac(s) <= .5 };
}
function retratoHTML(uid, f, extra = '') {
  const r = S.retratos.get(uid) || {}, e = estadoDe(f);
  let img = null, custom = false;
  if (e.morrendo && imgSrc(r.morrendo)) { img = imgSrc(r.morrendo); custom = true; }
  else if (e.louco && imgSrc(r.enlouquecendo)) { img = imgSrc(r.enlouquecendo); custom = true; }
  else if (e.ferido && imgSrc(r.ferido)) { img = imgSrc(r.ferido); custom = true; }
  else if (e.abalado && imgSrc(r.abalado)) { img = imgSrc(r.abalado); custom = true; }
  else img = imgSrc(r.normal);
  const cls = [img && 'tem-img', e.morrendo && 'morrendo', e.louco && 'louco', e.ferido && 'ferido', e.abalado && 'abalado', custom && 'custom', extra].filter(Boolean).join(' ');
  const tag = e.morrendo ? 'Morrendo' : e.louco ? 'Enlouquecendo' : e.ferido ? 'Ferido' : e.abalado ? 'Abalado' : '';
  const af = AF_COR[(f && f.extras || {}).afinidade];
  const style = (img ? `--img:url('${img}');` : '') + (af ? `--af:${af};` : '');
  return `<div class="rt ${cls}"${style ? ` style="${style}"` : ''}>${img ? '<div class="rt-img"></div>' : `<div class="rt-ph">${SILHUETA}<span>${esc(((f && f.nome) || '?').trim().charAt(0).toUpperCase())}</span></div>`}<div class="rt-shade"></div>${tag ? `<span class="rt-tag">${tag}</span>` : ''}</div>`;
}
function golpe(f) { const sis = sisAtual(), k = sis.vidaK; if (!k) return ''; const p = S.prevRec.get(f.donoId + '|' + k), a = num(((f.rec || {})[k] || {}).a); return p != null && a < p ? 'dano' : ''; }
function mudanca(uid, k, a) { const key = uid + '|' + k, p = S.prevRec.get(key); S.prevRec.set(key, a); if (p == null || p === a) return ''; return a < p ? 'dano' : 'cura'; }
function barraHTML(f, k, l, i, ed) {
  const r = (f.rec || {})[k] || {}, a = num(r.a), m = num(r.m, 1), w = m > 0 ? Math.max(0, Math.min(100, a / m * 100)) : 0, cor = corRec(k, i);
  const mud = mudanca(f.donoId, k, a);
  return `<div class="bar-row ${ed ? 'ed' : ''} ${mud}"><span class="lbl">${esc(l)}</span><div class="bar"><i style="width:${w}%;background:${cor};color:${cor}"></i></div><span class="n">${a}/${m}</span>${ed ? `<button type="button" class="mini" data-pv="-1" data-uid="${esc(f.donoId)}" data-rk="${esc(k)}" aria-label="Tirar ${esc(l)} de ${esc(f.nome)}">−</button><button type="button" class="mini" data-pv="1" data-uid="${esc(f.donoId)}" data-rk="${esc(k)}" aria-label="Somar ${esc(l)} a ${esc(f.nome)}">+</button>` : ''}</div>`;
}

/* ================= ícones ================= */
function dieSvg(f) {
  const p = {
    4: '<path d="M12 3 22 20H2z"/><path d="M12 3v17"/>',
    6: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/>',
    8: '<path d="M12 2 22 12 12 22 2 12z"/><path d="M2 12h20"/>',
    10: '<path d="M12 2 22 10 12 22 2 10z"/><path d="M2 10l10 4 10-4M12 14v8"/>',
    12: '<path d="M12 2 22 9.5 18 21H6L2 9.5z"/><path d="M12 7l5 3.5-2 5.5H9l-2-5.5z"/>',
    20: '<path d="M12 2 21 7v10l-9 5-9-5V7z"/><path d="M12 7l5 8H7z"/><path d="M12 2v5M21 7l-4 8M21 17l-4-2M12 22l5-7M12 22l-5-7M3 17l4-2M3 7l4 8"/>',
    100: '<circle cx="8.5" cy="12" r="5.5"/><circle cx="16.5" cy="12" r="5.5"/>'
  }[f] || '<path d="M12 2 21 7v10l-9 5-9-5V7z"/>';
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}
const ICON = {
  ficha: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7M9 7h3"/></svg>',
  dados: dieSvg(20),
  mesa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="9" r="3"/><circle cx="16.5" cy="9.5" r="2.5"/><path d="M3 19c.8-3 2.8-4.5 5-4.5s4.2 1.5 5 4.5M14 15.2c.8-.4 1.6-.6 2.5-.6 2 0 3.6 1.4 4.3 4.4"/></svg>',
  mestre: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  notas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>',
  cena: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/></svg>',
  palco: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="2.2"/><path d="M8.3 8.3a5.2 5.2 0 0 0 0 7.4M15.7 8.3a5.2 5.2 0 0 1 0 7.4M5.3 5.3a9.5 9.5 0 0 0 0 13.4M18.7 5.3a9.5 9.5 0 0 1 0 13.4"/></svg>'
};

/* ================= início ================= */
const SIS_OPC = [['op', SIS.op.nome, SIS.op.desc], ['dnd5e', SIS.dnd5e.nome, SIS.dnd5e.desc], ['classico', SIS.classico.nome, SIS.classico.desc], ['custom', 'Criar o meu', SIS_DESC_CUSTOM]];
function cfgHTML(px, c) {
  c = c || {};
  return `<div class="grid2">
    <label class="fld"><span>Nome do sistema</span><input id="${px}-nome" maxlength="40" value="${esc(c.nome || '')}" placeholder="Ex.: Regras da Caverna"></label>
    <label class="fld"><span>Dado base</span><select id="${px}-dado">${['d20', 'd100', 'd12', 'd10', 'd6', '2d6', '3d6'].map(d => `<option ${c.dado === d ? 'selected' : ''}>${d}</option>`).join('')}</select></label></div>
  <label class="fld"><span>Como se passa num teste</span><select id="${px}-modo">
    <option value="soma" ${c.modo !== 'abaixo' ? 'selected' : ''}>Dado + atributo, igual ou maior que a DT</option>
    <option value="abaixo" ${c.modo === 'abaixo' ? 'selected' : ''}>Tirar igual ou menos que o atributo (ex.: d100)</option></select></label>
  <label class="fld"><span>Atributos, separados por vírgula</span><input id="${px}-attrs" value="${esc((c.atributos || ['Força', 'Agilidade', 'Mente', 'Carisma']).join(', '))}"></label>
  <label class="fld"><span>Barras, separadas por vírgula (a 1ª é a vida; uma com "Sanidade" ou "Mente" faz o retrato enlouquecer)</span><input id="${px}-recs" value="${esc((c.recursos || ['Vida', 'Sanidade', 'Energia']).join(', '))}"></label>`;
}
function lerCfg(px) {
  const atributos = lista($('#' + px + '-attrs').value, 16), recursos = lista($('#' + px + '-recs').value, 6);
  return { nome: $('#' + px + '-nome').value.trim().slice(0, 40) || 'Sistema próprio', dado: $('#' + px + '-dado').value, modo: $('#' + px + '-modo').value, atributos: atributos.length ? atributos : ['Força', 'Agilidade', 'Mente'], recursos: recursos.length ? recursos : ['Vida'] };
}
function montaHome() {
  $('#sis-pick').innerHTML = '<legend class="lbl">Sistema</legend>' + SIS_OPC.map(([v, n, d], i) => `<label class="sis-opt"><input type="radio" name="sis" value="${v}" ${i === 0 ? 'checked' : ''}><b>${esc(n)}</b><span>${esc(d)}</span></label>`).join('');
  $('#cfg-novo').innerHTML = cfgHTML('cn', null);
  renderMinhas();
}
const recentes = () => LS.get('mv.recentes', []);
function guardaRecente(m) { const r = recentes().filter(x => x.code !== m.code); r.unshift(m); LS.set('mv.recentes', r.slice(0, 15)); }
function renderMinhas() {
  const itens = recentes();
  $('#lista-mesas').innerHTML = itens.length ? itens.map(m => `<li><button type="button" class="mesa-item" data-abrir="${esc(m.code)}"><span class="mi-code">${esc(m.code)}</span><span class="mi-txt"><b>${esc(m.nome || 'Mesa sem nome')}</b><span class="small dim">${esc(m.sisNome || '')}${chaveMestre(m.code) ? ' · você é o mestre' : ' · jogador'}</span></span></button></li>`).join('')
    : '<li class="vazio">Nenhuma mesa ainda. Crie uma ou entre com o código que o mestre te passou.</li>';
}
async function criarMesa() {
  const nome = $('#in-nome').value.trim().slice(0, 60) || 'Nova campanha';
  const sistema = ($('input[name=sis]:checked') || {}).value || 'op';
  const custom = sistema === 'custom' ? lerCfg('cn') : null;
  const btn = $('#btn-criar'); btn.disabled = true;
  try {
    const r = await api('mesa.criar', { nome, sistema, custom }, null);
    guardaMestre(r.code, r.chaveMestre);
    $('#in-nome').value = '';
    location.hash = 'mesa-' + r.code;
    toast('Mesa criada. Passe o código ' + r.code + ' pros jogadores.');
  } catch (e) { falha(e); }
  finally { btn.disabled = false; }
}
async function entrarCodigo(code) {
  code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 4) return toast('O código tem 5 letras e números. Confira com o mestre.', 'bad');
  try { const r = await fetch('/api/mesa/' + code); const j = await r.json().catch(() => ({})); if (!r.ok) return toast(j.erro || 'Não achei essa mesa.', 'bad'); }
  catch { return toast('Sem conexão com o servidor. Confira a internet.', 'bad'); }
  location.hash = 'mesa-' + code;
}

/* ================= rotas ================= */
function rota() {
  const h = location.hash.replace(/^#/, '');
  let m;
  if ((m = /^mestre-([A-Z0-9]{4,8})-([a-f0-9]{16,128})$/.exec(h))) { guardaMestre(m[1], m[2]); location.replace('#mesa-' + m[1]); return; }
  if ((m = /^mesa-([A-Z0-9]{4,8})$/.exec(h))) return abrir(m[1], 'mesa');
  if ((m = /^tela-([A-Z0-9]{4,8})$/.exec(h))) return abrir(m[1], 'tela');
  irHome();
}
function desconectar() {
  if (S.es) { try { S.es.close(); } catch {} S.es = null; }
  for (const k in W) if (W[k].p) flushDoc(k);
  clearTimeout(S.connT);
  Object.assign(S, { code: null, mesa: null, mesaSnap: null, fichasSnap: new Map(), retratos: new Map(), log: [], logLocal: [], vistos: new Set(), online: new Set(), pista: null, pronto: false, fichaKey: null, mestreKey: null, abertos: new Set(), prevRec: new Map(), pistaRascunho: null, ultimo: null, cenas: [], cenaAtiva: null, npcs: {}, pos: {}, cenaVista: null, arrastando: null, selTok: null, cenaRascunho: null, npcImg: null });
  Object.assign(S, { chefeVisto: {}, chefeSel: null, palcoKey: null, turnoK: undefined, semAvisoSom: false });
  trocaFundo(null); aplicaAmbiente(); sincronizaAudio();
  fechaDado(); $('#pista-ov').hidden = true; fechaChefeOv(); $('#chefe-aviso').hidden = true; $('#cartela').hidden = true; $('#cartela')._k = null;
  $('#fx-extra').innerHTML = ''; const cm = $('#chefe-mini'); cm.innerHTML = ''; cm._h = null; cm._k = null;
  const tc = $('#tela-chefe'); tc.innerHTML = ''; tc._k = null; $('#tela-letreiro')._k = null; $('#tela-letreiro').innerHTML = ''; $('#tela-foco')._k = null;
}
function irHome() {
  desconectar(); S.modo = 'home';
  document.body.classList.remove('modo-tela', 'fundo-chroma', 'fundo-transparente'); document.documentElement.classList.remove('fundo-transparente');
  $('#tela').hidden = true; $('#mesa').hidden = true; $('#home').hidden = false;
  renderMinhas(); window.scrollTo(0, 0);
}
function abrir(code, modo) {
  if (S.code === code && S.modo === modo) return;
  desconectar();
  S.modo = modo; S.code = code; S.entrouEm = Date.now(); S.efeitoVisto = 0; S.pistaVista = 0;
  $('#home').hidden = true;
  if (modo === 'tela') {
    document.body.classList.add('modo-tela'); $('#mesa').hidden = true; $('#tela').hidden = false; aplicaFundo(); mostraCtrl();
  } else {
    document.body.classList.remove('modo-tela', 'fundo-chroma', 'fundo-transparente'); document.documentElement.classList.remove('fundo-transparente');
    $('#tela').hidden = true; $('#mesa').hidden = false;
    $('#p-carregando').hidden = false; PAINEIS.forEach(p => { $('#p-' + p).hidden = true; $('#p-' + p).innerHTML = ''; });
    $('#tabs').innerHTML = ''; $('#banners').innerHTML = ''; $('#top-nome').textContent = 'Conectando…'; $('#top-sis').textContent = ''; $('#top-code').textContent = code; $('#top-papel').textContent = '';
    window.scrollTo(0, 0);
  }
  conectar(code);
}
function conectar(code) {
  const q = new URLSearchParams({ mesa: code, id: ME.id, chave: ME.chave });
  const mk = chaveMestre(code); if (mk && S.modo !== 'tela') q.set('mestre', mk);
  if (S.modo === 'tela') q.set('modo', 'tela');
  sincronizaHora();
  const es = new EventSource('/api/eventos?' + q.toString());
  S.es = es;
  let primeiro = true;
  es.onopen = () => { clearTimeout(S.connT); $('#conn').hidden = true; };
  es.onerror = () => {
    if (S.es !== es) return;
    clearTimeout(S.connT);
    S.connT = setTimeout(async () => {
      if (S.es !== es) return;
      if (primeiro && !S.pronto) {
        try { const r = await fetch('/api/mesa/' + code); if (r.status === 404) { toast('Não achei a mesa ' + code + '.', 'bad'); location.hash = ''; return; } } catch {}
      }
      const c = $('#conn'); c.hidden = false; c.textContent = 'Sem conexão com o servidor. Tentando de novo…';
    }, 1500);
  };
  es.onmessage = ev => { if (S.es !== es) return; let m; try { m = JSON.parse(ev.data); } catch { return; } primeiro = false; receber(m); };
}
function receber(m) {
  switch (m.tipo) {
    case 'estado': {
      if (!DT_OK && m.mesa && m.mesa.agora) DT_SERV = m.mesa.agora - Date.now();
      S.mesaSnap = m.mesa; S.mestre = !!m.souMestre;
      S.fichasSnap = new Map(Object.entries(m.fichas || {})); S.retratos = new Map(Object.entries(m.retratos || {}));
      S.log = (m.rolagens || []).slice().reverse(); S.log.forEach(r => S.vistos.add(r.id));
      S.pista = m.pista; S.online = new Set(m.online || []);
      S.cenas = m.cenas || []; S.npcs = m.npcs || {}; S.pos = m.pos || {};
      if (!S.pronto) S.cenaVista = m.cenaAtiva || null;
      S.cenaAtiva = m.cenaAtiva || null;
      atualizaMesa();
      if (S.mesa && S.mesa.efeito && !S.efeitoVisto) S.efeitoVisto = S.mesa.efeito.ts;
      if (S.pista && !S.pistaVista) S.pistaVista = S.pista.ts;
      const primeira = !S.pronto; S.pronto = true;
      guardaRecente({ code: S.code, nome: S.mesa.nome, sisNome: nomeSis(S.mesa.sistema, S.mesa.custom), ts: Date.now() });
      if (primeira && S.modo === 'mesa') abrirMesaUI();
      if (m.nota != null) setNota(m.nota);
      renderTudo(); break;
    }
    case 'mesa': if (!DT_OK && m.mesa && m.mesa.agora) DT_SERV = m.mesa.agora - Date.now(); S.mesaSnap = m.mesa; atualizaMesa(); checaEfeito(); renderTudo(); aplicaVolumes(); break;
    case 'ficha': if (m.ficha) S.fichasSnap.set(m.uid, m.ficha); else S.fichasSnap.delete(m.uid); renderTudo(); break;
    case 'retrato': if (m.r) S.retratos.set(m.uid, m.r); else S.retratos.delete(m.uid); renderTudo(); break;
    case 'rolagem': {
      const r = m.r; if (S.vistos.has(r.id)) break;
      S.vistos.add(r.id); S.log.unshift(r); S.log = S.log.slice(0, 80);
      if (r.autorId !== ME.id || S.modo === 'tela') filaDado(r);
      renderLog(); renderBanners(); renderPedidoAtivo(); break;
    }
    case 'rolagemAtualizada': {
      const r = m.r; if (!r) break;
      const i = S.log.findIndex(x => x.id === r.id); if (i >= 0) S.log[i] = r; else { S.vistos.add(r.id); S.log.unshift(r); }
      if (S.ultimo && S.ultimo.id === r.id) { S.ultimo = r; renderTray(); }
      revelaSlot(r); renderLog();
      if (S.mestre) { renderPedidoAtivo(); renderPendentes(); }
      break;
    }
    case 'efeito': { const x = m.e; if (!x || (x.eco && ECOS.has(x.eco))) break; tocarEfeito(x.tipo, x); break; }
    case 'midi': recebeMidi(m); break;
    case 'somUnico': { const x = m.e; if (!x || (x.eco && ECOS.has(x.eco))) break; tocaUnico(x); break; }
    case 'log': S.log = []; renderLog(); renderPedidoAtivo(); renderPendentes(); break;
    case 'pista': S.pista = m.pista; checaPista(); renderTudo(); break;
    case 'cenas': S.cenas = m.cenas || []; S.cenaAtiva = m.cenaAtiva || null; if (S.mestre || S.tab === 'cena') S.cenaVista = S.cenaAtiva; renderTudo(); break;
    case 'npcs': S.npcs = m.npcs || {}; S.pos = m.pos || {}; renderTudo(); break;
    case 'pos': {
      if (!S.pos[m.cena]) S.pos[m.cena] = {};
      if (m.p) S.pos[m.cena][m.ent] = m.p; else delete S.pos[m.cena][m.ent];
      if (S.modo === 'tela') renderTela(); else renderCena();
      break;
    }
    case 'online': S.online = new Set(m.ids || []); if (S.modo === 'mesa') renderMesaPanel(); break;
  }
}

/* ================= interface da mesa ================= */
function abrirMesaUI() {
  $('#p-carregando').hidden = true;
  const tabs = S.mestre ? [['mesa', 'Mesa'], ['cena', 'Cena'], ['dados', 'Dados'], ['mestre', 'Mestre'], ['palco', 'Palco'], ['notas', 'Notas']] : [['ficha', 'Ficha'], ['cena', 'Cena'], ['dados', 'Dados'], ['mesa', 'Mesa'], ['notas', 'Notas']];
  S.tabsAtivas = tabs.map(t => t[0]);
  $('#tabs').style.setProperty('--ntabs', tabs.length);
  $('#p-cena').innerHTML = '<div id="cena-box" class="stack"></div>';
  $('#tabs').innerHTML = tabs.map(([k, l]) => `<button type="button" data-tab="${k}">${ICON[k]}<span>${l}</span></button>`).join('');
  buildDados($('#p-dados')); buildMesaPanel(); buildNotas();
  S.fichaKey = null; S.mestreKey = null; S.palcoKey = null;
  if (S.mestre) buildPalco();
  const salvo = LS.get('mv.tab.' + (S.mestre ? 'm' : 'j'), null);
  irTab(S.tabsAtivas.includes(salvo) ? salvo : S.tabsAtivas[0]);
}
const PAINEIS = ['ficha', 'dados', 'mesa', 'mestre', 'palco', 'notas', 'cena'];
function irTab(k) {
  S.tab = k;
  for (const p of PAINEIS) $('#p-' + p).hidden = p !== k;
  document.body.classList.toggle('tab-palco', k === 'palco');
  if (k === 'cena') { S.cenaVista = S.cenaAtiva; renderCena(); renderBanners(); }
  if (S.mestre) renderPreview();
  $$('#tabs button').forEach(b => b.setAttribute('aria-current', b.dataset.tab === k ? 'page' : 'false'));
  LS.set('mv.tab.' + (S.mestre ? 'm' : 'j'), k);
  window.scrollTo(0, 0);
}
function renderTudo() {
  if (!S.code || !S.mesa || !S.pronto) return;
  aplicaAmbiente(); sincronizaAudio(); checaChefe(); renderCartela();
  if (S.modo === 'tela') return renderTela();
  queueMicrotask(aplicaAmbiente);
  const sis = sisAtual();
  $('#top-nome').textContent = S.mesa.nome || 'Mesa sem nome';
  $('#top-sis').textContent = sis.nome;
  $('#top-code').textContent = S.code;
  $('#top-papel').textContent = S.mestre ? 'Mestre' : 'Investigador';
  if (S.mestre) buildMestre(); else buildFicha();
  renderBanners(); renderMesaPanel(); renderLog(); renderCena();
  if (S.mestre) { renderChances(); renderPedidoAtivo(); renderIniEdit(); renderPistaMestre(); renderCenasMestre(); renderNpcsMestre(); buildPalco(); }
}
const jaRolou = id => S.pedidosFeitos.has(id) || S.log.some(e => e.pedidoId === id && e.autorId === ME.id);
function renderBanners() {
  const b = $('#banners'); if (!b || !S.mesa || S.modo !== 'mesa') return;
  let h = '';
  const p = S.mesa.pedido, sis = sisAtual();
  if (!S.mestre && p && (p.alvo === 'todos' || p.alvo === ME.id) && minhaFicha() && !jaRolou(p.id)) {
    const v = p.vant === 'vant' ? ' <span class="chip ok">vantagem</span>' : p.vant === 'desv' ? ' <span class="chip bad">desvantagem</span>' : '';
    h += `<div class="banner pedido"><div><span class="lbl">O mestre pediu um teste</span><b>${esc(p.nome)}</b>${p.mostrarDt && p.dt != null ? `<span class="chip dim">${esc(sis.dtNome)} ${sis.abaixo ? sgn(p.dt) : p.dt}</span>` : ''}${v}</div><button type="button" class="btn primary" id="bn-rolar">Rolar</button></div>`;
  }
  const ini = S.mesa.iniciativa;
  if (!S.mestre && ini && ini.lista && ini.lista.length) { const cur = ini.lista[ini.turno]; if (cur && cur.fichaId === ME.id) h += '<div class="banner vez">É a sua vez na iniciativa.</div>'; }
  const ca = cenaAtual();
  if (!S.mestre && ca && S.cenaVista !== S.cenaAtiva && S.tab !== 'cena') h += `<div class="banner pista"><span>Nova cena: <b style="font-family:var(--f-dos);font-weight:400">${esc(ca.nome)}</b></span><button type="button" class="btn veu sm" id="bn-cena">Ver</button></div>`;
  if (S.pista && S.pista.ativo && $('#pista-ov').hidden) h += '<div class="banner pista"><span>O mestre está mostrando uma pista.</span><button type="button" class="btn veu sm" id="bn-pista">Ver</button></div>';
  if (!S.som && !S.semAvisoSom && (S.mesa.trilha || (S.mesa.ambSons || []).length)) h += '<div class="banner som"><span>Tem som tocando na mesa.</span><div class="btn-row"><button type="button" class="btn veu sm" id="bn-som">Ligar som</button><button type="button" class="btn ghost sm" id="bn-som-x" aria-label="Agora não">✕</button></div></div>';
  setHTML(b, h);
}

/* ================= ficha ================= */
function buildFicha() {
  const p = $('#p-ficha'), f = minhaFicha(), sis = sisAtual();
  if (!f) {
    if (S.fichaKey === 'criar') return;
    S.fichaKey = 'criar';
    p.innerHTML = `<section class="card"><h2 class="sec">Novo investigador</h2>
      <p>Esta mesa usa <b>${esc(sis.nome)}</b>. ${esc(sis.desc)}</p>
      <form id="f-pc" class="stack" autocomplete="off">
        <div class="grid2"><label class="fld"><span>Nome do personagem</span><input id="pc-nome" maxlength="60" placeholder="Ex.: Arthur Cervero"></label>
        <label class="fld"><span>Seu nome (jogador)</span><input id="pc-jog" maxlength="40" placeholder="Como te chamam na mesa" value="${esc(LS.get('mv.jogador', ''))}"></label></div>
        <button class="btn primary wide" type="submit">Criar ficha</button></form>
      <p class="small dim">Depois você coloca retrato, atributos, vida e o resto. Tudo salva sozinho.</p></section>`;
    return;
  }
  const key = S.code + '|' + sisKey();
  if (S.fichaKey === key) { fillFicha(); return; }
  S.fichaKey = key;
  const ext = sis.extras.map(x => `<label class="fld"><span>${esc(x.l)}</span>${x.opts
    ? `<select id="fx-${x.k}" data-k="extras.${x.k}"><option value="">—</option>${x.opts.map(o => `<option>${esc(o)}</option>`).join('')}</select>`
    : `<input id="fx-${x.k}" data-k="extras.${x.k}" ${x.num ? `type="number" inputmode="numeric" min="${x.min}" max="${x.max}"` : 'type="text" maxlength="40"'}>`}</label>`).join('');
  const recs = sis.recursos.map(([k, l], i) => `<div class="rec"><div class="rec-top"><span class="lbl">${esc(l)}</span><span class="rec-num"><input id="fr-${k}-a" data-k="rec.${k}.a" type="number" inputmode="numeric" aria-label="${esc(l)} atual"><span class="dim">/</span><input class="max" id="fr-${k}-m" data-k="rec.${k}.m" type="number" inputmode="numeric" aria-label="${esc(l)} máximo"></span></div>
      <div class="bar"><i data-bar="${k}" style="background:${corRec(k, i)};color:${corRec(k, i)}"></i></div>
      <div class="rec-btns">${[-5, -1, 1, 5].map(d => `<button type="button" data-delta="${d}" data-rk="${k}" aria-label="${d > 0 ? 'Somar' : 'Tirar'} ${Math.abs(d)} de ${esc(l)}">${d > 0 ? '+' + d : '−' + Math.abs(d)}</button>`).join('')}</div></div>`).join('');
  const cod = (k, n) => esc(k.length <= 4 ? k.toUpperCase() : n.slice(0, 3).toUpperCase());
  const attrs = sis.attrs.map(([k, n]) => `<div class="attr"><span class="attr-cod">${cod(k, n)}</span><span class="attr-nome">${esc(n)}</span>
      <input id="fa-${k}" data-k="attrs.${k}" type="number" inputmode="numeric" aria-label="${esc(n)}">
      ${sis.mostraMod ? `<span class="attr-mod" data-calc="mod:${k}">+0</span>` : `<span class="small dim" data-calc="bonus:a:${k}"></span>`}
      <button type="button" class="roll" data-roll="a:${k}" aria-label="Rolar ${esc(n)}">${dieSvg(20)}</button></div>`).join('');
  const salv = sis.salv ? `<section class="card"><h3 class="sec">Testes de resistência</h3><ul class="rows">${sis.attrs.map(([k, n]) => `<li><span class="r-nome"><input type="checkbox" id="fs-${k}" data-k="salv.${k}"><label for="fs-${k}">${esc(n)}</label></span><span class="r-bonus" data-calc="bonus:s:${k}"></span><button type="button" class="roll" data-roll="s:${k}" aria-label="Rolar resistência de ${esc(n)}">${dieSvg(20)}</button></li>`).join('')}</ul></section>` : '';
  const pers = sis.pericias ? `<section class="card"><h3 class="sec">Perícias <small>${sis.profTipo === 'check' ? 'marque as que você é proficiente' : 'escolha o grau de treino'}</small></h3><ul class="rows">${sis.pericias.map(([id, n, a]) => `<li><span class="r-nome">${sis.profTipo === 'check'
      ? `<input type="checkbox" id="fp-${id}" data-k="prof.${id}"><label for="fp-${id}">${esc(n)}</label>`
      : `<select id="fp-${id}" data-k="prof.${id}" data-num="1" aria-label="Grau em ${esc(n)}">${OP_GRAUS.map(([v, g]) => `<option value="${v}">${v ? '+' + v : '—'} ${g}</option>`).join('')}</select><label for="fp-${id}">${esc(n)}</label>`}
      <span class="r-attr">${esc(a)}</span></span><span class="r-bonus" data-calc="bonus:p:${id}"></span><button type="button" class="roll" data-roll="p:${id}" aria-label="Rolar ${esc(n)}">${dieSvg(20)}</button></li>`).join('')}</ul></section>` : '';
  p.innerHTML = `
    <section class="card rt-card"><div id="rt-ficha"></div><div class="rt-side"><h3 class="sec">Retrato</h3>
      <p class="small dim">Muda sozinho quando você fica abalado, se fere, está morrendo ou enlouquece. Dá pra pôr uma foto diferente pra cada estado.</p>
      <div class="rt-slots" id="rt-slots"></div>
      <label class="fld"><span>Expressão agora</span><select id="fx-face" data-k="face">${FACES.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label></div></section>
    <section class="card"><div class="sheet-head">
      <label class="fld nome-fld"><span>Nome do personagem</span><input id="fx-nome" data-k="nome" type="text" maxlength="60"></label>${ext}
      <label class="fld"><span>Jogador</span><input id="fx-jog" data-k="jogador" type="text" maxlength="40"></label></div></section>
    <section class="card"><div class="head-row"><h3 class="sec">Vida e recursos</h3>
      <label class="def-fld"><span class="lbl">${esc(sis.defNome)}</span><input id="fx-def" data-k="def" type="number" inputmode="numeric"></label></div>
      <div class="recs">${recs}</div></section>
    <section class="card"><div class="head-row"><h3 class="sec">Atributos <small>toque no dado para rolar</small></h3>
      ${sis.vantagem ? `<div class="seg" role="group" aria-label="Tipo de rolagem">${[['normal', 'Normal'], ['vant', 'Vantagem'], ['desv', 'Desvant.']].map(([v, l]) => `<button type="button" data-vant="${v}" aria-pressed="${S.vant === v}">${l}</button>`).join('')}</div>` : ''}</div>
      ${sis.pb ? '<p class="small dim">Bônus de proficiência: <span class="pb" data-calc="pb"></span></p>' : ''}
      ${sis.abaixo ? `<p class="small dim">Teste: rolar ${esc(sis.dado)} e tirar igual ou menos que o atributo.</p>` : (sis.id === 'custom' ? `<p class="small dim">Teste: ${esc(sis.dado)} + atributo contra a DT.</p>` : '')}
      <div class="attrs ${sis.mostraMod ? 'with-mod' : ''}">${attrs}</div></section>
    ${salv || pers ? `<div class="cols2">${salv}${pers}</div>` : ''}
    <div class="cols2">
      <section class="card"><h3 class="sec">Habilidades e rituais</h3><textarea id="fx-hab" data-k="habilidades" rows="6" placeholder="Poderes, rituais, magias, talentos…"></textarea></section>
      <section class="card"><h3 class="sec">Inventário</h3><textarea id="fx-inv" data-k="inventario" rows="6" placeholder="Armas, itens, documentos…"></textarea></section>
    </div>`;
  fillFicha();
}
function fillFicha() {
  const f = minhaFicha(), p = $('#p-ficha'); if (!f || !p || S.fichaKey === 'criar') return;
  $$('[data-k]', p).forEach(inp => {
    if (inp === document.activeElement) return;
    let v = getP(f, inp.dataset.k);
    if (v == null && inp.dataset.k.startsWith('attrs.')) v = sisAtual().attrPad;
    if (inp.type === 'checkbox') inp.checked = !!v;
    else { const s = v == null ? (inp.dataset.num ? '0' : '') : String(v); if (inp.value !== s) inp.value = s; }
  });
  calcFicha(f);
  setHTML($('#rt-ficha'), retratoHTML(ME.id, f));
  const r = S.retratos.get(ME.id) || {};
  setHTML($('#rt-slots'), ESTADOS.map(([k, l]) => { const im = imgSrc(r[k]); return `<div class="slot"><button type="button" class="slot-btn ${im ? 'tem' : ''}" data-rt="${k}" aria-label="Escolher foto: ${l}" ${im ? `style="background-image:url('${im}')"` : ''}>${im ? '' : '+'}</button><span class="lbl">${l}</span>${im ? `<button type="button" class="link-btn" data-rtdel="${k}">tirar</button>` : ''}</div>`; }).join(''));
}
function calcFicha(f) {
  const sis = sisAtual(), ts = new Map(sis.testes(f).map(t => [t.id, t]));
  $$('#p-ficha [data-calc]').forEach(el => {
    const c = el.dataset.calc;
    if (c === 'pb') el.textContent = sgn(sis.pb(f));
    else if (c.startsWith('mod:')) el.textContent = sgn(sis.mod(f.attrs && f.attrs[c.slice(4)]));
    else if (c.startsWith('bonus:')) el.textContent = fmtBonus(ts.get(c.slice(6)));
  });
  $$('#p-ficha [data-bar]').forEach(el => { const r = (f.rec || {})[el.dataset.bar] || {}; const m = num(r.m, 1); el.style.width = Math.max(0, Math.min(100, m > 0 ? num(r.a) / m * 100 : 0)) + '%'; });
}
function editFicha(inp) {
  let v;
  if (inp.type === 'checkbox') v = inp.checked;
  else if (inp.type === 'number' || inp.dataset.num) { if (inp.value === '' || inp.value === '-') return; v = Number(inp.value); if (!Number.isFinite(v)) return; }
  else v = inp.value;
  if (inp.dataset.k === 'jogador') LS.set('mv.jogador', v);
  patchDoc('ficha:' + ME.id, mkP(inp.dataset.k, v), inp.tagName === 'TEXTAREA' || inp.type === 'text' ? 900 : 450);
  const f = minhaFicha(); calcFicha(f); setHTML($('#rt-ficha'), retratoHTML(ME.id, f));
}
function deltaRec(btn) {
  const f = minhaFicha(); if (!f) return;
  const k = btn.dataset.rk, a = num(getP(f, 'rec.' + k + '.a')) + Number(btn.dataset.delta);
  patchDoc('ficha:' + ME.id, { rec: { [k]: { a } } }, 350);
  fillFicha();
}
async function criarFicha() {
  const nome = $('#pc-nome').value.trim().slice(0, 60), jog = $('#pc-jog').value.trim().slice(0, 40);
  if (!nome) { $('#pc-nome').focus(); return toast('Dê um nome ao seu personagem.'); }
  LS.set('mv.jogador', jog);
  try { await api('ficha.criar', { ficha: fichaNova(sisAtual(), nome, jog) }); } catch (e) { falha(e); }
}
async function trocarRetrato(file) {
  const estado = S.imgAlvo; if (!estado) return;
  try { const img = await imgRetrato(file); await api('retrato', { estado, img }); toast('Retrato salvo.'); }
  catch (e) { falha(e); }
}

/* ================= rolagens ================= */
const quemSou = () => S.mestre ? 'Mestre' : ((minhaFicha() || {}).nome || 'Jogador');
function rolarLocal(spec) {
  const grupos = spec.grupos.map(g => { const r = rolarDados(g); return { ...g, v: r.v, kept: r.kept, soma: r.soma }; });
  const soma = grupos.reduce((s, g) => s + g.sign * g.soma, 0), total = spec.modo === 'abaixo' ? soma : soma + (spec.bonus || 0);
  return { id: 'l' + rid(), ts: Date.now(), autorId: ME.id, quem: spec.quem, rotulo: spec.rotulo, grupos: grupos.map(({ soma: _s, ...g }) => g), bonus: spec.modo === 'abaixo' ? 0 : (spec.bonus || 0), total, modo: spec.modo, alvo: spec.modo === 'abaixo' ? spec.alvo : null, dt: null, dtVisivel: true, sucesso: spec.modo === 'abaixo' ? total <= spec.alvo : null, pedidoId: null, oculta: false, _local: true };
}
async function enviarRolagem(spec, privado) {
  if (privado) { const e = rolarLocal(spec); S.logLocal.unshift(e); S.logLocal = S.logLocal.slice(0, 40); S.ultimo = e; filaDado(e); renderLog(); renderTray(); return; }
  try {
    const { r } = await api('rolar', spec);
    if (!S.vistos.has(r.id)) { S.vistos.add(r.id); S.log.unshift(r); }
    S.ultimo = r; filaDado(r); renderLog(); renderTray(); renderBanners(); renderPedidoAtivo();
  } catch (e) { falha(e); if (spec.pedidoId) S.pedidosFeitos.delete(spec.pedidoId); renderBanners(); }
}
function rolarTeste(id, opts = {}) {
  const f = minhaFicha(); if (!f) return;
  const p = opts.pedido || null;
  const t = testeDe(f, id, p && p.vant && p.vant !== 'normal' ? p.vant : S.vant);
  if (!t) return toast('Esse teste não existe nesta ficha.', 'bad');
  if (p) S.pedidosFeitos.add(p.id);
  const priv = !p && $('#privado') && $('#privado').checked;
  enviarRolagem({ grupos: [{ ...t.dice, sign: 1 }], bonus: t.modo === 'abaixo' ? 0 : t.bonus, modo: t.modo, alvo: t.alvo, quem: f.nome || 'Sem nome', rotulo: t.nome + (t.extra ? ' (' + t.extra + ')' : ''), pedidoId: p ? p.id : null, extra: t.extra || null }, priv);
  renderBanners();
}
function rolarExpr(parsed) {
  const priv = $('#privado') && $('#privado').checked;
  const extra = S.mestre ? { suspense: ($('#dd-susp') || {}).value || '', segurar: !!($('#dd-segurar') && $('#dd-segurar').checked) } : {};
  enviarRolagem({ grupos: parsed.grupos, bonus: parsed.bonus, modo: 'livre', quem: quemSou(), rotulo: parsed.texto, oculta: S.mestre && priv, ...extra }, !S.mestre && priv);
}
function rolarLivre(faces) {
  const n = S.dq, m = S.dm;
  rolarExpr({ grupos: [{ n, faces, keep: null, keepN: null, sign: 1 }], bonus: m, texto: `${n > 1 ? n : ''}d${faces}${m ? (m > 0 ? '+' : '-') + Math.abs(m) : ''}` });
}
function facesHTML(e) {
  const out = [];
  (e.grupos || []).forEach((g, gi) => {
    if (gi > 0 || g.sign < 0) out.push(`<span class="op">${g.sign < 0 ? '−' : '+'}</span>`);
    const d20 = g.faces === 20 && e.modo !== 'abaixo';
    (g.v || []).forEach((x, i) => out.push(`<span class="die ${g.kept[i] ? '' : 'drop'} ${d20 && g.kept[i] && x === 20 ? 'nat20' : ''} ${d20 && g.kept[i] && x === 1 ? 'nat1' : ''}" title="d${g.faces}">${x}</span>`));
  });
  if (e.bonus) out.push(`<span class="op">${e.bonus < 0 ? '−' : '+'} ${Math.abs(e.bonus)}</span>`);
  if (e.modo === 'abaixo' && e.alvo != null) out.push(`<span class="op">alvo ≤ ${e.alvo}</span>`);
  return out.join('');
}
function natClasse(e) {
  if (!e.grupos || e.modo === 'abaixo' || e.grupos.length !== 1) return '';
  const g = e.grupos[0]; if (g.faces !== 20 || !g.v) return '';
  const k = g.v.filter((x, i) => g.kept[i]); if (k.length !== 1) return '';
  return k[0] === 20 ? 'nat20' : k[0] === 1 ? 'nat1' : '';
}
function resultadoChip(e) {
  if (e.sucesso == null) return '';
  const dtTxt = e.dt != null && e.modo !== 'abaixo' ? ` · DT ${e.dt}` : '';
  return e.sucesso ? `<span class="chip ok">Passou${dtTxt}</span>` : `<span class="chip bad">Falhou${dtTxt}</span>`;
}
function itemLog(e) {
  if (e.oculta && !S.mestre) return `<li class="ri secret"><span><b>Mestre</b> rolou escondido · <time>${quando(e.ts)}</time></span></li>`;
  if (e.segurada && e.total == null) return `<li class="ri seg"><div class="ri-head"><b>${esc(e.quem)}</b> · ${esc(e.rotulo)}<time>${quando(e.ts)}</time> <span class="chip veu">o mestre está segurando</span></div><div class="ri-total">?</div><div class="ri-body"></div></li>`;
  const tags = (e._local ? ' <span class="chip dim">só você viu</span>' : '') + (e.oculta ? ' <span class="chip veu">escondido</span>' : '') + (e.pedidoId ? ' <span class="chip dim">pedido</span>' : '') + (e.segurada && S.mestre ? ` <span class="chip veu">segurado</span> <button type="button" class="mini mini-txt" data-rev="${esc(e.id)}">Revelar</button>` : '');
  return `<li class="ri ${e.autorId === ME.id ? 'mine' : ''} ${natClasse(e)}"><div class="ri-head"><b>${esc(e.quem)}</b> · ${esc(e.rotulo)}<time>${quando(e.ts)}</time>${tags}</div><div class="ri-total">${e.total}</div><div class="ri-body">${facesHTML(e)} ${resultadoChip(e)}</div></li>`;
}
function renderLog() {
  const ol = $('#log'); if (!ol) return;
  const itens = [...S.log, ...S.logLocal].sort((a, b) => b.ts - a.ts).slice(0, 60);
  setHTML(ol, itens.length ? itens.map(itemLog).join('') : '<li class="vazio">Nenhuma rolagem ainda. Tudo que a mesa rolar aparece aqui, ao vivo.</li>');
}
function renderTray() {
  const t = $('#tray-last'), e = S.ultimo; if (!t || !e) return;
  t.innerHTML = `<div class="tl"><span class="small dim">${esc(e.rotulo)}</span><span class="tl-total">${e.total == null ? '?' : e.total}</span><span class="ri-body" style="justify-content:center">${facesHTML(e)} ${resultadoChip(e)}</span></div>`;
}

/* ================= overlay do dado, com suspense ================= */
// Cada rolagem vira um "slot" na tela, e várias aparecem juntas. O nível de suspense vem do servidor,
// escolhido antes do resultado, e decide o tempo de cada fase: [antes, girando, segurando o fôlego, mostrando].
const PERFIS = { rapido: [0, 420, 0, 1500], normal: [0, 760, 0, 2000], tenso: [750, 2300, 500, 2700], dramatico: [1500, 3900, 1100, 3600] };
const ORDEM_SUSP = ['rapido', 'normal', 'tenso', 'dramatico'];
const SLOTS = [];
function hashStr(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const camadaOn = k => !(S.mesa && S.mesa.palco && S.mesa.palco.camadas && S.mesa.palco.camadas[k] === false);
const nivelDe = r => reduz() ? 'rapido' : (PERFIS[r.suspense] ? r.suspense : 'normal');
function dadosVisuais(r) {
  const gs = r.grupos || [];
  if (gs.length === 1 && gs[0].n >= 1 && gs[0].n <= 5) {
    const g = gs[0];
    return Array.from({ length: g.n }, (_, i) => ({ faces: g.faces, v: g.v ? g.v[i] : null, kept: g.kept ? !!g.kept[i] : true, total: false }));
  }
  const max = Math.max(2, gs.reduce((s, g) => s + (g.sign < 0 ? 0 : g.n * g.faces), 0) + (r.bonus || 0));
  return [{ faces: (gs[0] || {}).faces || 20, v: r.total, kept: true, total: true, max }];
}
// o dado que decide pousa por último
function ordemPouso(vis) {
  const idx = vis.map((_, i) => i);
  if (vis.length > 1 && vis.filter(d => d.kept).length === 1) idx.sort((a, b) => (vis[a].kept ? 1 : 0) - (vis[b].kept ? 1 : 0) || a - b);
  return idx;
}
// quanto o dado decisivo precisa tirar, pra provocar em volta disso no dramático
function alvoDecisivo(r, vis) {
  const k = vis.filter(d => d.kept);
  if (k.length !== 1 || k[0].total) return null;
  if (r.modo === 'abaixo') return r.alvo != null ? r.alvo : null;
  return r.dt != null ? r.dt - (r.bonus || 0) : null;
}
function filaDado(r) {
  if (S.modo === 'home' || !r || !r.id) return;
  if (S.modo === 'tela' && !camadaOn('dados')) return;
  if (SLOTS.some(s => s.r.id === r.id)) return;
  while (SLOTS.length >= 6) fechaSlot(SLOTS[0], true);
  const el = document.createElement('div');
  const s = { r, el, t: [], iv: 0, fase: 'novo', nivel: 'normal', vis: [] };
  SLOTS.push(s); $('#dv-palco').appendChild(el);
  iniciaSlot(s);
}
function fechaSlot(s, ja) {
  s.t.forEach(clearTimeout); s.t = []; clearInterval(s.iv);
  const i = SLOTS.indexOf(s); if (i >= 0) SLOTS.splice(i, 1);
  if (ja || reduz()) { s.el.remove(); atualizaOv(); }
  else { s.el.classList.add('sai'); atualizaOv(); setTimeout(() => { s.el.remove(); atualizaOv(); }, 360); }
}
function fechaDado() { while (SLOTS.length) fechaSlot(SLOTS[0], true); const p = $('#dv-palco'); if (p) p.innerHTML = ''; atualizaOv(); }
function atualizaOv() {
  const ov = $('#dado-ov'), pal = $('#dv-palco'); if (!ov) return;
  if (!SLOTS.length && !pal.children.length) { ov.hidden = true; return; }
  let top = 'rapido';
  for (const s of SLOTS) if (ORDEM_SUSP.indexOf(s.nivel) > ORDEM_SUSP.indexOf(top)) top = s.nivel;
  ov.className = 'dado-ov n-' + top + (ov._livre ? ' pos-livre' : ''); ov.dataset.n = String(Math.max(1, SLOTS.length)); ov.hidden = false;
}
function iniciaSlot(s) {
  const r = s.r, el = s.el, secreto = !!r.oculta && !S.mestre, mestreSeg = !!r.segurada && S.mestre && r.total != null;
  s.secreto = secreto;
  s.nivel = secreto || r._local ? (reduz() ? 'rapido' : 'normal') : nivelDe(r);
  s.rng = mulberry(hashStr(r.id));
  s.vis = secreto ? [{ faces: 20, v: null, kept: true, total: true, max: 20 }] : dadosVisuais(r);
  const sis = sisAtual();
  const dt = secreto ? '' : r.modo === 'abaixo' ? (r.alvo != null ? 'alvo ≤ ' + r.alvo : '') : (r.dt != null ? sis.dtNome + ' ' + r.dt : '');
  el.className = 'dv-slot n-' + s.nivel + (secreto ? ' secreto' : '') + (mestreSeg ? ' seg-mestre' : '');
  el.innerHTML = `<div class="dv-quem">${esc(secreto ? 'O mestre' : r.quem)}</div><div class="dv-rot">${esc(secreto ? 'rolou alguma coisa em segredo…' : r.rotulo)}</div>${dt ? `<div class="dv-dt">${esc(dt)}</div>` : ''}
    <div class="dv-dados${s.vis.length > 1 ? ' multi' : ''}">${s.vis.map(d => `<div class="dv-d"><div class="dv-svg">${dieSvg(d.faces)}</div><span class="dv-n">?</span></div>`).join('')}</div>
    <div class="dv-total"></div><div class="dv-faces"></div><div class="dv-ver"></div><div class="dv-acoes"></div>`;
  atualizaOv();
  if (mestreSeg) return mostraSegMestre(s);
  const pre = PERFIS[s.nivel][0];
  const segue = () => (s.r.segurada && s.r.total == null) ? esperaSlot(s) : giraSlot(s);
  if (pre) { el.classList.add('pre'); som('batida'); if (s.nivel === 'dramatico') { som('tensao'); s.t.push(setTimeout(() => som('batida'), 760)); } s.t.push(setTimeout(segue, pre)); }
  else segue();
}
// o mestre segurou: o dado fica girando devagar até ele revelar
function esperaSlot(s) {
  s.fase = 'espera'; s.el.classList.remove('pre'); s.el.classList.add('espera');
  $('.dv-ver', s.el).textContent = 'O mestre está segurando o resultado…';
  const ns = $$('.dv-n', s.el); clearInterval(s.iv);
  s.iv = setInterval(() => ns.forEach((n, i) => { n.textContent = 1 + Math.floor(Math.random() * (s.vis[i].max || s.vis[i].faces)); }), 180);
  atualizaOv();
}
function revelaSlot(r) {
  const s = SLOTS.find(x => x.r.id === r.id);
  if (S.mestre) {
    if (s && s.el.classList.contains('seg-mestre')) { s.r = r; setHTML($('.dv-acoes', s.el), '<span class="chip ok">Revelado pra mesa</span>'); s.t.forEach(clearTimeout); s.t = [setTimeout(() => fechaSlot(s), 1500)]; }
    return;
  }
  if (!s) { filaDado(r); return; }
  s.r = r; s.nivel = s.secreto ? s.nivel : nivelDe(r);
  s.el.classList.remove(...ORDEM_SUSP.map(n => 'n-' + n)); s.el.classList.add('n-' + s.nivel);
  atualizaOv();
  if (s.fase !== 'espera') return;
  clearInterval(s.iv); giraSlot(s);
}
function giraSlot(s) {
  const r = s.r, nivel = s.nivel, [, giro, pausa] = PERFIS[nivel];
  s.fase = 'gira'; s.el.classList.remove('pre', 'espera'); s.el.classList.add('gira');
  $('.dv-ver', s.el).textContent = '';
  clearInterval(s.iv);
  if (!s.secreto) s.vis = dadosVisuais(r);
  const dEls = $$('.dv-d', s.el), vis = s.vis;
  if (dEls.length !== vis.length) return pousaFinal(s);
  som('dado');
  if (reduz()) { s.t.push(setTimeout(() => pousaFinal(s), 120)); return; }
  const ordem = ordemPouso(vis), ult = ordem[ordem.length - 1], dram = nivel === 'dramatico';
  dEls[ult].classList.add('decisivo');
  const desac = dram ? 270 : nivel === 'tenso' ? 175 : 0;
  const quando = {};
  ordem.forEach((idx, j) => { quando[idx] = j === ordem.length - 1 || !desac ? giro : dram ? giro * (.4 + .42 * j / Math.max(1, ordem.length - 1)) : giro * .7; });
  const need = s.secreto ? null : alvoDecisivo(r, vis);
  const t0 = performance.now(), pousados = new Set();
  const passo = () => {
    if (!s.el.isConnected || s.fase !== 'gira') return;
    const pass = performance.now() - t0, k = Math.min(1, pass / giro);
    for (const idx of ordem) if (idx !== ult && !pousados.has(idx) && pass >= quando[idx]) { pousados.add(idx); pousaDado(s, dEls[idx], vis[idx]); }
    if (pass >= giro) return pausa && !s.secreto ? suspenso(s, pausa) : pousaFinal(s);
    for (let i = 0; i < dEls.length; i++) {
      if (pousados.has(i)) continue;
      const d = vis[i]; let v;
      if (d.total) v = 1 + Math.floor(s.rng() * (d.max || d.faces));
      else if (dram && need != null && i === ult && k > .6) v = Math.max(1, Math.min(d.faces, need - 2 + Math.floor(s.rng() * 5)));
      else v = 1 + Math.floor(s.rng() * d.faces);
      dEls[i].querySelector('.dv-n').textContent = v;
    }
    const iv = desac ? 45 + k * k * desac : 55;
    if (desac && iv > 90) som('tique');
    s.t.push(setTimeout(passo, iv));
  };
  passo();
}
function pousaDado(s, dEl, d) {
  if (!dEl || dEl.classList.contains('pousou')) return;
  dEl.querySelector('.dv-n').textContent = s.secreto ? '?' : (d.v != null ? d.v : '?');
  dEl.classList.add('pousou'); if (!d.kept) dEl.classList.add('drop');
  if (!s.secreto && !d.total && d.kept && d.faces === 20 && s.r.modo !== 'abaixo') { if (d.v === 20) dEl.classList.add('nat20'); else if (d.v === 1) dEl.classList.add('nat1'); }
  if (s.nivel === 'tenso' || s.nivel === 'dramatico') som('toque');
}
// segurando o fôlego: o dado que decide treme, borrado, antes de mostrar
function suspenso(s, pausa) {
  s.fase = 'suspenso'; s.el.classList.add('suspenso');
  if (s.nivel === 'dramatico') som('batida');
  s.t.push(setTimeout(() => pousaFinal(s), pausa));
}
function pousaFinal(s) {
  const r = s.r, nivel = s.nivel, forte = nivel === 'tenso' || nivel === 'dramatico';
  s.fase = 'pousou';
  const dEls = $$('.dv-d', s.el);
  s.vis.forEach((d, i) => pousaDado(s, dEls[i], d));
  s.el.classList.remove('gira', 'suspenso'); s.el.classList.add('pousou');
  let extra = 0;
  if (s.secreto) som('toque');
  else {
    const nat = natClasse(r), k = s.vis.filter(d => d.kept);
    const escondeTotal = (s.vis.length === 1 && s.vis[0].total) || (k.length === 1 && !k[0].total && k[0].v === r.total);
    $('.dv-total', s.el).textContent = escondeTotal || r.total == null ? '' : r.total;
    $('.dv-faces', s.el).innerHTML = facesHTML(r) + ' ' + resultadoChip(r);
    const ver = $('.dv-ver', s.el);
    if (nat === 'nat20') { s.el.classList.add('crit'); ver.textContent = 'Crítico'; som('crit'); extra = 800; }
    else if (nat === 'nat1') { s.el.classList.add('desastre'); ver.textContent = 'Desastre'; som('desastre'); extra = 800; }
    else if (r.sucesso === true) { s.el.classList.add('passou'); if (forte) { ver.textContent = 'Passou'; som('sucesso'); } }
    else if (r.sucesso === false) { s.el.classList.add('falhou'); if (forte) { ver.textContent = 'Falhou'; som('falhou'); } }
    if (forte) som('impacto');
    if (nivel === 'dramatico' && !reduz()) tremeTela();
  }
  s.t.push(setTimeout(() => fechaSlot(s), PERFIS[nivel][3] + extra));
}
// o mestre vê o resultado segurado na hora, com os botões de revelar
function mostraSegMestre(s) {
  const r = s.r; s.fase = 'pousou'; s.nivel = 'normal';
  const dEls = $$('.dv-d', s.el);
  s.vis.forEach((d, i) => { const dEl = dEls[i]; dEl.querySelector('.dv-n').textContent = d.v != null ? d.v : '?'; dEl.classList.add('pousou'); if (!d.kept) dEl.classList.add('drop'); });
  s.el.classList.add('pousou');
  const k = s.vis.filter(d => d.kept);
  $('.dv-total', s.el).textContent = (s.vis.length === 1 && s.vis[0].total) || (k.length === 1 && k[0].v === r.total) ? '' : r.total;
  $('.dv-faces', s.el).innerHTML = facesHTML(r) + ' ' + resultadoChip(r);
  $('.dv-ver', s.el).innerHTML = '<span class="chip veu">Segurado · só você vê</span>';
  $('.dv-acoes', s.el).innerHTML = `<button type="button" class="btn sm veu" data-rev="${esc(r.id)}">Revelar</button><button type="button" class="btn sm primary" data-rev="${esc(r.id)}" data-revs="dramatico">Revelar com drama</button>`;
  som('toque'); atualizaOv();
  s.t.push(setTimeout(() => fechaSlot(s), 20000));
}
let tremeT = 0;
function tremeTela() {
  const al = $$('.abalavel'); al.forEach(a => a.classList.remove('fx-tremor')); void document.body.offsetWidth;
  al.forEach(a => a.classList.add('fx-tremor')); clearTimeout(tremeT); tremeT = setTimeout(() => al.forEach(a => a.classList.remove('fx-tremor')), 900);
}
function revelar(id, suspense) {
  const d = id ? { id } : { todas: true };
  if (suspense) d.suspense = suspense;
  api('rolagem.revelar', d).then(j => { if (!id && j && !j.n) toast('Nenhum resultado esperando.'); }).catch(falha);
}

/* painel de dados */
function buildDados(c) {
  c.innerHTML = `<section class="card">
    <div class="tray-last" id="tray-last"><span class="dim small">Escolha um dado. Todo mundo da mesa vê o resultado.</span></div>
    <div class="dice-grid">${[4, 6, 8, 10, 12, 20, 100].map(f => `<button type="button" class="die-btn" data-f="${f}" aria-label="Rolar d${f}">${dieSvg(f)}<span>d${f}</span></button>`).join('')}</div>
    <div class="dice-opts">
      <div class="stepper"><span class="lbl">Quantos</span><button type="button" data-st="q" data-d="-1" aria-label="Menos dados">−</button><output id="dq">${S.dq}</output><button type="button" data-st="q" data-d="1" aria-label="Mais dados">+</button></div>
      <div class="stepper"><span class="lbl">Bônus</span><button type="button" data-st="m" data-d="-1" aria-label="Diminuir bônus">−</button><output id="dm">${sgn(S.dm)}</output><button type="button" data-st="m" data-d="1" aria-label="Aumentar bônus">+</button></div>
    </div>
    <form id="expr-form" class="row-form" autocomplete="off"><input id="expr" placeholder="Ex.: 2d6+3 ou 4d6kh3" aria-label="Fórmula de dados" autocapitalize="off" spellcheck="false"><button class="btn" type="submit">Rolar</button></form>
    <label class="sw"><input type="checkbox" id="privado"><span>${S.mestre ? 'Rolar escondido dos jogadores' : 'Só pra mim (não vai pro histórico)'}</span></label>
    ${S.mestre ? `<div class="grid2"><label class="fld"><span>Suspense desta rolagem</span><select id="dd-susp"><option value="">Padrão da mesa</option>${SUSP_OPC.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label></div>
    <label class="sw"><input type="checkbox" id="dd-segurar"><span>Segurar o resultado (só eu vejo até revelar)</span></label>` : ''}
  </section>
  <div class="log-head"><h3 class="sec">Histórico</h3>${S.mestre ? '<button type="button" id="log-limpar" class="btn ghost sm">Limpar histórico</button>' : ''}</div>
  <ol class="log" id="log"></ol>
  <p class="small dim">Fórmulas: <b>kh3</b> fica com os 3 maiores, <b>kl1</b> com o menor. Ex.: 2d20kh1 é vantagem.</p>`;
  renderLog(); renderTray();
}
let limparArmado = 0;
async function limparLog(btn) {
  if (Date.now() - limparArmado > 4000) { limparArmado = Date.now(); btn.textContent = 'Toque de novo para apagar'; setTimeout(() => { if (btn.isConnected) btn.textContent = 'Limpar histórico'; }, 4000); return; }
  limparArmado = 0;
  try { await api('log.limpar'); S.logLocal = []; renderLog(); toast('Histórico apagado.'); } catch (e) { falha(e); }
  if (btn.isConnected) btn.textContent = 'Limpar histórico';
}

/* ================= aba Mesa ================= */
function buildMesaPanel() {
  $('#p-mesa').innerHTML = `
    <section class="card"><div class="mesa-info"><div><span class="lbl">Código da mesa</span><div class="big-code">${esc(S.code)}</div></div>
      <button type="button" class="btn" id="mi-copiar">Copiar código</button></div>
      <p class="small dim">${S.mestre ? 'Os jogadores abrem este mesmo site no celular e entram com o código, ou apontam a câmera pro QR code.' : 'É só passar este código pra quem for entrar na mesa.'}</p>
      ${S.mestre ? '<div id="mi-convite"></div>' : ''}
      <label class="sw"><input type="checkbox" id="amb-local" ${ambLocal() ? 'checked' : ''}><span>Mostrar clima e ambiente neste aparelho</span></label>
      <label class="vol vol-local"><span class="lbl">Volume deste aparelho</span><input type="range" id="vol-local" min="0" max="100" value="${Math.round(volLocal() * 100)}" aria-label="Volume deste aparelho"><output id="vol-local-o">${Math.round(volLocal() * 100)}</output></label></section>
    <div id="ini-view"></div>
    <div id="pista-view"></div>
    <div class="head-row"><h3 class="sec">Investigadores</h3>${S.mestre ? `<div class="passo"><span class="lbl">Passo</span><div class="seg" role="group" aria-label="Quanto cada toque soma ou tira">${[1, 5, 10].map(n => `<button type="button" data-passo="${n}" aria-pressed="${S.passo === n}">${n}</button>`).join('')}</div></div>` : ''}</div>
    <div class="pcs" id="cards"></div>`;
  if (S.mestre) mostraConvite();
}
function renderMesaPanel() {
  const box = $('#cards'); if (!box || !S.mesa) return;
  const sis = sisAtual(), fs = fichasArr(), ini = S.mesa.iniciativa || {};
  setHTML($('#ini-view'), ini.lista && ini.lista.length ? `<section class="card"><div class="head-row"><h3 class="sec">Iniciativa</h3><span class="lbl">Rodada ${num(ini.rodada, 1)}</span></div>
    <ol class="ini-list">${ini.lista.map((x, i) => `<li class="${i === ini.turno ? 'now' : ''} ${x.fichaId && x.fichaId === ME.id ? 'me' : ''}"><span class="ini-v">${num(x.valor)}</span><span class="ini-n">${esc(x.nome)}</span>${i === ini.turno ? '<span class="chip">vez</span>' : ''}</li>`).join('')}</ol></section>` : '');
  setHTML($('#pista-view'), S.pista && S.pista.ativo ? `<section class="card"><div class="head-row"><h3 class="sec">Pista na mesa</h3><button type="button" class="btn veu sm" id="bn-pista2">Ver de novo</button></div>${S.pista.legenda ? `<p class="dim">${esc(S.pista.legenda)}</p>` : ''}</section>` : '');
  if (!fs.length) { setHTML(box, `<div class="vazio">Ninguém criou personagem ainda.${S.mestre ? ` Mande o código <b>${esc(S.code)}</b> para os jogadores.` : ''}</div>`); return; }
  setHTML(box, fs.map(f => {
    const uid = f.donoId, sub = sis.sub(f), aberto = S.abertos.has(uid), g = golpe(f);
    const bars = sis.recursos.map(([k, l], i) => barraHTML(f, k, l, i, S.mestre)).join('');
    let det = '';
    if (aberto) {
      const ts = sis.testes(f);
      const atr = sis.attrs.map(([k, n]) => { const v = num((f.attrs || {})[k], sis.attrPad); return `<span>${esc(k.length <= 4 ? k.toUpperCase() : n.slice(0, 3).toUpperCase())} ${v}${sis.mostraMod ? ' (' + sgn(sis.mod(v)) + ')' : ''}</span>`; }).join('');
      const treinadas = sis.pericias ? ts.filter(t => t.id.startsWith('p:') && (f.prof || {})[t.id.slice(2)]).map(t => esc(t.nome) + ' ' + fmtBonus(t)).join(', ') : '';
      det = `<div class="pc-det"><div class="pc-attrs">${atr}</div>${treinadas ? `<div class="small"><span class="lbl">Perícias</span><br>${treinadas}</div>` : ''}${f.habilidades ? `<div><span class="lbl">Habilidades</span><div class="pc-txt">${esc(f.habilidades)}</div></div>` : ''}${f.inventario ? `<div><span class="lbl">Inventário</span><div class="pc-txt">${esc(f.inventario)}</div></div>` : ''}${S.mestre ? `<label class="fld"><span>Expressão do retrato</span><select data-face="${esc(uid)}">${FACES.map(([v, l]) => `<option value="${v}" ${(f.face || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}${S.mestre || uid === ME.id ? `<button type="button" class="link-btn" data-remover="${esc(uid)}">${S.remover === uid ? 'Toque de novo para remover' : 'Remover da mesa'}</button>` : ''}</div>`;
    }
    const focado = S.mestre && ((S.mesa.palco || {}).foco || {}).ent === 'f:' + uid;
    return `<article class="pc ${uid === ME.id ? 'me' : ''}"><div class="pc-main">${retratoHTML(uid, f, g)}<div class="pc-info"><div class="pc-top"><div><h4>${esc(f.nome || 'Sem nome')}</h4><div class="pc-sub"><span class="on-dot ${S.online.has(uid) ? 'on' : ''}" title="${S.online.has(uid) ? 'online' : 'fora'}"></span>${esc(sub)}${sub && f.jogador ? ' · ' : ''}${f.jogador ? esc(f.jogador) : ''}</div></div><span class="def-badge"><small>${esc(sis.defNome)}</small>${num(f.def, sis.defPad)}</span></div>${bars}</div></div>${det}<div class="pc-links"><button type="button" class="link-btn" data-ver="${esc(uid)}">${aberto ? 'Esconder ficha' : 'Ver ficha'}</button>${S.mestre ? `<button type="button" class="link-btn" data-foco="f:${esc(uid)}">${focado ? 'Tirar destaque' : 'Destacar na transmissão'}</button>` : ''}</div></article>`;
  }).join(''));
}
function mestreDelta(btn) {
  const uid = btn.dataset.uid, k = btn.dataset.rk, f = fichaDe(uid); if (!f) return;
  const a = num(getP(f, 'rec.' + k + '.a')) + Number(btn.dataset.pv) * S.passo;
  patchDoc('ficha:' + uid, { rec: { [k]: { a } } }, 350);
  renderMesaPanel(); if (uid === ME.id) fillFicha();
}
async function removerFicha(uid) {
  if (S.remover !== uid) { S.remover = uid; renderMesaPanel(); setTimeout(() => { if (S.remover === uid) { S.remover = null; renderMesaPanel(); } }, 4000); return; }
  S.remover = null;
  try { await api('ficha.remover', { uid }); toast('Ficha removida.'); } catch (e) { falha(e); }
}

/* ================= aba Mestre ================= */
const EFEITOS = [['trovao', 'Trovão'], ['glitch', 'Glitch'], ['tremor', 'Tremor'], ['apagao', 'Apagão'], ['susto', 'Susto'], ['vulto', 'Vulto'], ['olhos', 'Olhos no escuro'], ['sussurro', 'Sussurros'], ['batidas', 'Batidas na porta'], ['explosao', 'Explosão'],
  ['sangue', 'Coração'], ['respingo', 'Sangue na tela'], ['vidro', 'Vidro quebrando'], ['tiro', 'Tiro'], ['flash', 'Flash'], ['distorcao', 'Distorção'], ['inverter', 'Inverter cores'], ['sino', 'Sino'], ['passos', 'Passos'], ['rangido', 'Porta rangendo'], ['respiracao', 'Respiração']];
const FX_COR = { sangue: 'primary', tiro: 'primary', explosao: 'primary', respingo: 'primary', glitch: 'veu', sussurro: 'veu', olhos: 'veu', vulto: 'veu', distorcao: 'veu', inverter: 'veu' };
const AMBIENTES = [['chuva', 'Chuva'], ['tempestade', 'Tempestade'], ['neve', 'Neve'], ['neblina', 'Neblina'], ['vento', 'Vento'], ['coracao', 'Coração'], ['brasas', 'Brasas'], ['fogo', 'Incêndio'], ['cinzas', 'Cinzas'], ['estatica', 'Estática'], ['vhs', 'Fita VHS'],
  ['luz', 'Luz falhando'], ['sangue', 'Sangue'], ['escuro', 'Escuridão'], ['paranoia', 'Paranoia'], ['espiritos', 'Espíritos'], ['olhos', 'Olhos no escuro'], ['aurora', 'Aurora'], ['submerso', 'Debaixo d’água'], ['relogio', 'Relógio'], ['grilos', 'Noite com grilos']];
const testesModelo = () => { const sis = sisAtual(); return sis.testes(fichaNova(sis, '')); };
function buildMestre() {
  const sis = sisAtual(), key = S.code + '|' + sisKey();
  if (S.mestreKey === key) { syncAlvos(); return; }
  S.mestreKey = key;
  const ts = testesModelo(), grupos = [...new Set(ts.map(t => t.grupo))], dtIni = S.pdDt != null ? S.pdDt : sis.dtPad, m = S.mesa;
  const base = location.origin + location.pathname;
  $('#p-mestre').innerHTML = `
    <section class="card">
      <h3 class="sec">Pedir um teste <small>veja quanto cada um precisa tirar</small></h3>
      <div class="grid2">
        <label class="fld"><span>Teste</span><select id="pd-teste">${grupos.map(g => `<optgroup label="${esc(g)}">${ts.filter(t => t.grupo === g).map(t => `<option value="${esc(t.id)}">${esc(t.nome)}</option>`).join('')}</optgroup>`).join('')}</select></label>
        <label class="fld"><span>${sis.abaixo ? 'Ajuste no alvo (+ fica mais fácil)' : 'Dificuldade (DT)'}</span><input id="pd-dt" type="number" inputmode="numeric" value="${dtIni}"></label>
        ${sis.vantagem ? '<label class="fld"><span>Rolagem</span><select id="pd-vant"><option value="normal">Normal</option><option value="vant">Com vantagem</option><option value="desv">Com desvantagem</option></select></label>' : ''}
        <label class="fld"><span>Quem rola</span><select id="pd-alvo"><option value="todos">Todos</option></select></label>
        <label class="fld"><span>Suspense</span><select id="pd-susp">${SUSP_OPC.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
      </div>
      <div><span class="lbl">Referência</span><div class="dt-chips" id="pd-chips">${sis.dts.map(([l, v]) => `<button type="button" data-dtv="${v}" aria-pressed="${v === dtIni}">${esc(l)}<b>${sis.abaixo ? sgn(v) : v}</b></button>`).join('')}</div></div>
      <ul class="chances" id="pd-chances"></ul>
      <label class="sw"><input type="checkbox" id="pd-mostrar" checked><span>Mostrar a ${sis.abaixo ? 'dificuldade' : 'DT'} para os jogadores</span></label>
      <label class="sw"><input type="checkbox" id="pd-segurar"><span>Segurar os resultados até eu revelar</span></label>
      <button type="button" class="btn primary wide" id="pd-enviar">Pedir teste</button>
    </section>
    <section class="card" id="pd-ativo" hidden></section>
    <section class="card palco-aviso"><h3 class="sec">Clima, efeitos, música e chefe</h3><p class="small dim">Agora ficam na aba <b>Palco</b>, junto com tudo que aparece na transmissão.</p><button type="button" class="btn veu" data-tab="palco">Abrir o Palco</button></section>
    <section class="card">
      <h3 class="sec">Cenas e mapas <small>cenário vira fundo da transmissão; mapa ganha tokens</small></h3>
      <div class="cenas" id="cenas-lista"></div>
      <div class="cfg">
        <span class="lbl">Nova cena</span>
        <div class="grid2">
          <label class="fld"><span>Nome</span><input id="sc-nome" maxlength="50" placeholder="Ex.: Porão da mansão"></label>
          <label class="fld"><span>Tipo</span><select id="sc-tipo"><option value="cenario">Cenário (fundo)</option><option value="mapa">Mapa (com tokens)</option></select></label>
          <label class="fld" id="sc-grade-f" hidden><span>Quadrados na largura (0 = sem grade)</span><input id="sc-grade" type="number" inputmode="numeric" min="0" max="80" value="0"></label>
        </div>
        <div class="btn-row" style="align-items:center"><button type="button" class="btn" id="sc-escolher">Escolher imagem</button><span id="sc-prev"></span></div>
        <label class="sw"><input type="checkbox" id="sc-mostrar" checked><span>Mostrar assim que adicionar</span></label>
        <button type="button" class="btn primary wide" id="sc-salvar">Adicionar cena</button>
      </div>
    </section>
    <section class="card">
      <div class="head-row"><h3 class="sec">Inimigos e NPCs</h3><div class="passo"><span class="lbl">Passo</span><div class="seg" role="group" aria-label="Quanto cada toque soma ou tira">${[1, 5, 10].map(n => `<button type="button" data-passo="${n}" aria-pressed="${S.passo === n}">${n}</button>`).join('')}</div></div></div>
      <div class="lista-col" id="npcs-lista"></div>
      <form id="npc-novo" class="cfg" autocomplete="off">
        <span class="lbl">Novo inimigo ou NPC</span>
        <div class="grid2">
          <label class="fld"><span>Nome</span><input id="nn-nome" maxlength="40" placeholder="Ex.: Zumbi de Sangue"></label>
          <label class="fld"><span>Tipo</span><select id="nn-tipo"><option value="inimigo">Inimigo</option><option value="npc">NPC</option><option value="aliado">Aliado</option></select></label>
          <label class="fld"><span>Vida</span><input id="nn-pv" type="number" inputmode="numeric" value="20"></label>
          <label class="fld"><span>Defesa</span><input id="nn-def" type="number" inputmode="numeric" value="12"></label>
          <label class="fld"><span>Iniciativa (bônus)</span><input id="nn-ini" type="number" inputmode="numeric" value="0"></label>
          <label class="fld"><span>Jogadores veem a vida</span><select id="nn-vida"><option value="barra">Só a barra</option><option value="numeros">Com números</option><option value="oculta">Não veem</option></select></label>
        </div>
        <div class="btn-row" style="align-items:center"><button type="button" class="btn" id="nn-img">Escolher imagem</button><span id="nn-prev"></span></div>
        <label class="sw"><input type="checkbox" id="nn-vis"><span>Já aparece pros jogadores</span></label>
        <button class="btn primary wide" type="submit">Criar</button>
      </form>
    </section>
    <section class="card">
      <h3 class="sec">Pistas e imagens <small>mostra um documento ou foto pra todos</small></h3>
      <div id="pista-mestre"></div>
      <label class="fld"><span>Legenda</span><input id="pista-leg" maxlength="160" placeholder="Ex.: Fotografia encontrada no porão, 1993"></label>
      <div class="btn-row"><button type="button" class="btn" id="pista-escolher">Escolher imagem</button><button type="button" class="btn veu" id="pista-mostrar">Mostrar para todos</button><button type="button" class="btn ghost" id="pista-esconder">Esconder</button></div>
    </section>
    <section class="card">
      <div class="head-row"><h3 class="sec">Iniciativa</h3><button type="button" class="btn sm" id="ini-rolar">Rolar para todos</button></div>
      <ol class="ini-list" id="ini-edit"></ol>
      <form id="ini-add" class="row-form" autocomplete="off"><input id="ini-nome" maxlength="40" placeholder="Criatura ou NPC" aria-label="Nome da criatura ou NPC"><input id="ini-bonus" type="number" inputmode="numeric" placeholder="Bônus" aria-label="Bônus de iniciativa" style="flex:0 0 96px"><button class="btn sm" type="submit">Pôr</button></form>
      <div class="btn-row"><button type="button" class="btn sm" id="ini-ant">Voltar</button><button type="button" class="btn primary sm" id="ini-prox">Próximo turno</button><button type="button" class="btn ghost sm" id="ini-limpar">Encerrar combate</button></div>
    </section>
    <section class="card">
      <h3 class="sec">Configurar mesa</h3>
      <label class="fld"><span>Nome da campanha</span><input id="cfg-mnome" maxlength="60" value="${esc(m.nome || '')}"></label>
      <label class="fld"><span>Sistema</span><select id="cfg-sis">${SIS_OPC.map(([v, n]) => `<option value="${v}" ${m.sistema === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      <div id="cfg-custom" class="cfg" ${m.sistema === 'custom' ? '' : 'hidden'}>${cfgHTML('cm', m.custom)}</div>
      <p class="small dim">Trocar o sistema muda os campos das fichas. Números que já existem continuam lá.</p>
      <button type="button" class="btn wide" id="cfg-salvar">Salvar mesa</button>
      <div><span class="lbl">Seu link de mestre</span><p class="small dim">Abre esta mesa como mestre em outro aparelho. Não mande pros jogadores.</p></div>
      <div class="copia"><code>••••••••••••••••</code><button type="button" class="btn sm" data-copiar="${esc(base)}#mestre-${esc(S.code)}-${esc(chaveMestre(S.code) || '')}">Copiar</button></div>
    </section>`;
  syncAlvos(); renderChances(); renderPedidoAtivo(); renderIniEdit(); renderPistaMestre(); renderCenasMestre(); renderNpcsMestre();
}
function syncAlvos() {
  const sel = $('#pd-alvo'); if (!sel) return;
  const atual = sel.value || 'todos';
  const opts = '<option value="todos">Todos</option>' + fichasArr().map(f => `<option value="${esc(f.donoId)}">${esc(f.nome || 'Sem nome')}</option>`).join('');
  if (sel._h !== opts) { sel.innerHTML = opts; sel._h = opts; sel.value = [...sel.options].some(o => o.value === atual) ? atual : 'todos'; }
}
function renderChances() {
  const box = $('#pd-chances'); if (!box) return;
  const sis = sisAtual(), tid = $('#pd-teste').value, dt = num($('#pd-dt').value, sis.dtPad), vant = $('#pd-vant') ? $('#pd-vant').value : 'normal', alvo = $('#pd-alvo').value;
  $$('#pd-chips button').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.dtv) === dt)));
  const fs = fichasArr().filter(f => alvo === 'todos' || f.donoId === alvo);
  if (!fs.length) { setHTML(box, '<li class="vazio" style="display:block">Quando os jogadores criarem personagens, aparece aqui quanto cada um precisa tirar e a chance de passar.</li>'); return; }
  setHTML(box, fs.map(f => {
    const t = testeDe(f, tid, vant); if (!t) return '';
    const pct = Math.round(chance(t, dt) * 100);
    return `<li class="${pct < 35 ? 'lo' : pct < 65 ? 'mid' : ''}"><span class="c-n">${esc(f.nome || 'Sem nome')} <span class="small dim">${esc(fmtBonus(t))}</span></span><span class="c-pct">${pct}%</span><span class="c-need">${esc(precisaTxt(t, dt))}</span><span></span><div class="bar"><i style="width:${pct}%"></i></div></li>`;
  }).join(''));
}
function enviarPedido() {
  const sis = sisAtual(), tid = $('#pd-teste').value, t = testesModelo().find(x => x.id === tid); if (!t) return;
  writeMesa({ pedido: { id: rid(), testeId: tid, nome: t.nome, dt: num($('#pd-dt').value, sis.dtPad), mostrarDt: $('#pd-mostrar').checked, alvo: $('#pd-alvo').value, vant: $('#pd-vant') ? $('#pd-vant').value : 'normal', suspense: $('#pd-susp').value, segurar: $('#pd-segurar').checked } });
  toast('Pedido enviado. Os jogadores recebem um aviso para rolar.');
}
function renderPedidoAtivo() {
  const box = $('#pd-ativo'); if (!box || !S.mesa) return;
  const p = S.mesa.pedido, sis = sisAtual();
  if (!p) { box.hidden = true; setHTML(box, ''); return; }
  const resp = S.log.filter(e => e.pedidoId === p.id).sort((a, b) => a.ts - b.ts);
  const alvos = fichasArr().filter(f => p.alvo === 'todos' || f.donoId === p.alvo);
  const faltam = alvos.filter(f => !resp.some(r => r.autorId === f.donoId));
  const passou = resp.filter(r => r.sucesso).length, seg = resp.filter(r => r.segurada).length;
  const susp = p.suspense && p.suspense !== 'auto' ? ' · ' + ((SUSP_OPC.find(x => x[0] === p.suspense) || [0, ''])[1]).toLowerCase() : '';
  box.hidden = false;
  setHTML(box, `<div class="head-row pa-head"><div><span class="lbl">Teste pedido${resp.length ? ` · ${passou} de ${resp.length} passaram` : ''}${susp}${p.segurar ? ' · segurando' : ''}</span><h4>${esc(p.nome)} · ${esc(sis.dtNome)} ${sis.abaixo ? sgn(num(p.dt)) : num(p.dt)}${p.mostrarDt ? '' : ' (escondida)'}</h4></div><div class="btn-row">${seg ? `<button type="button" class="btn veu sm" data-revtodas="1">Revelar${seg > 1 ? ' todos' : ''}</button><button type="button" class="btn primary sm" data-revtodas="1" data-revs="dramatico">Com drama</button>` : ''}<button type="button" class="btn ghost sm" id="pa-fim">Encerrar</button></div></div>
    ${resp.length ? `<ul class="pa-resp">${resp.map(r => `<li><b>${esc(r.quem)}</b><span class="pa-tot">${r.total}</span>${r.sucesso ? '<span class="chip ok">Passou</span>' : '<span class="chip bad">Falhou</span>'}${r.segurada ? `<button type="button" class="mini mini-txt" data-rev="${esc(r.id)}">Revelar</button>` : ''}</li>`).join('')}</ul>` : ''}
    ${faltam.length ? `<p class="small dim">Esperando: ${faltam.map(f => esc(f.nome || 'Sem nome')).join(', ')}</p>` : (alvos.length ? '<p class="small dim">Todo mundo rolou.</p>' : '<p class="small dim">Ninguém tem ficha nesta mesa ainda.</p>')}`);
}
function renderIniEdit() {
  const ol = $('#ini-edit'); if (!ol || !S.mesa) return;
  const ini = S.mesa.iniciativa || {}, l = ini.lista || [];
  setHTML(ol, l.length ? l.map((x, i) => `<li class="${i === ini.turno ? 'now' : ''}"><span class="ini-v">${num(x.valor)}</span><span class="ini-n">${esc(x.nome)}${x.fichaId ? '' : ' <span class="small dim">NPC ' + sgn(num(x.bonus)) + '</span>'}</span>${i === ini.turno ? '<span class="chip">vez</span>' : ''}<button type="button" class="ini-del" data-inidel="${esc(x.id)}" aria-label="Tirar ${esc(x.nome)} da iniciativa">✕</button></li>`).join('')
    : '<li class="vazio" style="display:block">Toque em "Rolar para todos" para rolar a iniciativa dos investigadores. Criaturas você coloca embaixo.</li>');
}
const iniLista = () => ((S.mesa.iniciativa || {}).lista || []).map(x => ({ ...x }));
const ordena = l => l.sort((a, b) => b.valor - a.valor || num(b.bonus) - num(a.bonus));
function rolarIniTodos() {
  const sis = sisAtual(), lista = [];
  for (const f of fichasArr()) { const t = sis.ini(f), r = rolarDados(t.dice); lista.push({ id: 'f-' + f.donoId, nome: f.nome || 'Sem nome', valor: r.soma + t.bonus, bonus: t.bonus, fichaId: f.donoId }); }
  for (const n of iniLista().filter(x => !x.fichaId)) lista.push({ ...n, valor: rnd(20) + num(n.bonus) });
  if (!lista.length) return toast('Ainda não há investigadores nem criaturas para rolar.');
  writeMesa({ iniciativa: { lista: ordena(lista), turno: 0, rodada: 1 } });
}
function addNpc() {
  const nome = $('#ini-nome').value.trim().slice(0, 40); if (!nome) return $('#ini-nome').focus();
  const bonus = Math.round(num($('#ini-bonus').value)), l = iniLista();
  l.push({ id: 'n-' + rid(), nome, bonus, valor: rnd(20) + bonus, fichaId: null });
  const ini = S.mesa.iniciativa || {}, atual = (ini.lista || [])[ini.turno];
  ordena(l);
  writeMesa({ iniciativa: { lista: l, turno: atual ? Math.max(0, l.findIndex(x => x.id === atual.id)) : 0, rodada: num(ini.rodada, 1) } });
  $('#ini-nome').value = ''; $('#ini-bonus').value = '';
}
function moverTurno(d) {
  const ini = S.mesa.iniciativa || {}, n = (ini.lista || []).length; if (!n) return;
  let t = num(ini.turno) + d, r = num(ini.rodada, 1);
  if (t >= n) { t = 0; r++; } if (t < 0) { t = n - 1; r = Math.max(1, r - 1); }
  writeMesa({ iniciativa: { lista: iniLista(), turno: t, rodada: r } });
}
function delIni(id) {
  const ini = S.mesa.iniciativa || {}, atual = (ini.lista || [])[ini.turno], l = iniLista().filter(x => x.id !== id);
  let turno = atual ? l.findIndex(x => x.id === atual.id) : 0; if (turno < 0) turno = Math.min(num(ini.turno), Math.max(0, l.length - 1));
  writeMesa({ iniciativa: { lista: l, turno, rodada: num(ini.rodada, 1) } });
}
function salvarCfg() {
  const sistema = $('#cfg-sis').value;
  writeMesa({ nome: $('#cfg-mnome').value.trim().slice(0, 60) || 'Mesa sem nome', sistema, custom: sistema === 'custom' ? lerCfg('cm') : null, pedido: null });
  toast('Mesa salva.');
}
const ECOS = new Set();
function dispararEfeito(tipo, texto) {
  const alvo = ($('#ef-alvo') && $('#ef-alvo').value) || 'todos', eco = rid();
  ECOS.add(eco);
  if (alvo === 'todos' || alvo === 'celulares') tocarEfeito(tipo, { texto });
  api('efeito', { tipo, alvo, texto: texto || '', eco }).catch(falha);
  const b = $(`[data-fx="${tipo}"]`); if (b) { b.classList.add('apertou'); setTimeout(() => b.classList.remove('apertou'), 260); }
}
function renderPistaMestre() {
  const box = $('#pista-mestre'); if (!box) return;
  const img = S.pistaRascunho || (S.pista && imgOk(S.pista.img));
  const estado = S.pista && S.pista.ativo ? '<span class="chip veu">na tela de todos</span>' : (S.pistaRascunho ? '<span class="chip dim">pronta pra mostrar</span>' : '');
  setHTML(box, img || estado ? `<div class="pista-prev">${img ? `<img src="${img}" alt="Prévia da pista">` : ''}<div>${estado}</div></div>` : '');
}
async function mostrarPista() {
  const legenda = $('#pista-leg').value.trim().slice(0, 160);
  const img = S.pistaRascunho || (S.pista && imgOk(S.pista.img)) || null;
  if (!img && !legenda) return toast('Escolha uma imagem ou escreva uma legenda.');
  try { await api('pista', { img, legenda, ativo: true }); S.pistaRascunho = null; S.pistaVista = 0; toast('Pista na tela de todos.'); } catch (e) { falha(e); }
}
async function esconderPista() { try { await api('pista', { ativo: false }); toast('Pista escondida.'); } catch (e) { falha(e); } }

/* ================= cenas, mapa e NPCs ================= */
const TIPO_NPC = { inimigo: 'Inimigo', npc: 'NPC', aliado: 'Aliado' };
async function imgCena(file) {
  const img = await carregaImg(file);
  let lado = 2400;
  for (let t = 0; t < 7; t++) {
    const k = Math.min(1, lado / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
    for (let q = .86; q >= .56; q -= .1) { const d = c.toDataURL('image/jpeg', q); if (d.length <= 2400000) return { img: d, w, h }; }
    lado = Math.round(lado * .8);
  }
  throw new Error('A imagem é grande demais.');
}
async function imgQuadrada(file) {
  const img = await carregaImg(file), L = 512, c = document.createElement('canvas'); c.width = L; c.height = L;
  const x = c.getContext('2d'), r = Math.max(L / img.width, L / img.height), dw = img.width * r, dh = img.height * r;
  x.drawImage(img, (L - dw) / 2, (L - dh) / 2, dw, dh);
  for (let q = .84; q >= .4; q -= .1) { const d = c.toDataURL('image/jpeg', q); if (d.length <= 220000) return d; }
  return c.toDataURL('image/jpeg', .35);
}
// arte do chefe e sigilo próprio: mantém o fundo transparente (WebP, ou PNG se o navegador não fizer WebP)
async function imgArte(file) {
  const img = await carregaImg(file);
  let lado = 1024;
  for (let t = 0; t < 5; t++) {
    const k = Math.min(1, lado / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
    for (const q of [.9, .78, .62]) { const d = c.toDataURL('image/webp', q); if (d.startsWith('data:image/webp') && d.length <= 2400000) return d; }
    const p = c.toDataURL('image/png'); if (p.length <= 2400000) return p;
    lado = Math.round(lado * .75);
  }
  throw new Error('A imagem é grande demais.');
}
const npcCaido = n => n.pv ? num(n.pv.a) <= 0 : !!n.caido;
function npcFrac(n) { if (n.pv) { const m = num(n.pv.m, 0); return m > 0 ? num(n.pv.a) / m : 1; } return n.pct != null ? n.pct / 100 : null; }
function npcRetrato(n, extra = '') {
  const img = urlImg(n.img), caido = npcCaido(n), fr = npcFrac(n), ferido = !caido && fr != null && fr <= .5;
  const cls = [img && 'tem-img', caido && 'caido', ferido && 'ferido', extra].filter(Boolean).join(' ');
  return `<div class="rt ${cls}" style="--af:var(--tok-${esc(n.tipo)});${img ? `--img:url('${img}')` : ''}">${img ? '<div class="rt-img"></div>' : `<div class="rt-ph">${SILHUETA}<span>${esc((n.nome || '?').charAt(0).toUpperCase())}</span></div>`}<div class="rt-shade"></div>${caido ? '<span class="rt-tag">Derrotado</span>' : ''}</div>`;
}
function npcVidaHTML(n, ed) {
  const cor = 'var(--pv)';
  if (n.pv) {
    const a = num(n.pv.a), m = num(n.pv.m, 1), w = m > 0 ? Math.max(0, Math.min(100, a / m * 100)) : 0;
    return `<div class="bar-row ${ed ? 'ed' : ''}"><span class="lbl">PV</span><div class="bar"><i style="width:${w}%;background:${cor};color:${cor}"></i></div><span class="n">${a}/${m}</span>${ed ? `<button type="button" class="mini" data-npcpv="-1" data-id="${esc(n.id)}" aria-label="Tirar vida de ${esc(n.nome)}">−</button><button type="button" class="mini" data-npcpv="1" data-id="${esc(n.id)}" aria-label="Dar vida a ${esc(n.nome)}">+</button>` : ''}</div>`;
  }
  if (n.pct != null) return `<div class="bar-row"><span class="lbl">PV</span><div class="bar"><i style="width:${n.pct}%;background:${cor};color:${cor}"></i></div><span class="n"></span></div>`;
  return '';
}
const npcCardHTML = n => `<article class="npc-card" style="--tok:var(--tok-${esc(n.tipo)})">${npcRetrato(n)}<div class="npc-info"><div class="npc-nome">${esc(n.nome)}</div><div><span class="chip dim">${TIPO_NPC[n.tipo] || ''}</span>${S.mestre && !n.visivel ? ' <span class="chip veu">escondido</span>' : ''}</div>${npcVidaHTML(n, false)}</div></article>`;
function npcsCenaHTML() {
  const l = npcsArr().filter(n => n.visivel);
  return l.length ? `<h3 class="sec">Em cena</h3><div class="npcs-cena">${l.map(npcCardHTML).join('')}</div>` : '';
}
function tokensHTML(c, tela) {
  const pos = S.pos[c.id] || {}, tam = c.grade > 0 ? 100 / c.grade : 6;
  return Object.entries(pos).map(([ent, p]) => {
    let nome, img, tipo, cls = '';
    if (ent.startsWith('f:')) {
      const f = fichaDe(ent.slice(2)); if (!f) return '';
      nome = f.nome || 'Sem nome'; img = imgSrc((S.retratos.get(f.donoId) || {}).normal); tipo = 'jogador';
      if (estadoDe(f).morrendo) cls = 'morrendo';
    } else {
      const n = npcDe(ent.slice(2)); if (!n) return '';
      nome = n.nome; img = urlImg(n.img); tipo = n.tipo;
      cls = (npcCaido(n) ? 'caido ' : '') + (S.mestre && !n.visivel ? 'escondido' : '');
    }
    const mov = !tela && (S.mestre || ent === 'f:' + ME.id);
    return `<button type="button" class="tok tok-${esc(tipo)} ${cls} ${S.selTok === ent && !tela ? 'sel' : ''}" data-ent="${esc(ent)}" ${mov ? 'data-mov="1"' : ''} style="left:${num(p.x, 50)}%;top:${num(p.y, 50)}%;width:${tam}%" aria-label="${esc(nome)}"><span class="tok-img"${img ? ` style="background-image:url('${img}')"` : ''}>${img ? '' : esc(nome.charAt(0).toUpperCase())}</span><span class="tok-nome">${esc(nome)}</span></button>`;
  }).join('');
}
function renderMapaEm(el, c, tela) {
  if (!el) return;
  if (!c || c.tipo !== 'mapa') { if (el._k) { el.innerHTML = ''; el._k = null; } return; }
  const w = num(c.w, 16), h = num(c.h, 9), k = c.id + '|' + c.img + '|' + c.grade + '|' + w + 'x' + h;
  if (el._k !== k) {
    el._k = k;
    el.innerHTML = `<div class="mapa" style="aspect-ratio:${w}/${h}${tela ? '' : `;width:${S.zoom * 100}%`}"><img src="${c.img}" alt="" draggable="false">${c.grade > 0 ? `<div class="grade" style="background-size:${100 / c.grade}% ${100 / c.grade * w / h}%"></div>` : ''}<div class="toks"></div></div>`;
  }
  const mp = el.querySelector('.mapa');
  if (!(S.arrastando && S.arrastando.mapa === mp)) setHTML(mp.querySelector('.toks'), tokensHTML(c, tela));
  if (tela) requestAnimationFrame(ajustaMapa);
}
function ajustaMapa() {
  const box = posDe('mapa') ? $('#tela-mapa') : $('#tela-cena'), mp = $('#tela-mapa .mapa'), c = cenaAtual(); if (!box || !mp || !c) return;
  const bw = box.clientWidth, bh = box.clientHeight, r = num(c.w, 16) / num(c.h, 9);
  let w = bw, h = bw / r; if (h > bh) { h = bh; w = bh * r; }
  mp.style.width = Math.floor(w) + 'px'; mp.style.height = Math.floor(h) + 'px';
}
function mapaCtrlHTML(c) {
  const pos = S.pos[c.id] || {};
  if (S.mestre) {
    const faltam = [...fichasArr().map(f => ['f:' + f.donoId, f.nome || 'Sem nome']), ...npcsArr().map(n => ['n:' + n.id, n.nome + (n.visivel ? '' : ' (escondido)')])].filter(([e]) => !pos[e]);
    let sel = '';
    if (S.selTok && pos[S.selTok]) {
      const nome = S.selTok.startsWith('f:') ? ((fichaDe(S.selTok.slice(2)) || {}).nome || '') : ((npcDe(S.selTok.slice(2)) || {}).nome || '');
      sel = `<div class="head-row"><span>Selecionado: <b>${esc(nome)}</b></span><button type="button" class="btn ghost sm" data-tirar="${esc(S.selTok)}">Tirar do mapa</button></div>`;
    }
    return `<p class="small dim">Arraste os tokens pra mover. Toque num token pra selecionar.</p>${sel}${faltam.length ? `<div><span class="lbl">Colocar no mapa</span><div class="dt-chips">${faltam.map(([e, n]) => `<button type="button" data-por="${esc(e)}">${esc(n)}</button>`).join('')}</div></div>` : ''}`;
  }
  const meu = 'f:' + ME.id;
  if (!minhaFicha()) return '';
  return pos[meu] ? '<p class="small dim">Arraste o seu token pra andar no mapa.</p>' : `<button type="button" class="btn primary wide" data-por="${meu}">Colocar meu personagem no mapa</button>`;
}
function renderCena() {
  const box = $('#cena-box'); if (!box || S.modo !== 'mesa') return;
  const c = cenaAtual(), k = c ? c.id + '|' + c.img + '|' + c.tipo + '|' + c.nome : 'nada';
  if (box._k !== k) {
    box._k = k;
    box.innerHTML = c
      ? `<section class="card"><div class="head-row"><div><span class="lbl">${c.tipo === 'mapa' ? 'Mapa' : 'Cenário'}</span><h3 class="sec">${esc(c.nome)}</h3></div>${c.tipo === 'mapa' ? `<div class="seg" role="group" aria-label="Zoom do mapa">${[1, 2, 3].map(z => `<button type="button" data-zoom="${z}" aria-pressed="${S.zoom === z}">${z}×</button>`).join('')}</div>` : ''}</div>
         ${c.tipo === 'mapa' ? '<div class="mapa-scroll" id="mapa-wrap"></div><div id="mapa-ctrl" class="stack"></div>' : `<div class="cenario"><img src="${c.img}" alt="${esc(c.nome)}"></div>`}</section><div id="npcs-cena" class="stack"></div>`
      : `<div class="vazio">${S.mestre ? 'Nenhuma cena na tela. Suba um cenário ou mapa na aba Mestre.' : 'O mestre ainda não mostrou nenhuma cena.'}</div><div id="npcs-cena" class="stack"></div>`;
  }
  if (c && c.tipo === 'mapa') { renderMapaEm($('#mapa-wrap'), c, false); setHTML($('#mapa-ctrl'), mapaCtrlHTML(c)); }
  setHTML($('#npcs-cena'), npcsCenaHTML());
}
function setZoom(z) {
  S.zoom = z; const mp = $('#mapa-wrap .mapa'); if (mp) mp.style.width = (z * 100) + '%';
  $$('[data-zoom]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.zoom === z)));
}

/* posições: uma requisição por token de cada vez, sempre a mais nova */
const posQ = {};
function enviaPos(cena, ent, x, y) {
  if (!S.pos[cena]) S.pos[cena] = {};
  if (x == null) delete S.pos[cena][ent]; else S.pos[cena][ent] = { x, y };
  const k = cena + '|' + ent, q = posQ[k] || (posQ[k] = { busy: false, p: null });
  q.p = { cena, ent, x, y };
  if (!q.busy) flushPos(k);
}
async function flushPos(k) {
  const q = posQ[k]; if (!q || !q.p) return;
  const p = q.p; q.p = null; q.busy = true;
  try { await api('pos', p); } catch (e) { falha(e); }
  q.busy = false; if (q.p) flushPos(k);
}
function porNoMapa(ent) {
  const c = cenaAtual(); if (!c || c.tipo !== 'mapa') return toast('Mostre um mapa primeiro.');
  const n = Object.keys(S.pos[c.id] || {}).length;
  enviaPos(c.id, ent, 50 + ((n * 7) % 30) - 15, 50 + ((n * 11) % 30) - 15);
  S.selTok = ent; renderCena();
}
document.addEventListener('pointerdown', ev => {
  const t = ev.target.closest('.tok[data-mov]'); if (!t || S.modo !== 'mesa') return;
  const mapa = t.closest('.mapa'), c = cenaAtual(); if (!mapa || !c) return;
  ev.preventDefault();
  try { t.setPointerCapture(ev.pointerId); } catch {}
  S.arrastando = { ent: t.dataset.ent, el: t, mapa, cena: c.id, moveu: false, ult: 0, x0: ev.clientX, y0: ev.clientY };
});
document.addEventListener('pointermove', ev => {
  const a = S.arrastando; if (!a) return;
  if (!a.moveu && Math.hypot(ev.clientX - a.x0, ev.clientY - a.y0) < 5) return;
  if (!a.moveu) { a.moveu = true; a.el.classList.add('arrastando'); }
  const r = a.mapa.getBoundingClientRect();
  a.x = Math.round(Math.min(100, Math.max(0, (ev.clientX - r.left) / r.width * 100)) * 100) / 100;
  a.y = Math.round(Math.min(100, Math.max(0, (ev.clientY - r.top) / r.height * 100)) * 100) / 100;
  a.el.style.left = a.x + '%'; a.el.style.top = a.y + '%';
  if (Date.now() - a.ult > 140) { a.ult = Date.now(); enviaPos(a.cena, a.ent, a.x, a.y); }
});
function soltar() {
  const a = S.arrastando; if (!a) return;
  S.arrastando = null; a.el.classList.remove('arrastando');
  if (a.moveu) { enviaPos(a.cena, a.ent, a.x, a.y); a.el._solto = Date.now(); }
  renderCena();
}
document.addEventListener('pointerup', soltar);
document.addEventListener('pointercancel', soltar);
window.addEventListener('resize', () => { if (S.modo === 'tela') { ajustaMapa(); ajustaChefe(); } });
if (window.ResizeObserver) { new ResizeObserver(() => { if (S.modo === 'tela') ajustaMapa(); }).observe($('#tela-cena')); new ResizeObserver(() => { if (S.modo === 'tela') ajustaChefe(); }).observe($('#tela-meio')); }

/* fundo da tela de transmissão, com troca suave */
let fundoAtual = null;
function trocaFundo(url) {
  const box = $('#tela-fundo'); if (!box || url === fundoAtual) return;
  fundoAtual = url;
  box.classList.toggle('tem', !!url);
  $$('.fi', box).forEach(o => { o.classList.remove('on'); setTimeout(() => o.remove(), 1500); });
  if (!url) return;
  const d = document.createElement('div'); d.className = 'fi'; d.style.backgroundImage = `url('${url}')`;
  box.appendChild(d); void d.offsetWidth; d.classList.add('on');
}

/* mestre: cenas */
function renderCenasMestre() {
  const box = $('#cenas-lista'); if (!box) return;
  setHTML(box, S.cenas.length ? S.cenas.map(c => {
    const at = c.id === S.cenaAtiva, img = urlImg(c.img);
    return `<div class="cena-it ${at ? 'ativa' : ''}">${img ? `<img src="${img}" alt="" loading="lazy">` : ''}<div class="ci-txt"><b>${esc(c.nome)}</b><span class="small dim">${c.tipo === 'mapa' ? 'Mapa' + (c.grade ? ` · grade ${c.grade}` : '') : 'Cenário'}</span>
      ${c.tipo === 'mapa' ? `<label class="fld"><span>Grade</span><input type="number" inputmode="numeric" min="0" max="80" value="${num(c.grade)}" data-cena-grade="${esc(c.id)}" aria-label="Quadrados na largura"></label>` : ''}
      <div class="btn-row">${at ? `<button type="button" class="btn sm ghost" data-cena-off="1">Tirar da tela</button>` : `<button type="button" class="btn sm primary" data-cena-ativar="${esc(c.id)}">Mostrar</button>`}<button type="button" class="btn sm ghost" data-cena-del="${esc(c.id)}">${S.apagarCena === c.id ? 'Confirmar' : 'Apagar'}</button></div></div></div>`;
  }).join('') : '<div class="vazio" style="grid-column:1/-1">Nenhuma cena ainda. Adicione um cenário ou um mapa abaixo.</div>');
  setHTML($('#sc-prev'), S.cenaRascunho ? `<img class="prev-mini" src="${S.cenaRascunho.img}" alt="Prévia"> <span class="small dim">${S.cenaRascunho.w}×${S.cenaRascunho.h}</span>` : '');
}
async function salvarCena() {
  const r = S.cenaRascunho; if (!r) return toast('Escolha uma imagem primeiro.');
  const nome = $('#sc-nome').value.trim().slice(0, 50) || 'Cena', tipo = $('#sc-tipo').value, grade = Math.round(num($('#sc-grade').value));
  const btn = $('#sc-salvar'); btn.disabled = true; btn.textContent = 'Enviando…';
  try {
    const { url } = await api('imagem', { img: r.img });
    const { id } = await api('cena.salvar', { cena: { nome, tipo, grade: tipo === 'mapa' ? grade : 0, img: url, w: r.w, h: r.h } });
    if ($('#sc-mostrar').checked) await api('cena.ativar', { id });
    S.cenaRascunho = null; $('#sc-nome').value = ''; renderCenasMestre(); toast('Cena adicionada.');
  } catch (e) { falha(e); }
  btn.disabled = false; btn.textContent = 'Adicionar cena';
}
async function apagarCena(id) {
  if (S.apagarCena !== id) { S.apagarCena = id; renderCenasMestre(); setTimeout(() => { if (S.apagarCena === id) { S.apagarCena = null; renderCenasMestre(); } }, 4000); return; }
  S.apagarCena = null;
  try { await api('cena.remover', { id }); } catch (e) { falha(e); }
}

/* mestre: NPCs */
function renderNpcsMestre() {
  const box = $('#npcs-lista'); if (!box) return;
  const l = npcsArr();
  setHTML(box, l.length ? l.map(n => `<article class="npc-ed" style="--tok:var(--tok-${esc(n.tipo)})">
    <div class="npc-ed-top">${npcRetrato(n)}<div class="npc-info"><div class="npc-nome">${esc(n.nome)}</div><div><span class="chip dim">${TIPO_NPC[n.tipo] || ''}</span> ${n.visivel ? '<span class="chip ok">visível</span>' : '<span class="chip veu">escondido</span>'} <span class="small dim">Def ${num(n.def)} · Ini ${sgn(num(n.ini))}</span></div>${npcVidaHTML(n, true)}</div></div>
    <div class="btn-row"><button type="button" class="btn sm ${n.visivel ? 'ghost' : 'veu'}" data-npc-vis="${esc(n.id)}">${n.visivel ? 'Esconder' : 'Revelar'}</button><button type="button" class="btn sm ghost" data-npc-ini="${esc(n.id)}">Iniciativa</button><button type="button" class="btn sm ghost" data-npc-mapa="${esc(n.id)}">No mapa</button><button type="button" class="btn sm ${S.mesa.chefe && S.mesa.chefe.npcId === n.id ? 'primary' : 'ghost'}" data-npc-chefe="${esc(n.id)}">Chefe</button><button type="button" class="btn sm ghost" data-npc-foco="${esc(n.id)}">${((S.mesa.palco || {}).foco || {}).ent === 'n:' + n.id ? 'Tirar destaque' : 'Destacar'}</button><button type="button" class="btn sm ghost" data-npc-del="${esc(n.id)}">${S.apagarNpc === n.id ? 'Confirmar' : 'Apagar'}</button></div>
    <details data-npc-det="${esc(n.id)}" ${S.npcAbertos.has(n.id) ? 'open' : ''}><summary>Ajustes e notas secretas</summary><div class="stack" style="gap:10px">
      <div class="grid2"><label class="fld"><span>Nome</span><input data-npc-f="nome" data-id="${esc(n.id)}" maxlength="40" value="${esc(n.nome)}"></label>
      <label class="fld"><span>Vida máxima</span><input type="number" inputmode="numeric" data-npc-f="pvm" data-id="${esc(n.id)}" value="${num(n.pv && n.pv.m)}"></label>
      <label class="fld"><span>Defesa</span><input type="number" inputmode="numeric" data-npc-f="def" data-id="${esc(n.id)}" value="${num(n.def)}"></label>
      <label class="fld"><span>Iniciativa</span><input type="number" inputmode="numeric" data-npc-f="ini" data-id="${esc(n.id)}" value="${num(n.ini)}"></label>
      <label class="fld"><span>Jogadores veem a vida</span><select data-npc-f="vida" data-id="${esc(n.id)}">${[['barra', 'Só a barra'], ['numeros', 'Com números'], ['oculta', 'Não veem']].map(([v, l2]) => `<option value="${v}" ${n.vida === v ? 'selected' : ''}>${l2}</option>`).join('')}</select></label>
      <label class="fld"><span>Tipo</span><select data-npc-f="tipo" data-id="${esc(n.id)}">${Object.entries(TIPO_NPC).map(([v, l2]) => `<option value="${v}" ${n.tipo === v ? 'selected' : ''}>${l2}</option>`).join('')}</select></label></div>
      <label class="fld"><span>Notas (só você vê)</span><textarea rows="3" data-npc-f="notas" data-id="${esc(n.id)}" placeholder="Fraquezas, ataques, segredos…">${esc(n.notas || '')}</textarea></label>
      <div class="btn-row"><button type="button" class="btn sm ghost" data-npc-foto="${esc(n.id)}">Trocar imagem</button></div></div></details>
  </article>`).join('') : '<div class="vazio">Nenhum inimigo ou NPC ainda. Crie abaixo.</div>');
  setHTML($('#nn-prev'), S.npcImg ? `<img class="prev-mini" style="width:48px" src="${S.npcImg}" alt="Prévia">` : '');
}
async function criarNpc() {
  const nome = $('#nn-nome').value.trim().slice(0, 40); if (!nome) { $('#nn-nome').focus(); return toast('Dê um nome ao inimigo ou NPC.'); }
  const pv = Math.max(0, Math.round(num($('#nn-pv').value, 10)));
  try {
    let img = null;
    if (S.npcImg) img = (await api('imagem', { img: S.npcImg })).url;
    await api('npc.salvar', { npc: { nome, tipo: $('#nn-tipo').value, pv: { a: pv, m: pv }, def: num($('#nn-def').value, 10), ini: num($('#nn-ini').value, 0), vida: $('#nn-vida').value, visivel: $('#nn-vis').checked, img } });
    S.npcImg = null; $('#nn-nome').value = ''; renderNpcsMestre(); toast(nome + ' criado.');
  } catch (e) { falha(e); }
}
function npcPatch(id, patch, delay = 350) { patchDoc('npc:' + id, patch, delay); renderTudo(); }
function npcIni(id) {
  const n = npcDe(id); if (!n) return;
  const l = iniLista(); if (l.some(x => x.id === 'n-' + id)) return toast(n.nome + ' já está na iniciativa.');
  l.push({ id: 'n-' + id, nome: n.nome, bonus: num(n.ini), valor: rnd(20) + num(n.ini), fichaId: null });
  const ini = S.mesa.iniciativa || {}, atual = (ini.lista || [])[ini.turno];
  ordena(l);
  writeMesa({ iniciativa: { lista: l, turno: atual ? Math.max(0, l.findIndex(x => x.id === atual.id)) : 0, rodada: num(ini.rodada, 1) } });
  toast(n.nome + ' entrou na iniciativa.');
}
async function apagarNpc(id) {
  if (S.apagarNpc !== id) { S.apagarNpc = id; renderNpcsMestre(); setTimeout(() => { if (S.apagarNpc === id) { S.apagarNpc = null; renderNpcsMestre(); } }, 4000); return; }
  S.apagarNpc = null;
  try { await api('npc.remover', { id }); } catch (e) { falha(e); }
}

/* ================= notas ================= */
function buildNotas() {
  $('#p-notas').innerHTML = `<section class="card notas"><div class="head-row"><h3 class="sec">Suas anotações</h3><span class="lbl" id="nota-status"></span></div>
    <p class="small dim">Só você vê o que escreve aqui, neste aparelho.</p>
    <textarea id="nota" placeholder="${S.mestre ? 'Segredos da trama, criaturas, o que vem na próxima sessão…' : 'Pistas, nomes, o que o mestre falou…'}"></textarea></section>`;
}
function setNota(t) { const ta = $('#nota'); if (ta && document.activeElement !== ta && !S.notaDirty) ta.value = t || ''; }
function notaEditada() { S.notaDirty = true; $('#nota-status').textContent = 'Salvando…'; clearTimeout(S.notaT); S.notaT = setTimeout(salvarNota, 900); }
async function salvarNota() {
  if (S.notaBusy || !S.code) return;
  S.notaBusy = true; S.notaDirty = false;
  try { await api('nota', { texto: $('#nota').value.slice(0, 50000) }); if ($('#nota-status')) $('#nota-status').textContent = 'Salvo'; }
  catch (e) { falha(e); if ($('#nota-status')) $('#nota-status').textContent = 'Não salvou'; }
  finally { S.notaBusy = false; if (S.notaDirty) salvarNota(); }
}

/* ================= tela de transmissão ================= */
function aplicaFundo() {
  const f = PREVIEW ? 'escuro' : (Q.get('fundo') || LS.get('mv.fundo', 'escuro'));
  if (!PREVIEW && Q.get('som') === '1') { S.som = true; pintaSom(); }
  setFundo(['escuro', 'preto', 'verde', 'transparente'].includes(f) ? f : 'escuro', false);
}
function setFundo(f, salva = true) {
  const t = $('#tela'); t.classList.remove('verde', 'preto', 'transparente'); if (f !== 'escuro') t.classList.add(f);
  document.body.classList.toggle('fundo-chroma', f === 'verde' || f === 'transparente');
  document.body.classList.toggle('fundo-transparente', f === 'transparente'); document.documentElement.classList.toggle('fundo-transparente', f === 'transparente');
  $$('[data-fundo]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.fundo === f)));
  if (salva) LS.set('mv.fundo', f);
}
let ctrlT;
function mostraCtrl() { const c = $('#tela-ctrl'); c.classList.remove('some'); clearTimeout(ctrlT); ctrlT = setTimeout(() => c.classList.add('some'), 2500); }
const CAMADAS = ['titulo', 'pcs', 'npcs', 'ini', 'mapa', 'pista', 'dados', 'clima', 'turno'];
function classesLayout(el, novas) { (el._lay || []).forEach(c => el.classList.remove(c)); novas.forEach(c => el.classList.add(c)); el._lay = novas; }
// barra sem mexer no histórico de dano (pro destaque, que repete a mesma ficha)
function barraFixa(f, k, l, i) { const r = (f.rec || {})[k] || {}, a = num(r.a), m = num(r.m, 1), w = m > 0 ? Math.max(0, Math.min(100, a / m * 100)) : 0, cor = corRec(k, i); return `<div class="bar-row"><span class="lbl">${esc(l)}</span><div class="bar"><i style="width:${w}%;background:${cor};color:${cor}"></i></div><span class="n">${a}/${m}</span></div>`; }
function renderTela() {
  const sis = sisAtual(), m = S.mesa, pal = m.palco || {}, cam = pal.camadas || {}, ini = m.iniciativa || {}, l = ini.lista || [];
  const oc = new Set(pal.ocultos || []), chefeId = m.chefe ? m.chefe.npcId : null;
  const lay = ['pcs-' + (pal.pcsPos || 'baixo'), 'tam-' + (pal.pcsTam || 'm'), 'est-' + (pal.pcsEstilo || 'cards')];
  if (pal.limpa) lay.push('limpa');
  for (const c of CAMADAS) if (cam[c] === false) lay.push('sem-' + c);
  classesLayout($('#tela-in'), lay);
  $('#tela-nome').textContent = m.nome || 'Mesa'; $('#tela-sis').textContent = sis.nome;
  const iv = $('#tela-ini'); iv.hidden = !l.length;
  setHTML(iv, l.length ? `<div class="head-row" style="margin-bottom:8px"><span class="lbl">Iniciativa</span><span class="lbl">Rodada ${num(ini.rodada, 1)}</span></div><ol class="ini-list">${l.map((x, i) => `<li class="${i === ini.turno ? 'now' : ''}"><span class="ini-v">${num(x.valor)}</span><span class="ini-n">${esc(x.nome)}</span></li>`).join('')}</ol>` : '');
  const p = S.pista, c = cam.mapa === false ? null : cenaAtual();
  trocaFundo(c && c.tipo === 'cenario' ? c.img : null);
  renderMapaEm($('#tela-mapa'), c, true);
  const npcsV = npcsArr().filter(n => n.visivel && n.id !== chefeId && !oc.has('n:' + n.id));
  const npcIn = n => `${npcRetrato(n)}<div class="npc-info"><div class="tpc-nome">${esc(n.nome)}</div><div class="tpc-sub">${TIPO_NPC[n.tipo] || ''}</div>${npcVidaHTML(n, false)}</div>`;
  setHTML($('#tela-npcs'), npcsV.filter(n => !posDe('n:' + n.id)).map(n => `<article class="tnpc" data-mover="n:${esc(n.id)}" data-rotulo="${esc(n.nome)}" style="--tok:var(--tok-${esc(n.tipo)})">${npcIn(n)}</article>`).join(''));
  setHTML($('#tela-pista'), p && p.ativo ? `<figure class="foto" style="margin:0">${imgOk(p.img) ? `<img src="${p.img}" alt="">` : ''}${p.legenda ? `<figcaption>${esc(p.legenda)}</figcaption>` : ''}</figure>` : '');
  const todas = fichasArr(), fs = todas.filter(f => !oc.has('f:' + f.donoId));
  const pcIn = f => `${retratoHTML(f.donoId, f, golpe(f))}<div class="tpc-txt"><div class="tpc-nome">${esc(f.nome || 'Sem nome')}</div><div class="tpc-sub">${esc(sis.sub(f) || f.jogador || '')}</div>${sis.recursos.map(([k, l2], i) => barraHTML(f, k, l2, i, false)).join('')}</div>`;
  const fixos = fs.filter(f => !posDe('f:' + f.donoId));
  setHTML($('#tela-pcs'), fixos.length ? fixos.map(f => `<article class="tpc" data-mover="f:${esc(f.donoId)}" data-rotulo="${esc(f.nome || 'Sem nome')}">${pcIn(f)}</article>`).join('') : (todas.length ? '' : '<div class="tela-vazio">Esperando os investigadores…</div>'));
  cartasLivres([...fs.filter(f => posDe('f:' + f.donoId)).map(f => ({ k: 'f:' + f.donoId, cls: 'tpc', html: pcIn(f), rot: f.nome || 'Sem nome' })), ...npcsV.filter(n => posDe('n:' + n.id)).map(n => ({ k: 'n:' + n.id, cls: 'tnpc', html: npcIn(n), rot: n.nome, tok: n.tipo }))]);
  renderFocoTela(); renderLetreiro(); renderCortina(); renderFiltro(pal.filtro); renderChefeTela(); checaTurno(); aplicaLivres();
}
function renderFocoTela() {
  const box = $('#tela-foco'), f = (S.mesa.palco || {}).foco;
  let ok = false, kick = '', nome = '', sub = '', rt = '', bars = '', tok = '';
  if (f && f.ent) {
    if (f.ent.startsWith('f:')) {
      const fi = fichaDe(f.ent.slice(2));
      if (fi) { const sis = sisAtual(); ok = true; kick = fi.jogador || 'Investigador'; nome = fi.nome || 'Sem nome'; sub = sis.sub(fi); rt = retratoHTML(fi.donoId, fi); bars = sis.recursos.map(([k, l], i) => barraFixa(fi, k, l, i)).join(''); }
    } else {
      const n = npcDe(f.ent.slice(2));
      if (n && n.visivel) { ok = true; kick = TIPO_NPC[n.tipo] || ''; nome = n.nome; rt = npcRetrato(n); bars = npcVidaHTML(n, false); tok = `--tok:var(--tok-${esc(n.tipo)})`; }
    }
  }
  $('#tela').classList.toggle('com-foco', ok);
  if (!ok) { if (box._k) { box._k = null; box.innerHTML = ''; } return; }
  const k = f.ent + '|' + f.ts;
  if (box._k !== k) {
    box._k = k;
    box.innerHTML = `<div class="foco-card" style="${tok}"><div class="foco-rt"></div><div class="foco-txt"><div class="foco-kick"></div><div class="foco-nome"></div><div class="foco-sub"></div><div class="foco-bars"></div></div></div>`;
  }
  setHTML($('.foco-rt', box), rt); $('.foco-kick', box).textContent = kick; $('.foco-nome', box).textContent = nome; $('.foco-sub', box).textContent = sub || ''; setHTML($('.foco-bars', box), bars);
}
let letT = 0;
function renderLetreiro() {
  const box = $('#tela-letreiro'), lt = (S.mesa.palco || {}).letreiro;
  clearTimeout(letT);
  const vivo = lt && (num(lt.dur) === 0 || agoraServ() < num(lt.ts) + num(lt.dur) * 1000);
  if (!vivo) {
    if (box._k) { box._k = null; clearInterval(box._iv); box.classList.add('sai'); setTimeout(() => { if (!box._k) { box.innerHTML = ''; box.classList.remove('sai'); } }, 700); }
    return;
  }
  const k = lt.ts + '|' + lt.texto + '|' + lt.sub + '|' + lt.estilo;
  if (box._k !== k) {
    box._k = k; box.classList.remove('sai'); clearInterval(box._iv);
    const maq = lt.estilo === 'maquina';
    box.innerHTML = `<div class="lt lt-${esc(lt.estilo || 'dossie')}"><div class="lt-txt" data-t="${esc(lt.texto)}">${maq ? '' : esc(lt.texto)}</div>${lt.sub ? `<div class="lt-sub">${maq ? '' : esc(lt.sub)}</div>` : ''}</div>`;
    if (maq) datilografa(box, lt);
  }
  if (num(lt.dur) > 0) letT = setTimeout(renderLetreiro, num(lt.ts) + num(lt.dur) * 1000 - agoraServ() + 60);
}
function datilografa(box, lt) {
  const a = $('.lt-txt', box), b = $('.lt-sub', box), t0 = num(lt.ts), txt = lt.texto, sub = lt.sub || '', tot = txt.length + 6 + sub.length;
  let ult = -1;
  const passo = () => {
    if (!a.isConnected) return clearInterval(box._iv);
    const n = Math.floor((agoraServ() - t0) / 70);
    a.textContent = txt.slice(0, Math.max(0, n));
    if (b) b.textContent = sub.slice(0, Math.max(0, n - txt.length - 6));
    if (n !== ult && n >= 0 && n <= tot && (n < txt.length || n > txt.length + 6)) som('tecla');
    ult = n;
    if (n > tot) clearInterval(box._iv);
  };
  box._iv = setInterval(passo, 70); passo();
}
let cartT = 0;
function renderCartela() {
  const ov = $('#cartela'), c = S.mesa && S.mesa.palco && S.mesa.palco.cartela;
  clearTimeout(cartT);
  const fim = c ? num(c.ts) + num(c.dur, 6) * 1000 : 0, el = c ? agoraServ() - num(c.ts) : 0;
  if (!c || (S.mestre && S.modo === 'mesa') || agoraServ() >= fim) { ov.hidden = true; ov._k = null; return; }
  if (ov._k !== c.ts) {
    ov._k = c.ts;
    $('#ct-txt').textContent = c.texto; $('#ct-sub').textContent = c.sub || '';
    ov.style.setProperty('--dur', num(c.dur, 6) + 's'); ov.style.setProperty('--atraso', -Math.max(0, el) + 'ms');
    ov.classList.remove('on'); ov.hidden = false; void ov.offsetWidth; ov.classList.add('on');
    if (el < 600) som('cartela');
  }
  cartT = setTimeout(renderCartela, fim - agoraServ() + 40);
}
const SIGILO_MARCA = '<svg class="sigilo" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><g class="gira"><circle cx="50" cy="50" r="44" stroke-dasharray="3 6"/></g><path d="M50 16 80 68H20z"/><circle cx="50" cy="51" r="8"/></svg>';
function renderCortina() {
  const el = $('#tela-cortina'), c = (S.mesa.palco || {}).cortina, on = !!(c && c.ativa);
  el.classList.toggle('on', on);
  setHTML(el, on ? `<div class="cort-in"><div class="cort-sig">${SIGILO_MARCA}</div>${c.texto ? `<div class="cort-txt">${esc(c.texto)}</div>` : ''}${c.sub ? `<div class="cort-sub">${esc(c.sub)}</div>` : ''}</div>` : '');
}
function renderFiltro(f) {
  f = FILTROS_OPC.some(x => x[0] === f) ? f : 'normal';
  $('#tela-grade').className = 'tela-grade f-' + f;
  $('#tela-grade2').className = 'tela-grade g2-' + f;
  $('#tela-vhs').classList.toggle('on', f === 'vhs');
}
// "vez de fulano" quando o turno anda (não anuncia o que já estava valendo quando a tela abriu)
function checaTurno() {
  const ini = S.mesa.iniciativa || {}, l = ini.lista || [], cur = l[ini.turno];
  const k = cur ? cur.id + '|' + ini.turno + '|' + ini.rodada : '';
  if (S.turnoK === undefined) { S.turnoK = k; return; }
  if (k === S.turnoK) return;
  S.turnoK = k;
  if (!cur || !camadaOn('turno')) return;
  const box = $('#tela-turno');
  box.innerHTML = `<div class="turno-in"><span class="lbl">Rodada ${num(ini.rodada, 1)}</span><b>Vez de ${esc(cur.nome)}</b></div>`;
  box.classList.remove('on'); void box.offsetWidth; box.classList.add('on'); som('turno');
}

/* ================= clima e ambiente ================= */
const AMB = { ativos: new Set(), int: 2, ts: 0, chave: null, raf: 0, tick: 0, parts: {}, sons: {}, flash: 0, dpr: 1, cv: null, ctx: null, prox: {}, rng: null };
const CANVAS_AMB = ['chuva', 'tempestade', 'neve', 'brasas', 'estatica', 'sangue', 'vento', 'cinzas', 'espiritos', 'fogo', 'submerso', 'grilos'];
const ambLocal = () => LS.get('mv.amb', !reduz());
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function alternaAmbiente(id) {
  const a = S.mesa.ambiente, lista = new Set(a ? a.lista : []);
  if (lista.has(id)) lista.delete(id); else { if (lista.size >= 6) return toast('No máximo 6 ao mesmo tempo.'); lista.add(id); }
  writeMesa({ ambiente: lista.size ? { lista: [...lista], intensidade: a ? a.intensidade : 2 } : null });
}
function aplicaAmbiente() {
  const a = S.mesa && S.mesa.ambiente;
  const ver = S.modo === 'tela' ? camadaOn('clima') : ambLocal();
  const lista = a && ver && S.code ? a.lista.filter(x => AMBIENTES.some(([k]) => k === x)) : [];
  const int = a ? clampN(a.intensidade, 1, 3, 2) : 2, ts = a ? num(a.ts) : 0;
  $$('#amb-grid [data-amb]').forEach(b => b.setAttribute('aria-pressed', String(!!a && a.lista.includes(b.dataset.amb))));
  $$('[data-ambint]').forEach(b => b.setAttribute('aria-pressed', String(!!a && +b.dataset.ambint === int)));
  const chave = lista.join(',') + '|' + int + '|' + ts + '|' + S.modo;
  if (AMB.chave === chave) return;
  AMB.chave = chave;
  const PARTES = { folhas: 'vento', bolhas: 'submerso', vagalumes: 'grilos', chuva: 'chuva' };
  for (const id of Object.keys(AMB.parts)) { const dono = PARTES[id] || id; if (!lista.includes(dono) && !(id === 'chuva' && lista.includes('tempestade'))) delete AMB.parts[id]; }
  AMB.ts0 = ts || agoraServ();
  if (!lista.includes('olhos')) { const ol = $('#amb-olhos'); if (ol) ol.innerHTML = ''; }
  AMB.ativos = new Set(lista); AMB.int = int;
  const el = $('#amb');
  el.className = 'amb ' + lista.map(x => 'a-' + x).join(' ') + ' i' + int + (S.modo === 'tela' ? ' na-tela' : '');
  const bpm = [60, 88, 128][int - 1];
  el.style.setProperty('--bat', (60 / bpm).toFixed(3) + 's');
  // trovões caem na mesma hora em todos os aparelhos: sementes iguais
  if (lista.includes('tempestade') && ts) {
    if (AMB.ts !== ts || !AMB.rng) { AMB.ts = ts; AMB.rng = mulberry(ts); AMB.prox.trovao = ts + 2500; }
    while (AMB.prox.trovao < agoraServ() - 500) AMB.prox.trovao += proxTrovao();
  }
  if (!AMB.prox.batida) AMB.prox.batida = agoraServ();
  if (!AMB.prox.sussurro) AMB.prox.sussurro = agoraServ() + 3000;
  const usaCanvas = lista.some(x => CANVAS_AMB.includes(x));
  if (usaCanvas && !AMB.raf) { tamCanvas(); AMB.ult = 0; AMB.raf = requestAnimationFrame(quadro); }
  if (!usaCanvas && AMB.raf) { cancelAnimationFrame(AMB.raf); AMB.raf = 0; if (AMB.ctx) AMB.ctx.clearRect(0, 0, AMB.cv.width, AMB.cv.height); }
  if (lista.length && !AMB.tick) AMB.tick = setInterval(tickAmb, 100);
  if (!lista.length && AMB.tick) { clearInterval(AMB.tick); AMB.tick = 0; }
  atualizaSonsAmb(); mostraDesbloq();
}
const proxTrovao = () => 5000 + AMB.rng() * [16000, 11000, 6500][AMB.int - 1];
function tickAmb() {
  const agora = agoraServ(), A = AMB.ativos;
  if (A.has('tempestade') && AMB.rng && agora >= AMB.prox.trovao) {
    const era = AMB.prox.trovao; AMB.prox.trovao += proxTrovao();
    if (agora - era < 3000) { AMB.flash = .9; tocarEfeito('raio'); }
  }
  if (A.has('coracao') && agora >= AMB.prox.batida) { AMB.prox.batida = agora + 60000 / [60, 88, 128][AMB.int - 1]; som('batida'); }
  if (A.has('brasas') && Math.random() < .12 * AMB.int) som('estalo');
  if (A.has('paranoia') && agora >= AMB.prox.sussurro) {
    AMB.prox.sussurro = agora + 5000 + Math.random() * (16000 / AMB.int);
    som('sussurro');
    if (!reduz()) { const al = $$('.abalavel'); al.forEach(x => x.classList.add('fx-micro')); setTimeout(() => al.forEach(x => x.classList.remove('fx-micro')), 380); }
  }
  // relógio bate no segundo do servidor: todo mundo ouve o tique junto
  if (A.has('relogio')) { const sg = Math.floor(agora / 1000); if (sg !== AMB.seg) { AMB.seg = sg; som(sg % 2 ? 'tic' : 'tac'); } }
  if (A.has('grilos') && agora >= (AMB.prox.grilo || 0)) { AMB.prox.grilo = agora + 260 + Math.random() * 900 / AMB.int; som('grilo'); }
  if (A.has('submerso') && Math.random() < .03 * AMB.int) som('bolha');
  if (A.has('fogo') && Math.random() < .18 * AMB.int) som('estalo');
  if (A.has('cinzas') && Math.random() < .025 * AMB.int) som('estalo');
  if (A.has('olhos') && agora >= (AMB.prox.olhos || 0)) { AMB.prox.olhos = agora + 2200 + Math.random() * 6000 / AMB.int; poeOlhos(); if (Math.random() < .35) som('rosnado'); }
  if (A.has('espiritos') && agora >= (AMB.prox.esp || 0)) { const prim = !AMB.prox.esp; AMB.prox.esp = agora + 6000 + Math.random() * 10000 / AMB.int; if (!prim) som('lamento'); }
  if (A.has('vhs')) {
    const s = Math.max(0, Math.floor((agora - (AMB.ts0 || agora)) / 1000));
    if (s !== AMB.osdS) { AMB.osdS = s; const o = $('.amb-osd'); if (o) o.textContent = 'PLAY ▸ ' + [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(x => String(x).padStart(2, '0')).join(':'); }
  }
}
function poeOlhos() {
  const box = $('#amb-olhos'); if (!box || box.childElementCount > 4) return;
  const esq = Math.random() < .5, x = esq ? 4 + Math.random() * 22 : 74 + Math.random() * 22, y = 10 + Math.random() * 75, s = .5 + Math.random() * .8;
  const el = document.createElement('i'); el.className = 'par-olhos'; el.style.cssText = `left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;--s:${s.toFixed(2)}`; el.innerHTML = '<b></b><b></b>';
  box.appendChild(el); setTimeout(() => el.remove(), 4400);
}
function tamCanvas() {
  if (!AMB.cv) { AMB.cv = $('#amb-cv'); AMB.ctx = AMB.cv.getContext('2d'); }
  AMB.dpr = Math.min(1.5, window.devicePixelRatio || 1);
  AMB.cv.width = Math.round(innerWidth * AMB.dpr); AMB.cv.height = Math.round(innerHeight * AMB.dpr);
}
window.addEventListener('resize', () => { if (AMB.raf) { tamCanvas(); AMB.parts = {}; } });
const R = Math.random;
function quadro(t) {
  AMB.raf = requestAnimationFrame(quadro);
  if (document.hidden) return;
  const c = AMB.ctx, W = AMB.cv.width, H = AMB.cv.height, d = AMB.dpr, A = AMB.ativos, k = [.5, 1, 1.7][AMB.int - 1];
  const f = Math.min(3, AMB.ult ? (t - AMB.ult) / 16.7 : 1); AMB.ult = t;
  const area = (W * H) / (d * d);
  c.clearRect(0, 0, W, H);
  if (A.has('chuva') || A.has('tempestade')) {
    const forte = A.has('tempestade'), n = Math.round(area / (forte ? 5000 : 9000) * k), vento = (forte ? 5 : 1.5) * d;
    let P = AMB.parts.chuva; if (!P || P.length !== n) P = AMB.parts.chuva = Array.from({ length: n }, () => ({ x: R() * (W + 300) - 300, y: R() * H, v: (15 + R() * 12) * d, l: (12 + R() * 16) * d }));
    c.strokeStyle = 'rgba(190,205,235,.42)'; c.lineWidth = d; c.beginPath();
    for (const p of P) { p.y += p.v * f; p.x += vento * f; if (p.y > H + 20 || p.x > W + 20) { p.y = -20 - R() * 120; p.x = R() * (W + 300) - 300; } c.moveTo(p.x, p.y); c.lineTo(p.x - vento * 1.6, p.y - p.l); }
    c.stroke();
  }
  if (A.has('neve')) {
    const n = Math.round(area / 7000 * k);
    let P = AMB.parts.neve; if (!P || P.length !== n) P = AMB.parts.neve = Array.from({ length: n }, () => ({ x: R() * W, y: R() * H, r: (1 + R() * 2.6) * d, v: (.5 + R() * 1.3) * d, o: R() * 6.28 }));
    c.fillStyle = 'rgba(240,242,255,.85)'; c.beginPath();
    for (const p of P) { p.y += p.v * f; p.o += .02 * f; p.x += Math.sin(p.o) * .6 * d * f; if (p.y > H + 5) { p.y = -5; p.x = R() * W; } c.moveTo(p.x + p.r, p.y); c.arc(p.x, p.y, p.r, 0, 6.283); }
    c.fill();
  }
  if (A.has('brasas')) {
    const n = Math.round(area / 16000 * k);
    let P = AMB.parts.brasas; if (!P || P.length !== n) P = AMB.parts.brasas = Array.from({ length: n }, () => ({ x: R() * W, y: H * (.3 + R() * .8), r: (.8 + R() * 2) * d, v: (.6 + R() * 1.6) * d, o: R() * 6.28, a: .4 + R() * .6 }));
    c.globalCompositeOperation = 'lighter';
    for (const p of P) {
      p.y -= p.v * f; p.o += .05 * f; p.x += Math.sin(p.o) * .8 * d * f;
      if (p.y < -10) { p.y = H + 10; p.x = R() * W; }
      const al = p.a * (.6 + .4 * Math.sin(p.o * 3)) * Math.min(1, p.y / H * 1.6);
      c.fillStyle = `rgba(255,${120 + Math.round(60 * Math.sin(p.o))},40,${al.toFixed(2)})`;
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.283); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
  }
  if (A.has('sangue')) {
    const n = [4, 8, 14][AMB.int - 1];
    let P = AMB.parts.sangue; if (!P || P.length !== n) P = AMB.parts.sangue = Array.from({ length: n }, () => novaGota(W, H, d, true));
    for (const p of P) {
      if (p.y < p.fim) p.y += p.v * f * (p.y < p.fim * .2 ? .4 : 1); else { p.a -= .004 * f; if (p.a <= 0) { Object.assign(p, novaGota(W, H, d, false)); if (S.som && R() < .5) som('pingo'); } }
      c.fillStyle = `rgba(120,0,14,${p.a.toFixed(2)})`;
      c.fillRect(p.x - p.w / 2, 0, p.w, p.y);
      c.beginPath(); c.arc(p.x, p.y, p.w * .95, 0, 6.283); c.fill();
    }
  }
  if (A.has('estatica')) {
    if (!AMB.ruido) { AMB.ruido = document.createElement('canvas'); AMB.ruido.width = 200; AMB.ruido.height = 120; }
    const rc = AMB.ruido.getContext('2d'), img = rc.createImageData(200, 120), b = img.data;
    for (let i = 0; i < b.length; i += 4) { const v = R() * 255 | 0; b[i] = b[i + 1] = b[i + 2] = v; b[i + 3] = 255; }
    rc.putImageData(img, 0, 0);
    c.globalAlpha = [.06, .1, .16][AMB.int - 1]; c.imageSmoothingEnabled = false; c.drawImage(AMB.ruido, 0, 0, W, H); c.globalAlpha = 1;
    if (R() < .04) { c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(0, R() * H, W, (4 + R() * 30) * d); }
  }
  if (A.has('vento')) {
    const n = Math.round(area / 30000 * k) + 6;
    let P = AMB.parts.vento; if (!P || P.length !== n) P = AMB.parts.vento = Array.from({ length: n }, () => ({ x: R() * W, y: R() * H, v: (9 + R() * 14) * d, l: (60 + R() * 160) * d, a: .05 + R() * .12, o: R() * 6.28 }));
    c.lineWidth = d * 1.2; c.lineCap = 'round';
    for (const p of P) { p.x += p.v * f; p.o += .03 * f; const yy = p.y + Math.sin(p.o) * 8 * d; if (p.x - p.l > W) { p.x = -R() * 200 * d; p.y = R() * H; } c.strokeStyle = `rgba(220,225,235,${p.a.toFixed(3)})`; c.beginPath(); c.moveTo(p.x, yy); c.quadraticCurveTo(p.x - p.l / 2, yy - 6 * d, p.x - p.l, yy); c.stroke(); }
    const nf = Math.round(area / 60000 * k) + 3;
    let F = AMB.parts.folhas; if (!F || F.length !== nf) F = AMB.parts.folhas = Array.from({ length: nf }, () => ({ x: R() * W, y: R() * H, v: (5 + R() * 7) * d, r: (2 + R() * 3) * d, o: R() * 6.28, g: R() * 6.28 }));
    c.fillStyle = 'rgba(150,120,90,.55)';
    for (const p of F) { p.x += p.v * f; p.o += .08 * f; p.g += .15 * f; p.y += Math.sin(p.o) * 1.4 * d * f; if (p.x > W + 20) { p.x = -20; p.y = R() * H; } c.save(); c.translate(p.x, p.y); c.rotate(p.g); c.fillRect(-p.r, -p.r / 2.5, p.r * 2, p.r / 1.25); c.restore(); }
  }
  if (A.has('cinzas')) {
    const n = Math.round(area / 9000 * k);
    let P = AMB.parts.cinzas; if (!P || P.length !== n) P = AMB.parts.cinzas = Array.from({ length: n }, () => ({ x: R() * W, y: R() * H, r: (1 + R() * 2.4) * d, v: (.35 + R() * .8) * d, o: R() * 6.28, q: R() < .12 }));
    for (const p of P) { p.y += p.v * f; p.o += .015 * f; p.x += (Math.sin(p.o) * .5 + .25) * d * f; if (p.y > H + 5) { p.y = -5; p.x = R() * W; } c.fillStyle = p.q ? `rgba(255,140,60,${(.5 + .4 * Math.sin(p.o * 5)).toFixed(2)})` : 'rgba(170,165,160,.55)'; c.beginPath(); c.ellipse(p.x, p.y, p.r, p.r * .6, p.o, 0, 6.283); c.fill(); }
  }
  if (A.has('fogo')) {
    const n = Math.round(area / 9000 * k);
    let P = AMB.parts.fogo; if (!P || P.length !== n) P = AMB.parts.fogo = Array.from({ length: n }, () => ({ x: R() * W, y: H * (.6 + R() * .5), r: (.8 + R() * 2.2) * d, v: (1.2 + R() * 2.8) * d, o: R() * 6.28, a: .5 + R() * .5 }));
    c.globalCompositeOperation = 'lighter';
    for (const p of P) { p.y -= p.v * f; p.o += .09 * f; p.x += Math.sin(p.o) * 1.3 * d * f; if (p.y < H * .1) { p.y = H + 10; p.x = R() * W; } const al = Math.max(0, p.a * Math.min(1, (p.y / H - .1) * 1.8)); c.fillStyle = `rgba(255,${150 + Math.round(70 * Math.sin(p.o))},50,${al.toFixed(2)})`; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.283); c.fill(); }
    c.globalCompositeOperation = 'source-over';
  }
  if (A.has('espiritos')) {
    const n = [3, 5, 8][AMB.int - 1];
    let P = AMB.parts.espiritos; if (!P || P.length !== n) P = AMB.parts.espiritos = Array.from({ length: n }, () => novoEsp(W, H, d, true));
    c.globalCompositeOperation = 'lighter';
    for (const p of P) {
      p.t += f; p.x += p.vx * f + Math.sin(p.t * .02 + p.o) * .6 * d * f; p.y += p.vy * f;
      if (p.t > p.dur) Object.assign(p, novoEsp(W, H, d, false));
      const vida = Math.max(0, Math.min(1, p.t / 120, (p.dur - p.t) / 120));
      p.rastro.push([p.x, p.y]); if (p.rastro.length > 26) p.rastro.shift();
      for (let i = 0; i < p.rastro.length; i++) { const [x, y] = p.rastro[i], k2 = i / p.rastro.length; c.fillStyle = `rgba(180,215,255,${(.05 * k2 * vida).toFixed(3)})`; c.beginPath(); c.arc(x, y, p.r * (.4 + k2 * .6), 0, 6.283); c.fill(); }
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 2.2); g.addColorStop(0, `rgba(230,240,255,${(.55 * vida).toFixed(3)})`); g.addColorStop(1, 'rgba(150,190,255,0)');
      c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, p.r * 2.2, 0, 6.283); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
  }
  if (A.has('submerso')) {
    const n = Math.round(area / 26000 * k) + 4;
    let P = AMB.parts.bolhas; if (!P || P.length !== n) P = AMB.parts.bolhas = Array.from({ length: n }, () => ({ x: R() * W, y: R() * H, r: (2 + R() * 6) * d, v: (.6 + R() * 1.6) * d, o: R() * 6.28 }));
    c.lineWidth = d;
    for (const p of P) { p.y -= p.v * f; p.o += .05 * f; p.x += Math.sin(p.o) * .7 * d * f; if (p.y < -10) { p.y = H + 10; p.x = R() * W; } c.strokeStyle = 'rgba(200,235,255,.45)'; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.283); c.stroke(); c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.arc(p.x - p.r * .35, p.y - p.r * .35, p.r * .25, 0, 6.283); c.fill(); }
  }
  if (A.has('grilos')) {
    const n = [6, 10, 16][AMB.int - 1];
    let P = AMB.parts.vagalumes; if (!P || P.length !== n) P = AMB.parts.vagalumes = Array.from({ length: n }, () => ({ x: R() * W, y: H * (.35 + R() * .6), o: R() * 6.28, v: .004 + R() * .01, vx: (R() - .5) * .5 * d, vy: (R() - .5) * .3 * d }));
    c.globalCompositeOperation = 'lighter';
    for (const p of P) {
      p.o += p.v * 6 * f; p.x += p.vx * f; p.y += p.vy * f;
      if (p.x < 0 || p.x > W) p.vx *= -1; if (p.y < H * .3 || p.y > H) p.vy *= -1;
      const al = Math.max(0, Math.sin(p.o)) ** 3; if (al < .02) continue;
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, 9 * d); g.addColorStop(0, `rgba(220,255,140,${(.9 * al).toFixed(2)})`); g.addColorStop(1, 'rgba(160,255,80,0)');
      c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, 9 * d, 0, 6.283); c.fill();
    }
    c.globalCompositeOperation = 'source-over';
  }
  if (AMB.flash > 0) { c.fillStyle = `rgba(225,232,255,${(AMB.flash * .5).toFixed(2)})`; c.fillRect(0, 0, W, H); AMB.flash *= .85; if (AMB.flash < .02) AMB.flash = 0; }
}
function novoEsp(W, H, d, inicio) { return { x: R() * W, y: H * (.3 + R() * .7), vx: (R() - .5) * .8 * d, vy: -(.3 + R() * .6) * d, r: (8 + R() * 14) * d, t: inicio ? R() * 300 : 0, dur: 400 + R() * 500, o: R() * 6.28, rastro: [] }; }
function novaGota(W, H, d, inicio) { return { x: R() * W, y: inicio ? R() * H * .3 : 0, fim: H * (.15 + R() * .6), v: (.3 + R() * 1.1) * d, w: (2 + R() * 4) * d, a: .55 + R() * .35 }; }
document.addEventListener('visibilitychange', () => { AMB.ult = 0; });

/* sons contínuos de cada ambiente */
function atualizaSonsAmb() {
  const quer = S.som && !PREVIEW ? AMB.ativos : new Set();
  for (const id of Object.keys(AMB.sons)) if (!quer.has(id) || AMB.sons[id].int !== AMB.int) pararSomAmb(id);
  for (const id of quer) if (!AMB.sons[id]) iniciarSomAmb(id);
}
function iniciarSomAmb(id) {
  const a = ac(); if (!a) return;
  const g = a.createGain(); g.gain.value = 0.0001; g.connect(saida('amb') || a.destination);
  const nodes = [], vol = [.45, .75, 1.05][AMB.int - 1] * 1.5;
  const ruidoLoop = (tipo, freq, q, ganho) => { const s = ruido(a, 3); s.loop = true; const f = a.createBiquadFilter(); f.type = tipo; f.frequency.value = freq; f.Q.value = q; const gg = a.createGain(); gg.gain.value = ganho; s.connect(f); f.connect(gg); gg.connect(g); s.start(); nodes.push(s); return { f, gg }; };
  const osc = (tipo, freq, ganho, filtro) => { const o = a.createOscillator(); o.type = tipo; o.frequency.value = freq; const og = a.createGain(); og.gain.value = ganho; if (filtro) { const fl = a.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = filtro; o.connect(fl); fl.connect(og); } else o.connect(og); og.connect(g); o.start(); nodes.push(o); return { o, og }; };
  const mod = (freq, prof, param) => { const l = a.createOscillator(); l.frequency.value = freq; const lg = a.createGain(); lg.gain.value = prof; l.connect(lg); lg.connect(param); l.start(); nodes.push(l); };
  switch (id) {
    case 'chuva': ruidoLoop('highpass', 1400, .5, .22); ruidoLoop('bandpass', 500, .6, .12); break;
    case 'tempestade': ruidoLoop('highpass', 900, .5, .32); ruidoLoop('lowpass', 260, .7, .3); break;
    case 'neve': { const { f } = ruidoLoop('bandpass', 450, 2.5, .3); mod(.11, 260, f.frequency); break; }
    case 'neblina': osc('sine', 55, .1); osc('sine', 55.6, .1); osc('sine', 82.4, .05); ruidoLoop('lowpass', 180, .5, .14); break;
    case 'brasas': ruidoLoop('lowpass', 420, .7, .2); break;
    case 'estatica': ruidoLoop('highpass', 2800, .3, .07); break;
    case 'luz': osc('sawtooth', 60, .05, 420); osc('sawtooth', 120, .02, 600); break;
    case 'escuro': osc('sine', 41, .14); osc('sine', 61.7, .05); break;
    case 'paranoia': osc('sine', 110, .03); osc('sine', 116.5, .03); break;
    case 'sangue': ruidoLoop('lowpass', 120, .5, .08); break;
    case 'vento': { const r1 = ruidoLoop('bandpass', 520, .9, .3); mod(.07, 320, r1.f.frequency); mod(.05, .18, r1.gg.gain); const r2 = ruidoLoop('lowpass', 260, .6, .16); mod(.09, .1, r2.gg.gain); const u = osc('sine', 430, .012); mod(.13, 80, u.o.frequency); break; }
    case 'cinzas': ruidoLoop('lowpass', 140, .6, .2); osc('sine', 46, .06); break;
    case 'espiritos': for (const [f0, gv] of [[220, .022], [261.6, .016], [329.6, .014], [440.8, .008]]) { const v = osc('sine', f0, gv); mod(.2 + Math.random() * .2, gv * .8, v.og.gain); mod(.3, 1.4, v.o.frequency); } break;
    case 'aurora': for (const [f0, gv] of [[660, .009], [880, .008], [990, .006], [1320, .004]]) { const v = osc('sine', f0, gv); mod(.07 + Math.random() * .1, gv * .9, v.og.gain); } break;
    case 'fogo': ruidoLoop('lowpass', 520, .7, .32); ruidoLoop('bandpass', 1300, .8, .05); break;
    case 'submerso': { const r = ruidoLoop('lowpass', 240, .8, .36); mod(.08, 70, r.f.frequency); osc('sine', 58, .07); break; }
    case 'vhs': ruidoLoop('highpass', 5200, .4, .045); osc('sine', 60, .03); osc('sine', 120, .014); break;
    case 'grilos': ruidoLoop('lowpass', 300, .5, .035); break;
    case 'olhos': osc('sine', 49, .12); osc('sine', 49.7, .1); osc('sine', 73.5, .03); break;
  }
  const t = a.currentTime; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 1.6);
  AMB.sons[id] = { g, nodes, int: AMB.int };
}
function pararSomAmb(id) {
  const sn = AMB.sons[id]; delete AMB.sons[id]; if (!sn || !AC) return;
  const t = AC.currentTime; sn.g.gain.cancelScheduledValues(t); sn.g.gain.setValueAtTime(sn.g.gain.value, t); sn.g.gain.linearRampToValueAtTime(0.0001, t + .9);
  setTimeout(() => { sn.nodes.forEach(n => { try { n.stop(); } catch {} }); try { sn.g.disconnect(); } catch {} }, 1100);
}

/* ================= efeitos e pistas ================= */
let fxT;
const FX_DUR = { apagao: 2700, sangue: 2100, glitch: 1100, tremor: 950, susto: 600, trovao: 1800, raio: 1300, tiro: 700, batidas: 1200, sussurro: 2900, vidro: 2700,
  olhos: 2800, vulto: 1300, respingo: 3800, distorcao: 1900, flash: 1000, explosao: 2300, sino: 3000, passos: 3000, rangido: 1900, respiracao: 3800, inverter: 1300, mensagem: 5200 };
const MEXE = ['fx-glitch', 'fx-tremor', 'fx-tiro', 'fx-trovao', 'fx-batidas', 'fx-explosao', 'fx-rangido', 'fx-passos'];
const VULTO_SVG = '<svg viewBox="0 0 60 160" fill="currentColor" aria-hidden="true"><path d="M30 4c7.5 0 13 6 13 13.5S37.5 31 30 31 17 25 17 17.5 22.5 4 30 4zM13 39c4.5-4 10.5-6 17-6s12.5 2 17 6l9 48-8 2.5-6-31V160h-9.5V104h-5v56H18V58.5l-6 31-8-2.5z"/></svg>';
// vibração no celular (no app Android, ou no navegador que suportar), só pros jogadores
const VIBRA = { susto: '0,400', trovao: '0,80,120,500', tremor: '0,150,60,150,60,300', explosao: '0,700', tiro: '0,120', batidas: '0,90,240,90,240,90',
  apagao: '0,60,1800,200', glitch: '0,30,40,30,40,30,40,30', sangue: '0,100,200,100,550,100,200,100', vulto: '0,250', olhos: '0,60,300,60', passos: '0,40,400,60,400,80,400,100,400,140' };
function vibrar(padrao) {
  if (S.modo !== 'mesa' || S.mestre || !S.som) return;
  try { if (window.MesaVivaApp) return MesaVivaApp.vibrar(padrao); if (navigator.vibrate) navigator.vibrate(padrao.split(',').slice(1).map(Number)); } catch {}
}
function tocarEfeito(tipo, e = {}) {
  som(tipo);
  if (VIBRA[tipo]) vibrar(VIBRA[tipo]);
  const fx = $('#fx'), alvos = $$('.abalavel');
  alvos.forEach(a => a.classList.remove(...MEXE)); fx.className = 'fx';
  void fx.offsetWidth;
  fx.classList.add('on', 'fx-' + tipo);
  if (MEXE.includes('fx-' + tipo) && !reduz()) alvos.forEach(a => a.classList.add('fx-' + tipo));
  extraEfeito(tipo, e);
  clearTimeout(fxT);
  fxT = setTimeout(() => { alvos.forEach(a => a.classList.remove(...MEXE)); fx.className = 'fx'; }, FX_DUR[tipo] || 1200);
}
function extraEfeito(tipo, e) {
  const ex = $('#fx-extra'); if (!ex || reduz()) return;
  const add = (html, ms, cls) => { const d = document.createElement('div'); d.className = 'fxe ' + cls; d.innerHTML = html; ex.appendChild(d); setTimeout(() => d.remove(), ms); return d; };
  switch (tipo) {
    case 'olhos': { let h = ''; const n = 3 + Math.floor(R() * 3); for (let i = 0; i < n; i++) h += `<i class="par-olhos" style="left:${(8 + R() * 84).toFixed(1)}%;top:${(12 + R() * 70).toFixed(1)}%;--s:${(.6 + R() * 1.1).toFixed(2)};animation-delay:${(R() * 1.1).toFixed(2)}s"><b></b><b></b></i>`; add(h, 3000, 'fxe-olhos'); break; }
    case 'vulto': add(`<i class="vulto ${R() < .5 ? 'esq' : 'dir'}">${VULTO_SVG}</i>`, 1400, 'fxe-vulto'); break;
    case 'respingo': { let h = ''; const n = 4 + Math.floor(R() * 4); for (let i = 0; i < n; i++) h += respingoSVG(); add(h, 3900, 'fxe-respingo'); break; }
    case 'distorcao': ondas(1800); break;
    case 'explosao': add('<i class="exp-fumaca"></i>', 2500, 'fxe-exp'); break;
    case 'sino': add('<i class="onda"></i><i class="onda" style="animation-delay:.9s"></i>', 3200, 'fxe-sino'); break;
    case 'mensagem': { const t = String(e.texto || '').trim() || '…'; add(`<div class="msg-par">${[...t].map((c, i) => `<span style="animation-delay:${(.25 + i * .07).toFixed(2)}s">${esc(c)}</span>`).join('')}</div>`, 5300, 'fxe-msg'); break; }
  }
}
function respingoSVG() {
  const x = 5 + R() * 90, y = 8 + R() * 78, s = 10 + R() * 20, esp = R() < .5 ? ' scaleX(-1)' : '';
  let c = `<circle cx="50" cy="48" r="${(15 + R() * 8).toFixed(1)}"/>`;
  const n = 7 + Math.floor(R() * 8);
  for (let i = 0; i < n; i++) { const a = R() * 6.283, dd = 18 + R() * 28; c += `<circle cx="${(50 + Math.cos(a) * dd).toFixed(1)}" cy="${(48 + Math.sin(a) * dd * .8).toFixed(1)}" r="${(1.5 + R() * 5.5).toFixed(1)}"/>`; }
  const nd = 1 + Math.floor(R() * 3);
  for (let i = 0; i < nd; i++) { const w = 2 + R() * 3; c += `<rect class="escorre" x="${(40 + R() * 20).toFixed(1)}" y="52" width="${w.toFixed(1)}" height="${(25 + R() * 22).toFixed(1)}" rx="${(w / 2).toFixed(1)}" style="animation-delay:${(.3 + R() * .8).toFixed(2)}s"/>`; }
  return `<svg class="splat" viewBox="0 0 100 100" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;width:${s.toFixed(1)}vmin;--tr:translate(-50%,-50%)${esp};animation-delay:${(R() * .35).toFixed(2)}s" aria-hidden="true">${c}</svg>`;
}
// distorção: o filtro SVG de ondas, com a força subindo e descendo
let ondasRaf = 0;
function ondas(ms) {
  const disp = $('#fx-disp'), turb = $('#fx-turb'); if (!disp) return;
  const alvos = [...$$('.abalavel'), $('#tela-fundo')].filter(Boolean);
  alvos.forEach(a => a.classList.add('fx-ondas'));
  cancelAnimationFrame(ondasRaf);
  const t0 = performance.now();
  const passo = t => {
    const k = (t - t0) / ms;
    if (k >= 1) { disp.setAttribute('scale', '0'); alvos.forEach(a => a.classList.remove('fx-ondas')); return; }
    disp.setAttribute('scale', (38 * Math.sin(Math.PI * k)).toFixed(1));
    turb.setAttribute('baseFrequency', `${(.006 + .004 * Math.sin(k * 9)).toFixed(4)} ${(.028 + .01 * Math.cos(k * 7)).toFixed(4)}`);
    ondasRaf = requestAnimationFrame(passo);
  };
  ondasRaf = requestAnimationFrame(passo);
}
function checaEfeito() {
  const e = S.mesa && S.mesa.efeito;
  if (!e || !e.ts || e.ts <= S.efeitoVisto) return;
  S.efeitoVisto = e.ts;
  if (e.ts >= S.entrouEm - 3000) tocarEfeito(e.tipo);
}
function checaPista() {
  const p = S.pista;
  if (!p || !p.ativo) { $('#pista-ov').hidden = true; return; }
  if (p.ts > S.pistaVista) { S.pistaVista = p.ts; if (S.modo === 'mesa') abrePista(); else som('pista'); }
}
function abrePista() {
  const p = S.pista; if (!p) return;
  $('#pista-foto').innerHTML = (imgOk(p.img) ? `<img src="${p.img}" alt="">` : '') + (p.legenda ? `<figcaption>${esc(p.legenda)}</figcaption>` : '');
  $('#pista-ov').hidden = false; som('pista'); renderBanners();
}

/* ================= posição livre dos elementos da transmissão ================= */
// O mestre arrasta as coisas na prévia (aba Palco). Quem tem posição sai do layout automático
// e vai pra #tela-livre, em % da tela; quem não tem continua onde o layout põe.
const MOVEIS = { titulo: '.tela-titulo', ini: '#tela-ini', mapa: '#tela-mapa', pista: '#tela-pista', letreiro: '#tela-letreiro', chefe: '#tela-chefe' };
const ROT_MOVEIS = { titulo: 'Título', ini: 'Iniciativa', mapa: 'Mapa', pista: 'Pista', letreiro: 'Letreiro', chefe: 'Chefe', dados: 'Dados' };
// caixas com tamanho próprio quando ficam livres (% da largura, % da altura)
const CAIXA_LIVRE = { chefe: [40, 62], mapa: [46, 58], pista: [34, 46] };
let EDIT = false, SEL = null;
const ARR = { k: null, pos: null };
const POS_PEND = {};
function posDe(k) {
  if (ARR.k === k && ARR.pos) return ARR.pos;
  if (k in POS_PEND) return POS_PEND[k] === 'auto' ? null : POS_PEND[k];
  return (((S.mesa && S.mesa.palco) || {}).pos || {})[k] || null;
}
function poeEm(el, p) { el.classList.add('livre'); el.style.left = p.x + '%'; el.style.top = p.y + '%'; el.style.setProperty('--s', p.s || 1); }
// mudar um nó de lugar no DOM reinicia as animações de CSS (o chefe sumia de novo por 5 s, o letreiro se escrevia de novo).
// moveBefore() muda sem reiniciar; onde ele não existe (o OBS), guarda o ponto de cada animação e devolve depois.
function moveSemReiniciar(el, pai, ref = null) {
  if (typeof pai.moveBefore === 'function' && el.isConnected && pai.isConnected) { try { pai.moveBefore(el, ref); return; } catch {} }
  let velhas = [];
  try { velhas = el.getAnimations({ subtree: true }).filter(a => a.animationName && a.currentTime != null).map(a => ({ alvo: a.effect && a.effect.target, ps: a.effect && a.effect.pseudoElement, nome: a.animationName, t: a.currentTime })); } catch {}
  pai.insertBefore(el, ref);
  if (!velhas.length) return;
  try {
    const novas = el.getAnimations({ subtree: true });
    for (const v of velhas) {
      const a = novas.find(n => n.animationName === v.nome && n.effect && n.effect.target === v.alvo && n.effect.pseudoElement === v.ps);
      if (a) a.currentTime = v.t;
    }
  } catch {}
}
function tiraPos(el) { el.classList.remove('livre'); el.style.left = el.style.top = ''; el.style.removeProperty('--s'); }
// cartas livres (fichas e NPCs) por chave, sem recriar a que está sendo arrastada
function cartasLivres(itens) {
  const box = $('#tela-livre'); if (!box) return;
  const quer = new Set(itens.map(i => i.k));
  for (const el of [...box.querySelectorAll(':scope > .carta-livre')]) if (!quer.has(el.dataset.mover)) el.remove();
  for (const it of itens) {
    let el = box.querySelector(`:scope > .carta-livre[data-mover="${CSS.escape(it.k)}"]`);
    if (!el) { el = document.createElement('article'); el.className = 'carta-livre ' + it.cls; el.dataset.mover = it.k; box.appendChild(el); }
    el.dataset.rotulo = it.rot;
    if (it.tok) el.style.setProperty('--tok', `var(--tok-${it.tok})`);
    setHTML(el, it.html); poeEm(el, posDe(it.k));
  }
}
function aplicaLivres() {
  const livre = $('#tela-livre'); if (!livre) return;
  for (const [k, sel] of Object.entries(MOVEIS)) {
    const el = $(sel); if (!el) continue;
    if (!el._ancora) { el._ancora = document.createComment('casa:' + k); el.before(el._ancora); }
    el.dataset.mover = k;
    const p = posDe(k);
    if (p) { if (el.parentNode !== livre) moveSemReiniciar(el, livre); poeEm(el, p); }
    else if (el.parentNode === livre) { moveSemReiniciar(el, el._ancora.parentNode, el._ancora.nextSibling); tiraPos(el); }
  }
  const ov = $('#dado-ov'), pd = posDe('dados');
  ov._livre = !!pd && S.modo === 'tela'; ov.classList.toggle('pos-livre', ov._livre);
  if (pd) { ov.style.setProperty('--dx', pd.x + '%'); ov.style.setProperty('--dy', pd.y + '%'); ov.style.setProperty('--ds', pd.s || 1); }
  fantasmas();
  if (posDe('mapa')) requestAnimationFrame(ajustaMapa);
  if (posDe('chefe')) requestAnimationFrame(ajustaChefe);
  if (EDIT) requestAnimationFrame(desenhaSel);
}
// no editor, o que não está na tela agora aparece como fantasma, pra dar pra posicionar antes
const FANTASMAS = {
  dados: { pad: { x: 50, y: 9, s: 1 }, centro: true, html: () => `<div class="dv-slot n-normal pousou"><div class="dv-quem">Dados</div><div class="dv-rot">aparecem aqui</div><div class="dv-dados"><div class="dv-d pousou"><div class="dv-svg">${dieSvg(20)}</div><span class="dv-n">20</span></div></div></div>` },
  chefe: { pad: { x: 30, y: 16, s: 1 }, dica: 'quando entrar', html: () => '<div class="ed-fant-box"></div>' },
  letreiro: { pad: { x: 6, y: 68, s: 1 }, html: () => '<div class="lt lt-dossie"><div class="lt-txt">Letreiro</div><div class="lt-sub">aparece aqui</div></div>' },
  pista: { pad: { x: 33, y: 20, s: 1 }, dica: 'quando mostrar', html: () => '<div class="ed-fant-box"></div>' }
};
function visivel(k) {
  const el = MOVEIS[k] && $(MOVEIS[k]); if (!el) return false;
  if (k === 'chefe') return !el.hidden && !!el.firstElementChild;
  return !!el.firstElementChild;
}
function fantasmas() {
  const livre = $('#tela-livre');
  for (const [k, f] of Object.entries(FANTASMAS)) {
    let g = livre.querySelector(`:scope > .ed-fant[data-fant="${k}"]`);
    if (!(EDIT && !visivel(k))) { if (g) g.remove(); continue; }
    if (!g) { g = document.createElement('div'); g.className = 'ed-fant ed-f-' + k + (f.centro ? ' livre-c' : ''); g.dataset.fant = k; g.dataset.mover = k; g.dataset.rotulo = ROT_MOVEIS[k]; g.innerHTML = `<div class="ed-pega">✥ ${ROT_MOVEIS[k]}${f.dica ? `<small> · ${f.dica}</small>` : ''}</div>` + f.html(); livre.appendChild(g); }
    poeEm(g, posDe(k) || f.pad); g.classList.toggle('auto', !posDe(k));
  }
}
function elDe(k) {
  if (!k) return null;
  if (MOVEIS[k] && (visivel(k) || !FANTASMAS[k])) return $(MOVEIS[k]);
  return document.querySelector(`#tela-livre > .ed-fant[data-fant="${CSS.escape(k)}"]`) || document.querySelector(`#tela [data-mover="${CSS.escape(k)}"]`);
}
function rotuloDe(k) {
  if (ROT_MOVEIS[k]) return ROT_MOVEIS[k];
  if (k.startsWith('f:')) return (fichaDe(k.slice(2)) || {}).nome || 'Investigador';
  if (k.startsWith('n:')) return (npcDe(k.slice(2)) || {}).nome || 'NPC';
  return k;
}
// posição atual de algo que ainda está no automático, pra ele não pular quando começa a ser arrastado
function posAtual(k, el) {
  const W = innerWidth, H = innerHeight, r = el.getBoundingClientRect(), cx = CAIXA_LIVRE[k];
  if (k === 'dados') return { x: (r.left + r.width / 2) / W * 100, y: r.top / H * 100, s: 1 };
  if (cx) {
    const s = Math.max(.3, Math.min(3, Math.min(r.width / (cx[0] * W / 100), r.height / (cx[1] * H / 100))));
    return { x: (r.left + r.width / 2) / W * 100 - cx[0] * s / 2, y: (r.top + r.height / 2) / H * 100 - cx[1] * s / 2, s };
  }
  return { x: r.left / W * 100, y: r.top / H * 100, s: 1 };
}
function salvaPos(k, p) {
  const v = p ? { x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100, s: Math.round((p.s || 1) * 1000) / 1000 } : null;
  POS_PEND[k] = v || 'auto';
  if (S.mesa) renderTela();
  api('palco.patch', { patch: { pos: { [k]: v } } }).catch(falha).finally(() => { if (POS_PEND[k] === (v || 'auto')) delete POS_PEND[k]; if (S.mesa) renderTela(); });
}
// a parte que aparece de verdade (as caixas grandes do chefe, mapa, pista e letreiro são quase todas vazias)
const MIOLO = { chefe: '.tch-q,.tch-info', mapa: '.mapa', pista: 'figure', letreiro: '.lt' };
function rectDe(k, el) {
  const partes = MIOLO[k] && !el.classList.contains('ed-fant') ? $$(MIOLO[k], el).map(x => x.getBoundingClientRect()).filter(r => r.width) : [];
  if (!partes.length) return el.getBoundingClientRect();
  const l = Math.min(...partes.map(r => r.left)), t = Math.min(...partes.map(r => r.top)), rr = Math.max(...partes.map(r => r.right)), b = Math.max(...partes.map(r => r.bottom));
  return { left: l, top: t, width: rr - l, height: b - t };
}
function desenhaSel() {
  let s = $('#ed-sel');
  const el = EDIT && SEL ? elDe(SEL) : null, r = el && rectDe(SEL, el);
  $$('#tela-livre > .ed-fant.sel').forEach(g => { if (g !== el) g.classList.remove('sel'); });
  if (!el || !r.width) { if (s) s.hidden = true; return; }
  if (el.classList.contains('ed-fant')) el.classList.add('sel');
  if (!s) {
    s = document.createElement('div'); s.id = 'ed-sel';
    s.innerHTML = '<div class="ed-topo"><div class="ed-rot" title="Arraste pra mover"></div><div class="ed-bts"><button type="button" data-ed="menor" aria-label="Diminuir">−</button><button type="button" data-ed="maior" aria-label="Aumentar">+</button><button type="button" data-ed="auto">Automático</button></div></div><i id="ed-alca" title="Puxe pra mudar o tamanho"></i>';
    document.body.appendChild(s);
  }
  s.hidden = false;
  Object.assign(s.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  s.classList.toggle('baixo', r.top < 70);
  $('.ed-rot', s).textContent = rotuloDe(SEL) + (posDe(SEL) ? '' : ' · automático');
  $('[data-ed="auto"]', s).disabled = !posDe(SEL);
  const topo = $('.ed-topo', s); topo.classList.remove('dir');
  if (r.left + topo.offsetWidth > innerWidth - 8) topo.classList.add('dir');
}
function liga(on) {
  EDIT = !!on; document.body.classList.toggle('editando', EDIT);
  if (!EDIT) { SEL = null; ARR.k = null; }
  if (S.mesa && S.modo === 'tela') renderTela(); else fantasmas();
  desenhaSel();
}
window.addEventListener('message', ev => {
  if (ev.origin !== location.origin || !ev.data || typeof ev.data !== 'object') return;
  if (ev.data.mv === 'editar' && PREVIEW) liga(ev.data.on);
  if (ev.data.mv === 'fechar' && !PREVIEW) fechaEditor();
});
document.addEventListener('pointerdown', ev => {
  if (!EDIT) return;
  if (ev.target.closest('[data-ed]')) return;
  const alca = ev.target.closest('#ed-alca'), rot = !alca && ev.target.closest('#ed-sel .ed-rot');
  const el = alca || rot ? elDe(SEL) : ev.target.closest('#tela [data-mover]');
  if (!el) { SEL = null; desenhaSel(); return; }
  ev.preventDefault();
  const k = alca || rot ? SEL : el.dataset.mover, r = el.getBoundingClientRect();
  SEL = k;
  const p = posDe(k) ? { ...posDe(k) } : posAtual(k, el);
  Object.assign(ARR, { k, pos: { ...p }, p0: { ...p }, modo: alca ? 'escala' : 'move', x0: ev.clientX, y0: ev.clientY, moveu: false });
  if (alca) { ARR.ox = k === 'dados' ? r.left + r.width / 2 : r.left; ARR.oy = r.top; ARR.d0 = Math.max(8, Math.hypot(ev.clientX - ARR.ox, ev.clientY - ARR.oy)); }
  try { document.documentElement.setPointerCapture(ev.pointerId); } catch {}
  document.body.classList.add('arrastando');
  desenhaSel();
}, true);
document.addEventListener('pointermove', ev => {
  if (!EDIT || !ARR.k) return;
  const W = innerWidth, H = innerHeight;
  if (!ARR.moveu && Math.hypot(ev.clientX - ARR.x0, ev.clientY - ARR.y0) < 4) return;
  if (!ARR.moveu) { ARR.moveu = true; if (S.mesa) renderTela(); }
  if (ARR.modo === 'move') { ARR.pos.x = Math.max(-15, Math.min(105, ARR.p0.x + (ev.clientX - ARR.x0) / W * 100)); ARR.pos.y = Math.max(-15, Math.min(105, ARR.p0.y + (ev.clientY - ARR.y0) / H * 100)); }
  else ARR.pos.s = Math.max(.3, Math.min(3, ARR.p0.s * Math.hypot(ev.clientX - ARR.ox, ev.clientY - ARR.oy) / ARR.d0));
  const el = elDe(ARR.k); if (el && el.parentNode === $('#tela-livre')) poeEm(el, ARR.pos);
  desenhaSel();
});
function soltaArrasto() {
  if (!ARR.k) return;
  const k = ARR.k, p = ARR.pos, moveu = ARR.moveu;
  ARR.k = null; ARR.pos = null; document.body.classList.remove('arrastando');
  if (moveu) salvaPos(k, p); else desenhaSel();
}
document.addEventListener('pointerup', soltaArrasto);
document.addEventListener('pointercancel', soltaArrasto);
function acaoEditor(acao) {
  if (!SEL) return;
  const el = elDe(SEL); if (!el) return;
  if (acao === 'auto') return salvaPos(SEL, null);
  const p = posDe(SEL) ? { ...posDe(SEL) } : posAtual(SEL, el);
  if (acao === 'menor' || acao === 'maior') p.s = Math.max(.3, Math.min(3, (p.s || 1) * (acao === 'maior' ? 1.1 : 1 / 1.1)));
  else { const [dx, dy] = acao; p.x = Math.max(-15, Math.min(105, p.x + dx)); p.y = Math.max(-15, Math.min(105, p.y + dy)); }
  salvaPos(SEL, p);
}
document.addEventListener('keydown', ev => {
  if (!EDIT) return;
  if (ev.key === 'Escape') { try { parent.postMessage({ mv: 'fechar' }, location.origin); } catch {} return; }
  if (!SEL) return;
  const passo = ev.shiftKey ? 2 : .25, setas = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, -passo], ArrowDown: [0, passo] };
  if (setas[ev.key]) { ev.preventDefault(); acaoEditor(setas[ev.key]); }
  else if (ev.key === '+' || ev.key === '=') acaoEditor('maior');
  else if (ev.key === '-') acaoEditor('menor');
});
window.addEventListener('resize', () => { if (EDIT) desenhaSel(); });

/* editor no Palco do mestre: a prévia abre grande e passa a aceitar o mouse */
function abreEditor() {
  if (!prevOn()) { LS.set('mv.prev', true); const c = $('#pv-on'); if (c) c.checked = true; }
  S.editPv = true; renderPreview();
}
function fechaEditor() { if (!S.editPv) return; S.editPv = false; renderPreview(); }
function mandaEdicao(f, on) { try { f.contentWindow.postMessage({ mv: 'editar', on: !!on }, location.origin); } catch {} }

/* ================= sigilo do chefe ================= */
// Desenho gerado aqui mesmo (estrela, anéis, glifos inventados ou runas), não é o símbolo de nenhuma obra.
// Três camadas SVG giram separadas; cada uma tem o próprio brilho, então o navegador só gira a imagem pronta.
const RX_COR = /^#[0-9a-fA-F]{6}$/;
const CHEFE_PAD_SITE = { ativo: false, titulo: '', forma: 'pentagrama', aneis: 2, textoTipo: 'glifos', texto: '', cor: '#c8152f', cor2: '#8e6cff', vel: 3, sentido: 1, tam: 100, brilho: 6, pulsar: true, instavel: false, pontos: true, img: null, arte: null, musica: null, somEntrada: 'rugido', fase2Pct: 50, fase2Frase: '', derrotaFrase: '', autoDerrota: true };
const cfgChefe = n => ({ ...CHEFE_PAD_SITE, ...((n && n.chefe) || {}) });
const FORMAS_SIG = { pentagrama: [5, 2, -90], 'pentagrama-inv': [5, 2, 90], hexagrama: [6, 2, -90], heptagrama: [7, 3, -90], octograma: [8, 3, -90], eneagrama: [9, 4, -90], triangulo: [3, 1, -90], quadrados: [8, 2, -90], nenhuma: null };
const FORMAS_NOME = [['pentagrama', 'Pentagrama'], ['pentagrama-inv', 'Pentagrama invertido'], ['hexagrama', 'Hexagrama'], ['heptagrama', 'Heptagrama'], ['octograma', 'Octograma'], ['eneagrama', 'Eneagrama'], ['triangulo', 'Triângulo'], ['quadrados', 'Dois quadrados'], ['nenhuma', 'Só os anéis']];
const RUNAS = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
const pt = (r, ang) => [+(r * Math.cos(ang * Math.PI / 180)).toFixed(2), +(r * Math.sin(ang * Math.PI / 180)).toFixed(2)];
const mdc = (a, b) => b ? mdc(b, a % b) : a;
// estrela {n/k}: liga cada ponta à k-ésima seguinte; quando n e k têm divisor comum, sai em mais de um traço
function estrela(n, k, R0, a0) {
  const P = Array.from({ length: n }, (_, i) => pt(R0, a0 + 360 * i / n));
  const g = mdc(n, k), d = [];
  for (let j = 0; j < g; j++) { let i = j, s = ''; for (let c = 0; c <= n / g; c++) { s += (c ? 'L' : 'M') + P[i][0] + ' ' + P[i][1]; i = (i + k) % n; } d.push(s + 'Z'); }
  return { d, P };
}
// um glifo inventado: dois a quatro traços numa caixinha 8×12
function glifo(rng) {
  const q = () => [Math.round((rng() * 8 - 4) * 10) / 10, Math.round((rng() * 12 - 6) * 10) / 10];
  let d = '';
  const n = 2 + Math.floor(rng() * 3);
  for (let i = 0; i < n; i++) {
    const t = rng(), [x1, y1] = q(), [x2, y2] = q();
    if (t < .45) d += `M${x1} ${y1}L${x2} ${y2}`;
    else if (t < .78) { const [cx, cy] = q(); d += `M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}`; }
    else { const r = +(1 + rng() * 1.8).toFixed(1); d += `M${x1 + r} ${y1}a${r} ${r} 0 1 0 ${-2 * r} 0a${r} ${r} 0 1 0 ${2 * r} 0`; }
  }
  if (rng() < .5) d += 'M0 -6V6';
  return d;
}
function anelEscrita(cfg, id, r, rng, nome, fs) {
  const tipo = cfg.textoTipo; if (tipo === 'nenhum') return '';
  const circ = 2 * Math.PI * r;
  if (tipo === 'glifos') {
    const n = Math.max(10, Math.round(circ / (fs * 1.25)));
    let s = '';
    for (let i = 0; i < n; i++) { const a = 360 * i / n - 90, [x, y] = pt(r, a); s += `<path d="${glifo(rng)}" transform="translate(${x} ${y}) rotate(${(a + 90).toFixed(1)}) scale(${(fs / 10).toFixed(3)})"/>`; }
    return `<g class="sg-glifos" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${s}</g>`;
  }
  let txt = '';
  if (tipo === 'runas') { const n = Math.round(circ / (fs * .95)); for (let i = 0; i < n; i++) txt += RUNAS[Math.floor(rng() * RUNAS.length)] + (rng() < .16 ? ' ' : ''); }
  else { const base = String(tipo === 'custom' ? cfg.texto : (nome || cfg.titulo || '')).trim().toUpperCase() || 'SEM NOME', u = base + ' ✦ '; txt = u.repeat(Math.max(1, Math.round(circ / (u.length * fs * .62)))); }
  return `<path id="${id}" d="M0 ${-r}A${r} ${r} 0 1 1 0 ${r}A${r} ${r} 0 1 1 0 ${-r}" fill="none" stroke="none"/><text class="sg-txt${tipo === 'runas' ? ' runas' : ''}" font-size="${fs}" dominant-baseline="central"><textPath href="#${id}" textLength="${(circ - fs * .3).toFixed(1)}" lengthAdjust="spacing">${esc(txt)}</textPath></text>`;
}
function sigiloHTML(cfg, o = {}) {
  cfg = { ...CHEFE_PAD_SITE, ...(cfg || {}) };
  const uid = 'sg' + String(o.uid || rid()).replace(/[^a-zA-Z0-9]/g, '');
  const rng = mulberry(hashStr((o.semente || '') + '|' + cfg.forma + '|' + cfg.textoTipo + '|' + cfg.texto + '|' + (o.nome || '') + '|' + cfg.titulo));
  const an = clampN(cfg.aneis, 0, 3, 2), vel = clampN(cfg.vel, 0, 10, 3), brilho = clampN(cfg.brilho, 0, 10, 6);
  const forma = cfg.forma in FORMAS_SIG ? FORMAS_SIG[cfg.forma] : FORMAS_SIG.pentagrama;
  const cor = RX_COR.test(cfg.cor) ? cfg.cor : '#c8152f', cor2 = RX_COR.test(cfg.cor2) ? cfg.cor2 : '#8e6cff', img = urlImg(cfg.img);
  let l1 = '', l2 = '', l3 = '';
  if (an >= 1) l1 += '<circle r="95" pathLength="1"/><circle r="73" pathLength="1"/>' + anelEscrita(cfg, uid + 'a', 84, rng, o.nome, 10);
  if (an >= 2) {
    l1 += '<circle class="sg-pont" r="99" stroke-width=".7" stroke-dasharray="1.2 4.2"/>';
    const n = forma ? forma[0] : 8, a0 = forma ? forma[2] : -90;
    for (let i = 0; i < n; i++) { const [x, y] = pt(99, a0 + 360 * i / n); l1 += `<path class="sg-tr" pathLength="1" d="M${x} ${y}m-3 0l3 -3l3 3l-3 3z" stroke-width="1"/>`; }
  }
  if (img) l2 = `<image href="${img}" x="-72" y="-72" width="144" height="144" preserveAspectRatio="xMidYMid meet"/>`;
  else if (forma) { l2 = estrela(forma[0], forma[1], 73, forma[2]).d.map(d => `<path class="sg-tr" pathLength="1" d="${d}" stroke-width="2.2"/>`).join('') + '<circle r="24" pathLength="1" stroke-width="1.2"/>'; }
  if (an >= 3) l2 += '<circle r="44" pathLength="1" stroke-width="1"/><circle r="31" pathLength="1" stroke-width="1"/>' + anelEscrita(cfg, uid + 'b', 37.5, rng, o.nome, 6.5);
  if (cfg.pontos && forma && !img) l3 += estrela(forma[0], forma[1], 73, forma[2]).P.map(([x, y], i) => `<circle class="sg-pt" cx="${x}" cy="${y}" r="3.4" style="animation-delay:${(i * .23).toFixed(2)}s"/>`).join('');
  if (!img) l3 += '<circle r="8" pathLength="1" stroke-width="1.6"/><circle class="sg-nucleo" r="2.8"/>';
  const cls = ['sg', cfg.pulsar && 'pulsar', cfg.instavel && 'instavel', vel === 0 && 'parado', Number(cfg.sentido) === -1 && 'anti', o.entra && 'entra'].filter(Boolean).join(' ');
  const st = `--sg-cor:${cor};--sg-cor2:${cor2};--d1:${(240 / Math.max(1, vel)).toFixed(1)}s;--d2:${(150 / Math.max(1, vel)).toFixed(1)}s;--d3:${(100 / Math.max(1, vel)).toFixed(1)}s;--glow:${(brilho * 1.5).toFixed(1)}px`;
  const svg = (k, c) => `<svg class="sg-l sg-l${k}" viewBox="-100 -100 200 200" aria-hidden="true" focusable="false">${c}</svg>`;
  return `<div class="${cls}" style="${st}"><div class="sg-p"><div class="sg-i">${svg(1, l1)}${svg(2, l2)}${svg(3, l3)}</div></div></div>`;
}

/* ================= chefe em cena ================= */
const corDe = (c, pad) => RX_COR.test(c || '') ? c : pad;
function chefeAtual() {
  const ch = S.mesa && S.mesa.chefe; if (!ch) return null;
  const n = npcDe(ch.npcId); if (!n) return null;
  return { ch, n, cfg: cfgChefe(n) };
}
let chefeT = 0;
// entrada, fase 2 e derrota: cada uma acontece uma vez; quem entra no meio vê o resto pelo relógio do servidor
function checaChefe() {
  const ch = S.mesa && S.mesa.chefe, v = S.chefeVisto;
  if (!ch) { if (v.ts) { S.chefeVisto = {}; fechaChefeOv(); } renderChefeMini(); return; }
  const c = chefeAtual(), agora = agoraServ(), ve = !S.mestre;
  if (v.ts !== ch.ts) {
    v.ts = ch.ts; const el = agora - num(ch.ts);
    if (c && ve && el < 6600) abreEntrada(c, Math.max(0, el));
    else if (c && S.mestre && el < 3000) toast(c.n.nome + ' entrou em cena.');
  }
  if (v.fase !== ch.tsFase) { v.fase = ch.tsFase; const el = agora - num(ch.tsFase); if (ch.tsFase && ve && el < 3200) avisoChefe('fase2', ch, c, Math.max(0, el)); }
  if (v.derr !== ch.tsDerrota) {
    v.derr = ch.tsDerrota; const el = agora - num(ch.tsDerrota);
    if (ch.tsDerrota && ve && el < 4200) avisoChefe('derrota', ch, c, Math.max(0, el));
    if (ch.tsDerrota) { clearTimeout(chefeT); chefeT = setTimeout(() => { if (!S.mesa) return; if (S.modo === 'tela') renderTela(); else renderChefeMini(); }, Math.max(0, num(ch.tsDerrota) + 6200 - agora)); }
  }
  renderChefeMini();
}
function abreEntrada(c, el) {
  const ov = $('#chefe-ov'), { n, cfg } = c;
  ov.innerHTML = `<div class="co-escuro"></div><div class="co-raios"></div><div class="co-barras"><i></i><i></i></div><div class="co-sg">${sigiloHTML(cfg, { uid: 'e' + n.id, semente: n.id, nome: n.nome, entra: true })}</div><div class="co-arte">${urlImg(cfg.arte) ? `<img src="${cfg.arte}" alt="">` : npcRetrato(n)}</div><div class="co-txt">${cfg.titulo ? `<div class="co-titulo">${esc(cfg.titulo)}</div>` : ''}<div class="co-nome">${esc(n.nome)}</div></div>`;
  ov.className = 'chefe-ov' + (S.modo === 'tela' ? ' na-tela' : '');
  ov.style.setProperty('--atraso', -el + 'ms'); ov.style.setProperty('--co-cor', corDe(cfg.cor, '#c8152f'));
  ov.hidden = false;
  clearTimeout(S.chefeOvT); S.chefeOvT = setTimeout(fechaChefeOv, 6800 - el);
  if (el < 500 && cfg.somEntrada === 'rugido') som('rugido');
  clearTimeout(S.chefeTrT); if (el < 2700) S.chefeTrT = setTimeout(tremeTela, 2700 - el);
}
function fechaChefeOv() { clearTimeout(S.chefeOvT); clearTimeout(S.chefeTrT); const ov = $('#chefe-ov'); if (ov) { ov.hidden = true; ov.innerHTML = ''; } }
function avisoChefe(tipo, ch, c, el) {
  const av = $('#chefe-aviso'), cfg = c ? c.cfg : CHEFE_PAD_SITE, nome = c ? c.n.nome : '';
  const frase = ch.frase || (tipo === 'fase2' ? 'Ficou mais forte' : 'Derrotado');
  av.innerHTML = `<div class="ca-flash"></div><div class="ca-in"><div class="ca-kick">${tipo === 'fase2' ? 'Fase 2' : `<s>${esc(nome)}</s>`}</div><div class="ca-frase">${esc(frase)}</div></div>`;
  av.className = 'chefe-aviso ' + tipo;
  av.style.setProperty('--atraso', -el + 'ms'); av.style.setProperty('--cor', tipo === 'fase2' ? corDe(cfg.cor2, '#8e6cff') : corDe(cfg.cor, '#c8152f'));
  av.hidden = false;
  if (el < 500) { som(tipo === 'fase2' ? 'fase2' : 'derrota'); tremeTela(); }
  clearTimeout(S.avisoT); S.avisoT = setTimeout(() => { av.hidden = true; av.innerHTML = ''; }, (tipo === 'fase2' ? 3200 : 4200) - el);
}
function renderChefeTela() {
  const box = $('#tela-chefe'), meio = $('#tela-meio'), c = chefeAtual(), pal = S.mesa.palco || {}, agora = agoraServ();
  const ch = c && c.ch, some = !c || (ch.derrotado && agora - num(ch.tsDerrota) > 5200), lado = pal.chefePos === 'lado';
  $('#tela').classList.toggle('chefe-on', !some);
  meio.classList.toggle('com-chefe-lado', !some && lado && !posDe('chefe'));
  if (some) { if (box._k) { box._k = null; box.innerHTML = ''; } box.hidden = true; return; }
  box.hidden = false; box.className = 'tela-chefe ' + (lado ? 'lado' : 'centro');
  const { n, cfg } = c;
  const k = ch.ts + '|' + JSON.stringify([cfg.forma, cfg.aneis, cfg.textoTipo, cfg.texto, cfg.titulo, cfg.cor, cfg.cor2, cfg.vel, cfg.sentido, cfg.tam, cfg.brilho, cfg.pulsar, cfg.instavel, cfg.pontos, cfg.img, cfg.arte, n.img, n.nome]);
  if (box._k !== k) {
    const novo = !box._k || String(box._k).split('|')[0] !== String(ch.ts), el = agora - num(ch.ts);
    box._k = k; box._fr = undefined;
    box.innerHTML = `<div class="tch${novo && el < 6800 ? ' chegando' : ''}" style="--tam:${clampN(cfg.tam, 50, 160, 100)};--atraso:${-Math.max(0, el)}ms"><div class="tch-q"><div class="tch-sg">${sigiloHTML(cfg, { uid: 't' + n.id, semente: n.id, nome: n.nome })}</div><div class="tch-arte">${urlImg(cfg.arte) ? `<img src="${cfg.arte}" alt="">` : npcRetrato(n)}</div></div><div class="tch-info"><div class="tch-titulo"></div><div class="tch-nome"></div><div class="tch-vida"><i class="rastro"></i><i class="atual"></i></div></div></div>`;
  }
  requestAnimationFrame(ajustaChefe);
  const t = box.firstElementChild, f2 = ch.fase === 2, corA = corDe(cfg.cor, '#c8152f'), corB = corDe(cfg.cor2, '#8e6cff');
  t.classList.toggle('fase2', f2); t.classList.toggle('derrotado', !!ch.derrotado);
  t.style.setProperty('--chc', f2 ? corB : corA);
  const sg = $('.sg', t); if (sg) { sg.style.setProperty('--sg-cor', f2 ? corB : corA); sg.style.setProperty('--sg-cor2', f2 ? corA : corB); sg.classList.toggle('instavel', !!cfg.instavel || f2); }
  $('.tch-titulo', t).textContent = cfg.titulo || ''; $('.tch-nome', t).textContent = n.nome;
  if (!urlImg(cfg.arte)) setHTML($('.tch-arte', t), npcRetrato(n));
  const fr = ch.derrotado ? 0 : npcFrac(n), vida = $('.tch-vida', t);
  vida.hidden = fr == null;
  if (fr != null) {
    const w = Math.max(0, Math.min(100, fr * 100)) + '%'; $('.atual', vida).style.width = w; $('.rastro', vida).style.width = w;
    if (box._fr != null && fr < box._fr) { const ar = $('.tch-arte', t); ar.classList.remove('golpe'); void ar.offsetWidth; ar.classList.add('golpe'); }
    box._fr = fr;
  }
}
// o quadrado do sigilo ocupa o maior espaço que couber, com o nome e a vida embaixo
function ajustaChefe() {
  const box = $('#tela-chefe'), t = box && box.firstElementChild; if (!t || box.hidden) return;
  const q = $('.tch-q', t), info = $('.tch-info', t); if (!q) return;
  const lado = Math.max(80, Math.floor(Math.min(box.clientWidth, box.clientHeight - (info ? info.offsetHeight : 0))));
  q.style.width = q.style.height = lado + 'px';
  if (info) info.style.width = Math.min(box.clientWidth, Math.max(lado, 340)) + 'px';
}
// barrinha do chefe no topo do celular
function renderChefeMini() {
  const box = $('#chefe-mini'); if (!box || S.modo !== 'mesa') return;
  const c = chefeAtual(), ch = c && c.ch;
  if (!c || (ch.derrotado && agoraServ() - num(ch.tsDerrota) > 6000)) { if (box._k) { box._k = null; box.innerHTML = ''; } return; }
  const { n, cfg } = c, k = n.id + '|' + ch.ts + '|' + [cfg.forma, cfg.cor, cfg.cor2, cfg.img, cfg.pontos].join('|');
  if (box._k !== k) {
    box._k = k;
    box.innerHTML = `<div class="chefe-mini"><div class="cm-sg">${sigiloHTML({ ...cfg, aneis: Math.min(1, cfg.aneis), textoTipo: 'nenhum', brilho: Math.min(cfg.brilho, 4), pulsar: false, instavel: false }, { uid: 'm' + n.id, semente: n.id })}</div><div class="cm-info"><span class="lbl cm-tit"></span><b class="cm-nome"></b><div class="cm-vida"><i class="rastro"></i><i class="atual"></i></div></div><div class="cm-acoes"></div></div>`;
  }
  const el = box.firstElementChild, f2 = ch.fase === 2, corA = corDe(cfg.cor, '#c8152f'), corB = corDe(cfg.cor2, '#8e6cff');
  el.classList.toggle('fase2', f2); el.classList.toggle('derrotado', !!ch.derrotado);
  el.style.setProperty('--chc', f2 ? corB : corA);
  const sg = $('.sg', el); if (sg) sg.style.setProperty('--sg-cor', f2 ? corB : corA);
  $('.cm-tit', el).textContent = ch.derrotado ? 'Derrotado' : (cfg.titulo || 'Chefe') + (f2 ? ' · fase 2' : '');
  $('.cm-nome', el).textContent = n.nome;
  const fr = ch.derrotado ? 0 : npcFrac(n), vida = $('.cm-vida', el);
  vida.hidden = fr == null;
  if (fr != null) { const w = Math.max(0, Math.min(100, fr * 100)) + '%'; $('.atual', vida).style.width = w; $('.rastro', vida).style.width = w; }
  setHTML($('.cm-acoes', el), S.mestre && !ch.derrotado ? `<button type="button" class="mini" data-npcpv="-1" data-id="${esc(n.id)}" aria-label="Tirar vida de ${esc(n.nome)}">−</button><button type="button" class="mini" data-npcpv="1" data-id="${esc(n.id)}" aria-label="Dar vida a ${esc(n.nome)}">+</button>` : '');
}
async function chefeAcao(tipo) {
  const n = S.chefeSel && npcDe(S.chefeSel);
  try {
    if (tipo === 'entrar') {
      if (!n) return;
      const w = W['npc:' + n.id]; if (w && w.p) { clearTimeout(w.t); await flushDoc('npc:' + n.id); }
      await api('chefe.entrar', { id: n.id });
    } else await api('chefe.' + tipo);
  } catch (e) { falha(e); }
}

/* ================= aba Palco: tudo que aparece e toca na transmissão ================= */
const SUSP_OPC = [['auto', 'Automático'], ['rapido', 'Rápido'], ['normal', 'Normal'], ['tenso', 'Tenso'], ['dramatico', 'Dramático']];
const FILTROS_OPC = [['normal', 'Sem filtro'], ['frio', 'Frio'], ['quente', 'Quente'], ['sepia', 'Sépia'], ['pb', 'Preto e branco'], ['sangue', 'Sangue'], ['paranormal', 'Paranormal'], ['noturna', 'Visão noturna'], ['vhs', 'Fita VHS']];
const CAMADAS_OPC = [['titulo', 'Título'], ['pcs', 'Investigadores'], ['npcs', 'NPCs'], ['ini', 'Iniciativa'], ['mapa', 'Cena e mapa'], ['pista', 'Pistas'], ['dados', 'Dados'], ['clima', 'Clima'], ['turno', 'Aviso de turno']];
const TECLAS_FX = { 1: 'trovao', 2: 'glitch', 3: 'tremor', 4: 'apagao', 5: 'susto', 6: 'vulto', 7: 'olhos', 8: 'sussurro', 9: 'batidas', 0: 'explosao' };
const teclaDe = k => Object.keys(TECLAS_FX).find(t => TECLAS_FX[t] === k);
const TIPO_FAIXA = [['musica', 'Música'], ['ambiente', 'Ambiente'], ['efeito', 'Efeito']];
const ICON_TOCAR = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
const ICON_PARAR = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="1.5"/></svg>';
const prevOn = () => LS.get('mv.prev', innerWidth >= 900);
const palco = () => (S.mesa && S.mesa.palco) || {};
function palcoPatch(patch) { api('palco.patch', { patch }).catch(falha); }
const fmtDur = s => { s = Math.round(num(s)); if (!s) return ''; return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function syncSelect(sel, opts) {
  if (!sel) return;
  const atual = sel.value, h = opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
  if (sel._h !== h) { sel.innerHTML = h; sel._h = h; sel.value = opts.some(o => o[0] === atual) ? atual : ((opts[0] || [''])[0]); }
}
function buildPalco() {
  const box = $('#p-palco'); if (!box || !S.mestre) return;
  if (S.palcoKey !== S.code) {
    S.palcoKey = S.code;
    const base = location.origin + location.pathname, code = esc(S.code);
    box.innerHTML = `<div class="palco-grid"><div class="palco-col">
      <section class="card">
        <div class="head-row"><h3 class="sec">Prévia da transmissão</h3><div class="btn-row"><button type="button" class="btn sm veu" id="pv-editar">Mover elementos</button><label class="sw"><input type="checkbox" id="pv-on" ${prevOn() ? 'checked' : ''}><span>Mostrar</span></label></div></div>
        <div class="pv-fundo" id="pv-fundo" hidden></div>
        <div class="pv-barra" id="pv-barra" hidden><span>Arraste o que quiser. Puxe a bolinha do canto pra mudar o tamanho; as setas ajustam fino.</span><b class="pv-curto">Arraste pra mover</b><div class="btn-row"><button type="button" class="btn sm ghost" id="pv-auto-tudo">Voltar tudo pro automático</button><button type="button" class="btn sm primary" id="pv-pronto">Pronto</button></div></div>
        <div class="pv-box" id="pv-box" ${prevOn() ? '' : 'hidden'}></div>
        <p class="small dim">O que o OBS mostra agora, sem som. Em <b>Mover elementos</b>, dá pra arrastar cada coisa pra onde quiser.</p>
      </section>
      <section class="card">
        <h3 class="sec">Ao vivo</h3>
        <div class="btn-row"><button type="button" class="btn" id="pl-cortina" aria-pressed="false">Cortina</button><button type="button" class="btn" id="pl-limpa" aria-pressed="false">Tela limpa</button><button type="button" class="btn ghost" id="pl-semfoco">Tirar destaque</button><button type="button" class="btn ghost" id="pl-semletreiro">Tirar letreiro</button></div>
        <div class="grid2"><label class="fld"><span>Texto da cortina</span><input id="pl-ct-txt" maxlength="60" placeholder="Ex.: Já voltamos"></label><label class="fld"><span>Linha de baixo</span><input id="pl-ct-sub" maxlength="120" placeholder="Ex.: intervalo de 10 minutos"></label></div>
        <p class="small dim">A cortina cobre a transmissão de preto. A tela limpa esconde fichas, NPCs e iniciativa e deixa só a cena, o chefe e os efeitos.</p>
      </section>
      <section class="card" id="pc-chefe"></section>
      <section class="card">
        <div class="head-row"><h3 class="sec">Destaque</h3><button type="button" class="btn ghost sm" id="pl-semfoco2">Tirar</button></div>
        <div class="dt-chips" id="pl-foco"></div>
        <p class="small dim">Mostra alguém grande no meio da transmissão. NPC escondido aparece na hora.</p>
      </section>
      <section class="card">
        <h3 class="sec">Letreiro e cartela</h3>
        <div class="grid2">
          <label class="fld"><span>Letreiro</span><input id="lt-txt" maxlength="80" placeholder="Ex.: Mansão Valdren"></label>
          <label class="fld"><span>Linha de baixo</span><input id="lt-sub" maxlength="120" placeholder="Ex.: 23 de outubro, 3h da manhã"></label>
          <label class="fld"><span>Estilo</span><select id="lt-est"><option value="dossie">Dossiê</option><option value="maquina">Máquina de escrever</option><option value="glitch">Glitch</option><option value="sangue">Sangue</option></select></label>
          <label class="fld"><span>Segundos (0 = até tirar)</span><input id="lt-dur" type="number" inputmode="numeric" min="0" max="600" value="8"></label>
        </div>
        <div class="btn-row"><button type="button" class="btn veu" id="lt-mostrar">Mostrar letreiro</button><button type="button" class="btn ghost" id="lt-tirar">Tirar</button></div>
        <hr class="sep">
        <div class="grid2">
          <label class="fld"><span>Cartela em tela cheia</span><input id="cr-txt" maxlength="80" placeholder="Ex.: Capítulo 3"></label>
          <label class="fld"><span>Linha de baixo</span><input id="cr-sub" maxlength="120" placeholder="Ex.: O que dorme no porão"></label>
          <label class="fld"><span>Segundos</span><input id="cr-dur" type="number" inputmode="numeric" min="2" max="30" value="6"></label>
        </div>
        <button type="button" class="btn" id="cr-mostrar">Mostrar cartela pra todos</button>
        <p class="small dim">O letreiro aparece só na transmissão. A cartela aparece também no celular dos jogadores.</p>
      </section>
    </div><div class="palco-col">
      <section class="card">
        <div class="head-row"><h3 class="sec">Efeitos</h3><label class="fld fld-linha"><span>Pra quem</span><select id="ef-alvo"></select></label></div>
        <div class="fx-grid">${EFEITOS.map(([k, l]) => { const tc = teclaDe(k); return `<button type="button" class="btn ${FX_COR[k] || ''}" data-fx="${k}">${l}${tc != null ? `<kbd>${tc}</kbd>` : ''}</button>`; }).join('')}</div>
        <form id="ef-msg-f" class="row-form" autocomplete="off"><input id="ef-msg" maxlength="120" placeholder="Mensagem do além. Ex.: EU ESTOU AQUI" aria-label="Mensagem paranormal"><button class="btn veu" type="submit">Mandar</button></form>
        <p class="small dim">Com esta aba aberta, as teclas 1 a 9 e 0 disparam os efeitos marcados.</p>
      </section>
      <section class="card" id="tv-card">
        <div class="head-row"><h3 class="sec">Trilha viva <small>música que acompanha a cena</small></h3><button type="button" class="btn ghost sm" id="tv-parar">Parar</button></div>
        <div class="clima-grid" id="tv-climas">${TRILHA.ORDEM.map(k => `<button type="button" data-tvclima="${k}" aria-pressed="false"><b>${esc(TRILHA.CLIMAS[k].nome)}</b><span>${esc(TRILHA.CLIMAS[k].desc)}</span></button>`).join('')}</div>
        <label class="vol tensao"><span class="lbl">Tensão</span><input type="range" id="tv-tensao" min="0" max="100" step="1" value="30" aria-label="Tensão da música"><output id="tv-tensao-o">30</output></label>
        <div class="dt-chips" role="group" aria-label="Tensão rápida">${[[10, 'Calma'], [40, 'Alerta'], [70, 'Perigo'], [100, 'Clímax']].map(([v, l]) => `<button type="button" data-tvt="${v}" aria-pressed="false">${l}<b>${v}</b></button>`).join('')}</div>
        <div id="tv-agora" class="tv-agora small dim"></div>
        <p class="small dim">Gerada na hora com instrumentos gravados de verdade. Toca igual e no mesmo compasso em todos os aparelhos e na transmissão. Suba a tensão e os instrumentos vão entrando: violoncelo, tímpanos, coral…</p>
      </section>
      <section class="card" id="ao-card">
        <h3 class="sec">Tocar ao vivo <small>teclado MIDI ou o do PC</small></h3>
        <div class="grid2">
          <label class="fld"><span>Instrumento</span><select id="ao-inst">${Object.keys(TRILHA.INST).map(k => `<option value="${k}">${esc(TRILHA.nomeInst(k))}</option>`).join('')}</select></label>
          <label class="vol"><span class="lbl">Volume</span><input type="range" id="ao-vol" min="0" max="100" step="1" aria-label="Volume do instrumento"><output id="ao-vol-o"></output></label>
        </div>
        <label class="sw"><input type="checkbox" id="ao-pc"><span>Tocar com o teclado do PC</span></label>
        <label class="sw"><input type="checkbox" id="ao-escala"><span>Corrigir as notas pra escala da trilha viva</span></label>
        <div class="piano" id="ao-piano" aria-label="Teclado"></div>
        <p class="small dim" id="ao-dica"></p>
        <p class="small dim" id="ao-midi"></p>
      </section>
      <section class="card">
        <div class="head-row"><h3 class="sec">Trilha sonora</h3><button type="button" class="btn sm" id="tr-enviar">Enviar áudio</button></div>
        <div id="tr-up" class="stack" style="gap:6px"></div>
        <div id="tr-agora"></div>
        <div id="tr-lista" class="tr-lista"></div>
        <div class="vols">${[['musica', 'Música'], ['amb', 'Ambiente'], ['efeitos', 'Efeitos']].map(([k, l]) => `<label class="vol"><span class="lbl">${l}</span><input type="range" min="0" max="100" step="1" data-volc="${k}" aria-label="Volume: ${l}"><output data-volo="${k}"></output></label>`).join('')}</div>
        <p class="small dim">MP3, OGG, WAV, M4A ou FLAC, até 40 MB cada. Arquivos <b>MIDI (.mid)</b> tocam com os instrumentos da trilha viva. Toca no mesmo ponto em todos os aparelhos com som ligado e na transmissão. Se o OBS estiver neste computador, desligue o alto-falante desta página pra não ouvir em dobro.</p>
      </section>
      <section class="card">
        <h3 class="sec">Clima e ambiente <small>fica ligado até você desligar; dá pra misturar até 6</small></h3>
        <div class="amb-grid" id="amb-grid">${AMBIENTES.map(([k, l]) => `<button type="button" data-amb="${k}" aria-pressed="false">${l}</button>`).join('')}</div>
        <div class="head-row"><div class="passo"><span class="lbl">Intensidade</span><div class="seg" role="group" aria-label="Intensidade do ambiente">${[[1, 'Fraca'], [2, 'Média'], [3, 'Forte']].map(([n, l]) => `<button type="button" data-ambint="${n}" aria-pressed="false">${l}</button>`).join('')}</div></div><button type="button" class="btn ghost sm" id="amb-off">Desligar tudo</button></div>
      </section>
      <section class="card">
        <h3 class="sec">Dados e suspense</h3>
        <div><span class="lbl">Suspense das rolagens</span><div class="dt-chips" role="group" aria-label="Suspense das rolagens">${SUSP_OPC.map(([v, l]) => `<button type="button" data-susp="${v}" aria-pressed="false">${l}</button>`).join('')}</div></div>
        <p class="small dim">No automático, teste fácil rola rápido e teste apertado ganha suspense. Com chefe em cena ou alguém sem vida, fica dramático. Ele decide pela chance de passar, nunca pelo resultado.</p>
        <label class="sw"><input type="checkbox" id="su-segurar"><span>Segurar todo resultado até eu revelar</span></label>
        <div id="su-pend"></div>
      </section>
      <section class="card">
        <h3 class="sec">Visual da transmissão</h3>
        <div><span class="lbl">Filtro de cor</span><div class="dt-chips" id="vs-filtro">${FILTROS_OPC.map(([v, l]) => `<button type="button" data-filtro="${v}" aria-pressed="false">${l}</button>`).join('')}</div></div>
        <div class="grid2">
          <label class="fld"><span>Investigadores</span><select id="vs-pcspos"><option value="baixo">Embaixo</option><option value="cima">Em cima</option><option value="esquerda">Na esquerda</option><option value="direita">Na direita</option></select></label>
          <label class="fld"><span>Tamanho</span><select id="vs-pcstam"><option value="p">Pequeno</option><option value="m">Médio</option><option value="g">Grande</option></select></label>
          <label class="fld"><span>Estilo</span><select id="vs-pcsest"><option value="cards">Cards</option><option value="retratos">Só retratos</option><option value="barras">Barras</option></select></label>
          <label class="fld"><span>Chefe</span><select id="vs-chefepos"><option value="centro">No centro</option><option value="lado">Do lado</option></select></label>
        </div>
        <div><span class="lbl">O que aparece</span><div class="dt-chips" id="vs-camadas">${CAMADAS_OPC.map(([v, l]) => `<button type="button" data-camada="${v}" aria-pressed="true">${l}</button>`).join('')}</div></div>
        <div><span class="lbl">Quem aparece</span><div class="dt-chips" id="vs-quem"></div></div>
      </section>
      <section class="card">
        <h3 class="sec">Momentos <small>clima, filtro, música e cena num toque</small></h3>
        <div id="mo-lista" class="mo-lista"></div>
        <form id="mo-f" class="row-form" autocomplete="off"><input id="mo-nome" maxlength="40" placeholder="Ex.: Porão, perseguição, calmaria" aria-label="Nome do momento"><button class="btn" type="submit">Salvar agora</button></form>
        <label class="sw"><input type="checkbox" id="mo-cena" checked><span>Guardar a cena junto</span></label>
      </section>
      <section class="card">
        <h3 class="sec">Links pro OBS</h3>
        <p class="small dim">No OBS, crie uma <b>Fonte de navegador</b> com o link transparente, em 1920 × 1080, e marque "Controlar áudio pelo OBS". Ou abra o link normal numa janela e capture.</p>
        <div class="copia"><code>${esc(base)}?fundo=transparente&amp;som=1#tela-${code}</code><button type="button" class="btn sm" data-copiar="${esc(base)}?fundo=transparente&som=1#tela-${code}">Copiar</button></div>
        <div class="copia"><code>${esc(base)}#tela-${code}</code><button type="button" class="btn sm" data-copiar="${esc(base)}#tela-${code}">Copiar</button></div>
        <button type="button" class="btn veu wide" id="abrir-tela">Abrir tela aqui</button>
      </section>
    </div></div>`;
  }
  renderPalco();
}
function renderPalco() {
  if (!S.mestre || !$('#pl-cortina') || !S.mesa) return;
  const pal = palco(), cam = pal.camadas || {}, m = S.mesa;
  const ct = !!(pal.cortina && pal.cortina.ativa);
  $('#pl-cortina').setAttribute('aria-pressed', String(ct)); $('#pl-cortina').classList.toggle('primary', ct); $('#pl-cortina').textContent = ct ? 'Abrir cortina' : 'Cortina';
  $('#pl-limpa').setAttribute('aria-pressed', String(!!pal.limpa)); $('#pl-limpa').classList.toggle('veu', !!pal.limpa);
  syncSelect($('#ef-alvo'), [['todos', 'Todo mundo'], ['tela', 'Só a transmissão'], ['celulares', 'Só os celulares'], ...fichasArr().map(f => [f.donoId, 'Só ' + (f.nome || 'Sem nome')])]);
  const foco = pal.foco && pal.foco.ent;
  const ents = [...fichasArr().map(f => ['f:' + f.donoId, f.nome || 'Sem nome', '']), ...npcsArr().map(n => ['n:' + n.id, n.nome, n.visivel ? '' : ' · escondido'])];
  setHTML($('#pl-foco'), ents.length ? ents.map(([e, n, x]) => `<button type="button" data-foco="${esc(e)}" aria-pressed="${foco === e}">${esc(n)}${x ? `<span class="dim">${x}</span>` : ''}</button>`).join('') : '<span class="small dim">Ninguém na mesa ainda.</span>');
  renderTrilha(); renderUploads(); renderTrilhaViva(); renderAoVivo(); ligaMidi();
  $$('[data-susp]').forEach(b => b.setAttribute('aria-pressed', String(((pal.suspense || {}).padrao || 'auto') === b.dataset.susp)));
  const sg = $('#su-segurar'); if (sg) sg.checked = !!(pal.suspense || {}).segurar;
  renderPendentes();
  $$('[data-filtro]').forEach(b => b.setAttribute('aria-pressed', String((pal.filtro || 'normal') === b.dataset.filtro)));
  for (const [id, k, pad] of [['vs-pcspos', 'pcsPos', 'baixo'], ['vs-pcstam', 'pcsTam', 'm'], ['vs-pcsest', 'pcsEstilo', 'cards'], ['vs-chefepos', 'chefePos', 'centro']]) { const el = $('#' + id); if (el && document.activeElement !== el) el.value = pal[k] || pad; }
  $$('[data-camada]').forEach(b => b.setAttribute('aria-pressed', String(cam[b.dataset.camada] !== false)));
  const oc = new Set(pal.ocultos || []);
  const vis = [...fichasArr().map(f => ['f:' + f.donoId, f.nome || 'Sem nome']), ...npcsArr().filter(n => n.visivel).map(n => ['n:' + n.id, n.nome])];
  setHTML($('#vs-quem'), vis.length ? vis.map(([e, n]) => `<button type="button" data-quem="${esc(e)}" aria-pressed="${!oc.has(e)}">${esc(n)}</button>`).join('') : '<span class="small dim">Ninguém aparecendo ainda.</span>');
  const mos = m.momentos || [];
  setHTML($('#mo-lista'), mos.length ? mos.map(mo => `<div class="mo-it"><button type="button" class="btn sm veu" data-momento="${esc(mo.id)}">${esc(mo.nome)}</button><span class="small dim">${esc(resumoMomento(mo))}</span><button type="button" class="mini mini-txt" data-model="${esc(mo.id)}" aria-label="Apagar ${esc(mo.nome)}">${S.apagarMomento === mo.id ? 'Apagar?' : '✕'}</button></div>`).join('') : '<p class="small dim">Nenhum momento salvo. Monte o clima, a música e a cena, e salve com um nome.</p>');
  renderChefeEditor(); renderPreview();
}
function resumoMomento(mo) {
  const p = [];
  if (mo.ambiente && mo.ambiente.lista && mo.ambiente.lista.length) p.push(mo.ambiente.lista.map(k => (AMBIENTES.find(a => a[0] === k) || [k, k])[1]).join(' + '));
  if (mo.filtro && mo.filtro !== 'normal') p.push((FILTROS_OPC.find(f => f[0] === mo.filtro) || [0, mo.filtro])[1]);
  const f = mo.trilha && (S.mesa.faixas || []).find(x => x.id === mo.trilha.faixa); if (f) p.push('♪ ' + f.nome);
  if (mo.proc && TRILHA.CLIMAS[mo.proc.clima]) p.push('♪ ' + TRILHA.CLIMAS[mo.proc.clima].nome + ' ' + mo.proc.tensao);
  if ((mo.ambSons || []).length) p.push((mo.ambSons || []).map(id => ((S.mesa.faixas || []).find(x => x.id === id) || {}).nome).filter(Boolean).join(', '));
  if (mo.comCena) { const c = S.cenas.find(x => x.id === mo.cenaAtiva); p.push(c ? c.nome : 'sem cena'); }
  return p.filter(Boolean).join(' · ') || 'tudo desligado';
}
function renderPreview() {
  const box = $('#pv-box'); if (!box) return;
  box.hidden = !prevOn();
  const on = prevOn() && S.tab === 'palco' && S.modo === 'mesa' && S.mestre;
  if (!on) S.editPv = false;
  const ed = !!S.editPv;
  box.classList.toggle('grande', ed); $('#pv-fundo').hidden = !ed; $('#pv-barra').hidden = !ed;
  document.body.classList.toggle('editando-pv', ed);
  if (!on) { if (box._on) { box.innerHTML = ''; box._on = false; } return; }
  if (!box._on || box._code !== S.code) {
    box._on = true; box._code = S.code;
    box.innerHTML = `<iframe src="/?preview=1#tela-${esc(S.code)}" title="Prévia da transmissão" tabindex="-1"></iframe>`;
    const f = $('iframe', box); f.addEventListener('load', () => mandaEdicao(f, S.editPv));
  }
  const f = $('iframe', box); if (f && f._ed !== ed) { f._ed = ed; mandaEdicao(f, ed); f.tabIndex = ed ? 0 : -1; if (ed) setTimeout(() => { try { f.focus(); } catch {} }, 50); }
  if (window.ResizeObserver && !box._ro) { box._ro = new ResizeObserver(escalaPreview); box._ro.observe(box); }
  escalaPreview();
}
function escalaPreview() { const box = $('#pv-box'), f = box && $('iframe', box); if (f && box.clientWidth) f.style.transform = `scale(${box.clientWidth / 1920})`; }
function renderPendentes() {
  const box = $('#su-pend'); if (!box) return;
  const l = S.log.filter(e => e.segurada);
  setHTML(box, l.length ? `<div class="head-row"><span class="lbl">Esperando você revelar</span><div class="btn-row"><button type="button" class="btn veu sm" data-revtodas="1">Revelar${l.length > 1 ? ' todos' : ''}</button><button type="button" class="btn primary sm" data-revtodas="1" data-revs="dramatico">Com drama</button></div></div><ul class="pa-resp">${l.map(r => `<li><b>${esc(r.quem)} · ${esc(r.rotulo)}</b><span class="pa-tot">${r.total}</span>${resultadoChip(r)}<button type="button" class="mini mini-txt" data-rev="${esc(r.id)}">Revelar</button></li>`).join('')}</ul>` : '');
}

/* trilha sonora do mestre */
function renderTrilha() {
  const lista = $('#tr-lista'); if (!lista) return;
  const m = S.mesa, fx = m.faixas || [], tri = m.trilha, amb = new Set((m.ambSons || []).map(a => a.id));
  const ftri = tri && fx.find(f => f.id === tri.faixa);
  setHTML($('#tr-agora'), ftri || amb.size ? `<div class="tr-agora">${ftri ? `<div class="head-row"><span><span class="lbl">Tocando</span> <b>${esc(ftri.nome)}</b>${tri.loop !== false ? ' <span class="chip dim">repete</span>' : ''}</span><button type="button" class="btn ghost sm" id="tr-parar">Parar música</button></div>` : ''}${amb.size ? `<div class="head-row"><span><span class="lbl">Ambiente</span> ${fx.filter(f => amb.has(f.id)).map(f => esc(f.nome)).join(', ')}</span><button type="button" class="btn ghost sm" id="tr-amb-parar">Parar ambiente</button></div>` : ''}</div>` : '');
  const grupos = TIPO_FAIXA.map(([t, l]) => [t, l, fx.filter(f => f.tipo === t)]).filter(g => g[2].length);
  setHTML(lista, fx.length ? grupos.map(([t, l, itens]) => `<div class="tr-grupo"><span class="lbl">${l}</span>${itens.map(f => {
    const on = (t === 'musica' && ftri && ftri.id === f.id) || (t === 'ambiente' && amb.has(f.id));
    return `<div class="tr-it ${on ? 'on' : ''}"><button type="button" class="tr-play" data-trplay="${esc(f.id)}" aria-label="${on ? 'Parar' : 'Tocar'} ${esc(f.nome)}">${on ? ICON_PARAR : ICON_TOCAR}</button>
      <div class="tr-info"><input data-trnome="${esc(f.id)}" value="${esc(f.nome)}" maxlength="60" aria-label="Nome da faixa"><span class="small dim">${fmtDur(f.dur)}${ehMidi(f) ? ' · MIDI' : ''}</span></div>
      <select data-trtipo="${esc(f.id)}" aria-label="Tipo da faixa">${TIPO_FAIXA.map(([v, l2]) => `<option value="${v}" ${f.tipo === v ? 'selected' : ''}>${l2}</option>`).join('')}</select>
      ${t !== 'efeito' ? `<button type="button" class="mini tr-loop" data-trloop="${esc(f.id)}" aria-pressed="${!!f.loop}" aria-label="Repetir ${esc(f.nome)}" title="Repetir">↻</button>` : '<span></span>'}
      <input type="range" min="0" max="100" value="${num(f.vol, 100)}" data-trvol="${esc(f.id)}" aria-label="Volume de ${esc(f.nome)}">
      <button type="button" class="mini mini-txt tr-del" data-trdel="${esc(f.id)}" aria-label="Apagar ${esc(f.nome)}">${S.apagarFaixa === f.id ? 'Apagar?' : '✕'}</button></div>`;
  }).join('')}</div>`).join('') : '<p class="small dim">Nenhum áudio ainda. Envie a música do combate, ambientação (chuva, floresta, cidade) e efeitos curtos.</p>');
  for (const [k, c] of [['musica', 'mus'], ['amb', 'amb'], ['efeitos', 'fx']]) { const r = $(`[data-volc="${k}"]`), o = $(`[data-volo="${k}"]`), v = Math.round(volCanal(c) * 100); if (r && document.activeElement !== r) r.value = v; if (o && document.activeElement !== r) o.textContent = v; }
}
function renderUploads() {
  const box = $('#tr-up'); if (!box) return;
  setHTML(box, S.uploads.map(u => `<div class="up-it ${u.erro ? 'erro' : ''}"><span class="up-nome">${esc(u.nome)}</span>${u.erro ? `<span class="small">${esc(u.erro)}</span><button type="button" class="mini" data-updel="${esc(u.id)}" aria-label="Fechar aviso">✕</button>` : `<div class="bar"><i style="width:${u.pct}%;background:var(--veil);color:var(--veil)"></i></div><span class="small dim">${u.fase === 'fila' ? 'na fila' : u.pct < 100 ? u.pct + '%' : 'salvando…'}</span>`}</div>`).join(''));
}
function enviarAudios(files) {
  for (const f of files) {
    if (f.size > 40 * 1048576) S.uploads.push({ id: rid(), nome: f.name, pct: 0, erro: 'Maior que 40 MB.' });
    else S.uploads.push({ id: rid(), nome: f.name, pct: 0, fase: 'fila', file: f });
  }
  renderUploads(); proxUpload();
}
// um envio de cada vez, pra não pesar no servidor
async function proxUpload() {
  if (S.upBusy) return;
  const u = S.uploads.find(x => x.fase === 'fila'); if (!u) return;
  S.upBusy = true; u.fase = 'envio'; renderUploads();
  const code = S.code, f = u.file;
  try {
    const dur = await duracaoArquivo(f);
    const url = await new Promise((ok, falhou) => {
      const x = new XMLHttpRequest();
      x.open('POST', '/api/upload?mesa=' + encodeURIComponent(code));
      x.setRequestHeader('x-id', ME.id); x.setRequestHeader('x-chave', ME.chave); x.setRequestHeader('x-mestre', chaveMestre(code) || '');
      x.upload.onprogress = e => { if (e.lengthComputable) { u.pct = Math.min(99, Math.round(e.loaded / e.total * 100)); renderUploads(); } };
      x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch {} if (x.status === 200 && j.url) ok(j.url); else falhou(new Error(j.erro || 'Não deu certo.')); };
      x.onerror = () => falhou(new Error('Sem conexão com o servidor.'));
      x.send(f);
    });
    u.pct = 100; renderUploads();
    const tipo = adivinhaTipo(f.name, dur);
    await api('faixa.salvar', { faixa: { url, nome: nomeFaixa(f.name), tipo, dur, loop: tipo !== 'efeito', vol: 100 } }, code);
    S.uploads = S.uploads.filter(x => x !== u);
  } catch (e) { u.erro = e.message; u.fase = 'erro'; }
  u.file = null; S.upBusy = false; renderUploads(); proxUpload();
}
function duracaoArquivo(file) {
  if (/\.midi?$/i.test(file.name)) return file.arrayBuffer().then(b => Math.round(LER_MIDI.ler(b).dur * 10) / 10).catch(() => 0);
  return new Promise(ok => {
    const a = new Audio(), u = URL.createObjectURL(file); let feito = false;
    const fim = v => { if (feito) return; feito = true; URL.revokeObjectURL(u); ok(v); };
    a.preload = 'metadata'; a.onloadedmetadata = () => fim(Number.isFinite(a.duration) ? Math.round(a.duration * 10) / 10 : 0); a.onerror = () => fim(0);
    setTimeout(() => fim(0), 8000); a.src = u;
  });
}
const nomeFaixa = n => String(n).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Faixa';
function adivinhaTipo(nome, dur) {
  if (/\.midi?$/i.test(nome)) return 'musica';
  if (dur > 0 && dur < 15) return 'efeito';
  if (/chuva|vento|ambien|floresta|cidade|noite|oceano|rain|wind|forest|ambience|fogo|fire|storm|tempest/i.test(nome)) return 'ambiente';
  return 'musica';
}
function tocarFaixaMestre(id) {
  const m = S.mesa, f = (m.faixas || []).find(x => x.id === id); if (!f) return;
  if (f.tipo === 'musica') api('som.trilha', { faixa: m.trilha && m.trilha.faixa === id ? null : id }).catch(falha);
  else if (f.tipo === 'ambiente') {
    const l = (m.ambSons || []).map(a => a.id), i = l.indexOf(id);
    if (i >= 0) l.splice(i, 1); else { if (l.length >= 4) return toast('No máximo 4 ambientes ao mesmo tempo.'); l.push(id); }
    api('som.amb', { lista: l }).catch(falha);
  } else api('som.tocar', { faixa: id, alvo: ($('#ef-alvo') || {}).value || 'todos' }).catch(falha);
  if (!S.som) toastUmaVez('som-mestre', 'Seu alto-falante está desligado: a transmissão e os jogadores ouvem, você não.');
}
function apagarFaixa(id) {
  if (S.apagarFaixa !== id) { S.apagarFaixa = id; S.mesa && renderTrilha(); setTimeout(() => { if (S.apagarFaixa === id) { S.apagarFaixa = null; if (S.mesa) renderTrilha(); } }, 4000); return; }
  S.apagarFaixa = null; api('faixa.remover', { id }).catch(falha);
}
function apagarMomento(id) {
  if (S.apagarMomento !== id) { S.apagarMomento = id; renderPalco(); setTimeout(() => { if (S.apagarMomento === id) { S.apagarMomento = null; if (S.mesa) renderPalco(); } }, 4000); return; }
  S.apagarMomento = null; api('momento.remover', { id }).catch(falha);
}

/* editor do chefe */
function chefeSelecionado() {
  const l = npcsArr(); if (!l.length) return null;
  if (S.chefeSel && l.some(n => n.id === S.chefeSel)) return npcDe(S.chefeSel);
  const ch = S.mesa.chefe, c = (ch && l.find(n => n.id === ch.npcId)) || l.find(n => n.chefe) || l.find(n => n.tipo === 'inimigo') || l[0];
  S.chefeSel = c.id; return c;
}
function renderChefeEditor() {
  const box = $('#pc-chefe'); if (!box) return;
  const n = chefeSelecionado();
  if (!n) { box._k = null; setHTML(box, '<h3 class="sec">Chefe</h3><p class="small dim">Crie um inimigo na aba Mestre. Aqui ele vira chefe: sigilo girando atrás dele, música própria, entrada de cinema, fase 2 e derrota.</p>'); return; }
  const k = S.code + '|' + n.id;
  if (box._k !== k) {
    box._k = k; box._h = null;
    box.innerHTML = `<div class="head-row"><h3 class="sec">Chefe</h3><select id="ch-npc" aria-label="Qual inimigo é o chefe" class="sel-curto"></select></div>
      <div class="ch-topo"><div class="ch-prev" id="ch-prev"></div><div class="stack" style="gap:10px;min-width:0">
        <div id="ch-estado"></div>
        <div class="btn-row"><button type="button" class="btn primary" id="ch-entrar">Entrada do chefe</button><button type="button" class="btn veu" id="ch-fase">Fase 2</button><button type="button" class="btn" id="ch-derrotar">Derrotar</button><button type="button" class="btn ghost" id="ch-encerrar">Encerrar</button></div>
        <div id="ch-vida"></div>
      </div></div>
      <details class="ch-det" id="ch-det" ${S.chefeAberto ? 'open' : ''}><summary>Personalizar sigilo, arte e som</summary><div class="stack" style="gap:12px;margin-top:12px">
        <div class="grid2">
          <label class="fld"><span>Título</span><input data-ch="titulo" maxlength="60" placeholder="Ex.: O Anfitrião"></label>
          <label class="fld"><span>Forma</span><select data-ch="forma">${FORMAS_NOME.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
          <label class="fld"><span>Anéis</span><select data-ch="aneis" data-num="1">${[0, 1, 2, 3].map(v => `<option value="${v}">${v === 0 ? 'Nenhum' : v}</option>`).join('')}</select></label>
          <label class="fld"><span>Escrita no anel</span><select data-ch="textoTipo"><option value="glifos">Glifos inventados</option><option value="runas">Runas</option><option value="nome">Nome do chefe</option><option value="custom">Um texto meu</option><option value="nenhum">Nada</option></select></label>
          <label class="fld" id="ch-texto-f"><span>Texto do anel</span><input data-ch="texto" maxlength="80" placeholder="Ex.: o que foi trancado volta"></label>
          <label class="fld"><span>Sentido</span><select data-ch="sentido" data-num="1"><option value="1">Horário</option><option value="-1">Anti-horário</option></select></label>
          <label class="fld cor-fld"><span>Cor</span><input type="color" data-ch="cor"></label>
          <label class="fld cor-fld"><span>Cor da fase 2</span><input type="color" data-ch="cor2"></label>
        </div>
        <div class="grid2">
          <label class="fld"><span>Velocidade</span><input type="range" min="0" max="10" data-ch="vel" data-num="1"></label>
          <label class="fld"><span>Tamanho</span><input type="range" min="50" max="160" data-ch="tam" data-num="1"></label>
          <label class="fld"><span>Brilho</span><input type="range" min="0" max="10" data-ch="brilho" data-num="1"></label>
        </div>
        <div class="btn-row"><label class="sw"><input type="checkbox" data-ch="pulsar"><span>Pulsar</span></label><label class="sw"><input type="checkbox" data-ch="instavel"><span>Instável</span></label><label class="sw"><input type="checkbox" data-ch="pontos"><span>Pontos de energia</span></label></div>
        <div class="ch-imgs">
          <div class="stack" style="gap:6px"><span class="lbl">Arte do chefe</span><p class="small dim">PNG sem fundo fica na frente do sigilo. Sem arte, usa a imagem do NPC.</p><div class="btn-row"><button type="button" class="btn sm" id="ch-arte">Escolher</button><button type="button" class="btn sm ghost" id="ch-arte-tirar">Tirar</button></div></div>
          <div class="stack" style="gap:6px"><span class="lbl">Sigilo próprio</span><p class="small dim">Uma imagem sua gira no lugar da estrela.</p><div class="btn-row"><button type="button" class="btn sm" id="ch-img">Escolher</button><button type="button" class="btn sm ghost" id="ch-img-tirar">Tirar</button></div></div>
        </div>
        <div class="grid2">
          <label class="fld"><span>Música do chefe</span><select data-ch="musica" id="ch-musica"></select></label>
          <label class="fld"><span>Som da entrada</span><select data-ch="somEntrada" id="ch-somentrada"></select></label>
          <label class="fld"><span>Fase 2 com quanto de vida (%)</span><input type="number" inputmode="numeric" min="0" max="95" data-ch="fase2Pct" data-num="1"></label>
          <label class="fld"><span>Frase da fase 2</span><input data-ch="fase2Frase" maxlength="80" placeholder="Ex.: Agora ele está com raiva"></label>
          <label class="fld"><span>Frase da derrota</span><input data-ch="derrotaFrase" maxlength="60" placeholder="Ex.: O ritual foi quebrado"></label>
        </div>
        <label class="sw"><input type="checkbox" data-ch="autoDerrota"><span>Derrota sozinho quando a vida chega a 0</span></label>
        <p class="small dim">Com 0%, a fase 2 só acontece pelo botão. A música do chefe começa junto com a entrada e para na derrota; ao encerrar, volta a música de antes.</p>
      </div></details>`;
  }
  syncSelect($('#ch-npc'), npcsArr().map(x => [x.id, x.nome + (x.tipo !== 'inimigo' ? ' (' + (TIPO_NPC[x.tipo] || '') + ')' : '')]));
  $('#ch-npc').value = n.id;
  const cfg = cfgChefe(n), fx = S.mesa.faixas || [];
  syncSelect($('#ch-musica'), [['', 'Nenhuma'], ...fx.filter(f => f.tipo === 'musica').map(f => [f.id, f.nome])]);
  syncSelect($('#ch-somentrada'), [['rugido', 'Rugido'], ['nenhum', 'Nenhum'], ...fx.filter(f => f.tipo === 'efeito').map(f => [f.id, f.nome])]);
  $$('[data-ch]', box).forEach(inp => {
    if (inp === document.activeElement && inp.type !== 'checkbox' && inp.tagName !== 'SELECT') return;
    const v = cfg[inp.dataset.ch];
    if (inp.type === 'checkbox') inp.checked = !!v;
    else { const s = v == null ? '' : String(v); if (inp.value !== s) inp.value = s; }
  });
  $('#ch-texto-f').hidden = cfg.textoTipo !== 'custom';
  const ch = S.mesa.chefe, aqui = !!ch && ch.npcId === n.id, outro = ch && !aqui && npcDe(ch.npcId);
  setHTML($('#ch-estado'), aqui ? (ch.derrotado ? '<span class="chip ok">Derrotado</span> <span class="small dim">Toque em Encerrar pra tirar da tela e voltar a música de antes.</span>' : `<span class="chip">Em cena · fase ${ch.fase}</span>`) : outro ? `<span class="chip dim">Em cena agora: ${esc(outro.nome)}</span>` : '<span class="small dim">Fora de cena. A entrada dura uns 7 segundos.</span>');
  $('#ch-fase').disabled = !aqui || ch.derrotado || ch.fase === 2;
  $('#ch-derrotar').disabled = !aqui || ch.derrotado;
  $('#ch-encerrar').disabled = !ch;
  $('#ch-entrar').textContent = aqui && !ch.derrotado ? 'Entrar de novo' : 'Entrada do chefe';
  setHTML($('#ch-vida'), npcVidaHTML(n, true));
  renderChefePrev();
}
function renderChefePrev() {
  const box = $('#ch-prev'), n = S.chefeSel && npcDe(S.chefeSel); if (!box || !n) return;
  const cfg = cfgChefe(n), k = JSON.stringify([cfg, n.img, n.nome]);
  if (box._k === k) return; box._k = k;
  box.innerHTML = `<div class="ch-prev-in" style="--tam:${clampN(cfg.tam, 50, 160, 100)}">${sigiloHTML(cfg, { uid: 'p' + n.id, semente: n.id, nome: n.nome })}<div class="ch-prev-arte">${urlImg(cfg.arte) ? `<img src="${cfg.arte}" alt="">` : npcRetrato(n)}</div></div>`;
}
function editChefe(inp) {
  const n = S.chefeSel && npcDe(S.chefeSel); if (!n) return;
  const k = inp.dataset.ch; let v;
  if (inp.type === 'checkbox') v = inp.checked;
  else if (inp.dataset.num || inp.type === 'range' || inp.type === 'number') { if (inp.value === '') return; v = Number(inp.value); if (!Number.isFinite(v)) return; }
  else v = inp.value;
  if (k === 'musica' && v === '') v = null;
  patchDoc('npc:' + n.id, { chefe: { [k]: v } }, inp.type === 'text' ? 700 : 250);
  if (k === 'textoTipo') $('#ch-texto-f').hidden = v !== 'custom';
  renderChefePrev();
}

/* ================= instalar como app ================= */
let promptInstalar = null;
const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function renderInstalar() {
  const c = $('#card-instalar'); if (!c) return;
  if (instalado() || window.MesaVivaApp || /Electron/.test(navigator.userAgent)) { c.hidden = true; return; }
  c.hidden = false;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const semHttps = location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1';
  let h;
  if (promptInstalar) h = '<button type="button" class="btn primary wide" id="btn-instalar">Instalar app</button>';
  else if (ios) h = '<p class="small">No iPhone, abra este site no <b>Safari</b>, toque em <b>Compartilhar</b> e depois em <b>Adicionar à Tela de Início</b>.</p>';
  else if (temApk) h = '<p class="small">Instale o app da Mesa Viva pro Android: ele acha a mesa sozinho no Wi-Fi, deixa a tela acesa e vibra nos sustos.</p><a class="btn primary wide" href="/mesaviva.apk" download>Baixar o app (APK)</a><p class="small dim">Depois de baixar, abra o arquivo. O Android pode pedir pra permitir instalar apps do navegador.</p>';
  else h = '<p class="small">No Android, abra o menu <b>⋮</b> do Chrome e toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</p>' + (semHttps ? '<p class="small dim">Pra virar app completo no Android, o site precisa abrir por um link <b>https</b>. O link do túnel da Cloudflare serve.</p>' : '');
  setHTML($('#inst-corpo'), h);
}
let temApk = false;
if (/android/i.test(navigator.userAgent) && !window.MesaVivaApp) fetch('/api/rede', { cache: 'no-store' }).then(r => r.json()).then(j => { if (j.apk) { temApk = true; renderInstalar(); } }).catch(() => {});
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); promptInstalar = e; renderInstalar(); });
window.addEventListener('appinstalled', () => { promptInstalar = null; renderInstalar(); toast('App instalado. Procure o ícone Mesa Viva.'); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

/* ================= eventos ================= */
document.addEventListener('click', ev => {
  const rv = ev.target.closest('[data-rev],[data-revtodas]');
  if (rv) { revelar(rv.dataset.rev || null, rv.dataset.revs || null); return; }
  if (ev.target.closest('#dado-ov')) { fechaDado(); return; }
  if (ev.target.closest('#chefe-ov')) { fechaChefeOv(); return; }
  if (EDIT) { const be = ev.target.closest('[data-ed]'); if (be) acaoEditor(be.dataset.ed); return; }
  if (ev.target.closest('#pv-fundo')) { fechaEditor(); return; }
  if (ev.target.id === 'pista-ov') { $('#pista-ov').hidden = true; renderBanners(); return; }
  const b = ev.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (b.classList.contains('som-btn')) return alternaSom();
  if (d.tab) return irTab(d.tab);
  if (d.f) return rolarLivre(+d.f);
  if (d.st) {
    if (d.st === 'q') { S.dq = Math.max(1, Math.min(20, S.dq + +d.d)); $('#dq').textContent = S.dq; }
    else { S.dm = Math.max(-30, Math.min(30, S.dm + +d.d)); $('#dm').textContent = sgn(S.dm); }
    return;
  }
  if (d.roll) return rolarTeste(d.roll);
  if (d.delta) return deltaRec(b);
  if (d.pv) return mestreDelta(b);
  if (d.ver) { S.abertos.has(d.ver) ? S.abertos.delete(d.ver) : S.abertos.add(d.ver); return renderMesaPanel(); }
  if (d.remover) return removerFicha(d.remover);
  if (d.vant) { S.vant = d.vant; $$('[data-vant]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.vant === S.vant))); return; }
  if (d.passo) { S.passo = +d.passo; $$('[data-passo]').forEach(x => x.setAttribute('aria-pressed', String(+x.dataset.passo === S.passo))); return; }
  if (d.dtv !== undefined) { $('#pd-dt').value = d.dtv; S.pdDt = +d.dtv; return renderChances(); }
  if (d.abrir) { location.hash = 'mesa-' + d.abrir; return; }
  if (d.inidel) return delIni(d.inidel);
  if (d.ent && b.classList.contains('tok')) { if (b._solto && Date.now() - b._solto < 400) return; S.selTok = S.selTok === d.ent ? null : d.ent; return renderCena(); }
  if (d.por) return porNoMapa(d.por === 'f:me' ? 'f:' + ME.id : d.por);
  if (d.tirar) { const c = cenaAtual(); if (c) enviaPos(c.id, d.tirar, null, null); S.selTok = null; return renderCena(); }
  if (d.zoom) return setZoom(+d.zoom);
  if (d.cenaAtivar) { api('cena.ativar', { id: d.cenaAtivar }).catch(falha); return; }
  if (d.cenaOff) { api('cena.ativar', { id: null }).catch(falha); return; }
  if (d.cenaDel) return apagarCena(d.cenaDel);
  if (d.npcpv) { const n = npcDe(d.id); if (n) npcPatch(d.id, { pv: { a: num(n.pv && n.pv.a) + Number(d.npcpv) * S.passo } }); return; }
  if (d.npcVis) { const n = npcDe(d.npcVis); if (n) npcPatch(d.npcVis, { visivel: !n.visivel }, 0); return; }
  if (d.npcIni) return npcIni(d.npcIni);
  if (d.npcMapa) return porNoMapa('n:' + d.npcMapa);
  if (d.npcDel) return apagarNpc(d.npcDel);
  if (d.npcFoto) { S.imgAlvo = d.npcFoto; $('#in-img').dataset.uso = 'npc-troca'; $('#in-img').value = ''; $('#in-img').click(); return; }
  if (d.fx) return dispararEfeito(d.fx);
  if (d.amb) return alternaAmbiente(d.amb);
  if (d.ambint) { const a = S.mesa.ambiente; writeMesa({ ambiente: { lista: a ? a.lista : [], intensidade: +d.ambint } }); if (!a) toast('Ligue algum clima pra usar a intensidade.'); return; }
  if (d.fundo) return setFundo(d.fundo);
  if (d.copiar) return copiar(d.copiar, 'Link copiado.');
  if (d.rt) { S.imgAlvo = d.rt; $('#in-img').dataset.uso = 'retrato'; $('#in-img').value = ''; $('#in-img').click(); return; }
  if (d.rtdel) { api('retrato', { estado: d.rtdel, img: null }).catch(falha); return; }
  if (d.foco) { const f = palco().foco; palcoPatch({ foco: f && f.ent === d.foco ? null : { ent: d.foco } }); return; }
  if (d.npcFoco) { const f = palco().foco, ent = 'n:' + d.npcFoco; palcoPatch({ foco: f && f.ent === ent ? null : { ent } }); return; }
  if (d.npcChefe) { S.chefeSel = d.npcChefe; irTab('palco'); setTimeout(() => { const c = $('#pc-chefe'); if (c) c.scrollIntoView({ behavior: reduz() ? 'auto' : 'smooth', block: 'start' }); }, 60); return; }
  if (d.quem) { const oc = new Set(palco().ocultos || []); if (oc.has(d.quem)) oc.delete(d.quem); else oc.add(d.quem); palcoPatch({ ocultos: [...oc] }); return; }
  if (d.camada) { const cam = palco().camadas || {}; palcoPatch({ camadas: { [d.camada]: cam[d.camada] === false } }); return; }
  if (d.filtro) return palcoPatch({ filtro: d.filtro });
  if (d.susp) return palcoPatch({ suspense: { padrao: d.susp } });
  if (d.trplay) return tocarFaixaMestre(d.trplay);
  if (d.trloop) { const f = (S.mesa.faixas || []).find(x => x.id === d.trloop); if (f) api('faixa.salvar', { faixa: { id: f.id, loop: !f.loop } }).catch(falha); return; }
  if (d.trdel) return apagarFaixa(d.trdel);
  if (d.updel) { S.uploads = S.uploads.filter(u => u.id !== d.updel); return renderUploads(); }
  if (d.momento) { api('momento.aplicar', { id: d.momento }).then(() => toast('Momento aplicado.')).catch(falha); return; }
  if (d.model) return apagarMomento(d.model);
  switch (b.id) {
    case 'sair': location.hash = ''; return;
    case 'top-code': case 'mi-copiar': return copiar(S.code, 'Código ' + S.code + ' copiado.');
    case 'bn-rolar': { const p = S.mesa && S.mesa.pedido; if (p) rolarTeste(p.testeId, { pedido: p }); return; }
    case 'bn-pista': case 'bn-pista2': return abrePista();
    case 'bn-cena': return irTab('cena');
    case 'amb-off': return writeMesa({ ambiente: null });
    case 'btn-instalar': if (promptInstalar) { promptInstalar.prompt(); promptInstalar.userChoice.finally(() => { promptInstalar = null; renderInstalar(); }); } return;
    case 'sc-escolher': $('#in-img').dataset.uso = 'cena'; $('#in-img').value = ''; $('#in-img').click(); return;
    case 'sc-salvar': return salvarCena();
    case 'nn-img': $('#in-img').dataset.uso = 'npc'; $('#in-img').value = ''; $('#in-img').click(); return;
    case 'pista-fechar': $('#pista-ov').hidden = true; renderBanners(); return;
    case 'pd-enviar': return enviarPedido();
    case 'pa-fim': return writeMesa({ pedido: null });
    case 'ini-rolar': return rolarIniTodos();
    case 'ini-prox': return moverTurno(1);
    case 'ini-ant': return moverTurno(-1);
    case 'ini-limpar': return writeMesa({ iniciativa: { lista: [], turno: 0, rodada: 1 } });
    case 'log-limpar': return limparLog(b);
    case 'cfg-salvar': return salvarCfg();
    case 'pista-escolher': $('#in-img').dataset.uso = 'pista'; $('#in-img').value = ''; $('#in-img').click(); return;
    case 'pista-mostrar': return mostrarPista();
    case 'pista-esconder': return esconderPista();
    case 'abrir-tela': location.hash = 'tela-' + S.code; return;
    case 'pl-cortina': { const c = palco().cortina; palcoPatch({ cortina: c && c.ativa ? null : { ativa: true, texto: $('#pl-ct-txt').value.trim(), sub: $('#pl-ct-sub').value.trim() } }); return; }
    case 'pl-limpa': return palcoPatch({ limpa: !palco().limpa });
    case 'tv-parar': return api('proc.set', { clima: null }).catch(falha);
    case 'pv-editar': return abreEditor();
    case 'pv-pronto': return fechaEditor();
    case 'pv-auto-tudo': return palcoPatch({ pos: null });
    case 'pl-semfoco': case 'pl-semfoco2': return palcoPatch({ foco: null });
    case 'pl-semletreiro': case 'lt-tirar': return palcoPatch({ letreiro: null });
    case 'lt-mostrar': { const t = $('#lt-txt').value.trim(); if (!t) { $('#lt-txt').focus(); return toast('Escreva o texto do letreiro.'); } return palcoPatch({ letreiro: { texto: t, sub: $('#lt-sub').value.trim(), estilo: $('#lt-est').value, dur: clampN($('#lt-dur').value, 0, 600, 8) } }); }
    case 'cr-mostrar': { const t = $('#cr-txt').value.trim(); if (!t) { $('#cr-txt').focus(); return toast('Escreva o texto da cartela.'); } return palcoPatch({ cartela: { texto: t, sub: $('#cr-sub').value.trim(), dur: clampN($('#cr-dur').value, 2, 30, 6) } }); }
    case 'tr-enviar': $('#in-audio').value = ''; $('#in-audio').click(); return;
    case 'tr-parar': api('som.trilha', { faixa: null }).catch(falha); return;
    case 'tr-amb-parar': api('som.amb', { lista: [] }).catch(falha); return;
    case 'ch-entrar': return chefeAcao('entrar');
    case 'ch-fase': return chefeAcao('fase');
    case 'ch-derrotar': return chefeAcao('derrotar');
    case 'ch-encerrar': return chefeAcao('encerrar');
    case 'ch-arte': case 'ch-img': if (!S.chefeSel) return; S.imgAlvo = S.chefeSel; $('#in-img').dataset.uso = b.id === 'ch-arte' ? 'chefe-arte' : 'chefe-img'; $('#in-img').value = ''; $('#in-img').click(); return;
    case 'ch-arte-tirar': case 'ch-img-tirar': if (S.chefeSel) api('npc.salvar', { npc: { id: S.chefeSel, chefe: { [b.id === 'ch-arte-tirar' ? 'arte' : 'img']: null } } }).catch(falha); return;
    case 'som-desbloq': return desbloqueia();
    case 'bn-som': if (!S.som) alternaSom(); return;
    case 'bn-som-x': S.semAvisoSom = true; return renderBanners();
    case 'tela-sair': location.hash = chaveMestre(S.code) || S.fichasSnap.has(ME.id) ? 'mesa-' + S.code : ''; return;
    case 'tela-cheia': try { const r = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); if (r && r.catch) r.catch(() => toast('O navegador não deixou entrar em tela cheia.')); } catch { toast('O navegador não deixou entrar em tela cheia.'); } return;
  }
});
document.addEventListener('submit', ev => {
  ev.preventDefault();
  const id = ev.target.id;
  if (id === 'f-entrar') return entrarCodigo($('#in-codigo').value);
  if (id === 'f-criar') return criarMesa();
  if (id === 'f-pc') return criarFicha();
  if (id === 'ini-add') return addNpc();
  if (id === 'npc-novo') return criarNpc();
  if (id === 'ef-msg-f') { const t = $('#ef-msg').value.trim(); if (!t) return $('#ef-msg').focus(); return dispararEfeito('mensagem', t); }
  if (id === 'mo-f') { const nome = $('#mo-nome').value.trim(); api('momento.salvar', { nome: nome || 'Momento', comCena: $('#mo-cena').checked }).then(() => { $('#mo-nome').value = ''; toast('Momento salvo.'); }).catch(falha); return; }
  if (id === 'expr-form') { const p = parseExpr($('#expr').value); if (!p) return toast('Não entendi a fórmula. Tente algo como 2d6+3 ou 4d6kh3.', 'bad'); rolarExpr(p); }
});
document.addEventListener('input', ev => {
  if (inputMusica(ev)) return;
  const t = ev.target;
  if (t.dataset && t.dataset.k && t.closest('#p-ficha') && t.type !== 'checkbox' && t.tagName !== 'SELECT') return editFicha(t);
  if (t.id === 'nota') return notaEditada();
  if (t.id === 'pd-dt') { S.pdDt = num(t.value, null); return renderChances(); }
  if (t.id === 'in-codigo') { const v = t.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (v !== t.value) t.value = v; }
  if (t.dataset && t.dataset.ch !== undefined && t.closest('#pc-chefe') && t.tagName !== 'SELECT' && t.type !== 'checkbox') return editChefe(t);
  if (t.dataset && t.dataset.volc) { const o = $(`[data-volo="${t.dataset.volc}"]`); if (o) o.textContent = t.value; return; }
  if (t.id === 'vol-local') { LS.set('mv.vol', clampN(t.value, 0, 100, 100)); aplicaVolumes(); $('#vol-local-o').textContent = t.value; return; }
});
document.addEventListener('change', async ev => {
  const t = ev.target;
  if (t.dataset && t.dataset.k && t.closest('#p-ficha') && (t.type === 'checkbox' || t.tagName === 'SELECT')) return editFicha(t);
  if (t.name === 'sis') { $('#cfg-novo').hidden = t.value !== 'custom'; return; }
  if (['pd-teste', 'pd-vant', 'pd-alvo'].includes(t.id)) return renderChances();
  if (t.id === 'cfg-sis') { $('#cfg-custom').hidden = t.value !== 'custom'; return; }
  if (t.dataset && t.dataset.face !== undefined) { patchDoc('ficha:' + t.dataset.face, { face: t.value }, 0); return renderTudo(); }
  if (t.id === 'amb-local') { LS.set('mv.amb', t.checked); AMB.chave = null; return aplicaAmbiente(); }
  if (t.dataset && t.dataset.ch !== undefined && t.closest('#pc-chefe') && (t.tagName === 'SELECT' || t.type === 'checkbox')) return editChefe(t);
  if (t.id === 'ch-npc') { S.chefeSel = t.value; return renderChefeEditor(); }
  if (t.id === 'pv-on') { LS.set('mv.prev', t.checked); return renderPreview(); }
  if (t.dataset && t.dataset.trnome) { const v = t.value.trim().slice(0, 60); if (v) api('faixa.salvar', { faixa: { id: t.dataset.trnome, nome: v } }).catch(falha); return; }
  if (t.dataset && t.dataset.trtipo) { api('faixa.salvar', { faixa: { id: t.dataset.trtipo, tipo: t.value, loop: t.value !== 'efeito' } }).catch(falha); return; }
  if (t.dataset && t.dataset.trvol) { api('faixa.salvar', { faixa: { id: t.dataset.trvol, vol: clampN(t.value, 0, 100, 100) } }).catch(falha); return; }
  if (t.dataset && t.dataset.volc) { api('som.vol', { [t.dataset.volc]: clampN(t.value, 0, 100, 80) / 100 }).catch(falha); return; }
  if (t.id === 'su-segurar') return palcoPatch({ suspense: { segurar: t.checked } });
  const VS = { 'vs-pcspos': 'pcsPos', 'vs-pcstam': 'pcsTam', 'vs-pcsest': 'pcsEstilo', 'vs-chefepos': 'chefePos' };
  if (VS[t.id]) return palcoPatch({ [VS[t.id]]: t.value });
  if (t.id === 'in-audio' && t.files && t.files.length) return enviarAudios([...t.files]);
  if (t.id === 'sc-tipo') { $('#sc-grade-f').hidden = t.value !== 'mapa'; return; }
  if (t.dataset && t.dataset.cenaGrade) { api('cena.salvar', { cena: { id: t.dataset.cenaGrade, grade: Math.round(num(t.value)) } }).catch(falha); return; }
  if (t.dataset && t.dataset.npcF) {
    const f = t.dataset.npcF, id = t.dataset.id, v = t.value;
    const patch = f === 'pvm' ? { pv: { m: Math.max(0, Math.round(num(v))) } } : (f === 'def' || f === 'ini') ? { [f]: Math.round(num(v)) } : { [f]: v };
    return npcPatch(id, patch, 0);
  }
  if (t.id === 'in-img' && t.files && t.files[0]) {
    const file = t.files[0], uso = t.dataset.uso;
    if (uso === 'retrato') return trocarRetrato(file);
    if (uso === 'cena') { try { S.cenaRascunho = await imgCena(file); if (!$('#sc-nome').value) $('#sc-nome').value = file.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 50); renderCenasMestre(); } catch (e) { falha(e); } return; }
    if (uso === 'npc') { try { S.npcImg = await imgQuadrada(file); renderNpcsMestre(); } catch (e) { falha(e); } return; }
    if (uso === 'npc-troca') { try { const url = (await api('imagem', { img: await imgQuadrada(file) })).url; await api('npc.salvar', { npc: { id: S.imgAlvo, img: url } }); toast('Imagem trocada.'); } catch (e) { falha(e); } return; }
    if (uso === 'chefe-arte' || uso === 'chefe-img') { const alvo = S.imgAlvo; try { const url = (await api('imagem', { img: await imgArte(file) })).url; await api('npc.salvar', { npc: { id: alvo, chefe: { [uso === 'chefe-arte' ? 'arte' : 'img']: url } } }); toast('Imagem do chefe salva.'); } catch (e) { falha(e); } return; }
    try { S.pistaRascunho = await imgPista(file); renderPistaMestre(); toast('Imagem pronta. Toque em "Mostrar para todos".'); } catch (e) { falha(e); }
  }
});
document.addEventListener('toggle', ev => { const d = ev.target; if (d.id === 'ch-det') S.chefeAberto = d.open; if (d.dataset && d.dataset.npcDet) { if (d.open) S.npcAbertos.add(d.dataset.npcDet); else S.npcAbertos.delete(d.dataset.npcDet); } }, true);
document.addEventListener('focusout', ev => { const t = ev.target; if (t.dataset && t.dataset.k && t.closest('#p-ficha')) setTimeout(fillFicha, 0); });
document.addEventListener('mousemove', () => { if (S.modo === 'tela') mostraCtrl(); });
document.addEventListener('touchstart', () => { if (S.modo === 'tela') mostraCtrl(); }, { passive: true });
document.addEventListener('keydown', ev => {
  if (tecladoPc(ev, true)) return;
  if (ev.key === 'Escape') { if (S.editPv) return fechaEditor(); fechaDado(); fechaChefeOv(); $('#pista-ov').hidden = true; renderBanners(); return; }
  // atalhos dos efeitos, com a aba Palco aberta e fora dos campos de texto
  if (S.modo !== 'mesa' || !S.mestre || S.tab !== 'palco' || ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat) return;
  if (ev.target && ev.target.closest && ev.target.closest('input,textarea,select,[contenteditable]')) return;
  const fx = TECLAS_FX[ev.key]; if (fx) { ev.preventDefault(); dispararEfeito(fx); }
});
window.addEventListener('resize', escalaPreview);
setInterval(() => { if (S.code) sincronizaHora(); }, 300000);
window.addEventListener('hashchange', rota);
window.addEventListener('beforeunload', () => { for (const k in W) if (W[k].p) flushDoc(k); });
setInterval(() => { if (S.modo === 'mesa' && $('#log')) { const ol = $('#log'); ol._h = null; renderLog(); } }, 60000);


/* ================= trilha viva (procedural) ================= */
let tvEnvioT = 0;
function procAtual() { return (S.mesa && S.mesa.proc) || null; }
function renderTrilhaViva() {
  const card = $('#tv-card'); if (!card || !S.mesa) return;
  const p = procAtual();
  $$('[data-tvclima]').forEach(b => b.setAttribute('aria-pressed', String(!!p && p.clima === b.dataset.tvclima)));
  const r = $('#tv-tensao'), o = $('#tv-tensao-o'), t = p ? p.tensao : num(LS.get('mv.tensao', 30), 30);
  if (r && document.activeElement !== r && !tvEnvioT) { r.value = t; if (o) o.textContent = t; }
  $$('[data-tvt]').forEach(b => b.setAttribute('aria-pressed', String(!!p && Math.abs(p.tensao - +b.dataset.tvt) < 8)));
  $('#tv-parar').hidden = !p;
  let txt = '';
  if (p && TRILHA.CLIMAS[p.clima]) {
    const cfg = TRILHA.CLIMAS[p.clima], tt = p.tensao / 100;
    const ativos = [...new Set(cfg.camadas.filter(c => tt >= c.de && (c.ate == null || tt <= c.ate)).map(c => TRILHA.nomeInst(c.inst)))];
    const prox = cfg.camadas.find(c => tt < c.de);
    txt = `<b>Tocando ${esc(cfg.nome)}</b>: ${esc(ativos.join(', ') || 'silêncio')}${prox ? ` <span>· sobe pra ${Math.ceil(prox.de * 100)} e entra ${esc(TRILHA.nomeInst(prox.inst).toLowerCase())}</span>` : ''}`;
  } else txt = 'Escolha um clima pra começar. Dá pra trocar no meio: a música faz a passagem sozinha.';
  setHTML($('#tv-agora'), txt);
}
function mandaTensao(v, ja) {
  LS.set('mv.tensao', v);
  if (!procAtual()) return;
  clearTimeout(tvEnvioT);
  const vai = () => { tvEnvioT = 0; api('proc.set', { tensao: v }).catch(falha); };
  if (ja) vai(); else tvEnvioT = setTimeout(vai, 250);
}
function escolheClima(k) {
  if (!S.som) toastUmaVez('som-mestre', 'Seu alto-falante está desligado: a transmissão e os jogadores ouvem, você não.');
  ac(); TRILHA.CLIMAS[k].camadas.forEach(c => TRILHA.carregaInst(c.inst));
  const p = procAtual();
  api('proc.set', { clima: k, tensao: p ? p.tensao : num(LS.get('mv.tensao', 30), 30) }).catch(falha);
}

/* ================= tocar ao vivo: teclado MIDI e teclado do PC ================= */
const AO = Object.assign({ inst: 'acoustic_grand_piano', vol: 80, pc: false, escala: false, oit: 4, forca: 100 }, LS.get('mv.ao', {}));
const salvaAo = () => LS.set('mv.ao', AO);
const SEGURADAS = new Map(); // origem+nota tocada -> nota que soou
const PEDAL = { on: false, presas: new Set() };
let fila = [], filaT0 = 0, filaTimer = 0;
const MIDI = { acc: null, nomes: [], erro: null };
function mandaNota(ev) {
  if (!filaT0) filaT0 = performance.now();
  ev[3] = Math.round(performance.now() - filaT0);
  fila.push(ev);
  if (!filaTimer) filaTimer = setTimeout(() => {
    const evs = fila, eco = rid(); fila = []; filaT0 = 0; filaTimer = 0;
    ECOS.add(eco);
    api('midi', { inst: AO.inst, vol: AO.vol / 100, ev: evs, eco }).catch(() => {});
  }, 12);
}
function aoOn(orig, n, vel) {
  const k = orig + ':' + n; if (SEGURADAS.has(k)) aoOffAgora(k);
  const soa = AO.escala ? TRILHA.naEscala(n) : n;
  SEGURADAS.set(k, soa); PEDAL.presas.delete(k);
  ac(); TRILHA.notaOn('l:' + k, AO.inst, soa, vel, AO.vol / 100);
  mandaNota([1, soa, vel, 0]);
  pintaTecla(n, true);
}
function aoOffAgora(k) {
  const soa = SEGURADAS.get(k); if (soa == null) return;
  SEGURADAS.delete(k); TRILHA.notaOff('l:' + k); mandaNota([0, soa, 0, 0]);
}
function aoOff(orig, n) {
  const k = orig + ':' + n; pintaTecla(n, false);
  if (PEDAL.on) { PEDAL.presas.add(k); return; }
  aoOffAgora(k);
}
function pedal(on) {
  PEDAL.on = on;
  if (!on) { for (const k of PEDAL.presas) aoOffAgora(k); PEDAL.presas.clear(); }
}
function soltaTudoAo() { PEDAL.on = false; PEDAL.presas.clear(); for (const k of [...SEGURADAS.keys()]) aoOffAgora(k); $$('#ao-piano .on').forEach(e => e.classList.remove('on')); }
// notas que vieram do mestre (pros jogadores e a transmissão)
function recebeMidi(m) {
  if (m.eco && ECOS.has(m.eco)) return;
  if (!S.som || PREVIEW) return;
  ac(); TRILHA.carregaInst(m.inst);
  for (const [on, n, vel, dt] of m.ev || []) {
    setTimeout(() => { if (on) TRILHA.notaOn('r:' + n, m.inst, n, vel, num(m.vol, .8)); else TRILHA.notaOff('r:' + n); }, Math.min(400, dt));
  }
}
function ligaMidi() {
  if (MIDI.acc || MIDI.pedindo || !navigator.requestMIDIAccess) { if (!navigator.requestMIDIAccess) MIDI.erro = 'sem-suporte'; return; }
  MIDI.pedindo = true;
  navigator.requestMIDIAccess({ sysex: false }).then(acc => {
    MIDI.acc = acc;
    const liga = () => {
      MIDI.nomes = [];
      for (const inp of acc.inputs.values()) {
        MIDI.nomes.push(inp.name || 'Teclado MIDI');
        inp.onmidimessage = e => {
          const [st, a, b] = e.data, tipo = st & 0xf0;
          if (!S.mestre || !S.code) return;
          if (tipo === 0x90 && b > 0) aoOn('m', a, b);
          else if (tipo === 0x80 || (tipo === 0x90 && b === 0)) aoOff('m', a);
          else if (tipo === 0xb0 && a === 64) pedal(b >= 64);
          else if (tipo === 0xb0 && (a === 120 || a === 123)) soltaTudoAo();
        };
      }
      renderAoVivo();
    };
    acc.onstatechange = liga; liga();
  }).catch(() => { MIDI.erro = 'negado'; renderAoVivo(); });
}
const TECLAS_PIANO = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16 };
const PRETAS = new Set([1, 3, 6, 8, 10]);
const NOMES_NOTA = ['Dó', 'Dó#', 'Ré', 'Ré#', 'Mi', 'Fá', 'Fá#', 'Sol', 'Sol#', 'Lá', 'Lá#', 'Si'];
const baseOit = () => 12 * (AO.oit + 1);
// devolve true se a tecla foi usada pelo piano
function tecladoPc(ev, desce) {
  if (!AO.pc || S.modo !== 'mesa' || !S.mestre || S.tab !== 'palco' || ev.ctrlKey || ev.metaKey || ev.altKey) return false;
  if (ev.target && ev.target.closest && ev.target.closest('input:not([type=range]):not([type=checkbox]),textarea,select,[contenteditable]')) return false;
  const c = ev.code;
  if (c in TECLAS_PIANO) {
    ev.preventDefault(); if (ev.repeat) return true;
    const n = baseOit() + TECLAS_PIANO[c];
    if (desce) aoOn('k', n, AO.forca); else aoOff('k', n);
    return true;
  }
  if (!desce) return false;
  if (c === 'KeyZ' || c === 'KeyX') { ev.preventDefault(); soltaTudoAo(); AO.oit = Math.max(1, Math.min(7, AO.oit + (c === 'KeyX' ? 1 : -1))); salvaAo(); renderAoVivo(true); return true; }
  if (c === 'KeyC' || c === 'KeyV') { ev.preventDefault(); AO.forca = Math.max(20, Math.min(127, AO.forca + (c === 'KeyV' ? 20 : -20))); salvaAo(); renderAoVivo(); return true; }
  if (c === 'Space') { ev.preventDefault(); if (!ev.repeat) pedal(true); return true; }
  return false;
}
document.addEventListener('keyup', ev => { if (ev.code === 'Space' && AO.pc && PEDAL.on) { pedal(false); return; } tecladoPc(ev, false); });
window.addEventListener('blur', soltaTudoAo);
function pintaTecla(n, on) { const e = $(`#ao-piano [data-pn="${n}"]`); if (e) e.classList.toggle('on', on); }
function renderAoVivo(refazPiano) {
  const card = $('#ao-card'); if (!card) return;
  const sel = $('#ao-inst'); if (sel && document.activeElement !== sel) sel.value = AO.inst;
  const vr = $('#ao-vol'); if (vr && document.activeElement !== vr) { vr.value = AO.vol; $('#ao-vol-o').textContent = AO.vol; }
  $('#ao-pc').checked = !!AO.pc; $('#ao-escala').checked = !!AO.escala;
  const pz = $('#ao-piano'), b0 = baseOit(), chave = b0 + '|' + AO.pc;
  if (pz && (refazPiano || pz._k !== chave)) {
    pz._k = chave;
    const letras = Object.fromEntries(Object.entries(TECLAS_PIANO).map(([c, i]) => [i, c === 'Semicolon' ? 'Ç' : c.slice(3)]));
    let h = '';
    for (let i = 0; i < 24; i++) {
      const n = b0 + i, preta = PRETAS.has(i % 12);
      h += `<button type="button" class="pk ${preta ? 'preta' : 'branca'}" data-pn="${n}" aria-label="${NOMES_NOTA[i % 12]} ${Math.floor(n / 12) - 1}">${AO.pc && letras[i] ? `<kbd>${letras[i]}</kbd>` : ''}${i % 12 === 0 ? `<i>Dó${Math.floor(n / 12) - 1}</i>` : ''}</button>`;
    }
    pz.innerHTML = h;
  }
  setHTML($('#ao-dica'), AO.pc
    ? `Teclas <b>A S D F G H J K</b> são as brancas e <b>W E T Y U</b> as pretas. <b>Z</b>/<b>X</b> trocam a oitava (agora ${AO.oit}), <b>C</b>/<b>V</b> a força (${AO.forca}), <b>espaço</b> segura as notas. Os números continuam disparando efeitos.`
    : 'Toque nas teclas aqui, ligue o teclado do PC ou conecte um teclado MIDI.');
  const tp = procAtual(), cfg = tp && TRILHA.CLIMAS[tp.clima];
  $('#ao-escala').closest('label').title = cfg ? `Escala de ${cfg.nome}` : 'Ligue a trilha viva pra ter uma escala';
  setHTML($('#ao-midi'), MIDI.nomes.length ? `🎹 Conectado: <b>${MIDI.nomes.map(esc).join(', ')}</b>`
    : MIDI.erro === 'sem-suporte' ? 'Este navegador não fala com teclados MIDI. Use o app do PC, o Chrome ou o Edge.'
    : MIDI.erro === 'negado' ? 'O navegador não deixou usar o MIDI. Libere nas permissões do site.'
    : location.protocol === 'http:' && !/^(localhost|127\.)/.test(location.hostname) ? 'Pra usar teclado MIDI, abra a mesa pelo app do PC ou em localhost.'
    : 'Nenhum teclado MIDI conectado. Se plugar um, ele aparece aqui sozinho.');
  TRILHA.carregaInst(AO.inst);
}
function inputMusica(ev) {
  const t = ev.target;
  if (t.id === 'tv-tensao') { $('#tv-tensao-o').textContent = t.value; mandaTensao(clampN(t.value, 0, 100, 30), false); return true; }
  if (t.id === 'ao-vol') { AO.vol = clampN(t.value, 0, 100, 80); salvaAo(); $('#ao-vol-o').textContent = t.value; return true; }
  return false;
}
document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.id === 'ao-inst') { soltaTudoAo(); AO.inst = t.value; salvaAo(); ac(); TRILHA.carregaInst(AO.inst); if (S.mestre) api('midi', { inst: AO.inst, ev: [] }).catch(() => {}); }
  else if (t.id === 'ao-pc') { AO.pc = t.checked; salvaAo(); soltaTudoAo(); renderAoVivo(true); }
  else if (t.id === 'ao-escala') { AO.escala = t.checked; salvaAo(); }
  else if (t.id === 'tv-tensao') mandaTensao(clampN(t.value, 0, 100, 30), true);
});
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-tvclima],[data-tvt]'); if (!b) return;
  if (b.dataset.tvclima) escolheClima(b.dataset.tvclima);
  else { const v = +b.dataset.tvt; $('#tv-tensao').value = v; $('#tv-tensao-o').textContent = v; if (!procAtual()) toast('Escolha um clima primeiro.'); mandaTensao(v, true); }
});
// piano na tela: dá pra tocar com o mouse ou o dedo (deslizando também)
let dedo = null;
document.addEventListener('pointerdown', ev => {
  const k = ev.target.closest('#ao-piano [data-pn]'); if (!k) return;
  ev.preventDefault(); dedo = +k.dataset.pn; aoOn('t', dedo, AO.forca);
  try { k.releasePointerCapture(ev.pointerId); } catch {}
});
document.addEventListener('pointerover', ev => {
  if (dedo == null || !(ev.buttons & 1)) return;
  const k = ev.target.closest('#ao-piano [data-pn]'); if (!k || +k.dataset.pn === dedo) return;
  aoOff('t', dedo); dedo = +k.dataset.pn; aoOn('t', dedo, AO.forca);
});
document.addEventListener('pointerup', () => { if (dedo != null) { aoOff('t', dedo); dedo = null; } });
document.addEventListener('pointercancel', () => { if (dedo != null) { aoOff('t', dedo); dedo = null; } });

/* ================= convite: QR code pros celulares ================= */
let REDE = null;
async function enderecoMesa() {
  const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  if (!local) return { url: location.origin, apk: false, rede: true };
  try { if (!REDE) REDE = await (await fetch('/api/rede', { cache: 'no-store' })).json(); } catch { return null; }
  const ip = (REDE.ips || [])[0]; if (!ip) return null;
  return { url: `http://${ip.ip}:${REDE.porta}`, apk: REDE.apk, outros: REDE.ips.slice(1) };
}
function qrSvg(txt) {
  try { const q = qrcode(0, 'M'); q.addData(txt); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch { return ''; }
}
async function mostraConvite() {
  const box = $('#mi-convite'); if (!box) return;
  const e = await enderecoMesa();
  if (!e) { setHTML(box, '<p class="small dim">Não achei este computador na rede. Confira se o Wi-Fi está ligado.</p>'); return; }
  const link = `${e.url}/#mesa-${S.code}`;
  setHTML(box, `<div class="convite"><div class="qr">${qrSvg(link)}</div><div class="stack"><span class="lbl">Aponte a câmera do celular</span><span class="small dim">No app Android, toque em <b>Escanear o QR code da mesa</b>.</span><code class="link-mesa">${esc(link)}</code>
    <div class="btn-row"><button type="button" class="btn sm" data-copiar="${esc(link)}">Copiar link</button></div>
    ${e.apk ? `<p class="small dim">No Android dá pra instalar o app, que acha a mesa sozinho: <a href="${esc(e.url)}/mesaviva.apk">${esc(e.url)}/mesaviva.apk</a></p>` : ''}
    ${(e.outros || []).length ? `<p class="small dim">Não abriu? Tente: ${e.outros.map(o => esc(`http://${o.ip}:${REDE.porta}`)).join(' ou ')}</p>` : ''}
    <p class="small dim">O celular tem que estar no mesmo Wi-Fi deste computador.</p></div></div>`);
}

if (PREVIEW) document.body.classList.add('preview');
montaHome(); pintaSom(); renderInstalar(); rota();
})();
