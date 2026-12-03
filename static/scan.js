/* Legwork on a phone. The page a person lands on after scanning the room's QR code.
   A field of dots reacts to touch. Ten gray clusters are the simulated students that tested the questions;
   the dashed one is you. Tapping the button turns your cluster blue and opens the survey. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ID = location.pathname.split('/').filter(Boolean)[1];
  const rand = Math.random;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const SURVEY = /^https:\/\/flashpointopinions\.com\//;

  /* ---------------- the field ----------------
     Dots live in page coordinates, so they scroll with the text; the canvas is only as big as the screen. */
  const c = $('#field'), ctx = c.getContext('2d');
  const pal = { ink: '#EDEDEC', text: '#BDBDBA', muted: '#7C7C79', people: '#5B9BFF' };
  const P = [];
  let W = 0, H = 0, D = 0, dpr = 1, mx = -1e4, my = -1e4, tx0 = 0, ty0 = 0, rings = [];
  function size() {
    const oldW = W, oldD = D;
    dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
    D = Math.max(document.documentElement.scrollHeight, H);
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    c.style.width = W + 'px'; c.style.height = H + 'px';
    if (oldW) P.forEach(p => { p.ax *= W / oldW; p.ay *= D / oldD; });   // stretch the loose dots, don't reshuffle them
  }
  const dot = () => ({ x: rand() * W, y: rand() * D, vx: 0, vy: 0, tx: 0, ty: 0, ax: rand() * W, ay: rand() * D,
    a: 0, ta: .2, s: 1.4, ts: 1 + rand(), c: 'muted', amb: true, ph: rand() * 6.283, k: .012, go: 0, dim: .5 + rand() * .7 });
  const loose = () => Math.round(clamp(W * D / 300, 500, 1400));
  function grow(n) { while (P.length < n) P.push(dot()); }
  size();
  grow(loose());
  function set(targets) {
    grow(targets.length + loose());
    const now = performance.now();
    P.forEach((p, i) => {
      const t = targets[i];
      if (t) {
        p.amb = false; p.tx = t.x; p.ty = t.y; p.c = t.c || 'ink'; p.ta = t.a == null ? 1 : t.a; p.ts = t.s || 1.6; p.k = t.k || .06;
        p.go = now + (reduce ? 0 : t.d || 0);
        if (t.from && !reduce) { p.x = t.from.x; p.y = t.from.y; p.vx = p.vy = 0; p.a = 0; }
      } else if (!p.amb) { p.amb = true; p.ta = .2 * p.dim; p.ts = 1 + rand(); p.k = .012; p.c = 'muted'; }
    });
  }
  function ring(x, y, power) { if (!reduce) rings.push({ x, y, t0: performance.now(), power: power || 6, id: Math.random() }); }
  function tick(now) {
    requestAnimationFrame(tick);
    const sy = scrollY, top = sy - 8, bottom = sy + H + 8;
    ctx.setTransform(dpr, 0, 0, dpr, 0, -sy * dpr);
    ctx.clearRect(0, sy, W, H);
    rings = rings.filter(r => now - r.t0 < 900);
    rings.forEach(r => { r.front = 8 + (now - r.t0) * .9; });
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      let tx, ty, damp;
      if (p.amb) { tx = p.ax + Math.sin(now * .00021 + p.ph) * 34 + tx0; ty = p.ay + Math.cos(now * .00017 + p.ph * 1.7) * 30 + ty0; damp = .9; }
      else { tx = p.tx; ty = p.ty; damp = .78; }
      if (now >= p.go) { p.vx += (tx - p.x) * p.k; p.vy += (ty - p.y) * p.k; p.a += (p.ta - p.a) * .07; p.s += (p.ts - p.s) * .08; }
      const dx = p.x - mx, dy = p.y - my, d2 = dx * dx + dy * dy;
      if (d2 < 6400) { const d = Math.sqrt(d2) || 1, f = (1 - d / 80) * (p.amb ? 1.4 : 3); p.vx += dx / d * f; p.vy += dy / d * f; }
      for (let j = 0; j < rings.length; j++) {
        const r = rings[j]; if (p.rk === r.id) continue;
        const rx = p.x - r.x, ry = p.y - r.y, rd = Math.hypot(rx, ry) || 1;
        if (Math.abs(rd - r.front) < 12) { p.rk = r.id; const f = r.power * Math.max(0, 1 - r.front / 700); p.vx += rx / rd * f; p.vy += ry / rd * f; }
      }
      p.vx *= damp; p.vy *= damp; p.x += p.vx; p.y += p.vy;
      if (p.a < .012 || p.y < top || p.y > bottom) continue;
      ctx.globalAlpha = p.a; ctx.fillStyle = pal[p.c] || pal.ink;
      ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
    }
    rings.forEach(r => { const k = (now - r.t0) / 900; ctx.globalAlpha = .4 * (1 - k) * (1 - k); ctx.strokeStyle = pal.ink; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(r.x, r.y, r.front, 0, 6.2832); ctx.stroke(); });
    ctx.globalAlpha = 1;
  }

  /* Touch pushes the dots aside; a tap sends a ring through them. Tilting the phone slides the loose dots. */
  const touch = e => { const t = e.touches ? e.touches[0] : e; if (t) { mx = t.clientX + scrollX; my = t.clientY + scrollY; } };
  addEventListener('pointermove', touch, { passive: true });
  addEventListener('pointerdown', e => { touch(e); if (!e.target.closest('a, button')) ring(e.clientX + scrollX, e.clientY + scrollY, 6); }, { passive: true });
  addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') mx = my = -1e4; }, { passive: true });
  addEventListener('pointercancel', () => { mx = my = -1e4; }, { passive: true });
  addEventListener('deviceorientation', e => {
    if (e.gamma == null || reduce) return;
    tx0 = clamp(e.gamma, -30, 30) * 2.2; ty0 = clamp((e.beta || 0) - 40, -30, 30) * 2.2;
  }, { passive: true });

  /* ---------------- shapes ---------------- */
  /* Where an element sits on the page once laid out: offsets ignore the slide-in transform, so dots land where the text ends up. */
  function box(el) {
    let x = 0, y = 0;
    for (let n = el; n; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    return { left: x, top: y, width: el.offsetWidth, height: el.offsetHeight };
  }
  function disc(el, n) {
    const r = box(el), cx = r.left + r.width / 2, cy = r.top + r.height / 2, s = Math.min(r.width, r.height) / 2 / Math.sqrt(n) * 1.7, out = [];
    for (let i = 0; i < n; i++) { const rr = s * .56 * Math.sqrt(i + .5), th = i * 2.39996; out.push({ x: cx + Math.cos(th) * rr, y: cy + Math.sin(th) * rr, s: s * .55 }); }
    return out;
  }
  function word(el, str) {
    const r = box(el), w = Math.round(r.width), hh = Math.round(r.height), off = document.createElement('canvas');
    off.width = w; off.height = hh;
    const o = off.getContext('2d'), fam = 'px Geist, ui-sans-serif, system-ui, sans-serif';
    o.font = '600 100' + fam;
    const sz = Math.min(hh * .9, 100 * (w - 2) / (o.measureText(str).width || 400));
    o.font = '600 ' + sz + fam; o.textBaseline = 'middle'; o.fillText(str, 0, hh * .55);
    const data = o.getImageData(0, 0, w, hh).data, st = Math.max(2.2, sz / 24), out = [];
    for (let y = 0; y < hh; y += st) for (let x = 0; x < w; x += st) if (data[((y | 0) * w + (x | 0)) * 4 + 3] > 128) out.push({ x: r.left + x, y: r.top + y, s: st * .62 });
    return out;
  }

  /* ---------------- the page ---------------- */
  let url = null, people = [], you = null, gone = false;
  const PER = 56;
  const STAY = new URLSearchParams(location.search).has('stay');   // for checking the animation without leaving
  const near = (p, r) => ({ x: p.x + (rand() - .5) * r, y: p.y + (rand() - .5) * r });
  function formation(extra, first) {
    const out = [], w = box($('#word'));
    word($('#word'), 'Legwork').forEach(p => out.push({ x: p.x, y: p.y, s: p.s, c: 'ink', d: (p.x - w.left) / w.width * 500, from: first && near(p, 40) }));
    people.forEach((el, i) => disc(el, PER).forEach(p => out.push({ x: p.x, y: p.y, s: p.s, c: 'text', a: .9, d: 400 + i * 70, from: first && near(p, 70) })));
    return out.concat(extra || []);
  }
  function lower(s) { s = String(s || ''); return s ? s[0].toLowerCase() + s.slice(1) : s; }
  function render(A) {
    const g = (A && A.gaps || [])[0] || {}, et = g.expected_top || {}, n = g.n || 10;
    const got = Number((g.counts || {})[et.code] || 0);
    const pick = A && A.pick && A.pick.candidates ? A.pick.candidates[A.pick.chosen || 0] || {} : {};
    if (pick.headline) $('#story').textContent = 'Legwork is an AI reporter. It is working a story, “' + pick.headline + '”, and it needs to hear from real students.';
    $('#guess').textContent = et.option
      ? 'Before asking anyone, it guessed ' + et.pct + '% of students would say “' + lower(et.option) + '”. When ' + n + ' simulated students tested its questions, ' + got + ' said that.'
      : 'Before asking anyone, it wrote down what it expects students to say.';
    const grid = $('#people');
    people = [];
    for (let i = 0; i < Math.min(n, 10); i++) { const el = document.createElement('div'); el.className = 'sc-person'; grid.append(el); people.push(el); }
    you = document.createElement('div'); you.className = 'sc-person sc-you';
    const lab = document.createElement('span'); lab.textContent = 'You'; you.append(lab); grid.append(you);
    const u = A && A.room && A.room.public_url;
    url = u && SURVEY.test(u) ? u : null;
    const btn = $('#go');
    if (url) { btn.href = url; btn.setAttribute('aria-disabled', 'false'); }
    else { btn.removeAttribute('href'); btn.textContent = 'The survey opens during the demo'; }
    if (A && A.rehearsal) $('#foot').textContent = 'Rehearsal: this survey link is simulated.';
    document.querySelectorAll('.rv').forEach((el, i) => setTimeout(() => el.classList.add('on'), reduce ? 0 : 200 + i * 160));
    requestAnimationFrame(() => requestAnimationFrame(() => { size(); set(formation(null, true)); }));
  }
  $('#go').addEventListener('click', e => {
    e.preventDefault();
    if (!url || gone) return;
    gone = true;
    const b = box(e.currentTarget), from = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    const mine = disc(you, PER).map((p, j) => ({ x: p.x, y: p.y, s: p.s * 1.1, c: 'people', d: j * 12, k: .07, from: { x: from.x + (rand() - .5) * b.width * .6, y: from.y } }));
    set(formation(mine).map(t => Object.assign({}, t, { d: t.c === 'people' ? t.d : 0 })));
    you.classList.add('filled');
    const yc = box(you);
    setTimeout(() => ring(yc.left + yc.width / 2, yc.top + yc.height / 2, 9), reduce ? 0 : 650);
    setTimeout(() => { if (!STAY) location.href = url; gone = false; }, reduce ? 0 : 1300);
  });
  addEventListener('pageshow', () => { gone = false; });
  /* Phone toolbars change the height while scrolling: only a new width (rotation) reshapes the dots. */
  let rt = 0, lastW = innerWidth;
  addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => { const wide = innerWidth !== lastW; lastW = innerWidth; size(); if (wide && people.length && !gone) set(formation()); }, 160);
  });

  async function load() {
    let A = null;
    const inline = $('#data').textContent.trim();
    if (inline) { try { A = JSON.parse(inline); } catch (e) { A = null; } }
    else if (ID) { try { const r = await fetch('/api/legwork/' + encodeURIComponent(ID)); if (r.ok) A = await r.json(); } catch (e) { A = null; } }
    try { await document.fonts.load('600 40px Geist'); } catch (e) { /* system face */ }
    render(A);
  }
  requestAnimationFrame(tick);
  load();
})();
