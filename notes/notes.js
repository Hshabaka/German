/* Notes (V3, Hossam's design): folders, notes and tasks in one tree. Tap the text to open, tap the right strip to select.
   Bottom bar: Home, Tasks, Graph, Search, Setting (only inside Notes). Tags, colors, move, search with path, graph view.
   Files go to Dropbox (same app folder and sign-in as progress sync), never to GitHub. Items live in this browser and sync through GermanSync.
   Delete only hides: items go to Deleted items (Setting) and can be restored. */
(function () {
  'use strict';
  var app = document.getElementById('app'); if (!app) return;
  var PFX = 'jarvis-notes.item.', KUI = 'jarvis-notes.ui', KINIT = 'jarvis-notes.init.v1', REG = 'meta-tags';
  var DBX_KEY = 'h10czia4kzs8g54', KD = 'german-dbx.v1', MEDIA = 'german-media-v1';
  var COLORS = ['', '#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16', '#10b981', '#14b8a6', '#06b6d4', '#0ea5e9', '#3b82f6', '#6366f1', '#8b5cf6', '#d946ef', '#ec4899', '#f43f5e', '#92400e', '#6b7280'];
  var items = {}, st = { v: 'home', id: '' }, msg = '', blobs = [], sel = [], ed = null, mv = null, pop = null, filt = { tf: 'all', group: 1, tag: '', sf: 'all', q: '', hide: 'None' }, setBar = false, trashCf = '', lastHome = '', cur = '', sv = 0;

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
  function overdue(it) { return it.du && it.w && !it.d && new Date(it.w).getTime() <= now(); }
  /* Filter + Group view (display only). Own key; notes data is never written. */
  var vall = jget('jarvis-notes.view', {}), vpan = ''; if (!vall.h) vall.h = {}; if (!vall.s) vall.s = {};
  function V() { return st.v === 'search' ? vall.s : vall.h; }
  function vSave() { try { localStorage.setItem('jarvis-notes.view', JSON.stringify(vall)); } catch (e) {} }
  function vCount() { return ['type', 'stat', 'date', 'tag', 'fl', 'fu'].filter(function (k) { return V()[k]; }).length; }
  var VGRP = { type: 'Type', stat: 'Status', date: 'Date', tag: 'Tag', folder: 'Folder' };
  function dayStart(t) { var d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
  function dBucket(x) { if (!x.w) return 'No date'; var t = new Date(x.w).getTime(); if (isNaN(t)) return 'No date'; var t0 = dayStart(now()), d0 = dayStart(t); if (d0 < t0) return 'Earlier'; if (d0 === t0) return 'Today'; if (d0 < t0 + 7 * 864e5) return 'This week'; return 'Later'; }
  function vPass(x) {
    if (V().type && x.ty !== V().type) return false;
    if (V().stat === 'active' && !(x.ty === 'task' && !x.d)) return false;
    if (V().stat === 'done' && !(x.ty === 'task' && x.d)) return false;
    if (V().stat === 'overdue' && !overdue(x)) return false;
    if (V().date === 'has' && !x.w) return false; if (V().date === 'none' && x.w) return false;
    if (V().date === 'today' && dBucket(x) !== 'Today') return false; if (V().date === 'week' && ['Today', 'This week'].indexOf(dBucket(x)) < 0) return false;
    if (V().tag === '__none' ? (x.tg || []).length : (V().tag && (x.tg || []).indexOf(V().tag) < 0)) return false;
    if (V().fl && !(x.f || []).length) return false; if (V().fu && !(x.fu || []).length) return false;
    return true;
  }
  function vDesc(id, out) { kids(id, false).forEach(function (k) { out.push(k); vDesc(k.id, out); }); return out; }
  function vKeys(x) {
    var g = V().grp;
    if (g === 'type') return [x.ty === 'folder' ? 'Folders' : x.ty === 'task' ? 'Tasks' : 'Notes'];
    if (g === 'stat') return [x.ty === 'task' ? (x.d ? 'Completed' : (overdue(x) ? 'Overdue' : 'Active')) : 'Notes and folders'];
    if (g === 'date') return [dBucket(x)];
    if (g === 'tag') return (x.tg || []).length ? x.tg.map(function (t) { return '#' + t; }) : ['No tag'];
    if (g === 'folder') { var pr = x.p && items[x.p]; return [pr ? title(pr) : 'Root']; }
    return [''];
  }
  var VORD = { type: ['Folders', 'Notes', 'Tasks'], stat: ['Overdue', 'Active', 'Completed', 'Notes and folders'], date: ['Today', 'This week', 'Later', 'Earlier', 'No date'] };
  function vList(host, L, pth) {
    if (!L.length) { host.appendChild(mk('div', 'nt-em', vCount() ? 'Nothing matches the filter.' : 'Nothing here yet.')); return; }
    if (!V().grp) { var l0 = mk('div', 'nt-ls l-' + lay()); L.forEach(function (x) { row(x, l0, pth ? { path: 1 } : {}); }); host.appendChild(l0); return; }
    var g = {}; L.forEach(function (x) { vKeys(x).forEach(function (k) { (g[k] = g[k] || []).push(x); }); });
    var ord = (VORD[V().grp] || []).filter(function (k) { return g[k]; }), rest = Object.keys(g).filter(function (k) { return ord.indexOf(k) < 0; }).sort(function (a, b) { return a === 'No tag' ? 1 : b === 'No tag' ? -1 : a.localeCompare(b); });
    ord.concat(rest).forEach(function (k) { host.appendChild(mk('div', 'nt-gh', k + ' (' + g[k].length + ')')); var ls = mk('div', 'nt-ls l-' + lay()); g[k].forEach(function (x) { row(x, ls, pth ? { path: 1 } : {}); }); host.appendChild(ls); });
  }
  var vtab = 'g';
  function vCtl() {
    var wr = mk('div', 'nt-vc'), n = vCount(), ph = !isDk();
    var tg = function (k) { return function () { vpan = vpan === k ? '' : k; render(); }; };
    if (ph) wr.appendChild(btn(n || V().grp || vpan ? 'on' : '', 'Filter' + (n || V().grp ? ' (' + (n + (V().grp ? 1 : 0)) + ')' : ''), tg('p'), 'Filter'));
    else {
      wr.appendChild(btn(V().grp || vpan === 'g' ? 'on' : '', 'Group' + (V().grp ? ': ' + VGRP[V().grp] : ''), tg('g'), 'Group'));
      wr.appendChild(btn(n || vpan === 'f' ? 'on' : '', 'Filter' + (n ? ' (' + n + ')' : ''), tg('f'), 'Filter'));
    }
    if (vpan) {
      var pn = mk('div', 'nt-vp'); pn.addEventListener('click', function (e) { e.stopPropagation(); });
      var sel2 = function (lab, key, opts) { var l = mk('label', '', lab), s2 = mk('select'); s2.setAttribute('aria-label', lab); opts.forEach(function (o) { var op = mk('option', '', o[1]); op.value = o[0]; if ((V()[key] || '') === o[0]) op.selected = true; s2.appendChild(op); }); s2.addEventListener('change', function () { V()[key] = s2.value; vSave(); render(); }); l.appendChild(s2); pn.appendChild(l); };
      var which = ph ? vtab : vpan;
      if (ph) { var tb = mk('div', 'nt-vt'); [['g', 'Group'], ['f', 'Filter']].forEach(function (t) { tb.appendChild(btn(vtab === t[0] ? 'on' : '', t[1], function () { vtab = t[0]; render(); })); }); pn.appendChild(tb); }
      if (which === 'f') {
        sel2('Type', 'type', [['', 'All'], ['folder', 'Folders'], ['note', 'Notes'], ['task', 'Tasks']]);
        sel2('Status', 'stat', [['', 'All'], ['active', 'Active'], ['done', 'Completed'], ['overdue', 'Overdue']]);
        sel2('Date', 'date', [['', 'Any'], ['has', 'Has date'], ['none', 'No date'], ['today', 'Today'], ['week', 'This week']]);
        sel2('Tag', 'tag', [['', 'All'], ['__none', 'No tag']].concat(tagList().map(function (t) { return [t, '#' + t]; })));
        sel2('Files', 'fl', [['', 'Any'], ['1', 'Has files']]); sel2('Follow-ups', 'fu', [['', 'Any'], ['1', 'Has follow-ups']]);
        pn.appendChild(btn('', 'Clear filter', function () { ['type', 'stat', 'date', 'tag', 'fl', 'fu'].forEach(function (k) { delete V()[k]; }); vSave(); render(); }));
      } else {
        sel2('Group by', 'grp', [['', 'None'], ['type', 'Type'], ['stat', 'Status'], ['date', 'Date'], ['tag', 'Tag']].concat(st.v === 'search' ? [['folder', 'Folder']] : []));
      }
      pn.appendChild(btn('', 'Done', function () { vpan = ''; render(); })); wr.appendChild(pn);
    }
    return wr;
  }
  if (!window.__ntVO) { window.__ntVO = 1; document.addEventListener('click', function (e) { var t = e.target; if (vpan && !(t.closest && t.closest('.nt-vc'))) { vpan = ''; render(); return; } var m = document.querySelector('.nt-menu'); if (m && !(t.closest && t.closest('.nt-menu,.nt-fab'))) m.remove(); }); }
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
  function openFile(fl, dl) {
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
      var w = dl ? null : window.open(u, '_blank'); if (!w) { var a = document.createElement('a'); a.href = u; a.download = fl.n; a.click(); }
      render();
    }).catch(function () { msg = 'Cannot open ' + fl.n + ' now. A file opens offline only if you opened it once before.'; render(); });
  }

  /* ---------- views ---------- */
  function css() {
    if (document.getElementById('nt-css')) return;
    var s = mk('style'); s.id = 'nt-css';
    s.textContent = '.nt{max-width:760px;margin:0 auto;padding:10px 12px 220px;color:var(--ink,#1c1917);font-family:inherit}.nt *{box-sizing:border-box}' +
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
      '.nt-bar{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(var(--sbh,60px)/.8);z-index:40;display:flex;justify-content:space-around;width:calc(100vw/.8);box-sizing:border-box;padding:10px 0 4px;background:var(--paper,#fff);border-top:1px solid var(--hairline,#d3d3d0)}.nt-bar button{flex:none;display:flex;align-items:center;justify-content:center;width:50px;height:50px;padding:0;border:1px solid var(--hairline,#ccc);border-radius:50%;background:var(--chipbg,rgba(127,127,127,.15));color:var(--chipfg,inherit);box-shadow:0 1px 4px rgba(0,0,0,.12);cursor:pointer}.nt-bar button svg{width:30px;height:30px}.nt-bar button.on{border-color:var(--teal,#0b625b);color:var(--teal,#0b625b)}.nt-bar button:disabled{opacity:.4}' +
      '@media(min-width:900px){.nt-mp .nt-bc{min-height:56px;box-sizing:border-box;align-items:flex-start}.nt-bc .nt-vc>.nt-menu{position:absolute;left:0;right:auto;bottom:auto;top:calc(100% + 6px)}}' +
      '.nt-bc{position:relative}.nt-bc .nt-vc{margin-left:auto;display:flex;gap:6px;align-items:center;position:relative}.nt-bc .nt-vc>button{height:32px;padding:0 12px;border-radius:999px;border:1px solid var(--hairline,#ccc);background:var(--chipbg,rgba(127,127,127,.15));color:var(--chipfg,inherit);font:inherit;font-size:13px;font-weight:600;box-shadow:0 1px 4px rgba(0,0,0,.12);cursor:pointer}.nt-bc .nt-vc>button.on{border-color:var(--teal,#0b625b)}.nt-vp{position:absolute;top:calc(100% + 6px);right:0;z-index:60;min-width:250px;max-width:calc(100vw - 24px);background:var(--paper,#fff);color:var(--ink,inherit);border:1px solid var(--hairline,#ccc);border-radius:12px;box-shadow:0 6px 24px rgba(0,0,0,.3);padding:10px;display:flex;flex-direction:column;gap:8px}.nt-vp label{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:14px}.nt-vp select{min-width:120px;font:inherit;font-size:14px;padding:6px 8px;border-radius:8px;border:1px solid var(--hairline,#ccc);background:transparent;color:inherit}.nt-vp button{border:1px solid var(--hairline,#ccc);background:transparent;color:inherit;font:inherit;font-size:14px;padding:8px;border-radius:8px;cursor:pointer}' +
      '.nt-menu{position:fixed;z-index:42;background:var(--paper,#fff);border:1px solid var(--hairline,#ccc);border-radius:12px;box-shadow:0 6px 24px rgba(0,0,0,.3);padding:6px;display:flex;flex-direction:column;gap:4px}.nt-menu button{border:0;background:transparent;color:inherit;font:inherit;font-size:16px;padding:10px 20px;text-align:left;cursor:pointer;border-radius:8px}.nt-menu button:hover{background:rgba(127,127,127,.15)}' +
      '.nt-sh{position:fixed;left:0;right:0;bottom:0;top:auto;z-index:90;background:var(--paper,#fff);color:var(--ink,#1c1917);border-top:1px solid var(--hairline,#ddd);border-radius:18px 18px 0 0;padding:16px 14px 24px;box-shadow:0 -8px 30px rgba(0,0,0,.3);max-width:760px;margin:0 auto;max-height:88vh;overflow:auto}.nt-sh h3{margin:0 0 10px;font-size:15px;color:var(--teal,#0b625b);text-transform:uppercase;letter-spacing:.04em}' +
      '.nt-sh textarea,.nt-sh input[type=datetime-local],.nt-sh input.in{width:100%;border:1px solid var(--hairline,#ddd);border-radius:10px;background:transparent;color:inherit;font:inherit;padding:10px;font-size:16px;margin-bottom:8px}.nt-sh textarea{min-height:90px;resize:vertical}' +
      '.nt-seg{display:flex;gap:6px;margin-bottom:8px}.nt-seg button{flex:1;border:2px solid var(--hairline,#ccc);background:transparent;color:inherit;border-radius:10px;padding:9px;font:inherit;cursor:pointer}.nt-seg button.on{border-color:var(--teal,#0b625b);font-weight:700}' +
      '.nt-tg{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}.nt-tg button{border:1px solid var(--hairline,#ccc);background:transparent;color:inherit;border-radius:999px;padding:6px 12px;font:inherit;font-size:14px;cursor:pointer}.nt-tg button.on{background:var(--teal,#0b625b);border-color:var(--teal,#0b625b);color:#fff}' +
      '.nt-b{border:1px solid var(--teal,#0b625b);background:var(--teal,#0b625b);color:#fff;border-radius:10px;padding:9px 16px;font:inherit;font-size:15px;cursor:pointer}.nt-b.g{background:transparent;color:var(--teal,#0b8f84)}.nt-b.r{background:transparent;border-color:#ef4444;color:#ef4444}.nt-b.s{padding:6px 10px;font-size:13px}.nt-act{display:flex;gap:8px;justify-content:flex-end;margin-top:10px}' +
      '.nt-fi{display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid var(--hairline,#eee)}.nt-fi button.nm{flex:1;text-align:left;border:0;background:transparent;color:var(--teal,#0b8f84);font:inherit;cursor:pointer;overflow-wrap:anywhere}.nt-m{font-size:12px;color:var(--ink-3,#777)}' +
      '.nt-cl{display:flex;gap:10px;flex-wrap:wrap;margin:8px 0}.nt-cl button{width:38px;height:38px;border-radius:50%;border:2px solid var(--hairline,#bbb);cursor:pointer}' +
      '.nt-mv{position:fixed;right:10px;bottom:90px;z-index:95;width:min(340px,calc(100vw - 20px));background:var(--paper,#fff);color:var(--ink,#1c1917);border:1px solid var(--teal,#0b625b);border-radius:14px;padding:14px;box-shadow:0 8px 30px rgba(0,0,0,.35)}.nt-mv .row{display:flex;align-items:center;gap:8px;border:1px solid var(--hairline,#ddd);border-radius:8px;padding:9px 10px;margin:6px 0}.nt-mv .row span{flex:1}' +
      '@media(max-width:899px){.nt-menu,.nt-mv,.nt-sh,.nt-bc .nt-vp{position:fixed;left:50%;top:50%;right:auto;bottom:auto;transform:translate(-50%,-50%);width:min(384px,calc((100vw - 24px)/.8));max-width:none;box-sizing:border-box;max-height:calc((100vh - 100px)/.8);overflow:auto;border:1px solid var(--hairline,#ccc);border-radius:16px;box-shadow:0 10px 40px rgba(0,0,0,.35);z-index:96}.nt-menu button{font-size:18px;padding:12px 22px}.nt-bc .nt-vp label,.nt-bc .nt-vp select,.nt-bc .nt-vp button,.nt-mv,.nt-sh{font-size:16px}.nt-bc .nt-vp select{padding:8px 10px}.nt-bc .nt-vp button{padding:10px}.nt-mv .row{padding:11px 12px}.nt-sh h3{font-size:17px}.nt-tg button{font-size:16px;padding:7px 14px}.nt-cl button{width:42px;height:42px}.nt-bc .nt-vc>button{height:46px;padding:0 20px;font-size:16px}.nt-bc .nt-vc>button.nt-fab{width:46px;padding:0;font-size:24px}.nt-vt{display:flex;gap:6px}.nt-vt button{flex:1}.nt-vt button.on{border-color:var(--teal,#0b625b);color:var(--teal,#0b625b);font-weight:700}}' +
      '.nt-gv{position:fixed;inset:0;z-index:100;background:var(--paper,#EEF0E9);background-image:radial-gradient(rgba(127,127,127,.35) 1px,transparent 1px);background-size:22px 22px;color:var(--ink,#1c1917)}.nt-gv svg{position:absolute;inset:0;width:100%;height:100%;touch-action:none}.nt-gt{position:absolute;left:0;right:0;top:0;display:flex;gap:8px;align-items:center;padding:10px 12px;z-index:2;background:var(--paper,#EEF0E9);border-bottom:1px solid var(--hairline,#ccc)}.nt-gt b{flex:1 1 auto;white-space:nowrap;letter-spacing:.04em;color:var(--teal,#0b625b);font-size:13px}.nt-gt span{white-space:nowrap;font-size:12px}.nt-gt select,.nt-gt button{border:1px solid var(--hairline,#ccc);background:transparent;color:inherit;border-radius:8px;padding:6px 8px;font:inherit;font-size:13px;cursor:pointer}.nt-gt .cl{background:var(--teal,#0b625b);border-color:var(--teal,#0b625b);color:#fff}';
    s.textContent += '.nt svg *{stroke-linecap:round;stroke-linejoin:round}.nt-bar svg,.nt-dlg svg,.nt-pp svg,.nt-mv svg{stroke-linecap:round;stroke-linejoin:round}' +
      '.nt-cl button{flex:none;min-width:38px;min-height:38px;aspect-ratio:1/1;padding:0;border-radius:50%}' +
      '.nt.l-tiles,.nt.l-cards{max-width:1040px}.nt-ls.l-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:start}.nt-ls.l-cards{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;align-items:start}.nt-ls .nr{margin:0}.nt-ls .nw>.nk{margin:6px 0 0 14px}.nt-ls .nk .nr{margin:0 0 6px}' +
      '.nt-ls.l-list .nr-b{display:none}.nt-ls.l-list .nr{min-height:40px}.nt-ls.l-list .nr-m{padding:7px 12px}.nt-ls.l-cards .nr{min-height:78px}.nt-ls.l-cards .nr-m{padding:14px}.nt-ls.l-cards .nr-t{font-size:17px}.nt-ls.l-tiles .nr-t{font-size:15px}' +
      '@media(min-width:700px){.nt-ls.l-tiles{grid-template-columns:repeat(3,minmax(0,1fr))}.nt-ls.l-cards{grid-template-columns:repeat(2,minmax(0,1fr))}.nt{padding-top:14px}}' +
      '.nr-tg{width:38px;flex:none;border:0;background:transparent;color:var(--ink-3,#777);cursor:pointer;display:flex;align-items:center;justify-content:center}.nr-tg svg{width:18px;height:18px;transition:transform .15s}.nr-tg.cl svg{transform:rotate(-90deg)}.nr-tg b{font-size:12px;margin-right:2px;font-weight:600}' +
      '.nr-m{user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}.nr.dt,.nt-bc button.dt{outline:2px dashed var(--teal,#0b625b);background:var(--teal-soft,#dcefea)}.nr.dg{opacity:.4}.nt-gh2{position:fixed;z-index:300;pointer-events:none;padding:8px 14px;border-radius:10px;background:var(--teal,#0b625b);color:#fff;font-size:14px;max-width:70vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-shadow:0 6px 20px rgba(0,0,0,.35)}' +
      '.nt-ov{position:fixed;inset:0;z-index:90;background:rgba(0,0,0,.35)}.nt-ov.s{z-index:95;background:rgba(0,0,0,.25)}' +
      '.nt-dlg{position:absolute;left:10px;right:10px;top:10px;max-height:calc(100% - 20px);overflow:auto;background:var(--paper,#fff);color:var(--ink,#1c1917);border:1px solid var(--hairline,#ddd);border-radius:16px;padding:14px;box-shadow:0 10px 40px rgba(0,0,0,.35);max-width:780px;margin:0 auto}' +
      '.nt-dh{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}.nt-dh h3{margin:0;font-size:16px;color:var(--ink,#1c1917);text-transform:none;letter-spacing:0}.nt-x{width:34px;height:34px;flex:none;border-radius:50%;border:1px solid var(--hairline,#ccc);background:transparent;color:inherit;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}.nt-x svg{width:16px;height:16px}' +
      '.nt-dlg .nt-seg button{display:flex;align-items:center;justify-content:center;gap:6px;border:0;background:rgba(127,127,127,.14);font-size:14px;padding:9px 6px}.nt-dlg .nt-seg{background:rgba(127,127,127,.14);border-radius:12px;padding:3px;gap:3px}.nt-dlg .nt-seg button{background:transparent;border-radius:9px}.nt-dlg .nt-seg button.on{background:var(--teal,#0b625b);color:#fff}.nt-seg svg{width:16px;height:16px}' +
      '.nt-cols{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;margin-top:10px}.nt-lb{font-size:11px;letter-spacing:.06em;color:var(--ink-3,#777);text-transform:uppercase;margin:4px 2px 0}.nt-cols .dd{display:none}' +
      '.nt-dlg textarea,.nt-dlg input.in,.nt-dlg input[type=datetime-local],.nt-pp textarea,.nt-pp input[type=datetime-local],.nt-pp input.in{width:100%;border:1px solid var(--hairline,#ddd);border-radius:10px;background:transparent;color:inherit;font:inherit;padding:10px;font-size:16px;margin:0}.nt-dlg textarea,.nt-pp textarea{min-height:44px;resize:none;overflow:hidden;max-height:55vh}.nt-dlg textarea.big{min-height:44px}' +
      '.nt-dr{display:flex;gap:8px;align-items:center}.nt-dr input{flex:1;min-width:0}.nt-ts{display:flex;border-radius:10px;overflow:hidden;border:1px solid var(--hairline,#ccc);flex:none}.nt-ts button{border:0;background:transparent;color:inherit;padding:10px 14px;font:inherit;font-size:14px;cursor:pointer}.nt-ts button.on{background:var(--teal,#0b625b);color:#fff}' +
      '.nt-ib{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.nt-ib button{display:flex;align-items:center;justify-content:center;gap:6px;border:1px solid var(--hairline,#ccc);background:transparent;color:inherit;border-radius:10px;padding:9px 6px;font:inherit;font-size:14px;cursor:pointer}.nt-ib svg{width:17px;height:17px}.nt-ib i{font-style:normal;font-size:12px;padding:1px 7px;border-radius:6px;background:var(--teal-soft,#dcefea);color:var(--teal,#0b625b)}.nt-ib .dot{width:16px;height:16px;border-radius:50%;flex:none;border:1px solid var(--hairline,#bbb)}' +
      '.nt-fl{display:flex;flex-direction:column;gap:6px}.nt-fu{position:relative;border-left:2px solid var(--hairline,#ccc);padding:2px 34px 4px 10px;cursor:pointer}.nt-fu small{display:block;font-size:12px;color:var(--ink-3,#777)}.nt-fu div.t{font-size:15px;white-space:pre-wrap;overflow-wrap:anywhere}.nt-fu .fx{position:absolute;right:0;top:0;width:30px;height:30px;border:0;background:transparent;color:var(--ink-3,#777);cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center}.nt-fu .fx svg{width:14px;height:14px}' +
      '.nt-fc{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}.nt-fc span{font-size:12px;border-radius:6px;padding:2px 8px;background:var(--teal-soft,#dcefea);color:var(--teal,#0b625b)}' +
      '.nt-fa{display:flex;gap:8px;align-items:flex-end;margin-top:8px}.nt-fa textarea{flex:1;min-width:0}.nt-fa button{flex:none;width:44px;height:44px;border-radius:10px;border:1px solid var(--hairline,#ccc);background:transparent;color:inherit;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0}.nt-fa button.p{background:var(--teal,#0b625b);border-color:var(--teal,#0b625b);color:#fff}.nt-fa svg{width:19px;height:19px}' +
      '.nt-pp{position:absolute;left:50%;top:90px;transform:translateX(-50%);width:min(380px,calc(100% - 20px));max-height:calc(100% - 110px);overflow:auto;background:var(--paper,#fff);color:var(--ink,#1c1917);border:1px solid var(--hairline,#ddd);border-radius:14px;padding:14px;box-shadow:0 10px 40px rgba(0,0,0,.4)}' +
      '.nt-fr{display:flex;align-items:center;gap:6px;padding:8px 0;border-bottom:1px solid var(--hairline,#eee)}.nt-fr .nm{flex:1;min-width:0;overflow-wrap:anywhere;font-size:15px}.nt-fr .nm small{display:block;color:var(--ink-3,#777);font-size:12px}.nt-fr button{width:32px;height:32px;border:0;background:transparent;color:var(--teal,#0b625b);cursor:pointer;padding:0;display:flex;align-items:center;justify-content:center;border-radius:8px}.nt-fr button svg{width:18px;height:18px}.nt-fr button.d{color:#ef4444}.nt-fr button.sure{width:auto;padding:0 8px;background:#ef4444;color:#fff;font-size:12px}' +
      '@media(min-width:800px){.nt-dlg{top:50px;max-height:calc(100% - 100px);padding:18px 20px}.nt-cols{grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:20px;align-items:start}.nt-cols .dd{display:block}.nt-cols>*{grid-column:1}.nt-cols>.a-f{grid-column:2;grid-row:1 / span 8}.nt-fl{max-height:300px;overflow:auto}}' +
      '.nr-cp span,.nr-cp button{white-space:nowrap}.nt-ls.l-tiles .nr-t,.nt-ls.l-cards .nr-t{display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}.nt-ls.l-tiles .nr-s{width:30px}.nt-gt{gap:6px!important;padding:8px 10px!important}.nt-gt b{min-width:0;overflow:hidden;text-overflow:ellipsis;font-size:12px!important}.nt-gt select,.nt-gt button{padding:5px 7px!important}.nt-tr .nr-m{cursor:default}.nt-tr .q{font-size:13px;color:#ef4444;margin-right:4px}';
    s.textContent += '.nr-m{touch-action:pan-y!important}.nr.cr{border-color:var(--teal,#0b625b);background:var(--teal-soft,#dcefea);box-shadow:0 0 0 1px var(--teal,#0b625b)}' +
      '.nt-sm .st{font-size:11px;letter-spacing:.06em;color:var(--ink-3,#777);text-transform:uppercase;margin:10px 0 4px}.nt-sm .dd2{font-size:13px;color:var(--ink-3,#777)}.nt-sm .ln{padding:6px 0;border-bottom:1px solid var(--hairline,#eee)}.nt-sm .ln .t{font-size:15px;overflow-wrap:anywhere;white-space:pre-wrap}.nt-sm .ln.in{margin-left:14px}.nt-sm .od{color:#ef4444;font-weight:700}' +
      '@media(min-width:900px){' +
      '.nt-top{display:flex;align-items:center;gap:12px;margin:-44px 0 0;position:relative;z-index:72;padding:0 14px;height:44px;pointer-events:none}.nt-top>*{pointer-events:auto}@media(min-width:900px){.nt-sg{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px;margin-top:12px;max-width:900px}.nt-sc{display:flex;flex-direction:column;gap:4px;text-align:left;padding:16px;border:1px solid var(--hairline,#d4d4d4);border-radius:12px;background:rgba(127,127,127,.07);color:inherit;font:inherit;cursor:pointer}.nt-sc b{font-size:16px}.nt-sc span{font-size:14px;color:var(--ink-3,#777)}.nt-sc small{font-size:12px;color:var(--teal,#0b625b)}.nt-sc:hover{border-color:var(--teal,#0b625b)}}@media(min-width:900px){.nt-dk.two{grid-template-columns:var(--wl,240px) 8px minmax(280px,1fr)}.nt-dk.two .nt-mp .nt>:not(.nt-bc){max-width:820px}.nt-mp .nt .nt-si{max-width:560px}}@media(min-width:900px){.nt-pp{top:50%!important;left:50%!important;transform:translate(-50%,-50%)!important;max-height:calc(100% - 80px)!important}.nt-dlg{top:50%!important;transform:translateY(-50%)!important;max-height:calc(100% - 80px)!important}.nt-mv{top:50%!important;left:50%!important;right:auto!important;bottom:auto!important;transform:translate(-50%,-50%)!important;width:380px!important}}@media(min-width:900px){html,body,.nt-dk,.nt-lt,.nt-mp,.nt-rp,.nt-rp *,.nt-mp *,.nt-lt *,.nt-mv,.nt-mv *{scrollbar-width:none!important;-ms-overflow-style:none!important}html::-webkit-scrollbar,body::-webkit-scrollbar,.nt-dk *::-webkit-scrollbar,.nt-mv *::-webkit-scrollbar,.nt-mv::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}}.nt-top .nt-bar.dk{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:max-content;height:auto;align-items:center}.nt-top .nt-bar.dk button{height:auto;white-space:nowrap;flex:none}.nt-top .ttl{font-weight:700;font-size:17px;color:var(--ink,#1c1917)}' +
      '.nt-bar.dk{position:static;transform:none;width:auto;flex-direction:row;gap:6px;max-width:none;padding:0;border:0;background:transparent}.nt-bar.dk button{width:32px;height:32px}.nt-bar.dk button svg{width:15px;height:15px}' +
      '.nt-dk{display:grid;grid-template-columns:var(--wl,240px) 8px minmax(280px,1fr) 8px var(--wr,360px);height:calc(100vh - 150px);min-height:420px;margin:10px 14px 0}.nt-dk>.pn{overflow:auto;min-width:0;padding:4px 6px}' +
      '.nt-dv{cursor:col-resize;position:relative;touch-action:none}.nt-dv::after{content:"";position:absolute;left:3px;top:0;bottom:0;width:1px;background:var(--hairline,#ccc)}.nt-dv:hover,.nt-dv.on{background:var(--teal-soft,#dcefea)}' +
      '.nt-lt .lb{font-size:11px;letter-spacing:.06em;color:var(--ink-3,#777);text-transform:uppercase;padding:6px 8px}.nt-lt .it{display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:10px;cursor:pointer;border:0;background:transparent;color:inherit;width:100%;text-align:left;font:inherit;font-size:14px}.nt-lt .it .n{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.nt-lt .it i{font-style:normal;font-size:12px;color:var(--ink-3,#777)}.nt-lt .it svg{width:16px;height:16px;flex:none}.nt-lt .it.on{background:var(--teal-soft,#dcefea);color:var(--teal,#0b625b);font-weight:600}.nt-lt .it.dt{outline:2px dashed var(--teal,#0b625b)}' +
      '.nt-mp .nt{max-width:none!important;padding:0}.nt-mp .nt-ls.l-tiles{grid-template-columns:repeat(auto-fill,minmax(300px,1fr))}.nt-mp .nt-ls.l-cards{grid-template-columns:repeat(auto-fill,minmax(380px,1fr))}.nt-mp .nt-bc{align-items:center}.nt-lsw{display:flex;margin-left:auto;border-radius:10px;background:rgba(127,127,127,.14);padding:3px}.nt-lsw button{border:0;background:transparent;color:inherit;font:inherit;font-size:13px;padding:5px 12px;border-radius:8px;cursor:pointer}.nt-lsw button.on{background:var(--teal,#0b625b);color:#fff}' +
      '.nt-rp textarea,.nt-rp input.in,.nt-rp input[type=datetime-local]{width:100%;border:1px solid var(--hairline,#ddd);border-radius:10px;background:transparent;color:inherit;font:inherit;padding:10px;font-size:15px;margin:0}.nt-rp textarea{min-height:44px;resize:none;overflow:hidden;max-height:55vh}.nt-rp .nt-seg{display:none}' +
      '.nt-rp{padding:4px 10px!important}.nt-rp .nt-cols{grid-template-columns:minmax(0,1fr)}.nt-rp .nt-cols>.a-f{grid-column:1;grid-row:auto}.nt-rp .nt-fl{max-height:none}.nt-rp .nt-dh h3{font-size:17px;overflow-wrap:anywhere}' +
      '.nr-ck{appearance:none;-webkit-appearance:none;border-radius:50%;border:2px solid var(--teal,#0b625b);background:transparent;width:22px;height:22px;cursor:pointer;position:relative;margin:0}.nr-ck:checked{background:var(--teal,#0b625b)}.nr-ck:checked::after{content:"";position:absolute;left:6px;top:2px;width:5px;height:10px;border:solid #fff;border-width:0 2px 2px 0;transform:rotate(45deg)}' +
      '}';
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
    note: '<path d="M6 3h9l4 4v14H6z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 12h7M9 16h7" stroke="currentColor" stroke-width="2"/>',
    task: '<rect x="4" y="4" width="16" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 12l3 3 5-6" fill="none" stroke="currentColor" stroke-width="2"/>',
    x: '<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2"/>',
    clip: '<path d="M20 11l-8 8a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8" fill="none" stroke="currentColor" stroke-width="2"/>',
    plus: '<path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2"/>',
    eye: '<circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 16l5 5" stroke="currentColor" stroke-width="2"/>',
    dl: '<path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2"/>',
    chev: '<path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2"/>',
    folder: '<path d="M3 6h6l2 2h10v11H3z" fill="none" stroke="currentColor" stroke-width="2"/>'
  };
  function svg(name, cls) { var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); if (cls) s.setAttribute('class', cls); s.innerHTML = IC[name]; return s; }
  function ibtn(name, label, fn, on, dis) { var b = mk('button', on ? 'on' : ''); b.type = 'button'; b.setAttribute('aria-label', label); b.title = label; b.appendChild(svg(name)); b.addEventListener('click', fn); if (dis) b.disabled = true; return b; }

  function go(v, id) { msg = ''; commitInl(true); ed = null; cur = ''; st = { v: v, id: id || '' }; if (v === 'home') lastHome = id || ''; sel = []; pop = null; setBar = (v === 'set' || v === 'tags' || v === 'trash'); try { history.pushState(null, '', location.pathname + (v === 'home' && !id ? '' : '#' + v + (id ? '=' + encodeURIComponent(id) : ''))); } catch (e) {} render(); window.scrollTo(0, 0); }
  function fromHash() { var h = (location.hash || '').slice(1), m = /^(home|tasks|search|set|tags|trash)(?:=(.+))?$/.exec(h); st = m ? { v: m[1], id: m[2] ? decodeURIComponent(m[2]) : '' } : { v: 'home', id: '' }; if (st.v === 'home' && st.id && !items[st.id]) st.id = ''; if (st.v === 'home') lastHome = st.id; setBar = (st.v === 'set' || st.v === 'tags' || st.v === 'trash'); }
  function between(pid) { var sib = kids(pid, false); return sib.length ? (sib[sib.length - 1].o || 0) + 1 : 0; }
  function crumbs() {
    var bc = mk('div', 'nt-bc'), names = { tasks: 'Tasks', search: 'Search', set: 'Setting', tags: 'Tags', trash: 'Deleted items' };
    var rb = btn('', 'Root', function () { go('home'); }); rb.dataset.drop = ''; bc.appendChild(rb);
    if (st.v === 'home') { var a = [], c = items[st.id]; while (c) { a.unshift(c); c = c.p && items[c.p]; } a.forEach(function (x, i) { bc.appendChild(mk('span', '', '>')); if (i === a.length - 1) bc.appendChild(mk('b', '', title(x))); else { var cbn = btn('', title(x), function () { go('home', x.id); }); cbn.dataset.drop = x.id; bc.appendChild(cbn); } }); }
    else { bc.appendChild(mk('span', '', '>')); if (st.v === 'tags' || st.v === 'trash') { bc.appendChild(btn('', 'Setting', function () { go('set'); })); bc.appendChild(mk('span', '', '>')); } bc.appendChild(mk('b', '', names[st.v] || '')); }
    if (st.v === 'home' || st.v === 'search') bc.appendChild(vCtl()); else if (st.v === 'tasks') bc.appendChild(mk('div', 'nt-vc'));
    return bc;
  }
  function takeTags(tags, txt) {
    var f = [], t = txt.replace(/(^|\s)#([^\s#]+)/g, function (m, a, g) { g = cleanTag(g.replace(/[.,;:!?]+$/, '')); if (g) f.push(g); return a; });
    if (!f.length) return txt; f.forEach(function (g) { if (tags.indexOf(g) < 0) tags.push(g); }); return t.replace(/[ \t]+\n/g, '\n').replace(/\s+$/, '');
  }
  function isDk() { return window.innerWidth >= 900; }
  function lay() { var m = ''; try { m = (window.__snSet && window.__snSet.layMode && window.__snSet.layMode()) || localStorage.getItem('german-site.layout'); } catch (e) {} return m === 'list' || m === 'cards' || m === 'tiles' ? m : 'tiles'; }
  function colSet() { return jget('jarvis-notes.col', {}); }
  function toggleCol(id) { var c = colSet(); if (c[id]) delete c[id]; else c[id] = 1; try { localStorage.setItem('jarvis-notes.col', JSON.stringify(c)); } catch (e) {} render(); }
  function inside(id, tid) { var c = items[tid]; while (c) { if (c.id === id) return true; c = c.p && items[c.p]; } return false; }
  function dropOn(it, tid) {
    if (tid === it.id) return; if (tid && !items[tid]) return; if (it.p === tid) return;
    if (tid && inside(it.id, tid)) { msg = 'You cannot drop an item into something inside it.'; render(); return; }
    it.p = tid; it.o = between(tid); save(it); msg = ''; render();
  }
  var dragged = 0;
  function attachDrag(r, it, m) {
    var timer = 0, g = null, sx = 0, sy = 0, pid = -1, touch = false, hot = null, swiped = 0;
    function hit(x, y) { var e = document.elementFromPoint(x, y); if (!e || !e.closest) return null; var n = e.closest('.nr'); if (n) return n.dataset.id !== it.id ? n : null; return e.closest('[data-drop]'); }
    function begin(x, y) { g = mk('div', 'nt-gh2', title(it)); document.body.appendChild(g); r.classList.add('dg'); mvg(x, y); try { m.setPointerCapture(pid); } catch (e) {} }
    function mvg(x, y) { if (y < 70) window.scrollBy(0, -10); else if (y > window.innerHeight - 110 && !isDk()) window.scrollBy(0, 10); g.style.left = (x + 12) + 'px'; g.style.top = (y + 12) + 'px'; var h = hit(x, y); if (hot && hot !== h) hot.classList.remove('dt'); if (h && !(h.dataset.id && inside(it.id, h.dataset.id))) { h.classList.add('dt'); hot = h; } else hot = null; }
    function end(drop, x, y) {
      clearTimeout(timer); document.removeEventListener('touchmove', tm); if (!g) return; var h = drop ? hit(x, y) : null; g.remove(); g = null; r.classList.remove('dg'); if (hot) hot.classList.remove('dt'); hot = null; dragged = now();
      if (h) dropOn(it, h.dataset.drop != null ? h.dataset.drop : h.dataset.id);
    }
    function tm(e) { if (g) e.preventDefault(); }
    m.addEventListener('contextmenu', function (e) { if (timer || g) e.preventDefault(); });
    m.addEventListener('pointerdown', function (e) {
      if (e.button) return; swiped = 0; pid = e.pointerId; sx = e.clientX; sy = e.clientY; touch = e.pointerType !== 'mouse';
      
    });
    m.addEventListener('pointermove', function (e) {
      var dd = Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy);
      if (touch) { if (dd > 10 && timer) { clearTimeout(timer); timer = 0; document.removeEventListener('touchmove', tm); } var sdx = e.clientX - sx, sdy = e.clientY - sy; if (!swiped && sdx < -55 && Math.abs(sdy) < 35) { swiped = 1; dragged = now(); pop = { k: 'sum', id: it.id }; render(); } }
    });
    m.addEventListener('pointerup', function (e) { clearTimeout(timer); timer = 0; end(true, e.clientX, e.clientY); });
    m.addEventListener('pointercancel', function () { clearTimeout(timer); timer = 0; end(false); });
  }
  function row(it, host, o) {
    o = o || {};
    var on = sel.indexOf(it.id) >= 0, r = mk('div', 'nr' + (on ? ' sel' : '') + (it.d ? ' dn' : '') + (st.hl === it.id ? ' fl' : '') + (cur === it.id ? ' cr' : '')); r.dataset.id = it.id; if (it.c) r.style.borderLeftColor = it.c;
    var m = mk('div', 'nr-m'); m.setAttribute('role', 'button'); m.tabIndex = 0;
    if (it.ty === 'task') { var cb = mk('input', 'nr-ck'); cb.type = 'checkbox'; cb.checked = !!it.d; cb.setAttribute('aria-label', 'Done'); cb.addEventListener('click', function (e) { e.stopPropagation(); }); cb.addEventListener('change', function () { it.d = cb.checked ? 1 : 0; save(it); render(); }); cb.addEventListener('pointerdown', function (e) { e.stopPropagation(); }); m.appendChild(cb); }
    else m.appendChild(svg(it.ty === 'folder' ? 'folder' : 'note', 'nr-ic'));
    var b = mk('div'); b.style.cssText = 'min-width:0;flex:1';
    if (o.path) b.appendChild(mk('div', 'nr-p', path(it)));
    b.appendChild(mk('div', 'nr-t', it.t || 'Untitled'));
    if (it.b) b.appendChild(mk('div', 'nr-b', it.b));
    var cp = mk('div', 'nr-cp'); if (it.w) cp.appendChild(mk('span', overdue(it) ? 'od' : '', dfmt(it.w)));
    if (it.ty === 'folder') { var n = kids(it.id, false).length; cp.appendChild(mk('span', '', n + (n === 1 ? ' item' : ' items'))); }
    if (it.f && it.f.length) { var fb = mk('button', '', it.f.length + (it.f.length === 1 ? ' file' : ' files')); fb.type = 'button'; fb.addEventListener('click', function (e) { e.stopPropagation(); filesPop(it); }); fb.addEventListener('pointerdown', function (e) { e.stopPropagation(); }); cp.appendChild(fb); }
    if (it.fu && it.fu.length) cp.appendChild(mk('span', '', it.fu.length + (it.fu.length === 1 ? ' follow-up' : ' follow-ups')));
    (it.tg || []).forEach(function (t) { cp.appendChild(mk('span', 'tg', '#' + t)); });
    if (cp.firstChild) b.appendChild(cp); m.appendChild(b);
    m.addEventListener('click', function () { if (now() - dragged < 400) return; if (sel.length) { toggleSel(it.id); return; } if (it.ty === 'folder') go('home', it.id); else if (isDk() && (st.v === 'home' || st.v === 'tasks' || st.v === 'search')) selectCur(it.id); else openEd(it); });
    r.appendChild(m);
    if (o.tree) {
      attachDrag(r, it, m);
      var nk = it.ty === 'folder' ? 0 : kids(it.id, false).length;
      if (nk) { var cl = !!colSet()[it.id], tg = mk('button', 'nr-tg' + (cl ? ' cl' : '')); tg.type = 'button'; tg.setAttribute('aria-label', cl ? 'Expand' : 'Collapse'); tg.setAttribute('aria-expanded', cl ? 'false' : 'true'); tg.appendChild(mk('b', '', String(nk))); tg.appendChild(svg('chev')); tg.addEventListener('click', function (e) { e.stopPropagation(); toggleCol(it.id); }); r.appendChild(tg); }
    }
    var s = mk('button', 'nr-s'); s.type = 'button'; s.setAttribute('aria-label', 'Select'); s.addEventListener('click', function (e) { e.stopPropagation(); toggleSel(it.id); }); r.appendChild(s);
    host.appendChild(r);
  }
  function cell(it, host) {
    var w = mk('div', 'nw'); row(it, w, { tree: 1 });
    var ch = it.ty === 'folder' ? [] : kids(it.id, false);
    if (ch.length && !colSet()[it.id]) { var k = mk('div', 'nk'); ch.forEach(function (c) { cell(c, k); }); w.appendChild(k); }
    host.appendChild(w);
  }
  function toggleSel(id) { var i = sel.indexOf(id); if (i >= 0) sel.splice(i, 1); else sel.push(id); render(); }
  function bar() {
    var b = mk('div', 'nt-bar'); b.setAttribute('role', 'toolbar');
    if (sel.length) {
      b.appendChild(ibtn('edit', 'Edit', function () { var it = items[sel[0]]; if (it) openEd(it); }, false, sel.length !== 1));
      b.appendChild(ibtn('move', 'Move', function () { mv = { cur: '', fl: { n: 1, f: 1, t: 0 } }; render(); }));
      b.appendChild(ibtn('del', 'Delete', doDelete));
      b.appendChild(ibtn('tag', 'Tags', function () { pop = { k: 'tags' }; render(); }));
      b.appendChild(ibtn('color', 'Color', function () { pop = { k: 'color' }; render(); }));
    } else if (setBar) {
      b.appendChild(ibtn('back', 'Back', function () { go('home', lastHome && items[lastHome] && !items[lastHome].x ? lastHome : ''); }));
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
    var w = mk('div', 'nt l-' + lay()); w.appendChild(crumbs()); if (msg) w.appendChild(mk('div', 'nt-ms', msg));
    if (vCount() || V().grp) { vList(w, kids(st.id, false).filter(vPass), 0); return w; }
    var ks = kids(st.id, false), ls = mk('div', 'nt-ls l-' + lay()); ls.dataset.drop = st.id; ks.forEach(function (k) { cell(k, ls); }); w.appendChild(ls);
    if (!ks.length) w.appendChild(mk('div', 'nt-em', 'Nothing here yet. Tap + to add a folder, note or task.'));
    w.addEventListener('click', function (e) { if (sel.length && (e.target === w || e.target === ls)) { sel = []; render(); } });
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
      Object.keys(g).sort().forEach(function (t) { w.appendChild(mk('div', 'nt-gh', '#' + t + ' (' + g[t].length + ')')); var ls = mk('div', 'nt-ls l-' + lay()); g[t].forEach(function (x) { row(x, ls, { path: 1 }); }); w.appendChild(ls); });
      if (un.length) { w.appendChild(mk('div', 'nt-gh', 'Untagged Tasks (' + un.length + ')')); var lu = mk('div', 'nt-ls l-' + lay()); un.forEach(function (x) { row(x, lu, { path: 1 }); }); w.appendChild(lu); }
    } else { var l1 = mk('div', 'nt-ls l-' + lay()); L.forEach(function (x) { row(x, l1, { path: 1 }); }); w.appendChild(l1); }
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
    var out = mk('div', 'nt-out'); w.appendChild(out);
    function fill() {
      out.textContent = ''; var q = si.value.trim(); filt.q = si.value;
      if (!q) { out.appendChild(mk('div', 'nt-em', 'Type in the search bar above to search all notes and tasks.')); return; }
      var L = live().filter(function (x) { return (filt.sf === 'all' || (filt.sf === 'tasks' ? x.ty === 'task' : x.ty !== 'task')) && matchQ(x, q); });
      if (vCount() || V().grp) { L = L.filter(vPass); out.appendChild(mk('div', 'nt-m', L.length + ' result' + (L.length === 1 ? '' : 's'))); vList(out, L, 1); return; }
      out.appendChild(mk('div', 'nt-m', L.length + ' result' + (L.length === 1 ? '' : 's'))); var ls2 = mk('div', 'nt-ls l-' + lay()); L.forEach(function (x) { row(x, ls2, { path: 1 }); }); out.appendChild(ls2);
      if (!L.length) out.appendChild(mk('div', 'nt-em', 'Nothing found.'));
    }
    si.addEventListener('input', fill); fill(); return w;
  }
  function setView() {
    var w = mk('div', 'nt'); w.appendChild(crumbs());
    var vm = mk('div', 'nt-vm'); vm.appendChild(mk('div', 'nt-gh', 'View mode (Home, Tasks, Search)')); var vs = mk('div', 'nt-lsw'); ['tiles', 'list', 'cards'].forEach(function (m) { var b = btn(lay() === m ? 'on' : '', m.charAt(0).toUpperCase() + m.slice(1), function () { try { window.__snSet.setLay(m); } catch (e) {} render(); }); b.setAttribute('data-vm', m); vs.appendChild(b); }); vs.style.marginLeft = '0'; vs.style.display = 'inline-flex'; vm.appendChild(vs); w.appendChild(vm);
    if (!isDk()) { w.appendChild(mk('div', 'nt-em', 'Setting: use the bar below. Tags: add, rename, delete. Deleted: restore items, or delete them forever.')); return w; }
    var gd = mk('div', 'nt-sg'), nd = all().filter(function (x) { return x.x && !(items[x.p] && items[x.p].x); }).length;
    [['Tags', 'Add, rename or delete tags.', Object.keys(tagMap()).length + ' tags', 'tags'], ['Deleted', 'Restore items, or delete them forever.', nd + (nd === 1 ? ' item' : ' items'), 'trash']].forEach(function (c) {
      var k = mk('button', 'nt-sc'); k.type = 'button'; k.appendChild(mk('b', '', c[0])); k.appendChild(mk('span', '', c[1])); k.appendChild(mk('small', '', c[2])); k.addEventListener('click', function () { go(c[3]); }); gd.appendChild(k);
    }); w.appendChild(gd); return w;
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
  function purge(x) {
    var ids = [x.id]; (function walk(id) { all().forEach(function (k) { if (k.p === id) { ids.push(k.id); walk(k.id); } }); })(x.id);
    ids.forEach(function (id) { try { localStorage.removeItem(PFX + id); } catch (e) {} delete items[id]; });
  }
  function trashView() {
    var w = mk('div', 'nt nt-tr'); w.appendChild(crumbs());
    var L = all().filter(function (x) { return x.x && !(items[x.p] && items[x.p].x); });
    if (!L.length) w.appendChild(mk('div', 'nt-em', 'Nothing deleted.'));
    L.forEach(function (x) {
      var r = mk('div', 'nr'); r.style.alignItems = 'center'; r.style.flexWrap = 'wrap'; var m = mk('div', 'nr-m'); var b = mk('div'); b.appendChild(mk('div', 'nr-p', path(x))); b.appendChild(mk('div', 'nr-t', x.t || 'Untitled')); m.appendChild(b); r.appendChild(m);
      var a = mk('div'); a.style.cssText = 'padding:6px;display:flex;gap:6px;align-items:center;flex-wrap:wrap';
      if (trashCf === x.id) { a.appendChild(mk('span', 'q', 'Delete forever? This cannot be undone.')); a.appendChild(btn('nt-b r s', 'Yes, delete', function () { purge(x); trashCf = ''; render(); })); a.appendChild(btn('nt-b g s', 'Cancel', function () { trashCf = ''; render(); })); }
      else { a.appendChild(btn('nt-b g s', 'Restore', function () { var p = items[x.p]; if (p && p.x) x.p = ''; mark(x, 0); render(); })); a.appendChild(btn('nt-b r s', 'Delete forever', function () { trashCf = x.id; render(); })); }
      r.appendChild(a); w.appendChild(r);
    });
    return w;
  }

  /* editor (add and edit): approved design with Follow-ups */
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function nowLocal() { var d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fuFmt(w) {
    var d = new Date(w); if (isNaN(d)) return ''; var t = new Date(), y = new Date(), hm = p2(d.getHours()) + ':' + p2(d.getMinutes()); y.setDate(t.getDate() - 1);
    var same = function (a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); };
    return (same(d, t) ? 'Today' : same(d, y) ? 'Yesterday' : MON[d.getMonth()] + ' ' + d.getDate()) + ', ' + hm;
  }
  function fsize(s) { return s ? (s > 1048576 ? (s / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(s / 1024)) + ' KB') : ''; }
  function grow(t) { t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; t.style.overflowY = t.scrollHeight > window.innerHeight * .55 ? 'auto' : 'hidden'; }
  function ag(t, fn) { t.classList.add('nt-ag'); t.addEventListener('input', function () { fn(t.value); grow(t); schedSave(); }); return t; }
  function schedSave() { if (ed && ed.inl) { clearTimeout(sv); sv = setTimeout(function () { commitInl(false); }, 500); } }
  function commitInl(full) {
    clearTimeout(sv); if (!ed || !ed.inl) return; var it = items[ed.id]; if (!it) return; var tags = ed.tg.slice(), txt = full ? takeTags(tags, ed.t).trim() : ed.t.trim(); if (!txt && !ed.f.length) return;
    if (full) { ed.t = txt; ed.tg = tags.slice(); }
    var ch = it.t !== txt || it.b !== ed.b || it.w !== ed.w || !!it.du !== !!ed.du || (it.c || '') !== (ed.c || '') || JSON.stringify(it.tg || []) !== JSON.stringify(tags) || JSON.stringify(it.f || []) !== JSON.stringify(ed.f) || JSON.stringify(it.fu || []) !== JSON.stringify(ed.fu); if (!ch) return;
    it.t = txt; it.b = ed.b; it.w = ed.w; it.du = ed.du ? 1 : 0; it.r = ed.w ? 1 : 0; it.tg = tags; it.f = JSON.parse(JSON.stringify(ed.f)); it.c = ed.c; it.fu = JSON.parse(JSON.stringify(ed.fu)); save(it);
  }
  function openInl(id) { var it = items[id]; ed = { id: it.id, inl: 1, isNew: false, ty: it.ty, t: it.t || '', b: it.b || '', w: it.w || '', du: it.du ? 1 : 0, tg: (it.tg || []).slice(), f: (it.f || []).slice(), c: it.c || '', fu: JSON.parse(JSON.stringify(it.fu || [])), p: it.p, nf: newNf(), sub: null }; }
  function selectCur(id) { commitInl(true); cur = id; ed = null; render(); }
  function newNf() { return { id: uid(), t: '', f: [] }; }
  function openEd(it, ty) {
    commitInl(true);
    if (it) ed = { id: it.id, isNew: false, ty: it.ty, t: it.t || '', b: it.b || '', w: it.w || '', du: it.du ? 1 : 0, tg: (it.tg || []).slice(), f: (it.f || []).slice(), c: it.c || '', fu: JSON.parse(JSON.stringify(it.fu || [])), p: it.p, nf: newNf(), sub: null };
    else ed = { id: uid(), isNew: true, ty: ty || 'note', t: '', b: '', w: '', du: 0, tg: [], f: [], c: '', fu: [], p: st.id, nf: newNf(), sub: null };
    render();
  }
  function xb(fn, label) { var b = mk('button', 'nt-x'); b.type = 'button'; b.setAttribute('aria-label', label || 'Close'); b.appendChild(svg('x')); b.addEventListener('click', fn); return b; }
  function fileRows(host, arr, key) {
    arr.forEach(function (fl, i) {
      var r = mk('div', 'nt-fr'); r.appendChild(svg('note', 'nr-ic')); r.firstChild.style.cssText = 'width:20px;height:20px;flex:none;margin:0;color:var(--ink-3,#777)';
      var nm = mk('div', 'nm', fl.n); nm.appendChild(mk('small', '', ((fl.n.split('.').pop() || '').toUpperCase() + ' \u00B7 ' + fsize(fl.s)).replace(/^ \u00B7 /, ''))); r.appendChild(nm);
      var o = mk('button'); o.type = 'button'; o.setAttribute('aria-label', 'Open ' + fl.n); o.appendChild(svg('eye')); o.addEventListener('click', function () { openFile(fl); }); r.appendChild(o);
      var dl = mk('button'); dl.type = 'button'; dl.setAttribute('aria-label', 'Download ' + fl.n); dl.appendChild(svg('dl')); dl.addEventListener('click', function () { openFile(fl, 1); }); r.appendChild(dl);
      var k = key + i, de = mk('button', ed.cf === k ? 'sure' : 'd'); de.type = 'button'; de.setAttribute('aria-label', 'Delete ' + fl.n);
      if (ed.cf === k) de.textContent = 'Remove?'; else de.appendChild(svg('del'));
      de.addEventListener('click', function () { if (ed.cf === k) { arr.splice(i, 1); ed.cf = ''; } else ed.cf = k; render(); }); r.appendChild(de);
      host.appendChild(r);
    });
  }
  function fileInput(target) {
    var inp = mk('input'); inp.type = 'file'; inp.multiple = true; inp.style.display = 'none'; inp.addEventListener('change', function () { if (inp.files && inp.files.length) attach(target, inp.files); }); return inp;
  }
  function subView() {
    var s = ed.sub, ov = mk('div', 'nt-ov s'), d = mk('div', 'nt-pp'); d.setAttribute('role', 'dialog'); ov.appendChild(d);
    function close() { ed.sub = null; ed.cf = ''; render(); }
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    var h = mk('div', 'nt-dh'); d.appendChild(h);
    if (s.k === 'files') {
      h.appendChild(mk('h3', '', 'Files \u00B7 ' + ed.f.length)); h.appendChild(xb(close)); if (msg) d.appendChild(mk('div', 'nt-ms', msg));
      fileRows(d, ed.f, 'e'); if (!ed.f.length) d.appendChild(mk('div', 'nt-em', 'No files yet.'));
      var inp = fileInput(ed); d.appendChild(inp); var ab = btn('nt-b', '', function () { inp.click(); }); ab.style.cssText = 'width:100%;margin-top:10px;display:flex;align-items:center;justify-content:center;gap:6px'; ab.appendChild(svg('plus')); ab.firstChild.style.cssText = 'width:16px;height:16px'; ab.appendChild(document.createTextNode('Add file')); d.appendChild(ab);
    } else if (s.k === 'tags') {
      h.appendChild(mk('h3', '', 'Tags')); h.appendChild(xb(close));
      var tg = mk('div', 'nt-tg'), all0 = tagList(); ed.tg.forEach(function (t) { if (all0.indexOf(t) < 0) all0.push(t); });
      all0.forEach(function (t) { tg.appendChild(btn(ed.tg.indexOf(t) >= 0 ? 'on' : '', '#' + t, function () { var i = ed.tg.indexOf(t); if (i >= 0) ed.tg.splice(i, 1); else ed.tg.push(t); render(); })); }); d.appendChild(tg);
      var ni = mk('input', 'in'); ni.placeholder = 'New tag (press Enter)'; ni.setAttribute('aria-label', 'New tag'); ni.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var v = cleanTag(ni.value); if (v && ed.tg.indexOf(v) < 0) { ed.tg.push(v); render(); } } }); d.appendChild(ni);
      var a = mk('div', 'nt-act'); a.appendChild(btn('nt-b', 'Done', close)); d.appendChild(a);
    } else if (s.k === 'color') {
      h.appendChild(mk('h3', '', 'Color')); h.appendChild(xb(close)); var cl = mk('div', 'nt-cl');
      COLORS.forEach(function (c) { var b = mk('button'); b.type = 'button'; b.setAttribute('aria-label', c ? 'Color ' + c : 'No color'); b.style.background = c || 'transparent'; if (ed.c === c) b.style.borderColor = 'var(--ink,#111)'; if (!c) b.textContent = '\u00D7'; b.addEventListener('click', function () { ed.c = c; close(); }); cl.appendChild(b); }); d.appendChild(cl);
    } else if (s.k === 'fu') {
      var f = ed.fu[s.i]; if (!f) { ed.sub = null; return mk('div'); }
      h.appendChild(mk('h3', '', 'Follow-up')); h.appendChild(xb(close));
      var dt = mk('input'); dt.type = 'datetime-local'; dt.value = f.w || ''; dt.setAttribute('aria-label', 'Follow-up date and time'); dt.addEventListener('change', function () { f.w = dt.value || f.w; }); d.appendChild(dt);
      var ta = ag(mk('textarea'), function (v) { f.t = v; }); ta.value = f.t || ''; ta.placeholder = 'Follow-up text'; ta.setAttribute('aria-label', 'Follow-up text'); ta.style.marginTop = '8px'; d.appendChild(ta);
      d.appendChild(mk('div', 'nt-lb', 'Files \u00B7 ' + (f.f || []).length)); if (msg) d.appendChild(mk('div', 'nt-ms', msg)); f.f = f.f || []; fileRows(d, f.f, 'f' + s.i + '-');
      var inp2 = fileInput(f); d.appendChild(inp2);
      var a2 = mk('div', 'nt-act'); a2.style.flexWrap = 'wrap'; a2.appendChild(btn('nt-b g', 'Add file', function () { inp2.click(); }));
      a2.appendChild(btn('nt-b r', 'Delete follow-up', function () { ed.fu.splice(s.i, 1); close(); })); a2.appendChild(btn('nt-b', 'Done', close)); d.appendChild(a2);
    }
    return ov;
  }
  function edView() {
    var inl = !!ed.inl, ov = inl ? mk('div', 'nt-rpb') : mk('div', 'nt-ov'), d = inl ? ov : mk('div', 'nt-dlg'); if (!inl) { d.setAttribute('role', 'dialog'); ov.appendChild(d); }
    var h = mk('div', 'nt-dh'); if (inl) { h.style.cssText = 'display:block'; h.appendChild(mk('div', 'nt-lb', 'Selected')); h.appendChild(mk('h3', '', title(items[ed.id] || { t: ed.t }))); } else { h.appendChild(mk('h3', '', (ed.isNew ? 'New ' : 'Edit ') + ed.ty)); h.appendChild(xb(function () { ed = null; msg = ''; render(); }, 'Close')); } d.appendChild(h);
    var sg = mk('div', 'nt-seg'); if (inl) sg.style.display = 'none'; [['folder', 'Folder'], ['note', 'Note'], ['task', 'Task']].forEach(function (k) { var b = btn(ed.ty === k[0] ? 'on' : '', '', function () { ed.ty = k[0]; render(); }); b.appendChild(svg(k[0])); b.appendChild(document.createTextNode(k[1])); sg.appendChild(b); }); d.appendChild(sg);
    if (msg && !ed.sub) d.appendChild(mk('div', 'nt-ms', msg));
    var c = mk('div', 'nt-cols'); d.appendChild(c);
    c.appendChild(mk('div', 'nt-lb dd', 'Description'));
    var ta = ag(mk('textarea'), function (v) { ed.t = v; }); ta.value = ed.t; ta.placeholder = ed.ty === 'folder' ? 'Folder name' : (ed.ty === 'task' ? 'Task...' : 'Write here...'); ta.setAttribute('aria-label', 'Text'); ta.id = 'nt-edt'; c.appendChild(ta);
    c.appendChild(mk('div', 'nt-lb dd', 'Date'));
    var dr = mk('div', 'nt-dr'), dt = mk('input'); dt.type = 'datetime-local'; dt.value = ed.w; dt.setAttribute('aria-label', 'Date and time'); dt.addEventListener('change', function () { ed.w = dt.value; schedSave(); }); dr.appendChild(dt);
    var ts = mk('div', 'nt-ts'); ts.appendChild(btn(ed.du ? 'on' : '', 'Due', function () { ed.du = 1; render(); })); ts.appendChild(btn(ed.du ? '' : 'on', 'Normal', function () { ed.du = 0; render(); })); dr.appendChild(ts); c.appendChild(dr);
    var ib = mk('div', 'nt-ib');
    function ibt(ic, lab, n, k) { var b = mk('button'); b.type = 'button'; b.appendChild(svg(ic)); b.appendChild(document.createTextNode(lab)); if (n != null) b.appendChild(mk('i', '', String(n))); b.addEventListener('click', function () { ed.sub = { k: k }; render(); }); ib.appendChild(b); return b; }
    ibt('clip', 'File', ed.f.length, 'files'); ibt('tag', 'Tag', ed.tg.length, 'tags'); var cb = ibt('color', 'Color', null, 'color'); if (ed.c) { cb.firstChild.remove(); var dot = mk('span', 'dot'); dot.style.background = ed.c; cb.insertBefore(dot, cb.firstChild); } c.appendChild(ib);
    if (ed.ty !== 'folder') {
      var fw = mk('div', 'a-f'); fw.appendChild(mk('div', 'nt-lb', 'Follow-ups \u00B7 ' + ed.fu.length)); var fl = mk('div', 'nt-fl'); fl.style.marginTop = '6px';
      ed.fu.map(function (f, i) { return { f: f, i: i }; }).sort(function (a, b) { return (a.f.w || '').localeCompare(b.f.w || '') || a.i - b.i; }).forEach(function (o) {
        var f = o.f, e = mk('div', 'nt-fu'); e.setAttribute('role', 'button'); e.tabIndex = 0; e.appendChild(mk('small', '', fuFmt(f.w))); e.appendChild(mk('div', 't', f.t || '(no text)'));
        if (f.f && f.f.length) { var fc = mk('div', 'nt-fc'); f.f.forEach(function (x) { fc.appendChild(mk('span', '', x.n)); }); e.appendChild(fc); }
        var x = mk('button', 'fx'); x.type = 'button'; x.setAttribute('aria-label', 'Delete follow-up'); x.appendChild(svg('x')); x.addEventListener('click', function (ev) { ev.stopPropagation(); ed.fu.splice(o.i, 1); render(); }); e.appendChild(x);
        e.addEventListener('click', function () { ed.sub = { k: 'fu', i: o.i }; render(); }); fl.appendChild(e);
      }); fw.appendChild(fl);
      if (ed.nf.f.length) { var pc = mk('div', 'nt-fc'); ed.nf.f.forEach(function (x) { pc.appendChild(mk('span', '', x.n)); }); fw.appendChild(pc); }
      var fa = mk('div', 'nt-fa'), nt = ag(mk('textarea'), function (v) { ed.nf.t = v; }); nt.rows = 1; nt.value = ed.nf.t; nt.placeholder = 'Add follow-up...'; nt.setAttribute('aria-label', 'New follow-up'); nt.id = 'nt-nf'; fa.appendChild(nt);
      var fin = fileInput(ed.nf); fa.appendChild(fin);
      var cp = mk('button'); cp.type = 'button'; cp.setAttribute('aria-label', 'Attach files to follow-up'); cp.appendChild(svg('clip')); cp.addEventListener('click', function () { fin.click(); }); fa.appendChild(cp);
      var pl = mk('button', 'p'); pl.type = 'button'; pl.id = 'nt-nfadd'; pl.setAttribute('aria-label', 'Add follow-up'); pl.appendChild(svg('plus')); pl.addEventListener('click', addFu); fa.appendChild(pl); fw.appendChild(fa); c.appendChild(fw);
    }
    c.appendChild(mk('div', 'nt-lb', 'Details'));
    var bt = ag(mk('textarea'), function (v) { ed.b = v; }); bt.value = ed.b; bt.placeholder = 'Notes...'; bt.setAttribute('aria-label', 'Details'); c.appendChild(bt);
    if (!inl) { var act = mk('div', 'nt-act'); act.appendChild(btn('nt-b g', 'Cancel', function () { ed = null; msg = ''; render(); })); act.appendChild(btn('nt-b', 'Save', saveEd)); d.appendChild(act); }
    if (ed.sub) ov.appendChild(subView());
    return ov;
  }
  function addFu() {
    var n = ed.nf; if (!(n.t || '').trim() && !n.f.length) { var e = document.getElementById('nt-nf'); if (e) e.focus(); return false; }
    ed.fu.push({ id: n.id, t: n.t.trim(), w: nowLocal(), f: n.f }); ed.nf = newNf(); render(); return true;
  }
  function saveEd() {
    if (ed.ty !== 'folder' && ((ed.nf.t || '').trim() || ed.nf.f.length)) addFu();
    var tags = ed.tg.slice(), txt = takeTags(tags, ed.t).trim(); if (!txt && !ed.f.length) { var e = document.getElementById('nt-edt'); if (e) e.focus(); return; }
    var it = items[ed.id] || { id: ed.id, p: ed.p, b: '', r: 0, d: 0, o: between(ed.p), x: 0, v3: 1 };
    it.ty = ed.ty; it.t = txt; it.b = ed.b; it.w = ed.w; it.du = ed.du ? 1 : 0; it.r = ed.w ? 1 : 0; it.tg = tags; it.f = ed.f; it.c = ed.c; it.fu = ed.ty === 'folder' ? (it.fu || []) : ed.fu; if (it.ty !== 'task') it.d = it.d || 0; save(it); ed = null; msg = ''; render();
  }
  function filesPop(it) { pop = { k: 'files', id: it.id }; render(); }


  function sumView() {
    var it = items[pop.id], ov = mk('div', 'nt-ov s'), d = mk('div', 'nt-pp nt-sm'); ov.appendChild(d);
    function close() { pop = null; render(); }
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    if (!it) { pop = null; return mk('div'); }
    var h = mk('div', 'nt-dh'); h.appendChild(mk('h3', '', title(it))); h.appendChild(xb(close)); d.appendChild(h);
    if (it.w) d.appendChild(mk('div', 'dd2' + (overdue(it) ? ' od' : ''), (it.du ? 'Due: ' : 'Date: ') + dfmt(it.w)));
    function fus(x, cls) { (x.fu || []).slice().sort(function (a, b) { return (a.w || '').localeCompare(b.w || ''); }).forEach(function (f) { var l = mk('div', 'ln' + cls); l.appendChild(mk('div', 'dd2', fuFmt(f.w))); l.appendChild(mk('div', 't', f.t || '(files only)')); d.appendChild(l); }); }
    var ch = kids(it.id, false);
    if (ch.length) { d.appendChild(mk('div', 'st', 'Nested \u00B7 ' + ch.length)); ch.forEach(function (c) { var l = mk('div', 'ln'); l.appendChild(mk('div', 't', (c.ty === 'task' ? (c.d ? '\u2611 ' : '\u2610 ') : '') + title(c))); l.appendChild(mk('div', 'dd2' + (overdue(c) ? ' od' : ''), c.w ? dfmt(c.w) : 'No date')); d.appendChild(l); (c.fu || []).slice().sort(function (a, b) { return (a.w || '').localeCompare(b.w || ''); }).forEach(function (f) { var l2 = mk('div', 'ln in'); l2.appendChild(mk('div', 'dd2', fuFmt(f.w))); l2.appendChild(mk('div', 't', f.t || '(files only)')); d.appendChild(l2); }); }); }
    if (it.fu && it.fu.length) { d.appendChild(mk('div', 'st', 'Follow-ups \u00B7 ' + it.fu.length)); fus(it, ''); }
    if (!ch.length && !(it.fu && it.fu.length)) d.appendChild(mk('div', 'nt-em', 'No nested items or follow-ups.'));
    var a = mk('div', 'nt-act'); a.appendChild(btn('nt-b g', 'Close', close)); a.appendChild(btn('nt-b', 'Open', function () { pop = null; if (it.ty === 'folder') go('home', it.id); else if (isDk() && (st.v === 'home' || st.v === 'tasks' || st.v === 'search')) selectCur(it.id); else openEd(it); })); d.appendChild(a);
    return ov;
  }
  /* small panels: add menu, tags, color, files */
  function popView() {
    if (pop.k === 'sum') return sumView();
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
    var bk = mk('button', 'nt-x'); bk.type = 'button'; bk.setAttribute('aria-label', 'Back one level'); bk.appendChild(svg('back')); if (!mv.cur) { bk.disabled = true; bk.style.opacity = '.4'; } bk.addEventListener('click', function () { var cc = items[mv.cur]; mv.cur = cc ? (cc.p || '') : ''; render(); }); top.appendChild(bk);
    var cr = mk('span', '', 'Root' + (pl.length ? ' > ' + pl.join(' > ') : '')); cr.style.cssText = 'flex:1;color:var(--teal,#0b625b);font-size:14px;overflow-wrap:anywhere'; top.appendChild(cr); d.appendChild(top);
    var fb = mk('div'); fb.style.cssText = 'display:flex;gap:6px;margin:8px 0;flex-wrap:wrap'; fb.appendChild(mk('span', '', 'Show:')); fb.firstChild.style.cssText = 'font-size:13px;align-self:center;color:var(--ink-3,#777)';
    [['n', 'Notes'], ['f', 'Folders'], ['t', 'Tasks']].forEach(function (k) { var on = !!mv.fl[k[0]]; var b = btn('nt-b s' + (on ? '' : ' g'), (on ? '\u2713 ' : '') + k[1], function () { mv.fl[k[0]] = on ? 0 : 1; render(); }); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('data-mvf', k[0]); fb.appendChild(b); }); d.appendChild(fb);
    var box = mk('div'); box.style.cssText = 'max-height:40vh;overflow:auto'; var n = 0;
    kids(mv.cur, false).filter(function (x) { return sel.indexOf(x.id) < 0 && !sel.some(function (s) { return inside(s, x.id); }) && (x.ty === 'task' ? mv.fl.t : x.ty === 'folder' ? mv.fl.f : mv.fl.n); }).forEach(function (f) { n++; var r = mk('div', 'row'); r.appendChild(svg(f.ty === 'folder' ? 'folder' : 'note', 'nr-ic')); r.appendChild(mk('span', '', (f.ty === 'task' ? '\u2610 ' : '') + (f.t || 'Untitled'))); r.appendChild(btn('nt-b g s', 'Open', function () { mv.cur = f.id; render(); })); box.appendChild(r); });
    if (!n) box.appendChild(mk('div', 'nt-em', 'Nothing to show here. Change the filter above.')); d.appendChild(box);
    var a = mk('div', 'nt-act'); a.appendChild(btn('nt-b g', 'Cancel', function () { mv = null; render(); }));
    a.appendChild(btn('nt-b', 'Move Here', function () {
      var bad = sel.some(function (id) { return inside(id, mv.cur); });
      if (bad) { alert('You cannot move an item into itself.'); return; }
      sel.forEach(function (id) { var x = items[id]; if (x) { x.p = mv.cur; x.o = between(mv.cur); save(x); } }); var dest = mv.cur; if (items[dest] && items[dest].ty === 'task') dest = items[dest].p || ''; mv = null; sel = []; go('home', dest);
    })); d.appendChild(a); return d;
  }

  /* graph */
  function graph() {
    load();
    var ov = mk('div', 'nt-gv'), hide = filt.hide, NS = 'http://www.w3.org/2000/svg';
    var tb = mk('div', 'nt-gt'); tb.appendChild(mk('b', '', 'GRAPH VIEW')); tb.appendChild(mk('span', 'nt-m', 'Hide Tasks:'));
    var sl = mk('select'); ['None', 'Completed', 'Open', 'All'].forEach(function (o) { var op = mk('option', '', o); op.value = o; if (o === hide) op.selected = true; sl.appendChild(op); }); tb.appendChild(sl);
    tb.appendChild(btn('', '\u21BB', function () { build(true); moved = 0; frames = 0; }, 'Refresh')); tb.appendChild(btn('cl', 'Close', function () { cancelAnimationFrame(raf); ov.remove(); }));
    ov.appendChild(tb); var sv = document.createElementNS(NS, 'svg'); ov.appendChild(sv); document.body.appendChild(ov);
    var moved = 0, frames = 0, nodes = [], edges = [], idx = {}, raf = 0, tx = 0, ty = 0, sc = 1, alpha = 1, W = ov.clientWidth || 390, H = ov.clientHeight || 700, GK = W >= 900 ? 2 : 1;
    function build(fresh) {
      filt.hide = sl.value; var L = live().filter(function (x) { return !(x.ty === 'task' && (filt.hide === 'All' || (filt.hide === 'Completed' && x.d) || (filt.hide === 'Open' && !x.d))); });
      var old = idx; idx = {}; nodes = []; edges = [];
      function add(id, label, kind, p) { var o = !fresh && old[id], n = o || { x: W / 2 + (Math.random() - .5) * 60, y: H / 2 + (Math.random() - .5) * 60, vx: 0, vy: 0, ph: Math.random() * 6.28 }; n.id = id; n.label = label; n.kind = kind; n.p = p; idx[id] = n; nodes.push(n); }
      add('', 'Home', 'root', null);
      var ids = {}; L.forEach(function (x) { ids[x.id] = 1; });
      L.forEach(function (x) { add(x.id, title(x), x.ty, x.p); });
      nodes.forEach(function (n) { if (n.p != null && idx[n.p]) edges.push([idx[n.p], n]); else if (n.id && n.p != null && !idx[n.p]) edges.push([idx[''], n]); });
      alpha = 1; draw(true);
    }
    function R(n) { return n.kind === 'root' ? 22 : n.kind === 'folder' ? 15 : n.kind === 'note' ? 8 : 6; }
    function draw(rebuild) {
      if (rebuild) { sv.textContent = ''; var g = document.createElementNS(NS, 'g'); g.id = 'gg'; sv.appendChild(g);
        edges.forEach(function (e) { var l = document.createElementNS(NS, 'line'); l.setAttribute('stroke', 'rgba(127,127,127,.6)'); l.setAttribute('stroke-width', '1.5'); e.l = l; g.appendChild(l); });
        nodes.forEach(function (n) { var gr = document.createElementNS(NS, 'g'); gr.style.cursor = 'pointer'; var c = document.createElementNS(NS, 'circle'); c.setAttribute('r', R(n)); c.setAttribute('fill', n.kind === 'root' || n.kind === 'folder' ? '#0ea5e9' : n.kind === 'task' ? '#f59e0b' : '#10b981'); gr.appendChild(c);
          var t = document.createElementNS(NS, 'text'); t.setAttribute('x', R(n) + 5); t.setAttribute('y', 4); t.setAttribute('font-size', '12'); t.setAttribute('fill', 'currentColor'); t.textContent = n.label.length > 26 ? n.label.slice(0, 25) + '\u2026' : n.label; gr.appendChild(t); n.g = gr; g.appendChild(gr);
          var sx = 0, sy = 0, mvd = 0, dragging = false;
          gr.addEventListener('pointerdown', function (e) { e.stopPropagation(); dragging = true; mvd = 0; sx = e.clientX; sy = e.clientY; gr.setPointerCapture(e.pointerId); alpha = 1; moved = 1; });
          gr.addEventListener('pointermove', function (e) { if (!dragging) return; mvd += Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy); var ddx = (e.clientX - sx) / sc, ddy = (e.clientY - sy) / sc; n.x += ddx; n.y += ddy; n.lx = ddx; n.ly = ddy; n.vx = n.vy = 0; n.fx = 1; moved = 1; sx = e.clientX; sy = e.clientY; });
          gr.addEventListener('pointerup', function () { dragging = false; n.fx = 0; n.vx = (n.lx || 0) * 2; n.vy = (n.ly || 0) * 2; if (mvd < 8) { cancelAnimationFrame(raf); ov.remove(); if (n.kind === 'root') go('home'); else if (n.kind === 'folder') go('home', n.id); else { var it = items[n.id]; st.hl = n.id; go('home', it ? it.p || '' : ''); setTimeout(function () { st.hl = ''; }, 3000); } } });
        });
      }
      var gg = sv.querySelector('#gg'); if (gg) gg.setAttribute('transform', 'translate(' + tx + ',' + ty + ') scale(' + sc + ')');
      edges.forEach(function (e) { if (!e.l) return; e.l.setAttribute('x1', e[0].x); e.l.setAttribute('y1', e[0].y); e.l.setAttribute('x2', e[1].x); e.l.setAttribute('y2', e[1].y); });
      nodes.forEach(function (n) { if (n.g) n.g.setAttribute('transform', 'translate(' + n.x + ',' + n.y + ')'); });
    }
    function step() {
      var T = now();
      for (var i = 0; i < nodes.length; i++) { var a = nodes[i]; for (var j = i + 1; j < nodes.length; j++) { var b = nodes[j], dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy + 60, f = 2400 * GK * GK / d2, d = Math.sqrt(d2); if (d > 420 * GK) continue; a.vx += dx / d * f; a.vy += dy / d * f; b.vx -= dx / d * f; b.vy -= dy / d * f; } }
      edges.forEach(function (e) { var a = e[0], b = e[1], dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) + .01, rest = (b.kind === 'folder' || a.kind === 'root' ? 95 : 62) * GK, f = (d - rest) * .035; a.vx += dx / d * f; a.vy += dy / d * f; b.vx -= dx / d * f; b.vy -= dy / d * f; });
      nodes.forEach(function (n) { n.vx += (W / 2 - n.x) * .0012 + Math.sin(T / 900 + n.ph) * .03; n.vy += (H / 2 + 20 - n.y) * .0012 + Math.cos(T / 1100 + n.ph) * .03; n.vx *= .9; n.vy *= .9; if (!n.fx) { n.x += n.vx; n.y += n.vy; } });
    }
    sl.addEventListener('change', function () { build(false); moved = 0; frames = 0; });
    var pan = false, px = 0, py = 0;
    sv.addEventListener('pointerdown', function (e) { pan = true; moved = 1; px = e.clientX; py = e.clientY; sv.setPointerCapture(e.pointerId); });
    sv.addEventListener('pointermove', function (e) { if (!pan) return; tx += e.clientX - px; ty += e.clientY - py; px = e.clientX; py = e.clientY; });
    sv.addEventListener('pointerup', function () { pan = false; });
    function fitView(soft) { if (!nodes.length) return; var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; nodes.forEach(function (n) { x0 = Math.min(x0, n.x - 10); x1 = Math.max(x1, n.x + 150); y0 = Math.min(y0, n.y - 20); y1 = Math.max(y1, n.y + 20); }); var s2 = Math.min(1, (W - 24) / (x1 - x0), (H - 110) / (y1 - y0)), tx2 = (W - (x1 - x0) * s2) / 2 - x0 * s2, ty2 = 60 + (H - 60 - (y1 - y0) * s2) / 2 - y0 * s2; if (soft) { sc += (s2 - sc) * .12; tx += (tx2 - tx) * .12; ty += (ty2 - ty) * .12; } else { sc = s2; tx = tx2; ty = ty2; } }
    build(true); sc = .6; fitView(1);
    (function loop() { if (!ov.isConnected) return; step(); frames++; if (!moved && frames < 200) fitView(1); draw(false); raf = requestAnimationFrame(loop); })();
  }


  function cnt(id) { var n = 0; kids(id, false).forEach(function (k) { n += 1 + cnt(k.id); }); return n; }
  function folderTree(host) {
    host.appendChild(mk('div', 'lb', 'Folders'));
    function row0(label, id, depth, count) { var b = mk('button', 'it' + (st.id === id ? ' on' : '')); b.type = 'button'; b.dataset.drop = id; b.style.paddingLeft = (10 + depth * 16) + 'px'; b.appendChild(svg('folder')); b.appendChild(mk('span', 'n', label)); if (count != null) b.appendChild(mk('i', '', String(count))); b.addEventListener('click', function () { go('home', id); }); host.appendChild(b); }
    row0('Root', '', 0, cnt(''));
    (function walk(pid, depth) { kids(pid, false).filter(function (x) { return x.ty === 'folder'; }).forEach(function (f) { row0(title(f), f.id, depth, cnt(f.id)); walk(f.id, depth + 1); }); })('', 1);
  }
  function dvider(w, k) {
    var d = mk('div', 'nt-dv'); d.setAttribute('role', 'separator'); d.setAttribute('aria-label', k === 'l' ? 'Resize folders pane' : 'Resize details pane'); var x0 = 0, w0 = 0, on = false;
    d.addEventListener('pointerdown', function (e) { on = true; x0 = e.clientX; w0 = parseInt(w.style.getPropertyValue(k === 'l' ? '--wl' : '--wr'), 10) || (k === 'l' ? 240 : 360); d.classList.add('on'); d.setPointerCapture(e.pointerId); e.preventDefault(); });
    d.addEventListener('pointermove', function (e) { if (!on) return; var dx = e.clientX - x0, other = parseInt(w.style.getPropertyValue(k === 'l' ? '--wr' : '--wl'), 10) || 300, max = w.clientWidth - other - 16 - 300; var nw = k === 'l' ? w0 + dx : w0 - dx; nw = Math.max(k === 'l' ? 160 : 260, Math.min(nw, Math.min(k === 'l' ? 480 : 700, max))); w.style.setProperty(k === 'l' ? '--wl' : '--wr', nw + 'px'); });
    d.addEventListener('pointerup', function () { if (!on) return; on = false; d.classList.remove('on'); var P = { l: parseInt(w.style.getPropertyValue('--wl'), 10) || 240, r: parseInt(w.style.getPropertyValue('--wr'), 10) || 360 }; try { localStorage.setItem('jarvis-notes.panes', JSON.stringify(P)); } catch (er) {} });
    return d;
  }
  function panes(v, view) {
    var w = mk('div', 'nt-dk' + (v === 'home' || v === 'tasks' || v === 'search' ? '' : ' two')), P = jget('jarvis-notes.panes', { l: 240, r: 360 }); w.style.setProperty('--wl', (P.l || 240) + 'px'); w.style.setProperty('--wr', (P.r || 360) + 'px');
    var L = mk('div', 'pn nt-lt'); folderTree(L);
    var M = mk('div', 'pn nt-mp'), h = v === 'home' ? homeView() : view; M.appendChild(h); if (v === 'tasks' || v === 'search') h.classList.add('nt-g');
    var R = mk('div', 'pn nt-rp'); if (ed && ed.inl) R.appendChild(edView()); else R.appendChild(mk('div', 'nt-em', 'Select a note or task to see its details here.'));
    w.appendChild(L); w.appendChild(dvider(w, 'l')); w.appendChild(M); if (!/ two/.test(' ' + w.className)) { w.appendChild(dvider(w, 'r')); w.appendChild(R); } return w;
  }
  function render() {
    Array.prototype.forEach.call(document.querySelectorAll('.nt-gh2'), function (g) { g.remove(); });
    commitInl(true); load(); css(); blobs.length = 0; var y = window.pageYOffset;
    app.textContent = '';
    var v = st.v, dk = isDk(); var pv = dk && (v === 'home' || v === 'tasks' || v === 'search'); if (ed && ed.inl && !(pv && cur === ed.id && items[cur] && !items[cur].x)) ed = null; if (cur && !(items[cur] && !items[cur].x)) cur = ''; if (pv && cur && !ed) openInl(cur);
    var modal = ed && !ed.inl, view = v === 'tasks' ? tasksView() : v === 'search' ? searchView() : v === 'set' ? setView() : v === 'tags' ? tagsView() : v === 'trash' ? trashView() : homeView();
    if (dk) { var tp = mk('div', 'nt-top'); tp.appendChild(mk('span', 'ttl', 'Notes')); var tb0 = bar(); tb0.classList.add('dk'); tp.appendChild(tb0); app.appendChild(tp); app.appendChild(panes(v, view)); }
    else { app.appendChild(view); if (!modal && !mv) app.appendChild(bar()); }
    if (!modal && !mv && !pop && (v === 'home' || v === 'tasks')) {
      var fab = btn('nt-fab', '+', function () { pop = pop; var m = document.querySelector('.nt-menu'); if (m) { m.remove(); return; } var mn = mk('div', 'nt-menu'); [['folder', 'Folder'], ['note', 'Note'], ['task', 'Task']].forEach(function (k) { mn.appendChild(btn('', k[1], function () { mn.remove(); openEd(null, k[0]); })); }); fab.parentNode.appendChild(mn); }, 'Add'); var slot = app.querySelector('.nt-vc'); if (slot) slot.insertBefore(fab, slot.firstChild); else app.appendChild(fab);
    }
    if (modal) app.appendChild(edView()); else if (pop) app.appendChild(popView()); else if (mv) app.appendChild(mvView());
    if (modal && ed.isNew && !ed.fo && !ed.sub) { ed.fo = 1; var t = document.getElementById('nt-edt'); if (t && !ed.sub) setTimeout(function () { t.focus(); }, 30); }
    Array.prototype.forEach.call(document.querySelectorAll('.nt-ag'), grow);
    window.scrollTo(0, y);
  }
  function boot() {
    seed(); load(); fromHash(); render();
    window.addEventListener('popstate', function () { fromHash(); sel = []; render(); });
    window.addEventListener('hashchange', function () { fromHash(); render(); });
    var wasDk = isDk(), rt = 0; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (isDk() !== wasDk) { wasDk = isDk(); render(); } }, 150); });
    function busy() { var a = document.activeElement; return a && a.matches && a.matches('input,textarea,select'); }
    setInterval(function () { if (!ed && !mv && !pop && !sel.length && document.visibilityState === 'visible' && !busy() && !document.querySelector('.nt-gv')) render(); }, 30000);
    var lastLay = lay(); try { new MutationObserver(function () { var l = lay(); if (l !== lastLay) { lastLay = l; if (!ed && !mv && !pop && !document.querySelector('.nt-gv')) render(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
    var tries = 0, t = setInterval(function () {
      var G = window.GermanSync;
      if (G && G.register) { clearInterval(t); G.register({ id: 'notes', prefix: PFX, strategy: 'newest' }); try { G.on(function () { if (!ed && !mv && !pop && !busy() && !document.querySelector('.nt-gv')) render(); }); G.syncNow(); } catch (e) {} }
      else if (++tries > 100) clearInterval(t);
    }, 150);
  }
  boot();
})();
