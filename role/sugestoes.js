/* Rolê: caixa de sugestões (owner, 3 Dec: "precisamos criar uma caixa de sugestões no jogo").
   Self-contained like cloud.js: its own overlay (the game panel re-renders every second, so a text box cannot live there).
   Sends only text, phase number and version to the Supabase table role_suggestions (docs/SUGESTOES_SETUP.sql):
   the public anon key can insert there and nothing else. If it fails, the box offers the contact e-mail. */
(function () {
  'use strict';
  var cfg = (window.ROLE_SITE && window.ROLE_SITE.cloud) || {};
  var base = (cfg.url || '').replace(/\/+$/, '');
  var MIN = 3, MAX = 600, WAIT = 60, KEY = 'role_sugestao_em', MAIL = 'noveladafofoca@proton.me', VERSION = 'beta-12-03';
  var over = null;

  function clean(t) { return String(t || '').replace(/\r/g, '').trim(); }
  function problem(t, last, now) { // why this text cannot be sent now ('' = fine)
    var s = clean(t);
    if (s.length < MIN) return 'Escreva sua ideia antes de mandar.';
    if (s.length > MAX) return 'Ficou grande: o limite é ' + MAX + ' letras.';
    if (last && now - last < WAIT * 1000) return 'Calma, campeão: espere um minutinho antes de mandar outra.';
    return '';
  }
  function payload(t) {
    var fase = 0;
    try { fase = window.RoleLogic.openPhases(window.RoleGame.state()); } catch (e) { fase = 0; }
    return { texto: clean(t), fase: fase, versao: VERSION };
  }
  function send(t, fetcher) {
    if (!base || !cfg.anonKey) return Promise.reject(new Error('sem servidor'));
    return (fetcher || window.fetch.bind(window))(base + '/rest/v1/role_suggestions', {
      method: 'POST',
      headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + cfg.anonKey, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(payload(t))
    }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return true; });
  }

  function lastSent() { try { return Number(localStorage.getItem(KEY)) || 0; } catch (e) { return 0; } }
  function close() { if (over) { over.remove(); over = null; } }
  function open() {
    close();
    over = document.createElement('div');
    over.className = 'sug-over';
    over.innerHTML = '<div class="sug-card" role="dialog" aria-label="Caixa de sugestões"><h3>💡 Caixa de sugestões</h3>' +
      '<p>Fase, personagem, item, piada ou bug: conte o que você quer ver no Rolê.</p>' +
      '<textarea id="sugTxt" maxlength="' + MAX + '" rows="5" placeholder="Ex.: quero uma fase no Maracanã"></textarea>' +
      '<small>Não escreva nome, e-mail, telefone ou outros dados pessoais. <span id="sugN">0</span>/' + MAX + '</small>' +
      '<div class="sug-msg" id="sugMsg" aria-live="polite"></div>' +
      '<div class="sug-row"><button type="button" class="btn off" id="sugX">Fechar</button><button type="button" class="btn" id="sugOk">Mandar</button></div></div>';
    document.body.appendChild(over);
    var q = function (id) { return over.querySelector('#' + id); }, box = q('sugTxt'), msg = q('sugMsg'), ok = q('sugOk');
    box.addEventListener('input', function () { q('sugN').textContent = box.value.length; msg.textContent = ''; });
    q('sugX').onclick = close;
    ok.onclick = function () {
      var p = problem(box.value, lastSent(), Date.now());
      if (p) { msg.textContent = p; return; }
      ok.disabled = true; msg.textContent = 'Mandando...';
      send(box.value).then(function () {
        try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {}
        if (window.RoleGame && window.RoleGame.hit) window.RoleGame.hit('sugestao');
        box.value = ''; q('sugN').textContent = '0'; msg.textContent = 'Recebido! Valeu pela ideia. 🤙';
        ok.disabled = false;
      }, function () {
        ok.disabled = false;
        msg.innerHTML = 'Não consegui mandar agora. Tente mais tarde ou escreva para <a href="mailto:' + MAIL + '">' + MAIL + '</a>.';
      });
    };
    box.focus();
  }

  var css = document.createElement('style');
  css.textContent = '.sug-over{position:fixed;inset:0;z-index:60;display:flex;align-items:flex-start;justify-content:center;padding:40px 12px;background:rgba(20,16,40,.6);overflow:auto}' +
    '.sug-card{width:100%;max-width:420px;box-sizing:border-box;padding:14px;background:#FFF8EC;color:#2C2C2A;border:3px solid #2C2C2A;border-radius:14px}' +
    '.sug-card h3{margin:0 0 6px}.sug-card p{margin:0 0 8px;font-size:14px}.sug-card small{display:block;font-size:12px;margin-top:4px}' +
    '.sug-card textarea{width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:8px;border:2px solid #2C2C2A;border-radius:10px;resize:vertical}' +
    '.sug-msg{min-height:20px;margin:6px 0;font-size:13px;font-weight:700}.sug-row{display:flex;gap:10px;justify-content:flex-end}';
  document.head.appendChild(css);

  var foot = document.querySelector('.foot');
  if (foot) {
    var link = document.createElement('button');
    link.type = 'button'; link.className = 'intro-link sug-link'; link.textContent = 'Sugestões';
    link.style.cssText = 'background:none;border:0;color:inherit;text-decoration:underline;font:inherit;cursor:pointer;padding:0;margin-left:6px';
    link.addEventListener('click', open);
    foot.appendChild(link);
  }

  window.RoleSugestoes = { open: open, close: close, problem: problem, payload: payload, send: send };
})();
