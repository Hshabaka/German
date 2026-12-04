/* App-shell cache. Install precaches the small shell, then a background pass downloads every page and code file listed in
   data/offline-manifest.json (no audio, no video) so the site opens offline. Pages and code stay network-first
   (so a publish shows up on the next visit). Heavy static files (audio bundles,
   thumbs, icons, materials) are cache-first and filled on first use. */
const CACHE = 'german-site-live100';
const MEDIA_CACHE = 'german-media-v1'; /* audio and video the user saved on purpose (Download Manager). Never deleted by updates. */
function fromMedia(req) {
  return caches.open(MEDIA_CACHE).then((c) => c.match(req.url)).then((hit) => {
    if (!hit) return null;
    const rg = req.headers.get('range'); const m = rg && /^bytes=(\d*)-(\d*)$/.exec(rg);
    if (!m) return hit;
    return hit.blob().then((b) => {
      const n = b.size; let st = m[1] === '' ? Math.max(0, n - parseInt(m[2], 10)) : parseInt(m[1], 10); let en = m[1] !== '' && m[2] !== '' ? Math.min(n - 1, parseInt(m[2], 10)) : n - 1;
      if (m[1] === '' ) en = n - 1;
      if (st >= n) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + n } });
      return new Response(b.slice(st, en + 1), { status: 206, headers: { 'Content-Type': hit.headers.get('Content-Type') || 'application/octet-stream', 'Content-Range': 'bytes ' + st + '-' + en + '/' + n, 'Content-Length': String(en - st + 1), 'Accept-Ranges': 'bytes' } });
    });
  }).catch(() => null);
}
const CORE = ['./', './index.html', './css/style.css', './js/app.js', './js/gate.js', './js/sitenav.js', './lessons.html', './a1/', './a1/files/', './a1/playlist/', './learning/', './learning/deutsch/', './js/playlist.js', './js/base.js', './js/legacy.js', './home.html', './css/lessons.css', './js/lessons.js', './js/practice.js', './data/a1-index.json', './data/a1-pdfs.json', './data/a1-teach.json', './materials.html', './data/audio.json'];
const HEAVY = /\/(js\/audio-[^/]*\.js|thumbs\/|icons\/|materials\/)/;
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(CORE.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => {
    return Promise.all(ks.filter((k) => k !== CACHE && k !== MEDIA_CACHE).map((k) => caches.delete(k))).then(() => self.clients.claim());
  }));
});
function handleLegacy(e, url) {
  if (e.request.mode === 'navigate' && Date.now() - lastRun > 6 * 3600 * 1000) { e.waitUntil(precache()); }
  const cacheFirst = HEAVY.test(url.pathname);
  const key = /gate\.json$/.test(url.pathname) ? url.origin + url.pathname : e.request;
  const put = (res) => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(key, copy)); } return res; };
  return (cacheFirst
    ? caches.match(e.request).then((hit) => hit || fetch(e.request).then(put))
    : fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then(put).catch(() => caches.match(e.request).then((hit) => hit || caches.match(e.request, { ignoreSearch: true })).then((hit) => hit || altKey(url)))
  );
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (/video-urls\.json$/.test(url.pathname)) return;
  if (/\.(mp4|m4a|wav|mp3|webm|ogg|mov)$|\/(audio\/|data\/la\/|data\/training-media\/|js\/audio-)/.test(url.pathname)) {
    const legacy = !(/\/audio\/a1\//.test(url.pathname) || e.request.headers.has('range'));
    if (!legacy) { e.respondWith(fromMedia(e.request).then((hit) => hit || fetch(e.request))); return; }
    e.respondWith(fromMedia(e.request).then((hit) => hit || handleLegacy(e, url)));
    return;
  }
  if (/\/audio\/a1\//.test(url.pathname) || e.request.headers.has('range')) return;
  e.respondWith(handleLegacy(e, url));
});

/* ---- Offline download of pages and code (no audio, no video) ---- */
const MEDIA = /\.(mp4|m4a|wav|mp3|webm|ogg|mov)(\?|$)|\/(audio\/|data\/la\/|data\/training-media\/|js\/audio-)/;
const STATE_KEY = new Request('https://offline.invalid/state');
let lastRun = 0, running = false;
function altKey(url) {
  let p = url.pathname, alt = null;
  if (/\/index\.html$/.test(p)) alt = url.origin + p.replace(/index\.html$/, '');
  else if (/\/$/.test(p)) alt = url.origin + p + 'index.html';
  return alt ? caches.match(alt, { ignoreSearch: true }) : undefined;
}
async function precache() {
  if (running) return; running = true; lastRun = Date.now();
  try {
    const sd = self.navigator && self.navigator.connection && self.navigator.connection.saveData; if (sd) return;
    const scope = self.registration.scope;
    const mr = await fetch(scope + 'data/offline-manifest.json', { cache: 'no-cache' });
    if (!mr.ok) return;
    const man = await mr.json();
    const c = await caches.open(CACHE);
    let state = {}; try { const sr = await c.match(STATE_KEY); if (sr) state = await sr.json(); } catch (x) {}
    const known = new Set(man.files.map((f) => f[0]));
    const queue = [];
    for (const f of man.files) {
      const p = f[0]; if (MEDIA.test(p)) continue;
      if (state[p] === f[1] && await c.match(scope + p)) continue;
      queue.push(f);
    }
    let fails = 0, done = 0;
    const save = () => c.put(STATE_KEY, new Response(JSON.stringify(state)));
    async function one(f) {
      const p = f[0], u = scope + p;
      try {
        const r = await fetch(u, { cache: 'no-cache', credentials: 'same-origin' });
        if (!r.ok) { if (++done % 30 === 0) await save(); return; }
        await c.put(u, r.clone());
        if (/\/$/.test(p)) await c.put(u + 'index.html', r.clone());
        state[p] = f[1]; fails = 0;
      } catch (x) { fails++; }
      if (++done % 30 === 0) await save();
    }
    let i = 0;
    await Promise.all([0, 1, 2, 3].map(async () => { while (i < queue.length && fails < 6) { await one(queue[i++]); } }));
    await save();
    if (fails >= 6) { lastRun = 0; return; }
    /* New pages that are linked from the main pages but not yet in the list: fetch them too (one level, capped). */
    const seeds = ['index.html', 'learning/', 'training/', 'notes/', 'progress/', 'a1/', 'a2/', 'b1/'];
    const extra = new Set();
    for (const sp of seeds) {
      const hit = await c.match(scope + sp) || await c.match(scope + sp + 'index.html');
      if (!hit) continue;
      const txt = await hit.text();
      for (const m of txt.matchAll(/href="([^"#?]+)"/g)) {
        let u; try { u = new URL(m[1], scope + sp); } catch (x) { continue; }
        if (u.origin !== location.origin || u.href.indexOf(scope) !== 0) continue;
        const rel = u.href.slice(scope.length);
        if (!rel || MEDIA.test(rel) || known.has(rel) || !(/\/$/.test(rel) || /\.html$/.test(rel))) continue;
        extra.add(rel);
      }
    }
    let n = 0;
    for (const rel of extra) { if (n++ >= 150) break; if (await c.match(scope + rel)) continue; try { const r = await fetch(scope + rel, { cache: 'no-cache', credentials: 'same-origin' }); if (r.ok) { await c.put(scope + rel, r.clone()); if (/\/$/.test(rel)) await c.put(scope + rel + 'index.html', r.clone()); } } catch (x) {} }
  } catch (x) { lastRun = 0; } finally { running = false; }
}
self.addEventListener('install', () => { setTimeout(() => { precache(); }, 3000); });

/* Progress sync helper: pages whose security policy blocks Dropbox ask this worker to make the call. Only the two Dropbox API
   hosts are allowed, POST only. The page keeps the tokens and all the data; the worker stores nothing. */
const SYNC_HOSTS = /^(api|content)\.dropboxapi\.com$/;
self.addEventListener('message', (e) => {
  const d = e.data, port = e.ports && e.ports[0];
  if (!d || d.t !== 'gsync-fetch' || !port) return;
  let u; try { u = new URL(d.url); } catch (x) { port.postMessage({ ok: false, err: 'url' }); return; }
  if (u.protocol !== 'https:' || !SYNC_HOSTS.test(u.hostname)) { port.postMessage({ ok: false, err: 'host' }); return; }
  e.waitUntil(fetch(u.href, { method: 'POST', headers: d.headers || {}, body: d.body, cache: 'no-store' })
    .then((r) => r.text().then((t) => port.postMessage({ ok: true, status: r.status, headers: { 'retry-after': r.headers.get('retry-after'), 'dropbox-api-result': r.headers.get('dropbox-api-result') }, text: t })))
    .catch(() => port.postMessage({ ok: false, err: 'net' })));
});
