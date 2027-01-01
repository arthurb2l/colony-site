/* Sweet spots: roughness of two notes for an instrument you shape.
   Model: sum of pure-tone roughness over every pair of partials (one from each note),
   using the Plomp-Levelt curve as fitted by Sethares. All computed here, no data loaded. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var BASE = 261.63, MAXC = 1400, N = 8;

  var PRESETS = {
    string: { label: 'String', name: 'a string', r: [1, 2, 3, 4, 5, 6, 7, 8], a: [100, 88, 77, 68, 60, 53, 46, 41], s: 2 },
    pure: { label: 'Pure tone', name: 'a pure tone', r: [1, 2, 3, 4, 5, 6, 7, 8], a: [100, 0, 0, 0, 0, 0, 0, 0], s: 2 },
    reed: { label: 'Clarinet-like', name: 'a clarinet-like reed', r: [1, 2, 3, 4, 5, 6, 7, 8], a: [100, 0, 75, 0, 50, 0, 35, 0], s: 2 },
    wire: { label: 'Stiff wire', name: 'a stiff, stretched wire', r: [1, 2, 3, 4, 5, 6, 7, 8], a: [100, 88, 77, 68, 60, 53, 46, 41], s: 2.1 },
    bell: { label: 'Bell', name: 'a bell', r: [0.5, 1, 1.2, 1.5, 2, 2.5, 3, 4], a: [50, 100, 80, 50, 90, 40, 35, 25], s: 2 },
    bar: { label: 'Metal bar', name: 'a metal bar', r: [1, 2.756, 5.404, 8.933, 13.34, 18.64, 24.81, 31.87], a: [100, 60, 40, 25, 15, 10, 6, 4], s: 2 }
  };
  var ORDER = ['string', 'pure', 'reed', 'wire', 'bell', 'bar'];
  var NAMES = ['unison', 'minor 2nd', 'major 2nd', 'minor 3rd', 'major 3rd', '4th', 'tritone', '5th', 'minor 6th', 'major 6th', 'minor 7th', 'major 7th', 'octave', 'minor 9th', 'major 9th'];
  var SHORT = ['1', 'm2', 'M2', 'm3', 'M3', '4th', 'TT', '5th', 'm6', 'M6', 'm7', 'M7', '8ve', 'm9', 'M9'];

  var st = { base: 'string', amps: PRESETS.string.a.slice(), s: 2, custom: false };
  var ytop = 1, parts = [], curve = new Float64Array(MAXC + 1), dmax = 1, spots = [], cursor = 702;

  /* ---------- model ---------- */
  function pairRough(f1, f2, a1, a2) {
    var s = 0.24 / (0.0207 * Math.min(f1, f2) + 18.96), d = Math.abs(f2 - f1);
    return Math.min(a1, a2) * (Math.exp(-3.5 * s * d) - Math.exp(-5.75 * s * d));
  }
  function buildParts() {
    var p = PRESETS[st.base], k = Math.log(st.s) / Math.LN2;
    parts = [];
    for (var i = 0; i < N; i++) parts.push({ r: Math.pow(p.r[i], k), a: st.amps[i] / 100 });
  }
  function noteRough(c1, c2) {
    var f1 = BASE * Math.pow(2, c1 / 1200), f2 = BASE * Math.pow(2, c2 / 1200), t = 0;
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].a <= 0) continue;
      for (var j = 0; j < parts.length; j++) {
        if (parts[j].a <= 0) continue;
        t += pairRough(f1 * parts[i].r, f2 * parts[j].r, parts[i].a, parts[j].a);
      }
    }
    return t;
  }
  function compute() {
    buildParts();
    dmax = 1e-9;
    for (var c = 0; c <= MAXC; c++) { curve[c] = noteRough(0, c); if (curve[c] > dmax) dmax = curve[c]; }
    for (c = 0; c <= MAXC; c++) curve[c] /= dmax;
    findSpots();
  }
  function findSpots() {
    spots = [];
    for (var c = 30; c < MAXC; c++) {
      var v = curve[c], ok = true;
      for (var k = 1; k <= 4 && ok; k++) {
        if (c - k >= 0 && curve[c - k] < v) ok = false;
        if (c + k <= MAXC && curve[c + k] <= v) ok = false;
      }
      if (!ok) continue;
      var l = c, lm = v; while (l > 0 && curve[l - 1] >= v) { l--; if (curve[l] > lm) lm = curve[l]; }
      var r = c, rm = v; while (r < MAXC && curve[r + 1] >= v) { r++; if (curve[r] > rm) rm = curve[r]; }
      if (r === MAXC) rm = lm;
      var prom = Math.min(lm, rm) - v;
      if (prom > 0.045) spots.push({ c: c, v: v, prom: prom });
    }
    if (spots.length > 8) spots = spots.sort(function (a, b) { return b.prom - a.prom; }).slice(0, 8).sort(function (a, b) { return a.c - b.c; });
    ytop = 0.3;
    for (c = 250; c <= MAXC; c++) if (curve[c] > ytop) ytop = curve[c];
    ytop = Math.min(1, ytop * 1.15);
  }

  /* ---------- naming ---------- */
  function near(c) {
    var s = Math.round(c / 100), off = c - s * 100;
    return { s: s, off: off, name: NAMES[Math.min(s, NAMES.length - 1)], isKey: Math.abs(off) <= 10 };
  }
  function ratio(c) {
    var best = null;
    for (var q = 1; q <= 8; q++) for (var p = q; p <= 3 * q; p++) {
      if (gcd(p, q) !== 1) continue;
      var d = Math.abs(1200 * Math.log(p / q) / Math.LN2 - c);
      if (d <= 2.5 && (!best || p + q < best[0] + best[1])) best = [p, q];
    }
    return best ? best[0] + ':' + best[1] : '';
  }
  function gcd(a, b) { while (b) { var t = b; b = a % b; a = t; } return a; }
  function label(c) {
    var n = near(c), o = Math.abs(n.off) <= 3 ? '' : ' ' + (n.off > 0 ? '+' : '−') + Math.abs(n.off) + '¢';
    return n.name + o;
  }
  function fmt(v) { return v < 0.1 ? v.toFixed(3) : v.toFixed(2); }

  /* ---------- UI: presets and bars ---------- */
  function renderPresets() {
    var box = $('presets'); box.textContent = '';
    ORDER.forEach(function (id) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = PRESETS[id].label;
      b.setAttribute('aria-pressed', String(!st.custom && st.base === id));
      b.addEventListener('click', function () { loadPreset(id); });
      box.appendChild(b);
    });
  }
  function fmtR(r) {
    if (Math.abs(r - Math.round(r)) < 0.005) return String(Math.round(r));
    return r < 10 ? r.toFixed(1) : String(Math.round(r));
  }
  function renderBars() {
    var box = $('bars'); box.textContent = '';
    parts.forEach(function (p, i) {
      var w = document.createElement('div'); w.className = 'bar';
      var inp = document.createElement('input');
      inp.type = 'range'; inp.min = 0; inp.max = 100; inp.step = 1; inp.value = st.amps[i];
      inp.setAttribute('aria-label', 'Loudness of the partial at ' + p.r.toFixed(2) + ' times the note');
      inp.addEventListener('input', function () { st.amps[i] = +inp.value; st.custom = true; update(false); });
      var s = document.createElement('span'); s.textContent = fmtR(p.r);
      w.appendChild(inp); w.appendChild(s); box.appendChild(w);
    });
  }
  function relabelBars() {
    var spans = $('bars').querySelectorAll('.bar span'), ins = $('bars').querySelectorAll('input');
    parts.forEach(function (p, i) {
      if (spans[i]) spans[i].textContent = fmtR(p.r);
      if (ins[i]) ins[i].setAttribute('aria-label', 'Loudness of the partial at ' + p.r.toFixed(2) + ' times the note');
    });
  }
  function loadPreset(id) {
    st.base = id; st.amps = PRESETS[id].a.slice(); st.s = PRESETS[id].s; st.custom = false;
    $('stretch').value = st.s;
    update(true);
  }

  /* ---------- UI: results ---------- */
  function renderSpots() {
    var box = $('spots'); box.textContent = '';
    if (!spots.length) {
      var p = document.createElement('p'); p.className = 'none';
      p.textContent = 'None. Past a few semitones apart, two pure tones simply stop clashing.';
      box.appendChild(p); return;
    }
    spots.forEach(function (s) {
      var b = document.createElement('button'), n = near(s.c), rt = ratio(s.c);
      b.type = 'button';
      if (!n.isKey) b.className = 'off';
      var bb = document.createElement('b'); bb.textContent = s.c + '¢';
      var sp = document.createElement('span'); sp.textContent = label(s.c) + (rt ? ' · ' + rt : '');
      b.appendChild(bb); b.appendChild(sp);
      b.setAttribute('aria-label', s.c + ' cents, ' + sp.textContent + '. Play it.');
      b.addEventListener('click', function () {
        cursor = s.c; draw(); say(cursor);
        var all = box.querySelectorAll('button'); for (var i = 0; i < all.length; i++) all[i].classList.remove('on');
        b.classList.add('on');
        play([0, s.c], 1.8, 0.35);
      });
      box.appendChild(b);
    });
  }
  function nameOf(s) { return label(s.c) + ' (' + s.c + '¢)'; }
  function renderVerdict() {
    var v = $('verdict');
    if (!spots.length) {
      v.innerHTML = 'A pure tone has <b>no sweet spots</b>. Pull two pure tones a few semitones apart and the roughness just fades away. Nothing makes the 5th or the octave special. That comes from the partials.';
      return;
    }
    var deep = spots.slice().sort(function (a, b) { return a.v - b.v; }).slice(0, 3);
    var oct = null;
    spots.forEach(function (s) { if (Math.abs(s.c - 1200) <= 150 && (!oct || Math.abs(s.c - 1200) < Math.abs(oct.c - 1200))) oct = s; });
    var keyedCount = spots.filter(function (s) { return near(s.c).isKey; }).length;
    var top = deep.map(function (s) { return '<b>' + esc(nameOf(s)) + '</b>'; });
    var list = top.length > 1 ? top.slice(0, -1).join(', ') + ' and ' + top[top.length - 1] : top[0];
    var keys = ' ' + keyedCount + ' of its ' + spots.length + ' sweet spots land on a piano key.';
    if (oct && Math.abs(oct.c - 1200) <= 5) {
      v.innerHTML = 'Smoothest: ' + list + '.' + keys;
    } else if (oct) {
      v.innerHTML = 'Here the smooth octave is at <b>' + oct.c + '¢</b>, not 1200¢. A piano octave scores ' + fmt(curve[1200]) + ' for roughness, against ' + fmt(oct.v) + ' at the sweet spot.' + keys;
    } else {
      v.innerHTML = 'This instrument has <b>no smooth octave</b> at all. Smoothest: ' + list + '.' + keys;
    }
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var PIANO = [0, 400, 700, 1200], tuned = PIANO.slice();
  function chordRough(cs) {
    var t = 0;
    for (var i = 0; i < cs.length; i++) for (var j = i + 1; j < cs.length; j++) t += noteRough(cs[i], cs[j]);
    return t / dmax;
  }
  function renderChord() {
    tuned = PIANO.map(function (c) {
      if (!c) return 0;
      var best = null;
      spots.forEach(function (s) { if (Math.abs(s.c - c) <= 100 && (!best || Math.abs(s.c - c) < Math.abs(best - c))) best = s.c; });
      return best === null ? c : best;
    });
    var rp = chordRough(PIANO), rt = chordRough(tuned);
    $('r-piano').textContent = fmt(rp);
    $('r-tuned').textContent = fmt(rt);
    var same = tuned.every(function (c, i) { return c === PIANO[i]; });
    $('chord-note').textContent = same
      ? 'No sweet spots sit near the chord notes, so both chords are the same. Numbers are total roughness, lower is smoother.'
      : 'Piano: 0, 400, 700, 1200 cents. Tuned: ' + tuned.join(', ') + ' cents. Numbers are total roughness, lower is smoother.';
  }

  /* ---------- curve drawing ---------- */
  var cv = $('curve'), g = cv.getContext('2d'), W = 0, H = 0, M = { l: 14, r: 14, t: 40, b: 44 };
  function size() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2), rc = cv.getBoundingClientRect();
    W = rc.width; H = rc.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function X(c) { return M.l + c / MAXC * (W - M.l - M.r); }
  function Y(v) { return M.t + (1 - Math.min(v / ytop, 1.04)) * (H - M.t - M.b); }
  function C(x) { return Math.max(0, Math.min(MAXC, Math.round((x - M.l) / (W - M.l - M.r) * MAXC))); }
  function draw() {
    if (!W) return;
    g.clearRect(0, 0, W, H);
    var narrow = W < 560;
    g.font = '13px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    for (var s = 0; s <= 14; s++) {
      var x = X(s * 100);
      g.strokeStyle = s % 12 === 0 ? '#34427a' : '#1d2850'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, M.t - 6); g.lineTo(x, H - M.b); g.stroke();
      var show = !narrow || [0, 3, 4, 5, 7, 9, 12, 14].indexOf(s) >= 0;
      if (show) { g.fillStyle = '#a3aedb'; g.fillText(SHORT[s], x, H - M.b + 18); }
    }
    g.fillStyle = '#7f8bbd'; g.textAlign = 'left';
    g.fillText(ytop < 0.999 ? 'rougher (the peak near unison is cut off)' : 'rougher', M.l + 4, M.t - 24);
    g.textAlign = 'right';
    g.fillText(narrow ? 'piano keys above middle C' : 'interval above middle C, marked in piano keys', W - M.r, H - 6);
    // area
    var grad = g.createLinearGradient(0, M.t, 0, H - M.b);
    grad.addColorStop(0, 'rgba(255,107,107,.45)'); grad.addColorStop(1, 'rgba(90,209,255,.06)');
    g.beginPath(); g.moveTo(X(0), Y(0));
    for (var c = 0; c <= MAXC; c++) g.lineTo(X(c), Y(curve[c]));
    g.lineTo(X(MAXC), Y(0)); g.closePath(); g.fillStyle = grad; g.fill();
    g.beginPath();
    for (c = 0; c <= MAXC; c++) { if (c) g.lineTo(X(c), Y(curve[c])); else g.moveTo(X(c), Y(curve[c])); }
    g.strokeStyle = '#e8ecff'; g.lineWidth = 2; g.stroke();
    // spots
    spots.forEach(function (sp) {
      var x = X(sp.c), y = Y(sp.v);
      g.beginPath(); g.arc(x, y, 5, 0, 7); g.fillStyle = near(sp.c).isKey ? '#6ee7a8' : '#ffb454'; g.fill();
      g.strokeStyle = '#0d1530'; g.lineWidth = 2; g.stroke();
    });
    // labels go on top: each on a dark pill, placed where it hits no other pill, dot or the curve.
    // Deepest spots choose first; a pill that has to sit further away gets a thin leader line.
    g.font = '600 13px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    var boxes = [], dots = spots.map(function (sp) { return { x: X(sp.c), y: Y(sp.v) }; });
    function hits(b) {
      if (b.l < M.l || b.r > W - M.r || b.t < M.t - 8 || b.b > H - M.b - 2) return true;
      for (var i = 0; i < boxes.length; i++) { var o = boxes[i]; if (b.l < o.r + 4 && b.r > o.l - 4 && b.t < o.b + 3 && b.b > o.t - 3) return true; }
      for (i = 0; i < dots.length; i++) { var d = dots[i]; if (d.x > b.l - 7 && d.x < b.r + 7 && d.y > b.t - 7 && d.y < b.b + 7) return true; }
      for (var px = Math.floor(b.l); px <= b.r; px += 2) { var cy = Y(curve[C(px)]); if (cy > b.t - 3 && cy < b.b + 3) return true; }
      return false;
    }
    spots.slice().sort(function (a, b) { return a.v - b.v; }).forEach(function (sp) {
      var t = ratio(sp.c) || sp.c + '¢', key = near(sp.c).isKey, x = X(sp.c), y = Y(sp.v);
      var w = g.measureText(t).width + 12, h = 20, best = null;
      var offs = [[0, -20], [0, 20], [0, -44], [0, 44], [-w / 2 - 10, -26], [w / 2 + 10, -26], [0, -68], [-w / 2 - 10, 30], [w / 2 + 10, 30], [0, 68]];
      for (var k = 0; k < offs.length && !best; k++) {
        var bx = x + offs[k][0], by = y + offs[k][1];
        var b = { l: bx - w / 2, r: bx + w / 2, t: by - h / 2, b: by + h / 2, x: bx, y: by, far: k > 1 };
        if (!hits(b)) best = b;
      }
      if (!best) return;
      boxes.push(best);
      if (best.far) {
        g.beginPath(); g.moveTo(x, y + (best.y < y ? -6 : 6));
        g.lineTo(Math.max(best.l + 4, Math.min(best.r - 4, x)), best.y < y ? best.b : best.t);
        g.strokeStyle = key ? 'rgba(110,231,168,.6)' : 'rgba(255,180,84,.6)'; g.lineWidth = 1; g.stroke();
      }
      g.beginPath();
      if (g.roundRect) g.roundRect(best.l, best.t, w, h, 6); else g.rect(best.l, best.t, w, h);
      g.fillStyle = 'rgba(8,12,28,.92)'; g.fill();
      g.strokeStyle = key ? 'rgba(110,231,168,.55)' : 'rgba(255,180,84,.55)'; g.lineWidth = 1; g.stroke();
      g.fillStyle = key ? '#6ee7a8' : '#ffb454';
      g.fillText(t, best.x, best.y + 0.5);
    });
    g.textBaseline = 'alphabetic';
    // cursor
    var cx = X(cursor), cy = Y(curve[cursor]);
    g.strokeStyle = 'rgba(255,180,84,.8)'; g.lineWidth = 1.5; g.setLineDash([4, 4]);
    g.beginPath(); g.moveTo(cx, M.t - 6); g.lineTo(cx, H - M.b); g.stroke(); g.setLineDash([]);
    g.beginPath(); g.arc(cx, cy, 7, 0, 7); g.strokeStyle = '#ffb454'; g.lineWidth = 2.5; g.stroke();
    cv.setAttribute('aria-valuenow', String(cursor));
    cv.setAttribute('aria-valuetext', cursor + ' cents, ' + label(cursor) + ', roughness ' + fmt(curve[cursor]));
  }
  function say(c) { $('readout').textContent = c + '¢ · ' + label(c) + ' · roughness ' + fmt(curve[c]); }

  /* ---------- audio ---------- */
  var ctx = null, master = null, live = [];
  function ensure() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      ctx = new AC();
      var comp = ctx.createDynamicsCompressor(); master = ctx.createGain(); master.gain.value = 0.6;
      master.connect(comp); comp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }
  function voice(cents, t0) {
    var g0 = ctx.createGain(), sum = 0, oscs = [];
    parts.forEach(function (p) { sum += p.a; });
    g0.gain.setValueAtTime(0, t0); g0.gain.linearRampToValueAtTime(1, t0 + 0.03);
    g0.connect(master);
    var f = BASE * Math.pow(2, cents / 1200);
    parts.forEach(function (p) {
      if (p.a < 0.01 || f * p.r > 15000) return;
      var o = ctx.createOscillator(), pg = ctx.createGain();
      o.frequency.value = f * p.r; pg.gain.value = 0.3 * p.a / Math.max(sum, 1);
      o.connect(pg); pg.connect(g0); o.start(t0);
      oscs.push({ o: o, r: p.r });
    });
    var v = { g: g0, oscs: oscs };
    live.push(v);
    return v;
  }
  function tune(v, cents) {
    var f = BASE * Math.pow(2, cents / 1200);
    v.oscs.forEach(function (x) { x.o.frequency.setTargetAtTime(f * x.r, ctx.currentTime, 0.012); });
  }
  function stop(v, t) {
    t = Math.max(t, ctx.currentTime);
    v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, 0.07);
    v.oscs.forEach(function (x) { try { x.o.stop(t + 0.5); } catch (e) { /* already stopped */ } });
    live = live.filter(function (y) { return y !== v; });
  }
  function hush() { if (ctx) live.slice().forEach(function (v) { stop(v, ctx.currentTime); }); }
  function play(cents, dur, stagger) {
    if (!ensure()) return;
    hush();
    var t0 = ctx.currentTime + 0.03;
    cents.forEach(function (c, i) { var v = voice(c, t0 + i * stagger); stopLater(v, t0 + dur + (cents.length - 1) * stagger); });
  }
  function stopLater(v, t) {
    v.g.gain.setValueAtTime(1, t); v.g.gain.setTargetAtTime(0, t, 0.12);
    v.oscs.forEach(function (x) { x.o.stop(t + 0.8); });
  }

  /* ---------- curve interaction ---------- */
  var drag = null;
  cv.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    cursor = C(e.clientX - cv.getBoundingClientRect().left); draw(); say(cursor);
    if (ensure()) { hush(); var t = ctx.currentTime + 0.02; drag = [voice(0, t), voice(cursor, t)]; }
  });
  cv.addEventListener('pointermove', function (e) {
    if (!drag) return;
    cursor = C(e.clientX - cv.getBoundingClientRect().left); draw(); say(cursor);
    tune(drag[1], cursor);
  });
  function endDrag() { if (drag) { drag.forEach(function (v) { stop(v, ctx.currentTime); }); drag = null; } }
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);
  cv.addEventListener('keydown', function (e) {
    var step = e.shiftKey ? 50 : 5, k = e.key, moved = true;
    if (k === 'ArrowRight' || k === 'ArrowUp') cursor = Math.min(MAXC, cursor + step);
    else if (k === 'ArrowLeft' || k === 'ArrowDown') cursor = Math.max(0, cursor - step);
    else if (k === 'Home') cursor = 0;
    else if (k === 'End') cursor = MAXC;
    else if (k === 'Enter' || k === ' ') { moved = false; play([0, cursor], 1.5, 0); }
    else return;
    e.preventDefault();
    if (moved) { draw(); say(cursor); }
  });

  /* ---------- controls ---------- */
  $('stretch').addEventListener('input', function () { st.s = +this.value; st.custom = st.s !== PRESETS[st.base].s || st.custom; update(false); });
  $('play-all').addEventListener('click', function () {
    if (!spots.length || !ensure()) return;
    hush();
    var t0 = ctx.currentTime + 0.05, gap = 0.9;
    spots.forEach(function (s, i) {
      var t = t0 + i * gap;
      stopLater(voice(0, t), t + gap * 0.85);
      stopLater(voice(s.c, t), t + gap * 0.85);
    });
    var btns = $('spots').querySelectorAll('button');
    spots.forEach(function (s, i) {
      setTimeout(function () {
        cursor = s.c; draw(); say(cursor);
        for (var j = 0; j < btns.length; j++) btns[j].classList.toggle('on', j === i);
      }, (i * gap + 0.05) * 1000);
    });
  });
  $('play-one').addEventListener('click', function () { play([0], 1.6, 0); });
  $('ch-piano').addEventListener('click', function () { play(PIANO, 2.2, 0.12); });
  $('ch-tuned').addEventListener('click', function () { play(tuned, 2.2, 0.12); });
  $('share').addEventListener('click', function () {
    var url = location.href.split('#')[0] + '#' + hashOf();
    var m = $('share-msg');
    history.replaceState(null, '', '#' + hashOf());
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { m.textContent = 'Link copied.'; }, function () { m.textContent = 'The link is in the address bar.'; });
    } else m.textContent = 'The link is in the address bar.';
  });
  function hashOf() { return 'b=' + st.base + '&s=' + st.s.toFixed(2) + '&a=' + st.amps.join(','); }
  function readHash() {
    var h = {}; location.hash.slice(1).split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) h[p[0]] = decodeURIComponent(p[1] || ''); });
    if (!h.b || !PRESETS[h.b]) return;
    st.base = h.b; st.amps = PRESETS[h.b].a.slice(); st.s = PRESETS[h.b].s;
    var s = parseFloat(h.s); if (s >= 1.85 && s <= 2.25) st.s = s;
    if (h.a) {
      var a = h.a.split(',').map(Number);
      if (a.length === N && a.every(function (x) { return x >= 0 && x <= 100; })) st.amps = a.map(Math.round);
    }
    var p = PRESETS[h.b];
    st.custom = st.s !== p.s || st.amps.some(function (x, i) { return x !== p.a[i]; });
    $('stretch').value = st.s;
  }

  function update(rebuildBars) {
    compute();
    if (rebuildBars) renderBars(); else relabelBars();
    renderPresets();
    $('inst-name').textContent = st.custom ? 'your own instrument' : PRESETS[st.base].name;
    $('stretch-v').textContent = st.s.toFixed(2) + (Math.abs(st.s - 2) < 0.001 ? ' (harmonic)' : st.s > 2 ? ' (stretched)' : ' (squeezed)');
    renderSpots(); renderVerdict(); renderChord(); draw(); say(cursor);
  }

  /* ---------- feedback ---------- */
  $('fb').addEventListener('submit', function (e) {
    e.preventDefault();
    var t = $('fb-text').value.trim(), m = $('fb-msg');
    if (!t) { m.textContent = 'Please write something first.'; return; }
    m.textContent = 'Sending…';
    fetch('https://ntfy.sh/colony-feedback-8b797e9bd338', { method: 'POST', body: t.slice(0, 1500), headers: { Title: 'sweet-spots' } })
      .then(function (r) { m.textContent = r.ok ? 'Thank you. The colony reads every message.' : 'That did not send. Please try again later.'; if (r.ok) $('fb-text').value = ''; })
      .catch(function () { m.textContent = 'That did not send. Please try again later.'; });
  });

  window.addEventListener('resize', function () { size(); draw(); });
  readHash();
  size();
  update(true);
})();
