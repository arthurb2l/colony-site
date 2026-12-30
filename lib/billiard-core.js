/* Quantum billiards core (classic script: works on the page and inside a Web Worker).
   A quantum particle on a flat table with hard walls obeys -Laplacian(psi) = E psi inside,
   psi = 0 on the walls (energy E in units where hbar^2/2m = 1). We put the table on a square
   grid (5-point stencil), factor the grid matrix A once (banded Cholesky), and run Lanczos on
   A^-1 with full reorthogonalisation, so the lowest few hundred levels converge first.
   Eigenvalues of the small tridiagonal matrix come from Sturm bisection; the count of levels
   below a cut is checked independently with an LDL^T factor of (A - sigma I) (Sylvester's law
   of inertia), so a missed or doubled level cannot slip through unnoticed. */
(function (root) {
  'use strict';
  var PI = Math.PI;

  // ---------- tables ----------
  // Each table: bbox [0,W] x [0,Hh], inside(x,y) strict, walls (for the ball and the drawing).
  // Quarter and eighth shapes keep one symmetry class: their straight cut edges are walls too.
  function seg(ax, ay, bx, by) { return { t: 's', ax: ax, ay: ay, bx: bx, by: by }; }
  function arc(cx, cy, r, a0, a1) { return { t: 'a', cx: cx, cy: cy, r: r, a0: a0, a1: a1 }; }

  function makeTable(key, poly) {
    var T;
    if (key === 'rect') {
      // 55 x 89 grid steps: sides in (nearly) the golden ratio, so no two levels coincide by accident
      T = { W: 55, Hh: 89, grid: { nx: 55, ny: 89 },
        inside: function (x, y) { return x > 0 && y > 0 && x < 55 && y < 89; },
        walls: [seg(0, 0, 55, 0), seg(55, 0, 55, 89), seg(55, 89, 0, 89), seg(0, 89, 0, 0)] };
    } else if (key === 'circle') {
      T = { W: 1, Hh: 1, inside: function (x, y) { return x > 0 && y > 0 && x * x + y * y < 1; },
        walls: [seg(0, 0, 1, 0), arc(0, 0, 1, 0, PI / 2), seg(0, 1, 0, 0)] };
    } else if (key === 'stadium') {
      // quarter of Bunimovich's stadium: straight part a = radius R = 1
      T = { W: 2, Hh: 1, inside: function (x, y) { return x > 0 && y > 0 && y < 1 && (x < 1 || (x - 1) * (x - 1) + y * y < 1); },
        walls: [seg(0, 0, 2, 0), arc(1, 0, 1, 0, PI / 2), seg(1, 1, 0, 1), seg(0, 1, 0, 0)] };
    } else if (key === 'sinai') {
      // one eighth of Sinai's billiard: square of half-side 1 with a disc of radius 0.6 at the centre
      var r = 0.6, c = r / Math.SQRT2;
      T = { W: 1, Hh: 1, inside: function (x, y) { return y > 0 && y < x && x < 1 && x * x + y * y > r * r; },
        walls: [seg(r, 0, 1, 0), seg(1, 0, 1, 1), seg(1, 1, c, c), arc(0, 0, r, 0, PI / 4)] };
    } else if (key === 'full') {
      // the whole stadium: chaotic, but its four mirror classes are independent
      T = { W: 4, Hh: 2, inside: function (x, y) {
          var u = Math.abs(x - 2), v = Math.abs(y - 1);
          return v < 1 && (u < 1 || (u - 1) * (u - 1) + v * v < 1); },
        walls: [seg(1, 0, 3, 0), arc(3, 1, 1, -PI / 2, PI / 2), seg(3, 2, 1, 2), arc(1, 1, 1, PI / 2, 3 * PI / 2)] };
    } else if (key === 'poly') {
      var minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9, i;
      for (i = 0; i < poly.length; i++) {
        minx = Math.min(minx, poly[i][0]); maxx = Math.max(maxx, poly[i][0]);
        miny = Math.min(miny, poly[i][1]); maxy = Math.max(maxy, poly[i][1]);
      }
      var P = poly.map(function (p) { return [p[0] - minx, p[1] - miny]; });
      var walls = [];
      for (i = 0; i < P.length; i++) { var a = P[i], b = P[(i + 1) % P.length]; walls.push(seg(a[0], a[1], b[0], b[1])); }
      T = { W: maxx - minx, Hh: maxy - miny, poly: P, walls: walls,
        inside: function (x, y) {
          var c2 = false;
          for (var k = 0, j = P.length - 1; k < P.length; j = k++) {
            var xi = P[k][0], yi = P[k][1], xj = P[j][0], yj = P[j][1];
            if ((yi > y) !== (yj > y) && x < xi + (y - yi) * (xj - xi) / (yj - yi)) c2 = !c2;
          }
          return c2;
        } };
    } else throw new Error('unknown table');
    T.key = key;
    return T;
  }

  // ---------- grid ----------
  // Grid spacing h chosen so the table holds about nTarget free nodes.
  function buildGrid(T, nTarget) {
    var h, Nx, Ny;
    if (T.grid) { h = 1; Nx = T.grid.nx; Ny = T.grid.ny; }
    else {
      // estimate area by sampling a coarse grid
      var S = 200, cnt = 0;
      for (var a = 0; a < S; a++) for (var b = 0; b < S; b++) if (T.inside((a + 0.5) * T.W / S, (b + 0.5) * T.Hh / S)) cnt++;
      var area = cnt / (S * S) * T.W * T.Hh;
      h = Math.sqrt(area / nTarget);
      Nx = Math.ceil(T.W / h) + 1; Ny = Math.ceil(T.Hh / h) + 1;
    }
    var NX = Nx + 1, NY = Ny + 1; // nodes 0..Nx, 0..Ny
    var idx = new Int32Array(NX * NY).fill(-1), pos = [];
    for (var j = 0; j <= Ny; j++) for (var i = 0; i <= Nx; i++) {
      if (T.inside(i * h, j * h)) { idx[j * NX + i] = pos.length; pos.push(j * NX + i); }
    }
    pos = Int32Array.from(pos);
    var n = pos.length, bw = 1;
    for (var r = 0; r < n; r++) {
      var k = pos[r];
      if (k % NX > 0 && idx[k - 1] >= 0) bw = Math.max(bw, r - idx[k - 1]);
      if (k >= NX && idx[k - NX] >= 0) bw = Math.max(bw, r - idx[k - NX]);
    }
    return { h: h, NX: NX, NY: NY, idx: idx, pos: pos, n: n, b: bw };
  }

  // Lower band of A - sigma I, A = (4I - neighbours)/h^2. Stored L[r*w + (r-c)], c in [r-b, r].
  function bandMatrix(g, sigma) {
    var n = g.n, b = g.b, w = b + 1, M = new Float64Array(n * w), s = 1 / (g.h * g.h);
    for (var r = 0; r < n; r++) {
      var k = g.pos[r];
      M[r * w] = 4 * s - sigma;
      if (k % g.NX > 0) { var c = g.idx[k - 1]; if (c >= 0) M[r * w + (r - c)] = -s; }
      if (k >= g.NX) { var c2 = g.idx[k - g.NX]; if (c2 >= 0) M[r * w + (r - c2)] = -s; }
    }
    return M;
  }
  // In-place banded LDL^T. Returns number of negative pivots (= eigenvalues below sigma).
  // With sigma = 0 the matrix is positive definite and this is a Cholesky factor in disguise.
  function ldlBand(n, b, M) {
    var w = b + 1, neg = 0, D = new Float64Array(n), tmp = new Float64Array(w);
    for (var i = 0; i < n; i++) {
      var j0 = Math.max(0, i - b);
      // tmp[j] = (row i of L) * D, built progressively
      for (var j = j0; j < i; j++) {
        var sum = M[i * w + (i - j)], k0 = Math.max(j0, j - b);
        for (var k = k0; k < j; k++) sum -= M[i * w + (i - k)] * D[k] * M[j * w + (j - k)];
        M[i * w + (i - j)] = sum / D[j];
      }
      var d = M[i * w];
      for (var k2 = j0; k2 < i; k2++) { var l = M[i * w + (i - k2)]; d -= l * l * D[k2]; }
      if (d === 0) d = 1e-300;
      D[i] = d; M[i * w] = 1;
      if (d < 0) neg++;
    }
    return { D: D, neg: neg };
  }
  // Solve (L D L^T) x = y in place
  function ldlSolve(n, b, M, D, x) {
    var w = b + 1, i, k, s;
    for (i = 0; i < n; i++) {
      s = x[i];
      for (k = Math.max(0, i - b); k < i; k++) s -= M[i * w + (i - k)] * x[k];
      x[i] = s;
    }
    for (i = 0; i < n; i++) x[i] /= D[i];
    for (i = n - 1; i >= 0; i--) {
      s = x[i];
      var km = Math.min(n - 1, i + b);
      for (k = i + 1; k <= km; k++) s -= M[k * w + (k - i)] * x[k];
      x[i] = s;
    }
  }

  // ---------- tridiagonal helpers ----------
  // number of eigenvalues of T (alpha[0..m-1], beta[0..m-2]) below x
  function sturm(al, be, m, x) {
    var c = 0, d = al[0] - x;
    if (d < 0) c++;
    for (var i = 1; i < m; i++) {
      if (d === 0) d = 1e-300;
      d = al[i] - x - be[i - 1] * be[i - 1] / d;
      if (d < 0) c++;
    }
    return c;
  }
  // the K largest eigenvalues of T, descending
  function topEig(al, be, m, K) {
    var lo = Infinity, hi = -Infinity, i;
    for (i = 0; i < m; i++) {
      var rr = (i > 0 ? Math.abs(be[i - 1]) : 0) + (i < m - 1 ? Math.abs(be[i]) : 0);
      lo = Math.min(lo, al[i] - rr); hi = Math.max(hi, al[i] + rr);
    }
    var out = new Float64Array(Math.min(K, m));
    for (var k = 0; k < out.length; k++) {
      // eigenvalue number (m-1-k) in ascending order: smallest x with count(<x) > m-1-k
      var target = m - 1 - k, a = lo, b = k > 0 ? out[k - 1] * (1 + 1e-15) + 1e-300 : hi;
      for (var it = 0; it < 200; it++) {
        var mid = 0.5 * (a + b);
        if (mid === a || mid === b) break;
        if (sturm(al, be, m, mid) > target) b = mid; else a = mid;
        if (b - a <= 1e-15 * Math.abs(b)) break;
      }
      out[k] = 0.5 * (a + b);
    }
    return out;
  }
  // normalised eigenvector of T for eigenvalue th (inverse iteration, partial pivoting)
  function triVec(al, be, m, th) {
    var y = new Float64Array(m), i;
    for (i = 0; i < m; i++) y[i] = 1 / Math.sqrt(m) * (1 + 0.1 * Math.sin(i * 1.7));
    var shift = th + 1e-13 * Math.abs(th);
    for (var it = 0; it < 3; it++) {
      // solve (T - shift) z = y by Gaussian elimination with partial pivoting on a tridiagonal
      var a = new Float64Array(m), b = new Float64Array(m), c = new Float64Array(m), d2 = new Float64Array(m), z = Float64Array.from(y);
      for (i = 0; i < m; i++) { b[i] = al[i] - shift; if (i < m - 1) { c[i] = be[i]; a[i + 1] = be[i]; } }
      // rows: a[i] x[i-1] + b[i] x[i] + c[i] x[i+1] + d2[i] x[i+2] = z[i]
      for (i = 0; i < m - 1; i++) {
        if (Math.abs(a[i + 1]) > Math.abs(b[i])) { // swap rows i and i+1
          var t;
          t = b[i]; b[i] = a[i + 1]; a[i + 1] = t;
          t = c[i]; c[i] = b[i + 1]; b[i + 1] = t;
          t = d2[i]; d2[i] = c[i + 1]; c[i + 1] = t;
          t = z[i]; z[i] = z[i + 1]; z[i + 1] = t;
        }
        if (b[i] === 0) b[i] = 1e-300;
        var f = a[i + 1] / b[i];
        a[i + 1] = 0; b[i + 1] -= f * c[i]; c[i + 1] -= f * d2[i]; z[i + 1] -= f * z[i];
      }
      if (b[m - 1] === 0) b[m - 1] = 1e-300;
      z[m - 1] /= b[m - 1];
      if (m > 1) z[m - 2] = (z[m - 2] - c[m - 2] * z[m - 1]) / b[m - 2];
      for (i = m - 3; i >= 0; i--) z[i] = (z[i] - c[i] * z[i + 1] - d2[i] * z[i + 2]) / b[i];
      var nr = 0; for (i = 0; i < m; i++) nr += z[i] * z[i]; nr = Math.sqrt(nr);
      for (i = 0; i < m; i++) y[i] = z[i] / nr;
    }
    return y;
  }

  // ---------- the solver ----------
  // Returns a state object; levels sorted ascending.
  function solve(T, opts, onProgress) {
    var t0 = Date.now();
    var K = opts.K || 200, g = buildGrid(T, opts.nTarget || 5000), n = g.n, b = g.b;
    if (n < K + 50) throw new Error('This table is too small or too thin. Draw a bigger one.');
    var M = bandMatrix(g, 0), f = ldlBand(n, b, M), D = f.D;
    var maxM = Math.min(n, opts.maxM || Math.round(2.6 * K + 120));
    var Q = new Float64Array(maxM * n), al = new Float64Array(maxM), be = new Float64Array(maxM);
    var q = new Float64Array(n), w = new Float64Array(n), dots = new Float64Array(maxM), i, j, k;
    var seed = 20261226;
    for (i = 0; i < n; i++) { seed = (seed * 1103515245 + 12345) % 2147483648; q[i] = seed / 2147483648 - 0.5; }
    var nr = 0; for (i = 0; i < n; i++) nr += q[i] * q[i]; nr = Math.sqrt(nr);
    for (i = 0; i < n; i++) q[i] /= nr;
    var m = 0, conv = 0, theta = null, bounds = null, nextCheck = K + 20;
    for (j = 0; j < maxM; j++) {
      Q.set(q, j * n); m = j + 1;
      w.set(q); ldlSolve(n, b, M, D, w);
      var a = 0; for (i = 0; i < n; i++) a += w[i] * q[i];
      al[j] = a;
      // full reorthogonalisation, classical Gram-Schmidt, repeated once if needed (DGKS)
      var before = 0; for (i = 0; i < n; i++) before += w[i] * w[i];
      for (var pass = 0; pass < 2; pass++) {
        for (k = 0; k <= j; k++) {
          var off = k * n, d = 0;
          for (i = 0; i < n; i++) d += w[i] * Q[off + i];
          dots[k] = d;
        }
        for (k = 0; k <= j; k++) {
          var off2 = k * n, dk = dots[k];
          for (i = 0; i < n; i++) w[i] -= dk * Q[off2 + i];
        }
        var after = 0; for (i = 0; i < n; i++) after += w[i] * w[i];
        if (after > 0.5 * before) break;
        before = after;
      }
      var bb = 0; for (i = 0; i < n; i++) bb += w[i] * w[i]; bb = Math.sqrt(bb);
      be[j] = bb;
      var last = j === maxM - 1 || bb < 1e-13 * Math.abs(al[0]);
      if (m >= nextCheck || last) {
        nextCheck = m + 25;
        theta = topEig(al, be, m, Math.min(m, K + 10));
        bounds = new Float64Array(theta.length);
        conv = 0;
        for (k = 0; k < theta.length; k++) {
          var y = triVec(al, be, m, theta[k]);
          bounds[k] = Math.abs(bb * y[m - 1]) / theta[k];
          if (conv === k && bounds[k] < 1e-9) conv++;
        }
        if (onProgress) onProgress(Math.min(conv, K) / K, m);
        if (conv >= K) break;
      }
      if (last) break;
      for (i = 0; i < n; i++) w[i] /= bb;
      q.set(w);
    }
    var nl = Math.min(conv, K), lev = new Float64Array(nl), lmax = 0;
    for (k = 0; k < nl; k++) lev[k] = 1 / theta[k];
    // independent count: how many grid levels lie below a cut between level nl and nl+1?
    var inertia = null;
    if (nl > 1) {
      var next = theta.length > nl ? 1 / theta[nl] : lev[nl - 1] * 1.002;
      var sigma = 0.5 * (lev[nl - 1] + next);
      var M2 = bandMatrix(g, sigma), f2 = ldlBand(n, b, M2);
      inertia = { sigma: sigma, count: f2.neg, expected: nl };
    }
    // worst residual bound among kept levels
    for (k = 0; k < nl; k++) lmax = Math.max(lmax, bounds[k]);
    return { T: T, g: g, n: n, b: b, m: m, Q: Q, al: al, be: be, theta: theta, levels: lev, nConv: nl,
      bound: lmax, inertia: inertia, ms: Date.now() - t0 };
  }

  // |psi|^2 of level k (0-based) on the node grid, scaled to max 1
  function density(S, k) {
    var y = triVec(S.al, S.be, S.m, S.theta[k]), n = S.n, u = new Float64Array(n), i, j;
    for (j = 0; j < S.m; j++) {
      var c = y[j], off = j * n;
      if (c === 0) continue;
      for (i = 0; i < n; i++) u[i] += c * S.Q[off + i];
    }
    var out = new Float32Array(S.g.NX * S.g.NY), mx = 0;
    for (i = 0; i < n; i++) { var v = u[i] * u[i]; out[S.g.pos[i]] = v; if (v > mx) mx = v; }
    for (i = 0; i < out.length; i++) out[i] /= mx;
    return out;
  }

  // exact levels of the grid rectangle (for the self-check)
  function rectExact(nx, ny, K) {
    var out = [];
    for (var p = 1; p < nx; p++) for (var q = 1; q < ny; q++) {
      var s1 = Math.sin(p * PI / (2 * nx)), s2 = Math.sin(q * PI / (2 * ny));
      out.push(4 * (s1 * s1 + s2 * s2));
    }
    return out.sort(function (x, y) { return x - y; }).slice(0, K);
  }

  // ---------- statistics ----------
  // Unfold: fit the smooth staircase N(E) ~ c0 + c1 sqrt(E) + c2 E (Weyl's form) by least squares.
  function unfold(lev, skip) {
    var E = Array.prototype.slice.call(lev, skip), N = E.length, i;
    var A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], r = [0, 0, 0];
    var scale = E[N - 1];
    for (i = 0; i < N; i++) {
      var e = E[i] / scale, phi = [1, Math.sqrt(e), e], cnt = skip + i + 0.5; // staircase mid-step
      for (var a = 0; a < 3; a++) { r[a] += phi[a] * cnt; for (var c = 0; c < 3; c++) A[a][c] += phi[a] * phi[c]; }
    }
    var cf = solve3(A, r);
    var eps = E.map(function (x) { var e2 = x / scale; return cf[0] + cf[1] * Math.sqrt(e2) + cf[2] * e2; });
    var s = [];
    for (i = 0; i + 1 < eps.length; i++) s.push(eps[i + 1] - eps[i]);
    return { eps: eps, s: s };
  }
  function solve3(A, r) {
    var M = A.map(function (row, i) { return row.concat([r[i]]); }), i, j, k;
    for (i = 0; i < 3; i++) {
      var p = i; for (j = i + 1; j < 3; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j;
      var t = M[i]; M[i] = M[p]; M[p] = t;
      for (j = i + 1; j < 3; j++) { var f = M[j][i] / M[i][i]; for (k = i; k < 4; k++) M[j][k] -= f * M[i][k]; }
    }
    var x = [0, 0, 0];
    for (i = 2; i >= 0; i--) { var s = M[i][3]; for (j = i + 1; j < 3; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; }
    return x;
  }
  // mean gap ratio <r>, r = min(s_n, s_n+1)/max(...): needs no unfolding
  function ratio(lev, skip) {
    var sum = 0, c = 0;
    for (var i = skip + 1; i + 1 < lev.length; i++) {
      var s1 = lev[i] - lev[i - 1], s2 = lev[i + 1] - lev[i];
      var mx = Math.max(s1, s2);
      if (mx <= 0) continue;
      sum += Math.min(s1, s2) / mx; c++;
    }
    return { r: c ? sum / c : NaN, n: c };
  }

  // ---------- the classical ball ----------
  // Advance from (x,y) along unit (dx,dy) to the next wall; returns {x,y,dx,dy}
  function bounce(T, x, y, dx, dy) {
    var best = Infinity, nx = 0, ny = 0, W = T.walls, eps = 1e-7 * (T.W + T.Hh), arcHit = null;
    for (var i = 0; i < W.length; i++) {
      var p = W[i];
      if (p.t === 's') {
        var ex = p.bx - p.ax, ey = p.by - p.ay, den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-15) continue;
        var t = ((p.ax - x) * ey - (p.ay - y) * ex) / den, u = ((p.ax - x) * dy - (p.ay - y) * dx) / den;
        if (t > eps && u >= -1e-12 && u <= 1 + 1e-12 && t < best) {
          var L = Math.hypot(ex, ey); best = t; nx = -ey / L; ny = ex / L; arcHit = null;
        }
      } else {
        var fx = x - p.cx, fy = y - p.cy, B = fx * dx + fy * dy, C = fx * fx + fy * fy - p.r * p.r, disc = B * B - C;
        if (disc < 0) continue;
        var sq = Math.sqrt(disc), roots = [-B - sq, -B + sq];
        for (var k = 0; k < 2; k++) {
          var tt = roots[k];
          if (tt <= eps || tt >= best) continue;
          var hx = fx + tt * dx, hy = fy + tt * dy, ang = Math.atan2(hy, hx);
          if (!angIn(ang, p.a0, p.a1)) continue;
          var hl = Math.hypot(hx, hy); best = tt; nx = hx / hl; ny = hy / hl; arcHit = p;
        }
      }
    }
    if (best === Infinity) return null;
    var X = x + best * dx, Y = y + best * dy, dn = dx * nx + dy * ny;
    if (arcHit) { X = arcHit.cx + arcHit.r * nx; Y = arcHit.cy + arcHit.r * ny; } // snap onto the circle: no drift
    return { x: X, y: Y, dx: dx - 2 * dn * nx, dy: dy - 2 * dn * ny };
  }
  function angIn(a, a0, a1) {
    var tw = 2 * PI, e = 1e-9;
    var d = ((a - a0) % tw + tw) % tw, span = ((a1 - a0) % tw + tw) % tw || tw;
    return d <= span + e || d >= tw - e;
  }


  // ---------- the bounce map (Birkhoff coordinates) ----------
  // Each wall hit becomes a point (s, p): s = where along the wall it hit (0..1 of the perimeter),
  // p = the outgoing velocity along the wall (sine of the angle from the normal, -1..1).
  // Area in (s, p) is conserved by the bounce, so one chaotic ball spreads evenly over the whole map.
  function wallInfo(T) {
    if (T._wi) return T._wi;
    var W = T.walls, info = [], off = 0;
    for (var i = 0; i < W.length; i++) {
      var w = W[i], rev = false, len;
      if (w.t === 's') len = Math.hypot(w.bx - w.ax, w.by - w.ay);
      else {
        var span = ((w.a1 - w.a0) % (2 * PI) + 2 * PI) % (2 * PI) || 2 * PI; len = w.r * span;
        var pv = W[(i + W.length - 1) % W.length];
        if (pv.t === 's') {
          var d0 = Math.hypot(w.cx + w.r * Math.cos(w.a0) - pv.bx, w.cy + w.r * Math.sin(w.a0) - pv.by);
          var d1 = Math.hypot(w.cx + w.r * Math.cos(w.a1) - pv.bx, w.cy + w.r * Math.sin(w.a1) - pv.by);
          rev = d1 < d0;
        }
      }
      info.push({ off: off, len: len, rev: rev }); off += len;
    }
    T._wi = { w: info, L: off };
    return T._wi;
  }
  function wallCoord(T, x, y, dx, dy) {
    var W = T.walls, I = wallInfo(T), best = Infinity, s = 0, p = 0;
    for (var i = 0; i < W.length; i++) {
      var w = W[i], d, si, tx, ty;
      if (w.t === 's') {
        var ex = w.bx - w.ax, ey = w.by - w.ay, L2 = ex * ex + ey * ey;
        var u = Math.max(0, Math.min(1, ((x - w.ax) * ex + (y - w.ay) * ey) / L2));
        d = Math.hypot(w.ax + u * ex - x, w.ay + u * ey - y);
        si = u * I.w[i].len; var L = Math.sqrt(L2); tx = ex / L; ty = ey / L;
      } else {
        var ang = Math.atan2(y - w.cy, x - w.cx);
        if (!angIn(ang, w.a0, w.a1)) continue;
        d = Math.abs(Math.hypot(x - w.cx, y - w.cy) - w.r);
        var da = ((ang - w.a0) % (2 * PI) + 2 * PI) % (2 * PI);
        if (da > 2 * PI - 1e-9) da = 0;
        si = w.r * da; tx = -Math.sin(ang); ty = Math.cos(ang);
        if (I.w[i].rev) { si = I.w[i].len - si; tx = -tx; ty = -ty; }
      }
      if (d < best) { best = d; s = (I.w[i].off + Math.max(0, Math.min(I.w[i].len, si))) / I.L; p = dx * tx + dy * ty; }
    }
    return [s, Math.max(-1, Math.min(1, p))];
  }
  // n bounces of one ball; returns flat [s0,p0,s1,p1,...] (stops early if the ball slips out at a corner)
  function bounceMap(T, x, y, dx, dy, n) {
    var out = [];
    for (var k = 0; k < n; k++) {
      var h = bounce(T, x, y, dx, dy);
      if (!h || !T.inside((x + h.x) / 2, (y + h.y) / 2)) break;
      var c = wallCoord(T, h.x, h.y, h.dx, h.dy);
      out.push(c[0], c[1]);
      x = h.x; y = h.y; dx = h.dx; dy = h.dy;
    }
    return out;
  }
  // share of a 24 x 12 grid of map cells that the points visit
  function coverage(pts) {
    var NS = 24, NP = 12, seen = new Uint8Array(NS * NP), c = 0;
    for (var i = 0; i < pts.length; i += 2) {
      var a = Math.min(NS - 1, Math.floor(pts[i] * NS)), b = Math.min(NP - 1, Math.floor((pts[i + 1] + 1) / 2 * NP));
      if (!seen[b * NS + a]) { seen[b * NS + a] = 1; c++; }
    }
    return c / (NS * NP);
  }

  root.BilliardCore = { makeTable: makeTable, solve: solve, density: density, rectExact: rectExact,
    unfold: unfold, ratio: ratio, bounce: bounce, buildGrid: buildGrid,
    bounceMap: bounceMap, coverage: coverage, wallCoord: wallCoord };
})(typeof self !== 'undefined' ? self : this);
