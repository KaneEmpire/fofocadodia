/* Rolê pelo Mundo (docs/PLANO_LISBOA.md): the door from phase 100 to Lisbon (the reveal video), the case notebook on the Rolê tab
   and the two decisions of case 1 (where to go, who did it). Rules and save (s.mundo) are in logic.js; this file only shows them.
   The look comes from the minicase (minicaso.js, classes .mc-*). Closing at any point loses nothing. */
(function () {
  'use strict';
  var ART = 'art/game/';
  var ONDE = {
    titulo: 'Que trem ela pega?', fala: 'Estação do Rossio, última chamada. Confira o caderno e escolha o destino.',
    certo: 'Embarcou! A neblina já aparece na janela… e o Caio, no vagão errado.', botao: 'Ir para Sintra',
    sintra: { nome: 'Sintra', nota: 'Serra, neblina e palácio', img: 'fundo-sintra-loop' },
    cascais: { nome: 'Cascais', nota: 'Sol, mar e ciclovia', img: 'fundo-cascais-loop', nao: 'Cascais tem sol, mar e sorvete. O Caio trouxe boia. Ninguém pediu boia. Neblina, nenhuma: releia o que a fadista cantou.' },
    almada: { nome: 'Almada', nota: 'Rio, barco e baile', img: 'fundo-almada-loop', nao: 'Em Almada tem baile no cais, mas nem sinal de serra. A fadista falou em palácio, não em concertina.' }
  };
  var QUEM = {
    titulo: 'Quem roubou os bondes?', fala: 'São três marcas: luvas roxas, bigode torto e assobio de trás pra frente. Só um tem as três.',
    certo: 'Barão do Trilho, gerente da Mão Leve! "Prendam-me… se alcançarem o último bonde!"', botao: 'Atrás dele, em Belém!',
    maestro: { nome: 'Maestro Sem Orquestra', img: 'maestro-sem-orquestra-bolsa', nao: '"Eu só roubo a cena, minha senhora." Luvas e assobio ele tem. Mas cadê o bigode?' },
    conde: { nome: 'Conde de Quase Nada', img: 'conde-de-quase-nada-bolsa', nao: '"Luvas? Vendi no inverno passado." O bigode é torto e ele assobia, mas as mãos estão peladas.' },
    colecionador: { nome: 'Colecionador de Azulejo', img: 'colecionador-de-azulejo-bolsa', nao: 'Luvas roxas, bigode torto… e nem um pio. Ele não sabe assobiar. Nem pra frente.' },
    barao: { nome: 'Barão do Trilho', img: 'barao-do-trilho-bolsa' }
  };

  // cases 2 and 3 (docs/SPEC.md): same screens, other answers
  var ONDE2 = {
    titulo: 'Para onde foram as ondas?', fala: 'Peixe fresco nas caixas e quarenta sacos de vento. Confira o caderno e escolha o destino.',
    certo: 'Na mosca! O cheiro de sardinha confirma, e o Caio já está com fome.', botao: 'Ir para Sesimbra',
    sesimbra: { nome: 'Sesimbra', nota: 'Porto, peixe e castelo no alto', img: 'fundo-sesimbra-loop' },
    arrabida: { nome: 'Arrábida', nota: 'Serra e enseada quieta', img: 'fundo-arrabida-loop', nao: 'Na Arrábida tem serra, silêncio e um pássaro de mau humor. Porto com castelo no alto, não. Releia o que o vento contou.' },
    setubal: { nome: 'Setúbal', nota: 'Barcos pintados e golfinhos', img: 'fundo-setubal-loop', nao: 'Em Setúbal os golfinhos estão de folga e o castelo não olha para o porto de pesca. Olhe de novo as pistas do vento e do peixe.' }
  };
  var QUEM2 = {
    titulo: 'Quem roubou as ondas?', fala: 'São três marcas: dois chinelos do pé esquerdo, coco com canudo e soluço. Só um tem as três.',
    certo: 'Almirante Banheira, gerente da Mão Leve! "O mar é grande demais para... hic... ficar solto!"', botao: 'Abrir as garrafas!',
    surfista: { nome: 'Surfista de Secador', img: 'surfista-de-secador-bolsa', nao: '"Soluço desmancha o topete, querida." Chinelos e coco ele tem. Mas não soluça nem de susto.' },
    mergulhador: { nome: 'Mergulhador de Aquário', img: 'mergulhador-de-aquario-bolsa', nao: 'Coco na mão, soluço de bolha... e nadadeiras nos pés. As pegadas eram de chinelo.' },
    sereio: { nome: 'Sereio de Aluguel', img: 'sereio-de-aluguel-bolsa', nao: 'Soluça e anda com dois chinelos esquerdos debaixo da cauda. Mas ele só bebe caldo de sardinha: nada de coco.' },
    almirante: { nome: 'Almirante Banheira', img: 'almirante-banheira-bolsa' }
  };
  var ONDE3 = {
    titulo: 'Para onde fugiu o livro?', fala: 'As pegadas cheiram a sal. Confira o caderno e escolha o destino.',
    certo: 'Isso! Lá as pedras parecem páginas empilhadas. O livro se sentiu em casa.', botao: 'Ir para Peniche',
    peniche: { nome: 'Peniche', nota: 'Mar e pedras em camadas', img: 'fundo-peniche-loop' },
    nazare: { nome: 'Nazaré', nota: 'Falésia, farol e onda gigante', img: 'fundo-nazare-loop', nao: 'Na Nazaré tem sal de sobra, mas a falésia é lisa como capa nova. A livreira falou em pedras que parecem páginas.' },
    tomar: { nome: 'Tomar', nota: 'Castelo, enigmas e laranjas', img: 'fundo-tomar-loop', nao: 'Tomar fica longe do mar. Se as pegadas cheiram a sal, o livro foi molhar os pés.' }
  };
  var QUEM3 = {
    titulo: 'Quem persegue o livro?', fala: 'São três marcas: óculos de uma lente só, dedos de tinta verde e espirro com vírgula. Só uma pessoa tem as três.',
    certo: 'Dona Errata, gerente da Mão Leve! "Esse final está errado e eu vou, atchim, corrigir!"', botao: 'Salvar o final!',
    bibliotecario: { nome: 'Bibliotecário Barulhento', img: 'bibliotecario-barulhento-bolsa', nao: 'Uma lente só e dedos verdes, sim. Mas ele espirra tão alto que cai estante, e nenhuma vírgula junto.' },
    poeta: { nome: 'Poeta de Rima Pobre', img: 'poeta-de-rima-pobre-bolsa', nao: 'Tinta nos dedos e vírgula no espirro. Só que ele enxerga muito bem, infelizmente para os poemas.' },
    tradutora: { nome: 'Tradutora de Mímica', img: 'tradutora-de-mimica-bolsa', nao: 'Uma lente e espirro com vírgula. Mas as luvas dela estão branquinhas: nem um pingo de tinta.' },
    errata: { nome: 'Dona Errata', img: 'dona-errata-bolsa' }
  };
  var ONDE4 = {
    titulo: 'Para onde levaram o azul?', fala: 'Um caminhão cheio de azul passou pela cidade. Confira o caderno e escolha o destino.',
    certo: 'Acertou! Chegando lá, o forno está quente, o azulejo está branco e o Caio já achou o queijo.', botao: 'Ir para Azeitão',
    azeitao: { nome: 'Azeitão', nota: 'Fábrica de azulejos e queijo', img: 'fundo-azeitao-loop' },
    palmela: { nome: 'Palmela', nota: 'Castelo no morro e moinhos', img: 'fundo-palmela-loop', nao: 'Em Palmela tem castelo, moinho e muita farinha. Forno de azulejo, nenhum. Olhe de novo a foto do caminhão.' },
    evora: { nome: 'Évora', nota: 'Templo, praça e sol forte', img: 'fundo-evora-loop', nao: 'Em Évora o único forno é a praça ao meio-dia. O caminhão procurava um lugar que assa azulejo e cheira a queijo.' }
  };
  var QUEM4 = {
    titulo: 'Quem apagou os azulejos?', fala: 'São três marcas: galochas brancas, cheiro de limão e risada com eco. Só uma pessoa tem as três.',
    certo: 'Madame Alvejante, gerente da Mão Leve! "Cidade limpa é cidade branca! Ca, ca, ca!" O eco riu junto.', botao: 'Abrir a torneira do azul!',
    fotografo: { nome: 'Fotógrafo de Dedo na Lente', img: 'fotografo-de-dedo-na-lente-bolsa', nao: 'Galochas brancas e perfume de limão ele tem. Mas a risada sai igual às fotos: abafada, sem eco nenhum.' },
    pintor: { nome: 'Pintor de Meia Parede', img: 'pintor-de-meia-parede-bolsa', nao: 'Limão ele usa para tirar tinta, e a risada ecoa pela metade. Só que as botas dele têm todas as cores, menos branco.' },
    confeiteiro: { nome: 'Confeiteiro de Açúcar Fino', img: 'confeiteiro-de-acucar-fino-bolsa', nao: 'Galochas de cozinha e risada de panela vazia, sim. Mas ele cheira a baunilha: limão estraga o ponto do doce.' },
    alvejante: { nome: 'Madame Alvejante', img: 'madame-alvejante-bolsa' }
  };
  var ONDE5 = {
    titulo: 'Para onde foi a mala verdadeira?', fala: 'A mala do leilão era falsa. A verdadeira atravessou o rio. Confira o caderno e escolha o destino.',
    certo: 'Acertou! Duzentos flamingos olham para a Rosângela. Nenhum diz uma palavra.', botao: 'Ir para Alcochete',
    montijo: { nome: 'Montijo', nota: 'Do outro lado da ponte', img: 'fundo-ponte-loop', nao: 'No Montijo ninguém viu pena cor-de-rosa, só gaivota de mau humor. Olhe de novo o que havia dentro da mala falsa.' },
    cacilhas: { nome: 'Cacilhas', nota: 'Cais, barcos e peixe na brasa', img: 'fundo-barreiro-loop', nao: 'Em Cacilhas tem sal, mas é no peixe. E a única pena é a do espanador. Falta uma ave cor-de-rosa nessa história.' },
    alcochete: { nome: 'Alcochete', nota: 'Salinas e aves de perna comprida', img: 'fundo-alcochete-loop' }
  };
  var QUEM5 = {
    titulo: 'Quem levou a mala da Diretoria?', fala: 'São três marcas: etiqueta no pescoço, sapato que range e sotaque inventado. Só uma pessoa tem as três.',
    certo: 'O Comandante Sem Bagagem, piloto da Mão Leve! "Senhorrras e senhorrres, aperrrtem os cintos!" O sapato rangeu na hora.', botao: 'Correr para a pista!',
    leiloeiro: { nome: 'Leiloeiro Afobado', img: 'leiloeiro-afobado-bolsa', nao: 'Etiqueta no pescoço e sapato que range ele tem. Mas fala tão rápido que não sobra tempo para inventar sotaque.' },
    maquinista: { nome: 'Maquinista de Brinquedo', img: 'maquinista-de-brinquedo-bolsa', nao: 'Sapato de mola e sotaque de lugar nenhum, sim. Só que no pescoço dele não tem etiqueta nenhuma.' },
    piloto: { nome: 'Piloto de Simulador', img: 'piloto-de-simulador-bolsa', nao: 'Etiqueta e sotaque inventado, confere. Mas o sapato dele é engraxado e não faz barulho nenhum.' },
    comandante: { nome: 'Comandante Sem Bagagem', img: 'comandante-sem-bagagem-bolsa' }
  };
  var TELAS = { onde: ONDE, quem: QUEM, onde2: ONDE2, quem2: QUEM2, onde3: ONDE3, quem3: QUEM3, onde4: ONDE4, quem4: QUEM4, onde5: ONDE5, quem5: QUEM5 };
  var ABRE = { 1: 'Lisboa ficou sem bondes.', 2: 'O mar amanheceu sem ondas.', 3: 'O livro mais antigo de Lisboa fugiu.', 4: 'Os azulejos de Lisboa amanheceram brancos.', 5: 'A mala da Diretoria sumiu no meio de quinhentas iguais.' };

  var host = null, box = null, back = null;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function but(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
  function S() { return host.state(); }
  function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  function notes(inn) {
    var n = el('div', 'mc-notas'), u = el('ul'); n.appendChild(el('b', '', '🕵️ Caderno do caso'));
    host.L.mundoPistas(S()).forEach(function (t) { u.appendChild(el('li', '', t)); });
    n.appendChild(u); inn.appendChild(n);
  }
  function decide(porta) {
    var d = TELAS[porta], lugar = /^onde/.test(porta), inn = el('div', 'mc-in'), h = el('h2', '', d.titulo), f = el('p', 'mc-fala', d.fala), g = el('div', lugar ? 'mc-tres' : 'mc-tres mc-dois');
    f.setAttribute('aria-live', 'polite'); h.tabIndex = -1;
    box.textContent = ''; box.appendChild(but('mc-x', 'Fechar ✕', close)); box.appendChild(inn); inn.appendChild(h); inn.appendChild(f);
    host.L.MUNDO.opcoes[porta].forEach(function (k) {
      var o = d[k], b = but('mc-op' + (lugar ? ' mc-lugar' : ''), '', function () {
        var r = host.L.mundoGuess(S(), k); if (r === null) return; host.save();
        if (!r) { b.disabled = true; f.textContent = o.nao; f.classList.remove('mc-erro'); void f.offsetWidth; f.classList.add('mc-erro'); box.scrollTop = 0; return; }
        host.hit('mundo-' + porta); f.textContent = d.certo; g.remove(); box.scrollTop = 0;
        var to = host.L.openPhases(S()) - 1, go = but('mc-b', d.botao, function () { close(); host.go(to); }); f.after(go); go.focus();
      });
      b.dataset.id = k;
      if (lugar) { var i = el('i'); i.style.backgroundImage = 'url(' + ART + o.img + '.png)'; i.style.backgroundPosition = '25% 50%'; b.appendChild(i); } else { var im = el('img'); im.src = ART + o.img + '.png'; im.alt = ''; b.appendChild(im); }
      b.appendChild(el('b', '', o.nome));
      if (o.nota) b.appendChild(el('span', '', o.nota));
      g.appendChild(b);
    });
    inn.appendChild(g); notes(inn); h.focus({ preventScroll: true });
  }
  function key(e) {
    if (e.key === 'Escape') { close(); return; }
    if (e.key !== 'Tab') return;
    var f = box.querySelectorAll('button:not(:disabled)'), a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
  function land() { // after the reveal (watched or skipped): the world opens and she lands in Alfama
    if (!host.L.mundoStart(S())) return; host.save(); host.hit('mundo-abriu'); host.go(host.L.MUNDO.first); if (window.RoleCenaSP && host.L.lxReady(S())) window.RoleCenaSP.open('lx');
  }
  function open() {
    if (!host || box) return false;
    if (host.L.mundoReady(S())) { if (window.RoleVirada) window.RoleVirada.play(land); else land(); return true; }
    var p = host.L.mundoPorta(S()); if (!p) return false;
    var caso = host.L.MUNDO.casos.filter(function (c) { return c.onde === p || c.quem === p; })[0];
    back = document.activeElement; box = el('div', 'mc'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', caso.nome);
    document.body.appendChild(box); document.addEventListener('keydown', key); decide(p); return true;
  }
  function close() { if (!box) return; document.removeEventListener('keydown', key); box.remove(); box = null; if (back && back.focus) back.focus(); host.closed(); }
  function card(cur) {
    if (!host) return '';
    var L = host.L, s = S();
    if (L.mundoReady(s)) return '<button type="button" class="mc-card" data-act="mundo"><img src="video/virada-poster.jpg" alt=""><span><b>👜 A bolsa está fazendo bip</b>O forro rasgou na chegada e tem uma luz lá dentro. Abrir?</span></button>';
    if (!s.mundo || !L.PHASES[cur] || !L.PHASES[cur].mundo) return '';
    var c = L.mundoCaso(cur), l = L.mundoPistas(s, c), p = L.mundoPorta(s), tot = c.ate - c.de;
    if (p !== c.onde && p !== c.quem) p = ''; // the decision of another case is shown on that case's phases
    return '<div class="goal mu-cad"><b>🕵️ Caso ' + c.n + ' · ' + c.nome + '</b><small>Caderno: ' + l.length + ' de ' + tot + ' pistas</small>' +
      (l.length ? '<ul>' + l.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '<small>' + ABRE[c.n] + ' Cumpra a meta da fase para ganhar a primeira pista.</small>') +
      (p ? '<button type="button" class="btn primary" data-act="mundo">' + (p === c.onde ? 'Escolher o destino' : 'Fazer a acusação') + '</button>' : '') + '</div>';
  }
  function start(h) {
    host = h; var st = el('style');
    st.textContent = '.mu-cad ul{margin:8px 0;padding-left:20px;font-size:13px;line-height:1.45}.mu-cad small{display:block}.mc-tres.mc-dois{grid-template-columns:repeat(2,minmax(0,1fr))}.mc-dois .mc-op img{height:136px}';
    document.head.appendChild(st);
  }
  window.RoleMundo = { start: start, open: open, close: close, card: card, ONDE: ONDE, QUEM: QUEM, TELAS: TELAS };
})();
