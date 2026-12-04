/* Download Manager: audio and training videos are saved on this device only when you press Download. Pages and code are automatic. */
(function () {
  'use strict';
  var app = document.getElementById('app'); if (!app) return;
  var MC = 'german-media-v1', PAGES_MB = 85;
  function h(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function mb(b) { var m = b / 1000000; return (m >= 100 ? Math.round(m) : m >= 10 ? Math.round(m * 10) / 10 : Math.round(m * 10) / 10) + ' MB'; }
  function abs(p) { return new URL(p, document.baseURI).href; }
  var css = h('style'); css.textContent = '.dm{max-width:640px;margin:0 auto;padding:12px 14px 90px;color:var(--ink,#1c1d1f)}.dm h1{font-size:26px;margin:14px 0 6px}.dm .card{background:var(--card,rgba(0,0,0,.035));border:1px solid var(--hairline,#d3d3d0);border-radius:16px;padding:12px 14px;margin:10px 0}'
    + 'html.sn-dark .dm .card{background:#1f2022;border-color:#3a3a3b}.dm small{color:var(--ink-3,#5a5d62);font-size:12px}.dm .meter{display:flex;height:8px;border-radius:6px;overflow:hidden;background:rgba(127,127,127,.2);margin:8px 0}.dm .meter i{display:block;height:100%}'
    + '.dm .sw{display:flex;gap:6px;margin:12px 0}.dm .sw button{flex:1;min-height:44px;border-radius:12px;border:1px solid var(--hairline,#d3d3d0);background:transparent;color:inherit;font:600 15px system-ui,sans-serif}.dm .sw button.on{background:var(--teal,#0b625b);color:#fff;border-color:transparent}html.sn-dark .dm .sw button.on{background:#5eead4;color:#0b2b28}'
    + '.dm .hd{display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer;background:none;border:0;width:100%;text-align:left;color:inherit;font:inherit;padding:0}.dm .hd b{font-size:17px}.dm .hd .t{flex:1}.dm .hd svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;transition:transform .15s}.dm .hd[aria-expanded=true] svg{transform:rotate(180deg)}'
    + '.dm .row{display:flex;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--hairline,#d3d3d0)}.dm .row .n{flex:1;min-width:0;font-size:14px;line-height:1.3}.dm .row .z{font-size:12px;color:var(--ink-3,#5a5d62);white-space:nowrap}'
    + '.dm .b{min-width:92px;min-height:40px;border-radius:10px;border:1px solid var(--teal,#0b625b);background:transparent;color:var(--teal,#0b625b);font:600 14px system-ui,sans-serif}.dm .b.del{border-color:#b3261e;color:#b3261e}.dm .b[disabled]{opacity:.6}html.sn-dark .dm .b{border-color:#5eead4;color:#5eead4}html.sn-dark .dm .b.del{border-color:#ff8a80;color:#ff8a80}';
  var IDX = null, have = {}, tab = 'learning', openSec = {}, busy = {}, msg = {};
  function sizeOf(fs) { var s = 0; fs.forEach(function (f) { s += IDX.files[f] || 0; }); return s; }
  function cachedBytes(fs) { var s = 0; fs.forEach(function (f) { if (have[f]) s += IDX.files[f] || 0; }); return s; }
  function isAll(fs) { for (var i = 0; i < fs.length; i++) if (!have[fs[i]]) return false; return fs.length > 0; }
  function refresh() {
    if (!window.caches) { have = {}; return Promise.resolve(); }
    return caches.open(MC).then(function (c) { return c.keys(); }).then(function (ks) {
      have = {}; var base = new URL(document.baseURI).href;
      ks.forEach(function (r) { if (r.url.indexOf(base) === 0) have[r.url.slice(base.length)] = 1; });
    }).catch(function () { have = {}; });
  }
  function download(id, fs) {
    if (busy[id]) return; busy[id] = { done: 0, total: fs.length }; msg[id] = ''; draw();
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
    caches.open(MC).then(function (c) {
      var todo = fs.filter(function (f) { return !have[f]; }), i = 0, fail = 0;
      function one() {
        if (i >= todo.length) return Promise.resolve();
        var f = todo[i++];
        return fetch(abs(f), { credentials: 'same-origin' }).then(function (r) {
          if (!r.ok || r.status !== 200) throw new Error('http'); return c.put(abs(f), r).then(function () { have[f] = 1; });
        }).catch(function () { fail++; }).then(function () { busy[id].done++; if (busy[id].done % 3 === 0) draw(); return one(); });
      }
      busy[id].total = todo.length;
      return Promise.all([one(), one(), one()]).then(function () { return fail; });
    }).then(function (fail) { delete busy[id]; msg[id] = fail ? 'Some files failed. Tap Download to retry.' : ''; return refresh(); }, function () { delete busy[id]; msg[id] = 'Not saved. No space or no connection.'; }).then(draw);
  }
  function del(id, fs) {
    caches.open(MC).then(function (c) { return Promise.all(fs.map(function (f) { return c.delete(abs(f)); })); }).then(refresh).then(draw);
  }
  function rowFor(id, name, fs, extra) {
    var r = h('div', 'row'), n = h('div', 'n', name); n.setAttribute('dir', 'auto'); if (extra) { var sm = h('small', '', ' ' + extra); n.appendChild(sm); }
    if (msg[id]) { n.appendChild(h('div', '')).appendChild(h('small', '', msg[id])); }
    r.appendChild(n); r.appendChild(h('div', 'z', mb(sizeOf(fs))));
    var b = h('button', 'b'); b.type = 'button';
    if (busy[id]) { b.disabled = true; b.textContent = Math.round(100 * busy[id].done / Math.max(1, busy[id].total)) + '%'; }
    else if (isAll(fs)) { b.className = 'b del'; b.textContent = 'Delete'; b.addEventListener('click', function () { del(id, fs); }); }
    else { b.textContent = cachedBytes(fs) ? 'Resume' : 'Download'; b.addEventListener('click', function () { download(id, fs); }); }
    r.appendChild(b); return r;
  }
  function section(id, title, sub, bodyFn) {
    var c = h('div', 'card'), hd = h('button', 'hd'); hd.type = 'button'; hd.setAttribute('aria-expanded', openSec[id] ? 'true' : 'false');
    var t = h('div', 't'); t.appendChild(h('b', '', title)); t.appendChild(document.createTextNode(' ')); t.appendChild(h('small', '', sub)); hd.appendChild(t);
    hd.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>');
    hd.addEventListener('click', function () { openSec[id] = !openSec[id]; draw(); }); c.appendChild(hd);
    if (openSec[id]) bodyFn(c); return c;
  }
  function allOf(units) { var s = {}; units.forEach(function (u) { u.files.forEach(function (f) { s[f] = 1; }); }); return Object.keys(s); }
  function draw() {
    if (!IDX) return;
    var y = window.scrollY, root = h('div', 'dm'); root.appendChild(h('h1', '', 'Download Manager'));
    var L = allOf(Object.keys(IDX.learning).reduce(function (a, k) { return a.concat(IDX.learning[k].units); }, [])), T = IDX.training.all.files;
    var la = cachedBytes(L), tv = cachedBytes(T), pg = PAGES_MB * 1000000, tot = la + tv + pg;
    var sc = h('div', 'card'); sc.appendChild(h('b', '', 'Storage used on this phone: ' + mb(tot)));
    var mt = h('div', 'meter'); [[pg, '#0b625b'], [la, '#5eead4'], [tv, '#9ad7cf']].forEach(function (p) { var i = h('i'); i.style.width = (100 * p[0] / tot) + '%'; i.style.background = p[1]; mt.appendChild(i); }); sc.appendChild(mt);
    sc.appendChild(h('small', '', 'Pages ' + PAGES_MB + ' MB (always on) \u00b7 Audio ' + mb(la) + ' \u00b7 Training videos ' + mb(tv))); root.appendChild(sc);
    var sw = h('div', 'sw'); [['learning', 'Learning'], ['training', 'Training']].forEach(function (p) { var b = h('button', tab === p[0] ? 'on' : '', p[1]); b.type = 'button'; b.addEventListener('click', function () { tab = p[0]; draw(); }); sw.appendChild(b); }); root.appendChild(sw);
    if (tab === 'learning') {
      var pc = h('div', 'card'); var pr = h('div', 'row'); pr.style.border = '0'; pr.style.padding = '0'; var pn = h('div', 'n'); pn.appendChild(h('b', '', 'Pages and code')); pn.appendChild(h('div', '')).appendChild(h('small', '', 'Every lesson, exercise and exam page. They download by themselves. The list below is for AUDIO only.')); pr.appendChild(pn); pr.appendChild(h('div', 'z', PAGES_MB + ' MB')); pr.appendChild(h('div', 'z', 'Always')); pc.appendChild(pr); root.appendChild(pc);
      Object.keys(IDX.learning).forEach(function (k) {
        var lv = IDX.learning[k], fs = allOf(lv.units);
        root.appendChild(section('l-' + k, lv.title, 'audio, ' + mb(sizeOf(fs)) + ' total', function (c) {
          c.appendChild(rowFor('c-' + k, 'Whole ' + lv.title + ' course', fs));
          lv.units.forEach(function (u) { c.appendChild(rowFor(u.id, u.title, u.files)); });
        }));
      });
    } else {
      var T2 = IDX.training;
      root.appendChild(section('t-groups', 'Videos by muscle group', T2.groups.length + ' groups', function (c) { T2.groups.forEach(function (g) { c.appendChild(rowFor('g-' + g.id, g.title, g.files, g.n + (g.n === 1 ? ' video' : ' videos'))); }); }));
      root.appendChild(section('t-work', 'One workout', T2.workouts.length + ' workouts', function (c) { T2.workouts.forEach(function (w) { c.appendChild(rowFor(w.id, w.title, w.files, w.n + (w.n === 1 ? ' video' : ' videos'))); }); }));
      root.appendChild(section('t-all', 'All training videos', mb(sizeOf(T2.all.files)), function (c) { c.appendChild(rowFor('t-all', 'All training videos', T2.all.files, T2.all.files.length + ' files')); }));
    }
    app.textContent = ''; app.appendChild(css); app.appendChild(root); window.scrollTo(0, y);
  }
  app.textContent = ''; app.appendChild(h('p', 'loading', 'Loading\u2026'));
  /* self-heal: keep the piece list in the offline copy (the worker saves what it fetches) */
  try { fetch('data/training-media.json', { cache: 'no-cache' }).catch(function () {}); fetch('data/training-posters.json').catch(function () {}); } catch (e) {}
  fetch('data/downloads-index.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { IDX = j; return refresh(); }).then(draw).catch(function () { app.textContent = 'Could not load the list. Try again.'; });
})();
