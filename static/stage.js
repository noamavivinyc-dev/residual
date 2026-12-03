/* Legwork: the demo is the product.
   One app screen. Left: the assignment and Legwork's work, one step per click. Right: what that step produced,
   ending in the story. Steps 1–5 replay the real run with its real timestamps and costs. Filing from the room's
   answers is live and paid, and only ever happens from its button, after approval. */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const deskEl = $('#desk'), canvasEl = $('#canvas'), metersEl = $('#meters'), crumbEl = $('#crumb');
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
  const fill = (el, ...kids) => el.replaceChildren(...kids.flat().filter(k => k != null && k !== false));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const later = (ms, fn) => { const ep = epoch; setTimeout(() => { if (ep === epoch) fn(); }, reduce ? 0 : ms); };
  const reveal = (els, gap, start) => els.forEach((el, i) => el && later((start || 0) + i * gap, () => el.classList.add('on')));
  const money = v => '$' + (Number(v) || 0).toFixed(2);
  const clock = (iso, secs) => iso ? new Date(iso).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', second: secs ? '2-digit' : undefined }) : '';
  const day = iso => iso ? new Date(iso).toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric' }) + ', ' + clock(iso) : '';
  const lower = s => String(s || '').trim().replace(/^./, c => c.toLowerCase()).replace(/\.$/, '');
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

  /* The run's own log, as it was written, minus tool-call noise. Repeats keep their latest time. */
  const NOISE = /^Calling Flashpoint|^Biggest surprise|^Rewriting the draft|^Read \d+ news items|^Comparing what it heard/;
  function log(stages, keep) {
    const seen = new Map();
    (A.events || []).forEach(e => {
      if (stages.indexOf(e.stage) < 0 || NOISE.test(e.message || '') || (keep && !keep.test(e.message || ''))) return;
      seen.delete(e.message); seen.set(e.message, e);
    });
    return Array.from(seen.values());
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

  /* ---------------- the actions: each is one click ---------------- */
  const ROOM_KEEP = /Room survey built|Room survey is live/;
  const FILE_KEEP = /have answered|Rewriting the story|Filed with/;
  const ACTIONS = [
    { key: 'send', verb: 'Send', stages: ['scan', 'pick'],
      did: () => 'Read the news and picked a story',
      sum: () => 'Read ' + (A.sources || []).length + ' local stories from ' + outlets() + ' outlets. Picked “' + story().headline + '.”' },
    { key: 'lock', verb: 'Lock guess', stages: ['expect'],
      title: () => 'Lock a guess first',
      body: () => 'Before anyone answers, Legwork writes down what ' + audience() + ' will say. The story will show where it was wrong.',
      cost: () => 'Free',
      did: () => 'Locked its guess',
      sum: () => { const t = gap().expected_top || {}; return 'Guessed ' + t.pct + '% would say “' + lower(t.option) + '.”'; } },
    { key: 'survey', verb: 'Send survey', stages: ['wave_1', 'surprise'],
      title: () => 'Test the questions on ' + studentsN() + ' simulated students',
      body: () => 'A Flashpoint panel of fictional students answers its questions first. Simulated answers only sharpen the questions.',
      cost: () => money(costOf(['wave_1'])) + ' on Flashpoint',
      did: () => 'Heard from ' + studentsN() + ' simulated students',
      sum: () => { const g = gap(), t = g.expected_top || {}; return ((g.counts || {})[t.code] || 0) + ' of ' + g.n + ' said “' + lower(t.option) + '.” Off by ' + Math.round(g.gap) + ' points.'; } },
    { key: 'follow', verb: 'Send follow-up', stages: ['wave_2'],
      title: () => 'Call the same ' + studentsN() + ' back',
      body: () => 'Ask why, about the biggest surprise. Same panel, one follow-up.',
      cost: () => money(costOf(['wave_2'])) + ' on Flashpoint',
      did: () => 'Asked them why',
      sum: () => { const f = follow(); return f.top ? f.top.k + ' of ' + f.n + ': ' + lower(f.top.text) + '.' : ''; } },
    { key: 'write', verb: 'Write draft', stages: ['draft'],
      title: () => 'Write the story',
      body: () => 'From the news and the answers only. A quote has to match a stored answer word for word, or it is dropped.',
      cost: () => 'No Flashpoint cost',
      did: () => 'Wrote the draft',
      sum: () => 'It says up front that its answers so far are simulated.' },
    { key: 'room', verb: 'Ask the room', stages: ['room'], keep: ROOM_KEEP,
      title: () => 'Ask real people',
      body: () => 'Put the room survey on screen: three questions, anonymous, about 40 seconds.',
      cost: () => 'Published earlier for ' + money(roomBuildCost()),
      did: () => 'Opened the room survey',
      sum: () => roomUrl() ? 'Scan the code on screen to answer.' : 'The room survey is not published yet.' },
    { key: 'file', verb: 'File from real answers', stages: ['room', 'filed'], keep: FILE_KEEP,
      title: () => 'File from real answers',
      body: () => VIEW ? 'This is a view-only copy. At the pitch, this reads the room’s answers and rewrites the story from them.'
        : 'Reads every answer the room has sent, then rewrites the story from them. Needs at least 3.',
      cost: () => A.rehearsal ? 'Rehearsal: nothing is paid' : 'One paid read, about $0.50',
      did: () => 'Filed from ' + A.filed.n_real + ' ' + realWord(A.filed.n_real),
      at: () => A.filed && A.filed.written_at,
      sum: () => A.rehearsal ? 'The story now leads with what the (simulated) room said.' : 'The story now leads with what real people said.' }
  ];
  const LAST = ACTIONS.length - 1;   // the File action

  /* ---------------- the desk: assignment, route, next action ---------------- */
  function composer() {
    const sent = done > 0;
    return h('section', { class: 'cmp' + (sent ? ' sent' : '') },
      h('header', null, h('span', null, sent ? 'Assignment' : 'New assignment'), sent ? h('time', null, 'Sent ' + day(A.created_at)) : null),
      h('p', { class: 'cmp-text' }, brief()),
      h('div', { class: 'cmp-foot' },
        h('span', { class: 'chip' }, 'Budget ' + money((A.limits || {}).report || 5)),
        h('span', { class: 'chip' }, 'Asks through Flashpoint'),
        sent ? null : h('button', { class: 'lw-btn lw-go', type: 'button', onclick: () => act(0) }, 'Send')));
  }
  // A rehearsal's room is simulated, but the server's wording says "real": the log says what it was.
  const said_ = m => A.rehearsal ? String(m || '').replace(/\breal (people|respondents|answers)\b/gi, 'simulated $1') : m;
  const logLine = e => h('li', null, h('time', null, clock(e.at, true)), h('span', null, excerpt(said_(e.message), 120)));
  function entry(i, latest, live) {
    const a = ACTIONS[i], items = latest ? log(a.stages, a.keep).slice(-7).map(logLine) : [];
    const sum = h('p', { class: 'step-sum' }, a.sum());
    const el = h('section', { class: 'step done' + (latest ? ' latest' : '') },
      h('i', { class: 'step-dot', 'aria-hidden': 'true' }),
      h('header', null, h('h3', null, a.did()), h('time', null, clock(a.at ? a.at() : lastAt(a.stages, a.keep)))),
      items.length ? h('ol', { class: 'log' }, items) : null, sum);
    if (live) { reveal(items, 240, 150); later(250 + items.length * 240, () => sum.classList.add('on')); }
    else { items.forEach(x => x.classList.add('on')); sum.classList.add('on'); }
    el.ms = live ? 450 + items.length * 240 : 0;
    return el;
  }
  function card(i, wait) {
    const a = ACTIONS[i], file = a.key === 'file';
    const btn = h('button', { class: 'lw-btn lw-go' + (file ? ' lw-btn-people' : ''), type: 'button',
      disabled: file && (VIEW || !roomUrl()), onclick: () => act(i) }, a.verb);
    const el = h('section', { class: 'step next' + (wait ? ' wait' : '') },
      h('i', { class: 'step-dot', 'aria-hidden': 'true' }),
      h('div', { class: 'next-card' }, h('h3', null, a.title()), h('p', null, a.body()),
        file && lastErr ? h('p', { class: 'next-err' }, 'Not filed. ' + lastErr) : null,
        h('div', { class: 'next-foot' }, h('span', { class: 'cost' }, a.cost()), btn)));
    if (wait) later(wait, () => el.classList.remove('wait'));
    return el;
  }
  function endCard() {
    const f = A.filed || {};
    return h('section', { class: 'step next end' },
      h('i', { class: 'step-dot', 'aria-hidden': 'true' }),
      h('div', { class: 'next-card' }, h('h3', null, 'What it asks next'), h('p', null, f.next_question || ''),
        lastErr ? h('p', { class: 'next-err' }, 'Not refiled. ' + lastErr) : null,
        h('div', { class: 'next-foot' },
          h('button', { class: 'lw-btn lw-btn-quiet', type: 'button', onclick: () => go(0, false) }, 'Start over'),
          VIEW ? null : h('button', { class: 'lw-btn lw-btn-quiet', type: 'button', onclick: fileStory }, 'Refile from the latest answers'))));
  }
  function filing() {
    filingList = h('ol', { class: 'log' });
    filingTime = h('time', null, elapsed());
    const el = h('section', { class: 'step running' }, h('i', { class: 'step-dot', 'aria-hidden': 'true' }),
      h('header', null, h('h3', null, A.rehearsal ? 'Filing from simulated room answers' : 'Filing from real answers'), filingTime), filingList,
      h('p', { class: 'step-sum on' }, 'Running on the server. You can keep talking; the story rewrites itself when it’s done.'));
    syncFilingLog();
    return el;
  }
  function syncFilingLog() {
    if (!filingList) return;
    const fresh = (A.events || []).slice(liveFrom);
    while (filingList.children.length < fresh.length) {
      const li = logLine(fresh[filingList.children.length]);
      filingList.append(li);
      requestAnimationFrame(() => requestAnimationFrame(() => li.classList.add('on')));
    }
  }
  function renderDesk(liveIdx) {
    const route = h('div', { class: 'route' });
    let wait = 0;
    for (let i = 0; i < done; i++) { const e = entry(i, i === done - 1, i === liveIdx); route.append(e); wait = e.ms; }
    if (busy) route.append(filing());
    else if (done > 0 && done <= LAST) route.append(card(done, wait));
    else if (done > LAST) route.append(endCard());
    const hint = h('p', { class: 'desk-hint' }, h('kbd', null, '→'), ' next step ', h('kbd', null, '←'), ' back ', h('kbd', null, 'F'), ' full screen',
      VIEW ? '. View-only copy.' : '. Filing is only ever the button.');
    fill(deskEl, composer(), done > 0 || busy ? route : null, hint);
    requestAnimationFrame(() => { deskEl.scrollTop = deskEl.scrollHeight; });
  }

  /* ---------------- the canvas: what each step produced ---------------- */
  function vHero() {
    return h('section', { class: 'v-hero' },
      h('h1', { class: 'hero-h' }, 'An AI reporter that goes and asks.'),
      h('p', { class: 'hero-p' }, 'Give it a place. It reads the local news, finds the story that never asked the people it affects, asks them, and files.'),
      h('div', { class: 'ghost', 'aria-hidden': 'true' }, h('b'), h('i'), h('i'), h('i'), h('i'), h('i'), h('span', null, 'Your story appears here')));
  }
  function vNews(live) {
    const p = A.pick || {}, cands = p.candidates || [], ci = p.chosen || 0, st = cands[ci] || {};
    const mine = new Set(st.source_ids || []), cand = new Set(cands.flatMap(c => c.source_ids || []));
    const tiles = (A.sources || []).map(s => h('a', { class: 'tile' + (mine.has(s.id) ? ' mine' : cand.has(s.id) ? ' cand' : ''), href: s.url, target: '_blank', rel: 'noopener' },
      h('span', { class: 'tile-src' }, domain(s)), h('span', { class: 'tile-t' }, s.title || s.url)));
    const grid = h('div', { class: 'tiles' }, tiles);
    const others = cands.filter((_, i) => i !== ci).map(c => h('li', null, h('s', null, c.headline)));
    const pick = h('article', { class: 'pick' },
      h('p', { class: 'pick-tag' }, 'Picked, out of ' + cands.length + ' candidates'),
      h('h3', null, st.headline || ''),
      h('p', { class: 'pick-what' }, sentences(st.what_happened).slice(0, 2).join('').trim()),
      st.missing_voice ? h('p', { class: 'pick-miss' }, h('b', null, 'Missing from the coverage. '), st.missing_voice) : null,
      others.length ? h('ul', { class: 'pick-others' }, others) : null);
    const el = h('section', { class: 'v-news' },
      h('header', { class: 'v-head' }, h('h2', { class: 'v-h2' }, 'Read ' + tiles.length + ' local stories from ' + outlets() + ' outlets'),
        h('p', { class: 'v-sub' }, 'Published this month, cited and linked. Facts in the story come only from these.')),
      h('div', { class: 'news-grid' }, grid, pick));
    if (live) {
      const t = 150 + tiles.length * 45;
      reveal(tiles, 45, 150);
      later(t + 350, () => grid.classList.add('judged'));
      later(t + 900, () => pick.classList.add('on'));
      later(t + 1700, () => pick.classList.add('crossed'));
    } else { tiles.forEach(x => x.classList.add('on')); grid.classList.add('judged'); pick.classList.add('on', 'crossed'); }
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
    const seal = h('div', { class: 'seal' }, h('i', { class: 'lock', 'aria-hidden': 'true' }),
      h('div', null, h('b', null, 'Locked at ' + clock((A.expect || {}).written_at, true)), h('span', null, sha ? 'SHA-256 ' + sha + '…' : 'Before anyone answered')));
    const el = h('section', { class: 'v-guess' },
      h('header', { class: 'v-head' }, h('p', { class: 'v-sub' }, 'Before asking anyone, it writes down what they will say.'), h('h2', { class: 'v-h2' }, q.text || g.text || '')),
      h('div', { class: 'opts' }, rows),
      h('div', { class: 'guess-foot' }, seal, h('p', { class: 'v-sub' }, 'It plans ' + ((A.expect || {}).questions || []).length + ' questions, and every guess gets graded against the answers.')));
    if (live) { later(250, () => grow(bars)); later(1500, () => seal.classList.add('on')); } else { grow(bars); seal.classList.add('on'); }
    return el;
  }
  function vSurvey(live) {
    const g = gap(), w = wave(0), q = qOf(w, g.label), t = g.expected_top || {}, n = g.n || w.rows.length, list = opts(q);
    const k = (g.counts || {})[t.code] != null ? g.counts[t.code] : tally(w.rows, g.label, t.code);
    const textOf = code => (list.find(o => o[0] === code) || [])[1] || 'No answer';
    const studs = w.rows.map((r, i) => {
      const c = said(r, g.label);
      return h('li', { class: 'stu' + (c === String(t.code) ? ' same' : ' diff') }, h('span', { class: 'stu-n' }, 'Simulated student ' + (i + 1)), h('span', { class: 'stu-a' }, textOf(c)));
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
    const el = h('section', { class: 'v-survey' },
      h('header', { class: 'v-head' }, h('p', { class: 'v-sub' }, n + ' simulated students answered through Flashpoint.')),
      h('ol', { class: 'studs' }, studs), h('div', { class: 'verdict' }, punch, off),
      h('div', { class: 'opts' }, rows, h('p', { class: 'legend' }, h('span', { class: 'lg-guess' }, 'Its guess'), h('span', { class: 'lg-heard' }, 'What they said'))));
    if (live) {
      reveal(studs, 80, 100);
      later(1000, () => punch.classList.add('on'));
      later(1200, () => grow(bars));
      later(1900, () => struck.classList.add('on'));
      later(2400, () => off.classList.add('on'));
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
    const el = h('section', { class: 'v-follow' },
      h('header', { class: 'v-head' }, h('p', { class: 'v-sub' }, 'It called the same ' + f.n + ' back to ask why.'), h('h2', { class: 'v-h2' }, f.q.text || '')),
      h('div', { class: 'opts' }, rows), quote);
    if (live) { later(250, () => grow(bars)); if (quote) later(1300, () => quote.classList.add('on')); } else { grow(bars); if (quote) quote.classList.add('on'); }
    return el;
  }

  /* The story, on paper. Filed stories highlight what real people put there. */
  const REAL_LINE = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|half|most|all) of (the )?\d+\b|\breal (people|respondents|responses|answers)\b/i;
  function copy(text, filed) {
    if (!filed) return [text];
    return sentences(text).map(s => REAL_LINE.test(s) && !/synthetic|simulat/i.test(s) ? h('mark', { class: 'mk' }, s) : s);
  }
  function pull(q, real) {
    const id = String(q.response_id || '').replace(/^rehearsal-/, '').slice(0, 8);
    return h('figure', { class: 'pull' + (real ? ' real' : '') }, h('blockquote', null, '“' + excerpt(q.text, 260) + '”'),
      h('figcaption', null, h('span', null, real ? (A.rehearsal ? 'A simulated room answer (rehearsal)' : 'A real person in this room') : 'A simulated student, from the pre-test'),
        h('span', { class: 'check' }, h('i', { 'aria-hidden': 'true' }), 'Matches answer ' + id + ' word for word')));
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
      h('p', { class: 'legend' }, h('span', { class: 'lg-sim' }, 'Simulated students'), h('span', { class: 'lg-real' }, (A.rehearsal ? 'Simulated room' : 'Real people') + ', ' + c.real.n + ' answered')), rows);
  }
  function roomPanel(live) {
    const url = qrUrl(), qr = h('div', { class: 'room-qr' });
    if (url && window.QR) {
      const svg = new DOMParser().parseFromString(window.QR.svg(url), 'image/svg+xml').documentElement;
      if (svg && svg.nodeName === 'svg') qr.append(document.importNode(svg, true));
    }
    const timer = h('b', null, '0:00');
    const el = h('aside', { class: 'room' }, h('h3', null, 'Your turn'),
      url ? qr : h('p', { class: 'room-p' }, 'The room survey is not published yet.'),
      h('p', { class: 'room-p' }, 'Scan to answer. Three questions, about 40 seconds, no names.'),
      url ? h('p', { class: 'room-url' }, url.replace(/^https:\/\//, '')) : null,
      h('p', { class: 'room-open' }, h('i', { 'aria-hidden': 'true' }), 'Open for ', timer));
    const ep = epoch, t0 = roomOpenedAt || (roomOpenedAt = performance.now());
    (function tick() { if (ep !== epoch) return; timer.textContent = mmss(Math.floor((performance.now() - t0) / 1000)); setTimeout(tick, 500); })();
    if (live) later(80, () => el.classList.add('on')); else el.classList.add('on');
    return el;
  }
  function vPaper(s, kind, o) {
    s = s || {};
    const filed = kind === 'filed', n = filed ? s.n_real : studentsN();
    const statusText = o.reading ? 'Reading the room’s answers… ' + elapsed()
      : filed ? 'Filed from ' + n + ' ' + realWord(n) + ' in this room'
        : 'Draft, written from ' + n + ' simulated students. No real person has answered yet.';
    const statusSpan = h('span', null, statusText);
    readingEl = o.reading ? statusSpan : null;
    const status = h('p', { class: 'sheet-status' + (filed ? ' real' : '') + (o.reading ? ' reading' : '') }, h('i', { 'aria-hidden': 'true' }), statusSpan);
    const head = h('h1', null, o.type ? '' : (s.headline || ''));
    const quotes = (s.quotes || []).slice(0, 2).map(q => pull(q, filed));
    const paras = [s.lede].concat(s.body || []).filter(Boolean)
      .map((t, i) => h('p', { class: 'copy' }, i === 0 ? h('span', { class: 'dl' }, place().split(',')[0].toUpperCase() + ' — ') : null, copy(t, filed)));
    const body = [];
    paras.forEach((p, i) => { body.push(p); if (i === 1 && quotes[0]) body.push(quotes[0]); if (i === 3 && quotes[1]) body.push(quotes[1]); });
    if (paras.length < 2) body.push(...quotes);
    const changed = filed && s.what_changed ? h('aside', { class: 'changed' }, h('b', null, 'What changed when real people answered'), h('p', null, s.what_changed)) : null;
    const evh = (s.expected_vs_heard || []).length ? h('section', { class: 'evh' }, h('h4', null, 'What it expected, and what it heard'),
      h('dl', null, s.expected_vs_heard.map(p => [h('dt', null, p.expected), h('dd', null, p.heard)]))) : null;
    const ids = new Set(story().source_ids || []);
    const srcs = (A.sources || []).filter(x => ids.has(x.id));
    const rest = [filed ? compareChart() : null, evh,
      s.next_question ? h('p', { class: 'nextq' }, h('b', null, 'Next question. '), s.next_question) : null,
      srcs.length ? h('p', { class: 'srcs' }, 'Sources: ', srcs.map((x, i) => [i ? ', ' : '', h('a', { href: x.url, target: '_blank', rel: 'noopener' }, domain(x))])) : null].filter(Boolean);
    const after = [h('p', { class: 'dek' }, s.dek || ''),
      h('p', { class: 'byline' }, h('span', null, 'By Legwork, an AI reporter'), h('time', null, day(s.written_at))), changed].concat(body, rest).filter(Boolean);
    const sheet = h('article', { class: 'sheet' + (filed ? ' filed' : '') }, status,
      h('div', { class: 'sheet-body' }, h('p', { class: 'kicker' }, place()), head, after));
    const el = h('section', { class: 'v-paper' + (o.room ? ' with-room' : '') }, sheet, o.room ? roomPanel(o.roomLive) : null);
    if (o.type) {
      after.forEach(x => x.classList.add('rv'));
      typewrite(head, s.headline || '', 48);
      reveal(after, 160, Math.min(2600, (s.headline || '').length * 21) + 150);
    }
    if (filed && o.marks) {
      sheet.classList.add('arrive');
      [...sheet.querySelectorAll('mark.mk')].forEach((m, i) => later(700 + i * 260, () => m.classList.add('on')));
    } else if (filed) sheet.querySelectorAll('mark.mk').forEach(m => m.classList.add('on'));
    return el;
  }
  function renderCanvas(live) {
    let v;
    if (done === 0) v = vHero();
    else if (done === 1) v = vNews(live);
    else if (done === 2) v = vGuess(live);
    else if (done === 3) v = vSurvey(live);
    else if (done === 4) v = vFollow(live);
    else if (busy) v = done > LAST && A.filed ? vPaper(A.filed, 'filed', { room: true, reading: true }) : vPaper(A.draft, 'draft', { room: true, reading: true });
    else if (done > LAST && A.filed) v = vPaper(A.filed, 'filed', { marks: live });
    else v = vPaper(A.draft, 'draft', { type: live && done === 5, room: done >= 6, roomLive: live && done === 6 });
    v.classList.add('v');
    if (live && !reduce) { v.classList.add('enter'); requestAnimationFrame(() => requestAnimationFrame(() => v.classList.remove('enter'))); }
    fill(canvasEl, v);
    canvasEl.scrollTop = 0;
  }

  /* ---------------- budget meters ---------------- */
  function meter(label, v, cap) {
    const i = h('i');
    i.style.width = clamp(v / (cap || 1) * 100, 0, 100) + '%';
    return h('div', { class: 'meter' }, h('span', null, label), h('b', null, money(v), h('small', null, ' of ' + money(cap))), h('span', { class: 'meter-bar' }, i));
  }
  function meters() {
    const L = A.limits || {}, S = A.spent || {};
    const rep = done >= 4 ? (S.report != null ? Number(S.report) : costOf(['wave_1', 'wave_2'])) : done >= 3 ? costOf(['wave_1']) : 0;
    const room = done >= 6 ? (S.room != null ? Number(S.room) : roomBuildCost()) : 0;
    fill(metersEl, meter('Reporting', rep, L.report || 5), meter('Room survey', room, L.room || 3));
    crumbEl.textContent = done ? place() : 'New assignment';
  }

  /* ---------------- moving through it ---------------- */
  function go(n, live) {
    n = clamp(n, 0, A.filed ? LAST + 1 : LAST);
    epoch++;
    if (n < 6) roomOpenedAt = 0;
    done = n;
    renderDesk(live ? n - 1 : -1);
    renderCanvas(live);
    meters();
    history.replaceState(null, '', '#' + n);
  }
  function act(i) {
    if (busy || i !== done) return;
    if (i === LAST) return fileStory();
    lastErr = '';
    go(i + 1, true);
  }
  function forward() {
    if (busy) return;
    if (done < LAST) act(done);
    else if (done === LAST && A.filed) go(LAST + 1, true);   // show the filed story; filing itself is only the button
  }
  function rerender() { epoch++; renderDesk(-1); renderCanvas(false); meters(); }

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

  /* ---------------- keys ---------------- */
  addEventListener('keydown', e => {
    if (!A || $('#approve').open || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key, onControl = e.target.closest && e.target.closest('button, a');
    if (k === 'ArrowRight' || k === 'PageDown' || ((k === 'Enter' || k === ' ') && !onControl)) { e.preventDefault(); forward(); }
    else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); if (!busy) go(done - 1, false); }
    else if (k === 'Home') { if (!busy) go(0, false); }
    else if (/^[0-7]$/.test(k)) { if (!busy) go(Number(k), false); }
    else if (k === 'f' || k === 'F') {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    }
  });

  /* ---------------- start ---------------- */
  /* At / the demo plays the newest assignment that has a story: real runs before rehearsals. */
  async function latest() {
    const list = (await api('/api/legwork')).filter(c => c.filed || c.status === 'drafted' || c.status === 'filed');
    list.sort((a, b) => (Number(!!a.rehearsal) - Number(!!b.rehearsal)) || String(b.updated).localeCompare(String(a.updated)));
    return list[0] ? list[0].id : null;
  }
  function halt(title, body, href, label) {
    fill(canvasEl, h('section', { class: 'v v-hero' }, h('h1', { class: 'hero-h' }, title), h('p', { class: 'hero-p' }, body),
      href ? h('a', { class: 'lw-btn lw-go', href }, label) : null));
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
    const m = /^#(\d)$/.exec(location.hash);
    go(m ? Number(m[1]) : 0, false);
  }
  start();
})();
