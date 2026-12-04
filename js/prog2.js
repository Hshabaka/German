/* Remembers the last lesson page and its progress % (read from the page's progress ring), and draws progress bars on lesson lists. New look only. */
(function () {
  'use strict';
  try {
    var de = document.documentElement;
    var base = location.pathname.replace(/[^\/]*$/, '');
    var SRC = (document.currentScript && document.currentScript.src) || ''; var ROOTP = SRC.replace(/^https?:\/\/[^\/]+/, '').replace(/js\/prog2\.js.*$/, '');
    function rpath() { return location.pathname.indexOf(ROOTP) === 0 ? location.pathname.slice(ROOTP.length) : location.pathname; }
    var PK = 'german-site.pct';
    function load() { try { return JSON.parse(localStorage.getItem(PK) || '{}') || {}; } catch (e) { return {}; } }
    function pctOf(r) { var m = /(\d+)/.exec((r && r.textContent) || ''); return m ? +m[1] : null; }
    function record() {
      var r = document.querySelector('.ring-pct'); if (!r) return;
      var p = pctOf(r); if (p == null) return;
      var h = document.querySelector('.hero h1') || document.querySelector('h1');
      var chips = [].map.call(document.querySelectorAll('.hero-chips .chip'), function (c) { return c.textContent; });
      var path = rpath().replace(/[?#].*$/, '');
      var map = load(); map[path] = p; localStorage.setItem(PK, JSON.stringify(map));
      localStorage.setItem('german-site.last2', JSON.stringify({ p: path, t: h ? h.textContent : '', c: chips[1] || '', pct: p }));
      localStorage.setItem('german-site.last', path);
    }
    function bars() {
      if (!de.classList.contains('look2')) return;
      var map = load();
      [].forEach.call(document.querySelectorAll('div.lx > a[href]'), function (a) {
        if (a.querySelector('.pb2')) return;
        var h = a.getAttribute('href').replace(/^\.?\//, '');
        var p = map[h]; if (p == null) p = 0;
        var b = document.createElement('span'); b.className = 'pb2'; var i = document.createElement('i'); i.style.width = p + '%'; b.appendChild(i); a.appendChild(b);
      });
    }
    function seg() {
      var old = document.getElementById('sg2');
      var m = /^learning\/deutsch\/(a1|a2|b1)\/$/.exec(rpath().replace(/[?#].*$/, ''));
      if (!de.classList.contains('look2') || !m) { if (old && old.parentNode) old.parentNode.removeChild(old); return; }
      var lx = document.querySelector('div.lx'); if (!lx || !lx.parentNode) return;
      if (old && old.getAttribute('data-l') === m[1] && old.parentNode === lx.parentNode) return;
      if (old && old.parentNode) old.parentNode.removeChild(old);
      var L = m[1], w = document.createElement('div'); w.id = 'sg2'; w.setAttribute('data-l', L);
      function grp(items) { var g = document.createElement('div'); g.className = 'sg2g'; items.forEach(function (x) { var a = document.createElement('a'); a.href = ROOTP + x[1]; a.textContent = x[0]; if (x[2]) a.className = 'on'; g.appendChild(a); }); return g; }
      w.appendChild(grp(['a1', 'a2', 'b1'].map(function (l) { return [l.toUpperCase(), 'learning/deutsch/' + l + '/', l === L]; })));
      w.appendChild(grp([['Lessons', 'learning/deutsch/' + L + '/', true], ['PDF', L + '/files/', false], ['Training', 'training/', false]]));
      lx.parentNode.insertBefore(w, lx);
    }
    function hseg() {
      var old = document.getElementById('hg2'); var r = rpath().replace(/[?#].*$/, '');
      var m = /^training\/(program\/)?$/.exec(r);
      if (!de.classList.contains('look2') || !m) { if (old && old.parentNode) old.parentNode.removeChild(old); return; }
      var app = document.getElementById('app'); if (!app) return; var first = app.firstElementChild; if (!first || first.id === 'hg2') return;
      var prog = !!m[1];
      if (old && old.getAttribute('data-p') === (prog ? '1' : '0') && old.parentNode === app) return;
      if (old && old.parentNode) old.parentNode.removeChild(old);
      var w = document.createElement('div'); w.id = 'hg2'; w.className = 'sg2'; w.setAttribute('data-p', prog ? '1' : '0');
      var g = document.createElement('div'); g.className = 'sg2g';
      [['Library', 'training/', !prog], ['Program', 'training/program/', prog]].forEach(function (x) { var a = document.createElement('a'); a.href = ROOTP + x[1]; a.textContent = x[0]; if (x[2]) a.className = 'on'; g.appendChild(a); });
      w.appendChild(g); app.insertBefore(w, first);
    }
    window.__prog2 = function () { record(); bars(); seg(); hseg(); };
    window.__prog2();
    setTimeout(window.__prog2, 1200);
  } catch (e) {}
})();
