// Árvore de tecnologia: escolas e universidades geram conhecimento por mês; o jogador escolhe onde gastar. Sem tela.
(function () {
'use strict';
const PRECO = [60, 180, 450, 900, 1800];             // por degrau; cada tecnologia pede a de cima no mesmo ramo
const RAMOS = [
  { nome: 'Energia e água', lista: [
    ['rede', 'Rede elétrica', 1905, 'Cada usina dá 15% mais energia'],
    ['agua', 'Água tratada', 1912, 'As represas dão 15% mais água'],
    ['filtro', 'Filtro de chaminé', 1935, 'Fábricas e usinas incomodam 25% menos'],
    ['medidor', 'Rede inteligente', 1985, 'Libera o Parque eólico, em Obras, e as usinas custam 30% menos por mês'],
    ['limpa', 'Energia limpa', 2000, 'Parque solar dá 40% mais energia, e as usinas param de incomodar os vizinhos']] },
  { nome: 'Transporte', lista: [
    ['trilho', 'Trilho elétrico', 1905, 'O bonde leva 50% mais gente'],
    ['asfalto', 'Asfalto', 1925, 'Cabe 25% mais gente nas ruas comuns'],
    ['bilhete', 'Bilhete único', 1965, 'Libera as Barcas, e as passagens rendem 30% mais'],
    ['sinal', 'Sinal inteligente', 1985, 'Cabe 20% mais gente em ruas e avenidas'],
    ['trem', 'Trem automático', 2000, 'O metrô leva 40% mais gente, e todo o transporte custa 25% menos por mês']] },
  { nome: 'Construção', lista: [
    ['concreto', 'Concreto armado', 1915, 'Os prédios crescem 20% mais depressa'],
    ['elevador', 'Elevador', 1928, 'Os prédios chegam ao porte 3 50% mais depressa'],
    ['tatuzao', 'Máquina de túnel', 1955, 'Túnel e ponte custam 30% menos para fazer'],
    ['geotecnia', 'Estudo do solo', 1966, 'Libera as torres (porte 4) em terreno plano e valorizado, e o risco de deslizamento cai 30%'],
    ['verde', 'Prédio verde', 2005, 'Toda moradia fica 8 pontos mais valorizada']] },
  { nome: 'Economia', lista: [
    ['montagem', 'Linha de montagem', 1915, 'A indústria paga 10% mais imposto'],
    ['vitrine', 'Crediário', 1930, 'O comércio paga 10% mais imposto'],
    ['viagem', 'Agência de viagem', 1960, 'Cada turista gasta 25% mais'],
    ['computador', 'Computador', 1975, 'Programas, escolas, saúde e bombeiros custam 20% menos por mês'],
    ['digital', 'Economia digital', 2000, 'Comércio e indústria pagam mais 15% de imposto']] },
  { nome: 'Vida do povo', lista: [
    ['ensino', 'Ensino público', 1910, 'A cidade gera 25% mais conhecimento'],
    ['vacina', 'Vacina', 1920, 'Cada posto de saúde atende ruas 25% mais longe'],
    ['motor', 'Bombeiro motorizado', 1935, 'Cada posto de bombeiros atende ruas 25% mais longe'],
    ['laboratorio', 'Laboratório', 1960, 'Cada universidade gera o dobro de conhecimento'],
    ['esperta', 'Cidade inteligente', 2010, 'A nota do povo sobe 5 pontos']] },
  // Ramos tirados de teorias do urbanismo (docs/PESQUISA-URBANISMO.md). O quinto dado diz de quem é a ideia.
  { nome: 'Vida de bairro', lista: [
    ['jardim', 'Cidade-jardim', 1905, 'Cada praça valoriza 40% mais as quadras em volta', 'Ebenezer Howard, 1898'],
    ['vizinhanca', 'Unidade de vizinhança', 1930, 'Escola, Biblioteca e Esporte atendem ruas 25% mais longe', 'Clarence Perry, 1929'],
    ['misto', 'Uso misto', 1962, 'Comércio perto de casa valoriza a moradia 60% mais', 'Jane Jacobs, 1961'],
    ['defesa', 'Espaço defensável', 1973, 'Cada posto de Polícia atende ruas 25% mais longe', 'Oscar Newman, 1972'],
    ['quinze', 'Cidade de 15 minutos', 2016, 'Mais gente resolve a vida a pé: 15% menos carros nas ruas', 'Carlos Moreno, 2016']] },
  { nome: 'Desenho da cidade', lista: [
    ['bulevar', 'Bulevares', 1906, 'Moradia e comércio com saída para avenida ficam 6 pontos mais valorizados', 'Reforma Pereira Passos, Rio, 1903'],
    ['zonas', 'Zoneamento', 1934, 'Comércio e indústria crescem 25% mais depressa', 'Carta de Atenas, 1933'],
    ['imagem', 'Imagem da cidade', 1961, 'Marcos e belezas da cidade atraem 25% mais turistas', 'Kevin Lynch, 1960'],
    ['solo', 'Solo criado', 1977, 'Moradia de porte 3 e 4 paga 20% mais imposto', 'Carta do Embu, 1976'],
    ['pessoas', 'Cidade para pessoas', 2010, 'A nota do povo sobe 4 pontos', 'Jan Gehl, 2010']] },
  { nome: 'Natureza e participação', lista: [
    ['sanear', 'Engenharia sanitária', 1907, 'A cidade gasta 10% menos água', 'Saturnino de Brito, Santos, 1905'],
    ['parques', 'Sistema de parques', 1920, 'A mata em volta valoriza 50% mais as quadras', 'Frederick Law Olmsted, Boston, século 19'],
    ['natureza', 'Projetar com a natureza', 1969, 'O risco de deslizamento cai 25%', 'Ian McHarg, 1969'],
    ['participa', 'Orçamento participativo', 1989, 'As reformas de bairro custam 20% menos', 'Porto Alegre, 1989'],
    ['esponja', 'Cidade-esponja', 2013, 'Os temporais racham e derrubam metade das quadras em risco', 'Kongjian Yu, China']] }];
const TECS = RAMOS.flatMap((r, ramo) => r.lista.map(([id, nome, ano, efeito, fonte = ''], i) => ({ id, nome, ano, efeito, fonte, ramo, degrau: i, preco: PRECO[i], antes: i ? r.lista[i - 1][0] : '' })));
const de = id => TECS.find(t => t.id === id), ano = e => 1900 + Math.floor(e.mes / 12), tem = (e, id) => e.tec.includes(id);
function pode(e, id) {
  const t = de(id), nao = (motivo, espera = '') => ({ ok: false, motivo, espera }); if (!t) return nao('Tecnologia desconhecida'); if (tem(e, id)) return nao('Já pesquisada', 'feita');
  if (e.fim) return nao('A cidade faliu'); if (t.antes && !tem(e, t.antes)) return nao(`Antes: ${de(t.antes).nome}`, 'antes');
  if (ano(e) < t.ano) return nao(`A partir de ${t.ano}`, 'ano'); if (e.saber < t.preco) return nao(`Faltam ${Math.ceil(t.preco - e.saber)}`, 'saber');
  return { ok: true };
}
function pesquisar(e, id) { const r = pode(e, id); if (r.ok) { e.saber -= de(id).preco; e.tec.push(id); } return r; }
const prontas = e => TECS.filter(t => pode(e, t.id).ok);
// Conhecimento por mês: um pouco da própria cidade, mais os moradores com escola por perto e as universidades.
const ganho = (e, comEscola, unis, viva = e.nivel && e.nivel.some(Boolean)) => (comEscola || unis || viva ? 1 + comEscola / 500 + unis * 5 * (tem(e, 'laboratorio') ? 2 : 1) : 0) * (tem(e, 'ensino') ? 1.25 : 1);
const TETO = 5000;                                   // cidade salva antes da árvore entra com uma parte do que teria juntado
const herdar = e => { e.saber = Math.round(Math.min(TETO, e.info.saberMes * e.mes * 0.25)); };
const valido = s => Array.isArray(s.tec) && new Set(s.tec).size === s.tec.length && s.tec.every(id => de(id) && (!de(id).antes || s.tec.includes(de(id).antes))) && Number.isFinite(s.saber) && s.saber >= 0;
globalThis.Tec = { RAMOS, TECS, PRECO, de, tem, pode, pesquisar, prontas, ganho, herdar, valido };
if (typeof module !== 'undefined') module.exports = globalThis.Tec;
})();
