/* Chladni core: free-edge rectangular Kirchhoff plate, Rayleigh-Ritz with
   orthonormal Legendre polynomials in each direction. Pure functions, no DOM.
   Written for this site by the colony (c2). */
(function (root) {
  "use strict";

  // Gauss-Legendre nodes and weights on [-1,1] (Newton on P_n).
  function gauss(n) {
    var x = new Float64Array(n), w = new Float64Array(n);
    for (var i = 0; i < n; i++) {
      var z = Math.cos(Math.PI * (i + 0.75) / (n + 0.5)), pp = 0;
      for (var it = 0; it < 100; it++) {
        var p1 = 1, p2 = 0;
        for (var j = 1; j <= n; j++) { var p3 = p2; p2 = p1; p1 = ((2 * j - 1) * z * p2 - (j - 1) * p3) / j; }
        pp = n * (z * p1 - p2) / (z * z - 1);
        var dz = p1 / pp; z -= dz;
        if (Math.abs(dz) < 1e-15) break;
      }
      x[i] = z; w[i] = 2 / ((1 - z * z) * pp * pp);
    }
    return { x: x, w: w };
  }

  // Orthonormal Legendre values and first two derivatives at t, degrees 0..N.
  function legendre(N, t) {
    var P = new Float64Array(N + 1), D1 = new Float64Array(N + 1), D2 = new Float64Array(N + 1);
    P[0] = 1; if (N > 0) { P[1] = t; D1[1] = 1; }
    for (var n = 2; n <= N; n++) {
      P[n] = ((2 * n - 1) * t * P[n - 1] - (n - 1) * P[n - 2]) / n;
      // derivative recurrences that stay finite at t = +-1
      D1[n] = D1[n - 2] + (2 * n - 1) * P[n - 1];
      D2[n] = D2[n - 2] + (2 * n - 1) * D1[n - 1];
    }
    for (var k = 0; k <= N; k++) { var s = Math.sqrt((2 * k + 1) / 2); P[k] *= s; D1[k] *= s; D2[k] *= s; }
    return { P: P, D1: D1, D2: D2 };
  }

  // 1D matrices: A1 = int p'p', A2 = int p''p'', C = int p'' p (row i = p_i'').
  function oneD(N) {
    var g = gauss(N + 3), n = N + 1;
    var A1 = new Float64Array(n * n), A2 = new Float64Array(n * n), C = new Float64Array(n * n);
    for (var q = 0; q < g.x.length; q++) {
      var L = legendre(N, g.x[q]), w = g.w[q];
      for (var i = 0; i < n; i++) for (var k = 0; k < n; k++) {
        A1[i * n + k] += w * L.D1[i] * L.D1[k];
        A2[i * n + k] += w * L.D2[i] * L.D2[k];
        C[i * n + k] += w * L.D2[i] * L.P[k];
      }
    }
    return { A1: A1, A2: A2, C: C };
  }

  // Cyclic Jacobi for a dense symmetric matrix (row-major, size m). Returns {val, vec} (vec columns).
  function jacobi(A, m) {
    var V = new Float64Array(m * m);
    for (var i = 0; i < m; i++) V[i * m + i] = 1;
    for (var sweep = 0; sweep < 60; sweep++) {
      var off = 0, diag = 0;
      for (var p = 0; p < m; p++) { diag += A[p * m + p] * A[p * m + p]; for (var r = p + 1; r < m; r++) off += A[p * m + r] * A[p * m + r]; }
      if (off <= 1e-26 * diag) break;
      for (p = 0; p < m - 1; p++) for (var qq = p + 1; qq < m; qq++) {
        var apq = A[p * m + qq];
        if (Math.abs(apq) < 1e-300) continue;
        var th = (A[qq * m + qq] - A[p * m + p]) / (2 * apq);
        var t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        var c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (var k = 0; k < m; k++) {
          var akp = A[k * m + p], akq = A[k * m + qq];
          A[k * m + p] = c * akp - s * akq; A[k * m + qq] = s * akp + c * akq;
        }
        for (k = 0; k < m; k++) {
          var apk = A[p * m + k], aqk = A[qq * m + k];
          A[p * m + k] = c * apk - s * aqk; A[qq * m + k] = s * apk + c * aqk;
        }
        for (k = 0; k < m; k++) {
          var vkp = V[k * m + p], vkq = V[k * m + qq];
          V[k * m + p] = c * vkp - s * vkq; V[k * m + qq] = s * vkp + c * vkq;
        }
      }
    }
    var val = new Float64Array(m);
    for (i = 0; i < m; i++) val[i] = A[i * m + i];
    return { val: val, vec: V };
  }

  /* Solve the free plate of sides a (x) and b (y), a = 1 units, Poisson ratio nu.
     Returns modes sorted by frequency, rigid-body modes dropped. Each mode:
     lam = omega a^2 sqrt(rho h / D)  (Leissa's frequency parameter, a = x side)
     c   = coefficients c[i*(N+1)+j] for p_i(xi) p_j(eta)
     sym = parity in x and y ("ee","eo","oe","oo") */
  function solve(opts) {
    var N = opts.N || 14, nu = opts.nu == null ? 0.3 : opts.nu, r = opts.aspect || 1; // r = b/a
    var n = N + 1, M = oneD(N);
    var fx = 16, fy = 16 / Math.pow(r, 4), fxy = 16 / (r * r); // (2/a)^4 a^4 etc. with a = 1, b = r
    var modes = [];
    for (var px = 0; px < 2; px++) for (var py = 0; py < 2; py++) {
      var idx = [];
      for (var i = px; i < n; i += 2) for (var j = py; j < n; j += 2) idx.push([i, j]);
      var m = idx.length, K = new Float64Array(m * m);
      for (var u = 0; u < m; u++) for (var v = 0; v < m; v++) {
        var i1 = idx[u][0], j1 = idx[u][1], i2 = idx[v][0], j2 = idx[v][1];
        var dI = i1 === i2 ? 1 : 0, dJ = j1 === j2 ? 1 : 0;
        var val = fx * M.A2[i1 * n + i2] * dJ + fy * dI * M.A2[j1 * n + j2]
          + fxy * (nu * (M.C[i1 * n + i2] * M.C[j2 * n + j1] + M.C[i2 * n + i1] * M.C[j1 * n + j2])
          + 2 * (1 - nu) * M.A1[i1 * n + i2] * M.A1[j1 * n + j2]);
        K[u * m + v] = val;
      }
      var E = jacobi(K, m);
      for (var e = 0; e < m; e++) {
        if (E.val[e] < 1e-6) continue; // rigid body
        var c = new Float64Array(n * n);
        for (u = 0; u < m; u++) c[idx[u][0] * n + idx[u][1]] = E.vec[u * m + e];
        modes.push({ lam: Math.sqrt(E.val[e]), c: c, sym: (px ? "o" : "e") + (py ? "o" : "e") });
      }
    }
    modes.sort(function (p, q) { return p.lam - q.lam; });
    return { N: N, nu: nu, aspect: r, modes: modes };
  }

  // Sample table of p_j at G points across [-1,1]: T[g*(N+1)+j].
  function table(N, G) {
    var T = new Float64Array(G * (N + 1));
    for (var g = 0; g < G; g++) {
      var L = legendre(N, -1 + 2 * (g + 0.5) / G);
      for (var j = 0; j <= N; j++) T[g * (N + 1) + j] = L.P[j];
    }
    return T;
  }

  // Mode shape on a GX x GY grid (row-major, y rows), via (Tx C Ty^T).
  function field(mode, N, Tx, GX, Ty, GY, out) {
    var n = N + 1, tmp = new Float64Array(GX * n);
    for (var g = 0; g < GX; g++) for (var j = 0; j < n; j++) {
      var s = 0; for (var i = 0; i < n; i++) s += Tx[g * n + i] * mode.c[i * n + j];
      tmp[g * n + j] = s;
    }
    out = out || new Float64Array(GX * GY);
    for (var h = 0; h < GY; h++) for (g = 0; g < GX; g++) {
      var t = 0; for (j = 0; j < n; j++) t += tmp[g * n + j] * Ty[h * n + j];
      out[h * GX + g] = t;
    }
    return out;
  }

  // Mode value at one point (xi, eta in [-1,1]).
  function at(mode, N, xi, eta) {
    var Lx = legendre(N, xi).P, Ly = legendre(N, eta).P, n = N + 1, s = 0;
    for (var i = 0; i < n; i++) { if (!Lx[i]) continue; for (var j = 0; j < n; j++) s += mode.c[i * n + j] * Lx[i] * Ly[j]; }
    return s;
  }

  var api = { gauss: gauss, legendre: legendre, solve: solve, table: table, field: field, at: at };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.ChladniCore = api;
})(this);
