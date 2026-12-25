/* Busy beaver lab: shared core (page and worker). Machines have n states and
   symbols 0/1. A table is an array of 2n entries, index 2*state+symbol.
   Each entry is [write, move(+1 right, -1 left), next] or null for Halt.
   A halting step counts as one step and writes 1 (the usual 1RZ convention). */
var BB = (function () {
  'use strict';
  var L = 'ABCDEFGH';

  function parse(s) {
    var g = String(s).trim().split('_'), n = g.length, t = [];
    if (n < 1 || n > 6) return null;
    for (var i = 0; i < n; i++) {
      if (g[i].length !== 6) return null;
      for (var b = 0; b < 2; b++) {
        var c = g[i].substr(3 * b, 3);
        if (/[ZH-]/.test(c[2])) { t.push(null); continue; }
        var w = +c[0], m = c[1] === 'R' ? 1 : c[1] === 'L' ? -1 : 0, nx = L.indexOf(c[2]);
        if ((w !== 0 && w !== 1) || !m || nx < 0 || nx >= n) return null;
        t.push([w, m, nx]);
      }
    }
    return { n: n, t: t };
  }
  function format(n, t) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var s = '';
      for (var b = 0; b < 2; b++) {
        var e = t[2 * i + b];
        s += e ? e[0] + (e[1] > 0 ? 'R' : 'L') + L[e[2]] : '1RZ';
      }
      out.push(s);
    }
    return out.join('_');
  }

  /* Plain run. Returns {halted, steps, ones, lo, hi, off} (lo/hi relative to start). */
  function run(t, limit, size) {
    size = size || (1 << 22);
    var tape = new Uint8Array(size), mid = size >> 1, pos = mid, st = 0, steps = 0, lo = mid, hi = mid, e;
    while (steps < limit) {
      e = t[2 * st + tape[pos]];
      if (!e) { tape[pos] = 1; steps++; return { halted: true, steps: steps, ones: count(tape, lo, hi), lo: lo - mid, hi: hi - mid }; }
      tape[pos] = e[0]; pos += e[1]; st = e[2]; steps++;
      if (pos < lo) { lo = pos; if (pos <= 0) break; }
      else if (pos > hi) { hi = pos; if (pos >= size - 1) break; }
    }
    return { halted: false, steps: steps, ones: count(tape, lo, hi), lo: lo - mid, hi: hi - mid };
  }
  function count(tape, lo, hi) { var c = 0; for (var i = lo; i <= hi; i++) c += tape[i]; return c; }

  /* Spacetime picture: R rows sampled evenly over the run, each binned to at most C columns.
     Returns {rows, cols, img (Uint8 0..255 density), heads (Int16 col or -1), every, exact}. */
  function picture(t, info, R, C) {
    var w = info.hi - info.lo + 1, total = info.steps;
    var rows = Math.max(1, Math.min(R, total + 1)), every = total <= R - 1 ? 1 : total / (rows - 1);
    var exact = w <= C, cols = exact ? w : C;
    var img = new Uint8Array(rows * cols), heads = new Int16Array(rows), states = new Int8Array(rows);
    var size = w + 4, tape = new Uint8Array(size), off = 2 - info.lo, pos = off, st = 0, steps = 0, r = 0, e;
    function snap() {
      var base = r * cols;
      if (exact) { for (var i = 0; i < w; i++) img[base + i] = tape[2 + i] ? 255 : 0; heads[r] = pos - 2; }
      else {
        var per = w / cols;
        for (var c = 0; c < cols; c++) {
          var a = Math.floor(c * per), b2 = Math.max(a + 1, Math.floor((c + 1) * per)), s = 0;
          for (var k = a; k < b2; k++) s += tape[2 + k];
          img[base + c] = Math.round(255 * s / (b2 - a));
        }
        heads[r] = Math.min(cols - 1, Math.floor((pos - 2) / per));
      }
      states[r] = st; r++;
    }
    snap();
    var next = every;
    while (steps < total && r < rows) {
      e = t[2 * st + tape[pos]];
      if (!e) { tape[pos] = 1; steps++; st = -1; }
      else { tape[pos] = e[0]; pos += e[1]; st = e[2]; steps++; }
      if (steps >= Math.round(next) || steps === total) { snap(); next += every; }
      if (st < 0) break;
    }
    return { rows: r, cols: cols, img: img, heads: heads, states: states, every: every, exact: exact, width: w };
  }

  /* ---------- Deciders: each returns true only if it proves the machine never halts ---------- */

  /* Cycler: the whole configuration repeats exactly. */
  function cycler(t, lim) {
    var size = 2 * lim + 8, tape = new Uint8Array(size), pos = lim + 4, st = 0, lo = pos, hi = pos, seen = new Set(), e;
    for (var i = 0; i < lim; i++) {
      var k = st + ':' + (pos - lo) + ':' + tape.subarray(lo, hi + 1).join('');
      if (seen.has(k)) return true;
      seen.add(k);
      e = t[2 * st + tape[pos]];
      if (!e) return false;
      tape[pos] = e[0]; pos += e[1]; st = e[2];
      if (pos < lo) lo = pos; if (pos > hi) hi = pos;
    }
    return false;
  }

  /* Translated cycler: each time the head breaks its record on one side, look at the state and
     the cells behind it, as far back as the head has ever retreated. If that view repeats, the
     same moves repeat further out, forever. */
  function translated(t, lim) {
    var size = 2 * lim + 8, tape = new Uint8Array(size), pos = lim + 4, st = 0, lo = pos, hi = pos, bR = 0, bL = 0, recs = new Map(), e, W, k;
    for (var i = 0; i < lim; i++) {
      e = t[2 * st + tape[pos]];
      if (!e) return false;
      tape[pos] = e[0]; pos += e[1]; st = e[2];
      if (hi - pos > bR) bR = hi - pos;
      if (pos - lo > bL) bL = pos - lo;
      if (pos > hi) {
        hi = pos; W = bR + 2; k = 'R' + st + ':' + win(tape, pos - W, pos, lo, hi);
        if (recs.has(k) && recs.get(k) >= W) return true;
        recs.set(k, W);
      } else if (pos < lo) {
        lo = pos; W = bL + 2; k = 'L' + st + ':' + win(tape, pos, pos + W, lo, hi);
        if (recs.has(k) && recs.get(k) >= W) return true;
        recs.set(k, W);
      }
    }
    return false;
  }
  function win(tape, a, b, lo, hi) { var s = ''; for (var i = a; i <= b; i++) s += (i < lo || i > hi) ? '0' : tape[i]; return s; }

  /* Backward reasoning: start from every Halt and step backwards; if every path dies out
     within D steps, no configuration can ever lead to a Halt. */
  function backward(t, n, D) {
    var halts = [];
    for (var i = 0; i < 2 * n; i++) if (!t[i]) halts.push(i);
    function dfs(state, tape, pos, d) {
      if (d === 0) return true;
      for (var i = 0; i < 2 * n; i++) {
        var e = t[i];
        if (!e || e[2] !== state) continue;
        var p = pos - e[1], have = tape.get(p);
        if (have !== undefined && have !== e[0]) continue;
        var t2 = new Map(tape); t2.set(p, i & 1);
        if (dfs(i >> 1, t2, p, d - 1)) return true;
      }
      return false;
    }
    for (var h = 0; h < halts.length; h++) {
      var m = new Map(); m.set(0, halts[h] & 1);
      if (dfs(halts[h] >> 1, m, 0, D)) return false;
    }
    return true;
  }

  /* Closed pattern set (n-gram CPS): keep only the set of n-cell words that can appear on each
     side of the head. Grow it until nothing new appears; if no Halt is reachable, it never halts. */
  function cps(t, nn) {
    var z = '0'.repeat(nn), GL = new Set([z]), GR = new Set([z]);
    var start = z + '|0|0|' + z, seen = new Set([start]), changed = true;
    while (changed) {
      changed = false;
      var stack = Array.from(seen);
      while (stack.length) {
        var c = stack.pop().split('|'), Ls = c[0], s = +c[1], b = +c[2], Rs = c[3];
        var e = t[2 * s + b];
        if (!e) return false;
        var outs = [];
        if (e[1] > 0) {
          var L2 = Ls.slice(1) + e[0];
          if (!GL.has(L2)) { GL.add(L2); changed = true; }
          for (var x = 0; x < 2; x++) { var R2 = Rs.slice(1) + x; if (GR.has(R2)) outs.push(L2 + '|' + e[2] + '|' + Rs[0] + '|' + R2); }
        } else {
          var R3 = e[0] + Rs.slice(0, -1);
          if (!GR.has(R3)) { GR.add(R3); changed = true; }
          for (var y = 0; y < 2; y++) { var L3 = y + Ls.slice(0, -1); if (GL.has(L3)) outs.push(L3 + '|' + e[2] + '|' + Ls[Ls.length - 1] + '|' + R3); }
        }
        for (var o = 0; o < outs.length; o++) if (!seen.has(outs[o])) { seen.add(outs[o]); stack.push(outs[o]); }
      }
      if (seen.size > 200000) return false;
    }
    return true;
  }

  var KINDS = ['halt', 'cycler', 'translated', 'backward', 'cps', 'holdout'];
  function decide(t, n) {
    if (cycler(t, 300)) return 'cycler';
    if (translated(t, 4000)) return 'translated';
    if (backward(t, n, 30)) return 'backward';
    for (var k = 1; k <= 3; k++) if (cps(t, k)) return 'cps';
    return 'holdout';
  }

  /* Run that treats null entries as "not yet chosen": stops when one is needed. */
  function runTree(t, limit) {
    var size = 2 * limit + 8, tape = new Uint8Array(size), pos = limit + 4, st = 0, steps = 0, lo = pos, hi = pos, e, idx;
    while (steps < limit) {
      idx = 2 * st + tape[pos]; e = t[idx];
      if (!e) { var marks = 0; for (var i = lo; i <= hi; i++) marks += tape[i]; marks += 1 - tape[pos]; return { need: idx, steps: steps + 1, ones: marks }; }
      tape[pos] = e[0]; pos += e[1]; st = e[2]; steps++;
      if (pos < lo) lo = pos; if (pos > hi) hi = pos;
    }
    return null;
  }

  /* Every n-state machine, in tree-normal form: rules are only filled in when the run first
     needs them, and state letters are used in order. The first rule (A reading 0) moves right
     into B; the other first moves are trivial or mirror images. onLeaf(kind, table, steps, ones). */
  function enumerate(n, onLeaf) {
    var LIMIT = 4000;
    function rec(t, defined) {
      var r = runTree(t, LIMIT);
      if (r) {
        onLeaf('halt', t, r.steps, r.ones);
        if (defined < 2 * n - 1) {
          var used = 0;
          for (var i = 0; i < t.length; i++) if (t[i] && t[i][2] > used) used = t[i][2];
          used = Math.max(used, r.need >> 1);
          for (var nx = 0; nx < Math.min(n, used + 2); nx++)
            for (var w = 0; w < 2; w++)
              for (var m = 1; m >= -1; m -= 2) {
                var t2 = t.slice(); t2[r.need] = [w, m, nx]; rec(t2, defined + 1);
              }
        }
        return;
      }
      onLeaf(decide(t, n), t, 0, 0);
    }
    for (var w0 = 0; w0 < 2; w0++) {
      var t0 = new Array(2 * n).fill(null); t0[0] = [w0, 1, 1]; rec(t0, 1);
    }
  }

  /* Message handler shared by the worker and the main-thread fallback. */
  function handle(d, post) {
  if (d.cmd === 'run') {
    var t0 = Date.now();
    var info = BB.run(d.t, d.limit);
    var ms = Date.now() - t0;
    var verdict = info.halted ? 'halt' : BB.decide(d.t, d.n);
    var pic = BB.picture(d.t, info, d.rows, d.cols);
    post({ cmd: 'run', id: d.id, info: info, verdict: verdict, ms: ms, pic: pic });
  } else if (d.cmd === 'search') {
    var n = d.n, counts = { halt: 0, cycler: 0, translated: 0, backward: 0, cps: 0, holdout: 0 };
    var best = { steps: 0, t: null }, bestOnes = { ones: 0, t: null }, holdouts = [], leaves = 0, t1 = Date.now(), last = t1;
    BB.enumerate(n, function (kind, t, steps, ones) {
      counts[kind]++; leaves++;
      if (kind === 'halt') {
        if (steps > best.steps) best = { steps: steps, t: t.slice() };
        if (ones > bestOnes.ones) bestOnes = { ones: ones, t: t.slice() };
      } else if (kind === 'holdout') holdouts.push(BB.format(n, t.map(function (e) { return e; })));
      var now = Date.now();
      if (now - last > 120) { last = now; post({ cmd: 'progress', counts: counts, leaves: leaves, best: best.steps }); }
    });
    post({
      cmd: 'search', n: n, counts: counts, leaves: leaves, ms: Date.now() - t1,
      best: { steps: best.steps, s: BB.format(n, best.t) },
      bestOnes: { ones: bestOnes.ones, s: BB.format(n, bestOnes.t) },
      holdouts: holdouts
    });
  }
  }

  return { handle: handle, parse: parse, format: format, run: run, picture: picture, decide: decide, enumerate: enumerate, KINDS: KINDS, L: L };
})();
if (typeof self !== 'undefined') self.BB = BB;
