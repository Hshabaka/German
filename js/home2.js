/* Home dashboard (new look only): Continue learning, Review, Today's workout, Recent notes, hub tiles. Reads only localStorage. Classic look: Settings > Classic. */
(function () {
  'use strict';
  try {
    var de = document.documentElement;
    var SRC = (document.currentScript && document.currentScript.src) || '';
    var ROOTP = SRC.replace(/^https?:\/\/[^\/]+/, '').replace(/js\/home2\.js.*$/, '');
    function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
    function ic(d) { var s = el('span', 'hd-i'); s.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; return s; }
    function link(href, cls, label) { var a = el('a', cls, label); a.href = ROOTP + href; return a; }
    function box(title, cls) { var c = el('section', 'hd-card ' + cls); c.appendChild(el('h2', 'hd-h', title)); return c; }
    function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    var P_PLAY = '<path d="M7 5l12 7-12 7z"/>', P_DUMB = '<path d="M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12"/>', P_NOTE = '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7"/>', P_CAP = '<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 2.5 9 2.5 12 0v-5"/>';

    function cont() {
      var c = box('Continue learning', 'hd-cont'), l2 = null;
      try { l2 = JSON.parse(ls('german-site.last2') || 'null'); } catch (e) {}
      var last = l2 && l2.p ? l2.p : ls('german-site.last');
      var row = el('div', 'hd-crow');
      var th = el('div', 'hd-th');
      var body = el('div', 'hd-cb');
      if (last) {
        var m = /^([a-z]\d)\/s(\d+)/i.exec(last), lv = m ? m[1].toUpperCase() : '', sn = m ? m[2] : '';
        if (m) { var im = el('img'); im.alt = ''; im.src = ROOTP + 'thumbs/' + m[1].toLowerCase() + '-s' + sn + '.jpg'; im.onerror = function () { im.remove(); }; th.appendChild(im); }
        th.appendChild(el('span', 'hd-play', '▶'));
        body.appendChild(el('div', 'hd-eb', m ? lv + ' · Session ' + sn : 'Last lesson'));
        var title = l2 && l2.t ? l2.t.replace(/^Session\s*\d+:\s*/i, '') : last;
        body.appendChild(el('div', 'hd-big', title));
        if (l2 && l2.pct != null) {
          var pb = el('div', 'pb2 pb-big'); var i = el('i'); i.style.width = l2.pct + '%'; pb.appendChild(i); body.appendChild(pb);
          body.appendChild(el('div', 'hd-mu', 'Lesson ' + l2.pct + '%'));
        }
        var go = link(last, 'hd-btn', 'Continue'); body.appendChild(go);
      } else {
        th.appendChild(el('span', 'hd-play', '▶'));
        body.appendChild(el('div', 'hd-eb', 'A1 · Session 01'));
        body.appendChild(el('div', 'hd-big', 'Start your first lesson'));
        body.appendChild(el('div', 'hd-mu', 'Your last lesson will show here'));
        body.appendChild(link('a1/', 'hd-btn', 'Open lessons'));
      }
      row.appendChild(th); row.appendChild(body); c.appendChild(row); return c;
    }
    function review() {
      var c = box('Review words', 'hd-rev');
      var last = ls('german-site.last');
      c.appendChild(el('div', 'hd-mu', 'Practice the flash cards of your lesson. Counting due words needs spaced review, not built yet.'));
      c.appendChild(link(last || 'a1/', 'hd-btn', last ? 'Open lesson cards' : 'Open lessons'));
      return c;
    }
    function work() {
      var c = box("Today's workout", 'hd-work');
      c.appendChild(el('div', 'hd-big2', 'Workout program'));
      c.appendChild(el('div', 'hd-mu', 'Workout 1 · 2 · 3, saved offline'));
      c.appendChild(link('training/program/', 'hd-btn', 'Open'));
      return c;
    }
    function fmt(w) { var m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d:\d\d))?/.exec(w || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] + (m[4] ? ' ' + m[4] : '') : ''; }
    function notes() {
      var c = box('Recent notes', 'hd-notes'), list = [];
      try {
        for (var k = 0; k < localStorage.length; k++) {
          var key = localStorage.key(k);
          if (key.indexOf('jarvis-notes.item.') !== 0) continue;
          var o = JSON.parse(localStorage.getItem(key));
          if (o && (o.ty === 'note' || o.ty === 'task') && o.t && !o.x) list.push(o);
        }
      } catch (e) {}
      list.sort(function (a, b) { return (+b.m || +b.mt || +b.ts || 0) - (+a.m || +a.mt || +a.ts || 0); });
      if (!list.length) { c.appendChild(el('div', 'hd-mu', 'No notes yet. Notes you add will show here.')); c.appendChild(link('notes/', 'hd-btn', 'Open Notes')); return c; }
      list.slice(0, 3).forEach(function (n) {
        var a = link('notes/', 'hd-note', ''); a.appendChild(el('span', 'hd-dot' + (n.ty === 'task' ? ' tk' : ''), n.ty === 'task' ? (n.d ? '✓' : '') : '≡'));
        var t = el('span', 'hd-nt'); t.appendChild(el('b', '', n.t));
        var meta = el('span', 'hd-meta');
        if (n.w) { var d = el('em', '', fmt(n.w)); meta.appendChild(d); }
        if (n.f && n.f.length) meta.appendChild(el('em', '', n.f.length + ' file' + (n.f.length > 1 ? 's' : '')));
        (n.tg || []).slice(0, 2).forEach(function (g) { meta.appendChild(el('em', 'tg', '#' + g)); });
        if (n.fu && n.fu.length) meta.appendChild(el('em', '', n.fu.length + ' follow-up' + (n.fu.length > 1 ? 's' : '')));
        t.appendChild(meta); a.appendChild(t); c.appendChild(a);
      });
      return c;
    }
    function tile(href, p, t, s) { var a = link(href, 'hd-tile', ''); a.appendChild(ic(p)); var b = el('span', 'hd-t'); b.appendChild(el('b', '', t)); b.appendChild(el('small', '', s)); a.appendChild(b); return a; }
    function build() {
      if (!de.classList.contains('look2') || de.getAttribute('data-pg') !== 'home') return;
      var main = document.querySelector('#app main.lx'); if (!main || main.getAttribute('data-hd')) { if (main && main.getAttribute('data-hd')) de.classList.add('h2r'); return; }
      main.setAttribute('data-hd', '1');
      var w = el('div', 'hd');
      w.appendChild(cont()); w.appendChild(review()); w.appendChild(work()); w.appendChild(notes());
      var tl = el('div', 'hd-tiles');
      tl.appendChild(tile('learning/', P_CAP, 'Learning', 'Deutsch A1 · A2 · B1'));
      tl.appendChild(tile('training/', P_DUMB, 'Health', 'Exercise library · Program'));
      tl.appendChild(tile('notes/', P_NOTE, 'Notes', 'Folders, tasks, graph'));
      w.appendChild(tl);
      main.parentNode.insertBefore(w, main);
      de.classList.add('h2r');
    }
    window.__home2 = build;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
  } catch (e) {}
})();
