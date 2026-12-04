/* Cosmetic screen lock: hides the course from onlookers on a shared screen.
   It is not file protection. The hash is public by design. */
(function () {
  var BASE = (document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/js\/gate\.js[^\/]*$/, '') : '';
  var root = document.documentElement;
  var KEY = 'german-unlocked';
  var KEY_P = 'german-unlocked-v2';
  function savePersistent() { try { if (gateData) localStorage.setItem(KEY_P, gateData.hash); } catch (e) {} }
  function readPersistent() { try { return localStorage.getItem(KEY_P) || ''; } catch (e) { return ''; } }
  function clearPersistent() { try { localStorage.removeItem(KEY_P); } catch (e) {} }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function unhex(h) { var a = new Uint8Array(h.length / 2); for (var i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return a; }
  function mk(tag, attrs, text) { var e = document.createElement(tag); for (var k in (attrs || {})) e.setAttribute(k, attrs[k]); if (text) e.textContent = text; return e; }
  var gateData = null;
  function check(code) {
    if (!gateData || !window.crypto || !crypto.subtle) return Promise.resolve(false);
    return crypto.subtle.importKey('raw', new TextEncoder().encode(code.trim()), 'PBKDF2', false, ['deriveBits']).then(function (k) {
      return crypto.subtle.deriveBits({ name: 'PBKDF2', salt: unhex(gateData.salt), iterations: gateData.iter, hash: 'SHA-256' }, k, 256);
    }).then(function (bits) { return hex(bits) === gateData.hash; });
  }
  function unlock() { try { sessionStorage.setItem(KEY, '1'); } catch (e) {} savePersistent(); root.classList.remove('locked'); var g = document.getElementById('gate'); if (g) g.remove(); addLockButton(); }
  function lock() { try { sessionStorage.removeItem(KEY); } catch (e) {} clearPersistent(); var b = document.getElementById('lock-btn'); if (b) b.remove(); var u = document.getElementById('upd-btn'); if (u) u.remove(); showGate(); }
  function addLockButton() {
    if (document.getElementById('lock-btn')) return;
    var b = mk('button', { id: 'lock-btn', type: 'button', 'aria-label': 'Lock screen' }, 'Lock 🔒');
    b.addEventListener('click', lock); document.body.appendChild(b);
    var u = mk('button', { id: 'upd-btn', type: 'button', 'aria-label': 'Refresh the site and clear cached files' }, 'Refresh ↻');
    u.setAttribute('style', 'position:fixed;top:52px;left:10px;z-index:50;border:1px solid rgba(28,25,23,.35);border-radius:999px;padding:7px 14px;background:rgba(255,253,251,.92);color:#1c1917;font-size:13px;cursor:pointer');
    u.addEventListener('click', refreshSite); document.body.appendChild(u);
  }
  /* Refresh: needs internet. Builds the new copy of every page and code file first, writing over the old ones one by one,
     so the saved pages are never emptied. Saved audio and video are not touched. Progress shows on screen. */
  function refreshSite() {
    var u = document.getElementById('upd-btn');
    var msg = document.getElementById('rf-msg');
    if (!msg) { msg = document.createElement('div'); msg.id = 'rf-msg'; msg.setAttribute('role', 'status'); msg.setAttribute('style', 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:100000;max-width:90vw;padding:10px 16px;border-radius:12px;background:#0b625b;color:#fff;font:600 14px/1.4 system-ui,sans-serif;text-align:center;box-shadow:0 4px 18px rgba(0,0,0,.3);display:none'); document.body.appendChild(msg); }
    var say = function (t, ms) { msg.textContent = t; msg.style.display = 'block'; if (ms) setTimeout(function () { msg.style.display = 'none'; }, ms); };
    if (window.__refreshing) return;
    if (navigator.onLine === false || !window.caches || !window.fetch) { say('Needs internet. Nothing was changed.', 4000); return; }
    window.__refreshing = 1;
    if (u) { u.disabled = true; u.textContent = 'Saving…'; }
    var finish = function () { window.__refreshing = 0; if (u) { u.disabled = false; u.textContent = 'Refresh ↻'; } };
    var MEDIA = /\.(mp4|m4a|wav|mp3|webm|ogg|mov)(\?|$)|\/(audio\/|data\/la\/|data\/training-media\/|js\/audio-)/;
    var abs = function (p) { return new URL(BASE + p, location.href).href; };
    say('Saving pages... wait until it finishes');
    fetch(BASE + 'data/offline-manifest.json', { cache: 'reload' }).then(function (r) { if (!r.ok) throw new Error('manifest'); return r.json(); }).then(function (man) {
      var files = man.files.map(function (f) { return f[0]; }).filter(function (p) { return !MEDIA.test(p); });
      files.push('sw.js');
      return caches.open('german-site-live100').then(function (c) {
        var i = 0, done = 0, fails = 0, total = files.length;
        var one = function (p) {
          return fetch(abs(p), { cache: 'reload', credentials: 'same-origin' }).then(function (r) {
            if (!r.ok) { fails++; return; }
            var pr = [c.put(abs(p), r.clone())];
            if (/\/$/.test(p)) pr.push(c.put(abs(p) + 'index.html', r.clone()));
            return Promise.all(pr);
          }).catch(function () { fails++; }).then(function () { done++; say('Saving pages... ' + done + ' of ' + total + '. Wait until it finishes.'); });
        };
        var worker = function () { if (i >= total || fails > Math.max(10, total * 0.05)) return Promise.resolve(); return one(files[i++]).then(worker); };
        return Promise.all([worker(), worker(), worker(), worker()]).then(function () {
          if (fails > Math.max(10, total * 0.05)) { say('Not finished. Old pages are still saved. Try again with internet.', 6000); finish(); return; }
          return (navigator.serviceWorker && navigator.serviceWorker.getRegistration ? navigator.serviceWorker.getRegistration().then(function (g) { return g && g.update(); }) : Promise.resolve()).catch(function () {}).then(function () {
            say('Done. Reloading...');
            var q = location.search.replace(/[?&]_r=\d+/, ''); location.replace(location.pathname + (q ? q + '&' : '?') + '_r=' + Date.now() + location.hash);
          });
        });
      });
    }).catch(function () { say('Needs internet. Nothing was changed.', 4000); finish(); });
  }
  function showGate() {
    root.classList.add('locked');
    if (document.getElementById('gate')) return;
    var box = mk('div', { id: 'gate' });
    var card = mk('form', { class: 'gate-card' });
    var h = mk('h1', {}, 'Jarvis');
    var input = mk('input', { type: 'password', autocomplete: 'current-password', inputmode: 'text', 'aria-label': 'Access code', placeholder: 'Access code' });
    var btn = mk('button', { type: 'submit' }, 'Open');
    var msg = mk('p', { class: 'gate-msg', role: 'alert' }, '');
    card.appendChild(h); card.appendChild(input); card.appendChild(btn); card.appendChild(msg);
    card.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var tries = 0;
      (function go() {
        if (!gateData && tries++ < 50) { msg.textContent = 'One moment…'; return setTimeout(go, 100); }
        if (!gateData) { msg.textContent = 'The lock is still getting ready. Try again in a moment.'; return; }
        msg.textContent = '';
      check(input.value).then(function (ok) { if (ok) unlock(); else { msg.textContent = 'Wrong code. Try again.'; input.value = ''; input.focus(); } });
      })();
    });
    box.appendChild(card); document.body.appendChild(box);
    setTimeout(function () { input.focus(); }, 50);
  }
  /* Pull first: when signed in to Dropbox sync, the page stays closed (it already is, behind the lock) until the newest saved
     progress is merged, at most about 2 seconds. Nothing newer, slow, offline or signed out: continue with local data. */
  function afterPull(fn) {
    var d = null; try { d = JSON.parse(localStorage.getItem('german-dbx.v1')); } catch (e) {}
    var hubPage = (location.origin + location.pathname === BASE || location.origin + location.pathname === BASE + 'index.html') || /\/progress\/(index\.html)?$/.test(location.pathname);
    if (!d || !d.rt) { fn(); return; }
    var done = false;
    function go(changed) {
      if (done) return; done = true;
      var again = false; try { again = sessionStorage.getItem('german-sync.reload') === '1'; } catch (e) {}
      if (changed && !again) { try { sessionStorage.setItem('german-sync.reload', '1'); } catch (e) {} location.reload(); return; }
      try { sessionStorage.removeItem('german-sync.reload'); } catch (e) {}
      fn();
    }
    setTimeout(function () { go(false); }, 2300);
    var s = document.createElement('script'); s.src = BASE + 'js/sync.js';
    s.onload = function () { if (window.GermanSync) window.GermanSync.firstPull(2000).then(go, function () { go(false); }); else go(false); };
    s.onerror = function () { go(false); };
    document.head.appendChild(s);
  }
  function start() {
    var unlocked = false; try { unlocked = sessionStorage.getItem(KEY) === '1'; } catch (e) {}
    var persisted = readPersistent();
    /* Remembered unlock is validated against the live gate policy before any content shows:
       the page stays locked until data/gate.json arrives and the stored value matches.
       A changed code (or unreachable policy) keeps the gate closed. */
    if (persisted) {
      fetch(BASE + 'data/gate.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        if (d && persisted === d.hash) { gateData = d; try { sessionStorage.setItem(KEY, '1'); } catch (e) {} afterPull(function () { root.classList.remove('locked'); addLockButton(); }); }
        else { clearPersistent(); if (!d) { showGate(); } else { gateData = d; showGate(); } }
      }).catch(function () { if (navigator.onLine === false) { try { sessionStorage.setItem(KEY, '1'); } catch (e) {} root.classList.remove('locked'); try { addLockButton(); } catch (e) {} } else showGate(); });
    } else if (unlocked) { afterPull(function () { root.classList.remove('locked'); addLockButton(); }); } else showGate();
    try { if (BASE && !document.querySelector('link[rel=manifest]')) { var ml = document.createElement('link'); ml.rel = 'manifest'; ml.href = BASE + 'manifest.webmanifest'; document.head.appendChild(ml); } } catch (e) {}
    if ('serviceWorker' in navigator) { try { navigator.serviceWorker.register(BASE + 'sw.js', { updateViaCache: 'none' }).then(function (r) { return r.update(); }).catch(function () {}); } catch (e) {} }
    if (!persisted) { fetch(BASE + 'data/gate.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { gateData = d; }).catch(function () {}); }
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
