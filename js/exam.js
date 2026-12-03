/* Training and Final Exam. Reads the existing session data files (cards, sentences, quiz, practice) and builds
   questions in the browser. Nothing is copied. Results and mistakes are kept in this browser only (localStorage). */
(function () {
  'use strict';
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
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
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
        add('word', i, { prompt: c.de, hint: 'What does it mean?', opts: o, ans: o.indexOf(c.ar), ar: c.ar, audio: au(c.audio), dir: 'ltr' });
      }
      if (/^(der|die|das)$/.test(c.article || '')) {
        add('article', i, { prompt: c.de, hint: 'Which article?', opts: ['der', 'die', 'das'], ans: ['der', 'die', 'das'].indexOf(c.article), ar: c.ar, audio: au(c.audio), dir: 'ltr', correctText: c.article + ' ' + c.de });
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
  function mist() { return lsGet(KM, {}); }
  function saveResult(r) {
    var hs = hist(); hs.unshift(r); lsSet(KH, hs.slice(0, 60));
    var m = mist();
    r.items.forEach(function (it) {
      var lv = it.q.lv; m[lv] = m[lv] || [];
      var i = m[lv].indexOf(it.q.id);
      if (it.ok) { if (i >= 0) m[lv].splice(i, 1); } else if (i < 0) m[lv].push(it.q.id);
    });
    lsSet(KM, m);
  }
  function fmtDate(t) {
    var d = new Date(t); try { return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return d.toISOString().slice(0, 16); }
  }
  function modeName(x) { return (x.lv === 'final' ? 'Final Exam' : (x.mode === 'mist' ? 'Mistakes ' : 'Training ') + LV[x.lv].code); }

  /* ---------- views ---------- */
  function clear() { app.textContent = ''; var m = h('main', 'ex'); app.appendChild(m); return m; }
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
    var hs = hist();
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
      cl.addEventListener('click', function () { if (confirm('Delete all attempts and saved mistakes on this phone?')) { try { localStorage.removeItem(KH); localStorage.removeItem(KM); } catch (e) {} viewHub(); } });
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
    /* history keeps the summary only */
    var hs = hist(); if (hs[0] && hs[0].items) { delete hs[0].items; lsSet(KH, hs); }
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
    + 'html:root:root:root a.ex-rl{display:block;padding:10px 0;color:var(--ex-ac);font-weight:700;text-decoration:none}';
  var old = document.getElementById('ex-css'); if (old) old.remove();
  var st = document.createElement('style'); st.id = 'ex-css'; st.textContent = css; document.head.appendChild(st);

  /* ---------- go ---------- */
  var q = new URLSearchParams(location.search).get('l');
  if (q === 'final' || LV[q]) viewSetup(q); else viewHub();
})();
