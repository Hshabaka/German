/* Shell player: one audio element that lives in the outer shell page, so playback keeps going
   while the site (inside the frame) moves between pages. Pages talk to it through window.__sp. */
(function () {
  var au = document.createElement('audio'); au.preload = 'none'; au.setAttribute('aria-label', 'Site player'); au.style.display = 'none'; document.body.appendChild(au);
  var MODES = ['seq', 'one', 'shuf'];
  var S = { owner: '', lv: null, T: [], cur: -1, mode: 'seq', hist: [], played: {}, msg: '', ready: false };
  try { var sm = localStorage.getItem('german-site.plmode'); if (MODES.indexOf(sm) >= 0) S.mode = sm; } catch (e) {}
  var subs = [];
  function snap() {
    var t = S.cur >= 0 ? S.T[S.cur] : null;
    return { owner: S.owner, lv: S.lv, cur: S.cur, has: !!t, title: t ? t.title : '', playing: !!t && !au.paused && !au.ended, mode: S.mode, msg: S.msg, time: au.currentTime || 0, dur: isFinite(au.duration) ? au.duration : 0, canPrev: S.mode === 'shuf' ? S.hist.length > 0 : (S.cur >= 0 && avail(S.cur, -1) >= 0), canNext: S.T.some(function (x) { return x.src; }) && (S.mode === 'shuf' || avail(S.cur < 0 ? -1 : S.cur, 1) >= 0) };
  }
  function emit() { var s = snap(); subs.slice().forEach(function (f) { try { f(s); } catch (e) { var i = subs.indexOf(f); if (i >= 0) subs.splice(i, 1); } }); }
  function avail(i, d) { for (var j = i + d; j >= 0 && j < S.T.length; j += d) if (S.T[j].src) return j; return -1; }
  function resolve(t, prog) {
    var e = t.e; if (e.src) return Promise.resolve(e.src);
    if (!t.p) {
      var dn = 0, tot = e.parts.length;
      t.p = Promise.all(e.parts.map(function (q) { return fetch(q).then(function (r) { if (!r.ok) throw new Error('part'); return r.text(); }).then(function (x) { dn++; if (prog) prog(dn, tot); return x; }); })).then(function (x) {
        var bin = atob(x.join('').replace(/\s+/g, '')), u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        var u = URL.createObjectURL(new Blob([u8], { type: e.mime || 'audio/mp4' })); t.u = u; return u;
      });
      t.p.catch(function () { t.p = null; t.u = null; });
    }
    return t.p;
  }
  function prefetch(i) { var j = avail(i, 1); if (j >= 0) resolve(S.T[j]).catch(function () {}); }
  function go(i, play) {
    if (i < 0 || !S.T[i] || !S.T[i].src) return;
    var moved = S.cur >= 0 && S.cur !== i; S.cur = i; S.played[i] = 1; var tk = S.T[i]; tk.wantPlay = !!play;
    if (moved || !S.ready) { au.removeAttribute('src'); au.load(); S.ready = false; }
    var keep = avail(i, 1); S.T.forEach(function (t, j) { if (j !== i && j !== keep && t.u) { try { URL.revokeObjectURL(t.u); } catch (e) {} t.u = null; t.p = null; } });
    S.msg = (tk.e && !tk.e.src && !tk.u) ? 'Preparing audio...' : '';
    resolve(tk, function (dn, tot) { if (S.cur === i) { S.msg = 'Preparing audio ' + dn + '/' + tot; emit(); } }).then(function (u) {
      if (S.cur !== i) return; S.msg = ''; au.src = u; S.ready = true; if (tk.wantPlay) { var q = au.play(); if (q && q.catch) q.catch(function () {}); } prefetch(i); emit();
    }).catch(function () { if (S.cur === i) { S.msg = 'Could not load the audio. Tap it again to retry.'; emit(); } });
    if ('mediaSession' in navigator) {
      try { navigator.mediaSession.metadata = new MediaMetadata({ title: tk.title, artist: 'Deutsch by Barbary', album: String(S.lv || '').toUpperCase() }); } catch (e) {}
      try { navigator.mediaSession.setActionHandler('nexttrack', function () { api.nxt(true); }); navigator.mediaSession.setActionHandler('previoustrack', function () { api.prv(true); }); } catch (e) {}
    }
    emit();
  }
  function pick() {
    var ok = []; S.T.forEach(function (t, k) { if (t.src && k !== S.cur) ok.push(k); });
    if (!ok.length) return S.cur;
    var fresh = ok.filter(function (k) { return !S.played[k]; });
    if (!fresh.length) { S.played = {}; if (S.cur >= 0) S.played[S.cur] = 1; fresh = ok; }
    return fresh[Math.floor(Math.random() * fresh.length)];
  }
  var api = {
    state: snap,
    audio: au,
    subscribe: function (f) { subs.push(f); return function () { var i = subs.indexOf(f); if (i >= 0) subs.splice(i, 1); }; },
    /* list: plain array [{n,key,title,rowTitle,e,src,nosrc}] for one level. Replaces the queue. */
    setList: function (lv, list) { if (S.lv === lv && S.cur >= 0) return; try { var fw = document.getElementById('f').contentWindow.location; S.owner = fw.pathname + (fw.search || ''); } catch (e) { S.owner = ''; } S.lv = lv; S.T = JSON.parse(JSON.stringify(list)); S.cur = -1; S.hist = []; S.played = {}; S.ready = false; try { au.pause(); au.removeAttribute('src'); au.load(); } catch (e) {} emit(); },
    list: function () { return S.T; },
    level: function () { return S.lv; },
    go: go,
    close: function () {
      try { au.pause(); au.removeAttribute('src'); au.load(); } catch (e) {}
      S.T.forEach(function (t) { if (t.u) { try { URL.revokeObjectURL(t.u); } catch (e) {} t.u = null; t.p = null; } t.wantPlay = false; });
      S.cur = -1; S.ready = false; S.hist = []; S.played = {}; S.msg = '';
      if ('mediaSession' in navigator) { try { navigator.mediaSession.metadata = null; } catch (e) {} }
      emit();
    },
    toggle: function () {
      if (S.cur < 0) { var j = avail(-1, 1); if (j >= 0) go(j, true); return; }
      if (!au.paused) { au.pause(); return; }
      S.T[S.cur].wantPlay = true;
      if (!S.ready) go(S.cur, true); else { var p = au.play(); if (p && p.catch) p.catch(function () {}); }
    },
    stop: function () { if (S.cur >= 0) S.T[S.cur].wantPlay = false; au.pause(); try { au.currentTime = 0; } catch (e) {} emit(); },
    nxt: function (p) {
      if (S.mode === 'shuf') {
        var r = pick(); if (r < 0) return;
        if (r === S.cur) { au.currentTime = 0; if (p) { var q = au.play(); if (q && q.catch) q.catch(function () {}); } emit(); return; }
        if (S.cur >= 0) S.hist.push(S.cur); go(r, p); return;
      }
      var j = avail(S.cur < 0 ? -1 : S.cur, 1); if (j >= 0) go(j, p);
    },
    prv: function (p) {
      if (S.mode === 'shuf') { if (S.hist.length) go(S.hist.pop(), p); return; }
      var j = avail(S.cur, -1); if (j >= 0) go(j, p);
    },
    cycleMode: function () { S.mode = MODES[(MODES.indexOf(S.mode) + 1) % MODES.length]; try { localStorage.setItem('german-site.plmode', S.mode); } catch (e) {} S.hist = []; S.played = {}; if (S.cur >= 0) S.played[S.cur] = 1; emit(); return S.mode; },
    seek: function (f) { if (au.duration) au.currentTime = f * au.duration; },
    mode: function () { return S.mode; }
  };
  au.addEventListener('play', emit); au.addEventListener('pause', emit); au.addEventListener('timeupdate', emit); au.addEventListener('loadedmetadata', emit);
  au.addEventListener('ended', function () { if (S.mode === 'one') { au.currentTime = 0; var q = au.play(); if (q && q.catch) q.catch(function () {}); } else api.nxt(true); emit(); });
  window.__sp = api;
})();
