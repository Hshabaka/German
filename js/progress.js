/* My progress: one summary of everything saved on this device (lessons, practice, training, exam) and the place that syncs it.
   Reads local data only. Lesson pages keep saving locally as before. */
(function () {
  'use strict';
  var app = document.getElementById('app'); if (!app) return;
  function h(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function get(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function fmt(t) { var d = new Date(t); try { return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return d.toISOString().slice(0, 16); } }
  var css = 'html:root:root:root{--pg-cd:#e9e9e6;--pg-tx:#1f2022;--pg-ac:#0b625b;--pg-mu:#5f6165;--pg-bd:#d3d3cf;--pg-ok:#0b7a43;--pg-no:#b4310d;--pg-on:#fff}'
    + 'html.sn-dark:root:root:root{--pg-cd:#1f2022;--pg-tx:#ececea;--pg-ac:#5eead4;--pg-mu:#a3a5a9;--pg-bd:#3b3c40;--pg-ok:#4ade80;--pg-no:#fb923c;--pg-on:#0f1f1d}'
    + 'html:root:root:root main.pg{max-width:640px;margin:0 auto;padding:14px 14px 90px;color:var(--pg-tx);line-height:1.5}'
    + 'html:root:root:root .pg h2{font-size:24px;margin:8px 0 4px}html:root:root:root .pg .pg-p{margin:2px 0 12px;color:var(--pg-mu)}'
    + 'html:root:root:root .pg-card{background:var(--pg-cd);border:1px solid var(--pg-bd);border-radius:14px;padding:12px 14px;margin:10px 0}'
    + 'html:root:root:root .pg-t{font-size:12px;font-weight:800;color:var(--pg-mu);letter-spacing:.02em}'
    + 'html:root:root:root .pg-r{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--pg-bd)}html:root:root:root .pg-r:last-child{border:0}html:root:root:root .pg-r b{font-weight:800}html:root:root:root .pg-r span{color:var(--pg-mu)}'
    + 'html:root:root:root .pg-s{margin:6px 0 2px;font-weight:700}html:root:root:root .pg-s:before{content:"";display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:8px;background:var(--pg-mu)}html:root:root:root .pg-s.ok:before{background:var(--pg-ok)}html:root:root:root .pg-s.warn:before{background:var(--pg-no)}'
    + 'html:root:root:root .pg-ar{margin:6px 0 0;color:var(--pg-mu);font-size:15px;line-height:1.6}'
    + 'html:root:root:root .pg-row{display:flex;gap:10px}html:root:root:root .pg-row button,html:root:root:root .pg-row a{flex:1;min-height:48px;margin-top:12px;border-radius:12px;border:2px solid var(--pg-ac);background:var(--pg-ac);color:var(--pg-on);font:inherit;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;text-decoration:none}'
    + 'html:root:root:root .pg-row .o{background:none;color:var(--pg-ac)}html:root:root:root .pg-row button:disabled{opacity:.55}';
  var st = h('style'); st.textContent = css; document.head.appendChild(st);
  function lessons() {
    var lv = { a1: [0, 0, 0], a2: [0, 0, 0], b1: [0, 0, 0] };
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i), m = k.match(/^german-site\.progress\.(?:v1|s\d+\.v1|(a2|b1)s[0-9a-z]+\.v1)$/); if (!m) continue;
      var d = get(k, null); if (!d) continue; var l = m[1] || 'a1', t = Object.keys(d.tracker || {}).length, a = Object.keys(d.answers || {}).length;
      if (t || a) { lv[l][0]++; lv[l][1] += t; lv[l][2] += a; }
    }
    return lv;
  }
  function card(title) { var c = h('div', 'pg-card'); c.appendChild(h('div', 'pg-t', title)); return c; }
  function row(c, a, b) { var r = h('div', 'pg-r'); r.appendChild(h('b', '', a)); r.appendChild(h('span', '', b)); c.appendChild(r); }
  var m = h('main', 'pg'); app.textContent = ''; app.appendChild(m);
  var sc = h('div', ''); var body = h('div', '');
  function paintSummary() {
    body.textContent = '';
    m.appendChild(body);
    var L = lessons(), c = card('LESSONS');
    ['a1', 'a2', 'b1'].forEach(function (k) { row(c, k.toUpperCase(), L[k][0] ? L[k][0] + ' lessons started \u00b7 ' + L[k][1] + ' steps ticked \u00b7 ' + L[k][2] + ' answers' : 'Nothing yet'); });
    body.appendChild(c);
    var pr = get('german-a1-progress', {}), c2 = card('A1 PRACTICE'); row(c2, 'Saved items', String(Object.keys(pr).length)); body.appendChild(c2);
    var hs = get('german-exam.history.v1', []), nbk = Object.keys(get('german-exam.notebook.v1', {})).length, rv = get('german-exam.review.v1', {}), now = Date.now(), due = 0, lrn = 0, stk = 0;
    Object.keys(rv).forEach(function (id) { var x = rv[id]; if (x.box >= 3) stk++; else { lrn++; if (x.due <= now) due++; } });
    var c3 = card('TRAINING & EXAM');
    row(c3, 'Attempts', hs.length ? hs.length + ' \u00b7 last ' + hs[0].pct + '% (' + fmt(hs[0].t) + ')' : 'None yet');
    row(c3, 'Mistakes notebook', nbk + (nbk === 1 ? ' mistake' : ' mistakes'));
    row(c3, 'Review cards', due + ' due \u00b7 ' + (lrn - due) + ' later \u00b7 ' + stk + ' stuck');
    body.appendChild(c3);
  }
  m.appendChild(h('h2', '', 'My progress'));
  var sync = card('SYNC'); var line = h('p', 'pg-s'); var row2 = h('div', 'pg-row'); sync.appendChild(line); sync.appendChild(row2); m.appendChild(sync);
  paintSummary();
  function paint(g) {
    var x = g ? g.status() : { ready: false }; row2.textContent = '';
    var cls = (x.signedIn && !x.err && !x.conflict) ? 'ok' : ((x.err && x.err !== 'out') || x.conflict ? 'warn' : '');
    line.className = 'pg-s ' + cls;
    if (!x.ready) { line.textContent = 'Not available.'; return; }
    function b(t, c, f) { var e = h('button', c, t); e.type = 'button'; e.addEventListener('click', f); row2.appendChild(e); return e; }
    if (!x.signedIn) { line.textContent = 'Not signed in.'; var a = h('a', '', 'Sign in'); a.href = './#user'; row2.appendChild(a); return; }
    line.textContent = x.conflict ? 'Choose a version.' : x.busy ? 'Syncing\u2026' : x.err === 'offline' ? 'Offline.' : (x.err && x.err !== 'out') ? x.err : (x.last ? 'Synced \u00b7 ' + fmt(x.last) : 'Signed in. Waiting for the first sync.');
    b('Sync now', 'o', function () { g.syncNow(); }).disabled = !!x.busy;
  }
  var tries = 0;
  (function wait() {
    var g = window.GermanSync;
    if (!g) { if (++tries < 40) setTimeout(wait, 100); return; }
    g.on(function (e) { paint(g); if (e.type === 'change' || e.type === 'status') paintSummary(); });
    paint(g);
    if (/[?&]sync=1/.test(location.search)) {
      var ret = null; try { ret = sessionStorage.getItem('german-sync.ret'); sessionStorage.removeItem('german-sync.ret'); } catch (e) {}
      try { history.replaceState(null, '', location.pathname); } catch (e) {}
      g.syncNow().then(function () { var x = g.status(); if (ret && !x.conflict) setTimeout(function () { location.href = ret; }, x.err ? 1500 : 500); });
    }
  })();
})();
