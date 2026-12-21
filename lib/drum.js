(function () {
"use strict";
const D = window.DrumCore, G = D.G, H = D.H, BOX = D.BOX, C = D.C;
const K = 20;            // modes computed
const SHOW = 12;         // modes shown in the gallery
const HZ = 90;           // frequency = 90 * sqrt(lambda): the 2 x 2 square sounds at about 200 Hz
const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (id) => document.getElementById(id);

// ---------- colour ----------
const NEG = [90, 209, 255], MID = [18, 26, 49], POS = [255, 180, 84];
function colour(v, out, o) {
  const t = Math.max(-1, Math.min(1, v));
  const a = Math.pow(Math.abs(t), 0.8), c = t < 0 ? NEG : POS;
  out[o] = MID[0] + (c[0] - MID[0]) * a; out[o + 1] = MID[1] + (c[1] - MID[1]) * a;
  out[o + 2] = MID[2] + (c[2] - MID[2]) * a; out[o + 3] = 255;
}

// ---------- shapes ----------
const PRESETS = {
  disc: { name: 'Round drum', kind: 'disc', cx: 1.5, cy: 1.5, r: 1.4 },
  square: { name: 'Square', kind: 'poly', P: D.SHAPES.square },
  triangle: { name: 'Triangle', kind: 'poly', P: D.SHAPES.triangle },
  lshape: { name: 'L-shape', kind: 'poly', P: D.SHAPES.lshape },
  twinA: { name: 'Twin A', kind: 'poly', P: D.SHAPES.twinA },
  twinB: { name: 'Twin B', kind: 'poly', P: D.SHAPES.twinB },
};
function maskOf(s) {
  if (s.kind === 'disc') return D.maskFromDisc(s.cx, s.cy, s.r);
  if (s.kind === 'poly') return D.maskFromPolygon(s.P);
  return D.maskFromCells(s.cells);
}
// y axis points up in shape units; canvas y points down
function shapePath(ctx, s, sc, ox, oy) {
  const X = (x) => ox + x * sc, Y = (y) => oy + (BOX - y) * sc;
  ctx.beginPath();
  if (s.kind === 'disc') ctx.arc(X(s.cx), Y(s.cy), s.r * sc, 0, 7);
  else if (s.kind === 'poly') { s.P.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)))); ctx.closePath(); }
  else {
    const cs = BOX / C * sc;
    for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) if (s.cells[j * C + i]) ctx.rect(ox + i * cs, oy + (C - 1 - j) * cs, cs + 0.5, cs + 0.5);
  }
}
function strokeRim(ctx, s, sc, ox, oy, lw) {
  ctx.lineWidth = lw; ctx.strokeStyle = '#e8ecff'; ctx.lineJoin = 'round';
  if (s.kind !== 'cells') { shapePath(ctx, s, sc, ox, oy); ctx.stroke(); return; }
  const cs = BOX / C * sc, on = (i, j) => i >= 0 && j >= 0 && i < C && j < C && s.cells[j * C + i];
  ctx.beginPath();
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
    if (!on(i, j)) continue;
    const x0 = ox + i * cs, y0 = oy + (C - 1 - j) * cs;
    if (!on(i - 1, j)) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + cs); }
    if (!on(i + 1, j)) { ctx.moveTo(x0 + cs, y0); ctx.lineTo(x0 + cs, y0 + cs); }
    if (!on(i, j + 1)) { ctx.moveTo(x0, y0); ctx.lineTo(x0 + cs, y0); }
    if (!on(i, j - 1)) { ctx.moveTo(x0, y0 + cs); ctx.lineTo(x0 + cs, y0 + cs); }
  }
  ctx.lineCap = 'square'; ctx.stroke();
}

// ---------- drawing a field ----------
const off = document.createElement('canvas'); off.width = G; off.height = G;
const octx = off.getContext('2d');
const img = octx.createImageData(G, G);
function paintField(ctx, s, field, mask, sc, ox, oy) {
  const d = img.data;
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const k = j * G + i, o = ((G - 1 - j) * G + i) * 4;
    if (mask[k]) colour(field[k], d, o); else { d[o] = MID[0]; d[o + 1] = MID[1]; d[o + 2] = MID[2]; d[o + 3] = 255; }
  }
  octx.putImageData(img, 0, 0);
  ctx.save(); shapePath(ctx, s, sc, ox, oy); ctx.clip();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  // node (i,j) sits at x = i*H; pixel centres of the small image are at i+0.5, so shift half a pixel
  const px = sc * H;
  ctx.drawImage(off, ox - px / 2, oy - px / 2, G * px, G * px);
  ctx.restore();
}
// zero contour (nodal lines) by marching squares
function nodal(ctx, field, mask, sc, ox, oy, lw) {
  const px = sc * H, X = (i) => ox + i * px, Y = (j) => oy + (BOX - j * H) * sc;
  ctx.beginPath();
  for (let j = 0; j < G - 1; j++) for (let i = 0; i < G - 1; i++) {
    const k = j * G + i, ks = [k, k + 1, k + G + 1, k + G];
    if (!mask[k] && !mask[k + 1] && !mask[k + G] && !mask[k + G + 1]) continue;
    const v = ks.map((q) => field[q]);
    const P = [[0, 0], [1, 0], [1, 1], [0, 1]], pts = [];
    for (let e = 0; e < 4; e++) {
      const a = v[e], b = v[(e + 1) % 4];
      if (!mask[ks[e]] || !mask[ks[(e + 1) % 4]]) continue;
      if ((a > 0) !== (b > 0)) {
        const t = a / (a - b), p0 = P[e], p1 = P[(e + 1) % 4];
        pts.push([i + p0[0] + (p1[0] - p0[0]) * t, j + p0[1] + (p1[1] - p0[1]) * t]);
      }
    }
    for (let q = 0; q + 1 < pts.length; q += 2) { ctx.moveTo(X(pts[q][0]), Y(pts[q][1])); ctx.lineTo(X(pts[q + 1][0]), Y(pts[q + 1][1])); }
  }
  ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(232,236,255,.85)'; ctx.lineCap = 'round'; ctx.stroke();
}
function fit(canvas) {
  const r = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return { w, h, dpr };
}
function frame(w, h, pad) { const sc = (Math.min(w, h) - 2 * pad) / BOX; return { sc, ox: (w - sc * BOX) / 2, oy: (h - sc * BOX) / 2 }; }
function drawStatic(canvas, s, sol, k, opts) {
  const { w, h, dpr } = fit(canvas), ctx = canvas.getContext('2d');
  const f = frame(w, h, (opts && opts.pad || 10) * dpr);
  ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, w, h);
  paintField(ctx, s, sol.modes[k], sol.mask, f.sc, f.ox, f.oy);
  nodal(ctx, sol.modes[k], sol.mask, f.sc, f.ox, f.oy, (opts && opts.nl || 1.6) * dpr);
  strokeRim(ctx, s, f.sc, f.ox, f.oy, (opts && opts.rim || 2) * dpr);
}

// ---------- sound ----------
let ac = null, master = null;
function audio() {
  if (!ac) {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return null;
    ac = new A();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
    master = ac.createGain(); master.gain.value = 0.5; master.connect(comp); comp.connect(ac.destination);
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
// amps[k] relative loudness of mode k; returns false if no audio
function play(freqs, amps, dur) {
  const a = audio(); if (!a) return false;
  const t0 = a.currentTime + 0.01;
  let tot = 0; amps.forEach((x) => (tot += Math.abs(x)));
  if (tot === 0) return true;
  freqs.forEach((f, k) => {
    const amp = Math.abs(amps[k]) / tot; if (amp < 0.002 || f > 12000) return;
    const tau = dur * Math.pow(freqs[0] / f, 0.8);
    const o = a.createOscillator(), g = a.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(amp, t0 + 0.004);
    g.gain.setTargetAtTime(0, t0 + 0.004, tau / 3);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + tau * 2.2 + 0.1);
  });
  return true;
}

// ---------- state ----------
let shape = PRESETS.disc, shapeKey = 'disc', sol = null, sel = 0;
let anim = null; // {t0, amps}
const stage = $('stage'), stageWrap = $('stagewrap');
const cells = new Uint8Array(C * C);
(function seed() { for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const x = i - 11.5, y = j - 11.5; if (x * x / 100 + y * y / 64 < 1 && !(x > 2 && y > 2)) cells[j * C + i] = 1; } })();
let drawing = false;

function fmtHz(f) { return f >= 1000 ? (f / 1000).toFixed(2) + ' kHz' : Math.round(f) + ' Hz'; }
function solve(s) {
  const t0 = performance.now();
  const mask = maskOf(s);
  const r = D.solveDrum(mask, K);
  r.mask = mask;
  r.freqs = Array.from(r.lambdas, (l) => HZ * Math.sqrt(l));
  r.wall = performance.now() - t0;
  return r;
}
function setStatus(t) { $('status').textContent = t; }

function choose(key) {
  shapeKey = key; drawing = key === 'draw';
  document.querySelectorAll('#shapes button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === key)));
  $('drawbar').hidden = !drawing;
  stageWrap.classList.toggle('drawing', drawing);
  if (drawing) { anim = null; drawCells(); setStatus('Paint the skin with your finger or mouse, then press “Hear it”.'); $('stagehint').textContent = 'Drag to paint or erase'; return; }
  shape = PRESETS[key];
  run(boot);
}
let boot = true;
function run(sync) {
  setStatus('Solving the wave equation on ' + shape.name.toLowerCase() + '…');
  $('stage').setAttribute('aria-busy', 'true');
  const go = () => {
    try { sol = solve(shape); }
    catch (e) { setStatus(e.message === 'shape too small' ? 'That shape is too small to ring: paint a bigger area.' : 'Could not solve this shape: ' + e.message); $('stage').removeAttribute('aria-busy'); return; }
    $('stage').removeAttribute('aria-busy');
    sel = 0; anim = null;
    $('stagehint').textContent = 'Tap to strike';
    setStatus(shape.name + ': lowest note ' + fmtHz(sol.freqs[0]) + '. Solved ' + sol.n.toLocaleString('en') + ' points of skin in ' + Math.round(sol.wall) + ' ms.' + (shape.kind === 'cells' ? ' The address bar now holds this drum, so you can share it.' : ''));
    $('stage').setAttribute('aria-label', 'The ' + shape.name.toLowerCase() + ' drum skin. Tap it to strike it and hear it.');
    gallery(); spectrum(); render();
    if (location.hash && shapeKey !== 'draw') history.replaceState(null, '', location.pathname);
  };
  if (sync) go(); else setTimeout(go, 30);
}

// ---------- stage ----------
function render() {
  if (drawing) { drawCells(); return; }
  if (!sol) return;
  if (anim) { drawAnim(); return; }
  drawStatic(stage, shape, sol, sel, { pad: 14, nl: 1.6, rim: 2.2 });
  $('modecap').textContent = 'Mode ' + (sel + 1) + ' · ' + fmtHz(sol.freqs[sel]) + (sel ? ' · ×' + (sol.freqs[sel] / sol.freqs[0]).toFixed(2) : '');
}
const field = new Float32Array(G * G);
function drawAnim() {
  const t = (performance.now() - anim.t0) / 1000;
  const slow = sol.freqs[0] / 1.3; // the lowest mode swings 1.3 times a second on screen
  field.fill(0);
  let live = 0;
  for (let k = 0; k < K; k++) {
    const a = anim.amps[k]; if (Math.abs(a) < 1e-3) continue;
    const tau = 2.6 * Math.pow(sol.freqs[0] / sol.freqs[k], 0.8);
    const c = 1.6 * a * Math.sin(2 * Math.PI * (sol.freqs[k] / slow) * t) * Math.exp(-t / tau); // a strike gives the skin speed, not a shape
    if (Math.abs(c) > 0.004) live++;
    const m = sol.modes[k];
    for (let q = 0; q < m.length; q++) field[q] += c * m[q];
  }
  const { w, h, dpr } = fit(stage), ctx = stage.getContext('2d'), f = frame(w, h, 14 * dpr);
  ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, w, h);
  paintField(ctx, shape, field, sol.mask, f.sc, f.ox, f.oy);
  strokeRim(ctx, shape, f.sc, f.ox, f.oy, 2.2 * dpr);
  if (anim.px != null) {
    const r = (8 + t * 50) * dpr, al = Math.max(0, 0.7 - t);
    if (al > 0) { ctx.beginPath(); ctx.arc(anim.px * dpr, anim.py * dpr, r, 0, 7); ctx.strokeStyle = 'rgba(232,236,255,' + al + ')'; ctx.lineWidth = 2 * dpr; ctx.stroke(); }
  }
  if (live && t < 6) requestAnimationFrame(drawAnim); else { anim = null; render(); }
}
function strikeAt(ux, uy, px, py) {
  if (!sol) return;
  const i = Math.round(ux / H), j = Math.round(uy / H);
  if (i < 0 || j < 0 || i >= G || j >= G || !sol.mask[j * G + i]) { setStatus('That is outside the skin (or on the rim, which never moves). Tap inside the shape.'); return; }
  const amps = sol.modes.map((m, k) => m[j * G + i] * sol.freqs[0] / sol.freqs[k]);
  const ok = play(sol.freqs, amps, 2.6);
  // which modes did this strike wake up?
  const strong = amps.map((a, k) => [Math.abs(a), k]).sort((a, b) => b[0] - a[0]).slice(0, 3).map((x) => x[1] + 1).sort((a, b) => a - b);
  setStatus((ok ? '' : 'Your browser has no sound here, but the picture still shows the motion. ') + 'This strike rings modes ' + strong.join(', ') + ' loudest. Strike a nodal line of a mode and that mode stays silent.');
  if (reduce) return;
  $('modecap').textContent = 'Struck · ringing';
  const go = !anim; anim = { t0: performance.now(), amps, px, py };
  if (go) requestAnimationFrame(drawAnim);
}
function toUnits(ev) {
  const r = stage.getBoundingClientRect(), f = frame(r.width, r.height, 14);
  const px = ev.clientX - r.left, py = ev.clientY - r.top;
  return { ux: (px - f.ox) / f.sc, uy: BOX - (py - f.oy) / f.sc, px, py };
}
// draw mode
let paintVal = 1, painting = false;
function cellAt(ev) {
  const u = toUnits(ev), i = Math.floor(u.ux / BOX * C), j = Math.floor(u.uy / BOX * C);
  return i >= 0 && j >= 0 && i < C && j < C ? j * C + i : -1;
}
function drawCells() {
  const { w, h, dpr } = fit(stage), ctx = stage.getContext('2d'), f = frame(w, h, 14 * dpr);
  ctx.fillStyle = '#0b1020'; ctx.fillRect(0, 0, w, h);
  const cs = f.sc * BOX / C;
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
    ctx.fillStyle = cells[j * C + i] ? '#ffb454' : '#121a31';
    ctx.fillRect(f.ox + i * cs + 0.5 * dpr, f.oy + (C - 1 - j) * cs + 0.5 * dpr, cs - dpr, cs - dpr);
  }
  strokeRim(ctx, { kind: 'cells', cells }, f.sc, f.ox, f.oy, 2 * dpr);
  $('modecap').textContent = 'Drawing: ' + cells.reduce((a, b) => a + b, 0) + ' squares';
}
stage.addEventListener('pointerdown', (ev) => {
  ev.preventDefault();
  if (drawing) {
    const c = cellAt(ev); if (c < 0) return;
    painting = true; paintVal = cells[c] ? 0 : 1; cells[c] = paintVal; drawCells();
    stage.setPointerCapture(ev.pointerId); return;
  }
  const u = toUnits(ev); strikeAt(u.ux, u.uy, u.px, u.py);
});
stage.addEventListener('pointermove', (ev) => {
  if (!drawing || !painting) return;
  const c = cellAt(ev); if (c >= 0 && cells[c] !== paintVal) { cells[c] = paintVal; drawCells(); }
});
['pointerup', 'pointercancel'].forEach((t) => stage.addEventListener(t, () => (painting = false)));
stage.addEventListener('keydown', (ev) => {
  if (drawing || !sol || (ev.key !== 'Enter' && ev.key !== ' ')) return;
  ev.preventDefault();
  // strike off-centre: at the point where mode 2 is largest, so several modes ring
  const m = sol.modes[1]; let best = 0;
  for (let q = 0; q < m.length; q++) if (m[q] > m[best]) best = q;
  const r = stage.getBoundingClientRect(), f = frame(r.width, r.height, 14), i = best % G, j = (best - i) / G;
  strikeAt(i * H, j * H, f.ox + i * H * f.sc, f.oy + (BOX - j * H) * f.sc);
});

function encodeCells() { let s = ''; for (let k = 0; k < C * C; k += 6) { let v = 0; for (let b = 0; b < 6; b++) v = v * 2 + (cells[k + b] || 0); s += 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[v]; } return s; }
function decodeCells(s) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  if (s.length !== C * C / 6) return false;
  for (let p = 0; p < s.length; p++) { const v = A.indexOf(s[p]); if (v < 0) return false; for (let b = 0; b < 6; b++) cells[p * 6 + b] = (v >> (5 - b)) & 1; }
  return true;
}
$('hearb').addEventListener('click', () => {
  drawing = false; stageWrap.classList.remove('drawing');
  shape = { name: 'Your drum', kind: 'cells', cells: Uint8Array.from(cells) };
  history.replaceState(null, '', '#d=' + encodeCells());
  $('drawbar').hidden = true; run();
  audio();
});
$('clearb').addEventListener('click', () => { cells.fill(0); drawCells(); });
$('shapes').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) choose(b.dataset.k); });
$('editb').addEventListener('click', () => {
  if (shape.kind === 'cells') cells.set(shape.cells);
  else { for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const k = (j * D.SUB + D.SUB / 2) * G + i * D.SUB + D.SUB / 2; cells[j * C + i] = sol && sol.mask[k] ? 1 : 0; } }
  choose('draw');
});

// ---------- gallery and spectrum ----------
function gallery() {
  const g = $('gallery'); g.textContent = '';
  for (let k = 0; k < SHOW; k++) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tile'; b.setAttribute('aria-pressed', String(k === sel));
    b.setAttribute('aria-label', 'Mode ' + (k + 1) + ', ' + fmtHz(sol.freqs[k]) + '. Show it and play it alone.');
    const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true');
    const lab = document.createElement('span'); lab.innerHTML = '<b>' + (k + 1) + '</b> ' + fmtHz(sol.freqs[k]);
    b.append(cv, lab); g.append(b);
    b.addEventListener('click', () => {
      sel = k; anim = null;
      g.querySelectorAll('.tile').forEach((t, q) => t.setAttribute('aria-pressed', String(q === k)));
      play([sol.freqs[k]], [1], 1.6); render(); spectrum();
      setStatus('Mode ' + (k + 1) + ' alone: ' + fmtHz(sol.freqs[k]) + '. The white lines are its nodal lines: there the skin stays still.');
    });
  }
  requestAnimationFrame(() => g.querySelectorAll('canvas').forEach((cv, k) => drawStatic(cv, shape, sol, k, { pad: 4, nl: 1, rim: 1.2 })));
}
function spectrum() {
  const svg = $('spec'), W = Math.max(260, Math.round(svg.getBoundingClientRect().width) || 600), L = 18, R = 18;
  svg.setAttribute('viewBox', '0 0 ' + W + ' 120');
  const top = Math.max(4.2, Math.ceil(sol.freqs[SHOW - 1] / sol.freqs[0] * 2) / 2 + 0.3);
  const x = (r) => L + (r - 1) / (top - 1) * (W - L - R);
  let s = '';
  for (let n = 1; n <= Math.floor(top); n++) s += '<line x1="' + x(n) + '" x2="' + x(n) + '" y1="16" y2="86" class="hm"/><text x="' + x(n) + '" y="106" class="ht">×' + n + '</text>';
  for (let k = 0; k < SHOW; k++) {
    const r = sol.freqs[k] / sol.freqs[0];
    s += '<line x1="' + x(r).toFixed(1) + '" x2="' + x(r).toFixed(1) + '" y1="' + (k === sel ? 14 : 30) + '" y2="86" class="' + (k === sel ? 'sp on' : 'sp') + '"/>';
  }
  svg.innerHTML = s;
  const near = sol.freqs.slice(1, SHOW).filter((f) => { const r = f / sol.freqs[0]; return Math.abs(r - Math.round(r)) < 0.02; }).length;
  $('specnote').textContent = near > 3
    ? 'Many of this drum’s notes sit on whole-number multiples of the lowest one, so it sounds more like a chord or a bell.'
    : (near ? 'Only ' + near : 'None') + ' of its next ' + (SHOW - 1) + ' notes land on a whole-number multiple (a string would put every one there). The notes in between are why a drum sounds like a thud, not a sung note.';
}

// ---------- twins ----------
let twins = null, twinK = 0;
function solveTwins() {
  if (twins) return;
  twins = { A: solve(PRESETS.twinA), B: solve(PRESETS.twinB) };
  let worst = 0;
  for (let k = 0; k < K; k++) worst = Math.max(worst, Math.abs(twins.A.lambdas[k] - twins.B.lambdas[k]) / twins.A.lambdas[k]);
  twins.worst = worst;
  const tb = $('twintab'); let h = '';
  for (let k = 0; k < 8; k++) h += '<tr><th scope="row">' + (k + 1) + '</th><td>' + twins.A.lambdas[k].toFixed(9) + '</td><td>' + twins.B.lambdas[k].toFixed(9) + '</td><td>' + fmtHz(twins.A.freqs[k]) + '</td></tr>';
  tb.innerHTML = h;
  $('twinworst').textContent = worst < 1e-15 ? 'less than 1 part in 10¹⁵' : 'about 1 part in ' + fmtPow(1 / worst);
  drawTwins();
}
function fmtPow(v) { const e = Math.floor(Math.log10(v)); return '10' + String(e).split('').map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c]).join(''); }
function drawTwins() {
  drawStatic($('twinA'), PRESETS.twinA, twins.A, twinK, { pad: 8, nl: 1.4, rim: 2 });
  drawStatic($('twinB'), PRESETS.twinB, twins.B, twinK, { pad: 8, nl: 1.4, rim: 2 });
  $('twink').textContent = 'Mode ' + (twinK + 1) + ' · ' + fmtHz(twins.A.freqs[twinK]) + ' on both drums';
}
function chord(sl) { return sl.freqs.map((_, k) => 1 / Math.sqrt(k + 1)); }
$('playA').addEventListener('click', () => { solveTwins(); play(twins.A.freqs, chord(twins.A), 2.6); });
$('playB').addEventListener('click', () => { solveTwins(); play(twins.B.freqs, chord(twins.B), 2.6); });
$('twprev').addEventListener('click', () => { solveTwins(); twinK = (twinK + K - 1) % K; drawTwins(); play([twins.A.freqs[twinK]], [1], 1.2); });
$('twnext').addEventListener('click', () => { solveTwins(); twinK = (twinK + 1) % K; drawTwins(); play([twins.A.freqs[twinK]], [1], 1.2); });

// ---------- self-check ----------
function check() {
  const s = solve(PRESETS.square), ex = D.gridRectExact(64, 64, K);
  let worst = 0; for (let k = 0; k < K; k++) worst = Math.max(worst, Math.abs(s.lambdas[k] - ex[k]) / ex[k]);
  const d = solve(PRESETS.disc), cont = Math.pow(2.404825557695773 / 1.4, 2);
  $('chk1').textContent = worst < 1e-12 ? 'better than 1 part in 10¹²' : 'within 1 part in ' + fmtPow(1 / worst);
  $('chk2').textContent = d.lambdas[0].toFixed(4) + ' against ' + cont.toFixed(4) + ', ' + (100 * Math.abs(d.lambdas[0] - cont) / cont).toFixed(1) + '% low';
  $('chk3').textContent = s.residual.toExponential(1).replace('e-', ' × 10^-');
}

// ---------- boot ----------
let resizeT = 0;
window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { render(); if (sol && !drawing) { gallery(); spectrum(); } if (twins) drawTwins(); }, 120); });
const m = /^#d=([A-Za-z0-9_-]+)$/.exec(location.hash);
if (m && decodeCells(m[1])) {
  shape = { name: 'Shared drum', kind: 'cells', cells: Uint8Array.from(cells) }; shapeKey = 'draw';
  document.querySelectorAll('#shapes button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === 'draw')));
  run(true);
} else choose('disc');
boot = false;
solveTwins();
setTimeout(check, 400);
})();
