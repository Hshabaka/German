/* Progress sync layer (optional Dropbox): load it on every page so lesson progress syncs too. */
(function () { try { if (window.GermanSync) { if (window.GermanSync.mount) window.GermanSync.mount(); return; } var me = document.currentScript && document.currentScript.src; if (!me) return; var s = document.createElement('script'); s.src = me.replace(/sitenav\.js.*$/, 'sync.js'); s.async = true; document.head.appendChild(s); } catch (e) {} })();
/* Same-page navigation. The first page that loads stays as the one document; clicking an internal link fetches the next
   page, swaps its content in, and re-runs that page's scripts, so the audio element (kept in a hidden holder) never
   stops. Anything that cannot be swapped falls back to a normal page load. */
(function () {
  if (window.__snr) return;
  var R = window.__snr = { rec: true, ls: [], obs: [], iv: [], stash: {}, ys: {}, busy: 0, id: 0, cur: location.pathname + location.search };
  var cs = document.currentScript, csrc = (cs && cs.src) || '';
  var ROOT = csrc.replace(/js\/sitenav\.js(\?.*)?$/, ''); if (ROOT === csrc || ROOT.indexOf(location.origin) !== 0) return;
  var RP = ROOT.slice(location.origin.length);
  var SCRIPT_URL = csrc;
  /* record what page scripts attach to document, window, observers and timers, so a page change can undo it */
  [document, window].forEach(function (t) {
    var add = t.addEventListener;
    t.addEventListener = function (type, fn, opt) { if (R.rec && fn) R.ls.push([t, type, fn, opt]); return add.call(this, type, fn, opt); };
  });
  ['MutationObserver', 'IntersectionObserver', 'ResizeObserver'].forEach(function (n) {
    var O = window[n]; if (!O) return;
    var W = function (cb, o) { var i = new O(cb, o); if (R.rec) R.obs.push(i); return i; }; W.prototype = O.prototype; window[n] = W;
  });
  var siv = window.setInterval; window.setInterval = function () { var id = siv.apply(window, arguments); if (R.rec) R.iv.push(id); return id; };
  function undo() {
    R.ls.forEach(function (x) { try { x[0].removeEventListener(x[1], x[2], x[3]); } catch (e) {} }); R.ls = [];
    R.obs.forEach(function (o) { try { o.disconnect(); } catch (e) {} }); R.obs = [];
    R.iv.forEach(function (i) { try { clearInterval(i); } catch (e) {} }); R.iv = [];
  }
  function holder() {
    var h = document.getElementById('np-hold');
    if (!h) { h = document.createElement('div'); h.id = 'np-hold'; h.hidden = true; h.style.display = 'none'; document.documentElement.appendChild(h); }
    return h;
  }
  R.quiet = function (fn) { var o = R.rec; R.rec = false; try { return fn(); } finally { R.rec = o; } };
  function fall(url) { location.href = url; }
  function okPath(u) {
    if (u.origin !== location.origin || u.pathname.indexOf(RP) !== 0) return false;
    var last = u.pathname.split('/').pop(); if (last && /\.[A-Za-z0-9]+$/.test(last) && !/\.html?$/i.test(last)) return false;
    return true;
  }
  function absHead(el) { return el.tagName === 'LINK' ? el.href : ''; }
  function sameNode(a, b) {
    if (a.tagName !== b.tagName) return false;
    if (a.tagName === 'LINK') return a.rel === b.rel && a.href === b.href;
    if (a.tagName === 'META') return a.outerHTML === b.outerHTML;
    if (a.tagName === 'STYLE') return a.textContent === b.textContent;
    return false;
  }
  function swapHead(doc, fu) {
    var head = document.head, old = [].slice.call(head.children), nu = [].slice.call(doc.head.children), keep = [], waits = [];
    old.forEach(function (o) { if (o.tagName === 'BASE') o.remove(); });
    var sb = doc.head.querySelector('base'), bh = sb ? new URL(sb.getAttribute('href'), fu.href).href : fu.href;
    if (!sb && doc.querySelector('script[src$="base.js"]')) { var mm = fu.pathname.match(/^(.*?\/)(?:learning\/deutsch\/)?(?:a1|a2|b1)\/(?:.*)?$/); bh = fu.origin + (mm ? mm[1] : fu.pathname.replace(/[^/]*$/, '')); }
    if (sb) { var nb0 = document.createElement('base'); nb0.setAttribute('href', bh); head.insertBefore(nb0, head.firstChild); }
    old = [].slice.call(head.children);
    nu.forEach(function (n) {
      if (/^(SCRIPT|BASE|TITLE|NOSCRIPT)$/.test(n.tagName)) return;
      if (n.tagName === 'META' && /content-security-policy/i.test(n.getAttribute('http-equiv') || '')) return;
      var m = null; if (n.tagName === 'LINK' && n.getAttribute('href') != null) { n = n.cloneNode(true); n.setAttribute('href', new URL(n.getAttribute('href'), bh).href); }
      old.forEach(function (o) { if (!m && keep.indexOf(o) < 0 && sameNode(o, n)) m = o; });
      if (m) { m.removeAttribute('data-stale'); keep.push(m); return; }
      var c = document.importNode(n, true);
      if (c.tagName === 'LINK' && n.getAttribute('href') != null) c.setAttribute('href', new URL(n.getAttribute('href'), bh).href);
      if (c.tagName === 'LINK' && /stylesheet/i.test(c.rel)) waits.push(new Promise(function (res) { c.onload = c.onerror = res; setTimeout(res, 2500); }));
      head.appendChild(c); keep.push(c);
    });
    old.forEach(function (o) { if (o.tagName === 'LINK' && /manifest/i.test(o.rel)) return; if (o.tagName === 'META' && /content-security-policy/i.test(o.getAttribute('http-equiv') || '')) return; if (keep.indexOf(o) < 0) { if (o.tagName === 'STYLE' || (o.tagName === 'LINK' && /stylesheet/i.test(o.rel))) { o.setAttribute('data-stale', '1'); } else if (o.tagName === 'META' || o.tagName === 'TITLE') { if (o.tagName === 'TITLE') {} else o.remove(); } } });
    var t = doc.querySelector('title'); if (t) document.title = t.textContent;
    return Promise.all(waits);
  }
  function runScripts(list, skip) {
    var ow = document.write, i = 0, pre = [];
    list = list.filter(function (s) { return (s.getAttribute('type') || '').toLowerCase() !== 'text/plain'; });
    list.forEach(function (s) { var src = s.getAttribute('src'); if (src && !(skip && skip(src))) { try { var l = document.createElement('link'); l.rel = 'preload'; l.as = 'script'; l.href = new URL(src, document.baseURI).href; document.head.appendChild(l); pre.push(l); } catch (e) {} } });
    document.write = function (h) { var m = /<base\s+href="([^"]*)"/i.exec(String(h)); if (m) { var b = document.head.querySelector('base') || document.head.insertBefore(document.createElement('base'), document.head.firstChild); b.setAttribute('href', m[1]); } };
    return new Promise(function (resolve, reject) {
      function next() {
        if (i >= list.length) { document.write = ow; pre.forEach(function (l) { l.remove(); }); resolve(); return; }
        var s = list[i++], src = s.getAttribute('src');
        if (src && skip && skip(src)) { next(); return; }
        var n = document.createElement('script');
        if (src) {
          n.src = src; n.onload = function () { if (/js\/sitenav\.js/.test(n.src)) afterNav(); next(); }; n.onerror = function () { document.write = ow; reject(new Error('script ' + src)); };
          document.body.appendChild(n);
        } else { n.text = s.textContent; document.body.appendChild(n); next(); }
      }
      next();
    });
  }
  function afterNav() { [].forEach.call(document.querySelectorAll('[data-stale]'), function (x) { x.remove(); }); [].forEach.call(document.querySelectorAll('[data-sn-ph]'), function (x) { x.remove(); }); }
  function copyAttrs(from, to, keepCls) {
    [].slice.call(to.attributes).forEach(function (a) { if (a.name !== 'class') to.removeAttribute(a.name); });
    [].forEach.call(from.attributes, function (a) { if (a.name !== 'class') to.setAttribute(a.name, a.value); });
    var keep = (to.getAttribute('class') || '').split(/\s+/).filter(function (c) { return keepCls.test(c); });
    var add = (from.getAttribute('class') || '').split(/\s+/).filter(function (c) { return c && !/^locked$/.test(c); });
    var all = keep.concat(add).filter(function (c, k, a) { return c && a.indexOf(c) === k; });
    if (all.length) to.setAttribute('class', all.join(' ')); else to.removeAttribute('class');
  }
  function handoff(leaving) {
    var np = window.__np, hold = holder(), keepEls = [];
    if (np) { try { np.open = false; if (np.pop) np.pop.hidden = true; } catch (e) {} }
    var cur = np && np.cur && np.cur.isConnected && !hold.contains(np.cur) ? np.cur : null;
    var olds = [].slice.call(hold.children);
    if (cur) {
      var box = cur.parentNode, now = box && box.closest && box.closest('.pl') ? box.closest('.pl').querySelector('.pl-now') : null; np.nowEl = now;
      var els = [].slice.call(box.querySelectorAll('audio')); if (els.indexOf(cur) < 0) els.push(cur);
      var app = document.getElementById('app');
      var isPl = !!(app && app.querySelector('.pl') && app.contains(cur));
      els.forEach(function (a) { keepEls.push({ el: a, parent: a.parentNode, next: a.nextSibling }); hold.appendChild(a); });
      if (isPl) { R.stash[leaving.replace(/\?.*$/, '')] = { app: app, els: keepEls, data: window.AUDIO_DATA, lang: document.documentElement.lang, dir: document.documentElement.dir, styles: [].slice.call(document.head.querySelectorAll('style')).filter(function (x) { return x.textContent.indexOf('.pl{max-width') >= 0; }) }; }
    }
    olds.forEach(function (o) { var keepIt = !!(np && np.cur === o) || keepEls.some(function (k) { return k.el === o; }); Object.keys(R.stash).forEach(function (k) { if (R.stash[k].els.some(function (e) { return e.el === o; })) keepIt = true; }); if (!keepIt) { try { o.pause(); o.removeAttribute('src'); o.load(); } catch (e) {} o.remove(); } });
    return cur;
  }
  /* A document keeps the Content-Security-Policy it was first loaded with. A page that needs more (YouTube frames, remote audio)
     cannot get it by being swapped in, so those moves are done as a normal page load. */
  function cspOf(d) { var m = d.querySelector('meta[http-equiv="Content-Security-Policy" i]'); return m ? (m.getAttribute('content') || '') : ''; }
  function cspParse(t) { var o = {}; String(t || '').split(';').forEach(function (p) { var a = p.trim().split(/\s+/); if (a[0]) o[a[0].toLowerCase()] = a.slice(1).map(function (x) { return x.toLowerCase(); }); }); return o; }
  R.csp0 = cspOf(document);
  function cspNeeds(dest) {
    if (!R.csp0 || !dest) return false;
    var c = cspParse(R.csp0), d = cspParse(dest);
    return ['script-src', 'style-src', 'img-src', 'media-src', 'frame-src', 'connect-src', 'font-src', 'object-src'].some(function (k) {
      var ct = c[k] || c['default-src'], dt = d[k]; if (!ct || !dt) return false;
      return dt.some(function (x) { return x !== "'none'" && ct.indexOf(x) < 0; });
    });
  }
  function sbHide() { clearTimeout(R.bt); clearTimeout(R.bh); var b = document.getElementById('sn-bar'); if (b) b.hidden = true; }
  function go(url, opt) {
    opt = opt || {};
    var u; try { u = new URL(url, location.href); } catch (e) { return fall(url); }
    if (!okPath(u)) return fall(u.href);
    var my = ++R.id; R.busy = my;
    clearTimeout(R.bt); R.bt = setTimeout(function () { var b = document.getElementById('sn-bar'); if (!b) { b = document.createElement('div'); b.id = 'sn-bar'; b.className = 'sn-bar'; (document.body || document.documentElement).appendChild(b); } b.hidden = false; clearTimeout(R.bh); R.bh = setTimeout(sbHide, 25000); }, 200);
    return fetch(u.href, { credentials: 'same-origin' }).then(function (r) {
      if (my !== R.id) return null;
      var ct = r.headers.get('content-type') || '';
      if (!r.ok || ct.indexOf('html') < 0) throw new Error('bad');
      var fu = new URL(r.url); if (!okPath(fu)) throw new Error('out');
      return r.text().then(function (t) { return [fu, t]; });
    }).then(function (res) {
      if (!res || my !== R.id) return;
      var fu = res[0], doc = new DOMParser().parseFromString(res[1], 'text/html');
      var scripts = [].slice.call(doc.querySelectorAll('script'));
      var hasNav = scripts.some(function (s) { return /js\/sitenav\.js/.test(s.getAttribute('src') || ''); });
      if (!hasNav || doc.querySelector('meta[http-equiv="refresh" i]') || !doc.body) throw new Error('unswappable');
      if (cspNeeds(cspOf(doc))) throw new Error('csp');
      /* Hub pages get their raw h1 + intro paragraph hidden (sn-gone) by the page script only after it re-runs,
         so on slow devices they paint for a moment during the swap. Mark them in the fetched document instead,
         before anything is inserted. Mirrors trimHubHead() in the page script. */
      try {
        var pth = fu.pathname, pm2, pk = 'home';
        if (/\/a1\/s28\/exam\/?(index\.html)?$/.test(pth)) pk = 'exam';
        else if ((pm2 = pth.match(/\/(a1|a2|b1)\/(files|playlist)\/?(index\.html)?$/))) pk = pm2[2];
        else if (/\/(a1|a2|b1)\/s[0-9a-z]+\/?(index\.html)?$/.test(pth)) pk = 'lesson';
        else if (/\/(a1|a2|b1)\/(index\.html)?$/.test(pth)) pk = 'list';
        else if (/\/learning\/deutsch\/exam\/?(index\.html)?$/.test(pth)) pk = 'dexam';
        else if (/\/progress\/?(index\.html)?$/.test(pth)) pk = 'dprog';
        else if (/\/learning\/deutsch\/?(index\.html)?$/.test(pth)) pk = 'deutsch';
        else if (/\/learning\/?(index\.html)?$/.test(pth)) pk = 'learning';
        else if (pth.indexOf('/training/') !== -1) pk = 'training';
        if (/^(home|learning|deutsch|list)$/.test(pk)) {
          var tA = doc.getElementById('app'), tH = tA && tA.querySelector('h1');
          if (tH) { tH.classList.add('sn-gone'); var tN = tH.nextElementSibling; if (tN && tN.tagName === 'P') tN.classList.add('sn-gone'); }
        } else if (pk === 'training') {
          /* mirror trimTrainingHead() */
          var tM = doc.querySelector('main.tx'), tX = tM && tM.querySelector('h1');
          if (tX) {
            if (/\/training\/library\/[^\/]+/.test(pth)) { [tM.querySelector('.xd-nav'), tX, tM.querySelector('.tx-note')].forEach(function (x) { if (x) x.classList.add('sn-gone'); }); }
            else { [(tX.parentNode !== tM ? tX.parentNode : tX), tM.querySelector('.tx-note')].forEach(function (x) { if (x) x.classList.add('sn-gone'); }); }
          }
        }
      } catch (e) {}
      /* Apply the user's zoom to the fetched page BEFORE it is inserted, so it never paints at 100% first. */
      try { var zS = window.__snSet && window.__snSet.getZoom && window.__snSet.getZoom(fu.pathname), zA = doc.getElementById('app'); if (zA && zS) zA.style.zoom = String(zS); } catch (e) {}
      try { var lS = window.__snSet && window.__snSet.pageLay && window.__snSet.pageLay(fu.pathname); if (lS) ['list', 'cards', 'tiles'].forEach(function (m) { document.documentElement.classList.toggle('sn-lay-' + m, m === lS); }); } catch (e) {}
      var key = fu.pathname, st = R.stash[key], np = window.__np;
      var useStash = !!(st && np && np.cur && st.els.some(function (e) { return e.el === np.cur; }) && scripts.some(function (s) { return /js\/playlist\.js/.test(s.getAttribute('src') || ''); }));
      return swapHead(doc, fu).then(function () {
        if (my !== R.id) return;
        var leaving = R.cur; R.ys[leaving] = window.scrollY;
        if (opt.push !== false) history.pushState({ sn: 1 }, '', fu.pathname + fu.search + (u.hash || ''));
        R.cur = fu.pathname + fu.search;
        if (np && np.st) { try { np.st.t = np.cur && isFinite(np.cur.currentTime) ? np.cur.currentTime : np.st.t; } catch (e) {} }
        handoff(leaving);
        undo(); window.AUDIO_DATA = {};
        var b = document.body, nb = doc.body;
        /* Keep a look-alike of the old header in place until the new page script builds its own, so the content never sits 48px too high. */
        var hPh = null; try { var oH = document.querySelector('header.hdr'); if (oH) { hPh = oH.cloneNode(true); hPh.setAttribute('data-sn-ph', '1'); hPh.setAttribute('aria-hidden', 'true'); hPh.style.pointerEvents = 'none'; [].forEach.call(hPh.querySelectorAll('[id]'), function (x) { x.removeAttribute('id'); }); } } catch (e) {}
        var persist = [document.getElementById('np-hold'), np && np.pop, document.getElementById('sbar')];
        [].slice.call(b.childNodes).forEach(function (n) { if (persist.indexOf(n) < 0) b.removeChild(n); });
        copyAttrs(doc.documentElement, document.documentElement, /^(sn-|np-)/); try { document.documentElement.lang = 'en'; document.documentElement.dir = 'ltr'; } catch (e) {}
        copyAttrs(nb, b, /^(has-sn)$/);
        scripts.forEach(function (s) { s.parentNode && s.parentNode.removeChild(s); });
        [].slice.call(nb.childNodes).forEach(function (n) { b.appendChild(document.importNode(n, true)); });
        if (hPh) b.insertBefore(hPh, b.firstChild);
        if (useStash) {
          var ph = document.getElementById('app'); if (ph && ph.parentNode) ph.parentNode.replaceChild(st.app, ph);
          st.els.forEach(function (e) { if (e.parent && e.parent.isConnected) e.parent.insertBefore(e.el, e.next && e.next.parentNode === e.parent ? e.next : null); });
          window.AUDIO_DATA = st.data || {};
          if (st.lang) document.documentElement.lang = st.lang; if (st.dir) document.documentElement.dir = st.dir;
          (st.styles || []).forEach(function (x) { x.removeAttribute('data-stale'); if (!x.isConnected) document.head.appendChild(x); });
        }
        return runScripts(scripts, function (src) { return useStash && /js\/playlist\.js/.test(src); }).then(function () {
          afterNav();
          try { window.__sbarKeep && window.__sbarKeep(); } catch (e) {}
          document.dispatchEvent(new Event('DOMContentLoaded', { bubbles: true })); window.dispatchEvent(new Event('load'));
          if (u.hash) { var t = null; try { t = document.getElementById(decodeURIComponent(u.hash.slice(1))); } catch (e) {} if (t) t.scrollIntoView(); else window.scrollTo(0, 0); }
          else window.scrollTo(0, opt.y || 0);
          if (window.__np && R.f) R.f.npUI();
          R.busy = 0; sbHide();
        });
      });
    }).catch(function (er) { R.err = String(er && er.stack || er); try { sessionStorage.setItem('snerr', R.err.slice(0, 400)); } catch (x) {} if (my === R.id) fall(u.href); });
  }
  R.go = go;
  window.__snGo = function (url) { go(url); return true; };
  /* link clicks, run after the page's own click handlers so ones that call preventDefault keep working */
  R.quiet(function () {
    window.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null; if (!a) return;
      if ((a.target && a.target !== '_self') || a.hasAttribute('download') || a.hasAttribute('data-no-spa') || /external/i.test(a.rel || '')) return;
      var u; try { u = new URL(a.href, document.baseURI); } catch (x) { return; }
      if (!/^https?:$/.test(u.protocol) || !okPath(u)) return;
      if (u.pathname === location.pathname && u.search === location.search) { if (u.hash) return; e.preventDefault(); window.scrollTo(0, 0); return; }
      e.preventDefault(); go(u.href);
    });
    window.addEventListener('popstate', function () {
      var p = location.pathname + location.search; if (p === R.cur) return;
      go(location.href, { push: false, y: R.ys[p] || 0 });
    });
  });
  try { history.scrollRestoration = 'manual'; if (!history.state) history.replaceState({ sn: 1, y: 0 }, '', location.href); } catch (e) {}
})();
(function () {
  var KEY = 'german-site.lang';
  var NPK = 'german-site.np', np = window.__np || (window.__np = { eq: null, pop: null, ghost: null, ghostId: '', cur: null, st: null, open: false, blobs: {}, last: 0, msg: '', nowEl: null });
  var NPROOT = (function () { var c = document.currentScript, u = c && c.src; if (!u) { var l = document.querySelectorAll('script[src*="sitenav.js"]'); u = l.length ? l[l.length - 1].src : ''; } return u.replace(/js\/sitenav\.js(\?.*)?$/, ''); })();
  var LEVELS = {
    a1: { code: 'A1', sessions: [], exam: '28' },
    a2: { code: 'A2', sessions: ['1', '2', '3', '4', '5', '6', '8', '10', '11', '12', '13', '14', '15', 'rev'] },
    b1: { code: 'B1', sessions: ['1', '2', '3', '4', '5', '5p2', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15a', '15b', '15c', '16', '17', '18', 'rev'] }
  };
  for (var i = 1; i <= 28; i++) LEVELS.a1.sessions.push(String(i));
  function lvOf(l) { return LEVELS[l] || LEVELS.a1; }
  function pad2(s) { return /^\d+$/.test(s) && s.length < 2 ? '0' + s : s; }
  function sdir(sid) { return 's' + pad2(sid); }
  function slabel(sid) { return sid === 'rev' ? 'Review' : 'S' + pad2(sid); }
  var T = {
    en: { home: 'Home', learning: 'Learning', deutsch: 'Deutsch', level: 'Level', lessons: 'Lessons', playlist: 'Playlist', files: 'PDF files', prev: 'Previous', next: 'Next', exam: 'Exam practice', soon: 'not available yet', training: 'Training', plan: 'Workout plan', lib: 'Exercises by muscle', menu: 'Menu', lock: 'Lock', upd: 'Refresh site', lang: 'العربية', langA: 'Switch to Arabic', n28: '28 lessons', theme: 'Dark theme', zoom: 'Zoom', langRow: 'Language', zin: 'Zoom in', zout: 'Zoom out', site: 'Site navigation' },
    ar: { home: 'الرئيسية', learning: 'التعلّم', deutsch: 'Deutsch', level: 'المستوى', lessons: 'قايمة الدروس', playlist: 'بلاي ليست', files: 'ملفات PDF', prev: 'السابق', next: 'التالي', exam: 'تدريب الامتحان', soon: 'لسه ما اتضافش', training: 'التمرين', plan: 'خطة التمرين', lib: 'تمارين حسب العضلة', menu: 'القائمة', lock: 'قفل', upd: 'تحديث الموقع', lang: 'EN', langA: 'التبديل للإنجليزي', n28: '28 درس', theme: 'الوضع الداكن', zoom: 'تكبير', langRow: 'اللغة', zin: 'تكبير', zout: 'تصغير', site: 'التنقل في الموقع' }
  };
  var I = {
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    home: '<path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"/>',
    book: '<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2zM4 19a2 2 0 002 2h13"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
    play: '<path d="M4 14v-2a8 8 0 0116 0v2M4 14h3v5H4zM17 14h3v5h-3z"/>',
    file: '<path d="M7 3h7l5 5v13H7zM14 3v5h5"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
    refresh: '<path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7"/>',
    gsync: '<path d="M20 12a8 8 0 0 0-14-5.3L4 9"/><path d="M4 4v5h5"/><path d="M4 12a8 8 0 0 0 14 5.3L20 15"/><path d="M20 20v-5h-5"/>',
    guser: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
    next: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    prev: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
    reset: '<path d="M4 4v6h6M4.5 15a8 8 0 100-6"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z"/>',
    minus: '<path d="M5 12h14"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    dumbbell: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
    lay_list: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    lay_cards: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/>',
    lay_tiles: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
    half: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18a9 9 0 000-18z" fill="currentColor"/>',
    clip: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6M9 11h6M9 15h6"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'
  };
  function icon(n) { var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '22'); s.setAttribute('height', '22'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '2'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = I[n]; return s; }
  function getLang() { return 'en'; }
  var L = getLang();
  function page() {
    var p = location.pathname, m;
    if (/\/a1\/s28\/exam\/?(index\.html)?$/.test(p)) return { kind: 'exam', level: 'a1' };
    if ((m = p.match(/\/(a1|a2|b1)\/(files|playlist)\/?(index\.html)?$/))) return { kind: m[2], level: m[1] };
    if ((m = p.match(/\/(a1|a2|b1)\/s([0-9a-z]+)\/?(index\.html)?$/))) { var sid = m[2]; if (/^\d+$/.test(sid)) sid = String(parseInt(sid, 10)); return { kind: 'lesson', level: m[1], sid: sid }; }
    if ((m = p.match(/\/(a1|a2|b1)\/(index\.html)?$/))) return { kind: 'list', level: m[1] };
    if (/\/learning\/deutsch\/exam\/?(index\.html)?$/.test(p)) return { kind: 'dexam' };
    if (/\/progress\/?(index\.html)?$/.test(p)) return { kind: 'dprog' };
    if (/\/learning\/deutsch\/?(index\.html)?$/.test(p)) return { kind: 'deutsch' };
    if (/\/learning\/?(index\.html)?$/.test(p)) return { kind: 'learning' };
    if (/\/health\/?(index\.html)?$/.test(p)) return { kind: 'health' };
    if (p.indexOf('/training/') !== -1) return { kind: 'training' };
    return { kind: 'home' };
  }
  var PG = page(), HUB = /^(home|learning|deutsch|training|health)$/.test(PG.kind);
  var LV = lvOf(PG.level);
  function href(sid) { return PG.level + '/' + sdir(sid) + '/'; }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function a(h, t, cls) { var e = el('a', cls, t); e.href = h; return e; }
  function dir() { return L === 'ar' ? 'rtl' : 'ltr'; }
  var hoverAt = 0, gateOn = false, hdr = el('header', 'hdr'), sub = el('nav', 'sn'), panel = null, menuBtn = null, lockB, updB;
  if (window.__snr) { window.__snr.hdr = hdr; window.__snr.setOpen = setOpen; window.__snr.f = { npUI: npUI }; }
  function ibtn(name, label, fn) { var b = el('button', 'hb'); b.type = 'button'; b.setAttribute('aria-label', label); b.title = label; b.appendChild(icon(name)); b.addEventListener('click', fn); return b; }
  function proxy(id) { return function () { var o = document.getElementById(id); if (o) o.click(); }; }
  function title() {
    var t = T[L], k = PG.kind, s = '';
    if (k === 'home') s = t.home; else if (k === 'learning') s = t.learning; else if (k === 'deutsch') s = t.deutsch; else if (k === 'training') s = t.training; else if (k === 'health') s = 'Health'; else if (k === 'dexam') s = 'Training & Exam'; else if (k === 'dprog') s = L === 'ar' ? '\u062a\u0642\u062f\u0651\u0645\u064a' : 'My progress';
    else if (k === 'lesson') s = LV.code + ' · ' + slabel(PG.sid); else if (k === 'list') s = LV.code + ' · ' + t.lessons;
    else if (k === 'playlist') s = LV.code + ' · ' + t.playlist; else if (k === 'files') s = LV.code + ' · ' + t.files; else s = 'A1 · S28 · ' + t.exam;
    return s;
  }
  function ringIcon() {
    var NS = 'http://www.w3.org/2000/svg', C = 2 * Math.PI * 13;
    var sv = document.createElementNS(NS, 'svg'); sv.setAttribute('viewBox', '0 0 32 32'); sv.setAttribute('width', '32'); sv.setAttribute('height', '32'); sv.setAttribute('class', 'hr-svg');
    var t = document.createElementNS(NS, 'circle'); t.setAttribute('class', 'hr-t'); t.setAttribute('cx', '16'); t.setAttribute('cy', '16'); t.setAttribute('r', '13'); t.setAttribute('fill', 'none'); t.setAttribute('stroke-width', '3');
    var f = document.createElementNS(NS, 'circle'); f.setAttribute('class', 'hr-f'); f.setAttribute('cx', '16'); f.setAttribute('cy', '16'); f.setAttribute('r', '13'); f.setAttribute('fill', 'none'); f.setAttribute('stroke-width', '3'); f.setAttribute('stroke-linecap', 'round'); f.setAttribute('transform', 'rotate(-90 16 16)'); f.setAttribute('stroke-dasharray', C.toFixed(1)); f.setAttribute('stroke-dashoffset', C.toFixed(1));
    var x = document.createElementNS(NS, 'text'); x.setAttribute('class', 'hr-x'); x.setAttribute('x', '16'); x.setAttribute('y', '19.2'); x.setAttribute('text-anchor', 'middle'); x.textContent = '0%';
    sv.appendChild(t); sv.appendChild(f); sv.appendChild(x); return sv;
  }
  function fitTitle() {
    var tt = hdr.querySelector('.ht-t'); if (!tt) return; var ti = tt.firstChild; if (!ti) return;
    tt.classList.remove('ht-mq'); ti.style.removeProperty('--mq'); ti.style.removeProperty('animation-duration');
    var over = ti.scrollWidth - tt.clientWidth;
    if (over > 2) { tt.classList.add('ht-mq'); ti.style.setProperty('--mq', (-over - 2) + 'px'); ti.style.animationDuration = Math.max(7, Math.round(over / 22) + 6) + 's'; }
  }
  function syncLesson() {
    if (PG.kind !== 'lesson') return;
    var pc = document.querySelector('#sec-tracker .ring-pct'), pg = hdr.querySelector('.hb-ring');
    if (pc && pg) { var n = parseInt(pc.textContent, 10) || 0, C = 2 * Math.PI * 13; var f = pg.querySelector('.hr-f'), x = pg.querySelector('.hr-x'); if (f) f.setAttribute('stroke-dashoffset', (C * (1 - n / 100)).toFixed(1)); if (x) x.textContent = n + '%'; pg.classList.toggle('hr-w3', n >= 10 && n < 100); pg.classList.toggle('hr-w4', n >= 100); pg.setAttribute('aria-label', 'Progress ' + n + '%'); }
    var h1 = document.querySelector('.hero h1'), ht = hdr.querySelector('.ht');
    if (ht && h1 && h1.textContent.trim() && ht.getAttribute('data-st') !== h1.textContent) { ht.setAttribute('data-st', h1.textContent); ht.textContent = ''; var tt = el('span', 'ht-t'); tt.appendChild(el('span', 'ht-ti', h1.textContent.trim().replace(/^[^:]{1,25}:\s*/, ''))); ht.appendChild(el('span', 'ht-c', title())); ht.appendChild(tt); if (window.ResizeObserver && !ht.__ro) { ht.__ro = new ResizeObserver(fitTitle); ht.__ro.observe(ht); } }
    fitTitle();
  }
  (function () {
    if (PG.kind !== 'lesson') return;
    var go = function () { var app = document.getElementById('app'); if (!app || !window.MutationObserver) return; new MutationObserver(syncLesson).observe(app, { childList: true, subtree: true }); syncLesson(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  })();
  function ilink(h, ic, label, cls) { var e = a(h, '', cls || 'hb hb-s'); e.setAttribute('aria-label', label); e.title = label; e.appendChild(icon(ic)); return e; }
  function themeBtn(full) {
    var t = T[L], dk = getTheme() === 'dark', b = el('button', 'hb hb-th' + (full ? ' hb-thf' : '')); b.type = 'button'; b.setAttribute('aria-label', t.theme + (dk ? ': ON' : ': OFF')); b.title = t.theme; b.setAttribute('aria-pressed', dk ? 'true' : 'false'); b.appendChild(icon('half'));
    if (full) b.appendChild(el('span', 'sw-k'));
    b.addEventListener('click', function (e) { e.stopPropagation(); setTheme(dk ? 'light' : 'dark'); }); return b;
  }
  /* notifications: bell, unread dot, dropdown. Source: review cards due now. Seen-at is a synced key (latest wins). */
  var NSEEN = 'german-notif.seen.v1', nBell = null, nPanel = null;
  function nDue() {
    var o = {}; try { o = JSON.parse(localStorage.getItem('german-exam.review.v1') || '{}') || {}; } catch (e) {}
    var now = Date.now(), n = 0, mx = 0; Object.keys(o).forEach(function (k) { var c = o[k]; if (c && c.box < 3 && c.due <= now) { n++; if (c.due > mx) mx = c.due; } });
    return { n: n, mx: mx };
  }
  function nSeen() { try { return +localStorage.getItem(NSEEN) || 0; } catch (e) { return 0; } }
  function nUnread() { var d = nDue(); return d.n > 0 && d.mx > nSeen(); }
  function nClose() { if (nPanel) { nPanel.classList.remove('open'); nPanel.hidden = true; } if (nBell) nBell.setAttribute('aria-expanded', 'false'); }
  function nPaint() {
    var d = nDue(), un = d.n > 0 && d.mx > nSeen(), nb = document.querySelector('.hb-bell');
    if (nb) { nb.classList.toggle('has-dot', un); nb.setAttribute('aria-label', un ? 'Notifications, unread' : 'Notifications'); }
    var p = document.getElementById('sn-notif'); if (!p || p.hidden) return;
    var old = p.querySelector('.ni'); if (old) old.remove();
    var it;
    if (d.n) { it = a(NPROOT + 'learning/deutsch/exam/?l=review', '', 'mi ni'); it.appendChild(el('span', 'nd')); var nt = el('span', 'nt'); nt.appendChild(el('b', '', d.n + (d.n === 1 ? ' word' : ' words') + ' to review')); nt.appendChild(el('small', '', 'Review cards \u00b7 tap to start')); it.appendChild(nt); it.addEventListener('click', nClose); }
    else { it = el('div', 'mi ni off'); var n2 = el('span', 'nt'); n2.appendChild(el('b', '', 'All caught up')); n2.appendChild(el('small', '', 'New reminders show here')); it.appendChild(n2); }
    p.appendChild(it);
  }
  function bellBtn() {
    var b = el('button', 'hb hb-bell'); b.type = 'button'; b.setAttribute('aria-label', 'Notifications'); b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false'); nBell = b;
    var s = icon('bell'); b.appendChild(s); b.appendChild(el('span', 'nb-dot'));
    var old = document.getElementById('sn-notif'); if (old) old.remove();
    var p = el('div', 'mp'); p.id = 'sn-notif'; p.hidden = true; nPanel = p;
    var cx = el('button', 'mi mclose'); cx.type = 'button'; cx.setAttribute('aria-label', 'Close'); cx.appendChild(el('span', 'mt', 'Notifications')); cx.appendChild(el('span', 'mx', '\u2715')); cx.addEventListener('click', function (e) { e.stopPropagation(); nClose(); }); p.appendChild(cx);
    document.body.appendChild(p);
    b.addEventListener('click', function (e) {
      e.stopPropagation(); var open = p.hidden;
      if (open) { setOpen(false); if (np.open) { np.open = false; npUI(); } p.hidden = false; p.classList.add('open'); b.setAttribute('aria-expanded', 'true'); try { localStorage.setItem(NSEEN, String(Date.now())); } catch (x) {} }
      else nClose();
      nPaint();
    });
    p.addEventListener('click', function (e) { e.stopPropagation(); });
    setTimeout(nPaint, 0);
    return b;
  }
  window.__snNotif = function () { nPaint(); };
  if (!window.__snNT) { window.__snNT = window.setInterval(function () { if (window.__snNotif) window.__snNotif(); }, 5000); try { var ri = window.__snr.iv.indexOf(window.__snNT); if (ri >= 0) window.__snr.iv.splice(ri, 1); } catch (e) {} window.addEventListener('germansync-change', function () { if (window.__snNotif) window.__snNotif(); }); window.addEventListener('storage', function () { if (window.__snNotif) window.__snNotif(); }); document.addEventListener('visibilitychange', function () { if (window.__snNotif) window.__snNotif(); }); document.addEventListener('click', function () { if (nPanel && !nPanel.hidden) nClose(); }); document.addEventListener('keydown', function (e) { if (e.key === 'Escape') nClose(); }); }
  function drawHeader() {
    var t = T[L]; hdr.textContent = ''; hdr.setAttribute('dir', dir());
    menuBtn = el('button', 'hb hb-m'); menuBtn.type = 'button'; menuBtn.setAttribute('aria-label', t.menu); menuBtn.textContent = t.menu;
    menuBtn.addEventListener('click', function (e) { e.stopPropagation(); nClose(); if (np.open) { np.open = false; npUI(); } toggle(); }); menuBtn.setAttribute('aria-haspopup', 'true'); menuBtn.setAttribute('aria-expanded', 'false');
    var lf = el('div', 'hl'), rg = el('div', 'hr');
    if (PG.kind !== 'home') { var ti = el('div', 'ht', title()); ti.setAttribute('aria-current', 'page'); lf.appendChild(ti); }
    hdr.appendChild(lf); hdr.appendChild(el('div', 'hm')); hdr.appendChild(rg);
    if (PG.kind === 'lesson') {
      var grp = el('div', 'hg');
      var rb = el('button', 'hb hb-r'); rb.type = 'button'; rb.setAttribute('aria-label', RS[L].t); rb.title = RS[L].t; rb.appendChild(icon('reset')); rb.appendChild(el('span', 'hb-rt', RS[L].t)); rb.addEventListener('click', askReset); grp.appendChild(rb);
      var pb = el('button', 'hb hb-r hb-pg'); pb.type = 'button'; pb.setAttribute('aria-label', 'Progress'); pb.title = 'Progress'; pb.className += ' hb-ring'; pb.appendChild(ringIcon()); pb.addEventListener('click', function (e) { e.stopPropagation(); document.documentElement.classList.toggle('prog-open'); }); grp.appendChild(pb);
      if (PG.level === 'a1' && PG.sid === '28') grp.appendChild(ilink('a1/s28/exam/', 'file', t.exam, 'hb hb-s'));
      rg.appendChild(grp);
    }
    if (PG.kind === 'list') {
      var lg = el('div', 'hg');
      if (PG.level) { lg.appendChild(ilink(PG.level + '/files/', 'file', PG.level.toUpperCase() + ' ' + t.files)); }
      if (lg.childNodes.length) rg.appendChild(lg);
    }
    if (PG.kind === 'training') {
      var tg = el('div', 'hg'), tpth = location.pathname;
      if (/\/training\/library\/[^\/]+/.test(tpth)) {
        var mu = document.querySelector('.tx-muscs span'); var mt = mu ? mu.textContent.trim() : '';
        if (mt) { var mp = el('span', 'hb hb-p hb-mu', mt); tg.appendChild(mp); }
        var bk = a('training/', '', 'hb hb-s'); bk.setAttribute('aria-label', 'Back to exercise list'); bk.title = 'Back to exercise list'; bk.appendChild(icon(rtl0() ? 'next' : 'prev')); tg.appendChild(bk);
      } else if (!/\/training\/program/.test(tpth)) tg.appendChild(ilink('training/program/', 'clip', 'Workout plan'));
      else tg.appendChild(ilink('training/', 'list', 'Exercise Library'));
      if (tg.childNodes.length) rg.appendChild(tg);
    }
    var ub = el('button', 'hb hb-u gsu-u'); ub.type = 'button'; ub.setAttribute('aria-label', 'Sync progress'); ub.title = 'Sync progress'; ub.appendChild(icon('gsync')); ub.appendChild(el('span', 'gsu-ring')); ub.appendChild(el('span', 'gsu-udot'));
    ub.addEventListener('click', function (e) { e.stopPropagation(); if (window.GermanSync && window.GermanSync.syncIcon) window.GermanSync.syncIcon(); else location.href = location.href.replace(/(\/Jarvis\/).*$/, '$1progress/?sync=1'); });
    rg.appendChild(themeBtn(PG.kind === 'home'));
    rg.appendChild(ub); setTimeout(function () { if (window.GermanSync && window.GermanSync.paint) window.GermanSync.paint(); }, 0);
    rg.insertBefore(npEq(), rg.firstChild);
    rg.appendChild(bellBtn());
    var ur = el('button', 'hb hb-u hb-usr'); ur.type = 'button'; ur.setAttribute('aria-label', 'User'); ur.title = 'User'; ur.appendChild(icon('guser'));
    ur.addEventListener('click', function (e) { e.stopPropagation(); var base = location.href.replace(/(\/Jarvis\/).*$/, '$1'); if (/^https?:\/\/[^/]+\/Jarvis\/(index\.html)?(#.*)?$/.test(location.href)) { location.hash = '#user'; setOpen(false); } else location.href = base + '#user'; });
    rg.appendChild(ur);
    syncGate(); syncLesson();
  }
  function rtl0() { return L === 'ar'; }
  function homeTrainingIcon() {
    if (PG.kind !== 'home') return;
    [['training/', 'dumbbell'], ['learning/', 'book']].forEach(function (r) {
      var x = document.querySelector('#app a[href="' + r[0] + '"] > strong'); if (!x || x.getAttribute('data-ic')) return;
      x.setAttribute('data-ic', '1'); x.textContent = ''; var i = icon(r[1]); i.setAttribute('width', '30'); i.setAttribute('height', '30'); x.appendChild(i);
    });
  }
  function trimHubHead() {
    if (!/^(home|learning|deutsch|list)$/.test(PG.kind)) return;
    var app = document.getElementById('app'); if (!app) return;
    var h1 = app.querySelector('h1'); if (!h1 || h1.classList.contains('sn-gone')) return;
    h1.classList.add('sn-gone');
    var n = h1.nextElementSibling; if (n && n.tagName === 'P') n.classList.add('sn-gone');
  }
  (function () {
    if (!/^(home|learning|deutsch|list)$/.test(PG.kind)) return;
    var app = document.getElementById('app'); if (!app || !window.MutationObserver) return;
    new MutationObserver(function () { trimHubHead(); markDone(); }).observe(app, { childList: true, subtree: true });
  })();
  function trimTrainingHead() {
    if (PG.kind !== 'training') return;
    var m = document.querySelector('main.tx'); if (!m) return;
    var pth = location.pathname, h = [];
    var h1 = m.querySelector('h1'); if (!h1) return;
    var h1b = h1.parentNode !== m ? h1.parentNode : h1;
    if (/\/training\/library\/[^\/]+/.test(pth)) { h.push(m.querySelector('.xd-nav'), h1, m.querySelector('.tx-note')); }
    else {
      h.push(h1b);
      h.push(m.querySelector('.tx-note'));
    }
    h.forEach(function (x) { if (x) x.classList.add('sn-gone'); });
  }
  var RS = { en: { t: 'Reset answers', q: 'Reset all answers in this session? Your checklist progress stays.', y: 'Reset', n: 'Cancel' }, ar: { t: 'مسح الإجابات', q: 'تمسح كل إجابات الجلسة دي؟ تقدّم القايمة هيفضل زي ما هو.', y: 'امسح', n: 'إلغاء' } };
  function askReset() {
    var old = document.getElementById('sn-rs'); if (old) old.remove();
    var r = RS[L], w = el('div', 'rs'); w.id = 'sn-rs'; w.setAttribute('dir', dir()); w.setAttribute('role', 'dialog');
    var box = el('div', 'rsb'); box.appendChild(el('p', '', r.q));
    var row = el('div', 'rsr'), y = el('button', 'sbn rs-y', r.y), n = el('button', 'sbn', r.n); y.type = n.type = 'button';
    n.addEventListener('click', function () { w.remove(); });
    y.addEventListener('click', function () { w.remove(); if (window.__resetAnswers) window.__resetAnswers(); });
    w.addEventListener('click', function (e) { if (e.target === w) w.remove(); });
    row.appendChild(y); row.appendChild(n); box.appendChild(row); w.appendChild(box); document.body.appendChild(w);
  }
  function syncGate() { var on = !!document.getElementById('lock-btn'); if (updB) updB.style.display = on ? '' : 'none'; if (lockB) lockB.style.display = on ? '' : 'none'; if (on !== gateOn) { gateOn = on; drawPanel(); } }
  function drawPanel() {
    var t = T[L], k = PG.kind;
    if (!panel) { panel = el('div', 'mp'); panel.id = 'sn-menu'; document.body.appendChild(panel); }
    panel.textContent = ''; panel.setAttribute('dir', dir()); panel.setAttribute('aria-label', t.site); panel.hidden = !panel.classList.contains('open') && true;
    var bar = el('div', 'tb'); bar.setAttribute('dir', 'ltr'); bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Display and site tools');
    function tbn(name, aria, fn, pressed) { var b = el('button', 'tbn'); b.type = 'button'; b.setAttribute('aria-label', aria); b.title = aria; if (name.length > 1 && I[name]) b.appendChild(icon(name)); if (pressed != null) b.setAttribute('aria-pressed', pressed ? 'true' : 'false'); b.addEventListener('click', function (e) { e.stopPropagation(); fn(); }); return b; }
    var zg = el('div', 'tbz'); zg.appendChild(tbn('minus', t.zout, function () { setZoom(getZoom() - 0.1); })); zg.appendChild(el('span', 'tbv', String(Math.round(getZoom() * 100)))); zg.appendChild(tbn('plus', t.zin, function () { setZoom(getZoom() + 0.1); })); bar.appendChild(zg);
    if (document.getElementById('lock-btn')) bar.appendChild(tbn('refresh', t.upd, function () { var o = document.getElementById('upd-btn'); if (o) o.click(); }));
    if (isBrowse()) { var lm = layMode(), nx = lm === 'list' ? 'cards' : (lm === 'cards' ? 'tiles' : 'list'); bar.appendChild(tbn('lay_' + lm, 'Layout: ' + lm, function () { setLay(nx); })); }
    if (document.getElementById('lock-btn')) bar.appendChild(tbn('lock', t.lock, function () { var o = document.getElementById('lock-btn'); if (o) o.click(); }));
    var gb = tbn('guser', 'User settings', function () { var base = location.href.replace(/(\/Jarvis\/).*$/, '$1'); if (/^https?:\/\/[^/]+\/Jarvis\/(index\.html)?(#.*)?$/.test(location.href)) { location.hash = '#user'; setOpen(false); } else location.href = base + '#user'; }); gb.className += ' gsu-mu'; bar.appendChild(gb);
    var cx = el('button', 'mi mclose'); cx.type = 'button'; cx.setAttribute('aria-label', 'Close'); cx.appendChild(el('span', 'mt', 'Close')); cx.appendChild(el('span', 'mx', '\u2715')); cx.addEventListener('click', function (e) { e.stopPropagation(); setOpen(false); }); panel.appendChild(cx);
    function row(h, ic, label, cur, depth, badge, off) {
      var e = off ? el('div', 'mi off') : a(h, '', 'mi'); if (off) e.setAttribute('aria-disabled', 'true');
      if (cur) { e.className += ' cur'; e.setAttribute('aria-current', 'page'); }
      if (depth) e.className += ' d' + depth;
      var i = el('span', 'mic'); if (badge) i.textContent = badge; else i.appendChild(icon(ic)); e.appendChild(i);
      e.appendChild(el('span', 'mt', label)); panel.appendChild(e); return e;
    }
    var NK = 'german-site.nav', st0 = {};
    try { st0 = JSON.parse(sessionStorage.getItem(NK) || '{}') || {}; } catch (e) {}
    var forced = { learning: k === 'learning' || k === 'deutsch' || (PG.level && k !== 'home' && k !== 'training'), deutsch: k === 'deutsch' || (!!PG.level && k !== 'home' && k !== 'training') };
    ['a1', 'a2', 'b1'].forEach(function (lv) { forced[lv] = PG.level === lv && k !== 'deutsch' && k !== 'learning'; });
    function isOpen(key) { return key in st0 ? !!st0[key] : !!forced[key]; }
    function toggleRow(key, ic, label, badge, depth, kids, cur, href) {
      var o = isOpen(key), b = el('button', 'mi mt-' + depth + (cur ? ' cur' : '')); b.type = 'button';
      b.setAttribute('aria-expanded', o ? 'true' : 'false'); if (cur) b.setAttribute('aria-current', 'page');
      var g = el('div', 'mg g' + depth); g.hidden = !o; g.id = 'sn-g-' + key; b.setAttribute('aria-controls', g.id);
      function flip(e) {
        e.stopPropagation(); var n = g.hidden; g.hidden = !n; b.setAttribute('aria-expanded', n ? 'true' : 'false');
        if (n && b.parentNode) [].forEach.call(b.parentNode.children, function (c) { if (c !== b && c.getAttribute && c.getAttribute('aria-controls') && c.getAttribute('aria-expanded') === 'true') { var og = document.getElementById(c.getAttribute('aria-controls')); c.setAttribute('aria-expanded', 'false'); if (og) { og.hidden = true; st0[og.id.replace('sn-g-', '')] = false; } } });
        st0[key] = n; try { sessionStorage.setItem(NK, JSON.stringify(st0)); } catch (x) {}
      }
      if (href) {
        var w = el('div', 'mw mt-' + depth), lk = a(href, '', 'mi' + (cur ? ' cur' : '')); if (cur) lk.setAttribute('aria-current', 'page');
        var li = el('span', 'mic'); if (badge) li.textContent = badge; else li.appendChild(icon(ic)); lk.appendChild(li); lk.appendChild(el('span', 'mt', label));
        b.className = 'mi chb'; b.setAttribute('aria-label', label); b.title = label; b.appendChild(el('span', 'chv'));
        b.addEventListener('click', flip);
        w.appendChild(lk); w.appendChild(b); panel.appendChild(w);
      } else {
        var i = el('span', 'mic'); if (badge) i.textContent = badge; else i.appendChild(icon(ic)); b.appendChild(i);
        b.appendChild(el('span', 'mt', label)); b.appendChild(el('span', 'chv'));
        b.addEventListener('click', flip);
        panel.appendChild(b);
      }
      panel.appendChild(g);
      var save = panel; panel = g; kids(); panel = save;
    }
    row('./', 'home', t.home, k === 'home');
    toggleRow('learning', 'book', t.learning, null, 0, function () {
      toggleRow('deutsch', null, t.deutsch, 'De', 1, function () {
        toggleRow('a1', null, t.level + ' A1', 'A1', 2, function () {
          row('learning/deutsch/a1/', 'list', t.lessons, k === 'list' && PG.level === 'a1', 3);
          row('a1/files/', 'file', 'A1 ' + t.files, k === 'files' && PG.level === 'a1', 3);
        }, false, null);
        toggleRow('a2', null, t.level + ' A2', 'A2', 2, function () { row('learning/deutsch/a2/', 'list', t.lessons, k === 'list' && PG.level === 'a2', 3); row('a2/files/', 'file', 'A2 ' + t.files, k === 'files' && PG.level === 'a2', 3); }, false, null);
        toggleRow('b1', null, t.level + ' B1', 'B1', 2, function () { row('learning/deutsch/b1/', 'list', t.lessons, k === 'list' && PG.level === 'b1', 3); row('b1/files/', 'file', 'B1 ' + t.files, k === 'files' && PG.level === 'b1', 3); }, false, null);
        row('learning/deutsch/exam/', 'chart', 'Training & Exam', k === 'dexam', 2);
      }, false, null);
    }, false, null);
    row('progress/', 'chart', L === 'ar' ? '\u062a\u0642\u062f\u0651\u0645\u064a' : 'My progress', k === 'dprog', 0);
    row('training/', 'dumbbell', t.training, k === 'training', 0);
    panel.appendChild(bar);
    panel.querySelectorAll('a.mi').forEach(function (x) { x.addEventListener('click', function () { setOpen(false); }); });
  }
  /* Audio icon and popup. Any page that plays a lesson recording shows three small bars left of Menu. Tapping them opens
     the controls. The page cannot keep sound running across page loads, so on another page the popup resumes the same
     recording at the same position when the user taps play. */
  function npLoad() { try { var s = JSON.parse(localStorage.getItem(NPK) || 'null'); if (s && s.id && Date.now() - s.ts < 864e5) return s; } catch (e) {} return null; }
  function npSave() { try { if (np.st) { np.st.ts = Date.now(); localStorage.setItem(NPK, JSON.stringify(np.st)); } else localStorage.removeItem(NPK); } catch (e) {} }
  function npAudio() { var a = np.cur && np.cur.isConnected && np.cur.getAttribute('src') ? np.cur : null; return a || np.ghost; }
  function npIsPlaying() { var a = npAudio(); return !!(a && !a.paused && !a.ended); }
  function npLevel() { var b = document.body && document.body.getAttribute('data-level'), m = location.pathname.match(/\/(a1|a2|b1)\//); return b || (m && m[1]) || 'a1'; }
  function npIdOf(a) {
    var d = a.getAttribute('data-sn'); if (d) return d;
    var ls = a.getAttribute('data-lesson'); if (!ls) return '';
    var tr = a.getAttribute('data-track'); return npLevel() + '|' + ls + '|' + (tr ? (+tr - 1) : -1);
  }
  function npResolve(id) {
    var p = id.split('|'), lv = p[0], key = p[1], k = +p[2];
    if (np.blobs[id]) return Promise.resolve(np.blobs[id]);
    return fetch(NPROOT + 'data/audio.json').then(function (r) { return r.json(); }).then(function (d) {
      var e = null; (d[lv] || []).forEach(function (x) { if (String(x.n !== undefined ? x.n : x.id) === key) e = x; });
      if (!e) throw new Error('nf'); var tk = (e.tracks && e.tracks.length) ? e.tracks[k < 0 ? 0 : k] : e; if (!tk) throw new Error('nf');
      if (tk.src) return NPROOT + tk.src;
      return Promise.all(tk.parts.map(function (q) { return fetch(NPROOT + q).then(function (r) { if (!r.ok) throw new Error('part'); return r.text(); }); })).then(function (x) {
        var bin = atob(x.join('').replace(/\s+/g, '')), u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        return (np.blobs[id] = URL.createObjectURL(new Blob([u8], { type: tk.mime || 'audio/mp4' })));
      });
    });
  }
  function npGhost(cb) {
    var s = np.st, t0 = s ? s.t : 0; if (!s) return;
    if (np.ghost && np.ghostId === s.id) { cb(np.ghost); return; }
    if (np.ghost) { try { np.ghost.pause(); } catch (e) {} }
    var g = new Audio(); g.preload = 'auto'; np.ghost = g; np.ghostId = s.id; np.msg = 'Loading...'; npUI();
    ['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata', 'durationchange'].forEach(function (ev) { g.addEventListener(ev, function (e) { npEvent(g, e.type); }); });
    npResolve(s.id).then(function (u) {
      if (np.ghost !== g) return; g.src = u; np.msg = '';
      g.addEventListener('loadedmetadata', function f() { g.removeEventListener('loadedmetadata', f); if (t0 && t0 < g.duration - 2) { try { g.currentTime = t0; } catch (e) {} } cb(g); });
      g.load();
    }).catch(function () { np.msg = 'Could not load the audio. Open the recording page.'; np.ghost = null; np.ghostId = ''; npUI(); });
  }
  function npToggle() {
    var a = npAudio();
    if (a && a.getAttribute('src') && (a === np.cur || (a === np.ghost && np.st && np.ghostId === np.st.id))) { if (a.paused) { var q = a.play(); if (q && q.catch) q.catch(function () {}); } else a.pause(); return; }
    npGhost(function (g) { var q = g.play(); if (q && q.catch) q.catch(function () {}); });
  }
  function npSeek(d) { var a = npAudio(); if (!a || !a.getAttribute('src')) { if (np.st) { np.st.t = Math.max(0, (np.st.t || 0) + d); npSave(); npUI(); } return; } try { a.currentTime = Math.max(0, Math.min(a.duration || 1e9, a.currentTime + d)); } catch (e) {} }
  function npEvent(a, type) {
    if (a === np.ghost && np.cur && np.cur.isConnected && !np.cur.paused) return;
    var id = a === np.ghost ? np.ghostId : npIdOf(a); if (!id) return;
    if (type === 'play') {
      if (a !== np.ghost) { try { [].forEach.call(document.querySelectorAll('#np-hold audio'), function (o) { if (o !== a && !o.paused) o.pause(); }); } catch (e) {} np.cur = a; if (np.ghost && !np.ghost.paused) { try { np.ghost.pause(); } catch (e) {} } }
      if (!np.st || np.st.id !== id || a !== np.ghost) {
        if (a !== np.ghost) {
          var held = !!(a.closest && a.closest('#np-hold')); var pn = held ? np.nowEl : document.querySelector('.pl-now'), h1 = held ? null : document.querySelector('h1');
          np.st = { id: id, title: (pn && pn.textContent) || (h1 && h1.textContent) || document.title, sub: pn ? npLevel().toUpperCase() + ' playlist' : (a.getAttribute('aria-label') || 'Lesson audio'), owner: held && np.st && np.st.owner ? np.st.owner : location.pathname + location.search, t: a.currentTime || 0, dur: a.duration || 0 };
        }
      }
      if ('mediaSession' in navigator && np.st) { try { navigator.mediaSession.metadata = new MediaMetadata({ title: np.st.title, artist: 'Deutsch by Barbary', album: np.st.id.split('|')[0].toUpperCase() }); } catch (e) {} }
    }
    if (!np.st || np.st.id !== id) return;
    if (a !== np.ghost && np.cur !== a) return;
    var n = Date.now();
    if (type === 'play') npApplyRep();
    if (type === 'ended') np.st.t = 0; else if (isFinite(a.currentTime) && (type === 'play' || type === 'pause' || type === 'timeupdate') && !(a === np.ghost && a.seeking)) np.st.t = a.currentTime;
    if (isFinite(a.duration)) np.st.dur = a.duration;
    np.st.playing = type === 'play' || (type !== 'pause' && type !== 'ended' && !a.paused);
    if (type !== 'timeupdate' || n - np.last > 1000) { np.last = n; npSave(); }
    if (type === 'ended' && a === np.ghost && np.mode !== 'one') npAdvance();
    npUI();
  }
  function npFmt(t) { t = Math.floor(t || 0); var m = Math.floor(t / 60), s = t % 60; return m + ':' + (s < 10 ? '0' : '') + s; }
  function npClose() { var a = npAudio(); if (a) { try { a.pause(); } catch (e) {} } try { [].forEach.call(document.querySelectorAll('#np-hold audio'), function (o) { o.pause(); o.removeAttribute('src'); o.load(); o.remove(); }); if (window.__snr) window.__snr.stash = {}; } catch (e) {} np.nowEl = null; np.st = null; np.open = false; np.cur = null; if (np.ghost) { np.ghost = null; np.ghostId = ''; } npSave(); npUI(); }
  function npSvg(d, w, stroke) { var sp = document.createElement('span'); sp.innerHTML = '<svg viewBox="0 0 24 24" width="' + w + '" height="' + w + '" aria-hidden="true"><path d="' + d + '" fill="' + (stroke ? 'none' : 'currentColor') + '"' + (stroke ? ' stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"' : '') + '/></svg>'; return sp.firstChild; }
  function npBtn(cls, label, fn) { var b = el('button', cls); b.type = 'button'; b.setAttribute('aria-label', label); b.addEventListener('click', function (e) { e.stopPropagation(); fn(); }); return b; }
  var NP_EN = ["Breaking the ice (\"I can\")", "Giving the sentence life", "Review and locking in the building blocks", "Starting with the other pronouns", "Obligation and need", "Travel and being able to buy things", "How to give your opinion about food", "The imperative and giving reasons", "The full family of modal verbs", "The capstone: introducing yourself", "The world of nouns and articles", "Numbers and age", "My family and my things", "Comparing adjectives (bigger than / better than)", "Cancelling a formal appointment", "At the doctor and describing pain", "Master class (part 1)", "Master class (part 2)", "Master class (part 3: the finale)", "All about questions (how to ask in German)", "The weather", "When? (time prepositions)", "Where and where to? (place prepositions)", "How to talk about the future", "What happened? (the perfect tense, Perfekt)", "The quick storytelling past", "Writing an email", "The form and the conversation"];
  np.items = np.items || {};
  function npItems(lv) {
    if (np.items[lv]) return Promise.resolve(np.items[lv]);
    var ix = lv === 'a1' ? Promise.resolve(null) : fetch(NPROOT + 'data/' + lv + '-index.json').then(function (r) { return r.json(); }).catch(function () { return null; });
    return Promise.all([fetch(NPROOT + 'data/audio.json').then(function (r) { return r.json(); }), ix]).then(function (x) {
      var out = [], ti = {}; ((x[1] && x[1].sessions) || []).forEach(function (q) { ti[String(q.sid)] = String(q.title || '').replace(/^(Session|Episode)\s*\d+[a-z]*:\s*/i, ''); });
      (x[0][lv] || []).forEach(function (e) {
        var key = String(e.n !== undefined ? e.n : e.id), num = mergedNum(lv, e.n !== undefined ? String(e.n) : String(e.id).toUpperCase()), tt = lv === 'a1' ? (NP_EN[e.n - 1] || '') : (ti[key] || '');
        if (e.tracks && e.tracks.length > 1) e.tracks.forEach(function (t, k) { out.push({ id: lv + '|' + key + '|' + k, num: num, title: (tt || num) + ' (' + (t.label || 'Part ' + (k + 1)) + ')', base: tt || num, part: (k + 1) + '/' + e.tracks.length, dur: t.dur }); });
        else out.push({ id: lv + '|' + key + '|' + (e.tracks && e.tracks.length ? 0 : -1), num: num, title: tt || num, dur: e.dur });
      });
      return (np.items[lv] = out);
    });
  }
  function npScrollCur(center) {
    var l = np.ls; if (!l) return; var c = l.querySelector('.cur');
    if (c && center && np.pop && !np.pop.hidden) l.scrollTop = Math.max(0, c.offsetTop - (l.clientHeight - c.offsetHeight) / 2);
    npChip();
    if (np.lsFade) np.lsFade();
  }
  function npChip() {
    if (!np.chip) { np.chip = npBtn('npchip', 'Go to the recording that is playing', function () { npScrollCur(true); }); np.chip.hidden = true; if (np.pop) np.pop.appendChild(np.chip); }
    var l = np.ls, c = l && l.querySelector('.cur'), ch = np.chip; if (!ch) return; if (np.pop && !ch.parentNode) np.pop.appendChild(ch);
    if (!c || !l.clientHeight) { ch.hidden = true; return; }
    var up = c.offsetTop + c.offsetHeight / 2 < l.scrollTop + 4, dn = c.offsetTop + c.offsetHeight / 2 > l.scrollTop + l.clientHeight - 4;
    if (!up && !dn) { ch.hidden = true; return; }
    ch.hidden = false; ch.textContent = (up ? '\u2191 ' : '\u2193 ') + 'Now playing'; ch.className = 'npchip ' + (up ? 'up' : 'dn');
    ch.style.top = (up ? l.offsetTop + 6 : l.offsetTop + l.clientHeight - 34) + 'px';
  }
  function npFill() { if (np.lsFade) setTimeout(np.lsFade, 60); if (np.lsFade) setTimeout(np.lsFade, 400);
    if (!np.ls) return; var lv = np.lv || npLevel();
    [].forEach.call(np.lvs.children, function (b) { var on = b.getAttribute('data-lv') === lv; b.className = 'lvb' + (on ? ' on' : ''); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    np.ls.textContent = '';
    npItems(lv).then(function (items) {
      if ((np.lv || npLevel()) !== lv) return; np.ls.textContent = '';
      items.forEach(function (it) {
        var b = el('button', 'npi' + (np.st && np.st.id === it.id ? ' cur' : '')); b.type = 'button'; b.appendChild(el('span', 'npn', it.num)); b.appendChild(el('span', 'npt', it.part ? it.base : it.title)); if (it.part) b.appendChild(el('span', 'npp', it.part));
        b.addEventListener('click', function (e) { e.stopPropagation(); npChoose(it, lv); }); np.ls.appendChild(b);
      });
      npScrollCur(true);
    }).catch(function () { np.ls.textContent = ''; np.ls.appendChild(el('div', 'er', 'Could not load the list.')); });
  }
  function npChoose(it, lv) {
    try { if (np.cur) np.cur.pause(); if (np.ghost) np.ghost.pause(); [].forEach.call(document.querySelectorAll('#np-hold audio'), function (o) { o.pause(); o.removeAttribute('src'); o.load(); o.remove(); }); if (window.__snr) window.__snr.stash = {}; } catch (e) {}
    np.cur = null; np.nowEl = null; np.ghost = null; np.ghostId = '';
    var rootP = new URL(NPROOT, location.href).pathname;
    np.st = { id: it.id, title: it.num + '. ' + it.title, sub: lv.toUpperCase() + ' playlist', owner: '', t: 0, dur: it.dur || 0, playing: true };
    np.open = false; npSave(); npUI(); npGhost(function (g) { try { g.play(); } catch (e) {} });
  }
  try { if (!np.mode) { var mm = localStorage.getItem('german-site.np.mode'); np.mode = mm === 'one' || mm === 'shuffle' ? mm : 'all'; } } catch (e) { np.mode = np.mode || 'all'; }
  function npApplyRep() { [np.cur, np.ghost].forEach(function (x) { if (x) { try { x.loop = np.mode === 'one'; } catch (e) {} } }); }
  var NP_IC = { all: 'M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2z', one: 'M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2zM13 15V9h-1l-2 1v1h1.5v4z', shuffle: 'M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z' };
  var NP_LB = { all: 'Repeat all. Tap for repeat one', one: 'Repeat one. Tap for shuffle', shuffle: 'Shuffle. Tap for repeat all' };
  function npDur() { var a = npAudio(), s = np.st; return (a && isFinite(a.duration) && a.duration) || (s && s.dur) || 0; }
  function npSeekTo(sec) { var a = npAudio(), live = a && a.getAttribute('src') && (a === np.cur || a === np.ghost); sec = Math.max(0, sec); if (live) { try { a.currentTime = Math.min(sec, (a.duration || sec)); } catch (e) {} } else if (np.st) { np.st.t = sec; npSave(); } npUI(); }
  function npAdvance() {
    var s = np.st; if (!s) return; var lv = String(s.id).split('|')[0];
    npItems(lv).then(function (items) {
      if (!items.length || !np.st || np.st.id !== s.id) return; var i = -1, n; items.forEach(function (it, k) { if (it.id === s.id) i = k; });
      if (np.mode === 'shuffle' && items.length > 1) { do { n = Math.floor(Math.random() * items.length); } while (n === i); } else n = (i + 1) % items.length;
      var keep = np.open; npChoose(items[n], lv); if (keep) { np.open = true; np.lv = lv; npUI(); }
    });
  }
  function npPop() {
    if (np.pop) return np.pop;
    var box = el('div', 'np-pop'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Audio player'); box.hidden = true;
    var hd = el('div', 'hd'), tt = npBtn('ttl', 'Open the page of this recording', function () {
      var s = np.st; if (!s) return; np.open = false; npUI();
      if (s.owner && !/\/playlist\//.test(s.owner) && s.owner !== location.pathname + location.search) { npSave(); if (window.__snr && window.__snr.go) window.__snr.go(s.owner); else location.href = s.owner; }
    });
    np.ti = el('div', 't'); np.mo = el('div', 'm'); tt.appendChild(np.ti); tt.appendChild(np.mo);
    var xb = npBtn('x', 'Close the player', npClose); xb.appendChild(npSvg('M6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z', 16));
    hd.appendChild(tt); hd.appendChild(xb);
    np.bar = el('div', 'bar'); np.bi = document.createElement('i'); np.bth = el('span', 'th'); np.bar.appendChild(np.bi); np.bar.appendChild(np.bth);
    np.bar.setAttribute('role', 'slider'); np.bar.setAttribute('aria-label', 'Seek'); np.bar.tabIndex = 0;
    var fr = function (e) { var r = np.bar.getBoundingClientRect(); return r.width ? Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) : 0; };
    var paint = function (f) { np.bi.style.width = f * 100 + '%'; np.bth.style.left = f * 100 + '%'; np.tm.textContent = npFmt(f * npDur()); };
    np.bar.addEventListener('pointerdown', function (e) { if (!npDur()) return; e.preventDefault(); e.stopPropagation(); np.drag = true; try { np.bar.setPointerCapture(e.pointerId); } catch (x) {} np.bar.classList.add('dr'); paint(fr(e)); });
    np.bar.addEventListener('pointermove', function (e) { if (np.drag) paint(fr(e)); });
    var fin = function (e) { if (!np.drag) return; np.drag = false; np.bar.classList.remove('dr'); npSeekTo(fr(e) * npDur()); };
    np.bar.addEventListener('pointerup', fin); np.bar.addEventListener('pointercancel', function () { np.drag = false; np.bar.classList.remove('dr'); npUI(); });
    np.bar.addEventListener('keydown', function (e) { var k = e.key; if (k === 'ArrowLeft' || k === 'ArrowDown') { e.preventDefault(); npSeek(-5); } else if (k === 'ArrowRight' || k === 'ArrowUp') { e.preventDefault(); npSeek(5); } });
    np.tm = el('div', 'tm'); np.tm2 = el('div', 'tm');
    var row = el('div', 'c'), b1 = npBtn('', 'Back 10 seconds', function () { npSeek(-10); }), b2 = npBtn('main', 'Play / pause', npToggle), b3 = npBtn('', 'Forward 10 seconds', function () { npSeek(10); });
    b1.appendChild(npSvg('M12 5V2L7 6l5 4V7a6 6 0 11-6 6', 22, true)); b3.appendChild(npSvg('M12 5V2l5 4-5 4V7a6 6 0 106 6', 22, true));
    var b4 = npBtn('rep', NP_LB.all, function () { np.mode = np.mode === 'all' ? 'one' : np.mode === 'one' ? 'shuffle' : 'all'; try { localStorage.setItem('german-site.np.mode', np.mode); } catch (e) {} npApplyRep(); npUI(); });
    np.rb = b4;
    np.pb = b2; row.appendChild(b1); row.appendChild(b2); row.appendChild(b3); row.appendChild(b4);
    var pr = el('div', 'pr'); pr.appendChild(np.tm); pr.appendChild(np.bar); pr.appendChild(np.tm2); np.ctl = [hd, pr, row];
    np.lvs = el('div', 'lvs'); np.ls = el('div', 'lst'); np.ls.setAttribute('role', 'list'); var lsFade = function () { npChip(); var e = np.ls, u = e.scrollTop > 2, d = e.scrollTop + e.clientHeight < e.scrollHeight - 2; e.classList.toggle('fu', u); e.classList.toggle('fd', d); }; np.ls.addEventListener('scroll', lsFade, { passive: true }); np.lsFade = lsFade; setTimeout(lsFade, 0);
    ['a1', 'a2', 'b1'].forEach(function (lv) { var b = npBtn('lvb', lv.toUpperCase(), function () { np.lv = lv; npFill(); }); b.setAttribute('data-lv', lv); b.textContent = lv.toUpperCase(); np.lvs.appendChild(b); });
    box.appendChild(hd); box.appendChild(pr); box.appendChild(row); box.appendChild(np.lvs); box.appendChild(np.ls);
    box.addEventListener('click', function (e) { e.stopPropagation(); });
    document.body.appendChild(box); np.pop = box;
    var qq = window.__snr, qo = qq ? qq.rec : 0; if (qq) qq.rec = false;
    document.addEventListener('click', function () { if (np.open) { np.open = false; npUI(); } });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && np.open) { np.open = false; npUI(); } });
    if (qq) qq.rec = qo;
    return box;
  }
  function npUI() {
    var s = np.st, on = !!s, pl = npIsPlaying();
    document.documentElement.classList.toggle('np-on', on); if (np.eq) { np.eq.className = 'sn-eq on' + (pl ? ' pl' : ''); np.eq.setAttribute('aria-expanded', np.open ? 'true' : 'false'); }
    if (!np.pop) return;
    var box = np.pop, was = np.wasOpen; np.wasOpen = np.open; box.hidden = !np.open; if (!np.open) return; if (!was && s) { var sl = String(s.id).split('|')[0]; if (/^(a1|a2|b1)$/.test(sl)) np.lv = sl; setTimeout(function () { npScrollCur(true); }, 40); } (np.ctl || []).forEach(function (c) { c.hidden = !on; }); if (!np.fillAt || np.fillAt !== (np.lv || npLevel()) + '|' + (s ? s.id : '')) { np.fillAt = (np.lv || npLevel()) + '|' + (s ? s.id : ''); npFill(); }
    var h = (window.__snr && window.__snr.hdr || hdr).getBoundingClientRect(); box.style.top = Math.max(0, h.bottom + 6) + 'px';
    if (!on) return; np.ti.textContent = s.title || ''; np.mo.textContent = np.msg || ''; np.mo.hidden = !np.msg;
    var a = npAudio(), live = a && a.getAttribute('src') && (a === np.cur || a === np.ghost), t = live ? a.currentTime : s.t, d = (a && isFinite(a.duration) && a.duration) || s.dur || 0;
    if (!np.drag) { var pc = (d ? Math.min(100, t / d * 100) : 0); np.bi.style.width = pc + '%'; np.bth.style.left = pc + '%'; np.tm.textContent = npFmt(t); np.bar.setAttribute('aria-valuenow', String(Math.round(t))); np.bar.setAttribute('aria-valuemax', String(Math.round(d))); } np.tm2.textContent = npFmt(d);
    if (np.rb && np.rb.getAttribute('data-m') !== np.mode) { np.rb.setAttribute('data-m', np.mode); np.rb.textContent = ''; np.rb.appendChild(npSvg(NP_IC[np.mode], 20)); np.rb.setAttribute('aria-label', NP_LB[np.mode]); np.rb.title = NP_LB[np.mode]; } if (np.rb) np.rb.className = 'rep' + (np.mode !== 'all' ? ' on' : ''); np.pb.textContent = ''; np.pb.appendChild(npSvg(pl ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5.5v13l11-6.5z', 22));
  }
  function npEq() {
    if (!np.eq) {
      np.eq = el('span', 'sn-eq'); np.eq.setAttribute('role', 'button'); np.eq.tabIndex = 0; np.eq.setAttribute('aria-label', 'Audio player'); np.eq.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" style="pointer-events:none"><path fill="currentColor" d="M12 3a9 9 0 0 0-9 9v5a3 3 0 0 0 3 3h1.5a1 1 0 0 0 1-1v-6a1 1 0 0 0-1-1H5v-1a7 7 0 0 1 14 0v1h-2.5a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1H18a3 3 0 0 0 3-3v-5a9 9 0 0 0-9-9z"/></svg>';
      np.eq.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); npPop(); np.open = !np.open; if (np.open && window.__snr) window.__snr.setOpen(false); npUI(); } });
      np.eq.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); npPop(); np.open = !np.open; if (np.open && window.__snr) window.__snr.setOpen(false); npUI(); });
      np.st = npLoad(); if (np.st) np.st.playing = false;
      var qq = window.__snr; var qo = qq ? qq.rec : 0; if (qq) qq.rec = false;
      ['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata', 'durationchange'].forEach(function (ev) {
        document.addEventListener(ev, function (e) { var a = e.target; if (a && a.tagName === 'AUDIO' && !(np.pop && np.pop.contains(a))) npEvent(a, ev); }, true);
      });
      window.addEventListener('pagehide', function () { if (np.st) { var a = npAudio(); if (a && isFinite(a.currentTime) && a.getAttribute('src')) np.st.t = a.currentTime; np.st.playing = false; npSave(); } });
      window.addEventListener('resize', function () { if (np.open) npUI(); });
      if (qq) qq.rec = qo;
      npUI();
    }
    return np.eq;
  }
  /* Preload the player list data once the page settles, so the first tap on the headphones opens a filled panel instead of waiting on data/audio.json (+ the level index). Fetches are small; failures retry on tap as before. */
  (function () {
    var warmed = false;
    function warm1(lv) { try { var p = npItems(lv); if (p && p.catch) p.catch(function () {}); } catch (e) {} }
    function warm() {
      if (warmed) return; warmed = true;
      var lv = npLevel(); warm1(lv);
      ['a1', 'a2', 'b1'].forEach(function (x, i) { if (x !== lv) setTimeout(function () { warm1(x); }, 2000 + i * 1500); });
    }
    if (document.readyState === 'complete') setTimeout(warm, 800);
    else window.addEventListener('load', function () { setTimeout(warm, 800); });
  })();
  function setOpen(o) { if (!panel) return; panel.classList.toggle('open', o); panel.hidden = !o; if (menuBtn) menuBtn.setAttribute('aria-expanded', o ? 'true' : 'false'); }
  function toggle() { setOpen(!panel.classList.contains('open')); }
  function drawActions() {
    var t = T[L], k = PG.kind, rtl = L === 'ar'; sub.textContent = ''; sub.setAttribute('dir', dir());
    var any = false; function add(x) { sub.appendChild(x); any = true; }
    sub.style.display = any ? '' : 'none';
  }
  function applyHub() {
    if (!HUB) return;
    var d = document.documentElement; d.lang = L; d.dir = dir();
    Array.prototype.forEach.call(document.querySelectorAll('[data-en]'), function (n) { n.textContent = n.getAttribute('data-' + L); });
    var h1 = document.querySelector('h1'), hn = h1 ? h1.textContent : ({ home: 'Home', learning: 'Learning', deutsch: 'Deutsch' }[PG.kind] || ''); if (hn) document.title = (L === 'ar' ? 'Jarvis: ' : 'Jarvis: ') + hn;
  }
  var TK = 'german-site.theme', ZK = 'german-site.zoom';
  function getTheme() { try { if (localStorage.getItem(TK + '.v') !== '2') { localStorage.removeItem(TK); localStorage.setItem(TK + '.v', '2'); } return localStorage.getItem(TK) === 'dark' ? 'dark' : 'light'; } catch (e) { return 'light'; } }
  /* layout and zoom are remembered per page (this device), with the last-used value as the fallback for pages not set yet */
  var PPK = 'german-site.pp';
  function ppKey(p) { return String(p || location.pathname).replace(/index\.html$/, ''); }
  function ppGet(p) { try { var o = JSON.parse(localStorage.getItem(PPK) || '{}'); return (o && o[ppKey(p)]) || {}; } catch (e) { return {}; } }
  function ppSet(k, v, p) { try { var o = JSON.parse(localStorage.getItem(PPK) || '{}'); if (!o || typeof o !== 'object') o = {}; var kk = ppKey(p); o[kk] = o[kk] || {}; o[kk][k] = v; localStorage.setItem(PPK, JSON.stringify(o)); } catch (e) {} }
  function getZoom(p) { try { var pz = ppGet(p).z; if (pz >= 0.6) return Math.min(pz, 1.5); } catch (e) {} return getZoomG(); }
  function getZoomG() { try { if (localStorage.getItem(ZK + '.v') !== '2') { localStorage.removeItem(ZK); localStorage.setItem(ZK + '.v', '2'); } var z = parseFloat(localStorage.getItem(ZK)); return z >= 0.6 ? Math.min(z, 1.5) : 0.8; } catch (e) { return 0.8; } }
  function applyView() { document.documentElement.classList.toggle('sn-dark', getTheme() === 'dark'); ['list', 'cards', 'tiles'].forEach(function (m) { document.documentElement.classList.toggle('sn-lay-' + m, layMode() === m); }); var tcm = document.querySelector('meta[name=theme-color]'); if (!tcm) { tcm = document.createElement('meta'); tcm.name = 'theme-color'; document.head.appendChild(tcm); } tcm.content = getTheme() === 'dark' ? '#2a2b2e' : '#f3f3f1'; var cm = document.querySelector('meta[name=color-scheme]'); if (cm) cm.content = getTheme() === 'dark' ? 'dark' : 'light dark'; var app = document.getElementById('app'); if (app) app.style.zoom = String(getZoom()); }
  var LAYK = 'german-site.layout';
  function isBrowse() { return /^(home|learning|deutsch|list)$/.test(PG.kind) || (PG.kind === 'training' && /\/training\/(index\.html)?$/.test(location.pathname)); }
  function layMode() { var v = null; try { v = ppGet().l || localStorage.getItem(LAYK); } catch (e) {} if (v === 'list' || v === 'cards' || v === 'tiles') return v; return PG.kind === 'list' ? 'cards' : 'tiles'; }
  function setLay(v) { try { localStorage.setItem(LAYK, v); } catch (e) {} ppSet('l', v); render(); }
  var TB = (function () { try { var sc = [].filter.call(document.scripts, function (q) { return /sitenav\.js/.test(q.src); })[0]; return sc ? new URL('../thumbs/', sc.src).href : null; } catch (e) { return null; } })();
  function thumb(a) {
    if (!TB || a.getAttribute('data-th')) return; a.setAttribute('data-th', '1');
    var m = /(a1|a2|b1)\/(s?[0-9a-z]+)\/?(?:[?#].*)?$/.exec(a.getAttribute('href') || ''); var h = a.firstElementChild; if (!m || !h) return;
    var im = new Image(); im.alt = ''; im.decoding = 'async';
    im.onload = function () { if (!h.querySelector('img')) { var c = document.createElement('span'); c.className = 'sn-code'; c.textContent = h.textContent; h.textContent = ''; h.appendChild(im); h.appendChild(c); a.classList.add('sn-hasimg'); } };
    im.src = TB + m[1] + '-' + (/^[0-9]/.test(m[2]) ? 's' + m[2] : m[2]) + '.jpg';
  }
  /* lesson number in front of the title line (card and tile views): 1. Title, 5 (2). Title for part 2, 15a. Title; the review has none */
  /* A2 pages 6 and 8 each hold two of the teacher's episodes (6+7 and 8+9), as published by the teacher */
  function mergedNum(lv, n) { return lv === 'a2' && n === '6' ? '6+7' : (lv === 'a2' && n === '8' ? '8+9' : n); }
  function numTag(x) {
    if (x.getAttribute('data-nm')) return; x.setAttribute('data-nm', '1');
    var m = /(a1|a2|b1)\/s([0-9]+[a-z0-9]*)\/?(?:[?#].*)?$/.exec(x.getAttribute('href') || ''), t = x.children[1]; if (!m || !t) return;
    var q = /^0*([0-9]+)(?:p([0-9]+))?([a-z]?)$/.exec(m[2]); if (!q) return;
    var n = mergedNum(m[1], q[1]) + (q[2] ? ' (' + q[2] + ')' : q[3] || '');
    var b = document.createElement('b'); b.className = 'sn-num'; b.textContent = n + '. '; t.insertBefore(b, t.firstChild);
  }
  function markDone() { if (PG.kind !== 'list') return; [].forEach.call(document.querySelectorAll('#app div.lx > a'), function (x) { thumb(x); numTag(x); var l = x.lastElementChild; x.classList.toggle('sn-done', !!l && l.textContent.indexOf('\u2713') !== -1); }); }
  function setTheme(v) { try { localStorage.setItem(TK, v); } catch (e) {} render(); }
  function setZoom(z) { z = Math.max(0.6, Math.min(1.5, Math.round(z * 20) / 20)); try { localStorage.setItem(ZK, String(z)); } catch (e) {} ppSet('z', z); render(); }
  window.__snSet = { pageLay: function (p) { return ppGet(p).l || null; }, getZoom: getZoom, setZoom: setZoom, isBrowse: isBrowse, layMode: layMode, setLay: setLay };
  function setLang(l) { L = l; try { localStorage.setItem(KEY, l); } catch (e) {} render(); }
  function render() { homeTrainingIcon(); trimHubHead(); trimTrainingHead(); applyView(); var o = panel && panel.classList.contains('open'); applyHub(); drawHeader(); drawActions(); drawPanel(); setOpen(!!o); }
  var st = document.createElement('style');
  st.textContent = ':root{color-scheme:light dark}html.locked .hdr,html.locked .sn,html.locked .mp{display:none!important}'
    + '#upd-btn,#lock-btn{display:none!important}'
    + '.hdr{position:sticky;top:0;z-index:70;display:flex;align-items:center;gap:6px;height:42px;padding:0 6px;background:#fff;color:#0f172a;border-bottom:1px solid #cbd5e1;box-shadow:0 1px 6px rgba(15,23,42,.08);font-size:16px}'
    + '.hdr .ht{flex:1;min-width:0;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 6px}'
    + '.hb{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-width:40px;height:40px;padding:0 6px;border:0;border-radius:12px;background:transparent;color:#0f172a;font:inherit;font-size:14px;font-weight:600;cursor:pointer}.hb:hover,.hb:focus-visible{background:#e2e8f0;outline:none}.hb-m{background:#0f172a;color:#fff}.hb-m:hover,.hb-m:focus-visible{background:#1e293b}'
    + '.hb-l{border:1px solid #cbd5e1}'
    + '.mp{position:fixed;top:46px;inset-inline-start:6px;z-index:80;width:min(88vw,320px);max-height:calc(100vh - 56px);overflow:auto;display:flex;flex-direction:column;gap:2px;padding:6px;background:#fff;color:#0f172a;border:1px solid #cbd5e1;border-radius:14px;box-shadow:0 10px 30px rgba(15,23,42,.25)}.mp[hidden]{display:none}'
    + '.mi{display:flex;align-items:center;gap:12px;min-height:46px;padding:4px 10px;border-radius:10px;color:#0f172a;text-decoration:none;font-size:15px}a.mi:hover,a.mi:focus-visible{background:#e2e8f0;outline:none}.mi.cur{background:#0f766e;color:#fff}.mi.off{opacity:.55}button.mi{box-sizing:border-box;border:0;background:none;font:inherit;font-size:15px;text-align:start;cursor:pointer}button.mi:hover,button.mi:focus-visible{background:#e2e8f0;outline:none}.mi.mt-1{margin-inline-start:14px}.mi.mt-2{margin-inline-start:28px}.mi.d3{margin-inline-start:42px;min-height:42px;font-size:14px}.mg{display:flex;flex-direction:column;gap:2px;align-items:stretch}.mg[hidden]{display:none}.chv{flex:0 0 auto;width:8px;height:8px;border-inline-end:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg);margin-inline-end:6px;transition:transform .15s}button.mi[aria-expanded=true] .chv{transform:rotate(-135deg)}'
    + '.mic{flex:0 0 30px;height:30px;display:inline-flex;align-items:center;justify-content:center;border-radius:8px;background:#f1f5f9;font-size:12px;font-weight:700;color:inherit}.mi.cur .mic{background:rgba(255,255,255,.2)}.mic svg{width:18px;height:18px}.mt{flex:1;min-width:0}'
    + '.sn{display:flex;flex-wrap:wrap;gap:8px;align-items:center;max-width:720px;margin:0 auto;padding:8px 12px}.sn a{display:inline-flex;align-items:center;min-height:44px;padding:6px 14px;border-radius:999px;background:#0f172a;color:#fff;text-decoration:none;font-size:15px}.sn a.sn-g{background:#0f766e}'
    + '@media(max-width:420px){.hdr{gap:2px}.hdr .ht{padding:0 4px}}@media(max-width:560px){.hdr .hb-x{display:none!important}}'
    + '.ms{margin-top:8px;padding-top:8px;border-top:1px solid #cbd5e1;display:flex;flex-direction:column;gap:6px}.sr{display:flex;align-items:center;gap:8px;min-height:44px;padding:0 6px}.sl{flex:1;font-size:15px}.sbn{min-width:44px;height:40px;padding:0 12px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;color:#0f172a;font:inherit;font-size:15px;font-weight:700;cursor:pointer}.sbn[aria-pressed=true]{background:#0f766e;color:#fff;border-color:#0f766e}.zv{min-width:48px;text-align:center;font-weight:700}'
    + 'html.sn-dark{color-scheme:dark;--ink:#fefefe;--ink-2:#d4d4d4;--ink-3:#a0a0a2;--hairline:#3a3a3b;--paper:#1c1c1d;--sand-1:#212122;--sand-2:#2a2a2b;--night:#090a0b;--night-2:#161617;--teal-soft:#262627;--amber:#f59e0b;--amber-soft:#3a2a14;--blue:#8fb0ff;--green:#4ade80;--shadow:0 10px 30px rgba(0,0,0,.45);--shadow-sm:0 2px 8px rgba(0,0,0,.4)}'
    + 'html.sn-dark body{background:#212122;color:var(--ink)}html.sn-dark select,html.sn-dark input,html.sn-dark textarea{background:var(--paper);color:var(--ink);border-color:var(--hairline)}html.sn-dark a{color:#8fd3c9}'
    + 'html.sn-dark .hdr{background:#090a0b;color:#fefefe;border-bottom-color:#3a3a3b}html.sn-dark .hb{color:#fefefe}html.sn-dark .hb:hover,html.sn-dark .hb:focus-visible{background:#2e2e2f}html.sn-dark .hb-m{background:#fefefe;color:#090a0b}html.sn-dark .hb-p{background:#fefefe;color:#090a0b}html.sn-dark .hb-p.hp-g{background:#0f766e;color:#fff}'
    + 'html.sn-dark .mp{background:#1c1c1d;color:#fefefe;border-color:#3a3a3b}html.sn-dark .mi{color:#fefefe}html.sn-dark a.mi,html.sn-dark button.mi{color:#fefefe}html.sn-dark button.mi:hover,html.sn-dark button.mi:focus-visible{background:#2e2e2f}html.sn-dark a.mi:hover,html.sn-dark a.mi:focus-visible{background:#2e2e2f}html.sn-dark .mi.cur{background:#0f766e;color:#fff}html.sn-dark .mic{background:#2e2e2f}html.sn-dark .ms{border-top-color:#3a3a3b}html.sn-dark .sbn{background:#2e2e2f;color:#fefefe;border-color:#4a4a4b}html.sn-dark .sbn[aria-pressed=true]{background:#0f766e;color:#fff;border-color:#0f766e}'
    + 'html.sn-dark #gate{--ink:#1c1917;--ink-2:#57504b;--ink-3:#8a8178;--paper:#fffdfb;--hairline:#e7ded4;color:#1c1917;color-scheme:light}html.sn-dark #gate input{background:#fff;color:#1c1917;border-color:#1c1917}'
    + 'html.sn-dark .tile{background:#2a2a2b;color:#fefefe;border-color:#4a4a4b}html.sn-dark .tile:disabled,html.sn-dark .tile.used{background:#2b3541;color:#6b7683}'
    + '.ms{margin-top:4px;padding-top:4px;gap:0}.sr{min-height:30px;gap:4px;padding:0 4px}.sl{font-size:12px}.sbn{min-width:34px;height:28px;padding:0 9px;font-size:12px;border-radius:7px}.sv{font-size:12px;min-width:34px}'
    + 'html.sn-dark button:disabled,html.sn-dark .btn:disabled{color:#9aa5b1;opacity:1;border-color:#4a4a4b}html.sn-dark .tile.used,html.sn-dark .tile:disabled{color:#7f8b98}'
    + '.hb-r{flex-direction:column;gap:1px;height:38px;min-width:48px;padding:2px 6px;border-radius:10px;line-height:1}.hb-r svg{width:16px;height:16px}.hb-rt{font-size:10px;font-weight:700;white-space:nowrap}'
    + '.hg{display:flex;align-items:center;gap:6px;margin-inline-start:auto}.hb-s{min-width:34px;height:34px;padding:0 4px;border-radius:10px;color:inherit;text-decoration:none}.hb-s svg{width:19px;height:19px}.hb-p{min-width:0;height:32px;padding:0 12px;border-radius:999px;background:#0f172a;color:#fefefe;font-size:13px;font-weight:700;text-decoration:none;white-space:nowrap;display:inline-flex;align-items:center}.hb-p:hover,.hb-p:focus-visible{background:#1e293b}.hp-g,.hb-p.hp-g{background:#0f766e;color:#fff}@media(max-width:420px){.hb-p{height:30px;padding:0 8px;font-size:12px}}.ht{flex:0 1 auto}'
    + '.rs{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:20px}.rsb{background:#fff;color:#0f172a;border-radius:16px;padding:18px;max-width:320px;width:100%;box-shadow:0 20px 50px rgba(0,0,0,.4)}.rsb p{margin:0 0 14px;font-size:15px;line-height:1.6}.rsr{display:flex;gap:8px;justify-content:flex-end}.rsr .sbn{height:38px;font-size:14px;padding:0 16px}.rs-y{background:#b91c1c;color:#fff;border-color:#b91c1c}html.sn-dark .rsb{background:#1c1c1d;color:#fefefe}'
    + 'html.sn-dark .feedback[data-kind=wrong],html.sn-dark .feedback[data-kind=wrong] .fb-note,html.sn-dark .feedback[data-kind=wrong] .fb-note div{color:#5b1228}html.sn-dark .feedback[data-kind=wrong] .fb-head{color:#b3123f}.ctl{display:grid;grid-template-columns:minmax(0,1fr) 76px;gap:4px 6px;padding:6px 0;direction:ltr;align-items:start}.ctl>*{margin:0;min-width:0}.ctl .quiz-prompt{display:contents}.ctl .quiz-prompt>span{grid-column:1/-1;grid-row:1;text-align:right;direction:rtl}.ctl .quiz-prompt>span[dir=ltr]{direction:ltr;text-align:left}.ctl .quiz-prompt>.quiz-num{display:none}.ctl .answer-row{grid-column:1;grid-row:2;min-height:40px;padding:4px;gap:6px}.ctl .tile-bank,.ctl .quiz-options{grid-column:1;display:flex;flex-wrap:wrap;gap:6px;align-items:flex-start;min-width:0}.ctl.build-q .tile-bank{grid-row:3;grid-column:1/-1}.ctl.qa .quiz-options{grid-row:2}.ctl .tile,.ctl .quiz-opt{flex:0 0 auto;width:auto;min-height:38px;padding:4px 10px;font-size:15px;max-width:100%}.ctl .quiz-opt.long{flex:1 1 100%;width:100%;white-space:normal;text-align:left;line-height:1.35}.ctl>.bq-act{grid-column:2;grid-row:2;display:flex;flex-direction:row-reverse;justify-content:flex-start;gap:0;align-items:center}.ctl.er .quiz-options,.ctl.er>.bq-act{grid-row:1}.ctl.tr .quiz-prompt>span{grid-column:1}.ctl.tr>.bq-act{grid-row:1}.ctl.tr>.reveal{grid-column:1/-1;grid-row:2}.bq-act .btn{margin:0;min-height:44px;min-width:44px;padding:0;font-size:20px;line-height:1}.bq-act .btn-ghost{min-width:30px}.bq-act .reveal-btn{font-size:14px;padding:0 6px;min-width:70px;white-space:nowrap}.ctl>.feedback{grid-column:1/-1;grid-row:4;direction:rtl}.rule-forms{list-style:none;margin:0 0 10px;padding:0;display:grid;gap:4px}.rule-forms li{direction:ltr;text-align:left;font-weight:700;font-size:15px;background:var(--paper);border:1px solid var(--hairline);border-radius:10px;padding:6px 12px}.rule-examples li{flex-direction:column;align-items:stretch;gap:2px}.rule-examples .rule-de{direction:ltr;text-align:left}.rule-examples .rule-ar{direction:rtl;text-align:right}.rule h3,.rule p{text-align:right;direction:rtl}.art-legend{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:8px 0}.art-ico{display:inline-flex;align-items:center;justify-content:center;min-width:56px;height:32px;padding:0 12px;border-radius:10px;font-weight:800;font-size:15px;color:#fff}.art-ico-der{background:#1d4ed8}.art-ico-die{background:#e11d48}.art-ico-das{background:#15803d}.sort-color{margin-left:auto;min-height:36px;font-size:14px;padding:0 12px;border:1px solid var(--hairline)}.sort-color[aria-pressed=true]{background:#0f766e;color:#fff}.word.wbg-der{background:rgba(29,78,216,.12)}.word.wbg-die{background:rgba(225,29,72,.12)}.word.wbg-das{background:rgba(21,128,61,.12)}html.sn-dark .word.wbg-der{background:rgba(96,165,250,.2)}html.sn-dark .word.wbg-die{background:rgba(251,113,133,.2)}html.sn-dark .word.wbg-das{background:rgba(74,222,128,.18)}.tr-note{margin:0 0 6px;direction:rtl;text-align:right}.ctl>.feedback.reveal{direction:ltr;text-align:left}html.sn-dark .feedback.reveal{color:#c9f5e6}html.sn-dark .feedback.reveal *{color:#c9f5e6}.sentence{direction:ltr}.sentence .audio-btn,.sentence .noaudio{order:2;margin-left:auto}.sentence-text{order:1;flex:1}.sentence-de{align-self:flex-start;text-align:left}.sentence-ar{align-self:flex-end;direction:rtl;text-align:right}.word{direction:ltr}.word .word-de{order:1;flex:0 0 auto}.word .word-ar{order:2;direction:rtl;margin-left:2px}.word .audio-btn,.word .noaudio{order:3;margin-left:auto}'
    + 'html.sn-dark .sn a{background:#223040;color:#fefefe;border:1px solid #4a4a4b}html.sn-dark .sn a.sn-g{background:#0f766e;color:#fff}'
    + '@media(min-width:900px){.navbar{top:auto!important;bottom:12px!important}.navbar-inner{width:max-content!important;max-width:calc(100vw - 24px)!important;flex-wrap:nowrap}.navbtn{flex:0 0 auto!important;white-space:nowrap}body.has-sn #app{padding-bottom:104px}}@media(max-width:899px){body.has-sn #app{padding-bottom:96px}}'
    + '.hb-m{min-width:34px;width:34px;height:34px;padding:0;border-radius:10px;position:relative}.hb-m svg{width:19px;height:19px}.hb-m::after{content:"";position:absolute;inset:-5px}'
    + 'html:not(.sn-dark) body{background:radial-gradient(min(900px,90vw) 420px at 85% -8%,var(--sand-2),transparent 60%),radial-gradient(min(520px,70vw) 300px at 6% 2%,rgba(217,239,233,.5),transparent 60%),var(--sand-1)}'
    + 'html:not(.sn-dark) .hb-p{background:#fffdfb;color:#1c1917;border:1px solid #cbd5e1}html:not(.sn-dark) .hb-p.hp-g{background:#0f766e;color:#fff;border-color:#0f766e}'
    + '.lx>a[style*="min-height:72px"]{background:var(--paper,#fffdfb);border-color:var(--hairline,#e7ded4)!important}html.sn-dark .lx>a[style*="min-height:72px"]{background:#1c1c1d}';
  st.textContent += '#sec-vocab .tabs{gap:6px;margin-bottom:6px}#sec-vocab .tab{min-height:38px;padding:4px 12px;font-size:13px;gap:6px}#sec-vocab .tab-count{font-size:11px;padding:0 7px}#sec-vocab .art-legend{margin:0 0 8px;gap:6px}'
    + '#sec-vocab{min-width:0;max-width:100%}@media(max-width:700px){#sec-vocab .tabs{min-width:0;max-width:100%;box-sizing:border-box;flex-wrap:nowrap;overflow-x:auto;margin-inline:-6px;padding:2px 6px 8px;scroll-snap-type:x proximity;scrollbar-width:none;-webkit-overflow-scrolling:touch}#sec-vocab .tabs::-webkit-scrollbar{display:none}#sec-vocab .tab{flex:0 0 auto;white-space:nowrap;scroll-snap-align:start}}';
  st.textContent += '.mp .tb{position:sticky;top:-6px;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:4px;margin:-6px -6px 6px;padding:6px;background:#fff;border-bottom:1px solid #cbd5e1;border-radius:14px 14px 0 0}.tbz{display:flex;align-items:center;gap:2px}.tbv{min-width:34px;text-align:center;font-size:13px;font-weight:700}.tbn{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;padding:0;border:1px solid #cbd5e1;border-radius:10px;background:#fff;color:#0f172a;cursor:pointer}.tbn svg{width:18px;height:18px}.tbn:hover,.tbn:focus-visible{background:#e2e8f0;outline:none}html.sn-dark .mp .tb{background:#1c1c1d;border-bottom-color:#3a3a3b}html.sn-dark .tbn{background:#1c1c1d;color:#fefefe;border-color:#4a4a4b}html.sn-dark .tbn:hover,html.sn-dark .tbn:focus-visible{background:#2e2e2f}';
  st.textContent += '.hb-pg{display:none}#sec-tracker .trk-top{display:none}'
    + '.hb-pg{display:inline-flex}.hero{display:none}#sec-tracker{display:none}html.prog-open #sec-tracker{display:block;position:fixed;z-index:95;inset-inline:10px;top:52px;max-height:calc(100vh - 64px);overflow:auto;margin:0;box-shadow:0 20px 50px rgba(0,0,0,.45)}html.prog-open::before{content:"";position:fixed;inset:0;z-index:90;background:rgba(0,0,0,.45)}html.prog-open #sec-tracker .trk-top{display:flex;align-items:center;justify-content:space-between;margin:0 0 8px}'
    + '#sec-tracker .trk-top .ring{width:76px;height:76px}#sec-tracker .trk-top .ring svg{width:76px;height:76px}#sec-tracker .trk-top .ring-pct{font-size:19px;line-height:22px;color:var(--teal)}#sec-tracker .trk-top .ring-cap{font-size:10px;color:var(--ink-3)}#sec-tracker .trk-top .ring-fill{stroke:var(--teal)}#sec-tracker .trk-top .ring-track{stroke:rgba(100,116,139,.25)}'
    + '#sec-tracker .trk-x{min-height:34px;padding:4px 14px;font-size:13px;border-radius:10px;border:1.5px solid var(--hairline);background:var(--paper);color:var(--ink);font-weight:700;cursor:pointer}'
    + '#sec-tracker .progress-tools{display:flex;gap:8px;margin-top:10px}#sec-tracker .progress-tools .btn{flex:1 1 0;min-width:0;min-height:36px;padding:6px 8px;font-size:12.5px;border:1.5px solid var(--hairline);background:var(--paper);color:var(--ink)}'
    + '@media(min-width:700px){html.prog-open #sec-tracker{inset-inline:auto;left:50%;transform:translateX(-50%);width:min(440px,92vw)}}'
    + '.hb-ring{padding:0 3px;min-width:36px}.hb-ring .hr-svg{display:block;width:36px;height:36px}.hdr .hg .hb-rt{display:none}.hb-ring .hr-t{stroke:rgba(100,116,139,.35)}.hb-ring .hr-f{stroke:#0f766e;transition:stroke-dashoffset .3s}.hb-ring .hr-x{font-size:10.5px;font-weight:700;fill:currentColor;font-family:inherit}html.sn-dark .hb-ring .hr-f{stroke:#5eead4}.ht:has(.ht-t){display:flex;align-items:baseline;gap:8px}.ht-c{flex:none}.ht-t{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;font-size:.86em;opacity:.78}.ht-ti{display:inline-block;white-space:nowrap}.ht-mq .ht-ti{animation:hmq 10s ease-in-out infinite alternate}@keyframes hmq{0%,14%{transform:translateX(0)}86%,100%{transform:translateX(var(--mq))}}@media(prefers-reduced-motion:reduce){.ht-mq .ht-ti{animation:none}}';
  document.addEventListener('click', function (e) { var h = document.documentElement; if (h.classList.contains('prog-open') && !e.target.closest('#sec-tracker') && !e.target.closest('.hb-pg') && !e.target.closest('.navbtn')) h.classList.remove('prog-open'); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') document.documentElement.classList.remove('prog-open'); });
  st.textContent += '.nav-fab{display:none}@media(max-width:899px){body.has-sn #app{padding-bottom:24px}.navbar{background:none!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;padding:0!important;inset-inline:auto!important;right:10px!important;left:auto!important;bottom:calc(76px + env(safe-area-inset-bottom));top:auto!important;pointer-events:none}.nav-fab{box-sizing:border-box;flex:none;min-width:42px;display:flex;align-items:center;justify-content:center;pointer-events:auto;width:42px;height:42px;margin-left:auto;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:rgba(20,30,43,.55);color:#fff;cursor:pointer;padding:0;-webkit-tap-highlight-color:transparent}.nav-fab:active,.nav-open .nav-fab{background:rgba(20,30,43,.92)}.navbar .navbar-inner{display:none;position:absolute;right:0;bottom:50px;width:max-content;min-width:150px;left:auto;flex-direction:column;gap:2px;padding:6px;border-radius:14px;background:rgba(20,30,43,.96);box-shadow:0 10px 30px rgba(0,0,0,.4);pointer-events:auto}.navbar.nav-open .navbar-inner{display:flex}.navbar .navbtn{flex:none!important;flex-direction:row!important;justify-content:flex-start;gap:10px!important;min-height:42px;padding:8px 14px!important;font-size:14px!important;white-space:nowrap}}@media(max-width:700px){.navbtn-pg{display:none!important}}@media(min-width:900px){.nav-fab{display:none!important}}';
  st.textContent += '.sn-gone{display:none!important}.hb-mu{pointer-events:none;max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}';
  if (PG.kind === 'training' && /\/training\/program/.test(location.pathname)) st.textContent += '@media(min-width:1000px){main.tx{max-width:1500px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));column-gap:16px;align-items:start}main.tx>*{grid-column:1/-1}main.tx>.pg-day{grid-column:auto;margin:0 0 10px}}';
  st.textContent += "/* layout modes: tiles / cards (list = original look) */.sn-gone{}html.sn-lay-tiles main.lx,html.sn-lay-cards main.lx{display:grid!important}html.sn-lay-cards main.lx{grid-template-columns:minmax(0,1fr);gap:12px}html.sn-lay-tiles main.lx{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}html.sn-lay-cards main.lx>a,html.sn-lay-tiles main.lx>a{margin:0!important;background:#fff!important;border-radius:16px!important;box-shadow:0 2px 10px rgba(15,23,42,.07);transition:transform .12s,box-shadow .12s}html.sn-lay-cards main.lx>a:active,html.sn-lay-tiles main.lx>a:active{transform:scale(.98)}html.sn-lay-cards main.lx>a{min-height:92px!important}html.sn-lay-tiles main.lx>a{flex-direction:column!important;justify-content:center;text-align:center;aspect-ratio:1/1;min-height:0!important;padding:14px 10px!important}html.sn-lay-tiles main.lx>a>strong{min-width:0!important;font-size:34px!important;margin-bottom:6px;display:flex;align-items:center;justify-content:center}html.sn-lay-tiles main.lx>a>strong svg{width:42px;height:42px}html.sn-lay-tiles main.lx>a>span:nth-child(2){flex:none!important}html.sn-lay-tiles main.lx>a>span:last-child{display:none}html.sn-lay-tiles div.lx,html.sn-lay-cards div.lx{display:grid!important}html.sn-lay-cards div.lx{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}html.sn-lay-tiles div.lx{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}html.sn-lay-cards div.lx>a,html.sn-lay-tiles div.lx>a{margin:0!important;min-height:0!important;position:relative;background:#fff!important;box-shadow:0 2px 8px rgba(15,23,42,.06);transition:transform .12s}html.sn-lay-cards div.lx>a:active,html.sn-lay-tiles div.lx>a:active{transform:scale(.98)}html.sn-lay-cards div.lx>a{flex-direction:column!important;align-items:stretch!important;gap:0!important;padding:0!important;overflow:hidden;border-radius:14px!important}html.sn-lay-cards div.lx>a>span:first-child{min-width:0!important;height:74px;display:flex;align-items:center;justify-content:center;color:#3b5678;font-size:16px;font-weight:700;letter-spacing:.5px;background:linear-gradient(135deg,#eef3fa,#e2eaf5);position:relative;overflow:hidden}html.sn-lay-cards div.lx>a>span:first-child img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}html.sn-lay-cards div.lx>a.sn-hasimg>span:first-child{height:auto;aspect-ratio:16/9;align-items:flex-end;justify-content:flex-start;padding:0}html.sn-lay-cards div.lx>a.sn-hasimg>span:first-child::before{content:\"\";position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,16,28,0) 55%,rgba(10,16,28,.72));z-index:1}html.sn-lay-cards div.lx>a.sn-hasimg>span:first-child .sn-code{position:relative;z-index:2;color:#e8eef8;font-size:12px;font-weight:600;padding:0 8px 6px}html.sn-lay-cards div.lx>a.sn-hasimg>span:first-child::after{z-index:2;border-left-color:rgba(255,255,255,.92)}html.sn-lay-cards div.lx>a>span:first-child::after{content:\"\";position:absolute;right:10px;bottom:8px;border-left:10px solid rgba(59,86,120,.75);border-top:6px solid transparent;border-bottom:6px solid transparent}html.sn-lay-cards div.lx>a>span:nth-child(2){flex:none!important;padding:8px 10px 10px;font-size:13px;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:calc(2.7em + 18px)}html.sn-lay-tiles div.lx>a{flex-direction:column!important;justify-content:center;text-align:center;aspect-ratio:1/1;gap:4px!important;padding:6px!important;border-radius:14px!important}html.sn-lay-tiles div.lx>a>span:first-child{min-width:0!important;font-size:14px;color:#3b5678}html.sn-lay-tiles div.lx>a>span:nth-child(2){flex:none!important;font-size:11px;line-height:1.25;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}html.sn-lay-cards div.lx>a>span:last-child,html.sn-lay-tiles div.lx>a>span:last-child{display:none}html.sn-lay-cards div.lx>a.sn-done::before,html.sn-lay-tiles div.lx>a.sn-done::before{content:\"\\2713\";position:absolute;top:6px;right:8px;z-index:1;width:20px;height:20px;border-radius:50%;background:#fff;color:#3b5678;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 4px rgba(0,0,0,.25)}html.sn-dark.sn-lay-cards main.lx>a,html.sn-dark.sn-lay-tiles main.lx>a,html.sn-dark.sn-lay-cards div.lx>a,html.sn-dark.sn-lay-tiles div.lx>a{background:#141c28!important;border-color:#263447!important;box-shadow:none}html.sn-dark.sn-lay-tiles div.lx>a>span:first-child{color:#9db8dd}html.sn-dark.sn-lay-cards div.lx>a>span:first-child{color:#9db8dd;background:linear-gradient(135deg,#1c2a40,#162131)}html.sn-dark.sn-lay-cards div.lx>a>span:first-child::after{border-left-color:rgba(157,184,221,.8)}html.sn-dark.sn-lay-cards div.lx>a.sn-hasimg>span:first-child{background:#162131}html.sn-dark.sn-lay-cards div.lx>a.sn-hasimg>span:first-child::after{border-left-color:rgba(255,255,255,.92)}html.sn-dark.sn-lay-cards div.lx>a.sn-hasimg>span:first-child .sn-code{color:#e8eef8}html.sn-lay-tiles .tx .lib-list,html.sn-lay-cards .tx .lib-list{display:grid;grid-auto-flow:row dense;gap:10px}html.sn-lay-tiles .tx .lib-list{grid-template-columns:repeat(2,minmax(0,1fr))}html.sn-lay-cards .tx .lib-list{grid-template-columns:minmax(0,1fr)}html.sn-lay-tiles .tx .lib-sec,html.sn-lay-cards .tx .lib-sec{grid-column:1/-1}html.sn-lay-tiles .tx .lib-muscle,html.sn-lay-cards .tx .lib-muscle{width:auto;border:1px solid #dbe3ee;background:#fff;box-shadow:0 2px 8px rgba(15,23,42,.06);transition:transform .12s,box-shadow .12s,border-color .12s}html.sn-lay-tiles .tx .lib-muscle{flex-direction:column;justify-content:center;gap:6px;aspect-ratio:1/1;padding:10px 8px;text-align:center;border-radius:16px}html.sn-lay-cards .tx .lib-muscle{border-radius:14px;padding:8px 14px;gap:14px}html.sn-lay-tiles .tx .lib-muscle:hover,html.sn-lay-cards .tx .lib-muscle:hover{box-shadow:0 6px 16px rgba(15,23,42,.12)}html.sn-lay-tiles .tx .lib-muscle:active,html.sn-lay-cards .tx .lib-muscle:active{transform:scale(.98)}html.sn-lay-tiles .tx .lib-muscle .lib-mmap{flex:none;width:auto;height:58%;aspect-ratio:182/379;display:block}html.sn-lay-cards .tx .lib-muscle .lib-mmap{flex:none;width:auto;height:64px;aspect-ratio:182/379;display:block}html.sn-lay-tiles .tx .lib-muscle .lib-mmap svg,html.sn-lay-cards .tx .lib-muscle .lib-mmap svg{height:100%;width:100%}html.sn-lay-tiles .tx .lib-muscle>svg{display:none}html.sn-lay-tiles .tx .lib-mtext{flex:none;align-items:center;gap:0;min-width:0;max-width:100%}html.sn-lay-tiles .tx .lib-mtext b{font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}html.sn-lay-tiles .tx .lib-mtext small{font-size:11.5px}html.sn-lay-tiles .tx .lib-muscle[aria-expanded=true],html.sn-lay-cards .tx .lib-muscle[aria-expanded=true]{border-color:#3b5678;box-shadow:0 0 0 2px rgba(59,86,120,.35)}html.sn-dark.sn-lay-tiles .tx .lib-muscle,html.sn-dark.sn-lay-cards .tx .lib-muscle{background:#141c28;border-color:#334155;box-shadow:none}html.sn-dark.sn-lay-tiles .tx .lib-muscle[aria-expanded=true],html.sn-dark.sn-lay-cards .tx .lib-muscle[aria-expanded=true]{border-color:#9db8dd;box-shadow:0 0 0 2px rgba(157,184,221,.3)}html.sn-lay-tiles div.lx>a{aspect-ratio:auto!important;justify-content:flex-start!important;gap:5px!important;padding:6px 6px 8px!important}html.sn-lay-tiles div.lx>a.sn-hasimg>span:first-child{display:flex;flex-direction:column;align-items:center;gap:4px;width:100%}html.sn-lay-tiles div.lx>a.sn-hasimg>span:first-child img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:8px}html.sn-lay-tiles div.lx>a.sn-hasimg .sn-code{font-size:12px;font-weight:700;letter-spacing:.3px}html.sn-lay-tiles div.lx>a>span:nth-child(2){-webkit-line-clamp:2!important}html.sn-lay-list div.lx>a img{display:none}@media(min-width:700px){html.sn-lay-cards main.lx{grid-template-columns:repeat(2,minmax(0,1fr))}html.sn-lay-tiles main.lx{grid-template-columns:repeat(auto-fit,minmax(200px,260px));justify-content:center}html.sn-lay-cards div.lx{grid-template-columns:repeat(auto-fill,minmax(220px,1fr))}html.sn-lay-tiles div.lx{grid-template-columns:repeat(auto-fill,minmax(120px,1fr))}html.sn-lay-tiles .tx .lib-list{grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}html.sn-lay-cards .tx .lib-list{grid-template-columns:repeat(auto-fill,minmax(270px,1fr))}}@media(min-width:1000px){html.sn-lay-cards main.lx,html.sn-lay-tiles main.lx,html.sn-lay-cards div.lx,html.sn-lay-tiles div.lx{max-width:1100px!important}html:not(.sn-lay-list) main.tx:has(.lib-list){max-width:1100px}main.tx:has(.xd-top){max-width:1000px}html .pl{max-width:1000px;display:grid;grid-template-columns:minmax(0,430px) minmax(0,1fr);column-gap:18px;align-items:start}html .pl>h1{grid-column:1/-1}html .pl-card{position:sticky;top:56px}}";
  st.textContent += 'html.prog-open #sec-tracker .trk-top{display:contents}#sec-tracker .trk-top .ring{display:none!important}html.prog-open #sec-tracker .trk-x{position:absolute;top:10px;inset-inline-end:10px;width:34px;min-height:34px;padding:0;font-size:15px;line-height:1}html.prog-open #sec-tracker{padding-top:14px}#sec-tracker .panel-hint{display:none}html.prog-open #sec-tracker .panel-head{min-height:34px;align-items:center}html.prog-open #sec-tracker .steps{margin:6px 0 0;display:block!important;columns:auto!important;column-count:1!important}html.prog-open #sec-tracker .step{background:none!important;box-shadow:none!important;border:0!important;display:flex!important;flex-direction:row!important;text-align:start!important;align-items:center;gap:10px;width:auto!important;min-height:0!important;padding:5px 2px!important}html.prog-open #sec-tracker .step-check{flex:none;margin:0!important}html.prog-open #sec-tracker .step label{flex:1;min-width:0;text-align:start!important}html.prog-open #sec-tracker .step label{display:block!important}html.prog-open #sec-tracker .step{padding-block:5px;min-height:0}html.prog-open #sec-tracker .progress-tools{justify-content:flex-end;margin-top:8px}html.prog-open #sec-tracker .progress-tools .btn{flex:none;width:38px;min-height:34px;padding:0;font-size:17px;line-height:1;border-radius:10px}@media(min-width:700px){html.prog-open #sec-tracker{max-height:calc(100vh - 64px)}}';
  st.textContent += '.vbar{display:none}@media(max-width:999px){#sec-vocab .vbar{position:relative;flex-wrap:wrap}#sec-vocab .vsel{display:flex;align-items:center;justify-content:space-between;text-align:start;cursor:pointer}#sec-vocab .vsel-c{color:var(--ink-3);font-size:13px;margin-inline-start:8px}#sec-vocab .vpk{flex:0 0 100%;margin-top:2px;border:1.5px solid var(--hairline);border-radius:12px;background:var(--paper);box-shadow:0 8px 20px rgba(15,23,42,.18);overflow:hidden}#sec-vocab .vpk[hidden]{display:none}#sec-vocab .vpk-l{list-style:none;margin:0;padding:3px;max-height:min(46vh,300px);overflow:auto}#sec-vocab .vpk-i{display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:34px;padding:4px 10px;border-radius:8px;font-size:14px;line-height:1.25;cursor:pointer}#sec-vocab .vpk-i b{font-size:12px;font-weight:600;color:var(--ink-3)}#sec-vocab .vpk-i.on{background:rgba(15,118,110,.12);font-weight:700}#sec-vocab .vpk-x{display:block;width:100%;min-height:36px;border:0;border-top:1px solid var(--hairline);background:transparent;color:var(--ink);font:inherit;font-size:13.5px;font-weight:700;cursor:pointer}#sec-vocab .tabs{display:none!important}#sec-vocab .vbar{display:flex;align-items:center;gap:10px;margin:0 0 8px}#sec-vocab .vsel{flex:1;min-width:0;min-height:42px;padding:6px 10px;border:1.5px solid var(--hairline);border-radius:12px;background:var(--paper);color:var(--ink);font:inherit;font-size:15px;font-weight:600}#sec-vocab .vtot{flex:none;font-size:12.5px;color:var(--ink-3);white-space:nowrap}}';
  st.textContent += '.ar-text .nb{white-space:nowrap}.ar-text{line-height:1.85;overflow-wrap:break-word}.ar-text bdi.lt{margin-inline:1px}';
  st.textContent += "@media(max-width:999px){html .pl-card{position:sticky;top:42px;z-index:20;margin-bottom:10px;padding:10px 14px 10px;box-shadow:0 8px 14px -6px rgba(15,23,42,.28)}}html .pl-sub{display:none}html .pl-card{padding:8px 14px 8px;border-radius:16px;margin-bottom:10px}html .pl-k{display:none}html .pl-now{font-size:15px;min-height:0;margin:0 0 2px;line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}html .pl-bar input{height:20px}html .pl-ctl{gap:12px;margin-top:2px}html .pl-ctl button{width:40px;height:40px}html .pl-ctl button.main{width:48px;height:48px}html .pl>h1{display:none}.mw{display:flex;align-items:stretch;gap:2px}.mw>a.mi{flex:1 1 auto;min-width:0}.mw>.chb{flex:0 0 52px;justify-content:center;padding:0;margin:0}.mw>.chb .chv{margin:0 0 3px}.mw>.chb[aria-expanded=true] .chv{margin:3px 0 0}"; if (PG.kind === 'home') st.textContent += "#app a>span>small,#app a>span>br{display:none}#app a>span{display:flex;align-items:center}#app a{align-items:center}#app a>strong{display:flex;align-items:center;line-height:1}"; st.textContent += "html .fp-sub{display:none}.hb .tl-s{display:none}@media(max-width:560px){.hb .tl-l{display:none}.hb .tl-s{display:inline}}.ph-r{margin-inline-start:auto;display:flex;align-items:center;gap:8px;flex:none}.ph-r .gram-btn{margin:0;width:36px;height:36px;border-radius:10px}.ph-r .gram-btn svg{width:20px;height:20px}.ph-yt{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;padding:0;border-radius:10px;background:#c4302b;color:#fff;text-decoration:none;font-size:14px;line-height:1}@media(max-width:420px){.ph-r{gap:6px}}html .fp>h1{display:none}";
  document.head.appendChild(st);
  var oldcs = document.querySelectorAll('meta[name=color-scheme]'); for (var oi = 0; oi < oldcs.length; oi++) oldcs[oi].remove(); var mm = document.createElement('meta'); mm.name = 'color-scheme'; mm.content = 'light dark'; document.head.appendChild(mm);
  document.addEventListener('click', function (e) { if (panel && panel.classList.contains('open') && !panel.contains(e.target)) setOpen(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
  function mount() {
    [].forEach.call(document.querySelectorAll('[data-sn-ph]'), function (x) { x.remove(); }); document.body.classList.add('has-sn'); document.body.insertBefore(sub, document.body.firstChild); document.body.insertBefore(hdr, document.body.firstChild); render();
    new MutationObserver(syncGate).observe(document.body, { childList: true });
  }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);

  (function () {
    function enh() {
      var sel = document.querySelector('select.fp-jump'); if (!sel || sel.getAttribute('data-jp')) return;
      sel.setAttribute('data-jp', '1'); sel.style.display = 'none';
      var opts = [].slice.call(sel.options).filter(function (o) { return o.value; });
      var wrap = el('div', 'jp'), btn = el('button', 'jp-b'); btn.type = 'button'; btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
      btn.appendChild(el('span', 'jp-t', sel.options[0] ? sel.options[0].textContent : 'Jump')); btn.appendChild(el('span', 'jp-c', '\u25BE'));
      var box = el('div', 'jp-p'); box.hidden = true; var ul = el('ul', 'jp-l'); ul.setAttribute('role', 'listbox'); ul.setAttribute('aria-label', btn.firstChild.textContent);
      var cl = el('button', 'jp-x', 'Close'); cl.type = 'button';
      function show(on) { box.hidden = !on; btn.setAttribute('aria-expanded', on ? 'true' : 'false'); }
      opts.forEach(function (o) { var li = el('li', 'jp-i', o.textContent); li.setAttribute('role', 'option'); li.tabIndex = 0;
        function pick() { show(false); sel.value = o.value; if (sel.onchange) sel.onchange.call(sel); }
        li.addEventListener('click', pick); li.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } }); ul.appendChild(li); });
      btn.addEventListener('click', function () { show(box.hidden); }); cl.addEventListener('click', function () { show(false); btn.focus(); });
      box.addEventListener('keydown', function (e) { if (e.key === 'Escape') { show(false); btn.focus(); } });
      box.appendChild(ul); box.appendChild(cl); wrap.appendChild(btn); wrap.appendChild(box); sel.parentNode.insertBefore(wrap, sel);
    }
    function go() { enh(); var app = document.getElementById('app'); if (app && window.MutationObserver) new MutationObserver(enh).observe(app, { childList: true, subtree: true }); }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  })();
  st.textContent += '.jp{position:relative;margin:0 0 10px}.jp-b{display:flex;align-items:center;justify-content:space-between;width:100%;min-height:42px;padding:6px 12px;border:1.5px solid var(--hairline,#e2e8f0);border-radius:12px;background:var(--paper,#fff);color:inherit;font:inherit;font-size:15px;font-weight:600;text-align:start;cursor:pointer}.jp-c{margin-inline-start:8px;font-size:13px;opacity:.6}.jp-p{margin-top:4px;border:1.5px solid var(--hairline,#e2e8f0);border-radius:12px;background:var(--paper,#fff);box-shadow:0 8px 20px rgba(15,23,42,.18);overflow:hidden}.jp-p[hidden]{display:none}.jp-l{list-style:none;margin:0;padding:3px;max-height:min(46vh,320px);overflow:auto}.jp-i{display:flex;align-items:center;min-height:34px;padding:4px 10px;border-radius:8px;font-size:14px;line-height:1.25;cursor:pointer}.jp-i:hover,.jp-i:focus-visible{background:rgba(15,118,110,.12);outline:none}.jp-x{display:block;width:100%;min-height:36px;border:0;border-top:1px solid var(--hairline,#e2e8f0);background:transparent;color:inherit;font:inherit;font-size:13.5px;font-weight:700;cursor:pointer}html.sn-dark .jp-b,html.sn-dark .jp-p{background:#1e293b;border-color:#334155}';
  st.textContent += 'html .hdr{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:6px;height:auto;min-height:46px;padding:6px 8px;background:transparent;border:0;box-shadow:none;pointer-events:none;--chipbg:#f3f3f3;--chipfg:#1a1a1a}'
    + 'html.sn-dark .hdr{background:transparent;border:0;--chipbg:#0d0e10;--chipfg:#f5f5f5}'
    + '.hdr>*{pointer-events:auto}.hdr .hl{justify-self:start;min-width:0;max-width:100%;overflow:hidden;display:flex}.hdr .hr{justify-self:end;flex-wrap:nowrap;display:flex;align-items:center;gap:3px}.hdr .hg{display:contents}'
    + 'html .hdr .ht{flex:0 1 auto;min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:0 12px;height:30px;line-height:30px;border-radius:999px;background:var(--chipbg);color:var(--chipfg);font-size:14px;font-weight:700;box-shadow:0 1px 3px rgba(0,0,0,.12)}.hdr .ht-t{display:none}.hdr .ht-c{display:inline}'
    + 'html .hdr .hb,html.sn-dark .hdr .hb{min-width:32px;width:32px;height:32px;padding:0;border-radius:50%;background:var(--chipbg);color:var(--chipfg);box-shadow:0 1px 3px rgba(0,0,0,.12)}'
    + 'html .hdr .hb svg,html .hdr .hb .hr-svg{width:19px;height:19px}html .hdr .hb-ring{width:auto;min-width:32px;padding:0}html .hdr .hb-ring .hr-svg{width:32px;height:32px}'
    + 'html .hdr .hb-m,html.sn-dark .hdr .hb-m{width:auto;min-width:0;height:34px;padding:0 20px;border-radius:999px;font-size:16px;font-weight:500}'
    + 'html .hdr .hb-mu,html.sn-dark .hdr .hb-mu{width:auto;min-width:0;padding:0 10px;font-size:12px;border-radius:999px}'
    + 'html .hdr .hb-thf,html.sn-dark .hdr .hb-thf{width:auto;min-width:0;height:32px;padding:0 8px;gap:8px;border-radius:999px}.hb-thf .sw-k{position:relative;width:34px;height:20px;border-radius:12px;background:var(--chipfg)}.hb-thf .sw-k:after{content:"";position:absolute;top:3px;left:3px;width:14px;height:14px;border-radius:50%;background:var(--chipbg)}html.sn-dark .hb-thf .sw-k:after{left:auto;right:3px}'
    + '.mp{inset-inline-start:auto!important;left:50%!important;right:auto!important;transform:translateX(-50%);top:46px}'
    + '@media(max-width:999px){html .pl-card{top:46px}}';
  st.textContent += 'html:root{--ink:#090a0b;--ink-2:#3d3f42;--ink-3:#76787b;--hairline:#e3e3e3;--paper:#f5f5f5;--sand-1:#fefefe;--sand-2:#ebebeb;--shadow:0 10px 30px rgba(9,10,11,.08);--shadow-sm:0 2px 8px rgba(9,10,11,.06)}'
    + 'html:root body{background:#fefefe}html.sn-dark:root body{background:#212122}'
    + 'html.sn-dark:root{--paper:#0d0e10;--sand-1:#212122;--sand-2:#2a2a2b;--ink:#fefefe;--hairline:#26272a}'
    + '@media(max-width:899px){html .navbar,html.sn-dark .navbar{border:0!important;outline:none!important;box-shadow:none!important;border-radius:0!important;background:none!important}}html .nav-fab,html button,html a,html summary,html [role=button],html [tabindex]{outline:none}html .nav-fab:focus-visible,html button:focus-visible,html a:focus-visible,html summary:focus-visible,html [role=button]:focus-visible,html [tabindex]:focus-visible{outline:2px solid currentColor;outline-offset:2px}'
    + 'html,html *{-webkit-tap-highlight-color:transparent}.hdr,.hdr *,.mp,.mp *{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:manipulation}.hdr .hb,.mp .mi,.mp .tbn,.mp button,.mp a{outline:none;-webkit-appearance:none;appearance:none}.hdr .hb:focus:not(:focus-visible),.mp .mi:focus:not(:focus-visible),.mp .tbn:focus:not(:focus-visible){outline:none}.hdr .hb:focus-visible,.mp .mi:focus-visible,.mp .tbn:focus-visible{outline:2px solid currentColor;outline-offset:2px}'
    + 'html .mp,html.sn-dark .mp{position:fixed;top:8px;width:min(320px,calc(100vw - 28px));max-height:calc(100vh - 16px);padding:0;gap:6px;background:transparent;border:0;box-shadow:none;border-radius:0;overflow:auto;color:#fefefe}'
    + 'html .mp .mi,html.sn-dark .mp .mi,html.sn-dark .mp a.mi,html.sn-dark .mp button.mi,html .mp a.mi,html .mp button.mi{display:flex;align-items:center;gap:10px;min-height:44px;padding:8px 18px;border:1px solid #333;border-radius:999px;background:#090a0b;color:#fefefe;font-size:15px;text-decoration:none}'
    + 'html .mp a.mi:hover,html .mp button.mi:hover,html.sn-dark .mp a.mi:hover,html.sn-dark .mp button.mi:hover{background:#1d1e20}'
    + 'html .mp .mi.cur,html.sn-dark .mp .mi.cur{background:#fefefe;color:#090a0b;border-color:#fefefe}'
    + 'html .mp .mic,html.sn-dark .mp .mic{flex:0 0 24px;height:24px;background:transparent;border-radius:0;color:inherit}html .mp .mi.cur .mic{background:transparent}'
    + 'html .mp .mclose{justify-content:space-between}.mp .mx{font-size:14px}'
    + 'html .mp .mi.mt-1{margin-inline-start:16px}html .mp .mi.mt-2{margin-inline-start:32px}html .mp .mi.d3{margin-inline-start:48px;min-height:40px;font-size:14px}.mp .mw{gap:6px}.mp .mw>.chb{flex:0 0 48px;padding:0;border-radius:999px}.mp .mg{gap:6px}'
    + 'html .mp .tb,html.sn-dark .mp .tb{position:static;margin:0;padding:5px 10px;justify-content:center;gap:10px;background:#090a0b;border:1px solid #333;border-radius:999px}.mp .tbv{color:#fefefe;font-size:14px}html .mp .tbn,html.sn-dark .mp .tbn{width:34px;height:34px;border-radius:50%;background:transparent;color:#fefefe;border:1px solid #333}html .mp .tbn:hover{background:#1d1e20}';
  st.textContent += 'html a,html button,html [role=button],html summary,html label,html [tabindex],html .tap-play{-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:manipulation}html a:focus:not(:focus-visible),html button:focus:not(:focus-visible),html [role=button]:focus:not(:focus-visible),html [tabindex]:focus:not(:focus-visible),html summary:focus:not(:focus-visible){outline:none}html input,html textarea,html select{-webkit-tap-highlight-color:transparent}';
  st.textContent += 'html:root .panel{border-radius:24px;box-shadow:none;border:1px solid #ebebeb}html.sn-dark:root .panel{border-color:#1d1e20}'
    + 'html:root .navbar,html.sn-dark:root .navbar{background:#090a0b;border:1px solid #333;color:#fefefe;box-shadow:none}'
    + '@media(max-width:520px){html .hdr .hb,html.sn-dark .hdr .hb{min-width:26px;width:26px;height:26px}html .hdr .hb svg{width:16px;height:16px}html .hdr .hb-ring{min-width:26px}html .hdr .hb-ring .hr-svg{width:26px;height:26px}html .hdr .hb-m,html.sn-dark .hdr .hb-m,html .hdr .hb-thf,html.sn-dark .hdr .hb-thf{width:auto;min-width:0}html .hdr .hb-mu{width:auto;min-width:0;max-width:58px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:inline-block;line-height:26px}html .hdr .hb-m{flex:none;white-space:nowrap}html .hdr .hb-mu{display:none}html .hdr .hb-thf{height:30px}.hdr .hr{gap:2px}}'
    + 'html .mp .mic,html.sn-dark .mp .mic{flex:0 0 8px;width:8px;height:8px;border-radius:50%;background:currentColor;font-size:0;overflow:hidden;opacity:.9}.mp .mic *{display:none}.mp .mclose .mx{font-size:16px}'
    + '.mp a.mi::after{content:"";flex:0 0 8px;height:8px;border-radius:50%;background:currentColor;opacity:.45;margin-inline-start:auto}.mp .mw>a.mi::after{display:none}';

  var st9 = document.createElement('style'); st9.id = 'sn-v9'; st9.textContent = "html:root{--ink:#1b1c1e;--ink-2:#3a3c40;--ink-3:#5a5d62;--hairline:#d3d3d0;--paper:#e9e9e6;--sand-1:#f3f3f1;--sand-2:#dcdcd9;--night:#e9e9e6;--night-2:#dcdcd9;--teal:#0b625b;--teal-soft:#d3e8e3;--amber:#a4560b;--amber-soft:#f1e2cc;--chipbg:#e4e4e1;--chipfg:#1b1c1e;--shadow:0 8px 24px rgba(27,28,30,.08);--shadow-sm:0 2px 6px rgba(27,28,30,.06)}html.sn-dark:root{--ink:#f2f2f3;--ink-2:#d3d4d7;--ink-3:#b4b6ba;--hairline:#3d3e41;--paper:#1f2022;--sand-1:#2a2b2e;--sand-2:#333437;--night:#1a1b1d;--night-2:#26272a;--teal:#1aa699;--teal-soft:#1f3d39;--amber:#f0a73a;--amber-soft:#3a2d17;--chipbg:#1a1b1d;--chipfg:#f2f2f3;--shadow:0 8px 24px rgba(0,0,0,.35);--shadow-sm:0 2px 6px rgba(0,0,0,.3)}html:root body,html:root body.has-sn{background:#f3f3f1!important;color:var(--ink)}html.sn-dark:root body,html.sn-dark:root body.has-sn{background:#2a2b2e!important;color:var(--ink)}html:root .panel,html.sn-dark:root .panel{background:var(--paper);border:1px solid var(--hairline);box-shadow:none;border-radius:24px;color:var(--ink)}html:root .panel-title,html:root .panel h2,html:root .panel h3{color:var(--ink)}html:root .panel-hint,html:root .caption,html:root .card-progress,html:root .flashcard-hint,html:root .done-at,html:root .tab-count{color:var(--ink-3)!important}html:root .ar-text,html:root .word-ar,html:root .sentence-ar,html:root .rule-ar,html:root .speech-ar,html:root .caption.ar-text{color:var(--ink-2)!important}html:root .word-de,html:root .sentence-de,html:root .rule-de,html:root .step label,html:root .material summary,html:root .gram-body,html:root .material-body{color:var(--ink)}html:root .word,html:root .sentence,html:root .step,html:root .material,html:root .rule,html:root .quiz-q,html:root .gram-box{background:var(--sand-1);border-color:var(--hairline);color:var(--ink)}html.sn-dark:root .word,html.sn-dark:root .sentence,html.sn-dark:root .rule{background:var(--sand-1)}html:root .tab{background:var(--sand-1)!important;color:var(--ink)!important;border:1.5px solid var(--hairline)!important}html:root .tab[aria-selected=\"true\"]{background:var(--teal-soft)!important;color:var(--teal)!important;border-color:var(--teal)!important}html.sn-dark:root .tab[aria-selected=\"true\"]{color:#5eead4!important;border-color:#2dd4bf!important;background:#1f3d39!important}html:root .tab-count{background:rgba(15,118,110,.14)}html.sn-dark:root .tab-count{background:rgba(94,234,212,.16);color:#7ff0de!important}html:root .chip,html:root .chip-level{color:var(--teal)}html:root .btn-secondary{background:var(--sand-1);color:var(--ink);border:1.5px solid var(--hairline)}html:root .btn-ghost{color:var(--ink-2)}html:root .btn-primary{background:var(--teal);color:#fff;box-shadow:none}html.sn-dark:root .btn-primary{background:#14897e;color:#fff}html:root .quiz-opt,html:root .tile{background:var(--sand-1)!important;color:var(--ink)!important;border:1.5px solid var(--hairline)!important}html:root .tile-picked,html:root .quiz-opt[data-selected=\"true\"]{background:var(--teal-soft)!important;border-color:var(--teal)!important;color:var(--teal)!important}html:root .quiz-opt[data-correct=\"true\"]{background:var(--teal)!important;color:#fff!important;border-color:var(--teal)!important}html:root .quiz-opt[data-wrong=\"true\"]{background:#f9d9e0!important;color:#c01040!important;border-color:#e11d48!important}html.sn-dark:root .quiz-opt[data-wrong=\"true\"]{background:#40202a!important;color:#ff8fa8!important}html:root .flash-front{background:var(--sand-2)!important;color:var(--ink)!important;border:1px solid var(--hairline);box-shadow:none}html:root .flash-front .flashcard-de,html:root .flash-front .flashcard-ar{color:var(--ink)!important}html:root:not(.sn-dark) .flash-front .audio-btn{background:var(--paper)!important;color:var(--ink-2)!important;border:1px solid var(--hairline)}html:root:not(.sn-dark) .flash-front .art-ico-das{background:#cfe8d3!important;color:#1b6b34!important}html:root:not(.sn-dark) .flash-front .art-ico-der{background:#d6e0f7!important;color:#1e40af!important}html:root:not(.sn-dark) .flash-front .art-ico-die{background:#f7d6df!important;color:#be123c!important}html:root:not(.sn-dark) .flash-front .flashcard-hint{color:var(--ink-3)!important}html:root .flash-back{background:linear-gradient(155deg,#0f766e,#0d9488)!important;color:#fff!important;box-shadow:none}html:root .flash-back .flashcard-de,html:root .flash-back .flashcard-ar{color:#fff!important}html:root .panel-icon{background:var(--teal-soft)!important;color:var(--teal)!important}html:root .tone-amber .panel-icon{background:var(--amber-soft)!important;color:var(--amber)!important}html:root .tone-red .panel-icon{background:#fadde4!important;color:#d11a47!important}html:root .tone-gold .panel-icon{background:#f7ebb9!important;color:#946006!important}html:root .tone-night .panel-icon{background:#dfe3ec!important;color:#3d4a66!important}html.sn-dark:root .tone-red .panel-icon{background:#44212b!important;color:#ff7b98!important}html.sn-dark:root .tone-gold .panel-icon{background:#3c3216!important;color:#f2c94c!important}html.sn-dark:root .tone-night .panel-icon{background:#2f3547!important;color:#a9b6dc!important}html.sn-dark:root .panel-icon{color:#5eead4!important}html:root .gram-btn{background:var(--teal-soft)!important;color:var(--teal)!important}html.sn-dark:root .gram-btn{color:#5eead4!important}html:root .progressbar{background:var(--sand-2)}html:root .hdr{--chipbg:#e4e4e1;--chipfg:#1b1c1e}html.sn-dark:root .hdr{--chipbg:#1a1b1d;--chipfg:#f2f2f3}html:root .hdr .ht,html:root .hdr .hb-m,html:root .hdr .hr .hb,html:root .hdr .hb-thf{background:var(--chipbg)!important;color:var(--chipfg)!important;border:1px solid var(--hairline)!important;box-shadow:0 1px 4px rgba(0,0,0,.12)}html:root .hdr .hb-ring{background:var(--chipbg)!important}html:root .hdr .hb:hover{background:var(--sand-2)!important}html.sn-dark:root .hdr .hb:hover{background:#333437!important}html:root .nav-fab{background:#1b1c1e!important;border:0!important;box-shadow:none!important;color:#fff;-webkit-backdrop-filter:none!important;backdrop-filter:none!important}@media(max-width:899px){html:root .navbar:not(.nav-open) .navbar-inner{display:none!important;box-shadow:none!important}}html:root #app .lx>a,html.sn-dark:root #app .lx>a{background:var(--paper)!important;border:1px solid var(--hairline)!important;color:var(--ink)!important;box-shadow:none!important}html:root #app .lx>a *{color:inherit}html:root #app .lx>a.sn-hasimg{overflow:hidden}@media(min-width:900px){html:root .navbar,html.sn-dark:root .navbar{position:fixed!important;left:auto!important;right:18px!important;top:50%!important;bottom:auto!important;inset-inline:auto 18px!important;width:auto!important;transform:translateY(-50%);padding:0!important;background:none!important;border:0!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;pointer-events:none}html:root .navbar .navbar-inner{display:flex!important;flex-direction:column;align-items:stretch;gap:8px;width:auto!important;max-width:none;margin:0;padding:0!important;background:none!important;border:0!important;border-radius:0!important;box-shadow:none!important;pointer-events:none}html:root .navbar .navbtn{pointer-events:auto;justify-content:flex-start;min-height:36px;padding:7px 16px;font-size:14px;font-weight:600;border-radius:999px;background:var(--chipbg)!important;color:var(--chipfg)!important;border:1px solid var(--hairline);box-shadow:0 1px 4px rgba(0,0,0,.12)}html:root .navbar .navbtn[data-active=\"true\"]{border-color:var(--teal);color:var(--teal)!important}html.sn-dark:root .navbar .navbtn[data-active=\"true\"]{color:#5eead4!important;border-color:#2dd4bf}html:root .navbar .navbtn:hover{background:var(--sand-2)!important}}html:root #app .lib-ex,html.sn-dark:root #app .lib-ex,html:root #app a.lib-ex,html:root #app .lib-muscle,html.sn-dark:root #app .lib-muscle{background:var(--paper)!important;border:1px solid var(--hairline)!important;color:var(--ink)!important;box-shadow:none!important}html:root .hdr::before{content:'';position:absolute;left:0;right:0;top:0;height:calc(100% + 10px);z-index:-1;pointer-events:none;-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);background:rgba(243,243,241,.55);-webkit-mask-image:linear-gradient(#000 72%,transparent);mask-image:linear-gradient(#000 72%,transparent)}html.sn-dark:root .hdr::before{background:rgba(42,43,46,.55)}html:root .hdr{isolation:isolate}html:root .nav-fab{background:#1b1c1e!important;opacity:1!important;border:1px solid #3d3e41!important;color:#fff!important}html.sn-dark:root .nav-fab{background:#f2f2f3!important;color:#1b1c1e!important;border-color:#f2f2f3!important}html:root .hdr .hb-m,html:root .hdr .ht{background-clip:padding-box}html:root:not(.sn-dark) .art-das,html:root:not(.sn-dark) .art-ico-das{background:#c2e3c9!important;color:#14532d!important}html:root:not(.sn-dark) .art-der,html:root:not(.sn-dark) .art-ico-der{background:#cbd9f7!important;color:#1e3a8a!important}html:root:not(.sn-dark) .art-die,html:root:not(.sn-dark) .art-ico-die{background:#f6c9d5!important;color:#9f1239!important}html:root:not(.sn-dark) .flash-front .audio-btn,html:root:not(.sn-dark) .word .audio-btn,html:root:not(.sn-dark) .sentence .audio-btn{background:#fff!important;color:#1b1c1e!important;border:1px solid #9a9b9f!important;box-shadow:none!important}html:root:not(.sn-dark) .audio-btn svg{color:#1b1c1e!important;fill:currentColor}html:root:not(.sn-dark) .flash-front .flashcard-hint{color:#4a4c50!important}html:root:not(.sn-dark) .lp{color:#b0103a!important}html:root:not(.sn-dark) .ls{color:#0b6b4f!important}html:root:not(.sn-dark) .fp-code,html:root:not(.sn-dark) .fp-tag,html:root:not(.sn-dark) .fp-go{color:#084f49!important}html:root:not(.sn-dark) .card-spk,html:root:not(.sn-dark) .card-spk.audio-btn,html:root:not(.sn-dark) .flashcard .audio-btn,html:root:not(.sn-dark) .audio-btn{background:#fff!important;color:#1b1c1e!important;border:1px solid #8d8e92!important;box-shadow:none!important;opacity:1!important}html:root:not(.sn-dark) .card-spk svg,html:root:not(.sn-dark) .audio-btn svg{color:#1b1c1e!important;stroke:currentColor}html:root:not(.sn-dark) .art-das,html:root:not(.sn-dark) .art-ico-das{border:1px solid #5f9f6e}html:root:not(.sn-dark) .art-der,html:root:not(.sn-dark) .art-ico-der{border:1px solid #6f8fd8}html:root:not(.sn-dark) .art-die,html:root:not(.sn-dark) .art-ico-die{border:1px solid #d98aa0}#sn-blur{position:fixed;inset:0;z-index:78;opacity:0;visibility:hidden;pointer-events:none;-webkit-backdrop-filter:blur(9px);backdrop-filter:blur(9px);background:rgba(243,243,241,.38);transition:opacity .18s ease,visibility 0s linear .18s}html.sn-dark #sn-blur{background:rgba(42,43,46,.42)}#sn-blur.on{opacity:1;visibility:visible;pointer-events:auto;transition:opacity .18s ease}html:root .mp{z-index:80}html:root .jp{z-index:79}html:root .jp-p,html:root .vpk{position:relative;z-index:79}html:root #sec-vocab .vbar{z-index:79}html:root .navbar.nav-open{z-index:79}html:root .pl-card,html:root .pl-t{background:var(--paper)!important;border-color:var(--hairline)!important;color:var(--ink)!important}html:root .pl-t .n,html:root .pl-t .tt,html:root .pl-now{color:var(--ink)!important}html:root .pl-t .st{color:#0b625b!important}html.sn-dark:root .pl-t .st{color:#5eead4!important}html:root .pl-t[disabled],html:root .pl-t.nrec{opacity:1}html:root .pl-t[disabled] .n,html:root .pl-t[disabled] .tt{color:var(--ink-3)!important;opacity:1}html:root .pl-t[disabled] .st{color:var(--ink-3)!important}html:root .pl-card span{color:var(--ink-2)}html:root .gram-overlay,html:root .rs{-webkit-backdrop-filter:blur(9px);backdrop-filter:blur(9px)}html.prog-open:root::before{-webkit-backdrop-filter:blur(9px);backdrop-filter:blur(9px)}@media(max-width:520px){html:root .mp,html:root .mp .mw,html:root .mp .mg{gap:4px}html:root .mp .mi,html:root .mp button.mi,html:root .mp a.mi{min-height:30px;padding:2px 14px;font-size:13px;gap:8px}html:root .mp .mw>.chb{flex:0 0 40px;padding:0}html:root .mp .mclose .mx{font-size:14px}html:root .mp .tb{padding:2px 8px}html:root .mp .tbn{width:28px;height:28px}html:root .navbar .navbtn{min-height:34px!important;padding:5px 12px!important;font-size:13px!important}html:root .navbar-inner{gap:4px!important}html:root .hdr .hb:not(.hb-m):not(.hb-thf):not(.hb-mu),html.sn-dark:root .hdr .hb:not(.hb-m):not(.hb-thf):not(.hb-mu){min-width:38px;width:38px;height:38px}html:root .hdr{grid-template-columns:minmax(0,1fr) auto minmax(max-content,1fr);gap:6px}html:root .hdr .hr{justify-self:end}html:root .hdr .hb-m,html.sn-dark:root .hdr .hb-m{width:auto;min-width:64px;height:36px;padding:0 14px;font-size:14px;white-space:nowrap;flex:none;border-radius:999px;overflow:visible}html:root .hdr .hb svg{width:20px;height:20px}html:root .hdr .hb-ring{min-width:38px}html:root .hdr .hb-ring .hr-svg{width:38px;height:38px}html:root .hdr .hb-thf{height:38px}html:root .hdr .hr{gap:8px;flex:none}}@media(max-width:350px){html:root .hdr .hb:not(.hb-m):not(.hb-thf):not(.hb-mu),html.sn-dark:root .hdr .hb:not(.hb-m):not(.hb-thf):not(.hb-mu){min-width:34px;width:34px;height:34px}html:root .hdr .hb-ring{min-width:34px}html:root .hdr .hb-ring .hr-svg{width:34px;height:34px}html:root .hdr .hr{gap:4px}html:root .hdr .hb-m{min-width:56px;padding:0 10px}}html.np-on:root .mp,html.np-on.sn-dark:root .mp{top:54px;max-height:calc(100vh - 62px)}html:root .hdr .hm{display:flex;align-items:center;justify-content:center;gap:6px;min-width:0;pointer-events:auto}html:root .sn-eq{display:none;align-items:center;justify-content:center;box-sizing:border-box;flex:none;width:36px;height:36px;padding:0;margin:0;border-radius:999px;background:var(--chipbg);color:var(--chipfg);border:1px solid var(--hairline);box-shadow:0 1px 4px rgba(0,0,0,.12);cursor:pointer}html:root .sn-eq:hover,html:root .sn-eq:focus-visible{border-color:var(--teal)}html.sn-dark:root .sn-eq:hover,html.sn-dark:root .sn-eq:focus-visible{border-color:#5eead4}html:root .sn-eq.on{display:inline-flex}@media(max-width:350px){html:root .sn-eq{width:30px;height:30px}html:root .hdr .hm{gap:3px}}html:root .sn-eq b{display:flex;align-items:flex-end;gap:2px;height:14px;pointer-events:none}html:root .sn-eq i{display:block;width:3px;height:100%;pointer-events:none;background:currentColor;border-radius:1px;transform-origin:bottom;transform:scaleY(.4)}html:root .sn-eq.pl i{animation:sneq .9s ease-in-out infinite}html:root .sn-eq i:nth-child(2){animation-delay:.2s}html:root .sn-eq i:nth-child(3){animation-delay:.4s}@keyframes sneq{50%{transform:scaleY(1)}}@media(prefers-reduced-motion:reduce){html:root .sn-eq.pl i{animation:none;transform:scaleY(.8)}}html:root .hdr .hb-m{display:inline-flex;align-items:center;justify-content:center}html:root .np-pop{position:fixed;left:10px;right:10px;max-width:420px;margin:0 auto;z-index:90;display:flex;flex-direction:column;gap:6px;padding:10px 12px;border-radius:20px;background:var(--chipbg);color:var(--chipfg);border:1px solid var(--hairline);box-shadow:0 6px 22px rgba(0,0,0,.22)}html:root .np-pop[hidden]{display:none}html:root .np-pop .hd{display:flex;align-items:flex-start;gap:6px}html:root .np-pop .ttl{flex:1;min-width:0;display:block;background:none;border:0;padding:2px 0;margin:0;color:inherit;font:inherit;text-align:left;cursor:pointer;border-radius:8px}html:root .np-pop .t{font-size:12.5px;font-weight:700;line-height:1.35;direction:auto;text-align:start;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}html:root .np-pop .m{font-size:11.5px;color:var(--ink-3);padding-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;direction:ltr;text-align:left}html:root .np-pop .bar{height:4px;border-radius:2px;background:var(--hairline);overflow:hidden;margin:2px 2px 0}html:root .np-pop .bar i{display:block;height:100%;width:0;background:var(--teal)}html.sn-dark:root .np-pop .bar i{background:#5eead4}html:root .np-pop .tm{font-size:11.5px;color:var(--ink-3);direction:ltr;text-align:center}html:root .np-pop .c{display:flex;justify-content:center;align-items:center;gap:18px;direction:ltr}html:root .np-pop button{width:40px;height:40px;min-width:40px;border-radius:50%;border:1px solid var(--hairline);background:transparent;color:inherit;display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer}html:root .np-pop button.main{width:46px;height:46px;background:#0b625b;border-color:#0b625b;color:#fff}html.sn-dark:root .np-pop button.main{background:#14897e;border-color:#14897e}html:root .np-pop button.ttl{width:auto;height:auto;min-width:0;border:0;border-radius:8px;display:block;justify-content:flex-start}html:root .np-pop .x{width:30px;height:30px;min-width:30px;flex:none}"; document.head.appendChild(st9);
  var st10 = document.createElement('style'); st10.id = 'sn-v10';
  /* Lessons whose audio is stored in parts have no source until play is pressed, and the browser disables its own play button
     when there is no source. A real tap never reaches the page's loader, so put a visible button over the player. */
  function audioKick() {
    function scan() {
      [].forEach.call(document.querySelectorAll('#app audio[data-lesson]'), function (a) {
        if (a.__snk || a.closest('#np-hold') || !a.parentNode) return;
        var key = a.getAttribute('data-lesson'), multi = a.hasAttribute('data-track');
        if (multi && a.getAttribute('data-track') !== '1') { a.__snk = 1; a.setAttribute('data-sn-hide', '1'); return; }
        var pr = a.closest('.panel') && a.closest('.panel').querySelector('.ph-r'); if (!pr && (window.__snr ? Date.now() - (window.__snr.t0 || (window.__snr.t0 = Date.now())) : 0) < 3500 && document.readyState !== 'complete') return; if (!pr && Date.now() - (window.__snr.t0 || 0) < 3500) return; a.__snk = 1; var lv = npLevel();
        var box = multi ? a.parentNode : a;
        var b = document.createElement('button'); b.type = 'button'; b.className = 'sn-akick'; b.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 3a9 9 0 0 0-9 9v6a3 3 0 0 0 3 3h1a1 1 0 0 0 1-1v-6a1 1 0 0 0-1-1H5v-1a7 7 0 0 1 14 0v1h-2a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h1a3 3 0 0 0 3-3v-6a9 9 0 0 0-9-9z"/></svg>'; b.title = 'Play this lesson in the player'; b.setAttribute('aria-label', 'Play this lesson in the player');
        b.addEventListener('click', function (e) {
          e.preventDefault(); e.stopPropagation();
          npItems(lv).then(function (items) {
            var it = null; items.forEach(function (x) { if (!it && String(x.id).indexOf(lv + '|' + key + '|') === 0) it = x; });
            if (!it) return; npChoose(it, lv); try { npPop(); np.open = true; np.lv = lv; if (window.__snr) window.__snr.setOpen(false); npUI(); } catch (x) {}
          });
        });
        box.setAttribute('data-sn-hide', '1');
        var nx = box.nextElementSibling; if (!multi && nx && nx.getAttribute && nx.getAttribute('role') === 'status') nx.setAttribute('data-sn-hide', '1');
        if (pr) pr.insertBefore(b, pr.firstChild); else { b.className += ' sn-akick-in'; box.parentNode.insertBefore(b, box); }
      });
    }
    scan(); try { new MutationObserver(scan).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
    window.addEventListener('load', scan); setTimeout(scan, 800); setTimeout(scan, 2500);
  }
  audioKick();
  st10.textContent = 'html:root:root:root .np-pop .lst{max-height:200px}html:root:root:root .np-pop .lst .li,html:root:root:root .np-pop .lst button{min-height:28px;height:28px;padding-top:0;padding-bottom:0;font-size:12px}html:root:root:root .np-pop .lst .n{font-size:11.5px}html:root:root:root .np-pop{padding:8px 10px;gap:5px}html:root:root:root .np-pop .lvb{height:24px}html:root:root:root .np-pop .c button{width:30px;height:30px;min-width:30px}html:root:root:root .np-pop .c button.main{width:36px;height:36px;min-width:36px}.np-pop .mid{display:flex;gap:10px;align-items:center}.np-pop .lvs{flex-direction:column;gap:4px;margin:0;flex:0 0 62px}html:root:root:root .np-pop .lvb{height:26px;min-width:0;width:100%;flex:none;font-size:12px}.np-pop .rc{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:2px}.np-pop .rc .tm{font-size:12px}html:root:root:root .np-pop .c{gap:8px}html:root:root:root .np-pop .c button{width:34px;height:34px;min-width:34px}html:root:root:root .np-pop .c button.main{width:42px;height:42px;min-width:42px}html:root:root:root .np-pop .c button.rep.on{border-color:var(--teal);color:var(--teal);background:var(--teal-soft)}.np-pop .t{font-size:12.5px}.sn-eq.pl{color:var(--teal);border-color:var(--teal)}html.sn-dark .sn-eq.pl{color:#5eead4;border-color:#5eead4}html:root a[href*="playlist/"]{display:none!important}html:root:root:root .mp .mg{margin-inline-start:12px;padding-inline-start:6px;border-inline-start:2px solid rgba(127,127,127,.35);margin-top:1px;margin-bottom:3px}html:root:root:root .mp .mg .mi,html:root:root:root .mp .mg .mi.mt-1,html:root:root:root .mp .mg .mi.mt-2,html:root:root:root .mp .mg .mi.d3{margin-inline-start:0}html:root:root:root .mp{left:auto!important;right:8px!important;inset-inline-start:auto!important;transform:none!important}@media(min-width:0px){.np-pop .lvs{display:flex;gap:6px;margin-top:2px}.np-pop .lvb{flex:1;height:30px;border-radius:999px;border:1px solid var(--hairline);background:transparent;color:inherit;font:inherit;font-size:13px;font-weight:700;cursor:pointer;padding:0}.np-pop .lvb.on{background:var(--teal);color:#fff;border-color:var(--teal)}.np-pop .lst{display:flex;flex-direction:column;gap:2px;max-height:min(40vh,300px);overflow:auto;margin:0 -4px;padding:0 4px}html:root:root .np-pop button.npi{display:flex;align-items:center;justify-content:flex-start;gap:8px;width:100%;min-width:0;height:auto;min-height:32px;padding:4px 8px;border:0;border-radius:10px;background:transparent;color:inherit;font:inherit;font-size:13px;text-align:start;cursor:pointer}.np-pop .npi:hover{background:rgba(127,127,127,.15)}.np-pop .npi.cur{background:var(--teal-soft);color:var(--teal)}.np-pop .npi .npn{flex:0 0 30px;font-weight:700;opacity:.8}.np-pop .npi .npt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.np-pop .er{font-size:12px;padding:6px}.np-pop [hidden]{display:none!important}}@media(min-width:700px){html:root:root:root .np-pop{left:auto;right:10px;margin:0;width:320px;padding:8px 10px}}@media(min-width:1000px){html:root:root:root .mp{width:224px;top:8px;gap:2px;padding:4px;max-height:calc(100vh - 16px)}html:root:root:root .mp .mi,html:root:root:root .mp .mclose,html:root:root:root .mp .mi.mt-0,html:root:root:root .mp .mi.mt-1,html:root:root:root .mp .mi.mt-2{min-height:26px;height:26px;padding-top:0;padding-bottom:0;padding-inline:10px;font-size:12.5px;line-height:1.1;gap:7px}html:root:root:root .mp .mi.mt-1{margin-inline-start:12px}html:root:root:root .mp .mi.mt-2{margin-inline-start:24px}html:root:root:root .mp .mi.d3{margin-inline-start:36px;min-height:25px;height:25px;font-size:12px}html:root:root:root .mp .mw{gap:3px}html:root:root:root .mp .mw>.chb{flex:0 0 30px;min-height:26px;height:26px}html:root:root:root .mp .mg{gap:2px}html:root:root:root .mp .tb{padding:3px 8px;gap:8px}html:root:root:root .mp .tbn{width:24px;height:24px}html:root:root:root .mp .tbv{font-size:12px}html:root:root:root .mp .mclose .mx{font-size:13px}}.np-pop .pr{display:flex;align-items:center;gap:8px}html:root:root:root .np-pop .pr .bar{flex:1;margin:0}html:root:root:root .np-pop .pr .tm{flex:none;text-align:right;white-space:nowrap}html:root:root:root .np-pop .c{justify-content:center}html:root:root:root .np-pop .lvs{display:flex;flex-direction:row;gap:18px;margin:0;flex:none;border-bottom:1px solid var(--hairline);padding:0 2px}html:root:root:root .np-pop .lvb{width:auto;flex:none;height:26px;border:0;border-radius:0;background:transparent;box-shadow:none;color:var(--ink-3);font-size:13px;font-weight:600;padding:0 2px;border-bottom:2px solid transparent;margin-bottom:-1px}html:root:root:root .np-pop .lvb.on{background:transparent;color:var(--teal);border-bottom-color:var(--teal)}html:root:root:root .np-pop .pr .tm{text-align:center;min-width:30px}html:root:root:root .np-pop .c{gap:8px}html:root:root:root .np-pop .c button{width:40px;height:40px;min-width:40px}html:root:root:root .np-pop .c button.main{width:46px;height:46px;min-width:46px}html:root:root:root .np-pop .c button.rep{width:auto;padding:0 12px 0 10px;display:inline-flex;align-items:center;gap:5px;border-radius:999px;font-size:12.5px;font-weight:600}html:root:root:root .np-pop .lvb{height:34px;font-size:14px}html:root:root:root .np-pop .lst .li,html:root:root:root .np-pop .lst button{min-height:38px;height:38px;font-size:13px}html:root:root:root .np-pop .lst .n{font-size:12px}html:root:root:root .np-pop .lst{max-height:min(38vh,230px)}html:root:root:root .np-pop .lpt{background:none;padding:0;margin:0;border:0;font-size:12.5px;font-weight:600;color:inherit}html:root:root:root .np-pop{padding:8px 10px 6px;gap:3px}html:root:root:root .np-pop .lvs{gap:16px}html:root:root:root .np-pop .lst .li,html:root:root:root .np-pop .lst button{min-height:36px;height:36px}html:root:root:root .np-pop .lst{gap:0;margin:0 -4px}html:root:root:root .np-pop .lvb{height:32px}html:root:root:root .np-pop .c button.rep{width:40px;padding:0;gap:0;border-radius:50%}html:root:root:root .np-pop .lvs{display:flex;gap:0}html:root:root:root .np-pop .lvb{flex:1 1 0;width:auto;text-align:center;padding:0}html:root:root:root .np-pop .lst{scrollbar-width:none;-ms-overflow-style:none}html:root:root:root .np-pop .lst::-webkit-scrollbar{display:none;width:0;height:0}html:root:root:root .np-pop .lst.fd{-webkit-mask-image:linear-gradient(to bottom,#000 calc(100% - 26px),transparent);mask-image:linear-gradient(to bottom,#000 calc(100% - 26px),transparent)}html:root:root:root .np-pop .lst.fu{-webkit-mask-image:linear-gradient(to bottom,transparent,#000 26px);mask-image:linear-gradient(to bottom,transparent,#000 26px)}html:root:root:root .np-pop .lst.fu.fd{-webkit-mask-image:linear-gradient(to bottom,transparent,#000 26px,#000 calc(100% - 26px),transparent);mask-image:linear-gradient(to bottom,transparent,#000 26px,#000 calc(100% - 26px),transparent)}html:root:root:root .np-pop .lvs{margin-top:8px}html:root:root:root .np-pop .bar{position:relative;flex:1;height:26px;margin:0;overflow:visible;background:transparent;touch-action:none;cursor:pointer;-webkit-tap-highlight-color:transparent}html:root:root:root .np-pop .bar::before{content:"";position:absolute;left:0;right:0;top:50%;height:4px;margin-top:-2px;border-radius:2px;background:var(--hairline)}html:root:root:root .np-pop .bar i{position:absolute;left:0;top:50%;height:4px;margin-top:-2px;border-radius:2px;background:var(--teal);display:block}html:root:root:root .np-pop .bar .th{position:absolute;top:50%;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;background:var(--teal);box-shadow:0 1px 4px rgba(0,0,0,.35);transition:transform .1s}html:root:root:root .np-pop .bar.dr .th{transform:scale(1.3)}html:root:root:root .np-pop .bar:focus-visible{outline:2px solid var(--teal);outline-offset:2px;border-radius:6px}html:root:root:root .np-pop .lst{position:relative}html:root:root:root .np-pop .lst .npi.cur{background:rgba(11,98,91,.14);color:#0b625b;font-weight:700;box-shadow:inset 3px 0 0 #0b625b}html.sn-dark:root:root:root .np-pop .lst .npi.cur{background:rgba(94,234,212,.16);color:#5eead4;box-shadow:inset 3px 0 0 #5eead4}html:root:root:root .np-pop .npchip{position:absolute;left:50%;transform:translateX(-50%);z-index:3;height:28px;padding:0 12px;border:0;border-radius:999px;background:#0b625b;color:#fff;font:inherit;font-size:12px;font-weight:600;box-shadow:0 2px 8px rgba(0,0,0,.3);cursor:pointer;width:auto;min-width:0}html.sn-dark:root:root:root .np-pop .npchip{background:#5eead4;color:#06302b}html:root:root:root .np-pop .npchip[hidden]{display:none}html:root:root:root #app a[href="training/"] > strong:not([data-ic]),html:root:root:root #app a[href="learning/"] > strong:not([data-ic]){font-size:0!important;color:transparent!important}html:root:root:root [data-sn-hide]{display:none}html:root:root:root .sn-eq.pl{box-shadow:0 0 0 1px rgba(11,98,91,.35),0 0 12px 4px rgba(11,98,91,.5)!important;transition:box-shadow .2s}html.sn-dark:root:root:root .sn-eq.pl{box-shadow:0 0 0 1px rgba(94,234,212,.4),0 0 12px 4px rgba(94,234,212,.5)!important}html:root:root:root .sn-akick{position:static;margin:0;width:36px!important;height:36px!important;min-width:36px;min-height:0;padding:0;border:0;border-radius:10px;background:#d3e8e3;color:#0b625b;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;flex:none}html.sn-dark:root:root:root .sn-akick{background:#1f3d39;color:#5eead4}html:root:root:root .sn-akick:hover{filter:brightness(.95)}html:root:root:root .sn-akick-in{margin:8px 0 0}html:root:root:root .sn-bar{position:fixed;top:0;left:0;height:3px;width:35%;background:#0b625b;z-index:2147483000;border-radius:0 3px 3px 0;animation:snbar 1.1s ease-in-out infinite;pointer-events:none}html.sn-dark:root:root:root .sn-bar{background:#5eead4}html:root:root:root .sn-bar[hidden]{display:none}@keyframes snbar{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}html:root:root:root .sn-akick svg{width:20px;height:20px}html:root:root:root .sn-akick[hidden]{display:none}html:root:root:root .np-pop .npi .npp{flex:none;font-size:11px;font-weight:600;opacity:.75;padding:1px 6px;border-radius:8px;background:rgba(127,127,127,.2);white-space:nowrap}html:root:root:root .sn-num{font-weight:800;direction:ltr;unicode-bidi:isolate}html.sn-lay-list:root:root:root .sn-num{display:none}html:root:root:root .hdr .hr{--hs:36px}@media (max-width:560px){html:root:root:root .hdr .hr{--hs:38px}}html:root:root:root .hdr .hr .hb-r,html:root:root:root .hdr .hr .hb-th:not(.hb-thf),html:root:root:root .hdr .hr .gsu-u,html:root:root:root .hdr .hr .hb-ring,html:root:root:root .hdr .hr>.sn-eq{box-sizing:border-box;width:var(--hs);min-width:var(--hs);height:var(--hs);padding:0;border-radius:50%}html:root:root:root .hdr .hr .hb-thf{height:var(--hs);box-sizing:border-box}html:root:root:root .hdr .hr .hb-ring .hr-svg{width:var(--hs);height:var(--hs)}html:root:root:root .hdr .hr .hr-x{font-size:10px}html:root:root:root .hdr .hr .hb-ring.hr-w3 .hr-x{font-size:8.2px}html:root:root:root .hdr .hr .hb-ring.hr-w4 .hr-x{font-size:6.4px}';
  st10.textContent += 'html:root:root:root .hb.hb-bell{position:relative;overflow:visible;display:inline-grid;place-items:center;padding:0;min-width:40px}html:root:root:root .hb-bell svg{display:block;width:22px;height:22px}html:root:root:root .hb-bell .nb-dot{display:none;position:absolute;top:5px;right:6px;width:9px;height:9px;border-radius:50%;background:#c4301c;box-shadow:0 0 0 2px var(--nbbg,#f3f3f1)}html:root:root:root .hb-bell.has-dot .nb-dot{display:block}html.sn-dark:root:root:root .hb-bell .nb-dot{background:#f87171;--nbbg:#2a2b2e}'
    + '@media(max-width:420px){html:root:root:root .hdr .hr .hb.hb-bell{min-width:32px;width:32px;height:32px;padding:0;flex:0 0 32px}html:root:root:root .hdr .hr{gap:2px}html:root:root:root .hb-bell .nb-dot{top:3px;right:3px}}'
    + 'html:root:root:root #sn-notif{inset-inline-start:auto;inset-inline-end:6px}html:root:root:root #sn-notif .ni{align-items:flex-start;padding:12px 18px;gap:12px;min-height:56px}html:root:root:root #sn-notif .ni .nt{display:flex;flex-direction:column;gap:2px;text-align:start}html:root:root:root #sn-notif .ni .nt b{font-size:15px;font-weight:700}html:root:root:root #sn-notif .ni .nt small{font-size:12.5px;opacity:.7}html:root:root:root #sn-notif .ni .nd{flex:0 0 10px;width:10px;height:10px;border-radius:50%;background:#5eead4;margin-top:5px}html:root:root:root #sn-notif .ni::after,html:root:root:root #sn-notif .ni::before{display:none}html:root:root:root #sn-notif .ni.off{justify-content:center;text-align:center}html:root:root:root #sn-notif .ni.off small{opacity:.6}';
  document.head.appendChild(st10);

  (function () {
    var ov = document.createElement('div'); ov.id = 'sn-blur'; ov.setAttribute('aria-hidden', 'true'); document.body.appendChild(ov);
    var pend = false;
    function openNow() {
      var p = document.querySelector('.mp.open'); if (p) return true;
      if (document.querySelector('.navbar.nav-open')) return true;
      var jp = document.querySelector('.jp-p'); if (jp && !jp.hidden && jp.offsetParent !== null) return true;
      var vk = document.querySelector('.vpk'); if (vk && !vk.hidden && vk.offsetParent !== null) return true;
      return false;
    }
    function sync() { pend = false; ov.classList.toggle('on', openNow()); }
    function sched() { if (pend) return; pend = true; (window.requestAnimationFrame || setTimeout)(sync); }
    if (window.MutationObserver) new MutationObserver(sched).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'style'], childList: true });
    document.addEventListener('click', function () { setTimeout(sched, 30); }, true);
    ov.addEventListener('click', function () { var p = document.querySelector('.mp.open'); if (p && typeof setOpen === 'function') setOpen(false); var nb = document.querySelector('.navbar.nav-open'); if (nb) nb.classList.remove('nav-open'); sched(); });
  })();

  /* One colour system: map the site's teal/navy/cream CSS colours onto the white / grey / near-black palette. Gender chips, YouTube red and the exercise legend keep their meaning. */
  (function () {
    var RX = /#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\([^)]*\)/g;
    var KEEP = /\.art|\.wbg|art-ico|\.ph-yt|youtube|\.lp\b|\.ls\b|tx-legend/, KEEPV = /^--(blue|red|green|gold)$/;
    function lin(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    function parse(c) {
      var m, r, g, b, a = 1;
      if (c.charAt(0) === '#') { var h = c.slice(1); if (h.length === 3) h = h.replace(/./g, '$&$&'); r = parseInt(h.substr(0, 2), 16); g = parseInt(h.substr(2, 2), 16); b = parseInt(h.substr(4, 2), 16); if (h.length === 8) a = parseInt(h.substr(6, 2), 16) / 255; }
      else { m = c.match(/rgba?\(([^)]*)\)/); if (!m) return null; var p = m[1].split(/[,\/\s]+/).filter(Boolean).map(parseFloat); r = p[0]; g = p[1]; b = p[2]; if (p.length > 3) a = p[3]; }
      if ([r, g, b].some(isNaN)) return null; return [r, g, b, a];
    }
    function band(Y, dark) {
      if (Y >= 0.95) return dark ? 242 : 243; if (Y >= 0.78) return dark ? 220 : 233; if (Y >= 0.65) return dark ? 200 : 214; if (Y >= 0.45) return dark ? 178 : 138; if (Y >= 0.3) return dark ? 150 : 118;
      if (Y >= 0.15) return dark ? 100 : 74; if (Y >= 0.06) return dark ? 62 : 46; if (Y >= 0.012) return dark ? 42 : 29; return dark ? 31 : 27;
    }
    function map(c, dark) {
      var p = parse(c); if (!p || p[3] === 0) return c;
      var mx = Math.max(p[0], p[1], p[2]), mn = Math.min(p[0], p[1], p[2]), l = (mx + mn) / 510, ch = (mx - mn) / 255, den = 1 - Math.abs(2 * l - 1), sat = den > 0 ? ch / den : 0;
      if (sat < 0.09 || sat >= 0.4) return c;
      var Y = 0.2126 * lin(p[0]) + 0.7152 * lin(p[1]) + 0.0722 * lin(p[2]), g = band(Y, dark);
      if (!dark && sat > 0.35 && Y < 0.25) g = 9;
      if (p[3] < 1) return 'rgba(' + g + ',' + g + ',' + g + ',' + (Math.round(p[3] * 100) / 100) + ')';
      var x = g.toString(16); if (x.length < 2) x = '0' + x; return '#' + x + x + x;
    }
    function fix(rule, dark) {
      var i, n, v, nv, st = rule.style; if (!st) return;
      for (i = 0; i < st.length; i++) {
        n = st[i]; if (KEEPV.test(n)) continue; v = st.getPropertyValue(n); if (!v || v.indexOf('var(') === 0 && v.indexOf('#') < 0) continue;
        RX.lastIndex = 0; if (!RX.test(v)) continue; RX.lastIndex = 0;
        nv = v.replace(RX, function (c) { return map(c, dark); });
        if (nv !== v) st.setProperty(n, nv, st.getPropertyPriority(n));
      }
    }
    function walk(rules) {
      for (var i = 0; i < rules.length; i++) {
        var r = rules[i];
        if (r.type === 1) { var sel = r.selectorText || ''; if (!KEEP.test(sel)) fix(r, /sn-dark/.test(sel)); }
        else if (r.cssRules && r.type !== 7) walk(r.cssRules);
      }
    }
    function run() { var ss = document.styleSheets, i; for (i = 0; i < ss.length; i++) { if (ss[i].ownerNode && ss[i].ownerNode.id === 'sn-v9') continue; try { walk(ss[i].cssRules); } catch (e) {} } inline(document.body); svgs(); }
    function inline(root) {
      if (!root || getTheme() === 'dark') return;
      [].forEach.call(root.querySelectorAll('[style*="#"],[style*="rgb"]'), function (e) {
        if (e.closest && e.closest('.art,[class*="art-"],[class*="wbg"],.ph-yt')) return;
        var v = e.getAttribute('style'); RX.lastIndex = 0; var nv = v.replace(RX, function (c) { return map(c, false); }); if (nv !== v) e.setAttribute('style', nv);
      });
    }
    function svgs() {
      return;
      if (!/\/training\//.test(location.pathname)) return;
      var dk = getTheme() === 'dark', ex = /\/training\/library\/[^\/]+/.test(location.pathname);
      var M = { '#7f8097': dk ? '#8a8a8c' : '#a4a4a6', '#343542': dk ? '#3a3a3b' : '#4a4a4c', '#b2b4e0': dk ? '#cfcfcf' : '#d4d4d4' };
      if (!ex) { M['#f2305a'] = dk ? '#fefefe' : '#090a0b'; M['#41bd98'] = dk ? '#8a8a8c' : '#76767a'; }
      [].forEach.call(document.querySelectorAll('svg [fill]'), function (e) { var f = (e.getAttribute('fill') || '').toLowerCase(); if (M[f] && e.getAttribute('data-sn') !== (dk ? 'd' : 'l')) { e.setAttribute('fill', M[f]); e.setAttribute('data-sn', dk ? 'd' : 'l'); } });
    }
    window.__snRecolor = run;
    run();
    document.addEventListener('DOMContentLoaded', run); window.addEventListener('load', run);
    [].forEach.call(document.querySelectorAll('link[rel=stylesheet]'), function (l) { l.addEventListener('load', run); });
    setTimeout(run, 700); setTimeout(run, 2200);
    if (window.MutationObserver) { var t = 0, go = function () { var app = document.getElementById('app') || document.body; new MutationObserver(function () { clearTimeout(t); t = setTimeout(function () { inline(document.body); svgs(); }, 120); }).observe(app, { childList: true, subtree: true }); }; if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go(); }
  })();
})();

/* Bottom tab bar lives in js/tabbar.js; load it from here so every page with this nav gets it. */
(function () { if (window.__sbar) return; try { var s = document.createElement('script'); s.src = new URL('js/tabbar.js', document.baseURI).href; document.head.appendChild(s); } catch (e) {} })();
