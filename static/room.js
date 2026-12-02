/* Room reveal: sealed AI prediction → the room's answer → the room's guess about each other. */
(() => {
  const stage = document.getElementById('stage');
  const where = document.getElementById('where');
  const C = window.Charts;
  const id = location.pathname.split('/').pop();
  let s = null, slide = 0, step = 0;

  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) { if (v == null) continue; if (k === 'class') e.className = v; else e.setAttribute(k, v); }
    for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return e;
  }
  const pct = v => v == null ? '—' : Math.round(v) + '%';

  async function refresh() {
    const r = await fetch('/api/residual/' + id);
    s = await r.json();
    if (!r.ok) { stage.textContent = s.error || 'Not found'; return; }
    draw();
  }

  function slides() {
    const w = s.waves.find(x => x.number === 1) || {};
    const fw = (s.fieldwork || {}).wave1 || {};
    const seal = s.seals.find(x => x.label === 'baseline');
    const list = [{ kind: 'intro', seal, url: fw.public_url, n: w.n || 0, source: w.source }];
    for (const q of s.questions) list.push({ kind: 'q', q, res: (w.results || {})[q.id], pred: s.predictions[q.id], source: w.source });
    list.push({ kind: 'end', w, source: w.source });
    return list;
  }

  function draw() {
    const all = slides();
    slide = Math.max(0, Math.min(slide, all.length - 1));
    const cur = all[slide];
    where.textContent = `${slide + 1} / ${all.length}` + (cur.source === 'rehearsal' ? ' · REHEARSAL DATA — simulated, not this room' : '');
    if (cur.kind === 'intro') {
      stage.replaceChildren(h('div', { class: 'slide' },
        h('p', { class: 'eyebrow' }, 'Residual · built on Flashpoint'),
        h('h1', {}, 'Before you walked in, an AI ', h('em', {}, 'sealed'), ' its prediction of this room.'),
        cur.url ? h('div', {}, h('p', { class: 'line' }, 'Answer three questions — 30 seconds, anonymous:'), h('div', { class: 'url' }, cur.url)) : h('p', { class: 'line' }, 'Room link appears here once published.'),
        cur.seal ? h('p', { class: 'hash' }, `SHA-256 ${cur.seal.sha256} · sealed ${new Date(cur.seal.sealed_at).toLocaleString()}`) : null,
        h('p', { class: 'n' }, `${cur.n} answers so far`)));
      return;
    }
    if (cur.kind === 'end') {
      const rs = Object.values(cur.w.results || {}).filter(r => r.human_share != null);
      const sum = cur.w.summary || {};
      const bet = sum.betting || {};
      const cva = sum.crowd_vs_ai || {};
      const err = sum.error || {};
      stage.replaceChildren(h('div', { class: 'slide' },
        h('p', { class: 'eyebrow' }, 'The residual'),
        bet.k && bet.overall >= bet.threshold ? h('h1', {}, 'AI knows a lot. Not ', h('em', {}, 'this room'), '.')
          : h('h1', {}, rs.length ? 'This time, the AI read ' : 'Will the AI read ', h('em', {}, 'this room'), rs.length ? '.' : '?'),
        !rs.length ? h('p', { class: 'line' }, 'Waiting for the room’s answers.') : h('div', { class: 'finale' },
          bet.k ? h('div', {}, h('b', { class: bet.overall >= bet.threshold ? 'hit' : '' }, dollars(bet.overall)),
            h('span', {}, 'What one dollar bet against the sealed AI became. At twenty dollars it is wrong with 95% confidence, checked after every answer.')) : null,
          err.k ? h('div', {}, h('b', {}, err.debiased_rmse_pp + ' pts'), h('span', {}, 'How far the sealed AI was from this room, with chance removed')) : null,
          cva.k ? h('div', {}, h('b', {}, cva.ai_error_pp + ' vs ' + cva.crowd_error_pp),
            h('span', {}, 'Points off when guessing this room: the AI vs. you. ' + (cva.ai_error_pp < cva.crowd_error_pp ? 'The AI read you better than you read each other.' : 'You read each other better than the AI did.'))) : null),
        h('p', { class: 'line' }, 'Flashpoint is how an agent asks.')));
      return;
    }
    const { q, res, pred } = cur;
    const isNorm = q.kind === 'norm';
    const head = q.options.find(o => o.code === q.headline) || q.options[0];
    const ai = pred ? pred.dist[q.headline] * 100 : null;
    const people = res && res.human_share != null ? res.human_share * 100 : null;
    const perceived = res && res.perceived && res.perceived.mean != null ? res.perceived.mean : null;
    const steps = isNorm ? 3 : 2;
    step = Math.min(step, steps);
    stage.replaceChildren(h('div', { class: 'slide' },
      h('p', { class: 'eyebrow' }, isNorm ? 'Agree or disagree?' : 'Share answering “' + head.label + '”'),
      h('div', { class: 'q' }, isNorm ? '“' + q.text + '”' : q.text),
      h('div', { class: 'reveal' },
        h('div', { class: 'ai' + (step >= 1 ? ' on' : '') }, h('b', {}, pct(ai)), h('span', {}, 'AI predicted you’d ' + (isNorm ? 'agree' : 'say “' + head.label + '”') + ' (sealed)')),
        h('div', { class: 'people' + (step >= 2 ? ' on' : '') }, h('b', {}, pct(people)), h('span', {}, 'This room actually did' + (res ? ` · n=${res.n}` : ''))),
        isNorm ? h('div', { class: 'perceived' + (step >= 3 ? ' on' : '') }, h('b', {}, pct(perceived)), h('span', {}, 'What you guessed everyone else would say')) : h('div', {})),
      step >= 2 && people != null ? C.dumbbell({ ai, people, ci: res.ci, perceived: step >= 3 ? perceived : null, width: 1200, height: 70, large: true }) : null,
      step >= 2 && people != null ? betLine(q.id) : null));
  }

  function dollars(v) { return '$' + (v >= 1000 ? Math.round(v).toLocaleString() : v.toFixed(v < 10 ? 2 : 0)); }
  function betLine(qid) {
    const w = s.waves.find(x => x.number === 1) || {};
    const per = ((w.summary || {}).betting || {}).per_question || {};
    if (per[qid] == null) return null;
    const v = per[qid], hit = v >= 20;
    return h('p', { class: 'betline ' + (hit ? 'hit' : '') }, 'One dollar bet against the sealed AI is now ' + dollars(v),
      h('span', {}, hit ? ' · past twenty: the AI is wrong about this room, 95% confidence' : ' · it needs twenty to call the AI wrong'));
  }

  function next() {
    if (!s) return;
    const all = slides(), cur = all[slide];
    const max = cur.kind === 'q' ? (cur.q.kind === 'norm' ? 3 : 2) : 0;
    if (step < max) step++; else if (slide < all.length - 1) { slide++; step = 0; }
    draw();
  }
  function prev() { if (!s) return; if (step > 0) step--; else if (slide > 0) { slide--; step = 0; } draw(); }
  document.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); next(); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prev(); }
    if (e.key === 'r' || e.key === 'R') refresh();
  });
  stage.addEventListener('click', next);
  refresh().catch(e => { stage.textContent = e.message; });
})();
