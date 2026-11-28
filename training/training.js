(function () {
  var cards = [].slice.call(document.querySelectorAll('.tx-card[data-vid]'));
  var vis = new Map();
  var timer = 0;
  function box(c) { return c.querySelector('.tx-video'); }
  function load(card) {
    var b = box(card);
    if (b.querySelector('iframe')) return;
    var id = card.getAttribute('data-vid');
    var f = document.createElement('iframe');
    f.setAttribute('title', 'Exercise video');
    f.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
    f.setAttribute('allowfullscreen', '');
    f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    f.style.opacity = '0';
    f.addEventListener('load', function () { f.style.opacity = '1'; });
    f.setAttribute('src', 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&mute=1&loop=1&playlist=' + id + '&playsinline=1&rel=0');
    b.appendChild(f);
  }
  function unload(card) {
    var f = box(card).querySelector('iframe');
    if (f) f.remove();
  }
  function settle() {
    var best = null, bestR = 0;
    if (!document.hidden) {
      vis.forEach(function (r, c) { if (r >= 0.6 && r > bestR) { best = c; bestR = r; } });
    }
    cards.forEach(function (c) { if (c !== best) unload(c); });
    if (best) load(best);
  }
  function queue() { clearTimeout(timer); timer = setTimeout(settle, 250); }
  if ('IntersectionObserver' in window) {
    var byBox = new Map();
    cards.forEach(function (c) { byBox.set(box(c), c); vis.set(c, 0); });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { vis.set(byBox.get(e.target), e.intersectionRatio); });
      queue();
    }, { threshold: [0, 0.3, 0.6, 0.9, 1] });
    byBox.forEach(function (c, b) { io.observe(b); });
    document.addEventListener('visibilitychange', queue);
  }
  document.addEventListener('click', function (e) {
    var p = e.target.closest ? e.target.closest('.tx-play') : null;
    if (!p) return;
    var c = p.closest('.tx-card');
    cards.forEach(function (x) { if (x !== c) unload(x); });
    load(c);
  });
  var days = [].slice.call(document.querySelectorAll('.tx-day'));
  var d1 = document.getElementById('tx-day1'), other = document.getElementById('tx-other');
  days.forEach(function (btn) {
    btn.addEventListener('click', function () {
      days.forEach(function (x) { x.classList.toggle('on', x === btn); x.setAttribute('aria-pressed', x === btn ? 'true' : 'false'); });
      var first = btn.getAttribute('data-day') === '1';
      d1.hidden = !first; other.hidden = first;
      cards.forEach(unload);
      queue();
    });
  });
  /* Training-local language switch. Own key, does not touch the site language or sitenav. */
  (function () {
    var root = document.querySelector('.tx');
    if (!root) return;
    var KEY = 'training.lang', lang = 'en';
    try { if (localStorage.getItem(KEY) === 'ar') lang = 'ar'; } catch (e) {}
    var bar = document.createElement('div');
    bar.className = 'tx-lang';
    var btn = document.createElement('button');
    btn.type = 'button';
    bar.appendChild(btn);
    root.insertBefore(bar, root.firstChild);
    var busy = false;
    function apply() {
      busy = true;
      root.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
      root.setAttribute('lang', lang);
      [].forEach.call(root.querySelectorAll('[data-en]'), function (n) {
        var v = n.getAttribute('data-' + lang);
        if (v && n.textContent !== v) n.textContent = v;
      });
      btn.textContent = lang === 'ar' ? 'English' : 'عربي';
      btn.setAttribute('aria-label', lang === 'ar' ? 'Switch to English' : 'التبديل للعربي');
      setTimeout(function () { busy = false; }, 0);
    }
    btn.addEventListener('click', function () {
      lang = lang === 'ar' ? 'en' : 'ar';
      try { localStorage.setItem(KEY, lang); } catch (e) {}
      apply();
    });
    /* the site script may rewrite text after load; re-apply when it does */
    if ('MutationObserver' in window) {
      new MutationObserver(function () { if (!busy) apply(); })
        .observe(root, { childList: true, characterData: true, subtree: true });
    }
    apply();
  })();
})();
