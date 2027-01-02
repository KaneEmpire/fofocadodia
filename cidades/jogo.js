// Interface: liga cliques e teclado à simulação e ao desenho.
(function () {
'use strict';
const $ = id => document.getElementById(id), n = MAPAS.rio.n, D = Desenho, CHAVE = 'cidades-reais:rio';
const DUR = [0, 12000, 6000, 3000, 1000, 250];      // milissegundos por mês do jogo
let e, vel = 2, velAntes = 2, acum = 0, antes = 0, ferramenta = 'ver', arrasto = null, mouse = [0, 0], chuvaAte = 0, passosFechados = false, avisou = '';
const fmt = v => Math.round(v).toLocaleString('pt-BR'), MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const dataDe = m => `${MES[m % 12]} ${1900 + (m / 12 | 0)}`;

const F = [
  ['ver', 'Olhar', '', 'Clique numa quadra para saber o que ela precisa', '<circle cx="11" cy="11" r="6" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M16 16l6 6" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>'],
  0,
  ['rua', 'Rua', Sim.CUSTO.rua, 'Arraste para abrir uma rua. Ladeira custa mais', '<path d="M8 23L11 3h4l3 20z" fill="#5a6165"/><path d="M13 5v4m0 4v3m0 3v3" stroke="#ffe9a8" stroke-width="1.6"/>'],
  ['avenida', 'Avenida', Sim.CUSTO.avenida, 'Arraste por cima de uma rua para alargar. Cabe três vezes mais gente', '<path d="M3 23L8 3h10l5 20z" fill="#5a6165"/><path d="M12 3h2l1 20h-4z" fill="#5fa655"/>'],
  ['tunel', 'Túnel', Sim.CUSTO.tunel, 'Clique num ponto amarelo para furar até o outro lado do morro, ou arraste de onde entra até onde sai, mesmo em outro bairro. Até 80 casas. Preço por casa', '<path d="M2 22C4 8 9 3 13 3s9 5 11 19z" fill="#5fa36c"/><path d="M8 22v-6a5 5 0 0110 0v6z" fill="#23262b"/>'],
  ['ponte', 'Ponte', Sim.CUSTO.ponte, 'Clique num ponto amarelo ou arraste por cima da água: a ponte vai até a outra margem, com até 60 casas. Preço por casa', '<path d="M1 20h24v4H1z" fill="#3b95c9"/><path d="M4 20V9m18 11V9" stroke="#8a7f6a" stroke-width="2.4"/><path d="M1 14h24" stroke="#4f5558" stroke-width="3"/><path d="M1 12Q4 11 4 7q9 9 18 0 0 4 3 5" fill="none" stroke="#d8452f" stroke-width="1.8"/>'],
  ['barca', 'Barca', Sim.CUSTO.barca, 'Clique num ponto amarelo: a barca leva gente até a outra margem, mais longe que a ponte', '<path d="M1 19q3-2 6 0t6 0 6 0 6 0v5H1z" fill="#3b95c9"/><path d="M3 14h20l-3 5H6z" fill="#1f8f8a"/><path d="M7 9h11v5H7z" fill="#fffdf6" stroke="#12312f"/><path d="M6 7h13v2H6z" fill="#ee7a3b"/>'],
  0,
  ...Sim.LINHAS.slice(1).map((L, i) => [L.id, L.nome, L.custo, [`Clique numa rua para pôr a parada. Paradas a até ${L.passo} casas de rua se ligam sozinhas`, `Clique numa rua para pôr a parada. Leva o dobro do bonde. Paradas a até ${L.passo} casas de rua se ligam`, `Estação em cima de uma rua. Passa por baixo de tudo, até de morro: estações a até ${L.passo} casas se ligam`, `Clique numa avenida para pôr a parada. Só anda em avenida: paradas a até ${L.passo} casas se ligam. Leva mais que o ônibus e custa menos que o metrô`][i], ['<path d="M4 8h18v10H4z" fill="#e8b93a"/><path d="M3 6h20v3H3z" fill="#6d4a2c"/><path d="M7 10h3v4H7zM12 10h3v4h-3zM17 10h3v4h-3z" fill="#fff7e6"/><circle cx="8" cy="20" r="2.2" fill="#3b3f45"/><circle cx="18" cy="20" r="2.2" fill="#3b3f45"/>', '<rect x="3" y="5" width="20" height="14" rx="3" fill="#3f86c4"/><path d="M5 8h16v5H5z" fill="#fff7e6"/><circle cx="8" cy="20" r="2.5" fill="#3b3f45"/><circle cx="18" cy="20" r="2.5" fill="#3b3f45"/>', '<circle cx="13" cy="13" r="10" fill="#1f7a53"/><path d="M8 18V8l5 6 5-6v10" fill="none" stroke="#fff" stroke-width="2.6"/>', '<rect x="1" y="6" width="11" height="12" rx="2" fill="#e0584a"/><rect x="14" y="6" width="11" height="12" rx="2" fill="#e0584a"/><path d="M12 8h2v8h-2z" fill="#3b3f45"/><path d="M3 9h7v4H3zM16 9h7v4h-7z" fill="#fff7e6"/><circle cx="6" cy="19" r="2.3" fill="#3b3f45"/><circle cx="19" cy="19" r="2.3" fill="#3b3f45"/>'][i]]),
  0,
  ['res', 'Moradia', Sim.CUSTO.zona, 'Marque a área: as casas crescem perto de rua', '<path d="M3 13L13 4l10 9v10H3z" fill="#54b56a"/><path d="M10 23v-7h6v7z" fill="#fff7e6"/>'],
  ['com', 'Comércio', Sim.CUSTO.zona, 'Lojas e escritórios. Vale mais perto da praia', '<path d="M4 10h18v13H4z" fill="#3b97cf"/><path d="M3 5h20l1 6H2z" fill="#fff7e6" stroke="#1c7fae"/><path d="M8 15h10v8H8z" fill="#fff7e6"/>'],
  ['ind', 'Indústria', Sim.CUSTO.zona, 'Dá emprego, mas desvaloriza os vizinhos. Só no plano', '<path d="M3 23V12l6 4v-4l6 4V5h6v18z" fill="#f0b53a"/>'],
  0,
  ['usina', 'Usina', Sim.CUSTO.usina, 'Energia para as ruas ligadas a ela', '<path d="M15 2L5 15h7l-2 10 11-14h-7z" fill="#f4b230" stroke="#a86f05"/>'],
  ['represa', 'Represa', Sim.CUSTO.represa, 'A água nasce na mata: quanto mais floresta em volta, mais água', '<path d="M13 3c5 7 7 10 7 13a7 7 0 01-14 0c0-3 2-6 7-13z" fill="#3b97cf"/>'],
  ['praca', 'Praça', Sim.CUSTO.praca, 'Valoriza as quadras em volta. Na areia vira quiosque', '<circle cx="13" cy="10" r="7" fill="#3f9b57"/><path d="M12 14h2v9h-2z" fill="#8a5a33"/>'],
  ['escola', 'Escola', Sim.CUSTO.escola, 'Atende quem mora perto pelas ruas. Sem escola, a moradia não chega ao porte 3', '<path d="M3 11L13 5l10 6v12H3z" fill="#f0b53a"/><path d="M11 23v-6h4v6z" fill="#fff7e6"/><path d="M13 5V1l5 1.5-5 1.5" fill="#ee5f3b"/>'],
  ['saude', 'Saúde', Sim.CUSTO.saude, 'Posto de saúde: atende quem mora perto pelas ruas', '<path d="M3 7h20v16H3z" fill="#4fa88a"/><path d="M13 20c-5-3-6-5-6-7a3 3 0 016-1 3 3 0 016 1c0 2-1 4-6 7z" fill="#fff7e6"/>'],
  ['bombeiro', 'Bombeiros', Sim.CUSTO.bombeiro, 'Perto deles, incêndio não destrói nada', '<path d="M13 2c1 5 7 7 7 13a7 7 0 01-14 0c0-3 2-4 3-7 1 2 2 2 2 2 0-3 0-5 2-8z" fill="#d8452f"/><path d="M13 13c1 2 3 3 3 5a3 3 0 01-6 0c0-2 2-3 3-5z" fill="#ffd23c"/>'],
  ['policia', 'Polícia', Sim.CUSTO.policia, 'Delegacia: o comércio atendido paga 10% mais imposto e o povo fica mais contente', '<path d="M13 2l9 3v7c0 6-4 10-9 12-5-2-9-6-9-12V5z" fill="#3b6fb0"/><path d="M13 7l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#fff7e6"/>'],
  ['biblioteca', 'Biblioteca', Sim.CUSTO.biblioteca, 'Traz conhecimento para as tecnologias e valoriza um pouco as casas', '<path d="M2 6c4-2 8-2 11 1 3-3 7-3 11-1v15c-4-2-8-2-11 1-3-3-7-3-11-1z" fill="#8a6bb0"/><path d="M4.500 8c3-1 5-.6 7.500 1.300v9.700c-2.500-1.400-5-1.700-7.500-1zM21.500 8c-3-1-5-.6-7.500 1.300v9.700c2.500-1.400 5-1.700 7.500-1z" fill="#fff7e6"/>'],
  ['quadra', 'Esporte', Sim.CUSTO.quadra, 'Quadra de esportes: valoriza as casas atendidas e alegra o povo', '<circle cx="13" cy="13" r="10" fill="#e07b2e"/><path d="M3 13h20M13 3v20M6 6c4 4 4 10 0 14M20 6c-4 4-4 10 0 14" fill="none" stroke="#6e3710" stroke-width="1.600"/>'],
  ['obra', 'Obras', '', 'Grandes obras, com efeito na cidade inteira', '<path d="M3 20c0-7 4-11 10-11s10 4 10 11z" fill="#fffdf6" stroke="#12312f" stroke-width="1.5"/><path d="M7 20c0-4 2-7 6-7s6 3 6 7z" fill="#3f9b57"/><path d="M13 2l1.7 3.4 3.8.5-2.8 2.6.7 3.7-3.4-1.8-3.4 1.8.7-3.7-2.8-2.6 3.8-.5z" fill="#f4b230"/>'],
  ['mata', 'Mata', Sim.CUSTO.reflorestar, 'Replantar segura a encosta e devolve a água', '<path d="M8 3l6 10H2zM17 7l7 12H10z" fill="#2f7a45"/><path d="M7 13h2v10H7zM16 19h2v4h-2z" fill="#8a5a33"/>'],
  ['aplainar', 'Aplainar', 'caro', `Arraste uma área livre, até ${fmt(Sim.TERRA.max)} casas por vez: fica plana, na altura da primeira casa. Água, pedra e prédio ficam como estão. É caro: ${Sim.TERRA.casa} por casa mexida e mais ${Sim.TERRA.metro} por metro de terra em cada canto`, '<path d="M1 19h24v4H1z" fill="#5fa36c"/><path d="M7 9h7l2 5h5v4H4v-4h3z" fill="#f0b53a"/><path d="M22 10l3 9h-3z" fill="#5a6165"/><circle cx="8" cy="18" r="2.500" fill="#3b3f45"/><circle cx="17" cy="18" r="2.500" fill="#3b3f45"/>'],
  ['contencao', 'Contenção', Sim.CUSTO.contencao, 'Muro que segura a encosta onde não cabe mata. Custa 1 por mês cada', '<path d="M2 24L24 24L24 6Z" fill="#5fa36c"/><path d="M2 24V14h11v10z" fill="#9aa0a5" stroke="#5d646a"/><path d="M2 19h11M7.5 14v5M5 19v5M10 19v5" stroke="#5d646a"/>'],
  ['tombar', 'Tombar', Sim.TOMBO.custo, 'Protege prédio de época passada: não muda mais, valoriza a vizinhança e atrai turista', '<circle cx="13" cy="13" r="10" fill="#f4b230" stroke="#7a4d05" stroke-width="2"/><path d="M13 6l2 4.6 5 .5-3.8 3.3 1.2 4.9L13 16.7l-4.4 2.6 1.2-4.9L6 11.1l5-.5z" fill="#7a4d05"/>'],
  ['mover', 'Mover', '25%', 'Muda de lugar uma obra, usina, represa, praça ou serviço: clique no que quer mover e depois no lugar novo. Custa um quarto do preço', '<path d="M13 2l4 5h-3v5h5V9l5 4-5 4v-3h-5v5h3l-4 5-4-5h3v-5H7v3l-5-4 5-4v3h5V7H9z" fill="#3b97cf" stroke="#1c5f86"/>'],
  ['demolir', 'Demolir', Sim.CUSTO.demolir, 'Remove rua, prédio ou zona', '<path d="M5 5l16 16M21 5L5 21" stroke="#ee5f3b" stroke-width="4" stroke-linecap="round"/>']];
const DESC = Object.fromEntries(F.filter(Boolean).map(f => [f[0], f])); DESC.rioniteroi = ['rioniteroi', 'Ponte Rio-Niterói'];   // entra pela lista de Obras, não pelo menu
$('dock').innerHTML = F.map(f => f ? `<button data-f="${f[0]}" title="${f[3]}"><svg viewBox="0 0 26 26" aria-hidden="true">${f[4]}</svg><span>${f[1]}</span><em>${f[2]}</em></button>` : '<hr>').join('');
$('dock').onclick = ev => { const b = ev.target.closest('button'); if (b) b.dataset.f === 'obra' ? listaObras() : escolher(b.dataset.f); };
// ---------- toque ----------
// Com ferramenta: um dedo constrói (obra de uma casa só pede confirmação). Dois dedos movem e dão zoom.
let toque = false, pendente = null, pinca = null; const dedos = new Map(), UMA = ['usina', 'represa', 'praca', ...Object.keys(Sim.POSTOS), 'bonde', 'onibus', 'metro', 'brt', 'tunel', 'ponte', 'barca', 'rioniteroi', 'obra', 'aplainar'];
function modoToque() { if (toque) return; toque = true; document.documentElement.classList.add('toque'); if (innerWidth < 1100) metasFechadas = true; D.medir(); if (e) painel(); }
function largarPendente() { if (!pendente) return; if (pendente.plano) D.tuneis = null; pendente = null; $('confirma').hidden = true; D.previa = null; D.par = null; D.area = null; D.sujo = true; }
function pedirConfirma(a, b) { pendente = [a, b]; const ok = D.previa && D.previa.ok.size; $('confirma').firstElementChild.textContent = `${DESC[ferramenta][1]}: ${$('dica').textContent}`; $('confirma').hidden = false; $('confirmar').disabled = !ok; $('dica').hidden = true; }
$('confirmar').onclick = () => { const p = pendente; largarPendente(); if (p && p.plano) fazerPlano(p.plano); else if (p && p.via) fazerAvenida(p.via); else if (p) construir(...p); };
$('desiste').onclick = largarPendente;
const medePinca = () => { const [a, b] = [...dedos.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
const passagem = () => ['tunel', 'ponte', 'barca', 'rioniteroi'].includes(ferramenta), naAgua = (ponte, barca, tunel) => ferramenta === 'ponte' || ferramenta === 'rioniteroi' ? ponte : ferramenta === 'barca' ? barca : tunel;   // liga duas ruas de uma vez
const servicoDe = f => Sim.POSTOS[f] ? f : f === 'obra' ? Object.keys(Sim.GRANDES).find(s => Sim.GRANDES[s] === qualObra) : undefined;   // posto ou versão grande na mão: mostra o mapa de serviços
const viaria = f => f === 'avenida' || !!Sim.PONTOS[f];      // ferramentas que mostram o trânsito enquanto estão na mão
// Mover: primeiro clique pega, segundo põe no lugar novo.
let levando = -1, horaPega = 0;
const nomeMove = q => q.nome || DESC[q.id][1], precoMove = q => fmt(q.base * Sim.MUDANCA);
const pega = () => { const q = levando >= 0 ? Sim.oQueMove(e, levando) : null; if (!q) levando = -1; return q; };
function pegar(k) { const q = Sim.oQueMove(e, k); if (!q) return false; levando = D.sel = q.k; horaPega = Date.now(); D.sujo = true; return true; }
function escolher(f) {
  levando = -1;
  largarPendente(); ferramenta = f; arrasto = null; if (f === 'tombar') { if (D.camada !== 'historia') { veio = D.camada; camada('historia'); } D.area = null; } else if (viaria(f)) { if (D.camada !== 'transito') { veio = D.camada; camada('transito'); } D.area = null; } else if (servicoDe(f)) { if (D.camada !== 'povo') veio = D.camada; camada('povo'); servico(servicoDe(f)); } else if (veio !== null) { const c = veio; veio = null; camada(c); } D.previa = null; D.par = null; if (f !== 'mata' && f !== 'contencao') plantio(-1); lugares(passagem() || f === 'obra'); D.sujo = true; if (f !== 'ver') { D.sel = -1; $('info').hidden = true; }
  document.querySelectorAll('#dock button').forEach(b => b.classList.toggle('on', b.dataset.f === f));
}
// Acende no mapa os lugares onde dá para furar; se nenhum está na tela, leva a câmera ao mais próximo.
function lugares(liga, mover = true) {
  D.tuneis = !liga ? null : ferramenta === 'obra' ? new Map(Sim.lugaresObra(e, qualObra).map(k => [k, { perto: true }])) : ferramenta !== 'tunel' ? Sim.lugaresPonte(e, ferramenta) : Sim.lugaresTunel(e); D.sujo = true; D.mini($('mini')); if (!liga || !mover) return;
  let melhor = -1, dist = 1e9;
  for (const [k, t] of D.tuneis) { const [x, y] = D.centro(k), d = Math.hypot(x - innerWidth / 2, y - innerHeight / 2) * (t.perto ? .5 : 1); if (d < dist) { dist = d; melhor = k; } }
  if (melhor >= 0) { const [x, y] = D.centro(melhor); if (x < 220 || y < 90 || x > innerWidth - 260 || y > innerHeight - 40) { D.focar(melhor); D.mini($('mini')); } }
}
function bocaPerto(k) {
  if (!D.tuneis || k < 0) return -1; if (D.tuneis.has(k)) return k;
  let m = -1, dist = ferramenta === 'obra' ? 12 : 2; for (const q of D.tuneis.keys()) { const d = Math.hypot(q % n - k % n, (q / n | 0) - (k / n | 0)); if (d < dist) { dist = d; m = q; } } return m;
}
// Arrastando, quem joga escolhe a saída: vale a linha reta mais próxima do dedo ou do mouse. Ponte e barca seguem sozinhas até a outra margem.
function saida(a, b) {
  const dx = b % n - a % n, dy = (b / n | 0) - (a / n | 0), horiz = Math.abs(dx) >= Math.abs(dy), d = horiz ? Math.abs(dx) : Math.abs(dy), p = horiz ? Math.sign(dx) : n * Math.sign(dy); if (d < 3) return -1;
  if (ferramenta === 'tunel') return a + p * d;
  let k = a + p; const fica = () => k >= 0 && k < n * n && (!horiz || (k / n | 0) === (a / n | 0)); if (!fica() || !e.ter.agua[k]) return a + p * d; while (fica() && e.ter.agua[k]) k += p; return fica() ? k : a + p * d;
}
// Obra: vale o clique exato; se ali não cabe, o lugar mais perto em volta, e por fim o ponto amarelo mais próximo.
function lugarObra(b) {
  const q = pertoQueServe(b, k => Sim.obra(e, qualObra, k, false).ok); return q < 0 ? bocaPerto(b) : q;
}
function pertoQueServe(b, serve) {
  if (b < 0 || serve(b)) return b; const x = b % n, y = b / n | 0;
  for (let d = 1; d <= 6; d++) { let m = -1, v = 1e9; for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== d || x + i < 0 || x + i >= n || y + j < 0 || y + j >= n) continue; const h = Math.hypot(i, j), k = b + j * n + i; if (h < v && serve(k)) { v = h; m = k; } } if (m >= 0) return m; }
  return -1;
}
// Sem arrastar, o túnel sai do ponto amarelo mais perto do mouse até a outra ponta.
function pontas(a, b) { if (ferramenta === 'obra') { const q = lugarObra(b); return q < 0 ? [b, b] : [q, q]; } if (ferramenta === 'mover') { if (!pega()) return [b, b]; const q = pertoQueServe(b, k => Sim.mover(e, levando, k, false).ok); return q < 0 ? [b, b] : [q, q]; } if (!passagem()) return [a, b]; const s = saida(a, b); if (s >= 0) return [a, s]; const q = bocaPerto(a); return q < 0 ? [a, b] : [q, D.tuneis.get(q).b]; }
document.querySelectorAll('.dem button').forEach(b => { b.onclick = () => escolher(b.dataset.z); });
function velocidade(v) { if (v) acum *= DUR[v] / DUR[velAntes]; vel = v; if (v) { velAntes = v; try { localStorage.setItem(CHAVE + ':vel', v); } catch (x) { /* sem memória no navegador: vale só agora */ } } document.querySelectorAll('[data-vel]').forEach(b => b.classList.toggle('on', +b.dataset.vel === v)); }
document.querySelectorAll('[data-vel]').forEach(b => { b.onclick = () => velocidade(+b.dataset.vel); });
// Serviços: mostra um de cada vez e a área do posto escolhido ou ainda na ponta do mouse. veio: camada de antes de pegar a ferramenta.
let veio = null;
function viagens() {
  $('viagens').hidden = D.camada !== 'transito'; if ($('viagens').hidden) return; const q = e.info.transito;
  $('resumoViagens').innerHTML = [['#1fae57', 'Rua livre', e.info.ruas - q.cheias - q.paradasRua], ['#f0b53a', 'Cheia', q.cheias], ['#d8392b', 'Parada', q.paradasRua], ['#9cc4e6', 'Casas com transporte', ''], ...(q.carros > 1.02 ? [['#8d99a6', 'Carros a mais por causa das avenidas', `+${Math.round((q.carros - 1) * 100)}%`]] : []), ...(q.lugares ? [['#12312f', 'Passageiros', `${fmt(q.passageiros)} de ${fmt(q.lugares)}`]] : [])].map(([c, t, v]) => `<span><i style="background:${c}"></i>${t}<b>${v}</b></span>`).join('');
  $('piorRua').disabled = q.pior < 0; $('verUniao').hidden = !Sim.univeis(e).length; const cheias = ruasCheias().length; $('alargaCheias').hidden = !cheias; $('alargaCheias').textContent = `Ruas cheias viram avenida (${fmt(cheias)})`;
}
// História: cor por época, tombados e a conta do turismo.
function historia() {
  $('historia').hidden = D.camada !== 'historia'; if ($('historia').hidden) return; const q = e.info.turismo, c = [0, 0, 0, 0]; for (let k = 0; k < n * n; k++) if (e.nivel[k]) c[e.era[k]]++;
  const linha = (cor, t, v) => `<span><i style="background:${cor}"></i>${t}<b>${v}</b></span>`;
  $('resumoHistoria').innerHTML = Sim.ERAS.map((a, i) => c[i] || Sim.eraAtual(e) >= i ? linha(['#8e5bb5', '#2f9c95', '#e08a3c', '#7d93a8'][i], `${a.nome}, ${a.ano}`, c[i]) : '').join('') + linha('#f4b230', 'Tombados', q.tombados)
    + `<p><b>${fmt(q.turistas)} turistas</b> este mês, +${fmt(e.info.contas.turismo)}. ${!q.leitos ? 'Falta hotel: marque Comércio perto da praia.' : q.quer > q.leitos ? `${fmt(q.quer - q.leitos)} não acharam vaga: faltam hotéis.` : `Sobram ${fmt(q.leitos - q.quer)} vagas nos hotéis: faltam atrações.`}</p>`;
  const a = Sim.antigos(e).length; $('proximoAntigo').disabled = !a; $('proximoAntigo').textContent = a ? `Ver prédio antigo sem proteção (${a})` : 'Nenhum prédio antigo sem proteção';
}
let vezAntigo = -1; $('proximoAntigo').onclick = () => { const l = Sim.antigos(e); if (!l.length) return; vezAntigo = (vezAntigo + 1) % l.length; escolher('ver'); camada('historia'); D.focar(l[vezAntigo]); inspecionar(l[vezAntigo]); };
$('piorRua').onclick = () => { D.focar(e.info.transito.pior); inspecionar(e.info.transito.pior); };
const moradoresDe = a => a ? [...a].reduce((s, k) => s + (e.zona[k] === 1 ? Sim.POP[e.nivel[k]] : 0), 0) : 0;
function servico(s) { D.servico = s; D.area = null; if (D.sel >= 0 && s) { const o = Sim.obraEm(e, D.sel); if (o && o.id === Sim.GRANDES[s]) D.area = Sim.areaDaObra(e, o.id, o.k); else if (e.serv[D.sel] === Sim.POSTOS[s]) D.area = Sim.areaToda(e, s, D.sel); } servicos(); D.sujo = true; }
function servicos() {
  $('servicos').hidden = D.camada !== 'povo'; if ($('servicos').hidden) return;
  document.querySelectorAll('[data-s]').forEach(b => b.classList.toggle('on', b.dataset.s === D.servico));
  const f = e.info, s = D.servico; let sim = 0, nao = 0; D.cobre = new Uint8Array(n * n); for (const c of s ? [s] : ['escola', 'saude', 'bombeiro']) for (const k of Sim.cobertura(e, c)) D.cobre[k]++; D.sujo = true; if (s) for (let k = 0; k < n * n; k++) if (e.zona[k] === 1 && e.nivel[k]) { const p = Sim.POP[e.nivel[k]]; if (f[s][k]) sim += p; else nao += p; }
  $('legServicos').style.gridTemplateColumns = s ? '1fr' : ''; $('legServicos').innerHTML = (s ? [['#4fa866', 'Atendidos', fmt(sim)], ['#c8322b', 'Sem atendimento', fmt(nao)], ['#a9dcb8', 'Área coberta, sem moradia', ''], ['#2b8fd6', 'Área deste posto', '']] : [['#4fa866', 'Tem os três', ''], ['#e9cf4a', 'Faltou um', ''], ['#ee8a3a', 'Faltaram dois', ''], ['#c8322b', 'Não tem nenhum', ''], ['#dfe6c8', 'Cor clara: área coberta, sem moradia', '']]).map(([c, t, v]) => `<span ${/clara/.test(t) ? 'class="toda"' : ''}><i style="background:${c}"></i>${t}<b>${v}</b></span>`).join('');
}
$('servicos').onclick = ev => { if (ev.target.dataset.s === undefined) return; if (servicoDe(ferramenta)) { if (ev.target.dataset.s) return escolher(ev.target.dataset.s); veio = null; escolher('ver'); } servico(ev.target.dataset.s); };
function camada(c) { D.camada = c; if (c !== 'povo') { D.servico = ''; D.area = null; } if (e) { servicos(); viagens(); historia(); } $('encostas').hidden = c !== 'encosta'; if (e) { encostas(); povo(); D.mini($('mini')); } D.sujo = true; document.querySelectorAll('[data-cam]').forEach(b => b.classList.toggle('on', b.dataset.cam === c)); }
document.querySelectorAll('[data-cam]').forEach(b => { b.onclick = () => { veio = null; if (servicoDe(ferramenta) || viaria(ferramenta) || ferramenta === 'tombar') escolher('ver'); camada(b.dataset.cam); }; });

// ---------- seleção e construção ----------
function casasDe(a, b) {
  const ax = a % n, ay = a / n | 0, bx = b % n, by = b / n | 0, r = [];
  if (passagem()) return Sim.casasTunel(e, a, b) || [a, b];
  if (ferramenta === 'obra') return Sim.quadra(n, b); if (ferramenta === 'mover') { const q = pega(); return q ? q.obra ? Sim.quadra(n, b) : [b] : (Sim.oQueMove(e, b) || { casas: [b] }).casas; }
  if (['usina', 'represa', 'praca', ...Object.keys(Sim.POSTOS), 'bonde', 'onibus', 'metro', 'brt'].includes(ferramenta)) return [b];
  if (ferramenta === 'rua' || ferramenta === 'avenida') {
    const passo = (p, q) => Math.sign(q - p) || 1, horiz = Math.abs(bx - ax) >= Math.abs(by - ay);
    if (horiz) { for (let x = ax; x !== bx; x += passo(ax, bx)) r.push(ay * n + x); for (let y = ay; ; y += passo(ay, by)) { r.push(y * n + bx); if (y === by) break; } }
    else { for (let y = ay; y !== by; y += passo(ay, by)) r.push(y * n + ax); for (let x = ax; ; x += passo(ax, bx)) { r.push(by * n + x); if (x === bx) break; } }
    return r;
  }
  for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) r.push(y * n + x);
  return r;
}
const uniao = (tipos, barcas) => { const l = Sim.LINHAS.slice(1).map((L, i) => [L.nome, tipos[i + 1]]).concat([['Barca', barcas]]).filter(q => q[1]).map(q => `${q[0]} (${q[1]})`); return l.length ? l.join(' + ') : 'nenhuma parada'; };
// Demolir uma ponta derruba a Ponte Rio-Niterói inteira: só com dois cliques.
let certaNit = 0; const pontaNit = l => ferramenta === 'demolir' && l.some(k => !e.ponto[k] && e.tuneis.some(u => u.p === 3 && (u.a === k || u.b === k)));
const avisoNit = () => Date.now() - certaNit < 6000 ? `Clique de novo para demolir a Ponte Rio-Niterói. O dinheiro não volta` : 'Aqui começa a Ponte Rio-Niterói: demolir derruba a ponte inteira';
function prever(a, b) {
  [a, b] = pontas(a, b); D.par = passagem() && a !== b ? [a, b] : null;
  if (passagem() && a === b) { D.previa = null; D.sujo = true; return dica(ferramenta === 'tunel' ? 'Clique num ponto amarelo ou arraste da entrada até a saída' : D.tuneis.size ? 'Clique num ponto amarelo' : ferramenta !== 'tunel' ? 'Nenhuma travessia entre bairros abertos: abra um bairro do outro lado da água' : 'Não achei lugar para túnel'); }
  const L = casasDe(a, b), ok = new Set(); let custo = 0, motivo = '';
  if (passagem()) { const r = Sim[ferramenta](e, a, b, false); custo = r.custo; motivo = r.motivo; if (r.ok) L.forEach(k => ok.add(k)); }
  else if (ferramenta === 'mover') {
    const q = pega(), alvo = q || Sim.oQueMove(e, b), r = q ? Sim.mover(e, levando, b, false) : { ok: !!alvo }; D.previa = { set: new Set(L), ok: new Set(r.ok ? L : []) }; D.sujo = true;
    return dica(!q ? alvo ? `${nomeMove(alvo)}: clique para pegar. Mover custa ${precoMove(alvo)}` : 'Clique na obra ou no serviço que quer mudar de lugar' : r.ok ? `Pôr ${nomeMove(q)} aqui: ${fmt(r.custo)}${r.predios ? `, já com ${r.predios} ${r.predios > 1 ? 'prédios desapropriados' : 'prédio desapropriado'}` : ''}` : r.custo ? `Falta dinheiro: aqui custa ${fmt(r.custo)}` : r.motivo, q ? !r.ok : !alvo);
  }
  else if (ferramenta === 'aplainar') { const r = Sim.aplainar(e, a, b, false); D.previa = { set: new Set(L), ok: new Set(r.ok ? r.lista : []) }; D.sujo = true; return dica(r.ok ? `${fmt(r.casas)} ${r.casas > 1 ? 'casas' : 'casa'} a ${r.nivel} m de altura: ${fmt(r.custo)}${r.fora ? `. ${fmt(r.fora)} ${r.fora > 1 ? 'ficam como estão' : 'fica como está'} (água, pedra, prédio ou bairro fechado)` : ''}` : r.custo ? `${r.motivo}: custa ${fmt(r.custo)}` : r.motivo, !r.ok); }
  else if (ferramenta === 'obra') { const r = Sim.obra(e, qualObra, b, false), o = obraDe(qualObra); D.previa = { set: new Set(L), ok: new Set(r.ok ? L : []) }; const grande = servicoDe('obra'); D.area = grande && r.ok ? Sim.areaDaObra(e, qualObra, b) : null; D.sujo = true; return dica(r.ok ? `${o.nome}: ${fmt(r.custo)}${grande ? ` · atende ${fmt(moradoresDe(D.area))} moradores (em azul)` : ''}${r.predios ? `, já com ${r.predios} ${r.predios > 1 ? 'prédios desapropriados' : 'prédio desapropriado'}` : ''}${r.une ? ` · une ${uniao(r.une.tipos, r.une.barcas)}` : ''}` : !D.tuneis.size ? semLugar(o) : r.custo ? `Falta dinheiro: aqui custa ${fmt(r.custo)}` : `Aqui não cabe: ${r.motivo.toLowerCase()}. Vá para perto de um ponto amarelo`, !r.ok); }
  else for (const k of L) { const r = Sim.agir(e, ferramenta, k, false); if (r.ok) { ok.add(k); custo += r.custo; } else motivo = motivo || r.motivo; }
  D.previa = { set: new Set(L), ok }; D.sujo = true; if (Sim.POSTOS[ferramenta]) D.area = ok.size ? Sim.areaToda(e, ferramenta, b) : null;
  let txt = ok.size ? `${fmt(custo)}` : motivo || '';
  if (passagem()) { if (ok.size) txt = `${naAgua('Ponte', 'Barca', 'Túnel')} de ${L.length} casas: ${fmt(custo)}. Clique para ${naAgua('construir', 'criar a linha', 'furar')}`; else if (motivo === 'Falta dinheiro') txt = `Falta dinheiro: ${naAgua('esta ponte', 'esta barca', 'este túnel')} custa ${fmt(custo)}`; }
  if (ferramenta === 'represa' && ok.size) txt += ` · água para ${fmt(Sim.matasPerto(e, b) * Sim.aguaPorMata(e))}`;
  if (Sim.POSTOS[ferramenta] && ok.size) txt += temRua(b) ? ` · atende ${fmt([...D.area].reduce((s, k) => s + (e.zona[k] === 1 ? Sim.POP[e.nivel[k]] : 0), 0))} moradores (em azul)` : ' · sem rua a até 2 casas: não vai atender ninguém';
  if (Sim.PONTOS[ferramenta]) {
    const tipo = Sim.PONTOS[ferramenta], L = Sim.LINHAS[tipo]; D.area = ok.size ? aPe(b, L.anda) : null;
    if (ok.size) { const d = Transito.vizinha(e, tipo, b); txt += ` · ${fmt([...D.area].reduce((s, k) => s + (e.zona[k] === 1 ? Sim.POP[e.nivel[k]] : 0), 0))} moradores a pé (em azul) · ` + (d >= 0 ? `liga com a parada a ${d} casas` : Sim.contaPontos(e, tipo) ? `longe das outras: faça a até ${L.passo} casas` : `primeira parada: faça outra a até ${L.passo} casas`); }
  }
  if (ok.size && custo > e.caixa) txt += ' · o dinheiro não dá para tudo';
  if (ok.size && pontaNit(L)) return dica(avisoNit(), true);
  dica(txt, !ok.size);
}
// Quadras a até `longe` casas de rua da parada.
function aPe(k, longe) { const d = new Map([[k, 0]]), r = new Set(); for (const [q, v] of d) if (v < longe) for (const i of Sim.viz4(n, q)) if (e.rua[i] && !d.has(i)) d.set(i, v + 1); for (let q = 0; q < n * n; q++) if (e.zona[q] && d.has(e.info.acesso[q])) r.add(q); return r; }
function temRua(k) { for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const X = k % n + x, Y = (k / n | 0) + y; if (Math.abs(x) + Math.abs(y) <= 2 && X >= 0 && Y >= 0 && X < n && Y < n && e.rua[Y * n + X]) return true; } return false; }
// ---------- desfazer: só a última ação ----------
let volta = null;
function fazendo(nome, f) { const a = Desfazer.foto(e), r = f(), q = Desfazer.guarda(e, a, nome); if (q) { q.hora = Date.now(); volta = q; } botaoVolta(); return r; }
const podeVoltar = () => !!volta && volta.e === e && !e.fim && (Desfazer.vale(e, volta) || Date.now() - volta.hora < 30000);      // na velocidade máxima, um ano passa em 3 segundos
function botaoVolta() { const ok = podeVoltar(), t = ok ? `↶ Desfazer: ${volta.nome}` : ''; if (volta && !ok) volta = null; $('desfaz').hidden = !ok; if ($('desfaz').textContent !== t) $('desfaz').textContent = t; }
function desfazer() {
  if (!podeVoltar() || janela()) return; const q = volta, din = q.contas[0][1]; volta = null; largarPendente(); Desfazer.desfaz(e, q); D.cidade(e); D.sel = -1; D.area = null; plantio(-1); if (passagem()) lugares(true, false);
  guardar(true); painel(); mostrarInfo(); botaoVolta(); Som.tocar('demolir'); mouse = [innerWidth / 2, innerHeight - 120]; dica(`Desfeito: ${q.nome}${din > 0 ? `. Voltaram ${fmt(din)} para o caixa` : ''}`); setTimeout(() => dica(''), 2500);
}
$('desfaz').onclick = () => { if (!duplo()) desfazer(); };
const nomeAcao = () => ferramenta === 'obra' ? obraDe(qualObra).nome : (F.find(q => q && q[0] === ferramenta) || [0, 'Obra'])[1];
const construir = (a, b) => fazendo(nomeAcao(), () => erguer(a, b));
// Obra que pode se repetir continua na mão: é só clicar no próximo lugar. As outras mostram o que fazem.
function obraFeita(k) {
  const o = obraDe(qualObra), p = Sim.podeObra(e, o.id); horaObra = Date.now(); guardar(true); if (!o.varias) { escolher('ver'); D.focar(k); dica(''); return inspecionar(k); }
  const q = e.obras.filter(x => x.id === o.id).length, conta = `${o.nome} pronta! ${q} na cidade`.replace('pronta', /^(Univ|Cent.*pol|Bibl)/.test(o.nome) ? 'pronta' : 'pronto'); if (p.ok) lugares(true, false); const mais = p.ok && D.tuneis.size; if (!mais) { escolher('ver'); D.sel = -1; }
  const t = mais ? `${conta}. Clique de novo para fazer mais, ou em Olhar para parar` : `${conta}. ${p.ok ? 'Não há outro lugar livre' : p.motivo + ' para mais'}`; dica(t); setTimeout(() => { if ($('dica').textContent === t) dica(''); }, 4000);
}
let horaObra = 0;
function mudar(b) {
  const q = pega(); if (!q) { const ok = pegar(b); Som.tocar(ok ? 'clique' : 'nao'); dica(ok ? `${nomeMove(Sim.oQueMove(e, b))} na mão: agora clique no lugar novo` : 'Aqui não há obra nem serviço para mover', !ok); return 0; }
  if (Date.now() - horaPega < 500) return 0; const r = Sim.mover(e, levando, b, true); Som.tocar(r.ok ? 'construir' : 'nao'); if (!r.ok) { dica(r.motivo, true); return 0; }
  levando = -1; D.sel = -1; D.area = null; D.sujo = true; guardar(true); painel(); const t = `${nomeMove(q)} no lugar novo. Clique em outra para mover, ou em Olhar para parar`; dica(t); setTimeout(() => { if ($('dica').textContent === t) dica(''); }, 4000); return 1;
}
function erguer(a, b) {
  if (ferramenta === 'obra' && Date.now() - horaObra < 500) return 0;   // clique duplo não faz duas
  [a, b] = pontas(a, b); if (passagem() && a === b) return 0;
  if (ferramenta === 'mover') return mudar(b);
  if (pontaNit(casasDe(a, b))) { if (duplo()) return 0; if (Date.now() - certaNit >= 6000) { certaNit = Date.now(); Som.tocar('aviso'); dica(avisoNit(), true); return 0; } certaNit = 0; }
  let feitas = 0, motivo = '';
  if (passagem()) { const r = Sim[ferramenta](e, a, b, true); feitas = r.ok ? 1 : 0; motivo = r.motivo; }
  else if (ferramenta === 'aplainar') { const alto = Math.max(...casasDe(a, b).map(k => e.ter.alt[k] + e.ter.incl[k])) + 5, r = Sim.aplainar(e, a, b, true); feitas = r.ok ? 1 : 0; motivo = r.motivo; if (r.ok) D.relevo(e, a, b, alto); }
  else if (ferramenta === 'obra') { const r = Sim.obra(e, qualObra, b, true); feitas = r.ok ? 1 : 0; motivo = r.motivo; }
  else for (const k of casasDe(a, b)) { const r = Sim.agir(e, ferramenta, k, true); if (r.ok) feitas++; else motivo = r.motivo; }
  Sim.recalcular(e); D.sujo = true; if (ferramenta === 'obra' && feitas) obraFeita(b); if (passagem()) { D.par = null; if (feitas && ferramenta === 'rioniteroi') { escolher('ver'); guardar(true); dica('Ponte Rio-Niterói pronta! Agora ligue uma rua em cada margem'); return painel(); } lugares(true, false); if (feitas) dica(naAgua('Ponte pronta! Agora ligue uma rua em cada margem', 'Barca pronta! Agora ligue uma rua em cada estação', 'Túnel pronto! Agora ligue uma rua em cada boca')); }
  if (origemPlantio >= 0) plantio(origemPlantio);
  Som.tocar(!feitas ? 'nao' : ferramenta === 'demolir' ? 'demolir' : 'construir'); painel(); if (!feitas && motivo) dica(motivo, true); return feitas;
}
function dica(t, ruim) { const d = $('dica'); d.hidden = !t; if (!t) return; d.textContent = t; d.className = ruim ? 'nao' : ''; if (toque) { const l = d.offsetWidth; d.style.left = Math.max(6, Math.min(innerWidth - l - 6, mouse[0] - l / 2)) + 'px'; d.style.top = Math.max(4, mouse[1] - 92) + 'px'; } else { d.style.left = Math.min(innerWidth - 300, mouse[0] + 18) + 'px'; d.style.top = Math.max(4, mouse[1] - 12) + 'px'; } }

const cena = $('cena');
cena.addEventListener('pointerdown', ev => {
  cena.setPointerCapture(ev.pointerId); mouse = [ev.clientX, ev.clientY];
  if (ev.pointerType === 'touch') {
    modoToque(); if (ev.isPrimary) { dedos.clear(); pinca = null; }      // primeiro dedo na tela: esquece dedo que sumiu sem avisar
    dedos.set(ev.pointerId, mouse); if (dedos.size === 2) { arrasto = null; if (!pendente) { D.previa = null; D.par = null; } dica(''); D.sujo = true; pinca = medePinca(); } if (dedos.size > 1 || pinca) return;
  }
  if (pendente && !pendente.plano && !pendente.via) largarPendente();      // olhar o mapa não desfaz a sugestão de ligação nem a avenida
  if (ev.button === 0 && ferramenta !== 'ver') { const k = D.achar(...mouse); if (k >= 0) { arrasto = { tipo: 'obra', a: k, b: k }; prever(k, k); } }
  else arrasto = { tipo: 'mover', x: ev.clientX, y: ev.clientY, andou: 0, botao: ev.button };
});
cena.addEventListener('pointermove', ev => {
  mouse = [ev.clientX, ev.clientY];
  if (ev.pointerType === 'touch') {
    if (!dedos.has(ev.pointerId)) return; dedos.set(ev.pointerId, mouse);
    if (pinca) { if (dedos.size < 2) return; const q = medePinca(), r = q.d / pinca.d; D.cx -= q.x - pinca.x; D.cy -= q.y - pinca.y; D.sujo = true; if (r > 1.28 || r < .78) { D.zoom(r > 1 ? 1 : -1, q.x, q.y); pinca = q; } else { pinca.x = q.x; pinca.y = q.y; } return; }
    if (!arrasto) return;
  }
  if (arrasto && arrasto.tipo === 'mover') { const dx = ev.clientX - arrasto.x, dy = ev.clientY - arrasto.y; arrasto.andou += Math.abs(dx) + Math.abs(dy); D.cx -= dx; D.cy -= dy; arrasto.x = ev.clientX; arrasto.y = ev.clientY; D.sujo = true; return; }
  if (ferramenta === 'ver' || pendente) return;
  const k = D.achar(...mouse);
  if (k < 0) { if (!arrasto) { D.previa = null; D.sujo = true; dica(''); } return; }
  if (arrasto) arrasto.b = k; prever(arrasto ? arrasto.a : k, k);
});
cena.addEventListener('pointerup', ev => {
  dedos.delete(ev.pointerId); if (pinca) { if (!dedos.size) pinca = null; return; }
  const a = arrasto; arrasto = null; if (!a) return;
  if (a.tipo === 'obra' && (ferramenta === 'aplainar' || ev.pointerType === 'touch' && (UMA.includes(ferramenta) || ferramenta === 'mover' && pega()))) pedirConfirma(a.a, a.b);
  else if (a.tipo === 'obra') { construir(a.a, a.b); D.previa = null; if (ev.pointerType === 'touch' && !(ferramenta === 'mover' && levando >= 0)) { D.area = null; setTimeout(() => dica(''), $('dica').classList.contains('nao') ? 2500 : 300); } }
  else if (a.andou < (ev.pointerType === 'touch' ? 14 : 6)) { if (a.botao === 2) { escolher('ver'); dica(''); } else inspecionar(D.achar(...mouse)); }
});
cena.addEventListener('pointercancel', ev => { dedos.delete(ev.pointerId); if (!dedos.size) pinca = null; arrasto = null; D.previa = null; D.sujo = true; });
cena.addEventListener('pointerleave', ev => { if (!arrasto && ev.pointerType !== 'touch') { D.previa = null; D.sujo = true; dica(''); } });
cena.addEventListener('contextmenu', ev => ev.preventDefault());
let roda = 0;
cena.addEventListener('wheel', ev => { ev.preventDefault(); roda += ev.deltaY; if (Math.abs(roda) >= 60) { D.zoom(roda < 0 ? 1 : -1, ev.clientX, ev.clientY); roda = 0; } }, { passive: false });
$('mais').onclick = () => D.zoom(1); $('menos').onclick = () => D.zoom(-1); $('giraE').onclick = () => D.girar(-1); $('giraD').onclick = () => D.girar(1);
// Mapa grande: clicar no nome vai ao meio do bairro; clicar no mapa vai ao ponto.
let etiquetas = []; const abreMapao = () => { teclas.clear(); $('mapao').showModal(); etiquetas = D.mapao($('grande')); };
$('ampliar').onclick = abreMapao;
$('grande').onclick = ev => {
  const r = ev.target.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height, L = ev.target.width, q = etiquetas.find(p => Math.abs(p.x - x * L) <= p.l / 2 && Math.abs(p.y - y * L) <= p.a / 2 * 1.2), k = Math.max(0, Math.min(n - 1, y * n | 0)) * n + Math.max(0, Math.min(n - 1, x * n | 0));
  $('mapao').close(); if (D.zi < 1) D.zi = 1; D.focar(q ? e.ter.meio[q.r] : k); D.mini($('mini')); const b = q ? q.r : e.ter.agua[k] ? -1 : e.ter.regiao[k]; if (b >= 0) dica(Sim.BAIRROS[b].nome);
};
$('mini').onclick = ev => { const r = ev.target.getBoundingClientRect(); D.focar(Math.min(n - 1, (ev.clientY - r.top) / r.height * n | 0) * n + Math.min(n - 1, (ev.clientX - r.left) / r.width * n | 0)); };
let ultimoCaro = 0; const duplo = () => { const t = Date.now(), r = t - ultimoCaro < 500; ultimoCaro = t; return r; };      // clique duplo não vale por dois nas decisões caras
const teclas = new Set(), janela = () => !!document.querySelector('dialog[open]');      // qualquer janela aberta para o tempo e as teclas
addEventListener('keydown', ev => {
  if (janela() || ev.target.tagName === 'INPUT') return; const k = ev.key.toLowerCase();
  if ((ev.ctrlKey || ev.metaKey) && k === 'z') { ev.preventDefault(); if (!ev.repeat) desfazer(); return; } if (ev.ctrlKey || ev.metaKey) return;
  if (k === ' ') { ev.preventDefault(); velocidade(vel ? 0 : velAntes); } else if (k >= '1' && k <= '5') velocidade(+k); else if (k === 'escape') { escolher('ver'); dica(''); } else if (k === 'm') { Som.ligar(!Som.ligado); botaoSom(); dica(Som.ligado ? 'Som ligado' : 'Som desligado'); setTimeout(() => dica(''), 1200); } else if (k === 'q') D.girar(-1); else if (k === 'e') D.girar(1);
  else if (k === '+' || k === '=') D.zoom(1); else if (k === '-') D.zoom(-1); else if (ev.key.startsWith('Arrow') || 'wasd'.includes(k)) teclas.add(k);
});
addEventListener('keyup', ev => teclas.delete(ev.key.toLowerCase())); addEventListener('blur', () => teclas.clear());
addEventListener('resize', D.medir);

// ---------- encostas ----------
let vez = -1;
function encostas() {
  if ($('encostas').hidden) return; const l = Sim.riscos(e), q = [l.filter(x => x.trinca).length, l.filter(x => !x.trinca && x.r >= Sim.PERIGO).length, l.filter(x => !x.trinca && x.r < Sim.PERIGO).length];
  $('resumoEncostas').innerHTML = [['#8e1020', 'Rachadas', q[0]], ['#d8392b', 'Em perigo', q[1]], ['#f0b53a', 'Atenção', q[2]], ['#4fa866', 'Firmes', ''], ['#4f7f9e', 'Com contenção', '']].map(([c, t, v]) => `<span><i style="background:${c}"></i>${t}<b>${v}</b></span>`).join('');
  const custo = l.length * Sim.CUSTO.contencao; $('proxima').disabled = $('protegerTodas').disabled = !l.length;
  $('protegerTodas').textContent = l.length ? `Proteger todas: ${fmt(custo)}, mais ${fmt(l.length * Sim.NIVEIS[e.dif].gasto)}/mês` : 'Nenhuma em risco';
}
$('proxima').onclick = () => { const l = Sim.riscos(e); if (!l.length) return; vez = (vez + 1) % l.length; escolher('ver'); D.focar(l[vez].k); inspecionar(l[vez].k); };
$('protegerTodas').onclick = () => { let falta = 0; fazendo('Contenção', () => { for (const q of Sim.riscos(e)) if (!Sim.agir(e, 'contencao', q.k, true).ok) falta++; }); Sim.recalcular(e); D.sujo = true; if (origemPlantio >= 0) plantio(origemPlantio); painel(); if (falta) dica(`O dinheiro não deu para ${falta}`, true); };
const cabeRua = k => Transito.capRua(e, e.rua[k] || 1) * (e.info.transito.larga.get(k) || 1);
let certaUniao = { k: -1, t: 0 }; const certo = () => certaUniao.k === D.sel && Date.now() - certaUniao.t < 6000;
function unirAqui(b) {       // cara: pede um segundo clique
  if (duplo()) return; if (!certo()) { certaUniao = { k: D.sel, t: Date.now() }; b.textContent = 'Clique de novo para unir'; return; } certaUniao.k = -1;
  const r = fazendo('Unir pontes', () => Sim.unir(e, D.sel, true)); Sim.recalcular(e); D.sujo = true; if (r.ok) guardar(true); Som.tocar(r.ok ? 'obra' : 'nao'); painel(); mostrarInfo();
}
$('verUniao').onclick = () => { const l = Sim.univeis(e); if (!l.length) return; vezUniao = (vezUniao + 1) % l.length; escolher('ver'); D.focar(l[vezUniao]); inspecionar(l[vezUniao]); }; let vezUniao = -1;
$('info').onclick = ev => { if (ev.target.id === 'moveAqui') { const k = D.sel, q = Sim.oQueMove(e, k); if (!q) return; escolher('mover'); pegar(k); horaPega = 0; mouse = [innerWidth / 2 - 150, innerHeight / 2]; return dica(`${nomeMove(q)} na mão: agora clique no lugar novo`); } if (ev.target.id === 'viraAvenida') return verAvenida(Sim.viaInteira(e, D.sel), 'Esta rua'); if (ev.target.id === 'unePontes') return unirAqui(ev.target); if (ev.target.id === 'demoleObra') { if (duplo()) return; if (ev.target.dataset.certo) { fazendo('Demolir', () => Sim.demolirObra(e, D.sel)); D.sel = -1; D.sujo = true; painel(); mostrarInfo(); } else { ev.target.dataset.certo = 1; ev.target.textContent = 'Clique de novo: o dinheiro não volta'; } return; } if (ev.target.dataset.abrir) return abrirBairro(+ev.target.dataset.abrir); if (ev.target.id === 'tombaAqui') { const r = e.tombo[D.sel] ? { ok: Sim.destombar(e, D.sel) } : Sim.agir(e, 'tombar', D.sel, true); if (!r.ok) return dica(r.motivo, true); Sim.recalcular(e); D.sujo = true; Som.tocar('construir'); return painel(); } if (ev.target.id !== 'muroAqui') return; const r = Sim.agir(e, 'contencao', D.sel, true); if (!r.ok) return dica(r.motivo, true); Sim.recalcular(e); plantio(D.sel); painel(); };

// ---------- voz do povo ----------
function povo() {
  const p = e.info.povo; $('povo').hidden = p.nota === null || ['encosta', 'povo', 'transito', 'historia'].includes(D.camada); if ($('povo').hidden) return;
  $('povo').innerHTML = `<header><b>Voz do povo</b><strong class="${p.nota >= 70 ? 'bom' : p.nota >= 45 ? 'meio' : 'mau'}" title="Nota de 0 a 100. Acima de 60 atrai morador; abaixo, espanta">${p.nota}</strong></header>`
    + (p.queixas.slice(0, 3).map(q => `<button data-k="${q.k}" ${q.k < 0 ? 'data-pref="1"' : ''}>${q.texto}<em>${q.id === 'imposto' ? e.imposto + '%' : q.id === 'emprego' ? '' : q.id === 'encosta' ? 'ver' : Math.round(q.parte * 100) + '%'}</em></button>`).join('') || '<p>Ninguém reclama de nada.</p>');
}
$('povo').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; if (+b.dataset.k >= 0) { escolher('ver'); D.focar(+b.dataset.k); inspecionar(+b.dataset.k); } else if (/Imposto/.test(b.textContent)) $('bPref').click(); else escolher(e.info.dem.c > e.info.dem.i ? 'com' : 'ind'); };
function programas() {
  $('programas').innerHTML = Sim.PROGRAMAS.map((p, i) => `<label class="item"><input type="checkbox" data-p="${i}" ${(e.programas >> i) & 1 ? 'checked' : ''}><span><b>${p.nome}</b>${p.bom}.${p.ruim ? ` <i>${p.ruim}.</i>` : ''}</span><em>${fmt(Sim.custoPrograma(e, i))}/mês</em></label>`).join('');
}
// Quanto a venda rende por mês; desligada, quanto renderia.
function venda(id, q) {
  const c = e.info.contas, liga = Sim.temFronteira(e) && (e.acordos >> Sim.ACORDOS.findIndex(a => a.id === id)) & 1, sobra = Math.max(0, q.cap - q.uso), v = fmt(id === 'vendeLuz' ? c.sobraLuz : c.sobraAgua);
  return sobra < 1 ? `${liga ? '+' : ''}0 (não sobra nada para vender)` : liga ? `+${v} (sobram ${fmt(sobra)})` : `0 (renderia ${v}: ligue em Acordos, abaixo)`;
}
function acordos() {
  const pode = Sim.temFronteira(e), c = e.info.contas;
  const ganho = id => id === 'vendeLuz' || id === 'vendeAgua' ? ` <b class="ganho">${(e.acordos >> Sim.ACORDOS.findIndex(a => a.id === id)) & 1 && pode ? 'Rende hoje' : 'Renderia hoje'} ${fmt(id === 'vendeLuz' ? c.sobraLuz : c.sobraAgua)} por mês.</b>` : '';
  $('acordos').innerHTML = (pode ? '' : `<p class="nota">Abra a Baixada, a Pavuna ou São Gonçalo, na borda do mapa, para negociar com as cidades vizinhas.</p>`) + Sim.ACORDOS.map((p, i) => `<label class="item"><input type="checkbox" data-a="${i}" ${(e.acordos >> i) & 1 ? 'checked' : ''} ${pode ? '' : 'disabled'}><span><b>${p.nome}</b>${p.bom}.${ganho(p.id)}${p.ruim ? ` <i>${p.ruim}.</i>` : ''}</span></label>`).join('');
}
$('acordos').onchange = ev => { if (ev.target.dataset.a === undefined) return; Sim.fazerAcordo(e, +ev.target.dataset.a, ev.target.checked); D.sujo = true; contas(); acordos(); painel(); };
$('programas').onchange = ev => { if (ev.target.dataset.p === undefined) return; Sim.programa(e, +ev.target.dataset.p, ev.target.checked); D.sujo = true; contas(); painel(); };

// ---------- grandes obras ----------
let qualObra = '';
const obraDe = id => Sim.OBRAS.find(o => o.id === id), semLugar = o => `Nenhum lugar livre para ${o.nome}. ${o.rua ? 'Precisa de 3 x 3 casas planas ao lado de uma rua: abra uma rua num terreno livre ou compre outro bairro' : o.onde}`;
function listaObras() {
  escolher('ver'); const g = Object.values(Sim.GRANDES), i1 = g[0], i2 = Sim.OBRAS.find(o => !g.includes(o.id)).id; $('listaObras').innerHTML = [...g.map(obraDe), ...Sim.OBRAS.filter(o => !g.includes(o.id))].map(o => { const p = Sim.podeObra(e, o.id), q = e.obras.filter(x => x.id === o.id).length, feita = q > 0;
    return (o.id === i1 ? '<h3>Serviços grandes: atendem até 40 casas de rua, contra 18 do posto comum</h3>' : o.id === i2 ? '<h3>Marcos da cidade</h3>' : '') + `<div class="obra ${feita ? 'ok' : ''}"><img src="arte/obra-${o.id}${o.id === 'terminal' ? '-2' : o.eras ? Sim.ano(e) < 1950 ? '-0' : '-1' : ''}.webp" alt="" loading="lazy"><div><b>${o.nome}${q > 1 || q && o.varias ? ` (${q} na cidade)` : ''}</b><p>${o.efeito}.</p><p class="nota">${o.onde}. Custa ${fmt(o.manut * Sim.NIVEIS[e.dif].gasto)} por mês.</p>${feita ? `<button class="bt" data-ver="${o.id}">${q > 1 ? 'Ver a próxima no mapa' : 'Ver no mapa'}</button> ` : ''}${feita && !o.varias ? '' : `<button class="bt ${p.ok ? 'forte' : ''}" data-obra="${o.id}" ${p.ok ? '' : 'disabled'}>${feita ? 'Fazer mais uma' : 'Escolher o lugar'}: ${fmt(o.custo)}</button>${p.ok ? '' : `<span class="nota">${p.motivo}</span>`}`}</div></div>`; }).join('');
  const o = Sim.TRAVESSIA, p = Sim.podeTravessia(e), q = Sim.travessias(e).length, feita = q > 0, preco = fmt(Sim.precoTravessia(e)); $('listaObras').innerHTML += `<div class="obra ${feita ? 'ok' : ''}"><img src="arte/obra-${o.id}.webp" alt="" loading="lazy"><div><b>${o.nome}${q > 1 ? ` (${q} na cidade)` : ''}</b><p>${o.efeito}.</p><p class="nota">${o.onde}. Custa ${fmt(o.manut * Sim.NIVEIS[e.dif].gasto)} por mês. Cada nova ponte custa o dobro da anterior.</p>${feita ? `<button class="bt" data-verponte="1">${q > 1 ? 'Ver a próxima no mapa' : 'Ver no mapa'}</button> ` : ''}<button class="bt ${p.ok ? 'forte' : ''}" data-ponte="1" ${p.ok ? '' : 'disabled'}>${feita ? 'Fazer mais uma' : 'Escolher o lugar'}: ${preco}</button>${p.ok ? '' : `<span class="nota">${p.motivo}</span>`}</div></div>`;
  teclas.clear(); $('obras').showModal(); $('obras').scrollTop = 0;
}
$('listaObras').onclick = ev => {
  const d = ev.target.dataset; if (d.ponte) { $('obras').close(); escolher('rioniteroi'); mouse = [innerWidth / 2 - 150, innerHeight / 2]; return dica(D.tuneis.size ? 'Ponte Rio-Niterói: clique num ponto amarelo na beira da baía' : 'Nenhum lugar livre: a beira da baía está ocupada ou o bairro da outra margem está fechado', !D.tuneis.size); } if (d.verponte) { const l = Sim.travessias(e), k = l[(l.findIndex(u => u.a === D.sel) + 1) % l.length].a; $('obras').close(); D.focar(k); return inspecionar(k); } if (d.ver) { const l = e.obras.filter(o => o.id === d.ver), k = l[(l.findIndex(o => o.k === D.sel) + 1) % l.length].k; $('obras').close(); D.focar(k); inspecionar(k); }
  if (d.obra) { $('obras').close(); qualObra = d.obra; escolher('obra'); mouse = [innerWidth / 2 - 150, innerHeight / 2]; dica(D.tuneis.size ? `${obraDe(qualObra).nome}: clique onde quer fazer. Os pontos amarelos são bons lugares` : semLugar(obraDe(qualObra)), !D.tuneis.size); }
};
// ---------- alerta: a cidade está comprando energia ou água ----------
let compraAntes = '', textoCompra = '';
function alertaCompra() {
  const c = e.info.contas, l = [['luz', 'energia', c.compraLuz, 'Faça mais usinas'], ['agua', 'água', c.compraAgua, 'Faça mais represas']].filter(q => q[2] > 0), ids = l.map(q => q[0]).join();
  const t = l.map(([id, nome, v, faca]) => `<button data-compra="${id}"><b>Comprando ${nome}: ${v < 1 ? 'menos de 1' : fmt(v)} por mês</b>${faca}. Clique para ver onde</button>`).join(''); if (t !== textoCompra) { textoCompra = t; $('comprando').innerHTML = t; $('comprando').hidden = !t; }
  if (l.some(q => !compraAntes.includes(q[0]))) Som.tocar('aviso'); compraAntes = ids;
}
$('comprando').onclick = ev => { const b = ev.target.closest('[data-compra]'); if (!b) return; const q = e.info[b.dataset.compra === 'luz' ? 'eLuz' : 'eAgua'].fora, k = [...q].find(x => e.nivel[x]) ?? [...q][0]; escolher('ver'); camada(b.dataset.compra); if (k !== undefined) { D.focar(k); D.mini($('mini')); } D.sujo = true; };
// ---------- acontecimentos ----------
function acontecimento() {
  if (janela()) return; const q = e.evento, a = Sim.ACONTECE[q.id], pobre = e.caixa < q.custo; escolher('ver'); dica('');
  $('evTitulo').textContent = a.nome; $('evTexto').textContent = a.texto;
  $('evContas').innerHTML = [[a.agir, `${a.bom}`], ['Deixar passar', a.ruim], ['Custo para agir', fmt(q.custo)], ['Você tem', fmt(e.caixa)]].map(l => `<tr><td>${l[0]}</td><td>${l[1]}</td></tr>`).join('');
  Som.tocar('aviso'); $('agir').textContent = pobre ? 'Falta dinheiro para agir' : `${a.agir}: ${fmt(q.custo)}`; $('agir').disabled = pobre; teclas.clear(); $('evento').showModal();
}
function decidir(age) { Sim.decidir(e, age); $('evento').close(); D.sujo = true; guardar(true); painel(); }
$('agir').onclick = () => decidir(true); $('passar').onclick = () => decidir(false); $('evento').addEventListener('cancel', ev => ev.preventDefault());
const EFEITOS = { ressaca: 'A ressaca chega em', seca: 'Seca até', secaLeve: 'Seca, com carros-pipa, até', festa: 'Carnaval até', greve: 'Transportes em greve até', empresa: 'Empresa nova rende até' };
// ---------- ligar dois bairros ----------
let planosAgora = [];
const V = Ligar.VOLUMES; $('ligaV').max = V.length - 1;
function abrirLigar() {
  const pop = Sim.BAIRROS.map((b, r) => [r, Sim.temBairro(e, r) ? Sim.perfilBairro(e, r).total : -1]).filter(q => q[1] >= 0).sort((a, b) => b[1] - a[1]); if (pop.length < 2) { const d = document.querySelector('dialog[open]'); if (d) d.close(); return dica('Abra mais um bairro antes: botão Bairros, no alto', true); }
  for (const q of ['bairros']) if ($(q).open) $(q).close(); const l = pop.map(q => q[0]), antes = [+$('ligaA').value, +$('ligaB').value], valem = antes[0] !== antes[1] && antes.every(r => l.includes(r)), nome = r => Sim.BAIRROS[r].nome;
  for (const id of ['ligaA', 'ligaB']) $(id).innerHTML = l.slice().sort((a, b) => nome(a).localeCompare(nome(b))).map(r => `<option value="${r}">${nome(r)}</option>`).join(''); $('ligaA').value = valem ? antes[0] : l[0]; $('ligaB').value = valem ? antes[1] : l[1];
  largarPendente(); escolher('ver'); teclas.clear(); $('ligar').showModal(); $('ligar').scrollTop = 0; proporVolume();
}
function proporVolume() { const a = +$('ligaA').value, b = +$('ligaB').value, s = Ligar.sugestao(e, a, b); $('ligaV').value = V.indexOf(s.volume); $('ligaDica').textContent = a === b ? '' : !s.viagens ? `Ainda não há moradores de um lado e empregos do outro. O jogo sugere começar com ${fmt(s.volume)}.` : `Pelos moradores e empregos dos dois, até ${fmt(s.viagens)} pessoas podem ir de um ao outro. O jogo sugere ${fmt(s.volume)}.`; sugerir(); }
function sugerir() {
  const v = V[+$('ligaV').value], r = Ligar.planos(e, +$('ligaA').value, +$('ligaB').value, v); $('ligaN').textContent = fmt(v); planosAgora = r.lista; const conta = (q, um, mais) => q ? [`${q} ${q > 1 ? mais : um}`] : [];
  $('ligaPlanos').innerHTML = r.motivo ? `<p class="falta">${r.motivo}</p>` : r.lista.map((p, i) => [p, i]).sort((a, b) => !!b[0].melhor - !!a[0].melhor || b[0].serve - a[0].serve || a[0].custo - b[0].custo).map(([p, i]) => `<div class="plano ${p.melhor ? 'ok' : ''}"><div><b>${p.nome}</b>${p.melhor ? ' <i>Sugestão do jogo</i>' : ''}<p>${[...conta(p.paradas.length, 'parada', 'paradas'), ...conta(p.ruas, 'casa de rua nova', 'casas de rua nova'), ...conta(p.avenidas, 'casa de avenida', 'casas de avenida'), ...conta(p.tuneis, 'túnel', 'túneis'), ...conta(p.pontes, 'ponte', 'pontes')].join(', ')}.</p>${p.quedas ? `<p class="falta">Derruba ${p.quedas} ${p.quedas > 1 ? 'quadras construídas' : 'quadra construída'} no caminho.</p>` : ''}<p class="${p.serve ? '' : 'falta'}">${p.serve ? 'Cabem' : 'Não dá conta: cabem só'} ${fmt(p.cabe)} pessoas por dia.${!p.paradas.length ? '' : p.usam ? ` Hoje, ${fmt(p.usam)} a mais usariam.` : ' Hoje quase ninguém usaria: ainda falta gente ou emprego perto.'}</p><p class="nota">Custa ${fmt(p.custo)}, mais ${fmt(p.mes)} por mês.</p></div><button class="bt ${p.melhor ? 'forte' : ''}" data-plano="${i}">Ver no mapa</button></div>`).join('') + (r.semMetro ? '<p class="nota">Metrô: não dá entre estes dois. O trecho de água ou morro sem rua é longo demais entre uma estação e outra.</p>' : '');
}
function enquadrar(casas) { const xs = casas.map(k => k % n), ys = casas.map(k => k / n | 0), x = Math.min(...xs) + Math.max(...xs) >> 1, y = Math.min(...ys) + Math.max(...ys) >> 1, larg = Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys); while (D.zi > (larg > 90 ? 0 : larg > 45 ? 1 : 2)) D.zoom(-1, innerWidth / 2, innerHeight / 2); D.focar(y * n + x); D.sujo = true; }
function verPlano(p) {
  $('ligar').close(); camada('transito'); D.tuneis = new Map(p.paradas.map(k => [k, { perto: true }])); const casas = new Set(p.casas); for (const q of p.atos) if (q[0] === 'tunel' || q[0] === 'ponte') for (const k of Sim.casasTunel(e, q[1], q[2])) casas.add(k); D.previa = { set: casas, ok: casas };
  enquadrar(p.casas);
  pendente = { plano: p }; const falta = e.caixa < p.custo; $('confirma').firstElementChild.textContent = `${p.nome}: ${fmt(p.custo)}${falta ? '. Falta dinheiro' : ', mais ' + fmt(p.mes) + ' por mês'}${p.quedas ? `. Derruba ${p.quedas} ${p.quedas > 1 ? 'quadras' : 'quadra'}` : ''}`; $('confirma').hidden = false; $('confirmar').disabled = falta;
}
// Rua vira avenida: mostra no mapa o que muda e o preço, e só faz depois da confirmação.
function verAvenida(lista, nome, longe) {
  const r = Sim.alargar(e, lista, false); if (!r.casas.length) return dica(r.motivo, true); largarPendente(); if (longe) enquadrar(r.casas);
  const casas = new Set(r.casas); D.previa = { set: casas, ok: casas }; D.sujo = true; pendente = { via: r.casas };
  $('confirma').firstElementChild.textContent = `${nome}: ${fmt(casas.size)} ${casas.size > 1 ? 'casas viram' : 'casa vira'} avenida por ${fmt(r.custo)}${r.ok ? `, mais ${fmt(Math.max(1, r.mes))} por mês` : '. ' + r.motivo}`; $('confirma').hidden = false; $('confirmar').disabled = !r.ok; $('dica').hidden = true;
}
function fazerAvenida(lista) { const r = fazendo('Avenida', () => Sim.alargar(e, lista, true)); Sim.recalcular(e); D.sujo = true; if (r.ok) guardar(true); Som.tocar(r.ok ? 'construir' : 'nao'); painel(); dica(r.ok ? 'Avenida pronta' : r.motivo, !r.ok); setTimeout(() => dica(''), 2500); }
const ruasCheias = () => { const l = e.info.transito.lot, r = []; for (let k = 0; k < n * n; k++) if (e.rua[k] === 1 && l[k] > Transito.CHEIA) r.push(k); return r; };
$('alargaCheias').onclick = () => { escolher('ver'); camada('transito'); verAvenida(ruasCheias(), 'Ruas cheias', true); };
function fazerPlano(p) { const r = fazendo('Ligação', () => Ligar.construir(e, p)); D.sujo = true; if (r.ok) guardar(true); Som.tocar(r.ok ? 'construir' : 'nao'); painel(); dica(r.ok ? 'Ligação pronta' : r.motivo, !r.ok); setTimeout(() => dica(''), 2500); }
document.querySelectorAll('[data-ligar]').forEach(b => { b.onclick = abrirLigar; }); $('ligaA').onchange = $('ligaB').onchange = proporVolume; $('ligaV').oninput = () => { $('ligaN').textContent = fmt(V[+$('ligaV').value]); }; $('ligaV').onchange = sugerir;
$('ligaPlanos').onclick = ev => { const i = ev.target.dataset.plano; if (i !== undefined) verPlano(planosAgora[+i]); };
// ---------- bairros ----------
function abrirBairro(r) {
  const q = fazendo('Abrir bairro', () => Sim.abrirBairro(e, r)); if (!q.ok) return dica(q.motivo, true);
  $('bairros').close(); D.sujo = true; escolher('ver'); D.focar(e.ter.meio[r]); guardar(true); painel();
}
function retrato(r) {
  const q = Sim.perfilBairro(e, r), p = v => Math.round(v * 100) + '%', j = Sim.JEITOS[+e.jeito[r]], b = Sim.BAIRROS[r].bonus; if (q.total < Sim.MIN_JEITO) return `${b ? b + '. ' : ''}${q.total} de ${Sim.MIN_JEITO} quadras construídas para ganhar jeito`;
  return `${b ? b + '. ' : ''}${j ? `Pelo jeito: ${j.bonus}. ` : ''}Moradia ${p(q.res)}, comércio ${p(q.com)}, indústria ${p(q.ind)}. Praças: ${q.praca}. Hotéis: ${q.hotel}. Teatros: ${q.teatro}. Valor médio da moradia: ${Math.round(q.valor * 100)}`;
}
function textoReforma(r) { const a = +e.reforma[r], q = Sim.REFORMAS[a + 1]; return (a ? ` <i class="feita">Reforma: etapa ${a} de 3.</i>` : '') + (q && Sim.perfilBairro(e, r).total >= Sim.MIN_JEITO ? ` <i>Próxima reforma, ${q.nome.toLowerCase()}: ${q.efeito.toLowerCase()}.</i>` : ''); }
function botaoReforma(r) {       // sempre diz o que falta para reformar
  const p = Sim.podeReformar(e, r), t = Sim.perfilBairro(e, r).total; if (+e.reforma[r] === 3) return '<br>Reforma completa';
  const falta = p.ok ? '' : t < Sim.MIN_JEITO ? `Para reformar: construa mais ${Sim.MIN_JEITO - t} quadras aqui` : p.custo ? `Para reformar: faltam ${fmt(Math.ceil(p.custo - e.caixa))} no caixa` : p.motivo;
  return (p.custo ? `<br><button class="bt ${p.ok ? 'forte' : ''}" data-reforma="${r}" ${p.ok ? '' : 'disabled'}>Reformar: ${fmt(p.custo)}</button>` : '') + (falta ? `<br>${falta}` : '');
}
function listaBairros() {
  $('listaJeitos').innerHTML = Sim.JEITOS.filter(Boolean).map(j => `<p><b>${j.nome}:</b> ${j.regra}. <i>${j.bonus.replace(/^./, c => c.toUpperCase())}.</i></p>`).join('');
  $('listaBairros').innerHTML = Sim.BAIRROS.map((b, r) => ({ b, r, q: Sim.podeAbrir(e, r), ja: Sim.temBairro(e, r) })).sort((x, y) => y.ja - x.ja || !!x.q.longe - !!y.q.longe || x.q.preco - y.q.preco)
    .map(({ b, r, q, ja }) => `<div class="item ${ja ? 'ok' : ''}"><span><b>${b.nome}</b>${ja ? retrato(r) + textoReforma(r) : `${b.bonus}. Terreno plano: ${fmt(e.ter.planas[r])} casas`}</span><em>${ja ? (+e.jeito[r] ? `Jeito<br><b>${Sim.JEITOS[+e.jeito[r]].nome}</b>` : 'Ainda sem jeito') + botaoReforma(r) : `<button class="bt ${q.ok ? 'forte' : ''}" data-abrir="${r}" ${q.ok ? '' : 'disabled'}>Abrir por ${fmt(q.preco)}</button>${q.ok ? '' : `<br>${q.motivo}`}`}</em></div>`).join('');
}
// ---------- ciência ----------
function arvore() {
  const f = e.info, perto = fmt(f.comEscola);
  $('saberAgora').innerHTML = `<b>${fmt(Math.floor(e.saber))} de conhecimento</b>, +${f.saberMes.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} por mês. Vem de ${perto} ${f.comEscola === 1 ? 'morador' : 'moradores'} com escola por perto e de ${f.unis} ${f.unis === 1 ? 'universidade' : 'universidades'}. Para ganhar mais, faça Escola e, em Obras, Universidade.`;
  $('arvore').innerHTML = Tec.RAMOS.map((r, i) => `<section><h3>${r.nome}</h3>${Tec.TECS.filter(t => t.ramo === i).map(t => { const q = Tec.pode(e, t.id), c = q.ok ? 'pronta' : q.espera; return `<div class="tec ${c}"><b>${c === 'feita' ? '✓ ' : ''}${t.nome}</b><span>${t.efeito}</span>${t.fonte ? `<i>Ideia: ${t.fonte}</i>` : ''}${c === 'feita' ? '' : `<button class="bt ${q.ok ? 'forte' : ''}" data-tec="${t.id}" ${q.ok ? '' : 'disabled'}>${q.ok ? `Pesquisar: ${fmt(t.preco)}` : c === 'saber' ? `${fmt(t.preco)}. ${q.motivo}` : q.motivo}</button>`}</div>`; }).join('')}</section>`).join('');
}
$('bCiencia').onclick = () => { arvore(); teclas.clear(); $('ciencia').showModal(); $('ciencia').scrollTop = 0; };
$('arvore').onclick = ev => { const id = ev.target.dataset.tec; if (!id) return; if (fazendo(Tec.de(id).nome, () => Sim.pesquisar(e, id)).ok) { D.sujo = true; guardar(true); painel(); Som.tocar('obra'); } arvore(); };
$('bBairros').onclick = () => { listaBairros(); teclas.clear(); $('bairros').showModal(); $('bairros').scrollTop = 0; };
$('listaBairros').onclick = ev => { if (ev.target.dataset.reforma) { if (duplo()) return; if (fazendo('Reforma', () => Sim.reformar(e, +ev.target.dataset.reforma)).ok) { D.sujo = true; guardar(true); painel(); Som.tocar('obra'); } return listaBairros(); } if (ev.target.dataset.abrir) abrirBairro(+ev.target.dataset.abrir); };

// ---------- painéis ----------
// Pontos verdes: casas vazias em volta de uma encosta em risco, onde a mata segura a terra.
let origemPlantio = -1;
function plantio(k) {
  origemPlantio = k; D.plantar = null; D.sujo = true; if (k < 0 || Sim.encostaRisco(e, k) <= .15) return;
  D.plantar = []; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const X = k % n + x, Y = (k / n | 0) + y; if (X < 0 || Y < 0 || X >= n || Y >= n) continue; const r = Sim.agir(e, 'mata', Y * n + X, false); if (r.ok || r.motivo === 'Falta dinheiro') D.plantar.push(Y * n + X); }
}
function inspecionar(k) {
  plantio(k); D.sel = k; D.sujo = true; const ob = k >= 0 && Sim.obraEm(e, k), s = Object.keys(Sim.POSTOS).find(q => k >= 0 && (e.serv[k] === Sim.POSTOS[q] || ob && ob.id === Sim.GRANDES[q]));
  if (s) { if (D.camada !== 'povo') camada('povo'); servico(s); } else if (D.area) { D.area = null; servicos(); } mostrarInfo();
}
function mostrarInfo() {
  const k = D.sel, box = $('info'); if (k < 0) { box.hidden = true; return; } box.hidden = false;
  const T = e.ter, f = e.info, L = []; let t = '';
  if (!T.agua[k] && !Sim.aberto(e, k)) {
    const r = T.regiao[k], b = Sim.BAIRROS[r], q = Sim.podeAbrir(e, r);
    box.innerHTML = `<h3>${b.nome}</h3><p>Bairro fechado</p><p>${b.bonus}</p><p>Terreno plano: ${fmt(T.planas[r])} casas</p>${q.ok ? '' : `<p class="falta">${q.motivo}</p>`}<button class="bt forte" data-abrir="${r}" ${q.ok ? '' : 'disabled'}>Abrir por ${fmt(q.preco)}</button>`; return;
  }
  const obra = Sim.obraEm(e, k);
  if (obra) { const o = obraDe(obra.id); t = o.nome; L.push(o.efeito, `Custa ${fmt(o.manut * Sim.NIVEIS[e.dif].gasto)} por mês`); if (Object.values(Sim.GRANDES).includes(o.id) && D.area) L.push(`Em azul, a área desta obra: ${fmt(moradoresDe(D.area))} moradores`); if (o.rua && f.acesso[obra.k] < 0) L.push('<span class="falta">Sem rua encostada: não funciona</span>');
    const c = obra.id === 'terminal' && f.transito.terminais.get(Sim.ruaDaObra(e, obra.k)); if (c) L.push(`Une: ${uniao([0, ...c.paradas], c.barcas)}`, `${fmt(c.passageiros)} passageiros por dia nesta rede`); }
  else if (T.agua[k]) { const p = Sim.casasPontes(e).get(k), g = p ? Sim.unidas(e, p.u) : [], m = p ? null : Sim.casasPontes(e, true).get(k); t = p ? p.u.p === 3 ? 'Ponte Rio-Niterói' : g.length > 1 ? `Ponte larga, ${g.length} unidas` : 'Ponte' : m ? 'Linha de barca' : 'Água'; if (m) L.push(`Leva gente entre as duas margens, mas não leva energia, água nem serviço. Custa ${fmt(Sim.MANUT.barca * Sim.NIVEIS[e.dif].gasto)} por mês`, 'Para tirar: Demolir numa das estações'); if (p) L.push(`Liga as duas margens: passa rua, energia e água. Custa ${fmt((p.u.p === 3 ? Sim.TRAVESSIA.manut : g.reduce((s, u) => s + u.c, 0) * Sim.ganhaUnida(g.length) * Sim.MANUT.ponte) * Sim.NIVEIS[e.dif].gasto)} por mês`, `Passa gente: ${fmt(Math.max(...['a', 'b'].map(l => g.reduce((s, u) => s + f.transito.lot[u[l]] * cabeRua(u[l]), 0))))} por dia, cabem ${fmt(Math.min(...['a', 'b'].map(l => g.reduce((s, u) => s + cabeRua(u[l]), 0))))}`, 'Para tirar: Demolir numa das pontas'); }
  else if (e.rua[k]) t = e.tuneis.some(u => u.a === k || u.b === k) ? e.tuneis.some(u => u.p && (u.a === k || u.b === k)) ? e.tuneis.some(u => u.p === 2 && (u.a === k || u.b === k)) ? 'Estação da barca' : e.tuneis.some(u => u.p === 3 && (u.a === k || u.b === k)) ? 'Ponte Rio-Niterói' : 'Cabeça da ponte' : 'Boca de túnel' : e.rua[k] === 2 ? 'Avenida' : 'Rua';
  if (obra || T.agua[k]); else if (e.rua[k]) {
    const q = f.transito, v = q.lot[k], p = e.ponto[k] && Sim.LINHAS[e.ponto[k]]; L.push(`${v > Transito.PARADA ? '<span class="falta">Parada</span>' : v > Transito.CHEIA ? 'Cheia' : 'Livre'}: passa gente: ${fmt(v * cabeRua(k))} por dia, cabem ${fmt(cabeRua(k))}${q.larga.has(k) ? '. Acesso de ponte larga: cabe mais' : ''}`);
    if (v > Transito.CHEIA) L.push(e.rua[k] === 1 ? 'Transforme em avenida, abra outro caminho ou faça transporte' : 'Abra outro caminho ou faça transporte');
    if (p) { t = `Parada de ${p.id === 'brt' ? 'BRT' : p.nome.toLowerCase()}`; L.push(q.paradas.get(k) > 1 ? `Linha com ${q.paradas.get(k)} paradas.${q.passageiros < 1 ? ' Ninguém usa ainda: quem trabalha perto vai a pé. Leve a linha das casas até empregos distantes' : ''}` : `<span class="falta">Sozinha não funciona: faça outra parada a até ${p.passo} casas</span>`); }
  } else if (e.serv[k] === Sim.USINA) { t = 'Usina'; L.push(`Energia para ${fmt(Sim.capUsina(e))}`); }
  else if (e.serv[k] === Sim.REPRESA) { t = 'Represa'; L.push(`Água para ${fmt(Sim.matasPerto(e, k) * Sim.aguaPorMata(e))}: ${Sim.matasPerto(e, k)} casas de mata em volta`); }
  else if (e.serv[k] > 3) { t = ['Escola', 'Posto de saúde', 'Bombeiros', '', 'Delegacia', 'Biblioteca', 'Quadra de esportes'][e.serv[k] - 4]; if (e.serv[k] > 7) L.push(['O comércio atendido paga 10% mais imposto', 'Traz conhecimento e valoriza um pouco as casas', 'Valoriza as casas atendidas e alegra o povo'][e.serv[k] - 8]); L.push(f.acesso[k] < 0 ? '<span class="falta">Sem rua a até 2 casas: não atende ninguém</span>' : `Atende quem está a até ${Math.floor(Sim.alcanceDe(e, e.serv[k]))} casas de rua. Em azul, a área dele: ${fmt(D.area ? [...D.area].reduce((s, q) => s + (e.zona[q] === 1 ? Sim.POP[e.nivel[q]] : 0), 0) : 0)} moradores. Para voltar, clique em Cidade, embaixo do mapinha`); }
  else if (e.serv[k] === Sim.PRACA) t = T.tipo[k] === '2' ? 'Quiosque da orla' : 'Praça';
  else if (e.zona[k]) {
    const z = ['', 'Moradia', 'Comércio', 'Indústria'][e.zona[k]], nv = e.nivel[k]; t = nv ? `${z}, porte ${nv}` : `${z} (terreno vazio)`;
    const tp = nv && Sim.tipoDe(e, k); if (tp) { t = `${tp.nomes[e.era[k]]}, porte ${nv}`; L.push(`${z}. ${tp.efeito}`); }
    if (nv) L.push(`Estilo: ${e.zona[k] === Sim.R && T.incl[k] > 14 ? 'casas de encosta' : Sim.ERAS[e.era[k]].nome}`, e.zona[k] === Sim.R ? `${Sim.POP[nv]} moradores` : `${Sim.EMP[e.zona[k]][nv]} empregos`);
    if (e.zona[k] === Sim.R && nv) L.push(`Por perto: ${[['escola', 'escola'], ['saude', 'saúde'], ['bombeiro', 'bombeiros'], ['policia', 'polícia'], ['biblioteca', 'biblioteca'], ['quadra', 'esporte']].map(([c, t]) => `${f[c][k] ? '✓' : '✕'} ${t}`).join(', ')}`);
    L.push(`Valor do terreno: ${Math.round(f.valor[k] * 100)} de 100`); const m = Sim.nivelMax(e, k);
    if (nv >= m.max && m.falta) L.push(`<span class="falta">Para crescer falta: ${m.falta}</span>`);
    const d = [0, f.dem.r, f.dem.c, f.dem.i][e.zona[k]]; if (nv < m.max && d <= 0) L.push(`<span class="falta">${['', 'Falta emprego na cidade: marque comércio e indústria', 'Faltam moradores para comprar aqui: marque moradia', 'Faltam moradores para trabalhar aqui: marque moradia'][e.zona[k]]}${e.imposto > 9 ? ', ou baixe o imposto' : ''}</span>`);
  } else t = e.mata[k] ? 'Mata Atlântica' : { 2: 'Areia', 4: 'Pedra' }[T.tipo[k]] || 'Terreno livre';
  if (e.zona[k] && +e.jeito[T.regiao[k]]) L.push(`Bairro ${Sim.JEITOS[+e.jeito[T.regiao[k]]].nome.toLowerCase()}: ${Sim.JEITOS[+e.jeito[T.regiao[k]]].bonus}`);
  if (!T.agua[k] && !obra) L.push(`Altura ${Math.round(T.alt[k])} m, desnível ${Math.round(T.incl[k])} m`);
  const r = Sim.encostaRisco(e, k); if ((e.zona[k] || e.nivel[k]) && r > .15) L.push(`<span class="falta">Risco de deslizamento: ${Math.round(r * 100)}%. ${D.plantar && D.plantar.length ? `Plante Mata nos ${D.plantar.length} pontos verdes ou faça uma contenção` : 'Não cabe mata em volta: faça uma contenção'}</span>`);
  if (e.trinca[k]) L.unshift('<span class="falta">Rachada: pode cair no próximo temporal</span>');
  if (e.tombo[k]) L.push('Tombado: não muda mais. Valoriza a vizinhança e atrai turista');
  if (e.nivel[k] && e.zona[k] === 2 && e.tipo[k] === 2) L.push(`${Sim.LEITOS[e.nivel[k]]} leitos para turistas`);
  if (e.muro[k]) L.push('Protegida por contenção (1 por mês)');
  const une = !obra && Sim.pontePor(e, k) && Sim.unir(e, k, false); if (une && une.m > 1 && une.custo) L.push(`<b>Unir ${une.m} pontes numa só:</b> cabem ${fmt(une.vai)} pessoas por dia, em vez de ${fmt(une.cabe)}. As pontas viram avenida; leve avenida até elas`); else if (une && !une.ok && une.m < Sim.UNIR.max) L.push('Para alargar: faça outra ponte ao lado, a até 3 casas, e una as duas');
  const botaoUne = une && une.custo ? `<button class="bt forte" id="unePontes" ${une.ok ? '' : 'disabled'}>${une.ok && certo() ? 'Clique de novo para unir' : `${une.ok ? 'Unir' : 'Falta dinheiro. Unir'}: ${fmt(une.custo)}`}</button>` : '';
  const via = !obra && e.rua[k] ? Sim.alargar(e, Sim.viaInteira(e, k), false) : null, botaoVia = via && via.casas.length ? `<button class="bt forte" id="viraAvenida">Transformar em avenida: ${fmt(via.custo)}</button> ` : '';
  box.innerHTML = `<h3>${t}</h3>` + (T.agua[k] ? '' : `<p>Bairro: <b>${Sim.BAIRROS[T.regiao[k]].nome}</b></p>`) + L.map(q => `<p>${q}</p>`).join('') + botaoUne + botaoVia + (Sim.oQueMove(e, k) ? `<button class="bt" id="moveAqui">Mover (a partir de ${precoMove(Sim.oQueMove(e, k))})</button> ` : '') + (e.tombo[k] ? '<button class="bt" id="tombaAqui">Tirar a proteção</button> ' : e.nivel[k] && Sim.ano(e) >= Sim.TOMBO.ano && e.era[k] < Sim.eraAtual(e) ? `<button class="bt" id="tombaAqui">Tombar este prédio (${fmt(Sim.TOMBO.custo * e.nivel[k])})</button> ` : '') + (obra ? '<button class="bt perigo" id="demoleObra">Demolir esta obra</button>' : '') + (r > .15 && !e.muro[k] && (e.zona[k] || e.nivel[k]) ? `<button class="bt" id="muroAqui">Fazer contenção aqui (${Sim.CUSTO.contencao})</button>` : '');
}
const PASSOS = [
  ['Abra ruas na parte plana, atrás da praia', () => e.info.ruas >= 12],
  ['Marque moradia, comércio e indústria encostados nas ruas', () => [1, 2, 3].every(z => e.zona.includes(z))],
  ['Ligue uma usina à rua', () => e.info.eLuz.cap > 0 && e.info.luz.some((v, k) => v && e.zona[k])],
  ['Faça uma represa perto da mata, a até 2 casas de uma rua', () => e.info.agua.some((v, k) => v && e.zona[k])]
];
function painel() {
  const f = e.info, s = f.receita - f.despesa; $('data').textContent = dataDe(e.mes); $('era').textContent = Sim.ERAS[Sim.eraAtual(e)].nome;
  $('caixa').textContent = fmt(e.caixa); $('saldo').textContent = (s >= 0 ? '+' : '−') + fmt(Math.abs(s)) + '/mês'; $('saldo').className = s < 0 ? 'neg' : ''; $('pop').textContent = fmt(f.pop); $('titulo').textContent = Metas.titulo(f.pop);
  for (const q of 'rci') {                                // procura em palavras: falta, está em dia ou sobra
    const v = f.dem[q], b = $('d' + q), nome = { r: 'moradia', c: 'comércio', i: 'indústria' }[q], i = v > .3 ? 0 : v > .05 ? 1 : v >= -.05 ? 2 : 3;
    b.lastChild.textContent = ['▲ Falta', '▲ Falta pouco', '✓ Em dia', '▼ Sobra'][i]; b.dataset.nivel = i;
    b.title = [`Falta ${nome}: marque mais. Clique para pegar a ferramenta`, `Cabe um pouco mais de ${nome}`, `A cidade tem ${nome} na medida certa. Marcar mais agora não faz crescer`, `Tem ${nome} demais: não marque mais por enquanto`][i];
  }
  const c = Sim.conselho(e);
  $('jornal').innerHTML = (c ? `<button class="conselho" data-k="${c.k}"><small>O que fazer agora</small>${c.texto}</button>` : '') + e.noticias.filter(q => e.mes - q.mes < 18).slice(0, c ? 1 : 2).map(q => `<button class="${q.tipo}" data-k="${q.k}"><small>${dataDe(q.mes)}</small>${q.texto}${q.k >= 0 ? ' <b>Clique para ver onde.</b>' : ''}</button>`).join('');
  const feito = PASSOS.map(p => p[1]()), prox = feito.indexOf(false); e.passo = Math.max(e.passo || 0, prox < 0 ? PASSOS.length : prox);
  $('passos').hidden = passosFechados || e.passo >= PASSOS.length;
  alertaCompra(); const ef = Object.entries(e.efeitos); $('efeitos').hidden = !ef.length; $('efeitos').innerHTML = ef.map(([id, m]) => `<span>${EFEITOS[id]} ${dataDe(m)}</span>`).join('');
  if (e.evento && !$('evento').open) acontecimento(); metas(); if (!e.evento && e.oferta && !$('oferta').open) ofertar();
  $('lista').innerHTML = PASSOS.map((p, i) => `<li class="${i < e.passo || feito[i] ? 'feito' : i === e.passo ? 'agora' : ''}">${p[0]}</li>`).join('');
  document.querySelectorAll('#dock [data-f]').forEach(b => { const q = Sim.LINHAS[Sim.PONTOS[b.dataset.f]]; b.hidden = b.dataset.f === 'barca' ? !Tec.tem(e, 'bilhete') : b.dataset.f === 'tombar' ? Sim.ano(e) < Sim.TOMBO.ano : !!q && Sim.ano(e) < q.ano; });
  sons();
  encostas(); servicos(); viagens(); historia(); povo(); if (D.sel >= 0) mostrarInfo(); D.mini($('mini')); if ($('pref').open) contas();
}
$('jornal').onclick = ev => { const b = ev.target.closest('button'); if (b && +b.dataset.k >= 0) { D.focar(+b.dataset.k); inspecionar(+b.dataset.k); } };
// ---------- som ----------
// Toca quando chega notícia nova; a primeira pintura da cidade não faz barulho.
let noticiaAntes = null;
function sons() {
  const q = e.noticias[0]; if (q && noticiaAntes && q !== noticiaAntes) Som.tocar(/Inaugurada/.test(q.texto) ? 'obra' : /^Carnaval: por/.test(q.texto) ? 'samba' : q.tipo === 'meta' ? 'meta' : /[Tt]emporal/.test(q.texto) ? 'chuva' : q.tipo === 'ruim' ? 'ruim' : q.tipo === 'era' ? 'aviso' : 'clique'); noticiaAntes = q || {};
  let m = 0, c = 0; for (let y = 1; y < 6; y++) for (let x = 1; x < 6; x++) { const k = D.achar(innerWidth * x / 6, innerHeight * y / 6); if (k >= 0) { c++; m += e.ter.agua[k]; } } Som.ambiente(c ? m / c : 0, e.info.pop);
}
function botaoSom() { $('som').checked = Som.ligado; }
$('som').onchange = ev => { Som.ligar(ev.target.checked); if (Som.ligado) setTimeout(() => Som.tocar('dinheiro'), 150); }; botaoSom();
document.addEventListener('click', ev => { const b = ev.target.closest('button'); if (b && !b.disabled && !['confirmar', 'tombaAqui'].includes(b.id)) Som.tocar('clique'); }, true);
// ---------- metas e desafios ----------
let metasFechadas = false;
const barra = (feito, alvo) => `<div class="barra"><i style="width:${feito / alvo * 100}%"></i></div><em>${fmt(feito)} de ${fmt(alvo)}</em>`;
function metas() {
  const d = e.desafio && Metas.detalhe(e, e.desafio.id), prox = Metas.proximas(e, d ? 3 : 4);
  botaoVolta(); $('bBairros').innerHTML = `Bairros <span class="q">${Sim.quantosAbertos(e)}/${Sim.BAIRROS.length - 1}</span>`; $('bCiencia').innerHTML = `Ciência <span class="q">${e.tec.length}/${Tec.TECS.length}</span>`; $('bCiencia').classList.toggle('pode', Tec.prontas(e).length > 0); $('bMetas').innerHTML = `Metas <span class="q">${e.metas.length}/${Metas.METAS.length}</span>`;
  $('metas').hidden = metasFechadas || !$('passos').hidden; if ($('metas').hidden) return;
  $('listaMetas').innerHTML = (d ? `<section class="desafio"><small>Desafio até ${dataDe(d.fim)} · ${d.faltam > 1 ? `faltam ${d.faltam} meses` : 'último mês'}</small><b>${d.nome}</b><p>${d.pedido}</p>${barra(d.feito, d.alvo)}</section>` : '')
    + (prox.map(m => `<section><b>${m.nome}</b><small class="premio">+${fmt(m.premio)}</small><p>${m.texto}</p>${barra(m.feito, m.alvo)}</section>`).join('') || '<section><b>Todas as metas cumpridas!</b><p>A cidade é sua. Continue como quiser.</p></section>')
    + `<button id="verTodas" class="bt">Ver todas as metas</button><p class="nota">Desafios vencidos: ${e.vencidos.length} · Cidade ${Sim.NIVEIS[e.dif].nome.toLowerCase()}</p>`;
}
$('listaMetas').onclick = ev => {
  if (ev.target.id !== 'verTodas') return; const l = Metas.lista(e);
  $('todasTitulo').textContent = `Metas: ${e.metas.length} de ${l.length}`;
  $('todasLista').innerHTML = Object.keys(Metas.GRUPOS).map(g => { const q = l.filter(m => m.grupo === g); return `<h3>${g} <small>${q.filter(m => m.ok).length} de ${q.length}</small></h3>` + q.map(m => `<div class="item ${m.ok ? 'ok' : ''}"><span><b>${m.nome}</b>${m.texto}</span><em>${m.ok ? 'Cumprida' : m.passou ? 'A época passou:<br>só em outra cidade' : `${fmt(m.feito)} de ${fmt(m.alvo)}<br>+${fmt(m.premio)}`}</em></div>`).join(''); }).join('');
  teclas.clear(); $('todas').showModal(); $('todas').scrollTop = 0;
};
$('fechaMetas').onclick = () => { metasFechadas = true; painel(); };
$('bMetas').onclick = () => { if ($('metas').hidden) { metasFechadas = false; passosFechados = true; } else metasFechadas = true; painel(); };
function ofertar() {
  if (janela()) return; const d = Metas.detalhe(e, e.oferta);
  $('ofTitulo').textContent = d.nome; $('ofTexto').textContent = d.texto;
  $('ofContas').innerHTML = [['Você precisa de', d.pedido], ['Prazo', `${dataDe(d.fim)} (${d.faltam} meses)`], ['Se vencer', '+' + fmt(d.premio)], ['Se perder o prazo', '−' + fmt(d.multa)]].map(l => `<tr><td>${l[0]}</td><td>${l[1]}</td></tr>`).join('');
  teclas.clear(); $('oferta').showModal();
}
function responder(sim) { Metas.responder(e, sim); $('oferta').close(); if (sim) { metasFechadas = false; passosFechados = true; } painel(); }
$('aceitar').onclick = () => responder(true); $('recusar').onclick = () => responder(false);
$('oferta').addEventListener('cancel', ev => { ev.preventDefault(); responder(false); });

$('fechaPassos').onclick = () => { passosFechados = true; painel(); };
function contas() {
  const f = e.info, c = f.contas, E = Sim.ofertaEmprestimo(e), pedido = Sim.impostoPedido(e); $('emprestimo').disabled = !!e.divida;
  $('emprestimo').textContent = e.divida ? `Empréstimo: faltam ${e.divida} parcelas` : `Pedir empréstimo: +${fmt(E.valor)} agora, ${E.parcela}/mês por ${E.meses / 12} anos (juros de ${(E.juros * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% ao mês, total ${fmt(E.parcela * E.meses)})`; $('impV').textContent = e.imposto + '%' + (pedido !== e.imposto ? ` → ${pedido}%` : ''); $('imposto').value = pedido;
  $('contas').innerHTML = [['Impostos por mês', '+' + fmt(c.impostos)], ['Verba federal (até 3.000 moradores)', '+' + fmt(c.verba)], ['Passagens', '+' + fmt(c.passagens)], ['Turismo', `+${fmt(c.turismo)} (${fmt(f.turismo.turistas)} turistas)`], ['Venda de energia', venda('vendeLuz', f.eLuz)], ['Venda de água', venda('vendeAgua', f.eAgua)], ['Compra de energia', '−' + fmt(c.compraLuz)], ['Compra de água', '−' + fmt(c.compraAgua)], ['Ruas, túneis e pontes', '−' + fmt(c.ruas)], ['Bonde, ônibus, BRT e metrô', '−' + fmt(c.transporte)], ['Usinas', '−' + fmt(c.usinas)], ['Represas', '−' + fmt(c.represas)], ['Praças', '−' + fmt(c.pracas)], ['Contenções', '−' + fmt(c.muros)], ['Escolas, saúde e bombeiros', '−' + fmt(c.postos)], ['Prédios tombados', '−' + fmt(c.patrimonio)], ['Grandes obras', '−' + fmt(c.obras)], ['Reformas de bairro', '−' + fmt(c.reformas)], ['Programas', '−' + fmt(c.programas)], ['Serviços aos moradores', '−' + fmt(c.moradores)], ['Parcela do empréstimo', e.divida ? `−${fmt(c.parcela)} (faltam ${e.divida})` : '0'], ['Energia usada', `${fmt(f.eLuz.uso)} de ${fmt(f.eLuz.cap)}`], ['Água usada', `${fmt(f.eAgua.uso)} de ${fmt(f.eAgua.cap)}`], ['Quadras sem energia ou sem água', `${f.semLuz} e ${f.semAgua}`], ['Empregos', fmt(f.empC + f.empI)], ['Saldo do mês', fmt(f.receita - f.despesa)]].map(l => `<tr><td>${l[0]}</td><td>${l[1]}</td></tr>`).join('');
}
$('bPref').onclick = () => { $('msgSalvo').textContent = ''; contas(); programas(); acordos(); $('pref').showModal(); $('pref').scrollTop = 0; };
$('emprestimo').onclick = () => { const r = Sim.emprestimo(e); if (r.ok) avisou = ''; msg(r.ok ? 'Empréstimo no caixa.' : r.motivo); contas(); painel(); };
$('imposto').oninput = ev => { Sim.pedirImposto(e, +ev.target.value); contas(); painel(); };

// ---------- salvar ----------
const msg = t => { $('msgSalvo').textContent = t; };
const ler = c => { try { return localStorage.getItem(c); } catch (x) { return null; } };   // navegador pode proibir a memória
// trancada: cidade salva que este jogo não soube abrir. Enquanto ela estiver lá, nada é gravado sozinho; quando o jogador manda gravar, ela vai para outra gaveta.
let trancada = null;
function guardar(quieto, mandou = !quieto) {
  if (!mandou && (trancada !== null || e.fim)) return false;     // prefeitura falida também não passa por cima da última cidade boa
  try { if (trancada !== null) { localStorage.setItem(CHAVE + ':nao-abriu', trancada); trancada = null; } localStorage.setItem(CHAVE, Sim.salvar(e)); if (!quieto) msg(`Cidade salva neste navegador (${dataDe(e.mes)}).`); return true; } catch (x) { msg('Não consegui salvar neste navegador. Use "Baixar arquivo".'); return false; } }
function abrir(texto) { const nova = Sim.carregar(texto); e = nova; D.sel = -1; noticiaAntes = null; plantio(-1); avisou = ''; D.cidade(e); if (ferramenta === 'obra' || ferramenta === 'mover') escolher('ver'); if (passagem()) lugares(true, false); if ($('evento').open) $('evento').close(); painel(); }
$('salvar').onclick = () => guardar();
$('carregar').onclick = () => { const s = ler(CHAVE); if (!s) return msg('Não há cidade salva neste aparelho. Para trazer a do outro, use Abrir arquivo.'); try { abrir(s); msg(`Cidade carregada (${dataDe(e.mes)}).`); contas(); } catch (x) { msg(x.message); } };
$('exportar').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([Sim.salvar(e)], { type: 'application/json' })); a.download = `cidade-rio-${Sim.ano(e)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); msg('Arquivo baixado.'); };
// Dentro de outra página (link privado) o navegador não deixa baixar arquivo: copia e cola o texto da cidade.
if (self !== top) { $('exportar').hidden = true; $('outroJeito').open = true; }
$('copiar').onclick = () => navigator.clipboard.writeText(Sim.salvar(e)).then(() => msg('Cidade copiada. Cole num lugar seguro, como uma nota.'), () => msg('O navegador não deixou copiar.'));
$('colar').oninput = ev => { const t = ev.target.value; ev.target.value = ''; try { receber(t); } catch (x) { msg('Não abri: o texto não é uma cidade, ou foi cortado no caminho.'); } };
addEventListener('pagehide', () => guardar(true)); document.addEventListener('visibilitychange', () => { if (document.hidden) guardar(true); });
// Cidade vinda de fora: abre e já guarda neste aparelho. O iPad pode fechar a página sem avisar.
function receber(t) { const s = t.replace(/^\uFEFF/, '').trim(); if (!s) throw Error('está vazio.'); abrir(s); const ok = guardar(true, true); msg(`Cidade aberta (${dataDe(e.mes)}, ${fmt(e.info.pop)} moradores)${ok ? ' e salva neste aparelho.' : ', mas este navegador não deixou salvar.'}`); contas(); }
const lerTexto = f => new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => erro(Error('o aparelho não deixou ler o arquivo. Salve-o primeiro no app Arquivos.')); r.readAsText(f); });
$('arquivo').onchange = async ev => { const f = ev.target.files[0]; if (!f) return; msg('Abrindo…'); try { receber(await lerTexto(f)); } catch (x) { msg('Não abri: ' + (x instanceof SyntaxError ? 'o arquivo não é uma cidade.' : x.message)); } ev.target.value = ''; };
let certeza = 0;
$('nova').onclick = () => { if (duplo()) return; if (Date.now() - certeza > 4000) { certeza = Date.now(); $('nova').textContent = 'Clique de novo para confirmar'; setTimeout(() => { $('nova').textContent = 'Começar de novo'; }, 4000); return msg('Clique de novo para confirmar. A cidade atual será substituída.'); } certeza = 0; comecar(); guardar(true, true); $('pref').close(); };
$('dif').innerHTML = Sim.NIVEIS.map((q, i) => `<option value="${i}">${q.nome} (caixa de ${fmt(q.caixa)}${i ? `, gastos ${Math.round((q.gasto - 1) * 100)}% maiores` : ''})</option>`).join('');
function comecar() { e = Sim.nova('rio', Date.now() >>> 0, +$('dif').value || 0); D.sel = -1; avisou = ''; noticiaAntes = null; acum = 0; plantio(-1); passosFechados = false; D.cidade(e); if (ferramenta === 'obra' || ferramenta === 'mover') escolher('ver'); if (passagem()) lugares(true, false); painel(); }

// ---------- laço ----------
function quadro(t) {
  const dt = Math.min(100, t - antes); antes = t;
  if ((e.evento || e.oferta) && !e.fim && !janela()) painel();   // pergunta que ficou esperando outra janela fechar
  const parado = document.hidden || janela();
  if (vel && !parado && !e.fim && (e.mes || e.info.ruas)) {   // o relógio começa com a primeira rua
    acum += dt; let mudou = false;
    while (acum >= DUR[vel] && !e.oferta && !e.evento) { acum -= DUR[vel]; const u = e.ultimaChuva; Sim.passar(e); mudou = true; if (e.ultimaChuva !== u) chuvaAte = t + 3500; if (e.mes % 12 === 0) guardar(true); }
    if (mudou) { D.sujo = true; painel(); }
  }
  if (e.fim && avisou !== 'fim') { avisou = 'fim'; dica(''); if (!$('pref').open) $('pref').showModal(); contas(); msg('A prefeitura faliu. Peça um empréstimo para continuar, carregue a última cidade salva ou comece de novo.'); }
  if (teclas.size) { const p = dt * .9; if (teclas.has('arrowleft') || teclas.has('a')) D.cx -= p; if (teclas.has('arrowright') || teclas.has('d')) D.cx += p; if (teclas.has('arrowup') || teclas.has('w')) D.cy -= p; if (teclas.has('arrowdown') || teclas.has('s')) D.cy += p; D.sujo = true; }
  D.quadro(); D.arQuadro(t, t < chuvaAte); requestAnimationFrame(quadro);
}
D.iniciar(cena, $('ar'), 'rio');
comecar(); { const s = ler(CHAVE); if (s) try { abrir(s); } catch (x) { trancada = s; } }
D.focar((38 + MAPAS.rio.norte) * n + 50 + MAPAS.rio.oeste); escolher('ver'); camada(''); velocidade(Math.min(5, Math.max(1, +ler(CHAVE + ':vel') || 2)));
$('recolhe').onclick = () => { const f = $('direita').classList.toggle('fechado'); $('recolhe').textContent = f ? 'Mostrar painel' : 'Esconder painel'; $('recolhe').setAttribute('aria-expanded', !f); };
document.addEventListener('gesturestart', ev => ev.preventDefault());
new ResizeObserver(() => document.documentElement.style.setProperty('--topo', $('topo').offsetHeight + 'px')).observe($('topo'));
if (matchMedia('(pointer: coarse)').matches) modoToque();
if (trancada !== null) { $('bPref').click(); msg('Não consegui abrir a cidade salva neste aparelho. Ela continua guardada e não foi apagada. Esta é uma cidade nova, que só será salva quando você tocar em Salvar.'); }
globalThis.Jogo = { get e() { return e; }, abrir, painel, velocidade, escolher, camada };
requestAnimationFrame(quadro);
})();
