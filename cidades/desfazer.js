// Desfazer só a última ação do jogador. Volta o que ela mudou (casas, obras, túneis, bairro, tecnologia) e o dinheiro dela; o tempo, os impostos e as notícias seguem. Sem tela.
(function () {
'use strict';
if (typeof require === 'function' && !globalThis.Sim) require('./sim.js');
const S = globalThis.Sim, FICHAS = ['tuneis', 'obras', 'abertos', 'reforma', 'tec'], CONTAS = ['caixa', 'saber'], PRAZO = 12;   // meses de jogo
const foto = e => ({ mapa: S.CAMPOS.map(c => e[c].slice()), fichas: FICHAS.map(c => JSON.stringify(e[c])), contas: CONTAS.map(c => e[c]), relevo: { ...e.relevo } });
// Compara com a foto tirada antes. Nada mudou: devolve null.
function guarda(e, f, nome) {
  const casas = new Map(), fichas = FICHAS.map((c, i) => [c, f.fichas[i]]).filter(([c, t]) => JSON.stringify(e[c]) !== t), contas = CONTAS.map((c, i) => [c, f.contas[i] - e[c]]), l = Object.keys(e.relevo), relevo = l.length !== Object.keys(f.relevo).length || l.some(q => e.relevo[q] !== f.relevo[q]) ? f.relevo : null;
  f.mapa.forEach((v, i) => { const a = e[S.CAMPOS[i]]; for (let k = 0; k < v.length; k++) if (a[k] !== v[k]) casas.set(k, null); });
  for (const k of casas.keys()) casas.set(k, f.mapa.map(v => v[k]));      // a casa volta inteira, mesmo que um prédio tenha subido nela depois
  return casas.size || fichas.length || relevo ? { e, nome, mes: e.mes, casas, fichas, contas, relevo } : null;
}
const vale = (e, q) => !!q && q.e === e && !e.fim && e.mes - q.mes <= PRAZO;
function desfaz(e, q) {
  if (!q || q.e !== e || e.fim) return false;
  for (const [k, v] of q.casas) S.CAMPOS.forEach((c, i) => { e[c][k] = v[i]; }); for (const [c, t] of q.fichas) e[c] = JSON.parse(t); for (const [c, v] of q.contas) e[c] += v;
  if (q.relevo) { e.relevo = q.relevo; S.refazTerreno(e); } S.recalcular(e); return true;
}
globalThis.Desfazer = { foto, guarda, vale, desfaz, PRAZO };
if (typeof module !== 'undefined') module.exports = globalThis.Desfazer;
})();
