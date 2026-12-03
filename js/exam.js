/* Training and Final Exam. Reads the existing session data files (cards, sentences, quiz, practice) and builds
   questions in the browser. Nothing is copied. Results and mistakes are kept in this browser only (localStorage). */
(function () {
  'use strict';
  var ME = document.currentScript && document.currentScript.src;
  var app = document.getElementById('app');
  if (!app) return;
  var KH = 'german-exam.history.v1', KM = 'german-exam.mistakes.v1', PASS = 70;
  var LV = {
    a1: { code: 'A1', idx: 'data/a1-index.json' },
    a2: { code: 'A2', idx: 'data/a2-index.json' },
    b1: { code: 'B1', idx: 'data/b1-index.json' }
  };
  var TYPES = [
    ['word', 'Words'], ['listen', 'Listen'], ['order', 'Order'], ['mistake', 'Mistake'], ['choose', 'Choose'], ['translate', 'Translate']
  ];
  var TNAME = { word: 'Words', article: 'Words', listen: 'Listening', order: 'Sentence order', mistake: 'Find the mistake', choose: 'Choose the word', translate: 'Translate' };
  var TGROUP = { word: 'word', article: 'word', listen: 'listen', order: 'order', mistake: 'mistake', choose: 'choose', translate: 'translate' };
  var cache = {}, sessCache = {}, audio = null, run = null;

  /* ---------- helpers ---------- */
  function h(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function pick(a, n, not) { var r = [], s = shuffle(a); for (var i = 0; i < s.length && r.length < n; i++) { if (not.indexOf(s[i]) < 0 && r.indexOf(s[i]) < 0) r.push(s[i]); } return r; }
  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function rawSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function lsSet(k, v) { try { stamp(k, v); } catch (e) {} rawSet(k, v); if (k === 'german-exam.notebook.v1' || k === 'german-exam.review.v1' || k === 'german-exam.history.v1') { try { syncSoon(); } catch (e) {} } }
  function norm(s) { return String(s).replace(/[.!?,;:\u061f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase(); }
  function fj(url) { if (!cache[url]) cache[url] = fetch(url, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error(url); return r.json(); }); return cache[url]; }
  function stopAudio() { ptok++; if (audio) { try { audio.pause(); } catch (e) {} audio = null; } }
  var ptok = 0;
  function play(q) {
    stopAudio(); var my = ++ptok;
    try { if (window.__np && window.__np.cur) window.__np.cur.pause(); } catch (e) {}
    ensureBundles(q.files).then(function () {
      var src = window.AUDIO_DATA && window.AUDIO_DATA[q.audio];
      if (!src || my !== ptok) return;
      audio = new Audio(src); var p = audio.play(); if (p && p.catch) p.catch(function () {});
    });
  }
  window.addEventListener('pagehide', stopAudio);

  /* ---------- data ---------- */
  function sessionList(lv) {
    return fj(LV[lv].idx).then(function (d) {
      if (lv === 'a1') return d.lessons.map(function (x) { return { sid: String(x.n), code: 'A1-S' + pad2(x.n), route: 'a1/s' + pad2(x.n) + '/', file: 'data/session-' + x.n + '.json' }; });
      return d.sessions.map(function (x) {
        var code = x.code, m = /^Sessions (\d+)\+(\d+)/.exec(x.title || '');
        if (m) code += ' (' + m[1] + '+' + m[2] + ')';
        return { sid: x.sid, code: code, route: x.route, file: 'data/' + lv + '/session-' + x.sid + '.json' };
      });
    });
  }
  function loadSession(lv, s) {
    var k = lv + '|' + s.sid;
    var akid = lv + '__' + s.route.replace(/\/$/, '').split('/').pop();
    if (!sessCache[k]) sessCache[k] = Promise.all([fj(s.file), fj('data/audio-keys/' + akid + '.json').catch(function () { return null; })]).then(function (r) {
      var ak = { files: (r[1] && r[1].files) || [], keys: {} };
      ((r[1] && r[1].keys) || []).forEach(function (x) { ak.keys[x] = 1; });
      return { lv: lv, s: s, d: r[0], ak: ak };
    });
    return sessCache[k];
  }
  /* Clips ship as base64 script bundles per session (no raw mp3). Load a session's bundle once, only when a question needs it. */
  var bundles = {};
  function ensureBundles(files) {
    return Promise.all((files || []).map(function (f) {
      if (!bundles[f]) bundles[f] = new Promise(function (res) { var n = document.createElement('script'); n.src = f; n.async = false; n.onload = n.onerror = function () { res(); }; document.body.appendChild(n); });
      return bundles[f];
    }));
  }
  /* Build every possible question of one session, with stable ids. */
  function build(ses, levelCards, levelSents) {
    var d = ses.d, p = d.practice || {}, out = [], pre = ses.lv + '|' + ses.s.sid + '|';
    function au(a) { return a && ses.ak.keys[a] ? a : ''; }
    function add(type, i, o) { o.files = ses.ak.files;  o.id = pre + type + '|' + i; o.type = type; o.lv = ses.lv; o.sid = ses.s.sid; o.code = ses.s.code; o.route = ses.s.route; out.push(o); }
    var sameSents = (d.sentences || []).map(function (x) { return x.de; });
    var sameTr = (p.translate || []).map(function (x) { return x.de; });
    (d.cards || []).forEach(function (c, i) {
      if (!c.de || !c.ar) return;
      var wrong = pick(levelCards.map(function (x) { return x.ar; }), 3, [c.ar]);
      if (wrong.length >= 2) {
        var o = shuffle(wrong.concat([c.ar]));
        add('word', i, { card: { id: ses.lv + '|' + ses.s.sid + '|c|' + i, de: c.de, ar: c.ar, art: c.article || '', audio: au(c.audio) }, prompt: c.de, hint: 'What does it mean?', opts: o, ans: o.indexOf(c.ar), ar: c.ar, audio: au(c.audio), dir: 'ltr' });
      }
      if (/^(der|die|das)$/.test(c.article || '')) {
        add('article', i, { card: { id: ses.lv + '|' + ses.s.sid + '|c|' + i, de: c.de, ar: c.ar, art: c.article || '', audio: au(c.audio) }, prompt: c.de, hint: 'Which article?', opts: ['der', 'die', 'das'], ans: ['der', 'die', 'das'].indexOf(c.article), ar: c.ar, audio: au(c.audio), dir: 'ltr', correctText: c.article + ' ' + c.de });
      }
    });
    (d.sentences || []).forEach(function (s, i) {
      if (!s.de || !au(s.audio)) return;
      var wrong = pick(sameSents.concat(levelSents), 3, [s.de]);
      if (wrong.length < 2) return;
      var o = shuffle(wrong.concat([s.de]));
      add('listen', i, { prompt: '', hint: 'Listen, then choose the sentence you heard.', opts: o, ans: o.indexOf(s.de), ar: s.ar, audio: s.audio, dir: 'ltr' });
    });
    (p.build || []).forEach(function (b, i) {
      if (!b.tiles || !b.tiles.length || !b.answer) return;
      add('order', i, { prompt: b.ar || '', hint: 'Put the words in order.', tiles: shuffle(b.tiles), answer: b.answer, ar: b.ar || '', dir: 'ltr' });
    });
    (p.errors || []).forEach(function (e, i) {
      if (!e.options || e.options.length !== 2 || typeof e.answer !== 'number') return;
      var right = e.options[e.answer], o = shuffle(e.options);
      add('mistake', i, { prompt: '', hint: 'Which sentence is correct?', opts: o, ans: o.indexOf(right), why: e.why || '', ar: e.ar || '', dir: 'ltr' });
    });
    (d.quiz || []).forEach(function (q, i) {
      if (!q.options || typeof q.answer !== 'number' || !q.prompt) return;
      var right = q.options[q.answer], o = shuffle(q.options);
      add('choose', i, { prompt: q.prompt, hint: 'Choose the right word.', opts: o, ans: o.indexOf(right), why: q.why || '', ar: q.ar || '', dir: 'ltr' });
    });
    (p.translate || []).forEach(function (t, i) {
      if (!t.de || !t.ar) return;
      var wrong = pick(sameTr.concat(sameSents).concat(levelSents), 3, [t.de]);
      if (wrong.length < 2) return;
      var o = shuffle(wrong.concat([t.de]));
      add('translate', i, { prompt: t.ar, hint: 'Choose the correct German.', opts: o, ans: o.indexOf(t.de), audio: au(t.audio), pdir: 'rtl', dir: 'ltr' });
    });
    return out;
  }
  function levelPool(lv, sessions) {
    return Promise.all(sessions.map(function (s) { return loadSession(lv, s); })).then(function (all) {
      var cards = [], sents = [];
      all.forEach(function (x) { (x.d.cards || []).forEach(function (c) { if (c.ar) cards.push(c); }); (x.d.sentences || []).forEach(function (s) { if (s.de) sents.push(s.de); }); });
      var qs = [];
      all.forEach(function (x) { qs = qs.concat(build(x, cards, sents)); });
      return qs;
    });
  }
  /* Draw n questions: rotate over the chosen types, and inside a type spread evenly over sessions. */
  function draw(qs, n, types) {
    var by = {}, cnt = {};
    qs.forEach(function (q) { var g = TGROUP[q.type]; if (types.indexOf(g) < 0) return; (by[g] = by[g] || {}); (by[g][q.sid] = by[g][q.sid] || []).push(q); });
    Object.keys(by).forEach(function (g) { Object.keys(by[g]).forEach(function (s) { by[g][s] = shuffle(by[g][s]); }); });
    var order = shuffle(types.filter(function (t) { return by[t]; })), out = [], seen = {}, guard = 0;
    while (out.length < n && order.length && guard++ < 5000) {
      for (var i = 0; i < order.length && out.length < n; i++) {
        var g = order[i], sids = Object.keys(by[g]).filter(function (s) { return by[g][s].length; });
        if (!sids.length) { order.splice(i, 1); i--; continue; }
        var min = Math.min.apply(null, sids.map(function (s) { return cnt[s] || 0; }));
        var cand = shuffle(sids.filter(function (s) { return (cnt[s] || 0) === min; }));
        var sid = cand[0], q = by[g][sid].pop();
        if (seen[q.lv + q.sid + q.type + q.prompt + q.opts]) { i--; continue; }
        seen[q.lv + q.sid + q.type + q.prompt + q.opts] = 1;
        cnt[sid] = (cnt[sid] || 0) + 1; out.push(q);
      }
    }
    return out;
  }

  /* ---------- storage ---------- */
  function hist() { return lsGet(KH, []); }
  var KN = 'german-exam.notebook.v1', KR = 'german-exam.review.v1', KMG = 'german-exam.nbmig.v1', INT = [1, 3, 7];
  function dayStart(off) { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + off); return d.getTime(); }
  /* Notebook: every wrong answer, one entry per question id, kept until it is answered right. */
  function nb() {
    var n = lsGet(KN, {});
    if (!lsGet(KMG, 0)) {
      var m = lsGet(KM, {});
      Object.keys(m).forEach(function (lv) { (m[lv] || []).forEach(function (id) { if (!n[id]) { var p = id.split('|'); n[id] = { id: id, lv: p[0], sid: p[1], type: p[2], q: '', a: '', ar: '', code: '', route: '', n: 1, t: Date.now(), legacy: 1 }; } }); });
      lsSet(KN, n); lsSet(KMG, 1);
    }
    return n;
  }
  function mist() { var n = nb(), o = {}; Object.keys(n).forEach(function (id) { var x = n[id]; (o[x.lv] = o[x.lv] || []).push(id); }); return o; }
  function rv() { return lsGet(KR, {}); }
  function describe(q) {
    var t = q.type;
    if (t === 'order') return { q: q.ar || '', a: q.answer, ar: q.ar || '' };
    if (t === 'word') return { q: q.prompt, a: q.opts[q.ans], ar: '' };
    if (t === 'article') return { q: q.prompt, a: q.correctText || q.opts[q.ans], ar: q.ar || '' };
    if (t === 'listen') return { q: '\u25b6 Listening', a: q.opts[q.ans], ar: q.ar || '' };
    if (t === 'mistake') return { q: 'Which sentence is correct?', a: q.opts[q.ans], ar: q.ar || '' };
    return { q: q.prompt, a: q.opts[q.ans], ar: q.ar || '' };
  }
  function saveResult(r) {
    var n = nb(), R = rv(), now = Date.now();
    var hs = hist(); hs.unshift({ t: r.t, lv: r.lv, mode: r.mode, n: r.n, s: r.s, pct: r.pct, types: r.types }); lsSet(KH, hs.slice(0, 60));
    r.items.forEach(function (it) {
      var q = it.q, id = q.id;
      if (it.ok) { delete n[id]; return; }
      var d = describe(q), old = n[id];
      n[id] = { id: id, lv: q.lv, sid: q.sid, code: q.code, route: q.route, type: q.type, q: d.q, a: d.a, ar: d.ar, n: (old && old.n || 0) + 1, t: now };
      if (q.card) {
        var c = q.card, o = R[c.id];
        R[c.id] = { id: c.id, lv: q.lv, sid: q.sid, code: q.code, route: q.route, de: c.de, ar: c.ar, art: c.art, audio: c.audio, box: 0, due: dayStart(1), miss: (o && o.miss || 0) + 1, t: now };
      }
    });
    lsSet(KN, n); lsSet(KR, R);
  }
  /* ---------- sync (optional, see js/sync.js) ----------
     The sync layer lives in js/sync.js and works on every page. Here: stamp each changed entry and remember removals, so another
     device can tell "deleted" from "never had it", and show the sign-in / status panel. */
  var KT = 'german-exam.tomb.v1', KHC = 'german-exam.histclr.v1';
  var SYNC_SRC = (ME && ME.replace(/exam\.js.*$/, 'sync.js')) || 'js/sync.js';
  var sy = { onHub: false };
  function syncSoon() {}
  function GS(fn) {
    if (window.GermanSync) return fn(window.GermanSync);
    var s = document.createElement('script'); s.src = SYNC_SRC; s.onload = function () { if (window.GermanSync) fn(window.GermanSync); }; document.head.appendChild(s);
  }
  function sig(x) { var c = {}; Object.keys(x).forEach(function (k) { if (k !== 'u') c[k] = x[k]; }); return JSON.stringify(c); }
  function stamp(k, v) {
    if (k !== KN && k !== KR) return;
    var o = lsGet(k, {}), tb = lsGet(KT, {}), now = Date.now(), pre = k === KN ? 'n:' : 'r:';
    Object.keys(o).forEach(function (id) { if (!v[id]) tb[pre + id] = now; });
    Object.keys(v).forEach(function (id) { var a = o[id]; if (!a || sig(a) !== sig(v[id])) v[id].u = now; });
    rawSet(KT, tb);
  }
  function fmtDate(t) {
    var d = new Date(t); try { return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return d.toISOString().slice(0, 16); }
  }
  function modeName(x) { if (x.mode === 'mist') return 'Mistakes' + (LV[x.lv] ? ' ' + LV[x.lv].code : ' notebook'); return x.lv === 'final' ? 'Final Exam' : 'Training ' + LV[x.lv].code; }

  /* ---------- views ---------- */
  function clear() { sy.onHub = false; app.textContent = ''; var m = h('main', 'ex'); app.appendChild(m); return m; }
  function card(href, badge, title, sub, strong) {
    var a = h('a', 'ex-card' + (strong ? ' ex-strong' : '')); a.href = href;
    a.appendChild(h('span', 'ex-badge', badge));
    var t = h('span', 'ex-ct'); t.appendChild(h('b', '', title)); var s = h('small', '', sub); t.appendChild(s); a.appendChild(t);
    a.appendChild(h('span', 'ex-go', '\u2192'));
    return { a: a, sub: s };
  }
  function lastOf(lv) { var hs = hist(); for (var i = 0; i < hs.length; i++) if (hs[i].lv === lv) return hs[i]; return null; }
  function lastText(lv, base) { var l = lastOf(lv); return l ? base + ' \u00b7 last: ' + l.pct + '% (' + l.s + '/' + l.n + ') \u00b7 ' + fmtDate(l.t) : base; }

  function viewHub() {
    stopAudio(); run = null;
    var m = clear();
    m.appendChild(h('h2', 'ex-h', 'Training & Exam'));
    m.appendChild(h('p', 'ex-p', 'Questions come from the exercises in your own sessions.'));
    var cs = {};
    ['a1', 'a2', 'b1'].forEach(function (lv) {
      var c = card('learning/deutsch/exam/?l=' + lv, LV[lv].code, 'Training ' + LV[lv].code, lastText(lv, '\u2026'));
      cs[lv] = c; m.appendChild(c.a);
      sessionList(lv).then(function (ss) { c.sub.textContent = lastText(lv, ss.length + ' sessions'); }).catch(function () { c.sub.textContent = lastText(lv, 'Training'); });
    });
    m.appendChild(card('learning/deutsch/exam/?l=final', '\ud83c\udfc1', 'Final Exam', lastText('final', 'A1 + A2 + B1 \u00b7 60 mixed questions'), true).a);
    var rc = card('learning/deutsch/exam/?l=review', '\u21bb', 'Review cards', reviewSub(), false); m.appendChild(rc.a);
    var nc = card('learning/deutsch/exam/?l=notebook', '\u2717', 'Mistakes notebook', notebookSub(), false); m.appendChild(nc.a);
    var hs = hist();
    sy.onHub = true;
    m.appendChild(h('h3', 'ex-h3', 'My attempts'));
    if (!hs.length) m.appendChild(h('p', 'ex-p', 'No attempts yet. Your results stay on this phone.'));
    else {
      var box = h('div', 'ex-hist');
      hs.slice(0, 15).forEach(function (x) {
        var r = h('div', 'ex-hr');
        var l = h('span', 'ex-hl'); l.appendChild(h('b', '', modeName(x))); l.appendChild(h('small', '', fmtDate(x.t)));
        r.appendChild(l); r.appendChild(h('span', 'ex-hs', x.s + '/' + x.n));
        r.appendChild(h('span', 'ex-hp ' + (x.pct >= PASS ? 'ex-ok' : 'ex-no'), x.pct + '%'));
        box.appendChild(r);
      });
      m.appendChild(box);
      var cl = h('button', 'ex-link', 'Clear history'); cl.type = 'button';
      cl.addEventListener('click', function () { if (confirm('Delete the list of attempts? Your mistakes notebook and review cards stay.')) { rawSet(KHC, Date.now()); try { localStorage.removeItem(KH); } catch (e) {} syncSoon(); viewHub(); } });
      m.appendChild(cl);
    }
  }

  function backLink(m) { var a = h('a', 'ex-back', '\u2190 Training & Exam'); a.href = 'learning/deutsch/exam/'; m.appendChild(a); }

  function viewSetup(lv) {
    stopAudio(); run = null;
    var m = clear(); backLink(m);
    var final = lv === 'final';
    m.appendChild(h('h2', 'ex-h', final ? 'Final Exam' : 'Training ' + LV[lv].code));
    var st = { n: final ? 60 : 30, part: 0, types: TYPES.map(function (t) { return t[0]; }) };
    var info = h('p', 'ex-p', 'Loading sessions\u2026'); m.appendChild(info);
    var body = h('div', ''); m.appendChild(body);
    var levels = final ? ['a1', 'a2', 'b1'] : [lv];
    Promise.all(levels.map(sessionList)).then(function (lists) {
      var sessions = lists[0], parts = [];
      if (!final) {
        info.textContent = sessions.length + ' sessions. Questions are mixed from the sessions you choose.';
        var k = Math.ceil(sessions.length / 3);
        parts.push({ label: 'All ' + sessions.length, ss: sessions });
        for (var i = 0; i < sessions.length; i += k) { var ch = sessions.slice(i, i + k); parts.push({ label: ch[0].code.replace(/^\w\d-/, '') + '\u2013' + ch[ch.length - 1].code.replace(/^\w\d-/, '').replace(/ \(.*/, ''), ss: ch }); }
      } else info.textContent = '60 mixed questions, 20 from each level (A1, A2, B1). Pass mark ' + PASS + '%. No timer.';
      if (!final) {
        body.appendChild(h('h3', 'ex-h3', 'How many questions'));
        var r1 = h('div', 'ex-chips'); body.appendChild(r1);
        [10, 30, 60].forEach(function (n) {
          var b = h('button', 'ex-chip' + (st.n === n ? ' on' : ''), String(n)); b.type = 'button';
          b.addEventListener('click', function () { st.n = n; [].forEach.call(r1.children, function (x) { x.classList.toggle('on', x === b); }); });
          r1.appendChild(b);
        });
        body.appendChild(h('h3', 'ex-h3', 'Which sessions'));
        var r2 = h('div', 'ex-chips'); body.appendChild(r2);
        parts.forEach(function (p, i) {
          var b = h('button', 'ex-chip' + (i === 0 ? ' on' : ''), p.label); b.type = 'button';
          b.addEventListener('click', function () { st.part = i; [].forEach.call(r2.children, function (x) { x.classList.toggle('on', x === b); }); });
          r2.appendChild(b);
        });
        body.appendChild(h('h3', 'ex-h3', 'Question types'));
        var r3 = h('div', 'ex-chips'); body.appendChild(r3);
        TYPES.forEach(function (t) {
          var b = h('button', 'ex-chip on', t[1]); b.type = 'button';
          b.addEventListener('click', function () {
            var i = st.types.indexOf(t[0]);
            if (i >= 0) { if (st.types.length === 1) return; st.types.splice(i, 1); b.classList.remove('on'); } else { st.types.push(t[0]); b.classList.add('on'); }
          });
          r3.appendChild(b);
        });
      }
      var msg = h('p', 'ex-p ex-err'); msg.hidden = true;
      var go = h('button', 'ex-btn', 'Start'); go.type = 'button';
      go.addEventListener('click', function () {
        go.disabled = true; go.textContent = 'Loading\u2026'; msg.hidden = true;
        var job;
        if (final) {
          job = Promise.all(['a1', 'a2', 'b1'].map(function (l, i) { return levelPool(l, lists[i]).then(function (qs) { return draw(qs, 20, ['word', 'listen', 'order', 'mistake', 'choose', 'translate']); }); }))
            .then(function (a) { return shuffle([].concat.apply([], a)); });
        } else {
          job = levelPool(lv, parts[st.part].ss).then(function (qs) { return draw(qs, st.n, st.types); });
        }
        job.then(function (qs) {
          if (!qs.length) throw new Error('empty');
          start({ lv: lv, mode: final ? 'final' : 'train', qs: qs });
        }).catch(function () { go.disabled = false; go.textContent = 'Start'; msg.textContent = 'Could not load the questions. Check the connection and try again.'; msg.hidden = false; });
      });
      body.appendChild(go); body.appendChild(msg);
      if (!final) {
        var mm = (mist()[lv] || []);
        if (mm.length) {
          var rb = h('button', 'ex-btn ex-btn-o', 'Redo my mistakes (' + mm.length + ')'); rb.type = 'button';
          rb.addEventListener('click', function () { redo(lv, mm.slice(), rb, msg); });
          body.appendChild(rb);
        }
      }
      var l = lastOf(lv);
      if (l) body.appendChild(h('p', 'ex-p ex-mu', 'Last attempt: ' + l.pct + '% (' + l.s + '/' + l.n + ') on ' + fmtDate(l.t)));
      if (lv === 'a1') { var ea = h('a', 'ex-link', 'Exam practice: form and speaking (A1)'); ea.href = 'a1/s28/exam/'; body.appendChild(ea); }
    }).catch(function () { info.textContent = 'Could not load the session list. Check the connection and try again.'; });
  }

  /* redo stored mistakes of a level (ids are lv|sid|type|index) */
  function redo(lv, ids, btn, msg) {
    var old = btn.textContent; btn.disabled = true; btn.textContent = 'Loading\u2026';
    sessionList(lv).then(function (ss) {
      return levelPool(lv, ss).then(function (qs) {
        var set = {}; ids.forEach(function (i) { set[i] = 1; });
        var qq = qs.filter(function (q) { return set[q.id]; });
        if (!qq.length) throw new Error('none');
        start({ lv: lv, mode: 'mist', qs: shuffle(qq).slice(0, 60) });
      });
    }).catch(function () { btn.disabled = false; btn.textContent = old; msg.textContent = 'Could not load your mistakes. Try again.'; msg.hidden = false; });
  }

  function start(cfg) {
    run = { cfg: cfg, i: 0, items: [], done: false };
    viewQ();
  }

  function viewQ() {
    stopAudio();
    var q = run.cfg.qs[run.i], n = run.cfg.qs.length, m = clear();
    var top = h('div', 'ex-top');
    top.appendChild(h('span', 'ex-tl', 'Question ' + (run.i + 1) + ' of ' + n));
    top.appendChild(h('span', 'ex-tr', q.code));
    m.appendChild(top);
    var bar = h('div', 'ex-bar'); var bi = h('i'); bi.style.width = Math.round(run.i / n * 100) + '%'; bar.appendChild(bi); m.appendChild(bar);
    var box = h('div', 'ex-q');
    box.appendChild(h('div', 'ex-tag', TNAME[q.type].toUpperCase() + ' \u00b7 ' + q.hint));
    if (q.audio) {
      var pb = h('button', 'ex-play', '\u25b6  Play'); pb.type = 'button';
      pb.addEventListener('click', function () { play(q); });
      if (q.type === 'listen') box.appendChild(pb);
    }
    if (q.prompt) { var p = h('p', 'ex-prompt', q.prompt); p.setAttribute('dir', q.pdir || 'ltr'); box.appendChild(p); }
    var fb = h('div', 'ex-fb'); fb.hidden = true;
    var next = h('button', 'ex-btn', run.i + 1 < n ? 'Next' : 'See result'); next.type = 'button'; next.hidden = true;
    next.addEventListener('click', function () { if (run.i + 1 < n) { run.i++; viewQ(); } else finish(); });
    function reveal(ok, correct, extra) {
      run.items.push({ q: q, ok: ok });
      fb.hidden = false; fb.className = 'ex-fb ' + (ok ? 'ok' : 'no');
      fb.appendChild(h('b', '', ok ? '\u2713 Correct' : '\u2717 Not quite'));
      if (!ok && correct) { var c = h('p', 'ex-corr', correct); c.setAttribute('dir', 'ltr'); fb.appendChild(c); }
      if (q.why) { var w = h('p', 'ex-why', q.why); w.setAttribute('dir', 'rtl'); fb.appendChild(w); }
      if (q.ar && q.type !== 'translate' && q.type !== 'word') { var a = h('p', 'ex-ar', q.ar); a.setAttribute('dir', 'rtl'); fb.appendChild(a); }
      if (q.audio && q.type !== 'listen') { var pb2 = h('button', 'ex-play ex-play-s', '\u25b6  Listen'); pb2.type = 'button'; pb2.addEventListener('click', function () { play(q); }); fb.appendChild(pb2); }
      if (q.type === 'listen') { var pb3 = h('button', 'ex-play ex-play-s', '\u25b6  Listen again'); pb3.type = 'button'; pb3.addEventListener('click', function () { play(q); }); fb.appendChild(pb3); }
      next.hidden = false;
    }
    if (q.type === 'order') {
      var slot = h('div', 'ex-slot'), pool = h('div', 'ex-tiles'), chosen = [], btns = [];
      slot.appendChild(h('span', 'ex-ph', 'Tap the words in order'));
      var chk = h('button', 'ex-btn', 'Check'); chk.type = 'button'; chk.disabled = true;
      function paint() {
        slot.textContent = '';
        if (!chosen.length) slot.appendChild(h('span', 'ex-ph', 'Tap the words in order'));
        chosen.forEach(function (ix) { var b = h('button', 'ex-tile', q.tiles[ix]); b.type = 'button'; b.addEventListener('click', function () { if (q.locked) return; chosen.splice(chosen.indexOf(ix), 1); paint(); }); slot.appendChild(b); });
        btns.forEach(function (b, ix) { b.hidden = chosen.indexOf(ix) >= 0; });
        chk.disabled = chosen.length !== q.tiles.length;
      }
      q.tiles.forEach(function (t, ix) { var b = h('button', 'ex-tile', t); b.type = 'button'; b.addEventListener('click', function () { if (q.locked) return; chosen.push(ix); paint(); }); btns.push(b); pool.appendChild(b); });
      chk.addEventListener('click', function () {
        q.locked = true; chk.hidden = true;
        var got = chosen.map(function (ix) { return q.tiles[ix]; }).join(' '), ok = norm(got) === norm(q.answer);
        slot.classList.add(ok ? 'ok' : 'no'); btns.forEach(function (b) { b.disabled = true; });
        reveal(ok, q.answer);
      });
      box.appendChild(slot); box.appendChild(pool); m.appendChild(box); m.appendChild(chk);
      paint();
    } else {
      var opts = h('div', 'ex-opts'), bs = [];
      q.opts.forEach(function (o, ix) {
        var b = h('button', 'ex-opt', o); b.type = 'button';
        if (q.type === 'word') b.setAttribute('dir', 'rtl'); else b.setAttribute('dir', 'ltr');
        b.addEventListener('click', function () {
          if (q.locked) return; q.locked = true;
          var ok = ix === q.ans; bs.forEach(function (x, j) { x.disabled = true; if (j === q.ans) x.classList.add('ok'); else if (j === ix) x.classList.add('no'); });
          reveal(ok, q.correctText || q.opts[q.ans]);
        });
        bs.push(b); opts.appendChild(b);
      });
      box.appendChild(opts); m.appendChild(box);
    }
    m.appendChild(fb); m.appendChild(next);
    var nq = run.cfg.qs[run.i + 1]; if (nq && nq.audio) ensureBundles(nq.files);
    if (q.type === 'listen') setTimeout(function () { if (run && run.cfg.qs[run.i] === q && !q.locked) play(q); }, 150);
  }

  function finish() {
    stopAudio();
    var items = run.items, n = items.length, s = items.filter(function (x) { return x.ok; }).length, pct = Math.round(s / n * 100);
    var types = {}, sess = {};
    items.forEach(function (x) {
      var g = TGROUP[x.q.type]; types[g] = types[g] || [0, 0]; types[g][1]++; if (x.ok) types[g][0]++;
      if (!x.ok) { var k = x.q.code; sess[k] = sess[k] || { c: 0, route: x.q.route }; sess[k].c++; }
    });
    var res = { t: Date.now(), lv: run.cfg.lv, mode: run.cfg.mode, n: n, s: s, pct: pct, types: types, items: items };
    saveResult({ t: res.t, lv: res.lv, mode: res.mode, n: n, s: s, pct: pct, types: types, items: items });
    var m = clear(), pass = pct >= PASS;
    m.appendChild(h('h2', 'ex-h ex-c', modeName(res)));
    var ring = h('div', 'ex-ring'); ring.style.background = 'conic-gradient(var(--ex-ac) 0 ' + pct + '%,var(--ex-bd) 0)';
    ring.appendChild(h('span', '', pct + '%')); m.appendChild(ring);
    m.appendChild(h('p', 'ex-p ex-c', s + ' of ' + n + ' correct \u00b7 ' + (pass ? (res.lv === 'final' ? 'Passed' : 'Good work') : 'Not passed yet (pass mark ' + PASS + '%)')));
    var tb = h('div', 'ex-q');
    TYPES.forEach(function (t) {
      var v = types[t[0]]; if (!v) return;
      var r = h('div', 'ex-tr2'); r.appendChild(h('span', '', t[1])); r.appendChild(h('b', v[0] === v[1] ? 'ex-ok' : (v[0] / v[1] < 0.6 ? 'ex-no' : ''), v[0] + '/' + v[1])); tb.appendChild(r);
    });
    m.appendChild(tb);
    var ks = Object.keys(sess).sort(function (a, b) { return sess[b].c - sess[a].c; }).slice(0, 4);
    if (ks.length) {
      var rv = h('div', 'ex-q'); rv.appendChild(h('b', '', 'Review these sessions'));
      ks.forEach(function (k) { var a = h('a', 'ex-rl', k + ' \u00b7 ' + sess[k].c + ' mistake' + (sess[k].c > 1 ? 's' : '')); a.href = sess[k].route; rv.appendChild(a); });
      m.appendChild(rv);
    }
    var wrong = items.filter(function (x) { return !x.ok; });
    if (wrong.length) {
      var rb = h('button', 'ex-btn', 'Redo these mistakes (' + wrong.length + ')'); rb.type = 'button';
      rb.addEventListener('click', function () {
        var qs = wrong.map(function (x) { var q = x.q; q.locked = false; if (q.tiles) q.tiles = shuffle(q.tiles); return q; });
        start({ lv: res.lv, mode: 'mist', qs: shuffle(qs) });
      });
      m.appendChild(rb);
    }
    var again = h('a', 'ex-btn ex-btn-o', 'Back to Training & Exam'); again.href = 'learning/deutsch/exam/'; m.appendChild(again);
  }


  /* ---------- review cards (1 day, 3 days, 1 week) ---------- */
  function relDay(t) {
    var d = Math.round((t - dayStart(0)) / 86400000);
    if (d <= 0) return 'today'; if (d === 1) return 'tomorrow'; if (d < 7) return 'in ' + d + ' days'; if (d === 7) return 'in 1 week';
    return fmtDate(t).replace(/ \d\d:\d\d$/, '');
  }
  function reviewStats() {
    var R = rv(), now = Date.now(), all = Object.keys(R).map(function (k) { return R[k]; });
    var learn = all.filter(function (c) { return c.box < 3; }), due = learn.filter(function (c) { return c.due <= now; });
    var next = learn.filter(function (c) { return c.due > now; }).sort(function (a, b) { return a.due - b.due; })[0];
    return { all: all, learn: learn, due: due, stuck: all.length - learn.length, next: next ? next.due : 0 };
  }
  function reviewSub() {
    var r = reviewStats();
    if (!r.all.length) return 'Words you miss come back here';
    if (r.due.length) return r.due.length + ' due today \u00b7 ' + r.learn.length + ' learning \u00b7 ' + r.stuck + ' stuck';
    return 'Nothing due today' + (r.next ? ' \u00b7 next ' + relDay(r.next) : '') + ' \u00b7 ' + r.stuck + ' stuck';
  }
  function notebookSub() { var k = Object.keys(nb()).length; return k ? k + ' mistake' + (k > 1 ? 's' : '') + ' to redo' : 'Every wrong answer lands here'; }
  function arLine(m, t) { var p = h('p', 'ex-p ex-arl', t); p.setAttribute('dir', 'rtl'); m.appendChild(p); }

  function viewReview() {
    stopAudio(); run = null;
    var m = clear(); backLink(m);
    m.appendChild(h('h2', 'ex-h', 'Review cards'));
    arLine(m, 'الكلمات اللي غلطت فيها بترجع لك بعد يوم، وبعدها بعد 3 أيام، وبعدها بعد أسبوع، لحد ما تثبت.');
    var r = reviewStats();
    var st = h('div', 'ex-stats');
    [['Due today', r.due.length], ['Learning', r.learn.length], ['Stuck', r.stuck]].forEach(function (x) { var d = h('div', 'ex-stat'); d.appendChild(h('b', '', String(x[1]))); d.appendChild(h('small', '', x[0])); st.appendChild(d); });
    m.appendChild(st);
    if (!r.all.length) { m.appendChild(h('p', 'ex-p', 'No cards yet. A word you get wrong in Training or the Final Exam becomes a card.')); arLine(m, 'أي كلمة تغلط فيها في التدريب أو الامتحان هتتحول لكارت هنا.'); return; }
    if (r.due.length) {
      var go = h('button', 'ex-btn', 'Start (' + Math.min(r.due.length, 20) + ' cards)'); go.type = 'button';
      go.addEventListener('click', function () { reviewRun(shuffle(r.due).slice(0, 20)); });
      m.appendChild(go);
      if (r.due.length > 20) m.appendChild(h('p', 'ex-p ex-mu', r.due.length - 20 + ' more are waiting for the next round.'));
    } else {
      m.appendChild(h('p', 'ex-p', 'Nothing due today.' + (r.next ? ' Next cards ' + relDay(r.next) + '.' : '')));
      arLine(m, 'خلصت كروت النهاردة. هترجع لك الكلمات في معادها.');
    }
    var up = r.learn.filter(function (c) { return c.due > Date.now(); }).sort(function (a, b) { return a.due - b.due; }).slice(0, 8);
    if (up.length) {
      m.appendChild(h('h3', 'ex-h3', 'Coming up'));
      var box = h('div', 'ex-hist');
      up.forEach(function (c) { var row = h('div', 'ex-hr'); var l = h('span', 'ex-hl'); l.appendChild(artBadge(c.art)); l.appendChild(h('b', 'ex-de', c.de)); row.appendChild(l); row.appendChild(h('span', 'ex-hs', relDay(c.due))); box.appendChild(row); });
      m.appendChild(box);
    }
  }
  function artBadge(a) { var s = h('span', /^(der|die|das)$/.test(a) ? 'art art-' + a : 'ex-noart', /^(der|die|das)$/.test(a) ? a : ''); s.setAttribute('dir', 'ltr'); return s; }
  function cardAudio(c) {
    if (!c.audio) return;
    sessionList(c.lv).then(function (ss) {
      var s = ss.filter(function (x) { return x.sid === c.sid; })[0]; if (!s) return;
      return loadSession(c.lv, s).then(function (ses) { play({ files: ses.ak.files, audio: c.audio }); });
    }).catch(function () {});
  }
  function reviewRun(cards) {
    var rs = { cards: cards, i: 0, ok: 0, miss: 0, total: cards.length };
    function show() {
      stopAudio();
      if (rs.i >= rs.cards.length) return done();
      var c = rs.cards[rs.i], m = clear();
      var top = h('div', 'ex-top'); top.appendChild(h('span', 'ex-tl', 'Card ' + Math.min(rs.i + 1, rs.total) + ' of ' + rs.total)); top.appendChild(h('span', 'ex-tr', c.code)); m.appendChild(top);
      var bar = h('div', 'ex-bar'); var bi = h('i'); bi.style.width = Math.round(rs.i / rs.cards.length * 100) + '%'; bar.appendChild(bi); m.appendChild(bar);
      var box = h('div', 'ex-q ex-cardbox');
      box.appendChild(h('div', 'ex-tag', 'REVIEW \u00b7 You missed this word. Do you remember it?'));
      var w = h('div', 'ex-word'); w.appendChild(artBadge(c.art)); var de = h('span', 'ex-wde', c.de); de.setAttribute('dir', 'ltr'); w.appendChild(de); box.appendChild(w);
      if (c.audio) { var pb = h('button', 'ex-play', '\u25b6  Play'); pb.type = 'button'; pb.addEventListener('click', function () { cardAudio(c); }); box.appendChild(pb); }
      var ans = h('div', 'ex-ans'); ans.hidden = true; var a = h('p', 'ex-prompt', c.ar); a.setAttribute('dir', 'rtl'); ans.appendChild(a); box.appendChild(ans);
      m.appendChild(box);
      var showB = h('button', 'ex-btn', 'Show meaning'); showB.type = 'button'; m.appendChild(showB);
      var row = h('div', 'ex-two'); row.hidden = true;
      var nextTxt = c.again ? 'back tomorrow' : (c.box === 0 ? 'back in 3 days' : (c.box === 1 ? 'back in 1 week' : 'done, it stuck'));
      var no = h('button', 'ex-btn ex-btn-o ex-btn-no', 'Missed it'), yes = h('button', 'ex-btn', 'Got it'); no.type = yes.type = 'button';
      no.appendChild(h('small', '', 'back tomorrow')); yes.appendChild(h('small', '', nextTxt));
      row.appendChild(no); row.appendChild(yes); m.appendChild(row);
      showB.addEventListener('click', function () { showB.hidden = true; ans.hidden = false; row.hidden = false; });
      function grade(ok) {
        var R = rv(), x = R[c.id]; if (x && !c.again) {
          if (ok) { x.box += 1; if (x.box >= 3) { x.due = 0; x.stuckAt = Date.now(); } else x.due = dayStart(INT[x.box]); }
          else { x.box = 0; x.due = dayStart(1); x.miss = (x.miss || 0) + 1; }
          lsSet(KR, R);
        }
        if (!c.again) { if (ok) rs.ok++; else rs.miss++; }
        if (!ok && !c.again) { var cp = {}; Object.keys(c).forEach(function (k) { cp[k] = c[k]; }); cp.again = 1; rs.cards.push(cp); }
        rs.i++; show();
      }
      no.addEventListener('click', function () { grade(false); }); yes.addEventListener('click', function () { grade(true); });
    }
    function done() {
      var m = clear(), r = reviewStats();
      m.appendChild(h('h2', 'ex-h ex-c', 'Review done'));
      m.appendChild(h('p', 'ex-p ex-c', rs.ok + ' remembered \u00b7 ' + rs.miss + ' missed'));
      var st = h('div', 'ex-stats');
      [['Due today', r.due.length], ['Learning', r.learn.length], ['Stuck', r.stuck]].forEach(function (x) { var d = h('div', 'ex-stat'); d.appendChild(h('b', '', String(x[1]))); d.appendChild(h('small', '', x[0])); st.appendChild(d); });
      m.appendChild(st);
      if (r.next) m.appendChild(h('p', 'ex-p ex-c', 'Next cards ' + relDay(r.next) + '.'));
      var b = h('a', 'ex-btn', 'Back to Training & Exam'); b.href = 'learning/deutsch/exam/'; m.appendChild(b);
    }
    show();
  }

  /* ---------- mistakes notebook ---------- */
  function resolveLegacy(n, cb) {
    var ids = Object.keys(n).filter(function (id) { return n[id].legacy; });
    if (!ids.length) return cb();
    var lvs = {}; ids.forEach(function (id) { lvs[n[id].lv] = 1; });
    Promise.all(Object.keys(lvs).map(function (lv) { return sessionList(lv).then(function (ss) { return levelPool(lv, ss); }); })).then(function (all) {
      var by = {}; [].concat.apply([], all).forEach(function (q) { by[q.id] = q; });
      ids.forEach(function (id) { var q = by[id]; if (!q) { delete n[id]; return; } var d = describe(q); n[id].q = d.q; n[id].a = d.a; n[id].ar = d.ar; n[id].code = q.code; n[id].route = q.route; delete n[id].legacy; });
      lsSet(KN, n); cb();
    }).catch(function () { cb(); });
  }
  function viewNotebook() {
    stopAudio(); run = null;
    var m = clear(); backLink(m);
    m.appendChild(h('h2', 'ex-h', 'Mistakes notebook'));
    arLine(m, 'كل إجابة غلط من كل التدريبات والامتحانات هنا. لما تجاوبها صح بتتشال.');
    var body = h('div', ''); m.appendChild(body);
    var n = nb(), filter = 'all';
    function paint() {
      body.textContent = '';
      n = lsGet(KN, {});
      var ids = Object.keys(n).sort(function (a, b) { return n[b].t - n[a].t; });
      if (!ids.length) { body.appendChild(h('p', 'ex-p', 'Nothing here yet. Every wrong answer from Training and the Final Exam lands here.')); return; }
      var cnt = { all: ids.length, a1: 0, a2: 0, b1: 0 }; ids.forEach(function (id) { cnt[n[id].lv] = (cnt[n[id].lv] || 0) + 1; });
      var chips = h('div', 'ex-chips'); body.appendChild(chips);
      [['all', 'All'], ['a1', 'A1'], ['a2', 'A2'], ['b1', 'B1']].forEach(function (f) {
        if (f[0] !== 'all' && !cnt[f[0]]) return;
        var b = h('button', 'ex-chip' + (filter === f[0] ? ' on' : ''), f[1] + ' (' + cnt[f[0]] + ')'); b.type = 'button';
        b.addEventListener('click', function () { filter = f[0]; paint(); }); chips.appendChild(b);
      });
      var fl = ids.filter(function (id) { return filter === 'all' || n[id].lv === filter; });
      var go = h('button', 'ex-btn', 'Redo ' + Math.min(fl.length, 30) + (fl.length > 30 ? ' of ' + fl.length : '') + ' now'); go.type = 'button';
      var msg = h('p', 'ex-p ex-err'); msg.hidden = true;
      go.addEventListener('click', function () { redoIds(shuffle(fl).slice(0, 30), go, msg); });
      body.appendChild(go); body.appendChild(msg);
      var list = h('div', 'ex-nl'); body.appendChild(list);
      fl.forEach(function (id) {
        var x = n[id], r = h('div', 'ex-nr');
        r.appendChild(h('div', 'ex-nt', (TNAME[x.type] || x.type) + ' \u00b7 ' + (x.code || x.lv.toUpperCase()) + (x.n > 1 ? ' \u00b7 missed ' + x.n + ' times' : '')));
        var q = h('div', 'ex-nq', x.q || '\u2026'); q.setAttribute('dir', /[\u0600-\u06FF]/.test(x.q) ? 'rtl' : 'ltr'); r.appendChild(q);
        var a = h('div', 'ex-na', x.a || ''); a.setAttribute('dir', 'ltr'); r.appendChild(a);
        if (x.ar && x.ar !== x.q) { var ar = h('div', 'ex-nar', x.ar); ar.setAttribute('dir', 'rtl'); r.appendChild(ar); }
        var act = h('div', 'ex-nact');
        if (x.route) { var ln = h('a', 'ex-link', 'Open session'); ln.href = x.route; act.appendChild(ln); }
        var rm = h('button', 'ex-link', 'Remove'); rm.type = 'button';
        rm.addEventListener('click', function () { if (confirm('Remove this from the notebook?')) { var k = lsGet(KN, {}); delete k[id]; lsSet(KN, k); paint(); } });
        act.appendChild(rm); r.appendChild(act); list.appendChild(r);
      });
    }
    var body0 = h('p', 'ex-p', 'Loading\u2026'); body.appendChild(body0);
    resolveLegacy(n, paint);
  }
  function redoIds(ids, btn, msg) {
    var old = btn.textContent; btn.disabled = true; btn.textContent = 'Loading\u2026'; msg.hidden = true;
    var n = lsGet(KN, {}), lvs = {}; ids.forEach(function (id) { if (n[id]) lvs[n[id].lv] = 1; });
    Promise.all(Object.keys(lvs).map(function (lv) { return sessionList(lv).then(function (ss) { return levelPool(lv, ss); }); })).then(function (all) {
      var set = {}; ids.forEach(function (i) { set[i] = 1; });
      var qs = [].concat.apply([], all).filter(function (q) { return set[q.id]; });
      if (!qs.length) throw new Error('none');
      var one = Object.keys(lvs).length === 1 ? Object.keys(lvs)[0] : 'nb';
      start({ lv: one, mode: 'mist', qs: shuffle(qs) });
    }).catch(function () { btn.disabled = false; btn.textContent = old; msg.textContent = 'Could not load the questions. Try again.'; msg.hidden = false; });
  }

  /* ---------- style ---------- */
  var css = 'html:root:root:root{--ex-pg:#f3f3f1;--ex-cd:#e9e9e6;--ex-tx:#1f2022;--ex-ac:#0b625b;--ex-mu:#5f6165;--ex-bd:#d3d3cf;--ex-ok:#0b7a43;--ex-no:#b4310d;--ex-on:#fff}'
    + 'html.sn-dark:root:root:root{--ex-pg:#2a2b2e;--ex-cd:#1f2022;--ex-tx:#ececea;--ex-ac:#5eead4;--ex-mu:#a3a5a9;--ex-bd:#3b3c40;--ex-ok:#4ade80;--ex-no:#fb923c;--ex-on:#0f1f1d}'
    + 'html:root:root:root main.ex{max-width:640px;margin:0 auto;padding:14px 14px 90px;color:var(--ex-tx);line-height:1.5;font-family:inherit}'
    + 'html:root:root:root .ex-h{font-size:24px;margin:8px 0 4px;color:var(--ex-tx)}.ex-c{text-align:center}'
    + 'html:root:root:root .ex-h3{font-size:15px;margin:18px 0 8px;color:var(--ex-mu);text-transform:uppercase;letter-spacing:.04em}'
    + 'html:root:root:root .ex-p{margin:2px 0 12px;color:var(--ex-mu)}html:root:root:root .ex-mu{font-size:14px}html:root:root:root .ex-err{color:var(--ex-no)}'
    + 'html:root:root:root a.ex-card{display:flex;align-items:center;gap:12px;min-height:72px;padding:14px 16px;margin:10px 0;border:1px solid var(--ex-bd);border-radius:14px;background:var(--ex-cd);color:var(--ex-tx);text-decoration:none}'
    + 'html:root:root:root a.ex-strong{border:2px solid var(--ex-ac)}'
    + 'html:root:root:root .ex-badge{flex:none;min-width:44px;text-align:center;background:var(--ex-ac);color:var(--ex-on);border-radius:10px;padding:8px 10px;font-weight:800;font-size:18px}'
    + 'html:root:root:root .ex-ct{flex:1;min-width:0}.ex-ct b{display:block;font-size:18px}.ex-ct small{display:block;color:var(--ex-mu);font-size:13px;margin-top:2px}.ex-go{font-size:20px;color:var(--ex-ac)}'
    + 'html:root:root:root a.ex-back{display:inline-block;margin:2px 0 4px;color:var(--ex-ac);font-weight:700;text-decoration:none}'
    + 'html:root:root:root .ex-hist{background:var(--ex-cd);border:1px solid var(--ex-bd);border-radius:14px;padding:4px 14px}'
    + 'html:root:root:root .ex-hr{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--ex-bd)}.ex-hr:last-child{border:0}'
    + 'html:root:root:root .ex-hl{flex:1;min-width:0}.ex-hl b{display:block}.ex-hl small{color:var(--ex-mu)}.ex-hs{color:var(--ex-mu);font-size:14px}.ex-hp{font-weight:800;min-width:46px;text-align:right}'
    + 'html:root:root:root .ex-ok{color:var(--ex-ok)}html:root:root:root .ex-no{color:var(--ex-no)}'
    + 'html:root:root:root button.ex-link,html:root:root:root a.ex-link{display:inline-block;background:none;border:0;padding:12px 2px;margin-top:6px;color:var(--ex-ac);font:inherit;font-weight:700;text-decoration:underline;cursor:pointer}'
    + 'html:root:root:root .ex-chips{display:flex;flex-wrap:wrap;gap:8px}'
    + 'html:root:root:root button.ex-chip{min-height:44px;padding:8px 16px;border-radius:999px;border:1.5px solid var(--ex-ac);background:none;color:var(--ex-tx);font:inherit;font-weight:700;cursor:pointer}'
    + 'html:root:root:root button.ex-chip.on{background:var(--ex-ac);color:var(--ex-on)}'
    + 'html:root:root:root .ex-btn{display:block;width:100%;min-height:50px;margin:14px 0 0;padding:13px;border:2px solid var(--ex-ac);border-radius:12px;background:var(--ex-ac);color:var(--ex-on);font:inherit;font-weight:800;text-align:center;text-decoration:none;cursor:pointer;box-sizing:border-box}'
    + 'html:root:root:root .ex-btn[hidden]{display:none}html:root:root:root .ex-btn:disabled{opacity:.45;cursor:default}html:root:root:root .ex-btn-o{background:none;color:var(--ex-ac)}'
    + 'html:root:root:root .ex-top{display:flex;justify-content:space-between;color:var(--ex-mu);font-size:14px;font-weight:700;margin-top:4px}'
    + 'html:root:root:root .ex-bar{height:8px;background:var(--ex-cd);border:1px solid var(--ex-bd);border-radius:6px;margin:8px 0 14px;overflow:hidden}html:root:root:root .ex-bar i{display:block;height:100%;background:var(--ex-ac);border-radius:6px}'
    + 'html:root:root:root .ex-q{background:var(--ex-cd);border:1px solid var(--ex-bd);border-radius:14px;padding:14px 16px;margin:10px 0}'
    + 'html:root:root:root .ex-tag{font-size:12px;font-weight:800;color:var(--ex-mu);letter-spacing:.03em}'
    + 'html:root:root:root .ex-prompt{font-size:20px;font-weight:600;margin:10px 0 4px;unicode-bidi:plaintext}'
    + 'html:root:root:root .ex-opts{display:flex;flex-direction:column;gap:8px;margin-top:12px}'
    + 'html:root:root:root button.ex-opt{min-height:52px;padding:10px 14px;border-radius:12px;border:1.5px solid var(--ex-bd);background:var(--ex-pg);color:var(--ex-tx);font:inherit;font-size:17px;text-align:start;cursor:pointer;unicode-bidi:plaintext}'
    + 'html:root:root:root button.ex-opt:not(:disabled):hover{border-color:var(--ex-ac)}'
    + 'html:root:root:root button.ex-opt.ok{border-color:var(--ex-ok);border-width:2px;color:var(--ex-tx);background:var(--ex-pg);box-shadow:inset 4px 0 0 var(--ex-ok)}'
    + 'html:root:root:root button.ex-opt.no{border-color:var(--ex-no);border-width:2px;color:var(--ex-tx);box-shadow:inset 4px 0 0 var(--ex-no)}'
    + 'html:root:root:root button.ex-opt:disabled{opacity:1}'
    + 'html:root:root:root button.ex-play{display:inline-flex;align-items:center;gap:6px;min-height:48px;padding:8px 18px;margin:12px 0 2px;border-radius:12px;border:2px solid var(--ex-ac);background:none;color:var(--ex-ac);font:inherit;font-weight:800;cursor:pointer}'
    + 'html:root:root:root button.ex-play-s{min-height:40px;margin:8px 0 0}'
    + 'html:root:root:root .ex-slot{min-height:60px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px;padding:8px;border:2px dashed var(--ex-bd);border-radius:12px;direction:ltr}'
    + 'html:root:root:root .ex-slot.ok{border:2px solid var(--ex-ok)}html:root:root:root .ex-slot.no{border:2px solid var(--ex-no)}html:root:root:root .ex-ph{color:var(--ex-mu);font-size:14px}'
    + 'html:root:root:root .ex-tiles{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;direction:ltr}'
    + 'html:root:root:root button.ex-tile{min-height:44px;padding:8px 12px;border-radius:10px;border:1.5px solid var(--ex-ac);background:var(--ex-pg);color:var(--ex-tx);font:inherit;font-weight:600;cursor:pointer}'
    + 'html:root:root:root button.ex-tile[hidden]{display:none}'
    + 'html:root:root:root .ex-fb{border-radius:14px;padding:12px 16px;margin:12px 0 0;background:var(--ex-cd);border:1px solid var(--ex-bd)}.ex-fb.ok{border-color:var(--ex-ok)}.ex-fb.no{border-color:var(--ex-no)}'
    + 'html:root:root:root .ex-fb.ok>b{color:var(--ex-ok)}html:root:root:root .ex-fb.no>b{color:var(--ex-no)}html:root:root:root .ex-fb[hidden]{display:none}'
    + 'html:root:root:root .ex-corr{margin:6px 0 2px;font-weight:700}html:root:root:root .ex-why{margin:6px 0 0}html:root:root:root .ex-ar{margin:6px 0 0;color:var(--ex-mu)}'
    + 'html:root:root:root .ex-ring{width:132px;height:132px;border-radius:50%;margin:12px auto;display:grid;place-items:center}'
    + 'html:root:root:root .ex-ring span{width:104px;height:104px;border-radius:50%;background:var(--ex-pg);display:grid;place-items:center;font-size:30px;font-weight:800}'
    + 'html:root:root:root .ex-tr2{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--ex-bd)}.ex-tr2:last-child{border:0}'
    + 'html:root:root:root .ex-arl{font-size:15px;line-height:1.6}'
    + 'html:root:root:root .ex-stats{display:flex;gap:8px;margin:10px 0}html:root:root:root .ex-stat{flex:1;background:var(--ex-cd);border:1px solid var(--ex-bd);border-radius:12px;padding:10px 6px;text-align:center}.ex-stat b{display:block;font-size:26px;color:var(--ex-ac)}.ex-stat small{color:var(--ex-mu);font-size:12px}'
    + 'html:root:root:root .ex-cardbox{text-align:center;padding:22px 16px}html:root:root:root .ex-word{display:flex;align-items:center;justify-content:center;gap:10px;margin:14px 0 4px;flex-wrap:wrap}.ex-wde{font-size:30px;font-weight:700}.ex-noart{display:none}'
    + 'html:root:root:root .ex-ans{margin-top:10px;padding-top:10px;border-top:1px solid var(--ex-bd)}html:root:root:root .ex-ans[hidden],html:root:root:root .ex-two[hidden]{display:none}'
    + 'html:root:root:root .ex-two{display:flex;gap:10px}html:root:root:root .ex-two .ex-btn{flex:1;margin-top:14px}.ex-btn small{display:block;font-weight:600;font-size:12px;opacity:.85;margin-top:2px}'
    + 'html:root:root:root .ex-btn-no{border-color:var(--ex-no);color:var(--ex-no)}'
    + 'html:root:root:root .ex-de{font-size:17px}html:root:root:root .ex-hl .art{margin-right:8px}'
    + 'html:root:root:root .ex-nl{margin-top:8px}html:root:root:root .ex-nr{background:var(--ex-cd);border:1px solid var(--ex-bd);border-radius:14px;padding:12px 14px;margin:10px 0}'
    + 'html:root:root:root .ex-nt{font-size:12px;font-weight:800;color:var(--ex-mu);letter-spacing:.02em}html:root:root:root .ex-nq{font-size:18px;font-weight:600;margin:6px 0 2px;unicode-bidi:plaintext}'
    + 'html:root:root:root .ex-na{color:var(--ex-ok);font-weight:700;unicode-bidi:plaintext}html:root:root:root .ex-nar{color:var(--ex-mu);margin-top:2px}'
    + 'html:root:root:root .ex-nact{display:flex;gap:18px;margin-top:2px}html:root:root:root .ex-nact .ex-link{margin-top:0;padding:10px 0;font-size:14px}'
    + 'html:root:root:root .ex-sline{margin:6px 0 2px;font-weight:700}html:root:root:root .ex-sline:before{content:"";display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:8px;background:var(--ex-mu)}html:root:root:root .ex-s-ok:before{background:var(--ex-ok)}html:root:root:root .ex-s-warn:before{background:var(--ex-no)}'
    + 'html:root:root:root .ex-sbtn .ex-btn{margin-top:10px}html:root:root:root .ex-sbtn .ex-btn:disabled{opacity:.55}'
    + 'html:root:root:root a.ex-rl{display:block;padding:10px 0;color:var(--ex-ac);font-weight:700;text-decoration:none}';
  var old = document.getElementById('ex-css'); if (old) old.remove();
  var st = document.createElement('style'); st.id = 'ex-css'; st.textContent = css; document.head.appendChild(st);

  /* ---------- go ---------- */
  var q = new URLSearchParams(location.search).get('l');
  GS(function (g) { window.__exh = function (e) { if (e.type === 'change' && sy.onHub) viewHub(); }; if (!window.__exsub) { window.__exsub = 1; g.on(function (e) { if (window.__exh) window.__exh(e); }); } });
  if (q === 'review') viewReview(); else if (q === 'notebook') viewNotebook(); else if (q === 'final' || LV[q]) viewSetup(q); else viewHub();
})();
