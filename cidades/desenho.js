// Desenho isométrico em Canvas 2D. Não muda a simulação.
(function () {
'use strict';
const TW = 64, TH = 32, KZ = 0.5;                    // tamanho da casa e pixels por metro no zoom 1
const ZOOMS = { [-2]: 0.14, [-1]: 0.22, 0: 0.35, 1: 0.5, 2: 0.75, 3: 1, 4: 1.5, 5: 2, 6: 3, 7: 4 }, LONGE = -2, PERTO = 7;   // os dois negativos mostram a cidade grande inteira
const D = globalThis.Desenho = { zi: 2, rot: 0, cx: 0, cy: 0, sujo: true, camada: '', servico: '', area: null, previa: null, tuneis: null, par: null, plantar: null, sel: -1, ms: 0, desenhadas: 0 };
let cena, ctx, ar, actx, W, H, dpr = 1, n, mapa, T, prof, ruido, cidade;
const Z = () => ZOOMS[D.zi];

D.iniciar = function (c1, c2, id) {
  cena = c1; ctx = c1.getContext('2d', { alpha: false }); ar = c2; actx = c2.getContext('2d');
  mapa = MAPAS[id]; n = mapa.n; T = Sim.terreno(id);
  prof = new Uint8Array(n * n).fill(30); const f = [];
  for (let k = 0; k < n * n; k++) if (!T.agua[k]) { prof[k] = 0; f.push(k); }
  for (let i = 0; i < f.length; i++) for (const q of Sim.viz4(n, f[i])) if (prof[q] > prof[f[i]] + 1) { prof[q] = prof[f[i]] + 1; f.push(q); }
  ruido = new Float32Array(n * n).map((_, k) => { const s = Math.sin(k * 127.1 + (k % n) * 311.7) * 43758.5453; return s - Math.floor(s); });
  D.medir(); carregarArte();
};
D.cidade = e => { cidade = e; if (T !== e.ter) { T = e.ter; fundo = null; } D.sujo = true; };
D.medir = function () {
  const d = Math.min(2, window.devicePixelRatio || 1); if (d !== dpr) { dpr = d; cache.clear(); fundo = null; }   // outro monitor ou zoom do navegador: os desenhos guardados são de outro tamanho
  W = innerWidth; H = innerHeight;
  for (const c of [cena, ar]) { c.width = W * dpr; c.height = H * dpr; } D.sujo = true;
};

// ---------- geometria ----------
const gira = (x, y, m) => D.rot === 0 ? [x, y] : D.rot === 1 ? [y, m - x] : D.rot === 2 ? [m - x, m - y] : [m - y, x];
const desgira = (u, v, m) => D.rot === 0 ? [u, v] : D.rot === 1 ? [m - v, u] : D.rot === 2 ? [m - u, m - v] : [v, m - u];
const alt = (cu, cv) => { const [x, y] = desgira(cu, cv, n); return T.cantos[y * (n + 1) + x]; };
const casa = (u, v) => { const [x, y] = desgira(u, v, n - 1); return y * n + x; };
const PX = (u, v) => (u - v) * TW / 2 * Z() - D.cx + W / 2, PY = (u, v, h) => ((u + v) * TH / 2 - h * KZ) * Z() - D.cy + H / 2;
D.centro = function (k) {                              // centro da casa k na tela
  const [u, v] = gira(k % n, k / n | 0, n - 1); return [PX(u + .5, v + .5), PY(u + .5, v + .5, T.alt[k])];
};
D.focar = function (k) { const [x, y] = D.centro(k); D.cx += x - W / 2; D.cy += y - H / 2; D.sujo = true; };
D.achar = function (mx, my) {                          // casa sob o ponteiro (a da frente ganha)
  const d = (mx - W / 2 + D.cx) / (TW / 2 * Z());
  for (let s = 2 * n - 2; s >= 0; s--) for (let o = 1; o >= -1; o--) {
    const u = Math.floor((s + d) / 2) + o, v = s - u;
    if (u < 0 || v < 0 || u >= n || v >= n) continue;
    const p = quad(u, v); let dentro = false;
    for (let i = 0, j = 3; i < 4; j = i++)
      if ((p[i][1] > my) !== (p[j][1] > my) && mx < (p[j][0] - p[i][0]) * (my - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) dentro = !dentro;
    if (dentro) return casa(u, v);
  }
  return -1;
};
const quad = (u, v) => [[PX(u, v), PY(u, v, alt(u, v))], [PX(u + 1, v), PY(u + 1, v, alt(u + 1, v))],
  [PX(u + 1, v + 1), PY(u + 1, v + 1, alt(u + 1, v + 1))], [PX(u, v + 1), PY(u, v + 1, alt(u, v + 1))]];
D.zoom = function (passo, mx = W / 2, my = H / 2) {
  const a = Z(); D.zi = Math.max(LONGE, Math.min(PERTO, D.zi + passo)); const f = Z() / a;
  D.cx = (D.cx + mx - W / 2) * f - (mx - W / 2); D.cy = (D.cy + my - H / 2) * f - (my - H / 2); D.sujo = true;
};
D.girar = function (s) {
  let k = D.achar(W / 2, H / 2); if (k < 0) k = (n >> 1) * n + (n >> 1);
  D.rot = (D.rot + s + 4) % 4; D.focar(k);
};
D.prender = function () {                              // não deixa a câmera fugir do mapa
  const z = Z(); D.cx = Math.max(-n * TW / 2 * z, Math.min(n * TW / 2 * z, D.cx)); D.cy = Math.max(-300 * z, Math.min(n * TH * z, D.cy));
};

// ---------- arte ----------
const imgs = {}, cache = new Map();
function carregarArte() {
  const A = globalThis.ARTE || {};
  for (const nome in A) { const i = new Image(); i.onload = () => { imgs[nome] = i; cache.clear(); D.sujo = true; }; i.src = 'arte/' + A[nome].f; }
}
D.guardadas = () => cache.size;
D.prontas = () => Object.keys(imgs).length;
function sprite(nome, larg, espelho) {                 // devolve o desenho já no tamanho certo
  const A = globalThis.ARTE && ARTE[nome], im = imgs[nome]; if (!im) return null;
  const chave = nome + Z() + larg + (espelho ? 'e' : ''); let r = cache.get(chave); if (r) return r;
  const f = larg * TW * Z() * dpr / A.dw; let w = A.w, h = A.h, fonte = im;
  while (w * .5 > A.w * f) { const c = document.createElement('canvas'); c.width = Math.ceil(w / 2); c.height = Math.ceil(h / 2); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(fonte, 0, 0, c.width, c.height); fonte = c; w /= 2; h /= 2; }
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(A.w * f)); c.height = Math.max(1, Math.ceil(A.h * f));
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; if (espelho) { g.translate(c.width, 0); g.scale(-1, 1); }
  g.drawImage(fonte, 0, 0, c.width, c.height);
  r = { c, w: c.width / dpr, h: c.height / dpr, ax: (espelho ? A.w - A.ax : A.ax) * f / dpr, ay: A.ay * f / dpr }; cache.set(chave, r); return r;
}
// Nome do desenho de um prédio: tipo + época + nível.
function nomePredio(e, k) {
  const z = 'xrci'[e.zona[k]], v = e.nivel[k], era = e.era[k]; if (v === 4) return `torre-${z}${era < 3 ? 2 : 3}`;
  if (e.tipo && e.tipo[k] && Sim.tipoDe(e, k)) { const id = Sim.tipoDe(e, k).id; for (const q of [id + '-' + era, id + '-' + (era - 1)]) if (globalThis.ARTE && ARTE[q]) return q; }
  if (z === 'r' && T.incl[k] > 14) return 'r-encosta';
  if (z === 'i') return 'i' + Math.min(2, era) + '-' + Math.min(2, v);
  return z + era + '-' + (era === 0 ? Math.min(2, v) : v);
}
D.nomePredio = nomePredio;

// ---------- cores ----------
const cor = (r, g, b, f = 1) => `rgb(${r * f | 0},${g * f | 0},${b * f | 0})`;
function corChao(k, u, v) {
  const a = alt(u, v), b = alt(u + 1, v), c = alt(u + 1, v + 1), d = alt(u, v + 1);
  const luz = Math.max(.62, Math.min(1.28, 1 + ((c + b - a - d) * .0065) - ((c + d - a - b) * .0022))), r = ruido[k];
  if (T.agua[k]) { const p = Math.min(1, prof[k] / 9); return cor(70 - 48 * p, 186 - 62 * p, 196 - 26 * p, 1 + (r - .5) * .03); }
  const t = T.tipo[k];
  if (t === '2') return cor(243, 222, 170, luz * (.97 + r * .05));
  if (t === '4') return cor(150, 134, 128, luz * (.93 + r * .12));
  if (cidade && cidade.mata[k]) return cor(58, 122, 66, luz * (.92 + r * .12));
  return cor(150 + r * 10, 190, 104, luz * (.97 + r * .05));
}
const ZCOR = { 1: '#54b56a', 2: '#3b97cf', 3: '#f0b53a' };
function pinta(p, estilo, borda) {
  ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); ctx.closePath();
  if (estilo) { ctx.fillStyle = estilo; ctx.fill(); } if (borda) { ctx.strokeStyle = borda; ctx.stroke(); }
}
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const ponto = (p, s, t) => mix(mix(p[0], p[1], s), mix(p[3], p[2], s), t);

// Rua de bairro reformado: 1 calçada clara e postes, 2 árvores na calçada, 3 ciclovia.
function enfeite(ref, u, v, p, a, ns, lo) {
  const z = Z(), m = a / 2, b = 1 - a, faixa = (...q) => pinta(q.map(([s, t]) => ponto(p, s, t)), '#c8553d');
  if (ref === 3) { if (ns && !lo) faixa([b - .1, 0], [b, 0], [b, 1], [b - .1, 1]); else if (lo && !ns) faixa([0, b - .1], [1, b - .1], [1, b], [0, b]); }
  if (ns && lo) return; const [x, y] = ponto(p, m, m);
  if (ref > 1 && (u + v) % 2) {
    ctx.fillStyle = '#7a5a3c'; ctx.fillRect(x - z, y - 9 * z, 2 * z, 9 * z); ctx.fillStyle = '#3f8f3a'; ctx.beginPath(); ctx.arc(x, y - 13 * z, 6.5 * z, 0, 7); ctx.fill(); ctx.fillStyle = '#6cb64c'; ctx.beginPath(); ctx.arc(x - 2 * z, y - 15 * z, 3.5 * z, 0, 7); ctx.fill();
  } else if ((u + v) % 4 === 0) { ctx.fillStyle = '#2d4f4c'; ctx.fillRect(x - .7 * z, y - 17 * z, 1.5 * z, 17 * z); ctx.fillStyle = '#ffd873'; ctx.beginPath(); ctx.arc(x, y - 18 * z, 2.6 * z, 0, 7); ctx.fill(); }
}
function rua(e, k, u, v, p) {
  const velha = Sim.ano(e) < 1930, viz = (a, b) => a >= 0 && b >= 0 && a < n && b < n && e.rua[casa(a, b)];
  const larga = e.rua[k] === 2, N = viz(u, v - 1), S = viz(u, v + 1), L = viz(u + 1, v), O = viz(u - 1, v), a = larga ? .07 : .2, b = 1 - a;
  const ref = +e.reforma[T.regiao[k]], calcada = ref ? '#f3eee2' : velha ? '#d8c9a8' : '#cfcbc0'; pinta(p, calcada, calcada);
  const pista = velha ? '#97816a' : '#4f5558', R = (s0, t0, s1, t1) => pinta([ponto(p, s0, t0), ponto(p, s1, t0), ponto(p, s1, t1), ponto(p, s0, t1)], pista);
  R(a, a, b, b); if (N) R(a, -.02, b, a + .02); if (S) R(a, b - .02, b, 1.02); if (O) R(-.02, a, a + .02, b); if (L) R(b - .02, a, 1.02, b);
  if (larga) {                                         // canteiro verde no meio da avenida
    const ns = (N || S) && !(L || O), lo = (L || O) && !(N || S); if (ns) pinta([ponto(p, .46, 0), ponto(p, .54, 0), ponto(p, .54, 1), ponto(p, .46, 1)], '#5fa655'); else if (lo) pinta([ponto(p, 0, .46), ponto(p, 1, .46), ponto(p, 1, .54), ponto(p, 0, .54)], '#5fa655');
    else pinta([ponto(p, .42, .42), ponto(p, .58, .42), ponto(p, .58, .58), ponto(p, .42, .58)], '#5fa655');
  }
  if (ref && Z() >= .5) enfeite(ref, u, v, p, a, N || S, L || O);
  if (Z() >= .75 && D.camada === '') carros(e, k, p, N || S, L || O, larga);
  if (!velha && !larga && Z() >= .75) {
    ctx.strokeStyle = '#f2e6b8'; ctx.lineWidth = Math.max(1, Z()); ctx.beginPath();
    const T1 = (s0, t0, s1, t1) => { const q = ponto(p, s0, t0), w = ponto(p, s1, t1); ctx.moveTo(q[0], q[1]); ctx.lineTo(w[0], w[1]); };
    const ns = N || S, lo = L || O; if (ns && !lo) { T1(.5, .1, .5, .38); T1(.5, .62, .5, .9); } else if (lo && !ns) { T1(.1, .5, .38, .5); T1(.62, .5, .9, .5); }
    ctx.stroke(); ctx.lineWidth = 1;
  }
  const boca = e.tuneis.length && e.tuneis.find(t => !t.p && (t.a === k || t.b === k));
  if (boca) {
    if (boca.c >= GRANDE_TUNEL) {                    // túnel grande: portal de pedra ou, depois de 1960, de concreto. Só quando a boca olha para a frente da tela
      const [ou, ov] = gira((boca.a === k ? boca.b : boca.a) % n, (boca.a === k ? boca.b : boca.a) / n | 0, n - 1), s = (ou < u || ov < v) && sprite(Sim.ano(e) < 1960 ? 'portal-0' : 'portal-1', 1.5, ou < u);
      if (s) { const f = ponto(p, 1.25, 1.25); poe(s, f[0], f[1]); return; }
    }
    const c = ponto(p, .5, .5), z = Z(), w = 17 * z, h = 25 * z;
    ctx.fillStyle = '#e9dfca'; ctx.strokeStyle = '#7f745f'; ctx.beginPath(); ctx.moveTo(c[0] - w, c[1] + 3 * z); ctx.lineTo(c[0] - w, c[1] - h * .55); ctx.arc(c[0], c[1] - h * .55, w, Math.PI, 0); ctx.lineTo(c[0] + w, c[1] + 3 * z); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#23262b'; ctx.beginPath(); ctx.moveTo(c[0] - w * .66, c[1] + 3 * z); ctx.lineTo(c[0] - w * .66, c[1] - h * .45); ctx.arc(c[0], c[1] - h * .45, w * .66, Math.PI, 0); ctx.lineTo(c[0] + w * .66, c[1] + 3 * z); ctx.closePath(); ctx.fill();
  }
}
const GRANDE_TUNEL = 15, GRANDE_PONTE = 20;
// Um vão da ponte, por cima da água: sobe no meio, com pilar, guarda-corpo e a pista. Desenhado casa a casa para o prédio da frente tapar o de trás.
function vao(e, q, u, v, p, tinta) {
  const [au, av] = gira(q.u.a % n, q.u.a / n | 0, n - 1), [bu, bv] = gira(q.u.b % n, q.u.b / n | 0, n - 1), lado = bu !== au, vai = Math.sign(lado ? bu - au : bv - av), z = Z();
  const gr = q.u.p === 3, arco = t => gr ? 14 * Math.min(1, t * 9, (1 - t) * 9) + 78 * Math.exp(-(((t - .5) / .085) ** 2)) : Math.min(46, 8 + 3 * q.de) * Math.sin(Math.PI * t) ** .7;   // a grande sobe só no vão central
  const fim = q.h || [T.alt[q.u.a], T.alt[q.u.b]], aberto = [0, 0];
  if (q.lados) { const eu = gira(0, 0, n - 1), ao = (q.u.a / n | 0) === (q.u.b / n | 0) ? gira(0, 1, n - 1) : gira(1, 0, n - 1), cresce = ao[lado ? 1 : 0] - eu[lado ? 1 : 0] > 0; aberto[cresce ? 0 : 1] = q.lados[0]; aberto[cresce ? 1 : 0] = q.lados[1]; }   // que lado continua na ponte vizinha
  const A = v => aberto[0] ? -.02 : v, B = v => aberto[1] ? 1.02 : v;
  const h = t => ((fim[0] * (1 - t) + fim[1] * t) + 3 + arco(t)) * KZ * z, t0 = q.i / q.de, t1 = (q.i + 1) / q.de, desce = (v, x) => q.desce ? Math.min(v, (T.alt[q.u.a] + 3 + 9 * (q.desce[0] + x)) * KZ * z, (T.alt[q.u.b] + 3 + 9 * (q.desce[1] + 1 - x)) * KZ * z) : v;   // cada pista da ponte larga desce até a sua própria margem
  const [h0, h1] = vai > 0 ? [desce(h(t0), 0), desce(h(t1), 1)] : [desce(h(t1), 1), desce(h(t0), 0)];
  const em = (ao, larg, sobe = 0) => { const c = lado ? ponto(p, ao, larg) : ponto(p, larg, ao); return [c[0], c[1] - h0 * (1 - ao) - h1 * ao - sobe * z]; };
  if (gr) return vaoGrande(q, z, em, lado, p, (h0 + h1) / 2, tinta);
  if (q.i % 2 === 0 || q.de < 4) { const c = lado ? ponto(p, .5, .74) : ponto(p, .74, .5), g = 4.5 * z, topo = (h0 + h1) / 2; if (topo > 3 * z) pinta([[c[0] - g, c[1] - topo + 4 * z], [c[0] + g, c[1] - topo + 4 * z], [c[0] + g, c[1] + 2 * z], [c[0] - g, c[1] + 2 * z]], '#a79c86', '#85795f'); }
  if (!aberto[1]) pinta([em(-.02, .8), em(1.02, .8), em(1.02, .8, -6), em(-.02, .8, -6)], gr ? '#7d98a8' : '#b9ae97', gr ? '#7d98a8' : '#b9ae97');
  const piso = tinta || (Sim.ano(e) < 1930 ? '#97816a' : '#4f5558'); for (const [x, y] of q.lados ? [[.2, .28], [.72, .8]].filter((_, i) => !aberto[i]) : [[.2, .8]]) pinta([em(-.02, x), em(1.02, x), em(1.02, y), em(-.02, y)], '#cfcbc0', '#cfcbc0'); pinta([em(-.02, A(.28)), em(1.02, A(.28)), em(1.02, B(.72)), em(-.02, B(.72))], piso, q.lados && piso);
  ctx.lineWidth = Math.max(1, 1.8 * z); ctx.strokeStyle = gr ? '#dfe7ea' : '#d8452f'; for (const w of gr ? [.2, .5, .8] : [.2, .8].filter((_, i) => !aberto[i])) { ctx.beginPath(); ctx.moveTo(...em(-.02, w, 3)); ctx.lineTo(...em(1.02, w, 3)); ctx.stroke(); }
  if (z >= .75 && !tinta) { ctx.strokeStyle = '#f2e6b8'; ctx.lineWidth = Math.max(1, z); ctx.beginPath(); ctx.moveTo(...em(.25, .5)); ctx.lineTo(...em(.75, .5)); ctx.stroke(); } ctx.lineWidth = 1;
}
// Rio-Niterói: duas pistas de quatro faixas, pilares em par, postes de luz e o vão central de aço.
function vaoGrande(q, z, em, lado, p, alto, tinta) {
  const central = Math.abs((q.i + .5) / q.de - .5) < .1, faixa = (x, y, c) => pinta([em(-.02, x), em(1.02, x), em(1.02, y), em(-.02, y)], c, c), risca = (x, sobe, de = -.02, ate = 1.02) => { ctx.beginPath(); ctx.moveTo(...em(de, x, sobe)); ctx.lineTo(...em(ate, x, sobe)); ctx.stroke(); };
  if (q.i % 3 === 1 && alto > 3 * z) for (const w of [.24, .82]) { const c = lado ? ponto(p, .5, w) : ponto(p, w, .5), g = 4 * z; pinta([[c[0] - g, c[1] - alto + 3 * z], [c[0] + g, c[1] - alto + 3 * z], [c[0] + g, c[1] + 2 * z], [c[0] - g, c[1] + 2 * z]], '#b9b6ac', '#8f8b80'); }
  const viga = central ? '#4f7f9e' : '#a9a69b', grossa = central ? -13 : -8; pinta([em(-.02, .99), em(1.02, .99), em(1.02, .99, grossa), em(-.02, .99, grossa)], viga, viga);
  faixa(.01, .99, '#d6d3c8'); faixa(.07, .46, tinta || '#4a5054'); faixa(.54, .93, tinta || '#4a5054');
  ctx.lineWidth = Math.max(1, 1.8 * z); ctx.strokeStyle = '#eef2f2'; risca(.03, 3); risca(.97, 3); ctx.strokeStyle = '#8f9a9c'; risca(.5, 2);
  if (z >= .75) {
    if (!tinta) { ctx.strokeStyle = '#f2f0e4'; ctx.lineWidth = Math.max(1, .8 * z); for (const w of [.2, .33, .67, .8]) risca(w, 0, .2, .7); }
    if (q.i % 3 === 0) { const [x, y] = em(.5, .5), h = 20 * z; ctx.strokeStyle = '#5d646a'; ctx.lineWidth = Math.max(1, 1.2 * z); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.moveTo(x - 6 * z, y - h); ctx.lineTo(x + 6 * z, y - h); ctx.stroke(); ctx.fillStyle = '#ffe9a3'; for (const d of [-6, 6]) { ctx.beginPath(); ctx.arc(x + d * z, y - h + z, 1.8 * z, 0, 7); ctx.fill(); } }
  } ctx.lineWidth = 1;
}
// Ponte grande depois de 1980: duas torres com cabos, por cima dos vãos.
function estaiadas(e) {
  if (Sim.ano(e) < 1980) return; const z = Z();
  for (const u of e.tuneis) if (u.p === 1 && u.c >= GRANDE_PONTE && (g => g.length < 2 || g[g.length >> 1] === u)(Sim.unidas(e, u))) {
    const L = Sim.casasTunel(e, u.a, u.b), m = L.length - 1, alto = i => { const t = i / m; return ((T.alt[u.a] * (1 - t) + T.alt[u.b] * t) + 3 + Math.min(46, 8 + 3 * m) * Math.sin(Math.PI * t) ** .7) * KZ * z; }, P = L.map(D.centro), pista = i => [P[i][0], P[i][1] - (T.agua[L[i]] ? alto(i) : 0)];
    const torres = [Math.round(m * .3), Math.round(m * .7)].sort((a, b) => P[a][1] - P[b][1]), vao1 = Math.round(m * .2);
    for (const i of torres) {
      const [x, y] = P[i]; if (x < -400 * z || x > W + 400 * z || y < -100 * z || y > H + 400 * z) continue; const s = sprite('pilone', 1.5); if (!s) continue;
      const pe = y + 10 * z, topo = pe - s.h * .93;
      ctx.strokeStyle = '#f7f4ea'; ctx.lineWidth = Math.max(.8, 1.3 * z);
      for (let d = 1; d <= vao1; d++) for (const j of [i - d, i + d]) if (j > 0 && j < m) { const q = pista(j); ctx.beginPath(); ctx.moveTo(x, topo + (vao1 - d) * 3 * z); ctx.lineTo(...q); ctx.stroke(); }
      poe(s, x, pe); ctx.lineWidth = 1;
    }
  }
}
// Linha de barca: rastro pontilhado, estação nas duas pontas e o barco, que anda um pouco a cada mês.
function barcas(e) {
  const z = Z(); for (const u of e.tuneis) if (u.p === 2) {
    const L = Sim.casasTunel(e, u.a, u.b), P = L.map(D.centro), m = L.length - 1, a = P[0], b = P[m]; if (Math.max(a[0], b[0]) < -60 || Math.min(a[0], b[0]) > W + 60 || Math.max(a[1], b[1]) < -60 || Math.min(a[1], b[1]) > H + 60) continue;
    ctx.setLineDash([7 * z + 2, 7 * z + 2]); ctx.lineWidth = Math.max(1.5, 2.5 * z); ctx.strokeStyle = D.camada === 'transito' ? '#1fae57' : '#ffffffb0'; ctx.beginPath(); ctx.moveTo(...P[1]); ctx.lineTo(...P[m - 1]); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
    for (const [x, y] of [a, b]) { const r = Math.max(5, 9 * z); ctx.fillStyle = '#1f8f8a'; ctx.beginPath(); ctx.moveTo(x - r * 1.6, y - r); ctx.lineTo(x, y - r * 2.1); ctx.lineTo(x + r * 1.6, y - r); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#fffdf6'; ctx.fillRect(x - r, y - r, r * 2, r * 1.1); ctx.strokeStyle = '#12312f'; ctx.strokeRect(x - r, y - r, r * 2, r * 1.1); }
    const vai = m - 4, t = (e.mes * 2 + (u.a % 17)) % (2 * vai), [x, y] = P[2 + (t < vai ? t : 2 * vai - t)], [ux, uy] = gira(u.a % n, u.a / n | 0, n - 1), [vx, vy] = gira(u.b % n, u.b / n | 0, n - 1), s = sprite('barca', 1.9, ux === vx);
    if (s) poe(s, x - s.w / 2 + s.ax, y + 5 * z - s.h * .5 + s.ay - s.h * .25); else { ctx.fillStyle = '#ee7a3b'; ctx.beginPath(); ctx.ellipse(x, y, 16 * z, 6 * z, 0, 0, 7); ctx.fill(); }
  }
}
// Carros parados no desenho: quanto mais cheia a rua, mais carros. Antes de 1930, quase só carroças.
const CARRO = ['#d8452f', '#f4f0e4', '#2b6ca3', '#e8b93a', '#3b3f45'];
function carros(e, k, p, ns, lo, larga) {
  const q = e.info.transito.lot[k], z = Z(), c = e.ponto[k] ? 0 : q > 1.1 ? 4 : q > .8 ? 3 : q > .4 ? 2 : q > .1 && ruido[k] < .55 ? 1 : 0, velho = Sim.ano(e) < 1930;
  for (let i = 0; i < c; i++) {
    const r = (ruido[k] * 97 + i * .37) % 1, t = .14 + (i >> 1) * .44 + r * .12, lado = (i & 1 ? .68 : .32) + (larga ? (i & 1 ? .08 : -.08) : 0), m = ns && (!lo || i < 2), a = .11, b = .05;
    const C = m ? [[lado - b, t - a], [lado + b, t - a], [lado + b, t + a], [lado - b, t + a]] : [[t - a, lado - b], [t + a, lado - b], [t + a, lado + b], [t - a, lado + b]], g = C.map(([x, y]) => ponto(p, x, y));
    caixa({ topo: g }, 5, '#23262b', '#3b3f45', velho ? ['#8a5a33', '#6d4a2c', '#3b3f45'][Math.floor(r * 3)] : CARRO[Math.floor(r * 5)]);
  }
}
// Parada: abrigo com a placa da linha; ligada a outra, mostra o veículo.
const PLACA = [0, ['#c9821a', 'b'], ['#2b6ca3', 'o'], ['#1f7a53', 'M'], ['#b5382c', 'r']];
function parada(e, k, p) {
  const t = e.ponto[k], z = Z(), c = ponto(p, .5, .5), [cor1, letra] = PLACA[t], ligada = e.info.transito.paradas.get(k) > 1, g = (a, b, x, y) => ({ topo: [ponto(p, a, b), ponto(p, x, b), ponto(p, x, y), ponto(p, a, y)] });
  if (z >= .75) { if (t === 3) caixa(g(.12, .12, .5, .5), 11, '#e9e4d8', '#c9c2b2', cor1); else if (ligada) caixa(g(.2, .36, .8, .62), t === 1 ? 13 : 15, t === 1 ? '#e8b93a' : t === 4 ? '#e0584a' : '#3f86c4', t === 1 ? '#b98a1c' : t === 4 ? '#b5382c' : '#2b6ca3', t === 1 ? '#6d4a2c' : '#f4f0e4'); }
  const r = Math.max(6, 9 * z), y = c[1] - 30 * z - 6; ctx.strokeStyle = '#3b3f45'; ctx.lineWidth = Math.max(1, 2 * z); ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(c[0], y); ctx.stroke();
  ctx.beginPath(); ctx.arc(c[0], y, r, 0, 7); ctx.fillStyle = ligada ? cor1 : '#8b8f93'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.lineWidth = 1; ctx.fillStyle = '#fff'; ctx.font = `800 ${r * 1.35}px "Segoe UI",sans-serif`; ctx.textAlign = 'center'; ctx.fillText(letra.toUpperCase(), c[0], y + r * .48);
}
const corLotacao = v => v > Transito.PARADA ? '#d8392b' : v > Transito.CHEIA ? '#f0b53a' : '#1fae57';
// Base reta: nivela o terreno por baixo do prédio e devolve a ponta da frente.
function base(u, v) {
  const hs = [alt(u, v), alt(u + 1, v), alt(u + 1, v + 1), alt(u, v + 1)], h = (Math.max(...hs) + hs[0] + hs[1] + hs[2] + hs[3]) / 5;
  const B = (a, b, q) => [PX(a, b), PY(a, b, q)];
  if (Math.max(...hs) - Math.min(...hs) > 1.5) {
    pinta([B(u, v + 1, h), B(u + 1, v + 1, h), B(u + 1, v + 1, Math.min(h, hs[2])), B(u, v + 1, Math.min(h, hs[3]))], '#d9cdb4');
    pinta([B(u + 1, v, h), B(u + 1, v + 1, h), B(u + 1, v + 1, Math.min(h, hs[2])), B(u + 1, v, Math.min(h, hs[1]))], '#b3a58b');
  }
  return { topo: [B(u, v, h), B(u + 1, v, h), B(u + 1, v + 1, h), B(u, v + 1, h)], frente: B(u + 1, v + 1, h) };
}
function poe(s, x, y, alfa) { if (alfa) ctx.globalAlpha = alfa; ctx.drawImage(s.c, Math.round((x - s.ax) * dpr) / dpr, Math.round((y - s.ay) * dpr) / dpr, s.w, s.h); if (alfa) ctx.globalAlpha = 1; }
function caixa(b, altura, c1, c2, c3) {                 // reserva simples enquanto a imagem não carrega
  const h = altura * Z(), t = b.topo.map(q => [q[0], q[1] - h]);
  pinta([b.topo[3], b.topo[2], t[2], t[3]], c1); pinta([b.topo[1], b.topo[2], t[2], t[1]], c2); pinta(t, c3);
}
// Escola, saúde e bombeiros desenhados em código: pátio, prédio e telhado da cor do serviço, com a placa em cima.
function posto(b, tipo) {
  const [cor, esc, letra] = { 4: ['#f0b53a', '#c98d1c', 'E'], 5: ['#4fa88a', '#35806a', 'S'], 6: ['#d8452f', '#a22b13', 'B'], 8: ['#3b6fb0', '#27497a', 'P'], 9: ['#8a6bb0', '#5d4580', 'L'], 10: ['#e07b2e', '#a5561a', 'Q'] }[tipo], z = Z(), c = b.topo;
  const em = (a, d) => { const x = (c[0][0] * (1 - a) + c[1][0] * a) * (1 - d) + (c[3][0] * (1 - a) + c[2][0] * a) * d, y = (c[0][1] * (1 - a) + c[1][1] * a) * (1 - d) + (c[3][1] * (1 - a) + c[2][1] * a) * d; return [x, y]; };
  const bloco = (a0, d0, a1, d1, h, c1, c2, c3) => caixa({ topo: [em(a0, d0), em(a1, d0), em(a1, d1), em(a0, d1)] }, h, c1, c2, c3);
  pinta(c, '#d9d2c0', '#b9b09a'); pinta([em(.56, .56), em(.94, .56), em(.94, .94), em(.56, .94)], '#a9c98a');
  bloco(.08, .08, .9, .46, 17, '#fff4dd', '#e2cfa9', cor); bloco(.08, .46, .46, .92, 11, '#fff4dd', '#e2cfa9', esc);
  const [x, y] = em(.5, .27), r = 8 * z; ctx.beginPath(); ctx.ellipse(x, y - 24 * z, r, r, 0, 0, 7); ctx.fillStyle = '#fffdf6'; ctx.fill(); ctx.lineWidth = Math.max(1, 1.5 * z); ctx.strokeStyle = esc; ctx.stroke(); ctx.lineWidth = 1;
  if (z >= .5) { ctx.fillStyle = esc; ctx.font = `800 ${11 * z}px "Segoe UI",sans-serif`; ctx.textAlign = 'center'; ctx.fillText(letra, x, y - 20 * z); }
}
// Grande obra (3 x 3): o desenho é cortado em cinco faixas, uma por casa da frente, para os prédios vizinhos taparem ou aparecerem na ordem certa.
function frentesDasObras(e) {
  const r = new Map(); for (const o of e.obras) { const [u, v] = gira(o.k % n, o.k / n | 0, n - 1); [[-1, 1], [0, 1], [1, 1], [1, 0], [1, -1]].forEach(([a, b], i) => r.set(casa(u + a, v + b), { o, u, v, i })); } return r;
}
function faixaObra(e, { o, u, v, i }, tu, tv) {
  const hs = []; for (let b = -1; b <= 2; b++) for (let a = -1; a <= 2; a++) hs.push(alt(u + a, v + b));
  const h = o.id === 'eolica' ? 1 : o.id === 'mirante' ? hs.reduce((s, q) => s + q, 0) / 16 : Math.max(2, ...hs), z = Z(), B = (a, b, q) => [PX(a, b), PY(a, b, q)], c = o.id === 'mirante' ? ['#8d8a72', '#6f6c58'] : ['#d9cdb4', '#b3a58b'];
  if (o.id === 'eolica'); else if (i <= 2) pinta([B(tu, tv + 1, h), B(tu + 1, tv + 1, h), B(tu + 1, tv + 1, Math.min(h, alt(tu + 1, tv + 1))), B(tu, tv + 1, Math.min(h, alt(tu, tv + 1)))], c[0], c[0]);
  if (o.id !== 'eolica' && i >= 2) pinta([B(tu + 1, tv, h), B(tu + 1, tv + 1, h), B(tu + 1, tv + 1, Math.min(h, alt(tu + 1, tv + 1))), B(tu + 1, tv, Math.min(h, alt(tu + 1, tv)))], c[1], c[1]);
  const [x, y] = B(u + 2, v + 2, h), s = sprite('obra-' + o.id + (Sim.OBRAS.find(q => q.id === o.id).eras ? Sim.ano(e) < 1950 ? '-0' : '-1' : o.id === 'terminal' ? Sim.ano(e) < 1940 ? '-0' : Sim.ano(e) < 1990 ? '-1' : '-2' : ''), 2.98), m = q => Math.round((x + q * TW / 2 * z) * dpr);
  if (!s) { pinta([B(tu, tv, h), B(tu + 1, tv, h), B(tu + 1, tv + 1, h), B(tu, tv + 1, h)], '#c9b8a0'); return; }
  const esq = Math.round((x - s.ax) * dpr), de = i ? Math.max(0, m([-3, -2, -1, 1, 2][i]) - esq) : 0, ate = i < 4 ? m([-2, -1, 1, 2, 3][i]) - esq : s.c.width, l = Math.min(s.c.width, ate) - de;
  if (l > 0) ctx.drawImage(s.c, de, 0, l, s.c.height, (esq + de) / dpr, Math.round((y - s.ay) * dpr) / dpr, l / dpr, s.c.height / dpr);
}
function mata(k, u, v, p) {
  const r = ruido[k], q = Math.floor(r * 997), esp = q % 2 === 1;
  // poucas medidas fixas, para reaproveitar as imagens já reduzidas
  const s = sprite(r > .94 ? 'mata-2' : r > .88 ? 'mata-3' : 'mata-1', q % 3 ? 1.14 : 1.26, esp), f = ponto(p, 1, 1), c = ponto(p, .5, .5);
  if (s) { poe(s, c[0], c[1] + TH / 2 * Z() * 1.1 + (f[1] - c[1] - TH / 2 * Z()) * .3);
    // sombra do morro por cima das copas, para o relevo continuar legível
    const l = ((alt(u + 1, v + 1) + alt(u, v + 1) - alt(u, v) - alt(u + 1, v)) - (alt(u + 1, v) + alt(u + 1, v + 1) - alt(u, v) - alt(u, v + 1))) / 2;
    const a = Math.max(-.16, Math.min(.42, -l * .011)); if (Math.abs(a) > .02) pinta(p, a > 0 ? `rgba(6,44,48,${a.toFixed(2)})` : `rgba(255,240,150,${(-a).toFixed(2)})`);
    return; }
  const z = Z(); for (const [dx, dy, q] of [[-12, 0, 9], [10, -2, 10], [0, 6, 11], [0, -7, 8]]) {
    ctx.fillStyle = cor(38 + r * 26, 108 + r * 28, 56); ctx.beginPath(); ctx.arc(c[0] + dx * z, c[1] + (dy - 8) * z, q * z, 0, 7); ctx.fill();
    ctx.fillStyle = cor(70 + r * 26, 146 + r * 28, 74); ctx.beginPath(); ctx.arc(c[0] + (dx - 2) * z, c[1] + (dy - 11) * z, q * z * .62, 0, 7); ctx.fill();
  }
}
function corCamada(e, k) {
  const f = e.info, c = D.camada;
  if (c === 'encosta') {
    if (T.agua[k] || e.mata[k] || T.incl[k] <= 12) return null;
    if (!e.nivel[k]) return 'rgba(225,205,120,.4)'; if (e.muro[k]) return '#4f7f9e';
    const r = Sim.encostaRisco(e, k); return e.trinca[k] ? '#8e1020' : r >= Sim.PERIGO ? '#d8392b' : r > Sim.RISCO ? '#f0b53a' : '#4fa866';
  }
  if (c === 'historia') return e.nivel[k] ? ['#8e5bb5', '#2f9c95', '#e08a3c', '#7d93a8'][e.era[k]] : null;
  if (c === 'povo' && D.servico) {                       // um serviço só: atendido, sem atendimento e a área do posto escolhido
    if (e.serv[k] === Sim.POSTOS[D.servico] || e.serv[k] === Sim.OBRA && Sim.obraEm(e, k).id === Sim.GRANDES[D.servico]) return '#fffdf6'; const minha = D.area && D.area.has(k), casa = e.zona[k] === 1 && e.nivel[k];
    return minha ? casa ? '#2b8fd6' : 'rgba(43,143,214,.5)' : casa ? f[D.servico][k] ? '#4fa866' : '#c8322b' : D.cobre && D.cobre[k] ? 'rgba(52,178,92,.42)' : e.zona[k] === 1 ? 'rgba(200,50,43,.45)' : null;
  }
  if (c === 'povo') { if (e.serv[k] > 3 && e.serv[k] !== Sim.OBRA) return '#fffdf6'; if (e.zona[k] === 1 && e.nivel[k]) return ['#c8322b', '#ee8a3a', '#e9cf4a', '#4fa866'][f.escola[k] + f.saude[k] + f.bombeiro[k]]; return [e.zona[k] === 1 ? 'rgba(200,50,43,.45)' : null, 'rgba(238,138,58,.42)', 'rgba(233,207,74,.45)', 'rgba(52,178,92,.42)'][D.cobre ? D.cobre[k] : 0]; }
  if (c === 'transito') return e.rua[k] ? corLotacao(f.transito.lot[k]) : D.area && D.area.has(k) ? '#2b8fd6' : e.zona[k] === 1 && f.acesso[k] >= 0 && f.transito.perto[f.acesso[k]] ? '#9cc4e6' : null;
  if (!e.zona[k] && !e.serv[k]) return null; if (e.serv[k] === Sim.OBRA) { const o = Sim.OBRAS.find(q => q.id === Sim.obraEm(e, k).id); if (!o.rua && !o.mar) return null; }   // mirante e aterro não usam rua nem rede
  if (c === 'luz' && f.eLuz.fora.has(k) || c === 'agua' && f.eAgua.fora.has(k)) return 'rgba(238,112,30,.82)';   // comprada de fora
  if (c === 'luz') return f.luz[k] ? 'rgba(255,206,64,.72)' : 'rgba(170,30,40,.7)';
  if (c === 'agua') return f.agua[k] ? 'rgba(48,150,235,.72)' : 'rgba(170,30,40,.7)';
  if (c === 'valor' && e.zona[k]) return `hsla(${f.valor[k] * 130 | 0},70%,48%,.75)`;
  return null;
}

function bordas(u, v, p, k) {                          // corte do terreno na beira do mapa
  if (u === n - 1) pinta([p[1], p[2], [p[2][0], PY(u + 1, v + 1, -30)], [p[1][0], PY(u + 1, v, -30)]], T.agua[k] ? '#176a94' : '#8d7355');
  if (v === n - 1) pinta([p[3], p[2], [p[2][0], PY(u + 1, v + 1, -30)], [p[3][0], PY(u, v + 1, -30)]], T.agua[k] ? '#2186b4' : '#ab8d68');
}
function corFechado(k, u, v) {
  const a = alt(u, v), b = alt(u + 1, v), c = alt(u + 1, v + 1), d = alt(u, v + 1), luz = Math.max(.6, Math.min(1.3, 1 + ((c + b - a - d) * .0065) - ((c + d - a - b) * .0022)));
  const t = T.tipo[k]; return t === '3' ? cor(74, 104, 96, luz) : t === '2' ? cor(176, 172, 150, luz) : t === '4' ? cor(112, 110, 112, luz) : cor(128, 150, 128, luz);
}
// Mapa Nomes: a divisa entre os bairros, por cima de tudo.
function divisas() {
  const g = T.regiao; ctx.beginPath(); const risca = (a, b) => { if (Math.max(a[0], b[0]) < 0 || Math.min(a[0], b[0]) > W || Math.max(a[1], b[1]) < 0 || Math.min(a[1], b[1]) > H) return; ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); };
  for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) {
    const k = casa(u, v); if (T.agua[k]) continue; const a = u < n - 1 ? casa(u + 1, v) : k, b = v < n - 1 ? casa(u, v + 1) : k, x = !T.agua[a] && g[a] !== g[k], y = !T.agua[b] && g[b] !== g[k];
    if (x || y) { const p = quad(u, v); if (x) risca(p[1], p[2]); if (y) risca(p[3], p[2]); }
  }
  ctx.lineCap = 'round'; ctx.strokeStyle = '#12312f'; ctx.lineWidth = Math.max(3, 5 * Z()); ctx.stroke(); ctx.strokeStyle = '#ffd23c'; ctx.lineWidth = Math.max(1.5, 2.5 * Z()); ctx.stroke(); ctx.lineWidth = 1; ctx.lineCap = 'butt';
}
// O nome de todos os bairros. Se dois se encostam, o menor procura lugar perto. Bem de perto, o do meio da tela fica no alto.
function nomes() {
  actx.textAlign = 'center'; actx.textBaseline = 'middle'; actx.font = '700 13px "Segoe UI",sans-serif'; const postos = []; D.nomes = [];
  const poeNome = (r, x, y) => { const nome = Sim.BAIRROS[r].nome, l = actx.measureText(nome).width + 16, aberto = Sim.temBairro(cidade, r); for (const dy of [0, -24, 24, -48, 48]) {
    if (postos.some(q => Math.abs(q[0] - x) < (q[2] + l) / 2 + 2 && Math.abs(q[1] - y - dy) < 24)) continue; postos.push([x, y + dy, l]); D.nomes.push(r);
    actx.beginPath(); actx.roundRect(x - l / 2, y + dy - 11, l, 22, 8); actx.fillStyle = aberto ? '#fffdf6' : '#c9cfc8e0'; actx.fill(); actx.strokeStyle = aberto ? '#12312f' : '#12312f55'; actx.lineWidth = aberto ? 1.5 : 1; actx.stroke(); actx.fillStyle = '#12312f'; actx.fillText(nome, x, y + dy); return; } };
  const meio = D.achar(W / 2, H / 2), eu = meio >= 0 && !T.agua[meio] ? T.regiao[meio] : -1, l = Sim.BAIRROS.map((_, r) => [r, ...D.centro(T.meio[r])]).filter(([, x, y]) => x > 0 && y > 0 && x < W && y < H).sort((a, b) => T.planas[b[0]] - T.planas[a[0]]);
  const solto = eu >= 0 && !l.some(([r, x, y]) => r === eu && x > W * .4 && x < W - 300 && y > 90 && y < H - 90);   // fora da tela ou atrás de um painel
  if (solto) poeNome(eu, W / 2, H * .3); for (const q of l) if (!solto || q[0] !== eu) poeNome(...q); actx.lineWidth = 1; actx.textBaseline = 'alphabetic';
}
// Nome e preço em cima de cada bairro fechado.
function placas() {
  if (!cidade) return; if (D.camada === 'nomes') return nomes(); actx.textAlign = 'center'; actx.textBaseline = 'middle';
  for (let r = 1; r < Sim.BAIRROS.length; r++) {
    if (Sim.temBairro(cidade, r)) continue; const [x, y] = D.centro(T.meio[r]); if (x < -120 || y < -40 || x > W + 120 || y > H + 40) continue;
    const q = Sim.podeAbrir(cidade, r), nome = Sim.BAIRROS[r].nome, preco = q.longe ? 'longe ainda' : q.preco.toLocaleString('pt-BR'); actx.font = '700 13px "Segoe UI",sans-serif'; const larg = Math.max(actx.measureText(nome).width, 70) + 22;
    actx.beginPath(); actx.roundRect(x - larg / 2, y - 20, larg, 40, 10); actx.fillStyle = q.ok ? '#fffdf6' : 'rgba(255,253,246,.78)'; actx.fill(); actx.lineWidth = q.ok ? 3 : 1; actx.strokeStyle = q.ok ? '#ee5f3b' : '#12312f55'; actx.stroke();
    actx.fillStyle = '#12312f'; actx.fillText(nome, x, y - 7); actx.font = '12px "Segoe UI",sans-serif'; actx.fillText(preco, x, y + 9);
  }
  actx.lineWidth = 1; actx.textBaseline = 'alphabetic';
}

// ---------- fundo guardado ----------
// Nas vistas distantes o chão fica pronto numa imagem só. Só é repintado na ordem certa o chão que pode tapar algo
// atrás dele (dobra do relevo: um canto aparece na tela acima de outro que está mais longe) e a mata que mudou.
let fundo = null;
const ZF = ZOOMS[1];
// Casas que precisam ser repintadas por cima do fundo: as que tapam algo atrás delas.
function dobras() {
  const m = n + 1, dobra = new Uint8Array(m * m), baixo = new Float64Array(2 * m).fill(-1e9), repinta = new Uint8Array(n * n); let topo = 0;
  for (let s = 0; s <= 2 * n; s++) for (let u = Math.max(0, s - n); u <= Math.min(n, s); u++) {
    const v = s - u, c = u - v + n, y = s * TH / 2 - alt(u, v) * KZ; topo = Math.min(topo, y); if (y < baixo[c]) dobra[v * m + u] = 1; else baixo[c] = y;
  }
  for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) { const q = v * m + u; if (dobra[q] || dobra[q + 1] || dobra[q + m] || dobra[q + m + 1]) repinta[casa(u, v)] = 1; }
  return { repinta, topo };
}
function fazFundo(e) {
  const chave = D.rot + '|' + e.abertos + '|' + e.mapa; if (fundo && fundo.chave === chave) return fundo;
  const { repinta, topo } = dobras();
  const x0 = -n * TW / 2 - 4, y0 = topo - 4, larg = n * TW + 8, alta = n * TH + 60 * KZ - y0, teto = matchMedia('(any-pointer: coarse)').matches ? Math.sqrt(15e6 / (larg * alta * ZF * ZF)) : Math.sqrt(36e6 / (larg * alta * ZF * ZF)), esc = Math.min(1.5, dpr, teto);   // tablet recusa imagem com mais de 16 milhões de pontos
  const tela = fundo ? fundo.tela : document.createElement('canvas'); tela.width = larg * ZF * esc; tela.height = alta * ZF * esc;
  const guarda = [ctx, D.zi, D.cx, D.cy], rasc = document.createElement('canvas'); rasc.width = tela.width; rasc.height = tela.height; ctx = rasc.getContext('2d', { willReadFrequently: true }); ctx.setTransform(esc, 0, 0, esc, 0, 0); ctx.lineJoin = 'round';
  D.zi = 1; D.cx = x0 * ZF + W / 2; D.cy = y0 * ZF + H / 2;
  for (let s = 0; s <= 2 * n - 2; s++) for (let u = Math.max(0, s - n + 1); u <= Math.min(n - 1, s); u++) {
    chaoFundo(e, u, s - u);
  }
  tela.getContext('2d').drawImage(rasc, 0, 0); rasc.width = rasc.height = 0;   // pintado na memória comum (dez vezes mais rápido para tanta casa pequena) e copiado uma vez só
  [ctx, D.zi, D.cx, D.cy] = guarda; return (fundo = { chave, tela, repinta, mata: e.mata.slice(), x0, y0, larg, alta, esc });
}
function chaoFundo(e, u, v) { const k = casa(u, v), p = quad(u, v), c = T.agua[k] || Sim.aberto(e, k) ? corChao(k, u, v) : corFechado(k, u, v); pinta(p, c, c); bordas(u, v, p, k); if (T.agua[k] && prof[k] === 1) espuma(u, v, p); }
// Terreno aplainado: refaz só o pedaço do fundo em volta da área, em vez da imagem toda. alto: altura máxima de antes e de depois.
D.relevo = function (e, a, b, alto) {
  T = e.ter; cidade = e; D.sujo = true; if (!fundo) return; if (fundo.chave !== D.rot + '|' + e.abertos + '|' + e.mapa) { fundo = null; return; }
  const C = [a, b, (a / n | 0) * n + b % n, (b / n | 0) * n + a % n].map(k => gira(k % n, k / n | 0, n - 1)), u0 = Math.min(...C.map(c => c[0])) - 1, u1 = Math.max(...C.map(c => c[0])) + 2, v0 = Math.min(...C.map(c => c[1])) - 1, v1 = Math.max(...C.map(c => c[1])) + 2, E = fundo.esc * ZF, F = fundo;
  const px = [(u0 - v1) * TW / 2, (u1 - v0) * TW / 2].map((x, i) => (i ? Math.ceil : Math.floor)((x - F.x0) * E)), py = [(u0 + v0) * TH / 2 - alto * KZ, (u1 + v1) * TH / 2].map((y, i) => (i ? Math.ceil : Math.floor)((y - F.y0) * E));
  const guarda = [ctx, D.zi, D.cx, D.cy]; ctx = F.tela.getContext('2d'); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(px[0], py[0], px[1] - px[0], py[1] - py[0]); ctx.clip(); ctx.clearRect(px[0], py[0], px[1] - px[0], py[1] - py[0]);
  ctx.setTransform(F.esc, 0, 0, F.esc, 0, 0); ctx.lineJoin = 'round'; ctx.lineWidth = 1; D.zi = 1; D.cx = F.x0 * ZF + W / 2; D.cy = F.y0 * ZF + H / 2;
  for (let s = Math.max(0, u0 + v0 - Math.ceil(alto * KZ / TH * 2) - 2); s <= 2 * n - 2; s++) {
    let toca = false; for (let u = Math.max(0, s - n + 1, Math.ceil((s + u0 - v1) / 2) - 1); u <= Math.min(n - 1, s, Math.floor((s + u1 - v0) / 2) + 1); u++) { const p = quad(u, s - u); if (Math.min(p[0][1], p[1][1], p[2][1], p[3][1]) * F.esc <= py[1]) { toca = true; chaoFundo(e, u, s - u); } } if (!toca && s > u1 + v1 + 400 * KZ / TH * 2) break;
  }
  ctx.restore(); [ctx, D.zi, D.cx, D.cy] = guarda; F.repinta = dobras().repinta;
};

// ---------- quadro ----------
D.quadro = function () {
  if (!D.sujo || !cidade) return; D.sujo = false; const t0 = performance.now(), e = cidade, z = Z();
  D.prender(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#a9dbe8'); g.addColorStop(1, '#e9f3e4'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.lineWidth = 1; ctx.lineJoin = 'round'; let q = 0;
  const F = D.zi <= 1 ? fazFundo(e) : null; if (F) ctx.drawImage(F.tela, F.x0 * z - D.cx + W / 2, F.y0 * z - D.cy + H / 2, F.larg * z, F.alta * z);
  const frente = frentesDasObras(e), minhaObra = D.sel >= 0 ? Sim.obraEm(e, D.sel) : null;
  const pontes = Sim.casasPontes(e), pv = D.previa, plano = D.camada !== '' && D.camada !== 'nomes', [su, sv] = D.sel >= 0 ? gira(D.sel % n, D.sel / n | 0, n - 1) : [999, 999];
  for (let s = 0; s <= 2 * n - 2; s++) {
    // só a faixa visível de cada diagonal
    const dMin = (D.cx - W / 2) / (TW / 2 * z) - 4, dMax = (D.cx + W / 2) / (TW / 2 * z) + 4;
    const u0 = Math.max(0, s - n + 1, Math.floor((s + dMin) / 2)), u1 = Math.min(n - 1, s, Math.ceil((s + dMax) / 2));
    const yb = (s * TH / 2) * z - D.cy + H / 2; if (yb < -80 * z) continue; if (yb - 360 * z > H) break;
    for (let u = u0; u <= u1; u++) {
      const v = s - u, k = casa(u, v); const livre = T.agua[k] || Sim.aberto(e, k), pronto = F && (D.zi < 0 || !F.repinta[k]) && (!livre || F.mata[k] === e.mata[k]), marca = k === D.sel || pv && pv.set.has(k);
      if (pronto && !marca && (!livre || T.agua[k] && !plano && !e.serv[k] && !pontes.has(k))) continue;
      if (D.zi < 0 && pronto && !marca && !plano && !(e.rua[k] || e.zona[k] || e.serv[k] || e.nivel[k] || e.muro[k]) && !pontes.has(k)) continue;   // bem de longe, mata e terreno vazio já estão na imagem do fundo
      const p = quad(u, v);
      if (Math.min(p[0][1], p[1][1], p[3][1], p[2][1]) - 200 * z > H || p[2][1] < -TH * z && p[0][1] < -TH * z) continue;
      q++;
      if (!livre) {            // bairro fechado: só o relevo, apagado
        if (!pronto) { const c = corFechado(k, u, v); pinta(p, c, c); bordas(u, v, p, k); }
        if (pv && pv.set.has(k)) pinta(p, 'rgba(214,48,28,.55)', '#ffffffcc'); if (k === D.sel) { ctx.lineWidth = 3; pinta(p, null, '#fff'); ctx.lineWidth = 1; }
        continue;
      }
      if (!pronto) { const c = corChao(k, u, v); pinta(p, c, c); bordas(u, v, p, k); if (T.agua[k] && prof[k] === 1) espuma(u, v, p); }
      if (e.rua[k]) rua(e, k, u, v, p); const vp = pontes.size && pontes.get(k); if (vp) vao(e, vp, u, v, p, plano ? D.camada === 'transito' ? corCamada(e, e.info.transito.lot[vp.u.a] > e.info.transito.lot[vp.u.b] ? vp.u.a : vp.u.b) : '#7b8287' : '');
      const cc = plano ? corCamada(e, k) : null;
      if (e.zona[k] && !e.nivel[k]) { ctx.globalAlpha = .55; pinta([ponto(p, .06, .06), ponto(p, .94, .06), ponto(p, .94, .94), ponto(p, .06, .94)], ZCOR[e.zona[k]]); ctx.globalAlpha = 1; }
      // o que fica na frente da casa escolhida vira transparente, para ela aparecer
      const veu = u >= su && v >= sv && u - su <= 4 && v - sv <= 4 && Math.abs((u - su) - (v - sv)) <= 2 && k !== D.sel; if (veu) ctx.globalAlpha = .25;
      if (e.serv[k] === Sim.OBRA && !plano) { const q = frente.get(k); if (q) { if (q.o === minhaObra) ctx.globalAlpha = 1; faixaObra(e, q, u, v); } }
      else if (e.nivel[k] || e.serv[k]) {
        const b = base(u, v);
        if (plano) { pinta(b.topo, cc || 'rgba(120,120,120,.5)', '#ffffff88'); if (e.nivel[k]) caixa(b, 8 * e.nivel[k], '#e9e4d8', '#c9c2b2', cc || '#ddd'); }
        else {
          const nome = e.serv[k] ? ['', 'usina', 'represa', T.tipo[k] === '2' ? 'quiosque' : 'praca', 'escola-', 'saude-', 'bombeiro-', '', 'policia-', 'biblioteca-', 'quadra-'][e.serv[k]] + (e.serv[k] > 3 ? e.era[k] < 2 ? 0 : 2 : '') : nomePredio(e, k), sp = sprite(nome, e.nivel[k] === 1 && e.tipo[k] && nome.includes(Sim.tipoDe(e, k)?.id) ? .8 : .98);
          if (sp) poe(sp, b.frente[0], b.frente[1]);
          else if (e.serv[k] > 3) posto(b, e.serv[k]);
          else { pinta(b.topo, '#ddd3bf'); caixa(b, e.serv[k] ? 14 : 12 + 22 * (e.nivel[k] - 1), '#f3e3c8', '#cfae86', ZCOR[e.zona[k]] || '#8f8f8f'); }
          if (e.muro[k]) muro(p); if (e.tombo[k] && z >= .5) medalha(b.frente[0], b.frente[1] - 9 * z, 6 * z);
          if (z >= .75 && e.nivel[k] && e.info.acesso[k] < 0) aviso(b, '!');
        }
      } else { if (cc) pinta(p, cc, D.camada === 'transito' && e.rua[k] ? '#ffffffcc' : null); if (e.muro[k]) muro(p); if (e.ponto[k] && D.camada !== 'transito') parada(e, k, p); }
      if (e.mata[k]) { if (plano) { ctx.globalAlpha = .45; pinta(p, '#2f7a45'); ctx.globalAlpha = 1; } else mata(k, u, v, p); }
      if (veu) ctx.globalAlpha = 1;
      if (pv && pv.set.has(k)) pinta(p, pv.ok.has(k) ? 'rgba(255,246,190,.62)' : 'rgba(214,48,28,.55)', '#ffffffcc');
      if (k === D.sel) { ctx.lineWidth = 3; pinta(p, null, '#fff'); ctx.lineWidth = 1; }
    }
  }
  if (!plano) estaiadas(e); barcas(e); if (D.camada === 'nomes') divisas();
  if (D.camada === 'transito') for (const l of e.info.transito.linhas) {       // linhas de transporte por cima de tudo
    const c = l.casas.map(D.centro); ctx.lineCap = ctx.lineJoin = 'round';
    for (const [g, cor1] of [[7, '#fffdf6'], [4, PLACA[l.tipo][0]]]) { ctx.lineWidth = Math.max(g * .7, g * z); ctx.strokeStyle = cor1; ctx.beginPath(); c.forEach((q, i) => i ? ctx.lineTo(...q) : ctx.moveTo(...q)); ctx.stroke(); } ctx.lineCap = 'butt'; ctx.lineWidth = 1;
  }
  if (D.camada === 'historia') for (let k = 0; k < n * n; k++) if (e.tombo[k]) { const [x, y] = D.centro(k); if (x > -20 && y > -20 && x < W + 20 && y < H + 40) medalha(x, y - 8 * e.nivel[k] * z - 4 * z, Math.max(5, 9 * z)); }
  if (e.info.transito.paradas.size && z >= .5) for (const k of e.info.transito.paradas.keys()) if (D.camada === 'transito') { const [x, y] = D.centro(k); if (x > -20 && y > -20 && x < W + 20 && y < H + 60) { const [u, v] = gira(k % n, k / n | 0, n - 1); parada(e, k, quad(u, v)); } }
  for (let k = 0; k < n * n; k++) if (e.trinca[k]) {     // quadra rachada: placa de alerta por cima de tudo
    const [x, y0] = D.centro(k), r = D.zi < 0 ? 6 : Math.max(9, 12 * z), y = y0 - 26 * z; if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y + r * .8); ctx.lineTo(x - r, y + r * .8); ctx.closePath(); ctx.fillStyle = '#ffd23c'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#a22b13'; ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = '#a22b13'; ctx.font = `800 ${r * 1.25}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('!', x, y + r * .6);
  }
  if (D.plantar) for (const k of D.plantar) {          // onde plantar para segurar a encosta
    const [x, y] = D.centro(k), r = Math.max(5, 9 * z); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = '#35c463'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.lineWidth = 1;
  }
  if (D.tuneis) {                                       // lugares de túnel, por cima de tudo
    const tam = Math.max(4, 9 * z);
    if (D.par) { const [a, b] = D.par.map(D.centro); ctx.lineCap = 'round'; for (const [l, c] of [[8, '#12312f'], [4, '#ffd23c']]) { ctx.lineWidth = Math.max(3, l * z); ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); } ctx.lineCap = 'butt'; }
    for (const [k, t] of D.tuneis) {
      const [x, y] = D.centro(k); if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
      const forte = t.perto || (D.par && D.par.includes(k));
      ctx.beginPath(); ctx.arc(x, y, forte ? tam * 1.35 : tam, 0, 7); ctx.fillStyle = forte ? '#ffd23c' : '#fff3c0'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#12312f'; ctx.stroke();
    }
    ctx.lineWidth = 1;
  }
  D.ms = performance.now() - t0; D.desenhadas = q;
};
// Selo dourado de prédio tombado, com estrela.
function medalha(x, y, r) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = '#f4b230'; ctx.fill(); ctx.lineWidth = Math.max(1, r * .22); ctx.strokeStyle = '#7a4d05'; ctx.stroke(); ctx.lineWidth = 1;
  ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .28 : r * .66; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } ctx.closePath(); ctx.fillStyle = '#7a4d05'; ctx.fill();
}
// Muro de contenção: faixa de pedra nas duas bordas da frente da casa.
function muro(p) {
  const h = Math.max(3, 9 * Z()), b = [ponto(p, .02, .98), ponto(p, .98, .98), ponto(p, .98, .02)];
  for (const [i, c] of [[0, '#8f959b'], [1, '#b9bec2']]) { const a = b[i], d = b[i + 1]; pinta([a, d, [d[0], d[1] - h], [a[0], a[1] - h]], c, '#5d646a'); }
}
function aviso(b, t) { ctx.fillStyle = '#a22b13'; ctx.font = `700 ${14 * Z()}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText(t, b.frente[0], b.frente[1] - 30 * Z()); }
function espuma(u, v, p) {
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2.4 * Z(); ctx.beginPath();
  const terra = (a, b) => a >= 0 && b >= 0 && a < n && b < n && !T.agua[casa(a, b)];
  const l = (a, b) => { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); };
  if (terra(u, v - 1)) l(ponto(p, 0, .1), ponto(p, 1, .1)); if (terra(u - 1, v)) l(ponto(p, .1, 0), ponto(p, .1, 1));
  if (terra(u, v + 1)) l(ponto(p, 0, .9), ponto(p, 1, .9)); if (terra(u + 1, v)) l(ponto(p, .9, 0), ponto(p, .9, 1));
  ctx.stroke(); ctx.lineWidth = 1;
}

// ---------- ar: nuvens, brilho do mar, chuva ----------
const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
let nuvem; const nuvens = Array.from({ length: 6 }, (_, i) => ({ x: i * .21, y: (i * .37) % 1, t: .7 + (i % 3) * .3 }));
// Alfinete por cima dos prédios, para a casa escolhida nunca ficar escondida.
function alfinete(t) {
  if (D.sel < 0) return; const [x, y0] = D.centro(D.sel), y = y0 - (calmo ? 4 : 4 + Math.abs(Math.sin(t / 260)) * 9);
  actx.beginPath(); actx.ellipse(x, y0, 11, 5.5, 0, 0, 7); actx.strokeStyle = '#fff'; actx.lineWidth = 3; actx.stroke();
  actx.beginPath(); actx.moveTo(x, y); actx.bezierCurveTo(x - 5, y - 16, x - 17, y - 22, x - 17, y - 35); actx.arc(x, y - 35, 17, Math.PI, 0); actx.bezierCurveTo(x + 17, y - 22, x + 5, y - 16, x, y); actx.closePath();
  actx.fillStyle = '#ee5f3b'; actx.fill(); actx.stroke(); actx.beginPath(); actx.arc(x, y - 35, 6, 0, 7); actx.fillStyle = '#fff'; actx.fill(); actx.lineWidth = 1;
}
D.arQuadro = function (t, chovendo) {
  actx.setTransform(dpr, 0, 0, dpr, 0, 0); actx.clearRect(0, 0, W, H); if (calmo) { placas(); alfinete(t); return; }
  if (!nuvem) { nuvem = document.createElement('canvas'); nuvem.width = 360; nuvem.height = 150; const g = nuvem.getContext('2d'); for (const [x, y, r] of [[90, 90, 55], [150, 70, 65], [220, 82, 60], [275, 98, 42]]) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,.62)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 360, 150); } }
  if (D.camada === '') {
    const z = Z(), larg = n * TW * z, a = z > 1.4 ? .25 : .6;
    actx.globalAlpha = a; for (const q of nuvens) { const x = ((q.x + t * .0000035 / q.t) % 1) * larg * 1.3 - larg * .65 - D.cx + W / 2, y = q.y * n * TH * z * .8 - 260 * z - D.cy + H / 2; actx.drawImage(nuvem, x, y, 360 * q.t * z, 150 * q.t * z); } actx.globalAlpha = 1;
    // brilhos no mar
    actx.fillStyle = 'rgba(255,255,255,.8)'; const seg = Math.floor(t / 900);
    for (let i = 0; i < 90; i++) { const k = (i * 7919 + seg * 104729 + i * i * 31) % (n * n); if (prof[k] < 2) continue; const [x, y] = D.centro(k); if (x < 0 || y < 0 || x > W || y > H) continue; const f = Math.sin((t % 900) / 900 * Math.PI); actx.globalAlpha = f * .7; actx.fillRect(x - 5 * z, y, 10 * z * f, 1.4 * z); }
    actx.globalAlpha = 1;
  }
  if (chovendo) { actx.fillStyle = 'rgba(24,44,66,.24)'; actx.fillRect(0, 0, W, H); actx.strokeStyle = 'rgba(225,238,250,.55)'; actx.beginPath(); for (let i = 0; i < 260; i++) { const x = (i * 97.3 + t * .22) % (W + 80), y = (i * 53.9 + t * (.9 + i % 5 * .1)) % (H + 40); actx.moveTo(x, y - 40); actx.lineTo(x - 5, y - 20); } actx.stroke(); }
  placas(); alfinete(t);
};

D.mini = function (c) {
  const g = c.getContext('2d'), im = g.createImageData(n, n), e = cidade, pontes = Sim.casasPontes(e);
  for (let k = 0; k < n * n; k++) {
    let q = T.agua[k] ? [38, 132, 180] : T.tipo[k] === '2' ? [240, 220, 170] : T.tipo[k] === '4' ? [140, 126, 120] : e.mata[k] ? [52, 118, 66] : [158, 196, 112];
    if (e.rua[k]) { q = [70, 74, 78]; if (D.camada === 'transito') { const v = e.info.transito.lot[k]; q = v > Transito.PARADA ? [230, 50, 40] : v > Transito.CHEIA ? [250, 200, 60] : [110, 230, 130]; } } else if (e.serv[k]) q = [190, 60, 160]; else if (e.zona[k]) { q = [[0, 0, 0], [84, 205, 106], [70, 170, 240], [250, 190, 60]][e.zona[k]]; if (!e.nivel[k]) q = q.map(x => x * .75); }
    if (!T.agua[k] && !Sim.aberto(e, k)) q = q.map(x => x * .55 + 50);
    if ((D.camada === 'nomes' || c.id === 'grande') && !T.agua[k] && [k % n < n - 1 ? k + 1 : k, k + n].some(x => x < n * n && !T.agua[x] && T.regiao[x] !== T.regiao[k])) q = [255, 210, 60];
    if (pontes.has(k)) q = [70, 74, 78]; if (D.tuneis && D.tuneis.has(k)) q = [255, 210, 60];
    im.data.set([...q, 255], k * 4);
  }
  const o = document.createElement('canvas'); o.width = o.height = n; o.getContext('2d').putImageData(im, 0, 0);
  g.imageSmoothingEnabled = false; g.drawImage(o, 0, 0, c.width, c.height);
  const k = D.achar(W / 2, H / 2); if (k >= 0) { const f = c.width / n; g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect((k % n) * f - 9, (k / n | 0) * f - 9, 18, 18); }
};
// Mapa grande: o mapinha com o nome de cada bairro no lugar livre mais perto dele. Devolve as etiquetas, para o clique.
D.mapao = function (c) {
  D.mini(c); const g = c.getContext('2d'), f = c.width / n, px = c.width / (c.clientWidth || 600), alt = 21 * px, postos = []; g.font = `700 ${13 * px}px "Segoe UI",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const voltas = [[0, 0]]; for (let r = 12; r <= 150; r += 9) for (let a = 0; a < 16; a++) voltas.push([Math.cos(a * Math.PI / 8) * r * px * 1.5, Math.sin(a * Math.PI / 8) * r * px]); voltas.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  Sim.BAIRROS.map((b, r) => ({ r, nome: b.nome, x: (T.meio[r] % n + .5) * f, y: ((T.meio[r] / n | 0) + .5) * f, l: g.measureText(b.nome).width + 12 * px })).sort((a, b) => T.planas[b.r] - T.planas[a.r]).forEach(q => {
    const livre = ([dx, dy]) => { const x = q.x + dx, y = q.y + dy; return x - q.l / 2 > 2 && x + q.l / 2 < c.width - 2 && y - alt / 2 > 2 && y + alt / 2 < c.height - 2 && !postos.some(p => Math.abs(p.x - x) < (p.l + q.l) / 2 + 2 * px && Math.abs(p.y - y) < alt + 2 * px); };
    const [dx, dy] = voltas.find(livre) || [0, 0]; postos.push({ r: q.r, x: q.x + dx, y: q.y + dy, l: q.l, a: alt, ox: q.x, oy: q.y });
  });
  for (const p of postos) if (Math.hypot(p.x - p.ox, p.y - p.oy) > 14 * px) { g.strokeStyle = '#fffdf6'; g.lineWidth = 2 * px; g.beginPath(); g.moveTo(p.ox, p.oy); g.lineTo(p.x, p.y); g.stroke(); g.fillStyle = '#fffdf6'; g.beginPath(); g.arc(p.ox, p.oy, 3.5 * px, 0, 7); g.fill(); }
  for (const p of postos) { const ab = Sim.temBairro(cidade, p.r); g.beginPath(); g.roundRect(p.x - p.l / 2, p.y - alt / 2, p.l, alt, 6 * px); g.fillStyle = ab ? '#fffdf6' : '#d3d8d0e0'; g.fill(); g.strokeStyle = ab ? '#12312f' : '#12312f55'; g.lineWidth = px; g.stroke(); g.fillStyle = '#12312f'; g.fillText(Sim.BAIRROS[p.r].nome, p.x, p.y); }
  return postos;
};
})();
