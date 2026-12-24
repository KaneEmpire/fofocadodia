/* Rolê: atividades enquanto espera (owner 2026-12-02: "Os jogadores estão pedindo mais atividades enquanto esperam").
   Quiz da Fofoca, Caça na areia, Futevôlei de toque and Dominó na praça. Self-contained UI; the prizes and daily
   limits are in logic.js (act*), reached through window.RoleGame (game.js). Loaded before game.js so the card is
   there on the first render. Pure helpers (quiz builder, volei hit, dominoes) are exposed for the self-test. */
(function () {
  'use strict';
  var G = function () { return window.RoleGame; };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- pure helpers ---------- */
  function rng(seed) { var x = seed >>> 0 || 1; return function () { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; }; }
  function dayN(day) { return Math.round(Date.parse(day + 'T00:00:00Z') / 86400000) || 0; }
  function clean(t) { return String(t || '').replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim(); }
  var WORD = /[A-Za-zÀ-ÿ]+/g;
  function keyWord(title) { // the emphasised word (ALL CAPS), else the longest common word
    var ws = clean(title).match(WORD) || [];
    var caps = ws.filter(function (w) { return w.length >= 3 && w === w.toUpperCase() && !/^BBB/.test(w); });
    if (caps.length) return caps[0];
    var low = ws.filter(function (w) { return w.length >= 5 && w[0] === w[0].toLowerCase(); }).sort(function (a, b) { return b.length - a.length; });
    return low[0] || null;
  }
  var SPARE = ['SEGREDO', 'BRIGA', 'CASAMENTO', 'POLÊMICA', 'TRAIÇÃO', 'VOLTA', 'SUMIU'];
  function buildQuiz(list, day) {
    var items = (list || []).map(function (s) { return { id: s.id, title: clean(s.title), word: keyWord(s.title) }; }).filter(function (q) { return q.word; });
    if (!items.length) return [];
    var r = rng(dayN(day) * 7919 + 13), out = [], start = dayN(day) % items.length;
    for (var i = 0; i < Math.min(3, items.length); i++) {
      var q = items[(start + i) % items.length], pool = [];
      items.forEach(function (o) { if (o !== q && o.word.toLowerCase() !== q.word.toLowerCase()) pool.push(o.word); });
      SPARE.forEach(function (w) { pool.push(w); });
      var choices = [q.word];
      while (choices.length < 3 && pool.length) {
        var w = pool.splice(Math.floor(r() * pool.length), 1)[0];
        var cased = q.word === q.word.toUpperCase() ? w.toUpperCase() : w.toLowerCase();
        if (choices.every(function (c) { return c.toLowerCase() !== cased.toLowerCase(); })) choices.push(cased);
      }
      for (var k = choices.length - 1; k > 0; k--) { var j = Math.floor(r() * (k + 1)), t = choices[k]; choices[k] = choices[j]; choices[j] = t; }
      out.push({ id: q.id, text: q.title.replace(q.word, '_____'), word: q.word, choices: choices });
    }
    return out;
  }
  function voleiHit(pos, center, width) { return Math.abs(pos - center) <= width / 2; }

  // Dominoes (double-six block game, buy from the pile when stuck)
  function dmDeal(rand) {
    var all = []; for (var a = 0; a <= 6; a++) for (var b = a; b <= 6; b++) all.push([a, b]);
    for (var i = all.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)), t = all[i]; all[i] = all[j]; all[j] = t; }
    return { me: all.slice(0, 7), ai: all.slice(7, 14), pile: all.slice(14), chain: [], passes: 0, over: null };
  }
  function dmEnds(g) { return g.chain.length ? [g.chain[0][0], g.chain[g.chain.length - 1][1]] : null; }
  function dmSides(g, t) { // which ends a tile fits: 'L', 'R'
    var e = dmEnds(g); if (!e) return ['R'];
    var s = []; if (t[0] === e[0] || t[1] === e[0]) s.push('L'); if (t[0] === e[1] || t[1] === e[1]) s.push('R'); return s;
  }
  function dmPlace(g, who, idx, side) {
    var hand = g[who], t = hand[idx], sides = dmSides(g, t);
    if (!t || sides.indexOf(side) < 0) return false;
    hand.splice(idx, 1);
    if (!g.chain.length) g.chain.push([t[0], t[1]]);
    else if (side === 'L') { var l = g.chain[0][0]; g.chain.unshift(t[1] === l ? [t[0], t[1]] : [t[1], t[0]]); }
    else { var r = g.chain[g.chain.length - 1][1]; g.chain.push(t[0] === r ? [t[0], t[1]] : [t[1], t[0]]); }
    g.passes = 0;
    if (!hand.length) g.over = who;
    return true;
  }
  function dmCan(g, who) { return g[who].some(function (t) { return dmSides(g, t).length > 0; }); }
  function dmPips(h) { return h.reduce(function (n, t) { return n + t[0] + t[1]; }, 0); }
  function dmPass(g) { g.passes += 1; if (g.passes >= 2) g.over = dmPips(g.me) < dmPips(g.ai) ? 'me' : 'ai'; } // blocked: lower count wins, a tie goes to the house
  function dmNewEnd(g, t, side) { // the number left open on that side after the tile is played
    var e = dmEnds(g); if (!e) return t[1];
    return side === 'L' ? (t[1] === e[0] ? t[0] : t[1]) : (t[0] === e[1] ? t[1] : t[0]);
  }
  function dmThink(g, who) { // level 2+ Cidinha: keeps ends she holds many tiles of, and numbers that are nearly used up on the table
    var hand = g[who], best = null;
    hand.forEach(function (t, i) {
      dmSides(g, t).forEach(function (side) {
        var n = dmNewEnd(g, t, side), mine = 0, used = 0;
        hand.forEach(function (o, j) { if (j !== i && (o[0] === n || o[1] === n)) mine++; });
        g.chain.forEach(function (c) { if (c[0] === n) used++; if (c[1] === n) used++; });
        var score = (t[0] + t[1]) + 4 * mine + 1.5 * used + (t[0] === t[1] ? 1 : 0);
        if (!best || score > best.score) best = { i: i, side: side, score: score };
      });
    });
    return best;
  }
  function dmAi(g, who, smart) { // plays the heaviest tile that fits (or thinks, with chance `smart`); buys while stuck; passes when the pile is empty
    var bought = 0;
    while (!dmCan(g, who) && g.pile.length) { g[who].push(g.pile.pop()); bought++; }
    if (!dmCan(g, who)) { dmPass(g); return { pass: true, bought: bought }; }
    var pick2 = smart && (smart >= 1 || Math.random() < smart) ? dmThink(g, who) : null;
    if (pick2) { var tt = g[who][pick2.i]; dmPlace(g, who, pick2.i, pick2.side); return { tile: tt, bought: bought }; }
    var best = -1, bi = 0;
    g[who].forEach(function (t, i) { if (dmSides(g, t).length && t[0] + t[1] > best) { best = t[0] + t[1]; bi = i; } });
    var sides = dmSides(g, g[who][bi]), tile = g[who][bi];
    dmPlace(g, who, bi, sides[sides.length - 1]);
    return { tile: tile, bought: bought };
  }
  function dmStart(g) { // highest double starts; no double: the heaviest tile
    var best = null;
    ['me', 'ai'].forEach(function (who) {
      g[who].forEach(function (t, i) {
        var score = (t[0] === t[1] ? 100 : 0) + t[0] + t[1];
        if (!best || score > best.score) best = { who: who, idx: i, tile: t, score: score };
      });
    });
    return best;
  }
  function dmSim(seed, smartAi) { // both sides played by the bot (the 'ai' side thinks when smartAi): used by the self-test
    var g = dmDeal(rng(seed)), st = dmStart(g), n = 0;
    dmPlace(g, st.who, st.idx, 'R');
    var turn = st.who === 'me' ? 'ai' : 'me';
    while (!g.over && n++ < 200) { dmAi(g, turn, turn === 'ai' ? smartAi : 0); turn = turn === 'me' ? 'ai' : 'me'; }
    var ok = !!g.over && g.me.length + g.ai.length + g.pile.length + g.chain.length === 28;
    for (var i = 1; i < g.chain.length; i++) if (g.chain[i - 1][1] !== g.chain[i][0]) ok = false;
    return { over: g.over, ok: ok, turns: n };
  }

  /* ---------- shorts list for the quiz ---------- */
  var shorts = null;
  function loadShorts() {
    if (shorts) return Promise.resolve(shorts);
    return fetch('shorts.json?d=' + new Date().toISOString().slice(0, 10)).then(function (r) { return r.ok ? r.json() : { shorts: [] }; })
      .then(function (j) { shorts = (j && j.shorts) || []; return shorts; }).catch(function () { return []; });
  }

  /* ---------- styles ---------- */
  var css = document.createElement('style');
  css.textContent =
    '.act-over{position:fixed;inset:0;z-index:9400;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:12px}' +
    '.act-card{background:#FFF8EC;border:3px solid var(--line,#141028);border-radius:14px;box-shadow:0 5px 0 var(--line,#141028);padding:12px;width:100%;max-width:360px;max-height:92vh;overflow:auto;display:grid;gap:10px;box-sizing:border-box;font-size:14px}' +
    '.act-top{display:flex;align-items:center;justify-content:space-between;gap:8px}.act-top b{font-size:16px}' +
    '.act-msg{min-height:20px;font-weight:700;text-align:center}' +
    '.act-q{font-size:16px;font-weight:800;line-height:1.3;background:#fff;border:2px solid var(--line,#141028);border-radius:10px;padding:10px}' +
    '.act-ch{display:grid;gap:6px}.act-ch .btn{font-size:15px;padding:10px}' +
    '.act-ch .btn:disabled{opacity:1;filter:none;color:#141028}.act-ch .btn.right{background:#97C459}.act-ch .btn.wrong{background:#F09595}' +
    '.act-card.mn-wide{max-width:440px;padding:10px}.mn-wide .act-body{display:grid;gap:7px}.mn-wide .act-msg{margin:0}' +
    '.mn-phases{display:grid;grid-template-columns:repeat(5,1fr);gap:4px}.mn-phases .btn{display:grid;padding:4px 1px;min-width:0}.mn-phases b{font-size:15px}.mn-phases small{font-size:10px;line-height:1.1;overflow:hidden}' +
    '.mn-hud{display:flex;justify-content:space-between;font-weight:900;font-size:16px}' +
    '.mn-grid{display:grid;gap:2px;margin:0 auto;min-width:min(100%,260px);background:#b8955a;padding:3px;border-radius:10px;border:2px solid var(--line,#141028);box-sizing:border-box;touch-action:manipulation}' +
    '.mn-grid button{aspect-ratio:1;min-width:0;border:0;border-radius:5px;background:#E9C273;box-shadow:inset 0 -4px 0 rgba(120,85,30,.45);font:900 16px/1 system-ui,sans-serif;padding:0;cursor:pointer;color:#141028;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}' +
    '.mn-grid button.open{background:#FFF6DE;box-shadow:none}.mn-grid button.bit{background:#F09595;box-shadow:none}.mn-grid button.crab{background:#FAC775}' +
    '.mn-grid .n1{color:#185FA5}.mn-grid .n2{color:#1D6B3A}.mn-grid .n3{color:#c01828}.mn-grid .n4{color:#5b2a86}.mn-grid .n5,.mn-grid .n6,.mn-grid .n7,.mn-grid .n8{color:#8a4b00}' +
    '.vb-field{position:relative;height:130px;background:linear-gradient(#8fd3ff,#cfefff 62%,#F3DDA8 62%);border:2px solid var(--line,#141028);border-radius:10px;overflow:hidden}' +
    '.vb-ball{position:absolute;top:70px;left:25%;font-size:28px;line-height:1;transform:translateX(-50%);transition:left .35s ease-out,top .35s cubic-bezier(.3,1.4,.6,1);z-index:2}' +
    '.vb-shadow{position:absolute;top:112px;left:25%;width:26px;height:7px;border-radius:50%;background:rgba(0,0,0,.25);transform:translateX(-50%);transition:left .35s ease-out,transform .35s}' +
    '.vb-net{position:absolute;left:50%;top:44px;bottom:0;width:4px;margin-left:-2px;background:repeating-linear-gradient(#333 0 4px,#fff 4px 7px)}' +
    '.vb-side{position:absolute;bottom:4px;font:900 11px/1 system-ui,sans-serif;color:rgba(20,16,40,.45)}.vb-side.l{left:8px}.vb-side.r{right:8px}' +
    '.vb-pop{position:absolute;left:0;right:0;top:8px;text-align:center;font:900 18px/1 "Arial Black",Impact,sans-serif;opacity:0;z-index:3;text-shadow:0 2px 0 #fff}' +
    '.vb-pop.on{animation:vbPop .9s ease-out forwards}.vb-pop.good{color:#1D6B3A}.vb-pop.perf{color:#B5179E}.vb-pop.bad{color:#d8182a}.vb-pop.warn{color:#185FA5}' +
    '@keyframes vbPop{0%{opacity:0;transform:scale(.6)}15%{opacity:1;transform:scale(1.1)}70%{opacity:1;transform:scale(1)}100%{opacity:0;transform:translateY(-8px)}}' +
    '.vb-score{display:flex;justify-content:center;align-items:center;gap:10px;font:800 15px/1 system-ui,sans-serif}.vb-score b{font-size:22px;display:inline-block;min-width:22px;text-align:center}.vb-score i{color:#888;font-style:normal}' +
    '.vb-step{text-align:center;font:900 14px/1 system-ui,sans-serif;letter-spacing:.5px;color:#141028}.vb-step.def{color:#d8182a}' +
    '.vb-perf{position:absolute;top:0;bottom:0;background:#3B6D11}' +
    '.gr-hint{animation:grPulse .8s ease-in-out infinite;box-shadow:0 0 0 3px #FAC775;background:#FFF3CF}@keyframes grPulse{50%{transform:scale(1.07)}}' +
    '.vb-end{display:grid;gap:6px;text-align:center}.vb-res{font:900 20px/1.1 system-ui,sans-serif;margin:0}.vb-res.win{color:#1D6B3A}.vb-res.lose{color:#d8182a}' +
    '.vb-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.vb-stats span{background:#fff;border:2px solid var(--line,#141028);border-radius:10px;padding:4px 2px;display:grid}.vb-stats b{font-size:18px}.vb-stats small{font-size:11px}.vb-prize{font-weight:800;color:#1D6B3A;margin:0}' +
    '.vb-bar{position:relative;height:26px;background:#eee;border:2px solid var(--line,#141028);border-radius:13px;overflow:hidden}' +
    '.vb-zone{position:absolute;top:0;bottom:0;background:#97C459}.vb-mark{position:absolute;top:-2px;bottom:-2px;width:6px;margin-left:-3px;background:#d8182a}' +
    '.vb-go{font:900 20px/1 "Arial Black",Impact,sans-serif;padding:14px;background:#d8182a;color:#ffe850;border:3px solid var(--line,#141028);border-radius:12px;cursor:pointer;touch-action:manipulation}' +
    '.act-card.dm-wide{max-width:440px;height:min(94vh,780px);grid-template-rows:auto auto auto 1fr auto auto;gap:8px;padding:10px}' +
    '.dm-cid{display:flex;gap:8px;align-items:center}.dm-cid img{width:58px;height:auto;flex:none}.dm-cid>div{flex:1;min-width:0}' +
    '.dm-who{display:flex;align-items:center;gap:6px;font-size:12px;font-weight:800}.dm-backs{display:flex;gap:2px;flex-wrap:wrap}.dm-back{width:9px;height:16px;border-radius:2px;background:#7a3b2e;border:1px solid #141028}' +
    '.dm-say{position:relative;margin:4px 0 0;background:#fff;border:2px solid var(--line,#141028);border-radius:12px;padding:6px 9px;font-weight:700;font-size:13px;line-height:1.3;min-height:18px}' +
    '.dm-say::before{content:"";position:absolute;left:-8px;top:10px;border:6px solid transparent;border-right-color:var(--line,#141028)}' +
    '.dm-table{position:relative;background:radial-gradient(#3d9a5c,#25703f);border:3px solid #6b4423;border-radius:14px;padding:10px 6px;overflow:hidden;display:flex;flex-direction:column;justify-content:center;gap:6px;min-height:150px}' +
    '.dm-snake{display:flex;flex-direction:column;gap:8px;align-self:center}.dm-line{display:flex;gap:3px;align-items:center;justify-content:flex-start}.dm-line.rev{flex-direction:row-reverse}' +
    '.dm-empty{color:#e5ffe9;text-align:center;font-weight:700;font-size:13px}' +
    '.dm-tile{flex:none;display:inline-flex;background:#fffdf4;border:2px solid #141028;border-radius:6px;box-shadow:0 2px 0 rgba(0,0,0,.35);padding:0;cursor:default;color:#141028}' +
    '.dm-tile.h{width:54px;height:28px;flex-direction:row}.dm-tile.v{width:30px;height:58px;flex-direction:column}.dm-table .dm-tile.v{width:28px;height:54px}' +
    '.dm-half{flex:1;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);padding:2px;gap:1px}' +
    '.dm-tile.h .dm-half+.dm-half{border-left:1.5px solid #141028}.dm-tile.v .dm-half+.dm-half{border-top:1.5px solid #141028}' +
    '.dm-half i{width:100%;height:100%;border-radius:50%;background:transparent;transform:scale(.72)}.dm-half i.on{background:#141028}' +
    '.dm-tile.flash{animation:dmFlash 1s ease-out}@keyframes dmFlash{0%{box-shadow:0 0 0 6px #ffe850}100%{box-shadow:0 2px 0 rgba(0,0,0,.35)}}' +
    '.dm-ghost{flex:none;width:54px;height:28px;border:2px dashed #ffe850;border-radius:6px;background:rgba(255,232,80,.18);color:#ffe850;font:900 14px/24px system-ui;text-align:center;cursor:pointer;padding:0;animation:dmPulse 1s infinite alternate}' +
    '@keyframes dmPulse{to{background:rgba(255,232,80,.45)}}' +
    '.dm-status{text-align:center;font-weight:800;font-size:13px;min-height:18px}.dm-status.me{color:#1d7a3a}.dm-status.ai{color:#a33}' +
    '.dm-bar{display:flex;gap:8px;align-items:flex-end}.dm-hand{flex:1;display:flex;flex-wrap:wrap;gap:5px;justify-content:center;padding-top:8px;min-height:66px}' +
    '.dm-hand .dm-tile{cursor:pointer;transition:transform .15s,opacity .15s}.dm-hand .dm-tile.ok{transform:translateY(-6px);box-shadow:0 0 0 3px #97C459,0 4px 0 rgba(0,0,0,.35)}' +
    '.dm-hand .dm-tile.no{opacity:.55;filter:grayscale(1);cursor:default}.dm-hand .dm-tile.sel{transform:translateY(-12px);box-shadow:0 0 0 3px #ffe850,0 6px 0 rgba(0,0,0,.35)}' +
    '.dm-pile{flex:none;width:56px;border:2px solid #141028;border-radius:10px;background:#7a3b2e;color:#fff;font:800 11px/1.2 system-ui;padding:8px 4px;text-align:center;cursor:default}' +
    '.dm-pile b{display:block;font-size:18px}.dm-pile.go{cursor:pointer;background:#d8182a;animation:dmPulse2 .8s infinite alternate}@keyframes dmPulse2{to{transform:scale(1.07)}}' +
    '.dm-end{position:absolute;inset:0;background:rgba(10,30,18,.88);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:12px;text-align:center}' +
    '.dm-end h4{margin:0;font:900 22px/1.1 "Arial Black",Impact,sans-serif;color:#ffe850}.dm-end p{margin:0;font-size:13px}.dm-score{font:900 18px system-ui}' +
    '.dm-help{font-size:12px;color:var(--muted,#666);text-align:center}' +
    '.act-row{display:flex;gap:6px;justify-content:center;flex-wrap:wrap}';
  document.head.appendChild(css);

  /* ---------- overlay ---------- */
  function overlay(title) {
    close();
    var o = document.createElement('div');
    o.className = 'act-over';
    o.innerHTML = '<div class="act-card" role="dialog" aria-label="' + esc(title) + '"><div class="act-top"><b>' + title + '</b><button class="btn" type="button" data-x aria-label="Fechar">✕</button></div><div class="act-body"></div></div>';
    document.body.appendChild(o);
    o.querySelector('[data-x]').onclick = close;
    o.addEventListener('click', function (e) { if (e.target === o) close(); });
    return o.querySelector('.act-body');
  }
  var stopFx = null;
  function close() { if (stopFx) { stopFx(); stopFx = null; } var o = document.querySelector('.act-over'); if (o) o.remove(); }

  function prizeTxt(g) { return g ? '+' + G().fmt(g) + ' grana' : ''; }

  /* ---------- Quiz da Fofoca ---------- */
  function quiz() {
    var body = overlay('📰 Quiz da Fofoca');
    body.innerHTML = '<p class="act-msg">Carregando as fofocas…</p>';
    loadShorts().then(function (list) {
      var g = G(), S = g.state(), day = g.today(), qs = buildQuiz(list, day);
      if (!qs.length) { body.innerHTML = '<p class="act-msg">Sem fofoca nova agora. Volte daqui a pouco!</p>'; return; }
      var done = (S.act && S.act.day === day) ? S.act.quiz : [];
      var qi = 0; while (qi < qs.length && done.indexOf(qi) >= 0) qi++;
      if (qi >= qs.length) {
        body.innerHTML = '<p class="act-msg">Você já respondeu as ' + qs.length + ' de hoje. Amanhã tem mais!</p><p>Enquanto isso, veja as fofocas no canal:</p><div class="act-row"><a class="btn" target="_blank" rel="noopener" data-canal href="https://www.youtube.com/@Novela.da.Fofoca">▶ Novela da Fofoca</a></div>';
        body.querySelector('[data-canal]').onclick = function () { g.hit('canal-quiz'); };
        return;
      }
      var q = qs[qi];
      body.innerHTML = '<small>Pergunta ' + (qi + 1) + ' de ' + qs.length + ' · complete a manchete da Novela da Fofoca</small>' +
        '<div class="act-q">' + esc(q.text) + '</div><div class="act-ch">' +
        q.choices.map(function (c) { return '<button class="btn" type="button" data-c="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') +
        '</div><div class="act-row"><a class="btn" target="_blank" rel="noopener" data-v href="https://www.youtube.com/shorts/' + q.id + '">▶ Ver o short e descobrir</a></div><p class="act-msg"></p>';
      body.querySelector('[data-v]').onclick = function () { g.hit('quiz-video'); };
      Array.prototype.forEach.call(body.querySelectorAll('[data-c]'), function (b) {
        b.onclick = function () {
          var right = b.getAttribute('data-c') === q.word, r = g.L.quizClaim(g.state(), day, qi, right);
          Array.prototype.forEach.call(body.querySelectorAll('[data-c]'), function (x) { x.disabled = true; if (x.getAttribute('data-c') === q.word) x.classList.add('right'); });
          if (!right) b.classList.add('wrong');
          g.hit(right ? 'quiz-right' : 'quiz-wrong');
          body.querySelector('.act-msg').innerHTML = (right ? 'Acertou! ' + prizeTxt(r && r.grana) : 'Errou! Era <b>' + esc(q.word) + '</b>.') +
            (qi + 1 < qs.length ? '<br><button class="btn primary" type="button" data-n>Próxima pergunta</button>' : '<br>Fim do quiz de hoje!');
          var n = body.querySelector('[data-n]'); if (n) n.onclick = quiz;
          g.done(right && r && r.grana ? '+' + g.fmt(r.grana) + ' GRANA!' : '');
        };
      });
    });
  }

  /* ---------- Caça na areia: campo minado (owner 2026-12-05: "like a mine field game... bigger, with different phases") ---------- */
  // Board engine (pure; the screen and the self-test use it). Squares are numbered row by row. The "mines" are crabs.
  function mnNew(w, h, m, lives) { var z = function () { var a = []; for (var i = 0; i < w * h; i++) a.push(0); return a; }; return { w: w, h: h, m: m, lives: lives, mine: z(), num: z(), open: z(), flag: z(), placed: false, left: w * h - m, over: null }; }
  function mnAround(b, i) {
    var x = i % b.w, y = (i - x) / b.w, out = [];
    for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
      var nx = x + dx, ny = y + dy; if ((dx || dy) && nx >= 0 && nx < b.w && ny >= 0 && ny < b.h) out.push(ny * b.w + nx);
    }
    return out;
  }
  function mnPlace(b, first, rnd) { // crabs are hidden after the first dig, never on it or next to it
    var safe = [first].concat(mnAround(b, first)), pool = [];
    for (var i = 0; i < b.w * b.h; i++) if (safe.indexOf(i) < 0) pool.push(i);
    for (var k = 0; k < b.m; k++) b.mine[pool.splice(Math.floor(rnd() * pool.length), 1)[0]] = 1;
    for (var j = 0; j < b.w * b.h; j++) b.num[j] = mnAround(b, j).filter(function (n) { return b.mine[n]; }).length;
    b.placed = true;
  }
  function mnDig(b, i, rnd) { // 'open' | 'crab' | null (nothing happened)
    if (b.over || !(i >= 0 && i < b.w * b.h) || b.open[i] || b.flag[i]) return null;
    if (!b.placed) mnPlace(b, i, rnd);
    if (b.mine[i]) { b.open[i] = 1; b.lives -= 1; if (b.lives <= 0) b.over = 'lose'; return 'crab'; }
    var todo = [i];
    while (todo.length) {
      var c = todo.pop(); if (b.open[c] || b.flag[c]) continue;
      b.open[c] = 1; b.left -= 1;
      if (!b.num[c]) mnAround(b, c).forEach(function (n) { if (!b.open[n]) todo.push(n); });
    }
    if (!b.left) b.over = 'win';
    return 'open';
  }
  function mnFlag(b, i) { if (b.over || b.open[i]) return false; b.flag[i] = b.flag[i] ? 0 : 1; return true; }
  function mnChord(b, i, rnd) { // an open number with that many crabs marked (or already found) digs the other neighbours
    if (b.over || !b.open[i] || b.mine[i] || !b.num[i]) return null;
    var ns = mnAround(b, i);
    if (ns.filter(function (n) { return b.flag[n] || (b.open[n] && b.mine[n]); }).length !== b.num[i]) return null;
    var res = null; ns.forEach(function (n) { var r = mnDig(b, n, rnd); if (r && res !== 'crab') res = r; });
    return res;
  }
  var MN_FINDS = ['🪙 um punhado de moedas', '⌚ um relógio de camelô', '🩴 um pé de chinelo velho', '📿 uma pulseira do bloco', '🔑 a chave de alguém', '🧢 um boné cheio de areia'];
  var mnGame = null; // the board in play survives closing the window

  function areia(pick) {
    var body = overlay('🔍 Caça na areia'), A = G().L.ACT.areia, top = G().L.areiaPhase(G().state());
    document.querySelector('.act-card').classList.add('mn-wide');
    var ph = typeof pick === 'number' ? Math.min(pick, top) : (mnGame && !mnGame.b.over ? mnGame.ph : top);
    if (!mnGame || mnGame.ph !== ph || mnGame.b.over) { var P = A.phases[ph]; mnGame = { ph: ph, b: mnNew(P.w, P.h, P.m, A.lives), flagging: false, msg: 'Cave em qualquer lugar: a primeira é sempre segura.' }; }
    var gm = mnGame, b = gm.b;
    body.innerHTML = '<div class="mn-phases">' + A.phases.map(function (p, i) {
      return '<button class="btn' + (i === gm.ph ? ' on' : '') + '" type="button" data-ph="' + i + '"' + (i > top ? ' disabled' : '') + '><b>' + (i > top ? '🔒' : i + 1) + '</b><small>' + p.n + '</small></button>';
    }).join('') + '</div><div class="mn-hud"><span data-crabs></span><span data-lives></span></div><small data-prize></small>' +
      '<div class="mn-grid" style="grid-template-columns:repeat(' + b.w + ',1fr);width:min(100%,calc((92vh - 305px) * ' + (b.w / b.h).toFixed(3) + '))">' +
      b.mine.map(function (_, i) { return '<button type="button" data-i="' + i + '"></button>'; }).join('') + '</div>' +
      '<p class="act-msg"></p><div class="act-row"><button class="btn" type="button" data-mode="dig">⛏️ Cavar</button><button class="btn" type="button" data-mode="flag">🚩 Marcar</button><button class="btn" type="button" data-new>↻ Nova praia</button></div>';
    var cells = body.querySelectorAll('[data-i]');
    function paint() {
      var g = G(), left = g.L.actLeft(g.state(), 'areia', g.today()), flags = 0, found = 0;
      Array.prototype.forEach.call(cells, function (c, i) {
        var crab = b.mine[i] && (b.open[i] || b.over), open = b.open[i] && !b.mine[i];
        flags += b.flag[i] && !b.open[i] ? 1 : 0; found += b.mine[i] && b.open[i] ? 1 : 0;
        c.textContent = crab ? '🦀' : open ? (b.num[i] || '') : b.flag[i] ? '🚩' : '';
        c.className = (open ? 'open n' + b.num[i] : '') + (crab && b.open[i] ? ' bit' : crab ? ' crab' : '');
        c.setAttribute('aria-label', crab ? 'Caranguejo' : open ? 'Aberto, ' + b.num[i] + ' por perto' : b.flag[i] ? 'Marcado' : 'Areia fechada');
      });
      body.querySelector('[data-crabs]').textContent = '🦀 ' + Math.max(0, b.m - flags - found);
      body.querySelector('[data-lives]').textContent = new Array(Math.max(0, b.lives) + 1).join('❤️') + new Array(A.lives - Math.max(0, b.lives) + 1).join('🖤');
      body.querySelector('[data-prize]').textContent = left ? 'Limpe a praia toda e ganhe grana · hoje: ' + left + ' de ' + A.daily + ' com prêmio' : 'Prêmios de hoje já saíram: agora é por esporte.';
      body.querySelector('.act-msg').innerHTML = gm.msg;
      var nx = body.querySelector('[data-next]'); if (nx) nx.onclick = function () { areia(gm.ph + 1); };
      Array.prototype.forEach.call(body.querySelectorAll('[data-mode]'), function (m) { m.classList.toggle('on', (m.getAttribute('data-mode') === 'flag') === gm.flagging); });
    }
    function finish() {
      var g = G(), won = b.over === 'win', r = g.L.areiaClaim(g.state(), g.today(), gm.ph, won) || { grana: 0, mates: 0 };
      g.hit('areia-' + (won ? 'win-' : 'lose-') + (gm.ph + 1));
      if (!won) gm.msg = 'Beliscado! Os caranguejos ganharam essa. Toque em ↻ Nova praia.';
      else {
        gm.msg = 'Praia limpa! Você ainda achou ' + MN_FINDS[Math.floor(Math.random() * MN_FINDS.length)] + '.' +
          (r.grana ? '<br>' + prizeTxt(r.grana) + (r.mates ? ' · +1 Mate Tigrão' : '') : '') +
          (r.unlocked ? '<br><button class="btn primary" type="button" data-next>Próxima fase: ' + A.phases[gm.ph + 1].n + '</button>' : '');
        g.done(r.grana ? '+' + g.fmt(r.grana) + ' GRANA!' : '');
      }
    }
    function act(i, flag) {
      if (b.over) return;
      var res = null;
      if (b.open[i]) res = mnChord(b, i, Math.random);
      else if (flag) { mnFlag(b, i); }
      else res = mnDig(b, i, Math.random);
      if (res) gm.msg = res === 'crab' ? 'Ai! Beliscão de caranguejo. Cuidado!' : '';
      if (b.over) finish();
      paint();
    }
    var press = null, held = false;
    function drop() { clearTimeout(press); press = null; }
    Array.prototype.forEach.call(cells, function (c) {
      var i = +c.getAttribute('data-i');
      c.onpointerdown = function (e) { held = false; drop(); if (e.button === 0 && !b.open[i]) press = setTimeout(function () { press = null; held = true; act(i, true); }, 420); };
      c.onpointerup = c.onpointerleave = c.onpointercancel = drop;
      c.oncontextmenu = function (e) { e.preventDefault(); drop(); if (!held) { if (e.pointerType === 'touch') held = true; act(i, true); } };
      c.onclick = function () { if (held) { held = false; return; } act(i, gm.flagging); };
    });
    Array.prototype.forEach.call(body.querySelectorAll('[data-ph]'), function (x) { x.onclick = function () { if (+x.getAttribute('data-ph') !== gm.ph) areia(+x.getAttribute('data-ph')); }; });
    Array.prototype.forEach.call(body.querySelectorAll('[data-mode]'), function (x) { x.onclick = function () { gm.flagging = x.getAttribute('data-mode') === 'flag'; paint(); }; });
    body.querySelector('[data-new]').onclick = function () { mnGame = null; areia(gm.ph); };
    stopFx = drop;
    paint();
  }

  /* ---------- Futevôlei v2: rally against the Dupla do Leme (owner 2026-12-04: "Melhore a dinâmica do futevôlei tb") ---------- */
  var VB = { win: 5, defGood: 0.3, defPerf: 0.05, perRally: 0.03, rallyMax: 0.2, perf: 0.3 };
  var VB_STEP = ['DOMÍNIO', 'LEVANTADA', 'ATAQUE'];
  function vbJudge(pos, center, width) { var d = Math.abs(pos - center); if (!(d <= width / 2)) return 'miss'; return d <= width * VB.perf / 2 ? 'perf' : 'ok'; }
  function vbDefend(perfect, rally) { return (perfect ? VB.defPerf : VB.defGood) + Math.min(VB.rallyMax, VB.perRally * Math.max(0, rally)); }
  function vbNew() { return { me: 0, them: 0, step: 0, rally: 0, hits: 0, perf: 0, bestRally: 0, over: false, last: '' }; }
  // One touch of the match (pure; the screen and the self-test bot both use it). kind: 'miss' | 'ok' | 'perf'.
  function vbStep(m, kind, rnd) {
    if (m.over) return m;
    if (kind === 'miss') { m.them += 1; m.step = 0; m.rally = 0; m.last = 'caiu'; }
    else {
      m.hits += 1; if (kind === 'perf') m.perf += 1;
      if (m.step === -1) { m.step = 0; m.last = 'defesa'; }
      else if (m.step < 2) { m.step += 1; m.last = m.step === 1 ? 'dominio' : 'levantada'; }
      else {
        m.rally += 1; m.bestRally = Math.max(m.bestRally, m.rally);
        if (rnd() < vbDefend(kind === 'perf', m.rally - 1)) { m.step = -1; m.last = 'defenderam'; }
        else { m.me += 1; m.step = 0; m.rally = 0; m.last = kind === 'perf' ? 'ponto-perf' : 'ponto'; }
      }
    }
    if (m.me >= VB.win || m.them >= VB.win) m.over = true;
    return m;
  }
  function vbSim(skill, rnd) { // bot: a touch lands with chance `skill` (defesa: skill - 0.1), a third of the landed ones are perfect
    var m = vbNew(), guard = 0;
    while (!m.over && guard++ < 2000) { var p = rnd(), s = m.step === -1 ? skill - 0.1 : skill; vbStep(m, p > s ? 'miss' : p < s * 0.33 ? 'perf' : 'ok', rnd); }
    return m;
  }
  function volei() {
    var body = overlay('🏐 Futevôlei de toque');
    var g = G(), left = g.L.actLeft(g.state(), 'volei', g.today());
    body.innerHTML = '<small>Partida até ' + VB.win + ' contra a Dupla do Leme. Seu lado dá 3 toques: <b>domínio, levantada e ataque</b>. Toque (ou Espaço) com o marcador no verde; no meio escuro é <b>perfeito</b> e o ataque quase nunca é defendido. ' +
      (left ? '+' + g.fmt(g.L.voleiPer(g.state())) + ' grana por toque (até ' + g.L.ACT.volei.cap + ') · hoje: ' + left + ' de ' + g.L.ACT.volei.daily + ' com prêmio' : 'Prêmios de hoje já saíram; agora vale o recorde.') +
      (g.state().act && g.state().act.voleiBest ? ' · recorde: ' + g.state().act.voleiBest + ' toques' : '') + '</small>' +
      '<div class="vb-score"><span>Você <b data-me>0</b></span><i>×</i><span><b data-them>0</b> Dupla do Leme</span></div>' +
      '<div class="vb-field"><div class="vb-net"></div><span class="vb-side l">VOCÊ</span><span class="vb-side r">LEME</span><div class="vb-shadow"></div><div class="vb-ball">⚽</div><div class="vb-pop"></div></div>' +
      '<div class="vb-step"></div>' +
      '<div class="vb-bar"><div class="vb-zone"><i class="vb-perf"></i></div><div class="vb-mark"></div></div>' +
      '<button class="vb-go" type="button">TOCA!</button><p class="act-msg"></p>';
    var $ = function (s) { return body.querySelector(s); };
    var zone = $('.vb-zone'), perfEl = $('.vb-perf'), mark = $('.vb-mark'), ball = $('.vb-ball'), shadow = $('.vb-shadow'), pop = $('.vb-pop'), stepEl = $('.vb-step'), go = $('.vb-go'), msg = $('.act-msg');
    var m = vbNew(), ph = 0, speed = 0.55, width = 0.32, center = 0.5, live = true, last = performance.now(), raf = 0, lockUntil = 0, ptHits = 0;
    function place() {
      var hard = Math.min(1, ptHits / 12), def = m.step === -1;
      speed = Math.min(1.6, 0.55 + 0.04 * m.hits + 0.25 * hard) * (def ? 1.25 : 1);
      width = Math.max(0.12, 0.32 - 0.004 * m.hits - 0.06 * hard) * (def ? 0.75 : 1);
      center = Math.max(width / 2 + 0.02, Math.min(1 - width / 2 - 0.02, 0.2 + Math.random() * 0.6));
      zone.style.left = (100 * (center - width / 2)) + '%'; zone.style.width = (100 * width) + '%';
      perfEl.style.left = (50 - 50 * VB.perf) + '%'; perfEl.style.width = (100 * VB.perf) + '%';
      stepEl.className = 'vb-step' + (def ? ' def' : '');
      stepEl.textContent = def ? '🛡️ DEFESA! Eles atacaram' : (m.step + 1) + '/3 · ' + VB_STEP[m.step];
    }
    function ballTo(x, y) { ball.style.left = x + '%'; ball.style.top = y + 'px'; shadow.style.left = x + '%'; shadow.style.transform = 'translateX(-50%) scale(' + (0.5 + y / 160) + ')'; }
    function say(t, cls) { pop.textContent = t; pop.className = 'vb-pop ' + (cls || ''); void pop.offsetWidth; pop.classList.add('on'); }
    function score() { $('[data-me]').textContent = m.me; $('[data-them]').textContent = m.them; msg.textContent = 'Toques: ' + m.hits + (m.perf ? ' · perfeitos: ' + m.perf : '') + (m.rally ? ' · rally: ' + m.rally : ''); }
    function now() { // marker position from real elapsed time (a slow phone drops frames, not fairness)
      var t = performance.now(); ph += speed * (t - last) / 1000; last = t;
      var x = ph % 2; return x <= 1 ? x : 2 - x;
    }
    function frame() { mark.style.left = (100 * now()) + '%'; if (live) raf = requestAnimationFrame(frame); }
    function key(e) { if (e.key === ' ' || e.code === 'Space') { e.preventDefault(); touch(e); } }
    document.addEventListener('keydown', key);
    ballTo(25, 70); place(); score(); raf = requestAnimationFrame(frame);
    stopFx = function () { live = false; cancelAnimationFrame(raf); document.removeEventListener('keydown', key); };
    function end() {
      live = false; cancelAnimationFrame(raf); document.removeEventListener('keydown', key); go.disabled = true;
      [stepEl, $('.vb-bar'), go].forEach(function (e) { e.style.display = 'none'; });
      var won = m.me > m.them, r = g.L.voleiClaim(g.state(), g.today(), m.hits); g.hit('volei-end');
      var stat = function (n, t) { return '<span><b>' + n + '</b><small>' + t + '</small></span>'; };
      msg.innerHTML = '<div class="vb-end"><p class="vb-res ' + (won ? 'win' : 'lose') + '">' + (won ? '🏆 Vitória! ' : 'Derrota. ') + m.me + ' × ' + m.them + '</p>' +
        '<p><small>' + (won ? 'A Dupla do Leme pediu revanche amanhã.' : 'A Dupla do Leme comemorou na areia. Bora de novo?') + '</small></p>' +
        '<div class="vb-stats">' + stat(m.hits, 'toques') + stat(m.perf, 'perfeitos') + stat(m.bestRally, 'maior rally') + '</div>' +
        (r.record && m.hits ? '<p>Recorde novo! 🏅</p>' : '') + (r.grana ? '<p class="vb-prize">' + prizeTxt(r.grana) + '</p>' : '') +
        '<button class="btn primary" type="button" data-again>Jogar de novo</button></div>';
      body.querySelector('[data-again]').onclick = volei;
      g.done(r.grana ? '+' + g.fmt(r.grana) + ' GRANA!' : '');
    }
    function touch(e) {
      if (!live || performance.now() < lockUntil) return;
      var pos = now(); mark.style.left = (100 * pos) + '%';
      var kind = vbJudge(pos, center, width), before = m.step;
      vbStep(m, kind, Math.random);
      if (kind === 'perf') try { if (e && e.isTrusted && navigator.vibrate) navigator.vibrate(15); } catch (er) {}
      if (m.last === 'caiu') { ptHits = 0; ballTo(before === -1 ? 30 : 22, 92); say('CAIU! Ponto deles', 'bad'); lockUntil = performance.now() + 700; setTimeout(function () { if (live) ballTo(25, 70); }, 600); }
      else if (m.last === 'ponto' || m.last === 'ponto-perf') { ptHits = 0; ballTo(80, 92); say(m.last === 'ponto-perf' ? 'PERFEITO! PONTO!' : 'PONTO!', 'good'); lockUntil = performance.now() + 700; setTimeout(function () { if (live) ballTo(25, 70); }, 650); }
      else if (m.last === 'defenderam') { ptHits++; ballTo(75, 10); say('DEFENDERAM! Lá vem…', 'warn'); lockUntil = performance.now() + 500; setTimeout(function () { if (live) ballTo(28, 60); }, 450); }
      else { ptHits++; if (m.last === 'dominio') ballTo(30, 55); else if (m.last === 'levantada') ballTo(35, 6); else ballTo(25, 60); say(kind === 'perf' ? 'PERFEITO!' : m.last === 'defesa' ? 'DEFENDEU!' : 'BOA!', kind === 'perf' ? 'perf' : 'good'); }
      score();
      if (m.over) { setTimeout(end, 650); live = true; go.disabled = true; lockUntil = Infinity; return; }
      place();
    }
    go.onclick = touch;
  }

  /* ---------- Dominó com a Cidinha (v2, docs/SPEC.md) ---------- */
  var CIDINHA = { play: ['Batida seca!', 'Toma essa, garoto!', 'Na mesa da praça quem manda sou eu.', 'Fecha essa ponta aí, ó.', 'Viu, Tonny? Assim que se joga.', 'O Tonny até latiu dessa!'],
    buy: ['Vai comprar, é? Hehe.', 'O monte é seu amigo hoje.', 'Até o Tonny sabia que você ia comprar.'], pass: ['Passo. Mas tô de olho.', 'Toca aí, toca.'],
    meBuy: ['Comprando, é? O monte não morde.', 'Pode pegar, eu espero. O Tonny também.'], mePass: ['Passou? Hehe. Minha vez.'],
    open: ['Senta aí. Bora jogar antes de acabar o almoço.', 'Puxa a cadeira. O Tonny fica de juiz.'],
    win: 'Vai pra casa, garoto! Volta amanhã que eu deixo você jogar.', lose: 'Sorte de principiante... amanhã eu quero revanche!' };
  var PIPS = { 0: [], 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  var PIPS_H = { 6: [0, 1, 2, 6, 7, 8] }; // six lies along the tile on a horizontal half
  var SCORE = { me: 0, ai: 0 };
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function half(n, horiz) { var on = (horiz && PIPS_H[n]) || PIPS[n], h = '<span class="dm-half">'; for (var i = 0; i < 9; i++) h += '<i class="' + (on.indexOf(i) >= 0 ? 'on' : '') + '"></i>'; return h + '</span>'; }
  function tileHtml(t, o) {
    o = o || {};
    var horiz = !o.v;
    return '<button type="button" class="dm-tile ' + (horiz ? 'h' : 'v') + ' ' + (o.cls || '') + '" ' + (o.attr || '') + ' aria-label="pedra ' + t[0] + ' e ' + t[1] + '">' + half(t[0], horiz) + half(t[1], horiz) + '</button>';
  }
  function domino() {
    var body = overlay('🎲 Jogue dominó no almoço com a Cidinha');
    body.parentNode.classList.add('dm-wide');
    body.style.display = 'contents';
    var g = G(), gm = dmDeal(Math.random), sel = -1, busy = false, flash = -1, timers = [];
    var say = pick(CIDINHA.open), status = '', mustOpen = null;
    stopFx = function () { timers.forEach(clearTimeout); timers = []; };
    function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
    function buzz() { try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { /* no vibration */ } }

    var st = dmStart(gm);
    var stTxt = st.tile[0] === st.tile[1] ? 'a bucha de ' + st.tile[0] : 'a pedra ' + st.tile[0] + '|' + st.tile[1];
    if (st.who === 'me') { mustOpen = st.tile; status = 'Você começa: jogue ' + stTxt + '.'; }
    else { status = 'A Cidinha tem ' + stTxt + ' e começa.'; busy = true; later(function () { place('ai', st.idx, 'R'); say = 'Começo eu, com ' + stTxt + '. Vai se preparando!'; afterAi(); }, 1100); }

    function place(who, idx, side) {
      var ok = dmPlace(gm, who, idx, side);
      if (ok) { flash = side === 'L' ? 0 : gm.chain.length - 1; if (who === 'me') buzz(); }
      return ok;
    }
    function afterAi() { busy = false; if (gm.over) return finish(); status = dmCan(gm, 'me') ? 'Sua vez.' : (gm.pile.length ? 'Nenhuma pedra serve: compre no monte.' : 'Nenhuma pedra serve e o monte acabou: passe a vez.'); draw(); }
    function aiTurn() {
      if (gm.over) return finish();
      busy = true; status = 'Cidinha pensando…'; draw();
      later(function () {
        var r = dmAi(gm, 'ai', g.L.dominoSmart(g.state()));
        if (r.pass) say = pick(CIDINHA.pass);
        else { flash = (gm.chain[0] === undefined) ? -1 : (gm.chain[0][0] === r.tile[0] && gm.chain[0][1] === r.tile[1]) || (gm.chain[0][0] === r.tile[1] && gm.chain[0][1] === r.tile[0]) ? 0 : gm.chain.length - 1; say = (r.bought ? '+' + r.bought + ' do monte. ' + pick(CIDINHA.buy) + ' ' : '') + pick(CIDINHA.play); }
        afterAi();
      }, 900 + Math.random() * 500);
    }
    function mePlayed() { sel = -1; mustOpen = null; if (gm.over) return finish(); aiTurn(); }
    function finish() {
      var win = gm.over === 'me', r = g.L.dominoClaim(g.state(), g.today(), win), blocked = gm.me.length && gm.ai.length;
      SCORE[win ? 'me' : 'ai'] += 1;
      busy = true; status = 'Fim de jogo.'; draw();
      g.hit(win ? 'domino-win' : 'domino-lose');
      say = win ? CIDINHA.lose : CIDINHA.win;
      var end = document.createElement('div');
      end.className = 'dm-end';
      end.innerHTML = '<h4>' + (win ? '🎉 Você bateu!' : 'A Cidinha ganhou') + '</h4>' +
        '<p>' + (blocked ? 'Jogo trancado: você ficou com ' + dmPips(gm.me) + ' pontos na mão, a Cidinha com ' + dmPips(gm.ai) + '. ' + (win ? 'Menos pontos, vitória sua.' : 'Ganha quem tem menos (empate é da casa).') : (win ? 'Você jogou a última pedra.' : 'Ela jogou a última pedra antes de você.')) + '</p>' +
        (r.grana ? '<p><b>' + prizeTxt(r.grana) + '</b></p>' : '<p>Prêmios de hoje já saíram; essa foi pela honra.</p>') +
        (win ? '<p>Nível ' + g.L.dominoLevel(g.state()) + ' na próxima: a Cidinha joga mais esperta e o prêmio sobe.</p>' : '') +
        '<div class="dm-score">Você ' + SCORE.me + ' × ' + SCORE.ai + ' Cidinha</div>' +
        '<div class="act-row"><button class="btn primary" type="button" data-new>Revanche</button><button class="btn" type="button" data-out>Sair</button></div>';
      body.querySelector('.dm-table').appendChild(end);
      body.querySelector('.dm-say').textContent = '“' + say + '”';
      end.querySelector('[data-new]').onclick = domino;
      end.querySelector('[data-out]').onclick = close;
      g.done(r.grana ? '+' + g.fmt(r.grana) + ' GRANA!' : '');
    }
    function fits(t) {
      if (mustOpen) return t === mustOpen ? ['R'] : [];
      return dmSides(gm, t);
    }
    function snake(tableW) { // rows filled by width; reversed rows run right to left so the line snakes
      var items = [], e = dmEnds(gm), selT = sel >= 0 ? gm.me[sel] : null, sides = selT ? fits(selT) : [];
      if (selT && sides.indexOf('L') >= 0 && gm.chain.length) items.push({ ghost: 'L', n: e[0], w: 57 });
      gm.chain.forEach(function (t, i) { items.push({ t: t, i: i, w: t[0] === t[1] ? 31 : 57 }); });
      if (selT && sides.indexOf('R') >= 0 && gm.chain.length) items.push({ ghost: 'R', n: e[1], w: 57 });
      if (!items.length) return '<div class="dm-empty">Mesa vazia: a primeira pedra abre o jogo</div>';
      var max = Math.max(120, tableW - 16), rows = [[]], used = 0;
      items.forEach(function (it) { if (used + it.w > max && rows[rows.length - 1].length) { rows.push([]); used = 0; } rows[rows.length - 1].push(it); used += it.w; });
      var widest = 0; rows.forEach(function (r) { var w = r.reduce(function (n, it) { return n + it.w; }, 0); if (w > widest) widest = w; });
      var h = '<div class="dm-snake" style="width:' + widest + 'px">';
      rows.forEach(function (row, r) {
        var rev = r % 2 === 1;
        h += '<div class="dm-line' + (rev ? ' rev' : '') + '">' + row.map(function (it) {
          if (it.ghost) return '<button type="button" class="dm-ghost" data-side="' + it.ghost + '" aria-label="Encaixar ' + (it.ghost === 'L' ? 'no começo' : 'no fim') + ' da mesa, na ponta ' + it.n + '">' + it.n + '</button>';
          var dbl = it.t[0] === it.t[1], t = rev ? [it.t[1], it.t[0]] : it.t; // reversed rows flip the tile so touching numbers stay together
          return tileHtml(t, { v: dbl, cls: it.i === flash ? 'flash' : '', attr: 'tabindex="-1"' });
        }).join('') + '</div>';
      });
      return h + '</div>';
    }
    function draw() {
      var left = g.L.actLeft(g.state(), 'domino', g.today()), myTurn = !busy && !gm.over;
      var stuck = myTurn && !mustOpen && !dmCan(gm, 'me');
      var backs = ''; for (var k = 0; k < gm.ai.length; k++) backs += '<span class="dm-back"></span>';
      var h = '<div class="dm-cid"><img src="art/game/cidinha.png" alt="Cidinha com o Tonny no colo"><div>' +
        '<div class="dm-who">Cidinha e o Tonny <span class="dm-backs" aria-label="' + gm.ai.length + ' pedras">' + backs + '</span></div>' +
        '<p class="dm-say">“' + esc(say) + '”</p></div></div>' +
        '<div class="dm-help">Nível ' + g.L.dominoLevel(g.state()) + ' · vitória paga ~' + g.fmt(g.L.dominoPrize(g.state())) + ' · ' + (left ? 'Partidas com prêmio hoje: ' + left + ' de ' + g.L.ACT.domino.daily : 'Prêmios de hoje já saíram; agora é pela honra') + ' · Placar: você ' + SCORE.me + ' × ' + SCORE.ai + ' Cidinha</div>' +
        '<div class="dm-table"></div>' +
        '<div class="dm-status ' + (busy ? 'ai' : 'me') + '">' + esc(status) + '</div>' +
        '<div class="dm-bar"><button type="button" class="dm-pile' + (stuck ? ' go' : '') + '"' + (stuck ? '' : ' disabled') + '>' + (stuck && !gm.pile.length ? '<b>⏭</b>Passar' : '<b>' + gm.pile.length + '</b>' + (stuck ? 'Comprar' : 'monte')) + '</button>' +
        '<div class="dm-hand">' + gm.me.map(function (t, i) {
          var ok = myTurn && fits(t).length > 0;
          return tileHtml(t, { v: true, cls: i === sel ? 'sel' : ok ? 'ok' : 'no', attr: 'data-i="' + i + '"' + (ok ? '' : ' disabled') });
        }).join('') + '</div></div>';
      body.innerHTML = h;
      var table = body.querySelector('.dm-table');
      table.innerHTML = snake(table.clientWidth || 380);
      flash = -1;
      Array.prototype.forEach.call(body.querySelectorAll('.dm-hand [data-i]:not([disabled])'), function (b) {
        b.onclick = function () {
          var i = +b.getAttribute('data-i');
          if (sel === i) { sel = -1; status = 'Sua vez.'; return draw(); }
          var t = gm.me[i], sides = fits(t), e = dmEnds(gm);
          if (sides.length === 2 && e && e[0] !== e[1]) { sel = i; status = 'Toque na ponta da mesa onde quer encaixar (as marcadas em amarelo).'; return draw(); }
          place('me', i, sides[0]); mePlayed();
        };
      });
      Array.prototype.forEach.call(body.querySelectorAll('.dm-ghost'), function (b) {
        b.onclick = function () { if (sel < 0) return; place('me', sel, b.getAttribute('data-side')); mePlayed(); };
      });
      var pile = body.querySelector('.dm-pile.go');
      if (pile) pile.onclick = function () {
        if (gm.pile.length) { gm.me.push(gm.pile.pop()); say = pick(CIDINHA.meBuy); status = dmCan(gm, 'me') ? 'Essa serve! Sua vez.' : 'Ainda não serve: compre de novo.'; draw(); }
        else { dmPass(gm); say = pick(CIDINHA.mePass); if (gm.over) return finish(); aiTurn(); }
      };
    }
    draw();
  }

  /* ---------- Vagão Lotado: fit the crowd in before the doors close (rules in logic.js) ---------- */
  var VG_CORES = ['', '#7F77DD', '#1D9E75', '#D85A30', '#378ADD', '#BA7517', '#D4537E', '#5F5E5A'];
  var VG_PELE = ['#8D5A2B', '#F1C9A0', '#BA7517', '#6B4423'];
  var VG_ARTE = []; // the 8 passenger portraits (art/game/passageiro-N.png); coloured figures until they load
  function vgArte(done) {
    if (VG_ARTE.length) return;
    var dir = (window.ROLE_SITE && window.ROLE_SITE.artDir) || 'art/game/';
    for (var i = 1; i <= 8; i++) { var im = new Image(); im.onload = done; im.src = dir + 'passageiro-' + i + '.png'; VG_ARTE.push(im); }
  }
  function vagao() {
    var g = G(), L = g.L, V = L.VAGAO, body = overlay('🚃 Vagão Lotado');
    body.parentNode.style.maxWidth = '520px'; // owner, 11 Dec: a bigger game on screen
    // cell size: fill the screen (room for the "next" panel on the side and the buttons below), 24 to 44 px
    var size = Math.max(24, Math.min(44, Math.floor(Math.min((Math.min(innerWidth, 520) - 160) / V.w, (innerHeight - 310) / V.h))));
    var goal = L.vagaoGoal(g.state()), gm = L.vagaoNew(Math.floor(Math.random() * 4294967295), goal), left = L.vagaoSecs(goal) * 1000, fall = L.vagaoFall(g.state()), fallIn = fall, last = Date.now(), timer = null, done = false;
    body.innerHTML = '<div class="vg-top" style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:2px 10px;font:800 15px system-ui;margin-bottom:6px"><span data-time></span><span>Nível ' + L.vagaoLevel(g.state()) + '</span><span data-rows></span></div>' +
      '<div style="display:flex;gap:8px;justify-content:center;align-items:flex-start;min-width:0">' +
      '<div style="position:relative;width:max-content"><canvas width="' + V.w * size + '" height="' + V.h * size + '" aria-label="Vagão do trem" style="display:block;border:6px solid #5F5E5A;border-radius:14px;background:#D3D1C7;max-width:100%"></canvas></div>' +
      '<div style="flex:none;width:74px;text-align:center;font:800 11px system-ui"><div style="margin-bottom:4px">Próximo na plataforma</div>' +
      '<canvas data-next width="' + 4 * 16 + '" height="' + 3 * 16 + '" aria-label="Próximo grupo a entrar" style="display:block;margin:0 auto;border:3px solid #5F5E5A;border-radius:10px;background:#EDEBE3"></canvas></div></div>' +
      '<div class="act-row" style="margin-top:8px"><button class="btn" type="button" data-v="l" aria-label="Esquerda" style="min-width:64px;font-size:20px">◀</button><button class="btn" type="button" data-v="r" aria-label="Girar" style="min-width:64px;font-size:20px">⟳</button><button class="btn" type="button" data-v="d" aria-label="Direita" style="min-width:64px;font-size:20px">▶</button><button class="btn primary" type="button" data-v="b" aria-label="Empurrar para baixo" style="min-width:64px;font-size:20px">⬇</button></div>' +
      '<p class="dm-help">Gire e encaixe a galera. Fileira cheia = todo mundo acomodado. Complete ' + goal + ' fileiras antes das portas fecharem. Vitória paga cerca de <b>' + g.fmt(L.vagaoPrize(g.state())) + '</b> (o prêmio acompanha a fase). Cada vitória sobe de nível: mais uma fileira, o grupo cai mais rápido e o prêmio cresce.</p>';
    var cv = body.querySelector('canvas'), c0 = cv.getContext('2d'), c = c0, nx = body.querySelector('[data-next]'), cn = nx.getContext('2d'), size0 = size;
    function pessoa(x, y, color, ox, oy) {
      var px = x * size + (ox || 0), py = y * size + (oy || 0), face = VG_ARTE[(x * 3 + color) % 8];
      if (face && face.complete && face.naturalWidth) { // a tile in the group's colour with a commuter squeezed into it
        c.fillStyle = VG_CORES[color]; c.fillRect(px + 1, py + 1, size - 2, size - 2);
        c.drawImage(face, px + 1, py + 2, size - 2, size - 3);
        c.lineWidth = 2; c.strokeStyle = '#2C2C2A'; c.strokeRect(px + 1, py + 1, size - 2, size - 2);
        return;
      }
      c.fillStyle = VG_CORES[color]; c.fillRect(px + 2, py + 12, size - 4, size - 14);
      c.beginPath(); c.arc(px + size / 2, py + 11, 9, 0, Math.PI * 2); c.fillStyle = VG_PELE[(x + color) % 4]; c.fill();
      c.lineWidth = 2; c.strokeStyle = '#2C2C2A'; c.stroke(); c.strokeRect(px + 2, py + 12, size - 4, size - 14);
    }
    function draw() {
      c.clearRect(0, 0, cv.width, cv.height);
      for (var y = 0; y < gm.h; y++) for (var x = 0; x < gm.w; x++) if (gm.cells[y * gm.w + x]) pessoa(x, y, gm.cells[y * gm.w + x]);
      var land = L.vagaoLand(gm);
      if (gm.piece && land > gm.piece.y) { // shadow: where the group stops if pushed down now
        c.save(); c.globalAlpha = 0.28; c.fillStyle = VG_CORES[gm.piece.color];
        gm.piece.cells.forEach(function (p) { c.fillRect((gm.piece.x + p[0]) * size + 2, (land + p[1]) * size + 2, size - 4, size - 4); });
        c.restore();
      }
      if (gm.piece) gm.piece.cells.forEach(function (p) { pessoa(gm.piece.x + p[0], gm.piece.y + p[1], gm.piece.color); });
      cn.clearRect(0, 0, nx.width, nx.height);
      if (gm.next && !gm.over) { // the next group, centred in its little window
        var cs = gm.next.cells, wx = Math.max.apply(null, cs.map(function (p) { return p[0]; })) + 1, wy = Math.max.apply(null, cs.map(function (p) { return p[1]; })) + 1;
        c = cn; size = 16;
        cs.forEach(function (p) { pessoa(p[0], p[1], gm.next.color, (nx.width - wx * 16) / 2, (nx.height - wy * 16) / 2); });
        c = c0; size = size0;
      }
      body.querySelector('[data-time]').textContent = '🚪 Portas fecham em ' + Math.max(0, Math.ceil(left / 1000)) + 's';
      body.querySelector('[data-rows]').textContent = 'Fileiras ' + gm.rows + '/' + goal;
    }
    function finish() {
      if (done) return; done = true; clearInterval(timer);
      var r = L.vagaoClaim(g.state(), g.today(), gm.rows), won = gm.won;
      g.hit(won ? 'vagao-win' : 'vagao-lose');
      draw();
      var end = document.createElement('div');
      end.className = 'dm-end';
      end.innerHTML = '<h4>' + (won ? '🎉 Coube!' : 'Não coube...') + '</h4><p>' + (won ? 'A Rosângela entrou e as portas fecharam.' : left <= 0 ? 'As portas fecharam antes.' : 'O vagão entupiu até o teto.') + '</p>' +
        (r.grana ? '<p><b>' + prizeTxt(r.grana) + (r.trains ? ' · +' + r.trains + ' trens na meta' : '') + '</b></p>' : '<p>' + (gm.rows ? 'Prêmios de hoje já saíram; essa foi pela honra.' : 'Complete pelo menos 1 fileira para ganhar algo.') + '</p>') +
        (won ? '<p>' + (goal < V.max ? 'Nível ' + L.vagaoLevel(g.state()) + ' no próximo vagão: <b>' + L.vagaoGoal(g.state()) + ' fileiras</b>, grupo mais rápido e prêmio maior.' : 'Você chegou ao vagão mais lotado!') + '</p>' : '') +
        '<div class="act-row"><button class="btn primary" type="button" data-new>' + (won ? 'Próximo vagão' : 'De novo') + '</button><button class="btn" type="button" data-out>Sair</button></div>';
      cv.parentNode.appendChild(end);
      end.querySelector('[data-new]').onclick = vagao;
      end.querySelector('[data-out]').onclick = close;
      g.done(r.grana ? '+' + g.fmt(r.grana) + ' GRANA!' : '');
    }
    function act(a) {
      if (done) return;
      if (a === 'l') L.vagaoMove(gm, -1); else if (a === 'd') L.vagaoMove(gm, 1); else if (a === 'r') L.vagaoRotate(gm); else { L.vagaoDrop(gm); fallIn = fall; if (navigator.vibrate) navigator.vibrate(15); }
      draw(); if (gm.over) finish();
    }
    body.querySelectorAll('[data-v]').forEach(function (b) { b.onclick = function () { act(b.getAttribute('data-v')); }; });
    function key(e) { var a = { ArrowLeft: 'l', ArrowRight: 'd', ArrowUp: 'r', ArrowDown: 'b', ' ': 'b' }[e.key]; if (a) { e.preventDefault(); act(a); } }
    document.addEventListener('keydown', key);
    timer = setInterval(function () {
      var now = Date.now(), dt = Math.min(500, now - last); last = now; // a hidden tab does not eat the clock
      left -= dt; fallIn -= dt;
      if (fallIn <= 0) { L.vagaoStep(gm); fallIn = fall; }
      draw(); if (gm.over || left <= 0) finish();
    }, 100);
    stopFx = function () { done = true; clearInterval(timer); document.removeEventListener('keydown', key); };
    vgArte(function () { if (!done) draw(); });
    draw();
  }

  /* ---------- Camelô do Vagão: serve the passengers before they give up (rules in logic.js) ---------- */
  function camelo() {
    var g = G(), L = g.L, C = L.CAMELO, body = overlay('🛍️ Camelô do Vagão');
    var level = L.camelLevel(g.state()), gm = L.camelNew(Math.floor(Math.random() * 4294967295), level), last = Date.now(), timer = null, done = false;
    var dir = (window.ROLE_SITE && window.ROLE_SITE.artDir) || 'art/game/';
    var seats = ''; for (var i = 0; i < C.seats; i++) seats += '<div data-seat="' + i + '" style="border:2px solid #2C2C2A;border-radius:12px;background:#D3D1C7;padding:4px;text-align:center;min-height:132px"><div data-want style="font-size:24px;line-height:30px;height:30px"></div><img data-face alt="" style="width:72px;height:72px;object-fit:contain"><div style="height:8px;border-radius:5px;background:#fff;overflow:hidden;border:1px solid #2C2C2A"><i data-bar style="display:block;height:100%;width:0"></i></div></div>';
    body.innerHTML = '<div style="display:flex;justify-content:space-between;font:800 14px system-ui;margin-bottom:6px"><span data-time></span><span data-sales></span><span data-lives></span></div>' +
      '<div style="position:relative"><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">' + seats + '</div>' +
      '<div data-say style="text-align:center;font:800 13px system-ui;min-height:20px;margin:6px 0">Olha o camelô! Atenda quem está com pressa.</div>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">' + C.items.map(function (it, n) { return '<button class="btn" type="button" data-item="' + n + '" style="font-size:28px;line-height:1.1;padding:8px 2px;min-height:66px">' + it.e + '<small style="display:block;font-size:11px">' + it.name + '</small></button>'; }).join('') + '</div></div>' +
      '<p class="dm-help">Nível ' + (level + 1) + ' · meta: ' + gm.goal + ' vendas antes da próxima estação · vitória paga ~' + g.fmt(L.camelPrize(g.state())) + '. 3 clientes desistindo e acabou. Cada vitória sobe de nível: mais vendas, freguesia mais apressada e prêmio maior.</p>';
    var say = body.querySelector('[data-say]');
    function draw() {
      body.querySelector('[data-time]').textContent = '🚉 ' + Math.ceil(gm.time / 1000) + 's';
      body.querySelector('[data-sales]').textContent = 'Vendas ' + gm.sales + '/' + gm.goal;
      body.querySelector('[data-lives]').textContent = '❤️'.repeat(Math.max(0, C.lives - gm.lost)) || '💔';
      gm.seats.forEach(function (p, i) {
        var el = body.querySelector('[data-seat="' + i + '"]'), img = el.querySelector('[data-face]'), want = el.querySelector('[data-want]'), bar = el.querySelector('[data-bar]');
        var wt = p ? p.wants.map(function (w) { return C.items[w].e; }).join(' ') : '';
        if (want.textContent !== wt) want.textContent = wt;
        img.style.visibility = p ? 'visible' : 'hidden';
        if (p && img.getAttribute('data-n') !== String(p.face)) { img.setAttribute('data-n', p.face); img.src = dir + 'passageiro-' + p.face + '.png'; }
        var f = p ? Math.max(0, p.left / p.max) : 0;
        bar.style.width = (100 * f) + '%'; bar.style.background = f > 0.55 ? '#97C459' : f > 0.25 ? '#EF9F27' : '#E24B4A';
      });
    }
    function finish() {
      if (done) return; done = true; clearInterval(timer);
      var r = L.camelClaim(g.state(), g.today(), gm.sales), won = gm.won;
      g.hit(won ? 'camelo-win' : 'camelo-lose');
      draw();
      var end = document.createElement('div');
      end.className = 'dm-end';
      end.innerHTML = '<h4>' + (won ? '🎉 Vendeu tudo!' : 'Chegou a estação...') + '</h4><p>' + (won ? 'Meta batida: ' + gm.sales + ' vendas.' : (gm.lost >= C.lives ? 'A freguesia desistiu.' : 'O tempo acabou.') + ' Você vendeu ' + gm.sales + ' de ' + gm.goal + '.') + '</p>' +
        (r.grana ? '<p><b>' + prizeTxt(r.grana) + (r.trains ? ' · +' + r.trains + ' trens na meta' : '') + '</b></p>' : '<p>' + (gm.sales ? 'Prêmios de hoje já saíram; essa foi pela honra.' : 'Venda pelo menos 1 para ganhar algo.') + '</p>') +
        (won ? '<p>Nível ' + (L.camelLevel(g.state()) + 1) + ' na próxima viagem: <b>' + L.camelGoal(g.state()) + ' vendas</b>, freguesia mais apressada e prêmio maior.</p>' : '') +
        '<div class="act-row"><button class="btn primary" type="button" data-new>' + (won ? 'Próxima viagem' : 'De novo') + '</button><button class="btn" type="button" data-out>Sair</button></div>';
      say.parentNode.appendChild(end);
      end.querySelector('[data-new]').onclick = camelo;
      end.querySelector('[data-out]').onclick = close;
      g.done(r.grana ? '+' + g.fmt(r.grana) + ' GRANA!' : '');
    }
    function sell(n) {
      if (done) return;
      var res = L.camelSell(gm, n);
      say.textContent = res === 'sale' ? 'Vendido! 💰' : res === 'part' ? 'Falta mais um item!' : 'Ninguém pediu ' + C.items[n].name.toLowerCase() + '! −2s';
      if (res === 'sale' && navigator.vibrate) navigator.vibrate(15);
      draw(); if (gm.over) finish();
    }
    body.querySelectorAll('[data-item]').forEach(function (b) { b.onclick = function () { sell(+b.getAttribute('data-item')); }; });
    function key(e) { var n = +e.key - 1; if (n >= 0 && n < C.items.length) sell(n); }
    document.addEventListener('keydown', key);
    timer = setInterval(function () {
      var now = Date.now(), dt = Math.min(500, now - last); last = now; // a hidden tab does not eat the clock
      L.camelStep(gm, dt); draw(); if (gm.over) finish();
    }, 100);
    stopFx = function () { done = true; clearInterval(timer); document.removeEventListener('keydown', key); };
    draw();
  }

  /* ---------- Preço de Gringo: Seu Tião sells to tourists (rules in logic.js) ---------- */
  function gringo() {
    var g = G(), L = g.L, C = L.GRINGO, body = overlay('📸 Preço de Gringo');
    var gm = L.gringoNew(Math.floor(Math.random() * 4294967295), L.gringoLevel(g.state())), last = Date.now(), timer = null, done = false;
    var dir = (window.ROLE_SITE && window.ROLE_SITE.artDir) || 'art/game/';
    body.innerHTML = '<div style="display:flex;justify-content:space-between;font:800 14px system-ui;margin-bottom:6px"><span data-time></span><span data-sales></span><span data-lives></span></div>' +
      '<div style="position:relative"><div style="border:2px solid #2C2C2A;border-radius:12px;background:#BFE3F5;padding:8px;text-align:center">' +
      '<div data-bubble style="background:#fff;color:#2C2C2A;border:2px solid #2C2C2A;border-radius:12px;padding:8px;font:800 16px/1.3 system-ui;min-height:62px;display:flex;align-items:center;justify-content:center"></div>' +
      '<div style="height:96px;margin-top:4px"><img data-face alt="" style="height:96px;max-width:100%;object-fit:contain;display:none;margin:0 auto"></div><small data-lang style="display:block;font-weight:800;color:#2C2C2A;height:16px"></small>' +
      '<div style="height:8px;border-radius:5px;background:#fff;overflow:hidden;border:1px solid #2C2C2A"><i data-bar style="display:block;height:100%;width:0"></i></div></div>' +
      '<div data-say style="text-align:center;font:800 13px system-ui;min-height:20px;margin:6px 0">Gringo na área! Preço 3x, Seu Tião!</div>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">' + C.dishes.map(function (d, n) { return '<button class="btn" type="button" data-dish="' + n + '" style="padding:6px 2px;min-height:80px"><img src="' + dir + 'kiosk-' + d.id + '.png" alt="" style="width:48px;height:48px;object-fit:contain;display:block;margin:0 auto"><small style="display:block;font-size:11px">' + d.name + '</small></button>'; }).join('') + '</div></div>' +
      '<p class="dm-help">Meta: ' + gm.goal + ' vendas. Entenda o pedido e entregue o prato certo. Na dúvida, espere um pouco: o prato certo pisca. Prato errado deixa o gringo impaciente; se ele for embora, você perde 1 coração (3 e acabou).</p>';
    var say = body.querySelector('[data-say]'), q = function (k) { return body.querySelector('[data-' + k + ']'); };
    function draw() {
      q('time').textContent = '🌅 ' + Math.ceil(gm.time / 1000) + 's';
      q('sales').textContent = 'Vendas ' + gm.sales + '/' + gm.goal;
      q('lives').textContent = '❤️'.repeat(Math.max(0, C.lives - gm.lost)) || '💔';
      var p = gm.who, txt = p ? '“' + p.say + '”' : '...';
      if (q('bubble').textContent !== txt) q('bubble').textContent = txt;
      var face = q('face'), src = p ? dir + 'gringo-' + (p.face + 1) + '.png' : '';
      face.style.display = p ? 'block' : 'none';
      if (p && face.getAttribute('src') !== src) face.setAttribute('src', src);
      // hint (owner 4 Dec: "facilitar o jogo dos gringos"): at 60% patience, after a wrong dish, or right away for a beginner's first tourist
      var hint = !!p && (p.hint || p.left / p.max <= C.hintAt || (gm.level === 0 && gm.sales === 0 && gm.lost === 0));
      q('lang').textContent = p ? 'falando ' + p.langName + (hint ? ' · quer: ' + p.wants.map(function (w) { return C.dishes[w].name; }).join(' + ') : '') : '';
      body.querySelectorAll('[data-dish]').forEach(function (b) { b.classList.toggle('gr-hint', hint && p.wants.indexOf(+b.getAttribute('data-dish')) >= 0); });
      var f = p ? Math.max(0, p.left / p.max) : 0;
      q('bar').style.width = (100 * f) + '%'; q('bar').style.background = f > 0.55 ? '#97C459' : f > 0.25 ? '#EF9F27' : '#E24B4A';
    }
    function finish() {
      if (done) return; done = true; clearInterval(timer);
      var r = L.gringoClaim(g.state(), g.today(), gm.sales), won = gm.won;
      g.hit(won ? 'gringo-win' : 'gringo-lose');
      draw();
      var end = document.createElement('div');
      end.className = 'dm-end';
      end.innerHTML = '<h4>' + (won ? '🤑 Faturou em dólar!' : 'A gringaiada foi embora') + '</h4><p>' + (won ? 'Meta batida: ' + gm.sales + ' vendas a preço de gringo.' : 'Você vendeu ' + gm.sales + ' de ' + gm.goal + '.') + '</p>' +
        (r.boost ? '<p><b>🔥 O quiosque rende 3x mais por 1 hora!</b></p>' : '') + (r.grana ? '<p>Gorjetas: <b>' + prizeTxt(r.grana) + '</b></p>' : '<p>' + (gm.sales ? 'Prêmios de hoje já saíram; essa foi pela honra.' : 'Venda pelo menos 1 para ganhar algo.') + '</p>') +
        (won ? '<p>Próximo navio: <b>' + L.gringoGoal(g.state()) + ' vendas</b>.</p>' : '') +
        '<div class="act-row"><button class="btn primary" type="button" data-new>' + (won ? 'Próximo navio' : 'De novo') + '</button><button class="btn" type="button" data-out>Sair</button></div>';
      say.parentNode.appendChild(end);
      end.querySelector('[data-new]').onclick = gringo;
      end.querySelector('[data-out]').onclick = close;
      g.done(r.boost ? 'QUIOSQUE 3x!' : r.grana ? '+' + g.fmt(r.grana) + ' GRANA!' : '');
    }
    function serve(n) {
      if (done) return;
      var res = L.gringoServe(gm, n);
      if (!res) return;
      say.textContent = res === 'sale' ? 'Thank you! Preço 3x no bolso 💵' : res === 'part' ? 'Falta mais um prato!' : (gm.who ? 'Não era ' + C.dishes[n].name.toLowerCase() + '! O gringo ficou impaciente: olha a dica.' : 'Não era ' + C.dishes[n].name.toLowerCase() + '... o gringo foi embora!');
      if (res === 'sale' && navigator.vibrate) navigator.vibrate(15);
      draw(); if (gm.over) finish();
    }
    body.querySelectorAll('[data-dish]').forEach(function (b) { b.onclick = function () { serve(+b.getAttribute('data-dish')); }; });
    function key(e) { var n = +e.key - 1; if (n >= 0 && n < C.dishes.length) serve(n); }
    document.addEventListener('keydown', key);
    timer = setInterval(function () {
      var now = Date.now(), dt = Math.min(500, now - last); last = now; // a hidden tab does not eat the clock
      L.gringoStep(gm, dt); draw(); if (gm.over) finish();
    }, 100);
    stopFx = function () { done = true; clearInterval(timer); document.removeEventListener('keydown', key); };
    draw();
  }

  /* ---------- card in the Rolê tab ---------- */
  var KINDS = [
    { k: 'quiz', t: '📰 Quiz da Fofoca', d: 'Complete as manchetes da Novela da Fofoca' },
    { k: 'areia', t: '🔍 Caça na areia', d: 'Campo minado na praia: limpe a areia sem pisar nos caranguejos' },
    { k: 'volei', t: '🏐 Futevôlei de toque', d: 'Toque na hora certa e não deixe a bola cair' },
    { k: 'domino', t: '🎲 Jogue dominó no almoço com a Cidinha', d: 'A rainha da mesa da praça (e o Tonny) te esperam · cada vitória sobe de nível' },
    { k: 'vagao', t: '🚃 Vagão Lotado', d: 'Encaixe a galera no trem antes das portas fecharem' },
    { k: 'camelo', t: '🛍️ Camelô do Vagão', d: 'Venda pra galera antes da próxima estação' },
    { k: 'gringo', t: '📸 Preço de Gringo', d: 'Venda pros turistas e o quiosque do Tião rende 3x por 1 hora' }];
  function card() {
    var g = G(); if (!g) return '';
    var S = g.state(), day = g.today(), h = '<div class="daily act-box"><div class="daily-top"><b>🏖️ Enquanto o herói se vira</b></div>';
    KINDS.forEach(function (o) {
      var left = g.L.actLeft(S, o.k, day), n = g.L.ACT[o.k].daily;
      h += '<div class="daily-row"><div><span><b>' + o.t + '</b></span><small>' + o.d + ' · ' + (left ? 'hoje: ' + left + ' de ' + n + ' com prêmio' : 'prêmios de hoje já saíram') + '</small></div>' +
        '<button class="btn' + (left ? ' on' : '') + '" data-act="act-' + o.k + '">' + (left ? 'Jogar' : 'Jogar de novo') + '</button></div>';
    });
    return h + '</div>';
  }
  var OPEN = { quiz: quiz, areia: areia, volei: volei, domino: domino, vagao: vagao, camelo: camelo, gringo: gringo };
  function open(k) { if (!G() || !OPEN[k]) return; G().hit('act-open-' + k); OPEN[k](); }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });

  window.RoleAct = { mnNew: mnNew, mnPlace: mnPlace, mnDig: mnDig, mnFlag: mnFlag, mnChord: mnChord, mnAround: mnAround, card: card, open: open, close: close, buildQuiz: buildQuiz, keyWord: keyWord, voleiHit: voleiHit, vbJudge: vbJudge, vbDefend: vbDefend, vbStep: vbStep, vbSim: vbSim, VB: VB, dmSim: dmSim, dmStart: dmStart, dmDeal: dmDeal, dmSides: dmSides, dmPlace: dmPlace };
})();
