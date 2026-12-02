/* Residual charts: small SVG builders shared by the studio, the Eagle page and the room. */
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  let uid = 0;
  function node(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v != null) e.setAttribute(k, v);
    if (parent) parent.appendChild(e);
    return e;
  }
  const pct = v => (v == null || isNaN(v)) ? '—' : Math.round(v) + '%';
  const clamp = v => Math.max(0, Math.min(100, v));

  /* A 0–100 track: the AI forecast (hollow blue), the people's answer (solid vermilion,
     with its 95% interval) and, optionally, what people guessed others think (diamond).
     `labels` prints the values on the chart; `axis` adds 0 / 50 / 100. */
  function dumbbell({ ai, people, ci, perceived, width = 620, height = 54, large = false, labels = false, axis = false }) {
    const pad = 18, top = labels ? 24 : 0, foot = (labels && people != null ? 24 : 0) + (axis ? 18 : 0);
    const H = height + top + foot, y = top + height / 2;
    const x = v => pad + (clamp(v) / 100) * (width - 2 * pad);
    const svg = node('svg', { viewBox: `0 0 ${width} ${H}`, class: 'dumbbell' + (large ? ' large' : ''), role: 'img' });
    const said = [`AI predicted ${pct(ai)}`];
    if (people != null) said.push(`people ${pct(people)}`);
    if (perceived != null) said.push(`people guessed others ${pct(perceived)}`);
    node('title', {}, svg).textContent = said.join(', ');
    const r = large ? 11 : 7.5;
    node('line', { x1: x(0), x2: x(100), y1: y, y2: y, class: 'track' }, svg);
    for (const t of [0, 25, 50, 75, 100]) node('line', { x1: x(t), x2: x(t), y1: y - 4, y2: y + 4, class: 'tick' }, svg);
    if (axis) for (const t of [0, 50, 100]) {
      const lab = node('text', { x: x(t), y: H - 3, class: 'axis', 'text-anchor': t === 0 ? 'start' : t === 100 ? 'end' : 'middle' }, svg);
      lab.textContent = t + '%';
    }
    if (people != null && ci && ci[0] != null) {
      node('rect', { x: x(ci[0] * 100), y: y - (large ? 10 : 7), width: Math.max(1, x(ci[1] * 100) - x(ci[0] * 100)), height: large ? 20 : 14, rx: large ? 10 : 7, class: 'ci' }, svg);
    }
    if (people != null && ai != null && Math.abs(people - ai) > 0.5) {
      const id = 'gap' + (++uid);
      const defs = node('defs', {}, svg);
      const g = node('linearGradient', { id, gradientUnits: 'userSpaceOnUse', x1: x(ai), x2: x(people), y1: y, y2: y }, defs);
      node('stop', { offset: '0', class: 'stop-ai' }, g);
      node('stop', { offset: '1', class: 'stop-people' }, g);
      node('line', { x1: x(ai), x2: x(people), y1: y, y2: y, class: 'gap', stroke: `url(#${id})` }, svg);
    }
    if (perceived != null) {
      const px = x(perceived), d = large ? 9 : 6;
      node('path', { d: `M${px} ${y - d} L${px + d} ${y} L${px} ${y + d} L${px - d} ${y} Z`, class: 'perceived' }, svg);
    }
    if (ai != null) node('circle', { cx: x(ai), cy: y, r, class: 'ai' }, svg);
    if (people != null) node('circle', { cx: x(people), cy: y, r: r + 1, class: 'people' }, svg);
    if (labels) {
      const anchor = v => v < 8 ? 'start' : v > 92 ? 'end' : 'middle';
      if (ai != null) { const t = node('text', { x: x(ai), y: top - 8, class: 'lab-ai', 'text-anchor': anchor(ai) }, svg); t.textContent = 'AI ' + pct(ai); }
      if (people != null) { const t = node('text', { x: x(people), y: y + height / 2 + 18, class: 'lab-people', 'text-anchor': anchor(people) }, svg); t.textContent = 'People ' + pct(people); }
    }
    return svg;
  }

  /* The full forecast for one question: one segment per option, the key answer in AI blue. */
  function distBar(options, dist, headline) {
    const wrap = document.createElement('div');
    wrap.className = 'distbar';
    const bar = document.createElement('div');
    bar.className = 'distbar-track';
    const legend = document.createElement('div');
    legend.className = 'distbar-legend';
    options.forEach((o, i) => {
      const v = (dist && dist[o.code]) || 0;
      const seg = document.createElement('span');
      seg.className = 'seg' + (o.code === headline ? ' hl' : '') + ' s' + (i % 5);
      seg.style.width = (v * 100).toFixed(1) + '%';
      seg.title = `${o.label}: ${Math.round(v * 100)}%`;
      bar.appendChild(seg);
      const item = document.createElement('span');
      item.className = 'item' + (o.code === headline ? ' hl' : '');
      const dot = document.createElement('i'); dot.className = 'seg s' + (i % 5) + (o.code === headline ? ' hl' : '');
      const b = document.createElement('b'); b.textContent = Math.round(v * 100) + '%';
      item.append(dot, b, document.createTextNode(' ' + o.label));
      legend.appendChild(item);
    });
    wrap.append(bar, legend);
    return wrap;
  }

  /* Where the AI expects to be wrong: uncertainty (x) against disagreement between its own
     three forecasts (y). Points carry a `cls` (buy / hold / control / skip). */
  function scatter(points, { width = 720, height = 380, onHover } = {}) {
    const m = { l: 40, r: 16, t: 16, b: 40 };
    const W = width - m.l - m.r, Hh = height - m.t - m.b;
    /* Zoom to where the questions actually are, with a little air. */
    const xs = points.map(p => p.x), ys = points.map(p => p.y);
    const x0 = Math.max(0, Math.floor((Math.min(...xs, 1) - .06) * 20) / 20), x1 = Math.min(1, Math.ceil((Math.max(...xs, 0) + .04) * 20) / 20);
    const y0 = -.05, y1 = Math.min(1, Math.ceil((Math.max(...ys, .2) + .06) * 20) / 20);
    const x = v => m.l + ((v - x0) / (x1 - x0 || 1)) * W;
    const y = v => m.t + (1 - (v - y0) / (y1 - y0 || 1)) * Hh;
    const svg = node('svg', { viewBox: `0 0 ${width} ${height}`, class: 'scatter', role: 'img' });
    node('title', {}, svg).textContent = 'Each question placed by how unsure the AI is and how much its three forecasts disagree.';
    node('rect', { x: m.l, y: m.t, width: W, height: Hh, rx: 6, class: 'plot' }, svg);
    for (let k = 1; k < 5; k++) {
      node('line', { x1: m.l + W * k / 5, x2: m.l + W * k / 5, y1: m.t, y2: m.t + Hh, class: 'grid' }, svg);
      node('line', { x1: m.l, x2: m.l + W, y1: m.t + Hh * k / 5, y2: m.t + Hh * k / 5, class: 'grid' }, svg);
    }
    const label = (tx, ty, text, cls, anchor = 'start') => { const t = node('text', { x: tx, y: ty, class: cls, 'text-anchor': anchor }, svg); t.textContent = text; return t; };
    label(m.l + W - 14, m.t + 24, 'Less predictable → ask people', 'zone-label ask', 'end');
    label(m.l + 14, m.t + Hh - 14, 'More predictable → trust the forecast', 'zone-label trust');
    label(m.l + W / 2, height - 10, 'How unsure the AI is about the answer  →', 'axis-title', 'middle');
    const yt = label(14, m.t + Hh / 2, 'How much its three forecasts disagree  →', 'axis-title', 'middle');
    yt.setAttribute('transform', `rotate(-90 14 ${m.t + Hh / 2})`);
    const order = { skip: 0, control: 1, hold: 2, buy: 3 };
    points.slice().sort((a, b) => order[a.cls] - order[b.cls]).forEach(p => {
      const c = node('circle', { cx: x(p.x), cy: y(p.y), r: p.cls === 'buy' ? 8 : 6.5, class: 'pt ' + p.cls, tabindex: 0 }, svg);
      node('title', {}, c).textContent = p.label;
      if (onHover) {
        c.addEventListener('mouseenter', () => onHover(p, c));
        c.addEventListener('focus', () => onHover(p, c));
        c.addEventListener('mouseleave', () => onHover(null, c));
        c.addEventListener('blur', () => onHover(null, c));
      }
    });
    return svg;
  }

  /* A circular seal: the hash, the time, and the promise, set around a ring. */
  function stamp({ hash, date, label = 'SEALED BEFORE ANYONE ANSWERED' }) {
    const id = 'ring' + (++uid);
    const svg = node('svg', { viewBox: '0 0 200 200', class: 'stamp', role: 'img' });
    node('title', {}, svg).textContent = `SHA-256 ${hash}`;
    const defs = node('defs', {}, svg);
    node('path', { id, d: 'M100,100 m-74,0 a74,74 0 1,1 148,0 a74,74 0 1,1 -148,0' }, defs);
    node('circle', { cx: 100, cy: 100, r: 96, class: 'ring-outer' }, svg);
    node('circle', { cx: 100, cy: 100, r: 88, class: 'ring-inner' }, svg);
    node('circle', { cx: 100, cy: 100, r: 58, class: 'ring-core' }, svg);
    const t = node('text', { class: 'ring-text' }, svg);
    const tp = node('textPath', { href: '#' + id, startOffset: '0' }, t);
    tp.textContent = `${label} · SHA-256 · ${label} · SHA-256 · `;
    const a = node('text', { x: 100, y: 92, class: 'core-hash', 'text-anchor': 'middle' }, svg); a.textContent = '#' + hash.slice(0, 6);
    const b = node('text', { x: 100, y: 112, class: 'core-hash', 'text-anchor': 'middle' }, svg); b.textContent = hash.slice(-6);
    const c = node('text', { x: 100, y: 133, class: 'core-date', 'text-anchor': 'middle' }, svg); c.textContent = date || '';
    return svg;
  }

  /* A thin horizontal bar for a single share. */
  function meter(value, cls) {
    const outer = document.createElement('span');
    outer.className = 'meter ' + (cls || '');
    const inner = document.createElement('span');
    inner.style.width = clamp(value) + '%';
    outer.appendChild(inner);
    return outer;
  }

  /* Before/after error bars for the learning test. */
  function errorPair(before, after, max) {
    const wrap = document.createElement('div');
    wrap.className = 'errorpair';
    for (const [name, v, cls] of [['Before learning', before, 'before'], ['After learning', after, 'after']]) {
      const row = document.createElement('div');
      row.className = 'errorrow';
      const lab = document.createElement('span'); lab.textContent = name;
      const bar = meter((v / max) * 100, cls);
      const val = document.createElement('b'); val.textContent = v.toFixed(1) + ' pts';
      row.append(lab, bar, val);
      wrap.appendChild(row);
    }
    return wrap;
  }

  window.Charts = { dumbbell, distBar, scatter, stamp, meter, errorPair, pct };
})();
