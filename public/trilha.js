'use strict';
/*
 * Mesa Viva: trilha procedural com instrumentos gravados.
 *
 * O servidor só guarda o estado da música (clima, tensão, semente e a hora em que começou).
 * Cada aparelho calcula as mesmas notas a partir disso e do relógio sincronizado,
 * então o celular de todo mundo e a transmissão tocam a mesma música no mesmo compasso
 * sem mandar áudio pela rede.
 *
 * Os sons são do banco FluidR3_GM (CC BY 3.0), uma nota gravada a cada 3 semitons;
 * as do meio são afinadas na hora.
 */
const TRILHA = (() => {
  /* ---------- instrumentos ---------- */
  // nome: [grave, agudo, nome bonito, sustenta?, volume, ataque, soltura]
  const INST = {
    acoustic_grand_piano: [21, 108, 'Piano', false, 0.9, 0.003, 0.5],
    cello: [36, 75, 'Violoncelo', true, 1, 0.06, 0.35],
    contrabass: [28, 64, 'Contrabaixo', true, 1.1, 0.08, 0.4],
    viola: [48, 84, 'Viola', true, 0.9, 0.06, 0.35],
    violin: [55, 94, 'Violino', true, 0.8, 0.05, 0.3],
    tremolo_strings: [36, 87, 'Cordas em trêmulo', true, 0.8, 0.12, 0.5],
    pizzicato_strings: [36, 84, 'Cordas pizzicato', false, 1, 0.003, 0.25],
    string_ensemble_1: [36, 90, 'Orquestra de cordas', true, 0.8, 0.25, 0.8],
    choir_aahs: [45, 84, 'Coral (aah)', true, 0.8, 0.3, 0.9],
    voice_oohs: [48, 84, 'Coral (ooh)', true, 0.8, 0.3, 0.9],
    timpani: [36, 60, 'Tímpano', false, 1.2, 0.003, 0.8],
    taiko_drum: [36, 60, 'Tambor de guerra', false, 1.3, 0.002, 0.6],
    orchestral_harp: [36, 96, 'Harpa', false, 0.9, 0.003, 0.8],
    french_horn: [41, 77, 'Trompa', true, 0.85, 0.08, 0.4],
    trombone: [40, 70, 'Trombone', true, 0.8, 0.05, 0.3],
    flute: [60, 96, 'Flauta', true, 0.7, 0.04, 0.25],
    oboe: [58, 91, 'Oboé', true, 0.7, 0.04, 0.25],
    acoustic_guitar_nylon: [40, 82, 'Violão', false, 1, 0.003, 0.4],
    fiddle: [55, 88, 'Rabeca', true, 0.75, 0.03, 0.25],
    celesta: [60, 96, 'Celesta', false, 0.8, 0.003, 0.6],
    music_box: [60, 96, 'Caixinha de música', false, 0.7, 0.002, 0.8],
    pad_2_warm: [36, 84, 'Pad quente', true, 0.7, 0.6, 1.2],
    church_organ: [36, 84, 'Órgão de igreja', true, 0.6, 0.05, 0.5]
  };
  const PASSO = 3;
  const nomeInst = k => (INST[k] || [0, 0, k])[2];

  /* ---------- escalas e climas ---------- */
  const MODOS = {
    maior: [0, 2, 4, 5, 7, 9, 11], mixolidio: [0, 2, 4, 5, 7, 9, 10], dorico: [0, 2, 3, 5, 7, 9, 10],
    menor: [0, 2, 3, 5, 7, 8, 10], harmonica: [0, 2, 3, 5, 7, 8, 11], frigio: [0, 1, 3, 5, 7, 8, 10], lidio: [0, 2, 4, 6, 7, 9, 11]
  };
  // Cada camada entra quando a tensão passa de "de" (e sai depois de "ate", se tiver).
  // tipos: drone, pad, ostinato, arpejo, melodia, pulso, baixo, tremolo, golpe
  const CLIMAS = {
    exploracao: {
      ganho: 1.1, nome: 'Exploração', desc: 'viagem, estrada, descoberta', raiz: 50, modo: 'dorico', bpm: 84, comp: 4, prog: [0, 6, 3, 0], porAcorde: 2,
      camadas: [
        { tipo: 'pad', inst: 'string_ensemble_1', oit: 0, de: 0, vol: 0.55 },
        { tipo: 'baixo', inst: 'contrabass', oit: -2, de: 0.05, vol: 0.6, ritmo: [0, 2.5] },
        { tipo: 'arpejo', inst: 'orchestral_harp', oit: 0, de: 0.15, vol: 0.6, div: 2 },
        { tipo: 'melodia', inst: 'flute', oit: 1, de: 0.3, vol: 0.5, dens: 0.6 },
        { tipo: 'ostinato', inst: 'cello', oit: -1, de: 0.55, vol: 0.55, padrao: [0, 2, 1, 2, 0, 2, 1, 2] },
        { tipo: 'pulso', inst: 'timpani', oit: -1, de: 0.72, vol: 0.55, ritmo: [0, 2] },
        { tipo: 'melodia', inst: 'french_horn', oit: 0, de: 0.85, vol: 0.5, dens: 0.4, longa: true }
      ]
    },
    misterio: {
      ganho: 1.6, nome: 'Mistério', desc: 'investigação, pistas, segredos', raiz: 52, modo: 'harmonica', bpm: 66, comp: 4, prog: [0, 5, 3, 4], porAcorde: 2,
      camadas: [
        { tipo: 'drone', inst: 'contrabass', oit: -2, de: 0, vol: 0.5 },
        { tipo: 'pad', inst: 'pad_2_warm', oit: 0, de: 0, vol: 0.45 },
        { tipo: 'arpejo', inst: 'celesta', oit: 1, de: 0.12, vol: 0.4, div: 2, esparso: 0.7 },
        { tipo: 'baixo', inst: 'pizzicato_strings', oit: -1, de: 0.35, vol: 0.6, ritmo: [0, 1, 2, 3] },
        { tipo: 'melodia', inst: 'oboe', oit: 0, de: 0.5, vol: 0.45, dens: 0.45, longa: true },
        { tipo: 'tremolo', inst: 'tremolo_strings', oit: 1, de: 0.72, vol: 0.35 },
        { tipo: 'pulso', inst: 'timpani', oit: -1, de: 0.85, vol: 0.45, ritmo: [0] }
      ]
    },
    tensao: {
      ganho: 1.0, nome: 'Tensão', desc: 'perseguição, algo está errado', raiz: 48, modo: 'menor', bpm: 96, comp: 4, prog: [0, 0, 5, 4], porAcorde: 2,
      camadas: [
        { tipo: 'drone', inst: 'contrabass', oit: -2, de: 0, vol: 0.6 },
        { tipo: 'ostinato', inst: 'cello', oit: -1, de: 0.12, vol: 0.75, padrao: [0, 0, 1, 0, 0, 0, 2, 0], curto: true },
        { tipo: 'ostinato', inst: 'viola', oit: 0, de: 0.4, vol: 0.5, padrao: [-1, 2, -1, 2, -1, 2, -1, 1], curto: true },
        { tipo: 'tremolo', inst: 'tremolo_strings', oit: 1, de: 0.58, vol: 0.4 },
        { tipo: 'pulso', inst: 'timpani', oit: -1, de: 0.68, vol: 0.7, ritmo: [0, 1.5, 3] },
        { tipo: 'golpe', inst: 'trombone', oit: -1, de: 0.82, vol: 0.55 },
        { tipo: 'pad', inst: 'choir_aahs', oit: 0, de: 0.9, vol: 0.5 }
      ]
    },
    combate: {
      ganho: 0.55, nome: 'Combate', desc: 'luta, iniciativa, ação', raiz: 45, modo: 'menor', bpm: 138, comp: 4, prog: [0, 5, 6, 4], porAcorde: 1,
      camadas: [
        { tipo: 'ostinato', inst: 'cello', oit: -1, de: 0, vol: 0.8, padrao: [0, 0, 1, 0, 2, 0, 1, 0], curto: true },
        { tipo: 'baixo', inst: 'contrabass', oit: -2, de: 0, vol: 0.7, ritmo: [0, 2] },
        { tipo: 'pulso', inst: 'taiko_drum', oit: -1, de: 0.1, vol: 0.8, ritmo: [0, 1, 2, 2.5, 3] },
        { tipo: 'ostinato', inst: 'viola', oit: 0, de: 0.3, vol: 0.5, padrao: [2, 1, 2, 1, 2, 1, 2, 1], curto: true },
        { tipo: 'melodia', inst: 'french_horn', oit: 0, de: 0.4, vol: 0.6, dens: 0.6, longa: true },
        { tipo: 'pulso', inst: 'timpani', oit: -1, de: 0.55, vol: 0.6, ritmo: [0, 3.5] },
        { tipo: 'pad', inst: 'choir_aahs', oit: 0, de: 0.65, vol: 0.5 },
        { tipo: 'golpe', inst: 'trombone', oit: -1, de: 0.75, vol: 0.6 },
        { tipo: 'melodia', inst: 'violin', oit: 1, de: 0.88, vol: 0.45, dens: 0.8 }
      ]
    },
    horror: {
      ganho: 1.1, nome: 'Horror', desc: 'medo, o desconhecido, Ordem Paranormal', raiz: 47, modo: 'frigio', bpm: 52, comp: 4, prog: [0, 1, 0, 1], porAcorde: 2,
      camadas: [
        { tipo: 'drone', inst: 'contrabass', oit: -2, de: 0, vol: 0.6, cluster: true },
        { tipo: 'melodia', inst: 'music_box', oit: 1, de: 0.08, ate: 0.6, vol: 0.4, dens: 0.55 },
        { tipo: 'baixo', inst: 'pizzicato_strings', oit: -1, de: 0.25, vol: 0.4, ritmo: [0, 1.75], esparso: 0.5 },
        { tipo: 'tremolo', inst: 'tremolo_strings', oit: 1, de: 0.4, vol: 0.35, cluster: true },
        { tipo: 'pad', inst: 'church_organ', oit: -1, de: 0.55, vol: 0.3, cluster: true },
        { tipo: 'pulso', inst: 'taiko_drum', oit: -1, de: 0.65, vol: 0.6, ritmo: [0, 0.4], coracao: true },
        { tipo: 'pad', inst: 'choir_aahs', oit: 0, de: 0.8, vol: 0.45, cluster: true },
        { tipo: 'golpe', inst: 'trombone', oit: -1, de: 0.92, vol: 0.5, cluster: true }
      ]
    },
    taverna: {
      ganho: 0.85, nome: 'Taverna', desc: 'cidade, festa, descanso animado', raiz: 55, modo: 'mixolidio', bpm: 120, comp: 3, prog: [0, 6, 3, 0], porAcorde: 2,
      camadas: [
        { tipo: 'arpejo', inst: 'acoustic_guitar_nylon', oit: -1, de: 0, vol: 0.75, div: 2 },
        { tipo: 'baixo', inst: 'pizzicato_strings', oit: -1, de: 0, vol: 0.6, ritmo: [0] },
        { tipo: 'pulso', inst: 'taiko_drum', oit: 0, de: 0.15, vol: 0.35, ritmo: [0, 1, 2], leve: true },
        { tipo: 'melodia', inst: 'fiddle', oit: 0, de: 0.25, vol: 0.55, dens: 0.85 },
        { tipo: 'melodia', inst: 'flute', oit: 1, de: 0.6, vol: 0.4, dens: 0.7 },
        { tipo: 'pad', inst: 'string_ensemble_1', oit: 0, de: 0.75, vol: 0.35 }
      ]
    },
    nordico: {
      ganho: 0.7, nome: 'Épico nórdico', desc: 'Hilhain, neve, vikings, juramentos', raiz: 50, modo: 'menor', bpm: 72, comp: 4, prog: [0, 5, 6, 0], porAcorde: 2,
      camadas: [
        { tipo: 'drone', inst: 'contrabass', oit: -2, de: 0, vol: 0.6, quinta: true },
        { tipo: 'drone', inst: 'cello', oit: -1, de: 0.05, vol: 0.45, quinta: true },
        { tipo: 'pad', inst: 'voice_oohs', oit: -1, de: 0.15, vol: 0.5 },
        { tipo: 'pulso', inst: 'taiko_drum', oit: -1, de: 0.3, vol: 0.75, ritmo: [0, 1.5, 2] },
        { tipo: 'melodia', inst: 'fiddle', oit: 0, de: 0.42, vol: 0.5, dens: 0.55, longa: true },
        { tipo: 'melodia', inst: 'french_horn', oit: 0, de: 0.6, vol: 0.55, dens: 0.45, longa: true },
        { tipo: 'pulso', inst: 'timpani', oit: -1, de: 0.7, vol: 0.6, ritmo: [0, 3] },
        { tipo: 'golpe', inst: 'trombone', oit: -1, de: 0.8, vol: 0.55 },
        { tipo: 'pad', inst: 'choir_aahs', oit: 0, de: 0.86, vol: 0.55 }
      ]
    },
    descanso: {
      ganho: 1.5, nome: 'Descanso', desc: 'fogueira, acampamento, conversa', raiz: 53, modo: 'maior', bpm: 68, comp: 4, prog: [0, 4, 5, 3], porAcorde: 2,
      camadas: [
        { tipo: 'arpejo', inst: 'orchestral_harp', oit: 0, de: 0, vol: 0.55, div: 2 },
        { tipo: 'pad', inst: 'string_ensemble_1', oit: 0, de: 0.1, vol: 0.4 },
        { tipo: 'melodia', inst: 'acoustic_grand_piano', oit: 1, de: 0.2, vol: 0.45, dens: 0.5 },
        { tipo: 'baixo', inst: 'cello', oit: -1, de: 0.35, vol: 0.45, ritmo: [0], longo: true },
        { tipo: 'melodia', inst: 'flute', oit: 1, de: 0.6, vol: 0.4, dens: 0.4, longa: true },
        { tipo: 'pad', inst: 'voice_oohs', oit: 0, de: 0.8, vol: 0.35 }
      ]
    }
  };
  const ORDEM = ['exploracao', 'misterio', 'tensao', 'combate', 'horror', 'taverna', 'nordico', 'descanso'];

  /* ---------- números que se repetem igual em todo aparelho ---------- */
  function hash(...xs) { let h = 2166136261 >>> 0; for (const x of xs) { h ^= x >>> 0; h = Math.imul(h, 16777619) >>> 0; h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; } return h >>> 0; }
  function rng(...xs) { let a = hash(...xs) || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const CAM_ID = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return h >>> 0; };

  /* ---------- áudio ---------- */
  let A = null, saidaFn = null, agoraFn = () => Date.now(), ligadoFn = () => true;
  const BUF = new Map(); // 'inst/nota' -> AudioBuffer | Promise
  const CARREGANDO = new Map(); // inst -> Promise
  let reverb = null;

  function init(o) { A = o.ac; saidaFn = o.saida; agoraFn = o.agora || agoraFn; ligadoFn = o.ligado || ligadoFn; }
  function ctx() { return A ? A() : null; }

  function amostraDe(inst, n) {
    const [lo, hi] = INST[inst]; const ult = lo + Math.floor((hi - lo) / PASSO) * PASSO;
    return Math.max(lo, Math.min(ult, lo + Math.round((n - lo) / PASSO) * PASSO));
  }
  function carregaInst(inst) {
    if (!INST[inst]) return Promise.resolve();
    if (CARREGANDO.has(inst)) return CARREGANDO.get(inst);
    const a = ctx(); if (!a) return Promise.resolve();
    const [lo, hi] = INST[inst], ps = [];
    for (let n = lo; n <= hi; n += PASSO) {
      const k = inst + '/' + n;
      ps.push(fetch('/sons/' + k + '.mp3').then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then(b => new Promise((ok, falhou) => { const p = a.decodeAudioData(b, ok, falhou); if (p && p.then) p.then(ok, falhou); }))
        .then(buf => { BUF.set(k, buf); }).catch(() => {}));
    }
    const p = Promise.all(ps); CARREGANDO.set(inst, p); return p;
  }
  const pronto = inst => INST[inst] && BUF.has(inst + '/' + amostraDe(inst, INST[inst][0]));

  function impulso(a) {
    const dur = 3.2, len = Math.floor(a.sampleRate * dur), b = a.createBuffer(2, len, a.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let r = rng(77, c); for (let i = 0; i < len; i++) { const t = i / len; d[i] = (r() * 2 - 1) * Math.pow(1 - t, 3.2) * (i < 200 ? i / 200 : 1); } }
    return b;
  }
  // barramento: tudo -> compressor -> canal de música (com um pouco de sala)
  function novoBus(destino, ganho = 1) {
    const a = ctx(); if (!a || !destino) return null;
    const entrada = a.createGain(), comp = a.createDynamicsCompressor(), saida = a.createGain(), lim = a.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.25;
    // limitador no fim: nunca estoura, nem no clímax do combate
    lim.threshold.value = -4; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
    saida.gain.value = 5.5 * ganho; // as gravações vêm baixinhas
    // sala: cada barramento tem a sua (a resposta de impulso é gerada uma vez só)
    if (!reverb) reverb = impulso(a);
    const sala = a.createConvolver(), ret = a.createGain(), envio = a.createGain();
    sala.buffer = reverb; ret.gain.value = 0.27; envio.gain.value = 0.55;
    entrada.connect(comp); entrada.connect(envio); envio.connect(sala); sala.connect(ret); ret.connect(saida);
    comp.connect(saida); saida.connect(lim); lim.connect(destino);
    return { entrada, saida };
  }

  /* Uma nota. Instrumentos que sustentam (cordas, coral, sopros) emendam pedaços da gravação
     com fade cruzado enquanto a nota estiver segurada, já que cada gravação tem só 3 segundos. */
  const XF = 0.3, INI_LOOP = 0.9;
  class Voz {
    constructor(a, dest, inst, n, t, vel, fim) {
      const cfg = INST[inst], n0 = amostraDe(inst, n), buf = BUF.get(inst + '/' + n0);
      this.ok = !!buf; if (!buf) return;
      this.a = a; this.buf = buf; this.rate = Math.pow(2, (n - n0) / 12); this.sust = cfg[3]; this.rel = cfg[6]; this.ata = cfg[5];
      this.out = a.createGain(); this.out.connect(dest);
      const pico = Math.max(0.0001, cfg[4] * Math.pow(vel / 127, 1.4) * 0.5);
      this.out.gain.setValueAtTime(0.0001, t); this.out.gain.linearRampToValueAtTime(pico, t + this.ata);
      this.fontes = []; this.fim = null; this.ate = t;
      this.seg(t, 0, false);
      if (fim != null) this.soltar(fim);
    }
    seg(t, off, fade) {
      const a = this.a, s = a.createBufferSource(), g = a.createGain();
      s.buffer = this.buf; s.playbackRate.value = this.rate; s.connect(g); g.connect(this.out);
      const real = (this.buf.duration - 0.06 - off) / this.rate; // quanto esse pedaço dura de verdade
      if (fade) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + XF); } else g.gain.value = 1;
      if (this.sust) { g.gain.setValueAtTime(1, t + real - XF); g.gain.linearRampToValueAtTime(0, t + real); }
      s.start(t, off); s.stop(t + real + 0.02);
      this.fontes.push(s); if (this.fontes.length > 4) this.fontes.shift();
      this.ate = t + real - XF;
      s.onended = () => { try { g.disconnect(); } catch {} };
    }
    // agenda os próximos pedaços até o tempo "ate"
    estender(ate) {
      if (!this.ok || !this.sust) return;
      let lim = this.fim != null ? Math.min(ate, this.fim) : ate, n = 0;
      while (this.ate < lim && n++ < 40) this.seg(this.ate, INI_LOOP, true);
    }
    soltar(t) {
      if (!this.ok || this.fim != null) return;
      t = Math.max(t, this.a.currentTime); this.fim = t;
      this.estender(t + 0.05);
      const g = this.out.gain; g.cancelScheduledValues(t); g.setTargetAtTime(0.0001, t, this.rel / 3.5);
      const fimReal = t + this.rel * 1.6;
      for (const s of this.fontes) try { s.stop(fimReal); } catch {}
      setTimeout(() => { try { this.out.disconnect(); } catch {} }, (fimReal - this.a.currentTime) * 1000 + 300);
    }
    cortar() { this.soltar(this.a.currentTime); }
  }

  /* ---------- música ---------- */
  const P = { est: null, chave: null, bus: null, camadas: {}, ult: -1, vozes: [], timer: 0, off: null, cfg: null };

  function tensaoEm(e, ms) { return (ms >= e.tsT + 1600 ? e.tensao : e.tAnt) / 100; }
  function grau(cfg, g, oit) { const md = MODOS[cfg.modo], l = md.length; const o = Math.floor(g / l), i = ((g % l) + l) % l; return cfg.raiz + md[i] + 12 * (o + oit); }
  function acorde(cfg, k) { return cfg.prog[Math.floor(k / cfg.porAcorde) % cfg.prog.length]; }
  function nivel(c, t) {
    let v = Math.max(0, Math.min(1, (t - c.de) / 0.12));
    if (c.ate != null) v *= Math.max(0, Math.min(1, (c.ate + 0.08 - t) / 0.08));
    return v;
  }
  const encaixa = (inst, n) => { const [lo, hi] = INST[inst]; while (n < lo) n += 12; while (n > hi) n -= 12; return n; };

  // gera as notas do compasso k: [instrumento, nota, início (em tempos), duração (em tempos), força, camada]
  function compasso(cfg, sem, k, t) {
    const out = [], B = cfg.comp, g0 = acorde(cfg, k), novoAcorde = k % cfg.porAcorde === 0;
    const tri = d => [0, 2, 4].map(x => g0 + x + d);
    cfg.camadas.forEach((c, ci) => {
      const lv = nivel(c, t); if (lv <= 0.01) return;
      const r = rng(sem, k, ci, CAM_ID(c.tipo)), en = 0.55 + 0.45 * t;
      const v = x => Math.round(Math.max(20, Math.min(127, x * en * (0.88 + r() * 0.2))));
      const add = (n, b, d, vel) => out.push([c.inst, encaixa(c.inst, n), b, d, v(vel), ci]);
      const durAc = B * cfg.porAcorde;
      switch (c.tipo) {
        case 'drone':
          if (!novoAcorde) break;
          add(grau(cfg, g0, c.oit), 0, durAc + 0.3, 90);
          if (c.quinta) add(grau(cfg, g0 + 4, c.oit), 0, durAc + 0.3, 70);
          if (c.cluster && t > 0.3) add(grau(cfg, g0, c.oit) + 1, 0, durAc + 0.3, 55);
          break;
        case 'pad':
          if (!novoAcorde) break;
          for (const gg of tri(0)) add(grau(cfg, gg, c.oit), 0, durAc + 0.4, 72);
          if (c.cluster) add(grau(cfg, g0, c.oit) + 1, 0, durAc + 0.4, 55);
          break;
        case 'tremolo':
          if (!novoAcorde) break;
          add(grau(cfg, g0 + 4, c.oit), 0, durAc + 0.3, 70);
          add(grau(cfg, g0 + 7, c.oit), 0, durAc + 0.3, 66);
          if (c.cluster || t > 0.85) add(grau(cfg, g0 + 7, c.oit) + 1, 0, durAc + 0.3, 60);
          break;
        case 'ostinato': {
          const pd = c.padrao, passo = B / pd.length * (B === 3 ? 1 : 1) * (pd.length > B ? 1 : 1);
          const dv = B / pd.length * 2; // em colcheias: padrão de 8 notas num compasso de 4
          pd.forEach((x, i) => {
            if (x < 0) return;
            if (t < 0.3 && i % 2 === 1 && c.de < 0.2) return; // com pouca tensão o ostinato fica pela metade
            const n = grau(cfg, g0 + [0, 2, 4][x % 3], c.oit) + (x >= 3 ? 12 : 0);
            add(n, i * dv / 2, c.curto ? dv / 2 * 0.8 : dv / 2 * 1.2, i % 4 === 0 ? 100 : 80);
          });
          void passo; break;
        }
        case 'arpejo': {
          const div = c.div || 2, n = B * div, ordem = r() < 0.5 ? [0, 1, 2, 3, 2, 1] : [0, 2, 1, 3, 1, 2];
          for (let i = 0; i < n; i++) {
            if (c.esparso && r() < c.esparso * (1 - t)) continue;
            const x = ordem[i % ordem.length], gg = x === 3 ? g0 + 7 : g0 + x * 2;
            add(grau(cfg, gg, c.oit), i / div, 2.5, i === 0 ? 92 : 70);
          }
          break;
        }
        case 'baixo':
          for (const b of c.ritmo) {
            if (c.esparso && r() < c.esparso) continue;
            const gg = b === 0 || r() < 0.6 ? g0 : g0 + 4;
            add(grau(cfg, gg, c.oit), b, c.longo ? B : 0.9, b === 0 ? 100 : 82);
          }
          break;
        case 'pulso': {
          if (c.coracao) { add(grau(cfg, g0, c.oit), 0, 1, 105); add(grau(cfg, g0, c.oit), 0.4, 1, 80); if (t > 0.85) { add(grau(cfg, g0, c.oit), 2, 1, 100); add(grau(cfg, g0, c.oit), 2.4, 1, 76); } break; }
          for (const b of c.ritmo) add(grau(cfg, g0, c.oit), b, 1, (b === 0 ? 112 : 88) * (c.leve ? 0.7 : 1));
          if (t > 0.8 && r() < 0.5) add(grau(cfg, g0, c.oit), B - 0.5, 0.5, 90);
          break;
        }
        case 'golpe':
          if (!novoAcorde && r() > 0.35) break;
          add(grau(cfg, g0, c.oit), 0, 1.4, 108);
          add(grau(cfg, g0 + 4, c.oit), 0, 1.4, 96);
          if (c.cluster) add(grau(cfg, g0, c.oit) + 1, 0, 1.4, 90);
          break;
        case 'melodia': {
          // frases de 2 compassos: a primeira "pergunta", a segunda "responde"; às vezes descansa
          const fr = Math.floor(k / 2), rf = rng(sem, fr, ci, 991), toca = rf() < (c.dens || 0.5) * (0.6 + 0.4 * t) + 0.15;
          if (!toca) break;
          const meio = k % 2;
          const ritmos = c.longa ? [[0, 2], [0, 1.5, 3], [0, 3], [0, 1, 2]] : [[0, 1, 2, 3], [0, 0.5, 1, 2, 3], [0, 1.5, 2, 3], [0, 0.5, 1, 1.5, 2, 3], [0, 2, 2.5, 3]];
          const rit = ritmos[Math.floor(rf() * ritmos.length)].filter(b => b < B);
          let gg = g0 + [0, 2, 4][Math.floor(rf() * 3)] + 7;
          for (let i = 0; i < meio * rit.length; i++) gg += [-2, -1, -1, 1, 1, 2][Math.floor(rf() * 6)];
          rit.forEach((b, i) => {
            const ult = i === rit.length - 1;
            if (ult && meio === 1) gg = g0 + 7 + (rf() < 0.5 ? 0 : 2); // termina numa nota do acorde
            else if (i) gg += [-2, -1, -1, 1, 1, 2][Math.floor(r() * 6)];
            const prox = ult ? B : rit[i + 1];
            add(grau(cfg, gg, c.oit), b, Math.max(0.4, (prox - b) * (c.longa ? 1.05 : 0.9)), ult ? 82 : 92 - i * 3);
          });
          break;
        }
      }
    });
    return out;
  }

  function camadaGain(ci) {
    const a = ctx(); if (!P.camadas[ci]) { const g = a.createGain(); g.gain.value = 0; g.connect(P.bus.entrada); P.camadas[ci] = g; }
    return P.camadas[ci];
  }
  function atualizaNiveis(t) {
    const a = ctx(); if (!a || !P.cfg) return;
    P.cfg.camadas.forEach((c, ci) => { const g = camadaGain(ci); g.gain.setTargetAtTime(c.vol * nivel(c, t), a.currentTime, 0.8); });
  }
  // relógio da mesa -> relógio do áudio (suavizado pra não pular)
  function relogio() {
    const a = ctx(), novo = a.currentTime - agoraFn() / 1000;
    if (P.off == null || Math.abs(novo - P.off) > 0.08) P.off = novo; else P.off += (novo - P.off) * 0.05;
    return P.off;
  }
  const ADIANTE = 1.4;
  function tick() {
    const a = ctx(), e = P.est; if (!a || !e || !P.bus) return;
    const cfg = P.cfg, off = relogio(), agoraMs = agoraFn(), barMs = cfg.comp * 60000 / cfg.bpm, beat = 60 / cfg.bpm;
    const tAgora = tensaoEm(e, agoraMs);
    if (P.tN !== tAgora) { P.tN = tAgora; atualizaNiveis(tAgora); }
    const ateMs = agoraMs + ADIANTE * 1000;
    let k = P.ult < 0 ? Math.max(0, Math.floor((agoraMs - e.ts) / barMs)) : P.ult + 1;
    for (; e.ts + k * barMs < ateMs; k++) {
      const ini = e.ts + k * barMs, t = tensaoEm(e, ini);
      for (const [inst, n, b, d, vel, ci] of compasso(cfg, e.semente, k, t)) {
        const quando = (ini + b * beat * 1000) / 1000 + off;
        if (quando < a.currentTime + 0.02) continue; // entrou no meio: pula o que já passou
        if (!pronto(inst)) continue;
        const v = new Voz(a, camadaGain(ci), inst, n, quando, vel, quando + d * beat);
        if (v.ok) { v.estender(quando + d * beat + 0.1); P.vozes.push(v); }
      }
      P.ult = k;
    }
    const tc = a.currentTime;
    if (P.vozes.length > 300) P.vozes = P.vozes.filter(v => v.fim == null || v.fim > tc - 3);
  }
  function parar(fade = 2) {
    const a = ctx(); clearInterval(P.timer); P.timer = 0;
    if (P.bus && a) {
      const b = P.bus, vs = P.vozes, t = a.currentTime;
      b.saida.gain.setTargetAtTime(0.0001, t, fade / 4);
      setTimeout(() => { for (const v of vs) try { v.cortar(); } catch {} try { b.saida.disconnect(); } catch {} }, fade * 1000 + 300);
    }
    P.bus = null; P.camadas = {}; P.vozes = []; P.ult = -1; P.tN = null; P.chave = null; P.cfg = null;
  }
  // chamado sempre que a mesa muda
  function estado(e) {
    const a = ctx();
    const ligado = !!(e && CLIMAS[e.clima] && ligadoFn());
    const chave = ligado ? e.clima + ':' + e.semente + ':' + e.ts : null;
    if (chave !== P.chave) {
      if (P.chave) parar(e && ligado ? 2.5 : 1.5);
      if (!ligado || !a) { P.est = null; return; }
      P.chave = chave; P.est = e; P.cfg = CLIMAS[e.clima];
      const insts = [...new Set(P.cfg.camadas.map(c => c.inst))];
      Promise.all(insts.map(carregaInst));
      P.bus = novoBus(saidaFn('mus'), P.cfg.ganho || 1);
      if (!P.bus) { P.chave = null; return; }
      P.timer = setInterval(tick, 90); tick();
    } else if (ligado) { P.est = e; }
  }
  // a cada mudança só de tensão o estado novo chega aqui também (mesma chave)

  /* ---------- tocar ao vivo (teclado MIDI ou do PC) ---------- */
  const VIVO = { bus: null, vozes: new Map(), remotas: new Map() };
  function busVivo() {
    if (!VIVO.bus) { VIVO.bus = novoBus(saidaFn('mus')); }
    return VIVO.bus;
  }
  // devolve a nota "corrigida" pra escala do clima que está tocando
  function naEscala(n) {
    const cfg = P.cfg; if (!cfg) return n;
    const md = MODOS[cfg.modo], rel = ((n - cfg.raiz) % 12 + 12) % 12;
    if (md.includes(rel)) return n;
    return md.includes((rel + 11) % 12) ? n - 1 : n + 1;
  }
  function notaOn(chave, inst, n, vel, vol = 1) {
    const a = ctx(); if (!a || !INST[inst]) return;
    notaOff(chave);
    if (!pronto(inst)) { carregaInst(inst); return; }
    const b = busVivo(); if (!b) return;
    const g = a.createGain(); g.gain.value = vol; g.connect(b.entrada);
    const v = new Voz(a, g, inst, Math.max(0, Math.min(127, n)), a.currentTime + 0.005, vel, null);
    if (!v.ok) return;
    v.estender(a.currentTime + 1.2);
    v.g = g; v.criada = Date.now();
    VIVO.vozes.set(chave, v);
  }
  function notaOff(chave) {
    const v = VIVO.vozes.get(chave); if (!v) return;
    VIVO.vozes.delete(chave); v.soltar(v.a.currentTime);
    setTimeout(() => { try { v.g.disconnect(); } catch {} }, 4000);
  }
  // mantém as notas seguradas soando e solta as esquecidas (se a mensagem de soltar se perder)
  setInterval(() => {
    const a = ctx(); if (!a) return;
    for (const [k, v] of VIVO.vozes) { if (Date.now() - v.criada > 30000) notaOff(k); else v.estender(a.currentTime + 1.2); }
  }, 300);
  function tudoOff(prefixo = '') { for (const k of [...VIVO.vozes.keys()]) if (k.startsWith(prefixo)) notaOff(k); }

  /* ---------- arquivos MIDI na trilha ----------
     O mestre sobe um .mid; cada aparelho baixa o arquivo, lê as notas e toca com os instrumentos
     gravados, todos a partir da mesma hora (a do servidor), igual às músicas normais. */
  const PECAS = new Map(); // url -> Promise<peça>
  const MP = { chave: null, est: null, peca: null, bus: null, timer: 0, cursor: 0 };
  const PAUSA_LOOP = 1.5;
  let RUIDO = null;
  function tambor(a, dest, tipo, t, vel) {
    const v = vel / 127, g = a.createGain(); g.connect(dest);
    if (tipo === 'bumbo') {
      const o = a.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(0.9 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35); o.connect(g); o.start(t); o.stop(t + 0.4); return;
    }
    if (!RUIDO) { RUIDO = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = RUIDO.getChannelData(0), r = rng(5); for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; }
    const s = a.createBufferSource(), f = a.createBiquadFilter(), d = tipo === 'chimbal' ? 0.05 : 0.18; s.buffer = RUIDO;
    f.type = tipo === 'chimbal' ? 'highpass' : 'bandpass'; f.frequency.value = tipo === 'chimbal' ? 7000 : 1800; f.Q.value = 0.8;
    g.gain.setValueAtTime((tipo === 'chimbal' ? 0.2 : 0.5) * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    s.connect(f); f.connect(g); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.02);
  }
  function pecaDe(url) {
    if (!PECAS.has(url)) PECAS.set(url, fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => LER_MIDI.ler(b)));
    return PECAS.get(url);
  }
  // est: { url, ts (hora do servidor em que começou), loop, vol } ou null
  function midi(est) {
    const ligado = !!(est && est.url && ligadoFn() && typeof LER_MIDI !== 'undefined');
    const chave = ligado ? est.url + '|' + est.ts : null;
    if (MP.bus) MP.bus.saida.gain.setTargetAtTime(5.5 * 0.55 * (ligado ? (est.vol == null ? 1 : est.vol) : 0), ctx() ? ctx().currentTime : 0, 0.2);
    if (chave === MP.chave) { MP.est = est; return; }
    clearInterval(MP.timer); MP.timer = 0;
    if (MP.bus) { const b = MP.bus, a = ctx(); b.saida.gain.setTargetAtTime(0.0001, a.currentTime, 0.3); setTimeout(() => { try { b.saida.disconnect(); } catch {} }, 2500); MP.bus = null; }
    MP.chave = chave; MP.est = est; MP.peca = null;
    if (!ligado) return;
    pecaDe(est.url).then(async peca => {
      if (MP.chave !== chave) return;
      await Promise.all(peca.insts.map(carregaInst));
      if (MP.chave !== chave) return;
      const a = ctx(); if (!a) return;
      MP.peca = peca; MP.bus = novoBus(saidaFn('mus'), 0.55 * (est.vol == null ? 1 : est.vol));
      MP.cursor = Math.max(0, (agoraFn() - est.ts) / 1000);
      MP.timer = setInterval(tickMidi, 100); tickMidi();
    }).catch(() => { PECAS.delete(est.url); });
  }
  function tickMidi() {
    const a = ctx(), e = MP.est, p = MP.peca; if (!a || !e || !p || !MP.bus) return;
    const off = relogio(), ate = (agoraFn() - e.ts) / 1000 + 1.2, ciclo = p.dur + PAUSA_LOOP, ns = p.notas;
    if (!e.loop && MP.cursor >= p.dur) return;
    let ini = MP.cursor;
    while (ini < ate) {
      const volta = Math.floor(ini / ciclo), base = volta * ciclo, fim = Math.min(ate, base + ciclo);
      if (!e.loop && volta > 0) break;
      // primeira nota a partir de "ini" nesta volta (busca binária)
      let lo = 0, hi = ns.length; const alvo = ini - base;
      while (lo < hi) { const m = (lo + hi) >> 1; if (ns[m].t < alvo) lo = m + 1; else hi = m; }
      for (let i = lo; i < ns.length && base + ns[i].t < fim; i++) {
        const x = ns[i], quando = e.ts / 1000 + base + x.t + off;
        if (quando < a.currentTime + 0.01) continue;
        if (x.inst.startsWith('bateria:')) { tambor(a, MP.bus.entrada, x.inst.slice(8), quando, x.vel); continue; }
        if (!pronto(x.inst)) continue;
        const v = new Voz(a, MP.bus.entrada, x.inst, encaixaMidi(x.inst, x.n), quando, x.vel, quando + x.dur);
        if (v.ok) v.estender(quando + x.dur + 0.1);
      }
      ini = fim;
    }
    MP.cursor = ate;
  }
  // notas fora do alcance da gravação viram a mesma nota numa oitava que existe
  const encaixaMidi = (inst, n) => { const [lo, hi] = INST[inst]; while (n < lo - 6) n += 12; while (n > hi + 6) n -= 12; return n; };

  return {
    init, estado, midi, pecaDe, carregaInst, nomeInst, notaOn, notaOff, tudoOff, naEscala,
    INST, CLIMAS, ORDEM, MODOS,
    tocando: () => P.cfg ? { clima: P.est.clima, ...P.cfg } : null,
    _compasso: compasso, _grau: grau
  };
})();
if (typeof module !== 'undefined') module.exports = TRILHA;
