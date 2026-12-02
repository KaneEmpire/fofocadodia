/* Rolê: screen, controls, saving and counting. Rules live in logic.js. */
(function () {
  'use strict';
  var L = window.RoleLogic;
  var SITE = window.ROLE_SITE || {};
  var KEY = 'role-save-v1';
  var host = location.hostname;
  var isLocal = host === 'localhost' || host === '127.0.0.1' || host === '' || location.protocol === 'file:';
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- counting (same free service as Fofoca do Dia; no cookie, no personal data) ---------- */
  var COUNT_URL = 'https://abacus.jasoncameron.dev/hit/';
  var events = [];
  if (isLocal) window.__roleEvents = events;
  function hit(key) {
    var ns = (SITE.counter || {}).abacus;
    if (isLocal) { events.push(key); return; }
    if (!ns || !/^[a-z0-9-]+$/.test(ns) || !/^[a-z0-9-]+$/.test(key)) return;
    try { fetch(COUNT_URL + ns + '/' + key, { keepalive: true, cache: 'no-store' }).catch(function () {}); } catch (e) {}
  }
  /* ---------- banner (owner, 2 Dec: "um banner da adsterra em algum lugar que nao atrapalhe o jogo") ----------
     One 320x50 space at the very bottom, under the tab bar and above the footer line, far from every game button.
     Off by default: Adsterra refused fofocadodia.com.br and its only unit belongs to kaneempire.github.io, and its
     tested ads were all betting sites (the game is 14+). Until the owner gets a unit for this domain, the space
     shows our own banner. Ad code runs in a frame that cannot send the game page elsewhere. */
  function setupAd() {
    var cfg = SITE.ad || {}, app = $('app'), foot = document.querySelector('.foot');
    if (!app || !foot || document.querySelector('.ad-slot')) return;
    var w = cfg.width || 320, h = cfg.height || 50;
    var slot = document.createElement('aside');
    slot.className = 'ad-slot';
    slot.setAttribute('aria-label', 'Publicidade');
    slot.innerHTML = '<small>Publicidade</small><div class="ad-box" style="width:' + w + 'px;height:' + h + 'px"></div>';
    app.insertBefore(slot, foot);
    var box = slot.querySelector('.ad-box');
    var house = cfg.house || { text: '🔎 Jogue também: Fofoca do Dia, o caça-palavras da fofoca', url: 'https://fofocadodia.com.br/' };
    function houseAd() {
      box.innerHTML = '';
      var a = document.createElement('a');
      a.className = 'ad-house'; a.href = house.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = house.text;
      a.addEventListener('click', function () { hit('house-ad'); });
      box.appendChild(a);
    }
    if (!cfg.on || !cfg.html || isLocal || /[?&]selftest/.test(location.search)) { houseAd(); return; }
    var f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox'); // no top navigation
    f.title = 'Publicidade'; f.width = w; f.height = h; f.scrolling = 'no';
    f.srcdoc = '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;overflow:hidden}</style></head><body>' + cfg.html + '</body></html>';
    box.appendChild(f);
    hit('adnet');
  }
  setupAd();
  function brDate(t) { return new Date(t - 3 * 3600 * 1000).toISOString().slice(0, 10); } // Brasília, UTC-3
  function daysBetween(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); }

  /* ---------- save / load ---------- */
  var meta = { first: null, lastPlay: null, ret1: false, ret7: false };
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (d && d.meta) meta = d.meta;
      return d && d.state && d.state.v === 1 ? L.migrate(d.state) : null;
    } catch (e) { return null; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ state: S, meta: meta })); } catch (e) {}
  }
  function notePlay() {
    var today = brDate(Date.now());
    if (meta.lastPlay === today) return;
    if (!meta.first) { meta.first = today; hit('new-' + today); }
    else {
      var gap = daysBetween(meta.first, today);
      if (!meta.ret1 && gap >= 1 && gap <= 6) { meta.ret1 = true; hit('ret1-' + today); }
      if (!meta.ret7 && gap >= 7 && gap <= 13) { meta.ret7 = true; hit('ret7-' + today); }
    }
    meta.lastPlay = today;
    hit('play-' + today);
    save();
  }

  /* ---------- art: final PNGs if present, drawn placeholders if not ---------- */
  var IMG = {};
  ['altinha', 'bola', 'item-bola-murcha', 'item-bola-plastico', 'item-bola-couro', 'item-bola-pro', 'item-bola-autografada', 'item-bola-ouro', 'capoeirista', 'pombo-brigao', 'ladrao-canga', 'ambulante', 'agua-viva', 'sol-de-rachar', 'guarda-sol', 'vala', 'ressaca', 'barata-voadora', 'assaltante', 'chefe-arrastao', 'fundo-copacabana', 'quiosque', 'fundo-ouvidor', 'fundo-ouvidor-loop', 'porteiros', 'bancaria', 'bancaria-sem-bolsa', 'trombadao', 'trombadao-bolsa', 'rei-ouvidor', 'rei-ouvidor-bolsa'].forEach(function (id) {
    // A busy host (the private playtest page) sometimes drops a few of the 24 requests; retry before giving up,
    // otherwise that enemy stays as the old placeholder drawing for the whole session.
    var tries = 0, base = (SITE.artDir || 'art/game/') + id + '.png';
    function loadArt() {
      var im = new Image();
      im.onload = function () { IMG[id] = im; };
      im.onerror = function () { tries += 1; if (tries <= 4) setTimeout(loadArt, 800 * tries); };
      im.src = tries ? base + '?r=' + tries : base;
    }
    loadArt();
  });

  /* ---------- state ---------- */
  var S = load();
  var fresh = !S;
  if (!S) S = L.newState(Date.now());
  if (isLocal) window.__roleState = function () { return S; }; // local preview only: lets the art check put any villain on stage
  var summary = L.catchUp(S, Date.now());
  S.events = [];
  save();

  /* ---------- drawing ---------- */
  var cv = $('stage'), cx = cv.getContext('2d');
  var W = cv.width, H = cv.height, GROUND = 430;
  var fx = [];        // floating hit words
  var anim = { kick: 0, hurt: 0, ko: 0, shot: 0, shotMiss: false };
  var ballRest = null, aim = null; // where the hero's ball rests and where the enemy is, set while drawing
  var t0 = performance.now();

  function outline(w) { cx.lineWidth = w || 5; cx.strokeStyle = '#2C2C2A'; cx.lineJoin = 'round'; cx.lineCap = 'round'; }
  function blob(x, y, r, fill) { cx.beginPath(); cx.arc(x, y, r, 0, Math.PI * 2); cx.fillStyle = fill; cx.fill(); outline(); cx.stroke(); }
  function rect(x, y, w, h, fill, r) {
    cx.beginPath();
    if (cx.roundRect) cx.roundRect(x, y, w, h, r || 8); else cx.rect(x, y, w, h);
    cx.fillStyle = fill; cx.fill(); outline(); cx.stroke();
  }

  var scrollX = 0;
  function drawOuvidor(t) {
    var loop = IMG['fundo-ouvidor-loop'], bg = IMG['fundo-ouvidor'];
    if (loop) { // seamless panorama: repeat it side by side
      var tw = H * loop.width / loop.height, lo = scrollX % tw;
      for (var lx = -lo; lx < W; lx += tw) cx.drawImage(loop, lx, 0, tw, H);
      return;
    }
    if (bg) { // single picture: normal + mirrored copy, repeating every 2 widths so the edges always meet
      var off = scrollX % (2 * W);
      cx.drawImage(bg, -off, 0, W, H);
      cx.save(); cx.translate(2 * W - off, 0); cx.scale(-1, 1); cx.drawImage(bg, 0, 0, W, H); cx.restore();
      cx.drawImage(bg, 2 * W - off, 0, W, H);
      return;
    }
    cx.fillStyle = '#FAEEDA'; cx.fillRect(0, 0, W, H);
    var o = scrollX % 120;
    for (var b = -1; b < 8; b++) { // old two-storey shopfronts
      var bx = b * 120 - o, col = ['#F0997B', '#FAC775', '#85B7EB', '#97C459'][(b + Math.floor(scrollX / 120) + 40) % 4];
      rect(bx, 120, 116, 270, col, 4);
      rect(bx + 14, 160, 34, 50, '#fff', 4); rect(bx + 66, 160, 34, 50, '#fff', 4);
      rect(bx + 30, 290, 56, 100, '#5F5E5A', 4);
    }
    cx.fillStyle = '#B4B2A9'; cx.fillRect(0, 390, W, H - 390); outline(4); cx.beginPath(); cx.moveTo(0, 390); cx.lineTo(W, 390); cx.stroke();
    cx.strokeStyle = '#888780'; cx.lineWidth = 2; cx.beginPath();
    var so = scrollX % 40;
    for (var sx = -40; sx < W + 40; sx += 40) for (var sy = 410; sy < H; sy += 30) { cx.moveTo(sx - so + (sy % 60 ? 20 : 0), sy); cx.lineTo(sx - so + (sy % 60 ? 20 : 0), sy + 26); }
    cx.stroke();
  }

  // Ouvidor stages: weather and light drawn over the street (no new art needed).
  var STAGE_INFO = [
    'Hora do almoço. Roubaram a bolsa dentro do restaurante! Uma multidão no caminho: ela escolhe direita ou esquerda.',
    'Liquidação de Natal: sacolas, Papai Noel de loja e fila do presente. Duas multidões no caminho. Ladrão mais rápido, grana ×2,2.',
    'Toró de Verão: chão molhado, tropeço custa mais caro... mas o ladrão também escorrega! Ladrão mais rápido, grana ×4.',
    'Sexta à Noite: mesas na calçada, roda de samba e três multidões. No escuro ele some mais rápido. Grana ×7.'
  ];
  function bulbs(y, colors, t, sag) {
    var gap = 46, o = scrollX % gap;
    cx.strokeStyle = '#2C2C2A'; cx.lineWidth = 2; cx.beginPath();
    for (var x = -gap; x < W + gap; x += 6) { var yy = y + sag * Math.pow(Math.sin(((x + o) / (gap * 4)) * Math.PI), 2); if (x === -gap) cx.moveTo(x, yy); else cx.lineTo(x, yy); }
    cx.stroke();
    for (var b = -1; b < W / gap + 2; b++) {
      var bx = b * gap - o, by = y + sag * Math.pow(Math.sin(((bx + o) / (gap * 4)) * Math.PI), 2) + 7;
      var on = Math.floor(t / 400 + b) % 3 !== 0;
      cx.fillStyle = colors[(b + 40 + Math.floor(scrollX / gap)) % colors.length];
      cx.globalAlpha = on ? 1 : 0.35; cx.beginPath(); cx.arc(bx, by, 6, 0, Math.PI * 2); cx.fill();
      if (on) { cx.globalAlpha = 0.25; cx.beginPath(); cx.arc(bx, by, 14, 0, Math.PI * 2); cx.fill(); }
      cx.globalAlpha = 1;
    }
  }
  function drawStageBack(t) {
    var st = S.run.stage || 0;
    if (st === 1) bulbs(146, ['#E24B4A', '#97C459', '#FAC775', '#85B7EB'], t, 26);
    else if (st === 2) {
      cx.fillStyle = 'rgba(30,45,80,.45)'; cx.fillRect(0, 0, W, H);
      var po = scrollX % 260; cx.fillStyle = 'rgba(160,190,230,.55)';
      for (var px = -260; px < W + 260; px += 260) { cx.beginPath(); cx.ellipse(px - po + 90, RUN_GROUND + 18, 70, 9, 0, 0, Math.PI * 2); cx.fill(); }
    } else if (st === 3) {
      cx.fillStyle = 'rgba(12,14,48,.55)'; cx.fillRect(0, 0, W, H);
      bulbs(146, ['#FAC775', '#FFE7A8'], t, 18);
    }
  }
  function drawStageFront(t) {
    if ((S.run.stage || 0) !== 2) return;
    cx.strokeStyle = 'rgba(200,220,255,.55)'; cx.lineWidth = 2; cx.beginPath();
    for (var i = 0; i < 70; i++) { var x = (i * 97 + t * 0.9) % (W + 60) - 30, y = (i * 53 + t * 1.4) % (H + 40) - 40; cx.moveTo(x, y); cx.lineTo(x - 8, y + 22); }
    cx.stroke();
  }

  function drawBackground(t) {
    if (S.area === 1) { drawOuvidor(t); return; }
    if (IMG['fundo-copacabana']) { cx.drawImage(IMG['fundo-copacabana'], 0, 0, W, H); return; }
    cx.fillStyle = '#85B7EB'; cx.fillRect(0, 0, W, H);
    blob(620, 80, 38, '#FAC775');
    // clouds drift
    var cl = (t / 60) % (W + 200);
    [[120, 70], [400, 110], [650, 50]].forEach(function (c) {
      var x = ((c[0] + cl) % (W + 200)) - 100;
      cx.fillStyle = '#fff'; cx.beginPath(); cx.ellipse(x, c[1], 50, 18, 0, 0, Math.PI * 2); cx.fill();
    });
    // hills, with the sugarloaf-shaped peak and a tiny generic statue silhouette far away
    cx.beginPath(); cx.moveTo(0, 300); cx.lineTo(60, 230); cx.lineTo(110, 250); cx.lineTo(160, 190); cx.lineTo(230, 300); cx.closePath();
    cx.fillStyle = '#639922'; cx.fill(); outline(4); cx.stroke();
    cx.strokeStyle = '#2C2C2A'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(160, 190); cx.lineTo(160, 178); cx.moveTo(154, 183); cx.lineTo(166, 183); cx.stroke();
    cx.beginPath(); cx.moveTo(470, 300); cx.bezierCurveTo(480, 170, 530, 150, 548, 175); cx.bezierCurveTo(565, 200, 575, 260, 590, 300); cx.closePath();
    cx.fillStyle = '#3B6D11'; cx.fill(); outline(4); cx.stroke();
    cx.beginPath(); cx.moveTo(390, 300); cx.quadraticCurveTo(410, 240, 430, 300); cx.closePath(); cx.fillStyle = '#27500A'; cx.fill(); outline(4); cx.stroke();
    // buildings
    for (var b = 0; b < 9; b++) { var bx = 230 + b * 26, bh = 40 + (b * 37) % 50; rect(bx, 300 - bh, 24, bh, b % 2 ? '#F1EFE8' : '#D3D1C7', 2); }
    // sea with moving waves
    cx.fillStyle = '#1D9E75'; cx.fillRect(0, 300, W, 70); outline(4); cx.beginPath(); cx.moveTo(0, 300); cx.lineTo(W, 300); cx.stroke();
    cx.strokeStyle = '#E1F5EE'; cx.lineWidth = 3; cx.beginPath();
    var off = (t / 25) % 60;
    for (var x = -60; x < W + 60; x += 60) { cx.moveTo(x + off, 330); cx.quadraticCurveTo(x + off + 15, 322, x + off + 30, 330); cx.quadraticCurveTo(x + off + 45, 338, x + off + 60, 330); }
    cx.stroke();
    // sand
    cx.fillStyle = '#FAEEDA'; cx.fillRect(0, 370, W, H - 370); outline(4); cx.beginPath(); cx.moveTo(0, 370); cx.lineTo(W, 370); cx.stroke();
    // wave promenade, stylised
    cx.fillStyle = '#fff'; cx.fillRect(0, 490, W, 70);
    cx.strokeStyle = '#2C2C2A'; cx.lineWidth = 7; cx.beginPath();
    for (var px = 0; px < W; px += 80) { cx.moveTo(px, 525); cx.quadraticCurveTo(px + 20, 505, px + 40, 525); cx.quadraticCurveTo(px + 60, 545, px + 80, 525); }
    cx.stroke();
    outline(4); cx.beginPath(); cx.moveTo(0, 490); cx.lineTo(W, 490); cx.stroke();
  }

  function drawHero(t) {
    var x = 190, bob = Math.sin(t / 180) * 6, kick = anim.kick, ko = S.faintLeft > 0;
    var heroImg = IMG.altinha || IMG.capoeirista;
    if (heroImg) {
      cx.save(); if (ko) { cx.translate(x, GROUND); cx.rotate(-Math.PI / 2); cx.translate(-x, -GROUND); }
      var ih = 230, iw = ih * heroImg.width / heroImg.height, hx = x - iw / 2 + kick * 12, hy = GROUND - ih + bob;
      cx.drawImage(heroImg, hx, hy, iw, ih); cx.restore();
      // ball split out of the sprite by tools/split_ball.py: centre (0.878, 0.100) of the sprite, 0.157 of its height
      ballRest = ko ? { x: x + 70, y: GROUND - 18, r: 18, ko: true } : { x: hx + iw * 0.878, y: hy + ih * 0.1, r: ih * 0.157 / 2 };
      return;
    }
    cx.save();
    if (ko) { cx.translate(x, GROUND); cx.rotate(-Math.PI / 2); cx.translate(-x, -GROUND); }
    var y = GROUND + bob;
    // legs (one kicks)
    outline(9);
    cx.beginPath(); cx.moveTo(x - 6, y - 70); cx.lineTo(x - 30, y); cx.stroke();
    var kx = x + 20 + kick * 70, ky = y - 10 - kick * 70;
    cx.beginPath(); cx.moveTo(x + 6, y - 70); cx.lineTo(kx, ky); cx.stroke();
    // pants
    rect(x - 22, y - 95, 44, 32, '#FFFFFF', 8);
    rect(x - 24, y - 100, 48, 9, ['#D3D1C7', '#FAC775', '#EF9F27', '#378ADD', '#639922', '#7F77DD'][S.cord], 3);
    // torso
    rect(x - 20, y - 150, 40, 52, ['#E24B4A', '#F0997B', '#5DCAA5', '#85B7EB', '#444441'][S.abada], 10);
    // arms
    outline(8); cx.beginPath(); cx.moveTo(x - 16, y - 140); cx.lineTo(x - 44, y - 112 - kick * 20); cx.moveTo(x + 16, y - 140); cx.lineTo(x + 40, y - 160 + kick * 30); cx.stroke();
    // head
    blob(x, y - 175, 24, '#BA7517');
    cx.fillStyle = '#2C2C2A'; cx.beginPath(); cx.arc(x + 8, y - 178, 3.5, 0, Math.PI * 2); cx.fill();
    cx.lineWidth = 3; cx.beginPath(); cx.arc(x + 6, y - 168, 8, 0.2, 1.4); cx.stroke();
    cx.restore();
  }

  var ENEMY_LOOK = {
    'ladrao-canga': { body: '#F0997B', head: '#BA7517', size: 0.9, person: true },
    'ambulante': { body: '#EF9F27', head: '#BA7517', size: 0.9, person: true },
    'guarda-sol': { body: '#E24B4A', head: '#FAC775', size: 0.9, fly: true },
    'agua-viva': { body: '#AFA9EC', head: '#CECBF6', size: 1, sea: 0.35 },
    'sol-de-rachar': { body: '#FAC775', head: '#EF9F27', size: 0.9, sky: true }, // takes the place of the sun in the Copacabana background
    'vala': { body: '#185FA5', head: '#378ADD', size: 1.1, sea: 0.3 },
    'ressaca': { body: '#1D9E75', head: '#5DCAA5', size: 1.75, sea: 0.28 }, // sea: share of the sprite hidden under the water
    'pombo-brigao': { body: '#B4B2A9', head: '#888780', size: 0.7 },
    'barata-voadora': { body: '#854F0B', head: '#633806', size: 0.75, fly: true },
    'assaltante': { body: '#5F5E5A', head: '#F0997B', size: 1 },
    'chefe-arrastao': { body: '#D4537E', head: '#D85A30', size: 1.45 }
  };

  function drawEnemy(t) {
    var e = S.enemy; aim = null; if (!e) return;
    var look = ENEMY_LOOK[e.id], s = look.size, x = 520 + anim.hurt * 18, y = GROUND, top = 999;
    if (look.fly) y -= 90 + Math.sin(t / 120) * 14;
    if (look.sky && IMG[e.id]) {
      // Sol de Rachar fights from the sky: drawn over the background sun (centre about 676,86 on the 720x560 stage).
      var sh = 200, sw = sh * IMG[e.id].width / IMG[e.id].height, sx = 676 + anim.hurt * 10, sy = 90 + Math.sin(t / 300) * 5;
      cx.save(); if (e.viral) { cx.shadowColor = '#FAC775'; cx.shadowBlur = 30; }
      cx.drawImage(IMG[e.id], sx - sw / 2, sy - sh / 2, sw, sh); cx.restore(); top = 0;
    } else if (look.sea && IMG[e.id]) {
      // Sea villains rise out of the water in the Copacabana background (sea band y 306-372 on the stage):
      // clip at the waterline so the bottom stays under water, then foam in front.
      var WATER = 364, qh = 150 * s, qw = qh * IMG[e.id].width / IMG[e.id].height, qx = 560 + anim.hurt * 14;
      var rise = Math.sin(t / 420) * 6, qy = WATER + qh * look.sea + rise;
      cx.save(); cx.beginPath(); cx.rect(0, 0, W, WATER); cx.clip();
      if (e.viral) { cx.shadowColor = '#FAC775'; cx.shadowBlur = 30; }
      cx.drawImage(IMG[e.id], qx - qw / 2, qy - qh, qw, qh); cx.restore();
      cx.save(); cx.fillStyle = 'rgba(255,255,255,.92)'; cx.strokeStyle = '#2C2C2A'; cx.lineWidth = 2;
      for (var fi = 0; fi < 6; fi++) {
        var fx0 = qx - qw * 0.55 + fi * qw * 0.22, fr = 9 + ((fi * 7) % 5) + Math.sin(t / 150 + fi) * 2;
        cx.beginPath(); cx.ellipse(fx0, WATER - 2, fr * 1.6, fr, 0, Math.PI, 0); cx.fill(); cx.stroke();
      }
      cx.restore(); top = qy - qh;
    } else if (IMG[e.id]) {
      var h = (look.person || e.id === 'assaltante' || e.id === 'chefe-arrastao') ? 230 * s : 150 * s, w = h * IMG[e.id].width / IMG[e.id].height;
      cx.save(); if (e.viral) { cx.shadowColor = '#FAC775'; cx.shadowBlur = 30; }
      cx.drawImage(IMG[e.id], x - w / 2, y - h, w, h); cx.restore(); top = y - h;
    } else if (e.id === 'assaltante' || e.id === 'chefe-arrastao') {
      outline(9 * s); cx.beginPath(); cx.moveTo(x - 10 * s, y - 70 * s); cx.lineTo(x - 18 * s, y); cx.moveTo(x + 10 * s, y - 70 * s); cx.lineTo(x + 18 * s, y); cx.stroke();
      rect(x - 26 * s, y - 100 * s, 52 * s, 34 * s, e.id === 'chefe-arrastao' ? '#FAC775' : '#378ADD', 8);
      rect(x - 24 * s, y - 155 * s, 48 * s, 58 * s, e.viral ? '#FAC775' : look.body, 10);
      if (e.id === 'chefe-arrastao') { cx.strokeStyle = '#EF9F27'; cx.lineWidth = 5; cx.beginPath(); cx.arc(x, y - 150 * s, 16 * s, 0.2, Math.PI - 0.2); cx.stroke(); }
      blob(x, y - 180 * s, 24 * s, look.head);
      rect(x - 22 * s, y - 202 * s, 44 * s, 10 * s, '#2C2C2A', 3);
      if (e.id === 'chefe-arrastao') rect(x - 18 * s, y - 186 * s, 36 * s, 9 * s, '#2C2C2A', 4);
    } else {
      blob(x, y - 50 * s, 50 * s, e.viral ? '#FAC775' : look.body);
      blob(x - 40 * s, y - 95 * s, 28 * s, e.viral ? '#EF9F27' : look.head);
      cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(x - 48 * s, y - 100 * s, 7 * s, 0, Math.PI * 2); cx.fill();
      cx.fillStyle = '#2C2C2A'; cx.beginPath(); cx.arc(x - 50 * s, y - 100 * s, 3.5 * s, 0, Math.PI * 2); cx.fill();
      outline(4); cx.beginPath(); cx.moveTo(x - 60 * s, y - 112 * s); cx.lineTo(x - 40 * s, y - 106 * s); cx.stroke();
      if (look.fly) { cx.fillStyle = 'rgba(255,255,255,.7)'; cx.beginPath(); cx.ellipse(x + 10 * s, y - 100 * s, 45 * s, 18 * s, -0.5 + Math.sin(t / 40) * 0.3, 0, Math.PI * 2); cx.fill(); outline(3); cx.stroke(); }
    }
    aim = look.sky ? { x: 676, y: 90 } : look.sea ? { x: 560, y: Math.max(250, top + 60) } : { x: 520, y: Math.max(150, Math.min(400, (top + (look.fly ? y : GROUND)) / 2)) };
    // enemy health bar and name
    // keep the bar and name above the sprite's head (tall sprites like the boss)
    var bw = 150, bx = 520 - bw / 2, by = Math.max(34, Math.min(120, top - 24));
    rect(bx, by, bw, 14, '#F1EFE8', 6);
    cx.fillStyle = e.viral ? '#EF9F27' : '#E24B4A'; cx.fillRect(bx + 2, by + 2, Math.max(0, (bw - 4) * e.hp / e.maxHp), 10);
    cx.fillStyle = '#2C2C2A'; cx.font = 'bold 20px system-ui'; cx.textAlign = 'center';
    cx.fillText((e.viral ? 'VIRAL · ' : '') + L.ENEMIES[e.id].name, 520, by - 8);
  }

  // The altinha ball: juggled above the knee; on each hit it flies to the enemy and back (over his head on a miss).
  function drawBall(t) {
    if (!IMG.bola || !IMG.altinha || !ballRest) return;
    var b = ballRest, r = b.r, bx = b.x, by = b.y;
    if (b.ko) { /* hero knocked out: the ball lies on the sand */ }
    else if (anim.shot > 0 && aim) {
      var p = 1 - anim.shot, u = p < 0.5 ? p / 0.5 : (1 - p) / 0.5;
      var tx = aim.x - 40, ty = anim.shotMiss ? aim.y - 120 : aim.y;
      bx = b.x + (tx - b.x) * u; by = b.y + (ty - b.y) * u - Math.sin(u * Math.PI) * 70;
    } else by = b.y - Math.abs(Math.sin(t / 260)) * 26;
    cx.save(); cx.translate(bx, by); cx.rotate(b.ko ? 0 : t / 120);
    var gear = IMG[icBola(S.cord)] || IMG.bola; // the ball he bought in the Loja (falls back to the sprite's ball)
    cx.drawImage(gear, -r, -r, r * 2, r * 2); cx.restore();
  }

  var RUN_GROUND = 515;
  function drawPerson(img, x, h, fill, t, flip) {
    var GROUND = RUN_GROUND, bob = Math.abs(Math.sin(t / 90)) * -10;
    if (img) {
      var w = h * img.width / img.height;
      cx.save(); cx.translate(x, 0); if (flip) cx.scale(-1, 1);
      cx.drawImage(img, -w / 2, GROUND - h + bob, w, h); cx.restore(); return GROUND - h;
    }
    var y = GROUND + bob, leg = Math.sin(t / 70) * 22;
    outline(9); cx.beginPath(); cx.moveTo(x, y - 70); cx.lineTo(x - leg, y); cx.moveTo(x, y - 70); cx.lineTo(x + leg, y); cx.stroke();
    rect(x - 20, y - 150, 40, 82, fill, 10);
    blob(x, y - 175, 24, '#BA7517');
    return y - 200;
  }
  function drawPorteiro(x, t) { // doorman of the restaurant: placeholder drawing until there is art
    if (IMG.porteiros) return drawPerson(IMG.porteiros, x, 230, '#2C2C2A', t, true);
    drawPerson(null, x, 220, '#2C2C2A', t); drawPerson(null, x + 60, 220, '#2C2C2A', t + 120);
    rect(x - 16, RUN_GROUND - 196, 32, 10, '#E24B4A', 3); rect(x + 44, RUN_GROUND - 196, 32, 10, '#E24B4A', 3);
  }
  function drawRun(t) {
    var r = S.run, c = L.CHASERS[r.chaser], heroX = 250;
    if (r.phase === 'return') { // back to the restaurant, doormen behind her (she now runs left)
      drawPerson(IMG.bancaria, 330, 225, '#378ADD', t, true);
      drawPorteiro(520, t);
    } else {
      var thiefX = r.stun > 0 ? 900 : heroX + 80 + r.gap * 11;
      // chasing: the thief has the bag, she is empty-handed (falls back to the old pictures if the new ones are missing)
      if (thiefX < W + 120) drawPerson(IMG[r.chaser + '-bolsa'] || IMG[r.chaser], thiefX, c.boss ? 250 : 220, c.boss ? '#FAC775' : '#5F5E5A', t + 40);
      drawPerson(IMG['bancaria-sem-bolsa'] || IMG.bancaria, heroX, 225, '#378ADD', t);
    }
    // progress: restaurant to the end of the street
    var bw = 520, bx = (W - bw) / 2, by = 26;
    rect(bx - 14, by - 12, bw + 28, 112, 'rgba(255,255,255,.88)', 14);
    rect(bx, by, bw, 18, '#F1EFE8', 8);
    var prog = r.phase === 'return' ? (r.ret / L.RUN.returnSec) * Math.min(1, r.dist / L.RUN.length) : Math.min(1, r.dist / L.RUN.length);
    cx.fillStyle = '#1D9E75'; cx.fillRect(bx + 3, by + 3, Math.max(0, (bw - 6) * prog), 12);
    cx.fillStyle = '#2C2C2A'; cx.font = 'bold 18px system-ui'; cx.textAlign = 'left';
    cx.fillText('Restaurante', bx, by + 40); cx.textAlign = 'right'; cx.fillText(r.phase === 'return' ? '← voltando com a bolsa' : 'Fim do Ouvidor · ' + Math.max(0, Math.round(L.RUN.length - r.dist)) + ' m', bx + bw, by + 40);
    cx.textAlign = 'center'; cx.font = 'bold 20px system-ui';
    var msg;
    if (r.stun > 0) msg = 'Sumiu na multidão... nova tentativa em ' + r.stun + 's';
    else if (r.phase === 'return') msg = 'Voltando ao restaurante · porteiros atrás dela!';
    else msg = (c.boss ? 'CHEFE · ' : '') + c.name + ' a ' + Math.round(r.gap) + ' m com a bolsa!' + (S.sun > 0 ? ' ☀' : '');
    cx.fillText(msg, W / 2, 92);
  }

  function drawFx(dt) {
    for (var i = fx.length - 1; i >= 0; i--) {
      var f = fx[i]; f.life -= dt; f.y -= dt * 0.05;
      if (f.life <= 0) { fx.splice(i, 1); continue; }
      cx.save(); cx.translate(f.x, f.y); cx.rotate(f.rot);
      cx.font = '900 ' + f.size + 'px system-ui'; cx.textAlign = 'center';
      cx.lineWidth = 8; cx.strokeStyle = '#2C2C2A'; cx.strokeText(f.text, 0, 0);
      cx.fillStyle = f.color; cx.fillText(f.text, 0, 0); cx.restore();
    }
  }
  function pop(text, color, size, x, y) { fx.push({ text: text, color: color || '#FAC775', size: size || 42, x: x || 430, y: y || 230, rot: (Math.random() - 0.5) * 0.5, life: 900 }); }

  function drawStatus() {
    if (S.hunting && S.pique > 0) return;
    cx.fillStyle = 'rgba(255,255,255,.85)'; rect(W / 2 - 200, 180, 400, 70, 'rgba(255,255,255,.92)', 14);
    cx.fillStyle = '#2C2C2A'; cx.font = 'bold 24px system-ui'; cx.textAlign = 'center';
    cx.fillText(S.pique <= 0 ? 'Sem pique: descansando na sombra' : 'Rolê pausado', W / 2, 223);
  }

  var lastFrame = performance.now();
  function frame(now) {
    var dt = now - lastFrame; lastFrame = now;
    anim.kick = Math.max(0, anim.kick - dt / 250);
    anim.hurt = Math.max(0, anim.hurt - dt / 300);
    var shotBefore = anim.shot; anim.shot = Math.max(0, anim.shot - dt / 800);
    if (shotBefore > 0.5 && anim.shot <= 0.5 && !anim.shotMiss) anim.hurt = 1; // the ball reaches the enemy
    var t = now - t0;
    cx.clearRect(0, 0, W, H);
    if (S.area === 1 && S.hunting && S.pique > 0 && !S.run.stun) scrollX += dt * (S.run.phase === 'return' ? -0.35 : 0.35);
    if (scrollX < 0) scrollX += 100000;
    drawBackground(t);
    if (S.area === 1) { drawStageBack(t); drawRun(S.hunting && S.pique > 0 && !S.run.stun ? t : 0); drawStageFront(t); }
    else { drawEnemy(t); drawHero(t); drawBall(t); }
    drawFx(dt);
    drawStatus();
    requestAnimationFrame(frame);
  }

  /* ---------- live loop ---------- */
  var WORDS = ['PÁ!', 'TUM!', 'VAPT!', 'POW!', 'TOMA!', 'CRÁS!'];
  function handleEvents() {
    var evs = S.events.splice(0);
    evs.forEach(function (ev) {
      if (ev.kind === 'kill') { if (Math.random() < 0.25) tv('kill'); }
      else if (ev.kind === 'viral') { tv('viral'); pop('VIRAL!', '#FAC775', 54, 520, 90); }
      else if (ev.kind === 'boss') { tv('boss'); pop('ARRASTÃO!', '#E24B4A', 50, 360, 160); }
      else if (ev.kind === 'bossWin') {
        tv('bossWin'); pop('VITÓRIA!', '#97C459', 60, 360, 200); hit('boss-win');
      }
      else if (ev.kind === 'faint') { tv('faint'); }
      else if (ev.kind === 'level') { tv('level'); pop('NÍVEL ' + ev.extra + '!', '#AFA9EC', 48, 190, 160); }
      else if (ev.kind === 'tired') { tv('tired'); }
      else if (ev.kind === 'mate') { pop('GLUB!', '#5DCAA5', 34, 190, 210); }
      else if (ev.kind === 'escape') { if (Math.random() < 0.4) tv('escape'); pop('POLÍCIA! +' + ev.extra.grana, '#97C459', 42, 470, 170); }
      else if (ev.kind === 'caught') { tv('caught'); pop('SUMIU!', '#E24B4A', 46, 400, 190); }
      else if (ev.kind === 'alert') { if (Math.random() < 0.5) tv('alert'); pop('ROUBARAM MINHA BOLSA!', '#E24B4A', 30, 300, 200); }
      else if (ev.kind === 'fork') { var fr = ev.extra !== 'left'; tv(ev.extra === 'medal' ? 'forkMedal' : fr ? 'forkRight' : 'forkLeft'); pop(fr ? 'DIREITA!' : 'ESQUERDA...', fr ? '#97C459' : '#F09595', 48, 300, 180); }
      else if (ev.kind === 'spray') { tv('spray'); pop('PSSSHHH! ATCHIM!', '#E24B4A', 38, 430, 170); }
      else if (ev.kind === 'grab') { tv(Math.random() < 0.5 ? 'grab' : 'porteiros'); pop('PEGOU A BOLSA!', '#FAC775', 44, 360, 170); }
      else if (ev.kind === 'runBoss') { tv('runBoss'); pop('REI DO OUVIDOR!', '#E24B4A', 46, 360, 170); }
      else if (ev.kind === 'runBossWin') { tv('runBossWin'); pop('VITÓRIA!', '#97C459', 60, 360, 200); hit('run-boss-win'); }
      else if (ev.kind === 'runLevel') {
        tv('runLevel'); pop('NÍVEL ' + ev.extra + '!', '#AFA9EC', 48, 470, 160);
      }
      else if (ev.kind === 'garcom') { pop('RASTEIRA DO GARÇOM!', '#97C459', 30, 520, 200); if (Math.random() < 0.3) tv('garcom'); }
      else if (ev.kind === 'slip') { pop('ESCORREGOU!', '#85B7EB', 40, 520, 200); if (Math.random() < 0.3) tv('slip'); }
      else if (ev.kind === 'tip') { $('tvLine').textContent = '"' + L.tip(ev.extra, Math.random()) + '"'; }
      else if (ev.kind === 'miss') { if (IMG.bola) { anim.shot = 1; anim.shotMiss = true; } pop('OLHA O MATE TIGRÃO!', '#EF9F27', 26, 360, 150); if (Math.random() < 0.25) tv('miss'); }
      else if (ev.kind === 'bola') { pop('BOLADA!', '#F09595', 40, 190, 170); tv('bola'); }
      else if (ev.kind === 'burn') { pop('INSOLAÇÃO! -1min', '#EF9F27', 30, 190, 200); if (Math.random() < 0.3) tv('burn'); }
      else if (ev.kind === 'biscoito') { tv('biscoito'); pop('BISCOITO BOBO!', '#EF9F27', 36, 470, 150); }
    });
  }
  function tv(kind) { $('tvLine').textContent = '"' + L.line(kind, Math.random()) + '"'; }

  var lastSave = 0;
  function liveTick() {
    var before = S.enemy ? S.enemy.hp : null, beforeHp = S.hp;
    var r = L.catchUp(S, Date.now());
    if (!r) return;
    if (r.secs > 60) showSummary(r, true);
    if (S.hunting && S.lastHit && !S.lastHit.miss && before !== null) {
      anim.kick = 1;
      if (IMG.bola && IMG.altinha) { anim.shot = 1; anim.shotMiss = false; } else anim.hurt = 1;
      pop(S.lastHit.crit ? 'CRÍTICO!' : WORDS[Math.floor(Math.random() * WORDS.length)], S.lastHit.crit ? '#F09595' : '#FAC775', S.lastHit.crit ? 50 : 40);
    }
    S.lastHit = null;
    if (S.area === 1 && S.lastRun) {
      if (S.lastRun.kind === 'trip') pop('TROPEÇOU! (' + S.lastRun.what + ')', '#F09595', 26, 470, 230);
      else if (Math.random() < 0.5) pop('DESVIOU DO ' + S.lastRun.what.toUpperCase() + '!', '#FAC775', 24, 470, 240);
    }
    S.lastRun = null;
    handleEvents();
    checkNewPhase();
    renderHud();
    if (current === 'quiosque' || current === 'loja' || current === 'mochila') renderPanel();
    if (Date.now() - lastSave > 5000) { save(); lastSave = Date.now(); }
  }

  /* ---------- HUD ---------- */
  function fmt(n) { return Math.floor(n).toLocaleString('pt-BR'); }
  function hm(min) { var h = Math.floor(min / 60), m = Math.floor(min % 60); return h + 'h' + (m < 10 ? '0' : '') + m; }
  function renderHud() {
    $('grana').textContent = fmt(S.grana);
    if (S.area === 1) { renderRunHud(); return; }
    $('hpLbl').textContent = 'Vida';
    $('lvlTxt').textContent = 'Nível ' + S.level + ' · Jogador de Altinha';
    $('areaTxt').textContent = 'Fase ' + (L.currentPhase(S) + 1) + ' · Copacabana · ' + L.DIFFS[S.diff].name;
    $('xpBar').style.width = Math.min(100, 100 * S.xp / L.xpToNext(S.level)) + '%';
    $('hpTxt').textContent = fmt(S.hp) + '/' + fmt(L.maxHp(S));
    $('hpBar').style.width = (100 * S.hp / L.maxHp(S)) + '%';
    $('piqueTxt').textContent = hm(S.pique);
    $('piqueBar').style.width = (100 * S.pique / L.PIQUE_MAX) + '%';
    $('bossTxt').textContent = S.enemy && S.enemy.boss ? 'O CHEFE DO ARRASTÃO ESTÁ AQUI!' : 'Arrastão chegando: ' + Math.round(100 * S.bossMeter / L.BOSS_KILLS) + '%';
    $('bossBar').style.width = (100 * S.bossMeter / L.BOSS_KILLS) + '%';
    $('mateTxt').textContent = 'Mate Tigrão: ' + S.mates;
    $('loot').textContent = 'Loot: ' + (S.lastLoot || 'nada ainda.');
    $('btnRole').textContent = S.hunting ? 'Pausar o rolê' : (S.pique > 0 ? 'Voltar pro rolê' : 'Sem pique');
  }

  function renderRunHud() {
    var r = S.run, c = L.CHASERS[r.chaser];
    $('lvlTxt').textContent = 'Nível ' + r.level + ' · Bancária';
    $('areaTxt').textContent = 'Fase ' + (L.currentPhase(S) + 1) + ' · ' + L.stage(S).name;
    $('xpBar').style.width = Math.min(100, 100 * r.xp / L.runXpToNext(r.level)) + '%';
    $('hpLbl').textContent = r.phase === 'return' ? 'Bolsa' : 'Ladrão a';
    $('hpTxt').textContent = r.phase === 'return' ? 'recuperada!' : Math.round(r.gap) + ' m';
    $('hpBar').style.width = (r.phase === 'return' ? 100 : Math.max(0, 100 - 100 * r.gap / (L.stage(S).loseGap || L.RUN.loseGap))) + '%';
    $('piqueTxt').textContent = hm(S.pique);
    $('piqueBar').style.width = (100 * S.pique / L.PIQUE_MAX) + '%';
    $('bossTxt').textContent = c.boss ? 'O REI DO OUVIDOR LEVOU A BOLSA!' : 'Rei do Ouvidor chegando: ' + Math.round(100 * r.meter / L.RUN.bossEvery) + '%';
    $('bossBar').style.width = (100 * r.meter / L.RUN.bossEvery) + '%';
    $('mateTxt').textContent = 'Bolsas recuperadas: ' + fmt(r.escapes);
    $('loot').textContent = 'Loot: ' + (S.lastLoot || 'nada ainda.');
    $('btnRole').textContent = S.hunting ? 'Pausar a corrida' : (S.pique > 0 ? 'Voltar a correr' : 'Sem pique');
  }

  /* ---------- panels ---------- */
  var current = 'role';
  function btn(label, act, cls) { return '<button class="btn ' + (cls || '') + '" data-act="' + act + '">' + label + '</button>'; }
  function item(title, sub, button, icon) {
    var ic = icon ? '<img class="item-ic" src="' + (SITE.artDir || 'art/game/') + icon + '.png" alt="" onerror="this.remove()">' : '';
    return '<div class="item">' + ic + '<div class="item-txt"><b>' + title + '</b><small>' + sub + '</small></div>' + (button || '') + '</div>';
  }
  // Shop icons (tools/split_sheet.py writes art/game/item-*.png), in the order of L.CORDS, L.ABADAS and L.SHOES.
  var ICON_BOLA = ['murcha', 'plastico', 'couro', 'pro', 'autografada', 'ouro'];
  var ICON_ABADA = ['regata', 'bloco', 'reforcado', 'camarote', 'blindado'];
  var ICON_TENIS = ['scarpin', 'sapatilha', 'caminhada', 'corrida', 'foguete'];
  function icBola(i) { return 'item-bola-' + ICON_BOLA[Math.min(i, ICON_BOLA.length - 1)]; }
  function icAbada(i) { return 'item-abada-' + ICON_ABADA[Math.min(i, ICON_ABADA.length - 1)]; }
  var ICON_TOALHA = ['rosto', 'listrada', 'felpuda', 'time', 'grife'];
  var ICON_OCULOS = ['camelo', 'camelo', 'espelhado', 'polarizado'];
  function icToalha(i) { return 'item-toalha-' + ICON_TOALHA[Math.min(i, ICON_TOALHA.length - 1)]; }
  function icOculos(i) { return 'item-oculos-' + ICON_OCULOS[Math.min(i, ICON_OCULOS.length - 1)]; }
  function protetorTxt() { return 'Copacabana: o Sol de Rachar não queima o pique e bate pela metade. Centro: +' + Math.round(100 * L.PROTETOR.dodge) + '% de desvio'; }
  function icTenis(i) { return 'item-tenis-' + ICON_TENIS[Math.min(i, ICON_TENIS.length - 1)]; }

  function renderPanel() {
    var h = '';
    if (current === 'role') {
      // The Rolê path: one numbered order of phases, each with one goal that opens the next.
      var nOpen = L.openPhases(S), cur = L.currentPhase(S), last = nOpen - 1;
      // Compact view: a track of numbered dots, the phase you are in and the next goal; the full list folds away.
      h += '<h3>Caminho do Rolê</h3><div class="track" role="list">';
      L.PHASES.forEach(function (ph, i) {
        var open = i < nOpen, cls = 'dot' + (i === cur ? ' here' : '') + (open ? '' : ' locked') + (ph.area === 1 ? ' centro' : '') + (open && L.goalMet(S, i) && i !== cur ? ' done' : '');
        h += '<button class="' + cls + '" role="listitem" data-act="phase-' + i + '"' + (open ? '' : ' disabled') + ' aria-label="Fase ' + (i + 1) + ': ' + L.phaseName(i) + (open ? '' : ' (fechada)') + '">' + (i + 1) + '</button>';
      });
      h += '</div><div class="track-legend"><span><i class="sw"></i>praia</span><span><i class="sw centro"></i>Centro</span><span><i class="sw done"></i>meta cumprida</span><span>' + nOpen + ' de ' + L.PHASES.length + ' abertas</span></div>';
      h += '<div class="now"><small>Você está na</small><b>Fase ' + (cur + 1) + ' · ' + L.phaseName(cur) + '</b></div>';
      if (last < L.PHASES.length - 1) {
        var g = L.PHASES[last], have = Math.min(L.goalHave(S, last), g.need);
        h += '<div class="goal"><b>Próxima meta: ' + g.goalTxt + '</b><div class="bar"><i class="xp" style="width:' + Math.round(100 * have / g.need) + '%"></i></div><small>' + fmt(have) + ' de ' + g.need + ' · abre a Fase ' + (last + 2) + ': ' + L.phaseName(last + 1) + '</small>' +
          (cur !== last ? btn('Ir para a Fase ' + (last + 1), 'phase-' + last) : '') + '</div>';
      } else if (L.goalMet(S, last)) h += '<div class="goal"><b>Você zerou o beta! 🎉</b><small>Em breve: Lapa, Central do Brasil e Floresta da Tijuca.</small></div>';
      else { var gl = L.PHASES[last], hv = Math.min(L.goalHave(S, last), gl.need); h += '<div class="goal"><b>Meta final: ' + gl.goalTxt + '</b><div class="bar"><i class="xp" style="width:' + Math.round(100 * hv / gl.need) + '%"></i></div><small>' + fmt(hv) + ' de ' + gl.need + '</small></div>'; }
      h += '<details class="allph"' + (allOpen ? ' open' : '') + '><summary>Ver todas as fases</summary><div class="path">';
      L.PHASES.forEach(function (ph, i) {
        var open = i < nOpen, here = i === cur, done = open && L.goalMet(S, i);
        var state = here ? 'você está aqui' : done ? 'meta cumprida ✓' : open ? 'aberta' : 'abre com: ' + L.PHASES[i - 1].goalTxt.toLowerCase();
        h += '<button class="ph' + (here ? ' here' : '') + (open ? '' : ' locked') + (ph.area === 1 ? ' centro' : '') + '" data-act="phase-' + i + '"' + (open ? '' : ' disabled') + '>' +
          '<span class="ph-n">' + (open ? i + 1 : '🔒') + '</span><span class="ph-t"><b>' + L.phaseName(i) + '</b><small>' + state + '</small></span></button>';
      });
      h += '</div></details>';
    }
    if (current === 'role' && S.area === 1) {
      h += '<h3>' + L.stage(S).name + '</h3><p>' + STAGE_INFO[S.run.stage || 0] + '</p>';
      h += '<p>A Rosângela corre atrás do ladrão no meio da multidão, pega a bolsa de volta e volta ao restaurante, com os porteiros correndo atrás achando que ela não pagou. A cada ' + L.RUN.bossEvery + ' bolsas, quem ataca é o Rei do Ouvidor. Tênis melhores na Loja ajudam. Ela corre sozinha, até com o jogo fechado, enquanto tiver pique.</p>';
    } else if (current === 'role') {
      h += '<h3>Copacabana · ' + L.DIFFS[S.diff].name + '</h3><p>Seu jogador de altinha briga sozinho, até com o jogo fechado, enquanto tiver pique (até 8h). Fase mais difícil, mais grana e mais XP. Volte depois para pegar a grana e melhorar o equipamento.</p>';
      h += '<label class="check"><input type="checkbox" id="autoMate" ' + (S.autoMate ? 'checked' : '') + '> Tomar Mate Tigrão sozinho quando a vida ficar baixa</label>';
    } else if (current === 'mochila') {
      h += '<h3>Mochila</h3>';
      h += item(L.CORDS[S.cord].name, 'Ataque ' + fmt(L.heroAtk(S)), '', icBola(S.cord));
      h += item(L.ABADAS[S.abada].name, 'Bloqueia ' + Math.round(100 * L.heroDef(S)) + '% do dano · Vida ' + fmt(L.maxHp(S)), '', icAbada(S.abada));
      var T = L.TOALHAS[S.toalha];
      h += item(T.name, 'Entre uma briga e outra recupera ' + Math.round(100 * (0.08 + T.rest)) + '% da vida · desmaio dura ' + T.faint + 's', '', icToalha(S.toalha));
      if (S.oculos) h += item(L.OCULOS[S.oculos].name, 'Vê a bola contra o sol: ' + Math.round(100 * (0.1 + L.OCULOS[S.oculos].crit)) + '% de golpe crítico', '', icOculos(S.oculos));
      if (S.snackLeft > 0 && L.DISH_FX[S.snack]) { var sn = L.KIOSK_MENU.filter(function (m) { return m.id === S.snack; })[0]; h += item('Pedido: ' + sn.name, 'Mais ' + hm(S.snackLeft / 60) + ' de rolê. ' + L.DISH_FX[S.snack].txt, '', 'kiosk-' + S.snack); }
      if (S.sun > 0) h += item('Protetor Solar Fator Mil', 'Ativo por mais ' + hm(S.sun / 60) + ' de rolê. ' + protetorTxt(), '', 'item-protetor');
      h += item('Mate Tigrão × ' + S.mates, 'Recupera 60% da vida', '', 'item-mate');
      h += item('Havaiamos surradas', 'Chinelo inicial. Só estilo.');
      if (S.boia) h += item('Boia do Salva-vidas', 'Vala e Ressaca batem pela metade. Nade perto do salva-vidas!', '', 'item-boia');
      if (L.ouvidorOpen(S)) h += '<h3>Bolsa da Rosângela</h3>' + item(L.SHOES[S.run.shoes].name, 'Velocidade +' + Math.round(100 * L.SHOES[S.run.shoes].spd) + '% · desvio ' + Math.round(100 * L.dodgeChance(S)) + '%', '', icTenis(S.run.shoes))
        + (S.run.medal ? item('Medalha de Nossa Senhora Aparecida', 'Na multidão, escolhe a direita ' + Math.round(100 * L.CENTRO.medalha.forkRight) + '% das vezes', '', 'item-medalha') : '')
        + (S.run.spray ? item('Spray de Pimenta', 'Uma vez por perseguição, a ' + L.CENTRO.spray.near + ' m do ladrão: ' + Math.round(100 * L.CENTRO.spray.chance) + '% de ele largar a bolsa', '', 'item-spray') : '')
        + (S.run.fan ? item('Ventilador de Mão', 'Recupera o fôlego em ' + L.DEZ.leque.stunSec + 's', '', 'item-ventilador') : '');
    } else if (current === 'quiosque') {
      var cap = L.kioskRate(S) * L.KIOSK_CAP_H;
      h += '<h3>Quiosque do Seu Tião</h3>';
      if (IMG.quiosque) h += '<img class="kiosk-art" src="' + IMG.quiosque.src + '" alt="Quiosque do Seu Tião">';
      h += '<p>Vende o cardápio enquanto você está fora. Guarda até 8h de vendas. Cada melhoria põe um clássico novo no cardápio.</p>';
      h += item('No caixa: ' + fmt(S.kioskStock) + ' grana', 'Nível ' + S.kioskLevel + ' · ' + fmt(L.kioskRate(S)) + '/hora · cheio em ' + fmt(cap), btn('Recolher', 'collect', S.kioskStock > 0 ? '' : 'off'));
      var nd = L.nextKioskDish(S);
      h += item(nd ? 'Melhorar: ' + nd.name : 'Melhorar quiosque', (nd ? 'Entra no cardápio e as vendas sobem · ' : 'Mais clientes, mais vendas · ') + fmt(L.kioskUpgradeCost(S)) + ' grana', btn('Melhorar', 'kiosk-up', S.grana >= L.kioskUpgradeCost(S) ? '' : 'off'), nd ? 'kiosk-' + nd.id : '');
      var menu = L.kioskMenu(S);
      h += '<h3>Cardápio do Seu Tião (' + (menu.length + 2) + ')</h3><p>Peça um prato: vale por 1h de rolê, um de cada vez. Todo prato tem um lado bom... e uma brincadeira.</p>';
      if (S.snackLeft > 0) { var on = menu.filter(function (m) { return m.id === S.snack; })[0]; if (on) h += item('Na mesa: ' + on.name, 'Mais ' + hm(S.snackLeft / 60) + ' de rolê. ' + L.DISH_FX[on.id].txt, '', 'kiosk-' + on.id); }
      h += item('5 Mate Tigrão', 'Recupera 60% da vida quando aperta · ' + fmt(L.MATE_COST * 5) + ' grana', btn('Pedir', 'mates', S.grana >= L.MATE_COST * 5 ? '' : 'off'), 'item-mate');
      var biscOk = S.grana >= L.BISCOITO.cost && S.pique < L.PIQUE_MAX;
      h += item('Biscoito Bobo', '+1h de pique (até 8h) · ' + fmt(L.BISCOITO.cost) + ' grana. Cuidado com os pombos!', btn('Pedir', 'biscoito', biscOk ? '' : 'off'), 'biscoito-bobo');
      menu.forEach(function (m) {
        var c = L.dishCost(m), active = S.snackLeft > 0 && S.snack === m.id;
        h += item(m.name, L.DISH_FX[m.id].txt + ' · ' + fmt(c) + ' grana', active ? btn('Na mesa', 'dish-' + m.id, 'on') : btn('Pedir', 'dish-' + m.id, S.grana >= c ? '' : 'off'), 'kiosk-' + m.id);
      });
      var nd2 = L.nextKioskDish(S);
      if (nd2) h += '<p>Próximo no cardápio: <b>' + nd2.name + '</b> (melhore o quiosque).</p>';
    } else if (current === 'loja') {
      h += '<h3>Loja</h3><p>Equipamento se compra com grana do jogo.</p>';
      var nc = L.CORDS[S.cord + 1], na = L.ABADAS[S.abada + 1];
      h += nc ? item(nc.name, '+' + Math.round(100 * (nc.atk - L.CORDS[S.cord].atk)) + '% ataque · ' + fmt(nc.cost) + ' grana', btn('Comprar', 'cord', S.grana >= nc.cost ? '' : 'off'), icBola(S.cord + 1)) : item('Bola máxima', 'Você é a lenda da altinha de Copacabana.', '', icBola(S.cord));
      h += na ? item(na.name, 'bloqueia ' + Math.round(100 * na.def) + '% do dano, +' + Math.round(100 * na.hp) + '% vida · ' + fmt(na.cost) + ' grana', btn('Comprar', 'abada', S.grana >= na.cost ? '' : 'off'), icAbada(S.abada + 1)) : item('Abadá máximo', 'Blindado de verdade.', '', icAbada(S.abada));
      var nt = L.TOALHAS[S.toalha + 1], no = L.OCULOS[S.oculos + 1];
      h += nt ? item(nt.name, 'Entre as brigas recupera ' + Math.round(100 * (0.08 + nt.rest)) + '% da vida (agora ' + Math.round(100 * (0.08 + L.TOALHAS[S.toalha].rest)) + '%), desmaio de ' + nt.faint + 's · ' + fmt(nt.cost) + ' grana', btn('Comprar', 'toalha', S.grana >= nt.cost ? '' : 'off'), icToalha(S.toalha + 1)) : item('Toalha máxima', 'A maior toalha da orla. Ninguém tira você daí.', '', icToalha(S.toalha));
      h += no ? item(no.name, 'Vê a bola contra o sol: ' + Math.round(100 * (0.1 + no.crit)) + '% de golpe crítico (agora ' + Math.round(100 * (0.1 + L.OCULOS[S.oculos].crit)) + '%) · ' + fmt(no.cost) + ' grana', btn('Comprar', 'oculos', S.grana >= no.cost ? '' : 'off'), icOculos(S.oculos + 1)) : item('Óculos máximo', 'Nenhum sol ofusca você.', '', icOculos(S.oculos));
      h += item('Protetor Solar Fator Mil', S.sun > 0 ? 'Passado! Ativo por mais ' + hm(S.sun / 60) + ' de rolê' : '1h de rolê em qualquer fase. ' + protetorTxt() + ' · ' + fmt(L.PROTETOR.cost) + ' grana', btn(S.sun > 0 ? 'Ativo' : 'Comprar', 'protetor', S.sun > 0 ? 'on' : (S.grana >= L.PROTETOR.cost ? '' : 'off')), 'item-protetor');
      if (L.ouvidorOpen(S)) { var ns = L.SHOES[S.run.shoes + 1]; h += ns ? item(ns.name, 'Para correr atrás do ladrão: +' + Math.round(100 * (ns.spd - L.SHOES[S.run.shoes].spd)) + '% velocidade, +' + Math.round(100 * (ns.dodge - L.SHOES[S.run.shoes].dodge)) + '% desvio · ' + fmt(ns.cost) + ' grana', btn('Comprar', 'shoes', S.grana >= ns.cost ? '' : 'off'), icTenis(S.run.shoes + 1)) : item('Tênis máximo', 'Ninguém alcança a Rosângela.', '', icTenis(S.run.shoes)); }
      if (S.level >= 15 || S.boia) h += S.boia ? item('Boia do Salva-vidas', 'Já está com você: Vala e Ressaca batem pela metade.', '', 'item-boia') : item('Boia do Salva-vidas', 'Metade do dano da Vala e da Ressaca (Bandeira Vermelha) · ' + fmt(L.BOIA.cost) + ' grana', btn('Comprar', 'boia', S.grana >= L.BOIA.cost ? '' : 'off'), 'item-boia');
      h += '<p>Mate Tigrão, Biscoito Bobo e os pratos agora são pedidos no Quiosque do Seu Tião.</p>';
      if (L.ouvidorOpen(S)) {
        var D = L.DEZ, R = S.run;
        var C = L.CENTRO;
        h += '<h3>Proteção da Rosângela · Centro</h3>';
        h += item('Medalha de Nossa Senhora Aparecida', R.medal ? 'Já está no pescoço: na multidão, escolhe a direita ' + Math.round(100 * C.medalha.forkRight) + '% das vezes' : 'Na multidão do almoço, escolhe o lado certo ' + Math.round(100 * C.medalha.forkRight) + '% das vezes (sem ela, ' + Math.round(100 * L.RUN.forkRight) + '%) · ' + fmt(C.medalha.cost) + ' grana', R.medal ? btn('No pescoço', 'medalha', 'on') : btn('Comprar', 'medalha', S.grana >= C.medalha.cost ? '' : 'off'), 'item-medalha');
        h += item('Spray de Pimenta', R.spray ? 'Já está na bolsa: uma vez por perseguição, a ' + C.spray.near + ' m do ladrão, ' + Math.round(100 * C.spray.chance) + '% de ele espirrar e largar a bolsa' : 'Uma vez por perseguição, quando chega a ' + C.spray.near + ' m do ladrão: ' + Math.round(100 * C.spray.chance) + '% de ele espirrar e largar a bolsa · ' + fmt(C.spray.cost) + ' grana', R.spray ? btn('Na bolsa', 'spray', 'on') : btn('Comprar', 'spray', S.grana >= C.spray.cost ? '' : 'off'), 'item-spray');
        h += '<h3>Especial de Dezembro · Centro</h3><p>Dia de 13º no Ouvidor: tudo para a Rosângela alcançar o ladrão.</p>';
        h += item('Panetone do Seu Tião', '+2h de pique (até 8h) · ' + fmt(D.panetone.cost) + ' grana', btn('Comprar', 'panetone', S.grana >= D.panetone.cost && S.pique < L.PIQUE_MAX ? '' : 'off'), 'item-panetone');
        h += item('Ventilador de Mão', R.fan ? 'Já está na bolsa: recupera o fôlego em ' + D.leque.stunSec + 's' : 'Recupera o fôlego em ' + D.leque.stunSec + 's em vez de 8s · ' + fmt(D.leque.cost) + ' grana', R.fan ? btn('Na bolsa', 'leque', 'on') : btn('Comprar', 'leque', S.grana >= D.leque.cost ? '' : 'off'), 'item-ventilador');
      }
      h += '<h3>Fantasias de Carnaval (em breve)</h3><p>Ainda não estão à venda no beta. Toque em "Quero" nas que você compraria: isso ajuda a decidir o que fazer primeiro.</p>';
      L.COSTUMES.forEach(function (c) { h += item(c.name, 'Só visual, sem vantagem na briga', btn(wanted[c.id] ? 'Anotado!' : 'Quero', 'want-' + c.id, wanted[c.id] ? 'on' : '')); });
    } else if (current === 'turma') {
      h += '<h3>Sua ficha</h3>';
      h += item('Inimigos derrotados: ' + fmt(S.kills), 'Arrastões desmontados: ' + S.bossWins + ' · Grana total: ' + fmt(S.totalGrana));
      if (L.ouvidorOpen(S)) h += item('Bolsas recuperadas no Ouvidor: ' + fmt(S.run.escapes), 'Ladrão sumiu ' + fmt(S.run.caught) + ' vezes · Rei do Ouvidor preso ' + S.run.bossWins + ' vezes');
      h += '<h3>Bestiário de Copacabana</h3>';
      Object.keys(L.ENEMIES).forEach(function (id) { h += item(L.ENEMIES[id].name, (S.bestiary[id] || 0) + ' derrotados'); });
      if (SITE.feedbackUrl) h += btn('Dar feedback sobre o beta', 'feedback');
      h += '<p>Em breve: amigos, ranking e guildas por time de futebol (Urubus FC, Almirantes, Tricolor Pó-de-Arroz e Estrela Solitária).</p>';
      h += btn('Apagar meu progresso', 'reset', 'off');
    }
    $('panel').innerHTML = h;
    var al = document.querySelector('.allph'); if (al) al.ontoggle = function () { allOpen = al.open; };
    var am = $('autoMate'); if (am) am.onchange = function () { S.autoMate = am.checked; save(); };
  }

  var allOpen = false; // remembers whether "Ver todas as fases" is unfolded while the panel re-renders
  var wanted = {};
  try { wanted = JSON.parse(localStorage.getItem('role-wanted') || '{}') || {}; } catch (e) { wanted = {}; }

  $('panel').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var a = b.getAttribute('data-act'), ok = true;
    if (a === 'diff-3' && L.setDiff(S, 3)) { $('tvLine').textContent = '"BANDEIRA VERMELHA na orla! Plantão Sangue avisa: hoje só entra quem tem coragem... e boia!"'; ok = true; }
    else if (a.indexOf('area-') === 0) { var wasA = S.area; ok = L.setArea(S, Number(a.slice(5))); if (ok) { hit('area-' + S.area); tv(S.area === 1 ? 'runStart' : 'start'); if (wasA !== S.area) showJornal(S.area === 1 ? 'ouv' + (S.run.stage || 0) : 'copa'); } }
    else if (a === 'panetone') { ok = L.buyPanetone(S); if (ok) pop('NHAC! +2h', '#EF9F27', 40, 470, 210); }
    else if (a === 'protetor') { ok = L.buyProtetor(S); if (ok) pop(S.area === 1 ? 'PROTEGIDA!' : 'PROTEGIDO!', '#FAC775', 40, 470, 210); }
    else if (a === 'medalha') { ok = L.buyMedalha(S); if (ok) pop('AMÉM!', '#FAC775', 44, 470, 210); }
    else if (a === 'spray') { ok = L.buySpray(S); if (ok) pop('NA BOLSA!', '#E24B4A', 40, 470, 210); }
    else if (a === 'leque') { ok = L.buyLeque(S); if (ok) pop('FRESQUINHA!', '#85B7EB', 40, 470, 210); }
    else if (a === 'boia') { ok = L.buyBoia(S); if (ok) { pop('BOIA!', '#E24B4A', 44, 190, 200); $('tvLine').textContent = '"' + L.tip('vala', 0.99) + '"'; } }
    else if (a === 'shoes') { ok = L.buyShoes(S); if (ok) pop('TÊNIS NOVO!', '#5DCAA5', 40, 470, 210); }
    else if (a.indexOf('phase-') === 0) ok = goPhase(Number(a.slice(6)));
    else if (a.indexOf('stage-') === 0) {
      var sid = Number(a.slice(6)), was = S.run.stage; ok = L.setStage(S, sid);
      if (ok && was !== sid) { hit('stage-' + sid); tv('stage' + sid); pop(L.STAGES[sid].name.toUpperCase() + '!', '#FAC775', 34, 360, 170); showJornal('ouv' + sid); }
    }
    else if (a.indexOf('diff-') === 0) ok = L.setDiff(S, Number(a.slice(5)));
    else if (a === 'collect') { var g = L.collectKiosk(S); if (g) pop('+' + fmt(g), '#97C459', 44, 360, 200); ok = g > 0; }
    else if (a === 'kiosk-up') {
      var dish = L.nextKioskDish(S); ok = L.upgradeKiosk(S);
      if (ok && dish) { $('tvLine').textContent = '"Novidade no quiosque do Seu Tião: ' + dish.name + '! A orla toda vem provar!"'; pop('NOVO: ' + dish.name.toUpperCase() + '!', '#97C459', 26, 360, 200); }
    }
    else if (a === 'cord') ok = L.buyCord(S);
    else if (a === 'abada') ok = L.buyAbada(S);
    else if (a === 'toalha') { ok = L.buyToalha(S); if (ok) pop('TOALHA NOVA!', '#85B7EB', 36, 190, 210); }
    else if (a === 'oculos') { ok = L.buyOculos(S); if (ok) pop('ESTILO!', '#FAC775', 40, 190, 210); }
    else if (a === 'mates') { ok = L.buyMates(S, 5); if (ok) pop('OLHA O MATE!', '#EF9F27', 34, 190, 210); }
    else if (a.indexOf('dish-') === 0) {
      var did = a.slice(5); if (S.snackLeft > 0 && S.snack === did) ok = false; else ok = L.orderDish(S, did);
      if (ok) { var dn = L.KIOSK_MENU.filter(function (m) { return m.id === did; })[0]; pop(did === 'chopp' ? 'SAÚDE!' : 'NHAC! ' + dn.name.toUpperCase(), '#97C459', did === 'chopp' ? 44 : 24, 360, 200); if (did === 'chopp') tv('chopp'); else $('tvLine').textContent = '"Saiu ' + dn.name + ' no quiosque do Seu Tião! ' + L.DISH_FX[did].txt + '!"'; }
    }
    else if (a === 'biscoito') { ok = L.buyBiscoito(S); if (ok) pop('CROC!', '#EF9F27', 40, 190, 210); }
    else if (a.indexOf('want-') === 0) {
      var id = a.slice(5);
      if (!wanted[id]) { wanted[id] = true; hit('want-' + id); try { localStorage.setItem('role-wanted', JSON.stringify(wanted)); } catch (er) {} }
    } else if (a === 'feedback') { hit('feedback'); window.open(SITE.feedbackUrl, '_blank', 'noopener'); }
    else if (a === 'reset') {
      if (confirm('Apagar todo o progresso deste aparelho? Não dá para desfazer.')) { S = L.newState(Date.now()); save(); }
    }
    if (!ok) { b.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 200 }); }
    save(); renderHud(); renderPanel();
  });

  $('tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    current = b.getAttribute('data-t');
    Array.prototype.forEach.call($('tabs').children, function (x) { x.classList.toggle('on', x === b); });
    renderPanel();
  });

  $('btnRole').onclick = function () { L.setHunting(S, !S.hunting); save(); renderHud(); };

  /* ---------- welcome / offline summary ---------- */
  /* ---------- O Bafafá: front page of a (fictional) popular Rio tabloid, shown when the player changes phase ----------
     Owner, 2 Dec: "quando mudamos de fase, vamos mostrar a capa de um jornal com as notícias no estilo 'Meia Hora'".
     The style is the carioca pun-headline tabloid; the paper, its name and its logo are invented (no real brands). */
  var JORNAL = {
    copa: { bg: 'fundo-copacabana', hero: 'altinha', foe: 'pombo-brigao', filter: '',
      head: ['BOLA PRA FRENTE, COPACABANA!', 'ALTINHA NÃO CAI, MAS O POMBO CAI!'],
      sub: ['Jogador de altinha volta à orla de Copacabana e o pombo brigão já está pistola', 'Craque da areia promete limpar a praia na base do chapéu e da bolada'],
      side: ['Sol de Rachar avisa: "Hoje eu torro geral"', 'Ambulante grita "MATE TIGRÃO" tão alto que acorda Niterói', 'Água-viva grudenta jura que só queria um abraço', 'Guarda-sol sai voando e pede asilo na Barra'] },
    ouv0: { bg: 'fundo-ouvidor', hero: 'bancaria-sem-bolsa', foe: 'trombadao-bolsa', filter: '',
      head: ['LEVOU A BOLSA E O PF FICOU FRIO!', 'SAIU SEM PAGAR? NÃO, SAIU CORRENDO!'],
      sub: ['Bancária do Banco da Brasa larga o feijão e dispara atrás do Trombadão na Rua do Ouvidor', 'Rosângela deixa o prato pela metade e corre atrás do ladrão no meio do almoço'],
      side: ['Porteiros juram: "A gente achou que ela não tinha pago"', 'Fila do 13º dá duas voltas no quarteirão', 'Camelô de pisca-pisca nega envolvimento'] },
    ouv1: { bg: 'fundo-ouvidor', hero: 'bancaria-sem-bolsa', foe: 'trombadao-bolsa', filter: 'saturate(1.25)', lights: true,
      head: ['PAPAI NOEL VIU TUDO E NÃO FEZ NADA!', 'HO HO HO? HO HO ROUBOU!'],
      sub: ['Trombadão se esconde no meio das sacolas da liquidação. Rosângela avisa: "Ele não passa o Natal com a minha bolsa"', 'Liquidação de Natal vira pega-ladrão no Centro'],
      side: ['Amigo secreto da firma termina em barraco', 'Panetone some da vitrine; pombo é o principal suspeito', 'Coral de Natal canta mais alto que a sirene'] },
    ouv2: { bg: 'fundo-ouvidor', hero: 'bancaria-sem-bolsa', foe: 'trombadao-bolsa', filter: 'brightness(.72) saturate(.75) hue-rotate(10deg)', rain: true,
      head: ['CHOVEU, ESCORREGOU, DANÇOU!', 'TORÓ NO CENTRO: LADRÃO VAI DE BUNDA NO CHÃO!'],
      sub: ['Toró de verão enche o Ouvidor de poça e o Trombadão descobre que chinelo não tem freio', 'Céu fecha às quatro da tarde e a perseguição continua no molhado'],
      side: ['Guarda-chuva sobe de R$ 10 pra R$ 20 em cinco minutos', 'Meteorologia: "Era pra ser só um chuvisco"', 'Chinelo boiando é visto subindo a Rua do Ouvidor'] },
    ouv3: { bg: 'fundo-ouvidor', hero: 'bancaria-sem-bolsa', foe: 'trombadao-bolsa', filter: 'brightness(.5) saturate(.9) hue-rotate(-12deg)', lights: true,
      head: ['SEXTOU... E O LADRÃO SAMBOU!', 'ROUBOU NA SEXTA, DANÇOU NO SAMBA!'],
      sub: ['Trombadão tenta sumir na roda de samba, mas garçom do Ouvidor tem memória de elefante', 'Happy hour no Centro vira pega-ladrão no meio das mesas'],
      side: ['Cavaquinho no meio da rua vira obstáculo oficial', 'Mesa na calçada já ocupa até a faixa de pedestre', 'Porteiro do restaurante pede música no Plantão Sangue'] }
  };
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function showJornal(key) {
    var j = JORNAL[key]; if (!j) return;
    var art = SITE.artDir || 'art/game/';
    var date = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    var sides = j.side.slice().sort(function () { return Math.random() - 0.5; }).slice(0, 2);
    var h = '<div class="jn" role="dialog" aria-label="Capa do jornal O Bafafá"><div class="jn-page">' +
      '<div class="jn-mast"><b>O BAFAFÁ</b><span>' + date + ' · R$ 1,00 · Ano 1, nº ' + (100 + S.bossWins + S.run.escapes % 900) + '</span></div>' +
      '<div class="jn-tag">' + (key === 'copa' ? 'ORLA' : 'CENTRO · ' + L.STAGES[Number(key.slice(3))].name.toUpperCase()) + '</div>' +
      '<h2 class="jn-head">' + pick(j.head) + '</h2>' +
      '<div class="jn-photo"><div class="jn-bg" style="background-image:url(' + art + j.bg + '.png);filter:' + (j.filter || 'none') + '"></div>' +
      (j.lights ? '<div class="jn-lights"></div>' : '') + (j.rain ? '<div class="jn-rain"></div>' : '') +
      '<img class="jn-hero" src="' + art + j.hero + '.png" alt="" onerror="this.remove()"><img class="jn-foe" src="' + art + j.foe + '.png" alt="" onerror="this.remove()"></div>' +
      '<p class="jn-sub">' + pick(j.sub) + '</p>' +
      '<div class="jn-side">' + sides.map(function (t) { return '<p>' + t + '</p>'; }).join('') + '</div>' +
      '<div class="jn-foot">Ficção e paródia · Plantão Sangue na TV, O Bafafá na banca</div>' +
      '<button class="btn primary jn-ok" type="button">Bora pro rolê!</button></div></div>';
    var box = document.createElement('div'); box.innerHTML = h; var el = box.firstChild;
    document.body.appendChild(el);
    function close() { if (el.parentNode) el.parentNode.removeChild(el); document.removeEventListener('keydown', onKey); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    el.querySelector('.jn-ok').onclick = close;
    el.addEventListener('click', function (e) { if (e.target === el) close(); });
    document.addEventListener('keydown', onKey);
  }
  window.__roleJornal = isLocal ? showJornal : undefined;

  // Go to a phase of the Rolê path: TV line, front page of O Bafafá.
  function goPhase(i) {
    var before = L.currentPhase(S), ok = L.setPhase(S, i);
    if (ok && before !== i) {
      var ph = L.PHASES[i]; hit('phase-' + i);
      if (ph.area === 1) tv('stage' + ph.sub); else tv('start');
      if (ph.area === 0 && ph.sub === 3) $('tvLine').textContent = '"BANDEIRA VERMELHA na orla! Plantão Sangue avisa: hoje só entra quem tem coragem... e boia!"';
      showJornal(ph.area === 1 ? 'ouv' + ph.sub : 'copa');
      renderHud(); renderPanel();
    }
    return ok;
  }
  var PHASE_STORY = [
    '', 'Os pombos estão mais brigões e a orla esquentou. Desmonte o Arrastão!',
    'Hora do almoço no Centro. Roubaram a bolsa da Rosângela, bancária do <b>Banco da Brasa</b>, dentro de um restaurante na Rua do Ouvidor! Ela corre atrás do Trombadão no meio da multidão. Pegou a bolsa: grana e XP. Ele sumiu: ela tenta de novo. O pique é o mesmo para os dois personagens.',
    'Copacabana ficou Sinistra: água-viva, sol de rachar e guarda-sol voador. Hora de voltar pra orla!',
    STAGE_INFO[1], 'Bandeira vermelha: a Vala e a Ressaca chegaram. Compre a Boia do Salva-vidas na Loja!', STAGE_INFO[2], STAGE_INFO[3]
  ];
  var lastOpen = null;
  function checkNewPhase() {
    var n = L.openPhases(S);
    if (lastOpen !== null && n > lastOpen) {
      var i = n - 1;
      showModal('Fase ' + (i + 1) + ' liberada: ' + L.phaseName(i) + '!', '<p>' + PHASE_STORY[i] + '</p><p>' + btn('Ir para a Fase ' + (i + 1), 'phase-' + i) + '</p><p><small>Ou continue onde está: a fase nova fica aberta no Caminho do Rolê, na aba Rolê.</small></p>');
    }
    lastOpen = n;
  }
  $('mBody').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act^="phase-"]'); if (!b) return;
    goPhase(Number(b.getAttribute('data-act').slice(6))); $('modal').hidden = true;
  });

  function showModal(title, body) { $('mTitle').textContent = title; $('mBody').innerHTML = body; $('modal').hidden = false; }
  $('mOk').onclick = function () { $('modal').hidden = true; notePlay(); };
  function dur(secs) { var h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60); return (h ? h + 'h ' : '') + m + 'min'; }
  function showSummary(r, live) {
    if (!r || r.secs < 120) return;
    showModal(live ? 'Você voltou!' : 'Enquanto você estava fora (' + dur(r.secs) + ')',
      '<ul>' + (r.kills ? '<li>' + fmt(r.kills) + ' inimigos derrotados</li>' : '') + '<li>+' + fmt(r.grana) + ' grana</li>' +
      (r.levels ? '<li>+' + r.levels + ' nível(is)</li>' : '') +
      (r.bossWins ? '<li>' + r.bossWins + ' arrastão(ões) desmontado(s)</li>' : '') +
      (r.escapes ? '<li>' + fmt(r.escapes) + ' bolsa(s) recuperada(s) no Ouvidor</li>' : '') +
      (r.runLevels ? '<li>Bancária: +' + r.runLevels + ' nível(is)</li>' : '') +
      (r.runBossWins ? '<li>Rei do Ouvidor vencido ' + r.runBossWins + ' vez(es)</li>' : '') +
      '<li>Quiosque: +' + fmt(r.kiosk) + ' grana no caixa</li>' +
      (r.secs > L.TICK_CAP ? '<li>(o rolê conta até 8h fora)</li>' : '') + '</ul>');
  }

  document.addEventListener('visibilitychange', function () { if (document.hidden) save(); else liveTick(); });
  window.addEventListener('pagehide', save);

  /* ---------- start ---------- */
  if (location.search.indexOf('selftest') >= 0) { runSelftest(); }
  else if (fresh) {
    showModal('Bem-vindo ao Rolê!', '<p>Copacabana está um caos: pombos brigões, baratas voadoras, ladrões de canga, ambulantes do grito, guarda-sóis voadores, água-viva, sol de rachar, a vala, a ressaca e o arrastão.</p><ul><li>Seu jogador de altinha briga sozinho.</li><li>Feche o jogo: o rolê continua por até 8h.</li><li>Volte para pegar a grana, recolher o quiosque e comprar equipamento.</li></ul><p><small>Beta grátis. Seu progresso fica salvo neste aparelho.</small></p>');
  } else if (summary && summary.secs >= 120) { showSummary(summary, false); }
  else notePlay();

  if (S.area === 1) tv('runStart');
  renderHud(); renderPanel();
  setInterval(liveTick, 1000);
  requestAnimationFrame(frame);

  /* ---------- self-test: open with ?selftest ---------- */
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

    // 2. Pace: level 2 within 2 minutes, boss within 15 minutes.
    var p = L.newState(T0, 7), lvl2 = null, boss = null;
    for (var s = 1; s <= 3600; s++) { L.tick(p); if (!lvl2 && p.level >= 2) lvl2 = s; if (!boss && p.enemy && p.enemy.boss) boss = s; }
    check('level 2 in < 120 s', lvl2 && lvl2 < 120, lvl2 + ' s');
    check('first boss in < 30 min', boss && boss < 1800, boss + ' s');

    // 3. Cap and pique: 20h away counts 8h; pique empties then refills when resting.
    var c = L.newState(T0, 9), rc = L.catchUp(c, T0 + 20 * 3600 * 1000);
    check('offline cap 8h', rc.capped === L.TICK_CAP, rc.capped + ' ticks');
    check('pique ran out', c.hunting === false, 'pique ' + c.pique);
    check('state valid after 20h', L.valid(c) === null, L.valid(c));
    // Biscoito Bobo: shop gives +60 min pique (capped), the pombo drops one sometimes.
    var bz = L.newState(0, 7); bz.grana = 1000; bz.pique = 100;
    var bought = L.buyBiscoito(bz);
    check('biscoito +1h pique', bought && bz.pique === 160 && bz.grana === 1000 - L.BISCOITO.cost, 'pique ' + bz.pique);
    bz.pique = L.PIQUE_MAX; check('biscoito refused at full pique', !L.buyBiscoito(bz));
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
    pp.level = 6; steps.push(L.openPhases(pp));
    pp.bossWins = 1; steps.push(L.openPhases(pp));
    pp.run.level = 8; steps.push(L.openPhases(pp));
    pp.level = 20; steps.push(L.openPhases(pp));
    pp.run.level = 16; steps.push(L.openPhases(pp));
    pp.level = 30; steps.push(L.openPhases(pp));
    pp.run.level = 25; steps.push(L.openPhases(pp));
    check('Rolê path: each goal opens exactly the next phase', steps.join(',') === '1,2,3,4,5,6,7,8', steps.join(','));
    var po = L.newState(0, 61); po.bossWins = 1; po.run.level = 40;
    check('Rolê path: phases open in order (bancária 40 alone stops at phase 4)', L.openPhases(po) === 4 && !L.setPhase(po, 4) && !L.setStage(po, 1));
    var pg = L.newState(0, 62); pg.level = 40; pg.bossWins = 1; pg.run.level = 40;
    var pgOk = L.setPhase(pg, 6) && pg.area === 1 && pg.run.stage === 2 && L.currentPhase(pg) === 6;
    pgOk = pgOk && L.setPhase(pg, 5) && pg.area === 0 && pg.diff === 3 && L.currentPhase(pg) === 5;
    pgOk = pgOk && L.setPhase(pg, 0) && pg.diff === 0 && L.valid(pg) === null;
    check('Rolê path: going to a phase sets the area and difficulty or stage; old phases can be replayed', pgOk);
    check('Rolê path: last goal is the Rei do Ouvidor', !L.goalMet(pg, 7) && (pg.run.bossWins = 10, L.goalMet(pg, 7)));
    function stageRun(id, lvl) {
      var c = L.newState(0, 61 + id); c.bossWins = 1; c.level = 40; c.run.level = lvl; c.run.shoes = 4; L.setArea(c, 1); L.setStage(c, id); c.pique = 1e9;
      var g0 = c.grana, ev = { slip: 0, fork: 0, alert: 0 }, mx = 0;
      for (var k = 0; k < 3 * 3600; k++) { L.tick(c); mx = Math.max(mx, c.run.forkN); c.events.forEach(function (e) { if (ev[e.kind] != null) ev[e.kind]++; }); c.events = []; }
      c.pique = L.PIQUE_MAX;
      return { maxFork: mx, rate: c.run.escapes / Math.max(1, c.run.escapes + c.run.caught), gph: (c.grana - g0) / 3, ev: ev, ok: L.valid(c) };
    }
    var sr = L.STAGES.map(function (g) { return stageRun(g.id, g.unlock + 10); });
    out.push('INFO Ouvidor stages (Tênis Foguete, unlock+10, 3h): ' + sr.map(function (x, i) { return L.STAGES[i].name + ' ' + Math.round(100 * x.rate) + '% ' + Math.round(x.gph) + '/h'; }).join(' · '));
    check('every Ouvidor stage playable with gear (>= 45% bags)', sr.every(function (x) { return x.rate >= 0.45 && x.ok === null; }), sr.map(function (x) { return Math.round(100 * x.rate) + '%'; }).join('/'));
    check('harder Ouvidor stage pays more per hour', sr.every(function (x, i) { return i === 0 || x.gph > sr[i - 1].gph; }), sr.map(function (x) { return Math.round(x.gph); }).join(' < '));
    check('each stage has its own number of crowd forks', sr.every(function (x, i) { return x.maxFork === L.STAGES[i].forks.length; }), sr.map(function (x) { return x.maxFork; }).join('/'));
    check('the thief slips only in the Toró', sr[2].ev.slip > 0 && sr[0].ev.slip + sr[1].ev.slip + sr[3].ev.slip === 0, 'slips ' + sr.map(function (x) { return x.ev.slip; }).join('/'));
    var os = L.newState(0, 66); delete os.run.stage; delete os.run.forkN; os.run.fork = 1; L.migrate(os);
    check('old save gets the Ouvidor stage', os.run.stage === 0 && os.run.forkN === 1 && L.valid(os) === null);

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

    check('O Bafafá has a front page for every phase', !!JORNAL.copa && L.STAGES.every(function (g) { var j = JORNAL['ouv' + g.id]; return j && j.head.length && j.sub.length && j.side.length >= 2; }));
    // Kiosk orders (owner, 2 Dec): every dish has an effect, one at a time, 1h of rolê; the chopp jokes.
    var adEl = document.querySelector('.ad-slot'), tabsEl = $('tabs');
    check('banner space sits below the tab bar, away from the game, our own banner while the ad is off', !!adEl && !!tabsEl && !!(tabsEl.compareDocumentPosition(adEl) & Node.DOCUMENT_POSITION_FOLLOWING) && !$('panel').contains(adEl) && (!!adEl.querySelector('.ad-house') || !!(SITE.ad && SITE.ad.on)));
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
      b.run.level = 30; // Centro side of the path taken as done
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

    window.__roleSelftest = { pass: pass, lines: out };
    showModal(pass ? 'Self-test: PASS' : 'Self-test: FAIL', '<pre style="white-space:pre-wrap;font-size:12px">' + out.join('\n') + '</pre>');
  }
})();
