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
    var d = porta === 'onde' ? ONDE : QUEM, inn = el('div', 'mc-in'), h = el('h2', '', d.titulo), f = el('p', 'mc-fala', d.fala), g = el('div', porta === 'onde' ? 'mc-tres' : 'mc-tres mc-dois');
    f.setAttribute('aria-live', 'polite'); h.tabIndex = -1;
    box.textContent = ''; box.appendChild(but('mc-x', 'Fechar ✕', close)); box.appendChild(inn); inn.appendChild(h); inn.appendChild(f);
    host.L.MUNDO.opcoes[porta].forEach(function (k) {
      var o = d[k], b = but('mc-op' + (porta === 'onde' ? ' mc-lugar' : ''), '', function () {
        var r = host.L.mundoGuess(S(), k); if (r === null) return; host.save();
        if (!r) { b.disabled = true; f.textContent = o.nao; f.classList.remove('mc-erro'); void f.offsetWidth; f.classList.add('mc-erro'); box.scrollTop = 0; return; }
        host.hit('mundo-' + porta); f.textContent = d.certo; g.remove(); box.scrollTop = 0;
        var to = host.L.openPhases(S()) - 1, go = but('mc-b', d.botao, function () { close(); host.go(to); }); f.after(go); go.focus();
      });
      b.dataset.id = k;
      if (porta === 'onde') { var i = el('i'); i.style.backgroundImage = 'url(' + ART + o.img + '.png)'; i.style.backgroundPosition = '25% 50%'; b.appendChild(i); } else { var im = el('img'); im.src = ART + o.img + '.png'; im.alt = ''; b.appendChild(im); }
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
    if (!host.L.mundoStart(S())) return; host.save(); host.hit('mundo-abriu'); host.go(host.L.MUNDO.first);
  }
  function open() {
    if (!host || box) return false;
    if (host.L.mundoReady(S())) { if (window.RoleVirada) window.RoleVirada.play(land); else land(); return true; }
    var p = host.L.mundoPorta(S()); if (!p) return false;
    back = document.activeElement; box = el('div', 'mc'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'O Roubo dos Bondes');
    document.body.appendChild(box); document.addEventListener('keydown', key); decide(p); return true;
  }
  function close() { if (!box) return; document.removeEventListener('keydown', key); box.remove(); box = null; if (back && back.focus) back.focus(); host.closed(); }
  function card(cur) {
    if (!host) return '';
    var L = host.L, s = S();
    if (L.mundoReady(s)) return '<button type="button" class="mc-card" data-act="mundo"><img src="video/virada-poster.jpg" alt=""><span><b>👜 A bolsa está fazendo bip</b>O forro rasgou na chegada e tem uma luz lá dentro. Abrir?</span></button>';
    if (!s.mundo || !L.PHASES[cur] || !L.PHASES[cur].mundo) return '';
    var l = L.mundoPistas(s), p = L.mundoPorta(s), tot = L.PHASES.filter(function (x) { return x.mundo; }).length;
    return '<div class="goal mu-cad"><b>🕵️ Caso 1 · O Roubo dos Bondes</b><small>Caderno: ' + l.length + ' de ' + tot + ' pistas</small>' +
      (l.length ? '<ul>' + l.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '<small>Lisboa ficou sem bondes. Cumpra a meta da fase para ganhar a primeira pista.</small>') +
      (p ? '<button type="button" class="btn primary" data-act="mundo">' + (p === 'onde' ? 'Escolher o destino' : 'Fazer a acusação') + '</button>' : '') + '</div>';
  }
  function start(h) {
    host = h; var st = el('style');
    st.textContent = '.mu-cad ul{margin:8px 0;padding-left:20px;font-size:13px;line-height:1.45}.mu-cad small{display:block}.mc-tres.mc-dois{grid-template-columns:repeat(2,minmax(0,1fr))}.mc-dois .mc-op img{height:136px}';
    document.head.appendChild(st);
  }
  window.RoleMundo = { start: start, open: open, close: close, card: card, ONDE: ONDE, QUEM: QUEM };
})();
