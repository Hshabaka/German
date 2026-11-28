(function () {
  var cards = [].slice.call(document.querySelectorAll('.tx-card[data-vid]'));
  var byBox = new Map();
  function box(c) { return c.querySelector('.tx-video'); }
  function load(card) {
    var b = box(card);
    if (b.querySelector('iframe')) return;
    cards.forEach(function (c) { if (c !== card) unload(c); });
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
  document.addEventListener('click', function (e) {
    var p = e.target.closest ? e.target.closest('.tx-play') : null;
    if (p) load(p.closest('.tx-card'));
  });
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.intersectionRatio < 0.3) unload(byBox.get(e.target)); });
    }, { threshold: [0, 0.3, 1] });
    cards.forEach(function (c) { byBox.set(box(c), c); io.observe(box(c)); });
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) cards.forEach(unload); });
})();
