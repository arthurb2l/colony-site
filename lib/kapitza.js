(function () {
  'use strict';
  // Units: lengths in rod lengths, time in 1/w0 where w0 = sqrt(g/l).
  // theta = 0 hangs down, theta = pi is upright. Pivot height = eps*cos(phase).
  // theta'' = -(1 - eps*Om^2*cos(phase)) sin(theta) - BETA*theta'
  var G = 9.81, L = 0.2, W0 = Math.sqrt(G / L), F0 = W0 / (2 * Math.PI), BETA = 0.08;
  var FMIN = 0.5, FMAX = 100, AMAX = 10; // Hz, cm
  var $ = function (id) { return document.getElementById(id); };
  var fr = $('fr'), am = $('am'), pend = $('pend'), map = $('map'), pot = $('pot');
  var ctx = pend.getContext('2d'), mctx = map.getContext('2d');
  // landscape surface on desktop so it matches the control card; taller on phone
  var narrowQ = window.matchMedia('(max-width:959px)');
  function sizePend() { var h = narrowQ.matches ? 420 : 400; if (pend.height !== h) pend.height = h; pend.width = 640; pend.style.aspectRatio = '640 / ' + h; }
  sizePend();
  var st = { th: Math.PI - 0.12, w: 0, ph: 0 }, speed = 1, drag = false;
  var up = 0, best = 0, trail = [], cam = 1, pivY = 0;

  function fOf(v) { return FMIN * Math.pow(FMAX / FMIN, v / 1000); }
  function vOf(f) { return Math.round(1000 * Math.log(f / FMIN) / Math.log(FMAX / FMIN)); }
  function fHz() { return fOf(+fr.value); }
  function aCm() { return +am.value / 10; }
  function Om() { return fHz() / F0; }
  function eps() { return aCm() / (L * 100); }

  // ---- Floquet test: largest growth factor of a small tilt over one shake ----
  var GN = 48, COS0 = [], COSH = [], COS1 = [];
  for (var gi = 0; gi < GN; gi++) { COS0.push(Math.cos(2 * Math.PI * gi / GN)); COSH.push(Math.cos(2 * Math.PI * (gi + 0.5) / GN)); COS1.push(Math.cos(2 * Math.PI * (gi + 1) / GN)); }
  function growth(e, O, upright) {
    var h = 2 * Math.PI / O / GN, s = upright ? 1 : -1, K = e * O * O;
    var out = [];
    for (var c = 0; c < 2; c++) {
      var x = c ? 0 : 1, v = c ? 1 : 0;
      for (var i = 0; i < GN; i++) {
        var c0 = s * (1 - K * COS0[i]), c1 = s * (1 - K * COSH[i]), c2 = s * (1 - K * COS1[i]);
        var k1x = v, k1v = c0 * x - BETA * v;
        var k2x = v + h / 2 * k1v, k2v = c1 * (x + h / 2 * k1x) - BETA * k2x;
        var k3x = v + h / 2 * k2v, k3v = c1 * (x + h / 2 * k2x) - BETA * k3x;
        var k4x = v + h * k3v, k4v = c2 * (x + h * k3x) - BETA * k4x;
        x += h / 6 * (k1x + 2 * k2x + 2 * k3x + k4x); v += h / 6 * (k1v + 2 * k2v + 2 * k3v + k4v);
      }
      out.push(x, v);
    }
    var a = out[0], cc = out[1], b = out[2], d = out[3];
    var tr = a + d, det = a * d - b * cc, disc = tr * tr - 4 * det;
    if (disc < 0) return Math.sqrt(Math.abs(det));
    var r = Math.sqrt(disc);
    return Math.max(Math.abs((tr + r) / 2), Math.abs((tr - r) / 2));
  }

  // ---- stability map, filled in a few rows per frame ----
  var MW = 160, MH = 100, cells = new Uint8Array(MW * MH), off = document.createElement('canvas');
  off.width = MW; off.height = MH;
  var octx = off.getContext('2d'), img = octx.createImageData(MW, MH), row = 0;
  var COL = [[26, 37, 80], [255, 180, 84], [194, 71, 90]];
  function cellAt(i, j) { // i: column (rate), j: row from top (size)
    var f = FMIN * Math.pow(FMAX / FMIN, (i + 0.5) / MW), a = AMAX * (1 - (j + 0.5) / MH);
    var e = a / (L * 100), O = f / F0;
    if (growth(e, O, true) < 1) return 1;
    if (growth(e, O, false) >= 1) return 2;
    return 0;
  }
  function mapStep() {
    var t0 = performance.now();
    while (row < MH && performance.now() - t0 < 40) {
      for (var i = 0; i < MW; i++) {
        var k = cellAt(i, row), p = (row * MW + i) * 4, c = COL[k];
        cells[row * MW + i] = k;
        img.data[p] = c[0]; img.data[p + 1] = c[1]; img.data[p + 2] = c[2]; img.data[p + 3] = 255;
      }
      row++;
    }
    octx.putImageData(img, 0, 0);
    drawMap();
    if (row < MH) requestAnimationFrame(mapStep);
  }
  function drawMap() {
    var W = map.width, H = map.height;
    mctx.fillStyle = '#0a1024'; mctx.fillRect(0, 0, W, H);
    mctx.imageSmoothingEnabled = true;
    if (row) mctx.drawImage(off, 0, 0, MW, row, 0, 0, W, H * row / MH);
    // Kapitza's rule: a * 2 pi f = sqrt(2 g l)
    mctx.setLineDash([8, 6]); mctx.strokeStyle = 'rgba(232,236,255,.85)'; mctx.lineWidth = 2; mctx.beginPath();
    var started = false;
    for (var x = 0; x <= W; x += 4) {
      var f = FMIN * Math.pow(FMAX / FMIN, x / W), a = 100 * Math.sqrt(2 * G * L) / (2 * Math.PI * f);
      if (a > AMAX) continue;
      var y = H * (1 - a / AMAX);
      if (!started) { mctx.moveTo(x, y); started = true; } else mctx.lineTo(x, y);
    }
    mctx.stroke(); mctx.setLineDash([]);
    // grid ticks at 1, 10 Hz
    mctx.fillStyle = 'rgba(232,236,255,.75)'; var fs = Math.round(15 * W / (map.clientWidth || W / 2)); mctx.font = fs + 'px system-ui,sans-serif';
    [1, 10].forEach(function (f) { var x = W * Math.log(f / FMIN) / Math.log(FMAX / FMIN); mctx.fillRect(x - 1, H - 12, 2, 12); mctx.fillText(f + ' Hz', x + 8, H - 10); });
    mctx.fillText('5 cm', 8, H / 2 - fs * 0.3); mctx.fillRect(0, H / 2 - 1, 12, 2);
    // current point
    var cx = W * (+fr.value) / 1000, cy = H * (1 - aCm() / AMAX);
    mctx.strokeStyle = '#fff'; mctx.lineWidth = 3; mctx.beginPath(); mctx.arc(cx, cy, 11, 0, 7); mctx.stroke();
    mctx.strokeStyle = '#0b1020'; mctx.lineWidth = 1.5; mctx.beginPath(); mctx.arc(cx, cy, 14, 0, 7); mctx.stroke();
  }
  function pickMap(ev) {
    var r = map.getBoundingClientRect();
    var x = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height));
    fr.value = Math.round(x * 1000); am.value = Math.round((1 - y) * 100);
    clearPre(); changed();
  }
  map.addEventListener('click', pickMap);

  // ---- effective potential (fast-shake average) ----
  function drawPot() {
    var e = eps(), O = Om(), k = e * e * O * O / 4, W = 480, H = 210, pl = 8, pr = 8, pt = 14, pb = 40;
    var n = 120, ys = [], lo = 1e9, hi = -1e9;
    for (var i = 0; i <= n; i++) { var th = 2 * Math.PI * i / n, u = -Math.cos(th) + k * Math.sin(th) * Math.sin(th); ys.push(u); lo = Math.min(lo, u); hi = Math.max(hi, u); }
    var sx = function (th) { return pl + (W - pl - pr) * th / (2 * Math.PI); };
    var sy = function (u) { return pt + (H - pt - pb) * (1 - (u - lo) / (hi - lo || 1)); };
    var d = '';
    for (i = 0; i <= n; i++) d += (i ? 'L' : 'M') + sx(2 * Math.PI * i / n).toFixed(1) + ' ' + sy(ys[i]).toFixed(1);
    var th0 = ((st.th % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), u0 = -Math.cos(th0) + k * Math.sin(th0) * Math.sin(th0);
    var dip = k > 0.5;
    pot.innerHTML = '<line x1="' + sx(Math.PI) + '" x2="' + sx(Math.PI) + '" y1="' + pt + '" y2="' + (H - pb) + '" stroke="#26315a" stroke-dasharray="4 4"/>' +
      '<path d="' + d + '" fill="none" stroke="' + (dip ? '#ffb454' : '#5ad1ff') + '" stroke-width="3" stroke-linejoin="round"/>' +
      '<circle cx="' + sx(th0).toFixed(1) + '" cy="' + (sy(u0) - 7).toFixed(1) + '" r="7" fill="#e8ecff"/>' +
      '<text x="' + pl + '" y="' + (H - 8) + '">hanging</text><text x="' + sx(Math.PI) + '" y="' + (H - 8) + '" text-anchor="middle">upright</text><text x="' + (W - pr) + '" y="' + (H - 8) + '" text-anchor="end">hanging</text>';
    return dip;
  }

  // ---- simulation ----
  function deriv(ph, th, w, e, O) { return -(1 - e * O * O * Math.cos(ph)) * Math.sin(th) - BETA * w; }
  function step(h, e, O) {
    var ph = st.ph, th = st.th, w = st.w;
    var a1 = w, b1 = deriv(ph, th, w, e, O);
    var a2 = w + h / 2 * b1, b2 = deriv(ph + O * h / 2, th + h / 2 * a1, a2, e, O);
    var a3 = w + h / 2 * b2, b3 = deriv(ph + O * h / 2, th + h / 2 * a2, a3, e, O);
    var a4 = w + h * b3, b4 = deriv(ph + O * h, th + h * a3, a4, e, O);
    st.th = th + h / 6 * (a1 + 2 * a2 + 2 * a3 + a4);
    st.w = w + h / 6 * (b1 + 2 * b2 + 2 * b3 + b4);
    st.ph = (ph + O * h) % (2 * Math.PI);
  }
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var last = 0, potTick = 0;
  function frame(now) {
    var dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
    var e = eps(), O = Om(), T = W0 * dt * speed, hmax = Math.min(0.02, 2 * Math.PI / O / 40);
    var n = Math.max(1, Math.ceil(T / hmax)), h = T / n, every = Math.max(1, Math.floor(n / 6));
    trail.length = 0;
    for (var i = 0; i < n; i++) {
      if (drag) { st.w = 0; st.ph = (st.ph + O * h) % (2 * Math.PI); } else step(h, e, O);
      if (i % every === 0) trail.push([st.th, st.ph]);
    }
    var tilt = Math.abs(Math.atan2(Math.sin(st.th - Math.PI), Math.cos(st.th - Math.PI)));
    if (!drag && tilt < Math.PI / 6) { up += dt * speed; if (up > best) best = up; } else up = 0;
    draw(e);
    if (++potTick % 3 === 0) { drawPot(); stats(); }
    requestAnimationFrame(frame);
  }
  function draw(e) {
    var W = pend.width, H = pend.height, cx = W / 2, R = H * 0.56, A = R * e, g;
    // the view follows the rod slowly so the pendulum fills the frame upright or hanging
    if (!drag) cam += (-Math.cos(st.th) - cam) * 0.05;
    var cy = pivY = H * 0.5 + cam * R * 0.5;
    ctx.clearRect(0, 0, W, H);
    // graph paper, one fine square per cm of rod
    var cm = R / 20; ctx.lineWidth = 1;
    for (g = 1; cx - g * cm > 0; g++) {
      ctx.strokeStyle = g % 5 ? 'rgba(90,209,255,.05)' : 'rgba(90,209,255,.11)';
      ctx.beginPath(); ctx.moveTo(cx - g * cm, 0); ctx.lineTo(cx - g * cm, H); ctx.moveTo(cx + g * cm, 0); ctx.lineTo(cx + g * cm, H); ctx.stroke();
    }
    for (g = 1; cy - g * cm > 0; g++) {
      ctx.strokeStyle = g % 5 ? 'rgba(90,209,255,.05)' : 'rgba(90,209,255,.11)';
      ctx.beginPath(); ctx.moveTo(0, cy - g * cm); ctx.lineTo(W, cy - g * cm); ctx.moveTo(0, cy + g * cm); ctx.lineTo(W, cy + g * cm); ctx.stroke();
    }
    // upright zone
    ctx.fillStyle = 'rgba(255,180,84,.08)'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R * 1.12, -Math.PI / 2 - Math.PI / 6, -Math.PI / 2 + Math.PI / 6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#26315a'; ctx.lineWidth = 2; ctx.setLineDash([6, 8]);
    ctx.beginPath(); ctx.moveTo(cx, cy - R * 1.15); ctx.lineTo(cx, cy + R * 1.15); ctx.stroke(); ctx.setLineDash([]);
    // slot the pivot rides in
    ctx.fillStyle = '#18223f'; ctx.fillRect(cx - 22, cy - A - 14, 44, 2 * A + 28);
    ctx.strokeStyle = '#3a4880'; ctx.strokeRect(cx - 22, cy - A - 14, 44, 2 * A + 28);
    var k = trail.length;
    for (var i = 0; i < k; i++) {
      var th = trail[i][0], py = cy - A * Math.cos(trail[i][1]), bx = cx + R * Math.sin(th), by = py + R * Math.cos(th);
      var lastOne = i === k - 1;
      ctx.globalAlpha = lastOne ? 1 : 0.22;
      ctx.strokeStyle = '#e8ecff'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx, py); ctx.lineTo(bx, by); ctx.stroke();
      // orange only while the bob is in the upright zone; a plain grey-blue bob otherwise
      var tl = Math.abs(((th % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI);
      ctx.fillStyle = tl < Math.PI / 6 ? '#ffb454' : '#aab6e0'; ctx.beginPath(); ctx.arc(bx, by, 24, 0, 7); ctx.fill();
      ctx.fillStyle = '#5ad1ff'; ctx.beginPath(); ctx.arc(cx, py, 9, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function fmt(s) { return s < 100 ? s.toFixed(1) + ' s' : Math.round(s) + ' s'; }
  function stats() {
    $('s1').textContent = fmt(up); $('s2').textContent = fmt(best);
    $('s3').textContent = (aCm() / 100 * 2 * Math.PI * fHz()).toFixed(1) + ' m/s';
  }
  function verdict() {
    var e = eps(), O = Om(), m = $('msg'), u = e > 0 && growth(e, O, true) < 1, dn = e > 0 && growth(e, O, false) >= 1;
    if (u) { m.className = 'verdict-line yes'; m.textContent = 'This shake holds it upright. Nudge it and it swings back to the top.'; }
    else if (dn) { m.className = 'verdict-line warn'; m.textContent = 'Upright falls, and even hanging it swings itself higher and higher.'; }
    else { m.className = 'verdict-line no'; m.textContent = 'Upright falls over with this shake. It only rests hanging down.'; }
  }
  function labels() {
    var f = fHz();
    $('frv').textContent = (f < 10 ? f.toFixed(1) : Math.round(f)) + ' Hz';
    $('amv').textContent = aCm().toFixed(1) + ' cm';
  }
  function changed() { labels(); verdict(); drawMap(); drawPot(); stats(); }
  function clearPre() { [].forEach.call($('pre').children, function (b) { b.setAttribute('aria-pressed', 'false'); }); }
  function standUp() { st.th = Math.PI - 0.12; st.w = 0; up = 0; }
  fr.addEventListener('input', function () { clearPre(); changed(); });
  am.addEventListener('input', function () { clearPre(); changed(); });
  $('up').addEventListener('click', standUp);
  $('nudge').addEventListener('click', function () { st.w += (st.w >= 0 ? 0.7 : -0.7); });
  $('hang').addEventListener('click', function () { st.th = 0.05; st.w = 0; up = 0; });
  $('pre').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    clearPre(); b.setAttribute('aria-pressed', 'true');
    fr.value = vOf(+b.dataset.f); am.value = Math.round(+b.dataset.a * 10);
    if (b.dataset.st === 'up') standUp(); else { st.th = 0.05; st.w = 0; up = 0; }
    best = 0; changed();
  });
  $('speed').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    [].forEach.call(this.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
    speed = +b.dataset.s;
  });
  // drag the bob
  function angleAt(ev) {
    var r = pend.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * pend.width - pend.width / 2, y = (ev.clientY - r.top) / r.height * pend.height - pivY;
    return Math.atan2(x, y);
  }
  pend.addEventListener('pointerdown', function (ev) { drag = true; pend.classList.add('drag'); pend.setPointerCapture(ev.pointerId); st.th = angleAt(ev); st.w = 0; up = 0; });
  pend.addEventListener('pointermove', function (ev) { if (drag) st.th = angleAt(ev); });
  function endDrag() { drag = false; pend.classList.remove('drag'); }
  pend.addEventListener('pointerup', endDrag); pend.addEventListener('pointercancel', endDrag);

  if (reduce) { speed = 0.1; [].forEach.call($('speed').children, function (x) { x.setAttribute('aria-pressed', String(x.dataset.s === '0.1')); }); }
  var rz; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { sizePend(); drawMap(); }, 150); });
  fr.value = vOf(40);
  changed();
  requestAnimationFrame(mapStep);
  requestAnimationFrame(frame);
})();
