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
  function dmAi(g, who) { // plays the heaviest tile that fits; buys while stuck; passes when the pile is empty
    var bought = 0;
    while (!dmCan(g, who) && g.pile.length) { g[who].push(g.pile.pop()); bought++; }
    if (!dmCan(g, who)) { dmPass(g); return { pass: true, bought: bought }; }
    var best = -1, bi = 0;
    g[who].forEach(function (t, i) { if (dmSides(g, t).length && t[0] + t[1] > best) { best = t[0] + t[1]; bi = i; } });
    var sides = dmSides(g, g[who][bi]), tile = g[who][bi];
    dmPlace(g, who, bi, sides[sides.length - 1]);
    return { tile: tile, bought: bought };
  }
  function dmSim(seed) { // both sides played by the bot: used by the self-test
    var g = dmDeal(rng(seed)), turn = 'me', n = 0;
    while (!g.over && n++ < 200) { dmAi(g, turn); turn = turn === 'me' ? 'ai' : 'me'; }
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
    '.act-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:5px;background:#E8C98A;padding:6px;border-radius:10px;border:2px solid var(--line,#141028)}' +
    '.act-grid button{aspect-ratio:1;border:2px solid #b8955a;border-radius:8px;background:#F3DDA8;font-size:20px;cursor:pointer;padding:0}' +
    '.act-grid button.dug{background:#d9bd85;cursor:default}.act-grid button:disabled{cursor:default;opacity:1;color:inherit}.act-grid button:disabled:not(.dug){background:#EAD3A0}' +
    '.vb-field{position:relative;height:120px;background:linear-gradient(#8fd3ff,#cfefff 60%,#F3DDA8 60%);border:2px solid var(--line,#141028);border-radius:10px;overflow:hidden}' +
    '.vb-ball{position:absolute;top:18px;font-size:30px;transition:left .25s}.vb-net{position:absolute;left:50%;top:40px;bottom:0;width:3px;background:#333}' +
    '.vb-bar{position:relative;height:26px;background:#eee;border:2px solid var(--line,#141028);border-radius:13px;overflow:hidden}' +
    '.vb-zone{position:absolute;top:0;bottom:0;background:#97C459}.vb-mark{position:absolute;top:-2px;bottom:-2px;width:6px;margin-left:-3px;background:#d8182a}' +
    '.vb-go{font:900 20px/1 "Arial Black",Impact,sans-serif;padding:14px;background:#d8182a;color:#ffe850;border:3px solid var(--line,#141028);border-radius:12px;cursor:pointer;touch-action:manipulation}' +
    '.dm-row{display:flex;gap:4px;overflow-x:auto;padding:6px;background:#2f7d4a;border-radius:10px;min-height:46px;align-items:center}' +
    '.dm-t{flex:none;display:inline-grid;grid-template-columns:1fr 1fr;width:44px;height:26px;background:#fff;border:2px solid #141028;border-radius:5px;font:800 13px/22px system-ui;text-align:center;padding:0;color:#141028}' +
    '.dm-t span+span{border-left:2px solid #141028}.dm-hand{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}' +
    '.dm-hand .dm-t{width:52px;height:32px;line-height:28px;font-size:15px;cursor:pointer}.dm-hand .dm-t.no{opacity:.4;cursor:default}' +
    '.dm-ai{font-size:12px;color:var(--muted,#666)}.dm-cid{display:flex;gap:8px;align-items:center}.dm-cid img{width:68px;height:auto;flex:none}.dm-cid>div{flex:1;min-width:0}' +
    '.dm-say{position:relative;margin:4px 0 0;background:#fff;border:2px solid var(--line,#141028);border-radius:12px;padding:7px 9px;font-weight:700;font-size:13px;line-height:1.3}.act-row{display:flex;gap:6px;justify-content:center;flex-wrap:wrap}';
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
        body.innerHTML = '<p class="act-msg">Você já respondeu as ' + qs.length + ' de hoje. Amanhã tem mais!</p><p>Enquanto isso, veja as fofocas no canal:</p><div class="act-row"><a class="btn" target="_blank" rel="noopener" href="https://www.youtube.com/@Novela.da.Fofoca">▶ Novela da Fofoca</a></div>';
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

  /* ---------- Caça na areia ---------- */
  function areia() {
    var body = overlay('🔍 Caça na areia');
    function draw(msg) {
      var g = G(), S = g.state(), day = g.today(), left = g.L.actLeft(S, 'areia', day);
      var dug = (S.act && S.act.day === day) ? S.act.dug : [], h = '<small>Passe o detector e cave. ' + (left ? 'Escavações hoje: ' + left + ' de ' + g.L.ACT.areia.daily : 'O detector descansa até amanhã.') + '</small><div class="act-grid">';
      for (var i = 0; i < g.L.ACT.areia.size; i++) {
        var was = dug.indexOf(i) >= 0;
        h += '<button type="button" data-i="' + i + '" class="' + (was ? 'dug' : '') + '"' + (was || !left ? ' disabled' : '') + ' aria-label="' + (was ? g.L.areiaCell(day, i).name : 'Cavar aqui') + '">' + (was ? g.L.areiaCell(day, i).e : '') + '</button>';
      }
      body.innerHTML = h + '</div><p class="act-msg">' + (msg || '') + '</p>';
      Array.prototype.forEach.call(body.querySelectorAll('[data-i]:not([disabled])'), function (b) {
        b.onclick = function () {
          var r = g.L.areiaDig(g.state(), g.today(), +b.getAttribute('data-i'));
          if (!r) return draw();
          g.hit('areia-' + r.find.id);
          var m = r.find.e + ' ' + r.find.name + (r.grana ? ' · ' + prizeTxt(r.grana) : r.mates ? ' · +1 Mate Tigrão' : ' · nada de valor, só a piada');
          g.done(r.grana ? '+' + g.fmt(r.grana) + ' GRANA!' : r.mates ? '+1 MATE!' : '');
          draw(esc(m));
        };
      });
    }
    draw();
  }

  /* ---------- Futevôlei de toque ---------- */
  function volei() {
    var body = overlay('🏐 Futevôlei de toque');
    var g = G(), left = g.L.actLeft(g.state(), 'volei', g.today());
    body.innerHTML = '<small>Toque quando o marcador vermelho passar no verde. Cada toque devolve a bola; errou, acabou. ' +
      (left ? '+' + g.fmt(g.L.voleiPer(g.state())) + ' grana por toque (até ' + g.L.ACT.volei.cap + ') · hoje: ' + left + ' de ' + g.L.ACT.volei.daily + ' com prêmio' : 'Prêmios de hoje já saíram; agora vale o recorde.') +
      (g.state().act && g.state().act.voleiBest ? ' · recorde: ' + g.state().act.voleiBest : '') + '</small>' +
      '<div class="vb-field"><div class="vb-net"></div><div class="vb-ball" style="left:20%">⚽</div></div>' +
      '<div class="vb-bar"><div class="vb-zone"></div><div class="vb-mark"></div></div>' +
      '<button class="vb-go" type="button">TOCA!</button><p class="act-msg">Toques: 0</p>';
    var zone = body.querySelector('.vb-zone'), mark = body.querySelector('.vb-mark'), ball = body.querySelector('.vb-ball'), go = body.querySelector('.vb-go'), msg = body.querySelector('.act-msg');
    var hits = 0, ph = 0, speed = 0.55, width = 0.3, center = 0.5, live = true, last = performance.now(), raf = 0;
    function place() { zone.style.left = (100 * (center - width / 2)) + '%'; zone.style.width = (100 * width) + '%'; }
    function now() { // marker position from real elapsed time (a slow phone drops frames, not fairness)
      var t = performance.now(); ph += speed * (t - last) / 1000; last = t;
      var m = ph % 2; return m <= 1 ? m : 2 - m;
    }
    function frame() {
      mark.style.left = (100 * now()) + '%';
      if (live) raf = requestAnimationFrame(frame);
    }
    place(); raf = requestAnimationFrame(frame);
    stopFx = function () { live = false; cancelAnimationFrame(raf); };
    function end() {
      live = false; cancelAnimationFrame(raf); go.disabled = true;
      var r = g.L.voleiClaim(g.state(), g.today(), hits); g.hit('volei-end');
      msg.innerHTML = 'A bola caiu! ' + hits + ' toque(s).' + (r.record && hits ? ' Recorde novo!' : '') + (r.grana ? ' ' + prizeTxt(r.grana) : '') + '<br><button class="btn primary" type="button" data-again>Jogar de novo</button>';
      body.querySelector('[data-again]').onclick = volei;
      g.done(r.grana ? '+' + g.fmt(r.grana) + ' GRANA!' : '');
    }
    go.onclick = function () {
      if (!live) return;
      var pos = now(); mark.style.left = (100 * pos) + '%';
      if (!voleiHit(pos, center, width)) return end();
      hits++; msg.textContent = 'Toques: ' + hits;
      ball.style.left = hits % 2 ? '70%' : '20%';
      speed = Math.min(1.6, speed + 0.06); width = Math.max(0.1, width - 0.012);
      center = 0.2 + Math.random() * 0.6; place();
    };
  }

  /* ---------- Dominó na praça ---------- */
  var CIDINHA = { play: ['Batida seca!', 'Toma essa, garoto!', 'Na mesa da praça quem manda sou eu.', 'Fecha essa ponta aí, ó.', 'Viu, Tonny? Assim que se joga.', 'O Tonny até latiu dessa!'],
    buy: ['Vai comprar, é? Hehe.', 'O monte é seu amigo hoje.', 'Até o Tonny sabia que você ia comprar.'], pass: ['Passo. Mas tô de olho.', 'Toca aí, toca.'],
    win: 'Cidinha: "Vai pra casa, garoto! Volta amanhã que eu deixo você jogar."', lose: 'Cidinha: "Sorte de principiante... amanhã eu quero revanche!"' };
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function domino() {
    var body = overlay('🎲 Jogue dominó no almoço com a Cidinha');
    var g = G(), gm = dmDeal(Math.random), sel = -1, say = 'Cidinha: "Senta aí. Você começa, que eu sou educada."';
    function tile(t, cls, attr) { return '<button type="button" class="dm-t ' + (cls || '') + '" ' + (attr || '') + '><span>' + t[0] + '</span><span>' + t[1] + '</span></button>'; }
    function finish() {
      var win = gm.over === 'me', r = g.L.dominoClaim(g.state(), g.today(), win);
      g.hit(win ? 'domino-win' : 'domino-lose');
      say = (win ? CIDINHA.lose : CIDINHA.win) + (r.grana ? ' · ' + prizeTxt(r.grana) : '');
      g.done(r.grana ? '+' + g.fmt(r.grana) + ' GRANA!' : '');
    }
    function aiTurn() {
      if (gm.over) return;
      var r = dmAi(gm, 'ai');
      say = 'Cidinha: "' + (r.pass ? pick(CIDINHA.pass) : (r.bought ? pick(CIDINHA.buy) + ' ' : '') + pick(CIDINHA.play)) + '"';
      if (gm.over) finish();
    }
    function draw() {
      var left = g.L.actLeft(g.state(), 'domino', g.today());
      var h = '<small>Encaixe uma pedra numa das pontas. Sem pedra que sirva, compre no monte. Quem bater primeiro ganha. ' +
        (left ? 'Partidas com prêmio hoje: ' + left + ' de ' + g.L.ACT.domino.daily : 'Prêmios de hoje já saíram; agora é pela honra.') + '</small>' +
        '<div class="dm-cid"><img src="art/game/cidinha.png" alt="Cidinha com o Tonny no colo"><div><div class="dm-ai">Cidinha e o Tonny · ' + gm.ai.length + ' pedra(s) · monte: ' + gm.pile.length + '</div>' +
        '<p class="dm-say">' + esc(say.replace(/^Cidinha: /, '')) + '</p></div></div>' +
        '<div class="dm-row">' + (gm.chain.length ? gm.chain.map(function (t) { return tile(t, '', 'disabled'); }).join('') : '<small style="color:#fff">Mesa vazia</small>') + '</div>';
      if (gm.over) {
        h += '<p class="act-msg">' + (gm.over === 'me' ? '🎉 Você bateu!' : 'Cidinha ganhou.') + '</p><div class="act-row"><button class="btn primary" type="button" data-new>Outra partida</button></div>';
      } else {
        h += '<div class="dm-hand">' + gm.me.map(function (t, i) { var ok = dmSides(gm, t).length > 0; return tile(t, (ok ? '' : 'no') + (i === sel ? ' sel' : ''), 'data-i="' + i + '"' + (ok ? '' : ' disabled')); }).join('') + '</div>';
        if (sel >= 0) h += '<div class="act-row"><button class="btn" type="button" data-s="L">◀ Na esquerda</button><button class="btn" type="button" data-s="R">Na direita ▶</button></div>';
        if (!dmCan(gm, 'me')) h += '<div class="act-row">' + (gm.pile.length ? '<button class="btn primary" type="button" data-buy>Comprar do monte</button>' : '<button class="btn primary" type="button" data-pass>Passar a vez</button>') + '</div>';
      }
      body.innerHTML = h;
      var row = body.querySelector('.dm-row'); row.scrollLeft = row.scrollWidth;
      Array.prototype.forEach.call(body.querySelectorAll('.dm-hand [data-i]:not([disabled])'), function (b) {
        b.onclick = function () {
          var i = +b.getAttribute('data-i'), sides = dmSides(gm, gm.me[i]), e = dmEnds(gm);
          if (sides.length === 2 && e && e[0] !== e[1]) { sel = i; return draw(); }
          dmPlace(gm, 'me', i, sides[0]); sel = -1; if (gm.over) finish(); else aiTurn(); draw();
        };
      });
      Array.prototype.forEach.call(body.querySelectorAll('[data-s]'), function (b) {
        b.onclick = function () { dmPlace(gm, 'me', sel, b.getAttribute('data-s')); sel = -1; if (gm.over) finish(); else aiTurn(); draw(); };
      });
      var buy = body.querySelector('[data-buy]'); if (buy) buy.onclick = function () { gm.me.push(gm.pile.pop()); say = 'Cidinha: "' + pick(CIDINHA.buy) + '"'; draw(); };
      var pass = body.querySelector('[data-pass]'); if (pass) pass.onclick = function () { dmPass(gm); if (gm.over) finish(); else aiTurn(); draw(); };
      var nw = body.querySelector('[data-new]'); if (nw) nw.onclick = domino;
    }
    draw();
  }

  /* ---------- card in the Rolê tab ---------- */
  var KINDS = [
    { k: 'quiz', t: '📰 Quiz da Fofoca', d: 'Complete as manchetes da Novela da Fofoca' },
    { k: 'areia', t: '🔍 Caça na areia', d: 'Detector de metal: o que tem enterrado hoje?' },
    { k: 'volei', t: '🏐 Futevôlei de toque', d: 'Toque na hora certa e não deixe a bola cair' },
    { k: 'domino', t: '🎲 Jogue dominó no almoço com a Cidinha', d: 'A rainha da mesa da praça (e o Tonny) te esperam' }];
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
  var OPEN = { quiz: quiz, areia: areia, volei: volei, domino: domino };
  function open(k) { if (!G() || !OPEN[k]) return; G().hit('act-open-' + k); OPEN[k](); }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });

  window.RoleAct = { card: card, open: open, close: close, buildQuiz: buildQuiz, keyWord: keyWord, voleiHit: voleiHit, dmSim: dmSim, dmDeal: dmDeal, dmSides: dmSides, dmPlace: dmPlace };
})();
