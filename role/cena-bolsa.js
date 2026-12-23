/* Rolê: the B.O.L.S.A. reveal (docs/PILOTO_BOLSA.md, part B). Video made by tools/virada/make_virada.py.
   Played by mundo.js when the player opens the bag after phase 100. Open with ?virada, or call RoleVirada.play(done). */
(function () {
  'use strict';
  function play(done) {
    if (document.querySelector('.virada')) return;
    var before = document.activeElement, box = document.createElement('div'), css = document.createElement('style');
    css.textContent = '.virada{position:fixed;inset:0;z-index:9999;background:#0A0A22;display:flex;align-items:center;justify-content:center}.virada video{width:100%;height:100%;object-fit:contain}' +
      '.virada button{position:absolute;font:900 20px/1 "Arial Black",Impact,sans-serif;color:#14102a;background:#FFC93C;border:4px solid #14102a;border-radius:12px;box-shadow:0 0 0 3px #fff,0 7px 0 #14102a;padding:16px 24px;cursor:pointer}' +
      '.virada .go{left:50%;top:80%;transform:translate(-50%,-50%);white-space:nowrap}.virada .skip{right:14px;top:calc(14px + env(safe-area-inset-top));font-size:13px;padding:12px 14px;min-height:44px;box-shadow:none;border-width:2px;opacity:.88}.virada button:focus-visible{outline:4px solid #3FF0D8;outline-offset:3px}';
    box.className = 'virada'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'A verdade sobre a bolsa');
    box.innerHTML = '<video src="video/virada.mp4" poster="video/virada-poster.jpg" playsinline preload="auto"></video><button class="go">ABRIR A BOLSA ▶</button><button class="skip">Pular ›</button>';
    box.appendChild(css); document.body.appendChild(box);
    var v = box.querySelector('video'), go = box.querySelector('.go');
    function close() { document.removeEventListener('keydown', key); v.pause(); box.remove(); if (before && before.focus) before.focus(); if (done) done(); }
    function key(e) { if (e.key === 'Escape') close(); }
    go.onclick = function () { go.hidden = true; go.style.display = 'none'; var p = v.play(); if (p && p.catch) p.catch(function () { go.style.display = ''; }); };
    box.querySelector('.skip').onclick = close; v.onended = close; document.addEventListener('keydown', key); go.focus();
  }
  window.RoleVirada = { play: play };
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]virada\b/.test(location.search)) play(); // only on this PC until approved
})();
