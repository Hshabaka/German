(function () {
  'use strict';
  var LV = (document.body && document.body.getAttribute('data-level')) || 'a2';
  var CODE = LV.toUpperCase();
  document.documentElement.lang = 'en'; document.documentElement.dir = 'ltr';
  var app = document.getElementById('app');
  function el(t, a, k) { var e = document.createElement(t); a = a || {}; for (var x in a) { if (x === 'class') e.className = a[x]; else e.setAttribute(x, a[x]); } (k || []).forEach(function (c) { e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }); return e; }
  function label(s) { return s.sid === 'rev' ? CODE + ' · Review' : s.code; }
  function done(s) {
    try { var d = JSON.parse(localStorage.getItem('german-site.progress.' + LV + 's' + s.sid + '.v1') || 'null'); return !!(d && d.tracker && Object.keys(d.tracker).length); } catch (e) { return false; }
  }
  var ISCANON = /\/learning\/deutsch\/(?:a1|a2|b1)(?:\/|$)/.test(location.pathname);
  var mapP = ISCANON ? fetch('data/canonical-live.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }) : Promise.resolve(null);
  Promise.all([fetch('data/' + LV + '-index.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }), mapP]).then(function (rr) {
    var idx = rr[0], CMAP = rr[1];
    app.textContent = '';
    var w = el('div', { class: 'lx' }, []), marks = [];
    window.addEventListener('germansync-change', function () { marks.forEach(function (x) { var t = done(x[0]) ? '✓' : '→'; if (x[1].textContent !== t) x[1].textContent = t; }); });
    idx.sessions.forEach(function (s) {
      var shref = s.route;
      if (CMAP && CMAP[LV]) { var skey = s.route.replace(/^[^/]+\//, '').replace(/\/$/, ''); if (CMAP[LV].indexOf(skey) !== -1) shref = 'learning/deutsch/' + s.route; }
      w.appendChild(el('a', { href: shref, style: 'display:flex;align-items:center;gap:10px;min-height:52px;padding:10px 14px;margin:8px 0;border:1px solid #cbd5e1;border-radius:12px;color:inherit;text-decoration:none' }, [
        el('span', { style: 'font-weight:700;min-width:92px;direction:ltr' }, [label(s)]),
        el('span', { style: 'flex:1' }, [s.title.replace(/^.*?:\s*/, '')]),
        (function () { var m = el('span', {}, [done(s) ? '✓' : '→']); marks.push([s, m]); return m; })()
      ]));
    });
    app.appendChild(w);
  }).catch(function () { app.textContent = 'Could not load the session list.'; });
})();
