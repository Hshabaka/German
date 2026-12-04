/* Home page data: last lesson and recent notes, read from localStorage only. The page markup is final in index.html; this only fills in text. */
(function () {
  'use strict';
  try {
    var $ = function (i) { return document.getElementById(i); };
    if (!$('hm-t')) return;
    var SRC = (document.currentScript && document.currentScript.src) || '';
    var ROOTP = SRC.replace(/^https?:\/\/[^\/]+/, '').replace(/js\/home\.js.*$/, '');
    function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
    var l2 = null; try { l2 = JSON.parse(ls('german-site.last2') || 'null'); } catch (e) {}
    var last = l2 && l2.p ? l2.p : ls('german-site.last');
    if (last && /^[a-z]\d\/s\d+/i.test(last)) {
      var m = /^([a-z]\d)\/s(\d+)/i.exec(last);
      $('hm-eb').textContent = m ? m[1].toUpperCase() + ' \u00b7 Session ' + m[2] : 'Last lesson';
      $('hm-t').textContent = l2 && l2.t ? l2.t.replace(/^Session\s*\d+:\s*/i, '') : last;
      var go = $('hm-go'); go.href = ROOTP + last; go.textContent = 'Continue';
      var rv = $('hm-rv'); rv.href = ROOTP + last; rv.textContent = 'Open lesson cards';
      if (m) { var im = el('img'); im.alt = ''; im.src = ROOTP + 'thumbs/' + m[1].toLowerCase() + '-s' + m[2] + '.jpg'; im.onerror = function () { im.remove(); }; $('hm-th').insertBefore(im, $('hm-th').firstChild); }
      if (l2 && l2.pct != null) { $('hm-bar').hidden = false; $('hm-bar').firstChild.style.width = l2.pct + '%'; $('hm-mu').textContent = 'Lesson ' + l2.pct + '%'; } else $('hm-mu').hidden = true;
    }
    function fmt(w) { var d = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d:\d\d))?/.exec(w || ''); return d ? d[3] + '/' + d[2] + '/' + d[1] + (d[4] ? ' ' + d[4] : '') : ''; }
    var list = [];
    for (var k = 0; k < localStorage.length; k++) {
      var key = localStorage.key(k);
      if (key.indexOf('jarvis-notes.item.') !== 0) continue;
      var o = null; try { o = JSON.parse(localStorage.getItem(key)); } catch (e) {}
      if (o && (o.ty === 'note' || o.ty === 'task') && o.t && !o.x) list.push(o);
    }
    list.sort(function (a, b) { return (+b.m || +b.mt || +b.ts || 0) - (+a.m || +a.mt || +a.ts || 0); });
    if (list.length) {
      var box = $('hm-nl'); box.textContent = '';
      list.slice(0, 3).forEach(function (n) {
        var a = el('a', 'hm-n'); a.href = ROOTP + 'notes/';
        a.appendChild(el('span', 'hm-dot' + (n.ty === 'task' ? '' : ' nt'), n.ty === 'task' ? (n.d ? '\u2713' : '') : '\u2261'));
        var t = el('span', 'hm-nt'); t.appendChild(el('b', '', n.t));
        var meta = el('span', 'hm-meta');
        if (n.w) meta.appendChild(el('em', '', fmt(n.w)));
        if (n.f && n.f.length) meta.appendChild(el('em', '', n.f.length + ' file' + (n.f.length > 1 ? 's' : '')));
        (n.tg || []).slice(0, 2).forEach(function (g) { meta.appendChild(el('em', 'tg', '#' + g)); });
        if (n.fu && n.fu.length) meta.appendChild(el('em', '', n.fu.length + ' follow-up' + (n.fu.length > 1 ? 's' : '')));
        t.appendChild(meta); a.appendChild(t); box.appendChild(a);
      });
    }
  } catch (e) {}
})();
