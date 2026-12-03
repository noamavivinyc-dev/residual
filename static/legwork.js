/* Legwork: home, assignment (story + the legwork behind it), and the room screen. */
(() => {
  const app = document.getElementById('app');
  const crumbs = document.getElementById('crumbs');
  const banner = document.getElementById('banner');
  const walletEl = document.getElementById('wallet');
  const parts = location.pathname.split('/').filter(Boolean);
  const id = parts[0] === 'legwork' && parts[1] ? parts[1] : null;
  const roomMode = id && parts[2] === 'room';
  let a = null, timer = null, view = null;

  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return e;
  }
  const clear = el => { while (el.firstChild) el.firstChild.remove(); };
  const when = iso => iso ? new Date(iso).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' }) : '';
  const money = v => '$' + Number(v || 0).toFixed(2);
  const pct = v => v == null ? '—' : Math.round(v) + '%';

  function toast(text) {
    const t = document.getElementById('toast');
    t.textContent = text; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 4200);
  }

  function confirmStep(title, body, cost) {
    const d = document.getElementById('confirm');
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-body').textContent = body;
    document.getElementById('confirm-cost').textContent = cost || '';
    d.returnValue = '';
    d.showModal();
    return new Promise(res => d.addEventListener('close', () => res(d.returnValue === 'ok'), { once: true }));
  }

  async function api(path, body) {
    const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  function wallet(w) {
    clear(walletEl);
    if (w) walletEl.append(h('span', { class: 'lw-wallet-in', title: 'Local Flashpoint spending cap' }, money(w.remaining_usdc) + ' left of ' + money(w.cap_usdc)));
  }

  /* ---------------- home ---------------- */

  const LOOP = [
    ['Reads the news', 'Local outlets, this month.'],
    ['Picks a story', 'One the coverage never asked students about.'],
    ['Writes down a guess', 'What it expects them to say, hashed before anyone answers.'],
    ['Asks', 'A Flashpoint survey.'],
    ['Follows the surprise', 'Calls the same people back about the biggest gap.'],
    ['Files the story', 'Rewritten when real people answer.'],
  ];

  async function home() {
    crumbs.textContent = '';
    const list = await api('/api/legwork').catch(() => []);
    clear(app);
    app.append(
      h('section', { class: 'lw-hero' },
        h('p', { class: 'kicker' }, 'AI reporter · Amherst beat · built on Flashpoint'),
        h('h1', null, 'An AI reporter that goes and asks.'),
        h('p', { class: 'lw-lead' }, 'Legwork reads the local news, finds a story that never heard from the students it affects, writes down what it expects them to say, then asks them. It follows up on whatever surprised it, and writes the story from what people actually said.'),
        h('div', { class: 'lw-actions' },
          list.some(c => c.filed || c.status === 'drafted') ? h('a', { class: 'btn btn-ink btn-lg', href: '/' }, 'Play the demo') : null,
          h('button', { class: 'btn ' + (list.some(c => c.filed || c.status === 'drafted') ? 'btn-quiet' : 'btn-ink') + ' btn-lg', onclick: start }, 'Start an assignment'),
          h('button', { class: 'btn btn-quiet btn-lg', onclick: rehearse }, 'Rehearse without Flashpoint'))),
      h('ol', { class: 'lw-loop' }, LOOP.map(([t, d], i) => h('li', null, h('span', { class: 'lw-loop-n' }, String(i + 1)), h('b', null, t), h('span', null, d)))),
      h('section', { class: 'lw-list' },
        h('h2', null, 'Assignments'),
        list.length ? h('div', { class: 'lw-cards' }, list.map(card)) : h('p', { class: 'muted' }, 'None yet.')));
  }

  function card(c) {
    const state = c.filed ? 'Filed · ' + c.real + ' real answers' : c.status === 'drafted' ? 'Draft · synthetic pre-test' : c.status === 'needs_attention' ? 'Needs attention' : 'Reporting…';
    const ready = c.filed || c.status === 'drafted' || c.status === 'filed';
    return h('a', { class: 'lw-card', href: '/legwork/' + c.id + (ready ? '' : '/story') },
      h('span', { class: 'lw-card-top' }, h('span', { class: 'lw-tag' + (c.filed ? ' real' : '') }, state), c.rehearsal ? h('span', { class: 'lw-tag warn' }, 'Rehearsal') : null),
      h('b', null, c.headline || 'Finding a story…'),
      h('span', { class: 'muted' }, when(c.updated) + (c.spent ? ' · ' + money(c.spent) + ' spent' : '')));
  }

  async function start() {
    const ok = await confirmStep('Start a reporting assignment',
      'Legwork will read local news, pick a story and ask a Flashpoint synthetic panel of 10 fictional students twice. Roughly six paid Flashpoint calls. Nothing is published and no one is emailed.',
      'Ceiling: $5.00 from the wallet');
    if (!ok) return;
    try { const r = await api('/api/legwork', { approve: true }); location.href = '/legwork/' + r.id + '/story'; } catch (e) { toast(e.message); }
  }
  async function rehearse() {
    try { const r = await api('/api/legwork', { rehearsal: true }); location.href = '/legwork/' + r.id + '/story'; } catch (e) { toast(e.message); }
  }

  /* ---------------- assignment ---------------- */

  async function load() {
    try { a = await api('/api/legwork/' + id); } catch (e) { clear(app); app.append(h('p', { class: 'lw-empty' }, e.message)); return; }
    wallet(a.wallet);
    roomMode ? drawRoom() : drawAssignment();
    clearTimeout(timer);
    const busy = a.busy || a.status === 'running' || a.status === 'queued';
    timer = setTimeout(load, busy ? 2000 : roomMode ? 4000 : 15000);
  }

  function storyOf() {
    if (view === 'draft' || !a.filed) return a.draft;
    return a.filed;
  }

  function drawAssignment() {
    const story = (a.pick || {}).story || {};
    crumbs.textContent = '';
    crumbs.append(h('a', { href: '/assignments' }, 'Assignments'), h('span', null, '/'), h('span', null, (a.filed || a.draft || {}).headline || story.headline || 'New assignment'));
    banner.hidden = !a.rehearsal;
    banner.textContent = a.rehearsal ? 'Rehearsal: no Flashpoint calls. Every answer on this page was simulated by the model to test the loop.' : '';
    const keepScroll = window.scrollY;
    clear(app);
    const s = storyOf();
    app.append(h('div', { class: 'lw-grid' },
      h('div', { class: 'lw-main' }, s ? article(s) : reporting(), s ? charts() : null, s ? sources() : null),
      h('aside', { class: 'lw-side' }, realPanel(), trail())));
    window.scrollTo(0, keepScroll);
  }

  function reporting() {
    const last = (a.events || []).slice(-1)[0];
    return h('section', { class: 'lw-reporting' },
      h('p', { class: 'kicker' }, a.status === 'needs_attention' ? 'Stopped' : 'Reporting'),
      h('h1', null, ((a.pick || {}).story || {}).headline || 'Reading the local news…'),
      h('p', { class: 'lw-lead' }, a.error || (last ? last.message : 'Starting…')),
      a.status === 'needs_attention' ? h('div', { class: 'lw-actions' },
        a.inflight ? h('button', { class: 'btn btn-quiet', onclick: acknowledge }, 'I checked Flashpoint: acknowledge the unknown call') :
          h('button', { class: 'btn btn-ink', onclick: resume }, 'Resume')) : h('div', { class: 'lw-spinner', 'aria-hidden': 'true' }));
  }

  function article(s) {
    const real = s.basis === 'real';
    const tabs = a.filed ? h('div', { class: 'lw-tabs', role: 'tablist' },
      h('button', { class: 'lw-tabbtn' + (view !== 'draft' ? ' on' : ''), role: 'tab', onclick: () => { view = 'filed'; drawAssignment(); } }, 'Filed story'),
      h('button', { class: 'lw-tabbtn' + (view === 'draft' ? ' on' : ''), role: 'tab', onclick: () => { view = 'draft'; drawAssignment(); } }, 'Draft before real people')) : null;
    const quotes = (s.quotes || []);
    const body = (s.body || []).map(p => h('p', null, p));
    if (quotes.length) body.splice(Math.min(2, body.length), 0, quote(quotes[0]));
    if (quotes.length > 1) body.splice(Math.min(5, body.length), 0, ...quotes.slice(1).map(quote));
    return h('article', { class: 'lw-article' },
      tabs,
      h('div', { class: 'lw-byline' },
        h('span', { class: 'lw-tag' + (real ? ' real' : '') }, real ? 'Filed · ' + s.n_real + ' real answers' : 'Draft · synthetic pre-test'),
        h('span', { class: 'muted' }, 'By Legwork, an AI reporter · ' + when(s.written_at)),
        a.draft ? h('a', { class: 'btn btn-ink lw-play', href: '/legwork/' + a.id }, 'Play the demo') : null),
      h('h1', { class: 'lw-headline' }, s.headline),
      h('p', { class: 'lw-dek' }, s.dek),
      h('p', { class: 'lw-lede' }, s.lede),
      body,
      real && s.what_changed ? h('div', { class: 'lw-box changed' }, h('h3', null, 'What changed when real people answered'), h('p', null, s.what_changed)) : null,
      (s.expected_vs_heard || []).length ? h('div', { class: 'lw-box' }, h('h3', null, 'What I expected vs. what I heard'),
        h('table', { class: 'lw-evh' }, h('thead', null, h('tr', null, h('th', null, 'Expected before asking'), h('th', null, real ? 'Real people said' : 'Synthetic pre-test said'))),
          h('tbody', null, s.expected_vs_heard.map(x => h('tr', null, h('td', null, x.expected), h('td', null, x.heard)))))) : null,
      h('div', { class: 'lw-box quiet' }, h('h3', null, 'How this was reported'), h('p', null, method(s))),
      s.next_question ? h('p', { class: 'lw-next' }, h('b', null, 'Next question on this beat: '), s.next_question) : null);
  }

  function quote(q) {
    const real = q.source === 'real';
    return h('figure', { class: 'lw-quote' + (real ? ' real' : '') },
      h('blockquote', null, '“' + q.text + '”'),
      h('figcaption', null, real ? 'Real answer · public survey in the room · ' + q.response_id.slice(0, 8) : q.source === 'rehearsal' ? 'Rehearsal answer (simulated by the model)' : 'Synthetic respondent · Flashpoint pre-test · ' + q.response_id.slice(0, 8)));
  }

  function method(s) {
    const w = a.waves || [];
    const n1 = w[0] ? w[0].rows.length : 0, n2 = w[1] ? w[1].rows.length : 0;
    let t = 'Legwork picked this story from ' + (a.sources || []).length + ' local news items, wrote down what it expected (SHA-256 ' + (a.expect_sha256 || '').slice(0, 12) + '…, ' + when((a.expect || {}).written_at) + '), then asked ' + n1 + ' synthetic respondents through Flashpoint and called ' + n2 + ' back with a follow-up. Synthetic respondents are fictional personas, not students.';
    if (s.basis === 'real') t += ' ' + s.n_real + ' real people then answered a public Flashpoint survey in the room at the Flashpoint × Amherst hackathon. They are not a random sample of students.';
    t += ' Quotes are copied word for word from stored answers; ' + (s.quotes_dropped ? s.quotes_dropped + ' proposed quote(s) failed that check and were dropped.' : 'every proposed quote passed that check.');
    return t;
  }

  function bars(options, rows) {
    // rows: [{kind:'expected'|'synthetic'|'real', pct:{code:value}, n}]
    return h('div', { class: 'lw-bars' }, Object.entries(options).map(([code, label]) =>
      h('div', { class: 'lw-bar-row' },
        h('span', { class: 'lw-bar-label' }, label),
        h('div', { class: 'lw-bar-stack' }, rows.filter(r => r && r.pct).map(r => {
          const v = r.pct[code];
          const fill = h('span', { class: 'lw-fill ' + r.kind });
          fill.style.width = Math.max(0, Math.min(100, v || 0)) + '%';
          return h('div', { class: 'lw-bar ' + r.kind, title: r.kind + ': ' + pct(v) }, h('span', { class: 'lw-track' }, fill), h('span', { class: 'lw-bar-v tnum' }, pct(v)));
        })))));
  }

  function legend(rows) {
    const names = { expected: 'Expected before asking', synthetic: 'Synthetic pre-test', real: 'Real people', rehearsal: 'Rehearsal (simulated)' };
    return h('div', { class: 'lw-legend' }, rows.filter(r => r && r.pct).map(r => h('span', { class: 'lw-key ' + r.kind }, h('i'), names[r.kind] + (r.n ? ' · n=' + r.n : ''))));
  }

  function charts() {
    const w1 = (a.waves || [])[0];
    if (!w1 || !a.expect) return null;
    const cmp = (a.room || {}).comparison || [];
    const realFor = label => { const c = cmp.find(x => x.label === 'R1'); return label === ((a.surprise || {}).gap || {}).label && c ? c.real : null; };
    const synKind = w1.source === 'rehearsal' ? 'rehearsal' : 'synthetic';
    const blocks = a.expect.questions.map(q => {
      const t = w1.tallies[q.label]; if (!t) return null;
      const exp = { kind: 'expected', pct: Object.fromEntries(q.expected_pct.map((p, i) => [String(i + 1), p])) };
      const syn = { kind: synKind, pct: t.pct, n: t.n };
      const r = realFor(q.label);
      const real = r ? { kind: 'real', pct: r.pct, n: r.n } : null;
      const g = (a.gaps || []).find(x => x.label === q.label);
      const top = (a.gaps || [])[0] && a.gaps[0].label === q.label;
      return h('div', { class: 'lw-chart' + (top ? ' top' : '') },
        h('div', { class: 'lw-chart-head' }, h('b', null, q.text), g ? h('span', { class: 'lw-gap' + (top ? ' top' : '') }, (top ? 'Biggest surprise · ' : '') + 'off by ' + Math.round(g.gap) + ' pts') : null),
        bars(t.options, [exp, syn, real]), legend([exp, syn, real]));
    });
    return h('section', { class: 'lw-section' }, h('h2', null, 'What it expected, and what it heard'),
      h('p', { class: 'muted' }, 'The expected bars were written down and hashed before anyone answered. "Off by" is the share of answers that would have to move to match the guess.'), blocks);
  }

  function sources() {
    const ids = new Set(((a.pick || {}).story || {}).source_ids || []);
    const list = (a.sources || []).filter(s => ids.has(s.id));
    if (!list.length) return null;
    return h('section', { class: 'lw-section' }, h('h2', null, 'Sources for the facts'),
      h('ul', { class: 'lw-sources' }, list.map(s => h('li', null, h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title || s.url), h('span', { class: 'muted' }, ' · ' + s.domain + (s.published ? ' · ' + String(s.published).slice(0, 16) : ''))))));
  }

  /* ---- right column ---- */

  function realPanel() {
    if (!a.draft) return null;
    const room = a.room || {};
    const n = (room.rows || []).length;
    const step = !room.survey_id ? 'build' : !room.public_url ? 'publish' : 'live';
    const busy = a.busy || a.status === 'running';
    const btn = (label, fn, kind) => h('button', { class: 'btn ' + (kind || 'btn-ink') + ' btn-sm', disabled: busy, onclick: fn }, label);
    return h('section', { class: 'lw-panel real' },
      h('p', { class: 'kicker' }, 'Real people'),
      h('h2', null, n ? n + ' real answers' : 'Ask the room'),
      h('p', { class: 'muted' }, step === 'build' ? 'Three questions, about 40 seconds: the question it got most wrong, a follow-up, and why. Through a public Flashpoint link.' :
        step === 'publish' ? 'Built, not yet live. Publishing creates the public link for the QR code.' :
        'Live. People scan, answer, and the story is refiled from what they said.'),
      room.public_url && flashpointUrl(room.public_url) ? h('div', { class: 'lw-qr-small' }, qr(room.public_url), h('a', { href: room.public_url, target: '_blank', rel: 'noopener noreferrer', class: 'lw-url' }, room.public_url.replace('https://', ''))) : null,
      room.publish_reply && !room.public_url ? h('p', { class: 'lw-reply' }, room.publish_reply) : null,
      h('div', { class: 'lw-actions' },
        step === 'build' ? btn('Build the room survey', () => roomStep('build')) : null,
        step === 'publish' ? btn('Publish', () => roomStep('publish')) : null,
        step === 'publish' && room.publish_reply ? btn('Confirm publish', () => roomStep('publish', { confirm: true }), 'btn-quiet') : null,
        step === 'live' ? btn('Read answers', () => roomStep('read'), 'btn-quiet') : null,
        step === 'live' ? btn(a.filed ? 'Refile with new answers' : 'File with real answers', () => roomStep('file')) : null,
        step === 'live' ? h('a', { class: 'btn btn-quiet btn-sm', href: '/legwork/' + a.id + '/room' }, 'Room screen') : null),
      h('p', { class: 'lw-fine' }, 'Spent on real people: ' + money((a.spent || {}).room) + ' of ' + money((a.limits || {}).room) + '.'));
  }

  const COST = { build: 'About $0.50–1.00 (one or two calls).', publish: 'About $0.50 per call.', read: 'About $0.50.', file: 'About $0.50 to read the latest answers, then the rewrite.' };
  const WHAT = {
    build: ['Build the room survey', 'Creates an unpublished Flashpoint survey with three questions. Nothing goes live.'],
    publish: ['Publish the room survey', 'Makes a public, anonymous link for the QR code. No emails, no panels, no paid sample.'],
    read: ['Read real answers', 'Reads the completed answers from Flashpoint. Synthetic rows are refused.'],
    file: ['File the story with real answers', 'Reads the latest real answers, then rewrites the story from them.'],
  };
  async function roomStep(step, params) {
    if (!a.rehearsal && !(await confirmStep(WHAT[step][0], WHAT[step][1], COST[step]))) return;
    try { await api('/api/legwork/' + a.id + '/room', { approve: true, step, params: params || {} }); a.busy = true; drawAssignment(); setTimeout(load, 600); }
    catch (e) { toast(e.message); }
  }
  async function resume() {
    if (!a.rehearsal && !(await confirmStep('Resume the assignment', 'Continues from the last saved step. Finished paid calls are not repeated.', 'Within the same ceiling.'))) return;
    try { await api('/api/legwork/' + a.id + '/resume', { approve: true }); setTimeout(load, 500); } catch (e) { toast(e.message); }
  }
  async function acknowledge() {
    try { await api('/api/legwork/' + a.id + '/acknowledge', {}); load(); } catch (e) { toast(e.message); }
  }

  function trail() {
    const w = a.waves || [];
    const surprise = a.surprise;
    const steps = [
      { k: 'scan', t: 'Read the news', d: a.sources ? a.sources.length + ' items from ' + new Set(a.sources.map(s => s.domain)).size + ' outlets' : null },
      { k: 'pick', t: 'Picked a story', d: a.pick ? a.pick.why : null, x: a.pick ? h('details', null, h('summary', null, 'Other stories it considered'),
          h('ul', null, a.pick.candidates.filter((_, i) => i !== a.pick.chosen).map(c => h('li', null, c.headline)))) : null },
      { k: 'expect', t: 'Wrote down what it expected', d: a.expect ? '“' + a.expect.expected_summary + '”' : null,
        x: a.expect_sha256 ? h('span', { class: 'lw-hash mono' }, 'SHA-256 ' + a.expect_sha256.slice(0, 16) + '… · ' + when(a.expect.written_at)) : null },
      { k: 'wave_1', t: 'Asked ' + (w[0] ? w[0].rows.length + ' ' : '') + 'synthetic respondents', d: w[0] ? w[0].questionnaire.questions.length + ' questions through Flashpoint' + (w[0].survey_id && a.rehearsal ? '' : '') : null },
      { k: 'surprise', t: 'Found the surprise', d: surprise ? surprise.finding : null },
      { k: 'wave_2', t: 'Called them back', d: w[1] ? '“' + w[1].questionnaire.questions[0].text + '”' : null },
      { k: 'draft', t: 'Drafted the story', d: a.draft ? a.draft.headline : null },
      { k: 'room', t: 'Asked real people', d: (a.room || {}).rows && a.room.rows.length ? a.room.rows.length + ' answers' : null },
      { k: 'filed', t: 'Filed', d: a.filed ? a.filed.headline : null },
    ];
    const order = ['scan', 'pick', 'expect', 'wave_1', 'surprise', 'wave_2', 'draft', 'room', 'filed'];
    const done = k => k === 'room' ? !!((a.room || {}).rows || []).length : k === 'filed' ? !!a.filed : order.indexOf(k) < order.indexOf(a.stage) || (k === 'draft' && a.draft);
    return h('section', { class: 'lw-panel' },
      h('p', { class: 'kicker' }, 'The legwork'),
      h('ol', { class: 'lw-trail' }, steps.map(s => {
        const state = done(s.k) ? 'done' : s.k === a.stage && (a.status === 'running' || a.status === 'queued') ? 'now' : s.k === a.stage && a.status === 'needs_attention' ? 'stuck' : 'todo';
        return h('li', { class: state }, h('i', { 'aria-hidden': 'true' }), h('div', null, h('b', null, s.t), s.d ? h('p', null, s.d) : null, s.x || null));
      })),
      h('p', { class: 'lw-fine' }, 'Spent reporting: ' + money((a.spent || {}).report) + ' of ' + money((a.limits || {}).report) + (a.rehearsal ? ' (rehearsal: no calls)' : '') + '.'),
      h('details', { class: 'lw-log' }, h('summary', null, 'Event log'), h('ol', null, (a.events || []).slice().reverse().map(e => h('li', null, h('span', { class: 'mono muted' }, when(e.at)), ' ', e.message)))));
  }

  function flashpointUrl(url) {
    try { const u = new URL(url); return u.protocol === 'https:' && /(^|\.)flashpointopinions\.com$/.test(u.hostname) && !u.username && !u.port; } catch (e) { return false; }
  }
  function qr(url) {
    if (!window.QR || !flashpointUrl(url)) return null;
    const box = h('div', { class: 'lw-qr', role: 'img', 'aria-label': 'QR code for ' + url });
    try { box.innerHTML = window.QR.svg(url); } catch (e) { return null; }
    return box;
  }

  /* ---------------- room screen ---------------- */

  function drawRoom() {
    document.body.classList.add('lw-room-mode');
    const room = a.room || {};
    const q = room.questionnaire ? room.questionnaire.questions[0] : null;
    const cmp = (room.comparison || []).find(x => x.label === 'R1');
    clear(app);
    app.append(h('div', { class: 'lw-room' },
      h('div', { class: 'lw-room-join' },
        room.public_url ? qr(room.public_url) : h('p', null, 'Publish the room survey first.'),
        h('p', { class: 'lw-room-cta' }, 'Scan to answer'),
        h('p', { class: 'muted' }, '3 questions · about 40 seconds · anonymous')),
      h('div', { class: 'lw-room-story' },
        h('p', { class: 'kicker' }, 'An AI reporter is writing this story live'),
        h('h1', null, (a.draft || {}).headline || ''),
        q ? h('p', { class: 'lw-room-q' }, q.text) : null,
        cmp ? bars(cmp.options, [cmp.expected ? { kind: 'expected', pct: cmp.expected } : null, cmp.synthetic ? { kind: 'synthetic', pct: cmp.synthetic.pct, n: cmp.synthetic.n } : null, { kind: 'real', pct: cmp.real.pct, n: cmp.real.n }]) : null,
        cmp ? legend([cmp.expected ? { kind: 'expected', pct: cmp.expected } : null, cmp.synthetic ? { kind: 'synthetic', pct: cmp.synthetic.pct, n: cmp.synthetic.n } : null, { kind: 'real', pct: cmp.real.pct, n: cmp.real.n }]) : null,
        h('p', { class: 'lw-room-n' }, (room.rows || []).length + (a.rehearsal ? ' simulated answers (rehearsal)' : ' real answers so far')),
        h('a', { class: 'btn btn-quiet btn-sm', href: '/legwork/' + a.id + '/story' }, 'Back to the story'))));
  }

  if (id) load(); else home();
})();
