/* The Residual: a concept newspaper section. Words from the model, numbers from the data. */
(() => {
  const page = document.getElementById('page');
  const banner = document.getElementById('banner');
  const C = window.Charts;
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else e.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return e;
  }
  const pct = v => v == null ? '—' : Math.round(v * 100) + '%';
  const SOURCE = { human: 'Massachusetts adults recruited on Prolific through Flashpoint', room: 'people in the room, through a Flashpoint link', rehearsal: 'REHEARSAL — simulated answers, not people' };

  async function main() {
    const id = location.pathname.split('/').pop();
    const r = await fetch('/api/residual/' + id);
    const s = await r.json();
    if (!r.ok) { page.textContent = s.error || 'Not found'; return; }
    if (!s.edition) { page.append(h('p', {}, 'No edition yet. ', h('a', { href: '/s/' + s.id }, 'Back to the study'))); return; }
    const qs = Object.fromEntries(s.questions.map(q => [q.id, q]));
    const results = {}, wavesById = {}, quotes = {};
    for (const w of s.waves) {
      for (const [qid, res] of Object.entries(w.results || {})) { results[qid] = res; wavesById[qid] = w; }
      for (const [qid, list] of Object.entries(w.quotes || {})) quotes[qid] = list;
    }
    const sources = [...new Set(s.waves.filter(w => w.results).map(w => w.source))];
    const rehearsal = sources.includes('rehearsal');
    banner.hidden = !rehearsal;
    banner.textContent = 'REHEARSAL — this page is built from simulated answers to test the pipeline. It is not a finding about people.';
    const total = s.waves.reduce((a, w) => a + (w.n || 0), 0);
    const ed = s.edition;
    const openQuote = Object.values(quotes).flat();

    function figure(qid, large) {
      const q = qs[qid], res = results[qid];
      if (!q || !res || res.human_share == null) return null;
      const head = q.options.find(o => o.code === res.headline);
      const perceived = res.perceived && res.perceived.mean != null ? res.perceived.mean : null;
      return h('div', { class: 'figure' },
        h('p', { class: 'question' }, (q.kind === 'norm' ? 'Agree or disagree: “' + q.text + '”' : q.text) + (head && q.kind !== 'norm' ? ' — share answering “' + head.label + '”' : '')),
        h('div', { class: 'bignums' },
          h('div', { class: 'ai' }, h('b', {}, pct(res.ai_share)), h('span', {}, 'AI predicted, sealed in advance')),
          h('div', { class: 'people' }, h('b', {}, pct(res.human_share)), h('span', {}, 'People actually said')),
          perceived != null ? h('div', { class: 'perceived' }, h('b', {}, Math.round(perceived) + '%'), h('span', {}, 'What people guessed others think')) : h('div', {})),
        C.dumbbell({ ai: res.ai_share * 100, people: res.human_share * 100, ci: res.ci, perceived, large }),
        h('p', { class: 'fine' }, `n=${res.n} · 95% interval ${pct(res.ci[0])}–${pct(res.ci[1])} · ${SOURCE[wavesById[qid].source]}`,
          h('span', { class: 'verdict ' + res.verdict }, { confidently_wrong: 'AI confidently wrong', wrong: 'AI wrong', right: 'AI right, within noise' }[res.verdict] || res.verdict)));
    }

    const [lead, ...rest] = ed.stories;
    const baseline = s.seals.find(x => x.label === 'baseline');
    const date = new Date(ed.created_at).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    page.append(...[
      h('div', { class: 'concept' }, h('span', {}, 'A concept section for The Berkshire Eagle · prototype · not published or endorsed by the Eagle'), h('a', { href: '/s/' + s.id }, '← The study')),
      h('header', { class: 'masthead' }, h('h1', {}, ed.masthead || 'The Residual'), h('p', {}, ed.deck)),
      h('div', { class: 'dateline' }, h('span', {}, date), h('span', {}, `Asked ${total} ${rehearsal ? 'simulated respondents' : 'people'} · forecasts sealed first`), h('span', {}, 'Only what AI couldn’t predict')),
      h('section', { class: 'lead' },
        h('div', {}, h('div', { class: 'kicker' }, lead.kicker), h('h2', {}, lead.headline), h('p', { class: 'dek' }, lead.dek),
          quotes[lead.id] ? h('ul', { class: 'quotes' }, quotes[lead.id].slice(0, 2).map(t => h('li', {}, '“' + t + '”'))) : null),
        figure(lead.id, true)),
      h('section', { class: 'grid' }, rest.map(st => h('div', { class: 'story' },
        h('div', { class: 'kicker' }, st.kicker), h('h3', {}, st.headline), h('p', { class: 'dek' }, st.dek), figure(st.id, false)))),
      openQuote.length && !quotes[lead.id] ? h('section', { class: 'boxes' }, h('div', { class: 'box' }, h('h4', {}, 'In their words'),
        h('ul', { class: 'quotes' }, openQuote.slice(0, 4).map(t => h('li', {}, '“' + t + '”'))))) : null,
      h('section', { class: 'boxes' },
        h('div', { class: 'box' }, h('h4', {}, 'What the AI got right'), h('p', {}, ed.ai_got_right || 'See the study for the controls.')),
        h('div', { class: 'box' }, h('h4', {}, 'How this was made'),
          h('ul', {},
            h('li', {}, 'An AI agent forecast every answer three ways and sealed the forecasts with a SHA-256 hash before anyone answered.'),
            h('li', {}, rehearsal ? 'It then filled only the questions it expected to get wrong, plus controls, with simulated rehearsal answers — not people.' : `It then asked ${sources.map(x => SOURCE[x]).join('; ')} only the questions it expected to get wrong, plus controls.`),
            h('li', {}, 'Numbers and charts come from the responses; the headlines were drafted by AI and contain no figures.'),
            h('li', {}, 'Small samples: the shaded band is a 95% interval. This is exploratory, not a census of the Berkshires.'),
            baseline ? h('li', {}, 'Seal: ', h('code', {}, baseline.sha256)) : null))),
      h('div', { class: 'invite' }, ed.invitation || 'Want to be asked next time?', h('small', {}, 'In a live version, readers who answer become the panel — and the next edition is built from what only they know.'))].filter(x => x && x.nodeType));
  }
  main().catch(e => { page.textContent = e.message; });
})();
