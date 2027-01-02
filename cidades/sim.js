// Simulação da cidade. Sem tela: roda igual no navegador e no Node (testes).
(function () {
'use strict';
if (typeof require === 'function' && !globalThis.Metas) require('./metas.js');
if (typeof require === 'function' && !globalThis.Transito) require('./transito.js');
const Metas = globalThis.Metas, Transito = globalThis.Transito, Tec = globalThis.Tec, LINHAS = Transito.LINHAS;
const PONTOS = { bonde: 1, onibus: 2, metro: 3, brt: 4 };
const R = 1, C = 2, I = 3;
const USINA = 1, REPRESA = 2, PRACA = 3, ESCOLA = 4, SAUDE = 5, BOMBEIRO = 6, OBRA = 7, POLICIA = 8, LIVROS = 9, ESPORTE = 10;
const POSTOS = { escola: ESCOLA, saude: SAUDE, bombeiro: BOMBEIRO, policia: POLICIA, biblioteca: LIVROS, quadra: ESPORTE }, EXTRAS = ['policia', 'biblioteca', 'quadra'], ALCANCE = 18;   // alcance em casas de rua
// Até onde um posto atende, com programa e tecnologia.
const alcanceDe = (e, tipo) => ALCANCE * ((tipo === ESCOLA || tipo === SAUDE) && ligado(e, tipo === ESCOLA ? 'escola' : 'saude') ? 1.5 : 1) * (tipo === SAUDE && Tec.tem(e, 'vacina') || tipo === BOMBEIRO && Tec.tem(e, 'motor') || tipo === POLICIA && Tec.tem(e, 'defesa') || (tipo === ESCOLA || tipo === LIVROS || tipo === ESPORTE) && Tec.tem(e, 'vizinhanca') ? 1.25 : 1);
const capUsina = e => CAP_USINA * (Tec.tem(e, 'rede') ? 1.15 : 1), capSolar = e => CAP_SOLAR * (Tec.tem(e, 'limpa') ? 1.4 : 1), aguaPorMata = e => AGUA_POR_MATA * (Tec.tem(e, 'agua') ? 1.15 : 1);
const POP = [0, 20, 80, 240, 520], EMP = { [C]: [0, 8, 40, 140, 320], [I]: [0, 20, 50, 120, 120] };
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
    { id: 'oficina', nomes: ['Oficinas', 'Gráfica', 'Gráfica', 'Empresa de tecnologia'], rende: 0.9, suja: 0.25, efeito: 'Quase não incomoda os vizinhos' },
    { id: 'metalurgica', nomes: ['Fundição', 'Fundição', 'Siderúrgica', 'Metalúrgica'], rende: 1.7, suja: 1.8, efeito: 'Paga 70% mais imposto e incomoda quase o dobro: deixe longe das casas' },
    { id: 'laboratorio', nomes: ['Laboratório', 'Laboratório', 'Laboratório de remédios', 'Biotecnologia'], rende: 1.3, suja: 0.1, efeito: 'Nasce perto de um posto de Saúde, paga 30% mais imposto e quase não incomoda' }]
};
const ERAS = [
  { ano: 1900, nome: 'Belle Époque' }, { ano: 1930, nome: 'Art déco' },
  { ano: 1950, nome: 'Modernismo' }, { ano: 1980, nome: 'Contemporâneo' }];
const CUSTO = { rua: 10, avenida: 40, bonde: LINHAS[1].custo, onibus: LINHAS[2].custo, metro: LINHAS[3].custo, brt: LINHAS[4].custo, zona: 5, usina: 3000, represa: 1500, praca: 120, mata: 8, demolir: 2, reflorestar: 20, tunel: 180, ponte: 400, barca: 6000, barcaCasa: 50, contencao: 80, escola: 900, saude: 1100, bombeiro: 1000, policia: 1200, biblioteca: 1000, quadra: 700 };
// Usina e represa: parte fixa + parte conforme o uso. Morador: custa pouco na vila e mais na cidade grande.
const MANUT = { rua: 0.35, avenida: 0.9, usina: 20, usinaUso: 40, represa: 10, represaUso: 15, praca: 3, tunel: 2, ponte: 4, barca: 60, muro: 1, escola: 8, saude: 9, bombeiro: 8, policia: 10, biblioteca: 8, quadra: 5, morador: 0.03, moradorGrande: 0.06 };
const EMPREGO_CENTRO = 200;                       // empregos no Centro e no porto, fora do mapa
const VERBA = 60, VERBA_ATE = 3000;               // o Rio era a capital federal: ajuda enquanto a cidade é pequena
const EMPRESTIMO = { valor: 5000, juros: 0.01, meses: 120 };   // parcela fixa com juros de 1% ao mês
EMPRESTIMO.parcela = Math.round(EMPRESTIMO.valor * EMPRESTIMO.juros / (1 - Math.pow(1 + EMPRESTIMO.juros, -EMPRESTIMO.meses)));
const CAP_USINA = 6000, AGUA_POR_MATA = 70, RAIO_AGUA = 4;
const RISCO = 0.15, PERIGO = 0.3, INCL_RISCO = 12;   // acima de RISCO a encosta pode rachar; acima de PERIGO é urgente
const INCL_RUA = 30, INCL_ZONA = 24, INCL_SERVICO = 14;
// O empréstimo cresce com a cidade, e os juros também: até 5.000 moradores é o básico; depois, 1 por morador, com 0,1 ponto a mais de juros a cada 5.000, até 2% ao mês.
function ofertaEmprestimo(e) {
  const pop = e.info.pop, valor = Math.max(EMPRESTIMO.valor, Math.floor(pop / 1000) * 1000), juros = Math.min(20, 10 + Math.max(0, Math.floor(pop / 5000) - 1)) / 1000;
  return { valor, juros, meses: EMPRESTIMO.meses, parcela: Math.round(valor * juros / (1 - Math.pow(1 + juros, -EMPRESTIMO.meses))) };
}
const LIMITE_DIVIDA = -5000;
const RITMO_IMPOSTO = 2;       // o imposto anda 1 ponto a cada 2 meses até o valor pedido
function pedirImposto(e, v) { e.alvo = v === e.imposto ? null : v; }
const impostoPedido = e => e.alvo ?? e.imposto;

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
  { nome: 'Bonsucesso e Manguinhos', preco: 50000, ind: 1.3, bonus: 'Muito terreno plano; indústria paga 30% mais imposto' },
  { nome: 'Caju', preco: 35000, ind: 1.4, bonus: 'Indústria paga 40% mais imposto' },
  { nome: 'Alto da Boa Vista', preco: 12000, agua: 1.25, bonus: 'Todas as represas dão 25% mais água' },
  { nome: 'São Conrado', preco: 15000, valor: 0.2, bonus: 'Terreno 20 pontos mais valorizado' },
  { nome: 'Ramos e Fundão', preco: 45000, com: 1.2, bonus: 'Comércio paga 20% mais imposto' },
  { nome: 'Penha', preco: 50000, ind: 1.2, bonus: 'Indústria paga 20% mais imposto' },
  { nome: 'Irajá', preco: 50000, com: 1.15, bonus: 'Comércio paga 15% mais imposto' },
  { nome: 'Madureira', preco: 45000, com: 1.4, bonus: 'Comércio paga 40% mais imposto' },
  { nome: 'Serra dos Pretos Forros', preco: 10000, agua: 1.15, bonus: 'Todas as represas dão 15% mais água' },
  { nome: 'Ilha do Governador', preco: 50000, valor: 0.1, bonus: 'Terreno 10 pontos mais valorizado. Ligue com uma Ponte, pela Penha ou por Ramos' },
  { nome: 'Pavuna e Anchieta', preco: 70000, ind: 1.3, bonus: 'O bairro mais plano do mapa; indústria paga 30% mais imposto' },
  { nome: 'Baixada', preco: 60000, ind: 1.4, bonus: 'Indústria paga 40% mais imposto' },
  { nome: 'Deodoro e Realengo', preco: 50000, ind: 1.15, bonus: 'Indústria paga 15% mais imposto' },
  { nome: 'Jacarepaguá', preco: 50000, valor: 0.1, bonus: 'Terreno 10 pontos mais valorizado' },
  { nome: 'Barra da Tijuca', preco: 60000, valor: 0.2, bonus: 'Praia e lagoa; terreno 20 pontos mais valorizado' },
  { nome: 'Vila Olímpica', preco: 70000, com: 1.25, bonus: 'Lagoas e muito terreno plano; comércio paga 25% mais imposto' }];
BAIRROS.push(
  { nome: 'Niterói', preco: 60000, com: 1.25, bonus: 'Do outro lado da baía; comércio paga 25% mais imposto. Ligue com a Ponte Rio-Niterói ou com uma Barca' },
  { nome: 'Icaraí', preco: 50000, valor: 0.2, bonus: 'Praia; terreno 20 pontos mais valorizado' },
  { nome: 'São Francisco e Jurujuba', preco: 40000, valor: 0.15, bonus: 'Enseada e morro; terreno 15 pontos mais valorizado' },
  { nome: 'Fonseca', preco: 40000, com: 1.15, bonus: 'Comércio paga 15% mais imposto' },
  { nome: 'São Gonçalo', preco: 45000, ind: 1.4, bonus: 'Indústria paga 40% mais imposto' });
const LESTE = 31;                                     // deste bairro em diante fica do outro lado da baía
const TODOS = 2 ** BAIRROS.length - 1, POT = BAIRROS.map((_, r) => 2 ** r);   // um bit por bairro; passou de 32, então a conta é por divisão. O mapa guarda até 36
const temBairro = (e, r) => Math.floor(e.abertos / POT[r]) % 2;
// Programas da prefeitura: um bit cada em e.programas. Custo por mês = fixo + porMorador * moradores.
const PROGRAMAS = [
  { id: 'ar', nome: 'Ar limpo', fixo: 20, porMorador: 0.006, bom: 'Fábricas e usinas incomodam 40% menos', ruim: 'A indústria cresce mais devagar' },
  { id: 'encosta', nome: 'Encosta segura', fixo: 15, porMorador: 0.004, bom: 'O risco de deslizamento cai 40%', ruim: '' },
  { id: 'escola', nome: 'Escola integral', fixo: 20, porMorador: 0.006, bom: 'Cada escola atende ruas 50% mais longe', ruim: '' },
  { id: 'saude', nome: 'Saúde em casa', fixo: 20, porMorador: 0.006, bom: 'Cada posto de saúde atende ruas 50% mais longe', ruim: '' },
  { id: 'banho', nome: 'Banho curto', fixo: 10, porMorador: 0.002, bom: 'A cidade gasta 25% menos água', ruim: 'A nota do povo cai 4 pontos' },
  { id: 'festa', nome: 'Festa de rua', fixo: 30, porMorador: 0.006, bom: 'Comércio paga 15% mais imposto e a nota sobe 3 pontos', ruim: 'Moradia colada no comércio perde valor pelo barulho' },
  { id: 'viagens', nome: 'Mais viagens', fixo: 0, porMorador: 0, porLinha: Transito.FREQ.custo, bom: 'Bonde, ônibus, BRT e metrô passam mais vezes: cabe 50% mais gente e mais gente deixa a rua', ruim: 'Manter as linhas custa 50% mais' }];
const ligado = (e, id) => (e.programas >> PROGRAMAS.findIndex(p => p.id === id)) & 1;
function programa(e, i, liga) { if (!PROGRAMAS[i]) return; e.programas = liga ? e.programas | 1 << i : e.programas & ~(1 << i); recalcular(e); }
const custoPrograma = (e, i) => NIVEIS[e.dif || 0].gasto * (Tec.tem(e, 'computador') ? 0.8 : 1) * (PROGRAMAS[i].fixo + PROGRAMAS[i].porMorador * (e.info ? e.info.pop : 0) + (PROGRAMAS[i].porLinha || 0) * (e.info ? e.info.linhasMes : 0));
// Grandes obras: uma de cada, 3 x 3 casas; as marcadas com varias podem se repetir. rua: precisa encostar numa rua; agua: fica sobre a água rasa; alto: altura mínima em metros.
const OBRAS = [
  { id: 'mirante', nome: 'Mirante', ano: 1910, pop: 1500, custo: 50000, manut: 30, alto: 60, efeito: 'Hotéis pagam o dobro de imposto e a nota do povo sobe 2 pontos', onde: 'No alto de um morro. Não precisa de rua: o povo sobe de bondinho' },
  { id: 'parque', nome: 'Parque da orla', ano: 1920, pop: 3000, custo: 90000, manut: 50, agua: 5, efeito: 'Valoriza muito tudo a até 12 casas e a nota do povo sobe 3 pontos', onde: 'Aterro: em cima da água, encostado na terra' },
  { id: 'estadio', nome: 'Estádio', ano: 1930, pop: 6000, custo: 120000, manut: 70, rua: 1, efeito: 'Comércio da cidade inteira paga 10% mais imposto e a nota do povo sobe 3 pontos', onde: 'Terreno plano encostado numa rua' },
  { id: 'universidade', varias: 1, nome: 'Universidade', ano: 1920, pop: 5000, custo: 150000, manut: 70, rua: 1, efeito: 'Vale como escola para quem mora a até 40 casas de rua. A primeira também faz a indústria pagar 20% mais imposto', onde: 'Terreno plano encostado numa rua' },
  { id: 'solar', varias: 1, nome: 'Parque solar', ano: 1990, pop: 8000, custo: 200000, manut: 30, rua: 1, efeito: 'Energia para 15.000, sem fumaça', onde: 'Terreno plano encostado numa rua' },
  { id: 'eolica', varias: 1, nome: 'Parque eólico', ano: 1985, pop: 8000, custo: 140000, manut: 30, agua: 9, mar: 1, tec: 'medidor', efeito: 'Energia para 10.000, sem fumaça e sem gastar terreno', onde: 'Dentro da água, a até 6 casas de uma rua' },
  { id: 'convencoes', nome: 'Centro de convenções', ano: 1980, pop: 10000, custo: 300000, manut: 120, rua: 1, efeito: 'Comércio paga 20% mais imposto e a cidade passa a pedir mais comércio', onde: 'Terreno plano encostado numa rua' }];
OBRAS.push(
  { id: 'hospital', varias: 1, nome: 'Hospital geral', ano: 1940, pop: 8000, custo: 200000, manut: 90, rua: 1, efeito: 'Vale como posto de saúde para quem mora a até 40 casas de rua. O primeiro também sobe a nota do povo 3 pontos', onde: 'Terreno plano encostado numa rua' },
  { id: 'terminal', varias: 1, nome: 'Centro de transporte', ano: 1910, pop: 3000, custo: 60000, manut: 45, rua: 1, efeito: 'Une bonde, ônibus, BRT, metrô e barca a até 8 casas de rua: ninguém desiste por ter de trocar de linha, a rede leva 25% mais gente e as quadras em volta valorizam', onde: 'Terreno plano encostado numa rua, perto das paradas' },
  { id: 'marina', nome: 'Marina', ano: 1960, pop: 10000, custo: 250000, manut: 70, agua: 5, efeito: 'Atrai muito turista e valoriza muito tudo a até 12 casas', onde: 'Aterro: em cima da água, encostado na terra' },
  { id: 'museu', nome: 'Museu da baía', ano: 1950, pop: 12000, custo: 350000, manut: 90, rua: 1, efeito: 'A maior atração da cidade para turista, e a nota do povo sobe 2 pontos', onde: 'Terreno plano encostado numa rua' },
  { id: 'aeroporto', nome: 'Aeroporto', ano: 1936, pop: 15000, custo: 500000, manut: 200, rua: 1, efeito: 'Metade a mais de turistas quer vir, e a indústria da cidade inteira paga 10% mais imposto', onde: 'Terreno plano encostado numa rua' },
  { id: 'tecnologico', nome: 'Parque tecnológico', ano: 1985, pop: 18000, custo: 650000, manut: 180, rua: 1, efeito: 'Gera 15 de conhecimento por mês, e a indústria da cidade inteira paga 15% mais imposto', onde: 'Terreno plano encostado numa rua' },
  { id: 'olimpico', nome: 'Parque olímpico', ano: 2000, pop: 22000, custo: 1000000, manut: 250, rua: 1, efeito: 'Atrai muito turista, o comércio da cidade inteira paga 15% mais imposto e a nota do povo sobe 4 pontos', onde: 'Terreno plano encostado numa rua' });
// A versão grande de cada serviço: atende quem mora a até 40 casas de rua, contra 18 do posto comum.
OBRAS.push(
  { id: 'quartel', varias: 1, eras: 1, nome: 'Quartel central dos bombeiros', ano: 1915, pop: 4000, custo: 110000, manut: 60, rua: 1, efeito: 'Vale como bombeiros para quem mora a até 40 casas de rua', onde: 'Terreno plano encostado numa rua' },
  { id: 'batalhao', varias: 1, eras: 1, nome: 'Central de polícia', ano: 1915, pop: 5000, custo: 130000, manut: 70, rua: 1, efeito: 'Vale como delegacia para quem está a até 40 casas de rua: o comércio atendido paga 10% mais imposto', onde: 'Terreno plano encostado numa rua' },
  { id: 'acervo', varias: 1, nome: 'Biblioteca central', ano: 1910, pop: 4000, custo: 110000, manut: 55, rua: 1, efeito: 'Vale como biblioteca para quem mora a até 40 casas de rua: traz conhecimento e valoriza um pouco as casas', onde: 'Terreno plano encostado numa rua' },
  { id: 'esportes', varias: 1, nome: 'Centro esportivo', ano: 1930, pop: 5000, custo: 120000, manut: 55, rua: 1, efeito: 'Vale como quadra de esportes para quem mora a até 40 casas de rua: valoriza as casas e alegra o povo', onde: 'Terreno plano encostado numa rua' });
const GRANDES = { escola: 'universidade', saude: 'hospital', bombeiro: 'quartel', policia: 'batalhao', biblioteca: 'acervo', quadra: 'esportes' }, LONGE_GRANDE = 40;
// Reforma de bairro: três etapas, uma depois da outra. O preço cresce com as quadras construídas; o efeito vale para o bairro todo, também para o que vier depois.
const REFORMAS = [null,
  { nome: 'Calçada e iluminação', custo: 15000, quadra: 120, efeito: 'Terreno 6 pontos mais valorizado' },
  { nome: 'Fiação enterrada e árvores', custo: 45000, quadra: 360, efeito: 'Mais 8 pontos de valor, e incêndio fica pela metade' },
  { nome: 'Bairro modelo', custo: 120000, quadra: 900, efeito: 'Comércio e indústria de lá pagam 25% mais imposto' }];
const VALOR_REFORMA = [0, 0.06, 0.14, 0.14], MANUT_REFORMA = [0, 0.15, 0.3, 0.45];   // manutenção: por quadra construída, por mês
// Patrimônio e turismo. Tombado: não cresce, não é reformado e não sai sem tirar a proteção. Turista vem pela atração e só fica se houver leito.
const TOMBO = { custo: 150, manut: 1.5, ano: 1930 }, LEITOS = [0, 40, 120, 300, 600], POR_ATRACAO = 9, GASTO_TURISTA = 0.22;
const ESTACAO = [1.4, 1.7, 1.3, 1, 0.9, 0.8, 1, 0.8, 0.9, 1, 1.1, 1.4];   // janeiro a dezembro: verão e Carnaval cheios
const ATRACAO = { mirante: 45, parque: 30, estadio: 25, universidade: 5, convencoes: 50, marina: 45, museu: 70, aeroporto: 10, olimpico: 60 };
const DESAPROPRIA = 300, CAP_SOLAR = 15000, CAP_EOLICA = 10000;       // desapropriar: por porte de cada prédio no caminho
// Jeito do bairro: conferido todo janeiro. A ordem decide quando mais de um serve.
const JEITOS = [null,
  { id: 'turistico', nome: 'Turístico', regra: '3 hotéis ou mais', bonus: 'hotéis pagam 30% mais imposto', serve: q => q.hotel >= 3 },
  { id: 'boemio', nome: 'Boêmio', regra: '3 teatros ou mais e comércio em 25% das quadras', bonus: 'comércio paga 20% mais imposto', serve: q => q.teatro >= 3 && q.com >= 0.25 },
  { id: 'elegante', nome: 'Elegante', regra: 'moradia em 55% das quadras, 4 praças, valor médio 60 e indústria abaixo de 10%', bonus: 'moradores pagam 30% mais imposto', serve: q => q.res >= 0.55 && q.praca >= 4 && q.valor >= 0.6 && q.ind < 0.1 },
  { id: 'operario', nome: 'Operário', regra: 'indústria em 35% das quadras', bonus: 'indústria paga 20% mais imposto', serve: q => q.ind >= 0.35 },
  { id: 'comercial', nome: 'Comercial', regra: 'comércio em 40% das quadras', bonus: 'comércio paga 15% mais imposto', serve: q => q.com >= 0.4 }];
const MIN_JEITO = 25;                             // quadras construídas para o bairro ter jeito próprio
// Acontecimentos: a prefeitura paga para agir ou deixa passar. vale: meses de efeito.
const ACONTECE = {
  ressaca: { nome: 'Ressaca no mar', texto: 'A Marinha avisa: ondas de três metros chegam em 3 meses.', agir: 'Pôr barreira na praia', bom: 'A orla fica protegida', ruim: 'O mar leva quiosques e estraga quadras coladas na água', vale: 3,
    pode: (e, c) => c.orla >= 6, custo: (e, c) => 600 + 50 * c.orla },
  seca: { nome: 'Seca', texto: 'Não chove há meses e as represas estão baixando.', agir: 'Contratar carros-pipa', bom: 'As represas dão só 10% menos água, por 8 meses', ruim: 'As represas dão 40% menos água, por 8 meses', vale: 8,
    pode: (e, c) => c.represas > 0, custo: e => 800 + e.info.pop * 0.25 },
  festa: { nome: 'Carnaval', texto: 'Os blocos pedem apoio para a maior festa de rua que a cidade já viu.', agir: 'Apoiar a festa', bom: 'Por 4 meses o comércio paga 50% mais imposto e a nota do povo sobe 5 pontos', ruim: 'Nada muda', vale: 4,
    pode: (e, c) => c.com >= 15, custo: e => 500 + e.info.empC * 0.12 },
  greve: { nome: 'Greve nos transportes', texto: 'Motorneiros, motoristas e maquinistas pararam e pedem aumento.', agir: 'Dar o aumento', bom: 'Tudo volta a funcionar hoje', ruim: 'Bonde, ônibus e metrô ficam parados por 4 meses', vale: 4,
    pode: e => e.info.transito.passageiros >= 50, custo: e => 500 + e.info.transito.passageiros * 2 },
  empresa: { nome: 'Empresa de fora', texto: 'Um grupo grande quer investir aqui, se a prefeitura ajudar a preparar o terreno.', agir: 'Ajudar a empresa', bom: 'Por 3 anos a indústria paga 25% mais imposto', ruim: 'Ela vai para outra cidade', vale: 36,
    pode: (e, c) => c.ind >= 20, custo: e => 1000 + e.info.empI * 0.9 } };
const vale = (e, id) => (e.efeitos[id] || 0) > e.mes;
// Dificuldade: caixa inicial, tamanho da verba federal e peso dos gastos do mês.
const NIVEIS = [{ nome: 'Tranquila', caixa: 20000, verba: 1, gasto: 1 }, { nome: 'Normal', caixa: 16000, verba: 0.8, gasto: 1.2 }, { nome: 'Difícil', caixa: 13000, verba: 0.6, gasto: 1.3 }];

function nova(mapaId, semente, dif = 0) {
  const mapa = globalThis.MAPAS[mapaId], n = mapa.n, t = n * n;
  const e = {
    reforma: '0'.repeat(BAIRROS.length), tec: [], saber: 0, avisoTec: 0, obras: [], jeito: '0'.repeat(BAIRROS.length), evento: null, efeitos: {}, resolvidos: 0, proxEvento: 0, abertos: 1, acordos: 0, programas: 0, avisoServ: 0, fogos: 0, salvos: 0, v: 1, mapa: mapaId, n, dif, mes: 0, caixa: NIVEIS[dif].caixa, imposto: 9, alvo: null, relevo: {}, divida: 0, parcela: 0, rng: (semente ?? 1) >>> 0, fim: false,
    rua: new Uint8Array(t), ponto: new Uint8Array(t), zona: new Uint8Array(t), nivel: new Uint8Array(t), era: new Uint8Array(t),
    vari: new Uint8Array(t), tipo: new Uint8Array(t), muro: new Uint8Array(t), trinca: new Uint8Array(t), tombo: new Uint8Array(t), perdidas: 0, serv: new Uint8Array(t), mata: new Uint8Array(t), tuneis: [], noticias: []
  };
  for (let k = 0; k < t; k++) e.mata[k] = mapa.tipo[k] === '3' ? 1 : 0;
  Metas.iniciar(e); preparar(e); recalcular(e);
  return e;
}

// Dados fixos do terreno, derivados do mapa (não vão para o arquivo salvo).
const terrenos = {};
// Desnível e altura de uma casa, pelos quatro cantos. cantos: (n + 1) x (n + 1) alturas.
function medeCasa(cantos, n, k) { const q = (k / n | 0) * (n + 1) + k % n, a = cantos[q], b = cantos[q + 1], c = cantos[q + n + 1], d = cantos[q + n + 2]; return [Math.max(a, b, c, d) - Math.min(a, b, c, d), (a + b + c + d) / 4]; }
function terreno(id) {
  if (terrenos[id]) return terrenos[id];
  const m = globalThis.MAPAS[id], n = m.n, t = n * n;
  const incl = new Float32Array(t), alt = new Float32Array(t), agua = new Uint8Array(t), distAgua = new Uint8Array(t).fill(99), distOrla = new Uint8Array(t).fill(99);   // orla: areia ou água, o que vier antes
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = y * n + x; [incl[k], alt[k]] = medeCasa(m.alt, n, k); agua[k] = m.tipo[k] === '1' ? 1 : 0;
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++)
    perto(n, x, y, 6, (q, d) => { if (agua[q] && d < distAgua[y * n + x]) distAgua[y * n + x] = d; if ((agua[q] || m.tipo[q] === '2') && d < distOrla[y * n + x]) distOrla[y * n + x] = d; });
  const regiao = Uint8Array.from(m.regiao, c => parseInt(c, 36)), planas = BAIRROS.map(() => 0), vizinhos = BAIRROS.map(() => new Set()), soma = BAIRROS.map(() => [0, 0, 0]);
  for (let k = 0; k < t; k++) {
    if (agua[k]) continue; const r = regiao[k]; soma[r][0] += k % n; soma[r][1] += k / n | 0; soma[r][2]++;
    if (incl[k] <= INCL_RISCO && m.tipo[k] === '0') planas[r]++;
    for (const q of viz4(n, k)) if (!agua[q] && regiao[q] !== r) vizinhos[r].add(regiao[q]);
  }
  for (const [a, b] of m.pontes || []) { vizinhos[a].add(b); vizinhos[b].add(a); }   // vizinhos por cima da água
  // casa do próprio bairro mais perto do meio dele: onde vai o nome
  const meio = BAIRROS.map(() => -1), dist = BAIRROS.map(() => 1e9);
  for (let k = 0; k < t; k++) { if (agua[k]) continue; const r = regiao[k], [a, b, c] = soma[r], d = (k % n - a / c) ** 2 + ((k / n | 0) - b / c) ** 2; if (d < dist[r]) { dist[r] = d; meio[r] = k; } }
  return (terrenos[id] = { incl, alt, agua, distAgua, distOrla, tipo: m.tipo, regiao, planas, vizinhos, meio, cantos: m.alt });
}
// Terreno da cidade: o do mapa, mais o que o jogador aplainou (e.relevo: canto -> altura). Só quem mexeu no relevo carrega uma cópia.
function terrenoDe(e) {
  const b = terreno(e.mapa), l = Object.keys(e.relevo || {}); return l.length ? moldar(proprio(b), e.n, l.map(q => [+q, e.relevo[q]])) : b;
}
const refazTerreno = e => Object.defineProperty(e, 'ter', { value: terrenoDe(e), enumerable: false, configurable: true });
const proprio = b => b.proprio ? b : { ...b, proprio: true, incl: b.incl.slice(), alt: b.alt.slice(), planas: b.planas.slice(), cantos: Float32Array.from(b.cantos) };
const casasDoCanto = (n, q) => { const x = q % (n + 1), y = q / (n + 1) | 0, r = []; for (const [i, j] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (x + i >= 0 && x + i < n && y + j >= 0 && y + j < n) r.push((y + j) * n + x + i); return r; };
function moldar(T, n, cantos) {
  const mexe = new Set(); for (const [q, h] of cantos) { T.cantos[q] = h; for (const k of casasDoCanto(n, q)) mexe.add(k); }
  for (const k of mexe) { const era = T.incl[k] <= INCL_RISCO; [T.incl[k], T.alt[k]] = medeCasa(T.cantos, n, k); if (!T.agua[k] && T.tipo[k] === '0') T.planas[T.regiao[k]] += (T.incl[k] <= INCL_RISCO) - era; } return T;
}
// Aplainar: a área fica na altura da primeira casa. Desvia de água, pedra, prédio, serviço e bairro fechado. Paga por casa mexida e por metro de terra tirado ou posto em cada canto.
const TERRA = { casa: 1000, metro: 100, max: 2000 };
function aplainar(e, a, b, aplicar) {
  const n = e.n, T = e.ter, nao = (motivo, custo = 0) => ({ ok: false, custo, motivo }), x0 = Math.min(a % n, b % n), x1 = Math.max(a % n, b % n), y0 = Math.min(a / n | 0, b / n | 0), y1 = Math.max(a / n | 0, b / n | 0), total = (x1 - x0 + 1) * (y1 - y0 + 1), nivel = Math.max(1, Math.round(T.alt[a]));
  if (e.fim) return nao('A cidade faliu'); if (total > TERRA.max) return nao(`Área grande demais: ${total.toLocaleString('pt-BR')} casas. O limite é ${TERRA.max.toLocaleString('pt-BR')} por vez`);
  const impede = k => T.agua[k] ? 'Não dá para aplainar a água' : !aberto(e, k) ? fechado(e, k) : T.tipo[k] === '4' ? 'Pedra não dá para aplainar' : e.nivel[k] || e.serv[k] ? 'Demola antes o que está em cima' : '';
  if (impede(a)) return nao(impede(a)); const livres = [], presos = new Set(), novo = new Map(), prende = k => { const q = k + (k / n | 0); for (const d of [0, 1, n + 1, n + 2]) presos.add(q + d); };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = y * n + x; if (impede(k)) prende(k); else livres.push(k); }
  for (const k of livres) { const o = k + (k / n | 0); for (const d of [0, 1, n + 1, n + 2]) { const q = o + d; if (!presos.has(q) && T.cantos[q] !== nivel && !casasDoCanto(n, q).some(v => T.agua[v])) novo.set(q, nivel); } }   // a beira da água não muda
  const antes = novo.size; for (let mudou = true; mudou;) {       // rua e construção não ficam na beira de um barranco: ali o terreno continua como era
    mudou = false; for (let y = Math.max(0, y0 - 1); y <= Math.min(n - 1, y1 + 1); y++) for (let x = Math.max(0, x0 - 1); x <= Math.min(n - 1, x1 + 1); x++) {
      const k = y * n + x; if (!(e.rua[k] || e.nivel[k] || e.serv[k])) continue; const qs = [0, 1, n + 1, n + 2].map(d => k + y + d); if (!qs.some(q => novo.has(q))) continue; const h = qs.map(q => novo.get(q) ?? T.cantos[q]), i = Math.max(...h) - Math.min(...h);
      if (i > T.incl[k] && i > (e.rua[k] ? INCL_RUA : e.nivel[k] ? INCL_ZONA : INCL_SERVICO)) { for (const q of qs) novo.delete(q); mudou = true; }
    }
  }
  let terra = 0; for (const q of novo.keys()) terra += Math.abs(T.cantos[q] - nivel);
  if (terra < 1) return nao(antes ? 'A construção vizinha ficaria na beira de um barranco: deixe uma folga' : 'Aqui já é plano');
  const lista = livres.filter(k => [0, 1, n + 1, n + 2].some(d => novo.has(k + (k / n | 0) + d))), casas = lista.length, fora = total - livres.length;
  const custo = Math.round((casas * TERRA.casa + terra * TERRA.metro) / 100) * 100; if (custo > e.caixa) return { ...nao('Falta dinheiro', custo), nivel, casas, fora };
  if (aplicar) {
    if (!T.proprio) Object.defineProperty(e, 'ter', { value: proprio(T), enumerable: false, configurable: true }); for (const [q, h] of novo) e.relevo[q] = h; moldar(e.ter, n, novo);
    for (const k of lista) e.mata[k] = e.muro[k] = e.trinca[k] = 0; e.caixa -= custo;
  }
  return { ok: true, custo, nivel, casas, fora, lista };
}
function preparar(e) {
  Object.defineProperty(e, 'ter', { value: terrenoDe(e), enumerable: false, configurable: true });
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
const aberto = (e, k) => temBairro(e, e.ter.regiao[k]);
const quantosAbertos = e => BAIRROS.filter((_, r) => r && temBairro(e, r)).length;
// Cada bairro aberto encarece o próximo.
const precoBairro = (e, r) => Math.round(BAIRROS[r].preco * (1 + 0.25 * quantosAbertos(e)) / 100) * 100;
function podeAbrir(e, r) {
  if (!BAIRROS[r] || temBairro(e, r)) return { ok: false, motivo: 'Já está aberto' };
  const preco = precoBairro(e, r);
  if (![...e.ter.vizinhos[r]].some(q => temBairro(e, q))) return { ok: false, preco, longe: true, motivo: 'Abra antes um bairro vizinho' };
  if (e.caixa < preco) return { ok: false, preco, motivo: 'Falta dinheiro' };
  return { ok: !e.fim, preco, motivo: e.fim ? 'A cidade faliu' : '' };
}
function abrirBairro(e, r) {
  const q = podeAbrir(e, r); if (!q.ok) return q;
  e.caixa -= q.preco; e.abertos += POT[r]; noticia(e, `Bairro aberto: ${BAIRROS[r].nome}. ${BAIRROS[r].bonus}.`, e.ter.meio[r], 'meta'); recalcular(e); return q;
}
const fechado = (e, k) => `Bairro fechado: ${BAIRROS[e.ter.regiao[k]].nome}`;

// ---------- transformar rua em avenida ----------
// A rua inteira que passa por k: segue reto nos cruzamentos, acompanha a curva quando só há um caminho e para na ponta ou na bifurcação.
function viaInteira(e, k) {
  if (!e.rua[k]) return []; const n = e.n, vista = new Set([k]), passo = (c, d) => { const q = c + d; return viz4(n, c).includes(q) && e.rua[q] ? q : -1; };
  const anda = d0 => { const l = []; let c = k, d = d0; for (;;) { let q = passo(c, d); if (q < 0) { const lados = (Math.abs(d) === 1 ? [n, -n] : [1, -1]).filter(x => passo(c, x) >= 0); if (lados.length !== 1) break; d = lados[0]; q = passo(c, d); } if (vista.has(q)) break; vista.add(q); l.push(q); c = q; } return l; };
  const tem = ds => ds.filter(d => passo(k, d) >= 0), H = tem([1, -1]), V = tem([n, -n]), segue = ds => { vista.clear(); vista.add(k); return [k, ...ds.flatMap(anda)]; };
  if (H.length === 1 && V.length === 1) return segue([...H, ...V]);
  const h = segue(H), v = segue(V); return H.length !== V.length ? H.length > V.length ? h : v : h.length >= v.length ? h : v;   // no cruzamento, a mais comprida
}
// Alarga todas as ruas da lista de uma vez. Não recalcula: quem chama recalcula.
function alargar(e, lista, aplicar) {
  const casas = [...new Set(lista)].filter(k => e.rua[k] === 1 && agir(e, 'avenida', k, false).custo > 0), custo = casas.reduce((s, k) => s + agir(e, 'avenida', k, false).custo, 0), motivo = e.fim ? 'A cidade faliu' : !casas.length ? 'Não há rua para alargar' : e.caixa < custo ? 'Falta dinheiro' : '', ok = !motivo;
  if (ok && aplicar) for (const k of casas) agir(e, 'avenida', k, true); return { ok, motivo, custo, casas, mes: casas.length * (MANUT.avenida - MANUT.rua) * NIVEIS[e.dif].gasto };
}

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
    if (!e.rua[k]) return nao('A parada fica em cima de uma rua'); if (acao === 'brt' && e.rua[k] !== 2) return nao('O BRT só passa em avenida: passe Avenida por cima desta rua antes');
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
    if (e.serv[k] === OBRA) return nao('Grande obra: para demolir, clique nela com Olhar');
    if (e.tombo[k]) return nao('Prédio tombado: para demolir, tire antes a proteção, com Olhar');
    if (!ocupado && !e.zona[k] && !e.muro[k]) return nao('Nada para demolir');
    custo = CUSTO.demolir * (1 + e.nivel[k] * 5);
    fazer = () => {
      if (e.ponto[k]) { e.ponto[k] = 0; return; }        // primeiro sai a parada, a rua fica
      if (e.rua[k]) e.tuneis = e.tuneis.filter(t => t.a !== k && t.b !== k);
      e.rua[k] = e.zona[k] = e.nivel[k] = e.serv[k] = e.muro[k] = e.trinca[k] = 0;
    };
  } else if (acao === 'tombar') {
    if (e.tombo[k]) return nao('Já é tombado');
    if (ano(e) < TOMBO.ano) return nao(`Tombar só a partir de ${TOMBO.ano}`);
    if (!e.nivel[k]) return nao('Use em cima de um prédio');
    if (e.era[k] >= eraAtual(e)) return nao('Prédio da época atual: só os de épocas passadas');
    custo = TOMBO.custo * e.nivel[k]; fazer = () => { e.tombo[k] = 1; };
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
// ---------- grandes obras ----------
const quadra = (n, k) => { const x = k % n, y = k / n | 0, r = []; if (x < 1 || y < 1 || x > n - 2 || y > n - 2) return r; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) r.push(k + j * n + i); return r; };
// Rua encostada num dos quatro lados da obra de centro k; -1 se não houver.
function ruaDaObra(e, k, id) { const n = e.n, x = k % n, y = k / n | 0; if (id === 'eolica') { let m = -1, d = 9; perto(n, x, y, 6, (q, z) => { if (e.rua[q] && z < d) { d = z; m = q; } }); return m; }   // cabo por baixo da água
  for (const d of [0, -1, 1]) for (const [i, j] of [[d, 2], [d, -2], [2, d], [-2, d]]) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < n && Y < n && e.rua[Y * n + X]) return Y * n + X; } return -1; }
const obraEm = (e, k) => e.serv[k] === OBRA ? e.obras.find(o => quadra(e.n, o.k).includes(k)) : undefined;
const igualaObras = (e, m) => { for (const o of e.obras) for (const k of quadra(e.n, o.k)) m[k] = m[o.k]; };   // a obra inteira segue a rua dela, também os cantos do fundo
const temObra = (e, id) => e.obras.some(o => o.id === id);
// Pode ter a obra agora? Sem olhar o lugar.
function podeObra(e, id) {
  const o = OBRAS.find(q => q.id === id), nao = motivo => ({ ok: false, motivo }); if (!o) return nao('Obra desconhecida');
  if (temObra(e, id) && !o.varias) return nao('Já foi feita'); if (e.fim) return nao('A cidade faliu');
  if (o.tec && !Tec.tem(e, o.tec)) return nao(`Pesquise antes, em Ciência: ${Tec.de(o.tec).nome}`);
  if (ano(e) < o.ano) return nao(`Só a partir de ${o.ano}`); if (e.info.pop < o.pop) return nao(`Precisa de ${o.pop.toLocaleString('pt-BR')} moradores`);
  return e.caixa < o.custo ? nao('Falta dinheiro') : { ok: true, motivo: '' };
}
function obra(e, id, k, aplicar, movendo) {
  const o = OBRAS.find(q => q.id === id), nao = (motivo, custo = 0) => ({ ok: false, custo, motivo }), p = movendo ? { ok: true } : podeObra(e, id), T = e.ter, c = quadra(e.n, k);
  if (!p.ok && p.motivo !== 'Falta dinheiro') return nao(p.motivo); if (!c.length) return nao('Fora do mapa');
  if (o.agua && e.tuneis.some(u => u.p)) { const p = casasPontes(e, true); if (c.some(q => p.has(q))) return nao('Tem uma ponte ou barca no caminho'); }
  let molhadas = 0, baixo = 1e9, alto = -1e9, custo = o.custo, predios = 0;
  for (const q of c) {
    if (T.agua[q]) { molhadas++; if (!o.agua) return nao('É água'); }
    else { if (!aberto(e, q)) return nao(fechado(e, q)); if (T.incl[q] > (o.alto ? 90 : INCL_SERVICO)) return nao('Terreno íngreme demais'); }
    if (e.rua[q]) return nao('Tem rua no caminho'); if (e.serv[q]) return nao('Tem um serviço no caminho');
    if (e.tombo[q]) return nao('Tem prédio tombado no caminho');
    if (e.nivel[q]) { predios++; custo += DESAPROPRIA * e.nivel[q]; } else if (e.mata[q]) custo += CUSTO.mata;
    baixo = Math.min(baixo, T.alt[q]); alto = Math.max(alto, T.alt[q]);
  }
  if (o.agua) {
    if (molhadas < o.agua) return nao('Precisa ficar quase todo em cima da água');
    if (o.mar) { if (ruaDaObra(e, k, id) < 0) return nao('Precisa de uma rua na margem, a até 6 casas'); } else if (!perto1(e, k)) return nao('Encoste o aterro na terra de um bairro aberto');
  } else if (o.alto ? T.alt[k] < o.alto : alto - baixo > 20) return nao(o.alto ? 'Precisa de um ponto mais alto' : 'Terreno íngreme demais');
  if (o.alto && T.alt[k] < alto - 12) return nao('Precisa ser no topo do morro');
  if (o.rua && ruaDaObra(e, k) < 0) return nao('Encoste a obra numa rua');
  const une = id === 'terminal' ? paradasPerto(e, ruaDaObra(e, k)) : null; if (une && !une.total) return nao('Precisa de uma parada ou barca a até 8 casas de rua');
  if (custo > e.caixa) return nao('Falta dinheiro', custo);
  if (aplicar) { for (const q of c) { e.serv[q] = OBRA; e.zona[q] = e.nivel[q] = e.mata[q] = e.muro[q] = e.trinca[q] = 0; } e.caixa -= custo; e.obras.push({ id, k }); noticia(e, `Inaugurada a grande obra: ${o.nome}. ${o.efeito}.`, k, 'meta'); recalcular(e); }
  return { ok: true, custo, predios, une };
}
// O que um centro de transporte encostado na rua k uniria.
function paradasPerto(e, k) {
  const r = { tipos: [0, 0, 0, 0, 0], barcas: 0, total: 0 }; for (const q of Transito.aPe(e, k, Transito.TERMINAL.anda).keys()) { if (e.ponto[q]) { r.tipos[e.ponto[q]]++; r.total++; } for (const u of e.tuneis) if (u.p === 2 && (u.a === q || u.b === q)) { r.barcas++; r.total++; } }
  r.modos = r.tipos.filter(Boolean).length + (r.barcas ? 1 : 0); return r;
}
// Aterro: alguma terra aberta a até 2 casas do centro.
function perto1(e, k) { let r = false; perto(e.n, k % e.n, k / e.n | 0, 2, q => { if (!e.ter.agua[q] && aberto(e, q)) r = true; }); return r; }
// Mover: obra, usina, represa, praça ou posto muda de lugar por um quarto do preço, mais o que houver para derrubar no lugar novo.
const MUDANCA = 0.25, SERVICOS = { usina: USINA, represa: REPRESA, praca: PRACA, ...POSTOS };
function oQueMove(e, k) {
  const o = k >= 0 && obraEm(e, k); if (o) { const q = OBRAS.find(x => x.id === o.id); return { obra: o.id, nome: q.nome, k: o.k, base: q.custo, casas: quadra(e.n, o.k) }; }
  const id = k >= 0 && Object.keys(SERVICOS).find(q => SERVICOS[q] === e.serv[k]); return id ? { id, k, base: CUSTO[id], casas: [k] } : null;
}
function mover(e, a, b, aplicar) {
  const nao = (motivo, custo = 0) => ({ ok: false, custo, motivo }), q = oQueMove(e, a); if (e.fim) return nao('A cidade faliu'); if (!q) return nao('Aqui não há obra nem serviço para mover'); if (q.k === b) return nao('Já está aqui');
  const caixa = e.caixa, obras = e.obras, serv = q.casas.map(k => e.serv[k]), era = e.era[q.k]; let r;
  const tira = () => { for (const k of q.casas) e.serv[k] = 0; e.obras = obras.filter(o => !(q.obra && o.k === q.k)); e.caixa = 1e15; }, volta = () => { q.casas.forEach((k, i) => { e.serv[k] = serv[i]; }); e.obras = obras; e.caixa = caixa; };
  tira(); try { r = q.obra ? obra(e, q.obra, b, false, true) : agir(e, q.id, b, false); } finally { volta(); } if (!r.ok) return nao(r.motivo);
  const custo = Math.round(q.base * MUDANCA) + r.custo - q.base; if (custo > caixa) return nao('Falta dinheiro', custo);
  if (aplicar) {
    tira(); if (q.obra) { for (const k of quadra(e.n, b)) { e.serv[k] = OBRA; e.zona[k] = e.nivel[k] = e.mata[k] = e.muro[k] = e.trinca[k] = 0; } e.obras = obras.map(o => o.k === q.k ? { ...o, k: b } : o); noticia(e, `${q.nome} mudou de lugar.`, b); } else { agir(e, q.id, b, true); e.era[b] = era; }
    e.caixa = caixa - custo; recalcular(e);
  }
  return { ok: true, custo, predios: r.predios || 0 };
}
function demolirObra(e, k) { const o = obraEm(e, k); if (!o) return false; for (const q of quadra(e.n, o.k)) e.serv[q] = 0; e.obras = e.obras.filter(q => q !== o); noticia(e, `${OBRAS.find(q => q.id === o.id).nome}: obra demolida.`, o.k); recalcular(e); return true; }
// Lugares onde a obra cabe, os mais vazios primeiro e sem um encostar no outro.
function lugaresObra(e, id, max = 60) {
  const pts = []; if (id === 'terminal') { for (let q = 0; q < e.n * e.n; q++) if (e.ponto[q]) pts.push(q); for (const u of e.tuneis) if (u.p === 2) pts.push(u.a, u.b); } const paradaNoRaio = k => pts.some(q => Math.abs(q % e.n - k % e.n) + Math.abs((q / e.n | 0) - (k / e.n | 0)) <= 12);
  const l = []; for (let k = 0; k < e.n * e.n; k++) { if (!OBRAS.find(o => o.id === id).agua !== !e.ter.agua[k]) continue; if (id === 'terminal' && !paradaNoRaio(k)) continue; const r = obra(e, id, k, false); if (r.ok || r.custo) l.push({ k, c: r.custo - (r.une ? 20000 * r.une.modos + 500 * r.une.total : 0) }); }   // terminal: primeiro onde une mais
  l.sort((a, b) => a.c - b.c || a.k - b.k); const r = [], usado = new Set(); for (const { k } of l) { if (r.length >= max) break; if (usado.has(k)) continue; r.push(k); perto(e.n, k % e.n, k / e.n | 0, 2, q => usado.add(q)); } return r;
}
// ---------- reforma de bairro ----------
function podeReformar(e, r) {
  const a = +e.reforma[r], q = REFORMAS[a + 1], total = perfilBairro(e, r).total, nao = (motivo, custo = 0) => ({ ok: false, motivo, custo, etapa: a + 1 });
  if (!(temBairro(e, r))) return nao('Bairro fechado'); if (!q) return nao('Reforma completa'); if (e.fim) return nao('A cidade faliu');
  if (total < MIN_JEITO) return nao(`Precisa de ${MIN_JEITO} quadras construídas`);
  const custo = Math.round((q.custo + q.quadra * total) * (Tec.tem(e, 'participa') ? 0.8 : 1) / 500) * 500; return e.caixa < custo ? nao('Falta dinheiro', custo) : { ok: true, motivo: '', custo, etapa: a + 1 };
}
function reformar(e, r) {
  const p = podeReformar(e, r); if (!p.ok) return p; e.caixa -= p.custo; e.reforma = e.reforma.slice(0, r) + p.etapa + e.reforma.slice(r + 1);
  noticia(e, `${BAIRROS[r].nome} reformado: ${REFORMAS[p.etapa].nome}. ${REFORMAS[p.etapa].efeito}.`, e.ter.meio[r], 'meta'); recalcular(e); return p;
}
// ---------- jeito dos bairros ----------
function perfilBairro(e, r) { return (e.info.perfil || [])[r] || { total: 0, res: 0, com: 0, ind: 0, valor: 0, hotel: 0, teatro: 0, praca: 0 }; }
function jeitoDe(e, r) { const q = perfilBairro(e, r); return q.total < MIN_JEITO ? 0 : Math.max(0, JEITOS.findIndex(j => j && j.serve(q))); }
function conferirJeitos(e) {
  const l = [...e.jeito]; BAIRROS.forEach((b, r) => { const j = jeitoDe(e, r), antes = +l[r]; if (j === antes) return; l[r] = j;
    noticia(e, j ? `${b.nome} virou um bairro ${JEITOS[j].nome.toLowerCase()}: ${JEITOS[j].bonus}.` : `${b.nome} deixou de ser um bairro ${JEITOS[antes].nome.toLowerCase()}.`, e.ter.meio[r], j ? 'meta' : 'info'); }); e.jeito = l.join('');
}
// ---------- acontecimentos ----------
function naOrla(e) { const l = []; for (let k = 0; k < e.n * e.n; k++) if (!e.ter.agua[k] && e.ter.distAgua[k] <= 1 && (e.nivel[k] || e.serv[k] === PRACA)) l.push(k); return l; }
function sortearEvento(e) {
  const c = { orla: naOrla(e).length, represas: e.info.nServ[REPRESA], com: 0, ind: 0 }; for (let k = 0; k < e.n * e.n; k++) if (e.nivel[k]) { if (e.zona[k] === C) c.com++; else if (e.zona[k] === I) c.ind++; }
  const l = Object.keys(ACONTECE).filter(id => id !== e.ultimoEvento && ACONTECE[id].pode(e, c)); if (!l.length) return;
  const id = l[Math.floor(sorteio(e) * l.length)]; e.ultimoEvento = id; e.evento = { id, custo: Math.round(ACONTECE[id].custo(e, c) / 50) * 50 };
}
// Resposta do jogador. Sem dinheiro não dá para agir.
function decidir(e, age) {
  const q = e.evento; if (!q || (age && e.caixa < q.custo)) return false; const a = ACONTECE[q.id], fim = e.mes + a.vale; e.evento = null;
  if (age) { e.caixa -= q.custo; e.resolvidos++; }
  const efeito = { ressaca: age ? '' : 'ressaca', seca: age ? 'secaLeve' : 'seca', festa: age ? 'festa' : '', greve: age ? '' : 'greve', empresa: age ? 'empresa' : '' }[q.id];
  if (efeito) e.efeitos[efeito] = fim; noticia(e, `${a.nome}: ${(age ? a.bom : a.ruim).replace(/^./, c => c.toLowerCase())}.`, -1, age || q.id === 'festa' || q.id === 'empresa' ? 'info' : 'ruim'); recalcular(e); return true;
}
function bateRessaca(e) {
  const l = naOrla(e); let c = 0, onde = -1; for (const k of l) if (c < 8 && sorteio(e) < 0.35) { if (e.serv[k]) e.serv[k] = 0; else e.nivel[k]--; c++; onde = k; }
  noticia(e, c ? `Ressaca: o mar avançou e atingiu ${c} ${c > 1 ? 'quadras' : 'quadra'} da orla.` : 'Ressaca: o mar bateu forte, mas não levou nada.', onde, c ? 'ruim' : 'chuva');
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
  if (L.length > TUNEL_MAX) return nao(`Longe demais: o túnel vai até ${TUNEL_MAX} casas`);
  if (L.slice(1, -1).some(k => T.agua[k])) return nao('O túnel não passa por baixo da água: use Ponte');   // passa por baixo de morro, rua e prédio
  if (e.tuneis.some(t => (t.a === a && t.b === b) || (t.a === b && t.b === a))) return nao('Esse túnel já existe');
  const custo = Math.round(CUSTO.tunel * L.length * (Tec.tem(e, 'tatuzao') ? 0.7 : 1));
  if (custo > e.caixa) return { ok: false, custo, motivo: 'Falta dinheiro' };
  if (aplicar) {
    e.caixa -= custo; e.tuneis.push({ a, b, c: L.length });
    for (const k of [a, b]) { e.rua[k] = e.rua[k] || 1; e.zona[k] = 0; e.mata[k] = 0; }
  }
  return { ok: true, custo };
}
// Ponte: reta, de terra a terra, só água no meio. Fica na mesma lista dos túneis, com p = 1, e por isso leva rua, luz e água.
const PONTE_MAX = 60, TUNEL_MAX = 80;   // em casas
// Pontes unidas: paralelas que viram uma só, bem larga. Cada uma passa a aguentar mais do que sozinha; o grupo é o número g, igual em todas.
const UNIR = { bonus: 0.25, max: 6, folga: 3, preco: 2, acesso: 8 }, ganhaUnida = m => 1 + UNIR.bonus * (m - 1);
const unidas = (e, u) => u.p === 1 && u.g !== undefined ? e.tuneis.filter(q => q.p === 1 && q.g === u.g) : [u];
const eixoPonte = (n, u) => { const deitada = (u.a / n | 0) === (u.b / n | 0), c = k => deitada ? k % n : k / n | 0; return { deitada, linha: deitada ? u.a / n | 0 : u.a % n, de: Math.min(c(u.a), c(u.b)), ate: Math.max(c(u.a), c(u.b)), vai: c(u.a) < c(u.b) }; };
// Pontes que dá para juntar com u: mesma direção, a até 3 casas uma da outra, lado a lado em pelo menos metade do comprimento.
function paralelas(e, u) {
  const n = e.n, r = unidas(e, u).slice(), pode = (x, y) => { const p = eixoPonte(n, x), q = eixoPonte(n, y), d = Math.abs(p.linha - q.linha); return p.deitada === q.deitada && d >= 1 && d <= UNIR.folga && Math.min(p.ate, q.ate) - Math.max(p.de, q.de) >= Math.min(p.ate - p.de, q.ate - q.de) / 2; };
  for (const x of r) for (const y of e.tuneis) if (y.p === 1 && !r.includes(y) && pode(x, y)) { const g = unidas(e, y); if (r.length + g.length <= UNIR.max) r.push(...g); } return r;
}
const pontePor = (e, k) => e.tuneis.find(u => u.p === 1 && (u.a === k || u.b === k)) || (q => q && q.u.p === 1 ? q.u : null)(casasPontes(e).get(k));
// Preço pelo tráfego que a união acrescenta, vezes o comprimento. As cabeças viram avenida.
function unir(e, k, aplicar) {
  const nao = (motivo, mais) => ({ ok: false, custo: 0, motivo, ...mais }), u = pontePor(e, k); if (!u) return nao('Clique numa ponte'); if (e.fim) return nao('A cidade faliu');
  const l = paralelas(e, u), m = l.length, ja = unidas(e, u).length, cabe = l.reduce((s, q) => s + Math.min(...[q.a, q.b].map(x => Transito.capRua(e, e.rua[x] || 1))) * ganhaUnida(unidas(e, q).length), 0);
  if (ja === m) return nao(m >= UNIR.max ? 'Já está na largura máxima' : 'Nenhuma ponte paralela a até 3 casas: faça outra ao lado para poder unir', { m, cabe });
  const ganho = x => Transito.CAP[2] * UNIR.bonus * x * (x - 1), grupos = new Map(l.map(q => [q.g ?? 's' + q.a, unidas(e, q).length])), mais = ganho(m) - [...grupos.values()].reduce((s, x) => s + ganho(x), 0), longo = l.reduce((s, q) => s + q.c, 0) / m;
  const custo = Math.round(mais * longo * UNIR.preco * (Tec.tem(e, 'tatuzao') ? 0.7 : 1) / 100) * 100, r = { ok: custo <= e.caixa, custo, m, cabe, vai: m * Transito.capRua(e, 2) * ganhaUnida(m), motivo: custo <= e.caixa ? '' : 'Falta dinheiro' };
  if (aplicar && r.ok) { e.caixa -= custo; const g = Math.min(...l.flatMap(q => [q.a, q.b])); for (const q of l) { q.g = g; e.rua[q.a] = e.rua[q.b] = 2; } } return r;
}
// Uma ponte de cada conjunto que ainda dá para unir.
const univeis = e => { const visto = new Set(), r = []; for (const u of e.tuneis) if (u.p === 1 && !visto.has(u)) { const l = paralelas(e, u); for (const q of l) visto.add(q); if (l.length > unidas(e, u).length) r.push(u.a); } return r; };
const casasPontes = (e, barcas) => { const r = new Map(); for (const u of e.tuneis) if (u.p === 1 || u.p === 3 || barcas && u.p) casasTunel(e, u.a, u.b).forEach((k, i, L) => { if (i && i < L.length - 1) r.set(k, { u, i: i - 1, de: L.length - 2 }); });
  const grupos = new Map(); for (const u of e.tuneis) if (u.p === 1 && u.g !== undefined) { if (!grupos.has(u.g)) grupos.set(u.g, []); grupos.get(u.g).push(u); }
  for (const g of grupos.values()) if (g.length > 1) {          // pista contínua: mesma altura em todas e o vão entre elas coberto
    const n = e.n, T = e.ter, l = g.map(u => ({ u, ...eixoPonte(n, u) })).sort((a, b) => a.linha - b.linha), de = Math.min(...l.map(q => q.de)), ate = Math.max(...l.map(q => q.ate)), casa = (linha, c) => l[0].deitada ? linha * n + c : c * n + linha;
    const media = f => l.reduce((s, q) => s + T.alt[f(q)], 0) / l.length, h = [media(q => casa(q.linha, q.de)), media(q => casa(q.linha, q.ate))], meio = l[l.length >> 1].u;
    const poe = (q, linha, c, ini = q.de, fim = q.ate) => { const k = casa(linha, c); if (T.agua[k] && !e.serv[k]) r.set(k, { u: q.u, i: q.vai ? c - de - 1 : ate - 1 - c, de: ate - de - 1, h: q.vai ? h : [h[1], h[0]], larga: 1, desce: q.vai ? [c - ini - 1, fim - 1 - c] : [fim - 1 - c, c - ini - 1], torre: q.u === meio }); };
    l.forEach((q, i) => { for (let c = q.de + 1; c < q.ate; c++) poe(q, q.linha, c); const p = l[i + 1]; if (p) for (let x = q.linha + 1; x < p.linha; x++) for (let c = Math.max(q.de, p.de) + 1; c < Math.min(q.ate, p.ate); c++) poe(q, x, c, Math.max(q.de, p.de), Math.min(q.ate, p.ate)); });
    for (const q of l) for (let x = q.linha; x <= l.at(-1).linha; x++) for (let c = de; c <= ate; c++) { const k = casa(x, c), v = r.get(k); if (v && v.larga) { const ao = l[0].deitada ? n : 1, tem = y => (r.get(y) || {}).larga === 1; v.lados = [tem(k - ao), tem(k + ao)]; } }
  }
  return r; };
function ponte(e, a, b, aplicar) {
  const nao = motivo => ({ ok: false, custo: 0, motivo }), L = casasTunel(e, a, b), T = e.ter;
  if (e.fim) return nao('A cidade faliu');
  if (!L || L.length < 3) return nao('Arraste em linha reta, de uma margem à outra');
  for (const k of [a, b]) {
    if (T.agua[k]) return nao('A ponte começa e termina em terra');
    if (!aberto(e, k)) return nao(fechado(e, k));
    if (e.serv[k] || e.nivel[k]) return nao('Cabeça da ponte ocupada: demola o que está ali');
    if (T.incl[k] > INCL_RUA) return nao('Margem íngreme demais');
  }
  const meio = L.slice(1, -1), pontes = casasPontes(e);
  if (meio.some(k => !T.agua[k])) return nao('A ponte só passa por cima da água');
  if (meio.length > PONTE_MAX) return nao(`Longe demais: a ponte vai até ${PONTE_MAX} casas de água`);
  if (meio.some(k => pontes.has(k))) return nao('Já tem uma ponte no caminho');
  if (meio.some(k => e.serv[k])) return nao('Tem uma obra no caminho');
  const custo = Math.round(CUSTO.ponte * L.length * (Tec.tem(e, 'tatuzao') ? 0.7 : 1));
  if (custo > e.caixa) return { ok: false, custo, motivo: 'Falta dinheiro' };
  if (aplicar) {
    e.caixa -= custo; e.tuneis.push({ a, b, c: L.length, p: 1 });
    for (const k of [a, b]) { e.rua[k] = e.rua[k] || 1; e.zona[k] = 0; e.mata[k] = 0; }
  }
  return { ok: true, custo };
}
// Ponte Rio-Niterói: de uma margem da baía à outra, com preço fechado. Pode repetir, e cada nova custa o dobro da anterior. Leva tanta gente quanto 4 avenidas. Nas contas de ruas, luz e água é uma ponte; fica na mesma lista, com p = 3.
const TRAVESSIA = { id: 'rioniteroi', nome: 'Ponte Rio-Niterói', ano: 1974, pop: 12000, custo: 600000, manut: 220, max: 130, vale: 4, efeito: 'Liga os dois lados da baía com rua, energia e água. Via rápida de 8 faixas: leva tanta gente quanto 4 avenidas. A primeira também atrai muito turista', onde: 'Em linha reta, de um bairro aberto do Rio a um de Niterói' };
const temTravessia = e => e.tuneis.some(u => u.p === 3), travessias = e => e.tuneis.filter(u => u.p === 3), precoTravessia = e => TRAVESSIA.custo * 2 ** travessias(e).length, doLeste = (e, k) => e.ter.regiao[k] >= LESTE;
function podeTravessia(e) {
  const nao = motivo => ({ ok: false, motivo }), o = TRAVESSIA; if (e.fim) return nao('A cidade faliu');
  if (ano(e) < o.ano) return nao(`Só a partir de ${o.ano}`); if (e.info.pop < o.pop) return nao(`Precisa de ${o.pop.toLocaleString('pt-BR')} moradores`);
  if (!BAIRROS.some((_, r) => r >= LESTE && temBairro(e, r))) return nao('Abra antes o bairro de Niterói, pelo Centro, pelo Porto ou pelo Caju');
  return e.caixa < precoTravessia(e) ? nao('Falta dinheiro') : { ok: true, motivo: '' };
}
function rioniteroi(e, a, b, aplicar) {
  const nao = motivo => ({ ok: false, custo: 0, motivo }), q = podeTravessia(e), L = casasTunel(e, a, b), T = e.ter, custo = precoTravessia(e);
  if (!q.ok && q.motivo !== 'Falta dinheiro') return nao(q.motivo); if (!L || L.length < 3) return nao('Arraste em linha reta, de uma margem à outra');
  if (doLeste(e, a) === doLeste(e, b)) return nao('Ela vai do Rio até Niterói');
  for (const k of [a, b]) {
    if (T.agua[k]) return nao('A ponte começa e termina em terra'); if (!aberto(e, k)) return nao(fechado(e, k));
    if (e.serv[k] || e.nivel[k]) return nao('Cabeça da ponte ocupada: demola o que está ali'); if (T.incl[k] > INCL_RUA) return nao('Margem íngreme demais');
    if (e.tuneis.some(u => u.a === k || u.b === k)) return nao('Já tem ponte, túnel ou barca saindo daqui');
  }
  const meio = L.slice(1, -1), pontes = casasPontes(e); if (meio.some(k => !T.agua[k])) return nao('A ponte só passa por cima da água');
  if (meio.length > TRAVESSIA.max) return nao('Longe demais'); if (meio.some(k => pontes.has(k))) return nao('Já tem uma ponte no caminho'); if (meio.some(k => e.serv[k])) return nao('Tem uma obra no caminho');
  if (!q.ok) return { ok: false, custo, motivo: q.motivo };
  if (aplicar) { e.caixa -= custo; e.tuneis.push({ a, b, c: L.length, p: 3 }); for (const k of [a, b]) { e.rua[k] = 2; e.zona[k] = 0; e.mata[k] = 0; } const t = travessias(e).length; noticia(e, t > 1 ? `Inaugurada a ${t}ª Ponte Rio-Niterói.` : 'Inaugurada a Ponte Rio-Niterói: os dois lados da baía estão ligados.', b, 'meta'); }
  return { ok: true, custo };
}
// Acordos com as cidades vizinhas, para quem já chegou à borda do mapa. Vender rende menos que o custo de uma usina nova; comprar sai o dobro de produzir.
const FRONTEIRA = [25, 26, 35], ACORDOS = [
  { id: 'vendeLuz', nome: 'Vender energia que sobra', bom: 'A sobra vira dinheiro todo mês. Energia limpa (Parque solar e eólico) é vendida por 5 vezes mais que a das usinas', preco: 0.003, limpa: 0.015 }, { id: 'vendeAgua', nome: 'Vender água que sobra', bom: 'A sobra das represas vira dinheiro todo mês', preco: 0.002 },
  { id: 'compraLuz', nome: 'Comprar energia', bom: 'Cobre a falta nas ruas que já têm uma usina ligada, até 6.000', ruim: 'Custa o dobro de produzir', preco: 0.02 }, { id: 'compraAgua', nome: 'Comprar água', bom: 'Cobre a falta nas ruas que já têm uma represa ligada, até 6.000', ruim: 'Custa o dobro de produzir', preco: 0.01 }];
const COMPRA_MAX = 6000, temFronteira = e => FRONTEIRA.some(r => temBairro(e, r)), acordo = (e, id) => temFronteira(e) && (e.acordos >> ACORDOS.findIndex(a => a.id === id)) & 1;
function fazerAcordo(e, i, liga) { if (!ACORDOS[i] || !temFronteira(e)) return; e.acordos = liga ? e.acordos | 1 << i : e.acordos & ~(1 << i); recalcular(e); }
// Barca: leva gente de uma margem à outra, mais longe que a ponte; não leva energia, água nem serviço. Passa por baixo das pontes.
const BARCA_MIN = 6, BARCA_MAX = 130;
function barca(e, a, b, aplicar) {
  const nao = motivo => ({ ok: false, custo: 0, motivo }), L = casasTunel(e, a, b), T = e.ter;
  if (e.fim) return nao('A cidade faliu'); if (!Tec.tem(e, 'bilhete')) return nao('Pesquise antes, em Ciência: Bilhete único');
  if (!L || L.length < 3) return nao('Arraste em linha reta, de uma margem à outra');
  for (const k of [a, b]) {
    if (T.agua[k]) return nao('A estação da barca fica em terra'); if (!aberto(e, k)) return nao(fechado(e, k));
    if (e.serv[k] || e.nivel[k]) return nao('Lugar da estação ocupado: demola o que está ali'); if (T.incl[k] > INCL_RUA) return nao('Margem íngreme demais');
    if (e.tuneis.some(u => u.a === k || u.b === k)) return nao('Já tem ponte, túnel ou barca saindo daqui');
  }
  const meio = L.slice(1, -1); if (meio.some(k => !T.agua[k])) return nao('A barca só passa pela água');
  if (meio.length < BARCA_MIN) return nao('Perto demais para uma barca: faça uma ponte'); if (meio.length > BARCA_MAX) return nao('Longe demais para a barca');
  if (meio.some(k => e.serv[k])) return nao('Tem uma obra no caminho');
  const custo = CUSTO.barca + CUSTO.barcaCasa * L.length; if (custo > e.caixa) return { ok: false, custo, motivo: 'Falta dinheiro' };
  if (aplicar) { e.caixa -= custo; e.tuneis.push({ a, b, c: L.length, p: 2 }); for (const k of [a, b]) { e.rua[k] = e.rua[k] || 1; e.zona[k] = 0; e.mata[k] = 0; } }
  return { ok: true, custo };
}
// Onde dá para fazer ponte ou barca: uma margem -> a outra. Longe das ruas aparece um ponto a cada três, para não encher a tela.
function lugaresPonte(e, modo) {
  const deBarca = modo === true || modo === 'barca', grande = modo === 'rioniteroi';
  const faz = grande ? rioniteroi : deBarca ? barca : ponte, falha = deBarca ? 6 : 3;
  const n = e.n, T = e.ter, r = new Map(), serve = k => !T.agua[k] && T.incl[k] <= INCL_SERVICO && aberto(e, k);
  const rua = k => { let p = false; perto(n, k % n, k / n | 0, 3, q => { if (e.rua[q]) p = true; }); return p; };
  for (let a = 0; a < n * n; a++) if (serve(a)) for (const p of [1, n]) {
    let b = a + p; const fica = () => b < n * n && (p === n || (b / n | 0) === (a / n | 0)); if (!fica() || !T.agua[b]) continue;
    while (fica() && T.agua[b]) b += p; if (!fica() || !serve(b) || (b - a) / p < 3) continue;
    if (deBarca && (b - a) / p <= BARCA_MIN || grande && doLeste(e, a) === doLeste(e, b)) continue; const q = faz(e, a, b, false), d = (b - a) / p, ja = q.custo > 0 && (rua(a) || rua(b)); if (!q.ok && q.motivo !== 'Falta dinheiro' || !ja && (p === 1 ? a / n | 0 : a % n) % falha) continue;
    for (const [x, y] of [[a, b], [b, a]]) { const o = r.get(x); if (!o || d < o.d) r.set(x, { b: y, d, perto: ja }); }
  }
  return r;
}
// Onde dá para furar: boca -> outra ponta do túnel mais curto. Só bocas em terreno quase plano, onde cabe um bairro.
function lugaresTunel(e) {
  const n = e.n, T = e.ter, r = new Map();
  const anota = (a, b, d) => { const q = r.get(a); if (!q || d < q.d) r.set(a, { b, d }); };
  for (let a = 0; a < n * n; a++) {
    if (T.agua[a] || T.incl[a] > INCL_SERVICO) continue;
    for (const p of [1, n]) for (let d = 3; d <= 40; d++) {        // só por baixo de morro: a primeira saída do outro lado
      const c = a + p * (d - 1), b = c + p; if (c >= n * n || T.agua[c] || T.alt[c] < T.alt[a] + 4 || d === 3 && T.alt[a + p] < T.alt[a] + 4) break;
      if (b >= n * n || (p === 1 && (b / n | 0) !== (a / n | 0))) break;
      if (T.agua[b] || T.incl[b] > INCL_SERVICO) continue;
      let morro = true; for (let i = 1; i < d && morro; i++) morro = T.alt[a + p * i] >= T.alt[b] + 4; if (!morro) continue;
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
  if (z === I) {
    let saude = false; if (s >= 0.3 && s < 0.85) perto(e.n, k % e.n, k / e.n | 0, 4, q => { if (e.serv[q] === SAUDE) saude = true; });
    return saude ? 5 : agua <= 3 && s < 0.55 ? 2 : s < 0.35 ? 1 : s < 0.65 ? 3 : s > 0.85 ? 4 : 0;
  }
  let praca = false; perto(e.n, k % e.n, k / e.n | 0, 3, q => { if (e.serv[q] === PRACA) praca = true; });
  return e.ter.distOrla[k] <= 2 && s < 0.5 ? 2 : praca && s < 0.45 ? 3 : s > 0.7 ? 1 : 0;
}
const tipoDe = (e, k) => (TIPOS[e.zona[k]] || [])[e.tipo[k]] || null;

// ---------- redes, valor e demanda ----------
function recalcular(e) {
  const n = e.n, t = n * n, T = e.ter;
  const luz = new Uint8Array(t), agua = new Uint8Array(t), acesso = new Int32Array(t).fill(-1), valor = new Float32Array(t);
  const usa = k => e.nivel[k] ? (e.zona[k] === R ? POP : EMP[e.zona[k]])[e.nivel[k]] : 0;
  const porRua = new Map(), ligadas = [], vivo = [];   // ligadas: zona ou serviço; vivo: tudo que o jogador pôs. O resto do mapa não entra nas contas
  const [z4, s4, r4, n4, m4, o4, c4] = ['zona', 'serv', 'rua', 'nivel', 'muro', 'tombo', 'trinca'].map(c => new Uint32Array(e[c].buffer, e[c].byteOffset, t >> 2));   // olha 4 casas de cada vez: quase todo o mapa está vazio
  for (let j = 0; j < t >> 2; j++) if (z4[j] | s4[j] | r4[j] | n4[j] | m4[j] | o4[j] | c4[j]) for (let k = j * 4; k < j * 4 + 4; k++) if (e.zona[k] || e.serv[k]) { ligadas.push(k); vivo.push(k); } else if (e.rua[k] || e.nivel[k] || e.muro[k] || e.tombo[k] || e.trinca[k]) vivo.push(k);
  for (const k of ligadas) {
    let melhor = 9, x = k % n, y = k / n | 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const d = Math.abs(i) + Math.abs(j), X = x + i, Y = y + j;
      if (!d || d > 2 || d >= melhor || X < 0 || Y < 0 || X >= n || Y >= n) continue;
      if (e.rua[Y * n + X]) { melhor = d; acesso[k] = Y * n + X; }
    }
    if (acesso[k] >= 0) { if (!porRua.has(acesso[k])) porRua.set(acesso[k], []); porRua.get(acesso[k]).push(k); }
  }
  for (const o of e.obras) { const a = ruaDaObra(e, o.k, o.id); if (acesso[o.k] !== a) { if (acesso[o.k] >= 0) porRua.set(acesso[o.k], porRua.get(acesso[o.k]).filter(q => q !== o.k)); acesso[o.k] = a; if (a >= 0) { if (!porRua.has(a)) porRua.set(a, []); porRua.get(a).push(o.k); } } }
  const ativa = id => e.obras.some(o => o.id === id && (!OBRAS.find(q => q.id === id).rua || acesso[o.k] >= 0)), centro = id => (e.obras.find(o => o.id === id) || { k: -1 }).k, centros = id => new Set(e.obras.filter(o => o.id === id).map(o => o.k));
  const liga = new Map();
  for (const u of e.tuneis) if (u.p !== 2) { for (const [a, b] of [[u.a, u.b], [u.b, u.a]]) { if (!liga.has(a)) liga.set(a, []); liga.get(a).push(b); } }
  const solar = centros('solar'), eolica = centros('eolica'), fonte = (k, tipo) => e.serv[k] === tipo || (tipo === USINA && (solar.has(k) || eolica.has(k)));
  const rede = (tipo, saida, capDe) => {
    // Capacidade somada por malha de ruas; quem está mais perto da fonte recebe primeiro.
    const visto = new Uint8Array(t), compra = acordo(e, tipo === USINA ? 'compraLuz' : 'compraAgua') ? COMPRA_MAX : 0; let capTotal = 0, usoTotal = 0, comprado = 0; const fora = new Set();   // fora: quadras atendidas com o que se compra
    for (const f of ligadas) {
      if (!fonte(f, tipo)) continue;
      capTotal += capDe(f);
      if (acesso[f] < 0 || visto[acesso[f]]) continue;
      const fila = [acesso[f]]; visto[acesso[f]] = 1; let cap = 0;
      for (let i = 0; i < fila.length; i++) {
        for (const k of porRua.get(fila[i]) || []) if (fonte(k, tipo)) cap += capDe(k);
        for (const q of viz4(n, fila[i]).concat(liga.get(fila[i]) || [])) if (e.rua[q] && !visto[q]) { visto[q] = 1; fila.push(q); }
      }
      for (const r of fila) for (const k of porRua.get(r) || []) {
        if (e.serv[k]) { saida[k] = 1; continue; }
        const u = Math.max(usa(k), 1) * (tipo === REPRESA ? (economia ? 0.75 : 1) * (tec.has('sanear') ? 0.9 : 1) : 1);
        if (cap >= u) { cap -= u; usoTotal += usa(k) ? u : 0; saida[k] = 1; } else if (comprado + u <= compra) { comprado += u; saida[k] = 1; fora.add(k); }
      }
    }
    return { cap: capTotal, uso: usoTotal, comprado, fora };
  };
  // Quem mora a até ALCANCE casas de rua de um posto é atendido por ele.
  const alcance = (tipo, longe, so = null) => {
    const dist = DIST.length === t ? DIST : (DIST = new Int16Array(t).fill(-1)), fila = [], r = new Uint8Array(t);   // a mesma folha de rascunho serve a todos: no fim, limpa só o que usou
    for (const k of ligadas) if ((so ? so.has(k) : e.serv[k] === tipo) && acesso[k] >= 0 && dist[acesso[k]] < 0) { dist[acesso[k]] = 0; fila.push(acesso[k]); }
    for (let i = 0; i < fila.length; i++) { const a = fila[i]; for (const k of porRua.get(a) || []) r[k] = 1; if (dist[a] < longe) for (const q of viz4(n, a).concat(liga.get(a) || [])) if (e.rua[q] && dist[q] < 0) { dist[q] = dist[a] + 1; fila.push(q); } }
    for (const a of fila) dist[a] = -1; return r;
  };
  e.greve = vale(e, 'greve') ? 1 : 0; const terminais = e.obras.filter(o => o.id === 'terminal').map(o => ruaDaObra(e, o.k)).filter(k => k >= 0), tr = Transito.calcular(e, acesso, usa, t, vivo, { terminais, freq: ligado(e, 'viagens') }), noTerminal = new Set(); for (const k of terminais) for (const q of Transito.aPe(e, k, 10).keys()) noTerminal.add(q);
  const economia = ligado(e, 'banho'), tec = new Set(e.tec), arLimpo = (ligado(e, 'ar') ? 0.6 : 1) * (tec.has('filtro') ? 0.75 : 1), semFumaca = tec.has('limpa'), festa = ligado(e, 'festa');
  const escola = alcance(ESCOLA, alcanceDe(e, ESCOLA)), saude = alcance(SAUDE, alcanceDe(e, SAUDE)), bombeiro = alcance(BOMBEIRO, alcanceDe(e, BOMBEIRO)), policia = alcance(POLICIA, alcanceDe(e, POLICIA)), biblioteca = alcance(LIVROS, alcanceDe(e, LIVROS)), quadra = alcance(ESPORTE, alcanceDe(e, ESPORTE)), extra = { policia, biblioteca, quadra }, carece = {};
  for (const [c, mapa] of Object.entries({ escola, saude, bombeiro, policia, biblioteca, quadra })) if (ativa(GRANDES[c])) alcance(0, LONGE_GRANDE, centros(GRANDES[c])).forEach((v, k) => { if (v) mapa[k] = 1; });
  const naOrlaNova = [centro('parque'), centro('marina')].filter(q => q >= 0), noParque = k => naOrlaNova.some(q => Math.max(Math.abs(k % n - q % n), Math.abs((k / n | 0) - (q / n | 0))) <= 13), modelo = k => +e.reforma[T.regiao[k]] === 3 ? 1.25 : 1, hoteis = temObra(e, 'mirante') ? 2 : 1;
  const perfil = BAIRROS.map(() => ({ total: 0, res: 0, com: 0, ind: 0, valor: 0, hotel: 0, teatro: 0, praca: 0 })), jeito = k => (JEITOS[+e.jeito[T.regiao[k]]] || { id: '' }).id;
  const queixa = {}, sofre = (id, k, p, queixa_ = queixa) => { const q = queixa_[id] || (queixa_[id] = { n: 0, l: [], g: new Map() }), b = (k / n / 10 | 0) * n + (k % n / 10 | 0); q.n += p; q.l.push(k); q.g.set(b, (q.g.get(b) || 0) + p); };
  const ganhoAgua = BAIRROS.reduce((v, b, r) => b.agua && temBairro(e, r) ? v * b.agua : v, 1);
  const eLuz = rede(USINA, luz, k => solar.has(k) ? capSolar(e) : eolica.has(k) ? CAP_EOLICA : capUsina(e)), falta = vale(e, 'seca') ? 0.6 : vale(e, 'secaLeve') ? 0.9 : 1, eAgua = rede(REPRESA, agua, k => aguaPorMata(e) * matasPerto(e, k) * ganhoAgua * falta);
  const limpa = [...solar, ...eolica].reduce((s, k) => s + (acesso[k] >= 0 ? solar.has(k) ? capSolar(e) : CAP_EOLICA : 0), 0), sobrou = Math.max(0, eLuz.cap - eLuz.uso);   // a energia limpa é vendida primeiro
  igualaObras(e, luz); igualaObras(e, agua);
  let leitos = 0, tombados = 0, atracao = 10, popElegante = 0, popAlto = 0, comEscola = 0, muros = 0, pop = 0, empC = 0, empI = 0, baseC = 0, baseI = 0, ruas = 0, avenidas = 0, semLuz = 0, semAgua = 0, nServ = Array(11).fill(0);
  for (const k of vivo) {
    if (e.nivel[k]) { if (e.zona[k] === R) { pop += usa(k); if (escola[k]) comEscola += usa(k); if (jeito(k) === 'elegante') popElegante += usa(k); if (e.nivel[k] >= 3) popAlto += usa(k); } else if (e.zona[k] === C) { empC += usa(k); baseC += (policia[k] ? 1.1 : 1) * modelo(k) * usa(k) * tipoDe(e, k).rende * (BAIRROS[T.regiao[k]].com || 1) * ({ boemio: 1.2, comercial: 1.15 }[jeito(k)] || 1) * (e.tipo[k] === 2 ? hoteis * (jeito(k) === 'turistico' ? 1.3 : 1) : 1); } else { empI += usa(k); baseI += modelo(k) * usa(k) * tipoDe(e, k).rende * (BAIRROS[T.regiao[k]].ind || 1) * (jeito(k) === 'operario' ? 1.2 : 1); } }
    if (e.rua[k]) { ruas++; if (e.rua[k] === 2) avenidas++; } muros += e.muro[k]; nServ[e.serv[k]]++; if (e.serv[k] === PRACA) { perfil[T.regiao[k]].praca++; if (T.tipo[k] === '2') atracao += 2; }
    if (e.tombo[k]) { tombados++; atracao += 1.5 * e.nivel[k]; } if (e.nivel[k] && e.zona[k] === C) { if (e.tipo[k] === 2) leitos += LEITOS[e.nivel[k]]; else if (e.tipo[k] === 3) atracao += 2 * e.nivel[k]; }
    if (!e.zona[k]) continue;
    if (e.nivel[k]) { semLuz += !luz[k]; semAgua += !agua[k]; }
    let v = 0.35 + VALOR_REFORMA[+e.reforma[T.regiao[k]]] + (BAIRROS[T.regiao[k]].valor || 0) + (T.distAgua[k] <= 4 ? 0.3 - 0.04 * T.distAgua[k] : 0), pr = 0, verde = 0, fab = 0, com = 0, bom = 0, velho = 0;
    perto(n, k % n, k / n | 0, 3, (q, d) => {
      if (e.serv[q] === PRACA) pr = tec.has('jardim') ? 0.28 : 0.2; if (e.serv[q] === USINA && !semFumaca) fab++;
      velho += e.tombo[q]; verde += e.mata[q]; if (e.zona[q] === I && e.nivel[q]) fab += tipoDe(e, q).suja; if (e.zona[q] === C && e.nivel[q]) { com++; bom += tipoDe(e, q).valoriza; }
    });
    v += Math.min(0.12, velho * 0.03) + pr + Math.min(0.15, verde * 0.01) * (tec.has('parques') ? 1.5 : 1) + Math.min(0.15, com * 0.03) * (e.zona[k] === R && tec.has('misto') ? 1.6 : 1) + (e.zona[k] !== I && acesso[k] >= 0 && e.rua[acesso[k]] === 2 && tec.has('bulevar') ? 0.06 : 0) + Math.min(0.2, bom) - Math.min(0.4, fab * arLimpo * 0.08);
    if (e.zona[k] === R && festa && com) v -= 0.05; if (noParque(k)) v += 0.2; if (e.zona[k] === R && tec.has('verde')) v += 0.08; if (e.zona[k] === R) v += (quadra[k] ? 0.06 : 0) + (biblioteca[k] ? 0.03 : 0);
    if (acesso[k] >= 0) v += (tr.perto[acesso[k]] ? LINHAS[tr.perto[acesso[k]]].valor : 0) - Math.max(0, Math.min(0.15, (tr.lot[acesso[k]] - Transito.CHEIA) * 0.2));
    if (noTerminal.has(acesso[k])) v += 0.08; valor[k] = Math.max(0, Math.min(1, v));
    if (e.nivel[k]) { const q = perfil[T.regiao[k]]; q.total++; q[['', 'res', 'com', 'ind'][e.zona[k]]]++; if (e.zona[k] === R) q.valor += valor[k]; else if (e.zona[k] === C) { if (e.tipo[k] === 2) q.hotel++; if (e.tipo[k] === 3) q.teatro++; } }
    if (e.zona[k] === R && e.nivel[k]) {
      const p = usa(k); if (!luz[k]) sofre('luz', k, p); if (!agua[k]) sofre('agua', k, p); if (!escola[k]) sofre('escola', k, p); if (!saude[k]) sofre('saude', k, p); if (!bombeiro[k]) sofre('bombeiro', k, p); for (const c of EXTRAS) if (!extra[c][k]) sofre(c, k, p, carece);
      if (fab * arLimpo >= 1.5) sofre('ar', k, p); if (valor[k] < 0.45) sofre('verde', k, p); if (encostaRisco(e, k) >= PERIGO || e.trinca[k]) sofre('encosta', k, p * 3);
      if (acesso[k] >= 0) { if (tr.semRota[acesso[k]]) sofre('rota', k, p); else if (tr.preso[acesso[k]] > 0.05) sofre('transito', k, p * Math.min(1, tr.preso[acesso[k]])); }
    }
  }
  for (const q of perfil) if (q.total) { q.valor = q.res ? q.valor / q.res : 0; q.res /= q.total; q.com /= q.total; q.ind /= q.total; }
  const acima = Math.max(0, e.imposto - 9), taxa = (9 - e.imposto) * 0.08 - acima * acima * 0.02,   // imposto muito alto espanta de verdade
    lim = v => Math.max(-1, Math.min(1, v));
  const trab = pop * 0.5, emp = empC + empI, longeDe = Object.fromEntries(EXTRAS.map(c => [c, { parte: pop ? (carece[c] ? carece[c].n : 0) / pop : 0, k: carece[c] ? miolo(e, carece[c]) : -1 }])), povo = opiniao(e, pop, trab, emp, queixa, longeDe), animo = povo.nota === null ? 0 : (povo.nota - 60) * 0.004;
  const dem = {
    r: lim((emp + EMPREGO_CENTRO - trab) / (trab * 0.12 + 40) + taxa + animo),
    c: lim((pop * (ativa('convencoes') ? 0.25 : 0.22) + 12 - empC) / (pop * 0.04 + 12) + taxa),
    i: lim((pop * 0.28 + 30 - empI) / (pop * 0.05 + 20) + taxa - (ligado(e, 'ar') ? 0.15 : 0))
  };
  for (const o of e.obras) if (ativa(o.id)) atracao += ATRACAO[o.id] || 0; for (const j of e.jeito) if ((JEITOS[+j] || {}).id === 'turistico') atracao += 15; if (temTravessia(e)) atracao += 40; if (tec.has('imagem')) atracao *= 1.25;
  const quer = Math.round(atracao * POR_ATRACAO * ESTACAO[e.mes % 12] * (vale(e, 'festa') ? 1.5 : 1) * (ativa('aeroporto') ? 1.5 : 1) * (tr.nPontos.some(Boolean) ? 1.15 : 1)), turismo = { atracao: Math.round(atracao), quer, leitos, turistas: Math.min(quer, leitos), tombados };
  let tunelC = 0, ponteC = 0, barcas = 0; for (const u of e.tuneis) if (u.p === 2) barcas++; else if (u.p === 1) ponteC += u.c * ganhaUnida(unidas(e, u).length); else if (!u.p) tunelC += u.c;   // a Rio-Niterói (p = 3) tem preço fechado
  const uso = r => r.cap ? Math.min(1, r.uso / r.cap) : 0;
  const nv = NIVEIS[e.dif || 0], g = nv.gasto;
  const linhasMes = (tec.has('trem') ? 0.75 : 1) * tr.nPontos.reduce((s, q, i) => s + (i ? q * LINHAS[i].manut : 0), 0);
  const contas = {
    impostos: ((pop + popElegante * 0.3 + (tec.has('solo') ? popAlto * 0.2 : 0)) * 0.11 + baseC * (festa ? 0.23 : 0.2) * (vale(e, 'festa') ? 1.5 : 1) * (1 + (ativa('estadio') ? 0.1 : 0) + (ativa('convencoes') ? 0.2 : 0) + (ativa('olimpico') ? 0.15 : 0)) * (tec.has('vitrine') ? 1.1 : 1) * (tec.has('digital') ? 1.15 : 1) + baseI * 0.15 * (vale(e, 'empresa') ? 1.25 : 1) * (1 + (ativa('universidade') ? 0.2 : 0) + (ativa('aeroporto') ? 0.1 : 0) + (ativa('tecnologico') ? 0.15 : 0)) * (tec.has('montagem') ? 1.1 : 1) * (tec.has('digital') ? 1.15 : 1)) * e.imposto / 9,
    verba: pop && e.mes < Metas.FIM_VERBA ? Math.max(0, VERBA * nv.verba * (1 - pop / VERBA_ATE)) : 0,
    turismo: turismo.turistas * GASTO_TURISTA * (tec.has('viagem') ? 1.25 : 1), patrimonio: g * tombados * TOMBO.manut,
    passagens: tr.passageiros * Transito.TARIFA * (tec.has('bilhete') ? 1.3 : 1),
    transporte: g * (tec.has('trem') ? 0.75 : 1) * (barcas * MANUT.barca + tr.nPontos.reduce((s, q, i) => s + (i ? q * LINHAS[i].manut : 0), 0)),
    ruas: g * (ruas * MANUT.rua + avenidas * (MANUT.avenida - MANUT.rua) + tunelC * MANUT.tunel + ponteC * MANUT.ponte + TRAVESSIA.manut * travessias(e).length),
    usinas: g * (tec.has('medidor') ? 0.7 : 1) * nServ[USINA] * (MANUT.usina + MANUT.usinaUso * uso(eLuz)),
    represas: g * nServ[REPRESA] * (MANUT.represa + MANUT.represaUso * uso(eAgua)),
    sobraLuz: Math.min(limpa, sobrou) * ACORDOS[0].limpa + Math.max(0, sobrou - limpa) * ACORDOS[0].preco, sobraAgua: Math.max(0, eAgua.cap - eAgua.uso) * ACORDOS[1].preco, compraLuz: g * eLuz.comprado * ACORDOS[2].preco, compraAgua: g * eAgua.comprado * ACORDOS[3].preco,   // sobra: o que a venda rende, ligada ou não
    vendas: 0, compras: 0,
    muros: g * muros * MANUT.muro,
    pracas: g * nServ[PRACA] * MANUT.praca,
    postos: g * (tec.has('computador') ? 0.8 : 1) * (nServ[ESCOLA] * MANUT.escola + nServ[SAUDE] * MANUT.saude + nServ[BOMBEIRO] * MANUT.bombeiro + EXTRAS.reduce((s, c) => s + nServ[POSTOS[c]] * MANUT[c], 0)),
    obras: g * e.obras.reduce((s, o) => s + OBRAS.find(q => q.id === o.id).manut, 0),
    reformas: g * perfil.reduce((s, q, r) => s + q.total * MANUT_REFORMA[+e.reforma[r]], 0),
    programas: PROGRAMAS.reduce((s, p, i) => (e.programas >> i) & 1 ? s + g * (tec.has('computador') ? 0.8 : 1) * (p.fixo + p.porMorador * pop + (p.porLinha || 0) * linhasMes) : s, 0),
    moradores: g * pop * (MANUT.morador + MANUT.moradorGrande * Math.min(1, pop / 8000)),
    parcela: e.divida ? e.parcela : 0
  };
  contas.vendeLuz = acordo(e, 'vendeLuz') ? contas.sobraLuz : 0; contas.vendeAgua = acordo(e, 'vendeAgua') ? contas.sobraAgua : 0; contas.vendas = contas.vendeLuz + contas.vendeAgua; contas.compras = contas.compraLuz + contas.compraAgua;
  const receita = contas.impostos + contas.verba + contas.passagens + contas.turismo + contas.vendas;
  const despesa = contas.patrimonio + contas.transporte + contas.ruas + contas.usinas + contas.represas + contas.pracas + contas.postos + contas.obras + contas.reformas + contas.programas + contas.muros + contas.moradores + contas.parcela + contas.compras;
  const unis = e.obras.filter(o => o.id === 'universidade' && acesso[o.k] >= 0).length;
  e.info = { comEscola, unis, longeDe, saberMes: Tec.ganho(e, comEscola + 0.5 * pop * (1 - longeDe.biblioteca.parte), unis, pop + empC + empI > 0) + (ativa('tecnologico') ? 15 : 0), vivo, turismo, perfil, ativa, transito: tr, linhasMes, avenidas, escola, saude, bombeiro, policia, biblioteca, quadra, povo, nServ, contas, luz, agua, acesso, valor, pop, empC, empI, dem, receita, despesa, eLuz, eAgua, ruas, semLuz, semAgua };
  return e.info;
}

// Toda a área coberta, com ou sem casa: ruas a até longe de algum dos começos e o terreno cuja rua mais perto é uma delas.
function cobre(e, comecos, longe) {
  const n = e.n, liga = new Map(), dist = new Map(), r = new Set(), some = (a, b) => liga.set(a, [...(liga.get(a) || []), b]); for (const u of e.tuneis) if (u.p !== 2) { some(u.a, u.b); some(u.b, u.a); }
  for (const a of comecos) if (a >= 0) dist.set(a, 0); for (const [q, d] of dist) if (d < longe) for (const v of viz4(n, q).concat(liga.get(q) || [])) if (e.rua[v] && !dist.has(v)) dist.set(v, d + 1);
  const ruaPerto = k => { let m = 9, a = -1; const x = k % n, y = k / n | 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const d = Math.abs(i) + Math.abs(j), X = x + i, Y = y + j; if (d && d <= 2 && d < m && X >= 0 && Y >= 0 && X < n && Y < n && e.rua[Y * n + X]) { m = d; a = Y * n + X; } } return a; }, visto = new Set();
  for (const q of dist.keys()) { r.add(q); const x = q % n, y = q / n | 0; for (let j = -2; j <= 2; j++) for (let i = Math.abs(j) - 2; i <= 2 - Math.abs(j); i++) { const X = x + i, Y = y + j, k = Y * n + X; if (X < 0 || Y < 0 || X >= n || Y >= n || visto.has(k)) continue; visto.add(k); if (e.rua[k] || e.ter.agua[k] || !aberto(e, k)) continue; if (dist.has(e.zona[k] || e.serv[k] ? e.info.acesso[k] : ruaPerto(k))) r.add(k); } }
  return r;
}
const ruaDoPosto = (e, k) => { const n = e.n; let a = -1, m = 9; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const d = Math.abs(i) + Math.abs(j), x = k % n + i, y = (k / n | 0) + j; if (d && d <= 2 && d < m && x >= 0 && y >= 0 && x < n && y < n && e.rua[y * n + x]) { m = d; a = y * n + x; } } return a; };
const areaToda = (e, s, k) => cobre(e, [ruaDoPosto(e, k)], alcanceDe(e, POSTOS[s])), areaDaObra = (e, id, k) => cobre(e, [ruaDaObra(e, k, id)], LONGE_GRANDE);
// O serviço s na cidade inteira: todos os postos e as versões grandes.
function cobertura(e, s) {
  const c = []; for (const k of e.info.vivo) if (e.serv[k] === POSTOS[s]) c.push(e.info.acesso[k]); const r = cobre(e, c, alcanceDe(e, POSTOS[s])), g = e.obras.filter(o => o.id === GRANDES[s]).map(o => ruaDaObra(e, o.k, o.id));
  if (g.length) for (const k of cobre(e, g, LONGE_GRANDE)) r.add(k); return r;
}
// Quadras que um posto em k atende, pronto ou ainda só planejado. Mesma conta do alcance: ruas a partir da mais perto dele.
function area(e, tipo, k) {
  const n = e.n, longe = alcanceDe(e, tipo), r = new Set(); let a = -1, m = 9;
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const d = Math.abs(i) + Math.abs(j), x = k % n + i, y = (k / n | 0) + j; if (d && d <= 2 && d < m && x >= 0 && y >= 0 && x < n && y < n && e.rua[y * n + x]) { m = d; a = y * n + x; } }
  if (a < 0) return r; const dist = new Map([[a, 0]]);
  for (const [q, d] of dist) if (d < longe) for (const v of viz4(n, q).concat(e.tuneis.flatMap(u => u.p === 2 ? [] : u.a === q ? u.b : u.b === q ? u.a : []))) if (e.rua[v] && !dist.has(v)) dist.set(v, d + 1);
  for (let q = 0; q < n * n; q++) if (e.zona[q] && dist.has(e.info.acesso[q])) r.add(q); return r;
}
// Nota do povo (0 a 100) e queixas da mais pesada para a mais leve. parte = fração dos moradores que sofre.
const QUEIXAS = { agua: [22, 'Falta água em casa'], luz: [22, 'Falta energia em casa'], emprego: [20, 'Falta emprego'], imposto: [20, 'Imposto alto'], escola: [14, 'Sem escola por perto'], saude: [14, 'Sem posto de saúde por perto'],
  rota: [16, 'Sem rua até o trabalho'], transito: [18, 'Trânsito parado'],
  ar: [14, 'Fumaça e barulho de fábrica'], encosta: [12, 'Medo de deslizamento'], bombeiro: [10, 'Sem bombeiros por perto'], verde: [10, 'Bairro sem praça nem verde'] };
let DIST = new Int16Array(0);
const AGRADA = { policia: 4, biblioteca: 3, quadra: 4 };   // pontos de opinião quando o serviço chega a todos; quem não tem não reclama
function opiniao(e, pop, trab, emp, sofrem, longeDe) {
  if (!pop) return { nota: null, queixas: [] };
  const exige = Math.max(0, Math.min(1, (pop - 600) / 1400)), l = [];
  const poe = (id, parte, k = -1) => { const grau = Math.max(0, Math.min(1, parte)) * (POSTOS[id] || id === 'rota' || id === 'transito' ? exige : 1); if (grau > 0.02) l.push({ id, texto: QUEIXAS[id][1], parte: Math.min(1, parte), peso: QUEIXAS[id][0] * grau, k }); };
  for (const id in sofrem) poe(id, sofrem[id].n / pop, miolo(e, sofrem[id]));
  poe('emprego', trab ? (1 - (emp + EMPREGO_CENTRO) / trab) * 2 : 0); poe('imposto', (e.imposto - 9) / 6);
  l.sort((a, b) => b.peso - a.peso);
  const nota = 100 - l.reduce((s, q) => s + q.peso, 0) + EXTRAS.reduce((s, c) => s + AGRADA[c] * (1 - longeDe[c].parte), 0) + Math.max(0, 9 - e.imposto) + (ligado(e, 'festa') ? 3 : 0) + (vale(e, 'festa') ? 5 : 0) + (temObra(e, 'mirante') ? 2 : 0) + (temObra(e, 'parque') ? 3 : 0) + (temObra(e, 'estadio') ? 3 : 0) + (temObra(e, 'hospital') ? 3 : 0) + (temObra(e, 'museu') ? 2 : 0) + (temObra(e, 'olimpico') ? 4 : 0) - (ligado(e, 'banho') ? 4 : 0) + (Tec.tem(e, 'esperta') ? 5 : 0) + (Tec.tem(e, 'pessoas') ? 4 : 0);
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
  if (+e.reforma[e.ter.regiao[k]] >= 2 && sorteio(e) < 0.5) return -1;   // fiação enterrada: metade dos incêndios nem começa
  e.nivel[k]--; e.fogos++; if (!e.nivel[k]) e.trinca[k] = 0;
  noticia(e, 'Incêndio: uma quadra longe dos bombeiros pegou fogo. Faça um posto de Bombeiros por perto.', k, 'ruim'); return k;
}

// ---------- tempo ----------
function nivelMax(e, k) {
  const f = e.info, T = e.ter, era = eraAtual(e); if (e.tombo[k]) return { max: e.nivel[k], falta: '' };
  if (f.acesso[k] < 0) return { max: 0, falta: 'rua a até 2 casas' };
  if (T.incl[k] > 14) return { max: 1, falta: 'terreno plano (na encosta só casas baixas)' };
  if (!f.luz[k]) return { max: 1, falta: 'energia' };
  if (!f.agua[k]) return { max: 1, falta: 'água' };
  if (era === 0) return { max: 2, falta: 'a era dos prédios altos (1930)' };
  if (T.incl[k] > 9) return { max: 2, falta: 'terreno mais plano' };
  if (e.zona[k] !== I && f.valor[k] < 0.5) return { max: 2, falta: 'terreno mais valorizado (praça, praia, verde; longe de fábrica)' };
  if (e.zona[k] === R && !f.escola[k] && e.nivel[k] < 3) return { max: 2, falta: 'uma Escola por perto' };   // quem já chegou ao porte 3 não encolhe
  if (e.zona[k] === R && f.pop >= 600 && f.transito.semRota[f.acesso[k]] && e.nivel[k] < 3) return { max: 2, falta: 'uma rua até onde tem emprego' };
  if (e.zona[k] === I || T.incl[k] > 6 || era < 2) return { max: 3, falta: '' };
  if (!Tec.tem(e, 'geotecnia')) return { max: 3, falta: 'a tecnologia Estudo do solo, para virar torre' };
  return f.valor[k] < (e.nivel[k] === 4 ? 0.5 : 0.65) ? { max: 3, falta: 'valor de terreno 65, para virar torre' } : { max: 4, falta: '' };
}
function encostaRisco(e, k) {
  if (e.ter.incl[k] <= INCL_RISCO) return 0;
  let m = 0, c = 0; perto(e.n, k % e.n, k / e.n | 0, 2, q => { c++; m += e.mata[q]; });
  return Math.min(1, (e.ter.incl[k] - 8) / 16) * (1 - m / c) * (e.muro[k] ? RISCO : 1) * (ligado(e, 'encosta') ? 0.6 : 1) * (Tec.tem(e, 'geotecnia') ? 0.7 : 1) * (Tec.tem(e, 'natureza') ? 0.75 : 1);   // com contenção nunca passa de RISCO
}
// Quadras construídas que podem rachar ou cair, da pior para a melhor.
function riscos(e) {
  const l = []; for (let k = 0; k < e.n * e.n; k++) if (e.nivel[k] && e.ter.incl[k] > INCL_RISCO) { const r = encostaRisco(e, k); if (r > RISCO) l.push({ k, r, trinca: e.trinca[k] }); }
  return l.sort((a, b) => b.trinca - a.trinca || b.r - a.r);
}
function passar(e) {
  if (e.fim) return;
  if (e.evento) decidir(e, false);                     // ninguém respondeu: passa
  if (e.alvo != null && e.mes % RITMO_IMPOSTO === 0) { e.imposto += Math.sign(e.alvo - e.imposto); if (e.imposto === e.alvo) e.alvo = null; }
  const f = recalcular(e), t = e.n * e.n, eraAntes = eraAtual(e);
  e.saber += f.saberMes; const ritmo = Tec.tem(e, 'concreto') ? 1.2 : 1, alto = Tec.tem(e, 'elevador') ? 1.5 : 1, trabalho = Tec.tem(e, 'zonas') ? 1.25 : 1;
  e.caixa += f.receita - f.despesa; if (e.divida) e.divida--;
  for (const k of f.vivo) {
    const z = e.zona[k]; if (!z) continue;
    const d = z === R ? f.dem.r : z === C ? f.dem.c : f.dem.i, s = sorteio(e), m = nivelMax(e, k).max; if (e.tombo[k]) continue;
    if (e.nivel[k] > m) { if (s < 0.05) e.nivel[k]--; }
    else if (d > 0 && e.nivel[k] < m) {
      const p = [0.16, 0.05, 0.022, 0.012][e.nivel[k]] * d * (0.5 + f.valor[k]) * ritmo * (z === R ? 1 : trabalho) * (e.nivel[k] >= 2 ? alto : 1);
      if (s < p) { if (!e.nivel[k]) e.tipo[k] = escolherTipo(e, k, e.mes); e.nivel[k]++; e.era[k] = eraAntes; e.vari[k] = Math.floor(sorteio(e) * 4); }
    } else if (e.nivel[k] && e.era[k] < eraAntes && d > -0.2) {
      // Renovação: aos poucos o prédio antigo dá lugar a um da época atual; parte do casario sobrevive.
      if (s < 0.0015 * (0.5 + f.valor[k])) { e.era[k] = eraAntes; e.vari[k] = Math.floor(sorteio(e) * 4); }
    } else if (d < -0.35 && e.nivel[k] && s < 0.01 * -d) e.nivel[k]--;
  }
  for (const k of f.vivo) if (e.tombo[k] && !e.nivel[k]) e.tombo[k] = 0;   // o prédio se perdeu: fogo, mar ou encosta
  const m = e.mes % 12;
  for (const k of f.vivo) if (e.trinca[k] && (!e.nivel[k] || encostaRisco(e, k) <= RISCO)) e.trinca[k] = 0;   // protegida: a rachadura é consertada
  if (m === 10) { const l = riscos(e).filter(q => q.trinca || q.r >= PERIGO); if (l.length) noticia(e, `Defesa Civil: as chuvas começam em dezembro e ${l.length} ${l.length > 1 ? 'quadras estão' : 'quadra está'} em perigo na encosta.`, l[0].k, 'ruim'); }
  if ((m <= 2 || m === 11) && sorteio(e) < 0.16) chuva(e);
  if (e.mes === Metas.TEMPORAL) { noticia(e, 'Janeiro de 1966: o maior temporal do século cai sobre a cidade.', -1, 'chuva'); chuva(e); chuva(e); }
  if (f.pop >= 600) {
    if (!e.avisoServ) { e.avisoServ = 1; noticia(e, 'A cidade cresceu: o povo começa a pedir Escola, Saúde e Bombeiros.', -1, 'era'); }
    else { let obras = 0; for (const k of f.vivo) if (e.nivel[k]) obras++; if (sorteio(e) < Math.min(0.12, obras * 0.0002)) incendio(e); }
  }
  e.mes++; if (e.mes % 12 === 0) conferirJeitos(e);
  if (e.efeitos.ressaca === e.mes) bateRessaca(e);
  for (const id in e.efeitos) if (e.efeitos[id] <= e.mes) { const fim = { seca: 'Voltou a chover: a seca acabou.', secaLeve: 'Voltou a chover: a seca acabou.', greve: 'A greve acabou e os transportes voltaram.' }[id]; delete e.efeitos[id]; if (fim) noticia(e, fim, -1, 'chuva'); }
  if (f.pop >= 1000) { if (!e.proxEvento) e.proxEvento = e.mes + 18 + Math.floor(sorteio(e) * 18); else if (e.mes >= e.proxEvento && !e.oferta && !Object.keys(e.efeitos).some(q => q !== 'empresa')) { e.proxEvento = e.mes + 36 + Math.floor(sorteio(e) * 30); sortearEvento(e); } }
  if (e.mes === Metas.FIM_VERBA) noticia(e, 'A capital mudou para Brasília. A verba federal acabou.', -1, 'ruim');
  const era = eraAtual(e);
  if (era !== eraAntes) noticia(e, `${ERAS[era].ano}: começa a fase ${ERAS[era].nome}. Os prédios novos mudam de estilo.${LINHAS.some(q => q && q.ano > 1900 && q.ano === ERAS[era].ano) ? ` Novidade: ${LINHAS.find(q => q && q.ano === ERAS[era].ano).nome}, no menu da esquerda.` : ''}`, -1, 'era');
  if (e.caixa < 0 && !e.avisoDivida) { e.avisoDivida = 1; noticia(e, 'A prefeitura entrou no vermelho. Corte gastos ou suba o imposto.', -1, 'ruim'); }
  if (e.caixa >= 0) e.avisoDivida = 0;
  if (e.caixa < LIMITE_DIVIDA) { e.fim = true; noticia(e, 'A prefeitura faliu.', -1, 'ruim'); }
  if (!e.avisoTec && Tec.prontas(e).length) { e.avisoTec = 1; noticia(e, 'A cidade já tem conhecimento para a primeira tecnologia. Abra Ciência, no alto da tela.', -1, 'era'); }
  recalcular(e); if (!e.fim) Metas.mes(e, noticia);
}
function pesquisar(e, id) { const r = Tec.pesquisar(e, id); if (r.ok) { e.avisoTec = 1; const t = Tec.de(id); noticia(e, `Nova tecnologia: ${t.nome}. ${t.efeito}.`, -1, 'era'); recalcular(e); } return r; }
// Um empréstimo por vez. Também salva a prefeitura que acabou de falir.
function emprestimo(e) {
  if (e.divida) return { ok: false, motivo: `Termine de pagar o atual: faltam ${e.divida} parcelas` };
  const o = ofertaEmprestimo(e); e.caixa += o.valor; e.divida = o.meses; e.parcela = o.parcela;
  if (e.caixa >= LIMITE_DIVIDA) e.fim = false;
  recalcular(e); return { ok: true };
}
// Prédios de épocas passadas ainda sem proteção, os mais antigos e maiores primeiro.
function antigos(e) { const l = [], era = eraAtual(e); for (let k = 0; k < e.n * e.n; k++) if (e.nivel[k] && !e.tombo[k] && e.era[k] < era) l.push(k); return l.sort((a, b) => e.era[a] - e.era[b] || e.nivel[b] - e.nivel[a] || a - b); }
function destombar(e, k) { if (!e.tombo[k]) return false; e.tombo[k] = 0; recalcular(e); return true; }
// O problema mais urgente da cidade, em uma frase. Vazio quando vai tudo bem.
function conselho(e) {
  const f = e.info, t = e.n * e.n, vaga = [0, 0, 0, 0], semRua = [0, 0, 0, 0]; let escuras = 0, secas = 0, zonas = 0, primeira = -1, escura = -1, seca = -1;
  if (e.fim || !f.ruas) return null;
  for (let k = 0; k < t; k++) {
    const z = e.zona[k]; if (!z) continue; zonas++;
    if (f.acesso[k] < 0) { semRua[z]++; if (primeira < 0) primeira = k; continue; }
    if (!e.nivel[k]) vaga[z]++; if (!f.luz[k]) { escuras++; escura = k; } if (!f.agua[k]) { secas++; seca = k; }
  }
  const imposto = impostoPedido(e), saldo = f.receita - f.despesa, d = f.dem, diga = (texto, k) => ({ texto, k: k ?? -1 });
  const folga = f.pop * 0.01 + (e.mes < Metas.FIM_VERBA ? f.contas.verba : 0);       // a verba federal acaba em 1960: não conta como sobra
  if (e.caixa < 600 && saldo < 20 && !e.divida) return diga('O caixa está no fim. Em Prefeitura, peça um empréstimo e use em moradia, comércio e indústria.');
  if (e.caixa < 600 && saldo < 0) return diga(imposto < 9 ? `O imposto de ${imposto}% não paga as contas. Em Prefeitura, suba para 9%.` : e.caixa < CUSTO.demolir ? (imposto < 11 ? 'O caixa acabou e já há um empréstimo. Em Prefeitura, suba o imposto para 11%.' : 'O caixa acabou e já há um empréstimo. Em Prefeitura, desligue os programas até sobrar dinheiro.') : 'O caixa está no fim e a cidade perde dinheiro. Demola ruas sem nada em volta e usinas ou represas sobrando.');
  if (!vaga[R] && !f.pop) return diga(semRua[R] ? 'A moradia marcada está longe da rua. As casas só crescem a até 2 casas de uma rua.' : 'Marque moradia ao lado das ruas para os primeiros moradores chegarem.', semRua[R] ? primeira : -1);
  const perigo = riscos(e), rachadas = perigo.filter(q => q.trinca).length;
  if (rachadas) return diga(`${rachadas} ${rachadas > 1 ? 'quadras rachadas podem' : 'quadra rachada pode'} cair no próximo temporal. Clique para ver; plante Mata em volta ou use Contenção.`, perigo[0].k);
  if (saldo < 0 && imposto < 11 && f.pop) return diga('A cidade gasta mais do que arrecada. Em Prefeitura, suba o imposto para 11%.');
  // energia ou água, a que fizer mais falta; trecho pequeno e isolado não atrapalha os outros avisos
  const rede = minimo => {
    if (Math.max(escuras, secas) <= minimo) return null;
    const luz = escuras >= secas, q = luz ? escuras : secas, tem = luz ? f.eLuz.cap : f.eAgua.cap, obra = luz ? 'usina' : 'represa';
    if (e.caixa < (luz ? CUSTO.usina : CUSTO.represa) + 500) return null;
    if (tem && saldo < folga + MANUT[obra] * NIVEIS[e.dif].gasto) return null;      // não manda fazer obra que a cidade não sustenta
    return diga(`${q} quadras sem ${luz ? 'energia' : 'água'}: os prédios não passam do porte 1. ` + (tem ? `Clique aqui para ver onde: ligue essa rua à ${obra} ou faça outra${luz ? '' : ', levando uma rua até perto da mata'}.` : luz ? 'Faça uma usina ao lado da rua.' : 'Faça uma represa perto da mata, a até 2 casas de uma rua.'), luz ? escura : seca);
  };
  const urgente = rede(Math.max(15, zonas * 0.3)); if (urgente) return urgente;
  // onde gastar o que sobra: grande obra ou reforma de bairro
  const gastar = reserva => {
    if (e.caixa < 50000 + reserva) return null;
    for (const o of OBRAS) if (!temObra(e, o.id) && saldo > folga + 100 + 1.5 * o.manut && e.caixa > o.custo + 15000 + reserva && podeObra(e, o.id).ok && lugaresObra(e, o.id, 1).length) return diga(`Sobra dinheiro para uma grande obra. Em Obras, na esquerda, faça: ${o.nome}.`);
    if (!temTravessia(e) && saldo > folga + 100 + 1.5 * TRAVESSIA.manut && e.caixa > TRAVESSIA.custo + 15000 + reserva && podeTravessia(e).ok && lugaresPonte(e, 'rioniteroi').size) return diga('Sobra dinheiro para ligar os dois lados da baía. Em Obras, na esquerda, faça: Ponte Rio-Niterói.');
    let m = -1, preco = Infinity; for (let r = 0; r < BAIRROS.length; r++) { const p = podeReformar(e, r); if (p.ok && p.custo < preco && e.caixa > p.custo + 15000 + reserva && saldo > folga + 80 + perfilBairro(e, r).total * 0.15 * NIVEIS[e.dif].gasto) { m = r; preco = p.custo; } }
    return m < 0 ? null : diga(`Sobra dinheiro para reformar um bairro. Em Bairros, no alto, reforme: ${BAIRROS[m].nome}.`);
  };
  if (ano(e) % 2) { const q = gastar(50000); if (q) return q; }      // caixa alto: ano sim, ano não, o conselho de gastar passa na frente dos avisos do dia a dia
  if (d.r < 0.15 && f.pop) {
    const abre = (d.c > 0.1 && !vaga[C] ? ['comércio'] : []).concat(d.i > 0.1 && !vaga[I] ? ['indústria'] : []);
    if (abre.length) return diga(`Falta emprego, por isso não chega morador. Marque ${abre.join(' e ')} ao lado das ruas.`);
    if (imposto > 11 || (imposto > 9 && saldo > 150)) return diga(`O imposto de ${imposto}% está espantando gente. Em Prefeitura, baixe para ${saldo > 150 ? 9 : 11}%.`);
  }
  if (f.pop >= 2500 && ano(e) % 4 === 0) for (const id of ['policia', 'quadra', 'biblioteca']) {
    const q = f.longeDe[id]; if (q.parte < 0.5 || e.caixa < CUSTO[id] + 4000 || saldo < folga + 60 + 2 * MANUT[id] * NIVEIS[e.dif].gasto || f.povo.queixas.some(c => POSTOS[c.id] && c.parte >= 0.35)) continue;
    return diga(`${Math.round(q.parte * 100)}% dos moradores vivem longe de ${{ policia: 'uma delegacia. Com ela o comércio por perto paga 10% mais imposto', quadra: 'uma quadra de esportes. Ela valoriza as casas por perto', biblioteca: 'uma biblioteca. Ela traz conhecimento para as tecnologias' }[id]}. Use ${{ policia: 'Polícia', quadra: 'Esporte', biblioteca: 'Biblioteca' }[id]} ao lado da rua.`, q.k);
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
    return diga(`Trânsito parado: ${Math.round(parado.parte * 100)}% dos moradores perdem tempo na rua. Clique para ver a rua mais cheia. Passe Avenida por cima dela ou faça paradas de ${L.nome} perto das casas e dos empregos. Em Trânsito, embaixo do mapa, use Ligar dois bairros.`, f.transito.pior);
  }
  if (Math.max(d.r, d.c, d.i) > 0.1 || (d.r > -0.3 && f.pop > 2000)) {
    const total = e.ter.planas.reduce((s, v, r) => temBairro(e, r) ? s + v : s, 0);   // avisa quando sobra menos de 30% do plano aberto
    let livres = 0; for (let k = 0; k < t; k++) if (!e.zona[k] && !e.rua[k] && !e.serv[k] && !e.mata[k] && !e.ter.agua[k] && e.ter.incl[k] <= INCL_RISCO && e.ter.tipo[k] === '0' && aberto(e, k)) livres++;
    if (livres < total * 0.3 && saldo > folga + 40) for (let r = 1; r < BAIRROS.length; r++) if (e.ter.planas[r] > 100) { const q = podeAbrir(e, r); if (q.ok && e.caixa > q.preco + 4000) return diga('O terreno plano está acabando. Clique em Bairros, no alto da tela, e abra um bairro novo.'); }
  }
  if (d.r > 0.15 && !vaga[R]) return diga('Tem gente querendo morar aqui e nenhum terreno livre. Marque mais moradia ao lado das ruas.');
  if (d.c > 0.3 && !vaga[C]) return diga('Falta comércio. Marque mais quadras de comércio ao lado das ruas.');
  if (d.i > 0.3 && !vaga[I]) return diga('Falta indústria. Marque mais quadras de indústria em terreno plano, ao lado das ruas.');
  const resto = rede(Math.max(4, zonas * 0.1)); if (resto) return resto;
  if (perigo.length && perigo[0].r >= PERIGO) return diga(`Há quadras em perigo na encosta. Clique para ver a pior; em Encosta, embaixo do mapa, dá para proteger todas.`, perigo[0].k);
  if (saldo < 0) return diga('A cidade gasta mais do que arrecada. Veja em Prefeitura o que pesa mais: rua vazia, praça e usina sobrando custam todo mês.');
  const tur = f.turismo;
  if (ano(e) >= TOMBO.ano && tur.leitos >= 240 && tur.quer < tur.leitos * 0.6 && e.caixa > 4000 && saldo > folga + 40) { const a = antigos(e); if (a.length >= 8) return diga(`Metade dos hotéis está vazia: falta atração. Use Tombar em prédios antigos, na esquerda: turista vem ver. Clique para ver um.`, a[0]); }
  const gasto = gastar(0); if (gasto) return gasto;
  if (!e.programas && e.caixa > 40000 && saldo > folga + 150) return diga('Sobra dinheiro. Em Prefeitura, ligue um programa para melhorar a vida do povo.');
  return null;
}
// Primeiro temporal racha; outro temporal derruba o que continua rachado e sem proteção.
function chuva(e) {
  let caiu = 0, rachou = 0, ondeCaiu = -1, ondeRachou = -1; e.ultimaChuva = e.mes;
  const l = riscos(e), forca = Tec.tem(e, 'esponja') ? 0.5 : 1;
  for (const { k, r, trinca } of l) {
    if (trinca) { if (caiu < 6 && sorteio(e) < (0.25 + r * 0.5) * forca) { e.nivel[k] = 0; e.trinca[k] = 0; e.perdidas++; caiu++; if (ondeCaiu < 0) ondeCaiu = k; } }
    else if (rachou < 8 && sorteio(e) < r * 0.5 * forca) { e.trinca[k] = 1; rachou++; if (ondeRachou < 0) ondeRachou = k; }
  }
  if (rachou) noticia(e, `Temporal: ${rachou} ${rachou > 1 ? 'quadras racharam' : 'quadra rachou'} na encosta. Proteja com mata ou contenção antes da próxima chuva forte.`, ondeRachou, 'ruim');
  if (caiu) noticia(e, `Temporal: a encosta cedeu e levou ${caiu} ${caiu > 1 ? 'quadras que estavam rachadas' : 'quadra que estava rachada'}.`, ondeCaiu, 'ruim');
  if (!rachou && !caiu) noticia(e, 'Temporal de verão. A cidade aguentou bem.', -1, 'chuva');
  return caiu;
}

// ---------- salvar ----------
const CAMPOS = ['rua', 'ponto', 'zona', 'nivel', 'era', 'vari', 'tipo', 'muro', 'trinca', 'serv', 'mata', 'tombo'];
function salvar(e) {
  const s = Object.assign({}, e);
  for (const c of CAMPOS) s[c] = encolher(e[c]);
  return JSON.stringify(s);
}
// Campo do mapa encurtado: '~' e, para cada trecho igual, o valor e quantas vezes ele se repete (base 36, entre vírgulas).
function encolher(v) { const l = []; for (let i = 0; i < v.length;) { let j = i + 1; while (j < v.length && v[j] === v[i]) j++; l.push(v[i].toString(36) + (j - i > 1 ? (j - i).toString(36) : '')); i = j; } return '~' + l.join(','); }
function esticar(t) { let soma = 0; const l = t.slice(1).split(',').map(q => { const v = q[0], x = q.length > 1 ? parseInt(q.slice(1), 36) : 1; soma += x; if (!(x > 0) || soma > 1e6 || !v) throw new Error('Arquivo de cidade danificado'); return v.repeat(x); }); return l.join(''); }
function carregar(texto) {
  const s = JSON.parse(texto);
  if (s.v !== 1 || !globalThis.MAPAS[s.mapa]) throw new Error('Arquivo de cidade não reconhecido');
  const mapa = globalThis.MAPAS[s.mapa], n = mapa.n, MY = s.n === 350 ? 0 : mapa.norte + 96 - s.n, MX = s.n === 350 ? 0 : mapa.oeste + 96 - s.n;   // onde cai o canto de um mapa antigo
  for (const c of CAMPOS) if (typeof s[c] === 'string' && s[c][0] === '~') s[c] = esticar(s[c]);
  // Arquivo pode vir de outra pessoa: as notícias vão para a tela, então só entra texto simples.
  if (Array.isArray(s.noticias)) s.noticias = s.noticias.filter(q => q && Number.isInteger(q.mes) && typeof q.texto === 'string').slice(0, 30).map(q => ({ mes: q.mes, texto: q.texto.replace(/[<>]/g, ''), k: Number.isInteger(q.k) && q.k >= 0 && q.k < s.n * s.n ? q.k : -1, tipo: ['info', 'ruim', 'chuva', 'era', 'meta'].includes(q.tipo) ? q.tipo : 'info' }));
  if ([96, 144, 192, 350].includes(s.n)) {                // cidade de um mapa antigo: entra no lugar dela no mapa maior
    const a = s.n, nova = k => ((k / a | 0) + MY) * n + k % a + MX;
    for (const c of CAMPOS) {
      if (s[c] === undefined) continue; if (typeof s[c] !== 'string' || s[c].length !== a * a) throw new Error('Arquivo de cidade danificado');
      const g = Array.from(globalThis.MAPAS[s.mapa].tipo, q => c === 'mata' && q === '3' ? '1' : '0'); for (let k = 0; k < a * a; k++) g[nova(k)] = s[c][k]; s[c] = g.join('');
    }
    if (Array.isArray(s.tuneis)) for (const u of s.tuneis) { u.a = nova(u.a); u.b = nova(u.b); }
    if (Array.isArray(s.noticias)) for (const q of s.noticias) if (q.k >= 0) q.k = nova(q.k);
    if (Array.isArray(s.obras)) for (const o of s.obras) if (o) o.k = nova(o.k);
    s.n = n;
  }
  s.relevo ??= {}; if (typeof s.relevo !== 'object' || Array.isArray(s.relevo) || Object.entries(s.relevo).some(([q, h]) => !/^\d{1,6}$/.test(q) || +q >= (n + 1) ** 2 || !Number.isInteger(h) || h < 0 || h > 2000)) throw new Error('Arquivo de cidade danificado');   // terreno aplainado
  if (s.abertos === undefined) s.abertos = 1;
  if (!Number.isInteger(s.abertos) || s.abertos < 1 || s.abertos % 2 !== 1 || s.abertos > TODOS) throw new Error('Arquivo de cidade danificado');
  if (s.n !== n) throw new Error('Mapa de tamanho diferente');
  const semTipo = s.tipo === undefined; for (const c of ['tipo', 'muro', 'trinca', 'ponto', 'tombo']) if (s[c] === undefined) s[c] = '0'.repeat(n * n);   // cidade salva antes dessas novidades
  for (const c of ['perdidas', 'programas', 'avisoServ', 'fogos', 'salvos']) s[c] = Number.isInteger(s[c]) && s[c] >= 0 ? s[c] : 0;
  s.programas &= (1 << PROGRAMAS.length) - 1;
  s.acordos = Number.isInteger(s.acordos) && s.acordos > 0 ? s.acordos & 15 : 0;
  const ruim = () => { throw new Error('Arquivo de cidade danificado'); }, inteiro = v => Number.isInteger(v) && v >= 0;
  if (s.obras === undefined) { s.obras = []; s.efeitos = {}; s.evento = null; s.resolvidos = s.proxEvento = 0; s.jeito = '0'.repeat(BAIRROS.length); }   // cidade salva antes das grandes obras
  const semTec = s.tec === undefined; if (semTec) { s.tec = []; s.saber = 0; s.avisoTec = 0; } if (!Tec.valido(s)) ruim(); s.avisoTec = s.avisoTec ? 1 : 0;   // cidade salva antes da árvore de tecnologia
  if (s.reforma === undefined) s.reforma = ''; if (typeof s.reforma !== 'string' || s.reforma.length > BAIRROS.length || !/^[0-3]*$/.test(s.reforma)) ruim(); s.reforma = s.reforma.padEnd(BAIRROS.length, '0');
  if (typeof s.jeito === 'string') s.jeito = s.jeito.padEnd(BAIRROS.length, '0');   // bairros que entraram depois
  if (!Array.isArray(s.obras) || !s.efeitos || typeof s.efeitos !== 'object' || !inteiro(s.resolvidos) || !inteiro(s.proxEvento) || typeof s.jeito !== 'string' || s.jeito.length !== BAIRROS.length || !/^[0-5]*$/.test(s.jeito)) ruim();
  if (s.evento !== null && (!s.evento || !Object.hasOwn(ACONTECE, s.evento.id) || !inteiro(s.evento.custo))) ruim();
  for (const id in s.efeitos) if (!['ressaca', 'seca', 'secaLeve', 'festa', 'greve', 'empresa'].includes(id) || !inteiro(s.efeitos[id])) ruim();
  for (const c of CAMPOS) {
    if (typeof s[c] !== 'string' || s[c].length !== n * n || !(c === 'serv' ? /^[0-9a]*$/ : c === 'tipo' ? /^[0-5]*$/ : c === 'nivel' || c === 'ponto' ? /^[0-4]*$/ : /^[0-3]*$/).test(s[c])) throw new Error('Arquivo de cidade danificado');
    s[c] = Uint8Array.from(s[c], q => q === 'a' ? 10 : +q);
  }
  const casasObra = new Set(); for (const o of s.obras) { if (!o || !OBRAS.some(q => q.id === o.id) || !inteiro(o.k) || !OBRAS.find(q => q.id === o.id).varias && s.obras.filter(q => q.id === o.id).length > 1) ruim(); const c = quadra(n, o.k); if (!c.length) ruim(); for (const q of c) { if (s.serv[q] !== OBRA || casasObra.has(q)) ruim(); casasObra.add(q); } }
  if (s.serv.reduce((t, q) => t + (q === OBRA), 0) !== casasObra.size) ruim();
  for (const c of ['mes', 'caixa', 'imposto', 'rng']) if (!Number.isFinite(s[c])) throw new Error('Arquivo de cidade danificado');
  s.alvo ??= null;                                     // cidades salvas antes do imposto aos poucos
  if (!inteiro(s.mes) || !inteiro(s.imposto) || s.imposto > 20 || (s.alvo !== null && (!inteiro(s.alvo) || s.alvo > 20))) ruim();
  if (!Array.isArray(s.tuneis) || !Array.isArray(s.noticias)) throw new Error('Arquivo de cidade danificado');
  for (const u of s.tuneis) if (!u || ![u.a, u.b].every(k => Number.isInteger(k) && k >= 0 && k < n * n) || !casasTunel({ n }, u.a, u.b) || ![undefined, 1, 2, 3].includes(u.p) || u.g !== undefined && (u.p !== 1 || !inteiro(u.g))) throw new Error('Arquivo de cidade danificado');
  for (const u of s.tuneis) u.c = casasTunel({ n }, u.a, u.b).length;
  s.divida = Number.isInteger(s.divida) && s.divida > 0 ? Math.min(s.divida, EMPRESTIMO.meses) : 0;   // cidades salvas antes do empréstimo
  if (!Number.isFinite(s.parcela) || s.parcela < 0) s.parcela = s.divida ? 50 : 0;   // empréstimo antigo mantém a parcela combinada
  if (s.nivel.some((q, k) => q === 4 && s.zona[k] === I)) ruim();
  if (semTipo) { Object.defineProperty(s, 'ter', { value: terrenoDe(s), enumerable: false, configurable: true }); for (let k = 0; k < n * n; k++) if (s.nivel[k]) s.tipo[k] = escolherTipo(s, k, 0); }
  s.dif = NIVEIS[s.dif] ? s.dif : 0;
  preparar(s); recalcular(s); if (semTec) Tec.herdar(s);
  if (s.metas !== undefined && !Metas.valido(s)) throw new Error('Arquivo de cidade danificado');
  if (s.metas === undefined || s.versaoMetas !== Metas.VERSAO) Metas.adotar(s);   // metas novas que a cidade já cumpre entram marcadas
  return s;
}
const contaPontos = (e, tipo) => e.ponto.reduce((s, q) => s + (q === tipo), 0);
globalThis.Sim = { viaInteira, alargar, encolher, esticar, CAMPOS, TOMBO, LEITOS, antigos, destombar, OBRAS, OBRA, JEITOS, MIN_JEITO, ACONTECE, CAP_SOLAR, quadra, obra, podeObra, REFORMAS, podeReformar, reformar, obraEm, temObra, demolirObra, oQueMove, mover, MUDANCA, lugaresObra, perfilBairro, conferirJeitos, decidir, sortearEvento, vale, contaPontos, UNIR, ganhaUnida, unidas, paralelas, pontePor, unir, univeis, GRANDES, areaToda, areaDaObra, cobertura, refazTerreno, aplainar, TERRA, casasDoCanto, PONTE_MAX, TUNEL_MAX, Tec, PROGRAMAS, POP, EMP, CUSTO, ano, recalcular, paradasPerto, ruaDaObra, PONTOS, LINHAS, nova, agir, tunel, casasTunel, lugaresTunel, EXTRAS, AGRADA, temBairro, LESTE, TRAVESSIA, temTravessia, travessias, precoTravessia, podeTravessia, rioniteroi, ACORDOS, temFronteira, acordo, fazerAcordo, ponte, barca, BARCA_MAX, CAP_EOLICA, casasPontes, lugaresPonte, MANUT, pesquisar, alcanceDe, capUsina, capSolar, aguaPorMata, passar, salvar, carregar, emprestimo, ofertaEmprestimo, pedirImposto, impostoPedido, conselho, programa, custoPrograma, incendio, area, POSTOS, ALCANCE, BAIRROS, TODOS, aberto, quantosAbertos, precoBairro, podeAbrir, abrirBairro, NIVEIS, TIPOS, tipoDe, escolherTipo, EMPRESTIMO, nivelMax, encostaRisco, riscos, RISCO, PERIGO, chuva, matasPerto, eraAtual, terreno, viz4, ERAS, R, C, I, USINA, REPRESA, PRACA, AGUA_POR_MATA, CAP_USINA };
if (typeof module !== 'undefined') module.exports = globalThis.Sim;
})();
