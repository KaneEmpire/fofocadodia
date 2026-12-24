/* Rolê: rewarded video spot with our own Novela da Fofoca Shorts, embedded straight from YouTube.
   Owner, 2026-12-02: "watch to the end = prize", the 8 most recent shorts (shorts.json, written by
   tools/update_shorts.py at every publish), real names OK in this spot only, a small test until AdSense is approved.
   Nothing is copied: the YouTube player plays the video by id (youtube-nocookie).
   Prize only when the video ends AND it was really watched (>= 90% of its length, counted from small steps of
   playback time, so jumping ahead does not count). "Fechar" closes with no prize.
   game.js calls window.RoleShorts.ready() and window.RoleShorts.play(opts). Off in ?selftest and with ?noshorts;
   window.RoleShorts.enough() is the pure watched-time rule, also checked by the self-test.
   2026-12-24 (owner, launch review): the game no longer gives a prize for watching (YouTube API policy III.F: no
   rewards for views), so game.js only calls play({ intro: true }) before a minigame. The player keeps YouTube's own
   controls and nothing covers it. The prize path below stays only for the self-test of the watched-time rule. */
(function () {
  'use strict';
  var q = location.search;
  var cap = window.Capacitor, app = !!(cap && cap.isNativePlatform && cap.isNativePlatform()); // no Shorts in the phone app: Play rules (owner, 3 Dec)
  var off = app || /[?&](selftest|noshorts)/.test(q);
  var NEED = 0.9;       // share of the video that must be watched
  var STEP_MAX = 1.6;   // a playback step bigger than this (s) is a jump, not watching
  var KEY = 'role_shorts_i';
  var list = [], channel = 'https://www.youtube.com/@Novela.da.Fofoca';

  function enough(watched, duration) { return duration > 0 && watched >= NEED * duration; }
  function step(last, cur) { var d = cur - last; return d > 0 && d <= STEP_MAX ? d : 0; }

  var api = { ready: function () { return !off && list.length > 0; }, play: play, enough: enough, step: step };
  window.RoleShorts = api;
  if (off) return;

  try {
    fetch('shorts.json?d=' + new Date().toISOString().slice(0, 10), { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || !Array.isArray(j.shorts)) return;
        list = j.shorts.filter(function (s) { return s && /^[A-Za-z0-9_-]{11}$/.test(s.id); }).slice(0, 8);
        if (/^https:\/\/www\.youtube\.com\/@[\w.-]+$/.test(j.channel || '')) channel = j.channel;
      }).catch(function () { /* no list: the spot stays "Em breve" */ });
  } catch (e) { /* old browser */ }

  var css = document.createElement('style');
  css.textContent =
    '.shv{position:fixed;inset:0;z-index:9500;background:rgba(10,8,24,.96);display:flex;flex-direction:column;align-items:center;padding:calc(8px + env(safe-area-inset-top)) 10px 10px;box-sizing:border-box;font:600 14px/1.3 system-ui,sans-serif;color:#fff}' +
    '.shv-top{width:100%;max-width:440px;display:flex;align-items:center;gap:8px;margin-bottom:6px}' +
    '.shv-top b{flex:1;font-size:13px}.shv-top b span{color:#ffe850}' +
    '.shv-x{background:rgba(255,255,255,.12);color:#fff;border:1px solid rgba(255,255,255,.5);border-radius:8px;padding:8px 12px;font:700 13px system-ui,sans-serif;cursor:pointer}' +
    '.shv-bar{width:100%;max-width:440px;height:6px;background:rgba(255,255,255,.2);border-radius:3px;overflow:hidden;margin-bottom:8px}' +
    '.shv-bar i{display:block;height:100%;width:0;background:#97C459;transition:width .25s}' +
    '.shv-box{position:relative;flex:1;min-height:0;aspect-ratio:9/16;max-width:100%;background:#000;border-radius:12px;overflow:hidden}' +
    '.shv-box iframe,.shv-box>div{position:absolute;inset:0;width:100%;height:100%;border:0}' +
    '.shv-ch{display:block;margin-top:8px;padding:10px 14px;border-radius:10px;background:#d8182a;color:#fff;border:2px solid #fff;font:800 13px system-ui,sans-serif;text-decoration:none}' +
    '.shv-go{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font:900 18px/1.1 "Arial Black",Impact,sans-serif;color:#ffe850;background:#d8182a;border:3px solid #fff;box-shadow:0 4px 0 #600,0 0 0 3px #000;padding:14px 20px;cursor:pointer;white-space:nowrap}' +
    '.shv-end{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:18px;text-align:center;background:rgba(10,8,24,.92)}' +
    '.shv-end h4{margin:0;font:900 22px/1.15 "Arial Black",Impact,sans-serif;color:#ffe850}' +
    '.shv-end a,.shv-end button{display:block;width:100%;max-width:260px;box-sizing:border-box;padding:12px;border-radius:10px;font:800 14px system-ui,sans-serif;text-decoration:none;cursor:pointer}' +
    '.shv-end a{background:#d8182a;color:#fff;border:2px solid #fff}.shv-end button{background:#fff;color:#141028;border:2px solid #141028}' +
    '.shv-cap{max-width:440px;width:100%;margin-top:6px;font-size:11px;color:rgba(255,255,255,.7);text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}';
  document.head.appendChild(css);

  var apiWait = null;
  function loadApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (apiWait) return apiWait;
    apiWait = new Promise(function (ok, bad) {
      var prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = function () { if (prev) try { prev(); } catch (e) { /* ignore */ } ok(); };
      var s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = function () { apiWait = null; bad(); };
      document.head.appendChild(s);
      setTimeout(function () { if (!(window.YT && window.YT.Player)) { apiWait = null; bad(); } }, 12000);
    });
    return apiWait;
  }

  function nextIndex() {
    var i = 0;
    try { i = (parseInt(localStorage.getItem(KEY), 10) || 0) % list.length; localStorage.setItem(KEY, String((i + 1) % list.length)); } catch (e) { i = Math.floor(Math.random() * list.length); }
    return i;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* opts: { prize: 'texto do prêmio', onReward: fn() -> texto do ganho, onNoVideo: fn(), hit: fn(name) }
     or, before a minigame: { intro: true, onClose: fn(), hit } (can be skipped at once, no prize) */
  function play(opts) {
    if (!api.ready() || document.querySelector('.shv')) return false;
    var hit = opts.hit || function () {};
    var tries = 0, idx = nextIndex(), player = null, timer = null, watched = 0, last = 0, done = false, started = false;
    var box = document.createElement('div');
    box.className = 'shv';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', opts.intro ? 'Vídeo antes do jogo' : 'Vídeo com prêmio');
    box.innerHTML =
      '<div class="shv-top"><b>' + (opts.intro ? 'Antes do jogo: <span>Novela da Fofoca</span>' : 'Assista até o fim e ganhe <span>' + esc(opts.prize || 'um prêmio') + '</span>') + '</b><button class="shv-x" type="button">' + (opts.intro ? 'Pular ▶' : 'Fechar') + '</button></div>' +
      '<div class="shv-bar"><i></i></div>' +
      '<div class="shv-box"><div id="shvPlayer"></div><button class="shv-go" type="button" hidden>▶ Começar</button></div>' +
      '<div class="shv-cap"></div>' +
      '<a class="shv-ch" href="' + esc(channel) + '" target="_blank" rel="noopener">▶ Novela da Fofoca no YouTube</a>';
    document.body.appendChild(box);
    var bar = box.querySelector('.shv-bar i'), go = box.querySelector('.shv-go'), cap = box.querySelector('.shv-cap');
    box.querySelector('.shv-ch').addEventListener('click', function () { hit('canal-short'); });

    function close() {
      clearInterval(timer);
      try { if (player) player.destroy(); } catch (e) { /* ignore */ }
      document.removeEventListener('keydown', onKey);
      if (box.parentNode) { box.parentNode.removeChild(box); if (opts.intro && opts.onClose) opts.onClose(); }
    }
    function closedEarly() { if (!done && started) hit(opts.intro ? 'short-intro-skip' : 'short-closed'); close(); }
    function onKey(e) { if (e.key === 'Escape') closedEarly(); }
    box.querySelector('.shv-x').addEventListener('click', closedEarly);
    document.addEventListener('keydown', onKey);

    function tick() {
      if (!player || !player.getCurrentTime) return;
      var cur = player.getCurrentTime() || 0, d = player.getDuration() || 0;
      watched += step(last, cur); last = cur;
      if (d > 0) bar.style.width = Math.min(100, 100 * watched / (NEED * d)) + '%';
    }
    function finish() {
      if (opts.intro) { done = true; close(); return; }
      clearInterval(timer); tick();
      var d = player.getDuration() || 0;
      if (!enough(watched, d)) { // reached the end by jumping: watch again from the start
        cap.textContent = 'Pulou um pedaço: assista o vídeo inteiro para ganhar.';
        watched = 0; last = 0; player.seekTo(0, true); player.playVideo(); timer = setInterval(tick, 250);
        return;
      }
      done = true; hit('short-done');
      var got = '';
      try { got = opts.onReward ? opts.onReward() : ''; } catch (e) { /* the game shows its own message */ }
      var end = document.createElement('div');
      end.className = 'shv-end';
      end.innerHTML = '<h4>' + esc(got || 'Prêmio na conta!') + '</h4>' +
        '<p>Gostou da fofoca? Tem vídeo novo todo dia.</p>' +
        '<a href="' + esc(channel) + '" target="_blank" rel="noopener">▶ Siga a Novela da Fofoca no YouTube</a>' +
        '<button type="button">Voltar ao rolê</button>';
      box.querySelector('.shv-box').appendChild(end);
      end.querySelector('a').addEventListener('click', function () { hit('short-channel'); });
      end.querySelector('button').addEventListener('click', close);
      box.querySelector('.shv-x').textContent = 'Voltar';
    }
    function nextVideo() {
      tries++;
      if (tries >= list.length) { close(); if (opts.onNoVideo) opts.onNoVideo(); return; }
      idx = (idx + 1) % list.length; watched = 0; last = 0;
      cap.textContent = list[idx].title || '';
      player.loadVideoById(list[idx].id);
    }

    cap.textContent = list[idx].title || '';
    loadApi().then(function () {
      if (!box.parentNode) return;
      player = new window.YT.Player('shvPlayer', {
        host: 'https://www.youtube-nocookie.com',
        videoId: list[idx].id,
        playerVars: { controls: 1, playsinline: 1, rel: 0, iv_load_policy: 3 },
        events: {
          onReady: function () { go.hidden = false; try { player.playVideo(); } catch (e) { /* needs a tap */ } },
          onStateChange: function (e) {
            var S = window.YT.PlayerState;
            if (e.data === S.PLAYING) {
              go.hidden = true;
              if (!started) { started = true; hit(opts.intro ? 'short-intro' : 'short-start'); }
              clearInterval(timer); timer = setInterval(tick, 250);
            } else if (e.data === S.PAUSED) { clearInterval(timer); } // YouTube's own controls resume it
            else if (e.data === S.ENDED && !done) finish();
          },
          onError: function () { nextVideo(); }
        }
      });
    }, function () { close(); if (opts.onNoVideo) opts.onNoVideo(); });

    go.addEventListener('click', function () { if (player && player.playVideo) player.playVideo(); });
    return true;
  }
})();
