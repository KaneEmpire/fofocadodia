// Ajuda para ligar dois bairros: acha o caminho mais barato, monta uma linha por meio de transporte e testa cada uma numa cópia da cidade. Sem tela.
(function () {
'use strict';
if (typeof require === 'function' && !globalThis.Sim) require('./sim.js');
const S = globalThis.Sim, Tr = globalThis.Transito, RICO = 1e12, PASSO = 15, VOLUMES = [300, 500, 1000, 2000, 3000, 5000, 8000, 12000, 20000, 30000];
// Cópia com dinheiro de sobra: tudo o que é testado aqui não mexe na cidade de verdade.
function copia(e) {
  const c = Object.assign({}, e, { caixa: RICO, tuneis: e.tuneis.map(u => ({ ...u })), noticias: [], obras: e.obras.slice() }); for (const q of S.CAMPOS) c[q] = e[q].slice();
  Object.defineProperty(c, 'ter', { value: e.ter, enumerable: false, configurable: true }); Object.defineProperty(c, 'info', { value: e.info, enumerable: false, writable: true, configurable: true }); return c;
}
const gente = (e, k) => e.nivel[k] ? (e.zona[k] === 1 ? S.POP : S.EMP[e.zona[k]])[e.nivel[k]] : 0;
// Movimento de cada rua: moradores e empregos das quadras que saem por ela.
function movimento(e) { const w = new Float64Array(e.n * e.n); for (let k = 0; k < w.length; k++) if (e.nivel[k] && e.info.acesso[k] >= 0) w[e.info.acesso[k]] += gente(e, k); return w; }
function emVolta(e, w, k, raio = 5) { const n = e.n, x = k % n, y = k / n | 0; let s = 0; for (let j = Math.max(0, y - raio); j <= Math.min(n - 1, y + raio); j++) for (let i = Math.max(0, x - raio); i <= Math.min(n - 1, x + raio); i++) s += w[j * n + i]; return s; }
// Rua mais movimentada do bairro; sem rua, o terreno livre mais perto do meio.
function centro(e, r, w) {
  const R = e.ter.regiao, n = e.n; let m = -1, v = -1; for (let k = 0; k < n * n; k++) if (e.rua[k] && R[k] === r && !e.ter.agua[k]) { const q = emVolta(e, w, k); if (q > v) { v = q; m = k; } } if (m >= 0) return m;
  const c = copia(e), a = e.ter.meio[r]; let d = 1e9; for (let k = 0; k < n * n; k++) if (R[k] === r) { const q = Math.hypot(k % n - a % n, (k / n | 0) - (a / n | 0)); if (q < d && S.agir(c, 'rua', k, false).ok) { d = q; m = k; } } return m;
}
// Caminho mais barato: aproveita rua pronta, abre rua onde dá, fura morro e atravessa água quando sai mais em conta.
function caminho(e, a, b) {
  const n = e.n, t = n * n, c = copia(e), T = e.ter, preco = new Float64Array(t).fill(-1), desc = S.Tec.tem(e, 'tatuzao') ? 0.7 : 1, pontes = S.casasPontes(e), extra = new Map();
  // Prédio comum pode cair quando não há outra saída: conta como bem caro, para o caminho desviar sempre que der. Tombado, serviço e obra nunca.
  const derruba = k => !e.rua[k] && e.nivel[k] > 0 && !e.serv[k] && !e.tombo[k];
  const anda = k => { if (preco[k] === -1) { const v = c.nivel[k], m = c.muro[k]; if (derruba(k)) c.nivel[k] = 0; const r = e.rua[k] ? { ok: true, custo: 0 } : S.agir(c, 'rua', k, false); c.nivel[k] = v; c.muro[k] = m; preco[k] = r.ok ? r.custo + (derruba(k) ? 600 * v : 0) : -2; } return preco[k] >= 0; };
  const boca = k => anda(k) && !derruba(k);
  for (const u of e.tuneis) if (u.p !== 2) for (const [x, y] of [[u.a, u.b], [u.b, u.a]]) { if (!extra.has(x)) extra.set(x, []); extra.get(x).push(y); }
  const D = new Float64Array(t).fill(1e15), de = new Map(), pilha = [];
  const poe = (d, k) => { let i = pilha.push([d, k]) - 1; while (i) { const p = (i - 1) >> 1; if (pilha[p][0] <= d) break; pilha[i] = pilha[p]; i = p; } pilha[i] = [d, k]; };
  const tira = () => { const r = pilha[0], u = pilha.pop(); if (pilha.length) { let i = 0; for (;;) { let f = 2 * i + 1; if (f >= pilha.length) break; if (f + 1 < pilha.length && pilha[f + 1][0] < pilha[f][0]) f++; if (pilha[f][0] >= u[0]) break; pilha[i] = pilha[f]; i = f; } pilha[i] = u; } return r; };
  const vai = (k, q, custo, como) => { const d = D[k] + custo; if (d < D[q]) { D[q] = d; de.set(q, { k, como }); poe(d, q); } };
  if (!anda(a) || !anda(b)) return null; D[a] = 0; poe(0, a);
  while (pilha.length) {
    const [d, k] = tira(); if (d > D[k]) continue; if (k === b) break; for (const q of extra.get(k) || []) vai(k, q, PASSO, 'pronto');
    const x = k % n, y = k / n | 0;
    for (const [p, livre] of [[1, n - 1 - x], [-1, x], [n, n - 1 - y], [-n, y]]) {
      if (!livre) continue; const q = k + p; if (anda(q)) { vai(k, q, PASSO + preco[q], 'rua'); if (!derruba(q)) continue; }
      if (derruba(k)) continue; const mar = T.agua[q], max = Math.min(livre, mar ? S.PONTE_MAX + 1 : S.TUNEL_MAX - 1); let j = 1; while (j <= max && !!T.agua[k + p * j] === !!mar && !(mar && (pontes.has(k + p * j) || e.serv[k + p * j])) && (mar || !boca(k + p * j))) j++;
      const s = k + p * j; if (j > max || j < 2 || T.agua[s] || !boca(s)) continue; vai(k, s, PASSO * j + preco[s] + (j + 1) * desc * (mar ? S.CUSTO.ponte : S.CUSTO.tunel), mar ? 'ponte' : 'tunel');
    }
  }
  if (!de.has(b) && a !== b) return null; const casas = [b], atos = []; for (let k = b; k !== a;) { const q = de.get(k); if (q.como === 'ponte' || q.como === 'tunel') atos.push([q.como, q.k, k]); casas.push(q.k); k = q.k; }
  casas.reverse(); const bocas = new Set(atos.flatMap(q => [q[1], q[2]]));   // boca de túnel e cabeça de ponte já viram rua sozinhas
  for (const k of casas) if (!e.rua[k] && !bocas.has(k)) { if (derruba(k)) atos.push(['demolir', k]); atos.push(['rua', k]); } return { casas, atos };
}
const faz = (e, q) => q[0] === 'ponte' || q[0] === 'tunel' ? S[q[0]](e, q[1], q[2], true) : S.agir(e, q[0], q[1], true);
// Paradas ao longo do caminho: bastante para a distância e para o volume, com pelo menos 3 casas entre elas.
function paradasNoCaminho(e, tipo, casas, cabe, volume) {
  const L = Tr.LINHAS[tipo], m = casas.length, n = Math.max(2, Math.min(Math.floor((m - 1) / 3) + 1, Math.max(Math.ceil(volume / cabe), Math.ceil((m - 1) / (L.passo - 5)) + 1))), r = [], usa = new Set();
  for (let i = 0; i < n; i++) { const alvo = Math.round(i * (m - 1) / (n - 1)); for (const d of [0, 1, -1, 2, -2]) { const k = casas[alvo + d]; if (k !== undefined && !usa.has(k) && (!e.ponto[k] || e.ponto[k] === tipo)) { usa.add(k); r.push(k); break; } } } return r;
}
// Metrô vai de estação em estação, por baixo de tudo, usando as ruas que já existem. Se faltar rua no meio, usa também as do caminho novo (nova).
function estacoes(e, a, b, w, cabe, volume, r1, r2, nova) {
  const n = e.n, longe = Tr.LINHAS[3].passo - 1, dist = (p, q) => Math.hypot(p % n - q % n, (p / n | 0) - (q / n | 0)), temRua = k => e.rua[k] || nova && nova.has(k), serve = k => temRua(k) && (!e.ponto[k] || e.ponto[k] === 3); if (!temRua(a) || !temRua(b)) return null;
  const ruas = []; for (let k = 0; k < n * n; k++) if (serve(k)) ruas.push(k); const perto = k => serve(k) ? k : ruas.filter(q => dist(q, k) <= 3).sort((p, q) => dist(p, k) - dist(q, k))[0]; a = perto(a); b = perto(b); if (a === undefined || b === undefined) return null;
  const r = [a]; let x = a; while (dist(x, b) > longe) { let m = -1, d = dist(x, b) - 1; for (const k of ruas) if (dist(k, x) <= longe && dist(k, b) < d) { d = dist(k, b); m = k; } if (m < 0) return null; r.push(x = m); } if (!r.includes(b)) r.push(b);
  const boas = ruas.filter(k => [r1, r2].includes(e.ter.regiao[k])).map(k => [emVolta(e, w, k), k]).sort((p, q) => q[0] - p[0]); for (const [, k] of boas) { if (r.length * cabe >= volume) break; if (r.every(q => dist(q, k) >= 6) && r.some(q => dist(q, k) <= longe)) r.push(k); } return r;
}
// Quantas pessoas por dia fazem sentido entre os dois, pelos moradores e empregos de cada um.
function sugestao(e, r1, r2) {
  const s = [[0, 0], [0, 0]]; for (let k = 0; k < e.n * e.n; k++) { const i = [r1, r2].indexOf(e.ter.regiao[k]); if (i >= 0 && e.nivel[k]) s[i][e.zona[k] === 1 ? 0 : 1] += gente(e, k) * (e.zona[k] === 1 ? .5 : 1); }
  const v = Math.min(s[0][0], s[1][1]) + Math.min(s[1][0], s[0][1]); return { viagens: Math.round(v), volume: VOLUMES.find(q => q >= v) || VOLUMES.at(-1) };
}
function planos(e, r1, r2, volume) {
  if (r1 === r2) return { motivo: 'Escolha dois bairros diferentes', lista: [] }; if (e.fim) return { motivo: 'A cidade faliu', lista: [] };
  const w = movimento(e), a = centro(e, r1, w), b = centro(e, r2, w), rota = a >= 0 && b >= 0 ? caminho(e, a, b) : null, lista = []; let semMetro = false; const freq = e.programas >> S.PROGRAMAS.findIndex(p => p.id === 'viagens') & 1 ? Tr.FREQ.cap : 1, antes = e.info;
  const testa = (id, nome, tipo, atos, casas, paradas, cabe) => {
    const c = copia(e); for (const q of atos) if (!faz(c, q).ok) return; const custo = RICO - c.caixa; S.recalcular(c); const f = c.info.transito; if (paradas.length && paradas.some(k => f.paradas.get(k) < paradas.length)) return;
    lista.push({ id, nome, tipo, atos, casas, paradas, cabe, custo, mes: Math.round(c.info.despesa - antes.despesa), usam: paradas.length ? Math.max(0, Math.round(f.passageiros - antes.transito.passageiros)) : 0, serve: cabe >= volume, quedas: atos.filter(q => q[0] === 'demolir').length, ruas: atos.filter(q => q[0] === 'rua').length, avenidas: atos.filter(q => q[0] === 'avenida').length, tuneis: atos.filter(q => q[0] === 'tunel').length, pontes: atos.filter(q => q[0] === 'ponte').length });
  };
  const larga = rota && rota.casas.filter(k => e.rua[k] !== 2).map(k => ['avenida', k]);
  if (rota) { if (rota.atos.length) testa('rua', 'Só a rua', 0, rota.atos, rota.casas, [], Math.round(Tr.capRua(e, 1))); if (larga.length) testa('avenida', 'Avenida', 0, [...rota.atos, ...larga], rota.casas, [], Math.round(Tr.capRua(e, 2))); }
  Tr.LINHAS.forEach((L, tipo) => {
    if (!L || S.ano(e) < L.ano) return; const um = Tr.capLinha(e, tipo) * freq;
    let abre = tipo !== 3, P = tipo === 3 ? estacoes(e, a, b, w, um, volume, r1, r2) : rota && rota.casas.length > 3 ? paradasNoCaminho(e, tipo, rota.casas, um, volume) : null; if (tipo === 3 && !P && rota) { P = estacoes(e, a, b, w, um, volume, r1, r2, new Set(rota.casas)); abre = true; } if (!P || P.length < 2) { semMetro ||= tipo === 3; return; }
    testa(L.id, L.nome, tipo, [...(abre ? rota.atos : []), ...(tipo === 4 ? larga : []), ...P.filter(k => e.ponto[k] !== tipo).map(k => [L.id, k])], abre ? rota.casas : P, P, Math.round(P.length * um));
  });
  const linhas = lista.filter(q => q.paradas.length), bons = linhas.filter(q => q.serve); // dez anos de manutenção entram na conta do mais barato
  const melhor = bons.length ? bons.reduce((p, q) => q.custo + q.mes * 120 < p.custo + p.mes * 120 ? q : p) : linhas.length ? linhas.reduce((p, q) => q.cabe > p.cabe ? q : p) : lista.at(-1); if (melhor) melhor.melhor = true;
  return { lista, semMetro, motivo: lista.length ? '' : 'Não achei caminho: abra os bairros do meio, ou ligue por Barca ou pela Ponte Rio-Niterói' };
}
function construir(e, p) {
  if (e.caixa < p.custo) return { ok: false, motivo: 'Falta dinheiro' }; const c = copia(e); if (p.atos.some(q => !faz(c, q).ok)) return { ok: false, motivo: 'A cidade mudou: peça outra sugestão' };
  for (const q of p.atos) faz(e, q); S.recalcular(e); return { ok: true };
}
globalThis.Ligar = { planos, construir, sugestao, VOLUMES };
if (typeof module !== 'undefined') module.exports = globalThis.Ligar;
})();
