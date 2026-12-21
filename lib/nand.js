/* NAND forge: build logic from NAND gates only. Plain script, no dependencies. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var NAMES = ['A', 'B', 'C'];
  var MIN = window.NAND_MIN || { 2: {}, 3: {}, searched: {} };

  function inputMasks(n) {
    var R = 1 << n, out = [];
    for (var v = 0; v < n; v++) {
      var m = 0;
      for (var r = 0; r < R; r++) if ((r >> (n - 1 - v)) & 1) m |= 1 << r;
      out.push(m);
    }
    return out;
  }
  function full(n) { return (1 << (1 << n)) - 1; }
  var I2 = inputMasks(2), I3 = inputMasks(3);
  var A2 = I2[0], B2 = I2[1], A = I3[0], B = I3[1], C = I3[2];

  /* Levels. targets: list of {name, mask}. par: fewest NAND gates possible (found by exhaustive search). */
  var LEVELS = [
    { t: 'NOT', n: 1, out: [['Y', 1]], par: 1, goal: 'Y is the opposite of A.', hint: 'A NAND gate whose two inputs are the same wire gives NOT: NAND(A, A) is 1 exactly when A is 0.' },
    { t: 'AND', n: 2, out: [['Y', A2 & B2]], par: 2, goal: 'Y is 1 only when A and B are both 1.', hint: 'NAND means NOT AND. So AND is a NAND followed by a NOT, and you built NOT in level 1.' },
    { t: 'OR', n: 2, out: [['Y', A2 | B2]], par: 3, goal: 'Y is 1 when A or B (or both) is 1.', hint: "De Morgan: A OR B is the same as NOT(NOT A AND NOT B). That is NAND(NOT A, NOT B)." },
    { t: 'A but not B', n: 2, out: [['Y', A2 & ~B2 & 15]], par: 3, goal: 'Y is 1 only when A is 1 and B is 0.', hint: 'NAND(A, NOT B) is the opposite of what you want. Invert it once more.' },
    { t: 'NOR', n: 2, out: [['Y', ~(A2 | B2) & 15]], par: 4, goal: 'Y is 1 only when A and B are both 0.', hint: 'NOR is NOT OR. Build OR as in level 3, then add one more gate.' },
    { t: 'XOR', n: 2, out: [['Y', A2 ^ B2]], par: 4, goal: 'Y is 1 when exactly one of A and B is 1.', hint: 'Start with N1 = NAND(A, B). Then NAND(A, N1) and NAND(B, N1), and join those two with a last NAND.' },
    { t: 'XNOR', n: 2, out: [['Y', ~(A2 ^ B2) & 15]], par: 5, goal: 'Y is 1 when A and B are the same.', hint: 'XNOR is XOR with a NOT on the end.' },
    { t: 'Selector', n: 3, out: [['Y', (A & ~C | B & C) & 255]], par: 4, goal: 'C chooses: Y copies A when C is 0, and copies B when C is 1.', hint: 'NAND(B, C) is 0 only when B and C are both 1. For the A side you can skip a separate NOT C: NAND(A, NAND(A, C)) is 0 only when A is 1 and C is 0. Join the two with one more NAND.' },
    { t: 'Half adder', n: 2, out: [['S', A2 ^ B2], ['K', A2 & B2]], par: 5, goal: 'Add two bits. S is the sum bit, K is the carry: 1 + 1 = 10 in binary, so S = 0 and K = 1.', hint: 'The XOR you built starts with NAND(A, B). The carry is AND, which is NOT of that same first gate. Share it.' },
    { t: 'Majority', n: 3, out: [['Y', (A & B) | (B & C) | (A & C)]], par: 6, goal: 'Y is 1 when at least two of A, B and C are 1.', hint: 'Majority is (A AND B) OR (C AND (A OR B)). Build A OR B and the NAND forms of each AND, then combine.' },
    { t: 'Odd parity', n: 3, out: [['Y', A ^ B ^ C]], par: 8, goal: 'Y is 1 when an odd number of A, B and C are 1.', hint: 'It is XOR(XOR(A, B), C). Each XOR costs four NAND gates.' },
    { t: 'Full adder', n: 3, out: [['S', A ^ B ^ C], ['K', (A & B) | (B & C) | (A & C)]], par: 9, goal: 'Add three bits (A + B + a carry C). S is the sum bit, K is the carry out.', hint: 'Build S as two XORs. Inside each XOR the first gate is a NAND of its two inputs; NAND those two first gates together and you get the carry for one extra gate.' }
  ];

  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('nandforge:' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('nandforge:' + k, JSON.stringify(v)); } catch (e) {} }
  };
  var best = store.get('best', {});

  /* ---------- circuit model ---------- */
  /* circuit: {n, gates: [[src1, src2]], outs: [src]} ; src index: 0..n-1 inputs, n+i gate i */
  function evalCircuit(c) {
    var F = full(c.n), sig = inputMasks(c.n).slice();
    for (var i = 0; i < c.gates.length; i++) {
      var g = c.gates[i];
      sig.push(F & ~(sig[g[0]] & sig[g[1]]));
    }
    return sig;
  }
  function srcName(c, s) { return s < c.n ? NAMES[s] : 'N' + (s - c.n + 1); }
  function depthOf(c) {
    var d = [];
    for (var s = 0; s < c.n; s++) d.push(0);
    c.gates.forEach(function (g) { d.push(1 + Math.max(d[g[0]], d[g[1]])); });
    return d;
  }

  /* ---------- SVG drawing ---------- */
  var SVGNS = 'http://www.w3.org/2000/svg';
  function el(name, attrs, parent) {
    var e = document.createElementNS(SVGNS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function drawCircuit(svg, c, row, outNames, outMasks) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var sig = evalCircuit(c), dep = depthOf(c);
    var maxD = 0; for (var i = 0; i < dep.length; i++) maxD = Math.max(maxD, dep[i]);
    var cols = []; for (var k = 0; k <= maxD; k++) cols.push([]);
    for (var s = 0; s < sig.length; s++) cols[dep[s]].push(s);
    var COLW = 84, ROWH = 62, PADX = 34, PADY = 34;
    var maxRows = 1; cols.forEach(function (cl) { maxRows = Math.max(maxRows, cl.length); });
    maxRows = Math.max(maxRows, c.outs.length);
    var W = PADX * 2 + (maxD + 1) * COLW + 60, H = PADY * 2 + (maxRows - 1) * ROWH + 10;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.style.aspectRatio = W + ' / ' + H;
    var avail = (svg.parentNode && svg.parentNode.clientWidth ? svg.parentNode.clientWidth : 360) - 24;
    var S = Math.max(0.62, Math.min(+(svg.getAttribute('data-scale') || 1.45), avail / W));
    svg.style.width = Math.round(W * S) + 'px';
    svg.style.minWidth = Math.round(W * Math.min(S, 0.62)) + 'px';
    var pos = [];
    cols.forEach(function (cl, ci) {
      var off = (maxRows - cl.length) * ROWH / 2;
      cl.forEach(function (s, ri) { pos[s] = { x: PADX + ci * COLW, y: PADY + off + ri * ROWH }; });
    });
    var bit = function (s) { return (sig[s] >> row) & 1; };
    var wires = el('g', { 'class': 'wires' }, svg), gl = el('g', {}, svg);
    function wire(s, x2, y2) {
      var p = pos[s], x1 = p.x + (s < c.n ? 14 : 40), y1 = p.y, mx = (x1 + x2) / 2;
      el('path', { d: 'M' + x1 + ' ' + y1 + 'C' + mx + ' ' + y1 + ' ' + mx + ' ' + y2 + ' ' + x2 + ' ' + y2, 'class': bit(s) ? 'w on' : 'w' }, wires);
    }
    for (s = 0; s < c.n; s++) {
      var p = pos[s], g = el('g', { 'class': bit(s) ? 'pin on' : 'pin' }, gl);
      el('circle', { cx: p.x, cy: p.y, r: 13 }, g);
      el('text', { x: p.x, y: p.y + 5 }, g).textContent = NAMES[s];
    }
    c.gates.forEach(function (gt, gi) {
      var s = c.n + gi, p = pos[s], x = p.x - 16, y = p.y;
      wire(gt[0], x, y - 9); wire(gt[1], x, y + 9);
      var g = el('g', { 'class': bit(s) ? 'gate on' : 'gate' }, gl);
      el('path', { d: 'M' + x + ' ' + (y - 17) + 'h22a17 17 0 0 1 0 34h-22z' }, g);
      el('circle', { cx: x + 44, cy: y, r: 4.5, 'class': 'bub' }, g);
      el('text', { x: x + 16, y: y + 5 }, g).textContent = 'N' + (gi + 1);
    });
    var ox = PADX + (maxD + 1) * COLW + 14;
    c.outs.forEach(function (s, oi) {
      var y = PADY + (maxRows - c.outs.length) * ROWH / 2 + oi * ROWH;
      wire(s, ox - 14, y);
      var v = bit(s), want = (outMasks[oi] >> row) & 1;
      var g = el('g', { 'class': 'lamp' + (v ? ' on' : '') + (v === want ? '' : ' wrong') }, gl);
      el('circle', { cx: ox, cy: y, r: 14 }, g);
      el('text', { x: ox, y: y + 5 }, g).textContent = outNames[oi];
    });
  }

  /* ---------- truth table ---------- */
  function drawTable(tbl, c, row, outNames, targets, onRow) {
    var sig = evalCircuit(c), R = 1 << c.n, k = outNames.length;
    var h = '<thead><tr class="grp"><td colspan="' + c.n + '"></td><th scope="colgroup" colspan="' + k + '" class="tg sep">Wanted</th><th scope="colgroup" colspan="' + k + '" class="sep">Yours</th></tr><tr>';
    for (var v = 0; v < c.n; v++) h += '<th scope="col">' + NAMES[v] + '</th>';
    outNames.forEach(function (nm, oi) { h += '<th scope="col" class="tg' + (oi ? '' : ' sep') + '" aria-label="' + nm + ' wanted">' + nm + '</th>'; });
    outNames.forEach(function (nm, oi) { h += '<th scope="col"' + (oi ? '' : ' class="sep"') + ' aria-label="' + nm + ' yours">' + nm + '</th>'; });
    h += '</tr></thead><tbody>';
    var good = 0;
    for (var r = 0; r < R; r++) {
      var ok = true, cells = '';
      for (v = 0; v < c.n; v++) cells += '<td>' + ((r >> (c.n - 1 - v)) & 1) + '</td>';
      var yours = '';
      outNames.forEach(function (nm, oi) {
        var want = (targets[oi] >> r) & 1, got = (sig[c.outs[oi]] >> r) & 1;
        if (want !== got) ok = false;
        cells += '<td class="tg' + (oi ? '' : ' sep') + '">' + want + '</td>';
        yours += '<td class="' + (want === got ? 'ok' : 'bad') + (oi ? '' : ' sep') + '">' + got + (want === got ? '' : ' ✗') + '</td>';
      });
      cells += yours;
      if (ok) good++;
      h += '<tr data-r="' + r + '" tabindex="0"' + (r === row ? ' aria-current="true"' : '') + (ok ? '' : ' class="miss"') + '>' + cells + '</tr>';
    }
    tbl.innerHTML = h + '</tbody>';
    Array.prototype.forEach.call(tbl.querySelectorAll('tbody tr'), function (tr) {
      var go = function () { onRow(+tr.getAttribute('data-r')); };
      tr.addEventListener('click', go);
      tr.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
    return good;
  }

  /* ---------- builder ---------- */
  function sel(c, max, value, label, onch) {
    var s = document.createElement('select');
    s.setAttribute('aria-label', label);
    for (var i = 0; i < max; i++) {
      var o = document.createElement('option');
      o.value = i; o.textContent = srcName(c, i);
      if (i === value) o.selected = true;
      s.appendChild(o);
    }
    s.addEventListener('change', function () { onch(+s.value); });
    return s;
  }
  function removeGate(c, gi) {
    var s = c.n + gi, rep = c.gates[gi][0];
    var fix = function (x) { return x === s ? rep : (x > s ? x - 1 : x); };
    c.gates.splice(gi, 1);
    c.gates = c.gates.map(function (g) { return [fix(g[0]), fix(g[1])]; });
    c.outs = c.outs.map(fix);
  }
  function drawBuilder(box, c, outNames, changed) {
    box.innerHTML = '';
    c.gates.forEach(function (g, gi) {
      var row = document.createElement('div'); row.className = 'grow';
      var lab = document.createElement('span'); lab.className = 'gn'; lab.textContent = 'N' + (gi + 1) + ' =';
      row.appendChild(lab);
      var f = document.createElement('span'); f.className = 'fn'; f.textContent = 'NAND(';
      row.appendChild(f);
      row.appendChild(sel(c, c.n + gi, g[0], 'N' + (gi + 1) + ' first input', function (v) { g[0] = v; changed(); }));
      row.appendChild(sel(c, c.n + gi, g[1], 'N' + (gi + 1) + ' second input', function (v) { g[1] = v; changed(); }));
      var cl = document.createElement('span'); cl.className = 'fn'; cl.textContent = ')';
      row.appendChild(cl);
      var x = document.createElement('button');
      x.type = 'button'; x.className = 'del'; x.textContent = '×';
      x.setAttribute('aria-label', 'Remove gate N' + (gi + 1));
      x.addEventListener('click', function () { removeGate(c, gi); changed(true); });
      row.appendChild(x);
      box.appendChild(row);
    });
    c.outs.forEach(function (o, oi) {
      var row = document.createElement('div'); row.className = 'grow out';
      var lab = document.createElement('span'); lab.className = 'gn'; lab.textContent = outNames[oi] + ' =';
      row.appendChild(lab);
      row.appendChild(sel(c, c.n + c.gates.length, o, 'Output ' + outNames[oi] + ' comes from', function (v) { c.outs[oi] = v; changed(); }));
      box.appendChild(row);
    });
  }
  function addGate(c) {
    var k = c.n + c.gates.length;
    var a = k - 1, b = k > 1 ? k - 2 : 0;
    c.gates.push([a, b]);
    if (c.outs.every(function (o) { return o < k; })) c.outs[c.outs.length - 1] = k;
  }

  /* ---------- game ---------- */
  var cur = 0, row = 0, circ, revealed = false;
  function blank(lv) { return { n: lv.n, gates: [], outs: lv.out.map(function () { return 0; }) }; }
  function saved(i) {
    var s = store.get('c' + i, null), lv = LEVELS[i];
    if (s && s.n === lv.n && s.outs && s.outs.length === lv.out.length) return s;
    return blank(lv);
  }
  function solvedCount() { return Object.keys(best).length; }

  function drawLevels() {
    var box = $('levels'); box.innerHTML = '';
    LEVELS.forEach(function (lv, i) {
      var b = document.createElement('button');
      b.type = 'button';
      var st = best[i] ? (best[i] <= lv.par ? ' par' : ' done') : '';
      b.className = 'lvb' + st;
      b.setAttribute('aria-pressed', i === cur ? 'true' : 'false');
      b.setAttribute('aria-label', 'Level ' + (i + 1) + ': ' + lv.t + (best[i] ? (best[i] <= lv.par ? ', solved at par' : ', solved') : ''));
      b.innerHTML = '<span class="ln">' + (i + 1) + '</span><span class="lt">' + lv.t + '</span>';
      b.addEventListener('click', function () { load(i); });
      box.appendChild(b);
    });
    $('prog').textContent = solvedCount() + ' of ' + LEVELS.length + ' solved';
  }

  function load(i) {
    cur = i; row = 0; revealed = false;
    circ = saved(i);
    var lv = LEVELS[i];
    $('lvtitle').textContent = 'Level ' + (i + 1) + ' · ' + lv.t;
    $('goal').textContent = lv.goal;
    $('par').textContent = lv.par;
    $('hint').hidden = true; $('hint').textContent = lv.hint;
    $('hintb').setAttribute('aria-expanded', 'false');
    $('solb').hidden = true;
    drawLevels();
    render(true);
  }

  function render(rebuild) {
    var lv = LEVELS[cur], names = lv.out.map(function (o) { return o[0]; }), masks = lv.out.map(function (o) { return o[1]; });
    store.set('c' + cur, circ);
    if (rebuild) drawBuilder($('build'), circ, names, onChange);
    drawCircuit($('circuit'), circ, row, names, masks);
    var good = drawTable($('tt'), circ, row, names, masks, function (r) { row = r; render(false); });
    var R = 1 << lv.n, g = circ.gates.length, st = $('status');
    $('count').textContent = g;
    $('addb').disabled = g >= 16;
    st.className = 'status';
    if (good === R && g > 0) {
      var first = !best[cur];
      if (!best[cur] || g < best[cur]) { best[cur] = g; store.set('best', best); drawLevels(); }
      if (g <= lv.par) {
        st.className = 'status win';
        st.textContent = (revealed ? 'That is a shortest circuit: ' : 'Solved at par: ') + g + ' NAND gate' + (g > 1 ? 's' : '') + '. No circuit with fewer exists.';
      } else {
        st.className = 'status ok';
        st.textContent = 'Solved with ' + g + ' gates. It can be done with ' + lv.par + '. Can you trim it?';
        $('solb').hidden = false;
      }
      $('nextb').hidden = cur >= LEVELS.length - 1;
    } else {
      $('nextb').hidden = true;
      st.textContent = g === 0 ? 'Add a NAND gate to start. Every row of the table must match.' : good + ' of ' + R + ' rows match.';
      if (g >= 2) $('solb').hidden = false;
    }
  }
  function onChange(rebuild) { render(!!rebuild); }

  function showSolution() {
    var lv = LEVELS[cur], w = lv.sol;
    if (!w) return;
    revealed = true;
    circ = { n: lv.n, gates: w.gates.map(function (g) { return g.slice(); }), outs: w.outs.slice() };
    render(true);
  }

  /* Shortest solutions for each level, from the exhaustive search (see the finder). Multi-output ones found by the same search. */
  var SOLS = [
    { gates: [[0, 0]], outs: [1] },
    { gates: [[0, 1], [2, 2]], outs: [3] },
    { gates: [[0, 0], [1, 1], [2, 3]], outs: [4] },
    { gates: [[1, 1], [0, 2], [3, 3]], outs: [4] },
    { gates: [[0, 0], [1, 1], [2, 3], [4, 4]], outs: [5] },
    { gates: [[0, 1], [0, 2], [1, 2], [3, 4]], outs: [5] },
    { gates: [[0, 1], [0, 2], [1, 2], [3, 4], [5, 5]], outs: [6] },
    { gates: [[0, 2], [1, 2], [0, 3], [4, 5]], outs: [6] },
    { gates: [[0, 1], [0, 2], [1, 2], [2, 2], [3, 4]], outs: [6, 5] },
    { gates: [[0, 0], [0, 1], [1, 1], [3, 5], [2, 6], [4, 7]], outs: [8] },
    { gates: [[0, 1], [0, 3], [1, 3], [4, 5], [2, 6], [2, 7], [6, 7], [8, 9]], outs: [10] },
    { gates: [[0, 1], [0, 3], [1, 3], [4, 5], [6, 2], [6, 7], [2, 7], [8, 9], [3, 7]], outs: [10, 11] }
  ];
  LEVELS.forEach(function (lv, i) { lv.sol = SOLS[i]; });

  /* ---------- finder ---------- */
  var fn = 2, fmask = A2 ^ B2;
  function finder() {
    var R = 1 << fn, box = $('fcells'), h = '';
    var t = '<thead><tr>';
    for (var v = 0; v < fn; v++) t += '<th scope="col">' + NAMES[v] + '</th>';
    t += '<th scope="col">Y</th></tr></thead><tbody>';
    for (var r = 0; r < R; r++) {
      t += '<tr>';
      for (v = 0; v < fn; v++) t += '<td>' + ((r >> (fn - 1 - v)) & 1) + '</td>';
      var b = (fmask >> r) & 1;
      t += '<td><button type="button" class="fbit' + (b ? ' on' : '') + '" data-r="' + r + '" aria-pressed="' + (b ? 'true' : 'false') + '" aria-label="Row ' + (r + 1) + ' output">' + b + '</button></td></tr>';
    }
    box.innerHTML = t + '</tbody>';
    Array.prototype.forEach.call(box.querySelectorAll('.fbit'), function (b) {
      b.addEventListener('click', function () { fmask ^= 1 << +b.getAttribute('data-r'); finder(); });
    });
    var ent = (MIN[fn] || {})[fmask], res = $('fres');
    if (!ent) { res.textContent = 'No answer stored for this table.'; return; }
    var k = ent[0], gates = ent[1], viaNot = ent[2];
    var c = { n: fn, gates: gates.map(function (g) { return g.slice(); }), outs: [k ? fn + k - 1 : 0] };
    if (k === 0) {
      var vi = inputMasks(fn).indexOf(fmask);
      c.outs = [vi];
      res.innerHTML = '<b>0 gates.</b> Y is just input ' + NAMES[vi] + ', so it needs a plain wire.';
    } else {
      var searched = (MIN.searched || {})[fn];
      res.innerHTML = (viaNot ? '<b>10 NAND gates</b>, the hardest of all 256 three-input tables. Every circuit with 9 or fewer gates was tried and none works, and its opposite table takes 9, so one NOT on the end gives 10.' : '') + (viaNot ? '' : '<b>' + k + ' NAND gate' + (k > 1 ? 's' : '') + '</b> is the minimum. ' +
        (k > 1 ? 'Every possible circuit with ' + (k - 1) + ' or fewer was tried and none gives this table' + (searched ? ' (the search built ' + searched.toLocaleString('en') + ' circuits in all to cover every ' + fn + '-input table)' : '') + '.' : 'One gate is the least any non-wire answer can use.'));
    }
    var ex = c.gates.map(function (g, i) { return 'N' + (i + 1) + ' = NAND(' + srcName(c, g[0]) + ', ' + srcName(c, g[1]) + ')'; });
    $('fsteps').textContent = ex.length ? ex.join('\n') : '';
    drawCircuit($('fcirc'), c, 0, ['Y'], [fmask]);
    fcirc = c;
  }
  var fcirc = null;

  function init() {
    $('addb').addEventListener('click', function () { addGate(circ); render(true); });
    $('resetb').addEventListener('click', function () { circ = blank(LEVELS[cur]); revealed = false; render(true); });
    $('hintb').addEventListener('click', function () {
      var h = $('hint'); h.hidden = !h.hidden; $('hintb').setAttribute('aria-expanded', String(!h.hidden));
    });
    $('solb').addEventListener('click', showSolution);
    $('nextb').addEventListener('click', function () { load(Math.min(cur + 1, LEVELS.length - 1)); $('game').scrollIntoView({ block: 'start' }); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-fn]'), function (b) {
      b.addEventListener('click', function () {
        fn = +b.getAttribute('data-fn');
        fmask = fn === 2 ? A2 ^ B2 : (A & B) | (B & C) | (A & C);
        Array.prototype.forEach.call(document.querySelectorAll('[data-fn]'), function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        finder();
      });
    });
    var first = 0;
    while (first < LEVELS.length - 1 && best[first]) first++;
    load(first);
    finder();
  }
  init();
})();
