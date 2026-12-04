/* Notes: a tree of items (Checklist, Note, Call note, Page) with date + reminder and Dropbox attachments.
   Items live in this browser (one localStorage key each) and sync through the existing Dropbox sign-in (GermanSync).
   Files go to the same Dropbox app folder, never to GitHub. Works offline for everything except new uploads and files not opened before. */
(function () {
  'use strict';
  var app = document.getElementById('app'); if (!app) return;
  var PFX = 'jarvis-notes.item.', KUI = 'jarvis-notes.ui', KINIT = 'jarvis-notes.init.v1';
  var DBX_KEY = 'h10czia4kzs8g54', KD = 'german-dbx.v1', MEDIA = 'german-media-v1';
  var TYPES = { checklist: { n: 'Checklist', c: '#0b8f84' }, note: { n: 'Note', c: '#3b82f6' }, call: { n: 'Call', c: '#d97706' }, page: { n: 'Page', c: '#8b5cf6' }, task: { n: 'Task', c: '#64748b' } };
  var PICK = ['checklist', 'note', 'call', 'page'];
  var filter = 'all', showArch = false, items = {}, st = { view: 'tree', id: '' }, sheet = null, msg = '', blobs = [];

  function now() { return Date.now(); }
  function uid() { return now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function jget(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function load() {
    items = {};
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k.indexOf(PFX) === 0) { var v = jget(k, null); if (v && v.id) items[v.id] = v; } }
  }
  function save(it) { it.u = now(); items[it.id] = it; try { localStorage.setItem(PFX + it.id, JSON.stringify(it)); } catch (e) { msg = 'Not saved: this browser is out of space.'; } }
  function mk(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function btn(cls, txt, fn, label) { var b = mk('button', cls, txt); b.type = 'button'; if (label) b.setAttribute('aria-label', label); b.addEventListener('click', fn); return b; }
  function kids(id, arch) { return Object.keys(items).map(function (k) { return items[k]; }).filter(function (x) { return x.p === id && (!!x.x) === !!arch; }).sort(function (a, b) { return (a.o || 0) - (b.o || 0) || a.id.localeCompare(b.id); }); }
  function fmt(w) { if (!w) return ''; var d = new Date(w); if (isNaN(d)) return ''; var t = new Date(), same = d.toDateString() === t.toDateString(); var h = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); return (same ? 'Today' : d.toLocaleDateString([], { day: 'numeric', month: 'short' })) + ' ' + h; }
  function due(it) { return it.w && !it.d && !it.x && new Date(it.w).getTime() <= now(); }
  function ui() { return jget(KUI, {}); }
  function setUi(o) { try { localStorage.setItem(KUI, JSON.stringify(o)); } catch (e) {} }

  /* first run: three sections (fixed ids so two devices merge instead of duplicating) */
  function seed() {
    if (localStorage.getItem(KINIT)) return;
    [['sec-personal', 'Personal'], ['sec-work', 'Work'], ['sec-projects', 'Projects']].forEach(function (s, i) { if (!localStorage.getItem(PFX + s[0])) save({ id: s[0], p: '', ty: 'page', t: s[1], b: '', w: '', r: 0, f: [], d: 0, o: i, x: 0 }); });
    try { localStorage.setItem(KINIT, '1'); } catch (e) {}
  }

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
            return r.json().then(function (j) { var cur = items[it.id] || it; cur.f = (cur.f || []).concat([{ n: f.name, p: j.path_display || path, s: f.size, t: f.type || '' }]); save(cur); msg = ''; });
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
    s.textContent = '.nt{max-width:720px;margin:0 auto;padding:12px 14px 140px;color:var(--ink,#1c1917);font-family:inherit}.nt *{box-sizing:border-box}' +
      '.nt-h{display:flex;align-items:center;gap:10px;margin:6px 0 10px}.nt-h h2{flex:1;margin:0;font-size:22px}' +
      '.nt-ic{width:42px;height:42px;border-radius:50%;border:1px solid var(--hairline,#ddd);background:transparent;color:inherit;font-size:18px;position:relative;cursor:pointer}.nt-pill{border:1px solid var(--hairline,#ddd);background:transparent;color:inherit;border-radius:999px;padding:8px 14px;font-size:14px;position:relative;cursor:pointer}.nt-pill i{position:absolute;top:-6px;right:-4px;min-width:18px;height:18px;border-radius:9px;background:#ef4444;color:#fff;font:700 11px/18px sans-serif;text-align:center;font-style:normal}.nt-ic i{position:absolute;top:4px;right:4px;min-width:16px;height:16px;border-radius:8px;background:#ef4444;color:#fff;font:700 10px/16px sans-serif;text-align:center;font-style:normal}' +
      '.nt-fl{display:flex;gap:8px;overflow-x:auto;margin:0 0 12px;padding-bottom:4px}.nt-fl button{flex:none;border:1px solid var(--hairline,#ddd);background:transparent;color:inherit;border-radius:999px;padding:7px 14px;font-size:14px;cursor:pointer}.nt-fl button.on{background:var(--teal,#0b625b);border-color:var(--teal,#0b625b);color:#fff}' +
      '.nt-row{display:flex;align-items:center;gap:8px;padding:10px 4px;border-bottom:1px solid var(--hairline,#e5e5e5);min-height:48px}.nt-row.dn .nt-t{text-decoration:line-through;opacity:.55}' +
      '.nt-ch{width:26px;height:30px;border:0;background:transparent;color:var(--ink-3,#888);font-size:14px;cursor:pointer;flex:none}.nt-bl{width:10px;height:10px;border-radius:50%;flex:none;margin:0 2px}' +
      '.nt-t{flex:1;min-width:0;text-align:left;border:0;background:transparent;color:inherit;font:inherit;font-size:16px;padding:6px 0;cursor:pointer;overflow-wrap:anywhere}' +
      '.nt-tag{font-size:11px;font-weight:700;border-radius:6px;padding:2px 7px;color:#fff;flex:none}.nt-m{font-size:12px;color:var(--ink-3,#777);flex:none;white-space:nowrap}.nt-m.od{color:#ef4444;font-weight:700}' +
      '.nt-in{margin-left:22px}.nt-ck{width:24px;height:24px;flex:none;accent-color:var(--teal,#0b625b)}' +
      '.nt-bc{display:flex;flex-wrap:wrap;gap:6px;font-size:13px;color:var(--ink-3,#777);margin:2px 0 8px}.nt-bc button{border:0;background:transparent;color:var(--teal,#0b8f84);font:inherit;cursor:pointer;padding:2px}' +
      '.nt-ti{width:100%;border:0;border-bottom:1px solid var(--hairline,#ddd);background:transparent;color:inherit;font:700 22px/1.3 inherit;padding:6px 0;margin:4px 0 10px}' +
      '.nt-card{border:1px solid var(--hairline,#e0e0e0);border-radius:14px;padding:12px;margin:10px 0}.nt-card h4{margin:0 0 8px;font-size:13px;color:var(--ink-3,#777);text-transform:uppercase;letter-spacing:.04em}' +
      '.nt-card input[type=datetime-local],.nt-card select,.nt-card textarea{width:100%;border:1px solid var(--hairline,#ddd);border-radius:10px;background:transparent;color:inherit;font:inherit;padding:10px;font-size:16px}.nt-card textarea{min-height:110px;resize:vertical}' +
      '.nt-lb{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:15px}' +
      '.nt-b{border:1px solid var(--teal,#0b625b);background:var(--teal,#0b625b);color:#fff;border-radius:12px;padding:10px 16px;font-size:15px;cursor:pointer}.nt-b.g{background:transparent;color:var(--teal,#0b8f84)}.nt-b.r{background:transparent;border-color:#ef4444;color:#ef4444}' +
      '.nt-fab{position:fixed;right:18px;bottom:92px;width:56px;height:56px;border-radius:50%;border:0;background:var(--teal,#0b625b);color:#fff;font-size:30px;box-shadow:0 4px 14px rgba(0,0,0,.3);z-index:30;cursor:pointer}' +
      '.nt-sh{position:fixed;left:0;right:0;bottom:0;z-index:60;background:var(--paper,#fff);color:var(--ink,#1c1917);border-top:1px solid var(--hairline,#ddd);border-radius:18px 18px 0 0;padding:16px 14px 90px;box-shadow:0 -8px 30px rgba(0,0,0,.25);max-width:720px;margin:0 auto}' +
      '.nt-ty{display:flex;gap:8px;margin:8px 0}.nt-ty button{flex:1;border:2px solid var(--hairline,#ddd);background:transparent;color:inherit;border-radius:12px;padding:10px 4px;font-size:14px;cursor:pointer}.nt-ty button.on{border-color:var(--teal,#0b625b);font-weight:700}' +
      '.nt-ms{margin:8px 0;padding:10px 12px;border-radius:10px;background:var(--teal-soft,#e6f4f1);color:var(--ink,#1c1917);font-size:14px}.nt-em{color:var(--ink-3,#777);padding:18px 4px;font-size:15px}' +
      '.nt-fi{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--hairline,#eee)}.nt-fi button.nm{flex:1;text-align:left;border:0;background:transparent;color:var(--teal,#0b8f84);font:inherit;cursor:pointer;overflow-wrap:anywhere}';
    document.head.appendChild(s);
  }
  function crumbs(it) { var a = [], c = it; while (c && c.p && items[c.p]) { c = items[c.p]; a.unshift(c); } return a; }
  function go(view, id) { st = { view: view, id: id || '' }; sheet = null; try { history.pushState(null, '', location.pathname + (view === 'tree' ? '' : '#' + view + (id ? '=' + id : ''))); } catch (e) {} render(); window.scrollTo(0, 0); }
  function fromHash() { var h = (location.hash || '').slice(1), m = /^(item|rem)(?:=(.+))?$/.exec(h); st = m ? { view: m[1], id: m[2] || '' } : { view: 'tree', id: '' }; if (st.view === 'item' && !items[st.id]) st = { view: 'tree', id: '' }; }
  function dueCount() { return Object.keys(items).filter(function (k) { return due(items[k]); }).length; }

  function header(title, back) {
    var h = mk('div', 'nt-h');
    if (back) h.appendChild(btn('nt-ic', '\u2190', back, 'Back'));
    h.appendChild(mk('h2', '', title));
    var bell = btn('nt-pill', 'Reminders', function () { go('rem'); }, 'Reminders'); var n = dueCount(); if (n) bell.appendChild(mk('i', '', String(n))); h.appendChild(bell);
    return h;
  }
  function row(it, depth, host, parentCk) {
    var ks = kids(it.id, false), ui0 = ui(), open = !(ui0.c && ui0.c[it.id]);
    var r = mk('div', 'nt-row' + (it.d ? ' dn' : '')); if (depth) r.style.marginLeft = (depth * 18) + 'px';
    if (it.ty === 'task' || parentCk) {
      var cb = mk('input', 'nt-ck'); cb.type = 'checkbox'; cb.checked = !!it.d; cb.setAttribute('aria-label', 'Done'); cb.addEventListener('change', function () { it.d = cb.checked ? 1 : 0; save(it); render(); }); r.appendChild(cb);
    } else {
      if (ks.length) r.appendChild(btn('nt-ch', open ? '\u25BE' : '\u25B8', function () { var u = ui(); u.c = u.c || {}; if (open) u.c[it.id] = 1; else delete u.c[it.id]; setUi(u); render(); }, open ? 'Collapse' : 'Expand')); else r.appendChild(mk('span', 'nt-ch'));
      var dot = mk('span', 'nt-bl'); dot.style.background = (TYPES[it.ty] || TYPES.note).c; r.appendChild(dot);
    }
    r.appendChild(btn('nt-t', it.t || 'Untitled', function () { go('item', it.id); }));
    if (it.ty !== 'task' && !parentCk) { var tg = mk('span', 'nt-tag', (TYPES[it.ty] || TYPES.note).n); tg.style.background = (TYPES[it.ty] || TYPES.note).c; r.appendChild(tg); }
    if (it.w) r.appendChild(mk('span', 'nt-m' + (due(it) ? ' od' : ''), 'Due ' + fmt(it.w)));
    if (it.f && it.f.length) r.appendChild(mk('span', 'nt-m', 'Files ' + it.f.length));
    host.appendChild(r);
    if (ks.length && open) ks.forEach(function (k) { row(k, depth + 1, host, it.ty === 'checklist'); });
  }
  function matches(it) { if (filter === 'all') return true; var m = { tasks: ['checklist', 'task'], calls: ['call'], notes: ['note'], pages: ['page'] }[filter]; return m.indexOf(it.ty) >= 0; }
  function treeView() {
    var w = mk('div', 'nt'); w.appendChild(header('Notes'));
    var fl = mk('div', 'nt-fl'); [['all', 'All'], ['tasks', 'Tasks'], ['calls', 'Calls'], ['notes', 'Notes'], ['pages', 'Pages']].forEach(function (f) { var b = btn(filter === f[0] ? 'on' : '', f[1], function () { filter = f[0]; render(); }); fl.appendChild(b); }); w.appendChild(fl);
    if (msg) w.appendChild(mk('div', 'nt-ms', msg));
    var box = mk('div');
    if (filter === 'all') kids('', false).forEach(function (k) { row(k, 0, box, false); });
    else Object.keys(items).map(function (k) { return items[k]; }).filter(function (x) { return !x.x && matches(x); }).sort(function (a, b) { return (a.w || 'z').localeCompare(b.w || 'z'); }).forEach(function (x) { row(x, 0, box, false); });
    if (!box.firstChild) box.appendChild(mk('div', 'nt-em', 'Nothing here yet. Tap + to add.'));
    w.appendChild(box);
    var arch = kids('', true).concat(Object.keys(items).map(function (k) { return items[k]; }).filter(function (x) { return x.x; }));
    if (arch.length) { w.appendChild(btn('nt-b g', showArch ? 'Hide archived (' + arch.length + ')' : 'Show archived (' + arch.length + ')', function () { showArch = !showArch; render(); })); if (showArch) arch.forEach(function (x) { var r = mk('div', 'nt-row'); r.appendChild(mk('span', 'nt-t', x.t || 'Untitled')); r.appendChild(btn('nt-b g', 'Restore', function () { x.x = 0; save(x); render(); })); w.appendChild(r); }); }
    return w;
  }
  function itemView(it) {
    var w = mk('div', 'nt'); var par = it.p && items[it.p];
    w.appendChild(header(TYPES[it.ty] ? TYPES[it.ty].n : 'Item', function () { if (par) go('item', par.id); else go('tree'); }));
    var bc = mk('div', 'nt-bc'); bc.appendChild(btn('', 'Notes', function () { go('tree'); })); crumbs(it).forEach(function (c) { bc.appendChild(mk('span', '', '>')); bc.appendChild(btn('', c.t || 'Untitled', function () { go('item', c.id); })); }); w.appendChild(bc);
    if (msg) w.appendChild(mk('div', 'nt-ms', msg));
    var ti = mk('input', 'nt-ti'); ti.value = it.t || ''; ti.placeholder = 'Title'; ti.setAttribute('aria-label', 'Title'); ti.addEventListener('change', function () { it.t = ti.value.trim(); save(it); }); w.appendChild(ti);
    var c1 = mk('div', 'nt-card'); c1.appendChild(mk('h4', '', 'Type and time'));
    var sel = mk('select'); sel.setAttribute('aria-label', 'Type'); PICK.concat(['task']).forEach(function (k) { var o = mk('option', '', TYPES[k].n); o.value = k; if (it.ty === k) o.selected = true; sel.appendChild(o); }); sel.addEventListener('change', function () { it.ty = sel.value; save(it); render(); }); c1.appendChild(sel);
    var dt = mk('input'); dt.type = 'datetime-local'; dt.style.marginTop = '8px'; dt.value = it.w || ''; dt.setAttribute('aria-label', 'Date and time'); dt.addEventListener('change', function () { it.w = dt.value; save(it); render(); }); c1.appendChild(dt);
    var lb = mk('label', 'nt-lb'); var rc = mk('input'); rc.type = 'checkbox'; rc.className = 'nt-ck'; rc.checked = !!it.r; rc.addEventListener('change', function () { it.r = rc.checked ? 1 : 0; save(it); }); lb.appendChild(rc); lb.appendChild(mk('span', '', 'Show in the Reminders list')); c1.appendChild(lb);
    if (it.w) c1.appendChild(btn('nt-b g', 'Clear date', function () { it.w = ''; save(it); render(); }));
    w.appendChild(c1);
    if (it.ty !== 'task') {
      var c2 = mk('div', 'nt-card'); c2.appendChild(mk('h4', '', it.ty === 'call' ? 'Call notes' : 'Text')); var ta = mk('textarea'); ta.value = it.b || ''; ta.setAttribute('aria-label', 'Text'); ta.addEventListener('change', function () { it.b = ta.value; save(it); }); c2.appendChild(ta); w.appendChild(c2);
    }
    var c3 = mk('div', 'nt-card'); c3.appendChild(mk('h4', '', 'Files (saved in your Dropbox)'));
    (it.f || []).forEach(function (fl, i) { var r = mk('div', 'nt-fi'); r.appendChild(btn('nm', fl.n, function () { openFile(fl); })); r.appendChild(mk('span', 'nt-m', fl.s ? (fl.s > 1048576 ? (fl.s / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(fl.s / 1024)) + ' KB') : '')); r.appendChild(btn('nt-b g', 'Remove', function () { if (!confirm('Remove this file from the note? It stays in your Dropbox.')) return; it.f.splice(i, 1); save(it); render(); })); c3.appendChild(r); });
    var inp = mk('input'); inp.type = 'file'; inp.multiple = true; inp.style.display = 'none'; inp.addEventListener('change', function () { if (inp.files && inp.files.length) attach(it, inp.files); });
    c3.appendChild(inp); var ab = btn('nt-b', 'Attach file', function () { inp.click(); }); ab.style.marginTop = '8px'; c3.appendChild(ab); w.appendChild(c3);
    var ks = kids(it.id, false);
    var c4 = mk('div', 'nt-card'); c4.appendChild(mk('h4', '', it.ty === 'checklist' ? 'Tasks' : 'Inside'));
    ks.forEach(function (k) { row(k, 0, c4, it.ty === 'checklist'); }); if (!ks.length) c4.appendChild(mk('div', 'nt-em', 'Nothing inside yet.')); w.appendChild(c4);
    var ar = mk('div'); ar.style.cssText = 'display:flex;gap:10px;margin-top:10px';
    ar.appendChild(btn('nt-b r', 'Archive', function () { if (!confirm('Archive this item and everything inside? You can restore it from Archived.')) return; arch(it, 1); go(par ? 'item' : 'tree', par ? par.id : ''); })); w.appendChild(ar);
    w.appendChild(btn('nt-fab', '+', function () { openSheet(it.id); }, 'Add inside this item'));
    return w;
  }
  function arch(it, v) { it.x = v; save(it); kids(it.id, false).forEach(function (k) { arch(k, v); }); kids(it.id, true).forEach(function (k) { if (v) { k.x = 1; save(k); } }); }
  function remView() {
    var w = mk('div', 'nt'); w.appendChild(header('Reminders', function () { go('tree'); }));
    var all = Object.keys(items).map(function (k) { return items[k]; }).filter(function (x) { return x.w && !x.d && !x.x; }).sort(function (a, b) { return a.w.localeCompare(b.w); });
    if (!all.length) w.appendChild(mk('div', 'nt-em', 'No reminders. Add a date and time to any item.'));
    all.forEach(function (x) { row(x, 0, w, false); });
    w.appendChild(mk('div', 'nt-em', 'Reminders show here and as a red number on the Reminders button while the app is open. They do not pop up when the site is closed.'));
    return w;
  }
  function openSheet(pid) { sheet = { pid: pid, ty: (items[pid] && items[pid].ty === 'checklist') ? 'task' : 'note', w: '', t: '' }; render(); }
  function sheetView() {
    var s = sheet, par = s.pid && items[s.pid], d = mk('div', 'nt-sh'); d.setAttribute('role', 'dialog');
    d.appendChild(mk('b', '', 'New item' + (par ? ' in ' + (par.t || 'Untitled') : '')));
    if (!(par && par.ty === 'checklist')) { var ty = mk('div', 'nt-ty'); PICK.forEach(function (k) { ty.appendChild(btn(s.ty === k ? 'on' : '', TYPES[k].n, function () { s.t = ti.value; s.ty = k; render(); })); }); d.appendChild(ty); }
    var dt = mk('input'); dt.type = 'datetime-local'; dt.value = s.w; dt.setAttribute('aria-label', 'Date and time (optional)'); dt.style.cssText = 'width:100%;border:1px solid var(--hairline,#ddd);border-radius:10px;background:transparent;color:inherit;font:inherit;padding:10px;font-size:16px;margin-bottom:8px'; dt.addEventListener('change', function () { s.w = dt.value; }); d.appendChild(dt);
    var ti = mk('input'); ti.value = s.t; ti.placeholder = 'Write here...'; ti.setAttribute('aria-label', 'Title'); ti.style.cssText = dt.style.cssText; d.appendChild(ti);
    var go2 = function () { var t = ti.value.trim(); if (!t) { ti.focus(); return; } var sib = kids(s.pid, false); save({ id: uid(), p: s.pid, ty: s.ty, t: t, b: '', w: dt.value || '', r: dt.value ? 1 : 0, f: [], d: 0, o: sib.length ? (sib[sib.length - 1].o || 0) + 1 : 0, x: 0 }); sheet = null; render(); };
    ti.addEventListener('keydown', function (e) { if (e.key === 'Enter') go2(); });
    var r = mk('div'); r.style.cssText = 'display:flex;gap:10px'; r.appendChild(btn('nt-b', 'Add', go2)); r.appendChild(btn('nt-b g', 'Cancel', function () { sheet = null; render(); })); d.appendChild(r);
    setTimeout(function () { try { ti.focus(); } catch (e) {} }, 30);
    return d;
  }
  var keep = null;
  function render() {
    load(); css(); blobs.length = 0;
    var y = window.pageYOffset;
    app.textContent = '';
    var it = st.view === 'item' ? items[st.id] : null;
    var v = st.view === 'rem' ? remView() : (it ? itemView(it) : treeView());
    app.appendChild(v);
    if (!it && st.view !== 'rem') v.appendChild(btn('nt-fab', '+', function () { openSheet(''); }, 'Add'));
    if (sheet) app.appendChild(sheetView());
    window.scrollTo(0, y);
  }
  function boot() {
    seed(); fromHash(); render();
    window.addEventListener('popstate', function () { fromHash(); sheet = null; render(); });
    window.addEventListener('hashchange', function () { fromHash(); render(); });
    setInterval(function () { if (!sheet && document.visibilityState === 'visible' && !document.activeElement.matches('input,textarea,select')) render(); }, 30000);
    var tries = 0, t = setInterval(function () {
      var G = window.GermanSync;
      if (G && G.register) { clearInterval(t); G.register({ id: 'notes', prefix: PFX, strategy: 'newest' }); try { G.on(function () { if (!sheet && !document.activeElement.matches('input,textarea,select')) { var before = Object.keys(items).length; load(); render(); } }); G.syncNow(); } catch (e) {} }
      else if (++tries > 100) clearInterval(t);
    }, 150);
  }
  boot();
})();
