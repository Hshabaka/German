/* Home dashboard (new look only). Adds cards above the two hub cards. Reads only localStorage. Classic look: ?look=classic */
(function () {
  'use strict';
  try {
    var de = document.documentElement;
    if (!de.classList.contains('look2') || de.getAttribute('data-pg') !== 'home') return;
    var ROOT = (document.querySelector('base') ? '' : '') || '';
    var base = location.pathname.replace(/[^\/]*$/, '');
    function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
    function card(href, ico, en, ar, sub) {
      var a = el('a', 'hd-c'); a.href = base + href;
      var i = el('span', 'hd-i'); i.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ico + '</svg>';
      var b = el('span', 'hd-t'); var t = el('b', '', en); t.setAttribute('data-en', en); t.setAttribute('data-ar', ar); b.appendChild(t);
      if (sub) { var s = el('small', '', sub); b.appendChild(s); }
      a.appendChild(i); a.appendChild(b); return a;
    }
    function build() {
      var main = document.querySelector('#app main.lx'); if (!main || main.getAttribute('data-hd')) return;
      main.setAttribute('data-hd', '1');
      var wrap = el('div', 'hd');
      var last = null; try { last = localStorage.getItem('german-site.last'); } catch (e) {}
      var lastLabel = last ? last.replace(/\/$/, '').split('/').slice(-2).join(' ').toUpperCase() : 'Deutsch';
      wrap.appendChild(card(last || 'learning/', '<path d="M7 5l12 7-12 7z"/>', 'Continue learning', 'كمّل التعلّم', last ? lastLabel : 'Deutsch: German course'));
      wrap.appendChild(card('training/', '<path d="M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12"/>', "Today's workout", 'تمرين النهارده', 'Home workouts'));
      var notes = [];
      try {
        for (var k = 0; k < localStorage.length; k++) {
          var key = localStorage.key(k);
          if (key.indexOf('jarvis-notes.item.') !== 0) continue;
          var o = JSON.parse(localStorage.getItem(key));
          if (o && o.ty === 'note' && o.t && !o.x) notes.push(o);
        }
      } catch (e) {}
      notes.sort(function (a, b) { return (+b.m || +b.u || 0) - (+a.m || +a.u || 0); });
      var nc = card('notes/', '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7"/>', 'Recent notes', 'آخر الملاحظات', notes.length ? '' : 'Open Notes');
      nc.classList.add('hd-n');
      var tb = nc.querySelector('.hd-t');
      notes.slice(0, 3).forEach(function (n) { tb.appendChild(el('small', 'hd-nl', n.t)); });
      wrap.appendChild(nc);
      main.parentNode.insertBefore(wrap, main);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
    setTimeout(build, 600); setTimeout(build, 1800);
  } catch (e) {}
})();
