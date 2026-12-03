/* Legwork stage: plays a real assignment as a live show.
   One particle field runs underneath everything. Every respondent is a cluster of dots, and their answer is
   where those dots land. Real people in the room arrive as blue dots. Paid steps still ask for approval. */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ID = location.pathname.split('/').filter(Boolean)[1];
  const stageEl = $('#stage'), logEl = $('#log'), railEl = $('#rail'), tipEl = $('#tip');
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
    let W = 0, H = 0, dpr = 1, mx = -1e4, my = -1e4, pal = {}, amb = .17, orbit = null, visible = true;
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
      orbit = null;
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
    function spin(cx, cy, r, n) { orbit = { cx, cy, r, n: Math.min(n, N), t0: performance.now() }; P.forEach((p, i) => { if (i < orbit.n) { p.amb = false; p.tc = 'ink'; p.ta = .85; p.ts = 1.8; p.k = .05; p.go = 0; p.spawn = null; } }); }
    function pulse(x, y, power) {
      if (reduce) return;
      const R = Math.max(W, H) * .45;
      P.forEach(p => { const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1; if (d < R) { const f = (1 - d / R) * (power || 9); p.vx += dx / d * f; p.vy += dy / d * f; } });
    }
    function tick(now) {
      requestAnimationFrame(tick);
      if (!visible) return;
      ctx.clearRect(0, 0, W, H);
      const R = clamp(Math.min(W, H) * .09, 60, 120), R2 = R * R;
      let last = '';
      for (let i = 0; i < N; i++) {
        const p = P[i];
        let tx, ty, damp;
        if (orbit && i < orbit.n) {
          const t = (now - orbit.t0) * .00045, ang = (i / orbit.n) * 6.2832 + t * (1 + (i % 3) * .18);
          const rr = orbit.r * (1 + Math.sin(i * 12.9898 + now * .0017) * .09 + (i % 5) * .035);
          tx = orbit.cx + Math.cos(ang) * rr; ty = orbit.cy + Math.sin(ang) * rr; damp = .8;
        } else if (p.amb) {
          tx = p.ax + Math.sin(now * .00021 + p.ph) * 46; ty = p.ay + Math.cos(now * .00017 + p.ph * 1.7) * 38; damp = .9;
        } else { tx = p.tx; ty = p.ty; damp = .78; }
        if (now >= p.go) {
          if (p.spawn) { p.x = p.spawn.x; p.y = p.spawn.y; p.vx = p.vy = 0; p.a = 0; p.spawn = null; }
          p.vx += (tx - p.x) * p.k; p.vy += (ty - p.y) * p.k;
          p.c = p.tc; p.a += (p.ta - p.a) * .07; p.s += (p.ts - p.s) * .08;
        }
        const dx = p.x - mx, dy = p.y - my, d2 = dx * dx + dy * dy;
        if (d2 < R2) { const d = Math.sqrt(d2) || 1, f = (1 - d / R) * (p.amb ? 1.1 : 2.8); p.vx += dx / d * f; p.vy += dy / d * f; }
        p.vx *= damp; p.vy *= damp; p.x += p.vx; p.y += p.vy;
        if (p.a < .012) continue;
        if (p.c !== last) { ctx.fillStyle = pal[p.c] || pal.ink; last = p.c; }
        ctx.globalAlpha = p.a;
        ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
      }
      ctx.globalAlpha = 1;
    }
    addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; }, { passive: true });
    addEventListener('pointerdown', e => { mx = e.clientX; my = e.clientY; }, { passive: true });
    document.addEventListener('pointerleave', () => { mx = my = -1e4; });
    addEventListener('blur', () => { mx = my = -1e4; });
    document.addEventListener('visibilitychange', () => { visible = !document.hidden; });
    return { init, set, retarget, size, colors, pulse, spin, tint, N, get W() { return W; }, get H() { return H; } };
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
  /* People stacked into bars: each person is an equal slab, so a full bar is everyone. */
  function stack(slots, picks, n) {
    const rs = slots.map(box), r0 = rs[0];
    n = Math.max(1, n || picks.length);
    const step = clamp(Math.min(r0.height / n / 2, r0.width / 11), 2.6, 7.5);
    const cols = Math.max(3, Math.floor(r0.width / step)), rows = Math.max(1, Math.floor(r0.height / n / step));
    const fill = rs.map(() => 0), groups = [];
    picks.forEach(bi => {
      const pts = [];
      if (bi >= 0 && rs[bi]) {
        const r = rs[bi], x0 = r.left + (r.width - cols * step) / 2 + step / 2;
        for (let row = 0; row < rows; row++) {
          const y = r.bottom - step / 2 - (fill[bi] + row) * step;
          for (let col = 0; col < cols; col++) pts.push({ x: x0 + col * step, y });
        }
        fill[bi] += rows;
      }
      groups.push(pts);
    });
    return { groups, step, per: cols * rows, cols, rows };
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
  function events(stages, last) {
    const ev = (A.events || []).filter(e => stages.indexOf(e.stage) >= 0);
    return last ? ev.slice(-last) : ev;
  }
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

  /* ---------------- the event log along the bottom ---------------- */
  const Log = (function () {
    let queue = [], timer = 0;
    function push(e) {
      const span = h('span'), li = h('li', null, h('time', null, time(e.at)), span);
      logEl.append(li);
      typewrite(span, A && A.rehearsal ? String(e.message).replace(/\breal (people|answers?|respondents?)\b/gi, 'simulated $1') : e.message, 110);
      const items = $$('li', logEl);
      items.forEach((x, i) => { x.classList.toggle('old', i < items.length - 1); x.classList.toggle('older', i < items.length - 2); });
      while (logEl.children.length > 3) logEl.firstChild.remove();
    }
    function next() { const e = queue.shift(); if (!e) return; push(e); timer = setTimeout(next, 460); }
    return {
      play(list) { clearTimeout(timer); queue = list.slice(); next(); },
      add(e) { queue.push(e); if (queue.length === 1) { clearTimeout(timer); next(); } }
    };
  })();

  /* ---------------- scenes ---------------- */
  const S = {};

  S.title = {
    name: 'Legwork', beats: 1,
    build() {
      const started = (A.events || [])[0];
      this.word = h('div', { class: 'st-word slot' });
      this.parts = [h('p', { class: 'st-h3 rv' }, 'An AI reporter that goes and asks.'),
        h('p', { class: 'st-mono rv' }, 'On assignment in Amherst, Massachusetts' + (started ? ' since ' + time(started.at).replace(/:\d\d (?=[AP]M)/, ' ') : ''))];
      return h('section', { class: 'st-scene st-title' }, h('h1', { class: 'sr' }, 'Legwork'), this.word, this.parts);
    },
    beat() { reveal(this.parts, 260, 700); },
    form() {
      const t = textDots(this.word, 'Legwork');
      return t.pts.map(p => ({ x: p.x, y: p.y, c: 'ink', s: t.step * .58, d: (p.x - t.r.left) / t.r.width * 700 + rand() * 260 }));
    },
    log: () => events(['scan'], 1)
  };

  S.reads = {
    name: 'Reads', beats: 2,
    build() {
      const src = A.sources || [], outlets = new Set(src.map(s => (s.domain || '').replace(/^www\./, ''))).size;
      this.count = h('span', { class: 'st-count' }, '0');
      this.items = src.map(s => h('li', { 'data-id': s.id || '' }, h('span', { class: 'st-mono' }, (s.domain || '').replace(/^www\./, '')), h('span', null, s.title || s.url)));
      this.feed = h('ul', { class: 'st-feed' }, this.items);
      return h('section', { class: 'st-scene st-reads' },
        h('div', { class: 'st-reads-head' }, this.count, h('p', { class: 'st-h3' }, 'local news items read this week, from ' + outlets + ' outlets')),
        this.feed);
    },
    beat(b, live) {
      if (b === 0) {
        const n = this.items.length;
        this.items.forEach((li, i) => later(live ? 300 + i * 115 : 0, () => {
          li.classList.add('on'); li.classList.add('hot');
          this.count.textContent = String(i + 1);
          if (live) { const c = center(li); Field.pulse(c.x, c.y, 2.2); }
          later(420, () => li.classList.remove('hot'));
        }));
        if (!live) this.count.textContent = String(n);
      } else {
        const pick = A.pick || {}, cands = pick.candidates || [], chosen = cands[pick.chosen || 0] || {};
        const ids = new Set(cands.flatMap(c => c.source_ids || [])), mine = new Set(chosen.source_ids || []);
        this.items.forEach(li => { li.classList.add('on'); const id = li.getAttribute('data-id'); li.classList.toggle('cand', ids.has(id)); li.classList.toggle('pick', mine.has(id)); });
        this.feed.classList.add('judged');
      }
    },
    form(b) {
      if (b === 0) return [];
      const out = [];
      this.items.forEach(li => {
        if (!li.classList.contains('cand') && !li.classList.contains('pick')) return;
        const r = box(li), mine = li.classList.contains('pick');
        for (let x = r.left; x < r.right; x += 5) for (let k = 0; k < (mine ? 2 : 1); k++)
          out.push({ x, y: r.bottom - 1 - k * 4, c: mine ? 'ink' : 'muted', a: mine ? 1 : .7, s: 1.8, d: (x - r.left) * .9 });
      });
      return out;
    },
    log: b => b === 0 ? events(['scan']) : events(['pick'])
  };

  S.pick = {
    name: 'Picks', beats: 1,
    build() {
      const pick = A.pick || {}, cands = pick.candidates || [], chosen = cands[pick.chosen || 0] || {};
      this.head = h('h2', { class: 'st-display' }, '');
      this.under = h('div', { class: 'st-underline slot' });
      this.text = chosen.headline || '';
      const others = cands.filter(c => c !== chosen);
      this.parts = [
        h('div', { class: 'rv' }, h('p', { class: 'st-small' }, 'Missing from the coverage it read'), h('p', { class: 'st-h3' }, chosen.missing_voice || '')),
        h('div', { class: 'rv' }, h('p', { class: 'st-small' }, 'Also considered'), h('ul', { class: 'st-also' }, others.map(c => h('li', null, c.headline))))];
      return h('section', { class: 'st-scene st-pick' }, this.head, this.under, h('div', { class: 'st-pick-grid' }, this.parts));
    },
    beat(b, live) {
      if (live) scramble(this.head, this.text, 1100); else this.head.textContent = this.text;
      reveal(this.parts, 240, live ? 900 : 0);
    },
    form() {
      const r = box(this.under), out = [];
      for (let x = r.left; x < r.right; x += 6) for (let k = 0; k < 3; k++) out.push({ x, y: r.top + 4 + k * 5, c: 'ink', a: k ? .5 : 1, s: 2, d: 300 + (x - r.left) * .7 });
      return out;
    },
    log: () => events(['pick'])
  };

  function chart(list, opt) {
    opt = opt || {};
    const cols = list.map(([k, t], i) => {
      const slot = h('div', { class: 'st-barslot slot' }), ghost = h('div', { class: 'st-ghost' }), num = h('b', { class: opt.people ? 'people' : '' }, ''),
        sub = h('span'), pair = opt.pair ? [h('div', { class: 'st-barslot slot' }), h('div', { class: 'st-barslot slot' })] : null;
      if (!pair) slot.append(ghost);
      const col = h('div', { class: 'st-col' }, pair ? h('div', { class: 'st-pair' }, pair) : slot, h('div', { class: 'st-num' }, num, sub), h('p', { class: 'st-opt', title: t }, t));
      return { k, t, i, col, slot, ghost, num, sub, pair };
    });
    return { cols, el: h('div', { class: 'st-chart' }, cols.map(c => c.col)) };
  }
  function people(rows, label) {
    const ol = openLabel(label);
    const items = rows.map((r, i) => {
      const d = h('div', { class: 'st-disc slot' });
      const el = h('div', { class: 'st-person', 'data-i': i, tabindex: 0 }, d, h('span', { class: 'st-mono' }, shortId(r.id)));
      el.addEventListener('pointerenter', e => tip(e, r, ol));
      el.addEventListener('pointerleave', untip);
      el.addEventListener('focus', e => tip(e, r, ol));
      el.addEventListener('blur', untip);
      return { el, d, r };
    });
    return { items, el: h('div', { class: 'st-people' }, items.map(x => x.el)) };
  }
  function tip(e, row, olab) {
    const said = olab ? (row.answers || {})[olab] : '';
    fill(tipEl, h('span', { class: 'st-mono' }, (A.rehearsal ? 'Simulated' : 'Synthetic') + ' respondent ' + shortId(row.id)), said ? '“' + excerpt(said, 260) + '”' : 'No written answer.');
    tipEl.hidden = false;
    const r = e.currentTarget.getBoundingClientRect(), tw = tipEl.offsetWidth, th = tipEl.offsetHeight;
    tipEl.style.left = clamp(r.left + r.width / 2 - tw / 2, 12, innerWidth - tw - 12) + 'px';
    tipEl.style.top = (r.top - th - 12 < 70 ? r.bottom + 12 : r.top - th - 12) + 'px';
  }
  function untip() { tipEl.hidden = true; }

  S.guess = {
    name: 'Guesses', beats: 2,
    build() {
      const G = this.G = gapQ();
      this.chart = chart(G.list);
      const top = G.expected.indexOf(Math.max.apply(null, G.expected));
      this.seal = h('div', { class: 'st-seal rv' }, h('p', { class: 'st-small' }, 'Sealed with SHA-256 at ' + time(A.expect.written_at) + ', before anyone answered'), this.hash = h('code', null, ''));
      this.parts = [h('p', { class: 'st-small rv' }, 'Before asking anyone, it writes down a guess'), h('h2', { class: 'st-h2 rv' }, G.q.text),
        h('p', { class: 'st-p rv' }, 'Its guess: ' + G.expected[top] + '% would say “' + (G.list[top] || [])[1] + '”.')];
      return h('section', { class: 'st-scene' }, h('div', { class: 'st-q' }, h('div', { class: 'st-q-text' }, this.parts, this.seal), h('div', { class: 'st-q-viz' }, this.chart.el)));
    },
    beat(b, live) {
      if (b === 0) {
        reveal(this.parts, 200, live ? 100 : 0);
        this.chart.cols.forEach((c, i) => { c.num.textContent = this.G.expected[i] + '%'; c.num.className = ''; });
      } else {
        this.seal.classList.add('on');
        if (live) { scramble(this.hash, A.expect_sha256 || '', 1300); const c = center(this.chart.el); later(900, () => Field.pulse(c.x, c.y, 7)); } else this.hash.textContent = A.expect_sha256 || '';
      }
    },
    form(b) {
      const slots = this.chart.cols.map(c => c.slot), r0 = box(slots[0]);
      const st = stack(slots, [0], 10), out = [];
      this.G.expected.forEach((pct, bi) => {
        const r = box(slots[bi]), rows = Math.round(pct / 100 * r0.height / st.step), x0 = r.left + (r.width - st.cols * st.step) / 2 + st.step / 2;
        for (let row = 0; row < rows; row++) for (let col = 0; col < st.cols; col++)
          out.push({ x: x0 + col * st.step, y: r.bottom - st.step / 2 - row * st.step, c: b ? 'ink' : 'muted', a: b ? .75 : .9, s: st.step * .58, d: bi * 140 + row * 18 });
      });
      return out;
    },
    log: () => events(['expect'])
  };

  function waveScene(name, waveFn, qFn, lead, note) {
    return {
      name, beats: 3,
      build() {
        const w = waveFn(), q = qFn(w);
        this.w = w; this.q = q; this.list = q.list; this.rows = w.rows || [];
        this.picks = picksFor(this.rows, q.label, q.list);
        this.ppl = people(this.rows, w.questionnaire);
        this.chart = chart(q.list);
        this.counts = q.list.map((_, i) => this.picks.filter(p => p === i).length);
        this.win = this.counts.indexOf(Math.max.apply(null, this.counts));
        this.verdict = h('div', { class: 'st-verdict rv' });
        this.parts = [h('p', { class: 'st-small rv' }, lead), h('h2', { class: 'st-h2 rv' }, q.text), h('p', { class: 'st-p rv' }, note)];
        return h('section', { class: 'st-scene' }, h('div', { class: 'st-q' },
          h('div', { class: 'st-q-text' }, this.parts, this.verdict),
          h('div', { class: 'st-q-viz' }, this.ppl.el, this.chart.el)));
      },
      beat(b, live) {
        if (b === 0) {
          reveal(this.parts, 200, live ? 100 : 0);
          later(live ? 500 : 0, () => this.ppl.el.classList.add('on'));
          if (this.q.expected) this.chart.cols.forEach((c, i) => { c.ghost.style.height = this.q.expected[i] + '%'; later(live ? 300 + i * 120 : 0, () => c.ghost.classList.add('on')); const em = h('em', null, this.q.expected[i] + '% expected'); c.ghost.replaceChildren(em); });
        } else if (b === 1) {
          const shown = this.chart.cols.map(() => 0);
          this.chart.cols.forEach(c => { c.num.textContent = '0'; c.sub.textContent = 'of ' + this.rows.length; });
          this.picks.forEach((bi, i) => later(live ? 650 + i * 330 : 0, () => {
            if (bi < 0) return;
            shown[bi]++; this.chart.cols[bi].num.textContent = String(shown[bi]);
          }));
        } else {
          this.chart.cols.forEach((c, i) => c.col.classList.toggle('win', i === this.win));
          this.parts[2].classList.add('st-gone');
          fill(this.verdict, this.say());
          this.verdict.classList.add('on');
          if (live) { const c = center(this.chart.el); Field.pulse(c.x, c.y, 6); }
        }
      },
      form(b) {
        const st = stack(this.chart.cols.map(c => c.slot), this.picks, this.rows.length);
        if (b === 0) {
          return this.ppl.items.flatMap((p, i) => disc(p.d, st.per, st.step).map(pt => ({ x: pt.x, y: pt.y, c: 'text', a: .95, s: st.step * .55, d: i * 60 })));
        }
        return st.groups.flatMap((g, i) => {
          const hot = b === 2 && this.picks[i] === this.win;
          const pts = g.length ? g : disc(this.ppl.items[i].d, st.per, st.step);
          return pts.map((pt, j) => ({ x: pt.x, y: pt.y, c: b === 2 ? (hot ? 'ink' : 'muted') : 'text', a: b === 2 && !hot ? .7 : .95, s: st.step * .58, d: b === 1 ? 650 + i * 330 + (j % st.cols) * 4 : 0 }));
        });
      }
    };
  }

  S.ask = waveScene('Asks', W1, () => {
    const G = gapQ();
    return { label: G.label, text: G.q.text, list: G.list, expected: G.expected };
  }, 'Round one: ten synthetic respondents, asked through Flashpoint', 'Fictional student personas: a cheap pre-test before asking real people. Hover one to read what it said.');
  S.ask.say = function () {
    const g = (A.gaps || [])[0] || {}, et = g.expected_top || {}, ht = g.heard_top || {};
    const etIdx = this.list.findIndex(o => o[0] === et.code), heardEt = etIdx >= 0 ? this.counts[etIdx] : 0;
    return [h('p', { class: 'st-display' }, 'Off by ' + Math.round(g.gap || 0) + ' points.'),
      h('p', { class: 'st-p' }, 'It guessed ' + (et.pct || 0) + '% would say “' + (et.option || '') + '”. ' + heardEt + ' of ' + this.rows.length + ' did. Most common: “' + (ht.option || '') + '”.')];
  };
  S.ask.log = b => b === 0 ? events(['wave_1']).slice(0, 4) : b === 1 ? events(['wave_1']).slice(4) : events(['surprise'], 2);

  S.digs = waveScene('Digs in', W2, w => {
    const q = (w.questionnaire.questions || []).find(x => x.type !== 'open') || {};
    return { label: q.label, text: q.text, list: opts(q) };
  }, 'Round two: it called the same ten back', 'The answer options were written from their own words in round one.');
  S.digs.say = function () {
    const n = this.counts[this.win] || 0;
    return [h('p', { class: 'st-display' }, n + ' of ' + this.rows.length + '.'),
      h('p', { class: 'st-p' }, 'picked “' + ((this.list[this.win] || [])[1] || '') + '”')];
  };
  S.digs.log = b => b === 0 ? events(['wave_2']).slice(0, 4) : events(['wave_2']).slice(4);

  function quoteFig(q, real) {
    const check = h('p', { class: 'st-check' }, 'checked against answer ' + shortId(q.response_id), h('i'), h('b', null, 'exact match'));
    return { check, el: h('figure', { class: 'st-quote rv' + (real ? ' real' : '') }, h('blockquote', null, '“' + excerpt(q.text, 230) + '”'),
      h('figcaption', { class: 'st-small' }, real ? (A.rehearsal ? 'Simulated room answer (rehearsal)' : 'Real answer, from this room') : (A.rehearsal ? 'Simulated respondent' : 'Synthetic respondent, Flashpoint pre-test')), check) };
  }

  S.draft = {
    name: 'Drafts', beats: 2,
    build() {
      const d = A.draft || {};
      this.head = h('h2', { class: 'st-h2' }, '');
      this.quotes = (d.quotes || []).slice(0, 2).map(q => quoteFig(q, false));
      this.parts = [h('p', { class: 'st-p rv' }, d.dek || ''),
        h('p', { class: 'st-small rv' }, 'Written from the synthetic pre-test, and the story says so.' + (d.quotes_dropped ? ' ' + d.quotes_dropped + ' quote' + (d.quotes_dropped > 1 ? 's' : '') + ' dropped: no exact match.' : ''))];
      return h('section', { class: 'st-scene' }, h('div', { class: 'st-draft' },
        h('div', { class: 'st-draft-head' }, h('p', { class: 'st-small' }, 'The draft'), this.head, this.parts),
        h('div', { class: 'st-quotes' }, this.quotes.map(q => q.el))));
    },
    beat(b, live) {
      const d = A.draft || {};
      if (b === 0) {
        if (live) typewrite(this.head, d.headline || '', 38); else this.head.textContent = d.headline || '';
        reveal(this.parts, 260, live ? Math.min(3200, (d.headline || '').length * 26) : 0);
      } else {
        if (!this.head.textContent) this.head.textContent = d.headline || '';
        this.quotes.forEach((q, i) => later(live ? i * 700 : 0, () => { q.el.classList.add('on'); later(live ? 500 : 0, () => q.check.classList.add('on')); }));
      }
    },
    form() { return []; },
    log: () => events(['draft'], 2)
  };

  function roomQ() {
    const room = A.room || {}, q = room.questionnaire && room.questionnaire.questions[0];
    return q || null;
  }

  S.room = {
    name: 'The room', beats: 1,
    build() {
      const room = A.room || {}, q = roomQ(), url = room.public_url && /^https:\/\/flashpointopinions\.com\//.test(room.public_url) ? room.public_url : null;
      this.url = url;
      this.qr = h('div', { class: 'st-qr slot' });
      this.parts = [h('h2', { class: 'st-display rv' }, 'Your turn.'),
        h('p', { class: 'st-h3 rv' }, url ? 'You’re the last round of reporting. Three questions, about 40 seconds, anonymous.' : 'The room survey isn’t published yet.'),
        url && q ? h('div', { class: 'rv' }, h('p', { class: 'st-small' }, 'The question it most wants answered'), h('p', { class: 'st-p' }, q.text)) : null,
        url ? h('p', { class: 'st-url rv' }, url.replace('https://', '')) : h('a', { class: 'st-btn rv', href: '/legwork/' + ID }, 'Open the assignment to publish it')].filter(Boolean);
      return h('section', { class: 'st-scene' }, h('div', { class: 'st-room' }, h('div', { class: 'st-room-text' }, this.parts), url ? this.qr : null));
    },
    beat(b, live) {
      reveal(this.parts, 220, live ? 100 : 0);
      if (!this.url) return;
      const mark = window.QR ? window.QR.svg(this.url) : '';
      const holder = new DOMParser().parseFromString(mark, 'image/svg+xml').documentElement;
      if (holder && holder.nodeName === 'svg') this.qr.append(document.importNode(holder, true));
      later(live ? 2300 : 0, () => this.qr.classList.add('crisp'));
    },
    form() {
      if (!this.url || !window.QR) return [];
      const m = window.QR.encode(this.url), r = box(this.qr), pad = r.width * .07, cell = (r.width - pad * 2) / m.size;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2, out = [];
      for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.dark[y][x]) {
        const px = r.left + pad + (x + .5) * cell, py = r.top + pad + (y + .5) * cell;
        out.push({ x: px, y: py, c: 'ink', s: cell * .92, d: Math.hypot(px - cx, py - cy) * 1.6 + rand() * 120, k: .07 });
      }
      return out;
    },
    log: () => events(['room'], 3)
  };

  /* The room's answers against the synthetic pre-test, for the room's first question. */
  function compareR1() {
    const room = A.room || {}, cmp = (room.comparison || []).find(c => c.label === 'R1');
    if (!cmp) return null;
    const list = opts({ options: cmp.options }).filter(([, t]) => !NOT_STUDENT.test(t));
    const q = roomQ(), qlist = opts(q);
    const realPicks = (room.rows || []).map(r => { const c = codeOf((r.answers || {}).R1, qlist); const i = list.findIndex(o => o[0] === c); return i; });
    const syn = cmp.synthetic || {}, synCounts = list.map(([k]) => Number((syn.counts || {})[k] || 0));
    const synPicks = []; synCounts.forEach((n, i) => { for (let j = 0; j < n; j++) synPicks.push(i); });
    return { cmp, list, realPicks: realPicks.filter(i => i >= 0), nNot: realPicks.filter(i => i < 0).length, synPicks, real: cmp.real || {} };
  }

  S.file = {
    name: 'Files', beats: 3,
    build() {
      this.left = h('div', { class: 'st-file-text' });
      this.right = h('div', { class: 'st-q-viz' });
      this.C = compareR1();
      if (this.C) {
        this.chart = chart(this.C.list, { pair: true });
        this.right.append(h('div', { class: 'st-legend' }, h('span', null, this.C.synPicks.length + ' synthetic'), h('span', { class: 'people' }, this.C.realPicks.length + (A.rehearsal ? ' simulated room answers' : ' real people'))), this.chart.el);
      }
      return h('section', { class: 'st-scene' }, h('div', { class: 'st-file' }, this.left, this.right));
    },
    beat(b, live) {
      const f = A.filed;
      if (b === 0) {
        this.right.classList.add('rv');
        const room = A.room || {};
        const spent = money((A.spent || {}).room) + ' of ' + money((A.limits || {}).room);
        this.btn = h('button', { class: 'st-btn', type: 'button', onclick: fileStory }, f ? 'Read the room again and refile' : 'File the story');
        fill(this.left, [
          h('h2', { class: 'st-display rv' }, f ? 'Filed.' : 'File it.'),
          h('p', { class: 'st-h3 rv' }, f ? 'Filed at ' + time(f.written_at) + ' from ' + f.n_real + ' answers in the room.' : 'Legwork reads every answer from the room, checks them against the pre-test and rewrites the story.'),
          this.err = h('p', { class: 'st-p st-error', hidden: true }),
          h('div', { class: 'st-actions rv' }, this.btn, f ? h('button', { class: 'st-btn st-btn-quiet', type: 'button', onclick: () => go(cur.si, 1) }, 'Show the story') : null),
          h('p', { class: 'st-small rv' }, A.rehearsal ? 'Rehearsal: room answers are simulated, nothing is paid.' : 'One paid Flashpoint read, about $0.50. Spent on real people so far: ' + spent + '.')]);
        reveal($$('.rv', this.left), 160, live ? 100 : 0);
        if (!room.public_url) { this.btn.disabled = true; this.showErr('Publish the room survey first, on the assignment page.'); }
      } else if (b === 1) {
        if (!f || !this.C) { fill(this.left, h('h2', { class: 'st-h2' }, 'Not filed yet.'), h('p', { class: 'st-p' }, 'Go back one step and file the story.')); return; }
        this.right.classList.add('on');
        const n = this.C.realPicks.length;
        fill(this.left,
          h('p', { class: 'st-small rv' }, 'What changed when real people answered'),
          h('h2', { class: 'st-display rv' }, f.n_real + (A.rehearsal ? ' answers.' : ' real answers.')),
          h('p', { class: 'st-p rv' }, sentences(f.what_changed, 2)),
          this.C.nNot ? h('p', { class: 'st-small rv' }, this.C.nNot + ' who said they aren’t students here are counted apart.') : null,
          h('p', { class: 'st-small rv' }, (this.C.cmp.text || '')));
        reveal($$('.rv', this.left), 200, live ? 400 : 0);
        const shown = this.chart.cols.map(() => 0);
        this.chart.cols.forEach(c => { c.num.className = 'people'; c.num.textContent = '0'; c.sub.textContent = 'of ' + n; });
        this.C.realPicks.forEach((bi, i) => later(live ? 900 + i * 140 : 0, () => { shown[bi]++; this.chart.cols[bi].num.textContent = String(shown[bi]); }));
        if (live) later(900 + n * 140 + 400, () => Field.tint(Math.min(.55, n / (n + 10))));
        else Field.tint(Math.min(.55, n / (n + 10)));
      } else {
        if (!f) return;
        const q = (f.quotes || []).find(x => x.source === 'real' || x.wave === 3) || (f.quotes || [])[0];
        const fig = q ? quoteFig(q, true) : null;
        this.head = h('h2', { class: 'st-h2' }, '');
        fill(this.left, h('p', { class: 'st-small' }, 'Filed'), this.head, h('p', { class: 'st-p rv' }, f.dek || ''), fig ? fig.el : null);
        if (live) scramble(this.head, f.headline || '', 1100); else this.head.textContent = f.headline || '';
        reveal($$('.rv', this.left), 400, live ? 900 : 0);
        if (fig) later(live ? 1900 : 0, () => fig.check.classList.add('on'));
      }
    },
    form(b) {
      if (b === 0 || !A.filed || !this.C) return [];
      const synSlots = this.chart.cols.map(c => c.pair[0]), realSlots = this.chart.cols.map(c => c.pair[1]);
      const syn = stack(synSlots, this.C.synPicks, this.C.synPicks.length);
      const real = stack(realSlots, this.C.realPicks, Math.max(1, this.C.realPicks.length));
      const out = syn.groups.flatMap(g => g.map(pt => ({ x: pt.x, y: pt.y, c: 'muted', a: .8, s: syn.step * .55, d: 0 })));
      real.groups.forEach((g, i) => {
        const from = { x: rand() * Field.W, y: Field.H + 30 };
        g.forEach((pt, j) => out.push({ x: pt.x, y: pt.y, c: 'people', a: 1, s: real.step * .6, d: (b === 1 ? 900 + i * 140 : 0) + (j % 7) * 6, from: b === 1 ? { x: from.x + (rand() - .5) * 60, y: from.y + rand() * 40 } : null, k: .05 }));
      });
      return out;
    },
    showErr(msg) { if (this.err) { this.err.textContent = msg; this.err.hidden = false; } },
    log: b => b === 0 ? events(['room', 'filed'], 3) : events(['filed'], 2)
  };

  S.next = {
    name: 'Next', beats: 1,
    build() {
      const f = A.filed || A.draft || {};
      this.word = h('div', { class: 'st-word slot' });
      this.parts = [h('p', { class: 'st-small rv' }, 'It already knows what it wants to ask next'), h('p', { class: 'st-h3 rv' }, '“' + (f.next_question || '') + '”')];
      return h('section', { class: 'st-scene st-title' }, this.word, this.parts);
    },
    beat(b, live) { reveal(this.parts, 300, live ? 900 : 0); },
    form() {
      const t = textDots(this.word, 'Legwork'), n = ((A.room || {}).rows || []).length, share = A.filed ? Math.min(.5, n / (n + 10)) : 0;
      return t.pts.map((p, i) => ({ x: p.x, y: p.y, c: scatter(i) < share ? 'people' : 'ink', s: t.step * .58, d: rand() * 700 }));
    },
    log: () => []
  };

  const ORDER = ['title', 'reads', 'pick', 'guess', 'ask', 'digs', 'draft', 'room', 'file', 'next'];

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
    if (busy) return;
    const sc = S.file, room = A.room || {};
    if (!room.public_url) return sc.showErr('Publish the room survey first, on the assignment page.');
    if (!A.rehearsal) {
      const ok = await approve('One paid Flashpoint read of the room survey, about $0.50, then Legwork rewrites the story from the real answers. Spent on real people so far: ' +
        money((A.spent || {}).room) + ' of ' + money((A.limits || {}).room) + '.');
      if (!ok) return;
    }
    busy = true;
    const before = A.filed && A.filed.written_at, seen = (A.events || []).length;
    sc.btn.disabled = true; sc.btn.textContent = 'Reading the room…';
    const c = center(sc.right.querySelector('.st-chart') || sc.left);
    Field.spin(c.x, c.y, Math.min(innerWidth, innerHeight) * .16, 900);
    try {
      await api('/api/legwork/' + ID + '/room', { approve: true, step: 'file', params: {} });
    } catch (e) { busy = false; sc.btn.disabled = false; sc.btn.textContent = 'File the story'; Field.set([]); return sc.showErr(e.message); }
    let shown = seen;
    for (let i = 0; i < 400; i++) {
      await sleep(1300);
      let a;
      try { a = await api('/api/legwork/' + ID); } catch (e) { continue; }
      A = a;
      (a.events || []).slice(shown).forEach(e => Log.add(e)); shown = (a.events || []).length;
      if (a.busy || a.status === 'running' || a.status === 'queued') continue;
      break;
    }
    busy = false;
    if (A.filed && A.filed.written_at !== before) {
      const cs = ORDER.indexOf('file');
      mounted.si = -1;            // rebuild the scene with the new answers
      go(cs, 1);
    } else {
      sc.btn.disabled = false; sc.btn.textContent = 'File the story'; Field.set([]);
      sc.showErr(A.error || 'The story was not filed. Check the assignment page.');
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
    mounted.si = si; mounted.el = el;
  }
  async function go(si, bi, quiet) {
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
    if (!quiet) Log.play(sc.log ? sc.log(bi) : []);
    await twoFrames();
    if (cur.si !== si || cur.bi !== bi) return;
    Field.set(sc.form(bi), { keepColor: si >= ORDER.indexOf('file') && !!A.filed });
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
      type: 'button', class: (i < cur.si ? 'seen' : '') + (i === cur.si ? ' cur' : '') + (k === 'file' && A.filed ? ' live' : ''),
      'aria-current': i === cur.si ? 'step' : null, onclick: () => go(i, 0)
    }, h('i'), h('span', null, S[k].name))));
  }

  /* ---------------- chrome: clock, mode, keys, theme ---------------- */
  function clock() { $('#clock').textContent = new Date().toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', second: '2-digit' }) + ' ET'; }
  function mode() {
    const el = $('#mode');
    if (A.rehearsal) { el.replaceChildren('Rehearsal: answers are simulated, nothing is paid'); return; }
    const s = A.spent || {};
    el.replaceChildren(money((s.report || 0) + (s.room || 0)) + ' spent on Flashpoint', A.filed ? h('b', null, '  ·  filed from real answers') : '');
  }
  function theme(x, y) {
    const nextTheme = root.dataset.theme === 'light' ? 'dark' : 'light';
    const apply = () => { root.dataset.theme = nextTheme; try { localStorage.setItem('lw-stage-theme', nextTheme); } catch (e) { /* private mode */ } Field.colors(); };
    if (!document.startViewTransition || reduce) return apply();
    root.style.setProperty('--vx', x + 'px'); root.style.setProperty('--vy', y + 'px');
    root.style.setProperty('--vr', Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 'px');
    document.startViewTransition(apply);
  }
  let px = innerWidth / 2, py = innerHeight / 2, touched = false;
  addEventListener('pointermove', e => { px = e.clientX; py = e.clientY; }, { passive: true });
  addEventListener('keydown', e => {
    if ($('#approve').open || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (['ArrowRight', 'PageDown', ' ', 'Enter'].indexOf(k) >= 0) {
      if (k === 'Enter' && e.target.closest && e.target.closest('button, a')) return;
      e.preventDefault(); next();
    } else if (['ArrowLeft', 'PageUp', 'Backspace'].indexOf(k) >= 0) { e.preventDefault(); prev(); }
    else if (k === 'Home') go(0, 0);
    else if (k === 'End') go(ORDER.length - 1, 0);
    else if (/^[0-9]$/.test(k)) go(k === '0' ? 9 : Number(k) - 1, 0);
    else if (k === 'f' || k === 'F') { if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen && root.requestFullscreen().catch(() => {}); }
    else if (k === 't' || k === 'T') theme(px, py);
    else return;
    if (!touched) { touched = true; $('#keys').classList.add('gone'); }
  });
  let swipeX = null;
  addEventListener('touchstart', e => { swipeX = e.touches[0].clientX; }, { passive: true });
  addEventListener('touchend', e => { if (swipeX == null) return; const dx = e.changedTouches[0].clientX - swipeX; if (Math.abs(dx) > 60) (dx < 0 ? next : prev)(); swipeX = null; });
  let rt = 0;
  addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => { Field.size(); const sc = S[ORDER[cur.si]]; if (sc && mounted.si === cur.si) Field.retarget(sc.form(cur.bi)); }, 160);
  });

  /* ---------------- start ---------------- */
  async function start() {
    try { const saved = localStorage.getItem('lw-stage-theme'); if (saved) root.dataset.theme = saved; } catch (e) { /* private mode */ }
    Field.init();
    clock(); setInterval(clock, 1000);
    try { A = await api('/api/legwork/' + ID); } catch (e) {
      stageEl.append(h('section', { class: 'st-scene st-title' }, h('h1', { class: 'st-h2' }, 'This assignment could not be loaded.'), h('p', { class: 'st-p' }, e.message), h('a', { class: 'st-btn', href: '/' }, 'Back to Legwork')));
      return;
    }
    if (!A.draft) {
      stageEl.append(h('section', { class: 'st-scene st-title' }, h('h1', { class: 'st-h2' }, 'This assignment is still reporting.'), h('p', { class: 'st-p' }, 'The stage opens once the draft is written.'), h('a', { class: 'st-btn', href: '/legwork/' + ID }, 'Open the assignment')));
      return;
    }
    document.title = 'Legwork — ' + ((A.pick && A.pick.candidates && A.pick.candidates[A.pick.chosen || 0] || {}).headline || 'on assignment');
    mode();
    if (A.filed) Field.tint(Math.min(.5, ((A.room || {}).rows || []).length / (((A.room || {}).rows || []).length + 10)));
    try { await document.fonts.load('600 80px Geist'); } catch (e) { /* fall back to the system face */ }
    const m = /^#(\d+)(?:\.(\d+))?$/.exec(location.hash);
    go(m ? Number(m[1]) : 0, m && m[2] ? Number(m[2]) : 0);
    setInterval(() => { if (!busy) mode(); }, 5000);
  }
  start();
})();
