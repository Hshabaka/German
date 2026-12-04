/* Notes (V3, Hossam's design): folders, notes and tasks in one tree. Tap the text to open, tap the right strip to select.
   Bottom bar: Home, Tasks, Graph, Search, Setting (only inside Notes). Tags, colors, move, search with path, graph view.
   Files go to Dropbox (same app folder and sign-in as progress sync), never to GitHub. Items live in this browser and sync through GermanSync.
   Delete only hides: items go to Deleted items (Setting) and can be restored. */
(function () {
  'use strict';
  var app = document.getElementById('app'); if (!app) return;
  var PFX = 'jarvis-notes.item.', KUI = 'jarvis-notes.ui', KINIT = 'jarvis-notes.init.v1', REG = 'meta-tags';
  var DBX_KEY = 'h10czia4kzs8g54', KD = 'german-dbx.v1', MEDIA = 'german-media-v1';
  var COLORS = ['', '#ef4444', '#f59e0b', '#10b981', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899'];
  var items = {}, st = { v: 'home', id: '' }, msg = '', blobs = [], sel = [], ed = null, mv = null, pop = null, filt = { tf: 'all', group: 1, tag: '', sf: 'all', q: '', hide: 'None' }, setBar = false;

  function now() { return Date.now(); }
  function uid() { return now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function jget(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(it) { it.u = now(); items[it.id] = it; try { localStorage.setItem(PFX + it.id, JSON.stringify(it)); } catch (e) { msg = 'Not saved: this browser is out of space.'; } }
  function mk(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function btn(cls, txt, fn, label) { var b = mk('button', cls, txt); b.type = 'button'; if (label) b.setAttribute('aria-label', label); b.addEventListener('click', fn); return b; }
  function all() { return Object.keys(items).map(function (k) { return items[k]; }).filter(function (x) { return x.id !== REG && x.p !== '__meta'; }); }
  function live() { return all().filter(function (x) { return !x.x; }); }
  function kids(id, del) { return all().filter(function (x) { return x.p === id && (!!x.x) === !!del; }).sort(function (a, b) { return (a.o || 0) - (b.o || 0) || a.id.localeCompare(b.id); }); }
  function dfmt(w) { if (!w) return ''; var d = new Date(w); if (isNaN(d)) return ''; var p = function (n) { return (n < 10 ? '0' : '') + n; }; return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + (/T00:00$/.test(w) ? '' : ' ' + p(d.getHours()) + ':' + p(d.getMinutes())); }
  function overdue(it) { return it.w && !it.d && new Date(it.w).getTime() <= now(); }
  function path(it) { var a = [], c = it; while (c && c.p && items[c.p]) { c = items[c.p]; a.unshift(c.t || 'Untitled'); } return 'Root' + (a.length ? ' > ' + a.join(' > ') : ''); }
  function title(it) { return (it.t || '').split('\n')[0] || 'Untitled'; }

  /* load + convert older items (V1 types, V2 tags) into folder / note / task */
  function load() {
    items = {};
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k.indexOf(PFX) === 0) { var v = jget(k, null); if (v && v.id) items[v.id] = v; } }
    var pc = {}; all().forEach(function (x) { pc[x.p] = 1; });
    all().forEach(function (it) {
      var ty = it.ty, ch = false;
      if (ty === 'folder' || ty === 'note' && it.tg && it.v3 || ty === 'task' && it.v3) return;
      if (it.tg === undefined) it.tg = [];
      if (ty === 'checklist' || ty === 'page') { if (ty === 'checklist' && it.tg.indexOf('checklist') < 0) it.tg.push('checklist'); it.ty = 'folder'; }
      else if (ty === 'call') { if (it.tg.indexOf('call') < 0) it.tg.push('call'); it.ty = 'note'; }
      else if (ty === 'note' || ty === 'task') { it.ty = ty; }
      else it.ty = it.k ? 'task' : (pc[it.id] || /^sec-/.test(it.id) ? 'folder' : 'note');
      delete it.k; it.v3 = 1; save(it);
    });
  }
  function seed() {
    if (localStorage.getItem(KINIT)) return;
    [['sec-personal', 'Personal'], ['sec-work', 'Work'], ['sec-projects', 'Projects']].forEach(function (s, i) { if (!localStorage.getItem(PFX + s[0])) save({ id: s[0], p: '', ty: 'folder', v3: 1, t: s[1], b: '', w: '', r: 0, f: [], d: 0, o: i, x: 0, tg: [] }); });
    try { localStorage.setItem(KINIT, '1'); } catch (e) {}
  }
  function tagMap() {
    var m = {}, r = items[REG]; ((r && r.tg) || []).forEach(function (t) { m[t] = 0; });
    live().forEach(function (it) { (it.tg || []).forEach(function (t) { m[t] = (m[t] || 0) + 1; }); });
    return m;
  }
  function setReg(list) { var r = items[REG] || { id: REG, p: '__meta', t: 'tags', b: '', w: '', r: 0, f: [], d: 0, o: 0, x: 0 }; r.tg = list; save(r); }
  function tagList() { return Object.keys(tagMap()).sort(function (a, b) { return a.localeCompare(b); }); }
  function cleanTag(v) { return (v || '').trim().replace(/^#/, '').replace(/\s+/g, '-'); }
  /* ---------- Dropbox (same sign-in and app folder as progress sync) ---------- */
  function signed() { var d = jget(KD, null); return !!(d && d.rt); }
  function token(force) {
    var d = jget(KD, null); if (!d || !d.rt) return Promise.reject(new Error('out'));
    if (!force && d.at && d.exp > now() + 60000) return Promise.resolve(d.at);
    return fetch('https://api.dropboxapi.com/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: d.rt, client_id: DBX_KEY }).toString() }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error('out'); d.at = j.access_token; d.exp = now() + (j.expires_in || 14400) * 1000; try { localStorage.setItem(KD, JSON.stringify(d)); } catch (e) {} return d.at; }); });
  }
  function arg(o) { return JSON.stringify(o).replace(/[\u007f-\uffff]/g, function (c) { return '\\u' + ('0000' + c.charCodeAt(0).toString(16)).slice(-4); }); }
  function dbx(url, a, body, retry) {
    return token(!!retry).then(function (t) { return fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Dropbox-API-Arg': arg(a), 'Content-Type': 'application/octet-stream' }, body: body }); }).then(function (r) { if (r.status === 401 && !retry) return dbx(url, a, body, true); return r; });
  }
  function shrink(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 400000 || !window.createImageBitmap) return Promise.resolve(file);
    return createImageBitmap(file).then(function (bm) {
      var s = Math.min(1, 1600 / Math.max(bm.width, bm.height)), c = document.createElement('canvas'); c.width = Math.round(bm.width * s); c.height = Math.round(bm.height * s);
      c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
      return new Promise(function (res) { c.toBlob(function (b) { res(b && b.size < file.size ? new File([b], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file); }, 'image/jpeg', 0.82); });
    }).catch(function () { return file; });
  }
  function attach(it, files) {
    if (!signed()) { msg = 'To attach files, sign in to Dropbox first (user icon, top right).'; render(); return; }
    if (navigator.onLine === false) { msg = 'No internet. Attach files when you are online.'; render(); return; }
    var list = Array.prototype.slice.call(files), chain = Promise.resolve();
    list.forEach(function (f0) {
      chain = chain.then(function () {
        if (f0.size > 100 * 1048576) { msg = f0.name + ' is bigger than 100 MB. Not attached.'; render(); return; }
        msg = 'Uploading ' + f0.name + '...'; render();
        return shrink(f0).then(function (f) {
          var path = '/notes-files/' + it.id + '-' + now().toString(36) + '-' + f.name.replace(/[^A-Za-z0-9._-]/g, '_');
          return dbx('https://content.dropboxapi.com/2/files/upload', { path: path, mode: 'add', autorename: true, mute: true }, f).then(function (r) {
            if (!r.ok) throw new Error('http ' + r.status);
            return r.json().then(function (j) { it.f = (it.f || []).concat([{ n: f.name, p: j.path_display || path, s: f.size, t: f.type || '' }]); msg = ''; });
          });
        }).catch(function () { msg = 'Could not upload ' + f0.name + '. Check the internet and try again.'; });
      });
    });
    chain.then(render);
  }
  function openFile(fl) {
    var key = 'https://offline.invalid/notes-files' + fl.p;
    msg = 'Opening ' + fl.n + '...'; render();
    var fromCache = window.caches ? caches.open(MEDIA).then(function (c) { return c.match(key); }).then(function (r) { return r ? r.blob() : null; }) : Promise.resolve(null);
    fromCache.then(function (b) {
      if (b) return b;
      if (!signed() || navigator.onLine === false) throw new Error('offline');
      return dbx('https://content.dropboxapi.com/2/files/download', { path: fl.p }).then(function (r) {
        if (!r.ok) throw new Error('http'); return r.blob().then(function (bb) {
          var t = new Blob([bb], { type: fl.t || bb.type || 'application/octet-stream' });
          if (window.caches) caches.open(MEDIA).then(function (c) { return c.put(key, new Response(t, { headers: { 'Content-Type': t.type } })); }).catch(function () {});
          return t;
        });
      });
    }).then(function (b) {
      var t = new Blob([b], { type: fl.t || b.type || 'application/octet-stream' }), u = URL.createObjectURL(t); blobs.push(u); msg = '';
      var w = window.open(u, '_blank'); if (!w) { var a = document.createElement('a'); a.href = u; a.download = fl.n; a.click(); }
      render();
    }).catch(function () { msg = 'Cannot open ' + fl.n + ' now. A file opens offline only if you opened it once before.'; render(); });
  }

  /* ---------- views ---------- */
  function css() {
    if (document.getElementById('nt-css')) return;
    var s = mk('style'); s.id = 'nt-css';
    s.textContent = '.nt{max-width:760px;margin:0 auto;padding:58px 12px 220px;color:var(--ink,#1c1917);font-family:inherit}.nt *{box-sizing:border-box}' +
      '.nt-bc{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:14px;color:var(--ink-3,#777);padding:6px 2px 8px;border-bottom:1px solid var(--hairline,#ddd);margin-bottom:10px}.nt-bc button{border:0;background:transparent;color:var(--teal,#0b8f84);font:inherit;cursor:pointer;padding:2px}.nt-bc b{color:var(--ink,#1c1917);font-weight:600}' +
      '.nr{display:flex;align-items:stretch;border:1px solid var(--hairline,#d4d4d4);border-radius:10px;margin:0 0 8px;background:rgba(127,127,127,.07);overflow:hidden;min-height:48px;border-left-width:5px}.nr.sel{border-color:var(--teal,#0b625b);background:var(--teal-soft,#dcefea);box-shadow:0 0 0 1px var(--teal,#0b625b)}.nr.dn .nr-t{text-decoration:line-through;opacity:.55}.nr.fl{outline:2px solid var(--amber,#f59e0b)}' +
      '.nr-m{flex:1;min-width:0;display:flex;gap:10px;align-items:flex-start;padding:10px 12px;cursor:pointer;text-align:left;border:0;background:transparent;color:inherit;font:inherit}.nr-t{font-size:16px;line-height:1.4;overflow-wrap:anywhere;white-space:pre-wrap}.nr-b{font-size:13px;color:var(--ink-3,#777);margin-top:2px;white-space:pre-wrap;overflow-wrap:anywhere}' +
      '.nr-s{width:44px;flex:none;border:0;border-left:1px solid var(--hairline,#cfcfcf);background:transparent;cursor:pointer}.nr.sel .nr-s{background:var(--teal,#0b625b)}' +
      '.nr-ck{width:22px;height:22px;flex:none;margin-top:2px;accent-color:var(--teal,#0b625b)}.nr-ic{flex:none;width:22px;height:18px;margin-top:3px;color:var(--teal,#0b8f84)}' +
      '.nr-cp{display:flex;flex-wrap:wrap;gap:6px;margin-top:5px}.nr-cp span,.nr-cp button{font-size:12px;border-radius:6px;padding:2px 8px;border:0;font-family:inherit;background:rgba(127,127,127,.18);color:var(--ink-2,#555)}.nr-cp .tg{color:var(--teal,#0b625b);background:var(--teal-soft,#dcefea)}.nr-cp .od{color:#ef4444;font-weight:700}.nr-cp button{cursor:pointer;color:var(--teal,#0b625b)}' +
      '.nr-p{font-size:12px;color:var(--ink-3,#777);margin-bottom:2px}' +
      '.nt-em{color:var(--ink-3,#777);padding:16px 4px;font-size:15px}.nt-ms{margin:8px 0;padding:10px 12px;border-radius:10px;background:var(--teal-soft,#e6f4f1);font-size:14px}' +
      '.nt-fb{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 12px;padding:8px;border:1px solid var(--hairline,#ddd);border-radius:12px}.nt-fb button,.nt-fb select{border:1px solid var(--hairline,#ccc);background:transparent;color:inherit;border-radius:8px;padding:7px 12px;font:inherit;font-size:14px;cursor:pointer}.nt-fb button.on{background:var(--teal,#0b625b);border-color:var(--teal,#0b625b);color:#fff}.nt-fb .sp{flex:1}' +
      '.nt-gh{font-size:15px;font-weight:700;color:var(--teal,#0b625b);margin:14px 0 8px}' +
      '.nt-si{width:100%;border:1px solid var(--hairline,#ccc);border-radius:10px;background:transparent;color:inherit;font:inherit;font-size:16px;padding:11px 12px;margin-bottom:8px}' +
      '.nt-bar{position:fixed;left:50%;transform:translateX(-50%);bottom:84px;z-index:40;display:flex;gap:6px;padding:7px;border-radius:18px;background:var(--paper,#fff);border:1px solid var(--teal,#0b625b);box-shadow:0 4px 18px rgba(0,0,0,.25);max-width:calc(100vw - 16px)}.nt-bar button{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:56px;border:0;border-radius:12px;background:rgba(127,127,127,.12);color:inherit;font:inherit;font-size:12px;padding:7px 6px;cursor:pointer}.nt-bar button svg{width:20px;height:20px}.nt-bar button.on{background:var(--teal-soft,#dcefea);color:var(--teal,#0b625b)}.nt-bar button:disabled{opacity:.4}' +
      '.nt-fab{position:fixed;right:16px;bottom:156px;width:54px;height:54px;border-radius:50%;border:0;background:var(--teal,#0b625b);color:#fff;font-size:30px;box-shadow:0 4px 14px rgba(0,0,0,.3);z-index:41;cursor:pointer}' +
      '.nt-menu{position:fixed;right:16px;bottom:218px;z-index:42;background:var(--paper,#fff);border:1px solid var(--hairline,#ccc);border-radius:12px;box-shadow:0 6px 24px rgba(0,0,0,.3);padding:6px;display:flex;flex-direction:column;gap:4px}.nt-menu button{border:0;background:transparent;color:inherit;font:inherit;font-size:16px;padding:10px 20px;text-align:left;cursor:pointer;border-radius:8px}.nt-menu button:hover{background:rgba(127,127,127,.15)}' +
      '.nt-sh{position:fixed;left:0;right:0;bottom:0;top:auto;z-index:90;background:var(--paper,#fff);color:var(--ink,#1c1917);border-top:1px solid var(--hairline,#ddd);border-radius:18px 18px 0 0;padding:16px 14px 24px;box-shadow:0 -8px 30px rgba(0,0,0,.3);max-width:760px;margin:0 auto;max-height:88vh;overflow:auto}.nt-sh h3{margin:0 0 10px;font-size:15px;color:var(--teal,#0b625b);text-transform:uppercase;letter-spacing:.04em}' +
      '.nt-sh textarea,.nt-sh input[type=datetime-local],.nt-sh input.in{width:100%;border:1px solid var(--hairline,#ddd);border-radius:10px;background:transparent;color:inherit;font:inherit;padding:10px;font-size:16px;margin-bottom:8px}.nt-sh textarea{min-height:90px;resize:vertical}' +
      '.nt-seg{display:flex;gap:6px;margin-bottom:8px}.nt-seg button{flex:1;border:2px solid var(--hairline,#ccc);background:transparent;color:inherit;border-radius:10px;padding:9px;font:inherit;cursor:pointer}.nt-seg button.on{border-color:var(--teal,#0b625b);font-weight:700}' +
      '.nt-tg{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}.nt-tg button{border:1px solid var(--hairline,#ccc);background:transparent;color:inherit;border-radius:999px;padding:6px 12px;font:inherit;font-size:14px;cursor:pointer}.nt-tg button.on{background:var(--teal,#0b625b);border-color:var(--teal,#0b625b);color:#fff}' +
      '.nt-b{border:1px solid var(--teal,#0b625b);background:var(--teal,#0b625b);color:#fff;border-radius:10px;padding:9px 16px;font:inherit;font-size:15px;cursor:pointer}.nt-b.g{background:transparent;color:var(--teal,#0b8f84)}.nt-b.r{background:transparent;border-color:#ef4444;color:#ef4444}.nt-b.s{padding:6px 10px;font-size:13px}.nt-act{display:flex;gap:8px;justify-content:flex-end;margin-top:10px}' +
      '.nt-fi{display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid var(--hairline,#eee)}.nt-fi button.nm{flex:1;text-align:left;border:0;background:transparent;color:var(--teal,#0b8f84);font:inherit;cursor:pointer;overflow-wrap:anywhere}.nt-m{font-size:12px;color:var(--ink-3,#777)}' +
      '.nt-cl{display:flex;gap:10px;flex-wrap:wrap;margin:8px 0}.nt-cl button{width:38px;height:38px;border-radius:50%;border:2px solid var(--hairline,#bbb);cursor:pointer}' +
      '.nt-mv{position:fixed;right:10px;bottom:90px;z-index:95;width:min(340px,calc(100vw - 20px));background:var(--paper,#fff);color:var(--ink,#1c1917);border:1px solid var(--teal,#0b625b);border-radius:14px;padding:14px;box-shadow:0 8px 30px rgba(0,0,0,.35)}.nt-mv .row{display:flex;align-items:center;gap:8px;border:1px solid var(--hairline,#ddd);border-radius:8px;padding:9px 10px;margin:6px 0}.nt-mv .row span{flex:1}' +
      '.nt-gv{position:fixed;inset:0;z-index:100;background:var(--paper,#EEF0E9);background-image:radial-gradient(rgba(127,127,127,.35) 1px,transparent 1px);background-size:22px 22px;color:var(--ink,#1c1917)}.nt-gv svg{position:absolute;inset:0;width:100%;height:100%;touch-action:none}.nt-gt{position:absolute;left:0;right:0;top:0;display:flex;gap:8px;align-items:center;padding:10px 12px;z-index:2;background:var(--paper,#EEF0E9);border-bottom:1px solid var(--hairline,#ccc)}.nt-gt b{flex:1 1 auto;white-space:nowrap;letter-spacing:.04em;color:var(--teal,#0b625b);font-size:13px}.nt-gt span{white-space:nowrap;font-size:12px}.nt-gt select,.nt-gt button{border:1px solid var(--hairline,#ccc);background:transparent;color:inherit;border-radius:8px;padding:6px 8px;font:inherit;font-size:13px;cursor:pointer}.nt-gt .cl{background:var(--teal,#0b625b);border-color:var(--teal,#0b625b);color:#fff}';
    document.head.appendChild(s);
  }
  var IC = {
    home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" stroke-width="2"/>',
    tasks: '<path d="M4 6l2 2 4-4M4 14l2 2 4-4M13 7h8M13 15h8" fill="none" stroke="currentColor" stroke-width="2"/>',
    graph: '<circle cx="6" cy="6" r="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="18" cy="8" r="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="18" r="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.5 7.5l6.5 .5M7 9l4 7M16.5 10.5l-3 5.5" stroke="currentColor" stroke-width="2"/>',
    search: '<circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 16l5 5" stroke="currentColor" stroke-width="2"/>',
    set: '<circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" stroke="currentColor" stroke-width="2"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z" fill="none" stroke="currentColor" stroke-width="2"/>',
    move: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" fill="none" stroke="currentColor" stroke-width="2"/>',
    del: '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="2"/>',
    tag: '<path d="M3 12V4h8l10 10-8 8z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8" cy="9" r="1.5" fill="currentColor"/>',
    color: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor"/>',
    back: '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2"/>',
    folder: '<path d="M2 6h7l2 2h11v11H2z" fill="currentColor"/>'
  };
  function svg(name, cls) { var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); if (cls) s.setAttribute('class', cls); s.innerHTML = IC[name]; return s; }
  function ibtn(name, label, fn, on, dis) { var b = mk('button', on ? 'on' : ''); b.type = 'button'; b.appendChild(svg(name)); b.appendChild(mk('span', '', label)); b.addEventListener('click', fn); if (dis) b.disabled = true; return b; }

  function go(v, id) { msg = ''; st = { v: v, id: id || '' }; sel = []; pop = null; setBar = (v === 'set' || v === 'tags' || v === 'trash'); try { history.pushState(null, '', location.pathname + (v === 'home' && !id ? '' : '#' + v + (id ? '=' + encodeURIComponent(id) : ''))); } catch (e) {} render(); window.scrollTo(0, 0); }
  function fromHash() { var h = (location.hash || '').slice(1), m = /^(home|tasks|search|set|tags|trash)(?:=(.+))?$/.exec(h); st = m ? { v: m[1], id: m[2] ? decodeURIComponent(m[2]) : '' } : { v: 'home', id: '' }; if (st.v === 'home' && st.id && !items[st.id]) st.id = ''; setBar = (st.v === 'set' || st.v === 'tags' || st.v === 'trash'); }
  function between(pid) { var sib = kids(pid, false); return sib.length ? (sib[sib.length - 1].o || 0) + 1 : 0; }
  function crumbs() {
    var bc = mk('div', 'nt-bc'), names = { tasks: 'Tasks', search: 'Search', set: 'Setting', tags: 'Tags', trash: 'Deleted items' };
    bc.appendChild(btn('', 'Root', function () { go('home'); }));
    if (st.v === 'home') { var a = [], c = items[st.id]; while (c) { a.unshift(c); c = c.p && items[c.p]; } a.forEach(function (x, i) { bc.appendChild(mk('span', '', '>')); if (i === a.length - 1) bc.appendChild(mk('b', '', title(x))); else bc.appendChild(btn('', title(x), function () { go('home', x.id); })); }); }
    else { bc.appendChild(mk('span', '', '>')); if (st.v === 'tags' || st.v === 'trash') { bc.appendChild(btn('', 'Setting', function () { go('set'); })); bc.appendChild(mk('span', '', '>')); } bc.appendChild(mk('b', '', names[st.v] || '')); }
    return bc;
  }
  function takeTags(tags, txt) {
    var f = [], t = txt.replace(/(^|\s)#([^\s#]+)/g, function (m, a, g) { g = cleanTag(g.replace(/[.,;:!?]+$/, '')); if (g) f.push(g); return a; });
    if (!f.length) return txt; f.forEach(function (g) { if (tags.indexOf(g) < 0) tags.push(g); }); return t.replace(/[ \t]+\n/g, '\n').replace(/\s+$/, '');
  }
  function row(it, host, o) {
    o = o || {};
    var on = sel.indexOf(it.id) >= 0, r = mk('div', 'nr' + (on ? ' sel' : '') + (it.d ? ' dn' : '') + (st.hl === it.id ? ' fl' : '')); r.dataset.id = it.id; if (it.c) r.style.borderLeftColor = it.c;
    var m = mk('div', 'nr-m'); m.setAttribute('role', 'button'); m.tabIndex = 0;
    if (it.ty === 'task') { var cb = mk('input', 'nr-ck'); cb.type = 'checkbox'; cb.checked = !!it.d; cb.setAttribute('aria-label', 'Done'); cb.addEventListener('click', function (e) { e.stopPropagation(); }); cb.addEventListener('change', function () { it.d = cb.checked ? 1 : 0; save(it); render(); }); m.appendChild(cb); }
    else if (it.ty === 'folder') { var ic = svg('folder', 'nr-ic'); m.appendChild(ic); }
    var b = mk('div'); b.style.cssText = 'min-width:0;flex:1';
    if (o.path) b.appendChild(mk('div', 'nr-p', path(it)));
    b.appendChild(mk('div', 'nr-t', it.t || 'Untitled'));
    if (it.b) b.appendChild(mk('div', 'nr-b', it.b));
    var cp = mk('div', 'nr-cp'); if (it.w) cp.appendChild(mk('span', overdue(it) ? 'od' : '', dfmt(it.w)));
    (it.tg || []).forEach(function (t) { cp.appendChild(mk('span', 'tg', '#' + t)); });
    if (it.f && it.f.length) { var fb = mk('button', '', 'File' + (it.f.length > 1 ? 's ' + it.f.length : '')); fb.type = 'button'; fb.addEventListener('click', function (e) { e.stopPropagation(); filesPop(it); }); cp.appendChild(fb); }
    if (it.ty === 'folder') { var n = kids(it.id, false).length; cp.appendChild(mk('span', '', n + (n === 1 ? ' item' : ' items'))); }
    if (cp.firstChild) b.appendChild(cp); m.appendChild(b);
    m.addEventListener('click', function () { if (sel.length) { toggleSel(it.id); return; } if (it.ty === 'folder') go('home', it.id); else openEd(it); });
    r.appendChild(m);
    var s = mk('button', 'nr-s'); s.type = 'button'; s.setAttribute('aria-label', 'Select'); s.addEventListener('click', function (e) { e.stopPropagation(); toggleSel(it.id); }); r.appendChild(s);
    host.appendChild(r);
  }
  function toggleSel(id) { var i = sel.indexOf(id); if (i >= 0) sel.splice(i, 1); else sel.push(id); render(); }
  function bar() {
    var b = mk('div', 'nt-bar'); b.setAttribute('role', 'toolbar');
    if (sel.length) {
      b.appendChild(ibtn('edit', 'Edit', function () { var it = items[sel[0]]; if (it) openEd(it); }, false, sel.length !== 1));
      b.appendChild(ibtn('move', 'Move', function () { mv = { cur: '' }; render(); }));
      b.appendChild(ibtn('del', 'Delete', doDelete));
      b.appendChild(ibtn('tag', 'Tags', function () { pop = { k: 'tags' }; render(); }));
      b.appendChild(ibtn('color', 'Color', function () { pop = { k: 'color' }; render(); }));
    } else if (setBar) {
      b.appendChild(ibtn('back', 'Back', function () { go('home'); }));
      b.appendChild(ibtn('tag', 'Tags', function () { go('tags'); }, st.v === 'tags'));
      b.appendChild(ibtn('del', 'Deleted', function () { go('trash'); }, st.v === 'trash'));
    } else {
      b.appendChild(ibtn('home', 'Home', function () { go('home'); }, st.v === 'home'));
      b.appendChild(ibtn('tasks', 'Tasks', function () { go('tasks'); }, st.v === 'tasks'));
      b.appendChild(ibtn('graph', 'Graph', function () { graph(); }));
      b.appendChild(ibtn('search', 'Search', function () { go('search'); }, st.v === 'search'));
      b.appendChild(ibtn('set', 'Setting', function () { setBar = true; st.v = st.v; render(); }));
    }
    return b;
  }
  function doDelete() {
    if (!sel.length || !confirm('Delete ' + sel.length + ' item' + (sel.length > 1 ? 's' : '') + '? They go to Deleted items (Setting) and you can restore them.')) return;
    sel.forEach(function (id) { var it = items[id]; if (it) mark(it, 1); }); sel = []; render();
  }
  function mark(it, v) { it.x = v; save(it); kids(it.id, v ? false : true).forEach(function (k) { mark(k, v); }); }
  function homeView() {
    var w = mk('div', 'nt'); w.appendChild(crumbs()); if (msg) w.appendChild(mk('div', 'nt-ms', msg));
    var ks = kids(st.id, false); ks.forEach(function (k) { row(k, w); });
    if (!ks.length) w.appendChild(mk('div', 'nt-em', 'Nothing here yet. Tap + to add a folder, note or task.'));
    w.addEventListener('click', function (e) { if (sel.length && e.target === w) { sel = []; render(); } });
    return w;
  }
  function tasksView() {
    var w = mk('div', 'nt'); w.appendChild(crumbs());
    var bx = mk('div', 'nt-fb'); [['all', 'All'], ['open', 'Open'], ['closed', 'Closed']].forEach(function (f) { bx.appendChild(btn(filt.tf === f[0] ? 'on' : '', f[1], function () { filt.tf = f[0]; render(); })); });
    bx.appendChild(mk('span', 'sp'));
    bx.appendChild(btn(filt.group ? 'on' : '', 'Group by Tags: ' + (filt.group ? 'On' : 'Off'), function () { filt.group = filt.group ? 0 : 1; render(); }));
    var sl = mk('select'); sl.setAttribute('aria-label', 'Tag filter'); var o0 = mk('option', '', 'All Tags'); o0.value = ''; sl.appendChild(o0); tagList().forEach(function (t) { var o = mk('option', '', '#' + t); o.value = t; if (filt.tag === t) o.selected = true; sl.appendChild(o); }); sl.addEventListener('change', function () { filt.tag = sl.value; render(); }); bx.appendChild(sl); w.appendChild(bx);
    var L = live().filter(function (x) { return x.ty === 'task' && (filt.tf === 'all' || (filt.tf === 'open' ? !x.d : x.d)) && (!filt.tag || (x.tg || []).indexOf(filt.tag) >= 0); });
    if (!L.length) w.appendChild(mk('div', 'nt-em', 'No tasks.'));
    if (filt.group) {
      var g = {}, un = []; L.forEach(function (x) { if (!(x.tg || []).length) un.push(x); else x.tg.forEach(function (t) { (g[t] = g[t] || []).push(x); }); });
      Object.keys(g).sort().forEach(function (t) { w.appendChild(mk('div', 'nt-gh', '#' + t + ' (' + g[t].length + ')')); g[t].forEach(function (x) { row(x, w, { path: 1 }); }); });
      if (un.length) { w.appendChild(mk('div', 'nt-gh', 'Untagged Tasks (' + un.length + ')')); un.forEach(function (x) { row(x, w, { path: 1 }); }); }
    } else L.forEach(function (x) { row(x, w, { path: 1 }); });
    return w;
  }
  function matchQ(it, q) {
    var hay = [it.t, it.b, dfmt(it.w), (it.w || ''), (it.tg || []).map(function (t) { return '#' + t; }).join(' '), (it.f || []).map(function (f) { return f.n; }).join(' ')].join('\n').toLowerCase();
    return q.toLowerCase().split(/\s+/).filter(Boolean).every(function (p) { return hay.indexOf(p) >= 0; });
  }
  function searchView() {
    var w = mk('div', 'nt'); w.appendChild(crumbs());
    var si = mk('input', 'nt-si'); si.type = 'search'; si.placeholder = 'Search notes and tasks...'; si.value = filt.q; si.setAttribute('aria-label', 'Search'); w.appendChild(si);
    var bx = mk('div', 'nt-fb'); [['all', 'All'], ['notes', 'Notes'], ['tasks', 'Tasks']].forEach(function (f) { bx.appendChild(btn(filt.sf === f[0] ? 'on' : '', f[1], function () { filt.sf = f[0]; render(); setTimeout(function () { var i = app.querySelector('.nt-si'); if (i) { i.focus(); } }, 0); })); }); w.appendChild(bx);
    var out = mk('div'); w.appendChild(out);
    function fill() {
      out.textContent = ''; var q = si.value.trim(); filt.q = si.value;
      if (!q) { out.appendChild(mk('div', 'nt-em', 'Type in the search bar above to search all notes and tasks.')); return; }
      var L = live().filter(function (x) { return (filt.sf === 'all' || (filt.sf === 'tasks' ? x.ty === 'task' : x.ty !== 'task')) && matchQ(x, q); });
      out.appendChild(mk('div', 'nt-m', L.length + ' result' + (L.length === 1 ? '' : 's'))); L.forEach(function (x) { row(x, out, { path: 1 }); if (!sel.length) return; });
      if (!L.length) out.appendChild(mk('div', 'nt-em', 'Nothing found.'));
    }
    si.addEventListener('input', fill); fill(); return w;
  }
  function setView() {
    var w = mk('div', 'nt'); w.appendChild(crumbs()); w.appendChild(mk('div', 'nt-em', 'Setting: use the bar below. Tags: add, rename, delete. Deleted: restore items you deleted.')); return w;
  }
  function tagsView() {
    var w = mk('div', 'nt'); w.appendChild(crumbs()); var m = tagMap(), ks = Object.keys(m).sort();
    var add = mk('div'); add.style.cssText = 'display:flex;gap:8px;margin:6px 0 10px'; var ai = mk('input', 'nt-si'); ai.style.margin = '0'; ai.placeholder = 'New tag'; ai.setAttribute('aria-label', 'New tag');
    function doAdd() { var v = cleanTag(ai.value); if (!v) return; var r = items[REG], l = ((r && r.tg) || []).slice(); if (l.indexOf(v) < 0) l.push(v); setReg(l); render(); }
    ai.addEventListener('keydown', function (e) { if (e.key === 'Enter') doAdd(); }); add.appendChild(ai); add.appendChild(btn('nt-b', 'Add', doAdd)); w.appendChild(add);
    if (!ks.length) w.appendChild(mk('div', 'nt-em', 'No tags yet.'));
    ks.forEach(function (t) {
      var r = mk('div', 'nr'); r.style.alignItems = 'center'; var d = mk('div', 'nr-m'); d.appendChild(mk('div', 'nr-t', '#' + t)); d.appendChild(mk('span', 'nt-m', m[t] + (m[t] === 1 ? ' item' : ' items'))); d.style.cursor = 'default'; r.appendChild(d);
      var a = mk('div'); a.style.cssText = 'display:flex;gap:6px;padding:6px'; a.appendChild(btn('nt-b g s', 'Rename', function () {
        var n = prompt('New name for #' + t + ' (an existing tag name merges them)', t); if (n == null) return; n = cleanTag(n); if (!n || n === t) return;
        all().forEach(function (it) { if ((it.tg || []).indexOf(t) >= 0) { it.tg = it.tg.filter(function (x) { return x !== t; }); if (it.tg.indexOf(n) < 0) it.tg.push(n); save(it); } });
        var rg = items[REG], had = ((rg && rg.tg) || []).indexOf(t) >= 0, l = ((rg && rg.tg) || []).filter(function (x) { return x !== t; }); if (had && l.indexOf(n) < 0) l.push(n); setReg(l); render();
      }));
      a.appendChild(btn('nt-b r s', 'Delete', function () {
        if (!confirm('Delete tag #' + t + '? Your notes stay. Only the tag is removed.')) return;
        all().forEach(function (it) { if ((it.tg || []).indexOf(t) >= 0) { it.tg = it.tg.filter(function (x) { return x !== t; }); save(it); } });
        var rg = items[REG]; setReg(((rg && rg.tg) || []).filter(function (x) { return x !== t; })); render();
      })); r.appendChild(a); w.appendChild(r);
    });
    return w;
  }
  function trashView() {
    var w = mk('div', 'nt'); w.appendChild(crumbs());
    var L = all().filter(function (x) { return x.x && !(items[x.p] && items[x.p].x); });
    if (!L.length) w.appendChild(mk('div', 'nt-em', 'Nothing deleted.'));
    L.forEach(function (x) { var r = mk('div', 'nr'); r.style.alignItems = 'center'; var m = mk('div', 'nr-m'); var b = mk('div'); b.appendChild(mk('div', 'nr-p', path(x))); b.appendChild(mk('div', 'nr-t', x.t || 'Untitled')); m.appendChild(b); m.style.cursor = 'default'; r.appendChild(m); var a = mk('div'); a.style.padding = '6px'; a.appendChild(btn('nt-b g s', 'Restore', function () { var p = items[x.p]; if (p && p.x) x.p = ''; mark(x, 0); render(); })); r.appendChild(a); w.appendChild(r); });
    return w;
  }

  /* editor (add and edit) */
  function openEd(it, ty) {
    if (it) ed = { id: it.id, isNew: false, ty: it.ty, t: it.t || '', b: it.b || '', w: it.w || '', tg: (it.tg || []).slice(), f: (it.f || []).slice(), p: it.p };
    else ed = { id: uid(), isNew: true, ty: ty || 'note', t: '', b: '', w: '', tg: [], f: [], p: st.id };
    render();
  }
  function edView() {
    var d = mk('div', 'nt-sh'); d.setAttribute('role', 'dialog'); d.appendChild(mk('h3', '', ed.isNew ? 'Add new' : 'Edit'));
    var sg = mk('div', 'nt-seg'); [['folder', 'Folder'], ['note', 'Note'], ['task', 'Task']].forEach(function (k) { sg.appendChild(btn(ed.ty === k[0] ? 'on' : '', k[1], function () { ed.ty = k[0]; render(); })); }); d.appendChild(sg);
    if (msg) d.appendChild(mk('div', 'nt-ms', msg));
    var ta = mk('textarea'); ta.value = ed.t; ta.placeholder = ed.ty === 'folder' ? 'Folder name' : (ed.ty === 'task' ? 'Task...' : 'Write here...'); ta.setAttribute('aria-label', 'Text'); ta.id = 'nt-edt'; ta.addEventListener('input', function () { ed.t = ta.value; }); d.appendChild(ta);
    var dt = mk('input'); dt.type = 'datetime-local'; dt.value = ed.w; dt.setAttribute('aria-label', 'Date and time'); dt.addEventListener('change', function () { ed.w = dt.value; }); d.appendChild(dt);
    var tg = mk('div', 'nt-tg'); var all0 = tagList(); ed.tg.forEach(function (t) { if (all0.indexOf(t) < 0) all0.push(t); });
    all0.forEach(function (t) { tg.appendChild(btn(ed.tg.indexOf(t) >= 0 ? 'on' : '', '#' + t, function () { var i = ed.tg.indexOf(t); if (i >= 0) ed.tg.splice(i, 1); else ed.tg.push(t); render(); })); }); d.appendChild(tg);
    var ni = mk('input', 'in'); ni.placeholder = 'New tag (press Enter)'; ni.setAttribute('aria-label', 'New tag'); ni.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var v = cleanTag(ni.value); if (v && ed.tg.indexOf(v) < 0) { ed.tg.push(v); render(); } } }); d.appendChild(ni);
    var bt = mk('textarea'); bt.value = ed.b; bt.placeholder = 'Details (optional)'; bt.style.minHeight = '56px'; bt.setAttribute('aria-label', 'Details'); bt.addEventListener('input', function () { ed.b = bt.value; }); d.appendChild(bt);
    ed.f.forEach(function (fl, i) { var r = mk('div', 'nt-fi'); r.appendChild(btn('nm', fl.n, function () { openFile(fl); })); r.appendChild(mk('span', 'nt-m', fl.s ? (fl.s > 1048576 ? (fl.s / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(fl.s / 1024)) + ' KB') : '')); r.appendChild(btn('nt-b g s', 'Remove', function () { if (!confirm('Remove this file from the note? It stays in your Dropbox.')) return; ed.f.splice(i, 1); render(); })); d.appendChild(r); });
    var inp = mk('input'); inp.type = 'file'; inp.multiple = true; inp.style.display = 'none'; inp.addEventListener('change', function () { if (inp.files && inp.files.length) attach(ed, inp.files); }); d.appendChild(inp);
    var act = mk('div', 'nt-act'); act.appendChild(btn('nt-b g', 'Attach file', function () { inp.click(); })); act.appendChild(mk('span', 'sp')); act.lastChild.style.flex = '1';
    act.appendChild(btn('nt-b g', 'Cancel', function () { ed = null; msg = ''; render(); }));
    act.appendChild(btn('nt-b', 'Save', saveEd)); d.appendChild(act);
    return d;
  }
  function saveEd() {
    var tags = ed.tg.slice(), txt = takeTags(tags, ed.t).trim(); if (!txt && !ed.f.length) { var e = document.getElementById('nt-edt'); if (e) e.focus(); return; }
    var it = items[ed.id] || { id: ed.id, p: ed.p, b: '', r: 0, d: 0, o: between(ed.p), x: 0, v3: 1 };
    it.ty = ed.ty; it.t = txt; it.b = ed.b; it.w = ed.w; it.r = ed.w ? 1 : 0; it.tg = tags; it.f = ed.f; if (it.ty !== 'task') it.d = it.d || 0; save(it); ed = null; msg = ''; render();
  }
  function filesPop(it) { pop = { k: 'files', id: it.id }; render(); }

  /* small panels: add menu, tags, color, files */
  function popView() {
    var d = mk('div', 'nt-sh');
    if (pop.k === 'tags') {
      d.appendChild(mk('h3', '', 'Tags for ' + sel.length + ' selected')); var tg = mk('div', 'nt-tg'), its = sel.map(function (id) { return items[id]; }).filter(Boolean);
      tagList().forEach(function (t) { var every = its.every(function (x) { return (x.tg || []).indexOf(t) >= 0; }); tg.appendChild(btn(every ? 'on' : '', '#' + t, function () { its.forEach(function (x) { x.tg = x.tg || []; var i = x.tg.indexOf(t); if (every) { if (i >= 0) x.tg.splice(i, 1); } else if (i < 0) x.tg.push(t); save(x); }); render(); })); }); d.appendChild(tg);
      var ni = mk('input', 'in'); ni.placeholder = 'New tag (press Enter)'; ni.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var v = cleanTag(ni.value); if (v) { its.forEach(function (x) { x.tg = x.tg || []; if (x.tg.indexOf(v) < 0) x.tg.push(v); save(x); }); render(); } } }); d.appendChild(ni);
    } else if (pop.k === 'color') {
      d.appendChild(mk('h3', '', 'Color')); var cl = mk('div', 'nt-cl'); COLORS.forEach(function (c) { var b = mk('button'); b.type = 'button'; b.setAttribute('aria-label', c ? 'Color ' + c : 'No color'); b.style.background = c || 'transparent'; if (!c) b.textContent = '\u00D7'; b.addEventListener('click', function () { sel.forEach(function (id) { var x = items[id]; if (x) { x.c = c; save(x); } }); pop = null; render(); }); cl.appendChild(b); }); d.appendChild(cl);
    } else if (pop.k === 'files') {
      var it = items[pop.id]; d.appendChild(mk('h3', '', 'Files')); if (msg) d.appendChild(mk('div', 'nt-ms', msg));
      ((it && it.f) || []).forEach(function (fl) { var r = mk('div', 'nt-fi'); r.appendChild(btn('nm', fl.n, function () { openFile(fl); })); r.appendChild(mk('span', 'nt-m', fl.s ? (fl.s > 1048576 ? (fl.s / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(fl.s / 1024)) + ' KB') : '')); d.appendChild(r); });
    }
    var a = mk('div', 'nt-act'); a.appendChild(btn('nt-b g', 'Close', function () { pop = null; render(); })); d.appendChild(a); return d;
  }
  function mvView() {
    var d = mk('div', 'nt-mv'); d.appendChild(mk('h3', '', 'Select move target')); d.firstChild.style.cssText = 'margin:0 0 8px;font-size:13px;color:var(--teal,#0b625b);text-transform:uppercase';
    var top = mk('div'); top.style.cssText = 'display:flex;align-items:center;gap:8px'; var pl = []; var c = items[mv.cur]; while (c) { pl.unshift(c.t || 'Untitled'); c = c.p && items[c.p]; }
    var cr = mk('span', '', 'Root' + (pl.length ? ' > ' + pl.join(' > ') : '')); cr.style.cssText = 'flex:1;color:var(--teal,#0b625b);font-size:14px'; top.appendChild(cr);
    top.appendChild(btn('nt-b g s', 'Back', function () { var cc = items[mv.cur]; mv.cur = cc ? (cc.p || '') : ''; render(); })); d.appendChild(top);
    var box = mk('div'); box.style.cssText = 'max-height:40vh;overflow:auto'; var n = 0;
    kids(mv.cur, false).filter(function (x) { return x.ty === 'folder' && sel.indexOf(x.id) < 0; }).forEach(function (f) { n++; var r = mk('div', 'row'); r.appendChild(svg('folder', 'nr-ic')); r.appendChild(mk('span', '', f.t || 'Untitled')); r.appendChild(btn('nt-b g s', 'Open', function () { mv.cur = f.id; render(); })); box.appendChild(r); });
    if (!n) box.appendChild(mk('div', 'nt-em', 'No folders here.')); d.appendChild(box);
    var a = mk('div', 'nt-act'); a.appendChild(btn('nt-b g', 'Cancel', function () { mv = null; render(); }));
    a.appendChild(btn('nt-b', 'Move Here', function () {
      var bad = sel.some(function (id) { var c2 = items[mv.cur]; while (c2) { if (c2.id === id) return true; c2 = c2.p && items[c2.p]; } return false; });
      if (bad) { alert('You cannot move a folder into itself.'); return; }
      sel.forEach(function (id) { var x = items[id]; if (x) { x.p = mv.cur; x.o = between(mv.cur); save(x); } }); var dest = mv.cur; mv = null; sel = []; go('home', dest);
    })); d.appendChild(a); return d;
  }

  /* graph */
  function graph() {
    var ov = mk('div', 'nt-gv'), hide = filt.hide, NS = 'http://www.w3.org/2000/svg';
    var tb = mk('div', 'nt-gt'); tb.appendChild(mk('b', '', 'GRAPH VIEW')); tb.appendChild(mk('span', 'nt-m', 'Hide Tasks:'));
    var sl = mk('select'); ['None', 'Completed', 'Open', 'All'].forEach(function (o) { var op = mk('option', '', o); op.value = o; if (o === hide) op.selected = true; sl.appendChild(op); }); tb.appendChild(sl);
    tb.appendChild(btn('', '\u21BB', function () { build(true); for (var q = 0; q < 250; q++) step(); fitView(); }, 'Refresh')); tb.appendChild(btn('cl', 'Close', function () { cancelAnimationFrame(raf); ov.remove(); }));
    ov.appendChild(tb); var sv = document.createElementNS(NS, 'svg'); ov.appendChild(sv); document.body.appendChild(ov);
    var nodes = [], edges = [], idx = {}, raf = 0, tx = 0, ty = 0, sc = 1, alpha = 1, W = ov.clientWidth || 390, H = ov.clientHeight || 700;
    function build(fresh) {
      filt.hide = sl.value; var L = live().filter(function (x) { return !(x.ty === 'task' && (filt.hide === 'All' || (filt.hide === 'Completed' && x.d) || (filt.hide === 'Open' && !x.d))); });
      var old = idx; idx = {}; nodes = []; edges = [];
      function add(id, label, kind, p) { var o = !fresh && old[id], n = o || { x: W / 2 + (Math.random() - .5) * 200, y: H / 2 + (Math.random() - .5) * 200, vx: 0, vy: 0 }; n.id = id; n.label = label; n.kind = kind; n.p = p; idx[id] = n; nodes.push(n); }
      add('', 'Home', 'root', null);
      var ids = {}; L.forEach(function (x) { ids[x.id] = 1; });
      L.forEach(function (x) { add(x.id, title(x), x.ty, x.p); });
      nodes.forEach(function (n) { if (n.p != null && idx[n.p]) edges.push([idx[n.p], n]); else if (n.id && n.p != null && !idx[n.p]) edges.push([idx[''], n]); });
      alpha = 1; draw(true);
    }
    function R(n) { return n.kind === 'root' ? 22 : n.kind === 'folder' ? 15 : 6; }
    function draw(rebuild) {
      if (rebuild) { sv.textContent = ''; var g = document.createElementNS(NS, 'g'); g.id = 'gg'; sv.appendChild(g);
        edges.forEach(function (e) { var l = document.createElementNS(NS, 'line'); l.setAttribute('stroke', 'rgba(127,127,127,.6)'); l.setAttribute('stroke-width', '1.5'); e.l = l; g.appendChild(l); });
        nodes.forEach(function (n) { var gr = document.createElementNS(NS, 'g'); gr.style.cursor = 'pointer'; var c = document.createElementNS(NS, 'circle'); c.setAttribute('r', R(n)); c.setAttribute('fill', n.kind === 'root' || n.kind === 'folder' ? '#0ea5e9' : n.kind === 'task' ? '#f59e0b' : '#10b981'); gr.appendChild(c);
          var t = document.createElementNS(NS, 'text'); t.setAttribute('x', R(n) + 5); t.setAttribute('y', 4); t.setAttribute('font-size', '12'); t.setAttribute('fill', 'currentColor'); t.textContent = n.label.length > 26 ? n.label.slice(0, 25) + '\u2026' : n.label; gr.appendChild(t); n.g = gr; g.appendChild(gr);
          var sx = 0, sy = 0, mvd = 0, dragging = false;
          gr.addEventListener('pointerdown', function (e) { e.stopPropagation(); dragging = true; mvd = 0; sx = e.clientX; sy = e.clientY; gr.setPointerCapture(e.pointerId); alpha = Math.max(alpha, .3); });
          gr.addEventListener('pointermove', function (e) { if (!dragging) return; mvd += Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy); n.x += (e.clientX - sx) / sc; n.y += (e.clientY - sy) / sc; n.vx = n.vy = 0; n.fx = 1; sx = e.clientX; sy = e.clientY; });
          gr.addEventListener('pointerup', function () { dragging = false; n.fx = 0; if (mvd < 8) { cancelAnimationFrame(raf); ov.remove(); if (n.kind === 'root') go('home'); else if (n.kind === 'folder') go('home', n.id); else { var it = items[n.id]; st.hl = n.id; go('home', it ? it.p || '' : ''); setTimeout(function () { st.hl = ''; }, 3000); } } });
        });
      }
      var gg = sv.querySelector('#gg'); if (gg) gg.setAttribute('transform', 'translate(' + tx + ',' + ty + ') scale(' + sc + ')');
      edges.forEach(function (e) { if (!e.l) return; e.l.setAttribute('x1', e[0].x); e.l.setAttribute('y1', e[0].y); e.l.setAttribute('x2', e[1].x); e.l.setAttribute('y2', e[1].y); });
      nodes.forEach(function (n) { if (n.g) n.g.setAttribute('transform', 'translate(' + n.x + ',' + n.y + ')'); });
    }
    function step() {
      for (var i = 0; i < nodes.length; i++) { var a = nodes[i]; for (var j = i + 1; j < nodes.length; j++) { var b = nodes[j], dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy + 40, f = 5200 / d2, d = Math.sqrt(d2); a.vx += dx / d * f; a.vy += dy / d * f; b.vx -= dx / d * f; b.vy -= dy / d * f; } }
      edges.forEach(function (e) { var a = e[0], b = e[1], dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) + .01, f = (d - 95) * .02; a.vx += dx / d * f; a.vy += dy / d * f; b.vx -= dx / d * f; b.vy -= dy / d * f; });
      nodes.forEach(function (n) { n.vx += (W / 2 - n.x) * .002; n.vy += (H / 2 + 20 - n.y) * .002; if (!n.fx) { n.x += n.vx * alpha; n.y += n.vy * alpha; } n.vx *= .8; n.vy *= .8; });
      alpha *= .985; if (alpha < .02) alpha = .02;
    }
    sl.addEventListener('change', function () { build(false); for (var q = 0; q < 60; q++) step(); fitView(); });
    var pan = false, px = 0, py = 0;
    sv.addEventListener('pointerdown', function (e) { pan = true; px = e.clientX; py = e.clientY; sv.setPointerCapture(e.pointerId); });
    sv.addEventListener('pointermove', function (e) { if (!pan) return; tx += e.clientX - px; ty += e.clientY - py; px = e.clientX; py = e.clientY; });
    sv.addEventListener('pointerup', function () { pan = false; });
    function fitView() { if (!nodes.length) return; var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; nodes.forEach(function (n) { x0 = Math.min(x0, n.x - 10); x1 = Math.max(x1, n.x + 150); y0 = Math.min(y0, n.y - 20); y1 = Math.max(y1, n.y + 20); }); sc = Math.min(1, (W - 24) / (x1 - x0), (H - 110) / (y1 - y0)); tx = (W - (x1 - x0) * sc) / 2 - x0 * sc; ty = 60 + (H - 60 - (y1 - y0) * sc) / 2 - y0 * sc; }
    sl.removeEventListener; build(true); for (var k = 0; k < 250; k++) step(); fitView();
    (function loop() { if (!ov.isConnected) return; if (alpha > .021) step(); draw(false); raf = requestAnimationFrame(loop); })();
  }

  function render() {
    load(); css(); blobs.length = 0; var y = window.pageYOffset;
    app.textContent = '';
    var v = st.v, view = v === 'tasks' ? tasksView() : v === 'search' ? searchView() : v === 'set' ? setView() : v === 'tags' ? tagsView() : v === 'trash' ? trashView() : homeView();
    app.appendChild(view);
    if (!ed && !mv) app.appendChild(bar());
    if (!ed && !mv && !pop && (v === 'home' || v === 'tasks')) {
      var fab = btn('nt-fab', '+', function () { pop = pop; var m = document.querySelector('.nt-menu'); if (m) { m.remove(); return; } var mn = mk('div', 'nt-menu'); [['folder', 'Folder'], ['note', 'Note'], ['task', 'Task']].forEach(function (k) { mn.appendChild(btn('', k[1], function () { mn.remove(); openEd(null, k[0]); })); }); app.appendChild(mn); }, 'Add'); app.appendChild(fab);
    }
    if (ed) app.appendChild(edView()); else if (pop) app.appendChild(popView()); else if (mv) app.appendChild(mvView());
    if (ed && ed.isNew && !ed.fo) { ed.fo = 1; var t = document.getElementById('nt-edt'); if (t) setTimeout(function () { t.focus(); }, 30); }
    window.scrollTo(0, y);
  }
  function boot() {
    seed(); load(); fromHash(); render();
    window.addEventListener('popstate', function () { fromHash(); sel = []; render(); });
    window.addEventListener('hashchange', function () { fromHash(); render(); });
    function busy() { var a = document.activeElement; return a && a.matches && a.matches('input,textarea,select'); }
    setInterval(function () { if (!ed && !mv && !pop && !sel.length && document.visibilityState === 'visible' && !busy() && !document.querySelector('.nt-gv')) render(); }, 30000);
    var tries = 0, t = setInterval(function () {
      var G = window.GermanSync;
      if (G && G.register) { clearInterval(t); G.register({ id: 'notes', prefix: PFX, strategy: 'newest' }); try { G.on(function () { if (!ed && !mv && !pop && !busy() && !document.querySelector('.nt-gv')) render(); }); G.syncNow(); } catch (e) {} }
      else if (++tries > 100) clearInterval(t);
    }, 150);
  }
  boot();
})();
