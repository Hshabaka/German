/* Bottom tab bar (shared by every page that loads it): Home, Learning, Health, Notes. Sits outside the page content so it stays while pages swap. */
(function () {
  if (window.__sbar) return; window.__sbar = 1;
  var ROOT = new URL('./', document.baseURI).pathname;
  /* New desktop look (css/theme2.css). Desktop only (page 900px or wider); phone keeps the original look. Re-applied after every page swap (sitenav loads pages without a reload). */
  (function () {
    var de = document.documentElement, loaded = {};
    function rpath() { var p = location.pathname; return p.indexOf(ROOT) === 0 ? p.slice(ROOT.length) : p; }
    function pgOf(r) { return /^notes/.test(r) ? 'notes' : /^training/.test(r) ? 'training' : /^(learning|a1|a2|b1|lessons|materials)/.test(r) ? 'learning' : /^progress/.test(r) ? 'progress' : (r === '' || /^(index|home)\.html$/.test(r)) ? 'home' : 'other'; }
    function wide() { return window.innerWidth >= 900; }
    function addJs(f) { if (loaded[f]) return; loaded[f] = 1; var s = document.createElement('script'); s.src = ROOT + 'js/' + f; document.head.appendChild(s); }
    /* No flash during page swaps: sitenav parses the next page, then copies its html class and head. Put the theme into that incoming document before anything is inserted. */
    try {
      var PP = DOMParser.prototype, pfs = PP.parseFromString, lastDoc = null;
      if (!PP.__l2) {
        PP.parseFromString = function () {
          var d = pfs.apply(this, arguments);
          try {
            if (wide() && d && d.documentElement && /html/i.test(String(arguments[1])) && d.head) {
              d.documentElement.classList.add('look2'); d.documentElement.classList.add('look2-ok'); lastDoc = d;
              if (!d.querySelector('link[href*="css/theme2.css"]')) { var l2 = d.createElement('link'); l2.rel = 'stylesheet'; l2.href = location.origin + ROOT + 'css/theme2.css'; l2.id = 'sn-v9'; d.head.appendChild(l2); }
            }
          } catch (e) {}
          return d;
        };
        PP.__l2 = 1;
        var ps = history.pushState;
        history.pushState = function (st, t, u) {
          try { if (lastDoc && wide() && u) { var q = String(u).split(/[?#]/)[0]; var rr = q.indexOf(ROOT) === 0 ? q.slice(ROOT.length) : q; lastDoc.documentElement.setAttribute('data-pg', pgOf(rr)); decor(lastDoc, rr); } } catch (e) {}
          return ps.apply(this, arguments);
        };
      }
    } catch (e) {}
    /* Switch bars (level page A1/A2/B1 + Lessons/PDF/Training, Health Library/Program). Built into the incoming document before it is shown, so nothing pops in later. */
    function mkGrp(doc, items) { var g = doc.createElement('div'); g.className = 'sg2g'; items.forEach(function (x) { var a = doc.createElement('a'); a.href = ROOT + x[1]; a.textContent = x[0]; if (x[2]) a.className = 'on'; g.appendChild(a); }); return g; }
    function decor(doc, r) {
      try {
        var app = doc.getElementById('app'); if (!app || !app.parentNode) return;
        var sm = /^(?:learning\/deutsch\/)?(a1|a2|b1)\/(s[0-9a-z]+)\/$/.exec(r), sp = doc.getElementById('sp2');
        if (sp && (!sm || window.innerWidth < 1300 || sp.getAttribute('data-l') !== sm[1])) { sp.parentNode.removeChild(sp); sp = null; }
        if (sm && window.innerWidth >= 1300 && doc.body) {
          if (sp) { [].forEach.call(sp.querySelectorAll('a'), function (a) { a.className = a.getAttribute('data-s') === sm[2] ? 'on' : ''; }); }
          else { var list = null; try { list = JSON.parse(localStorage.getItem('german-site.sl.' + sm[1]) || 'null'); } catch (e) {}
            if (list && list.length) {
              var pm = {}; try { pm = JSON.parse(localStorage.getItem('german-site.pct') || '{}') || {}; } catch (e) {}
              sp = doc.createElement('div'); sp.id = 'sp2'; sp.setAttribute('data-l', sm[1]);
              var hd = doc.createElement('div'); hd.className = 'sp2h'; hd.textContent = sm[1].toUpperCase() + ' sessions'; sp.appendChild(hd);
              list.forEach(function (x) { var a = doc.createElement('a'); a.href = ROOT + x[1]; a.setAttribute('data-s', x[0]); if (x[0] === sm[2]) a.className = 'on'; var i = doc.createElement('i'); i.textContent = (pm[x[1]] == null ? 0 : pm[x[1]]) + '%'; var t = doc.createElement('span'); t.textContent = x[2]; a.appendChild(i); a.appendChild(t); sp.appendChild(a); });
              doc.body.appendChild(sp);
            } }
        }
        var m = /^training\/(program\/)?$/.exec(r), lv = /^learning\/deutsch\/(a1|a2|b1)\/$/.exec(r);
        var h = doc.getElementById('hg2'), g = doc.getElementById('sg2');
        if (h && !m) h.parentNode.removeChild(h);
        if (g && (!lv || g.getAttribute('data-l') !== lv[1])) { g.parentNode.removeChild(g); g = null; }
        if (m) {
          var prog = !!m[1];
          if (h && h.getAttribute('data-p') !== (prog ? '1' : '0')) { h.parentNode.removeChild(h); h = null; }
          if (!h) { h = doc.createElement('div'); h.id = 'hg2'; h.setAttribute('data-p', prog ? '1' : '0'); h.appendChild(mkGrp(doc, [['Library', 'training/', !prog], ['Program', 'training/program/', prog]])); app.parentNode.insertBefore(h, app); }
        }
        if (lv && !g) {
          var L = lv[1]; g = doc.createElement('div'); g.id = 'sg2'; g.setAttribute('data-l', L);
          g.appendChild(mkGrp(doc, ['a1', 'a2', 'b1'].map(function (l) { return [l.toUpperCase(), 'learning/deutsch/' + l + '/', l === L]; })));
          g.appendChild(mkGrp(doc, [['Lessons', 'learning/deutsch/' + L + '/', true], ['PDF', L + '/files/', false], ['Training', 'training/', false]]));
          app.parentNode.insertBefore(g, app);
        }
      } catch (e) {}
    }
    window.__decor = decor;
    var pre = null;
    function unhide() { if (pre && pre.parentNode) pre.parentNode.removeChild(pre); pre = null; de.classList.add('sn-rdy'); if (wide()) de.classList.add('look2-ok'); }
    function apply() {
      try {
        var r = rpath();
        if (wide()) {
          if (!de.classList.contains('look2')) de.classList.add('look2');
          var pg = pgOf(r); if (de.getAttribute('data-pg') !== pg) de.setAttribute('data-pg', pg);
          if (!document.querySelector('link[href*="css/theme2.css"]')) {
            var lk = document.createElement('link'); lk.rel = 'stylesheet'; lk.href = ROOT + 'css/theme2.css'; lk.id = 'sn-v9';
            lk.onload = unhide; lk.onerror = unhide; document.head.appendChild(lk);
          } else if (document.querySelector('link[href*="css/theme2.css"]').sheet && !de.classList.contains('look2-ok')) { unhide(); }
          if (/^learning\/|^a1\/|^a2\/|^b1\//.test(r)) localStorage.setItem('german-site.last', r.replace(/[?#].*$/, ''));
          var ub = document.querySelector('.hb-usr');
          if (ub && !ub.__l2) { ub.__l2 = 1; ub.addEventListener('click', function (e) { if (!wide()) return; var b = [].slice.call(document.querySelectorAll('#sbar button')).filter(function (x) { return /Settings/.test(x.textContent); })[0]; if (b) { e.stopImmediatePropagation(); e.preventDefault(); b.click(); } }, true); }
          decor(document, r);
          if (pg !== 'home') { addJs('prog2.js'); if (window.__prog2) window.__prog2(); }
          if (pg === 'home') { addJs('home2.js'); if (window.__home2) window.__home2(); }
        } else {
          if (de.classList.contains('look2')) de.classList.remove('look2');
          if (de.hasAttribute('data-pg')) de.removeAttribute('data-pg');
          var o = document.querySelector('link[href*="css/theme2.css"]'); if (o && o.parentNode) o.parentNode.removeChild(o);
          unhide();
        }
      } catch (e) {}
    }
    /* pre only hides body until the theme sheet is loaded: it is removed on load, so no flash of the old look */
    window.__lookApply = apply; apply();
    /* sitenav undoes observers, listeners and intervals on each page swap, so use a self-rescheduling timeout (not recorded) */
    (function tick() { apply(); setTimeout(tick, 300); })();
  })();
  var IC = { home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', learning: '<path d="M3 7l9-4 9 4-9 4z"/><path d="M7 10v5c0 1.5 2.5 3 5 3s5-1.5 5-3v-5"/>', health: '<path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"/>', notes: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h7"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>', minus: '<path d="M5 12h14"/>', plus: '<path d="M12 5v14M5 12h14"/>', refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', download: '<path d="M12 3v12"/><path d="M7 11l5 5 5-5"/><path d="M4 20h16"/>', layout: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>' };
  var TABS = [['home', 'Home', './'], ['learning', 'Learning', 'learning/'], ['health', 'Health', 'training/'], ['notes', 'Notes', 'notes/']];
  var SET_ON = false;
  var st = document.createElement('style'); st.id = 'sbar-css';
  st.textContent = '#sbar{position:fixed;left:0;right:0;bottom:0;z-index:70;display:flex;height:calc(46px + env(safe-area-inset-bottom));padding-bottom:env(safe-area-inset-bottom);background:var(--paper,#e9e9e6);border-top:1px solid var(--hairline,#d3d3d0)}'
    + '#sbar a{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;min-height:44px;font:600 11px/1.1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:var(--ink-3,#5a5d62);text-decoration:none;-webkit-tap-highlight-color:transparent}'
    + '#sbar a svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}'
    + '#sbar a[aria-current]{color:var(--teal,#0b625b)}html.locked #sbar{display:none}'
    + '#sbar a,#sbar .sg{flex:1}#sbar .sg{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;min-height:44px;background:none;border:0;padding:0;font:600 11px/1.1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:var(--ink-3,#5a5d62);-webkit-tap-highlight-color:transparent;cursor:pointer}'
    + '#sbar .sg svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}'
    + '#sbar #sset{display:none;flex:4;align-items:center;justify-content:space-around}#sbar #sset .sg{flex:0 0 auto;width:44px}#sbar #sset a.sg{text-decoration:none}#sbar #sset .zv{min-width:30px;text-align:center;font:700 14px system-ui,sans-serif;color:var(--ink,#222)}'
    + '#sbar.seton a[data-t]{display:none}#sbar.seton #sset{display:flex}#sbar.seton #sgear{color:var(--teal,#0b625b)}#sbar.seton #sgear span{display:none}'
    + '@media (min-width:700px){#sbar{left:50%;right:auto;width:440px;transform:translateX(-50%);border:1px solid var(--hairline,#d3d3d0);border-bottom:0;border-radius:14px 14px 0 0}}'
    + 'html body{padding-bottom:calc(54px + env(safe-area-inset-bottom))}';
    var bar = document.createElement('nav'); bar.id = 'sbar'; bar.setAttribute('aria-label', 'Main');
  TABS.forEach(function (t) { var a = document.createElement('a'); a.href = t[2]; a.setAttribute('data-t', t[0]); a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC[t[0]] + '</svg><span>' + t[1] + '</span>'; bar.appendChild(a); });
  var gear = document.createElement('button'); gear.type = 'button'; gear.id = 'sgear'; gear.className = 'sg'; gear.setAttribute('aria-label', 'Settings');
  gear.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC.gear + '</svg><span>Settings</span>';
  var sset = document.createElement('div'); sset.id = 'sset';
  function sb(id, ic, label, fn) { var b = document.createElement('button'); b.type = 'button'; b.className = 'sg'; b.id = id; b.setAttribute('aria-label', label); b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC[ic] + '</svg>'; b.addEventListener('click', fn); return b; }
  var zv = document.createElement('span'); zv.className = 'zv';
  function S() { return window.__snSet; }
  function zoomNow() { var s = S(); return s ? Math.round(s.getZoom() * 100) : 80; }
  function zoomTo(p) { var s = S(); if (!s) return; s.setZoom(p / 100); zv.textContent = String(zoomNow()); }
  function clickId(id) { var o = document.getElementById(id); if (o) o.click(); }
  var bRef = sb('sref', 'refresh', 'Refresh', function () { clickId('upd-btn'); });
  var bLock = sb('slock', 'lock', 'Lock', function () { clickId('lock-btn'); });
  var bLay = sb('slay', 'layout', 'Layout', function () { var s = S(); if (!s) return; var o = ['list', 'cards', 'tiles'], m = s.layMode(); s.setLay(o[(o.indexOf(m) + 1) % 3]); });
  sset.appendChild(sb('szm', 'minus', 'Smaller', function () { zoomTo(Math.max(60, zoomNow() - 5)); }));
  sset.appendChild(zv);
  sset.appendChild(sb('szp', 'plus', 'Bigger', function () { zoomTo(Math.min(150, zoomNow() + 5)); }));
  var bDl = document.createElement('a'); bDl.className = 'sg'; bDl.id = 'sdl'; bDl.href = 'downloads/'; bDl.setAttribute('aria-label', 'Download Manager'); bDl.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC.download + '</svg>';
  sset.appendChild(bRef); sset.appendChild(bLock); sset.appendChild(bDl); sset.appendChild(bLay);
  function setPaint() { zv.textContent = String(zoomNow()); bRef.style.display = bLock.style.display = document.getElementById('lock-btn') ? '' : 'none'; var s = S(); bLay.style.display = s && s.isBrowse() ? '' : 'none'; }
  gear.addEventListener('click', function () { SET_ON = !SET_ON; bar.classList.toggle('seton', SET_ON); gear.setAttribute('aria-pressed', SET_ON ? 'true' : 'false'); setPaint(); });
  setInterval(function () { if (SET_ON) setPaint(); }, 700);
  bar.appendChild(sset); bar.appendChild(gear);
  bar.appendChild(st);
  document.body.appendChild(bar);
  function cur() {
    var p = location.pathname.indexOf(ROOT) === 0 ? location.pathname.slice(ROOT.length) : location.pathname;
    if (p === '' || p === 'index.html' || p === 'home.html') return 'home';
    if (/^(learning|a1|a2|b1|lessons|materials)/.test(p)) return 'learning';
    if (/^training/.test(p)) return 'health';
    if (/^notes/.test(p)) return 'notes';
    return '';
  }
  var last = null;
  function paint() { var c = cur(); if (c === last) return; last = c; [].forEach.call(bar.children, function (a) { if (a.getAttribute('data-t') === c) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
  function keep() { try { if (!bar.isConnected && document.body) { document.body.appendChild(bar); last = null; paint(); } } catch (e) {} }
  try { new MutationObserver(keep).observe(document.documentElement, { childList: true, subtree: false }); if (document.body) new MutationObserver(keep).observe(document.body, { childList: true }); } catch (e) {}
  window.__sbarKeep = function () { keep(); last = null; paint(); };
  setInterval(keep, 500);
  paint(); setInterval(paint, 300); window.addEventListener('popstate', paint);
})();
