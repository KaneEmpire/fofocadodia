// Metas (sem prazo) e desafios (com prazo). Sem tela; chamado pela simulação a cada mês.
(function () {
'use strict';
const mesDe = (ano, mes = 1) => (ano - 1900) * 12 + mes - 1;
const TITULOS = [[0, 'Povoado'], [300, 'Vila'], [1000, 'Bairro'], [2500, 'Cidade'], [5000, 'Cidade grande'], [8000, 'Metrópole']];
const titulo = pop => TITULOS.reduce((r, t) => pop >= t[0] ? t[1] : r, '');
// Números da cidade usados por metas e desafios.
function contar(e) {
  const f = e.info, T = e.ter, n = e.n, q = { pop: f.pop, emp: f.empC + f.empI, empI: f.empI, saldo: Math.round(f.receita - f.despesa), impostos: Math.round(f.contas.impostos), caixa: Math.round(e.caixa), popBarata: e.imposto <= 7 ? f.pop : 0,
    tecs: e.tec.length, tombados: f.turismo.tombados, turistas: f.turismo.turistas, obrasG: new Set(e.obras.map(o => o.id)).size, solares: e.obras.filter(o => o.id === 'solar').length, unis: e.obras.filter(o => o.id === 'universidade').length, resolvidos: e.resolvidos, jeitos: [...e.jeito].filter(j => j > 0).length, jeitosDif: new Set([...e.jeito].filter(j => j > 0)).size, tuneis: e.tuneis.filter(u => !u.p).length, pontes: e.tuneis.filter(u => u.p === 1).length, torres: 0, policia: f.pop >= 1000 ? Math.floor(100 * (1 - f.longeDe.policia.parte)) : 0, livros: f.pop >= 1000 ? Math.floor(100 * (1 - f.longeDe.biblioteca.parte)) : 0, esporte: f.pop >= 1000 ? Math.floor(100 * (1 - f.longeDe.quadra.parte)) : 0, riont: e.tuneis.some(u => u.p === 3) ? 1 : 0, leste: [31, 32, 33, 34, 35].filter(r => globalThis.Sim.temBairro(e, r)).length, vendas: Math.round(f.contas.vendas), reformas: [...e.reforma].reduce((s, q) => s + +q, 0), modelos: [...e.reforma].filter(q => q === '3').length, barcas: e.tuneis.filter(u => u.p === 2).length, eolicas: e.obras.filter(o => o.id === 'eolica').length, ilha: e.tuneis.some(u => u.p === 1 && (T.regiao[u.a] === 24) !== (T.regiao[u.b] === 24)) ? 1 : 0, passa: Math.floor(f.transito.passageiros), brts: f.transito.nPontos[4] > 1 ? f.transito.nPontos[4] : 0, terminais: e.obras.filter(o => o.id === 'terminal').length, integra: Math.max(0, ...[...f.transito.terminais.values()].map(q => q.paradas.filter(Boolean).length + (q.barcas ? 1 : 0))), avenidas: f.avenidas, metros: f.transito.nPontos[3] > 1 ? f.transito.nPontos[3] : 0, fluiu: f.pop >= 10000 ? Math.floor(100 * (1 - ((f.povo.queixas.find(c => c.id === 'transito') || { parte: 0 }).parte))) : 0, bairros: globalThis.Sim.quantosAbertos(e), povo: f.pop >= 1000 ? f.povo.nota : 0, povoG: f.pop >= 5000 ? f.povo.nota : 0, escolas: f.nServ[4], atende: f.pop >= 2000 ? Math.floor(100 * (1 - Math.max(0, ...f.povo.queixas.filter(c => ['escola', 'saude', 'bombeiro'].includes(c.id)).map(c => c.parte)))) : 0, programas: [0, 1, 2, 3, 4, 5].filter(i => (e.programas >> i) & 1).length, desafios: e.vencidos ? e.vencidos.length : 0, anos: f.pop ? Math.floor(e.mes / 12) : 0, luz: 0, agua: 0, pracas: 0, quiosques: 0, represas: 0, mata: 0, mataNova: 0, mar: 0, altos: 0, valor: 0, casas: 0, morro: 0, firme: 0, tipos: 0, eras: [0, 0, 0, 0] };
  const tem = {}; let obras = 0;
  for (let k = 0; k < n * n; k++) if (e.mata[k]) { q.mata++; if (T.tipo[k] !== '3') q.mataNova++; }
  for (const k of f.vivo) {
    if (e.serv[k] === 3) { q.pracas++; if (T.tipo[k] === '2') q.quiosques++; } else if (e.serv[k] === 2) q.represas++;
    if (!e.nivel[k]) continue;
    obras++; q.luz += f.luz[k]; q.agua += f.agua[k]; q.eras[e.era[k]]++;
    if (e.tipo[k]) { const t = e.zona[k] * 10 + e.tipo[k]; tem[t] = (tem[t] || 0) + 1; }
    if (T.distOrla[k] <= 2) q.mar++; if (e.nivel[k] >= 3) q.altos++; if (e.nivel[k] === 4) q.torres++;
    if (e.zona[k] === 1) { q.casas++; if (f.valor[k] >= 0.6) q.valor++; if (T.incl[k] > 14) q.morro++; }
    if (T.incl[k] > 12 && globalThis.Sim.encostaRisco(e, k) <= 0.15) q.firme++;
  }
  for (const t in ONDE) q['t' + t] = tem[t] || 0;
  q.tipos = Object.keys(tem).length; q.faltam = Object.keys(ONDE).filter(t => !tem[t]).map(t => ONDE[t]);
  q.pLuz = obras >= 100 ? Math.floor(q.luz / obras * 100) : 0; q.pAgua = obras >= 100 ? Math.floor(q.agua / obras * 100) : 0;
  q.antigos = q.anos >= 80 ? q.eras[0] : 0; q.estilos = q.eras.filter(v => v >= 8).length; return q;
}
// Onde nasce cada tipo especial: zona * 10 + tipo
const ONDE = { 21: 'mercado (marque Comércio em qualquer lugar)', 22: 'hotel (marque Comércio a até 2 casas da areia ou da água)', 23: 'teatro (faça uma Praça e marque Comércio a até 3 casas dela)', 31: 'fábrica de alimentos (marque Indústria em qualquer lugar)', 32: 'estaleiro (marque Indústria a até 3 casas da água, no plano)', 33: 'oficina (marque Indústria em qualquer lugar)', 34: 'metalúrgica (marque Indústria longe da água)', 35: 'laboratório (faça Saúde e marque Indústria a até 4 casas dela)' };
// id, nome, o que fazer, número medido, alvo, prêmio. Cada grupo vai do fácil ao difícil.
const GRUPOS = {
  'Crescer': [
    ['vila', 'Primeira vila', 'Chegue a 300 moradores', 'pop', 300, 500],
    ['emprego', 'Carteira assinada', 'Crie 300 empregos', 'emp', 300, 500],
    ['bairro', 'Virou bairro', 'Chegue a 1.000 moradores', 'pop', 1000, 1000],
    ['casas40', 'Porta com porta', 'Tenha 40 quadras de moradia construídas', 'casas', 40, 500],
    ['emp1000', 'Hora do expediente', 'Crie 1.000 empregos', 'emp', 1000, 1000],
    ['cidade', 'Virou cidade', 'Chegue a 2.500 moradores', 'pop', 2500, 1500],
    ['casas120', 'Um teto para todos', 'Tenha 120 quadras de moradia construídas', 'casas', 120, 1000],
    ['grande', 'Cidade grande', 'Chegue a 5.000 moradores', 'pop', 5000, 3000],
    ['emp3000', 'Motor da cidade', 'Crie 3.000 empregos', 'emp', 3000, 2000],
    ['metropole', 'Metrópole', 'Chegue a 8.000 moradores', 'pop', 8000, 5000],
    ['emp5000', 'Pleno emprego', 'Crie 5.000 empregos', 'emp', 5000, 3000],
    ['pop10', 'Rio cheio', 'Chegue a 10.000 moradores', 'pop', 10000, 5000],
    ['pop12', 'Casa cheia', 'Chegue a 12.000 moradores', 'pop', 12000, 6000],
    ['pop20', 'Formigueiro humano', 'Chegue a 20.000 moradores', 'pop', 20000, 8000],
    ['pop30', 'Prefeito de gigante', 'Chegue a 30.000 moradores', 'pop', 30000, 12000],
    ['novo1', 'Novo endereço', 'Abra 1 bairro novo: botão Bairros, no alto', 'bairros', 1, 1500],
    ['novo4', 'Cidade que se espalha', 'Abra 4 bairros novos', 'bairros', 4, 5000],
    ['pop50', 'Meio Rio', 'Chegue a 50.000 moradores', 'pop', 50000, 15000],
    ['novo10', 'Meio Rio', 'Abra 10 bairros', 'bairros', 10, 20000],
    ['novo18', 'Quase o Rio inteiro', 'Abra 18 bairros', 'bairros', 18, 60000],
    ['leste1', 'Do outro lado', 'Abra Niterói: fica depois do Centro, do Porto e do Caju', 'leste', 1, 8000],
    ['leste5', 'Cidade Sorriso', 'Abra os 5 bairros do lado de lá da baía', 'leste', 5, 50000],
    ['riont', 'Ponte Rio-Niterói', 'Faça a Ponte Rio-Niterói: botão Obras, na esquerda', 'riont', 1, 100000],
    ['vende50', 'Boa vizinhança', 'Ganhe 50 por mês vendendo energia e água: em Prefeitura, Acordos', 'vendas', 50, 10000],
    ['novo30', 'Da baía à Barra', 'Abra 30 bairros', 'bairros', 30, 120000],
    ['pop80', 'Mar de gente', 'Chegue a 80.000 moradores', 'pop', 80000, 25000]],
  'Dinheiro': [
    ['azul', 'Contas em dia', 'Tenha saldo de 150 por mês', 'saldo', 150, 1000],
    ['imp500', 'Boa arrecadação', 'Receba 500 de impostos por mês', 'impostos', 500, 500],
    ['caixa30', 'Reserva', 'Junte 30.000 em caixa', 'caixa', 30000, 1000],
    ['saldo400', 'No lucro', 'Tenha saldo de 400 por mês', 'saldo', 400, 1500],
    ['barata', 'Imposto camarada', 'Tenha 3.000 moradores com imposto de 7% ou menos', 'popBarata', 3000, 2500],
    ['imp1500', 'Cofre girando', 'Receba 1.500 de impostos por mês', 'impostos', 1500, 1500],
    ['caixa100', 'Cofre cheio', 'Junte 100.000 em caixa', 'caixa', 100000, 2000],
    ['saldo800', 'Prefeitura modelo', 'Tenha saldo de 600 por mês', 'saldo', 600, 3000],
    ['caixa300', 'Tesouro da cidade', 'Junte 300.000 em caixa', 'caixa', 300000, 3000]],
  'Serviços e natureza': [
    ['luz', 'Noite acesa', 'Tenha 20 quadras construídas com energia', 'luz', 20, 500],
    ['agua', 'Água na torneira', 'Tenha 20 quadras construídas com água', 'agua', 20, 500],
    ['pracas', 'Sombra e banco', 'Faça 5 praças', 'pracas', 5, 500],
    ['tunel', 'Do outro lado do morro', 'Fure um túnel: escolha Túnel e clique num ponto amarelo', 'tuneis', 1, 1000],
    ['mata30', 'Mãos na terra', 'Plante 30 casas de mata onde não havia floresta', 'mataNova', 30, 700],
    ['quiosques', 'Água de coco', 'Faça 5 quiosques: use Praça em cima da areia', 'quiosques', 5, 700],
    ['represas', 'Três mananciais', 'Tenha 3 represas', 'represas', 3, 1000],
    ['firme', 'Encosta firme', 'Tenha 10 quadras construídas em encosta sem risco: mata em volta ou Contenção', 'firme', 10, 1500],
    ['agua120', 'Rede de água', 'Tenha 120 quadras construídas com água', 'agua', 120, 1000],
    ['pracas15', 'Cidade arborizada', 'Faça 15 praças', 'pracas', 15, 1500],
    ['tec1', 'Ideia nova', 'Pesquise a primeira tecnologia: botão Ciência, no alto', 'tecs', 1, 500],
    ['tec5', 'Cidade curiosa', 'Tenha 5 tecnologias', 'tecs', 5, 3000],
    ['tec15', 'Capital da ciência', 'Tenha 15 tecnologias', 'tecs', 15, 15000],
    ['tec25', 'Cidade do futuro', 'Tenha 25 tecnologias', 'tecs', 25, 50000],
    ['tec40', 'Mestre do urbanismo', 'Complete as 40 tecnologias', 'tecs', 40, 100000],
    ['torre10', 'Arranha-céu', 'Tenha 10 torres de porte 4: pesquise Estudo do solo, em Ciência', 'torres', 10, 10000],
    ['barca1', 'Hora da barca', 'Faça uma linha de barca: pesquise Bilhete único, em Ciência', 'barcas', 1, 4000],
    ['eolica1', 'Vento a favor', 'Faça um Parque eólico: pesquise Rede inteligente, em Ciência', 'eolicas', 1, 10000],
    ['ponte1', 'Por cima da água', 'Faça uma ponte: escolha Ponte e clique num ponto amarelo', 'pontes', 1, 2000],
    ['ilha', 'A Ilha chegou mais perto', 'Ligue a Ilha do Governador ao continente por uma ponte', 'ilha', 1, 10000],
    ['ponte5', 'Cidade das pontes', 'Tenha 5 pontes', 'pontes', 5, 8000],
    ['tunel3', 'Morro furado', 'Tenha 3 túneis', 'tuneis', 3, 2000],
    ['pluz', 'Ninguém no escuro', 'Tenha energia em 95% das quadras, com pelo menos 100 construídas', 'pLuz', 95, 2500],
    ['mata150', 'Nova floresta', 'Plante 150 casas de mata onde não havia floresta', 'mataNova', 150, 2500],
    ['pagua', 'Torneira para todos', 'Tenha água em 90% das quadras, com pelo menos 100 construídas', 'pAgua', 90, 3000],
    ['pracas30', 'Capital das praças', 'Faça 30 praças', 'pracas', 30, 3000],
    ['tunel6', 'Cidade sem barreiras', 'Tenha 6 túneis', 'tuneis', 6, 4000],
    ['povo70', 'Prefeito querido', 'Chegue à nota 70 na Voz do povo, com pelo menos 1.000 moradores', 'povo', 70, 1000],
    ['escolas3', 'Sala de aula', 'Faça 3 escolas', 'escolas', 3, 1000],
    ['policia60', 'Ronda no bairro', 'Tenha delegacia perto de 60% do povo, com pelo menos 1.000 moradores', 'policia', 60, 1500],
    ['livros60', 'Cidade que lê', 'Tenha biblioteca perto de 60% do povo, com pelo menos 1.000 moradores', 'livros', 60, 1500],
    ['esporte60', 'Todo mundo em quadra', 'Tenha quadra de esportes perto de 60% do povo, com pelo menos 1.000 moradores', 'esporte', 60, 1500],
    ['atende90', 'Ninguém para trás', 'Tenha escola, saúde e bombeiros perto de 90% do povo, com pelo menos 2.000 moradores', 'atende', 90, 3000],
    ['programas3', 'Gabinete ativo', 'Mantenha 3 programas da prefeitura ligados', 'programas', 3, 1500],
    ['povo85', 'Aclamado', 'Chegue à nota 85 na Voz do povo, com pelo menos 5.000 moradores', 'povoG', 85, 4000]],
  'Prédios e bairros': [
    ['bonde1', 'Olha o bonde!', 'Leve 100 passageiros: faça 2 paradas de Bonde perto de casas e empregos', 'passa', 100, 800],
    ['avenida', 'Avenida nova', 'Tenha 20 casas de avenida', 'avenidas', 20, 800],
    ['passa1000', 'Hora do rush', 'Leve 500 passageiros por dia', 'passa', 500, 2500],
    ['fluiu', 'Trânsito livre', 'Com 10.000 moradores, deixe 95 de cada 100 sem trânsito parado', 'fluiu', 95, 4000],
    ['metro5', 'Cidade por baixo', 'Tenha 5 estações de Metrô (a partir de 1980)', 'metros', 5, 5000],
    ['brt4', 'Via expressa', 'Tenha 4 paradas de BRT ligadas numa avenida (a partir de 2010)', 'brts', 4, 8000],
    ['terminal1', 'Ponto de encontro', 'Faça um Centro de transporte: botão Obras, na esquerda', 'terminais', 1, 6000],
    ['integra3', 'Tudo num lugar só', 'Una 3 meios de transporte num só Centro de transporte', 'integra', 3, 20000],
    ['passa10mil', 'Cidade que anda junta', 'Leve 10.000 passageiros por dia', 'passa', 10000, 25000],
    ['obra1', 'Placa de inauguração', 'Faça 1 grande obra: botão Obras, na esquerda', 'obrasG', 1, 5000],
    ['obra3', 'Prefeito das obras', 'Faça 3 grandes obras diferentes', 'obrasG', 3, 15000],
    ['obra6', 'Marcas na cidade', 'Faça 6 grandes obras diferentes', 'obrasG', 6, 50000],
    ['obra12', 'Rio de cartão-postal', 'Faça 12 grandes obras diferentes', 'obrasG', 12, 150000],
    ['reforma1', 'Cara nova', 'Reforme um bairro: botão Bairros, no alto', 'reformas', 1, 4000],
    ['reforma9', 'Canteiro de obras', 'Faça 9 etapas de reforma', 'reformas', 9, 40000],
    ['modelo3', 'Três bairros modelo', 'Complete a reforma de 3 bairros', 'modelos', 3, 80000],
    ['solar3', 'Cidade do sol', 'Tenha 3 parques solares', 'solares', 3, 30000],
    ['uni3', 'Terra de estudante', 'Tenha 3 universidades', 'unis', 3, 25000],
    ['jeito1', 'Bairro com cara própria', 'Faça um bairro ganhar jeito: veja como no botão Bairros, no alto', 'jeitos', 1, 2000],
    ['jeito3', 'Cada um no seu estilo', 'Tenha bairros de 3 jeitos diferentes', 'jeitosDif', 3, 8000],
    ['turista300', 'Cartão-postal', 'Receba 300 turistas num mês: precisa de hotéis e de atrações', 'turistas', 300, 1500],
    ['turista2000', 'Alta temporada', 'Receba 2.000 turistas num mês', 'turistas', 2000, 8000],
    ['orla', 'Vista para a água', 'Construa 10 quadras a até 2 casas da areia ou da água', 'mar', 10, 1000],
    ['mercados', 'Dia de feira', 'Tenha 5 mercados: marque Comércio em qualquer lugar', 't21', 5, 800],
    ['oficinas', 'Mão na massa', 'Tenha 8 oficinas: marque Indústria em qualquer lugar', 't33', 8, 800],
    ['hoteis', 'Temporada de verão', 'Tenha 4 hotéis: marque Comércio a até 2 casas da areia ou da água', 't22', 4, 1200],
    ['alimentos', 'Panela cheia', 'Tenha 8 fábricas de alimentos: marque Indústria em qualquer lugar', 't31', 8, 1000],
    ['teatros', 'Cortina aberta', 'Tenha 4 teatros: marque Comércio a até 3 casas de uma Praça', 't23', 4, 1200],
    ['estaleiros', 'Ao mar', 'Tenha 4 estaleiros: marque Indústria a até 3 casas da água', 't32', 4, 1200],
    ['metal', 'Cidade do aço', 'Tenha 4 metalúrgicas: marque Indústria longe da água', 't34', 4, 1500],
    ['remedios', 'Remédio feito aqui', 'Tenha 3 laboratórios: marque Indústria a até 4 casas de um posto de Saúde', 't35', 3, 1500],
    ['variada', 'De tudo um pouco', 'Tenha os oito tipos de comércio e indústria', 'tipos', 8, 2000],
    ['morro', 'Casas no morro', 'Tenha 10 quadras de moradia em encosta', 'morro', 10, 1000],
    ['valor', 'Endereço nobre', 'Tenha 20 quadras de moradia com valor 60 ou mais', 'valor', 20, 2000],
    ['altos', 'Horizonte de prédios', 'Tenha 10 prédios de porte 3 (a partir de 1930)', 'altos', 10, 3000],
    ['orla40', 'Avenida da praia', 'Construa 40 quadras a até 2 casas da areia ou da água', 'mar', 40, 2500],
    ['hoteis12', 'Rede hoteleira', 'Tenha 12 hotéis', 't22', 12, 3000],
    ['altos25', 'Selva de pedra', 'Tenha 25 prédios de porte 3', 'altos', 25, 4000],
    ['valor60', 'Metro quadrado caro', 'Tenha 60 quadras de moradia com valor 60 ou mais', 'valor', 60, 4000]],
  'História': [
    ['anos10', 'Primeiro mandato', 'Governe por 10 anos', 'anos', 10, 500],
    ['desafio1', 'Palavra cumprida', 'Vença 1 desafio', 'desafios', 1, 1000],
    ['aconteceu1', 'Mão na massa', 'Aja em 1 acontecimento da cidade', 'resolvidos', 1, 1000],
    ['tombo10', 'Guardião da memória', 'Tenha 10 prédios tombados: use Tombar num prédio de época passada', 'tombados', 10, 1500],
    ['tombo40', 'Centro histórico', 'Tenha 40 prédios tombados', 'tombados', 40, 6000],
    ['belle', 'Belle Époque', 'Tenha 60 prédios do estilo de 1900', 'era0', 60, 1000],
    ['anos30', 'Uma geração', 'Governe por 30 anos', 'anos', 30, 1000],
    ['deco', 'Linhas retas', 'Tenha 20 prédios art déco (a partir de 1930)', 'era1', 20, 1500],
    ['desafio3', 'Gosto por desafio', 'Vença 3 desafios', 'desafios', 3, 2000],
    ['moderno', 'Curvas de concreto', 'Tenha 25 prédios modernistas (a partir de 1950)', 'era2', 25, 2000],
    ['estilos', 'Três épocas', 'Tenha 8 prédios de cada uma de três épocas', 'estilos', 3, 3000],
    ['aconteceu8', 'Sempre de prontidão', 'Aja em 8 acontecimentos da cidade', 'resolvidos', 8, 5000],
    ['anos60', 'Meio século e mais', 'Governe por 60 anos', 'anos', 60, 2000],
    ['antigos', 'Memória viva', 'Chegue a 1980 com 15 prédios de 1900 ainda de pé', 'antigos', 15, 3000],
    ['contemp', 'Vidro e aço', 'Tenha 25 prédios contemporâneos (a partir de 1980)', 'era3', 25, 2500],
    ['estilos4', 'Museu a céu aberto', 'Tenha 8 prédios de cada uma das quatro épocas', 'estilos', 4, 4000],
    ['anos100', 'Um século', 'Governe por 100 anos', 'anos', 100, 4000],
    ['desafio7', 'Prefeito lendário', 'Vença 7 desafios', 'desafios', 7, 6000]]
};
const METAS = Object.entries(GRUPOS).flatMap(([grupo, l]) => l.map(([id, nome, texto, mede, alvo, premio]) => ({ id, grupo, nome, texto, mede, alvo, premio })));
// mais: quanto o número precisa subir a partir da cidade do jogador no dia da oferta
const DESAFIOS = [
  { id: 'expo1908', ini: mesDe(1906), fim: mesDe(1908, 8), nome: 'Exposição Nacional de 1908', texto: 'O país inteiro vem ver a cidade na Urca. Receba os visitantes com praças novas.', fazer: 'praças novas', mede: 'pracas', mais: () => 6, premio: 2000, multa: 500 },
  { id: 'fabricas', ini: mesDe(1914, 9), fim: mesDe(1917, 12), nome: 'Fábricas da guerra', texto: 'Com a guerra na Europa, faltam produtos importados. É a hora da indústria daqui.', fazer: 'empregos novos na indústria', mede: 'empI', mais: v => Math.max(150, Math.round(v * 0.25)), premio: 2500, multa: 600 },
  { id: 'centenario', ini: mesDe(1920), fim: mesDe(1922, 9), nome: 'Centenário da Independência', texto: 'A exposição de 1922 vai trazer gente do mundo todo. A cidade precisa crescer até lá.', fazer: 'moradores novos', mede: 'pop', mais: v => Math.max(300, Math.round(v * 0.12 / 20) * 20), premio: 3000, multa: 800 },
  { id: 'deco', ini: mesDe(1931), fim: mesDe(1937, 12), nome: 'Moda art déco', texto: 'Linhas retas e fachadas claras: todo mundo quer o estilo novo. Abra espaço para ele.', fazer: 'prédios art déco', mede: 'deco', mais: () => 15, premio: 3000, multa: 800 },
  { id: 'pasmado', ini: mesDe(1946), fim: mesDe(1952, 12), nome: 'Encurtar caminho', texto: 'Os carros aumentam e o morro atrapalha. Fure um túnel novo entre dois bairros.', fazer: 'túnel novo', mede: 'tuneis', mais: () => 1, premio: 4000, multa: 1000 },
  { id: 'verticais', ini: mesDe(1953), fim: mesDe(1959, 12), nome: 'Cidade para cima', texto: 'Falta terreno perto da praia. Faça crescer prédios altos: energia, água, praça e terreno plano.', fazer: 'prédios de porte 3 novos', mede: 'altos', mais: () => 4, premio: 5000, multa: 1500 },
  { id: 'capital', ini: mesDe(1960, 4), fim: mesDe(1963, 12), nome: 'A capital vai para Brasília', texto: 'O governo mudou e a verba federal acabou. Mostre que a cidade cria o próprio emprego.', fazer: 'empregos novos', mede: 'emp', mais: v => Math.max(80, Math.round(v * 0.03)), premio: 5000, multa: 1500 },
  { id: 'encostas', ini: mesDe(1964), fim: mesDe(1965, 12), nome: 'Antes dos temporais', texto: 'Os técnicos avisam: vem chuva forte em janeiro de 1966. Replante a mata, começando pelas encostas.', fazer: 'casas de mata replantadas', mede: 'mata', mais: () => 40, premio: 4000, multa: 1500 },
  { id: 'zonasul', ini: mesDe(1982), fim: mesDe(1987, 12), nome: 'Endereço disputado', texto: 'Todo mundo quer morar perto de verde e de praia. Valorize a moradia com praças e mata.', fazer: 'quadras de moradia com valor 60 ou mais', mede: 'valor', mais: () => 12, premio: 6000, multa: 2000 },
  { id: 'clima', ini: mesDe(1989), fim: mesDe(1992, 6), nome: 'Conferência do meio ambiente', texto: 'Em junho de 1992 o mundo se reúne no Rio para falar do planeta. Chegue lá com mais floresta.', fazer: 'casas de mata replantadas', mede: 'mata', mais: () => 80, premio: 8000, multa: 2500 }
];
// Depois da história conhecida, um convite novo a cada quatro anos, sempre em rodízio.
const RODIZIO = [
  ['Mutirão verde', 'Os bairros se juntaram para plantar. Mostre o caminho.', 'casas de mata replantadas', 'mata', () => 50, 6000, 2000],
  ['Praça para todos', 'Os moradores pedem lugar para sentar, brincar e conversar.', 'praças novas', 'pracas', () => 8, 6000, 2000],
  ['Obra do século', 'O trânsito entre os bairros pede mais uma passagem pelo morro.', 'túnel novo', 'tuneis', () => 1, 7000, 2500],
  ['Bairro valorizado', 'Cuide das ruas que ficaram para trás: praça, mata e comércio por perto.', 'quadras de moradia com valor 60 ou mais', 'valor', () => 8, 8000, 2500],
  ['Feira de empregos', 'Tem gente procurando trabalho. Abra espaço para comércio e indústria.', 'empregos novos', 'emp', v => Math.max(100, Math.round(v * 0.02)), 8000, 2500]];
for (let ano = 1995, i = 0; ano <= 2095; ano += 4, i++) { const [nome, texto, fazer, mede, mais, premio, multa] = RODIZIO[i % RODIZIO.length]; DESAFIOS.push({ id: 'convite' + ano, ini: mesDe(ano), fim: mesDe(ano + 2, 12), nome, texto, fazer, mede, mais, premio, multa }); }
const D = Object.fromEntries(DESAFIOS.map(d => [d.id, d]));
const medir = (q, m) => m === 'deco' ? q.eras[1] : m.startsWith('era') ? q.eras[+m[3]] : q[m];
const VERSAO = 17;                                 // sobe quando entram metas novas
const FIM_VERBA = mesDe(1960, 4), TEMPORAL = mesDe(1966);

function iniciar(e) { e.metas = []; e.versaoMetas = VERSAO; e.desafio = null; e.oferta = ''; e.vencidos = []; }
// Cidade salva antes das metas: o que já foi feito entra marcado, sem prêmio.
function adotar(e) { if (e.metas === undefined) iniciar(e); e.versaoMetas = VERSAO; const q = contar(e); for (const m of METAS) if (!e.metas.includes(m.id) && medir(q, m.mede) >= m.alvo) e.metas.push(m.id); }
function valido(e) {
  const ids = (l, t) => Array.isArray(l) && l.every(i => t.some(q => q.id === i)) && new Set(l).size === l.length, d = e.desafio;
  return ids(e.metas, METAS) && ids(e.vencidos, DESAFIOS) && (e.oferta === '' || !!D[e.oferta]) && (d === null || (!!d && !!D[d.id] && Number.isFinite(d.de) && Number.isFinite(d.alvo) && d.alvo > d.de));
}
function mes(e, noticia) {
  const q = contar(e);
  for (const m of METAS) if (!e.metas.includes(m.id) && medir(q, m.mede) >= m.alvo) {
    e.metas.push(m.id); e.caixa += m.premio; noticia(e, `Meta cumprida: ${m.nome}. Prêmio de ${m.premio.toLocaleString('pt-BR')}.`, -1, 'meta');
  }
  if (e.desafio) {
    const d = D[e.desafio.id];
    if (medir(q, d.mede) >= e.desafio.alvo) { e.caixa += d.premio; e.vencidos.push(d.id); e.desafio = null; noticia(e, `Desafio vencido: ${d.nome}. Prêmio de ${d.premio.toLocaleString('pt-BR')}.`, -1, 'meta'); }
    else if (e.mes > d.fim) { const multa = Math.round(Math.min(d.multa, Math.max(0, e.caixa))); e.caixa -= multa; e.desafio = null; noticia(e, `Desafio perdido: ${d.nome}. Multa de ${multa.toLocaleString('pt-BR')}.`, -1, 'ruim'); }
  }
  if (e.oferta && e.mes > D[e.oferta].ini + 12) e.oferta = '';
  const nova = DESAFIOS.find(d => d.ini === e.mes); if (nova && q.pop > 0 && !e.desafio) e.oferta = nova.id;
}
function responder(e, aceita) {
  const d = D[e.oferta]; e.oferta = ''; if (!d || !aceita || e.desafio) return false;
  const de = medir(contar(e), d.mede); e.desafio = { id: d.id, de, alvo: de + d.mais(de) }; return true;
}
// Textos prontos para a tela
function detalhe(e, id) {
  const d = D[id], de = medir(contar(e), d.mede); const a = e.desafio && e.desafio.id === id ? e.desafio : { de, alvo: de + d.mais(de) };
  return { nome: d.nome, texto: d.texto, pedido: `${(a.alvo - a.de).toLocaleString('pt-BR')} ${d.fazer}`, feito: Math.max(0, Math.min(a.alvo - a.de, de - a.de)), alvo: a.alvo - a.de, fim: d.fim, faltam: d.fim - e.mes + 1, premio: d.premio, multa: d.multa };
}
// Metas de prédios de uma época que já acabou e não dá mais para construir.
function passou(e, q, m) {
  const ano = 1900 + Math.floor(e.mes / 12), fim = [1930, 1950, 1980, 9999], abaixo = (era, quer) => ano >= fim[era] && q.eras[era] < quer;
  if (m.mede.startsWith('era')) return abaixo(+m.mede[3], m.alvo);
  if (m.mede === 'antigos') return abaixo(0, m.alvo);
  return m.mede === 'estilos' && 4 - [0, 1, 2, 3].filter(i => abaixo(i, 8)).length < m.alvo;
}
function lista(e) {
  const q = contar(e);
  return METAS.map(m => ({ ...m, ok: e.metas.includes(m.id), passou: passou(e, q, m), feito: Math.max(0, Math.min(m.alvo, medir(q, m.mede))),
    texto: m.mede === 'tipos' && q.faltam.length ? `Falta: ${q.faltam.slice(0, 2).join('; ')}${q.faltam.length > 2 ? ` e mais ${q.faltam.length - 2}` : ''}. Se nascer outro tipo, marque mais quadras` : m.texto }));
}
// As mais perto de sair, no máximo uma por grupo, para haver sempre caminhos diferentes.
function proximas(e, quantas) {
  const l = lista(e).filter(m => !m.ok && !m.passou), r = []; for (const g in GRUPOS) { const m = l.find(q => q.grupo === g); if (m) r.push(m); }
  return r.sort((a, b) => b.feito / b.alvo - a.feito / a.alvo).slice(0, quantas);
}
globalThis.Metas = { METAS, GRUPOS, VERSAO, lista, DESAFIOS, iniciar, adotar, valido, mes, responder, detalhe, proximas, titulo, contar, FIM_VERBA, TEMPORAL };
if (typeof module !== 'undefined') module.exports = globalThis.Metas;
})();
