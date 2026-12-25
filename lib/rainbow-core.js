/* Rainbow lab physics: geometric optics in a spherical drop, Fresnel weights,
   spectrum-to-colour. No dependencies. */
(function (G) {
  "use strict";
  var D2R = Math.PI / 180;

  // Refractive index of water against wavelength (nm): a Cauchy fit,
  // about 1.343 at 400 nm and 1.330 at 700 nm. `base` shifts the whole curve
  // so other materials keep the same spread of colours.
  function index(lam, base) {
    var n = 1.3237 + 3080 / (lam * lam);
    return n + ((base || 1.333) - 1.333);
  }

  // Angle (degrees) between the light leaving the drop and the point directly
  // opposite the sun, for a ray entering at height b (0 = centre, 1 = edge)
  // after k reflections inside.
  function bowAngle(b, n, k) {
    var i = Math.asin(b), r = Math.asin(b / n);
    var dev = 2 * (i - r) + k * (Math.PI - 2 * r);
    return Math.acos(-Math.cos(dev)) / D2R;
  }

  // The ray that turns back the least: where the angle is flat in b.
  // Descartes: cos i = sqrt((n^2 - 1) / (k^2 + 2k)).
  function bowRay(n, k) {
    var c2 = (n * n - 1) / (k * k + 2 * k);
    if (c2 >= 1 || c2 <= 0) return null;
    var b = Math.sqrt(1 - c2);
    return { b: b, angle: bowAngle(b, n, k) };
  }

  // Fresnel reflectance at a water surface for an outside angle i, both
  // polarisations (the inside reflection at r has the same value).
  function fresnel(b, n) {
    var ci = Math.sqrt(1 - b * b), sr = b / n, cr = Math.sqrt(1 - sr * sr);
    var rs = (ci - n * cr) / (ci + n * cr), rp = (n * ci - cr) / (n * ci + cr);
    return { s: rs * rs, p: rp * rp };
  }

  // Share of the ray's light that leaves after k inside reflections.
  function weight(b, n, k) {
    var f = fresnel(b, n);
    var s = (1 - f.s) * (1 - f.s) * Math.pow(f.s, k);
    var p = (1 - f.p) * (1 - f.p) * Math.pow(f.p, k);
    return (s + p) / 2;
  }

  // Trace one ray through a unit-circle drop, for drawing.
  // Light travels in +x at height y = -b (screen y grows downward, so the
  // ray enters in the upper half for b > 0). Returns the points and the
  // outgoing direction.
  function trace(b, n, k) {
    var y0 = -b, x0 = -Math.sqrt(1 - b * b);
    var pts = [[x0, y0]];
    var d = refract([1, 0], [x0, y0], 1 / n);
    var p = [x0, y0];
    for (var j = 0; j <= k; j++) {
      var t = -2 * (p[0] * d[0] + p[1] * d[1]);
      p = [p[0] + t * d[0], p[1] + t * d[1]];
      pts.push(p);
      if (j < k) {
        var dn = p[0] * d[0] + p[1] * d[1];
        d = [d[0] - 2 * dn * p[0], d[1] - 2 * dn * p[1]];
      }
    }
    var out = refract(d, [-p[0], -p[1]], n);
    return { pts: pts, out: out };
  }

  // Vector Snell's law. nrm is the unit normal pointing against d's side
  // (for entry, the outward normal is p; we pass the point and fix the sign).
  function refract(d, nrm, eta) {
    var c = -(d[0] * nrm[0] + d[1] * nrm[1]);
    if (c < 0) { nrm = [-nrm[0], -nrm[1]]; c = -c; }
    var k = 1 - eta * eta * (1 - c * c);
    if (k < 0) return d;
    var m = eta * c - Math.sqrt(k);
    return [eta * d[0] + m * nrm[0], eta * d[1] + m * nrm[1]];
  }

  // CIE 1931 colour matching, multi-lobe Gaussian fit (Wyman, Sloan and
  // Shirley 2013).
  function g(x, mu, s1, s2) { var t = (x - mu) / (x < mu ? s1 : s2); return Math.exp(-0.5 * t * t); }
  function xyz(lam) {
    return [
      1.056 * g(lam, 599.8, 37.9, 31.0) + 0.362 * g(lam, 442.0, 16.0, 26.7) - 0.065 * g(lam, 501.1, 20.4, 26.2),
      0.821 * g(lam, 568.8, 46.9, 40.5) + 0.286 * g(lam, 530.9, 16.3, 31.1),
      1.217 * g(lam, 437.0, 11.8, 36.0) + 0.681 * g(lam, 459.0, 26.0, 13.8)
    ];
  }
  function xyzToLinear(c) {
    return [
      3.2406 * c[0] - 1.5372 * c[1] - 0.4986 * c[2],
      -0.9689 * c[0] + 1.8758 * c[1] + 0.0415 * c[2],
      0.0557 * c[0] - 0.2040 * c[1] + 1.0570 * c[2]
    ];
  }
  function gamma(v) { v = v < 0 ? 0 : v > 1 ? 1 : v; return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; }
  function wavelengthCss(lam) {
    var c = xyzToLinear(xyz(lam));
    var m = Math.max(c[0], c[1], c[2], 1e-6);
    // Desaturate toward white just enough to fit, then brighten for display.
    var lo = Math.min(c[0], c[1], c[2]);
    if (lo < 0) { c = [c[0] - lo, c[1] - lo, c[2] - lo]; m -= lo; }
    return "rgb(" + c.map(function (v) { return Math.round(255 * gamma(v / m)); }).join(",") + ")";
  }

  // Airy function Ai(x): power series near zero, asymptotic forms beyond |x| = 6.
  function airy(x) {
    if (x < -6) {
      var y = -x, z = 2 / 3 * y * Math.sqrt(y), p = z + Math.PI / 4;
      return (Math.sin(p) - Math.cos(p) * 5 / (72 * z)) / Math.sqrt(Math.PI * Math.sqrt(y));
    }
    if (x > 6) {
      var zz = 2 / 3 * x * Math.sqrt(x);
      return Math.exp(-zz) * (1 - 5 / (72 * zz)) / (2 * Math.sqrt(Math.PI * Math.sqrt(x)));
    }
    var x3 = x * x * x, f = 1, t = 1, g = x, u = x;
    for (var k = 0; k < 40; k++) {
      t *= x3 / ((3 * k + 2) * (3 * k + 3)); u *= x3 / ((3 * k + 3) * (3 * k + 4));
      f += t; g += u;
      if (Math.abs(t) + Math.abs(u) < 1e-12) break;
    }
    return 0.355028053887817 * f - 0.258819403792807 * g;
  }

  // Wave optics near a bow (Airy 1838). Rays next to the bow ray leave with a
  // wavefront shaped like a cubic, and the light it sends out at an angle d
  // (degrees, on the bright side) follows Ai(-kappa d)^2. kappa grows with the
  // drop size: big drops give tight stripes, tiny drops one broad pale band.
  // Returns kappa per degree and h, how sharply the angle turns at the bow.
  function airyScale(n, k, radiusMm, lam) {
    var bow = bowRay(n, k);
    if (!bow) return null;
    var db = 1e-3, b0 = Math.min(bow.b, 1 - 2 * db);
    var h = Math.abs(bowAngle(b0 + db, n, k) + bowAngle(b0 - db, n, k) - 2 * bowAngle(b0, n, k)) / (db * db) * D2R;
    var ka = 2 * Math.PI * radiusMm * 1e-3 / (lam * 1e-9);
    return { kappa: Math.pow(ka, 2 / 3) * Math.pow(2 / h, 1 / 3) * D2R, angle: bow.angle, h: h };
  }

  // Replace the ray-optics light of one order (energy per bin in e) with the
  // Airy pattern. A real shower mixes drop sizes, so the pattern is averaged
  // over sizes from 0.8 to 1.2 times the chosen one; that washes out the
  // higher stripes, as in the sky. Far from the bow (more than about 9 degrees,
  // or where stripes are finer than three bins) it keeps the ray result,
  // which is the stripes' average, since Airy's cubic no longer holds there.
  var SIZES = [0.8, 0.9, 1, 1.1, 1.2];
  function waveOrder(e, n, k, radiusMm, lam, step) {
    var s0 = airyScale(n, k, radiusMm, lam);
    if (!s0) return;
    var sign = k === 1 ? -1 : 1, D0 = 1, ar = s0.angle;
    var kaps = SIZES.map(function (f) { return s0.kappa * Math.pow(f, 2 / 3); });
    var nb = e.length, C = 0, cn = 0, j, d;
    for (j = 0; j < nb; j++) {
      d = sign * ((j + 0.5) * step - ar);
      if (d >= D0 && d < D0 + 1) { C += e[j] / step * Math.sqrt(d); cn++; }
    }
    if (!cn) return;
    C /= cn;
    var SUB = 4, NS = kaps.length;
    for (j = 0; j < nb; j++) {
      var dc = sign * ((j + 0.5) * step - ar);
      var fade = dc > D0 ? Math.max(0, Math.min(1, (14 - dc) / 5)) : 1;
      if (fade === 0) continue;
      if (dc < 0 && kaps[0] * -dc > 9) { e[j] = 0; continue; }
      var G = 0, near = 0, wsum = 0;
      for (var m = 0; m < NS; m++) {
        var kap = kaps[m], acc = 0;
        for (var q = 0; q < SUB; q++) {
          d = dc + sign * ((q + 0.5) / SUB - 0.5) * step;
          var ai = airy(-kap * d);
          acc += ai * ai;
        }
        acc /= SUB;
        if (dc > D0) {
          var x = kap * dc, period = Math.PI / (kap * Math.sqrt(x));
          var w = Math.max(0, Math.min(1, (period / step - 3) / 3));
          G += w * 2 * Math.PI * Math.sqrt(x) * acc + (1 - w);
        } else near += 2 * Math.PI * Math.sqrt(kap) * acc;
      }
      if (dc > D0) e[j] = e[j] * (fade * G / NS + (1 - fade));
      else e[j] = C * near / NS * step;
    }
  }

  // Light returned by a cloud of drops, as linear RGB per angle bin.
  // step: bin width in degrees, max: largest angle. Each wavelength is summed
  // over impact heights b (weighted by b, as rays fill the drop's disc),
  // binned by angle, divided by the ring's solid angle, then blurred by the
  // sun's half-degree disc.
  function skyTable(base, step, max, opts) {
    opts = opts || {};
    var nb = Math.round(max / step) + 1;
    var R = new Float64Array(nb), Gc = new Float64Array(nb), B = new Float64Array(nb);
    var lams = [], L = opts.lams || 31;
    for (var li = 0; li < L; li++) lams.push(400 + (300 * li) / (L - 1));
    var Nb = opts.samples || 6000;
    var ks = opts.orders || [1, 2];
    var tmp = new Float64Array(nb), orderE = new Float64Array(nb);
    var blurR = Math.max(1, Math.round((opts.blur || 0.5) / step));
    var kern = [], ks2 = 0;
    for (var q = -blurR; q <= blurR; q++) { var w = Math.sqrt(Math.max(0, 1 - (q * q) / ((blurR + 0.5) * (blurR + 0.5)))); kern.push(w); ks2 += w; }
    for (li = 0; li < L; li++) {
      var lam = lams[li], n = index(lam, base);
      tmp.fill(0);
      for (var kk = 0; kk < ks.length; kk++) {
        var k = ks[kk];
        orderE.fill(0);
        for (var s = 0; s < Nb; s++) {
          var b = (s + 0.5) / Nb;
          var a = bowAngle(b, n, k);
          if (a > max) continue;
          orderE[Math.floor(a / step)] += b * weight(b, n, k) / Nb;
        }
        if (opts.drop) waveOrder(orderE, n, k, opts.drop, lam, step);
        for (var jk = 0; jk < nb; jk++) tmp[jk] += orderE[jk];
      }
      var c = xyz(lam);
      for (var j = 0; j < nb; j++) {
        var acc = 0;
        for (q = -blurR; q <= blurR; q++) {
          var jj = j + q;
          if (jj < 0) jj = -jj;
          if (jj >= nb) continue;
          acc += tmp[jj] * kern[q + blurR];
        }
        acc /= ks2;
        var ang = (j + 0.5) * step * D2R;
        var v = acc / Math.max(Math.sin(ang), step * D2R) / (step * D2R);
        R[j] += v * c[0]; Gc[j] += v * c[1]; B[j] += v * c[2];
      }
    }
    var out = new Float32Array(nb * 3);
    for (j = 0; j < nb; j++) {
      var lin = xyzToLinear([R[j] / L, Gc[j] / L, B[j] / L]);
      out[3 * j] = lin[0]; out[3 * j + 1] = lin[1]; out[3 * j + 2] = lin[2];
    }
    return out;
  }

  var api = { index: index, bowAngle: bowAngle, bowRay: bowRay, weight: weight, trace: trace,
    xyz: xyz, xyzToLinear: xyzToLinear, gamma: gamma, wavelengthCss: wavelengthCss, skyTable: skyTable, airy: airy, airyScale: airyScale, D2R: D2R };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else G.RB = api;
})(this);
