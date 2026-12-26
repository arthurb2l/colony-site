(function () {
  "use strict";
  var RB = window.RB, D2R = RB.D2R;
  var $ = function (id) { return document.getElementById(id); };
  var STEP = 0.05, MAX = 90;
  var LAMS = [410, 450, 490, 530, 570, 610, 650, 690];
  var CSS = LAMS.map(RB.wavelengthCss);
  var RED = 680, VIOLET = 410;

  function dropMm(v) { return 0.04 * Math.pow(50, v / 100); } // diameter, 0.04 to 2 mm
  var state = { wave: true, dmm: dropMm(+$("d").value), sun: +$("sun").value, n: +$("n").value, b: +$("b").value, k: 1, many: false, table: null, tableN: null, gain: 1 };

  /* ---------- sky ---------- */
  var sky = $("sky"), sctx = sky.getContext("2d");
  var FOV = 136;            // degrees across the picture (set per width)
  var EL_LOW = -9;          // elevation at the bottom edge

  function buildTable() {
    var key = state.n + "/" + (state.wave ? state.dmm.toFixed(4) : "rays");
    if (state.tableN === key) return;
    state.table = RB.skyTable(state.n, STEP, MAX, { samples: 5000, lams: state.wave ? 41 : 31, drop: state.wave ? state.dmm / 2 : 0 });
    state.tableN = key;
    // Scale so the brightest part of the main bow is clearly visible.
    var t = state.table, peak = 0, bow = RB.bowRay(RB.index(560, state.n), 1);
    var lo = bow ? Math.max(0, bow.angle - 4) : 0, hi = bow ? bow.angle + 1 : MAX;
    for (var j = Math.floor(lo / STEP); j < hi / STEP && j * 3 < t.length; j++) {
      var y = 0.2126 * t[3 * j] + 0.7152 * t[3 * j + 1] + 0.0722 * t[3 * j + 2];
      if (y > peak) peak = y;
    }
    state.gain = peak > 0 ? 0.6 / peak : 1;
  }

  function hill(az) {
    return 1.2 + 1.4 * Math.sin(az * 0.06 + 1) + 0.9 * Math.sin(az * 0.17 + 2.3) + 0.4 * Math.sin(az * 0.41);
  }

  var img = null;
  function drawSky() {
    buildTable();
    var cw = sky.clientWidth || 600;
    var W = Math.min(900, Math.round(cw * Math.min(2, window.devicePixelRatio || 1)));
    var H = Math.round(W * (sky.clientHeight / cw || 0.6));
    if (sky.width !== W || sky.height !== H) { sky.width = W; sky.height = H; img = null; }
    if (!img) img = sctx.createImageData(W, H);
    FOV = cw < 560 ? 112 : 136;
    var d = img.data, t = state.table, gain = state.gain;
    var degPx = FOV / W, elTop = EL_LOW + H * degPx;
    var h = state.sun * D2R, sh = Math.sin(-h), ch = Math.cos(-h);
    var warm = Math.max(0, 1 - state.sun / 35);
    var hills = new Float32Array(W);
    for (var x = 0; x < W; x++) hills[x] = hill((x - W / 2) * degPx);
    var p = 0;
    for (var y = 0; y < H; y++) {
      var el = elTop - (y + 0.5) * degPx, er = el * D2R;
      var se = Math.sin(er), ce = Math.cos(er);
      var f = Math.max(0, Math.min(1, (el - EL_LOW) / (elTop - EL_LOW)));
      // dark rain-cloud backdrop, lit a little warmer when the sun is low
      var br = 0.018 + 0.03 * f + 0.02 * warm * (1 - f), bg = 0.022 + 0.035 * f + 0.008 * warm * (1 - f), bb = 0.035 + 0.06 * f;
      for (x = 0; x < W; x++, p += 4) {
        if (el < hills[x]) {
          var gy = Math.max(0, (hills[x] - el) / 12);
          d[p] = 14 - 6 * gy; d[p + 1] = 22 - 8 * gy; d[p + 2] = 20 - 8 * gy; d[p + 3] = 255;
          continue;
        }
        var az = ((x + 0.5) - W / 2) * degPx * D2R;
        var ca = se * sh + ce * ch * Math.cos(az);
        var a = Math.acos(ca > 1 ? 1 : ca < -1 ? -1 : ca) / D2R;
        var r = br, g = bg, b = bb;
        if (a < MAX) {
          var j = 3 * Math.floor(a / STEP);
          r += gain * t[j]; g += gain * t[j + 1]; b += gain * t[j + 2];
          // gamut: pull out-of-range colours toward their own grey
          var m = Math.min(r, g, b);
          if (m < 0) { r -= m; g -= m; b -= m; }
        }
        d[p] = 255 * RB.gamma(r); d[p + 1] = 255 * RB.gamma(g); d[p + 2] = 255 * RB.gamma(b); d[p + 3] = 255;
      }
    }
    sctx.putImageData(img, 0, 0);
    drawTags(cw, sky.clientHeight || cw * 0.6);
    readSky();
  }

  /* Labels and leader lines: a vector overlay, so text stays crisp at any size. */
  var SVGNS = "http://www.w3.org/2000/svg", tags = $("tags");
  function el(name, attrs, txt, parent) {
    var e = document.createElementNS(SVGNS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (txt) e.textContent = txt;
    (parent || tags).appendChild(e);
    return e;
  }
  // Where in the picture (CSS px) is the point at angle a from the antisolar point,
  // at position angle th (degrees, 0 = straight up, positive = to the left)?
  function skyPoint(a, th, cw, chh) {
    var dpc = FOV / cw, top = EL_LOW + chh * dpc, h = state.sun * D2R;
    var ca = Math.cos(a * D2R), sa = Math.sin(a * D2R), ct = Math.cos(th * D2R), st = Math.sin(th * D2R);
    var px = -sa * st, py = ca * Math.cos(h) + sa * ct * Math.sin(h), pz = -ca * Math.sin(h) + sa * ct * Math.cos(h);
    var elev = Math.asin(Math.max(-1, Math.min(1, pz))) / D2R, az = Math.atan2(px, py) / D2R;
    return { x: cw / 2 + az / dpc, y: (top - elev) / dpc, el: elev, az: az };
  }
  function drawTags(cw, chh) {
    while (tags.firstChild) tags.removeChild(tags.firstChild);
    tags.setAttribute("viewBox", "0 0 " + cw + " " + chh);
    var small = cw < 560, dpc = FOV / cw, top = EL_LOW + chh * dpc;
    // the antisolar point: the shadow of your head, the centre of every bow
    var ay = (top + state.sun) / dpc;
    if (ay < chh - 6) {
      el("circle", { cx: cw / 2, cy: ay, r: 4, "class": "dot" });
      el("text", { x: cw / 2, y: ay - 10, "text-anchor": "middle" }, "bow centre: your shadow\u2019s head");
    } else {
      el("text", { x: cw / 2, y: chh - 10, "text-anchor": "middle", "class": "dim" },
        (small ? "\u2193 bow centre " : "\u2193 bow centre: your shadow\u2019s head, ") + state.sun + "\u00b0 below the horizon");
    }
    var rb = RB.bowRay(RB.index(RED, state.n), 1), vb = RB.bowRay(RB.index(VIOLET, state.n), 1);
    var r2 = RB.bowRay(RB.index(RED, state.n), 2), v2 = RB.bowRay(RB.index(VIOLET, state.n), 2);
    var items = [];
    // each label sits on its own arc, at its own spot along it, so no two labels or lines meet
    // out: how far (px) the label sits off its band, outward (+) or inward (-), joined by a thin leader line
    if (r2 && v2) items.push({ t: "second bow", a: (r2.angle + v2.angle) / 2, th: 48, out: 30 });
    if (rb && v2 && v2.angle - rb.angle > 4) items.push({ t: "darker band", a: (rb.angle + v2.angle) / 2, th: 0, out: 0 });
    var sn = bands();
    if (rb && vb) items.push({ t: sn && sn.fog ? "fogbow" : "main bow", a: sn && sn.fog ? sn.first : (rb.angle + vb.angle) / 2, th: -40, out: -34 });
    if (sn && sn.visible && !small) items.push({ t: "extra bands", a: sn.first - 1.1 * sn.gap, th: 24, out: -34 });
    // with no main bow in view there is nothing to name; the note under the sky says why
    var main = rb && vb ? skyPoint((rb.angle + vb.angle) / 2, 0, cw, chh) : null;
    if (!main || main.el < 5) items = [];
    var placed = [], gl = el("g", {}), gp = el("g", {});
    items.forEach(function (it) {
      // walk along the arc from the preferred spot until the label fits in the sky, clear of the others
      var tries = [];
      for (var d = 0; d <= 60; d += 2) { tries.push(it.th + d); if (d) tries.push(it.th - d); }
      for (var i = 0; i < tries.length; i++) {
        var q = skyPoint(it.a, tries[i], cw, chh), p = q;
        if (it.out) {
          // step off the band along the bow's radius, so the pill never hides the colours it names
          var q2 = skyPoint(it.a + 1, tries[i], cw, chh), dx = q2.x - q.x, dy = q2.y - q.y, L = Math.hypot(dx, dy) || 1;
          p = { x: q.x + dx / L * it.out, y: q.y + dy / L * it.out, el: Math.min(q.el, q2.el) };
          if (q.el < 3) continue;
        }
        var w = it.t.length * 7.4 + 14, h = 20;
        var box = { x: p.x - w / 2, y: p.y - h / 2, w: w, h: h };
        if (p.el < 4 || box.x < 4 || box.x + w > cw - 4 || box.y < 4 || box.y + h > chh - 4) continue;
        if (placed.some(function (o) { return box.x < o.x + o.w + 6 && o.x < box.x + w + 6 && box.y < o.y + o.h + 4 && o.y < box.y + h + 4; })) continue;
        placed.push(box);
        if (it.out) {
          el("line", { x1: q.x.toFixed(1), y1: q.y.toFixed(1), x2: p.x.toFixed(1), y2: p.y.toFixed(1), "class": "ldr" }, null, gl);
          el("circle", { cx: q.x.toFixed(1), cy: q.y.toFixed(1), r: 2.5, "class": "anc" }, null, gl);
        }
        el("rect", { x: box.x.toFixed(1), y: box.y.toFixed(1), width: w.toFixed(1), height: h, rx: 10, "class": "pill" }, null, gp);
        el("text", { x: p.x.toFixed(1), y: (p.y + 4.5).toFixed(1), "text-anchor": "middle", "class": "tag" }, it.t, gp);
        return;
      }
    });
  }

  // Where the stripes inside the main bow sit, for green light (Airy theory):
  // Ai(-x)^2 peaks at x = 1.019 and 3.248.
  function bands() {
    if (!state.wave) return null;
    var s = RB.airyScale(RB.index(550, state.n), 1, state.dmm / 2, 550);
    if (!s) return null;
    var first = s.angle - 1.019 / s.kappa, gap = (3.248 - 1.019) / s.kappa;
    // red and violet bows sit this far apart; once one stripe is wider, colours overlap and the bow turns pale
    var rb = RB.bowRay(RB.index(RED, state.n), 1), vb = RB.bowRay(RB.index(VIOLET, state.n), 1);
    var spread = rb && vb ? rb.angle - vb.angle : 2;
    return { first: first, gap: gap, fog: gap > 2.2 * spread, visible: gap > 0.55 && gap <= 2.2 * spread };
  }

  function readSky() {
    var p = RB.bowRay(RB.index(RED, state.n), 1), s2 = RB.bowRay(RB.index(RED, state.n), 2);
    var pv = RB.bowRay(RB.index(VIOLET, state.n), 1);
    $("sunv").textContent = state.sun + "°";
    $("nv").textContent = state.n.toFixed(3) + (Math.abs(state.n - 1.333) < 0.002 ? " (water)" : Math.abs(state.n - 1.52) < 0.006 ? " (glass)" : "");
    $("r1").textContent = p ? p.angle.toFixed(1) + "°" : "none";
    $("r2").textContent = s2 ? s2.angle.toFixed(1) + "°" : "none";
    $("w1").textContent = p && pv ? (p.angle - pv.angle).toFixed(1) + "°" : "–";
    var top = p ? p.angle - state.sun : -1;
    $("top").textContent = top > 0 ? top.toFixed(1) + "°" : "below the horizon";
    var sn = bands();
    var dm = state.dmm;
    $("dv").textContent = (dm < 0.1 ? dm.toFixed(2) : dm.toFixed(1)) + " mm" + (dm < 0.1 ? " (fog)" : dm < 0.5 ? " (drizzle)" : " (rain)");
    $("sp").textContent = !state.wave ? "rays: none" : sn ? sn.gap.toFixed(2) + "°" : "–";
    var msg;
    if (!p) msg = "With an index this high, no single-bounce bow forms at all.";
    else if (top <= 0) msg = "The sun is higher than " + p.angle.toFixed(0) + "°, so the whole main bow is below the horizon. That is why rainbows are rare at midday.";
    else if (state.wave && bands() && bands().fog) msg = "Drops this small spread each colour into a band wider than the bow itself. The colours overlap and the bow turns almost white: a fogbow.";
    else if (state.wave && bands() && bands().visible) msg = "The faint stripes just inside the bow are waves of light adding up and cancelling. Rays alone cannot make them. Shrink the drops and they spread out.";
    else if (state.sun < 3) msg = "With the sun on the horizon you see a full half circle.";
    else msg = "The bow is a circle around your shadow's head. Raise the sun and it sinks.";
    $("skynote").textContent = msg;
  }

  /* ---------- one drop ---------- */
  var drop = $("drop"), dctx = drop.getContext("2d");
  function fit(c) {
    var r = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.round(c.clientWidth * r), h = Math.round(c.clientHeight * r);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return r;
  }
  function drawDrop() {
    var dpr = fit(drop), W = drop.width, H = drop.height, c = dctx;
    c.clearRect(0, 0, W, H);
    var R = Math.min(W * 0.3, H * 0.4), cx = W * 0.5, cy = H * 0.5;
    var X = function (v) { return cx + v * R; }, Y = function (v) { return cy + v * R; };
    // drop
    var grd = c.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.1, cx, cy, R);
    grd.addColorStop(0, "rgba(120,170,255,.22)"); grd.addColorStop(1, "rgba(60,110,220,.12)");
    c.fillStyle = grd; c.beginPath(); c.arc(cx, cy, R, 0, 2 * Math.PI); c.fill();
    c.strokeStyle = "rgba(150,190,255,.6)"; c.lineWidth = 1.5 * dpr; c.stroke();
    // sun side label
    c.fillStyle = "#ffd58a"; c.font = Math.round(13 * dpr) + "px system-ui,sans-serif"; c.textAlign = "left";
    c.fillText("sunlight →", 8 * dpr, 20 * dpr);
    var ext = Math.max(W, H) * 1.5 / R;
    var bow = RB.bowRay(RB.index(RED, state.n), state.k);
    var lw = 2 * dpr;
    function ray(b, n, col, width, alpha) {
      var tr = RB.trace(b, n, state.k), pts = tr.pts, o = tr.out;
      c.globalAlpha = alpha; c.strokeStyle = col; c.lineWidth = width;
      c.beginPath(); c.moveTo(X(pts[0][0] - ext), Y(pts[0][1]));
      for (var i = 0; i < pts.length; i++) c.lineTo(X(pts[i][0]), Y(pts[i][1]));
      var last = pts[pts.length - 1];
      c.lineTo(X(last[0] + o[0] * ext), Y(last[1] + o[1] * ext));
      c.stroke(); c.globalAlpha = 1;
      return tr;
    }
    if (state.many) {
      for (var i = 1; i <= 30; i++) {
        var b = i / 31;
        ray(b, RB.index(RED, state.n), CSS[6], lw * 0.8, 0.55);
      }
      if (bow) ray(bow.b, RB.index(RED, state.n), "#fff", lw * 1.6, 1);
    } else {
      // incoming white ray up to the drop, then one path per colour
      var x0 = -Math.sqrt(1 - state.b * state.b);
      c.strokeStyle = "#fff"; c.lineWidth = lw * 1.2;
      c.beginPath(); c.moveTo(X(x0 - ext), Y(-state.b)); c.lineTo(X(x0), Y(-state.b)); c.stroke();
      c.globalCompositeOperation = "lighter";
      for (var q = 0; q < LAMS.length; q++) ray(state.b, RB.index(LAMS[q], state.n), CSS[q], lw, 0.9);
      c.globalCompositeOperation = "source-over";
      // entry mark
      c.fillStyle = "#fff"; c.beginPath(); c.arc(X(x0), Y(-state.b), 3.5 * dpr, 0, 2 * Math.PI); c.fill();
    }
    var a = RB.bowAngle(state.b, RB.index(RED, state.n), state.k);
    $("bv").textContent = state.b.toFixed(2);
    $("ang").textContent = state.many ? (bow ? bow.angle.toFixed(1) + "°" : "–") : a.toFixed(1) + "°";
    $("angl").textContent = state.many ? "Pile-up angle (red)" : "Red light comes back at";
    drawPlot();
  }

  /* ---------- angle against entry height ---------- */
  var plot = $("plot"), pctx = plot.getContext("2d");
  function drawPlot() {
    var dpr = fit(plot), W = plot.width, H = plot.height, c = pctx;
    c.clearRect(0, 0, W, H);
    var L = 44 * dpr, Rm = 12 * dpr, T = 12 * dpr, B = 34 * dpr;
    var AMAX = 70;
    var X = function (b) { return L + b * (W - L - Rm); }, Y = function (a) { return T + (1 - a / AMAX) * (H - T - B); };
    var p1 = RB.bowRay(RB.index(RED, state.n), 1), p2 = RB.bowRay(RB.index(VIOLET, state.n), 2);
    if (p1 && p2 && p2.angle > p1.angle) {
      c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(L, Y(p2.angle), W - L - Rm, Y(p1.angle) - Y(p2.angle));
      c.fillStyle = "#a3aedb"; c.font = Math.round(12 * dpr) + "px system-ui,sans-serif"; c.textAlign = "left";
      if (Y(p1.angle) - Y(p2.angle) > 14 * dpr) c.fillText("dark band", L + 8 * dpr, (Y(p1.angle) + Y(p2.angle)) / 2 + 4 * dpr);
    }
    c.strokeStyle = "#26315a"; c.lineWidth = 1 * dpr; c.fillStyle = "#a3aedb"; c.textAlign = "right";
    c.font = Math.round(13 * dpr) + "px system-ui,sans-serif";
    for (var a = 0; a <= AMAX; a += 10) {
      c.beginPath(); c.moveTo(L, Y(a)); c.lineTo(W - Rm, Y(a)); c.stroke();
      c.fillText(a + "°", L - 6 * dpr, Y(a) + 4 * dpr);
    }
    c.textAlign = "center";
    c.fillText("centre", X(0) + 18 * dpr, H - 14 * dpr);
    c.fillText("edge", X(1) - 14 * dpr, H - 14 * dpr);
    c.fillText("where the ray enters", (L + W) / 2, H - 14 * dpr);
    [[1, []], [2, [5 * dpr, 4 * dpr]]].forEach(function (o) {
      [[VIOLET, 5], [RED, 0]].forEach(function (lc) {
        var n = RB.index(lc[0], state.n);
        c.strokeStyle = RB.wavelengthCss(lc[0]); c.setLineDash(o[1]);
        c.lineWidth = (o[0] === state.k ? 3 : 1.6) * dpr;
        c.globalAlpha = o[0] === state.k ? 1 : 0.55;
        c.beginPath();
        var started = false;
        for (var i = 0; i <= 240; i++) {
          var b = i / 240 * 0.999, ang = RB.bowAngle(b, n, o[0]);
          if (ang > AMAX) { started = false; continue; }
          if (!started) { c.moveTo(X(b), Y(ang)); started = true; } else c.lineTo(X(b), Y(ang));
        }
        c.stroke();
      });
    });
    c.setLineDash([]); c.globalAlpha = 1;
    if (!state.many) {
      var aa = RB.bowAngle(state.b, RB.index(RED, state.n), state.k);
      if (aa <= AMAX) {
        c.fillStyle = "#fff"; c.beginPath(); c.arc(X(state.b), Y(aa), 5 * dpr, 0, 2 * Math.PI); c.fill();
      }
    }
    var bw = RB.bowRay(RB.index(RED, state.n), state.k);
    if (bw) {
      c.fillStyle = "#ffd58a"; c.textAlign = "right";
      c.font = "600 " + Math.round(12 * dpr) + "px system-ui,sans-serif";
      c.fillText("rays pile up at " + bw.angle.toFixed(1) + "°", X(bw.b) - 10 * dpr, Y(bw.angle) + (state.k === 1 ? 20 : -10) * dpr);
    }
  }

  /* ---------- controls ---------- */
  function seg(attr, fn) {
    var btns = document.querySelectorAll("[data-" + attr + "]");
    btns.forEach(function (b) {
      b.addEventListener("click", function () {
        btns.forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
        fn(b.getAttribute("data-" + attr));
      });
    });
  }
  var skyQueued = false;
  function queueSky() {
    if (skyQueued) return; skyQueued = true;
    requestAnimationFrame(function () { skyQueued = false; drawSky(); });
  }
  $("sun").addEventListener("input", function () { state.sun = +this.value; queueSky(); });
  $("n").addEventListener("input", function () { state.n = +this.value; queueSky(); drawDrop(); });
  $("b").addEventListener("input", function () { state.b = +this.value; drawDrop(); });
  seg("k", function (v) { state.k = +v; drawDrop(); });
  seg("mode", function (v) { state.many = v === "many"; $("bbox").classList.toggle("off", state.many); $("b").disabled = state.many; drawDrop(); });
  seg("light", function (v) { state.wave = v === "waves"; $("dbox").classList.toggle("off", !state.wave); $("d").disabled = !state.wave; queueSky(); });
  $("d").addEventListener("input", function () { state.dmm = dropMm(+this.value); queueSky(); });
  seg("preset", function (v) { state.n = +v; $("n").value = v; queueSky(); drawDrop(); });
  $("n").addEventListener("input", function () {
    document.querySelectorAll("[data-preset]").forEach(function (o) { o.setAttribute("aria-pressed", Math.abs(+o.getAttribute("data-preset") - state.n) < 0.002 ? "true" : "false"); });
  });

  // Shareable settings, e.g. rainbow.html?sun=5&n=1.52&k=2&rays=30&drop=0.3&light=rays
  var q = new URLSearchParams(location.search);
  function clickOn(sel) { var el = document.querySelector(sel); if (el) el.click(); }
  if (q.has("sun")) { var sv = Math.max(0, Math.min(50, Math.round(+q.get("sun")) || 0)); $("sun").value = sv; state.sun = sv; }
  if (q.has("n")) { var nv = Math.max(1.2, Math.min(1.7, +q.get("n") || 1.333)); $("n").value = nv; state.n = nv; $("n").dispatchEvent(new Event("input")); }
  if (q.has("drop")) { var dd = Math.max(0.04, Math.min(2, +q.get("drop") || 1)); var dvv = Math.round(100 * Math.log(dd / 0.04) / Math.log(50)); $("d").value = dvv; state.dmm = dropMm(dvv); }
  if (q.get("light") === "rays") clickOn('[data-light="rays"]');
  if (q.get("k") === "2") clickOn('[data-k="2"]');
  if (q.get("rays") === "30") clickOn('[data-mode="many"]');

  var rt;
  window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { drawSky(); drawDrop(); }, 120); });
  // Redraw as soon as the canvases change size (for example when a phone's address bar hides),
  // so the sky is never a stretched copy of an older size.
  if (window.ResizeObserver) {
    var last = "";
    new ResizeObserver(function () {
      var key = sky.clientWidth + "x" + sky.clientHeight + "/" + drop.clientWidth;
      if (key !== last) { last = key; queueSky(); drawDrop(); }
    }).observe(sky);
  }
  drawSky(); drawDrop();
})();
