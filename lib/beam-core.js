/* Beam relay core: beam tracing and a solver. Plain JS, works in browsers and Node. */
(function (root) {
  var DIR = {N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0]};
  // A level: {n, rows:[strings], src:[x,y,'E'], limit}
  // Cells: . empty  # wall  / \ fixed mirror  T target  P splitter (beam goes on and also turns as '/')
  function trace(lv, mirrors) {
    var n = lv.n || 7, segs = [], lit = {}, seen = {}, path = {}, hits = 0, total = 0;
    var y, x;
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (lv.rows[y].charAt(x) === 'T') total++;
    var queue = [[lv.src[0], lv.src[1], DIR[lv.src[2]]]];
    while (queue.length) {
      var b = queue.pop(), cx = b[0], cy = b[1], d = b[2], start = [cx, cy], steps = 0;
      while (steps++ < 400) {
        var key = cx + ',' + cy + ',' + d[0] + ',' + d[1];
        if (seen[key]) { segs.push([start, [cx, cy]]); break; }
        seen[key] = 1;
        var c = lv.rows[cy].charAt(cx), isSrc = (cx === lv.src[0] && cy === lv.src[1]);
        if (!isSrc) {
          if (c === 'T') { if (!lit[cx + ',' + cy]) { lit[cx + ',' + cy] = 1; hits++; } segs.push([start, [cx, cy]]); break; }
          if (c === '#') { segs.push([start, [cx - d[0] * 0.5, cy - d[1] * 0.5]]); break; }
        }
        var m = (c === '/' || c === '\\') ? c : mirrors[cx + ',' + cy];
        if (c === '.' && !mirrors[cx + ',' + cy] && !isSrc) path[cx + ',' + cy] = 1;
        if (c === 'P') {
          segs.push([start, [cx, cy]]);
          queue.push([cx, cy, [-d[1], -d[0]]]); // reflected branch, then straight on
          start = [cx, cy];
        } else if (m === '/' || m === '\\') {
          segs.push([start, [cx, cy]]);
          d = m === '/' ? [-d[1], -d[0]] : [d[1], d[0]];
          start = [cx, cy];
        }
        cx += d[0]; cy += d[1];
        if (cx < 0 || cy < 0 || cx >= n || cy >= n) { segs.push([start, [cx - d[0] * 0.5, cy - d[1] * 0.5]]); break; }
      }
    }
    return {segs: segs, lit: lit, hits: hits, total: total, solved: total > 0 && hits === total, path: path};
  }
  function count(m) { return Object.keys(m).length; }
  // Depth-first search: only cells the beam currently crosses can matter for the next mirror.
  function solve(lv, limit, ms) {
    limit = limit == null ? lv.limit : limit;
    var tried = {}, best = null, stop = ms ? Date.now() + ms : 0, timedOut = false;
    function go(m, depth) {
      var id = Object.keys(m).sort().map(function (k) { return k + m[k]; }).join(';');
      if (tried[id]) return null; tried[id] = 1;
      if (stop && Date.now() > stop) { timedOut = true; return null; }
      var t = trace(lv, m);
      if (t.solved) return m;
      if (depth >= limit) return null;
      var cells = Object.keys(t.path);
      for (var i = 0; i < cells.length; i++) for (var o = 0; o < 2; o++) {
        var m2 = {}; for (var k in m) m2[k] = m[k];
        m2[cells[i]] = o ? '\\' : '/';
        var r = go(m2, depth + 1);
        if (r) return r;
      }
      return null;
    }
    best = go({}, 0);
    if (!best && timedOut) solve.timedOut = true;
    return best;
  }
  function minimum(lv, cap, ms) {
    solve.timedOut = false;
    for (var k = 0; k <= cap; k++) { if (solve(lv, k, ms)) return k; if (solve.timedOut) return -2; }
    return -1;
  }
  // Share codes: rows joined by '.' replaced for URL safety
  function encode(lv) {
    var r = lv.rows.join('').replace(/\./g, '_').replace(/#/g, 'w').replace(/\\/g, 'b').replace(/\//g, 'f');
    return lv.n + '-' + lv.src.join('') + '-' + lv.limit + '-' + r;
  }
  function decode(s) {
    var p = String(s || '').split('-');
    if (p.length !== 4) return null;
    var n = +p[0], lim = +p[2];
    if (!(n >= 5 && n <= 9) || !(lim >= 1 && lim <= 8) || !/^[0-9][0-9][NSEW]$/.test(p[1])) return null;
    if (!/^[_wfbTP]+$/.test(p[3]) || p[3].length !== n * n) return null;
    var g = p[3].replace(/_/g, '.').replace(/w/g, '#').replace(/b/g, '\\').replace(/f/g, '/'), rows = [];
    for (var i = 0; i < n; i++) rows.push(g.substr(i * n, n));
    var sx = +p[1].charAt(0), sy = +p[1].charAt(1);
    if (sx >= n || sy >= n) return null;
    return {n: n, rows: rows, src: [sx, sy, p[1].charAt(2)], limit: lim, name: 'Shared puzzle'};
  }
  var api = {trace: trace, solve: solve, minimum: minimum, count: count, encode: encode, decode: decode, DIR: DIR};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.BeamCore = api;
})(this);
