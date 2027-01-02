// Viagens casa-trabalho, lotação das ruas e linhas de transporte. Sem tela; chamado pela simulação a cada conta.
(function () {
'use strict';
if (typeof require === 'function' && !globalThis.Tec) require('./tecnologia.js');
const Tec = globalThis.Tec;
// passo: distância máxima entre paradas da mesma linha; anda: quanto o povo caminha até a parada; parte: quem troca a rua pela linha.
const LINHAS = [null,
  { id: 'bonde', nome: 'Bonde', ano: 1900, custo: 250, manut: 3, cap: 350, passo: 20, anda: 6, parte: 0.35, valor: 0.03 },
  { id: 'onibus', nome: 'Ônibus', ano: 1930, custo: 350, manut: 5, cap: 700, passo: 25, anda: 7, parte: 0.45, valor: 0.03 },
  { id: 'metro', nome: 'Metrô', ano: 1980, custo: 4000, manut: 30, cap: 4000, passo: 35, anda: 10, parte: 0.65, valor: 0.1 }];
const CAP = [0, 500, 1600], TARIFA = 0.008, PE = 10, BLOCO = 12, POLOS = 16, CHEIA = 0.8, PARADA = 1.1;   // PE: viagem curta assim é feita a pé

// Quanto cabe, já com as tecnologias da cidade.
const capRua = (e, tipo) => CAP[tipo] * (tipo === 1 && Tec.tem(e, 'asfalto') ? 1.25 : 1) * (Tec.tem(e, 'sinal') ? 1.2 : 1);
const capLinha = (e, tipo) => LINHAS[tipo].cap * (tipo === 1 && Tec.tem(e, 'trilho') ? 1.5 : tipo === 3 && Tec.tem(e, 'trem') ? 1.4 : 1);

function calcular(e, acesso, usa, t, vivo) {
  const n = e.n, id = new Int32Array(t).fill(-1), ruas = [];
  for (const k of vivo) if (e.rua[k]) { id[k] = ruas.length; ruas.push(k); }
  const m = ruas.length, lot = new Float32Array(t), preso = new Float32Array(t), semRota = new Uint8Array(t), perto = new Uint8Array(t);
  const r = { lot, preso, semRota, perto, linhas: [], paradas: new Map(), passageiros: 0, lugares: 0, nPontos: [0, 0, 0, 0], viagens: 0, cheias: 0, paradasRua: 0, pior: -1 };
  if (!m) return r;
  // vizinhos de cada rua, com túneis
  const ini = new Int32Array(m + 1), viz = [], peso = [], mar = [], extra = new Map();
  for (const u of e.tuneis) for (const [a, b] of [[u.a, u.b], [u.b, u.a]]) { if (!extra.has(a)) extra.set(a, []); extra.get(a).push([b, u.p === 2 ? u.c + 15 : u.c, u.p === 2]); }   // barca: conta a espera
  for (let i = 0; i < m; i++) {
    const k = ruas[i], x = k % n, liga = (q, c, barca) => { if (id[q] >= 0) { viz.push(id[q]); peso.push(c); mar.push(!!barca); } };
    if (x > 0) liga(k - 1, 0); if (x < n - 1) liga(k + 1, 0); if (k >= n) liga(k - n, 0); if (k < t - n) liga(k + n, 0);
    for (const [q, c, barca] of extra.get(k) || []) liga(q, c, barca);
    ini[i + 1] = viz.length;
  }
  const W = new Float64Array(m), J = new Float64Array(m);
  for (const k of vivo) if (e.nivel[k] && acesso[k] >= 0) { const i = id[acesso[k]]; if (e.zona[k] === 1) W[i] += usa(k) * 0.5; else J[i] += usa(k); }
  const comp = new Int32Array(m).fill(-1), cW = [], cJ = [];
  for (let s = 0; s < m; s++) if (comp[s] < 0) {
    const c = cW.length, f = [s]; comp[s] = c; cW.push(0); cJ.push(0);
    for (const i of f) { cW[c] += W[i]; cJ[c] += J[i]; for (let q = ini[i]; q < ini[i + 1]; q++) if (comp[viz[q]] < 0) { comp[viz[q]] = c; f.push(viz[q]); } }
  }

  // ---- linhas: cada parada se liga às vizinhas do mesmo tipo ----
  const P = []; for (let i = 0; i < m; i++) { const q = e.ponto[ruas[i]]; if (q && !e.greve) { P.push({ i, k: ruas[i], tipo: q }); r.nPontos[q]++; } }
  const pai = P.map((_, i) => i), raiz = a => { while (pai[a] !== a) a = pai[a]; return a; }, junta = (a, b) => { a = raiz(a); b = raiz(b); if (a === b) return false; pai[Math.max(a, b)] = Math.min(a, b); return true; };
  const cob = [null];                                 // por tipo: parada que atende cada rua
  for (let tipo = 1; tipo <= 3; tipo++) {
    const L = LINHAS[tipo], dono = new Int32Array(m).fill(-1), d = new Int16Array(m), veio = new Int32Array(m).fill(-1), f = [], c = new Int32Array(m).fill(-1); cob.push(c);
    if (!r.nPontos[tipo]) continue;
    P.forEach((p, j) => { if (p.tipo === tipo) { dono[p.i] = j; f.push(p.i); } });
    const elos = new Map();
    for (const i of f) {
      if (d[i] <= L.anda) c[i] = dono[i];
      for (let q = ini[i]; q < ini[i + 1]; q++) {
        const v = viz[q]; if (mar[q]) continue;          // bonde, ônibus e quem anda a pé não atravessam de barca
        if (dono[v] < 0) { if (d[i] < Math.max(L.anda, tipo === 3 ? 0 : L.passo)) { dono[v] = dono[i]; d[v] = d[i] + 1; veio[v] = i; f.push(v); } }
        else if (dono[v] !== dono[i] && tipo < 3) { const a = Math.min(dono[i], dono[v]), b = Math.max(dono[i], dono[v]), s = d[i] + d[v] + 1, h = a * P.length + b, x = elos.get(h); if (s <= L.passo && (!x || s < x.s)) elos.set(h, { a, b, s, i, v }); }
      }
    }
    if (tipo === 3) {                                  // metrô vai por baixo: só importa a distância em linha reta
      const E = P.map((p, j) => j).filter(j => P[j].tipo === 3);
      for (let x = 0; x < E.length; x++) for (let y = x + 1; y < E.length; y++) { const a = P[E[x]].k, b = P[E[y]].k, s = Math.hypot(a % n - b % n, (a / n | 0) - (b / n | 0)); if (s <= L.passo) elos.set(E[x] * P.length + E[y], { a: E[x], b: E[y], s }); }
    }
    for (const x of [...elos.values()].sort((p, q) => p.s - q.s || p.a - q.a || p.b - q.b)) if (junta(x.a, x.b)) {
      if (tipo === 3) { r.linhas.push({ tipo, casas: [P[x.a].k, P[x.b].k] }); continue; }
      const volta = i => { const l = []; for (; i >= 0; i = veio[i]) l.push(ruas[i]); return l; }; r.linhas.push({ tipo, casas: volta(x.i).reverse().concat(volta(x.v)) });
    }
  }
  // baldeação: parada de um tipo dentro da área a pé de outro
  P.forEach((p, j) => { for (let tipo = 1; tipo <= 3; tipo++) if (tipo !== p.tipo && cob[tipo][p.i] >= 0) junta(j, cob[tipo][p.i]); });
  const G = new Map(); P.forEach((p, j) => { const g = raiz(j); if (!G.has(g)) G.set(g, { n: 0, cap: 0, quer: 0, J: 0, usa: 1 }); const q = G.get(g); q.n++; q.cap += capLinha(e, p.tipo); });
  const grupo = (i, tipo) => { const j = cob[tipo][i]; if (j < 0) return -1; const g = raiz(j); return G.get(g).n > 1 ? g : -1; };
  P.forEach((p, j) => { const q = G.get(raiz(j)); r.paradas.set(p.k, q.n); if (q.n > 1) r.lugares += capLinha(e, p.tipo); });
  const meu = new Int32Array(m).fill(-1), parte = new Float32Array(m);
  if (P.length) for (let i = 0; i < m; i++) for (let tipo = 1; tipo <= 3; tipo++) { const g = grupo(i, tipo); if (g >= 0) { meu[i] = g; parte[i] = LINHAS[tipo].parte; perto[ruas[i]] = tipo; } }
  if (P.length) for (let i = 0; i < m; i++) if (J[i]) for (const g of new Set([1, 2, 3].map(q => grupo(i, q)))) if (g >= 0) G.get(g).J += J[i];

  // ---- polos de emprego: quadrados de 12 x 12 casas em cada malha de ruas ----
  const H = new Map();
  for (let i = 0; i < m; i++) if (J[i]) { const k = ruas[i], h = comp[i] * 4096 + (k / n / BLOCO | 0) * 64 + (k % n / BLOCO | 0); if (!H.has(h)) H.set(h, { h, j: 0, l: [], c: comp[i], g: new Map() }); const q = H.get(h); q.j += J[i]; q.l.push(i); if (P.length) for (const g of new Set([1, 2, 3].map(z => grupo(i, z)))) if (g >= 0) q.g.set(g, (q.g.get(g) || 0) + J[i]); }
  const polos = [...H.values()].sort((a, b) => b.j - a.j || a.h - b.h).slice(0, POLOS), K = polos.length;
  const fluxo = new Float64Array(m), cabe = [0, capRua(e, 1), capRua(e, 2)], cap = Float64Array.from(ruas, k => cabe[e.rua[k]]), rapida = Uint8Array.from(ruas, k => e.rua[k] === 2 ? 1 : 2);
  // caminho mais rápido de todas as ruas até um polo; rua cheia conta como mais longa
  const caminho = (polo, pais, dist, aPasso) => {
    dist.fill(1e9); pais.fill(-1); const baldes = [polo.l.slice()], ordem = []; for (const i of polo.l) dist[i] = 0;
    for (let d = 0; d < baldes.length; d++) { const b = baldes[d]; if (!b) continue; for (const i of b) {
      if (dist[i] !== d || i < 0 || feito[i] === vez) continue; feito[i] = vez; ordem.push(i);
      const aqui = aPasso ? 2 : rapida[i] + Math.min(8, Math.floor(4 * fluxo[i] / cap[i]));
      for (let q = ini[i]; q < ini[i + 1]; q++) { const v = viz[q], x = d + aqui + peso[q]; if (x < dist[v]) { dist[v] = x; pais[v] = i; (baldes[x] || (baldes[x] = [])).push(v); } }
    } }
    return ordem;
  };
  const feito = new Int32Array(m); let vez = 0;
  const D = polos.map(p => { vez++; const d = new Float64Array(m); caminho(p, new Int32Array(m), d, true); return d; });
  const vai = polos.map(() => new Float64Array(m));
  for (let i = 0; i < m; i++) {
    if (!W[i]) continue; const c = comp[i], g = meu[i];
    if (!cJ[c]) { const q = g >= 0 ? G.get(g) : null; if (q && q.J) { q.quer += W[i] * parte[i]; r.viagens += W[i]; } else semRota[ruas[i]] = 1; continue; }
    const T = W[i] * Math.min(1, cJ[c] / cW[c]); let s = 0; r.viagens += T;
    for (let h = 0; h < K; h++) if (polos[h].c === c) s += polos[h].j / (1 + D[h][i] / 40) ** 2;
    if (s) for (let h = 0; h < K; h++) if (polos[h].c === c && D[h][i] > PE) { const a = T * polos[h].j / (1 + D[h][i] / 40) ** 2 / s; vai[h][i] = a; if (g >= 0) G.get(g).quer += a * parte[i] * (polos[h].g.get(g) || 0) / polos[h].j; }
  }
  for (const q of G.values()) { q.usa = q.quer ? Math.min(1, q.cap / q.quer) : 0; r.passageiros += q.quer * q.usa; }
  const rodadas = [];
  for (let volta = 0; volta < 2; volta++) for (let h = 0; h < K; h++) {
    vez++; const pais = new Int32Array(m), d = new Float64Array(m), ordem = caminho(polos[h], pais, d), soma = new Float64Array(m);
    for (let q = ordem.length - 1; q >= 0; q--) {
      const i = ordem[q]; let a = vai[h][i] / 2; if (a && meu[i] >= 0) a *= 1 - parte[i] * G.get(meu[i]).usa * (polos[h].g.get(meu[i]) || 0) / polos[h].j;
      soma[i] += a; if (pais[i] >= 0) soma[pais[i]] += soma[i];
    }
    for (const i of ordem) fluxo[i] += soma[i];
    rodadas.push([h, pais, ordem]);
  }
  let maior = 0;
  for (let i = 0; i < m; i++) { const v = fluxo[i] / cap[i]; lot[ruas[i]] = v; if (v > PARADA) r.paradasRua++; else if (v > CHEIA) r.cheias++; if (v > maior) { maior = v; r.pior = ruas[i]; } }
  // parte dos trabalhadores de cada rua que pega pelo menos 3 casas paradas no caminho
  const conta = new Int16Array(m);
  if (maior > PARADA) for (const [h, pais, ordem] of rodadas) for (const i of ordem) {
    conta[i] = (pais[i] >= 0 ? conta[pais[i]] : 0) + (lot[ruas[i]] > PARADA ? 1 : 0);
    if (conta[i] >= 3 && vai[h][i]) { const g = meu[i]; preso[ruas[i]] += vai[h][i] / 2 / W[i] * (g >= 0 ? 1 - parte[i] * G.get(g).usa * (polos[h].g.get(g) || 0) / polos[h].j : 1); }
  }
  return r;
}
// Distância até a parada mais próxima do mesmo tipo: por rua (bonde, ônibus) ou em linha reta (metrô). -1 se não houver nenhuma ao alcance.
function vizinha(e, tipo, k) {
  const n = e.n, L = LINHAS[tipo];
  if (tipo === 3) { let m = -1; for (let q = 0; q < n * n; q++) if (e.ponto[q] === 3 && q !== k) { const d = Math.hypot(q % n - k % n, (q / n | 0) - (k / n | 0)); if (d <= L.passo && (m < 0 || d < m)) m = d; } return Math.round(m); }
  const d = new Map([[k, 0]]);
  for (const [i, v] of d) { if (i !== k && e.ponto[i] === tipo) return v; if (v < L.passo) for (const q of globalThis.Sim.viz4(n, i).concat(e.tuneis.flatMap(u => u.p === 2 ? [] : u.a === i ? u.b : u.b === i ? u.a : []))) if (e.rua[q] && !d.has(q)) d.set(q, v + 1); }
  return -1;
}
globalThis.Transito = { LINHAS, CAP, capRua, capLinha, TARIFA, CHEIA, PARADA, calcular, vizinha };
if (typeof module !== 'undefined') module.exports = globalThis.Transito;
})();
