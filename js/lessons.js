(function () {
  document.documentElement.lang = 'en'; document.documentElement.dir = 'ltr';
  function pad2(v) { v = parseInt(v, 10); return 's' + (v < 10 ? '0' : '') + v; }
  var EN_T = ["Breaking the ice (\"I can\")", "Giving the sentence life", "Review and locking in the building blocks", "Starting with the other pronouns", "Obligation and need", "Travel and being able to buy things", "How to give your opinion about food", "The imperative and giving reasons", "The full family of modal verbs", "The capstone: introducing yourself", "The world of nouns and articles", "Numbers and age", "My family and my things", "Comparing adjectives (bigger than / better than)", "Cancelling a formal appointment", "At the doctor and describing pain", "Master class (part 1)", "Master class (part 2)", "Master class (part 3: the finale)", "All about questions (how to ask in German)", "The weather", "When? (time prepositions)", "Where and where to? (place prepositions)", "How to talk about the future", "What happened? (the perfect tense, Perfekt)", "The quick storytelling past", "Writing an email", "The form and the conversation"];
  function enT(n) { return 'Session ' + n + ': ' + (EN_T[n - 1] || ''); }
  function code(v) { return 'A1-' + pad2(v).toUpperCase(); }
  'use strict';
  var app = document.getElementById('app');
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'class') e.className = attrs[k]; else if (k.indexOf('on') === 0) e[k] = attrs[k]; else e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  var hasLatin = /[A-Za-zÄÖÜäöüß]/;
  function runs(parts) {
    var frag = document.createDocumentFragment();
    (parts || []).forEach(function (p) {
      var node = document.createTextNode(p.t);
      var out = node;
      if (p.c) out = el('code', {}, [out]);
      if (p.b) out = el('strong', {}, [out]);
      if (p.i) out = el('em', {}, [out]);
      if (p.href && /^https:\/\//.test(p.href)) out = el('a', { href: p.href, target: '_blank', rel: 'noopener noreferrer' }, [out]);
      frag.appendChild(out);
    });
    return frag;
  }
  function plain(parts) { return (parts || []).map(function (p) { return p.t; }).join(''); }
  function cls(parts) { var t = plain(parts); return hasLatin.test(t) && !/[\u0600-\u06FF]/.test(t) ? 'de' : ''; }
  function wrap(tag, b, extra) {
    var e = el(tag, { class: cls(b.text) }, []);
    e.appendChild(runs(b.text));
    (extra || []).forEach(function (x) { e.appendChild(x); });
    return e;
  }
  function kids(b) { return (b.children || []).map(block).filter(Boolean); }
  function list(blocks) {
    var out = [], i = 0;
    while (i < blocks.length) {
      var t = blocks[i].type;
      if (t === 'bulleted_list_item' || t === 'numbered_list_item') {
        var l = el(t === 'bulleted_list_item' ? 'ul' : 'ol', {}, []);
        while (i < blocks.length && blocks[i].type === t) {
          var li = el('li', {}, []); li.appendChild(runs(blocks[i].text));
          if (cls(blocks[i].text)) li.className = 'de';
          kids(blocks[i]).forEach(function (k) { li.appendChild(k); });
          l.appendChild(li); i++;
        }
        out.push(l);
      } else { var n = block(blocks[i]); if (n) out.push(n); i++; }
    }
    return out;
  }
  function block(b) {
    switch (b.type) {
      case 'heading_1': case 'heading_2': return wrap('h2', b);
      case 'heading_3': return wrap('h3', b);
      case 'paragraph': return plain(b.text) ? wrap('p', b, kids(b)) : (b.children ? el('div', {}, list(b.children)) : null);
      case 'quote': return wrap('blockquote', b, kids(b));
      case 'callout': var c = el('div', { class: 'callout' }, [el('span', {}, [b.icon || '']), el('div', {}, [])]);
        c.lastChild.appendChild(runs(b.text)); list(b.children || []).forEach(function (k) { c.lastChild.appendChild(k); }); return c;
      case 'toggle': var d = el('details', {}, [el('summary', {}, [])]);
        d.firstChild.appendChild(runs(b.text)); list(b.children || []).forEach(function (k) { d.appendChild(k); }); return d;
      case 'to_do': return el('p', {}, [(b.checked ? '☑ ' : '☐ ') + plain(b.text)]);
      case 'divider': return el('hr', {}, []);
      case 'audio': return b.file ? el('audio', { controls: '', preload: 'none', src: b.file }, []) : el('p', { class: 'miss' }, ['Audio missing (not saved)']);
      case 'table': var t = el('table', {}, []);
        b.rows.forEach(function (r, ri) { var tr = el('tr', {}, []); r.forEach(function (cell) { var td = el(ri === 0 ? 'th' : 'td', { class: cls(cell) }, []); td.appendChild(runs(cell)); tr.appendChild(td); }); t.appendChild(tr); });
        return t;
      case 'bulleted_list_item': case 'numbered_list_item': return list([b])[0];
      case 'pdf': case 'file': case 'video': case 'image': case 'embed': case 'bookmark':
        var p = el('p', { class: 'miss' }, ['File or media in Notion, not copied here: ' + (plain(b.caption) || b.type)]);
        return p;
      default: return plain(b.text) ? wrap('p', b) : null;
    }
  }
  function show(idx, n) {
    app.textContent = '';
    var L = idx.lessons;
    var sel = el('select', { 'aria-label': 'Choose a lesson', onchange: function () { location.href = 'a1/' + pad2(this.value) + '/'; } }, []);
    L.forEach(function (x) { var o = el('option', { value: String(x.n) }, [enT(x.n) + (window.A1Practice && window.A1Practice.done(x.n) ? ' ✓' : '')]); if (x.n === n) o.selected = true; sel.appendChild(o); });
    var wrapEl = el('div', { class: 'lx' }, [el('div', { class: 'lx-top' }, [sel])]);
    app.appendChild(wrapEl);
    var item = L.filter(function (x) { return x.n === n; })[0];
    if (!item) { wrapEl.appendChild(el('p', {}, ['This lesson does not exist.'])); return; }
    var body = el('div', {}, [el('p', { class: 'loading' }, ['Loading the lesson…'])]);
    wrapEl.appendChild(body);
    fetch('data/a1/lesson-' + n + '.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
      body.textContent = '';
      body.appendChild(el('h1', {}, [code(n) + ' · ' + enT(n)]));
      var blocks = d.blocks.slice();
      var orig = null;
      if (blocks.length && blocks[0].type === 'callout' && plain(blocks[0].text).indexOf('مسودة مبدئية') === 0) { orig = blocks.shift(); }
      var cov = el('div', { class: 'callout' }, [el('span', {}, ['ℹ️']), el('div', {}, [])]);
      var ct = cov.lastChild;
      ct.appendChild(el('p', {}, [el('strong', {}, ['Reading view of the lesson with audio.']), ' Below are lesson exercises and a test: automatic checking where the file has an answer, self-assessment for the rest, and added teaching explanations that are not from the teacher\'s file. Your results are saved on this browser only and do not sync to other devices. This lesson is not yet as fully interactive as Session 1.']));
      ct.appendChild(el('p', {}, ['The content is written from the lesson files and the automatic video transcript, and has not yet been reviewed with the teacher. The original video is a YouTube link (not an embedded Notion video). The lesson PDF files are below.']));
      if (orig) {
        var det = el('details', {}, [el('summary', {}, ['Original source note from Notion'])]);
        det.appendChild(runs(orig.text));
        ct.appendChild(det);
      }
      body.appendChild(cov);
      list(blocks).forEach(function (k) { body.appendChild(k); });
      (function () {
        var kids = Array.prototype.slice.call(body.children), h = null;
        for (var i = 0; i < kids.length; i++) { if (kids[i].tagName === 'H2' && kids[i].textContent.indexOf('القاعدة') >= 0) { h = kids[i]; break; } }
        if (!h) return;
        var det = document.createElement('details'); det.className = 'rule-toggle';
        var sm = document.createElement('summary'); sm.setAttribute('style', 'cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:700;font-size:1.15rem');
        sm.textContent = h.textContent;
        det.appendChild(sm);
        h.parentNode.insertBefore(det, h);
        var n = h.nextSibling; h.remove();
        while (n && n.tagName !== 'H2') { var nx = n.nextSibling; det.appendChild(n); n = nx; }
      })();
      var pf = (window.__a1pdfs || {})[String(n)] || [];
      if (pf.length) {
        var ps = el('div', { class: 'callout' }, [el('span', {}, ['📄']), el('div', {}, [el('p', {}, [el('strong', {}, ['Lesson PDF files'])])])]);
        pf.forEach(function (f) { ps.lastChild.appendChild(el('p', {}, [el('a', { href: f.file, target: '_blank', rel: 'noopener' }, [f.label])])); });
        body.appendChild(ps);
      }
      Array.prototype.forEach.call(body.querySelectorAll('li'), function (li) { if ((li.textContent.indexOf('ملفات الدرس') >= 0 && li.textContent.indexOf('Barbary') >= 0 && li.textContent.indexOf('نوشن') >= 0) && !li.querySelector('li') && pf.length) li.textContent = 'ملفات الدرس: تلاقيها تحت في صندوق "ملفات PDF للدرس".'; });
      if (window.A1Practice) { try { window.A1Practice.mount(body, d.blocks, n); } catch (e) {} }
      var nav = el('div', { class: 'lx-nav' }, []);
      if (n > 1) nav.appendChild(el('a', { class: 'lx-btn', href: 'a1/' + pad2(n - 1) + '/' }, ['→ ' + code(n - 1)]));
      if (n < L.length) nav.appendChild(el('a', { class: 'lx-btn', href: 'a1/' + pad2(n + 1) + '/' }, [code(n + 1) + ' ←']));
      body.appendChild(nav);
      window.scrollTo(0, 0);
    }).catch(function () { body.textContent = ''; body.appendChild(el('p', {}, ['This lesson is not on the site yet.'])); });
  }
  function home(idx) {
    app.textContent = '';
    var w = el('div', { class: 'lx' }, [el('h1', { style: 'font-size:22px;margin:0 0 6px' }, ['Choose your lesson (A1)']), el('p', { style: 'margin:0 0 12px' }, ['Lessons are in order from 1 to 28. Start with lesson 1.'])]);
    idx.lessons.forEach(function (x) {
      var done = window.A1Practice && window.A1Practice.done(x.n);
      var lhref = 'a1/' + pad2(x.n) + '/';
      if (ISCANON && window.__canonLive && window.__canonLive.a1 && window.__canonLive.a1.indexOf('s' + pad2(x.n)) !== -1) lhref = 'learning/deutsch/' + lhref;
      w.appendChild(el('a', { href: lhref, style: 'display:flex;align-items:center;gap:10px;min-height:52px;padding:10px 14px;margin:8px 0;border:1px solid #cbd5e1;border-radius:12px;color:inherit;text-decoration:none' }, [el('span', { style: 'font-weight:700;min-width:78px;direction:ltr' }, [code(x.n)]), el('span', { style: 'flex:1' }, [(EN_T[x.n - 1] || '')]), el('span', {}, [done ? '✓' : '→'])]));
    });
    app.appendChild(w);
  }
  function legacyLoad() { return fetch('data/a1-pdfs.json').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (p) { return fetch('data/a1-index.json').then(function (r) { return r.json(); }).then(function (idx) { return { idx: idx, p: p }; }); }); }
  function regLoad() { return fetch('data/registry.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (reg) { var L = reg.levels.a1.lessons, p = {}; L.forEach(function (x) { p[String(x.n)] = x.pdfs || []; }); return { idx: { level: 'A1', lessons: L.map(function (x) { return { n: x.n, title: x.title, page_id: x.page_id }; }) }, p: p, reg: reg }; }); }
  var ISCANON = /\/learning\/deutsch\/(?:a1|a2|b1)(?:\/|$)/.test(location.pathname);
  var mapP = ISCANON ? fetch('data/canonical-live.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }) : Promise.resolve(null);
  Promise.all([regLoad().catch(legacyLoad), mapP]).then(function (r) {
    var o = r[0]; window.__canonLive = r[1];
    window.__a1pdfs = o.p; window.__a1registry = o.reg || null;
    var d = document.body.dataset; if (d.page === 'lesson') show(o.idx, parseInt(d.lesson, 10)); else home(o.idx);
  }).catch(function () { app.textContent = 'Could not load the lesson list.'; });
})();
