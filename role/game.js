/* Rolê: screen, controls, saving and counting. Rules live in logic.js. */
(function () {
  'use strict';
  var L = window.RoleLogic;
  var SITE = window.ROLE_SITE || {};
  // ?sp=teste (this PC only): a separate save that starts at the end of Rio, to play São Paulo. No cloud, real save untouched.
  var TESTE = /^(localhost|127[.]0[.]0[.]1)$/.test(location.hostname) && /[?&]sp=teste(&|$)/.test(location.search);
  var KEY = TESTE ? 'role-save-sp-teste' : 'role-save-v1';
  var host = location.hostname;
  var isLocal = !(window.RoleAppVideo && window.RoleAppVideo.native) && (host === 'localhost' || host === '127.0.0.1' || host === '' || location.protocol === 'file:'); // the app serves itself from https://localhost
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- counting (same free service as Fofoca do Dia; no cookie, no personal data) ---------- */
  var COUNT_URL = 'https://abacus.jasoncameron.dev/hit/';
  var events = [];
  if (isLocal) window.__roleEvents = events;
  // Our own tests are not players: ?selftest / ?nointro links never count; ?semcontar marks this device for good (=0 undoes).
  function testVisit(q, store) {
    var m = /[?&]semcontar(?:=([^&]*))?(?:&|$)/.exec(q);
    try { if (m) { if (m[1] === '0') store.removeItem('role-nocount'); else store.setItem('role-nocount', '1'); } if (store.getItem('role-nocount')) return true; } catch (e) { if (m && m[1] !== '0') return true; }
    return /[?&](selftest|nointro)(=|&|$)/.test(q);
  }
  var noCount = testVisit(location.search, { getItem: function (k) { return localStorage.getItem(k); }, setItem: function (k, v) { localStorage.setItem(k, v); }, removeItem: function (k) { localStorage.removeItem(k); } });
  function hit(key) {
    var ns = (SITE.counter || {}).abacus;
    if (isLocal) { events.push(key); return; }
    if (noCount) return;
    if (!ns || !/^[a-z0-9-]+$/.test(ns) || !/^[a-z0-9-]+$/.test(key)) return;
    try { fetch(COUNT_URL + ns + '/' + key, { keepalive: true, cache: 'no-store' }).catch(function () {}); } catch (e) {}
  }
  /* Funnel milestones: each one is counted once per device (key m-...), so tools/funnel.py can show where players stop. */
  window.__roleHit = function (k) { hit(k); };
  function milestone(k) {
    if (!meta.m) meta.m = {};
    if (meta.m[k]) return;
    meta.m[k] = 1; hit('m-' + k); save();
  }
  function milestones() {
    if (S.kills > 0) milestone('kill');
    [5, 10, 20, 30, 40].forEach(function (n) { if (S.level >= n) milestone('lv' + n); });
    for (var n = 2; n <= L.PHASES.length; n++) if (L.openPhases(S) >= n) milestone('open' + n);
    if (S.kioskLevel > 1) milestone('kiosk');
    if (S.profile && S.profile.nick) milestone('nick');
    if (S.friends && Object.keys(S.friends).length) milestone('friend');
    if (S.totalGrana > 1000) milestone('grana1k');
    if (S.totalGrana > 100000) milestone('grana100k');
    if (S.bossWins > 0) milestone('boss');
    if (S.pedidos > 0) milestone('pedido');
    if (S.dishCount > 0) milestone('prato');
    if (L.CONQ.some(function (c) { return L.conqDone(S, c.id); })) milestone('conq');
    if (S.streak && S.streak.n >= 2) milestone('streak2');
    if (S.streak && S.streak.n >= 7) milestone('streak7');
  }
  /* ---------- banner (owner, 2 Dec: "um banner da adsterra em algum lugar que nao atrapalhe o jogo") ----------
     One 320x50 space at the very bottom, under the tab bar and above the footer line, far from every game button.
     Off by default: Adsterra refused fofocadodia.com.br and its only unit belongs to kaneempire.github.io, and its
     tested ads were all betting sites (the game is 14+). Until the owner gets a unit for this domain, the space
     shows our own banner. Ad code runs in a frame that cannot send the game page elsewhere. */
  function inApp() { return !!(window.RoleAppVideo && window.RoleAppVideo.native); }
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
    if (!cfg.on || !cfg.html || isLocal || inApp() || /[?&]selftest/.test(location.search)) { houseAd(); return; } // the web banner code never runs in the app
    var f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox'); // no top navigation
    f.title = 'Publicidade'; f.width = w; f.height = h; f.scrolling = 'no';
    f.srcdoc = '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;overflow:hidden}</style></head><body>' + cfg.html + '</body></html>';
    box.appendChild(f);
    hit('adnet');
  }
  setupAd();
  /* ---------- rewarded videos (owner, 2 Dec: "videos de ads para monetizar o jogo", AdSense account ready) ----------
     Google H5 Games Ads (Ad Placement API). Off unless site.js has rewarded: { on: true, client: 'ca-pub-…' }.
     While off, each spot shows our own screen, gives no bonus and only counts the click (to measure interest).
     The bonus is given only when Google reports the ad as viewed (adViewed). See docs/SPEC.md "Rewarded video ads". */
  var RW = SITE.rewarded || {};
  var rwOn = !!(!inApp() && RW.on && /^ca-pub-\d{10,20}$/.test(RW.client || '') && !/[?&]selftest/.test(location.search) && (!isLocal || RW.test));
  function vidOn() { if (inApp()) return window.RoleAppVideo.ready(); return rwOn || !!(window.RoleShorts && window.RoleShorts.ready()); } // app: AdMob only; web: AdSense, or our Shorts (shorts.js) until then
  (function setupRewarded() {
    if (!rwOn) return;
    var sc = document.createElement('script');
    sc.async = true; sc.crossOrigin = 'anonymous';
    sc.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + RW.client;
    sc.setAttribute('data-ad-client', RW.client);
    if (RW.test) sc.setAttribute('data-adbreak-test', 'on');
    document.head.appendChild(sc);
    window.adsbygoogle = window.adsbygoogle || [];
    window.adBreak = window.adConfig = function (o) { window.adsbygoogle.push(o); };
    window.adConfig({ preloadAdBreaks: 'on', sound: 'on' });
  })();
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
  var cloudFrozen = false; // set while a cloud save is being applied, so the page does not overwrite it on the way out
  function save() {
    if (cloudFrozen) return;
    try { localStorage.setItem(KEY, JSON.stringify({ state: S, meta: meta })); } catch (e) {}
  }
  // Used by cloud.js (login and cloud save): the current save as text, and replacing it (then reload).
  if (!TESTE) window.RoleBridge = {
    snapshot: function () { save(); try { return localStorage.getItem(KEY); } catch (e) { return null; } },
    apply: function (raw) { cloudFrozen = true; try { localStorage.setItem(KEY, raw); } catch (e) {} location.reload(); }
  };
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
  // Art loads on demand: the first read of IMG[id] requests that file and the other poses of its family
  // (f3-pastel-r1 brings r2/a/b/tr/ta), so the current screen comes first instead of waiting behind ~900 files.
  var IMG_OK = {}, IMG_KNOWN = {}, IMG_ASKED = {}, IMG_FAM = {};
  function artFamily(id) { return id.replace(/-(r1|r2|a|b|tr|ta)$/, ''); }
  function askArt(id) {
    if (IMG_ASKED[id] || !IMG_KNOWN[id]) return;
    IMG_ASKED[id] = true;
    var tries = 0, base = (SITE.artDir || 'art/game/') + id + '.png';
    // A busy host sometimes drops a request; retry before giving up, otherwise that art stays as the placeholder drawing.
    function loadArt() {
      var im = new Image();
      im.onload = function () { IMG_OK[id] = im; };
      im.onerror = function () { tries += 1; if (tries <= 4) setTimeout(loadArt, 800 * tries); };
      im.src = tries ? base + '?r=' + tries : base;
    }
    loadArt();
    (IMG_FAM[artFamily(id)] || []).forEach(askArt);
  }
  var IMG = typeof Proxy === 'function' ? new Proxy(IMG_OK, {
    get: function (t, k) { if (typeof k === 'string' && !(k in t)) askArt(k); return t[k]; }
  }) : IMG_OK;
  ['tenis-fit-lona', 'tenis-fit-branquinho', 'tenis-fit-concha', 'tenis-fit-pantufa', 'tenis-fit-bolha', 'tenis-fit-colmeia', 'tenis-fit-molas', 'tenis-fit-voadao', 'tenis-fit-sapatilha', 'tenis-fit-caminhada', 'tenis-fit-corrida', 'tenis-fit-foguete', 'bancaria-fit-olimpico-pes', 'bancaria-fit-nicecorre-pes', 'bancaria-fit-tresmarias-pes', 'bancaria-fit-alozen-pes', 'fach-festas', 'fach-tecidos', 'fach-fantasias', 'fach-bazar', 'fach-calcados', 'fach-antiquario', 'banca-oculos', 'banca-mate', 'banca-bijoux', 'banca-pastel', 'gente-sacolas', 'gente-tecido', 'gente-carrinho', 'gente-caixa', 'int-festas', 'int-tecidos', 'int-fantasias', 'int-bazar', 'int-calcados', 'int-antiquario', 'int-brecho', 'int-sebo', 'deca-pechincha', 'deca-carteira', 'deca', 'deca-sacolas', 'deca-caixa', 'peca-1', 'peca-2', 'peca-3', 'peca-4', 'peca-5', 'trem-aberto', 'trem-fechado', 'gerente-quiosque', 'barraca-mate', 'barraca-cadeira', 'barraca-camelo', 'barraca-jornal', 'barraca-podrao', 'barraca-salao', 'barraca-rifa', 'barraca-roda', 'barraca-barracao', 'barraca-cafe', 'barraca-camarote', 'barraca-barca', 'barraca-estudio', 'barraca-farinha', 'barraca-verde', 'barraca-acai', 'barraca-pastel', 'f3-theatro-r1', 'f3-theatro-r2', 'f3-theatro-a', 'f3-theatro-b', 'f3-theatro-tr', 'f3-theatro-ta', 'f3-samba-r1', 'f3-samba-r2', 'f3-samba-a', 'f3-samba-b', 'f3-samba-tr', 'f3-samba-ta', 'f3-barca-r1', 'f3-barca-r2', 'f3-barca-a', 'f3-barca-b', 'f3-barca-tr', 'f3-barca-ta', 'f3-maestro', 'f3-senhora', 'f3-surdo', 'f3-baiana', 'f3-gaivota', 'f3-onda', 'rojao', 'cercadinho', 'espumante', 'tio-selfie', 'sete-ondas', 'fundo-reveillon', 'item-capacetelivro', 'item-carrinholivros', 'item-cartaoleitor', 'item-luvaescalada', 'item-chapeuamarrado', 'item-cabinevip', 'item-trianguloforro', 'item-chapeucouro', 'item-trioforro', 'item-lanterna', 'item-botatrilha', 'item-trempanoramico', 'f3-biblioteca-r1', 'f3-biblioteca-r2', 'f3-biblioteca-a', 'f3-biblioteca-b', 'f3-biblioteca-tr', 'f3-biblioteca-ta', 'f3-bondinho-r1', 'f3-bondinho-r2', 'f3-bondinho-a', 'f3-bondinho-b', 'f3-bondinho-tr', 'f3-bondinho-ta', 'f3-feira-r1', 'f3-feira-r2', 'f3-feira-a', 'f3-feira-b', 'f3-feira-tr', 'f3-feira-ta', 'f3-corcovado-r1', 'f3-corcovado-r2', 'f3-corcovado-a', 'f3-corcovado-b', 'f3-corcovado-tr', 'f3-corcovado-ta', 'f3-bibliotecaria', 'f3-estudante', 'f3-sagui', 'f3-turistavento', 'f3-forrozeiros', 'f3-sanfoneiro', 'f3-guia', 'f3-maquinista', 'fundo-biblioteca-loop', 'fundo-bondinho-loop', 'fundo-feira-loop', 'fundo-corcovado-loop', 'guardiao-acervo-bolsa', 'rei-dos-micos-bolsa', 'sanfoneiro-mascarado-bolsa', 'rei-do-rio-bolsa', 'fundo-theatro-loop', 'fundo-samba-loop', 'fundo-barca-loop', 'fantasma-bolsa', 'rei-momo-falso-bolsa', 'pirata-bolsa', 'fundo-cinelandia-loop', 'bancaria-tenis-sapatilha', 'bancaria-tenis-caminhada', 'bancaria-tenis-corrida', 'bancaria-tenis-foguete', 'bancaria-sem-bolsa-tenis-sapatilha', 'bancaria-sem-bolsa-tenis-caminhada', 'bancaria-sem-bolsa-tenis-corrida', 'bancaria-sem-bolsa-tenis-foguete', 'altinha', 'altinha-oculos-camelo', 'altinha-oculos-espelhado', 'altinha-oculos-polarizado', 'geraldo', 'butico', 'cambista', 'corneteiro', 'perna-de-pau', 'fundo-geral-loop', 'fundo-rampa-loop', 'item-granameia', 'item-chinelorampa', 'item-chapeujornal', 'item-capasaco', 'item-bandeirao', 'item-biscoitobolso', 'bancaria-tenis-voadao', 'bancaria-tenis-molas', 'bancaria-tenis-bolha', 'bancaria-tenis-branquinho', 'bancaria-tenis-concha', 'bancaria-tenis-lona', 'bancaria-tenis-colmeia', 'bancaria-tenis-pantufa', 'bancaria-sem-bolsa-tenis-voadao', 'bancaria-sem-bolsa-tenis-molas', 'bancaria-sem-bolsa-tenis-bolha', 'bancaria-sem-bolsa-tenis-branquinho', 'bancaria-sem-bolsa-tenis-concha', 'bancaria-sem-bolsa-tenis-lona', 'bancaria-sem-bolsa-tenis-colmeia', 'bancaria-sem-bolsa-tenis-pantufa', 'altinha-oculos-julieta', 'altinha-oculos-lupa', 'altinha-oculos-aviador', 'altinha-oculos-quadradao', 'altinha-oculos-redondinho', 'altinha-oculos-gatinha', 'altinha-oculos-coracao', 'altinha-oculos-persiana', 'bola', 'item-bola-murcha', 'item-bola-plastico', 'item-bola-couro', 'item-bola-pro', 'item-bola-autografada', 'item-bola-ouro', 'item-oculos-camelo', 'item-oculos-espelhado', 'item-oculos-polarizado', 'item-oculos-redondinho', 'item-oculos-gatinha', 'item-oculos-quadradao', 'item-oculos-aviador', 'item-oculos-coracao', 'item-oculos-persiana', 'item-oculos-lupa', 'item-oculos-julieta', 'item-tenis-lona', 'item-tenis-branquinho', 'item-tenis-concha', 'item-tenis-pantufa', 'item-tenis-bolha', 'item-tenis-colmeia', 'item-tenis-molas', 'item-tenis-voadao', 'item-tenis-scarpin', 'item-tenis-sapatilha', 'item-tenis-caminhada', 'item-tenis-corrida', 'item-tenis-foguete', 'capoeirista', 'pombo-brigao', 'ladrao-canga', 'ambulante', 'agua-viva', 'sol-de-rachar', 'guarda-sol', 'vala', 'ressaca', 'barata-voadora', 'assaltante', 'chefe-arrastao', 'fundo-copacabana', 'quiosque', 'fundo-ouvidor', 'fundo-ouvidor-loop', 'fundo-lapa-loop', 'fundo-karaoke-loop', 'fundo-boteco-loop', 'fundo-saara-loop', 'biz-mate', 'biz-cadeira', 'biz-camelo', 'biz-jornal', 'biz-podrao', 'biz-salao', 'biz-rifa', 'biz-roda', 'biz-barracao', 'biz-cafe', 'biz-camarote', 'biz-barca', 'biz-estudio', 'biz-farinha', 'biz-verde', 'biz-acai', 'biz-pastel', 'bancaria-cantando', 'garcom', 'caloteiro-bolsa', 'rei-do-fiado-bolsa', 'fundo-central-loop', 'fundo-estudio-loop', 'rei-flanelao-bolsa', 'superdemora-bolsa', 'diretor-bolsa', 'porteiros', 'bancaria', 'bancaria-sem-bolsa', 'trombadao', 'trombadao-bolsa', 'rei-ouvidor', 'rei-ouvidor-bolsa', 'paparazzo', 'ex-banco-0-0', 'ex-banco-0-1', 'ex-banco-1-0', 'ex-banco-1-1', 'ex-banco-2-0', 'ex-banco-2-1', 'ex-banco-3-0', 'ex-banco-3-1', 'ex-olimpico-0-0', 'ex-olimpico-0-1', 'ex-olimpico-1-0', 'ex-olimpico-1-1', 'ex-olimpico-2-0', 'ex-olimpico-2-1', 'ex-olimpico-3-0', 'ex-olimpico-3-1', 'ex-nicecorre-0-0', 'ex-nicecorre-0-1', 'ex-nicecorre-1-0', 'ex-nicecorre-1-1', 'ex-nicecorre-2-0', 'ex-nicecorre-2-1', 'ex-nicecorre-3-0', 'ex-nicecorre-3-1', 'ex-tresmarias-0-0', 'ex-tresmarias-0-1', 'ex-tresmarias-1-0', 'ex-tresmarias-1-1', 'ex-tresmarias-2-0', 'ex-tresmarias-2-1', 'ex-tresmarias-3-0', 'ex-tresmarias-3-1', 'bancaria-fit-olimpico', 'bancaria-fit-nicecorre', 'bancaria-fit-tresmarias', 'bancaria-fit-alozen', 'ex-alozen-0-0', 'ex-alozen-0-1', 'ex-alozen-1-0', 'ex-alozen-1-1', 'ex-alozen-2-0', 'ex-alozen-2-1', 'ex-alozen-3-0', 'ex-alozen-3-1', 'ex-banco-4-0', 'ex-banco-4-1', 'ex-banco-5-0', 'ex-banco-5-1', 'ex-olimpico-4-0', 'ex-olimpico-4-1', 'ex-olimpico-5-0', 'ex-olimpico-5-1', 'ex-nicecorre-4-0', 'ex-nicecorre-4-1', 'ex-nicecorre-5-0', 'ex-nicecorre-5-1', 'ex-tresmarias-4-0', 'ex-tresmarias-4-1', 'ex-tresmarias-5-0', 'ex-tresmarias-5-1', 'ex-alozen-4-0', 'ex-alozen-4-1', 'ex-alozen-5-0', 'ex-alozen-5-1', 'aparelho-0', 'aparelho-1', 'aparelho-2', 'aparelho-3', 'aparelho-4', 'aparelho-5', 'fone-lado', 'altinha-abada-1', 'altinha-abada-2', 'altinha-abada-3', 'altinha-abada-4', 'item-toalha-rosto', 'item-toalha-listrada', 'item-toalha-felpuda', 'item-toalha-time', 'item-toalha-grife', 'item-luvas', 'item-cintao', 'item-cronometro', 'item-galao', 'item-toalhinha', 'fundo-marco-loop', 'fundo-se-loop', 'rei-paraguaizinho-bolsa', 'furador-de-fila-bolsa', 'f3-marco-r1', 'f3-marco-r2', 'f3-marco-a', 'f3-marco-b', 'f3-marco-tr', 'f3-marco-ta', 'f3-se-r1', 'f3-se-r2', 'f3-se-a', 'f3-se-b', 'f3-se-tr', 'f3-se-ta', 'f3-sacoleira', 'f3-locutor', 'f3-apressado', 'f3-guardachuvas', 'item-sacolaoxxl', 'item-megafone', 'item-megafonepromo', 'item-sacoleiro', 'item-cotoveleira', 'item-bilheteouro', 'item-vagaovip', 'fundo-geral-verde-loop', 'fundo-liberdade-loop', 'fundo-mercadao-loop', 'fundo-paulista-loop', 'fundo-ibira-loop', 'fundo-marginal-loop', 'fundo-vila-loop', 'mestre-karaoke-bolsa', 'barao-mortadela-bolsa', 'estatua-viva-bolsa', 'coach-5h-bolsa', 'motoboy-fantasma-bolsa', 'hostess-lista-bolsa', 'f3-liberdade-r1', 'f3-liberdade-r2', 'f3-liberdade-a', 'f3-liberdade-b', 'f3-liberdade-tr', 'f3-liberdade-ta', 'f3-mercadao-r1', 'f3-mercadao-r2', 'f3-mercadao-a', 'f3-mercadao-b', 'f3-mercadao-tr', 'f3-mercadao-ta', 'f3-paulista-r1', 'f3-paulista-r2', 'f3-paulista-a', 'f3-paulista-b', 'f3-paulista-tr', 'f3-paulista-ta', 'f3-ibira-r1', 'f3-ibira-r2', 'f3-ibira-a', 'f3-ibira-b', 'f3-ibira-tr', 'f3-ibira-ta', 'f3-marginal-r1', 'f3-marginal-r2', 'f3-marginal-a', 'f3-marginal-b', 'f3-marginal-tr', 'f3-marginal-ta', 'f3-vila-r1', 'f3-vila-r2', 'f3-vila-a', 'f3-vila-b', 'f3-vila-tr', 'f3-vila-ta', 'f3-taiko', 'f3-lanterneira', 'f3-mortadeleiro', 'f3-turistalanche', 'f3-violinista', 'f3-skatista', 'f3-patinador', 'f3-yogi', 'f3-caminhoneiro', 'f3-vendedoragua', 'f3-porteirobar', 'f3-influencer', 'item-tamanco', 'item-lanternasorte', 'item-karaokeouro', 'item-papelmanteiga', 'item-fidelidade', 'item-chapaouro', 'item-caraparede', 'item-chapeumoedas', 'item-triorua', 'item-patins', 'item-isotonico', 'item-personal5h', 'item-capacete_rosa', 'item-banana', 'item-helicoptero', 'item-pulseiravip', 'item-saltofirme', 'item-hostessparticular', 'f3-minhocao-a', 'f3-minhocao-b', 'f3-minhocao-r1', 'f3-minhocao-r2', 'f3-minhocao-ta', 'f3-minhocao-tr', 'fundo-minhocao-loop', 'patinador-turbo-bolsa', 'f3-pipoqueiro', 'item-campainha', 'item-joelhopatins', 'item-tuktuk', 'f3-augusta-a', 'f3-augusta-b', 'f3-augusta-r1', 'f3-augusta-r2', 'f3-augusta-ta', 'f3-augusta-tr', 'fundo-augusta-loop', 'dj-calcada-bolsa', 'f3-espetinheiro', 'f3-baladeira', 'item-fonedj', 'item-purpurina', 'item-cabinedj', 'f3-marquise-a', 'f3-marquise-b', 'f3-marquise-r1', 'f3-marquise-r2', 'f3-marquise-ta', 'f3-marquise-tr', 'fundo-marquise-loop', 'rei-da-marquise-bolsa', 'f3-instrutor', 'f3-skatista2', 'item-freiopatins', 'item-rodinhasgel', 'item-pistaparticular', 'f3-pinheiros-a', 'f3-pinheiros-b', 'f3-pinheiros-r1', 'f3-pinheiros-r2', 'f3-pinheiros-ta', 'f3-pinheiros-tr', 'fundo-pinheiros-loop', 'rei-do-pedal-bolsa', 'f3-ciclista', 'f3-capivara', 'item-luvaspedal', 'item-marchaleve', 'item-biketurbo', 'f3-grafite-a', 'f3-grafite-b', 'f3-grafite-r1', 'f3-grafite-r2', 'f3-grafite-ta', 'f3-grafite-tr', 'fundo-grafite-loop', 'grafiteiro-sem-moldura-bolsa', 'f3-grafiteira', 'f3-caio', 'item-oculosprotecao', 'item-jaquetarespingada', 'item-muralparticular', 'f3-bras-a', 'f3-bras-b', 'f3-bras-r1', 'f3-bras-r2', 'f3-bras-ta', 'f3-bras-tr', 'fundo-bras-loop', 'rei-do-atacado-bolsa', 'f3-feirante', 'f3-caiosacolas', 'item-carrinhodobravel', 'item-pochetefeirante', 'item-vanparticular', 'f3-kart-a', 'f3-kart-b', 'f3-kart-r1', 'f3-kart-r2', 'f3-kart-ta', 'f3-kart-tr', 'fundo-kart-loop', 'caio-madrugada-bolsa', 'f3-bandeirinha', 'f3-mecanico', 'item-farolmilha', 'item-macacaopiloto', 'item-kartoficial', 'f3-ceasa-r1', 'f3-ceasa-r2', 'f3-ceasa-a', 'f3-ceasa-b', 'f3-ceasa-tr', 'f3-ceasa-ta', 'fundo-ceasa-loop', 'rei-do-caixote-bolsa', 'f3-vendedorafruta', 'f3-caiocaixote', 'item-luvacarregador', 'item-aventalceasa', 'item-caminhaofrutas', 'f3-pastel-r1', 'f3-pastel-r2', 'f3-pastel-a', 'f3-pastel-b', 'f3-pastel-tr', 'f3-pastel-ta', 'pasteleiro-fantasma-bolsa', 'f3-jurado', 'f3-pasteleira', 'item-espatulachapa', 'item-aventalconcurso', 'item-pastelariaparticular', 'f3-feiradom-r1', 'f3-feiradom-r2', 'f3-feiradom-a', 'f3-feiradom-b', 'f3-feiradom-tr', 'f3-feiradom-ta', 'colecionador-de-leque-bolsa', 'f3-vendedoraleque', 'item-lequeseda', 'item-gatosorte', 'item-barracafeira', 'biz-frutas', 'barraca-frutas', 'biz-brecho', 'barraca-brecho', 'biz-bike', 'barraca-bike', 'biz-galeria', 'barraca-galeria', 'biz-mochi', 'barraca-mochi', 'biz-omakase', 'barraca-omakase', 'biz-livraria', 'barraca-livraria', 'f3-natal25-r1', 'f3-natal25-r2', 'f3-natal25-a', 'f3-natal25-b', 'f3-natal25-tr', 'f3-natal25-ta', 'papai-noel-falsificado-bolsa', 'f3-vendedoraenfeite', 'f3-caiopresentes', 'item-sacolanatal', 'item-botaneve', 'item-trenoparticular', 'f3-desfile-r1', 'f3-desfile-r2', 'f3-desfile-a', 'f3-desfile-b', 'f3-desfile-tr', 'f3-desfile-ta', 'estilista-copiao-bolsa', 'f3-modelo', 'f3-costureira', 'item-fitametrica', 'item-brochelantejoula', 'item-passarelaparticular', 'f3-corrida-r1', 'f3-corrida-r2', 'f3-corrida-a', 'f3-corrida-b', 'f3-corrida-tr', 'f3-corrida-ta', 'corredor-de-fantasia-bolsa', 'f3-torcedora', 'f3-hidratacao', 'item-tenisprova', 'item-medalhaparticipacao', 'item-carroapoio', 'f3-livraria-r1', 'f3-livraria-r2', 'f3-livraria-a', 'f3-livraria-b', 'f3-livraria-tr', 'f3-livraria-ta', 'f3-museu-r1', 'f3-museu-r2', 'f3-museu-a', 'f3-museu-b', 'f3-museu-tr', 'f3-museu-ta', 'f3-estacao-r1', 'f3-estacao-r2', 'f3-estacao-a', 'f3-estacao-b', 'f3-estacao-tr', 'f3-estacao-ta', 'traca-de-oculos-bolsa', 'f3-autor', 'f3-leitor', 'item-marcapaginas', 'item-oculosleitura', 'item-estanteparticular', 'fundo-livraria-loop', 'estatua-que-anda-bolsa', 'f3-vigia', 'f3-curadora', 'item-sapatosilencio', 'item-lanternamuseu', 'item-alaparticular', 'fundo-museu-loop', 'bilheteiro-sumido-bolsa', 'f3-maquinista', 'f3-excursionista', 'item-bilheteplus', 'item-botaplataforma', 'item-vagaoparticular', 'fundo-estacao-loop', 'f3-patins-r1', 'f3-patins-r2', 'f3-patins-a', 'f3-patins-b', 'f3-patins-tr', 'f3-patins-ta', 'caio-patins-turbo-bolsa', 'f3-arbitro', 'f3-fotografo', 'item-rodinhaspremium', 'item-faixapatins', 'item-pistaparticularibira', 'fundo-patins-loop', 'f3-sup-r1', 'f3-sup-r2', 'f3-sup-a', 'f3-sup-b', 'f3-sup-tr', 'f3-sup-ta', 'lanchinha-pirata-bolsa', 'f3-instrutorsup', 'f3-pescador', 'item-coleterosa', 'item-remocarbono', 'item-pranchaparticular', 'fundo-sup-loop', 'f3-regata-r1', 'f3-regata-r2', 'f3-regata-a', 'f3-regata-b', 'f3-regata-tr', 'f3-regata-ta', 'caio-capitao-bolsa', 'f3-juizregata', 'f3-torcedorregata', 'item-luvamarinheiro', 'item-bonecapitao', 'item-veleiroparticular', 'fundo-regata-loop', 'biz-standup', 'barraca-standup', 'f3-piquenique-r1', 'f3-piquenique-r2', 'f3-piquenique-a', 'f3-piquenique-b', 'f3-piquenique-tr', 'f3-piquenique-ta', 'formiga-gigante-bolsa', 'f3-vendedorpicole', 'f3-jogadorfrisbee', 'item-chapeulargo', 'item-cestapiquenique', 'item-toldoparticular', 'fundo-piquenique-loop', 'f3-jaragua-r1', 'f3-jaragua-r2', 'f3-jaragua-a', 'f3-jaragua-b', 'f3-jaragua-tr', 'f3-jaragua-ta', 'guia-perdido-bolsa', 'f3-guiatrilha', 'f3-trilheiro', 'item-botajaragua', 'item-garrafatermica', 'item-miranteparticular', 'fundo-jaragua-loop', 'f3-embu-r1', 'f3-embu-r2', 'f3-embu-a', 'f3-embu-b', 'f3-embu-tr', 'f3-embu-ta', 'rei-do-bibelo-bolsa', 'f3-artesa', 'f3-turistaembu', 'item-sacolareforcada', 'item-pochetetroco', 'item-barracaembu', 'fundo-embu-loop', 'biz-artesanato', 'barraca-artesanato', 'f3-barcopin-r1', 'f3-barcopin-r2', 'f3-barcopin-a', 'f3-barcopin-b', 'f3-barcopin-tr', 'f3-barcopin-ta', 'fundo-barcopin-loop', 'f3-farialima-r1', 'f3-farialima-r2', 'f3-farialima-a', 'f3-farialima-b', 'f3-farialima-tr', 'f3-farialima-ta', 'fundo-farialima-loop', 'f3-oscar-r1', 'f3-oscar-r2', 'f3-oscar-a', 'f3-oscar-b', 'f3-oscar-tr', 'f3-oscar-ta', 'fundo-oscar-loop', 'capivara-rei-bolsa', 'gerente-do-juro-alto-bolsa', 'influencer-do-provador-bolsa', 'f3-barqueiro', 'f3-pescadorpin', 'f3-executivo', 'f3-estagiario', 'f3-modelooscar', 'f3-lojistaoscar', 'item-ancoradebolso', 'item-coolergelado', 'item-barcoparticular', 'item-pastaexecutiva', 'item-cafeexpresso', 'item-salaparticular', 'item-sacolagrife', 'item-cartaodourado', 'item-vitrineparticular', 'f3-shopping-r1', 'f3-shopping-r2', 'f3-shopping-a', 'f3-shopping-b', 'f3-shopping-tr', 'f3-shopping-ta', 'fundo-shopping-loop', 'f3-boutique-r1', 'f3-boutique-r2', 'f3-boutique-a', 'f3-boutique-b', 'f3-boutique-tr', 'f3-boutique-ta', 'fundo-boutique-loop', 'seguranca-do-shopping-bolsa', 'concorrente-da-frente-bolsa', 'f3-promotora', 'f3-faxineiro', 'f3-clientechique', 'f3-garcomboutique', 'item-tenisesteira', 'item-cartaofidelidade', 'item-coberturashopping', 'item-bandejadourada', 'item-saltoinaugural', 'item-boutiqueparticular', 'f3-festarua-r1', 'f3-festarua-r2', 'f3-festarua-a', 'f3-festarua-b', 'f3-festarua-tr', 'f3-festarua-ta', 'fundo-festarua-loop', 'f3-blocosp-r1', 'f3-blocosp-r2', 'f3-blocosp-a', 'f3-blocosp-b', 'f3-blocosp-tr', 'f3-blocosp-ta', 'fundo-blocosp-loop', 'f3-theatrosp-r1', 'f3-theatrosp-r2', 'f3-theatrosp-a', 'f3-theatrosp-b', 'f3-theatrosp-tr', 'f3-theatrosp-ta', 'fundo-theatrosp-loop', 'dj-do-poste-bolsa', 'foliao-de-pernas-de-pau-bolsa', 'fantasma-do-camarote-bolsa', 'f3-malabarista', 'f3-vendedorespetinho', 'f3-passista', 'f3-ambulantebloco', 'f3-sopranodiva', 'f3-maestro', 'item-baquetadourada', 'item-copofestival', 'item-palcoparticular', 'item-estandartebolso', 'item-cordaobloco', 'item-trioparticular', 'item-luvaveludo', 'item-binoculoopera', 'item-camaroteparticular', 'biz-casashows', 'biz-fantasias', 'biz-bistro', 'f3-bixiga-r1', 'f3-bixiga-r2', 'f3-bixiga-a', 'f3-bixiga-b', 'f3-bixiga-tr', 'f3-bixiga-ta', 'f3-viradasp-r1', 'f3-viradasp-r2', 'f3-viradasp-a', 'f3-viradasp-b', 'f3-viradasp-tr', 'f3-viradasp-ta', 'f3-mirante-r1', 'f3-mirante-r2', 'f3-mirante-a', 'f3-mirante-b', 'f3-mirante-tr', 'f3-mirante-ta', 'fundo-bixiga-loop', 'fundo-viradasp-loop', 'fundo-mirante-loop', 'nonno-das-massas-bolsa', 'estourador-de-champanhe-bolsa', 'ascensorista-sumido-bolsa', 'f3-sanfoneiro', 'f3-garcomcantina', 'f3-vendedorvirada', 'f3-dancarinavirada', 'f3-turistamirante', 'f3-garcomterraco', 'item-luvaforno', 'item-tabuleiromassa', 'item-cantinaparticular', 'item-chapeuvirada', 'item-tacadourada', 'item-varandavirada', 'item-tenisgrudado', 'item-lunetamirante', 'item-terracoparticular', 'biz-cantina', 'biz-emporio', 'biz-cafemirante', 'biz-boutique', 'fundo-bomretiro-loop', 'biz-atelie', 'barraca-atelie', 'barraca-box25', 'barraca-lojarosa', 'biz-box25', 'barraca-padoca', 'biz-padoca', 'barraca-yaki', 'biz-yaki', 'barraca-truck', 'biz-truck', 'barraca-moto', 'biz-moto', 'barraca-cowork', 'biz-cowork', 'biz-lojarosa'].forEach(function (id) {
    IMG_KNOWN[id] = true;
    var f = artFamily(id); (IMG_FAM[f] = IMG_FAM[f] || []).push(id);
    if (typeof Proxy !== 'function') askArt(id); // very old browsers: load everything, as before
  });

  /* ---------- state ---------- */
  if (TESTE && /[?&]novo(&|=|$)/.test(location.search)) { try { localStorage.removeItem(KEY); } catch (e) {} history.replaceState(null, '', location.search.replace(/[&]novo(=1)?/, '')); }
  var S = load();
  var fresh = !S;
  if (!S) S = L.newState(Date.now());
  if (TESTE && fresh) {
    fresh = false; S.feitas = L.SP.rioPhases; S.bossWins = 2; S.level = 60; S.run.bossWins = 10; S.run.level = 128; S.run.shoes = 4; S.kioskLevel = 8; S.grana = 2000000;
    S.biz = { mate: { lvl: 10, stock: 0, acc: 0, mgr: 0, t: 0, ev: 0 }, barca: { lvl: 4, stock: 0, acc: 0, mgr: 0, t: 0, ev: 0 }, estudio: { lvl: 3, stock: 0, acc: 0, mgr: 0, t: 0, ev: 0 } };
  }
  var jump = TESTE && +(/[?&]fase=(\d+)/.exec(location.search) || [])[1]; // &fase=38..43: go straight to a São Paulo phase of the test save
  if (jump >= 36 && jump <= L.PHASES.length) {
    if (!S.sp) { L.SP.on = true; L.spChoose(S, 'holding'); }
    for (var q = 28; q < L.STAGES.length; q++) S.run.byStage[q] = Math.max(S.run.byStage[q] || 0, 5000);
    L.setPhase(S, jump - 1); S.run.level = Math.max(S.run.level, 150); S.hunting = true; S.pique = L.PIQUE_MAX;
  }
  if (isLocal) window.__roleState = function () { return S; }; // local preview only: lets the art check put any villain on stage
  if (meta.topPhase == null) meta.topPhase = L.currentPhase(S); // highest phase ever entered (the return popup points to the next one)
  var openAway = L.openPhases(S), faintsAway = S.faints || 0;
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
  // Own background of the new areas (Lapa, Central, Estúdio); the others share the Ouvidor street.
  function stageArt() { if (isGym()) return IMG['fundo-maromba-loop'] || null; if (L.stage(S).shop) return IMG['fundo-saara-loop'] || null; if (L.stage(S).geral) return IMG[S.run.stage === 17 ? 'fundo-rampa-loop' : S.run.stage === 19 ? 'fundo-geral-verde-loop' : 'fundo-geral-loop'] || null; /* stage 17: the access ramps; stage 19: the rival crowd in green and white */ if (S.run.stage >= 21) return IMG[['fundo-theatro-loop', 'fundo-samba-loop', 'fundo-barca-loop', 'fundo-biblioteca-loop', 'fundo-bondinho-loop', 'fundo-feira-loop', 'fundo-corcovado-loop', 'fundo-marco-loop', 'fundo-se-loop', 'fundo-liberdade-loop', 'fundo-mercadao-loop', 'fundo-paulista-loop', 'fundo-ibira-loop', 'fundo-marginal-loop', 'fundo-vila-loop', 'fundo-minhocao-loop', 'fundo-augusta-loop', 'fundo-marquise-loop', 'fundo-pinheiros-loop', 'fundo-grafite-loop', 'fundo-bras-loop', 'fundo-kart-loop', 'fundo-ceasa-loop', 'fundo-mercadao-loop', 'fundo-liberdade-loop', 'fundo-marco-loop', 'fundo-bomretiro-loop', 'fundo-paulista-loop', 'fundo-livraria-loop', 'fundo-museu-loop', 'fundo-estacao-loop', 'fundo-patins-loop', 'fundo-sup-loop', 'fundo-regata-loop', 'fundo-piquenique-loop', 'fundo-jaragua-loop', 'fundo-embu-loop', 'fundo-barcopin-loop', 'fundo-farialima-loop', 'fundo-oscar-loop', 'fundo-shopping-loop', 'fundo-boutique-loop', 'fundo-festarua-loop', 'fundo-blocosp-loop', 'fundo-theatrosp-loop', 'fundo-bixiga-loop', 'fundo-viradasp-loop', 'fundo-mirante-loop'][S.run.stage - 21]] || null; var k = ['fundo-lapa-loop', 'fundo-central-loop', 'fundo-estudio-loop', 'fundo-karaoke-loop', 'fundo-boteco-loop', 'fundo-cinelandia-loop'][(S.run.stage || 0) - 7]; return k ? IMG[k] : null; }
  function isGym() { var sh = L.stage(S).shop; return !!(sh && sh.gym); }
  function drawOuvidor(t) {
    if (isGym() && !stageArt() && IMG['fundo-copacabana']) { cx.drawImage(IMG['fundo-copacabana'], 0, 0, W, H); return; } // until the Leme gym has its own picture
    var loop = stageArt() || IMG['fundo-ouvidor-loop'], bg = IMG['fundo-ouvidor'];
    if (loop) { // seamless panorama: repeat it side by side
      var tw = H * loop.width / loop.height, lo = scrollX % tw;
      for (var lx = -lo; lx < W; lx += tw) cx.drawImage(loop, lx, 0, tw, H);
      if (L.stage(S).geral) { cx.fillStyle = 'rgba(255,244,222,0.24)'; cx.fillRect(0, 0, W, H * 0.745); } // soften the crowd so the runners stand out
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
    'Sexta à Noite: mesas na calçada, roda de samba e três multidões. No escuro ele some mais rápido. Grana ×7.',
    'Último Capítulo: com a novela no ar a rua fica vazia e dá pra correr. No intervalo comercial, o bar inteiro sai pra rua! Olhe o relógio do intervalo. Grana ×10.',
    'Bloco no Ouvidor: confete, serpentina e foliões fantasiados. Na multidão são três lados (esquerda, meio ou direita), a nuvem de confete esconde o ladrão e o apito do mestre de bateria às vezes entrega ele. Grana ×13.',
    'Dia da Greve: sem ônibus, o Rio inteiro a pé. Estações de bike Laranjinha na rua: se ela pega a bike, encosta no ladrão; se ele pega, dispara. Grana ×19.',
    'Escadaria Colorida na Lapa: no meio da corrida há um trecho de degraus onde os dois ficam lentos e vence quem tem mais fôlego (nível alto e a Garrafinha d\'Água ajudam). Grana ×4.',
    'Central do Brasil, Trem das 18h: a Rosângela corre pela plataforma e se espreme no vagão lotado. Entrar antes do apito (25 segundos) paga o prêmio cheio e conta pra meta; depois, vem o próximo trem e paga só metade.',
    'Estúdio da Rede Bolha, Ao Vivo: o audiômetro sobe a cada desvio e escolha certa na multidão, cai a cada tropeço e quando o ladrão some. Quanto mais audiência, mais o prêmio: até o dobro. No topo conta como recorde. Grana ×13, até ×26 com a audiência lá em cima.',
    'Karaokê da Lapa: aqui ninguém corre atrás de ninguém! A Rosângela canta uma música de 40 segundos e a plateia reage: pedem música (ela sabe a letra?), alguém quer cantar na vez dela (dueto?), a fila do drink atrasa tudo, às vezes ela derruba o chopp da mesa da frente (e paga outro) e a galera aplaude ou vaia. Plateia boa paga cachê de até ×1,8; abaixo de 15% ela é vaiada e sai do palco. Grana ×6.',
    'Boteco do Jabuti, no Leblon: você é o Zeca, garçom há trinta anos. Um freguês saiu sem pagar e o Zeca corre atrás dele com a bandeja na mão (seis chopps). Cada tropeço derruba um chopp: com a bandeja cheia a conta rende o prêmio inteiro, vazia só metade. Grana ×8.',
    'Chuva de Granizo na Cinelândia: a cada 40 segundos cai uma pancada de 15 segundos. Pedra de gelo acerta tanto ela (o ladrão abre distância) quanto ele (ela encosta). Com o Guarda-chuva da Loja ela quase não é atingida. Grana ×3.',
    'Saara, aniversário da Dona Marlene: a Deca vai de loja em loja comprar balões, velas, chapéus de festa e toalha de mesa, pechinchando em cada porta. Lista fechada antes de o comércio baixar as portas paga o prêmio inteiro; depois, só metade.',
    'Saara, fantasia de Carnaval: tiara de sereia, saia de tule, glitter e máscara de baile. Pechincha em quatro lojas antes de as portas baixarem. Grana ×6.',
    'Saara, presentes de Natal: chinelo do Seu Tião, dominó da Cidinha, caneca do amigo secreto e pisca-pisca. A multidão do 13º atrapalha. Grana ×7.',
    'Saara, coleção A Madame e o Malandro: a Deca garimpa cinco peças de louça (a Madame, o Malandro, o jantar de macarrão, o amigo buldogue e os três filhotes) nos antiquários, antes de as portas baixarem. Coleção completa paga o prêmio inteiro e conta pra meta. Grana ×6,6.',
    'Geral do Maracanã, A Rampa: o cambista levou o ingresso do Seu Geraldo, torcedor doente do Urubu FC. Atravesse a rampa antes do apito. E cuidado com o Butico, que cobiça a bandeira dele.',
    'Na Geral, em pé e ao nível do gramado: quarenta graus, pancada de chuva com copo voador e um corneteiro que fugiu com o radinho.',
    'Bola na Geral: caiu na torcida, virou pelada, e o Perna de Pau saiu correndo com ela no meio do papel picado.',
    'Treino na orla do Leme: barra fixa, paralelas, prancha, supino, remo e agachamento. Sem ladrão: fecha o circuito antes de o sol esquentar e a grana vem cheia (depois, metade). Roupa de academia melhor rende mais.',
    'Noite de Ópera no Theatro Municipal: levaram a bolsa da soprano! A cada 20 segundos a orquestra para por 7. Na pausa ninguém corre: quem faz barulho leva "shhh" e perde terreno. Chefe: o Fantasma do Municipal.',
    'Dia de Desfile no Sambódromo: a peça da fantasia sumiu na bolsa. Acompanhe a batida da bateria: cada acerto seguido (até 10) deixa a Rosângela mais rápida e a bolsa paga mais. Atravessou, zera. Chefe: o Falso Rei Momo.',
    'Barca para Niterói: o ladrão embarcou! A cada 12 segundos vem uma onda e quem perde o equilíbrio fica para trás. Chefe: o Pirata da Baía.',
    'Biblioteca Nacional: silêncio, por favor! De tempos em tempos desaba uma chuva de livros das estantes e acerta os dois. No meio do caminho há uma escadaria de mármore. Chefe: o Guardião do Acervo.',
    'Bondinho do Pão de Açúcar: o ladrão pulou no bondinho! De tempos em tempos vem uma ventania e quem perde o equilíbrio fica para trás. Há um trecho de escadaria no morro. Chefe: o Rei dos Micos.',
    'Feira de São Cristóvão: forró na barraca! Acompanhe o compasso da sanfona: cada acerto seguido (até 10) deixa a Rosângela mais rápida e a bolsa paga mais. Perdeu o tom, zera. Chefe: o Sanfoneiro Mascarado.',
    'Corcovado, o Último Rolê: a neblina desce a cada 22 segundos e ninguém enxerga o caminho. Na neblina, quem faz barulho tropeça no escuro. A lanterna e a bota de trilha ajudam. Chefe: o Rei do Rio.',
    '25 de Março, São Paulo: de tempos em tempos vem a PROMOÇÃO RELÂMPAGO e a multidão joga sacola para todo lado, nela ou no ladrão. Três caminhos nas esquinas. Chefe: o Rei do Paraguaizinho.',
    'Estação da Sé na hora do rush: a cada trem que abre a porta, a multidão empurra quem não se segurar. Tem escada rolante parada no caminho. Chefe: o Furador de Fila Supremo.',
    'Liberdade, noite das lanternas: acertar a batida em sequência deixa ela mais rápida e a bolsa paga mais. Três caminhos nas esquinas. Chefe: o Mestre do Karaokê.',
    'Mercadão: ela corre com o sanduíche gigante. Cada tombo derruba uma fatia e a recompensa encolhe. Chefe: o Barão da Mortadela.',
    'Paulista de domingo: quando a moeda cai, todo mundo vira estátua. Quem se mexe se atrapalha. Chefe: a Estátua Viva.',
    'Ibirapuera antes do sol: bicicletas pelo caminho (quem pega primeiro dispara) e uma ladeira que cansa. Chefe: o Coach das Cinco.',
    'Marginal parada: no corredor de moto voam retrovisores, nela ou no ladrão, e na garoa ele escorrega. Chefe: o Motoboy Fantasma.',
    'Vila Madalena: cada desvio aumenta o hype da fila (a bolsa paga mais) e a fila empurra de tempos em tempos. Chefe: a Hostess da Lista.',
    'Minhocão: o elevado abre e a multidão empurra de tempos em tempos, e nas estações de bicicleta quem pega primeiro ganha metros. Chefe: o Patinador Turbo.',
    'Rua Augusta: correndo no grave da caixa de som a bolsa paga mais, e cada esquina tem três caminhos. Chefe: o DJ da Calçada.',
    'Marquise do Ibirapuera: aula de patins com o Caio. Quando ele apita, todo mundo para; quem se mexer cai sentado. Chefe: o Rei da Marquise.',
    'Marginal Pinheiros: pedal na ciclovia do rio ao pôr do sol. Pegue o vácuo do pelotão e aguente a subida da ponte. Chefe: o Rei do Pedal.',
    'Beco do Grafite: os murais da Vila Madalena com o Caio. Jatos de spray acertam ela ou o ladrão, e às vezes o Caio fecha o beco na frente dele. Chefe: o Grafiteiro Sem Moldura.',
    'Brás de madrugada: compras pra loja com o Caio. Cada tropeço derruba uma sacola (a compra paga menos), mas o Caio pega muitas no ar. Chefe: o Rei do Atacado.',
    '24 Horas de Kart na Granja Viana: sem ladrão, é ela contra o Caio. Ultrapasse antes da bandeirada; de noite todo mundo roda mais, no box ganha quem sair primeiro e colada nele ela pega o vácuo. Chefe: o Caio na Madrugada.',
    'CEASA de madrugada: frutas pra loja com o Caio. Cada tropeço derruba um caixote (a carga paga menos), mas o Caio pega muitos no ar. Chefe: o Rei do Caixote.',
    'Concurso do Pastel no Mercadão: corra no ritmo da chapa e o pastel sai no ponto; fora do ritmo, queima. Chefe: o Pasteleiro Fantasma.',
    'Feira de domingo na Liberdade: a multidão empurra em ondas, e às vezes o Caio corta caminho pela galeria e fecha o ladrão. Chefe: o Colecionador de Leque.',
    'Véspera de Natal na 25 de Março: a promoção faz chover caixa de presente e cada loja que abre solta uma onda de gente. Chefe: o Papai Noel Falsificado.',
    'Desfile de moda na rua do Bom Retiro: cada desvio bonito vira pose e a plateia sobe; plateia cheia paga mais. Chefe: o Estilista Copião.',
    'Corrida de fim de ano na Paulista: três pistas em cada bifurcação e a subida da avenida cansa as pernas. Chefe: o Corredor de Fantasia.',
    'Noite de autógrafos na Livraria do Conjunto: silêncio entre as estantes (um esbarrão custa metros) e livros caindo das prateleiras. Chefe: a Traça de Óculos.',
    'Noite no museu da Luz: quando as estátuas olham, ninguém se mexe; rangeu o piso, perdeu metros. Chefe: a Estátua Que Anda.',
    'Trem de domingo na Estação da Luz: o apito congela a plataforma e há três plataformas a escolher em cada bifurcação. Chefe: o Bilheteiro Sumido.',
    'Corrida de patins no Ibirapuera: sem ladrão, só a Rosângela contra o Caio. Por dentro ganha terreno, por fora perde; no vácuo dele ela ganha embalo. Chefe: o Caio de Patins Turbo.',
    'Aula de stand-up paddle na represa de Guarapiranga: a marola das lanchas balança a prancha e quem não se equilibra perde terreno. Chefe: a Lanchinha Pirata.',
    'Regata de veleiro na Guarapiranga: sem ladrão, só a Rosângela contra o Caio. A favor do vento ganha terreno, contra o vento perde. Chefe: o Caio Capitão.',
    'Piquenique no Parque Villa-Lobos: frisbees e bolas chovem no gramado e quem leva na cabeça perde terreno. Chefe: a Formiga Gigante.',
    'Trilha no Pico do Jaraguá: degraus de pedra pedem fôlego e a neblina esconde o caminho. Chefe: o Guia Perdido.',
    'Feira de artesanato em Embu: as compras se empilham nos braços e o Caio ajuda a segurar. Chefe: o Rei do Bibelô.',
    'Passeio de barco no Rio Pinheiros: as ondas dos outros barcos balançam o convés e quem não segura perde terreno. Chefe: a Capivara-Rei.',
    'Rodada de bancos na Faria Lima: a reunião de crédito exige silêncio e quem faz barulho leva bronca. Chefe: o Gerente do Juro Alto.',
    'Vitrines de luxo na Oscar Freire: a plateia sobe com cada desvio e o hype paga mais. Chefe: a Influencer do Provador.',
    'Visita ao Shopping Jardim Imperial: escada rolante e três corredores em cada cruzamento. Chefe: a Segurança do Shopping.',
    'Inauguração da Boutique da Rosângela: ondas de clientes e uma bandeja de taças que o Caio ajuda a segurar. Chefe: o Concorrente da Frente.',
    'Festival de rua na Augusta: o grave marca o compasso e três caminhos em cada cruzamento. Chefe: o DJ do Poste.',
    'Bloco de Carnaval na Vila Madalena: o surdo marca o compasso e o confete esconde o ladrão. Chefe: o Folião de Pernas de Pau.',
    'Noite de Ópera no Theatro Municipal de SP: silêncio nas pausas e a soprano atrás da bolsa. Chefe: o Fantasma do Camarote.',
    'Festa Italiana no Bixiga: uma pilha de pizzas nos braços e o Caio segurando as que caem. Chefe: o Nonno das Massas.',
    'Virada de Ano na Paulista: chove papel picado e quem leva confete na cara perde terreno. Chefe: o Estourador de Champanhe.',
    'Mirante no terraço do Centro: escada até o alto e um elevador lotado que empurra todo mundo. Chefe: o Ascensorista Sumido.',
  ];
  // Copacabana difficulties of phases 9, 11 and 13 (owner, 2 Dec: "crie o maximo possivel").
  var COPA_INFO = {
    4: 'Telão da Copa: a cada 90s a Germânia faz um gol e a próxima onda de inimigos vem 6% mais forte (até 7 gols). Depois do 7º sai o gol de honra: 1 minuto de grana em dobro. O placar zera a cada 12 minutos.',
    5: 'Réveillon na Areia: a cada 2 minutos tem 20s de queima de fogos. Todo mundo olha pro céu: grana em dobro e os inimigos batem pela metade.',
    6: 'Paparazzi na Areia: o casal Kaká Brilho e Dudu Sarado terminou e a orla encheu de paparazzi. O flash deixa o herói tonto (perde um golpe). Os Óculos da Loja bloqueiam o flash: Camelô 1/3, Espelhado 2/3, Polarizado sempre. Às vezes o paparazzo larga um furo: grana ×3.'
  };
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
  // Stand-in for the Geral while there is no art: sky, stands full of heads, the strip of grass.
  function drawGeralBack() {
    cx.fillStyle = '#9FD3F0'; cx.fillRect(0, 0, W, 190);
    cx.fillStyle = '#B8B2A6'; cx.fillRect(0, 190, W, RUN_GROUND - 190);
    var cols = ['#E24B4A', '#2C2C2A', '#F1EFE8', '#BA7517', '#E24B4A', '#2C2C2A'], o = scrollX * 0.3;
    for (var row = 0; row < 5; row++) for (var k = -1; k < W / 30 + 2; k++) {
      var x = k * 30 - (o % 30) + (row % 2) * 15, n = Math.floor(o / 30) + k + row * 3;
      blob(x, 225 + row * 34, 11, cols[((n % 6) + 6) % 6]);
    }
    cx.fillStyle = '#639922'; cx.fillRect(0, RUN_GROUND - 26, W, 26);
    cx.fillStyle = '#8C877C'; cx.fillRect(0, RUN_GROUND, W, H - RUN_GROUND);
  }
  function drawStageBack(t) {
    var st = S.run.stage || 0;
    if (L.stage(S).geral) { if (!stageArt()) drawGeralBack(); return; }
    if (st === 1) bulbs(146, ['#E24B4A', '#97C459', '#FAC775', '#85B7EB'], t, 26);
    else if (st === 2) {
      cx.fillStyle = 'rgba(30,45,80,.45)'; cx.fillRect(0, 0, W, H);
      var po = scrollX % 260; cx.fillStyle = 'rgba(160,190,230,.55)';
      for (var px = -260; px < W + 260; px += 260) { cx.beginPath(); cx.ellipse(px - po + 90, RUN_GROUND + 18, 70, 9, 0, 0, Math.PI * 2); cx.fill(); }
    } else if (st === 12) { // hail: dark sky and ice pellets piling on the pavement
      cx.fillStyle = 'rgba(45,60,88,' + (stageArt() ? .12 : .4) + ')'; cx.fillRect(0, 0, W, H);
      var go = scrollX % 360; cx.fillStyle = 'rgba(235,245,255,.9)';
      for (var gp = 0; gp < 90; gp++) { var gx = ((gp * 73 - go) % (W + 40) + W + 40) % (W + 40) - 20, gy = RUN_GROUND + 6 + (gp * 29) % 34; cx.beginPath(); cx.arc(gx, gy, 2 + gp % 3, 0, Math.PI * 2); cx.fill(); }
    } else if (st === 3) {
      cx.fillStyle = 'rgba(12,14,48,.55)'; cx.fillRect(0, 0, W, H);
      bulbs(146, ['#FAC775', '#FFE7A8'], t, 18);
    } else if (st === 4) { // novela night: TV light flickering in the shopfronts
      var on4 = L.novelaOn(S);
      cx.fillStyle = on4 ? 'rgba(12,14,48,.6)' : 'rgba(12,14,48,.4)'; cx.fillRect(0, 0, W, H);
      var to = scrollX % 180;
      for (var tx = -180; tx < W + 180; tx += 180) {
        var fl = 0.6 + 0.35 * Math.abs(Math.sin(t / 130 + tx)), tvx = tx - to + 40; // a TV on every bar wall
        rect(tvx - 6, 252, 92, 64, '#2C2C2A', 6);
        cx.fillStyle = on4 ? 'rgba(150,210,255,' + fl + ')' : 'rgba(250,199,117,.8)'; cx.fillRect(tvx, 258, 80, 52);
        if (on4) { cx.fillStyle = 'rgba(255,255,255,.7)'; cx.font = 'bold 12px system-ui'; cx.textAlign = 'center'; cx.fillText('NOVELA', tvx + 40, 288); }
        else { cx.fillStyle = '#2C2C2A'; cx.font = 'bold 11px system-ui'; cx.textAlign = 'center'; cx.fillText('INTERVALO', tvx + 40, 288); }
        cx.fillStyle = on4 ? 'rgba(150,210,255,.18)' : 'rgba(0,0,0,0)'; cx.beginPath(); cx.moveTo(tvx, 310); cx.lineTo(tvx + 80, 310); cx.lineTo(tvx + 110, 420); cx.lineTo(tvx - 30, 420); cx.closePath(); cx.fill();
      }
    } else if (st === 7) { // Lapa: with its own background art only the stair stretch is marked; without it, night tint and bulbs
      if (!stageArt()) { cx.fillStyle = 'rgba(70,20,110,.42)'; cx.fillRect(0, 0, W, H); bulbs(146, ['#D4537E', '#FAC775', '#85B7EB', '#97C459'], t, 22); }
      var d7 = S.run.dist, sk7 = L.STAGES[7].stairs;
      if (d7 >= sk7.from - 40 && d7 < sk7.from + sk7.len) { // colored azulejo steps across the ground
        var cols = ['#E24B4A', '#FAC775', '#5AA9E6', '#97C459', '#D4537E', '#EF9F27'], so = (scrollX * 0.6) % 120;
        for (var k7 = -1; k7 < 9; k7++) { cx.fillStyle = cols[((k7 % 6) + 6) % 6]; cx.globalAlpha = 0.55; cx.fillRect(k7 * 120 - so, RUN_GROUND + 6, 110, 26); cx.globalAlpha = 1; cx.fillStyle = 'rgba(0,0,0,.25)'; cx.fillRect(k7 * 120 - so, RUN_GROUND + 30, 110, 4); }
      }
    } else if (st === 10) { // karaoke bar: stage lights sweeping (only without its own art)
      if (!stageArt()) { cx.fillStyle = 'rgba(40,0,60,.5)'; cx.fillRect(0, 0, W, H); bulbs(146, ['#D4537E', '#FAC775', '#85B7EB', '#97C459'], t, 24); }
      for (var l10 = 0; l10 < 3; l10++) { var lx10 = (l10 * 260 + 100 + Math.sin(t / 700 + l10 * 2) * 90); cx.fillStyle = ['rgba(212,83,126,.14)', 'rgba(250,199,117,.14)', 'rgba(133,183,235,.14)'][l10]; cx.beginPath(); cx.moveTo(lx10, 0); cx.lineTo(lx10 + 30, 0); cx.lineTo(lx10 + 110, 430); cx.lineTo(lx10 - 70, 430); cx.closePath(); cx.fill(); }
    } else if (st === 8) { // Central do Brasil: cold station light and a platform clock (only without its own art)
      if (stageArt()) return;
      cx.fillStyle = 'rgba(30,50,70,.4)'; cx.fillRect(0, 0, W, H);
      var co = scrollX % 300;
      for (var cx8 = -300; cx8 < W + 300; cx8 += 300) { rect(cx8 - co + 120, 222, 70, 70, '#F1EFE8', 35); cx.fillStyle = '#2C2C2A'; cx.font = 'bold 13px system-ui'; cx.textAlign = 'center'; cx.fillText('18:00', cx8 - co + 155, 262); }
    } else if (st === 9) { // studio: spotlights and the red ON AIR light (only without its own art)
      if (stageArt()) return;
      cx.fillStyle = 'rgba(10,0,20,.5)'; cx.fillRect(0, 0, W, H);
      for (var l9 = 0; l9 < 4; l9++) { var lx = (l9 * 220 + 80 + Math.sin(t / 900 + l9) * 70); cx.fillStyle = 'rgba(255,240,180,.16)'; cx.beginPath(); cx.moveTo(lx, 0); cx.lineTo(lx + 36, 0); cx.lineTo(lx + 120, 430); cx.lineTo(lx - 80, 430); cx.closePath(); cx.fill(); }
    } else if (st === 5) { // the bloco: streamers and confetti
      bulbs(146, ['#E24B4A', '#FAC775', '#97C459', '#85B7EB', '#D4537E'], t, 30);
    } else if (st === 6) { // the strike: bike-share stations along the street
      var bo = scrollX % 520;
      for (var bx2 = -520; bx2 < W + 520; bx2 += 520) drawBikeStation(bx2 - bo + 380, t);
    }
  }
  function drawBike(x, y, s, col) {
    cx.strokeStyle = '#2C2C2A'; cx.lineWidth = 4;
    cx.beginPath(); cx.arc(x - 18 * s, y, 13 * s, 0, Math.PI * 2); cx.moveTo(x + 18 * s + 13 * s, y); cx.arc(x + 18 * s, y, 13 * s, 0, Math.PI * 2); cx.stroke();
    cx.strokeStyle = col; cx.lineWidth = 6; cx.beginPath(); cx.moveTo(x - 18 * s, y); cx.lineTo(x - 2 * s, y - 20 * s); cx.lineTo(x + 18 * s, y); cx.moveTo(x - 2 * s, y - 20 * s); cx.lineTo(x + 14 * s, y - 22 * s); cx.stroke();
  }
  function drawBikeStation(x, t) {
    rect(x - 60, RUN_GROUND - 86, 120, 16, '#EF9F27', 4);
    cx.fillStyle = '#2C2C2A'; cx.font = 'bold 13px system-ui'; cx.textAlign = 'center'; cx.fillText('LARANJINHA', x, RUN_GROUND - 74);
    for (var i = 0; i < 3; i++) drawBike(x - 38 + i * 38, RUN_GROUND - 22, 0.7, '#EF9F27');
  }
  function badge(text, fill, y) {
    cx.font = 'bold 24px system-ui'; var w = Math.min(W - 16, cx.measureText(text).width + 28);
    rect(W / 2 - w / 2, y, w, 38, fill, 10);
    cx.fillStyle = '#2C2C2A'; cx.textAlign = 'center'; cx.fillText(text, W / 2, y + 27, w - 16);
  }
  function drawStageFront(t) {
    var sf = S.run.stage || 0;
    if (sf === 18) {
      var cp = L.STAGES[18].granizo, cc = (S.run.clock || 0) % cp.cycle, wet = cc < cp.hail;
      if (wet) { cx.strokeStyle = 'rgba(200,220,255,.7)'; cx.lineWidth = 2; cx.beginPath(); for (var d8 = 0; d8 < 60; d8++) { var dx = (d8 * 97 + t * 0.9) % (W + 60) - 30, dy = (d8 * 53 + t * 1.4) % (H + 40) - 40; cx.moveTo(dx, dy); cx.lineTo(dx - 8, dy + 22); } cx.stroke();
        for (var c8 = 0; c8 < 7; c8++) rect((c8 * 131 + t * 0.2) % (W + 40) - 20, 190 + (c8 * 83 + t * 0.35) % 220, 12, 16, '#F1EFE8', 3); }
      if (S.run.stun === 0) badge(wet ? '🌧️ CHUVA E COPO VOADOR! ' + (cp.hail - cc) + 's' : '☀️ 40 graus · próxima pancada em ' + (cp.cycle - cc) + 's', wet ? '#B5D4F4' : '#FAC775', 146);
      return;
    }
    if (sf === 19) { confetti(t, 70, 0.85); return; }
    if (sf === 4) {
      var nv = L.STAGES[4].novela, c4 = (S.run.clock || 0) % nv.cycle, on = c4 < nv.show;
      badge(on ? '📺 NOVELA NO AR · intervalo em ' + (nv.show - c4) + 's' : '🚻 INTERVALO! · a novela volta em ' + (nv.cycle - c4) + 's', on ? '#85B7EB' : '#F09595', 146);
    }
    if (sf === 5) {
      cx.lineWidth = 5; ['#E24B4A', '#FAC775', '#85B7EB'].forEach(function (c, k) { // serpentinas hanging over the street
        cx.strokeStyle = c; cx.beginPath();
        for (var x = 0; x <= W; x += 12) { var y = 205 + k * 14 + Math.sin((x + scrollX * 0.8 + k * 70) / 40) * 12; if (x === 0) cx.moveTo(x, y); else cx.lineTo(x, y); }
        cx.stroke();
      });
      confetti(t, 110, anim.confete > 0 ? 1 : 0.85);
      badge('🎉 BLOCO NA RUA · 3 lados na multidão', '#F4C0D1', 146);
    }
    if (sf === 7 && S.run.stun === 0 && S.run.phase === 'chase') { var sk = L.STAGES[7].stairs, dd = S.run.dist; badge(dd >= sk.from && dd < sk.from + sk.len ? '🪜 DEGRAUS! fôlego ' + Math.round(100 * L.stairsFactor(S, L.STAGES[7])) + '%' : '🎨 Lapa: a escadaria vem aí (' + Math.max(0, Math.round(sk.from - dd)) + ' m)', '#F4C0D1', 146); }
    if (sf === 8 && S.run.stun === 0 && S.run.phase === 'chase') { var lim = L.trainLimit(S), left8 = lim - S.run.t; badge(left8 >= 0 ? '🚆 Trem sai em ' + left8 + 's' : '🚆 Perdeu o trem: meio prêmio', left8 > 10 ? '#B5D4F4' : '#F09595', 146); }
    if (sf === 9) { var au = Math.round(S.run.aud); rect(W / 2 - 150, 140, 300, 30, 'rgba(0,0,0,.55)', 10); cx.fillStyle = au >= 80 ? '#97C459' : au >= 40 ? '#FAC775' : '#F09595'; cx.fillRect(W / 2 - 146, 144, 292 * au / 100, 22); cx.fillStyle = '#fff'; cx.font = 'bold 14px system-ui'; cx.textAlign = 'center'; cx.fillText('🔴 AO VIVO · AUDIÊNCIA ' + au + '%', W / 2, 161); }
    if (sf === 11) { var tr = S.run.tray || 0, bj = L.STAGES[11].bandeja; rect(W / 2 - 150, 140, 300, 30, 'rgba(0,0,0,.55)', 10); cx.fillStyle = tr >= bj.max ? '#FAC775' : tr > 2 ? '#97C459' : '#F09595'; cx.fillRect(W / 2 - 146, 144, 292 * tr / bj.max, 22); cx.fillStyle = '#fff'; cx.font = 'bold 14px system-ui'; cx.textAlign = 'center'; cx.fillText('🍺 BANDEJA ' + tr + '/' + bj.max + ' · conta paga ×' + (bj.min + (1 - bj.min) * tr / bj.max).toFixed(2), W / 2, 161); }
    if (sf === 10) { var md = Math.round(S.run.mood || 0); rect(W / 2 - 150, 140, 300, 30, 'rgba(0,0,0,.55)', 10); cx.fillStyle = md >= 70 ? '#97C459' : md > L.STAGES[10].karaoke.boo ? '#FAC775' : '#F09595'; cx.fillRect(W / 2 - 146, 144, 292 * md / 100, 22); cx.fillStyle = '#fff'; cx.font = 'bold 14px system-ui'; cx.textAlign = 'center'; cx.fillText('🎤 PLATEIA ' + md + '% · cachê ×' + (L.STAGES[10].karaoke.min + L.STAGES[10].karaoke.span * md / 100).toFixed(2), W / 2, 161); var lyr = ['♪ Eu vou pegar o que é meu... ♪', '♪ Lá lá lá, Lapa, lá lá lá ♪', '♪ Noite carioca, meu amor... ♪', '♪ Canta comigo, minha gente! ♪']; cx.font = 'italic bold 15px system-ui'; rect(W / 2 - 150, 176, 300, 24, 'rgba(0,0,0,.6)', 8); cx.fillStyle = '#FAC775'; cx.fillText(lyr[Math.floor(t / 2500) % lyr.length], W / 2, 193); }
    if (sf === 6 && S.run.stun === 0 && S.run.phase === 'chase') badge('🚲 Greve: sem ônibus, olho nas bikes!', '#FAC775', 146);
    if (sf === 21 && S.run.stun === 0 && S.run.phase === 'chase') { var op = L.STAGES[21].opera, oc = (S.run.clock || 0) % op.cycle, qt = oc >= op.loud; badge(qt ? '🤫 PAUSA! ' + (op.cycle - oc) + 's parada' : '🎻 orquestra forte: corre! ' + (op.loud - oc) + 's', qt ? '#AFA9EC' : '#FAC775', 146); }
    if (sf === 22 && S.run.stun === 0) { var bt = S.run.beat || 0, mx = L.STAGES[22].samba.combo; badge('🥁 no compasso ' + bt + '/' + mx + ' · bolsa ×' + (1 + L.STAGES[22].samba.pay * bt).toFixed(2).replace('.', ','), bt >= 7 ? '#97C459' : bt >= 3 ? '#FAC775' : '#F1EFE8', 146); }
    if (sf === 28 && S.run.stun === 0 && S.run.phase === 'chase') { var pm = L.STAGES[28].granizo, cm = (S.run.clock || 0) % pm.cycle; badge(cm < pm.hail ? '🛍️ PROMOÇÃO RELÂMPAGO! ' + (pm.hail - cm) + 's' : '🛍️ próxima promoção em ' + (pm.cycle - cm) + 's', cm < pm.hail ? '#F09595' : '#FAC775', 146); }
    if (sf === 29 && S.run.stun === 0 && S.run.phase === 'chase') { var sm = L.STAGES[29].ondas; badge('🚇 próximo trem em ' + (sm.cycle - (S.run.clock || 0) % sm.cycle) + 's', '#B5D4F4', 146); }
    if (sf === 30 && S.run.stun === 0) { var lb = S.run.beat || 0, lm = L.STAGES[30].samba.combo; badge('🏮 no ritmo ' + lb + '/' + lm + ' · bolsa ×' + (1 + L.STAGES[30].samba.pay * lb).toFixed(2).replace('.', ','), lb >= 7 ? '#97C459' : lb >= 3 ? '#FAC775' : '#F1EFE8', 146); }
    if (sf === 31) { var mt = S.run.tray || 0, mj = L.STAGES[31].bandeja, mm = L.fase(S, 'borda', mj.min); badge('🥪 ' + mt + '/' + mj.max + ' fatias · bolsa ×' + (mm + (1 - mm) * mt / mj.max).toFixed(2).replace('.', ','), mt >= mj.max ? '#FAC775' : mt > 2 ? '#97C459' : '#F09595', 146); }
    if (sf === 32 && S.run.stun === 0 && S.run.phase === 'chase') { var po = L.STAGES[32].opera, pc = (S.run.clock || 0) % po.cycle, pq = pc >= po.loud; badge(pq ? '🪙 ESTÁTUA! ' + (po.cycle - pc) + 's parada' : '🚶 rua aberta: corre! ' + (po.loud - pc) + 's', pq ? '#AFA9EC' : '#FAC775', 146); }
    if (sf === 33 && S.run.stun === 0 && S.run.phase === 'chase') { var ik = L.STAGES[33].stairs, id3 = S.run.dist; badge(id3 >= ik.from && id3 < ik.from + ik.len ? '⛰️ LADEIRA! fôlego ' + Math.round(100 * L.stairsFactor(S, L.STAGES[33])) + '%' : '🚲 olho nas bicicletas', '#B5D4F4', 146); }
    if (sf === 34 && S.run.stun === 0 && S.run.phase === 'chase') { var mg = L.STAGES[34].granizo, mc = (S.run.clock || 0) % mg.cycle; badge(mc < mg.hail ? '🏍️ CORREDOR DE MOTO! ' + (mg.hail - mc) + 's' : '🌧️ próximas motos em ' + (mg.cycle - mc) + 's', mc < mg.hail ? '#F09595' : '#B5D4F4', 146); }
    if (sf === 35) { var hy = Math.round(S.run.aud); rect(W / 2 - 150, 140, 300, 30, 'rgba(0,0,0,.55)', 10); cx.fillStyle = hy >= 80 ? '#97C459' : hy >= 40 ? '#FAC775' : '#F09595'; cx.fillRect(W / 2 - 146, 144, 292 * hy / 100, 22); cx.fillStyle = '#fff'; cx.font = 'bold 14px system-ui'; cx.textAlign = 'center'; cx.fillText('🔥 HYPE DA FILA ' + hy + '%', W / 2, 161); }
    if (sf === 24 && S.run.stun === 0 && S.run.phase === 'chase') { var gb = L.STAGES[24].granizo, cb = (S.run.clock || 0) % gb.cycle; badge(cb < gb.hail ? '📚 CHUVA DE LIVROS! ' + (gb.hail - cb) + 's' : '📚 próxima chuva de livros em ' + (gb.cycle - cb) + 's', cb < gb.hail ? '#F09595' : '#FAC775', 146); }
    if (sf === 25 && S.run.stun === 0 && S.run.phase === 'chase') { var vb = L.STAGES[25].ondas; badge('💨 próxima ventania em ' + (vb.cycle - (S.run.clock || 0) % vb.cycle) + 's', '#B5D4F4', 146); }
    if (sf === 26 && S.run.stun === 0) { var fb = S.run.beat || 0, fm = L.STAGES[26].samba.combo; badge('🪗 no forró ' + fb + '/' + fm + ' · bolsa ×' + (1 + L.STAGES[26].samba.pay * fb).toFixed(2).replace('.', ','), fb >= 7 ? '#97C459' : fb >= 3 ? '#FAC775' : '#F1EFE8', 146); }
    if (sf === 27 && S.run.stun === 0 && S.run.phase === 'chase') { var cop = L.STAGES[27].opera, coc = (S.run.clock || 0) % cop.cycle, cqt = coc >= cop.loud; badge(cqt ? '🌫️ NEBLINA! ' + (cop.cycle - coc) + 's parada' : '⛰️ céu limpo: corre! ' + (cop.loud - coc) + 's', cqt ? '#AFA9EC' : '#FAC775', 146); }
    if (sf === 23 && S.run.stun === 0 && S.run.phase === 'chase') { var on = L.STAGES[23].ondas; badge('🌊 próxima onda em ' + (on.cycle - (S.run.clock || 0) % on.cycle) + 's', '#B5D4F4', 146); }
    if (sf === 12) {
      var hz = L.STAGES[12].granizo, hc = (S.run.clock || 0) % hz.cycle, storm = hc < hz.hail;
      cx.fillStyle = '#F4FAFF'; cx.strokeStyle = 'rgba(70,100,140,.85)'; cx.lineWidth = 1.5;
      for (var h = 0, hn = storm ? 90 : 16; h < hn; h++) { var hx = (h * 97 + t * 0.25) % (W + 60) - 30, hy = 142 + (h * 61 + t * (0.55 + (h % 4) * 0.08)) % (RUN_GROUND - 100); cx.beginPath(); cx.arc(hx, hy, storm ? 4 + h % 3 : 3, 0, Math.PI * 2); cx.fill(); cx.stroke(); }
      if (S.run.stun === 0) badge(storm ? '🧊 GRANIZO FORTE! ' + (hz.hail - hc) + 's' : '☁️ próxima pancada em ' + (hz.cycle - hc) + 's', storm ? '#B5D4F4' : '#F1EFE8', 146);
    }
    if (sf !== 2) return;
    cx.strokeStyle = 'rgba(200,220,255,.55)'; cx.lineWidth = 2; cx.beginPath();
    for (var i = 0; i < 70; i++) { var x = (i * 97 + t * 0.9) % (W + 60) - 30, y = (i * 53 + t * 1.4) % (H + 40) - 40; cx.moveTo(x, y); cx.lineTo(x - 8, y + 22); }
    cx.stroke();
  }

  function confetti(t, n, alpha) {
    var cols = ['#E24B4A', '#FAC775', '#97C459', '#85B7EB', '#D4537E', '#fff'];
    cx.globalAlpha = alpha;
    for (var i = 0; i < n; i++) {
      var x = (i * 131 + t * 0.05 * (1 + i % 3)) % W, y = (i * 71 + t * (0.08 + (i % 5) * 0.02)) % H;
      cx.save(); cx.translate(x, y); cx.rotate(t / 300 + i); cx.fillStyle = cols[i % cols.length]; cx.fillRect(-8, -5, 16, 10); cx.strokeStyle = 'rgba(44,44,42,.5)'; cx.lineWidth = 1; cx.strokeRect(-8, -5, 16, 10); cx.restore();
    }
    if (anim.confete > 0) { cx.globalAlpha = 0.7 * anim.confete; cx.fillStyle = '#FFF4D6'; cx.beginPath(); cx.ellipse(520, 400, 230, 130, 0, 0, Math.PI * 2); cx.fill(); confettiBurst(t); }
    cx.globalAlpha = 1;
  }
  function confettiBurst(t) {
    var cols = ['#E24B4A', '#FAC775', '#97C459', '#85B7EB', '#D4537E'];
    for (var i = 0; i < 80; i++) { cx.fillStyle = cols[i % 5]; cx.fillRect(520 + Math.cos(i * 2.4) * (i * 2.6) - 4, 400 + Math.sin(i * 2.4) * (i * 1.5) - 3, 8, 6); }
  }
  // Copacabana phases 9, 11 and 13: scoreboard, fireworks and flashes drawn over the beach (no new art needed).
  function reveillonArt() { return S.area === 0 && L.DIFFS[S.diff].fogos ? IMG['fundo-reveillon'] || null : null; }
  function drawCopaBack(t) {
    var d = L.DIFFS[S.diff];
    if (d.fogos && reveillonArt()) { // the night is in the picture: only the stars twinkle and the show goes off
      cx.fillStyle = '#fff'; for (var j = 0; j < 24; j++) { cx.globalAlpha = Math.max(0, Math.sin(t / 420 + j * 1.7)); cx.fillRect((j * 131) % W, (j * 47) % 170, 3, 3); }
      cx.globalAlpha = 1;
      if (L.copaShow(S).fogos) fireworks(t);
    } else if (d.fogos) {
      cx.fillStyle = 'rgba(10,12,48,.66)'; cx.fillRect(0, 0, W, 372);
      cx.fillStyle = 'rgba(10,12,48,.25)'; cx.fillRect(0, 372, W, H - 372);
      if (S.enemy && S.enemy.id !== 'sol-de-rachar') { blob(676, 86, 34, '#F1EFE8'); cx.fillStyle = 'rgba(10,12,48,.9)'; cx.beginPath(); cx.arc(692, 78, 30, 0, Math.PI * 2); cx.fill(); } // a moon over the sun
      cx.fillStyle = '#fff'; for (var i = 0; i < 40; i++) { var sx = (i * 97) % W, sy = (i * 53) % 280; cx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t / 500 + i)); cx.fillRect(sx, sy, 2, 2); }
      cx.globalAlpha = 1;
      if (L.copaShow(S).fogos) fireworks(t);
    }
    if (S.diff === 6) { // flashes going off in the crowd
      for (var k = 0; k < 4; k++) { var ph = (t / 700 + k * 0.37) % 1; if (ph < 0.12) star(80 + ((k * 211 + Math.floor(t / 700) * 97) % 560), 330 + (k * 37) % 40, 16 * (1 - ph / 0.12)); }
    }
  }
  function star(x, y, r) {
    cx.fillStyle = 'rgba(255,255,255,.95)'; cx.beginPath();
    for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4, rr = i % 2 ? r * 0.35 : r; cx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    cx.closePath(); cx.fill();
  }
  function fireworks(t) {
    var cols = ['#FAC775', '#E24B4A', '#97C459', '#85B7EB', '#D4537E', '#fff'];
    for (var k = 0; k < 5; k++) {
      var cyc = 1400 + k * 230, ph = (t % cyc) / cyc, n = Math.floor(t / cyc);
      var x = 90 + ((k * 151 + n * 263) % 540), y = 50 + ((k * 67 + n * 41) % 170), r = 24 + ph * 95;
      cx.globalAlpha = 1 - ph; cx.fillStyle = cols[(k + n) % cols.length];
      for (var i = 0; i < 16; i++) { var a = i * Math.PI * 2 / 16; cx.beginPath(); cx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 7, 0, Math.PI * 2); cx.fill(); cx.beginPath(); cx.arc(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, 4, 0, Math.PI * 2); cx.fill(); }
    }
    cx.globalAlpha = 1;
  }
  function drawCopaFront(t) {
    var d = L.DIFFS[S.diff], sh = L.copaShow(S);
    if (d.telao) { // the big screen on the sand
      rect(14, 14, 250, 86, '#2C2C2A', 12);
      cx.fillStyle = '#97C459'; cx.font = 'bold 14px system-ui'; cx.textAlign = 'center'; cx.fillText('TELÃO DA COPA · AO VIVO', 139, 36);
      cx.fillStyle = '#FAC775'; cx.font = '900 28px system-ui'; cx.fillText('BRA ' + (sh.honra || (sh.t % L.TELAO.cycle) >= L.TELAO.max * L.TELAO.goalEvery + L.TELAO.honra ? 1 : 0) + ' x ' + sh.gols + ' GER', 139, 68);
      cx.fillStyle = '#fff'; cx.font = 'bold 14px system-ui';
      cx.fillText(sh.honra ? 'GOL DE HONRA! grana ×2 · ' + sh.honraLeft + 's' : sh.nextGol ? 'próximo gol em ' + sh.nextGol + 's · inimigos +' + Math.round(100 * L.TELAO.step * sh.gols) + '%' : 'fim de jogo! novo jogo já já', 139, 90);
    } else if (d.fogos) {
      rect(14, 14, 250, 50, sh.fogos ? '#FAC775' : 'rgba(255,255,255,.9)', 12);
      cx.fillStyle = '#2C2C2A'; cx.font = 'bold 16px system-ui'; cx.textAlign = 'center';
      cx.fillText(sh.fogos ? '🎆 FOGOS! grana ×2 · ' + sh.fogosLeft + 's' : '🎆 Próxima queima de fogos: ' + sh.fogosIn + 's', 139, 45);
    } else if (S.diff === 6) {
      rect(14, 14, 250, 50, 'rgba(255,255,255,.9)', 12);
      cx.fillStyle = '#2C2C2A'; cx.font = 'bold 15px system-ui'; cx.textAlign = 'center';
      cx.fillText('📸 Óculos bloqueiam ' + (S.oculos >= 3 ? 'todo flash' : S.oculos + '/3 dos flashes'), 139, 45);
    }
    if (anim.flash > 0) { cx.fillStyle = 'rgba(255,255,255,' + (0.85 * anim.flash) + ')'; cx.fillRect(0, 0, W, H); }
  }

  function drawBackground(t) {
    if (S.area === 1) { drawOuvidor(t); return; }
    var night = reveillonArt(); if (night) { cx.drawImage(night, 0, 0, W, H); return; }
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

  // The altinha player drawn already wearing the bought sunglasses (owner, 2 Dec: "crie as figuras dos personagens usando os itens").
  // With an abadá (owner, 5 Dec: "gere tb os personagens usando os items") he is drawn in it and the glasses go on as the icon.
  function heroSprite() { var a = S.abada > 0 && IMG['altinha-abada-' + S.abada]; if (a) return a; var g = L.lookOf(S, 'oculos'); return (g && IMG['altinha-oculos-' + g]) || IMG.altinha; }
  function heroGlassesDrawn(img) { return !!img && img !== IMG.altinha && !/altinha-abada-/.test(img.src || ''); }
  function drawHero(t) {
    var x = 190, bob = Math.sin(t / 180) * 6, kick = anim.kick, ko = S.faintLeft > 0;
    var heroImg = heroSprite() || IMG.capoeirista;
    if (heroImg) {
      var tw = IMG[icToalha(S.toalha)]; // knocked out he lies on the towel he bought
      if (ko && tw) { cx.save(); cx.translate(x - 110, GROUND - 8); cx.scale(1, 0.32); cx.drawImage(tw, -150, -tw.height * 150 / tw.width, 300, tw.height * 300 / tw.width); cx.restore(); }
      cx.save(); if (ko) { cx.translate(x, GROUND); cx.rotate(-Math.PI / 2); cx.translate(-x, -GROUND); }
      var ih = 230, iw = ih * heroImg.width / heroImg.height, hx = x - iw / 2 + kick * 12, hy = GROUND - ih + bob;
      cx.drawImage(heroImg, hx, hy, iw, ih);
      var glasses = L.lookOf(S, 'oculos'); // fallback if that model's sprite did not load: the icon goes on the face
      if (glasses && !heroGlassesDrawn(heroImg)) wearOn('item-oculos-' + glasses, WEAR.altinha.oculos, hx, hy, iw, ih);
      cx.restore();
      // ball split out of the sprite by tools/split_ball.py: centre (0.878, 0.100) of the sprite, 0.157 of its height
      ballRest = ko ? { x: x + 70, y: GROUND - 18, r: 18, ko: true } : { x: x + ih * (296 / 460) * 0.378 + kick * 12, y: hy + ih * 0.1, r: ih * 0.157 / 2 }; // 296x460 is the first sprite; the versions with glasses are narrower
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
    'chefe-arrastao': { body: '#D4537E', head: '#D85A30', size: 1.45 },
    'paparazzo': { body: '#444441', head: '#BA7517', size: 1, person: true },
    'rojao': { body: '#E24B4A', head: '#FAC775', size: 0.95, fly: true },
    'cercadinho': { body: '#F1EFE8', head: '#BA7517', size: 0.95, person: true },
    'espumante': { body: '#F1EFE8', head: '#BA7517', size: 0.95, person: true },
    'tio-selfie': { body: '#F1EFE8', head: '#F0997B', size: 0.95, person: true },
    'sete-ondas': { body: '#F1EFE8', head: '#BA7517', size: 0.95, person: true }
  };

  function boomFx(x, y, t) { // sparks from the fuse, and a burst when it goes off
    var cols = ['#FAC775', '#E24B4A', '#fff', '#D4537E'], since = anim.estouroAt ? performance.now() - anim.estouroAt : 1e9;
    for (var i = 0; i < 10; i++) { var u = (t / 420 + i / 10) % 1; cx.globalAlpha = 1 - u; cx.fillStyle = cols[i % 3]; cx.fillRect(x + 40 + u * 50 * Math.cos(i), y + 40 + u * 55 * Math.sin(i * 1.7), 5, 5); }
    if (since < 600) { var k = since / 600; cx.globalAlpha = 1 - k; for (var j = 0; j < 18; j++) { var a = j * Math.PI / 9; cx.fillStyle = cols[j % 4]; cx.beginPath(); cx.arc(x + Math.cos(a) * (30 + k * 130), y + Math.sin(a) * (30 + k * 130), 9 * (1 - k) + 2, 0, 6.3); cx.fill(); } }
    cx.globalAlpha = 1;
  }
  function nightFx(id, x, y, w, h, t) { // what each Réveillon villain throws around
    var since = function (at) { return at ? performance.now() - at : 1e9; }, i, u;
    cx.save();
    if (id === 'espumante') {
      for (i = 0; i < 12; i++) { u = (t / 600 + i / 12) % 1; cx.globalAlpha = 1 - u; cx.fillStyle = '#FFF8E1'; cx.beginPath(); cx.arc(x - w * 0.4 - u * 120, y - h * 0.62 - Math.sin(u * 3.1) * 60 + (i % 3) * 9, 3 + (i % 4), 0, 6.3); cx.fill(); }
      var c = since(anim.estouroAt); if (c < 500) { cx.globalAlpha = 1; cx.translate(x - w * 0.4 - c * 0.5, y - h * 0.65 - Math.sin(c / 500 * 3.1) * 90); cx.rotate(c / 40); cx.fillStyle = '#B5793A'; cx.strokeStyle = '#2C2C2A'; cx.lineWidth = 3; cx.fillRect(-11, -8, 22, 16); cx.strokeRect(-11, -8, 22, 16); }
      var sl = since(anim.espumaAt); if (sl < 700) { cx.globalAlpha = 1 - sl / 700; cx.fillStyle = '#fff'; for (i = 0; i < 8; i++) { cx.beginPath(); cx.arc(150 + i * 24, y - 6 - (i % 3) * 7, 10 + (i % 3) * 3, 0, 6.3); cx.fill(); } }
    } else if (id === 'tio-selfie') {
      u = (t % 1700) / 1700; if (u < 0.14) { cx.globalAlpha = 1 - u / 0.14; star(x - w * 0.45, y - h * 0.9, 46); }
    } else if (id === 'sete-ondas') {
      for (i = 0; i < 14; i++) { u = (t / 520 + i / 14) % 1; cx.globalAlpha = 1 - u; cx.fillStyle = '#BFE6FF'; cx.beginPath(); cx.arc(x - w / 2 + (i * w) / 13, GROUND - 4 - Math.sin(u * 3.1) * (24 + (i % 4) * 12), 3 + (i % 3), 0, 6.3); cx.fill(); }
    }
    cx.restore();
  }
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
      if (e.id === 'rojao') { x += Math.sin(t / 70) * 5; y += Math.sin(t / 45) * 4; } // it can't keep still
      if (e.id === 'sete-ondas') y -= Math.abs(Math.sin(t / 260)) * 34; // jumping the waves
      cx.drawImage(IMG[e.id], x - w / 2, y - h, w, h); cx.restore(); top = y - h;
      if (e.id === 'rojao') boomFx(x, y - h / 2, t);
      else nightFx(e.id, x, y, w, h, t);
    } else if (e.id === 'assaltante' || e.id === 'chefe-arrastao' || e.id === 'paparazzo') {
      outline(9 * s); cx.beginPath(); cx.moveTo(x - 10 * s, y - 70 * s); cx.lineTo(x - 18 * s, y); cx.moveTo(x + 10 * s, y - 70 * s); cx.lineTo(x + 18 * s, y); cx.stroke();
      rect(x - 26 * s, y - 100 * s, 52 * s, 34 * s, e.id === 'chefe-arrastao' ? '#FAC775' : '#378ADD', 8);
      rect(x - 24 * s, y - 155 * s, 48 * s, 58 * s, e.viral ? '#FAC775' : look.body, 10);
      if (e.id === 'chefe-arrastao') { cx.strokeStyle = '#EF9F27'; cx.lineWidth = 5; cx.beginPath(); cx.arc(x, y - 150 * s, 16 * s, 0.2, Math.PI - 0.2); cx.stroke(); }
      blob(x, y - 180 * s, 24 * s, look.head);
      rect(x - 22 * s, y - 202 * s, 44 * s, 10 * s, '#2C2C2A', 3);
      if (e.id === 'chefe-arrastao') rect(x - 18 * s, y - 186 * s, 36 * s, 9 * s, '#2C2C2A', 4);
      if (e.id === 'paparazzo') { rect(x - 50 * s, y - 196 * s, 40 * s, 28 * s, '#2C2C2A', 5); blob(x - 52 * s, y - 182 * s, 9 * s, '#85B7EB'); rect(x - 38 * s, y - 204 * s, 14 * s, 8 * s, '#FAC775', 2); }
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
    cx.font = 'bold 20px system-ui'; cx.textAlign = 'center'; cx.lineWidth = 5; cx.strokeStyle = 'rgba(255,255,255,.85)';
    cx.strokeText((e.viral ? 'VIRAL · ' : '') + L.ENEMIES[e.id].name, 520, by - 8);
    cx.fillStyle = '#2C2C2A'; cx.fillText((e.viral ? 'VIRAL · ' : '') + L.ENEMIES[e.id].name, 520, by - 8);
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
  /* Bought gear shown on the heroes (owner, 2 Dec: "colocar os itens comprados nas imagens, tipo os tênis e os óculos").
     Each entry: icon id, centre as a share of the sprite (fx, fy), width as a share of the sprite's width, rotation,
     and an optional sideways squash (the heads are in three-quarter view, the icons are drawn from the front). */
  // Gym gear on her while she runs between machines (owner, 5 Dec): [gear id, icon, fx, fy, width, rotation, squash, crop x0, crop x1].
  var GYM_WEAR = [
    ['cintao', 'item-cintao', 0.48, 0.555, 0.4, 0.14, 1],
    ['cronometro', 'item-cronometro', 0.78, 0.4, 0.07, -0.9, 1],
    ['luvas', 'item-luvas', 0.865, 0.3, 0.13, -0.35, 1, 0, 0.5],
    ['luvas', 'item-luvas', 0.12, 0.445, 0.12, 0.35, 1, 0.5, 1],
    ['toalhinha', 'item-toalhinha', 0.36, 0.3, 0.2, -0.5, 1]
  ];
  function gymWear(left, top, w, h) {
    GYM_WEAR.forEach(function (g) {
      var im = IMG[g[1]]; if (!im || !L.has(S, g[0])) return;
      var sx = (g[7] || 0) * im.width, sw = ((g[8] == null ? 1 : g[8]) - (g[7] || 0)) * im.width, iw = w * g[4], ih = iw * im.height / sw;
      cx.save(); cx.translate(left + w * g[2], top + h * g[3]); cx.rotate(g[5]); cx.scale(g[6] || 1, 1); cx.drawImage(im, sx, 0, sw, im.height, -iw / 2, -ih / 2, iw, ih); cx.restore();
    });
  }
  function gymProp(x) { var im = IMG['item-galao']; if (im && L.has(S, 'galao')) cx.drawImage(im, x, GYM_CHAO - 62, 34, 62); }
  var WEAR = {
    altinha: { oculos: [0.432, 0.094, 0.19, 0.08, 0.8] },
    bancaria: { oculos: [0.74, 0.195, 0.28, 0.1, 0.95], shoeFront: [0.9, 0.915, 0.44, 0.3], shoeBack: [0.075, 0.815, 0.36, 2.15] },
    'bancaria-sem-bolsa': { oculos: [0.722, 0.213, 0.235, 0.12, 0.9], fone: [0.55, 0.19, 0.13, 0], shoeFront: [0.9, 0.915, 0.44, 0.3], shoeBack: [0.075, 0.815, 0.36, 2.15] },
    // drawn already wearing the bought shoes (ElevenLabs sheets, tools/split_people.py): only the glasses go on top
    'bancaria-tenis': { oculos: [0.732, 0.192, 0.29, 0.05, 0.95] },
    'bancaria-sem-bolsa-tenis': { oculos: [0.732, 0.218, 0.245, 0.12, 0.9], fone: [0.55, 0.19, 0.13, 0] },
    // gym outfits running (tools/split_correndo.py), all in the same pose
    'bancaria-fit': { oculos: [0.665, 0.2, 0.25, 0.08, 0.9], fone: [0.5, 0.17, 0.13, 0], gym: GYM_WEAR } // bought shoes are a drawn layer (tools/tenis_academia.py), not an icon
  };
  // Rosângela's sprite for the shoes she owns: { img, wear } (owner, 2 Dec: "so os calcados" drawn, glasses on top).
  function runHero(base) {
    var drawn = IMG[base + '-tenis-' + L.lookOf(S, 'tenis')];
    if (drawn) return { img: drawn, wear: WEAR[base + '-tenis'] };
    var im = IMG[base] || IMG.bancaria; return { img: im, wear: WEAR[IMG[base] ? base : 'bancaria'] };
  }
  function wearOn(icon, spec, left, top, w, h) {
    var im = IMG[icon]; if (!im || !spec) return;
    var iw = w * spec[2], ih = iw * im.height / im.width;
    cx.save(); cx.translate(left + w * spec[0], top + h * spec[1]); cx.rotate(spec[3]); cx.scale(spec[4] || 1, 1); cx.drawImage(im, -iw / 2, -ih / 2, iw, ih); cx.restore();
  }
  function drawPerson(img, x, h, fill, t, flip, hero) {
    var GROUND = RUN_GROUND, bob = Math.abs(Math.sin(t / 90)) * -10;
    if (img) {
      var w = h * img.width / img.height;
      cx.save(); cx.translate(x, 0); if (flip) cx.scale(-1, 1);
      cx.drawImage(img, -w / 2, GROUND - h + bob, w, h);
      if (hero && hero.feet) { var k = h / img.height; cx.drawImage(hero.feet, -w / 2 - 80 * k, GROUND - h + bob - 80 * k, (img.width + 160) * k, (img.height + 160) * k); } // 80 = margin of that layer
      if (hero) { // hero = the WEAR entry of this sprite
        var shoe = L.lookOf(S, 'tenis'), glass = L.lookOf(S, 'oculos'), top = GROUND - h + bob;
        if (shoe !== 'scarpin' && hero.shoeBack) { wearOn('item-tenis-' + shoe, hero.shoeBack, -w / 2, top, w, h); wearOn('item-tenis-' + shoe, hero.shoeFront, -w / 2, top, w, h); }
        if (glass) wearOn('item-oculos-' + glass, hero.oculos, -w / 2, top, w, h);
        if (hero.fone && isGym() && temFone()) wearOn('fone-lado', hero.fone, -w / 2, top, w, h);
        if (hero.gym && isGym()) gymWear(-w / 2, top, w, h);
      }
      cx.restore(); return GROUND - h;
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
  // Karaoke night: Rosângela on the stage, the crowd's mood and the song's progress on top (no thief, no running).
  function drawKaraoke(t) {
    var r = S.run, k = L.stage(S).karaoke, rh = IMG['bancaria-cantando'] ? { img: IMG['bancaria-cantando'], wear: null } : runHero('bancaria-sem-bolsa');
    drawPerson(rh.img, 360, 235, '#378ADD', r.stun > 0 ? 0 : t / 2.5, false, rh.wear);
    var bw = 660, bx = (W - bw) / 2, by = 24;
    rect(bx - 14, by - 12, bw + 28, 124, 'rgba(255,255,255,.93)', 14);
    rect(bx, by, bw, 18, '#F1EFE8', 8);
    cx.fillStyle = '#D4537E'; cx.fillRect(bx + 3, by + 3, Math.max(0, (bw - 6) * Math.min(1, r.t / k.song)), 12);
    cx.fillStyle = '#2C2C2A'; cx.font = 'bold 27px system-ui'; cx.textAlign = 'left'; cx.fillText('Música', bx, by + 52);
    cx.textAlign = 'right'; cx.fillText(r.phase === 'return' ? '👏 aplausos!' : 'faltam ' + Math.max(0, k.song - r.t) + ' s', bx + bw, by + 52);
    cx.textAlign = 'center'; cx.font = 'bold 30px system-ui';
    cx.fillText(r.stun > 0 ? 'Vaiada! Nova música em ' + r.stun + 's' : r.phase === 'return' ? 'Música cantada! O cachê está a caminho' : 'Plateia a ' + Math.round(r.mood) + '% · combo ' + (r.combo || 0), W / 2, by + 92, bw);
  }
  // Central do Brasil: the packed train (drawn here until there is art). Adults only, as silhouettes.
  var APERTO_CORES = ['#7F77DD', '#1D9E75', '#D85A30', '#378ADD', '#BA7517', '#D4537E', '#5F5E5A'];
  function passageiro(x, y, i) {
    rect(x - 17, y, 34, 66, APERTO_CORES[i % APERTO_CORES.length], 12);
    blob(x, y - 12, 15, ['#BA7517', '#8D5A2B', '#F1C9A0', '#6B4423'][i % 4]);
  }
  function drawTrem(x, t, open) { // one car; x = left edge of its door
    var art = IMG[open ? 'trem-aberto' : 'trem-fechado'];
    if (art) { // the door sits at 48% of the picture's width; the drawing below stays as the fallback
      var aw = 640, ah = aw * art.height / art.width;
      cx.drawImage(art, x + 59 - aw * 0.48, RUN_GROUND - ah + (open ? Math.round(Math.sin(t / 160) * 2) : 0), aw, ah);
      return;
    }
    var top = RUN_GROUND - 285, w = 560, left = x - 170, j = Math.sin(t / 160) * 2;
    outline(6); rect(left, top, w, 262, '#D3D1C7', 28); outline(6); cx.strokeRect(left + 3, top + 3, w - 6, 256);
    cx.fillStyle = '#EF9F27'; cx.fillRect(left + 4, top + 188, w - 8, 34);
    cx.fillStyle = '#2C2C2A'; cx.font = 'bold 22px system-ui'; cx.textAlign = 'left'; cx.fillText('LOTAÇÃO 250%', x + 128, top + 213);
    [-150, 150, 270].forEach(function (dx, n) {
      rect(x + dx, top + 34, 96, 108, '#85B7EB', 14);
      passageiro(x + dx + 28, top + 84 + j, n); passageiro(x + dx + 68, top + 90 - j, n + 3);
    });
    rect(x, top + 22, 118, 232, open ? '#444441' : '#B4B2A9', 10);
    if (open) { [30, 88].forEach(function (dx, n) { passageiro(x + dx, top + 78 + (n ? j : -j), n + 5); }); passageiro(x + 60, top + 128 - j, 1); }
    else { cx.fillStyle = '#2C2C2A'; cx.fillRect(x + 57, top + 24, 4, 228); rect(x + 16, top + 50, 30, 70, '#85B7EB', 8); rect(x + 72, top + 50, 30, 70, '#85B7EB', 8); }
    [left + 60, left + w - 110].forEach(function (rx) { blob(rx, top + 266, 20, '#5F5E5A'); blob(rx + 52, top + 266, 20, '#5F5E5A'); });
  }
  function drawCorreTrem(t) {
    var r = S.run, tr = L.stage(S).train, c = L.CHASERS[r.chaser], lim = L.trainLimit(S), late = r.t > lim, heroX = 150;
    var left = Math.max(0, tr.run - r.dist), inside = r.phase === 'return';
    var doorX = inside ? 290 - (tr.ret - r.ret + 1) * 70 : r.door ? 290 : 290 + Math.min(1, left / tr.run) * 380;
    drawTrem(doorX, t, !inside);
    var rh = runHero('bancaria-sem-bolsa');
    if (!inside) drawPerson(rh.img, r.door ? heroX + 130 + Math.sin(t / 70) * 14 : heroX, 225, '#378ADD', r.stun > 0 ? 0 : t, false, rh.wear);
    var bw = 660, bx = (W - bw) / 2, by = 24;
    rect(bx - 14, by - 12, bw + 28, 124, 'rgba(255,255,255,.93)', 14);
    rect(bx, by, bw, 18, '#F1EFE8', 8);
    cx.fillStyle = r.door ? '#EF9F27' : '#1D9E75'; cx.fillRect(bx + 3, by + 3, Math.max(0, (bw - 6) * (inside || r.door ? 1 : Math.min(1, r.dist / tr.run))), 12);
    cx.fillStyle = '#2C2C2A'; cx.font = 'bold 27px system-ui'; cx.textAlign = 'left'; cx.fillText('Plataforma', bx, by + 52);
    cx.textAlign = 'right'; cx.fillText(inside ? '🚪 portas fechadas' : r.door ? 'na porta do vagão' : 'porta a ' + Math.round(left) + ' m', bx + bw, by + 52);
    cx.textAlign = 'center'; cx.font = 'bold 30px system-ui';
    cx.fillText(inside ? 'ENTROU! Partiu pra casa' : (c.boss ? 'CHEFE · ' + c.name + ' segura o trem · ' : late ? 'Próximo trem: ' : '') + (r.door ? 'se espremendo pra caber!' : 'correndo atrás do trem!'), W / 2, by + 92, bw);
  }
  function drawPecas(found) { // the hunt: the five pieces of the set, lit up as she finds them
    for (var i = 0; i < 5; i++) {
      var x = W / 2 - 220 + i * 110, y = 192, im = IMG['peca-' + (i + 1)], got = i < found;
      rect(x - 44, y - 40, 88, 80, got ? '#FBEAF0' : 'rgba(255,255,255,.85)', 12);
      if (im) {
        var s = Math.min(68 / im.width, 66 / im.height);
        cx.save(); if (!got) { cx.globalAlpha = 0.35; if ('filter' in cx) cx.filter = 'brightness(0)'; }
        cx.drawImage(im, x - im.width * s / 2, y - im.height * s / 2, im.width * s, im.height * s); cx.restore();
      } else { cx.fillStyle = '#2C2C2A'; cx.font = 'bold 30px system-ui'; cx.textAlign = 'center'; cx.fillText(got ? '✅' : '?', x, y + 10); }
    }
  }
  // An empty machine, lined up with the picture of her using it (same scale; benches and the rower hang from the right edge).
  var GYM_CHAO = 494; // the machines' feet stay above the headline strip on a phone
  function aparelhoLado(i, x, ref) { var im = IMG['aparelho-' + i]; if (!im) return null; var w = im.width * 0.86, right = i >= 2 && i <= 4; return { img: im, x: right && ref ? x + 95 + ref.width * 0.43 - w : x + 95 - w / 2, w: w, h: im.height * 0.86 }; }
  function drawAparelho(i, x, roupa) {
    var a = aparelhoLado(i, x, IMG['ex-' + (roupa || 'banco') + '-' + i + '-0']);
    if (a) cx.drawImage(a.img, a.x, GYM_CHAO - a.h, a.w, a.h);
  }
  function placaAparelho(i, x) {
    rect(x + 3, 146, 184, 32, 'rgba(255,255,255,.93)', 8);
    cx.fillStyle = '#2C2C2A'; cx.font = 'bold 17px system-ui'; cx.textAlign = 'center'; cx.fillText(L.STAGES[S.run.stage].shop.items[i], x + 95, 168, 172);
  }
  // The big headphones, once bought. Anchored on her earring in each exercise picture: [picture width, height, earring x, y, head turn].
  var FONE_EX = { '0-0': [242, 358, 117, 150, 0], '0-1': [242, 358, 109, 60, 0], '1-0': [254, 331, 133, 61, 0], '1-1': [254, 331, 147, 106, 0.15], '2-0': [279, 278, 69, 126, -0.55], '2-1': [279, 278, 118, 68, 0], '3-0': [293, 246, 69, 143, -1.5], '3-1': [293, 246, 76, 141, -1.4], '4-0': [371, 286, 74, 77, 0], '4-1': [371, 286, 66, 78, 0], '5-0': [305, 331, 151, 85, 0], '5-1': [305, 331, 156, 158, 0.1] };
  function temFone() { return L.has(S, 'fonao') && IMG['fone-lado']; }
  function foneEx(chave, left, top, w, h) { // the cup sits just above the earring, the band goes over the head
    var p = FONE_EX[chave]; if (p && temFone()) wearOn('fone-lado', [(p[2] + 18 * Math.sin(p[4])) / p[0], (p[3] - 18 * Math.cos(p[4])) / p[1], 24 / p[0], p[4]], left, top, w, h);
  }
  // Exercise animation (docs/SPEC.md "Fase Maromba"): two poses per apparatus, each picture has the woman and the equipment.
  function exFrame(roupa, ap, t) { var a = IMG['ex-' + roupa + '-' + ap + '-0'], b = IMG['ex-' + roupa + '-' + ap + '-1']; return a && b ? (Math.floor(t / 450) % 2 ? b : a) : null; }
  function drawMaromba(t) { // the beach gym circuit: apparatus along the sand, Rosângela does a set at each one
    var r = S.run, sh = L.stage(S).shop, n = sh.items.length, lim = L.shopLimit(S), late = r.t > lim, heroX = 200, home = r.phase === 'return';
    var atDoor = !home && r.dist >= L.shopDoor(S), roupa = L.roupaDe(S);
    var ex = atDoor && r.stun <= 0 ? exFrame(roupa || 'banco', Math.min(r.door, n - 1), S.hunting ? t : 0) : null; // her bank clothes only until she buys gym ones
    sh.items.forEach(function (item, i) {
      var x = heroX + 70 + (sh.run * (i + 1) / n - r.dist) * (330 * n / sh.run) + (home ? (sh.ret - r.ret + 1) * 200 : 0); // 330 px between machines
      if (x < -270 || x > W + 80) return;
      if (ex && i === r.door) {
        var ew = ex.width * 0.86, eh = ex.height * 0.86, el = x + 95 - ew / 2, et = GYM_CHAO - eh;
        cx.drawImage(ex, el, et, ew, eh);
        foneEx(i + '-' + (S.hunting ? Math.floor(t / 450) % 2 : 0), el, et, ew, eh);
        gymProp(el - 30);
      } else drawAparelho(i, x, roupa);
      placaAparelho(i, x);
      if (i < r.door) { cx.font = '34px system-ui'; cx.textAlign = 'center'; cx.fillText('✅', x + 95, 205); }
    });
    var art = roupa && IMG['bancaria-fit-' + roupa], rh = art ? { img: art, wear: WEAR['bancaria-fit'] } : runHero('bancaria-sem-bolsa');
    var feet = art && IMG['tenis-fit-' + L.lookOf(S, 'tenis')], bare = art && IMG['bancaria-fit-' + roupa + '-pes'];
    if (feet && bare) rh = { img: bare, wear: { oculos: WEAR['bancaria-fit'].oculos, fone: WEAR['bancaria-fit'].fone, gym: GYM_WEAR, feet: feet } };
    var rep = atDoor && r.stun <= 0 ? Math.abs(Math.sin(t / 220)) * 26 : 0;
    if (!ex) { cx.save(); cx.translate(0, -rep); drawPerson(rh.img, atDoor ? heroX + 150 : heroX, 225, '#378ADD', r.stun > 0 || atDoor ? 0 : t, false, rh.wear); cx.restore(); }
    var bw = 660, bx = (W - bw) / 2, by = 24;
    rect(bx - 14, by - 12, bw + 28, 124, 'rgba(255,255,255,.93)', 14);
    rect(bx, by, bw, 18, '#F1EFE8', 8);
    cx.fillStyle = late ? '#EF9F27' : '#1D9E75'; cx.fillRect(bx + 3, by + 3, Math.max(0, (bw - 6) * Math.min(1, r.door / n)), 12);
    cx.fillStyle = '#2C2C2A'; cx.font = 'bold 27px system-ui'; cx.textAlign = 'left'; cx.fillText('Aparelhos ' + r.door + '/' + n, bx, by + 52);
    cx.textAlign = 'right'; cx.fillText(late ? '🥵 sol fritando' : '☀️ esquenta em ' + Math.max(0, lim - r.t) + 's', bx + bw, by + 52);
    cx.textAlign = 'center'; cx.font = 'bold 30px system-ui';
    var alvo = sh.items[Math.min(r.door, n - 1)];
    cx.fillText(home ? 'Treino completo! Hora da água de coco' : (atDoor ? 'Fazendo a série: ' : 'Próximo: ') + alvo + (atDoor ? '!' : ''), W / 2, by + 92, bw);
  }
  // Saara with drawn shops, stalls and people (docs/SPEC.md "Saara com lojas de verdade"; art: tools/split_saara.py).
  // What each thing on a list is bought in: [shop front, inside]. Hunt stores go by their own names.
  var LOJAS = {
    'balões': ['festas', 'festas'], 'velas': ['bazar', 'bazar'], 'chapéus de festa': ['festas', 'festas'], 'toalha de mesa': ['tecidos', 'tecidos'],
    'tiara de sereia': ['fantasias', 'fantasias'], 'saia de tule': ['tecidos', 'tecidos'], 'glitter': ['festas', 'festas'], 'máscara de baile': ['fantasias', 'fantasias'],
    'chinelo do Seu Tião': ['calcados', 'calcados'], 'dominó da Cidinha': ['bazar', 'bazar'], 'caneca do amigo secreto': ['bazar', 'bazar'], 'pisca-pisca': ['festas', 'festas'],
    'Antiquário do Nacib': ['antiquario', 'antiquario'], 'Brechó da Zuleica': ['fantasias', 'brecho'], 'Relíquias do Quim': ['antiquario', 'antiquario'], 'Sebo & Louças': ['antiquario', 'sebo'], 'Baú da Vovó': ['fantasias', 'brecho']
  };
  function lojaDe(sh, i) { return LOJAS[sh.stores ? sh.stores[i] : sh.items[i]] || ['bazar', 'bazar']; }
  var BARRACAS = ['banca-oculos', 'banca-mate', 'banca-bijoux', 'banca-pastel'];
  var PASSANTES = [['gente-sacolas', 0.07, 0, 1], ['gente-tecido', 0.05, 430, -1], ['gente-carrinho', 0.035, 800, 1], ['gente-caixa', 0.06, 1180, -1]]; // [art, speed, start, way]
  var FALAS = { lista: [['Faz por menos?', 'Tá na etiqueta, freguesa!'], ['Levo dois, tem desconto?', 'Levando três eu penso...'], ['Na outra loja tá mais barato!', 'Então corre lá!'], ['E à vista?', 'À vista a gente conversa.']],
    garimpo: [['Tem alguma peça da Madame?', 'Deixa eu ver lá no fundo...'], ['Essa tá lascada!', 'É charme de antiguidade!'], ['Cadê, cadê...', 'Olha nessa prateleira!'], ['Faz um precinho de colecionadora?', 'Raridade custa, minha filha.']] };
  // Deca at the shop door: walks in, the inside opens in a circle, and she comes back out with the bag.
  var saara = { key: '', stage: -1, door: 0, in: 0, out: 0, inside: false };
  var HERO_SAARA = 340, PE = 484, TAM = 0.86, ENTRA = 650, ABRE = 300, SAI = 800; // her x, feet and size on the pavement (above the news bar), ms
  function pessoa(img, x, y, size, t, wear, alpha) { // a hero drawn with the feet at (x, y)
    cx.save(); cx.globalAlpha = alpha === undefined ? 1 : alpha; cx.translate(x, y); cx.scale(size, size); cx.translate(0, -RUN_GROUND);
    drawPerson(img, 0, 225, '#378ADD', t, false, wear); cx.restore();
  }
  function balao(x, y, text, w) {
    cx.save(); cx.font = 'bold 24px system-ui'; cx.textAlign = 'center';
    var bw = Math.min(w || 330, cx.measureText(text).width + 34);
    outline(4); rect(x - bw / 2, y, bw, 48, '#fff', 16); cx.strokeRect(x - bw / 2 + 8, y + 2, bw - 16, 44);
    rect(x - bw / 2 + 3, y + 3, bw - 6, 42, '#fff', 14);
    cx.fillStyle = '#2C2C2A'; cx.fillText(text, x, y + 32, bw - 24); cx.restore();
  }
  function dentro(sh, i, t, rh) { // inside shop i
    var im = IMG['int-' + lojaDe(sh, i)[1]];
    cx.fillStyle = '#3A2A22'; cx.fillRect(0, 0, W, H);
    if (im) cx.drawImage(im, -93, 92, 836, H - 92); // starts under the top panel, so the seller's face shows
    else { cx.fillStyle = '#E9C9A0'; cx.fillRect(0, 92, W, H - 92); }
    var falas = FALAS[sh.hunt ? 'garimpo' : 'lista'], n = Math.floor(t / 1500), par = falas[Math.floor(n / 2) % falas.length];
    // standing at the counter: finger up while she talks, wallet and thumbs up while the seller answers
    var pose = IMG[n % 2 ? 'deca-carteira' : 'deca-pechincha'], pulo = Math.max(0, 1 - (t % 1500) / 220) * 10; // a small hop on each change
    if (pose) pessoa(pose, 350, 508 - pulo, 1.42, 0, null); // clear of the pause button
    else pessoa(rh.img, 255 + Math.sin(t / 420) * 14, 500 - Math.abs(Math.sin(t / 260)) * 8, 1.2, 0, rh.wear);
    if (n % 2) balao(390, 142, par[1], 340); else balao(250, 142, par[0], 380);
  }
  // One continuous street (owner, 3 Dec: "fora ainda está estranho"): shops wall to wall, one pavement, and every
  // thing standing at its own depth: shops at BASE, stalls and people on the pavement, Deca in front.
  var BASE = 430, FH = 360, PASSO = 8; // foot of the shops, their height (roofs hide under the top panel), pixels per metre
  var FACHADAS = ['bazar', 'tecidos', 'antiquario', 'festas', 'calcados', 'fantasias'];
  var VIZINHAS = ['Casa Sol', 'Mil Coisas', 'Ponto Chic', 'Bom Preço', 'Dona Flor', 'Empório 7'];
  function loja(kind, x, w, nome, alvo) { // alvo: the next shop on the list; neighbours step back
    var f = IMG['fach-' + kind], top = BASE - FH;
    if (f) cx.drawImage(f, x, top, w, FH); else rect(x, top, w, FH, '#FAEEDA', 6);
    if (alvo) rect(x + w * 0.09, top + FH * 0.438, w * 0.82, FH * 0.074, '#FFE45C', 6); // yellow sign
    cx.fillStyle = '#2C2C2A'; cx.textAlign = 'center'; cx.font = 'bold 20px system-ui'; cx.fillText(nome, x + w / 2, top + FH * 0.475 + 6, w * 0.78);
    if (alvo === undefined) { cx.fillStyle = 'rgba(226,238,246,.5)'; cx.fillRect(x, top, w, FH); }
  }
  function larguraLoja() { var f = IMG['fach-festas']; return f ? FH * f.width / f.height : 203; }
  function xLoja(sh, r, home, i) { return HERO_SAARA + 40 + (sh.run * (i + 1) / sh.items.length - r.dist) * PASSO + (home ? (sh.ret - r.ret + 1) * 200 : 0); }
  function chao(mundo) { // pavement of small stones and the curb, scrolling with the shops
    cx.fillStyle = '#CDBFA8'; cx.fillRect(0, BASE, W, H - BASE);
    cx.fillStyle = '#B7A78E';
    for (var row = 0; row < 7; row++) {
      var y = BASE + 6 + row * 19, desloca = (mundo + row * 23) % 46;
      for (var x = -desloca; x < W; x += 46) cx.fillRect(x, y, 30 + row, 9);
    }
    cx.fillStyle = '#6E6256'; cx.fillRect(0, BASE, W, 4);
  }
  function bandeirinhas(mundo) { // the Saara's strings of little flags
    var cor = ['#E24B4A', '#FAC775', '#1D9E75', '#378ADD', '#F4C0D1'];
    var inicio = -(mundo % 320);
    for (var v = inicio - 320; v < W + 320; v += 320) {
      cx.beginPath(); cx.moveTo(v, 146); cx.quadraticCurveTo(v + 160, 196, v + 320, 146);
      cx.strokeStyle = '#2C2C2A'; cx.lineWidth = 2; cx.stroke();
      for (var k = 1; k < 10; k++) {
        var u = k / 10, px = v + 320 * u, py = 146 + 100 * u * (1 - u);
        cx.beginPath(); cx.moveTo(px - 11, py); cx.lineTo(px + 11, py); cx.lineTo(px, py + 22); cx.closePath(); cx.fillStyle = cor[k % cor.length]; cx.fill();
      }
    }
  }
  function rua(sh, t, r, home) {
    var n = sh.items.length, fw = larguraLoja(), mundo = r.dist * PASSO - (home ? (sh.ret - r.ret + 1) * 200 : 0);
    cx.fillStyle = '#9FD3EE'; cx.fillRect(0, 0, W, BASE);
    var barracas = [];
    // the shops on the list, and neighbours filling every gap so the street never breaks
    var passo = sh.run / n * PASSO;
    var primeira = Math.floor(-(xLoja(sh, r, home, 0) + 600) / passo), ultima = Math.ceil((W + 600 - xLoja(sh, r, home, 0)) / passo);
    for (var i = primeira; i <= ultima; i++) {
      var x = xLoja(sh, r, home, 0) + i * passo, naLista = i >= 0 && i < n, vao = passo - fw, q = Math.max(1, Math.round(vao / fw)), vw = vao / q;
      var m = ((i % 6) + 6) % 6;
      for (var j = 0; j < q; j++) {
        var vx = x + fw + j * vw;
        if (vx < W && vx + vw > 0) loja(FACHADAS[(m + j + 2) % 6], vx, vw + 1, VIZINHAS[(m + j) % VIZINHAS.length]);
      }
      barracas.push([x + fw + vao / 2, ((i % 4) + 4) % 4]);
      if (x < W && x + fw > 0) {
        if (naLista) loja(lojaDe(sh, i)[0], x, fw, sh.stores ? sh.stores[i] : sh.items[i], i === r.door && !home);
        else loja(FACHADAS[(m + 4) % 6], x, fw, VIZINHAS[(m + 3) % VIZINHAS.length]);
        if (naLista && i < r.door) { cx.font = '42px system-ui'; cx.textAlign = 'center'; cx.fillText('✅', x + fw * 0.23, BASE - 70); }
        if (naLista && i === r.door && !home) { cx.font = '40px system-ui'; cx.textAlign = 'center'; cx.fillText('👇', x + fw * 0.23, BASE - 132 - Math.abs(Math.sin(t / 220)) * 10); }
      }
    }
    bandeirinhas(mundo);
    chao(mundo);
    barracas.forEach(function (p) {
      var b = IMG[BARRACAS[p[1]]]; if (!b) return;
      var bh = 132, bw = bh * b.width / b.height;
      if (p[0] > -bw && p[0] < W + bw) cx.drawImage(b, p[0] - bw / 2, 450 - bh, bw, bh);
    });
  }
  function passantes(t) { // people on the pavement, between the stalls and Deca
    PASSANTES.forEach(function (p) {
      var im = IMG[p[0]]; if (!im) return;
      var span = W + 900, u = (t * p[1] + p[2]) % span, x = p[3] > 0 ? u - 200 : W + 200 - u, h = 152, w = h * im.width / im.height;
      if (x < -w || x > W + w) return;
      cx.save(); cx.translate(x, 464 - Math.abs(Math.sin(t / 150 + p[2])) * 4); cx.scale(p[3], 1); cx.drawImage(im, -w / 2, -h, w, h); cx.restore();
    });
  }
  function drawSaara(t) { // the Saara: stores along the pavement, Deca haggles (or hunts) inside each one
    var r = S.run, sh = L.stage(S).shop, n = sh.items.length, lim = L.shopLimit(S), late = r.t > lim, home = r.phase === 'return';
    var door = L.shopDoor(S), atDoor = !home && r.dist >= door && r.stun <= 0;
    var deca = (home && IMG[sh.hunt ? 'deca-caixa' : 'deca-sacolas']) || IMG.deca, rh = deca ? { img: deca, wear: null } : runHero('bancaria-sem-bolsa');
    if (saara.stage !== S.run.stage) saara = { key: '', stage: S.run.stage, door: r.door, in: 0, out: 0, inside: false };
    if (r.door > saara.door && saara.inside) saara.out = t; // she just bought: comes out
    saara.door = r.door; saara.inside = atDoor;
    var key = r.door + ':' + n;
    if (atDoor && saara.key !== key) { saara.key = key; saara.in = t; }
    if (!atDoor) saara.key = '';
    var e = atDoor ? (S.hunting ? t - saara.in : ENTRA + ABRE) : -1, saindo = saara.out && t - saara.out < SAI ? (t - saara.out) / SAI : -1;
    var porta, meio = larguraLoja() * 0.23; // the doorway of a shop front
    if (atDoor && e >= ENTRA + ABRE) dentro(sh, r.door, t, rh);
    else {
      rua(sh, t, r, home);
      passantes(t);
      if (atDoor && e < ENTRA) { // walking into the doorway
        var k = e / ENTRA; porta = xLoja(sh, r, home, r.door) + meio;
        pessoa(rh.img, HERO_SAARA + (porta - HERO_SAARA) * k, PE - (PE - BASE) * k, TAM - 0.36 * k, t, rh.wear, k > 0.7 ? (1 - k) / 0.3 : 1);
      } else if (!atDoor && saindo >= 0) { // coming out with the bag
        porta = Math.max(40, Math.min(W - 40, xLoja(sh, r, home, Math.max(0, r.door - 1)) + meio));
        pessoa(rh.img, porta + (HERO_SAARA - porta) * saindo, BASE + (PE - BASE) * saindo, TAM - 0.36 * (1 - saindo), t, rh.wear, Math.min(1, saindo * 3));
        cx.font = '54px system-ui'; cx.textAlign = 'center'; cx.fillText('🛍️', porta, 300 - saindo * 90);
      } else if (!atDoor) pessoa(rh.img, HERO_SAARA, PE, TAM, r.stun > 0 ? 0 : t, rh.wear);
      if (atDoor && e >= ENTRA) { // the inside opens from the door
        var raio = 20 + (e - ENTRA) / ABRE * 900;
        cx.save(); cx.beginPath(); cx.arc(xLoja(sh, r, home, r.door) + meio, 365, raio, 0, Math.PI * 2); cx.clip(); dentro(sh, r.door, t, rh); cx.restore();
      }
    }
    var bw = 660, bx = (W - bw) / 2, by = 24;
    rect(bx - 14, by - 12, bw + 28, 124, 'rgba(255,255,255,.93)', 14);
    rect(bx, by, bw, 18, '#F1EFE8', 8);
    cx.fillStyle = late ? '#EF9F27' : '#1D9E75'; cx.fillRect(bx + 3, by + 3, Math.max(0, (bw - 6) * Math.min(1, r.door / n)), 12);
    cx.fillStyle = '#2C2C2A'; cx.font = 'bold 27px system-ui'; cx.textAlign = 'left'; cx.fillText((sh.hunt ? 'Peças ' : 'Lista ') + r.door + '/' + n, bx, by + 52);
    cx.textAlign = 'right'; cx.fillText(late ? '🔒 portas descendo' : '🕕 fecha em ' + Math.max(0, lim - r.t) + 's', bx + bw, by + 52);
    cx.textAlign = 'center'; cx.font = 'bold 30px system-ui';
    var alvo = sh.items[Math.min(r.door, n - 1)];
    cx.fillText(home ? (sh.hunt ? 'Coleção completa! Voltando com a caixa rosa' : 'Lista fechada! Voltando com as sacolas') : atDoor ? (sh.hunt ? 'Garimpando: ' : 'Pechinchando: ') + alvo + '!' : 'Atrás de: ' + alvo, W / 2, by + 92, bw);
    if (sh.hunt && !(atDoor && e >= ENTRA)) drawPecas(r.door); // inside the shop the pieces would cover the scene
  }
  // Geral do Maracanã: Seu Geraldo has no shop shoes or glasses; the picture is used as it is.
  function drawGeral(t) {
    var r = S.run, c = L.CHASERS[r.chaser], g = L.stage(S).geral, heroX = 250, back = r.phase === 'return';
    if (back) drawPerson(IMG.geraldo, 330, 225, '#A32D2D', t, true);
    else {
      var foeX = r.stun > 0 ? 900 : heroX + 80 + r.gap * 11;
      if (foeX < W + 120) drawPerson(IMG[r.chaser], foeX, c.boss ? 260 : 220, c.boss ? '#2C2C2A' : '#5F5E5A', t + 40);
      drawPerson(IMG.geraldo, heroX, 225, '#A32D2D', t);
    }
    var bw = 660, bx = (W - bw) / 2, by = 24;
    rect(bx - 14, by - 12, bw + 28, 124, 'rgba(255,255,255,.93)', 14);
    rect(bx, by, bw, 18, '#F1EFE8', 8);
    var prog = back ? (r.ret / L.RUN.returnSec) * Math.min(1, r.dist / L.RUN.length) : Math.min(1, r.dist / L.RUN.length);
    cx.fillStyle = '#A32D2D'; cx.fillRect(bx + 3, by + 3, Math.max(0, (bw - 6) * prog), 12);
    cx.fillStyle = '#2C2C2A'; cx.font = 'bold 27px system-ui'; cx.textAlign = 'left'; cx.fillText(g.de, bx, by + 52);
    cx.textAlign = 'right'; cx.fillText(back ? '← voltando pro lugar' : g.ate + ' · ' + Math.max(0, Math.round(L.RUN.length - r.dist)) + ' m', bx + bw, by + 52);
    cx.textAlign = 'center'; cx.font = 'bold 30px system-ui';
    cx.fillText(r.stun > 0 ? 'Sumiu no mar de gente... nova tentativa em ' + r.stun + 's' : back ? 'Voltando com ' + L.geralItem(S) + '!' : (c.boss ? 'CHEFE · ' : '') + c.name + ' a ' + Math.round(r.gap) + ' m com ' + L.geralItem(S) + '!', W / 2, by + 92, bw);
  }
  /* ---------- Theatro, Sambódromo e Barca: own outfits and animations (owner, 5 Dec) ---------- */
  var F3 = { shhHer: 0, shhHim: 0, wave: 0, balHer: 0, balHim: 0, miss: 0, hail: 0, pedHer: 0, pedHim: 0 }; // when the last thing happened (ms)
  var F3_SET = { 21: 'theatro', 22: 'samba', 23: 'barca', 24: 'biblioteca', 25: 'bondinho', 26: 'feira', 27: 'corcovado', 28: 'marco', 29: 'se', 30: 'liberdade', 31: 'mercadao', 32: 'paulista', 33: 'ibira', 34: 'marginal', 35: 'vila', 36: 'minhocao', 37: 'augusta', 38: 'marquise', 39: 'pinheiros', 40: 'grafite', 41: 'bras', 42: 'kart', 43: 'ceasa', 44: 'pastel', 45: 'feiradom', 46: 'natal25', 47: 'desfile', 48: 'corrida', 49: 'livraria', 50: 'museu', 51: 'estacao', 52: 'patins', 53: 'sup', 54: 'regata', 55: 'piquenique', 56: 'jaragua', 57: 'embu', 58: 'barcopin', 59: 'farialima', 60: 'oscar', 61: 'shopping', 62: 'boutique', 63: 'festarua', 64: 'blocosp', 65: 'theatrosp', 66: 'bixiga', 67: 'viradasp', 68: 'mirante' };
  function f3Mark(kind) { F3[kind] = performance.now(); }
  function f3Since(kind) { return F3[kind] ? performance.now() - F3[kind] : 1e9; }
  function f3Ready(id) { var p = F3_SET[id]; return !!(p && IMG['f3-' + p + '-r1'] && IMG['f3-' + p + '-tr']); }
  // one scale for all poses of a sheet (460 px = standing runner), so a crouch stays shorter
  function f3Draw(name, x, tall, opt) {
    var im = IMG[name]; if (!im) return;
    opt = opt || {};
    var k = tall / 460, w = im.width * k, h = im.height * k, y = opt.y == null ? RUN_GROUND : opt.y;
    cx.save(); cx.translate(x, y - (opt.up || 0)); if (opt.rot) cx.rotate(opt.rot); cx.scale((opt.flip ? -1 : 1) * (opt.sx == null ? 1 : opt.sx), opt.sy || 1);
    cx.drawImage(im, -w / 2, -h, w, h); cx.restore();
  }
  function f3Extra(name, x, bottom, h, opt) {
    var im = IMG['f3-' + name]; if (!im) return;
    opt = opt || {};
    var w = h * im.width / im.height;
    cx.save(); cx.globalAlpha = opt.alpha == null ? 1 : opt.alpha; cx.translate(x, bottom); if (opt.rot) cx.rotate(opt.rot); cx.scale(opt.sx == null ? 1 : opt.sx, 1); cx.drawImage(im, -w / 2, -h, w, h); cx.restore();
  }
  function f3Item(name, x, bottom, h, opt) { // owned equipment shows up in the scene
    var im = IMG['item-' + name]; if (!im) return;
    opt = opt || {}; var w = h * im.width / im.height;
    cx.save(); cx.globalAlpha = opt.alpha == null ? 1 : opt.alpha; cx.translate(x, bottom); if (opt.rot) cx.rotate(opt.rot); cx.scale(opt.sx == null ? 1 : opt.sx, opt.sy == null ? 1 : opt.sy); cx.drawImage(im, -w / 2, -h, w, h); cx.restore();
  }
  function f3Spot(x, color) {
    cx.save(); cx.fillStyle = color; cx.beginPath(); cx.moveTo(x - 18, 140); cx.lineTo(x + 18, 140); cx.lineTo(x + 105, RUN_GROUND + 8); cx.lineTo(x - 105, RUN_GROUND + 8); cx.closePath(); cx.fill();
    cx.beginPath(); cx.ellipse(x, RUN_GROUND + 6, 105, 14, 0, 0, 6.3); cx.fill(); cx.restore();
  }
  // São Paulo, phases 38-43. Each place: two extras at the sides, one effect of its mechanic and the owned items.
  var SP_ART = { 30: ['taiko', 'lanterneira'], 31: ['mortadeleiro', 'turistalanche'], 32: ['violinista', 'skatista'], 33: ['patinador', 'yogi'], 34: ['caminhoneiro', 'vendedoragua'], 35: ['porteirobar', 'influencer'], 36: ['pipoqueiro', 'patinador'], 37: ['espetinheiro', 'baladeira'], 38: ['instrutor', 'skatista2'], 39: ['ciclista', 'capivara'], 40: ['grafiteira', 'caio'], 41: ['feirante', 'caiosacolas'], 42: ['bandeirinha', 'mecanico'], 43: ['vendedorafruta', 'caiocaixote'], 44: ['jurado', 'pasteleira'], 45: ['vendedoraleque', 'caio'], 46: ['vendedoraenfeite', 'caiopresentes'], 47: ['modelo', 'costureira'], 48: ['torcedora', 'hidratacao'], 49: ['autor', 'leitor'], 50: ['vigia', 'curadora'], 51: ['maquinista', 'excursionista'], 52: ['arbitro', 'fotografo'], 53: ['instrutorsup', 'pescador'], 54: ['juizregata', 'torcedorregata'], 55: ['vendedorpicole', 'jogadorfrisbee'], 56: ['guiatrilha', 'trilheiro'], 57: ['artesa', 'turistaembu'], 58: ['barqueiro', 'pescadorpin'], 59: ['executivo', 'estagiario'], 60: ['modelooscar', 'lojistaoscar'], 61: ['promotora', 'faxineiro'], 62: ['clientechique', 'garcombutique'], 63: ['malabarista', 'vendedorespetinho'], 64: ['passista', 'ambulantebloco'], 65: ['sopranodiva', 'maestro'], 66: ['sanfoneiro', 'garcomcantina'], 67: ['vendedorvirada', 'dancarinavirada'], 68: ['turistamirante', 'garcomterraco'] };
  function floaters(t, list, n, top, dur) { cx.save(); cx.font = '28px system-ui'; cx.textAlign = 'center'; for (var i = 0; i < n; i++) { var u = (t / dur + i / n) % 1; cx.globalAlpha = 1 - u; cx.fillText(list[i % list.length], (i * 137 + 90) % (W - 80) + 40 + Math.sin(u * 9 + i) * 16, top - u * 150); } cx.restore(); }
  function falling(t, list, n) { cx.save(); cx.font = '30px system-ui'; cx.textAlign = 'center'; for (var i = 0; i < n; i++) { var u = (t / 1000 + i * 0.157) % 1; cx.save(); cx.translate((i * 97 + 70) % (W - 60) + 30, 170 + u * (RUN_GROUND - 160)); cx.rotate(u * 5 + i); cx.fillText(list[i % list.length], 0, 0); cx.restore(); } cx.restore(); }
  function drawSP(t, id, p, r, heroX, back, moving, bob, hero, thief) {
    var ex = SP_ART[id], live = !back && !r.stun, beat = Math.floor(t / 330) % 2, pulse = moving ? 1 - (t % 330) / 330 : 0, up = hero().o.up || 0;
    var has = function (k) { return L.has(S, k); };
    f3Extra(ex[0], 76, RUN_GROUND + 12, 146 + (id === 30 ? pulse * 8 : 0), { rot: Math.sin(t / (id === 33 ? 160 : 420)) * 0.05 });
    if (!(((id === 40 || id === 45) && f3Since('caio') < 1600) || (id === 42 && f3Since('box') < 1800))) f3Extra(ex[1], W - 86, RUN_GROUND + 12, id === 39 ? 78 : 142, { rot: Math.sin(t / 300) * 0.04, sx: id === 40 || id === 41 || id === 43 || id === 45 || id === 46 ? -1 : 1 }); // 47: the capybara is knee-high; 48/50: Caio and the mechanic step into the scene
    if (id === 30 || id === 37 || id === 44) { // 45, Rua Augusta; 52, the pastel contest at the Mercadão: same beat as the Liberdade, under neon
      var cb = r.beat || 0;
      if (id === 30) floaters(t, ['🏮'], 6, 330, 4200);
      else if (id === 44) { floaters(t, ['🥟', '♨️'], 5, 330, 3200); if (f3Since('miss') < 900) floaters(t, ['💨', '🔥'], 5, RUN_GROUND - 120, 700); }
      else { cx.save(); cx.globalCompositeOperation = 'lighter'; for (var nb = 0; nb < 3; nb++) { cx.fillStyle = ['rgba(255,60,200,', 'rgba(80,200,255,', 'rgba(170,90,255,'][nb] + (0.06 + 0.06 * (beat === nb % 2 ? pulse : 0)) + ')'; cx.fillRect(0, 0, W, H); } cx.restore(); }
      if (cb >= 7 && live) floaters(t, ['♪', '♫', '✨'], 8, RUN_GROUND - 60, 900);
      if (live && cb >= 4 && Math.floor(t / 1320) % 2) hero({ n: p + 'a', o: { up: pulse * 14 } });
      else if (live && f3Since('miss') < 800) hero({ n: p + 'b', o: { rot: Math.sin(t / 40) * 0.12 } });
      if (live && Math.floor(t / 1900) % 3 === 2) thief({ n: p + 'ta', o: { up: pulse * 12 } });
      if (has('karaokeouro')) f3Item('karaokeouro', heroX - 118, RUN_GROUND + 4, 92, { rot: beat ? 0.05 : -0.05 });
      if (has('lanternasorte') && live) f3Item('lanternasorte', heroX + 18, RUN_GROUND - 244 + Math.sin(t / 240) * 6, 40, { rot: Math.sin(t / 380) * 0.18 });
      if (has('tamanco') && live) f3Item('tamanco', heroX + 6, RUN_GROUND + 10 - pulse * 6, 26, {});
      if (has('cabinedj')) f3Item('cabinedj', heroX - 140, RUN_GROUND + 6, 104, { rot: beat ? 0.03 : -0.03 });
      if (has('fonedj') && live) f3Item('fonedj', heroX + 48, RUN_GROUND - 150 - pulse * 8, 30, { rot: beat ? 0.15 : -0.15 });
      if (has('purpurina') && live) floaters(t, ['✨', '💜'], 5, RUN_GROUND - 40, 800);
      if (has('pastelariaparticular')) f3Item('pastelariaparticular', heroX - 140, RUN_GROUND + 6, 110, { rot: beat ? 0.03 : -0.03 });
      if (has('espatulachapa') && live) f3Item('espatulachapa', heroX + 50, RUN_GROUND - 150 - pulse * 8, 32, { rot: beat ? 0.3 : -0.3 });
      if (has('aventalconcurso') && live && Math.floor(t / 2600) % 2) floaters(t, ['🪙', '🏆'], 3, RUN_GROUND - 40, 1000);
    } else if (id === 31) {
      var drop = f3Since('miss') < 900;
      if (drop) falling(t, ['🥓', '🥖'], 7);
      if (back) hero({ n: p + 'a', o: { up: bob } });
      else if (live) { if (drop) hero({ n: p + 'b', o: { rot: Math.sin(t / 45) * 0.1 } }); else if ((r.tray || 0) > 0 && Math.floor(t / 1500) % 3 === 2) hero({ n: p + 'a', o: { up: bob } }); }
      if (has('chapaouro')) f3Item('chapaouro', heroX - 120, RUN_GROUND + 4, 118, { rot: moving ? Math.sin(t / 110) * 0.04 : 0 });
      if (has('papelmanteiga') && live) f3Item('papelmanteiga', heroX + 52, RUN_GROUND - 128 - up, 32, { rot: 0.2 });
      if (has('fidelidade') && live && Math.floor(t / 2600) % 2) f3Item('fidelidade', heroX + 18, RUN_GROUND - 252 + Math.sin(t / 240) * 6, 32, { rot: Math.sin(t / 380) * 0.2 });
    } else if (id === 32 || id === 38 || id === 59 || id === 65) { // 46, the Marquise: the instructor's whistle freezes the class like the Paulista statues
      var op = L.STAGES[id].opera, still = live && L.operaQuiet(S), into = still ? Math.min(1, ((r.clock || 0) % op.cycle - op.loud + 0.5) / 1.5) : 0;
      if (still) {
        cx.fillStyle = 'rgba(120,130,150,' + 0.45 * into + ')'; cx.fillRect(0, 140, W, H - 140);
        var moved = f3Since('shhHer') < 900;
        hero({ n: p + (moved ? 'b' : 'a'), o: { rot: moved ? Math.sin(t / 30) * 0.12 : 0 } });
        thief({ n: p + 'ta', o: { rot: f3Since('shhHim') < 900 ? Math.sin(t / 30) * 0.14 : 0 } });
        cx.save(); cx.font = '44px system-ui'; cx.textAlign = 'center'; cx.fillText(id === 38 ? '📣' : id === 59 ? '🤫' : id === 65 ? '🎭' : '🪙', W / 2, 190 + Math.min(1, into) * 60 + Math.abs(Math.sin(t / 150)) * 14); cx.restore();
      } else floaters(t, id === 38 ? ['🛼', '⭐', '💨'] : id === 59 ? ['💼', '📈', '☕'] : id === 65 ? ['🎭', '🎼', '✨'] : ['🎵', '🎈', '🫧'], 6, 340, 3600);
      if (has('pistaparticular')) f3Item('pistaparticular', W / 2 + 60, RUN_GROUND + 4, 100, { alpha: 0.95 });
      if (has('rodinhasgel') && live && !still) floaters(t, ['🪙', '✨'], 4, RUN_GROUND - 40, 900);
      if (has('freiopatins') && still) f3Item('freiopatins', heroX + 8, RUN_GROUND - 250, 38, {});
      if (has('triorua')) f3Item('triorua', W / 2 + 60, RUN_GROUND + 4, 90, { rot: still ? 0 : (beat ? 0.04 : -0.04), alpha: 0.95 });
      if (has('chapeumoedas') && back) f3Item('chapeumoedas', 396, RUN_GROUND - 40, 40, {});
      if (has('caraparede') && still) f3Item('caraparede', heroX + 8, RUN_GROUND - 250, 38, {});
    } else if (id === 33 || id === 39) { // 47, Marginal Pinheiros: bike lane by the river, the bridge climb
      var k = L.STAGES[id].stairs, hill = r.dist >= k.from && r.dist < k.from + k.len;
      cx.save(); cx.fillStyle = id === 39 ? 'rgba(255,140,60,.10)' : 'rgba(30,30,90,.16)'; cx.fillRect(0, 140, W, H - 140); cx.restore();
      var bx = W + 120 - ((t / 3) % (W + 700)); cx.save(); cx.font = '54px system-ui'; cx.textAlign = 'center'; cx.fillText('🚲', bx, RUN_GROUND - 50); cx.restore();
      floaters(t, id === 39 ? ['🌇', '🐦'] : ['💧'], 4, RUN_GROUND - 40, id === 39 ? 3000 : 1500);
      if (live && hill) { hero({ n: p + 'b', o: { rot: 0.07, up: bob * 0.4 } }); thief({ n: p + 'ta', o: { rot: 0.1 } }); }
      else if (back) hero({ n: p + (Math.floor(t / 700) % 3 ? 'r1' : 'a'), o: { up: bob } });
      if (has('personal5h')) f3Item('personal5h', heroX - 122, RUN_GROUND + 4, 128, { rot: moving ? Math.sin(t / 90) * 0.05 : 0 });
      if (has('patins') && live) f3Item('patins', heroX + 4, RUN_GROUND + 10, 30, { rot: Math.sin(t / 90) * 0.1 });
      if (has('biketurbo')) f3Item('biketurbo', heroX - 130, RUN_GROUND + 6, 120, { rot: moving ? Math.sin(t / 90) * 0.03 : 0 });
      if (has('luvaspedal') && live) f3Item('luvaspedal', heroX + 48, RUN_GROUND - 130 - up, 28, { rot: Math.sin(t / 200) * 0.2 });
      if (has('marchaleve') && hill && live) f3Item('marchaleve', heroX + 50, RUN_GROUND - 150, 34, { rot: t / 300 });
      if (has('isotonico') && hill && live) f3Item('isotonico', heroX + 50, RUN_GROUND - 140, 36, { rot: 0.5 });
    } else if (id === 40) { // 48, Beco do Grafite: spray jets in the alley, and Caio closes the way ahead of the thief
      var spr = f3Since('hail') < 5200 && !back, tX = r.stun ? 900 : heroX + 80 + r.gap * 11, cols = ['#F0476E', '#4FC3F7', '#97C459', '#FAC775', '#AFA9EC'];
      if (spr) { for (var sp = 0; sp < 46; sp++) { var su = ((t / 650) + sp * 0.113) % 1; cx.save(); cx.globalAlpha = (1 - su) * 0.85; cx.fillStyle = cols[sp % 5]; cx.beginPath(); cx.arc((sp * 89 + 40) % W + Math.sin(su * 6 + sp) * 30, 150 + su * (RUN_GROUND - 140), 3 + (sp % 4) * 2, 0, 6.3); cx.fill(); cx.restore(); }
        cx.save(); cx.font = '42px system-ui'; cx.textAlign = 'center'; cx.fillText('🎨', W / 2 + Math.sin(t / 120) * 40, 200); cx.restore(); }
      else floaters(t, ['🎨', '🖌️'], 3, RUN_GROUND - 60, 3200);
      var cw = f3Since('caio'); if (cw < 1600 && live) f3Extra('caio', Math.min(W - 60, tX + 70), RUN_GROUND + 12, 150, { rot: Math.sin(t / 60) * 0.05, sx: -1 }); // he steps in front of the thief
      if (live) {
        if (f3Since('pedHer') < 1000) hero({ n: p + 'b', o: { rot: Math.sin(t / 45) * 0.1 } });
        else if (spr) hero({ n: p + 'a', o: { up: bob * 0.5 } });
        if (f3Since('pedHim') < 1000 || cw < 1200) thief({ n: p + 'ta', o: { rot: Math.sin(t / 40) * 0.16 } });
      } else if (back) hero({ n: p + (Math.floor(t / 700) % 3 ? 'r1' : 'a'), o: { up: bob } });
      if (has('muralparticular')) f3Item('muralparticular', W / 2 + 60, RUN_GROUND + 4, 110, { alpha: 0.95 });
      if (has('oculosprotecao') && spr && live) f3Item('oculosprotecao', heroX + 10, RUN_GROUND - 214 - up, 30, {});
      if (has('jaquetarespingada') && live) floaters(t, ['🪙', '💜'], 3, RUN_GROUND - 40, 1000);
    } else if (id === 41 || id === 43 || id === 57 || id === 62 || id === 66) { // 49 Brás / 51 CEASA / 65 Embu at 4 a.m.: things fall, and Caio catches them
      cx.save(); cx.fillStyle = 'rgba(20,30,80,.08)'; cx.fillRect(0, 0, W, H); cx.restore();
      for (var lb = 0; lb < 14; lb++) { cx.fillStyle = Math.floor(t / 600 + lb) % 3 ? '#FFE7A8' : '#fff'; cx.beginPath(); cx.arc(30 + lb * 52, 190 + Math.sin(lb) * 6, 4, 0, 6.3); cx.fill(); }
      var drop1 = f3Since('miss') < 900, ct = f3Since('catch');
      if (drop1) falling(t, id === 43 ? ['🍊', '🍌', '🍉'] : id === 66 ? ['🍕', '🧀', '🍅'] : id === 62 ? ['🥂', '🍾', '🧁'] : id === 57 ? ['🏺', '🪆', '🧺'] : ['🛍️', '👕'], 6);
      if (ct < 1100) { cx.save(); cx.font = '34px system-ui'; cx.textAlign = 'center'; cx.fillText(id === 43 ? '📦' : id === 66 ? '🍕' : id === 62 ? '🥂' : id === 57 ? '🏺' : '🛍️', W - 86, RUN_GROUND - 150 - Math.sin(ct / 1100 * Math.PI) * 60); cx.restore(); }
      var pw62 = id === 62 && f3Since('wave') < 2000 ? 1 - f3Since('wave') / 2000 : 0;
      if (pw62) for (var q62 = 0; q62 < 4; q62++) f3Extra(q62 % 2 ? 'clientechique' : 'garcombutique', W + 60 + q62 * 90 - (1 - pw62) * (W + 500), RUN_GROUND - 30 + (q62 % 3) * 10, 104, { alpha: Math.min(1, pw62 * 2) * 0.8, sx: -1 });
      if (id === 62 && live && f3Since('balHim') < 1300) thief({ n: p + 'ta', o: { rot: Math.sin(t / 40) * 0.16 } });
      if (back) hero({ n: p + 'a', o: { up: bob } });
      else if (live && (drop1 || (id === 62 && f3Since('balHer') < 1300))) hero({ n: p + 'b', o: { rot: Math.sin(t / 45) * 0.1 } });
      if (has('luvaforno') && live) f3Item('luvaforno', heroX + 40, RUN_GROUND - 130 - up, 32, { rot: 0.1 });
      if (has('tabuleiromassa') && live && Math.floor(t / 2600) % 2) floaters(t, ['🪙', '🍝'], 3, RUN_GROUND - 40, 1000);
      if (has('cantinaparticular')) f3Item('cantinaparticular', heroX - 160, RUN_GROUND + 6, 110, { rot: moving ? Math.sin(t / 90) * 0.02 : 0 });
      if (has('bandejadourada') && live) f3Item('bandejadourada', heroX + 40, RUN_GROUND - 130 - up, 34, { rot: 0.1 });
      if (has('boutiqueparticular')) f3Item('boutiqueparticular', heroX - 160, RUN_GROUND + 6, 110, { rot: moving ? Math.sin(t / 90) * 0.02 : 0 });
      if (has('vanparticular')) f3Item('vanparticular', heroX - 150, RUN_GROUND + 6, 110, { rot: moving ? Math.sin(t / 90) * 0.02 : 0 });
      if (has('carrinhodobravel') && live) f3Item('carrinhodobravel', heroX - 70, RUN_GROUND + 6, 64, { rot: moving ? Math.sin(t / 80) * 0.05 : 0 });
      if (has('pochetefeirante') && live) f3Item('pochetefeirante', heroX + 30, RUN_GROUND - 100 - up, 26, {});
      if (has('caminhaofrutas')) f3Item('caminhaofrutas', heroX - 160, RUN_GROUND + 6, 120, { rot: moving ? Math.sin(t / 90) * 0.02 : 0 });
      if (has('luvacarregador') && live) f3Item('luvacarregador', heroX + 40, RUN_GROUND - 120 - up, 28, {});
      if (has('aventalceasa') && live) floaters(t, ['🪙', '🍊'], 3, RUN_GROUND - 40, 1000);
    } else if (id === 46) { // 54, Christmas Eve at the 25 de Março: gift boxes rain on the flash sale, shop doors let the crowd out
      cx.save(); for (var xl = 0; xl < 16; xl++) { cx.fillStyle = ['#E24B4A', '#97C459', '#FAC775', '#4FC3F7'][(xl + Math.floor(t / 400)) % 4]; cx.beginPath(); cx.arc(20 + xl * 48, 168 + Math.sin(xl * 0.9) * 8, 5, 0, 6.3); cx.fill(); } cx.restore();
      var rain = f3Since('hail') < 5200 && !back, push2 = f3Since('wave') < 2000 ? 1 - f3Since('wave') / 2000 : 0;
      if (rain) falling(t, ['🎁', '🎄', '🔔', '🎁'], 7); else floaters(t, ['⭐', '❄️'], 5, 330, 4200);
      if (push2) for (var q2 = 0; q2 < 4; q2++) f3Extra(q2 % 2 ? 'vendedoraenfeite' : 'caiopresentes', W + 60 + q2 * 90 - (1 - push2) * (W + 500), RUN_GROUND - 30 + (q2 % 3) * 10, 104, { alpha: Math.min(1, push2 * 2) * 0.8, sx: -1 });
      if (live) {
        if (f3Since('pedHer') < 1000 || f3Since('balHer') < 1300) hero({ n: p + 'b', o: { rot: Math.sin(t / 45) * 0.1 } });
        else if (rain || push2) hero({ n: p + 'a', o: { up: bob * 0.5 } });
        if (f3Since('pedHim') < 1000 || f3Since('balHim') < 1300) thief({ n: p + 'ta', o: { rot: Math.sin(t / 40) * 0.16 } });
      } else if (back) hero({ n: p + (Math.floor(t / 700) % 3 ? 'r1' : 'a'), o: { up: bob } });
      if (has('trenoparticular')) f3Item('trenoparticular', heroX - 160, RUN_GROUND + 6, 110, { rot: moving ? Math.sin(t / 90) * 0.03 : 0 });
      if (has('sacolanatal') && rain && live) f3Item('sacolanatal', heroX + 44, RUN_GROUND - 150 - up, 36, { rot: 0.15 });
      if (has('botaneve') && live) f3Item('botaneve', heroX + 6, RUN_GROUND + 10, 28, {});
    } else if (id === 47 || id === 60) { // 55, street fashion show in Bom Retiro: spotlights on the runway, flashes when the crowd is hyped
      var hype = (r.aud || 0) / 100;
      f3Spot(W / 2 - 160, 'rgba(255,240,200,' + (0.10 + 0.12 * hype) + ')'); f3Spot(W / 2 + 160, 'rgba(255,200,240,' + (0.10 + 0.12 * hype) + ')');
      if (live && Math.random() < 0.04 + hype * 0.12) { cx.save(); cx.fillStyle = 'rgba(255,255,255,.35)'; cx.fillRect(0, 0, W, H); cx.restore(); }
      floaters(t, hype >= 0.7 ? ['📸', '✨', '👏', '🔥'] : ['📸', '✨'], hype >= 0.7 ? 8 : 4, RUN_GROUND - 60, 1200);
      if (live && hype >= 0.6 && Math.floor(t / 1500) % 3 === 2) hero({ n: p + 'a', o: { up: bob * 0.5 } });
      else if (live && hype < 0.1 && Math.floor(t / 2200) % 4 === 3) hero({ n: p + 'b', o: { rot: Math.sin(t / 45) * 0.1 } }); // an empty crowd: she stumbles on the runway
      else if (back) hero({ n: p + (Math.floor(t / 700) % 3 ? 'r1' : 'a'), o: { up: bob } });
      if (has('passarelaparticular')) f3Item('passarelaparticular', W / 2 + 60, RUN_GROUND + 4, 100, { alpha: 0.95 });
      if (has('fitametrica') && live) f3Item('fitametrica', heroX + 48, RUN_GROUND - 140 - up, 30, { rot: Math.sin(t / 200) * 0.3 });
      if (has('brochelantejoula') && live && Math.floor(t / 2600) % 2) floaters(t, ['🪙', '💎'], 3, RUN_GROUND - 40, 1000);
    } else if (id === 48) { // 56, the year-end race on the Paulista: runners stream by, three lanes, the climb up the avenue
      var k2 = L.STAGES[48].stairs, hill2 = r.dist >= k2.from && r.dist < k2.from + k2.len;
      cx.save(); cx.font = '46px system-ui'; cx.textAlign = 'center'; for (var rn = 0; rn < 3; rn++) cx.fillText(rn === 1 ? '🏃‍♀️' : '🏃', W + 120 - ((t / (2.4 + rn * 0.6) + rn * 300) % (W + 600)), RUN_GROUND - 40 - rn * 16); cx.restore();
      floaters(t, ['🎉', '🎊', '⭐'], 5, 330, 3600);
      if (live && hill2) { hero({ n: p + 'b', o: { rot: 0.07, up: bob * 0.4 } }); thief({ n: p + 'ta', o: { rot: 0.1 } }); }
      else if (back) { hero({ n: p + (Math.floor(t / 700) % 3 ? 'r1' : 'a'), o: { up: bob } }); floaters(t, ['🏅', '✨'], 4, RUN_GROUND - 40, 1100); }
      if (has('carroapoio')) f3Item('carroapoio', heroX - 160, RUN_GROUND + 6, 110, { rot: moving ? Math.sin(t / 90) * 0.02 : 0 });
      if (has('tenisprova') && live) f3Item('tenisprova', heroX + 6, RUN_GROUND + 10, 30, {});
      if (has('medalhaparticipacao') && live) f3Item('medalhaparticipacao', heroX + 30, RUN_GROUND - 170 - up, 28, { rot: Math.sin(t / 150) * 0.3 });
    } else if (id === 61 || id === 68) { // 69 the mall visit / 76 the rooftop viewpoint: stairs to climb (the viewpoint's lift also shoves)
      var k61 = L.STAGES[id].stairs, up61 = r.dist >= k61.from && r.dist < k61.from + k61.len;
      floaters(t, ['🛍️', '✨', '🎶'], 4, 330, 3600);
      if (live && up61) { hero({ n: p + 'b', o: { rot: 0.07, up: bob * 0.4 } }); thief({ n: p + 'ta', o: { rot: 0.1 } }); }
      else if (back) { hero({ n: p + (Math.floor(t / 700) % 3 ? 'r1' : 'a'), o: { up: bob } }); floaters(t, ['🛍️', '✨'], 4, RUN_GROUND - 40, 1100); }
      if (has('coberturashopping')) f3Item('coberturashopping', heroX - 160, RUN_GROUND + 6, 110, { rot: moving ? Math.sin(t / 90) * 0.02 : 0 });
      if (has('tenisesteira') && live) f3Item('tenisesteira', heroX + 6, RUN_GROUND + 10, 30, {});
      if (has('cartaofidelidade') && live && Math.floor(t / 2600) % 2) floaters(t, ['🪙', '⭐'], 3, RUN_GROUND - 40, 1000);
      if (id === 68) {
        floaters(t, ['🌇', '☁️', '📸'], 4, 300, 3000);
        var push68 = f3Since('wave') < 2000 ? 1 - f3Since('wave') / 2000 : 0;
        if (push68) for (var q68 = 0; q68 < 4; q68++) f3Extra(q68 % 2 ? 'turistamirante' : 'garcomterraco', W + 60 + q68 * 90 - (1 - push68) * (W + 500), RUN_GROUND - 30 + (q68 % 3) * 10, 104, { alpha: Math.min(1, push68 * 2) * 0.8, sx: -1 });
        if (live && f3Since('balHer') < 1300) hero({ n: p + 'b', o: { rot: -0.16 * Math.sin(f3Since('balHer') / 130) } });
        if (live && f3Since('balHim') < 1300) thief({ n: p + 'ta', o: { rot: 0.26 * Math.sin(f3Since('balHim') / 150), up: 8 } });
        if (has('tenisgrudado') && live) f3Item('tenisgrudado', heroX + 6, RUN_GROUND + 10, 30, {});
        if (has('lunetamirante') && live && Math.floor(t / 2600) % 2) floaters(t, ['🪙', '🔭'], 3, RUN_GROUND - 40, 1000);
        if (has('terracoparticular')) f3Item('terracoparticular', heroX - 160, RUN_GROUND + 6, 110, { rot: moving ? Math.sin(t / 90) * 0.02 : 0 });
      }
    } else if (id === 63 || id === 64) { // 71 Augusta festival / 72 Vila Madalena bloco: lights, confetti and the beat
      floaters(t, id === 63 ? ['🎶', '✨', '🎤'] : ['🎊', '🥁', '🎉'], 5, 330, 3400);
      if (live && f3Since('miss') < 900) hero({ n: p + 'b', o: { rot: Math.sin(t / 45) * 0.1 } });
      else if (live && (r.beat || 0) >= 5 && Math.floor(t / 1500) % 3 === 2) hero({ n: p + 'a', o: { up: bob } });
      else if (back) hero({ n: p + (Math.floor(t / 700) % 3 ? 'r1' : 'a'), o: { up: bob } });
      if (has('palcoparticular')) f3Item('palcoparticular', heroX - 160, RUN_GROUND + 6, 110, { rot: moving ? Math.sin(t / 90) * 0.02 : 0 });
      if (has('trioparticular')) f3Item('trioparticular', heroX - 170, RUN_GROUND + 6, 120, { rot: moving ? Math.sin(t / 90) * 0.02 : 0 });
      if (has('baquetadourada') && live) f3Item('baquetadourada', heroX + 40, RUN_GROUND - 120 - up, 30, { rot: Math.sin(t / 150) * 0.4 });
      if (has('estandartebolso') && live) f3Item('estandartebolso', heroX + 40, RUN_GROUND - 130 - up, 32, { rot: Math.sin(t / 200) * 0.2 });
      if (has('copofestival') && live && Math.floor(t / 2600) % 2) floaters(t, ['🪙', '🎶'], 3, RUN_GROUND - 40, 1000);
      if (has('cordaobloco') && live && Math.floor(t / 2600) % 2) floaters(t, ['🪙', '🎊'], 3, RUN_GROUND - 40, 1000);
    } else if (id === 42 || id === 52 || id === 54) { // 50, 24 Horas de Kart; 60, patins race (same code, no night): kerbs fly by, night falls, pit crew, slipstream and spins
      var kk = L.STAGES[id].kart.night, kc = (r.clock || 0) % kk.cycle, dark = kc >= kk.cycle - kk.dark, dIn = dark ? Math.min(1, (kc - (kk.cycle - kk.dark) + 1) / 3) : 0, tX2 = r.stun ? 900 : heroX + 80 + r.gap * 11;
      var spd = moving && !r.stun ? 1 : 0.2; cx.save(); for (var zb = 0; zb < (id === 54 ? 0 : 20); zb++) { cx.fillStyle = zb % 2 ? '#E24B4A' : '#fff'; cx.fillRect(((zb * 60 - t * 0.9 * spd) % 1200 + 1200) % 1200 - 60, RUN_GROUND + 6, 60, 12); } cx.restore();
      if (dark) {
        cx.save(); cx.fillStyle = 'rgba(8,12,45,' + 0.55 * dIn + ')'; cx.fillRect(0, 0, W, H); cx.globalCompositeOperation = 'lighter';
        var beam = function (x, w) { var g2 = cx.createLinearGradient(x, 0, x + w, 0); g2.addColorStop(0, 'rgba(255,240,170,' + 0.45 * dIn + ')'); g2.addColorStop(1, 'rgba(255,240,170,0)'); cx.fillStyle = g2; cx.beginPath(); cx.moveTo(x, RUN_GROUND - 50); cx.lineTo(x + w, RUN_GROUND - 110); cx.lineTo(x + w, RUN_GROUND + 20); cx.closePath(); cx.fill(); };
        if (live) { beam(heroX + 60, has('farolmilha') ? 320 : 200); if (tX2 < W) beam(tX2 + 60, 180); }
        cx.restore(); cx.save(); cx.font = '26px system-ui'; for (var st2 = 0; st2 < 6; st2++) { cx.globalAlpha = dIn * (0.5 + 0.5 * Math.sin(t / 400 + st2)); cx.fillText('✦', (st2 * 131 + 40) % W, 160 + (st2 * 37) % 60); } cx.restore();
      }
      if (live && r.gap > 0 && r.gap < L.STAGES[id].kart.vacuo.near) { cx.save(); cx.strokeStyle = 'rgba(255,255,255,.7)'; cx.lineWidth = 3; for (var vl = 0; vl < 6; vl++) { var vy = RUN_GROUND - 30 - vl * 18, vx = tX2 - 70 - ((t * 0.8 + vl * 40) % 120); cx.beginPath(); cx.moveTo(vx, vy); cx.lineTo(vx - 50, vy); cx.stroke(); } cx.restore(); }
      var bx2 = f3Since('box'); if (bx2 < 1800) f3Extra('mecanico', heroX - 60 + bx2 / 30, RUN_GROUND + 12, 140, { rot: Math.sin(t / 50) * 0.08 });
      if (live) {
        if (f3Since('rodHer') < 1100) { hero({ n: p + 'b', o: { sx: Math.cos(f3Since('rodHer') / 1100 * 12.57), rot: Math.sin(t / 40) * 0.06 } }); floaters(t, ['💨'], 3, RUN_GROUND - 20, 600); }
        if (f3Since('rodHim') < 1100) thief({ n: p + 'ta', o: { sx: Math.cos(f3Since('rodHim') / 1100 * 12.57), rot: Math.sin(t / 40) * 0.06 } });
      }
      if (back) { hero({ n: p + 'a', o: { up: bob } }); floaters(t, ['🏁', '🏆', '✨'], 6, RUN_GROUND - 40, 1400); }
      if (has('kartoficial') && !back) f3Item('kartoficial', W - 210, RUN_GROUND + 4, 70, { alpha: 0.95 });
      if (has('macacaopiloto') && live) floaters(t, ['🪙'], 2, RUN_GROUND - 40, 1100);
    } else if (id === 34) {
      var jam = f3Since('hail') < 5200 && !back;
      cx.save(); cx.strokeStyle = 'rgba(190,210,235,.55)'; cx.lineWidth = 2; for (var g = 0; g < 40; g++) { var gx = (g * 97 + t * 0.12) % W, gy = 145 + (g * 61 + t * 0.55) % (H - 170); cx.beginPath(); cx.moveTo(gx, gy); cx.lineTo(gx - 5, gy + 16); cx.stroke(); } cx.restore();
      if (jam) { cx.save(); cx.font = '60px system-ui'; cx.textAlign = 'center'; for (var m = 0; m < 2; m++) cx.fillText('🏍️', W + 80 - ((t / 1.6 + m * 520) % (W + 500)), RUN_GROUND - 56 - m * 20); cx.restore(); falling(t, ['🪞', '📦'], 5); }
      if (live) {
        if (f3Since('pedHer') < 1000) hero({ n: p + 'b', o: { rot: Math.sin(t / 45) * 0.1 } });
        else if (jam) hero({ n: p + 'a', o: { up: bob * 0.5 } });
        if (f3Since('pedHim') < 1000) thief({ n: p + 'ta', o: { rot: Math.sin(t / 40) * 0.18 } });
      }
      if (has('helicoptero')) f3Item('helicoptero', (t / 5) % (W + 500) - 250, 262 + Math.sin(t / 300) * 6, 80, {});
      if (has('capacete_rosa') && jam && live) f3Item('capacete_rosa', heroX + 8, RUN_GROUND - 208 - up, 44, {});
      if (has('banana') && live) f3Item('banana', heroX + 120 + Math.sin(t / 500) * 10, RUN_GROUND + 8, 24, {});
    } else {
      var push = f3Since('wave') < 2000 ? 1 - f3Since('wave') / 2000 : 0;
      if (id !== 36) cx.save(); if (id !== 36) for (var l = 0; l < 14; l++) { cx.fillStyle = Math.floor(t / 500 + l) % 3 ? '#FAC775' : '#fff'; cx.beginPath(); cx.arc(30 + l * 52, 196 + Math.sin(l) * 7, 5, 0, 6.3); cx.fill(); } if (id !== 36) cx.restore(); // the Vila's string lights; not on the Minhocão
      if (r.aud >= 70) floaters(t, ['🔥', '📸', '✨'], 7, RUN_GROUND - 80, 1100);
      if (push) for (var q = 0; q < 5; q++) f3Extra(q % 2 ? 'influencer' : 'turistalanche', W + 60 + q * 90 - (1 - push) * (W + 500), RUN_GROUND - 40 + (q % 3) * 12, 108, { alpha: Math.min(1, push * 2) * 0.85 });
      if (live) {
        if (f3Since('balHer') < 1300) hero({ n: p + 'b', o: { rot: -0.16 * Math.sin(f3Since('balHer') / 130) } });
        else if (push) hero({ n: p + 'a', o: { rot: Math.sin(t / 100) * 0.04 } });
        if (f3Since('balHim') < 1300) thief({ n: p + 'ta', o: { rot: 0.26 * Math.sin(f3Since('balHim') / 150), up: 8 } });
      }
      if (has('hostessparticular')) f3Item('hostessparticular', heroX - 122, RUN_GROUND + 4, 128, {});
      if (has('pulseiravip') && live) f3Item('pulseiravip', heroX + 46, RUN_GROUND - 150 - up, 28, { rot: Math.sin(t / 200) * 0.3 });
      if (has('saltofirme') && live) f3Item('saltofirme', heroX + 6, RUN_GROUND + 10, 28, {});
      if (has('tuktuk')) f3Item('tuktuk', heroX - 150, RUN_GROUND + 6, 120, { up: 0, rot: moving ? Math.sin(t / 90) * 0.02 : 0 });
      if (has('campainha') && live) f3Item('campainha', heroX + 52, RUN_GROUND - 120 - up, 26, { rot: f3Since('bike') < 700 ? Math.sin(t / 25) * 0.3 : 0 });
      if (has('joelhopatins') && live) f3Item('joelhopatins', heroX + 14, RUN_GROUND - 70 - up, 26, {});
      if (id === 45 && f3Since('caio') < 1600 && live) f3Extra('caio', Math.min(W - 60, heroX + 80 + r.gap * 11 + 70), RUN_GROUND + 12, 150, { rot: Math.sin(t / 60) * 0.05, sx: -1 });
      if (id === 45) floaters(t, ['🏮', '🪭'], 5, 330, 4200);
      if (id === 55 && f3Since('hail') < 4500) floaters(t, ['🥏', '⚽', '🏐'], 6, 330, 700);
      if (id === 67 && f3Since('hail') < 4500) floaters(t, ['🎊', '🎉', '✨'], 6, 330, 700);
      if (id === 67) floaters(t, ['🎆', '✨'], 3, 300, 2800);
      if (has('chapeuvirada') && live) f3Item('chapeuvirada', heroX + 10, RUN_GROUND - 214 - up, 32, {});
      if (has('tacadourada') && live && Math.floor(t / 2600) % 2) floaters(t, ['🪙', '🥂'], 3, RUN_GROUND - 40, 1000);
      if (has('varandavirada')) f3Item('varandavirada', heroX - 160, RUN_GROUND + 6, 110, { rot: moving ? Math.sin(t / 90) * 0.02 : 0 });
      if (id === 56 && live) floaters(t, ['☁️', '🌫️'], 4, 300, 2600);
      if (has('barracafeira')) f3Item('barracafeira', heroX - 150, RUN_GROUND + 6, 118, {});
      if (has('lequeseda') && live) f3Item('lequeseda', heroX + 46, RUN_GROUND - 160 - up, 30, { rot: Math.sin(t / 120) * 0.3 });
      if (has('gatosorte') && live) f3Item('gatosorte', heroX + 18, RUN_GROUND - 252 + Math.sin(t / 240) * 6, 34, { rot: Math.sin(t / 300) * 0.15 });
      if (id === 36 && f3Since('bike') < 1400) f3Extra('patinador', W - 90 - f3Since('bike') / 3, RUN_GROUND + 10, 120, { rot: -0.1 }); // a rider crossing the elevado
    }
  }
  function drawF3(t, heroX, thiefX, boss) {
    var r = S.run, id = r.stage, p = 'f3-' + F3_SET[id] + '-', back = r.phase === 'return', moving = t > 0;
    var step = Math.floor(t / 150) % 2, bob = moving ? Math.abs(Math.sin(t / 95)) * 10 : 0;
    var hero = { n: p + (step ? 'r2' : 'r1'), o: { up: bob } }, thief = { n: p + 'tr', o: { up: moving ? Math.abs(Math.sin((t + 60) / 95)) * 10 : 0, rot: moving ? (step ? 0.04 : -0.04) : 0 } };
    var bossImg = boss ? IMG[r.chaser + '-bolsa'] : null, bossO = { up: thief.o.up, rot: thief.o.rot };
    if (id === 21) {
      var op = L.STAGES[21].opera, quiet = !back && !r.stun && L.operaQuiet(S);
      if (quiet) { // the orchestra stops: lights down, curtains in, everybody a statue
        var into = Math.min(1, ((r.clock || 0) % op.cycle - op.loud + 0.5) / 1.5);
        cx.fillStyle = 'rgba(20,14,60,' + (0.55 * into) + ')'; cx.fillRect(0, 0, W, H);
        f3Spot(heroX, 'rgba(255,240,190,.28)'); if (thiefX < W + 60) f3Spot(thiefX, 'rgba(255,190,190,.22)');
        for (var side = 0; side < 2; side++) { var cw = 58 * into; cx.fillStyle = '#8E1B2C'; cx.fillRect(side ? W - cw : 0, 140, cw, H - 140); cx.fillStyle = 'rgba(0,0,0,.25)'; for (var f = 12; f < cw; f += 20) cx.fillRect(side ? W - cw + f : f, 140, 5, H - 140); }
        var loud = f3Since('shhHer') < 900, tip = Math.sin(t / 260);
        hero = { n: p + (Math.floor((r.clock || 0) / 2) % 2 ? 'b' : 'a'), o: { rot: loud ? Math.sin(t / 30) * 0.12 : tip * 0.025, up: loud ? 6 : 2 + tip * 2 } };
        thief = { n: p + 'ta', o: { rot: f3Since('shhHim') < 900 ? Math.sin(t / 30) * 0.14 : Math.sin(t / 310) * 0.03 } }; bossO = { rot: thief.o.rot };
        f3Extra('senhora', 84, RUN_GROUND + 14, 150 * into + 1, { rot: loud ? Math.sin(t / 45) * 0.08 : 0 });
        cx.save(); cx.font = '900 34px system-ui'; cx.textAlign = 'center'; cx.fillStyle = '#fff'; cx.globalAlpha = 0.5 + 0.4 * Math.sin(t / 200); cx.fillText('shhh…', 110, RUN_GROUND - 148); cx.restore();
      } else { // loud: the conductor waves and the notes fly
        f3Extra('maestro', 78, RUN_GROUND + 12, 140, { rot: Math.sin(t / 140) * 0.14 });
        cx.save(); cx.font = '34px system-ui'; cx.textAlign = 'center';
        for (var n = 0; n < 8; n++) { var u = (t / 1700 + n / 8) % 1; cx.globalAlpha = 1 - u; cx.fillStyle = ['#FAC775', '#fff', '#F4C0D1', '#B5D4F4'][n % 4]; cx.fillText(n % 2 ? '♪' : '♫', 110 + u * 560 + Math.sin(u * 14 + n) * 18, RUN_GROUND - 80 - u * 230 - (n % 3) * 22); }
        cx.restore();
      }
    } else if (id === 22) {
      var combo = r.beat || 0, beat = Math.floor(t / 330) % 2, pulse = moving ? 1 - (t % 330) / 330 : 0;
      cx.save(); cx.globalCompositeOperation = 'lighter';
      for (var s = 0; s < 3; s++) { var sx = 180 + s * 260 + Math.sin(t / 900 + s * 2) * 120; cx.fillStyle = ['rgba(255,60,160,.10)', 'rgba(255,220,60,.10)', 'rgba(60,200,255,.10)'][s]; cx.beginPath(); cx.moveTo(110 + s * 300, 140); cx.lineTo(sx - 60, RUN_GROUND); cx.lineTo(sx + 60, RUN_GROUND); cx.closePath(); cx.fill(); }
      cx.restore();
      for (var b = 0; b < 2; b++) { var bx = W + 90 - ((t / 14 + b * 520) % (W + 220)), spin = Math.cos(t / 230 + b * 2); f3Extra('baiana', bx, RUN_GROUND - 62, 128, { sx: Math.abs(spin) < 0.25 ? 0.25 : spin, alpha: 0.95 }); }
      cx.save(); cx.strokeStyle = 'rgba(255,255,255,' + pulse * 0.9 + ')'; cx.lineWidth = 4; cx.beginPath(); cx.arc(72, RUN_GROUND - 40, 30 + (1 - pulse) * 46, 0, 6.3); cx.stroke(); cx.restore();
      f3Extra('surdo', 70, RUN_GROUND + 14, 142 + pulse * 10, { rot: beat ? 0.06 : -0.06 });
      if (back) { hero = { n: p + (beat ? 'a' : 'b'), o: { up: bob } }; }
      else if (combo >= 4 && Math.floor(t / 1320) % 2) hero = { n: p + (beat ? 'a' : 'b'), o: { up: pulse * 14 } }; // on the beat she runs and sambas
      else if (f3Since('miss') < 800) hero.o.rot = Math.sin(t / 40) * 0.16;
      if (!back && Math.floor(t / 1900) % 3 === 2) { thief = { n: p + 'ta', o: { up: pulse * 12 } }; bossO = { up: pulse * 14, rot: beat ? 0.1 : -0.1 }; }
      if (combo >= 7 && !back) { cx.save(); cx.font = '30px system-ui'; for (var g = 0; g < 7; g++) { var gu = (t / 700 + g / 7) % 1; cx.globalAlpha = 1 - gu; cx.fillText(combo >= 10 ? '✨' : '⭐', heroX - 60 - gu * 150, RUN_GROUND - 40 - ((g * 47) % 150)); } cx.restore(); }
      var cols = ['#F0476E', '#FAC775', '#4FC3F7', '#97C459', '#AFA9EC'];
      for (var c = 0, cn = 30 + combo * 6; c < cn; c++) { var qx = (c * 131 + t * (0.02 + (c % 5) * 0.006)) % W, qy = 140 + (c * 89 + t * (0.07 + (c % 4) * 0.02)) % (H - 150); cx.save(); cx.translate(qx, qy); cx.rotate(t / 200 + c); cx.fillStyle = cols[c % 5]; cx.fillRect(-4, -2, 8, 4); cx.restore(); }
    } else if (id === 24) {
      var hl = f3Since('hail'), raining = hl < 5200 && !back, bkc = ['#B3261E', '#2F5DA8', '#3E8E41', '#8A5A1E'];
      f3Extra('bibliotecaria', 74, RUN_GROUND + 12, 150, { rot: raining ? Math.sin(t / 60) * 0.05 : 0 });
      f3Extra('estudante', W - 96, RUN_GROUND + 10, 112, { rot: Math.sin(t / 700) * 0.02 });
      cx.save(); cx.font = '900 26px system-ui'; cx.textAlign = 'center'; cx.fillStyle = '#fff'; cx.globalAlpha = 0.55 + 0.35 * Math.sin(t / 240); cx.fillText(raining ? 'SHHH!' : 'shhh…', 100, RUN_GROUND - 148); cx.restore();
      if (raining) {
        for (var bk = 0; bk < 14; bk++) { var bu = ((t / 900) + bk * 0.173) % 1, bxx = (bk * 83 + 60) % (W - 40) + 20, byy = 130 + bu * (RUN_GROUND - 120); cx.save(); cx.translate(bxx, byy); cx.rotate(bu * 7 + bk); cx.fillStyle = bkc[bk % 4]; cx.fillRect(-14, -10, 28, 20); cx.fillStyle = '#F3E7C4'; cx.fillRect(-12, 6, 24, 4); cx.fillStyle = '#E8C060'; cx.fillRect(-14, -3, 28, 3); cx.restore(); }
      }
      if (raining) { // books that hit the floor bounce and lie there for a moment
        for (var bf = 0; bf < 5; bf++) { var bfu = ((t / 700) + bf * 0.2) % 1, bfy = RUN_GROUND + 6 - Math.abs(Math.sin(bfu * Math.PI * 2)) * 26 * (1 - bfu); cx.save(); cx.translate((bf * 151 + 90) % (W - 80) + 40, bfy); cx.rotate(bf + bfu * 3); cx.fillStyle = bkc[bf % 4]; cx.fillRect(-14, -9, 28, 18); cx.fillStyle = '#E8C060'; cx.fillRect(-14, -3, 28, 3); cx.restore(); }
      }
      if (L.has(S, 'carrinholivros') && !back) f3Item('carrinholivros', heroX - 118, RUN_GROUND + 4, 74, { rot: moving ? Math.sin(t / 90) * 0.04 : 0, up: 0 }); // the book cart rolls behind her
      if (L.has(S, 'cartaoleitor') && !back && Math.floor(t / 2600) % 2) { f3Item('cartaoleitor', heroX + 14, RUN_GROUND - 258 + Math.sin(t / 260) * 6, 38, { rot: Math.sin(t / 400) * 0.2 }); } // golden reader card floats along
      if (!back && !r.stun) {
        if (L.has(S, 'capacetelivro') && (raining || f3Since('pedHer') < 1000)) f3Item('capacetelivro', heroX + 8, RUN_GROUND - 214 - (hero.o.up || 0), 44, { rot: Math.sin(t / 50) * (f3Since('pedHer') < 1000 ? 0.12 : 0.02) }); // helmet of books on her head
        if (f3Since('pedHer') < 1000) hero = { n: p + 'b', o: { rot: Math.sin(t / 50) * 0.06 } };
        else if (raining) hero = { n: p + 'a', o: { up: bob * 0.4 } }; // book over the head
        if (f3Since('pedHim') < 1000) { thief = { n: p + 'ta', o: { rot: Math.sin(t / 45) * 0.08 } }; bossO = thief.o; }
      }
    } else if (id === 25) {
      var wv5 = f3Since('wave'), sg5 = wv5 < 1800 ? 1 - wv5 / 1800 : 0, left5 = L.STAGES[25].ondas.cycle - (r.clock || 0) % L.STAGES[25].ondas.cycle;
      cx.save(); cx.strokeStyle = '#555'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(0, 150); cx.lineTo(W, 124); cx.stroke(); cx.restore();
      var cab = (t / 9) % (W + 360) - 180; // the cable car crosses the cable
      cx.save(); cx.strokeStyle = '#444'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(cab, 150 - (cab / W) * 26 - 8); cx.lineTo(cab, 150 - (cab / W) * 26 + 6); cx.stroke(); cx.restore();
      f3Item('cabinevip', cab, 150 - (cab / W) * 26 + 56, 64, { rot: Math.sin(t / 700) * 0.05 + (sg5 ? Math.sin(t / 60) * 0.1 * sg5 : 0) });
      f3Extra('sagui', W - ((t / 6) % (W + 200)) + 40, 170 + Math.sin(t / 150) * 8, 54, { rot: Math.sin(t / 120) * 0.12, sx: -1 });
      if (sg5) { f3Extra('turistavento', W - 90 - (1 - sg5) * 260, RUN_GROUND - 40 - Math.sin(sg5 * Math.PI) * 150, 150 * (0.8 + sg5 * 0.2), { rot: Math.sin(t / 90) * 0.3, alpha: sg5 > 0.15 ? 1 : sg5 / 0.15 }); cx.save(); cx.strokeStyle = 'rgba(255,255,255,.75)'; cx.lineWidth = 3; for (var wl = 0; wl < 18; wl++) { var wy = 160 + (wl * 37) % 260, wx = ((wl * 197 + t * 1.6) % (W + 200)) - 100; cx.beginPath(); cx.moveTo(wx, wy); cx.lineTo(wx - 70 - sg5 * 60, wy + 4); cx.stroke(); } cx.restore(); }
      if (!back && !r.stun) {
        if (L.has(S, 'chapeuamarrado')) f3Item('chapeuamarrado', heroX + 6, RUN_GROUND - 218 - (hero.o.up || 0), 30, { rot: sg5 ? Math.sin(t / 70) * 0.25 : 0 }); // tied hat stays on in the gale
        else if (sg5) f3Item('chapeuamarrado', 120 + (1 - sg5) * 560, RUN_GROUND - 170 - Math.sin(sg5 * Math.PI) * 120, 34, { rot: t / 120 }); // hers flies away
        if (L.has(S, 'luvaescalada') && sg5) f3Item('luvaescalada', heroX + 34, RUN_GROUND - 120, 26, { rot: 0.4 });
        if (f3Since('balHer') < 1300) hero = { n: p + 'a', o: { rot: -0.18 * Math.sin(f3Since('balHer') / 130) } };
        else if (left5 <= 2 || sg5) hero = { n: p + 'b', o: { rot: Math.sin(t / 120) * 0.04 } };
        if (f3Since('balHim') < 1300) { thief = { n: p + 'ta', o: { rot: 0.28 * Math.sin(f3Since('balHim') / 150), up: 8 } }; bossO = thief.o; }
      }
    } else if (id === 26) {
      var cb = r.beat || 0, bt = Math.floor(t / 330) % 2, pl = moving ? 1 - (t % 330) / 330 : 0;
      cx.save(); for (var fl = 0; fl < 12; fl++) { cx.fillStyle = ['#F0476E', '#FAC775', '#4FC3F7', '#97C459'][fl % 4]; var fx = fl * 70 + 20; cx.beginPath(); cx.moveTo(fx, 136 + Math.sin(fl) * 4); cx.lineTo(fx + 30, 136 + Math.sin(fl + 1) * 4); cx.lineTo(fx + 15, 168); cx.closePath(); cx.fill(); } cx.restore();
      f3Extra('forrozeiros', W - 110, RUN_GROUND + 12, 150, { rot: bt ? 0.04 : -0.04 });
      f3Extra('sanfoneiro', 86, RUN_GROUND + 14, 140 + pl * 8, { rot: bt ? 0.05 : -0.05 });
      cx.save(); cx.strokeStyle = 'rgba(255,255,255,' + pl * 0.9 + ')'; cx.lineWidth = 4; cx.beginPath(); cx.arc(86, RUN_GROUND - 40, 30 + (1 - pl) * 46, 0, 6.3); cx.stroke(); cx.restore();
      if (L.has(S, 'trianguloforro') && !back) { var dn = bt ? 1 : 0; f3Item('trianguloforro', heroX + 44, RUN_GROUND - 120 - pl * 8, 40, { rot: bt ? 0.2 : -0.2 }); cx.save(); cx.strokeStyle = 'rgba(255,255,255,' + pl * 0.8 * dn + ')'; cx.lineWidth = 2; cx.beginPath(); cx.arc(heroX + 44, RUN_GROUND - 140, 14 + (1 - pl) * 24, 0, 6.3); cx.stroke(); cx.restore(); }
      if (L.has(S, 'chapeucouro') && !back) f3Item('chapeucouro', heroX + 6, RUN_GROUND - 214 - pl * 6, 30, { rot: bt ? 0.05 : -0.05 });
      if (L.has(S, 'trioforro')) { f3Item('trioforro', W / 2 + 40, RUN_GROUND + 6, 78, { rot: bt ? 0.03 : -0.03, alpha: 0.9 }); for (var nt = 0; nt < 3; nt++) { var nu = (t / 900 + nt / 3) % 1; cx.save(); cx.globalAlpha = 1 - nu; cx.font = '26px system-ui'; cx.fillText('♪', W / 2 + 20 + nt * 30, RUN_GROUND - 80 - nu * 90); cx.restore(); } }
      if (back) hero = { n: p + (bt ? 'a' : 'b'), o: { up: bob } };
      else if (cb >= 4 && Math.floor(t / 1320) % 2) hero = { n: p + (bt ? 'a' : 'b'), o: { up: pl * 14 } };
      else if (f3Since('miss') < 800) hero.o.rot = Math.sin(t / 40) * 0.16;
      if (!back && Math.floor(t / 1900) % 3 === 2) { thief = { n: p + 'ta', o: { up: pl * 12 } }; bossO = { up: pl * 14, rot: bt ? 0.1 : -0.1 }; }
      if (cb >= 7 && !back) { cx.save(); cx.font = '30px system-ui'; for (var g6 = 0; g6 < 7; g6++) { var gu6 = (t / 700 + g6 / 7) % 1; cx.globalAlpha = 1 - gu6; cx.fillText(cb >= 10 ? '✨' : '🎶', heroX - 60 - gu6 * 150, RUN_GROUND - 40 - ((g6 * 47) % 150)); } cx.restore(); }
    } else if (id === 27) {
      var op7 = L.STAGES[27].opera, fog = !back && !r.stun && L.operaQuiet(S), into7 = fog ? Math.min(1, ((r.clock || 0) % op7.cycle - op7.loud + 0.5) / 1.5) : 0;
      f3Extra('maquinista', 76, RUN_GROUND + 12, 130, { rot: Math.sin(t / 400) * 0.03 });
      if (fog) {
        var gr = cx.createLinearGradient(0, 140, 0, H); gr.addColorStop(0, 'rgba(210,225,235,' + 0.55 * into7 + ')'); gr.addColorStop(1, 'rgba(235,240,245,' + 0.8 * into7 + ')'); cx.fillStyle = gr; cx.fillRect(0, 140, W, H - 140);
        for (var fg = 0; fg < 7; fg++) { cx.fillStyle = 'rgba(245,248,250,' + 0.22 * into7 + ')'; cx.beginPath(); cx.ellipse(((fg * 190 + t * 0.03) % (W + 300)) - 100, 240 + (fg % 3) * 70, 150, 38, 0, 0, 6.3); cx.fill(); }
        f3Extra('guia', W - 86, RUN_GROUND + 12, 150 * into7 + 1, { rot: Math.sin(t / 300) * 0.04 });
        var lo = f3Since('shhHer') < 900, tip7 = Math.sin(t / 260);
        hero = { n: p + (lo ? 'b' : 'a'), o: { rot: lo ? Math.sin(t / 30) * 0.12 : tip7 * 0.025, up: lo ? 6 : 2 + tip7 * 2 } };
        thief = { n: p + 'ta', o: { rot: f3Since('shhHim') < 900 ? Math.sin(t / 30) * 0.14 : Math.sin(t / 310) * 0.03 } }; bossO = { rot: thief.o.rot };
        cx.save(); var lg = cx.createRadialGradient(heroX + 40, RUN_GROUND - 150, 6, heroX + 40, RUN_GROUND - 150, 150); lg.addColorStop(0, 'rgba(255,230,140,' + 0.5 * into7 + ')'); lg.addColorStop(1, 'rgba(255,230,140,0)'); cx.fillStyle = lg; cx.fillRect(heroX - 120, RUN_GROUND - 320, 320, 320); cx.restore();
        if (L.has(S, 'lanterna')) { cx.save(); cx.globalCompositeOperation = 'lighter'; var lg2 = cx.createRadialGradient(heroX + 40, RUN_GROUND - 150, 10, heroX + 40, RUN_GROUND - 150, 230); lg2.addColorStop(0, 'rgba(255,220,120,' + 0.45 * into7 + ')'); lg2.addColorStop(1, 'rgba(255,220,120,0)'); cx.fillStyle = lg2; cx.fillRect(0, 140, W, H - 140); cx.restore(); }
        if (L.has(S, 'botatrilha') && f3Since('shhHer') < 900) f3Item('botatrilha', heroX + 10, RUN_GROUND - 6, 30, { rot: Math.sin(t / 60) * 0.3 }); // the boot grips: sparks instead of a fall
      } else {
        f3Extra('guia', W - 86, RUN_GROUND + 12, 150, { rot: Math.sin(t / 500) * 0.03 });
        var tx = (t / 7) % (W + 520) - 260; f3Item('trempanoramico', tx, 262, 92, { alpha: 0.95 }); // the panoramic train passes below the Cristo
        if (!back) { cx.save(); cx.globalAlpha = 0.18 + 0.1 * Math.sin(t / 500); cx.fillStyle = '#FFF2B0'; cx.beginPath(); cx.moveTo(W / 2 - 14, 150); cx.lineTo(W / 2 + 14, 150); cx.lineTo(W / 2 + 150, RUN_GROUND); cx.lineTo(W / 2 - 150, RUN_GROUND); cx.closePath(); cx.fill(); cx.restore(); }
      }
    } else if (id === 28) { // 25 de Março: the flash sale throws bags, boxes and people's elbows around
      var hl8 = f3Since('hail'), sale = hl8 < 5200 && !back;
      f3Extra('locutor', 76, RUN_GROUND + 12, 150, { rot: sale ? Math.sin(t / 55) * 0.1 : Math.sin(t / 600) * 0.03 });
      f3Extra('sacoleira', W - 90, RUN_GROUND + 10, 140 + (sale ? Math.abs(Math.sin(t / 110)) * 8 : 0), { rot: Math.sin(t / 300) * 0.04 });
      cx.save(); cx.textAlign = 'center';
      if (sale) {
        cx.font = '30px system-ui'; for (var q8 = 0; q8 < 12; q8++) { var u8 = ((t / 1000) + q8 * 0.157) % 1; cx.save(); cx.translate((q8 * 97 + 70) % (W - 60) + 30, 160 + u8 * (RUN_GROUND - 150)); cx.rotate(u8 * 5 + q8); cx.fillText(['🛍️', '🧸', '☂️', '🧦', '🕶️', '🎈'][q8 % 6], 0, 0); cx.restore(); }
        cx.font = '900 24px system-ui'; cx.fillStyle = '#FFF2B0'; cx.strokeStyle = '#2C2C2A'; cx.lineWidth = 4; var sh8 = '3 POR 10!'; cx.strokeText(sh8, 128, RUN_GROUND - 168 - Math.abs(Math.sin(t / 130)) * 8); cx.fillText(sh8, 128, RUN_GROUND - 168 - Math.abs(Math.sin(t / 130)) * 8);
      } else { cx.font = '24px system-ui'; for (var b8 = 0; b8 < 4; b8++) { var v8 = (t / 4200 + b8 / 4) % 1; cx.globalAlpha = 1 - v8; cx.fillText('🎈', 150 + b8 * 190 + Math.sin(v8 * 8) * 14, 330 - v8 * 170); } }
      cx.restore();
      if (L.has(S, 'sacoleiro')) f3Item('sacoleiro', heroX - 125, RUN_GROUND + 4, 120, { rot: moving ? Math.sin(t / 90) * 0.05 : 0 });
      if (!back && !r.stun) {
        if (f3Since('pedHer') < 1000) hero = { n: p + 'b', o: { rot: Math.sin(t / 45) * 0.1 } };
        else if (sale && L.has(S, 'sacolaoxxl')) f3Item('sacolaoxxl', heroX + 4, RUN_GROUND - 196 - (hero.o.up || 0), 56, { rot: Math.sin(t / 150) * 0.08 }); // the bag works as a shield
        if (f3Since('pedHim') < 1000) { thief = { n: p + 'ta', o: { rot: Math.sin(t / 40) * 0.18 } }; bossO = thief.o; }
        if (L.has(S, 'megafonepromo') && Math.floor(t / 2400) % 2) f3Item('megafonepromo', heroX + 56, RUN_GROUND - 150 - (hero.o.up || 0), 34, { rot: -0.2 + Math.sin(t / 80) * 0.08 });
      } else if (back) hero = { n: p + (Math.floor(t / 700) % 3 ? 'r1' : 'a'), o: { up: bob } };
    } else if (id === 29) { // Sé: every train opens its doors and a wave of people sweeps the platform
      var cy9 = L.STAGES[29].ondas.cycle, wv9 = f3Since('wave'), su9 = wv9 < 2000 ? 1 - wv9 / 2000 : 0, left9 = cy9 - (r.clock || 0) % cy9;
      var trem = L.has(S, 'vagaovip'); if (trem) f3Item('vagaovip', (t / 4) % (W + 900) - 450, 258, 74, { alpha: 0.96 });
      f3Extra('apressado', 74, RUN_GROUND + 12, 138, { rot: Math.sin(t / 90) * 0.05 });
      f3Extra('guardachuvas', W - 84, RUN_GROUND + 12, 146, { rot: Math.sin(t / 520) * 0.04 });
      if (su9) { // the crowd comes through, back and front
        cx.save(); cx.globalAlpha = Math.min(1, su9 * 2) * 0.92; var go = (1 - su9) * (W + 500);
        for (var m9 = 0; m9 < 6; m9++) { var mx = W + 60 + m9 * 80 - go; f3Extra(m9 % 2 ? 'apressado' : 'sacoleira', mx, RUN_GROUND - 40 + (m9 % 3) * 12 - Math.abs(Math.sin(t / 80 + m9)) * 8, 108, { sx: -1, alpha: 0.85 * Math.min(1, su9 * 2) }); }
        cx.restore();
      }
      if (!back && !r.stun) {
        if (f3Since('balHer') < 1300) hero = { n: p + 'b', o: { rot: -0.16 * Math.sin(f3Since('balHer') / 130) } };
        else if (left9 <= 2 || su9) { hero = { n: p + 'a', o: { rot: Math.sin(t / 100) * 0.04 } }; if (L.has(S, 'cotoveleira')) f3Item('cotoveleira', heroX + 40, RUN_GROUND - 118, 30, { rot: 0.3 }); }
        if (f3Since('balHim') < 1300) { thief = { n: p + 'ta', o: { rot: 0.26 * Math.sin(f3Since('balHim') / 150), up: 8 } }; bossO = thief.o; }
        if (L.has(S, 'bilheteouro') && Math.floor(t / 2600) % 2) f3Item('bilheteouro', heroX + 18, RUN_GROUND - 256 + Math.sin(t / 240) * 6, 34, { rot: Math.sin(t / 380) * 0.2 });
      }
      if (left9 <= 2 && !back) { cx.save(); cx.globalAlpha = 0.5 + 0.5 * Math.sin(t / 90); cx.font = '900 26px system-ui'; cx.textAlign = 'center'; cx.fillStyle = '#fff'; cx.strokeStyle = '#2C2C2A'; cx.lineWidth = 4; cx.strokeText('PIIII!', W / 2, 232); cx.fillText('PIIII!', W / 2, 232); cx.restore(); }
    } else if (id >= 30) { drawSP(t, id, p, r, heroX, back, moving, bob, function (h) { if (h) hero = h; return hero; }, function (th) { if (th) { thief = th; bossO = th.o; } return thief; });
    } else {
      var wv = f3Since('wave'), surge = wv < 1600 ? 1 - wv / 1600 : 0, left = L.STAGES[23].ondas.cycle - (r.clock || 0) % L.STAGES[23].ondas.cycle;
      for (var gv = 0; gv < 3; gv++) { var gx = (t / (9 + gv * 3) + gv * 340) % (W + 200) - 100; f3Extra('gaivota', gx, 232 + gv * 26 + Math.sin(t / 260 + gv) * 14, 44 - gv * 6, { rot: Math.sin(t / 180 + gv) * 0.1 }); }
      if (surge) { f3Extra('onda', 130, RUN_GROUND + 120 - Math.sin(surge * Math.PI) * 230, 200, {}); f3Extra('onda', W - 120, RUN_GROUND + 140 - Math.sin(surge * Math.PI) * 200, 170, { sx: -1 }); }
      if (!back && !r.stun) {
        if (f3Since('balHer') < 1300) hero = { n: p + 'a', o: { rot: -0.16 * Math.sin(f3Since('balHer') / 130) } };
        else if (left <= 2 || surge) hero = { n: p + 'b', o: { rot: Math.sin(t / 120) * 0.04 } }; // she braces for the wave
        if (f3Since('balHim') < 1300) { thief = { n: p + 'ta', o: { rot: 0.28 * Math.sin(f3Since('balHim') / 150), up: 8 } }; bossO = thief.o; }
      }
      if (surge) { cx.fillStyle = 'rgba(190,230,255,.9)'; for (var d = 0; d < 36; d++) { var du = 1 - surge, dx = (d * 71) % W + Math.sin(d) * 40, dy = RUN_GROUND - Math.sin(du * Math.PI) * (60 + (d * 37) % 190); cx.beginPath(); cx.arc(dx, dy, 2 + d % 4, 0, 6.3); cx.fill(); } }
    }
    var lean = f3Tilt(t); cx.save(); if (lean) { cx.translate(W / 2, RUN_GROUND); cx.rotate(lean); cx.translate(-W / 2, -RUN_GROUND); } // the deck leans, the panel above stays level
    if (thiefX < W + 120 && !back) {
      if (bossImg) { var bh = 250, bw2 = bh * bossImg.width / bossImg.height; cx.save(); cx.translate(thiefX, RUN_GROUND - (bossO.up || 0)); cx.rotate(bossO.rot || 0); cx.drawImage(bossImg, -bw2 / 2, -bh, bw2, bh); cx.restore(); }
      else f3Draw(thief.n, thiefX, 222, thief.o);
    }
    if (back && (id === 42 || id === 52 || id === 54)) { f3Draw(p + 'ta', 150, 222, { rot: Math.sin(t / 400) * 0.03 }); f3Draw(hero.n, 380, 228, hero.o); } // 50: victory lap, Caio right behind
    else if (back) { hero.o.flip = true; f3Draw(hero.n, 330, 228, hero.o); } // the loose 👜 emoji was removed (owner, 2026-12-14)
    else f3Draw(hero.n, heroX, 228, hero.o);
    cx.restore();
  }
  // The ferry rocks: background and runners tilt together, harder right after a wave.
  function f3Tilt(t) {
    if (S.area !== 1 || S.run.stage !== 23 || !t) return 0;
    var wv = f3Since('wave'), surge = wv < 2200 ? 1 - wv / 2200 : 0;
    return Math.sin(t / 900) * 0.018 + surge * Math.sin(wv / 170) * 0.05;
  }

  function drawRun(t) {
    var r = S.run, c = L.CHASERS[r.chaser], heroX = 250, gz = !!L.stage(S).garcom;
    if (L.stage(S).karaoke) { drawKaraoke(t); return; }
    if (L.stage(S).train) { drawCorreTrem(t); return; }
    if (isGym()) { drawMaromba(t); return; }
    if (L.stage(S).shop) { drawSaara(t); return; }
    if (L.stage(S).geral) { drawGeral(t); return; }
    if (f3Ready(r.stage)) drawF3(t, heroX, r.stun > 0 ? 900 : heroX + 80 + r.gap * 11, !!c.boss);
    else if (r.phase === 'return') { // back to where it started (she now runs left)
      var rh = runHero(gz ? 'garcom' : 'bancaria'); drawPerson(rh.img, 330, 225, '#378ADD', t, true, rh.wear);
      if (!gz && !r.stage) drawPorteiro(520, t); // doormen only at the restaurant
    } else {
      var thiefX = r.stun > 0 ? 900 : heroX + 80 + r.gap * 11;
      // chasing: the thief has the bag, she is empty-handed (falls back to the old pictures if the new ones are missing)
      if (thiefX < W + 120) drawPerson(IMG[r.chaser + '-bolsa'] || IMG[r.chaser], thiefX, c.boss ? 250 : 220, c.boss ? '#FAC775' : '#5F5E5A', t + 40);
      var rc = runHero(gz ? 'garcom' : 'bancaria-sem-bolsa'); drawPerson(rc.img, heroX, 225, '#378ADD', t, false, rc.wear);
    }
    // progress: where it started to the end of the way
    var bw = 660, bx = (W - bw) / 2, by = 24;
    rect(bx - 14, by - 12, bw + 28, 124, 'rgba(255,255,255,.93)', 14);
    rect(bx, by, bw, 18, '#F1EFE8', 8);
    var prog = r.phase === 'return' ? (r.ret / L.RUN.returnSec) * Math.min(1, r.dist / L.RUN.length) : Math.min(1, r.dist / L.RUN.length);
    cx.fillStyle = '#1D9E75'; cx.fillRect(bx + 3, by + 3, Math.max(0, (bw - 6) * prog), 12);
    cx.fillStyle = '#2C2C2A'; cx.font = 'bold 27px system-ui'; cx.textAlign = 'left';
    var kt = !!L.stage(S).kart;
    cx.fillText(gz ? 'Boteco' : L.scene(r.stage).de, bx, by + 52); cx.textAlign = 'right'; cx.fillText(r.phase === 'return' ? (gz ? '← voltando com a conta paga' : kt ? 'volta de honra 🏁' : '← voltando com a bolsa') : (gz ? 'Fim da calçada' : L.scene(r.stage).fim) + ' · ' + Math.max(0, Math.round(L.RUN.length - r.dist)) + ' m', bx + bw, by + 52);
    cx.textAlign = 'center'; cx.font = 'bold 30px system-ui';
    var msg;
    if (r.stun > 0) msg = kt ? 'O Caio levou a volta... nova largada em ' + r.stun + 's' : 'Sumiu na multidão... nova tentativa em ' + r.stun + 's';
    else if (kt && r.phase !== 'return') msg = (c.boss ? 'CHEFE · ' : '') + c.name + (r.gap >= 0.5 ? ' ' + Math.round(r.gap) + ' m à frente!' : ' lado a lado!');
    else if (r.phase === 'return') msg = gz ? 'Voltando ao boteco com a conta paga!' : L.scene(r.stage).volta;
    else msg = (c.boss ? 'CHEFE · ' : '') + c.name + ' a ' + Math.round(r.gap) + (gz ? ' m sem pagar a conta!' : ' m com a bolsa!') + (S.sun > 0 ? ' ☀' : '');
    cx.fillText(msg, W / 2, by + 92, bw);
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
    cx.fillStyle = 'rgba(255,255,255,.85)'; rect(W / 2 - 200, 198, 400, 70, 'rgba(255,255,255,.92)', 14);
    cx.fillStyle = '#2C2C2A'; cx.font = 'bold 24px system-ui'; cx.textAlign = 'center';
    cx.fillText(S.pique <= 0 ? 'Sem pique: descansando na sombra' : 'Rolê pausado', W / 2, 241);
  }

  var lastFrame = performance.now();
  function frame(now) {
    var dt = now - lastFrame; lastFrame = now;
    anim.kick = Math.max(0, anim.kick - dt / 250);
    anim.hurt = Math.max(0, anim.hurt - dt / 300);
    anim.flash = Math.max(0, (anim.flash || 0) - dt / 450);
    anim.confete = Math.max(0, (anim.confete || 0) - dt / 1500);
    var shotBefore = anim.shot; anim.shot = Math.max(0, anim.shot - dt / 800);
    if (shotBefore > 0.5 && anim.shot <= 0.5 && !anim.shotMiss) anim.hurt = 1; // the ball reaches the enemy
    var t = now - t0;
    cx.clearRect(0, 0, W, H);
    if (S.area === 1 && S.hunting && S.pique > 0 && !S.run.stun) scrollX += dt * (S.run.phase === 'return' ? -0.35 : 0.35);
    if (scrollX < 0) scrollX += 100000;
    drawBackground(t);
    if (S.area === 1) { var tilt = f3Tilt(t); cx.save(); if (tilt) { cx.translate(W / 2, H / 2); cx.rotate(tilt); cx.scale(1.09, 1.09); cx.translate(-W / 2, -H / 2); } drawStageBack(t); cx.restore(); drawRun(S.hunting && S.pique > 0 && !S.run.stun ? t : 0); drawStageFront(t); }
    else { drawCopaBack(t); drawEnemy(t); drawHero(t); drawBall(t); drawCopaFront(t); }
    drawEventFx(dt);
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
      else if (ev.kind === 'faint') { tv('faint'); faintRun += 1; }
      else if (ev.kind === 'level') { tv('level'); pop('NÍVEL ' + ev.extra + '!', '#AFA9EC', 48, 190, 160); }
      else if (ev.kind === 'tired') { tv('tired'); }
      else if (ev.kind === 'mate') { pop('GLUB!', '#5DCAA5', 34, 190, 210); }
      else if (ev.kind === 'escape') { if (!L.stage(S).train && !L.stage(S).shop && Math.random() < 0.4) tv('escape'); pop((L.stage(S).karaoke ? 'CACHÊ! +' : L.stage(S).train ? 'NO TREM! +' : L.stage(S).shop ? (isGym() ? 'TREINÃO! +' : L.stage(S).shop.hunt ? 'COLEÇÃO! +' : 'SACOLAS! +') : L.stage(S).geral ? 'URUBUUU! +' : L.stage(S).kart ? 'BANDEIRADA! +' : 'POLÍCIA! +') + ev.extra.grana, '#97C459', 42, 470, 170); }
      else if (ev.kind === 'comprou') { pop(pick(isGym() ? ['SÉRIE FEITA!', 'MAIS UMA!', 'MONSTRA!', 'SEM ROUBAR!'] : L.stage(S).shop.hunt ? ['ACHEI!', 'RARIDADE!', 'QUE FOFURA!', 'É MINHA!'] : ['FECHADO!', 'LEVEI!', 'COM DESCONTO!', 'É MEU!']), '#97C459', 36, 330, 220); }
      else if (ev.kind === 'pechincha') { if (isGym() && Math.random() < 0.35) pop(pick(isGym() ? ['SÓ MAIS DUAS!', 'AI, MEU BRAÇO!', 'FORÇA!', 'CONTA DIREITO!'] : L.stage(S).shop.hunt ? ['SERÁ QUE TEM?', 'CADÊ?', 'SÓ POEIRA...', 'TÁ LASCADA!'] : ['FAZ POR MENOS?', 'TÁ CARO!', 'E À VISTA?', 'LEVO DOIS!']), '#F4C0D1', 28, 300 + Math.random() * 140, 240); }
      else if (ev.kind === 'fecha') { pop(isGym() ? 'O SOL ESQUENTOU!' : 'AS PORTAS ESTÃO DESCENDO!', '#E24B4A', 34, 360, 200); }
      else if (ev.kind === 'compras') { var lt = ev.extra === 'late'; pop(isGym() ? (lt ? 'TREINOU TORRANDO!' : 'TREINO COMPLETO!') : lt ? 'FECHOU EM CIMA!' : L.stage(S).shop.hunt ? 'COLEÇÃO COMPLETA!' : 'LISTA COMPLETA!', lt ? '#F09595' : '#97C459', 38, 360, 200); }
      else if (ev.kind === 'porta') { if (Math.random() < 0.4) tv('porta'); pop('VAGÃO LOTADO!', '#FAC775', 38, 360, 220); }
      else if (ev.kind === 'aperto') { if (Math.random() < 0.5) pop(['LICENÇA!', 'APERTA AÍ!', 'ENCOLHE!', 'AI, MEU PÉ!'][Math.floor(Math.random() * 4)], '#F4C0D1', 30, 300 + Math.random() * 160, 240); }
      else if (ev.kind === 'entrou') { pop('ENTROU!', '#97C459', 52, 360, 200); }
      else if (ev.kind === 'partiu') { tv('partiu'); pop('O TREM PARTIU!', '#E24B4A', 40, 360, 200); }
      else if (ev.kind === 'caught') { tv(L.stage(S).karaoke ? 'kGaleraFail' : 'caught'); pop(L.stage(S).karaoke ? 'VAIADA!' : L.stage(S).kart ? 'O CAIO LEVOU A VOLTA!' : 'SUMIU!', '#E24B4A', L.stage(S).kart ? 34 : 46, 400, 190); }
      else if (ev.kind === 'alert' && isGym()) { pop('BORA TREINAR!', '#85B7EB', 30, 300, 200); $('tvLine').textContent = '"' + pick(['Direto do Leme: a Rosângela chegou nos aparelhos antes do sol!', 'Plantão da orla: marombeiro empresta a barra, mas conta a série em voz alta.', 'No Leme, quem falta o treino de perna é reconhecido na rua!']) + '"'; }
      else if (ev.kind === 'alert' && L.stage(S).shop) { pop(L.stage(S).shop.hunt ? 'BORA GARIMPAR!' : 'BORA ÀS COMPRAS!', '#85B7EB', 30, 300, 200); $('tvLine').textContent = '"' + pick(L.stage(S).shop.hunt ? ['Exclusivo: a Deca entrou nos antiquários atrás da coleção A Madame e o Malandro!', 'Colecionadores em alerta: a Deca está no Saara com a caixa rosa vazia!', 'Plantão do garimpo: antiquário jura que a peça é de época. De qual, ninguém sabe.'] : ['Direto do Saara: a Deca saiu com a lista na mão e a calculadora no bolso!', 'Locutor do Saara avisa: é leve três, pague três!', 'Plantão do Saara: vendedor jura que esse é o último preço. De novo.', 'No Saara, quem não pechincha paga o dobro!']) + '"'; }
      else if (ev.kind === 'alert') { var trz = !!L.stage(S).train; if (Math.random() < 0.5) tv(trz ? 'trainGo' : 'alert'); pop(trz ? 'LÁ VEM O TREM!' : L.stage(S).geral ? L.stage(S).geral.roubo : L.stage(S).garcom ? 'CALOTE!' : L.scene(S.run.stage || 0).pop || 'ROUBARAM MINHA BOLSA!', trz ? '#85B7EB' : '#E24B4A', 30, 300, 200); }
      else if (ev.kind === 'fork') { var fr = ev.extra !== 'left', fsk = L.stage(S).skin || {}; tv(ev.extra === 'medal' ? 'forkMedal' : fr ? 'forkRight' : 'forkLeft'); pop(fr ? (fsk.forkR || 'DIREITA!') : (fsk.forkL || 'ESQUERDA...'), fr ? '#97C459' : '#F09595', 48, 300, 180); }
      else if (ev.kind === 'spray') { tv('spray'); pop('PSSSHHH! ATCHIM!', '#E24B4A', 38, 430, 170); }
      else if (ev.kind === 'grab') { tv(Math.random() < 0.5 ? 'grab' : 'porteiros'); pop(L.stage(S).kart ? 'ULTRAPASSOU!' : L.stage(S).geral ? 'ALCANÇOU!' : L.stage(S).garcom ? 'PEGOU O CALOTEIRO!' : 'PEGOU A BOLSA!', '#FAC775', 44, 360, 170); }
      else if (ev.kind === 'runBoss') { var bc = L.CHASERS[ev.extra] || L.CHASERS['rei-ouvidor'], bs = L.stage(S).boss ? S.run.stage : ''; tv('runBoss' + bs); pop(bc.name.toUpperCase() + '!', '#E24B4A', 40, 360, 170); }
      else if (ev.kind === 'kev') {
        var kk = ev.extra, KT = { pedido: [['PEDIDO ATENDIDO!', 'NÃO SEI A LETRA...'], ['kPedidoOk', 'kPedidoFail']], vez: [['DUETO!', 'PERDEU A VEZ'], ['kVezOk', 'kVezFail']], drink: [['SUCO GRÁTIS!', 'FILA DO DRINK +3s'], ['kDrinkOk', 'kDrink']], chopp: [['SALVOU O CHOPP!', 'DERRUBOU O CHOPP! -' + fmt(kk.lost || 0)], ['kChoppOk', 'kChopp']], galera: [['APLAUSOS!', 'VAIA!'], ['kGaleraOk', 'kGaleraFail']] }[kk.k], ix = kk.ok ? 0 : 1;
        pop(KT[0][ix], kk.ok ? '#97C459' : '#F09595', 38, 360, 200); tv(KT[1][ix]);
      }
      else if (ev.kind === 'derruba') { var fat = S.run.stage === 31, sac = S.run.stage === 41, cxt = S.run.stage === 43, bib = S.run.stage === 57; f3Mark('miss'); pop('OPS! ' + ev.extra + (bib ? ' bibelô' : cxt ? ' caixote' : sac ? ' sacola' : fat ? ' fatia' : ' chopp') + (ev.extra === 1 ? '' : 's'), '#F09595', 34, 330, 200); if (!fat && Math.random() < 0.3) tv('derruba'); }
      else if (ev.kind === 'caio') { f3Mark('caio'); pop('O CAIO FECHOU O BECO!', '#97C459', 30, 520, 200); if (Math.random() < 0.5) tv('caio'); }
      else if (ev.kind === 'caioSegura') { f3Mark('catch'); pop('O CAIO SEGUROU!', '#97C459', 32, 400, 210); if (Math.random() < 0.3) tv('caioSegura'); }
      else if (ev.kind === 'noite') { pop('ANOITECEU!', '#85B7EB', 44, 360, 200); tv('noite'); }
      else if (ev.kind === 'dia') { pop('AMANHECEU!', '#FAC775', 44, 360, 200); if (Math.random() < 0.5) tv('dia'); }
      else if (ev.kind === 'rodou') { var rHer = ev.extra === 'her'; f3Mark(rHer ? 'rodHer' : 'rodHim'); pop(rHer ? 'RODOU!' : 'O CAIO RODOU!', rHer ? '#F09595' : '#97C459', 36, rHer ? 250 : 520, 230); if (Math.random() < 0.3) tv(rHer ? 'rodouHer' : 'rodouHim'); }
      else if (ev.kind === 'box') { var xHer = ev.extra === 'her'; f3Mark('box'); pop(xHer ? 'BOX RELÂMPAGO!' : 'O BOX DO CAIO VOOU!', xHer ? '#97C459' : '#F09595', 32, xHer ? 260 : 500, 210); if (Math.random() < 0.4) tv(xHer ? 'boxHer' : 'boxHim'); }
      else if (ev.kind === 'vacuo') { f3Mark('vacuo'); pop('NO VÁCUO!', '#85B7EB', 30, 400, 230); if (Math.random() < 0.2) tv('vacuo'); }
      else if (ev.kind === 'nota10') { pop('NOTA DEZ!', '#FAC775', 44, 360, 200); tv('nota10'); }
      else if (ev.kind === 'desafina') { pop('DESAFINOU!', '#F09595', 38, 360, 200); tv('desafina'); }
      else if (ev.kind === 'diva') { pop('DIVA DA LAPA!', '#FAC775', 44, 360, 190); tv('diva'); }
      else if (ev.kind === 'pausa') { pop((L.stage(S).skin || {}).pausa || 'PAUSA... SHHH!', '#AFA9EC', 40, 360, 200); }
      else if (ev.kind === 'shh') { var sHer = ev.extra === 'her'; f3Mark(sHer ? 'shhHer' : 'shhHim'); pop(sHer ? ((L.stage(S).skin || {}).shhHer || 'SHHHH, MOÇA!') : ((L.stage(S).skin || {}).shhHim || 'SHHH NELE!'), sHer ? '#F09595' : '#97C459', 30, sHer ? 250 : 520, 230); if (Math.random() < 0.15) tv(sHer ? 'shhHer' : 'shhHim'); }
      else if (ev.kind === 'compasso') { pop((L.stage(S).skin || {}).compasso || 'NO COMPASSO!', '#FAC775', 40, 360, 200); if (Math.random() < 0.4) tv('compasso'); }
      else if (ev.kind === 'atravessou') { f3Mark('miss'); pop((L.stage(S).skin || {}).atravessou || 'ATRAVESSOU!', '#F09595', 36, 360, 200); if (Math.random() < 0.3) tv('atravessou'); }
      else if (ev.kind === 'onda') { f3Mark('wave'); pop((L.stage(S).skin || {}).onda || 'LÁ VEM ONDA!', '#85B7EB', 36, 360, 190); if (Math.random() < 0.12) tv('onda'); }
      else if (ev.kind === 'balanco') { var bHer = ev.extra === 'her'; f3Mark(bHer ? 'balHer' : 'balHim'); pop(bHer ? ((L.stage(S).skin || {}).balHer || 'OPA, OPA!') : ((L.stage(S).skin || {}).balHim || 'ROLOU!'), bHer ? '#F09595' : '#97C459', 34, bHer ? 250 : 520, 240); }
      else if (ev.kind === 'corta') { pop('CORTA!', '#F09595', 44, 360, 200); if (Math.random() < 0.5) tv('corta'); }
      else if (ev.kind === 'runBossWin') { tv('runBossWin' + (L.stage(S).boss ? S.run.stage : '')); pop('VITÓRIA!', '#97C459', 60, 360, 200); hit('run-boss-win'); }
      else if (ev.kind === 'runLevel') {
        tv('runLevel'); pop('NÍVEL ' + ev.extra + '!', '#AFA9EC', 48, 470, 160);
      }
      else if (ev.kind === 'garcom') { pop('RASTEIRA DO GARÇOM!', '#97C459', 30, 520, 200); if (Math.random() < 0.3) tv('garcom'); }
      else if (ev.kind === 'bilheteFail') { pop('SALDO INSUFICIENTE!', '#F09595', 26, 360, 200); if (Math.random() < 0.5) $('tvLine').textContent = '"Bilhete Quase Único: saldo insuficiente! A Rosângela volta a pé!"'; }
      else if (ev.kind === 'gentil') { pop(pick(['COM LICENÇA!', 'PERDÃO!', 'PRIMEIRO O SENHOR!']), '#85B7EB', 34, 520, 200); if (Math.random() < 0.5) tv('gentil'); }
      else if (ev.kind === 'granizo' && L.stage(S).geral) { pop('LÁ VEM COPO!', '#85B7EB', 48, 360, 200); tv('copos'); }
      else if (ev.kind === 'pedrada' && L.stage(S).geral) { var cHer = ev.extra === 'her'; pop(cHer ? 'MOLHOU!' : 'NELE!', cHer ? '#F09595' : '#97C459', 34, cHer ? 250 : 520, 230); }
      else if (ev.kind === 'granizo') { f3Mark('hail'); pop((L.stage(S).skin || {}).granizo || 'GRANIZO!', '#85B7EB', 52, 360, 200); tv('granizo'); }
      else if (ev.kind === 'pedrada') { var pHer = ev.extra === 'her'; f3Mark(pHer ? 'pedHer' : 'pedHim'); pop(pHer ? ((L.stage(S).skin || {}).pedHer || 'AI! GELO!') : ((L.stage(S).skin || {}).pedHim || 'TOC! NELE!'), pHer ? '#F09595' : '#97C459', 34, pHer ? 250 : 520, 230); if (Math.random() < 0.15) tv(pHer ? 'pedradaHer' : 'pedradaHim'); }
      else if (ev.kind === 'slip') { pop('ESCORREGOU!', '#85B7EB', 40, 520, 200); if (Math.random() < 0.3) tv('slip'); }
      else if (ev.kind === 'gol') { pop('GOL DA GERMÂNIA! ' + ev.extra + '×', '#F09595', 34, 360, 150); if (Math.random() < 0.4) tv('gol'); }
      else if (ev.kind === 'honra') { pop('GOL DE HONRA! ×2', '#97C459', 46, 360, 150); tv('honra'); }
      else if (ev.kind === 'fogos') { pop('QUEIMA DE FOGOS! ×2', '#FAC775', 40, 360, 140); tv('fogos'); }
      else if (ev.kind === 'flash') { anim.flash = 1; pop('FLASH!', '#fff', 46, 190, 150); if (Math.random() < 0.2) tv('flash'); }
      else if (ev.kind === 'flashBlock') { pop('ÓCULOS!', '#FAC775', 34, 190, 150); if (Math.random() < 0.1) tv('flashBlock'); }
      else if (ev.kind === 'furo') { pop('FURO! GRANA ×3', '#97C459', 40, 470, 130); tv('furo'); }
      else if (ev.kind === 'novela') { pop('VOLTOU A NOVELA!', '#85B7EB', 34, 360, 210); if (Math.random() < 0.4) tv('novela'); }
      else if (ev.kind === 'intervalo') { pop('INTERVALO!', '#F09595', 46, 360, 210); if (Math.random() < 0.5) tv('intervalo'); }
      else if (ev.kind === 'confete') { anim.confete = 1; pop('CONFETE!', '#D4537E', 36, 520, 210); if (Math.random() < 0.2) tv('confete'); }
      else if (ev.kind === 'povo') { pop('PEGA LADRÃO!', '#97C459', 30, 480, 210); if (Math.random() < 0.2) tv('povo'); }
      else if (ev.kind === 'apito') { pop('PRIIII! POR ALI!', '#FAC775', 32, 470, 200); if (Math.random() < 0.3) tv('apito'); }
      else if (ev.kind === 'escada') { pop(S.run.stage === 33 ? 'PASSARELA!' : 'ESCADARIA!', '#F4C0D1', 40, 360, 200); tv('escada'); }
      else if (ev.kind === 'trem') { var late = ev.extra === 'late'; pop(late ? 'PERDEU O TREM!' : 'NO HORÁRIO!', late ? '#F09595' : '#97C459', 38, 360, 200); tv(late ? 'tremLate' : 'tremOk'); }
      else if (ev.kind === 'topo') { pop(S.run.stage === 35 ? 'HYPE NO MÁXIMO!' : 'RECORDE DE AUDIÊNCIA!', '#FAC775', 40, 360, 190); tv('topo'); }
      else if (ev.kind === 'bike') { var her = ev.extra === 'her'; f3Mark('bike'); pop(her ? 'PEGOU A BIKE!' : 'ELE PEGOU A BIKE!', her ? '#97C459' : '#F09595', 34, her ? 250 : 520, 200); if (Math.random() < 0.4) tv(her ? 'bikeHer' : 'bikeHim'); }
      else if (ev.kind === 'fork3') { var ok3 = ev.extra.ok, side = ['ESQUERDA', 'MEIO', 'DIREITA'][ev.extra.side]; pop(side + (ok3 ? '! LÁ ESTÁ ELE!' : '... NADA!'), ok3 ? '#97C459' : '#F09595', 36, 330, 180); tv(ev.extra.medal && ok3 ? 'forkMedal' : ok3 ? 'fork3Ok' : 'fork3Bad'); }
      else if (ev.kind === 'tip') { $('tvLine').textContent = '"' + L.tip(ev.extra, Math.random()) + '"'; }
      else if (ev.kind === 'miss') { if (IMG.bola) { anim.shot = 1; anim.shotMiss = true; } var who = S.enemy && S.enemy.id, mine = { cercadinho: 'LUGAR NA AREIA, VAI QUERER?', espumante: 'ESCORREGOU NA ESPUMA!' }[who]; if (who === 'espumante') anim.espumaAt = performance.now(); pop(mine || 'OLHA O MATE TIGRÃO!', '#EF9F27', 26, 360, 150); if (!mine && Math.random() < 0.25) tv('miss'); }
      else if (ev.kind === 'estouro') { anim.estouroAt = performance.now(); pop({ espumante: 'PLOC! ROLHA!', 'sete-ondas': 'ATROPELOU!' }[S.enemy && S.enemy.id] || 'KABUM!', '#FAC775', 44, 360, 190); }
      else if (ev.kind === 'bola') { pop('BOLADA!', '#F09595', 40, 190, 170); tv('bola'); }
      else if (ev.kind === 'burn') { pop('INSOLAÇÃO! -1min', '#EF9F27', 30, 190, 200); if (Math.random() < 0.3) tv('burn'); }
      else if (ev.kind === 'biscoito') { tv('biscoito'); pop('BISCOITO BOBO!', '#EF9F27', 36, 470, 150); }
    });
  }
  // In the Geral only Seu Geraldo's own lines (kind + 'M') and the stage lines are shown: the others are about Rosângela.
  function tv(kind) { if (S.area === 1 && L.stage(S).geral) { if (L.hasLine(kind + 'M')) kind += 'M'; else if (!/^(stage|runBoss|runBossWin)1[789]$|^(gentil|copos)$/.test(kind)) return; } if (S.area === 1 && L.stage(S).garcom && L.hasLine(kind + 'G')) kind += 'G'; if (S.area === 1) kind = L.lineKey(kind, S.run.stage || 0); var s = L.line(kind, Math.random()); $('tvLine').textContent = s.charAt(0) === '"' ? s : '"' + s + '"'; }

  var lastSave = 0;
  var mTick = 0;
  function liveTick() {
    var before = S.enemy ? S.enemy.hp : null, beforeHp = S.hp, openWas = L.openPhases(S), faintsWas = S.faints || 0;
    var r = L.catchUp(S, Date.now());
    if (!r) return;
    if (++mTick % 10 === 0) milestones();
    meta.topPhase = Math.max(meta.topPhase || 0, L.currentPhase(S));
    if (r.secs >= 120) { showSummary(r, true, openWas, (S.faints || 0) - faintsWas); lastOpen = L.openPhases(S); } // the popup already tells the new phases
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
    if (r.secs >= 120) faintRun = 0; // the return popup already offered help
    checkNewPhase();
    faintCheck();
    dailyTick();
    renderHud();
    if (current === 'quiosque' || current === 'loja' || current === 'mochila') renderPanel();
    if (Date.now() - lastSave > 5000) { save(); lastSave = Date.now(); }
  }

  /* ---------- HUD ---------- */
  function fmt(n) { return Math.floor(n).toLocaleString('pt-BR'); }
  function hm(min) { var h = Math.floor(min / 60), m = Math.floor(min % 60); return h + 'h' + (m < 10 ? '0' : '') + m; }
  function renderHud() {
    $('grana').textContent = fmt(S.grana);
    $('btnRole').classList.toggle('paused', !S.hunting);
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
    $('lvlTxt').textContent = 'Nível ' + r.level + (L.stage(S).geral ? ' · Geraldino' : ' · Bancária');
    $('areaTxt').textContent = 'Fase ' + (L.currentPhase(S) + 1) + ' · ' + L.stage(S).name;
    $('xpBar').style.width = Math.min(100, 100 * r.xp / L.runXpToNext(r.level)) + '%';
    var kz = L.stage(S).karaoke;
    if (kz) { $('hpLbl').textContent = 'Plateia'; $('hpTxt').textContent = Math.round(r.mood) + '%'; $('hpBar').style.width = Math.round(r.mood) + '%'; $('piqueTxt').textContent = hm(S.pique); $('piqueBar').style.width = (100 * S.pique / L.PIQUE_MAX) + '%'; $('bossTxt').textContent = 'Acertos seguidos: ' + (r.combo || 0) + (r.combo >= kz.comboFrom ? ' · cachê +10%' : ''); $('bossBar').style.width = Math.min(100, 100 * (r.combo || 0) / kz.comboFrom) + '%'; $('mateTxt').textContent = 'Músicas cantadas: ' + fmt(r.escapes); $('loot').textContent = 'Loot: ' + (S.lastLoot || 'nada ainda.'); $('btnRole').textContent = S.hunting ? 'Pausar o karaokê' : (S.pique > 0 ? 'Voltar ao karaokê' : 'Sem pique'); return; }
    var sz = L.stage(S).shop;
    if (sz) {
      var feitas = r.byStage[r.stage] || 0, ph = L.currentPhase(S);
      $('hpLbl').textContent = sz.gym ? 'Séries' : sz.hunt ? 'Peças' : 'Lista'; $('hpTxt').textContent = r.door + '/' + sz.items.length;
      $('hpBar').style.width = (100 * r.door / sz.items.length) + '%';
      $('piqueTxt').textContent = hm(S.pique); $('piqueBar').style.width = (100 * S.pique / L.PIQUE_MAX) + '%';
      $('bossTxt').textContent = r.phase === 'return' ? 'Voltando' : r.t > L.shopLimit(S) ? 'Metade!' : (sz.gym ? 'Sol: ' : 'Fecha: ') + (L.shopLimit(S) - r.t) + 's';
      $('bossBar').style.width = Math.max(0, 100 - 100 * r.t / L.shopLimit(S)) + '%';
      $('mateTxt').textContent = (sz.gym ? 'Treinos completos: ' : sz.hunt ? 'Coleções completas: ' : 'Listas fechadas aqui: ') + fmt(feitas);
      $('loot').textContent = 'Loot: ' + (S.lastLoot || 'nada ainda.');
      $('btnRole').textContent = S.hunting ? 'Pausar as compras' : (S.pique > 0 ? 'Voltar às compras' : 'Sem pique');
      if (sz.gym) $('btnRole').textContent = S.hunting ? 'Pausar o treino' : (S.pique > 0 ? 'Voltar ao treino' : 'Sem pique');
      return;
    }
    var tz = L.stage(S).train;
    if (tz) {
      var falta = L.trainLimit(S) - r.t, boss8 = L.CHASERS[L.stage(S).boss].name;
      $('hpLbl').textContent = r.phase === 'return' ? 'Vagão' : r.door ? 'Na porta' : 'Porta a';
      $('hpTxt').textContent = r.phase === 'return' ? 'dentro!' : r.door ? 'apertando' : Math.max(0, Math.round(tz.run - r.dist)) + ' m';
      $('hpBar').style.width = (r.phase === 'return' || r.door ? 100 : Math.min(100, 100 * r.dist / tz.run)) + '%';
      $('piqueTxt').textContent = hm(S.pique); $('piqueBar').style.width = (100 * S.pique / L.PIQUE_MAX) + '%';
      $('bossTxt').textContent = c.boss ? boss8.toUpperCase() + ' SEGURA O TREM!' : r.phase === 'chase' && falta < 0 ? 'Esperando o próximo trem' : boss8 + ' chegando: ' + Math.round(100 * r.meter / L.RUN.bossEvery) + '%';
      $('bossBar').style.width = (100 * r.meter / L.RUN.bossEvery) + '%';
      $('mateTxt').textContent = 'Trens pegos no horário: ' + fmt(r.onTime || 0);
      $('loot').textContent = 'Loot: ' + (S.lastLoot || 'nada ainda.');
      $('btnRole').textContent = S.hunting ? 'Pausar a corrida' : (S.pique > 0 ? 'Voltar a correr' : 'Sem pique');
      return;
    }
    var ge = L.stage(S).geral;
    if (ge) {
      $('hpLbl').textContent = r.phase === 'return' ? 'Na mão' : 'Está a';
      $('hpTxt').textContent = r.phase === 'return' ? 'ok!' : Math.round(r.gap) + ' m';
      $('hpBar').style.width = (r.phase === 'return' ? 100 : Math.max(0, 100 - 100 * r.gap / L.loseAt(S))) + '%';
      $('piqueTxt').textContent = hm(S.pique); $('piqueBar').style.width = (100 * S.pique / L.PIQUE_MAX) + '%';
      $('bossTxt').textContent = c.boss ? 'PEGA O BUTICO!' : 'Butico chegando: ' + Math.round(100 * r.meter / L.RUN.bossEvery) + '%';
      $('bossBar').style.width = (100 * r.meter / L.RUN.bossEvery) + '%';
      $('mateTxt').textContent = 'Vitórias: ' + fmt(r.byStage[r.stage] || 0);
      $('loot').textContent = 'Loot: ' + (S.lastLoot || 'nada ainda.');
      $('btnRole').textContent = S.hunting ? 'Pausar a corrida' : (S.pique > 0 ? 'Voltar a correr' : 'Sem pique');
      return;
    }
    $('hpLbl').textContent = r.phase === 'return' ? 'Bolsa' : 'Ladrão a';
    $('hpTxt').textContent = r.phase === 'return' ? 'recuperada!' : Math.round(r.gap) + ' m';
    $('hpBar').style.width = (r.phase === 'return' ? 100 : Math.max(0, 100 - 100 * r.gap / L.loseAt(S))) + '%';
    $('piqueTxt').textContent = hm(S.pique);
    $('piqueBar').style.width = (100 * S.pique / L.PIQUE_MAX) + '%';
    var bn = L.CHASERS[L.stage(S).boss || 'rei-ouvidor'].name; $('bossTxt').textContent = c.boss ? bn.toUpperCase() + ' LEVOU A BOLSA!' : bn + ' chegando: ' + Math.round(100 * r.meter / L.RUN.bossEvery) + '%';
    $('bossBar').style.width = (100 * r.meter / L.RUN.bossEvery) + '%';
    $('mateTxt').textContent = 'Bolsas recuperadas: ' + fmt(r.escapes);
    $('loot').textContent = 'Loot: ' + (S.lastLoot || 'nada ainda.');
    $('btnRole').textContent = S.hunting ? 'Pausar a corrida' : (S.pique > 0 ? 'Voltar a correr' : 'Sem pique');
  }

  /* ---------- panels ---------- */
  var current = 'role';
  var bagView = 'itens'; // Mochila: 'itens' or 'colecao'
  var FX_TXT = { grana: '💰 +% grana', premio: '🏁 +% prêmio', crit: '💥 +% crítico', xp: '⭐ +% XP', spd: '🏃 +% veloc.', dodge: '🤸 +% desvio' };
  function modelFx(m) {
    if (!m.cost) return m.tier ? 'bônus da Loja' : 'sem bônus';
    return Object.keys(m.fx).map(function (k) { return FX_TXT[k].replace('+%', '+' + pct(m.fx[k])); }).join('<br>');
  }
  function modelCard(kind, m) {
    var own = L.hasModelo(S, kind, m.id), on = L.lookOf(S, kind) === m.id, picked = S.look[kind] === m.id, act = 'modelo-' + kind + '-' + m.id, b;
    if (own) b = picked ? btn('Usando ✓ · tirar', act, 'on') : on ? '<em>Usando ✓</em>' : btn('Usar', act);
    else if (!m.cost) b = '<em>🔒 vem da Loja</em>';
    else if (kind === 'tenis' && !L.ouvidorOpen(S)) b = '<em>🔒 abre com o Centro</em>';
    else b = '<button class="btn" data-act="' + act + '"' + (S.grana < m.cost ? ' disabled' : '') + '>💰 ' + fmt(m.cost) + '</button>';
    return '<div class="modelo' + (own ? '' : ' falta') + (on ? ' em-uso' : '') + '" data-m="' + kind + '-' + m.id + '"><img src="art/game/item-' + kind + '-' + m.id + '.png" alt=""><b>' + m.name + '</b><span class="fx">' + modelFx(m) + '</span>' + b + '</div>';
  }
  function bagTabs() {
    return '<div class="bag-tabs">' + btn('🎒 Itens', 'bag-itens', bagView === 'itens' ? 'on' : '') + btn('🕶️ Coleção', 'bag-colecao', bagView === 'colecao' ? 'on' : '') + '</div>';
  }
  function colecao() {
    return [['oculos', '🕶️ Óculos', 'Grana vale em todas as fases; crítico e XP, nas brigas da praia.'], ['tenis', '👟 Tênis e calçados', 'Para a Rosângela correr.']].map(function (k) {
      var all = L.MODELOS[k[0]], tem = all.filter(function (m) { return L.hasModelo(S, k[0], m.id); }).length;
      return '<h3>' + k[1] + ' · ' + tem + ' de ' + all.length + '</h3><p class="hint">O bônus vale para o modelo em uso. ' + k[2] + '</p><div class="modelos">' + all.map(function (m) { return modelCard(k[0], m); }).join('') + '</div>';
    }).join('');
  }
  function btn(label, act, cls) { return '<button class="btn ' + (cls || '') + '" data-act="' + act + '">' + label + '</button>'; }
  // "Quanto ajuda": a short chip on every shop and bag card, built from the item's own numbers so it never drifts.
  function pct(v) { return String(Math.round(1000 * v) / 10).replace('.', ',') + '%'; }
  function fxGear(id) {
    function roupa() { var r = L.GEAR[id]; return '💰 +' + Math.round(r.rBonus * 100) + '% de grana · série mais rápida (+' + Math.round(r.rSerie * 100) + ')'; }
    var g = L.GEAR[id], f = {
      olimpico: roupa, nicecorre: roupa, tresmarias: roupa, alozen: roupa,
      toalhinha: function () { return '🧻 atrasada paga ' + pct(g.atraso); },
      galao: function () { return '☀️ +' + g.prazo + ' s antes de esquentar'; },
      luvas: function () { return '💪 série mais rápida (+' + Math.round(g.pechincha * 100) + ')'; },
      cronometro: function () { return '⏱️ descanso ' + g.volta + ' s menor'; },
      cintao: function () { return '💰 +' + pct(g.premio) + ' grana'; },
      fonao: function () { return '🎧 série mais rápida (+' + Math.round(g.serie * 100) + ')'; },
      canga: function () { return '💰 +' + pct(g.grana) + ' grana na praia'; },
      pochete: function () { return '❤️ Mate cura ' + pct(g.mate); },
      bilhete: function () { return '🚇 volta ' + g.ret + 's mais rápido'; },
      som: function () { return '⚔️ +' + pct(g.atk) + ' ataque · 🛡️ ' + pct(g.def) + ' defesa'; },
      cadeira: function () { return '⚡ pique volta +' + pct(g.regen - 1); },
      ajudante: function () { return '💰 pedidos +' + pct(g.pay - 1) + ' · 1/3 mais rápidos'; },
      garrafa: function () { return '🏃 +' + pct(g.stairs) + ' na escadaria'; },
      guarda: function () { return '☔ tropeço na chuva ' + pct(1 - g.rain) + ' menor'; },
      xuxinha: function () { return '🏃 +' + pct(g.spd) + ' velocidade'; },
      joelheira: function () { return '🦵 tropeço -' + pct(1 - g.trip); },
      grau: function () { return '👀 ladrão só some ' + g.lose + ' m depois'; },
      relogio: function () { return '⏱️ começa ' + g.start + ' m mais perto'; },
      megafone: function () { return '📣 ' + pct(g.chance) + ' por segundo: ladrão -' + g.pull + ' m'; },
      capacete: function () { return '🧊 granizo só acerta ' + pct(g.her); },
      rodo: function () { return '💦 ladrão escorrega +' + pct(g.escorrega) + '/s'; },
      apitao: function () { return '📣 apontam o ladrão +' + pct(g.apito) + '/s'; },
      viseira: function () { return '🎊 confete -' + pct(1 - g.confete); },
      cadeado: function () { return '🚲 ela vence ' + pct(g.bicicleta) + ' na bike'; },
      cracha: function () { return '🚆 atraso paga ' + pct(g.atraso); },
      po: function () { return '📺 +' + g.ibope + ' audiência por desvio'; },
      ponto: function () { return '🎬 cortes -' + pct(1 - g.corta); },
      bandejao: function () { return '🍻 paga no mínimo ' + pct(g.borda); },
      bandejadourada: function () { return '🥂 paga no mínimo ' + pct(g.borda); },
      papelmanteiga: function () { return '🥪 paga no mínimo ' + pct(g.borda); },
      patins: function () { return '🚲 ela vence ' + pct(g.bicicleta) + ' na bike'; },
      campainha: function () { return '🚲 ela vence ' + pct(g.bicicleta) + ' na bike'; },
      luvaspedal: function () { return '🚲 ela vence ' + pct(g.bicicleta) + ' na bike'; },
      farolmilha: function () { return '🔦 roda ' + pct(1 - g.farol) + ' menos de noite'; },
      carrinhodobravel: function () { return '🛍️ paga no mínimo ' + pct(g.borda); },
      luvacarregador: function () { return '📦 paga no mínimo ' + pct(g.borda); },
      sacolareforcada: function () { return '🏺 paga no mínimo ' + pct(g.borda); },
      purpurina: function () { return '💰 +' + pct(g.premio) + ' grana'; },
      banana: function () { return '💦 ladrão escorrega +' + pct(g.escorrega) + '/s'; },
      fitametrica: function () { return '🔥 +' + g.ibope + ' de plateia por desvio'; },
      sacolagrife: function () { return '🔥 +' + g.ibope + ' de plateia por desvio'; },
      pulseiravip: function () { return '🔥 +' + g.ibope + ' de hype por desvio'; },
      lupa: function () { return '🔎 acha +' + pct(g.pechincha) + '/s'; },
      vitrine: function () { return '💰 +' + pct(g.premio) + ' grana'; },
      apitosalva: function () { return '🚨 Arrastão ' + pct(1 / g.chefe) + ' mais rápido'; },
      vinagre: function () { return '🛡️ água-viva -' + pct(1 - g.agua) + ' dano'; },
      chapeu: function () { return '☀️ queimadura -' + pct(1 - g.burn); },
      pedepato: function () { return '🛡️ Vala e Ressaca -' + pct(1 - g.mar) + ' dano'; },
      prancha: function () { return '⚔️ +' + pct(g.maratk) + ' contra o mar'; },
      corneta: function () { return '⚽ força dos gols -' + pct(1 - g.gol); },
      peruca: function () { return '📸 flashes -' + pct(1 - g.flash); },
      exclusiva: function () { return '📰 furo ' + String(g.furo).replace('.', ',') + 'x mais'; }
    }[id];
    if (f) return f();
    if (g.top) return '⭐ 💰 +' + pct(g.ouro) + ' grana · ' + (g.escudo ? '🛡️ -' + pct(1 - g.escudo) + ' dano' : g.labia ? (g.stage === 20 ? '💪 série mais rápida (+' + Math.round(g.labia * 100) + ')' : '🏷️ +' + pct(g.labia) + ' de chance') : g.folga ? '⏱️ +' + g.folga + 's antes do trem' : g.gogo ? '🎤 plateia +' + pct(g.gogo) : '🏃 +' + pct(g.passo) + ' velocidade');
    if (g.atk != null) return '⚔️ +' + pct(g.atk) + ' ataque';
    if (g.crit != null) return '💥 +' + pct(g.crit) + ' golpe crítico';
    if (g.leve != null) return '🛡️ -' + pct(1 - g.leve) + ' dano';
    if (g.premio != null) return '💰 +' + pct(g.premio) + ' grana';
    if (g.tombo != null) return '🦵 tropeço -' + pct(1 - g.tombo);
    if (g.vel != null) return '🏃 +' + pct(g.vel) + ' velocidade';
    if (g.degrau != null) return '🏃 +' + pct(g.degrau) + ' na escadaria';
    if (g.longe != null) return '👀 ladrão só some ' + g.longe + ' m depois';
    if (g.pedalada != null) return '🚲 cada bike +' + g.pedalada + ' m';
    if (g.prazo != null) return '⏱️ +' + g.prazo + 's antes do trem';
    if (g.voz != null) return '🎤 plateia +' + pct(g.voz);
    if (g.silencio != null) return '🤫 +' + pct(g.silencio) + ' de ficar quieta';
    if (g.shh != null) return '🧦 "shhh" custa ' + pct(1 - g.shh) + ' menos';
    if (g.batida != null) return '🥁 +' + pct(g.batida) + ' de acertar a batida';
    if (g.her != null) return '📚 só ' + pct(g.her) + ' dos objetos que caem acertam ela';
    if (g.equilibrio != null) return '⚖️ +' + pct(g.equilibrio) + ' de equilíbrio';
    if (g.atraso != null) return '🔒 atraso paga ' + pct(g.atraso);
    if (g.pechincha != null) return '🏷️ +' + pct(g.pechincha) + ' de chance de fechar negócio';
    return '';
  }
  function shareLink() { return SITE.shareUrl || (location.origin + location.pathname); }
  function shareText(s) { return 'Tô jogando Rolê, um jogo de humor num Rio em quadrinhos. Meu jogador de altinha já está no nível ' + s.level + ' e briga sozinho, até com o jogo fechado. Joga aí:'; }
  function zapLink(s) { return 'https://wa.me/?text=' + encodeURIComponent(shareText(s) + ' ' + shareLink()); }
  function item(title, sub, button, icon, fx) {
    var outfit = icon && icon.indexOf('item-') === 0 && L.GEAR[icon.slice(5)];
    if (outfit && outfit.roupa) icon = 'bancaria-fit-' + icon.slice(5); // gym clothes: her wearing them, in every list
    var ic = icon ? '<img class="item-ic" src="' + (SITE.artDir || 'art/game/') + icon + '.png" alt="" onerror="this.remove()">' : '';
    return '<div class="item">' + ic + '<div class="item-txt"><b>' + title + '</b>' + (fx ? '<em class="fx">' + fx + '</em>' : '') + '<small>' + sub + '</small></div>' + (button || '') + '</div>';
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

  /* ---------- missões do dia + sequência (docs/SPEC.md) ---------- */
  var dailyNote = null, dailySig = '';
  function dailyCheck() {
    if (S.daily && S.daily.day === today()) return;
    var r = L.dailyStart(S, today());
    if (!r) return;
    dailyNote = r; hit('daily-' + Math.min(r.streak, 7));
    pop('DIA ' + r.streak + '! +' + fmt(r.grana), '#97C459', 34, 360, 200);
    $('tvLine').textContent = '"' + (r.week ? 'Uma semana inteira de rolê! O Seu Tião mandou 3 Mate Tigrão e o pique voltou cheio!' : r.streak > 1 ? r.streak + ' dias seguidos de rolê! Isso é que é compromisso com a orla!' : 'Dia novo, missões novas no Caminho do Rolê!') + '"';
    save();
  }
  function dailyState() { return S.daily.day + '|' + S.daily.tasks.map(function (t) { return L.missionHave(S, t) + (t.done ? 'd' : ''); }).join(',') + '|' + S.daily.chest; }
  function dailyCard() {
    var d = S.daily; if (!d || !d.tasks.length) return '';
    var st = S.streak.n, next = L.streakReward(S, st + 1), rw = L.missionReward(S);
    var h = '<div class="daily"><div class="daily-top"><b>Missões de hoje</b><span title="Dias seguidos">🔥 ' + st + (st === 1 ? ' dia' : ' dias') + '</span></div>';
    if (dailyNote) h += '<small class="daily-note">Dia ' + dailyNote.streak + ' seguido: +' + fmt(dailyNote.grana) + ' grana' + (dailyNote.week ? ', 3 Mate Tigrão e pique cheio' : '') + '. Volte amanhã: +' + fmt(next) + '.</small>';
    d.tasks.forEach(function (t, i) {
      var have = L.missionHave(S, t), ok = have >= t.need;
      h += '<div class="daily-row' + (t.done ? ' done' : '') + '"><div><span>' + (t.done ? '✔ ' : '') + L.missionText(t) + '</span>' +
        (t.done ? '' : '<div class="bar thin"><i class="xp" style="width:' + Math.round(100 * have / t.need) + '%"></i></div>') + '</div>' +
        (t.done ? '<small>feito</small>' : ok ? btn('+' + fmt(rw), 'mission-' + i) : '<small>' + fmt(have) + '/' + fmt(t.need) + '</small>') + '</div>';
    });
    var all = d.tasks.every(function (t) { return t.done; });
    h += '<div class="daily-row chest' + (d.chest ? ' done' : '') + '"><div><span>🎁 Baú do dia</span><small>' + (d.chest ? 'Aberto. Amanhã tem mais.' : '+' + fmt(rw * 2) + ' grana, ' + L.DAILY.chestMates + ' Mate Tigrão e +1h de pique') + '</small></div>' +
      (d.chest ? '' : all ? btn('Abrir', 'chest', 'on') : '<small>' + d.tasks.filter(function (t) { return t.done; }).length + '/' + d.tasks.length + '</small>') + '</div>';
    return h + '</div>';
  }
  /* ---------- Bicho da Sorte (docs/SPEC.md) ---------- */
  var bichoNote = null;
  function bichoName(i) { var b = L.BICHOS[i]; return b.e + ' ' + b.name; }
  function bichoCheck() {
    var r = L.bichoResolve(S, today());
    if (!r) return;
    bichoNote = r; hit(r.prize ? 'bicho-win' : 'bicho-lose');
    if (r.prize) pop('DEU ' + L.BICHOS[r.drawn].name.toUpperCase() + '! +' + fmt(r.prize), '#FAC775', 38, 360, 200);
    $('tvLine').textContent = '"Bicho da Sorte: deu ' + L.BICHOS[r.drawn].name + ' na cabeça! ' + (r.prize ? 'Você acertou e levou ' + fmt(r.prize) + ' de grana!' : 'Você tinha ido de ' + L.BICHOS[r.pick].name + '. Hoje tem outro sorteio.') + '"';
    save(); if (current === 'role') renderPanel();
  }
  function bichoCard() {
    if (S.level < L.BICHO.level) return '';
    var c = L.bichoCost(S), h = '<div class="daily bicho"><div class="daily-top"><b>🎟️ Bicho da Sorte</b><span>paga ' + L.BICHO.mult + '×</span></div>';
    if (bichoNote) h += '<small class="daily-note">Ontem deu <b>' + bichoName(bichoNote.drawn) + '</b>. ' + (bichoNote.prize ? 'Você acertou: +' + fmt(bichoNote.prize) + ' grana!' : 'Você foi de ' + bichoName(bichoNote.pick) + '. Não foi dessa vez.') + '</small>';
    if (S.bicho) h += '<div class="daily-row"><div><span>Seu bilhete: <b>' + bichoName(S.bicho.pick) + '</b></span><small>O sorteio sai amanhã. Se der o seu bicho: +' + fmt(S.bicho.cost * L.BICHO.mult) + ' grana.</small></div></div>';
    else if (!L.bichoCan(S, today())) h += '<small class="daily-note">Um bilhete por dia. Amanhã tem outro sorteio.</small>';
    else {
      h += '<small class="daily-note">Escolha um bicho. Bilhete: ' + fmt(c) + ' grana, um por dia. O sorteio sai amanhã e o bicho certo paga ' + fmt(c * L.BICHO.mult) + '.</small><div class="bicho-grid">';
      L.BICHOS.forEach(function (b, i) { h += '<button class="btn' + (S.grana >= c ? '' : ' off') + '" data-act="bicho-' + i + '"><span>' + b.e + '</span>' + b.name + '</button>'; });
      h += '</div>';
    }
    return h + '<small class="daily-note">Só grana do jogo. Não vale dinheiro de verdade.</small></div>';
  }

  /* ---------- Roda de Altinha: tap minigame (docs/SPEC.md) ---------- */
  function altinhaCard() {
    var left = L.altinhaLeft(S, today()), per = L.altinhaPer(S);
    return '<div class="daily"><div class="daily-row"><div><span><b>⚽ Roda de Altinha</b></span><small>Não deixe a bola cair: na mosca vale 2, chapéu vale 3. ' +
      (left ? '+' + fmt(per) + ' grana por ponto (até ' + L.ALTINHA.cap + ') · hoje: ' + left + ' de ' + L.ALTINHA.daily + ' com prêmio' : 'Prêmios de hoje já saíram. Agora vale o recorde.') +
      (S.altinha.best ? ' · recorde: ' + S.altinha.best : '') + '</small></div>' + btn('Jogar', 'altinha', left ? 'on' : '') + '</div></div>';
  }
  /* ---------- Pedidos do Seu Tião (docs/SPEC.md) ---------- */
  function durFine(sec) { sec = Math.max(0, Math.ceil(sec)); var hh = Math.floor(sec / 3600), mm = Math.floor(sec % 3600 / 60), ss = sec % 60; return hh ? hh + 'h ' + (mm < 10 ? '0' : '') + mm + 'min' : mm ? mm + 'min ' + (ss < 10 ? '0' : '') + ss + 's' : ss + 's'; }
  function pedidoRows() {
    var h = '<h3>Pedidos do Seu Tião</h3>', p = S.pedido;
    if (p) {
      var def = L.PEDIDOS.filter(function (o) { return o.id === p.id; })[0], rdy = L.pedidoReady(S);
      return h + item('🛵 ' + def.name, rdy ? 'Entregue! O Seu Tião está com o seu pagamento.' : 'Volta em <span id="pedLeft">' + durFine(p.left) + '</span> · paga ' + fmt(p.grana) + ' grana' + (def.mates ? ' + ' + def.mates + ' Mate Tigrão' : ''), rdy ? btn('+' + fmt(p.grana), 'pedido-collect', 'on') : '');
    }
    h += '<p class="hint">Um pedido de cada vez. O tempo corre mesmo com o jogo fechado.</p>';
    L.PEDIDOS.forEach(function (o) { h += item('🛵 ' + o.name + ' · ' + pedidoLabel(L.pedidoSecs(S, o.id)), o.txt + ' Paga ' + fmt(L.pedidoPay(S, o.id)) + ' grana' + (o.mates ? ' + ' + o.mates + ' Mate Tigrão' : ''), btn('Aceitar', 'pedido-' + o.id)); });
    return h;
  }
  /* ---------- Negócios cariocas (docs/SPEC.md) ---------- */
  // Praça dos Negócios (owner, 3 Dec): no chase on this tab, all businesses as stalls in one square. docs/SPEC.md.
  var bizSel = '', bizSig = '', bizMsg = '';
  var BIZ_SHORT = { lojarosa: 'Loja da Rosa', casashows: 'Casa de Shows', fantasias: 'Fantasias', bistro: 'Bistrô', cantina: 'Cantina', emporio: 'Empório', cafemirante: 'Café Mirante', boutique: 'Boutique', box25: 'Box na 25', padoca: 'Padoca', yaki: 'Yakisoba', truck: 'Food Truck', moto: 'Motoboys', cowork: 'Coworking', frutas: 'Frutas', brecho: 'Brechó', bike: 'Bicicletaria', galeria: 'Galeria', mochi: 'Mochi', atelie: 'Ateliê', omakase: 'Omakase', livraria: 'Livraria', standup: 'Stand-up', artesanato: 'Embu', mate: 'Mate', farinha: 'Farinha', acai: 'Açaí', pastel: 'Pastel', verde: 'Plantas', cadeira: 'Cadeiras', camelo: 'Camelô', jornal: 'Banca', podrao: 'Podrão', salao: 'Salão', rifa: 'Rifa', roda: 'Samba', barracao: 'Barracão', cafe: 'Café', camarote: 'Camarote', barca: 'Lanchonete', estudio: 'Estúdio' };
  function bizArt(d) { var im = IMG['biz-' + d.id]; return im ? '<img class="biz-art" src="' + im.src + '" alt="' + d.name + '">' : ''; }
  function lote(id, cls, img, emoji, name, tag, bubble, alert) {
    return '<div class="lote ' + cls + '"><button class="lote-b" data-act="lot-' + id + '" aria-label="' + name + ': ' + tag.replace(/<[^>]*>/g, '') + '">' +
      (img ? '<img src="' + img.src + '" alt="">' : '<span class="lote-emoji">' + emoji + '</span>') +
      '<b>' + name + '</b><small>' + tag + '</small></button>' + (L.bizDecPending(S, id) ? '<span class="lote-up decide" title="Decisão esperando">❓ Decidir</span>' : canUp(id) ? '<span class="lote-up" title="Dá pra melhorar">⬆ Melhorar</span>' : '') + (alert ? '<span class="lote-ev" aria-hidden="true">❗</span>' : '') + (bubble || '') + '</div>';
  }
  // Can the player pay for an improvement here (upgrade or hiring the manager)? Used by the plaza alert and the tab dot.
  function canUp(id) {
    if (id === 'quiosque') return !L.spSold(S) && !inSP() && S.grana >= L.kioskUpgradeCost(S) || (!S.sp && !S.kioskMgr && S.kioskLevel >= L.KIOSK_MGR.level && S.grana >= L.KIOSK_MGR.cost);
    var b = L.bizGet(S, id); if (!b || !L.bizHere(S).some(function (d) { return d.id === id; })) return false;
    var up = L.bizUpCost(S, id);
    return (up > 0 && S.grana >= up) || ((!S.sp || inSP()) && !b.mgr && b.lvl >= L.BIZ_MGR_LEVEL && S.grana >= L.bizMgrCost(id, S));
  }
  function inSP() { return !!S.sp && S.sp.city === 'sp'; }
  function upCount() { return ['quiosque'].concat(L.BIZ.map(function (d) { return d.id; })).filter(canUp).length; }
  function decCount() { return L.bizHere(S).filter(function (d) { return L.bizDecPending(S, d.id) > 0; }).length; }
  function coin(act, v) { return v > 0 ? '<button class="lote-coin" data-act="' + act + '" aria-label="Recolher ' + fmt(v) + ' grana">💰 ' + fmt(v) + '</button>' : ''; }
  // After the São Paulo choice the Rio businesses are the holding's, or the Sargento's.
  function spBanner() {
    if (!S.sp) return '';
    var spw = fmt(Math.floor(L.spWallet(S, 'sp'))), rever = '<br>' + btn('🎬 Rever a mudança', 'sp-rever');
    if (L.spSold(S)) return '<div class="praca-msg" role="status">🛋️ O Sargento Peixoto é o dono de tudo no Rio. Você recebeu ' + fmt(S.sp.sale) + ' à vista. Carteira de São Paulo: ' + spw + '.' + rever + '</div>';
    return '<div class="praca-msg" role="status">🏢 Rosângela Participações manda ' + fmt(Math.round(L.holdingHourly(S))) + ' grana/hora para São Paulo (já mandou ' + fmt(S.sp.paid) + '). Carteira de São Paulo: ' + spw + '.' + rever + '</div>';
  }
  function praca() {
    if (L.spSold(S) && !inSP()) return '<div class="praca"><div class="praca-top"><div><b>Praça dos Negócios</b><small>vendida</small></div></div>' + spBanner() + '<p class="hint">Os negócios de São Paulo aparecem quando a Rosângela está numa fase de lá.</p></div>';
    var sp = inSP(), held = !!S.sp && !sp, rate = L.bizTotalRate(S), kr = sp ? 0 : L.kioskNow(S) * (S.kioskMgr ? 1 - L.KIOSK_MGR.cut : 1);
    var total = L.bizStockTotal(S) + (S.kioskMgr || sp ? 0 : S.kioskStock);
    var h = '<div class="praca"><div class="praca-top"><div><b>' + (sp ? 'Praça de São Paulo' : 'Praça dos Negócios') + '</b><small>' + fmt(Math.round(held ? L.holdingHourly(S) : rate + kr)) + (held ? ' grana/hora para São Paulo' : ' grana/hora') + (total ? ' · nos caixas: ' + fmt(total) : '') + '</small></div>' +
      (held ? '' : btn('Recolher tudo', 'pr-all', total ? 'on' : 'off')) + '</div>';
    h += spBanner();
    var nUp = upCount();
    if (nUp) h += '<div class="praca-up" role="status">⬆ Você tem grana para melhorar ' + (nUp === 1 ? '1 negócio' : nUp + ' negócios') + '</div>';
    var nDec = decCount();
    if (nDec) h += '<div class="praca-up" role="status">❓ ' + (nDec === 1 ? '1 negócio espera' : nDec + ' negócios esperam') + ' uma decisão sua</div>';
    if (bizMsg) h += '<div class="praca-msg" role="status">' + bizMsg + '</div>';
    h += '<div class="praca-ceu' + (sp ? ' sp' : '') + '" aria-hidden="true"></div><div class="praca-chao">';
    var rdy = L.pedidoReady(S);
    if (sp) h += lote('vendinha', 'central', IMG['barraca-camelo'], '🧉', 'Camelô do Terminal', 'Mate e Biscoito', '', false);
    if (!sp) h += lote('quiosque', 'central', IMG.quiosque, '🥥', 'Quiosque do Tião', 'Nível ' + S.kioskLevel + (S.kioskMgr ? ' · 👔' : '') + (rdy ? ' · pedido entregue!' : ''), S.kioskMgr || S.sp ? '' : coin('collect', S.kioskStock), rdy);
    L.bizHere(S).forEach(function (d) {
      var b = L.bizGet(S, d.id), img = IMG['barraca-' + d.id] || IMG['biz-' + d.id], cls = (IMG['barraca-' + d.id] ? '' : 'foto ');
      if (b) h += lote(d.id, cls, img, d.emoji, BIZ_SHORT[d.id], 'Nível ' + b.lvl + (b.mgr ? ' · 👔' : ''), b.mgr || held ? '' : coin('bz-col-' + d.id, b.stock), !!b.ev);
      else if (!L.bizLocked(S, d)) h += lote(d.id, cls + 'venda' + (S.grana >= d.open ? ' pode' : ''), img, d.emoji, BIZ_SHORT[d.id], 'Abrir: ' + fmt(d.open), '', false);
      else h += lote(d.id, cls + 'fechado', img, d.emoji, BIZ_SHORT[d.id], d.camelo && L.openPhases(S) >= d.fase ? '🔒 item 20 do Camelô' : d.moves && L.openPhases(S) >= d.fase ? '🔒 precisa da Loja' : '🔒 fase ' + d.fase, '', false);
    });
    return h + '</div><p class="hint">Toque numa barraca para cuidar dela. Cada uma guarda até ' + L.BIZ_CAP_H + 'h de vendas (as decisões mudam isso).</p></div>';
  }
  function cameloRows() { // Camelô do Terminal upgrades: São Paulo only, every SP phase (L.CAMELO_UP)
    var own = L.CAMELO_UP.filter(function (c) { return L.hasCamelo(S, c.id); }).length, h = '<h3>Melhorias do Camelô · ' + own + ' de ' + L.CAMELO_UP.length + '</h3><p><small>Cada uma vale em todas as fases de São Paulo. "Original do terminal, freguesa!"</small></p>' +
      (L.bizGet(S, 'lojarosa') ? '<div class="praca-msg" role="status">🏬 A Rosângela agora é lojista! ' + btn('Ver a Loja da Rosângela', 'lot-lojarosa', 'on') + '</div>' : '<p><small>🏬 Com as outras ' + (L.CAMELO_UP.length - 1) + ' melhorias, o último item abre a loja dela.</small></p>');
    L.CAMELO_UP.forEach(function (c) {
      var got = L.hasCamelo(S, c.id), wait = c.opens && !got && !L.CAMELO_UP.every(function (x) { return x === c || L.hasCamelo(S, x.id); });
      h += item(c.name, c.txt + (got ? '' : ' · ' + fmt(c.cost) + ' grana') + (wait ? ' · precisa das outras ' + (L.CAMELO_UP.length - 1) : ''), got ? '<span class="fx">✅ ' + (c.opens ? 'Aberta' : 'Comprado') + '</span>' : btn(c.opens ? 'Abrir a loja' : 'Comprar', 'cam-' + c.id, S.grana >= c.cost && !wait ? '' : 'off'), 'item-cam-' + c.id, ''); // art: art-src/camelo, 11 Dec
    });
    return h;
  }
  function snackRows() { // Seu Tião in Rio; the Camelô do Terminal in São Paulo charges L.SP_SNACK times more
    var mc = L.mateCost(S, 5), bc = L.biscoitoCost(S), biscOk = S.grana >= bc && S.pique < L.PIQUE_MAX;
    return item('5 Mate Tigrão', 'Recupera ' + (L.has(S, 'pochete') ? 75 : 60) + '% da vida quando aperta · ' + fmt(mc) + ' grana', btn('Pedir', 'mates', S.grana >= mc ? '' : 'off'), 'item-mate')
      + item('Biscoito Bobo', '+1h de pique (até 8h) · ' + fmt(bc) + ' grana. Cuidado com os pombos!', btn('Pedir', 'biscoito', biscOk ? '' : 'off'), 'biscoito-bobo');
  }
  function pracaBack() { return '<div class="praca-volta">' + btn('← Voltar à praça', 'lot-', '') + '</div>' + (bizMsg ? '<div class="praca-msg" role="status">' + bizMsg + '</div>' : ''); }
  function bizDecisions(d, b) {
    var h = '<div class="biz-dec"><h4>Decisões do negócio</h4>';
    L.BIZ_DEC_LVL.forEach(function (lv, i) {
      var names = L.BIZ_DEC_NAMES[d.id][i], got = L.bizPick(b, i), title = L.BIZ_DEC_TITLE[i];
      if (b.lvl < lv) { h += '<div class="dec fechada"><b>🔒 ' + title + '</b><small>Decisão no nível ' + lv + '</small></div>'; return; }
      h += '<div class="dec' + (got ? '' : ' aberta') + '"><b>' + title + (got ? ': ' + names[got - 1] + ' ✓' : ': escolha um caminho') + '</b>';
      [1, 2].forEach(function (p) {
        var act = 'bz-dec-' + d.id + '-' + i + p, txt = L.BIZ_DEC_TXT[i][p - 1];
        if (!got) h += '<div class="dec-op">' + btn(names[p - 1], act) + '<small>' + txt + '</small></div>';
        else if (p === got) h += '<small>' + txt + '</small>';
        else { var c = L.bizDecCost(S, d.id, i); h += '<div class="dec-op">' + btn('Reformar: ' + names[p - 1] + ' · ' + fmt(c), act, S.grana >= c ? '' : 'off') + '<small>' + txt + '</small></div>'; }
      });
      h += '</div>';
    });
    return h + '</div>';
  }
  function bizPage(d) {
    var b = L.bizGet(S, d.id), name = d.emoji + ' ' + d.name, h = '<h3>' + d.name + '</h3>';
    if (!b) {
      if (d.camelo && L.openPhases(S) >= d.fase) return h + '<div class="biz locked">' + bizArt(d) + item('🔒 ' + d.name, 'Abre com o último item do Camelô do Terminal, depois das outras ' + (L.CAMELO_UP.length - 1) + ' melhorias (' + L.CAMELO_UP.filter(function (c) { return L.hasCamelo(S, c.id); }).length + ' de ' + (L.CAMELO_UP.length - 1) + ')', '') + '</div>';
      if (d.moves && L.openPhases(S) >= d.fase && L.bizLocked(S, d)) return h + '<div class="biz locked">' + bizArt(d) + item('🔒 ' + d.name, 'A Loja da Rosângela se muda pro Shopping Jardim Imperial: abra a loja primeiro (item 20 do Camelô do Terminal). O nível e o gerente vão com ela e a renda triplica.', '') + '</div>';
      if (L.openPhases(S) < d.fase) return h + '<div class="biz locked">' + bizArt(d) + item('🔒 ' + d.name, 'Abre na fase ' + d.fase + ' do Caminho do Rolê (' + L.openPhases(S) + ' abertas)', '') + '</div>';
      return h + '<div class="biz">' + bizArt(d) + item(name, 'Rende ' + fmt(d.base) + '/hora no começo · abrir: ' + fmt(d.open) + ' grana', btn('Abrir', 'bz-open-' + d.id, S.grana >= d.open ? '' : 'off')) + '</div>';
    }
    var r = L.bizRate(S, d.id), up = L.bizUpCost(S, d.id), held = !!S.sp && !d.sp, part = held ? L.SP.share : 1;
    if (L.spSold(S) && !d.sp) return h + '<div class="biz">' + bizArt(d) + item(name, 'Agora é do Sargento Peixoto.', '') + '</div>';
    h += '<div class="biz">' + bizArt(d);
    h += item(name, 'Nível ' + b.lvl + ' · ' + fmt(r) + '/hora' + (L.bizNow(S, d.id) < r ? ' (vendendo metade: resolva o perrengue)' : '') + (held ? ' · 🏢 na holding: ' + fmt(Math.round(r * part)) + '/hora vão para São Paulo' : b.mgr ? ' · 👔 gerente recolhe (' + Math.round(100 * L.bizCut(S, d.id)) + '%)' : ' · no caixa: ' + fmt(b.stock) + (b.stock >= r * L.bizCapH(S, d.id) ? ' (cheio!)' : ' (guarda ' + L.bizCapH(S, d.id) + ' h)')), b.mgr || held ? '' : btn('Recolher', 'bz-col-' + d.id, b.stock > 0 ? '' : 'off'));
    if (b.ev) h += '<div class="biz-ev"><b>❗ ' + d.ev.title + '</b><div>' + btn(d.ev.a + ' (+' + fmt(Math.round(r * part * d.ev.ah)) + ')', 'bz-eva-' + d.id) + btn(d.ev.b + ' (' + Math.round(100 * d.ev.p) + '%: +' + fmt(Math.round(r * part * d.ev.bh)) + ')', 'bz-evb-' + d.id) + '</div><small>' + (b.mgr || held ? 'Se arriscar e der errado, paga meia hora de vendas de prejuízo.' : 'Se arriscar e der errado, perde metade do caixa.') + '</small></div>';
    h += '<div class="biz-acts">' + (up ? btn('Melhorar · ' + fmt(up), 'bz-up-' + d.id, S.grana >= up ? '' : 'off') : '<span class="hint">Nível máximo</span>') +
      (!held && !b.mgr && b.lvl >= L.BIZ_MGR_LEVEL ? btn('Contratar gerente · ' + fmt(L.bizMgrCost(d.id, S)), 'bz-hire-' + d.id, S.grana >= L.bizMgrCost(d.id, S) ? '' : 'off') : '') + '</div></div>';
    return h + bizDecisions(d, b) + '<p>Vende sozinho, até com o jogo fechado. No nível ' + L.BIZ_MGR_LEVEL + ' dá para contratar um gerente, que recolhe e fica com uma parte.</p>';
  }
  function pracaAll() { var t = L.bizCollectAll(S); if (!S.kioskMgr && !inSP()) t += L.collectKiosk(S); if (t) { bizMsg = 'Recolhido: +' + fmt(t) + ' grana'; pop('+' + fmt(t), '#97C459', 44, 360, 200); } return t > 0; }
  function bizAct(a) {
    var m = a.split('-'), k = m[1], id = m[2], d = null;
    L.BIZ.forEach(function (x) { if (x.id === id) d = x; });
    if (k === 'all') { var t = L.bizCollectAll(S); if (t) pop('+' + fmt(t), '#97C459', 44, 360, 200); return t > 0; }
    if (!d) return false;
    if (k === 'open') { var ok = L.bizOpen(S, id); if (ok) { bizMsg = '🎉 Inaugurou: ' + d.name + '!'; hit('biz-open-' + id); pop('NOVO NEGÓCIO!', '#FAC775', 36, 360, 200); $('tvLine').textContent = '"Inaugurou: ' + d.name + '! O empreendedorismo carioca não para!"'; } return ok; }
    if (k === 'up') return L.bizUpgrade(S, id);
    if (k === 'dec') {
      var slot = +m[3][0], pick = +m[3][1], done = L.bizDecide(S, id, slot, pick);
      if (done) { bizMsg = 'Decidido: ' + L.BIZ_DEC_NAMES[id][slot][pick - 1] + '!'; hit('biz-dec-' + id); $('tvLine').textContent = '"' + d.name + ' muda de rumo: ' + L.BIZ_DEC_NAMES[id][slot][pick - 1] + '!"'; }
      return done;
    }
    if (k === 'col') { var g = L.bizCollect(S, id); if (g) bizMsg = d.name + ': +' + fmt(g) + ' grana'; if (g) pop('+' + fmt(g), '#97C459', 40, 360, 200); return g > 0; }
    if (k === 'hire') { var hired = L.bizHire(S, id); if (hired) { hit('biz-mgr-' + id); pop('GERENTE!', '#85B7EB', 36, 360, 200); } return hired; }
    var res = L.bizChoose(S, id, k === 'eva' ? 'a' : 'b'); if (!res) return false;
    bizMsg = (res.win ? '+' + fmt(res.grana) + ' grana · ' : 'Ih... ') + res.text;
    pop(res.win ? '+' + fmt(res.grana) : 'IH...', res.win ? '#97C459' : '#E24B4A', 40, 360, 200);
    $('tvLine').textContent = '"' + d.name + ': ' + res.text + '"';
    return true;
  }
  function pedidoLabel(secs) { var hh = Math.floor(secs / 3600), mm = Math.round(secs % 3600 / 60); return hh ? hh + ' h' + (mm ? ' ' + mm + ' min' : '') : mm + ' min'; }
  var pedSig = '';
  function pedidoTick() {
    var rdy = L.pedidoReady(S), qb = document.querySelector('#tabs [data-t="quiosque"]');
    var evs = L.bizEvents(S);
    var ups = upCount();
    if (qb) qb.classList.toggle('has', rdy || evs > 0 || ups > 0 || decCount() > 0);
    // refresh the businesses list when an event appears, and every 15 s for the cash registers
    var bs = evs + ':' + ups + ':' + Math.floor(Date.now() / 15000);
    if (bs !== bizSig) { bizSig = bs; if (current === 'quiosque') renderPanel(); }
    var sig = (S.pedido ? S.pedido.id : '') + rdy;
    if (sig !== pedSig) { pedSig = sig; if (current === 'quiosque') renderPanel(); }
    var el = document.getElementById('pedLeft'); if (el && S.pedido) el.textContent = durFine(S.pedido.left);
  }
  /* ---------- Amigos e ranking (docs/SPEC.md) ---------- */
  var rankMetric = 'level', pendingInvite = null;
  function newPid() { return (Math.random().toString(36) + '000000').slice(2, 10); }
  function ageText(t) {
    var m = Math.max(0, Math.floor(Date.now() / 60000) - t);
    return m < 60 ? 'agora há pouco' : m < 2880 ? 'há ' + Math.floor(m / 60) + ' h' : 'há ' + Math.floor(m / 1440) + ' dias';
  }
  function friendsSection() {
    var pf = S.profile, h = '<h3>Amigos e ranking</h3>';
    h += item(pf.nick ? 'Você: ' + pf.nick : 'Escolha seu apelido', pf.nick ? 'Mande seu código para os amigos entrarem no seu ranking.' : 'Para entrar no ranking com os amigos.', btn(pf.nick ? 'Meu código' : 'Apelido', pf.nick ? 'mycode' : 'nick', 'on'));
    h += item('Adicionar um amigo', 'Cole o código ou o link que ele mandou.', btn('Adicionar', 'addfriend'));
    h += '<div class="rank-chips">' + L.RANK_METRICS.map(function (m) { return '<button class="btn' + (m.id === rankMetric ? ' on' : '') + '" data-act="rank-' + m.id + '">' + m.name + '</button>'; }).join('') + '</div>';
    var rows = L.ranking(S, rankMetric, Date.now());
    if (rows.length <= 1) h += '<p class="hint">Ainda sem amigos no ranking. Mande o seu código e peça o deles: cada um cola o código do outro.</p>';
    rows.forEach(function (r) {
      h += '<div class="item rank-row' + (r.me ? ' me' : '') + '"><div class="rank-pos">' + r.rank + 'º</div><div class="item-txt"><b>' + r.nick + (r.me ? ' (você)' : '') + '</b><small>' +
        fmt(r.value) + ' · ' + (r.me ? 'agora' : 'código ' + ageText(r.t)) + '</small></div>' + (r.me ? '' : '<button class="btn" data-act="unfriend-' + r.pid + '" aria-label="Tirar do ranking">✕</button>') + '</div>';
    });
    return h + '<p class="hint">Ranking entre amigos, na confiança: os números vêm do código de cada um. Para atualizar, peça um código novo.</p>';
  }
  function nickModal() {
    showModal('Seu apelido', '<p>De 3 a 16 letras, números, _ ou -. Os amigos veem esse nome no ranking.</p><p><input id="nickIn" maxlength="24" value="' + (S.profile.nick || '') + '" autocomplete="off" style="width:100%;box-sizing:border-box;font:inherit;padding:8px;border:2px solid #2C2C2A;border-radius:8px"></p><p id="nickErr" class="hint"></p><p><button class="btn primary" type="button" id="nickOk">Salvar</button></p>');
    $('nickOk').onclick = function () {
      if (!L.setProfile(S, $('nickIn').value, newPid())) { $('nickErr').textContent = 'Esse apelido não vale. Use de 3 a 16 letras, números, _ ou -, sem palavrão.'; return; }
      save(); $('modal').hidden = true; renderPanel(); notePlay();
    };
  }
  function codeModal() {
    var code = L.profileCode(S, Date.now()), link = (SITE.shareUrl || (location.origin + location.pathname)) + '?amigo=' + code;
    var txt = 'Entra no meu ranking do Rolê! Eu sou o ' + S.profile.nick + ', nível ' + S.level + '. Abre o link e toca em Adicionar:';
    showModal('Meu código de amigo', '<p><a class="btn primary" href="https://wa.me/?text=' + encodeURIComponent(txt + ' ' + link) + '" target="_blank" rel="noopener">Mandar pelo WhatsApp</a></p><p>Ou copie o código:</p><p><input id="codeOut" readonly value="' + code + '" style="width:100%;box-sizing:border-box;font:inherit;padding:8px;border:2px solid #2C2C2A;border-radius:8px"></p><p><button class="btn" type="button" id="codeCopy">Copiar</button> <button class="btn" type="button" id="codeNick">Trocar apelido</button></p><p><small>O código mostra seu apelido, nível, fase, grana total, conquistas, recorde de altinha e dias seguidos. Nada mais.</small></p>');
    $('codeCopy').onclick = function () { var el = $('codeOut'); el.select(); try { if (navigator.clipboard) navigator.clipboard.writeText(code); else document.execCommand('copy'); $('codeCopy').textContent = 'Copiado!'; } catch (e) { $('codeCopy').textContent = 'Copie à mão'; } };
    $('codeNick').onclick = nickModal;
  }
  function addFriendResult(res) {
    if (!res.ok) return res.why === 'self' ? 'Esse é o seu próprio código.' : res.why === 'full' ? 'Lista cheia (' + L.FRIENDS_MAX + ' amigos). Tire alguém antes.' : 'Código inválido. Copie de novo, inteiro (começa com ROLE1).';
    return '';
  }
  function friendOk(res) {
    hit('friend-add'); save(); $('modal').hidden = true;
    $('tvLine').textContent = '"' + res.entry.nick + ' ' + (res.updated ? 'atualizou o código e subiu no seu ranking!' : res.old ? 'já estava no seu ranking com um código mais novo.' : 'entrou no seu ranking de amigos!') + '"';
    renderPanel(); notePlay();
    if (!S.profile.nick) setTimeout(nickModal, 250);
  }
  function addFriendModal() {
    if (!S.profile.nick) { nickModal(); return; }
    showModal('Adicionar um amigo', '<p>Cole aqui o código (ou o link) que seu amigo mandou.</p><p><input id="friendIn" autocomplete="off" placeholder="ROLE1.…" style="width:100%;box-sizing:border-box;font:inherit;padding:8px;border:2px solid #2C2C2A;border-radius:8px"></p><p id="friendErr" class="hint"></p><p><button class="btn primary" type="button" id="friendOk">Adicionar</button></p>');
    $('friendOk').onclick = function () { var res = L.addFriend(S, $('friendIn').value); if (!res.ok) { $('friendErr').textContent = addFriendResult(res); return; } friendOk(res); };
  }
  function offerInvite() {
    if (!pendingInvite) return;
    var e = pendingInvite; pendingInvite = null;
    showModal('Convite do Rolê', '<p><b>' + e.nick + '</b> (nível ' + e.level + ') quer você no ranking de amigos.</p><p><button class="btn primary" type="button" id="invOk">Adicionar ' + e.nick + '</button></p>');
    $('invOk').onclick = function () { var res = L.addFriend(S, inviteRaw); if (!res.ok) { showModal('Convite', '<p>' + addFriendResult(res) + '</p>'); return; } friendOk(res); };
  }
  var inviteRaw = '';
  function inviteFromUrl() {
    var m = /[?&]amigo=([^&#]+)/.exec(location.search); if (!m) return;
    inviteRaw = decodeURIComponent(m[1]); var e = L.parseCode(inviteRaw);
    try { history.replaceState(null, '', location.pathname); } catch (x) { /* fine */ }
    if (!e || (S.profile && e.pid === S.profile.pid)) return;
    pendingInvite = e;
    var tries = 0, w = setInterval(function () { tries += 1; if (tries > 120) clearInterval(w); else if (!document.querySelector('.intro') && $('modal').hidden) { clearInterval(w); offerInvite(); } }, 500);
  }

  /* ---------- Conquistas: UX (docs/SPEC.md "Conquistas: melhor UX") ---------- */
  var conqOpen = null, conqDoneOpen = false; // null = open by itself when something is ready
  function conqRow(c, kind) {
    var hv = Math.min(c.have(S), c.need), pct = Math.round(100 * L.conqProgress(S, c));
    if (kind === 'done') return '<div class="item conq done"><div class="item-txt"><b>🏆 ' + c.name + '</b><small><i>O Bafafá: “' + c.head + '”</i></small></div></div>';
    return '<div class="item conq' + (kind === 'ready' ? ' ready' : '') + '"><div class="item-txt"><b>' + c.name + '</b><small>' + c.txt + ' · prêmio ' + fmt(c.grana) + '</small>' +
      '<div class="bar thin"><i class="xp" style="width:' + pct + '%"></i></div>' +
      '<small>' + (kind === 'ready' ? 'Pronta!' : pct + '% · faltam ' + fmt(c.need - hv)) + '</small></div>' + (kind === 'ready' ? btn('+' + fmt(c.grana), 'conq-' + c.id, 'on') : '') + '</div>';
  }
  function conqSection() {
    var ready = [], prog = [], done = [];
    L.CONQ.forEach(function (c) { (L.conqDone(S, c.id) ? done : L.conqReady(S, c.id) ? ready : prog).push(c); });
    prog.sort(function (x, y) { return L.conqProgress(S, y) - L.conqProgress(S, x); });
    var open = conqOpen === null ? ready.length > 0 : conqOpen, total = L.CONQ.length, sum = ready.reduce(function (n, c) { return n + c.grana; }, 0);
    var h = '<details class="conq-box"' + (open ? ' open' : '') + '><summary><span>🏆 Conquistas</span><b>' + done.length + ' de ' + total + '</b>' + (ready.length ? '<em class="conq-badge">' + ready.length + ' para pegar</em>' : '') + '</summary>' +
      '<div class="bar thin"><i class="xp" style="width:' + Math.round(100 * done.length / total) + '%"></i></div>';
    if (ready.length > 1) h += '<p>' + btn('Pegar todas (+' + fmt(sum) + ')', 'conq-all', 'on') + '</p>';
    ready.forEach(function (c) { h += conqRow(c, 'ready'); });
    if (prog.length) { h += '<h4>Em andamento</h4>'; prog.forEach(function (c) { h += conqRow(c, 'prog'); }); }
    if (done.length) { h += '<details class="conq-done"' + (conqDoneOpen ? ' open' : '') + '><summary>Já conquistadas (' + done.length + ')</summary>'; done.forEach(function (c) { h += conqRow(c, 'done'); }); h += '</details>'; }
    if (!ready.length && !prog.length) h += '<p class="hint">Todas conquistadas! 🎉</p>';
    return h + '</details>';
  }
  function conqTeaser() {
    var ready = L.conqClaimable(S), nx = L.conqNext(S);
    if (!ready && !nx) return '';
    var h = '<div class="daily conq-tease"><div class="daily-row"><div><span><b>🏆 ' + (ready ? (ready === 1 ? 'Conquista pronta!' : ready + ' conquistas prontas!') : 'Próxima conquista: ' + nx.name) + '</b></span>';
    if (!ready) h += '<div class="bar thin"><i class="xp" style="width:' + Math.round(100 * L.conqProgress(S, nx)) + '%"></i></div><small>' + nx.txt + ' · ' + Math.round(100 * L.conqProgress(S, nx)) + '%</small>';
    else h += '<small>Toque para pegar o prêmio e sair no Bafafá.</small>';
    return h + '</div>' + btn(ready ? 'Pegar' : 'Ver', 'goto-turma', ready ? 'on' : '') + '</div></div>';
  }
  function conqNews(items, total) {
    var shown = items.slice(0, 3).map(function (c) { return '<h3 class="cn-head">' + c.head + '</h3>'; }).join('') + (items.length > 3 ? '<p class="cn-more">e mais ' + (items.length - 3) + ' conquistas</p>' : '');
    showModal(items.length > 1 ? 'Conquistas!' : 'Conquista: ' + items[0].name, '<div class="conq-news"><div class="cn-mast">O BAFAFÁ · EXTRA</div>' + shown + '<p class="cn-prize">+' + fmt(total) + ' de grana</p></div>');
  }
  /* ---------- Eventos de data: Réveillon e Carnaval ---------- */
  // Local QA only: ?evdate=2026-12-28 pretends it is that day for the events (never on the live site).
  function evToday() { var m = isLocal && /[?&]evdate=(\d{4}-\d\d-\d\d)/.exec(location.search); return m ? m[1] : today(); }
  var evNow = null, evSig = '', evParts = [], evNext = 0;
  function evRefresh() {
    evNow = L.evEnter(S, evToday());
    if (evNow) {
      if (!meta.evSeen) meta.evSeen = {};
      if (!meta.evSeen[evNow.key]) { meta.evSeen[evNow.key] = 1; save(); hit('ev-start-' + evNow.id); evIntro(evNow); }
    }
    var ready = evNow ? L.evReady(S, evToday()) : 0;
    return evNow ? evNow.key + ':' + ready + ':' + L.evGoals(S, evNow).map(function (g) { return g.claimed ? 'c' : Math.floor(g.have * 10 / g.need); }).join('') : 'none:' + (L.eventNext(evToday()) || {}).in;
  }
  function evIntro(a) {
    var E = L.EVENTS[a.id];
    var run = function () { showModal(E.emoji + ' ' + E.name, '<div class="conq-news"><div class="cn-mast">O BAFAFÁ · EXTRA</div><h3 class="cn-head">' + E.head + '</h3><p>' + E.intro + '</p><p class="cn-more">Metas na aba Rolê · faltam ' + a.left + (a.left === 1 ? ' dia' : ' dias') + '</p></div>'); };
    var w = setInterval(function () { if (!document.querySelector('.intro') && $('modal').hidden) { clearInterval(w); run(); } }, 700);
  }
  function eventCard() {
    if (evNow) {
      var E = L.EVENTS[evNow.id], gs = L.evGoals(S, evNow), tr = S.ev[evNow.key].trophy;
      var h = '<div class="daily evcard ' + evNow.id + '"><b>' + E.emoji + ' ' + E.name + '</b> <small>· ' + (evNow.left === 1 ? 'último dia!' : 'faltam ' + evNow.left + ' dias') + (tr ? ' · 🏆 troféu conquistado' : '') + '</small>';
      gs.forEach(function (g) {
        h += '<div class="daily-row"><div><span>' + g.txt + '</span><div class="bar thin"><i class="xp" style="width:' + Math.round(100 * g.have / g.need) + '%"></i></div><small>' + (g.claimed ? 'Feito ✓' : fmt(g.have) + ' de ' + fmt(g.need) + ' · prêmio ' + fmt(g.prize)) + '</small></div>' + (g.ready ? btn('+' + fmt(g.prize), 'ev-' + g.id, 'on') : '') + '</div>';
      });
      return h + (tr ? '' : '<small>Cumpra todas e ganhe o Troféu + ' + fmt(L.evTrophyPrize(S)) + ' de grana.</small>') + '</div>';
    }
    var nx = L.eventNext(evToday());
    if (nx && nx.in <= 21) return '<div class="daily evcard soon"><small>' + L.EVENTS[nx.id].emoji + ' Próximo evento: <b>' + nx.name + '</b> começa em ' + nx.in + (nx.in === 1 ? ' dia' : ' dias') + '.</small></div>';
    return '';
  }
  function trophyBlock() {
    var tr = L.evTrophies(S); if (!tr.length) return '';
    return '<h3>Troféus de evento</h3><div class="trophies">' + tr.map(function (x) { return '<span class="trophy" title="' + x.name + ' ' + x.year + '">' + x.emoji + '<small>' + x.name + ' ' + x.year + '</small></span>'; }).join('') + '</div>';
  }
  // Fireworks for the Réveillon, confetti for the Carnaval: drawn over the scene, never in the way of the buttons.
  function drawEventFx(dt) {
    if (!evNow) { evParts.length = 0; return; }
    if (evNow.id === 'reveillon') {
      evNext -= dt;
      if (evNext <= 0) {
        evNext = 500 + Math.random() * 900; var bx = 60 + Math.random() * (W - 120), by = 30 + Math.random() * 90, hue = Math.floor(Math.random() * 360);
        for (var i = 0; i < 26; i++) { var an = i / 26 * Math.PI * 2, sp = 0.05 + Math.random() * 0.06; evParts.push({ x: bx, y: by, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, life: 900, max: 900, c: 'hsl(' + hue + ',95%,65%)', r: 3 }); }
      }
    } else if (evParts.length < 36 && Math.random() < dt / 60) {
      evParts.push({ x: Math.random() * W, y: -8, vx: (Math.random() - 0.5) * 0.04, vy: 0.04 + Math.random() * 0.05, life: 9000, max: 9000, c: ['#E24B4A', '#FAC775', '#97C459', '#5AA9E6', '#E88AC7'][Math.floor(Math.random() * 5)], r: 4, rect: true });
    }
    for (var k = evParts.length - 1; k >= 0; k--) {
      var q = evParts[k]; q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; if (!q.rect) q.vy += dt * 0.00007;
      if (q.life <= 0 || q.y > H + 10) { evParts.splice(k, 1); continue; }
      cx.globalAlpha = Math.min(0.9, q.life / q.max * 1.4); cx.fillStyle = q.c;
      if (q.rect) cx.fillRect(q.x, q.y, q.r * 1.4, q.r * 0.8); else { cx.beginPath(); cx.arc(q.x, q.y, q.r, 0, 6.3); cx.fill(); }
    }
    cx.globalAlpha = 1;
  }
  var conqSig = '', conqSigRole = '';
  var altGame = null;
  // Roda de Altinha v2 (owner 2026-12-02: "Melhore a dinâmica da altinha tb"). Pure helpers, checked by the self-test.
  var ALT = { ground: 338, top0: 226, top1: 262, half0: 15, half1: 9, shrinkAt: 40, chapeu: 3, pipaAt: 5, ventoAt: 12, saveAt: 15 };
  function altZone(pts) {
    var k = Math.min(1, Math.max(0, pts) / ALT.shrinkAt);
    return { top: Math.round(ALT.top0 + (ALT.top1 - ALT.top0) * k), bot: ALT.ground, half: ALT.half0 + (ALT.half1 - ALT.half0) * k };
  }
  function altJudge(y, pts) {
    var z = altZone(pts);
    if (!(y >= z.top && y <= z.bot)) return 'miss';
    return Math.abs(y - (z.top + z.bot) / 2) <= z.half ? 'mosca' : 'ok';
  }
  function altPoints(kind, streak) { return kind === 'mosca' ? (streak > 0 && streak % ALT.chapeu === 0 ? 3 : 2) : kind === 'ok' ? 1 : 0; }
  function altinhaOpen() {
    if (altGame) return;
    var W2 = 320, H2 = 380, GROUND = ALT.ground, R = 22, BX = 190;
    var box = document.createElement('div'); box.className = 'alt-over';
    box.innerHTML = '<div class="alt-card"><div class="alt-top"><b>⚽ Roda de Altinha</b><button class="btn" type="button" data-alt="close" aria-label="Fechar">✕</button></div>' +
      '<canvas width="' + W2 + '" height="' + H2 + '" aria-label="Toque quando a bola estiver na faixa amarela. No meio, na faixa verde, vale o dobro."></canvas><div class="alt-msg"></div></div>';
    document.body.appendChild(box);
    var cv = box.querySelector('canvas'), c2 = cv.getContext('2d'), msg = box.querySelector('.alt-msg');
    var g = altGame = { y: 90, vy: 0, x: BX, over: true, raf: 0, last: 0 };
    function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
    function start() {
      g.y = 90; g.vy = 0; g.x = BX; g.over = false; g.lock = 0; g.wait = 1200; g.last = 0; g.t = 0;
      g.pts = 0; g.kicks = 0; g.mosca = 0; g.streak = 0; g.bestStreak = 0; g.pipas = 0; g.saved = false;
      g.flash = ''; g.flashT = 0; g.flashC = '#1D6B3A'; g.kickT = 0; g.shake = 0; g.puffs = [];
      g.amp = 0; g.kickAt = 0; g.flight = 1; g.fromX = BX;
      g.wind = { k: 1, until: 0, next: 0 }; g.pipa = { on: false, next: 6000 + Math.random() * 4000 };
      var left = L.altinhaLeft(S, today());
      msg.innerHTML = '<small>Toque (ou Espaço) com a bola na <b>faixa amarela</b>. No meio, na <b style="color:#1D6B3A">faixa verde</b>, é <b>na mosca</b>: vale 2, e a 3ª seguida é chapéu (3).' +
        (left ? ' Prêmio: +' + fmt(L.altinhaPer(S)) + ' grana por ponto (até ' + L.ALTINHA.cap + ').' : ' Sem prêmio agora: só o recorde.') + '</small>';
    }
    function speed() { return Math.min(2.2, 1 + 0.035 * g.pts); }
    function say(t, c, ms) { g.flash = t; g.flashC = c || '#1D6B3A'; g.flashT = ms || 600; }
    function puff(x, y, n, col) { for (var i = 0; i < n; i++) g.puffs.push({ x: x, y: y, vx: (Math.random() - 0.5) * 160, vy: -60 - Math.random() * 120, life: 420, max: 420, c: col || '#E8C98A' }); }
    function kick(power) {
      g.vy = -(540 + Math.random() * 90) * Math.sqrt(speed()) * (power || 1);
      g.flight = 2 * Math.abs(g.vy) / (900 * speed()) * 1000; g.kickAt = g.t; g.fromX = g.x;
      g.amp = (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 30); g.kickT = 180;
    }
    function tap(ev) {
      if (ev && ev.preventDefault) ev.preventDefault();
      if (g.over || g.wait > 0 || g.lock > 0) return;
      var kind = altJudge(g.y, g.pts);
      if (kind === 'miss') { g.lock = 350; g.streak = 0; g.shake = 220; say('FUROU!', '#D85A30', 450); return; }
      g.kicks += 1;
      if (kind === 'mosca') { g.mosca += 1; g.streak += 1; g.bestStreak = Math.max(g.bestStreak, g.streak); try { if (ev && ev.isTrusted && navigator.vibrate) navigator.vibrate(15); } catch (e) {} }
      else g.streak = 0;
      var p = altPoints(kind, g.streak); g.pts += p;
      if (kind === 'mosca') say(p === 3 ? 'CHAPÉU! +3' : 'NA MOSCA! +2', p === 3 ? '#B5179E' : '#1D6B3A', 650);
      else say(g.y > GROUND - 22 ? 'NO SUFOCO!' : ['BOA!', 'ISSO!', 'SOBE!'][g.kicks % 3], '#2C2C2A', 450);
      puff(g.x, GROUND + 6, kind === 'mosca' ? 9 : 5);
      kick(1);
    }
    function end() {
      g.over = true;
      var r = L.altinhaClaim(S, today(), g.pts), left = L.altinhaLeft(S, today());
      save(); hit('altinha-end'); if (current === 'role') renderPanel();
      var stat = function (n, t) { return '<span><b>' + n + '</b><small>' + t + '</small></span>'; };
      msg.innerHTML = '<div class="alt-end"><p class="alt-big"><b>' + g.pts + (g.pts === 1 ? ' ponto' : ' pontos') + '</b>' + (r.record && g.pts ? ' · recorde novo! 🏆' : ' · recorde: ' + S.altinha.best) + '</p>' +
        '<div class="alt-stats">' + stat(g.kicks, 'toques') + stat(g.mosca, 'na mosca') + stat(g.bestStreak, 'seguidas') + stat(g.pipas, 'pipas') + '</div>' +
        (r.grana ? '<p class="alt-prize">+' + fmt(r.grana) + ' grana' + (g.pts > L.ALTINHA.cap ? ' (máx. ' + L.ALTINHA.cap + ' pontos)' : '') + '</p>' : (g.pts && !r.grana ? '<p><small>Sem prêmio nesta rodada: vale o recorde.</small></p>' : '')) +
        '<p><button class="btn on" type="button" data-alt="again">De novo' + (left ? ' (' + left + ' com prêmio)' : ' (sem prêmio)') + '</button> <button class="btn" type="button" data-alt="close">Fechar</button></p></div>';
    }
    function update(dt) {
      g.t += dt;
      if (g.flashT > 0) g.flashT -= dt;
      if (g.kickT > 0) g.kickT -= dt;
      if (g.shake > 0) g.shake -= dt;
      for (var i = g.puffs.length - 1; i >= 0; i--) { var q = g.puffs[i]; q.life -= dt; q.vy += 500 * dt / 1000; q.x += q.vx * dt / 1000; q.y += q.vy * dt / 1000; if (q.life <= 0) g.puffs.splice(i, 1); }
      if (g.over) return;
      if (g.wait > 0) { g.wait -= dt; if (g.wait <= 0) say('VAI!', '#1D6B3A', 400); return; }
      if (g.lock > 0) g.lock -= dt;
      // vento: from ALT.ventoAt points, a 2.5 s gust now and then
      var w = g.wind;
      if (g.pts >= ALT.ventoAt) {
        if (!w.next) w.next = g.t + 3000 + Math.random() * 3000;
        if (g.t >= w.next && g.t >= w.until) { w.k = Math.random() < 0.5 ? 0.8 : 1.2; w.until = g.t + 2500; w.next = w.until + 6000 + Math.random() * 5000; }
      }
      var gk = g.t < w.until ? w.k : 1;
      g.vy += 900 * speed() * gk * dt / 1000; g.y += g.vy * dt / 1000;
      if (g.y < R) { g.y = R; g.vy = Math.abs(g.vy) * 0.3; }
      var f = Math.min(1, (g.t - g.kickAt) / Math.max(200, g.flight));
      g.x = g.kicks ? BX + (g.fromX - BX) * (1 - f) + g.amp * Math.sin(Math.PI * f) : BX;
      // pipa: from ALT.pipaAt points, a kite crosses the sky; hitting it with the ball = +2
      var k = g.pipa;
      if (!k.on && g.pts >= ALT.pipaAt && g.t >= k.next) { var l2r = Math.random() < 0.5; k.on = true; k.hit = false; k.x = l2r ? -30 : W2 + 30; k.vx = (l2r ? 1 : -1) * (55 + Math.random() * 35); k.y0 = 70 + Math.random() * 60; k.y = k.y0; }
      if (k.on) {
        k.x += k.vx * dt / 1000; k.y = k.hit ? k.y + 160 * dt / 1000 : k.y0 + Math.sin(g.t / 300) * 8;
        if (!k.hit && Math.abs(k.x - g.x) < R + 16 && Math.abs(k.y - g.y) < R + 16) { k.hit = true; g.pts += 2; g.pipas += 1; say('NA PIPA! +2', '#185FA5', 700); puff(k.x, k.y, 8, '#E24B4A'); }
        if (k.x < -40 || k.x > W2 + 40 || k.y > 260) { k.on = false; k.next = g.t + 8000 + Math.random() * 6000; }
      }
      if (g.y >= GROUND + 8) {
        if (!g.saved && g.pts >= ALT.saveAt) { g.saved = true; g.y = GROUND; g.streak = 0; kick(0.95); say('O PARCEIRO SALVOU!', '#185FA5', 900); puff(g.x, GROUND + 6, 10); }
        else { g.y = GROUND + 8; puff(g.x, GROUND + 8, 12); end(); }
      }
    }
    function drawPipa(k) {
      c2.save(); c2.translate(k.x, k.y); c2.rotate(k.hit ? g.t / 120 : Math.sin(g.t / 400) * 0.2);
      c2.fillStyle = '#E24B4A'; c2.strokeStyle = '#2C2C2A'; c2.lineWidth = 2;
      c2.beginPath(); c2.moveTo(0, -16); c2.lineTo(12, 0); c2.lineTo(0, 16); c2.lineTo(-12, 0); c2.closePath(); c2.fill(); c2.stroke();
      c2.fillStyle = '#FAC775'; c2.beginPath(); c2.moveTo(0, -16); c2.lineTo(12, 0); c2.lineTo(0, 0); c2.closePath(); c2.fill();
      c2.beginPath(); c2.moveTo(0, 16); c2.quadraticCurveTo(8, 26, -2, 36); c2.stroke();
      c2.restore();
    }
    function draw() {
      c2.save();
      if (g.shake > 0) c2.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
      c2.fillStyle = '#8FD3F4'; c2.fillRect(-4, -4, W2 + 8, H2 + 8);
      c2.fillStyle = '#3FA7D6'; c2.fillRect(-4, 250, W2 + 8, 40);
      c2.fillStyle = '#F6E3B4'; c2.fillRect(-4, 290, W2 + 8, H2 - 286);
      var z = altZone(g.pts), mid = (z.top + z.bot) / 2;
      c2.fillStyle = 'rgba(250,199,117,.55)'; c2.fillRect(0, z.top - R, W2, z.bot - z.top + R * 2);
      c2.fillStyle = 'rgba(99,153,34,.5)'; c2.fillRect(0, mid - z.half, W2, z.half * 2);
      c2.strokeStyle = '#2C2C2A'; c2.lineWidth = 2; c2.setLineDash([8, 6]); c2.strokeRect(1, z.top - R, W2 - 2, z.bot - z.top + R * 2); c2.setLineDash([]);
      if (g.t < g.wind.until && !g.over) {
        c2.fillStyle = 'rgba(255,255,255,.8)'; for (var s = 0; s < 5; s++) { var sx = (g.t / 3 + s * 70) % (W2 + 60) - 30; c2.fillRect(sx, 120 + s * 22, 26, 3); }
        c2.fillStyle = '#185FA5'; c2.font = '800 13px system-ui, sans-serif'; c2.textAlign = 'right'; c2.fillText(g.wind.k < 1 ? '🌬️ vento: cai devagar' : '🌬️ vento: cai rápido', W2 - 10, 40);
      }
      if (g.pipa.on) drawPipa(g.pipa);
      var hero = heroSprite();
      if (hero) {
        var hh = 150, hw = hh * hero.width / hero.height, kk = g.kickT > 0 ? Math.sin(Math.PI * g.kickT / 180) : 0;
        c2.save(); c2.translate(8 + hw / 2, H2 - 6); c2.rotate(-0.08 * kk); c2.drawImage(hero, -hw / 2, -hh - 8 * kk, hw, hh); c2.restore();
      }
      var hgt = Math.max(0, Math.min(1, (GROUND - g.y) / 260));
      c2.fillStyle = 'rgba(44,44,42,' + (0.28 - 0.16 * hgt) + ')'; c2.beginPath(); c2.ellipse(g.x, GROUND + 22, R * (1 - 0.45 * hgt), 5 * (1 - 0.45 * hgt), 0, 0, 6.3); c2.fill();
      for (var i = 0; i < g.puffs.length; i++) { var q = g.puffs[i]; c2.globalAlpha = Math.max(0, q.life / q.max); c2.fillStyle = q.c; c2.beginPath(); c2.arc(q.x, q.y, 4, 0, 6.3); c2.fill(); }
      c2.globalAlpha = 1;
      var ball = IMG[icBola(S.cord)] || IMG.bola;
      if (ball) { c2.save(); c2.translate(g.x, g.y); c2.rotate(g.t / 90); c2.drawImage(ball, -R, -R * ball.height / ball.width, R * 2, R * 2 * ball.height / ball.width); c2.restore(); }
      else { c2.fillStyle = '#fff'; c2.beginPath(); c2.arc(g.x, g.y, R, 0, 6.3); c2.fill(); c2.stroke(); }
      c2.textAlign = 'center'; c2.fillStyle = '#2C2C2A'; c2.font = '800 44px system-ui, sans-serif'; c2.fillText(String(g.pts), W2 / 2, 52);
      c2.font = '700 13px system-ui, sans-serif'; c2.textAlign = 'right'; c2.fillText('🏆 ' + (S.altinha.best || 0), W2 - 10, 22);
      if (g.streak >= 2 && !g.over) { c2.textAlign = 'left'; c2.fillStyle = '#B5179E'; c2.fillText('🔥 ' + g.streak + ' na mosca', 10, 22); }
      if (g.saved || g.pts >= ALT.saveAt) { c2.textAlign = 'left'; c2.fillStyle = g.saved ? 'rgba(44,44,42,.4)' : '#185FA5'; c2.fillText(g.saved ? '🤝 parceiro usado' : '🤝 parceiro pronto', 10, 40); }
      c2.textAlign = 'center';
      if (!g.over && g.wait > 0) { c2.font = '800 56px system-ui, sans-serif'; c2.fillStyle = '#2C2C2A'; c2.fillText(String(Math.ceil(g.wait / 400)), W2 / 2, 190); }
      if (g.flashT > 0) { c2.globalAlpha = Math.min(1, g.flashT / 200); c2.font = '800 24px system-ui, sans-serif'; c2.fillStyle = g.flashC; c2.fillText(g.flash, W2 / 2, 90); c2.globalAlpha = 1; }
      c2.restore();
    }
    function frame() {
      g.raf = requestAnimationFrame(frame);
      var ts = now(), dt = g.last ? Math.min(40, ts - g.last) : 16; g.last = ts;
      update(dt); draw();
    }
    function close() { cancelAnimationFrame(g.raf); document.removeEventListener('keydown', key); if (box.parentNode) box.parentNode.removeChild(box); altGame = null; }
    function key(ev) { if (ev.key === ' ' || ev.code === 'Space') tap(ev); else if (ev.key === 'Escape') close(); }
    cv.addEventListener('pointerdown', tap);
    document.addEventListener('keydown', key);
    box.addEventListener('click', function (ev) { var b = ev.target.closest('[data-alt]'); if (!b) return; if (b.getAttribute('data-alt') === 'again') start(); else close(); });
    start(); g.raf = requestAnimationFrame(frame);
    window.__roleAltinha = { g: g, tap: tap, step: function (ms) { while (ms > 0) { var d = Math.min(16, ms); update(d); ms -= d; } draw(); }, judge: altJudge, zone: altZone };
  }

  function dailyTick() {
    dailyCheck(); bichoCheck();
    var sig = dailyState(), tabBtn = document.querySelector('#tabs [data-t="role"]');
    if (tabBtn) tabBtn.classList.toggle('has', L.dailyClaimable(S));
    var cqN = L.conqClaimable(S), turmaBtn = document.querySelector('#tabs [data-t="turma"]');
    if (turmaBtn) turmaBtn.classList.toggle('has', cqN > 0);
    pedidoTick();
    var nxq = L.conqNext(S), roleQ = cqN + ':' + (nxq ? nxq.id + Math.floor(L.conqProgress(S, nxq) * 50) : ''), turmaQ = cqN + ':' + L.CONQ.map(function (c) { return L.conqDone(S, c.id) ? 'd' : Math.floor(L.conqProgress(S, c) * 20); }).join(',');
    if (roleQ !== conqSigRole) { conqSigRole = roleQ; if (current === 'role') renderPanel(); }
    if (turmaQ !== conqSig) { conqSig = turmaQ; if (current === 'turma') renderPanel(); }
    var evS = evRefresh(); if (evS !== evSig) { evSig = evS; if (current === 'role') renderPanel(); }
    if (sig !== dailySig) { dailySig = sig; if (current === 'role') renderPanel(); }
  }

  function roupaShop(ids) { // gym outfits: buy, wear, change (only the one she wears counts)
    var h = '<h3>Roupas de academia · Leme: Maromba na Orla</h3><p>Vale só a que ela está vestindo, e só nesta fase. Óculos e tênis são os mesmos de sempre.</p>';
    ids.forEach(function (id) {
      var g = L.GEAR[id], on = L.roupaDe(S) === id;
      var b = on ? '<em class="fx">Vestindo</em>' : L.has(S, id) ? btn('Vestir', 'vestir-' + id, '') : btn('Comprar', 'gear-' + id, S.grana >= g.cost ? '' : 'off');
      h += item(g.name, g.txt + (L.has(S, id) ? '' : ' · ' + fmt(g.cost) + ' grana'), b, 'bancaria-fit-' + id, fxGear(id)); // the picture shows her in it
    });
    return h;
  }
  // Items of the stage being played (docs/SPEC.md "Itens de fase"): each works only there.
  function faseShop() {
    var beach = S.area === 0, st = beach ? null : L.stage(S), ids = Object.keys(L.GEAR).filter(function (id) { return beach ? L.GEAR[id].praia === S.diff : L.GEAR[id].stage === st.id; });
    if (!ids.length) return '';
    if (st && st.shop && st.shop.gym) {
      var acc = ids.filter(function (id) { return !L.GEAR[id].roupa; }), falta = acc.filter(function (id) { return !L.has(S, id); });
      var ha = '<h3>Acessórios de treino</h3><p>Só funcionam na orla do Leme.</p>';
      falta.forEach(function (id) { var g = L.GEAR[id]; ha += item(g.name, g.txt + ' · ' + fmt(g.cost) + ' grana', btn('Comprar', 'gear-' + id, S.grana >= g.cost ? '' : 'off'), 'item-' + id, fxGear(id)); });
      return roupaShop(ids.filter(function (id) { return L.GEAR[id].roupa; })) + ha + (falta.length ? '' : '<p class="hint">Você já tem todos os acessórios.</p>') + '<h3>Equipamento geral</h3>';
    }
    var h = '<h3>Itens desta fase · ' + (beach ? 'Copacabana: ' + L.DIFFS[S.diff].name : (st.place || 'Centro') + ': ' + st.name) + '</h3><p>Só funcionam aqui. Cada fase tem os seus: troque de fase para ver.</p>', n = 0;
    ids.forEach(function (id) { var g = L.GEAR[id]; if (!L.has(S, id)) { n++; h += item(g.name, g.txt + ' · ' + fmt(g.cost) + ' grana', btn('Comprar', 'gear-' + id, S.grana >= g.cost ? '' : 'off'), 'item-' + id, fxGear(id)); } });
    return h + (n ? '' : '<p class="hint">Você já tem todos os itens desta fase.</p>') + '<h3>Equipamento geral</h3>';
  }
  // The goal card is always about the phase you are in (owner, 3 Dec: "mostrar a meta e evolução dessa fase não da próxima").
  function gringoCard() { // in the kiosk panel
    var left = L.actLeft(S, 'gringo', today());
    return '<div class="daily"><div class="daily-top"><b>📸 Preço de Gringo</b></div><div class="daily-row"><div><span><b>' + (S.kioskBoost > 0 ? '🔥 Quiosque 3x: mais ' + Math.ceil(S.kioskBoost / 60) + ' min' : 'Vença: quiosque rende 3x por 1 hora') + '</b></span><small>Meta agora: ' + L.gringoGoal(S) + ' vendas · entenda o pedido no idioma deles · ' + (left ? 'hoje: ' + left + ' de ' + L.ACT.gringo.daily + ' com prêmio' : 'prêmios de hoje já saíram') + '</small></div><button class="btn' + (left ? ' on' : '') + '" data-act="act-gringo">Jogar</button></div></div>';
  }
  function cameloRow() {
    var left = L.actLeft(S, 'camelo', today());
    return '<div class="daily-row"><div><span><b>🛍️ Camelô do Vagão</b></span><small>Meta agora: ' + L.camelGoal(S) + ' vendas · cada vitória pede mais · vencer dá grana e +' + L.ACT.camelo.trains + ' trens na meta · ' + (left ? 'hoje: ' + left + ' de ' + L.ACT.camelo.daily + ' com prêmio' : 'prêmios de hoje já saíram') + '</small></div><button class="btn' + (left ? ' on' : '') + '" data-act="act-camelo">Jogar</button></div>';
  }
  function vagaoCard() {
    var left = L.actLeft(S, 'vagao', today());
    return '<div class="daily"><div class="daily-top"><b>🚉 Jogos do trem</b></div><div class="daily-row"><div><span><b>Encaixe a galera no vagão</b></span><small>Meta agora: ' + L.vagaoGoal(S) + ' fileiras · cada vitória pede mais uma · vencer dá grana e +' + L.ACT.vagao.trains + ' trens na meta · ' + (left ? 'hoje: ' + left + ' de ' + L.ACT.vagao.daily + ' com prêmio' : 'prêmios de hoje já saíram') + '</small></div><button class="btn' + (left ? ' on' : '') + '" data-act="act-vagao">Jogar</button></div>' + cameloRow() + '</div>';
  }
  function goalCard(cur, nOpen) {
    var g = L.PHASES[cur], met = L.goalMet(S, cur), have = Math.min(L.goalHave(S, cur), g.need), fim = cur === L.pathLen(S) - 1;
    if (fim && met) return '<div class="goal"><b>Você zerou o beta! 🎉</b><small>Lapa, Central do Brasil e o Estúdio da Rede Bolha completos. Em breve: mais áreas e eventos.</small></div>';
    var h = '<div class="goal"><b>' + (met ? '✅ Meta desta fase cumprida: ' : fim ? 'Meta final: ' : 'Meta desta fase: ') + g.goalTxt + '</b>' +
      '<div class="bar"><i class="xp" style="width:' + (met ? 100 : Math.round(100 * have / g.need)) + '%"></i></div>';
    if (met) h += '<small>A Fase ' + (cur + 2) + ' já está aberta: ' + L.phaseName(cur + 1) + '</small>' +
      (cur !== nOpen - 1 ? btn('Ir para a Fase ' + nOpen, 'phase-' + (nOpen - 1)) : '');
    else h += '<small>' + fmt(have) + ' de ' + fmt(g.need) + ' · faltam ' + fmt(g.need - have) + (fim ? '' : ' · abre a Fase ' + (cur + 2) + ': ' + L.phaseName(cur + 1)) + '</small>';
    return h + '</div>';
  }
  function renderPanel() {
    var h = '';
    if (current === 'role') {
      h += eventCard();
      // The Rolê path: one numbered order of phases, each with one goal that opens the next.
      var nOpen = L.openPhases(S), cur = L.currentPhase(S), last = nOpen - 1;
      // Compact view: a track of numbered dots, the phase you are in and the next goal; the full list folds away.
      h += '<h3>Caminho do Rolê</h3><div class="track' + (L.pathLen(S) > 8 ? ' many' : '') + '" role="list">';
      L.PHASES.forEach(function (ph, i) {
        var open = i < nOpen, cls = 'dot' + (i === cur ? ' here' : '') + (open ? '' : ' locked') + (ph.area === 1 ? ' centro' : '') + (open && L.goalMet(S, i) && i !== cur ? ' done' : '');
        h += '<button class="' + cls + '" role="listitem" data-act="phase-' + i + '"' + (open ? '' : ' disabled') + ' aria-label="Fase ' + (i + 1) + ': ' + L.phaseName(i) + (open ? '' : ' (fechada)') + '">' + (i + 1) + '</button>';
      });
      h += '</div><div class="track-legend"><span><i class="sw"></i>praia</span><span><i class="sw centro"></i>Centro</span><span><i class="sw done"></i>meta cumprida</span><span>' + nOpen + ' de ' + L.pathLen(S) + ' abertas</span></div>';
      h += '<div class="now"><small>Você está na</small><b>Fase ' + (cur + 1) + ' · ' + L.phaseName(cur) + '</b></div>';
      h += goalCard(cur, nOpen);
      if (window.RoleAct && S.area === 1 && L.stage(S).train) h += vagaoCard(); // mini game of the Central, up front
      h += dailyCard();
      h += altinhaCard();
      if (window.RoleSorte) h += window.RoleSorte.card(); // Não Deixa Cair (sorte.js)
      if (window.RoleOstras) h += window.RoleOstras.card(); // a promessa (ostras.js), hidden unless on
      if (window.RoleAct) h += window.RoleAct.card(); // atividades enquanto espera (atividades.js)
      h += bichoCard();
      h += conqTeaser();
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
      h += L.stage(S).geral ? '<p>Seu Geraldo corre sozinho no meio da Geral, até com o jogo fechado, enquanto tiver pique. A cada ' + L.RUN.bossEvery + ' vitórias aparece o Butico, que é forte mas educado: às vezes ele para pra ser gentil.</p>' : isGym() ? '<p>Tênis melhores fazem ela chegar antes no próximo aparelho; nível mais alto e roupa melhor ajudam a fechar a série. Ela treina sozinha, até com o jogo fechado, enquanto tiver pique.</p>' : L.stage(S).shop ? '<p>Tênis melhores fazem ela chegar antes nas lojas; nível mais alto e os itens da fase ajudam ' + (L.stage(S).shop.hunt ? 'a achar as peças. Ela garimpa' : 'na pechincha. Ela faz as compras') + ' sozinha, até com o jogo fechado, enquanto tiver pique.</p>' : L.stage(S).karaoke ? '<p>A Rosângela canta sozinha, até com o jogo fechado, enquanto tiver pique. Nível mais alto ajuda a acertar a letra e a ganhar a plateia.</p>' : L.stage(S).train ? '<p>Tênis melhores fazem ela chegar antes na porta; nível mais alto ajuda a se espremer pra dentro. A cada ' + L.RUN.bossEvery + ' trens, o SuperDemora segura a porta e paga prêmio de chefe. Ela corre sozinha, até com o jogo fechado, enquanto tiver pique.</p>' : '<p>A Rosângela corre atrás do ladrão no meio da multidão, pega a bolsa de volta e volta ao restaurante, com os porteiros correndo atrás achando que ela não pagou. A cada ' + L.RUN.bossEvery + ' bolsas, quem ataca é o Rei do Ouvidor. Tênis melhores na Loja ajudam. Ela corre sozinha, até com o jogo fechado, enquanto tiver pique.</p>';
    } else if (current === 'role') {
      h += '<h3>Copacabana · ' + L.DIFFS[S.diff].name + '</h3>' + (COPA_INFO[S.diff] ? '<p>' + COPA_INFO[S.diff] + '</p>' : '') + '<p>Seu jogador de altinha briga sozinho, até com o jogo fechado, enquanto tiver pique (até 8h). Fase mais difícil, mais grana e mais XP. Volte depois para pegar a grana e melhorar o equipamento.</p>';
      h += '<label class="check"><input type="checkbox" id="autoMate" ' + (S.autoMate ? 'checked' : '') + '> Tomar Mate Tigrão sozinho quando a vida ficar baixa</label>';
    }
    if (current === 'role' && S.pique <= L.PIQUE_MAX - 60 && L.adLeft(S, today())) {
      h += vidOn() ? item('📺 Vídeo com prêmio: +2h de pique', 'Assista a um vídeo curto até o fim e ganhe mais 2h de rolê · hoje: ' + L.adLeft(S, today()) + ' de ' + L.AD.daily, btn('Assistir', 'ad-pique'))
        : item('📺 Em breve: vídeo que dá +2h de pique', 'Ainda não está ligado no beta. Toque em "Quero" se você assistiria.', btn('Quero', 'ad-pique'));
    } else if (current === 'mochila' && bagView === 'colecao') {
      h += bagTabs() + colecao();
    } else if (current === 'mochila') {
      h += bagTabs() + '<h3>Mochila</h3>';
      ['oculos', 'tenis'].forEach(function (kind) {
        var m = L.MODELOS[kind].filter(function (x) { return x.id === L.lookOf(S, kind); })[0];
        if (m && m.cost) h += item(m.name, 'Modelo em uso (aba Coleção)', '', 'item-' + kind + '-' + m.id, modelFx(m).split('<br>').join(' · '));
      });
      h += item(L.CORDS[S.cord].name, 'Ataque ' + fmt(L.heroAtk(S)), '', icBola(S.cord), S.cord ? '⚔️ +' + pct(L.CORDS[S.cord].atk) + ' ataque' : '✨ inicial');
      h += item(L.ABADAS[S.abada].name, 'Bloqueia ' + Math.round(100 * L.heroDef(S)) + '% do dano · Vida ' + fmt(L.maxHp(S)), '', icAbada(S.abada), S.abada ? '🛡️ ' + pct(L.ABADAS[S.abada].def) + ' defesa · ❤️ +' + pct(L.ABADAS[S.abada].hp) + ' vida' : '✨ inicial');
      var T = L.TOALHAS[S.toalha];
      h += item(T.name, 'Entre uma briga e outra recupera ' + Math.round(100 * (0.08 + T.rest)) + '% da vida · desmaio dura ' + T.faint + 's', '', icToalha(S.toalha), '❤️ cura ' + pct(0.08 + T.rest) + ' por briga');
      if (S.oculos) h += item(L.OCULOS[S.oculos].name, 'Vê a bola contra o sol: ' + Math.round(100 * (0.1 + L.OCULOS[S.oculos].crit)) + '% de golpe crítico', '', icOculos(S.oculos), '💥 ' + pct(0.1 + L.OCULOS[S.oculos].crit) + ' golpe crítico');
      if (S.snackLeft > 0 && L.DISH_FX[S.snack]) { var sn = L.dish(S.snack); h += item('Pedido: ' + sn.name, 'Mais ' + hm(S.snackLeft / 60) + ' de rolê. ' + L.DISH_FX[S.snack].txt, '', 'kiosk-' + S.snack, '⏳ mais ' + hm(S.snackLeft / 60)); }
      if (S.sun > 0) h += item('Protetor Solar Fator Mil', 'Ativo por mais ' + hm(S.sun / 60) + ' de rolê. ' + protetorTxt(), '', 'item-protetor', '☀️ Sol não queima');
      Object.keys(L.GEAR).forEach(function (id) { if (L.has(S, id)) h += item(L.GEAR[id].name, L.GEAR[id].txt, '', 'item-' + id, fxGear(id)); });
      h += item('Mate Tigrão × ' + S.mates, 'Recupera ' + (L.has(S, 'pochete') ? 75 : 60) + '% da vida', '', 'item-mate', '❤️ cura ' + (L.has(S, 'pochete') ? 75 : 60) + '%');
      h += item('Havaiamos surradas', 'Chinelo inicial. Só estilo.', '', '', '✨ só estilo');
      if (S.boia) h += item('Boia do Salva-vidas', 'Vala e Ressaca batem pela metade. Nade perto do salva-vidas!', '', 'item-boia', '🛡️ mar -' + pct(1 - L.BOIA.cut) + ' dano');
      if (L.ouvidorOpen(S)) h += '<h3>Bolsa da Rosângela</h3>' + item(L.SHOES[S.run.shoes].name, 'Velocidade +' + Math.round(100 * L.SHOES[S.run.shoes].spd) + '% · desvio ' + Math.round(100 * L.dodgeChance(S)) + '%', '', icTenis(S.run.shoes), '🏃 desvio ' + Math.round(100 * L.dodgeChance(S)) + '%')
        + (S.run.medal ? item('Medalha de Nossa Senhora Aparecida', 'Na multidão, escolhe a direita ' + Math.round(100 * L.CENTRO.medalha.forkRight) + '% das vezes', '', 'item-medalha', '👉 lado certo ' + pct(L.CENTRO.medalha.forkRight)) : '')
        + (S.run.spray ? item('Spray de Pimenta', 'Uma vez por perseguição, a ' + L.CENTRO.spray.near + ' m do ladrão: ' + Math.round(100 * L.CENTRO.spray.chance) + '% de ele largar a bolsa', '', 'item-spray', '🌶️ ' + pct(L.CENTRO.spray.chance) + ' de pegar') : '')
        + (S.run.fan ? item('Ventilador de Mão', 'Recupera o fôlego em ' + L.DEZ.leque.stunSec + 's', '', 'item-ventilador', '😮‍💨 fôlego em ' + L.DEZ.leque.stunSec + 's') : '');
    } else if (current === 'quiosque' && !bizSel) {
      h += praca();
    } else if (current === 'quiosque' && bizSel === 'vendinha' && inSP()) {
      h += pracaBack() + '<h3>Camelô do Terminal</h3>';
      if (IMG['barraca-camelo']) h += '<img class="kiosk-art" src="' + IMG['barraca-camelo'].src + '" alt="Camelô do Terminal">';
      h += '<p>Em São Paulo não tem Seu Tião. O camelô do terminal trouxe Mate Tigrão e Biscoito Bobo do Rio... e cobra ' + L.SP_SNACK + ' vezes mais caro. "É frete, freguesa!"</p>' + snackRows();
      h += cameloRows();
    } else if (current === 'quiosque' && bizSel !== 'quiosque') {
      if (bizSel !== 'quiosque' && !L.bizHere(S).some(function (d) { return d.id === bizSel; }) && !(L.spSold(S) && !inSP())) { bizSel = ''; h += praca(); } else h += pracaBack() + bizPage(L.BIZ.filter(function (d) { return d.id === bizSel; })[0]);
    } else if (current === 'quiosque') {
      h += pracaBack();
      var cap = L.kioskRate(S) * L.KIOSK_CAP_H;
      h += '<h3>Quiosque do Seu Tião</h3>';
      if (IMG.quiosque) h += '<img class="kiosk-art" src="' + IMG.quiosque.src + '" alt="Quiosque do Seu Tião">';
      h += '<p>Vende o cardápio enquanto você está fora. Guarda até 8h de vendas. Cada melhoria põe um clássico novo no cardápio.</p>';
      var mg = L.KIOSK_MGR, mgNet = fmt(L.kioskNow(S) * (1 - mg.cut));
      if (S.kioskMgr) h += item(mg.name + ' cuida do caixa', 'Nível ' + S.kioskLevel + ' · +' + mgNet + ' grana/hora direto no seu bolso, até com o jogo fechado (ela fica com ' + Math.round(100 * mg.cut) + '%)', '', 'gerente-quiosque');
      else {
        h += item('No caixa: ' + fmt(S.kioskStock) + ' grana', 'Nível ' + S.kioskLevel + ' · ' + fmt(L.kioskNow(S)) + '/hora' + (S.kioskBoost > 0 ? ' 🔥 3x' : '') + ' · cheio em ' + fmt(cap), btn('Recolher', 'collect', S.kioskStock > 0 ? '' : 'off'));
        h += item('Gerente: ' + mg.name, S.kioskLevel < mg.level ? 'Dá para contratar com o quiosque no nível ' + mg.level : 'Recolhe o caixa sozinha, sem limite de 8h, e fica com ' + Math.round(100 * mg.cut) + '% · ' + fmt(mg.cost) + ' grana',
          btn('Contratar', 'kiosk-mgr', S.kioskLevel >= mg.level && S.grana >= mg.cost ? '' : 'off'), 'gerente-quiosque');
      }
      if (window.RoleAct) h += gringoCard();
      h += pedidoRows();
      var nd = L.nextKioskDish(S);
      h += item(nd ? 'Melhorar: ' + nd.name : 'Melhorar quiosque', (nd ? 'Entra no cardápio e as vendas sobem · ' : 'Mais clientes, mais vendas · ') + fmt(L.kioskUpgradeCost(S)) + ' grana', btn('Melhorar', 'kiosk-up', S.grana >= L.kioskUpgradeCost(S) ? '' : 'off'), nd ? 'kiosk-' + nd.id : '');
      var menu = L.kioskMenu(S);
      h += '<h3>Cardápio do Seu Tião (' + (menu.length + 2) + ')</h3><p>Peça um prato: vale por 1h de rolê, um de cada vez. Todo prato tem um lado bom... e uma brincadeira.</p>';
      if (S.snackLeft > 0) { var on = L.dish(S.snack); if (on) h += item('Na mesa: ' + on.name, 'Mais ' + hm(S.snackLeft / 60) + ' de rolê. ' + L.DISH_FX[on.id].txt, '', 'kiosk-' + on.id); }
      if (L.adCan(S, 'kiosk') && L.adLeft(S, today())) h += vidOn() ? item('📺 Vídeo com prêmio: +1h de vendas', 'Assista a um vídeo curto e o Seu Tião vende mais 1h (+' + fmt(L.kioskRate(S)) + ' grana no caixa) · hoje: ' + L.adLeft(S, today()) + ' de ' + L.AD.daily, btn('Assistir', 'ad-kiosk'))
        : item('📺 Em breve: vídeo que dá +1h de vendas', 'Ainda não está ligado no beta. Toque em "Quero" se você assistiria.', btn('Quero', 'ad-kiosk'));
      h += snackRows();
      L.ISOPOR.forEach(function (m) {
        var c = L.dishCost(m, S), active = S.snackLeft > 0 && S.snack === m.id;
        h += item(m.name + ' (do isopor)', L.DISH_FX[m.id].txt + ' · ' + fmt(c) + ' grana', active ? btn('Na mesa', 'dish-' + m.id, 'on') : btn('Pedir', 'dish-' + m.id, S.grana >= c ? '' : 'off'), 'kiosk-' + m.id);
      });
      menu.forEach(function (m) {
        var c = L.dishCost(m), active = S.snackLeft > 0 && S.snack === m.id;
        h += item(m.name, L.DISH_FX[m.id].txt + ' · ' + fmt(c) + ' grana', active ? btn('Na mesa', 'dish-' + m.id, 'on') : btn('Pedir', 'dish-' + m.id, S.grana >= c ? '' : 'off'), 'kiosk-' + m.id);
      });
      var nd2 = L.nextKioskDish(S);
      if (nd2) h += '<p>Próximo no cardápio: <b>' + nd2.name + '</b> (melhore o quiosque).</p>';
    } else if (current === 'loja') {
      h += '<h3>Loja</h3><p>Equipamento se compra com grana do jogo. A etiqueta verde diz quanto ajuda; toque no cartão para ler mais.</p>';
      h += faseShop();
      var nc = L.CORDS[S.cord + 1], na = L.ABADAS[S.abada + 1];
      h += nc ? item(nc.name, '+' + Math.round(100 * (nc.atk - L.CORDS[S.cord].atk)) + '% ataque · ' + fmt(nc.cost) + ' grana', btn('Comprar', 'cord', S.grana >= nc.cost ? '' : 'off'), icBola(S.cord + 1), '⚔️ +' + pct(nc.atk - L.CORDS[S.cord].atk) + ' ataque') : item('Bola máxima', 'Você é a lenda da altinha de Copacabana.', '', icBola(S.cord));
      h += na ? item(na.name, 'bloqueia ' + Math.round(100 * na.def) + '% do dano, +' + Math.round(100 * na.hp) + '% vida · ' + fmt(na.cost) + ' grana', btn('Comprar', 'abada', S.grana >= na.cost ? '' : 'off'), icAbada(S.abada + 1), '🛡️ +' + pct(na.def - L.ABADAS[S.abada].def) + ' defesa · ❤️ +' + pct(na.hp - L.ABADAS[S.abada].hp) + ' vida') : item('Abadá máximo', 'Blindado de verdade.', '', icAbada(S.abada));
      var nt = L.TOALHAS[S.toalha + 1], no = L.OCULOS[S.oculos + 1];
      h += nt ? item(nt.name, 'Entre as brigas recupera ' + Math.round(100 * (0.08 + nt.rest)) + '% da vida (agora ' + Math.round(100 * (0.08 + L.TOALHAS[S.toalha].rest)) + '%), desmaio de ' + nt.faint + 's · ' + fmt(nt.cost) + ' grana', btn('Comprar', 'toalha', S.grana >= nt.cost ? '' : 'off'), icToalha(S.toalha + 1), '❤️ +' + pct(nt.rest - L.TOALHAS[S.toalha].rest) + ' cura · desmaio ' + nt.faint + 's') : item('Toalha máxima', 'A maior toalha da orla. Ninguém tira você daí.', '', icToalha(S.toalha));
      h += no ? item(no.name, 'Vê a bola contra o sol: ' + Math.round(100 * (0.1 + no.crit)) + '% de golpe crítico (agora ' + Math.round(100 * (0.1 + L.OCULOS[S.oculos].crit)) + '%) · ' + fmt(no.cost) + ' grana', btn('Comprar', 'oculos', S.grana >= no.cost ? '' : 'off'), icOculos(S.oculos + 1), '💥 +' + pct(no.crit - L.OCULOS[S.oculos].crit) + ' golpe crítico') : item('Óculos máximo', 'Nenhum sol ofusca você.', '', icOculos(S.oculos));
      h += item('Protetor Solar Fator Mil', S.sun > 0 ? 'Passado! Ativo por mais ' + hm(S.sun / 60) + ' de rolê' : '1h de rolê em qualquer fase. ' + protetorTxt() + ' · ' + fmt(L.PROTETOR.cost) + ' grana', btn(S.sun > 0 ? 'Ativo' : 'Comprar', 'protetor', S.sun > 0 ? 'on' : (S.grana >= L.PROTETOR.cost ? '' : 'off')), 'item-protetor', '☀️ Sol não queima · 1h');
      if (L.ouvidorOpen(S)) { var ns = L.SHOES[S.run.shoes + 1]; h += ns ? item(ns.name, 'Para correr atrás do ladrão: +' + Math.round(100 * (ns.spd - L.SHOES[S.run.shoes].spd)) + '% velocidade, +' + Math.round(100 * (ns.dodge - L.SHOES[S.run.shoes].dodge)) + '% desvio · ' + fmt(ns.cost) + ' grana', btn('Comprar', 'shoes', S.grana >= ns.cost ? '' : 'off'), icTenis(S.run.shoes + 1), '🏃 +' + pct(ns.spd - L.SHOES[S.run.shoes].spd) + ' veloc. · +' + pct(ns.dodge - L.SHOES[S.run.shoes].dodge) + ' desvio') : item('Tênis máximo', 'Ninguém alcança a Rosângela.', '', icTenis(S.run.shoes)); }
      Object.keys(L.GEAR).forEach(function (id) {
        var g = L.GEAR[id]; if (g.stage != null || g.praia != null || g.corrida || (g.centro && !L.ouvidorOpen(S))) return;
        if (!L.has(S, id)) h += item(g.name, g.txt + ' · ' + fmt(g.cost) + ' grana', btn('Comprar', 'gear-' + id, S.grana >= g.cost ? '' : 'off'), 'item-' + id, fxGear(id));
      });
      if (S.level >= 15 || S.boia) h += S.boia ? item('Boia do Salva-vidas', 'Já está com você: Vala e Ressaca batem pela metade.', '', 'item-boia', '🛡️ mar -' + pct(1 - L.BOIA.cut) + ' dano') : item('Boia do Salva-vidas', 'Metade do dano da Vala e da Ressaca (Bandeira Vermelha) · ' + fmt(L.BOIA.cost) + ' grana', btn('Comprar', 'boia', S.grana >= L.BOIA.cost ? '' : 'off'), 'item-boia', '🛡️ mar -' + pct(1 - L.BOIA.cut) + ' dano');
      h += '<p>Mate Tigrão, Biscoito Bobo e os pratos agora são pedidos no Quiosque do Seu Tião.</p>';
      if (L.ouvidorOpen(S)) {
        var D = L.DEZ, R = S.run;
        var C = L.CENTRO;
        h += '<h3>Proteção da Rosângela · Centro</h3>';
        h += item('Medalha de Nossa Senhora Aparecida', R.medal ? 'Já está no pescoço: na multidão, escolhe a direita ' + Math.round(100 * C.medalha.forkRight) + '% das vezes' : 'Na multidão, escolhe o lado certo ' + Math.round(100 * C.medalha.forkRight) + '% das vezes (sem ela, ' + Math.round(100 * L.RUN.forkRight) + '%) · ' + fmt(C.medalha.cost) + ' grana', R.medal ? btn('No pescoço', 'medalha', 'on') : btn('Comprar', 'medalha', S.grana >= C.medalha.cost ? '' : 'off'), 'item-medalha', '👉 lado certo ' + pct(C.medalha.forkRight));
        h += item('Spray de Pimenta', R.spray ? 'Já está na bolsa: uma vez por perseguição, a ' + C.spray.near + ' m do ladrão, ' + Math.round(100 * C.spray.chance) + '% de ele espirrar e largar a bolsa' : 'Uma vez por perseguição, quando chega a ' + C.spray.near + ' m do ladrão: ' + Math.round(100 * C.spray.chance) + '% de ele espirrar e largar a bolsa · ' + fmt(C.spray.cost) + ' grana', R.spray ? btn('Na bolsa', 'spray', 'on') : btn('Comprar', 'spray', S.grana >= C.spray.cost ? '' : 'off'), 'item-spray', '🌶️ ' + pct(C.spray.chance) + ' de pegar');
        Object.keys(L.GEAR).forEach(function (id) { var g = L.GEAR[id]; if (g.corrida && !L.has(S, id)) h += item(g.name, g.txt + ' · ' + fmt(g.cost) + ' grana', btn('Comprar', 'gear-' + id, S.grana >= g.cost ? '' : 'off'), 'item-' + id, fxGear(id)); });
        h += '<h3>Especial de Dezembro · Centro</h3><p>Tudo para a Rosângela alcançar o ladrão.</p>';
        h += item('Panetone do Seu Tião', '+2h de pique (até 8h) · ' + fmt(D.panetone.cost) + ' grana', btn('Comprar', 'panetone', S.grana >= D.panetone.cost && S.pique < L.PIQUE_MAX ? '' : 'off'), 'item-panetone', '⚡ +2h de pique');
        h += item('Ventilador de Mão', R.fan ? 'Já está na bolsa: recupera o fôlego em ' + D.leque.stunSec + 's' : 'Recupera o fôlego em ' + D.leque.stunSec + 's em vez de 8s · ' + fmt(D.leque.cost) + ' grana', R.fan ? btn('Na bolsa', 'leque', 'on') : btn('Comprar', 'leque', S.grana >= D.leque.cost ? '' : 'off'), 'item-ventilador', '😮‍💨 fôlego em ' + D.leque.stunSec + 's');
      }
      h += '<h3>Fantasias de Carnaval (em breve)</h3><p>Ainda não estão à venda no beta. Toque em "Quero" nas que você compraria: isso ajuda a decidir o que fazer primeiro.</p>';
      L.COSTUMES.forEach(function (c) { h += item(c.name, 'Só visual, sem vantagem na briga', btn(wanted[c.id] ? 'Anotado!' : 'Quero', 'want-' + c.id, wanted[c.id] ? 'on' : ''), '', '✨ só visual'); });
    } else if (current === 'turma') {
      h += '<a class="btn zap" data-act="share-zap" href="' + zapLink(S) + '" target="_blank" rel="noopener">Mandar o jogo pelo WhatsApp</a>';
      h += item('Chame a turma pro Rolê', 'Prefere outro app ou copiar o link? É grátis.', btn('Outro jeito', 'share'));
      h += friendsSection();
      h += '<h3>Sua ficha</h3>';
      h += item('Inimigos derrotados: ' + fmt(S.kills), 'Arrastões desmontados: ' + S.bossWins + ' · Grana total: ' + fmt(S.totalGrana));
      if (L.ouvidorOpen(S)) h += item('Bolsas recuperadas: ' + fmt(S.run.escapes), 'Ladrão sumiu ' + fmt(S.run.caught) + ' vezes · Rei do Ouvidor preso ' + S.run.bossWins + ' vezes');
      h += trophyBlock();
      h += conqSection();
      h += '<h3>Bestiário de Copacabana</h3>';
      Object.keys(L.ENEMIES).forEach(function (id) { var bn = S.bestiary[id] || 0; h += item(L.ENEMIES[id].name, fmt(bn) + (bn === 1 ? ' derrotado' : ' derrotados')); });
      if (SITE.feedbackUrl) h += btn('Dar feedback sobre o beta', 'feedback');
      h += item('💡 Caixa de sugestões', 'Fase, item, piada ou bug: conte o que você quer ver no jogo.', btn('Mandar ideia', 'sugestao'));
      h += '<p>Em breve: amigos, ranking e guildas por time de futebol (Urubus FC, Almirantes, Tricolor Pó-de-Arroz e Estrela Solitária).</p>';
      h += btn('Apagar meu progresso', 'reset', 'off');
    }
    $('panel').innerHTML = h;
    var al = document.querySelector('.allph'); if (al) al.ontoggle = function () { allOpen = al.open; };
    var cb = document.querySelector('.conq-box'); if (cb) cb.ontoggle = function (ev) { if (ev.target === cb) conqOpen = cb.open; };
    var cd = document.querySelector('.conq-done'); if (cd) cd.ontoggle = function (ev) { if (ev.target === cd) conqDoneOpen = cd.open; };
    var am = $('autoMate'); if (am) am.onchange = function () { S.autoMate = am.checked; save(); };
  }

  var allOpen = false; // remembers whether "Ver todas as fases" is unfolded while the panel re-renders
  var wanted = {};
  try { wanted = JSON.parse(localStorage.getItem('role-wanted') || '{}') || {}; } catch (e) { wanted = {}; }

  $('panel').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var a = b.getAttribute('data-act'), ok = true;
    if (a === 'diff-3' && L.setDiff(S, 3)) { $('tvLine').textContent = '"BANDEIRA VERMELHA na orla! Plantão Sangue avisa: hoje só entra quem tem coragem... e boia!"'; ok = true; }
    else if (a.indexOf('area-') === 0) { var wasA = S.area; ok = L.setArea(S, Number(a.slice(5))); if (ok) { hit('area-' + S.area); tv(S.area === 1 ? centroOpenLine() : 'start'); if (wasA !== S.area) showJornal(S.area === 1 ? 'ouv' + (S.run.stage || 0) : 'copa'); } }
    else if (a === 'panetone') { ok = L.buyPanetone(S); if (ok) pop('NHAC! +2h', '#EF9F27', 40, 470, 210); }
    else if (a === 'protetor') { ok = L.buyProtetor(S); if (ok) pop(S.area === 1 ? 'PROTEGIDA!' : 'PROTEGIDO!', '#FAC775', 40, 470, 210); }
    else if (a === 'medalha') { ok = L.buyMedalha(S); if (ok) pop('AMÉM!', '#FAC775', 44, 470, 210); }
    else if (a === 'spray') { ok = L.buySpray(S); if (ok) pop('NA BOLSA!', '#E24B4A', 40, 470, 210); }
    else if (a === 'leque') { ok = L.buyLeque(S); if (ok) pop('FRESQUINHA!', '#85B7EB', 40, 470, 210); }
    else if (a.indexOf('cam-') === 0) { var cid = a.slice(4), cc = L.CAMELO_UP.filter(function (x) { return x.id === cid; })[0]; ok = L.buyCamelo(S, cid); if (ok) { hit('cam-' + cid); pop(cc.name.toUpperCase() + '!', '#FAC775', 30, 360, 200); $('tvLine').textContent = '"Comprinha no camelô: ' + cc.name + '! ' + cc.txt + '!"'; } }
    else if (a.indexOf('gear-') === 0) { var gid = a.slice(5); ok = L.buyGear(S, gid); if (ok) { hit('gear-' + gid); pop(L.GEAR[gid].name.toUpperCase() + '!', '#FAC775', 30, 360, 200); $('tvLine').textContent = '"Compra nova na orla: ' + L.GEAR[gid].name + '! ' + L.GEAR[gid].txt + '!"'; } }
    else if (a === 'boia') { ok = L.buyBoia(S); if (ok) { pop('BOIA!', '#E24B4A', 44, 190, 200); $('tvLine').textContent = '"' + L.tip('vala', 0.99) + '"'; } }
    else if (a === 'shoes') { ok = L.buyShoes(S); if (ok) pop('TÊNIS NOVO!', '#5DCAA5', 40, 470, 210); }
    else if (a.indexOf('phase-') === 0) ok = goPhase(Number(a.slice(6)));
    else if (a === 'ad-pique' || a === 'ad-kiosk') ok = watchAd(a.slice(3));
    else if (a.indexOf('stage-') === 0) {
      var sid = Number(a.slice(6)), was = S.run.stage; ok = L.setStage(S, sid);
      if (ok && was !== sid) { hit('stage-' + sid); tv('stage' + sid); pop(L.STAGES[sid].name.toUpperCase() + '!', '#FAC775', 34, 360, 170); showJornal('ouv' + sid); }
    }
    else if (a.indexOf('diff-') === 0) ok = L.setDiff(S, Number(a.slice(5)));
    else if (a.indexOf('mission-') === 0) { var mg = L.claimMission(S, +a.slice(8)); ok = mg > 0; if (ok) { hit('mission'); pop('MISSÃO! +' + fmt(mg), '#97C459', 34, 360, 200); } }
    else if (a.indexOf('ev-') === 0) { var ea = evNow, eg = a.slice(3), tBefore = ea && S.ev[ea.key].trophy, ep = L.evClaim(S, evToday(), eg); ok = ep > 0; if (ok) { hit('ev-claim-' + ea.id); var trNow = !tBefore && S.ev[ea.key].trophy; pop(trNow ? 'TROFÉU! +' + fmt(ep) : 'META! +' + fmt(ep), '#FAC775', 36, 360, 200); if (trNow) { hit('ev-trophy-' + ea.id); showModal(L.EVENTS[ea.id].emoji + ' Troféu: ' + ea.name, '<div class="conq-news"><div class="cn-mast">O BAFAFÁ · EXTRA</div><h3 class="cn-head">' + L.EVENTS[ea.id].head + '</h3><p class="cn-prize">+' + fmt(ep) + ' de grana</p><p class="cn-more">O troféu fica na aba Turma para sempre.</p></div>'); } } }
    else if (a === 'conq-all') { var ca = L.claimAllConq(S); ok = ca.items.length > 0; if (ok) { hit('conq-all'); pop('CONQUISTAS! +' + fmt(ca.grana), '#FAC775', 32, 360, 200); conqNews(ca.items, ca.grana); } }
    else if (a.indexOf('conq-') === 0) { var cq = a.slice(5), cg = L.claimConq(S, cq); ok = cg > 0; if (ok) { hit('conq-' + cq); pop('CONQUISTA! +' + fmt(cg), '#FAC775', 34, 360, 200); L.CONQ.forEach(function (c) { if (c.id === cq) { $('tvLine').textContent = '"Saiu no Bafafá: ' + c.head + '!"'; conqNews([c], cg); } }); } }
    else if (a === 'goto-turma') { document.querySelector('#tabs [data-t="turma"]').click(); return; }
    else if (a === 'pedido-collect') { var pc = L.collectPedido(S); ok = !!pc; if (ok) { hit('pedido-done'); pop('ENTREGUE! +' + fmt(pc.grana), '#97C459', 34, 360, 200); $('tvLine').textContent = '"' + pc.name + ': missão cumprida! O Seu Tião pagou ' + fmt(pc.grana) + ' de grana' + (pc.mates ? ' e ainda deu um Mate Tigrão' : '') + '."'; } }
    else if (a.indexOf('pedido-') === 0) { ok = L.startPedido(S, a.slice(7)); if (ok) hit('pedido-' + a.slice(7)); }
    else if (a === 'nick') { nickModal(); return; }
    else if (a === 'mycode') { codeModal(); return; }
    else if (a === 'addfriend') { addFriendModal(); return; }
    else if (a.indexOf('rank-') === 0) { rankMetric = a.slice(5); }
    else if (a.indexOf('unfriend-') === 0) { if (confirm('Tirar este amigo do ranking?')) L.removeFriend(S, a.slice(9)); }
    else if (a === 'altinha') { beforeMinigame(altinhaOpen); return; }
    else if (a.indexOf('vestir-') === 0) { ok = L.vestir(S, a.slice(7)); if (ok) pop('VESTIU!', '#F4C0D1', 36, 330, 200); }
    else if (a === 'ostras' && window.RoleOstras) { window.RoleOstras.open(); return; }
    else if (a === 'sorte' && window.RoleSorte) { beforeMinigame(function () { window.RoleSorte.open(); }); return; }
    else if (a.indexOf('act-') === 0 && window.RoleAct) { beforeMinigame(function () { window.RoleAct.open(a.slice(4)); }); return; }
    else if (a.indexOf('bicho-') === 0) { var bi = +a.slice(6); ok = L.buyBicho(S, today(), bi, Math.floor(Math.random() * 4294967296)); if (ok) { hit('bicho-buy'); $('tvLine').textContent = '"Bilhete do Bicho da Sorte na mão: ' + L.BICHOS[bi].name + '! O sorteio sai amanhã."'; } }
    else if (a === 'chest') { var ch = L.claimChest(S); ok = !!ch; if (ok) { hit('chest'); pop('BAÚ! +' + fmt(ch.grana), '#FAC775', 40, 360, 200); $('tvLine').textContent = '"Abriu o Baú do dia: ' + fmt(ch.grana) + ' de grana, ' + ch.mates + ' Mate Tigrão e mais pique! Amanhã tem outro!"'; } }
    else if (a.indexOf('lot-') === 0) { bizSel = a.slice(4); bizMsg = ''; var sc = $('panel').closest('.scroll'); if (sc) sc.scrollTop = 0; }
    else if (a === 'pr-all') ok = pracaAll();
    else if (a === 'sp-rever') ok = !!window.RoleCenaSP && window.RoleCenaSP.open();
    else if (a.indexOf('bz-') === 0) ok = bizAct(a);
    else if (a === 'collect') { var g = L.collectKiosk(S); if (g) pop('+' + fmt(g), '#97C459', 44, 360, 200); ok = g > 0; }
    else if (a === 'kiosk-mgr') { ok = L.hireKioskMgr(S); if (ok) { hit('kiosk-mgr'); pop('GERENTE CONTRATADA!', '#97C459', 34, 360, 200); $('tvLine').textContent = '"' + L.KIOSK_MGR.name + ' assumiu o caixa do Seu Tião. Fiado agora, só com ela olhando feio!"'; } }
    else if (a === 'kiosk-up') {
      var dish = L.nextKioskDish(S); ok = L.upgradeKiosk(S);
      if (ok && dish) { $('tvLine').textContent = '"Novidade no quiosque do Seu Tião: ' + dish.name + '! A orla toda vem provar!"'; pop('NOVO: ' + dish.name.toUpperCase() + '!', '#97C459', 26, 360, 200); }
    }
    else if (a === 'cord') ok = L.buyCord(S);
    else if (a === 'abada') ok = L.buyAbada(S);
    else if (a === 'toalha') { ok = L.buyToalha(S); if (ok) pop('TOALHA NOVA!', '#85B7EB', 36, 190, 210); }
    else if (a === 'oculos') { ok = L.buyOculos(S); if (ok) pop('ESTILO!', '#FAC775', 40, 190, 210); }
    else if (a === 'bag-itens' || a === 'bag-colecao') { bagView = a.slice(4); ok = true; }
    else if (a.indexOf('modelo-') === 0) {
      var mp = a.split('-');
      if (L.hasModelo(S, mp[1], mp[2])) ok = L.useModelo(S, mp[1], mp[2]);
      else { ok = L.buyModelo(S, mp[1], mp[2]); if (ok) { hit('modelo-' + mp[2]); pop('ESTILO!', '#FAC775', 40, S.area === 1 ? 470 : 190, 210); } }
    }
    else if (a === 'mates') { ok = L.buyMates(S, 5); if (ok) pop('OLHA O MATE!', '#EF9F27', 34, 190, 210); }
    else if (a.indexOf('dish-') === 0) {
      var did = a.slice(5); if (S.snackLeft > 0 && S.snack === did) ok = false; else ok = L.orderDish(S, did);
      if (ok) { var dn = L.dish(did); pop(did === 'chopp' ? 'SAÚDE!' : 'NHAC! ' + dn.name.toUpperCase(), '#97C459', did === 'chopp' ? 44 : 24, 360, 200); if (did === 'chopp') tv('chopp'); else $('tvLine').textContent = '"Saiu ' + dn.name + ' no quiosque do Seu Tião! ' + L.DISH_FX[did].txt + '!"'; }
    }
    else if (a === 'biscoito') { ok = L.buyBiscoito(S); if (ok) pop('CROC!', '#EF9F27', 40, 190, 210); }
    else if (a.indexOf('want-') === 0) {
      var id = a.slice(5);
      if (!wanted[id]) { wanted[id] = true; hit('want-' + id); try { localStorage.setItem('role-wanted', JSON.stringify(wanted)); } catch (er) {} }
    } else if (a === 'share-zap') { hit('share-zap'); return; // the link itself opens WhatsApp
    } else if (a === 'share') {
      hit('share');
      var shareUrl = shareLink(), shareTxt = shareText(S);
      var shareBox = function () { showModal('Chame a turma', '<p><a class="btn primary" href="' + zapLink(S) + '" target="_blank" rel="noopener">Mandar pelo WhatsApp</a></p><p>Ou copie o link:</p><p><input id="shareLink" readonly value="' + shareUrl + '" style="width:100%;box-sizing:border-box;font:inherit;padding:8px;border:2px solid #2C2C2A;border-radius:8px" onfocus="this.select()"></p>'); };
      if (navigator.share) { navigator.share({ title: 'Rolê', text: shareTxt, url: shareUrl }).catch(function (e) { if (!e || e.name !== 'AbortError') shareBox(); }); }
      else shareBox();
    } else if (a === 'sugestao') { if (window.RoleSugestoes) window.RoleSugestoes.open(); ok = !!window.RoleSugestoes;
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
    bizSel = ''; bizMsg = '';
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
      side: ['Cavaquinho no meio da rua vira obstáculo oficial', 'Mesa na calçada já ocupa até a faixa de pedestre', 'Dono do bar jura que viu tudo e pede música no Plantão Sangue'] },
    // Phases 9 to 14. Only the themes of famous tabloid covers are used; every headline is ours, with no real people.
    copa4: { bg: 'fundo-copacabana', hero: 'altinha', foe: 'chefe-arrastao', filter: 'saturate(1.2)',
      head: ['TOMAMOS SETE, MAS NA AREIA O PLACAR FOI NOSSO!', 'GERMÂNIA FAZ A FESTA NO TELÃO E O ARRASTÃO LEVA DE LAVADA NA AREIA!'],
      sub: ['Seleção do Brasilzão apanha no telão de Copacabana, a torcida fica pistola e o jogador de altinha segura as pontas', 'A cada gol da Germânia, uma onda de revoltado invade a orla. O herói responde na bolada'],
      side: ['Torcedor chora tanto que a maré sobe dois dedos', 'Gol de honra é comemorado como título mundial', 'Vendedor de bandeira faz promoção: "leva duas e esquece o placar"', 'Técnico do Brasilzão culpa o vento, o sol e o pombo'] },
    copa5: { bg: 'fundo-reveillon', hero: 'altinha', foe: 'chefe-arrastao', filter: '', fireworks: true,
      head: ['FOGO NO CÉU E ARRASTÃO NO CHÃO... DE BUNDA!', 'FELIZ ANO NOVO PRA TODO MUNDO, MENOS PRO ARRASTÃO!'],
      sub: ['Na virada, dois milhões de pessoas de branco olham pro céu e o jogador de altinha olha pro arrastão', 'Queima de fogos distrai a bandidagem e o herói da altinha aproveita cada estouro'],
      side: ['Turista pula sete ondas e pede música no Plantão', 'Branco total: até o pombo veio de roupa nova', 'Simpatia da lentilha esgota no quiosque do Seu Tião', 'Fogos atrasam três minutos e ninguém percebe'] },
    copa6: { bg: 'fundo-copacabana', hero: 'altinha', foe: 'paparazzo', filter: 'contrast(1.1) saturate(1.2)', flash: true,
      head: ['ACABOU! CASAL BRILHO-SARADO SE SEPARA E A AREIA PEGA FOGO!', 'FLASH, CLIQUE E BARRACO: PAPARAZZI INVADEM COPACABANA!'],
      sub: ['Kaká Brilho e Dudu Sarado terminam na frente do quiosque e a orla vira um formigueiro de câmeras', 'Paparazzi atrás do casal do momento atropelam a roda de altinha. O herói não gostou'],
      side: ['Kaká Brilho: "Fiquei com o guarda-sol"', 'Dudu Sarado posta indireta e ganha 2 milhões de curtidas', 'Fofoca do Dia já tem a palavra do dia: TÉRMINO', 'Óculos escuro esgota na orla em dez minutos'] },
    ouv4: { bg: 'fundo-ouvidor', hero: 'bancaria-sem-bolsa', foe: 'trombadao-bolsa', filter: 'brightness(.55) saturate(.9) hue-rotate(20deg)', tv: true,
      head: ['VILÃO MORRE NA NOVELA E LADRÃO É PRESO NO INTERVALO!', 'O CENTRO PAROU PRA VER O FINAL... MENOS A ROSÂNGELA!'],
      sub: ['Último capítulo da novela das nove esvazia a Rua do Ouvidor, e o Trombadão achou que ninguém ia ver', 'No intervalo comercial o bar inteiro sai pra rua ao mesmo tempo e vira pega-ladrão'],
      side: ['Final da novela tem mais audiência que o jogo de domingo', 'Fila do banheiro no intervalo dá volta no quarteirão', 'Bar inteiro jura que torceu pelo vilão'] },
    ouv5: { bg: 'fundo-ouvidor', hero: 'bancaria-sem-bolsa', foe: 'trombadao-bolsa', filter: 'saturate(1.4)', confetti: true,
      head: ['LADRÃO SE FANTASIA DE FOLIÃO E É PRESO PELA FANTASIA RIDÍCULA!', 'O BLOCO PASSOU E O TROMBADÃO DANÇOU!'],
      sub: ['Trombadão se esconde no meio do bloco vestido de pirata, mas o mestre de bateria apita e entrega', 'Confete, serpentina e perseguição: a Rosângela atravessa o bloco atrás da bolsa'],
      side: ['Folião de sereia jura que não viu nada', 'Estandarte do bloco vira obstáculo oficial', 'Bateria toca mais alto que a sirene da polícia'] },
    ouv6: { bg: 'fundo-ouvidor', hero: 'bancaria-sem-bolsa', foe: 'trombadao-bolsa', filter: 'saturate(.85) sepia(.15)', bikes: true,
      head: ['RIO A PÉ: CIDADE DESCOBRE QUE TEM PERNA!', 'SEM ÔNIBUS, SEM DESCULPA: BANCÁRIA ALCANÇA LADRÃO DE BIKE!'],
      sub: ['Greve deixa o Centro sem ônibus e o Trombadão tenta fugir de bike Laranjinha', 'Rosângela pega a bike da estação e dispara pela Rua do Ouvidor'],
      side: ['Fila do ponto de ônibus vira roda de conversa', 'Patinete abandonado ganha estátua no Largo da Carioca', 'Carioca descobre que dá pra ir a pé da Central à Praça XV'] },
    ouv7: { bg: 'fundo-lapa-loop', hero: 'bancaria-sem-bolsa', foe: 'trombadao-bolsa', filter: '', lights: true,
      head: ['SUBIU, CANSOU, DANÇOU: LADRÃO PERDE O FÔLEGO NO 150º DEGRAU!', 'LAPA PARA PRA VER: BANCÁRIA SOBE A ESCADARIA DE TÊNIS E SEM RESPIRAR FUNDO'],
      sub: ['Escadaria Colorida vira pista de perseguição e a plateia aplaude do bar', 'Quem tem fôlego chega primeiro: a Rosângela treina na academia do banco'],
      side: ['Artista de rua faz trilha sonora da corrida', 'Azulejo solto vira atração turística', 'Bar da esquina vende água de graça pra quem sobe correndo'] },
    ouv8: { bg: 'fundo-central-loop', hero: 'bancaria-sem-bolsa', foe: '', filter: '',
      head: ['VAGÃO COM 250% DE LOTAÇÃO ACEITA MAIS UMA!', 'CENTRAL EM POLVOROSA: BANCÁRIA CORRE CONTRA O RELÓGIO DAS 18H'],
      sub: ['Trem das 18h parte pontual pela primeira vez em décadas e lotado até o teto', 'Catraca emperrada vira obstáculo oficial da corrida'],
      side: ['Fila da bilheteria dá a volta no quarteirão', 'Ambulante de fone de ouvido vende o último do dia', 'Aviso de plataforma trocada confunde até os pombos'] },
    ouv12: { bg: 'fundo-cinelandia-loop', hero: 'bancaria-sem-bolsa', foe: 'trombadao-bolsa', filter: '', rain: true,
      head: ['CAIU GELO DO CÉU E O LADRÃO PEDIU ARREGO!', 'CHUVA DE GRANIZO: CINELÂNDIA VIRA PISTA DE PATINAÇÃO!'],
      sub: ['Pedra de gelo despenca no Centro, camelô vende capacete de panela e a Rosângela segue atrás da bolsa', 'Pancada de granizo em frente ao teatro: quem tem guarda-chuva é rei'],
      side: ['Vendedor de mate recolhe gelo de graça e comemora', 'Pombo se abriga na estátua e se recusa a sair', 'Carioca filma o granizo em pé, na vertical, do lado de fora'] },
    ouv11: { bg: 'fundo-boteco-loop', hero: 'garcom', foe: 'caloteiro-bolsa', filter: '',
      head: ['GARÇOM DO LEBLON CORRE COM BANDEJA CHEIA ATRÁS DE CALOTEIRO E NÃO DERRAMA UM CHOPP!', 'CALOTE NO BOTECO: ZECA NÃO DEIXA FIADO!'],
      sub: ['Trinta anos de balcão deram ao Zeca o equilíbrio de um atleta olímpico', 'Freguês de camisa florida tenta fugir pela calçada e a bandeja vai atrás'],
      side: ['Mesa sete jura que ia pagar depois', 'Cachorro de freguês entra na perseguição', 'Dono do boteco confere o caderninho do fiado'] },
    ouv10: { bg: 'fundo-karaoke-loop', hero: 'bancaria-cantando', foe: '', filter: '', lights: true,
      head: ['BANCÁRIA PEGA O MICROFONE NA LAPA E A PLATEIA PEDE BIS!', 'DUETO SURPRESA NO KARAOKÊ: ROSÂNGELA DIVIDE O MICROFONE E LEVA A CASA ABAIXO!'],
      sub: ['Pedido de música, fila do drink e muito aplauso: a Lapa vira palco para a bancária do Banco da Brasa', 'Quando a plateia não gosta, o cachê encolhe; quando adora, o dobro de aplausos'],
      side: ['Fila do drink dá a volta no balcão', 'Alguém furou a vez do microfone e o bar inteiro viu', 'Mesa de aniversário pede bis'] },
    ouv13: { bg: 'fundo-saara-loop', hero: 'deca', foe: '', filter: '', confetti: true,
      head: ['SAARA PARA PARA VER A DECA PECHINCHAR VELA DE ANIVERSÁRIO!', 'FESTA DA DONA MARLENE: DECA LEVA BALÃO ATÉ NO CABELO'],
      sub: ['Lista de quatro itens vira maratona entre carregadores e locutores de promoção', 'Vendedor jura que o preço era o último, pela quinta vez'],
      side: ['Balão gigante bloqueia a calçada', 'Locutor anuncia leve três e pague três', 'Aniversariante finge que não sabe de nada'] },
    ouv14: { bg: 'fundo-saara-loop', hero: 'deca', foe: '', filter: '', confetti: true,
      head: ['GLITTER TOMA O SAARA E RIO BRILHA ATÉ NO ESCURO!', 'SEREIA DE ÚLTIMA HORA: DECA MONTA FANTASIA EM TEMPO RECORDE'],
      sub: ['Saia de tule some das araras e fila do provador dobra a esquina', 'Deca pechincha tiara com a calculadora na mão'],
      side: ['Folião testa peruca há quarenta minutos', 'Pluma voadora vira assunto no Centro', 'Glitter promete sair do cabelo só em julho'] },
    ouv15: { bg: 'fundo-saara-loop', hero: 'deca', foe: '', filter: '', lights: true,
      head: ['13º EVAPORA NO SAARA EM MENOS DE UMA TARDE!', 'AMIGO SECRETO SALVO: CANECA É COMPRADA AOS 45 DO SEGUNDO TEMPO'],
      sub: ['Multidão de dezembro transforma cada loja numa prova de resistência', 'Pisca-pisca testado na porta quase apaga o quarteirão'],
      side: ['Fila do embrulho já tem síndico', 'Papai Noel de loja pede ventilador', 'Jingle toca pela milésima vez e ninguém aguenta'] },
    ouv16: { bg: 'fundo-saara-loop', hero: 'deca-caixa', foe: '', filter: '', confetti: true,
      head: ['DECA FECHA A COLEÇÃO E ANTIQUÁRIOS DO SAARA DECRETAM FERIADO!', 'A MADAME ENCONTRA O MALANDRO DEPOIS DE ANOS EM BRECHÓS SEPARADOS'],
      sub: ['Cinco peças de louça, uma caixa rosa e muita sola de tênis', 'Vendedor jura que o buldogue estava guardado só para ela'],
      side: ['Colecionador rival chora no balcão', 'Brechó da Zuleica abre até no almoço', 'Louça "de época" tem etiqueta da semana passada'] },
    ouv21: { bg: 'fundo-theatro-loop', hero: 'f3-theatro-a', foe: 'f3-theatro-ta', filter: '', lights: true,
      head: ['SHHH! PERSEGUIÇÃO PARA A ÓPERA NO MEIO DA ÁRIA!', 'BANCÁRIA CORRE NA PONTA DO PÉ NO THEATRO MUNICIPAL'],
      sub: ['Orquestra faz pausa e o ladrão congela feito estátua no tapete vermelho', 'Soprano agradece e dedica o bis à Rosângela'],
      side: ['Senhora de binóculo acompanha a corrida em vez da peça', 'Celular toca na plateia e o maestro vira de costas', 'Fantasma do Municipal nega tudo e pede um camarote'] },
    ouv22: { bg: 'fundo-samba-loop', hero: 'f3-samba-a', foe: 'f3-samba-ta', filter: '', confetti: true,
      head: ['NOTA DEZ! BANCÁRIA RECUPERA BOLSA SEM PERDER A BATIDA!', 'EVOLUÇÃO PERFEITA: A AVENIDA PARA PRA VER A PERSEGUIÇÃO'],
      sub: ['Jurados confundem a corrida com ala coreografada e pedem mais', 'Ladrão atravessa o samba e entrega a bolsa na Apoteose'],
      side: ['Ala das baianas gira e ninguém passa', 'Falso Rei Momo é desmascarado pela balança', 'Surdo perdido procura o dono na dispersão'] },
    ouv23: { bg: 'fundo-barca-loop', hero: 'f3-barca-b', foe: 'f3-barca-ta', filter: '',
      head: ['PIRATA ENJOA E BANCÁRIA ABORDA NO MEIO DA BAÍA!', 'BARCA PARA NITERÓI VIRA PISTA DE CORRIDA COM ONDA E TUDO'],
      sub: ['Rosângela se segura na onda e o ladrão rola até a proa', 'Passageiros nem levantam o olho: já viram coisa pior na barca'],
      side: ['Gaivota leva biscoito de passageiro distraído', 'Fila do café balança mais que a barca', 'Niterói garante que a melhor vista do Rio é de lá'] },
    ouv24: { bg: 'fundo-biblioteca-loop', hero: 'f3-biblioteca-a', foe: 'f3-biblioteca-ta', filter: '',
      head: ['CHUVA DE LIVROS NA BIBLIOTECA NACIONAL: BANCÁRIA E LADRÃO LEVAM A MESMA LIÇÃO!', 'SILÊNCIO, POR FAVOR: CORRIDA PASSA POR ENTRE AS ESTANTES'],
      sub: ['Guardião do Acervo perde a pose e pede desculpa à seção de obras raras', 'Rosângela usa dicionário como escudo e vence no vestibular da perseguição'],
      side: ['Bibliotecária pede silêncio até para o vento', 'Estudante dorme em cima da pilha e só acorda no fim da matéria', 'Exemplar de 1808 reaparece atrás da estante errada'] },
    ouv25: { bg: 'fundo-bondinho-loop', hero: 'f3-bondinho-a', foe: 'f3-bondinho-ta', filter: '',
      head: ['VENTANIA NO PÃO DE AÇÚCAR: LADRÃO BALANÇA E BANCÁRIA SEGURA FIRME!', 'PERSEGUIÇÃO NO BONDINHO TERMINA COM REI DOS MICOS SEM COROA'],
      sub: ['Turista perde o chapéu e ganha a melhor foto da viagem', 'Sagui passa correndo no cabo e ninguém entende como'],
      side: ['Chapéu amarrado vira o acessório mais disputado da Urca', 'Cabine VIP tem poltrona, mas não tem freio', 'Vista do morro continua de graça para quem sobe a pé'] },
    ouv26: { bg: 'fundo-feira-loop', hero: 'f3-feira-a', foe: 'f3-feira-ta', filter: '',
      head: ['FORRÓ NA FEIRA: BANCÁRIA ACERTA O COMPASSO E ALCANÇA O SANFONEIRO MASCARADO!', 'DE SÃO CRISTÓVÃO PARA O RIO TODO: PERSEGUIÇÃO TEM ZABUMBA'],
      sub: ['Casal de forró não para de dançar nem com ladrão passando no meio', 'Atravessou o compasso? A sanfona perdoa, a Rosângela não'],
      side: ['Barraca de tapioca vende mais que o palco', 'Triângulo some da roda e reaparece na mão do prefeito', 'Chapéu de couro esgota antes do meio-dia'] },
    ouv28: { bg: 'fundo-marco-loop', hero: 'f3-marco-a', foe: 'f3-marco-ta', filter: '',
      head: ['PROMOÇÃO RELÂMPAGO ACABA EM PERSEGUIÇÃO NA 25 DE MARÇO!', 'CARIOCA CHEGA A SÃO PAULO E JÁ PECHINCHA ATÉ COM LADRÃO'],
      sub: ['Rosângela compra um casaco e recupera a bolsa no mesmo quarteirão', 'Sacoleiras formam barreira humana e o meliante pede troco'],
      side: [['GAROA', 'Meteorologia promete as quatro estações antes do almoço'], ['MERCADO', 'Rei do Paraguaizinho lança relógio que acerta duas vezes por dia']] },
    ouv29: { bg: 'fundo-se-loop', hero: 'f3-se-a', foe: 'f3-se-ta', filter: '',
      head: ['MILAGRE NA SÉ: BANCÁRIA ATRAVESSA A PLATAFORMA NO RUSH!', 'FURADOR DE FILA É OBRIGADO A ESPERAR A VEZ'],
      sub: ['Testemunhas afirmam que ela passou sem pedir licença uma única vez', 'Segurança do metrô comemora: "primeira fila organizada do ano"'],
      side: [['TRÂNSITO', 'Marginal anda dois metros e vira notícia'], ['GASTRONOMIA', 'Carioca pede biscoito e recebe bolacha; climão']] },
    ouv30: { bg: 'fundo-liberdade-loop', hero: 'f3-liberdade-a', foe: 'f3-liberdade-ta', filter: '',
      head: ['NOITE DAS LANTERNAS TERMINA COM BIS E BOLSA RECUPERADA!', 'CARIOCA CANTA NA LIBERDADE E LADRÃO DESAFINA'],
      sub: ['Praça inteira acompanhou o refrão enquanto ela corria', 'Mestre do Karaokê perde a voz e o microfone'],
      side: [['GASTRONOMIA', 'Fila do guioza já é patrimônio do bairro'], ['TEMPO', 'Garoa espera o show acabar, por educação']] },
    ouv31: { bg: 'fundo-mercadao-loop', hero: 'f3-mercadao-a', foe: 'f3-mercadao-ta', filter: '',
      head: ['SANDUÍCHE GIGANTE SOBREVIVE A PERSEGUIÇÃO NO MERCADÃO!', 'BARÃO DA MORTADELA É PEGO COM A BOCA NA BOTIJA'],
      sub: ['Testemunhas contam as fatias que ficaram pelo caminho', 'Amostra grátis quase salva o meliante'],
      side: [['ECONOMIA', 'Preço da fruta exótica surpreende turista duas vezes'], ['SAÚDE', 'Médico recomenda dividir o lanche com mais três']] },
    ouv32: { bg: 'fundo-paulista-loop', hero: 'f3-paulista-a', foe: 'f3-paulista-ta', filter: '',
      head: ['ESTÁTUA VIVA SAI CORRENDO E PAULISTA NÃO ACREDITA!', 'BANCÁRIA FICA IMÓVEL, ESPERA E DÁ O BOTE'],
      sub: ['Moeda de cinquenta centavos muda o rumo da perseguição', 'Roda de capoeira vira barreira policial'],
      side: [['CULTURA', 'Banda de rua toca a mesma música há três horas'], ['ESPORTE', 'Skatista pede desculpa antes de bater']] },
    ouv33: { bg: 'fundo-ibira-loop', hero: 'f3-ibira-a', foe: 'f3-ibira-ta', filter: '',
      head: ['CINCO DA MANHÃ: BANCÁRIA ALCANÇA O COACH SEM FAZER LIVE!', 'MENTALIDADE NÃO BASTA: LADRÃO CANSA NA LADEIRA'],
      sub: ['Gansos do lago colaboram com a investigação', 'Grupo de corrida acha que era treino e acompanha'],
      side: [['BEM-ESTAR', 'Aula de ioga continua mesmo com sirene'], ['BICHOS', 'Capivara paulista nega parentesco com a carioca']] },
    ouv34: { bg: 'fundo-marginal-loop', hero: 'f3-marginal-a', foe: 'f3-marginal-ta', filter: '',
      head: ['ÚNICA COISA QUE ANDOU NA MARGINAL FOI A ROSÂNGELA!', 'MOTOBOY FANTASMA É VISTO À LUZ DO DIA'],
      sub: ['Motoristas aplaudem sem sair do lugar', 'Retrovisor voador é aceito como prova'],
      side: [['TRÂNSITO', 'Lentidão completa aniversário e ganha bolo'], ['SERVIÇO', 'Vendedor de água abre filial no corredor']] },
    ouv35: { bg: 'fundo-vila-loop', hero: 'f3-vila-a', foe: 'f3-vila-ta', filter: '',
      head: ['BANCÁRIA ENTRA NO BAR DA MODA SEM ESTAR NA LISTA!', 'HOSTESS RECONHECE: "AGORA ELA É VIP"'],
      sub: ['Fila de duas horas vira torcida organizada', 'Influenciador filma tudo e erra o foco'],
      side: [['NOITE', 'Bar com fila vazio por dentro, dizem testemunhas'], ['MODA', 'Pulseirinha de papel vira item de colecionador']] },
    ouv38: { bg: 'fundo-marquise-loop', hero: 'f3-marquise-a', foe: 'f3-marquise-ta', filter: '',
      head: ['BANCÁRIA DE PATINS PARA NO APITO E RECUPERA A BOLSA!', 'REI DA MARQUISE CAI SENTADO E ROSÂNGELA LEVA A MELHOR'],
      sub: ['Instrutor jura: "primeira aula e já freia melhor que eu"', 'Skatistas param a manobra para aplaudir'],
      side: [['PARQUE', 'Marquise lotada de patins no sábado de sol'], ['CORAÇÃO', 'Aula de patins vira o encontro mais comentado do parque']] },
    ouv39: { bg: 'fundo-pinheiros-loop', hero: 'f3-pinheiros-a', foe: 'f3-pinheiros-ta', filter: '',
      head: ['BANCÁRIA PEDALA NA MARGINAL E RECUPERA A BOLSA!', 'REI DO PEDAL FURA O PNEU NA PONTE E PERDE PARA ROSÂNGELA'],
      sub: ['Capivaras assistem a perseguição da margem do rio', 'Pelotão de ciclistas abre caminho para ela passar'],
      side: [['CIDADE', 'Ciclovia do rio bate recorde no pôr do sol'], ['CORAÇÃO', 'Casal de ciclistas é visto dividindo água de coco']] },
    ouv40: { bg: 'fundo-grafite-loop', hero: 'f3-grafite-a', foe: 'f3-grafite-ta', filter: '',
      head: ['BANCÁRIA ATRAVESSA JATO DE SPRAY E RECUPERA A BOLSA!', 'GRAFITEIRO SEM MOLDURA ESCORREGA NA TINTA E PERDE PARA ROSÂNGELA'],
      sub: ['Caio fecha o beco com uma escada de pintor', 'Turistas acham que a perseguição era performance'],
      side: [['ARTE', 'Mural novo mostra uma bancária correndo de salto'], ['CORAÇÃO', 'Casal visto escolhendo cor de spray juntos']] },
    ouv41: { bg: 'fundo-bras-loop', hero: 'f3-bras-a', foe: 'f3-bras-ta', filter: '',
      head: ['BANCÁRIA COMPRA MERCADORIA ÀS 4H E AINDA RECUPERA A BOLSA!', 'REI DO ATACADO SE ENROLA NO FARDO E PERDE PARA ROSÂNGELA'],
      sub: ['Caio carrega doze sacolas sem derrubar nenhuma', 'Feirantes dão desconto pra quem pega ladrão'],
      side: [['NEGÓCIOS', 'Loja da Rosângela recebe mercadoria fresquinha'], ['CORAÇÃO', 'Café com pão na chapa às cinco da manhã']] },
    ouv43: { bg: 'fundo-ceasa-loop', hero: 'f3-ceasa-a', foe: 'f3-ceasa-ta', filter: '',
      head: ['BANCÁRIA CARREGA MIL CAIXOTES E AINDA RECUPERA A BOLSA!', 'REI DO CAIXOTE TROPEÇA NA PRÓPRIA PILHA'],
      sub: ['Caio pega caixote no ar sem derrubar uma laranja', 'Feirantes do CEASA dão banana de brinde'],
      side: [['NEGÓCIOS', 'Banca de frutas da Rosângela abre às quatro da manhã'], ['CORAÇÃO', 'Café com pão de queijo no meio dos caminhões']] },
    ouv44: { bg: 'fundo-mercadao-loop', hero: 'f3-pastel-a', foe: 'f3-pastel-ta', filter: '',
      head: ['BANCÁRIA VENCE CONCURSO DO PASTEL E PEGA O LADRÃO!', 'PASTELEIRO FANTASMA É DESCLASSIFICADO'],
      sub: ['Júri dá nota dez para o pastel de queijo', 'Caio inscreveu a namorada sem avisar'],
      side: [['GASTRONOMIA', 'Mercadão bate recorde de pastel vendido'], ['CORAÇÃO', 'Caio come doze pastéis para ajudar no teste']] },
    ouv45: { bg: 'fundo-liberdade-loop', hero: 'f3-feiradom-a', foe: 'f3-feiradom-ta', filter: '',
      head: ['BANCÁRIA ATRAVESSA A FEIRA LOTADA E RECUPERA A BOLSA!', 'COLECIONADOR DE LEQUE SE ABANA E SE ENTREGA'],
      sub: ['Caio conhece atalho pela galeria', 'Barracas fecham a rua para ajudar'],
      side: [['PASSEIO', 'Feira de domingo bate recorde de guioza'], ['CORAÇÃO', 'Caio dá um leque de seda de presente']] },
    ouv46: { bg: 'fundo-marco-loop', hero: 'f3-natal25-a', foe: 'f3-natal25-ta', filter: '',
      head: ['BANCÁRIA ENFRENTA A VÉSPERA DE NATAL E RECUPERA A BOLSA!', 'PAPAI NOEL FALSIFICADO PERDE A BARBA NA LADEIRA'],
      sub: ['Choveu caixa de presente na promoção', 'Caio carregou doze sacolas de enfeite'],
      side: [['COMÉRCIO', 'Loja da Rosângela vai ter enfeite até o teto'], ['CORAÇÃO', 'Caio comprou um gorro igual pros dois']] },
    ouv47: { bg: 'fundo-bomretiro-loop', hero: 'f3-desfile-a', foe: 'f3-desfile-ta', filter: '',
      head: ['BANCÁRIA ROUBA A CENA NO DESFILE DO BOM RETIRO!', 'ESTILISTA COPIÃO É VAIADO NA PASSARELA'],
      sub: ['Plateia achou que a perseguição era parte do show', 'Costureiras fecham a rua com as araras'],
      side: [['MODA', 'Rosângela volta com ideias pra coleção da loja'], ['CORAÇÃO', 'Caio aplaudiu de pé na primeira fila']] },
    ouv48: { bg: 'fundo-paulista-loop', hero: 'f3-corrida-a', foe: 'f3-corrida-ta', filter: '',
      head: ['BANCÁRIA VENCE A CORRIDA DE FIM DE ANO E PEGA O LADRÃO!', 'CORREDOR DE FANTASIA TROPEÇA NA PRÓPRIA ROUPA'],
      sub: ['Torcida da calçada grita o nome dela', 'Medalha de participação vira medalha de ouro'],
      side: [['ESPORTE', 'Paulista lota de corredores no último domingo do ano'], ['CORAÇÃO', 'Caio chegou logo atrás, de mãos dadas']] },
    ouv49: { bg: 'fundo-livraria-loop', hero: 'f3-livraria-a', foe: 'f3-livraria-ta', filter: '',
      head: ['BANCÁRIA ENFRENTA CHUVA DE LIVROS E RECUPERA A BOLSA NA LIVRARIA!', 'TRAÇA DE ÓCULOS É PEGA NA ESTANTE DE RARIDADES'],
      sub: ['Fila do autógrafo deu a volta no quarteirão', 'Gerente pediu silêncio e ninguém ouviu'],
      side: [['LIVROS', 'Livraria do Conjunto bate recorde de vendas na noite de autógrafos'], ['CORAÇÃO', 'Caio dedicou um livro de receitas pra ela']] },
    ouv50: { bg: 'fundo-museu-loop', hero: 'f3-museu-a', foe: 'f3-museu-ta', filter: '',
      head: ['BANCÁRIA CONGELA DIANTE DAS ESTÁTUAS E PEGA O LADRÃO NO ESCURO!', 'ESTÁTUA QUE ANDA VOLTA PRO PEDESTAL ENVERGONHADA'],
      sub: ['Vigia noturno jura que viu uma estátua piscar', 'Piso do museu rangeu mais que de costume'],
      side: [['CULTURA', 'Museu da Luz vai abrir mais uma noite por mês'], ['CORAÇÃO', 'Caio sussurrou um elogio e uma estátua riu']] },
    ouv51: { bg: 'fundo-estacao-loop', hero: 'f3-estacao-a', foe: 'f3-estacao-ta', filter: '',
      head: ['BANCÁRIA PEGA O TREM DE DOMINGO E A BOLSA NA MESMA CORRIDA!', 'BILHETEIRO SUMIDO É ACHADO NO ÚLTIMO VAGÃO'],
      sub: ['Apito congelou a plataforma inteira por um segundo', 'Excursão perdeu o guia e achou o lanche'],
      side: [['TRANSPORTE', 'Estação da Luz lota de passeio no domingo'], ['CORAÇÃO', 'Caio guardou dois lugares na janela']] },
    ouv52: { bg: 'fundo-patins-loop', hero: 'f3-patins-a', foe: 'f3-patins-ta', filter: '',
      head: ['BANCÁRIA VENCE O CAIO NA CORRIDA DE PATINS DO IBIRAPUERA!', 'CAIO DE PATINS TURBO PERDE NA ÚLTIMA CURVA E PAGA O AÇAÍ'],
      sub: ['Ultrapassagem por dentro na marquise levanta a torcida', 'Pombo da ciclofaixa foi o único a sair ileso'],
      side: [['ESPORTE', 'Pista do Ibirapuera fica cheia de patinador no fim de semana'], ['CORAÇÃO', 'Perdedor paga açaí e pede revanche']] },
    ouv53: { bg: 'fundo-sup-loop', hero: 'f3-sup-a', foe: 'f3-sup-ta', filter: '',
      head: ['BANCÁRIA ENFRENTA MAROLA DE LANCHA E RECUPERA A BOLSA NA GUARAPIRANGA!', 'LANCHINHA PIRATA FICA SEM GASOLINA NO MEIO DA REPRESA'],
      sub: ['Instrutor garante que ela nunca tinha remado antes', 'Pedalinho de cisne foi o único a chegar seco'],
      side: [['LAZER', 'Represa de Guarapiranga lota de gente no domingo'], ['CORAÇÃO', 'Caio ficou na doca torcendo e de colete por precaução']] },
    ouv54: { bg: 'fundo-regata-loop', hero: 'f3-regata-a', foe: 'f3-regata-ta', filter: '',
      head: ['BANCÁRIA VENCE O CAIO NA REGATA DE VELEIRO DA GUARAPIRANGA!', 'CAIO CAPITÃO PERDE NA BOIA E PAGA O PASTEL DE CAMARÃO'],
      sub: ['Vento a favor decide a prova no último bordo', 'Torcida do cais pede revanche no mesmo dia'],
      side: [['ESPORTE', 'Clube de vela da represa recebe a primeira regata do ano'], ['CORAÇÃO', 'Perdedor paga pastel de camarão e promete treinar']] },
    ouv55: { bg: 'fundo-piquenique-loop', hero: 'f3-piquenique-a', foe: 'f3-piquenique-ta', filter: '',
      head: ['BANCÁRIA ENFRENTA CHUVA DE FRISBEE E RECUPERA A BOLSA NO VILLA-LOBOS!', 'FORMIGA GIGANTE ABANDONA PIQUENIQUE E VOLTA PRO FORMIGUEIRO'],
      sub: ['Jogo de frisbee no gramado deixa três feridos de leve e nenhum sanduíche', 'Cachorro solto aprova a perseguição'],
      side: [['LAZER', 'Parque Villa-Lobos lota no domingo de sol'], ['CORAÇÃO', 'Caio levou o violão e acompanhou a perseguição']] },
    ouv56: { bg: 'fundo-jaragua-loop', hero: 'f3-jaragua-a', foe: 'f3-jaragua-ta', filter: '',
      head: ['BANCÁRIA SOBE O PICO DO JARAGUÁ NA NEBLINA E TRAZ A BOLSA DE VOLTA!', 'GUIA PERDIDO É ACHADO NO MIRANTE COM O MAPA DE CABEÇA PRA BAIXO'],
      sub: ['Guarda-parque diz que nunca viu neblina tão rápida', 'Trilheiros aplaudem no último degrau'],
      side: [['AVENTURA', 'Pico do Jaraguá bate recorde de trilheiros do ano'], ['CORAÇÃO', 'Caio esperou no mirante com a garrafa térmica']] },
    ouv57: { bg: 'fundo-embu-loop', hero: 'f3-embu-a', foe: 'f3-embu-ta', filter: '',
      head: ['BANCÁRIA RECUPERA A BOLSA NA FEIRA DE EMBU SEM QUEBRAR UM BIBELÔ!', 'REI DO BIBELÔ TROPEÇA NA PRÓPRIA PILHA DE CERÂMICA'],
      sub: ['Caio segura seis sacolas no ar e vira atração da feira', 'Artesão oferece brinde pelo susto'],
      side: [['CULTURA', 'Feira de artesanato de Embu reúne mais de cem bancas'], ['CORAÇÃO', 'Caio carregou as compras até o carro e ganhou um bibelô']] },
    ouv58: { bg: 'fundo-barcopin-loop', hero: 'f3-barcopin-a', foe: 'f3-barcopin-ta', filter: '',
      head: ['BANCÁRIA ENFRENTA ONDAS NO RIO PINHEIROS E TRAZ A BOLSA DE VOLTA!', 'CAPIVARA-REI ABDICA DO TRONO NO MEIO DO RIO'],
      sub: ['Barqueiro jura que nunca viu capivara de coroa', 'Capitão do barco toca a buzina em homenagem'],
      side: [['MEIO AMBIENTE', 'Rio Pinheiros ganha passeio de barco e plateia nas margens'], ['CORAÇÃO', 'Caio levou o cooler e distribuiu gelada no convés']] },
    ouv59: { bg: 'fundo-farialima-loop', hero: 'f3-farialima-a', foe: 'f3-farialima-ta', filter: '',
      head: ['BANCÁRIA CRUZA A FARIA LIMA EM SILÊNCIO E RECUPERA A BOLSA!', 'GERENTE DO JURO ALTO PERDE A REUNIÃO PRA PRÓPRIA PASTA'],
      sub: ['Segurança do banco elogia o passo de ninja nos corredores', 'Estagiário aprova o empréstimo da boutique'],
      side: [['ECONOMIA', 'Faria Lima tem semana de reuniões de crédito lotadas'], ['CORAÇÃO', 'Caio esperou na porta giratória com o café quente']] },
    ouv60: { bg: 'fundo-oscar-loop', hero: 'f3-oscar-a', foe: 'f3-oscar-ta', filter: '',
      head: ['BANCÁRIA VIRA ATRAÇÃO NA OSCAR FREIRE E RECUPERA A BOLSA!', 'INFLUENCER DO PROVADOR PERDE OS SEGUIDORES NA HORA'],
      sub: ['Vídeo da perseguição passa de um milhão de visualizações', 'Lojistas aplaudem das vitrines'],
      side: [['MODA', 'Oscar Freire lança coleção de vitrines de inverno'], ['CORAÇÃO', 'Caio segurou as sacolas e fingiu que era modelo']] },
    ouv61: { bg: 'fundo-shopping-loop', hero: 'f3-shopping-a', foe: 'f3-shopping-ta', filter: '',
      head: ['BANCÁRIA VISITA O PONTO DA BOUTIQUE E ENFRENTA ESCADA ROLANTE!', 'SEGURANÇA DO SHOPPING DEVOLVE A BOLSA COM CONTINÊNCIA'],
      sub: ['Lojista do corredor oferece desconto no aluguel', 'Promotora de perfume jura que não viu nada'],
      side: [['COMÉRCIO', 'Shopping Jardim Imperial prepara a abertura de novas lojas'], ['CORAÇÃO', 'Caio esperou na praça de alimentação com dois sorvetes']] },
    ouv62: { bg: 'fundo-boutique-loop', hero: 'f3-boutique-a', foe: 'f3-boutique-ta', filter: '',
      head: ['BOUTIQUE DA ROSÂNGELA INAUGURA LOTADA E SEM UMA TAÇA QUEBRADA!', 'CONCORRENTE DA FRENTE PERDE A FREGUESIA NO PRIMEIRO DIA'],
      sub: ['Fila dobrou a esquina do shopping', 'Primeiro vestido foi vendido em dois minutos'],
      side: [['MODA', 'Shopping Jardim Imperial ganha boutique nova no segundo andar'], ['CORAÇÃO', 'Caio fez a reverência e serviu champanhe sem derrubar nada']] },
    ouv63: { bg: 'fundo-festarua-loop', hero: 'f3-festarua-a', foe: 'f3-festarua-ta', filter: '',
      head: ['BANCÁRIA CORRE NO COMPASSO DO FESTIVAL E RECUPERA A BOLSA!', 'DJ DO POSTE PERDE O SINAL NO MEIO DO REMIX'],
      sub: ['Produtor jura que a perseguição era parte do show', 'Malabarista largou as claves pra aplaudir'],
      side: [['MÚSICA', 'Festival de rua toma a Augusta com cinco palcos'], ['CORAÇÃO', 'Caio dançou na calçada e esqueceu o sorvete']] },
    ouv64: { bg: 'fundo-blocosp-loop', hero: 'f3-blocosp-a', foe: 'f3-blocosp-ta', filter: '',
      head: ['BLOCO DA VILA MADALENA PARA PRA VER A BANCÁRIA RECUPERAR A BOLSA!', 'FOLIÃO DE PERNAS DE PAU TROPEÇA NO PRÓPRIO ESTANDARTE'],
      sub: ['Mestre da bateria diz que o compasso dela é de passista', 'Confete cobriu a rua inteira'],
      side: [['CARNAVAL', 'Blocos de rua enchem a Vila Madalena antes do horário'], ['CORAÇÃO', 'Caio ganhou uma coroa de papel e não quer mais tirar']] },
    ouv65: { bg: 'fundo-theatrosp-loop', hero: 'f3-theatrosp-a', foe: 'f3-theatrosp-ta', filter: '',
      head: ['BANCÁRIA CRUZA O THEATRO MUNICIPAL NA PONTA DO PÉ E RECUPERA A BOLSA!', 'FANTASMA DO CAMAROTE É VAIADO EM SILÊNCIO'],
      sub: ['Soprano agradece com uma nota aguda e um buquê', 'Lanterninha elogia o passo de bailarina'],
      side: [['CULTURA', 'Theatro Municipal de São Paulo abre a temporada de gala'], ['CORAÇÃO', 'Caio se perdeu entre as cortinas e achou o camarim']] },
    ouv66: { bg: 'fundo-bixiga-loop', hero: 'f3-bixiga-a', foe: 'f3-bixiga-ta', filter: '',
      head: ['BANCÁRIA ATRAVESSA A FESTA ITALIANA SEM DERRUBAR UMA PIZZA!', 'NONNO DAS MASSAS ESCORREGA NA PRÓPRIA FARINHA'],
      sub: ['Cantineiro garante que a receita da bancária é de família', 'Sanfoneiro tocou a música da vitória'],
      side: [['GASTRONOMIA', 'Bixiga reúne cantinas na maior festa italiana do ano'], ['CORAÇÃO', 'Caio pegou três pizzas no ar e comeu uma']] },
    ouv67: { bg: 'fundo-viradasp-loop', hero: 'f3-viradasp-a', foe: 'f3-viradasp-ta', filter: '',
      head: ['BANCÁRIA ATRAVESSA A PAULISTA NA VIRADA E RECUPERA A BOLSA!', 'ESTOURADOR DE CHAMPANHE FICA SEM ESPUMA NA CONTAGEM'],
      sub: ['Papel picado cobriu a avenida inteira', 'Vendedor de fogos jura que o ladrão não comprou nada'],
      side: [['VIRADA', 'Paulista recebe milhares de pessoas de branco para os fogos'], ['CORAÇÃO', 'Caio fez seis pedidos e esqueceu todos']] },
    ouv68: { bg: 'fundo-mirante-loop', hero: 'f3-mirante-a', foe: 'f3-mirante-ta', filter: '',
      head: ['BANCÁRIA SOBE ATÉ O MIRANTE E RECUPERA A BOLSA COM VISTA PRO CENTRO!', 'ASCENSORISTA SUMIDO É ACHADO NO ANDAR ERRADO'],
      sub: ['Turista tirou foto da perseguição achando que era show', 'Garçom do terraço serviu café pra todo mundo'],
      side: [['TURISMO', 'Terraços do Centro viram o novo passeio da cidade'], ['CORAÇÃO', 'Caio contou os degraus e parou no cento e vinte']] },
    ouv42: { bg: 'fundo-kart-loop', hero: 'f3-kart-a', foe: 'f3-kart-ta', filter: '',
      head: ['BANCÁRIA VENCE AS 24 HORAS DE KART NA ÚLTIMA CURVA!', 'CAIO PERDE A CORRIDA E PAGA O JANTAR'],
      sub: ['Ultrapassagem por dentro no S emociona o box', 'Equipe rival pede a receita do pit stop'],
      side: [['ESPORTE', 'Kartódromo atravessa a noite com o farol aceso'], ['CORAÇÃO', 'Perdedor paga rodízio e pede revanche']] },
    ouv37: { bg: 'fundo-augusta-loop', hero: 'f3-augusta-a', foe: 'f3-augusta-ta', filter: '',
      head: ['BANCÁRIA DESCE A AUGUSTA NO GRAVE E RECUPERA A BOLSA!', 'DJ DA CALÇADA ERRA A VIRADA E ROSÂNGELA LEVA A MELHOR'],
      sub: ['Fila da balada vira torcida às duas da manhã', 'Espetinheiro garante: "ela não perdeu um passo"'],
      side: [['NOITE', 'Caixa de som na calçada bate recorde de decibéis'], ['MODA', 'Tênis de plataforma volta com tudo na Augusta']] },
    ouv36: { bg: 'fundo-minhocao-loop', hero: 'f3-minhocao-a', foe: 'f3-minhocao-ta', filter: '',
      head: ['BANCÁRIA ALCANÇA PATINADOR NO MINHOCÃO E RECUPERA A BOLSA!', 'DOMINGO NO ELEVADO: ROSÂNGELA VENCE O PATINADOR TURBO'],
      sub: ['Pipoqueiro garante: "nunca vi ninguém correr tanto de tênis"', 'Ciclistas tocam a campainha em homenagem'],
      side: [['CIDADE', 'Elevado fechado vira o maior quintal do Centro'], ['LAZER', 'Fila da pipoca bate recorde de domingo']] },
    ouv27: { bg: 'fundo-corcovado-loop', hero: 'f3-corcovado-a', foe: 'f3-corcovado-ta', filter: '',
      head: ['NEBLINA NO CORCOVADO: ROSÂNGELA ENCONTRA O REI DO RIO NA LANTERNA!', 'ÚLTIMO ROLÊ: BANCÁRIA CHEGA AOS PÉS DO CRISTO COM A BOLSA NA MÃO'],
      sub: ['Guia de capa amarela garante que o caminho existe, só não dá pra ver', 'Trem panorâmico apita e a corrida vira cartão-postal'],
      side: ['Maquinista confere o horário duas vezes na neblina', 'Bota de trilha esgota na bilheteria do Cosme Velho', 'Rio inteiro se despede de um capítulo e já pergunta do próximo'] },
    ouv20: { bg: 'fundo-copacabana', hero: 'bancaria-sem-bolsa', foe: '', filter: '',
      head: ['BANCÁRIA TROCA O CRACHÁ PELA BARRA FIXA NA ORLA DO LEME!', 'ROSÂNGELA FECHA O CIRCUITO E O LEME PARA PRA APLAUDIR'],
      sub: ['Seis aparelhos, areia quente e um sol que não espera ninguém', 'Roupa nova de academia vira assunto antes mesmo da primeira série'],
      side: ['Fila da barra fixa já tem senha', 'Marombeiro conta série em voz alta e a orla inteira decora', 'Conjunto de marca inventada esgota na feira'] },
    ouv17: { bg: 'fundo-rampa-loop', hero: 'geraldo', foe: 'cambista', filter: '',
      head: ['SEU GERALDO SOBE A RAMPA ATRÁS DE CAMBISTA E ARRASTA MULTIDÃO!', 'CLÁSSICO NO MARACANÃ: INGRESSO SOME NA BILHETERIA E TORCEDOR PROMETE BUSCAR NO PÉ'],
      sub: ['Torcedor do Urubu FC diz que pode faltar comida em casa, mas jogo ele não perde', 'Butico, do Bacalhau FC, pede licença e promete levar a bandeira'],
      side: ['Fila da bilheteria já tem senha e presidente', 'Vendedor de bandeira dobra o preço no apito', 'Roda de batuque atrasa quem tem pressa'] },
    ouv18: { bg: 'fundo-geral-loop', hero: 'geraldo', foe: 'corneteiro', filter: '', rain: true,
      head: ['SOL, CHUVA E COPO VOADOR: GERAL NÃO ARREDA O PÉ!', 'RADINHO SOME E TORCEDOR FICA SEM SABER O PLACAR DO JOGO QUE ESTÁ VENDO'],
      sub: ['Em pé, na ponta dos dedos, geraldino jura que viu o lance inteiro', 'Corneteiro é visto correndo com um radinho no último volume'],
      side: ['Vovó da Bandeira forra o cimento e abre o biscoito', 'Mágico Mascarado não consegue sumir com o zero do placar', 'Homem grita "Pra frente!" até no intervalo'] },
    ouv19: { bg: 'fundo-geral-verde-loop', hero: 'geraldo', foe: 'perna-de-pau', filter: '', confetti: true,
      head: ['BOLA CAI NA GERAL E A PELADA SAI MELHOR QUE O JOGO!', 'SEU GERALDO SALVA A BOLA E É CARREGADO PELA TORCIDA'],
      sub: ['Perna de Pau tenta ficar com a bola de lembrança e não passa do escanteio', 'Camisa 10 do Urubu FC pede a bola de volta com autógrafo e tudo'],
      side: ['Butico faz embaixadinha e agradece os aplausos', 'Mate acaba no segundo tempo', 'Torcedor do Bacalhau FC diz que a pelada foi roubada'] },
    ouv9: { bg: 'fundo-estudio-loop', hero: 'bancaria-sem-bolsa', foe: 'trombadao-bolsa', filter: '', tv: true,
      head: ['RECORDE DE AUDIÊNCIA: PERSEGUIÇÃO AO VIVO PARA O BRASIL INTEIRO!', 'TROCA-TROCA NA TV: APRESENTADORA SAI DO SANGUE E VAI PRO CAFÉ DA MANHÃ'],
      sub: ['Estúdio da Rede Bolha vira cenário de corrida com câmera em todo canto', 'Audiômetro estoura e diretor promete prêmio e bolo pra equipe'],
      side: ['Figurinista perde o sapato no meio da corrida', 'Fio de microfone derruba três figurantes', 'Assistente de palco pede silêncio, em voz alta'] }
  };
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function showJornal(key) {
    var j = JORNAL[key]; if (!j) return;
    var jhero = key === 'ouv20' && L.roupaDe(S) ? 'bancaria-fit-' + L.roupaDe(S) : j.hero; // in the gym she shows up in what she bought
    var art = SITE.artDir || 'art/game/';
    var date = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    var sides = j.side.slice().sort(function () { return Math.random() - 0.5; }).slice(0, 2);
    var h = '<div class="jn" role="dialog" aria-label="Capa do jornal O Bafafá"><div class="jn-page">' +
      '<div class="jn-mast"><b>O BAFAFÁ</b><span>' + date + ' · R$ 1,00 · Ano 1, nº ' + (100 + S.bossWins + S.run.escapes % 900) + '</span></div>' +
      '<div class="jn-tag">' + (key.indexOf('copa') === 0 ? 'ORLA' + (key.length > 4 ? ' · ' + L.DIFFS[Number(key.slice(4))].name.toUpperCase() : '') : 'CENTRO · ' + L.STAGES[Number(key.slice(3))].name.toUpperCase()) + '</div>' +
      '<h2 class="jn-head">' + pick(j.head) + '</h2>' +
      '<div class="jn-photo"><div class="jn-bg" style="background-image:url(' + art + j.bg + '.png);filter:' + (j.filter || 'none') + '"></div>' +
      (j.lights ? '<div class="jn-lights"></div>' : '') + (j.rain ? '<div class="jn-rain"></div>' : '') +
      (j.fireworks ? '<div class="jn-fogos"></div>' : '') + (j.confetti ? '<div class="jn-confete"></div>' : '') + (j.flash ? '<div class="jn-flash"></div>' : '') +
      (j.tv ? '<div class="jn-badge">📺 ÚLTIMO CAPÍTULO</div>' : '') + (j.bikes ? '<div class="jn-badge">🚲 GREVE</div>' : '') +
      '<img class="jn-hero" src="' + art + jhero + '.png" alt="" onerror="this.remove()">' + (j.foe ? '<img class="jn-foe" src="' + art + j.foe + '.png" alt="" onerror="this.remove()">' : '') + '</div>' +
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
    if (ok) meta.topPhase = Math.max(meta.topPhase || 0, i);
    if (ok && before !== i) announcePhase(i);
    return ok;
  }
  function announcePhase(i) {
      var ph = L.PHASES[i]; hit('phase-' + i);
      if (ph.area === 1) tv('stage' + ph.sub); else tv(ph.sub >= 4 ? 'diff' + ph.sub : 'start');
      if (ph.area === 0 && ph.sub === 3) $('tvLine').textContent = '"BANDEIRA VERMELHA na orla! Plantão Sangue avisa: hoje só entra quem tem coragem... e boia!"';
      showJornal(jornalKey(ph));
      renderHud(); renderPanel();
  }
  function jornalKey(ph) { return ph.area === 1 ? 'ouv' + ph.sub : (JORNAL['copa' + ph.sub] ? 'copa' + ph.sub : 'copa'); }
  var PHASE_STORY = [
    '', 'Os pombos estão mais brigões e a orla esquentou. Desmonte o Arrastão!',
    'Hora do almoço no Centro. Roubaram a bolsa da Rosângela, bancária do <b>Banco da Brasa</b>, dentro de um restaurante na Rua do Ouvidor! Ela corre atrás do Trombadão no meio da multidão. Pegou a bolsa: grana e XP. Ele sumiu: ela tenta de novo. O pique é o mesmo para os dois personagens.',
    'Copacabana ficou Sinistra: água-viva, sol de rachar e guarda-sol voador. Hora de voltar pra orla!',
    'Lapa à noite: arcos, bares e a Escadaria Colorida. ' + STAGE_INFO[7],
    'A Dona Marlene faz aniversário e a Deca ficou com a lista dos enfeites. ' + STAGE_INFO[13],
    STAGE_INFO[1], 'O céu escureceu de repente! ' + STAGE_INFO[12],
    'Bandeira vermelha: a Vala e a Ressaca chegaram. Compre a Boia do Salva-vidas na Loja!',
    'Central do Brasil na hora do rush. ' + STAGE_INFO[8],
    'O Carnaval está chegando e a Deca não tem fantasia! ' + STAGE_INFO[14],
    STAGE_INFO[2], 'A Deca ganhou uma caixa rosa vazia: falta a coleção inteira! ' + STAGE_INFO[16], 'Dia de clássico no Maracanã! ' + STAGE_INFO[17], 'Projeto verão: a Rosângela resolveu treinar na praia. ' + STAGE_INFO[20], 'Noite de karaokê na Lapa: a Rosângela subiu no palco! ' + STAGE_INFO[10],
    STAGE_INFO[3],
    'Dia de jogo! Copacabana assiste à semifinal no telão da areia, e a Germânia não perdoa. ' + COPA_INFO[4],
    'De volta ao Maracanã! ' + STAGE_INFO[18], 'Calote no Leblon! ' + STAGE_INFO[11],
    'Noite de gala na Cinelândia: a Rosângela ganhou um convite! ' + STAGE_INFO[21],
    'Dezembro no Saara: hora dos presentes de Natal. ' + STAGE_INFO[15],
    'O Carnaval chegou e a Rosângela vai desfilar! ' + STAGE_INFO[22],
    'Noite do último capítulo da novela das nove da Rede Bolha. ' + STAGE_INFO[4],
    'Fim de semana em Niterói... se a barca deixar. ' + STAGE_INFO[23],
    'Virada do ano em Copa! Areia lotada de gente de branco. ' + COPA_INFO[5],
    'Gol do Urubu FC! ' + STAGE_INFO[19], 'Um bloco de rua passa pelo Ouvidor e o Trombadão se esconde no meio dos foliões. ' + STAGE_INFO[5],
    'Fofoca na orla! ' + COPA_INFO[6],
    'Greve geral no Rio! ' + STAGE_INFO[6],
    'Noite de gravação na Rede Bolha. ' + STAGE_INFO[9],
    'Prova de fogo na Biblioteca Nacional: a bolsa foi parar entre as estantes. ' + STAGE_INFO[24],
    'Passeio na Urca: o ladrão subiu no bondinho! ' + STAGE_INFO[25],
    'Domingo de forró na Feira de São Cristóvão. ' + STAGE_INFO[26],
    'O último rolê do Rio: a neblina desceu no Corcovado e o Rei do Rio está lá em cima. ' + STAGE_INFO[27],
    'Primeiro dia em São Paulo: a Rosângela foi na 25 de Março comprar um casaco. ' + STAGE_INFO[28],
    'Segunda-feira, seis da tarde, e o Banco fica do outro lado da cidade. ' + STAGE_INFO[29],
    'Sábado à noite: a Rosângela foi cantar pra matar a saudade do Rio. ' + STAGE_INFO[30],
    'Dizem que paulistano de verdade encara o sanduíche. Ela topou. ' + STAGE_INFO[31],
    'Domingo sem carro na avenida mais famosa da cidade. ' + STAGE_INFO[32],
    'O novo chefe marcou reunião correndo, no parque, antes de amanhecer. ' + STAGE_INFO[33],
    'Chuva, sexta-feira e a Marginal inteira parada. ' + STAGE_INFO[34],
    'Aniversário de um colega do Banco no bar mais disputado da Vila. ' + STAGE_INFO[35],
    'Domingo de folga: a Rosângela foi caminhar no Minhocão, o elevado fechado para carros. ' + STAGE_INFO[36],
    'Sexta à noite: a turma do Banco marcou o happy hour na Augusta, e a rua virou uma pista de dança. ' + STAGE_INFO[37],
    'Na fila do espetinho da Augusta a Rosângela conheceu o Caio, instrutor de patins, que chamou ela pra uma aula no sábado. ' + STAGE_INFO[38],
    'A aula foi um sucesso e o Caio convidou de novo: agora é pedalar juntos na ciclovia do Rio Pinheiros no fim da tarde. ' + STAGE_INFO[39],
    'Depois do pedal o Caio quis mostrar o lugar preferido dele: um beco cheio de grafite na Vila Madalena. ' + STAGE_INFO[40],
    'Agora é a vez da Rosângela: ela leva o Caio às quatro da manhã no Brás pra comprar mercadoria pra loja. ' + STAGE_INFO[41],
    'O Caio desafiou: 24 Horas de Kart na Granja Viana, um contra o outro, e quem perder paga o jantar. ' + STAGE_INFO[42],
    'Com a loja crescendo, a Rosângela vai de madrugada ao CEASA comprar fruta, e o Caio vai junto carregar caixote. ' + STAGE_INFO[43],
    'De volta ao Mercadão: o Caio inscreveu a Rosângela no Concurso do Pastel sem avisar. ' + STAGE_INFO[44],
    'Domingo de folga: os dois voltam à Liberdade pra feira, e o Caio quer comprar um leque pra ela. ' + STAGE_INFO[45],
    'Natal chegando e a loja precisa de enfeite: a Rosângela e o Caio enfrentam a 25 de Março na véspera. ' + STAGE_INFO[46],
    'O Bom Retiro chamou a Rosângela pra ver um desfile na rua: ela quer ideias de roupa pra loja, e o Caio quer só o pastel da esquina. ' + STAGE_INFO[47],
    'Último domingo do ano: o Caio inscreveu os dois na corrida da Paulista, de número no peito. ' + STAGE_INFO[48],
    'A Rosângela quer vender livros na loja e foi à noite de autógrafos na Livraria do Conjunto. ' + STAGE_INFO[49],
    'O Caio ganhou dois ingressos da noite no museu da Luz e a bancária foi de sapato mudo. ' + STAGE_INFO[50],
    'Domingo de trem na Estação da Luz: o Caio quer um passeio e o ladrão quer a bolsa. ' + STAGE_INFO[51],
    'Dia de festa no Ibirapuera: o Caio desafiou a Rosângela pra uma corrida de patins, e o perdedor paga o açaí. ' + STAGE_INFO[52],
    'Domingo na represa: a Rosângela faz a primeira aula de stand-up paddle e o ladrão foge de pedalinho. ' + STAGE_INFO[53],
    'O Caio alugou dois veleiros na Guarapiranga e desafiou a Rosângela pra uma regata de pastel de camarão. ' + STAGE_INFO[54],
    'Domingo no Villa-Lobos: a Rosângela estende a toalha de piquenique e o ladrão corre pelo gramado com a bolsa. ' + STAGE_INFO[55],
    'A Rosângela encara a trilha do Pico do Jaraguá atrás do ladrão, no meio da neblina. ' + STAGE_INFO[56],
    'Sábado de feira em Embu das Artes: a Rosângela escolhe cerâmica com o Caio e o ladrão aparece entre as bancas. ' + STAGE_INFO[57],
    'Passeio de barco no Rio Pinheiros: a Rosângela embarca com o Caio e o ladrão foge num barquinho com a bolsa. ' + STAGE_INFO[58],
    'Rodada de bancos na Faria Lima: a Rosângela atrás do empréstimo da boutique e o ladrão correndo pelos corredores. ' + STAGE_INFO[59],
    'Tarde de compras na Oscar Freire: as vitrines brilham, as câmeras ligam e o ladrão passa correndo com a bolsa. ' + STAGE_INFO[60],
    'Visita ao Shopping Jardim Imperial: a Rosângela vai ver o ponto da futura boutique e o ladrão aparece pelos corredores. ' + STAGE_INFO[61],
    'Dia da inauguração da boutique: a Rosângela abre a loja nova no shopping e o Concorrente da Frente quer estragar a festa. ' + STAGE_INFO[62],
    'Festival de rua na Augusta: a Rosângela vai ver o som dos palcos e o ladrão aparece no meio da multidão. ' + STAGE_INFO[63],
    'Domingo de bloco na Vila Madalena: a Rosângela segue o surdo com o Caio e o ladrão se esconde no confete. ' + STAGE_INFO[64],
    'Noite de gala no Theatro Municipal: a Rosângela de vestido e o ladrão levando a bolsa da soprano. ' + STAGE_INFO[65],
    'Festa italiana no Bixiga: a Rosângela de avental com a bandeja de pizzas e o ladrão fugindo entre as mesas. ' + STAGE_INFO[66],
    'Virada de ano na Paulista: a Rosângela de branco no meio da multidão e o ladrão escondido no papel picado. ' + STAGE_INFO[67],
    'Pôr do sol no terraço do Centro: a Rosângela sobe até o mirante e o ladrão tenta fugir pelo elevador. ' + STAGE_INFO[68]
  ];
  /* Help for newcomers (docs/SPEC.md "Avisos para quem começa"). */
  var faintRun = 0, faintPhase = -1, faintAskedAt = 0, FAINT = { live: 3, away: 5, gap: 600000, mates: [30, 20] }; // 10 was not enough in the simulation: he ran out again
  // Text and button for an open phase the player never entered; '' when there is none.
  function phaseNewsHtml(s, wasOpen, top) {
    var n = L.openPhases(s), i = n - 1;
    if (i <= Math.max(top || 0, L.currentPhase(s)) || (L.PHASES[i].goal === 'stageBags' && L.goalHave(s, i) > 0)) return '';
    var from = Math.max(wasOpen, 1) + 1, txt = n <= wasOpen ? 'A Fase ' + n + ' está aberta e você ainda não foi lá' : from === n ? 'Fase ' + n + ' aberta!' : 'Fases ' + from + (n - from > 1 ? ' a ' : ' e ') + n + ' abertas!';
    return '<p><b>🗺️ ' + txt + '</b><br><small>' + L.phaseName(i) + '</small></p><p>' + btn('Ir para a Fase ' + n, 'phase-' + i, 'primary') + '</p>';
  }
  function faintStuck(s, faints, need) { return s.area === 0 && s.diff > 0 && s.mates <= 0 && faints >= need; }
  function faintHelpHtml(s) {
    var qty = FAINT.mates.filter(function (n) { return s.grana >= L.mateCost(s, n); })[0], can = !!qty;
    return '<p><b>🥤 Seu jogador está desmaiando porque o Mate acabou.</b><br><small>' + (can ? 'Com Mate na mochila ele se recupera sozinho no meio da briga.' : 'Ainda falta grana para o Mate. Na Fase 1 os inimigos são mais fracos: junte grana e nível e volte.') + '</small></p>' +
      '<p>' + (can ? btn('Comprar ' + qty + ' Mates: ' + fmt(L.mateCost(s, qty)) + ' grana', 'help-mate-' + qty, 'primary') + '</p><p>' : '') + btn('Voltar para a Fase 1', 'phase-0', can ? '' : 'primary') + '</p>';
  }
  function overlayOpen() { return [].some.call(document.querySelectorAll('.alt-over,.cl-back,.intro,[role="dialog"]'), function (el) { return el.getClientRects().length > 0; }); }
  function faintCheck() {
    var ph = L.currentPhase(S);
    if (ph !== faintPhase || S.mates > 0) { faintPhase = ph; faintRun = 0; return; }
    if (!faintStuck(S, faintRun, FAINT.live) || Date.now() - faintAskedAt < FAINT.gap || current !== 'role' || !$('modal').hidden || overlayOpen()) return;
    faintAskedAt = Date.now(); faintRun = 0;
    showModal('Ele precisa de ajuda!', faintHelpHtml(S));
  }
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
    var ad = e.target.closest('[data-act="ad-offline"]');
    if (ad) { $('modal').hidden = true; notePlay(); watchAd('offline', awayGrana); return; }
    var hm = e.target.closest('[data-act^="help-mate-"]');
    if (hm) { if (L.buyMates(S, +hm.getAttribute('data-act').slice(10))) { pop('OLHA O MATE!', '#EF9F27', 34, 190, 210); hit('help-mate'); } $('modal').hidden = true; notePlay(); save(); renderHud(); renderPanel(); return; }
    var b = e.target.closest('[data-act^="phase-"]'); if (!b) return;
    goPhase(Number(b.getAttribute('data-act').slice(6))); $('modal').hidden = true; notePlay();
  });

  var awayGrana = 0; // grana of the last 'enquanto você estava fora' summary, doubled once by a video
  function today() { return brDate(Date.now()); }
  var AD_TXT = { offline: 'dobrar a grana que você ganhou fora', pique: '+2h de pique', kiosk: '+1h de vendas no quiosque' };
  function watchAd(spot, amount) {
    if (!L.adLeft(S, today())) { showModal('Chega de vídeo por hoje!', '<p>São ' + L.AD.daily + ' vídeos com prêmio por dia. Amanhã tem mais.</p>'); return false; }
    if (!L.adCan(S, spot, amount)) return false;
    hit('ad-click-' + spot);
    function grant() {
      var got = L.adReward(S, spot, today(), amount);
      if (spot === 'offline') awayGrana = 0;
      hit('ad-viewed-' + spot); save(); renderHud(); renderPanel();
      var t = spot === 'pique' ? '+' + Math.round(got / 60) + 'h DE PIQUE!' : '+' + fmt(got) + ' GRANA!';
      pop(t, '#97C459', 40, 360, 200);
      return t;
    }
    if (inApp()) { // the phone app: AdMob rewarded video (app-video.js); never our Shorts or the web ads
      var noVideo = function () { showModal('Sem vídeo agora', '<p>Nenhum vídeo disponível no momento. Tente de novo daqui a pouco.</p>'); };
      if (!window.RoleAppVideo.ready()) { noVideo(); return false; }
      pop('CARREGANDO VÍDEO…', '#FAC775', 30, 360, 200);
      return window.RoleAppVideo.play({ onReward: grant, onNoVideo: noVideo, onClosed: function () { pop('VÍDEO FECHADO: SEM PRÊMIO', '#F09595', 26, 360, 200); } });
    }
    if (!rwOn && vidOn()) { // until AdSense: our own Novela da Fofoca Shorts from YouTube (shorts.js), prize only when watched to the end
      return window.RoleShorts.play({ prize: AD_TXT[spot], onReward: grant, hit: hit,
        onNoVideo: function () { showModal('Sem vídeo agora', '<p>Nenhum vídeo disponível no momento. Tente de novo daqui a pouco.</p>'); } });
    }
    if (!rwOn) { // switch off: our own screen, no bonus, the click is counted
      showModal('Anotado, valeu!', '<p>Os vídeos com prêmio ainda não estão ligados no beta. Seu "Quero" ajuda a decidir se eles entram.</p><p><a href="https://fofocadodia.com.br/" target="_blank" rel="noopener">🔎 Enquanto isso, jogue o Fofoca do Dia</a></p>');
      return true;
    }
    var granted = false;
    window.adBreak({ type: 'reward', name: 'role-' + spot,
      beforeReward: function (showAdFn) {
        showModal('Assistir um vídeo?', '<p>Assista a um vídeo curto até o fim e ganhe: <b>' + AD_TXT[spot] + '</b>.</p><p><button class="btn primary" type="button" id="adGo">📺 Assistir o vídeo</button></p><p><small>Hoje: ' + L.adLeft(S, today()) + ' de ' + L.AD.daily + ' vídeos.</small></p>');
        $('adGo').onclick = function () { $('modal').hidden = true; showAdFn(); };
      },
      adViewed: function () { granted = true; grant(); },
      adDismissed: function () { pop('VÍDEO FECHADO: SEM PRÊMIO', '#F09595', 26, 360, 200); },
      adBreakDone: function (info) {
        if (!granted && info && info.breakStatus !== 'dismissed' && info.breakStatus !== 'viewed') showModal('Sem vídeo agora', '<p>Nenhum vídeo disponível no momento. Tente de novo daqui a pouco.</p>');
      }
    });
    return true;
  }
  if (isLocal) window.__roleWatchAd = watchAd;
  /* A video when a minigame opens (owner, 3 Dec: "os videos devem aparecer tb na abertura dos minigames"). It can be
     skipped, gives no prize, comes at most once every minigameVideoSecs, and the game always opens afterwards. */
  var introAt = 0;
  function beforeMinigame(open) {
    var gap = SITE.minigameVideoSecs == null ? 180 : SITE.minigameVideoSecs, now = Date.now();
    if (now - introAt < gap * 1000) { open(); return; }
    var shown = false;
    if (inApp()) shown = window.RoleAppVideo.between(open);
    else if (rwOn) { shown = true; window.adBreak({ type: 'next', name: 'role-minigame', adBreakDone: function () { open(); } }); }
    else if (window.RoleShorts && window.RoleShorts.ready()) shown = window.RoleShorts.play({ intro: true, onClose: open, hit: hit });
    if (shown) introAt = now; else open();
  }
  // Used by atividades.js (quiz, areia, futevôlei, dominó): the state, and a refresh after a prize.
  window.RoleGame = { L: L, state: function () { return S; }, today: today, fmt: fmt, hit: hit,
    done: function (text) { save(); renderHud(); renderPanel(); if (text) pop(text, '#97C459', 34, 360, 200); } };

  function showModal(title, body) { $('mTitle').textContent = title; $('mBody').innerHTML = body; $('modal').hidden = false; }
  $('mOk').onclick = function () { $('modal').hidden = true; notePlay(); };
  function dur(secs) { var h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60); return (h ? h + 'h ' : '') + m + 'min'; }
  function showSummary(r, live, wasOpen, faints) {
    if (!r || r.secs < 120) return;
    var help = faintStuck(S, faints || 0, FAINT.away) ? faintHelpHtml(S) : phaseNewsHtml(S, wasOpen == null ? L.openPhases(S) : wasOpen, meta.topPhase);
    showModal(live ? 'Você voltou!' : 'Enquanto você estava fora (' + dur(r.secs) + ')',
      '<ul>' + (r.kills ? '<li>' + fmt(r.kills) + ' inimigos derrotados</li>' : '') + '<li>+' + fmt(r.grana) + ' grana</li>' +
      (r.levels ? '<li>+' + r.levels + ' nível(is)</li>' : '') +
      (r.bossWins ? '<li>' + r.bossWins + ' arrastão(ões) desmontado(s)</li>' : '') +
      (r.escapes ? '<li>' + fmt(r.escapes) + ' bolsa(s) recuperada(s) no Ouvidor</li>' : '') +
      (r.runLevels ? '<li>Bancária: +' + r.runLevels + ' nível(is)</li>' : '') +
      (r.runBossWins ? '<li>Rei do Ouvidor vencido ' + r.runBossWins + ' vez(es)</li>' : '') +
      (S.kioskMgr ? '<li>Quiosque: ' + L.KIOSK_MGR.name + ' te entregou +' + fmt(r.kioskPaid) + ' grana</li>' : '<li>Quiosque: +' + fmt(r.kiosk) + ' grana no caixa</li>') +
      (r.biz > 0 ? '<li>Outros negócios: +' + fmt(r.biz) + ' grana nos caixas</li>' : '') +
      (r.secs > L.TICK_CAP ? '<li>(o rolê conta até 8h fora)</li>' : '') + '</ul>' +
      help +
      (vidOn() && r.grana > 0 && L.adLeft(S, today()) ? (awayGrana = r.grana, '<p>' + btn('📺 Assistir um vídeo e dobrar: +' + fmt(Math.min(r.grana, L.kioskRate(S) * L.AD.offlineCapH)) + ' grana', 'ad-offline', help ? '' : 'primary') + '</p>') : ''));
  }

  document.addEventListener('visibilitychange', function () { if (document.hidden) save(); else liveTick(); });
  window.addEventListener('pagehide', save);

  /* ---------- start ---------- */
  // São Paulo is open to all (L.SP.on, 9 Dec); ?sp on this PC is kept for the test links.
  if (isLocal && /[?&]sp(&|=|$)/.test(location.search)) L.SP.on = true;
  // ?sp=demo plays the scene on a made-up empire, to look at it: nothing is saved.
  if (window.RoleCenaSP && L.SP.on) {
    var demo = /[?&]sp=demo(&|$)/.test(location.search) ? L.newState(Date.now(), 7) : null;
    if (demo) { demo.feitas = L.SP.rioPhases; demo.kioskLevel = 8; demo.biz = { mate: { lvl: 10, stock: 0 }, barca: { lvl: 4, stock: 0 }, estudio: { lvl: 3, stock: 0 } }; }
    window.RoleCenaSP.start({ L: L, state: function () { return demo || S; }, save: demo ? function () {} : save, arrived: demo ? null : function () { announcePhase(L.SP.rioPhases); } });
    if (demo || (TESTE && !S.sp)) window.RoleCenaSP.open();
  }
  if (location.search.indexOf('selftest') >= 0) { runSelftest(); }
  else if (fresh) {
    showModal('Bem-vindo ao Rolê!', '<p>Copacabana está um caos: pombos brigões, baratas voadoras, ladrões de canga, sol de rachar e o arrastão.</p><p>Seu jogador de altinha encara tudo isso <b>sozinho</b>, até com o jogo fechado.</p><p><small>Beta grátis. Seu progresso fica salvo neste aparelho.</small></p>');
  } else if (summary && summary.secs >= 120) { showSummary(summary, false, openAway, (S.faints || 0) - faintsAway); }
  else notePlay();

  // owner 4 Dec: the karaoke (and any phase with its own intro lines) does not open with the restaurant-robbery news
  function centroOpenLine() { var k = 'stage' + (S.run.stage || 0); return S.run.stage && L.hasLine(k) ? k : 'runStart'; }
  if (S.area === 1) tv(centroOpenLine());
  if (location.search.indexOf('selftest') < 0) inviteFromUrl();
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
      var c = [testVisit('', st), testVisit('?amigo=ana', st), testVisit('?selftest&nointro', st), testVisit('?nointro&cb=1', st), testVisit('', st), testVisit('?semcontar', st), testVisit('', st), testVisit('?semcontar=0', st), testVisit('', st)].map(Number).join('');
      check('contador: links de teste e aparelho marcado não contam, jogador conta', c === '001101100', c);
    })();

    (function () {
      var keepS = S, keepC = current, z = L.newState(T0, 93); z.level = 7; S = z; current = 'turma'; renderPanel();
      var el = $('panel').querySelector('[data-act="share-zap"]'), href = el ? el.getAttribute('href') : ''; S = keepS; current = keepC; renderHud(); renderPanel();
      var txt = decodeURIComponent(href.split('?text=')[1] || '');
      check('turma: o botão do WhatsApp leva o convite com o nível e o link do jogo', /^https:\/\/wa\.me\/\?text=/.test(href) && /nível 7 /.test(txt) && txt.slice(-shareLink().length) === shareLink(), txt);
    })();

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
    function toSP(c, id) { if (!L.STAGES[id].sp) return; for (var q = 28; q < L.STAGES.length; q++) c.run.byStage[q] = Math.max(c.run.byStage[q] || 0, 5000); var on = L.SP.on; L.SP.on = true; L.spChoose(c, 'venda'); L.setPhase(c, L.phaseOf(1, id) ); L.SP.on = on; }
    function stageRun(id, lvl) {
      var c = L.newState(0, 61 + id); c.feitas = 35; c.bossWins = 2; c.level = 60; c.run.bossWins = 10; c.run.level = lvl; c.run.shoes = 4; c.run.byStage = { 7: 100, 10: 600, 11: 2000, 12: 300, 13: 200, 14: 500, 15: 1500, 16: 400, 17: 5000, 18: 5000, 19: 5000, 20: 5000 }; c.run.onTime = 25; L.setArea(c, 1); L.setStage(c, id); c.pique = 1e9; if (L.STAGES[id].sp) { c.run.byStage[28] = 5000; toSP(c, id); }
      var g0 = c.grana, ev = { slip: 0, fork: 0, alert: 0 }, mx = 0;
      for (var k = 0; k < 3 * 3600; k++) { L.tick(c); mx = Math.max(mx, c.run.forkN); c.events.forEach(function (e) { if (ev[e.kind] != null) ev[e.kind]++; }); c.events = []; }
      c.pique = L.PIQUE_MAX;
      return { maxFork: mx, rate: c.run.escapes / Math.max(1, c.run.escapes + c.run.caught), gph: (c.grana - g0) / 3, ev: ev, ok: L.valid(c) };
    }
    var sr = L.STAGES.map(function (g) { return stageRun(g.id, g.unlock + 10); });
    out.push('INFO Ouvidor stages (Tênis Foguete, unlock+10, 3h): ' + sr.map(function (x, i) { return L.STAGES[i].name + ' ' + Math.round(100 * x.rate) + '% ' + Math.round(x.gph) + '/h'; }).join(' · '));
    check('every Ouvidor stage playable with gear (>= 45% bags)', sr.every(function (x) { return x.rate >= 0.45 && x.ok === null; }), sr.map(function (x) { return Math.round(100 * x.rate) + '%'; }).join('/'));
    var pathOrder = L.PHASES.filter(function (p) { return p.area === 1; }).map(function (p) { return p.sub; });
    check('harder Ouvidor stage pays more per hour (in the order of the path)', pathOrder.every(function (id, i) { return i === 0 || sr[id].gph > sr[pathOrder[i - 1]].gph; }), pathOrder.map(function (id) { return Math.round(sr[id].gph); }).join(' < '));
    check('each stage has its own number of crowd forks', sr.every(function (x, i) { return x.maxFork === L.STAGES[i].forks.length; }), sr.map(function (x) { return x.maxFork; }).join('/'));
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
      var oc = L.newState(0, 103); L.camelClaim(oc, D, 8); delete oc.act.n.camelo; delete oc.act.cmWins; L.migrate(oc);
      check('Camelô: save antigo ganha os contadores e continua válido', L.valid(oc) === null && L.actLeft(oc, 'camelo', D) === 3 && L.camelGoal(oc) === L.CAMELO.goal);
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
    check('itens de fase: cada um rende mais na própria fase', faseN === 144 && !faseBad.length, faseOut.join(', ') + (faseBad.length ? ' | fracos: ' + faseBad.join(' ') : ''));
    var topBad = [], topPct = [], topN = 0, tops = Object.keys(L.GEAR).filter(function (id) { return L.GEAR[id].top; });
    tops.forEach(function (id) {
      var g = L.GEAR[id]; if (g.stage == null) return; topN++;
      if (faseBase[g.stage] == null) faseBase[g.stage] = faseRun(g.stage, null);
      var v = faseRun(g.stage, id), pc = Math.round(100 * (v / faseBase[g.stage] - 1));
      topPct.push(id + ' +' + pc + '%'); if (!(v > faseBase[g.stage] * 1.15)) topBad.push(id + ' ' + pc + '%');
    });
    check('itens top: 55 de fase, cada um rende bem mais na própria fase', topN === 69 && !topBad.length, topPct.join(', ') + (topBad.length ? ' | fracos: ' + topBad.join(' ') : ''));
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
      var T = [10, 20, 45, 60, 90, 45, 120, 150, 180, 210, 225, 240, 245, 285, 285, 270, 300, 330, 315, 360, 300, 375, 300, 390, 300, 420, 400, 450, 480, 510, 540, 270, 330, 380, 540], c = L.newState(0, 44), mins = [], bad = [];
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
    check('login: save da nuvem só entra se passar na conferência do jogo (lixo, versão errada e números absurdos são recusados)', !!RC && RC.incomingOk(cBig) && !RC.incomingOk('lixo') && !RC.incomingOk(JSON.stringify({ state: { v: 2 } })) && !RC.incomingOk(cBad) && RC.summary('lixo') === null);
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
      check('fases novas: ordem do caminho, textos, jornal e chefes próprios', L.phaseName(20) === 'Cinelândia · Noite de Ópera' && L.phaseName(22) === 'Sambódromo · Dia de Desfile' && L.phaseName(24) === 'Praça XV · Barca para Niterói' && L.phaseName(31) === 'Biblioteca Nacional · Chuva de Livros' && L.phaseName(34) === 'Corcovado · O Último Rolê' && L.PHASES.length === 76 && [21, 22, 23, 24, 25, 26, 27].every(function (id) { return !!STAGE_INFO[id] && !!JORNAL['ouv' + id] && L.hasLine('stage' + id) && L.hasLine('runBoss' + id) && L.hasLine('runBossWin' + id) && !!L.CHASERS[L.STAGES[id].boss]; }), L.phaseName(20));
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
      var v = done(); L.spChoose(v, 'venda');
      for (var j = 0; j < 7300; j++) L.tick(v);
      check('SP: the sale pays at once and Rio stops', v.grana === sv && L.spWallet(v, 'rio') === 1800 && v.kioskStock === 0 && v.biz.mate.stock === 0 && !v.biz.mate.ev, v.grana + ' / ' + L.spWallet(v, 'rio'));
      L.spTravel(v, 'rio'); v.grana = 1e9;
      check('SP: after the sale there is nothing left to manage in Rio', !L.bizUpgrade(v, 'mate') && !L.bizOpen(v, 'cadeira') && !L.upgradeKiosk(v) && !!v.biz.mate);
      var old = done(); delete old.sp; L.migrate(old);
      check('SP: an old save migrates with nothing lost', old.sp === null && old.grana === 1000 && old.biz.mate.stock === 300);
      var p1 = done(); p1.bossWins = 2; var shut = !L.setPhase(p1, 35) && !L.setStage(p1, 28) && L.pathLen(p1) === 35;
      L.spChoose(p1, 'holding'); p1.grana = 5e8;
      var in1 = L.setPhase(p1, 35), wal = p1.sp.city === 'sp' && p1.run.stage === 28 && L.pathLen(p1) === L.PHASES.length, next = !L.setPhase(p1, 36);
      var buy = L.buyGear(p1, 'megafonepromo') && L.buyGear(p1, 'sacoleiro') && !L.buyGear(p1, 'vagaovip');
      p1.run.byStage[28] = L.PHASES[35].need; var in2 = L.setPhase(p1, 36) && p1.run.stage === 29;
      check('SP: 25 de Março and Sé open only after the choice, in order, with the SP wallet', shut && in1 && wal && next && buy && in2 && L.valid(p1) === null, [shut, in1, wal, next, buy, in2].join(' '));
      var jn = ['ouv28', 'ouv29'].every(function (k) { return !!JORNAL[k]; }) && [28, 29].every(function (id) { return !!STAGE_INFO[id] && L.hasLine('stage' + id) && L.hasLine('runBoss' + id) && L.hasLine('runBossWin' + id) && !!L.CHASERS[L.STAGES[id].boss]; });
      check('SP: both phases have story, front page, TV lines and their own boss', jn && !!PHASE_STORY[35] && !!PHASE_STORY[36]);
      var sp6 = [30, 31, 32, 33, 34, 35];
      check('SP 38-43: texts, newspaper, boss and six poses names for each', sp6.every(function (id) { return !!STAGE_INFO[id] && !!JORNAL['ouv' + id] && L.hasLine('stage' + id) && L.hasLine('runBoss' + id) && L.hasLine('runBossWin' + id) && !!L.CHASERS[L.STAGES[id].boss] && !!F3_SET[id] && !!SP_ART[id] && L.STAGES[id].sp; }) && L.phaseName(37) === 'Liberdade · Festival das Lanternas' && L.phaseName(42) === 'Vila Madalena · A Fila do Bar da Moda' && L.PHASES.length === 76, L.phaseName(42));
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
      [66, 73, 'Bixiga · Festa Italiana', 'bixiga', ['luvaforno', 'tabuleiromassa', 'cantinaparticular'], ['derruba', 'caioSegura']], [67, 74, 'Paulista · Virada de Ano', 'viradasp', ['chapeuvirada', 'tacadourada', 'varandavirada'], ['granizo']], [68, 75, 'Terraço do Centro · Mirante', 'mirante', ['tenisgrudado', 'lunetamirante', 'terracoparticular'], ['escada', 'onda', 'balanco']]].forEach(function (x) { // phases 46-47 (dono, 11 dez): patins na Marquise, pedal na Marginal Pinheiros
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
        var rio = L.spWallet(c, 'rio'), only = L.bizHere(c).every(function (d) { return d.sp; }) && L.bizHere(c).length === 24;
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
      check('SP negócios: about 48 h to pay back, in phase order, own choices', L.BIZ.filter(function (d) { return d.sp && !d.camelo && !d.moves; }).every(function (d, i, a) { var h = d.open / d.base; return h > 46 && h < 50 && d.fase >= 36 && d.fase <= 100 && (i === 0 || (d.fase > a[i - 1].fase && d.open > a[i - 1].open)) && !!L.BIZ_DEC_NAMES[d.id]; }));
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
      check('SP: every panel of the scene has its text', ids.length === 9 && ids.every(function (id) { return cn.PANELS[id] && cn.PANELS[id].text.length; }), ids.join(','));
    })();

    window.__roleSelftest = { pass: pass, lines: out };
    showModal(pass ? 'Self-test: PASS' : 'Self-test: FAIL', '<pre style="white-space:pre-wrap;font-size:12px">' + out.join('\n') + '</pre>');
  }
})();
