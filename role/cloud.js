/* Rolê: login by e-mail and cloud save (owner, 2 Dec: "Próximo passo é criar um login", Supabase free plan).
   Self-contained like tutorial.js: plain fetch, no SDK, its own styles. Needs ROLE_SITE.cloud = { url, anonKey };
   with either empty the whole thing stays off (no button) and the game behaves as before.
   The anon key is public by design (Row Level Security protects the data); the service_role key never goes here.
   Talks to the game through window.RoleBridge { snapshot(), apply(raw) } (see game.js). Details: docs/SPEC.md. */
(function () {
  'use strict';
  var cfg = (window.ROLE_SITE && window.ROLE_SITE.cloud) || {};
  var enabled = !!(cfg.url && cfg.anonKey);
  var base = (cfg.url || '').replace(/\/+$/, '');
  var SKEY = 'role_cloud_session';
  var L = window.RoleLogic;

  /* ---------- pure helpers (tested in the self-test, no network) ---------- */
  function parseHash(h) { // "#access_token=..&refresh_token=..&expires_in=3600" coming back from the e-mail link
    var q = {}; String(h || '').replace(/^#/, '').split('&').forEach(function (p) { var i = p.indexOf('='); if (i > 0) q[decodeURIComponent(p.slice(0, i))] = decodeURIComponent(p.slice(i + 1)); });
    if (!q.access_token || !q.refresh_token) return null;
    return { access_token: q.access_token, refresh_token: q.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (Number(q.expires_in) || 3600) };
  }
  function parseSave(raw) { try { var d = JSON.parse(raw); return d && d.state && d.state.v === 1 ? d : null; } catch (e) { return null; } }
  function summary(raw) { // what the player sees to choose between two saves
    var d = typeof raw === 'string' ? parseSave(raw) : raw; if (!d) return null;
    var st = JSON.parse(JSON.stringify(d.state)); try { L.migrate(st); } catch (e) { return null; }
    return { phases: L.openPhases(st), level: st.level || 1, runLevel: (st.run && st.run.level) || 1, grana: Math.round(st.totalGrana || 0) };
  }
  function isFresh(sm) { return !sm || (sm.phases <= 1 && sm.grana < 500); }
  function progress(sm) { return sm ? sm.phases * 1e12 + sm.grana : -1; }
  // What to do right after signing in: row = the cloud row ({data, updated_at}) or null; localRaw = this device's save
  function decide(localRaw, row) {
    var loc = summary(localRaw), cl = row && row.data ? summary(row.data) : null;
    if (!cl) return 'upload';
    if (isFresh(loc)) return 'download';
    if (progress(loc) === progress(cl)) return 'same';
    return 'ask';
  }
  // The cloud has a version this device did not write or load. Behind or equal in everything: load it. Ahead in everything:
  // send ours. Mixed: the player chooses. No row: send.
  function syncPlan(localRaw, row) {
    var loc = summary(localRaw), cl = row && row.data ? summary(row.data) : null, up = 0, down = 0;
    if (!cl) return 'upload';
    if (isFresh(loc)) return 'download';
    ['phases', 'level', 'runLevel', 'grana'].forEach(function (k) { if (loc[k] > cl[k]) up += 1; if (loc[k] < cl[k]) down += 1; });
    return !up && !down ? 'same' : !up ? 'download' : !down ? 'upload' : 'ask';
  }
  function incomingOk(raw) { // never apply a save that does not pass the game's own checks
    var d = typeof raw === 'string' ? parseSave(raw) : raw; if (!d) return false;
    try { var st = JSON.parse(JSON.stringify(d.state)); L.migrate(st); return L.valid(st) === null; } catch (e) { return false; }
  }
  window.RoleCloud = { enabled: enabled, parseHash: parseHash, summary: summary, decide: decide, syncPlan: syncPlan, incomingOk: incomingOk, isFresh: isFresh };
  if (!enabled) return;
  if (location.search.indexOf('selftest') >= 0) return;

  /* ---------- session and API ---------- */
  var PUSH_MS = 5 * 60000, VKEY = 'role_cloud_version'; // VKEY: updated_at of the cloud version this device last sent or loaded
  var session = null, lastSent = '', lastPush = 0, conflict = null, busy = null, status = '';
  try { session = JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { session = null; }
  function setSession(s) { session = s; try { if (s) localStorage.setItem(SKEY, JSON.stringify(s)); else localStorage.removeItem(SKEY); } catch (e) { /* private mode */ } refreshLink(); }
  function api(path, opt) {
    opt = opt || {};
    var headers = { apikey: cfg.anonKey, 'Content-Type': 'application/json' };
    if (opt.auth && session) headers.Authorization = 'Bearer ' + session.access_token; else headers.Authorization = 'Bearer ' + cfg.anonKey;
    if (opt.prefer) headers.Prefer = opt.prefer;
    return fetch(base + path, { method: opt.method || 'GET', headers: headers, keepalive: !!opt.keep, body: opt.body ? JSON.stringify(opt.body) : undefined }).then(function (r) {
      return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; } if (!r.ok) { var err = new Error((j && (j.msg || j.message || j.error_description || j.error)) || ('HTTP ' + r.status)); err.status = r.status; throw err; } return j; });
    });
  }
  function ensureFresh() {
    if (!session) return Promise.reject(new Error('sem sessão'));
    if (session.expires_at - 60 > Math.floor(Date.now() / 1000)) return Promise.resolve();
    return api('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh_token } }).then(function (j) {
      setSession({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (j.expires_in || 3600), user: j.user || session.user });
    }, function (e) { if (e.status === 400 || e.status === 401) setSession(null); throw e; });
  }
  function sendCode(email) { return api('/auth/v1/otp?redirect_to=' + encodeURIComponent((window.ROLE_SITE && window.ROLE_SITE.shareUrl) || location.origin + location.pathname), { method: 'POST', body: { email: email, create_user: true } }); }
  function verifyCode(email, token) {
    return api('/auth/v1/verify', { method: 'POST', body: { type: 'email', email: email, token: token } }).then(function (j) {
      setSession({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (j.expires_in || 3600), user: j.user });
    });
  }
  function cloudGet() { return ensureFresh().then(function () { return api('/rest/v1/role_saves?select=data,updated_at&limit=1', { auth: true }); }).then(function (rows) { return rows && rows[0] || null; }); }
  function version() { try { return localStorage.getItem(VKEY) || ''; } catch (e) { return ''; } }
  function setVersion(v) { try { if (v) localStorage.setItem(VKEY, v); else localStorage.removeItem(VKEY); } catch (e) { /* private mode */ } }
  function cloudVersion() { return ensureFresh().then(function () { return api('/rest/v1/role_saves?select=updated_at&limit=1', { auth: true }); }).then(function (rows) { return rows && rows[0] ? rows[0].updated_at : ''; }); }
  // Writes only over the version this device knows; resolves false when another device wrote in between.
  // force = the player chose this device: write over anything.
  function cloudPut(raw, force) {
    var d = parseSave(raw); if (!d) return Promise.reject(new Error('save inválido'));
    var keep = raw.length < 50000; // browsers refuse keepalive over 64 KB; it lets the save finish while the page closes
    return ensureFresh().then(function () {
      var v = version(), uid = encodeURIComponent(session.user.id);
      if (force) return api('/rest/v1/role_saves?on_conflict=user_id&select=updated_at', { method: 'POST', auth: true, keep: keep, prefer: 'resolution=merge-duplicates,return=representation', body: { user_id: session.user.id, data: d } });
      if (v) return api('/rest/v1/role_saves?user_id=eq.' + uid + '&updated_at=eq.' + encodeURIComponent(v) + '&select=updated_at', { method: 'PATCH', auth: true, keep: keep, prefer: 'return=representation', body: { data: d } });
      return api('/rest/v1/role_saves?select=updated_at', { method: 'POST', auth: true, keep: keep, prefer: 'return=representation', body: { user_id: session.user.id, data: d } })
        .catch(function (e) { if (e.status === 409) return []; throw e; });
    }).then(function (rows) {
      if (!rows || !rows[0]) return false;
      setVersion(rows[0].updated_at); lastSent = raw; lastPush = Date.now(); conflict = null;
      status = 'Salvo na nuvem às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      return true;
    });
  }
  function snapshot() { try { return window.RoleBridge ? window.RoleBridge.snapshot() : null; } catch (e) { return null; } }
  function pushIfChanged(force) {
    if (!session) return Promise.resolve();
    if (busy) return force ? busy.then(function () { return pushIfChanged(true); }) : busy;
    if (conflict) { if (force) { close(); askConflict(); } return Promise.resolve(); }
    var raw = snapshot(); if (!raw || (!force && raw === lastSent)) return Promise.resolve();
    return run(cloudPut(raw).then(function (ok) { return ok ? null : compare(); }));
  }
  function run(p) { var q = p.catch(function (e) { status = 'Não consegui salvar agora (' + e.message + ')'; }).then(function () { if (busy === q) busy = null; }); busy = q; return q; } // one conversation with the cloud at a time
  // Someone else wrote (or this device never synced): look at both saves and act.
  function compare() {
    return cloudGet().then(function (row) {
      var raw = snapshot(); if (!raw) return;
      var plan = syncPlan(raw, row);
      if (plan === 'download') { applyCloud(row); return; }
      if (plan === 'ask') { conflict = row; status = 'Há outro progresso na nuvem. Escolha qual usar.'; askConflict(); return; }
      setVersion(row ? row.updated_at : '');
      if (plan === 'same') { lastSent = raw; status = 'Seu progresso já está igual na nuvem.'; return; }
      return cloudPut(raw).then(function (ok) { if (!ok) status = 'Outro aparelho está salvando agora. Tento de novo daqui a pouco.'; });
    });
  }
  function checkCloud() { // on opening and on coming back: did another device move on?
    if (!session || busy || conflict || !snapshot()) return Promise.resolve();
    return run(cloudVersion().then(function (v) { return v && v === version() ? null : compare(); }));
  }
  function askConflict() { // wait for the opening and the game's own messages
    var m = document.getElementById('modal');
    if (!conflict || back) return;
    if (document.hidden || document.querySelector('.intro,.tuto-card,.shv') || (m && !m.hidden)) { setTimeout(askConflict, 1500); return; }
    choiceScreen(null, conflict);
  }

  /* ---------- screen ---------- */
  var css = document.createElement('style');
  css.textContent =
    '.cl-back{position:fixed;inset:0;z-index:9995;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:14px}' +
    '.cl-card{background:#FFF8EC;color:#2C2C2A;border:3px solid #2C2C2A;border-radius:14px;box-shadow:0 5px 0 #2C2C2A;padding:16px;max-width:360px;width:100%;box-sizing:border-box;font:15px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;max-height:92vh;overflow:auto}' +
    '.cl-card h3{margin:0 0 6px;font-size:18px}.cl-card p{margin:0 0 10px}.cl-small{font-size:12px;color:#6b6a65}' +
    '.cl-card input[type=email],.cl-card input[type=text]{width:100%;box-sizing:border-box;font:inherit;padding:10px;border:2px solid #2C2C2A;border-radius:9px;margin:0 0 10px;background:#fff}' +
    '.cl-card label{display:flex;gap:8px;align-items:flex-start;font-size:12px;margin:0 0 10px}' +
    '.cl-btn{font:inherit;font-weight:700;cursor:pointer;border-radius:9px;border:2px solid #2C2C2A;box-shadow:0 3px 0 #2C2C2A;padding:9px 14px;background:#FAC775;margin:0 6px 8px 0}' +
    '.cl-btn.alt{background:#fff}.cl-btn.bad{background:#F09595}.cl-msg{min-height:18px;font-size:13px;margin:0 0 8px}.cl-err{color:#A32D2D}' +
    '.cl-sum{border:2px dashed #2C2C2A;border-radius:10px;padding:8px;margin:0 0 8px;font-size:13px}';
  document.head.appendChild(css);

  var back = null;
  function close() { if (back && back.parentNode) back.parentNode.removeChild(back); back = null; }
  function open(html) { close(); back = document.createElement('div'); back.className = 'cl-back'; back.innerHTML = '<div class="cl-card" role="dialog" aria-label="Conta do Rolê">' + html + '</div>'; document.body.appendChild(back); back.addEventListener('click', function (e) { if (e.target === back) close(); }); return back.firstChild; }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function msg(card, text, bad) { var m = card.querySelector('.cl-msg'); if (m) { m.textContent = text; m.className = 'cl-msg' + (bad ? ' cl-err' : ''); } }
  function sumHtml(title, sm) { return '<div class="cl-sum"><b>' + title + '</b><br>' + (sm ? sm.phases + ' fases abertas · jogador nível ' + sm.level + ' · bancária nível ' + sm.runLevel + '<br>grana total ' + sm.grana.toLocaleString('pt-BR') : 'sem dados') + '</div>'; }

  function loginScreen() {
    var c = open('<h3>Entrar no Rolê</h3><p>Salve seu progresso na nuvem e continue em outro aparelho. Sem senha: entre com o Google ou receba um link de entrada no e-mail.</p>' +
      '<input type="email" id="clEmail" placeholder="seu@email.com" autocomplete="email">' +
      '<label><input type="checkbox" id="clOk"> <span>Guardamos só o seu e-mail e o seu save do jogo, para entrar e sincronizar. Não vendemos nem mostramos para ninguém, e você pode apagar tudo a qualquer hora.</span></label>' +
      '<div class="cl-msg"></div><button class="cl-btn" id="clGoogle" type="button">Entrar com Google</button><button class="cl-btn" id="clSend" type="button">Enviar link por e-mail</button><button class="cl-btn alt" id="clX" type="button">Fechar</button>');
    c.querySelector('#clX').onclick = close;
    c.querySelector('#clGoogle').onclick = function () {
      if (!c.querySelector('#clOk').checked) return msg(c, 'Marque o aviso de privacidade para continuar.', true);
      var back = (window.ROLE_SITE && window.ROLE_SITE.shareUrl) || location.origin + location.pathname;
      location.href = cfg.url + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent(back);
    };
    c.querySelector('#clSend').onclick = function () {
      var em = c.querySelector('#clEmail').value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return msg(c, 'Digite um e-mail válido.', true);
      if (!c.querySelector('#clOk').checked) return msg(c, 'Marque o aviso de privacidade para continuar.', true);
      msg(c, 'Enviando...'); sendCode(em).then(function () { codeScreen(em); }, function (e) { msg(c, 'Não deu para enviar agora (' + e.message + '). Tente de novo daqui a pouco.', true); });
    };
  }
  function codeScreen(email) {
    var c = open('<h3>Veja seu e-mail</h3><p>Enviamos um e-mail para <b>' + esc(email) + '</b>. Clique no link dele neste aparelho, ou digite o código, se o e-mail trouxer um.</p>' +
      '<input type="text" id="clCode" inputmode="numeric" autocomplete="one-time-code" placeholder="código" maxlength="10">' +
      '<div class="cl-msg"></div><button class="cl-btn" id="clGo" type="button">Entrar</button><button class="cl-btn alt" id="clBack" type="button">Voltar</button>');
    c.querySelector('#clBack').onclick = loginScreen;
    c.querySelector('#clGo').onclick = function () {
      var tk = c.querySelector('#clCode').value.replace(/\s+/g, ''); if (!tk) return msg(c, 'Digite o código.', true);
      msg(c, 'Entrando...'); verifyCode(email, tk).then(reconcile, function (e) { msg(c, 'Código inválido ou vencido (' + e.message + ').', true); });
    };
  }
  function accountScreen() {
    var c = open('<h3>Sua conta</h3><p>Conectado como <b>' + esc(session.user && session.user.email || '') + '</b>.</p><p class="cl-small" id="clSt">' + esc(status || 'O jogo salva na nuvem sozinho: a cada 5 minutos e quando você sai.') + '</p>' +
      '<div class="cl-msg"></div><button class="cl-btn" id="clNow" type="button">Salvar agora</button><button class="cl-btn alt" id="clOut" type="button">Sair</button><br>' +
      '<button class="cl-btn bad" id="clDel" type="button">Apagar minha conta e dados</button><button class="cl-btn alt" id="clX" type="button">Fechar</button>');
    c.querySelector('#clX').onclick = close;
    c.querySelector('#clNow').onclick = function () { msg(c, 'Salvando...'); pushIfChanged(true).then(function () { msg(c, status || 'Salvo.'); }); };
    c.querySelector('#clOut').onclick = function () { pushIfChanged(false).then(function () { setSession(null); setVersion(''); conflict = null; lastSent = ''; close(); }); };
    c.querySelector('#clDel').onclick = function () {
      if (!window.confirm('Apagar sua conta e o save da nuvem? O progresso deste aparelho continua aqui, mas o da nuvem não volta.')) return;
      msg(c, 'Apagando...');
      ensureFresh().then(function () { return api('/rest/v1/rpc/delete_my_account', { method: 'POST', auth: true, body: {} }); }).then(function () { setSession(null); setVersion(''); conflict = null; lastSent = ''; close(); }, function (e) { msg(c, 'Não consegui apagar agora (' + e.message + ').', true); });
    };
  }
  function choiceScreen(loc, row) {
    var c = open('<h3>Qual progresso usar?</h3><p>Achamos um save na nuvem e outro neste aparelho.</p>' + sumHtml('Na nuvem', summary(row.data)) + sumHtml('Neste aparelho', summary(snapshot())) +
      '<div class="cl-msg"></div><button class="cl-btn" id="clCl" type="button">Usar a nuvem</button><button class="cl-btn alt" id="clLo" type="button">Usar este aparelho</button>' +
      '<p class="cl-small">O outro lado é substituído na próxima sincronização.</p>');
    c.querySelector('#clCl').onclick = function () { applyCloud(row); };
    c.querySelector('#clLo').onclick = function () { cloudPut(snapshot(), true).then(function () { close(); accountScreen(); }, function (e) { msg(c, 'Erro: ' + e.message, true); }); };
  }
  function applyCloud(row) {
    var raw = JSON.stringify({ state: row.data.state, meta: row.data.meta || {} });
    if (!incomingOk(raw)) { conflict = row; status = 'O save da nuvem não passou na conferência.'; var c0 = open('<h3>Save da nuvem inválido</h3><p>O save na nuvem não passou na conferência do jogo, então não foi usado. O seu progresso deste aparelho está intacto.</p><button class="cl-btn" id="clX" type="button">Ok</button>'); c0.querySelector('#clX').onclick = close; return; }
    var was = version(); setVersion(row.updated_at); // first: the page reloads inside apply
    if (window.RoleBridge && window.RoleBridge.apply(raw)) { lastSent = raw; return; }
    setVersion(was); conflict = row; status = 'Não consegui guardar o save da nuvem neste aparelho.';
  }
  function reconcile() {
    open('<h3>Conectando...</h3><p class="cl-small">Conferindo seu save na nuvem.</p>');
    cloudGet().then(function (row) {
      var d = decide(snapshot(), row);
      if (d === 'upload') return cloudPut(snapshot(), true).then(function () { close(); accountScreen(); });
      if (d === 'download') return applyCloud(row);
      if (d === 'same') { setVersion(row.updated_at); lastSent = snapshot() || ''; status = 'Seu progresso já está igual na nuvem.'; close(); accountScreen(); return; }
      choiceScreen(snapshot(), row);
    }, function (e) { var c = open('<h3>Não deu para conectar</h3><p>' + esc(e.message) + '</p><button class="cl-btn" id="clX" type="button">Ok</button>'); c.querySelector('#clX').onclick = close; });
  }

  /* ---------- footer link, hash return, background sync ---------- */
  var link = null;
  function refreshLink() { if (link) link.textContent = session ? 'Conta' : 'Entrar'; }
  function addLink() {
    var foot = document.querySelector('.foot'); if (!foot || foot.querySelector('.cl-link')) return;
    link = document.createElement('button'); link.type = 'button'; link.className = 'intro-link cl-link';
    link.style.cssText = 'background:none;border:0;color:inherit;text-decoration:underline;font:inherit;cursor:pointer;padding:0;margin-left:6px';
    link.addEventListener('click', function () { if (session) accountScreen(); else loginScreen(); });
    foot.appendChild(link); refreshLink();
  }
  addLink();
  var fromLink = parseHash(location.hash);
  if (fromLink) { // came back from the magic link
    history.replaceState(null, '', location.pathname + location.search);
    var tryUser = function () { return api('/auth/v1/user', { auth: true }); };
    session = fromLink; tryUser().then(function (u) { setSession({ access_token: fromLink.access_token, refresh_token: fromLink.refresh_token, expires_at: fromLink.expires_at, user: u }); setTimeout(reconcile, 1500); }, function () { session = null; });
  }
  else if (session) setTimeout(checkCloud, 1500);
  setInterval(function () { if (!document.hidden) pushIfChanged(false); }, PUSH_MS);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkCloud(); else if (Date.now() - lastPush > 20000) pushIfChanged(false); });
})();
