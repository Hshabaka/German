/* Notes (V2): one outline of lines. Type on the line, #tags, to-do boxes, date/time, files in Dropbox.
   Items live in this browser (one localStorage key each) and sync through the existing Dropbox sign-in (GermanSync).
   Files go to the same Dropbox app folder, never to GitHub. Nothing is ever deleted: Archive hides. */
(function () {
  'use strict';
  var app = document.getElementById('app'); if (!app) return;
  var PFX = 'jarvis-notes.item.', KUI = 'jarvis-notes.ui', KINIT = 'jarvis-notes.init.v1', REG = 'meta-tags';
  var DBX_KEY = 'h10czia4kzs8g54', KD = 'german-dbx.v1', MEDIA = 'german-media-v1';
  var items = {}, st = { view: 'all', id: '' }, msg = '', blobs = [], focusId = null, cur = null, undo = [], clock = null, tfilter = '', showArch = false, saveT = {};

  function now() { return Date.now(); }
  function uid() { return now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function jget(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(it) { it.u = now(); items[it.id] = it; try { localStorage.setItem(PFX + it.id, JSON.stringify(it)); } catch (e) { msg = 'Not saved: this browser is out of space.'; } }
  function mk(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function btn(cls, txt, fn, label) { var b = mk('button', cls, txt); b.type = 'button'; if (label) b.setAttribute('aria-label', label); b.addEventListener('click', fn); return b; }
  function all() { return Object.keys(items).map(function (k) { return items[k]; }).filter(function (x) { return x.id !== REG && x.p !== '__meta'; }); }
  function kids(id, arch) { return all().filter(function (x) { return x.p === id && (!!x.x) === !!arch; }).sort(function (a, b) { return (a.o || 0) - (b.o || 0) || a.id.localeCompare(b.id); }); }
  function fmt(w) { if (!w) return ''; var d = new Date(w); if (isNaN(d)) return ''; var t = new Date(), same = d.toDateString() === t.toDateString(); var h = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); return (same ? 'Today' : d.toLocaleDateString([], { day: 'numeric', month: 'short' })) + ' ' + h; }
  function overdue(it) { return it.w && !it.d && new Date(it.w).getTime() <= now(); }
  function ui() { return jget(KUI, {}); }
  function setUi(o) { try { localStorage.setItem(KUI, JSON.stringify(o)); } catch (e) {} }
  function snap(it) { undo.push(JSON.stringify(it)); if (undo.length > 40) undo.shift(); }

  /* load + convert old items: the old type becomes a tag, tasks become to-do lines */
  function load() {
    items = {};
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k.indexOf(PFX) === 0) { var v = jget(k, null); if (v && v.id) items[v.id] = v; } }
    Object.keys(items).forEach(function (k) {
      var it = items[k];
      if (it.ty !== undefined && it.tg === undefined) { var tg = []; if (it.ty === 'task') it.k = 1; else if (!/^sec-/.test(it.id)) tg.push(it.ty); it.tg = tg; delete it.ty; save(it); }
    });
    Object.keys(items).forEach(function (k) {
      var it = items[k];
      if (it.tg && it.tg.indexOf('checklist') >= 0 && !it.mg) { it.mg = 1; kids(it.id, false).forEach(function (c) { if (!c.k) { c.k = 1; save(c); } }); save(it); }
    });
  }
  function seed() {
    if (localStorage.getItem(KINIT)) return;
    [['sec-personal', 'Personal'], ['sec-work', 'Work'], ['sec-projects', 'Projects']].forEach(function (s, i) { if (!localStorage.getItem(PFX + s[0])) save({ id: s[0], p: '', t: s[1], b: '', w: '', r: 0, f: [], d: 0, o: i, x: 0, tg: [] }); });
    try { localStorage.setItem(KINIT, '1'); } catch (e) {}
  }
  /* tags: a list kept in one small item (so it syncs), plus the tags used on lines */
  function tagMap() {
    var m = {}, r = items[REG]; ((r && r.tg) || []).forEach(function (t) { m[t] = 0; });
    all().forEach(function (it) { if (!it.x) (it.tg || []).forEach(function (t) { m[t] = (m[t] || 0) + 1; }); });
    return m;
  }
  function setReg(list) { var r = items[REG] || { id: REG, p: '__meta', t: 'tags', b: '', w: '', r: 0, f: [], d: 0, o: 0, x: 0 }; r.tg = list; save(r); }
  function addTag(it, t) { it.tg = it.tg || []; if (it.tg.indexOf(t) < 0) it.tg.push(t); }
  function tagList() { return Object.keys(tagMap()).sort(function (a, b) { return a.localeCompare(b); }); }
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
    s.textContent = '.nt{max-width:720px;margin:0 auto;padding:0 12px 160px;color:var(--ink,#1c1917);font-family:inherit}.nt *{box-sizing:border-box}' +
      '.nt-sb{position:sticky;top:0;z-index:20;display:flex;gap:6px;overflow-x:auto;padding:58px 0 8px;margin:0 -12px 6px;padding-left:12px;padding-right:12px;background:var(--paper,#EEF0E9)}' +
      '.nt-sb button{flex:none;border:1px solid var(--hairline,#ccc);background:transparent;color:inherit;border-radius:999px;padding:8px 14px;font-size:14px;cursor:pointer;position:relative}.nt-sb button.on{background:var(--ink,#1c1917);border-color:var(--ink,#1c1917);color:var(--paper,#fff)}.nt-sb i{position:absolute;top:-5px;right:-3px;min-width:17px;height:17px;border-radius:9px;background:#ef4444;color:#fff;font:700 11px/17px sans-serif;text-align:center;font-style:normal}' +
      '.nt-ln{display:flex;flex-wrap:wrap;align-items:flex-start;gap:4px;padding:2px 0;min-height:40px}.nt-ln.dn .nt-tx{text-decoration:line-through;opacity:.5}' +
      '.nt-ch{width:22px;height:34px;border:0;background:transparent;color:var(--ink-3,#888);font-size:13px;cursor:pointer;flex:none;padding:0}' +
      '.nt-dot{width:30px;height:34px;border:0;background:transparent;cursor:pointer;flex:none;position:relative;padding:0}.nt-dot:after{content:"";position:absolute;left:10px;top:12px;width:9px;height:9px;border-radius:50%;background:var(--ink-2,#555)}' +
      '.nt-ck{width:22px;height:22px;margin:6px 5px;flex:none;accent-color:var(--teal,#0b625b)}' +
      '.nt-tx{flex:1 1 140px;min-width:0;border:0;outline:0;background:transparent;color:inherit;font:inherit;font-size:16px;line-height:1.4;padding:6px 2px;resize:none;overflow:hidden;border-radius:6px}.nt-tx:focus{background:var(--teal-soft,#e6f4f1)}' +
      '.nt-cp{display:flex;flex-wrap:wrap;gap:4px;align-items:center;padding-top:7px;flex:0 1 auto}.nt-cp span,.nt-cp button{font-size:12px;border-radius:6px;padding:2px 7px;border:0;color:var(--ink-2,#555);background:var(--teal-soft,#dfeeea);font-family:inherit}.nt-cp button{cursor:pointer;color:var(--teal,#0b625b);font-weight:600}.nt-cp .od{background:#fee2e2;color:#b91c1c;font-weight:700}' +
      '.nt-th .nt-tx{border:1px dashed var(--hairline,#bbb)}' +
      '.nt-bc{display:flex;flex-wrap:wrap;gap:6px;font-size:13px;color:var(--ink-3,#777);margin:2px 0 6px}.nt-bc button{border:0;background:transparent;color:var(--teal,#0b8f84);font:inherit;cursor:pointer;padding:2px}' +
      '.nt-ti{display:block;width:100%;font-weight:700;font-size:22px!important;margin:2px 0 8px}' +
      '.nt-card{border:1px solid var(--hairline,#e0e0e0);border-radius:14px;padding:12px;margin:10px 0}.nt-card h4{margin:0 0 8px;font-size:12px;color:var(--ink-3,#777);text-transform:uppercase;letter-spacing:.04em}' +
      '.nt-card input[type=datetime-local],.nt-card textarea,.nt-in{width:100%;border:1px solid var(--hairline,#ddd);border-radius:10px;background:transparent;color:inherit;font:inherit;padding:10px;font-size:16px}.nt-card textarea{min-height:80px;resize:vertical}' +
      '.nt-b{border:1px solid var(--teal,#0b625b);background:var(--teal,#0b625b);color:#fff;border-radius:12px;padding:9px 15px;font-size:15px;cursor:pointer}.nt-b.g{background:transparent;color:var(--teal,#0b8f84)}.nt-b.r{background:transparent;border-color:#ef4444;color:#ef4444}.nt-b.s{padding:6px 10px;font-size:13px}' +
      '.nt-tg{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}.nt-tg button{border:1px solid var(--hairline,#ccc);background:transparent;color:inherit;border-radius:999px;padding:6px 12px;font-size:14px;cursor:pointer}.nt-tg button.on{background:var(--teal,#0b625b);border-color:var(--teal,#0b625b);color:#fff}' +
      '.nt-gh{font-size:12px;font-weight:700;color:var(--ink-3,#777);text-transform:uppercase;letter-spacing:.05em;margin:14px 0 4px}' +
      '.nt-er{display:flex;align-items:center;gap:8px;padding:10px 4px;border-bottom:1px solid var(--hairline,#e5e5e5)}.nt-er .nm{flex:1;font-size:16px}' +
      '.nt-ms{margin:8px 0;padding:10px 12px;border-radius:10px;background:var(--teal-soft,#e6f4f1);font-size:14px}.nt-em{color:var(--ink-3,#777);padding:14px 4px;font-size:15px}' +
      '.nt-fi{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--hairline,#eee)}.nt-fi button.nm{flex:1;text-align:left;border:0;background:transparent;color:var(--teal,#0b8f84);font:inherit;cursor:pointer;overflow-wrap:anywhere}.nt-m{font-size:12px;color:var(--ink-3,#777)}' +
      '.nt-kb{position:fixed;left:0;right:0;z-index:70;background:var(--paper,#fff);border-top:1px solid var(--hairline,#ccc);box-shadow:0 -4px 16px rgba(0,0,0,.15);display:none}.nt-kb.on{display:block}' +
      '.nt-kr{display:flex;gap:4px;overflow-x:auto;padding:6px 8px;max-width:720px;margin:0 auto}.nt-kr button{flex:1 0 auto;min-width:44px;height:40px;border:1px solid var(--hairline,#ccc);background:transparent;color:inherit;border-radius:10px;font-size:14px;cursor:pointer;padding:0 10px}.nt-kr.sg button{color:var(--teal,#0b625b);font-weight:600}' +
      '.nt-sh{position:fixed;left:0;right:0;bottom:0;z-index:80;background:var(--paper,#fff);color:var(--ink,#1c1917);border-top:1px solid var(--hairline,#ddd);border-radius:18px 18px 0 0;padding:16px 14px 90px;box-shadow:0 -8px 30px rgba(0,0,0,.25);max-width:720px;margin:0 auto}';
    document.head.appendChild(s);
  }
  function crumbs(it) { var a = [], c = it; while (c && c.p && items[c.p]) { c = items[c.p]; a.unshift(c); } return a; }
  function go(view, id) { st = { view: view, id: id || '' }; clock = null; cur = null; try { history.pushState(null, '', location.pathname + (view === 'all' ? '' : '#' + view + (id ? '=' + encodeURIComponent(id) : ''))); } catch (e) {} render(); window.scrollTo(0, 0); }
  function fromHash() { var h = (location.hash || '').slice(1), m = /^(todo|dates|tags|tag|etags|item)(?:=(.+))?$/.exec(h); st = m ? { view: m[1], id: m[2] ? decodeURIComponent(m[2]) : '' } : { view: 'all', id: '' }; if (st.view === 'item' && !items[st.id]) st = { view: 'all', id: '' }; }
  function dueCount() { return all().filter(function (x) { return !x.x && overdue(x); }).length; }
  function between(pid, after) { var sib = kids(pid, false).filter(function (x) { return !after || x.id !== after.id; }); if (!after) return sib.length ? (sib[sib.length - 1].o || 0) + 1 : 0; var nx = sib.filter(function (x) { return (x.o || 0) > (after.o || 0) || ((x.o || 0) === (after.o || 0) && x.id > after.id); })[0]; return nx ? ((after.o || 0) + (nx.o || 0)) / 2 : (after.o || 0) + 1; }
  function newItem(pid, text, o, k) { var it = { id: uid(), p: pid, t: text || '', b: '', w: '', r: 0, f: [], d: 0, o: o, x: 0, tg: [], k: k ? 1 : 0 }; undo.push(JSON.stringify({ id: it.id, __new: 1 })); save(it); return it; }

  function subbar() {
    var w = mk('div', 'nt-sb'), n = dueCount(), v = st.view;
    [['all', 'All', 'all'], ['todo', 'To-do', 'todo'], ['dates', 'Dates', 'dates'], ['tags', 'Tags', 'tags'], ['etags', 'Edit tags', 'etags']].forEach(function (b) {
      var on = v === b[0] || (b[0] === 'all' && v === 'item') || (b[0] === 'tags' && v === 'tag');
      var e = btn(on ? 'on' : '', b[1], function () { go(b[2]); }); if (b[0] === 'dates' && n) e.appendChild(mk('i', '', String(n))); w.appendChild(e);
    });
    return w;
  }
  function chips(c, it) {
    c.textContent = '';
    (it.tg || []).forEach(function (t) { c.appendChild(btn('', '#' + t, function () { go('tag', t); })); });
    if (it.w) { var m = mk('span', overdue(it) ? 'od' : '', fmt(it.w)); c.appendChild(m); }
    if (it.f && it.f.length) c.appendChild(mk('span', '', 'Files ' + it.f.length));
  }
  function fit(t) { t.style.height = 'auto'; t.style.height = Math.max(34, t.scrollHeight) + 'px'; }
  function takeTags(it, txt) {
    var found = [];
    var t = txt.replace(/(^|\s)#([^\s#]+)/g, function (m, a, g) { g = g.replace(/[.,;:!?]+$/, ''); if (g) found.push(g); return a; }).replace(/\s+$/, '');
    if (found.length) { found.forEach(function (g) { addTag(it, g); }); return t; }
    return txt;
  }
  function commit(it, ta, r) {
    clearTimeout(saveT[it.id]);
    var before = JSON.stringify(it.tg || []), t = takeTags(it, ta.value);
    it.t = t; ta.value = t; save(it); fit(ta);
    var c = r && r.querySelector('.nt-cp'); if (c) chips(c, it);
  }
  function line(it, depth, host, before) {
    var ks = kids(it.id, false), u = ui(), open = !(u.c && u.c[it.id]);
    var r = mk('div', 'nt-ln' + (it.d ? ' dn' : '')); r.style.marginLeft = (depth * 20) + 'px'; r.dataset.id = it.id;
    if (ks.length) r.appendChild(btn('nt-ch', open ? '\u25BE' : '\u25B8', function () { var x = ui(); x.c = x.c || {}; if (open) x.c[it.id] = 1; else delete x.c[it.id]; setUi(x); render(); }, open ? 'Fold' : 'Unfold')); else r.appendChild(mk('span', 'nt-ch'));
    if (it.k) { var cb = mk('input', 'nt-ck'); cb.type = 'checkbox'; cb.checked = !!it.d; cb.setAttribute('aria-label', 'Done'); cb.addEventListener('change', function () { snap(it); it.d = cb.checked ? 1 : 0; save(it); r.className = 'nt-ln' + (it.d ? ' dn' : ''); }); r.appendChild(cb); }
    r.appendChild(btn('nt-dot', '', function () { go('item', it.id); }, 'Open'));
    var ta = mk('textarea', 'nt-tx'); ta.rows = 1; ta.value = it.t || ''; ta.setAttribute('aria-label', 'Line'); ta.setAttribute('enterkeyhint', 'next'); ta.dataset.id = it.id;
    ta.addEventListener('focus', function () { cur = it.id; snap(it); kbShow(); sugUpdate(ta); });
    ta.addEventListener('input', function () { fit(ta); it.t = ta.value; clearTimeout(saveT[it.id]); saveT[it.id] = setTimeout(function () { save(it); }, 500); sugUpdate(ta); });
    ta.addEventListener('keyup', function () { sugUpdate(ta); });
    ta.addEventListener('click', function () { sugUpdate(ta); });
    ta.addEventListener('blur', function () { commit(it, ta, r); setTimeout(kbHideMaybe, 200); });
    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commit(it, ta, r); if (!ta.value && (it.p)) { doOutdent(it); return; } if (!ta.value) return; var n = newItem(it.p, '', between(it.p, it), it.k); focusId = n.id; render(); }
      else if (e.key === 'Backspace' && !ta.value && !(it.tg || []).length && !(it.f || []).length) { e.preventDefault(); var sib = Array.prototype.slice.call(app.querySelectorAll('textarea.nt-tx')), i = sib.indexOf(ta); snap(it); it.x = 1; save(it); focusId = i > 0 ? sib[i - 1].dataset.id : null; render(); }
      else if (e.key === 'Tab') { e.preventDefault(); commit(it, ta, r); if (e.shiftKey) doOutdent(it); else doIndent(it); }
    });
    r.appendChild(ta);
    var c = mk('div', 'nt-cp'); chips(c, it); r.appendChild(c);
    host.insertBefore(r, before || null);
    return r;
  }
  function outline(pid, host) {
    function walk(p, d) { kids(p, false).forEach(function (k) { line(k, d, host); var x = ui(); if (!(x.c && x.c[k.id])) walk(k.id, d + 1); }); }
    walk(pid, 0);
    var th = mk('div', 'nt-ln nt-th'); th.style.marginLeft = '0px';
    var ta = mk('textarea', 'nt-tx'); ta.rows = 1; ta.placeholder = 'Type here'; ta.setAttribute('aria-label', 'Type here'); ta.id = 'nt-th'; ta.setAttribute('enterkeyhint', 'done');
    function add() { var t = ta.value; if (!t.trim()) return; var tmp = { tg: [] }, txt = takeTags(tmp, t), n = newItem(pid, txt, between(pid, null), false); n.tg = tmp.tg; save(n); ta.value = ''; line(n, 0, host, th); fit(ta); }
    ta.addEventListener('input', function () { fit(ta); });
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); add(); } });
    ta.addEventListener('blur', add);
    th.appendChild(mk('span', 'nt-ch')); th.appendChild(mk('span', 'nt-ch')); th.appendChild(ta); host.appendChild(th);
  }
  function doIndent(it) {
    var sib = kids(it.p, false), i = sib.findIndex(function (x) { return x.id === it.id; }); if (i < 1) return;
    var pv = sib[i - 1]; snap(it); it.p = pv.id; it.o = between(pv.id, null); save(it); var x = ui(); if (x.c) { delete x.c[pv.id]; setUi(x); } focusId = it.id; render();
  }
  function doOutdent(it) {
    var par = items[it.p]; if (!par || st.id === it.p) return; snap(it); var np = par.p || ''; it.o = between(np, par); it.p = np; save(it); focusId = it.id; render();
  }

  /* keyboard bar + tag suggestions */
  var kb = null, kr = null, sg = null;
  function curItem() { return cur && items[cur]; }
  function curTa() { return cur && app.querySelector('textarea.nt-tx[data-id="' + cur + '"]'); }
  function kbMk() {
    kb = mk('div', 'nt-kb'); sg = mk('div', 'nt-kr sg'); sg.style.display = 'none'; kr = mk('div', 'nt-kr');
    function kbtn(txt, label, fn) { var b = mk('button', '', txt); b.type = 'button'; b.setAttribute('aria-label', label); b.addEventListener('mousedown', function (e) { e.preventDefault(); }); b.addEventListener('touchstart', function (e) { e.preventDefault(); b._t = 1; fn(); }, { passive: false }); b.addEventListener('click', function () { if (b._t) { b._t = 0; return; } fn(); }); kr.appendChild(b); }
    kbtn('\u21E4', 'Outdent', function () { var it = curItem(); if (it) { var t = curTa(); if (t) commit(it, t, t.parentNode); doOutdent(it); } });
    kbtn('\u21E5', 'Indent', function () { var it = curItem(); if (it) { var t = curTa(); if (t) commit(it, t, t.parentNode); doIndent(it); } });
    kbtn('To-do', 'To-do box', function () { var it = curItem(); if (it) { var t = curTa(); if (t) commit(it, t, t.parentNode); snap(it); it.k = it.k ? 0 : 1; save(it); focusId = it.id; render(); } });
    kbtn('#', 'Tag', function () { var t = curTa(); if (!t) return; var p = t.selectionStart, v = t.value; var pre = v.slice(0, p), sp = (pre && !/\s$/.test(pre)) ? ' ' : ''; t.value = pre + sp + '#' + v.slice(p); var q = p + sp.length + 1; t.setSelectionRange(q, q); t.dispatchEvent(new Event('input')); t.focus(); });
    kbtn('Time', 'Date and time', function () { var it = curItem(); if (it) { var t = curTa(); if (t) commit(it, t, t.parentNode); clock = it.id; render(); } });
    kbtn('File', 'Attach file', function () { var it = curItem(); if (!it) return; var t = curTa(); if (t) commit(it, t, t.parentNode); var i = mk('input'); i.type = 'file'; i.multiple = true; i.addEventListener('change', function () { if (i.files && i.files.length) attach(items[it.id] || it, i.files); }); i.click(); });
    kbtn('Undo', 'Undo', doUndo);
    kb.appendChild(sg); kb.appendChild(kr); return kb;
  }
  function doUndo() {
    var s = undo.pop(); if (!s) return; var o = JSON.parse(s), it = items[o.id];
    if (o.__new) { if (it) { it.x = 1; save(it); } } else { o.x = o.x || 0; save(o); }
    focusId = o.id; render();
  }
  function kbPlace() {
    if (!kb) return; var vv = window.visualViewport, off = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
    kb.style.bottom = (off > 50 ? off : 84) + 'px';
  }
  function kbShow() { if (!kb) return; kb.classList.add('on'); kbPlace(); }
  function kbHideMaybe() { var a = document.activeElement; if (a && a.matches && a.matches('textarea.nt-tx') && a.dataset.id) return; if (kb) kb.classList.remove('on'); sg && (sg.style.display = 'none'); }
  function sugUpdate(ta) {
    if (!sg) return; var it = items[ta.dataset.id]; if (!it) return;
    var pre = ta.value.slice(0, ta.selectionStart || 0), m = /(^|\s)#([^\s#]*)$/.exec(pre);
    if (!m) { sg.style.display = 'none'; return; }
    var q = m[2].toLowerCase(), list = tagList().filter(function (t) { return t.toLowerCase().indexOf(q) === 0 && (it.tg || []).indexOf(t) < 0; }).slice(0, 8);
    sg.textContent = '';
    function pick(tag) { var v = ta.value, p = ta.selectionStart, start = p - m[2].length - 1, nv = (v.slice(0, start) + v.slice(p)).replace(/\s{2,}/g, ' '); addTag(it, tag); it.t = nv.replace(/\s+$/, ''); ta.value = it.t; save(it); var c = ta.parentNode.querySelector('.nt-cp'); if (c) chips(c, it); fit(ta); sg.style.display = 'none'; ta.focus(); }
    list.forEach(function (t) { var b = mk('button', '', '#' + t); b.type = 'button'; b.addEventListener('mousedown', function (e) { e.preventDefault(); }); b.addEventListener('touchstart', function (e) { e.preventDefault(); b._t = 1; pick(t); }, { passive: false }); b.addEventListener('click', function () { if (b._t) { b._t = 0; return; } pick(t); }); sg.appendChild(b); });
    if (q && tagList().indexOf(m[2]) < 0) { var nb = mk('button', '', '+ new #' + m[2]); nb.type = 'button'; nb.addEventListener('mousedown', function (e) { e.preventDefault(); }); nb.addEventListener('touchstart', function (e) { e.preventDefault(); nb._t = 1; pick(m[2]); }, { passive: false }); nb.addEventListener('click', function () { if (nb._t) { nb._t = 0; return; } pick(m[2]); }); sg.appendChild(nb); }
    sg.style.display = sg.firstChild ? 'flex' : 'none';
  }

  function plain(it, host) {
    var r = mk('div', 'nt-er' + (it.d ? ' dn' : ''));
    if (it.k) { var cb = mk('input', 'nt-ck'); cb.type = 'checkbox'; cb.checked = !!it.d; cb.addEventListener('change', function () { it.d = cb.checked ? 1 : 0; save(it); render(); }); r.appendChild(cb); }
    var t = btn('nm', it.t || 'Untitled', function () { go('item', it.id); }); t.style.cssText = 'flex:1;text-align:left;border:0;background:transparent;color:inherit;font:inherit;font-size:16px;cursor:pointer;padding:6px 0;overflow-wrap:anywhere' + (it.d ? ';text-decoration:line-through;opacity:.5' : ''); r.appendChild(t);
    var c = mk('div', 'nt-cp'); chips(c, it); r.appendChild(c); host.appendChild(r);
  }
  function sortW(a, b) { return (a.w || 'z').localeCompare(b.w || 'z'); }
  function today0() { var d = new Date(); d.setHours(23, 59, 59, 999); return d.getTime(); }
  function allView() {
    var w = mk('div', 'nt'); w.appendChild(subbar()); if (msg) w.appendChild(mk('div', 'nt-ms', msg));
    var box = mk('div'); outline('', box); w.appendChild(box);
    var ar = all().filter(function (x) { return x.x && (x.t || '').trim(); });
    if (ar.length) { w.appendChild(btn('nt-b g s', showArch ? 'Hide archived (' + ar.length + ')' : 'Show archived (' + ar.length + ')', function () { showArch = !showArch; render(); })); if (showArch) ar.forEach(function (x) { var r = mk('div', 'nt-er'); r.appendChild(mk('span', 'nm', x.t)); r.appendChild(btn('nt-b g s', 'Restore', function () { x.x = 0; var p = items[x.p]; if (p && p.x) x.p = ''; save(x); render(); })); w.appendChild(r); }); }
    return w;
  }
  function itemView(it) {
    var w = mk('div', 'nt'), par = it.p && items[it.p]; w.appendChild(subbar());
    var bc = mk('div', 'nt-bc'); bc.appendChild(btn('', 'Notes', function () { go('all'); })); crumbs(it).forEach(function (c) { bc.appendChild(mk('span', '', '>')); bc.appendChild(btn('', c.t || 'Untitled', function () { go('item', c.id); })); }); w.appendChild(bc);
    if (msg) w.appendChild(mk('div', 'nt-ms', msg));
    var ti = mk('textarea', 'nt-tx nt-ti'); ti.rows = 1; ti.value = it.t || ''; ti.placeholder = 'Title'; ti.setAttribute('aria-label', 'Title'); ti.addEventListener('input', function () { fit(ti); it.t = ti.value; clearTimeout(saveT[it.id]); saveT[it.id] = setTimeout(function () { save(it); }, 500); }); ti.addEventListener('blur', function () { commit(it, ti, null); render(); }); w.appendChild(ti);
    var c1 = mk('div', 'nt-card'); c1.appendChild(mk('h4', '', 'Tags and time'));
    var tg = mk('div', 'nt-tg'); (it.tg || []).forEach(function (t) { tg.appendChild(btn('on', '#' + t + ' \u00D7', function () { snap(it); it.tg = it.tg.filter(function (x) { return x !== t; }); save(it); render(); }, 'Remove tag ' + t)); }); c1.appendChild(tg);
    var ti2 = mk('input', 'nt-in'); ti2.placeholder = 'Add tag (type a word, press Enter)'; ti2.setAttribute('aria-label', 'Add tag'); ti2.setAttribute('list', 'nt-tl'); var dl = mk('datalist'); dl.id = 'nt-tl'; tagList().forEach(function (t) { var o = mk('option'); o.value = t; dl.appendChild(o); }); c1.appendChild(dl);
    ti2.addEventListener('keydown', function (e) { if (e.key === 'Enter') { var v = ti2.value.trim().replace(/^#/, '').replace(/\s+/g, '-'); if (v) { snap(it); addTag(it, v); save(it); render(); } } }); c1.appendChild(ti2);
    var dt = mk('input', 'nt-in'); dt.type = 'datetime-local'; dt.style.marginTop = '8px'; dt.value = it.w || ''; dt.setAttribute('aria-label', 'Date and time'); dt.addEventListener('change', function () { snap(it); it.w = dt.value; it.r = dt.value ? 1 : 0; save(it); }); c1.appendChild(dt);
    var bt = mk('div'); bt.style.cssText = 'display:flex;gap:8px;margin-top:8px;flex-wrap:wrap';
    bt.appendChild(btn('nt-b g s', it.k ? 'Remove to-do box' : 'Make a to-do', function () { snap(it); it.k = it.k ? 0 : 1; save(it); render(); }));
    if (it.w) bt.appendChild(btn('nt-b g s', 'Clear date', function () { snap(it); it.w = ''; save(it); render(); })); c1.appendChild(bt); w.appendChild(c1);
    var c3 = mk('div', 'nt-card'); c3.appendChild(mk('h4', '', 'Files (saved in your Dropbox)'));
    (it.f || []).forEach(function (fl, i) { var r = mk('div', 'nt-fi'); r.appendChild(btn('nm', fl.n, function () { openFile(fl); })); r.appendChild(mk('span', 'nt-m', fl.s ? (fl.s > 1048576 ? (fl.s / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(fl.s / 1024)) + ' KB') : '')); r.appendChild(btn('nt-b g s', 'Remove', function () { if (!confirm('Remove this file from the note? It stays in your Dropbox.')) return; it.f.splice(i, 1); save(it); render(); })); c3.appendChild(r); });
    var inp = mk('input'); inp.type = 'file'; inp.multiple = true; inp.style.display = 'none'; inp.addEventListener('change', function () { if (inp.files && inp.files.length) attach(it, inp.files); });
    c3.appendChild(inp); var ab = btn('nt-b', 'Attach file', function () { inp.click(); }); ab.style.marginTop = '8px'; c3.appendChild(ab); w.appendChild(c3);
    if (it.b || true) { var c2 = mk('div', 'nt-card'); c2.appendChild(mk('h4', '', 'Details')); var ta = mk('textarea'); ta.value = it.b || ''; ta.setAttribute('aria-label', 'Details'); ta.addEventListener('change', function () { it.b = ta.value; save(it); }); c2.appendChild(ta); w.appendChild(c2); }
    var box = mk('div'); box.style.marginTop = '10px'; outline(it.id, box); w.appendChild(box);
    w.appendChild(btn('nt-b r', 'Archive this line', function () { if (!confirm('Archive this line and everything inside? You can restore it from Archived.')) return; arch(it, 1); go(par ? 'item' : 'all', par ? par.id : ''); }));
    return w;
  }
  function arch(it, v) { it.x = v; save(it); kids(it.id, false).forEach(function (k) { arch(k, v); }); }
  function todoView() {
    var w = mk('div', 'nt'); w.appendChild(subbar());
    var tags = {}; all().filter(function (x) { return x.k && !x.x; }).forEach(function (x) { (x.tg || []).forEach(function (t) { tags[t] = 1; }); });
    var fl = mk('div', 'nt-tg'); fl.appendChild(btn(!tfilter ? 'on' : '', 'All', function () { tfilter = ''; render(); })); Object.keys(tags).sort().forEach(function (t) { fl.appendChild(btn(tfilter === t ? 'on' : '', '#' + t, function () { tfilter = t; render(); })); }); w.appendChild(fl);
    var L = all().filter(function (x) { return x.k && !x.x && (!tfilter || (x.tg || []).indexOf(tfilter) >= 0); }).sort(sortW), end = today0();
    var g = [['Today', function (x) { return !x.d && x.w && new Date(x.w).getTime() <= end; }], ['No date', function (x) { return !x.d && !x.w; }], ['Later', function (x) { return !x.d && x.w && new Date(x.w).getTime() > end; }], ['Done', function (x) { return x.d; }]];
    var any = false; g.forEach(function (gr) { var rows = L.filter(gr[1]); if (!rows.length) return; any = true; w.appendChild(mk('div', 'nt-gh', gr[0])); rows.forEach(function (x) { plain(x, w); }); });
    if (!any) w.appendChild(mk('div', 'nt-em', 'No to-dos yet. On any line tap To-do above the keyboard.'));
    return w;
  }
  function datesView() {
    var w = mk('div', 'nt'); w.appendChild(subbar()); var L = all().filter(function (x) { return x.w && !x.x; }).sort(sortW), end = today0();
    var g = [['Overdue', function (x) { return !x.d && new Date(x.w).getTime() <= now(); }], ['Today', function (x) { var t = new Date(x.w).getTime(); return !x.d && t > now() && t <= end; }], ['Later', function (x) { return !x.d && new Date(x.w).getTime() > end; }], ['Done', function (x) { return x.d; }]];
    var any = false; g.forEach(function (gr) { var rows = L.filter(gr[1]); if (!rows.length) return; any = true; w.appendChild(mk('div', 'nt-gh', gr[0])); rows.forEach(function (x) { plain(x, w); }); });
    if (!any) w.appendChild(mk('div', 'nt-em', 'No dates yet. Tap Time above the keyboard on any line.'));
    w.appendChild(mk('div', 'nt-em', 'Dates show here while the app is open. They do not pop up when the site is closed.'));
    return w;
  }
  function tagsView() {
    var w = mk('div', 'nt'); w.appendChild(subbar()); var m = tagMap(), ks = Object.keys(m).sort();
    if (!ks.length) w.appendChild(mk('div', 'nt-em', 'No tags yet. Type # on a line.'));
    var fl = mk('div', 'nt-tg'); ks.forEach(function (t) { fl.appendChild(btn('', '#' + t + ' (' + m[t] + ')', function () { go('tag', t); })); }); w.appendChild(fl); return w;
  }
  function tagView(t) {
    var w = mk('div', 'nt'); w.appendChild(subbar()); w.appendChild(mk('div', 'nt-gh', '#' + t));
    var L = all().filter(function (x) { return !x.x && (x.tg || []).indexOf(t) >= 0; }); if (!L.length) w.appendChild(mk('div', 'nt-em', 'Nothing with this tag.')); L.forEach(function (x) { plain(x, w); }); return w;
  }
  function etagsView() {
    var w = mk('div', 'nt'); w.appendChild(subbar()); var m = tagMap(), ks = Object.keys(m).sort();
    var add = mk('div'); add.style.cssText = 'display:flex;gap:8px;margin:6px 0'; var ai = mk('input', 'nt-in'); ai.placeholder = 'New tag'; ai.setAttribute('aria-label', 'New tag');
    function doAdd() { var v = ai.value.trim().replace(/^#/, '').replace(/\s+/g, '-'); if (!v) return; var r = items[REG], l = ((r && r.tg) || []).slice(); if (l.indexOf(v) < 0) l.push(v); setReg(l); render(); }
    ai.addEventListener('keydown', function (e) { if (e.key === 'Enter') doAdd(); }); add.appendChild(ai); add.appendChild(btn('nt-b', 'Add', doAdd)); w.appendChild(add);
    if (!ks.length) w.appendChild(mk('div', 'nt-em', 'No tags yet.'));
    ks.forEach(function (t) {
      var r = mk('div', 'nt-er'); r.appendChild(mk('span', 'nm', '#' + t)); r.appendChild(mk('span', 'nt-m', m[t] + (m[t] === 1 ? ' line' : ' lines')));
      r.appendChild(btn('nt-b g s', 'Rename', function () {
        var n = prompt('New name for #' + t + ' (use an existing tag name to merge)', t); if (n == null) return; n = n.trim().replace(/^#/, '').replace(/\s+/g, '-'); if (!n || n === t) return;
        all().forEach(function (it) { if ((it.tg || []).indexOf(t) >= 0) { it.tg = it.tg.filter(function (x) { return x !== t; }); addTag(it, n); save(it); } });
        var rg = items[REG], l = ((rg && rg.tg) || []).filter(function (x) { return x !== t; }); if (l.indexOf(n) < 0 && ((rg && rg.tg) || []).indexOf(t) >= 0) l.push(n); setReg(l); render();
      }));
      r.appendChild(btn('nt-b r s', 'Delete', function () {
        if (!confirm('Delete tag #' + t + '? Your lines stay. Only the tag is removed.')) return;
        all().forEach(function (it) { if ((it.tg || []).indexOf(t) >= 0) { it.tg = it.tg.filter(function (x) { return x !== t; }); save(it); } });
        var rg = items[REG]; setReg(((rg && rg.tg) || []).filter(function (x) { return x !== t; })); render();
      }));
      w.appendChild(r);
    });
    return w;
  }
  function clockView() {
    var it = items[clock]; if (!it) return null;
    var d = mk('div', 'nt-sh'); d.setAttribute('role', 'dialog'); d.appendChild(mk('b', '', 'Date and time: ' + (it.t || 'this line')));
    var dt = mk('input', 'nt-in'); dt.type = 'datetime-local'; dt.value = it.w || ''; dt.style.margin = '10px 0'; dt.setAttribute('aria-label', 'Date and time'); d.appendChild(dt);
    var r = mk('div'); r.style.cssText = 'display:flex;gap:10px'; function done() { var id = clock; clock = null; focusId = id; render(); }
    r.appendChild(btn('nt-b', 'Set', function () { snap(it); it.w = dt.value || ''; it.r = it.w ? 1 : 0; save(it); done(); }));
    r.appendChild(btn('nt-b g', 'Clear', function () { snap(it); it.w = ''; save(it); done(); }));
    r.appendChild(btn('nt-b g', 'Close', done)); d.appendChild(r); return d;
  }
  function render() {
    load(); css(); blobs.length = 0; var y = window.pageYOffset;
    app.textContent = '';
    var v = st.view, it = v === 'item' ? items[st.id] : null, view = v === 'todo' ? todoView() : v === 'dates' ? datesView() : v === 'tags' ? tagsView() : v === 'tag' ? tagView(st.id) : v === 'etags' ? etagsView() : (it ? itemView(it) : allView());
    app.appendChild(view); app.appendChild(kbMk());
    var cv = clock ? clockView() : null; if (cv) app.appendChild(cv);
    app.querySelectorAll('textarea.nt-tx').forEach(fit);
    if (focusId) { var t = app.querySelector('textarea.nt-tx[data-id="' + focusId + '"]'); focusId = null; if (t) { t.focus(); try { t.setSelectionRange(t.value.length, t.value.length); } catch (e) {} } }
    else window.scrollTo(0, y);
  }
  function boot() {
    seed(); load(); fromHash(); render();
    window.addEventListener('popstate', function () { fromHash(); render(); });
    window.addEventListener('hashchange', function () { fromHash(); render(); });
    if (window.visualViewport) { visualViewport.addEventListener('resize', kbPlace); visualViewport.addEventListener('scroll', kbPlace); }
    function busy() { var a = document.activeElement; return a && a.matches && a.matches('input,textarea,select'); }
    setInterval(function () { if (!clock && document.visibilityState === 'visible' && !busy()) render(); }, 30000);
    var tries = 0, t = setInterval(function () {
      var G = window.GermanSync;
      if (G && G.register) { clearInterval(t); G.register({ id: 'notes', prefix: PFX, strategy: 'newest' }); try { G.on(function () { if (!clock && !busy()) render(); }); G.syncNow(); } catch (e) {} }
      else if (++tries > 100) clearInterval(t);
    }, 150);
  }
  boot();
})();
