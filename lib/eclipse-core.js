// Solar eclipse geometry from Besselian elements. No page code here, so it can be tested alone.
// Method: Explanatory Supplement to the Astronomical Almanac; Meeus, Elements of Solar Eclipses.
(function () {
  'use strict';
  var D = Math.PI / 180, FL = 0.99664719, ROT = 0.00417807, KM = 6371;
  var sin = Math.sin, cos = Math.cos, abs = Math.abs;

  function load() {
    var sc = window.ECL_SCALE.map(function (p) { return Math.pow(10, p); });
    return window.ECL_DATA.split('\n').map(function (line, i) {
      var v = line.split(' ').map(function (s, k) { return +s / sc[k]; });
      var e = { i: i, t0: v[1], dt: v[2], x: v.slice(3, 7), y: v.slice(7, 11), d: v.slice(11, 14), mu: v.slice(14, 16), l1: v.slice(16, 19), l2: v.slice(19, 22), f1: v[22], f2: v[23] };
      // The source predicted today's clock drift in 2006. Since then it has been measured: about 69.2 s for these years.
      if (v[0] > 2457754 && v[0] < 2464694) e.dt = 69.2;
      // milliseconds (UT) at hour t0 on the day whose t0 falls nearest to greatest eclipse
      e.ms0 = (Math.round(v[0] - 0.5 - v[1] / 24) + v[1] / 24 - 2440587) * 864e5 - e.dt * 1000;
      e.year = new Date(e.ms0).getUTCFullYear();
      return e;
    });
  }
  function poly(c, t) { var s = 0, i; for (i = c.length - 1; i >= 0; i--) s = s * t + c[i]; return s; }
  function time(e, t) { return new Date(e.ms0 + t * 36e5); }

  function place(lat, lon) {
    var p = lat * D, u = Math.atan2(FL * sin(p), cos(p));
    return { lat: lat, lon: lon, s: FL * sin(u), c: cos(u), sp: sin(p), cp: cos(p) };
  }
  // The sky at hour t. Units: everything divided by the Sun's radius as seen from here.
  function at(e, o, t) {
    var d = poly(e.d, t) * D, H = (poly(e.mu, t) + o.lon - ROT * e.dt) * D, sd = sin(d), cd = cos(d), sH = sin(H), cH = cos(H);
    var u = poly(e.x, t) - o.c * sH, v = poly(e.y, t) - (o.s * cd - o.c * cH * sd), z = o.s * sd + o.c * cH * cd;
    var L1 = poly(e.l1, t) - z * e.f1, L2 = poly(e.l2, t) - z * e.f2, m = Math.hypot(u, v);
    var alt = Math.asin(o.sp * sd + o.cp * cd * cH);
    return { t: t, u: u, v: v, m: m, L1: L1, L2: L2, alt: alt / D, H: H, d: d, mag: (L1 - m) / (L1 + L2), ratio: (L1 - L2) / (L1 + L2), sep: 2 * m / (L1 + L2) };
  }
  // Where the Moon is drawn: x right, y up, straight up = zenith, Sun radius 1.
  function sky(s, o) {
    var q = Math.atan2(sin(s.H) * o.cp, o.sp * cos(s.d) - o.cp * sin(s.d) * cos(s.H)), a = Math.atan2(s.u, s.v) - q;
    return { x: -s.sep * sin(a), y: s.sep * cos(a), r: s.ratio };
  }
  function azimuth(s, o) { var a = Math.atan2(-cos(s.d) * sin(s.H), sin(s.d) * o.cp - cos(s.d) * cos(s.H) * o.sp) / D; return (a + 360) % 360; }
  // Share of the Sun's area that is covered
  function covered(s) {
    var r = s.ratio, c = s.sep;
    if (c >= 1 + r) return 0;
    if (c <= abs(1 - r)) return r >= 1 ? 1 : r * r;
    var a = Math.acos((c * c + 1 - r * r) / (2 * c)), b = Math.acos((c * c + r * r - 1) / (2 * c * r));
    return (a - sin(a) * cos(a) + r * r * (b - sin(b) * cos(b))) / Math.PI;
  }
  function mid(e, o) { // hour of smallest distance between the centres
    var t = 0, k;
    for (k = 0; k < 8; k++) {
      var h = 0.02, a = at(e, o, t - h), b = at(e, o, t), c = at(e, o, t + h);
      var A = a.m * a.m, B = b.m * b.m, C = c.m * c.m, den = A - 2 * B + C, step = den > 0 ? h * (A - C) / (2 * den) : 0;
      step = Math.max(-1, Math.min(1, step)); t = Math.max(-5, Math.min(5, t + step));
      if (abs(step) < 1e-6) break;
    }
    return t;
  }
  function root(f, a, b) { var fa = f(a), k, c; for (k = 0; k < 40; k++) { c = (a + b) / 2; if ((f(c) > 0) === (fa > 0)) a = c; else b = c; } return (a + b) / 2; }
  var HOR = -0.57; // the Sun's centre is seen on the horizon at this true altitude

  // What someone at o sees of eclipse e. null = nothing above the horizon.
  function local(e, o) {
    var tm = mid(e, o), m = at(e, o, tm);
    if (m.mag <= 0) return null;
    var out = function (t) { var s = at(e, o, t); return s.m - s.L1; }, up = function (t) { return at(e, o, t).alt - HOR; };
    var a = tm, b = tm;
    while (out(a) < 0 && tm - a < 4) a -= 0.25;
    while (out(b) < 0 && b - tm < 4) b += 0.25;
    var r = { e: e, c1: root(out, a, a + 0.25), c4: root(out, b - 0.25, b), mid: tm, rise: false, set: false };
    // keep only the part with the Sun up
    var n = 24, best = null, first = null, last = null, i, t;
    for (i = 0; i <= n; i++) {
      t = r.c1 + (r.c4 - r.c1) * i / n;
      if (up(t) > 0) { if (first === null) first = i; last = i; }
    }
    if (first === null) return null;
    var T = function (i) { return r.c1 + (r.c4 - r.c1) * i / n; };
    r.from = r.c1; r.to = r.c4;
    if (first > 0) { r.from = root(up, T(first - 1), T(first)); r.rise = true; }
    if (last < n) { r.to = root(up, T(last), T(last + 1)); r.set = true; }
    r.best = up(tm) > 0 ? tm : abs(r.from - tm) < abs(r.to - tm) ? r.from : r.to;
    r.s = at(e, o, r.best);
    r.cov = covered(r.s);
    if (r.s.mag <= 0.005) return null;
    r.kind = 'partial';
    if (r.s.m < abs(r.s.L2)) {
      r.kind = r.s.L2 < 0 ? 'total' : 'ring';
      var inn = function (t) { var s = at(e, o, t); return s.m - abs(s.L2); };
      a = tm; b = tm;
      while (inn(a) < 0 && tm - a < 0.3) a -= 0.01;
      while (inn(b) < 0 && b - tm < 0.3) b += 0.01;
      r.c2 = root(inn, a, a + 0.01); r.c3 = root(inn, b - 0.01, b);
      r.dur = (Math.min(r.c3, r.to) - Math.max(r.c2, r.from)) * 3600;
    }
    return r;
  }
  // Point on the ground at the centre of the shadow at hour t
  function centre(e, t) {
    var x = poly(e.x, t), y = poly(e.y, t), d = poly(e.d, t) * D, w = 1 / Math.sqrt(1 - 0.006694385 * cos(d) * cos(d));
    var y1 = w * y, b1 = w * sin(d), b2 = FL * w * cos(d), B = 1 - x * x - y1 * y1;
    if (B < 0) return null;
    B = Math.sqrt(B);
    var H = Math.atan2(x, B * b2 - y1 * b1), p = Math.asin(B * b1 + y1 * b2), lon = H / D - poly(e.mu, t) + ROT * e.dt;
    return { t: t, lat: Math.atan(1.00336409 * Math.tan(p)) / D, lon: ((lon + 180) % 360 + 360) % 360 - 180, L2: poly(e.l2, t) - B * e.f2 };
  }
  function path(e) {
    if (e.path) return e.path;
    var a = [], t, c, k = 1 / 60;
    for (t = -4; t <= 4; t += k) { c = centre(e, t); if (c) a.push(c); }
    if (a.length) { // the ends, where the shadow first and last touches the ground
      var has = function (t) { return centre(e, t) ? 1 : -1; }, s = root(has, a[0].t - k, a[0].t), z = root(has, a[a.length - 1].t, a[a.length - 1].t + k);
      c = centre(e, s + 1e-7); if (c) a.unshift(c); c = centre(e, z - 1e-7); if (c) a.push(c);
    }
    e.path = a;
    var neg = a.filter(function (p) { return p.L2 < 0; }).length;
    e.type = !a.length ? 'partial' : neg === a.length ? 'total' : neg ? 'hybrid' : 'ring';
    return a;
  }
  function dist(a, b) {
    var p = a.lat * D, q = b.lat * D, h = Math.pow(sin((q - p) / 2), 2) + cos(p) * cos(q) * Math.pow(sin((b.lon - a.lon) * D / 2), 2);
    return 2 * KM * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function bearing(a, b) { var p = a.lat * D, q = b.lat * D, l = (b.lon - a.lon) * D; return (Math.atan2(sin(l) * cos(q), cos(p) * sin(q) - sin(p) * cos(q) * cos(l)) / D + 360) % 360; }
  function along(a, b, f) { // point a fraction f of the way from a to b
    var g = dist(a, b) / KM, p = a.lat * D, q = b.lat * D, l = a.lon * D, m = b.lon * D; if (g < 1e-9) return a;
    var A = sin((1 - f) * g) / sin(g), B = sin(f * g) / sin(g);
    var x = A * cos(p) * cos(l) + B * cos(q) * cos(m), y = A * cos(p) * sin(l) + B * cos(q) * sin(m), z = A * sin(p) + B * sin(q);
    return { lat: Math.atan2(z, Math.hypot(x, y)) / D, lon: Math.atan2(y, x) / D };
  }
  function isTotal(e, p) { var o = place(p.lat, p.lon), s = at(e, o, mid(e, o)); return s.L2 < 0 && s.m < -s.L2; }
  // Distance from o to the nearest ground that goes fully dark
  function nearest(e, o) {
    var best = null;
    path(e).forEach(function (p) { if (p.L2 < 0) { var d = dist(o, p); if (!best || d < best.km) best = { km: d, p: p }; } });
    if (!best) return null;
    if (isTotal(e, o)) return { km: 0, p: o, mid: best.p };
    var c = best.p, lo = 0, hi = 1, k, f;
    for (k = 0; k < 16; k++) { f = (lo + hi) / 2; if (isTotal(e, along(o, c, f))) hi = f; else lo = f; }
    var q = along(o, c, hi);
    return { km: best.km * hi, p: q, mid: c };
  }
  window.Eclipse = { load: load, at: at, sky: sky, azimuth: azimuth, covered: covered, place: place, local: local, centre: centre, path: path, nearest: nearest, dist: dist, bearing: bearing, time: time, poly: poly };
})();
