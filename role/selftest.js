/* Rolê: the self-test. Open the game with ?selftest.
   Only then game.js loads this file and runs it inside its own scope, so every check can use the game's internals
   (S, L, IMG, showModal...). Players never download it. New checks go at the end, before window.__roleSelftest. */
  function runSelftest() {
    var out = [], pass = true;
    function check(name, cond, info) { out.push((cond ? 'PASS ' : 'FAIL ') + name + (info ? ' · ' + info : '')); if (!cond) pass = false; }
    function strip(s) { var c = JSON.parse(JSON.stringify(s)); delete c.events; delete c.lastTick; delete c.lastHit; delete c.lastRun; return JSON.stringify(c); }
    var T0 = 1796000000000;

    // 1. Offline equals live: 3h in one jump vs. 3h in random small steps.
    var a = L.newState(T0, 42), b = L.newState(T0, 42), now = T0;
    L.catchUp(a, T0 + 3 * 3600 * 1000);
    var r = 7;
    while (now < T0 + 3 * 3600 * 1000) { r = (r * 48271) % 2147483647; now = Math.min(T0 + 3 * 3600 * 1000, now + 1000 * (1 + r % 400)); L.catchUp(b, now); }
    check('offline == live (3h)', strip(a) === strip(b), 'lvl ' + a.level + ' kills ' + a.kills);

    // Avisos para quem começa (15 Dec): return popup names the new phases, faint help, our tests stay out of the counter.
    (function () {
      var v = L.newState(T0, 91); L.catchUp(v, T0 + 2 * 3600 * 1000);
      var two = phaseNewsHtml(v, 1, 0), one = phaseNewsHtml(v, 2, 0), wait = phaseNewsHtml(v, 3, 0), been = phaseNewsHtml(v, 1, 2), start = phaseNewsHtml(L.newState(T0, 92), 1, 0);
      check('volta: o aviso diz as fases abertas e leva para a mais nova', /Fases 2 e 3 abertas!/.test(two) && /data-act="phase-2"/.test(two) && /Fase 3 aberta!/.test(one) && /ainda não foi lá/.test(wait), two);
      check('volta: sem aviso para quem já foi à fase mais nova ou só tem a fase 1', been === '' && start === '');
      L.setPhase(v, 1); v.mates = 0; v.grana = 5000; var rich = faintHelpHtml(v); v.grana = L.mateCost(v, 20); var mid = faintHelpHtml(v); v.grana = 0; var poor = faintHelpHtml(v);
      check('desmaio: oferece Mate só com grana, e sempre a volta à Fase 1', /help-mate-30/.test(rich) && /help-mate-20/.test(mid) && /phase-0/.test(rich) && !/help-mate/.test(poor) && /phase-0/.test(poor));
      var stuck = faintStuck(v, 3, 3), few = faintStuck(v, 2, 3); v.mates = 1; var hasMate = faintStuck(v, 9, 3); v.mates = 0; L.setPhase(v, 0); var f1 = faintStuck(v, 9, 3); L.setPhase(v, 2); var centro = faintStuck(v, 9, 3);
      check('desmaio: ajuda só sem Mate, na praia depois da fase 1, com desmaios bastantes', stuck && !few && !hasMate && !f1 && !centro);
      var box = {}, st = { getItem: function (k) { return box[k] || null; }, setItem: function (k, x) { box[k] = x; }, removeItem: function (k) { delete box[k]; } };
      var c = [testVisit('', st), testVisit('?amigo=ana', st), testVisit('?selftest&nointro', st), testVisit('?nointro&cb=1', st), testVisit('', st), testVisit('?semcontar', st), testVisit('', st), testVisit('?semcontar=0', st), testVisit('', st), testVisit('', st, 'role.localhost'), testVisit('', st, 'fofocadodia.com.br')].map(Number).join('');
      check('contador: links de teste e aparelho marcado não contam, jogador conta', c === '00110110010', c);
    })();

    (function () {
      var keepS = S, keepC = current, z = L.newState(T0, 93); z.level = 7; S = z; current = 'turma'; renderPanel();
      var el = $('panel').querySelector('[data-act="share-zap"]'), href = el ? el.getAttribute('href') : ''; S = keepS; current = keepC; renderHud(); renderPanel();
      var txt = decodeURIComponent(href.split('?text=')[1] || '');
      check('turma: o botão do WhatsApp leva o convite com o nível e o link do jogo', /^https:\/\/wa\.me\/\?text=/.test(href) && /nível 7 /.test(txt) && txt.slice(-shareLink().length - 7) === shareLink() + '?de=zap', txt);
    })();

    // 2. Pace: level 2 within 2 minutes, boss within 15 minutes.
    var p = L.newState(T0, 7), lvl2 = null, boss = null;
    for (var s = 1; s <= 3600; s++) { L.tick(p); if (!lvl2 && p.level >= 2) lvl2 = s; if (!boss && p.enemy && p.enemy.boss) boss = s; }
    check('level 2 in < 120 s', lvl2 && lvl2 < 120, lvl2 + ' s');
    check('first boss in < 30 min', boss && boss < 1800, boss + ' s');

    // 3. Cap and pique: 20h away counts 8h; pique empties then refills when resting.
    var c = L.newState(T0, 9), rc = L.catchUp(c, T0 + 20 * 3600 * 1000);
    check('offline cap 8h', rc.capped === L.TICK_CAP, rc.capped + ' ticks');
    check('pique: past the 8h he rests, and he is back out by himself', c.hunting === true && c.pique === 360, 'pique ' + c.pique);
    (function () { // 2nd review (24 Dec): the second day was dead
      function away(prep, h) { var x = L.newState(T0, 9); if (prep) prep(x); L.catchUp(x, T0 + h * 3600 * 1000); return x; }
      var d1 = away(null, 24), k1 = d1.kills; L.catchUp(d1, T0 + 48 * 3600 * 1000);
      check('pique: quem volta uma vez por dia joga também no segundo dia', d1.pique === L.PIQUE_MAX && d1.hunting && d1.kills - k1 > 1000, 'dia 2: ' + (d1.kills - k1));
      var short = away(function (x) { x.pique = 1; }, 1), paused = away(function (x) { L.setHunting(x, false); x.pique = 0; }, 24);
      check('pique: volta sozinho com o jogo aberto; pausa do jogador continua pausa', short.kills > 0 && short.tired + short.hunting === 1 && !paused.hunting && paused.pique === L.PIQUE_MAX && paused.kills === 0);
      function tiredOne() { var x = L.newState(T0, 9); x.pique = 0; L.tick(x); return x; }
      var ch = tiredOne(), was = ch.tired === 1 && !ch.hunting; ch.daily = { day: 'x', tasks: [{ id: 'kills', done: true }], chest: false }; L.claimChest(ch);
      var bi = tiredOne(); bi.grana = 1e6; L.buyBiscoito(bi); var wk = tiredOne(); wk.streak = { last: '2026-12-06', n: 6, best: 6 }; L.dailyStart(wk, '2026-12-07');
      var pz = tiredOne(); pz.tired = 0; pz.grana = 1e6; L.buyBiscoito(pz);
      check('pique: baú, prêmio de 7 dias e biscoito tiram ele do descanso, mas não da pausa', was && ch.hunting && bi.hunting && wk.hunting && !pz.hunting);
      var old = L.newState(T0, 9); delete old.tired; old.hunting = false; old.pique = 200; L.migrate(old); L.tick(old); for (var i = 0; i < 300; i++) L.tick(old);
      check('pique: save antigo parado volta ao rolê', old.hunting === true);
    })();
    check('fases: o número do texto da meta é o da regra', L.PHASES.every(function (p) { var m = p.goalTxt.replace(/18h/, '').match(/\d[\d.]*/); return !m || +m[0].replace(/\./g, '') === p.need; }));
    check('anúncio: o quadro nunca recebe allow-same-origin', !/allow-same-origin/.test(setupAd.toString().replace(/\/\/.*/g, '')));
    check('state valid after 20h', L.valid(c) === null, L.valid(c));
    // Biscoito Bobo: shop gives +60 min pique (capped), the pombo drops one sometimes.
    var bz = L.newState(0, 7); bz.grana = 1000; bz.pique = 100;
    var bought = L.buyBiscoito(bz);
    check('biscoito +1h pique', bought && bz.pique === 160 && bz.grana === 1000 - L.BISCOITO.cost, 'pique ' + bz.pique);
    bz.pique = L.PIQUE_MAX; check('biscoito refused at full pique', !L.buyBiscoito(bz));
    var spz = L.newState(0, 9); spz.grana = 1000000; spz.pique = 100; spz.sp = { city: 'sp' }; var rioM = L.mateCost(L.newState(0, 9), 5), spM = L.mateCost(spz, 5);
    var spBought = L.buyMates(spz, 5) && L.buyBiscoito(spz) && spz.grana === 1000000 - spM - L.biscoitoCost(spz);
    (function () { // Camelô upgrades (dono, 11 dez)
      var rio = L.newState(0, 9); rio.grana = 1e10; var noRio = !L.buyCamelo(rio, 'capinha');
      var c = L.newState(0, 9); c.sp = { city: 'sp' }; c.grana = L.CAMELO_UP[0].cost; var spdBefore = L.runSpeed(c);
      var b1 = L.buyCamelo(c, 'capinha'), twice = !L.buyCamelo(c, 'capinha'), poor = !L.buyCamelo(c, 'bone'), g1 = L.cameloFx(c, 'grana');
      c.grana = 1e10; L.CAMELO_UP.forEach(function (x) { L.buyCamelo(c, x.id); });
      var all = L.CAMELO_UP.every(function (x) { return L.hasCamelo(c, x.id); }), gAll = L.cameloFx(c, 'grana'), sAll = L.cameloFx(c, 'spd'), faster = L.runSpeed(c) > spdBefore;
      c.sp.city = 'rio'; var off = L.cameloFx(c, 'grana') === 0;
      var ladder = L.CAMELO_UP.length === 20 && L.CAMELO_UP.every(function (x, i, a) { return i === 0 || x.cost > a[i - 1].cost; }) && L.CAMELO_UP.every(function (x) { return x.ic && x.name && x.txt; });
      check('SP: 20 Camelô upgrades, bought once, only in SP, they add up and stop counting back in Rio (dono, 11 dez)', noRio && b1 && twice && poor && Math.abs(g1 - 0.05) < 1e-9 && all && gAll > 0.38 && gAll < 0.4 && sAll > 0.059 && sAll < 0.061 && faster && off && ladder && L.valid(c) === null, [g1, gAll.toFixed(2), sAll.toFixed(3)].join(' '));
    })();
    check('SP: Camelô do Terminal sells mate and biscoito at ' + L.SP_SNACK + 'x the Rio price (dono, 9 dez)', rioM === L.MATE_COST * 5 && spM === rioM * L.SP_SNACK && L.biscoitoCost(spz) === L.BISCOITO.cost * L.SP_SNACK && spBought, fmt(spM) + ' / ' + fmt(L.biscoitoCost(spz)));
    var bd = L.newState(0, 99); for (var j = 0; j < 4 * 3600; j++) L.tick(bd);
    check('pombo dropped biscoitos', (bd.biscoitos || 0) > 0 && L.valid(bd) === null, (bd.biscoitos || 0) + ' in 4h');

    // 5. Phase 2: Rua do Ouvidor escape mode.
    var lk = L.newState(T0, 3); check('centro locked before first boss', !L.setArea(lk, 1) && lk.area === 0);
    var oa = L.newState(T0, 21), ob = L.newState(T0, 21); oa.bossWins = ob.bossWins = 1; L.setArea(oa, 1); L.setArea(ob, 1); now = T0; r = 5;
    L.catchUp(oa, T0 + 3 * 3600 * 1000);
    while (now < T0 + 3 * 3600 * 1000) { r = (r * 48271) % 2147483647; now = Math.min(T0 + 3 * 3600 * 1000, now + 1000 * (1 + r % 400)); L.catchUp(ob, now); }
    check('offline == live in the Centro (3h)', strip(oa) === strip(ob), 'run lvl ' + oa.run.level + ' escapes ' + oa.run.escapes + ' caught ' + oa.run.caught);
    check('centro valid after 3h', L.valid(oa) === null, L.valid(oa));
    function attempts(seed, level, shoes, boss, n) {
      var w = 0, tries = 0, st = L.newState(0, seed); st.bossWins = 1; L.setArea(st, 1); st.pique = 1e9;
      while (tries < n) {
        var rr = st.run; rr.level = level; rr.xp = 0; rr.shoes = shoes; rr.stun = 0; rr.meter = boss ? L.RUN.bossEvery : 0;
        if (boss) { rr.meter = L.RUN.bossEvery; } L.setArea(st, 0); L.setArea(st, 1);
        var e0 = rr.escapes, c0 = rr.caught;
        while (rr.escapes === e0 && rr.caught === c0) L.tick(st);
        tries++; if (rr.escapes > e0) w++;
        st.events = [];
      }
      return w / n;
    }
    var w1 = attempts(31, 1, 0, false, 400);
    check('level 1 win rate 55-85%', w1 >= 0.55 && w1 <= 0.85, Math.round(100 * w1) + '%');
    var wb1 = attempts(32, 1, 0, true, 200), wbG = attempts(33, 15, 3, true, 200);
    check('boss hard at level 1, beatable with gear', wb1 < 0.5 && wbG >= 0.6, 'lvl1 ' + Math.round(100 * wb1) + '% · lvl15+Tênis de Corrida ' + Math.round(100 * wbG) + '%');
    // December pack.
    var dz = L.newState(0, 8); dz.grana = 10000; dz.pique = 100;
    check('panetone locked before the Centro', !L.buyPanetone(dz));
    dz.bossWins = 1;
    check('panetone +2h pique', L.buyPanetone(dz) && dz.pique === 220, 'pique ' + dz.pique);
    dz.pique = L.PIQUE_MAX; check('panetone refused at full pique', !L.buyPanetone(dz));
    L.setArea(dz, 1); var d0 = L.dodgeChance(dz);
    check('protetor +10% dodge', L.buyProtetor(dz) && Math.abs(L.dodgeChance(dz) - d0 - 0.1) < 1e-9 && !L.buyProtetor(dz), Math.round(100 * d0) + '% -> ' + Math.round(100 * L.dodgeChance(dz)) + '%');
    for (var q = 0; q < 3600; q++) L.tick(dz);
    var noSun = Math.min(0.92, 0.6 + (dz.run.level - 1) * 0.01 + L.SHOES[dz.run.shoes].dodge);
    check('protetor ends after 1h of running', dz.sun === 0 && Math.abs(L.dodgeChance(dz) - noSun) < 1e-9, 'run lvl ' + dz.run.level);
    var fz = L.newState(0, 8); fz.bossWins = 1; fz.grana = 5000; L.setArea(fz, 1);
    check('ventilador bought once', L.buyLeque(fz) && !L.buyLeque(fz) && fz.grana === 2000);
    fz.run.gap = L.RUN.loseGap - 0.01; fz.run.dist = 0; var gotStun = null;
    for (var q2 = 0; q2 < 200 && gotStun === null; q2++) { L.tick(fz); if (fz.run.stun > 0) gotStun = fz.run.stun; }
    check('ventilador: recovery 4 s', gotStun === L.DEZ.leque.stunSec, 'stun ' + gotStun);
    check('december state valid', L.valid(dz) === null && L.valid(fz) === null, L.valid(dz) || L.valid(fz));

    // The true story, step by step: alert, crowd fork, grab, doormen, police.
    var st = L.newState(0, 17); st.bossWins = 1; L.setArea(st, 1); st.pique = 1e9;
    var seen = {}, order = [], forks = { right: 0, left: 0 };
    for (var k = 0; k < 3 * 3600; k++) {
      L.tick(st);
      st.events.forEach(function (e) { if (!seen[e.kind]) { seen[e.kind] = 1; order.push(e.kind); } if (e.kind === 'fork') forks[e.extra] += 1; });
      st.events = [];
    }
    check('story events happen (alert, fork, grab, police)', seen.alert && seen.fork && seen.grab && seen.escape, order.join(' > '));
    check('crowd fork: right more often than left', forks.right > forks.left, 'right ' + forks.right + ' · left ' + forks.left);
    var rt = L.newState(0, 18); rt.bossWins = 1; L.setArea(rt, 1); rt.run.gap = 0.01; rt.run.dist = 200; rt.run.fork = 1; rt.run.forkN = 1;
    var ticks = 0, e0 = rt.run.escapes;
    while (rt.run.phase === 'chase' && ticks < 50) { L.tick(rt); ticks++; }
    var back = 0; while (rt.run.escapes === e0 && back < 50) { L.tick(rt); back++; }
    check('grab -> doormen -> police in ' + L.RUN.returnSec + ' s', back === L.RUN.returnSec && rt.run.escapes === e0 + 1 && rt.run.phase === 'chase', 'return took ' + back + ' s');

    // Centro items: the medalha makes the right side more likely; the spray recovers more bags.
    function chase(seed, medal, spray) {
      var c = L.newState(0, seed); c.bossWins = 1; L.setArea(c, 1); c.pique = 1e9; c.run.medal = medal; c.run.spray = spray;
      var fr = 0, fl = 0, sp = 0;
      for (var k2 = 0; k2 < 3 * 3600; k2++) { L.tick(c); c.events.forEach(function (e) { if (e.kind === 'fork') { if (e.extra === 'left') fl++; else fr++; } if (e.kind === 'spray') sp++; }); c.events = []; }
      c.pique = L.PIQUE_MAX; return { right: fr / Math.max(1, fr + fl), rate: c.run.escapes / Math.max(1, c.run.escapes + c.run.caught), spray: sp, ok: L.valid(c) };
    }
    var c0 = chase(31, 0, 0), cm = chase(31, 1, 0), cs = chase(31, 0, 1);
    out.push('INFO Centro items (3h): right side ' + Math.round(100 * c0.right) + '% -> medalha ' + Math.round(100 * cm.right) + '%; bags recovered ' + Math.round(100 * c0.rate) + '% -> spray ' + Math.round(100 * cs.rate) + '% (' + cs.spray + ' sprays)');
    check('medalha: picks the right side more often', cm.right > c0.right + 0.1, Math.round(100 * c0.right) + '% -> ' + Math.round(100 * cm.right) + '%');
    check('spray: used and recovers more bags', cs.spray > 0 && cs.rate > c0.rate, Math.round(100 * c0.rate) + '% -> ' + Math.round(100 * cs.rate) + '%');
    var bm = L.newState(0, 32); bm.bossWins = 1; bm.grana = 1e6;
    check('medalha and spray bought once each', L.buyMedalha(bm) && !L.buyMedalha(bm) && L.buySpray(bm) && !L.buySpray(bm) && L.valid(bm) === null && cm.ok === null && cs.ok === null);

    // Ouvidor stages (owner, 2 Dec): unlock in order, playable with gear, harder stage = more grana, own twists.
    // The Rolê path (owner, 2 Dec: "precisamos criar uma ordem mais clara"): 8 phases in order, one goal each.
    var pp = L.newState(0, 60), steps = [L.openPhases(pp)];
    var bs = function (k, v) { pp.run.byStage[k] = v; };
    [function () { pp.level = 4; }, function () { pp.bossWins = 2; }, function () { pp.run.level = 5; }, function () { pp.level = 9; }, function () { bs(7, 40); }, function () { bs(13, 40); }, function () { pp.run.level = 12; },
      function () { bs(12, 175); }, function () { pp.level = 13; }, function () { pp.run.onTime = 300; }, function () { bs(14, 270); }, function () { pp.run.level = 40; }, function () { bs(16, 300); }, function () { bs(17, 1100); }, function () { bs(20, 450); }, function () { bs(10, 440); },
      function () { pp.run.bossWins = 100; }, function () { pp.level = 21; }, function () { bs(18, 1500); }, function () { bs(11, 1700); }, function () { bs(21, 1200); }, function () { bs(15, 620); }, function () { bs(22, 1500); }, function () { pp.run.level = 80; }, function () { bs(23, 1400); }, function () { pp.level = 29; },
      function () { bs(19, 2600); }, function () { pp.run.level = 95; }, function () { pp.level = 34; }, function () { pp.run.level = 115; }].forEach(function (f) { f(); steps.push(L.openPhases(pp)); });
    check('Rolê path: each goal opens exactly the next phase (1 to 31)', steps.join(',') === '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31', steps.join(','));
    var po2 = L.newState(0, 63); po2.bossWins = 2; po2.level = 99; po2.run.level = 99; po2.run.bossWins = 9;
    check('Rolê path: everything after the Lapa stays shut until its goal (order enforced)', L.openPhases(po2) === 5 && !L.setPhase(po2, 5) && !L.setDiff(po2, 4) && !L.setStage(po2, 4) && !L.setStage(po2, 1), 'open ' + L.openPhases(po2));
    var pn = L.newState(0, 64); pn.bossWins = 2; pn.level = 60; pn.run.level = 100; pn.run.bossWins = 100; pn.run.byStage = { 7: 100, 10: 600, 11: 2000, 12: 300, 13: 200, 14: 500, 15: 1500, 16: 400, 17: 5000, 18: 5000, 19: 5000, 20: 5000, 21: 5000, 22: 5000, 23: 5000 }; pn.run.onTime = 500;
    var pnOk = true; [[15, 1, 10], [17, 0, 4], [19, 1, 11], [23, 1, 4], [25, 0, 5], [27, 1, 5], [4, 1, 7], [9, 1, 8], [28, 0, 6], [29, 1, 6], [7, 1, 12], [8, 0, 3], [5, 1, 13], [10, 1, 14], [21, 1, 15], [12, 1, 16], [13, 1, 17], [14, 1, 20]].forEach(function (x) {
      if (!L.setPhase(pn, x[0]) || pn.area !== x[1] || (x[1] === 0 ? pn.diff : pn.run.stage) !== x[2] || L.currentPhase(pn) !== x[0] || L.valid(pn) !== null) pnOk = false;
    });
    check('Rolê path: phases 9 to 14 are reachable and set the right area and difficulty or stage', pnOk);
    check('Rolê path: the Dia da Greve goal is bancária level 115 and opens the Estúdio', !L.goalMet(pn, 29) && L.openPhases(pn) === 30 && (pn.run.level = 115, L.goalMet(pn, 29)));
    var po = L.newState(0, 61); po.bossWins = 2; po.run.level = 40;
    check('Rolê path: phases open in order (bancária 40 alone stops at phase 4)', L.openPhases(po) === 4 && !L.setPhase(po, 4) && !L.setStage(po, 1));
    var pg = L.newState(0, 62); pg.level = 40; pg.bossWins = 2; pg.run.level = 40;
    pg.run.byStage = { 7: 100, 10: 600, 11: 2000, 12: 300, 13: 200, 14: 500, 15: 1500, 16: 400, 17: 5000, 18: 5000, 19: 5000, 20: 5000 }; pg.run.onTime = 500;
    var pgOk = L.setPhase(pg, 11) && pg.area === 1 && pg.run.stage === 2 && L.currentPhase(pg) === 11;
    pgOk = pgOk && L.setPhase(pg, 8) && pg.area === 0 && pg.diff === 3 && L.currentPhase(pg) === 8;
    pgOk = pgOk && L.setPhase(pg, 0) && pg.diff === 0 && L.valid(pg) === null;
    check('Rolê path: going to a phase sets the area and difficulty or stage; old phases can be replayed', pgOk);
    check('Rolê path: last goal is the Rei do Ouvidor', !L.goalMet(pg, 16) && (pg.run.bossWins = 100, L.goalMet(pg, 16)));
    // São Paulo stages only open after the choice: make it for the test state.
    var ateSite = L.MUNDO.ate; L.MUNDO.ate = L.PHASES.length; // the pay ladder checks every stage, also the ones the site does not show yet
    function toSP(c, id) { if (!L.STAGES[id].sp) return; if (L.STAGES[id].mundo) c.mundo = { onde: 1, quem: 1, onde2: 1, quem2: 1, onde3: 1, quem3: 1, onde4: 1, quem4: 1, onde5: 1, quem5: 1, erros: 0 }; for (var q = 28; q < L.STAGES.length; q++) c.run.byStage[q] = Math.max(c.run.byStage[q] || 0, 5000); var on = L.SP.on; L.SP.on = true; L.spChoose(c, 'venda'); L.setPhase(c, L.phaseOf(1, id) ); L.SP.on = on; }
    function stageRun(id, lvl) {
      var c = L.newState(0, 61 + id); c.feitas = 35; c.bossWins = 2; c.level = 60; c.run.bossWins = 10; c.run.level = lvl; c.run.shoes = 4; c.run.byStage = { 7: 100, 10: 600, 11: 2000, 12: 300, 13: 200, 14: 500, 15: 1500, 16: 400, 17: 5000, 18: 5000, 19: 5000, 20: 5000 }; c.run.onTime = 25; L.setArea(c, 1); L.setStage(c, id); c.pique = 1e9; if (L.STAGES[id].sp) { c.run.byStage[28] = 5000; toSP(c, id); }
      var g0 = c.grana, ev = { slip: 0, fork: 0, alert: 0 }, mx = 0;
      for (var k = 0; k < 3 * 3600; k++) { L.tick(c); mx = Math.max(mx, c.run.forkN); c.events.forEach(function (e) { if (ev[e.kind] != null) ev[e.kind]++; }); c.events = []; }
      c.pique = L.PIQUE_MAX;
      return { maxFork: mx, rate: c.run.escapes / Math.max(1, c.run.escapes + c.run.caught), gph: (c.grana - g0) / 3, ev: ev, ok: L.valid(c) };
    }
    var sr = L.STAGES.map(function (g) { return stageRun(g.id, g.unlock + 10); });
    out.push('INFO Vagão prize vs hunt gph (level 1 / level 9): ' + L.STAGES.filter(function (g, i) { return i % 8 === 0 || i === L.STAGES.length - 1; }).map(function (g) { var c = L.newState(0, 900 + g.id); c.run.stage = g.id; c.run.level = g.unlock + 10; c.level = g.unlock + 10; var p1 = L.vagaoPrize(c); c.act = c.act || {}; c.act.vgBy = {}; c.act.vgBy[g.id] = 99; var p9 = L.vagaoPrize(c); return g.id + ': ' + p1 + ' / ' + p9 + ' = ' + Math.round(100 * p1 / Math.max(1, sr[g.id].gph)) + '% / ' + Math.round(100 * p9 / Math.max(1, sr[g.id].gph)) + '% of an hour'; }).join(' · '));
    out.push('INFO Ouvidor stages (Tênis Foguete, unlock+10, 3h): ' + sr.map(function (x, i) { return L.STAGES[i].name + ' ' + Math.round(100 * x.rate) + '% ' + Math.round(x.gph) + '/h'; }).join(' · '));
    check('every Ouvidor stage playable with gear (>= 45% bags)', sr.every(function (x) { return x.rate >= 0.45 && x.ok === null; }), sr.map(function (x) { return Math.round(100 * x.rate) + '%'; }).join('/'));
    var pathOrder = L.PHASES.filter(function (p) { return p.area === 1; }).map(function (p) { return p.sub; });
    check('harder Ouvidor stage pays more per hour (in the order of the path)', pathOrder.every(function (id, i) { return i === 0 || sr[id].gph > sr[pathOrder[i - 1]].gph; }), pathOrder.map(function (id) { return Math.round(sr[id].gph); }).join(' < '));
    check('each stage has its own number of crowd forks', sr.every(function (x, i) { return x.maxFork === L.STAGES[i].forks.length; }), sr.map(function (x) { return x.maxFork; }).join('/'));
    L.MUNDO.ate = ateSite;
    check('the thief slips only in the Toró', sr[2].ev.slip > 0 && sr[0].ev.slip + sr[1].ev.slip + sr[3].ev.slip === 0, 'slips ' + sr.map(function (x) { return x.ev.slip; }).join('/'));
    var os = L.newState(0, 66); delete os.run.stage; delete os.run.forkN; os.run.fork = 1; L.migrate(os);
    check('old save gets the Ouvidor stage', os.run.stage === 0 && os.run.forkN === 1 && L.valid(os) === null);

    // Phases 9 to 14 (owner, 2 Dec: "crie o maximo possivel"): each new twist does what it says.
    function allPhases(seed) { var c = L.newState(0, seed); c.feitas = 35; c.bossWins = 2; c.level = 60; c.run.level = 60; c.run.bossWins = 10; c.run.byStage = { 7: 100, 10: 600, 11: 2000, 12: 300, 13: 200, 14: 500, 15: 1500, 16: 400, 17: 5000, 18: 5000, 19: 5000, 20: 5000 }; c.run.onTime = 25; c.pique = 1e9; c.cord = 5; c.abada = 4; return c; }
    function spawnAt(diff, showT) { var c = allPhases(80); L.setPhase(c, L.PHASES.findIndex(function (p) { return p.area === 0 && p.sub === diff; })); c.showT = showT; c.enemy = null; c.rng = 12345; L.tick(c); return c.enemy; }
    var e0t = spawnAt(4, 0), e7t = spawnAt(4, 7 * L.TELAO.goalEvery - 1);
    check('Telão: after 7 goals the enemies are 42% stronger', e0t.id === e7t.id && Math.abs(e7t.maxHp / e0t.maxHp - 1.42) < 0.02, e0t.maxHp + ' -> ' + e7t.maxHp);
    function killGrana(diff, showT) { var c = allPhases(81); L.setPhase(c, L.PHASES.findIndex(function (p) { return p.area === 0 && p.sub === diff; })); c.showT = showT; c.rng = 999; c.enemy = { id: 'assaltante', hp: 0.001, maxHp: 1, atk: 1, viral: false, boss: false }; var g = c.grana; L.tick(c); return c.grana - g; }
    var gN = killGrana(4, 100), gH = killGrana(4, 7 * L.TELAO.goalEvery + 5);
    check('Telão: the gol de honra pays double grana', gN > 0 && Math.abs(gH / gN - 2) < 0.05, gN + ' -> ' + gH);
    var fN = killGrana(5, 10), fF = killGrana(5, L.FOGOS.every - L.FOGOS.secs + 2);
    check('Réveillon: the fireworks pay double grana', fN > 0 && Math.abs(fF / fN - 2) < 0.05, fN + ' -> ' + fF);
    function copaRun(diff, oculos, secs) {
      var c = allPhases(82); L.setPhase(c, L.PHASES.findIndex(function (p) { return p.area === 0 && p.sub === diff; })); c.oculos = oculos;
      var ev = {}, hitF = 0, nF = 0, hitN = 0, nN = 0;
      for (var k = 0; k < secs; k++) {
        var hp0 = c.hp, had = c.enemy && !c.enemy.boss && c.enemy.id === 'assaltante', fog = L.copaShow(c).fogos;
        L.tick(c);
        if (had && c.enemy && c.hp < hp0 && !c.events.some(function (e) { return e.kind === 'bola'; })) { if (L.copaShow(c).fogos && fog) { hitF += hp0 - c.hp; nF++; } else if (!L.copaShow(c).fogos && !fog) { hitN += hp0 - c.hp; nN++; } }
        c.events.forEach(function (e) { ev[e.kind] = (ev[e.kind] || 0) + 1; }); c.events = []; c.hp = 1e9;
      }
      c.hp = L.maxHp(c); c.pique = L.PIQUE_MAX;
      return { ev: ev, half: nF && nN ? (hitF / nF) / (hitN / nN) : 0, ok: L.valid(c) };
    }
    var rv = copaRun(5, 0, 6 * 3600);
    check('Réveillon: fireworks every 2 min, enemies hit for about half', (rv.ev.fogos || 0) >= 170 && rv.half > 0.35 && rv.half < 0.65 && rv.ok === null, (rv.ev.fogos || 0) + ' bursts, hit ×' + rv.half.toFixed(2));
    var tl = copaRun(4, 0, 2 * 3600);
    check('Telão: goals and gol de honra happen on the clock', (tl.ev.gol || 0) === 60 && (tl.ev.honra || 0) === 10 && tl.ok === null, 'gols ' + tl.ev.gol + ', honra ' + tl.ev.honra);
    var pz0 = copaRun(6, 0, 4 * 3600), pz3 = copaRun(6, 3, 4 * 3600), pz1 = copaRun(6, 1, 4 * 3600);
    out.push('INFO Paparazzi (4h): flashes ' + (pz0.ev.flash || 0) + ' (no óculos) / ' + (pz1.ev.flash || 0) + ' (Camelô) / ' + (pz3.ev.flash || 0) + ' (Polarizado); furos ' + (pz0.ev.furo || 0));
    check('Paparazzi: the flash dazes, óculos block it (Polarizado always)', (pz0.ev.flash || 0) > 0 && !pz0.ev.flashBlock && (pz3.ev.flash || 0) === 0 && (pz3.ev.flashBlock || 0) > 0 && (pz1.ev.flash || 0) < pz0.ev.flash && (pz0.ev.furo || 0) > 0);
    function chaseRun(stageId, secs) {
      var c = allPhases(83 + stageId); c.run.level = 55; c.run.shoes = 4; L.setPhase(c, L.PHASES.findIndex(function (p) { return p.area === 1 && p.sub === stageId; }));
      var ev = {}, obOn = 0, tOn = 0, obOff = 0, tOff = 0, sides = {};
      for (var k = 0; k < secs; k++) {
        var chasing = c.run.phase === 'chase' && !c.run.stun; c.lastRun = null; L.tick(c);
        if (chasing && c.run.clock != null) { var on = L.novelaOn(c); if (on) { tOn++; if (c.lastRun) obOn++; } else { tOff++; if (c.lastRun) obOff++; } }
        c.events.forEach(function (e) { ev[e.kind] = (ev[e.kind] || 0) + 1; if (e.kind === 'fork3') sides[e.extra.side] = 1; }); c.events = [];
      }
      c.pique = L.PIQUE_MAX;
      return { ev: ev, on: obOn / Math.max(1, tOn), off: obOff / Math.max(1, tOff), sides: Object.keys(sides).length, ok: L.valid(c) };
    }
    // Chuva de granizo (owner, 3 Dec): phase 7, stones for both, the umbrella shields her, old saves keep what they had
    var hz1 = chaseRun(12, 3 * 3600);
    function stones(guarda) { var c = allPhases(95); c.run.level = 55; c.run.shoes = 4; if (guarda) c.gear.guarda = 1; L.setPhase(c, 7); var n = { her: 0, him: 0 }; for (var k = 0; k < 3 * 3600; k++) { L.tick(c); c.events.forEach(function (e) { if (e.kind === 'pedrada') n[e.extra]++; }); c.events = []; } return n; }
    var s0 = stones(false), s1 = stones(true);
    check('Granizo: phase 8, the downpour hits both and the Guarda-chuva shields her', L.phaseName(7) === 'Cinelândia · Chuva de Granizo' && (hz1.ev.granizo || 0) > 100 && s0.her > 50 && s0.him > 50 && s1.her / (s1.her + s1.him) < 0.35 && hz1.ok === null, 'sem guarda ' + s0.her + '/' + s0.him + ', com ' + s1.her + '/' + s1.him);
    var oldFar = L.newState(0, 96); oldFar.bossWins = 1; oldFar.level = 22; oldFar.run.level = 20; oldFar.run.byStage = { 7: 30 }; delete oldFar.run.pg; delete oldFar.run.sa1; delete oldFar.run.sa2; delete oldFar.run.sa3; delete oldFar.run.sa4; delete oldFar.run.mk1; delete oldFar.run.mk2; delete oldFar.run.mk3; delete oldFar.run.ma1; delete oldFar.ritmo; delete oldFar.feitas; L.migrate(oldFar);
    var oldNew = L.newState(0, 97); delete oldNew.run.pg; delete oldNew.run.mk1; delete oldNew.run.mk2; delete oldNew.run.mk3; L.migrate(oldNew); oldNew.bossWins = 2; oldNew.level = 22; oldNew.run.level = 20; oldNew.run.byStage = { 7: 40, 13: 40 }; L.migrate(oldNew);
    check('Granizo: an old save past that spot keeps its phases; everyone else must earn the 175 bags', oldFar.run.pg === 1 && L.openPhases(oldFar) === 10 && oldNew.run.pg === 0 && L.openPhases(oldNew) === 8 && L.valid(oldFar) === null);
    // Kiosk manager (owner, 3 Dec)
    var km = L.newState(0, 120); km.kioskLevel = 4; km.grana = 1e6; km.kioskStock = 500; var kmNo = L.hireKioskMgr(km); km.kioskLevel = 5; var kmG = km.grana, kmYes = L.hireKioskMgr(km), kmTwice = L.hireKioskMgr(km);
    var kmAfter = km.grana; for (var kk = 0; kk < 10 * 3600; kk++) L.tick(km); var kmNet = L.kioskRate(km) * 0.9 * 10;
    check('kiosk manager: from level 5, takes the till, pays 90% of the sales with no 8h limit', !kmNo && kmYes && !kmTwice && kmAfter === kmG - L.KIOSK_MGR.cost + 500 && km.kioskStock === 0 && Math.abs(km.kioskPaid - kmNet) <= 2 && L.valid(km) === null, 'paid ' + km.kioskPaid + ' of ' + Math.round(kmNet));
    var kmD = L.newState(0, 121); kmD.kioskMgr = 1; kmD.level = 10; var kmDays = []; for (var kd = 1; kd <= 28; kd++) { L.dailyStart(kmD, '2026-12-' + (kd < 10 ? '0' : '') + kd); kmD.daily.tasks.forEach(function (t) { kmDays.push(t.id); }); }
    var kmOld = L.newState(0, 122); delete kmOld.kioskMgr; delete kmOld.kioskPaid; L.migrate(kmOld);
    check('kiosk manager: no "collect the till" mission with her; old saves start without one', kmDays.length === 84 && kmDays.indexOf('collect') < 0 && kmOld.kioskMgr === 0 && kmOld.kioskPaid === 0);
    var nv = chaseRun(4, 3 * 3600);
    check('Último Capítulo: the commercial break brings far more obstacles than the novela', nv.off > nv.on * 5 && (nv.ev.intervalo || 0) > 100 && nv.ok === null, Math.round(100 * nv.on) + '% -> ' + Math.round(100 * nv.off) + '% per second');
    var bl = chaseRun(5, 3 * 3600);
    check('Bloco: 3-sided forks, confetti and the whistle', (bl.ev.fork3 || 0) > 0 && !bl.ev.fork && bl.sides === 3 && (bl.ev.confete || 0) > 0 && (bl.ev.apito || 0) > 0 && bl.ok === null, 'forks ' + bl.ev.fork3 + ', confete ' + bl.ev.confete + ', apito ' + bl.ev.apito);
    var gv = chaseRun(6, 3 * 3600), bikeHer = 0;
    var gb = allPhases(90); L.setPhase(gb, L.PHASES.findIndex(function (p) { return p.area === 1 && p.sub === 6; })); for (var k5 = 0; k5 < 3 * 3600; k5++) { var gp = gb.run.gap, ph5 = gb.run.phase; L.tick(gb); gb.events.forEach(function (e) { if (e.kind === 'bike' && e.extra === 'her' && ph5 === 'chase') bikeHer++; }); gb.events = []; }
    check('Dia da Greve: bikes for her and for him', (gv.ev.bike || 0) > 0 && bikeHer > 0 && bikeHer < gv.ev.bike && gv.ok === null, (gv.ev.bike || 0) + ' bikes, ' + bikeHer + ' hers');
    var only6 = [0, 1, 2, 3, 4, 5].every(function (dfi) { return (L.ENEMIES.paparazzo.minDiff || 0) > dfi; });
    check('the Paparazzo only shows up in its own phase', only6);
    var os3 = L.newState(0, 91); delete os3.showT; delete os3.run.clock; L.migrate(os3);
    check('old save gets the new phase clocks', os3.showT === 0 && os3.run.clock === 0 && L.valid(os3) === null);
    // Path-bot: always goes to the newest open phase, 3 check-ins a day, greedy shopping for both heroes, 30 days.
    var pb = L.newState(T0, 11), opened = { 1: 0 }, pbad = null;
    for (var dy2 = 0; dy2 < 44; dy2++) [8, 13, 21].forEach(function (hr) {
      L.catchUp(pb, T0 + dy2 * 86400000 + hr * 3600000); pb.events = []; L.collectKiosk(pb);
      while (L.buyCord(pb) || L.buyAbada(pb) || L.buyToalha(pb) || L.buyOculos(pb) || (pb.level >= 20 && L.buyBoia(pb)) || (L.ouvidorOpen(pb) && (L.buyShoes(pb) || L.buyMedalha(pb) || L.buySpray(pb) || L.buyLeque(pb)))) {}
      if (pb.grana > L.kioskUpgradeCost(pb) * 2) L.upgradeKiosk(pb); if (pb.mates < 5) L.buyMates(pb, 5);
      var n = L.openPhases(pb); for (var i = 2; i <= n; i++) if (opened[i] == null) opened[i] = +(dy2 + hr / 24).toFixed(1);
      L.setPhase(pb, n - 1); L.setHunting(pb, true); if (!pbad) pbad = L.valid(pb);
    });
    var odays = L.PHASES.slice(0, L.SP.rioPhases).map(function (p, i) { return opened[i + 1]; });
    out.push('INFO path-bot opens phase N on day: ' + odays.map(function (d, i) { return (i + 1) + '@' + d; }).join(' ') + ' · final goal ' + (L.goalMet(pb, 13) ? 'met' : 'not met') + ' (bancária ' + pb.run.level + ', jogador ' + pb.level + ')');
    check('path-bot: phases 9 to 14 open within 44 days, in order, not all at once', odays.every(function (d) { return d != null; }) && odays.every(function (d, i) { return i === 0 || d >= odays[i - 1]; }) && odays[15] - odays[10] >= 3, '11@' + odays[10] + ' 16@' + odays[15]);
    check('path-bot: state valid for 44 days', pbad === null, pbad);

    // Rewarded videos (owner, 2 Dec): bonus per spot, refused when there is nothing to gain, 6 a day, off = no bonus.
    var av = L.newState(0, 95); av.pique = 100; av.kioskLevel = 3; av.kioskStock = 0; av.grana = 0;
    var gP = L.adReward(av, 'pique', '2026-12-02'), gK = L.adReward(av, 'kiosk', '2026-12-02'), gO = L.adReward(av, 'offline', '2026-12-02', 5000);
    check('rewarded video: +2h pique, +1h of kiosk sales, double the away grana (capped at 8h of sales)', gP === 120 && av.pique === 220 && gK === Math.round(L.kioskRate(av)) && gO === Math.min(5000, Math.round(L.kioskRate(av) * 8)) && av.grana === gO && L.valid(av) === null, 'pique +' + gP + ', kiosk +' + gK + ', away +' + gO);
    av.pique = L.PIQUE_MAX; var full = L.adReward(av, 'pique', '2026-12-02') === 0 && L.adReward(av, 'offline', '2026-12-02', 0) === 0;
    av.pique = 0; var n6 = 3; while (L.adReward(av, 'pique', '2026-12-02') > 0) { n6++; av.pique = 0; }
    var nextDay = L.adLeft(av, '2026-12-03') === L.AD.daily && L.adReward(av, 'pique', '2026-12-03') > 0 && av.adCount === 1;
    check('rewarded video: refused when nothing to gain, ' + L.AD.daily + ' a day, resets the next day', full && n6 === L.AD.daily && nextDay && L.valid(av) === null, n6 + ' videos on day 1');
    var gr0 = S.grana, pq0 = S.pique, ac0 = S.adCount;
    var offOk = rwOn === false && (watchAd('kiosk'), watchAd('pique'), S.grana === gr0 && S.pique === pq0 && S.adCount === ac0);
    check('rewarded video switch off: our own screen, no bonus', offOk);
    var RS = window.RoleShorts, shOk = !!RS && !RS.ready() && !vidOn();
    if (RS) { // watched-time rule: small playback steps count, a jump does not; prize at 90% of the length
      var w = 0, t = 0; for (var k = 1; k <= 120; k++) { w += RS.step(t, k * 0.25); t = k * 0.25; } // 30 s watched in 0.25 s steps
      var jumped = RS.step(2, 25);
      shOk = shOk && Math.abs(w - 30) < 1e-6 && jumped === 0 && RS.step(5, 4) === 0 && RS.enough(27, 30) && !RS.enough(26.9, 30) && !RS.enough(5, 0);
    }
    check('shorts spot: off in the self-test, prize only for >= 90% really watched', shOk);
    // Atividades enquanto espera (owner 2026-12-02): quiz, areia, futevôlei, dominó.
    var ac = L.newState(0, 97); ac.level = 10; ac.grana = 0; var D1 = '2026-12-02', D2 = '2026-12-03';
    var q1 = L.quizClaim(ac, D1, 0, true), q1b = L.quizClaim(ac, D1, 0, true), q2 = L.quizClaim(ac, D1, 1, false), q3 = L.quizClaim(ac, D1, 2, true), q4 = L.quizClaim(ac, D1, 3, true);
    check('quiz: 3 a day, a question pays once, wrong pays nothing', q1 && q1.grana > 0 && q1b === null && q2 && q2.grana === 0 && q3 && q3.grana > 0 && q4 === null && L.actLeft(ac, 'quiz', D1) === 0 && L.actLeft(ac, 'quiz', D2) === 3 && L.valid(ac) === null, 'quiz +' + (q1 && q1.grana));
    var M = window.RoleAct, mnOk = !!M, mnWhy = '';
    if (M) {
      var seed = 7, rnd = function () { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
      L.ACT.areia.phases.forEach(function (P, pi) {
        for (var t = 0; t < 20; t++) {
          var bd = M.mnNew(P.w, P.h, P.m, 2), first = Math.floor(rnd() * P.w * P.h);
          var r0 = M.mnDig(bd, first, rnd), mines = bd.mine.reduce(function (a, x) { return a + x; }, 0);
          var nums = bd.num.every(function (n, i) { return n === M.mnAround(bd, i).filter(function (k) { return bd.mine[k]; }).length; });
          var flood = M.mnAround(bd, first).every(function (k) { return bd.open[k]; });
          for (var i = 0; i < P.w * P.h; i++) if (!bd.mine[i]) M.mnDig(bd, i, rnd);
          if (!(r0 === 'open' && !bd.mine[first] && mines === P.m && nums && flood && bd.over === 'win' && bd.left === 0 && bd.lives === 2)) { mnOk = false; mnWhy = 'fase ' + (pi + 1); }
        }
      });
      var lb = M.mnNew(7, 8, 7, 2); M.mnDig(lb, 0, rnd);
      var crabs = []; lb.mine.forEach(function (x, i) { if (x) crabs.push(i); });
      M.mnFlag(lb, crabs[0]); var blocked = M.mnDig(lb, crabs[0], rnd) === null; M.mnFlag(lb, crabs[0]);
      var b1 = M.mnDig(lb, crabs[0], rnd), alive = lb.over === null, b2 = M.mnDig(lb, crabs[1], rnd), dead = lb.over === 'lose' && M.mnDig(lb, crabs[2], rnd) === null;
      var cb = M.mnNew(3, 3, 1, 2); cb.placed = true; cb.mine[0] = 1; cb.left = 8; cb.num = [0, 1, 0, 1, 1, 0, 0, 0, 0];
      M.mnDig(cb, 4, rnd); var noChord = M.mnChord(cb, 4, rnd) === null; M.mnFlag(cb, 0); var chord = M.mnChord(cb, 4, rnd) === 'open' && cb.over === 'win';
      if (!(blocked && b1 === 'crab' && alive && b2 === 'crab' && dead && noChord && chord)) { mnOk = false; mnWhy += ' vidas/bandeira/atalho'; }
    }
    check('caça na areia: 5 fases, 1ª cavada segura, números certos, 2 vidas, bandeira e atalho', mnOk, mnWhy);
    var mn = L.newState(0, 97); mn.level = 10; mn.grana = 0; var m0 = mn.mates;
    var lock = L.areiaClaim(mn, D1, 1, true), lose = L.areiaClaim(mn, D1, 0, false), w1 = L.areiaClaim(mn, D1, 0, true), w2 = L.areiaClaim(mn, D1, 1, true), w3 = L.areiaClaim(mn, D1, 2, true), w4 = L.areiaClaim(mn, D1, 3, true);
    var w5 = L.areiaClaim(mn, D2, 4, true), oldS = L.newState(0, 98); delete oldS.act.sandBest; L.migrate(oldS);
    check('caça na areia: fase trancada não vale, só vitória paga, 3 por dia, 1 mate no dia, fases destravam, save antigo ok',
      lock === null && lose.grana === 0 && w1.grana > 0 && w2.grana > w1.grana && w3.grana > w2.grana && w1.mates === 1 && w2.mates === 0 && w1.unlocked && w4.grana === 0 && w4.unlocked && w5.grana > w3.grana && w5.unlocked === false && mn.mates === m0 + 2 && mn.act.sandBest === 5 && L.areiaPhase(mn) === 4 && oldS.act.sandBest === 0 && L.valid(mn) === null && L.valid(oldS) === null,
      [w1.grana, w2.grana, w3.grana, w5.grana].join(' / '));
    var v1 = L.voleiClaim(ac, D1, 12), vCap = L.voleiClaim(ac, D1, 999), v3 = L.voleiClaim(ac, D1, 5), v4 = L.voleiClaim(ac, D1, 1000);
    check('futevôlei: prize per return capped at 30, 3 a day, record kept after', v1.grana === L.voleiPer(ac) * 12 && vCap.grana === L.voleiPer(ac) * 30 && v3.grana > 0 && v4.grana === 0 && v4.record && ac.act.voleiBest === 1000 && L.valid(ac) === null);
    var dW = L.dominoClaim(ac, D1, true), dL = L.dominoClaim(ac, D1, false); L.dominoClaim(ac, D1, true); var dX = L.dominoClaim(ac, D1, true);
    check('dominó: win pays more than a loss, 3 a day, wins counted', dW.grana > dL.grana && dL.grana > 0 && dX.grana === 0 && ac.act.dominoWins === 3 && L.valid(ac) === null);
    // Central do Brasil: run to the train and squeeze in (owner 3 Dec), and the Vagão Lotado mini game.
    (function () {
      var c = L.newState(0, 98); c.feitas = 35; c.bossWins = 2; c.level = 60; c.run.level = 25; L.setArea(c, 1); L.setStage(c, 8); c.pique = 1e9;
      var seen = {}; for (var k = 0; k < 3600; k++) { L.tick(c); c.events.forEach(function (e) { seen[e.kind] = (seen[e.kind] || 0) + 1; }); c.events = []; }
      var late = c.run.escapes - c.run.onTime; c.pique = L.PIQUE_MAX;
      check('Central: ela corre até a porta e se espreme no vagão, sem ladrão; às vezes perde o trem', seen.porta > 50 && seen.entrou > 50 && !seen.grab && !seen.caught && c.run.onTime > 40 && late > 3 && L.valid(c) === null, 'portas ' + seen.porta + ', no horário ' + c.run.onTime + ', atrasada ' + late);
      var lo = L.squeezeChance(c); c.run.level = 60; var mid = L.squeezeChance(c); c.run.level = 999;
      check('Central: nível mais alto ajuda a se espremer, com teto', mid > lo && L.squeezeChance(c) === L.STAGES[8].train.squeeze.max);
      var g = L.vagaoNew(5); for (var i = 0; i < 20; i++) L.vagaoMove(g, -1); var minX = g.piece.x; for (var j = 0; j < 20; j++) L.vagaoMove(g, 1);
      var maxX = g.piece.x + Math.max.apply(null, g.piece.cells.map(function (p) { return p[0]; }));
      for (var t = 0; t < 8; t++) L.vagaoRotate(g);
      var inside = g.piece.cells.every(function (p) { var x = g.piece.x + p[0], y = g.piece.y + p[1]; return x >= 0 && x < g.w && y >= 0 && y < g.h; });
      check('Vagão: o bloco não atravessa as paredes, nem girando', minX === 0 && maxX === g.w - 1 && inside);
      var f = L.vagaoNew(6); for (var q = 0; q < f.w; q++) if (q > 1) f.cells[(f.h - 1) * f.w + q] = 1;
      f.piece = { cells: [[0, 0], [1, 0]], x: 0, y: 0, color: 2 }; L.vagaoDrop(f);
      var cleared = f.rows === 1 && f.cells.every(function (v) { return !v; });
      var w = L.vagaoNew(7); w.rows = L.VAGAO.goal - 1; for (var q2 = 2; q2 < w.w; q2++) w.cells[(w.h - 1) * w.w + q2] = 1; w.piece = { cells: [[0, 0], [1, 0]], x: 0, y: 0, color: 3 }; L.vagaoDrop(w);
      var o = L.vagaoNew(8), drops = 0; while (!o.over && drops < 100) { L.vagaoDrop(o); drops++; }
      var nx = L.vagaoNew(11), nxt = JSON.stringify(nx.next); L.vagaoDrop(nx);
      var sh = L.vagaoNew(12), land = L.vagaoLand(sh), sy = sh.piece.y; L.vagaoDrop(sh);
      check('Vagão: vagão 8x14, a próxima peça aparece antes e é a que entra; a sombra marca onde ela para', L.VAGAO.w === 8 && L.VAGAO.h === 14 && !!nx.next && JSON.stringify({ cells: nx.piece.cells, color: nx.piece.color }) === nxt && land > sy && sh.cells.some(Boolean), 'próxima ' + nxt + ', sombra em ' + land);
      check('Vagão: fileira cheia some, a quarta vence, empilhar até o teto perde', cleared && w.won && w.over && o.over && !o.won && drops < 40, 'fileira ' + cleared + ', venceu ' + w.won + ', encheu em ' + drops);
      var p = L.newState(0, 99); p.feitas = 35; p.level = 60; p.bossWins = 2; var D = '2026-12-03', on0 = p.run.onTime || 0;
      var c1 = L.vagaoClaim(p, D, 4), c2 = L.vagaoClaim(p, D, 2), c0 = L.vagaoClaim(p, D, 0), g2 = L.vagaoGoal(p), c3 = L.vagaoClaim(p, D, 5), c4 = L.vagaoClaim(p, D, 6);
      check('Vagão: 3 prêmios por dia, vitória vale mais e soma trens na meta', c1.grana > c2.grana && c2.grana > 0 && c0.grana === 0 && c3.grana > 0 && c4.grana === 0 && p.run.onTime === on0 + 2 * L.ACT.vagao.trains && L.valid(p) === null, c1.grana + ' / ' + c2.grana);
      // Owner, 17 Dec: the prize follows the phase, and each phase has its own ladder of levels (faster group, more rows, bigger prize)
      var vl = L.newState(0, 98); vl.run.stage = 12; vl.run.level = 40; vl.level = 40; var vD = '2026-12-04', vlv = [], vfl = [], vpz = [];
      for (var vi = 0; vi < 9; vi++) { vlv.push(L.vagaoLevel(vl)); vfl.push(L.vagaoFall(vl)); vpz.push(L.vagaoPrize(vl)); vl.act = vl.act || {}; vl.act.n = vl.act.n || {}; vl.act.day = ''; L.vagaoClaim(vl, vD, L.vagaoGoal(vl)); vl.act.day = ''; }
      var vo = L.newState(0, 97); vo.run.stage = 3; vo.run.level = 40; vo.level = 40; var vn = L.newState(0, 96); vn.run.stage = 80; vn.run.level = 40; vn.level = 40;
      var vtop = L.vagaoLevel(vl), vworst = true;
      L.STAGES.forEach(function (g) { var q = L.newState(0, 500 + g.id); q.run.stage = g.id; q.run.level = g.unlock + 10; q.level = g.unlock + 10; var a1 = L.vagaoPrize(q); q.act = q.act || {}; q.act.vgBy = {}; q.act.vgBy[g.id] = 99; if (!(a1 > 0 && L.vagaoPrize(q) > 4 * a1 && L.vagaoFall(q) < L.VAGAO.fall)) vworst = false; });
      check('Vagão: níveis sobem na própria fase (mais fileiras, queda mais rápida, prêmio maior)', vlv.join() === '1,2,3,4,5,6,7,8,9' && vfl[8] < vfl[0] && vfl[8] >= L.VAGAO.minFall && vpz.every(function (x, i) { return i === 0 || x > vpz[i - 1]; }) && vtop === 9, vlv.join() + ' · ' + vfl.join() + ' · ' + vpz.join());
      check('Vagão: o prêmio acompanha a fase e cada fase tem a própria escada', L.vagaoPrize(vn) > L.vagaoPrize(vo) * 20 && L.vagaoLevel(vo) === 1 && L.vagaoLevel(vn) === 1 && vworst, L.vagaoPrize(vo) + ' / ' + L.vagaoPrize(vn));
      var n = L.newState(0, 101); n.level = 10; var seq = [];
      for (var d = 1; d <= 10; d++) { var goal = L.vagaoGoal(n); seq.push(goal); L.vagaoClaim(n, '2026-12-' + (d < 10 ? '0' + d : d), goal); }
      var miss = L.vagaoClaim(n, '2026-12-11', 11), big = L.vagaoNew(9, 6); big.rows = 4; for (var q3 = 2; q3 < big.w; q3++) big.cells[(big.h - 1) * big.w + q3] = 1; big.piece = { cells: [[0, 0], [1, 0]], x: 0, y: 0, color: 3 }; L.vagaoDrop(big);
      check('Vagão: cada vitória pede uma fileira a mais, até 12, com mais tempo', g2 === 5 && seq.join() === '4,5,6,7,8,9,10,11,12,12' && !miss.won && L.vagaoGoal(n) === 12 && big.rows === 5 && !big.won && !big.over && L.vagaoSecs(4) === 90 && L.vagaoSecs(6) === 126 && L.valid(n) === null, seq.join(' '));
      var zb = document.createElement('div'); zb.className = 'act-over'; zb.innerHTML = '<button class="btn" type="button">x</button>'; document.body.appendChild(zb);
      var ta = [document.documentElement, document.body, zb, zb.firstChild].map(function (el) { return getComputedStyle(el).touchAction; }); zb.remove();
      check('toque duplo não dá zoom: página, janela do mini game e botões', ta.every(function (v) { return v === 'manipulation'; }), ta.join(' '));
      // Camelô do Vagão: serve the one in a hurry; wrong taps cost time; three give up and it is over.
      var cm = L.camelNew(11, 0), w0 = cm.seats[0].wants[0], t0 = cm.time, none = 0; while (cm.seats[0].wants.indexOf(none) >= 0) none++;
      var wr = L.camelSell(cm, none), tw = t0 - cm.time, ok1 = L.camelSell(cm, w0);
      cm.seats = [{ face: 1, wants: [2], left: 5000, max: 8000 }, { face: 2, wants: [2], left: 900, max: 8000 }, null]; L.camelSell(cm, 2);
      check('Camelô: vende pra quem está com mais pressa; toque errado custa 2 s', wr === 'wrong' && tw === 2000 && ok1 === 'sale' && cm.sales === 2 && cm.seats[0] && !cm.seats[1]);
      var idle = L.camelNew(12, 0); for (var i1 = 0; i1 < 600 && !idle.over; i1++) L.camelStep(idle, 100);
      function bot(level, seed) { var b = L.camelNew(seed, level), k = 0; while (!b.over && k++ < 5000) { L.camelStep(b, 100); if (k % 9 === 0) { var who = b.seats.filter(Boolean).sort(function (a, c) { return a.left - c.left; })[0]; if (who) L.camelSell(b, who.wants[0]); } } return b; }
      var wins = [0, 3, 8].map(function (lv) { return bot(lv, 13 + lv); });
      check('Camelô: parado perde por desistência; um toque a cada 0,9 s vence do 1º ao último nível', idle.over && !idle.won && idle.lost === L.CAMELO.lives && wins.every(function (b) { return b.won; }), wins.map(function (b) { return b.sales + '/' + b.goal; }).join(' '));
      var cs = L.newState(0, 102); cs.feitas = 35; cs.level = 60; cs.bossWins = 2; var on1 = cs.run.onTime || 0, seq2 = [];
      var k1 = L.camelClaim(cs, D, 8), k2 = L.camelClaim(cs, D, 3), k3 = L.camelClaim(cs, D, 10), k4 = L.camelClaim(cs, D, 12);
      for (var d2 = 10; d2 < 18; d2++) { seq2.push(L.camelGoal(cs)); L.camelClaim(cs, '2026-12-' + d2, L.camelGoal(cs)); }
      check('Camelô: 3 prêmios por dia, meta sobe 2 a cada vitória até 24', k1.grana > k2.grana && k2.grana > 0 && k3.grana > 0 && k4.grana === 0 && cs.run.onTime >= on1 + 2 * L.ACT.camelo.trains && seq2.join() === '14,16,18,20,22,24,24,24' && L.valid(cs) === null, seq2.join(' '));
      var oc = L.newState(0, 103); L.camelClaim(oc, D, 8); delete oc.act.n.camelo; delete oc.act.cmWins; delete oc.act.cmBy; L.migrate(oc);
      check('Camelô: save antigo ganha os contadores e continua válido', L.valid(oc) === null && L.actLeft(oc, 'camelo', D) === 3 && L.camelGoal(oc) === L.CAMELO.goal);
      // Owner, 18 Dec: Camelô and Dominó follow the phase prize and keep one ladder of levels per phase (like the Vagão)
      var lv = L.newState(0, 110); lv.feitas = 35; lv.level = 60; lv.bossWins = 2; lv.run.stage = 3;
      var cp1 = L.camelPrize(lv), dp1 = L.dominoPrize(lv), cl = [], dl = [];
      for (var d3 = 20; d3 < 30; d3++) { cl.push(L.camelLevel(lv) + 1); dl.push(L.dominoLevel(lv)); L.camelClaim(lv, '2026-12-' + d3, L.camelGoal(lv)); L.dominoClaim(lv, '2026-12-' + d3, true); }
      var cpN = L.camelPrize(lv), dpN = L.dominoPrize(lv), sm = 0, sims2 = 0; for (var s5 = 1; s5 <= 100; s5++) { var q1 = window.RoleAct.dmSim(s5, 1); if (q1.ok) sims2++; if (q1.over === 'ai') sm++; }
      var hi = L.newState(0, 111); hi.feitas = 70; hi.level = 150; hi.bossWins = 4; hi.run.stage = 40; var cpH = L.camelPrize(hi), dpH = L.dominoPrize(hi);
      var po = L.newState(0, 112); po.run.stage = 3; po.act.dominoWins = 4; po.act.cmWins = 3; delete po.act.dmBy; delete po.act.cmBy; L.migrate(po);
      var wk = L.newState(0, 113); wk.act.dominoWins = 2; L.dominoClaim(wk, '2026-12-20', true); wk.run.stage = 4;
      check('Camelô e Dominó: nível sobe por fase (1..9), prêmio acompanha a fase e o Dominó fica mais esperto', cl.join() === '1,2,3,4,5,6,7,8,9,9' && dl.join() === '1,2,3,4,5,6,7,8,9,9' && cpN > cp1 && dpN > dp1 && cpH > cp1 * 2 && dpH > dp1 * 2 && L.dominoSmart(lv) > L.dominoSmart(L.newState(0, 114)) && sims2 === 100 && L.valid(lv) === null && L.dominoLevel(po) === 5 && L.camelLevel(po) === 3 && L.dominoLevel(wk) === 1, cl.join('') + ' | prêmios ' + cp1 + '→' + cpN + ' / ' + dp1 + '→' + dpN + ' | fase 40: ' + cpH + ' / ' + dpH + ' | Cidinha esperta venceu ' + sm + ' de 100');
      // Preço de Gringo: right dish sells, wrong dish or a long wait costs a heart; pays 3x.
      var gr = L.gringoNew(21, 0), want = gr.who.wants[0], r1 = L.gringoServe(gr, want); L.gringoStep(gr, 600); var wrongD = (gr.who.wants[0] + 1) % 6, r2 = L.gringoServe(gr, wrongD);
      var idleG = L.gringoNew(22, 0); for (var i2 = 0; i2 < 900 && !idleG.over; i2++) L.gringoStep(idleG, 100);
      check('gringo: prato certo vende, errado tira paciência (não coração) e liga a dica, parado perde tudo', r1 === 'sale' && r2 === 'wrong' && gr.sales === 1 && gr.lost === 0 && gr.who && gr.who.hint && gr.who.left < gr.who.max * 0.7 && idleG.over && !idleG.won && idleG.lost === L.GRINGO.lives);
      function gbot(level) { var b = L.gringoNew(30 + level, level), k = 0, ok = true; while (!b.over && k++ < 5000) { L.gringoStep(b, 100); if (k % 15 === 0 && b.who) { var p = b.who, l = L.GRINGO.langs.filter(function (x) { return x.id === p.lang; })[0]; ok = ok && p.wants.every(function (w) { return p.say.toLowerCase().indexOf(l.words[w].toLowerCase()) >= 0; }) && level >= l.from; L.gringoServe(b, p.wants[0]); } } return { g: b, ok: ok }; }
      var gb3 = [0, 4, 9].map(gbot);
      check('gringo: o pedido diz o prato no idioma do nível; um toque a cada 1,5 s vence do 1º ao último', gb3.every(function (x) { return x.ok && x.g.won; }), gb3.map(function (x) { return x.g.sales + '/' + x.g.goal; }).join(' '));
      var gs = L.newState(0, 104); gs.level = 20; var ref = L.newState(0, 104); ref.level = 20;
      var p1 = L.gringoClaim(gs, D, 6), cam = L.camelClaim(ref, D, 8), p2 = L.gringoClaim(gs, D, 2), p3 = L.gringoClaim(gs, D, 7), p4 = L.gringoClaim(gs, D, 8);
      check('gringo: vitória liga o quiosque 3x, derrota só gorjeta, 3 prêmios por dia, meta sobe 1 a cada vitória', p1.boost && p1.grana > 0 && !p2.boost && p2.grana > 0 && p3.boost && p4.grana === 0 && !p4.boost && gs.kioskBoost === 3600 && L.gringoGoal(gs) === 9 && L.valid(gs) === null, p1.grana + ' / ' + p2.grana);
      function till(boost, mgr, secs) { var k = L.newState(0, 190); k.kioskLevel = 10; k.kioskMgr = mgr; k.kioskStock = 0; k.grana = 0; k.kioskBoost = boost; for (var t = 0; t < secs; t++) L.tick(k); return { got: mgr ? k.kioskPaid : k.kioskStock, left: k.kioskBoost, s: k }; }
      var n1 = till(0, 0, 3600), b1 = till(3600, 0, 3600), n2 = till(0, 0, 7200), b2 = till(3600, 0, 7200), m1 = till(0, 1, 3600), m3 = till(3600, 1, 3600);
      var full = L.newState(0, 191); full.kioskLevel = 10; var cap = L.kioskRate(full) * L.KIOSK_CAP_H; full.kioskStock = cap; full.kioskBoost = 3600; for (var t2 = 0; t2 < 3600; t2++) L.tick(full);
      check('quiosque 3x: rende o triplo por 1 hora (com ou sem gerente) e depois volta ao normal; caixa cheio ainda ganha o extra', Math.abs(b1.got / n1.got - 3) < 0.01 && Math.abs((b2.got - b1.got) - (n2.got - n1.got)) <= 2 && b1.left === 0 && Math.abs(m3.got / m1.got - 3) < 0.01 && Math.abs((full.kioskStock - cap) - 2 * L.kioskRate(full)) <= 3 && L.valid(full) === null, n1.got + ' vs ' + b1.got + ' · cheio +' + Math.round(full.kioskStock - cap));
      var grHintW = 0; [0, 9].forEach(function (lv) { for (var sd = 1; sd <= 20; sd++) { var hg = L.gringoNew(sd * 7919, lv), hk = 0; while (!hg.over && hk++ < 20000) { L.gringoStep(hg, 100); var hp = hg.who; if (hp && hp.left / hp.max <= L.GRINGO.hintAt - 0.05) hp.wants.slice().forEach(function (d) { L.gringoServe(hg, d); }); } if (hg.won) grHintW++; } });
      check('gringo (mais fácil): quem só espera a dica (prato piscando) vence no 1º e no último nível', grHintW === 40, grHintW + '/40');
      var ja = L.GRINGO.langs.filter(function (l) { return l.id === 'ja'; })[0], jaFace = true, jaSeen = 0;
      for (var sd = 1; sd < 300; sd++) { var w = L.gringoNew(sd * 977, 0).who; if (w.lang === 'ja') { jaSeen++; jaFace = jaFace && w.face === 8; } else jaFace = jaFace && w.face < 8; }
      check('gringo japonês: aparece desde o começo, fala japonês e tem o rosto dele', !!ja && ja.words.length === L.GRINGO.dishes.length && jaSeen > 40 && jaFace, jaSeen + ' de 299');
      var og = L.newState(0, 105); L.gringoClaim(og, D, 6); delete og.act.n.gringo; delete og.act.grWins; L.migrate(og);
      check('gringo: save antigo ganha os contadores e continua válido', L.valid(og) === null && L.actLeft(og, 'gringo', D) === 3 && L.gringoGoal(og) === L.GRINGO.goal);
      var v = L.newState(0, 100); L.vagaoClaim(v, D, 4); delete v.act.n.vagao; delete v.run.door; L.migrate(v);
      check('Vagão: save antigo ganha o contador novo e continua válido; sem Central aberta não soma trens', L.valid(v) === null && L.actLeft(v, 'vagao', D) === 3 && !(v.run.onTime > 0));
    })();
    var oa4 = L.newState(0, 98); delete oa4.act; L.migrate(oa4);
    check('old save gets the activities', !!oa4.act && L.actLeft(oa4, 'domino', D1) === 3 && L.valid(oa4) === null);
    var RA = window.RoleAct, raOk = !!RA;
    if (RA) {
      var qz = RA.buildQuiz([{ id: 'aaaaaaaaaaa', title: 'Sabrina vai DEIXAR a escola? 👑' }, { id: 'bbbbbbbbbbb', title: 'NOIVOS? Atriz levou alianças 💍' }, { id: 'ccccccccccc', title: 'A novela que ficou proibida por dez anos 🎬' }], D1);
      raOk = qz.length === 3 && qz.every(function (q) { var low = q.choices.map(function (c) { return c.toLowerCase(); }); return q.choices.length === 3 && q.choices.indexOf(q.word) >= 0 && low.filter(function (c, i) { return low.indexOf(c) === i; }).length === 3 && q.text.indexOf('_____') >= 0 && q.text.indexOf(q.word) < 0; });
      var sims = 0, wins = 0; for (var sd = 1; sd <= 200; sd++) { var sm = RA.dmSim(sd); if (sm.ok) sims++; if (sm.over === 'me') wins++; }
      var stOk = true; for (var so = 1; so <= 50; so++) { var sg = RA.dmDeal(Math.random), sb = RA.dmStart(sg); var dbl = sg.me.concat(sg.ai).filter(function (t) { return t[0] === t[1]; }); if (dbl.length && (sb.tile[0] !== sb.tile[1] || sb.tile[0] !== Math.max.apply(null, dbl.map(function (t) { return t[0]; })))) stOk = false; }
      raOk = raOk && stOk && sims === 200 && wins > 40 && wins < 160 && RA.voleiHit(0.5, 0.5, 0.2) && !RA.voleiHit(0.7, 0.5, 0.2);
      if (RA.vbSim) {
        var vbSeed = 7, vbRnd = function () { vbSeed = (vbSeed * 16807) % 2147483647; return vbSeed / 2147483647; };
        var vbGood = 0, vbBad = 0, vbEnd = true, vbHitsOk = true;
        for (var vi = 0; vi < 200; vi++) { var mg = RA.vbSim(0.92, vbRnd), mb = RA.vbSim(0.55, vbRnd); if (mg.me > mg.them) vbGood++; if (mb.me > mb.them) vbBad++; [mg, mb].forEach(function (m) { if (!m.over || Math.max(m.me, m.them) !== RA.VB.win || Math.min(m.me, m.them) >= RA.VB.win) vbEnd = false; if (m.perf > m.hits) vbHitsOk = false; }); }
        var vbJ = RA.vbJudge(0.5, 0.5, 0.2) === 'perf' && RA.vbJudge(0.56, 0.5, 0.2) === 'ok' && RA.vbJudge(0.61, 0.5, 0.2) === 'miss' && RA.vbJudge(NaN, 0.5, 0.2) === 'miss';
        var vbD = RA.vbDefend(true, 0) < RA.vbDefend(false, 0) && RA.vbDefend(false, 3) > RA.vbDefend(false, 0) && RA.vbDefend(false, 99) === RA.VB.defGood + RA.VB.rallyMax;
        var vbM = RA.vbStep(RA.vbStep(RA.vbStep(RA.vbStep({ me: 0, them: 0, step: 0, rally: 0, hits: 0, perf: 0, bestRally: 0, over: false, last: '' }, 'ok', vbRnd), 'ok', vbRnd), 'perf', function () { return 0.99; }), 'miss', vbRnd);
        check('futevôlei v2: judge (perfeito/boa/caiu), defesa (perfeito < boa, rally soma, com teto), 3 toques e ponto, 200 partidas até 5 (bom vence quase todas, fraco perde quase todas)', vbJ && vbD && vbM.me === 1 && vbM.them === 1 && vbM.hits === 3 && vbM.perf === 1 && vbEnd && vbHitsOk && vbGood > 150 && vbBad < 20, 'bom ' + vbGood + '/200 · fraco ' + vbBad + '/200');
      }
      check('activities page: quiz has the right word among 3 different choices; 200 bot dominó games end legally', raOk, sims + ' games ok, ' + wins + ' won by the first player');
    } else check('activities page loaded', false);
    var oa3 = L.newState(0, 96); delete oa3.adDay; delete oa3.adCount; L.migrate(oa3);
    check('old save gets the video counter', oa3.adCount === 0 && oa3.adDay === '' && L.valid(oa3) === null);

    // Protetor in every area (owner, 2 Dec): bought before the Centro, works against the Sol de Rachar.
    var pz = L.newState(0, 51); pz.grana = 1000;
    check('protetor sold in Copacabana (before the Centro)', L.buyProtetor(pz) && pz.sun === L.PROTETOR.secs && !L.buyProtetor(pz));
    function solRun(sun) {
      var b = L.newState(0, 52); b.level = 12; b.diff = 1; b.pique = 1e9; b.hp = 1e6; b.autoMate = false; b.sun = sun ? 1e9 : 0;
      var lost = 0, n = 0;
      for (var k = 0; k < 30000 && n < 300; k++) { var had = b.enemy && b.enemy.id === 'sol-de-rachar', before = b.hp; L.tick(b); if (had && b.enemy && b.hp < before && !b.events.some(function (e) { return e.kind === 'bola'; })) { lost += before - b.hp; n++; } b.hp = 1e6; b.events = []; }
      return { hit: lost / Math.max(1, n), burns: b.burns || 0 };
    }
    var sol0 = solRun(0), sol1 = solRun(1);
    check('protetor: Sol de Rachar burns no pique and hits for half', sol0.burns > 0 && sol1.burns === 0 && Math.abs(sol1.hit / sol0.hit - L.PROTETOR.solCut) < 0.08, 'burns ' + sol0.burns + ' -> ' + sol1.burns + ', hit ' + Math.round(sol0.hit) + ' -> ' + Math.round(sol1.hit));
    var pc = L.newState(0, 53); pc.grana = 1000; L.buyProtetor(pc);
    for (var q3 = 0; q3 < 3600; q3++) L.tick(pc);
    check('protetor ends after 1h in Copacabana too', pc.sun === 0 && L.valid(pc) === null, L.valid(pc));
    // Toalhas and óculos: tiers in order, better towel = more healing and shorter faints, óculos = more crits.
    var tz = L.newState(0, 54); tz.grana = 1e7; var tOk = true;
    for (var ti = 1; ti < L.TOALHAS.length; ti++) if (!L.buyToalha(tz) || tz.toalha !== ti) tOk = false;
    for (var oi = 1; oi < L.OCULOS.length; oi++) if (!L.buyOculos(tz) || tz.oculos !== oi) tOk = false;
    check('toalhas and óculos bought in order, stop at the top', tOk && !L.buyToalha(tz) && !L.buyOculos(tz) && L.valid(tz) === null);
    function gearRun(toalha, oculos) {
      var b = L.newState(0, 55); b.level = 10; b.diff = 1; b.pique = 1e9; b.toalha = toalha; b.oculos = oculos; b.autoMate = false;
      var hits = 0, crits = 0, faintT = 0, healed = 0, gaps = 0;
      for (var k = 0; k < 40000; k++) {
        var hp0 = b.hp, had = !!b.enemy, f0 = b.faintLeft; L.tick(b);
        if (!had && b.enemy && f0 === 0) { healed += (b.hp - hp0) / L.maxHp(b); gaps++; }
        b.events.forEach(function (e) { if (e.kind === 'faint') faintT += b.faintLeft; });
        if (had && b.lastHit && !b.lastHit.miss) { hits++; if (b.lastHit.crit) crits++; b.lastHit = null; }
        b.events = [];
      }
      return { crit: crits / Math.max(1, hits), faint: faintT / Math.max(1, b.faints || 0), heal: healed / Math.max(1, gaps) };
    }
    var g0 = gearRun(0, 0), g4 = gearRun(4, 3);
    out.push('INFO toalha/óculos: crit ' + Math.round(100 * g0.crit) + '% -> ' + Math.round(100 * g4.crit) + '%, faint ' + g0.faint + 's -> ' + g4.faint + 's');
    check('óculos raise critical hits', g4.crit > g0.crit + 0.08, Math.round(100 * g0.crit) + '% -> ' + Math.round(100 * g4.crit) + '%');
    check('toalha: shorter faints', g0.faint === 10 && g4.faint === L.TOALHAS[4].faint, g0.faint + 's -> ' + g4.faint + 's');
    var old2 = L.newState(0, 56); delete old2.toalha; delete old2.oculos; delete old2.sun; old2.run.sun = 900; L.migrate(old2);
    check('old save gets toalha, óculos and keeps its protetor time', old2.toalha === 0 && old2.oculos === 0 && old2.sun === 900 && L.valid(old2) === null);

    check('O Bafafá has a front page for every phase', !!JORNAL.copa && [4, 5, 6].every(function (k) { var j = JORNAL['copa' + k]; return j && j.head.length && j.side.length >= 2; }) && L.PHASES.every(function (ph) { return !!JORNAL[jornalKey(ph)]; }) && PHASE_STORY.length === L.PHASES.length && STAGE_INFO.length === L.STAGES.length && L.STAGES.every(function (g) { var j = JORNAL['ouv' + g.id]; return j && j.head.length && j.sub.length && j.side.length >= 2; }));
    // Kiosk orders (owner, 2 Dec): every dish has an effect, one at a time, 1h of rolê; the chopp jokes.
    var gq = L.newState(0, 94); gq.level = 12; gq.grana = 1e6; var atkG = L.heroAtk(gq), defG = L.heroDef(gq);
    var noBil = !L.buyGear(gq, 'bilhete'); gq.bossWins = 1;
    var gOk = L.buyGear(gq, 'canga') && !L.buyGear(gq, 'canga') && L.buyGear(gq, 'pochete') && L.buyGear(gq, 'bilhete') && L.buyGear(gq, 'som') && gq.grana === 1e6 - 2500 - 4000 - 6000 - 9000;
    check('tralhas: bought once, Bilhete only with the Centro open, Caixa de Som +10% attack', noBil && gOk && Math.abs(L.heroAtk(gq) / atkG - 1.1) < 1e-9 && L.heroDef(gq) <= defG && L.valid(gq) === null);
    function tralhaRun(withGear) {
      var b = L.newState(0, 95); b.level = 12; b.hp = 1e9; b.pique = 1e9; b.cord = 3; if (withGear) { b.gear.canga = 1; b.gear.pochete = 1; }
      var n = 0, cg = 0;
      for (var k = 0; k < 20000; k++) { var had = b.enemy; L.tick(b); if (!had && b.enemy) { n++; if (b.enemy.id === 'ladrao-canga') cg++; } b.hp = 1e6; b.events = []; }
      return { grana: b.totalGrana / Math.max(1, b.kills), share: cg / Math.max(1, n) };
    }
    var trR0 = tralhaRun(false), trR1 = tralhaRun(true);
    check('canga: more grana per fight, more Ladrões de Canga', trR1.grana > trR0.grana * 1.08 && trR1.share > trR0.share * 1.4, Math.round(trR0.grana) + ' -> ' + Math.round(trR1.grana) + ' grana/briga, ladrão ' + Math.round(100 * trR0.share) + '% -> ' + Math.round(100 * trR1.share) + '%');
    function mateHeal(on) {
      var m = L.newState(0, 96); m.level = 10; m.diff = 0; m.mates = 1; if (on) m.gear.pochete = 1;
      for (var k = 0; k < 5000 && m.mates === 1; k++) { if (m.hp > L.maxHp(m) * 0.3) m.hp = L.maxHp(m) * 0.3; var hb = m.hp; L.tick(m); if (m.mates === 0) return { before: hb, after: m.hp, max: L.maxHp(m) }; }
      return null;
    }
    var mtH0 = mateHeal(false), mtH1 = mateHeal(true);
    check('pochete: the Mate Tigrão heals 75% instead of 60%', !!mtH0 && !!mtH1 && Math.abs((mtH1.after - mtH0.after) / mtH0.max - 0.15) < 0.02, mtH0 ? Math.round(mtH0.after) + ' -> ' + Math.round(mtH1.after) + ' de ' + mtH0.max : 'no mate used');
    var isoQ = L.newState(0, 97); isoQ.grana = 1000; var isoC = L.dishCost(L.dish('milho'), isoQ); var isoOk = L.orderDish(isoQ, 'milho') && isoQ.snack === 'milho' && isoQ.grana === 1000 - isoC; isoQ.level = 40;
    check('isopor: Milho and Caldo sold at kiosk level 1, dearer at higher levels', isoOk && L.dishCost(L.dish('milho'), isoQ) > isoC && L.orderDish(isoQ, 'caldo') && isoQ.snack === 'caldo' && L.valid(isoQ) === null, isoC + ' -> ' + L.dishCost(L.dish('milho'), isoQ));
    function bilRun(on) {
      var c = L.newState(0, 98); c.bossWins = 1; c.level = 30; c.run.level = 20; c.run.shoes = 2; L.setArea(c, 1); c.pique = 1e9; if (on) c.gear.bilhete = 1;
      var rets = [], fails = 0;
      for (var k = 0; k < 3 * 3600; k++) { var was = c.run.phase; L.tick(c); if (was === 'chase' && c.run.phase === 'return') rets.push(c.run.ret); c.events.forEach(function (e) { if (e.kind === 'bilheteFail') fails++; }); c.events = []; }
      return { min: Math.min.apply(null, rets), max: Math.max.apply(null, rets), fails: fails, n: rets.length };
    }
    var bilR0 = bilRun(false), bilR1 = bilRun(true);
    check('bilhete: back to the restaurant 2 s faster, sometimes "saldo insuficiente"', bilR1.min === bilR0.min - 2 && bilR1.fails > 0 && bilR1.fails < bilR1.n * 0.3 && bilR0.fails === 0, bilR0.min + 's -> ' + bilR1.min + 's, falhou ' + bilR1.fails + ' de ' + bilR1.n);
    function corrida(id) {
      var c = L.newState(0, 98); c.bossWins = 1; c.level = 30; L.setArea(c, 1); c.pique = 1e9; if (id) c.gear[id] = 1;
      var povo = 0;
      for (var k = 0; k < 3600; k++) { L.tick(c); c.events.forEach(function (e) { if (e.kind === 'povo') povo++; }); c.events = []; }
      return { rate: c.run.escapes / Math.max(1, c.run.escapes + c.run.caught), povo: povo };
    }
    var cr0 = corrida(null), pct = function (x) { return Math.round(100 * x.rate) + '%'; };
    ['xuxinha', 'joelheira', 'grau', 'relogio', 'megafone'].forEach(function (id) {
      var cr = corrida(id);
      check('item de corrida ' + id + ': recupera mais bolsas', cr.rate > cr0.rate, pct(cr0) + ' -> ' + pct(cr));
    });
    // itens de fase: each one must earn more grana in its own stage (3 seeds, 3 h each), and do nothing elsewhere
    function faseRun(stId, id) {
      var total = 0;
      [301, 302, 303].forEach(function (seed) {
        var c = L.newState(0, seed); c.bossWins = 1; c.level = 40; c.run.stage = stId; c.run.level = stId === 9 ? 70 : 25; c.run.shoes = 2; L.setArea(c, 1); if (id) { c.gear[id] = 1; if (L.GEAR[id].roupa) c.run.roupa = id; }
        for (var k = 0; k < 3 * 3600; k++) { c.pique = 1000; L.tick(c); c.events = []; }
        total += c.totalGrana;
      });
      return total;
    }
    var faseBase = {}, faseBad = [], faseOut = [], faseN = 0;
    Object.keys(L.GEAR).forEach(function (id) {
      var g = L.GEAR[id]; if (g.stage == null || g.top) return; faseN++;
      if (faseBase[g.stage] == null) faseBase[g.stage] = faseRun(g.stage, null);
      var v = faseRun(g.stage, id), pc = Math.round(100 * (v / faseBase[g.stage] - 1));
      faseOut.push(id + ' ' + (pc >= 0 ? '+' : '') + pc + '%'); if (!(v > faseBase[g.stage] * 1.01)) faseBad.push(id);
    });
    check('itens de fase: cada um rende mais na própria fase', faseN === 292 && !faseBad.length, faseOut.join(', ') + (faseBad.length ? ' | fracos: ' + faseBad.join(' ') : ''));
    var topBad = [], topPct = [], topN = 0, tops = Object.keys(L.GEAR).filter(function (id) { return L.GEAR[id].top; });
    tops.forEach(function (id) {
      var g = L.GEAR[id]; if (g.stage == null) return; topN++;
      if (faseBase[g.stage] == null) faseBase[g.stage] = faseRun(g.stage, null);
      var v = faseRun(g.stage, id), pc = Math.round(100 * (v / faseBase[g.stage] - 1));
      topPct.push(id + ' +' + pc + '%'); if (!(v > faseBase[g.stage] * 1.15)) topBad.push(id + ' ' + pc + '%');
    });
    check('itens top: 85 de fase, cada um rende bem mais na própria fase', topN === 143 && !topBad.length, topPct.join(', ') + (topBad.length ? ' | fracos: ' + topBad.join(' ') : ''));
    var rioTops = tops.filter(function (id) { return !L.GEAR[id].sp; });
    var paths = {}, costs = rioTops.map(function (id) { var g = L.GEAR[id], area = g.praia != null ? 0 : 1, i = L.phaseOf(area, area ? g.stage : g.praia); paths[i] = 1; return [i, g.cost]; }).sort(function (a, b) { return a[0] - b[0]; });
    var tp = L.newState(0, 120); tp.gear.camarim = 1; tp.area = 1; tp.run.stage = 9; var tpIn = L.topFx(tp, 'ouro', 0); tp.run.stage = 0; var tpOut = L.topFx(tp, 'ouro', 0);
    var tp2 = L.newState(0, 121); tp2.grana = 1e9; var tpEarly = L.buyGear(tp2, 'camarim'), tpNow = L.buyGear(tp2, 'cadeirarei');
    check('itens top: um por fase, preço sobe no caminho (100 mil a 1,1 milhão), só valem lá e só vendem com a fase aberta',
      rioTops.length === 35 && Object.keys(paths).length === 35 && costs[0][1] === 100000 && costs[34][1] === 1115000 && costs.every(function (c, i) { return !i || c[1] > costs[i - 1][1]; }) && tpIn === 0.4 && tpOut === 0 && !tpEarly && tpNow && L.valid(tp2) === null, costs.length + ' itens');
    var fz1 = L.newState(0, 108); fz1.gear.galocha = 1; fz1.run.stage = 12; var fzIn = L.fase(fz1, 'tombo', 1); fz1.run.stage = 0; var fzNo = L.fase(fz1, 'tombo', 1);
    var fz2 = L.newState(0, 109); fz2.grana = 1e9; var fzEarly = L.buyGear(fz2, 'ponto');
    check('itens de fase: só valem na fase deles e só vendem com a fase aberta', fzIn === 0.6 && fzNo === 1 && !fzEarly && L.valid(fz1) === null);
    // itens das praias: each one helps in its own difficulty, only there, and only sells with the phase open
    (function () {
      var lv = [4, 9, 13, 24, 38, 43, 48];
      function run(diff, id) {
        var c = L.newState(0, 300 + diff); c.feitas = 35; c.level = lv[diff]; c.cord = Math.min(5, 1 + diff); c.abada = Math.min(4, diff); c.pique = 1e9; if (id) c.gear[id] = 1; L.setDiff(c, diff);
        var o = { kills: 0, grana: 0, dano: 0, boss: 0, burn: 0, flash: 0, furo: 0 };
        for (var k = 0; k < 6 * 3600; k++) {
          c.level = lv[diff]; c.xp = 0; c.pique = 400; c.hunting = true; c.mates = 99; var hp = c.hp, g = c.grana; L.tick(c);
          if (c.hp < hp) o.dano += hp - c.hp; o.grana += c.grana - g;
          c.events.forEach(function (e) { if (e.kind === 'kill') o.kills++; if (e.kind === 'bossWin') o.boss++; if (o[e.kind] != null && e.kind !== 'kill') o[e.kind]++; }); c.events.length = 0;
        }
        o.boss = o.boss * 1000 + c.bossMeter; return o;
      }
      var met = { atk: 'kills', premio: 'grana', chefe: 'boss', agua: 'dano', burn: 'burn', crit: 'kills', mar: 'dano', maratk: 'kills', gol: 'kills', leve: 'dano', flash: 'flash', furo: 'furo' };
      var less = { dano: 1, burn: 1, flash: 1 }, base = {}, bad = [], log = [], n = 0;
      Object.keys(L.GEAR).forEach(function (id) {
        var g = L.GEAR[id]; if (g.praia == null || g.top) return; n++;
        var k = Object.keys(met).filter(function (x) { return g[x] != null; })[0], m = met[k];
        if (!base[g.praia]) base[g.praia] = run(g.praia, null);
        var a = base[g.praia][m], b = run(g.praia, id)[m], pc = Math.round(100 * (b / (a || 1) - 1));
        log.push(id + ' ' + m + ' ' + (pc >= 0 ? '+' : '') + pc + '%'); if (!(less[m] ? b < a * 0.99 : b > a * 1.01)) bad.push(id + ' ' + a + '->' + b);
      });
      check('itens das praias: 2 por fase e cada um ajuda na própria praia', n === 14 && !bad.length, log.join(', ') + (bad.length ? ' | fracos: ' + bad.join(' ; ') : ''));
      var tb = [], tl = [];
      Object.keys(L.GEAR).forEach(function (id) {
        var g = L.GEAR[id]; if (!g.top || g.praia == null) return;
        if (!base[g.praia]) base[g.praia] = run(g.praia, null);
        var a = base[g.praia], b = run(g.praia, id), up = b.grana / (a.grana || 1), dn = b.dano / (a.dano || 1);
        tl.push(id + ' grana ' + Math.round(100 * up) + '% dano ' + Math.round(100 * dn) + '%'); if (!(up > 1.15 && dn < 0.99)) tb.push(id);
      });
      check('itens top de praia: 7, mais grana e menos dano', tl.length === 7 && !tb.length, tl.join(', ') + (tb.length ? ' | fracos: ' + tb.join(' ') : ''));
      var p1 = L.newState(0, 310); p1.gear.raquete = 1; var inA = L.praia(p1, 'atk', 0); p1.diff = 1; var outA = L.praia(p1, 'atk', 0); p1.diff = 0; p1.area = 1; var runA = L.praia(p1, 'atk', 0);
      var p2 = L.newState(0, 311); p2.grana = 1e9; var early = L.buyGear(p2, 'peruca'), okNow = L.buyGear(p2, 'peneira');
      check('itens das praias: só valem na praia deles e só vendem com a fase aberta', inA === 0.08 && outA === 0 && runA === 0 && !early && okNow && L.valid(p1) === null);
    })();
    // coleção de óculos e tênis: looks only, bought with grana, chosen in the Mochila
    (function () {
      var c = L.newState(0, 340); c.grana = 1e7;
      var base = { atk: L.heroAtk(c), spd: L.runSpeed(c), dodge: L.dodgeChance(c) };
      var locked = !L.hasModelo(c, 'oculos', 'camelo') && L.lookOf(c, 'oculos') === '' && L.lookOf(c, 'tenis') === 'scarpin' && !L.buyModelo(c, 'tenis', 'voadao') && !L.useModelo(c, 'oculos', 'julieta');
      var bought = L.buyModelo(c, 'oculos', 'julieta') && !L.buyModelo(c, 'oculos', 'julieta') && L.lookOf(c, 'oculos') === 'julieta' && c.grana === 1e7 - 90000;
      c.bossWins = 2; var shoe = L.buyModelo(c, 'tenis', 'voadao') && L.lookOf(c, 'tenis') === 'voadao';
      var same = L.heroAtk(c) === base.atk && c.oculos === 0 && c.run.shoes === 0 && L.runSpeed(c) > base.spd && L.dodgeChance(c) > base.dodge;
      var off = L.useModelo(c, 'tenis', 'voadao') && L.lookOf(c, 'tenis') === 'scarpin' && L.runSpeed(c) === base.spd && L.dodgeChance(c) === base.dodge;
      L.buyOculos(c); var kept = L.lookOf(c, 'oculos') === 'julieta' && L.useModelo(c, 'oculos', 'julieta') && L.lookOf(c, 'oculos') === 'camelo';
      var old = L.newState(0, 341); delete old.modelos; delete old.look; L.migrate(old);
      check('coleção: compra com grana, usa e tira; força da Loja não muda; save antigo ganha os campos', locked && bought && shoe && same && off && kept && L.valid(c) === null && L.valid(old) === null && L.lookOf(old, 'tenis') === 'scarpin',
        [locked, bought, shoe, same, off, kept, L.valid(c)].join(' '));
      var paid = L.MODELOS.oculos.concat(L.MODELOS.tenis).filter(function (m) { return m.cost; });
      var allFx = paid.length === 16 && paid.every(function (m) { return m.fx && Object.keys(m.fx).every(function (k) { return m.fx[k] > 0 && m.fx[k] <= 0.12 && FX_TXT[k]; }); });
      var run = function (pick) { // same seed, 1h on the beach: the worn glasses must pay more
        var b = L.newState(0, 342); b.level = 10; b.pique = 1e9; if (pick) { b.grana = 90000; L.buyModelo(b, 'oculos', pick); } b.grana = 0; b.totalGrana = 0;
        for (var k = 0; k < 3600; k++) { L.tick(b); b.events.length = 0; } return { grana: b.totalGrana, fx: L.lookFx(b, 'grana') };
      };
      var r0 = run(''), r1 = run('julieta');
      check('coleção: todo modelo comprado dá bônus enquanto está em uso', allFx && r0.fx === 0 && r1.fx === 0.1 && r1.grana > r0.grana * 1.05, Math.round(r0.grana) + ' -> ' + Math.round(r1.grana) + ' grana em 1h');
      var SG = window.RoleSugestoes, sent = null;
      var fake = function (url, opt) { sent = { url: url, opt: opt }; return Promise.resolve({ ok: true }); };
      if (SG) SG.send('  quero uma fase no Maracanã  ', fake);
      var body = sent ? JSON.parse(sent.opt.body) : {};
      check('sugestões: valida o texto, manda só texto, fase e versão', !!SG && !!SG.problem('  ', 0, 1e12) && !!SG.problem(new Array(700).join('a'), 0, 1e12) && !!SG.problem('boa ideia', 1e12 - 1000, 1e12) && !SG.problem('boa ideia', 0, 1e12) &&
        !!sent && /\/rest\/v1\/role_suggestions$/.test(sent.url) && Object.keys(body).sort().join() === 'fase,texto,versao' && body.texto === 'quero uma fase no Maracanã', sent ? sent.opt.body : 'nada enviado');
      var all = L.MODELOS.oculos.map(function (m) { return 'item-oculos-' + m.id; }).concat(L.MODELOS.tenis.map(function (m) { return 'item-tenis-' + m.id; }));
      var keep = S, tab = current, view = bagView; S = c; current = 'mochila'; bagView = 'colecao'; renderPanel();
      var tiles = $('panel').querySelectorAll('.modelo').length; S = keep; current = tab; bagView = view; renderPanel();
      check('coleção: a mochila mostra todos os modelos', tiles === all.length && all.length === 24, tiles + ' de ' + all.length);
    })();
    var semFx = Object.keys(L.GEAR).filter(function (id) { var t = fxGear(id); return !t || /undefined|NaN/.test(t); });
    var keepFx = S, keepTab = current; S = L.newState(0, 320); S.grana = 1e6; current = 'loja'; renderPanel();
    var cards = [].slice.call($('panel').querySelectorAll('.item')), semChip = cards.filter(function (c) { return !c.querySelector('.fx'); }).map(function (c) { return c.querySelector('b').textContent; });
    S = keepFx; current = keepTab; renderPanel();
    var bag = L.newState(0, 321); Object.keys(L.GEAR).forEach(function (id) { bag.gear[id] = 1; }); bag.sun = 100; bag.boia = 1; bag.oculos = 1; bag.bossWins = 2; bag.run.medal = 1; bag.run.spray = 1; bag.run.fan = 1; S = bag; current = 'mochila'; renderPanel();
    [].slice.call($('panel').querySelectorAll('.item')).forEach(function (c) { if (!c.querySelector('.fx')) semChip.push(c.querySelector('b').textContent); });
    S = keepFx; current = keepTab; renderPanel();
    check('quanto ajuda: todo item tem etiqueta com o efeito', !semFx.length && cards.length > 5 && !semChip.length, 'sem texto: ' + semFx.join(' ') + ' · cartões sem etiqueta: ' + semChip.join(', '));
    var keepG = S, keepGt = current; S = L.newState(0, 330); S.level = 20; S.bossWins = 2; S.run.level = 50; S.run.byStage = { 7: 40, 12: 200, 13: 40 }; S.run.onTime = 3; current = 'role';
    var card = function (i) { L.setPhase(S, i); renderPanel(); var c = $('panel').querySelector('.goal'); return c ? c.textContent : ''; };
    var open8 = L.openPhases(S), c8 = card(8), c9 = card(9); S = keepG; current = keepGt; renderPanel();
    check('meta: o cartão mostra a meta e o progresso da fase em que você está', open8 === 10 && /cumprida/.test(c8) && /nível 13/.test(c8) && /Ir para a Fase 10/.test(c8) && /Meta desta fase/.test(c9) && /trem/.test(c9) && /3 de 300/.test(c9) && /faltam 297/.test(c9) && !/Ir para/.test(c9), c8 + ' || ' + c9);
    // Geral do Maracanã (owner, 3 Dec): three phases spread out, Seu Geraldo, boss Butico.
    (function () {
      var pos = [17, 18, 19].map(function (id) { return L.PHASES.findIndex(function (p) { return p.area === 1 && p.sub === id; }); });
      check('Geral: três fases espalhadas na trilha, nunca em sequência', pos.join(',') === '13,18,26', pos.join(','));
      var far = L.newState(0, 400); far.bossWins = 3; far.level = 60; far.run.level = 130; far.run.bossWins = 100; far.run.onTime = 500; far.run.byStage = { 7: 100, 10: 600, 11: 2000, 12: 300, 13: 200, 14: 500, 15: 1500, 16: 400 }; far.run.topWins = 5; far.feitas = 20;
      delete far.run.mk1; delete far.run.mk2; delete far.run.mk3; L.migrate(far);
      check('Geral: quem já estava lá na frente não perde fase nenhuma', far.run.mk1 === 1 && far.run.mk2 === 1 && far.run.mk3 === 1 && far.feitas === 24 && L.openPhases(far) === 31 && L.valid(far) === null, 'feitas ' + far.feitas + ', abertas ' + L.openPhases(far));
      var top = L.newState(0, 401); top.level = 20; top.bossWins = 81; top.run.level = 31; top.run.bossWins = 52; top.run.onTime = 300; top.run.byStage = { 0: 135, 1: 330, 2: 864, 7: 30, 8: 297, 12: 30 }; top.run.pg = 0; top.run.sa1 = 1; top.run.sa2 = 1; top.feitas = 8;
      delete top.run.mk1; delete top.run.mk2; delete top.run.mk3; L.migrate(top);
      var at = L.openPhases(top); top.run.level = 40; var after = L.openPhases(top);
      check('Geral: o jogador mais avançado continua na fase 12, a próxima é o Saara e a Rampa é a 14', at === 12 && after === 13 && L.phaseName(12) === 'Saara · Coleção A Madame e o Malandro' && L.phaseName(13) === 'Maracanã · A Rampa' && top.feitas === 8 && top.run.mk1 === 0 && L.valid(top) === null, 'abertas ' + at + ' -> ' + after);
      function geral(id, boss) {
        var c = L.newState(0, 410 + id); c.feitas = 35; c.bossWins = 2; c.level = 60; c.run.level = 90; c.run.shoes = 4; L.setArea(c, 1); L.setStage(c, id); c.pique = 1e9;
        var ev = { gentil: 0, runBoss: 0, runBossWin: 0, granizo: 0 }, loot = '';
        for (var k = 0; k < 3 * 3600; k++) { L.tick(c); c.events.forEach(function (e) { if (ev[e.kind] != null) ev[e.kind]++; }); c.events = []; if (/Geraldo|Butico/.test(c.lastLoot)) loot = c.lastLoot; }
        c.pique = L.PIQUE_MAX; return { ev: ev, loot: loot, wins: c.run.byStage[id] || 0, ok: L.valid(c) };
      }
      var g = [17, 18, 19].map(function (id) { return geral(id); });
      check('Geral: joga as três, o Butico aparece, para pra ser gentil e pode ser vencido', g.every(function (x) { return x.wins > 50 && x.ev.runBoss > 0 && x.ev.runBossWin > 0 && x.ev.gentil > 0 && x.loot && x.ok === null; }) && g[1].ev.granizo > 50, g.map(function (x) { return x.wins + ' vitórias, ' + x.ev.runBossWin + '/' + x.ev.runBoss + ' Butico, ' + x.ev.gentil + ' gentilezas, ' + x.ev.granizo + ' pancadas, ' + (x.loot ? 'texto ok' : 'sem texto') + ', ' + x.ok; }).join(' · '));
      var keepS = S, keepC = current; S = L.newState(0, 420); S.feitas = 35; S.bossWins = 2; S.level = 60; S.run.level = 60; L.setArea(S, 1); L.setStage(S, 17); current = 'role';
      $('tvLine').textContent = '-'; tv('fork'); var quiet = $('tvLine').textContent === '-'; tv('escape'); var own = /Geraldo/.test($('tvLine').textContent); renderHud(); renderPanel();
      var hud = $('lvlTxt').textContent + ' | ' + $('hpLbl').textContent + ' | ' + $('panel').textContent;
      current = 'loja'; renderPanel(); var loja = /Dinheiro na Meia/.test($('panel').textContent);
      S = keepS; current = keepC; renderHud(); renderPanel();
      var why = [quiet, own, /Geraldino/.test(hud), /Está a/.test(hud), /Seu Geraldo corre/.test(hud), loja];
      check('Geral: textos são do Seu Geraldo, nada de Rosângela ou bolsa', why.indexOf(false) < 0, why.join(' ') + ' ' + hud.slice(0, 60));
    })();
    // ritmo: a player on the frontier phase, buying what he can, walks the whole path; no phase is instant or endless
    (function () {
      var T = [10, 20, 10, 60, 90, 45, 120, 150, 180, 210, 225, 240, 245, 285, 285, 270, 300, 330, 315, 360, 300, 375, 300, 390, 300, 420, 400, 450, 480, 510, 540, 270, 330, 380, 540], c = L.newState(0, 44), mins = [], bad = []; // phase 3 target 45 -> 10 min: Bancária nível 3 (owner, 18 Dec)
      var buys = ['buyCord', 'buyAbada', 'buyToalha', 'buyOculos', 'buyShoes', 'buyMedalha', 'buySpray', 'buyLeque', 'buyBoia'];
      for (var i = 0; i < L.SP.rioPhases; i++) {
        if (!L.setPhase(c, i)) { bad.push('fase ' + (i + 1) + ' fechada'); break; }
        var t = 0;
        while (!L.goalMet(c, i) && t < 30 * 3600) {
          c.pique = 400; c.hunting = true; L.tick(c); c.events.length = 0; t++;
          if (t % 60 === 0) { if (c.kioskStock) { c.grana += c.kioskStock; c.kioskStock = 0; } L.upgradeKiosk(c); buys.forEach(function (b) { L[b](c); }); Object.keys(L.GEAR).forEach(function (id) { L.buyGear(c, id); }); if (c.mates < 5) L.buyMates(c, 5); }
        }
        var m = Math.round(t / 60); mins.push(m);
        if (m < T[i] * 0.5 || m > T[i] * 1.8) bad.push('fase ' + (i + 1) + ': ' + m + 'min (alvo ' + T[i] + ')');
      }
      var total = mins.reduce(function (x, y) { return x + y; }, 0);
      check('ritmo: cada fase dura perto do alvo (10 min a 9 h)', mins.length === 35 && !bad.length && total > 70 * 60 && total < 165 * 60, mins.join(' ') + ' min · total ' + Math.round(total / 60) + 'h' + (bad.length ? ' | ' + bad.join('; ') : ''));
      var old = L.newState(0, 45); delete old.run.sa1; delete old.run.sa2; delete old.run.sa3; delete old.run.sa4; delete old.ritmo; delete old.feitas; old.level = 31; old.bossWins = 3; old.run.level = 20; old.run.byStage = { 7: 40, 12: 30 }; L.migrate(old);
      var nova = L.newState(0, 46); nova.level = 31; nova.bossWins = 3; nova.run.level = 20; nova.run.byStage = { 7: 40, 12: 30 };
      check('ritmo: save antigo não perde fase já cumprida', old.feitas === 9 && old.ritmo === 2 && L.openPhases(old) >= 10 && L.openPhases(old) >= L.openPhases(nova) && L.valid(old) === null, 'feitas ' + old.feitas + ', abertas ' + L.openPhases(old));
      var pq = L.newState(0, 47); pq.level = 10; pq.grana = 3000; L.bizOpen(pq, 'mate'); var keepS = S; S = pq;
      S.grana = 100; var noUp = !canUp('mate'); S.grana = 1e6; var yes = canUp('mate') && canUp('quiosque') && upCount() === 2; var keepT = current, keepSel = bizSel; current = 'quiosque'; bizSel = ''; renderPanel();
      var shown = $('panel').querySelectorAll('.lote-up').length === 2 && !!$('panel').querySelector('.praca-up');
      S = keepS; current = keepT; bizSel = keepSel; renderPanel();
      check('praça: alerta quando há grana para melhorar', noUp && yes && shown);
    })();
    var itq = L.newState(0, 106); itq.grana = 1e6; var itEarly = L.buyGear(itq, 'grau'); itq.bossWins = 1; var itLose = L.loseAt(itq), itOk = L.buyGear(itq, 'grau') && !L.buyGear(itq, 'grau');
    check('itens de corrida: só com o Centro aberto; óculos de grau dá +8 m; megafone chama o povo só quando comprado', !itEarly && itOk && L.loseAt(itq) === itLose + 8 && L.valid(itq) === null && cr0.povo === 0 && corrida('megafone').povo > 20);
    var gOld = L.newState(0, 99); delete gOld.gear; L.migrate(gOld);
    check('tralhas: old saves get an empty gear bag', !!gOld.gear && !L.has(gOld, 'canga') && L.valid(gOld) === null);
    var dq = L.newState(0, 90); dq.level = 10; dq.kioskLevel = 3; dq.bossWins = 1;
    var d1 = L.dailyStart(dq, '2026-12-02'), gAfter1 = dq.grana, again = L.dailyStart(dq, '2026-12-02');
    check('daily: the first visit of a day pays the streak and draws 3 different tasks, once', !!d1 && d1.streak === 1 && d1.grana === L.streakReward(dq, 1) && gAfter1 === d1.grana && again === null && dq.daily.tasks.length === 3 && Object.keys(dq.daily.tasks.reduce(function (o, t) { o[t.id] = 1; return o; }, {})).length === 3 && L.valid(dq) === null, dq.daily.tasks.map(function (t) { return t.id; }).join(', '));
    var noClaim = L.claimMission(dq, 0) === 0 && L.claimChest(dq) === null;
    dq.kills += 500; dq.bestiary['pombo-brigao'] = 500; dq.totalGrana += 1e6; dq.collects += 1; dq.dishCount += 1; dq.run.escapes += 500; dq.bossWins += 1;
    var g0d = dq.grana, c0 = L.claimMission(dq, 0), c0b = L.claimMission(dq, 0), c1 = L.claimMission(dq, 1), chestEarly = L.claimChest(dq), c2 = L.claimMission(dq, 2);
    var pqd = (dq.pique = 100), mt0 = dq.mates, chd = L.claimChest(dq), chd2 = L.claimChest(dq);
    check('daily: tasks pay once when complete, the chest opens once after all three', noClaim && c0 === L.missionReward(dq) && c0b === 0 && c1 > 0 && chestEarly === null && c2 > 0 && !!chd && chd.grana === 2 * L.missionReward(dq) && dq.mates === mt0 + 2 && dq.pique === pqd + 60 && chd2 === null && dq.grana === g0d + c0 + c1 + c2 + chd.grana && !L.dailyClaimable(dq) && L.valid(dq) === null);
    var d2 = L.dailyStart(dq, '2026-12-03'), back = L.dailyStart(dq, '2026-12-01'), d5 = L.dailyStart(dq, '2026-12-05');
    check('daily: streak 1 -> 2 on the next day, a clock set back gives nothing, a missed day restarts at 1', d2.streak === 2 && d2.grana === L.streakReward(dq, 2) && back === null && d5.streak === 1 && dq.streak.best === 2);
    var dw = L.newState(0, 91), wk = null; dw.pique = 10;
    for (var dd = 1; dd <= 7; dd++) wk = L.dailyStart(dw, '2026-12-0' + dd);
    check('daily: the 7th day in a row gives 3 Mate Tigrão and a full pique', wk.streak === 7 && wk.week && dw.mates === 5 + 3 && dw.pique === L.PIQUE_MAX);
    var dn0 = L.newState(0, 92); L.dailyStart(dn0, '2026-12-02');
    check('daily: a new player gets only tasks they can do', dn0.daily.tasks.length === 3 && dn0.daily.tasks.every(function (t) { return ['kills', 'pombo', 'grana', 'collect'].indexOf(t.id) >= 0; }), dn0.daily.tasks.map(function (t) { return t.id; }).join(', '));
    var dOld = L.newState(0, 93); delete dOld.daily; delete dOld.streak; delete dOld.collects; delete dOld.dishCount; L.migrate(dOld);
    check('daily: old saves get empty missions and streak', dOld.daily.tasks.length === 0 && dOld.streak.n === 0 && dOld.collects === 0 && L.valid(dOld) === null && !!L.dailyStart(dOld, '2026-12-02'));
    var bq = L.newState(0, 94); bq.grana = 1e6;
    var bLow = L.buyBicho(bq, '2026-12-02', 0, 1); bq.level = 5;
    var bCost = L.bichoCost(bq), bWin = L.bichoDrawn('2026-12-02', 777), bPoor = (bq.grana = bCost - 1, L.buyBicho(bq, '2026-12-02', bWin, 777)); bq.grana = 1e6;
    var bBad = L.buyBicho(bq, '2026-12-02', 8, 777), bOk = L.buyBicho(bq, '2026-12-02', bWin, 777), bTwice = L.buyBicho(bq, '2026-12-02', 1, 5), bSame = L.bichoResolve(bq, '2026-12-02'), bTot = bq.totalGrana;
    check('bicho: needs level 3 and the grana, one ticket a day, no result on the same day', !bLow && !bPoor && !bBad && bOk && !bTwice && bSame === null && bq.grana === 1e6 - bCost && L.valid(bq) === null, 'ticket ' + bCost);
    var bRes = L.bichoResolve(bq, '2026-12-03'), bRes2 = L.bichoResolve(bq, '2026-12-03');
    check('bicho: the right animal pays 6x on the next day, once, outside totalGrana', !!bRes && bRes.prize === bCost * 6 && bRes2 === null && bq.grana === 1e6 + bCost * 5 && bq.totalGrana === bTot && bq.bicho === null && L.valid(bq) === null);
    var bGo = L.buyBicho(bq, '2026-12-03', (L.bichoDrawn('2026-12-03', 9) + 1) % 8, 9), bG1 = bq.grana, bLose = L.bichoResolve(bq, '2026-12-06');
    check('bicho: the wrong animal pays nothing; a new ticket is allowed the day after buying', bGo && bLose.prize === 0 && bq.grana === bG1 && L.bichoCan(bq, '2026-12-06') && !L.bichoCan(bq, '2026-12-03'));
    var bCnt = [0, 0, 0, 0, 0, 0, 0, 0]; for (var bs = 0; bs < 8000; bs++) bCnt[L.bichoDrawn('2026-12-0' + (1 + bs % 9), bs * 7919 + 13)] += 1;
    check('bicho: over 8,000 draws each animal comes out about 1 in 8', Math.min.apply(null, bCnt) > 880 && Math.max.apply(null, bCnt) < 1120, bCnt.join(' '));
    var bOld = L.newState(0, 95); delete bOld.bicho; delete bOld.bichoLast; L.migrate(bOld);
    check('bicho: old saves get no ticket', bOld.bicho === null && bOld.bichoLast === null && L.valid(bOld) === null);
    var aq = L.newState(0, 96); aq.level = 10; var aPer = L.altinhaPer(aq), aG0 = aq.grana;
    var a1 = L.altinhaClaim(aq, '2026-12-02', 12), a2 = L.altinhaClaim(aq, '2026-12-02', 500), aZero = L.altinhaClaim(aq, '2026-12-02', 0), a3 = L.altinhaClaim(aq, '2026-12-02', 3), a4 = L.altinhaClaim(aq, '2026-12-02', 20);
    check('altinha: pays per touch up to 50, 3 paid rounds a day, a round with no touch does not count, the record is kept', a1.grana === 12 * aPer && a1.record && a2.grana === 50 * aPer && aZero.grana === 0 && a3.grana === 3 * aPer && !a3.record && a4.grana === 0 && L.altinhaLeft(aq, '2026-12-02') === 0 && aq.altinha.best === 500 && aq.grana === aG0 + 65 * aPer && L.valid(aq) === null, 'per touch ' + aPer);
    var z0 = altZone(0), z40 = altZone(40), z99 = altZone(99), zm = (z0.top + z0.bot) / 2;
    check('altinha v2: judge (zone edges, na mosca in the middle), the zone and mosca band shrink to 40 points and stay inside', altJudge(z0.top - 1, 0) === 'miss' && altJudge(z0.top, 0) === 'ok' && altJudge(z0.bot, 0) === 'ok' && altJudge(z0.bot + 1, 0) === 'miss' && altJudge(zm, 0) === 'mosca' && altJudge(zm + z0.half + 1, 0) === 'ok' && altJudge(NaN, 0) === 'miss' && z40.top > z0.top && z40.half < z0.half && z99.top === z40.top && zm - z0.half > z0.top && (z40.top + z40.bot) / 2 - z40.half > z40.top, z0.top + '..' + z0.bot + ' -> ' + z40.top);
    check('altinha v2: points: touch 1, na mosca 2, every 3rd na mosca in a row is a chapéu (3), furou 0', altPoints('ok', 0) === 1 && altPoints('mosca', 1) === 2 && altPoints('mosca', 2) === 2 && altPoints('mosca', 3) === 3 && altPoints('mosca', 6) === 3 && altPoints('miss', 0) === 0 && ALT.pipaAt < ALT.ventoAt && ALT.ventoAt < ALT.saveAt);
    var aOld = L.newState(0, 97); delete aOld.altinha; L.migrate(aOld);
    check('altinha: 3 more the next day, none when the clock goes back, bad numbers pay nothing, old saves migrate', L.altinhaLeft(aq, '2026-12-03') === 3 && L.altinhaLeft(aq, '2026-12-01') === 0 && L.altinhaClaim(aq, '2026-12-03', NaN).grana === 0 && L.altinhaClaim(aq, '2026-12-03', -5).grana === 0 && aOld.altinha.n === 0 && L.valid(aOld) === null);
    var cqS = L.newState(0, 98); L.dailyStart(cqS, '2026-12-02'); cqS.daily.tasks = [{ id: 'grana', need: 100, base: cqS.totalGrana, done: false }];
    var cqNo = L.claimConq(cqS, 'estreia'); cqS.kills = 10; var cqG0 = cqS.grana, cqYes = L.claimConq(cqS, 'estreia'), cqTwice = L.claimConq(cqS, 'estreia');
    check('conquistas: not before the condition, pays the fixed prize once, does not finish the grana mission', cqNo === 0 && cqYes === 200 && cqTwice === 0 && cqS.grana === cqG0 + 200 && L.conqDone(cqS, 'estreia') && L.missionHave(cqS, cqS.daily.tasks[0]) === 0 && L.conqClaimable(cqS) === 0 && L.valid(cqS) === null);
    var cqB = L.newState(0, 99); cqB.level = 5; cqB.grana = 1e6; L.buyBicho(cqB, '2026-12-02', L.bichoDrawn('2026-12-02', 4), 4); L.bichoResolve(cqB, '2026-12-03');
    var cpS = L.newState(0, 120); cpS.kills = 5; cpS.level = 9;
    var cpA = L.CONQ.filter(function (c) { return c.id === 'estreia'; })[0], cpNext = L.conqNext(cpS);
    check('conquistas UX: progress is a share 0..1 and the closest unfinished one is picked', Math.abs(L.conqProgress(cpS, cpA) - 0.5) < 1e-9 && L.conqProgress(cpS, L.CONQ.filter(function (c) { return c.id === 'milhao'; })[0]) < 0.01 && !!cpNext && cpNext.id === 'nivel10' && L.conqNext(L.newState(0, 121)).id !== undefined);
    cpS.kills = 150; cpS.level = 10; var cpG0 = cpS.grana, cpAll = L.claimAllConq(cpS), cpAgain = L.claimAllConq(cpS);
    check('conquistas UX: claim-all pays every ready one once (estreia, cem, nivel10), then nothing', cpAll.items.length === 3 && cpAll.grana === 200 + 1500 + 2000 && cpS.grana === cpG0 + 3700 && cpAgain.items.length === 0 && cpAgain.grana === 0 && L.conqClaimable(cpS) === 0 && L.conqNext(cpS).id !== 'estreia' && L.valid(cpS) === null);
    var evA = L.eventActive('2026-12-28'), evB = L.eventActive('2027-01-02'), evC = L.eventActive('2027-01-03'), evD = L.eventActive('2027-02-05'), evE = L.eventActive('2027-02-10'), evF = L.eventActive('2027-02-11');
    check('eventos: Réveillon 26/12 a 2/1 e Carnaval 2027 (sex 5/2 a qua 10/2) pelas datas', !!evA && evA.id === 'reveillon' && evA.key === 'reveillon-2026' && !!evB && evB.key === 'reveillon-2026' && evB.left === 1 && evC === null && !!evD && evD.id === 'carnaval' && !!evE && evE.left === 1 && evF === null && L.eventActive('2026-12-25') === null && L.eventNext('2026-12-02').id === 'reveillon' && L.eventNext('2026-12-02').in === 24 && L.eventNext('2027-01-05').id === 'carnaval');
    var evS = L.newState(0, 130); evS.level = 20; evS.kills = 50; L.evEnter(evS, '2026-12-27'); var evK = evS.kills;
    evS.kills = evK + 199; var evG1 = L.evGoals(evS, evA).filter(function (g) { return g.id === 'kills'; })[0];
    check('eventos: as metas contam a partir da primeira abertura na janela (199 de 200 ainda não pega)', evG1.have === 199 && !evG1.ready && L.evClaim(evS, '2026-12-27', 'kills') === 0 && L.evReady(evS, '2026-12-27') === 0);
    evS.kills = evK + 400; evS.dishCount = (evS.dishCount || 0) + 3; evS.bossWins += 1;
    var evG0 = evS.grana, evP1 = L.evClaim(evS, '2026-12-27', 'kills'), evP1b = L.evClaim(evS, '2026-12-27', 'kills'), evP2 = L.evClaim(evS, '2026-12-27', 'pratos'), evT0 = L.evTrophies(evS).length, evP3 = L.evClaim(evS, '2026-12-27', 'boss');
    check('eventos: cada meta paga uma vez (nível 20: 9.500; Arrastão em dobro) e a última leva o Troféu (+3x)', evP1 === 9500 && evP1b === 0 && evP2 === 9500 && evT0 === 0 && evP3 === 19000 + 28500 && evS.grana === evG0 + 9500 + 9500 + 19000 + 28500 && L.evTrophies(evS).length === 1 && L.evTrophies(evS)[0].id === 'reveillon' && L.valid(evS) === null);
    var evX = L.newState(0, 131); L.evEnter(evX, '2027-01-02'); evX.kills += 500;
    check('eventos: fora da janela não paga, e o Troféu e o histórico continuam (3 de janeiro)', L.evClaim(evX, '2027-01-03', 'kills') === 0 && L.evReady(evX, '2027-01-03') === 0 && L.evEnter(evX, '2027-01-03') === null && Object.keys(evX.ev).length === 1 && L.valid(evX) === null && L.evGoals(evX, L.eventActive('2027-01-02')).filter(function (g) { return g.ready; }).length === 1);
    var evY = L.newState(0, 132); L.evEnter(evY, '2027-02-06'); var evYg = L.evGoals(evY, L.eventActive('2027-02-06')).map(function (g) { return g.id; });
    var evOld = L.newState(0, 133); delete evOld.ev; L.migrate(evOld);
    check('eventos: Carnaval esconde a meta das bolsas até o Centro abrir; save antigo migra', evYg.join() === 'kills,pedidos' && L.valid(evOld) === null && typeof evOld.ev === 'object');
    function nrun(sid, seed) { var c = L.newState(0, seed); c.feitas = 35; c.bossWins = 2; c.level = 60; c.run.bossWins = 10; c.run.level = 90; c.run.shoes = 4; c.run.byStage = { 7: 100, 10: 600, 11: 2000, 12: 300, 13: 200, 14: 500, 15: 1500, 16: 400, 17: 5000, 18: 5000, 19: 5000, 20: 5000 }; c.run.onTime = 25; L.setArea(c, 1); c.pique = 1e9; if (L.STAGES[sid].sp) { c.run.byStage[28] = 5000; toSP(c, sid); return c.run.stage === sid ? c : null; } if (!L.setStage(c, sid)) return null; return c; }
    var np7 = nrun(7, 140), np8 = nrun(8, 141), np9 = nrun(9, 142);
    check('áreas novas: Lapa, Central e Estúdio ficam como fases 5, 10 e 31 e só abrem em cadeia', L.SP.rioPhases === 35 && L.phaseName(4) === 'Lapa · Escadaria Colorida' && L.phaseName(9) === 'Central do Brasil · Trem das 18h' && L.phaseName(30) === 'Estúdio da Rede Bolha · Ao Vivo' && L.phaseName(34) === 'Corcovado · O Último Rolê' && L.PHASES[3].area === 0 && L.PHASES[6].sub === 1 && !!np7 && !!np8 && !!np9 && (function () { var lk = L.newState(0, 143); lk.bossWins = 2; lk.level = 60; lk.run.bossWins = 10; lk.run.level = 60; return L.openPhases(lk) === 5 && L.setStage(lk, 7) && !L.setStage(lk, 8) && !L.setStage(lk, 1); })());
    var sf0 = L.stairsFactor(np7, L.STAGES[7]); np7.gear.garrafa = 1; var sf1 = L.stairsFactor(np7, L.STAGES[7]);
    check('Lapa: a garrafinha dá +12% de fôlego nos degraus e o fôlego tem teto de 92%', Math.abs(sf1 - sf0 - 0.12) < 1e-9 || sf1 === 0.92);
    var gk = L.newState(0, 144); gk.grana = 1e9; gk.bossWins = 2; gk.level = 60; var gkNo = L.buyGear(gk, 'garrafa'); gk.run.level = 60; gk.run.bossWins = 10; var gkYes = L.buyGear(gk, 'garrafa');
    check('Garrafinha d\'Água só vende com a fase 5 (Lapa) aberta', !gkNo && gkYes && L.has(gk, 'garrafa'));
    // Karaokê v2 (owner, 2 Dec): a song of 40 s, the crowd's mood moves with random events
    var kz = L.STAGES[10].karaoke;
    function kEnd(mood, combo) { var c = nrun(10, 160); c.run.mood = mood; c.run.combo = combo; c.run.t = kz.song - 1; c.rng = 999; L.tick(c); var ph = c.run.phase, st0 = c.run.stun; var g0 = c.grana, lv = c.run.level; for (var q = 0; q < 6 && c.run.phase === 'return'; q++) L.tick(c); return { phase: ph, stun: st0, pay: c.grana - g0, songs: (c.run.byStage[10] || 0) - 600, caught: c.run.caught }; }
    var kHi = kEnd(100, 0), kMid = kEnd(50, 0), kLo = kEnd(0, 0), kCombo = kEnd(50, kz.comboFrom);
    check('Karaokê: plateia boa paga cachê maior, acima de 15% a música conta e abaixo ela é vaiada', kHi.phase === 'return' && kHi.pay > kMid.pay * 1.3 && kMid.pay > 0 && kLo.phase === 'chase' && kLo.stun === kz.stunSec && kLo.pay === 0 && kLo.caught === 1 && kMid.songs === 1 && Math.abs(kCombo.pay / kMid.pay - (1 + kz.comboBonus)) < 0.02, 'hi ' + kHi.pay + ' mid ' + kMid.pay + ' combo ' + kCombo.pay);
    var kc = nrun(10, 161), kSeen = { pedido: [0, 0], vez: [0, 0], drink: [0, 0], chopp: [0, 0], galera: [0, 0] }, kSongs = 0;
    for (var kt = 0; kt < 3600; kt++) { L.tick(kc); kc.events.forEach(function (e) { if (e.kind === 'kev') kSeen[e.extra.k][e.extra.ok ? 1 : 0]++; if (e.kind === 'escape') kSongs++; }); kc.events = []; }
    check('Karaokê: pedido de música, vez furada, fila do drink e opinião da galera acontecem, com acertos e erros', Object.keys(kSeen).every(function (k) { return k === 'drink' ? kSeen[k][0] + kSeen[k][1] > 20 : kSeen[k][0] > 5 && kSeen[k][1] > 2; }) && kSongs > 20, JSON.stringify(kSeen) + ' songs ' + kSongs);
    var kd = nrun(10, 165), kLost = 0, kDrop = 0, kNeg = false; kd.grana = 5; kd.pique = L.PIQUE_MAX;
    for (var kt2 = 0; kt2 < 3600; kt2++) { L.tick(kd); kd.events.forEach(function (e) { if (e.kind === 'kev' && e.extra.k === 'chopp' && !e.extra.ok) { kDrop++; kLost += e.extra.lost; } }); if (kd.grana < 0) kNeg = true; kd.events = []; }
    check('Karaokê: ela derruba o chopp da mesa às vezes e paga outro (perde grana, nunca fica negativa)', kSeen.chopp[0] > 2 && kSeen.chopp[1] > 2 && kDrop > 0 && kLost > 0 && !kNeg && L.valid(kd) === null, 'quedas ' + kDrop + ' perdeu ' + kLost + ' neg ' + kNeg + ' valid ' + L.valid(kd));
    var kLow = nrun(10, 162), kHigh = nrun(10, 162); kLow.run.level = 10; kHigh.run.level = 150; var kw = { lo: 0, hi: 0 };
    [kLow, kHigh].forEach(function (c, ix) { for (var k2 = 0; k2 < 2400; k2++) { L.tick(c); c.events.forEach(function (e) { if (e.kind === 'kev' && e.extra.k !== 'drink' && e.extra.ok) kw[ix ? 'hi' : 'lo']++; }); c.events = []; } });
    check('Karaokê: quanto maior o nível da bancária, mais pedidos e duetos dão certo', kw.hi > kw.lo, kw.lo + ' vs ' + kw.hi);
    check('Karaokê: save sem mood migra e valida; fase 16 da trilha entre o Toró de Verão e a Sexta à Noite; sem chefe nem ladrão', (function () { var o = nrun(10, 163); delete o.run.mood; L.migrate(o); o.pique = L.PIQUE_MAX; return o.run.mood === 0 && L.valid(o) === null; })() && L.phaseName(15) === 'Lapa · Karaokê' && L.PHASES[11].sub === 2 && L.PHASES[16].sub === 3 && L.PHASES[15].goal === 'stageBags' && (function () { var z = nrun(10, 164); z.run.meter = 25; z.run.stun = 1; L.tick(z); return z.run.chaser === 'plateia'; })());
    // Boteco (owner, 2 Dec): the waiter's tray
    function bRun(tray) { var c = nrun(11, 170); c.run.chaser = 'caloteiro'; c.run.phase = 'return'; c.run.ret = 1; c.run.tray = tray; c.rng = 1010; var g0 = c.grana; L.tick(c); return { pay: c.grana - g0, tray: c.run.tray }; }
    var b6 = bRun(6), b3 = bRun(3), b0 = bRun(0), bj = L.STAGES[11].bandeja;
    check('Boteco: a bandeja cheia paga o prêmio inteiro e a vazia só metade', Math.abs(b0.pay / b6.pay - bj.min) < 0.02 && Math.abs(b3.pay / b6.pay - (bj.min + (1 - bj.min) * 3 / 6)) < 0.02);
    var bt = nrun(11, 171); var bFull = bt.run.tray === bj.max, bSpill = 0, bUpOk = true;
    for (var bq = 0; bq < 3000; bq++) { var t0 = bt.run.tray; bt.run.gap = 20; bt.run.phase = 'chase'; bt.run.stun = 0; bt.run.dist = Math.min(bt.run.dist, 80); L.tick(bt); if (bt.run.tray < t0) bSpill++; if (bt.run.tray > t0 && bt.run.phase === 'chase' && bt.run.dist > 0) { /* refilled only by a new run */ } bt.events = []; }
    check('Boteco: a bandeja começa cheia e cada tropeço derruba um chopp', bFull && bSpill === 6 && bt.run.tray === 0, 'spilled ' + bSpill);
    var bz = nrun(11, 174); bz.run.meter = 25; bz.run.stun = 1; L.tick(bz); var by = nrun(11, 175); by.run.stun = 1; L.tick(by);
    check('Boteco: o chefe é o Rei do Fiado, o ladrão comum é o Caloteiro, fase 20 da trilha', bz.run.chaser === 'rei-do-fiado' && by.run.chaser === 'caloteiro' && L.phaseName(19) === 'Leblon · Boteco do Jabuti' && L.PHASES[17].sub === 4 && L.PHASES[23].sub === 4);
    // Mercado do Saara (owner, 3 Dec): shopping lists instead of a thief
    function saara(id, seed, lvl) { var c = nrun(id, seed); if (c) { c.run.level = lvl; c.events = []; } return c; }
    var sa = saara(13, 180, 60), seen = { loja: 0, comprou: 0, compras: 0, ok: 0 };
    for (var ks = 0; ks < 600; ks++) { L.tick(sa); sa.events.forEach(function (e) { if (seen[e.kind] != null) seen[e.kind]++; if (e.kind === 'compras' && e.extra === 'ok') seen.ok++; }); sa.events = []; }
    sa.pique = L.PIQUE_MAX;
    check('Saara: ela passa nas 4 lojas, pechincha cada item, fecha a lista e conta pra meta', seen.compras >= 5 && seen.comprou >= 4 * seen.compras && seen.loja >= seen.comprou && seen.ok > 0 && (sa.run.byStage[13] || 0) === 200 + seen.compras && L.valid(sa) === null, JSON.stringify(seen));
    function shopPay(t) { var c = saara(13, 181, 30); c.run.door = 4; c.run.phase = 'return'; c.run.ret = 1; c.run.t = t; c.rng = 4242; var g0 = c.grana; L.tick(c); return c.grana - g0; }
    var sOk = shopPay(10), sLate = shopPay(L.STAGES[13].shop.limit + 5);
    check('Saara: depois de as portas descerem a lista paga a metade', sOk > 0 && Math.abs(sLate / sOk - 0.5) < 0.02, sOk + ' vs ' + sLate);
    var sb = saara(14, 182, 60); sb.run.meter = 25; sb.run.stun = 1; L.tick(sb);
    check('Saara: sem chefe nem ladrão; fases 6, 11, 13 e 22 do Caminho', sb.run.chaser === 'vendedor' && L.phaseName(5) === 'Saara · Aniversário da Dona Marlene' && L.phaseName(10) === 'Saara · Fantasia de Carnaval' && L.phaseName(21) === 'Saara · Presentes de Natal' && L.phaseName(12) === 'Saara · Coleção A Madame e o Malandro');
    var om = L.newState(0, 183); om.bossWins = 2; om.level = 22; om.run.level = 40; om.run.byStage = { 7: 40, 12: 200 }; om.run.onTime = 3; om.run.pg = 0; om.ritmo = 2; om.feitas = 8; delete om.run.mk1; delete om.run.mk2; delete om.run.mk3; delete om.run.sa1; delete om.run.sa2; delete om.run.sa3; delete om.run.sa4; L.migrate(om);
    var om0 = L.newState(0, 184); om0.ritmo = 2; delete om0.run.sa1; delete om0.run.sa2; delete om0.run.sa3; delete om0.run.sa4; delete om0.run.mk1; delete om0.run.mk2; delete om0.run.mk3; L.migrate(om0);
    check('Saara: save antigo não perde fase (ganha a loja que já passou); save no começo precisa jogar o Saara', om.run.sa1 === 1 && om.feitas === 9 && L.openPhases(om) === 10 && om0.run.sa1 === 0 && L.openPhases(om0) === 1 && L.valid(om) === null, 'feitas ' + om.feitas + ' abertas ' + L.openPhases(om));
    // Garimpo da coleção (owner, 3 Dec): same engine, five pieces, one run = one set
    var hu = saara(16, 186, 60), hs = { comprou: 0, compras: 0 }, pecas = 0;
    for (var kh = 0; kh < 900; kh++) { L.tick(hu); pecas = Math.max(pecas, hu.run.door || 0); hu.events.forEach(function (e) { if (hs[e.kind] != null) hs[e.kind]++; }); hu.events = []; }
    hu.pique = L.PIQUE_MAX;
    check('Coleção: 5 peças por rodada, a coleção completa conta pra meta; lupa e vitrine só valem nessa fase', pecas === 5 && hs.compras >= 5 && hs.comprou >= 5 * hs.compras && (hu.run.byStage[16] || 0) === 400 + hs.compras && L.GEAR.lupa.stage === 16 && L.GEAR.vitrine.stage === 16 && L.valid(hu) === null, JSON.stringify(hs));
    var rg = nrun(20, 300); rg.grana = 2e5; var semR = L.haggleChance(rg), b1 = L.buyGear(rg, 'olimpico'), com1 = L.haggleChance(rg), b2 = L.buyGear(rg, 'alozen'), com2 = L.haggleChance(rg), vestiu = L.vestir(rg, 'olimpico'), volta = L.haggleChance(rg), nao = L.vestir(rg, 'nicecorre'); rg.pique = L.PIQUE_MAX;
    check('Maromba: comprar veste, a melhor ajuda mais, trocar de roupa vale na hora, não veste o que não comprou', b1 && b2 && com1 > semR && com2 > com1 && vestiu && Math.abs(volta - com1) < 1e-9 && !nao && L.roupaDe(rg) === 'olimpico' && L.valid(rg) === null, [semR, com1, com2].join(' < '));
    function treino(roupa) { var c = nrun(20, 301); c.run.level = 60; if (roupa) { c.grana = 1e5; L.buyGear(c, roupa); } var g0 = c.grana; for (var k = 0; k < 3 * 3600; k++) { L.tick(c); c.events = []; } c.pique = L.PIQUE_MAX; return { g: c.grana - g0, n: c.run.byStage[20] - 5000, ok: L.valid(c) }; }
    var t0 = treino(''), t1 = treino('olimpico'), t3 = treino('alozen');
    check('Maromba: o circuito rende treinos e roupa melhor paga mais', t0.n > 0 && t1.g > t0.g && t3.g > t1.g && t3.ok === null, [t0.g, t1.g, t3.g].join(' < ') + ' · treinos ' + t0.n);
    var ac = nrun(20, 304); ac.grana = 2e5; var h0 = L.haggleChance(ac), lim0 = L.shopLimit(ac); ['toalhinha', 'galao', 'luvas', 'cronometro', 'cintao', 'fonao'].forEach(function (i) { L.buyGear(ac, i); });
    var h1 = L.haggleChance(ac), lim1 = L.shopLimit(ac), fora = nrun(16, 305); fora.grana = 2e5; var f0 = L.haggleChance(fora), fl0 = L.shopLimit(fora); L.buyGear(ac, 'olimpico'); fora.gear = JSON.parse(JSON.stringify(ac.gear)); ac.pique = fora.pique = L.PIQUE_MAX;
    check('Academia: os 6 acessórios compram, valem só no Leme e não tiram a roupa', Math.abs(h1 - h0 - 0.06) < 1e-9 && lim1 === lim0 + 6 && L.haggleChance(fora) === f0 && L.shopLimit(fora) === fl0 && L.roupaDe(ac) === 'olimpico' && L.valid(ac) === null, h0 + ' → ' + h1 + ' · sol ' + lim0 + ' → ' + lim1);
    var ci = nrun(20, 306), maior = 0; ci.run.level = 130; for (var kc = 0; kc < 600; kc++) { L.tick(ci); maior = Math.max(maior, ci.run.door || 0); ci.events = []; } ci.pique = L.PIQUE_MAX;
    check('Academia: o circuito passa pelos 6 aparelhos, cada um com plaquinha, e a meta é 375 treinos', L.STAGES[20].shop.items.length === 6 && maior === 6 && L.valid(ci) === null && /375 treinos/.test(JSON.stringify(L.PHASES[14])), 'aparelhos ' + maior);
    check('Maromba: fase 15, textos, jornal e roupas sem marca real', L.phaseName(14) === 'Leme · Maromba na Orla' && !!STAGE_INFO[20] && !!JORNAL.ouv20 && L.hasLine('stage20') && !/nike|adidas|olympikus|\balo yoga|apple|airpod|beats|garmin/i.test(STAGE_INFO[20] + ['olimpico', 'nicecorre', 'tresmarias', 'alozen', 'toalhinha', 'galao', 'luvas', 'cronometro', 'cintao', 'fonao'].map(function (i) { return L.GEAR[i].name + L.GEAR[i].txt; }).join(' ')));
    (function () { var keepS = S; S = L.newState(0, 311); S.abada = 3; var ab = heroSprite(); var okAb = !IMG['altinha-abada-3'] || (ab === IMG['altinha-abada-3'] && !heroGlassesDrawn(ab)); S.abada = 0; var okNo = heroSprite() === IMG.altinha; S = keepS;
      check('itens no personagem: abadá desenhado (óculos por cima), toalha no desmaio, itens da academia são equipamentos reais', okAb && okNo && GYM_WEAR.every(function (g) { return !!L.GEAR[g[0]]; }) && ICON_TOALHA.length === L.TOALHAS.length); })();
    var om = L.newState(0, 302); om.bossWins = 3; om.level = 60; om.run.level = 130; om.run.bossWins = 100; om.run.onTime = 500; om.run.byStage = { 7: 100, 10: 600, 11: 2000, 12: 300, 13: 200, 14: 500, 15: 1500, 16: 400, 17: 5000, 18: 5000, 19: 5000 }; delete om.run.ma1; delete om.run.roupa; L.migrate(om);
    var on = L.newState(0, 303); delete on.run.ma1; L.migrate(on);
    check('Maromba: save que já passou do ponto não volta atrás; o novo precisa treinar', om.run.ma1 === 1 && L.openPhases(om) === 31 && on.run.ma1 === 0 && L.valid(om) === null, om.run.ma1 + ' · ' + L.openPhases(om));
    check('Coleção: tem texto, jornal e antiquários com nome próprio (sem marca real)', !!STAGE_INFO[16] && !!JORNAL.ouv16 && L.STAGES[16].shop.stores.length === L.STAGES[16].shop.items.length && !/disney|lady|tramp|vagabundo/i.test(STAGE_INFO[16] + L.STAGES[16].name + JORNAL.ouv16.head.join(' ')));
    // Login and cloud save (owner, 2 Dec): the pure parts of cloud.js, no network
    var RC = window.RoleCloud;
    var hOk = RC && RC.parseHash('#access_token=abc&refresh_token=def&expires_in=3600&type=magiclink'), hNo = RC && RC.parseHash('#foo=1');
    var cFresh = JSON.stringify({ state: L.newState(0, 301), meta: {} });
    var cBigS = nrun(10, 302); cBigS.totalGrana = 5e6; cBigS.pique = L.PIQUE_MAX; var cBig = JSON.stringify({ state: cBigS, meta: {} });
    var cMidS = nrun(7, 303); cMidS.totalGrana = 2e6; cMidS.pique = L.PIQUE_MAX; var cMid = JSON.stringify({ state: cMidS, meta: {} });
    var cBadS = nrun(7, 304); cBadS.pique = 1e12; var cBad = JSON.stringify({ state: cBadS, meta: {} });
    check('login: lê o token na volta do link do e-mail e ignora hash sem token', !!hOk && hOk.access_token === 'abc' && hOk.refresh_token === 'def' && hOk.expires_at > Date.now() / 1000 + 3000 && hNo === null);
    check('login: resumo do save e decisão de sincronização (nuvem vazia envia, aparelho novo baixa, iguais ficam, diferentes perguntam)', !!RC && RC.summary(cBig).grana > RC.summary(cMid).grana && RC.summary(cBig).phases > 5 && RC.isFresh(RC.summary(cFresh)) && !RC.isFresh(RC.summary(cBig)) && RC.decide(cBig, null) === 'upload' && RC.decide(cFresh, { data: JSON.parse(cBig) }) === 'download' && RC.decide(cBig, { data: JSON.parse(cBig) }) === 'same' && RC.decide(cMid, { data: JSON.parse(cBig) }) === 'ask');
    (function () {
      function sv(ph, grana, lvl) { var x = nrun(ph, 305); x.totalGrana = grana; x.level = lvl; x.pique = L.PIQUE_MAX; return JSON.stringify({ state: x, meta: {} }); }
      function row(t) { return { data: JSON.parse(t), updated_at: 'x' }; }
      var a = sv(7, 1e6, 60), more = sv(7, 2e6, 61), mix = sv(7, 3e6, 59);
      check('nuvem: atrás em tudo baixa, à frente em tudo envia, misto pergunta, igual não faz nada', RC.syncPlan(a, row(more)) === 'download' && RC.syncPlan(more, row(a)) === 'upload' && RC.syncPlan(mix, row(more)) === 'ask' && RC.syncPlan(a, row(a)) === 'same' && RC.syncPlan(a, null) === 'upload' && RC.syncPlan(cFresh, row(a)) === 'download');
    })();
    check('login: save da nuvem só entra se passar na conferência do jogo (lixo, versão errada e números absurdos são recusados)', !!RC && RC.incomingOk(cBig) && !RC.incomingOk('lixo') && !RC.incomingOk(JSON.stringify({ state: { v: 2 } })) && !RC.incomingOk(cBad) && RC.summary('lixo') === null);
    check('login: Google fica fora dos navegadores de apps e aparece nos navegadores de verdade', ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Twitter for iPhone/10.60', 'Mozilla/5.0 (Linux; Android 14; SM-S911B; wv) AppleWebKit/537.36 Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148'].every(RC.inApp) && !['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1', 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'].some(RC.inApp));
    check('login: erros viram frases em português, inclusive a volta do Google', /não conferem/.test(RC.authError({ status: 400, code: 'invalid_credentials' })) && /já tem conta/.test(RC.authError({ status: 422, code: 'user_already_exists' })) && /Sem conexão/.test(RC.authError(new TypeError('Failed to fetch'))) && /Muitas/.test(RC.authError({ status: 429 })) && /cancelou/.test(RC.parseError('#error=access_denied&error_description=x')) && /não completou/.test(RC.parseError('?error=server_error&error_code=unexpected_failure')) && RC.parseError('?de=yt') === '' && RC.mailOk('a@b.co') && !RC.mailOk('a@b'));
    check('login: sem URL e chave no site.js o login fica desligado e o jogo segue igual', !!RC && RC.enabled === !!(window.ROLE_SITE.cloud && window.ROLE_SITE.cloud.url && window.ROLE_SITE.cloud.anonKey) && !!window.RoleBridge && typeof window.RoleBridge.snapshot === 'function');
    // Central: a late bag pays half
    function trainPay(t) { var c = nrun(8, 145); c.run.door = 1; c.run.chaser = 'trombadao'; c.run.phase = 'return'; c.run.ret = 1; c.run.t = t; c.rng = 777; var g0 = c.grana; L.tick(c); return { pay: c.grana - g0, on: c.run.onTime - 25 }; }
    var tOk = trainPay(5), tLate = trainPay(L.STAGES[8].train.limit + 5);
    check('Central: bolsa antes do apito paga cheio e conta, depois do apito paga metade e não conta', tOk.on === 1 && tLate.on === 0 && Math.abs(tLate.pay * 2 - tOk.pay) <= 2);
    // Estúdio: audience multiplies, the top counts and resets, being caught drops it
    function liveRun(aud) { var c = nrun(9, 146); c.run.chaser = 'trombadao'; c.run.phase = 'return'; c.run.ret = 1; c.run.aud = aud; c.rng = 888; var g0 = c.grana; L.tick(c); return { pay: c.grana - g0, top: c.run.topWins, aud: c.run.aud }; }
    var l0 = liveRun(0), l100 = liveRun(100), l50 = liveRun(50);
    check('Estúdio: a audiência multiplica o prêmio (até o dobro) e o topo vira recorde e volta a 60', Math.abs(l100.pay / l0.pay - 2) < 0.02 && Math.abs(l50.pay / l0.pay - 1.5) < 0.02 && l100.top === 1 && l100.aud === 60 && l0.top === 0 && (function () { var v = nrun(9, 147); v.pique = L.PIQUE_MAX; return L.valid(v) === null; })());
    function bossNext(sid, seed) { var c = nrun(sid, seed); c.run.meter = L.RUN.bossEvery; c.run.chaser = 'trombadao'; c.run.phase = 'return'; c.run.ret = 1; c.rng = 4242; L.tick(c); return c; }
    var bs7 = bossNext(7, 150), bs8 = bossNext(8, 151), bs9 = bossNext(9, 152), bsR = bossNext(0, 153);
    check('chefes: cada área nova tem o seu (Rei do Flanelão, SuperDemora, Diretor Corta-Já) e as antigas seguem com o Rei do Ouvidor', bs7.run.chaser === 'rei-flanelao' && bs8.run.chaser === 'superdemora' && bs9.run.chaser === 'diretor' && bsR.run.chaser === 'rei-ouvidor' && L.CHASERS['rei-flanelao'].boss && L.CHASERS.diretor.boss);
    var bw = nrun(7, 154); bw.run.chaser = 'rei-flanelao'; bw.run.meter = 25; bw.run.phase = 'return'; bw.run.ret = 1; var bw0 = bw.run.bossWins; L.tick(bw);
    var bw2 = nrun(0, 155); bw2.run.chaser = 'rei-ouvidor'; bw2.run.meter = 25; bw2.run.phase = 'return'; bw2.run.ret = 1; var bw20 = bw2.run.bossWins; L.tick(bw2);
    check('chefes: vencer um chefe de área conta em byBoss e não mexe nos Reis do Ouvidor; o Rei do Ouvidor segue contando', bw.run.bossWins === bw0 && bw.run.byBoss['rei-flanelao'] === 1 && bw2.run.bossWins === bw20 + 1 && L.conqProgress(bw, L.CONQ.filter(function (c) { return c.id === 'chefes'; })[0]) > 0.3);
    var tiredT = (function (ch) { var c = nrun(7, 156); c.run.chaser = ch; c.run.dist = 160; c.run.gap = 20; c.rng = 99; L.tick(c); return c.run.gap; });
    check('chefes: o Rei do Flanelão perde o fôlego na escada (o ladrão comum não)', tiredT('rei-flanelao') < tiredT('trombadao'));
    var tb = nrun(8, 157); tb.run.chaser = 'superdemora';
    check('chefes: o SuperDemora atrasa o trem em 15 segundos', L.trainLimit(tb) === L.STAGES[8].train.limit + 15 && (tb.run.chaser = 'trombadao', L.trainLimit(tb) === L.STAGES[8].train.limit));
    var cutN = 0, cutS = nrun(9, 158); cutS.run.chaser = 'diretor'; cutS.run.aud = 100; for (var cs2 = 0; cs2 < 600; cs2++) { cutS.run.gap = 20; cutS.run.phase = 'chase'; L.tick(cutS); cutS.events.forEach(function (e) { if (e.kind === 'corta') cutN++; }); cutS.events = []; cutS.run.stun = 0; }
    check('chefes: o Diretor grita "corta" e derruba a audiência', cutN > 3 && cutN < 60 && cutS.run.aud < 100, cutN + ' cortes');
    var oldRun = L.newState(0, 148); delete oldRun.run.t; delete oldRun.run.byStage; delete oldRun.run.onTime; L.migrate(oldRun);
    check('áreas novas: save antigo migra (contadores da corrida)', L.valid(oldRun) === null && oldRun.run.t === 0 && typeof oldRun.run.byStage === 'object' && oldRun.run.onTime === 0 && oldRun.run.topWins === 0);
    var cqOld = L.newState(0, 100); delete cqOld.conq; delete cqOld.bichoWins; L.migrate(cqOld);
    check('conquistas: a bicho win counts; all have a headline and a prize; unique ids; old saves migrate', cqB.bichoWins === 1 && L.conqReady(cqB, 'bicho') && L.CONQ.every(function (c) { return c.head && c.grana > 0 && c.need > 0 && isFinite(c.have(cqOld)); }) && Object.keys(L.CONQ.reduce(function (o, c) { o[c.id] = 1; return o; }, {})).length === L.CONQ.length && !!cqOld.conq && cqOld.bichoWins === 0 && L.valid(cqOld) === null, L.CONQ.length + ' conquistas');
    var pq = L.newState(0, 101); pq.level = 6; var pPay = L.pedidoPay(pq, 'gelo'), pG0 = pq.grana;
    var pBad = L.startPedido(pq, 'nada'), pGo = L.startPedido(pq, 'gelo'), pTwo = L.startPedido(pq, 'coco'), pEarly = L.collectPedido(pq);
    for (var pt = 0; pt < 899; pt++) L.tick(pq); var pAlmost = L.pedidoReady(pq), pGk = pq.grana; L.tick(pq);
    var pRdy = L.pedidoReady(pq), pGt = pq.grana, pCol = L.collectPedido(pq), pCol2 = L.collectPedido(pq);
    check('pedidos: one at a time, not early, ready after exactly 900 ticks, pays the price fixed at the start, once', !pBad && pGo && !pTwo && pEarly === null && !pAlmost && pRdy && !!pCol && pCol.grana === pPay && pq.grana === pGt + pPay && pCol2 === null && pq.pedido === null && pq.pedidos === 1 && L.valid(pq) === null, 'gelo pays ' + pPay);
    var ajq = L.newState(0, 107); ajq.level = 6; ajq.grana = 1e6; var ajBase = L.pedidoPay(ajq, 'gelo'), ajBaseS = L.pedidoSecs(ajq, 'gelo');
    L.buyGear(ajq, 'ajudante'); var ajPay = L.pedidoPay(ajq, 'gelo'), ajS = L.pedidoSecs(ajq, 'gelo');
    L.startPedido(ajq, 'gelo'); for (var ajt = 0; ajt < 599; ajt++) L.tick(ajq); var ajEarly = L.pedidoReady(ajq); L.tick(ajq);
    check('ajudante: Dona Marlene makes a gelo take 600 s (not 900) and pay 25% more; counts no tralha', ajBaseS === 900 && ajS === 600 && ajPay === Math.round(ajBase * 1.25) && !ajEarly && L.pedidoReady(ajq) && L.pedidoSecs(ajq, 'festa') === 9600 && L.CONQ.filter(function (c) { return c.id === 'tralhas'; })[0].have(ajq) === 0 && L.valid(ajq) === null, ajBase + ' -> ' + ajPay);
    var pf = L.newState(0, 102), pfM = pf.mates; L.startPedido(pf, 'festa'); pf.pedido.left = 0; var pfC = L.collectPedido(pf);
    var pOld = L.newState(0, 103); delete pOld.pedido; delete pOld.pedidos; L.migrate(pOld);
    check('pedidos: the festa also gives 1 Mate Tigrão; old saves migrate', pfC.mates === 1 && pf.mates === pfM + 1 && pOld.pedido === null && pOld.pedidos === 0 && L.valid(pOld) === null);
    var cdq = L.newState(0, 104); cdq.grana = 1e6; cdq.pique = 0; cdq.hunting = false;
    var cdOk = L.buyGear(cdq, 'cadeira') && !L.buyGear(cdq, 'cadeira') && cdq.grana === 1e6 - 7000;
    var cd0 = L.newState(0, 104); cd0.pique = 0; cd0.hunting = false;
    for (var cdt = 0; cdt < 240; cdt++) { L.tick(cdq); L.tick(cd0); }
    check('cadeira de praia: pique back 1.5x faster while resting (240 s: 3 min vs 2 min)', cdOk && cd0.pique === 2 && cdq.pique === 3 && L.valid(cdq) === null, cd0.pique + ' vs ' + cdq.pique);
    var gcq = L.newState(0, 105); gcq.grana = 1e6; gcq.level = 5; var gcEarly = L.buyGear(gcq, 'guarda');
    gcq.bossWins = 1; var gcOk = L.buyGear(gcq, 'guarda') && !L.buyGear(gcq, 'guarda') && L.ouvidorOpen(gcq);
    var stRain = L.STAGES[2], stDry = L.STAGES[0], gc0 = L.newState(0, 106);
    check('guarda-chuva: refused until the Centro opens, rain tripping x1.6 -> x1.18, dry days x1.1, nothing without it', !gcEarly && gcOk && Math.abs(L.tripMult(gcq, stRain) - 1.18) < 1e-9 && Math.abs(L.tripMult(gcq, stDry) - 1.1) < 1e-9 && L.tripMult(gc0, stRain) === 1.6 && L.tripMult(gc0, stDry) === 1 && L.valid(gcq) === null);
    var fa = L.newState(0, 110), fb = L.newState(0, 111), fc = L.newState(0, 112), now0 = Date.UTC(2026, 11, 2, 15, 0);
    fa.level = 12; fa.totalGrana = 54321; fb.level = 20; fb.totalGrana = 987654; fc.level = 20; fc.totalGrana = 5;
    var fNickBad = !L.setProfile(fa, 'ab', 'abcdef12') && !L.setProfile(fa, 'Fulano porra', 'abcdef12') && !L.nickOk('x!y');
    var fSet = L.setProfile(fa, 'Zé do Pandeiro', 'aaaa1111') && L.setProfile(fb, 'Maria-Rio', 'bbbb2222') && L.setProfile(fc, 'Tião_10', 'cccc3333');
    var codeB = L.profileCode(fb, now0), pB = L.parseCode(codeB), pBurl = L.parseCode('https://fofocadodia.com.br/role/?amigo=' + codeB);
    // Theatro, Sambódromo e Barca (owner, 5 Dec).
    (function () {
      function tres(id, gear) {
        var c = nrun(id, 600 + id); c.run.level = 62; if (gear) c.gear[gear] = 1; var ev = {}, maxBeat = 0, movedQuiet = 0;
        for (var k = 0; k < 3 * 3600; k++) { var d0 = c.run.dist; L.tick(c); if (id === 21 && L.operaQuiet(c) && c.run.phase === 'chase' && !c.run.stun && c.run.dist > d0 + 1e-9 && d0 > 0) movedQuiet++; maxBeat = Math.max(maxBeat, c.run.beat || 0); c.events.forEach(function (e) { var key = e.kind + (e.extra === 'her' || e.extra === 'him' ? ':' + e.extra : ''); ev[key] = (ev[key] || 0) + 1; }); c.events = []; }
        c.pique = L.PIQUE_MAX; return { ev: ev, wins: c.run.byStage[id] || 0, grana: c.totalGrana, maxBeat: maxBeat, moved: movedQuiet, ok: L.valid(c) };
      }
      var th = tres(21), sb = tres(22), ba = tres(23);
      out.push('INFO fases novas (3h, nível 62): Ópera ' + th.wins + ' bolsas ' + Math.round(th.grana / 3) + '/h · Samba ' + sb.wins + ' bolsas ' + Math.round(sb.grana / 3) + '/h · Barca ' + ba.wins + ' bolsas ' + Math.round(ba.grana / 3) + '/h · Boteco ' + Math.round(tres(11).grana / 3) + '/h · Natal ' + Math.round(tres(15).grana / 3) + '/h · Último capítulo ' + Math.round(tres(4).grana / 3) + '/h');
      check('Ópera: na pausa ninguém corre, e o "shhh" pega os dois', th.moved === 0 && th.ev.pausa > 100 && th.ev['shh:her'] > 20 && th.ev['shh:him'] > 20 && th.wins > 50 && th.ok === null, 'moveu ' + th.moved + ' pausas ' + th.ev.pausa);
      check('Samba: a sequência chega a 10 e às vezes atravessa', sb.maxBeat === 10 && sb.ev.atravessou > 20 && sb.wins > 50 && sb.ok === null, 'max ' + sb.maxBeat);
      check('Barca: as ondas derrubam os dois', ba.ev.onda > 500 && ba.ev['balanco:her'] > 20 && ba.ev['balanco:him'] > 100 && ba.wins > 50 && ba.ok === null, 'ondas ' + ba.ev.onda);
      var thM = tres(21, 'meiafeltro'), sbT = tres(22, 'tamborim'), baA = tres(23, 'antienjoo');
      check('fases novas: os itens ajudam na própria fase', thM.wins > th.wins && sbT.grana > sb.grana && baA.wins > ba.wins, th.wins + '->' + thM.wins + ' · ' + sb.grana + '->' + sbT.grana + ' · ' + ba.wins + '->' + baA.wins);
      check('fases novas: ordem do caminho, textos, jornal e chefes próprios', L.phaseName(20) === 'Cinelândia · Noite de Ópera' && L.phaseName(22) === 'Sambódromo · Dia de Desfile' && L.phaseName(24) === 'Praça XV · Barca para Niterói' && L.phaseName(31) === 'Biblioteca Nacional · Chuva de Livros' && L.phaseName(34) === 'Corcovado · O Último Rolê' && L.PHASES.length === 150 && [21, 22, 23, 24, 25, 26, 27].every(function (id) { return !!STAGE_INFO[id] && !!JORNAL['ouv' + id] && L.hasLine('stage' + id) && L.hasLine('runBoss' + id) && L.hasLine('runBossWin' + id) && !!L.CHASERS[L.STAGES[id].boss]; }), L.phaseName(20));
      var velho = L.newState(0, 640); velho.bossWins = 3; velho.level = 60; velho.run.level = 130; velho.feitas = 27; velho.ritmo = 2; delete velho.run.th1; delete velho.run.sb1; delete velho.run.ba1; L.migrate(velho);
      var novo = L.newState(0, 641); delete novo.run.th1; delete novo.run.sb1; delete novo.run.ba1; novo.ritmo = 2; L.migrate(novo);
      check('fases novas: save antigo no fim do caminho não volta atrás; o novo precisa jogar', velho.run.th1 === 1 && velho.run.sb1 === 1 && velho.run.ba1 === 1 && velho.feitas === 30 && L.openPhases(velho) === 31 && novo.run.th1 === 0 && L.valid(velho) === null, 'feitas ' + velho.feitas + ' abertas ' + L.openPhases(velho));
    })();
    (function () { // the three phases draw every state (loud/pause, combo, wave, return, boss) with and without the pictures
      var keepS = S, keepF = JSON.stringify(F3), err = '', drawn = 0;
      [21, 22, 23, 24, 25, 26, 27, 28, 29].forEach(function (id) {
        S = L.newState(0, 700 + id); S.feitas = 35; S.bossWins = 2; S.level = 60; S.run.level = 62; L.setArea(S, 1); L.setStage(S, id); if (L.STAGES[id].sp) { S.run.byStage = { 28: 5000 }; toSP(S, id); if (S.run.stage !== id) err = 'fase ' + id + ' fechada'; }
        [0, 1].forEach(function (owned) { if (owned) Object.keys(L.GEAR).forEach(function (g) { S.gear[g] = 1; });
        [['chase', 0, 0], ['chase', 15, 0], ['chase', 0, 1], ['return', 0, 0]].forEach(function (c) {
          try { S.run.phase = c[0]; S.run.clock = c[1]; S.run.beat = c[2] * 10; if (c[2]) { S.run.chaser = L.STAGES[id].boss; f3Mark('wave'); f3Mark('balHer'); f3Mark('balHim'); f3Mark('shhHer'); f3Mark('miss'); f3Mark('hail'); f3Mark('pedHer'); f3Mark('pedHim'); }
            drawStageBack(1234); drawRun(1234); drawF3(2640, 250, 520, !!c[2]); drawn++; } catch (e) { err = id + ' ' + owned + ' ' + c.join('/') + ': ' + e.message; }
        }); });
      });
      S = keepS; var k = JSON.parse(keepF); Object.keys(k).forEach(function (n) { F3[n] = k[n]; });
      check('fases novas: animações desenham todos os momentos sem erro', !err && drawn === 72 && f3Tilt(0) === 0, err || drawn + ' quadros');
      // texts of each place: restaurant and doormen only at Hora do Almoço
      var REST = /restaurante|porteiro|almoço/i, bad = [], ids = [1, 2, 3, 4, 5, 6, 7, 9, 12, 21, 22, 23, 24, 25, 26, 27, 28, 29];
      ids.forEach(function (id) {
        var st = L.STAGES[id], sc = L.scene(id), txt = [sc.de, sc.fim, sc.volta, sc.pegou, sc.retry, sc.solto, STAGE_INFO[id]];
        ['stage' + id, st.boss ? 'runBoss' + id : 'runBoss', st.boss ? 'runBossWin' + id : 'runBossWin', 'alert', 'escape', 'porteiros', 'grab', 'caught', 'forkLeft', 'forkRight', 'garcom', 'spray', 'runLevel'].forEach(function (k) {
          var key = L.lineKey(k, id); [0, 0.3, 0.6, 0.99].forEach(function (x) { txt.push(L.line(key, x)); });
        });
        if (L.scene(id) === L.scene(0)) txt.push('restaurante (sem cena própria)');
        txt.forEach(function (x) { if (REST.test(x)) bad.push(id + ': ' + x); });
      });
      check('textos por fase: restaurante e porteiros só na Hora do Almoço', !bad.length, bad.slice(0, 3).join(' | '));
      check('textos por fase: a Hora do Almoço mantém o restaurante e os porteiros', /restaurante/i.test(L.line(L.lineKey('alert', 0), 0.9)) && /porteiros/i.test(L.line(L.lineKey('porteiros', 0), 0)) && L.scene(0).de === 'Restaurante');
      var loot = [];
      ids.forEach(function (id) {
        var g = nrun(id, 400 + id); g.run.chaser = 'trombadao'; g.run.phase = 'chase'; g.run.gap = 0.1; g.run.stun = 0; g.run.dist = 1;
        for (var n = 0; n < 400; n++) { L.tick(g); if (REST.test(g.lastLoot)) { loot.push(id + ': ' + g.lastLoot); break; } }
      });
      check('textos por fase: avisos de grana das outras fases sem restaurante', !loot.length, loot.slice(0, 2).join(' | '));
    })();
    check('amigos: nickname cleaned (accents out), code round trip keeps every number, link works', fNickBad && fSet && fa.profile.nick === 'Ze_do_Pandeiro' && !!pB && pB.nick === 'Maria-Rio' && pB.level === 20 && pB.grana === 987654 && pB.pid === 'bbbb2222' && pB.phase === L.openPhases(fb) && pB.t === Math.floor(now0 / 60000) && !!pBurl && pBurl.pid === 'bbbb2222', codeB);
    var tampered = codeB.replace('.' + (20).toString(36) + '.', '.' + (21).toString(36) + '.');
    check('amigos: an edited or cut code is refused', tampered !== codeB && L.parseCode(tampered) === null && L.parseCode(codeB.slice(0, -2)) === null && L.parseCode('') === null && L.parseCode('ROLE1.a.b') === null && L.parseCode(null) === null);
    var fr1 = L.addFriend(fa, codeB), frSelf = L.addFriend(fa, L.profileCode(fa, now0)), frBad = L.addFriend(fa, 'oi'), fr2 = L.addFriend(fa, L.profileCode(fc, now0));
    fb.level = 21; var fNew = L.addFriend(fa, L.profileCode(fb, now0 + 3600000)), fOld = L.addFriend(fa, codeB);
    check('amigos: add, own code and bad text refused, a newer code updates, an older one does not', fr1.ok && !frSelf.ok && frSelf.why === 'self' && !frBad.ok && fr2.ok && fNew.ok && fNew.updated && fa.friends.bbbb2222.level === 21 && fOld.ok && !fOld.updated && fa.friends.bbbb2222.level === 21 && Object.keys(fa.friends).length === 2 && L.valid(fa) === null);
    var rk = L.ranking(fa, 'level', now0), rkG = L.ranking(fa, 'grana', now0);
    check('ranking: best first, equal values share the rank, tie broken by level, you appear in it', rk.length === 3 && rk[0].nick === 'Maria-Rio' && rk[0].rank === 1 && rk[1].nick === 'Tiao_10' && rk[1].rank === 2 && rk[2].me && rk[2].rank === 3 && rkG[0].nick === 'Maria-Rio' && rkG[1].me && L.ranking(fa, 'nada', now0).length === 3);
    var fFull = L.newState(0, 113); L.setProfile(fFull, 'Cheio', 'ffff0000');
    for (var fi = 0; fi < 50; fi++) { var fx = L.newState(0, 200 + fi); L.setProfile(fx, 'Amigo' + fi, 'p' + (1000000 + fi)); L.addFriend(fFull, L.profileCode(fx, now0)); }
    var fOver = L.newState(0, 114); L.setProfile(fOver, 'Excesso', 'eeee9999');
    var fCount50 = Object.keys(fFull.friends).length, fFullRes = L.addFriend(fFull, L.profileCode(fOver, now0)), fRem = L.removeFriend(fFull, 'eeee9999') === false && L.removeFriend(fFull, 'p1000000') === true;
    var fOld2 = L.newState(0, 115); delete fOld2.profile; delete fOld2.friends; L.migrate(fOld2);
    check('amigos: at most 50, removing works, old saves get an empty profile', fCount50 === 50 && !fFullRes.ok && fFullRes.why === 'full' && Object.keys(fFull.friends).length === 49 && fRem && fOld2.profile.nick === '' && Object.keys(fOld2.friends).length === 0 && L.profileCode(fOld2, now0) === null && L.valid(fOld2) === null);
    (function () {
      var keepS = S, keepT = current, keepSel = bizSel, keepMsg = bizMsg;
      S = L.newState(0, 107); S.feitas = 9; S.grana = 1e6; L.bizOpen(S, 'mate'); S.biz.mate.stock = 500; S.kioskStock = 300;
      current = 'quiosque'; bizSel = ''; bizMsg = ''; renderPanel();
      var pn = $('panel'), lots = pn.querySelectorAll('.lote').length, coins = pn.querySelectorAll('.lote-coin').length, locked = pn.querySelectorAll('.lote.fechado').length, sale = pn.querySelectorAll('.lote.venda').length;
      check('praça: 18 barracas, balão no mate e no quiosque, à venda e fechadas', lots === 18 && coins === 2 && sale === 6 && locked === 10 && !pn.querySelector('.biz'), lots + ' lotes, ' + coins + ' caixas, ' + sale + ' à venda, ' + locked + ' fechadas');
      var g0 = S.grana, got = pracaAll(); renderPanel();
      check('praça: Recolher tudo junta o quiosque e os negócios', got && S.grana === g0 + 800 && !pn.querySelector('.lote-coin'), '+' + (S.grana - g0));
      bizSel = 'mate'; renderPanel(); var one = !!pn.querySelector('[data-act="bz-up-mate"]') && !!pn.querySelector('[data-act="lot-"]');
      bizSel = 'quiosque'; renderPanel();
      check('praça: abrir uma barraca mostra o negócio com "Voltar à praça"', one && !!pn.querySelector('[data-act="kiosk-up"]') && !!pn.querySelector('[data-act="lot-"]'));
      check('gringo: o jogo aparece no quiosque do Tião', !!pn.querySelector('[data-act="act-gringo"]'));
      S = keepS; current = keepT; bizSel = keepSel; bizMsg = keepMsg; fx.length = 0; renderPanel();
    })();
    var curTab = current; current = 'turma'; renderPanel();
    check('Turma has an invite button; the bestiary says "1 derrotado" in the singular', !!$('panel').querySelector('[data-act="share"]') && !/\b1 derrotados/.test($('panel').innerText));
    current = curTab; renderPanel();
    var adEl = document.querySelector('.ad-slot'), tabsEl = $('tabs');
    check('banner space sits below the tab bar, away from the game, our own banner while the ad is off', !!adEl && !!tabsEl && !!(tabsEl.compareDocumentPosition(adEl) & Node.DOCUMENT_POSITION_FOLLOWING) && !$('panel').contains(adEl) && (!!adEl.querySelector('.ad-house') || !!(SITE.ad && SITE.ad.on)));
    var bz = L.newState(0, 501); bz.grana = 1e9;
    var bzLocked = !L.bizOpen(bz, 'mate'); bz.feitas = 30;
    var bzOpened = L.bizOpen(bz, 'mate') && !L.bizOpen(bz, 'mate') && bz.grana === 1e9 - 2000 && L.bizRate(bz, 'mate') === 170;
    var sal = L.newState(0, 505); sal.grana = 1e9; sal.feitas = 10; var salEarly = L.bizOpen(sal, 'salao'); sal.feitas = 11;
    check('negocios: unlock by Caminho phase, not player level; salão on phase 12, all seventeen before phase 32', !salEarly && L.bizOpen(sal, 'salao') && sal.level === 1 && L.BIZ.filter(function (d) { return !d.sp; }).every(function (d, i, a) { return d.fase <= 31 && (i === 0 || (d.fase > a[i - 1].fase && d.open > a[i - 1].open)); }));
    check('negocios: each one pays for itself in 12 to 24 hours at level 1', L.BIZ.filter(function (d) { return !d.sp; }).every(function (d) { var h = d.open / d.base; return h > 11 && h <= 24.1; }), L.BIZ.map(function (d) { return Math.round(d.open / d.base) + 'h'; }).join(' '));
    check('negocios: locked at the start, opens once, 17 Rio businesses including the rifa and the farinha', bzLocked && bzOpened && L.BIZ.filter(function (d) { return !d.sp; }).length === 17 && !!L.BIZ.filter(function (d) { return d.id === 'rifa'; })[0] && !!L.BIZ.filter(function (d) { return d.id === 'farinha'; })[0] && L.valid(bz) === null);
    var bzG = bz.grana; for (var bzi = 0; bzi < 36000; bzi++) L.tick(bz);
    var bzFull = L.bizGet(bz, 'mate').stock, bzGot = L.bizCollect(bz, 'mate');
    check('negocios: sells on its own up to 8h and is collected once', bzFull === 1360 && bzGot === 1360 && L.bizCollect(bz, 'mate') === 0, 'stock ' + bzFull);
    var bzUp = 0; while (L.bizUpgrade(bz, 'mate')) bzUp++;
    var bzHired = L.bizHire(bz, 'mate'), bzG2 = bz.grana, bzT = bz.totalGrana; L.bizGet(bz, 'mate').acc = 0; for (var bzj = 0; bzj < 3600; bzj++) L.tick(bz);
    check('negocios: up to level 10; the manager collects alone and keeps 10%', bzUp === 9 && L.bizRate(bz, 'mate') === 1700 && bzHired && bz.totalGrana - bzT >= 1529 && L.bizGet(bz, 'mate').stock === 0, 'hour ' + (bz.totalGrana - bzT));
    var be = L.newState(0, 502); be.feitas = 30; be.grana = 1e6; L.bizOpen(be, 'camelo');
    var beNone = L.bizChoose(be, 'camelo', 'a') === null; for (var bek = 0; bek < L.BIZ_EVENT_SECS * 3; bek++) L.tick(be);
    var beOne = L.bizEvents(be) === 1, beG = be.grana, beA = L.bizChoose(be, 'camelo', 'a');
    check('negocios: one event waits at a time; the safe choice always pays', beNone && beOne && beA.win && beA.grana === 400 && be.grana === beG + 400 && L.bizEvents(be) === 0);
    var beWin = 0, beLose = 0, beOk = true;
    for (var ber = 0; ber < 200; ber++) { var bb = L.bizGet(be, 'camelo'); bb.ev = 1; bb.stock = 1000; var res = L.bizChoose(be, 'camelo', 'b'); if (res.win) { beWin++; beOk = beOk && res.grana === 2400 && bb.stock === 1000; } else { beLose++; beOk = beOk && bb.stock === 500; } }
    check('negocios: the risky choice wins big or loses half the register', beOk && beWin > 80 && beLose > 60 && L.valid(be) === null, beWin + ' x ' + beLose);
    var bo1 = L.newState(0, 503); bo1.feitas = 30; bo1.grana = 1e7; L.bizOpen(bo1, 'mate'); L.bizOpen(bo1, 'rifa');
    var bo2 = JSON.parse(JSON.stringify(bo1)); L.catchUp(bo1, 7200 * 1000); for (var bom = 0; bom < 7200; bom++) L.tick(bo2);
    var oldB = L.newState(0, 504); delete oldB.biz; L.migrate(oldB);
    (function () {
      var m = function (lvl, picks) { var s = L.newState(0, 506); s.feitas = 30; s.grana = 1e9; L.bizOpen(s, 'mate'); s.biz.mate.lvl = lvl; (picks || []).forEach(function (p, i) { if (p) L.bizDecide(s, 'mate', i, p); }); return s; };
      var early = m(2), at3 = m(3), g3 = at3.grana;
      check('decisões: locked below level 3, free the first time, same pick refused, reform costs half the opening', !L.bizDecide(early, 'mate', 0, 1) && L.bizDecPending(early, 'mate') === 0 && L.bizDecPending(at3, 'mate') === 1 && L.bizDecide(at3, 'mate', 0, 1) && at3.grana === g3 && !L.bizDecide(at3, 'mate', 0, 1) && !L.bizDecide(at3, 'mate', 1, 1) && L.bizDecide(at3, 'mate', 0, 2) && at3.grana === g3 - 1000);
      var pop = m(3, [1]), chic = m(3, [2]);
      for (var i = 0; i < 20 * 3600; i++) { L.tick(pop); L.tick(chic); }
      check('decisões: popular keeps 16h; chique earns 30% more, keeps 4h, sells half with a perrengue waiting', pop.biz.mate.stock === 510 * 16 && L.bizRate(chic, 'mate') === 663 && chic.biz.mate.stock === 663 * 4 && chic.biz.mate.ev === 1 && L.bizNow(chic, 'mate') === 331.5 && L.bizNow(pop, 'mate') === 510, pop.biz.mate.stock + ' / ' + chic.biz.mate.stock);
      var fam = m(6, [0, 1]), pro = m(6, [0, 2]);
      check('decisões: família halves the manager price and takes 5%; profissional earns 20% more and takes 25%', L.bizMgrCost('mate', fam) === 2000 && L.bizCut(fam, 'mate') === 0.05 && L.bizMgrCost('mate', pro) === 4000 && L.bizCut(pro, 'mate') === 0.25 && L.bizRate(pro, 'mate') === 1224);
      var trad = m(9, [0, 0, 1]), bold = m(9, [0, 0, 2]);
      for (var j = 0; j < 3600; j++) { L.tick(trad); L.tick(bold); }
      check('decisões: tradicional earns 15% more with a perrengue every 4h; ousado gets one every hour', L.bizRate(trad, 'mate') === 1760 && !trad.biz.mate.ev && bold.biz.mate.ev === 1);
      var man = m(9, [1, 1, 2]); L.bizHire(man, 'mate'); var loss = 0, held = true;
      for (var k = 0; k < 60 && !loss; k++) { man.biz.mate.ev = 1; var before = man.grana, r = L.bizChoose(man, 'mate', 'b'); if (!r.win) { loss = before - man.grana; held = r.grana === -loss; } }
      check('decisões: with a manager a failed risk costs half an hour of sales', loss === Math.round(L.bizRate(man, 'mate') / 2) && held, loss);
      var a = m(9, [2, 2, 1]), b2 = JSON.parse(JSON.stringify(a)); L.catchUp(a, 7200 * 1000); for (var n = 0; n < 7200; n++) L.tick(b2);
      var old = m(9), bad = m(9); delete old.biz.mate.d; bad.biz.mate.d = [3, 0, 0];
      check('decisões: offline equals live; a business without them behaves as before; a bad value is refused', JSON.stringify(a.biz) === JSON.stringify(b2.biz) && L.valid(a) === null && L.valid(old) === null && L.bizRate(old, 'mate') === 1530 && L.bizCapH(old, 'mate') === 8 && L.bizCut(old, 'mate') === 0.1 && L.valid(bad) === 'biz.mate');
      check('decisões: every business has its own six choices', L.BIZ.every(function (d) { var n = L.BIZ_DEC_NAMES[d.id]; return n && n.length === 3 && n.every(function (p) { return p.length === 2 && p[0] && p[1]; }); }));
      var keepS = S, keepT = current, keepSel = bizSel, keepMsg = bizMsg;
      S = m(3); current = 'quiosque'; bizSel = ''; bizMsg = ''; renderPanel();
      var tag = !!$('panel').querySelector('.lote-up.decide');
      bizSel = 'mate'; renderPanel(); var opts = $('panel').querySelectorAll('[data-act^="bz-dec-mate-0"]').length;
      var did = bizAct('bz-dec-mate-01'); renderPanel();
      check('decisões: the plaza asks, the page offers two paths and the click decides', tag && opts === 2 && did && S.biz.mate.d[0] === 1 && /✓/.test($('panel').querySelector('.biz-dec').textContent) && $('panel').querySelectorAll('[data-act^="bz-dec-mate-0"]').length === 1);
      S = keepS; current = keepT; bizSel = keepSel; bizMsg = keepMsg; fx.length = 0; renderPanel();
    })();
    (function () {
      var keepH = S.hunting; S.hunting = false; renderHud(); var off = $('btnRole').classList.contains('paused');
      S.hunting = true; renderHud();
      check('botão pausar: troca o ícone e mantém o texto como nome', off && !$('btnRole').classList.contains('paused') && $('btnRole').textContent.length > 0);
      S.hunting = keepH; renderHud();
    })();
    check('negocios: offline equals live; old saves get none and stay valid', JSON.stringify(bo1.biz) === JSON.stringify(bo2.biz) && bo1.rng === bo2.rng && Math.abs(L.bizStockTotal(bo1) - 24340) <= 2 && !!oldB.biz && L.valid(oldB) === null, 'stock ' + L.bizStockTotal(bo1));
    check('every kiosk dish has an effect and a joke', L.KIOSK_MENU.every(function (m) { return L.DISH_FX[m.id] && L.DISH_FX[m.id].txt; }));
    var ko = L.newState(0, 70); ko.grana = 1e6;
    var kOk = !L.orderDish(ko, 'chopp'); ko.kioskLevel = 17;
    kOk = kOk && L.orderDish(ko, 'chopp') && ko.snack === 'chopp' && ko.snackLeft === L.SNACK_SECS && L.orderDish(ko, 'moqueca') && ko.snack === 'moqueca';
    check('dishes: locked until on the menu, one at a time (new order replaces)', kOk && L.valid(ko) === null);
    var ka = L.newState(0, 71); ka.level = 10; ka.kioskLevel = 3; ka.grana = 1e6; var atk0 = L.heroAtk(ka); L.orderDish(ka, 'chopp');
    check('chopp: altinha 20% weaker', Math.abs(L.heroAtk(ka) / atk0 - 0.8) < 1e-9, Math.round(atk0) + ' -> ' + Math.round(L.heroAtk(ka)));
    var kb = L.newState(0, 75); kb.level = 10; kb.kioskLevel = 6; kb.grana = 1e6; var def0 = L.heroDef(kb), atkB0 = L.heroAtk(kb);
    var kbLocked = !L.orderDish(kb, 'bolinho-feijoada'); kb.kioskLevel = 7; L.orderDish(kb, 'bolinho-feijoada');
    check('bolinho de feijoada: on the menu at kiosk level 7, sturdier and stronger, but slower', kbLocked && kb.snack === 'bolinho-feijoada' && Math.abs(L.heroDef(kb) - def0 - 0.12) < 1e-9 && L.heroAtk(kb) > atkB0 && L.snackFx(kb).spd < 0, 'def ' + def0 + ' -> ' + L.heroDef(kb));
    for (var q4 = 0; q4 < L.SNACK_SECS; q4++) L.tick(ka);
    check('a dish lasts 1h of rolê', ka.snackLeft === 0 && Math.abs(L.heroAtk(ka) - L.heroAtk(Object.assign({}, ka, { snackLeft: 0 }))) < 1e-9);
    function choppChase(on) {
      var c = L.newState(0, 72); c.bossWins = 1; c.level = 40; c.kioskLevel = 3; c.grana = 1e6; c.run.level = 20; c.run.shoes = 2; L.setArea(c, 1); L.setStage(c, 2); c.pique = 1e9;
      var gar = 0, rets = [];
      for (var k = 0; k < 3 * 3600; k++) {
        if (on && c.snackLeft < 10) L.orderDish(c, 'chopp');
        var was = c.run.phase; L.tick(c);
        if (was === 'chase' && c.run.phase === 'return') rets.push(c.run.ret);
        c.events.forEach(function (e) { if (e.kind === 'garcom') gar++; }); c.events = [];
      }
      return { rate: c.run.escapes / Math.max(1, c.run.escapes + c.run.caught), gar: gar, ret: rets[0] };
    }
    var ch0 = choppChase(false), ch1 = choppChase(true);
    out.push('INFO chopp in the Ouvidor (Toró, 3h): bags ' + Math.round(100 * ch0.rate) + '% -> ' + Math.round(100 * ch1.rate) + '%, waiter trips ' + ch1.gar + ', back to the restaurant ' + ch0.ret + 's -> ' + ch1.ret + 's');
    check('chopp: the waiters help in the Ouvidor', ch1.gar > 0 && ch0.gar === 0 && ch1.rate > ch0.rate && ch1.ret === 3 && ch0.ret === L.RUN.returnSec);
    function pomboShare(dishId) {
      var b = L.newState(0, 73); b.level = 12; b.diff = 1; b.hp = 1e9; b.pique = 1e9; b.kioskLevel = 17; b.grana = 1e9; b.cord = 5;
      var n = 0, p = 0, burns = 0;
      for (var k = 0; k < 20000; k++) { if (dishId && b.snackLeft < 10) L.orderDish(b, dishId); var had = b.enemy; L.tick(b); if (!had && b.enemy) { n++; if (b.enemy.id === 'pombo-brigao') p++; } b.hp = 1e6; b.events = []; }
      return { share: p / Math.max(1, n), burns: b.burns || 0 };
    }
    var pb0 = pomboShare(null), pbB = pomboShare('batata'), pbC = pomboShare('coco');
    check('batata: pombos come for it', pbB.share > pb0.share * 1.8, Math.round(100 * pb0.share) + '% -> ' + Math.round(100 * pbB.share) + '%');
    check('água de coco: the sun burns no pique', pb0.burns > 0 && pbC.burns === 0, 'burns ' + pb0.burns + ' -> ' + pbC.burns);
    var os2 = L.newState(0, 74); delete os2.snack; delete os2.snackLeft; L.migrate(os2);
    check('old save gets an empty kiosk order', os2.snack === '' && os2.snackLeft === 0 && L.valid(os2) === null);

    // Kiosk menu: one new dish per upgrade, no repeats, chopp on the menu (sold to customers only).
    var km = L.newState(0, 33), kmOk = true, seenDish = {};
    for (var kl = 1; kl < 19; kl++) {
      var nx = L.nextKioskDish(km); km.grana = 1e12; L.upgradeKiosk(km);
      var menuNow = L.kioskMenu(km);
      if (nx && (menuNow[menuNow.length - 1].id !== nx.id || seenDish[nx.id])) kmOk = false;
      if (nx) seenDish[nx.id] = 1;
    }
    check('kiosk menu: one new dish per upgrade, ' + L.KIOSK_MENU.length + ' dishes, chopp included', kmOk && Object.keys(seenDish).length === L.KIOSK_MENU.length && seenDish.chopp === 1 && L.kioskMenu(L.newState(0, 34)).length === 0);

    var old = L.newState(T0, 5); delete old.run; delete old.area; L.migrate(old);
    check('old save migrates', old.area === 0 && L.valid(old) === null);
    var wk = L.newState(T0, 13), wbad = null; wk.bossWins = 1; wk.grana = 0; L.setArea(wk, 1);
    for (var dd = 0; dd < 7; dd++) [8, 13, 21].forEach(function (hr) {
      L.catchUp(wk, T0 + dd * 86400000 + hr * 3600000); wk.events = [];
      while (L.buyShoes(wk)) {} L.setHunting(wk, true); if (!wbad) wbad = L.valid(wk);
    });
    check('7 days in the Centro valid', wbad === null, wbad);
    out.push('INFO centro 7 days: run lvl ' + wk.run.level + ', shoes ' + wk.run.shoes + ', escapes ' + wk.run.escapes + ', caught ' + wk.run.caught + ', rei wins ' + wk.run.bossWins + ', grana ' + Math.round(wk.grana));

    // Summer villains appear only from their difficulty on.
    var pools = [{}, {}, {}];
    [0, 1, 2].forEach(function (dfi) {
      var pv = L.newState(0, 40 + dfi); pv.level = 20; pv.diff = dfi; pv.hp = 1e9; pv.pique = 1e9; pv.cord = 5; pv.abada = 4;
      for (var k = 0; k < 4000; k++) { L.tick(pv); if (pv.enemy) pools[dfi][pv.enemy.id] = 1; pv.hp = 1e6; pv.events = []; }
    });
    pools[3] = {};
    var pv3 = L.newState(0, 43); pv3.level = 25; pv3.diff = 3; pv3.hp = 1e9; pv3.pique = 1e9; pv3.cord = 5; pv3.abada = 4;
    for (var k3 = 0; k3 < 4000; k3++) { L.tick(pv3); if (pv3.enemy) pools[3][pv3.enemy.id] = 1; pv3.hp = 1e6; pv3.events = []; }
    check('Bandeira Vermelha has vala and ressaca', pools[3]['vala'] && pools[3]['ressaca'], Object.keys(pools[3]).length + ' kinds');
    check('Sinistro is back to normal (no vala/ressaca)', !pools[2]['vala'] && !pools[2]['ressaca'], Object.keys(pools[2]).join(', '));
    // Boia halves sea-villain damage: same seed, same fight, with and without it.
    function seaHit(boia) {
      var b = L.newState(0, 77); b.level = 25; b.diff = 3; b.boia = boia; b.hp = 1e6; b.pique = 1e9;
      var lost = 0, n = 0;
      b.autoMate = false;
      for (var k = 0; k < 20000 && n < 200; k++) { var had = b.enemy && L.ENEMIES[b.enemy.id].sea, before = b.hp; L.tick(b); if (had && b.enemy && b.hp < before && !b.events.some(function (e) { return e.kind === 'bola'; })) { lost += before - b.hp; n++; } b.hp = 1e6; b.events = []; }
      return lost / Math.max(1, n);
    }
    var noB = seaHit(0), yesB = seaHit(1);
    check('boia halves vala/ressaca damage', yesB > 0 && Math.abs(yesB / noB - 0.5) < 0.08, Math.round(noB) + ' -> ' + Math.round(yesB) + ' per hit');
    var bb = L.newState(0, 5); bb.grana = L.BOIA.cost; check('boia bought once', L.buyBoia(bb) && !L.buyBoia(bb) && bb.grana === 0);
    check('Tranquilo has no De Boa/Sinistro villains', !pools[0]['agua-viva'] && !pools[0]['vala'] && !pools[0]['ressaca'] && pools[0]['ladrao-canga'], Object.keys(pools[0]).join(', '));
    check('Réveillon à noite: sem Sol de Rachar nem Guarda-Sol, com Rojão e Cercadinho; de dia eles não aparecem', (function () { function pool(diff) { var c = L.newState(0, 900 + diff); c.level = 60; c.diff = diff; c.cord = 5; c.abada = 4; c.pique = 1e9; var seen = {}; for (var k = 0; k < 5000; k++) { c.hp = 1e6; L.tick(c); if (c.enemy) seen[c.enemy.id] = 1; c.events = []; } return seen; } var n = pool(5), dia = pool(6); return !n['sol-de-rachar'] && !n['guarda-sol'] && !!dia['guarda-sol'] && !!n.rojao && !!n.cercadinho && !!n.espumante && !!n['tio-selfie'] && !!n['sete-ondas'] && !dia.rojao && !dia.cercadinho && !dia.espumante && !dia['tio-selfie'] && !dia['sete-ondas'] && !!dia['sol-de-rachar']; })());
    check('De Boa adds água-viva and sol', pools[1]['agua-viva'] && pools[1]['sol-de-rachar'] && !pools[1]['vala']);
    check('no sagui anywhere', !L.ENEMIES['sagui-ladrao'] && !pools[0]['sagui-ladrao'] && !pools[2]['sagui-ladrao']);
    var oldS = L.newState(0, 3); oldS.enemy = { id: 'sagui-ladrao', hp: 5, maxHp: 5, atk: 1 }; L.migrate(oldS);
    check('old save fighting a sagui is fixed', oldS.enemy === null && L.valid(oldS) === null);

    // 4. 30 days, 3 check-ins a day, greedy shopping, every difficulty unlocked when possible.
    var d = L.newState(T0, 11), bad = null, tnow = T0, marks = [];
    d.run.level = 30; // the Centro side of the Rolê path is taken as done: these bots measure Copacabana only
    for (var day = 0; day < 30; day++) {
      [8, 13, 21].forEach(function (hr) {
        tnow = T0 + day * 86400000 + hr * 3600000;
        L.catchUp(d, tnow); d.events = [];
        L.collectKiosk(d);
        while (L.buyCord(d) || L.buyAbada(d) || L.buyToalha(d) || L.buyOculos(d) || (d.level >= 20 && L.buyBoia(d))) {}
        if (d.grana > L.kioskUpgradeCost(d) * 2) L.upgradeKiosk(d);
        if (d.mates < 5) L.buyMates(d, 5);
        var best = L.unlockedDiffs(d).slice(-1)[0].id; L.setDiff(d, best);
        L.setHunting(d, true);
        if (!bad) bad = L.valid(d);
      });
      if (day === 0 || day === 6 || day === 13) marks.push('day ' + (day + 1) + ': lvl ' + d.level + ', diff ' + d.diff + ', cord ' + d.cord + ', abada ' + d.abada + ', bosses ' + d.bossWins + ', faints ' + (d.faints || 0) + ', grana ' + Math.round(d.grana));
    }
    check('30 days valid', bad === null, bad);
    marks.forEach(function (m) { out.push('INFO ' + m); });
    out.push('INFO 30 days: level ' + d.level + ', cord ' + d.cord + ', abada ' + d.abada + ', kiosk ' + d.kioskLevel + ', bosses ' + d.bossWins + ', diff ' + d.diff + ', grana ' + Math.round(d.grana));

    // 5. A sensible player: drops one difficulty after more than 20 faints between check-ins, climbs back when calm.
    function smartBot(maxDiff) {
      var b = L.newState(T0, 11), cap = maxDiff, lastF = 0, mid = 0, onDiff = [0, 0, 0, 0];
      b.run.level = 30; b.run.byStage = { 7: 100, 10: 600, 11: 2000, 12: 300, 13: 200, 14: 500, 15: 1500, 16: 400, 17: 5000, 18: 5000, 19: 5000, 20: 5000 }; b.run.onTime = 25; // Centro and Lapa side of the path taken as done
      for (var dy = 0; dy < 30; dy++) {
        [8, 13, 21].forEach(function (hr) {
          L.catchUp(b, T0 + dy * 86400000 + hr * 3600000); b.events = [];
          L.collectKiosk(b);
          while (L.buyCord(b) || L.buyAbada(b) || L.buyToalha(b) || L.buyOculos(b) || (b.level >= 20 && L.buyBoia(b))) {}
          if (b.grana > L.kioskUpgradeCost(b) * 2) L.upgradeKiosk(b);
          if (b.mates < 5) L.buyMates(b, 5);
          var nf = (b.faints || 0) - lastF; lastF = b.faints || 0;
          if (nf > 20) cap = Math.max(0, b.diff - 1); else if (nf < 5) cap = Math.min(maxDiff, cap + 1);
          var u = L.unlockedDiffs(b).filter(function (x) { return x.id <= maxDiff; });
          L.setDiff(b, Math.min(u[u.length - 1].id, cap)); L.setHunting(b, true);
          onDiff[b.diff] += 1;
        });
        if (dy === 6) mid = b.bossWins;
      }
      return { lvl: b.level, bosses: b.bossWins, mid: mid, onDiff: onDiff, boia: b.boia };
    }
    var sb2 = smartBot(2), sb3 = smartBot(3);
    out.push('INFO smart bot Sinistro: level ' + sb2.lvl + ', bosses ' + sb2.mid + ' (day 7) -> ' + sb2.bosses + ', check-ins per diff ' + sb2.onDiff.join('/'));
    out.push('INFO smart bot Bandeira: level ' + sb3.lvl + ', bosses ' + sb3.mid + ' (day 7) -> ' + sb3.bosses + ', check-ins per diff ' + sb3.onDiff.join('/'));
    check('Sinistro keeps beating the Arrastão after day 7', sb2.bosses > sb2.mid * 2, sb2.mid + ' -> ' + sb2.bosses);
    check('Sinistro is playable most of the month', sb2.onDiff[2] >= 45, sb2.onDiff.join('/'));
    check('Bandeira Vermelha is playable with the boia', sb3.boia === 1 && sb3.onDiff[3] >= 20 && sb3.bosses > sb3.mid * 2, sb3.onDiff.join('/') + ' bosses ' + sb3.bosses);

    // São Paulo, step 1: the choice, the two wallets and old saves (hidden in the game until L.SP.on)
    check('SP: aberta a todos que completaram a fase 35 (dono, 9 dez)', L.SP.on === true && L.SP.rioPhases === 35);
    (function () {
      function done() { var c = L.newState(T0, 5); c.feitas = 35; c.grana = 1000; c.kioskStock = 500; c.biz = { mate: { lvl: 5, stock: 300, acc: 0, mgr: 0, t: 0, ev: 0 }, farinha: { lvl: 2, stock: 0, acc: 0, mgr: 1, t: 0, ev: 0 } }; c.hunting = false; return c; }
      var was = L.SP.on;
      L.SP.on = false; check('SP: hidden while the switch is off', !L.spReady(done()) && !L.spChoose(done(), 'holding'));
      L.SP.on = true;
      var early = done(); early.feitas = 34;
      check('SP: the choice only opens after phase 35', !L.spReady(early) && L.spReady(done()));
      var h = done(), hr = L.rioHourly(h), sv = L.saleValue(h);
      check('SP: the sale is 7 days of the holding', sv === Math.round(hr * 0.4 * 168), sv + ' from ' + hr + '/h');
      check('SP: holding keeps the tills in Rio and starts São Paulo at zero', L.spChoose(h, 'holding') && h.grana === 0 && L.spWallet(h, 'rio') === 1800 && h.biz.mate.stock === 0, h.grana + ' / ' + L.spWallet(h, 'rio'));
      check('SP: only one choice', !L.spReady(h) && !L.spChoose(h, 'venda'));
      for (var i = 0; i < 3600; i++) L.tick(h);
      check('SP: one hour of holding pays 40% into São Paulo and nothing into Rio', Math.abs(h.grana - hr * 0.4) <= 1 && L.spWallet(h, 'rio') === 1800 && h.biz.farinha.stock === 0, h.grana + ' of ' + hr);
      var g0 = h.grana; L.catchUp(h, h.lastTick + 48 * 3600000);
      check('SP: the holding pays the whole time away', Math.abs(h.grana - g0 - hr * 0.4 * 48) <= 2, String(h.grana - g0));
      var spg = h.grana;
      L.setPhase(h, 0);
      check('SP: going to a Rio phase brings back the Rio wallet', h.sp.city === 'rio' && h.grana === 1800 && L.spWallet(h, 'sp') === spg && L.spTravel(h, 'sp') && h.grana === spg);
      var vp = done(), vq = done(); vp.pedido = { id: 'festa', left: 900, grana: 5000 }; L.spChoose(vp, 'venda'); L.spChoose(vq, 'venda');
      check('SP: vender com pedido em andamento entrega o pedido na carteira do Rio', !vp.pedido && L.spWallet(vp, 'rio') === L.spWallet(vq, 'rio') + 5000 && vp.grana === vq.grana);
      var v = done(); L.spChoose(v, 'venda');
      for (var j = 0; j < 7300; j++) L.tick(v);
      check('SP: the sale pays at once and Rio stops', v.grana === sv && L.spWallet(v, 'rio') === 1800 && v.kioskStock === 0 && v.biz.mate.stock === 0 && !v.biz.mate.ev, v.grana + ' / ' + L.spWallet(v, 'rio'));
      L.spTravel(v, 'rio'); v.grana = 1e9;
      check('SP: after the sale there is nothing left to manage in Rio', !L.bizUpgrade(v, 'mate') && !L.bizOpen(v, 'cadeira') && !L.upgradeKiosk(v) && !!v.biz.mate);
      var old = done(); delete old.sp; L.migrate(old);
      check('SP: an old save migrates with nothing lost', old.sp === null && old.grana === 1000 && old.biz.mate.stock === 300);
      var p1 = done(); p1.bossWins = 2; var shut = !L.setPhase(p1, 35) && !L.setStage(p1, 28) && L.pathLen(p1) === 35;
      L.spChoose(p1, 'holding'); p1.grana = 5e8;
      var in1 = L.setPhase(p1, 35), wal = p1.sp.city === 'sp' && p1.run.stage === 28 && L.pathLen(p1) === L.MUNDO.first, next = !L.setPhase(p1, 36);
      var buy = L.buyGear(p1, 'megafonepromo') && L.buyGear(p1, 'sacoleiro') && !L.buyGear(p1, 'vagaovip');
      p1.run.byStage[28] = L.PHASES[35].need; var in2 = L.setPhase(p1, 36) && p1.run.stage === 29;
      check('SP: 25 de Março and Sé open only after the choice, in order, with the SP wallet', shut && in1 && wal && next && buy && in2 && L.valid(p1) === null, [shut, in1, wal, next, buy, in2].join(' '));
      var jn = ['ouv28', 'ouv29'].every(function (k) { return !!JORNAL[k]; }) && [28, 29].every(function (id) { return !!STAGE_INFO[id] && L.hasLine('stage' + id) && L.hasLine('runBoss' + id) && L.hasLine('runBossWin' + id) && !!L.CHASERS[L.STAGES[id].boss]; });
      check('SP: both phases have story, front page, TV lines and their own boss', jn && !!PHASE_STORY[35] && !!PHASE_STORY[36]);
      var sp6 = [30, 31, 32, 33, 34, 35];
      check('SP 38-43: texts, newspaper, boss and six poses names for each', sp6.every(function (id) { return !!STAGE_INFO[id] && !!JORNAL['ouv' + id] && L.hasLine('stage' + id) && L.hasLine('runBoss' + id) && L.hasLine('runBossWin' + id) && !!L.CHASERS[L.STAGES[id].boss] && !!F3_SET[id] && !!SP_ART[id] && L.STAGES[id].sp; }) && L.phaseName(37) === 'Liberdade · Festival das Lanternas' && L.phaseName(42) === 'Vila Madalena · A Fila do Bar da Moda' && L.PHASES.length === 150, L.phaseName(42));
      var seen = sp6.map(function (id) {
        var c = done(); c.hunting = true; c.bossWins = 2; c.level = 60; c.run.level = 150; c.run.shoes = 4; L.spChoose(c, 'venda'); for (var q = 28; q < 36; q++) c.run.byStage[q] = 5000; L.setPhase(c, L.phaseOf(1, id)); var ev = {};
        for (var k = 0; k < 3600; k++) { c.pique = L.PIQUE_MAX; L.tick(c); c.events.forEach(function (e) { ev[e.kind] = 1; }); c.events = []; }
        return c.run.stage === id && L.valid(c) === null ? ev : {};
      });
      check('SP 38-43: each mechanic happens (beat, tray, statue, bikes, motorbikes, queue)', !!(seen[0].compasso && seen[1].derruba && seen[2].pausa && seen[3].bike && seen[4].granizo && seen[4].slip && seen[5].onda), seen.map(function (e) { return Object.keys(e).join('+'); }).join(' | '));
      (function () { // phase 44, Minhocão (9 Dec): texts, art names, items, and both mechanics fire
        var id = 36, st = L.STAGES[id], c = done(); c.hunting = true; c.bossWins = 2; c.level = 60; c.run.level = 150; c.run.shoes = 4; L.spChoose(c, 'venda'); for (var q = 28; q < 37; q++) c.run.byStage[q] = 5000; L.setPhase(c, L.phaseOf(1, id)); var ev = {};
        for (var k = 0; k < 3600; k++) { c.pique = L.PIQUE_MAX; L.tick(c); c.events.forEach(function (e) { ev[e.kind] = 1; }); c.events = []; }
        var items = ['campainha', 'joelhopatins', 'tuktuk'].every(function (g) { return L.GEAR[g] && L.GEAR[g].stage === id; }) && L.GEAR.tuktuk.top && L.GEAR.tuktuk.sp;
        check('SP 44 Minhocão: texts, newspaper, boss, art, items; crowd push and bikes happen', st && st.sp && L.phaseName(43) === 'Minhocão · Domingo no Elevado' && !!STAGE_INFO[id] && !!JORNAL['ouv' + id] && !!PHASE_STORY[43] && L.hasLine('stage' + id) && L.hasLine('runBoss' + id) && L.hasLine('runBossWin' + id) && !!L.CHASERS[st.boss] && F3_SET[id] === 'minhocao' && !!SP_ART[id] && items && c.run.stage === id && L.valid(c) === null && !!ev.onda && !!ev.bike, Object.keys(ev).join('+'));
      })();
      (function () { // phase 45, Rua Augusta (9 Dec): texts, art names, items; the beat and the three-way forks fire
        var id = 37, st = L.STAGES[id], c = done(); c.hunting = true; c.bossWins = 2; c.level = 60; c.run.level = 150; c.run.shoes = 4; L.spChoose(c, 'venda'); for (var q = 28; q < 38; q++) c.run.byStage[q] = 5000; L.setPhase(c, L.phaseOf(1, id)); var ev = {};
        for (var k = 0; k < 3600; k++) { c.pique = L.PIQUE_MAX; L.tick(c); c.events.forEach(function (e) { ev[e.kind] = 1; }); c.events = []; }
        var items = ['fonedj', 'purpurina', 'cabinedj'].every(function (g) { return L.GEAR[g] && L.GEAR[g].stage === id; }) && L.GEAR.cabinedj.top && L.GEAR.cabinedj.sp;
        check('SP 45 Rua Augusta: texts, newspaper, boss, art, items; the beat and the three-way forks happen', st && st.sp && L.phaseName(44) === 'Rua Augusta · Sexta na Augusta' && !!STAGE_INFO[id] && !!JORNAL['ouv' + id] && !!PHASE_STORY[44] && L.hasLine('stage' + id) && L.hasLine('runBoss' + id) && L.hasLine('runBossWin' + id) && !!L.CHASERS[st.boss] && F3_SET[id] === 'augusta' && !!SP_ART[id] && items && c.run.stage === id && L.valid(c) === null && !!ev.compasso && !!ev.fork3, Object.keys(ev).join('+'));
      })();
      [[38, 45, 'Marquise do Ibirapuera · Aula de Patins', 'marquise', ['freiopatins', 'rodinhasgel', 'pistaparticular'], ['shh', 'pausa']], [39, 46, 'Marginal Pinheiros · Pedal no Fim de Tarde', 'pinheiros', ['luvaspedal', 'marchaleve', 'biketurbo'], ['bike', 'escada']], [40, 47, 'Beco do Grafite · Passeio de Arte', 'grafite', ['oculosprotecao', 'jaquetarespingada', 'muralparticular'], ['granizo', 'pedrada', 'caio']], [41, 48, 'Brás · Madrugada da Feirinha', 'bras', ['carrinhodobravel', 'pochetefeirante', 'vanparticular'], ['derruba', 'caioSegura']], [42, 49, 'Kartódromo da Granja Viana · 24 Horas de Kart', 'kart', ['farolmilha', 'macacaopiloto', 'kartoficial'], ['noite', 'dia', 'rodou', 'box', 'vacuo', 'grab', 'escape']], [43, 50, 'CEASA · Madrugada das Caixas', 'ceasa', ['luvacarregador', 'aventalceasa', 'caminhaofrutas'], ['derruba', 'caioSegura']], [44, 51, 'Mercadão · Concurso do Pastel', 'pastel', ['espatulachapa', 'aventalconcurso', 'pastelariaparticular'], ['compasso', 'atravessou']], [45, 52, 'Liberdade · Feira de Domingo', 'feiradom', ['lequeseda', 'gatosorte', 'barracafeira'], ['onda', 'balanco', 'caio']], [46, 53, '25 de Março · Véspera de Natal', 'natal25', ['sacolanatal', 'botaneve', 'trenoparticular'], ['granizo', 'pedrada', 'onda', 'balanco']], [47, 54, 'Bom Retiro · Desfile na Rua', 'desfile', ['fitametrica', 'brochelantejoula', 'passarelaparticular'], []], [48, 55, 'Paulista · Corrida de Fim de Ano', 'corrida', ['tenisprova', 'medalhaparticipacao', 'carroapoio'], ['fork3', 'escada']], [49, 56, 'Conjunto Nacional · Noite de Autógrafos', 'livraria', ['marcapaginas', 'oculosleitura', 'estanteparticular'], ['shh', 'pausa', 'granizo']], [50, 57, 'Luz · Noite no Museu', 'museu', ['sapatosilencio', 'lanternamuseu', 'alaparticular'], ['shh', 'pausa']], [51, 58, 'Estação da Luz · Trem de Domingo', 'estacao', ['bilheteplus', 'botaplataforma', 'vagaoparticular'], ['shh', 'pausa', 'fork3']], [52, 59, 'Ibirapuera · Corrida de Patins', 'patins', ['rodinhaspremium', 'faixapatins', 'pistaparticularibira'], ['vacuo', 'grab', 'escape']], [53, 60, 'Represa de Guarapiranga · Aula de Stand-up Paddle', 'sup', ['coleterosa', 'remocarbono', 'pranchaparticular'], ['onda', 'balanco']], [54, 61, 'Represa de Guarapiranga · Regata de Veleiro', 'regata', ['luvamarinheiro', 'bonecapitao', 'veleiroparticular'], ['vacuo', 'grab', 'escape']], [55, 62, 'Parque Villa-Lobos · Piquenique no Parque', 'piquenique', ['chapeulargo', 'cestapiquenique', 'toldoparticular'], ['granizo']], [56, 63, 'Pico do Jaraguá · Trilha da Neblina', 'jaragua', ['botajaragua', 'garrafatermica', 'miranteparticular'], ['escada', 'shh', 'pausa']], [57, 64, 'Embu das Artes · Feira de Artesanato', 'embu', ['sacolareforcada', 'pochetetroco', 'barracaembu'], ['derruba', 'caioSegura']], [58, 65, 'Rio Pinheiros · Passeio de Barco', 'barcopin', ['ancoradebolso', 'coolergelado', 'barcoparticular'], ['onda', 'balanco']], [59, 66, 'Faria Lima · Rodada de Bancos', 'farialima', ['pastaexecutiva', 'cafeexpresso', 'salaparticular'], ['shh', 'pausa']], [60, 67, 'Oscar Freire · Vitrines de Luxo', 'oscar', ['sacolagrife', 'cartaodourado', 'vitrineparticular'], []], [61, 68, 'Shopping Jardim Imperial · Visita ao Ponto', 'shopping', ['tenisesteira', 'cartaofidelidade', 'coberturashopping'], ['escada', 'fork3']], [62, 69, 'Shopping Jardim Imperial · Inauguração da Boutique', 'boutique', ['bandejadourada', 'saltoinaugural', 'boutiqueparticular'], ['onda', 'balanco', 'derruba', 'caioSegura']], [63, 70, 'Rua Augusta · Festival de Rua', 'festarua', ['baquetadourada', 'copofestival', 'palcoparticular'], ['compasso', 'fork3']], [64, 71, 'Vila Madalena · Bloco de Carnaval', 'blocosp', ['estandartebolso', 'cordaobloco', 'trioparticular'], ['compasso', 'fork3']], [65, 72, 'Theatro Municipal de SP · Noite de Ópera', 'theatrosp', ['luvaveludo', 'binoculoopera', 'camaroteparticular'], ['shh', 'pausa']],
      [66, 73, 'Bixiga · Festa Italiana', 'bixiga', ['luvaforno', 'tabuleiromassa', 'cantinaparticular'], ['derruba', 'caioSegura']], [67, 74, 'Paulista · Virada de Ano', 'viradasp', ['chapeuvirada', 'tacadourada', 'varandavirada'], ['granizo']], [68, 75, 'Terraço do Centro · Mirante', 'mirante', ['tenisgrudado', 'lunetamirante', 'terracoparticular'], ['escada', 'onda', 'balanco']], [69, 76, 'Copan · Festa no Terraço', 'copan', ['pulseiraneon', 'convitecobertura', 'caixadefesta'], []], [70, 77, 'Minhocão · Cinema ao Ar Livre', 'minhocaocine', ['cobertorfelpudo', 'baldepipoca', 'cinemaparticular'], ['shh', 'pausa']], [71, 78, 'Brás · Feira de Natal', 'brasnatal', ['luvaatacado', 'listanatal', 'barracanatal'], ['derruba', 'caioSegura']], [72, 79, 'Liberdade · Duelo de Karaokê', 'karaokesp', ['microfonedourado', 'letrapremiada', 'palcokaraoke'], ['kev', 'escape']] , [73, 80, 'Anhembi · Ensaio da Escola', 'anhembi', ['agogoensaio', 'camisaescola', 'quadraescola'], ['compasso', 'atravessou']] , [74, 81, 'Pacaembu · Final da Várzea', 'varzea', ['chuteirafirme', 'bandeirinhavarzea', 'arquibancadaparticular'], ['onda', 'balanco']] , [75, 82, 'Pavilhão de Feiras · Feira de Games', 'feiragames', ['controleretro', 'ingressogamer', 'estandegames'], []] , [76, 83, 'Ipiranga · Desfile no Parque', 'ipiranga', ['botaparada', 'faixaparque', 'coretoparticular'], ['escada']] , [77, 84, 'CEASA · Mercado de Flores', 'ceasaflores', ['botasflor', 'buqueembrulhado', 'bancaparticular'], ['granizo']] , [78, 85, 'Conjunto Nacional · Feira do Livro', 'feiralivro', ['pantufasilenciosa', 'sacoladelivros', 'livrariaparticular'], ['shh', 'pausa']] , [79, 86, 'Represa de Guarapiranga · Festival de Caiaque', 'caiaque', ['pagaiafirme', 'coleteremo', 'caiaqueparticular'], ['onda', 'balanco']] , [80, 87, 'Ibirapuera · Bienal de Arte', 'bienal', ['sapatilhagaleria', 'catalogobienal', 'galeriaparticular'], ['shh', 'pausa']] , [81, 88, 'Kartódromo da Granja Viana · Kart em Dupla', 'kartdupla', ['luvapiloto', 'capacetebranco', 'trofeudupla'], ['vacuo', 'grab', 'escape']] , [82, 89, 'Mirante do Pôr do Sol · Pedido de Namoro', 'porsol', ['violaoromantico', 'buquerosas', 'mirantecasal'], ['compasso', 'atravessou']] , [83, 90, 'Faria Lima · Apresentação para Investidores', 'investidores', ['clickerpitch', 'cartaoouro', 'salapitch'], []] , [84, 91, 'Faria Lima · Patinete entre Reuniões', 'patinete', ['solamolas', 'mochilaexecutiva', 'garagempatinete'], ['escada']] , [85, 92, 'Hipódromo · Grande Prêmio', 'hipodromo', ['redeacouro', 'bonejoquei', 'camarotejockey'], ['vacuo', 'grab', 'escape']] , [86, 93, 'Jardim Botânico · Estufa de Orquídeas', 'estufa', ['luvasjardim', 'regadorfino', 'estufaparticular'], ['shh', 'pausa']] , [87, 94, 'Rodoviária · Ônibus para a Praia', 'rodoviaria', ['passagemexecutiva', 'travesseiropescoco', 'onibusparticular'], ['onda', 'balanco']] , [88, 95, 'Pinheiros · Duelo de Chefs', 'chefs', ['aventalestrelado', 'toucaalta', 'cozinhaparticular'], ['derruba', 'caioSegura']] , [89, 96, 'Liberdade · Ano Novo Lunar', 'anolunar', ['lanternavermelha', 'envelopevermelho', 'arcoparticular'], ['compasso', 'atravessou']] , [90, 97, 'Shopping Jardim Imperial · Natal da Boutique', 'natalshop', ['gorronatal', 'sacoembrulho', 'arvoreparticular'], ['onda', 'balanco']] , [91, 98, 'Pico do Jaraguá · Nascer do Sol', 'nascersol', ['botatrilhafirme', 'garrafacafe', 'mirantenascer'], ['escada']] , [92, 99, 'São Paulo · Corrida por SP Inteira', 'reisp', ['medalhasp', 'tenisdourados', 'skylineparticular'], ['onda', 'balanco', 'derruba', 'caioSegura', 'escada']] /*@@ROWS*/].forEach(function (x) { // phases 46-47 (dono, 11 dez): patins na Marquise, pedal na Marginal Pinheiros
        var id = x[0], st = L.STAGES[id], c = done(); c.hunting = true; c.bossWins = 2; c.level = 60; c.run.level = 170; c.run.shoes = 4; L.spChoose(c, 'venda'); for (var q = 28; q <= id; q++) c.run.byStage[q] = 5000; L.setPhase(c, L.phaseOf(1, id)); var ev = {};
        for (var k = 0; k < 3600; k++) { c.pique = L.PIQUE_MAX; L.tick(c); c.events.forEach(function (e) { ev[e.kind] = 1; }); c.events = []; }
        var items = x[4].every(function (g) { return L.GEAR[g] && L.GEAR[g].stage === id; }) && L.GEAR[x[4][2]].top && L.GEAR[x[4][2]].sp, fired = x[5].every(function (k) { return ev[k]; });
        check('SP ' + (x[1] + 1) + ' ' + st.place + ': texts, newspaper, boss, art, items; its mechanic fires', st.sp && L.phaseName(x[1]) === x[2] && !!STAGE_INFO[id] && !!JORNAL['ouv' + id] && !!PHASE_STORY[x[1]] && L.hasLine('stage' + id) && L.hasLine('runBoss' + id) && L.hasLine('runBossWin' + id) && !!L.CHASERS[st.boss] && F3_SET[id] === x[3] && !!SP_ART[id] && items && c.run.stage === id && L.valid(c) === null && fired, Object.keys(ev).join('+') + ' · ' + [!!STAGE_INFO[id], !!JORNAL['ouv' + id], !!PHASE_STORY[x[1]], items, c.run.stage, L.valid(c), fired].join(' '));
      });
      (function () { // 50 (dono, 11 dez): "mude a dinamica de ladroes e inclua uma corrida entre os dois"
        var id = 42, c = done(); c.hunting = true; c.bossWins = 2; c.level = 60; c.run.level = 170; c.run.shoes = 4; L.spChoose(c, 'venda'); for (var q = 28; q <= id; q++) c.run.byStage[q] = 5000; L.setPhase(c, L.phaseOf(1, id));
        var who = {}, lost = 0, won = 0, w0 = c.run.byStage[id];
        for (var k = 0; k < 7200; k++) { c.pique = L.PIQUE_MAX; L.tick(c); who[c.run.chaser] = 1; c.events.forEach(function (e) { if (e.kind === 'caught') lost += 1; }); c.events = []; }
        won = c.run.byStage[id] - w0;
        check('SP 50 kart: no thief, only Caio races her; she wins and loses laps; the dawn Caio shows up', Object.keys(who).every(function (k) { return k === 'caio-kart' || k === 'caio-madrugada'; }) && who['caio-madrugada'] && won > 20 && lost > 0 && L.valid(c) === null && !/bolsa/i.test(L.scene(id).volta + L.scene(id).pegou), Object.keys(who).join('+') + ' won ' + won + ' lost ' + lost);
      })();
      ['venda', 'holding'].forEach(function (route) {
        var c = done(); c.bossWins = 2; L.spChoose(c, route); L.setPhase(c, 35); c.grana = 1e9;
        var rio = L.spWallet(c, 'rio'), only = L.bizHere(c).every(function (d) { return d.sp; }) && L.bizHere(c).length === 31;
        if (route === 'venda') { // the Loja da Rosângela (dono, 11 dez): only with all 20 Camelô upgrades
          var lj = JSON.parse(JSON.stringify(c)), ljd = L.BIZ.filter(function (x) { return x.id === 'lojarosa'; })[0], ljShut = L.bizLocked(lj, ljd) && !L.bizOpen(lj, 'lojarosa');
          lj.grana = 5e9; var early = !L.buyCamelo(lj, 'loja'); L.CAMELO_UP.slice(0, 19).forEach(function (x) { L.buyCamelo(lj, x.id); }); var lj19 = early && !L.bizOpen(lj, 'lojarosa') && !L.bizGet(lj, 'lojarosa');
          L.buyCamelo(lj, L.CAMELO_UP[19].id); var lj20 = L.cameloAll(lj) && !!L.bizGet(lj, 'lojarosa') && L.bizGet(lj, 'lojarosa').lvl === 1 && lj.grana === 5e9 - L.CAMELO_UP.reduce(function (a, x) { return a + x.cost; }, 0) && !L.bizOpen(lj, 'lojarosa');
          var old = { CAMELO_UP: { capinha: 1 } }; L.cameloFix(old); var fixed = old.camelo && old.camelo.capinha === 1 && !old.CAMELO_UP;
          check('SP: Camelô item 20 is the Loja da Rosângela: only after the other 19, buying it opens the business; old saves keep their items (dono, 11 dez)', fixed && !!ljd && ljShut && lj19 && lj20 && ljd.open / ljd.base > 46 && ljd.open / ljd.base < 50 && !!L.BIZ_DEC_NAMES.lojarosa && L.valid(lj) === null, [ljShut, lj19, lj20].join(' '));
          var bqd = L.BIZ.filter(function (x) { return x.moves; })[0], nb0 = JSON.parse(JSON.stringify(lj)); nb0.biz = {};
          var bq = JSON.parse(JSON.stringify(lj)), lo = L.bizGet(bq, 'lojarosa'); lo.lvl = 5; lo.mgr = 1; lo.stock = 1000; lo.d = [2, 0, 1]; var oldRate = L.bizRate(bq, 'lojarosa');
          bq.biz.boutique = { lvl: 1, stock: 0, acc: 0, mgr: 0, t: 0, ev: 0 }; var moved = L.bizMoveShop(bq, 'boutique', 'lojarosa'), nbz = L.bizGet(bq, 'boutique');
          check('SP: the Boutique no Shopping needs the Loja first; moving keeps level, manager and choices, closes the old shop and pays 3x', !!bqd && bqd.fase === 70 && L.bizLocked(nb0, bqd) && moved && nbz.lvl === 5 && nbz.mgr === 1 && nbz.d.join() === '2,0,1' && L.bizGet(bq, 'lojarosa').moved === 1 && L.bizRate(bq, 'lojarosa') === 0 && L.bizHere(bq).every(function (x) { return x.id !== 'lojarosa'; }) && L.bizHere(bq).some(function (x) { return x.id === 'boutique'; }) && Math.abs(L.bizRate(bq, 'boutique') / oldRate - 3) < 0.01 && lo.stock === 0 && L.valid(bq) === null, [oldRate, L.bizRate(bq, 'boutique')].join(' '));
        }
        var gate = !L.bizOpen(c, 'padoca') && L.bizOpen(c, 'box25') && c.grana === 1e9 - 2e7;
        for (var k = 0; k < 3600; k++) L.tick(c);
        var stock = c.biz.box25.stock, before = c.grana, got = L.bizCollect(c, 'box25'), paid = got === stock && stock > 4e5 && c.grana === before + got;
        c.biz.box25.lvl = 5; var hired = L.bizHire(c, 'box25');
        var back = L.setStage(c, 27) && c.sp.city === 'rio', blocked = !L.bizUpgrade(c, 'box25'), spw = L.spWallet(c, 'sp'), rw = c.grana;
        for (var j = 0; j < 3600; j++) L.tick(c);
        var mgr = L.spWallet(c, 'sp') > spw + 1e6; // the manager keeps paying into the São Paulo wallet while she is in Rio
        var rioRule = route === 'venda' ? L.bizHere(c).length === 0 && !L.bizUpgrade(c, 'mate') : (c.grana = 1e9, L.bizUpgrade(c, 'mate'));
        check('SP negócios (' + route + '): SP wallet only, phase gate, manager pays while away', only && gate && paid && hired && back && blocked && mgr && rioRule && L.rioHourly(c) < 1e7 && L.valid(c) === null, [only, gate, paid, hired, back, blocked, mgr, rioRule, rio, rw].join(' '));
      });
      check('SP negócios: about 48 h to pay back, in phase order, own choices', L.BIZ.filter(function (d) { return d.sp && !d.camelo && !d.moves; }).every(function (d, i, a) { if (d.lx) return d.open / d.base > 44 && d.open / d.base < 50 && !!L.BIZ_DEC_NAMES[d.id]; var h = d.open / d.base; return h > 46 && h < 50 && d.fase >= 36 && d.fase <= 100 && (i === 0 || (d.fase > a[i - 1].fase && d.open > a[i - 1].open)) && !!L.BIZ_DEC_NAMES[d.id]; }));
      var OS = window.RoleOstras, o = OS.fresh(), H = 3600000;
      var k0 = OS.knife(o).per, g1 = OS.open1(o, 0, 0), g2 = OS.open1(o, 20, 0); o.n = 150; var k1 = OS.knife(o).per; o.n = 15000; var k2 = OS.knife(o).per;
      check('ostras: three knives by count, combo up to 2x', k0 === 1 && g1 === 1 && g2 === 2 && k1 === 15 && k2 === 90 && OS.mult(999) === 2 && OS.zone(999) >= 0.13, [k0, g1, g2, k1, k2].join(' '));
      o = OS.fresh(); var used = 0; for (var i = 0; i < 9; i++) if (OS.startRound(o, 'a')) used++;
      check('ostras: six crates a day, then practice; a new day brings six again', used === 6 && OS.left(o, 'a') === 0 && OS.left(o, 'b') === 6 && OS.startRound(o, 'b'));
      o = OS.fresh(); var none = OS.pending(o, 9 * H); OS.add(o, 50000, H); var cap = OS.pending(o, 100 * H), took = OS.collect(o, 3 * H), again = OS.collect(o, 3 * H);
      check('ostras: the cousin starts at 50 mil, 800 per hour, at most 8 h', none === 0 && cap === 6400 && took === 1600 && again === 0 && o.n === 51600, [none, cap, took, again, o.n].join(' '));
      o = OS.fresh(); OS.add(o, 2000, 0); var m1 = OS.claim(o).length, m2 = OS.claim(o).length; OS.add(o, 5e6, 0); var m3 = OS.claim(o).length;
      check('ostras: each mark pays once and the count stops at one million', m1 === 2 && m2 === 0 && m3 === 4 && o.n === 1000000 && !OS.startRound(o, 'z') && OS.pending(o, 1e9) === 0, [m1, m2, m3, o.n].join(' '));
      o = OS.fresh(); var bs = { grana: 6 }, p1 = OS.price(o), b1 = OS.buy(o, bs), p2 = OS.price(o), b2 = OS.buy(o, bs), b3 = OS.buy(o, bs), b4 = OS.buy(o, bs), xu = 0;
      for (var xi = 0; xi < 12; xi++) if (OS.startRound(o, 'a')) xu++;
      check('ostras: extra crates cost 1, 2, 3… grana, never expire and open after the six of the day', p1 === 1 && b1 && p2 === 2 && b2 && b3 && !b4 && bs.grana === 0 && OS.price(o) === 4 && xu === 9 && OS.extras(o) === 0 && OS.left(o, 'b') === 6, [p1, p2, bs.grana, xu].join(' '));
      o = OS.fresh(); o.bought = 2; var as = { grana: 20 }, ak = OS.buyAll(o, as), az = OS.buyAll(o, { grana: 1 }), bigS = { grana: 1e9 }, bo = OS.fresh(), bk = OS.buyAll(bo, bigS);
      check('ostras: "toda a grana" buys as many crates as fit (3+4+5+6 = 18 of 20) and nothing when short', ak === 4 && as.grana === 2 && o.extra === 4 && OS.price(o) === 7 && az === 0 && bk > 0 && bigS.grana >= 0 && bigS.grana < OS.price(bo), [ak, as.grana, bk, bigS.grana].join(' '));
      var days = OS.simulate();
      check('ostras: a steady player takes 25 to 45 days', days >= 25 && days <= 45, days + ' days');
      var sv = L.newState(0, 7); sv.ostras = { n: 1234, day: 'x', used: 2, t: 0, paid: 2 };
      check('ostras: the count survives the save and old saves stay valid', L.valid(sv) === null && L.migrate(JSON.parse(JSON.stringify(sv))).ostras.n === 1234 && OS.on && OS.card().indexOf('data-act="ostras"') > 0);
      if (window.RoleSorte) (function () { // Não Deixa Cair (sorte.js): same maths as games/fair-games/engine
        var SO = window.RoleSorte, n = 0, rnd = function () { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n / 4294967296; };
        check('sorte: sha256 vector and the same results as the Node engine', SO.seal('abc') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' && SO.seal('server') === 'b3eacd33433b31b5252351032c9b3e7a2e7aa7738d5decdf0dd6c62680853c06' &&
          Math.abs(SO.float('server', 'client', 0) - 0.8782961692195386) < 1e-12 && SO.point('server', 'client', 0) === 8.13 && SO.point('server', 'client', 7) === 1.02 && SO.point(new Array(65).join('a'), 'role', 3) === 9.66,
          [SO.point('server', 'client', 0), SO.point('server', 'client', 7), SO.point(new Array(65).join('a'), 'role', 3)].join(' '));
        var r1 = SO.rtp(1.5, 300000, 11), r2 = SO.rtp(2, 300000, 12), r3 = SO.rtp(10, 300000, 13), r4 = SO.rtp(99, 300000, 14);
        check('sorte: 99% comes back at any stopping point, never below 1x, ceiling 25x', [r1, r2, r3, r4].every(function (v) { return Math.abs(v - 0.99) < 0.03; }) && SO.crashFrom(0) === 1 && SO.crashFrom(0.5) === 1.98 && SO.multAt(0) === 1 && SO.multAt(999) === 25 && Math.abs(SO.multAt(SO.secsFor(2) + 0.001) - 2) < 0.011,
          [r1, r2, r3, r4].map(function (v) { return v.toFixed(4); }).join(' '));
        var sv = L.newState(0, 7), o = SO.fresh(rnd); sv.grana = 1000;
        var st = SO.stakes(600, 1000), few = SO.stakes(600, 150), none = SO.stakes(600, 5), tiny = SO.stakes(6, 1000);
        var a = SO.start(o, sv, 'd1', 100, rnd), mid = sv.grana, twice = SO.start(o, sv, 'd1', 100, rnd), back = SO.refund(o, sv), afterBack = sv.grana;
        var b = SO.start(o, sv, 'd1', 100, rnd), pay = SO.finish(o, sv, 3, 2), won = sv.grana;
        var c = SO.start(o, sv, 'd1', 100, rnd), lost = SO.finish(o, sv, 1.5, 0), late = (SO.start(o, sv, 'd1', 100, rnd), SO.finish(o, sv, 1.5, 1.6)), g3 = sv.grana;
        check('sorte: stake leaves on the kick, comes back times the value when caught, is lost when the ball drops', st.join() === '100,300,600' && few.join() === '100' && none.length === 0 && tiny.join() === '10' && a && a.counts && mid === 900 && twice === null && back === 100 && afterBack === 1000 &&
          b.counts && pay === 200 && won === 1100 && c.counts && lost === 0 && late === 0 && g3 === 900 && o.best === 2 && o.hist.join() === '3,1.5,1.5', [mid, afterBack, pay, won, g3, o.hist.join('/')].join(' '));
        var poor = SO.start(o, sv, 'd1', 5000, rnd); for (var i = 0; i < 20; i++) { if (SO.start(o, sv, 'd1', 10, rnd)) SO.finish(o, sv, 1, 0); }
        var used = o.used, gBefore = sv.grana, tr = SO.start(o, sv, 'd1', 0, rnd), trPay = SO.finish(o, sv, 5, 4), noMore = SO.start(o, sv, 'd1', 10, rnd);
        check('sorte: ten rounds a day for grana, then practice only', poor === null && used === 10 && SO.left(o, 'd1') === 0 && tr && !tr.counts && trPay === 0 && sv.grana === gBefore && noMore === null && SO.left(o, 'd2') === 10, [used, trPay, sv.grana - gBefore].join(' '));
        var oldSeed = o.seed, oldSeal = SO.seal(o.seed), nOld = o.nonce, first = SO.point(o.seed, o.client, 0), rolled = SO.roll(o, 'd2', rnd), again = SO.roll(o, 'd2', rnd);
        check('sorte: next day the old seed is opened and matches its seal; a new one is sealed', rolled && !again && o.prev.seed === oldSeed && SO.seal(o.prev.seed) === oldSeal && o.prev.n === nOld && o.seed !== oldSeed && o.nonce === 0 && SO.opened(o)[0] === first && first === a.point && SO.left(o, 'd2') === 10);
        sv.sorte = o;
        check('sorte: the state survives the save and the card is in the Rolê tab', L.valid(sv) === null && L.migrate(JSON.parse(JSON.stringify(sv))).sorte.prev.seed === oldSeed && SO.on && SO.card().indexOf('data-act="sorte"') > 0);
      })();
      check('SP: the new megaphone did not replace the Camelô one from the Centro run', L.GEAR.megafone.corrida === true && L.GEAR.megafonepromo.stage === 28);
      L.SP.on = was;
      var cn = window.RoleCenaSP, ids = cn ? cn.OPENING.concat(cn.ENDING.holding, cn.ENDING.venda) : [];
      check('SP: every panel of the scene has its text', ids.length === 10 && ids.concat(cn.ENDING.lxholding, cn.ENDING.lxvenda).every(function (id) { return cn.PANELS[id] && cn.PANELS[id].text.length; }), ids.join(','));
    })();

    // battery + cache (2026-12-16)
    check('desenho: 60 por segundo no máximo, 4 quando parado, tudo quando há efeito na tela',
      !drawNow(8, false, false) && drawNow(16.6, false, false) && !drawNow(100, true, false) && drawNow(250, true, false) && drawNow(16.6, true, true));
    check('cache: fora do app e do PC só liga com SITE.cache; no PC só com ?sw',
      cacheMode(true, false, true, '') === 'off' && cacheMode(true, false, true, '?sw') === 'on' && cacheMode(false, true, true, '?sw') === 'off' && cacheMode(false, false, true, '') === 'on' && cacheMode(false, false, false, '') === 'remove');

    check('cena: toda fase de São Paulo mostra o próprio trecho (de/ate), não o Restaurante',
      L.STAGES.every(function (st, i) { return i < 66 || !st.de || L.scene(i).de === st.de; }));

    // consistency of texts (owner, 16 Dec: "revise todos os textos e as fases")
    (function () {
      var MEC = { granizo: ['granizo', 'pedradaHer', 'pedradaHim'], ondas: ['onda', 'balHer', 'balHim'], samba: ['compasso', 'atravessou'], opera: ['shhHer', 'shhHim'], live: ['topo'], bandeja: ['derruba'], caio: ['caio'], stairs: ['escada'], bikes: ['bikeHer', 'bikeHim'], kart: ['vacuo', 'grab', 'forkRight'] };
      var RIO = /ouvidor|restaurante|porteiros do|13º|copacabana|calçadão|\borla\b|baía|\blapa\b|laranjinha|carioca|rede bolha|vai pro mar/i, RACE = /ladrão|meliante|gatuno|larápio|pilantra|espertinho|mão-leve|minha bolsa|bolsa dela|bolsa de volta|roub|levou a bolsa|recuperar/i, KID = /criança|bebê|menin[oa]|garot[oa]/i;
      var none = [], rio = [], race = [], kid = [], fem = [];
      L.PHASES.forEach(function (p, i) {
        if (p.area !== 1) return;
        var id = p.sub, n = (i + 1) + ': ', st = L.STAGES[id], own = !(st.geral || st.garcom || st.shop || st.train || st.karaoke);
        var kinds = own ? ['alert', 'escape', 'porteiros', 'caught', 'forkLeft', 'grab', 'forkRight'] : [], txt = [p.goalTxt, STAGE_INFO[id]];
        if (own) Object.keys(MEC).forEach(function (m) { if (st[m]) kinds = kinds.concat(m === 'caio' && st.bandeja ? ['caioSegura'] : MEC[m]); });
        if (own && st.sides === 3) kinds.push('fork3Ok', 'fork3Bad');
        kinds.concat(p.sp && st.boss ? ['stage' + id, 'runBoss' + id, 'runBossWin' + id] : []).forEach(function (k) {
          var key = L.lineKey(k, id);
          if (!L.hasLine(key)) { if (!(k === 'derruba' && id === 31) && !/^bal/.test(k)) none.push(n + k); return; } // these two are never spoken
          [0, 0.3, 0.6, 0.99].forEach(function (x) { txt.push(L.line(key, x)); });
        });
        var sc = L.scene(id);
        if (own) { txt.push(sc.de, sc.fim, sc.volta, sc.solto, sc.pegou, sc.retry); if (id && sc === L.scene(0)) none.push(n + 'cena'); }
        if (p.sp) txt.forEach(function (x) { if (RIO.test(p.mundo ? String(x).replace(/ba\u00eda/gi, '') : x)) rio.push(n + x); });
        if (st.kart) txt.forEach(function (x) { if (RACE.test(String(x).replace(/sem ladrão/gi, ''))) race.push(n + x); });
        (st.obstacles || []).forEach(function (o) { if (KID.test(o)) kid.push(n + o); });
        var c = L.CHASERS[st.boss], b = p.sp && c ? L.line('runBoss' + id, 0) + L.line('runBossWin' + id, 0) : '';
        if (b && (c.fem ? b.indexOf('O ' + c.name) >= 0 : b.indexOf('A ' + c.name) >= 0)) fem.push(n + c.name);
      });
      check('textos: toda fala que uma fase pode mostrar existe', !none.length, none.slice(0, 6).join(' | '));
      check('textos: nenhuma fase de São Paulo usa fala do Rio', !rio.length, rio.length + ' · ' + rio.slice(0, 5).join(' | '));
      check('textos: as corridas com o Caio não falam de roubo', !race.length, race.slice(0, 5).join(' | '));
      check('textos: obstáculos sem criança', !kid.length, kid.join(' | '));
      check('textos: chefes no feminino com "A"', !fem.length, fem.join(' | '));
      check('textos: a bandeja diz o que cai em cada fase', L.STAGES.every(function (st, id) { return !st.bandeja || id === 11 || TRAY[id]; }));
    })();

    (function () { // phase 3 -> 5 passage (owner, 18 Dec)
      var p3 = L.PHASES[2], f = L.newState(T0, 7), t = 0;
      while (L.openPhases(f) < 3 && t < 7200) { L.tick(f); t++; }
      L.setPhase(f, 2); var t0 = t;
      while (!L.goalMet(f, 2) && t - t0 < 3600) { L.tick(f); t++; }
      check('fase 3: meta é Bancária no nível 3 e um jogo novo cumpre em menos de 10 min no Centro', p3.goal === 'runLevel' && p3.need === 3 && L.goalMet(f, 2) && t - t0 < 600, Math.round((t - t0) / 60) + ' min');
    })();

    (function () { // minicase A Bolsa Trocada (owner, 23 Dec)
      var was = L.CASO.on, C = L.CASO, R = window.RoleCaso; L.CASO.on = true;
      function at(n) { var s = L.newState(T0, 12); s.feitas = n; s.grana = 1000; return s; }
      var early = at(4), s = at(5);
      check('caso: só abre com a fase 5 cumprida', !L.casoReady(early) && !L.casoStart(early) && L.casoReady(s) && L.casoStep(s) === 'intro');
      L.CASO.on = false; var off = L.casoReady(s); L.CASO.on = true;
      check('caso: desligado, não aparece', !off);
      check('caso: não dá para adivinhar sem as pistas', L.casoGuess(s, 'central') === null && L.casoStart(s) && L.casoGuess(s, 'central') === null && L.casoGuess(s, 'traca') === null);
      C.quem.forEach(function (k) { L.casoAsk(s, k); L.casoAsk(s, k); });
      check('caso: três testemunhas, cada pista uma vez só', s.caso.p.length === 3 && L.casoStep(s) === 'onde' && !L.casoAsk(s, 'ninguem'));
      var g0 = s.grana, bad = L.casoGuess(s, 'leme');
      check('caso: errar não tira nada e deixa tentar de novo', bad && !bad.ok && s.grana === g0 && s.caso.erros === 1 && L.casoStep(s) === 'onde');
      check('caso: Central certa leva às suspeitas', L.casoGuess(s, 'central').ok && L.casoStep(s) === 'quem' && s.grana === g0);
      L.casoGuess(s, 'roxa'); L.casoGuess(s, 'perfume');
      var back = L.migrate(JSON.parse(JSON.stringify(s))), prize = L.casoPrize(s), end = L.casoGuess(s, 'traca');
      check('caso: fechar o jogo no meio guarda as pistas', L.casoStep(back) === 'quem' && back.caso.erros === 3 && L.valid(back) === null, String(L.valid(back)));
      check('caso: prêmio de 1 hora de renda, pago uma vez', end.ok && end.grana === prize && prize === Math.round(L.kioskRate(s) + L.bizTotalRate(s)) && s.grana === g0 + prize && L.casoGuess(s, 'traca') === null && !L.casoReady(s) && L.casoStep(s) === 'fim', '+' + prize);
      var fit = Object.keys(C.suspeitas).filter(L.casoMatch), old = at(5); delete old.caso; L.migrate(old);
      check('caso: as pistas apontam para uma suspeita só', fit.length === 1 && fit[0] === 'traca');
      check('caso: save antigo entra sem perder nada', old.caso === null && old.grana === 1000 && L.casoReady(old));
      var sp = L.newState(T0, 5); sp.feitas = 35; L.spChoose(sp, 'holding'); var pz = L.casoPrize(sp);
      check('caso: prêmio também vale em São Paulo', isFinite(pz) && pz >= 300, String(pz));
      check('caso: toda escolha errada tem dica, e toda opção tem nome', !!R && C.quem.every(function (k) { return R.QUEM[k].fala && R.QUEM[k].nota; }) && C.onde.every(function (k) { return R.ONDE[k].nome && (k === C.ondeOk || R.ONDE[k].nao); }) && Object.keys(C.suspeitas).every(function (k) { return R.SUSP[k].nome && R.ORDEM.indexOf(k) >= 0 && (k === 'traca' || R.SUSP[k].nao); }));
      L.CASO.on = was;
    })();

    /* Rolê pelo Mundo, phases 101-110 (docs/PLANO_LISBOA.md) */
    (function () {
      var was = L.MUNDO.on, wasAte = L.MUNDO.ate, wasLx = L.LX.on; L.MUNDO.on = true; L.MUNDO.ate = 110; L.LX.on = false; // as on the site
      function at(n, world) { // a save with every phase before n done
        var c = L.newState(0, 700 + n); c.feitas = 35; c.bossWins = 2; c.level = 60; c.run.bossWins = 10; c.run.level = 200; c.run.shoes = 4; c.hunting = true; L.spChoose(c, 'holding');
        for (var q = 28; q < n - 8; q++) c.run.byStage[q] = 5000; if (world) c.mundo = world; return c;
      }
      var old = at(101); old.grana = 777; delete old.mundo; L.migrate(old);
      check('Lisboa: an old save at the end of phase 100 waits for the bag, then lands in 101 with everything kept', old.mundo === null && L.mundoReady(old) && L.openPhases(old) === 100 && L.pathLen(old) === 100 && L.mundoStart(old) && !L.mundoStart(old) && L.openPhases(old) === 101 && L.pathLen(old) === 110 && L.setPhase(old, 100) && old.grana === 777 && old.sp.city === 'sp' && L.valid(old) === null);
      var no = at(100); check('Lisboa: closed before phase 100 is done, and hidden while the switch is off', !L.mundoReady(no) && !L.mundoStart(no) && (L.MUNDO.on = false, !L.mundoReady(at(101)) && L.openPhases(at(111, { onde: 1, quem: 1, erros: 0 })) === 100) && (L.MUNDO.on = true));
      var d = at(105, { onde: 0, quem: 0, erros: 0 }), g0 = d.grana;
      check('Lisboa: phase 105 waits for the right train; a wrong one costs nothing', L.openPhases(d) === 104 && L.mundoPorta(d) === 'onde' && L.mundoGuess(d, 'cascais') === false && L.mundoGuess(d, 'barao') === null && L.openPhases(d) === 104 && d.grana === g0 && d.mundo.erros === 1 && L.mundoGuess(d, 'sintra') === true && L.openPhases(d) === 105 && L.mundoPorta(d) === '' && L.mundoPistas(d).length === 4);
      var e = at(110, { onde: 1, quem: 0, erros: 0 });
      check('Lisboa: phase 110 waits for the accusation; only the Barão has the three marks', L.openPhases(e) === 109 && L.mundoPorta(e) === 'quem' && ['maestro', 'conde', 'colecionador'].every(function (k) { return L.mundoGuess(e, k) === false; }) && L.mundoGuess(e, 'barao') === true && L.openPhases(e) === 110 && L.mundoGuess(e, 'barao') === null && L.valid(e) === null &&
        ['quem', 'quem2', 'quem3', 'quem4', 'quem5'].every(function (q) { var x = L.MUNDO.suspeitos[q]; return L.MUNDO.marcas[q].length === 3 && Object.keys(x).length === 4 && Object.keys(x).filter(function (k) { return x[k].join() === '1,1,1'; }).join() === L.MUNDO.certo[q] && Object.keys(x).every(function (k) { return x[k].reduce(function (a, b) { return a + b; }, 0) >= 2; }); }));
      var off = at(105, { onde: 0, quem: 0, erros: 0 }); L.setPhase(off, 103); L.catchUp(off, 8 * 3600 * 1000);
      check('Lisboa: with the game closed she earns, but never decides alone', off.totalGrana > 0 && off.mundo.onde === 0 && L.openPhases(off) === 104 && L.valid(off) === null);
      check('Lisboa: every option of both decisions has a picture, and every wrong one has an answer', window.RoleMundo && Object.keys(L.MUNDO.certo).every(function (p) { var o = RoleMundo.TELAS[p]; return L.MUNDO.opcoes[p].every(function (k) { return o[k] && o[k].img && (k === L.MUNDO.certo[p] || o[k].nao); }); }));
      var want = [['escada', 'fork3'], ['onda', 'derruba', 'caioSegura'], ['pausa'], ['granizo'], ['pausa', 'escada'], ['onda'], ['bike', 'fork3'], ['compasso', 'fork3'], ['granizo', 'derruba', 'caioSegura'], ['onda', 'escada', 'derruba', 'caioSegura'],
        ['onda', 'derruba', 'caioSegura'], ['granizo', 'escada'], ['compasso'], ['onda', 'bike'], ['onda'], ['granizo'], ['pausa', 'escada'], ['compasso', 'bike'], ['granizo', 'derruba', 'caioSegura'], ['onda', 'escada', 'derruba', 'caioSegura'],
        ['escada', 'fork3'], ['pausa'], ['compasso'], ['pausa', 'escada'], ['granizo'], ['onda'], ['onda', 'escada'], ['granizo', 'escada'], ['onda', 'derruba', 'caioSegura'], ['pausa', 'bike'],
        ['pausa'], ['onda'], ['compasso', 'escada'], ['pausa', 'escada'], ['onda', 'bike'], ['granizo', 'derruba', 'caioSegura'], ['granizo', 'escada'], ['onda'], ['pausa', 'derruba', 'caioSegura'], ['pausa', 'escada', 'derruba', 'caioSegura'],
        ['granizo'], ['pausa'], ['onda', 'bike'], ['granizo', 'escada'], ['compasso'], ['onda', 'derruba', 'caioSegura'], ['onda', 'escada'], ['pausa', 'escada'], ['onda', 'derruba', 'caioSegura'], ['pausa', 'onda', 'derruba', 'caioSegura']], time = [], all = { onde: 1, quem: 1, onde2: 1, quem2: 1, onde3: 1, quem3: 1, onde4: 1, quem4: 1, onde5: 1, quem5: 1, erros: 0 };
      var fim = at(111, { onde: 1, quem: 1, erros: 0 });
      check('Lisboa: on the site the path stops at 110; the next case only opens when MUNDO.ate goes up', L.openPhases(fim) === 110 && L.pathLen(fim) === 110 && !L.phaseUnlocked(fim, 110) && (L.MUNDO.ate = 130, L.openPhases(fim) === 111 && L.pathLen(fim) === 130) && L.valid(fim) === null);
      var chaves = [], masc = { name: 'Trombadão' }, femi = { name: 'Dona Fulana', fem: true };
      L.STAGES.forEach(function (st) { [masc, femi].forEach(function (c) { if (/[{}]/.test(L.soltoTxt(st.id, c))) chaves.push(st.id); }); });
      check('chase: no phase shows a raw {c}; the article follows the thief', !chaves.length && /^O Trombadão/.test(L.soltoTxt(125, masc)) && /^A Dona Fulana/.test(L.soltoTxt(125, femi)), chaves.join(' '));
      var keepG = S, ateG = L.MUNDO.ate, cai = [], ult = at(L.PHASES.length, { onde: 1, quem: 1, onde2: 1, quem2: 1, onde3: 1, quem3: 1, onde4: 1, quem4: 1, erros: 0 }); ult.run.byStage[L.STAGES.length - 1] = 0; ult.area = 1; ult.run.stage = L.STAGES.length - 1; S = ult;
      [130, 110, L.PHASES.length].forEach(function (a) { L.MUNDO.ate = a; try { if (!/Meta/.test(goalCard(L.PHASES.length - 1, L.openPhases(ult)))) cai.push(a); } catch (er) { cai.push(a + ' ' + er.message); } }); S = keepG; L.MUNDO.ate = ateG;
      check('Lisboa: a save in the last phase still opens if the site switch goes back down', !cai.length, cai.join(' | '));
      var f130 = at(131, { onde: 1, quem: 1, onde2: 1, quem2: 1, onde3: 1, quem3: 1, erros: 0 }), s130 = L.openPhases(f130) === 130 && L.pathLen(f130) === 130; L.MUNDO.ate = 140;
      check('Lisboa: a save at the end of 130 waits there on the site, and gets 131 to 135 when case 4 opens', s130 && L.openPhases(f130) === 131 && L.pathLen(f130) === 140 && L.mundoCaso(130).n === 4 && L.valid(f130) === null);
      var f140 = at(141, { onde: 1, quem: 1, onde2: 1, quem2: 1, onde3: 1, quem3: 1, onde4: 1, quem4: 1, erros: 0 }), s140 = L.openPhases(f140) === 140 && L.pathLen(f140) === 140; L.MUNDO.ate = 150;
      check('Lisboa: a save at the end of 140 waits there on the site, and goes on when case 5 opens', s140 && L.openPhases(f140) === 141 && L.pathLen(f140) === 150 && L.mundoCaso(140).n === 5 && L.valid(f140) === null);
      [[116, 'onde2', 'sesimbra', 'setubal', 5], [120, 'quem2', 'almirante', 'sereio', 9], [126, 'onde3', 'peniche', 'tomar', 5], [130, 'quem3', 'errata', 'poeta', 9], [136, 'onde4', 'azeitao', 'evora', 5], [140, 'quem4', 'alvejante', 'pintor', 9], [146, 'onde5', 'alcochete', 'montijo', 5], [150, 'quem5', 'comandante', 'piloto', 9]].forEach(function (x) {
        var w = { onde: 1, quem: 1, erros: 0 }; if (x[0] > 116) w.onde2 = 1; if (x[0] > 120) w.quem2 = 1; if (x[0] > 126) w.onde3 = 1; if (x[0] > 130) w.quem3 = 1; if (x[0] > 136) w.onde4 = 1; if (x[0] > 140) w.quem4 = 1; if (x[0] > 146) w.onde5 = 1;
        var c = at(x[0], w), g = c.grana, shut = L.openPhases(c) === x[0] - 1 && L.mundoPorta(c) === x[1], clues = L.mundoPistas(c, L.mundoCaso(x[0] - 1)).length;
        check('Lisboa: phase ' + x[0] + ' waits for its decision (' + x[1] + '); a wrong one costs nothing; the notebook has only this case', shut && clues === x[4] && L.mundoGuess(c, x[3]) === false && L.mundoGuess(c, 'sintra') === null && c.grana === g && L.openPhases(c) === x[0] - 1 && L.mundoGuess(c, x[2]) === true && L.openPhases(c) === x[0] && L.valid(c) === null, clues + ' clues');
      });
      // Lisbon businesses (owner, 23 Dec): the holding or the sale, then a square of her own
      (function () {
        function rich() { var c = at(101, { onde: 0, quem: 0, erros: 0 }); c.biz = { box25: { lvl: 5, stock: 1000, acc: 0, mgr: 0, t: 0, ev: 0 }, padoca: { lvl: 2, stock: 0, acc: 0, mgr: 1, t: 0, ev: 0 }, mate: { lvl: 3, stock: 0, acc: 0, mgr: 0, t: 0, ev: 0 } }; L.setPhase(c, 100); return c; }
        var a = rich(), off = !L.lxReady(a) && !L.lxChoose(a, 'holding'); L.LX.on = true;
        var undec = L.bizCity(a) === 'sp' && L.bizHere(a).some(function (d) { return d.id === 'box25'; }) && !L.bizOpen(a, 'pastelaria');
        var hr = (L.bizRate(a, 'box25') + L.bizRate(a, 'padoca')) * 0.4, g0 = a.grana, sale = L.lxSale(a), v = JSON.parse(JSON.stringify(a)), dead = JSON.parse(JSON.stringify(a));
        check('negócios de Lisboa: hidden while the switch is off; before the choice nothing changes and the new ones stay shut', off && undec && L.lxReady(a) && !L.lxChoose(a, 'x'));
        var ok = L.lxChoose(a, 'holding') && !L.lxChoose(a, 'venda') && a.grana === g0 + 1000 && a.biz.box25.stock === 0;
        a.hunting = false; var g1 = a.grana, rio = L.holdingHourly(a); for (var k = 0; k < 3600; k++) L.tick(a);
        check('negócios de Lisboa: the holding empties the tills once and pays 40% of São Paulo, on top of Rio', ok && Math.abs(a.grana - g1 - hr - rio) <= 2 && a.biz.box25.stock === 0 && L.valid(a) === null, (a.grana - g1) + ' / ' + (hr + rio) + ' ' + ok + ' ' + g0 + ' ' + a.biz.box25.stock + ' ' + L.valid(a));
        var on = JSON.parse(JSON.stringify(a)), of2 = JSON.parse(JSON.stringify(a)); on.lastTick = of2.lastTick = 0; for (k = 0; k < 7200; k++) L.tick(on); L.catchUp(of2, 7200 * 1000);
        check('negócios de Lisboa: offline equals live', on.grana === of2.grana && JSON.stringify(on.lx) === JSON.stringify(of2.lx));
        var gv = v.grana, sold = L.lxChoose(v, 'venda') && v.grana === gv + 1000 + sale && sale === Math.round(hr * 168); v.hunting = false; gv = v.grana; rio = L.holdingHourly(v); for (k = 0; k < 3600; k++) L.tick(v);
        L.setPhase(v, 99); var none = L.bizCity(v) === 'sp' && L.bizHere(v).length === 0 && !L.bizUpgrade(v, 'box25'); L.setPhase(v, 100);
        check('negócios de Lisboa: the sale pays 7 days at once and São Paulo stops', sold && Math.abs(v.grana - gv - rio) <= 2 && none && L.valid(v) === null, sale);
        a.grana = 1e13; var sq = L.bizHere(a), open = L.bizCity(a) === 'lx' && sq.length === 20 && sq.every(function (d) { return d.lx; }) && L.bizOpen(a, 'pastelaria') && !L.bizOpen(a, 'tuktuk') && !L.bizUpgrade(a, 'box25');
        var ga = a.grana; for (k = 0; k < 3600; k++) L.tick(a); var st = a.biz.pastelaria.stock, got = L.bizCollect(a, 'pastelaria'); a.biz.pastelaria.lvl = 5; var hire = L.bizHire(a, 'pastelaria');
        L.setPhase(a, 99); var back = L.bizCity(a) === 'sp' && !L.bizHere(a).some(function (d) { return d.lx; }) && L.bizUpgrade(a, 'box25') && !L.bizHire(a, 'box25'); L.setPhase(a, 100);
        check('negócios de Lisboa: twenty of them, opened by phase, with till and manager; São Paulo is still managed from there', open && st === 1300000000 && got === st && hire && back && L.valid(a) === null, [sq.length, st, open, got, hire, back, L.valid(a)].join(' '));
        var lb = L.BIZ.filter(function (d) { return d.lx; });
        check('negócios de Lisboa: each one opens later, costs more and pays more than the one before; names, decisions and square label', lb.length === 20 && lb.every(function (d, i) { return !!BIZ_SHORT[d.id] && L.BIZ_DEC_NAMES[d.id].length === 3 && (!i || (d.fase > lb[i - 1].fase && d.open > lb[i - 1].open && d.base > lb[i - 1].base)); }));
        delete dead.lx; L.migrate(dead); dead.lx = { route: 'x', sale: 0, acc: 0, paid: 0 }; var bad = L.valid(dead); dead.lx = null; check('negócios de Lisboa: old saves get none; a bad value is refused', bad === 'lx' && L.valid(dead) === null);
        // one screen for every open perrengue
        L.BIZ.forEach(function (d) { if (a.biz[d.id]) a.biz[d.id].ev = 1; }); a.grana = 5e9;
        var ids = L.bizOpenEvs(a).map(function (d) { return d.id; }), keepS = S, keepT = current, keepSel = bizSel, keepMsg = bizMsg;
        S = a; current = 'quiosque'; bizSel = ''; bizMsg = ''; renderPanel(); var ban = !!$('panel').querySelector('[data-act="lot-perrengues"]'); bizSel = 'perrengues'; renderPanel();
        var boxes = $('panel').querySelectorAll('.biz-ev').length; bizAct('bz-eva-mate'); renderPanel(); var after = $('panel').querySelectorAll('.biz-ev').length, txt = bizMsg;
        var sum = 0; L.bizOpenEvs(a).forEach(function (d) { sum += Math.round(L.bizRate(a, d.id) * (L.bizHeld(a, d) ? 0.4 : 1) * d.ev.ah); }); var gb = a.grana, all2 = bizAct('bz-safe'); renderPanel();
        check('perrengues: one screen lists all of them (Rio, São Paulo and Lisbon), solves one by one or all safely, and pays the same', ids.length === 4 && ban && boxes === 4 && after === 3 && /Mate/.test(txt) && all2 && a.grana === gb + sum && !L.bizOpenEvs(a).length && /Tudo resolvido/.test($('panel').textContent) && L.valid(a) === null, [ids.join(), sum, ban, boxes, after, txt, all2, a.grana - gb, L.valid(a)].join(' / '));
        // the risky twin: same rolls and same money as tapping the risky answer one by one
        var twin, sums = true, wins = 0, fails = 0, rk = null;
        for (var ri = 0; ri < 40; ri++) {
          ids.forEach(function (id) { a.biz[id].ev = 1; if (!a.biz[id].mgr) a.biz[id].stock = 1000; }); twin = JSON.parse(JSON.stringify(a)); rk = L.bizRiskAll(a); var one = 0, okN = 0;
          ids.forEach(function (id) { var r = L.bizChoose(twin, id, 'b'); one += r.grana; if (r.win) okN++; });
          sums = sums && rk.n === 4 && rk.list.length === 4 && rk.list.every(function (r) { return r.win ? r.grana > 0 : r.grana <= 0; }) && rk.ok === okN && rk.grana === one && JSON.stringify(a) === JSON.stringify(twin) && L.valid(a) === null; wins += rk.ok; fails += rk.n - rk.ok;
        }
        check('perrengues: risking them all gives the same result as risking one by one, with wins and losses', sums && wins > 0 && fails > 0 && !L.bizOpenEvs(a).length, [sums, wins, fails].join(' / '));
        ids.forEach(function (id) { a.biz[id].ev = 1; }); renderPanel(); var rb = !!$('panel').querySelector('[data-act="bz-risk"]'), rd = bizAct('bz-risk'), rm = bizMsg, re = bizAct('bz-risk'); renderPanel(); var rl = $('panel').querySelectorAll('.perr-r li').length;
        ids.forEach(function (id, i) { a.biz[id].ev = i ? 0 : 1; }); renderPanel(); var r1 = !!$('panel').querySelector('[data-act="bz-risk"]'); a.biz[ids[0]].ev = 0;
        check('perrengues: the risk-all button shows with 2 or more, lists the result of each business, and does nothing when none is open', rb && rd && !re && !r1 && rl === 4 && /certo, .*errado\. Saldo: [+-]/.test(rm), [rb, rd, rm, re, r1, rl].join(' / '));
        // the list survives a visit to another tab; tapping Negócios twice goes back to the square
        var tabB = function (t) { return $('tabs').querySelector('[data-t="' + t + '"]'); }, onT = $('tabs').querySelector('.on'), rows = function () { return $('panel').querySelectorAll('.perr-r li').length; };
        tabB('loja').click(); var away = rows(); tabB('quiosque').click(); var back = rows(); tabB('quiosque').click(); var gone = rows(), sq = !!$('panel').querySelector('.praca-chao');
        check('perrengues: the list of results is still there after a visit to another tab, and leaves when she goes back to the square', !away && back === 4 && !gone && sq, [away, back, gone, sq].join(' / '));
        // every risk lost with empty wallets: "0", never "+0"
        var zero = '', zr; for (var zi = 0; zi < 400 && !zero; zi++) { ids.forEach(function (id) { a.biz[id].ev = 1; a.biz[id].stock = 0; }); a.grana = 0; a.sp.other = 0; bizAct('bz-risk'); if (/^🎲 Nenhum/.test(bizMsg)) zero = bizMsg; }
        check('perrengues: losing them all with nothing in the wallets says "Saldo: 0"', /Saldo: 0 grana/.test(zero) && !/[+]0|-0/.test(zero) && L.valid(a) === null, zero.slice(0, 90));
        // a new perrengue shows above the old list; without one the list stays on top
        ids.forEach(function (id) { a.biz[id].ev = 1; }); current = 'quiosque'; bizSel = 'perrengues'; bizMsg = ''; bizAct('bz-risk'); renderPanel();
        var isUp = function () { var q = $('panel').querySelector('.perr-r'), t = $('panel').querySelector('.biz-ev') || $('panel').querySelector('h3'); return !!q && !!t && !!(q.compareDocumentPosition(t) & 4); };
        var alone = isUp(); a.biz[ids[0]].ev = 1; renderPanel(); var under = !isUp() && rows() === 4 && $('panel').querySelectorAll('.perr-r').length === 1 && $('panel').querySelectorAll('.biz-ev').length === 1;
        check('perrengues: a new one shows above the list of old results', alone && under, [alone, under].join(' / '));
        // erasing the progress takes the old results away (nothing is saved while tabFrozen is on)
        var cf = window.confirm, fz = tabFrozen, asked = 0, noKeep = false, wiped = false; tabFrozen = true;
        try {
          current = 'turma'; renderPanel(); window.confirm = function () { asked++; return false; }; $('panel').querySelector('[data-act="reset"]').click(); noKeep = S === a && bizMsg.indexOf('perr-r') >= 0;
          window.confirm = function () { asked++; return true; }; $('panel').querySelector('[data-act="reset"]').click(); wiped = S !== a && !bizMsg && !bizSel; current = 'quiosque'; renderPanel(); wiped = wiped && !rows() && !!$('panel').querySelector('.praca-chao');
        } finally { window.confirm = cf; tabFrozen = fz; S = a; }
        check('perrengues: "Apagar meu progresso" also clears the old results, and answering no keeps them', asked === 2 && noKeep && wiped, [asked, noKeep, wiped].join(' / '));
        if (onT) onT.click();
        L.lxChoose(dead, 'venda'); dead.biz.box25.ev = 1; check('perrengues: a sold business never shows up', !L.bizOpenEvs(dead).some(function (d) { return d.id === 'box25'; }) && L.bizChoose(dead, 'box25', 'a') === null);
        S = keepS; current = keepT; bizSel = keepSel; bizMsg = keepMsg; fx.length = 0; renderPanel();
      })();
      want.forEach(function (w, n) {
        var id = 93 + n, st = L.STAGES[id], c = at(101 + n, JSON.parse(JSON.stringify(all))), ev = {}; L.setPhase(c, 100 + n); var b0 = c.run.byStage[id] || 0;
        for (var k = 0; k < 3 * 3600; k++) { c.pique = L.PIQUE_MAX; L.tick(c); c.events.forEach(function (x) { ev[x.kind] = 1; }); c.events = []; }
        var h = L.PHASES[100 + n].need / ((c.run.byStage[id] - b0) / 3); time.push((101 + n) + ': ' + h.toFixed(1) + 'h');
        var its = Object.keys(L.GEAR).filter(function (g) { return L.GEAR[g].stage === id; });
        check('Lisboa ' + (101 + n) + ' ' + st.name + ': texts, newspaper, boss, art, three items; its mechanic fires', st.mundo && c.run.stage === id && !!STAGE_INFO[id] && !!JORNAL['ouv' + id] && !!PHASE_STORY[100 + n] && L.hasLine('stage' + id) && L.hasLine('runBoss' + id) && L.hasLine('runBossWin' + id) && !!L.CHASERS[st.boss] && !!F3_SET[id] && SP_ART[id].length === 2 && !!MUNDO_FX[id] && its.length === 3 && !!L.PHASES[100 + n].pista && w.every(function (k) { return ev[k]; }) && L.valid(c) === null, Object.keys(ev).join('+'));
      });
      out.push('INFO Lisboa, time to the goal without stopping: ' + time.join(' · '));
      L.MUNDO.on = was; L.MUNDO.ate = wasAte; L.LX.on = wasLx;
    })();

    // Convite premiado (docs/SPEC.md, 24/12/2026)
    (function () {
      var a = L.newState(0, 901), b = L.newState(0, 902); L.setProfile(a, 'Convida', 'aaaa9010'); L.setProfile(b, 'Chegou', 'bbbb9020'); a.mates = b.mates = 0;
      var ca = L.profileCode(a, 1.8e12), cb = L.profileCode(b, 1.8e12), r1 = L.addFriend(b, ca), r2 = L.addFriend(a, cb);
      check('convite: os dois ganham 5 Mates quando um adiciona o outro', r1.prize === 5 && r2.prize === 5 && a.mates === 5 && b.mates === 5 && L.valid(a) === null);
      var again = L.addFriend(a, L.profileCode(b, 1.8e12 + 6e5)); L.removeFriend(a, 'bbbb9020'); var back = L.addFriend(a, cb), own = L.addFriend(a, ca), bad = L.addFriend(a, 'ROLE1.x');
      check('convite: código novo, tirar e pôr de novo, código próprio e inválido não pagam', !again.prize && !back.prize && !own.prize && !bad.prize && a.mates === 5);
      for (var i = 0; i < 14; i++) { var f = L.newState(0, 910 + i); L.setProfile(f, 'Outro' + i, 'q' + (1000000 + i)); L.addFriend(a, L.profileCode(f, 1.8e12)); }
      check('convite: para em 10 amigos premiados, os outros entram sem prêmio', a.mates === 50 && Object.keys(a.conv).length === 10 && Object.keys(a.friends).length === 15);
      check('convite: aparece nas fases 3, 5, 8, 10, 20 e não nas outras', [2, 3, 4, 5, 6, 8, 9, 10, 11, 20].filter(conviteNaFase).join() === '3,5,8,10,20');
      check('origem: só nomes conhecidos', origem('?de=yt') === 'yt' && origem('?de=zap&amigo=ROLE1.a') === 'zap' && origem('?x=1&de=ig') === 'ig' && origem('?de=ana') === '' && origem('?de=ytx') === '' && origem('') === '');
      check('faixa do topo: configurada como convite, rede de anúncio desligada', !SITE.ad.on && SITE.ad.houseTop.convite === true && typeof window.roleConvite === 'function' && !document.querySelector('.ad-slot iframe'));
      var keepS = S, open0 = $('modal').hidden, t0 = $('mTitle').textContent, m0 = $('mBody').innerHTML, n0 = events.length;
      S = a; codeModal(); var href = $('mBody').querySelector('a').href, dec = decodeURIComponent(href.split('?text=')[1] || ''), pc = L.parseCode(dec.split('amigo=')[1] || '');
      S = L.newState(0, 950); S.profile.nick = ''; convite('topo'); var semNick = !!$('cvNick') && /de%3Dzap/.test($('cvZap').getAttribute('href'));
      S = keepS; $('mTitle').textContent = t0; $('mBody').innerHTML = m0; $('modal').hidden = open0; events.length = Math.min(events.length, n0);
      check('convite: o link leva o código de quem convida; sem apelido oferece os dois caminhos', !!pc && pc.pid === 'aaaa9010' && semNick);
    })();

    // Launch review fixes (owner 2026-12-24, docs/SPEC.md "Launch review fixes")
    (function () {
      check('revisão: Short do YouTube nunca dá prêmio (vidOn na web depende só da rede de anúncio)', !/RoleShorts/.test(String(vidOn)) && vidOn() === false);
      var fa = document.querySelectorAll('.foot a'), hrefs = Array.prototype.map.call(fa, function (a) { return a.getAttribute('href'); }).join(' ');
      check('revisão: rodapé leva à privacidade e ao canal, e não diz mais que tudo é inventado', /privacidade\.html/.test(hrefs) && /youtube\.com\/@Novela\.da\.Fofoca/.test(hrefs) && !/fatos são inventados/.test(document.querySelector('.foot').textContent), hrefs);
      check('revisão: faixa de baixo leva ao canal e o convite diz quando cada um ganha', /youtube\.com\/@/.test(SITE.ad.house.url) && /ele ganha 5 Mates, e você também ao adicionar o código dele/.test(SITE.ad.houseTop.text));
      var keep = null, had = false, ruim = null;
      try { keep = localStorage.getItem(KEY); had = keep !== null; ruim = localStorage.getItem(KEY + '-ruim'); } catch (e) { /* no storage */ }
      var meta0 = meta, copied = false, nul = false;
      try { localStorage.setItem(KEY, '{quebrado'); nul = load() === null; copied = badSave === true && localStorage.getItem(KEY + '-ruim') === '{quebrado'; } catch (e2) { /* no storage */ }
      badSave = false; meta = meta0;
      try { if (had) localStorage.setItem(KEY, keep); else localStorage.removeItem(KEY); if (ruim === null) localStorage.removeItem(KEY + '-ruim'); else localStorage.setItem(KEY + '-ruim', ruim); } catch (e3) { /* no storage */ }
      check('revisão: save ilegível vira cópia guardada antes do jogo novo', nul && copied);
      var before = null, same = false;
      try { localStorage.setItem(KEY, 'marca'); tabFrozen = true; save(); same = localStorage.getItem(KEY) === 'marca'; tabFrozen = false; if (had) localStorage.setItem(KEY, keep); else localStorage.removeItem(KEY); } catch (e4) { tabFrozen = false; }
      check('revisão: aba parada (jogo aberto em outra aba) não grava por cima', same);
      check('revisão: texto de convite sem "jogador de altinha" e trilha diz "Rio" enquanto só o Rio está aberto', !/jogador de altinha/.test(shareText(L.newState(0, 1))) && L.pathLen(L.newState(0, 1)) <= L.SP.rioPhases);
    })();

    // Correções de lançamento (24/12/2026, docs/SPEC.md)
    (function () {
      var a0 = avisos, l0 = avisoLivre, t0 = avisoTimer, log = [];
      avisos = []; avisoLivre = 0; avisoTimer = -1; // -1: no real timer during the check
      avisoPede('evento', function () { log.push('evento'); }); avisoPede('convite', function () { log.push('convite'); }, true); avisoPede('evento', function () { log.push('repetido'); });
      for (var i = 0; i < 500; i++) avisosTick(true); // over 4 minutes with the tutorial open: nothing opens, nothing is dropped
      var held = log.length === 0 && avisos.length === 2;
      avisosTick(false); avisosTick(true); avisosTick(false); var gap = log.length === 0; // free only for a moment: still waits
      avisosTick(false); var one = log.join(); avisosTick(true); avisosTick(false); avisosTick(false);
      check('avisos: esperam o tutorial sem se perder e abrem um de cada vez, convite antes do evento', held && gap && one === 'convite' && log.join() === 'convite,evento' && !avisos.length, log.join());
      avisos = a0; avisoLivre = l0; avisoTimer = t0;
      check('avisos: tutorial aberto ou por abrir segura; já visto, desligado ou sem o arquivo não segura', tutoPending('loading') && tutoPending('interactive', { pending: function () { return true; } }) && !tutoPending('interactive', { pending: function () { return false; } }) && !tutoPending('complete', undefined));
      var ev0 = evNow, k0 = meta.evAviso, had = 'evAviso' in meta, o0 = $('modal').hidden, h0 = $('mTitle').textContent, b0 = $('mBody').innerHTML;
      evNow = { id: 'reveillon', key: 'x', left: 8 }; meta.evAviso = 'x'; $('modal').hidden = true; evIntro(); var shown = !$('modal').hidden && /Réveillon/.test($('mTitle').textContent) && !('evAviso' in meta);
      evNow = null; $('modal').hidden = true; evIntro(); var gone = $('modal').hidden;
      evNow = ev0; if (had) meta.evAviso = k0; $('mTitle').textContent = h0; $('mBody').innerHTML = b0; $('modal').hidden = o0;
      check('avisos: o do evento abre uma vez e é descartado se o evento já acabou', shown && gone);
    })();

    // Avisos e pedido (24/12/2026, docs/SPEC.md)
    (function () {
      var livre0 = overlayOpen(), box = document.createElement('div'); box.setAttribute('role', 'dialog'); box.style.cssText = 'position:fixed;left:0;top:0;width:9px;height:9px'; document.body.appendChild(box);
      var ocup = telaOcupada(); box.className = 'alt-over'; box.removeAttribute('role'); var mini = overlayOpen(); box.remove();
      check('avisos: esperam minijogo e jornal fecharem', !livre0 && ocup && mini && !overlayOpen());
      var a0 = avisos, l0 = avisoLivre, t0 = avisoTimer, p0 = pendingInvite, r0 = inviteRaw, u0 = location.href, o0 = $('modal').hidden, h0 = $('mTitle').textContent, b0 = $('mBody').innerHTML;
      avisos = []; avisoTimer = -1; pendingInvite = { nick: 'Teste', pid: 'zz', level: 3 }; offerInvite();
      showModal('Fase 3 liberada', 'x'); var guardou = avisos.length === 1 && avisos[0].id === 'convite' && !!pendingInvite;
      $('modal').hidden = true; avisoTimer = -1; avisosTick(false); avisosTick(false); var voltou = !$('modal').hidden && $('mTitle').textContent === CONVITE_T;
      inviteTela = null; showModal('Outra', 'x'); var fim = !avisos.length && !pendingInvite;
      avisos = a0; avisoLivre = l0; avisoTimer = t0; pendingInvite = p0; inviteRaw = r0; try { history.replaceState(null, '', u0); } catch (e) { /* fine */ }
      $('mTitle').textContent = h0; $('mBody').innerHTML = b0; $('modal').hidden = o0;
      check('convite: coberto por outra janela volta depois dela; respondido não volta', guardou && voltou && fim, [guardou, voltou, fim].join());
      function comPedido(route, city) { var c = L.newState(0, 970); c.level = 20; c.pedido = { id: 'festa', left: 900, grana: 5000 }; c.grana = 10; if (route) c.sp = { route: route, city: city, other: 7, acc: 0, paid: 0, sale: 0 }; return c; }
      var rio = L.migrate(comPedido('venda', 'rio')), sp = L.migrate(comPedido('venda', 'sp')), hold = L.migrate(comPedido('holding', 'sp')), sem = L.migrate(comPedido()), m0 = L.newState(0, 970).mates;
      check('pedido preso: quem vendeu o Rio recebe uma vez, na carteira do Rio', !rio.pedido && rio.grana === 5010 && rio.sp.other === 7 && !sp.pedido && sp.grana === 10 && sp.sp.other === 5007 && sp.mates === m0 + 1 && L.migrate(sp).sp.other === 5007 && L.valid(sp) === null, [rio.grana, sp.grana, sp.sp.other, L.valid(sp)].join());
      check('pedido em andamento: holding e quem está no Rio não mudam', hold.pedido.left === 900 && hold.sp.other === 7 && sem.pedido.left === 900 && sem.grana === 10);
    })();

    (function () { // sold the Rio businesses: event goals and daily missions stay possible
      function dono(seed, route) { var c = L.newState(0, seed); c.level = 20; c.bossWins = 1; c.kioskLevel = 4; if (route) c.sp = { route: route, city: 'rio', other: 0, acc: 0, paid: 0, sale: 0 }; return c; }
      function meta1(c, day, id) { return L.evGoals(c, L.eventActive(day)).filter(function (g) { return g.id === id; })[0]; }
      var RV = '2026-12-27', CV = '2027-02-06', v = dono(960, 'venda'); L.evEnter(v, RV); L.evEnter(v, CV);
      var gr = meta1(v, RV, 'pratos'), gc = meta1(v, CV, 'pedidos'), pr = gr.prize;
      function bolsas(c, id, n) { c.run.byStage[id] = (c.run.byStage[id] || 0) + n; c.run.escapes += n; }
      bolsas(v, 0, 9); var nine = meta1(v, RV, 'pratos').ready; bolsas(v, 0, 1); v.kills += 200; v.bossWins += 1;
      var pays = ['kills', 'pratos', 'boss'].map(function (id) { return L.evClaim(v, RV, id); }), twice = L.evClaim(v, RV, 'pratos'), after = meta1(v, RV, 'pratos');
      check('vendeu o Rio: no Réveillon os pratos viram 10 bolsas, mesmo prêmio, uma vez, e o Troféu sai', gr.txt === 'Recuperar 10 bolsas no Centro' && gr.need === 10 && !nine && pays[0] > 0 && pays[1] === pr && pays[2] > pays[1] && twice === 0 && after.claimed && /bolsas/.test(after.txt) && L.evTrophies(v).length === 1 && L.valid(v) === null);
      // the goals follow the city she is in (owner, 27 Dec)
      function em(c, id) { L.setPhase(c, L.phaseOf(1, id)); return c; }
      function txts(c) { return L.evGoals(c, L.eventActive(RV)).map(function (g) { return g.txt + (g.ready ? '*' : ''); }).join(' | '); }
      function viaja(seed) { var c = L.newState(0, seed); c.level = 60; c.bossWins = 2; c.feitas = 130; c.run.level = 500; c.grana = 1e9; c.mundo = { onde: 1, quem: 1, onde2: 1, quem2: 1, onde3: 1, quem3: 1, onde4: 1, quem4: 1, onde5: 1, quem5: 1, erros: 0 }; for (var q = 0; q < L.STAGES.length; q++) c.run.byStage[q] = 40; L.spChoose(c, 'holding'); return c; }
      var spOn = L.SP.on; L.SP.on = true; var w = viaja(961), SPID = L.STAGES.filter(function (g) { return g.sp && !g.mundo; })[0].id, LXID = L.STAGES.filter(function (g) { return g.mundo; })[0].id; L.SP.on = spOn;
      L.setArea(w, 0); L.evEnter(w, RV); var tr = txts(w), cr = L.evCity(w); L.setArea(w, 1); em(w, SPID); var ts = txts(w), cs = L.evCity(w); em(w, LXID); var tl = txts(w), cl = L.evCity(w);
      check('Réveillon por cidade: Rio, São Paulo e Portugal têm metas próprias, e nada começa pronto', cr === 'rio' && cs === 'sp' && cl === 'lx' && /orla.*Seu Tião.*Arrastão/.test(tr) && /10 bolsas em São Paulo \| Fazer 3 pedidos no Camelô do Terminal \| Virar o ano com 50 bolsas em São Paulo/.test(ts) && /10 bolsas em Portugal \| Fazer 3 pedidos no Camelô do Terminal \| Virar o ano com 50 bolsas em Portugal/.test(tl) && !/\*/.test(tr + ts + tl) && L.evText(w, 'reveillon').name === 'Réveillon no Tejo', [cr, cs, cl, tr, ts, tl].join(' / '));
      w.run.byStage[LXID] += 10; var a1 = txts(w); em(w, SPID); var a2 = txts(w); // met in Portugal: still ready in São Paulo
      w.grana = 1e9; L.buyMates(w, 5); L.buyMates(w, 5); w.pique = 10; L.buyBiscoito(w); w.run.byStage[SPID] += 50; w.run.escapes += 60;
      var pg = ['kills', 'pratos', 'boss'].map(function (id) { return L.evClaim(w, RV, id); }), again = L.evClaim(w, RV, 'kills'); L.setArea(w, 0); var fimT = L.evGoals(w, L.eventActive(RV)).every(function (g) { return g.claimed && g.have === g.need; });
      check('Réveillon por cidade: meta cumprida continua cumprida ao viajar; paga uma vez e dá um só Troféu', /10 bolsas em Portugal\*/.test(a1) && /10 bolsas em Portugal\*/.test(a2) && pg[0] > 0 && pg[1] === pg[0] && pg[2] === 5 * pg[0] && again === 0 && fimT && L.evTrophies(w).length === 1 && L.valid(w) === null, [a1, a2, pg.join(), again, fimT, L.valid(w)].join(' / '));
      var old = viaja(962), oe = L.evEnter(old, RV); old.ev[oe.key].start = { kills: 0, bags: 0, pratos: 0, pedidos: 0, boss: 0, rei: 0 }; old.ev[oe.key].claimed = { kills: 1 }; delete old.lanches; old = L.migrate(JSON.parse(JSON.stringify(old))); L.setArea(old, 1); em(old, SPID);
      var before = txts(old); L.evEnter(old, RV); var og = L.evGoals(old, L.eventActive(RV)); // a save that entered the event before this change
      check('Réveillon por cidade: save que já estava no evento guarda o que recebeu e conta as bolsas daqui para a frente', !/São Paulo\*/.test(before) && og[0].claimed && og[1].have === 0 && L.evClaim(old, RV, 'kills') === 0 && old.ev[oe.key].start.bagsSp > 0 && L.valid(old) === null, [before, JSON.stringify(og), L.valid(old)].join(' / '));
      // sold Rio: bags of São Paulo do not meet the orders goal; one already met before the change still pays, once
      function vend(seed) { var c = viaja(seed); c.sp.route = 'venda'; L.setArea(c, 1); em(c, SPID); return c; }
      var nv = vend(963); L.evEnter(nv, RV); bolsas(nv, SPID, 10); var g1 = L.evGoals(nv, L.eventActive(RV));
      var ov = vend(964), ok1 = L.evEnter(ov, RV).key; ov.ev[ok1].start = { kills: 0, bags: 0, pratos: 0, pedidos: 0, boss: 0, rei: 0 }; ov.run.escapes = 12; ov = L.migrate(JSON.parse(JSON.stringify(ov))); L.evEnter(ov, RV); L.evEnter(ov, RV);
      var g2 = L.evGoals(ov, L.eventActive(RV))[1], p1 = L.evClaim(ov, RV, 'pratos'), p2 = L.evClaim(ov, RV, 'pratos');
      check('Réveillon por cidade: vendeu o Rio, bolsa de São Paulo não cumpre os pedidos; meta que já estava pronta ainda paga, uma vez', g1[0].ready && !g1[1].ready && /Camelô/.test(g1[1].txt) && g2.ready && p1 > 0 && p2 === 0 && L.evTrophies(w)[0].name === 'Troféu da Virada' && L.valid(ov) === null && L.valid(nv) === null, [JSON.stringify(g1), JSON.stringify(g2), p1, p2, L.valid(ov)].join(' / '));
      check('vendeu o Rio: no Carnaval os Pedidos viram 1 Arrastão e as três metas são diferentes', gc.txt === 'Desmontar 1 Arrastão' && gc.need === 1 && meta1(v, CV, 'pedidos').ready && L.evGoals(v, L.eventActive(CV)).map(function (g) { return g.txt; }).filter(function (t, i, l) { return l.indexOf(t) === i; }).length === 3);
      var same = [null, 'holding'].every(function (r) { var c = dono(961, r); L.evEnter(c, RV); L.evEnter(c, CV); return meta1(c, RV, 'pratos').txt === 'Pedir 3 pratos no quiosque do Seu Tião' && meta1(c, RV, 'pratos').need === 3 && meta1(c, CV, 'pedidos').txt === 'Fazer 2 Pedidos no quiosque' && meta1(c, CV, 'pedidos').need === 2; });
      check('com quiosque (sem São Paulo ou na holding): metas do evento iguais às de antes', same);
      var m1 = dono(962), m2 = dono(963), m3 = dono(964); [m1, m2, m3].forEach(function (c) { L.evEnter(c, RV); }); m1.dishCount += 3; m2.dishCount += 3; m3.dishCount += 2; bolsas(m3, 0, 4);
      var got = L.evClaim(m1, RV, 'pratos'); [m1, m2, m3].forEach(function (c) { c.sp = { route: 'venda', city: 'rio', other: 0, acc: 0, paid: 0, sale: 0 }; bolsas(c, 0, 50); });
      check('evento já começado: prêmio pego antes da venda não paga de novo, meta pronta ainda paga, bolsas contam desde o começo', got > 0 && meta1(m1, RV, 'pratos').claimed && L.evClaim(m1, RV, 'pratos') === 0 && /pratos/.test(meta1(m2, RV, 'pratos').txt) && L.evClaim(m2, RV, 'pratos') === got && L.evClaim(m3, RV, 'pratos') === got);
      var vend = 0, comDish = 0, igual = true, ref = L.MISSIONS.dish.ok;
      for (var i = 0; i < 60; i++) {
        var day = new Date(Date.UTC(2026, 11, 26 + i)).toISOString().slice(0, 10), a = dono(970), b = dono(970), h = dono(970, 'holding'), h2 = dono(970, 'holding'), z = dono(970, 'venda');
        L.dailyStart(a, day); L.dailyStart(h, day); L.dailyStart(z, day);
        L.MISSIONS.dish.ok = function (s) { return s.kioskLevel >= 2; }; L.dailyStart(b, day); L.dailyStart(h2, day); L.MISSIONS.dish.ok = ref; // the rule before this fix
        if (JSON.stringify(a.daily) !== JSON.stringify(b.daily) || JSON.stringify(h.daily) !== JSON.stringify(h2.daily)) igual = false;
        if (a.daily.tasks.some(function (t) { return t.id === 'dish'; })) comDish += 1;
        if (z.daily.tasks.length !== 3 || z.daily.tasks.some(function (t) { return t.id === 'dish' || t.id === 'collect'; })) vend += 1;
      }
      check('missão do prato: nunca sorteada para quem vendeu; 60 dias iguais aos de antes para os outros', vend === 0 && igual && comDish > 0, comDish + ' dias com prato para quem tem quiosque');
      function comPrato(others) { var c = dono(965, 'venda'); c.daily = { day: RV, chest: false, tasks: [{ id: 'dish', need: 1, base: 0, done: false }].concat(others) }; return c; }
      var s1 = comPrato([{ id: 'kills', need: 70, base: 0, done: true }, { id: 'bags', need: 5, base: 0, done: false }]); s1.run.escapes = 5; L.migrate(s1); var t1 = s1.daily.tasks[0];
      s1.bestiary['pombo-brigao'] = 500; var c1 = L.claimMission(s1, 0), c2 = L.claimMission(s1, 2), bau = L.claimChest(s1);
      var s2 = comPrato([]); s2.dishCount = 1; L.migrate(s2); var s3 = comPrato([]); s3.sp = null; L.migrate(s3); var s4 = comPrato([]); s4.daily.tasks[0].done = true; L.migrate(s4);
      check('save com a missão do prato impossível: vira outra que não repete e o baú do dia abre', t1.id === 'pombo' && c1 > 0 && c2 > 0 && !!bau && L.valid(s1) === null);
      check('missão do prato já cumprida, já paga ou com quiosque: não é trocada', [s2, s3, s4].every(function (c) { return c.daily.tasks[0].id === 'dish'; }) && L.claimMission(s2, 0) > 0);
      var sv = L.newState(0, 966), on0 = L.SP.on; L.SP.on = true; sv.feitas = L.SP.rioPhases; sv.bossWins = 2; sv.level = 60; sv.kioskLevel = 5; sv.daily = { day: RV, chest: false, tasks: [{ id: 'dish', need: 1, base: 0, done: false }] };
      var sold = L.spChoose(sv, 'venda'); L.SP.on = on0;
      check('vender com a missão do prato aberta já troca a missão na hora', sold && sv.daily.tasks.length === 1 && sv.daily.tasks[0].id === 'bags', String(sold));
    })();

    (function () { // the opening link must not give up because of another footer link
      var x = new XMLHttpRequest(), t = ''; try { x.open('GET', 'opening.js?t=' + Date.now(), false); x.send(); t = x.status === 200 ? x.responseText : ''; } catch (e) { /* t stays empty */ }
      check('rodapé: "Ver abertura" só desiste se o próprio link já existe', /querySelector\('\.ab-link'\)\) return/.test(t) && /className = 'intro-link ab-link'/.test(t) && !/querySelector\('\.intro-link'\)/.test(t));
    })();

    (function () { // invite texts say the real rule
      var keepS = S, cur0 = current, o0 = $('modal').hidden, t0 = $('mTitle').textContent, b0 = $('mBody').innerHTML, n0 = events.length;
      S = L.newState(0, 980); S.profile.nick = ''; convite('turma'); var jan = $('mBody').textContent; current = 'turma'; renderPanel(); var tur = $('panel').textContent;
      S = keepS; current = cur0; renderPanel(); $('mTitle').textContent = t0; $('mBody').innerHTML = b0; $('modal').hidden = o0; events.length = Math.min(events.length, n0);
      var regra = /amigo ganha 5 Mates.*Adicionar.*Você ganha 5 quando adicionar o código/;
      check('Turma e "Chame um amigo": dizem quando cada um ganha; sem "Em breve: amigos" e sem guildas', regra.test(tur) && regra.test(jan) && !/Em breve: amigos|guilda/i.test(tur + jan), jan.slice(0, 200));
    })();

    (function () { // counting: visible time added up, and the arrival of a new device
      function run(parts) { var o = { at: 0, on: parts[0][1], ms: 0, n: 0 }, now = 0, got = []; parts.forEach(function (p) { sessStep(o, now, p[1]).forEach(function (k) { got.push(k); }); for (var i = 0; i < p[0]; i++) { now += 1000; sessStep(o, now, p[1]).forEach(function (k) { got.push(k + '@' + now / 1000); }); } }); return got.join(); }
      check('sessão: 1, 5 e 15 min visíveis contam uma vez cada', run([[4000, true]]) === 'sess-1m@60,sess-5m@300,sess-15m@900', run([[4000, true]]));
      check('sessão: soma os pedaços visíveis e ignora o tempo escondido', run([[40, true], [500, false], [20, true], [900, false]]) === 'sess-1m@560' && run([[59, true], [5000, false]]) === '' && run([[5000, false]]) === '');
      var o = { at: 0, on: true, ms: 0, n: 0 }, z = sessStep(o, 3600000, true), back = sessStep(o, 1000, true);
      check('sessão: aparelho suspenso soma no máximo 5 s e relógio atrasado não tira tempo', z.length === 0 && back.length === 0 && o.ms === 5000);
      function loja(full) { var d = {}; return { getItem: function (k) { return d[k] || null; }, setItem: function (k, v) { if (full) throw new Error('cheio'); d[k] = v; } }; }
      check('novo: só conta depois de um toque; aparelho já contado segue contando', !contaNovo({ first: null }, false) && contaNovo({ first: null }, true) && contaNovo({ first: '2026-12-01' }, false));
      check('novo: F5, Ctrl+R, Cmd+R e Shift sozinho não contam; Espaço, Enter, Escape, Tab e setas contam', !teclaJoga({ key: 'F5' }) && !teclaJoga({ key: 'r', ctrlKey: true }) && !teclaJoga({ key: 'r', metaKey: true }) && !teclaJoga({ key: 'Shift' }) && !teclaJoga({}) && [' ', 'Enter', 'Escape', 'Tab', 'ArrowUp', 'a'].every(function (k) { return teclaJoga({ key: k }); }));
      var fm = { vinda: 1 }, f9 = ficouAgora(fm, 9999), f10 = ficouAgora(fm, 10000), f11 = ficouAgora(fm, 20000);
      check('ficou 10 s: uma vez, e só para aparelho que chegou novo', !f9 && f10 && !f11 && !ficouAgora({ first: '2026-12-01' }, 60000));
      var a = loja(), first = chegouAgora(true, a), again = chegouAgora(true, a);
      check('chegou: uma vez por aparelho novo; com save ou sem poder guardar a marca não conta', first && !again && !chegouAgora(false, loja()) && !chegouAgora(true, loja(true)));
    })();

    (function () {
      var lx = L.BIZ.filter(function (d) { return d.lx; }), sem = lx.filter(function (d) { return !IMG_KNOWN['biz-' + d.id] || !IMG_KNOWN['barraca-' + d.id]; });
      check('negócios de Lisboa: os 20 têm cartão com foto e barraca', lx.length === 20 && sem.length === 0, sem.map(function (d) { return d.id; }).join());
    })();

    window.__roleSelftest = { pass: pass, lines: out };
    showModal(pass ? 'Self-test: PASS' : 'Self-test: FAIL', '<pre style="white-space:pre-wrap;font-size:12px">' + out.join('\n') + '</pre>');
  }
