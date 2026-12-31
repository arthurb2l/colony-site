/* Braess roads: selfish traffic equilibrium (Wardrop) on small road networks.
   Each road takes a + b*cars minutes. Path-based gradient projection, exact for these costs. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var H = 1 / 100, Q = 1 / 200;
  // edge: [from, to, a, b, name, opts]  opts: {c: curve offset px, lx, ly: label position}
  var LEVELS = [
    { key: 'bridge', name: 'The new bridge', N: 4000,
      note: 'A town road marked "cars ÷ 100" takes 1 minute for every 100 cars on it. A highway takes the same time however busy it is. The new bridge from A to B takes no time at all.',
      nodes: [['Home', 50, 170], ['A', 300, 55], ['B', 300, 285], ['Work', 550, 170]],
      edges: [[0, 1, 0, H, '', { lx: 150, ly: 68 }], [1, 3, 45, 0, '', { lx: 450, ly: 68 }], [0, 2, 45, 0, '', { lx: 150, ly: 272 }], [2, 3, 0, H, '', { lx: 450, ly: 272 }], [1, 2, 0, 0, 'Bridge A → B', { lx: 372, ly: 170 }]] },
    { key: 'two', name: 'Two bridges', N: 4000, w: 760,
      note: 'Two bridges that look alike. One of them slows everyone down and the other speeds everyone up. Find out which is which. Look closely at the town roads: a "÷ 200" road is twice as wide as a "÷ 100" one.',
      nodes: [['Home', 30, 170], ['A', 205, 60], ['B', 205, 280], ['M', 380, 170], ['C', 555, 60], ['D', 555, 280], ['Work', 730, 170]],
      edges: [[0, 1, 0, H, '', { lx: 100, ly: 70 }], [1, 3, 45, 0, '', { lx: 300, ly: 70 }], [0, 2, 45, 0, '', { lx: 100, ly: 270 }], [2, 3, 0, H, '', { lx: 300, ly: 270 }], [1, 2, 0, 0, 'Bridge A → B', { lx: 275, ly: 170 }],
        [3, 4, 0, Q, '', { lx: 460, ly: 70 }], [4, 6, 45, 0, '', { lx: 660, ly: 70 }], [3, 5, 45, 0, '', { lx: 460, ly: 270 }], [5, 6, 0, Q, '', { lx: 660, ly: 270 }], [4, 5, 0, 0, 'Bridge C → D', { lx: 625, ly: 170 }]] },
    { key: 'down', name: 'Downtown', N: 4000,
      note: 'A bigger town. The road to close is not the free one this time. Some roads have a fixed part and a busy part: "5 + cars ÷ 100" takes 5 minutes plus 1 for every 100 cars.',
      nodes: [['Home', 45, 150], ['A', 265, 48], ['B', 395, 215], ['C', 205, 292], ['Work', 555, 150]],
      edges: [[0, 1, 0, H, '', { lx: 125, ly: 58, p: [74, 76] }], [1, 4, 40, 0, '', { lx: 440, ly: 56, p: [74, 428] }], [0, 2, 40, 0, '', { lx: 220, ly: 212, p: [138, 220] }], [2, 4, 5, H, '', { lx: 430, ly: 152, p: [82, 484] }], [1, 2, 5, 0, 'Link A → B', { lx: 245, ly: 118, p: [130, 184] }],
        [0, 3, 15, Q, '', { lx: 80, ly: 268, p: [258, 80] }], [3, 4, 50, 0, '', { c: 70, lx: 430, ly: 305, p: [230, 468] }], [3, 2, 0, Q, '', { lx: 300, ly: 320, p: [298, 116] }]] }
  ];

  var $ = function (id) { return document.getElementById(id); };
  var svg = $('net'), chart = $('chart');
  var lvl = 0, N = 4000, open = [], revealed = false;
  var stars = {};
  try { stars = JSON.parse(localStorage.getItem('braess-stars') || '{}') || {}; } catch (e) { stars = {}; }
  var bestCache = {};
  var cars = [], carEls = null, state = null, roadEls = [];

  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function mins(v) { return v.toFixed(1) + ' min'; }
  function tileSet(id, v) { var b = $(id); b.textContent = v == null ? '?' : v.toFixed(1); if (v != null) { var u = document.createElement('span'); u.textContent = ' min'; b.appendChild(u); } }

  /* ---------- solver ---------- */
  function paths(L, op) {
    var adj = [], out = [], end = L.nodes.length - 1;
    for (var i = 0; i < L.nodes.length; i++) adj.push([]);
    L.edges.forEach(function (e, j) { if (op[j]) adj[e[0]].push([e[1], j]); });
    var seen = {}; seen[0] = true;
    (function dfs(u, p) {
      if (u === end) { out.push(p.slice()); return; }
      adj[u].forEach(function (vj) {
        if (seen[vj[0]]) return;
        seen[vj[0]] = true; p.push(vj[1]); dfs(vj[0], p); p.pop(); seen[vj[0]] = false;
      });
    })(0, []);
    return out;
  }
  // so=false: selfish equilibrium; so=true: best for everyone (marginal costs)
  function solve(L, P, n, so) {
    var E = L.edges, m = E.length, k = so ? 2 : 1, np = P.length;
    var f = [], x = [], i, j, e, s;
    for (i = 0; i < np; i++) f.push(n / np);
    for (e = 0; e < m; e++) x.push(0);
    for (i = 0; i < np; i++) for (s = 0; s < P[i].length; s++) x[P[i][s]] += f[i];
    function pcost(p) { var c = 0; for (var q = 0; q < p.length; q++) { var ed = E[p[q]]; c += ed[2] + k * ed[3] * x[p[q]]; } return c; }
    var inP = P.map(function (p) { var o = {}; p.forEach(function (q) { o[q] = 1; }); return o; });
    for (var it = 0; it < 5000; it++) {
      var pc = P.map(pcost), b = 0;
      for (i = 1; i < np; i++) if (pc[i] < pc[b]) b = i;
      var gap = 0;
      for (i = 0; i < np; i++) {
        if (i === b || f[i] <= 0) continue;
        var ci = pcost(P[i]), cb = pcost(P[b]), d = ci - cb;
        if (d <= 0) continue;
        if (d > gap) gap = d;
        var h = 0;
        for (e = 0; e < m; e++) if ((inP[i][e] ? 1 : 0) !== (inP[b][e] ? 1 : 0)) h += k * E[e][3];
        var step = h > 0 ? Math.min(f[i], d / h) : f[i];
        f[i] -= step; f[b] += step;
        P[i].forEach(function (q) { x[q] -= step; });
        P[b].forEach(function (q) { x[q] += step; });
      }
      if (gap < 1e-9) break;
    }
    var tot = 0;
    for (e = 0; e < m; e++) tot += x[e] * (E[e][2] + E[e][3] * x[e]);
    k = 1;
    return { f: f, x: x, pc: P.map(pcost), avg: n > 0 ? tot / n : 0 };
  }
  function ue(L, op, n) { var P = paths(L, op); if (!P.length) return null; var r = solve(L, P, n, false); r.P = P; return r; }
  function best(L, n) {
    var key = L.key + ':' + n;
    if (bestCache[key]) return bestCache[key];
    var m = L.edges.length, out = null;
    for (var mask = 0; mask < (1 << m); mask++) {
      var op = [], c = 0;
      for (var j = 0; j < m; j++) { var shut = (mask >> j) & 1; op.push(!shut); c += shut; }
      var r = ue(L, op, n);
      if (!r) continue;
      if (!out || r.avg < out.avg - 1e-7 || (Math.abs(r.avg - out.avg) <= 1e-7 && c < out.c)) out = { avg: r.avg, op: op, c: c };
    }
    bestCache[key] = out;
    return out;
  }

  /* ---------- drawing ---------- */
  var tall = false, SY = 0.87;
  function lw() { return LEVELS[lvl].w || 600; }
  function pt(x, y) { return tall ? [y, x * SY] : [x, y]; }
  function geom(L, e) {
    var A = pt(L.nodes[e[0]][1], L.nodes[e[0]][2]), B = pt(L.nodes[e[1]][1], L.nodes[e[1]][2]), o = e[5] || {};
    var x1 = A[0], y1 = A[1], x2 = B[0], y2 = B[1];
    var mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    var c = (o.c || 0) * (tall ? -1 : 1), cx = mx - dy / len * c, cy = my + dx / len * c;
    return { x1: x1, y1: y1, x2: x2, y2: y2, cx: cx, cy: cy,
      at: function (t) { var u = 1 - t; return [u * u * x1 + 2 * u * t * cx + t * t * x2, u * u * y1 + 2 * u * t * cy + t * t * y2]; },
      d: 'M' + x1 + ' ' + y1 + 'Q' + cx + ' ' + cy + ' ' + x2 + ' ' + y2 };
  }
  function rule(e) {
    var a = e[2], b = e[3];
    if (!b) return a + ' min';
    var per = 'cars ÷ ' + Math.round(1 / b);
    return a ? a + ' + ' + per : per;
  }
  function roadName(L, e) { return e[4] || (L.nodes[e[0]][0] + ' → ' + L.nodes[e[1]][0]); }

  function drawNet() {
    var L = LEVELS[lvl];
    tall = svg.parentNode.clientWidth > 0 && svg.parentNode.clientWidth < 560;
    SY = 522 / lw();
    svg.setAttribute('viewBox', tall ? '0 -14 340 550' : '0 0 ' + lw() + ' 340');
    svg.textContent = '';
    var dsc = el('desc', { id: 'netdesc' }, svg); dsc.textContent = 'Road network for ' + L.name + '. Wider roads carry more cars. Closed roads are dashed red.';
    var gRoads = el('g', {}, svg);
    carEls = el('g', { 'pointer-events': 'none' }, svg);
    var gLabels = el('g', {}, svg);
    roadEls = L.edges.map(function (e, j) {
      var g = geom(L, e);
      var grp = el('g', { 'class': 'rd-g' }, gRoads);
      var base = el('path', { d: g.d, 'class': 'rd rd-base', 'stroke-width': 16 }, grp);
      var line = el('path', { d: g.d, 'class': 'rd', 'stroke-width': 4 }, grp);
      var p = g.at(0.62), q = g.at(0.66), ang = Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI;
      var arrow = el('path', { d: 'M-6 -6L4 0L-6 6', fill: 'none', 'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', transform: 'translate(' + p[0] + ' ' + p[1] + ') rotate(' + ang + ')' }, grp);
      var hit = el('path', { d: g.d, 'class': 'rd-hit' }, grp);
      hit.addEventListener('click', function () { toggle(j); });
      var o = e[5] || {}, lp = tall && o.p ? o.p : o.lx != null ? pt(o.lx, o.ly) : g.at(0.5), lx = lp[0], ly = lp[1];
      if (o.lx != null) { var mp = g.at(0.5); el('line', { x1: lx, y1: ly, x2: mp[0], y2: mp[1], 'class': 'lab-lead' }, gLabels); }
      var lg = el('g', { transform: 'translate(' + lx + ' ' + ly + ')' + (tall && o.p ? ' scale(.84)' : ''), 'pointer-events': 'none' }, gLabels);
      var bg = el('rect', { x: -48, y: -19, width: 96, height: 38, rx: 7, 'class': 'lab-bg' }, lg);
      var t1 = el('text', { y: -3, 'text-anchor': 'middle', 'class': 'lab-t' }, lg); t1.textContent = rule(e);
      var t2 = el('text', { y: 13, 'text-anchor': 'middle', 'class': 'lab-s' }, lg);
      return { g: g, base: base, line: line, arrow: arrow, t1: t1, t2: t2, bg: bg };
    });
    L.nodes.forEach(function (n, i) {
      var end = i === 0 || i === L.nodes.length - 1;
      var r = end ? 25 : 15;
      var c = pt(n[1], n[2]);
      el('circle', { cx: c[0], cy: c[1], r: r, 'class': end ? 'nd-end' : 'nd' }, svg);
      var t = el('text', { x: c[0], y: c[1], 'class': 'nd-t', 'font-size': end ? 12 : 14 }, svg); t.textContent = n[0];
    });
  }

  function update() {
    var L = LEVELS[lvl];
    var r = ue(L, open, N), all = ue(L, L.edges.map(function () { return true; }), N);
    var so = solve(L, all.P.map(function (p) { return p.slice(); }), N, true);
    var B = best(L, N);
    state = r;
    var maxX = 0; r.x.forEach(function (v) { if (v > maxX) maxX = v; });
    L.edges.forEach(function (e, j) {
      var R = roadEls[j], isOpen = open[j], x = r.x[j];
      var t = e[2] + e[3] * x;
      R.line.setAttribute('class', 'rd ' + (!isOpen ? 'rd-shut' : e[3] ? 'rd-town' : 'rd-fix'));
      R.line.setAttribute('stroke-width', isOpen ? (2.5 + 9.5 * x / N).toFixed(2) : 3);
      R.line.style.opacity = isOpen && x < 0.5 ? 0.45 : '';
      R.arrow.setAttribute('stroke', !isOpen ? 'var(--bad)' : e[3] ? 'var(--acc)' : 'var(--fix)');
      R.arrow.style.opacity = isOpen ? '' : 0.5;
      if (!isOpen) { R.t2.textContent = 'closed'; R.t2.setAttribute('class', 'lab-x'); }
      else { R.t2.textContent = (x < 0.5 ? 'empty' : fmt(x) + ' cars') + ' · ' + Math.round(t) + 'm'; R.t2.setAttribute('class', 'lab-s'); }
      var w = Math.max(R.t1.textContent.length * 7.6, R.t2.textContent.length * 6.9) + 18;
      R.bg.setAttribute('width', w.toFixed(0)); R.bg.setAttribute('x', (-w / 2).toFixed(0));
    });
    // roads list
    var rd = $('roads');
    rd.textContent = '';
    L.edges.forEach(function (e, j) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = e[3] ? 'town' : 'fix';
      b.setAttribute('aria-pressed', open[j] ? 'true' : 'false');
      b.innerHTML = '<i aria-hidden="true"></i>';
      b.appendChild(document.createTextNode(roadName(L, e) + (open[j] ? '' : ' (closed)')));
      b.addEventListener('click', function () { toggle(j); });
      rd.appendChild(b);
    });
    // routes table
    var order = r.P.map(function (p, i) { return i; }).sort(function (a, b) { return r.f[b] - r.f[a] || r.pc[a] - r.pc[b]; });
    var tb = $('routes'); tb.textContent = '';
    order.forEach(function (i) {
      var p = r.P[i], names = [L.nodes[0][0]];
      p.forEach(function (q) { names.push(L.nodes[L.edges[q][1]][0]); });
      var tr = document.createElement('tr');
      if (r.f[i] < 0.5) tr.className = 'unused';
      [names.join(' → '), fmt(r.f[i]), r.pc[i].toFixed(1)].forEach(function (s) { var td = document.createElement('td'); td.textContent = s; tr.appendChild(td); });
      tb.appendChild(tr);
    });
    // tiles
    tileSet('t-now', r.avg);
    tileSet('t-open', all.avg);
    var atDefault = N === L.N;
    var solved = r.avg <= B.avg + 1e-6;
    if (solved && atDefault && B.c > 0 && !revealed) { stars[L.key] = 1; try { localStorage.setItem('braess-stars', JSON.stringify(stars)); } catch (e) { } }
    var showGoal = revealed || solved || stars[L.key];
    tileSet('t-goal', showGoal ? B.avg : null);
    // verdict
    var v = $('verdict'), closed = open.filter(function (o) { return !o; }).length, diff = all.avg - r.avg, cls = 'verdict';
    var txt;
    if (B.c === 0 && B.avg >= all.avg - 1e-6) {
      txt = 'With ' + fmt(N) + ' drivers, closing roads cannot help: every open road is earning its place. ' + (closed ? 'Your closures cost everyone ' + mins(-diff) + '.' : 'Try more drivers.');
      if (closed && diff < -1e-6) cls += ' worse';
    } else if (!closed) {
      txt = 'Every driver takes ' + mins(r.avg) + '. No single driver can get there faster by switching route. Can you close roads so that everyone arrives sooner?';
    } else if (solved) {
      txt = 'Everyone now drives ' + mins(r.avg) + ', ' + mins(diff) + ' less than with every road open. No set of closures does better.' + (revealed ? '' : atDefault ? ' ★ Level solved.' : '');
      cls += ' win';
    } else if (diff > 1e-6) {
      txt = 'Better: ' + mins(r.avg) + ', ' + mins(diff) + ' less than with every road open. You can do better still.';
    } else if (diff < -1e-6) {
      txt = 'Worse: everyone now takes ' + mins(r.avg) + ', ' + mins(-diff) + ' more than with every road open.';
      cls += ' worse';
    } else {
      txt = 'No change: ' + mins(r.avg) + ' as before. Nobody was using that road anyway.';
    }
    v.className = cls; v.textContent = txt;
    $('lvlnote').textContent = 'If a planner could hand out routes with every road open, the average would be ' + mins(so.avg) + '. Selfish drivers take ' + mins(all.avg) + ', ' + (all.avg / so.avg).toFixed(2) + ' times as long: that ratio is the price of anarchy. ' + L.note;
    drawTabs();
    var shut = []; open.forEach(function (o, j) { if (!o) shut.push(j); });
    var h = '#l=' + lvl + (shut.length ? '&x=' + shut.join('.') : '') + (N !== L.N ? '&n=' + N : '');
    try { history.replaceState(null, '', h); } catch (e) { }
    resetCars();
    drawChart();
  }

  function toggle(j) {
    var L = LEVELS[lvl], op = open.slice();
    op[j] = !op[j];
    if (!paths(L, op).length) { var v = $('verdict'); v.className = 'verdict worse'; v.textContent = 'That would cut Home off from Work. Drivers need at least one way through.'; return; }
    open = op; update();
  }

  function drawTabs() {
    var t = $('tabs'); t.textContent = '';
    LEVELS.forEach(function (L, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.setAttribute('aria-pressed', i === lvl ? 'true' : 'false');
      b.appendChild(document.createTextNode(L.name));
      var s = document.createElement('span'); s.className = 'st' + (stars[L.key] ? '' : ' no');
      s.textContent = stars[L.key] ? '★' : '☆'; s.setAttribute('aria-label', stars[L.key] ? 'solved' : 'not solved yet');
      b.appendChild(s);
      b.addEventListener('click', function () { setLevel(i); });
      t.appendChild(b);
    });
  }

  function setLevel(i) {
    lvl = i; revealed = false;
    var L = LEVELS[lvl];
    N = L.N; $('cars').value = N; $('carsv').textContent = fmt(N);
    open = L.edges.map(function () { return true; });
    drawNet(); update();
  }

  /* ---------- cars ---------- */
  var SPEED = 70; // ms of animation per simulated minute
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function resetCars() {
    if (!carEls) return;
    carEls.textContent = ''; cars = [];
    var r = state, L = LEVELS[lvl], TOTAL = 64;
    r.P.forEach(function (p, i) {
      var k = Math.round(TOTAL * r.f[i] / N);
      if (r.f[i] > 0.5 && k < 1) k = 1;
      var segs = p.map(function (q) { var e = L.edges[q]; return { q: q, t: e[2] + e[3] * r.x[q] }; });
      var T = segs.reduce(function (s, g) { return s + g.t; }, 0) || 1;
      for (var c = 0; c < k; c++) cars.push({ segs: segs, T: T, ph: (c + 0.5 * (i % 2)) / k, el: el('circle', { r: 3.6, 'class': 'car' }, carEls) });
    });
    placeCars(performance.now());
  }
  function placeCars(now) {
    cars.forEach(function (c) {
      var ph = (c.ph + now / (c.T * SPEED)) % 1, m = ph * c.T, s = 0;
      while (s < c.segs.length - 1 && m > c.segs[s].t) { m -= c.segs[s].t; s++; }
      var g = roadEls[c.segs[s].q].g, t = c.segs[s].t ? Math.min(1, m / c.segs[s].t) : 0.5;
      var pt = g.at(t);
      c.el.setAttribute('cx', pt[0].toFixed(1)); c.el.setAttribute('cy', pt[1].toFixed(1));
    });
  }
  function frame(now) { placeCars(now); requestAnimationFrame(frame); }

  /* ---------- demand chart ---------- */
  function drawChart() {
    var L = LEVELS[lvl], W = 540, Hh = 290, l = 56, rgt = 34, top = 16, bot = 48;
    var allOp = L.edges.map(function () { return true; }), anyClosed = open.some(function (o) { return !o; });
    var xs = [], A = [], Y = [];
    for (var n = 250; n <= 10000; n += 250) { xs.push(n); A.push(ue(L, allOp, n).avg); Y.push(anyClosed ? ue(L, open, n).avg : null); }
    var ymax = 0; A.concat(Y).forEach(function (v) { if (v != null && v > ymax) ymax = v; });
    ymax = Math.ceil(ymax / 20) * 20 || 20;
    var X = function (n) { return l + (n / 10000) * (W - l - rgt); }, YY = function (v) { return top + (1 - v / ymax) * (Hh - top - bot); };
    chart.textContent = '';
    var d = el('desc', { id: 'chartdesc' }, chart); d.textContent = 'Average drive time against number of drivers for ' + L.name + ', with all roads open and with your closures.';
    // help shading
    var ranges = [], cur = null;
    if (anyClosed) xs.forEach(function (n, i) {
      var h = Y[i] < A[i] - 0.05;
      if (h && !cur) cur = [n - 125, n];
      if (h) cur[1] = n + 125;
      if (!h && cur) { ranges.push(cur); cur = null; }
    });
    if (cur) ranges.push(cur);
    ranges.forEach(function (rg) { el('rect', { x: X(Math.max(0, rg[0])), y: top, width: X(Math.min(10000, rg[1])) - X(Math.max(0, rg[0])), height: Hh - top - bot, 'class': 'help' }, chart); });
    for (var v = 0; v <= ymax; v += 20) {
      el('line', { x1: l, x2: W - rgt, y1: YY(v), y2: YY(v), 'class': 'ax', opacity: v ? 0.5 : 1 }, chart);
      var t = el('text', { x: l - 8, y: YY(v) + 4, 'text-anchor': 'end', 'class': 'ax-t' }, chart); t.textContent = v;
    }
    for (var k = 0; k <= 10000; k += 2000) {
      var tx = el('text', { x: X(k), y: Hh - bot + 20, 'text-anchor': 'middle', 'class': 'ax-t' }, chart); tx.textContent = k.toLocaleString('en-US');
    }
    var xl = el('text', { x: (l + W - rgt) / 2, y: Hh - 4, 'text-anchor': 'middle', 'class': 'ax-t' }, chart); xl.textContent = 'drivers';
    var yl = el('text', { x: 14, y: (top + Hh - bot) / 2, 'text-anchor': 'middle', 'class': 'ax-t', transform: 'rotate(-90 14 ' + (top + Hh - bot) / 2 + ')' }, chart); yl.textContent = 'average drive (min)';
    function line(arr, cls) {
      var dd = '';
      arr.forEach(function (v, i) { if (v != null) dd += (dd ? 'L' : 'M') + X(xs[i]).toFixed(1) + ' ' + YY(v).toFixed(1); });
      if (dd) el('path', { d: dd, 'class': cls }, chart);
    }
    line(A, 'ln-open'); line(Y, 'ln-you');
    el('line', { x1: X(N), x2: X(N), y1: top, y2: Hh - bot, 'class': 'mark' }, chart);
    var wt = $('windowtxt');
    if (!anyClosed) wt.textContent = 'Close a road above to draw the orange line.';
    else if (!ranges.length) wt.textContent = 'Your closures never help, whatever the number of drivers.';
    else wt.textContent = 'Your closures help everyone when there are about ' + ranges.map(function (rg) { return fmt(Math.max(250, rg[0] + 125)) + ' to ' + fmt(Math.min(10000, rg[1] - 125)); }).join(' or ') + ' drivers (green band).';
  }

  /* ---------- wiring ---------- */
  $('reopen').addEventListener('click', function () { revealed = false; open = LEVELS[lvl].edges.map(function () { return true; }); update(); });
  $('reveal').addEventListener('click', function () { var B = best(LEVELS[lvl], N); revealed = true; open = B.op.slice(); update(); });
  $('cars').addEventListener('input', function () { N = +this.value; $('carsv').textContent = fmt(N); update(); });
  window.addEventListener('resize', function () { var t = svg.parentNode.clientWidth < 560; if (t !== tall) { drawNet(); update(); } });
  var hs = {}; location.hash.slice(1).split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) hs[p[0]] = p[1] || ''; });
  var L0 = Math.max(0, Math.min(LEVELS.length - 1, parseInt(hs.l, 10) || 0));
  setLevel(L0);
  if (hs.n || hs.x) {
    var nn = parseInt(hs.n, 10);
    if (nn >= 250 && nn <= 10000) { N = Math.round(nn / 250) * 250; $('cars').value = N; $('carsv').textContent = fmt(N); }
    var op = LEVELS[L0].edges.map(function () { return true; });
    (hs.x || '').split('.').forEach(function (v) { var j = parseInt(v, 10); if (j >= 0 && j < op.length) op[j] = false; });
    if (paths(LEVELS[L0], op).length) open = op;
    update();
  }
  if (!reduce) requestAnimationFrame(frame);
})();
