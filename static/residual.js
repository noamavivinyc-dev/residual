/* Residual studio. Plain DOM, no build step. */
(() => {
  'use strict';
  const app = document.getElementById('app');
  const nav = document.getElementById('topnav');
  const crumbs = document.getElementById('crumbs');
  const banner = document.getElementById('banner');
  const drawer = document.getElementById('drawer');
  const C = window.Charts;
  let pollTimer = null, betTimer = null, current = null, lastTab = null;
  const ui = { tab: 'overview', filter: 'all', phone: { 1: 0, 2: 0 } };

  const DEFAULT_OBJECTIVE = 'Find what Massachusetts adults privately believe, experience and know that AI gets wrong, so The Berkshire Eagle can publish what no AI could have written and turn readers into its sources.';
  const DEFAULT_POPULATION = 'Adults (18+) living in Massachusetts';
  const ZONE = { private_vs_perceived: 'Private vs. perceived', this_month: 'This month', local_particulars: 'Local detail', homogenized: 'Contested', control: 'Control' };
  const VERDICT = { confidently_wrong: 'AI confidently wrong', wrong: 'AI wrong', right: 'No clear miss', too_few: 'Too few answers', no_answers: 'No answers' };
  const DECISION = { buy: 'Asking people', hold: 'Held out', control: 'Control', audit: 'Random audit', skip: 'Trusting the AI' };
  const STEP_NAME = { draft: 'Build the survey', qa: 'Check the survey', quote: 'Prolific quote', confirm: 'Accept the quote', pay: 'Pay', publish: 'Publish the link', read: 'Read answers', demographics: 'Census context' };

  /* ---------- helpers ---------- */
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return e;
  }
  function icon(markup) { const t = document.createElement('template'); t.innerHTML = markup.trim(); return t.content.firstElementChild; }
  const I = {
    check: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.3l2.3 2.3 4.7-5.1" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    lock: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7.5" rx="2" fill="currentColor"/><path d="M5.5 7V5.2a2.5 2.5 0 015 0V7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
    left: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M8.5 3L4.5 7l4 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    right: '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M5.5 3l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    yes: '<svg class="yes" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="8" fill="currentColor"/><path d="M5.5 9.2l2.2 2.2 4.6-4.9" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    no: '<svg class="no" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="7.3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2.4 2.4"/></svg>',
  };
  const pct = v => v == null ? '—' : Math.round(v * 100) + '%';
  const money = v => v == null || isNaN(v) ? '—' : '$' + Number(v).toFixed(2);
  const clock = iso => iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  const day = iso => iso ? new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '';
  const when = iso => iso ? `${day(iso)}, ${clock(iso)}` : '';
  function ago(iso) {
    if (!iso) return '';
    const m = Math.round((Date.now() - new Date(iso)) / 60000);
    if (m < 1) return 'just now'; if (m < 60) return m + ' min ago';
    const hr = Math.round(m / 60); if (hr < 24) return hr + ' h ago';
    return day(iso);
  }
  const cap = t => t ? t[0].toUpperCase() + t.slice(1) : t;
  const fmtP = p => p == null ? '—' : p < 0.001 ? '< 0.001' : p < 0.01 ? p.toFixed(3) : p.toFixed(2);
  function powerAt(s, n) {
    const table = s.power && s.power.table;
    if (!table || !n) return null;
    return table.reduce((best, row) => Math.abs(row.n - n) < Math.abs(best.n - n) ? row : best, table[0]);
  }
  function powerLine(s, n) {
    const r = powerAt(s, n);
    if (!r) return '';
    return `With ${n} people: each question can confirm a gap of about ${Math.round(r.per_question_pp)} points or more; all ${s.power.k} questions together can detect an average gap of about ${Math.round(r.all_questions_pp)} points.`;
  }

  async function api(path, body) {
    const opts = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {};
    const r = await fetch(path, opts);
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Request failed');
    return data;
  }
  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 5200);
  }
  function confirmStep({ title, body, cost, ok = 'Approve' }) {
    const d = document.getElementById('confirm');
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-body').textContent = body;
    document.getElementById('confirm-cost').textContent = cost || '';
    document.getElementById('confirm-ok').textContent = ok;
    return new Promise(resolve => {
      d.addEventListener('close', () => resolve(d.returnValue === 'ok'), { once: true });
      d.showModal();
    });
  }
  async function act(fn, success) {
    try { await fn(); if (success) toast(success); }
    catch (e) { toast(e.message); }
    if (current) load(current.id);
  }

  /* ---------- who is being studied ---------- */
  function who(s) {
    if (s.kind === 'room') return { text: 'this room', verb: 'knows', short: 'The room' };
    const m = /^adults(?: \(18\+\))? living in (.+)$/i.exec(s.population || '');
    if (m) return { text: m[1] + ' adults', verb: 'know', short: m[1] + ' adults' };
    return { text: s.population, verb: 'know', short: s.population };
  }
  const isRehearsalCopy = s => (s.objective || '').startsWith('[REHEARSAL');
  const cleanObjective = s => (s.objective || '').replace(/^\[REHEARSAL COPY\]\s*/, '');

  /* ---------- routing ---------- */
  function route() {
    const m = location.pathname.match(/^\/s\/([A-Za-z0-9_-]{4,40})$/);
    if (m) load(m[1]); else home();
  }

  /* ======================================================================
     HOME
     ====================================================================== */
  async function home() {
    current = null; clearTimeout(pollTimer); banner.hidden = true;
    document.body.classList.remove('has-banner');
    document.title = 'Residual — ask people only what AI can’t predict';
    crumbs.replaceChildren();
    nav.replaceChildren(
      h('a', { class: 'navlink', href: '#how' }, 'How it works'),
      h('a', { class: 'navlink', href: '#studies' }, 'Studies'),
      h('button', { class: 'btn btn-ink btn-sm', onclick: () => openDrawer('main') }, 'New study'));
    let list = [];
    try { list = await api('/api/residual'); } catch (e) { /* offline is fine */ }
    const liveCard = list.find(x => x.kind === 'main' && !x.rehearsal && x.sealed);
    let live = null;
    if (liveCard) { try { live = await api('/api/residual/' + liveCard.id); } catch (e) { live = null; } }
    app.replaceChildren(heroHome(live), howItWorks(), whySection(live), studiesSection(list), footer());
  }

  function heroHome(live) {
    const d = live ? derive(live) : null;
    return h('section', { class: 'home-hero' },
      h('div', {},
        live ? h('a', { class: 'pill', href: '/s/' + live.id }, h('b', {}, 'Live'), `Massachusetts study sealed ${day(d.base.sealed_at)}`, h('span', { class: 'arrow' }, '→'))
             : h('p', { class: 'kicker' }, 'A market-research agent, built on Flashpoint'),
        h('h1', {}, 'Ask people only what AI ', h('em', {}, 'can’t predict.')),
        h('p', { class: 'lede' }, 'Residual forecasts how a population will answer, seals those forecasts with a cryptographic hash, then pays real people through Flashpoint only where it expects to be wrong. The gap between the AI and the people — the residual — is the finding.'),
        h('div', { class: 'hero-actions' },
          live ? h('a', { class: 'btn btn-lg btn-ink', href: '/s/' + live.id }, 'Open the live study', h('span', { class: 'arrow' }, '→')) : h('button', { class: 'btn btn-lg btn-ink', onclick: () => openDrawer('main') }, 'Start a study', h('span', { class: 'arrow' }, '→')),
          h('a', { class: 'btn-link', href: '#how' }, 'How it works')),
        d ? h('dl', { class: 'hero-stats' },
          h('div', {}, h('dt', {}, d.core.length), h('dd', {}, 'questions forecast before anyone answered')),
          h('div', {}, h('dt', {}, d.a.buy.length), h('dd', {}, 'judged worth paying real people for')),
          h('div', {}, h('dt', {}, money(d.spent)), h('dd', {}, 'spent so far, logged call by call'))) : null),
      h('div', { class: 'hero-visual' }, live ? betCard(live, d) : sampleBet()));
  }

  /* The sealed bet: one real sealed forecast at a time, with the people's side still open. */
  function betCard(s, d) {
    const ids = d.a.buy.length ? d.a.buy : d.core.map(q => q.id);
    const results = d.w1 && d.w1.results && (d.w1.source === 'human' || d.w1.source === 'room') ? d.w1.results : {};
    let i = 0;
    const body = h('div', { class: 'bet-body' });
    const dots = h('div', { class: 'dots' }, ids.map(() => h('i')));
    const count = h('span');
    function draw() {
      const q = d.qs[ids[i]], p = s.predictions[q.id], r = results[q.id];
      const head = q.options.find(o => o.code === q.headline) || q.options[0];
      const ai = p ? p.dist[q.headline] * 100 : null;
      const people = r && r.human_share != null ? r.human_share * 100 : null;
      const what = q.kind === 'norm' ? 'agree' : `say “${head.label.toLowerCase()}”`;
      body.replaceChildren(
        h('div', { class: 'bet-zone' }, h('span', { class: 'tag buy' }, h('i'), 'Worth asking people'), h('span', { class: 'muted' }, ZONE[q.zone] || '')),
        h('p', { class: 'bet-q' }, q.kind === 'norm' ? '“' + q.text + '”' : q.text),
        h('div', { class: 'bet-nums' },
          h('div', { class: 'bet-ai' }, h('span', { class: 'lab' }, 'AI predicted'), h('b', {}, Math.round(ai) + '%'), h('span', { class: 'sub' }, what)),
          h('span', { class: 'bet-vs' }, 'vs'),
          h('div', { class: 'bet-people' }, h('span', { class: 'lab' }, 'People said'),
            people != null ? h('b', {}, Math.round(people) + '%') : h('b', { class: 'pending' }, '?'),
            h('span', { class: 'sub' }, people != null ? `${r.n} people` : 'not asked yet'))),
        C.dumbbell({ ai, people, ci: r && r.ci, width: 560, height: 40, axis: true }));
      [...dots.children].forEach((x, j) => x.classList.toggle('on', j === i));
      count.textContent = `${i + 1} of ${ids.length} questions the agent chose to pay for`;
    }
    function go(step) {
      body.classList.add('out');
      setTimeout(() => { i = (i + step + ids.length) % ids.length; draw(); body.classList.remove('out'); }, 260);
    }
    draw();
    clearInterval(betTimer);
    betTimer = setInterval(() => { if (!card.matches(':hover') && document.visibilityState === 'visible') go(1); }, 6500);
    const card = h('div', { class: 'bet' },
      h('div', { class: 'bet-top' },
        h('span', { class: 'seal-chip' }, icon(I.lock), 'Sealed ' + when(d.base.sealed_at)),
        h('code', {}, '#' + d.base.sha256.slice(0, 8) + '…'),
        d.base.verified ? h('span', { class: 'ok' }, icon(I.yes), 'Hash verified') : null),
      body,
      h('div', { class: 'bet-foot' }, count, dots,
        h('button', { class: 'iconbtn', 'aria-label': 'Previous question', onclick: () => go(-1) }, icon(I.left)),
        h('button', { class: 'iconbtn', 'aria-label': 'Next question', onclick: () => go(1) }, icon(I.right))));
    return card;
  }
  function sampleBet() {
    return h('div', { class: 'bet' }, h('div', { class: 'empty' }, h('h3', {}, 'No sealed study yet'), h('p', {}, 'Start a study and the agent’s first sealed forecast appears here.')));
  }

  const GLYPHS = {
    predict: '<svg viewBox="0 0 120 70"><rect x="0" y="4" width="68" height="10" rx="5" class="g-fill-ink"/><rect x="72" y="4" width="44" height="10" rx="5" class="g-fill-soft"/><rect x="0" y="30" width="56" height="10" rx="5" class="g-fill-ink"/><rect x="60" y="30" width="56" height="10" rx="5" class="g-fill-soft"/><rect x="0" y="56" width="78" height="10" rx="5" class="g-fill-ink"/><rect x="82" y="56" width="34" height="10" rx="5" class="g-fill-soft"/></svg>',
    seal: '<svg viewBox="0 0 96 70"><path d="M38 25v-7a10 10 0 0120 0v7" class="g" stroke-width="2.4"/><rect x="29" y="23" width="38" height="28" rx="6" class="g-fill-ink"/><rect x="46.5" y="32" width="3" height="9" rx="1.5" fill="#fff"/><text x="48" y="67" text-anchor="middle" class="g-text">#5db8e5</text></svg>',
    ask: '<svg viewBox="0 0 124 70">' + Array.from({ length: 18 }, (_, k) => { const cx = 8 + (k % 6) * 21.6, cy = 8 + Math.floor(k / 6) * 27; const on = [1, 4, 8, 9, 15].includes(k); return on ? `<circle cx="${cx}" cy="${cy}" r="7.5" class="g-fill-people"/>` : `<circle cx="${cx}" cy="${cy}" r="6" class="g g-faint" stroke-width="1.5"/>`; }).join('') + '</svg>',
    learn: '<svg viewBox="0 0 120 70"><line x1="4" y1="16" x2="116" y2="16" class="g g-faint"/><line x1="18" y1="16" x2="96" y2="16" class="g-gap"/><circle cx="18" cy="16" r="7" class="g-hollow"/><circle cx="96" cy="16" r="8" class="g-fill-people"/><line x1="4" y1="54" x2="116" y2="54" class="g g-faint"/><line x1="80" y1="54" x2="96" y2="54" class="g-gap"/><circle cx="80" cy="54" r="7" class="g-hollow"/><circle cx="96" cy="54" r="8" class="g-fill-people"/></svg>',
    publish: '<svg viewBox="0 0 104 70"><rect x="1" y="1" width="102" height="68" rx="6" class="g g-faint"/><line x1="12" y1="14" x2="92" y2="14" class="g" stroke-width="3"/><line x1="12" y1="24" x2="92" y2="24" class="g g-faint"/><line x1="12" y1="36" x2="48" y2="36" class="g" stroke-width="2.2"/><line x1="12" y1="45" x2="48" y2="45" class="g g-faint"/><line x1="12" y1="54" x2="42" y2="54" class="g g-faint"/><line x1="60" y1="45" x2="92" y2="45" class="g g-faint"/><line x1="66" y1="45" x2="86" y2="45" class="g-gap"/><circle cx="66" cy="45" r="4.5" class="g-hollow"/><circle cx="86" cy="45" r="5.5" class="g-fill-people"/></svg>',
  };

  function howItWorks() {
    const steps = [
      ['predict', 'Predict', 'Forecasts every answer three ways: as a forecaster, as a synthetic panel, and with the options reversed.'],
      ['seal', 'Seal', 'Hashes all the forecasts before anyone answers, so it can’t quietly move the goalposts later.'],
      ['ask', 'Ask', 'Pays real people through Flashpoint only where its forecasts are unsure or inconsistent — plus a few controls.', true],
      ['learn', 'Learn', 'Writes down what it got wrong, re-forecasts questions it held back, seals again, and asks again.'],
      ['publish', 'Publish', 'Prints only what AI couldn’t have predicted: a newspaper section built from the residual.'],
    ];
    return h('section', { class: 'sect', id: 'how' },
      h('div', { class: 'sect-head' },
        h('div', {}, h('p', { class: 'kicker' }, 'How it works'), h('h2', {}, 'Synthetic first. ', h('em', {}, 'Humans where it counts.'))),
        h('p', {}, 'Most research asks everyone everything. Residual treats a human answer as expensive evidence and buys it only where the AI’s own forecasts say it is likely to be wrong.')),
      h('div', { class: 'how' },
        steps.map(([k, title, text], i) => h('article', { class: 'how-step' },
          h('span', { class: 'num' }, String(i + 1).padStart(2, '0')),
          h('div', { class: 'glyph' }, icon(GLYPHS[k])),
          h('h3', {}, title), h('p', {}, text)))),
      h('div', { class: 'how-note' }, icon(I.yes),
        h('span', {}, h('b', {}, 'Noise never counts as a finding. '), 'A question is an AI miss only if an exact binomial test survives false-discovery control across the whole wave. Rehearsal data, which is drawn from the AI’s own forecast, correctly shows no misses.')));
  }

  function whySection(live) {
    const d = live ? derive(live) : null;
    const per = live && d.fw1.quote && d.fw1.quote.amount_usd ? d.fw1.quote.amount_usd / d.fw1.quote.n : null;
    return h('section', { class: 'sect' },
      h('div', { class: 'why' },
        h('div', {},
          h('p', { class: 'kicker' }, 'Why this matters'),
          h('blockquote', {}, h('span', { class: 'q' }, '“'), 'The knowledge of the particular circumstances of time and place', h('span', { class: 'q' }, '.”')),
          h('cite', {}, 'Friedrich Hayek, 1945 — on the knowledge no planner can have'),
          h('p', { class: 'context' }, 'AI already knows the average. What it can’t know is local, recent and private: what people in one state think this month, and what they believe their neighbours think. That is exactly where a newsroom — or a brand, or a city — needs to ask.')),
        h('div', { class: 'stats' },
          h('div', { class: 'stat' }, h('b', { class: 'ai' }, '≈12 pts'), h('div', {}, h('p', {}, 'How far AI-simulated survey respondents typically land from real ones.'), h('small', {}, 'Pew Research Center, 2026'))),
          per ? h('div', { class: 'stat' }, h('b', { class: 'people' }, money(per)), h('div', {}, h('p', {}, 'What one real Massachusetts adult costs through Flashpoint and Prolific.'), h('small', {}, `Live quote: ${d.fw1.quote.n} people for ${money(d.fw1.quote.amount_usd)}`))) : null,
          d ? h('div', { class: 'stat' }, h('b', {}, `${d.a.buy.length} of ${d.core.length}`), h('div', {}, h('p', {}, 'Questions the agent judged worth a human answer. The rest it trusts itself on, or holds back to test whether it learns.'), h('small', {}, 'Allocation sealed with the forecasts'))) : null,
          h('div', { class: 'stat' }, h('b', {}, '1955'), h('div', {}, h('p', {}, 'Asimov’s “Franchise”: a computer models voters so well it needs only one. Residual is built on the opposite bet.'), h('small', {}, 'Isaac Asimov, If magazine'))))));
  }

  function studyProgress(x) {
    const order = { created: 0, design: 0, designed: 1, predict: 1, predicted: 2, sealed: 3, wave1_measured: 4, learn: 4, learned: 5, wave2_measured: 6, edition: 7 };
    let n = order[x.stage];
    if (n == null) n = x.answers ? 4 : x.sealed ? 3 : 0;
    const total = x.kind === 'room' ? 5 : 7;
    if (x.kind === 'room') n = x.answers ? 5 : Math.min(n, 3);
    return { n: Math.min(n, total), total };
  }

  function studiesSection(list) {
    const cards = list.map(x => {
      const pr = studyProgress(x);
      const w = who(x);
      return h('a', { class: 'scard', href: '/s/' + x.id },
        h('div', { class: 'row' },
          h('span', { class: 'tag kind' }, { room: 'Room study', invited: 'Email study' }[x.kind] || 'Main study'),
          x.rehearsal ? h('span', { class: 'tag rehearsal' }, 'Rehearsal') : x.answers ? h('span', { class: 'tag real' }, 'Real answers') : null,
          x.sealed ? h('span', { class: 'tag good' }, icon(I.check), 'Sealed') : null),
        h('h3', {}, x.kind === 'room' ? 'What this room knows that AI doesn’t' : `What ${w.text} know that AI doesn’t`),
        h('p', {}, cleanObjective(x)),
        h('div', { class: 'ministeps' }, Array.from({ length: pr.total }, (_, i) => h('i', { class: i < pr.n ? 'done' : i === pr.n ? 'now' : '' }))),
        h('div', { class: 'meta' },
          h('span', {}, h('b', {}, `${x.questions} questions`), ` · ${x.asking} to ask · ${x.answers} answers`),
          h('span', {}, ago(x.updated))));
    });
    return h('section', { class: 'sect', id: 'studies' },
      h('div', { class: 'sect-head' },
        h('div', {}, h('p', { class: 'kicker' }, 'Studies on this Mac'), h('h2', {}, 'Open a study')),
        h('p', {}, 'The live study is sealed and its survey is built and checked in Flashpoint. The rehearsal copy runs the whole loop on simulated answers, labeled as such everywhere.')),
      h('div', { class: 'cards' }, cards,
        h('button', { class: 'scard new', onclick: () => openDrawer('main') },
          h('span', { class: 'plus' }, '+'), h('h3', {}, 'Start a new study'), h('p', {}, 'Pick a population and a question. The agent designs, forecasts and seals — free until people are asked.'))));
  }

  function footer() {
    return h('footer', { class: 'foot' },
      h('span', {}, 'Residual · Flashpoint × Amherst hackathon, December 2026'),
      h('span', {}, 'Earlier prototype: ', h('a', { href: '/missing-edition' }, 'The Missing Edition')));
  }

  /* New study drawer */
  function openDrawer(kind) {
    let mode = kind;
    const obj = h('textarea', { rows: 5, id: 'f-obj' });
    const pop = h('input', { type: 'text', id: 'f-pop' });
    const census = h('input', { type: 'checkbox' });
    const go = h('button', { class: 'btn btn-lg btn-people' });
    const body = h('div', { class: 'stack' });
    const seg = h('div', { class: 'seg-ctl', role: 'tablist' });
    function draw() {
      const room = mode === 'room';
      obj.value = room ? 'Show the room, live, where AI misjudges the people in it.' : DEFAULT_OBJECTIVE;
      pop.value = room ? 'The people in this room at the Flashpoint × Amherst closing ceremony' : DEFAULT_POPULATION;
      seg.replaceChildren(...[['main', 'Main study'], ['room', 'Room study']].map(([k, t]) => h('button', { class: mode === k ? 'on' : '', type: 'button', onclick: () => { mode = k; draw(); } }, t)));
      go.replaceChildren(room ? 'Create the room study' : 'Design and predict', h('span', { class: 'arrow' }, '→'));
      body.replaceChildren(
        h('div', { class: 'field' }, h('label', { for: 'f-obj' }, 'What do you want to learn?'), obj),
        room ? null : h('div', { class: 'field' }, h('label', { for: 'f-pop' }, 'Who should be asked?'), pop, h('small', {}, 'Recruited later through Flashpoint’s Prolific panel, filtered to this population.')),
        room ? null : h('label', { class: 'check' }, census, h('span', {}, 'Fetch Census context from Flashpoint before forecasting ', h('span', { class: 'muted' }, '(one paid call, about $0.10–0.60)'))),
        h('p', { class: 'drawer-note' }, room
          ? 'Three light questions. The AI seals its prediction of the room hours ahead; people answer on their phones through a Flashpoint link; the reveal is live on stage.'
          : 'The agent reads this week’s local news, writes about 30 questions aimed at AI blind spots, forecasts each one three ways, seals the forecasts and chooses what to buy. Uses the Anthropic key only — no wallet spend.'));
    }
    go.addEventListener('click', async () => {
      if (census.checked && mode === 'main' && !(await confirmStep({ title: 'Fetch Census context?', body: 'Flashpoint returns Census demographics for the population before the agent forecasts.', cost: 'One Flashpoint call from the wallet (about $0.10–0.60).' }))) return;
      go.disabled = true;
      try {
        const r = await api('/api/residual', { kind: mode, objective: obj.value, population: mode === 'room' ? '' : pop.value, census: census.checked, approve: census.checked });
        location.href = '/s/' + r.id;
      } catch (e) { toast(e.message); go.disabled = false; }
    });
    draw();
    drawer.replaceChildren(h('div', { class: 'drawer-in' },
      h('header', {}, h('div', {}, h('p', { class: 'kicker' }, 'New study'), h('h2', {}, 'What should the agent find out?')),
        h('button', { class: 'iconbtn', 'aria-label': 'Close', onclick: () => drawer.close() }, '✕')),
      seg, body,
      h('div', { class: 'drawer-actions' }, h('button', { class: 'btn btn-lg btn-quiet', onclick: () => drawer.close() }, 'Cancel'), go)));
    drawer.showModal();
  }
  drawer.addEventListener('click', e => { if (e.target === drawer) drawer.close(); });

  /* ======================================================================
     STUDY
     ====================================================================== */
  async function load(id) {
    clearTimeout(pollTimer); clearInterval(betTimer);
    let s;
    try { s = await api('/api/residual/' + id); }
    catch (e) { app.replaceChildren(h('div', { class: 'empty' }, h('h3', {}, 'Study not found'), h('p', {}, e.message), h('a', { class: 'btn btn-ink', href: '/' }, 'All studies'))); return; }
    current = s;
    render(s);
    if (s.status === 'running') pollTimer = setTimeout(() => load(id), 2500);
  }

  function derive(s) {
    const qs = Object.fromEntries(s.questions.map(q => [q.id, q]));
    const core = s.questions.filter(q => !q.drilldown && q.kind !== 'open');
    const a = Object.assign({ buy: [], holdout: [], controls: [], skipped: [], scores: {} }, s.allocation || {});
    const w1 = s.waves.find(w => w.number === 1), w2 = s.waves.find(w => w.number === 2);
    const audit = (w1 && w1.audit_ids) || [];
    const decision = id => a.buy.includes(id) ? 'buy' : a.holdout.includes(id) ? 'hold' : a.controls.includes(id) ? 'control' : audit.includes(id) ? 'audit' : 'skip';
    const fw = s.fieldwork || {};
    return {
      qs, core, a, decision, w1, w2, fw1: fw.wave1 || {}, fw2: fw.wave2 || {},
      base: s.seals.find(x => x.label === 'baseline'), recal: s.seals.find(x => x.label === 'recalibrated'),
      rehearsal: s.waves.some(w => w.source === 'rehearsal') || isRehearsalCopy(s),
      spent: (s.spend || []).reduce((t, x) => t + (x.usdc || 0), 0), room: s.kind === 'room',
    };
  }

  function tabsFor(s, d) {
    const t = [['overview', 'Overview'], ['questions', 'Questions', d.core.length], ['fieldwork', d.room ? 'The room' : 'Fieldwork'],
      ['results', 'Results', d.w1 && d.w1.results ? d.w1.n : null, !(d.w1 && d.w1.results)]];
    if (!d.room) t.push(['learning', 'Learning', null, !(s.learning && s.learning.recalibrated)], ['edition', 'Edition', null, !s.edition]);
    t.push(['notebook', 'Notebook']);
    return t;
  }
  function setTab(t) {
    ui.tab = t;
    history.replaceState(null, '', '#' + t);
    render(current);
    const bar = document.querySelector('.tabs');
    if (bar) {
      const top = bar.getBoundingClientRect().top + window.scrollY - 64 - (document.body.classList.contains('has-banner') ? 37 : 0);
      if (window.scrollY > top) window.scrollTo({ top, behavior: 'smooth' });
    }
  }

  function render(s) {
    const keep = window.scrollY;
    const d = derive(s);
    const tabs = tabsFor(s, d);
    const hash = location.hash.slice(1);
    ui.tab = tabs.some(t => t[0] === hash) ? hash : ui.tab && tabs.some(t => t[0] === ui.tab) ? ui.tab : 'overview';
    const w = who(s);
    document.title = `${w.short} · Residual`;
    banner.hidden = !d.rehearsal;
    banner.replaceChildren(h('b', {}, 'Rehearsal. '), 'Answers on this page are simulated from the AI’s own forecast to test the pipeline. They are not people and not findings.');
    document.body.classList.toggle('has-banner', d.rehearsal);
    crumbs.replaceChildren(h('span', { class: 'sep' }, '/'), h('a', { href: '/#studies' }, 'Studies'), h('span', { class: 'sep' }, '/'), h('span', { class: 'here' }, w.short + (d.rehearsal ? ' (rehearsal)' : '')));
    nav.replaceChildren(...[
      s.edition ? h('a', { class: 'navlink', href: '/eagle/' + s.id }, 'Eagle page') : null,
      d.room ? h('a', { class: 'navlink', href: '/room/' + s.id }, 'Room reveal') : null,
      h('a', { class: 'navlink', href: '/api/residual/' + s.id + '/export' }, 'Export')].filter(Boolean));
    const panel = h('div', { class: 'tabpanel-wrap' }, panelFor(s, d));
    if (lastTab !== ui.tab) { panel.classList.add('tabpanel'); lastTab = ui.tab; }
    app.replaceChildren(studyHero(s, d), loopBar(s, d), nextPanel(s, d), tabsBar(tabs), panel);
    window.scrollTo(0, keep);
  }

  function panelFor(s, d) {
    switch (ui.tab) {
      case 'questions': return questionsPanel(s, d);
      case 'fieldwork': return fieldworkPanel(s, d);
      case 'results': return resultsPanel(s, d);
      case 'learning': return learningPanel(s, d);
      case 'edition': return editionPanel(s, d);
      case 'notebook': return notebookPanel(s, d);
      default: return overviewPanel(s, d);
    }
  }

  function studyHero(s, d) {
    const w = who(s);
    const running = s.status === 'running', attention = s.status === 'needs_attention';
    const label = running ? (s.events.at(-1) || {}).message || 'Working' : attention ? 'Needs attention' : 'Ready';
    return h('section', { class: 's-hero' },
      h('div', {},
        h('p', { class: 'kicker' }, h('span', { class: 'dot' }), (d.room ? 'Room study' : 'Main study') + ' · started ' + when(s.created_at)),
        h('h1', {}, `What ${w.text} ${w.verb} that AI doesn’t`),
        h('p', { class: 'objective' }, cleanObjective(s)),
        h('div', { class: 'chips' },
          h('span', { class: 'status ' + (running ? 'running' : attention ? 'attention' : '') }, h('span', { class: 'pulse' }), h('span', {}, label)),
          h('span', { class: 'tag kind' }, s.population),
          d.rehearsal ? h('span', { class: 'tag rehearsal' }, 'Rehearsal copy') : null),
        attention && s.error ? h('div', { class: 'alert', }, s.error) : null),
      d.base ? h('div', { class: 'sealbox', title: 'Forecasts sealed with SHA-256 before anyone answered' },
          h('div', { class: 'top' }, h('span', {}, icon(I.lock), 'Forecasts sealed'), d.base.verified ? h('span', { class: 'ok' }, 'Verified') : h('span', { class: 'tag buy' }, 'Changed')),
          h('code', {}, d.base.sha256),
          h('small', {}, `SHA-256 of ${d.base.questions} forecasts · ${when(d.base.sealed_at)} · `, h('a', { href: '/' + d.base.file, target: '_blank', rel: 'noopener' }, 'sealed file')))
             : h('div', { class: 'sealbox none' }, 'The forecasts are sealed here before anyone is asked.'));
  }

  function loopSteps(s, d) {
    const lessons = s.learning && s.learning.lessons ? s.learning.lessons.length : 0;
    const got = d.w1 && d.w1.results;
    const steps = [
      { name: 'Design', done: d.core.length > 0, cap: d.core.length ? `${d.core.length} questions` : 'Reads the news' },
      { name: 'Predict', done: Object.keys(s.predictions).length > 0, cap: 'Three forecasts each' },
      { name: 'Seal', done: !!d.base, cap: d.base ? when(d.base.sealed_at) : 'SHA-256 hash' },
      { name: d.room ? 'Ask the room' : 'Ask people', done: !!got, cap: got ? `${d.w1.n} answers${d.rehearsal ? ', simulated' : ''}` : d.fw1.survey_id ? 'Survey built and checked' : `${d.a.buy.length || 'A few'} questions to ask` },
    ];
    if (d.room) steps.push({ name: 'Reveal', done: !!got, cap: 'Live on stage' });
    else steps.push(
      { name: 'Learn', done: !!(s.learning && s.learning.recalibrated), cap: lessons ? `${lessons} lessons, re-sealed` : 'Re-forecast, re-seal' },
      { name: 'Ask again', done: !!(d.w2 && d.w2.results), cap: d.w2 && d.w2.results ? `${d.w2.n} answers` : 'Did it learn?' },
      { name: 'Publish', done: !!s.edition, cap: s.edition ? `${s.edition.stories.length} stories` : 'The Eagle page' });
    let marked = false;
    for (const st of steps) st.state = st.done ? 'done' : (!marked ? (marked = true, 'now') : 'future');
    return steps;
  }
  function loopBar(s, d) {
    const steps = loopSteps(s, d);
    const bar = h('div', { class: 'loopbar' }, steps.map((st, i) => h('div', { class: 'lstep ' + st.state },
      h('span', { class: 'node' }, st.done ? icon(I.check) : String(i + 1)), h('b', {}, st.name), h('span', {}, st.cap))));
    bar.style.setProperty('--n', steps.length);
    return bar;
  }

  /* ---------- the next step ---------- */
  function fwSteps(s, d, n) {
    const fw = n === 1 ? d.fw1 : d.fw2, w = n === 1 ? d.w1 : d.w2;
    const items = w ? w.instrument.items.length : 0;
    const read = !!(w && w.results && (w.source === 'human' || w.source === 'room'));
    const q = fw.quote;
    const steps = [
      { key: 'draft', name: 'Build the survey in Flashpoint', desc: `Flashpoint writes the ${items} questions in a random order. It stays unpublished.`, done: !!fw.survey_id, result: fw.survey_id ? `Built ${when(fw.drafted_at)} · survey ${fw.survey_id.slice(0, 8)}` : null },
      { key: 'qa', name: 'Have Flashpoint check it', desc: 'Flashpoint walks a respondent’s path and checks every screen before anyone sees it.', done: !!fw.qa, result: fw.qa ? (fw.qa.design_verified ? `Verified · ${(fw.qa.blockers || []).length} blockers` : 'Has findings — read Flashpoint’s reply') : null },
    ];
    if (d.room) steps.push(
      { key: 'publish', name: 'Publish the room link', desc: 'A public link for the people in the room. No recruitment, no sample cost.', done: !!fw.public_url, result: fw.public_url || null },
      { key: 'read', name: 'Read the room’s answers', desc: 'Pulls the answers back and scores the sealed forecast.', done: read, repeat: true, result: fw.last_read ? `${fw.last_read.rows} answers at ${clock(fw.last_read.at)}` : null });
    else steps.push(
      { key: 'quote', name: 'Get a Prolific quote', desc: 'Massachusetts adults on Prolific. A quote only — nothing is charged for the sample.', done: !!q, repeat: true, result: q ? `${q.n} people · ${money(q.amount_usd)}${q.amount_usd ? ` · ${money(q.amount_usd / q.n)} each` : ''}` : null },
      { key: 'confirm', name: 'Accept the quote', desc: 'Returns an exact, structured payment request for the sample: amount and payee.', done: !!fw.intent, result: fw.intent ? (fw.intent.ready ? `Payment request: ${money(fw.intent.amount_usdc)} to ${fw.intent.pay_to.slice(0, 6)}…${fw.intent.pay_to.slice(-4)}` : 'No structured payment request — read Flashpoint’s reply') : null },
      { key: 'pay', name: 'Pay from the agent’s wallet', desc: 'Only the exact requested amount, and only after you approve it on screen.', done: !!fw.paid_at, result: fw.paid_at ? `Paid ${when(fw.paid_at)}` : null },
      { key: 'read', name: 'Read the answers', desc: 'Pulls the answers back from Flashpoint and scores the sealed forecast.', done: read, repeat: true, result: fw.last_read ? `${fw.last_read.rows} answers at ${clock(fw.last_read.at)}` : null });
    let marked = false;
    for (const st of steps) st.state = st.done ? 'done' : (!marked ? (marked = true, 'now') : 'future');
    return steps;
  }

  async function paidStep(s, step, wave, params = {}) {
    const what = (s.steps || {})[step] || STEP_NAME[step] || step;
    const cost = step === 'pay' ? `Exact amount: ${money(params.approved_usdc)} USDC from the agent’s wallet to ${params.pay_to}.` : 'One Flashpoint call, about $0.50, paid from the agent’s wallet. Every authorization is logged.';
    const ok = await confirmStep({ title: STEP_NAME[step] || 'Run a paid step', body: what, cost, ok: step === 'pay' ? 'Pay ' + money(params.approved_usdc) : 'Approve and run' });
    if (!ok) return;
    act(() => api(`/api/residual/${s.id}/fieldwork`, { step, wave, approve: true, params }), 'Sent to Flashpoint — this can take a few minutes.');
  }

  function nextStep(s, d) {
    if (s.status === 'running') return { tone: 'running', title: 'The agent is working', body: (s.events.at(-1) || {}).message || 'One moment.' };
    if (!d.core.length) return { title: 'Design and predict', body: 'The agent reads this week’s local news, writes about 30 questions aimed at AI blind spots, and forecasts each one three ways.', cost: 'Free · uses the Anthropic key', btn: ['Design and predict', () => act(() => api(`/api/residual/${s.id}/prepare`, {}), 'Designing and predicting…')] };
    if (!s.allocation) return { tone: 'running', title: 'Sealing the forecasts', body: 'Waiting for the forecasts to finish.' };
    if (s.fieldwork && s.fieldwork.inflight) return { title: 'Check one Flashpoint call', body: `A call (${s.fieldwork.inflight.key}) ended without a clear result. Look it up in the Flashpoint app, then mark it checked.`, btn: ['I checked it', () => act(() => api(`/api/residual/${s.id}/acknowledge`, {}), 'Marked as checked')] };
    for (const n of d.room ? [1] : [1, 2]) {
      const w = n === 1 ? d.w1 : d.w2;
      if (n === 2) {
        if (!(d.w1 && d.w1.results)) break;
        if (!(s.learning && s.learning.recalibrated)) return { title: 'Learn from what it got wrong', body: 'The agent writes down transferable lessons, re-forecasts the held-out questions with them, and seals the new forecasts before asking anyone.', cost: 'Free · uses the Anthropic key', btn: ['Learn from wave 1', () => act(() => api(`/api/residual/${s.id}/learn`, {}), 'Learning from the residual…')] };
      }
      if (w && w.results) continue;
      if (!w) return { title: n === 1 ? 'Turn the chosen questions into a survey' : 'Plan wave 2', body: n === 1 ? `${d.a.buy.length} questions worth asking plus ${d.a.controls.length} controls, with a “what do others think?” follow-up on each belief question.` : 'The held-out questions, re-forecast and sealed, plus drilldowns on the biggest misses.', cost: 'Free', btn: ['Plan the survey', () => act(() => api(`/api/residual/${s.id}/plan`, { wave: n }), 'Survey planned')], tab: 'fieldwork' };
      const st = fwSteps(s, d, n).find(x => x.state === 'now');
      if (st) return fieldNext(s, d, n, st);
    }
    if (!d.room && !s.edition) return { title: 'Write the edition', body: 'A newspaper section that prints only what the AI could not have predicted. Numbers and charts come from the data; the model writes the words.', cost: 'Free · uses the Anthropic key', btn: ['Write the edition', () => act(() => api(`/api/residual/${s.id}/edition`, {}), 'Writing the edition…')] };
    if (d.room) return { tone: 'done', title: 'Ready for the reveal', body: 'Open the full-screen reveal and walk the room through each sealed prediction, one at a time.', link: ['Open the room reveal', '/room/' + s.id] };
    return { tone: 'done', title: 'The loop is complete', body: 'Predicted, sealed, asked, learned, asked again, published. The Eagle page prints only what the AI could not have predicted.', link: ['Open the Eagle page', '/eagle/' + s.id] };
  }

  function fieldNext(s, d, n, st) {
    const fw = n === 1 ? d.fw1 : d.fw2, wallet = s.wallet;
    const out = { title: (n === 2 ? 'Wave 2: ' : '') + st.name, body: st.desc, tab: 'fieldwork', cost: 'About $0.50 · one Flashpoint call', btn: [STEP_NAME[st.key] || 'Run', () => paidStep(s, st.key, n)] };
    if (st.key === 'confirm' && fw.quote) {
      out.title = 'Accept the Prolific quote';
      out.body = `Flashpoint quoted ${money(fw.quote.amount_usd)} for ${fw.quote.n} Massachusetts adults${fw.quote.amount_usd ? ` (${money(fw.quote.amount_usd / fw.quote.n)} each)` : ''}. Accepting returns an exact payment request; you approve that amount before anything is paid.`;
      out.btn = ['Accept the quote', () => paidStep(s, 'confirm', n)];
      const pl = powerLine(s, fw.quote.n);
      if (pl) out.body += ' ' + pl;
      if (wallet && fw.quote.amount_usd && wallet.remaining_usdc < fw.quote.amount_usd) out.block = `Paying for the sample needs a wallet top-up first. The wallet has ${money(wallet.remaining_usdc)} left under its ${money(wallet.cap_usdc)} cap.`;
    }
    if (st.key === 'pay') {
      const amt = fw.intent && fw.intent.ready ? fw.intent.amount_usdc : null;
      out.title = 'Pay for the sample';
      out.cost = amt ? `Exact amount · ${money(amt)} USDC` : 'Waiting for the payment request';
      out.btn = [amt ? 'Pay ' + money(amt) : 'Pay', () => paidStep(s, 'pay', n, { approved_usdc: amt, pay_to: fw.intent.pay_to }), !amt];
      if (wallet && amt && wallet.remaining_usdc < amt) out.block = `The wallet has ${money(wallet.remaining_usdc)} left under its cap. Top it up and raise FLASHPOINT_MAX_USDC before paying.`;
    }
    if (st.key === 'quote') out.btn = ['Get a quote for 50', () => paidStep(s, 'quote', n, { n: 50 })];
    if (st.key === 'read') out.body = 'Pull the latest answers back from Flashpoint. Repeat until enough are in; each read re-scores the sealed forecast.';
    return out;
  }

  function nextPanel(s, d) {
    const nx = nextStep(s, d);
    const busy = s.status === 'running';
    return h('section', { class: 'next ' + (nx.tone || '') },
      h('div', {},
        h('p', { class: 'kicker' }, nx.tone === 'done' ? 'Done' : nx.tone === 'running' ? 'In progress' : 'Next step'),
        h('h2', {}, nx.title), h('p', {}, nx.body),
        nx.block ? h('div', { class: 'block' }, nx.block) : null),
      h('div', { class: 'act' },
        nx.cost ? h('span', { class: 'cost' }, nx.cost) : null,
        nx.btn ? h('button', { class: 'btn btn-lg btn-people', disabled: nx.btn[2] || busy, onclick: nx.btn[1] }, nx.btn[0], h('span', { class: 'arrow' }, '→')) : null,
        nx.link ? h('a', { class: 'btn btn-lg btn-ink', href: nx.link[1] }, nx.link[0], h('span', { class: 'arrow' }, '→')) : null,
        nx.tab && ui.tab !== nx.tab ? h('button', { class: 'btn btn-sm btn-quiet', onclick: () => setTab(nx.tab) }, 'See every step') : null));
  }

  function tabsBar(tabs) {
    return h('nav', { class: 'tabs', 'aria-label': 'Study sections' }, tabs.map(([k, label, count, later]) =>
      h('button', { class: 'tab' + (ui.tab === k ? ' on' : '') + (later ? ' later' : ''), onclick: () => setTab(k), 'aria-current': ui.tab === k ? 'page' : null },
        label, count != null ? h('span', { class: 'count' }, count) : null)));
  }

  /* ---------- Overview ---------- */
  function overviewPanel(s, d) {
    const k = d.room
      ? [[d.core.length, 'questions forecast before anyone answered'], [d.w1 ? d.w1.instrument.items.length : '—', 'screens on each phone'],
         [d.w1 ? `${Math.round(d.w1.instrument.estimated_minutes * 10) / 10} min` : '—', 'to answer'], [d.w1 ? d.w1.n || 0 : 0, 'answers from the room so far', 'people'], [money(d.spent), 'spent from the wallet so far']]
      : [[d.core.length, 'questions forecast before anyone answered'], [d.a.buy.length, 'worth paying real people for', 'people'],
         [d.a.holdout.length, 'held back to test whether it learns', 'ai'], [d.a.controls.length, 'controls, where it should be right'], [money(d.spent), 'spent from the wallet so far']];
    const kpis = h('div', { class: 'kpis' }, k.map(([v, t, c]) => h('div', { class: 'kpi ' + (c || '') }, h('b', {}, v), h('span', {}, t))));
    kpis.style.setProperty('--n', k.length);
    if (!s.allocation) return h('div', { class: 'stack' }, h('div', { class: 'empty' }, h('h3', {}, 'Nothing sealed yet'), h('p', {}, 'Once the agent has designed and forecast the questions, this page shows where it expects to be wrong.')));
    return h('div', {}, kpis,
      h('div', { class: 'ov-grid' }, allocationCard(s, d),
        h('div', { class: 'stack' },
          realCard(s, d))));
  }

  function allocationCard(s, d) {
    const pts = d.core.filter(q => d.a.scores[q.id]).map(q => {
      const sc = d.a.scores[q.id];
      return { id: q.id, x: sc.uncertainty, y: sc.variant_spread, cls: d.decision(q.id), label: q.text, score: sc.score };
    });
    const wrap = h('div', { class: 'chart-wrap' });
    const tip = h('div', { class: 'tip', role: 'status' });
    const svg = C.scatter(pts, {
      onHover: (p, el) => {
        if (!p) { tip.classList.remove('on'); return; }
        const box = wrap.getBoundingClientRect(), r = el.getBoundingClientRect();
        tip.replaceChildren(h('b', {}, `${DECISION[p.cls]} · ${p.id}`), h('div', { class: 'tq' }, p.label));
        const x = Math.max(150, Math.min(box.width - 150, r.left + r.width / 2 - box.left));
        tip.style.left = x + 'px'; tip.style.top = (r.top - box.top) + 'px';
        tip.classList.add('on');
      },
    });
    wrap.append(svg, tip);
    return h('div', { class: 'panel panel-pad' },
      h('h3', {}, 'Where the AI expects to be wrong'),
      h('p', { class: 'sub' }, 'Every question, placed by how unsure the AI is and how much its three separate forecasts disagree. It pays people for the top right, holds some back to test learning, and keeps controls where it should be right. Hover a dot to read the question.'),
      wrap,
      h('div', { class: 'legend' }, ['buy', 'hold', 'control', 'audit', 'skip'].filter(k => k !== 'audit' || pts.some(p => p.cls === 'audit')).map(k => h('span', {}, h('i', { class: k }), DECISION[k]))),
      h('p', { class: 'method' }, d.a.method || ''));
  }

  function sealCard(seal, title, sub) {
    return h('div', { class: 'panel panel-pad sealcard' },
      h('h3', {}, title), h('p', { class: 'sub' }, sub),
      h('div', { class: 'hash' }, seal.sha256),
      h('div', { class: 'row' }, h('span', {}, `${seal.questions} forecasts · ${when(seal.sealed_at)}`),
        seal.verified ? h('span', { class: 'tag good' }, icon(I.check), 'Verified just now') : h('span', { class: 'tag buy' }, 'Changed since sealing')),
      h('p', { class: 'method' }, 'Anyone can re-hash ', h('a', { href: '/' + seal.file, target: '_blank', rel: 'noopener' }, 'the sealed file'), ' and get the same fingerprint.'));
  }

  function realCard(s, d) {
    const src = d.w1 && d.w1.source;
    const rows = [
      [true, 'Forecasts', 'real model output, sealed before fieldwork.'],
      [!!d.fw1.survey_id, 'Survey', d.fw1.survey_id ? 'built and checked inside Flashpoint.' : 'not built yet.'],
      [src === 'human' || src === 'room', 'People', src === 'human' ? `${d.w1.n} real answers via Prolific.` : src === 'room' ? `${d.w1.n} real answers from the room.` : src === 'rehearsal' ? 'none. This copy uses simulated answers, labeled everywhere.' : 'none yet. Results fill in as they answer.'],
      [d.spent > 0, 'Money', d.spent > 0 ? `${money(d.spent)} of real Flashpoint calls, logged one by one.` : 'nothing spent yet.'],
    ];
    return h('div', { class: 'panel panel-pad' }, h('h3', {}, 'What’s real on this page'),
      h('ul', { class: 'real-list' }, rows.map(([ok, label, text]) => h('li', {}, icon(ok ? I.yes : I.no), h('span', {}, h('b', {}, label + ': '), text)))));
  }

  /* ---------- Questions ---------- */
  function questionsPanel(s, d) {
    if (!d.core.length) return h('div', { class: 'empty' }, h('h3', {}, 'No questions yet'), h('p', {}, s.status === 'running' ? 'The agent is designing them now.' : 'Design and predict to start.'));
    const counts = { all: d.core.length };
    for (const q of d.core) counts[d.decision(q.id)] = (counts[d.decision(q.id)] || 0) + 1;
    const filters = h('div', { class: 'filters' }, [['all', 'All questions'], ['buy', DECISION.buy], ['hold', DECISION.hold], ['control', 'Controls'], ['audit', 'Random audits'], ['skip', DECISION.skip]]
      .filter(([k]) => k === 'all' || counts[k])
      .map(([k, label]) => h('button', { class: 'chip' + (ui.filter === k ? ' on' : ''), onclick: () => { ui.filter = k; render(current); } }, label, h('b', {}, counts[k] || 0))));
    const order = { buy: 0, hold: 1, control: 2, audit: 3, skip: 4 };
    const score = q => (d.a.scores[q.id] || {}).score || 0;
    const rows = d.core.filter(q => ui.filter === 'all' || d.decision(q.id) === ui.filter)
      .sort((x, y) => order[d.decision(x.id)] - order[d.decision(y.id)] || score(y) - score(x))
      .map(q => qRow(s, d, q));
    return h('div', {}, filters, h('div', { class: 'qlist' }, rows));
  }
  function qRow(s, d, q) {
    const p = s.predictions[q.id], dec = d.decision(q.id);
    return h('article', { class: 'qrow ' + dec },
      h('div', {},
        h('div', { class: 'top' }, s.allocation ? h('span', { class: 'tag ' + dec }, DECISION[dec]) : null, h('span', { class: 'zone' }, ZONE[q.zone] || q.zone), h('span', { class: 'qid' }, q.id)),
        h('h4', {}, q.kind === 'norm' ? '“' + q.text + '”' : q.text),
        q.why_ai_may_miss ? h('p', { class: 'why' }, q.why_ai_may_miss) : null),
      h('div', { class: 'fc' }, p ? [
        h('div', { class: 'lab' }, h('span', {}, 'Sealed AI forecast'), h('span', {}, 'Key answer ', h('b', {}, pct(p.dist[q.headline])))),
        C.distBar(q.options, p.dist, q.headline),
        h('div', { class: 'foot' },
          h('span', {}, 'Its three forecasts differ by ', h('b', {}, '±' + p.spread_pp.toFixed(1) + ' pts')),
          q.kind === 'norm' && p.perceived_mean != null ? h('span', {}, 'Predicted guess of others ', h('b', {}, Math.round(p.perceived_mean) + '%')) : null),
      ] : h('span', { class: 'muted' }, 'Forecasting…')));
  }

  /* ---------- Fieldwork ---------- */
  function fieldworkPanel(s, d) {
    if (!s.allocation) return h('div', { class: 'empty' }, h('h3', {}, 'Fieldwork starts after the seal'), h('p', {}, 'The agent has to commit to its forecasts before it may ask anyone.'));
    const blocks = [];
    const fw1 = d.fw1;
    if (!d.room && d.w1 && !(d.w1.audit_ids || []).length && !(d.w1.rows || []).length && !fw1.intent && !fw1.paid_at) {
      blocks.push(h('div', { class: 'panel panel-pad revise' },
        h('div', {}, h('p', { class: 'kicker' }, 'Recommended before paying'), h('h3', {}, 'Revise wave 1: add random audits and demographics'),
          h('p', { class: 'sub' }, 'Adds four questions the agent chose not to buy, picked at random from the seal’s hash, so the results can show whether it really knows where it is wrong. Adds age, gender and education so the opt-in Prolific sample can be compared with Census figures. Seals the analysis plan first. Free here; the survey then has to be rebuilt and checked in Flashpoint (about $1.50 of calls).')),
        h('button', { class: 'btn btn-ink', disabled: s.status === 'running', onclick: async () => {
          if (!(await confirmStep({ title: 'Revise wave 1?', body: 'The current plan and the Flashpoint draft are kept on record but replaced. Nothing is charged now.', cost: '', ok: 'Revise wave 1' }))) return;
          act(() => api(`/api/residual/${s.id}/replan`, { wave: 1 }), 'Wave 1 revised and its analysis plan sealed');
        } }, 'Revise wave 1')));
    }
    blocks.push(waveBlock(s, d, 1));
    if (!d.room && s.learning && s.learning.recalibrated) blocks.push(waveBlock(s, d, 2));
    return h('div', { class: 'stack' }, blocks);
  }

  function waveBlock(s, d, n) {
    const w = n === 1 ? d.w1 : d.w2, fw = n === 1 ? d.fw1 : d.fw2;
    const title = n === 1 ? (d.room ? 'Ask the room' : 'Wave 1 · ask real people') : 'Wave 2 · ask again';
    if (!w) {
      return h('div', { class: 'panel panel-pad' }, h('p', { class: 'kicker' }, 'Not planned yet'), h('h3', {}, title),
        h('p', { class: 'sub' }, n === 1 ? 'Turns the chosen questions into a survey. Free.' : 'The held-out questions, re-forecast with what it learned and sealed again, plus drilldowns on the biggest misses.'),
        h('div', { class: 'row' }, h('button', { class: 'btn btn-ink', onclick: () => act(() => api(`/api/residual/${s.id}/plan`, { wave: n }), 'Survey planned') }, 'Plan the survey')));
    }
    const steps = fwSteps(s, d, n);
    const src = w.source ? h('span', { class: 'tag ' + (w.source === 'rehearsal' ? 'rehearsal' : 'real') }, w.source_label + ` · ${w.n} answers`) : null;
    const left = h('div', { class: 'panel panel-pad' },
      h('div', { class: 'wavehead' }, h('div', {}, h('p', { class: 'kicker' }, d.room ? 'Flashpoint public link' : 'Flashpoint + Prolific · Massachusetts adults'), h('h3', {}, title)), src),
      h('p', { class: 'sub' }, w.purpose),
      h('ol', { class: 'timeline' }, steps.map((st, i) => tstep(s, d, n, st, i, fw))));
    return h('div', { class: 'fw-grid' },
      h('div', {}, left, repliesDetails(s, n), fw.quote ? quoteDetails(fw.quote) : null, altFill(s, d, n, w)),
      phoneMock(w, n));
  }

  function tstep(s, d, n, st, i, fw) {
    const busy = s.status === 'running';
    const cls = st.state === 'now' ? 'btn-people' : 'btn-quiet';
    const side = [];
    if (st.key === 'pay') {
      const amt = fw.intent && fw.intent.ready ? fw.intent.amount_usdc : null;
      if (!st.done) side.push(h('button', { class: 'btn btn-sm ' + cls, disabled: !amt || busy, onclick: () => paidStep(s, 'pay', n, { approved_usdc: amt, pay_to: fw.intent.pay_to }) }, amt ? 'Pay ' + money(amt) : 'Pay'));
      side.push(h('span', { class: 'price' }, amt ? 'Exact amount' : 'After the request'));
    } else if (st.key === 'quote') {
      const input = h('input', { type: 'number', min: 5, max: 200, value: fw.quote ? fw.quote.n : 50, 'aria-label': 'Number of people' });
      input.addEventListener('input', () => { const el = input.closest('.tstep').querySelector('.power'); if (el) el.textContent = powerLine(s, Number(input.value)); });
      side.push(h('div', { class: 'row' }, input, h('button', { class: 'btn btn-sm ' + cls, disabled: busy, onclick: () => paidStep(s, 'quote', n, { n: Number(input.value) }) }, st.done ? 'Re-quote' : 'Get quote')));
      side.push(h('span', { class: 'price' }, '≈ $0.50 per call'));
    } else if (st.key === 'publish' && !fw.public_url && (s.fieldwork.log || []).some(l => l.key === `w${n}_publish`)) {
      side.push(h('button', { class: 'btn btn-sm btn-people', disabled: busy, onclick: () => paidStep(s, 'publish', n, { confirm: true }) }, 'Confirm publish'));
      side.push(h('span', { class: 'price' }, '≈ $0.50 per call'));
    } else {
      if (!st.done || st.repeat) side.push(h('button', { class: 'btn btn-sm ' + cls, disabled: busy, onclick: () => paidStep(s, st.key, n) }, st.key === 'read' ? (st.done ? 'Read again' : 'Read') : 'Run'));
      side.push(h('span', { class: 'price' }, st.done && !st.repeat ? 'Done' : '≈ $0.50 per call'));
    }
    return h('li', { class: 'tstep ' + st.state },
      h('span', { class: 'node' }, st.done ? icon(I.check) : String(i + 1)),
      h('div', {}, h('h4', {}, st.name), h('p', {}, st.desc),
        st.result ? h('div', { class: 'result' }, icon(I.check), st.result) : null,
        st.key === 'quote' && s.power ? h('p', { class: 'power' }, powerLine(s, fw.quote ? fw.quote.n : 50)) : null,
        st.key === 'quote' && fw.quote ? quoteBreak(fw.quote) : null),
      h('div', { class: 'side' }, side));
  }

  function quoteBreak(q) {
    const rows = [...String(q.text || '').matchAll(/^\|\s*\**([^|*]+?)\**\s*\|\s*\**\$?([\d,]+\.\d{2})[^|]*\|\s*$/gm)].map(m => [m[1].trim(), Number(m[2].replace(/,/g, ''))]).filter(([label]) => !/per respondent/i.test(label));
    if (!rows.length) return null;
    return h('div', { class: 'quote-break' }, rows.map(([label, v]) => h('div', { class: /total/i.test(label) ? 'total' : '' }, h('span', {}, label), h('span', { class: 'tnum' }, money(v)))));
  }

  function repliesDetails(s, n) {
    const log = (s.fieldwork.log || []).filter(l => l.key.startsWith(`w${n}_`)).slice().reverse();
    if (!log.length) return null;
    const name = key => { const m = /_(draft|qa|quote|confirm|pay|publish|read)(?:_(\d+))?/.exec(key); return m ? STEP_NAME[m[1]] + (m[2] && m[1] === 'quote' ? ` (${m[2]} people)` : '') : key; };
    return h('details', { class: 'more' }, h('summary', {}, `What Flashpoint said (${log.length} ${log.length === 1 ? 'reply' : 'replies'})`),
      h('div', { class: 'in' }, log.map(l => h('div', {}, h('div', { class: 'reply-head' }, h('span', {}, name(l.key)), h('span', {}, `${money(l.usdc)} · ${when(l.at)}`)), h('div', { class: 'reply' }, l.reply)))));
  }
  function quoteDetails(q) {
    return h('details', { class: 'more' }, h('summary', {}, 'The full Prolific quote'), h('div', { class: 'in' }, h('div', { class: 'reply' }, q.text)));
  }
  function altFill(s, d, n, w) {
    const box = h('textarea', { class: 'import', placeholder: 'Paste a Flashpoint CSV or JSON export. Columns use the question labels (R03, R03_EST, …).' });
    const real = w.source === 'human' || w.source === 'room';
    return h('details', { class: 'more' }, h('summary', {}, 'Other ways to fill this wave'),
      h('div', { class: 'in' },
        h('p', { class: 'muted' }, 'Rehearsal draws answers from the AI’s own forecast to exercise the pipeline. It is labeled on every page and never counts as people.'),
        h('div', { class: 'row' }, h('button', { class: 'btn btn-sm btn-quiet', disabled: real, onclick: () => act(() => api(`/api/residual/${s.id}/rehearse`, { wave: n, n: 50 }), 'Rehearsal filled — simulated, not people') }, 'Rehearse with simulated answers (free)')),
        box,
        h('div', { class: 'row' }, h('button', { class: 'btn btn-sm btn-quiet', onclick: () => act(() => api(`/api/residual/${s.id}/import`, { wave: n, source: d.room ? 'room' : 'human', text: box.value }), 'Imported real responses') }, 'Import real responses'))));
  }

  function phoneMock(w, n) {
    const items = w.instrument.items;
    let i = Math.min(ui.phone[n] || 0, items.length - 1);
    const screen = h('div', { class: 'phone-screen' });
    const draw = () => {
      const it = items[i];
      const bar = h('span'); bar.style.width = ((i + 1) / items.length * 100) + '%';
      const body = it.type === 'number_0_100'
        ? h('div', { class: 'ph-slider' }, h('div', { class: 'val' }, '50'), h('div', { class: 'rail' }, h('span'), h('i')), h('div', { class: 'ends' }, h('span', {}, '0'), h('span', {}, '100')))
        : h('div', { class: 'ph-opts' }, (it.options || []).map(o => h('div', { class: 'ph-opt' }, h('i'), o.label)));
      screen.replaceChildren(
        h('div', { class: 'ph-progress' }, bar),
        h('div', { class: 'ph-count' }, h('span', {}, `Question ${i + 1} of ${items.length}`), h('span', {}, `about ${Math.round(w.instrument.estimated_minutes)} min`)),
        h('p', { class: 'ph-q' }, it.text), body,
        h('div', { class: 'ph-nav' },
          h('button', { class: 'btn btn-sm btn-quiet', disabled: i === 0, onclick: () => { i--; ui.phone[n] = i; draw(); } }, 'Back'),
          h('button', { class: 'btn btn-sm btn-ink', disabled: i === items.length - 1, onclick: () => { i++; ui.phone[n] = i; draw(); } }, 'Next')));
    };
    draw();
    return h('aside', { class: 'phone' }, h('div', { class: 'phone-frame' }, screen),
      h('p', { class: 'phone-cap' }, `What a respondent sees · ${items.length} screens, shuffled per person`));
  }

  /* ---------- Results ---------- */
  function resultsPanel(s, d) {
    const blocks = [];
    blocks.push(d.w1 && d.w1.results ? resultBlock(s, d, d.w1) : pendingResults(s, d));
    if (d.w2 && d.w2.results) blocks.push(resultBlock(s, d, d.w2));
    return h('div', { class: 'stack' }, blocks);
  }
  function legend(withPerceived) {
    return h('div', { class: 'legend' },
      h('span', {}, h('i', { class: 'ai' }), 'AI forecast, sealed'), h('span', {}, h('i', { class: 'people' }), 'What people said'),
      h('span', {}, h('i', { class: 'ci' }), '95% interval'), withPerceived ? h('span', {}, h('i', { class: 'perceived' }), 'What people guessed others think') : null);
  }
  function dollarsOf(v) { return v == null ? '—' : '$' + (v >= 1000 ? Math.round(v).toLocaleString() : v.toFixed(v < 10 ? 2 : 0)); }
  function resultBlock(s, d, w) {
    const rs = Object.values(w.results).filter(r => r.verdict !== 'no_answers').sort((a, b) => Math.abs(b.gap_pp || 0) - Math.abs(a.gap_pp || 0));
    const misses = rs.filter(r => r.verdict === 'wrong' || r.verdict === 'confidently_wrong');
    const l = w.ledger || {};
    const rehearsal = w.source === 'rehearsal';
    const prim = (w.summary && w.summary.primary) || { test: 'joint' };
    const primSig = prim.rejected != null ? prim.rejected
      : !!(w.summary && w.summary.joint && w.summary.joint.p_value != null && w.summary.joint.p_value < 0.05);
    const errPts = w.summary && w.summary.error && w.summary.error.debiased_rmse_pp;
    const headline = primSig
      ? ['The sealed AI is off by about ', h('em', {}, `${Math.round(errPts)} points`), ' on these questions.']
      : misses.length
        ? ['The sealed AI missed ', h('em', {}, `${misses.length} of ${rs.length}`), ' questions.']
        : ['No reliable gap between the sealed AI and these answers', rehearsal ? h('em', {}, ' — as it should be.') : '.'];
    const sum = w.summary || {}, err = sum.error || {}, joint = sum.joint || {};
    const k = [[w.n, 'answers', '']];
    if (err.k) k.push([`${err.debiased_rmse_pp} pts`, 'average AI error, with sampling noise removed', 'ai']);
    const bet = sum.betting || {}, holm = sum.holm || {};
    if (prim.test === 'betting' && bet.k) k.push([dollarsOf(bet.overall), `$1 bet against the sealed AI on all ${bet.k} questions (sealed test: $20 calls it wrong)`, '']);
    else if (prim.test === 'holm' && holm.k) k.push([`p ${fmtP(holm.min_adjusted_p).startsWith('<') ? '' : '= '}${fmtP(holm.min_adjusted_p)}`, `smallest Holm-adjusted p across ${holm.k} questions (sealed test)`, '']);
    else if (joint.k) k.push([`p ${fmtP(joint.p_value).startsWith('<') ? '' : '= '}${fmtP(joint.p_value)}`, `joint test across all ${joint.k} questions (assumes independent questions)`, '']);
    k.push([misses.length, 'single questions confirmed as misses', 'people']);
    if (l.controls) k.push([`${l.controls_ai_right} / ${l.controls}`, 'controls the AI got right', '']);
    const kpis = h('div', { class: 'kpis' }, k.map(([v, t, c]) => h('div', { class: 'kpi ' + c }, h('b', {}, v), h('span', {}, t))));
    kpis.style.setProperty('--n', k.length);
    const method = err.k ? h('p', { class: 'method' },
      `The raw average gap is ${err.naive_mae_pp} points, but with ${w.n} answers per question, sampling noise alone would produce about ${err.noise_mae_pp}. `,
      sum.per_question_mde_pp ? `One question on its own can only confirm a gap of about ${Math.round(sum.per_question_mde_pp)} points or more, so “no clear miss” is not proof the AI was right. ` : '',
      { betting: `Sealed test: testing by betting, checked after every answer. A single question counts as a miss only if its own bet reaches $${bet.per_question_threshold || 20} (the $20 bar times the number of questions). `,
        holm: 'Sealed test: exact binomial per question with Holm correction at 5%, valid however the questions correlate. ',
        joint: 'Single-question misses use exact binomial tests with false-discovery control at q = 0.10; the joint test assumes the questions are independent, which answers from the same people are not. ' }[prim.test] || '',
      sum.not_sure && sum.not_sure.k ? `Pre-specified check: across ${sum.not_sure.k} questions with a “Not sure” option, people chose it ${sum.not_sure.mean_gap_pp} points ${sum.not_sure.mean_gap_pp >= 0 ? 'more' : 'less'} often than the AI predicted (sign test p ${fmtP(sum.not_sure.sign_test_p).startsWith('<') ? '' : '= '}${fmtP(sum.not_sure.sign_test_p)}).` : '') : null;
    return h('section', {},
      h('div', { class: 'res-head' },
        h('div', {}, h('p', { class: 'kicker' }, `Wave ${w.number} · `, h('span', { class: 'tag ' + (rehearsal ? 'rehearsal' : 'real') }, w.source_label)),
          h('h2', {}, headline),
          rehearsal ? h('p', { class: 'muted' }, 'Rehearsal answers are drawn from the AI’s own forecast, so a correct pipeline reports no misses. This is the null test.') : null),
        legend(rs.some(r => r.perceived && r.perceived.mean != null))),
      kpis, method,
      sum.allocation_check && sum.allocation_check.asked.k && sum.allocation_check.audit_and_controls.k ? h('div', { class: 'panel panel-pad allocheck' },
        h('h3', {}, 'Does the agent know where it is wrong?'),
        h('p', { class: 'sub' }, `Noise-corrected error on the ${sum.allocation_check.asked.k} questions it paid for: ${sum.allocation_check.asked.debiased_rmse_pp} pts. On ${sum.allocation_check.audit_and_controls.k} random audits and controls: ${sum.allocation_check.audit_and_controls.debiased_rmse_pp} pts. If the agent's judgement is good, the first number is larger. With this few questions, treat it as a directional check.`)) : null,
      h('div', { class: 'rlist' }, rs.map(r => rRow(d.qs[r.id], r))));
  }
  function rRow(q, r) {
    const head = q.options.find(o => o.code === r.headline);
    const perceived = r.perceived && r.perceived.mean != null ? r.perceived.mean : null;
    return h('article', { class: 'rrow' },
      h('div', {},
        h('h4', {}, q.kind === 'norm' ? '“' + q.text + '”' : q.text),
        h('div', { class: 'meta' },
          h('span', { class: 'verdict ' + r.verdict }, VERDICT[r.verdict] || r.verdict),
          h('span', {}, 'Share answering “' + (head ? head.label : r.headline) + '”'),
          h('span', {}, 'n = ' + r.n),
          r.ci ? h('span', {}, `interval ${pct(r.ci[0])}–${pct(r.ci[1])}`) : null,
          perceived != null ? h('span', {}, 'guessed others ', h('b', {}, Math.round(perceived) + '%')) : null)),
      C.dumbbell({ ai: r.ai_share * 100, people: r.human_share != null ? r.human_share * 100 : null, ci: r.ci, perceived, labels: true, width: 520, height: 40 }));
  }
  function pendingResults(s, d) {
    const ids = d.w1 ? d.w1.question_ids : d.a.buy.concat(d.a.controls);
    const rows = ids.map(id => d.qs[id]).filter(Boolean).map(q => {
      const p = s.predictions[q.id];
      const head = q.options.find(o => o.code === q.headline) || q.options[0];
      return h('article', { class: 'rrow pending' },
        h('div', {}, h('h4', {}, q.kind === 'norm' ? '“' + q.text + '”' : q.text),
          h('div', { class: 'meta' }, h('span', { class: 'tag ' + d.decision(q.id) }, DECISION[d.decision(q.id)]), h('span', {}, 'Share answering “' + head.label + '”'))),
        h('div', {}, C.dumbbell({ ai: p ? p.dist[q.headline] * 100 : null, people: null, labels: true, width: 520, height: 40 }),
          h('div', { class: 'ghost' }, h('span', { class: 'bet-people' }, h('b', { class: 'pending' }, '?')), 'People haven’t answered yet')));
    });
    return h('section', {},
      h('div', { class: 'res-head' },
        h('div', {}, h('p', { class: 'kicker' }, 'Results'), h('h2', {}, 'The AI has committed. ', h('em', {}, 'Now people answer.')),
          h('p', { class: 'muted' }, 'Each sealed forecast below gets a vermilion dot as answers arrive. A gap only counts as a miss if it survives the noise test.')),
        legend(false)),
      h('div', { class: 'rlist' }, rows));
  }

  /* ---------- Learning ---------- */
  function learningPanel(s, d) {
    const L = s.learning;
    if (!(d.w1 && d.w1.results)) return h('div', { class: 'empty' }, h('h3', {}, 'Learning starts after the first answers'), h('p', {}, 'Once people answer, the agent writes down what it got wrong, re-forecasts the questions it held back, and seals those new forecasts before asking again.'));
    if (!L || !L.recalibrated) return h('div', { class: 'empty' }, h('h3', {}, 'Ready to learn'), h('p', {}, 'Lessons must cite the questions they rest on. The held-out questions are then re-forecast with them and sealed.'),
      h('button', { class: 'btn btn-ink', disabled: s.status === 'running', onclick: () => act(() => api(`/api/residual/${s.id}/learn`, {}), 'Learning from the residual…') }, 'Learn from wave 1'));
    const c = L.comparison;
    const better = c && c.n && c.recalibrated_mae_pp < c.baseline_mae_pp;
    return h('div', { class: 'learn-grid' },
      h('div', {}, h('p', { class: 'kicker' }, `${L.lessons.length} lessons from wave 1`), h('ul', { class: 'lessons' }, L.lessons.map(x => h('li', {}, h('div', {}, x.lesson, h('small', {}, 'Rests on ' + x.evidence_ids.join(', '))))))),
      h('div', { class: 'stack' },
        c && c.n ? h('div', { class: 'panel panel-pad' }, h('h3', {}, 'Did it learn?'),
          h('p', { class: 'verdict-line' }, !better ? 'Not on these questions.' : c.sign_test_p != null && c.sign_test_p < 0.05 ? 'Yes, on these questions.' : 'Slightly, not yet reliably.'),
          h('p', { class: 'sub' }, `Average error on ${c.n} held-out questions, before and after the lessons. Better on ${c.improved} of ${c.n} (sign test p ${c.sign_test_p != null ? '= ' + fmtP(c.sign_test_p) : 'n/a'}).`),
          c.exploratory ? h('p', { class: 'method' }, `Exploratory: ${c.n} questions is too few to show learning reliably. Both forecasts are scored against the same answers, so sampling noise cancels in the comparison but not in either error on its own.`) : null,
          C.errorPair(c.baseline_mae_pp, c.recalibrated_mae_pp, Math.max(c.baseline_mae_pp, c.recalibrated_mae_pp, 1))) : null,
        d.recal ? sealCard(d.recal, 'Re-forecasts sealed before wave 2', 'So the improvement can’t be fitted after the fact.') : null,
        L.drilldowns && L.drilldowns.length ? h('div', { class: 'panel panel-pad' }, h('h3', {}, 'New questions it wants to ask'), h('ul', { class: 'real-list' }, L.drilldowns.map(x => h('li', {}, icon(I.no), h('span', {}, x.text))))) : null));
  }

  /* ---------- Edition ---------- */
  function editionPanel(s, d) {
    const ed = s.edition;
    if (!ed) {
      if (!(d.w1 && d.w1.results)) return h('div', { class: 'empty' }, h('h3', {}, 'The edition comes last'), h('p', {}, 'Once real answers are in, the agent writes a newspaper section that prints only what the AI could not have predicted.'));
      return h('div', { class: 'empty' }, h('h3', {}, 'Ready to write'), h('p', {}, 'The model writes the words; the numbers and charts come from the data, never from the model.'),
        h('button', { class: 'btn btn-people', disabled: s.status === 'running', onclick: () => act(() => api(`/api/residual/${s.id}/edition`, {}), 'Writing the edition…') }, 'Write the edition'));
    }
    const [lead, ...rest] = ed.stories;
    return h('div', { class: 'stack' },
      h('div', { class: 'ed-preview' },
        h('div', { class: 'ed-front' }, h('div', { class: 'mast' }, ed.masthead || 'The Residual'), h('p', { class: 'deck' }, ed.deck),
          lead ? [h('div', { class: 'kick' }, lead.kicker), h('h3', {}, lead.headline), h('p', {}, lead.dek)] : null),
        h('div', { class: 'ed-side' }, h('p', { class: 'kicker' }, 'Also in this section'),
          rest.length ? rest.map(st => h('div', { class: 'other' }, st.headline)) : h('p', { class: 'muted' }, 'One story cleared the bar this time. Headlines that claim a miss the statistics don’t support are dropped automatically.'),
          h('a', { class: 'btn btn-ink', href: '/eagle/' + s.id }, 'Open the full page', h('span', { class: 'arrow' }, '→')))),
      h('div', { class: 'row' }, h('button', { class: 'btn btn-sm btn-quiet', disabled: s.status === 'running', onclick: () => act(() => api(`/api/residual/${s.id}/edition`, {}), 'Rewriting the edition…') }, 'Rewrite the edition')));
  }

  /* ---------- Notebook ---------- */
  function notebookPanel(s, d) {
    const spend = s.spend || [];
    return h('div', { class: 'nb-grid' },
      h('div', { class: 'panel panel-pad' }, h('h3', {}, 'Lab notebook'), h('p', { class: 'sub' }, 'Everything the agent did, newest first.'),
        h('ul', { class: 'log' }, s.events.slice().reverse().map(e => h('li', {}, h('time', {}, when(e.at)), h('span', {}, e.message))))),
      h('div', { class: 'stack' },
        h('div', { class: 'panel panel-pad' }, h('h3', {}, 'Wallet ledger'), h('p', { class: 'sub' }, 'Every paid Flashpoint call, as measured from the wallet journal.'),
          spend.length ? h('table', { class: 'ledger' }, h('tbody', {},
            spend.map(x => h('tr', {}, h('td', {}, (/_(draft|qa|quote|confirm|pay|publish|read)/.exec(x.what) || [])[1] ? STEP_NAME[/_(draft|qa|quote|confirm|pay|publish|read)/.exec(x.what)[1]] : x.what, h('span', { class: 'muted' }, ' · ' + when(x.at))), h('td', {}, money(x.usdc)))),
            h('tr', { class: 'total' }, h('td', {}, 'Total'), h('td', {}, money(d.spent))))) : h('p', { class: 'muted' }, 'Nothing spent yet.'),
          s.wallet ? h('p', { class: 'method' }, `Local cap ${money(s.wallet.cap_usdc)} · ${money(s.wallet.remaining_usdc)} of headroom left.`) : null),
        h('div', { class: 'panel panel-pad' }, h('h3', {}, 'Seals'),
          h('ul', { class: 'log' }, s.seals.map(x => h('li', {}, h('time', {}, when(x.sealed_at)), h('span', {}, cap(x.label) + ' · ', h('a', { href: '/' + x.file, target: '_blank', rel: 'noopener' }, '#' + x.sha256.slice(0, 12)), x.verified ? ' · verified' : ' · CHANGED')))))));
  }

  window.addEventListener('popstate', route);
  window.addEventListener('hashchange', () => { if (current) render(current); });
  route();
})();
