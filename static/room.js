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
    list.push({ kind: 'end', w });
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
      const aiErr = rs.length ? rs.reduce((a, r) => a + Math.abs(r.gap_pp), 0) / rs.length : null;
      const norms = rs.filter(r => r.perception_gap_pp != null);
      const youErr = norms.length ? norms.reduce((a, r) => a + Math.abs(r.perception_gap_pp), 0) / norms.length : null;
      stage.replaceChildren(h('div', { class: 'slide' },
        h('p', { class: 'eyebrow' }, 'The residual'),
        h('h1', {}, 'AI knows everything except ', h('em', {}, 'us'), '.'),
        h('p', { class: 'line' }, aiErr != null ? `The sealed AI missed this room by ${Math.round(aiErr)} points on average.` : 'Waiting for the room’s answers.'),
        youErr != null ? h('p', { class: 'line' }, `You misjudged each other by ${Math.round(youErr)} points.`) : null,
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
      step >= 2 && people != null ? C.dumbbell({ ai, people, ci: res.ci, perceived: step >= 3 ? perceived : null, width: 1200, height: 70, large: true }) : null));
  }

  function next() {
    const all = slides(), cur = all[slide];
    const max = cur.kind === 'q' ? (cur.q.kind === 'norm' ? 3 : 2) : 0;
    if (step < max) step++; else if (slide < all.length - 1) { slide++; step = 0; }
    draw();
  }
  function prev() { if (step > 0) step--; else if (slide > 0) { slide--; step = 0; } draw(); }
  document.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); next(); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); prev(); }
    if (e.key === 'r' || e.key === 'R') refresh();
  });
  stage.addEventListener('click', next);
  refresh().catch(e => { stage.textContent = e.message; });
})();
