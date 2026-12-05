/* Bottom tab bar (shared by every page that loads it): Home, Learning, Health, Notes. Sits outside the page content so it stays while pages swap. */
(function () {
  if (window.__sbar) return; window.__sbar = 1;
  var ROOT = new URL('./', document.baseURI).pathname;
  var IC = { lay_list: '<path d="M4 6h16M4 12h16M4 18h16"/>', lay_cards: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/>', lay_tiles: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>', zoom: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4M8 11h6M11 8v6"/>', home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', learning: '<path d="M3 7l9-4 9 4-9 4z"/><path d="M7 10v5c0 1.5 2.5 3 5 3s5-1.5 5-3v-5"/>', health: '<path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"/>', notes: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h7"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>', minus: '<path d="M5 12h14"/>', plus: '<path d="M12 5v14M5 12h14"/>', refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', download: '<path d="M12 3v12"/><path d="M7 11l5 5 5-5"/><path d="M4 20h16"/>', layout: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>' };
  var TABS = [['home', 'Home', './'], ['learning', 'Learning', 'learning/'], ['health', 'Health', 'training/'], ['notes', 'Notes', 'notes/']];
  var SUBS = { learning: [['Deutsch', 'learning/deutsch/', [['A1', 'learning/deutsch/a1/'], ['A2', 'learning/deutsch/a2/'], ['B1', 'learning/deutsch/b1/'], ['Training & Exam', 'learning/deutsch/exam/']]]], health: [['Exercise Library', 'training/'], ['Workout plan', 'training/program/']] };
  var DESK = window.matchMedia ? window.matchMedia('(min-width:900px)') : { matches: false };
  var OPEN = {}, LB = {}; try { OPEN = JSON.parse(localStorage.getItem('german-site.sbopen') || '{}') || {}; } catch (e) {} try { LB = JSON.parse(localStorage.getItem('german-site.sblabels') || '{}') || {}; } catch (e) {}
  function isOpen(k) { return OPEN[k] !== 0; }
  function setOpen(k, v) { OPEN[k] = v ? 1 : 0; try { localStorage.setItem('german-site.sbopen', JSON.stringify(OPEN)); } catch (e) {} }
  function saveLB() { try { if (Object.keys(LB).length) localStorage.setItem('german-site.sblabels', JSON.stringify(LB)); else localStorage.removeItem('german-site.sblabels'); } catch (e) {} }
  var ICN = { chev: '<path d="M9 6l6 6-6 6"/>', pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>' };
  IC.pen = ICN.pen;
  function mkSl(key, def) { var sp = document.createElement('span'); sp.className = 'sl'; sp.setAttribute('data-k', key); sp.setAttribute('data-d', def); sp.textContent = LB[key] || def; return sp; }
  function mkBtn(cls, label, ic, fn) { var b = document.createElement('button'); b.type = 'button'; b.className = cls; b.setAttribute('aria-label', label); b.title = label; b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICN[ic] + '</svg>'; b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); fn(b); }); return b; }
  function edit(row) {
    var sp = row.querySelector('.sl'); if (!sp || row.classList.contains('editing')) return;
    var key = sp.getAttribute('data-k'), def = sp.getAttribute('data-d'), inp = document.createElement('input'), done = false;
    inp.className = 'sin'; inp.value = sp.textContent; inp.maxLength = 40; inp.setAttribute('aria-label', 'Rename (empty = default name)');
    function fin(ok) { if (done) return; done = true; if (ok) { var v = inp.value.trim(); if (!v || v === def) delete LB[key]; else LB[key] = v; saveLB(); } sp.textContent = LB[key] || def; row.classList.remove('editing'); if (inp.parentNode) inp.parentNode.removeChild(inp); }
    inp.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); fin(true); } else if (e.key === 'Escape') { e.preventDefault(); fin(false); } });
    inp.addEventListener('keyup', function (e) { e.stopPropagation(); }); inp.addEventListener('blur', function () { fin(true); }); inp.addEventListener('click', function (e) { e.stopPropagation(); });
    row.classList.add('editing'); row.insertBefore(inp, row.firstChild); inp.focus(); inp.select();
  }
  function mkRow(a, grp, tg) { var r = document.createElement('div'); r.className = 'srow'; r.appendChild(a); r.appendChild(mkBtn('sed', 'Rename', 'pen', function () { edit(r); })); if (tg) r.appendChild(tg); a.addEventListener('dblclick', function (e) { e.preventDefault(); edit(r); }); return r; }
  function mkTg(key, grp) { function pa() { var o = isOpen(key); b.setAttribute('aria-expanded', o ? 'true' : 'false'); grp.classList.toggle('shut', !o); } var b = mkBtn('stg', 'Show or hide', 'chev', function () { setOpen(key, !isOpen(key)); pa(); }); pa(); return b; }
  function mkSub(u, key) { var a = document.createElement('a'); a.href = u[1]; a.setAttribute('data-p', u[1]); a.appendChild(mkSl(key || 'p:' + u[1], u[0])); return a; }
  function renSheet() {
    var old = document.getElementById('sren-sheet'); if (old) { old.remove(); return; }
    var sh = document.createElement('div'); sh.id = 'sren-sheet';
    sh.style.cssText = 'position:fixed;left:8px;right:8px;bottom:calc(54px + env(safe-area-inset-bottom));max-height:60vh;overflow:auto;z-index:80;padding:10px;border-radius:14px;background:var(--paper,#fff);border:1px solid var(--hairline,#d3d3d0);box-shadow:0 6px 24px rgba(0,0,0,.3);display:flex;flex-direction:column;gap:6px';
    [].forEach.call(bar.querySelectorAll('.sl[data-k]'), function (sp) {
      var key = sp.getAttribute('data-k'), def = sp.getAttribute('data-d'), i = document.createElement('input');
      i.value = sp.textContent; i.maxLength = 40; i.setAttribute('aria-label', 'Rename ' + def); i.style.cssText = 'height:38px;box-sizing:border-box;padding:0 10px;border:1px solid var(--hairline,#d3d3d0);border-radius:8px;background:transparent;color:inherit;font:inherit;font-size:15px';
      function save() { var v = i.value.trim(); if (!v || v === def) delete LB[key]; else LB[key] = v; saveLB(); sp.textContent = LB[key] || def; nSig = ''; nDirty = true; }
      i.addEventListener('change', save); i.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); save(); i.blur(); } }); i.addEventListener('keyup', function (e) { e.stopPropagation(); });
      sh.appendChild(i);
    });
    document.body.appendChild(sh);
  }
  var SET_ON = false;
  var st = document.createElement('style'); st.id = 'sbar-css';
  st.textContent = '#sbar{position:fixed;left:0;right:0;bottom:0;z-index:70;display:flex;height:calc(46px + env(safe-area-inset-bottom));padding-bottom:env(safe-area-inset-bottom);background:var(--paper,#e9e9e6);border-top:1px solid var(--hairline,#d3d3d0)}'
    + '#sbar a{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;min-height:44px;font:600 11px/1.1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:var(--ink-3,#5a5d62);text-decoration:none;-webkit-tap-highlight-color:transparent}'
    + '#sbar a svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}'
    + '#sbar a[aria-current]{color:var(--teal,#0b625b)}html.locked #sbar{display:none}'
    + '#sbar a,#sbar .sg{flex:1}#sbar .sg{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;min-height:44px;background:none;border:0;padding:0;font:600 11px/1.1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:var(--ink-3,#5a5d62);-webkit-tap-highlight-color:transparent;cursor:pointer}'
    + '#sbar .sg svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}'
    + '#sbar #sset{display:none;flex:4;align-items:center;justify-content:space-around}#sbar #sset .sg{flex:0 0 auto;width:38px}#sbar #sset a.sg{text-decoration:none}#sbar #sset .zv{min-width:30px;text-align:center;font:700 14px system-ui,sans-serif;color:var(--ink,#222)}'
    + '#sbar.seton a[data-t]{display:none}#sbar.seton #sset{display:flex}#sbar.seton #sgear{color:var(--teal,#0b625b)}#sbar.seton #sgear span{display:none}'
    + '@media (min-width:700px){#sbar{left:50%;right:auto;width:440px;transform:translateX(-50%);border:1px solid var(--hairline,#d3d3d0);border-bottom:0;border-radius:14px 14px 0 0}}'
    + '#sbar .ssub,#sbar .stg,#sbar .sed,#sbar #spanel{display:none}#sbar .sgrp,#sbar .srow{display:contents}'
    + '@media (min-width:900px){html{scrollbar-gutter:stable}'
    + '#sbar{left:0;right:auto;top:0;bottom:0;width:216px;height:auto;transform:none;flex-direction:column;align-items:stretch;gap:2px;padding:64px 10px 12px;border:0;border-right:1px solid var(--hairline,#d3d3d0);border-radius:0;overflow-y:auto;box-sizing:border-box}'
    + '#sbar .sgrp{display:block}#sbar .srow{display:flex;align-items:center;gap:2px;position:relative}'
    + '#sbar a,#sbar.seton a[data-t]{display:flex;flex:1;min-width:0;flex-direction:row;justify-content:flex-start;align-items:center;gap:12px;padding:0 10px;min-height:40px;border-radius:10px;font-size:14px}'
    + '#sbar a .sl{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    + '#sbar a[aria-current]{background:var(--sand-2,#dcdcd9)}#sbar a:hover{background:rgba(0,0,0,.05)}#sbar a[aria-current]:hover{background:var(--sand-2,#dcdcd9)}'
    + '#sbar .stg,#sbar .sed{display:flex;flex:none;align-items:center;justify-content:center;width:26px;height:30px;padding:0;border:0;border-radius:8px;background:transparent;color:var(--ink-3,#5a5d62);cursor:pointer}'
    + '#sbar .stg:hover,#sbar .sed:hover{background:rgba(0,0,0,.07)}#sbar .stg svg,#sbar .sed svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;transition:transform .15s}'
    + '#sbar .stg[aria-expanded=true] svg{transform:rotate(90deg)}#sbar .sed{width:22px}#sbar:not(.seton) .sed{display:none!important}'
    + '#sbar .ssub{display:block;margin:0 0 4px 20px;padding-left:4px;border-left:1px solid var(--hairline,#d3d3d0)}#sbar .shut>.ssub{display:none}'
    + '#sbar .ssub a{min-height:30px;padding:0 10px;border-radius:8px;font-size:13px;font-weight:500;gap:0}'
    + '#sbar .ssub a[aria-current]{color:var(--teal,#0b625b);font-weight:700}'
    + '#sbar .sin{flex:1;min-width:0;height:30px;box-sizing:border-box;margin:0 2px;padding:0 8px;border:1px solid var(--teal,#0b625b);border-radius:8px;background:var(--paper,#fff);color:inherit;font:inherit;font-size:13px}#sbar .editing>a,#sbar .editing>.sed,#sbar .editing>.stg{display:none!important}'
    + '#sbar #sgear{display:flex;flex:none;flex-direction:row;justify-content:flex-start;gap:12px;padding:0 10px;min-height:40px;border-radius:10px;font-size:14px}'
    + '#sbar.seton #sgear span{display:inline}#sbar #sset,#sbar.seton #sset{display:none}'
    + '#sbar #spanel{margin-top:auto;flex-direction:column;gap:4px;padding:8px 4px 4px;border-top:1px solid var(--hairline,#d3d3d0)}#sbar.seton #spanel{display:flex}'
    + '#sbar #spanel .pr{display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:34px;font:600 13px system-ui,sans-serif;color:var(--ink-2,#333)}'
    + '#sbar #spanel button,#sbar #spanel a.pb{display:flex;align-items:center;justify-content:center;gap:6px;min-height:30px;padding:0 10px;border:1px solid var(--hairline,#d3d3d0);border-radius:8px;background:transparent;color:inherit;font:600 12px system-ui,sans-serif;cursor:pointer;text-decoration:none;flex:none}'
    + '#sbar #spanel button[aria-pressed=true]{background:var(--teal,#0b625b);border-color:var(--teal,#0b625b);color:#fff}#sbar #spanel .pg{display:flex;gap:4px}#sbar #spanel .pw{display:flex;flex-direction:column;gap:6px}#sbar #spanel .zv{min-width:28px;text-align:center}'
    + '#sbar #spanel svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}'
    + '#sbar #sgear{margin-top:4px}#sbar:not(.seton) #sgear{margin-top:auto}'
    + 'html body{padding-bottom:0;padding-left:216px}'
    + 'body .nt-dk>.nt-lt,body .nt-dk>.nt-dv:nth-child(2){display:none!important}body .nt-dk{grid-template-columns:minmax(280px,1fr) 8px var(--wr,360px)!important}body .nt-dk.two{grid-template-columns:minmax(280px,1fr)!important}'
    + '#app main.lx:has(>a[href="learning/"]):has(>a[href="training/"])>*:not(.gsu-view){display:none!important}}'
    + 'body:has(.nt-gv,.nt-ov) header.hdr{z-index:101!important}body:has(.nt-gv,.nt-ov) .np-pop{z-index:120!important}body:has(.nt-gv,.nt-ov) .nt-gv,body:has(.nt-gv,.nt-ov) .nt-ov{top:48px!important}'
    + 'html body .nt-top .nt-bar.dk{position:fixed!important;top:auto!important;bottom:14px!important;left:calc(50% + 108px)!important;transform:translateX(-50%)!important;padding:0!important;gap:8px!important;border:0!important;border-radius:0!important;background:transparent!important;box-shadow:none!important}'
    + 'html body .nt-top .nt-bar.dk button{height:32px!important;min-width:32px!important;padding:0 12px!important;gap:6px!important;border-radius:999px!important;background:var(--chipbg)!important;color:var(--chipfg)!important;border:1px solid var(--hairline)!important;box-shadow:0 1px 4px rgba(0,0,0,.12)!important;font-size:14px!important;font-weight:600!important}'
    + 'html body .nt-top .nt-bar.dk button svg{width:19px!important;height:19px!important}html body .nt-top .nt-bar.dk button.on{border-color:var(--teal,#0b625b)!important}'
    + '@media (max-width:899px){html body{padding-bottom:calc(54px + env(safe-area-inset-bottom))}}';
    var bar = document.createElement('nav'); bar.id = 'sbar'; bar.setAttribute('aria-label', 'Main');
  var nt = document.createElement('div'); nt.className = 'ntree';
  TABS.forEach(function (t) {
    var grp = document.createElement('div'); grp.className = 'sgrp'; grp.setAttribute('data-g', t[0]);
    var a = document.createElement('a'); a.href = t[2]; a.setAttribute('data-t', t[0]); a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC[t[0]] + '</svg>'; a.appendChild(mkSl('t:' + t[0], t[1]));
    if (t[0] === 'health') { var hf = function () { a.setAttribute('href', DESK.matches ? 'health/' : 'training/'); }; hf(); try { DESK.addEventListener('change', hf); } catch (e) { try { DESK.addListener(hf); } catch (e2) {} } }
    var has = !!(SUBS[t[0]] || t[0] === 'notes'); if (t[0] === 'notes') { a.setAttribute('href', 'notes/#home'); a.setAttribute('data-drop', ''); }
    grp.appendChild(mkRow(a, grp, has ? mkTg('t:' + t[0], grp) : null));
    if (has) {
      var sd = document.createElement('div'); sd.className = 'ssub';
      if (t[0] === 'notes') sd.appendChild(nt);
      else SUBS[t[0]].forEach(function (u) {
        if (u[2]) { var g2 = document.createElement('div'); g2.className = 'sgrp'; var s2 = document.createElement('div'); s2.className = 'ssub'; u[2].forEach(function (c) { var ca = mkSub(c); s2.appendChild(mkRow(ca, g2, null)); }); g2.appendChild(mkRow(mkSub(u), g2, mkTg('p:' + u[1], g2))); g2.appendChild(s2); sd.appendChild(g2); }
        else sd.appendChild(mkRow(mkSub(u), grp, null));
      });
      grp.appendChild(sd);
    }
    bar.appendChild(grp);
  });
  /* Notes folders: read-only mirror of the Notes page folders (never writes notes data) */
  var nDirty = true, nSig = '';
  function nId() { var m = /^#home(?:=(.+))?$/.exec(location.hash || ''); try { return m && m[1] ? decodeURIComponent(m[1]) : ''; } catch (e) { return ''; } }
  function buildN() {
    if (!nDirty) return; if (nt.querySelector('.editing')) return; nDirty = false;
    var it = {}; try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf('jarvis-notes.item.') === 0) { var v = JSON.parse(localStorage.getItem(k)); if (v && v.ty === 'folder' && !v.x && v.id) it[v.id] = v; } } } catch (e) {}
    var kidsOf = function (pid) { return Object.keys(it).map(function (x) { return it[x]; }).filter(function (x) { return (x.p || '') === pid; }).sort(function (a, b) { return (a.o || 0) - (b.o || 0) || String(a.id).localeCompare(String(b.id)); }); };
    var tt = function (f) { return (f.t || '').split('\n')[0] || 'Untitled'; };
    var sig = JSON.stringify(Object.keys(it).map(function (x) { return [x, it[x].p, it[x].o, it[x].t]; })) + JSON.stringify(LB) + JSON.stringify(OPEN);
    if (sig === nSig) { paintN(); return; } nSig = sig; nt.textContent = '';
    function node(id, label, host, kids) {
      var g = document.createElement('div'); g.className = 'sgrp'; var a = document.createElement('a'); a.href = 'notes/#home' + (id ? '=' + encodeURIComponent(id) : ''); a.className = 'nf'; a.setAttribute('data-nid', id); a.setAttribute('data-drop', id); a.appendChild(mkSl('n:' + id, label));
      g.appendChild(mkRow(a, g, kids.length ? mkTg('n:' + id, g) : null));
      if (kids.length) { var sd = document.createElement('div'); sd.className = 'ssub'; kids.forEach(function (f) { node(f.id, tt(f), sd, kidsOf(f.id)); }); g.appendChild(sd); }
      host.appendChild(g);
    }
    kidsOf('').forEach(function (f) { node(f.id, tt(f), nt, kidsOf(f.id)); });
    paintN();
  }
  function paintN() { var c = cur() === 'notes' ? nId() : null; [].forEach.call(nt.querySelectorAll('a.nf'), function (a) { if (c !== null && a.getAttribute('data-nid') === c) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
  window.addEventListener('storage', function () { nDirty = true; }); window.addEventListener('hashchange', function () { nDirty = true; });
  var nObs = null, nApp = null;
  function nWatch() { var ap = document.getElementById('app'); if (ap === nApp) return; nApp = ap; try { if (nObs) nObs.disconnect(); if (ap) { nObs = new MutationObserver(function () { nDirty = true; }); nObs.observe(ap, { childList: true }); } } catch (e) {} }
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
  sset.appendChild(sb('szm', 'minus', 'Smaller', function () { zoomTo(Math.max(60, zoomNow() - 5)); }));
  sset.appendChild(zv);
  sset.appendChild(sb('szp', 'plus', 'Bigger', function () { zoomTo(Math.min(150, zoomNow() + 5)); }));
  var bLay = sb('slay', 'layout', 'Layout', function () { var s = S(); if (!s) return; var o = ['list', 'cards', 'tiles'], m = s.layMode(); s.setLay(o[(o.indexOf(m) + 1) % 3]); });
  var bRen = sb('sren', 'pen', 'Rename', function () { renSheet(); });
  var bDl = document.createElement('a'); bDl.className = 'sg'; bDl.id = 'sdl'; bDl.href = 'downloads/'; bDl.setAttribute('aria-label', 'Download Manager'); bDl.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC.download + '</svg>';
  sset.appendChild(bRef); sset.appendChild(bLock); sset.appendChild(bDl); sset.appendChild(bLay); sset.appendChild(bRen);
  function setPaint() { zv.textContent = zv2.textContent = String(zoomNow()); var s1 = S(); if (s1) { var lm2 = s1.layMode(); pLay.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC['lay_' + lm2] + '</svg>'; pLay.title = 'Layout: ' + lm2; pLay.setAttribute('aria-label', 'Layout: ' + lm2); } pr2.style.display = pr1.style.display = document.getElementById('lock-btn') ? '' : 'none'; bRef.style.display = bLock.style.display = document.getElementById('lock-btn') ? '' : 'none'; var s = S(); bLay.style.display = ''; if (s) bLay.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC['lay_' + s.layMode()] + '</svg>'; }
  gear.addEventListener('click', function () { var rs = document.getElementById('sren-sheet'); if (rs) rs.remove(); SET_ON = !SET_ON; bar.classList.toggle('seton', SET_ON); gear.setAttribute('aria-pressed', SET_ON ? 'true' : 'false'); setPaint(); });
  setInterval(function () { if (SET_ON) setPaint(); }, 700);
  /* Notes (desktop): divider reaches the page bottom, + sits at the top of the list, tab row centred between sidebar edge and divider */
  function notesLay() {
    try {
      var dk = document.querySelector('.nt-dk'), fab = document.querySelector('.nt-fab'), bar2 = document.querySelector('.nt-top .nt-bar.dk'), app = document.getElementById('app');
      if (!dk || !app || window.innerWidth < 900) { if (fab) { fab.style.removeProperty('left'); fab.style.removeProperty('top'); } return; }
      var z = parseFloat(getComputedStyle(app).zoom) || 1, dvs = dk.querySelectorAll(':scope>.nt-dv'), dv = dvs[dvs.length - 1], mp = dk.querySelector(':scope>.nt-mp');
      var dr = dv ? dv.getBoundingClientRect() : null, mr = mp ? mp.getBoundingClientRect() : null, side = 216;
      var bottomV = window.innerHeight;
      var hh = Math.max(200, (bottomV - (dr ? dr.top : 56)) / z);
      dk.style.minHeight = hh + 'px';
      var rightEdge = dr && dr.width > 0 ? dr.left : window.innerWidth;
      if (bar2) { bar2.style.setProperty('left', ((side + rightEdge) / 2 / z) + 'px', 'important'); }
      if (fab && mr && dr) {
        var hb = document.querySelector('.hb:not(.hb-th)'), bc = dk.querySelector('.nt-mp .nt-bc'), bcr = bc ? bc.getBoundingClientRect() : mr, fs = 36 / z;
        var P = function (k, v) { fab.style.setProperty(k, v, 'important'); };
        if (hb) { var c = getComputedStyle(hb); P('background', c.backgroundColor); P('border', c.border); P('box-shadow', c.boxShadow); P('color', c.color); }
        P('width', fs + 'px'); P('height', fs + 'px'); P('font-size', (22 / z) + 'px'); P('padding', '0'); P('line-height', '1'); P('display', 'flex'); P('align-items', 'center'); P('justify-content', 'center');
        P('right', 'auto'); P('bottom', 'auto');
        P('left', ((dr.left - 36 - 12) / z) + 'px'); P('top', ((bcr.top + 3) / z) + 'px');
      }
    } catch (e) {}
  }
  setInterval(notesLay, 250);
  (function () {
    var st = document.createElement('style'); st.id = 'nt-cal-css';
    st.textContent = '@media(min-width:900px){html body .nt-mp .nt-bc{min-height:56px;box-sizing:border-box;align-items:flex-start}}html body input[type=datetime-local]::-webkit-calendar-picker-indicator{opacity:.75;cursor:pointer;filter:none}html[data-ntdark] body input[type=datetime-local]::-webkit-calendar-picker-indicator{filter:none;opacity:1}html[data-ntdark] body input[type=datetime-local]{color-scheme:dark}';
    (document.head || document.documentElement).appendChild(st);
    function th() { try { var m = (getComputedStyle(document.body).backgroundColor.match(/\d+/g) || [255, 255, 255]).map(Number); var dk = (m[0] * 299 + m[1] * 587 + m[2] * 114) / 1000 < 128; if (dk) document.documentElement.setAttribute('data-ntdark', ''); else document.documentElement.removeAttribute('data-ntdark'); } catch (e) {} }
    th(); setInterval(th, 500);
  })();

  var pnl = document.createElement('div'); pnl.id = 'spanel';
  function pb(txt, ic, fn) { var b = document.createElement('button'); b.type = 'button'; if (ic) b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC[ic] + '</svg>'; if (txt) b.appendChild(document.createTextNode(txt)); b.addEventListener('click', fn); return b; }
  var pz = document.createElement('div'); pz.className = 'pr'; var pzl = document.createElement('span'); pzl.className = 'pzi'; pzl.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC.zoom + '</svg>'; pzl.title = 'Zoom'; var pzg = document.createElement('div'); pzg.className = 'pg'; var zv2 = document.createElement('span'); zv2.className = 'zv'; zv2.style.alignSelf = 'center';
  var zmb = pb('', 'minus', function () { zoomTo(Math.max(60, zoomNow() - 5)); zv2.textContent = String(zoomNow()); }); zmb.setAttribute('aria-label', 'Smaller'); zmb.title = 'Smaller'; var zpb = pb('', 'plus', function () { zoomTo(Math.min(150, zoomNow() + 5)); zv2.textContent = String(zoomNow()); }); zpb.setAttribute('aria-label', 'Bigger'); zpb.title = 'Bigger';
  pzg.appendChild(zmb); pzg.appendChild(zv2); pzg.appendChild(zpb); pz.appendChild(pzl); pz.appendChild(pzg); pnl.appendChild(pz);
  function ib(ic, label, fn) { var b = pb('', ic, fn); b.setAttribute('aria-label', label); b.title = label; b.style.flex = '1'; return b; }
  var pLay = ib('lay_tiles', 'Layout', function () { var s0 = S(); if (!s0) return; var o = ['list', 'cards', 'tiles']; s0.setLay(o[(o.indexOf(s0.layMode()) + 1) % 3]); setPaint(); });
  var pr1 = ib('refresh', 'Refresh', function () { clickId('upd-btn'); }), pr2 = ib('lock', 'Lock', function () { clickId('lock-btn'); });
  var pdl = document.createElement('a'); pdl.className = 'pb'; pdl.href = 'downloads/'; pdl.setAttribute('aria-label', 'Downloads'); pdl.title = 'Downloads'; pdl.style.flex = '1'; pdl.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + IC.download + '</svg>';
  var prw = document.createElement('div'); prw.className = 'pg'; prw.appendChild(pLay); prw.appendChild(pr1); prw.appendChild(pr2); prw.appendChild(pdl); pnl.appendChild(prw);
  bar.appendChild(sset); bar.appendChild(pnl); bar.appendChild(gear);
  bar.appendChild(st);
  document.body.appendChild(bar);
  function cur() {
    var p = location.pathname.indexOf(ROOT) === 0 ? location.pathname.slice(ROOT.length) : location.pathname;
    if (p === '' || p === 'index.html' || p === 'home.html') return 'home';
    if (/^(learning|a1|a2|b1|lessons|materials)/.test(p)) return 'learning';
    if (/^(training|health)/.test(p)) return 'health';
    if (/^notes/.test(p)) return 'notes';
    return '';
  }
  var last = null;
  function paintSub() { var p = location.pathname.indexOf(ROOT) === 0 ? location.pathname.slice(ROOT.length) : location.pathname, best = null; [].forEach.call(bar.querySelectorAll('.ssub a[data-p]'), function (x) { var h = x.getAttribute('data-p'); if (p === h || p === h + 'index.html' || (p.indexOf(h) === 0 && h !== 'training/' && h !== 'learning/deutsch/')) best = x; }); [].forEach.call(bar.querySelectorAll('.ssub a[data-p]'), function (x) { if (x === best) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); }); }
  function paint() { nWatch(); buildN(); paintSub(); var c = cur(); if (c === last) return; last = c; [].forEach.call(bar.querySelectorAll('a[data-t]'), function (a) { if (a.getAttribute('data-t') === c) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
  function keep() { try { if (!bar.isConnected && document.body) { document.body.appendChild(bar); last = null; paint(); } } catch (e) {} }
  try { new MutationObserver(keep).observe(document.documentElement, { childList: true, subtree: false }); if (document.body) new MutationObserver(keep).observe(document.body, { childList: true }); } catch (e) {}
  window.__sbarKeep = function () { keep(); nDirty = true; last = null; paint(); };
  setInterval(keep, 500);
  paint(); setInterval(paint, 300); window.addEventListener('popstate', paint);
})();
