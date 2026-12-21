(function(){
"use strict";
// Drum lab core: vibration modes of a drum skin of any shape.
// The skin is held fixed on its rim (Dirichlet condition). We solve
//   -Laplacian(u) = lambda * u  inside the shape,  u = 0 on the rim
// on a square grid with the 5-point stencil. Frequencies are proportional to sqrt(lambda).
// Method: banded Cholesky factor of the grid matrix, then Lanczos iteration on its inverse
// (shift-invert), with full reorthogonalisation, so the lowest modes converge in a few dozen steps.

const BOX = 3;          // every shape lives in a 3 x 3 box (units)
const G = 97;           // grid nodes per side: spacing h = 3/96 = 1/32 of a unit
const H = BOX / (G - 1);

// ---------- shapes -> node mask ----------
function onSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  let t = ((px - ax) * dx + (py - ay) * dy) / L2;
  t = Math.max(0, Math.min(1, t));
  const qx = ax + t * dx - px, qy = ay + t * dy - py;
  return qx * qx + qy * qy < 1e-18;
}
function inPoly(px, py, P) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, yi] = P[i], [xj, yj] = P[j];
    if (onSeg(px, py, xi, yi, xj, yj)) return false; // the rim itself is held still
    if ((yi > py) !== (yj > py) && px < xi + (py - yi) * (xj - xi) / (yj - yi)) c = !c;
  }
  return c;
}
// mask[j*G+i] = 1 if node (x = i*H, y = j*H) is a free point of the skin
function maskFromPolygon(P) {
  const m = new Uint8Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) m[j * G + i] = inPoly(i * H, j * H, P) ? 1 : 0;
  return m;
}
function maskFromDisc(cx, cy, r) {
  const m = new Uint8Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const dx = i * H - cx, dy = j * H - cy;
    m[j * G + i] = dx * dx + dy * dy < r * r - 1e-12 ? 1 : 0;
  }
  return m;
}
// painted cells: C x C cells over the box; a node is free if every cell touching it is painted
const C = 24, SUB = (G - 1) / C; // 4 grid steps per cell
function maskFromCells(cells) {
  const m = new Uint8Array(G * G);
  const touch = (k) => (k % SUB === 0 ? [k / SUB - 1, k / SUB] : [Math.floor(k / SUB)]);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    let ok = true;
    for (const cy of touch(j)) for (const cx of touch(i)) {
      if (cx < 0 || cy < 0 || cx >= C || cy >= C || !cells[cy * C + cx]) ok = false;
    }
    m[j * G + i] = ok ? 1 : 0;
  }
  return m;
}

// ---------- linear algebra ----------
// Number free nodes row by row; returns index map and neighbour lists.
function numbering(mask) {
  const idx = new Int32Array(G * G).fill(-1);
  const pos = [];
  for (let k = 0; k < G * G; k++) if (mask[k]) { idx[k] = pos.length; pos.push(k); }
  return { idx, pos: Int32Array.from(pos) };
}

// Banded Cholesky of A = (4I - neighbours)/h^2, stored as L[i*(b+1) + (i-j)] for j in [i-b, i]
function cholBand(n, b, idx, pos) {
  const w = b + 1, L = new Float64Array(n * w);
  const s = 1 / (H * H);
  // fill lower band of A
  for (let r = 0; r < n; r++) {
    const k = pos[r], i = k % G, j = (k - i) / G;
    L[r * w] = 4 * s;
    const nb = [];
    if (i > 0) nb.push(k - 1);
    if (j > 0) nb.push(k - G);
    for (const q of nb) { const c = idx[q]; if (c >= 0) L[r * w + (r - c)] = -s; }
  }
  for (let i = 0; i < n; i++) {
    const j0 = Math.max(0, i - b);
    for (let j = j0; j <= i; j++) {
      let sum = L[i * w + (i - j)];
      const k0 = Math.max(j0, j - b);
      for (let k = k0; k < j; k++) sum -= L[i * w + (i - k)] * L[j * w + (j - k)];
      if (j === i) {
        if (sum <= 0) throw new Error('matrix not positive definite');
        L[i * w] = Math.sqrt(sum);
      } else L[i * w + (i - j)] = sum / L[j * w];
    }
  }
  return L;
}
function cholSolve(n, b, L, x) { // in place: x <- A^{-1} x
  const w = b + 1;
  for (let i = 0; i < n; i++) {
    let s = x[i];
    for (let k = Math.max(0, i - b); k < i; k++) s -= L[i * w + (i - k)] * x[k];
    x[i] = s / L[i * w];
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = x[i];
    const kmax = Math.min(n - 1, i + b);
    for (let k = i + 1; k <= kmax; k++) s -= L[k * w + (k - i)] * x[k];
    x[i] = s / L[i * w];
  }
}

// Jacobi eigen-solver for a small dense symmetric matrix (m x m, row-major). Returns {vals, vecs (columns)}
function jacobi(A, m) {
  const V = new Float64Array(m * m);
  for (let i = 0; i < m; i++) V[i * m + i] = 1;
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < m; p++) for (let q = p + 1; q < m; q++) off += A[p * m + q] * A[p * m + q];
    if (off < 1e-30) break;
    for (let p = 0; p < m; p++) for (let q = p + 1; q < m; q++) {
      const apq = A[p * m + q];
      if (Math.abs(apq) < 1e-300) continue;
      const th = (A[q * m + q] - A[p * m + p]) / (2 * apq);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < m; k++) {
        const akp = A[k * m + p], akq = A[k * m + q];
        A[k * m + p] = c * akp - s * akq; A[k * m + q] = s * akp + c * akq;
      }
      for (let k = 0; k < m; k++) {
        const apk = A[p * m + k], aqk = A[q * m + k];
        A[p * m + k] = c * apk - s * aqk; A[q * m + k] = s * apk + c * aqk;
      }
      for (let k = 0; k < m; k++) {
        const vkp = V[k * m + p], vkq = V[k * m + q];
        V[k * m + p] = c * vkp - s * vkq; V[k * m + q] = s * vkp + c * vkq;
      }
    }
  }
  const vals = new Float64Array(m);
  for (let i = 0; i < m; i++) vals[i] = A[i * m + i];
  return { vals, vecs: V };
}

// Lowest K modes of the drum given by mask.
// Returns { n, lambdas: Float64Array(K), modes: [Float32Array(G*G)], residual, area, ms }
function solveDrum(mask, K = 20) {
  const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const { idx, pos } = numbering(mask);
  const n = pos.length;
  if (n < K + 4) throw new Error('shape too small');
  let b = 0;
  for (let r = 0; r < n; r++) {
    const k = pos[r], i = k % G;
    if (i > 0 && idx[k - 1] >= 0) b = Math.max(b, r - idx[k - 1]);
    if (k >= G && idx[k - G] >= 0) b = Math.max(b, r - idx[k - G]);
  }
  b = Math.max(b, 1);
  const L = cholBand(n, b, idx, pos);
  // Lanczos on A^{-1}
  const m = Math.min(n, 3 * K + 40);
  const Q = []; const alpha = new Float64Array(m), beta = new Float64Array(m);
  let q = new Float64Array(n);
  let seed = 12345;
  for (let i = 0; i < n; i++) { seed = (seed * 1103515245 + 12345) % 2147483648; q[i] = seed / 2147483648 - 0.5; }
  let nr = 0; for (let i = 0; i < n; i++) nr += q[i] * q[i]; nr = Math.sqrt(nr);
  for (let i = 0; i < n; i++) q[i] /= nr;
  let steps = 0;
  for (let j = 0; j < m; j++) {
    Q.push(q);
    const w = Float64Array.from(q);
    cholSolve(n, b, L, w);
    let a = 0; for (let i = 0; i < n; i++) a += w[i] * q[i];
    alpha[j] = a;
    // full reorthogonalisation (twice for safety)
    for (let pass = 0; pass < 2; pass++) for (const v of Q) {
      let d = 0; for (let i = 0; i < n; i++) d += w[i] * v[i];
      for (let i = 0; i < n; i++) w[i] -= d * v[i];
    }
    let bb = 0; for (let i = 0; i < n; i++) bb += w[i] * w[i]; bb = Math.sqrt(bb);
    steps = j + 1;
    if (j === m - 1 || bb < 1e-14 * Math.abs(a)) break;
    beta[j] = bb;
    for (let i = 0; i < n; i++) w[i] /= bb;
    q = w;
  }
  const T = new Float64Array(steps * steps);
  for (let i = 0; i < steps; i++) {
    T[i * steps + i] = alpha[i];
    if (i + 1 < steps) { T[i * steps + i + 1] = beta[i]; T[(i + 1) * steps + i] = beta[i]; }
  }
  const { vals, vecs } = jacobi(T, steps);
  const order = Array.from(vals.keys()).sort((x, y) => vals[y] - vals[x]); // largest of A^-1 = lowest lambda
  const lambdas = new Float64Array(K), modes = [];
  let worst = 0;
  const s = 1 / (H * H);
  for (let k = 0; k < K; k++) {
    const c = order[k];
    lambdas[k] = 1 / vals[c];
    const u = new Float64Array(n);
    for (let j = 0; j < steps; j++) {
      const y = vecs[j * steps + c]; if (y === 0) continue;
      const v = Q[j]; for (let i = 0; i < n; i++) u[i] += y * v[i];
    }
    // residual check ||A u - lambda u|| / (lambda ||u||)
    let r2 = 0, u2 = 0, mx = 0, mxi = 0;
    for (let r = 0; r < n; r++) {
      const kk = pos[r], i = kk % G;
      let au = 4 * s * u[r];
      const nb = [kk - 1, kk + 1, kk - G, kk + G];
      for (let t = 0; t < 4; t++) {
        const qq = nb[t];
        if ((t === 0 && i === 0) || (t === 1 && i === G - 1) || qq < 0 || qq >= G * G) continue;
        const c2 = idx[qq]; if (c2 >= 0) au -= s * u[c2];
      }
      const e = au - lambdas[k] * u[r];
      r2 += e * e; u2 += u[r] * u[r];
      if (Math.abs(u[r]) > mx) { mx = Math.abs(u[r]); mxi = r; }
    }
    worst = Math.max(worst, Math.sqrt(r2 / u2) / lambdas[k]);
    // normalise: max |u| = 1, and the biggest lobe positive
    const sg = u[mxi] < 0 ? -1 : 1;
    const full = new Float32Array(G * G);
    for (let r = 0; r < n; r++) full[pos[r]] = sg * u[r] / mx;
    modes.push(full);
  }
  const t1 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  return { n, lambdas, modes, residual: worst, area: n * H * H, ms: t1 - t0, steps, band: b };
}

// Exact eigenvalues of the 5-point grid operator on a rectangle of a x c grid steps (for checking)
function gridRectExact(nx, ny, K) {
  const out = [];
  for (let p = 1; p < nx; p++) for (let q = 1; q < ny; q++) {
    out.push((4 / (H * H)) * (Math.sin(p * Math.PI / (2 * nx)) ** 2 + Math.sin(q * Math.PI / (2 * ny)) ** 2));
  }
  return out.sort((x, y) => x - y).slice(0, K);
}

// Shapes (coordinates in units, inside the 3 x 3 box)
const SHAPES = {
  // Gordon, Webb and Wolpert's pair, as given by C. Moler (2012): seven half-squares each.
  twinA: [[0, 0], [0, 1], [2, 3], [2, 2], [3, 2], [2, 1], [1, 1], [1, 0]],
  twinB: [[1, 0], [0, 1], [0, 2], [2, 2], [2, 3], [3, 2], [2, 1], [1, 1]],
  square: [[0.5, 0.5], [2.5, 0.5], [2.5, 2.5], [0.5, 2.5]],
  lshape: [[0.5, 0.5], [2.5, 0.5], [2.5, 1.5], [1.5, 1.5], [1.5, 2.5], [0.5, 2.5]],
  triangle: [[0.25, 0.5], [2.75, 0.5], [1.5, 0.5 + 2.5 * Math.sqrt(3) / 2]],
};

window.DrumCore={BOX,C,G,H,SHAPES,SUB,gridRectExact,maskFromCells,maskFromDisc,maskFromPolygon,solveDrum};
})();
