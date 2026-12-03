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
  function qr(url) {
    if (!window.QR || !/^https:\/\//.test(url)) return null;
    const box = h('div', { class: 'qr', role: 'img', 'aria-label': 'QR code for ' + url });
    try { box.innerHTML = window.QR.svg(url); } catch (e) { return null; }
    return box;
  }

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
    const inst = w.instrument || {};
    const list = [{ kind: 'intro', seal, url: fw.public_url, n: w.n || 0, source: w.source,
      questions: s.questions.length, minutes: inst.estimated_minutes }];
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
        cur.url ? h('div', { class: 'join' }, qr(cur.url),
          h('div', {}, h('p', { class: 'line' }, `Scan to answer ${cur.questions} questions — about ${Math.ceil(cur.minutes || 2)} minutes, anonymous.`),
            h('div', { class: 'url' }, cur.url)))
          : h('p', { class: 'line' }, 'Room link appears here once published.'),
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
          : rs.length ? h('h1', {}, 'No clear miss on ', h('em', {}, 'this room'), ' — yet.')
            : h('h1', {}, 'Will the AI read ', h('em', {}, 'this room'), '?'),
        !rs.length ? h('p', { class: 'line' }, 'Waiting for the room’s answers.') : h('div', { class: 'finale' },
          bet.k ? h('div', {}, h('b', { class: bet.overall >= bet.threshold ? 'hit' : '' }, dollars(bet.overall)),
            h('span', {}, `What $1 bet against the sealed AI, across all ${bet.k} questions, became. If the AI were right, it would reach $20 less than 1 time in 20, however often we check.`)) : null,
          err.k ? h('div', {}, h('b', {}, err.debiased_rmse_pp + ' pts'), h('span', {}, 'How far the sealed AI was from this room, with chance removed')) : null,
          cva.k ? h('div', {}, h('b', {}, cva.ai_error_pp + ' vs ' + cva.crowd_error_pp),
            h('span', {}, 'Points off when guessing this room: the AI vs. you. ' + (Math.abs(cva.ai_error_pp - cva.crowd_error_pp) < 5 ? 'About even: too close to call.'
              : cva.ai_error_pp < cva.crowd_error_pp ? `The AI was closer on ${cva.k - cva.crowd_wins} of ${cva.k} questions.` : `You were closer on ${cva.crowd_wins} of ${cva.k} questions.`))) : null),
        rs.length && !(bet.k && bet.overall >= bet.threshold) && sum.per_question_mde_pp
          ? h('p', { class: 'line' }, `Not proof the AI is right: with this many answers, one question can only catch a gap of about ${Math.round(sum.per_question_mde_pp)} points.`) : null,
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
    const bet = (w.summary || {}).betting || {};
    const per = bet.per_question || {};
    if (per[qid] == null) return null;
    const bar = bet.per_question_threshold || 20 * (bet.k || 1);
    const v = per[qid], hit = v >= bar;
    return h('p', { class: 'betline ' + (hit ? 'hit' : '') }, '$1 bet against the sealed AI on this question is now ' + dollars(v),
      h('span', {}, hit ? ` · past ${dollars(bar)}: the AI misread this room here`
        : ` · it needs ${dollars(bar)} to call this one wrong (${bet.k} questions, so ${bet.k} × $20)`));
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
