/* App-shell cache. Install only precaches the small shell. Pages and code stay network-first
   (so a publish shows up on the next visit). Heavy static files (audio bundles,
   thumbs, icons, materials) are cache-first and filled on first use. */
const CACHE = 'german-site-live100';
const CORE = ['./', './index.html', './css/style.css', './js/app.js', './js/gate.js', './js/sitenav.js', './lessons.html', './a1/', './a1/files/', './a1/playlist/', './learning/', './learning/deutsch/', './js/playlist.js', './js/base.js', './js/legacy.js', './home.html', './css/lessons.css', './js/lessons.js', './js/practice.js', './data/a1-index.json', './data/a1-pdfs.json', './data/a1-teach.json', './materials.html', './data/audio.json'];
const HEAVY = /\/(js\/audio-[^/]*\.js|thumbs\/|icons\/|materials\/)/;
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(CORE.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => {
    return Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))).then(() => self.clients.claim());
  }));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (/(video-urls|gate)\.json$/.test(url.pathname)) return;
  if (/\/audio\/a1\//.test(url.pathname) || e.request.headers.has('range')) return;
  const cacheFirst = HEAVY.test(url.pathname);
  const put = (res) => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return res; };
  e.respondWith(cacheFirst
    ? caches.match(e.request).then((hit) => hit || fetch(e.request).then(put))
    : fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then(put).catch(() => caches.match(e.request).then((hit) => hit || caches.match(e.request, { ignoreSearch: true })))
  );
});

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
