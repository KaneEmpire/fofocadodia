/* Rolê: the opening video (video/abertura.mp4, made by tools/make_opening.py).
   Self-contained: adds its own overlay and styles, touches nothing in game.js.
   Plays once on the first visit, behind an "APERTE START" button (browsers block autoplay with sound).
   "Ver abertura" in the footer plays it again. Skipped in ?selftest and with ?nointro. */
(function () {
  'use strict';
  var KEY = 'role_intro_v1';
  var q = location.search;
  if (q.indexOf('selftest') >= 0 || q.indexOf('nointro') >= 0) return;

  function seen() { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
  function markSeen() { try { localStorage.setItem(KEY, '1'); } catch (e) { /* private mode: fine */ } }

  var css = document.createElement('style');
  css.textContent =
    '.intro{position:fixed;inset:0;z-index:9999;background:#000;display:flex;align-items:center;justify-content:center}' +
    '.intro video{width:100%;height:100%;object-fit:contain;background:#000;image-rendering:pixelated}' +
    '.intro .go{position:absolute;left:50%;top:78%;transform:translate(-50%,-50%);font:900 22px/1 "Arial Black",Impact,sans-serif;' +
    'letter-spacing:1px;color:#ffe850;background:#d8182a;border:3px solid #fff;box-shadow:0 5px 0 #600,0 0 0 3px #000;' +
    'padding:16px 26px;white-space:nowrap;cursor:pointer;animation:introBlink 1s steps(2) infinite}' +
    '.intro .go:active{transform:translate(-50%,-46%);box-shadow:0 2px 0 #600,0 0 0 3px #000}' +
    '.intro .skip{position:absolute;right:12px;top:calc(12px + env(safe-area-inset-top));font:700 14px/1 system-ui,sans-serif;' +
    'color:#fff;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.6);border-radius:6px;padding:9px 13px;cursor:pointer}' +
    '@keyframes introBlink{50%{color:#fff}}' +
    '.intro-link{background:none;border:0;color:inherit;text-decoration:underline;font:inherit;cursor:pointer;padding:0;margin-left:6px}';
  document.head.appendChild(css);

  function play(auto) {
    if (document.querySelector('.intro')) return;
    var box = document.createElement('div');
    box.className = 'intro';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Abertura do Rolê');
    var v = document.createElement('video');
    v.src = 'video/abertura.mp4';
    v.poster = 'video/abertura-poster.jpg';
    v.preload = 'metadata';
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    var go = document.createElement('button');
    go.className = 'go';
    go.textContent = 'APERTE START ▶';
    var skip = document.createElement('button');
    skip.className = 'skip';
    skip.textContent = auto ? 'Pular abertura ›' : 'Fechar ›';
    box.appendChild(v); box.appendChild(go); box.appendChild(skip);
    document.body.appendChild(box);

    function count(k) { try { if (auto && window.__roleHit) window.__roleHit(k); } catch (e) { /* counting never breaks the opening */ } } // first visit only
    // The 16:9 video is letterboxed: the button goes in the free band under it, or, when the video fills the
    // window (wide screens), at 80% of its height, above the caption drawn at the bottom of the frame.
    function place() {
      var W = box.clientWidth, H = box.clientHeight; if (!W || !H) return;
      var vh = Math.min(H, W * 9 / 16), top = (H - vh) / 2, below = H - (top + vh);
      go.style.top = Math.round(below >= 90 ? top + vh + below / 2 : top + vh * 0.8) + 'px';
    }
    function close() {
      markSeen();
      try { v.pause(); } catch (e) { /* ignore */ }
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', place);
      if (box.parentNode) box.parentNode.removeChild(box);
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    function start() {
      go.style.display = 'none';
      count('abertura-start');
      var p = v.play();
      if (p && p.catch) p.catch(function () { go.style.display = ''; });
    }
    go.addEventListener('click', start);
    skip.addEventListener('click', function () { count('abertura-pulou'); close(); });
    v.addEventListener('ended', function () { count('abertura-fim'); close(); });
    v.addEventListener('error', close);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', place);
    place();
    if (!auto) start();
    else viu(0);
    // abertura-viu: the first-visit opening stayed on a visible screen for 2 s. Once per device, only if the mark could be stored.
    function viu(ms) {
      if (!box.parentNode) return;
      if (ms < 2000) { setTimeout(function () { viu(document.hidden ? ms : ms + 500); }, 500); return; }
      try { if (localStorage.getItem('role_intro_viu') === '1') return; localStorage.setItem('role_intro_viu', '1'); } catch (e) { return; }
      count('abertura-viu');
    }
  }

  function addLink() {
    var foot = document.querySelector('.foot');
    if (!foot || foot.querySelector('.ab-link')) return; // its own class: other footer links share .intro-link
    var b = document.createElement('button');
    b.className = 'intro-link ab-link';
    b.type = 'button';
    b.textContent = 'Ver abertura';
    b.addEventListener('click', function () { play(false); });
    foot.appendChild(b);
  }

  addLink();
  if (!seen()) play(true);
  window.__roleIntro = play; // lets the local check open it again
})();
