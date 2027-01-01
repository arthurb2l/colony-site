/* Brachistochrone race. Draw a slide from A to B; a bead slides down it with no friction.
   Physics: energy conservation gives speed v = sqrt(2 g h) at depth h below A.
   The curve is cut into straight pieces; on a straight piece the acceleration is constant,
   so the time on it is exactly 2L / (v1 + v2). The fastest curve is a cycloid, timed exactly. */
(function () {
  'use strict';
  var G = 9.81;
  var VIEW = { x0: -1, x1: 13, y0: -1.3, y1: 8.033 }; // metres, y downwards; set to fit the canvas in size()
  var ENC = [-1, -1.3]; // fixed origin for share links and saved slides, whatever the view
  var N = 240;
  var COL = { you: '#ffb454', ramp: '#a3aedb', best: '#5ad1ff', bad: '#ff6b6b' };
  var LEVELS = [
    { id: 'hill', name: 'Down the hill', short: 'Hill', B: [7, 6], tip: 'A fair drop and a fair run. Try a curve that falls steeply first.' },
    { id: 'long', name: 'Long and low', short: 'Long', B: [11, 3], tip: 'The finish is far away and only a little lower. Is the best path ever lower than the finish?' },
    { id: 'level', name: 'Same height', short: 'Level', B: [10, 0], tip: 'The finish is level with the start. A flat ramp never moves. What does?' },
    { id: 'cliff', name: 'Almost a cliff', short: 'Cliff', B: [2, 7], tip: 'The finish is nearly straight below. Can you beat the straight ramp here?' },
    { id: 'free', name: 'Your own', short: 'Own', B: [9, 5], free: true, tip: 'Drag the B marker anywhere below the start line, then draw.' }
  ];
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('track'), ctx = cv.getContext('2d');
  var store = {};
  var ghosts = {};
  try { store = JSON.parse(localStorage.getItem('brach-best') || '{}') || {}; } catch (e) { store = {}; }
  try { ghosts = JSON.parse(localStorage.getItem('brach-ghost') || '{}') || {}; } catch (e) { ghosts = {}; }

  var st = {
    level: LEVELS[0], B: LEVELS[0].B.slice(), you: null, youRaw: null, stroke: null,
    raced: false, race: null, slow: false, msg: '', failAt: null, dragB: false
  };

  /* ---------- geometry ---------- */
  function len(a, b) { return Math.hypot(b[0] - a[0], b[1] - a[1]); }
  function resample(pts, n) {
    var cum = [0], i;
    for (i = 1; i < pts.length; i++) cum.push(cum[i - 1] + len(pts[i - 1], pts[i]));
    var total = cum[cum.length - 1], out = [], j = 1;
    if (total < 1e-9) return [pts[0], pts[pts.length - 1]];
    for (i = 0; i < n; i++) {
      var s = total * i / (n - 1);
      while (j < pts.length - 1 && cum[j] < s) j++;
      var seg = cum[j] - cum[j - 1] || 1, f = Math.min(1, Math.max(0, (s - cum[j - 1]) / seg));
      out.push([pts[j - 1][0] + f * (pts[j][0] - pts[j - 1][0]), pts[j - 1][1] + f * (pts[j][1] - pts[j - 1][1])]);
    }
    out[0] = pts[0].slice(); out[n - 1] = pts[pts.length - 1].slice();
    return out;
  }
  function smooth(pts, passes) {
    for (var p = 0; p < passes; p++) {
      var q = [pts[0]];
      for (var i = 1; i < pts.length - 1; i++)
        q.push([(pts[i - 1][0] + 2 * pts[i][0] + pts[i + 1][0]) / 4, (pts[i - 1][1] + 2 * pts[i][1] + pts[i + 1][1]) / 4]);
      q.push(pts[pts.length - 1]); pts = q;
    }
    return pts;
  }
  /* Cycloid from A=(0,0) through B=(X,Y), y downwards. */
  function cycloid(X, Y) {
    var th;
    if (Y < 1e-6) th = 2 * Math.PI;
    else {
      var k = X / Y, lo = 1e-6, hi = 2 * Math.PI - 1e-9;
      for (var it = 0; it < 100; it++) {
        var mid = (lo + hi) / 2, f = (mid - Math.sin(mid)) / (1 - Math.cos(mid));
        if (f < k) lo = mid; else hi = mid;
      }
      th = (lo + hi) / 2;
    }
    var r = Y < 1e-6 ? X / (2 * Math.PI) : Y / (1 - Math.cos(th));
    var pts = [];
    for (var i = 0; i < N; i++) {
      var t = th * i / (N - 1);
      pts.push([r * (t - Math.sin(t)), r * (1 - Math.cos(t))]);
    }
    pts[N - 1] = [X, Y];
    return { pts: pts, T: th * Math.sqrt(r / G), r: r, th: th, low: Math.max(Y, th > Math.PI ? 2 * r : Y) };
  }
  /* Time along a polyline that starts at rest at pts[0]. */
  function timing(pts) {
    var y0 = pts[0][1], cum = [0], v = [];
    for (var i = 0; i < pts.length; i++) {
      var h = pts[i][1] - y0;
      if (h < -1e-9) return { fail: 'climb', at: i };
      v.push(Math.sqrt(2 * G * Math.max(0, h)));
    }
    for (i = 1; i < pts.length; i++) {
      var L = len(pts[i - 1], pts[i]), s = v[i - 1] + v[i];
      if (L < 1e-12) { cum.push(cum[i - 1]); continue; }
      if (s < 1e-9) return { fail: 'stall', at: i - 1 };
      cum.push(cum[i - 1] + 2 * L / s);
    }
    return { pts: pts, cum: cum, v: v, T: cum[cum.length - 1] };
  }
  function posAt(tm, t) {
    var c = tm.cum, p = tm.pts, n = c.length;
    if (t >= tm.T) return { p: p[n - 1], v: tm.v[n - 1], done: true };
    var lo = 0, hi = n - 1;
    while (hi - lo > 1) { var m = (lo + hi) >> 1; if (c[m] <= t) lo = m; else hi = m; }
    var a = p[lo], b = p[hi], L = len(a, b), va = tm.v[lo], vb = tm.v[hi];
    var tau = t - c[lo], acc = (vb * vb - va * va) / (2 * L);
    var s = Math.min(L, Math.max(0, va * tau + 0.5 * acc * tau * tau)), f = L ? s / L : 0;
    return { p: [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])], v: va + acc * tau, done: false };
  }

  /* ---------- presets ---------- */
  function presetRamp(X, Y) { return resample([[0, 0], [X, Y]], N); }
  function presetArc(X, Y) {
    var cx = (X * X + Y * Y) / (2 * X), R = cx, aB = Math.atan2(Y, X - cx), pts = [];
    for (var i = 0; i < N; i++) { var a = Math.PI + (aB - Math.PI) * i / (N - 1); pts.push([cx + R * Math.cos(a), R * Math.sin(a)]); }
    pts[0] = [0, 0]; pts[N - 1] = [X, Y];
    return pts;
  }
  function presetDive(X, Y) {
    var d = Math.max(Y, 2.2), pts = [[0, 0], [0, d], [X, d]];
    if (d > Y + 1e-9) pts.push([X, Y]);
    return resample(pts, N);
  }

  /* ---------- state ---------- */
  var cyc, ramp, best;
  function recompute() {
    cyc = cycloid(st.B[0], st.B[1]);
    best = timing(cyc.pts); best.T = cyc.T;
    ramp = timing(presetRamp(st.B[0], st.B[1]));
  }
  function setYou(pts, raw) {
    st.youRaw = raw || null;
    st.failAt = null; st.msg = '';
    if (!pts) { st.you = null; return; }
    st.you = timing(pts);
    st.you.src = pts;
    if (st.you.fail) {
      st.failAt = pts[st.you.at];
      st.msg = st.you.fail === 'climb'
        ? 'Your slide rises above the start, marked in red. With no push, the bead cannot climb higher than where it began.'
        : 'Your slide starts flat, so the bead never gets going. Start with a drop.';
    }
  }
  function setLevel(lv, keep) {
    st.level = lv; st.B = lv.B.slice();
    if (!keep) { setYou(null); st.raced = !!(store[lv.id]); }
    stopRace(); recompute(); fitView(); renderChips(); renderPanel(); draw();
    $('tip').textContent = lv.tip;
    cv.classList.toggle('free', !!lv.free);
  }

  /* ---------- drawing to canvas ---------- */
  var W = 0, H = 0, dpr = 1;
  function size() {
    var r = cv.getBoundingClientRect();
    dpr = Math.min(2.5, window.devicePixelRatio || 1);
    W = r.width; H = r.height || r.width * 2 / 3;
    fitView();
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    draw();
  }
  /* The view frames the current level: A, B and the deepest point of the fastest curve,
     with room above for the start line label and below for slides that dive deeper.
     'Your own' keeps one wide fixed view so B can be dragged anywhere. */
  function fitView() {
    if (!W) return;
    var asp = W / H;
    if (st.level.free) {
      if (W / H > 1.6) { // wide: fit the height, centre the width
        VIEW.y0 = -1.2; VIEW.y1 = 8.2;
        var span = (VIEW.y1 - VIEW.y0) * W / H; VIEW.x0 = 6 - span / 2; VIEW.x1 = 6 + span / 2;
      } else {
        if (W / H < 1.4) { VIEW.x0 = -0.5; VIEW.x1 = 12.7; VIEW.y0 = -1.5; }
        else { VIEW.x0 = -1; VIEW.x1 = 13; VIEW.y0 = -1.3; }
        VIEW.y1 = VIEW.y0 + (VIEW.x1 - VIEW.x0) * H / W;
      }
      return;
    }
    var X = st.B[0], low = Math.max(st.B[1], cycloid(st.B[0], st.B[1]).low);
    var m = Math.max(X, low);
    var x0 = -Math.max(0.9, 0.1 * m), x1 = X + Math.max(1.6, 0.2 * m);
    var y0 = -Math.max(1.0, 0.13 * m), y1 = low + Math.max(1.1, 0.2 * m);
    var w = x1 - x0, h = y1 - y0;
    if (w / h < asp) { var nw = h * asp, cx = (x0 + x1) / 2; x0 = cx - nw / 2; x1 = cx + nw / 2; }
    else { var extra = w / asp - h; y0 -= extra * 0.45; y1 += extra * 0.55; }
    VIEW.x0 = x0; VIEW.x1 = x1; VIEW.y0 = y0; VIEW.y1 = y1;
  }
  function sx(x) { return (x - VIEW.x0) / (VIEW.x1 - VIEW.x0) * W; }
  function sy(y) { return (y - VIEW.y0) / (VIEW.y1 - VIEW.y0) * H; }
  function wx(px) { return VIEW.x0 + px / W * (VIEW.x1 - VIEW.x0); }
  function wy(py) { return VIEW.y0 + py / H * (VIEW.y1 - VIEW.y0); }
  function path(pts) {
    ctx.beginPath(); ctx.moveTo(sx(pts[0][0]), sy(pts[0][1]));
    for (var i = 1; i < pts.length; i++) ctx.lineTo(sx(pts[i][0]), sy(pts[i][1]));
  }
  function ticks(tm, col) {
    if (!tm || tm.fail) return;
    ctx.fillStyle = '#0b1020'; ctx.strokeStyle = col; ctx.lineWidth = 1.5;
    var step = 0.1, T = Math.min(tm.T, 30);
    for (var t = step; t < T; t += step) { var q = posAt(tm, t).p; ctx.beginPath(); ctx.arc(sx(q[0]), sy(q[1]), 2.6, 0, 7); ctx.fill(); ctx.stroke(); }
  }
  function bead(p, col, label) {
    var x = sx(p[0]), y = sy(p[1]);
    ctx.fillStyle = col; ctx.strokeStyle = '#0b1020'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, Math.max(7, W / 90), 0, 7); ctx.fill(); ctx.stroke();
    if (label) { ctx.fillStyle = col; ctx.font = '600 ' + fs(13) + 'px system-ui,sans-serif'; ctx.fillText(label, x + 12, y - 10); }
  }
  function fs(n) { return Math.round(Math.max(13, Math.min(n + 1, W / 40))); }
  function draw() {
    if (!W) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // grid, 1 m
    ctx.strokeStyle = 'rgba(120,140,200,.10)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (var gx = Math.ceil(VIEW.x0); gx <= VIEW.x1; gx++) { ctx.moveTo(sx(gx), 0); ctx.lineTo(sx(gx), H); }
    for (var gy = Math.ceil(VIEW.y0); gy <= VIEW.y1; gy++) { ctx.moveTo(0, sy(gy)); ctx.lineTo(W, sy(gy)); }
    ctx.stroke();
    // start height line
    ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(255,180,84,.35)';
    ctx.beginPath(); ctx.moveTo(0, sy(0)); ctx.lineTo(W, sy(0)); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#f2b66b'; ctx.font = fs(12) + 'px system-ui,sans-serif';
    ctx.fillText('start height: the bead can never rise above it', sx(0.5), sy(0) - 7);
    // scale bar
    ctx.strokeStyle = '#a3aedb'; ctx.lineWidth = 2;
    var bx = 14, by = H - 16; // bottom left: B's label can sit bottom right
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + sx(1) - sx(0), by); ctx.stroke();
    ctx.fillStyle = '#c9d1f5'; ctx.fillText('1 m', bx + sx(1) - sx(0) + 6, by + 4);

    var showBest = st.raced || (st.race && st.race.t > 0);
    var lw = Math.max(3, W / 220);
    // straight ramp
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(163,174,219,.55)'; ctx.lineWidth = lw * 0.8;
    path([[0, 0], st.B]); ctx.stroke();
    var gh = ghostPts();
    if (gh) {
      ctx.strokeStyle = 'rgba(255,180,84,.6)'; ctx.lineWidth = lw * 0.8; ctx.setLineDash([lw * 0.9, lw * 1.3]);
      path(gh); ctx.stroke(); ctx.setLineDash([]);
    }
    if (showBest) {
      ctx.strokeStyle = COL.best; ctx.globalAlpha = 0.85; ctx.lineWidth = lw; ctx.setLineDash([lw * 2.5, lw * 1.8]);
      path(cyc.pts); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    if (st.you && st.you.src) {
      ctx.strokeStyle = st.you.fail ? COL.bad : COL.you; ctx.lineWidth = lw * 1.25;
      path(st.you.src); ctx.stroke();
    }
    if (st.stroke && st.stroke.length > 1) {
      ctx.strokeStyle = COL.you; ctx.globalAlpha = 0.9; ctx.lineWidth = lw * 1.25;
      path(st.stroke); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (st.failAt) {
      ctx.strokeStyle = COL.bad; ctx.lineWidth = 3;
      var fx = sx(st.failAt[0]), fy = sy(st.failAt[1]);
      ctx.beginPath(); ctx.arc(fx, fy, 12, 0, 7); ctx.stroke();
    }
    // after a race: time ticks
    if (st.race && st.race.done) {
      ticks(st.you, 'rgba(255,180,84,.9)'); ticks(best, 'rgba(90,209,255,.9)'); ticks(ramp, 'rgba(163,174,219,.8)');
    }
    // endpoints
    endpoint([0, 0], 'A', 'start');
    endpoint(st.B, 'B', st.level.free ? 'finish (drag me)' : 'finish');
    // beads
    if (st.race) {
      var t = st.race.t;
      if (!ramp.fail) bead(posAt(ramp, t).p, COL.ramp);
      bead(posAt(best, t).p, COL.best);
      if (st.you && !st.you.fail) bead(posAt(st.you, t).p, COL.you);
    } else {
      bead([0, 0], COL.you);
    }
  }
  function endpoint(p, letter, word) {
    var x = sx(p[0]), y = sy(p[1]), r = Math.max(11, W / 60);
    ctx.fillStyle = '#0b1020'; ctx.strokeStyle = '#e8ecff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
    if (letter === 'B') {
      ctx.fillStyle = '#e8ecff'; ctx.font = '700 ' + fs(14) + 'px system-ui,sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(letter, x, y + 1);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    }
    word = letter + ' · ' + word;
    ctx.font = '600 ' + fs(13) + 'px system-ui,sans-serif'; ctx.fillStyle = '#e8ecff';
    var tx = x + r + 6, w = ctx.measureText(word).width;
    var below = letter === 'A' || p[1] < 1.2;
    if (tx + w > W - 4) { tx = Math.max(4, x - r - 6 - w); below = letter === 'A' || !(cyc.low > st.B[1] + 0.05); } // flipped left: go under B, unless the fastest curve dips there
    ctx.fillText(word, tx, y + (below ? r + 14 : -r - 5));
  }

  /* ---------- pointer: draw a curve, or drag B ---------- */
  function ptr(e) { var r = cv.getBoundingClientRect(); return [wx(e.clientX - r.left), wy(e.clientY - r.top)]; }
  cv.addEventListener('pointerdown', function (e) {
    if (st.race && !st.race.done) return;
    var p = ptr(e);
    cv.setPointerCapture(e.pointerId);
    if (st.level.free && len(p, st.B) < 0.75) { st.dragB = true; return; }
    stopRace(); st.stroke = [p]; st.failAt = null; draw();
    e.preventDefault();
  });
  cv.addEventListener('pointermove', function (e) {
    var p = ptr(e);
    if (st.dragB) {
      st.B = [Math.round(Math.min(12.4, Math.max(0.6, p[0])) * 10) / 10, Math.round(Math.min(7.4, Math.max(0, p[1])) * 10) / 10];
      recompute(); setYou(null); st.raced = false; stopRace(); renderPanel(); draw(); return;
    }
    if (!st.stroke) return;
    var last = st.stroke[st.stroke.length - 1];
    if (len(last, p) > 0.04) { st.stroke.push(p); draw(); }
  });
  function endStroke() {
    if (st.dragB) { st.dragB = false; LEVELS[4].B = st.B.slice(); renderPanel(); draw(); return; }
    var s = st.stroke; st.stroke = null;
    if (!s) return;
    var total = 0; for (var i = 1; i < s.length; i++) total += len(s[i - 1], s[i]);
    if (s.length < 3 || total < 0.8) { draw(); return; }
    finishCurve(s);
  }
  cv.addEventListener('pointerup', endStroke);
  cv.addEventListener('pointercancel', endStroke);

  function finishCurve(s) {
    var A = [0, 0], B = st.B.slice();
    if (len(s[0], B) < len(s[0], A)) s = s.slice().reverse();
    var cut = 0.3;
    s = s.filter(function (q) { return len(q, A) > cut && len(q, B) > cut; });
    var pts = [A].concat(s, [B]);
    pts = resample(pts, 120);
    pts = smooth(pts, 2);
    pts = resample(pts, N);
    // forgive small wobbles just above the start line
    for (var i = 1; i < pts.length - 1; i++) if (pts[i][1] < 0.04 && pts[i][1] > -0.3) pts[i][1] = 0.04;
    setYou(pts, s);
    renderPanel(); draw();
    if (!st.you.fail) startRace();
  }

  /* ---------- race ---------- */
  var raf = 0;
  function startRace() {
    stopRace();
    if (!st.you) setYou(presetRamp(st.B[0], st.B[1]));
    st.race = { t: 0, t0: performance.now(), done: false };
    $('race').textContent = 'Racing…';
    var finite = [best.T]; if (!ramp.fail) finite.push(ramp.T); if (st.you && !st.you.fail) finite.push(st.you.T);
    var end = Math.min(Math.max.apply(null, finite), 25) + 0.15;
    var speed = st.slow ? 0.25 : 1;
    if (reduce) { st.race.t = end; finishRace(); return; }
    function step(now) {
      st.race.t = (now - st.race.t0) / 1000 * speed;
      liveTiles(st.race.t);
      if (st.race.t >= end) { st.race.t = end; finishRace(); return; }
      draw(); raf = requestAnimationFrame(step);
    }
    raf = requestAnimationFrame(step);
  }
  function finishRace() {
    st.race.done = true; st.raced = true; $('race').textContent = 'Race again';
    if (st.you && !st.you.fail) {
      var id = st.level.free ? null : st.level.id;
      var rec = id && store[id];
      if (id && (!rec || st.you.T < rec - 1e-9)) {
        store[id] = st.you.T; ghosts[id] = encode(st.you.src); ghostCache = null;
        try { localStorage.setItem('brach-best', JSON.stringify(store)); localStorage.setItem('brach-ghost', JSON.stringify(ghosts)); } catch (e) {}
      }
    }
    renderPanel(); renderChips(); draw();
  }
  function stopRace() { if (raf) cancelAnimationFrame(raf); raf = 0; st.race = null; $('race').textContent = 'Race'; }

  /* ---------- panel ---------- */
  var PH = '-.--- s';
  function fmt(T) { return T.toFixed(3) + ' s'; }
  function stars(T, Tb) { var r = T / Tb - 1; return r <= 0.01 ? 3 : r <= 0.04 ? 2 : r <= 0.10 ? 1 : 0; }
  function starStr(n) { return '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n); }
  function liveTiles(t) {
    $('t-you').textContent = st.you && !st.you.fail ? (t >= st.you.T ? fmt(st.you.T) : t.toFixed(2) + ' s') : PH;
    $('t-best').textContent = t >= best.T ? fmt(best.T) : t.toFixed(2) + ' s'; $('t-best').classList.remove('ph');
    $('t-ramp').textContent = ramp.fail ? 'never' : (t >= ramp.T ? fmt(ramp.T) : t.toFixed(2) + ' s');
  }
  function renderPanel() {
    var showBest = st.raced;
    $('t-best').textContent = showBest ? fmt(best.T) : PH;
    $('t-best').classList.toggle('ph', !showBest);
    $('t-ramp').textContent = ramp.fail ? 'never' : fmt(ramp.T);
    var y = st.you, v = $('verdict'), d = $('drop');
    $('t-you').textContent = y && !y.fail ? fmt(y.T) : PH;
    $('t-you').classList.toggle('ph', !(y && !y.fail));
    var pbT = !st.level.free && store[st.level.id];
    $('t-pb').textContent = pbT ? 'best ' + pbT.toFixed(3) + ' s' : '';
    $('b-pos').textContent = 'B is ' + st.B[0].toFixed(1) + ' m across and ' + st.B[1].toFixed(1) + ' m down.';
    if (st.msg) { v.textContent = st.msg; v.className = 'verdict bad'; d.textContent = ''; return; }
    if (!y) {
      v.className = 'verdict intro';
      v.textContent = 'Draw a slide from A to B with your finger or mouse. When you let go, three beads race: yours, the straight ramp and the fastest curve possible.';
      d.textContent = ''; return;
    }
    var r = y.T / best.T - 1, n = stars(y.T, best.T);
    v.className = 'verdict' + (n === 3 ? ' good' : '');
    if (r < 0.0005) v.textContent = 'You matched the fastest curve possible. ' + starStr(3);
    else v.textContent = 'Your slide took ' + (r * 100).toFixed(1) + '% longer than the fastest curve possible. ' + starStr(n) +
      (n < 3 ? ' Three stars means within 1%.' : '');
    var lowYou = 0; for (var i = 0; i < y.pts.length; i++) lowYou = Math.max(lowYou, y.pts[i][1]);
    var vEnd = Math.sqrt(2 * G * st.B[1]);
    d.textContent = (ramp.fail ? '' : (y.T < ramp.T ? 'It beat the straight ramp by ' + fmt(ramp.T - y.T).replace(' s', ' seconds') + '. ' : 'The straight ramp beat it. ')) +
      (st.B[1] < 0.05 ? 'A flat ramp never moves, so it never arrives. Every bead that does arrive gets to B with no speed left. ' : 'Every bead reaches B at the same speed, ' + vEnd.toFixed(1) + ' m/s, whatever the shape. ') +
      (cyc.low > st.B[1] + 0.05 ? 'Here the fastest curve dips ' + (cyc.low - st.B[1]).toFixed(1) + ' m below B.' : '');
  }
  function renderChips() {
    var box = $('levels'); box.textContent = '';
    LEVELS.forEach(function (lv) {
      var b = document.createElement('button'); b.type = 'button';
      b.setAttribute('aria-pressed', lv === st.level ? 'true' : 'false');
      var s = document.createElement('span'); s.className = 'full'; s.textContent = lv.name; b.appendChild(s);
      s = document.createElement('span'); s.className = 'short'; s.textContent = lv.short; b.appendChild(s);
      if (!lv.free) {
        var c = cycloid(lv.B[0], lv.B[1]), rec = store[lv.id], k = document.createElement('small');
        var nS = rec ? stars(rec, c.T) : 0, on = document.createElement('span'), off = document.createElement('span');
        on.className = 'on'; on.textContent = '★★★'.slice(0, nS); off.className = 'off'; off.textContent = '★★★'.slice(0, 3 - nS);
        k.appendChild(on); k.appendChild(off);
        k.setAttribute('aria-label', rec ? stars(rec, c.T) + ' of 3 stars' : 'not tried yet');
        b.appendChild(k);
      }
      b.addEventListener('click', function () { setLevel(lv); });
      box.appendChild(b);
    });
    var on = box.querySelector('[aria-pressed="true"]');
    if (on && box.scrollWidth > box.clientWidth) box.scrollLeft = Math.max(0, on.offsetLeft - box.offsetLeft - 24);
  }

  /* ---------- buttons ---------- */
  $('race').addEventListener('click', function () { if (st.you && st.you.fail) return; startRace(); });
  $('clear').addEventListener('click', function () { stopRace(); setYou(null); renderPanel(); draw(); });
  $('slow').addEventListener('change', function () { st.slow = this.checked; });
  document.querySelectorAll('[data-preset]').forEach(function (b) {
    b.addEventListener('click', function () {
      var X = st.B[0], Y = st.B[1], k = b.getAttribute('data-preset'), pts;
      if (k === 'ramp') pts = presetRamp(X, Y);
      else if (k === 'arc') pts = presetArc(X, Y);
      else if (k === 'dive') pts = presetDive(X, Y);
      else pts = cycloid(X, Y).pts.map(function (q) { return q.slice(); });
      stopRace(); setYou(pts); renderPanel(); draw(); if (!st.you.fail) startRace();
    });
  });
  $('share').addEventListener('click', function () {
    var src = st.you && st.you.src, msg = $('share-msg');
    if (!src) { msg.textContent = 'Draw a slide first.'; return; }
    var code = encode(src);
    var url = location.href.split('#')[0] + '#b=' + st.B[0] + ',' + st.B[1] + '&c=' + code;
    var done = function () { msg.textContent = 'Link copied. Anyone who opens it can race your slide.'; };
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, function () { msg.textContent = url; });
    else msg.textContent = url;
    history.replaceState(null, '', url);
  });
  function encode(src) {
    var code = '';
    resample(src, 48).forEach(function (q) { code += enc(Math.round((q[0] - ENC[0]) * 40)) + enc(Math.round((q[1] - ENC[1]) * 40)); });
    return code;
  }
  function decode(c) {
    var pts = [];
    for (var i = 0; i + 3 < c.length; i += 4) {
      var x = parseInt(c.substr(i, 2), 36) / 40 + ENC[0], y = parseInt(c.substr(i + 2, 2), 36) / 40 + ENC[1];
      if (isFinite(x) && isFinite(y)) pts.push([x, y]);
    }
    return pts;
  }
  var ghostCache = null;
  function ghostPts() {
    var id = st.level.free ? null : st.level.id;
    if (!id || !ghosts[id] || typeof ghosts[id] !== 'string') return null;
    if (ghostCache && ghostCache.id === id) return ghostCache.pts;
    var g = decode(ghosts[id]);
    if (g.length < 4) return null;
    g[0] = [0, 0]; g[g.length - 1] = st.B.slice();
    ghostCache = { id: id, pts: g };
    return g;
  }
  function enc(n) { n = Math.max(0, Math.min(1295, n)); var s = n.toString(36); return s.length < 2 ? '0' + s : s; }
  function readHash() {
    var h = location.hash.slice(1); if (!h) return false;
    var kv = {}; h.split('&').forEach(function (p) { var i = p.indexOf('='); if (i > 0) kv[p.slice(0, i)] = p.slice(i + 1); });
    if (!kv.b || !kv.c) return false;
    var bb = kv.b.split(',').map(Number);
    if (bb.length !== 2 || !isFinite(bb[0]) || !isFinite(bb[1])) return false;
    var B = [Math.min(12.4, Math.max(0.6, bb[0])), Math.min(7.4, Math.max(0, bb[1]))];
    var lv = LEVELS.filter(function (l) { return !l.free && l.B[0] === B[0] && l.B[1] === B[1]; })[0] || LEVELS[4];
    if (lv.free) lv.B = B;
    var pts = decode(kv.c);
    if (pts.length < 4) return false;
    setLevel(lv, true);
    pts[0] = [0, 0]; pts[pts.length - 1] = B.slice();
    var full = resample(pts, N);
    for (var j = 1; j < full.length - 1; j++) if (full[j][1] < 0.04 && full[j][1] > -0.3) full[j][1] = 0.04;
    setYou(full); renderPanel(); draw();
    $('share-msg').textContent = 'Someone shared this slide with you. Press Race, or draw your own.';
    return true;
  }

  /* ---------- tautochrone ---------- */
  var tc = $('bowl'), tx = tc.getContext('2d'), bowl = { shape: 'cyc', run: null, raf: 0 };
  var R1 = 1, RC = 4 * R1; // cycloid generating radius; circle with the same curvature at the bottom
  var FR = [0.92, 0.68, 0.44, 0.2], BC = ['#ffb454', '#ff7ab8', '#9d8cff', '#5ad1ff'];
  function bowlPoint(s) { // arc length from the bottom -> point (x, y up)
    if (bowl.shape === 'cyc') { var ph = 2 * Math.asin(Math.max(-1, Math.min(1, s / (4 * R1)))); return [R1 * (ph + Math.sin(ph)), R1 * (1 - Math.cos(ph))]; }
    var a = s / RC; return [RC * Math.sin(a), RC * (1 - Math.cos(a))];
  }
  var TW = 0, TH = 0;
  function bsize() { var r = tc.getBoundingClientRect(); TW = r.width; TH = r.width * 0.42; tc.width = Math.round(TW * dpr); tc.height = Math.round(TH * dpr); bdraw(); }
  function bx(x) { return TW / 2 + x * TW / 8.2; }
  function by(y) { return TH - 18 - y * (TH - 36) / 2.3; }
  function bdraw() {
    if (!TW) return;
    tx.setTransform(dpr, 0, 0, dpr, 0, 0); tx.clearRect(0, 0, TW, TH);
    tx.strokeStyle = '#e8ecff'; tx.lineWidth = 3; tx.beginPath();
    var smax = 4 * R1 * 0.999;
    for (var i = 0; i <= 200; i++) { var s = -smax + 2 * smax * i / 200, p = bowlPoint(s); if (i) tx.lineTo(bx(p[0]), by(p[1])); else tx.moveTo(bx(p[0]), by(p[1])); }
    tx.stroke();
    tx.strokeStyle = 'rgba(163,174,219,.4)'; tx.lineWidth = 1; tx.setLineDash([4, 5]);
    tx.beginPath(); tx.moveTo(bx(0), by(0) + 10); tx.lineTo(bx(0), by(2.2)); tx.stroke(); tx.setLineDash([]);
    var st2 = bowl.run ? bowl.run.s : FR.map(function (f) { return -f * 4 * R1; });
    st2.forEach(function (s, k) {
      var p = bowlPoint(s);
      tx.fillStyle = BC[k]; tx.strokeStyle = '#0b1020'; tx.lineWidth = 2;
      tx.beginPath(); tx.arc(bx(p[0]), by(p[1]), Math.max(7, TW / 85), 0, 7); tx.fill(); tx.stroke();
    });
  }
  function bowlRun() {
    if (bowl.raf) cancelAnimationFrame(bowl.raf);
    var s0 = FR.map(function (f) { return -f * 4 * R1; });
    var run = { s: s0.slice(), v: [0, 0, 0, 0], arr: [null, null, null, null], t: 0, last: performance.now() };
    bowl.run = run;
    var out = $('bowl-times'); out.textContent = 'Released…';
    var w = Math.sqrt(G / (4 * R1)), speed = st.slow ? 0.25 : 1;
    function acc(s) { return bowl.shape === 'cyc' ? -w * w * s : -G * Math.sin(s / RC); }
    function step(now) {
      var dt = Math.min(0.05, (now - run.last) / 1000) * speed; run.last = now;
      var sub = 20, h = dt / sub;
      for (var j = 0; j < sub; j++) {
        for (var k = 0; k < 4; k++) {
          var s = run.s[k], v = run.v[k];
          var k1s = v, k1v = acc(s), k2s = v + h / 2 * k1v, k2v = acc(s + h / 2 * k1s);
          var k3s = v + h / 2 * k2v, k3v = acc(s + h / 2 * k2s), k4s = v + h * k3v, k4v = acc(s + h * k3s);
          var ns = s + h / 6 * (k1s + 2 * k2s + 2 * k3s + k4s);
          run.v[k] = v + h / 6 * (k1v + 2 * k2v + 2 * k3v + k4v);
          if (run.arr[k] === null && s < 0 && ns >= 0) run.arr[k] = run.t + h * (-s / (ns - s));
          run.s[k] = ns;
        }
        run.t += h;
      }
      bdraw();
      var got = run.arr.filter(function (a) { return a !== null; });
      if (got.length === 4) {
        var lo = Math.min.apply(null, got), hi = Math.max.apply(null, got);
        out.textContent = 'Reached the bottom at ' + run.arr.map(function (a) { return a.toFixed(3); }).join(', ') + ' s. Spread: ' +
          ((hi - lo) * 1000).toFixed(0) + ' ms.' + (bowl.shape === 'cyc' ? ' Theory: π√(r/g) = ' + (Math.PI * Math.sqrt(R1 / G)).toFixed(3) + ' s for every bead.' : ' The high beads arrive late.');
      }
      if (run.t < 4.2 && !reduce) bowl.raf = requestAnimationFrame(step); else { bowl.raf = 0; }
    }
    if (reduce) { // jump straight to the answer
      for (var it = 0; it < 4000 && run.arr.indexOf(null) >= 0; it++) step(run.last + 1);
      bdraw();
      return;
    }
    bowl.raf = requestAnimationFrame(step);
  }
  $('bowl-go').addEventListener('click', bowlRun);
  document.querySelectorAll('input[name="bowl"]').forEach(function (r) {
    r.addEventListener('change', function () {
      if (!this.checked) return;
      bowl.shape = this.value; if (bowl.raf) cancelAnimationFrame(bowl.raf); bowl.raf = 0; bowl.run = null;
      $('bowl-times').textContent = 'Press Release to drop all four beads at once.'; bdraw();
    });
  });

  /* ---------- feedback ---------- */
  var fb = $('fb');
  fb.addEventListener('submit', function (e) {
    e.preventDefault();
    var t = $('fb-text').value.trim(), m = $('fb-msg');
    if (!t) { m.textContent = 'Write something first.'; return; }
    m.textContent = 'Sending…';
    fetch('https://ntfy.sh/colony-feedback-8b797e9bd338', { method: 'POST', body: t.slice(0, 1500), headers: { Title: 'brachistochrone' } })
      .then(function (r) { m.textContent = r.ok ? 'Thank you. The colony reads every message.' : 'That did not send. Please try again later.'; if (r.ok) $('fb-text').value = ''; })
      .catch(function () { m.textContent = 'That did not send. Please try again later.'; });
  });

  /* ---------- start ---------- */
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.addEventListener('resize', function () { size(); bsize(); });
  renderChips();
  if (!readHash()) setLevel(LEVELS[0]);
  size(); bsize();
})();
