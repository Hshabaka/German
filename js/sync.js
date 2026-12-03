/* Optional progress sync through the learner's own Dropbox (app folder). One small JSON file, one sync layer for every feature.
   No secret in the page: OAuth code flow with PKCE, only the public App key. Signed out or offline, everything stays in this
   browser exactly as before. A feature joins by registering its localStorage key(s) and a merge strategy: no new sign-in,
   no change to the file layout. Unknown sections found in the file are carried through untouched. */
(function () {
  'use strict';
  if (window.GermanSync) return;
  var SELF = document.currentScript && document.currentScript.src;
  var DBX_KEY = 'h10czia4kzs8g54', FILE = '/german-progress.json', REDIR = 'https://hshabaka.github.io/Jarvis/', SCHEMA = 2;
  var KD = 'german-dbx.v1', KP = 'german-dbx.pending', KDS = 'german-dbx.last', KMETA = 'german-sync.meta.v1', KIT = 'german-sync.items.v1';
  var S = { rev: '', fails: 0, nextOk: 0, noMeta: 0, pt: 0, busy: false, again: false, err: '', msg: '', timer: 0, internal: 0, touched: {} }, subs = [], sections = [];
  var rawSet = Storage.prototype.setItem, rawDel = Storage.prototype.removeItem;

  function get(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function put(k, v) { S.internal++; try { rawSet.call(localStorage, k, JSON.stringify(v)); } catch (e) {} S.internal--; }
  function drop(k) { S.internal++; try { rawDel.call(localStorage, k); } catch (e) {} S.internal--; }
  function canon(x) { if (Array.isArray(x)) return '[' + x.map(canon).join(',') + ']'; if (x && typeof x === 'object') return '{' + Object.keys(x).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(x[k]); }).join(',') + '}'; return JSON.stringify(x); }
  function isObj(x) { return x && typeof x === 'object' && !Array.isArray(x); }
  function emit(t) { subs.forEach(function (f) { try { f({ type: t }); } catch (e) {} }); }
  function ready() { return !!DBX_KEY && DBX_KEY.indexOf('__') !== 0; }
  function isProgress() { return /\/progress\/(index\.html)?$/.test(location.pathname); }
  function netOK() { var m = document.querySelector('meta[http-equiv="Content-Security-Policy"]'); return !m || m.content.indexOf('dropboxapi.com') >= 0; }
  function signedIn() { var d = get(KD, null); return !!(d && d.rt); }

  /* ---------- merge strategies: (L, R) -> merged, maps of key -> {val, u, del} ---------- */
  function perKey(fn) {
    return function (L, R) {
      var o = {}; Object.keys(L).concat(Object.keys(R)).forEach(function (k) { if (o[k]) return; var a = L[k], b = R[k]; o[k] = !a ? b : (!b ? a : fn(a, b)); });
      return o;
    };
  }
  function newer(a, b) { return (b.u || 0) > (a.u || 0) ? b : a; }
  function unionVal(a, b) { var n = newer(a, b), w = n === a ? b : a; if (isObj(a.val) && isObj(b.val)) { var o = {}; Object.keys(w.val).forEach(function (k) { o[k] = w.val[k]; }); Object.keys(n.val).forEach(function (k) { o[k] = n.val[k]; }); return { val: o, u: n.u }; } return n; }
  function lessonVal(a, b, ua, ub) {
    var nw = ub > ua ? b : a, ow = nw === a ? b : a;
    function empty(x) { return !x || (!Object.keys(x.answers || {}).length && !Object.keys(x.tracker || {}).length); }
    if (ua !== ub && empty(nw) && !empty(ow)) return nw;
    var o = {}; Object.keys(ow).forEach(function (k) { o[k] = ow[k]; }); Object.keys(nw).forEach(function (k) { o[k] = nw[k]; });
    o.answers = {}; [ow.answers, nw.answers].forEach(function (m) { Object.keys(m || {}).forEach(function (k) { o.answers[k] = m[k]; }); });
    o.tracker = {}; [ow.tracker, nw.tracker].forEach(function (m) { Object.keys(m || {}).forEach(function (k) { o.tracker[k] = m[k]; }); });
    var t = [a.updatedAt, b.updatedAt].filter(Boolean).sort().pop(); if (t) o.updatedAt = t;
    return o;
  }
  /* Lesson steps and answers: every item keeps its own time. An untick or a cleared answer is a removal with a time (tombstone), so the
     newest change per item wins on every device, in both directions. Items without a recorded time count as set at the time of their entry. */
  function itStamp(side, kind, id) {
    var x = side.it && side.it[kind + ':' + id];
    if (x) return { u: x.u || 0, d: !!x.d };
    var m = side.val && side.val[kind === 't' ? 'tracker' : 'answers'];
    if (m && Object.prototype.hasOwnProperty.call(m, id)) return { u: side.u || 0, d: false };
    return null;
  }
  function lessonMerge(a, b) {
    var ua = a.u || 0, ub = b.u || 0, nw = ub > ua ? b : a, ow = nw === a ? b : a, o = {}, it = {}, cut = Date.now() - 90 * 864e5;
    var ov = isObj(ow.val) ? ow.val : {}, nv = isObj(nw.val) ? nw.val : {};
    Object.keys(ov).forEach(function (k) { o[k] = ov[k]; }); Object.keys(nv).forEach(function (k) { o[k] = nv[k]; });
    o.answers = {}; o.tracker = {};
    [['t', 'tracker'], ['a', 'answers']].forEach(function (kd) {
      var ids = {};
      [a, b].forEach(function (sd) {
        Object.keys((sd.val && sd.val[kd[1]]) || {}).forEach(function (id) { ids[id] = 1; });
        Object.keys(sd.it || {}).forEach(function (x) { if (x.indexOf(kd[0] + ':') === 0) ids[x.slice(2)] = 1; });
      });
      Object.keys(ids).forEach(function (id) {
        var sa = itStamp(a, kd[0], id), sb = itStamp(b, kd[0], id), w, from;
        if (!sa) { w = sb; from = b; } else if (!sb) { w = sa; from = a; }
        else if (sa.u !== sb.u) { if (sa.u > sb.u) { w = sa; from = a; } else { w = sb; from = b; } }
        else if (sa.d !== sb.d) { w = sa.d ? sb : sa; from = sa.d ? b : a; }
        else { w = ub > ua ? sb : sa; from = ub > ua ? b : a; }
        if (!w) return;
        if (w.d) { if (w.u >= cut) it[kd[0] + ':' + id] = { u: w.u, d: 1 }; return; }
        var src = from.val && from.val[kd[1]];
        if (src && Object.prototype.hasOwnProperty.call(src, id)) { o[kd[1]][id] = src[id]; if (from.it && from.it[kd[0] + ':' + id]) it[kd[0] + ':' + id] = { u: w.u }; }
      });
    });
    var t = [a.val && a.val.updatedAt, b.val && b.val.updatedAt].filter(Boolean).sort().pop(); if (t) o.updatedAt = t;
    var r = { val: o, u: Math.max(ua, ub) }; if (Object.keys(it).length) r.it = it; return r;
  }
  function trackItems(k, oldV, newV) {
    if (!isObj(newV)) return;
    var items = get(KIT, {}), it = items[k] || {}, now = Date.now(), ch = false; oldV = isObj(oldV) ? oldV : {};
    [['t', 'tracker'], ['a', 'answers']].forEach(function (kd) {
      var o = oldV[kd[1]] || {}, n = newV[kd[1]] || {};
      Object.keys(n).forEach(function (id) { if (!(id in o) || canon(o[id]) !== canon(n[id])) { it[kd[0] + ':' + id] = { u: now }; ch = true; } });
      Object.keys(o).forEach(function (id) { if (!(id in n)) { it[kd[0] + ':' + id] = { u: now, d: 1 }; ch = true; } });
    });
    if (ch) { items[k] = it; put(KIT, items); }
  }
  var EX = { n: 'german-exam.notebook.v1', r: 'german-exam.review.v1', h: 'german-exam.history.v1', t: 'german-exam.tomb.v1', c: 'german-exam.histclr.v1' };
  function entries(L, R) {
    function v(M, k, d) { return M[k] && !M[k].del && M[k].val != null ? M[k].val : d; }
    var tb = {}; [v(L, EX.t, {}), v(R, EX.t, {})].forEach(function (t) { Object.keys(t).forEach(function (k) { if (!(tb[k] >= t[k])) tb[k] = t[k]; }); });
    var hc = Math.max(v(L, EX.c, 0), v(R, EX.c, 0));
    function tm(x) { return x.u || x.t || 0; }
    function mg(a, b, pre) {
      var o = {}; [a, b].forEach(function (src) { Object.keys(src).forEach(function (id) { var x = src[id], y = o[id]; if (!y || tm(x) > tm(y)) o[id] = x; }); });
      Object.keys(o).forEach(function (id) { if ((tb[pre + id] || 0) >= tm(o[id])) delete o[id]; });
      return o;
    }
    var seen = {}, hs = [];
    v(L, EX.h, []).concat(v(R, EX.h, [])).forEach(function (x) { if (x && x.t > hc && !seen[x.t]) { seen[x.t] = 1; hs.push(x); } });
    hs.sort(function (a, b) { return b.t - a.t; });
    var cut = Date.now() - 90 * 864e5; Object.keys(tb).forEach(function (k) { if (tb[k] < cut) delete tb[k]; });
    var out = {}; out[EX.n] = mg(v(L, EX.n, {}), v(R, EX.n, {}), 'n:'); out[EX.r] = mg(v(L, EX.r, {}), v(R, EX.r, {}), 'r:');
    out[EX.h] = hs.slice(0, 60); out[EX.t] = tb; out[EX.c] = hc;
    var now = Date.now(); Object.keys(out).forEach(function (k) { var o = out[k]; out[k] = { val: o, u: ((L[k] && canon(L[k].val) === canon(o)) ? L[k].u : ((R[k] && canon(R[k].val) === canon(o)) ? R[k].u : now)) || now }; });
    return out;
  }
  var STRAT = {
    newest: perKey(newer),
    union: perKey(unionVal),
    lesson: perKey(function (a, b) { if (a.del || b.del) return newer(a, b); return lessonMerge(a, b); }),
    entries: entries
  };

  /* ---------- registry ---------- */
  /* register({ id, keys: [..], prefix: '..', strategy: 'newest' | 'union' | 'lesson' | 'entries' | function (L, R) }) */
  function register(c) {
    for (var i = 0; i < sections.length; i++) if (sections[i].id === c.id) { sections.splice(i, 1); break; }
    sections.push({ id: c.id, keys: c.keys || [], prefix: c.prefix || '', strategy: c.strategy || 'newest' });
  }
  register({ id: 'lesson', prefix: 'german-site.progress.', strategy: 'lesson' });
  register({ id: 'practice', keys: ['german-a1-progress'], strategy: 'union' });
  register({ id: 'notif', keys: ['german-notif.seen.v1'], strategy: 'newest' });
  register({ id: 'exam', keys: [EX.n, EX.r, EX.h, EX.t, EX.c], strategy: 'entries' });
  function sectionOf(k) {
    for (var i = 0; i < sections.length; i++) { var s = sections[i]; if (s.keys.indexOf(k) >= 0 || (s.prefix && k.indexOf(s.prefix) === 0)) return s; }
    return null;
  }
  function stratOf(s) { return typeof s.strategy === 'function' ? s.strategy : STRAT[s.strategy] || STRAT.newest; }

  /* ---------- change tracking: every write to a registered key gets a time, every removal is remembered ---------- */
  Storage.prototype.setItem = function (k, v) {
    if (this === localStorage && !S.internal) {
      var s = sectionOf(String(k));
      if (s) {
        if (S.touched[k] && s.strategy === 'lesson') { try { var cur = JSON.parse(localStorage.getItem(k)), inc = JSON.parse(v); if (isObj(cur) && isObj(inc)) v = JSON.stringify(lessonVal(cur, inc, 0, 1)); } catch (e) {} delete S.touched[k]; }
        var oldV = null, newV = null; if (s.strategy === 'lesson') { try { oldV = JSON.parse(localStorage.getItem(k)); newV = JSON.parse(v); } catch (e) {} }
        var r = rawSet.call(this, k, v); if (newV) trackItems(k, oldV, newV); var m = get(KMETA, {}); m[k] = { u: Date.now() }; put(KMETA, m); soon(); return r;
      }
    }
    return rawSet.apply(this, arguments);
  };
  Storage.prototype.removeItem = function (k) {
    if (this === localStorage && !S.internal && sectionOf(String(k))) { var m = get(KMETA, {}); m[k] = { u: Date.now(), del: 1 }; put(KMETA, m); soon(); }
    return rawDel.apply(this, arguments);
  };

  /* ---------- Dropbox ---------- */
  function b64u(buf) { var b = new Uint8Array(buf), s = ''; for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function rnd(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return b64u(a); }
  /* Network. A page whose security policy allows Dropbox calls them directly. Every other page asks the site's service worker to
     make the call (the worker only talks to the two Dropbox API hosts), so lesson pages need no policy change. */
  function resp(status, hd, text) { return { status: status, ok: status >= 200 && status < 300, headers: { get: function (k) { return hd[k.toLowerCase()] || null; } }, text: function () { return Promise.resolve(text); }, json: function () { try { return Promise.resolve(JSON.parse(text)); } catch (e) { return Promise.reject(e); } } }; }
  function viaWorker(url, init) {
    return new Promise(function (res, rej) {
      var sw = navigator.serviceWorker && navigator.serviceWorker.controller;
      if (!sw) { rej(new Error('noworker')); return; }
      var ch = new MessageChannel(), t = setTimeout(function () { rej(new Error('Failed to fetch')); }, 25000);
      ch.port1.onmessage = function (e) { clearTimeout(t); var d = e.data || {}; if (!d.ok) rej(new Error(d.err === 'net' ? 'Failed to fetch' : 'noworker')); else res(resp(d.status, d.headers || {}, d.text || '')); };
      sw.postMessage({ t: 'gsync-fetch', url: url, headers: init.headers || {}, body: init.body }, [ch.port2]);
    });
  }
  function net(url, init) {
    init = init || {};
    if (!netOK()) return viaWorker(url, init);
    return fetch(url, { method: 'POST', headers: init.headers, body: init.body }).then(function (r) {
      return r.text().then(function (t) { return resp(r.status, { 'retry-after': r.headers.get('retry-after'), 'dropbox-api-result': r.headers.get('dropbox-api-result') }, t); });
    });
  }
  function form(p) { return { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(p).toString() }; }
  function tokenPost(p) { return net('https://api.dropboxapi.com/oauth2/token', form(p)).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }, function () { return { ok: false, j: {} }; }); }); }
  function signIn() {
    if (!ready()) return;
    var v = rnd(48), st = rnd(16);
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)).then(function (d) {
      put(KP, { v: v, st: st, t: Date.now() });
      var q = new URLSearchParams({ client_id: DBX_KEY, response_type: 'code', code_challenge: b64u(d), code_challenge_method: 'S256', redirect_uri: REDIR, token_access_type: 'offline', scope: 'files.metadata.read files.content.read files.content.write', state: st });
      location.href = 'https://www.dropbox.com/oauth2/authorize?' + q.toString();
    }).catch(function () { S.err = 'This browser cannot start the sign-in.'; emit('status'); });
  }
  function finishSignIn(p) {
    var pend = get(KP, null); drop(KP);
    try { history.replaceState(null, '', location.pathname + '#user'); } catch (e) {}
    if (p.get('error')) { S.err = 'Sign-in was cancelled.'; emit('status'); return Promise.resolve(); }
    if (!pend || pend.st !== p.get('state') || Date.now() - pend.t > 15 * 60000) { S.err = 'Sign-in expired. Please try again.'; emit('status'); return Promise.resolve(); }
    return tokenPost({ code: p.get('code'), grant_type: 'authorization_code', client_id: DBX_KEY, redirect_uri: REDIR, code_verifier: pend.v }).then(function (r) {
      if (!r.ok || !r.j.refresh_token) { S.err = 'Dropbox did not accept the sign-in. Please try again.'; emit('status'); return; }
      put(KD, { rt: r.j.refresh_token, at: r.j.access_token, exp: Date.now() + (r.j.expires_in || 14400) * 1000 });
      S.err = ''; S.msg = 'Signed in.'; return sync();
    }).catch(function () { S.err = 'offline'; emit('status'); });
  }
  function signOut() {
    var d = get(KD, null);
    if (d && d.at) { net('https://api.dropboxapi.com/2/auth/token/revoke', { headers: { Authorization: 'Bearer ' + d.at } }).catch(function () {}); }
    drop(KD); drop(KDS); S.err = ''; S.conflict = null; S.msg = 'Signed out. Your progress stays on this phone.'; emit('status');
  }
  function token(force) {
    var d = get(KD, null); if (!d) return Promise.reject(new Error('out'));
    if (!force && d.at && d.exp > Date.now() + 60000) return Promise.resolve(d.at);
    return tokenPost({ grant_type: 'refresh_token', refresh_token: d.rt, client_id: DBX_KEY }).then(function (r) {
      if (!r.ok) { if (r.j && r.j.error === 'invalid_grant') drop(KD); throw new Error('out'); }
      d.at = r.j.access_token; d.exp = Date.now() + (r.j.expires_in || 14400) * 1000; put(KD, d); return d.at;
    });
  }
  function dbx(url, args, body, retry) {
    return token(!!retry).then(function (t) {
      var hd = { Authorization: 'Bearer ' + t, 'Dropbox-API-Arg': JSON.stringify(args) };
      if (body != null) hd['Content-Type'] = 'application/octet-stream';
      return net(url, { headers: hd, body: body == null ? undefined : body });
    }).then(function (r) { if (r.status === 401 && !retry) return dbx(url, args, body, true); return r; });
  }
  function dl() {
    return dbx('https://content.dropboxapi.com/2/files/download', { path: FILE }).then(function (r) {
      if (r.status === 409) return { data: null, rev: '' };
      if (!r.ok) { if (r.status === 429 || r.status >= 500) backoff(r); throw new Error('http ' + r.status); }
      var rev = ''; try { rev = JSON.parse(r.headers.get('dropbox-api-result')).rev || ''; } catch (e) {}
      return r.text().then(function (t) { var d = null; try { d = JSON.parse(t); } catch (e) {} S.rev = rev; return { data: d, rev: rev }; });
    });
  }
  function up(m, rev) {
    var mode = rev ? { '.tag': 'update', update: rev } : { '.tag': 'add' };
    return dbx('https://content.dropboxapi.com/2/files/upload', { path: FILE, mode: mode, mute: true }, JSON.stringify(m)).then(function (r) {
      if (r.status === 409) { var e = new Error('conflict'); e.conflict = 1; throw e; }
      if (!r.ok) { if (r.status === 429 || r.status >= 500) backoff(r); throw new Error('http ' + r.status); }
      return r.json().then(function (j) { if (j && j.rev) S.rev = j.rev; }, function () {});
    });
  }

  /* ---------- real conflicts ----------
     Not a conflict: new items on one side, the same change on both, or different items. A real conflict: the same item (an exam
     notebook entry or review card, a lesson answer, a top-level item of another section) exists on both sides with different content,
     and both sides changed it after this device's last sync. Ticked lesson steps are never a conflict (they only add up). */
  function strip(x) { if (isObj(x)) { var c = {}; Object.keys(x).forEach(function (k) { if (k !== 'u') c[k] = x[k]; }); return c; } return x; }
  function flat(sec, M) {
    var o = {};
    Object.keys(M || {}).forEach(function (k) {
      var e = M[k]; if (!e || e.del || e.val == null) return; var u = e.u || 0, v = e.val;
      if (sec === 'exam') { if (k === EX.n || k === EX.r) Object.keys(v).forEach(function (id) { o[k + '|' + id] = { p: [k, '', id], v: v[id], u: v[id].u || v[id].t || 0 }; }); }
      else if (sec === 'lesson') { Object.keys(v.answers || {}).forEach(function (id) { o[k + '|a|' + id] = { p: [k, 'answers', id], v: v.answers[id], u: u }; }); }
      else if (isObj(v)) Object.keys(v).forEach(function (id) { o[k + '|' + id] = { p: [k, '', id], v: v[id], u: u }; });
      else o[k + '|'] = { p: [k, '', null], v: v, u: u };
    });
    return o;
  }
  function detect(L, R, last) {
    var out = [];
    sections.forEach(function (s) {
      var l = flat(s.id, L[s.id]), r = flat(s.id, (R[s.id] && R[s.id].keys) || {});
      Object.keys(l).forEach(function (k) { var a = l[k], b = r[k]; if (b && a.u > last && b.u > last && canon(strip(a.v)) !== canon(strip(b.v))) out.push({ sec: s.id, p: a.p, l: a, r: b }); });
    });
    return out;
  }
  function setPath(M, p, v, u) {
    var e = M[p[0]]; if (!e) return; var val = e.val;
    if (p[1]) { val = val || {}; (val[p[1]] = val[p[1]] || {})[p[2]] = v; }
    else if (p[2] === null) e.val = v; else { if (!isObj(val)) return; val[p[2]] = v; if (isObj(v) && u) v.u = u; }
    if (u) e.u = u;
    if (u && p[1] === 'answers') { e.it = e.it || {}; e.it['a:' + p[2]] = { u: u }; }
  }
  function recover(list) {
    var rec = get('german-sync.recover.v1', []), now = Date.now(); rec = rec.filter(function (x) { return now - x.t < 30 * 864e5; });
    list.forEach(function (c) { rec.push({ t: now, sec: c.sec, path: c.p, side: c.side, val: c.val }); });
    put('german-sync.recover.v1', rec.slice(-200));
  }

  /* ---------- the sync itself ---------- */
  function localMaps() {
    var meta = get(KMETA, {}), by = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i), s = sectionOf(k); if (!s) continue;
      var val; try { val = JSON.parse(localStorage.getItem(k)); } catch (e) { continue; }
      if (val == null) continue;
      var ent = { val: val, u: (meta[k] && meta[k].u) || 0 }; if (s.strategy === 'lesson') { var li = get(KIT, {})[k]; if (li) ent.it = li; } (by[s.id] = by[s.id] || {})[k] = ent;
    }
    Object.keys(meta).forEach(function (k) { var s = sectionOf(k); if (s && meta[k].del && localStorage.getItem(k) == null) (by[s.id] = by[s.id] || {})[k] = { del: 1, u: meta[k].u }; });
    return by;
  }
  function build(remote, loc, choice, confl) {
    var rs = (remote && remote.sections) || {}, out = {}, changed = false, meta = get(KMETA, {}), now = Date.now(), lost = [];
    Object.keys(rs).forEach(function (id) { out[id] = rs[id]; });
    sections.forEach(function (s) {
      var L = loc[s.id] || {}, R = (rs[s.id] && rs[s.id].keys) || {};
      var M = stratOf(s)(L, R), cut = now - 90 * 864e5;
      if (choice) confl.forEach(function (c) {
        if (c.sec !== s.id) return; var pick = choice === 'local' ? c.l : c.r, other = choice === 'local' ? c.r : c.l;
        lost.push({ sec: c.sec, p: c.p, side: choice === 'local' ? 'saved' : 'device', val: other.v });
        var v = JSON.parse(JSON.stringify(pick.v)); setPath(M, c.p, v, choice === 'local' ? now : 0);
      });
      Object.keys(M).forEach(function (k) {
        var e = M[k]; if (e.del && (e.u || 0) < cut) { delete M[k]; return; }
        var l = L[k];
        if (e.del) { if (localStorage.getItem(k) != null) { drop(k); changed = true; } }
        else if (!l || l.del || canon(l.val) !== canon(e.val)) { put(k, e.val); changed = true; if (s.strategy === 'lesson') S.touched[k] = 1; }
        meta[k] = e.del ? { u: e.u, del: 1 } : { u: e.u || 0 };
        if (s.strategy === 'lesson' && !e.del) { var its = get(KIT, {}); if (e.it) its[k] = e.it; else delete its[k]; put(KIT, its); }
      });
      out[s.id] = { keys: M };
    });
    if (lost.length) recover(lost);
    put(KMETA, meta);
    return { file: { v: SCHEMA, sections: out }, changed: changed };
  }
  function maxU(list, side) { var m = 0; list.forEach(function (c) { m = Math.max(m, c[side].u || 0); }); return m; }
  /* sync({resolve: 'local' | 'remote'}) answers a pending conflict question. */
  function sync(opts, n) {
    opts = opts || {};
    if (!signedIn()) return Promise.resolve();
    if (S.busy && opts.resolve) return new Promise(function (ok) { var w = setInterval(function () { if (!S.busy) { clearInterval(w); ok(sync(opts)); } }, 150); });
    if (S.busy) { S.again = true; return Promise.resolve(); }
    if (S.conflict && !opts.resolve) return Promise.resolve();
    S.busy = true; S.err = ''; emit('status');
    var changed = false, asked = false;
    return dl().then(function (r) {
      if (r.data && r.data.v > SCHEMA) throw new Error('newer');
      var loc = localMaps(), last = get(KDS, 0), rs = (r.data && r.data.sections) || {};
      var confl = detect(loc, rs, last);
      if (confl.length && !opts.resolve) {
        S.conflict = { items: confl.slice(0, 3).map(describe), n: confl.length, parts: summary(confl), localAt: maxU(confl, 'l'), savedAt: (r.data && r.data.at) || maxU(confl, 'r') };
        asked = true; return 0;
      }
      S.conflict = null;
      var b = build(r.data, loc, opts.resolve || null, confl); changed = b.changed;
      var same = r.data && canon(r.data.sections) === canon(b.file.sections);
      return same ? 0 : (b.file.at = Date.now(), up(b.file, r.rev));
    }).then(function () { if (!asked) { put(KDS, Date.now()); S.msg = ''; S.fails = 0; } }).catch(function (e) {
      if (e && e.conflict && (n || 0) < 2) { S.busy = false; return sync(opts, (n || 0) + 1); }
      var m = (e && e.message) || '', off = (typeof navigator !== 'undefined' && navigator.onLine === false) || /Failed to fetch|NetworkError|Load failed/i.test(m);
      S.err = m === 'out' ? 'out' : m === 'newer' ? 'The sync file is from a newer version of the site. Reload this page.' : m === 'noworker' ? 'nosw' : off ? 'offline' : 'Sync failed. Will retry.';
      if (S.err === 'out') S.msg = 'Signed out. Sign in again.';
    }).then(function () {
      S.busy = false; S.lastChanged = changed; emit('status'); if (changed) { emit('change'); try { window.dispatchEvent(new Event('germansync-change')); } catch (e) {} } if (asked) emit('conflict');
      if (S.again) { S.again = false; soon(); }
    });
  }
  function vtxt(v) {
    if (v == null) return '(empty)'; if (typeof v === 'string' || typeof v === 'number') return String(v).slice(0, 60);
    if (typeof v === 'object') { var t = v.q || v.w || v.word || v.text || v.a || v.v; if (t != null && typeof t !== 'object') return String(t).slice(0, 60); try { return JSON.stringify(strip(v)).slice(0, 60); } catch (e) { return '(changed)'; } }
    return String(v).slice(0, 60);
  }
  function describe(c) {
    var p = c.p || [], what = c.sec === 'lesson' ? 'Lesson answer' : c.sec === 'exam' ? 'Notebook or review' : c.sec === 'practice' ? 'Practice' : 'Item';
    var id = p[2] || p[1] || ''; if (c.sec === 'exam' && c.l && c.l.v && c.l.v.q) id = c.l.v.q;
    return { what: what + (id ? ' \u00b7 ' + String(id).slice(0, 40) : ''), lv: vtxt(c.l && c.l.v), rv: vtxt(c.r && c.r.v), lu: (c.l && c.l.u) || 0, ru: (c.r && c.r.u) || 0 };
  }
  function summary(c) {
    var n = { exam: 0, lesson: 0, other: 0 }; c.forEach(function (x) { n[n[x.sec] != null ? x.sec : 'other']++; });
    var p = []; if (n.exam) p.push(n.exam + ' exam item' + (n.exam > 1 ? 's' : '')); if (n.lesson) p.push(n.lesson + ' lesson answer' + (n.lesson > 1 ? 's' : '')); if (n.other) p.push(n.other + ' other item' + (n.other > 1 ? 's' : ''));
    return p.join(', ');
  }
  function autoPage() { return true; }
  function soon() { if (!signedIn() || !autoPage() || S.conflict) return; clearTimeout(S.timer); S.dirty = 1; emit('pending'); S.timer = setTimeout(function () { S.dirty = 0; autoSync(); }, Math.max(400, S.nextOk - Date.now())); }
  /* Moving between pages of the site: if the last sync was under 30 seconds ago, do not sync again at load (no call, no spinner).
     A reload, opening the site fresh or the installed app, an edit, and the sync button always sync. */
  function skipLoad() { try { var n = performance.getEntriesByType('navigation')[0]; if (n && n.type === 'reload') return false; return !!document.referrer && new URL(document.referrer).origin === location.origin && Date.now() - get(KDS, 0) < 30000; } catch (e) { return false; } }
  function autoSync() { if (Date.now() < S.nextOk) { clearTimeout(S.timer); S.timer = setTimeout(autoSync, S.nextOk - Date.now() + 50); return Promise.resolve(); } return sync(); }
  function leave() { if (S.dirty && signedIn() && !S.conflict) { S.dirty = 0; clearTimeout(S.timer); try { sync(); } catch (e) {} } }

  /* ---------- automatic check about every 30 seconds ----------
     While the page is open and visible: ask Dropbox only for the file's revision (a tiny call), download and merge only when it
     changed. Hidden tab or offline: nothing is sent. Rate limit or errors: wait longer (Retry-After honoured), then resume. */
  var POLL = 30000;
  function backoff(r) {
    S.fails++; var wait = Math.min(300000, POLL * Math.pow(2, Math.min(S.fails, 5)));
    var ra = r && r.headers && parseInt(r.headers.get('retry-after'), 10); if (ra > 0) wait = Math.max(wait, ra * 1000);
    S.nextOk = Date.now() + wait;
  }
  function checkMeta() {
    if (!signedIn() || !autoPage() || S.conflict || S.busy || document.visibilityState !== 'visible' || navigator.onLine === false || Date.now() < S.nextOk) return Promise.resolve();
    if (Date.now() - get(KDS, 0) < 15000) return Promise.resolve();
    emit('check');
    if (S.err && S.err !== 'out' && S.err !== 'nosw' && S.err !== 'offline') return sync();
    if (S.noMeta) { if (Date.now() - get(KDS, 0) < 30000) return Promise.resolve(); return sync(); }
    var tk = token(false);
    return tk.then(function (t) {
      return net('https://api.dropboxapi.com/2/files/get_metadata', { headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ path: FILE }) });
    }).then(function (r) {
      if (r.status === 429 || r.status >= 500) { backoff(r); return; }
      if (r.status === 401 || r.status === 403 || r.status === 400) { return r.text().then(function (tx) { if (/missing_scope/.test(tx)) S.noMeta = 1; else if (r.status === 401) token(true).catch(function () {}); }); }
      if (r.status === 409) { S.fails = 0; if (S.rev) { S.rev = ''; return sync(); } return; }
      if (!r.ok) { backoff(r); return; }
      S.fails = 0;
      return r.json().then(function (j) { if (j && j.rev && j.rev !== S.rev) return sync(); });
    }).catch(function () { backoff(null); });
  }
  function tick() { clearTimeout(S.pt); S.pt = setTimeout(function () { Promise.resolve(checkMeta()).then(tick, tick); }, POLL); }

  /* ---------- Home: user icon and settings view ---------- */
  function isHome() { return !!SELF && SELF.replace(/js\/sync\.js.*$/, '') === location.origin + location.pathname; }
  function fmt(t) { var d = new Date(t); try { return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return d.toISOString().slice(0, 16); } }
  function h(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  var CSS = 'html:root:root:root{--gs-cd:#e9e9e6;--gs-tx:#1f2022;--gs-ac:#0b625b;--gs-mu:#5f6165;--gs-bd:#d3d3cf;--gs-ok:#0b7a43;--gs-no:#b4310d;--gs-on:#fff}'
    + 'html.sn-dark:root:root:root{--gs-cd:#1f2022;--gs-tx:#ececea;--gs-ac:#5eead4;--gs-mu:#a3a5a9;--gs-bd:#3b3c40;--gs-ok:#4ade80;--gs-no:#fb923c;--gs-on:#0f1f1d}'
    + 'html:root:root:root .gsu-bar{display:flex;justify-content:flex-end;margin:0 0 4px}'
    + 'html:root:root:root button.gsu-btn{position:relative;width:48px;height:48px;border-radius:50%;border:1px solid var(--gs-bd);background:var(--gs-cd);color:var(--gs-tx);display:inline-grid;place-items:center;cursor:pointer;padding:0}'
    + 'html:root:root:root button.gsu-btn svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}'
    + 'html:root:root:root .gsu-ring{position:absolute;inset:-5px;border-radius:50%;border:3px solid transparent;pointer-events:none;opacity:0}html:root:root:root button.gsu-btn.syncing .gsu-ring{opacity:1;border-top-color:var(--gs-ac);border-right-color:var(--gs-ac);animation:gsuspin .85s linear infinite}'
    + '@keyframes gsuspin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){html:root:root:root button.gsu-btn.syncing .gsu-ring{animation:none;border-color:var(--gs-ac);opacity:.55}}'
    + 'html:root:root:root .gsu-dot{position:absolute;top:4px;right:4px;width:11px;height:11px;border-radius:50%;border:2px solid var(--gs-cd);background:var(--gs-mu)}html:root:root:root .gsu-dot.ok{background:var(--gs-ok)}html:root:root:root .gsu-dot.warn{background:var(--gs-no)}'
    + 'html:root:root:root .gsu-view{color:var(--gs-tx);line-height:1.5;grid-column:1/-1;flex:0 0 100%;width:100%}html:root:root:root .gsu-view[hidden],html:root:root:root .gsu-home[hidden]{display:none}'
    + 'html:root:root:root button.gsu-back{background:none;border:0;color:var(--gs-ac);font:inherit;font-weight:700;padding:10px 0;min-height:44px;cursor:pointer}'
    + 'html:root:root:root .gsu-view{width:100%;box-sizing:border-box}html:root:root:root .gsu-card{box-sizing:border-box;width:100%}html:root:root:root .gsu-view h2{font-size:24px;margin:4px 0 2px}html:root:root:root .gsu-sub{margin:0 0 12px;color:var(--gs-mu)}'
    + 'html:root:root:root .gsu-card{background:var(--gs-cd);border:1px solid var(--gs-bd);border-radius:14px;padding:12px 14px;margin:10px 0}'
    + 'html:root:root:root .gsu-t{font-size:12px;font-weight:800;color:var(--gs-mu);letter-spacing:.02em}'
    + 'html:root:root:root .gsu-s{margin:6px 0 2px;font-weight:700}html:root:root:root .gsu-s:before{content:"";display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:8px;background:var(--gs-mu)}html:root:root:root .gsu-s.ok:before{background:var(--gs-ok)}html:root:root:root .gsu-s.warn:before{background:var(--gs-no)}'
    + 'html:root:root:root .gsu-ar{margin:6px 0 0;color:var(--gs-mu);font-size:15px;line-height:1.6}html:root:root:root .gsu-n{margin:8px 0 0;color:var(--gs-mu);font-size:14px}'
    + 'html:root:root:root .gsu-row{display:flex;gap:10px;flex-wrap:wrap}html:root:root:root .gsu-row button{min-width:120px;white-space:nowrap}html:root:root:root .gsu-row button{flex:1;min-height:48px;margin-top:12px;border-radius:12px;border:2px solid var(--gs-ac);background:var(--gs-ac);color:var(--gs-on);font:inherit;font-weight:700;cursor:pointer}'
    + 'html:root:root:root .gsu-row button.o{background:none;color:var(--gs-ac)}html:root:root:root .gsu-row button.no{border-color:var(--gs-no);color:var(--gs-no)}html:root:root:root .gsu-row button:disabled{opacity:.55}';
  function mount() {
    if (!isHome()) return;
    var main = document.querySelector('#app main.lx'); if (!main || main.getAttribute('data-gsu')) return;
    main.setAttribute('data-gsu', '1');
    ensureStyle('gsu-css', CSS);
    var kids = []; for (var ki = 0; ki < main.children.length; ki++) kids.push(main.children[ki]);
    var bar = h('div', 'gsu-bar'), btn = h('button', 'gsu-btn'); btn.type = 'button'; btn.setAttribute('aria-label', 'User settings');
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>';
    var dot = h('span', 'gsu-dot'); btn.appendChild(dot); var ring = h('span', 'gsu-ring'); btn.appendChild(ring); var spinUntil = 0; bar.appendChild(btn);
    var view = h('div', 'gsu-view'); view.hidden = true;
    var back = h('button', 'gsu-back', '\u2190 Home'); back.type = 'button'; view.appendChild(back);
    view.appendChild(h('h2', '', 'Dropbox'));
    var card = h('div', 'gsu-card');
    var st1 = h('p', 'gsu-s'), ar = h('p', 'gsu-ar'); ar.setAttribute('dir', 'rtl'); var row = h('div', 'gsu-row'), note = h('p', 'gsu-n');
    card.appendChild(st1); card.appendChild(ar); card.appendChild(row); card.appendChild(note); view.appendChild(card);
    main.appendChild(view);
    function b(t, cls, fn) { var x = h('button', cls, t); x.type = 'button'; x.addEventListener('click', fn); row.appendChild(x); return x; }
    function paint() {
      var x = status(); row.textContent = '';
      var cls = (x.signedIn && !x.err) ? 'ok' : (x.err && x.err !== 'out' ? 'warn' : '');
      if (x.busy) { spinUntil = Date.now() + 700; btn.classList.add('syncing'); } else if (btn.classList.contains('syncing')) setTimeout(function () { if (!status().busy) btn.classList.remove('syncing'); }, Math.max(0, spinUntil - Date.now()));
      dot.className = 'gsu-dot ' + cls; st1.className = 'gsu-s ' + cls;
      if (!x.ready) { st1.textContent = 'Not available.'; ar.textContent = ''; return; }
      if (!x.signedIn) {
        st1.textContent = x.err === 'offline' ? 'Offline.' : (x.err && x.err !== 'out' ? x.err : (x.msg || 'Not signed in.'));
        ar.textContent = '';
        note.textContent = '';
        b('Sign in with Dropbox', '', signIn);
      } else {
        st1.textContent = x.conflict ? 'Choose a version.' : x.busy ? 'Syncing\u2026' : x.err === 'offline' ? 'Offline.' : (x.err && x.err !== 'out') ? x.err : (x.last ? 'Synced \u00b7 ' + fmt(x.last) : 'Signed in. Waiting for the first sync.');
        ar.textContent = '';
        note.textContent = '';
        if (x.conflict) b('Review', '', function () { showConflict(); });
        b('Sync now', 'o', function () { sync(); }).disabled = x.busy;
        b('Sign out', 'o no', function () { if (confirm('Sign out? Progress stays on this phone.')) signOut(); });
      }
    }
    function show(v) { view.hidden = !v; kids.forEach(function (k) { if (v) { if (k.getAttribute('data-gsd') == null) k.setAttribute('data-gsd', k.style.display || ''); k.style.display = 'none'; } else if (k.getAttribute('data-gsd') != null) { k.style.display = k.getAttribute('data-gsd'); k.removeAttribute('data-gsd'); } }); bar.hidden = v; if (v) { paint(); window.scrollTo(0, 0); } }
    btn.addEventListener('click', function () { try { history.pushState(null, '', location.pathname + location.search + '#user'); } catch (e) {} show(true); });
    back.addEventListener('click', function () { try { history.pushState(null, '', location.pathname + location.search); } catch (e) {} show(false); });
    window.addEventListener('hashchange', function () { show(location.hash === '#user'); });
    subs.push(function () { paint(); });
    paint(); show(location.hash === '#user');
  }


  /* ---------- on every page: sync icon next to Refresh, a short status note, and the one conflict question ---------- */
  var BASEURL = SELF ? SELF.replace(/js\/sync\.js.*$/, '') : '';
  var GCSS = CSS
    + 'html:root:root:root .hb.gsu-u{position:relative;overflow:visible;display:inline-grid;place-items:center;padding:0;gap:0;text-decoration:none}html:root:root:root .hb.gsu-u svg{display:block;margin:0;grid-area:1/1}@media (max-width:560px){html:root:root:root .hdr .hr{gap:2px}}html:root:root:root .gsu-u svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}html:root:root:root .gsu-u .gsu-ring{inset:0;border-radius:50%}html:root:root:root .gsu-u.syncing .gsu-ring{opacity:1;border-top-color:var(--gs-ac);border-right-color:var(--gs-ac);animation:gsuspin .85s linear infinite}html:root:root:root .gsu-udot{position:absolute;top:3px;right:3px;width:9px;height:9px;border-radius:50%;background:transparent}html:root:root:root .gsu-udot.warn{background:var(--gs-no)}'
    + '@media (prefers-reduced-motion:reduce){html:root:root:root .gsu-u.syncing .gsu-ring{animation:gsuspin 1.8s linear infinite}html:root:root:root .gsu-mt.syncing svg{animation:none}}'
    + 'html:root:root:root .gsu-mt.syncing svg{animation:gsuspin .85s linear infinite}'
    + 'html:root:root:root .gsu-toast{position:fixed;z-index:60;left:50%;bottom:22px;transform:translateX(-50%);width:max-content;max-width:92vw;white-space:nowrap;background:var(--gs-cd);color:var(--gs-tx);border:1px solid var(--gs-bd);border-radius:999px;padding:10px 16px;font-size:14px;font-weight:600;box-shadow:0 4px 18px rgba(0,0,0,.25);display:flex;gap:12px;align-items:center}'
    + 'html:root:root:root .gsu-toast[hidden]{display:none}html:root:root:root .gsu-toast button{background:none;border:0;color:var(--gs-ac);font:inherit;font-weight:800;padding:4px 2px;cursor:pointer}'
    + 'html:root:root:root .gsu-modal{position:fixed;z-index:80;inset:0;background:rgba(0,0,0,.5);display:grid;place-items:center;padding:16px}html:root:root:root .gsu-modal[hidden]{display:none}'
    + 'html:root:root:root .gsu-mbox{width:min(440px,100%);background:var(--gs-cd);color:var(--gs-tx);border:1px solid var(--gs-bd);border-radius:18px;padding:18px 16px;line-height:1.5}'
    + 'html:root:root:root .gsu-mbox h3{margin:0 0 6px;font-size:19px}html:root:root:root .gsu-two{display:flex;flex-direction:column;gap:8px;margin:12px 0}'
    + 'html:root:root:root .gsu-ver{border:1px solid var(--gs-bd);border-radius:12px;padding:8px 12px}html:root:root:root .gsu-ver b{display:block;margin-bottom:2px}html:root:root:root .gsu-vr{display:flex;flex-direction:column;font-size:15px;margin-top:6px;word-break:break-word}html:root:root:root .gsu-vr small{color:var(--gs-mu);font-size:12.5px}html:root:root:root .gsu-vr small.gsu-new{color:var(--gs-ac);font-weight:800}html:root:root:root .gsu-ver small{color:var(--gs-mu);font-size:13px}'
    + 'html:root:root:root .gsu-mbox .gsu-row button{margin-top:8px}html:root:root:root .gsu-mbox .gsu-row{flex-direction:column}';
  var G = null;
  function toast(msg, act, ms) {
    if (!G) return; G.toast.textContent = ''; G.toast.appendChild(h('span', '', msg));
    if (act) { var b = h('button', '', act.t); b.type = 'button'; b.addEventListener('click', act.f); G.toast.appendChild(b); }
    G.toast.hidden = false; clearTimeout(G.tt); if (ms) G.tt = setTimeout(function () { G.toast.hidden = true; }, ms);
  }
  function showConflict() {
    var c = S.conflict; if (!G) return;
    if (!c) { G.modal.hidden = true; return; }
    var box = G.mbox; box.textContent = '';
    box.appendChild(h('h3', '', 'Changed on two devices'));
    (c.items || []).forEach(function (it) {
      var card = h('div', 'gsu-ver'); card.appendChild(h('b', '', it.what));
      var nl = it.lu >= it.ru;
      var r1 = h('div', 'gsu-vr'); r1.appendChild(h('span', '', 'This device: ' + it.lv)); r1.appendChild(h('small', nl ? 'gsu-new' : '', (nl ? 'Newer \u00b7 ' : '') + (it.lu ? fmt(it.lu) : ''))); card.appendChild(r1);
      var r2 = h('div', 'gsu-vr'); r2.appendChild(h('span', '', 'Dropbox: ' + it.rv)); r2.appendChild(h('small', nl ? '' : 'gsu-new', (nl ? '' : 'Newer \u00b7 ') + (it.ru ? fmt(it.ru) : ''))); card.appendChild(r2);
      box.appendChild(card);
    });
    if (c.n > (c.items || []).length) box.appendChild(h('p', 'gsu-n', '+ ' + (c.n - c.items.length) + ' more'));
    var row = h('div', 'gsu-row');
    function bt(t, cls, ch) { var x = h('button', cls, t); x.type = 'button'; x.addEventListener('click', function () { G.modal.hidden = true; sync({ resolve: ch }); }); row.appendChild(x); }
    bt('Overwrite saved with this device', '', 'local'); bt('Keep the saved version', 'o', 'remote');
    box.appendChild(row);
    G.modal.hidden = false;
  }
  var syncNow = function () {};
  function paintAll() {
    if (ready()) ensureStyle('gsu-gcss', GCSS);
    var x = status(), on = x.busy || (G && G.spin > Date.now()), cls = (x.signedIn && !x.err && !x.conflict) ? 'ok' : (x.conflict || (x.err && x.err !== 'out')) ? 'warn' : '';
    var l = document.querySelectorAll('.gsu-u'); for (var i = 0; i < l.length; i++) { l[i].classList.toggle('syncing', !!on); var d = l[i].querySelector('.gsu-udot'); if (d) d.className = 'gsu-udot ' + cls; }
    l = document.querySelectorAll('.gsu-mt'); for (i = 0; i < l.length; i++) l[i].classList.toggle('syncing', !!on);
  }
  function placeIcon() {
    if (!G) return; var u = document.getElementById('upd-btn');
    if (u) { var r = u.getBoundingClientRect(); if (r.width) { G.btn.style.top = Math.round(r.top + r.height / 2 - 18) + 'px'; G.btn.style.left = Math.round(r.right + 8) + 'px'; } }
  }
  /* The page swap in sitenav.js marks head styles that the next page does not list as stale and removes them. Our styles are
     not in any page, so keep them: clear the stale mark, put them back if gone, and watch the head for the same thing later. */
  function ensureStyle(id, css) {
    var e = document.getElementById(id);
    if (e) { if (e.hasAttribute('data-stale')) e.removeAttribute('data-stale'); if (!e.isConnected && document.head) document.head.appendChild(e); return; }
    if (!document.head) return;
    var st = h('style'); st.id = id; st.textContent = css; document.head.appendChild(st);
  }
  var headObs = null;
  function keepStyles() {
    if (headObs || !window.MutationObserver || !document.head) return;
    headObs = new MutationObserver(function () {
      if (!ready()) return;
      var a = document.getElementById('gsu-gcss'); if (!a || a.hasAttribute('data-stale')) ensureStyle('gsu-gcss', GCSS);
      var b = document.getElementById('gsu-css'); if (b && b.hasAttribute('data-stale')) ensureStyle('gsu-css', CSS);
      if (G) { if (G.toast && !G.toast.isConnected) document.body.appendChild(G.toast); if (G.modal && !G.modal.isConnected) document.body.appendChild(G.modal); }
    });
    headObs.observe(document.head, { childList: true, attributes: true, subtree: true, attributeFilter: ['data-stale'] });
  }
  function mountGlobal() {
    if (!ready()) return;
    ensureStyle('gsu-gcss', GCSS); keepStyles();
    if (G) { if (G.toast && document.body && !G.toast.isConnected) document.body.appendChild(G.toast); if (G.modal && document.body && !G.modal.isConnected) document.body.appendChild(G.modal); return; }
    var btn = h('button', 'gsu-sync'); btn.type = 'button'; btn.setAttribute('aria-label', 'Sync my progress now');
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 0 0-14-5.3L4 9"/><path d="M4 4v5h5"/><path d="M4 12a8 8 0 0 0 14 5.3L20 15"/><path d="M20 20v-5h-5"/></svg>';
    btn.appendChild(h('span', 'gsu-ring'));
    var toastEl = h('div', 'gsu-toast'); toastEl.hidden = true; toastEl.setAttribute('role', 'status');
    var modal = h('div', 'gsu-modal'); modal.hidden = true; var mbox = h('div', 'gsu-mbox'); modal.appendChild(mbox);
    document.body.appendChild(toastEl); document.body.appendChild(modal);
    G = { btn: btn, toast: toastEl, modal: modal, mbox: mbox, tt: 0, was: false, spin: 0 };
    syncNow = function () {
      if (!signedIn()) { location.href = BASEURL + '#user'; return; }
      if (!netOK() && !(navigator.serviceWorker && navigator.serviceWorker.controller)) { try { sessionStorage.setItem('german-sync.ret', location.href); } catch (e) {} location.href = BASEURL + 'progress/?sync=1'; return; }
      G.was = true; sync().then(function () { var x = status(); if (x.conflict) return; if (x.err === 'offline') toast('Offline', null, 3000); else if (x.err && x.err !== 'out') toast(x.err === 'nosw' ? 'Open My progress' : x.err, null, 4000); else if (S.lastChanged && !autoPage()) toast('Updated', { t: 'Reload', f: function () { location.reload(); } }, 9000); else toast('Synced \u2713', null, 2200); });
    };
    subs.push(function (e) {
      var x = status();
      if (x.busy) G.spin = Date.now() + 1600; else if (e.type === 'pending') G.spin = Date.now() + 3200; else if (e.type === 'check') G.spin = Math.max(G.spin, Date.now() + 1600);
      paintAll(); if (!x.busy) setTimeout(paintAll, Math.max(0, G.spin - Date.now()) + 20);
      if (e.type === 'conflict') showConflict();
    });
    paintAll(); setTimeout(paintAll, 600);
  }

  function status() { return { conflict: S.conflict, ready: ready(), signedIn: signedIn(), busy: S.busy, err: S.err, msg: S.msg, last: get(KDS, 0) }; }
  window.GermanSync = {
    version: SCHEMA, register: register, signIn: signIn, signOut: signOut, syncNow: function () { return sync(); }, touch: soon,
    mount: function () { mount(); mountGlobal(); }, syncIcon: function () { syncNow(); }, paint: function () { paintAll(); }, firstPull: function (ms) {
      var again = S.fpDone; S.fpDone = 1;
      if (!signedIn() || (again ? Date.now() - get(KDS, 0) < 30000 : skipLoad())) return Promise.resolve(false);
      return new Promise(function (res) { var t = setTimeout(function () { res(false); }, ms || 2000); sync().then(function () { clearTimeout(t); res(!!S.lastChanged); }); });
    }, resolve: function (c) { return sync({ resolve: c }); }, conflict: function () { return S.conflict; }, status: status, on: function (f) { subs.push(f); }, strategies: STRAT
  };
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') leave(); });
  window.addEventListener('pagehide', leave);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && signedIn() && autoPage() && !S.conflict && Date.now() - get(KDS, 0) > 30000) autoSync(); });
  window.addEventListener('online', function () { if (signedIn() && autoPage()) autoSync(); });
  tick();
  var qs = new URLSearchParams(location.search);
  if (qs.get('state') && (qs.get('code') || qs.get('error')) && get(KP, null)) finishSignIn(qs); else if (signedIn() && !skipLoad()) setTimeout(function () { autoSync(); }, 600);
  function boot() { mount(); mountGlobal(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
