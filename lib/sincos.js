// Triangle solver for sine-cosine-rule.html. Plain script, no outside loads.
(function () {
  'use strict';
  var R = Math.PI / 180;
  var SIDES = ['a', 'b', 'c'], ANGS = ['A', 'B', 'C'];
  var form = document.getElementById('tri');
  if (!form) return;
  var out = document.getElementById('tri-out');
  var svg = document.getElementById('tri-svg');
  var picks = document.getElementById('tri-picks');
  var inputs = {};
  SIDES.concat(ANGS).forEach(function (k) { inputs[k] = document.getElementById('in-' + k); });

  function f(x, dp) {
    if (dp === undefined) dp = 2;
    var s = (Math.round(x * Math.pow(10, dp)) / Math.pow(10, dp)).toFixed(dp);
    return s.replace(/\.?0+$/, '') || '0';
  }
  function f4(x) { return f(x, 4); }
  function sinD(d) { return Math.sin(d * R); }
  function cosD(d) { return Math.cos(d * R); }
  function asinD(x) { return Math.asin(Math.max(-1, Math.min(1, x))) / R; }
  function acosD(x) { return Math.acos(Math.max(-1, Math.min(1, x))) / R; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function read() {
    var v = { s: [null, null, null], g: [null, null, null] }, bad = [];
    SIDES.forEach(function (k, i) {
      var t = inputs[k].value.trim().replace(',', '.');
      if (t === '') return;
      var x = Number(t);
      if (!isFinite(x) || x <= 0) bad.push('Side ' + k + ' must be a number above 0.');
      else v.s[i] = x;
    });
    ANGS.forEach(function (k, i) {
      var t = inputs[k].value.trim().replace(',', '.').replace('°', '');
      if (t === '') return;
      var x = Number(t);
      if (!isFinite(x) || x <= 0 || x >= 180) bad.push('Angle ' + k + ' must be between 0° and 180°.');
      else v.g[i] = x;
    });
    v.bad = bad;
    return v;
  }

  // Each step: {rule, text}. Returns {kind, steps:[], sols:[{s,g}], note}
  function solve(v) {
    var s = v.s, g = v.g;
    var ks = [0, 1, 2].filter(function (i) { return s[i] !== null; });
    var kg = [0, 1, 2].filter(function (i) { return g[i] !== null; });
    var n = ks.length + kg.length;
    if (n < 3) return { err: 'Fill in ' + (3 - n) + ' more box' + (3 - n > 1 ? 'es' : '') + '. You need three facts, and at least one of them must be a side.' };
    if (n > 3) return { err: 'You have filled in ' + n + ' boxes. Three facts fix a triangle, so clear ' + (n - 3) + ' of them and the solver will find the rest (then check them against yours).' };
    if (ks.length === 0) return { err: 'Three angles fix the shape but not the size: every enlargement fits. Replace one angle with a side length.' };
    var gsum = kg.reduce(function (t, i) { return t + g[i]; }, 0);
    if (kg.length >= 2 && gsum >= 180) return { err: 'The angles you gave add up to ' + f(gsum) + '°. The three angles of a triangle add up to 180°, so two of them must add up to less than that.' };

    var st = [], S = s.slice(), G = g.slice();
    function L(i) { return SIDES[i]; }
    function A(i) { return ANGS[i]; }

    if (ks.length === 3) {
      var m = [0, 1, 2].map(function (i) { return s[i]; }), big = Math.max.apply(null, m), rest = m[0] + m[1] + m[2] - big;
      if (rest <= big + 1e-12) return { err: 'No triangle: the two shorter sides add up to ' + f(rest) + ', which is not more than the longest side (' + f(big) + '). They could not meet.' };
      var order = [0, 1, 2];
      for (var t = 0; t < 2; t++) {
        var i = order[t], j = (i + 1) % 3, k = (i + 2) % 3;
        var cv = (s[j] * s[j] + s[k] * s[k] - s[i] * s[i]) / (2 * s[j] * s[k]);
        G[i] = acosD(cv);
        st.push({ rule: 'Cosine rule', text: 'cos ' + A(i) + ' = (' + L(j) + '² + ' + L(k) + '² − ' + L(i) + '²) ÷ (2' + L(j) + L(k) + ') = (' + f(s[j] * s[j], 4) + ' + ' + f(s[k] * s[k], 4) + ' − ' + f(s[i] * s[i], 4) + ') ÷ ' + f(2 * s[j] * s[k], 4) + ' = ' + f4(cv) + ', so ' + A(i) + ' = cos⁻¹(' + f4(cv) + ') = <b>' + f(G[i]) + '°</b>' });
      }
      G[2] = 180 - G[0] - G[1];
      st.push({ rule: 'Angle sum', text: 'C = 180° − ' + f(G[0]) + '° − ' + f(G[1]) + '° = <b>' + f(G[2]) + '°</b>' });
      return { kind: 'SSS: three sides', why: 'All three sides are known, so the cosine rule gives the angles.', steps: st, sols: [{ s: S, g: G }] };
    }

    if (ks.length === 2) {
      var ai = kg[0];
      if (s[ai] === null) {
        // SAS: angle between the two known sides
        var j2 = ks[0], k2 = ks[1];
        var sq = s[j2] * s[j2] + s[k2] * s[k2] - 2 * s[j2] * s[k2] * cosD(g[ai]);
        S[ai] = Math.sqrt(sq);
        st.push({ rule: 'Cosine rule', text: L(ai) + '² = ' + L(j2) + '² + ' + L(k2) + '² − 2' + L(j2) + L(k2) + ' × cos ' + A(ai) + ' = ' + f(s[j2] * s[j2], 4) + ' + ' + f(s[k2] * s[k2], 4) + ' − ' + f(2 * s[j2] * s[k2], 4) + ' × ' + f4(cosD(g[ai])) + ' = ' + f4(sq) + ', so ' + L(ai) + ' = √' + f4(sq) + ' = <b>' + f(S[ai]) + '</b>' });
        var cj = (S[ai] * S[ai] + s[k2] * s[k2] - s[j2] * s[j2]) / (2 * S[ai] * s[k2]);
        G[j2] = acosD(cj);
        st.push({ rule: 'Cosine rule', text: 'cos ' + A(j2) + ' = (' + L(ai) + '² + ' + L(k2) + '² − ' + L(j2) + '²) ÷ (2' + L(ai) + L(k2) + ') = ' + f4(cj) + ', so ' + A(j2) + ' = <b>' + f(G[j2]) + '°</b> <span class="aside">(the cosine rule is used again here, not the sine rule, because it can never pick the wrong one of two angles)</span>' });
        G[k2] = 180 - G[ai] - G[j2];
        st.push({ rule: 'Angle sum', text: A(k2) + ' = 180° − ' + f(G[ai]) + '° − ' + f(G[j2]) + '° = <b>' + f(G[k2]) + '°</b>' });
        return { kind: 'SAS: two sides and the angle between them', why: 'The known angle ' + A(ai) + ' sits between sides ' + L(j2) + ' and ' + L(k2) + ', so the cosine rule gives side ' + L(ai) + '.', steps: st, sols: [{ s: S, g: G }] };
      }
      // SSA: ambiguous case. Pair (ai), other known side oj.
      var oj = ks[0] === ai ? ks[1] : ks[0], ok = 3 - ai - oj;
      var sv = s[oj] * sinD(g[ai]) / s[ai];
      var first = { rule: 'Sine rule', text: 'sin ' + A(oj) + ' ÷ ' + L(oj) + ' = sin ' + A(ai) + ' ÷ ' + L(ai) + ', so sin ' + A(oj) + ' = ' + L(oj) + ' × sin ' + A(ai) + ' ÷ ' + L(ai) + ' = ' + f(s[oj], 4) + ' × ' + f4(sinD(g[ai])) + ' ÷ ' + f(s[ai], 4) + ' = ' + f4(sv) };
      var why = 'You know side ' + L(ai) + ' and the angle opposite it, ' + A(ai) + ', so the sine rule applies. The angle is not between the two known sides, so there may be two answers.';
      if (sv > 1 + 1e-9) {
        first.text += '. A sine can never be more than 1, so <b>no triangle fits</b>: side ' + L(ai) + ' is too short to reach the other line.';
        return { kind: 'SSA: two sides and an angle not between them', why: why, steps: [first], sols: [], note: 'none' };
      }
      var g1 = asinD(sv), cand = [g1];
      if (Math.abs(g1 - 90) > 1e-6) cand.push(180 - g1);
      var sols = [], stepsAll = [first], notes = [];
      cand.forEach(function (gj, idx) {
        if (g[ai] + gj < 180 - 1e-9) {
          var GG = g.slice(), SS = s.slice();
          GG[oj] = gj; GG[ok] = 180 - g[ai] - gj; SS[ok] = s[ai] * sinD(GG[ok]) / sinD(g[ai]);
          sols.push({ s: SS, g: GG });
        } else {
          notes.push(A(oj) + ' = ' + f(gj) + '° is ruled out, because ' + f(g[ai]) + '° + ' + f(gj) + '° = ' + f(g[ai] + gj) + '°, which is not less than 180°.');
        }
      });
      var t2 = 'sin⁻¹(' + f4(sv) + ') = ' + f(g1) + '°';
      if (cand.length === 2) t2 += '. Sine gives the same value for 180° − ' + f(g1) + '° = ' + f(180 - g1) + '°, so check both.';
      stepsAll.push({ rule: 'Two candidates', text: t2 + (notes.length ? ' ' + notes.join(' ') : ' Both fit, so <b>two different triangles</b> match what you gave.') });
      sols.forEach(function (so, n2) {
        var pre = sols.length > 1 ? 'Triangle ' + (n2 + 1) + ': ' : '';
        stepsAll.push({ rule: 'Angle sum', text: pre + A(ok) + ' = 180° − ' + f(g[ai]) + '° − ' + f(so.g[oj]) + '° = <b>' + f(so.g[ok]) + '°</b>' });
        stepsAll.push({ rule: 'Sine rule', text: pre + L(ok) + ' = ' + L(ai) + ' × sin ' + A(ok) + ' ÷ sin ' + A(ai) + ' = ' + f(s[ai], 4) + ' × ' + f4(sinD(so.g[ok])) + ' ÷ ' + f4(sinD(g[ai])) + ' = <b>' + f(so.s[ok]) + '</b>' });
      });
      return { kind: 'SSA: two sides and an angle not between them', why: why, steps: stepsAll, sols: sols, note: sols.length === 2 ? 'two' : 'one' };
    }

    // one side, two angles
    var si = ks[0], miss = [0, 1, 2].filter(function (i) { return g[i] === null; })[0];
    G[miss] = 180 - gsum;
    st.push({ rule: 'Angle sum', text: A(miss) + ' = 180° − ' + f(g[kg[0]]) + '° − ' + f(g[kg[1]]) + '° = <b>' + f(G[miss]) + '°</b>' });
    [0, 1, 2].forEach(function (i) {
      if (i === si) return;
      S[i] = s[si] * sinD(G[i]) / sinD(G[si]);
      st.push({ rule: 'Sine rule', text: L(i) + ' ÷ sin ' + A(i) + ' = ' + L(si) + ' ÷ sin ' + A(si) + ', so ' + L(i) + ' = ' + f(s[si], 4) + ' × ' + f4(sinD(G[i])) + ' ÷ ' + f4(sinD(G[si])) + ' = <b>' + f(S[i]) + '</b>' });
    });
    return { kind: 'Two angles and a side', why: 'With two angles the third comes from the angle sum. Then every side has its opposite angle, so the sine rule finds the rest.', steps: st, sols: [{ s: S, g: G }] };
  }

  var NS = 'http://www.w3.org/2000/svg';
  function el(name, attrs, text) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function draw(sol, known) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    if (!sol) { svg.setAttribute('aria-hidden', 'true'); return; }
    svg.removeAttribute('aria-hidden');
    var a = sol.s[0], b = sol.s[1], c = sol.s[2], Ad = sol.g[0];
    var P = [[0, 0], [c, 0], [b * cosD(Ad), b * sinD(Ad)]]; // A, B, C
    var xs = P.map(function (p) { return p[0]; }), ys = P.map(function (p) { return p[1]; });
    var minx = Math.min.apply(null, xs), maxx = Math.max.apply(null, xs), maxy = Math.max.apply(null, ys);
    var W = 360, H = 250, pad = 46;
    var sc = Math.min((W - 2 * pad) / (maxx - minx || 1), (H - 2 * pad) / (maxy || 1));
    var ox = (W - (maxx - minx) * sc) / 2 - minx * sc, oy = H - (H - maxy * sc) / 2;
    var Q = P.map(function (p) { return [ox + p[0] * sc, oy - p[1] * sc]; });
    var cx = (Q[0][0] + Q[1][0] + Q[2][0]) / 3, cy = (Q[0][1] + Q[1][1] + Q[2][1]) / 3;
    svg.appendChild(el('polygon', { points: Q.map(function (q) { return q.join(','); }).join(' '), class: 'tri-shape' }));
    // angle arcs and labels
    for (var i = 0; i < 3; i++) {
      var p = Q[i], u = Q[(i + 1) % 3], w = Q[(i + 2) % 3];
      var a1 = Math.atan2(u[1] - p[1], u[0] - p[0]), a2 = Math.atan2(w[1] - p[1], w[0] - p[0]);
      var r = 20;
      var d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      var e1 = [p[0] + r * Math.cos(a1), p[1] + r * Math.sin(a1)], e2 = [p[0] + r * Math.cos(a2), p[1] + r * Math.sin(a2)];
      svg.appendChild(el('path', { d: 'M' + e1.join(',') + 'A' + r + ',' + r + ' 0 0 ' + (d > 0 ? 1 : 0) + ' ' + e2.join(','), class: 'arc ' + (known.g[i] ? 'k' : 'n') }));
      var vx = p[0] - cx, vy = p[1] - cy, vl = Math.hypot(vx, vy) || 1;
      svg.appendChild(el('text', { x: p[0] + vx / vl * 16, y: p[1] + vy / vl * 16 + 5, class: 'vtx', 'text-anchor': 'middle' }, ANGS[i]));
      var mid = a1 + d / 2, lr = 40 + Math.max(0, 50 - sol.g[i]) * 1.0;
      svg.appendChild(el('text', { x: p[0] + lr * Math.cos(mid), y: p[1] + lr * Math.sin(mid) + 4, class: 'lbl ' + (known.g[i] ? 'k' : 'n'), 'text-anchor': 'middle' }, f(sol.g[i], 1) + '°'));
    }
    // side labels: side i is opposite vertex i, between vertices i+1 and i+2.
    // Offset along the edge's outward normal, anchored so the text grows away from the edge.
    for (var j = 0; j < 3; j++) {
      var m1 = Q[(j + 1) % 3], m2 = Q[(j + 2) % 3];
      var mx = (m1[0] + m2[0]) / 2, my = (m1[1] + m2[1]) / 2;
      var ex = m2[0] - m1[0], ey = m2[1] - m1[1], el2 = Math.hypot(ex, ey) || 1;
      var nx = -ey / el2, ny = ex / el2;
      if (nx * (mx - cx) + ny * (my - cy) < 0) { nx = -nx; ny = -ny; }
      var tx = mx + nx * 10, ty = my + ny * 10;
      var anc = nx > 0.35 ? 'start' : (nx < -0.35 ? 'end' : 'middle');
      ty += ny > 0.35 ? 14 : (ny < -0.35 ? -4 : 5);
      svg.appendChild(el('text', { x: tx, y: ty, class: 'lbl ' + (known.s[j] ? 'k' : 'n'), 'text-anchor': anc }, SIDES[j] + ' = ' + f(sol.s[j], 2)));
    }
    var desc = 'Triangle drawn to scale: ' + SIDES.map(function (k, i2) { return k + ' = ' + f(sol.s[i2]); }).join(', ') + '; ' + ANGS.map(function (k, i2) { return k + ' = ' + f(sol.g[i2], 1) + '°'; }).join(', ') + '.';
    svg.appendChild(el('title', {}, desc));
  }

  var cur = null, which = 0;
  function render() {
    var v = read();
    var known = { s: v.s.map(function (x) { return x !== null; }), g: v.g.map(function (x) { return x !== null; }) };
    var res = v.bad.length ? { err: v.bad.join(' ') } : solve(v);
    cur = res; which = 0;
    var h = '';
    if (res.err) {
      h = '<p class="msg">' + esc(res.err) + '</p>';
      picks.hidden = true; draw(null);
    } else {
      h += '<p class="kind"><strong>' + esc(res.kind) + '.</strong> ' + esc(res.why) + '</p>';
      h += '<ol class="steps">' + res.steps.map(function (s2) { return '<li><span class="rule">' + esc(s2.rule) + '</span> ' + s2.text + '</li>'; }).join('') + '</ol>';
      if (res.sols.length) {
        h += '<div class="ans">' + res.sols.map(function (so, n) {
          var area = 0.5 * so.s[0] * so.s[1] * sinD(so.g[2]);
          return '<div class="ans-card"><p class="ans-h">' + (res.sols.length > 1 ? 'Triangle ' + (n + 1) : 'Answer') + '</p><dl>' +
            SIDES.map(function (k, i) { return '<div><dt>' + k + '</dt><dd' + (known.s[i] ? '' : ' class="n"') + '>' + f(so.s[i]) + '</dd></div>'; }).join('') +
            ANGS.map(function (k, i) { return '<div><dt>' + k + '</dt><dd' + (known.g[i] ? '' : ' class="n"') + '>' + f(so.g[i]) + '°</dd></div>'; }).join('') +
            '</dl><p class="area">Area = ½ab sin C = ' + f(area) + '</p></div>';
        }).join('') + '</div>';
      }
      picks.hidden = res.sols.length < 2;
      setWhich(0, known);
    }
    out.innerHTML = h;
    var q = [];
    SIDES.concat(ANGS).forEach(function (k) { if (inputs[k].value.trim()) q.push(k + '=' + encodeURIComponent(inputs[k].value.trim())); });
    try { history.replaceState(null, '', q.length ? '#' + q.join('&') : location.pathname); } catch (e) { /* file:// */ }
    var qs = q.join('&');
    Array.prototype.forEach.call(document.querySelectorAll('#tri-ex .chip'), function (c) { var on = c.getAttribute('data-set') === qs; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on ? 'true' : 'false'); });
  }
  function setWhich(n, known) {
    which = n;
    if (!cur || cur.err || !cur.sols.length) { draw(null); hint(null); return; }
    if (!known) { var v = read(); known = { s: v.s.map(function (x) { return x !== null; }), g: v.g.map(function (x) { return x !== null; }) }; }
    draw(cur.sols[n], known);
    hint(cur.sols[n]);
    Array.prototype.forEach.call(picks.querySelectorAll('button'), function (b, i) { b.setAttribute('aria-pressed', i === n ? 'true' : 'false'); });
  }

  // Show found values inside the empty boxes, in the "found" colour.
  function hint(sol) {
    form.classList.toggle('solved', !!sol);
    SIDES.forEach(function (k, i) { inputs[k].placeholder = sol ? f(sol.s[i]) : ''; });
    ANGS.forEach(function (k, i) { inputs[k].placeholder = sol ? f(sol.g[i]) : ''; });
  }
  form.addEventListener('input', render);
  document.getElementById('tri-clear').addEventListener('click', function () { fill(''); render(); inputs.a.focus(); });
  form.addEventListener('submit', function (e) { e.preventDefault(); render(); });
  picks.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    setWhich(Number(b.getAttribute('data-n')));
  });
  document.getElementById('tri-ex').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var set = b.getAttribute('data-set');
    fill(set);
    render();
  });
  function fill(str) {
    SIDES.concat(ANGS).forEach(function (k) { inputs[k].value = ''; });
    str.split('&').forEach(function (p) {
      var kv = p.split('=');
      if (kv.length === 2 && inputs[kv[0]]) inputs[kv[0]].value = decodeURIComponent(kv[1]).slice(0, 12);
    });
  }
  if (location.hash.length > 1) fill(location.hash.slice(1));
  else fill('a=8&A=40&B=70');
  render();
})();
