// Simulação da cidade. Sem tela: roda igual no navegador e no Node (testes).
(function () {
'use strict';
if (typeof require === 'function' && !globalThis.Metas) require('./metas.js');
if (typeof require === 'function' && !globalThis.Transito) require('./transito.js');
const Metas = globalThis.Metas, Transito = globalThis.Transito, LINHAS = Transito.LINHAS;
const PONTOS = { bonde: 1, onibus: 2, metro: 3 };
const R = 1, C = 2, I = 3;
const USINA = 1, REPRESA = 2, PRACA = 3, ESCOLA = 4, SAUDE = 5, BOMBEIRO = 6;
const POSTOS = { escola: ESCOLA, saude: SAUDE, bombeiro: BOMBEIRO }, ALCANCE = 18;   // alcance em casas de rua
const POP = [0, 20, 80, 240], EMP = { [C]: [0, 8, 40, 140], [I]: [0, 20, 50, 120] };
// Tipos de comércio e indústria: o lugar decide. rende: imposto; valoriza: quanto soma ao terreno em volta; suja: quanto desvaloriza.
const TIPOS = {
  [2]: [
    { id: 'loja', nomes: ['Lojas', 'Lojas', 'Galeria', 'Escritórios'], rende: 1, valoriza: 0, efeito: 'Comércio comum do bairro' },
    { id: 'mercado', nomes: ['Mercado', 'Mercado', 'Supermercado', 'Shopping'], rende: 1.1, valoriza: 0.05, efeito: 'Valoriza um pouco as casas em volta' },
    { id: 'hotel', nomes: ['Hotel', 'Hotel', 'Hotel', 'Hotel'], rende: 1.6, valoriza: 0, efeito: 'Nasce perto da praia ou da lagoa e paga 60% mais imposto' },
    { id: 'teatro', nomes: ['Teatro', 'Cinema', 'Cinema', 'Centro cultural'], rende: 0.8, valoriza: 0.12, efeito: 'Nasce perto de praça e valoriza bastante a vizinhança' }],
  [3]: [
    { id: 'fabrica', nomes: ['Fábrica de tecidos', 'Fábrica de tecidos', 'Fábrica', 'Galpão logístico'], rende: 1, suja: 1, efeito: 'Indústria comum: desvaloriza os vizinhos' },
    { id: 'alimentos', nomes: ['Moinho', 'Fábrica de doces', 'Fábrica de bebidas', 'Fábrica de alimentos'], rende: 1, suja: 0.5, efeito: 'Incomoda metade do normal' },
    { id: 'estaleiro', nomes: ['Estaleiro', 'Estaleiro', 'Estaleiro', 'Estaleiro'], rende: 1.5, suja: 1.3, efeito: 'Nasce perto da água, paga 50% mais imposto e incomoda mais' },
    { id: 'oficina', nomes: ['Oficinas', 'Gráfica', 'Gráfica', 'Empresa de tecnologia'], rende: 0.9, suja: 0.25, efeito: 'Quase não incomoda os vizinhos' }]
};
const ERAS = [
  { ano: 1900, nome: 'Belle Époque' }, { ano: 1930, nome: 'Art déco' },
  { ano: 1950, nome: 'Modernismo' }, { ano: 1980, nome: 'Contemporâneo' }];
const CUSTO = { rua: 10, avenida: 40, bonde: LINHAS[1].custo, onibus: LINHAS[2].custo, metro: LINHAS[3].custo, zona: 5, usina: 3000, represa: 1500, praca: 120, mata: 8, demolir: 2, reflorestar: 20, tunel: 180, contencao: 80, escola: 900, saude: 1100, bombeiro: 1000 };
// Usina e represa: parte fixa + parte conforme o uso. Morador: custa pouco na vila e mais na cidade grande.
const MANUT = { rua: 0.35, avenida: 0.9, usina: 20, usinaUso: 40, represa: 10, represaUso: 15, praca: 3, tunel: 2, muro: 1, escola: 8, saude: 9, bombeiro: 8, morador: 0.03, moradorGrande: 0.06 };
const EMPREGO_CENTRO = 200;                       // empregos no Centro e no porto, fora do mapa
const VERBA = 60, VERBA_ATE = 3000;               // o Rio era a capital federal: ajuda enquanto a cidade é pequena
const EMPRESTIMO = { valor: 5000, juros: 0.01, meses: 120 };   // parcela fixa com juros de 1% ao mês
EMPRESTIMO.parcela = Math.round(EMPRESTIMO.valor * EMPRESTIMO.juros / (1 - Math.pow(1 + EMPRESTIMO.juros, -EMPRESTIMO.meses)));
const CAP_USINA = 6000, AGUA_POR_MATA = 70, RAIO_AGUA = 4;
const RISCO = 0.15, PERIGO = 0.3, INCL_RISCO = 12;   // acima de RISCO a encosta pode rachar; acima de PERIGO é urgente
const INCL_RUA = 30, INCL_ZONA = 24, INCL_SERVICO = 14;
const LIMITE_DIVIDA = -5000;

// Bairros à venda, na ordem do mapa. com/ind: multiplica o imposto de lá; valor: soma ao terreno; agua: multiplica todas as represas.
const BAIRROS = [
  { nome: 'Zona Sul', preco: 0, bonus: '' },
  { nome: 'Glória e Catete', preco: 8000, valor: 0.1, bonus: 'Terreno 10 pontos mais valorizado' },
  { nome: 'Santa Teresa', preco: 6000, valor: 0.15, bonus: 'Terreno 15 pontos mais valorizado' },
  { nome: 'Centro', preco: 40000, com: 1.4, bonus: 'Comércio paga 40% mais imposto' },
  { nome: 'Porto', preco: 25000, ind: 1.4, bonus: 'Indústria paga 40% mais imposto' },
  { nome: 'Rio Comprido', preco: 20000, valor: 0.05, bonus: 'Terreno 5 pontos mais valorizado' },
  { nome: 'São Cristóvão', preco: 30000, ind: 1.25, bonus: 'Indústria paga 25% mais imposto' },
  { nome: 'Maracanã e Vila Isabel', preco: 40000, com: 1.15, bonus: 'Comércio paga 15% mais imposto' },
  { nome: 'Tijuca', preco: 25000, valor: 0.1, bonus: 'Terreno 10 pontos mais valorizado' },
  { nome: 'Floresta da Tijuca', preco: 10000, agua: 1.3, bonus: 'Todas as represas dão 30% mais água' },
  { nome: 'Gávea e Leblon', preco: 20000, valor: 0.15, bonus: 'Terreno 15 pontos mais valorizado' },
  { nome: 'Serra do Grajaú', preco: 8000, agua: 1.15, bonus: 'Todas as represas dão 15% mais água' },
  { nome: 'Méier', preco: 35000, com: 1.25, bonus: 'Comércio paga 25% mais imposto' },
  { nome: 'Engenho de Dentro', preco: 20000, ind: 1.15, bonus: 'Indústria paga 15% mais imposto' },
  { nome: 'Del Castilho e Inhaúma', preco: 45000, com: 1.15, bonus: 'Comércio paga 15% mais imposto' },
  { nome: 'Bonsucesso e Manguinhos', preco: 50000, ind: 1.3, bonus: 'O maior terreno plano; indústria paga 30% mais imposto' },
  { nome: 'Caju', preco: 35000, ind: 1.4, bonus: 'Indústria paga 40% mais imposto' },
  { nome: 'Alto da Boa Vista', preco: 12000, agua: 1.25, bonus: 'Todas as represas dão 25% mais água' },
  { nome: 'São Conrado', preco: 15000, valor: 0.2, bonus: 'Terreno 20 pontos mais valorizado' }];
const TODOS = (1 << BAIRROS.length) - 1;
// Programas da prefeitura: um bit cada em e.programas. Custo por mês = fixo + porMorador * moradores.
const PROGRAMAS = [
  { id: 'ar', nome: 'Ar limpo', fixo: 20, porMorador: 0.006, bom: 'Fábricas e usinas incomodam 40% menos', ruim: 'A indústria cresce mais devagar' },
  { id: 'encosta', nome: 'Encosta segura', fixo: 15, porMorador: 0.004, bom: 'O risco de deslizamento cai 40%', ruim: '' },
  { id: 'escola', nome: 'Escola integral', fixo: 20, porMorador: 0.006, bom: 'Cada escola atende ruas 50% mais longe', ruim: '' },
  { id: 'saude', nome: 'Saúde em casa', fixo: 20, porMorador: 0.006, bom: 'Cada posto de saúde atende ruas 50% mais longe', ruim: '' },
  { id: 'banho', nome: 'Banho curto', fixo: 10, porMorador: 0.002, bom: 'A cidade gasta 25% menos água', ruim: 'A nota do povo cai 4 pontos' },
  { id: 'festa', nome: 'Festa de rua', fixo: 30, porMorador: 0.006, bom: 'Comércio paga 15% mais imposto e a nota sobe 3 pontos', ruim: 'Moradia colada no comércio perde valor pelo barulho' }];
const ligado = (e, id) => (e.programas >> PROGRAMAS.findIndex(p => p.id === id)) & 1;
function programa(e, i, liga) { if (!PROGRAMAS[i]) return; e.programas = liga ? e.programas | 1 << i : e.programas & ~(1 << i); recalcular(e); }
const custoPrograma = (e, i) => NIVEIS[e.dif || 0].gasto * (PROGRAMAS[i].fixo + PROGRAMAS[i].porMorador * (e.info ? e.info.pop : 0));
// Dificuldade: caixa inicial, tamanho da verba federal e peso dos gastos do mês.
const NIVEIS = [{ nome: 'Tranquila', caixa: 20000, verba: 1, gasto: 1 }, { nome: 'Normal', caixa: 16000, verba: 0.8, gasto: 1.2 }, { nome: 'Difícil', caixa: 13000, verba: 0.6, gasto: 1.3 }];

function nova(mapaId, semente, dif = 0) {
  const mapa = globalThis.MAPAS[mapaId], n = mapa.n, t = n * n;
  const e = {
    abertos: 1, programas: 0, avisoServ: 0, fogos: 0, salvos: 0, v: 1, mapa: mapaId, n, dif, mes: 0, caixa: NIVEIS[dif].caixa, imposto: 9, divida: 0, parcela: 0, rng: (semente ?? 1) >>> 0, fim: false,
    rua: new Uint8Array(t), ponto: new Uint8Array(t), zona: new Uint8Array(t), nivel: new Uint8Array(t), era: new Uint8Array(t),
    vari: new Uint8Array(t), tipo: new Uint8Array(t), muro: new Uint8Array(t), trinca: new Uint8Array(t), perdidas: 0, serv: new Uint8Array(t), mata: new Uint8Array(t), tuneis: [], noticias: []
  };
  for (let k = 0; k < t; k++) e.mata[k] = mapa.tipo[k] === '3' ? 1 : 0;
  Metas.iniciar(e); preparar(e); recalcular(e);
  return e;
}

// Dados fixos do terreno, derivados do mapa (não vão para o arquivo salvo).
const terrenos = {};
function terreno(id) {
  if (terrenos[id]) return terrenos[id];
  const m = globalThis.MAPAS[id], n = m.n, t = n * n;
  const incl = new Float32Array(t), alt = new Float32Array(t), agua = new Uint8Array(t), distAgua = new Uint8Array(t).fill(99), distOrla = new Uint8Array(t).fill(99);   // orla: areia ou água, o que vier antes
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = m.alt[y * (n + 1) + x], b = m.alt[y * (n + 1) + x + 1], c = m.alt[(y + 1) * (n + 1) + x], d = m.alt[(y + 1) * (n + 1) + x + 1];
    const k = y * n + x;
    incl[k] = Math.max(a, b, c, d) - Math.min(a, b, c, d); alt[k] = (a + b + c + d) / 4; agua[k] = m.tipo[k] === '1' ? 1 : 0;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++)
    perto(n, x, y, 6, (q, d) => { if (agua[q] && d < distAgua[y * n + x]) distAgua[y * n + x] = d; if ((agua[q] || m.tipo[q] === '2') && d < distOrla[y * n + x]) distOrla[y * n + x] = d; });
  const regiao = Uint8Array.from(m.regiao, c => parseInt(c, 36)), planas = BAIRROS.map(() => 0), vizinhos = BAIRROS.map(() => new Set()), soma = BAIRROS.map(() => [0, 0, 0]);
  for (let k = 0; k < t; k++) {
    if (agua[k]) continue; const r = regiao[k]; soma[r][0] += k % n; soma[r][1] += k / n | 0; soma[r][2]++;
    if (incl[k] <= INCL_RISCO && m.tipo[k] === '0') planas[r]++;
    for (const q of viz4(n, k)) if (!agua[q] && regiao[q] !== r) vizinhos[r].add(regiao[q]);
  }
  // casa do próprio bairro mais perto do meio dele: onde vai o nome
  const meio = BAIRROS.map(() => -1), dist = BAIRROS.map(() => 1e9);
  for (let k = 0; k < t; k++) { if (agua[k]) continue; const r = regiao[k], [a, b, c] = soma[r], d = (k % n - a / c) ** 2 + ((k / n | 0) - b / c) ** 2; if (d < dist[r]) { dist[r] = d; meio[r] = k; } }
  return (terrenos[id] = { incl, alt, agua, distAgua, distOrla, tipo: m.tipo, regiao, planas, vizinhos, meio });
}
function preparar(e) {
  Object.defineProperty(e, 'ter', { value: terreno(e.mapa), enumerable: false, configurable: true });
  Object.defineProperty(e, 'info', { value: {}, enumerable: false, writable: true, configurable: true });
}
function perto(n, x, y, raio, f) {
  for (let j = Math.max(0, y - raio); j <= Math.min(n - 1, y + raio); j++)
    for (let i = Math.max(0, x - raio); i <= Math.min(n - 1, x + raio); i++) f(j * n + i, Math.max(Math.abs(i - x), Math.abs(j - y)));
}
function viz4(n, k) {
  const x = k % n, r = [];
  if (x > 0) r.push(k - 1); if (x < n - 1) r.push(k + 1); if (k >= n) r.push(k - n); if (k < n * (n - 1)) r.push(k + n);
  return r;
}
function sorteio(e) {
  e.rng = (e.rng + 0x6D2B79F5) >>> 0;
  let t = e.rng; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ano = e => 1900 + Math.floor(e.mes / 12);
function eraAtual(e) { const a = ano(e); let r = 0; ERAS.forEach((q, i) => { if (a >= q.ano) r = i; }); return r; }
function noticia(e, texto, k, tipo) { e.noticias.unshift({ mes: e.mes, texto, k: k ?? -1, tipo: tipo || 'info' }); e.noticias.length = Math.min(e.noticias.length, 30); }

// ---------- bairros ----------
const aberto = (e, k) => (e.abertos >> e.ter.regiao[k]) & 1;
const quantosAbertos = e => BAIRROS.filter((_, r) => r && (e.abertos >> r) & 1).length;
// Cada bairro aberto encarece o próximo.
const precoBairro = (e, r) => Math.round(BAIRROS[r].preco * (1 + 0.25 * quantosAbertos(e)) / 100) * 100;
function podeAbrir(e, r) {
  if (!BAIRROS[r] || (e.abertos >> r) & 1) return { ok: false, motivo: 'Já está aberto' };
  const preco = precoBairro(e, r);
  if (![...e.ter.vizinhos[r]].some(q => (e.abertos >> q) & 1)) return { ok: false, preco, longe: true, motivo: 'Abra antes um bairro vizinho' };
  if (e.caixa < preco) return { ok: false, preco, motivo: 'Falta dinheiro' };
  return { ok: !e.fim, preco, motivo: e.fim ? 'A cidade faliu' : '' };
}
function abrirBairro(e, r) {
  const q = podeAbrir(e, r); if (!q.ok) return q;
  e.caixa -= q.preco; e.abertos |= 1 << r; noticia(e, `Bairro aberto: ${BAIRROS[r].nome}. ${BAIRROS[r].bonus}.`, e.ter.meio[r], 'meta'); recalcular(e); return q;
}
const fechado = (e, k) => `Bairro fechado: ${BAIRROS[e.ter.regiao[k]].nome}`;

// ---------- construir ----------
// Devolve {ok, custo, motivo}. Com aplicar=false só consulta.
function agir(e, acao, k, aplicar) {
  const T = e.ter, nao = motivo => ({ ok: false, custo: 0, motivo });
  if (k < 0 || k >= e.n * e.n) return nao('Fora do mapa');
  if (e.fim) return nao('A cidade faliu');
  if (T.agua[k]) return nao('É água');
  if (!aberto(e, k)) return nao(fechado(e, k));
  const ocupado = e.rua[k] || e.serv[k] || e.nivel[k], limpar = e.mata[k] ? CUSTO.mata : 0;
  let custo = 0, fazer;
  if (acao === 'rua') {
    if (e.rua[k]) return nao('Já tem rua');
    if (ocupado) return nao('Já tem construção');
    if (T.incl[k] > INCL_RUA) return nao('Íngreme demais: use um túnel');
    custo = Math.round(CUSTO.rua * (1 + T.incl[k] / 10)) + limpar;
    fazer = () => { e.rua[k] = 1; e.zona[k] = 0; e.mata[k] = 0; };
  } else if (acao === 'avenida') {                     // alarga a rua que existe ou já nasce larga
    if (e.rua[k] === 2) return nao('Já é avenida');
    if (!e.rua[k] && ocupado) return nao('Já tem construção');
    if (T.incl[k] > INCL_RUA) return nao('Íngreme demais: use um túnel');
    custo = Math.round((CUSTO.avenida + (e.rua[k] ? 0 : CUSTO.rua)) * (1 + T.incl[k] / 10)) + limpar;
    fazer = () => { e.rua[k] = 2; e.zona[k] = 0; e.mata[k] = 0; };
  } else if (PONTOS[acao]) {
    const L = LINHAS[PONTOS[acao]];
    if (ano(e) < L.ano) return nao(`${L.nome} só a partir de ${L.ano}`);
    if (!e.rua[k]) return nao('A parada fica em cima de uma rua');
    if (e.ponto[k] === PONTOS[acao]) return nao('Já tem parada aqui');
    custo = L.custo; fazer = () => { e.ponto[k] = PONTOS[acao]; };
  } else if (acao === 'res' || acao === 'com' || acao === 'ind') {
    const z = { res: R, com: C, ind: I }[acao];
    if (ocupado) return nao('Já tem construção');
    if (e.zona[k] === z) return nao('Já é desta zona');
    if (T.incl[k] > INCL_ZONA) return nao('Encosta íngreme demais');
    if (z === I && T.incl[k] > INCL_SERVICO) return nao('Indústria precisa de terreno plano');
    custo = CUSTO.zona + limpar; fazer = () => { e.zona[k] = z; e.mata[k] = 0; };
  } else if (acao === 'usina' || acao === 'represa' || acao === 'praca' || POSTOS[acao]) {
    if (ocupado) return nao('Já tem construção');
    if (T.incl[k] > (acao === 'represa' ? INCL_RUA : INCL_SERVICO)) return nao('Terreno íngreme demais');
    if (acao === 'represa' && matasPerto(e, k) < 15) return nao('A água nasce na mata: escolha um ponto cercado de floresta');
    custo = CUSTO[acao] + limpar;
    fazer = () => { e.serv[k] = { usina: USINA, represa: REPRESA, praca: PRACA, ...POSTOS }[acao]; e.era[k] = eraAtual(e); e.zona[k] = 0; e.mata[k] = 0; };
  } else if (acao === 'demolir') {
    if (!ocupado && !e.zona[k] && !e.muro[k]) return nao('Nada para demolir');
    custo = CUSTO.demolir * (1 + e.nivel[k] * 5);
    fazer = () => {
      if (e.ponto[k]) { e.ponto[k] = 0; return; }        // primeiro sai a parada, a rua fica
      if (e.rua[k]) e.tuneis = e.tuneis.filter(t => t.a !== k && t.b !== k);
      e.rua[k] = e.zona[k] = e.nivel[k] = e.serv[k] = e.muro[k] = e.trinca[k] = 0;
    };
  } else if (acao === 'contencao') {
    if (e.muro[k]) return nao('Já tem contenção');
    if (e.rua[k] || e.serv[k]) return nao('Use em quadras de moradia, comércio ou indústria');
    if (T.incl[k] <= INCL_RISCO) return nao('Terreno firme: não precisa');
    if (e.mata[k]) return nao('A mata já segura este ponto');
    custo = CUSTO.contencao; fazer = () => { e.muro[k] = 1; e.trinca[k] = 0; };
  } else if (acao === 'mata') {
    if (e.mata[k]) return nao('Já é mata');
    if (ocupado || e.zona[k]) return nao('Demola antes');
    if (T.tipo[k] === '2' || T.tipo[k] === '4') return nao('Aqui a mata não pega');
    custo = CUSTO.reflorestar; fazer = () => { e.mata[k] = 1; };
  } else return nao('Ação desconhecida');
  if (custo > e.caixa) return { ok: false, custo, motivo: 'Falta dinheiro' };
  if (aplicar) { e.caixa -= custo; fazer(); }
  return { ok: true, custo };
}
function casasTunel(e, a, b) {
  const n = e.n, ax = a % n, ay = a / n | 0, bx = b % n, by = b / n | 0;
  if (a === b || (ax !== bx && ay !== by)) return null;
  const d = Math.max(Math.abs(ax - bx), Math.abs(ay - by)), px = Math.sign(bx - ax), py = Math.sign(by - ay), r = [];
  for (let i = 0; i <= d; i++) r.push((ay + py * i) * n + ax + px * i);
  return r;
}
function tunel(e, a, b, aplicar) {
  const nao = motivo => ({ ok: false, custo: 0, motivo }), L = casasTunel(e, a, b), T = e.ter;
  if (e.fim) return nao('A cidade faliu');
  if (!L || L.length < 3) return nao('Arraste em linha reta, de um lado ao outro do morro');
  for (const k of [a, b]) {
    if (T.agua[k]) return nao('A boca do túnel não pode ficar na água');
    if (!aberto(e, k)) return nao(fechado(e, k));
    if (e.serv[k] || e.nivel[k]) return nao('Boca do túnel ocupada');
    if (T.incl[k] > INCL_RUA) return nao('Boca do túnel íngreme demais');
  }
  const teto = Math.max(T.alt[a], T.alt[b]);
  for (const k of L.slice(1, -1)) if (T.agua[k] || T.alt[k] < teto + 4) return nao('Falta morro por cima desse trecho');
  if (e.tuneis.some(t => (t.a === a && t.b === b) || (t.a === b && t.b === a))) return nao('Esse túnel já existe');
  const custo = CUSTO.tunel * L.length;
  if (custo > e.caixa) return { ok: false, custo, motivo: 'Falta dinheiro' };
  if (aplicar) {
    e.caixa -= custo; e.tuneis.push({ a, b, c: L.length });
    for (const k of [a, b]) { e.rua[k] = e.rua[k] || 1; e.zona[k] = 0; e.mata[k] = 0; }
  }
  return { ok: true, custo };
}
// Onde dá para furar: boca -> outra ponta do túnel mais curto. Só bocas em terreno quase plano, onde cabe um bairro.
function lugaresTunel(e) {
  const n = e.n, T = e.ter, r = new Map();
  const anota = (a, b, d) => { const q = r.get(a); if (!q || d < q.d) r.set(a, { b, d }); };
  for (let a = 0; a < n * n; a++) {
    if (T.agua[a] || T.incl[a] > INCL_SERVICO) continue;
    for (const p of [1, n]) for (let d = 3; d <= 24; d++) {
      const b = a + p * d; if (b >= n * n || (p === 1 && (b / n | 0) !== (a / n | 0))) break;
      if (T.agua[b] || T.incl[b] > INCL_SERVICO) continue;
      const q = tunel(e, a, b, false); if (q.ok || q.motivo === 'Falta dinheiro') { anota(a, b, d); anota(b, a, d); break; }
    }
  }
  for (const [a, q] of r) { q.perto = false; perto(n, a % n, a / n | 0, 3, k => { if (e.rua[k]) q.perto = true; }); }
  return r;
}
function matasPerto(e, k) { let s = 0; perto(e.n, k % e.n, k / e.n | 0, RAIO_AGUA, q => { s += e.mata[q]; }); return s; }

// O lugar decide o tipo; a conta usa só a posição e o mês, então a mesma cidade dá sempre o mesmo resultado.
function escolherTipo(e, k, semente) {
  const z = e.zona[k]; if (z !== C && z !== I) return 0;
  let h = Math.imul(k + 1, 0x9E3779B1) ^ Math.imul(semente + 7, 0x85EBCA6B); h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12;
  const s = (h >>> 0) / 4294967296, agua = e.ter.distAgua[k];
  if (z === I) return agua <= 3 && s < 0.55 ? 2 : s < 0.35 ? 1 : s < 0.65 ? 3 : 0;
  let praca = false; perto(e.n, k % e.n, k / e.n | 0, 3, q => { if (e.serv[q] === PRACA) praca = true; });
  return e.ter.distOrla[k] <= 2 && s < 0.5 ? 2 : praca && s < 0.45 ? 3 : s > 0.7 ? 1 : 0;
}
const tipoDe = (e, k) => (TIPOS[e.zona[k]] || [])[e.tipo[k]] || null;

// ---------- redes, valor e demanda ----------
function recalcular(e) {
  const n = e.n, t = n * n, T = e.ter;
  const luz = new Uint8Array(t), agua = new Uint8Array(t), acesso = new Int32Array(t).fill(-1), valor = new Float32Array(t);
  const usa = k => e.nivel[k] ? (e.zona[k] === R ? POP : EMP[e.zona[k]])[e.nivel[k]] : 0;
  const porRua = new Map();
  for (let k = 0; k < t; k++) if (e.zona[k] || e.serv[k]) {
    let melhor = 9, x = k % n, y = k / n | 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const d = Math.abs(i) + Math.abs(j), X = x + i, Y = y + j;
      if (!d || d > 2 || d >= melhor || X < 0 || Y < 0 || X >= n || Y >= n) continue;
      if (e.rua[Y * n + X]) { melhor = d; acesso[k] = Y * n + X; }
    }
    if (acesso[k] >= 0) { if (!porRua.has(acesso[k])) porRua.set(acesso[k], []); porRua.get(acesso[k]).push(k); }
  }
  const liga = new Map();
  for (const u of e.tuneis) { for (const [a, b] of [[u.a, u.b], [u.b, u.a]]) { if (!liga.has(a)) liga.set(a, []); liga.get(a).push(b); } }
  const rede = (tipo, saida, capDe) => {
    // Capacidade somada por malha de ruas; quem está mais perto da fonte recebe primeiro.
    const visto = new Uint8Array(t); let capTotal = 0, usoTotal = 0;
    for (let f = 0; f < t; f++) {
      if (e.serv[f] !== tipo) continue;
      capTotal += capDe(f);
      if (acesso[f] < 0 || visto[acesso[f]]) continue;
      const fila = [acesso[f]]; visto[acesso[f]] = 1; let cap = 0;
      for (let i = 0; i < fila.length; i++) {
        for (const k of porRua.get(fila[i]) || []) if (e.serv[k] === tipo) cap += capDe(k);
        for (const q of viz4(n, fila[i]).concat(liga.get(fila[i]) || [])) if (e.rua[q] && !visto[q]) { visto[q] = 1; fila.push(q); }
      }
      for (const r of fila) for (const k of porRua.get(r) || []) {
        if (e.serv[k]) { saida[k] = 1; continue; }
        const u = Math.max(usa(k), 1) * (tipo === REPRESA && economia ? 0.75 : 1);
        if (cap >= u) { cap -= u; usoTotal += usa(k) ? u : 0; saida[k] = 1; }
      }
    }
    return { cap: capTotal, uso: usoTotal };
  };
  // Quem mora a até ALCANCE casas de rua de um posto é atendido por ele.
  const alcance = (tipo, longe) => {
    const dist = new Int16Array(t).fill(-1), fila = [], r = new Uint8Array(t);
    for (let k = 0; k < t; k++) if (e.serv[k] === tipo && acesso[k] >= 0 && dist[acesso[k]] < 0) { dist[acesso[k]] = 0; fila.push(acesso[k]); }
    for (let i = 0; i < fila.length; i++) { const a = fila[i]; for (const k of porRua.get(a) || []) r[k] = 1; if (dist[a] < longe) for (const q of viz4(n, a).concat(liga.get(a) || [])) if (e.rua[q] && dist[q] < 0) { dist[q] = dist[a] + 1; fila.push(q); } }
    return r;
  };
  const tr = Transito.calcular(e, acesso, usa, t);
  const economia = ligado(e, 'banho'), arLimpo = ligado(e, 'ar') ? 0.6 : 1, festa = ligado(e, 'festa');
  const escola = alcance(ESCOLA, ALCANCE * (ligado(e, 'escola') ? 1.5 : 1)), saude = alcance(SAUDE, ALCANCE * (ligado(e, 'saude') ? 1.5 : 1)), bombeiro = alcance(BOMBEIRO, ALCANCE);
  const queixa = {}, sofre = (id, k, p) => { const q = queixa[id] || (queixa[id] = { n: 0, l: [], g: new Map() }), b = (k / n / 10 | 0) * n + (k % n / 10 | 0); q.n += p; q.l.push(k); q.g.set(b, (q.g.get(b) || 0) + p); };
  const ganhoAgua = BAIRROS.reduce((v, b, r) => b.agua && (e.abertos >> r) & 1 ? v * b.agua : v, 1);
  const eLuz = rede(USINA, luz, () => CAP_USINA), eAgua = rede(REPRESA, agua, k => AGUA_POR_MATA * matasPerto(e, k) * ganhoAgua);
  let muros = 0, pop = 0, empC = 0, empI = 0, baseC = 0, baseI = 0, ruas = 0, avenidas = 0, semLuz = 0, semAgua = 0, nServ = [0, 0, 0, 0, 0, 0, 0];
  for (let k = 0; k < t; k++) {
    if (e.nivel[k]) { if (e.zona[k] === R) pop += usa(k); else if (e.zona[k] === C) { empC += usa(k); baseC += usa(k) * tipoDe(e, k).rende * (BAIRROS[T.regiao[k]].com || 1); } else { empI += usa(k); baseI += usa(k) * tipoDe(e, k).rende * (BAIRROS[T.regiao[k]].ind || 1); } }
    if (e.rua[k]) { ruas++; if (e.rua[k] === 2) avenidas++; } muros += e.muro[k]; nServ[e.serv[k]]++;
    if (!e.zona[k]) continue;
    if (e.nivel[k]) { semLuz += !luz[k]; semAgua += !agua[k]; }
    let v = 0.35 + (BAIRROS[T.regiao[k]].valor || 0) + (T.distAgua[k] <= 4 ? 0.3 - 0.04 * T.distAgua[k] : 0), pr = 0, verde = 0, fab = 0, com = 0, bom = 0;
    perto(n, k % n, k / n | 0, 3, (q, d) => {
      if (e.serv[q] === PRACA) pr = 0.2; if (e.serv[q] === USINA) fab++;
      verde += e.mata[q]; if (e.zona[q] === I && e.nivel[q]) fab += tipoDe(e, q).suja; if (e.zona[q] === C && e.nivel[q]) { com++; bom += tipoDe(e, q).valoriza; }
    });
    v += pr + Math.min(0.15, verde * 0.01) + Math.min(0.15, com * 0.03) + Math.min(0.2, bom) - Math.min(0.4, fab * arLimpo * 0.08);
    if (e.zona[k] === R && festa && com) v -= 0.05;
    if (acesso[k] >= 0) v += (tr.perto[acesso[k]] ? LINHAS[tr.perto[acesso[k]]].valor : 0) - Math.max(0, Math.min(0.15, (tr.lot[acesso[k]] - Transito.CHEIA) * 0.2));
    valor[k] = Math.max(0, Math.min(1, v));
    if (e.zona[k] === R && e.nivel[k]) {
      const p = usa(k); if (!luz[k]) sofre('luz', k, p); if (!agua[k]) sofre('agua', k, p); if (!escola[k]) sofre('escola', k, p); if (!saude[k]) sofre('saude', k, p); if (!bombeiro[k]) sofre('bombeiro', k, p);
      if (fab * arLimpo >= 1.5) sofre('ar', k, p); if (valor[k] < 0.45) sofre('verde', k, p); if (encostaRisco(e, k) >= PERIGO || e.trinca[k]) sofre('encosta', k, p * 3);
      if (acesso[k] >= 0) { if (tr.semRota[acesso[k]]) sofre('rota', k, p); else if (tr.preso[acesso[k]] > 0.05) sofre('transito', k, p * Math.min(1, tr.preso[acesso[k]])); }
    }
  }
  const acima = Math.max(0, e.imposto - 9), taxa = (9 - e.imposto) * 0.08 - acima * acima * 0.02,   // imposto muito alto espanta de verdade
    lim = v => Math.max(-1, Math.min(1, v));
  const trab = pop * 0.5, emp = empC + empI, povo = opiniao(e, pop, trab, emp, queixa), animo = povo.nota === null ? 0 : (povo.nota - 60) * 0.004;
  const dem = {
    r: lim((emp + EMPREGO_CENTRO - trab) / (trab * 0.12 + 40) + taxa + animo),
    c: lim((pop * 0.22 + 12 - empC) / (pop * 0.04 + 12) + taxa),
    i: lim((pop * 0.28 + 30 - empI) / (pop * 0.05 + 20) + taxa - (ligado(e, 'ar') ? 0.15 : 0))
  };
  let tunelC = 0; for (const u of e.tuneis) tunelC += u.c;
  const uso = r => r.cap ? Math.min(1, r.uso / r.cap) : 0;
  const nv = NIVEIS[e.dif || 0], g = nv.gasto;
  const contas = {
    impostos: (pop * 0.11 + baseC * (festa ? 0.23 : 0.2) + baseI * 0.15) * e.imposto / 9,
    verba: pop && e.mes < Metas.FIM_VERBA ? Math.max(0, VERBA * nv.verba * (1 - pop / VERBA_ATE)) : 0,
    passagens: tr.passageiros * Transito.TARIFA,
    transporte: g * tr.nPontos.reduce((s, q, i) => s + (i ? q * LINHAS[i].manut : 0), 0),
    ruas: g * (ruas * MANUT.rua + avenidas * (MANUT.avenida - MANUT.rua) + tunelC * MANUT.tunel),
    usinas: g * nServ[USINA] * (MANUT.usina + MANUT.usinaUso * uso(eLuz)),
    represas: g * nServ[REPRESA] * (MANUT.represa + MANUT.represaUso * uso(eAgua)),
    muros: g * muros * MANUT.muro,
    pracas: g * nServ[PRACA] * MANUT.praca,
    postos: g * (nServ[ESCOLA] * MANUT.escola + nServ[SAUDE] * MANUT.saude + nServ[BOMBEIRO] * MANUT.bombeiro),
    programas: PROGRAMAS.reduce((s, p, i) => (e.programas >> i) & 1 ? s + g * (p.fixo + p.porMorador * pop) : s, 0),
    moradores: g * pop * (MANUT.morador + MANUT.moradorGrande * Math.min(1, pop / 8000)),
    parcela: e.divida ? e.parcela : 0
  };
  const receita = contas.impostos + contas.verba + contas.passagens;
  const despesa = contas.transporte + contas.ruas + contas.usinas + contas.represas + contas.pracas + contas.postos + contas.programas + contas.muros + contas.moradores + contas.parcela;
  e.info = { transito: tr, avenidas, escola, saude, bombeiro, povo, nServ, contas, luz, agua, acesso, valor, pop, empC, empI, dem, receita, despesa, eLuz, eAgua, ruas, semLuz, semAgua };
  return e.info;
}

// Quadras que um posto em k atende, pronto ou ainda só planejado. Mesma conta do alcance: ruas a partir da mais perto dele.
function area(e, tipo, k) {
  const n = e.n, T = Object.keys(POSTOS).find(q => POSTOS[q] === tipo), longe = ALCANCE * (T !== 'bombeiro' && ligado(e, T) ? 1.5 : 1), r = new Set(); let a = -1, m = 9;
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const d = Math.abs(i) + Math.abs(j), x = k % n + i, y = (k / n | 0) + j; if (d && d <= 2 && d < m && x >= 0 && y >= 0 && x < n && y < n && e.rua[y * n + x]) { m = d; a = y * n + x; } }
  if (a < 0) return r; const dist = new Map([[a, 0]]);
  for (const [q, d] of dist) if (d < longe) for (const v of viz4(n, q).concat(e.tuneis.flatMap(u => u.a === q ? u.b : u.b === q ? u.a : []))) if (e.rua[v] && !dist.has(v)) dist.set(v, d + 1);
  for (let q = 0; q < n * n; q++) if (e.zona[q] && dist.has(e.info.acesso[q])) r.add(q); return r;
}
// Nota do povo (0 a 100) e queixas da mais pesada para a mais leve. parte = fração dos moradores que sofre.
const QUEIXAS = { agua: [22, 'Falta água em casa'], luz: [22, 'Falta energia em casa'], emprego: [20, 'Falta emprego'], imposto: [20, 'Imposto alto'], escola: [14, 'Sem escola por perto'], saude: [14, 'Sem posto de saúde por perto'],
  rota: [16, 'Sem rua até o trabalho'], transito: [18, 'Trânsito parado'],
  ar: [14, 'Fumaça e barulho de fábrica'], encosta: [12, 'Medo de deslizamento'], bombeiro: [10, 'Sem bombeiros por perto'], verde: [10, 'Bairro sem praça nem verde'] };
function opiniao(e, pop, trab, emp, sofrem) {
  if (!pop) return { nota: null, queixas: [] };
  const exige = Math.max(0, Math.min(1, (pop - 600) / 1400)), l = [];
  const poe = (id, parte, k = -1) => { const grau = Math.max(0, Math.min(1, parte)) * (POSTOS[id] || id === 'rota' || id === 'transito' ? exige : 1); if (grau > 0.02) l.push({ id, texto: QUEIXAS[id][1], parte: Math.min(1, parte), peso: QUEIXAS[id][0] * grau, k }); };
  for (const id in sofrem) poe(id, sofrem[id].n / pop, miolo(e, sofrem[id]));
  poe('emprego', trab ? (1 - (emp + EMPREGO_CENTRO) / trab) * 2 : 0); poe('imposto', (e.imposto - 9) / 6);
  l.sort((a, b) => b.peso - a.peso);
  const nota = 100 - l.reduce((s, q) => s + q.peso, 0) + Math.max(0, 9 - e.imposto) + (ligado(e, 'festa') ? 3 : 0) - (ligado(e, 'banho') ? 4 : 0);
  return { nota: Math.max(0, Math.min(100, Math.round(nota))), queixas: l };
}
// Casa no miolo do quadrado de 10 x 10 onde mais gente sofre: é lá que um posto novo ajuda mais.
function miolo(e, q) {
  const n = e.n; let b = -1, m = 0, x = 0, y = 0, c = 0, r = -1, d = 1e9; for (const [g, p] of q.g) if (p > m) { m = p; b = g; }
  const l = q.l.filter(k => (k / n / 10 | 0) * n + (k % n / 10 | 0) === b); for (const k of l) { x += k % n; y += k / n | 0; c++; }
  for (const k of l) { const v = Math.hypot(k % n - x / c, (k / n | 0) - y / c); if (v < d) { d = v; r = k; } } return r;
}
// Um incêndio atinge uma quadra ao acaso. Bombeiro a tempo salva; sem ele, a quadra perde um porte.
function incendio(e) {
  const l = []; for (let k = 0; k < e.n * e.n; k++) if (e.nivel[k]) l.push(k); if (!l.length) return -1;
  const k = l[Math.floor(sorteio(e) * l.length)];
  if (e.info.bombeiro[k]) { if (!e.salvos++) noticia(e, 'Incêndio apagado a tempo: os bombeiros estavam perto.', k, 'chuva'); return -1; }
  e.nivel[k]--; e.fogos++; if (!e.nivel[k]) e.trinca[k] = 0;
  noticia(e, 'Incêndio: uma quadra longe dos bombeiros pegou fogo. Faça um posto de Bombeiros por perto.', k, 'ruim'); return k;
}

// ---------- tempo ----------
function nivelMax(e, k) {
  const f = e.info, T = e.ter, era = eraAtual(e);
  if (f.acesso[k] < 0) return { max: 0, falta: 'rua a até 2 casas' };
  if (T.incl[k] > 14) return { max: 1, falta: 'terreno plano (na encosta só casas baixas)' };
  if (!f.luz[k]) return { max: 1, falta: 'energia' };
  if (!f.agua[k]) return { max: 1, falta: 'água' };
  if (era === 0) return { max: 2, falta: 'a era dos prédios altos (1930)' };
  if (T.incl[k] > 9) return { max: 2, falta: 'terreno mais plano' };
  if (e.zona[k] !== I && f.valor[k] < 0.5) return { max: 2, falta: 'terreno mais valorizado (praça, praia, verde; longe de fábrica)' };
  if (e.zona[k] === R && !f.escola[k] && e.nivel[k] < 3) return { max: 2, falta: 'uma Escola por perto' };   // quem já chegou ao porte 3 não encolhe
  if (e.zona[k] === R && f.pop >= 600 && f.transito.semRota[f.acesso[k]] && e.nivel[k] < 3) return { max: 2, falta: 'uma rua até onde tem emprego' };
  return { max: 3, falta: '' };
}
function encostaRisco(e, k) {
  if (e.ter.incl[k] <= INCL_RISCO) return 0;
  let m = 0, c = 0; perto(e.n, k % e.n, k / e.n | 0, 2, q => { c++; m += e.mata[q]; });
  return Math.min(1, (e.ter.incl[k] - 8) / 16) * (1 - m / c) * (e.muro[k] ? RISCO : 1) * (ligado(e, 'encosta') ? 0.6 : 1);   // com contenção nunca passa de RISCO
}
// Quadras construídas que podem rachar ou cair, da pior para a melhor.
function riscos(e) {
  const l = []; for (let k = 0; k < e.n * e.n; k++) if (e.nivel[k] && e.ter.incl[k] > INCL_RISCO) { const r = encostaRisco(e, k); if (r > RISCO) l.push({ k, r, trinca: e.trinca[k] }); }
  return l.sort((a, b) => b.trinca - a.trinca || b.r - a.r);
}
function passar(e) {
  if (e.fim) return;
  const f = recalcular(e), t = e.n * e.n, eraAntes = eraAtual(e);
  e.caixa += f.receita - f.despesa; if (e.divida) e.divida--;
  for (let k = 0; k < t; k++) {
    const z = e.zona[k]; if (!z) continue;
    const d = z === R ? f.dem.r : z === C ? f.dem.c : f.dem.i, s = sorteio(e), m = nivelMax(e, k).max;
    if (e.nivel[k] > m) { if (s < 0.05) e.nivel[k]--; }
    else if (d > 0 && e.nivel[k] < m) {
      const p = [0.16, 0.05, 0.022][e.nivel[k]] * d * (0.5 + f.valor[k]);
      if (s < p) { if (!e.nivel[k]) e.tipo[k] = escolherTipo(e, k, e.mes); e.nivel[k]++; e.era[k] = eraAntes; e.vari[k] = Math.floor(sorteio(e) * 4); }
    } else if (e.nivel[k] && e.era[k] < eraAntes && d > -0.2) {
      // Renovação: aos poucos o prédio antigo dá lugar a um da época atual; parte do casario sobrevive.
      if (s < 0.0015 * (0.5 + f.valor[k])) { e.era[k] = eraAntes; e.vari[k] = Math.floor(sorteio(e) * 4); }
    } else if (d < -0.35 && e.nivel[k] && s < 0.01 * -d) e.nivel[k]--;
  }
  const m = e.mes % 12;
  for (let k = 0; k < t; k++) if (e.trinca[k] && (!e.nivel[k] || encostaRisco(e, k) <= RISCO)) e.trinca[k] = 0;   // protegida: a rachadura é consertada
  if (m === 10) { const l = riscos(e).filter(q => q.trinca || q.r >= PERIGO); if (l.length) noticia(e, `Defesa Civil: as chuvas começam em dezembro e ${l.length} ${l.length > 1 ? 'quadras estão' : 'quadra está'} em perigo na encosta.`, l[0].k, 'ruim'); }
  if ((m <= 2 || m === 11) && sorteio(e) < 0.16) chuva(e);
  if (e.mes === Metas.TEMPORAL) { noticia(e, 'Janeiro de 1966: o maior temporal do século cai sobre a cidade.', -1, 'chuva'); chuva(e); chuva(e); }
  if (f.pop >= 600) {
    if (!e.avisoServ) { e.avisoServ = 1; noticia(e, 'A cidade cresceu: o povo começa a pedir Escola, Saúde e Bombeiros.', -1, 'era'); }
    else { let obras = 0; for (let k = 0; k < t; k++) if (e.nivel[k]) obras++; if (sorteio(e) < Math.min(0.12, obras * 0.0002)) incendio(e); }
  }
  e.mes++;
  if (e.mes === Metas.FIM_VERBA) noticia(e, 'A capital mudou para Brasília. A verba federal acabou.', -1, 'ruim');
  const era = eraAtual(e);
  if (era !== eraAntes) noticia(e, `${ERAS[era].ano}: começa a fase ${ERAS[era].nome}. Os prédios novos mudam de estilo.${LINHAS.some(q => q && q.ano > 1900 && q.ano === ERAS[era].ano) ? ` Novidade: ${LINHAS.find(q => q && q.ano === ERAS[era].ano).nome}, no menu da esquerda.` : ''}`, -1, 'era');
  if (e.caixa < 0 && !e.avisoDivida) { e.avisoDivida = 1; noticia(e, 'A prefeitura entrou no vermelho. Corte gastos ou suba o imposto.', -1, 'ruim'); }
  if (e.caixa >= 0) e.avisoDivida = 0;
  if (e.caixa < LIMITE_DIVIDA) { e.fim = true; noticia(e, 'A prefeitura faliu.', -1, 'ruim'); }
  recalcular(e); if (!e.fim) Metas.mes(e, noticia);
}
// Um empréstimo por vez. Também salva a prefeitura que acabou de falir.
function emprestimo(e) {
  if (e.divida) return { ok: false, motivo: `Termine de pagar o atual: faltam ${e.divida} parcelas` };
  e.caixa += EMPRESTIMO.valor; e.divida = EMPRESTIMO.meses; e.parcela = EMPRESTIMO.parcela;
  if (e.caixa >= LIMITE_DIVIDA) e.fim = false;
  recalcular(e); return { ok: true };
}
// O problema mais urgente da cidade, em uma frase. Vazio quando vai tudo bem.
function conselho(e) {
  const f = e.info, t = e.n * e.n, vaga = [0, 0, 0, 0], semRua = [0, 0, 0, 0]; let escuras = 0, secas = 0, zonas = 0, primeira = -1, escura = -1, seca = -1;
  if (e.fim || !f.ruas) return null;
  for (let k = 0; k < t; k++) {
    const z = e.zona[k]; if (!z) continue; zonas++;
    if (f.acesso[k] < 0) { semRua[z]++; if (primeira < 0) primeira = k; continue; }
    if (!e.nivel[k]) vaga[z]++; if (!f.luz[k]) { escuras++; escura = k; } if (!f.agua[k]) { secas++; seca = k; }
  }
  const saldo = f.receita - f.despesa, d = f.dem, diga = (texto, k) => ({ texto, k: k ?? -1 });
  const folga = f.pop * 0.01 + (e.mes < Metas.FIM_VERBA ? f.contas.verba : 0);       // a verba federal acaba em 1960: não conta como sobra
  if (e.caixa < 600 && saldo < 20 && !e.divida) return diga('O caixa está no fim. Em Prefeitura, peça um empréstimo e use em moradia, comércio e indústria.');
  if (e.caixa < 600 && saldo < 0) return diga(e.imposto < 9 ? `O imposto de ${e.imposto}% não paga as contas. Em Prefeitura, suba para 9%.` : 'O caixa está no fim e a cidade perde dinheiro. Demola ruas sem nada em volta e usinas ou represas sobrando.');
  if (!vaga[R] && !f.pop) return diga(semRua[R] ? 'A moradia marcada está longe da rua. As casas só crescem a até 2 casas de uma rua.' : 'Marque moradia ao lado das ruas para os primeiros moradores chegarem.', semRua[R] ? primeira : -1);
  const perigo = riscos(e), rachadas = perigo.filter(q => q.trinca).length;
  if (rachadas) return diga(`${rachadas} ${rachadas > 1 ? 'quadras rachadas podem' : 'quadra rachada pode'} cair no próximo temporal. Clique para ver; plante Mata em volta ou use Contenção.`, perigo[0].k);
  if (saldo < 0 && e.imposto < 11 && f.pop) return diga('A cidade gasta mais do que arrecada. Em Prefeitura, suba o imposto para 11%.');
  // energia ou água, a que fizer mais falta; trecho pequeno e isolado não atrapalha os outros avisos
  const rede = minimo => {
    if (Math.max(escuras, secas) <= minimo) return null;
    const luz = escuras >= secas, q = luz ? escuras : secas, tem = luz ? f.eLuz.cap : f.eAgua.cap, obra = luz ? 'usina' : 'represa';
    if (e.caixa < (luz ? CUSTO.usina : CUSTO.represa) + 500) return null;
    if (tem && saldo < folga + MANUT[obra] * NIVEIS[e.dif].gasto) return null;      // não manda fazer obra que a cidade não sustenta
    return diga(`${q} quadras sem ${luz ? 'energia' : 'água'}: os prédios não passam do porte 1. ` + (tem ? `Clique aqui para ver onde: ligue essa rua à ${obra} ou faça outra${luz ? '' : ', levando uma rua até perto da mata'}.` : luz ? 'Faça uma usina ao lado da rua.' : 'Faça uma represa perto da mata, a até 2 casas de uma rua.'), luz ? escura : seca);
  };
  const urgente = rede(Math.max(15, zonas * 0.3)); if (urgente) return urgente;
  if (d.r < 0.15 && f.pop) {
    const abre = (d.c > 0.1 && !vaga[C] ? ['comércio'] : []).concat(d.i > 0.1 && !vaga[I] ? ['indústria'] : []);
    if (abre.length) return diga(`Falta emprego, por isso não chega morador. Marque ${abre.join(' e ')} ao lado das ruas.`);
    if (e.imposto > 11 || (e.imposto > 9 && saldo > 150)) return diga(`O imposto de ${e.imposto}% está espantando gente. Em Prefeitura, baixe para ${saldo > 150 ? 9 : 11}%.`);
  }
  if (f.pop >= 800) for (const q of f.povo.queixas) {
    if (!POSTOS[q.id] || q.parte < 0.35 || e.caixa < CUSTO[q.id] + 600 || saldo < folga + 2 * MANUT[q.id] * NIVEIS[e.dif].gasto) continue;
    const nome = { escola: 'Escola', saude: 'Saúde', bombeiro: 'Bombeiros' }[q.id];
    return diga(`${Math.round(q.parte * 100)}% dos moradores vivem longe de ${{ escola: 'uma escola', saude: 'um posto de saúde', bombeiro: 'bombeiros' }[q.id]}. Clique para ver onde e use ${nome} ao lado da rua. Sem espaço, demola uma casa.`, q.k);
  }
  const rota = f.povo.queixas.find(q => q.id === 'rota'), parado = f.povo.queixas.find(q => q.id === 'transito');
  if (f.pop >= 800 && rota && rota.parte > 0.1) return diga(`${Math.round(rota.parte * 100)}% dos moradores não têm rua até um emprego. Clique para ver onde e ligue essa rua ao resto da cidade.`, rota.k);
  if (f.pop >= 1500 && parado && parado.parte > 0.12 && e.caixa > 3000 && saldo > folga + 30) {
    const L = LINHAS[ano(e) >= 1980 && e.caixa > 20000 && saldo > folga + 150 ? 3 : ano(e) >= 1930 ? 2 : 1];
    return diga(`Trânsito parado: ${Math.round(parado.parte * 100)}% dos moradores perdem tempo na rua. Clique para ver a rua mais cheia. Passe Avenida por cima dela ou faça paradas de ${L.nome} perto das casas e dos empregos.`, f.transito.pior);
  }
  if (Math.max(d.r, d.c, d.i) > 0.1 || (d.r > -0.3 && f.pop > 2000)) {
    const total = e.ter.planas.reduce((s, v, r) => (e.abertos >> r) & 1 ? s + v : s, 0);   // avisa quando sobra menos de 30% do plano aberto
    let livres = 0; for (let k = 0; k < t; k++) if (!e.zona[k] && !e.rua[k] && !e.serv[k] && !e.mata[k] && !e.ter.agua[k] && e.ter.incl[k] <= INCL_RISCO && e.ter.tipo[k] === '0' && aberto(e, k)) livres++;
    if (livres < total * 0.3 && saldo > folga + 40) for (let r = 1; r < BAIRROS.length; r++) if (e.ter.planas[r] > 100) { const q = podeAbrir(e, r); if (q.ok && e.caixa > q.preco + 4000) return diga('O terreno plano está acabando. Clique em Bairros, no alto da tela, e abra um bairro novo.'); }
  }
  if (d.r > 0.15 && !vaga[R]) return diga('Tem gente querendo morar aqui e nenhum terreno livre. Marque mais moradia ao lado das ruas.');
  if (d.c > 0.3 && !vaga[C]) return diga('Falta comércio. Marque mais quadras de comércio ao lado das ruas.');
  if (d.i > 0.3 && !vaga[I]) return diga('Falta indústria. Marque mais quadras de indústria em terreno plano, ao lado das ruas.');
  const resto = rede(Math.max(4, zonas * 0.1)); if (resto) return resto;
  if (perigo.length && perigo[0].r >= PERIGO) return diga(`Há quadras em perigo na encosta. Clique para ver a pior; em Encosta, embaixo do mapa, dá para proteger todas.`, perigo[0].k);
  if (saldo < 0) return diga('A cidade gasta mais do que arrecada. Veja em Prefeitura o que pesa mais: rua vazia, praça e usina sobrando custam todo mês.');
  if (!e.programas && e.caixa > 40000 && saldo > folga + 150) return diga('Sobra dinheiro. Em Prefeitura, ligue um programa para melhorar a vida do povo.');
  return null;
}
// Primeiro temporal racha; outro temporal derruba o que continua rachado e sem proteção.
function chuva(e) {
  let caiu = 0, rachou = 0, ondeCaiu = -1, ondeRachou = -1; e.ultimaChuva = e.mes;
  const l = riscos(e);
  for (const { k, r, trinca } of l) {
    if (trinca) { if (caiu < 6 && sorteio(e) < 0.25 + r * 0.5) { e.nivel[k] = 0; e.trinca[k] = 0; e.perdidas++; caiu++; if (ondeCaiu < 0) ondeCaiu = k; } }
    else if (rachou < 8 && sorteio(e) < r * 0.5) { e.trinca[k] = 1; rachou++; if (ondeRachou < 0) ondeRachou = k; }
  }
  if (rachou) noticia(e, `Temporal: ${rachou} ${rachou > 1 ? 'quadras racharam' : 'quadra rachou'} na encosta. Proteja com mata ou contenção antes da próxima chuva forte.`, ondeRachou, 'ruim');
  if (caiu) noticia(e, `Temporal: a encosta cedeu e levou ${caiu} ${caiu > 1 ? 'quadras que estavam rachadas' : 'quadra que estava rachada'}.`, ondeCaiu, 'ruim');
  if (!rachou && !caiu) noticia(e, 'Temporal de verão. A cidade aguentou bem.', -1, 'chuva');
  return caiu;
}

// ---------- salvar ----------
const CAMPOS = ['rua', 'ponto', 'zona', 'nivel', 'era', 'vari', 'tipo', 'muro', 'trinca', 'serv', 'mata'];
function salvar(e) {
  const s = Object.assign({}, e);
  for (const c of CAMPOS) s[c] = Array.from(e[c]).join('');
  return JSON.stringify(s);
}
function carregar(texto) {
  const s = JSON.parse(texto);
  if (s.v !== 1 || !globalThis.MAPAS[s.mapa]) throw new Error('Arquivo de cidade não reconhecido');
  const n = globalThis.MAPAS[s.mapa].n, M = n - s.n;   // o mapa sempre cresceu para norte e oeste
  if (s.n === 96 || s.n === 144) {                   // cidade de um mapa antigo: entra no canto sudeste do mapa maior
    const a = s.n, nova = k => ((k / a | 0) + M) * n + k % a + M;
    for (const c of CAMPOS) {
      if (s[c] === undefined) continue; if (typeof s[c] !== 'string' || s[c].length !== a * a) throw new Error('Arquivo de cidade danificado');
      const g = Array.from(globalThis.MAPAS[s.mapa].tipo, q => c === 'mata' && q === '3' ? '1' : '0'); for (let k = 0; k < a * a; k++) g[nova(k)] = s[c][k]; s[c] = g.join('');
    }
    if (Array.isArray(s.tuneis)) for (const u of s.tuneis) { u.a = nova(u.a); u.b = nova(u.b); }
    if (Array.isArray(s.noticias)) for (const q of s.noticias) if (q.k >= 0) q.k = nova(q.k);
    s.n = n;
  }
  if (s.abertos === undefined) s.abertos = 1;
  if (!Number.isInteger(s.abertos) || !(s.abertos & 1) || s.abertos > TODOS) throw new Error('Arquivo de cidade danificado');
  if (s.n !== n) throw new Error('Mapa de tamanho diferente');
  const semTipo = s.tipo === undefined; for (const c of ['tipo', 'muro', 'trinca', 'ponto']) if (s[c] === undefined) s[c] = '0'.repeat(n * n);   // cidade salva antes dessas novidades
  for (const c of ['perdidas', 'programas', 'avisoServ', 'fogos', 'salvos']) s[c] = Number.isInteger(s[c]) && s[c] >= 0 ? s[c] : 0;
  s.programas &= (1 << PROGRAMAS.length) - 1;
  for (const c of CAMPOS) {
    if (typeof s[c] !== 'string' || s[c].length !== n * n || !(c === 'serv' ? /^[0-6]*$/ : /^[0-3]*$/).test(s[c])) throw new Error('Arquivo de cidade danificado');
    s[c] = Uint8Array.from(s[c], Number);
  }
  for (const c of ['mes', 'caixa', 'imposto', 'rng']) if (!Number.isFinite(s[c])) throw new Error('Arquivo de cidade danificado');
  if (!Array.isArray(s.tuneis) || !Array.isArray(s.noticias)) throw new Error('Arquivo de cidade danificado');
  s.divida = Number.isInteger(s.divida) && s.divida > 0 ? Math.min(s.divida, EMPRESTIMO.meses) : 0;   // cidades salvas antes do empréstimo
  if (!Number.isFinite(s.parcela) || s.parcela < 0) s.parcela = s.divida ? 50 : 0;   // empréstimo antigo mantém a parcela combinada
  if (semTipo) { Object.defineProperty(s, 'ter', { value: terreno(s.mapa), enumerable: false, configurable: true }); for (let k = 0; k < n * n; k++) if (s.nivel[k]) s.tipo[k] = escolherTipo(s, k, 0); }
  s.dif = NIVEIS[s.dif] ? s.dif : 0;
  preparar(s); recalcular(s);
  if (s.metas !== undefined && !Metas.valido(s)) throw new Error('Arquivo de cidade danificado');
  if (s.metas === undefined || s.versaoMetas !== Metas.VERSAO) Metas.adotar(s);   // metas novas que a cidade já cumpre entram marcadas
  return s;
}
const contaPontos = (e, tipo) => e.ponto.reduce((s, q) => s + (q === tipo), 0);
globalThis.Sim = { contaPontos, PONTOS, LINHAS, nova, agir, tunel, casasTunel, lugaresTunel, passar, recalcular, salvar, carregar, emprestimo, conselho, PROGRAMAS, programa, custoPrograma, incendio, area, POSTOS, ALCANCE, BAIRROS, TODOS, aberto, quantosAbertos, precoBairro, podeAbrir, abrirBairro, NIVEIS, TIPOS, tipoDe, escolherTipo, EMPRESTIMO, nivelMax, encostaRisco, riscos, RISCO, PERIGO, chuva, matasPerto, ano, eraAtual, terreno, viz4,
  ERAS, CUSTO, POP, EMP, R, C, I, USINA, REPRESA, PRACA, AGUA_POR_MATA, CAP_USINA };
if (typeof module !== 'undefined') module.exports = globalThis.Sim;
})();
