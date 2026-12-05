/* Bottom tab bar (shared by every page that loads it): Home, Learning, Health, Notes. Sits outside the page content so it stays while pages swap. */
(function () {
  if (window.__sbar) return; window.__sbar = 1;
  var ROOT = new URL('./', document.baseURI).pathname;
  var IC = { home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', learning: '<path d="M3 7l9-4 9 4-9 4z"/><path d="M7 10v5c0 1.5 2.5 3 5 3s5-1.5 5-3v-5"/>', health: '<path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"/>', notes: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h7"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>', minus: '<path d="M5 12h14"/>', plus: '<path d="M12 5v14M5 12h14"/>', refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', download: '<path d="M12 3v12"/><path d="M7 11l5 5 5-5"/><path d="M4 20h16"/>', layout: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>' };
  var TABS = [['home', 'Home', './'], ['learning', 'Learning', 'learning/'], ['health', 'Health', 'training/'], ['notes', 'Notes', 'notes/']];
  var SUBS = { learning: [['Deutsch', 'learning/deutsch/'], ['A1', 'learning/deutsch/a1/'], ['A2', 'learning/deutsch/a2/'], ['B1', 'learning/deutsch/b1/'], ['Training & Exam', 'learning/deutsch/exam/']], health: [['Exercise Library', 'training/'], ['Workout plan', 'training/program/']] };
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
    + '#sbar .ssub{display:none}'
    + '@media (min-width:900px){#sbar{left:0;right:auto;top:0;bottom:0;width:216px;height:auto;transform:none;flex-direction:column;align-items:stretch;gap:2px;padding:64px 10px 12px;border:0;border-right:1px solid var(--hairline,#d3d3d0);border-radius:0;overflow-y:auto;box-sizing:border-box}'
    + '#sbar a[data-t],#sbar.seton a[data-t]{display:flex;flex:none;flex-direction:row;justify-content:flex-start;gap:12px;padding:0 12px;min-height:40px;border-radius:10px;font-size:14px}'
    + '#sbar a[data-t][aria-current]{background:var(--sand-2,#dcdcd9)}#sbar a[data-t]:hover,#sbar .ssub a:hover{background:rgba(0,0,0,.05)}'
    + '#sbar .ssub{display:flex;flex-direction:column;margin:0 0 6px 33px;border-left:1px solid var(--hairline,#d3d3d0)}'
    + '#sbar .ssub a{flex:none;flex-direction:row;justify-content:flex-start;min-height:30px;padding:0 12px;border-radius:8px;font-size:13px;font-weight:500}'
    + '#sbar .ssub a[aria-current]{color:var(--teal,#0b625b);font-weight:700}'
    + '#sbar #sgear{flex:none;flex-direction:row;justify-content:flex-start;gap:12px;padding:0 12px;min-height:40px;border-radius:10px;font-size:14px;margin-top:auto}'
    + '#sbar.seton #sgear span{display:inline}#sbar #sset{flex:none;order:99;flex-wrap:wrap;gap:4px;justify-content:flex-start;padding:6px 4px}#sbar.seton #sset{display:flex}'
    + 'html body{padding-bottom:0;padding-left:216px}}'
    + '@media (max-width:899px){html body{padding-bottom:calc(54px + env(safe-area-inset-bottom))}}';
    var bar = document.createElement('nav'); bar.id = 'sbar'; bar.setAttribute('aria-label', 'Main');
  TABS.forEach(function (t) { var a = document.createElement('a'); a.href = t[2]; a.setAttribute('data-t', t[0]); a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC[t[0]] + '</svg><span>' + t[1] + '</span>'; bar.appendChild(a); if (SUBS[t[0]]) { var sd = document.createElement('div'); sd.className = 'ssub'; SUBS[t[0]].forEach(function (u) { var x = document.createElement('a'); x.href = u[1]; x.setAttribute('data-p', u[1]); x.textContent = u[0]; sd.appendChild(x); }); bar.appendChild(sd); } });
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
  function paintSub() { var p = location.pathname.indexOf(ROOT) === 0 ? location.pathname.slice(ROOT.length) : location.pathname, best = null; [].forEach.call(bar.querySelectorAll('.ssub a'), function (x) { var h = x.getAttribute('data-p'); if (p === h || p === h + 'index.html' || (p.indexOf(h) === 0 && h !== 'training/' && h !== 'learning/deutsch/')) best = x; }); [].forEach.call(bar.querySelectorAll('.ssub a'), function (x) { if (x === best) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); }); }
  function paint() { paintSub(); var c = cur(); if (c === last) return; last = c; [].forEach.call(bar.children, function (a) { if (a.getAttribute('data-t') === c) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
  function keep() { try { if (!bar.isConnected && document.body) { document.body.appendChild(bar); last = null; paint(); } } catch (e) {} }
  try { new MutationObserver(keep).observe(document.documentElement, { childList: true, subtree: false }); if (document.body) new MutationObserver(keep).observe(document.body, { childList: true }); } catch (e) {}
  window.__sbarKeep = function () { keep(); last = null; paint(); };
  setInterval(keep, 500);
  paint(); setInterval(paint, 300); window.addEventListener('popstate', paint);
})();
