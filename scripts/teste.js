// Teste rápido do servidor: liga numa porta livre, cria uma mesa e mexe na trilha viva.
// Uso: node scripts/teste.js
process.env.DADOS_DIR = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'mv-'));
const srv = require('../server.js');
const T = require('../public/trilha.js');
const assert = require('assert');
(async () => {
  const porta = await srv.iniciar(3900, { quieto: true });
  const B = 'http://localhost:' + porta;
  const acao = async b => { const r = await fetch(B + '/api/acao', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); const j = await r.json(); if (!r.ok) throw new Error(j.erro); return j; };
  const eu = { id: 'utesteci01', chave: 'k'.repeat(20) };
  const { code, chaveMestre } = await acao({ tipo: 'mesa.criar', ...eu, dados: { nome: 'CI' } });
  const m = d => acao({ ...eu, mesa: code, mestre: chaveMestre, ...d });
  await m({ tipo: 'proc.set', dados: { clima: 'nordico', tensao: 50 } });
  await m({ tipo: 'proc.set', dados: { tensao: 90 } });
  await m({ tipo: 'midi', dados: { inst: 'cello', ev: [[1, 60, 100, 0], [0, 60, 0, 300]] } });
  await assert.rejects(() => acao({ tipo: 'proc.set', id: 'uoutro0001', chave: 'z'.repeat(20), mesa: code, dados: { clima: 'horror' } }));
  const rede = await (await fetch(B + '/api/rede')).json();
  assert.strictEqual(rede.porta, porta);
  for (const k of T.ORDEM) for (const t of [0, 0.5, 1]) for (let c = 0; c < 8; c++) for (const e of T._compasso(T.CLIMAS[k], 7, c, t)) {
    const [lo, hi] = T.INST[e[0]];
    assert(e[1] >= lo && e[1] <= hi && e[3] > 0, k + ' nota fora: ' + e);
  }
  const fs = require('fs');
  for (const inst of Object.keys(T.INST)) assert(fs.existsSync(require('path').join(__dirname, '..', 'public', 'sons', inst, T.INST[inst][0] + '.mp3')), 'falta som de ' + inst);
  console.log('tudo certo: mesa ' + code + ' na porta ' + porta);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
