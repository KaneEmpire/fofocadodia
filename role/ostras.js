/* Rolê: A Promessa do Milhão de Ostras (owner, 7 Dec; docs/SPEC.md). A side game: it does not touch the race.
   Rules are pure functions on S.ostras (used by the self-test); the screen is self-contained.
   Open to everyone since 7 Dec (owner: "pode publicar"). */
(function () {
  'use strict';
  var GOAL = 1000000, DAILY = 6, ROUND = 45;
  var KNIVES = [{ at: 0, per: 1, name: 'Faca cega' }, { at: 150, per: 15, name: 'Faca boa' }, { at: 15000, per: 90, name: 'Faca de chef' }];
  var HELPER = { at: 50000, perHour: 800, capH: 8, name: 'primo Valdir' };
  var MARKS = [ // oysters, prize in hours of the kiosk, headline
    { n: 100, h: 0.5, t: 'Bancária promete 1 milhão de ostras. Já foram 100: faltam só 999.900' },
    { n: 1000, h: 1, t: 'Quiosque do Tião cheira a maresia e a vizinhança desconfia' },
    { n: 10000, h: 2, t: 'Rosângela já separa ostra de pedra de olhos fechados' },
    { n: 100000, h: 4, t: 'Monte de cascas vira ponto turístico na orla' },
    { n: 500000, h: 8, t: 'Meio milhão! Ostras do litoral pedem asilo' },
    { n: GOAL, h: 24, t: 'ELA CONSEGUIU! Um milhão de ostras. O banco ligou perguntando se ela volta na segunda' }
  ];

  /* ---------- rules ---------- */
  function fresh() { return { n: 0, day: '', used: 0, t: 0, paid: 0 }; }
  function knife(o) { var k = KNIVES[0]; KNIVES.forEach(function (x) { if (o.n >= x.at) k = x; }); return k; }
  function mult(streak) { return Math.min(2, 1 + Math.floor(streak / 5) * 0.25); }
  function zone(streak) { return Math.max(0.13, 0.26 - streak * 0.004); } // width of the hinge on the bar
  function left(o, day) { return o.day === day ? Math.max(0, DAILY - o.used) : DAILY; }
  function extras(o) { return o.extra || 0; } // bought crates: they never expire
  function price(o) { return (o.bought || 0) + 1; } // owner, 9 Dec: starts at 1 grana, +1 each crate bought
  function buy(o, s) {
    var c = price(o); if (o.n >= GOAL || !(s.grana >= c)) return false;
    s.grana -= c; o.bought = (o.bought || 0) + 1; o.extra = extras(o) + 1; return true;
  }
  function startRound(o, day) { // true: this crate counts; false: practice only. The free crates of the day go first.
    if (o.day !== day) { o.day = day; o.used = 0; }
    if (o.n >= GOAL) return false;
    if (o.used < DAILY) { o.used += 1; return true; }
    if (extras(o) > 0) { o.extra -= 1; return true; }
    return false;
  }
  function add(o, v, now) {
    var before = o.n; o.n = Math.min(GOAL, o.n + Math.max(0, Math.floor(v)));
    if (before < HELPER.at && o.n >= HELPER.at) o.t = now; // the cousin starts working now
    return o.n - before;
  }
  function open1(o, streak, now) { return add(o, Math.round(knife(o).per * mult(streak)), now); }
  function pending(o, now) {
    if (o.n < HELPER.at || o.n >= GOAL || !o.t) return 0;
    return Math.floor(Math.max(0, Math.min(HELPER.capH, (now - o.t) / 3600000)) * HELPER.perHour);
  }
  function collect(o, now) { var v = pending(o, now); if (!v) return 0; o.t = now; return add(o, v, now); }
  function claim(o) { // marks reached and not paid yet; each one only once
    var out = [];
    while (o.paid < MARKS.length && o.n >= MARKS[o.paid].n) { out.push(MARKS[o.paid]); o.paid += 1; }
    return out;
  }
  function simulate() { // a steady player: 6 crates a day, two visits, one miss in every 12 taps
    var o = fresh(), now = 0, day = 0;
    while (o.n < GOAL && day < 400) {
      day += 1;
      for (var v = 0; v < 2; v++) {
        now += 12 * 3600000; collect(o, now);
        for (var r = 0; r < DAILY / 2; r++) {
          if (!startRound(o, 'd' + day)) break;
          for (var i = 0, s = 0; i < 30; i++) { if (i % 12 === 11) { s = 0; continue; } open1(o, s, now); s += 1; }
        }
      }
    }
    return day;
  }

  var api = window.RoleOstras = { on: true, GOAL: GOAL, DAILY: DAILY, ROUND: ROUND, KNIVES: KNIVES, HELPER: HELPER, MARKS: MARKS,
    fresh: fresh, knife: knife, mult: mult, zone: zone, left: left, extras: extras, price: price, buy: buy, startRound: startRound, open1: open1, add: add, pending: pending, collect: collect, claim: claim, simulate: simulate };

  /* ---------- screen ---------- */
  function G() { return window.RoleGame; }
  function img(n, cls) { return '<img class="' + cls + '" src="art/game/' + n + '.png" alt="">'; }
  var CSS = '.ost{text-align:center}.ost p{margin:6px 0}.ost-rosa{height:170px;max-width:100%;object-fit:contain}.ost-n{font-size:34px;font-weight:800;line-height:1.1}' +
    '.ost-bar{height:14px;border:3px solid var(--line);border-radius:9px;background:#fff;overflow:hidden;margin:6px 0}.ost-bar i{display:block;height:100%;background:#1D9E75}' +
    '.ost-shell{height:150px;max-width:100%;object-fit:contain;touch-action:none}.ost-meter{position:relative;height:34px;border:3px solid var(--line);border-radius:10px;background:#F1EFE8;margin:8px 0;overflow:hidden}' +
    '.ost-zone{position:absolute;top:0;bottom:0;background:#97C459}.ost-mark{position:absolute;top:0;bottom:0;width:6px;margin-left:-3px;background:#2C2C2A}' +
    '.ost-tap{width:100%;font-size:24px;padding:16px;touch-action:none}.ost-say{min-height:24px;font-weight:700}.ost-news{border:3px solid var(--line);border-radius:10px;background:#FFF4DE;padding:8px;margin:8px 0;font-weight:700}';
  var raf = 0, timer = 0;
  function stop() { cancelAnimationFrame(raf); clearInterval(timer); raf = timer = 0; }
  function close() { stop(); var el = document.querySelector('.ost-over'); if (!el) return; el.remove(); G().done(); }
  function body() {
    var el = document.querySelector('.ost-over');
    if (!el) {
      if (!document.getElementById('ostCss')) { var st = document.createElement('style'); st.id = 'ostCss'; st.textContent = CSS; document.head.appendChild(st); }
      el = document.createElement('div'); el.className = 'act-over ost-over';
      el.innerHTML = '<div class="act-card" role="dialog" aria-label="Um milhão de ostras"><div class="act-top"><b>🦪 Um milhão de ostras</b><button class="btn" type="button" data-x aria-label="Fechar">✕</button></div><div class="act-body ost"></div></div>';
      document.body.appendChild(el);
      el.querySelector('[data-x]').onclick = close;
    }
    return el.querySelector('.act-body');
  }
  function pct(o) { return Math.min(100, o.n / GOAL * 100); }
  function counter(o) { return '<div class="ost-n" data-n>' + G().fmt(o.n) + '</div><small>de ' + G().fmt(GOAL) + ' ostras</small><div class="ost-bar"><i data-bar style="width:' + pct(o) + '%"></i></div>'; }
  function pay(o) { // headlines and prizes of the marks just reached
    var S = G().state();
    return claim(o).map(function (m) {
      var g = Math.round(G().L.kioskRate(S) * m.h); S.grana += g;
      return '<div class="ost-news">📰 ' + m.t + '<br><small>+' + G().fmt(g) + ' grana</small></div>';
    }).join('');
  }
  function state() { var S = G().state(); return S.ostras || (S.ostras = fresh()); }

  function promise() {
    var b = body();
    b.innerHTML = img('rosa-ostra-promessa', 'ost-rosa') + '<p><b>"Só volto à vida normal depois de abrir UM MILHÃO de ostras. Palavra de bancária!"</b></p><p>O Seu Tião entrega ' + DAILY + ' caixotes por dia.</p><button class="btn on ost-tap" type="button" data-go>Prometo!</button>';
    b.querySelector('[data-go]').onclick = function () { G().state().ostras = fresh(); G().done(); hub(); };
  }
  function hub(extra) {
    stop();
    var o = state(), day = G().today(), now = Date.now(), got = collect(o, now), news = (extra || '') + pay(o), l = left(o, day), k = knife(o), done = o.n >= GOAL;
    var x = extras(o), S = G().state(), c = price(o);
    var next = KNIVES.filter(function (x) { return x.at > o.n; })[0], mark = MARKS[o.paid];
    var b = body();
    b.innerHTML = img(done ? 'rosa-ostra-festa' : 'rosa-ostra-abrindo', 'ost-rosa') + counter(o) +
      (done ? '<p><b>🏆 Título: Mãos de Ostra</b></p><p>Promessa cumprida. Ela largou a faca e nunca mais quer ver limão.</p>' :
        '<p>🔪 ' + k.name + ': ' + k.per + (k.per > 1 ? ' ostras' : ' ostra') + ' por acerto' + (next ? '<br><small>' + next.name + ' com ' + G().fmt(next.at) + '</small>' : '') + '</p>' +
        '<p><small>' + (o.n >= HELPER.at ? '🧢 O ' + HELPER.name + ' abre ' + HELPER.perHour + ' por hora (até ' + HELPER.capH + ' h)' + (got ? ' · trouxe +' + G().fmt(got) : '') : '🧢 Com ' + G().fmt(HELPER.at) + ' o ' + HELPER.name + ' vem ajudar') + '</small></p>' +
        '<p><small>' + (mark ? 'Próxima manchete em ' + G().fmt(mark.n) : '') + '</small></p>') + news +
      (done ? '' : '<button class="btn' + (l || x ? ' on' : '') + ' ost-tap" type="button" data-go>' + (l ? 'Abrir um caixote (' + l + ' de ' + DAILY + ')' : x ? 'Abrir caixote extra (' + x + ')' : 'Treinar (sem contar)') + '</button>' +
        '<p><small>' + (l && x ? 'Caixotes extras guardados: ' + x + ' · ' : '') + 'Caixote extra do Seu Tião: ' + G().fmt(c) + ' grana (sobe 1 a cada compra)</small></p>' +
        '<button class="btn' + (S.grana >= c ? ' on' : '') + '" type="button" data-buy>Comprar caixote extra · ' + G().fmt(c) + ' grana</button>');
    var go = b.querySelector('[data-go]'); if (go) go.onclick = play;
    var by = b.querySelector('[data-buy]'); if (by) by.onclick = function () { if (buy(o, S)) { G().done(); hub('<div class="ost-news">📦 Caixote extra comprado! Tem ' + extras(o) + ' guardado' + (extras(o) > 1 ? 's' : '') + '.</div>'); } else hub('<div class="ost-news">Falta grana: o caixote custa ' + G().fmt(c) + '.</div>'); };
    if (got || news) G().done();
  }
  function play() {
    var o = state(), counts = startRound(o, G().today()), practice = { n: o.n, t: o.t }, streak = 0, opened = 0, until = Date.now() + ROUND * 1000, hurt = 0, pos = 0, at = 0.5, last = 0, dir = 1;
    G().done();
    var b = body();
    b.innerHTML = '<div><b data-t></b>' + (counts ? '' : ' · treino') + '</div>' + counter(o) + img('ostra-fechada', 'ost-shell') +
      '<div class="ost-meter" aria-hidden="true"><span class="ost-zone"></span><span class="ost-mark"></span></div><button class="btn on ost-tap" type="button">ABRIR</button><p class="ost-say" aria-live="polite">Toque quando o risco estiver no verde</p>';
    var q = function (s) { return b.querySelector(s); }, shell = q('.ost-shell'), z = q('.ost-zone'), m = q('.ost-mark'), say = q('.ost-say');
    function place() { var w = zone(streak); at = w / 2 + 0.06 + Math.random() * (0.88 - w); z.style.left = (at - w / 2) * 100 + '%'; z.style.width = w * 100 + '%'; }
    function tap(e) {
      e.preventDefault();
      var now = Date.now(); if (now < hurt || now >= until) return;
      if (Math.abs(pos - at) <= zone(streak) / 2) {
        var v = counts ? open1(o, streak, now) : Math.round(knife(practice).per * mult(streak));
        streak += 1; opened += v;
        shell.src = 'art/game/ostra-aberta.png'; say.textContent = '+' + G().fmt(v) + (mult(streak) > 1 ? ' · combo ' + mult(streak) + 'x' : '');
        setTimeout(function () { if (Date.now() >= hurt) shell.src = 'art/game/ostra-fechada.png'; }, 220);
        q('[data-n]').textContent = G().fmt(o.n); q('[data-bar]').style.width = pct(o) + '%';
        place();
      } else {
        streak = 0; hurt = now + 1000; shell.src = 'art/game/rosa-ostra-dedo.png'; say.textContent = 'AI, O DEDO! Tião, que faca é essa?!';
        setTimeout(function () { shell.src = 'art/game/ostra-fechada.png'; say.textContent = ''; }, 1000);
      }
    }
    q('button.ost-tap').addEventListener('pointerdown', tap);
    q('button.ost-tap').addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') tap(e); });
    shell.addEventListener('pointerdown', tap);
    function frame(ts) {
      var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
      if (Date.now() >= hurt) { pos += dir * dt * (0.8 + Math.min(streak, 25) * 0.016); if (pos > 1) { pos = 1; dir = -1; } if (pos < 0) { pos = 0; dir = 1; } }
      m.style.left = pos * 100 + '%';
      raf = requestAnimationFrame(frame);
    }
    function clock() {
      var s = Math.ceil((until - Date.now()) / 1000);
      q('[data-t]').textContent = '⏱ ' + Math.max(0, s) + ' s';
      if (s <= 0 || (counts && o.n >= GOAL)) hub('<div class="ost-news">' + (counts ? 'Caixote vazio: +' + G().fmt(opened) + ' ostras' : 'Treino: ' + G().fmt(opened) + ' ostras (não contam)') + '</div>');
    }
    place(); clock(); raf = requestAnimationFrame(frame); timer = setInterval(clock, 200);
  }
  api.open = function () { if (!G()) return; if (G().state().ostras) hub(); else promise(); };
  api.close = close;
  api.card = function () { // in the Rolê tab
    var g = G(); if (!api.on || !g) return '';
    var o = g.state().ostras, l = o ? left(o, g.today()) + extras(o) : DAILY;
    return '<div class="daily"><div class="daily-top"><b>🦪 Um milhão de ostras</b></div><div class="daily-row"><div><span><b>' + (o ? g.fmt(o.n) + ' de ' + g.fmt(GOAL) : 'A promessa da Rosângela') + '</b></span><small>' +
      (!o ? 'Ela quer abrir um milhão antes de voltar à vida normal' : o.n >= GOAL ? 'Promessa cumprida' : l ? 'caixotes para abrir: ' + l : 'caixotes de hoje já foram') + '</small></div><button class="btn' + (l ? ' on' : '') + '" data-act="ostras">' + (o ? 'Abrir' : 'Ver') + '</button></div></div>';
  };
})();
