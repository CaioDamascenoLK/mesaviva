'use strict';
/* Mesa Viva: lê arquivos MIDI (.mid) pra trilha tocar com os instrumentos gravados.
   (O mesmo leitor da Orquestra Viva, com os instrumentos trocados pelos que a Mesa Viva tem.) */
const LER_MIDI = (() => {
  // programa General MIDI (0 a 127) -> instrumento que a gente tem
  const GM = [];
  const faixa = (de, ate, inst) => { for (let i = de; i <= ate; i++) GM[i] = inst; };
  faixa(0, 7, 'acoustic_grand_piano'); GM[4] = GM[5] = 'electric_piano_1'; GM[6] = 'harpsichord'; GM[7] = 'harpsichord';
  Object.assign(GM, { 8: 'celesta', 9: 'glockenspiel', 10: 'music_box', 11: 'vibraphone', 12: 'marimba', 13: 'xylophone', 14: 'tubular_bells', 15: 'dulcimer' });
  faixa(16, 23, 'church_organ');
  faixa(24, 31, 'electric_guitar_clean'); GM[24] = 'acoustic_guitar_nylon'; GM[25] = 'acoustic_guitar_steel';
  faixa(32, 39, 'electric_bass_finger'); GM[32] = 'acoustic_bass'; GM[38] = GM[39] = 'synth_bass_1';
  Object.assign(GM, { 40: 'violin', 41: 'viola', 42: 'cello', 43: 'contrabass', 44: 'tremolo_strings', 45: 'pizzicato_strings', 46: 'orchestral_harp', 47: 'timpani' });
  Object.assign(GM, { 48: 'string_ensemble_1', 49: 'string_ensemble_2', 50: 'synth_strings_1', 51: 'synth_strings_1', 52: 'choir_aahs', 53: 'voice_oohs', 54: 'synth_choir', 55: 'orchestra_hit' });
  Object.assign(GM, { 56: 'trumpet', 57: 'trombone', 58: 'tuba', 59: 'muted_trumpet', 60: 'french_horn', 61: 'brass_section', 62: 'brass_section', 63: 'brass_section' });
  Object.assign(GM, { 64: 'oboe', 65: 'clarinet', 66: 'english_horn', 67: 'bassoon', 68: 'oboe', 69: 'english_horn', 70: 'bassoon', 71: 'clarinet' });
  Object.assign(GM, { 72: 'piccolo', 73: 'flute', 74: 'recorder', 75: 'pan_flute', 76: 'pan_flute', 77: 'shakuhachi', 78: 'whistle', 79: 'ocarina' });
  faixa(80, 87, 'lead_2_sawtooth'); GM[80] = 'lead_1_square';
  Object.assign(GM, { 88: 'pad_1_new_age', 89: 'pad_2_warm', 90: 'pad_3_polysynth', 91: 'pad_4_choir', 92: 'pad_2_warm', 93: 'pad_3_polysynth', 94: 'pad_7_halo', 95: 'pad_8_sweep' });
  faixa(96, 103, 'pad_7_halo'); GM[98] = 'fx_3_crystal'; GM[99] = 'fx_4_atmosphere';
  Object.assign(GM, { 104: 'sitar', 105: 'acoustic_guitar_steel', 106: 'shamisen', 107: 'koto', 108: 'kalimba', 109: 'bagpipe', 110: 'fiddle', 111: 'oboe' });
  Object.assign(GM, { 112: 'glockenspiel', 113: 'woodblock', 114: 'steel_drums', 115: 'woodblock', 116: 'taiko_drum', 117: 'melodic_tom', 118: 'melodic_tom', 119: 'reverse_cymbal' });
  // bateria (canal 10): nota GM -> nosso som
  let tamborDe = function (n) {
    if (n === 35 || n === 36) return ['bateria:bumbo', 0];
    if (n === 37 || n === 38 || n === 39 || n === 40) return ['bateria:caixa', 0];
    if (n === 42 || n === 44 || n === 46 || n === 49 || n === 51 || n === 52 || n === 53 || n === 55 || n === 57 || n === 59) return ['bateria:chimbal', 0];
    if (n >= 41 && n <= 50) return ['melodic_tom', 40 + (n - 41) * 2];
    if (n === 47 || n === 48) return ['melodic_tom', 56];
    if (n >= 60 && n <= 66) return ['taiko_drum', 36 + (n - 60) * 3];
    if (n === 76 || n === 77) return ['woodblock', n === 76 ? 72 : 66];
    return null;
  };

  /* ---------- ler ---------- */
  function ler(buf) {
    const d = new DataView(buf instanceof ArrayBuffer ? buf : buf.buffer);
    let p = 0;
    const u32 = () => { const v = d.getUint32(p); p += 4; return v; }, u16 = () => { const v = d.getUint16(p); p += 2; return v; };
    const txt = n => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(d.getUint8(p + i)); p += n; return s; };
    if (txt(4) !== 'MThd') throw new Error('Isso não é um arquivo MIDI.');
    const hl = u32(), fmt = u16(), ntr = u16(), div = u16(); p += hl - 6;
    if (div & 0x8000) throw new Error('Esse MIDI usa tempo SMPTE, que ainda não sei ler.');
    const eventos = []; let nome = '';
    for (let tr = 0; tr < ntr && p < d.byteLength; tr++) {
      const id = txt(4), len = u32(), fim = p + len;
      if (id !== 'MTrk') { p = fim; continue; }
      let tick = 0, status = 0;
      const vlq = () => { let v = 0, b; do { b = d.getUint8(p++); v = (v << 7) | (b & 0x7f); } while (b & 0x80); return v; };
      while (p < fim) {
        tick += vlq();
        let b = d.getUint8(p);
        if (b & 0x80) { status = b; p++; } else if (!status) { p++; continue; }
        const tipo = status & 0xf0, ch = status & 0x0f;
        if (status === 0xff) {
          const mt = d.getUint8(p++), ml = vlq();
          if (mt === 0x51 && ml === 3) eventos.push({ tick, tr, k: 'tempo', us: (d.getUint8(p) << 16) | (d.getUint8(p + 1) << 8) | d.getUint8(p + 2) });
          if (mt === 0x03 && !nome && tr === 0) { nome = new TextDecoder('latin1').decode(new Uint8Array(d.buffer, d.byteOffset + p, ml)).trim(); }
          if (mt === 0x2f) { p += ml; break; }
          p += ml; status = 0;
        } else if (status === 0xf0 || status === 0xf7) { const l = vlq(); p += l; status = 0; } // (p += vlq() leria o p antigo)
        else if (tipo === 0x90 || tipo === 0x80) { const n = d.getUint8(p++), v = d.getUint8(p++); eventos.push({ tick, tr, k: tipo === 0x90 && v > 0 ? 'on' : 'off', ch, n, v }); }
        else if (tipo === 0xc0) { eventos.push({ tick, tr, k: 'prog', ch, prog: d.getUint8(p++) }); }
        else if (tipo === 0xb0) { const c = d.getUint8(p++), v = d.getUint8(p++); if (c === 64) eventos.push({ tick, tr, k: 'pedal', ch, on: v >= 64 }); else if (c === 7) eventos.push({ tick, tr, k: 'vol', ch, v }); }
        else if (tipo === 0xd0) p += 1;
        else p += 2; // a0, e0
      }
      p = fim;
    }
    // ordena (formato 1 mistura trilhas) e converte ticks em segundos seguindo as mudanças de tempo
    eventos.sort((a, b) => a.tick - b.tick || (a.k === 'tempo' ? -1 : 0) - (b.k === 'tempo' ? -1 : 0) || (a.k === 'off' ? -1 : 0) - (b.k === 'off' ? -1 : 0));
    let us = 500000, ultTick = 0, seg = 0, bpm0 = null;
    const prog = new Array(16).fill(0), vol = new Array(16).fill(100), pedal = new Array(16).fill(false), abertas = new Map(), seguras = new Map(), notas = [];
    const fecha = (key, t) => { const x = abertas.get(key); if (!x) return; abertas.delete(key); x.dur = Math.max(0.03, t - x.t); };
    for (const e of eventos) {
      seg += (e.tick - ultTick) * us / 1e6 / div; ultTick = e.tick;
      if (e.k === 'tempo') { us = e.us; if (bpm0 == null) bpm0 = 60e6 / us; continue; }
      if (e.k === 'prog') { prog[e.ch] = e.prog; continue; }
      if (e.k === 'vol') { vol[e.ch] = e.v; continue; }
      if (e.k === 'pedal') { pedal[e.ch] = e.on; if (!e.on) { for (const [key, ch] of seguras) if (ch === e.ch) { fecha(key, seg); seguras.delete(key); } } continue; }
      const key = e.ch + ':' + e.n;
      if (e.k === 'on') {
        fecha(key, seg); seguras.delete(key);
        let inst, n = e.n;
        if (e.ch === 9) { const t = tamborDe(e.n); if (!t) continue; [inst, n] = t; }
        else inst = GM[prog[e.ch]];
        if (!inst) continue;
        const x = { t: seg, dur: 0.5, n, vel: Math.round(e.v * Math.min(1, vol[e.ch] / 100 + 0.1)), inst, ch: e.ch, prog: e.ch === 9 ? -1 : prog[e.ch] };
        notas.push(x); if (!inst.startsWith('bateria:')) abertas.set(key, x);
      } else if (pedal[e.ch]) seguras.set(key, e.ch);
      else fecha(key, seg);
    }
    for (const k of abertas.keys()) fecha(k, seg);
    const dur = notas.reduce((m, x) => Math.max(m, x.t + x.dur), 0);
    const insts = [...new Set(notas.map(x => x.inst).filter(i => !i.startsWith('bateria:')))];
    return { nome, notas, dur, insts, bpm: Math.round(bpm0 || 120), formato: fmt };
  }

  // a Mesa Viva tem menos instrumentos: troca pelo parente mais próximo
  const PARA_MV = {
    electric_piano_1: 'acoustic_grand_piano', harpsichord: 'acoustic_grand_piano', glockenspiel: 'celesta', vibraphone: 'celesta', marimba: 'celesta',
    xylophone: 'celesta', tubular_bells: 'celesta', dulcimer: 'orchestral_harp', electric_guitar_clean: 'acoustic_guitar_nylon', acoustic_guitar_steel: 'acoustic_guitar_nylon',
    acoustic_bass: 'contrabass', electric_bass_finger: 'contrabass', synth_bass_1: 'contrabass', string_ensemble_2: 'string_ensemble_1', synth_strings_1: 'string_ensemble_1',
    synth_choir: 'choir_aahs', orchestra_hit: 'string_ensemble_1', trumpet: 'french_horn', tuba: 'trombone', muted_trumpet: 'french_horn', brass_section: 'french_horn',
    english_horn: 'oboe', clarinet: 'oboe', bassoon: 'cello', piccolo: 'flute', recorder: 'flute', pan_flute: 'flute', shakuhachi: 'flute', whistle: 'flute', ocarina: 'flute',
    lead_1_square: 'violin', lead_2_sawtooth: 'violin', pad_1_new_age: 'pad_2_warm', pad_3_polysynth: 'pad_2_warm', pad_4_choir: 'voice_oohs', pad_7_halo: 'pad_2_warm',
    pad_8_sweep: 'pad_2_warm', fx_3_crystal: 'celesta', fx_4_atmosphere: 'pad_2_warm', sitar: 'acoustic_guitar_nylon', shamisen: 'acoustic_guitar_nylon', koto: 'orchestral_harp',
    kalimba: 'music_box', bagpipe: 'oboe', woodblock: null, steel_drums: 'celesta', melodic_tom: 'taiko_drum', reverse_cymbal: null
  };
  for (let i = 0; i < 128; i++) if (GM[i] in PARA_MV) GM[i] = PARA_MV[GM[i]];
  const tamborOrig = tamborDe;
  tamborDe = n => { const t = tamborOrig(n); if (!t) return null; if (t[0] === 'melodic_tom') return ['taiko_drum', 40 + (t[1] - 40) / 2 | 0]; if (t[0] === 'woodblock') return null; return t; };

  return { ler, GM };
})();
