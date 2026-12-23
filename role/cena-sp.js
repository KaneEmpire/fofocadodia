/* São Paulo, step 2: the moving scene, as comic panels, with the player's choice in the middle (docs/SPEC.md).
   Hidden unless RoleLogic.SP.on (today only on this PC, with ?sp). The rules stay in logic.js. */
(function () {
  'use strict';
  var ART = 'art/game/sp-';
  var PANELS = {
    carta: { fx: 'tremer', text: ['Sexta, 17h55. O gerente chama: o Banco quer a Rosângela em São Paulo. Segunda-feira.'] },
    onibus: { fx: 'passar', text: ['Ônibus leito. O Cristo vai ficando pequeno…', '…e os negócios, quem vai cuidar?'] },
    assina: { fx: 'chegar', rain: '✨', text: ['Nasce a Rosângela Participações. Agora é DOUTORA Rosângela.'] },
    cofre: { fx: 'chegar', rain: '🪙', text: ['Cada barraca manda a parte dela. O cofrinho nunca mais teve folga.'] },
    conta: { fx: 'tremer', rain: '💵', text: ['O Sargento Peixoto conta o pagamento: um… dois… três…', '…"Perdi a conta. Vou começar de novo."'] },
    mala: { fx: 'pular', rain: '💵', text: ['Cinco recontagens depois, a mala é sua!'] },
    rede: { fx: 'balancar', rain: '💤', text: ['Peixoto assume o quiosque. Primeira medida da nova gestão: instalar uma rede.'] },
    chegada: { fx: 'chegar', garoa: true, text: ['São Paulo. 11 graus e garoa.', 'Ninguém avisou.'] },
    lxmala: { fx: 'passar', text: ['Lisboa. A mala chegou. Os negócios ficaram.', 'E quem vai cuidar de São Paulo daqui?'] },
    lxassina: { fx: 'chegar', rain: '✨', text: ['Rosângela Participações Internacional! Mesmo carimbo, mais selos.', 'São Paulo manda a parte dele todo dia, com recibo.'] },
    lxvende: { fx: 'pular', rain: '🪙', text: ['O Camelô do Terminal compra tudo à vista. Em moedas.', '"É frete, freguesa!"'] },
    lxpraca: { fx: 'chegar', rain: '🥧', text: ['Uma praça inteira em Lisboa, esperando a primeira barraca.', 'Alguém falou em pastel?'] }
  };
  var OPENING = ['carta', 'onibus'], OPENING_LX = ['lxmala'];
  var ENDING = { holding: ['assina', 'cofre', 'chegada'], venda: ['conta', 'mala', 'rede', 'chegada'] }, ENDING_LX = { holding: ['lxassina', 'lxpraca'], venda: ['lxvende', 'lxpraca'] };
  var SECS = 5.5;

  var css = '.csp{position:fixed;inset:0;z-index:9600;background:#14102a;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:calc(48px + env(safe-area-inset-top)) 12px 16px;box-sizing:border-box;overflow:auto;font:600 15px/1.35 system-ui,sans-serif}' +
    '.csp-frame{position:relative;width:100%;max-width:560px;aspect-ratio:720/468;flex:none;overflow:hidden;border:4px solid #fff;border-radius:8px;box-shadow:6px 6px 0 #000;background:#000;cursor:pointer}' +
    '.csp-frame img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}' +
    '.csp-chegar img{animation:cspChegar 6s ease-out both}.csp-passar img{animation:cspPassar 7s ease-in-out both}.csp-tremer img{animation:cspTremer .5s ease-in-out .3s 3,cspChegar 6s ease-out both}.csp-pular img{animation:cspPular .6s cubic-bezier(.2,1.6,.4,1) both}.csp-balancar img{animation:cspBalancar 3.2s ease-in-out infinite}' +
    '@keyframes cspChegar{from{transform:scale(1)}to{transform:scale(1.12)}}@keyframes cspPassar{from{transform:scale(1.18) translateX(-6%)}to{transform:scale(1.18) translateX(6%)}}' +
    '@keyframes cspTremer{0%,100%{translate:0 0}25%{translate:-5px 2px}75%{translate:5px -2px}}@keyframes cspPular{from{transform:scale(.6) rotate(-6deg)}to{transform:scale(1.04) rotate(0)}}@keyframes cspBalancar{0%,100%{transform:scale(1.1) rotate(-1.6deg)}50%{transform:scale(1.1) rotate(1.6deg)}}' +
    '.csp-cai{position:absolute;top:-12%;pointer-events:none;font-size:26px;animation:cspCai linear infinite}@keyframes cspCai{to{top:108%;transform:rotate(300deg)}}' +
    '.csp-garoa{position:absolute;inset:-40px 0 0;pointer-events:none;background:repeating-linear-gradient(104deg,transparent 0 11px,rgba(220,235,255,.35) 11px 12px,transparent 12px 23px);animation:cspGaroa .35s linear infinite}@keyframes cspGaroa{to{transform:translate(-9px,36px)}}' +
    '.csp-fala{width:100%;max-width:560px;box-sizing:border-box;background:#FFFDF6;color:#2C2C2A;border:3px solid #000;border-radius:12px;padding:12px;min-height:66px;text-align:center}' +
    '.csp-pular-b{position:fixed;right:12px;top:calc(10px + env(safe-area-inset-top));background:#fff;color:#2C2C2A;border:2px solid #000;border-radius:20px;padding:7px 14px;font:700 14px/1 system-ui,sans-serif;cursor:pointer}' +
    '.csp h2{margin:0;font:900 21px/1.15 "Arial Black",Impact,sans-serif;text-align:center}' +
    '.csp-opcoes{display:grid;grid-template-columns:1fr 1fr;gap:10px;width:100%;max-width:560px}' +
    '.csp-op{display:flex;flex-direction:column;gap:6px;background:#FFFDF6;color:#2C2C2A;border:3px solid #000;border-radius:12px;padding:8px;text-align:left;font:inherit;font-size:13px;cursor:pointer}' +
    '.csp-op img{width:100%;border-radius:6px;border:2px solid #000}.csp-op b{font-size:15px}.csp-op .v{font:900 17px/1.2 "Arial Black",Impact,sans-serif;color:#0F6E56}' +
    '.csp-op.sel{background:#FAC775;transform:translateY(-3px);box-shadow:0 5px 0 #000}' +
    '.csp-b{font:900 16px/1 "Arial Black",Impact,sans-serif;background:#FAC775;color:#2C2C2A;border:3px solid #000;border-radius:12px;padding:13px 18px;cursor:pointer}.csp-b:disabled{opacity:.45;cursor:default}' +
    '.csp-link{background:none;border:0;color:#fff;text-decoration:underline;font:inherit;cursor:pointer}' +
    '.csp-abre{position:fixed;right:10px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:8;background:#FAC775;color:#2C2C2A;border:3px solid #000;border-radius:22px;padding:9px 14px;font:800 14px/1 system-ui,sans-serif;box-shadow:3px 3px 0 #000;cursor:pointer}' +
    '@media (prefers-reduced-motion:reduce){.csp-frame img,.csp-cai,.csp-garoa{animation:none!important}}';

  var host = null, box = null, timer = null;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function fmt(n) { return 'R$ ' + Math.floor(n).toLocaleString('pt-BR'); }
  function close() { clearTimeout(timer); if (box) box.remove(); box = null; button(); if (host.closed) host.closed(); }

  // Show a list of panels, then call `then`. Tapping the picture moves on; "Pular" jumps to `then`.
  function roll(ids, then) {
    var i = 0, line = 0;
    function leave() { clearTimeout(timer); then(); }
    function next() {
      var p = PANELS[ids[i]];
      if (line + 1 < p.text.length) { line += 1; box.querySelector('.csp-fala').textContent = p.text[line]; wait(); return; }
      i += 1; line = 0;
      if (i >= ids.length) leave(); else show();
    }
    function wait() { clearTimeout(timer); timer = setTimeout(next, SECS * 1000 / (PANELS[ids[i]].text.length > 1 ? 1.5 : 1)); }
    function show() {
      var p = PANELS[ids[i]];
      box.textContent = '';
      var skip = el('button', 'csp-pular-b', 'Pular ⏭'); skip.type = 'button'; skip.onclick = leave;
      var frame = el('div', 'csp-frame csp-' + p.fx); frame.onclick = next; frame.dataset.panel = ids[i];
      var img = el('img'); img.src = ART + ids[i] + '.jpg'; img.alt = p.text.join(' '); frame.appendChild(img);
      if (p.rain) for (var k = 0; k < 9; k++) { var d = el('span', 'csp-cai', p.rain); d.style.left = (4 + k * 11) + '%'; d.style.animationDuration = (2.2 + (k * 7 % 5) * 0.35) + 's'; d.style.animationDelay = ((k * 5 % 9) * 0.25) + 's'; frame.appendChild(d); }
      if (p.garoa) frame.appendChild(el('div', 'csp-garoa'));
      var fala = el('div', 'csp-fala', p.text[0]); fala.setAttribute('aria-live', 'polite');
      box.appendChild(skip); box.appendChild(frame); box.appendChild(fala); box.appendChild(el('small', '', 'Toque na imagem para seguir'));
      wait();
    }
    show();
  }

  function big(v) { return v >= 1e12 ? (v / 1e12).toFixed(1).replace('.', ',') + ' trilhões' : v >= 1e9 ? (v / 1e9).toFixed(1).replace('.', ',') + ' bilhões' : v >= 1e6 ? (v / 1e6).toFixed(1).replace('.', ',') + ' milhões' : fmt(v); } // fits two cards side by side on a phone
  function choose(lx) { // lx: the same choice, now about São Paulo, on arrival in Lisbon (docs/SPEC.md, "Negócios de Lisboa")
    var L = host.L, S = host.state(), picked = '';
    box.textContent = '';
    box.appendChild(el('h2', '', lx ? 'E os negócios de São Paulo?' : 'E o seu império no Rio?'));
    var grid = el('div', 'csp-opcoes'), ok = el('button', 'csp-b', 'Escolha um caminho'); ok.type = 'button'; ok.disabled = true;
    (lx ? [{ id: 'holding', img: 'lxassina', title: 'Pôr na holding', value: big(L.lxHourly(S)) + ' por hora', note: '40% do que São Paulo rende, sem parar, e a grana cai aqui em Lisboa. Passa a venda depois de 7 dias.' },
     { id: 'venda', img: 'lxvende', title: 'Vender ao Camelô', value: big(L.lxSale(S)) + ' na hora', note: 'Dinheiro na mão para abrir Lisboa. Os negócios de São Paulo passam a ser dele.' }] :
    [{ id: 'holding', img: 'assina', title: 'Abrir a holding', value: fmt(L.holdingHourly(S)) + ' por hora', note: '40% do que o Rio rende, sem parar. O resto fica na gestão. Passa a venda depois de 7 dias.' },
     { id: 'venda', img: 'mala', title: 'Vender ao Sargento', value: fmt(L.saleValue(S)) + ' na hora', note: 'Dinheiro vivo em São Paulo. Quiosque e negócios do Rio passam a ser dele.' }]).forEach(function (o) {
      var b = el('button', 'csp-op'); b.type = 'button'; b.dataset.route = o.id;
      var img = el('img'); img.src = ART + o.img + '.jpg'; img.alt = '';
      b.appendChild(img); b.appendChild(el('b', '', o.title)); b.appendChild(el('span', 'v', o.value)); b.appendChild(el('span', '', o.note));
      b.onclick = function () {
        picked = o.id;
        Array.prototype.forEach.call(grid.children, function (c) { c.classList.toggle('sel', c === b); });
        ok.disabled = false; ok.textContent = o.id === 'holding' ? (lx ? 'Confirmar: pôr na holding' : 'Confirmar: abrir a holding') : (lx ? 'Confirmar: vender São Paulo' : 'Confirmar: vender o Rio');
      };
      grid.appendChild(b);
    });
    ok.onclick = function () {
      if (lx) { if (!picked || !L.lxChoose(host.state(), picked)) return; host.save(); if (host.hit) host.hit('lx-' + picked); roll(ENDING_LX[picked], close); return; }
      if (!picked || !L.spChoose(host.state(), picked)) return;
      var route = picked, L2 = host.L;
      // The hero arrives at the first São Paulo phase right away, so the wallet on screen matches the city
      // even if the game is closed in the middle of the scene. The announcement comes after the last panel.
      if (!L2.setPhase(host.state(), L2.SP.rioPhases)) L2.spSync(host.state());
      host.save();
      roll(ENDING[route], function () { close(); if (host.arrived) host.arrived(); });
    };
    var later = el('button', 'csp-link', 'Decidir depois'); later.type = 'button'; later.onclick = close; if (lx) box.appendChild(el('p', '', 'Sua carteira veio com você. Os negócios novos de Lisboa abrem depois desta escolha.'));
    box.appendChild(grid); box.appendChild(ok); box.appendChild(el('small', '', 'Não dá para desfazer.')); box.appendChild(later);
  }

  function open(which) {
    if (box || !host) return false;
    var S = host.state(), lx = which === 'lx';
    if (lx) { if (!S.lx && !host.L.lxReady(S)) return false; } else
    if (!S.sp && !host.L.spReady(S)) return false;
    box = el('div', 'csp'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', lx ? 'Negócios em Lisboa' : 'Mudança para São Paulo');
    document.body.appendChild(box);
    button();
    if (lx) { if (S.lx) roll(OPENING_LX.concat(ENDING_LX[S.lx.route]), close); else roll(OPENING_LX, function () { choose(true); }); }
    else if (S.sp) roll(OPENING.concat(ENDING[S.sp.route]), close); // watch it again
    else roll(OPENING, function () { choose(); });
    return true;
  }

  // The little button that opens the scene. After the choice, "Rever a mudança" lives on the Negócios screen.
  var pill = null;
  function button() {
    if (!host) return;
    var S = host.state(), label = box ? '' : host.L.lxReady(S) && S.area === 1 && host.L.stage(S).mundo ? '🧳 Negócios em Lisboa' : S.sp ? '' : host.L.spReady(S) ? '🚌 São Paulo chamando!' : '';
    if (label && document.querySelector('[data-act="lx-rever"], .biz-ev')) label = ''; // the square already has the same button
    if (!label) { if (pill) pill.hidden = true; return; }
    if (!pill) { pill = el('button', 'csp-abre'); pill.type = 'button'; pill.onclick = function () { open(host.L.lxReady(host.state()) ? 'lx' : ''); }; document.body.appendChild(pill); }
    pill.hidden = false; if (pill.textContent !== label) pill.textContent = label;
  }

  function start(h) {
    host = h;
    var style = el('style'); style.textContent = css; document.head.appendChild(style);
    button(); setInterval(button, 2000);
  }

  window.RoleCenaSP = { start: start, open: open, close: close, PANELS: PANELS, OPENING: OPENING.concat(OPENING_LX), ENDING: { holding: ENDING.holding, venda: ENDING.venda, lxholding: ENDING_LX.holding, lxvenda: ENDING_LX.venda } };
})();
