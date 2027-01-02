/* 2D and 3D shapes lab: turn a solid, grow it from its flat base, unfold it, and collect its nets. No libraries. */
(function () {
'use strict';
var $ = function (id) { return document.getElementById(id); };
var PI = Math.PI, N = 36;
var CALM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- vectors ---------- */
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function len(a) { return Math.sqrt(dot(a, a)); }
function unit(a) { var l = len(a); return l > 1e-9 ? mul(a, 1 / l) : [0, 0, 0]; }
function mean(ps) { var c = [0, 0, 0]; ps.forEach(function (p) { c = add(c, p); }); return mul(c, 1 / ps.length); }
function normal(ps) { /* Newell: safe for any flat polygon */
  var n = [0, 0, 0];
  for (var i = 0; i < ps.length; i++) n = add(n, cross(ps[i], ps[(i + 1) % ps.length]));
  return unit(n);
}
function rotAbout(p, o, u, a) { /* turn p about the line through o along unit u */
  var v = sub(p, o), c = Math.cos(a), s = Math.sin(a);
  return add(o, add(add(mul(v, c), mul(cross(u, v), s)), mul(u, dot(u, v) * (1 - c))));
}

/* ---------- solids ---------- */
function ring(n, r, turn) {
  var out = [];
  for (var i = 0; i < n; i++) { var a = turn + i * 2 * PI / n; out.push([r * Math.cos(a), r * Math.sin(a)]); }
  return out;
}
function rect(w, d) { return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]; }
function seq(n) { var o = []; for (var i = 0; i < n; i++) o.push(i); return o; }
function prism(loop, h, round) {
  var n = loop.length, V = [], F = [], G = [], i, j;
  loop.forEach(function (p) { V.push([p[0], p[1], -h / 2]); });
  loop.forEach(function (p) { V.push([p[0], p[1], h / 2]); });
  F.push(seq(n).reverse()); G.push(0);
  for (i = 0; i < n; i++) { j = (i + 1) % n; F.push([i, j, j + n, i + n]); G.push(round ? 1 : i + 1); }
  F.push(seq(n).map(function (k) { return k + n; })); G.push(round ? 2 : n + 1);
  return { V: V, F: F, G: G, base: seq(n), low: -h / 2 };
}
function pyramid(loop, h, round) {
  var n = loop.length, V = [], F = [], G = [], i;
  loop.forEach(function (p) { V.push([p[0], p[1], -h / 2]); });
  V.push([0, 0, h / 2]);
  F.push(seq(n).reverse()); G.push(0);
  for (i = 0; i < n; i++) { F.push([i, (i + 1) % n, n]); G.push(round ? 1 : i + 1); }
  return { V: V, F: F, G: G, base: seq(n), low: -h / 2 };
}
function octa(r) {
  var V = ring(4, r, PI / 4).map(function (p) { return [p[0], p[1], 0]; }), F = [], i, j;
  V.push([0, 0, r], [0, 0, -r]);
  for (i = 0; i < 4; i++) F.push([i, (i + 1) % 4, 4]);
  for (i = 0; i < 4; i++) { j = (i + 1) % 4; F.push([j, i, 5]); }
  return { V: V, F: F, G: seq(8), base: [0, 1, 2, 3], low: 0 };
}
function ball(r) {
  var R = 16, V = [], F = [], i, j, a, b;
  for (i = 1; i < R; i++) for (j = 0; j < N; j++) {
    a = -PI / 2 + i * PI / R; b = j * 2 * PI / N;
    V.push([r * Math.cos(a) * Math.cos(b), r * Math.cos(a) * Math.sin(b), r * Math.sin(a)]);
  }
  var S = V.length; V.push([0, 0, -r], [0, 0, r]);
  for (j = 0; j < N; j++) {
    var k = (j + 1) % N;
    F.push([k, j, S]);
    for (i = 0; i < R - 2; i++) F.push([i * N + j, i * N + k, (i + 1) * N + k, (i + 1) * N + j]);
    F.push([(R - 2) * N + j, (R - 2) * N + k, S + 1]);
  }
  return { V: V, F: F, G: F.map(function () { return 0; }), base: seq(N).map(function (j) { return (R / 2 - 1) * N + j; }), low: 0 };
}
function star(n, top) { /* base in the middle, sides round it, lid on the first side */
  var t = []; for (var i = 1; i <= n; i++) t.push([0, i]);
  if (top) t.push([1, n + 1]);
  return t;
}
function roll(n, top) { /* curved side as one strip */
  var t = [[0, 1]], i;
  for (i = 1; i < n / 2; i++) t.push([i, i + 1]);
  t.push([1, n]); for (i = n; i > n / 2 + 1; i--) t.push([i, i - 1]);
  if (top) t.push([1, n + 1]);
  return t;
}
var TRI = 2 / Math.sqrt(3);
var S = {
  cube: { name: 'Cube', flat: 'square', sides: 4, m: prism(rect(2, 2), 2), tree: star(4, 1), pal: [0, 1, 2, 1, 2, 0],
    faces: '6 equal squares', what: 'Every face is the same square.' },
  cuboid: { name: 'Cuboid', flat: 'rectangle', sides: 4, m: prism(rect(2.6, 1.7), 1.2), tree: star(4, 1), pal: [0, 1, 2, 1, 2, 0],
    faces: '6 rectangles, in 3 matching pairs', what: 'A box. Opposite faces are equal.' },
  'triangular-prism': { name: 'Triangular prism', flat: 'triangle', sides: 3, m: prism(ring(3, TRI, 0.75 - PI / 2), 2), tree: star(3, 1), pal: [0, 1, 1, 1, 0],
    faces: '2 triangles and 3 rectangles', what: 'A tent shape: the same triangle at both ends.' },
  'hexagonal-prism': { name: 'Hexagonal prism', flat: 'hexagon', sides: 6, m: prism(ring(6, 1.15, 0), 1.9), tree: star(6, 1), pal: [0, 1, 2, 1, 2, 1, 2, 0],
    faces: '2 hexagons and 6 rectangles', what: 'The shape of an unsharpened pencil.' },
  'square-pyramid': { name: 'Square-based pyramid', flat: 'square', sides: 4, m: pyramid(rect(2, 2), 1.7), tree: star(4), pal: [0, 1, 2, 1, 2],
    faces: '1 square and 4 triangles', what: 'The triangles meet at one point.' },
  tetrahedron: { name: 'Tetrahedron', flat: 'triangle', sides: 3, m: pyramid(ring(3, 1.3, 0.8 - PI / 2), 1.3 * Math.SQRT2), tree: star(3), pal: [0, 1, 2, 3],
    faces: '4 equal triangles', what: 'A triangle-based pyramid: the solid with the fewest flat faces.' },
  octahedron: { name: 'Octahedron', flat: 'square', sides: 4, m: octa(1.45), tree: [[0, 1], [1, 2], [2, 3], [0, 4], [1, 5], [2, 6], [3, 7]], pal: [0, 1, 0, 1, 1, 0, 1, 0],
    faces: '8 equal triangles', what: 'Two square-based pyramids stuck together.' },
  cylinder: { name: 'Cylinder', flat: 'circle', sides: 0, m: prism(ring(N, 0.95, -PI / N - PI / 2), 1.9, true), tree: roll(N, 1), curved: [3, 2, 0],
    faces: '2 flat circles and 1 curved surface', what: 'Unrolled, the curved surface is a rectangle.', note: 'If you count flat faces only, a cylinder has 2.' },
  cone: { name: 'Cone', flat: 'circle', sides: 0, m: pyramid(ring(N, 1.05, -PI / N - PI / 2), 2, true), tree: roll(N), curved: [2, 1, 1],
    faces: '1 flat circle and 1 curved surface', what: 'Unrolled, the curved surface is a slice of a bigger circle.', note: 'The point of a cone is called its apex. Many teachers count it as a vertex; some do not, as no edges meet there.' },
  sphere: { name: 'Sphere', flat: 'circle', sides: 0, m: ball(1.35), tree: null, curved: [1, 0, 0],
    faces: '1 curved surface', what: 'A ball: no edges and no corners.', note: 'If you count flat faces only, a sphere has 0.' }
};

/* faces, edges and corners worked out from the mesh, so the counts are never typed in by hand */
Object.keys(S).forEach(function (id) {
  var s = S[id], m = s.m, map = {}, items = {};
  s.id = id; s.E = []; s.ix = {};
  m.F.forEach(function (f, a) {
    f.forEach(function (p, i) {
      var q = f[(i + 1) % f.length], k = q + '_' + p;
      if (map[k] !== undefined) { var e = { a: map[k], b: a, p: q, q: p }; s.ix[e.a + '_' + e.b] = s.ix[e.b + '_' + e.a] = s.E.length; s.E.push(e); }
      else map[p + '_' + q] = a;
    });
  });
  s.pals = m.F.map(function (f, i) { return s.pal ? s.pal[i] : (m.G[i] === 1 || id === 'sphere' ? 1 : 0); });
  s.iF = []; m.G.forEach(function (g, i) { (s.iF[g] = s.iF[g] || []).push(i); });
  s.E.forEach(function (e, i) {
    var g = m.G[e.a], h = m.G[e.b]; e.soft = g === h;
    if (!e.soft) { var k = Math.min(g, h) + '_' + Math.max(g, h); (items[k] = items[k] || []).push(i); }
  });
  s.iE = Object.keys(items).map(function (k) { return items[k]; });
  s.iV = [];
  m.V.forEach(function (v, i) {
    var gs = {}; m.F.forEach(function (f, a) { if (f.indexOf(i) >= 0) gs[m.G[a]] = 1; });
    if (Object.keys(gs).length > 2 || (id === 'cone' && i === m.V.length - 1)) s.iV.push(i);
  });
  s.R = Math.max.apply(null, m.V.map(len));
  if (s.tree) s.tree = s.tree.map(function (p) { return s.ix[p[0] + '_' + p[1]]; });
  s.home = s.tree && s.tree.slice();
});

/* ---------- unfolding ---------- */
function unfold(s, tree, t) { /* each face swings about the edge that joins it to its parent */
  var m = s.m, P = m.F.map(function (f) { return f.map(function (i) { return m.V[i]; }); });
  if (!tree || t <= 0) return P;
  var nb = m.F.map(function () { return []; });
  tree.forEach(function (i) { var e = s.E[i]; nb[e.a].push(i); nb[e.b].push(i); });
  var nor = P.map(normal), seen = {}, order = [[0, -1]], head = 0, steps = [[]];
  seen[0] = 1;
  while (head < order.length) {
    var f = order[head++][0];
    nb[f].forEach(function (i) {
      var e = s.E[i], g = e.a === f ? e.b : e.a; if (seen[g]) return; seen[g] = 1;
      var fwd = e.a === f, a = m.V[fwd ? e.p : e.q], b = m.V[fwd ? e.q : e.p];
      var ang = Math.acos(Math.max(-1, Math.min(1, dot(nor[f], nor[g]))));
      steps[g] = [[a, unit(sub(b, a)), -ang * t]].concat(steps[f]);
      order.push([g, f]);
    });
  }
  var out = P.map(function (ps, g) {
    return ps.map(function (p) { steps[g].forEach(function (k) { p = rotAbout(p, k[0], k[1], k[2]); }); return p; });
  });
  /* lay the first face on the table */
  var down = [0, 0, -1], ax = cross(nor[0], down), tilt = Math.acos(Math.max(-1, Math.min(1, dot(nor[0], down))));
  if (len(ax) > 1e-6) { var o = mean(P[0]); ax = unit(ax); out = out.map(function (ps) { return ps.map(function (p) { return rotAbout(p, o, ax, tilt * t); }); }); }
  return out;
}
function flatNet(s, tree) { return unfold(s, tree, 1).map(function (ps) { return ps.map(function (p) { return [p[0], p[1]]; }); }); }
function apart(A, B, tol) { /* separating-axis test for convex polygons */
  for (var k = 0; k < 2; k++) {
    var P = k ? B : A;
    for (var i = 0; i < P.length; i++) {
      var p = P[i], q = P[(i + 1) % P.length], nx = q[1] - p[1], ny = p[0] - q[0], l = Math.hypot(nx, ny);
      if (l < 1e-9) continue;
      var a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      A.forEach(function (v) { var d = (v[0] * nx + v[1] * ny) / l; a0 = Math.min(a0, d); a1 = Math.max(a1, d); });
      B.forEach(function (v) { var d = (v[0] * nx + v[1] * ny) / l; b0 = Math.min(b0, d); b1 = Math.max(b1, d); });
      if (a1 <= b0 + tol || b1 <= a0 + tol) return true;
    }
  }
  return false;
}
function clean(net) {
  for (var i = 0; i < net.length; i++) for (var j = 0; j < i; j++) if (!apart(net[i], net[j], 1e-3)) return false;
  return true;
}
function key(net) { /* same for turned or flipped copies of one net */
  var c = net.map(function (f) { var x = 0, y = 0; f.forEach(function (p) { x += p[0]; y += p[1]; }); return [x / f.length, y / f.length, f.length]; }), d = [];
  for (var i = 0; i < c.length; i++) for (var j = 0; j < i; j++)
    d.push(Math.min(c[i][2], c[j][2]) + '' + Math.max(c[i][2], c[j][2]) + ':' + Math.round(Math.hypot(c[i][0] - c[j][0], c[i][1] - c[j][1]) * 40));
  return d.sort().join(' ');
}
function spans(s, tree) {
  var up = s.m.F.map(function (f, i) { return i; });
  function root(i) { while (up[i] !== i) i = up[i]; return i; }
  return tree.every(function (i) { var a = root(s.E[i].a), b = root(s.E[i].b); if (a === b) return false; up[a] = b; return true; });
}
function allNets(s) { /* try every way to keep F - 1 hinges */
  if (s.nets) return s.nets;
  var need = s.m.F.length - 1, E = s.E.length, got = {}, list = [], pick = [];
  (function go(from) {
    if (pick.length === need) {
      if (!spans(s, pick)) return;
      var net = flatNet(s, pick), k = key(net);
      if (got[k] === undefined && clean(net)) { got[k] = list.length; list.push({ tree: pick.slice(), key: k, net: net }); }
      return;
    }
    for (var i = from; i <= E - (need - pick.length); i++) { pick.push(i); go(i + 1); pick.pop(); }
  })(0);
  s.nets = list; s.keys = got;
  return list;
}
function collectable(s) { return !s.curved && s.E.length <= 12; }

/* ---------- state ---------- */
var st = { s: S.cube, mode: 'look', yaw: -0.6, pitch: 0.42, t: 0, depth: 1, count: null, at: 0, fy: 0 };
var cv = $('stage'), cx = cv.getContext('2d'), W = 0, H = 0, hits = [], anim = null, queued = false;
var COL = [[255, 180, 84], [90, 169, 255], [99, 214, 180], [190, 150, 255]];
var found = {};
try { found = JSON.parse(localStorage.getItem('shapes.nets') || '{}') || {}; } catch (e) { found = {}; }
function keep() { try { localStorage.setItem('shapes.nets', JSON.stringify(found)); } catch (e) { /* private mode */ } }

function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
function mix(a, b, k) { return a + (b - a) * k; }
function camera(yaw, pitch) { /* z is up; pitch 90 degrees looks straight down */
  var c = Math.cos(yaw), n = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  return function (p) {
    var x = c * p[0] - n * p[1], y = n * p[0] + c * p[1], z = p[2];
    return [x, y * sp + z * cp, -y * cp + z * sp];
  };
}
function bounds(ps) {
  var b = [1e9, 1e9, -1e9, -1e9];
  ps.forEach(function (f) { f.forEach(function (p) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); }); });
  return b;
}
function bestTurn(net, w, h) { /* the turn that fills the space best */
  var best = 0, sc = 0, step = net.length > 20 || net.every(function (f) { return f.length === 4; }) ? 90 : 15; /* keep boxes and rolled-out strips upright */
  for (var d = 0; d < 360; d += step) {
    var a = d * PI / 180, c = Math.cos(a), n = Math.sin(a);
    var b = bounds(net.map(function (f) { return f.map(function (p) { return [c * p[0] - n * p[1], n * p[0] + c * p[1]]; }); }));
    var k = Math.min(w / (b[2] - b[0]), h / (b[3] - b[1]));
    if (k > sc * 1.02) { sc = k; best = a; }
  }
  return { a: best, k: sc };
}
function aim() {
  if (!st.s.tree) return;
  var a = bestTurn(flatNet(st.s, st.s.tree), W, H).a;
  while (a - st.yaw > PI) a -= 2 * PI;
  while (a - st.yaw < -PI) a += 2 * PI;
  st.fy = a;
}

/* ---------- drawing ---------- */
function draw() {
  queued = false;
  if (!W) return;
  var s = st.s, m = s.m, net = st.mode === 'net' && s.tree, t = net ? st.t : 0, dp = st.mode === 'grow' ? st.depth : 1;
  var w = ease(Math.min(1, t * 1.05)), yaw = st.yaw, pitch = st.pitch;
  if (net) { yaw = mix(st.yaw, st.fy, w); pitch = mix(st.pitch, PI / 2, w); }
  if (st.mode === 'grow') pitch = mix(PI / 2, st.pitch, ease(Math.min(1, dp * 1.4)));
  var P = unfold(s, s.tree, t);
  if (dp < 1) P = P.map(function (f) { return f.map(function (p) { return [p[0], p[1], m.low + (p[2] - m.low) * dp]; }); });
  var cam = camera(yaw, pitch), Q = P.map(function (f) { return f.map(cam); });
  var D = 15, pad = 30, k0 = (Math.min(W, H) / 2 - pad + 8) / s.R * (s.curved ? 0.92 : 1), mid = cam([0, 0, dp < 1 ? m.low * (1 - dp) : 0]), sc = k0;
  if (t > 0) {
    var b = bounds(Q), k1 = Math.min((W - 2 * pad) / (b[2] - b[0]), (H - 2 * pad) / (b[3] - b[1]));
    sc = Math.min(mix(k0, k1, w), k1 * 1.02); mid = [mix(mid[0], (b[0] + b[2]) / 2, w), mix(mid[1], (b[1] + b[3]) / 2, w), mid[2] * (1 - w)];
  }
  function pr(p) { var z = p[2] - mid[2], f = D / (D - z * (1 - w)); return [W / 2 + (p[0] - mid[0]) * sc * f, H / 2 - (p[1] - mid[1]) * sc * f]; }
  var nor = Q.map(normal), c = Q.map(mean), open = t > 0.02;
  var front = Q.map(function (f, i) { return dot(nor[i], sub([mid[0], mid[1], mid[2] + D], f[0])) > 1e-6; });
  var R = Q.map(function (f) { return f.map(pr); });
  cx.clearRect(0, 0, W, H); cx.lineJoin = cx.lineCap = 'round'; hits = [];

  if (dp < 0.015) { /* just the flat shape */
    path(m.base.map(function (i) { return pr(cam([m.V[i][0], m.V[i][1], m.low])); }));
    cx.fillStyle = rgb(COL[0], 1); cx.fill(); cx.lineWidth = 3; cx.strokeStyle = '#fff6e4'; cx.stroke();
    return;
  }
  var order = seq(Q.length).sort(function (a, b) { return c[a][2] - c[b][2]; });
  if (!open) order = order.filter(function (i) { return front[i]; });
  else if (w > 0.999) order = seq(Q.length);
  var L = unit([-0.35, 0.75, 0.75]);
  order.forEach(function (i) {
    var n = nor[i]; if (!front[i]) n = mul(n, -1);
    var lit = mix(0.68 + 0.32 * Math.max(0, dot(n, L)), 0.96, w), col = rgb(COL[s.pals[i]], lit), f = m.F[i];
    path(R[i]); cx.fillStyle = col; cx.fill();
    if (s.curved) { cx.lineWidth = 1.6; cx.strokeStyle = col; cx.stroke(); }
    cx.lineWidth = 2.5; cx.strokeStyle = '#0b1020';
    f.forEach(function (p, j) {
      var q = (j + 1) % f.length, e = edgeOf(s, i, j), o = e.a === i ? e.b : e.a;
      if (e.soft) { if (open ? (s.tree.indexOf(s.ix[i + '_' + o]) >= 0) : front[o]) return; cx.strokeStyle = open ? '#0b1020' : rgb(COL[s.pals[i]], 1.1); }
      else cx.strokeStyle = '#0b1020';
      cx.beginPath(); cx.moveTo(R[i][j][0], R[i][j][1]); cx.lineTo(R[i][q][0], R[i][q][1]); cx.stroke();
    });
    hits.push([i, R[i]]);
  });
  if (w > 0.999) drawFolds(s, R);
  function at(e) { var f = m.F[e.a], i = f.indexOf(e.p), j = f.indexOf(e.q); return [R[e.a][i], R[e.a][j], mul(add(Q[e.a][i], Q[e.a][j]), 0.5)]; }
  if (!open && dp > 0.2) { /* hidden edges, dashed */
    cx.setLineDash([2, 7]); cx.lineWidth = 2; cx.strokeStyle = 'rgba(255,255,255,.62)';
    s.E.forEach(function (e) { if (e.soft || front[e.a] || front[e.b]) return; var g = at(e); cx.beginPath(); cx.moveTo(g[0][0], g[0][1]); cx.lineTo(g[1][0], g[1][1]); cx.stroke(); });
    cx.setLineDash([]);
  }
  if (st.count && !open && dp === 1) {
    var n = shown(), cen = pr(mid);
    if (st.count === 'F') s.iF.slice(0, n).forEach(function (g, i) {
      var vis = g.filter(function (a) { return front[a]; }), q;
      if (g.length > 1) { vis.sort(function (a, b) { return nor[b][2] - nor[a][2]; }); q = R[vis[0]]; } else q = R[g[0]];
      badge(vis.length ? centre(q) : behind(centre(q), nor[g[0]], R), i + 1, vis.length > 0);
    });
    if (st.count === 'E') s.iE.slice(0, n).forEach(function (g, i) {
      var best = null; cx.lineWidth = 5;
      g.forEach(function (k) { var e = s.E[k], a = at(e), v = front[e.a] || front[e.b]; cx.strokeStyle = v ? '#fff' : 'rgba(255,255,255,.55)'; cx.setLineDash(v ? [] : [2, 9]);
        cx.beginPath(); cx.moveTo(a[0][0], a[0][1]); cx.lineTo(a[1][0], a[1][1]); cx.stroke(); if (!best || a[2][2] > best[1]) best = [a, a[2][2], v]; });
      cx.setLineDash([]); g.pt = [[(best[0][0][0] + best[0][1][0]) / 2, (best[0][0][1] + best[0][1][1]) / 2], best[2]];
    });
    if (st.count === 'E') s.iE.slice(0, n).forEach(function (g, i) { badge(g.pt[0], i + 1, g.pt[1]); });
    if (st.count === 'V') s.iV.slice(0, n).forEach(function (v, i) {
      var p = pr(cam(m.V[v])), vis = m.F.some(function (f, a) { return front[a] && f.indexOf(v) >= 0; }), d = Math.hypot(p[0] - cen[0], p[1] - cen[1]) || 1;
      cx.beginPath(); cx.arc(p[0], p[1], 6, 0, 7); cx.fillStyle = vis ? '#fff' : 'rgba(255,255,255,.6)'; cx.fill();
      badge([p[0] + (p[0] - cen[0]) / d * 16, p[1] + (p[1] - cen[1]) / d * 16], i + 1, vis);
    });
  }
}
function edgeOf(s, i, j) { var f = s.m.F[i], p = f[j], q = f[(j + 1) % f.length]; s.fe = s.fe || {}; var k = i + '_' + j;
  if (!s.fe[k]) s.E.forEach(function (e) { if ((e.a === i || e.b === i) && ((e.p === p && e.q === q) || (e.p === q && e.q === p))) s.fe[k] = e; });
  return s.fe[k]; }
function drawFolds(s, R) { /* folds dashed on top, and a dot on every face that can move */
  var deg = degrees(s);
  cx.lineWidth = 2; cx.setLineDash([5, 6]); cx.strokeStyle = '#fff';
  s.tree.forEach(function (k) { var e = s.E[k]; if (e.soft) return; var f = s.m.F[e.a], a = R[e.a][f.indexOf(e.p)], b = R[e.a][f.indexOf(e.q)];
    cx.beginPath(); cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); cx.stroke(); });
  cx.setLineDash([]);
  if (!s.curved) R.forEach(function (r, i) { if (deg[i] !== 1) return; var c = centre(r); cx.beginPath(); cx.arc(c[0], c[1], 7, 0, 7); cx.fillStyle = 'rgba(11,16,32,.75)'; cx.fill(); });
}
function degrees(s) { var d = s.m.F.map(function () { return 0; }); s.tree.forEach(function (k) { d[s.E[k].a]++; d[s.E[k].b]++; }); return d; }
function centre(r) { var x = 0, y = 0; r.forEach(function (p) { x += p[0]; y += p[1]; }); return [x / r.length, y / r.length]; }
function behind(c, n, R) { /* a hidden face: put its number just outside the outline, on the side it faces */
  var l = Math.hypot(n[0], n[1]), d = l > 0.05 ? [n[0] / l, -n[1] / l] : [0, -1], far = 0;
  R.forEach(function (r) { r.forEach(function (a, i) {
    var b = r[(i + 1) % r.length], ex = b[0] - a[0], ey = b[1] - a[1], k = d[0] * ey - d[1] * ex; if (Math.abs(k) < 1e-9) return;
    var t = ((a[0] - c[0]) * ey - (a[1] - c[1]) * ex) / k, u = ((a[0] - c[0]) * d[1] - (a[1] - c[1]) * d[0]) / k;
    if (u >= 0 && u <= 1 && t > far) far = t;
  }); });
  return [Math.max(16, Math.min(W - 16, c[0] + d[0] * (far + 20))), Math.max(16, Math.min(H - 16, c[1] + d[1] * (far + 20)))];
}
function path(r) { cx.beginPath(); r.forEach(function (p, i) { cx[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); cx.closePath(); }
function rgb(c, k) { return 'rgb(' + c.map(function (v) { return Math.min(255, Math.round(v * k)); }).join(',') + ')'; }
function badge(p, n, vis) {
  cx.beginPath(); cx.arc(p[0], p[1], 14, 0, 7); cx.fillStyle = vis ? '#0b1020' : '#33406f'; cx.fill();
  cx.lineWidth = 2; cx.strokeStyle = vis ? '#fff' : '#c9d1f5'; cx.setLineDash(vis ? [] : [3, 4]); cx.stroke(); cx.setLineDash([]);
  cx.fillStyle = '#fff'; cx.font = '700 16px system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(n, p[0], p[1] + 1);
}
function items() { var s = st.s; return st.count === 'F' ? s.iF : st.count === 'E' ? s.iE : s.iV; }
function shown() { return CALM ? 99 : Math.floor((performance.now() - st.at) / 190) + 1; }
function ask() { if (!queued) { queued = true; requestAnimationFrame(tick); } }
function tick(now) {
  var more = false;
  if (anim) { var k = Math.min(1, (now - anim.t0) / anim.ms); if (k < 0) k = 0; anim.f(ease(k)); if (k < 1) more = true; else { var d = anim.done; anim = null; if (d) d(); if (anim) more = true; } }
  draw();
  if (st.count && shown() <= items().length) more = true;
  if (more) ask();
}
function run(ms, f, done) { if (CALM) { anim = null; f(1); if (done) done(); ask(); return; } anim = { t0: performance.now(), ms: ms, f: f, done: done }; ask(); }

/* ---------- words ---------- */
function say() {
  var s = st.s, F = s.iF.length, E = s.iE.length, V = s.iV.length, h = '';
  $('n-name').textContent = st.mode === 'grow' && st.depth < 0.015 ? s.flat.charAt(0).toUpperCase() + s.flat.slice(1) : s.name;
  $('c-f').textContent = F; $('c-e').textContent = E; $('c-v').textContent = V;
  $('l-f').textContent = s.curved ? (F === 1 ? 'Surface' : 'Surfaces') : 'Faces'; $('l-e').textContent = E === 1 ? 'Edge' : 'Edges'; $('l-v').textContent = s.id === 'cone' ? 'Apex' : 'Vertices';
  if (st.mode === 'look') {
    h = '<b>' + s.faces + '.</b> ' + s.what + ' ' + (s.curved ? s.note : 'Check: V − E + F = ' + V + ' − ' + E + ' + ' + F + ' = ' + (V - E + F) + '. Dashed numbers mark parts hidden at the back.');
  } else if (st.mode === 'grow') {
    if (st.depth < 0.015) h = '<b>2D: a flat ' + s.flat + '.</b> It has length and width but no depth' + (s.sides ? ', with ' + s.sides + ' sides and ' + s.sides + ' corners.' : ', and no straight sides or corners.');
    else h = '<b>3D: ' + (st.depth > 0.985 ? art(s) : 'now it has depth') + '.</b> ' + (s.id === 'sphere' ? 'A ball looks like a circle from every side, but it is solid.' : 'The ' + s.flat + ' has grown into a solid, so it has a volume as well as an area.');
  } else if (!s.tree) h = '<b>A sphere has no net.</b> It curves in every direction, so it cannot be flattened without stretching or tearing. That is why every flat map of the Earth is distorted.';
  else if (s.curved) h = '<b>The net: ' + s.faces.replace('1 curved surface', s.id === 'cone' ? '1 sector (a slice of a circle)' : '1 rectangle') + '.</b> ' + (s.id === 'cone' ? 'The curved edge of the slice is as long as the edge of the circle.' : 'The rectangle is as long as the distance round the circle.');
  else h = '<b>The net: ' + s.faces + '.</b> Tap a face with a dot to move it to another edge, and find a new net.';
  $('say').innerHTML = h;
  $('tag').textContent = st.mode === 'look' ? 'Drag to turn it' : st.mode === 'grow' ? (st.depth < 0.015 ? '2D' : '3D') : !s.tree ? 'No net' : st.t > 0.985 ? 'Flat net' : 'Folding';
}
function slider() {
  var net = st.mode === 'net', r = $('amt');
  $('slide').hidden = st.mode === 'look' || (net && !st.s.tree);
  $('amt-a').textContent = net ? 'Solid' : 'Flat 2D'; $('amt-b').textContent = net ? 'Flat net' : 'Solid 3D';
  r.setAttribute('aria-label', net ? 'How far it is unfolded' : 'How much depth it has');
  r.value = Math.round((net ? st.t : st.depth) * 100);
  r.style.setProperty('--v', r.value + '%');
  $('netbar').hidden = !net || !st.s.tree;
  $('another').hidden = !!st.s.curved;
  $('tiles').hidden = st.mode !== 'look';
}
function refresh() { slider(); say(); ask(); }

/* ---------- net collection ---------- */
function svgNet(net, size) {
  var a = bestTurn(net, 1, 1).a, c = Math.cos(a), n = Math.sin(a), q = net.map(function (f) { return f.map(function (p) { return [c * p[0] - n * p[1], -(n * p[0] + c * p[1])]; }); }), b = bounds(q);
  var w = b[2] - b[0], h = b[3] - b[1], m = Math.max(w, h) * 1.1, x = b[0] - (m - w) / 2, y = b[1] - (m - h) / 2;
  return '<svg viewBox="' + [x, y, m, m].map(function (v) { return v.toFixed(2); }).join(' ') + '" aria-hidden="true"><path stroke-width="' + (m / 40).toFixed(3) + '" d="' +
    q.map(function (f) { return 'M' + f.map(function (p) { return p[0].toFixed(2) + ' ' + p[1].toFixed(2); }).join('L') + 'Z'; }).join('') + '"/></svg>';
}
function tray(fresh) {
  var s = st.s, on = st.mode === 'net' && collectable(s);
  $('coll').hidden = !on; if (!on) return;
  var nets = allNets(s), f = found[s.id] = (found[s.id] || []).filter(function (i) { return i < nets.length; }), now = s.keys[key(flatNet(s, s.tree))];
  if (now !== undefined && f.indexOf(now) < 0) { f.push(now); keep(); fresh = now; }
  $('coll-h').textContent = f.length === nets.length ? 'All ' + nets.length + ' nets of ' + art(s) + ' found' : 'You have found ' + f.length + ' of the ' + nets.length + ' nets of ' + art(s);
  $('all').hidden = f.length === nets.length;
  $('coll-l').innerHTML = nets.map(function (n, i) {
    var got = f.indexOf(i) >= 0;
    return got ? '<button type="button" data-i="' + i + '" class="' + (i === now ? 'on' : '') + (i === fresh ? ' new' : '') + '" aria-label="Net ' + (i + 1) + '"' + (i === now ? ' aria-current="true"' : '') + '>' + svgNet(n.net) + '</button>' : '<span class="q" aria-label="Not found yet">?</span>';
  }).join('');
}
function art(s) { return (/^[aeiou]/i.test(s.name) ? 'an ' : 'a ') + s.name.toLowerCase(); }
function setTree(tree) {
  st.s.tree = tree; aim(); tray();
  run(620, function (k) { st.t = mix(0.72, 1, k); slider(); }, refresh); say();
}
function another() {
  var s = st.s, i, k0 = key(flatNet(s, s.tree));
  if (collectable(s)) { /* prefer one not found yet */
    var nets = allNets(s), f = found[s.id] || [], left = seq(nets.length).filter(function (i) { return f.indexOf(i) < 0; });
    if (!left.length) left = seq(nets.length).filter(function (i) { return nets[i].key !== k0; });
    setTree(nets[left[Math.floor(Math.random() * left.length)]].tree.slice()); return;
  }
  for (i = 0; i < 400; i++) {
    var e = seq(s.E.length).sort(function () { return Math.random() - 0.5; }), pick = [];
    e.forEach(function (k) { if (spans(s, pick.concat(k))) pick.push(k); });
    var net = flatNet(s, pick);
    if (clean(net) && key(net) !== k0) { setTree(pick); return; }
  }
}
function moveFace(i) {
  var s = st.s; if (s.curved) return;
  if (degrees(s)[i] !== 1) { $('say').innerHTML = '<b>That face is holding others in place.</b> Tap a face with a dot instead.'; return; }
  var mine = seq(s.m.F[i].length).map(function (j) { return s.E.indexOf(edgeOf(s, i, j)); }), cur = mine.filter(function (k) { return s.tree.indexOf(k) >= 0; })[0], at = mine.indexOf(cur);
  for (var d = 1; d < mine.length; d++) {
    var tree = s.tree.filter(function (k) { return k !== cur; }).concat(mine[(at + d) % mine.length]);
    if (clean(flatNet(s, tree))) { setTree(tree); return; }
  }
  $('say').innerHTML = '<b>That face has nowhere else to go</b> without covering another one. Try a different face.';
}

/* ---------- printing ---------- */
function printNet() {
  var s = st.s, net = flatNet(s, s.tree), m = s.m, tabs = [], deep = 0.3 * (s.curved ? 0.7 : 1), MM = [176, 226];
  var inTree = {}; s.tree.forEach(function (k) { inTree[k] = 1; });
  s.E.forEach(function (e, k) {
    if (inTree[k]) return;
    var sides = [e.a, e.b]; if (s.curved && m.G[e.b] === 1) sides = [e.b, e.a];
    for (var d = deep; d > 0.1; d *= 0.7) for (var z = 0; z < 2; z++) {
      var f = sides[z], F = m.F[f], i = F.indexOf(e.p), j = F.indexOf(e.q); if ((i + 1) % F.length !== j) { var q = i; i = j; j = q; }
      var a = net[f][i], b = net[f][j], c = centre(net[f]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, nx = uy, ny = -ux;
      if ((c[0] - a[0]) * nx + (c[1] - a[1]) * ny > 0) { nx = -nx; ny = -ny; }
      var g = Math.min(d * 0.7, l * 0.28), tab = [a, b, [b[0] - ux * g + nx * d, b[1] - uy * g + ny * d], [a[0] + ux * g + nx * d, a[1] + uy * g + ny * d]];
      if (net.every(function (o) { return apart(tab, o, 1e-3); }) && tabs.every(function (o) { return apart(tab, o, 1e-3); })) { tabs.push(tab); return; }
    }
  });
  var all = net.concat(tabs), T = bestTurn(all, MM[0], MM[1]), c = Math.cos(T.a), n = Math.sin(T.a), k = Math.min(T.k, 45);
  function r(p) { return [(c * p[0] - n * p[1]) * k, -(n * p[0] + c * p[1]) * k]; }
  function d(f) { return 'M' + f.map(function (p) { p = r(p); return p[0].toFixed(2) + ' ' + p[1].toFixed(2); }).join('L'); }
  var b = bounds(all.map(function (f) { return f.map(r); })), w = b[2] - b[0] + 2, h = b[3] - b[1] + 2, cut = '', fold = '';
  s.E.forEach(function (e, i) {
    [e.a, e.b].forEach(function (f, z) { var F = m.F[f], g = [net[f][F.indexOf(e.p)], net[f][F.indexOf(e.q)]]; if (inTree[i]) { if (!z && !e.soft) fold += d(g); } else cut += d(g); });
  });
  $('sheet').innerHTML = '<h2>Net of ' + art(s) + '</h2><p>Cut along the solid outline, including the grey tabs. Fold along every dashed line and where the tabs begin. Glue the tabs inside.</p><svg style="width:' + w.toFixed(1) + 'mm;height:' + h.toFixed(1) + 'mm" viewBox="' + [b[0] - 1, b[1] - 1, w, h].map(function (v) { return v.toFixed(2); }).join(' ') + '"><path d="' +
    tabs.map(function (t) { return d(t) + 'Z'; }).join('') + '" fill="#e6e6e6" stroke="#000" stroke-width=".35"/><path d="' + net.map(function (f) { return d(f) + 'Z'; }).join('') + '" fill="#fff"/><path d="' + cut + '" fill="none" stroke="#000" stroke-width=".45" stroke-linecap="round"/><path d="' + fold + '" fill="none" stroke="#000" stroke-width=".35" stroke-dasharray="2 1.6"/></svg><p>' + location.hostname + location.pathname + '</p>';
}

/* ---------- controls ---------- */
function choose(id, quiet) {
  var s = S[id]; if (!s) return;
  st.s = s; st.count = null; anim = null; marks(); aim();
  document.querySelectorAll('#pick button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.s === id)); });
  var on = document.querySelector('#pick [aria-pressed=true]'), row = $('pick'); if (on && row.scrollWidth > row.clientWidth) row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  st.depth = 1; st.t = st.mode === 'net' ? 1 : 0;
  tray(); refresh(); if (!quiet) { link(); if (st.mode !== 'look') play(); }
}
function mode(m, quiet) {
  st.mode = m; st.count = null; anim = null; marks();
  document.querySelectorAll('#modes button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.m === m)); });
  st.depth = 1; st.t = m === 'net' ? 1 : 0; aim(); tray(); refresh(); if (!quiet) { link(); play(); }
}
function play() {
  if (st.mode === 'grow') run(1700, function (k) { st.depth = k; slider(); say(); }, refresh);
  if (st.mode === 'net' && st.s.tree) run(1500, function (k) { st.t = k; slider(); }, refresh);
}
function link() { try { history.replaceState(null, '', '#' + st.s.id + (st.mode === 'look' ? '' : '-' + st.mode)); } catch (e) { /* file: */ } }
function marks() { document.querySelectorAll('#tiles button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.c === st.count)); }); }
function count(c) { st.count = st.count === c ? null : c; st.at = performance.now(); marks(); ask(); }

$('pick').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) choose(b.dataset.s); });
$('modes').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) mode(b.dataset.m); });
$('tiles').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) count(b.dataset.c); });
$('another').addEventListener('click', another);
$('all').addEventListener('click', function () { found[st.s.id] = seq(allNets(st.s).length); keep(); tray(); });
$('coll-l').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) setTree(allNets(st.s)[+b.dataset.i].tree.slice()); });
$('amt').addEventListener('input', function () { anim = null; var v = this.value / 100; if (st.mode === 'net') st.t = v; else st.depth = v; refresh(); });
$('print').addEventListener('click', function () { printNet(); document.body.classList.add('pnet'); window.print(); });
window.addEventListener('afterprint', function () { document.body.classList.remove('pnet'); });
$('chart-print').addEventListener('click', function () { document.body.classList.remove('pnet'); window.print(); });
document.querySelectorAll('[data-show]').forEach(function (b) { b.addEventListener('click', function () { choose(b.dataset.show); $('lab').scrollIntoView({ behavior: CALM ? 'auto' : 'smooth', block: 'start' }); }); });

var drag = null;
cv.addEventListener('pointerdown', function (e) { drag = [e.clientX, e.clientY, 0]; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* old browser */ } });
cv.addEventListener('pointermove', function (e) {
  if (!drag) return;
  var dx = e.clientX - drag[0], dy = e.clientY - drag[1]; drag[0] = e.clientX; drag[1] = e.clientY; drag[2] += Math.abs(dx) + Math.abs(dy);
  if (st.mode === 'net' && st.t > 0.985) return;
  st.yaw += dx * 0.01; st.pitch = Math.max(-1.45, Math.min(1.45, st.pitch + dy * 0.01)); ask();
});
cv.addEventListener('pointerup', function (e) {
  var d = drag; drag = null; if (!d || st.mode !== 'net') return;
  if (d[2] > 8) { aim(); return; }
  if (st.t < 0.985 || anim) return;
  var b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
  for (var i = hits.length - 1; i >= 0; i--) if (inside(hits[i][1], x, y)) { moveFace(hits[i][0]); return; }
});
cv.addEventListener('pointercancel', function () { drag = null; });
cv.addEventListener('keydown', function (e) {
  var k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!k) return;
  e.preventDefault(); st.yaw += k[0] * 0.15; st.pitch = Math.max(-1.45, Math.min(1.45, st.pitch + k[1] * 0.15)); ask();
});
function inside(r, x, y) { var c = false; for (var i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; }

function size() {
  var b = cv.getBoundingClientRect(), d = Math.min(2.5, window.devicePixelRatio || 1);
  if (!b.width || (b.width === W && b.height === H)) return;
  W = b.width; H = b.height; cv.width = Math.round(W * d); cv.height = Math.round(H * d); cx.setTransform(d, 0, 0, d, 0, 0); aim(); draw();
}
if (window.ResizeObserver) new ResizeObserver(size).observe(cv); else window.addEventListener('resize', size);
function start(h) { var p = /^(.*?)(?:-(net|grow))?$/.exec(h || ''); st.mode = 'look'; mode(p[2] || 'look', true); choose(S[p[1]] ? p[1] : 'cube', true); if (st.mode === 'look') { st.count = 'F'; st.at = -1e6; marks(); ask(); } /* show what a tap does */ }
window.addEventListener('hashchange', function () { start(location.hash.slice(1)); });
start(location.hash.slice(1) || document.body.dataset.start); size();
window.shapesLab = { S: S, allNets: allNets, flatNet: flatNet, clean: clean, printNet: printNet, st: st, count: count };
})();
