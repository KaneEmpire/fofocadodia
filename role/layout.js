/* Rolê one-screen layout (owner, 2026-12-02). Self-contained: it moves existing pieces and restyles them with
   layout.css, so game.js keeps updating the same ids.
   - The status (level, life, pique, grana, mate, arrastão) is a strip above the scene; the TV line sits on the scene.
   - Only the panel scrolls; the tab bar (with icons) stays at the bottom.
   - Loja and Mochila become a grid of 3 cards; tapping a card shows its description.
   - The Caminho do Rolê is one row of small dots centred on the current phase.
   ?oldlayout turns it off. */
(function () {
  'use strict';
  // ---- top banner (owner 2026-12-02: "coloque um banner em cima pra aumentar as visualizações"): a second placement
  // of the same Adsterra unit, in its own sandboxed frame (never allow-same-origin: it would read the save and the login; cannot send the game page elsewhere). House banner locally.
  (function topAd() {
    var SITE = window.ROLE_SITE || {}, cfg = SITE.ad || {}, app = document.getElementById('app');
    if (!cfg.top || !app || document.querySelector('.ad-top')) return;
    var w = cfg.width || 320, h = cfg.height || 50, house = cfg.houseTop || cfg.house || { text: '🔎 Jogue também: Fofoca do Dia', url: 'https://fofocadodia.com.br/' };
    var local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === 'file:';
    var slot = document.createElement('aside');
    slot.className = 'ad-top';
    slot.setAttribute('aria-label', 'Publicidade');
    slot.innerHTML = '<div class="ad-box" style="width:' + w + 'px;height:' + h + 'px"></div>';
    app.insertBefore(slot, app.firstChild);
    var box = slot.firstChild;
    if (!cfg.on || !cfg.html || local || /[?&]selftest/.test(location.search)) {
      if (house.convite) { // our own invite, opens inside the game (game.js roleConvite)
        slot.setAttribute('aria-label', 'Convite');
        var c = document.createElement('button');
        c.type = 'button'; c.className = 'ad-house conv'; c.textContent = house.text;
        c.addEventListener('click', function () { if (window.roleConvite) window.roleConvite('topo'); });
        box.appendChild(c);
        return;
      }
      var a = document.createElement('a');
      a.className = 'ad-house'; a.href = house.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = house.text;
      a.addEventListener('click', function () { if (window.__roleHit) window.__roleHit('house-ad-top'); });
      box.appendChild(a);
      return;
    }
    var f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-scripts allow-popups allow-popups-to-escape-sandbox');
    f.title = 'Publicidade'; f.width = w; f.height = h; f.scrolling = 'no';
    f.srcdoc = '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;overflow:hidden}</style></head><body>' + cfg.html + '</body></html>';
    box.appendChild(f);
    if (window.__roleHit) window.__roleHit('adnet-top');
  })();
  if (/[?&]oldlayout/.test(location.search)) return;
  var $ = function (s) { return document.querySelector(s); };
  var byId = function (id) { return document.getElementById(id); };
  var app = byId('app'), sw = $('.stage-wrap'), panel = byId('panel'), tabs = byId('tabs');
  if (!app || !sw || !panel || !tabs) return;
  document.documentElement.classList.add('lay2');

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ---- status strip above the scene (class "hud" so the tutorial still points at it)
  var ov = document.createElement('div');
  ov.className = 'hud hud-ov';
  ov.innerHTML =
    '<div class="ov-row">' +
    '<div class="pill"><span class="ic">⭐</span><b class="ic" data-k="lvl"></b><div class="mb"><i class="xp" data-w="xpBar"></i></div></div>' +
    '<div class="pill"><span class="ic" data-k="hpLbl">❤️</span><div class="mb"><i class="hp" data-w="hpBar"></i></div><b class="ic" data-k="hp"></b></div>' +
    '<div class="pill"><span class="ic">⚡</span><div class="mb"><i class="pq" data-w="piqueBar"></i></div><b class="ic" data-k="pique"></b></div>' +
    '</div><div class="ov-row ov-two">' +
    '<div class="pill"><span class="ic">💰</span><b data-k="grana"></b></div>' +
    '<div class="pill" data-h="mate"></div>' +
    '<div class="pill ov-boss" data-h="boss"></div>' +
    '</div>';
  app.insertBefore(ov, sw);
  var tv = byId('tvLine');
  if (tv) { tv.classList.add('ov-tick'); sw.appendChild(tv); }

  // ---- only the panel scrolls (with the ad space and the footer under it)
  var sc = document.createElement('div');
  sc.className = 'scroll';
  panel.parentNode.insertBefore(sc, panel);
  sc.appendChild(panel);
  var ad = $('.ad-slot'), foot = $('.foot');
  if (ad) sc.appendChild(ad);
  if (foot) sc.appendChild(foot);

  // ---- tab icons (game art)
  var ICON = { role: 'bola', mochila: 'item-pochete', quiosque: 'kiosk-coco', loja: 'item-mate', turma: 'item-ajudante' };
  Array.prototype.forEach.call(tabs.querySelectorAll('button'), function (b) {
    var lbl = b.textContent.trim();
    if (ICON[b.dataset.t]) b.innerHTML = '<img src="art/game/' + ICON[b.dataset.t] + '.png" alt=""><span>' + esc(lbl) + '</span>';
  });

  // ---- mirror the hidden HUD into the overlay
  var last = {};
  function put(key, html) {
    if (last[key] === html) return;
    last[key] = html;
    var el = ov.querySelector('[data-k="' + key + '"],[data-h="' + key + '"]');
    if (el) el.innerHTML = html;
  }
  function txt(id) { var e = byId(id); return e ? e.textContent.trim() : ''; }
  // short forms so nothing is cut off on a phone
  var SHORT = [
    [/^Mate Tigrão:\s*(.+)$/, function (m) { return '<img src="art/game/item-mate.png" alt="Mate Tigrão"><b>' + esc(m[1]) + '</b>'; }],
    [/^Bolsas recuperadas:\s*(.+)$/, function (m) { return '<span class="ic">👜</span><b>' + esc(m[1]) + '</b>'; }],
    [/^Corridas ganhas aqui:\s*(.+)$/, function (m) { return '<span class="ic">🏁</span><b>' + esc(m[1]) + '</b>'; }],
    [/^Músicas cantadas:\s*(.+)$/, function (m) { return '<span class="ic">🎵</span><b>' + esc(m[1]) + '</b>'; }],
    [/^Arrastão chegando:\s*(.+)$/, function (m) { return '<span class="ic">🌊</span><span>Arrastão ' + esc(m[1]) + '</span>'; }],
    [/^O CHEFE DO ARRASTÃO ESTÁ AQUI!$/, function () { return '<span class="ic">🌊</span><span>CHEFE AQUI!</span>'; }],
    [/^Acertos seguidos:\s*(.+)$/, function (m) { return '<span class="ic">🔥</span><span>Seguidos ' + esc(m[1]) + '</span>'; }],
    [/^(.+) chegando:\s*(.+)$/, function (m) { return '<span class="ic">👑</span><span>' + esc(m[1]) + '</span><b class="ic">' + esc(m[2]) + '</b>'; }]
  ];
  function short(s) {
    for (var i = 0; i < SHORT.length; i++) { var m = s.match(SHORT[i][0]); if (m) return SHORT[i][1](m); }
    return '<span>' + esc(s) + '</span>';
  }
  var HP_ICON = { 'Vida': '❤️', 'Ladrão a': '🏃', 'Bolsa': '👜', 'Rival a': '🏎️', 'Na frente': '🏁', 'Plateia': '🎤' };
  function sync() {
    put('lvl', esc((txt('lvlTxt').match(/\d+/) || [''])[0]));
    var lbl = txt('hpLbl');
    put('hpLbl', !lbl ? '❤️' : HP_ICON[lbl] || esc(lbl));
    put('hp', esc(txt('hpTxt').replace('recuperada!', 'ok!')));
    put('pique', esc(txt('piqueTxt')));
    put('grana', esc(txt('grana')));
    put('mate', short(txt('mateTxt')));
    put('boss', short(txt('bossTxt')));
    Array.prototype.forEach.call(ov.querySelectorAll('[data-w]'), function (i) {
      var src = byId(i.getAttribute('data-w'));
      if (src && i.style.width !== src.style.width) i.style.width = src.style.width;
    });
  }
  sync();
  setInterval(sync, 250);

  // ---- panel touches after every render
  function curTab() { var on = tabs.querySelector('button.on'); return on ? on.dataset.t : ''; }
  function enhance() {
    var t = curTab();
    if (panel.dataset.tab !== t) panel.dataset.tab = t;
    if (app.dataset.layTab !== t) app.dataset.layTab = t;
    if (t === 'loja' || t === 'mochila') {
      Array.prototype.forEach.call(panel.querySelectorAll('.item'), function (it) {
        var sm = it.querySelector('small'), b = it.querySelector('button');
        if (!sm || !b || b.dataset.lay) return;
        var p = sm.textContent.match(/([\d.]+)\s*grana/);
        if (p && /^(Comprar|Melhorar|Contratar)$/i.test(b.textContent.trim())) {
          b.setAttribute('aria-label', b.textContent.trim() + ' por ' + p[1] + ' grana');
          var v = +p[1].split('.').join(''); // from 1 billion on, the short form: the full price stays in the text and in the aria-label
          b.textContent = '💰 ' + (v >= 1e9 ? (v / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' bi' : p[1]);
          b.dataset.lay = '1';
        }
      });
    }
    if (t === 'role') {
      var track = panel.querySelector('.track.many'), here = track && track.querySelector('.here');
      if (track && here) track.scrollLeft = Math.max(0, here.offsetLeft - track.clientWidth / 2 + here.offsetWidth / 2);
      var lg = panel.querySelector('.track-legend'), h = track && track.previousElementSibling;
      var m = lg && lg.textContent.match(/(\d+)\s+de\s+(\d+)\s+abertas/);
      if (m && h && h.tagName === 'H3' && !h.querySelector('.h-count')) {
        h.insertAdjacentHTML('beforeend', '<span class="h-count">' + (/Rio: \d/.test(lg.textContent) ? 'Rio: ' : '') + m[1] + ' de ' + m[2] + ' abertas</span>');
      }
    }
  }
  new MutationObserver(enhance).observe(panel, { childList: true });
  tabs.addEventListener('click', function () { setTimeout(enhance, 0); });
  enhance();

  // ---- tap a shop card for its description (lives outside the panel, which re-renders every second)
  var pop = null;
  function closePop() { if (pop) { pop.remove(); pop = null; } }
  panel.addEventListener('click', function (e) {
    var t = panel.dataset.tab;
    if (t !== 'loja' && t !== 'mochila') return;
    if (e.target.closest('button,a,input,label,summary')) return;
    var it = e.target.closest('.item');
    if (!it) return;
    closePop();
    var img = it.querySelector('.item-ic'), b = it.querySelector('b'), sm = it.querySelector('small'), fx = it.querySelector('.fx');
    pop = document.createElement('div');
    pop.className = 'lay2-pop';
    pop.setAttribute('role', 'dialog');
    pop.innerHTML = (img ? '<img src="' + esc(img.getAttribute('src')) + '" alt="">' : '') +
      '<div><b>' + esc(b ? b.textContent : '') + '</b>' + (fx ? '<em class="fx">' + esc(fx.textContent) + '</em>' : '') + '<small>' + esc(sm ? sm.textContent : '') + '</small></div>';
    document.body.appendChild(pop);
    e.stopPropagation();
  });
  document.addEventListener('click', function (e) { if (pop && !pop.contains(e.target)) closePop(); });
  tabs.addEventListener('click', closePop);
})();
