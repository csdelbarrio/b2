/* B2 – Cambridge B2 First practice. Plain JS, no build step. */
(function () {
  'use strict';

  var VERSION = '1.0.0';               // keep in step with CACHE in sw.js
  var EXAM = Date.UTC(2026, 11, 18) / 864e5;
  var STORE_KEY = 'b2-progress-v1';

  var FILES = {
    uoe1: 'data/uoe-part1.json', uoe2: 'data/uoe-part2.json', uoe3: 'data/uoe-part3.json', uoe4: 'data/uoe-part4.json',
    r5: 'data/reading-part5.json', r6: 'data/reading-part6.json', r7: 'data/reading-part7.json',
    l1: 'data/listening-part1.json', l2: 'data/listening-part2.json', l3: 'data/listening-part3.json', l4: 'data/listening-part4.json',
    cards: 'data/flashcards.json'
  };
  var SHORT_KINDS = ['uoe1', 'uoe2', 'uoe3', 'uoe4'];
  var KIND_LABEL = {
    uoe1: 'Use of English · Part 1', uoe2: 'Use of English · Part 2', uoe3: 'Use of English · Part 3',
    uoe4: 'Use of English · Part 4', card: 'Flashcard'
  };
  // Areas to favour in Quick 10 (the user's known weak points).
  var WEAK = ['modal perfect', 'wish', 'suggest', 'be used to', 'passive reporting', 'such/so', 'so/such that', 'unless',
    'since/for', 'too/enough', 'passive', 'word class', '-ful/-fully', 'negative prefix', 'noun suffix',
    'collocation', 'fewer/less', 'rather than/instead of', 'show no sign of'];
  var INTERVALS = [1, 3, 7];
  var LETTERS = 'ABCDEFGH';

  /* ---------------- helpers ---------------- */
  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function gapHTML(text) { return esc(text).replace(/_{2,}/g, '<span class="gap">&nbsp;?&nbsp;</span>'); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function today() { var d = new Date(); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); }
  function pct(r, n) { return n ? Math.round(100 * r / n) : 0; }
  function paras(text) { return String(text).split(/\n\s*\n/).map(function (p) { return '<p>' + esc(p.trim()) + '</p>'; }).join(''); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }

  /* ---------------- storage ---------------- */
  function fresh() {
    return { items: {}, tags: {}, leitner: {}, sets: {}, days: {}, settings: { rate: 0.95, unlimited: false } };
  }
  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var o = JSON.parse(raw), f = fresh();
        Object.keys(f).forEach(function (k) { if (!o[k] || typeof o[k] !== 'object') o[k] = f[k]; });
        o.settings = Object.assign(f.settings, o.settings);
        return o;
      }
    } catch (e) { /* private mode or corrupt data */ }
    return fresh();
  }
  var S = load();
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (e) { /* storage full or blocked */ } }

  function streak() {
    var d = today(), n = 0;
    if (!S.days[d]) d--;
    while (S.days[d]) { n++; d--; }
    return n;
  }
  function dueIds() {
    var t = today();
    return Object.keys(S.leitner).filter(function (id) { return S.leitner[id].due <= t; });
  }
  function bumpDay() { var t = today(); S.days[t] = (S.days[t] || 0) + 1; }

  function recordShort(id, tags, ok) {
    var t = today();
    var st = S.items[id] || (S.items[id] = { r: 0, w: 0 });
    if (ok) st.r++; else st.w++;
    st.last = t;
    (tags || []).forEach(function (tag) {
      var ts = S.tags[tag] || (S.tags[tag] = { r: 0, w: 0 });
      if (ok) ts.r++; else ts.w++;
    });
    var L = S.leitner[id];
    if (!ok) S.leitner[id] = { box: 1, due: t + INTERVALS[0] };
    else if (L && L.due <= t) {
      if (L.box >= 3) delete S.leitner[id];
      else S.leitner[id] = { box: L.box + 1, due: t + INTERVALS[L.box] };
    }
    bumpDay();
    save();
  }
  function recordSet(key, score, total) {
    var s = S.sets[key] || { best: 0, n: 0 };
    s.n++; s.last = score; s.total = total; s.best = Math.max(s.best, score); s.date = today();
    S.sets[key] = s;
    bumpDay();
    save();
  }

  /* ---------------- data ---------------- */
  var cache = {};
  function getData(key) {
    if (cache[key]) return Promise.resolve(cache[key]);
    return fetch(FILES[key]).then(function (r) {
      if (!r.ok) throw new Error('Could not load ' + FILES[key]);
      return r.json();
    }).then(function (j) { cache[key] = j; return j; });
  }
  var index = null; // id -> {kind, item}
  function getIndex() {
    if (index) return Promise.resolve(index);
    return Promise.all(SHORT_KINDS.concat(['cards']).map(getData)).then(function (all) {
      index = {};
      SHORT_KINDS.forEach(function (k, i) { all[i].items.forEach(function (it) { index[it.id] = { kind: k, item: it }; }); });
      all[4].cards.forEach(function (c) { index[c.id] = { kind: 'card', item: c }; });
      return index;
    });
  }

  /* ---------------- chrome: top bar, action bar, nav ---------------- */
  var app = $('#app'), topbar = $('#topbar'), nav = $('#nav');
  var bar = document.createElement('div');
  bar.className = 'actionbar'; bar.hidden = true;
  document.body.appendChild(bar);

  function setTop(o) {
    o = o || {};
    var left = o.back ? '<button class="tb-btn" data-top="back">‹ Back</button>'
      : o.quit ? '<button class="tb-btn" data-top="quit" aria-label="Quit">✕</button>' : '<span class="tb-spacer"></span>';
    var right = o.right ? '<span class="tb-btn" style="color:var(--muted)">' + esc(o.right) + '</span>' : '<span class="tb-spacer"></span>';
    topbar.innerHTML = left + '<h1>' + esc(o.title || 'B2') + '</h1>' + right +
      (o.progress != null ? '<div class="progressbar"><i style="width:' + Math.round(o.progress * 100) + '%"></i></div>' : '');
    topbar.style.position = 'sticky';
    var b = $('[data-top="back"]', topbar);
    if (b) b.onclick = function () { location.hash = o.back; };
    var q = $('[data-top="quit"]', topbar);
    if (q) q.onclick = o.quit;
  }
  function setBar(html) {
    if (!html) { bar.hidden = true; bar.innerHTML = ''; return; }
    bar.innerHTML = '<div class="inner">' + html + '</div>';
    bar.hidden = false;
  }
  function setSession(on) { document.body.classList.toggle('in-session', !!on); }
  function setNav(tab) {
    $$('a', nav).forEach(function (a) { a.classList.toggle('active', a.dataset.tab === tab); });
    var n = dueIds().length, b = $('#navBadge');
    b.hidden = !n; b.textContent = n;
  }
  function show(html) { app.innerHTML = html; window.scrollTo(0, 0); }

  /* ---------------- router ---------------- */
  var view = null; // current view state
  function route() {
    if (window.Speech) Speech.stop(true);
    view = null;
    setBar(null); setSession(false);
    var p = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    try {
      switch (p[0]) {
        case undefined: case '': home(); break;
        case 'practise': practise(); break;
        case 'review': startReview(); break;
        case 'progress': progress(); break;
        case 'quick': startQuick(); break;
        case 'uoe': startPart(+p[1]); break;
        case 'reading': p[2] ? readingSet(+p[1], p[2]) : setList('reading', +p[1]); break;
        case 'listening': p[2] ? listeningSet(+p[1], p[2]) : setList('listening', +p[1]); break;
        case 'cards': p[1] ? startCards(p[1]) : cardDecks(); break;
        default: home();
      }
    } catch (e) { fail(e); }
  }
  function fail(e) {
    setTop({ title: 'B2' });
    show('<div class="card"><h3>Something went wrong</h3><p class="muted">' + esc(e && e.message) + '</p><a class="btn primary" href="#/">Home</a></div>');
  }
  function loading(title) { setTop({ title: title }); show('<p class="muted center mt">Loading…</p>'); }

  /* ---------------- home & practise ---------------- */
  function tilesHTML() {
    function tile(href, title, sub) { return '<a class="tile" href="' + href + '"><b>' + title + '</b><span>' + sub + '</span></a>'; }
    function setsDone(prefix) { var n = Object.keys(S.sets).filter(function (k) { return k.indexOf(prefix) === 0; }).length; return n ? n + ' done' : ''; }
    function acc(kind) {
      var pre = { uoe1: 'p1-', uoe2: 'p2-', uoe3: 'p3-', uoe4: 'p4-' }[kind], r = 0, n = 0;
      Object.keys(S.items).forEach(function (id) { if (id.indexOf(pre) === 0) { r += S.items[id].r; n += S.items[id].r + S.items[id].w; } });
      return n ? pct(r, n) + '% correct' : '';
    }
    return '<div class="section-title">Use of English</div><div class="grid2">' +
      tile('#/uoe/1', 'Part 1', acc('uoe1') || 'Multiple-choice cloze') +
      tile('#/uoe/2', 'Part 2', acc('uoe2') || 'Open cloze') +
      tile('#/uoe/3', 'Part 3', acc('uoe3') || 'Word formation') +
      tile('#/uoe/4', 'Part 4', acc('uoe4') || 'Key word transformation') +
      '</div><div class="section-title">Reading</div><div class="grid2">' +
      tile('#/reading/5', 'Part 5', setsDone('r5:') || 'Multiple choice') +
      tile('#/reading/6', 'Part 6', setsDone('r6:') || 'Gapped text') +
      tile('#/reading/7', 'Part 7', setsDone('r7:') || 'Multiple matching') +
      '</div><div class="section-title">Listening</div><div class="grid2">' +
      tile('#/listening/1', 'Part 1', setsDone('l1:') || 'Short extracts') +
      tile('#/listening/2', 'Part 2', setsDone('l2:') || 'Sentence completion') +
      tile('#/listening/3', 'Part 3', setsDone('l3:') || 'Multiple matching') +
      tile('#/listening/4', 'Part 4', setsDone('l4:') || 'Interview') +
      '</div><div class="section-title">Vocabulary</div><div class="grid2">' +
      tile('#/cards', 'Flashcards', 'Prepositions, verbs, false friends') +
      '</div>';
  }

  function home() {
    setNav('home');
    setTop({ title: 'B2 First' });
    var left = EXAM - today(), due = dueIds().length, st = streak(), done = S.days[today()] || 0;
    var dl = left > 0 ? '<b>' + left + '</b><span>' + (left === 1 ? 'day left' : 'days left') + '</span>'
      : left === 0 ? '<b>Today</b><span>Good luck!</span>' : '<b>✓</b><span>Exam done</span>';
    show(
      '<div class="hero">' +
      '<div class="stat">' + dl + '</div>' +
      '<div class="stat"><b>' + st + '</b><span>day streak' + (done ? ' · ' + done + ' today' : '') + '</span></div>' +
      '<a class="stat" href="#/review"><b>' + due + '</b><span>to review</span></a>' +
      '</div>' +
      (left > 0 ? '<p class="muted small center" style="margin:-4px 0 14px">Exam: Friday 18 December 2026</p>' : '') +
      '<a class="btn primary big" href="#/quick">Quick 10<span class="sub" style="margin-left:6px">mixed Use of English</span></a>' +
      '<div class="spacer"></div>' +
      '<a class="btn big" href="#/review">Review' + (due ? ' (' + due + ')' : '') + '</a>' +
      tilesHTML() +
      '<p class="muted small center mt">v' + VERSION + ' · works offline</p>'
    );
  }

  function practise() {
    setNav('practise');
    setTop({ title: 'Practise' });
    show('<a class="btn primary big" href="#/quick">Quick 10</a>' + tilesHTML());
  }

  /* ---------------- short-item sessions ---------------- */
  function itemWeight(e) {
    var st = S.items[e.item.id], w = 1, t = today();
    if (!st) w += 1.5;
    else {
      w += 3 * (st.w + 0.5) / (st.r + st.w + 1);
      if (st.last === t) w *= 0.3;
    }
    var rates = (e.item.tags || []).map(function (tag) { var s = S.tags[tag]; return s ? (s.w + 1) / (s.r + s.w + 2) : 0.5; });
    w += 3 * (rates.length ? Math.max.apply(null, rates) : 0.5);
    if ((e.item.tags || []).some(function (tag) { return WEAK.indexOf(tag) !== -1; })) w += 1;
    return w;
  }
  function weightedSample(entries, n, cap) {
    var pool = entries.slice(), out = [], counts = {};
    while (out.length < n && pool.length) {
      var total = 0;
      var ws = pool.map(function (e) {
        var w = cap && (counts[e.kind] || 0) >= cap ? 0 : itemWeight(e);
        total += w; return w;
      });
      if (total <= 0) break;
      var r = Math.random() * total, k = 0;
      while (k < pool.length - 1 && r >= ws[k]) { r -= ws[k]; k++; }
      var e = pool.splice(k, 1)[0];
      counts[e.kind] = (counts[e.kind] || 0) + 1;
      out.push(e);
    }
    return out;
  }

  function startQuick() {
    loading('Quick 10');
    Promise.all(SHORT_KINDS.map(getData)).then(function (all) {
      var entries = [];
      all.forEach(function (d, i) { d.items.forEach(function (it) { entries.push({ kind: SHORT_KINDS[i], item: it }); }); });
      runShort({ title: 'Quick 10', entries: shuffle(weightedSample(entries, 10, 4)), again: '#/quick' });
    }).catch(fail);
  }
  function startPart(n) {
    var kind = 'uoe' + n;
    if (!FILES[kind]) return home();
    loading('Part ' + n);
    getData(kind).then(function (d) {
      var entries = d.items.map(function (it) { return { kind: kind, item: it }; });
      runShort({ title: 'Use of English ' + n, entries: weightedSample(entries, 10), again: '#/uoe/' + n });
    }).catch(fail);
  }
  function startReview() {
    setNav('review');
    loading('Review');
    getIndex().then(function (idx) {
      var ids = dueIds().filter(function (id) { return idx[id]; });
      Object.keys(S.leitner).forEach(function (id) { if (!idx[id]) delete S.leitner[id]; });
      if (!ids.length) {
        var all = Object.keys(S.leitner).map(function (id) { return S.leitner[id]; });
        var next = all.reduce(function (m, l) { return Math.min(m, l.due); }, Infinity);
        var boxes = [1, 2, 3].map(function (b) { return all.filter(function (l) { return l.box === b; }).length; });
        setTop({ title: 'Review' });
        show('<div class="card center"><h2>Nothing to review now</h2>' +
          '<p class="muted">Questions you get wrong come back after 1 day, then 3 days, then 7 days. Get them right three times and they leave the queue.</p>' +
          (all.length ? '<p><b>' + all.length + '</b> in the queue · next due ' + (next - today() === 1 ? 'tomorrow' : 'in ' + (next - today()) + ' days') + '</p>' +
            '<p class="small muted">Box 1 (1 day): ' + boxes[0] + ' · Box 2 (3 days): ' + boxes[1] + ' · Box 3 (7 days): ' + boxes[2] + '</p>' : '') +
          '<a class="btn primary" href="#/quick">Do a Quick 10 instead</a></div>');
        return;
      }
      runShort({ title: 'Review', entries: shuffle(ids).slice(0, 30).map(function (id) { return idx[id]; }), review: true, again: '#/review' });
    }).catch(fail);
  }

  function runShort(opts) {
    if (!opts.entries.length) return home();
    view = { type: 'short', title: opts.title, entries: opts.entries, i: 0, results: [], answered: false, again: opts.again, review: opts.review };
    renderShort();
  }

  function quitSession() {
    if (view && view.results && view.results.length && !view.finished) {
      if (!confirm('Stop this session? Your answers so far are saved.')) return;
    }
    location.hash = '#/';
  }

  function renderShort() {
    var v = view, e = v.entries[v.i], it = e.item;
    v.answered = false;
    setSession(true);
    setTop({ title: v.title, quit: quitSession, right: (v.i + 1) + '/' + v.entries.length, progress: v.i / v.entries.length });
    var meta = '<div class="q-meta"><span>' + KIND_LABEL[e.kind] + '</span>' + (v.review ? '<span>Review</span>' : '') + '</div>';
    var html = '', inputAttrs = 'class="answer" id="ans" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="done"';

    if (e.kind === 'uoe1') {
      html = meta + '<p class="small muted">Choose the word or phrase that best fits the gap.</p>' +
        '<div class="q-text">' + gapHTML(it.text) + '</div><div class="options">' +
        it.options.map(function (o, i) { return '<button class="opt" data-i="' + i + '"><span class="l">' + LETTERS[i] + '</span><span>' + esc(o) + '</span></button>'; }).join('') +
        '</div><div id="fb"></div>';
    } else if (e.kind === 'uoe2') {
      html = meta + '<p class="small muted">Write <b>one</b> word in the gap.</p>' +
        '<div class="q-text">' + gapHTML(it.text) + '</div><input ' + inputAttrs + ' placeholder="One word"><div id="fb"></div>';
    } else if (e.kind === 'uoe3') {
      html = meta + '<p class="small muted">Use the word in capitals to form a word that fits the gap.</p>' +
        '<div class="q-text">' + gapHTML(it.text) + '</div><p><span class="keyword">' + esc(it.word) + '</span></p>' +
        '<input ' + inputAttrs + ' placeholder="Your word"><div id="fb"></div>';
    } else if (e.kind === 'uoe4') {
      html = meta + '<p class="small muted">Complete the second sentence so it means the same as the first. Use <b>2–5 words</b>, including the word given, and do not change it. Contractions count as two words.</p>' +
        '<div class="q-text" style="margin-bottom:8px">' + esc(it.first) + '</div>' +
        '<span class="keyword">' + esc(it.key) + '</span>' +
        '<div class="q-text">' + esc(it.start) + ' <span class="gap">&nbsp;?&nbsp;</span> ' + esc(it.end) + '</div>' +
        '<input ' + inputAttrs + ' placeholder="2–5 words"><div class="wc" id="wc"></div><div id="fb"></div>';
    } else if (e.kind === 'card') {
      html = meta + cardHTML(it) + '<div class="swipe-hint"><span>← Swipe: again</span><span>Got it: swipe →</span></div>';
    }
    show(html);

    if (e.kind === 'uoe1') {
      $$('.opt', app).forEach(function (b) { b.onclick = function () { answerShort(+b.dataset.i); }; });
      setBar(null);
    } else if (e.kind === 'card') {
      bindCard(it);
    } else {
      var inp = $('#ans');
      setBar('<button class="btn primary" id="go">Check</button>');
      $('#go').onclick = function () { answerShort(inp.value); };
      inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); answerShort(inp.value); } });
      if (e.kind === 'uoe4') {
        var wc = $('#wc');
        inp.addEventListener('input', function () {
          var n = Check.countWords(inp.value);
          wc.textContent = n ? n + (n === 1 ? ' word' : ' words') + (n > 5 ? ' – too many' : '') : '';
          wc.style.color = n > 5 ? 'var(--bad)' : '';
        });
      }
      try { inp.focus({ preventScroll: true }); } catch (err) { inp.focus(); }
    }
  }

  function answerShort(given) {
    var v = view; if (!v || v.answered) return;
    var e = v.entries[v.i], it = e.item, res, fb = '';
    if (e.kind === 'uoe1') {
      var ok1 = given === it.answer;
      $$('.opt', app).forEach(function (b, i) {
        b.disabled = true;
        if (i === it.answer) b.classList.add('right');
        else if (i === given) b.classList.add('wrong');
      });
      res = { ok: ok1, given: it.options[given], correct: it.options[it.answer] };
    } else if (e.kind === 'card') {
      res = { ok: !!given, given: given ? 'Knew it' : 'Didn\'t know', correct: it.back };
    } else {
      if (!String(given).trim()) { $('#ans').focus(); return; }
      var kind = { uoe2: 'word', uoe3: 'form', uoe4: 'kwt' }[e.kind];
      var r = Check.check(kind, given, it.answers, { key: it.key });
      var inp = $('#ans');
      inp.classList.add(r.ok ? 'right' : 'wrong');
      inp.readOnly = true; inp.blur();
      res = { ok: r.ok, given: given, correct: Check.answerList(it.answers)[0], hint: r.hint };
    }
    v.answered = true;
    v.results.push({ entry: e, ok: res.ok, given: res.given, correct: res.correct });
    recordShort(it.id, it.tags, res.ok);

    if (e.kind !== 'card') {
      var alts = e.kind === 'uoe1' ? [] : Check.answerList(it.answers);
      var others = alts.filter(function (a) { return Check.normalize(a) !== Check.normalize(res.ok ? given : alts[0]); });
      fb = '<div class="feedback ' + (res.ok ? 'ok' : 'bad') + '"><div class="verdict">' + (res.ok ? '✓ Correct' : '✗ Not quite') + '</div>';
      if (!res.ok) {
        if (res.hint) fb += '<p><b>' + esc(res.hint) + '</b></p>';
        if (e.kind === 'uoe4') {
          var d = Check.kwtDiff(given, it.answers);
          fb += '<p>Model answer: ' + d.model.map(function (t) { return t.ok ? '<span class="hl-ok">' + esc(t.w) + '</span>' : '<span class="hl-miss">' + esc(t.w) + '</span>'; }).join(' ') + '</p>' +
            '<p class="small">Your answer: ' + d.user.map(function (t) { return t.ok ? esc(t.w) : '<span class="hl-extra">' + esc(t.w) + '</span>'; }).join(' ') + '</p>' +
            '<p class="small muted">Highlighted = missing or wrong in your answer; crossed out = not needed.</p>';
        } else {
          fb += '<p>Answer: <b>' + esc(res.correct) + '</b></p>';
        }
      }
      if (others.length) fb += '<p class="small">' + (res.ok ? 'Also accepted: ' : 'Also accepted: ') + others.map(esc).join(', ') + '</p>';
      if (e.kind === 'uoe4') fb += '<p class="small">Full sentence: ' + esc(it.start + ' ' + Check.answerList(it.answers)[0] + ' ' + it.end) + '</p>';
      fb += '<p>' + esc(it.explanation) + '</p></div>';
      $('#fb').innerHTML = fb;
      var last = v.i === v.entries.length - 1;
      setBar('<button class="btn primary" id="next">' + (last ? 'See results' : 'Next →') + '</button>');
      $('#next').onclick = nextShort;
      setTimeout(function () { var f = $('#fb'); if (f && f.scrollIntoView) f.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 60);
    } else {
      nextShort();
    }
  }

  function nextShort() {
    var v = view; if (!v) return;
    if (v.i < v.entries.length - 1) { v.i++; renderShort(); }
    else summaryShort();
  }

  function questionSummary(e) {
    var it = e.item;
    if (e.kind === 'uoe4') return esc(it.first) + '<br><b>' + esc(it.key) + '</b>: ' + esc(it.start) + ' ____ ' + esc(it.end);
    if (e.kind === 'uoe3') return gapHTML(it.text) + ' (<b>' + esc(it.word) + '</b>)';
    if (e.kind === 'card') return '<b>' + esc(it.front) + '</b>';
    return gapHTML(it.text);
  }

  function summaryShort() {
    var v = view; v.finished = true;
    var ok = v.results.filter(function (r) { return r.ok; }).length, n = v.results.length;
    var wrong = v.results.filter(function (r) { return !r.ok; });
    setSession(false); setNav('');
    setTop({ title: 'Results' });
    setBar(null);
    show('<div class="card center"><div class="score">' + ok + '/' + n + '</div><p class="muted" style="margin:0">' + pct(ok, n) + '% correct</p>' +
      (wrong.length ? '<p class="small">' + plural(wrong.length, 'mistake') + ' added to Review – back tomorrow.</p>' : '<p>Perfect – well done!</p>') + '</div>' +
      (wrong.length ? '<div class="section-title">Mistakes to review</div><div class="card">' + wrong.map(function (r) {
        return '<div class="mistake">' + questionSummary(r.entry) +
          (r.entry.kind === 'card' ? '' : '<div>Your answer: <span class="yours">' + esc(r.given) + '</span></div>') +
          '<div>Correct: <span class="right">' + esc(r.correct) + '</span></div>' +
          (r.entry.item.explanation ? '<div class="muted">' + esc(r.entry.item.explanation) + '</div>' : (r.entry.item.note ? '<div class="muted">' + esc(r.entry.item.note) + '</div>' : '')) + '</div>';
      }).join('') + '</div>' : '') +
      '<a class="btn primary" href="' + v.again + '" id="again">Another round</a><div class="spacer"></div><a class="btn" href="#/">Home</a>');
    var a = $('#again');
    a.onclick = function (ev) { if (location.hash === v.again) { ev.preventDefault(); route(); } };
  }

  /* ---------------- flashcards ---------------- */
  function cardHTML(c) {
    return '<div class="flash-wrap"><div class="flash" id="flash" role="button" tabindex="0" aria-label="Flip card">' +
      '<div class="face front"><div class="deck">' + esc(deckName(c.deck)) + '</div><div class="front-text">' + esc(c.front) + '</div><div class="hint">Tap to flip</div></div>' +
      '<div class="face back"><div class="deck">' + esc(deckName(c.deck)) + '</div><div class="back-text">' + esc(c.back) + '</div>' +
      (c.note ? '<div class="note">' + esc(c.note) + '</div>' : '') + '</div></div></div>';
  }
  function deckName(k) { var d = cache.cards && cache.cards.decks; return (d && d[k]) || k; }
  function bindCard() {
    var f = $('#flash'), flipped = false;
    function flip() {
      flipped = !flipped; f.classList.toggle('flipped', flipped);
      if (flipped) {
        setBar('<button class="btn" id="again1">✗ Again</button><button class="btn primary" id="got">✓ Got it</button>');
        $('#again1').onclick = function () { answerShort(false); };
        $('#got').onclick = function () { answerShort(true); };
      }
    }
    f.onclick = flip;
    f.onkeydown = function (ev) { if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); flip(); } };
    setBar('<button class="btn primary" id="flipbtn">Show answer</button>');
    $('#flipbtn').onclick = flip;
    var x0 = null, y0 = null;
    f.addEventListener('touchstart', function (ev) { x0 = ev.touches[0].clientX; y0 = ev.touches[0].clientY; }, { passive: true });
    f.addEventListener('touchend', function (ev) {
      if (x0 == null) return;
      var dx = ev.changedTouches[0].clientX - x0, dy = ev.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        ev.preventDefault();
        if (!flipped) { flip(); return; }
        answerShort(dx > 0);
      }
    });
  }
  function cardDecks() {
    setNav('practise');
    loading('Flashcards');
    getData('cards').then(function (d) {
      setTop({ title: 'Flashcards', back: '#/practise' });
      var counts = {};
      d.cards.forEach(function (c) { counts[c.deck] = (counts[c.deck] || 0) + 1; });
      show('<p class="muted">Tap a card to flip it. Swipe right if you knew it, left if not. Cards you miss go into Review.</p>' +
        '<div class="card list"><a class="row" href="#/cards/all"><b>All cards</b><span class="pill">' + d.cards.length + '</span></a>' +
        Object.keys(d.decks).map(function (k) {
          return '<a class="row" href="#/cards/' + k + '"><span>' + esc(d.decks[k]) + '</span><span class="pill">' + (counts[k] || 0) + '</span></a>';
        }).join('') + '</div>');
    }).catch(fail);
  }
  function startCards(deck) {
    loading('Flashcards');
    getData('cards').then(function (d) {
      var list = d.cards.filter(function (c) { return deck === 'all' || c.deck === deck; })
        .map(function (c) { return { kind: 'card', item: c }; });
      runShort({ title: deck === 'all' ? 'Flashcards' : d.decks[deck] || 'Flashcards', entries: shuffle(weightedSample(list, 20)), again: '#/cards/' + deck });
    }).catch(fail);
  }

  /* ---------------- set lists (reading & listening) ---------------- */
  var SET_INFO = {
    reading: {
      5: ['Reading Part 5', 'A long text with 6 multiple-choice questions (A–D).'],
      6: ['Reading Part 6', 'A text with 6 sentences removed. Choose from A–G (one is extra).'],
      7: ['Reading Part 7', 'Four short texts and 10 matching questions.']
    },
    listening: {
      1: ['Listening Part 1', '8 short extracts, one question each (A–C).'],
      2: ['Listening Part 2', 'A talk with 10 sentences to complete.'],
      3: ['Listening Part 3', '5 speakers to match with options A–H.'],
      4: ['Listening Part 4', 'An interview with 7 questions (A–C).']
    }
  };
  function setList(kind, part) {
    var info = SET_INFO[kind] && SET_INFO[kind][part];
    if (!info) return home();
    setNav('practise');
    var key = (kind === 'reading' ? 'r' : 'l') + part;
    loading(info[0]);
    getData(key).then(function (d) {
      setTop({ title: info[0], back: '#/practise' });
      show('<p class="muted">' + info[1] + (kind === 'listening' ? ' You can play each recording twice; after checking, plays are unlimited and the transcript appears.' : '') + '</p>' +
        (kind === 'listening' && !window.speechSynthesis ? '<div class="notice">This browser has no speech synthesis, so recordings cannot play. Use Safari on iPhone.</div>' : '') +
        '<div class="card list">' + d.sets.map(function (s, i) {
          var r = S.sets[key + ':' + s.id];
          return '<a class="row" href="#/' + kind + '/' + part + '/' + s.id + '"><span class="row-col"><b>' + (i + 1) + '. ' + esc(s.title) + '</b></span>' +
            (r ? '<span class="pill ' + (r.best >= r.total * 0.7 ? 'ok' : '') + '">best ' + r.best + '/' + r.total + '</span>' : '<span class="pill">new</span>') + '</a>';
        }).join('') + '</div>');
    }).catch(fail);
  }

  /* ---------------- reading ---------------- */
  function readingSet(part, id) {
    var key = 'r' + part;
    if (!FILES[key]) return home();
    loading('Reading Part ' + part);
    getData(key).then(function (d) {
      var set = d.sets.filter(function (s) { return s.id === id; })[0];
      if (!set) return setList('reading', part);
      view = { type: 'reading', part: part, set: set, key: key + ':' + set.id, answers: {}, marked: false, tab: 0, scroll: [0, 0] };
      renderReading();
    }).catch(fail);
  }

  function renderReading() {
    var v = view, s = v.set, p = v.part;
    setSession(true);
    setTop({ title: 'Reading Part ' + p, quit: function () {
      if (!v.marked && Object.keys(v.answers).length && !confirm('Leave this set? Your answers will be lost.')) return;
      location.hash = '#/reading/' + p;
    } });
    var tabs = p === 6 ? ['Text', 'Sentences A–G'] : p === 7 ? ['Texts A–D', 'Questions'] : ['Text', 'Questions'];
    var html = '<div class="seg" role="tablist">' + tabs.map(function (t, i) { return '<button data-tab="' + i + '" class="' + (v.tab === i ? 'on' : '') + '">' + t + '</button>'; }).join('') + '</div>';
    var p0 = '', p1 = '';

    if (p === 5) {
      p0 = '<div class="card reading"><h3>' + esc(s.title) + '</h3>' + paras(s.text) + '</div>';
      p1 = summaryBox() + '<div class="card">' + s.questions.map(function (q, qi) {
        return '<div class="qblock" data-q="' + qi + '"><div class="qn">' + (qi + 1) + '. ' + esc(q.q) + '</div><div class="options">' +
          q.options.map(function (o, oi) { return optBtn(qi, oi, o); }).join('') + '</div>' + explainBox(qi, q) + '</div>';
      }).join('') + '</div>';
    } else if (p === 6) {
      var used = {};
      Object.keys(v.answers).forEach(function (k) { used[v.answers[k]] = true; });
      var body = paras(s.text).replace(/\{(\d)\}/g, function (m, n) {
        var gi = +n - 1, val = v.answers[gi], cls = '';
        if (v.marked) cls = val === s.answers[gi] ? 'right' : 'wrong';
        return '<select class="gapsel ' + cls + '" data-gap="' + gi + '" aria-label="Gap ' + n + '"' + (v.marked ? ' disabled' : '') + '>' +
          '<option value="">' + n + ' ▾</option>' + s.sentences.map(function (x, si) {
            var L = LETTERS[si];
            return '<option value="' + L + '"' + (val === L ? ' selected' : '') + '>' + n + ': ' + L + '</option>';
          }).join('') + '</select>';
      });
      p0 = summaryBox() + '<div class="card reading"><h3>' + esc(s.title) + '</h3>' + body + '</div>' +
        (v.marked ? '<div class="card"><h3>Explanations</h3>' + s.answers.map(function (a, gi) {
          var mine = v.answers[gi], ok = mine === a;
          return '<div class="explain ' + (ok ? 'ok' : 'bad') + '"><b>Gap ' + (gi + 1) + ': ' + a + '</b>' + (ok ? ' ✓' : ' (you chose ' + (mine || 'nothing') + ')') +
            ' – ' + esc(s.explanations[gi]) + '</div>';
        }).join('') + (s.extraNote ? '<div class="explain"><b>Extra sentence</b> – ' + esc(s.extraNote) + '</div>' : '') + '</div>' : '');
      p1 = '<div class="card"><p class="small muted">Six of these sentences fit the gaps. One is extra. Go to the text and choose a letter for each gap.</p>' +
        s.sentences.map(function (x, si) {
          var L = LETTERS[si];
          return '<div class="sentence' + (used[L] ? ' used' : '') + '"><b>' + L + '</b><span>' + esc(x) + '</span></div>';
        }).join('') + '</div>';
    } else if (p === 7) {
      p0 = '<div class="card reading"><h3>' + esc(s.title) + '</h3>' + (s.intro ? '<p class="muted">' + esc(s.intro) + '</p>' : '') +
        s.texts.map(function (t, ti) {
          return '<div class="textblock"><p><span class="lbl">' + LETTERS[ti] + '</span> ' + (t.title ? '<b>' + esc(t.title) + '</b>' : '') + '</p>' + paras(t.text) + '</div>';
        }).join('') + '</div>';
      p1 = summaryBox() + '<div class="card"><p class="small muted">' + esc(s.question || 'Which person…') + '</p>' + s.questions.map(function (q, qi) {
        return '<div class="qblock" data-q="' + qi + '"><div class="qn">' + (qi + 1) + '. ' + esc(q.q) + '</div><div class="letters">' +
          s.texts.map(function (t, ti) { return letterBtn(qi, LETTERS[ti], q.answer); }).join('') + '</div>' + explainBox(qi, q, true) + '</div>';
      }).join('') + '</div>';
    }
    html += '<div id="tab0"' + (v.tab === 0 ? '' : ' hidden') + '>' + p0 + '</div><div id="tab1"' + (v.tab === 1 ? '' : ' hidden') + '>' + p1 + '</div>';
    var y = window.scrollY;
    app.innerHTML = html;
    window.scrollTo(0, y);

    $$('.seg button', app).forEach(function (b) {
      b.onclick = function () {
        var t = +b.dataset.tab; if (t === v.tab) return;
        v.scroll[v.tab] = window.scrollY; v.tab = t;
        $$('.seg button', app).forEach(function (x) { x.classList.toggle('on', +x.dataset.tab === t); });
        $('#tab0').hidden = t !== 0; $('#tab1').hidden = t !== 1;
        window.scrollTo(0, v.scroll[t] || 0);
      };
    });
    if (!v.marked) {
      $$('[data-opt]', app).forEach(function (b) {
        b.onclick = function () {
          var qi = +b.dataset.q; v.answers[qi] = p === 7 ? b.dataset.opt : +b.dataset.opt;
          $$('[data-q="' + qi + '"] [data-opt]', app).forEach(function (x) { x.classList.toggle('sel', x === b); });
          updateCheckBar();
        };
      });
      $$('select.gapsel', app).forEach(function (sel) {
        sel.onchange = function () {
          var gi = +sel.dataset.gap;
          if (sel.value) v.answers[gi] = sel.value; else delete v.answers[gi];
          var used = {}; Object.keys(v.answers).forEach(function (k) { used[v.answers[k]] = true; });
          $$('.sentence', app).forEach(function (el, si) { el.classList.toggle('used', !!used[LETTERS[si]]); });
          updateCheckBar();
        };
      });
    }
    updateCheckBar();
  }

  function optBtn(qi, oi, text) {
    var v = view, cls = '';
    if (v.answers[qi] === oi) cls = 'sel';
    if (v.marked) {
      var q = (v.set.questions || [])[qi];
      if (q && q.answer === oi) cls = 'right'; else if (v.answers[qi] === oi) cls = 'wrong'; else cls = '';
    }
    return '<button class="opt ' + cls + '" data-q="' + qi + '" data-opt="' + oi + '"' + (v.marked ? ' disabled' : '') + '><span class="l">' + LETTERS[oi] + '</span><span>' + esc(text) + '</span></button>';
  }
  function letterBtn(qi, L, answer) {
    var v = view, cls = v.answers[qi] === L ? 'sel' : '';
    if (v.marked) cls = L === answer ? 'right' : v.answers[qi] === L ? 'wrong' : '';
    return '<button class="opt ' + cls + '" data-q="' + qi + '" data-opt="' + L + '"' + (v.marked ? ' disabled' : '') + ' aria-label="Question ' + (qi + 1) + ' ' + L + '">' + L + '</button>';
  }
  function explainBox(qi, q, letters) {
    var v = view; if (!v.marked) return '';
    var mine = v.answers[qi], ok = mine === q.answer;
    var corr = letters ? q.answer : LETTERS[q.answer];
    return '<div class="explain ' + (ok ? 'ok' : 'bad') + '"><b>' + (ok ? '✓ ' : '✗ Answer: ') + corr + '</b> – ' + esc(q.explanation) + '</div>';
  }
  function summaryBox() {
    var v = view; if (!v.marked) return '';
    var r = v.result;
    return '<div class="card"><div class="score">' + r.score + '/' + r.total + '</div><p class="center muted" style="margin-top:0">' + pct(r.score, r.total) + '% correct</p>' +
      (r.mistakes.length ? '<h3>Mistakes to review</h3>' + r.mistakes.map(function (m) {
        return '<div class="mistake"><b>' + esc(m.label) + '</b> ' + (m.q ? esc(m.q) : '') + '<div>Your answer: <span class="yours">' + esc(m.given || '—') + '</span> · Correct: <span class="right">' + esc(m.correct) + '</span></div></div>';
      }).join('') : '<p class="center">All correct – excellent!</p>') + '</div>';
  }
  function countAnswered() {
    var v = view;
    if (v.type === 'listening' && v.part === 2) return Object.keys(v.answers).filter(function (k) { return String(v.answers[k]).trim(); }).length;
    return Object.keys(v.answers).length;
  }
  function totalQs() {
    var v = view, s = v.set;
    if (v.type === 'reading') return v.part === 6 ? s.answers.length : s.questions.length;
    if (v.part === 1) return s.extracts.length;
    if (v.part === 3) return s.speakers.length;
    return s.questions.length;
  }
  function updateCheckBar() {
    var v = view;
    if (v.marked) {
      var back = '#/' + v.type + '/' + v.part;
      setBar('<a class="btn" href="' + back + '">All sets</a><button class="btn primary" id="retry">Try again</button>');
      $('#retry').onclick = function () {
        v.answers = {}; v.marked = false; v.result = null; v.plays = {};
        if (v.type === 'reading') renderReading(); else renderListening();
        window.scrollTo(0, 0);
      };
      return;
    }
    var n = countAnswered(), t = totalQs();
    setBar('<button class="btn primary" id="mark">Check answers (' + n + '/' + t + ')</button>');
    $('#mark').onclick = function () {
      if (n < t && !confirm('You have answered ' + n + ' of ' + t + '. Check anyway?')) return;
      if (v.type === 'reading') markReading(); else markListening();
    };
  }

  function markReading() {
    var v = view, s = v.set, p = v.part, mistakes = [], score = 0, total;
    if (p === 6) {
      total = s.answers.length;
      s.answers.forEach(function (a, gi) {
        if (v.answers[gi] === a) score++;
        else mistakes.push({ label: 'Gap ' + (gi + 1) + ':', q: '', given: v.answers[gi], correct: a + ' – ' + s.sentences[LETTERS.indexOf(a)] });
      });
    } else {
      total = s.questions.length;
      s.questions.forEach(function (q, qi) {
        var mine = v.answers[qi];
        if (mine === q.answer) score++;
        else mistakes.push({
          label: (qi + 1) + '.', q: q.q,
          given: p === 5 ? (mine != null ? LETTERS[mine] + ' – ' + q.options[mine] : '') : mine,
          correct: p === 5 ? LETTERS[q.answer] + ' – ' + q.options[q.answer] : q.answer
        });
      });
    }
    v.marked = true; v.result = { score: score, total: total, mistakes: mistakes };
    recordSet(v.key, score, total);
    v.tab = p === 6 ? 0 : 1;
    renderReading();
    window.scrollTo(0, 0);
  }

  /* ---------------- listening ---------------- */
  function listeningSet(part, id) {
    var key = 'l' + part;
    if (!FILES[key]) return home();
    loading('Listening Part ' + part);
    getData(key).then(function (d) {
      var set = d.sets.filter(function (s) { return s.id === id; })[0];
      if (!set) return setList('listening', part);
      view = { type: 'listening', part: part, set: set, key: key + ':' + set.id, answers: {}, marked: false, plays: {} };
      renderListening();
    }).catch(fail);
  }

  function recordingFor(rec) {
    // rec: 'x0'..'x7' for Part 1 extracts, 'main' otherwise
    var v = view, s = v.set;
    if (v.part === 1) {
      var x = s.extracts[+rec.slice(1)];
      return [{ s: 'N', t: x.context + ' ' + x.question }].concat(x.script);
    }
    if (v.part === 3) {
      var turns = [];
      s.speakers.forEach(function (sp, i) {
        turns.push({ s: 'N', t: 'Speaker ' + ['one', 'two', 'three', 'four', 'five'][i] + '.' });
        turns.push({ s: sp.voice, t: sp.script });
      });
      return turns;
    }
    return s.script;
  }

  function playerHTML(rec) {
    return '<div class="player" data-rec="' + rec + '"><button class="btn primary" data-play="' + rec + '">▶ Play</button><span class="status" data-status="' + rec + '"></span></div>';
  }
  function refreshPlayers() {
    var v = view; if (!v || v.type !== 'listening') return;
    var unlimited = v.marked || S.settings.unlimited;
    $$('[data-play]', app).forEach(function (b) {
      var rec = b.dataset.play, used = v.plays[rec] || 0, left = 2 - used;
      var st = $('[data-status="' + rec + '"]', app);
      if (v.playing === rec) { b.textContent = '■ Stop'; b.disabled = false; b.classList.remove('primary'); return; }
      b.classList.add('primary');
      if (unlimited) { b.textContent = used ? '▶ Play again' : '▶ Play'; b.disabled = false; if (st && !v.playing) st.textContent = v.marked ? 'Review mode' : 'Unlimited plays'; }
      else if (left > 0) { b.textContent = '▶ Play' + (used ? ' again' : ''); b.disabled = false; if (st) st.textContent = left + (left === 1 ? ' play left' : ' plays left'); }
      else { b.textContent = 'No plays left'; b.disabled = true; if (st) st.textContent = 'Played twice'; }
    });
  }
  function bindPlayers() {
    $$('[data-play]', app).forEach(function (b) {
      b.onclick = function () {
        var v = view, rec = b.dataset.play;
        if (v.playing === rec) { Speech.stop(); return; }
        var unlimited = v.marked || S.settings.unlimited;
        if (!unlimited && (v.plays[rec] || 0) >= 2) return;
        if (!window.speechSynthesis) { alert('Speech is not available in this browser.'); return; }
        v.plays[rec] = (v.plays[rec] || 0) + 1;
        v.playing = rec;
        var st = $('[data-status="' + rec + '"]', app);
        Speech.play(recordingFor(rec), {
          rate: S.settings.rate,
          onTurn: function (i, n) { if (st) st.textContent = 'Playing… ' + (i + 1) + '/' + n; },
          onDone: function () { if (view === v) { v.playing = null; refreshPlayers(); } }
        });
        refreshPlayers();
      };
    });
    refreshPlayers();
  }

  function transcriptHTML(turns, names) {
    return '<div class="transcript">' + turns.map(function (t) {
      return '<p><span class="who">' + esc((names && names[t.s]) || speakerName(t.s)) + ':</span> ' + esc(t.t) + '</p>';
    }).join('') + '</div>';
  }
  function speakerName(code) {
    return { N: 'Narrator', M: 'Man', F: 'Woman', M2: 'Man 2', F2: 'Woman 2', M3: 'Man 3', F3: 'Woman 3', I: 'Interviewer' }[code] || code;
  }

  function renderListening() {
    var v = view, s = v.set, p = v.part, html = '';
    setSession(true);
    setTop({ title: 'Listening Part ' + p, quit: function () {
      if (!v.marked && Object.keys(v.answers).length && !confirm('Leave this set? Your answers will be lost.')) return;
      Speech.stop(true);
      location.hash = '#/listening/' + p;
    } });
    var y = window.scrollY;
    html += summaryBox();
    if (p === 1) {
      html += '<p class="small muted">' + esc(s.title) + ' – you hear people talking in eight different situations. Each recording can be played twice.</p>';
      html += s.extracts.map(function (x, xi) {
        return '<div class="card"><div class="q-meta"><span>Extract ' + (xi + 1) + '</span></div><p style="margin-top:0">' + esc(x.context) + '</p>' +
          playerHTML('x' + xi) + '<div class="qn mt"><b>' + esc(x.question) + '</b></div><div class="options mt">' +
          x.options.map(function (o, oi) { return listenOpt(xi, oi, o, x.answer); }).join('') + '</div>' +
          (v.marked ? explainL(xi, LETTERS[x.answer], v.answers[xi] === x.answer, x.explanation) +
            '<details><summary>Transcript</summary>' + transcriptHTML(x.script, x.names) + '</details>' : '') + '</div>';
      }).join('');
    } else {
      html += '<div class="card sticky-player"><p class="small" style="margin-top:0"><b>' + esc(s.title) + '</b><br><span class="muted">' + esc(s.context) + '</span></p>' + playerHTML('main') + '</div>';
      if (p === 2) {
        html += '<div class="card"><p class="small muted">Complete the sentences with a word or short phrase.</p>' + s.questions.map(function (q, qi) {
          var val = v.answers[qi] || '', cls = '';
          if (v.marked) cls = Check.check('gap', val, q.answers).ok ? 'right' : 'wrong';
          return '<div class="qblock"><div class="gapline"><b>' + (qi + 1) + '.</b> ' + esc(q.before) + ' <span class="gap">&nbsp;' + (qi + 1) + '&nbsp;</span> ' + esc(q.after) + '</div>' +
            '<input class="answer ' + cls + '" data-gapq="' + qi + '" value="' + esc(val) + '" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="next"' + (v.marked ? ' readonly' : '') + '>' +
            (v.marked ? explainL(qi, Check.answerList(q.answers)[0], cls === 'right', q.explanation, Check.answerList(q.answers).slice(1)) : '') + '</div>';
        }).join('') + '</div>';
      } else if (p === 3) {
        html += '<div class="card"><p class="small muted">Choose from the list (A–H) what each speaker says. There are three extra letters.</p>' +
          s.options.map(function (o, oi) { return '<div class="sentence"><b>' + LETTERS[oi] + '</b><span>' + esc(o) + '</span></div>'; }).join('') + '</div>';
        html += '<div class="card">' + s.speakers.map(function (sp, si) {
          return '<div class="qblock"><div class="qn">Speaker ' + (si + 1) + '</div><div class="letters eight">' +
            s.options.map(function (o, oi) { return listenLetter(si, LETTERS[oi], LETTERS[sp.answer]); }).join('') + '</div>' +
            (v.marked ? explainL(si, LETTERS[sp.answer], v.answers[si] === LETTERS[sp.answer], sp.explanation) : '') + '</div>';
        }).join('') + '</div>';
      } else if (p === 4) {
        html += '<div class="card">' + s.questions.map(function (q, qi) {
          return '<div class="qblock"><div class="qn">' + (qi + 1) + '. ' + esc(q.q) + '</div><div class="options">' +
            q.options.map(function (o, oi) { return listenOpt(qi, oi, o, q.answer); }).join('') + '</div>' +
            (v.marked ? explainL(qi, LETTERS[q.answer], v.answers[qi] === q.answer, q.explanation) : '') + '</div>';
        }).join('') + '</div>';
      }
      if (v.marked) html += '<div class="card"><details open><summary>Transcript</summary>' + transcriptHTML(recordingFor('main'), s.names) + '</details></div>';
    }
    app.innerHTML = html;
    window.scrollTo(0, y);
    bindPlayers();
    if (!v.marked) {
      $$('[data-lq]', app).forEach(function (b) {
        b.onclick = function () {
          var qi = +b.dataset.lq; v.answers[qi] = p === 3 ? b.dataset.v : +b.dataset.v;
          $$('[data-lq="' + qi + '"]', app).forEach(function (x) { x.classList.toggle('sel', x === b); });
          updateCheckBar();
        };
      });
      $$('[data-gapq]', app).forEach(function (inp, i, all) {
        inp.oninput = function () { v.answers[+inp.dataset.gapq] = inp.value; updateCheckBar(); };
        inp.onkeydown = function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); if (all[i + 1]) all[i + 1].focus(); else inp.blur(); } };
      });
    }
    updateCheckBar();
  }
  function listenOpt(qi, oi, text, answer) {
    var v = view, cls = v.answers[qi] === oi ? 'sel' : '';
    if (v.marked) cls = oi === answer ? 'right' : v.answers[qi] === oi ? 'wrong' : '';
    return '<button class="opt ' + cls + '" data-lq="' + qi + '" data-v="' + oi + '"' + (v.marked ? ' disabled' : '') + '><span class="l">' + LETTERS[oi] + '</span><span>' + esc(text) + '</span></button>';
  }
  function listenLetter(qi, L, answer) {
    var v = view, cls = v.answers[qi] === L ? 'sel' : '';
    if (v.marked) cls = L === answer ? 'right' : v.answers[qi] === L ? 'wrong' : '';
    return '<button class="opt ' + cls + '" data-lq="' + qi + '" data-v="' + L + '"' + (v.marked ? ' disabled' : '') + '>' + L + '</button>';
  }
  function explainL(qi, correct, ok, text, alts) {
    return '<div class="explain ' + (ok ? 'ok' : 'bad') + '"><b>' + (ok ? '✓ ' : '✗ Answer: ') + esc(correct) + '</b>' +
      (alts && alts.length ? ' <span class="small">(also: ' + alts.map(esc).join(', ') + ')</span>' : '') + (text ? ' – ' + esc(text) : '') + '</div>';
  }

  function markListening() {
    var v = view, s = v.set, p = v.part, score = 0, mistakes = [], total = 0;
    Speech.stop(true); v.playing = null;
    if (p === 1) {
      s.extracts.forEach(function (x, xi) {
        total++;
        if (v.answers[xi] === x.answer) score++;
        else mistakes.push({ label: 'Extract ' + (xi + 1) + ':', q: x.question, given: v.answers[xi] != null ? LETTERS[v.answers[xi]] + ' – ' + x.options[v.answers[xi]] : '', correct: LETTERS[x.answer] + ' – ' + x.options[x.answer] });
      });
    } else if (p === 2) {
      s.questions.forEach(function (q, qi) {
        total++;
        if (Check.check('gap', v.answers[qi] || '', q.answers).ok) score++;
        else mistakes.push({ label: (qi + 1) + '.', q: q.before + ' ___ ' + q.after, given: v.answers[qi] || '', correct: Check.answerList(q.answers)[0] });
      });
    } else if (p === 3) {
      s.speakers.forEach(function (sp, si) {
        total++;
        if (v.answers[si] === LETTERS[sp.answer]) score++;
        else mistakes.push({ label: 'Speaker ' + (si + 1) + ':', q: '', given: v.answers[si] ? v.answers[si] + ' – ' + s.options[LETTERS.indexOf(v.answers[si])] : '', correct: LETTERS[sp.answer] + ' – ' + s.options[sp.answer] });
      });
    } else {
      s.questions.forEach(function (q, qi) {
        total++;
        if (v.answers[qi] === q.answer) score++;
        else mistakes.push({ label: (qi + 1) + '.', q: q.q, given: v.answers[qi] != null ? LETTERS[v.answers[qi]] + ' – ' + q.options[v.answers[qi]] : '', correct: LETTERS[q.answer] + ' – ' + q.options[q.answer] });
      });
    }
    v.marked = true; v.result = { score: score, total: total, mistakes: mistakes };
    recordSet(v.key, score, total);
    renderListening();
    window.scrollTo(0, 0);
  }

  /* ---------------- progress & settings ---------------- */
  function progress() {
    setNav('progress');
    setTop({ title: 'Progress' });
    var parts = [1, 2, 3, 4].map(function (n) {
      var r = 0, t = 0;
      Object.keys(S.items).forEach(function (id) { if (id.indexOf('p' + n + '-') === 0) { r += S.items[id].r; t += S.items[id].r + S.items[id].w; } });
      return { n: n, r: r, t: t };
    });
    var tags = Object.keys(S.tags).map(function (k) { var x = S.tags[k]; return { k: k, r: x.r, t: x.r + x.w }; })
      .filter(function (x) { return x.t >= 3; }).sort(function (a, b) { return a.r / a.t - b.r / b.t; }).slice(0, 8);
    var L = Object.keys(S.leitner).map(function (id) { return S.leitner[id]; });
    var daysStudied = Object.keys(S.days).length;
    var totalAns = Object.keys(S.days).reduce(function (a, k) { return a + S.days[k]; }, 0);
    function setStats(prefix) {
      var ks = Object.keys(S.sets).filter(function (k) { return k.indexOf(prefix) === 0; });
      var b = 0, t = 0; ks.forEach(function (k) { b += S.sets[k].best; t += S.sets[k].total; });
      return ks.length ? ks.length + ' sets · best avg ' + pct(b, t) + '%' : 'not started';
    }
    show(
      '<div class="hero"><div class="stat"><b>' + streak() + '</b><span>day streak</span></div><div class="stat"><b>' + daysStudied + '</b><span>days studied</span></div><div class="stat"><b>' + totalAns + '</b><span>answers</span></div></div>' +
      '<div class="section-title">Use of English</div><div class="card list">' + parts.map(function (x) {
        return '<div class="row"><span class="row-col">Part ' + x.n + (x.t ? '<div class="bar"><i style="width:' + pct(x.r, x.t) + '%"></i></div>' : '') + '</span><span class="pill">' + (x.t ? pct(x.r, x.t) + '% of ' + x.t : 'not started') + '</span></div>';
      }).join('') + '</div>' +
      '<div class="section-title">Weakest areas</div><div class="card list">' + (tags.length ? tags.map(function (x) {
        return '<div class="row"><span class="row-col">' + esc(x.k) + '<div class="bar"><i style="width:' + pct(x.r, x.t) + '%"></i></div></span><span class="pill ' + (x.r / x.t < 0.6 ? 'bad' : '') + '">' + pct(x.r, x.t) + '%</span></div>';
      }).join('') : '<p class="muted small" style="margin:0">Answer a few more questions to see your weak areas. Quick 10 gives them extra weight.</p>') + '</div>' +
      '<div class="section-title">Reading &amp; Listening</div><div class="card list">' +
      [['r5:', 'Reading 5'], ['r6:', 'Reading 6'], ['r7:', 'Reading 7'], ['l1:', 'Listening 1'], ['l2:', 'Listening 2'], ['l3:', 'Listening 3'], ['l4:', 'Listening 4']].map(function (x) {
        return '<div class="row"><span>' + x[1] + '</span><span class="pill">' + setStats(x[0]) + '</span></div>';
      }).join('') + '</div>' +
      '<div class="section-title">Review queue</div><div class="card list">' +
      [1, 2, 3].map(function (b) { return '<div class="row"><span>Box ' + b + ' (every ' + INTERVALS[b - 1] + ' day' + (b > 1 ? 's' : '') + ')</span><span class="pill">' + L.filter(function (l) { return l.box === b; }).length + '</span></div>'; }).join('') + '</div>' +
      '<div class="section-title">Settings</div><div class="card">' +
      '<div class="setting"><label for="rate">Speech speed <b id="rateVal">' + S.settings.rate.toFixed(2) + '×</b></label><input type="range" id="rate" min="0.7" max="1.2" step="0.05" value="' + S.settings.rate + '"></div>' +
      '<div class="setting"><label for="unl">Unlimited listening plays<br><span class="small muted">Off = exam rule (2 plays)</span></label><input type="checkbox" class="switch" id="unl"' + (S.settings.unlimited ? ' checked' : '') + '></div>' +
      '<button class="btn mt" id="testVoice">▶ Test voices</button><p class="small muted" id="voiceInfo"></p>' +
      '<button class="btn mt" id="update">Check for updates</button>' +
      '<button class="btn mt" id="reset" style="color:var(--bad)">Reset all progress</button>' +
      '</div><p class="muted small center">B2 v' + VERSION + ' · progress is stored on this device only</p>'
    );
    $('#rate').oninput = function () { S.settings.rate = +this.value; $('#rateVal').textContent = S.settings.rate.toFixed(2) + '×'; save(); };
    $('#unl').onchange = function () { S.settings.unlimited = this.checked; save(); };
    $('#testVoice').onclick = function () {
      Speech.play([{ s: 'F', t: 'Hello. This is the first speaker.' }, { s: 'M', t: 'And this is the second speaker.' }], { rate: S.settings.rate });
      var d = Speech.describe();
      $('#voiceInfo').innerHTML = d.supported ? esc(d.total + ' voices, ' + d.british + ' British.') + '<br>' + d.cast.map(esc).join('<br>') +
        (d.british ? '' : '<br>No British voice found. On iPhone: Settings → Accessibility → Spoken Content → Voices → English → add a UK voice (e.g. Daniel, Kate).') : 'Speech synthesis is not supported here.';
    };
    $('#update').onclick = function () {
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
        navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.update(); });
        this.textContent = 'Checking… reopen the app in a moment';
      }
    };
    $('#reset').onclick = function () {
      if (!confirm('Delete all progress, streak and review queue?')) return;
      if (!confirm('Are you sure? This cannot be undone.')) return;
      var keep = S.settings; S = fresh(); S.settings = keep; save(); progress();
    };
  }

  /* ---------------- boot ---------------- */
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' && view && view.type === 'short' && view.answered && view.entries[view.i].kind !== 'card') {
      var n = $('#next'); if (n && document.activeElement && document.activeElement.tagName !== 'BUTTON') { ev.preventDefault(); n.click(); }
    }
  });
  window.addEventListener('hashchange', route);
  route();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline support unavailable */ });
    });
    var reloaded = false, hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (reloaded || !hadController || (view && !view.finished && (view.type !== 'short' || view.results.length))) return;
      reloaded = true; location.reload();
    });
  }
})();
