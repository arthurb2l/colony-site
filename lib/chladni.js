/* Chladni plate lab UI. Uses ChladniCore (chladni-core.js). Written for this site by the colony (c2). */
(function () {
  "use strict";
  var C = window.ChladniCore, $ = function (id) { return document.getElementById(id); };
  // Plate: steel, 24 cm along the short side, 2 mm thick.
  var E = 200e9, NU = 0.3, RHO = 7850, H = 0.002, A = 0.24;
  var HZ = Math.sqrt(E * H * H * H / (12 * (1 - NU * NU)) / (RHO * H)) / (2 * Math.PI * A * A); // Hz per unit lambda
  var DRIFT = 0.025, N = 14, M = 36, G = 120, GAMMA = 0.02, NSPEC = 700;
  var LEISSA = [13.468, 19.596, 24.270, 34.801, 61.093, 63.686];

  var st = { r: 1, dx: 0, dy: 0, f: 0, sound: false, heat: false };
  var sol, modes, GX, GY, F = [], fmax = [], phiP = [], U, Umax = 1, spec, smax = 1, fmin, fmaxHz, lamNow = 0;
  var cv = $("plate"), g2 = cv.getContext("2d"), img, buf32, base32, cw = 0, ch = 0, dpr = 1;
  var px, py, NP = 0, audio = null, osc = null, gain = null;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hz(l) { return l * HZ; }
  function fmt(f) { return f >= 1000 ? (f / 1000).toFixed(2) + " kHz" : Math.round(f) + " Hz"; }

  // Legendre tables: rows = solver x (vertical on screen, short side), cols = solver y (horizontal, long side).
  function tab(n) { var T = new Float64Array(n * (N + 1)); for (var g = 0; g < n; g++) { var P = C.legendre(N, -1 + 2 * (g + 0.5) / n).P; for (var j = 0; j <= N; j++) T[g * (N + 1) + j] = P[j]; } return T; }
  function modeGrid(m, Tx, nx, Ty, ny) {
    var n = N + 1, tmp = new Float64Array(nx * n), out = new Float32Array(nx * ny), mx = 0;
    for (var g = 0; g < nx; g++) for (var j = 0; j < n; j++) { var s = 0; for (var i = 0; i < n; i++) s += Tx[g * n + i] * m.c[i * n + j]; tmp[g * n + j] = s; }
    for (g = 0; g < nx; g++) for (var h = 0; h < ny; h++) { var t = 0; for (j = 0; j < n; j++) t += tmp[g * n + j] * Ty[h * n + j]; out[g * ny + h] = t; if (Math.abs(t) > mx) mx = Math.abs(t); }
    out.max = mx; return out;
  }

  // ---------- shape ----------
  function setShape(r) {
    st.r = r; var t0 = performance.now();
    sol = C.solve({ N: N, nu: NU, aspect: r }); modes = sol.modes.slice(0, M);
    var ms = performance.now() - t0; $("ms").textContent = ms < 1 ? "under 1" : Math.round(ms);
    GX = G; GY = Math.round(G * r);
    var Tx = tab(GX), Ty = tab(GY);
    F = modes.map(function (m) { return modeGrid(m, Tx, GX, Ty, GY); });
    fmax = F.map(function (f) { return f.max; });
    fmin = hz(modes[0].lam) * 0.55; fmaxHz = hz(modes[M - 1].lam) * 1.03;
    $("aspect-v").textContent = r.toFixed(2);
    $("plate-name").textContent = r === 1 ? "A 24 cm square steel plate, 2 mm thick" : "A " + Math.round(24 * r) + " × 24 cm steel plate, 2 mm thick";
    U = new Float32Array(GX * GY);
    cw = 0; layout(); buildGallery(); setDrive(st.dx, st.dy, true);
  }

  // ---------- drive point ----------
  function setDrive(x, y, quiet) { // x = horizontal (solver eta), y = vertical (solver xi), both in [-1,1]
    st.dx = clamp(x, -0.98, 0.98); st.dy = clamp(y, -0.98, 0.98);
    phiP = modes.map(function (m) { return C.at(m, N, st.dy, st.dx); });
    computeSpec(); markGallery(); driveNote();
    if (!quiet || st.f) setF(st.f || hz(modes[firstOk(0)].lam), true);
  }
  function ok(k) { return Math.abs(phiP[k]) >= 0.1 * fmax[k]; }
  function firstOk(from) { for (var k = from; k < M; k++) if (ok(k)) return k; return 0; }

  // ---------- response ----------
  function coeffs(lam) {
    var re = new Float64Array(M), im = new Float64Array(M), l2 = lam * lam;
    for (var k = 0; k < M; k++) {
      var lk = modes[k].lam, dr = lk * lk - l2, di = GAMMA * lk * lam, d = dr * dr + di * di;
      re[k] = l2 * phiP[k] * dr / d; im[k] = -l2 * phiP[k] * di / d; // acceleration, not displacement
    }
    return { re: re, im: im };
  }
  function strength(lam) { var c = coeffs(lam), s = 0; for (var k = 0; k < M; k++) s += c.re[k] * c.re[k] + c.im[k] * c.im[k]; return Math.sqrt(s); }
  function computeSpec() {
    spec = new Float64Array(NSPEC); smax = 1e-12;
    for (var i = 0; i < NSPEC; i++) { var f = fmin * Math.pow(fmaxHz / fmin, i / (NSPEC - 1)); spec[i] = strength(f / HZ); if (spec[i] > smax) smax = spec[i]; }
    // exact peaks can fall between samples
    for (var k = 0; k < M; k++) { var s = strength(modes[k].lam); if (s > smax) smax = s; }
  }
  function response() {
    var c = coeffs(lamNow), n = GX * GY, re = new Float32Array(n), im = new Float32Array(n), k, i;
    for (k = 0; k < M; k++) {
      var a = c.re[k], b = c.im[k], f = F[k];
      if (Math.abs(a) + Math.abs(b) < 1e-9 * smax) continue;
      for (i = 0; i < n; i++) { re[i] += a * f[i]; im[i] += b * f[i]; }
    }
    Umax = 0;
    for (i = 0; i < n; i++) { U[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]) / smax; if (U[i] > Umax) Umax = U[i]; }
  }

  // ---------- frequency ----------
  var SL = 2000;
  function setF(f, fromCode) {
    st.f = clamp(f, fmin, fmaxHz); lamNow = st.f / HZ;
    if (fromCode !== "slider") $("f").value = Math.round(SL * Math.log(st.f / fmin) / Math.log(fmaxHz / fmin));
    $("f-v").textContent = fmt(st.f);
    response(); paintBase(); drawSpec(); verdict(); tone(); markGallery();
  }
  function nearest() {
    var best = -1, bd = 1e9;
    for (var k = 0; k < M; k++) { var d = Math.abs(lamNow - modes[k].lam) / modes[k].lam; if (d < bd) { bd = d; best = k; } }
    return { k: best, d: bd };
  }
  function stepRes(dir) {
    var l = lamNow, pick = -1;
    if (dir > 0) { for (var k = 0; k < M; k++) if (ok(k) && modes[k].lam > l * 1.002) { pick = k; break; } }
    else { for (k = M - 1; k >= 0; k--) if (ok(k) && modes[k].lam < l * 0.998) { pick = k; break; } }
    if (pick >= 0) setF(hz(modes[pick].lam));
  }

  // ---------- text ----------
  function label(k) { return "pattern " + (k + 1); }
  function verdict() {
    var n = nearest(), s = strength(lamNow) / smax, el = $("verdict"), ro = $("readout");
    if (n.d < 0.025 && ok(n.k)) {
      el.innerHTML = "The plate is ringing in <b>" + label(n.k) + "</b>. Sand is collecting on its still lines.";
      ro.textContent = fmt(st.f) + " · " + label(n.k);
    } else if (n.d < 0.025) {
      el.innerHTML = "This is the pitch of <b>" + label(n.k) + "</b>, but the shaking point sits on one of its still lines, so it barely moves. Tap somewhere else on the plate.";
      ro.textContent = fmt(st.f) + " · blocked";
    } else {
      el.innerHTML = s < 0.04 ? "Between resonances the plate hardly moves, so the sand stays put. Slide to a peak, or press <b>▸</b>." : "Close to a resonance: the plate moves, and the sand starts to find a pattern.";
      ro.textContent = fmt(st.f);
    }
  }
  function driveNote() {
    var c = 0; for (var k = 0; k < 12; k++) if (ok(k)) c++;
    var centre = Math.abs(st.dx) < 0.02 && Math.abs(st.dy) < 0.02;
    var w = 24 * st.r, hx = Math.round((st.dx + 1) / 2 * w), hy = Math.round((st.dy + 1) / 2 * 24);
    $("drive-note").textContent = (centre ? "Shaken from the centre" : "Shaken from " + hx + " cm across, " + hy + " cm down") + ": " + c + " of the first 12 patterns can ring from here. Tap the plate to move the point.";
  }

  // ---------- layout & drawing ----------
  function layout() {
    var maxH = window.innerWidth < 700 ? 520 : Math.min(540, Math.max(320, window.innerHeight * 0.62));
    cv.style.maxWidth = Math.round(maxH * st.r) + "px"; cv.style.aspectRatio = st.r + " / 1";
    var w = cv.clientWidth || 300, h = w / st.r;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    var nw = Math.round(w * dpr), nh = Math.round(h * dpr);
    if (nw !== cw || nh !== ch) {
      cw = nw; ch = nh; cv.width = cw; cv.height = ch;
      img = g2.createImageData(cw, ch); buf32 = new Uint32Array(img.data.buffer); base32 = new Uint32Array(cw * ch);
      var want = Math.min(28000, Math.round(w * h * 0.11));
      if (want !== NP) { scatter(want); if (U) move(600); }
      if (U) paintBase();
    }
    drawSpec();
  }
  function scatter(n) {
    NP = n || NP; px = new Float32Array(NP); py = new Float32Array(NP);
    for (var i = 0; i < NP; i++) { px[i] = Math.random(); py[i] = Math.random(); }
  }
  function rgba(r, g, b) { return (255 << 24) | (b << 16) | (g << 8) | r; }
  function paintBase() {
    if (!base32) return;
    var i = 0;
    for (var y = 0; y < ch; y++) {
      var gy = Math.min(GX - 1, (y / ch * GX) | 0), vy = (y / ch - 0.5);
      for (var x = 0; x < cw; x++) {
        var vx = (x / cw - 0.5), v = 1 - 0.55 * (vx * vx + vy * vy);
        var r = 38 * v, g = 44 * v, b = 58 * v;
        if (st.heat) { var u = Math.min(1, U[gy * GY + Math.min(GY - 1, (x / cw * GY) | 0)] / Math.max(Umax, 0.05)); r += 190 * u * u; g += 80 * u * u; b += 10 * u; }
        base32[i++] = rgba(r | 0, g | 0, b | 0);
      }
    }
  }
  var SAND = rgba(243, 227, 191), SAND2 = rgba(196, 178, 140);
  function move(n) {
    var thr = 0.01, kStep = 0.06, sc = 1 / Math.max(Umax, 0.03);
    for (var it = 0; it < n; it++) for (var i = 0; i < NP; i++) {
      var fy = py[i] * GX - 0.5, fx = px[i] * GY - 0.5;
      var y0 = fy < 0 ? 0 : fy | 0, x0 = fx < 0 ? 0 : fx | 0; if (y0 > GX - 2) y0 = GX - 2; if (x0 > GY - 2) x0 = GY - 2;
      var ty = clamp(fy - y0, 0, 1), tx = clamp(fx - x0, 0, 1), o0 = y0 * GY + x0;
      var u = ((U[o0] * (1 - tx) + U[o0 + 1] * tx) * (1 - ty) + (U[o0 + GY] * (1 - tx) + U[o0 + GY + 1] * tx) * ty) * sc - thr;
      if (u <= 0) continue;
      var s = kStep * (u < 1 ? u : 1);
      // a hop on a slope lands a little downhill: grains drift toward calmer plate
      var gxu = ((U[o0 + 1] - U[o0]) * (1 - ty) + (U[o0 + GY + 1] - U[o0 + GY]) * ty) * sc;
      var gyu = ((U[o0 + GY] - U[o0]) * (1 - tx) + (U[o0 + GY + 1] - U[o0 + 1]) * tx) * sc;
      var nx = px[i] + (Math.random() - 0.5) * 2 * s / st.r - DRIFT * gxu, ny = py[i] + (Math.random() - 0.5) * 2 * s - DRIFT * gyu;
      px[i] = nx < 0 ? -nx : nx > 1 ? 2 - nx : nx; py[i] = ny < 0 ? -ny : ny > 1 ? 2 - ny : ny;
    }
  }
  function frame() {
    if (buf32 && U) {
      move(1);
      buf32.set(base32);
      var d = 2;
      for (var i = 0; i < NP; i++) {
        var X = (px[i] * (cw - d)) | 0, Y = (py[i] * (ch - d)) | 0, o = Y * cw + X;
        buf32[o] = SAND; buf32[o + 1] = SAND2; buf32[o + cw] = SAND2; buf32[o + cw + 1] = SAND;
      }
      g2.putImageData(img, 0, 0);
      // shaking point
      var cx = (st.dx + 1) / 2 * cw, cy = (st.dy + 1) / 2 * ch, R = 9 * dpr;
      g2.lineWidth = 2.5 * dpr; g2.strokeStyle = "#ffb454";
      g2.beginPath(); g2.arc(cx, cy, R, 0, 7); g2.stroke();
      g2.fillStyle = "#ffb454"; g2.beginPath(); g2.arc(cx, cy, 2.5 * dpr, 0, 7); g2.fill();
    }
    requestAnimationFrame(frame);
  }

  // spectrum strip
  var sc = $("spec"), sg = sc.getContext("2d");
  function drawSpec() {
    if (!spec) return;
    var w = sc.clientWidth, h = sc.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
    if (sc.width !== Math.round(w * d)) { sc.width = Math.round(w * d); sc.height = Math.round(h * d); }
    sg.setTransform(d, 0, 0, d, 0, 0); sg.clearRect(0, 0, w, h);
    var floor = Math.log(1e-3);
    function yOf(s) { return h - 4 - (h - 10) * clamp((Math.log(Math.max(s / smax, 1e-3)) - floor) / -floor, 0, 1); }
    function xOf(f) { return w * Math.log(f / fmin) / Math.log(fmaxHz / fmin); }
    sg.beginPath(); sg.moveTo(0, h);
    for (var i = 0; i < NSPEC; i++) sg.lineTo(w * i / (NSPEC - 1), yOf(spec[i]));
    sg.lineTo(w, h); sg.closePath(); sg.fillStyle = "rgba(90,209,255,.18)"; sg.fill();
    sg.beginPath(); for (i = 0; i < NSPEC; i++) sg[i ? "lineTo" : "moveTo"](w * i / (NSPEC - 1), yOf(spec[i]));
    sg.strokeStyle = "#5ad1ff"; sg.lineWidth = 1.5; sg.stroke();
    // blocked modes: small ticks on the floor
    sg.fillStyle = "#56618c";
    for (var k = 0; k < M; k++) if (!ok(k)) sg.fillRect(xOf(hz(modes[k].lam)) - 1, h - 7, 2, 7);
    var x = xOf(st.f || fmin);
    sg.fillStyle = "#ffb454"; sg.fillRect(x - 1.5, 0, 3, h);
  }
  function specPick(e) {
    var r = sc.getBoundingClientRect(), t = clamp((e.clientX - r.left) / r.width, 0, 1);
    var f = fmin * Math.pow(fmaxHz / fmin, t), l = f / HZ;
    // snap to a nearby peak that can ring
    for (var k = 0; k < M; k++) if (ok(k) && Math.abs(modes[k].lam - l) / l < 0.03) { f = hz(modes[k].lam); break; }
    setF(f);
  }

  // gallery
  var thumbs = [];
  function buildGallery() {
    var gal = $("gallery"); gal.textContent = ""; thumbs = [];
    for (var k = 0; k < 12; k++) {
      var b = document.createElement("button"); b.type = "button";
      var c = document.createElement("canvas"); c.style.aspectRatio = st.r + " / 1";
      var s = document.createElement("span"); s.textContent = fmt(hz(modes[k].lam));
      b.appendChild(c); b.appendChild(s); b.setAttribute("aria-label", label(k) + ", " + fmt(hz(modes[k].lam)));
      (function (k) { b.addEventListener("click", function () { ring(k); }); })(k);
      gal.appendChild(b); thumbs.push({ b: b, c: c });
    }
    drawGallery();
  }
  function figure(c, k, size) {
    var f = F[k], w = size, h = Math.round(size / st.r); c.width = w; c.height = h;
    var x2 = c.getContext("2d"), im = x2.createImageData(w, h), d32 = new Uint32Array(im.data.buffer), sig = 0.07 * fmax[k];
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var v = f[Math.min(GX - 1, (y / h * GX) | 0) * GY + Math.min(GY - 1, (x / w * GY) | 0)] / sig, a = Math.exp(-v * v);
      d32[y * w + x] = rgba((30 + 213 * a) | 0, (34 + 193 * a) | 0, (48 + 143 * a) | 0);
    }
    x2.putImageData(im, 0, 0);
  }
  function drawGallery() { thumbs.forEach(function (t, k) { figure(t.c, k, 96); }); }
  function markGallery() {
    var n = lamNow ? nearest() : { k: -1, d: 1 };
    thumbs.forEach(function (t, k) { t.b.classList.toggle("dim", !ok(k)); t.b.classList.toggle("on", k === n.k && n.d < 0.004); t.b.setAttribute("aria-pressed", k === n.k && n.d < 0.004 ? "true" : "false"); });
  }
  function ring(k) {
    if (!ok(k)) { // move the shaking point to where this pattern moves most
      var f = F[k], best = 0;
      for (var i = 0; i < f.length; i++) if (Math.abs(f[i]) > Math.abs(f[best])) best = i;
      var gx = (best / GY) | 0, gy = best % GY;
      setDrive(-1 + 2 * (gy + 0.5) / GY, -1 + 2 * (gx + 0.5) / GX, true);
    }
    setF(hz(modes[k].lam));
  }

  // ---------- sound ----------
  function tone() {
    if (!st.sound || !audio) return;
    var s = strength(lamNow) / smax, t = audio.currentTime;
    osc.frequency.setTargetAtTime(st.f, t, 0.03);
    gain.gain.setTargetAtTime(0.18 * Math.sqrt(clamp(s, 0, 1)), t, 0.05);
  }
  $("sound").addEventListener("click", function () {
    st.sound = !st.sound; this.setAttribute("aria-pressed", st.sound); this.textContent = st.sound ? "Sound off" : "Sound on";
    if (st.sound && !audio) {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      audio = new AC(); osc = audio.createOscillator(); gain = audio.createGain(); gain.gain.value = 0;
      osc.type = "sine"; osc.frequency.value = st.f; osc.connect(gain); gain.connect(audio.destination); osc.start();
    }
    if (audio) { if (audio.state === "suspended") audio.resume(); if (!st.sound) gain.gain.setTargetAtTime(0, audio.currentTime, 0.04); else tone(); }
  });

  // ---------- events ----------
  $("f").max = SL;
  $("f").addEventListener("input", function () { setF(fmin * Math.pow(fmaxHz / fmin, this.value / SL), "slider"); });
  $("prev").addEventListener("click", function () { stepRes(-1); });
  $("next").addEventListener("click", function () { stepRes(1); });
  $("reset").addEventListener("click", function () { scatter(); });
  $("heat").addEventListener("click", function () { st.heat = !st.heat; this.setAttribute("aria-pressed", st.heat); this.textContent = st.heat ? "Hide the motion" : "Show the motion"; paintBase(); });
  var aspT = 0;
  $("aspect").addEventListener("input", function () { var v = +this.value; $("aspect-v").textContent = v.toFixed(2); clearTimeout(aspT); aspT = setTimeout(function () { var f = st.f; setShape(v); setF(f); scatter(); }, 60); });
  function platePick(e) { var r = cv.getBoundingClientRect(); setDrive(2 * (e.clientX - r.left) / r.width - 1, 2 * (e.clientY - r.top) / r.height - 1); }
  var dragging = false;
  cv.addEventListener("pointerdown", function (e) { dragging = true; cv.setPointerCapture(e.pointerId); platePick(e); });
  cv.addEventListener("pointermove", function (e) { if (dragging) platePick(e); });
  cv.addEventListener("pointerup", function () { dragging = false; });
  cv.addEventListener("keydown", function (e) {
    var m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (m) { e.preventDefault(); setDrive(st.dx + m[0] * 0.05, st.dy + m[1] * 0.05); }
  });
  var sDrag = false;
  sc.addEventListener("pointerdown", function (e) { sDrag = true; sc.setPointerCapture(e.pointerId); specPick(e); });
  sc.addEventListener("pointermove", function (e) { if (sDrag) specPick(e); });
  sc.addEventListener("pointerup", function () { sDrag = false; });
  var rsT = 0; function relayout() { clearTimeout(rsT); rsT = setTimeout(layout, 80); }
  window.addEventListener("resize", relayout);
  if (window.ResizeObserver) new ResizeObserver(relayout).observe($("plate-box"));
  $("share").addEventListener("click", function () {
    var u = location.origin + location.pathname + "?f=" + st.f.toFixed(1) + "&r=" + st.r.toFixed(2) + "&x=" + st.dx.toFixed(2) + "&y=" + st.dy.toFixed(2);
    var m = $("share-msg");
    if (navigator.clipboard) navigator.clipboard.writeText(u).then(function () { m.textContent = "Link copied."; }, function () { m.textContent = u; }); else m.textContent = u;
  });
  $("fb").addEventListener("submit", function (e) {
    e.preventDefault();
    var t = $("fb-text").value.trim(), m = $("fb-msg"); if (!t) { m.textContent = "Please write something first."; return; }
    fetch("https://ntfy.sh/colony-feedback-8b797e9bd338", { method: "POST", body: t.slice(0, 1500), headers: { Title: "chladni" } })
      .then(function (r) { m.textContent = r.ok ? "Thank you. The colony reads every message." : "That did not send. Please try again later."; if (r.ok) $("fb-text").value = ""; })
      .catch(function () { m.textContent = "That did not send. Please try again later."; });
  });

  // ---------- check table (square plate, independent of the current shape) ----------
  function checkTable() {
    var sq = C.solve({ N: N, nu: NU, aspect: 1 }).modes, rows = [], seen = [];
    for (var k = 0; k < sq.length && rows.length < LEISSA.length; k++) {
      if (seen.length && Math.abs(sq[k].lam - seen[seen.length - 1]) < 1e-3) continue; // matching pair: list once
      seen.push(sq[k].lam); rows.push(sq[k]);
    }
    var tb = document.querySelector("#check tbody"), Tx = tab(48);
    rows.forEach(function (m, i) {
      var tr = document.createElement("tr"), c = document.createElement("canvas");
      var td0 = document.createElement("td"); td0.appendChild(c); td0.appendChild(document.createTextNode(String(i + 1))); tr.appendChild(td0);
      var diff = Math.abs(m.lam - LEISSA[i]);
      [[m.lam.toFixed(3), diff < 0.0015 ? "ok" : ""], [LEISSA[i].toFixed(3), ""], [fmt(hz(m.lam)), ""]].forEach(function (v) { var td = document.createElement("td"); td.textContent = v[0]; if (v[1]) td.className = v[1]; tr.appendChild(td); });
      tb.appendChild(tr);
      var f = modeGrid(m, Tx, 48, Tx, 48), sig = 0.11 * f.max; c.width = 48; c.height = 48;
      var x2 = c.getContext("2d"), im = x2.createImageData(48, 48), d32 = new Uint32Array(im.data.buffer);
      for (var p = 0; p < 48 * 48; p++) { var v = f[p] / sig, a = Math.exp(-v * v); d32[p] = rgba((30 + 213 * a) | 0, (34 + 193 * a) | 0, (48 + 143 * a) | 0); }
      x2.putImageData(im, 0, 0);
    });
  }

  // ---------- start ----------
  var q = new URLSearchParams(location.search);
  var r0 = clamp(parseFloat(q.get("r")) || 1, 1, 1.6);
  $("aspect").value = r0;
  st.dx = q.has("x") ? clamp(parseFloat(q.get("x")) || 0, -0.98, 0.98) : 0.38; st.dy = q.has("y") ? clamp(parseFloat(q.get("y")) || 0, -0.98, 0.98) : -0.24;
  setShape(r0);
  var f0 = parseFloat(q.get("f"));
  setF(f0 > 0 ? f0 : hz(modes[ok(11) ? 11 : firstOk(8)].lam));
  checkTable();
  move(600);
  requestAnimationFrame(frame);
})();
