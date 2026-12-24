/* Rolê: first-visit tutorial (owner, 2 Dec: "um tutorial simples explicando a mecânica na primeira vez").
   Self-contained like opening.js: its own styles, touches nothing in game.js.
   Five short steps, each one spotlights a part of the screen. Shown once, after the opening video and
   any game modal close. "Como jogar" in the footer shows it again. Skipped in ?selftest and with ?notuto. */
(function () {
  'use strict';
  var KEY = 'role_tuto_v1';
  var q = location.search;
  if (q.indexOf('selftest') >= 0 || q.indexOf('notuto') >= 0) return;

  function seen() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function markSeen() { try { localStorage.setItem(KEY, '1'); } catch (e) { /* private mode: fine */ } }

  var STEPS = [
    { sel: '.stage-wrap', title: 'Seu herói se vira sozinho',
      text: 'Na praia, o jogador de altinha encara os vilões da orla. No Centro, a Rosângela corre atrás do ladrão. Você não precisa tocar em nada.' },
    { sel: '.hud', title: 'Vida, Pique e Nível',
      text: 'Cada vitória dá XP e grana. O Pique é a energia do rolê (8h): quando acaba, o herói descansa uns 20 minutos e volta sozinho.' },
    { sel: '.track', tab: 'role', title: 'O Caminho do Rolê',
      text: 'Cada fase tem uma meta. Cumpriu, a próxima fase abre. Toque numa bolinha aberta para mudar de fase.' },
    { sel: '#tabs', title: 'Gaste a grana',
      text: 'Na Loja tem bola, abadá, tênis, toalha e óculos. Em Negócios ficam o Quiosque do Seu Tião, com pratos de efeitos (e brincadeiras), e os outros negócios que rendem grana. A Mochila mostra o que você tem.' },
    { sel: '#btnRole', title: 'Pode fechar o jogo!',
      text: 'O rolê continua sem você por até 8h. Volte depois para ver o que aconteceu. Este botão pausa o rolê.' }
  ];

  var css = document.createElement('style');
  css.textContent =
    '.tuto-ring{position:fixed;z-index:9990;border:3px solid #FAC775;border-radius:12px;pointer-events:none;' +
    'box-shadow:0 0 0 9999px rgba(20,16,10,.62);transition:all .25s ease}' +
    '.tuto-block{position:fixed;inset:0;z-index:9989}' +
    '.tuto-card{position:fixed;z-index:9991;left:16px;width:calc(100vw - 32px);max-width:340px;box-sizing:border-box;' +
    'background:#FFF8EC;color:#2C2C2A;border:3px solid #2C2C2A;border-radius:14px;box-shadow:0 5px 0 #2C2C2A;padding:14px 16px 12px;' +
    'font:15px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif}' +
    '.tuto-card h3{margin:0 0 6px;font-size:17px}' +
    '.tuto-card p{margin:0 0 12px}' +
    '.tuto-row{display:flex;align-items:center;gap:8px}' +
    '.tuto-dots{flex:1;font-size:12px;color:#6b6a65;letter-spacing:2px}' +
    '.tuto-card button{font:inherit;font-weight:700;cursor:pointer;border-radius:9px}' +
    '.tuto-skip{background:none;border:0;color:#6b6a65;text-decoration:underline;padding:8px 4px}' +
    '.tuto-next{background:#FAC775;border:2px solid #2C2C2A;box-shadow:0 3px 0 #2C2C2A;padding:9px 16px}' +
    '.tuto-next:active{transform:translateY(2px);box-shadow:0 1px 0 #2C2C2A}';
  document.head.appendChild(css);

  var ring, card, block, idx = 0, waiting = false; // waiting: the first-visit tutorial has not opened yet

  function busy() {
    var m = document.getElementById('modal');
    return !!document.querySelector('.intro') || (m && !m.hidden);
  }

  function close(done) {
    waiting = false;
    if (!seen() && window.__roleHit) window.__roleHit(done === true ? 'm-tuto-done' : 'm-tuto-skip');
    markSeen();
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', place, true);
    document.removeEventListener('keydown', onKey);
    [ring, card, block].forEach(function (el) { if (el && el.parentNode) el.parentNode.removeChild(el); });
    ring = card = block = null;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function onKey(e) { if (e.key === 'Escape') close(false); }

  function target() { return document.querySelector(STEPS[idx].sel); }

  function place() {
    var el = target();
    if (!el || !ring) return;
    var r = el.getBoundingClientRect(), pad = 6, vh = window.innerHeight;
    ring.style.left = (r.left - pad) + 'px';
    ring.style.top = (r.top - pad) + 'px';
    ring.style.width = (r.width + pad * 2) + 'px';
    ring.style.height = (r.height + pad * 2) + 'px';
    var vw = document.documentElement.clientWidth || window.innerWidth;
    card.style.left = Math.max(16, (Math.min(vw, window.innerWidth) - card.offsetWidth) / 2) + 'px';
    var ch = card.offsetHeight, below = vh - r.bottom, gap = 14;
    if (below >= ch + gap * 2) card.style.top = Math.min(vh - ch - 12, r.bottom + gap) + 'px';
    else if (r.top >= ch + gap * 2) card.style.top = Math.max(12, r.top - ch - gap) + 'px';
    else card.style.top = Math.max(12, vh - ch - 12) + 'px'; // tall target: card over its lower part
  }

  function show(i) {
    idx = i;
    var st = STEPS[i];
    if (st.tab) { var b = document.querySelector('#tabs [data-t="' + st.tab + '"]'); if (b && !b.classList.contains('on')) b.click(); }
    var el = target();
    if (!el) { if (i + 1 < STEPS.length) show(i + 1); else close(); return; }
    var last = i === STEPS.length - 1;
    card.innerHTML = '<h3>' + st.title + '</h3><p>' + st.text + '</p><div class="tuto-row">' +
      '<span class="tuto-dots">' + STEPS.map(function (_, k) { return k === i ? '●' : '○'; }).join('') + '</span>' +
      (last ? '' : '<button type="button" class="tuto-skip">Pular</button>') +
      '<button type="button" class="tuto-next">' + (last ? 'Bora pro rolê!' : 'Próximo') + '</button></div>';
    card.querySelector('.tuto-next').addEventListener('click', function () { if (last) close(true); else show(i + 1); });
    var sk = card.querySelector('.tuto-skip'); if (sk) sk.addEventListener('click', function () { close(false); });
    el.scrollIntoView({ block: 'center', behavior: 'auto' });
    place();
    setTimeout(place, 60);
    card.querySelector('.tuto-next').focus({ preventScroll: true });
  }

  function start() {
    if (ring) return;
    block = document.createElement('div'); block.className = 'tuto-block';
    ring = document.createElement('div'); ring.className = 'tuto-ring';
    card = document.createElement('div'); card.className = 'tuto-card';
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Como jogar');
    document.body.appendChild(block); document.body.appendChild(ring); document.body.appendChild(card);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    document.addEventListener('keydown', onKey);
    show(0);
  }

  function addLink() {
    var foot = document.querySelector('.foot');
    if (!foot || foot.querySelector('.tuto-link')) return;
    var b = document.createElement('button');
    b.className = 'intro-link tuto-link';
    b.type = 'button';
    b.textContent = 'Como jogar';
    b.style.cssText = 'background:none;border:0;color:inherit;text-decoration:underline;font:inherit;cursor:pointer;padding:0;margin-left:6px';
    b.addEventListener('click', start);
    foot.appendChild(b);
  }

  addLink();
  // pending(): open now or about to open; game.js holds the invite and the event news until it is over.
  window.__roleTuto = { start: start, steps: STEPS.length, pending: function () { return waiting || !!ring; } };
  if (!seen()) {
    waiting = true;
    // Wait for the opening video and any game modal (welcome back, new phase) to close.
    var tries = 0, t = setInterval(function () {
      tries += 1;
      if (tries > 1200) { clearInterval(t); waiting = false; return; } // give up after 10 minutes
      if (!busy() && tries > 2) { clearInterval(t); start(); }
    }, 500);
  }
})();
