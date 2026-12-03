/* Legwork stage: the demo. One idea per screen, one particle field underneath everything.
   Every respondent is a cluster of dots; real people from the room arrive as blue dots.
   The File button is always in the top right corner. Paid steps still ask for approval first. */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let ID = location.pathname.split('/').filter(Boolean)[1] || null;   // at / the demo opens the newest assignment
  const stageEl = $('#stage'), railEl = $('#rail'), tipEl = $('#tip'), pillEl = $('#file'), hintEl = $('#hint'), backEl = $('#back'), nextEl = $('#next');
  /* A hosted, view-only copy carries its assignment in the page. There is no server behind it, so nothing can be filed. */
  const DATA = (($('#data') || {}).textContent || '').trim(), VIEW = !!DATA;
  const rand = Math.random;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const twoFrames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const TZ = 'America/New_York';
  const NOT_STUDENT = /^does not apply/i;

  let A = null;            // the assignment
  let epoch = 0;           // bumps on every navigation; stale timers check it
  let cur = { si: -1, bi: 0 };
  let busy = false;

  /* ---------------- small DOM helpers ---------------- */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }
  const fill = (el, ...kids) => el.replaceChildren(...kids.flat().filter(k => k != null && k !== false));
  /* A stable scatter, so a share of dots can turn blue without making stripes. */
  const scatter = i => ((i * 2654435761) >>> 0) % 1000 / 1000;
  const later = (ms, fn) => { const ep = epoch; setTimeout(() => { if (ep === epoch) fn(); }, reduce ? 0 : ms); };
  const reveal = (els, gap, start) => els.forEach((el, i) => el && later((start || 0) + i * (gap || 120), () => el.classList.add('on')));
  const time = iso => iso ? new Date(iso).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', second: '2-digit' }) : '';
  const money = v => '$' + (Number(v) || 0).toFixed(2);
  const shortId = s => String(s || '').replace(/^rehearsal-/, '').replace(/^(synthetic|room)-/, '#').slice(0, 8);
  function excerpt(t, max) {
    t = String(t || '').trim();
    if (t.length <= max) return t;
    const cut = t.lastIndexOf('. ', max);
    return (cut > max * .45 ? t.slice(0, cut + 1) : t.slice(0, t.lastIndexOf(' ', max))) + ' …';
  }
  function sentences(t, n) {
    const parts = String(t || '').match(/[^.!?]+[.!?]+(\s|$)/g) || [String(t || '')];
    return parts.slice(0, n).join('').trim();
  }

  const GLYPHS = 'abcdefghijklmnopqrstuvwxyz0123456789';
  /* Fix an element's height at its finished size, so the text can animate without moving anything around it. */
  function hold(el, text) { el.style.height = ''; el.textContent = text; el.style.height = el.offsetHeight + 'px'; }
  function scramble(el, text, dur) {
    if (reduce) { el.textContent = text; return; }
    const ep = epoch, t0 = performance.now();
    dur = dur || Math.min(950, 280 + text.length * 14);
    el.setAttribute('aria-label', text);
    hold(el, text);
    (function f(now) {
      if (ep !== epoch) { el.textContent = text; return; }
      const k = Math.min(1, (now - t0) / dur), n = Math.floor(k * text.length);
      let out = '';
      for (let i = 0; i < text.length; i++) out += i < n || text[i] === ' ' ? text[i] : GLYPHS[(rand() * GLYPHS.length) | 0];
      el.textContent = out;
      if (k < 1) requestAnimationFrame(f); else { el.textContent = text; el.removeAttribute('aria-label'); el.style.height = ''; }
    })(t0);
  }
  /* Numbers count up to their value. The element holds its final text until then, for anything that reads it. */
  function countUp(el, to, dur, fmt) {
    if (reduce || !to) { el.textContent = fmt(to); return; }
    const ep = epoch, t0 = performance.now();
    el.setAttribute('aria-label', fmt(to));
    (function f(now) {
      if (ep !== epoch) { el.textContent = fmt(to); return; }
      const k = Math.min(1, (now - t0) / dur);
      el.textContent = fmt(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) requestAnimationFrame(f); else el.removeAttribute('aria-label');
    })(t0);
  }
  const counted = (cls, to, fmt, tag) => { const el = h(tag || 'p', { class: cls + ' st-tab' }, fmt(to)); el.dataset.count = to; el.fmt = fmt; return el; };
  const runCounts = (scope, live, dur) => $$('[data-count]', scope).forEach(el => { if (live) countUp(el, Number(el.dataset.count), dur || 1100, el.fmt); });
  function typewrite(el, text, cps) {
    if (reduce) { el.textContent = text; return; }
    const ep = epoch;
    let i = 0;
    el.classList.add('st-caret');
    el.setAttribute('aria-label', text);
    hold(el, text);
    (function step() {
      if (ep !== epoch) { el.textContent = text; el.classList.remove('st-caret'); return; }
      i = Math.min(text.length, i + 1 + (rand() < .35 ? 1 : 0));
      el.textContent = text.slice(0, i);
      if (i < text.length) setTimeout(step, (1000 / cps) * (text[i - 1] === ' ' ? 1.7 : 1));
      else setTimeout(() => { el.classList.remove('st-caret'); el.removeAttribute('aria-label'); el.style.height = ''; }, 1100);
    })();
  }

  /* ---------------- the particle field ---------------- */
  const Field = (function () {
    const c = $('#field'), ctx = c.getContext('2d');
    const N = Math.round(clamp(innerWidth * innerHeight / 700, 1400, 3200));
    const P = [];
    let W = 0, H = 0, dpr = 1, mx = -1e4, my = -1e4, pal = {}, amb = .17, orbit = null, flow = null, visible = true, lastT = 0;
    let well = null, rings = [], ringId = 0;
    function colors() {
      const cs = getComputedStyle(root);
      ['ink', 'text', 'muted', 'people'].forEach(k => { pal[k] = cs.getPropertyValue('--' + k).trim(); });
      amb = root.dataset.theme === 'light' ? .3 : .17;
      P.forEach(p => { if (p.amb) p.ta = amb * p.dim; });
    }
    function size() {
      dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      P.forEach(p => { p.ax = rand() * W; p.ay = rand() * H; });
    }
    function init() {
      size(); colors();
      for (let i = 0; i < N; i++) P.push({ x: rand() * W, y: rand() * H, vx: 0, vy: 0, tx: 0, ty: 0, ax: rand() * W, ay: rand() * H,
        a: 0, ta: amb, s: 1.3, ts: 1 + rand() * .9, c: 'muted', tc: 'muted', go: 0, amb: true, ph: rand() * 6.283, k: .012, dim: .5 + rand() * .7, spawn: null });
      requestAnimationFrame(tick);
    }
    /* Each target is {x, y, c, a, s, d (delay ms), from {x, y}}. Particle i takes target i; the rest drift. */
    function set(targets, opt) {
      opt = opt || {};
      orbit = null; flow = null;
      const now = performance.now(), n = Math.min(targets.length, N), keep = opt.keepColor;
      for (let i = 0; i < N; i++) {
        const p = P[i];
        if (i < n) {
          const t = targets[i];
          p.amb = false; p.tx = t.x; p.ty = t.y; p.tc = t.c || 'ink'; p.ta = t.a == null ? 1 : t.a;
          p.ts = t.s || 1.7; p.k = t.k || .06; p.go = now + (reduce ? 0 : t.d || 0); p.spawn = reduce ? null : t.from || null;
        } else if (!p.amb) {
          p.amb = true; p.ta = amb * p.dim; p.ts = 1 + rand() * .9; p.k = .012; p.spawn = null;
          p.go = now + (reduce ? 0 : rand() * (opt.release || 600));
          if (!keep) p.tc = 'muted';
          p.ax = clamp(p.x + (rand() - .5) * W * .5, 0, W); p.ay = clamp(p.y + (rand() - .5) * H * .5, 0, H);
        }
      }
    }
    /* Move formed dots to fresh positions (layout settled, window resized) without restarting their timing. */
    function retarget(targets) {
      const n = Math.min(targets.length, N);
      for (let i = 0; i < n; i++) if (!P[i].amb) { P[i].tx = targets[i].x; P[i].ty = targets[i].y; if (targets[i].s) P[i].ts = targets[i].s; }
    }
    /* Ambient dots keep a share of blue once real people have answered. */
    function tint(share) { P.forEach((p, i) => { if (p.amb) p.tc = scatter(i) < share ? 'people' : 'muted'; }); }
    /* A stream of dots running left to right through a row of steps, pinching at each one.
       Past the step at blueAt the dots are real people, so they turn blue. */
    function stream(f) {
      orbit = null;
      const n = Math.min(f.n, N);
      flow = Object.assign({}, f, { n, u: [], v: [], l: [] });
      for (let i = 0; i < n; i++) {
        flow.u.push(rand()); flow.v.push(.00006 + rand() * .00008); flow.l.push(rand() * 2 - 1);
        const p = P[i]; p.amb = false; p.k = .2; p.ts = 2.2; p.go = 0; p.spawn = null;
      }
    }
    function spin(cx, cy, r, n) { flow = null; orbit = { cx, cy, r, n: Math.min(n, N), t0: performance.now() }; P.forEach((p, i) => { if (i < orbit.n) { p.amb = false; p.tc = 'ink'; p.ta = .85; p.ts = 1.8; p.k = .05; p.go = 0; p.spawn = null; } }); }
    /* A click sends a ring out through the dots; each dot gets its push when the ring reaches it. */
    function ring(x, y, power) {
      if (reduce) return;
      rings.push({ x, y, t0: performance.now(), id: ++ringId, power: power || 7, max: Math.hypot(W, H) * .55 });
      if (rings.length > 4) rings.shift();
    }
    /* Press and hold: the loose dots spiral in toward the pointer. Let go and they burst. */
    function gather(x, y) { if (!reduce) well = { x, y, t0: performance.now() }; }
    function release(x, y) {
      if (!well) return;
      const held = Math.min(1, (performance.now() - well.t0) / 900);
      well = null;
      ring(x, y, 8 + held * 14);
      pulse(x, y, 4 + held * 10);
    }
    function pulse(x, y, power) {
      if (reduce) return;
      const R = Math.max(W, H) * .45;
      P.forEach(p => { const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1; if (d < R) { const f = (1 - d / R) * (power || 9); p.vx += dx / d * f; p.vy += dy / d * f; } });
    }
    function tick(now) {
      requestAnimationFrame(tick);
      const dt = Math.min(50, now - (lastT || now)); lastT = now;
      if (!visible) return;
      ctx.clearRect(0, 0, W, H);
      const R = clamp(Math.min(W, H) * .09, 60, 120), R2 = R * R;
      rings = rings.filter(r => now - r.t0 < 900);
      rings.forEach(r => { r.front = 10 + (now - r.t0) * 1.25; });
      const wellOn = well && now - well.t0 > 60, wellR = Math.max(W, H) * .42;
      if (well) { well.x = mx; well.y = my; }
      const wellS = wellOn ? Math.min(1, (now - well.t0) / 900) : 0;
      let last = '';
      for (let i = 0; i < N; i++) {
        const p = P[i];
        let tx, ty, damp;
        if (orbit && i < orbit.n) {
          const t = (now - orbit.t0) * .00045, ang = (i / orbit.n) * 6.2832 + t * (1 + (i % 3) * .18);
          const rr = orbit.r * (1 + Math.sin(i * 12.9898 + now * .0017) * .09 + (i % 5) * .035);
          tx = orbit.cx + Math.cos(ang) * rr; ty = orbit.cy + Math.sin(ang) * rr; damp = .8;
        } else if (flow && i < flow.n) {
          if (!reduce) flow.u[i] += flow.v[i] * dt;
          const span = flow.x1 - flow.x0;
          if (flow.u[i] > 1) { flow.u[i] = 0; flow.l[i] = rand() * 2 - 1; p.x = flow.x0; p.y = flow.y; p.vx = p.vy = 0; }
          const px = flow.x0 + flow.u[i] * span;
          let m = 1;
          for (let j = 0; j < flow.nodes.length; j++) m = Math.min(m, Math.abs(px - flow.nodes[j]) / (span / 9));
          tx = px; ty = flow.y + flow.l[i] * flow.spread * (.1 + .9 * m * m) + Math.sin(now * .002 + i) * 2; damp = .8;
          p.ta = Math.min(1, flow.u[i] * 14, (1 - flow.u[i]) * 14) * .95;
          p.tc = px > flow.nodes[flow.blueAt] + 18 ? 'people' : 'text';
        } else if (p.amb) {
          tx = p.ax + Math.sin(now * .00021 + p.ph) * 46; ty = p.ay + Math.cos(now * .00017 + p.ph * 1.7) * 38; damp = .9;
        } else { tx = p.tx; ty = p.ty; damp = .78; }
        let g = 0;
        if (wellOn && p.amb) {
          const wx = well.x - p.x, wy = well.y - p.y, wd = Math.hypot(wx, wy) || 1;
          if (wd < wellR) {
            g = wellS * (1 - wd / wellR * .5);
            p.vx += (wx / wd * 1.15 - wy / wd * .55) * g; p.vy += (wy / wd * 1.15 + wx / wd * .55) * g;
          }
        }
        if (now >= p.go) {
          if (p.spawn) { p.x = p.spawn.x; p.y = p.spawn.y; p.vx = p.vy = 0; p.a = 0; p.spawn = null; }
          p.vx += (tx - p.x) * p.k * (1 - g); p.vy += (ty - p.y) * p.k * (1 - g);
          p.c = p.tc; p.a += ((g ? Math.max(p.ta, .95 * g) : p.ta) - p.a) * .07; p.s += (p.ts - p.s) * .08;
        }
        for (let j = 0; j < rings.length; j++) {
          const r = rings[j];
          if (p.rk === r.id) continue;
          const rx = p.x - r.x, ry = p.y - r.y, rd = Math.hypot(rx, ry) || 1;
          if (Math.abs(rd - r.front) < 16) { p.rk = r.id; const f = r.power * Math.max(0, 1 - r.front / r.max); p.vx += rx / rd * f; p.vy += ry / rd * f; }
        }
        const dx = p.x - mx, dy = p.y - my, d2 = dx * dx + dy * dy;
        if (d2 < R2) { const d = Math.sqrt(d2) || 1, f = (1 - d / R) * (p.amb ? 1.1 : 2.8) * (g ? .35 : 1); p.vx += dx / d * f; p.vy += dy / d * f; }
        p.vx *= damp; p.vy *= damp; p.x += p.vx; p.y += p.vy;
        if (p.a < .012) continue;
        if (p.c !== last) { ctx.fillStyle = pal[p.c] || pal.ink; last = p.c; }
        ctx.globalAlpha = p.a;
        const ds = p.s + g * 1.4;
        ctx.fillRect(p.x - ds / 2, p.y - ds / 2, ds, ds);
      }
      rings.forEach(r => {
        const k = (now - r.t0) / 900;
        ctx.globalAlpha = .45 * (1 - k) * (1 - k); ctx.strokeStyle = pal.ink; ctx.lineWidth = 1.25;
        ctx.beginPath(); ctx.arc(r.x, r.y, r.front, 0, 6.2832); ctx.stroke();
      });
      ctx.globalAlpha = 1;
    }
    addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; }, { passive: true });
    addEventListener('pointerdown', e => { mx = e.clientX; my = e.clientY; }, { passive: true });
    document.addEventListener('pointerleave', () => { mx = my = -1e4; });
    addEventListener('blur', () => { mx = my = -1e4; });
    document.addEventListener('visibilitychange', () => { visible = !document.hidden; });
    return { init, set, retarget, size, colors, pulse, ring, gather, release, spin, stream, tint, N, get W() { return W; }, get H() { return H; } };
  })();

  /* ---------------- formations: shapes built from the layout ---------------- */
  const box = el => el.getBoundingClientRect();
  function textDots(el, str, opt) {
    opt = opt || {};
    const r = box(el), w = Math.max(1, Math.round(r.width)), hh = Math.max(1, Math.round(r.height));
    const off = document.createElement('canvas'); off.width = w; off.height = hh;
    const o = off.getContext('2d'), fam = 'px Geist, ui-sans-serif, system-ui, sans-serif';
    o.font = '600 100' + fam; try { o.letterSpacing = '-4.5px'; } catch (e) { /* older canvas */ }
    const w100 = o.measureText(str).width || 500;
    const sz = Math.min(hh * (opt.fill || .86), 100 * (w - 4) / w100);
    o.font = '600 ' + sz + fam; try { o.letterSpacing = (-sz * .045) + 'px'; } catch (e) { /* older canvas */ }
    o.textBaseline = 'middle'; o.textAlign = 'center'; o.fillStyle = '#000'; o.fillText(str, w / 2, hh * .54);
    const data = o.getImageData(0, 0, w, hh).data;
    let step = Math.max(2.4, sz / 54), pts = [];
    for (let tries = 0; tries < 8; tries++) {
      pts = [];
      for (let y = 0; y < hh; y += step) for (let x = 0; x < w; x += step)
        if (data[((y | 0) * w + (x | 0)) * 4 + 3] > 128) pts.push({ x: r.left + x, y: r.top + y });
      if (pts.length <= Field.N * (opt.share || .9)) break;
      step *= 1.1;
    }
    return { pts, step, r };
  }

  function disc(el, n, step) {
    const r = box(el), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = Math.min(r.width, r.height) / 2;
    const s = Math.min(step, R / Math.sqrt(n) * 1.7), pts = [];
    for (let i = 0; i < n; i++) {
      const rr = s * .56 * Math.sqrt(i + .5), th = i * 2.39996;
      pts.push({ x: cx + Math.cos(th) * rr, y: cy + Math.sin(th) * rr });
    }
    return pts;
  }
  const center = el => { const r = box(el); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };

  /* ---------------- reading the assignment ---------------- */
  function opts(q) {
    if (!q || !q.options) return [];
    return Array.isArray(q.options) ? q.options.map((t, i) => [String(i + 1), t]) : Object.keys(q.options).map(k => [k, q.options[k]]);
  }
  function codeOf(v, list) {
    if (v == null) return null;
    const s = String(v).trim();
    const hit = list.find(([k, t]) => k === s || t.toLowerCase() === s.toLowerCase());
    return hit ? hit[0] : null;
  }
  function picksFor(rows, label, list) {
    return rows.map(r => { const c = codeOf((r.answers || {})[label], list); return c ? list.findIndex(o => o[0] === c) : -1; });
  }
  function openLabel(qn) { const q = (qn && qn.questions || []).find(x => x.type === 'open'); return q && q.label; }
  /* www.example.com and example.com are one outlet. Older runs logged them as two, so the log line is corrected to match. */
  const outletCount = () => new Set((A.sources || []).map(s => (s.domain || '').replace(/^www\./, ''))).size;
  const W1 = () => (A.waves || [])[0] || { rows: [], questionnaire: { questions: [] } };
  const W2 = () => (A.waves || [])[1] || { rows: [], questionnaire: { questions: [] } };
  function gapQ() {
    const g = (A.gaps || [])[0];
    const w = W1(), q = (w.questionnaire.questions || []).find(x => x.label === (g && g.label)) || (A.expect.questions || [])[0];
    const eq = (A.expect.questions || []).find(x => x.label === (g && g.label)) || q;
    const list = opts(q).length ? opts(q) : opts(eq);
    const expected = list.map(([k], i) => g && g.expected ? Number(g.expected[k] || 0) : Number((eq.expected_pct || [])[i] || 0));
    return { g, q, list, expected, label: q.label };
  }
  const clockTime = iso => time(iso).replace(/:\d\d (?=[AP]M)/, ' ');
  const realWord = () => A.rehearsal ? 'simulated room answers' : 'real answers';
  /* The surprise in one plain clause: "7 of 10 said …". The model's own comparison after it is dropped. */
  function finding() {
    const f = String((A.surprise || {}).finding || '').trim();
    const first = f.split(/,\s*(?:though|but|while|whereas)\b/i)[0].trim();
    return first ? first.replace(/[.;:,]*$/, '.') : '';
  }

  /* ---------------- people: one cluster of dots per respondent ---------------- */
  function crowd(rows, qn, opt) {
    opt = opt || {};
    const ol = openLabel(qn);
    const items = rows.map(r => {
      const d = h('div', { class: 'st-disc' });
      const el = h('div', { class: 'st-person', tabindex: ol ? 0 : null }, d);
      if (ol) {
        el.addEventListener('pointerenter', e => tip(e, r, ol, opt.real));
        el.addEventListener('pointerleave', untip);
        el.addEventListener('focus', e => tip(e, r, ol, opt.real));
        el.addEventListener('blur', untip);
      }
      return { el, d, r };
    });
    return { items, el: h('div', { class: 'st-crowd' + (opt.cls ? ' ' + opt.cls : '') }, items.map(x => x.el)) };
  }
  /* Dots for a crowd. look(i) gives each person's colour; opt.share is how much of the field the crowd may use. */
  function crowdDots(cr, look, opt) {
    opt = opt || {};
    const n = Math.max(1, cr.items.length);
    const per = clamp(Math.floor(Field.N * (opt.share || .72) / n), 18, opt.max || 160);
    return cr.items.flatMap((p, i) => {
      const r = box(p.d), R = Math.min(r.width, r.height) / 2, sp = R / Math.sqrt(per) * 1.7, l = look(i);
      const from = opt.from ? opt.from(i) : null;
      return disc(p.d, per, sp).map((pt, j) => ({ x: pt.x, y: pt.y, c: l.c, a: l.a, s: Math.max(1.6, sp * .52), k: opt.k,
        d: (opt.delay || 0) + i * (opt.gap == null ? 60 : opt.gap) + (from ? (j % 9) * 8 : 0),
        from: from ? { x: from.x + (rand() - .5) * 80, y: from.y + rand() * 60 } : null }));
    });
  }
  function tip(e, row, olab, real) {
    const said = (row.answers || {})[olab];
    fill(tipEl, h('span', { class: 'st-tip-who' + (real ? ' real' : '') }, real ? (A.rehearsal ? 'Simulated room answer' : 'A real person in this room') : 'A simulated student'),
      said ? '“' + excerpt(said, 240) + '”' : 'No written answer.');
    tipEl.hidden = false;
    const r = e.currentTarget.getBoundingClientRect(), tw = tipEl.offsetWidth, th = tipEl.offsetHeight;
    tipEl.style.left = clamp(r.left + r.width / 2 - tw / 2, 12, innerWidth - tw - 12) + 'px';
    tipEl.style.top = (r.top - th - 12 < 70 ? r.bottom + 12 : r.top - th - 12) + 'px';
  }
  function untip() { tipEl.hidden = true; }

  /* ---------------- the room ---------------- */
  function roomUrl() {
    const u = (A.room || {}).public_url;
    return u && /^https:\/\/flashpointopinions\.com\//.test(u) ? u : null;
  }
  /* What the QR code opens: the hosted phone page when there is one, which then opens the survey; otherwise the survey itself. */
  function qrUrl() {
    const s = (A.room || {}).scan_url;
    return roomUrl() && s && /^https:\/\/[a-z0-9-]+\.vercel\.app\/scan$/.test(s) ? s : roomUrl();
  }
  /* The crisp QR fades in over the dots once they have landed, so a phone can read it. */
  function paintQR(sc, live) {
    if (!sc.url || sc.qr.firstChild || !window.QR) return;
    const holder = new DOMParser().parseFromString(window.QR.svg(sc.url), 'image/svg+xml').documentElement;
    if (holder && holder.nodeName === 'svg') sc.qr.append(document.importNode(holder, true));
    later(live ? 2300 : 0, () => sc.qr.classList.add('crisp'));
  }
  function qrDots(el, url) {
    if (!url || !window.QR) return [];
    const m = window.QR.encode(url), r = box(el), pad = r.width * .07, cell = (r.width - pad * 2) / m.size;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, out = [];
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.dark[y][x]) {
      const px = r.left + pad + (x + .5) * cell, py = r.top + pad + (y + .5) * cell;
      out.push({ x: px, y: py, c: 'ink', s: cell * .92, d: Math.hypot(px - cx, py - cy) * 1.6 + rand() * 120, k: .07 });
    }
    return out;
  }
  /* Thirty seconds on the clock for the room. It only counts down: filing is still the presenter's button. */
  function countdown(el, secs, done) {
    const ep = epoch, end = performance.now() + secs * 1000;
    (function tick() {
      if (ep !== epoch) return;
      const s = Math.max(0, Math.ceil((end - performance.now()) / 1000));
      el.textContent = s ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : 'Time.';
      el.classList.toggle('low', s <= 5);
      if (s) setTimeout(tick, 250); else if (done) done();
    })();
  }
  const fileLabel = () => busy ? 'Reading the room…' : A.filed ? 'Read the room again and refile' : 'File the story';
  function fileButton() {
    if (VIEW) return null;
    return h('button', { class: 'st-btn st-btn-xl', type: 'button', 'data-file': '', disabled: busy || !roomUrl(), onclick: fileStory },
      h('i', { class: 'st-dot', 'aria-hidden': 'true' }), h('span', null, fileLabel()));
  }
  function costLine() {
    if (VIEW) return 'This is a view-only copy. In the live demo the presenter files the story from the room’s answers here.';
    return A.rehearsal ? 'Rehearsal: the room’s answers are simulated and nothing is paid.'
      : 'One paid Flashpoint read, about $0.50. It needs at least 3 answers from the room.';
  }
  function quoteFig(q, real) {
    const check = h('p', { class: 'st-check' }, h('i'), h('b', null, 'Matches the stored answer word for word'));
    return { check, el: h('figure', { class: 'st-quote rv' + (real ? ' real' : '') }, h('blockquote', null, '“' + excerpt(q.text, 200) + '”'),
      h('figcaption', { class: 'st-small' }, real ? (A.rehearsal ? 'Simulated room answer (rehearsal)' : 'A real person in this room') : 'A simulated student, from the test run'), check) };
  }

  /* ---------------- scenes: one idea each ---------------- */
  const S = {};
  const scene = (cls, ...kids) => h('section', { class: 'st-scene' + (cls ? ' ' + cls : '') }, ...kids);
  const split = (left, right) => h('div', { class: 'st-split' }, left, right);

  S.title = {
    name: 'Start', beats: 1,
    build() {
      this.word = h('div', { class: 'st-word slot' });
      this.parts = [h('p', { class: 'st-lead rv' }, 'An AI reporter that goes and asks.'),
        h('p', { class: 'st-small rv' }, 'On assignment in Amherst, Massachusetts. Press Next to watch it work.')];
      return scene('st-center', h('h1', { class: 'sr' }, 'Legwork'), this.word, this.parts);
    },
    beat() { reveal(this.parts, 260, 700); },
    form() {
      const t = textDots(this.word, 'Legwork');
      return t.pts.map(p => ({ x: p.x, y: p.y, c: 'ink', s: t.step * .58, d: (p.x - t.r.left) / t.r.width * 700 + rand() * 260 }));
    }
  };

  /* Right after the title the wordmark's dots become the room's QR code, so the room answers during the demo. */
  S.scan = {
    name: 'Scan', beats: 1,
    build() {
      this.url = qrUrl();
      this.qr = h('div', { class: 'st-qr slot' });
      this.parts = [h('h2', { class: 'st-display rv' }, 'Scan now.'),
        h('p', { class: 'st-lead rv' }, 'Three questions. Under a minute. No names.'),
        h('p', { class: 'st-p rv' }, 'Your answers go into the story before this demo ends.'),
        h('p', { class: 'st-url rv' }, (this.url || '').replace('https://', ''))];
      return scene('', split(h('div', { class: 'st-copy' }, this.parts), this.qr));
    },
    beat(b, live) { reveal(this.parts, 220, live ? 500 : 0); paintQR(this, live); },
    form() { return qrDots(this.qr, this.url); }
  };

  S.reads = {
    name: 'Reads', beats: 2,
    build() {
      const pick = A.pick || {}, cands = pick.candidates || [];
      this.chosen = cands[pick.chosen || 0] || {};
      const mine = new Set(this.chosen.source_ids || []);
      this.items = (A.sources || []).map(s => h('li', { class: mine.has(s.id) ? 'mine' : null }, h('span', null, s.title || s.url)));
      this.feed = h('ol', { class: 'st-feed' }, this.items);
      this.copy = h('div', { class: 'st-copy' });
      return scene('', split(this.copy, this.feed));
    },
    beat(b, live) {
      if (b === 0) {
        const n = this.items.length, count = h('p', { class: 'st-display st-tab' }, live ? '0' : String(n));
        fill(this.copy, count, h('p', { class: 'st-lead rv' }, 'local news stories read, from ' + outletCount() + ' outlets.'));
        reveal($$('.rv', this.copy), 0, live ? 300 : 0);
        this.items.forEach((li, i) => later(live ? 300 + i * 105 : 0, () => {
          li.classList.add('on'); count.textContent = String(i + 1);
          if (live) { const c = center(li); Field.pulse(c.x, c.y, 2); }
        }));
      } else {
        this.items.forEach(li => li.classList.add('on'));
        this.feed.classList.add('judged');
        const head = h('h2', { class: 'st-h2' }, '');
        fill(this.copy, h('p', { class: 'st-display' }, 'It picks one.'), head, h('p', { class: 'st-p rv' }, this.chosen.missing_voice || ''));
        if (live) scramble(head, this.chosen.headline || '', 1100); else head.textContent = this.chosen.headline || '';
        reveal($$('.rv', this.copy), 0, live ? 900 : 0);
      }
    },
    form(b) {
      if (b === 0) return [];
      const out = [];
      this.items.forEach(li => {
        if (!li.classList.contains('mine')) return;
        const r = box(li), t = box(li.firstChild), right = Math.min(r.right, t.right);
        for (let x = r.left; x < right; x += 5) for (let k = 0; k < 2; k++) out.push({ x, y: r.bottom - 2 - k * 4, c: 'ink', a: k ? .5 : 1, s: 1.9, d: 200 + (x - r.left) * .8 });
      });
      return out;
    }
  };

  S.guess = {
    name: 'Guesses', beats: 1,
    build() {
      const G = gapQ(), et = (G.g || {}).expected_top || {};
      const top = G.expected.indexOf(Math.max.apply(null, G.expected));
      const pct = et.pct != null ? Math.round(et.pct) : G.expected[top];
      this.text = pct + '%';
      this.num = h('div', { class: 'st-bignum slot', 'aria-hidden': 'true' });
      this.parts = [h('h2', { class: 'st-display rv' }, 'First, it guesses.'),
        h('p', { class: 'st-p rv' }, 'The question: ' + G.q.text),
        h('p', { class: 'st-lead st-ink rv' }, 'Its bet: ' + pct + '% will say “' + (et.option || (G.list[top] || [])[1] || '') + '.”'),
        h('p', { class: 'st-small rv' }, 'Locked at ' + clockTime(A.expect.written_at) + ', before anyone answered.')];
      return scene('', split(h('div', { class: 'st-copy' }, this.parts), this.num));
    },
    beat(b, live) { reveal(this.parts, 240, live ? 100 : 0); },
    form() {
      const t = textDots(this.num, this.text, { fill: .8, share: .8 });
      return t.pts.map(p => ({ x: p.x, y: p.y, c: 'ink', s: t.step * .6, d: 250 + (p.x - t.r.left) / t.r.width * 700 + rand() * 200 }));
    }
  };

  /* Ten simulated students: a cheap test of the questions before real people are asked. */
  S.ask = {
    name: 'Asks', beats: 2,
    build() {
      const w = W1(), G = gapQ(), et = this.et = (G.g || {}).expected_top || {};
      const etIdx = G.list.findIndex(o => o[0] === et.code);
      this.rows = w.rows || [];
      this.hit = picksFor(this.rows, G.label, G.list).map(p => etIdx >= 0 && p === etIdx);
      this.cr = crowd(this.rows, w.questionnaire);
      this.copy = h('div', { class: 'st-copy' });
      this.note = h('p', { class: 'st-note' }, '');
      return scene('', split(this.copy, h('div', { class: 'st-crowd-wrap' }, this.cr.el, this.note)));
    },
    beat(b, live) {
      const n = this.rows.length, k = this.hit.filter(Boolean).length;
      if (b === 0) {
        fill(this.copy, h('h2', { class: 'st-display rv' }, 'Then it asks.'),
          h('p', { class: 'st-lead rv' }, n + ' simulated students answer through Flashpoint: a cheap test run before it asks real people.'),
          h('p', { class: 'st-small rv' }, 'Each cluster of dots is one student. Hover one to read what they said.'));
        this.note.textContent = '';
      } else {
        fill(this.copy, h('p', { class: 'st-lead rv' }, 'Who says “' + (this.et.option || '') + '”?'),
          h('div', { class: 'st-vs rv' },
            h('div', null, h('span', null, 'It guessed'), h('b', { class: 'st-display st-was st-tab' }, Math.round(this.et.pct || 0) + '%')),
            h('div', null, h('span', null, 'They said'), counted('st-display', n ? Math.round(k / n * 100) : 0, v => v + '%', 'b'))),
          h('p', { class: 'st-lead st-ink rv' }, finding() || 'Its guess was wrong.'));
        this.note.textContent = 'Lit up: the ' + k + ' of ' + n + ' who said it.';
        later(live ? 500 : 0, () => runCounts(this.copy, live, 1200));
      }
      reveal($$('.rv', this.copy), 200, live ? 100 : 0);
    },
    form(b) {
      return crowdDots(this.cr, i => b === 0 ? { c: 'text', a: .9 } : this.hit[i] ? { c: 'ink', a: 1 } : { c: 'muted', a: .38 }, { gap: b === 0 ? 70 : 0 });
    }
  };

  S.digs = {
    name: 'Digs in', beats: 2,
    build() {
      const w = W2(), q = (w.questionnaire.questions || []).find(x => x.type !== 'open') || {}, list = opts(q);
      this.rows = w.rows || [];
      const picks = picksFor(this.rows, q.label, list), counts = list.map((_, i) => picks.filter(p => p === i).length);
      const win = counts.indexOf(Math.max.apply(null, counts));
      this.k = counts[win] || 0; this.why = (list[win] || [])[1] || '';
      this.hit = picks.map(p => p === win);
      this.cr = crowd(this.rows, w.questionnaire);
      this.copy = h('div', { class: 'st-copy' });
      return scene('', split(this.copy, h('div', { class: 'st-crowd-wrap' }, this.cr.el)));
    },
    beat(b, live) {
      const n = this.rows.length;
      if (b === 0) {
        fill(this.copy, h('h2', { class: 'st-display rv' }, 'So it asks why.'),
          h('p', { class: 'st-lead rv' }, 'It calls the same ' + n + ' back. The choices come from their own words the first time.'));
      } else {
        fill(this.copy, counted('st-display rv', this.k, v => v + ' of ' + n, 'h2'),
          h('p', { class: 'st-lead st-ink rv' }, '“' + this.why + '”'),
          h('p', { class: 'st-small rv' }, 'The most common reason. That’s what it asks real people about.'));
        later(live ? 200 : 0, () => runCounts(this.copy, live, 900));
      }
      reveal($$('.rv', this.copy), 200, live ? 100 : 0);
    },
    form(b) {
      return crowdDots(this.cr, i => b === 0 ? { c: 'text', a: .9 } : this.hit[i] ? { c: 'ink', a: 1 } : { c: 'muted', a: .38 }, { gap: b === 0 ? 50 : 0 });
    }
  };

  /* The room's turn: the QR again, thirty seconds, and the big File button. Filing runs in the background. */
  S.room = {
    name: 'Your turn', beats: 1,
    build() {
      this.url = qrUrl();
      this.err = h('p', { class: 'st-lead st-error', hidden: true });
      if (!this.url) {
        this.parts = [h('h2', { class: 'st-display rv' }, 'Your turn.'), h('p', { class: 'st-lead rv' }, 'The room survey isn’t published yet.'),
          h('a', { class: 'st-btn rv', href: '/legwork/' + ID + '/story' }, 'Open the assignment to publish it')];
        return scene('', h('div', { class: 'st-copy' }, this.parts));
      }
      this.qr = h('div', { class: 'st-qr slot' });
      this.timer = h('p', { class: 'st-timer rv', 'aria-live': 'off' }, '0:30');
      this.parts = [h('h2', { class: 'st-display rv' }, 'Your turn.'), this.timer,
        h('p', { class: 'st-lead rv' }, 'Scan and answer. Then Legwork files the story from what this room says.'),
        h('div', { class: 'st-actions rv' }, fileButton()), this.err, h('p', { class: 'st-small rv' }, costLine())];
      return scene('', split(h('div', { class: 'st-copy' }, this.parts), this.qr));
    },
    beat(b, live) {
      reveal(this.parts, 180, live ? 100 : 0);
      if (!this.url) return;
      paintQR(this, live);
      showErr(this);
      countdown(this.timer, 30, () => { const c = center(this.qr); Field.ring(c.x, c.y, 10); });
    },
    form() { return this.url ? qrDots(this.qr, this.url) : []; }
  };

  S.draft = {
    name: 'Writes', beats: 2,
    build() {
      const d = A.draft || {}, q = (d.quotes || [])[0];
      this.head = h('h2', { class: 'st-h2' }, '');
      this.q = q ? quoteFig(q, false) : null;
      this.parts = [h('p', { class: 'st-p rv' }, d.dek || ''),
        h('p', { class: 'st-small rv' }, 'Written from the simulated test run, and the story says so. Real answers replace it next.')];
      return scene('', split(h('div', { class: 'st-copy' }, h('p', { class: 'st-small' }, 'Then it writes the story'), this.head, this.parts),
        h('div', { class: 'st-right' }, this.q ? this.q.el : null)));
    },
    beat(b, live) {
      const d = A.draft || {};
      if (b === 0) {
        if (live) typewrite(this.head, d.headline || '', 40); else this.head.textContent = d.headline || '';
        reveal(this.parts, 260, live ? Math.min(2600, (d.headline || '').length * 25) : 0);
      } else {
        if (!this.head.textContent) this.head.textContent = d.headline || '';
        this.parts.forEach(p => p.classList.add('on'));
        if (this.q) { this.q.el.classList.add('on'); later(live ? 500 : 0, () => this.q.check.classList.add('on')); }
      }
    },
    form() { return []; }
  };

  S.file = {
    name: 'Files', beats: 3,
    build() {
      this.copy = h('div', { class: 'st-copy' });
      this.right = h('div', { class: 'st-right' });
      this.err = null; this.syn = this.real = null;
      return scene('', split(this.copy, this.right));
    },
    beat(b, live) {
      const f = A.filed;
      this.syn = this.real = null;
      if (b === 0) {
        this.err = h('p', { class: 'st-lead st-error', hidden: true });
        fill(this.right);
        fill(this.copy,
          h('h2', { class: 'st-display rv' }, busy ? 'Reading the room.' : f ? 'Filed.' : VIEW ? 'Filed in the room.' : 'Ready to file.'),
          h('p', { class: 'st-lead rv' }, busy ? 'Legwork is reading every answer from this room and rewriting the story. About a minute.'
            : f ? 'From ' + f.n_real + ' ' + realWord() + ', at ' + clockTime(f.written_at) + '.'
            : VIEW ? 'At the pitch, Legwork reads the room’s answers here and rewrites the story from them. This copy was made before that, so it ends at the draft.'
            : 'Press File the story. Legwork reads every answer from this room and rewrites the story from them.'),
          this.err,
          busy ? null : h('div', { class: 'st-actions rv' }, fileButton(), f ? h('button', { class: 'st-btn st-btn-quiet st-btn-xl', type: 'button', onclick: () => go(cur.si, 1) }, 'Show the story') : null),
          busy ? null : h('p', { class: 'st-small rv' }, costLine()));
        reveal($$('.rv', this.copy), 160, live ? 100 : 0);
        showErr(this);
        return;
      }
      if (!f) {
        fill(this.right);
        fill(this.copy, h('h2', { class: 'st-display' }, 'Not filed yet.'), h('p', { class: 'st-lead' }, VIEW ? 'This copy was made before the room’s answers were filed.' : 'Press File the story first. It’s in the top right corner.'));
        return;
      }
      if (b === 1) {
        const room = A.room || {}, n = (room.rows || []).length;
        this.syn = crowd(W1().rows || [], W1().questionnaire, { cls: 'small' });
        this.real = crowd((room.rows || []).slice(0, 60), room.questionnaire, { real: true, cls: 'small' });
        fill(this.right, h('p', { class: 'st-small' }, 'The simulated test run'), this.syn.el,
          h('p', { class: 'st-small st-people-word' }, A.rehearsal ? 'Simulated room answers' : 'Real people in this room'), this.real.el);
        fill(this.copy,
          counted('st-display st-people-word rv', Number(f.n_real) || 0, k => k + (A.rehearsal ? ' answers.' : ' real answers.'), 'h2'),
          h('p', { class: 'st-lead rv' }, sentences(f.what_changed, 1)),
          h('p', { class: 'st-small rv' }, 'Gray is the simulated test run. Blue is this room. Hover a blue one to read what they wrote.'));
        reveal($$('.rv', this.copy), 200, live ? 300 : 0);
        later(live ? 300 : 0, () => runCounts(this.copy, live, 1500));
        later(live ? 1800 : 0, () => Field.tint(Math.min(.5, n / (n + 10))));
      } else {
        const q = (f.quotes || []).find(x => x.source === 'real' || x.wave === 3) || (f.quotes || [])[0];
        const fig = q ? quoteFig(q, q.source === 'real' || q.wave === 3) : null;
        const head = h('h2', { class: 'st-h2' }, '');
        fill(this.copy, h('p', { class: 'st-small' }, 'The filed story'), head, h('p', { class: 'st-p rv' }, f.dek || ''));
        fill(this.right, fig ? fig.el : null);
        if (live) scramble(head, f.headline || '', 1100); else head.textContent = f.headline || '';
        reveal($$('.rv', this.copy).concat(fig ? [fig.el] : []), 500, live ? 900 : 0);
        if (fig) later(live ? 1900 : 0, () => fig.check.classList.add('on'));
      }
    },
    form(b) {
      if (b !== 1 || !this.syn) return [];
      const ns = this.syn.items.length, nr = this.real.items.length, share = .8 / Math.max(1, ns + nr);
      return crowdDots(this.syn, () => ({ c: 'muted', a: .75 }), { share: share * ns, gap: 0 })
        .concat(crowdDots(this.real, () => ({ c: 'people', a: 1 }), { share: share * nr, delay: 700, gap: 110, k: .05, from: () => ({ x: rand() * Field.W, y: Field.H + 30 }) }));
    },
    /* While filing runs, the dots circle where the answers will land. */
    after(b) {
      if (b !== 0 || !busy) return;
      const c = center(this.right);
      Field.spin(c.x, c.y, Math.min(innerWidth, innerHeight) * .17, 900);
    }
  };

  S.next = {
    name: 'Next', beats: 1,
    build() {
      const f = A.filed || A.draft || {};
      this.word = h('div', { class: 'st-word slot' });
      this.parts = [h('p', { class: 'st-small rv' }, 'And it already knows what it wants to ask next'), h('p', { class: 'st-lead st-ink rv' }, '“' + (f.next_question || '') + '”')];
      return scene('st-center', this.word, this.parts);
    },
    beat(b, live) { reveal(this.parts, 300, live ? 900 : 0); },
    form() {
      const t = textDots(this.word, 'Legwork'), n = ((A.room || {}).rows || []).length, share = A.filed ? Math.min(.5, n / (n + 10)) : 0;
      return t.pts.map((p, i) => ({ x: p.x, y: p.y, c: scatter(i) < share ? 'people' : 'ink', s: t.step * .58, d: rand() * 700 }));
    }
  };

  /* The QR comes first so the room answers during the demo; the room's turn comes before the draft so filing runs while it plays. */
  let ORDER = ['title', 'scan', 'reads', 'guess', 'ask', 'digs', 'room', 'draft', 'file', 'next'];

  /* ---------------- the File button: always in the top right ---------------- */
  let lastErr = '', busyAt = 0, busyTick = 0;
  function showErr(sc) { if (sc.err) { sc.err.textContent = lastErr; sc.err.hidden = !lastErr; } }
  function pill() {
    if (!A || VIEW || !roomUrl()) { pillEl.hidden = true; return; }
    let text = 'File the story', cls = '';
    if (busy) {
      const s = Math.floor((performance.now() - busyAt) / 1000);
      text = 'Reading the room… ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); cls = 'busy';
    } else if (lastErr) { text = 'Not filed. See why'; cls = 'err'; }
    else if (A.filed) { text = 'Filed from ' + A.filed.n_real + ' ' + realWord(); cls = 'done'; }
    pillEl.hidden = false;
    pillEl.className = 'st-pill' + (cls ? ' ' + cls : '');
    fill(pillEl, h('i', { 'aria-hidden': 'true' }), h('span', null, text));
  }
  pillEl.addEventListener('click', () => {
    const fi = ORDER.indexOf('file');
    if (busy || lastErr) return go(fi, 0);
    if (A.filed) return go(fi, 1);
    fileStory();
  });
  function syncFile() {
    $$('[data-file]').forEach(b => { b.disabled = busy || !roomUrl(); const s = b.querySelector('span'); if (s) s.textContent = fileLabel(); });
    pill(); rail();
  }
  function fileErr(msg) {
    lastErr = msg; syncFile();
    const sc = S[ORDER[cur.si]];
    if (sc && mounted.si === cur.si) showErr(sc);
  }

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
  async function fileStory() {
    if (busy || VIEW) return;
    if (!roomUrl()) return fileErr('Publish the room survey first, on the assignment page.');
    if (!A.rehearsal) {
      const ok = await approve('Legwork reads every answer this room has sent and rewrites the story from them. That’s one paid Flashpoint read, about $0.50. ' +
        'It needs at least 3 answers, so give the room a moment first. Spent on real people so far: ' + money((A.spent || {}).room) + ' of ' + money((A.limits || {}).room) + '.');
      if (!ok) return;
    }
    const fi = ORDER.indexOf('file'), onFile = () => cur.si === fi;
    busy = true; lastErr = ''; busyAt = performance.now();
    clearInterval(busyTick); busyTick = setInterval(pill, 1000);
    const before = A.filed && A.filed.written_at;
    syncFile();
    if (onFile()) go(fi, 0, true);
    try {
      await api('/api/legwork/' + ID + '/room', { approve: true, step: 'file', params: {} });
    } catch (e) {
      busy = false; clearInterval(busyTick);
      if (onFile()) go(fi, 0, true);
      return fileErr(e.message);
    }
    for (let i = 0; i < 400; i++) {
      await sleep(1300);
      let a;
      try { a = await api('/api/legwork/' + ID); } catch (e) { continue; }
      A = a;
      if (a.busy || a.status === 'running' || a.status === 'queued') continue;
      break;
    }
    busy = false; clearInterval(busyTick);
    if (A.filed && A.filed.written_at !== before) {
      syncFile();
      const r = pillEl.getBoundingClientRect(), n = ((A.room || {}).rows || []).length;
      Field.ring(r.left + r.width / 2, r.top + r.height / 2, 14);
      Field.tint(Math.min(.5, n / (n + 10)));
      if (onFile()) { mounted.si = -1; go(fi, 1); }   // rebuild the scene with the new answers
    } else {
      if (onFile()) go(fi, 0, true);
      fileErr(A.error || 'The story was not filed. Open the assignment page to see why.');
    }
  }

  /* ---------------- navigation ---------------- */
  const mounted = { si: -1, el: null };
  function mount(si) {
    const sc = S[ORDER[si]];
    const old = mounted.el;
    if (old) { old.classList.add('out'); setTimeout(() => old.remove(), 500); }
    const el = sc.build();
    el.classList.add('enter');
    stageEl.append(el);
    requestAnimationFrame(() => el.classList.remove('enter'));
    if (old) Field.pulse(innerWidth / 2, innerHeight / 2, 3.5);
    mounted.si = si; mounted.el = el;
  }
  async function go(si, bi) {
    si = clamp(si, 0, ORDER.length - 1);
    const sc = S[ORDER[si]];
    bi = clamp(bi || 0, 0, sc.beats - 1);
    epoch++;
    untip();
    const fresh = mounted.si !== si || (cur.si === si && bi < cur.bi);   // going back rebuilds the scene at that beat
    if (fresh) { mount(si); for (let b = 0; b < bi; b++) sc.beat(b, false); }
    else for (let b = cur.bi; b < bi; b++) sc.beat(b, false);   // finish whatever the last beat had not shown yet
    sc.beat(bi, true);
    cur = { si, bi };
    rail();
    history.replaceState(null, '', '#' + si + (bi ? '.' + bi : ''));
    await twoFrames();
    if (cur.si !== si || cur.bi !== bi) return;
    Field.set(sc.form(bi), { keepColor: si >= ORDER.indexOf('file') && !!A.filed });
    if (sc.after) sc.after(bi);
    later(1500, () => Field.retarget(sc.form(bi)));
  }
  function next() {
    const sc = S[ORDER[cur.si]];
    if (ORDER[cur.si] === 'file' && !A.filed) return go(cur.si + 1, 0);   // filing is only ever the button, never a key
    if (cur.bi < sc.beats - 1) go(cur.si, cur.bi + 1);
    else if (cur.si < ORDER.length - 1) go(cur.si + 1, 0);
  }
  function prev() {
    if (cur.bi > 0) go(cur.si, cur.bi - 1);
    else if (cur.si > 0) { const k = ORDER[cur.si - 1]; go(cur.si - 1, k === 'file' && !A.filed ? 0 : S[k].beats - 1); }
  }
  function rail() {
    railEl.replaceChildren(...ORDER.map((k, i) => h('button', {
      type: 'button', class: (i < cur.si ? 'seen' : '') + (i === cur.si ? ' cur' : '') + (k === 'room' ? ' you' : '') + (k === 'file' && A.filed ? ' live' : '') + (k === 'file' && busy ? ' busy' : ''),
      'aria-current': i === cur.si ? 'step' : null, onclick: () => go(i, 0)
    }, h('i'), h('span', null, S[k].name))));
    const last = cur.si >= ORDER.length - 1 && cur.bi >= S[ORDER[cur.si]].beats - 1;
    backEl.disabled = cur.si <= 0 && cur.bi <= 0;
    nextEl.disabled = last;
  }
  backEl.addEventListener('click', () => { prev(); quiet(); });
  nextEl.addEventListener('click', () => { next(); quiet(); });

  /* ---------------- keys, pointer, theme ---------------- */
  function quiet() { hintEl.classList.add('gone'); }
  setTimeout(quiet, 15000);
  function theme(x, y) {
    const nextTheme = root.dataset.theme === 'light' ? 'dark' : 'light';
    const apply = () => { root.dataset.theme = nextTheme; try { localStorage.setItem('lw-stage-theme', nextTheme); } catch (e) { /* private mode */ } Field.colors(); };
    if (!document.startViewTransition || reduce) return apply();
    root.style.setProperty('--vx', x + 'px'); root.style.setProperty('--vy', y + 'px');
    root.style.setProperty('--vr', Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 'px');
    document.startViewTransition(apply);
  }
  let px = innerWidth / 2, py = innerHeight / 2;
  addEventListener('pointermove', e => { px = e.clientX; py = e.clientY; }, { passive: true });
  addEventListener('keydown', e => {
    if ($('#approve').open || e.metaKey || e.ctrlKey || e.altKey || !A) return;
    const k = e.key;
    if (['ArrowRight', 'PageDown', ' ', 'Enter'].indexOf(k) >= 0) {
      if ((k === 'Enter' || k === ' ') && e.target.closest && e.target.closest('button, a')) return;
      e.preventDefault(); next();
    } else if (['ArrowLeft', 'PageUp', 'Backspace'].indexOf(k) >= 0) { e.preventDefault(); prev(); }
    else if (k === 'Home') go(0, 0);
    else if (k === 'End') go(ORDER.length - 1, 0);
    else if (/^[0-9]$/.test(k)) go(k === '0' ? 9 : Number(k) - 1, 0);
    else if (k === 'f' || k === 'F') { if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen && root.requestFullscreen().catch(() => {}); }
    else if (k === 't' || k === 'T') theme(px, py);
    else return;
    quiet();
  });
  /* Click empty space: a ring goes out through the dots. Press and hold: the loose dots gather; let go and they burst. */
  let press = null, holdT = 0;
  const interactive = t => t && t.closest && t.closest('button, a, input, dialog, .st-person');
  addEventListener('pointerdown', e => {
    if (e.button !== 0 || interactive(e.target)) return;
    press = { x: e.clientX, y: e.clientY, t: performance.now() };
    holdT = setTimeout(() => { if (press) Field.gather(press.x, press.y); }, 200);
  });
  function unpress(e, burst) {
    clearTimeout(holdT);
    if (!press) return;
    const held = performance.now() - press.t > 200;
    if (held) Field.release(e.clientX, e.clientY); else if (burst) Field.ring(e.clientX, e.clientY, 7);
    press = null;
    quiet();
  }
  addEventListener('pointerup', e => unpress(e, true));
  addEventListener('pointercancel', e => unpress(e, false));
  stageEl.addEventListener('pointerover', e => {
    const el = e.target.closest && e.target.closest('.st-display, .st-h2');
    if (!el || el.children.length || el.hasAttribute('aria-label') || el.dataset.cool || el.dataset.count || !el.textContent.trim()) return;
    el.dataset.cool = '1';
    setTimeout(() => { delete el.dataset.cool; }, 1600);
    scramble(el, el.textContent, 480);
  });
  let swipeX = null;
  addEventListener('touchstart', e => { swipeX = e.touches[0].clientX; }, { passive: true });
  addEventListener('touchend', e => { if (swipeX == null || !A) return; const dx = e.changedTouches[0].clientX - swipeX; if (Math.abs(dx) > 60) (dx < 0 ? next : prev)(); swipeX = null; });
  let rt = 0;
  addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      Field.size();
      const sc = S[ORDER[cur.si]];
      if (sc && mounted.si === cur.si) { Field.retarget(sc.form(cur.bi)); if (sc.after) sc.after(cur.bi); }
    }, 160);
  });

  /* ---------------- start ---------------- */
  /* At / the demo plays the newest assignment that has a story: real runs before rehearsals. */
  async function latest() {
    const list = (await api('/api/legwork')).filter(c => c.filed || c.status === 'drafted' || c.status === 'filed');
    list.sort((a, b) => (Number(!!a.rehearsal) - Number(!!b.rehearsal)) || String(b.updated).localeCompare(String(a.updated)));
    return list[0] ? list[0].id : null;
  }
  function halt(title, body, href, label) {
    nextEl.disabled = backEl.disabled = true;
    stageEl.append(scene('st-center', h('h1', { class: 'st-h2' }, title), h('p', { class: 'st-lead' }, body), h('a', { class: 'st-btn st-btn-xl', href }, h('span', null, label))));
  }
  async function start() {
    try { const saved = localStorage.getItem('lw-stage-theme'); if (saved) root.dataset.theme = saved; } catch (e) { /* private mode */ }
    Field.init();
    try {
      if (VIEW) { A = JSON.parse(DATA); ID = A.id; }
      else {
        if (!ID) ID = await latest();
        if (!ID) { location.replace('/assignments'); return; }
        A = await api('/api/legwork/' + ID);
      }
    } catch (e) { return halt('The demo could not be loaded.', e.message, '/assignments', 'See all assignments'); }
    if (!A.draft) return halt('This assignment is still reporting.', 'The demo opens once the draft is written.', '/legwork/' + ID + '/story', 'Watch it report');
    document.title = 'Legwork — ' + ((A.pick && A.pick.candidates && A.pick.candidates[A.pick.chosen || 0] || {}).headline || 'the demo');
    if (!roomUrl()) ORDER = ORDER.filter(k => k !== 'scan');
    if (A.filed) Field.tint(Math.min(.5, ((A.room || {}).rows || []).length / (((A.room || {}).rows || []).length + 10)));
    try { await document.fonts.load('600 80px Geist'); } catch (e) { /* fall back to the system face */ }
    const m = /^#(\d+)(?:\.(\d+))?$/.exec(location.hash);
    pill();
    go(m ? Number(m[1]) : 0, m && m[2] ? Number(m[2]) : 0);
  }
  start();
})();
