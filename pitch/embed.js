(function(){
var C = CFG, cv = document.getElementById('c'), x = cv.getContext('2d');
var W, H, S, P = [], N = C.n || 1500, T0 = performance.now();
var RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
var COL = {ink:'#EDEDEC', text:'#BDBDBA', muted:'#6E6E6B', people:'#5B9BFF'};
function R(){ return Math.random(); }
function hash(i){ return ((i * 2654435761) >>> 0) % 1000 / 1000; }
function size(){
  var d = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight; S = W / 1920;
  cv.width = Math.round(W * d); cv.height = Math.round(H * d);
  x.setTransform(d, 0, 0, d, 0, 0);
}
size();
addEventListener('resize', size);
for (var i = 0; i < N; i++) P.push({x:R()*1920, y:R()*1080, vx:0, vy:0, tx:0, ty:0,
  ax:R()*1920, ay:R()*1080, ph:R()*7, a:0, ta:.13 + R()*.12, s:1.6, ts:1.4 + R()*1.4,
  c:'muted', on:false, go:0, k:.012});

// a word drawn in dots
function word(str, b){
  var o = document.createElement('canvas'); o.width = b.w; o.height = b.h;
  var g = o.getContext('2d'), f = 'px "Helvetica Neue", Helvetica, Arial, sans-serif';
  g.font = '700 100' + f;
  var z = Math.min(b.h * .92, 100 * (b.w - 8) / g.measureText(str).width);
  g.font = '700 ' + z + f; g.textBaseline = 'middle'; g.fillText(str, 0, b.h * .54);
  var d = g.getImageData(0, 0, b.w, b.h).data, st = Math.max(4, z / 40), pts = [];
  for (var t = 0; t < 8; t++){
    pts = [];
    for (var yy = 0; yy < b.h; yy += st) for (var xx = 0; xx < b.w; xx += st)
      if (d[((yy | 0) * b.w + (xx | 0)) * 4 + 3] > 128) pts.push([b.x + xx, b.y + yy]);
    if (pts.length < N * .8) break;
    st *= 1.1;
  }
  return {p:pts, st:st};
}
if (C.mode == 'word'){
  var w = word(C.text, C.box);
  w.p.forEach(function(q, i){
    var p = P[i]; p.on = true; p.tx = q[0]; p.ty = q[1]; p.ta = 1; p.ts = w.st * .6; p.c = 'ink'; p.k = .05;
    p.go = T0 + 250 + (q[0] - C.box.x) / C.box.w * 1000 + R() * 300;
  });
}

// sunflower disc: one person
function disc(cx, cy, n, s){
  var a = [];
  for (var i = 0; i < n; i++){ var r = s * .56 * Math.sqrt(i + .5), t = i * 2.39996; a.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]); }
  return a;
}

// bars: ten people fly into the bar of the answer they gave, against a dashed guess
var DD = [], SL = [];
if (C.mode == 'bars'){
  var b = C, cnt = [0, 0, 0, 0];
  for (var r = 0; r < 10; r++){
    var A = b.ans[r], bx = b.bars[A], st = b.step, cols = Math.floor(bx.w / st), rows = Math.round(bx.h / 10 / st), sl = [];
    DD.push(disc(b.dx + r * b.dgap, b.dy, b.per, st));
    for (var k = 0; k < b.per; k++){
      var col = k % cols, row = Math.floor(k / cols);
      sl.push([bx.x + (bx.w - cols * st) / 2 + st / 2 + col * st, bx.y + bx.h - st / 2 - (cnt[A] * rows + row) * st]);
    }
    cnt[A]++; SL.push(sl);
  }
}
function bars(now){
  var b = C, t = RM ? b.loop * .6 : ((now - T0) / 1000) % b.loop, back = b.loop - 1.1;
  for (var r = 0; r < 10; r++){
    var there = t > b.fly + r * .3 && t < back;
    for (var k = 0; k < b.per; k++){
      var p = P[r * b.per + k], q = there ? SL[r][k] : DD[r][k];
      p.on = true; p.k = .05; p.tx = q[0]; p.ty = q[1];
      p.ta = t < back ? .95 : 0; p.ts = b.step * .62; p.c = there ? 'ink' : 'text';
    }
  }
  x.save(); x.setLineDash([7 * S, 7 * S]); x.strokeStyle = COL.text; x.lineWidth = 2 * S; x.globalAlpha = .75;
  b.guess.forEach(function(g, i){ var bx = b.bars[i], h = bx.h * g; x.strokeRect(bx.x * S, (bx.y + bx.h - h) * S, bx.w * S, h * S); });
  x.restore();
}

// pipe: a stream of dots runs through the steps; past the asking step they turn blue
var TR = [];
if (C.mode == 'pipe') for (var j = 0; j < C.k; j++) TR.push({u:R(), v:.00005 + R() * .00007, l:R() * 2 - 1, i:j});
function pipe(now, dt){
  var b = C, span = b.x1 - b.x0;
  TR.forEach(function(q){
    if (!RM) q.u += q.v * dt;
    if (q.u > 1){ q.u = 0; q.l = R() * 2 - 1; }
    var px = b.x0 + q.u * span, m = 1;
    b.nodes.forEach(function(n){ m = Math.min(m, Math.abs(px - n) / (span / 9)); });
    var sp = b.spread * (.1 + .9 * m * m), p = P[q.i];
    p.on = true; p.k = .25; p.tx = px; p.ty = b.y + q.l * sp + Math.sin(now * .002 + q.i) * 2; p.ts = 2.4;
    p.ta = Math.min(1, q.u * 14, (1 - q.u) * 14) * .95;
    p.c = px > b.nodes[b.blueAt] + 18 ? 'people' : 'text';
    if (q.u < .004){ p.x = p.tx; p.y = p.ty; }
  });
  x.fillStyle = COL.ink;
  b.nodes.forEach(function(n, i){ x.fillStyle = i > b.blueAt ? COL.people : COL.ink; x.fillRect((n - 5) * S, (b.y - 5) * S, 10 * S, 10 * S); });
}

// field: drifting dots slowly turn blue, as real answers arrive
function field(now){
  var s = C.blue * Math.min(1, RM ? 1 : (now - T0) / C.ramp);
  for (var i = 0; i < N; i++){ var p = P[i], blue = hash(i) < s; p.c = blue ? 'people' : 'muted'; p.ta = blue ? .85 : .26; p.ts = blue ? 3.6 : 2.2; }
}

var last = performance.now();
function tick(now){
  requestAnimationFrame(tick);
  var dt = Math.min(50, now - last); last = now;
  x.clearRect(0, 0, W, H);
  if (C.mode == 'pipe') pipe(now, dt);
  if (C.mode == 'bars') bars(now);
  if (C.mode == 'field') field(now);
  var wx = 1920 * (((now - T0) % 7000) / 7000 * 1.4 - .2), amp = RM ? 0 : 1;
  for (var i = 0; i < N; i++){
    var p = P[i], tx, ty, dm;
    if (p.on){
      tx = p.tx; ty = p.ty; dm = .8;
      if (C.mode == 'word' && !RM){ var dw = Math.abs(p.tx - wx); if (dw < 70) ty -= (1 - dw / 70) * 7; }
    } else {
      tx = p.ax + Math.sin(now * .00021 + p.ph) * 46 * amp; ty = p.ay + Math.cos(now * .00017 + p.ph * 1.7) * 38 * amp; dm = .9;
    }
    if (now >= p.go){ p.vx += (tx - p.x) * p.k; p.vy += (ty - p.y) * p.k; p.a += (p.ta - p.a) * .07; p.s += (p.ts - p.s) * .08; }
    p.vx *= dm; p.vy *= dm; p.x += p.vx; p.y += p.vy;
    if (p.a < .01) continue;
    x.globalAlpha = p.a; x.fillStyle = COL[p.c];
    var sz = p.s * S; x.fillRect(p.x * S - sz / 2, p.y * S - sz / 2, sz, sz);
  }
  x.globalAlpha = 1;
}
requestAnimationFrame(tick);
})();
