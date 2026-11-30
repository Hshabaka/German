(function () {
  'use strict';
  var LV = (document.body.getAttribute('data-level') || 'a1').toLowerCase();
  var NAME = LV.toUpperCase();
  var app = document.getElementById('app');
  var st = document.createElement('style');
  st.textContent = ''
    + '.fp{max-width:720px;margin:0 auto;padding:16px 14px 110px}'
    + '.fp h1{font-size:22px;line-height:1.25;margin:6px 0 4px;color:var(--ink,#1c1917)}'
    + '.fp .fp-sub{margin:0 0 12px;color:var(--ink-3,#6b625a);font-size:14px}'
    + '.fp .fp-jump{display:block;width:100%;min-height:44px;margin:0 0 14px;padding:0 12px;border:1px solid var(--hairline,#e7ded4);border-radius:12px;background:var(--paper,#fffdfb);color:var(--ink,#1c1917);font:inherit;font-size:15px}'
    + '.fp .fp-card{margin:0 0 12px;padding:12px 12px 8px;border:1px solid var(--hairline,#e7ded4);border-radius:14px;background:var(--paper,#fffdfb);scroll-margin-top:56px}'
    + '.fp .fp-head{display:flex;align-items:flex-start;gap:10px;margin:0 0 6px}'
    + '.fp .fp-code{flex:none;padding:2px 9px;border-radius:999px;background:var(--teal-soft,#d9efe9);color:#0f766e;font-size:12px;font-weight:700;line-height:20px;white-space:nowrap}'
    + '.fp .fp-title{flex:1;min-width:0;color:var(--ink,#1c1917);font-size:15px;font-weight:700;line-height:1.4;text-decoration:none;unicode-bidi:plaintext;text-align:start}'
    + '.fp .fp-file{display:flex;align-items:center;gap:10px;min-height:48px;margin:0 0 6px;padding:6px 12px;border:1px solid var(--hairline,#e7ded4);border-radius:10px;color:var(--ink,#1c1917);text-decoration:none;font-size:14px}'
    + '.fp .fp-file:hover,.fp .fp-file:focus-visible{background:var(--teal-soft,#d9efe9);outline:none}'
    + '.fp .fp-name{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}'
    + '.fp .fp-main{font-weight:700;font-size:13px;color:var(--ink,#1c1917);direction:ltr;text-align:left}'
    + '.fp .fp-orig{font-size:12px;font-weight:400;color:var(--ink-3,#6b625a);overflow-wrap:anywhere;direction:ltr;text-align:left;unicode-bidi:plaintext}'
    + '.fp .fp-go{flex:none;color:#0f766e;font-weight:700;font-size:13px;white-space:nowrap}'
    + '.fp .fp-tag{flex:none;padding:1px 7px;border-radius:6px;background:var(--teal-soft,#d9efe9);color:#0f766e;font-size:11px;font-weight:800;letter-spacing:.4px}'
    + '.fp .fp-none{margin:2px 0 6px;color:var(--ink-3,#6b625a);font-size:13px}'
    + 'html.sn-dark .fp .fp-code{background:#12332f;color:#7dd3c7}html.sn-dark .fp .fp-go{color:#7dd3c7}html.sn-dark .fp .fp-file:hover,html.sn-dark .fp .fp-file:focus-visible{background:#182a2a}html.sn-dark .fp .fp-tag{background:#12332f;color:#7dd3c7}';
  document.head.appendChild(st);
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function j(u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error(u); return r.json(); }); }
  var idxP = LV === 'a1'
    ? j('data/a1-index.json').then(function (d) { return d.lessons.map(function (l) { return { key: String(l.n), code: 'A1-S' + pad(l.n), title: l.title, route: 'a1/s' + pad(l.n) + '/', lesson: 'Lesson ' + l.n }; }); })
    : j('data/' + LV + '-index.json').then(function (d) { return d.sessions.map(function (s) { return { key: String(s.sid), code: s.code, title: s.title, route: s.route, lesson: (/^\d+$/.test(s.sid) ? 'Lesson ' + s.sid : (s.sid === 'rev' ? 'Review' : 'Lesson ' + s.sid)) }; }); });
  Promise.all([idxP, j('data/' + LV + '-pdfs.json')]).then(function (a) {
    var L = a[0], m = a[1], total = 0, withPdf = 0;
    L.forEach(function (l) { var f = m[l.key] || []; total += f.length; if (f.length) withPdf++; });
    var root = el('div', 'fp');
    root.appendChild(el('h1', '', NAME + ' · PDF files'));
    root.appendChild(el('p', 'fp-sub', total + ' files in ' + withPdf + ' lessons. Tap a file to read it here.'));
    var sel = el('select', 'fp-jump'); sel.setAttribute('aria-label', 'Jump to a lesson');
    var o0 = el('option', '', 'Jump to a lesson'); o0.value = ''; sel.appendChild(o0);
    L.forEach(function (l) { if ((m[l.key] || []).length) { var o = el('option', '', l.code + ' · ' + l.title); o.value = 'fp-' + l.key; sel.appendChild(o); } });
    sel.onchange = function () { var t = document.getElementById(this.value); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); this.value = ''; };
    root.appendChild(sel);
    if (LV === 'a1') {
      var intro = el('div', 'fp-card');
      var ih = el('div', 'fp-head'); ih.appendChild(el('span', 'fp-code', 'A1'));
      var it = el('span', 'fp-title', 'Course introduction (YouTube)'); ih.appendChild(it); intro.appendChild(ih);
      [['https://www.youtube.com/watch?v=iXOOk8C3qKI', 'Start here: how to study the course'], ['https://www.youtube.com/watch?v=EttOHd-Xc1E', 'Course introduction']].forEach(function (x, i) {
        var r = el('a', 'fp-file'); r.href = x[0]; r.target = '_blank'; r.rel = 'noopener';
        r.appendChild(el('span', 'fp-tag', 'YouTube'));
        var nm = el('span', 'fp-name');
        nm.appendChild(el('span', 'fp-main', 'Video ' + (i + 1)));
        nm.appendChild(el('span', 'fp-orig', x[1]));
        r.appendChild(nm); r.appendChild(el('span', 'fp-go', 'Watch'));
        intro.appendChild(r);
      });
      root.appendChild(intro);
    }
    L.forEach(function (l) {
      var fs = m[l.key] || [];
      var c = el('section', 'fp-card'); c.id = 'fp-' + l.key;
      var h = el('div', 'fp-head'); h.appendChild(el('span', 'fp-code', l.code));
      var t = el('a', 'fp-title', l.title); t.href = l.route; h.appendChild(t); c.appendChild(h);
      if (!fs.length) c.appendChild(el('div', 'fp-none', 'No separate PDF is available for this lesson.'));
      fs.forEach(function (f, i) {
        var r = el('a', 'fp-file'); r.href = f.file;
        r.appendChild(el('span', 'fp-tag', 'PDF'));
        var nm = el('span', 'fp-name');
        nm.appendChild(el('span', 'fp-main', l.code + ' · File ' + (i + 1) + (fs.length > 1 ? '/' + fs.length : '')));
        nm.appendChild(el('span', 'fp-orig', f.label));
        r.appendChild(nm); r.appendChild(el('span', 'fp-go', 'Read'));
        c.appendChild(r);
      });
      root.appendChild(c);
    });
    app.textContent = ''; app.appendChild(root);
  }).catch(function () { app.textContent = 'Could not load the list.'; });
})();
