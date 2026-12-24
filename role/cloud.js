/* Rolê: login (Google, or e-mail and password) and cloud save (owner, 2 Dec: "Próximo passo é criar um login", Supabase free plan).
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
  function parseError(u) { // Google or Supabase sent the player back with an error in the address
    var m = /[?#&]error(?:_code)?=([^&]*)/.exec(String(u || '')); if (!m) return '';
    return /access_denied/.test(u) && !/error_code=(?!access_denied)/.test(u) ? 'Você cancelou a entrada com o Google.' : 'O Google não completou a entrada. Tente de novo.';
  }
  // Google refuses to sign in inside the browser of other apps (X, Instagram, TikTok, Facebook...)
  function inApp(ua) {
    ua = String(ua || '');
    return /FBAN|FBAV|FB_IAB|Instagram|Twitter|TikTok|musical_ly|Bytedance|BytedanceWebview|Snapchat|Pinterest|LinkedInApp|GSA\/|Line\/|; wv\)/i.test(ua) || (/iPhone|iPad|iPod/.test(ua) && /AppleWebKit/.test(ua) && !/Safari\//.test(ua));
  }
  function mailOk(m) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m); }
  function authError(e) { // what the player reads
    var c = String(e && e.code || ''), m = String(e && e.message || ''), st = e && e.status;
    if (!st) return 'Sem conexão agora. Confira a internet e tente de novo.';
    if (c === 'invalid_credentials' || /invalid login credentials/i.test(m)) return 'E-mail ou senha não conferem. Se você entrou antes com o Google, use o botão do Google.';
    if (/^(user_already_exists|email_exists)$/.test(c) || /already (been )?registered/i.test(m)) return 'Este e-mail já tem conta. Toque em "Entrar" ou use o Google.';
    if (c === 'weak_password') return 'Senha fraca. Use 8 ou mais caracteres e evite senhas comuns.';
    if (c === 'same_password') return 'Esta já é a sua senha.';
    if (/^email_address_/.test(c) || c === 'validation_failed') return 'Este e-mail não foi aceito. Confira se está certo.';
    if (st === 429) return 'Muitas tentativas seguidas. Espere alguns minutos.';
    if (st >= 500) return 'O servidor não respondeu direito. Tente de novo em instantes.';
    return 'Não deu certo agora (' + m + ').';
  }
  window.RoleCloud = { enabled: enabled, parseError: parseError, inApp: inApp, mailOk: mailOk, authError: authError, parseHash: parseHash, summary: summary, decide: decide, syncPlan: syncPlan, incomingOk: incomingOk, isFresh: isFresh };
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
      return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; } if (!r.ok) { var err = new Error((j && (j.msg || j.message || j.error_description || j.error)) || ('HTTP ' + r.status)); err.status = r.status; err.code = (j && (j.error_code || (typeof j.code === 'string' && j.code) || j.error)) || ''; throw err; } return j; });
    });
  }
  function stored() { try { return JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { return null; } }
  function ready() { return session.expires_at - 60 > Math.floor(Date.now() / 1000); }
  var refreshing = null;
  function ensureFresh() {
    if (!session) return Promise.reject(new Error('sem sessão'));
    if (ready()) return Promise.resolve();
    var o = stored(); if (o && o.refresh_token !== session.refresh_token && o.user && session.user && o.user.id === session.user.id) { session = o; if (ready()) return Promise.resolve(); } // another tab renewed it
    if (refreshing) return refreshing;
    var used = session.refresh_token, q = api('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: used } }).then(function (j) { refreshing = null; enter(j); }, function (e) {
      refreshing = null; var n = stored();
      if (n && n.refresh_token !== used) { session = n; if (ready()) return; }
      if (e.status === 400 || e.status === 401) setSession(null); throw e;
    });
    refreshing = q; return q;
  }
  function enter(j) { setSession({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Math.floor(Date.now() / 1000) + (j.expires_in || 3600), user: j.user || (session && session.user) }); }
  function signIn(email, pass) { return api('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: email, password: pass } }).then(enter); }
  function signUp(email, pass) { // with "Confirm email" off in Supabase the answer already is the session
    return api('/auth/v1/signup', { method: 'POST', body: { email: email, password: pass } }).then(function (j) { if (!j || !j.access_token) { var e = new Error('confirmação ligada'); e.status = 503; throw e; } enter(j); });
  }
  function setPass(pass) { return ensureFresh().then(function () { return api('/auth/v1/user', { method: 'PUT', auth: true, body: { password: pass } }); }); }
  var mail = null; // does the server let people in without a confirmation message? (the free one only reaches the project's team)
  function mailLogin() { if (!mail) mail = api('/auth/v1/settings').then(function (j) { return !!(j && j.mailer_autoconfirm && j.external && j.external.email && !j.disable_signup); }, function () { mail = null; return true; }); return mail; }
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
    '.cl-card input[type=email],.cl-card input[type=text],.cl-card input[type=password]{width:100%;box-sizing:border-box;font:inherit;padding:10px;border:2px solid #2C2C2A;border-radius:9px;margin:0 0 10px;background:#fff}' +
    '.cl-card label{display:flex;gap:8px;align-items:flex-start;font-size:12px;margin:0 0 10px}' +
    '.cl-btn{font:inherit;font-weight:700;cursor:pointer;border-radius:9px;border:2px solid #2C2C2A;box-shadow:0 3px 0 #2C2C2A;padding:9px 14px;background:#FAC775;margin:0 6px 8px 0}' +
    '.cl-btn.alt{background:#fff}.cl-btn.bad{background:#F09595}.cl-msg{min-height:18px;font-size:13px;margin:0 0 8px}.cl-err{color:#A32D2D}' +
    '.cl-ou{display:flex;align-items:center;gap:8px;margin:4px 0 12px;font-size:13px;color:#6b6a65}.cl-ou:before,.cl-ou:after{content:"";flex:1;border-top:1px solid #b9b5aa}.cl-wide{display:block;width:100%;margin:0 0 10px}.cl-btn:disabled{opacity:.55;cursor:default}.cl-lk{background:none;border:0;padding:6px 0;font:inherit;font-size:13px;text-decoration:underline;color:inherit;cursor:pointer}.cl-nota{border:2px dashed #2C2C2A;border-radius:10px;padding:8px;font-size:13px}' +
    '.cl-sum{border:2px dashed #2C2C2A;border-radius:10px;padding:8px;margin:0 0 8px;font-size:13px}';
  document.head.appendChild(css);

  var back = null;
  function count(k) { try { if (window.__roleHit) window.__roleHit(k); } catch (e) { /* counting never breaks the login */ } } // anonymous counter in game.js
  function close() { if (back && back.parentNode) back.parentNode.removeChild(back); back = null; }
  function open(html) { close(); back = document.createElement('div'); back.className = 'cl-back'; back.innerHTML = '<div class="cl-card" role="dialog" aria-label="Conta do Rolê">' + html + '</div>'; document.body.appendChild(back); back.addEventListener('click', function (e) { if (e.target === back) close(); }); return back.firstChild; }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function msg(card, text, bad) { var m = card.querySelector('.cl-msg'); if (m) { m.textContent = text; m.className = 'cl-msg' + (bad ? ' cl-err' : ''); } }
  function sumHtml(title, sm) { return '<div class="cl-sum"><b>' + title + '</b><br>' + (sm ? sm.phases + ' fases abertas · jogador nível ' + sm.level + ' · bancária nível ' + sm.runLevel + '<br>grana total ' + sm.grana.toLocaleString('pt-BR') : 'sem dados') + '</div>'; }

  function goGoogle() { location.href = base + '/auth/v1/authorize?provider=google&redirect_to=' + encodeURIComponent((window.ROLE_SITE && window.ROLE_SITE.shareUrl) || location.origin + location.pathname); }
  function lock(c, on) { Array.prototype.forEach.call(c.querySelectorAll('.cl-btn'), function (b) { b.disabled = on; }); }
  function eye(c) { var b = c.querySelector('.cl-eye'), i = c.querySelector('#clPass'); b.onclick = function () { var show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.textContent = show ? 'Esconder senha' : 'Mostrar senha'; }; }
  function loginScreen(text) {
    var app = inApp(navigator.userAgent);
    var c = open('<h3>Entrar no Rolê</h3><p>Salve seu progresso na nuvem e continue em outro aparelho.</p><div class="cl-msg" role="status" aria-live="polite"></div>' +
      '<label><input type="checkbox" id="clOk"> <span>Guardamos só o seu e-mail e o seu save do jogo, para entrar e sincronizar. Não vendemos nem mostramos para ninguém, e você pode apagar tudo a qualquer hora. <a href="privacidade.html" target="_blank" rel="noopener">Ler a política de privacidade</a>.</span></label>' +
      (app ? '<p class="cl-nota">O Google não aceita entrar por dentro deste aplicativo. <span id="clApp">Use e-mail e senha aqui, ou abra fofocadodia.com.br/role no navegador do celular.</span></p>' : '<button class="cl-btn cl-wide" id="clGoogle" type="button">Entrar com Google</button>') +
      '<form id="clForm" novalidate><div class="cl-ou">ou com e-mail</div><input type="email" id="clEmail" name="email" placeholder="seu@email.com" aria-label="E-mail" autocomplete="username" autocapitalize="none" spellcheck="false">' +
      '<input type="password" id="clPass" name="password" placeholder="senha (8 ou mais caracteres)" aria-label="Senha" autocomplete="current-password" maxlength="72">' +
      '<button class="cl-btn" id="clIn" type="submit">Entrar</button><button class="cl-btn alt" id="clNew" type="button">Criar conta</button><br><button class="cl-lk cl-eye" type="button">Mostrar senha</button> · <button class="cl-lk" id="clLost" type="button">Esqueci a senha</button></form>' +
      '<button class="cl-btn alt" id="clX" type="button">Fechar</button>');
    var q = function (id) { return c.querySelector(id); };
    count('login-abriu');
    if (typeof text === 'string') msg(c, text, true);
    q('#clX').onclick = close; eye(c);
    function agreed() { if (q('#clOk').checked) return true; msg(c, 'Marque o aviso de privacidade para continuar.', true); q('#clOk').focus(); return false; }
    if (!app) q('#clGoogle').onclick = function () { if (agreed()) { msg(c, 'Abrindo o Google...'); goGoogle(); } };
    function go(make) {
      var em = q('#clEmail').value.trim().toLowerCase(), pw = q('#clPass').value;
      if (!mailOk(em)) { msg(c, 'Digite um e-mail válido.', true); q('#clEmail').focus(); return; }
      if (make ? pw.length < 8 : !pw) { msg(c, make ? 'Crie uma senha com 8 ou mais caracteres.' : 'Digite a sua senha.', true); q('#clPass').focus(); return; }
      if (make && !agreed()) return;
      msg(c, make ? 'Criando sua conta...' : 'Entrando...'); lock(c, true);
      (make ? signUp : signIn)(em, pw).then(function () { count('login-ok'); reconcile(); }, function (e) { count('login-erro'); lock(c, false); msg(c, authError(e), true); });
    }
    q('#clForm').onsubmit = function (e) { e.preventDefault(); if (!q('#clIn').disabled) go(false); };
    q('#clNew').onclick = function () { q('#clPass').autocomplete = 'new-password'; go(true); };
    q('#clLost').onclick = function () { msg(c, 'Entre com o Google do mesmo e-mail e crie outra senha em "Conta". Sem Google, escreva para noveladafofoca@proton.me.'); };
    mailLogin().then(function (ok) { if (ok) return; q('#clForm').remove(); if (app) q('#clApp').textContent = 'Abra fofocadodia.com.br/role no navegador do celular para entrar.'; });
  }
  function passScreen() {
    var c = open('<h3>Criar ou trocar senha</h3><p>Com ela você entra usando <b>' + esc(session.user && session.user.email || 'seu e-mail') + '</b>, sem o Google.</p><div class="cl-msg" role="status" aria-live="polite"></div>' +
      '<form id="clForm"><input type="password" id="clPass" placeholder="nova senha (8 ou mais caracteres)" aria-label="Nova senha" autocomplete="new-password" maxlength="72"><button class="cl-btn" type="submit">Guardar</button><button class="cl-btn alt" id="clBack" type="button">Voltar</button><br><button class="cl-lk cl-eye" type="button">Mostrar senha</button></form>');
    eye(c); c.querySelector('#clBack').onclick = accountScreen;
    c.querySelector('#clForm').onsubmit = function (e) {
      e.preventDefault(); var pw = c.querySelector('#clPass').value; if (pw.length < 8) return msg(c, 'Use 8 ou mais caracteres.', true);
      msg(c, 'Guardando...'); lock(c, true); setPass(pw).then(function () { status = 'Senha guardada.'; accountScreen(); }, function (er) { lock(c, false); msg(c, authError(er), true); });
    };
  }
  function accountScreen() {
    var c = open('<h3>Sua conta</h3><p>Conectado como <b>' + esc(session.user && session.user.email || '') + '</b>.</p><p class="cl-small" id="clSt">' + esc(status || 'O jogo salva na nuvem sozinho: a cada 5 minutos e quando você sai.') + '</p>' +
      '<div class="cl-msg"></div><button class="cl-btn" id="clNow" type="button">Salvar agora</button><button class="cl-btn alt" id="clOut" type="button">Sair</button><br>' +
      '<button class="cl-btn alt" id="clPw" type="button">Criar ou trocar senha</button><br><button class="cl-btn bad" id="clDel" type="button">Apagar minha conta e dados</button><button class="cl-btn alt" id="clX" type="button">Fechar</button>');
    c.querySelector('#clX').onclick = close;
    c.querySelector('#clPw').onclick = passScreen; mailLogin().then(function (ok) { if (!ok) c.querySelector('#clPw').remove(); });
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
    }).catch(function (e) { // signed in, but the save could not be read or sent
      if (!session) { loginScreen('A entrada venceu. Entre de novo.'); return; }
      var c = open('<h3>Não deu para conectar</h3><p>' + esc(authError(e)) + ' Seu progresso neste aparelho está guardado.</p><button class="cl-btn" id="clRe" type="button">Tentar de novo</button><button class="cl-btn alt" id="clX" type="button">Fechar</button>'); c.querySelector('#clX').onclick = close; c.querySelector('#clRe').onclick = reconcile;
    });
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
  var fromLink = parseHash(location.hash), back0 = parseError(location.search + location.hash);
  if (fromLink) { // came back from Google
    history.replaceState(null, '', location.pathname + location.search);
    session = fromLink;
    var tryUser = function () {
      api('/auth/v1/user', { auth: true }).then(function (u) { fromLink.user = u; setSession(fromLink); count('login-ok'); setTimeout(reconcile, 600); }, function (e) {
        if (e.status) { session = null; count('login-erro'); loginScreen(authError(e)); return; }
        var c = open('<h3>Quase lá</h3><p>Sem conexão para terminar a entrada.</p><button class="cl-btn" id="clRe" type="button">Tentar de novo</button>'); c.querySelector('#clRe').onclick = tryUser;
      });
    };
    tryUser();
  }
  else if (back0) { history.replaceState(null, '', location.pathname); if (!session) loginScreen(back0); }
  else if (session) setTimeout(checkCloud, 1500);
  setInterval(function () { if (!document.hidden) pushIfChanged(false); }, PUSH_MS);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkCloud(); else if (Date.now() - lastPush > 20000) pushIfChanged(false); });
})();
