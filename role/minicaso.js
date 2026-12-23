/* Rolê: the minicase "A Bolsa Trocada" (docs/PILOTO_BOLSA.md, part A), as comic screens: talk to three witnesses,
   choose where she went, choose who she is. The rules and the save (s.caso) are in logic.js; this file only shows them.
   Closing at any point keeps the clues. ?caso=demo (this PC only) plays it on a made-up game and saves nothing. */
(function () {
  'use strict';
  var ART = 'art/game/';
  var INTRO = ['Lapa, sexta à noite. A Rosângela desce a escadaria com pressa e… PÁ!', '"Ai, desculpa!" "Magina, querida!" A moça some na multidão antes de a Rosângela achar o sapato.', 'A bolsa é igualzinha. O peso é igualzinho. Só que esta aqui está cheia de naftalina.', 'Trocaram as bolsas! Alguém deve ter visto para onde ela foi.'];
  var FIM = ['Central do Brasil, plataforma 4. "Essa bolsa é minha!" "Que coincidência, a minha é igual!" Destrocadas.', 'A moça pula no trem e deixa cair um cartão: só o desenho de uma mão. Nem telefone tem.', 'A bolsa faz bip. "…confirmado… ela ainda não sabe…"', 'Rosângela dá dois tapinhas na bolsa: "Esse rádio pega até novela."'];
  var QUEM = {
    ambulante: { nome: 'Ambulante', img: 'ambulante', fala: 'Foi pra um lugar com trilho. E ainda reclamou do horário!', nota: 'Foi para um lugar com trilho' },
    musico: { nome: 'Músico', img: 'caso-musico', fala: 'Chapéu verde. Desafinou até o assobio.', nota: 'Usa chapéu verde' },
    porteiro: { nome: 'Porteiro', img: 'f3-porteirobar', fala: 'Cheiro de naftalina. Isso não é daqui.', nota: 'Cheira a naftalina' }
  };
  var ONDE = {
    central: { nome: 'Central do Brasil', nota: 'Trens e um relógio enorme', bg: 'fundo-central-loop' },
    leme: { nome: 'Leme', nota: 'Mar, areia e maromba', bg: 'fundo-copacabana', nao: 'No Leme só tem mar, areia e gente levantando peso. O Ambulante grita de longe: "Trilho, dona! TRILHO!"' },
    maracana: { nome: 'Maracanã', nota: 'Rampa e arquibancada', bg: 'fundo-rampa-loop', nao: 'No Maracanã ninguém reclama do horário, só do juiz. O Ambulante insiste: "Ela perguntou do próximo trem!"' }
  };
  var SUSP = {
    traca: { nome: 'Dona Traça', nota: 'Chapéu verde, casaco de naftalina' },
    perfume: { nome: 'Madame Borrifo', nota: 'Chapéu verde, banho de perfume', nao: 'Ela abre a bolsa: catorze perfumes. "Naftalina, eu? Que ofensa!" O Porteiro confirma de longe: era naftalina.' },
    roxa: { nome: 'Dona Berinjela', nota: 'Chapéu roxo, casaco de naftalina', nao: 'A bolsa é dela mesmo, com foto do gato e tudo. O Músico balança a cabeça: "Verde, dona! O chapéu era VERDE!"' }
  };
  var ORDEM = ['perfume', 'traca', 'roxa'];

  var css = '.mc{position:fixed;inset:0;z-index:9500;background:#14102a;color:#fff;overflow:auto;font:600 15px/1.4 system-ui,sans-serif}' +
    '.mc-in{min-height:100%;box-sizing:border-box;max-width:560px;margin:auto;display:flex;flex-direction:column;justify-content:center;gap:12px;padding:calc(62px + env(safe-area-inset-top)) 12px calc(16px + env(safe-area-inset-bottom))}' +
    '.mc h2{margin:0;text-align:center;font:900 22px/1.15 "Arial Black",Impact,sans-serif;text-wrap:balance}.mc p{margin:0}' +
    '.mc-x{position:fixed;z-index:2;right:12px;top:calc(10px + env(safe-area-inset-top));min-height:44px;background:#fff;color:#2C2C2A;border:2px solid #000;border-radius:22px;padding:0 16px;font:700 14px/1 system-ui,sans-serif;cursor:pointer}' +
    '.mc-quadro{position:relative;aspect-ratio:3/2;overflow:hidden;border:4px solid #fff;border-radius:8px;box-shadow:6px 6px 0 #000;background:#2a2150}' +
    '.mc-quadro img{width:100%;height:100%;object-fit:cover;display:block;animation:mcZoom 9s ease-out both}.mc-pa img{animation:mcPa .45s ease-in-out .1s 2,mcZoom 9s ease-out both}' +
    '@keyframes mcZoom{from{transform:scale(1)}to{transform:scale(1.1)}}@keyframes mcPa{25%{translate:-7px 3px}75%{translate:7px -3px}}' +
    '.mc-fala{background:#FFFDF6;color:#2C2C2A;border:3px solid #000;border-radius:12px;padding:12px;min-height:66px;box-sizing:border-box;text-align:center;display:flex;align-items:center;justify-content:center}' +
    '.mc-tres{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}' +
    '.mc-op{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0;background:#FFFDF6;color:#2C2C2A;border:3px solid #000;border-radius:12px;padding:6px 4px 8px;font:inherit;font-size:12px;line-height:1.25;text-align:center;cursor:pointer;transition:transform .15s}' +
    '.mc-op:active{transform:scale(.97)}.mc-op img{height:150px;max-width:100%;object-fit:contain}.mc-op b{font-size:14px;line-height:1.15}.mc-op:disabled{opacity:.45;cursor:default}' +
    '.mc-op.ok{background:#CDEBC0}.mc-op.ok::after{content:"✓";position:absolute;top:4px;right:6px;font-weight:900;color:#0F6E56;font-size:18px}' +
    '.mc-lugar{align-items:stretch;padding:6px}.mc-lugar i{display:block;height:92px;border:2px solid #000;border-radius:6px;background-size:cover;background-position:50% 50%}' +
    '.mc-notas{background:#FAC775;color:#2C2C2A;border:3px solid #000;border-radius:12px;padding:10px 12px}.mc-notas b{display:block;margin-bottom:4px}.mc-fig{text-align:center}.mc-fig img{display:block;width:148px;margin:0 auto 8px;border:3px solid #000;border-radius:8px;transform:rotate(-3deg)}.mc-notas ul{margin:0;padding-left:20px}' +
    '.mc-b{min-height:50px;font:900 16px/1.1 "Arial Black",Impact,sans-serif;background:#FAC775;color:#2C2C2A;border:3px solid #000;border-radius:12px;padding:12px 18px;cursor:pointer;box-shadow:0 4px 0 #000}' +
    '.mc-erro{animation:mcPa .3s 2}.mc button:focus-visible{outline:4px solid #3FF0D8;outline-offset:2px}' +
    '.mc-card{display:flex;gap:10px;align-items:center;width:100%;box-sizing:border-box;margin:10px 0;padding:10px;text-align:left;font:inherit;color:#fff;background:#2a1a52;border:3px solid var(--line,#2C2C2A);border-radius:12px;cursor:pointer}' +
    '.mc-card img{width:92px;aspect-ratio:3/2;object-fit:cover;border:2px solid #fff;border-radius:6px;flex:none}.mc-card span{display:grid;gap:2px;font-size:13px;line-height:1.3}.mc-card b{font-size:15px;color:#FAC775}' +
    '@media (max-width:359px){.mc-op img{height:120px}.mc-op{font-size:11px}}' +
    '@media (prefers-reduced-motion:reduce){.mc *{animation:none!important;transition:none!important}}';

  var host = null, box = null, back = null, replay = false;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function but(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; }
  function pic(name) { var i = el('img'); i.src = ART + name + (/\.jpg$/.test(name) ? '' : '.png'); i.alt = ''; return i; }
  function S() { return host.state(); }
  function step() { return host.L.casoStep(S()); }

  function screen(title) {
    var inn = el('div', 'mc-in'); box.textContent = '';
    box.appendChild(but('mc-x', 'Fechar ✕', close)); box.appendChild(inn);
    if (title) { var h = el('h2', '', title); h.tabIndex = -1; inn.appendChild(h); }
    box.scrollTop = 0; return inn;
  }
  function speech(text) { var f = el('p', 'mc-fala', text); f.setAttribute('aria-live', 'polite'); return f; }
  function notes(inn) {
    var c = S().caso; if (!c || !c.p.length) return;
    var n = el('div', 'mc-notas'), u = el('ul'); n.appendChild(el('b', '', '🕵️ Caderninho'));
    host.L.CASO.quem.forEach(function (k) { if (c.p.indexOf(k) >= 0) u.appendChild(el('li', '', QUEM[k].nota)); });
    n.appendChild(u); inn.appendChild(n);
  }
  // comic panels: one picture, several lines; the button moves on
  function panels(img, lines, last, then, fx) {
    var i = 0, inn = screen(''), q = el('div', 'mc-quadro' + (fx || '')), f = speech(lines[0]);
    q.appendChild(pic(img));
    var b = but('mc-b', lines.length > 1 ? 'Continuar' : last, function () {
      i += 1; if (i >= lines.length) { then(); return; }
      f.textContent = lines[i]; b.textContent = i === lines.length - 1 ? last : 'Continuar';
    });
    inn.appendChild(q); inn.appendChild(f); inn.appendChild(b); b.focus();
  }

  function intro() {
    panels('caso-esbarrao.jpg', INTRO, replay ? 'Ver o final' : 'Investigar', function () {
      if (replay) { fim(0); return; }
      if (!S().caso) { host.L.casoStart(S()); host.save(); host.hit('caso-abriu'); }
      go();
    }, ' mc-pa');
  }
  function pistas(said) {
    var inn = screen('Quem viu a moça?'), g = el('div', 'mc-tres'), c = S().caso, all = step() !== 'pistas';
    inn.appendChild(speech(said ? QUEM[said].nome + ': "' + QUEM[said].fala + '"' : 'Toque em cada testemunha. Cada uma lembra de uma coisa.'));
    host.L.CASO.quem.forEach(function (k) {
      var b = but('mc-op' + (c.p.indexOf(k) >= 0 ? ' ok' : ''), '', function () { host.L.casoAsk(S(), k); host.save(); pistas(k); });
      b.dataset.quem = k; b.setAttribute('aria-label', 'Falar com: ' + QUEM[k].nome + (c.p.indexOf(k) >= 0 ? ' (já falou)' : ''));
      b.appendChild(pic(QUEM[k].img)); b.appendChild(el('b', '', QUEM[k].nome)); g.appendChild(b);
    });
    inn.appendChild(g); notes(inn);
    if (all) inn.appendChild(but('mc-b', 'Já sei para onde ir', function () { onde(); }));
    focus(said && !all ? '[data-quem="' + said + '"]' : all ? '.mc-b' : 'h2');
  }
  function options(title, ask, ids, data, draw, retry, right) {
    var inn = screen(title), g = el('div', 'mc-tres'), f = speech(ask);
    inn.appendChild(f);
    ids.forEach(function (k) {
      var b = but('mc-op', '', function () {
        var r = host.L.casoGuess(S(), k); if (!r) return; host.save();
        if (r.ok) { right(r); return; }
        b.disabled = true; f.textContent = data[k].nao; f.classList.remove('mc-erro'); void f.offsetWidth; f.classList.add('mc-erro'); box.scrollTop = 0; retry();
      });
      b.dataset.id = k; draw(b, k); b.appendChild(el('b', '', data[k].nome)); b.appendChild(el('span', '', data[k].nota)); g.appendChild(b);
    });
    inn.appendChild(g); notes(inn); focus('h2');
  }
  function onde() {
    options('Para onde ela foi?', 'Confira o caderninho e escolha o lugar.', host.L.CASO.onde, ONDE, function (b, k) {
      b.className += ' mc-lugar'; var i = el('i'); i.style.backgroundImage = 'url(' + ART + ONDE[k].bg + '.png)'; b.appendChild(i);
    }, function () {}, function () { quem(); });
  }
  function quem() {
    options('Qual delas está com a sua bolsa?', 'Central do Brasil, hora do rush. Três moças, três bolsas iguais.', ORDEM, SUSP, function (b, k) { b.appendChild(pic('caso-' + k)); },
      function () {}, function (r) { host.hit('caso-fim'); fim(r.grana); });
  }
  function fim(grana) {
    panels('caso-cartao.jpg', FIM, replay ? 'Fechar' : 'Pegar o prêmio', function () {
      if (replay) { close(); return; }
      var inn = screen('Caso encerrado!'), c = S().caso;
      inn.appendChild(speech(c.erros ? 'A bolsa voltou para casa. Quem erra e tenta de novo também é detetive.' : 'De primeira, sem errar nenhuma! Detetive nata.'));
      inn.appendChild(el('h2', '', '+' + host.fmt(grana) + ' grana'));
      var n = el('div', 'mc-notas mc-fig'); n.appendChild(pic('caso-cartao')); n.appendChild(el('b', '', 'Figurinha: Cartão da Mão')); n.appendChild(el('span', '', 'Um cartão com uma mão desenhada. De quem será? Está guardado na Mochila.')); inn.appendChild(n);
      inn.appendChild(but('mc-b', 'Voltar ao rolê', close)); focus('.mc-b');
    });
  }
  function focus(sel) { var e = box.querySelector(sel); if (e) e.focus({ preventScroll: true }); }
  function go() { var s = step(); if (s === 'intro' || s === 'fim') intro(); else if (s === 'pistas') pistas(); else if (s === 'onde') onde(); else quem(); }
  function key(e) {
    if (e.key === 'Escape') { close(); return; }
    if (e.key !== 'Tab') return;
    var f = box.querySelectorAll('button:not(:disabled)'), a = f[0], z = f[f.length - 1]; // keep the keyboard inside the scene
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
  function open() {
    if (box || !host) return false;
    replay = step() === 'fim'; if (!replay && !host.L.casoReady(S())) return false;
    back = document.activeElement;
    box = el('div', 'mc'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'A Bolsa Trocada');
    document.body.appendChild(box); document.addEventListener('keydown', key); go(); return true;
  }
  function close() { if (!box) return; document.removeEventListener('keydown', key); box.remove(); box = null; if (back && back.focus) back.focus(); if (host.closed) host.closed(); }
  function card() { // on the Rolê tab while the case is open
    if (!host || !host.L.casoReady(S())) return '';
    var s = step(), n = S().caso ? S().caso.p.length : 0;
    return '<button type="button" class="mc-card" data-act="caso"><img src="' + ART + 'caso-esbarrao.jpg" alt=""><span><b>🕵️ A Bolsa Trocada</b>' +
      (s === 'intro' ? 'Trocaram a bolsa da Rosângela na Lapa! Um caso rápido, com prêmio.' : s === 'pistas' ? 'Continue o caso: ' + n + ' de 3 pistas.' : s === 'onde' ? 'Você já tem as pistas. Para onde ela foi?' : 'Falta descobrir quem é.') + '</span></button>';
  }
  function start(h) { host = h; var st = el('style'); st.textContent = css; document.head.appendChild(st); }
  window.RoleCaso = { start: start, open: open, close: close, card: card, QUEM: QUEM, ONDE: ONDE, SUSP: SUSP, ORDEM: ORDEM, INTRO: INTRO, FIM: FIM };
})();
