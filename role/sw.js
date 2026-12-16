/* Rolê: keeps the game on the phone, so it reopens fast and works with bad or no internet.
   Rules in docs/SPEC.md ("Cache, battery and self-test file"). Registered by game.js; SITE.cache = false removes it. */
'use strict';
var CACHE = 'role-files-1', PREFIX = 'role-files-';
var WAIT = 4000, ART_AGE = 24 * 3600 * 1000;
var ROOT = new URL('./', self.location).href; // .../role/

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf(PREFIX) === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

/* art | code (has ?v=) | live (everything else that is ours) | null = not ours to touch */
function kind(u) {
  if (u.href.indexOf(ROOT) !== 0) return null;
  var p = u.href.slice(ROOT.length).split(/[?#]/)[0];
  if (/^video\//.test(p) || /^(sw|selftest)\.js$/.test(p) || p === 'privacidade.html') return null;
  if (/^art\/.+\.(png|jpg)$/.test(p)) return 'art';
  if (/\.(js|css)$/.test(p)) return /[?&]v=/.test(u.search) ? 'code' : 'live';
  if (p === 'shorts.json') return 'live';
  return p === '' || p === 'index.html' ? 'page' : null;
}
function keyOf(u, k) { return k === 'code' ? u.href.split('#')[0] : k === 'page' ? ROOT : u.origin + u.pathname; }
function good(r) { return r && r.status === 200 && r.type === 'basic'; }
function put(key, res) { // a full phone must never break the game
  return caches.open(CACHE).then(function (c) { return c.put(key, res); }).catch(function () {});
}
function stored(key) { return caches.open(CACHE).then(function (c) { return c.match(key); }).catch(function () {}); }

function networkFirst(e, req, key, keep) {
  var net = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (r) {
    if (keep && good(r)) e.waitUntil(put(key, r.clone()));
    return r;
  });
  return stored(key).then(function (old) {
    if (!old) return net;
    return Promise.race([
      net.then(function (r) { return r.status >= 500 ? old : r; }, function () { return old; }),
      new Promise(function (ok) { setTimeout(function () { ok(old); }, WAIT); })
    ]);
  });
}
function cacheFirst(e, req, key, k) {
  return stored(key).then(function (old) {
    if (old) {
      if (k === 'art' && !(Date.now() - Date.parse(old.headers.get('date')) < ART_AGE)) {
        e.waitUntil(fetch(key, { cache: 'no-cache' }).then(function (r) { if (good(r)) return put(key, r); }).catch(function () {}));
      }
      return old;
    }
    return fetch(req).then(function (r) {
      if (good(r) && k === 'art') e.waitUntil(put(key, r.clone())); // code is stored by "keep", as one matching set
      return r;
    });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || req.headers.get('range')) return;
  var u = new URL(req.url), k = kind(u);
  if (!k || (k === 'page') !== (req.mode === 'navigate')) return;
  var key = keyOf(u, k);
  e.respondWith(k === 'page' ? networkFirst(e, req, key, false) : k === 'live' ? networkFirst(e, req, key, true) : cacheFirst(e, req, key, k));
});

/* The page loaded well: store it with exactly the code it used, then drop older versions of that code. */
function keep(files) {
  var list = files.map(function (f) { return new URL(f, ROOT); }).filter(function (u) { var k = kind(u); return k && k !== 'page'; });
  var code = list.filter(function (u) { return kind(u) === 'code'; });
  return caches.open(CACHE).then(function (c) {
    function add(u) {
      var key = keyOf(u, kind(u));
      return c.match(key).then(function (has) {
        return has || fetch(u.href).then(function (r) { if (!good(r)) throw new Error(u.href); return c.put(key, r); });
      });
    }
    return Promise.all(list.filter(function (u) { return kind(u) !== 'art'; }).map(add)).then(function () {
      return fetch(ROOT);
    }).then(function (r) {
      if (!good(r)) return;
      return r.clone().text().then(function (html) {
        // a publish happened in between: leave the stored set as it is, the next open stores the new one
        if (!code.every(function (u) { return html.indexOf(u.href.slice(ROOT.length)) >= 0; })) return;
        return c.put(ROOT, r).then(function () { return c.keys(); }).then(function (ks) {
          var mine = code.map(function (u) { return keyOf(u, 'code'); });
          return Promise.all(ks.filter(function (q) { return kind(new URL(q.url)) === 'code' && mine.indexOf(q.url) < 0; }).map(function (q) { return c.delete(q); }));
        });
      });
    }).then(function () {
      return list.filter(function (u) { return kind(u) === 'art'; }).reduce(function (p, u) { return p.then(function () { return add(u).catch(function () {}); }); }, Promise.resolve());
    });
  }).catch(function () {});
}
self.addEventListener('message', function (e) {
  if (e.data && e.data.role === 'keep' && Array.isArray(e.data.files)) e.waitUntil(keep(e.data.files));
});
