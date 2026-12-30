/* Quantum billiards page. */
(function () {
  'use strict';
  var C = window.BilliardCore, K = 200, SKIP = 10, NT = 5000;
  var P_R = 0.386, W_R = 0.531;
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('stage'), ctx = canvas.getContext('2d');
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var NOTES = {
    rect: 'Regular. The ball keeps the same few angles for ever.',
    circle: 'A quarter of a round table. Regular: every bounce hits the wall at the same angle.',
    stadium: 'A quarter of a stadium. Chaotic: the round ends make the ball’s path unpredictable.',
    sinai: 'One eighth of a square box with a round post in the middle. Chaotic.',
    full: 'Chaotic, but mirror-symmetric. Watch what that does to the verdict.',
    draw: 'Your own table. Draw it in the box below.',
    poly: 'Your own table.'
  };
  var NAMES = { rect: 'rectangle', circle: 'quarter circle', stadium: 'quarter stadium', sinai: 'Sinai table', full: 'full stadium', poly: 'your table' };

  var st = { key: 'stadium', T: null, res: null, view: 'ball', level: 1, mode: null, job: 0, poly: null, drawing: false, stroke: null };
  var worker = null, workerOK = true;

  // ---------- solving ----------
  function startWorker() {
    if (!workerOK) return null;
    try {
      var w = new Worker('lib/billiard-worker.js');
      w.onmessage = onMsg;
      w.onerror = function (e) { e.preventDefault(); workerOK = false; worker = null; solveSync(); };
      return w;
    } catch (e) { workerOK = false; return null; }
  }
  var syncS = null;
  function solveSync() {
    var id = st.job;
    setTimeout(function () {
      if (id !== st.job) return;
      try {
        syncS = C.solve(st.T, { K: K, nTarget: NT });
        onMsg({ data: { type: 'done', id: id, levels: syncS.levels, nConv: syncS.nConv, n: syncS.n, m: syncS.m, h: syncS.g.h,
          NX: syncS.g.NX, NY: syncS.g.NY, bound: syncS.bound, inertia: syncS.inertia, ms: syncS.ms } });
      } catch (e) { onMsg({ data: { type: 'error', id: id, msg: e.message } }); }
    }, 30);
  }
  function solve() {
    st.job++; st.res = null; st.mode = null;
    if (st.key === 'stadium' && !st.solvedOnce) {
      renderStats(SAVED.r, SAVED.n, SAVED.cnt, SAVED.total, SAVED.eps);
      showProgress(0, 'Showing the saved result while your device solves the quarter stadium again…');
    } else {
      showProgress(0, 'Solving the ' + NAMES[st.key] + '…');
      $('vtext').textContent = 'Solving…'; mini('Solving the ' + NAMES[st.key] + '…'); $('vsub').textContent = ''; $('needle').hidden = true;
      clearSvg($('hist')); clearSvg($('ladder'));
    }
    if (worker) worker.terminate();
    worker = startWorker();
    if (worker) worker.postMessage({ cmd: 'solve', id: st.job, key: st.key, poly: st.poly, K: K, nTarget: NT });
    else solveSync();
  }
  function onMsg(ev) {
    var m = ev.data;
    if (m.id !== st.job) return;
    if (m.type === 'progress') showProgress(m.frac, Math.round(m.frac * K) + ' of ' + K + ' levels pinned down…');
    else if (m.type === 'done') { st.res = m; st.solvedOnce = true; showResult(); }
    else if (m.type === 'mode') { st.mode = { k: m.k, data: m.data }; draw(); }
    else if (m.type === 'error') { showProgress(0, m.msg); $('vtext').textContent = m.msg; mini(m.msg); }
  }
  function requestMode() {
    if (!st.res) return;
    var k = st.level - 1;
    if (st.mode && st.mode.k === k) { draw(); return; }
    if (worker) worker.postMessage({ cmd: 'mode', id: st.job, k: k });
    else if (syncS) { st.mode = { k: k, data: C.density(syncS, k) }; draw(); }
  }
  function showProgress(f, text) {
    $('prog').classList.toggle('done', f >= 1);
    $('pbar').style.width = Math.round(f * 100) + '%';
    $('ptext').textContent = text;
  }

  // ---------- results ----------
  function showResult() {
    var R = st.res, lev = R.levels, nl = R.nConv;
    showProgress(1, nl + ' levels solved in ' + (R.ms / 1000).toFixed(1) + ' s on your device, on a grid of ' + R.n.toLocaleString('en') + ' points.');
    var lvl = $('lvl'); lvl.max = nl; if (st.level > nl) st.level = nl; lvl.value = st.level; $('lvlnum').textContent = st.level;
    $('lvlE').textContent = 'of ' + nl;
    if (nl < 60) { $('vtext').textContent = 'Too few levels converged to judge this table.'; mini('Too few levels to judge'); return; }
    var rr = C.ratio(lev, SKIP), u = C.unfold(lev, SKIP);
    renderStats(rr.r, rr.n, histCounts(u.s), u.s.length, u.eps);
    // checks
    var I = R.inertia;
    $('chkI').textContent = I ? (I.count === I.expected ? I.count + ' levels, the same as the solver found' : I.count + ' levels, but the solver found ' + I.expected + ': results may be off') : 'not run';
    $('chkR').textContent = R.bound < 1e-15 ? 'better than 1 part in 10¹⁵' : 'at least 1 part in ' + sup(Math.floor(-Math.log10(R.bound)));
    if (st.key === 'rect') {
      var ex = C.rectExact(55, 89, nl), e = 0;
      for (var i = 0; i < nl; i++) e = Math.max(e, Math.abs(lev[i] - ex[i]) / ex[i]);
      $('chkX').textContent = '1 part in ' + sup(Math.floor(-Math.log10(e || 1e-16))) + ' over all ' + nl + ' levels';
    } else if ($('chkX').textContent === '…') $('chkX').textContent = 'pick the Rectangle table to run this one';
    if (st.view === 'wave') requestMode();
  }
  function renderStats(r, n, cnt, total, eps) {
    var p = (r - P_R) / (W_R - P_R), say;
    if (p < 0.35) say = 'Levels ignore each other: this table looks <span class="pz2">regular</span>.';
    else if (p > 0.65) say = 'Levels push each other apart: this table looks <span class="wz2">chaotic</span>.';
    else say = 'In between: some levels repel, some do not.';
    $('vtext').innerHTML = say + ' <span class="r">⟨r⟩ = ' + r.toFixed(3) + '</span>';
    var word = p < 0.35 ? '<span class="pz2">Regular</span>' : p > 0.65 ? '<span class="wz2">Chaotic</span>' : 'In between';
    mini('Verdict: <b>' + word + '</b> <span class="r">⟨r⟩ = ' + r.toFixed(3) + '</span>', true);
    $('vsub').textContent = 'Regular tables give 0.386, chaotic ones 0.531. Measured from ' + n + ' gaps, so expect about ±0.02 of noise.';
    var nd = $('needle');
    if (nd.hidden) { nd.style.transition = 'none'; nd.hidden = false; void nd.offsetWidth; setTimeout(function () { nd.style.transition = ''; }, 50); }
    nd.style.left = (4 + 92 * Math.max(0, Math.min(1, (r - 0.33) / (0.59 - 0.33)))) + '%';
    drawHist(cnt, total); drawLadder(eps);
  }
  // The quarter stadium's result, as this solver computes it (it is deterministic), shown at once
  // while your device solves it again from scratch; the live numbers then replace these.
  var SAVED = { r: 0.5652, n: 188, total: 189, cnt: [2, 21, 23, 28, 28, 30, 22, 12, 12, 4, 3, 2, 2, 0, 0, 0, 0, 0],
    eps: [0, .30, 1.62, 2.83, 3.39, 4.93, 6.19, 6.83, 7.30, 8.44, 8.99, 10.27, 11.42, 11.82, 13.23, 14.86, 15.41,
      16.84, 17.74, 18.00, 19.60, 20.03, 20.47, 22.51, 22.70, 23.46, 25.44, 26.07, 27.23, 28.70, 28.94, 31.47, 31.76, 32.06,
      32.87, 34.02, 34.57, 35.88, 37.14, 38.15, 38.62, 39.70, 40.81, 42.11, 43.34, 44.77, 45.67, 46.82, 47.62, 48.30, 48.69] };
  function histCounts(s) {
    var cnt = new Array(18).fill(0);
    s.forEach(function (v) { var b = Math.floor(v / 0.2); if (b >= 0 && b < 18) cnt[b]++; });
    return cnt;
  }
  // the one-line verdict above the table on phones, where the full card is a scroll away
  function mini(t, html) { var e = $('vmini'); if (html) e.innerHTML = t + '<span class="go">Details ↓</span>'; else e.textContent = t; }
  function sup(k) { var S = '⁰¹²³⁴⁵⁶⁷⁸⁹', s = ''; String(k).split('').forEach(function (c) { s += S[+c]; }); return '10' + s; }

  var NS = 'http://www.w3.org/2000/svg';
  function el(name, attrs, parent) {
    var e = document.createElementNS(NS, name);
    for (var a in attrs) e.setAttribute(a, attrs[a]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function clearSvg(s) { while (s.lastChild && s.lastChild.nodeName !== 'desc') s.removeChild(s.lastChild); }
  var lastHist = null;
  function redrawHist() { if (lastHist) drawHist(lastHist[0], lastHist[1]); }
  function drawHist(cnt, total) {
    lastHist = [cnt, total];
    var svg = $('hist'); clearSvg(svg);
    // a wider drawing on a wide card, so the plot fills it instead of shrinking to the middle
    var VW = (svg.clientWidth || 340) > 440 ? 460 : 340, VH = 220;
    svg.setAttribute('viewBox', '0 0 ' + VW + ' ' + VH);
    var x0 = 30, x1 = VW - 6, y0 = 180, y1 = 10, smax = 3.6, ymax = 1.15, bw = 0.2, nb = Math.round(smax / bw);
    var X = function (v) { return x0 + (x1 - x0) * v / smax; }, Y = function (v) { return y0 - (y0 - y1) * Math.min(v, ymax) / ymax; };
    for (var t = 0; t <= 3; t++) {
      el('line', { x1: X(t), x2: X(t), y1: y0, y2: y0 + 5, stroke: '#4a5788' }, svg);
      el('text', { x: X(t), y: y0 + 19, 'text-anchor': 'middle', fill: '#a3aedb', 'font-size': 15 }, svg).textContent = t;
    }
    el('text', { x: (x0 + x1) / 2, y: 216, 'text-anchor': 'middle', fill: '#a3aedb', 'font-size': 15 }, svg).textContent = 'gap size (1 = the average gap)';
    el('text', { x: 0, y: 0, transform: 'translate(' + (x0 - 12) + ' ' + ((y0 + y1) / 2) + ') rotate(-90)', 'text-anchor': 'middle', fill: '#a3aedb', 'font-size': 14 }, svg).textContent = 'how often';
    el('line', { x1: x0, x2: x0, y1: y0, y2: y1, stroke: '#26315a' }, svg);
    for (var b = 0; b < nb; b++) {
      var d = cnt[b] / (total * bw);
      if (!d) continue;
      el('rect', { x: X(b * bw) + 1, y: Y(d), width: X(bw) - x0 - 2, height: y0 - Y(d), rx: 2, fill: '#8c98c9', opacity: 0.85 }, svg);
    }
    el('line', { x1: x0, x2: x1, y1: y0, y2: y0, stroke: '#4a5788' }, svg);
    var pp = '', pw = '';
    for (var i = 0; i <= 120; i++) {
      var v = smax * i / 120;
      pp += (i ? 'L' : 'M') + X(v).toFixed(1) + ' ' + Y(Math.exp(-v)).toFixed(1);
      pw += (i ? 'L' : 'M') + X(v).toFixed(1) + ' ' + Y(Math.PI * v / 2 * Math.exp(-Math.PI * v * v / 4)).toFixed(1);
    }
    el('path', { d: pp, fill: 'none', stroke: '#5ad1ff', 'stroke-width': 3, 'stroke-linejoin': 'round' }, svg);
    el('path', { d: pw, fill: 'none', stroke: '#ffb454', 'stroke-width': 3, 'stroke-linejoin': 'round' }, svg);
    var halo = { stroke: '#121a31', 'stroke-width': 4, 'paint-order': 'stroke', 'font-size': 13, 'font-weight': 700 };
    el('text', Object.assign({ x: X(0.22), y: Y(1.0), fill: '#5ad1ff' }, halo), svg).textContent = 'Regular';
    el('text', Object.assign({ x: X(1.3), y: Y(0.66), fill: '#ffb454' }, halo), svg).textContent = 'Chaotic';
  }
  function drawLadder(eps) {
    var svg = $('ladder'); clearSvg(svg);
    var a = eps.slice(0, 51), lo = a[0], hi = a[a.length - 1];
    el('line', { x1: 4, x2: 396, y1: 18, y2: 18, stroke: '#26315a' }, svg);
    a.forEach(function (v) {
      var x = 4 + 392 * (v - lo) / (hi - lo);
      el('line', { x1: x.toFixed(1), x2: x.toFixed(1), y1: 4, y2: 32, stroke: '#e8ecff', 'stroke-width': 2, 'stroke-linecap': 'round' }, svg);
    });
  }

  // ---------- the stage ----------
  var view = { s: 1, ox: 0, oy: 0 }, trail = document.createElement('canvas'), tctx = trail.getContext('2d');
  var ball = null, raf = 0;
  function bbox() { return st.T ? { W: st.T.W, H: st.T.Hh } : { W: 4, H: 3 }; }
  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2), w = canvas.clientWidth || 600, h = canvas.clientHeight || Math.round(w * 3 / 4);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    trail.width = canvas.width; trail.height = canvas.height;
    fit(); restartBall(false); draw();
  }
  function fit() {
    var b = st.key === 'draw' ? { W: 4, H: 3 } : bbox(), cw = canvas.width, ch = canvas.height;
    // on wide screens the canvas takes the table's own shape, so no dark band is left above or below it
    // (draw() notices the new size and calls resize, which fits again)
    if (window.matchMedia('(min-width:901px)').matches) {
      var cssw = canvas.clientWidth || 600, want = Math.round(Math.max(340, Math.min(520, 64 + 0.94 * cssw * b.H / b.W)));
      if (canvas.style.height !== want + 'px') canvas.style.height = want + 'px';
    } else if (canvas.style.height) canvas.style.height = '';
    var top = 64 * (cw / (canvas.clientWidth || cw)), pad = 0.06 * Math.min(cw, ch);
    var s = Math.min((cw - 2 * pad) / b.W, (ch - top - pad) / b.H);
    view = { s: s, ox: (cw - s * b.W) / 2, oy: top + Math.min(pad, (ch - top - pad - s * b.H) / 2) + s * b.H };
  }
  function px(x) { return view.ox + view.s * x; }
  function py(y) { return view.oy - view.s * y; }
  function tablePath(c) {
    var W = st.T.walls;
    c.beginPath();
    for (var i = 0; i < W.length; i++) {
      var p = W[i];
      if (p.t === 's') { if (i === 0) c.moveTo(px(p.ax), py(p.ay)); c.lineTo(px(p.bx), py(p.by)); }
      else {
        // arcs are listed in path order; go from the end nearer the current point
        var sa = p.a0, ea = p.a1;
        var prev = W[(i + W.length - 1) % W.length], ex = prev.t === 's' ? prev.bx : null, ey = prev.t === 's' ? prev.by : null;
        if (ex !== null) {
          var d0 = Math.hypot(p.cx + p.r * Math.cos(sa) - ex, p.cy + p.r * Math.sin(sa) - ey);
          var d1 = Math.hypot(p.cx + p.r * Math.cos(ea) - ex, p.cy + p.r * Math.sin(ea) - ey);
          if (d1 < d0) { sa = p.a1; ea = p.a0; }
        }
        if (i === 0) c.moveTo(px(p.cx + p.r * Math.cos(sa)), py(p.cy + p.r * Math.sin(sa)));
        // canvas y is flipped, so angles are negated
        c.arc(px(p.cx), py(p.cy), view.s * p.r, -sa, -ea, ea > sa);
      }
    }
    c.closePath();
  }
  function sizeOff() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
    return w > 0 && h > 0 && (Math.abs(canvas.width - Math.round(w * dpr)) > 1 || Math.abs(canvas.height - Math.round(h * dpr)) > 1);
  }
  function draw() {
    // the canvas box can change size without a resize event (fonts, layout, the window); keep pixels square
    if (sizeOff()) { resize(); return; }
    var cw = canvas.width, ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);
    if (st.key === 'draw') { drawDrawing(); return; }
    if (!st.T) return;
    tablePath(ctx); ctx.fillStyle = '#121a31'; ctx.fill();
    if (st.view === 'wave') {
      if (st.mode && st.res && st.mode.k === st.level - 1) drawWave();
    } else {
      ctx.save(); tablePath(ctx); ctx.clip(); ctx.drawImage(trail, 0, 0); ctx.restore();
      if (ball) {
        ctx.beginPath(); ctx.arc(px(ball.x), py(ball.y), Math.max(4, 0.012 * cw), 0, 7);
        ctx.fillStyle = '#ffb454'; ctx.fill();
      }
    }
    tablePath(ctx); ctx.lineWidth = Math.max(2, cw / 300); ctx.strokeStyle = '#e8ecff'; ctx.lineJoin = 'round'; ctx.stroke();
  }
  var wimg = document.createElement('canvas');
  function drawWave() {
    var R = st.res, d = st.mode.data, NX = R.NX, NY = R.NY, h = R.h;
    wimg.width = NX; wimg.height = NY;
    var wc = wimg.getContext('2d'), im = wc.createImageData(NX, NY), D = im.data;
    for (var j = 0; j < NY; j++) for (var i = 0; i < NX; i++) {
      var v = Math.pow(d[j * NX + i], 0.6), o = ((NY - 1 - j) * NX + i) * 4;
      // dark navy -> violet -> orange -> pale yellow
      var r, g, b;
      if (v < 0.4) { var t = v / 0.4; r = 18 + t * (120 - 18); g = 26 + t * (40 - 26); b = 49 + t * (140 - 49); }
      else if (v < 0.75) { var t2 = (v - 0.4) / 0.35; r = 120 + t2 * 135; g = 40 + t2 * 140; b = 140 - t2 * 56; }
      else { var t3 = (v - 0.75) / 0.25; r = 255; g = 180 + t3 * 60; b = 84 + t3 * 120; }
      D[o] = r; D[o + 1] = g; D[o + 2] = b; D[o + 3] = 255;
    }
    wc.putImageData(im, 0, 0);
    ctx.save(); tablePath(ctx); ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(wimg, px(-h / 2), py((NY - 0.5) * h), view.s * NX * h, view.s * NY * h);
    ctx.restore();
  }

  // the ball
  var rng = 48271;
  function rand() { rng = (rng * 16807) % 2147483647; return rng / 2147483647; }
  function restartBall(newShot) {
    cancelAnimationFrame(raf); raf = 0;
    tctx.clearRect(0, 0, trail.width, trail.height);
    if (!st.T || st.key === 'draw') { ball = null; buildMap(); return; }
    if (newShot) rng = (rng + 7919) % 2147483647 || 1;
    var save = rng, x, y, tries = 0;
    do { x = rand() * st.T.W; y = rand() * st.T.Hh; } while (!st.T.inside(x, y) && ++tries < 500);
    var a = 0.3 + rand() * 1.1 + (rand() < 0.5 ? Math.PI : 0);
    rng = save;
    ball = { x: x, y: y, dx: Math.cos(a), dy: Math.sin(a), hit: null, segs: 0 };
    ball.hit = C.bounce(st.T, x, y, ball.dx, ball.dy);
    if (newShot !== 'keep') buildMap(x, y, ball.dx, ball.dy);
    if (reduce) { for (var i = 0; i < 700 && ball; i++) step(Infinity); draw(); return; }
    for (var i2 = 0; i2 < 40 && ball; i2++) step(Infinity); // start with a little history on the table
    var last = 0;
    var tick = function (t) {
      var dt = last ? Math.min(0.05, (t - last) / 1000) : 0; last = t;
      var dist = dt * 1.1 * Math.max(st.T.W, st.T.Hh);
      while (dist > 0 && ball) dist = step(dist);
      if (st.view === 'ball') draw();
      if (ball && ball.segs < 1500) raf = requestAnimationFrame(tick); else raf = 0;
    };
    raf = requestAnimationFrame(tick);
  }
  function respawn(b) {
    var x, y, n = 0;
    do { x = rand() * st.T.W; y = rand() * st.T.Hh; } while (!st.T.inside(x, y) && ++n < 500);
    var a = rand() * 2 * Math.PI;
    b.x = x; b.y = y; b.dx = Math.cos(a); b.dy = Math.sin(a);
    b.hit = C.bounce(st.T, x, y, b.dx, b.dy);
  }
  // move the ball up to dist along its path; returns leftover distance
  function step(dist) {
    var b = ball, h = b.hit;
    if (!h) { ball = null; return 0; }
    var rem = Math.hypot(h.x - b.x, h.y - b.y), go = Math.min(dist, rem);
    var nx = b.x + go * b.dx, ny = b.y + go * b.dy;
    tctx.strokeStyle = 'rgba(90,209,255,0.35)'; tctx.lineWidth = Math.max(1, trail.width / 700);
    tctx.beginPath(); tctx.moveTo(px(b.x), py(b.y)); tctx.lineTo(px(nx), py(ny)); tctx.stroke();
    b.x = nx; b.y = ny;
    if (go < rem) return 0;
    b.dx = h.dx; b.dy = h.dy; b.segs++;
    b.hit = C.bounce(st.T, b.x, b.y, b.dx, b.dy);
    markMap(b);
    // a ball that slips out through an exact corner is put back on the table
    if (!b.hit || !st.T.inside((b.x + b.hit.x) / 2, (b.y + b.hit.y) / 2)) respawn(b);
    return dist - go;
  }


  // ---------- the bounce map ----------
  var bmap = $('bmap'), bctx = bmap.getContext('2d'), bmark = $('bmark'), mctx = bmark.getContext('2d'), mapPts = null, mapOther = null;
  function buildMap(x, y, dx, dy) {
    if (!st.T || st.key === 'draw') { mapPts = null; $('mapsec').hidden = true; return; }
    $('mapsec').hidden = false;
    mapPts = C.bounceMap(st.T, x, y, dx, dy, 3000);
    mapOther = [];
    var r = 12345, T = st.T, rr = function () { r = (r * 16807) % 2147483647; return r / 2147483647; };
    for (var k = 0; k < 4; k++) {
      var sx, sy, n = 0;
      do { sx = rr() * T.W; sy = rr() * T.Hh; } while (!T.inside(sx, sy) && ++n < 500);
      var a = rr() * 2 * Math.PI;
      mapOther.push(C.bounceMap(T, sx, sy, Math.cos(a), Math.sin(a), 1500));
    }
    var cov = C.coverage(mapPts), pc = Math.round(cov * 100), say;
    if (mapPts.length < 200) say = 'This shot slipped out at a corner. Try a new shot.';
    else if (cov > 0.8) say = 'One ball reached <span class="r">' + pc + '%</span> of the map: its path is <span class="wz2">chaotic</span>.';
    else if (cov < 0.4) say = 'One ball reached only <span class="r">' + pc + '%</span> of the map: it keeps to a few lines, so its path is <span class="pz2">regular</span>.';
    else say = 'One ball reached <span class="r">' + pc + '%</span> of the map: partly regular, partly chaotic.';
    $('mtext').innerHTML = say;
    drawMap();
  }
  function mapSize(c) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  }
  function drawMap() {
    if (!mapPts || $('mapsec').hidden) return;
    mapSize(bmap); mapSize(bmark);
    var W = bmap.width, H = bmap.height, pad = 4 * (W / (bmap.clientWidth || W));
    bctx.clearRect(0, 0, W, H);
    // corners: where one wall piece meets the next
    var I = st.T._wi, acc = 0;
    bctx.strokeStyle = 'rgba(232,236,255,.18)'; bctx.lineWidth = 1;
    for (var i = 1; I && i < I.w.length; i++) { var X = pad + (W - 2 * pad) * I.w[i].off / I.L; bctx.beginPath(); bctx.moveTo(X, 0); bctx.lineTo(X, H); bctx.stroke(); }
    bctx.strokeStyle = 'rgba(232,236,255,.08)'; bctx.beginPath(); bctx.moveTo(0, H / 2); bctx.lineTo(W, H / 2); bctx.stroke();
    var dot = Math.max(1.5, W / 700);
    var plot = function (P, col, d) {
      bctx.fillStyle = col;
      for (var k = 0; k < P.length; k += 2) bctx.fillRect(pad + (W - 2 * pad) * P[k] - d / 2, pad + (H - 2 * pad) * (1 - P[k + 1]) / 2 - d / 2, d, d);
    };
    mapOther.forEach(function (P) { plot(P, 'rgba(90,209,255,.45)', dot); });
    plot(mapPts, '#ffb454', dot * 1.5);
    mctx.clearRect(0, 0, bmark.width, bmark.height);
  }
  function markMap(b) {
    if (!mapPts || $('mapsec').hidden || !bmark.width) return;
    var c = C.wallCoord(st.T, b.x, b.y, b.dx, b.dy), W = bmark.width, H = bmark.height, pad = 4 * (W / (bmark.clientWidth || W));
    var X = pad + (W - 2 * pad) * c[0], Y = pad + (H - 2 * pad) * (1 - c[1]) / 2, R = Math.max(5, W / 120);
    mctx.clearRect(0, 0, W, H);
    mctx.beginPath(); mctx.arc(X, Y, R, 0, 7); mctx.lineWidth = Math.max(2, W / 500); mctx.strokeStyle = '#fff'; mctx.stroke();
  }

  // ---------- drawing your own ----------
  function drawDrawing() {
    var cw = canvas.width;
    ctx.strokeStyle = '#26315a'; ctx.lineWidth = 1;
    ctx.strokeRect(px(0), py(3), view.s * 4, view.s * 3);
    if (st.stroke && st.stroke.length > 1) {
      ctx.beginPath();
      st.stroke.forEach(function (p, i) { if (i) ctx.lineTo(px(p[0]), py(p[1])); else ctx.moveTo(px(p[0]), py(p[1])); });
      ctx.lineWidth = Math.max(2, cw / 300); ctx.strokeStyle = '#ffb454'; ctx.lineJoin = 'round'; ctx.stroke();
    }
  }
  function evPt(e) {
    var r = canvas.getBoundingClientRect(), k = canvas.width / r.width;
    var x = ((e.clientX - r.left) * k - view.ox) / view.s, y = (view.oy - (e.clientY - r.top) * k) / view.s;
    return [Math.max(0, Math.min(4, x)), Math.max(0, Math.min(3, y))];
  }
  canvas.addEventListener('pointerdown', function (e) {
    if (st.key !== 'draw') return;
    st.drawing = true; st.stroke = [evPt(e)]; canvas.setPointerCapture(e.pointerId); $('drawhint').hidden = true; draw();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!st.drawing) return;
    var p = evPt(e), q = st.stroke[st.stroke.length - 1];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.03) { st.stroke.push(p); draw(); }
  });
  canvas.addEventListener('pointerup', finishStroke);
  canvas.addEventListener('pointercancel', finishStroke);
  function finishStroke() {
    if (!st.drawing) return;
    st.drawing = false;
    var poly = simplify(st.stroke, 0.07), msg = checkPoly(poly);
    if (msg) { $('tabnote').textContent = msg; $('drawhint').hidden = false; return; }
    st.poly = poly; st.key = 'poly';
    setTable('poly');
  }
  function simplify(pts, d) {
    var out = [pts[0]];
    for (var i = 1; i < pts.length; i++) { var q = out[out.length - 1]; if (Math.hypot(pts[i][0] - q[0], pts[i][1] - q[1]) >= d) out.push(pts[i]); }
    var f = out[0], l = out[out.length - 1];
    if (out.length > 3 && Math.hypot(f[0] - l[0], f[1] - l[1]) < d) out.pop();
    return out;
  }
  function checkPoly(P) {
    if (P.length < 6) return 'That outline is too small. Draw a bigger loop.';
    var A = 0, n = P.length, i, j;
    for (i = 0; i < n; i++) { j = (i + 1) % n; A += P[i][0] * P[j][1] - P[j][0] * P[i][1]; }
    if (Math.abs(A) / 2 < 0.8) return 'That table is too small or too thin. Draw a bigger loop.';
    for (i = 0; i < n; i++) for (j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (cross(P[i], P[(i + 1) % n], P[j], P[(j + 1) % n])) return 'The outline crosses itself. Draw one loop without crossings.';
    }
    return null;
  }
  function cross(a, b, c, d) {
    var o = function (p, q, r) { return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); };
    return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
  }

  // ---------- controls ----------
  function setTable(k) {
    var btns = $('tables').querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) btns[i].setAttribute('aria-pressed', String(btns[i].dataset.k === k || (k === 'poly' && btns[i].dataset.k === 'draw')));
    $('tabnote').textContent = NOTES[k];
    $('stagewrap').classList.toggle('drawing', k === 'draw');
    $('drawhint').hidden = k !== 'draw';
    st.key = k; st.level = 1; st.mode = null;
    if (k === 'draw') { mini('Draw a table below to test it'); st.T = null; st.stroke = null; ball = null; if (worker) { worker.terminate(); worker = null; } st.job++; fit(); draw(); return; }
    st.T = C.makeTable(k, st.poly);
    $('sharep').hidden = k !== 'poly'; $('sharemsg').textContent = '';
    setHash(k);
    fit(); restartBall(false); draw(); solve();
  }
  // ---------- links: #t=sinai for a preset, #p=x.y.x.y… (hundredths) for a drawn table ----------
  function encodePoly(P) {
    return P.map(function (q) { return Math.round(q[0] * 100) + '.' + Math.round(q[1] * 100); }).join('.');
  }
  function setHash(k) {
    if (!window.history || !history.replaceState) return;
    var h = k === 'poly' ? '#p=' + encodePoly(st.poly) : k === 'stadium' ? '' : '#t=' + k;
    try { history.replaceState(null, '', location.pathname + location.search + h); } catch (e) { /* file:// may refuse */ }
  }
  function fromHash() {
    var h = location.hash, m;
    if ((m = /^#t=(rect|circle|stadium|sinai|full)$/.exec(h))) return m[1];
    if ((m = /^#p=([0-9.]+)$/.exec(h))) {
      var v = m[1].split('.').map(Number), P = [];
      if (v.length % 2 || v.length > 400) return null;
      for (var i = 0; i < v.length; i += 2) P.push([Math.max(0, Math.min(4, v[i] / 100)), Math.max(0, Math.min(3, v[i + 1] / 100))]);
      if (checkPoly(P)) return null;
      st.poly = P; return 'poly';
    }
    return null;
  }
  $('share').addEventListener('click', function () {
    var url = location.href.split('#')[0] + '#p=' + encodePoly(st.poly), msg = $('sharemsg');
    var ok = function () { msg.textContent = 'Link copied. Anyone who opens it gets this table.'; };
    var show = function () { msg.textContent = url; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, show);
    else show();
  });
  $('tables').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    setTable(b.dataset.k);
  });
  function setView(v) {
    st.view = v;
    $('vBall').setAttribute('aria-pressed', String(v === 'ball')); $('vWave').setAttribute('aria-pressed', String(v === 'wave'));
    $('shot').hidden = v !== 'ball';
    $('wavebar').hidden = v !== 'wave';
    if (v === 'wave') requestMode();
    draw();
  }
  $('vBall').addEventListener('click', function () { setView('ball'); });
  $('vWave').addEventListener('click', function () { setView('wave'); });
  $('shot').addEventListener('click', function () { if (st.view !== 'ball') setView('ball'); restartBall(true); });
  var lt = 0;
  $('lvl').addEventListener('input', function () {
    st.level = +this.value; $('lvlnum').textContent = st.level;
    clearTimeout(lt); lt = setTimeout(requestMode, 40);
  });
  window.addEventListener('resize', function () { clearTimeout(resize.t); resize.t = setTimeout(function () { resize(); redrawHist(); drawMap(); }, 120); });
  if (window.ResizeObserver) new ResizeObserver(function () { if (sizeOff()) resize(); }).observe(canvas);

  st.key = fromHash() || st.key;
  setTable(st.key);
  resize();
})();
