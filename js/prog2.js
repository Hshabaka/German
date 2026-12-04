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
    var n = 0;
    setInterval(function () { n++; record(); bars(); }, 2500);
    setTimeout(function () { record(); bars(); }, 1200);
  } catch (e) {}
})();
