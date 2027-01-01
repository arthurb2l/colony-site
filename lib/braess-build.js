/* Build a road network: selfish traffic (Wardrop equilibrium) on a network you draw,
   plus a Braess detector that closes each road in turn. Each road takes a + cars/c minutes. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var MAXJ = 7, MAXE = 16, MAXP = 240, W = 600, HGT = 400;
  var BUSY = [0, 50, 100, 200];
  var $ = function (id) { return document.getElementById(id); };
  var svg = $('net');
  var nodes = [], edges = [], N = 4000;
  var sel = null; // {t:'n'|'e', i}
  var state = null, roadEls = [], carEls = null, cars = [], small = false;
  var cache = {}, hide = false;

  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function mins(v) { return v.toFixed(1) + ' min'; }
  function nodeName(i) { return i === 0 ? 'Home' : i === 1 ? 'Work' : String.fromCharCode(63 + i); }
  function roadName(e) { return nodeName(e.u) + '\u00a0→\u00a0' + nodeName(e.v); }
  function rule(e) {
    if (!e.c) return e.a + ' min';
    var per = 'cars ÷ ' + e.c;
    return e.a ? e.a + ' + ' + per : per;
  }
  function tileSet(id, v) { var b = $(id); b.textContent = v == null ? '–' : v.toFixed(1); if (v != null) { var u = document.createElement('span'); u.textContent = ' min'; b.appendChild(u); } }

  /* ---------- solver ---------- */
  function paths(op) {
    var adj = [], out = [];
    for (var i = 0; i < nodes.length; i++) adj.push([]);
    edges.forEach(function (e, j) { if (op[j]) adj[e.u].push([e.v, j]); });
    var seen = {}; seen[0] = true;
    (function dfs(u, p) {
      if (out.length >= MAXP) return;
      if (u === 1) { out.push(p.slice()); return; }
      adj[u].forEach(function (vj) {
        if (seen[vj[0]]) return;
        seen[vj[0]] = true; p.push(vj[1]); dfs(vj[0], p); p.pop(); seen[vj[0]] = false;
      });
    })(0, []);
    return out;
  }
  function slope(e) { return e.c ? 1 / e.c : 0; }
  // so=false: selfish equilibrium; so=true: best for everyone (marginal costs)
  function solve(P, n, so) {
    var m = edges.length, k = so ? 2 : 1, np = P.length;
    var A = edges.map(function (e) { return e.a; }), B = edges.map(slope);
    var f = [], x = [], i, e;
    for (i = 0; i < np; i++) f.push(n / np);
    for (e = 0; e < m; e++) x.push(0);
    for (i = 0; i < np; i++) P[i].forEach(function (q) { x[q] += f[i]; });
    function pcost(p) { var c = 0; for (var q = 0; q < p.length; q++) c += A[p[q]] + k * B[p[q]] * x[p[q]]; return c; }
    var inP = P.map(function (p) { var o = new Uint8Array(m); p.forEach(function (q) { o[q] = 1; }); return o; });
    for (var it = 0; it < 4000; it++) {
      var pc = P.map(pcost), b = 0;
      for (i = 1; i < np; i++) if (pc[i] < pc[b]) b = i;
      var gap = 0;
      for (i = 0; i < np; i++) {
        if (i === b || f[i] <= 0) continue;
        var d = pcost(P[i]) - pcost(P[b]);
        if (d <= 0) continue;
        if (d > gap) gap = d;
        var h = 0;
        for (e = 0; e < m; e++) if (inP[i][e] !== inP[b][e]) h += k * B[e];
        var step = h > 0 ? Math.min(f[i], d / h) : f[i];
        f[i] -= step; f[b] += step;
        P[i].forEach(function (q) { x[q] -= step; });
        P[b].forEach(function (q) { x[q] += step; });
      }
      if (gap < 1e-6) break;
    }
    var tot = 0;
    for (e = 0; e < m; e++) tot += x[e] * (A[e] + B[e] * x[e]);
    k = 1;
    return { f: f, x: x, pc: P.map(pcost), avg: n > 0 ? tot / n : 0, P: P };
  }
  function sig(op, n, so) { return (so ? 's' : 'u') + n + ':' + op.map(function (o) { return o ? 1 : 0; }).join(''); }
  function ue(op, n, so) {
    var key = sig(op, n, so);
    if (key in cache) return cache[key];
    var P = paths(op), r = P.length ? solve(P, n, so) : null;
    cache[key] = r;
    return r;
  }
  function openMask() { return edges.map(function (e) { return e.open; }); }
  function allOpen() { return edges.map(function () { return true; }); }
  function best(n) {
    var m = edges.length, out = null, mask, j;
    if (m <= 12) {
      for (mask = 0; mask < (1 << m); mask++) {
        var op = [], c = 0;
        for (j = 0; j < m; j++) { var shut = (mask >> j) & 1; op.push(!shut); c += shut; }
        var r = ue(op, n);
        if (!r) continue;
        if (!out || r.avg < out.avg - 1e-6 || (Math.abs(r.avg - out.avg) <= 1e-6 && c < out.c)) out = { avg: r.avg, op: op, c: c };
      }
      return out;
    }
    // many roads: close the most helpful road, again and again
    var cur = allOpen(), cr = ue(cur, n);
    if (!cr) return null;
    out = { avg: cr.avg, op: cur.slice(), c: 0 };
    for (;;) {
      var bj = -1, bv = out.avg - 1e-6;
      for (j = 0; j < m; j++) if (cur[j]) { cur[j] = false; var rr = ue(cur, n); if (rr && rr.avg < bv) { bv = rr.avg; bj = j; } cur[j] = true; }
      if (bj < 0) break;
      cur[bj] = false; out = { avg: bv, op: cur.slice(), c: out.c + 1 };
    }
    return out;
  }

  /* ---------- network editing ---------- */
  function edgeIndex(u, v) { for (var j = 0; j < edges.length; j++) if (edges[j].u === u && edges[j].v === v) return j; return -1; }
  function changed() { cache = {}; draw(); update(); }
  function setNet(ns, es) { nodes = ns; edges = es; sel = null; hide = false; changed(); }
  function classic() {
    setNet([{ x: 50, y: 200 }, { x: 550, y: 200 }, { x: 300, y: 65 }, { x: 300, y: 335 }],
      [{ u: 0, v: 2, a: 0, c: 100, open: true }, { u: 2, v: 1, a: 45, c: 0, open: true }, { u: 0, v: 3, a: 45, c: 0, open: true }, { u: 3, v: 1, a: 0, c: 100, open: true }, { u: 2, v: 3, a: 0, c: 0, open: true }]);
  }
  function empty() {
    setNet([{ x: 50, y: 200 }, { x: 550, y: 200 }], []);
    say('Tap empty space to add a junction, or tap Home and then Work to add a road between them.');
  }
  function rnd(k) { return Math.floor(Math.random() * k); }
  // busy roads start near zero, fixed roads are long, links between junctions are short
  function randRoad(i, j) {
    var c = BUSY[rnd(4)], a;
    if (i > 1 && j > 1) { a = 5 * rnd(2); c = [0, 0, 200][rnd(3)]; }
    else if (c) a = 5 * rnd(3);
    else a = 5 * (4 + rnd(6));
    return { u: i, v: j, a: a, c: c, open: true };
  }
  function surprise() {
    var layouts = [[[300, 65], [300, 335]], [[230, 75], [380, 325]], [[230, 325], [380, 75]],
      [[200, 75], [400, 75], [300, 330]], [[200, 325], [400, 325], [300, 70]], [[190, 80], [300, 325], [420, 100]], [[200, 300], [320, 70], [420, 310]]];
    for (var tries = 0; tries < 20000; tries++) {
      var lay = layouts[rnd(layouts.length)], ns = [{ x: 50, y: 200 }, { x: 550, y: 200 }], i, j;
      lay.forEach(function (s) { ns.push({ x: s[0], y: s[1] }); });
      var es = [];
      for (i = 0; i < ns.length; i++) for (j = 0; j < ns.length; j++) {
        if (i === j || j === 0 || i === 1 || (i === 0 && j === 1)) continue;
        var dx = ns[j].x - ns[i].x;
        if (dx < -10) continue;
        if (Math.random() < (Math.abs(dx) <= 10 ? 0.6 : 0.75)) {
          if (Math.abs(dx) <= 10 && es.some(function (e) { return e.u === j && e.v === i; })) continue;
          es.push(randRoad(i, j));
        }
      }
      if (es.length < 5 || es.length > 8) continue;
      nodes = ns; edges = es; cache = {};
      var op = allOpen(), base = ue(op, 4000);
      if (!base || base.P.length < 3) continue;
      // almost every road should carry someone, and closing one should help by a clear margin
      if (base.x.filter(function (v) { return v < 1; }).length > 1) continue;
      var found = false;
      for (j = 0; j < es.length && !found; j++) { op[j] = false; var r = ue(op, 4000); if (r && r.avg < base.avg - 3) found = true; op[j] = true; }
      if (!found) continue;
      N = 4000; $('cars').value = N; $('carsv').textContent = fmt(N);
      sel = null; hide = true; changed();
      say('A random town with a hidden paradox: one road here makes every drive longer. Close roads until you find it, or reveal the detector.');
      return;
    }
    classic();
  }
  function addNode(x, y) {
    if (nodes.length - 2 >= MAXJ) { say('That is the most junctions this page can handle (' + MAXJ + ').'); return; }
    nodes.push({ x: clampX(x), y: clampY(y) });
    sel = { t: 'n', i: nodes.length - 1 };
    changed();
  }
  function addEdge(u, v) {
    if (u === v) return;
    var j = edgeIndex(u, v);
    if (j >= 0) { sel = { t: 'e', i: j }; draw(); update(); return; }
    if (v === 0) { say('Roads cannot lead into Home: drivers only leave it.'); return; }
    if (u === 1) { say('Roads cannot leave Work: drivers stop there.'); return; }
    if (edges.length >= MAXE) { say('That is the most roads this page can handle (' + MAXE + ').'); return; }
    edges.push({ u: u, v: v, a: 0, c: 100, open: true });
    sel = { t: 'e', i: edges.length - 1 };
    changed();
  }
  function delEdge(j) { edges.splice(j, 1); sel = null; changed(); }
  function delNode(i) {
    if (i < 2) return;
    edges = edges.filter(function (e) { return e.u !== i && e.v !== i; });
    edges.forEach(function (e) { if (e.u > i) e.u--; if (e.v > i) e.v--; });
    nodes.splice(i, 1); sel = null; changed();
  }
  function clampX(x) { return Math.max(30, Math.min(W - 30, Math.round(x))); }
  function clampY(y) { return Math.max(30, Math.min(HGT - 30, Math.round(y))); }

  /* ---------- drawing ---------- */
  function geom(e) {
    var A = nodes[e.u], B = nodes[e.v];
    var x1 = A.x, y1 = A.y, x2 = B.x, y2 = B.y;
    var mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    var c = edgeIndex(e.v, e.u) >= 0 ? 26 : 0, cx = mx - dy / len * c, cy = my + dx / len * c;
    return { at: function (t) { var u = 1 - t; return [u * u * x1 + 2 * u * t * cx + t * t * x2, u * u * y1 + 2 * u * t * cy + t * t * y2]; },
      d: 'M' + x1 + ' ' + y1 + 'Q' + cx + ' ' + cy + ' ' + x2 + ' ' + y2 };
  }
  function draw() {
    small = svg.parentNode.clientWidth > 0 && svg.parentNode.clientWidth < 520;
    svg.textContent = '';
    var dsc = el('desc', {}, svg); dsc.textContent = 'Your road network: ' + (nodes.length - 2) + ' junctions and ' + edges.length + ' roads. Wider roads carry more cars.';
    el('rect', { x: 0, y: 0, width: W, height: HGT, fill: 'transparent', 'class': 'bg-hit' }, svg);
    var gRoads = el('g', {}, svg);
    carEls = el('g', { 'pointer-events': 'none' }, svg);
    var gLabels = el('g', { 'pointer-events': 'none' }, svg);
    roadEls = edges.map(function (e, j) {
      var g = geom(e);
      var isSel = sel && sel.t === 'e' && sel.i === j;
      var grp = el('g', { 'class': 'rd-g' + (isSel ? ' sel' : ''), tabindex: 0, role: 'button', 'aria-label': 'Road ' + roadName(e) + ', ' + rule(e) }, gRoads);
      var base = el('path', { d: g.d, 'class': 'rd rd-base', 'stroke-width': small ? 22 : 16 }, grp);
      var line = el('path', { d: g.d, 'class': 'rd', 'stroke-width': 4 }, grp);
      var p = g.at(0.6), q = g.at(0.64), ang = Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI;
      var arrow = el('path', { d: 'M-6 -6L4 0L-6 6', fill: 'none', 'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', transform: 'translate(' + p[0] + ' ' + p[1] + ') rotate(' + ang + ')' }, grp);
      el('path', { d: g.d, 'class': 'rd-hit', 'data-e': j }, grp);
      grp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pickEdge(j); } });
      var lp = g.at(0.42);
      var lg = el('g', { transform: 'translate(' + lp[0].toFixed(1) + ' ' + lp[1].toFixed(1) + ')' }, gLabels);
      var bg = el('rect', { x: -40, y: small ? -17 : -19, width: 80, height: small ? 34 : 38, rx: 8, 'class': 'lab-bg' + (isSel ? ' sel' : '') }, lg);
      var t1 = el('text', { y: small ? 7 : -3, 'text-anchor': 'middle', 'class': small ? 'lab-big' : 'lab-t' }, lg);
      var t2 = small ? null : el('text', { y: 13, 'text-anchor': 'middle', 'class': 'lab-s' }, lg);
      return { g: g, line: line, arrow: arrow, t1: t1, t2: t2, bg: bg, lg: lg, bx: lp[0], by: lp[1], w: 80 };
    });
    nodes.forEach(function (n, i) {
      var end = i < 2, isSel = sel && sel.t === 'n' && sel.i === i;
      var g = el('g', { 'class': 'nd-g' + (isSel ? ' sel' : ''), tabindex: 0, role: 'button', 'aria-label': (end ? '' : 'Junction ') + nodeName(i) }, svg);
      el('circle', { cx: n.x, cy: n.y, r: small ? 46 : 34, 'class': 'nd-hit', 'data-n': i }, g);
      var rr = (end ? 26 : 18) * (small ? 1.45 : 1);
      if (isSel) el('circle', { cx: n.x, cy: n.y, r: rr + 7, 'class': 'nd-ring' }, g);
      el('circle', { cx: n.x, cy: n.y, r: rr, 'class': end ? 'nd-end' : 'nd' }, g);
      var t = el('text', { x: n.x, y: n.y, 'class': 'nd-t', style: 'font-size:' + (end ? (small ? 19 : 13) : (small ? 26 : 15)) + 'px' }, g); t.textContent = nodeName(i);
      g.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); tapNode(i); } });
    });
  }

  // push overlapping road labels apart, and off the junctions
  function placeLabels() {
    var h = small ? 36 : 40, L = roadEls.map(function (R) { return { x: R.bx, y: R.by, w: R.w + 6 }; }), k, i, j;
    var nr = small ? 44 : 30;
    for (k = 0; k < 60; k++) {
      var moved = false;
      for (i = 0; i < L.length; i++) {
        for (j = i + 1; j < L.length; j++) {
          var a = L[i], b = L[j], ox = (a.w + b.w) / 2 - Math.abs(a.x - b.x), oy = h - Math.abs(a.y - b.y);
          if (ox > 0 && oy > 0) {
            moved = true;
            if (ox < oy) { var sx = (a.x < b.x ? -1 : 1) * ox / 2; a.x += sx; b.x -= sx; }
            else { var sy = (a.y < b.y || (a.y === b.y && i < j) ? -1 : 1) * oy / 2; a.y += sy; b.y -= sy; }
          }
        }
        nodes.forEach(function (n) {
          var a = L[i], ox = a.w / 2 + nr - Math.abs(a.x - n.x), oy = h / 2 + nr - Math.abs(a.y - n.y);
          if (ox > 0 && oy > 0) { moved = true; if (ox < oy) a.x += (a.x < n.x ? -1 : 1) * ox; else a.y += (a.y < n.y ? -1 : 1) * oy; }
        });
        L[i].x = Math.max(L[i].w / 2 + 2, Math.min(W - L[i].w / 2 - 2, L[i].x));
        L[i].y = Math.max(h / 2 + 2, Math.min(HGT - h / 2 - 2, L[i].y));
      }
      if (!moved) break;
    }
    roadEls.forEach(function (R, i) { R.lg.setAttribute('transform', 'translate(' + L[i].x.toFixed(1) + ' ' + L[i].y.toFixed(1) + ')'); });
  }

  function update() {
    var op = openMask(), r = ue(op, N), all = edges.length ? ue(allOpen(), N) : null;
    state = r;
    var v = $('verdict');
    edges.forEach(function (e, j) {
      var R = roadEls[j], x = r ? r.x[j] : 0, t = e.a + slope(e) * x;
      R.line.setAttribute('class', 'rd ' + (!e.open ? 'rd-shut' : e.c ? 'rd-town' : 'rd-fix'));
      R.line.setAttribute('stroke-width', e.open && r ? (2.5 + 9.5 * x / N).toFixed(2) : 3);
      R.line.style.opacity = e.open && x < 0.5 ? 0.5 : '';
      R.arrow.setAttribute('stroke', !e.open ? 'var(--bad)' : e.c ? 'var(--acc)' : 'var(--fix)');
      var s2;
      if (!e.open) s2 = 'closed';
      else if (!r) s2 = Math.round(e.a) + 'm';
      else s2 = (small ? '' : (x < 0.5 ? 'empty' : fmt(x) + ' cars') + ' · ') + Math.round(t) + 'm';
      if (small) { R.t1.textContent = s2; R.t1.setAttribute('class', e.open ? 'lab-big' : 'lab-big x'); }
      else { R.t1.textContent = rule(e); R.t2.textContent = s2; R.t2.setAttribute('class', e.open ? 'lab-s' : 'lab-x'); }
      var w = small ? s2.length * 11 + 18 : Math.max(R.t1.textContent.length * 7.6, s2.length * 6.9) + 18;
      R.bg.setAttribute('width', w.toFixed(0)); R.bg.setAttribute('x', (-w / 2).toFixed(0)); R.w = w;
    });
    placeLabels();
    // routes
    var tb = $('routes'); tb.textContent = '';
    if (r) {
      var order = r.P.map(function (p, i) { return i; }).sort(function (a, b) { return r.f[b] - r.f[a] || r.pc[a] - r.pc[b]; });
      order.slice(0, 12).forEach(function (i) {
        var names = [nodeName(0)];
        r.P[i].forEach(function (q) { names.push(nodeName(edges[q].v)); });
        var tr = document.createElement('tr');
        if (r.f[i] < 0.5) tr.className = 'unused';
        [names.join(' → '), fmt(r.f[i]), r.pc[i].toFixed(1)].forEach(function (s) { var td = document.createElement('td'); td.textContent = s; tr.appendChild(td); });
        tb.appendChild(tr);
      });
      if (order.length > 12) { var tr2 = document.createElement('tr'); tr2.className = 'unused'; var td2 = document.createElement('td'); td2.colSpan = 3; td2.textContent = '…and ' + (order.length - 12) + ' more routes that nobody uses'; tr2.appendChild(td2); tb.appendChild(tr2); }
    }
    // tiles and verdict
    var B = all ? best(N) : null, so = all ? ue(allOpen(), N, true) : null;
    tileSet('t-now', r ? r.avg : null);
    if (hide && r && B && r.avg <= B.avg + 1e-6) hide = false;
    tileSet('t-best', B && !hide ? B.avg : null);
    if (hide) $('t-best').textContent = '?';
    tileSet('t-so', so ? so.avg : null);
    var cls = 'verdict', txt;
    if (!r) {
      txt = all ? 'Your closures cut Home off from Work. Reopen a road.' : 'There is no way from Home to Work yet. Add roads that join them, through junctions if you like.';
      cls += ' worse';
    } else {
      var closed = edges.filter(function (e) { return !e.open; }).length;
      txt = 'Every driver takes ' + mins(r.avg) + '. ';
      if (B && r.avg <= B.avg + 1e-6 && B.avg < all.avg - 0.05) { txt += 'No set of closures does better: that is ' + mins(all.avg - r.avg) + ' saved for everyone.'; cls += ' win'; }
      else if (hide && B && B.avg < r.avg - 0.05) txt += 'The right closure would save everyone ' + mins(r.avg - B.avg) + '. Which road is it?';
      else if (B && B.avg < r.avg - 0.05) {
        var diffs = [];
        edges.forEach(function (e, j) { if (e.open !== B.op[j]) diffs.push((B.op[j] ? 'reopen ' : 'close ') + roadName(e)); });
        var act = diffs.length <= 3 ? diffs.join(' and ').replace(/ and (close|reopen) /g, function (m0, w) { return diffs.every(function (d) { return d.indexOf(w) === 0; }) ? ' and ' : m0; }) : 'make ' + diffs.length + ' changes';
        txt += act.charAt(0).toUpperCase() + act.slice(1) + ', and everyone gets there ' + mins(r.avg - B.avg) + ' sooner.';
      }
      else if (closed && r.avg > all.avg + 0.05) { txt += 'Your closures cost everyone ' + mins(r.avg - all.avg) + '.'; cls += ' worse'; }
      else txt += 'No closure helps here: every road is earning its place' + (so && all.avg > so.avg + 0.05 ? ', even though a planner could do ' + mins(all.avg - so.avg) + ' better.' : '.');
      if (so && all.avg > so.avg + 0.05) txt += ' Price of anarchy: ' + (all.avg / so.avg).toFixed(2) + '.';
    }
    v.className = cls; v.textContent = txt;
    $('bestbtn').disabled = hide || !B || B.avg >= (r ? r.avg : Infinity) - 1e-6;
    $('reopen').disabled = !edges.some(function (e) { return !e.open; });
    detector(r, op);
    editor();
    saveHash();
    resetCars();
  }

  /* ---------- detector ---------- */
  function ranges(flags) {
    var out = [], cur = null;
    flags.forEach(function (h, i) { var n = 250 * (i + 1); if (h && !cur) cur = [n, n]; if (h) cur[1] = n; if (!h && cur) { out.push(cur); cur = null; } });
    if (cur) out.push(cur);
    return out;
  }
  function detector(r, op) {
    var ol = $('det'); ol.textContent = '';
    roadEls.forEach(function (R) { R.bg.classList.remove('hurt'); });
    if (hide && r) {
      $('detlead').textContent = 'The detector knows which road hurts. Try to find it yourself first.';
      var li0 = document.createElement('li'), rb = document.createElement('button');
      rb.type = 'button'; rb.textContent = 'Reveal the detector'; rb.className = 'reveal';
      rb.addEventListener('click', function () { hide = false; update(); });
      li0.appendChild(rb); ol.appendChild(li0); return;
    }
    if (!edges.length) { $('detlead').textContent = 'Add some roads and the detector will test each one.'; return; }
    if (!r) { $('detlead').textContent = 'Drivers need a way from Home to Work before the detector can test anything.'; return; }
    $('detlead').textContent = 'What happens to everyone\'s drive, with ' + fmt(N) + ' drivers, if you ' + (edges.some(function (e) { return !e.open; }) ? 'change one road from how it is now.' : 'close one road.');
    var rows = edges.map(function (e, j) {
      var o2 = op.slice(); o2[j] = !o2[j];
      var r2 = ue(o2, N);
      var row = { j: j, e: e, d: r2 ? r2.avg - r.avg : null };
      if (e.open && r2) {
        var flags = [];
        for (var n = 250; n <= 10000; n += 250) {
          var a = ue(op, n), b = ue(o2, n);
          flags.push(!!(a && b && b.avg < a.avg - 0.05));
        }
        row.win = ranges(flags);
      }
      return row;
    });
    rows.sort(function (a, b) { var da = a.d == null ? 1e9 : a.d, db = b.d == null ? 1e9 : b.d; return da - db; });
    rows.forEach(function (row) {
      var e = row.e, li = document.createElement('li'), kind, msg;
      if (row.d == null) { kind = 'need'; msg = 'Home would be cut off from Work.'; }
      else if (!e.open) { kind = row.d < -0.05 ? 'good' : row.d > 0.05 ? 'bad' : 'idle'; msg = 'Closed now. Reopening it: ' + (Math.abs(row.d) < 0.05 ? 'no change.' : 'everyone ' + mins(Math.abs(row.d)) + (row.d < 0 ? ' sooner.' : ' later.')); }
      else if (row.d < -0.05) { kind = 'bad'; roadEls[row.j].bg.classList.add('hurt'); msg = 'Close it and everyone arrives ' + mins(-row.d) + ' sooner.'; }
      else if (row.d > 0.05) { kind = 'good'; msg = 'Close it and everyone arrives ' + mins(row.d) + ' later.'; }
      else { kind = 'idle'; msg = state && state.x[row.j] < 0.5 ? 'Nobody uses it right now.' : 'Closing it changes nothing.'; }
      li.className = 'det-i k-' + kind + (sel && sel.t === 'e' && sel.i === row.j ? ' sel' : '');
      var b = document.createElement('button'); b.type = 'button'; b.className = 'det-name';
      b.textContent = roadName(e); b.setAttribute('aria-label', 'Select road ' + roadName(e));
      b.addEventListener('click', function () { pickEdge(row.j); });
      var tag = document.createElement('span'); tag.className = 'tag ' + ({ bad: 'bad', good: 'good', idle: 'idle', need: 'need' })[kind];
      tag.textContent = e.open ? ({ bad: 'hurts', good: 'helps', idle: 'no effect', need: 'needed' })[kind] : ({ bad: 'keep shut', good: 'reopen', idle: 'no effect', need: 'needed' })[kind];
      var rl = document.createElement('span'); rl.className = 'det-rule'; rl.textContent = rule(e);
      var p = document.createElement('p'); p.className = 'det-msg'; p.textContent = msg;
      if (row.win) {
        var w = document.createElement('span'); w.className = 'det-win';
        w.textContent = row.win.length ? ' Closing it helps with ' + row.win.map(function (g) { return g[0] === g[1] ? fmt(g[0]) : fmt(g[0]) + ' to ' + fmt(g[1]); }).join(' or ') + ' drivers.' : ' Closing it never helps, whatever the crowd.';
        if (row.win.length && kind !== 'bad') w.className += ' hidden-p';
        p.appendChild(w);
      }
      li.appendChild(b); li.appendChild(tag); li.appendChild(rl); li.appendChild(p);
      ol.appendChild(li);
    });
  }

  /* ---------- editor ---------- */
  function editor() {
    var en = sel && sel.t === 'e', nn = sel && sel.t === 'n';
    $('ed-none').hidden = en || nn; $('ed-road').hidden = !en; $('ed-node').hidden = !nn;
    if (en) {
      var e = edges[sel.i], x = state ? state.x[sel.i] : 0;
      $('ed-h').textContent = 'Road ' + roadName(e);
      $('ed-rule').textContent = rule(e) + (e.open ? (state ? ' · ' + fmt(x) + ' cars · takes ' + mins(e.a + slope(e) * x) : '') : ' · closed');
      $('a-v').textContent = e.a + ' min';
      $('a-dn').disabled = e.a <= 0; $('a-up').disabled = e.a >= 90;
      var ch = $('chips'); ch.textContent = '';
      BUSY.forEach(function (c) {
        var b = document.createElement('button'); b.type = 'button';
        b.textContent = c ? '÷ ' + c : 'Never';
        b.setAttribute('aria-label', c ? 'One more minute for every ' + c + ' cars' : 'Never slows down');
        b.setAttribute('aria-pressed', e.c === c ? 'true' : 'false');
        b.addEventListener('click', function () { e.c = c; changed(); });
        ch.appendChild(b);
      });
      $('ed-shut').textContent = e.open ? 'Close road' : 'Reopen road';
      $('ed-rev').disabled = edgeIndex(e.v, e.u) >= 0 || e.u === 0 || e.v === 1;
    } else if (nn) {
      $('ed-h').textContent = sel.i < 2 ? nodeName(sel.i) : 'Junction ' + nodeName(sel.i);
      $('ed-nodetxt').textContent = sel.i === 1 ? 'Tap a junction first, then Work, to add a road into Work. Drag to move it.' : 'Now tap another junction to add a road from ' + nodeName(sel.i) + ' to it. Drag to move it.';
      $('nd-del').hidden = sel.i < 2;
    } else $('ed-h').textContent = 'Edit the network';
  }
  function pickEdge(j) { sel = { t: 'e', i: j }; draw(); update(); say(''); }
  function tapNode(i) {
    if (sel && sel.t === 'n' && sel.i !== i) { addEdge(sel.i, i); return; }
    if (sel && sel.t === 'n' && sel.i === i) { sel = null; draw(); update(); say(''); return; }
    sel = { t: 'n', i: i }; draw(); update();
    say(i === 1 ? 'Work selected. Roads into Work start from a junction: tap that junction first.' : nodeName(i) + ' selected. Tap another junction to add a road from ' + nodeName(i) + ' to it.');
  }
  function say(t) { $('hint').textContent = t || (edges.length ? 'Tap a road to change it. Tap a junction, then another, to add a road. Tap empty space to add a junction. Drag junctions to move them.' : ''); }

  $('a-dn').addEventListener('click', function () { var e = edges[sel.i]; e.a = Math.max(0, e.a - 5); changed(); });
  $('a-up').addEventListener('click', function () { var e = edges[sel.i]; e.a = Math.min(90, e.a + 5); changed(); });
  $('ed-shut').addEventListener('click', function () {
    var e = edges[sel.i]; e.open = !e.open;
    if (!ue(openMask(), N)) say('With that road closed, no driver can reach Work.');
    draw(); update();
  });
  $('ed-rev').addEventListener('click', function () { var e = edges[sel.i], t = e.u; e.u = e.v; e.v = t; changed(); });
  $('ed-del').addEventListener('click', function () { delEdge(sel.i); });
  $('nd-del').addEventListener('click', function () { delNode(sel.i); });
  $('nd-cancel').addEventListener('click', function () { sel = null; draw(); update(); say(''); });
  $('bestbtn').addEventListener('click', function () { var B = best(N); if (!B) return; edges.forEach(function (e, j) { e.open = B.op[j]; }); draw(); update(); });
  $('reopen').addEventListener('click', function () { edges.forEach(function (e) { e.open = true; }); draw(); update(); });
  $('cars').addEventListener('input', function () { N = +this.value; $('carsv').textContent = fmt(N); update(); });
  $('p-classic').addEventListener('click', function () { classic(); say('The classic Braess network: 4,000 drivers, and a free bridge from A to B. The detector already knows what the bridge does.'); });
  $('p-random').addEventListener('click', surprise);
  $('p-empty').addEventListener('click', empty);
  $('share').addEventListener('click', function () {
    saveHash();
    var m = $('sharemsg');
    try { navigator.clipboard.writeText(location.href).then(function () { m.textContent = 'Link copied.'; }, function () { m.textContent = 'Copy the address bar to share.'; }); }
    catch (e) { m.textContent = 'Copy the address bar to share.'; }
  });

  /* ---------- pointer: tap, drag ---------- */
  var drag = null;
  function svgPt(ev) { var m = svg.getScreenCTM(); if (!m) return { x: 0, y: 0 }; var p = svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY; p = p.matrixTransform(m.inverse()); return { x: p.x, y: p.y }; }
  svg.addEventListener('pointerdown', function (ev) {
    var t = ev.target, p = svgPt(ev);
    drag = { x: p.x, y: p.y, moved: false, n: t.hasAttribute('data-n') ? +t.getAttribute('data-n') : -1, e: t.hasAttribute('data-e') ? +t.getAttribute('data-e') : -1 };
    if (drag.n >= 0) { try { svg.setPointerCapture(ev.pointerId); } catch (e) { } ev.preventDefault(); }
  });
  svg.addEventListener('pointermove', function (ev) {
    if (!drag || drag.n < 0) return;
    var p = svgPt(ev);
    if (!drag.moved && Math.hypot(p.x - drag.x, p.y - drag.y) < 8) return;
    drag.moved = true;
    nodes[drag.n].x = clampX(p.x); nodes[drag.n].y = clampY(p.y);
    draw(); update();
  });
  svg.addEventListener('pointerup', function (ev) {
    if (!drag) return;
    var d = drag; drag = null;
    if (d.moved) return;
    if (d.n >= 0) tapNode(d.n);
    else if (d.e >= 0) pickEdge(d.e);
    else if (sel) { sel = null; draw(); update(); say(''); }
    else { var p = svgPt(ev); addNode(p.x, p.y); say('Junction ' + nodeName(nodes.length - 1) + ' added. Tap another junction to add a road from it, or drag to move it.'); }
  });
  svg.addEventListener('pointercancel', function () { drag = null; });

  /* ---------- share link ---------- */
  function saveHash() {
    var h = '#n=' + N + '&v=' + nodes.map(function (n) { return n.x + '.' + n.y; }).join('_') + '&e=' + edges.map(function (e) { return e.u + '.' + e.v + '.' + e.a + '.' + e.c + (e.open ? '' : '.x'); }).join('_');
    try { history.replaceState(null, '', h); } catch (e) { }
  }
  function loadHash() {
    var hs = {};
    location.hash.slice(1).split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) hs[p[0]] = p[1] || ''; });
    if (!hs.v) return false;
    var ns = hs.v.split('_').map(function (s) { var p = s.split('.'); return { x: clampX(+p[0] || 0), y: clampY(+p[1] || 0) }; });
    if (ns.length < 2 || ns.length > MAXJ + 2) return false;
    var es = [];
    (hs.e || '').split('_').forEach(function (s) {
      if (!s) return;
      var p = s.split('.'), u = parseInt(p[0], 10), v = parseInt(p[1], 10), a = parseInt(p[2], 10), c = parseInt(p[3], 10);
      if (!(u >= 0 && u < ns.length && v >= 0 && v < ns.length) || u === v || v === 0 || u === 1) return;
      if (es.some(function (e) { return e.u === u && e.v === v; }) || es.length >= MAXE) return;
      es.push({ u: u, v: v, a: Math.max(0, Math.min(90, 5 * Math.round((a || 0) / 5))), c: BUSY.indexOf(c) >= 0 ? c : 0, open: p[4] !== 'x' });
    });
    var nn = parseInt(hs.n, 10);
    if (nn >= 250 && nn <= 10000) { N = Math.round(nn / 250) * 250; $('cars').value = N; $('carsv').textContent = fmt(N); }
    setNet(ns, es);
    return true;
  }

  /* ---------- cars ---------- */
  var SPEED = 70;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function resetCars() {
    if (!carEls) return;
    carEls.textContent = ''; cars = [];
    var r = state, TOTAL = 60;
    if (!r) return;
    r.P.forEach(function (p, i) {
      if (r.f[i] <= 0.5) return;
      var k = Math.max(1, Math.round(TOTAL * r.f[i] / N));
      var segs = p.map(function (q) { var e = edges[q]; return { q: q, t: Math.max(0.5, e.a + slope(e) * r.x[q]) }; });
      var T = segs.reduce(function (s, g) { return s + g.t; }, 0);
      for (var c = 0; c < k; c++) cars.push({ segs: segs, T: T, ph: (c + 0.5 * (i % 2)) / k, el: el('circle', { r: 3.6, 'class': 'car' }, carEls) });
    });
    placeCars(performance.now());
  }
  function placeCars(now) {
    cars.forEach(function (c) {
      var ph = (c.ph + now / (c.T * SPEED)) % 1, m = ph * c.T, s = 0;
      while (s < c.segs.length - 1 && m > c.segs[s].t) { m -= c.segs[s].t; s++; }
      var R = roadEls[c.segs[s].q];
      if (!R) return;
      var pt = R.g.at(Math.min(1, m / c.segs[s].t));
      c.el.setAttribute('cx', pt[0].toFixed(1)); c.el.setAttribute('cy', pt[1].toFixed(1));
    });
  }
  function frame(now) { placeCars(now); requestAnimationFrame(frame); }

  window.addEventListener('resize', function () { var s = svg.parentNode.clientWidth < 520; if (s !== small) { draw(); update(); } });
  if (!loadHash()) { classic(); }
  say('');
  if (!reduce) requestAnimationFrame(frame);
})();
(function () {
  var m = document.querySelector('.mnav');
  if (!m) return;
  document.addEventListener('click', function (ev) { if (m.open && !m.contains(ev.target)) m.open = false; });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && m.open) { m.open = false; m.querySelector('summary').focus(); } });
})();
