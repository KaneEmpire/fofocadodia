/* Rolê: Não Deixa Cair (8 Dec; docs/SPEC.md). The altinha circle played for in-game grana:
   the value grows with every touch, catch the ball before it drops. Free-play only: grana is never bought or cashed out.
   Same maths as games/fair-games/engine (crash, 1% edge). Rules are pure functions on S.sorte (used by the self-test). */
(function () {
  'use strict';
  var EDGE = 0.01, MAX = 25, DAILY = 10, K = 0.16, TOQUE = 0.5, MIN = 10, PARTS = [1 / 6, 1 / 2, 1];

  /* ---------- sealed seed: sha256 + hmac, no library ---------- */
  var KK = [], H0 = [];
  (function () {
    function frac(x) { return ((x - Math.floor(x)) * 4294967296) | 0; }
    for (var n = 2, i = 0; i < 64; n++) {
      var p = true; for (var d = 2; d * d <= n; d++) if (n % d === 0) { p = false; break; }
      if (p) { if (i < 8) H0[i] = frac(Math.pow(n, 1 / 2)); KK[i++] = frac(Math.pow(n, 1 / 3)); }
    }
  })();
  function bytes(s) { s = unescape(encodeURIComponent(String(s))); var a = []; for (var i = 0; i < s.length; i++) a.push(s.charCodeAt(i)); return a; }
  function sha(m) { // array of bytes -> array of 32 bytes
    var h = H0.slice(), len = m.length, w = [], i, j;
    m = m.concat([0x80]); while (m.length % 64 !== 56) m.push(0);
    var hi = Math.floor(len / 536870912), lo = (len * 8) >>> 0;
    m.push(hi >>> 24 & 255, hi >>> 16 & 255, hi >>> 8 & 255, hi & 255, lo >>> 24, lo >>> 16 & 255, lo >>> 8 & 255, lo & 255);
    function r(x, n) { return (x >>> n) | (x << (32 - n)); }
    for (i = 0; i < m.length; i += 64) {
      for (j = 0; j < 16; j++) w[j] = (m[i + j * 4] << 24) | (m[i + j * 4 + 1] << 16) | (m[i + j * 4 + 2] << 8) | m[i + j * 4 + 3];
      for (j = 16; j < 64; j++) { var a = w[j - 15], b = w[j - 2]; w[j] = (w[j - 16] + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + w[j - 7] + (r(b, 17) ^ r(b, 19) ^ (b >>> 10))) | 0; }
      var v = h.slice();
      for (j = 0; j < 64; j++) {
        var t1 = (v[7] + (r(v[4], 6) ^ r(v[4], 11) ^ r(v[4], 25)) + ((v[4] & v[5]) ^ (~v[4] & v[6])) + KK[j] + w[j]) | 0;
        var t2 = ((r(v[0], 2) ^ r(v[0], 13) ^ r(v[0], 22)) + ((v[0] & v[1]) ^ (v[0] & v[2]) ^ (v[1] & v[2]))) | 0;
        v = [(t1 + t2) | 0, v[0], v[1], v[2], (v[3] + t1) | 0, v[4], v[5], v[6]];
      }
      for (j = 0; j < 8; j++) h[j] = (h[j] + v[j]) | 0;
    }
    var out = []; for (i = 0; i < 8; i++) out.push(h[i] >>> 24, h[i] >>> 16 & 255, h[i] >>> 8 & 255, h[i] & 255);
    return out;
  }
  function hex(a) { return a.map(function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join(''); }
  function seal(seed) { return hex(sha(bytes(seed))); } // what the player sees before the seed is opened
  function hmac(key, msg) {
    var k = bytes(key); if (k.length > 64) k = sha(k); while (k.length < 64) k.push(0);
    var ip = k.map(function (b) { return b ^ 0x36; }), op = k.map(function (b) { return b ^ 0x5c; });
    return sha(op.concat(sha(ip.concat(bytes(msg)))));
  }
  function float(seed, client, nonce) { var b = hmac(seed, client + ':' + nonce + ':0'); return b[0] / 256 + b[1] / 65536 + b[2] / 16777216 + b[3] / 4294967296; }
  function newSeed(rand) {
    var a = [], i;
    if (!rand && window.crypto && crypto.getRandomValues) { var u = new Uint8Array(32); crypto.getRandomValues(u); for (i = 0; i < 32; i++) a.push(u[i]); }
    else for (i = 0; i < 32; i++) a.push(Math.floor((rand || Math.random)() * 256));
    return hex(a);
  }

  /* ---------- rules ---------- */
  function crashFrom(f) { return Math.max(1, Math.floor(100 * (1 - EDGE) / (1 - f)) / 100); }
  function point(seed, client, nonce) { return crashFrom(float(seed, client, nonce)); }
  function multAt(secs) { return Math.min(MAX, Math.floor(100 * Math.exp(K * Math.max(0, secs))) / 100); }
  function secsFor(mult) { return Math.log(Math.max(1, mult)) / K; }
  function fresh(rand) { return { day: '', used: 0, seed: newSeed(rand), client: newSeed(rand).slice(0, 12), nonce: 0, prev: null, hist: [], cur: null, best: 0 }; }
  function roll(o, day, rand) { // a new day: yesterday's seed is opened, a new one is sealed
    if (o.day === day) return false;
    if (o.day && o.nonce > 0) o.prev = { seed: o.seed, client: o.client, n: o.nonce, day: o.day };
    if (o.day) { o.seed = newSeed(rand); o.nonce = 0; }
    o.day = day; o.used = 0; return true;
  }
  function left(o, day) { return o.day === day ? Math.max(0, DAILY - o.used) : DAILY; }
  function stakes(rate, grana) { // 10 min, 30 min, 1 h of the kiosk; never more than the grana in hand
    var out = [];
    PARTS.forEach(function (p) { var v = Math.max(MIN, Math.round(rate * p)); if (v <= grana && out.indexOf(v) < 0) out.push(v); });
    return out;
  }
  function refund(o, S) { // the page was closed in the middle of a round: the stake comes back
    if (!o.cur) return 0; var v = o.cur.stake; S.grana += v; o.cur = null; return v;
  }
  function start(o, S, day, stake, rand) { // returns { point, counts } or null
    roll(o, day, rand);
    if (o.cur) return null;
    var counts = stake > 0 && left(o, day) > 0 && stake >= MIN && stake <= S.grana;
    if (stake > 0 && !counts) return null; // stake 0 is practice; a stake that cannot be paid is refused
    if (counts) { S.grana -= stake; o.used += 1; }
    var p = point(o.seed, o.client, o.nonce);
    o.cur = { stake: counts ? stake : 0, n: o.nonce }; o.nonce += 1;
    return { point: p, counts: counts };
  }
  function finish(o, S, pointV, at) { // at: value when the ball was caught, or 0 when it dropped
    if (!o.cur) return 0;
    var won = at >= 1 && at <= Math.min(pointV, MAX), pay = won ? Math.floor(o.cur.stake * at) : 0;
    S.grana += pay; if (won && o.cur.stake && at > (o.best || 0)) o.best = at;
    o.hist = (o.hist || []).concat([pointV]).slice(-8); o.cur = null;
    return pay;
  }
  function opened(o) { // yesterday's rounds, recomputed from the opened seed
    if (!o.prev) return [];
    var out = []; for (var i = 0; i < Math.min(o.prev.n, 20); i++) out.push(point(o.prev.seed, o.prev.client, i));
    return out;
  }
  function rtp(cash, n, seed) { // big sample with a simple generator: tests the maths, not the hmac
    var x = seed >>> 0 || 1, got = 0, c = Math.min(cash, MAX);
    for (var i = 0; i < n; i++) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; if (crashFrom(x / 4294967296) >= c) got += c; }
    return got / n;
  }

  var api = window.RoleSorte = { on: true, EDGE: EDGE, MAX: MAX, DAILY: DAILY, MIN: MIN, seal: seal, float: float, crashFrom: crashFrom, point: point, multAt: multAt, secsFor: secsFor,
    fresh: fresh, roll: roll, left: left, stakes: stakes, refund: refund, start: start, finish: finish, opened: opened, rtp: rtp };

  /* ---------- screen ---------- */
  function G() { return window.RoleGame; }
  function x2(v) { return v.toFixed(2).replace('.', ',') + 'x'; }
  var CSS = '.sor{text-align:center}.sor p{margin:6px 0}.sor-field{position:relative;height:250px;border:3px solid var(--line);border-radius:12px;overflow:hidden;background:#8fd3f4 url(art/game/fundo-copacabana.png) center bottom/cover}' +
    '.sor-hero{position:absolute;left:50%;bottom:0;height:128px;transform:translateX(-50%)}.sor-ball{position:absolute;left:50%;width:34px;height:34px;margin-left:-17px;bottom:120px}' +
    '.sor-x{position:absolute;left:0;right:0;top:8px;font:900 44px/1 "Arial Black",Impact,sans-serif;color:#fff;-webkit-text-stroke:2px #141028;text-shadow:0 3px 0 #141028}' +
    '.sor-x.caiu{color:#ff6b5e}.sor-x.pegou{color:#c8f08a}.sor-t{position:absolute;left:8px;bottom:6px;background:rgba(20,16,40,.75);color:#fff;border-radius:8px;padding:2px 8px;font-weight:700;font-size:13px}' +
    '.sor-tap{width:100%;font-size:22px;padding:16px;margin-top:8px;touch-action:none}.sor-row{display:flex;gap:6px;margin-top:8px}.sor-row .btn{flex:1;padding:12px 4px;font-size:16px}' +
    '.sor-hist{display:flex;gap:4px;justify-content:center;flex-wrap:wrap;margin:6px 0}.sor-hist span{border:2px solid var(--line);border-radius:8px;padding:1px 6px;font-size:12px;font-weight:700;background:#fff}' +
    '.sor-hist .hi{background:#c8f08a}.sor-hist .lo{background:#ffd3cd}.sor-say{min-height:24px;font-weight:700}.sor-fair{text-align:left;font-size:12px;margin-top:10px}.sor-fair code{word-break:break-all;font-size:11px}';
  var raf = 0, live = null; // live: the round in the air
  function state() { var S = G().state(); return S.sorte || (S.sorte = fresh()); }
  function close() {
    if (live) live.end(true);
    cancelAnimationFrame(raf); raf = 0;
    var el = document.querySelector('.sor-over'); if (!el) return; el.remove(); G().done();
  }
  function body() {
    var el = document.querySelector('.sor-over');
    if (!el) {
      if (!document.getElementById('sorCss')) { var st = document.createElement('style'); st.id = 'sorCss'; st.textContent = CSS; document.head.appendChild(st); }
      el = document.createElement('div'); el.className = 'act-over sor-over';
      el.innerHTML = '<div class="act-card" role="dialog" aria-label="Não Deixa Cair"><div class="act-top"><b>⚽ Não Deixa Cair</b><button class="btn" type="button" data-x aria-label="Fechar">✕</button></div><div class="act-body sor"></div></div>';
      document.body.appendChild(el);
      el.querySelector('[data-x]').onclick = close;
    }
    return el.querySelector('.act-body');
  }
  function field(txt) {
    return '<div class="sor-field"><div class="sor-x" data-x2>' + txt + '</div><img class="sor-hero" src="art/game/altinha.png" alt=""><img class="sor-ball" src="art/game/bola.png" alt=""><span class="sor-t" data-tq></span></div>';
  }
  function histHtml(o) {
    if (!o.hist || !o.hist.length) return '';
    return '<div class="sor-hist" aria-label="Últimas quedas">' + o.hist.map(function (p) { return '<span class="' + (p >= 2 ? 'hi' : 'lo') + '">' + x2(Math.min(p, MAX)) + '</span>'; }).join('') + '</div>';
  }
  function fairHtml(o) {
    var h = '<details class="sor-fair"><summary>Como sei que é limpo?</summary><p>A queda de cada rodada já está decidida antes do chute, por uma semente lacrada. Amanhã o lacre é aberto e dá para refazer a conta. ' +
      'De cada 100 de grana que entram na roda, 99 voltam em média, pare onde parar. A grana é do jogo: não se compra e não vira dinheiro.</p>' +
      '<p>Lacre de hoje (rodada ' + (o.nonce + 1) + '):<br><code>' + seal(o.seed) + '</code></p>';
    if (o.prev) {
      h += '<p>Semente aberta de ' + o.prev.day + ':<br><code>' + o.prev.seed + '</code><br>Lacre dela: <code>' + seal(o.prev.seed) + '</code><br>Quedas refeitas: ' + opened(o).map(function (p) { return x2(p); }).join(' · ') + '</p>';
    }
    return h + '</details>';
  }
  function hub(msg) {
    cancelAnimationFrame(raf); raf = 0;
    var S = G().state(), o = state(), day = G().today();
    roll(o, day);
    var back = refund(o, S), l = left(o, day), opts = stakes(G().L.kioskRate(S), S.grana), b = body();
    var h = field('1,00x') + '<p class="sor-say" aria-live="polite">' + (msg || (back ? 'A roda parou no meio: ' + G().fmt(back) + ' de grana devolvida.' : 'Cada toque vale mais. Pegue a bola antes de cair!')) + '</p>' + histHtml(o);
    if (l && opts.length) {
      h += '<p><small>Quanto vai pra roda? · hoje: ' + l + ' de ' + DAILY + ' valendo</small></p><div class="sor-row">' +
        opts.map(function (v) { return '<button class="btn on" type="button" data-s="' + v + '">' + G().fmt(v) + '</button>'; }).join('') + '</div>';
    } else {
      h += '<p><small>' + (l ? 'Sem grana pra entrar na roda agora (mínimo ' + G().fmt(Math.max(MIN, Math.round(G().L.kioskRate(S) * PARTS[0]))) + ').' : 'As ' + DAILY + ' rodadas de hoje já foram. Amanhã tem mais.') + '</small></p>' +
        '<button class="btn sor-tap" type="button" data-s="0">Treinar (sem grana)</button>';
    }
    if (o.best) h += '<p><small>Sua melhor pegada: ' + x2(o.best) + '</small></p>';
    b.innerHTML = h + fairHtml(o);
    Array.prototype.forEach.call(b.querySelectorAll('[data-s]'), function (bt) { bt.onclick = function () { play(+bt.getAttribute('data-s')); }; });
    G().done();
  }
  function play(stake) {
    var S = G().state(), o = state(), r = start(o, S, G().today(), stake);
    if (!r) { hub('Não deu pra entrar na roda.'); return; }
    G().hit(r.counts ? 'sorte-round' : 'sorte-treino'); G().done();
    var put = o.cur.stake, b = body(), t0 = 0, over = false;
    b.innerHTML = field('1,00x') + '<p class="sor-say" aria-live="polite">' + (r.counts ? G().fmt(put) + ' de grana na roda' : 'Treino: não vale grana') + '</p>' +
      '<button class="btn on sor-tap" type="button">PEGAR A BOLA</button>';
    var q = function (s) { return b.querySelector(s); }, big = q('[data-x2]'), ball = q('.sor-ball'), tq = q('[data-tq]'), tap = q('.sor-tap'), say = q('.sor-say');
    function now() { return t0 ? (performance.now() - t0) / 1000 : 0; }
    function end(caught) { // caught: by the player (or by closing the screen); else the ball dropped
      if (over) return; over = true; live = null; cancelAnimationFrame(raf); raf = 0;
      if (caught && r.point < MAX && multAt(now()) >= r.point) caught = false; // too late: it had already dropped
      toques(caught ? now() : secsFor(r.point));
      var at = caught ? Math.min(multAt(now()), r.point, MAX) : 0, pay = finish(o, S, r.point, at);
      big.textContent = x2(caught ? at : Math.min(r.point, MAX)); big.className = 'sor-x ' + (caught ? 'pegou' : 'caiu');
      ball.style.bottom = caught ? '150px' : '6px'; if (!caught) ball.style.marginLeft = '40px';
      var msg = caught ? (r.counts ? 'PEGOU em ' + x2(at) + '! +' + G().fmt(pay) + ' de grana' : 'Pegou em ' + x2(at) + ' (treino)') + ' · ia cair em ' + x2(r.point)
        : 'CAIU em ' + x2(r.point) + (r.counts ? '! Lá se foram ' + G().fmt(put) : ' (treino)');
      say.textContent = msg; tap.removeEventListener('pointerdown', grab);
      tap.disabled = true; // the tap that caught the ball must not also start the next screen
      setTimeout(function () { tap.disabled = false; tap.textContent = 'Outra rodada'; tap.onclick = function () { hub(); }; }, 500);
      G().done(caught && r.counts ? '+' + G().fmt(pay) : '');
    }
    function toques(s) { var n = Math.floor(s / TOQUE); tq.textContent = n + (n === 1 ? ' toque' : ' toques'); }
    function grab(e) { e.preventDefault(); if (!over) end(true); }
    function frame() {
      if (over) return;
      var s = now(), m = multAt(s);
      if (m >= r.point && r.point < MAX) { end(false); return; }
      if (m >= MAX) { end(true); return; } // the ceiling: caught for the player
      var ph = (s % TOQUE) / TOQUE, amp = 40 + Math.min(70, 22 * Math.log(m + 0.0001) * 1.4);
      ball.style.bottom = (112 + 4 * ph * (1 - ph) * amp) + 'px';
      big.textContent = x2(m); toques(s);
      raf = requestAnimationFrame(frame);
    }
    tap.addEventListener('pointerdown', grab);
    tap.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') grab(e); });
    live = { end: end };
    t0 = performance.now(); raf = requestAnimationFrame(frame);
  }
  api.open = function () { if (!G()) return; G().hit('sorte-open'); hub(); };
  api.close = close;
  api.card = function () { // in the Rolê tab
    var g = G(); if (!api.on || !g) return '';
    var o = g.state().sorte, l = o ? left(o, g.today()) : DAILY;
    return '<div class="daily"><div class="daily-row"><div><span><b>⚽ Não Deixa Cair</b></span><small>Ponha grana na roda: cada toque vale mais. Pegue a bola antes de cair. ' +
      (l ? 'Hoje: ' + l + ' de ' + DAILY + ' valendo' : 'Rodadas de hoje já foram; dá pra treinar') + (o && o.best ? ' · melhor pegada: ' + x2(o.best) : '') +
      '</small></div><button class="btn' + (l ? ' on' : '') + '" data-act="sorte">Jogar</button></div></div>';
  };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.querySelector('.sor-over')) close(); }, true); // before the other games' Escape
})();
