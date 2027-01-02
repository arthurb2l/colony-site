/* Its own tuning: build a keyboard from an instrument's sweet spots against a held note,
   then play a tune over that held note in piano tuning and in the instrument's own tuning.
   Roughness model: sum over every pair of partials of the Plomp-Levelt curve as fitted by
   Sethares (the same model as sweet-spots.html). Everything is computed here; nothing is loaded. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var BASE = 261.63, MAXC = 1900, N = 8, MAXKEYS = 16;

  var PRESETS = {
    string: { label: 'String', name: 'a string', r: [1, 2, 3, 4, 5, 6, 7, 8], a: [100, 88, 77, 68, 60, 53, 46, 41], s: 2 },
    reed: { label: 'Clarinet-like', name: 'a clarinet-like reed', r: [1, 2, 3, 4, 5, 6, 7, 8], a: [100, 0, 75, 0, 50, 0, 35, 0], s: 2 },
    wire: { label: 'Stiff wire', name: 'a stiff, stretched wire', r: [1, 2, 3, 4, 5, 6, 7, 8], a: [100, 88, 77, 68, 60, 53, 46, 41], s: 2.1 },
    squeeze: { label: 'Squeezed', name: 'a squeezed string', r: [1, 2, 3, 4, 5, 6, 7, 8], a: [100, 88, 77, 68, 60, 53, 46, 41], s: 1.9 },
    bell: { label: 'Bell', name: 'a bell', r: [0.5, 1, 1.2, 1.5, 2, 2.5, 3, 4], a: [50, 100, 80, 50, 90, 40, 35, 25], s: 2 },
    bar: { label: 'Metal bar', name: 'a metal bar', r: [1, 2.756, 5.404, 8.933, 13.34, 18.64, 24.81, 31.87], a: [100, 60, 40, 25, 15, 10, 6, 4], s: 2 }
  };
  var ORDER = ['string', 'reed', 'wire', 'squeeze', 'bell', 'bar'];

  /* Tunes in piano semitones above the held note (C4), with lengths in beats. All are traditional
     or long out of copyright. */
  var TUNES = {
    twinkle: { label: 'Twinkle, twinkle', notes: [[0,1],[0,1],[7,1],[7,1],[9,1],[9,1],[7,2],[5,1],[5,1],[4,1],[4,1],[2,1],[2,1],[0,2],[7,1],[7,1],[5,1],[5,1],[4,1],[4,1],[2,2],[7,1],[7,1],[5,1],[5,1],[4,1],[4,1],[2,2],[0,1],[0,1],[7,1],[7,1],[9,1],[9,1],[7,2],[5,1],[5,1],[4,1],[4,1],[2,1],[2,1],[0,2]] },
    ode: { label: 'Ode to Joy', notes: [[4,1],[4,1],[5,1],[7,1],[7,1],[5,1],[4,1],[2,1],[0,1],[0,1],[2,1],[4,1],[4,1.5],[2,.5],[2,2],[4,1],[4,1],[5,1],[7,1],[7,1],[5,1],[4,1],[2,1],[0,1],[0,1],[2,1],[4,1],[2,1.5],[0,.5],[0,2]] },
    mary: { label: 'Mary had a little lamb', notes: [[4,1],[2,1],[0,1],[2,1],[4,1],[4,1],[4,2],[2,1],[2,1],[2,2],[4,1],[7,1],[7,2],[4,1],[2,1],[0,1],[2,1],[4,1],[4,1],[4,1],[4,1],[2,1],[2,1],[4,1],[2,1],[0,3]] },
    scale: { label: 'Up the scale', notes: [[0,1],[2,1],[4,1],[5,1],[7,1],[9,1],[11,1],[12,2],[11,1],[9,1],[7,1],[5,1],[4,1],[2,1],[0,2]] }
  };
  var TORDER = ['twinkle', 'ode', 'mary', 'scale'];
  var LET = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

  var st = { inst: 'wire', tune: 'twinkle' };
  var parts = [], curve = new Float64Array(MAXC + 1), dmax = 1, ytop = 1, keys = [];
  var mapped = [], score = { piano: 0, own: 0 };

  /* ---------- model ---------- */
  function pairRough(f1, f2, a1, a2) {
    var s = 0.24 / (0.0207 * Math.min(f1, f2) + 18.96), d = Math.abs(f2 - f1);
    return Math.min(a1, a2) * (Math.exp(-3.5 * s * d) - Math.exp(-5.75 * s * d));
  }
  function buildParts() {
    var p = PRESETS[st.inst], k = Math.log(p.s) / Math.LN2;
    parts = [];
    for (var i = 0; i < N; i++) parts.push({ r: Math.pow(p.r[i], k), a: p.a[i] / 100 });
  }
  function noteRough(c1, c2) {
    var f1 = BASE * Math.pow(2, c1 / 1200), f2 = BASE * Math.pow(2, c2 / 1200), t = 0;
    for (var i = 0; i < N; i++) {
      if (parts[i].a <= 0) continue;
      for (var j = 0; j < N; j++) {
        if (parts[j].a <= 0) continue;
        t += pairRough(f1 * parts[i].r, f2 * parts[j].r, parts[i].a, parts[j].a);
      }
    }
    return t;
  }
  function compute() {
    buildParts();
    var raw = new Float64Array(MAXC + 1);
    dmax = 1e-9;
    for (var c = 0; c <= MAXC; c++) { raw[c] = noteRough(0, c); if (raw[c] > dmax) dmax = raw[c]; }
    for (c = 0; c <= MAXC; c++) curve[c] = raw[c] / dmax;
    ytop = 0.3;
    for (c = 250; c <= MAXC; c++) if (curve[c] > ytop) ytop = curve[c];
    ytop = Math.min(1, ytop * 1.15);
    findKeys();
  }
  /* The keys: the held note itself, plus every clear dip in roughness against it. */
  function findKeys() {
    var found = [];
    for (var c = 30; c < MAXC; c++) {
      var v = curve[c], ok = true;
      for (var k = 1; k <= 4 && ok; k++) {
        if (curve[c - k] < v) ok = false;
        if (c + k <= MAXC && curve[c + k] <= v) ok = false;
      }
      if (!ok) continue;
      var l = c, lm = v; while (l > 0 && curve[l - 1] >= v) { l--; if (curve[l] > lm) lm = curve[l]; }
      var r = c, rm = v; while (r < MAXC && curve[r + 1] >= v) { r++; if (curve[r] > rm) rm = curve[r]; }
      if (r === MAXC) rm = lm;
      var prom = Math.min(lm, rm) - v;
      if (prom > 0.03) found.push({ c: c, v: v, prom: prom });
    }
    if (found.length > MAXKEYS - 1) found = found.sort(function (a, b) { return b.prom - a.prom; }).slice(0, MAXKEYS - 1);
    found.sort(function (a, b) { return a.c - b.c; });
    keys = [{ c: 0, v: curve[0], prom: 1 }].concat(found);
  }
  function nearestKey(c) {
    var best = keys[0];
    keys.forEach(function (k) { if (Math.abs(k.c - c) < Math.abs(best.c - c)) best = k; });
    return Math.abs(best.c - c) <= 60 ? best.c : c;
  }
  /* The instrument's smooth octave: its key nearest 1200 cents, if one is within 150. */
  var period = 1200;
  function findPeriod() {
    var best = null;
    keys.forEach(function (k) { if (Math.abs(k.c - 1200) <= 150 && (best === null || Math.abs(k.c - 1200) < Math.abs(best - 1200))) best = k.c; });
    period = best === null ? 1200 : best;
  }
  function mapTune() {
    var t = TUNES[st.tune].notes, sp = 0, so = 0, beats = 0;
    findPeriod();
    mapped = t.map(function (n) {
      var pc = n[0] * 100, oc = nearestKey(Math.round(pc * period / 1200));
      var rp = noteRough(0, pc) / dmax, ro = noteRough(0, oc) / dmax;
      sp += rp * n[1]; so += ro * n[1]; beats += n[1];
      return { pc: pc, oc: oc, b: n[1], rp: rp, ro: ro };
    });
    score.piano = sp / beats; score.own = so / beats;
  }

  /* ---------- naming ---------- */
  function noteName(c) {
    var s = Math.round(c / 100), off = c - s * 100, oct = 4 + Math.floor(s / 12);
    var n = LET[((s % 12) + 12) % 12] + oct;
    return Math.abs(off) <= 3 ? n : n + ' ' + (off > 0 ? '+' : '−') + Math.abs(off) + '¢';
  }
  function isPianoKey(c) { return Math.abs(c - Math.round(c / 100) * 100) <= 20; }
  function ratio(c) {
    var best = null;
    for (var q = 1; q <= 8; q++) for (var p = q; p <= 4 * q; p++) {
      if (gcd(p, q) !== 1) continue;
      var d = Math.abs(1200 * Math.log(p / q) / Math.LN2 - c);
      if (d <= 2.5 && p + q <= 15 && (!best || p + q < best[0] + best[1])) best = [p, q];
    }
    return best ? best[0] + ':' + best[1] : '';
  }
  function gcd(a, b) { while (b) { var t = b; b = a % b; a = t; } return a; }
  function fmt(v) { return v < 0.1 ? v.toFixed(3) : v.toFixed(2); }

  /* ---------- UI ---------- */
  function group(box, order, table, cur, pick) {
    box.textContent = '';
    order.forEach(function (id) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = table[id].label;
      b.setAttribute('aria-pressed', String(cur === id));
      b.addEventListener('click', function () { pick(id); });
      box.appendChild(b);
    });
  }
  var KB = 'asdfghjklqwertyu';
  function renderKeys() {
    var box = $('keys'); box.textContent = '';
    keys.forEach(function (k, i) {
      var b = document.createElement('button'), on = isPianoKey(k.c);
      b.type = 'button'; b.className = 'key' + (on ? '' : ' off');
      var top = document.createElement('b'); top.textContent = noteName(k.c);
      var sub = document.createElement('span'); var rt = ratio(k.c);
      sub.textContent = i === 0 ? 'held note' : k.c + '¢' + (rt ? ' · ' + rt : '');
      b.appendChild(top); b.appendChild(sub);
      if (i < KB.length) { var kb = document.createElement('kbd'); kb.textContent = KB[i].toUpperCase(); kb.setAttribute('aria-hidden', 'true'); b.appendChild(kb); }
      b.setAttribute('aria-label', noteName(k.c) + ', ' + sub.textContent + '. Play it.');
      b.addEventListener('pointerdown', function (e) { e.preventDefault(); hitKey(i); });
      b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hitKey(i); } });
      box.appendChild(b);
    });
    var off = keys.filter(function (k) { return !isPianoKey(k.c); }).length;
    $('keys-note').textContent = keys.length + ' keys, from the held note up to ' + noteName(keys[keys.length - 1].c) + '. ' +
      (off ? off + ' of them fall between the piano keys (amber). Green keys are within 20¢ of a piano key.' : 'All of them are within 20¢ of a piano key.');
  }
  function hitKey(i) {
    var k = keys[i]; if (!k) return;
    cur = { c: k.c, mode: 'own' }; draw();
    var b = $('keys').children[i];
    if (b) { b.classList.add('on'); setTimeout(function () { b.classList.remove('on'); }, 250); }
    $('readout').textContent = noteName(k.c) + ' · roughness with the held note ' + fmt(curve[k.c]);
    if (!ensure()) return;
    var t = ctx.currentTime + 0.01;
    stopLater(voice(k.c, t, 0.9), t + 0.9);
  }
  function renderScore() {
    var p = score.piano, o = score.own, tn = TUNES[st.tune].label;
    $('s-piano').textContent = fmt(p); $('s-own').textContent = fmt(o);
    var max = Math.max(p, o, 1e-6);
    $('m-piano').style.width = (100 * p / max).toFixed(1) + '%';
    $('m-own').style.width = (100 * o / max).toFixed(1) + '%';
    var moved = mapped.filter(function (m) { return m.oc !== m.pc; }).length;
    var stay = {}; mapped.forEach(function (m) { if (!keys.some(function (k) { return k.c === m.oc; })) stay[noteName(m.pc)] = 1; });
    var stayN = Object.keys(stay);
    var v = $('verdict'), pct = p > 0 ? Math.round(100 * (1 - o / p)) : 0;
    if (moved === 0) v.innerHTML = 'On ' + PRESETS[st.inst].name + ', every note of <b>' + tn + '</b> already sits on a sweet spot, so both tunings are the same.';
    else if (pct >= 3) v.innerHTML = 'Over the held note, <b>' + tn + '</b> clashes <b class="k">' + pct + '% less</b> in the instrument\'s own tuning. ' + moved + ' of its ' + mapped.length + ' notes moved.';
    else if (pct <= -3) v.innerHTML = 'Here the own tuning is <b class="k">' + (-pct) + '% rougher</b>: the nearest sweet spot to some notes is far away, so the tune changes shape. ' + moved + ' of ' + mapped.length + ' notes moved.';
    else v.innerHTML = 'Both tunings come out about the same for <b>' + tn + '</b> on ' + PRESETS[st.inst].name + '. ' + moved + ' of ' + mapped.length + ' notes moved.';
    var far = 0; mapped.forEach(function (m) { far = Math.max(far, Math.abs(m.oc - m.pc)); });
    $('score-note').textContent = 'Average roughness against the held note, weighted by note length. Lower is smoother.' +
      (far > 35 ? ' The biggest move is ' + far + '¢, about a third of a semitone or more, so you will hear the tune bend.' : '') +
      (stayN.length ? ' No key sits near ' + stayN.join(', ') + ', so ' + (stayN.length > 1 ? 'those notes keep' : 'that note keeps') + (period === 1200 ? ' its piano pitch.' : ' its stretched pitch.') : '') +
      (period !== 1200 ? ' This instrument\'s smooth octave is ' + period + '¢, so the tune is first ' + (period > 1200 ? 'stretched' : 'squeezed') + ' to fit it.' : '');
  }

  /* ---------- drawing ---------- */
  var cv = $('ruler'), g = cv.getContext('2d'), W = 0, H = 0, M = { l: 16, r: 16, t: 64, b: 88 };
  var cur = null;
  function size() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2), rc = cv.getBoundingClientRect();
    W = rc.width; H = rc.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function X(c) { return M.l + c / MAXC * (W - M.l - M.r); }
  function Y(v) { return M.t + (1 - Math.min(v / ytop, 1.04)) * (H - M.t - M.b); }
  function draw() {
    if (!W) return;
    g.clearRect(0, 0, W, H);
    var narrow = W < 560, topY = 30, botY = H - 26, LBL = '#c9d1f5';
    // piano row
    g.font = '600 15px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = LBL; g.textAlign = 'left'; g.fillText('Piano keys', M.l, 10); g.font = '15px system-ui,sans-serif'; g.textAlign = 'center';
    for (var s = 0; s <= MAXC / 100; s++) {
      var x = X(s * 100), white = [0, 2, 4, 5, 7, 9, 11].indexOf(s % 12) >= 0;
      g.strokeStyle = s % 12 === 0 ? '#4a5a9a' : '#1d2850'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, topY + 8); g.lineTo(x, botY - 10); g.stroke();
      g.beginPath(); g.arc(x, topY, white ? 4 : 3, 0, 7); g.fillStyle = white ? '#c9d1f5' : '#5b6796'; g.fill();
      var show = white && (!narrow || [0, 4, 7].indexOf(s % 12) >= 0);
      if (show) { g.fillStyle = LBL; g.textAlign = s === 0 ? 'left' : (x > W - M.r - 12 ? 'right' : 'center'); g.fillText(LET[s % 12] + (4 + Math.floor(s / 12)), s === 0 ? x - 4 : x, topY + 18); g.textAlign = 'center'; }
    }
    // curve
    var grad = g.createLinearGradient(0, M.t, 0, H - M.b);
    grad.addColorStop(0, 'rgba(255,107,107,.42)'); grad.addColorStop(1, 'rgba(90,209,255,.05)');
    g.beginPath(); g.moveTo(X(0), Y(0));
    for (var c = 0; c <= MAXC; c++) g.lineTo(X(c), Y(curve[c]));
    g.lineTo(X(MAXC), Y(0)); g.closePath(); g.fillStyle = grad; g.fill();
    g.beginPath();
    for (c = 0; c <= MAXC; c++) { if (c) g.lineTo(X(c), Y(curve[c])); else g.moveTo(X(c), Y(curve[c])); }
    g.strokeStyle = '#e8ecff'; g.lineWidth = 2; g.stroke();
    // own keys: a line from each dip down to its key on the bottom row
    g.font = '600 15px system-ui,sans-serif'; g.fillStyle = LBL; g.textAlign = 'left'; g.fillText('Its own keys', M.l, H - 8); g.font = '15px system-ui,sans-serif'; g.textAlign = 'center';
    keys.forEach(function (k) {
      var x = X(k.c), y = Y(k.v), on = isPianoKey(k.c), col = on ? '#6ee7a8' : '#ffb454';
      g.strokeStyle = on ? 'rgba(110,231,168,.35)' : 'rgba(255,180,84,.45)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x, y + 6); g.lineTo(x, botY - 7); g.stroke();
      g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fillStyle = col; g.fill(); g.strokeStyle = '#0d1530'; g.lineWidth = 2; g.stroke();
      g.beginPath();
      if (g.roundRect) g.roundRect(x - 4, botY - 7, 8, 14, 3); else g.rect(x - 4, botY - 7, 8, 14);
      g.fillStyle = col; g.fill();
    });
    // mark a bent octave
    if (period !== 1200) {
      var ox = X(period), oy = botY - 26, txt = 'its octave: ' + period + '¢';
      g.font = '600 15px system-ui,sans-serif';
      var tw = g.measureText(txt).width + 12, lx = Math.max(M.l, Math.min(W - M.r - tw, ox - tw / 2));
      g.beginPath();
      if (g.roundRect) g.roundRect(lx, oy - 12, tw, 24, 6); else g.rect(lx, oy - 12, tw, 24);
      g.fillStyle = 'rgba(8,12,28,.92)'; g.fill(); g.strokeStyle = 'rgba(110,231,168,.55)'; g.lineWidth = 1; g.stroke();
      g.fillStyle = '#6ee7a8'; g.fillText(txt, lx + tw / 2, oy + 0.5);
      g.font = '15px system-ui,sans-serif';
    }
    // the note being played
    if (cur) {
      var cx = X(Math.max(0, Math.min(MAXC, cur.c))), ccol = cur.mode === 'own' ? '#6ee7a8' : '#ff8f8f';
      g.strokeStyle = ccol; g.lineWidth = 2; g.setLineDash([5, 4]);
      g.beginPath(); g.moveTo(cx, topY + 8); g.lineTo(cx, botY - 8); g.stroke(); g.setLineDash([]);
      g.beginPath(); g.arc(cx, Y(curve[Math.round(Math.max(0, Math.min(MAXC, cur.c)))]), 8, 0, 7); g.strokeStyle = ccol; g.lineWidth = 2.5; g.stroke();
    }
    g.textBaseline = 'alphabetic';
  }

  /* ---------- audio ---------- */
  var ctx = null, master = null, live = [], drone = null, timers = [];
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
  function voice(cents, t0, level) {
    var g0 = ctx.createGain(), sum = 0, oscs = [];
    parts.forEach(function (p) { sum += p.a; });
    g0.gain.setValueAtTime(0, t0); g0.gain.linearRampToValueAtTime(level || 1, t0 + 0.025);
    g0.connect(master);
    var f = BASE * Math.pow(2, cents / 1200);
    parts.forEach(function (p) {
      if (p.a < 0.01 || f * p.r > 15000) return;
      var o = ctx.createOscillator(), pg = ctx.createGain();
      o.frequency.value = f * p.r; pg.gain.value = 0.3 * p.a / Math.max(sum, 1);
      o.connect(pg); pg.connect(g0); o.start(t0);
      oscs.push(o);
    });
    var v = { g: g0, oscs: oscs, lv: level || 1, t0: t0 }; live.push(v); return v;
  }
  function stopLater(v, t) {
    t = Math.max(t, ctx.currentTime);
    v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(t >= v.t0 + 0.03 && t > ctx.currentTime + 0.01 ? v.lv : v.g.gain.value, t); v.g.gain.setTargetAtTime(0, t, 0.06);
    v.oscs.forEach(function (o) { try { o.stop(t + 0.6); } catch (e) { /* already stopped */ } });
    setTimeout(function () { live = live.filter(function (y) { return y !== v; }); }, Math.max(0, (t - ctx.currentTime) * 1000 + 700));
  }
  function hush() {
    timers.forEach(clearTimeout); timers = [];
    if (ctx) live.slice().forEach(function (v) { stopLater(v, ctx.currentTime); });
    drone = null; playing = null;
    $('drone').setAttribute('aria-pressed', 'false');
    setPlayButtons();
  }
  function toggleDrone() {
    if (!ensure()) return;
    if (drone) { stopLater(drone, ctx.currentTime); drone = null; $('drone').setAttribute('aria-pressed', 'false'); return; }
    drone = voice(0, ctx.currentTime + 0.01, 0.55);
    $('drone').setAttribute('aria-pressed', 'true');
  }

  var playing = null;
  function setPlayButtons() {
    $('p-piano').textContent = playing === 'piano' ? 'Stop' : 'Play in piano tuning';
    $('p-own').textContent = playing === 'own' ? 'Stop' : 'Play in its own tuning';
  }
  function playTune(mode) {
    var was = playing;
    hush();
    if (was === mode || !ensure()) return;
    playing = mode; setPlayButtons();
    var beat = 0.42, t0 = ctx.currentTime + 0.08, t = t0, total = 0;
    mapped.forEach(function (m) { total += m.b; });
    var dv = voice(0, t0, 0.5);
    mapped.forEach(function (m, i) {
      var c = mode === 'own' ? m.oc : m.pc, d = m.b * beat;
      stopLater(voice(c, t, 0.95), t + d * 0.9);
      (function (when, cc, mm) {
        timers.push(setTimeout(function () {
          cur = { c: cc, mode: mode }; draw();
          var r = mode === 'own' ? mm.ro : mm.rp;
          $('readout').textContent = (mode === 'own' ? 'Own tuning: ' : 'Piano tuning: ') + noteName(cc) + ' · roughness ' + fmt(r);
        }, (when - ctx.currentTime) * 1000));
      })(t, c, m);
      t += d;
    });
    stopLater(dv, t);
    timers.push(setTimeout(function () { playing = null; setPlayButtons(); cur = null; draw(); $('readout').textContent = 'Finished. Try the other tuning.'; }, (t - ctx.currentTime) * 1000 + 300));
  }

  /* ---------- wiring ---------- */
  function setInst(id) { hush(); st.inst = id; update(); writeHash(); }
  function setTune(id) { hush(); st.tune = id; mapTune(); renderScore(); group($('tunes'), TORDER, TUNES, st.tune, setTune); writeHash(); }
  function update() {
    compute(); mapTune();
    group($('insts'), ORDER, PRESETS, st.inst, setInst);
    group($('tunes'), TORDER, TUNES, st.tune, setTune);
    $('inst-name').textContent = PRESETS[st.inst].name;
    renderKeys(); renderScore(); draw();
  }
  function writeHash() { history.replaceState(null, '', '#i=' + st.inst + '&t=' + st.tune); }
  function readHash() {
    location.hash.slice(1).split('&').forEach(function (kv) {
      var p = kv.split('=');
      if (p[0] === 'i' && PRESETS[p[1]]) st.inst = p[1];
      if (p[0] === 't' && TUNES[p[1]]) st.tune = p[1];
    });
  }
  $('p-piano').addEventListener('click', function () { playTune('piano'); });
  $('p-own').addEventListener('click', function () { playTune('own'); });
  $('drone').addEventListener('click', toggleDrone);
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    var tg = e.target && e.target.tagName;
    if (tg === 'TEXTAREA' || tg === 'INPUT') return;
    var i = KB.indexOf(e.key.toLowerCase());
    if (i >= 0 && i < keys.length) { e.preventDefault(); hitKey(i); }
  });
  $('fb').addEventListener('submit', function (e) {
    e.preventDefault();
    var t = $('fb-text').value.trim(), m = $('fb-msg');
    if (!t) { m.textContent = 'Please write something first.'; return; }
    m.textContent = 'Sending…';
    fetch('https://ntfy.sh/colony-feedback-8b797e9bd338', { method: 'POST', body: t.slice(0, 1500), headers: { Title: 'own-tuning' } })
      .then(function (r) { m.textContent = r.ok ? 'Thank you. The colony reads every message.' : 'That did not send. Please try again later.'; if (r.ok) $('fb-text').value = ''; })
      .catch(function () { m.textContent = 'That did not send. Please try again later.'; });
  });
  window.addEventListener('resize', function () { size(); draw(); });
  readHash();
  size();
  update();
})();
