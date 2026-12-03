/* Legwork: the demo is the product, as a chat in Ezra AI's frame.
   Each step is a message already typed into the composer; Send runs it. Legwork replies with its work log (the run's
   own times) and what that step produced, ending in the story. Steps 1–5 replay the real run with its real timestamps
   and costs. Filing from the room's answers is live and paid, and only ever happens from Send, after approval. */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mainEl = $('#main'), scrollEl = $('#scroll'), welcomeEl = $('#welcome'), msgsEl = $('#messages');
  const formEl = $('#composer'), promptEl = $('#prompt'), sendEl = $('#send'), chipsEl = $('#chips'), hintEl = $('#hint');
  const footEl = $('#foot'), actEl = $('#activity'), metersEl = $('#meters'), listEl = $('#list');
  const titleEl = $('#title'), statusEl = $('#status'), dotEl = $('#dot');
  /* A hosted, view-only copy carries its assignment in the page. There is no server behind it, so nothing can be filed. */
  const DATA = (($('#data') || {}).textContent || '').trim(), VIEW = !!DATA;
  let ID = location.pathname.split('/').filter(Boolean)[1] || null;   // at / the demo opens the newest assignment
  const TZ = 'America/New_York';

  let A = null;          // the assignment
  let done = 0;          // how many of the actions below have run
  let epoch = 0;         // bumps on every render; stale timers check it
  let busy = false, busyAt = 0, lastErr = '', liveFrom = 0, roomOpenedAt = 0;
  let filingList = null, filingTime = null, readingEl = null;

  /* ---------------- small helpers ---------------- */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }
  const SVG = 'http://www.w3.org/2000/svg';
  function icon(name, cls) {
    const s = document.createElementNS(SVG, 'svg'), u = document.createElementNS(SVG, 'use');
    s.setAttribute('aria-hidden', 'true');
    if (cls) s.setAttribute('class', cls);
    u.setAttribute('href', '#i-' + name);
    s.append(u);
    return s;
  }
  const fill = (el, ...kids) => el.replaceChildren(...kids.flat().filter(k => k != null && k !== false));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const later = (ms, fn) => { const ep = epoch; setTimeout(() => { if (ep === epoch) fn(); }, reduce ? 0 : ms); };
  const reveal = (els, gap, start) => els.forEach((el, i) => el && later((start || 0) + i * gap, () => el.classList.add('on')));
  const money = v => '$' + (Number(v) || 0).toFixed(2);
  const clock = (iso, secs) => iso ? new Date(iso).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', second: secs ? '2-digit' : undefined }) : '';
  const dayOnly = iso => iso ? new Date(iso).toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric' }) : '';
  const day = iso => iso ? dayOnly(iso) + ', ' + clock(iso) : '';
  function span(a, b) {
    const x = clock(a), y = clock(b || a);
    if (!x) return '';
    if (x === y) return x;
    return (x.slice(-2) === y.slice(-2) ? x.slice(0, -3) : x) + '–' + y;
  }
  const lower = s => String(s || '').trim().replace(/^./, c => c.toLowerCase()).replace(/[.…]+$/, '');
  const mmss = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  const elapsed = () => mmss(Math.floor((performance.now() - busyAt) / 1000));
  function excerpt(t, max) {
    t = String(t || '').trim();
    if (t.length <= max) return t;
    const cut = t.lastIndexOf('. ', max);
    return (cut > max * .45 ? t.slice(0, cut + 1) : t.slice(0, t.lastIndexOf(' ', max))) + ' …';
  }
  const sentences = t => String(t || '').match(/[^.!?]+[.!?]+["”’)]*(\s+|$)|[^.!?]+$/g) || [];
  function typewrite(el, text, cps) {
    const ep = epoch;
    if (reduce) { el.textContent = text; return; }
    let i = 0;
    el.classList.add('typing');
    (function step() {
      if (ep !== epoch) return;
      i = Math.min(text.length, i + 2);
      el.textContent = text.slice(0, i);
      if (i < text.length) setTimeout(step, 2000 / cps); else el.classList.remove('typing');
    })();
  }

  /* ---------------- reading the run ---------------- */
  const story = () => { const p = A.pick || {}; return (p.candidates || [])[p.chosen || 0] || {}; };
  const gap = () => (A.gaps || [])[0] || { expected: {}, heard: {}, counts: {}, n: 0, gap: 0, expected_top: {} };
  const wave = i => (A.waves || [])[i] || { rows: [], questionnaire: { questions: [] } };
  const qs = w => (w && w.questionnaire && w.questionnaire.questions) || [];
  const qOf = (w, label) => qs(w).find(q => q.label === label) || qs(w)[0] || { options: {} };
  const openOf = w => (qs(w).find(q => q.type === 'open') || {}).label;
  function opts(q) { const o = q && q.options; return Array.isArray(o) ? o.map((t, i) => [String(i + 1), t]) : Object.entries(o || {}); }
  const said = (r, label) => { const v = ((r || {}).answers || {})[label]; return v == null ? '' : String(v); };
  const tally = (rows, label, code) => rows.filter(r => said(r, label) === String(code)).length;
  const domain = s => String(s.domain || '').replace(/^www\./, '');
  const outlets = () => new Set((A.sources || []).map(domain).filter(Boolean)).size;
  const studentsN = () => wave(0).rows.length || gap().n || 10;
  const realWord = n => (A.rehearsal ? 'simulated room answer' : 'real answer') + (n === 1 ? '' : 's');
  const place = () => String(A.beat || '').split(':')[0].trim() || 'Assignment';
  const audience = () => String(A.audience || 'the people it affects').replace(/\s*\(.*\)\s*$/, '');
  const brief = () => 'Cover ' + String(A.beat || 'this town').replace(/\.$/, '') + '. Find the local story that never asked '
    + audience() + ', then go ask them.';
  const planned = () => ((A.expect || {}).questions || []).length;

  /* The run's own log, as it was written, minus tool-call noise. Repeats keep their latest time. */
  const NOISE = /^Calling Flashpoint|^Biggest surprise|^Rewriting the draft|^Read \d+ news items|^Comparing what it heard/;
  function log(stages, keep) {
    const seen = new Map();
    (A.events || []).forEach(e => {
      if (stages.indexOf(e.stage) < 0 || NOISE.test(e.message || '') || (keep && !keep.test(e.message || ''))) return;
      seen.delete(e.message); seen.set(e.message, e);
    });
    return Array.from(seen.values()).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  }
  const lastAt = (stages, keep) => { const l = log(stages, keep); return l.length ? l[l.length - 1].at : null; };
  const costIn = e => { const m = /\$(\d+(?:\.\d+)?) reserved/.exec(e.message || ''); return m ? Number(m[1]) : 0; };
  const costOf = stages => (A.events || []).filter(e => stages.indexOf(e.stage) >= 0).reduce((s, e) => s + costIn(e), 0);
  function roomBuildCost() {
    let s = 0;
    for (const e of A.events || []) {
      if (e.stage !== 'room') continue;
      s += costIn(e);
      if (/Room survey is live/.test(e.message || '')) break;
    }
    return s;
  }
  function follow() {
    const w = wave(1), q = qs(w).find(x => x.type !== 'open') || {}, ol = openOf(w), n = w.rows.length;
    const items = opts(q).map(([code, text]) => ({ code, text, k: tally(w.rows, q.label, code) }));
    const top = items.slice().sort((a, b) => b.k - a.k)[0];
    const row = top && ol && w.rows.find(r => said(r, q.label) === top.code && said(r, ol).length > 40);
    return { q, items, top, n, quote: row ? said(row, ol) : '' };
  }
  function roomUrl() {
    const u = (A.room || {}).public_url;
    return u && /^https:\/\/flashpointopinions\.com\//.test(u) ? u : null;
  }
  /* What the QR code opens: the hosted phone page when there is one, which then opens the survey; otherwise the survey itself. */
  function qrUrl() {
    const s = (A.room || {}).scan_url;
    return roomUrl() && s && /^https:\/\/[a-z0-9-]+\.vercel\.app\/scan$/.test(s) ? s : roomUrl();
  }

  /* ---------------- the steps: each is one message you send ---------------- */
  const ROOM_KEEP = /Room survey built|Room survey is live/;
  const FILE_KEEP = /have answered|Rewriting the story|Filed with/;
  const ACTIONS = [
    { key: 'send', stages: ['scan', 'pick'],
      ask: () => brief(),
      chips: () => [['Budget ' + money((A.limits || {}).report || 5)], ['Asks through Flashpoint']],
      answer: () => ['I read ' + (A.sources || []).length + ' local stories from ' + outlets() + ' outlets, all published this month. '
        + 'The one that never asked ' + audience() + ': ', h('b', null, story().headline || ''), '.'],
      view: live => vNews(live) },
    { key: 'lock', stages: ['expect'],
      ask: () => 'Before you ask anyone, write down what you expect ' + audience() + ' to say, and lock it.',
      chips: () => [['Free']],
      answer: () => 'Locked, before anyone answered. I plan ' + planned() + ' questions, and every guess gets graded against what people actually say.',
      view: live => vGuess(live) },
    { key: 'survey', stages: ['wave_1', 'surprise'],
      ask: () => 'Test your questions on ' + studentsN() + ' simulated students first.',
      chips: () => [[money(costOf(['wave_1'])) + ' on Flashpoint'], ['Simulated', 'sim']],
      cost: () => money(costOf(['wave_1'])) + ' on Flashpoint',
      answer: () => studentsN() + ' simulated students answered through Flashpoint. They only test the questions, and my guess was off by '
        + Math.round(gap().gap) + ' points.',
      view: live => vSurvey(live) },
    { key: 'follow', stages: ['wave_2'],
      ask: () => 'Call the same ' + studentsN() + ' back and ask them why.',
      chips: () => [[money(costOf(['wave_2'])) + ' on Flashpoint'], ['Simulated', 'sim']],
      cost: () => money(costOf(['wave_2'])) + ' on Flashpoint',
      answer: () => { const f = follow(); return f.top ? 'I called the same ' + f.n + ' back. ' + f.top.k + ' of ' + f.n + ' gave one reason: ' + lower(f.top.text) + '.' : 'I called the same ' + f.n + ' back to ask why.'; },
      view: live => vFollow(live) },
    { key: 'write', stages: ['draft'],
      ask: () => 'Write the draft.',
      chips: () => [['No Flashpoint cost']],
      answer: () => 'Here’s the draft, from the news and the simulated answers only. It says so up front, and every quote matches a stored answer word for word.',
      view: live => vPaper(A.draft, 'draft', { type: live }) },
    { key: 'room', stages: ['room'], keep: ROOM_KEEP,
      ask: () => 'Ask the room.',
      chips: () => [['Survey published for ' + money(roomBuildCost())]],
      cost: () => 'Survey published for ' + money(roomBuildCost()),
      answer: () => roomUrl() ? 'Your turn. Simulated students only tested the questions. The story gets filed from real people, and that’s you.'
        : 'The room survey is not published yet.',
      view: live => roomCard(live) },
    { key: 'file', stages: ['room', 'filed'], keep: FILE_KEEP, at: () => A.filed && A.filed.written_at,
      ask: () => 'File the story from this room’s answers.',
      chips: () => [[A.rehearsal ? 'Rehearsal: nothing is paid' : 'One paid read, about $0.50', 'real'], ['Needs 3 or more answers']],
      cost: () => A.rehearsal ? 'Rehearsal: nothing paid' : 'One paid Flashpoint read',
      answer: () => { const n = A.filed.n_real; return A.rehearsal ? 'Filed from ' + n + ' simulated room answers, as a rehearsal. Highlighted is what changed.'
        : 'Filed from ' + n + ' real answers in this room. Highlighted is what changed when you answered, and the blue quotes are yours.'; },
      view: live => vPaper(A.filed, 'filed', { marks: live }) }
  ];
  const LAST = ACTIONS.length - 1;   // the File step

  /* ---------------- the conversation ---------------- */
  // A rehearsal's room is simulated, but the server's wording says "real": the log says what it was.
  const said_ = m => A.rehearsal ? String(m || '').replace(/\breal (people|respondents|answers)\b/gi, 'simulated $1') : m;
  const logLine = e => h('li', null, h('time', null, clock(e.at, true)), h('span', null, excerpt(said_(e.message), 140)));
  const label = () => h('div', { class: 'message-label' }, icon('lw', 'assistant-mark brand-mark'), 'Legwork');
  const userMsg = (text, live) => h('div', { class: 'message user' + (live ? ' live' : '') }, h('div', { class: 'message-content' }, text));

  /* The work log: Legwork's own steps for this message, with the time each happened. */
  function workLog(i, live) {
    const a = ACTIONS[i], lines = log(a.stages, a.keep), items = lines.slice(-8).map(logLine);
    const when = span(lines.length && lines[0].at, lines.length && lines[lines.length - 1].at);
    const dot = h('span', { class: 'reasoning-dot' + (live ? ' live' : '') }), title = h('b', null, live ? 'Working…' : 'Work log');
    const note = i === LAST ? (A.rehearsal ? 'Rehearsal: the room’s answers were simulated. Nothing was paid.' : 'Read live from the room’s answers.')
      : 'Replayed from the run on ' + dayOnly(A.created_at) + ', at the time each step happened.';
    const d = h('details', { class: 'reasoning', open: live || null },
      h('summary', null, dot, title, h('span', null, lines.length + (lines.length === 1 ? ' step' : ' steps') + (when ? ', ' + when : '')), icon('chevron', 'reasoning-chevron')),
      h('div', { class: 'reasoning-content' }, h('p', { class: 'reasoning-note' }, note), h('ol', { class: 'log' }, items)));
    d.parts = { dot, title, items };
    return d;
  }
  function assistantMsg(i, live) {
    const a = ACTIONS[i], wl = workLog(i, live);
    const ans = h('p', { class: 'answer' }, a.answer());
    const at = a.at ? a.at() : lastAt(a.stages, a.keep);
    const acts = h('div', { class: 'message-actions' }, at ? h('span', null, icon('check'), 'Done ' + clock(at)) : null, a.cost ? h('span', null, a.cost()) : null);
    const body = h('div', { class: 'message-body' }, ans);
    const el = h('div', { class: 'message assistant' }, label(), wl, body, acts);
    if (!live) { wl.parts.items.forEach(x => x.classList.add('on')); body.append(a.view(false)); return el; }
    // Live: the log streams in, folds away, then the result arrives.
    ans.classList.add('rv'); acts.classList.add('rv');
    const t = 300 + wl.parts.items.length * 320 + 400;
    reveal(wl.parts.items, 320, 300);
    later(t, () => {
      wl.parts.dot.classList.remove('live'); wl.parts.title.textContent = 'Work log'; wl.open = false;
      ans.classList.add('on');
      body.append(a.view(true));   // the result runs its own timing from here
      later(500, () => acts.classList.add('on'));
    });
    return el;
  }
  /* Filing, while it runs: the server's own log, live. */
  function busyMsg() {
    filingList = h('ol', { class: 'log' });
    filingTime = h('span', null, elapsed());
    readingEl = h('span', null, 'Reading the room’s answers… ' + elapsed());
    const d = h('details', { class: 'reasoning', open: true },
      h('summary', null, h('span', { class: 'reasoning-dot live' }), h('b', null, 'Working…'), filingTime, icon('chevron', 'reasoning-chevron')),
      h('div', { class: 'reasoning-content' }, h('p', { class: 'reasoning-note' }, A.rehearsal ? 'Rehearsal: the room’s answers are simulated. Nothing is paid.'
        : 'Live: one paid read of the room’s answers, then a rewrite. Usually 20 to 40 seconds.'), filingList));
    syncFilingLog();
    return h('div', { class: 'message assistant' }, label(), d, h('p', { class: 'answer' }, readingEl),
      h('div', { class: 'dots', 'aria-hidden': 'true' }, h('span'), h('span'), h('span')));
  }
  function syncFilingLog() {
    if (!filingList) return;
    const fresh = (A.events || []).slice(liveFrom);
    while (filingList.children.length < fresh.length) {
      const li = logLine(fresh[filingList.children.length]);
      filingList.append(li);
      setTimeout(() => li.classList.add('on'), 30);
    }
  }
  function renderMessages(liveIdx) {
    const empty = done === 0 && !busy;
    mainEl.classList.toggle('is-empty', empty);
    welcomeEl.hidden = !empty;
    const out = [];
    let anchor = null;
    for (let i = 0; i < done; i++) {
      anchor = userMsg(ACTIONS[i].ask(), i === liveIdx);
      out.push(anchor, assistantMsg(i, i === liveIdx));
    }
    if (busy) {
      anchor = userMsg(done > LAST ? 'File it again from the latest answers.' : ACTIONS[LAST].ask(), true);
      out.push(anchor, busyMsg());
    }
    fill(msgsEl, out);
    // Keep the newest message you sent at the top, like any chat: the reply below it gets room to grow into.
    const last = out[out.length - 1];
    if (last && anchor) last.style.minHeight = Math.max(0, scrollEl.clientHeight - anchor.offsetHeight - 130) + 'px';
    const top = anchor ? Math.max(0, anchor.offsetTop - 18) : 0;
    scrollEl.scrollTo({ top, behavior: (liveIdx >= 0 || busy) && !reduce ? 'smooth' : 'auto' });
  }

  /* ---------------- results: what each step produced ---------------- */
  function vNews(live) {
    const p = A.pick || {}, cands = p.candidates || [], ci = p.chosen || 0, st = cands[ci] || {};
    const mine = new Set(st.source_ids || []), cand = new Set(cands.flatMap(c => c.source_ids || []));
    const tiles = (A.sources || []).map(s => h('a', { class: 'tile' + (mine.has(s.id) ? ' mine' : cand.has(s.id) ? ' cand' : ''), href: s.url, target: '_blank', rel: 'noopener' },
      h('span', { class: 'tile-src' }, domain(s)), h('span', { class: 'tile-t' }, s.title || s.url)));
    const grid = h('div', { class: 'tiles' }, tiles);
    const others = cands.filter((_, i) => i !== ci).map(c => h('li', null, h('s', null, c.headline)));
    const pick = h('article', { class: 'pick' },
      h('p', { class: 'pick-tag' }, icon('pin'), 'Picked, out of ' + cands.length + ' candidates'),
      h('h3', null, st.headline || ''),
      h('p', { class: 'pick-what' }, sentences(st.what_happened).slice(0, 2).join('').trim()),
      st.missing_voice ? h('p', { class: 'pick-miss' }, h('b', null, 'Missing from the coverage. '), st.missing_voice) : null,
      others.length ? h('ul', { class: 'pick-others' }, others) : null);
    const el = h('div', { class: 'v-news' }, pick,
      h('p', { class: 'srcs-head' }, 'What it read. Facts in the story come only from these.'), grid);
    if (live) {
      later(60, () => pick.classList.add('on'));
      later(1100, () => pick.classList.add('crossed'));
      reveal(tiles, 40, 700);
      later(1000 + tiles.length * 40, () => grid.classList.add('judged'));
    } else { pick.classList.add('on', 'crossed'); tiles.forEach(x => x.classList.add('on')); grid.classList.add('judged'); }
    return el;
  }
  function bar(cls, pct) { const i = h('i'); return { el: h('span', { class: 'bar ' + cls }, i), i, pct: clamp(Number(pct) || 0, 0, 100) }; }
  const grow = bars => bars.forEach(b => { b.i.style.width = b.pct + '%'; });
  function vGuess(live) {
    const g = gap(), q = ((A.expect || {}).questions || []).find(x => x.label === g.label) || {}, top = String((g.expected_top || {}).code);
    const bars = [];
    const rows = opts(q).map(([code, text], i) => {
      const pct = (g.expected || {})[code] != null ? g.expected[code] : (q.expected_pct || [])[i];
      const b = bar('guess', pct); bars.push(b);
      return h('div', { class: 'opt' + (code === top ? ' top' : '') }, h('span', { class: 'opt-t' }, text), b.el, h('span', { class: 'pct' }, Math.round(b.pct) + '%'));
    });
    const sha = String(A.expect_sha256 || '').slice(0, 12);
    const seal = h('div', { class: 'seal' }, icon('lock'),
      h('div', null, h('b', null, 'Locked at ' + clock((A.expect || {}).written_at, true)), h('span', null, sha ? 'SHA-256 ' + sha + '…' : 'Before anyone answered')));
    const el = h('div', { class: 'card v-guess' }, h('h3', { class: 'card-title' }, q.text || g.text || ''), h('div', { class: 'opts' }, rows),
      h('p', { class: 'legend' }, h('span', { class: 'lg-guess' }, 'What it expects')), seal);
    if (live) { later(200, () => grow(bars)); later(1300, () => seal.classList.add('on')); } else { grow(bars); seal.classList.add('on'); }
    return el;
  }
  function vSurvey(live) {
    const g = gap(), w = wave(0), q = qOf(w, g.label), t = g.expected_top || {}, n = g.n || w.rows.length, list = opts(q);
    const k = (g.counts || {})[t.code] != null ? g.counts[t.code] : tally(w.rows, g.label, t.code);
    const textOf = code => (list.find(o => o[0] === code) || [])[1] || 'No answer';
    const studs = w.rows.map((r, i) => {
      const c = said(r, g.label);
      return h('li', { class: 'stu' + (c === String(t.code) ? ' same' : '') }, h('span', { class: 'stu-n' }, 'Simulated student ' + (i + 1)), h('span', { class: 'stu-a' }, textOf(c)));
    });
    const bars = [];
    const rows = list.map(([code, text]) => {
      const gb = bar('guess', (g.expected || {})[code]), hb = bar('heard', (g.heard || {})[code]); bars.push(gb, hb);
      return h('div', { class: 'opt two' + (code === String(t.code) ? ' top' : '') }, h('span', { class: 'opt-t' }, text),
        h('span', { class: 'pair' }, gb.el, hb.el), h('span', { class: 'pct' }, h('span', null, Math.round(gb.pct) + '%'), h('b', null, Math.round(hb.pct) + '%')));
    });
    const struck = h('span', { class: 'struck' }, t.pct + '%');
    const punch = h('p', { class: 'punch' }, 'It guessed ', struck, ' would say “' + lower(t.option) + '.” ', h('b', null, k + ' in ' + n), ' did.');
    const off = h('p', { class: 'off' }, 'Off by ' + Math.round(g.gap) + ' points');
    const el = h('div', { class: 'card v-survey' }, h('ol', { class: 'studs' }, studs), h('div', { class: 'verdict' }, punch, off),
      h('div', { class: 'opts' }, rows, h('p', { class: 'legend' }, h('span', { class: 'lg-guess' }, 'Its guess'), h('span', { class: 'lg-heard' }, 'What simulated students said'))));
    if (live) {
      reveal(studs, 70, 80);
      later(900, () => punch.classList.add('on'));
      later(1100, () => grow(bars));
      later(1800, () => struck.classList.add('on'));
      later(2300, () => off.classList.add('on'));
    } else { studs.forEach(x => x.classList.add('on')); punch.classList.add('on'); grow(bars); struck.classList.add('on'); off.classList.add('on'); }
    return el;
  }
  function vFollow(live) {
    const f = follow(), bars = [];
    const rows = f.items.map(it => {
      const b = bar('heard', f.n ? it.k / f.n * 100 : 0); bars.push(b);
      return h('div', { class: 'opt' + (it === f.top ? ' top' : '') }, h('span', { class: 'opt-t' }, it.text), b.el, h('span', { class: 'pct' }, it.k + ' of ' + f.n));
    });
    const quote = f.quote ? h('figure', { class: 'say' }, h('blockquote', null, '“' + excerpt(f.quote, 240) + '”'), h('figcaption', null, 'A simulated student, on the follow-up')) : null;
    const el = h('div', { class: 'card v-follow' }, h('h3', { class: 'card-title' }, f.q.text || ''), h('div', { class: 'opts' }, rows), quote);
    if (live) { later(200, () => grow(bars)); if (quote) later(1200, () => quote.classList.add('on')); } else { grow(bars); if (quote) quote.classList.add('on'); }
    return el;
  }

  /* The story, as a document. Filed stories highlight what real people put there. */
  const REAL_LINE = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|half|most|all) of (the )?\d+\b|\breal (people|respondents|responses|answers)\b/i;
  function copy(text, filed) {
    if (!filed) return [text];
    return sentences(text).map(s => REAL_LINE.test(s) && !/synthetic|simulat/i.test(s) ? h('mark', { class: 'mk' }, s) : s);
  }
  function pull(q, real) {
    const id = String(q.response_id || '').replace(/^rehearsal-/, '').slice(0, 8);
    return h('figure', { class: 'pull' + (real ? ' real' : '') }, h('blockquote', null, '“' + excerpt(q.text, 260) + '”'),
      h('figcaption', null, h('span', null, real ? (A.rehearsal ? 'A simulated room answer (rehearsal)' : 'A real person in this room') : 'A simulated student, from the pre-test'),
        h('span', { class: 'check' }, icon('check'), 'Matches answer ' + id + ' word for word')));
  }
  function compareChart() {
    const c = ((A.room || {}).comparison || [])[0];
    if (!c || !c.real) return null;
    const bars = [];
    const rows = Object.entries(c.options || {}).map(([code, text]) => {
      const sb = bar('sim', ((c.synthetic || {}).pct || {})[code]), rb = bar('real', (c.real.pct || {})[code]); bars.push(sb, rb);
      return h('div', { class: 'opt two' }, h('span', { class: 'opt-t' }, text), h('span', { class: 'pair' }, sb.el, rb.el),
        h('span', { class: 'pct' }, h('span', null, Math.round(sb.pct) + '%'), h('b', null, Math.round(rb.pct) + '%')));
    });
    grow(bars);
    return h('section', { class: 'cmpc' }, h('h4', null, c.text),
      h('p', { class: 'legend' }, h('span', { class: 'lg-sim' }, 'Simulated students'), h('span', { class: 'lg-real' }, (A.rehearsal ? 'Simulated room' : 'Real people') + ', ' + c.real.n + ' answered')),
      h('div', { class: 'opts' }, rows));
  }
  function vPaper(s, kind, o) {
    s = s || {};
    const filed = kind === 'filed', n = filed ? s.n_real : studentsN();
    const stat = h('p', { class: 'doc-status' }, icon(filed ? 'people' : 'doc'),
      filed ? 'Filed from ' + n + ' ' + realWord(n) + ' in this room' : 'Draft, written from ' + n + ' simulated students. No real person has answered yet.');
    const head = h('h1', null, o.type ? '' : (s.headline || ''));
    const quotes = (s.quotes || []).slice(0, 2).map(q => pull(q, filed));
    const paras = [s.lede].concat(s.body || []).filter(Boolean)
      .map((t, i) => h('p', { class: 'copy' }, i === 0 ? h('span', { class: 'dl' }, place().split(',')[0].toUpperCase() + ' — ') : null, copy(t, filed)));
    const body = [];
    paras.forEach((p, i) => { body.push(p); if (i === 1 && quotes[0]) body.push(quotes[0]); if (i === 3 && quotes[1]) body.push(quotes[1]); });
    if (paras.length < 2) body.push(...quotes);
    const changed = filed && s.what_changed ? h('aside', { class: 'changed' }, h('b', null, A.rehearsal ? 'What changed after the room answered' : 'What changed when real people answered'), h('p', null, s.what_changed)) : null;
    const evh = (s.expected_vs_heard || []).length ? h('section', { class: 'evh' }, h('h4', null, 'What it expected, and what it heard'),
      h('dl', null, s.expected_vs_heard.map(p => [h('dt', null, p.expected), h('dd', null, p.heard)]))) : null;
    const ids = new Set(story().source_ids || []);
    const srcs = (A.sources || []).filter(x => ids.has(x.id));
    const rest = [filed ? compareChart() : null, evh,
      s.next_question ? h('p', { class: 'nextq' }, h('b', null, 'Next question. '), s.next_question) : null,
      srcs.length ? h('p', { class: 'srcs' }, 'Sources: ', srcs.map((x, i) => [i ? ', ' : '', h('a', { href: x.url, target: '_blank', rel: 'noopener' }, domain(x))])) : null].filter(Boolean);
    const after = [h('p', { class: 'dek' }, s.dek || ''),
      h('p', { class: 'byline' }, h('span', null, 'By Legwork, an AI reporter'), h('time', null, day(s.written_at))), changed].concat(body, rest).filter(Boolean);
    const doc = h('article', { class: 'doc' + (filed ? ' filed' : '') }, stat,
      h('div', { class: 'doc-body' }, h('p', { class: 'kicker' }, place()), head, after));
    if (o.type) {
      after.forEach(x => x.classList.add('rv'));
      typewrite(head, s.headline || '', 48);
      reveal(after, 160, Math.min(2600, (s.headline || '').length * 21) + 150);
    }
    const marks = [...doc.querySelectorAll('mark.mk')];
    if (filed && o.marks) marks.forEach((m, i) => later(700 + i * 260, () => m.classList.add('on')));
    else marks.forEach(m => m.classList.add('on'));
    return doc;
  }
  function roomCard(live) {
    const url = qrUrl(), qr = h('div', { class: 'room-qr' });
    if (url && window.QR) {
      const svg = new DOMParser().parseFromString(window.QR.svg(url), 'image/svg+xml').documentElement;
      if (svg && svg.nodeName === 'svg') qr.append(document.importNode(svg, true));
    }
    const timer = h('b', null, '0:00');
    const el = h('div', { class: 'room' }, url ? qr : null,
      h('div', null, h('h3', null, 'Your turn'),
        h('p', { class: 'room-p' }, url ? 'Scan to answer. Three questions, about 40 seconds, no names.' : 'The room survey is not published yet.'),
        url ? h('p', { class: 'room-url' }, url.replace(/^https:\/\//, '')) : null,
        h('p', { class: 'room-open' }, h('i', { 'aria-hidden': 'true' }), 'Open for ', timer)));
    const ep = epoch, t0 = roomOpenedAt || (roomOpenedAt = performance.now());
    (function tick() { if (ep !== epoch) return; timer.textContent = mmss(Math.floor((performance.now() - t0) / 1000)); setTimeout(tick, 500); })();
    // The QR is the call to action: while it's the latest reply, scroll until the whole card shows above the composer.
    const show = () => {
      if (done !== LAST || busy || !el.isConnected) return;
      const top = el.offsetTop + el.offsetHeight + 16 - scrollEl.clientHeight;
      if (top > scrollEl.scrollTop) scrollEl.scrollTo({ top, behavior: live && !reduce ? 'smooth' : 'auto' });
    };
    if (live) later(80, () => { el.classList.add('on'); show(); }); else { el.classList.add('on'); later(0, show); }
    return el;
  }

  /* ---------------- the composer: the next step, already typed ---------------- */
  function fit() { promptEl.style.height = 'auto'; promptEl.style.height = Math.min(180, promptEl.scrollHeight) + 'px'; }
  function renderComposer() {
    fill(chipsEl);
    sendEl.classList.remove('people');
    formEl.classList.remove('ready');
    if (busy) {
      promptEl.value = ''; promptEl.placeholder = 'Legwork is filing. The story rewrites itself when it’s done.';
      sendEl.disabled = true; hintEl.textContent = '';
    } else if (done <= LAST) {
      const a = ACTIONS[done], file = done === LAST, off = file && (VIEW || !roomUrl());
      promptEl.value = a.ask(); promptEl.placeholder = '';
      fill(chipsEl, a.chips().map(([t, c]) => h('span', { class: 'chip' + (c ? ' ' + c : '') }, t)));
      sendEl.disabled = off;
      sendEl.classList.toggle('people', file);
      sendEl.setAttribute('aria-label', file ? 'Send: file from real answers' : 'Send');
      formEl.classList.toggle('ready', !off);
      hintEl.textContent = file ? (VIEW ? 'View-only copy: filing happens live at the pitch' : off ? 'Publish the room survey first' : 'Send asks before it pays') : 'Enter to send';
    } else {
      promptEl.value = ''; promptEl.placeholder = 'Filed. Start a new assignment, or refile once more people answer.';
      sendEl.disabled = true; hintEl.textContent = '';
      fill(chipsEl, h('button', { class: 'text-button', type: 'button', onclick: () => go(0, false) }, 'Start over'),
        VIEW ? null : h('button', { class: 'text-button', type: 'button', onclick: fileStory }, 'Refile from the latest answers'));
    }
    actEl.textContent = lastErr ? 'Not filed. ' + lastErr : '';
    actEl.className = 'activity' + (lastErr ? ' err' : '');
    const run = 'the run on ' + dayOnly(A.created_at);
    footEl.textContent = VIEW && done >= LAST ? 'View-only copy' : done === 0 ? 'Steps 1–5 replay ' + run + '. Filing is live.'
      : done < LAST ? 'Replaying ' + run : done === LAST ? 'Filing is live and paid. It asks first.' : '';
    fit();
  }

  /* ---------------- sidebar and top bar ---------------- */
  function meter(name, v, cap) {
    const i = h('i');
    i.style.width = clamp(v / (cap || 1) * 100, 0, 100) + '%';
    return h('div', { class: 'meter' }, h('span', null, name), h('b', null, money(v), h('small', null, ' / ' + money(cap))), h('span', { class: 'meter-bar' }, i));
  }
  function renderChrome() {
    const L = A.limits || {}, S = A.spent || {};
    const rep = done >= 4 ? (S.report != null ? Number(S.report) : costOf(['wave_1', 'wave_2'])) : done >= 3 ? costOf(['wave_1']) : 0;
    const room = done >= 6 ? (S.room != null ? Number(S.room) : roomBuildCost()) : 0;
    fill(metersEl, meter('Reporting', rep, L.report || 5), meter('Room survey', room, L.room || 3));
    fill(listEl, h('div', { class: 'chat-item active' }, icon('pin'), h('span', null, done ? place() : 'New assignment')));
    titleEl.textContent = done ? place() : 'Legwork';
    const st = busy ? 'Filing, live' : done === 0 ? 'Ready' : done < 6 ? 'Replaying the ' + dayOnly(A.created_at) + ' run'
      : done === 6 ? 'Room survey is live' : 'Filed at ' + clock(A.filed && A.filed.written_at);
    statusEl.textContent = st + (VIEW ? ', view-only copy' : '');
    dotEl.classList.toggle('live', busy || done === 6);
  }

  /* ---------------- moving through it ---------------- */
  function go(n, live) {
    n = clamp(n, 0, A.filed ? LAST + 1 : LAST);
    epoch++;
    if (n < 6) roomOpenedAt = 0;
    if (live) lastErr = '';
    done = n;
    renderMessages(live ? n - 1 : -1);
    renderComposer();
    renderChrome();
    history.replaceState(null, '', '#' + n);
    if (live && done < LAST) sendEl.focus({ preventScroll: true });
  }
  function act(i) {
    if (busy || i !== done) return;
    if (i === LAST) return fileStory();
    go(i + 1, true);
  }
  function forward() {
    if (busy) return;
    if (done < LAST) act(done);
    else if (done === LAST && A.filed) go(LAST + 1, true);   // show the filed story; filing itself is only ever Send
  }
  function rerender() { epoch++; renderMessages(-1); renderComposer(); renderChrome(); }

  /* ---------------- filing, live ---------------- */
  async function api(path, body) {
    const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Request failed (' + r.status + ')');
    return data;
  }
  function approve(body) {
    const d = $('#approve');
    $('#approve-body').textContent = body;
    return new Promise(res => {
      d.addEventListener('close', () => res(d.returnValue === 'ok'), { once: true });
      d.returnValue = '';
      d.showModal();   // focus starts on Cancel, so a stray key never approves a paid step
    });
  }
  function fail(msg) { lastErr = msg; rerender(); }
  async function fileStory() {
    if (busy || VIEW || done < LAST) return;
    if (!roomUrl()) return fail('Publish the room survey first, on the assignment page.');
    if (!A.rehearsal) {
      const ok = await approve('Legwork reads every answer this room has sent and rewrites the story from them. That’s one paid Flashpoint read, about $0.50. '
        + 'It needs at least 3 answers. Spent on the room so far: ' + money((A.spent || {}).room) + ' of ' + money((A.limits || {}).room) + '.');
      if (!ok) return;
    }
    const before = A.filed && A.filed.written_at;
    busy = true; lastErr = ''; busyAt = performance.now(); liveFrom = (A.events || []).length;
    rerender();
    const tick = setInterval(() => {
      const t = elapsed();
      if (filingTime) filingTime.textContent = t;
      if (readingEl) readingEl.textContent = 'Reading the room’s answers… ' + t;
    }, 1000);
    const stop = () => { clearInterval(tick); busy = false; filingList = filingTime = readingEl = null; };
    try {
      await api('/api/legwork/' + ID + '/room', { approve: true, step: 'file', params: {} });
    } catch (e) { stop(); return fail(e.message); }
    for (let i = 0; i < 400; i++) {
      await sleep(1300);
      let a;
      try { a = await api('/api/legwork/' + ID); } catch (e) { continue; }
      A = a;
      syncFilingLog();
      if (a.busy || a.status === 'running' || a.status === 'queued') continue;
      break;
    }
    stop();
    if (A.filed && A.filed.written_at !== before) go(LAST + 1, true);
    else fail(A.error || 'The story was not filed. Open the assignment page to see why.');
  }

  /* ---------------- keys and buttons ---------------- */
  function toggleFull() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  }
  formEl.addEventListener('submit', e => { e.preventDefault(); if (A && !busy && done <= LAST) act(done); });
  $('#new').addEventListener('click', () => { if (A && !busy) go(0, false); });
  $('#full').addEventListener('click', toggleFull);
  addEventListener('keydown', e => {
    if (done === 0 && e.target.closest && e.target.closest('#world-demo')) return;
    if (!A || $('#approve').open || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key, onControl = e.target.closest && e.target.closest('button, a, summary');
    if (k === 'ArrowRight' || k === 'PageDown' || ((k === 'Enter' || k === ' ') && !onControl)) { e.preventDefault(); forward(); }
    else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); if (!busy) go(done - 1, false); }
    else if (k === 'Home') { if (!busy) go(0, false); }
    else if (/^[0-7]$/.test(k)) { if (!busy) go(Number(k), false); }
    else if (k === 'f' || k === 'F') toggleFull();
  });

  /* ---------------- start ---------------- */
  /* At / the demo plays the newest assignment that has a story: real runs before rehearsals. */
  async function latest() {
    const list = (await api('/api/legwork')).filter(c => c.filed || c.status === 'drafted' || c.status === 'filed');
    list.sort((a, b) => (Number(!!a.rehearsal) - Number(!!b.rehearsal)) || String(b.updated).localeCompare(String(a.updated)));
    return list[0] ? list[0].id : null;
  }
  function halt(title, body, href, text) {
    mainEl.classList.remove('is-empty');
    welcomeEl.hidden = true;
    sendEl.disabled = true;
    fill(msgsEl, h('div', { class: 'message assistant' }, label(), h('p', { class: 'answer' }, h('b', null, title + ' '), body),
      href ? h('a', { class: 'text-button', href }, text) : null));
  }
  async function start() {
    try {
      if (VIEW) { A = JSON.parse(DATA); ID = A.id; }
      else {
        if (!ID) ID = await latest();
        if (!ID) { location.replace('/assignments'); return; }
        A = await api('/api/legwork/' + ID);
      }
    } catch (e) { return halt('The demo could not be loaded.', e.message, VIEW ? null : '/assignments', 'See all assignments'); }
    if (!A.draft) return halt('This assignment is still reporting.', 'The demo opens once the draft is written.', '/legwork/' + ID + '/story', 'Watch it report');
    document.title = 'Legwork — ' + (story().headline || place());
    if (window.LegworkWorld) window.LegworkWorld.init(() => act(0));
    if (window.LegworkAtlas) window.LegworkAtlas.init(VIEW);
    const m = /^#(\d)$/.exec(location.hash);
    go(m ? Number(m[1]) : 0, false);
  }
  start();
})();
