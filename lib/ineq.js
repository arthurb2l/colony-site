// Linear inequality solver with exact fractions, a number line, a value tester and a reading quiz.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var M = '\u2212', INF = '\u221e';

  // ---- exact fractions (BigInt) ----
  function gcd(a, b) { if (a < 0n) a = -a; if (b < 0n) b = -b; while (b) { var t = a % b; a = b; b = t; } return a || 1n; }
  function F(n, d) { n = BigInt(n); d = d === undefined ? 1n : BigInt(d); if (d < 0n) { n = -n; d = -d; } var g = gcd(n, d); return { n: n / g, d: d / g }; }
  function add(a, b) { return F(a.n * b.d + b.n * a.d, a.d * b.d); }
  function neg(a) { return { n: -a.n, d: a.d }; }
  function sub(a, b) { return add(a, neg(b)); }
  function mul(a, b) { return F(a.n * b.n, a.d * b.d); }
  function div(a, b) { return F(a.n * b.d, a.d * b.n); }
  function cmp(a, b) { var x = a.n * b.d - b.n * a.d; return x < 0n ? -1 : x > 0n ? 1 : 0; }
  function val(a) { return Number(a.n) / Number(a.d); }
  function str(a) { return (a.n < 0n ? M : '') + (a.n < 0n ? -a.n : a.n) + (a.d === 1n ? '' : '/' + a.d); }
  function floor(a) { var q = a.n / a.d; return a.n < 0n && q * a.d !== a.n ? q - 1n : q; }
  function ceil(a) { return -floor(neg(a)); }
  function big(i) { return (i < 0n ? M + (-i) : '' + i); }
  var ZERO = F(0);

  // ---- reading what was typed ----
  function Err(m) { this.msg = m; }
  function tidy(s) {
    return s.toLowerCase().replace(/[\u2212\u2013\u2014]/g, '-').replace(/[\u00d7\u00b7]/g, '*').replace(/\u00f7/g, '/')
      .replace(/<=|=</g, '\u2264').replace(/>=|=>/g, '\u2265').replace(/\u2a7d/g, '\u2264').replace(/\u2a7e/g, '\u2265');
  }
  function pretty(s) {
    return s.replace(/\s+/g, '').replace(/([0-9a-z.)])([+-])/g, function (_, a, o) { return a + ' ' + (o === '-' ? M : '+') + ' '; })
      .replace(/-/g, M).replace(/\*/g, ' \u00d7 ');
  }
  // one side -> {a, b} meaning a·x + b
  function side(s, v) {
    var i = 0;
    if (!s) throw new Err('Something is missing beside the sign. Each side needs a number or an expression.');
    function peek() { return s[i]; }
    function expr() {
      var l = term();
      while (peek() === '+' || peek() === '-') { var o = s[i++], r = term(); l = o === '+' ? { a: add(l.a, r.a), b: add(l.b, r.b) } : { a: sub(l.a, r.a), b: sub(l.b, r.b) }; }
      return l;
    }
    function times(l, r) {
      if (l.a.n && r.a.n) throw new Err('That has ' + v + ' times ' + v + '. This page solves inequalities with plain ' + v + ' only, not ' + v + '\u00b2.');
      return l.a.n ? { a: mul(l.a, r.b), b: mul(l.b, r.b) } : { a: mul(r.a, l.b), b: mul(r.b, l.b) };
    }
    function term() {
      var l = unary();
      for (;;) {
        var c = peek();
        if (c === '*') { i++; l = times(l, unary()); }
        else if (c === '/') {
          i++; var r = unary();
          if (r.a.n) throw new Err('Dividing by ' + v + ' is not supported: its sign is unknown, so the rule about turning the sign round cannot be applied in one go.');
          if (!r.b.n) throw new Err('That divides by zero.');
          l = { a: div(l.a, r.b), b: div(l.b, r.b) };
        } else if (c && /[0-9a-z.(]/.test(c)) l = times(l, atom());
        else return l;
      }
    }
    function unary() {
      if (peek() === '-') { i++; var u = unary(); return { a: neg(u.a), b: neg(u.b) }; }
      if (peek() === '+') { i++; return unary(); }
      return atom();
    }
    function atom() {
      var c = peek(), m;
      if (c === '(') { i++; var e = expr(); if (peek() !== ')') throw new Err('A bracket is not closed.'); i++; return e; }
      if ((m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i)))) {
        i += m[0].length;
        var p = m[0].split('.'), dec = p[1] || '';
        return { a: ZERO, b: F((p[0] || '0') + dec, '1' + '0'.repeat(dec.length)) };
      }
      if (c && /[a-z]/.test(c)) { i++; return { a: F(1), b: ZERO }; }
      if (c === undefined) throw new Err('It stops too early. Something is missing at the end of one side.');
      throw new Err('I cannot read \u201c' + c + '\u201d there.');
    }
    var r = expr();
    if (i < s.length) throw new Err(s[i] === ')' ? 'There is a closing bracket with no opening one.' : 'I cannot read \u201c' + s[i] + '\u201d there.');
    return r;
  }
  function read(raw) {
    var t = tidy(raw);
    if (!t.trim()) throw new Err('Type an inequality, for example 7 - 2x \u2264 1.');
    if (/\d\s+[\d.]/.test(t)) throw new Err('There is a space inside a number. Is an operation missing?');
    t = t.replace(/\s+/g, '');
    if (/[\^\u00b2\u00b3]/.test(t)) throw new Err('This page solves inequalities with plain x only, so no squares or other powers.');
    if (/,/.test(t)) throw new Err('Please leave commas out. Use a point for decimals: 1.5.');
    var vs = (t.match(/[a-z]/g) || []).filter(function (c, k, all) { return all.indexOf(c) === k; });
    if (vs.length > 1) throw new Err('Please use one letter only. I found ' + vs.join(' and ') + '.');
    if (!vs.length && /[<>\u2264\u2265]/.test(t)) throw new Err('There is no letter to solve for. Use x for the unknown number.');
    var ops = t.match(/[<>\u2264\u2265]/g) || [];
    if (!ops.length) throw new Err(/=/.test(t) ? 'That is an equation. Change = to <, >, \u2264 or \u2265, or use the equation solver linked below.' : 'Add a sign: <, >, \u2264 or \u2265.');
    if (/=/.test(t)) throw new Err('Use \u2264 or \u2265 for \u201cor equal to\u201d, with no separate = sign.');
    if (ops.length > 2) throw new Err('Use one sign, or two with x in the middle, like ' + M + '3 < 2x + 1 \u2264 7.');
    var parts = t.split(/[<>\u2264\u2265]/), v = vs[0];
    var q = { v: v, ops: ops, txt: parts.map(pretty), s: parts.map(function (p) { return side(p, v); }) };
    if (ops.length === 2) {
      if (up(ops[0]) !== up(ops[1])) throw new Err('The two signs must point the same way, like ' + M + '3 < ' + v + ' \u2264 7.');
      if (q.s[0].a.n || q.s[2].a.n || !q.s[1].a.n) throw new Err('With two signs, keep ' + v + ' in the middle part only.');
    }
    return q;
  }

  // ---- signs ----
  function up(o) { return o === '<' || o === '\u2264'; }              // small side on the left
  function eq(o) { return o === '\u2264' || o === '\u2265'; }
  function flip(o) { return { '<': '>', '>': '<', '\u2264': '\u2265', '\u2265': '\u2264' }[o]; }
  function holds(l, o, r) { var c = cmp(l, r); return c === 0 ? eq(o) : up(o) ? c < 0 : c > 0; }

  function xs(a, v) {
    if (a.d === 1n) return a.n === 1n ? v : a.n === -1n ? M + v : str(a) + v;
    if (a.n === 1n || a.n === -1n) return (a.n < 0n ? M : '') + v + '/' + a.d;
    return (a.n < 0n ? M : '') + '(' + str(a.n < 0n ? neg(a) : a) + ')' + v;
  }
  function lin(s, v) {
    if (!s.a.n) return str(s.b);
    var t = xs(s.a, v);
    return s.b.n ? t + (s.b.n < 0n ? ' ' + M + ' ' + str(neg(s.b)) : ' + ' + str(s.b)) : t;
  }
  function abs(a) { return a.n < 0n ? neg(a) : a; }

  // ---- solving, with the working ----
  function solve(q) {
    var v = q.v, s = q.s.slice(), ops = q.ops.slice(), steps = [], flipped = false, noflip = null;
    function line() { return s.map(function (e, k) { return lin(e, v) + (k < ops.length ? ' ' + ops[k] + ' ' : ''); }).join(''); }
    function each(f) { s = s.map(f); }
    function say(why, f) { steps.push({ why: why, eq: line(), flip: !!f }); }
    var typed = q.txt.map(function (e, k) { return e + (k < ops.length ? ' ' + ops[k] + ' ' : ''); }).join('');
    steps.push({ why: 'Start', eq: typed });
    // a side such as 7 - 2x is already tidy: at most one x term, one plain number, no brackets or decimals
    var neat = q.txt.every(function (t) {
      var terms = t.replace(/ /g, '').split(/[+\u2212]/).filter(Boolean), x = terms.filter(function (k) { return k.indexOf(v) >= 0; }).length;
      return !/[(.\u00d7]/.test(t) && x < 2 && terms.length - x < 2;
    });
    if (!neat) say('Tidy up each side');
    var both = ops.length === 2 ? 'all three parts' : 'both sides';
    var m = ops.length === 2 ? 1 : 0;
    if (ops.length === 1) {
      if (!s[0].a.n && s[1].a.n) {
        s.reverse(); ops[0] = flip(ops[0]);
        say('Swap the sides so ' + v + ' is on the left. The sign still has to point at the same side, so it is written the other way round');
      } else if (s[1].a.n) {
        var c = s[1].a;
        each(function (e) { return { a: sub(e.a, c), b: e.b }; });
        say((c.n > 0n ? 'Subtract ' : 'Add ') + xs(abs(c), v) + (c.n > 0n ? ' from ' : ' to ') + both);
      }
      if (!s[0].a.n) {
        var ok = holds(s[0].b, ops[0], s[1].b);
        steps[steps.length - 1].end = 'No ' + v + ' is left, and ' + line() + ' is ' + ok + ', whatever ' + v + ' is.';
        return { v: v, steps: steps, sol: ok ? { all: true } : { none: true } };
      }
    }
    var b = s[m].b;
    if (b.n) {
      each(function (e) { return { a: e.a, b: sub(e.b, b) }; });
      say((b.n > 0n ? 'Subtract ' : 'Add ') + str(abs(b)) + (b.n > 0n ? ' from ' : ' to ') + both);
    }
    var a = s[m].a;
    if (cmp(a, F(1)) !== 0) {
      each(function (e) { return { a: div(e.a, a), b: div(e.b, a) }; });
      var unit = abs(a).n === 1n;
      var how = unit && a.d !== 1n ? 'Multiply ' + both + ' by ' + str(div(F(1), a)) : 'Divide ' + both + ' by ' + str(a);
      if (a.n < 0n) {
        flipped = true; noflip = range(s, ops, m);
        ops = ops.map(flip);
        say(how + '. That is a negative number, so the sign' + (ops.length === 2 ? 's turn' : ' turns') + ' round', true);
      } else say(how);
    }
    var sol = range(s, ops, m);
    if (ops.length === 2 && !up(ops[0])) {
      s.reverse(); ops = [flip(ops[1]), flip(ops[0])];
      say('Write it with the smaller number on the left');
    }
    if (sol.none) steps[steps.length - 1].end = 'No number can do both at once, so there is no solution.';
    return { v: v, steps: steps, sol: sol, flipped: flipped, noflip: noflip };
  }
  function range(s, ops, m) {
    var r = { lo: null, hi: null, loIn: false, hiIn: false };
    function put(b, o) { if (up(o)) { r.hi = b; r.hiIn = eq(o); } else { r.lo = b; r.loIn = eq(o); } }   // x o b
    if (ops.length === 1) put(s[1].b, ops[0]);
    else { put(s[0].b, flip(ops[0])); put(s[2].b, ops[1]); }
    if (r.lo && r.hi) { var c = cmp(r.lo, r.hi); if (c > 0 || (c === 0 && !(r.loIn && r.hiIn))) return { none: true }; }
    return r;
  }
  function inside(sol, x) {
    if (sol.all) return true; if (sol.none) return false;
    if (sol.lo) { var c = cmp(x, sol.lo); if (c < 0 || (c === 0 && !sol.loIn)) return false; }
    if (sol.hi) { var d = cmp(x, sol.hi); if (d > 0 || (d === 0 && !sol.hiIn)) return false; }
    return true;
  }
  function words(sol, v) {
    if (sol.all) return 'Every number works';
    if (sol.none) return 'No solution';
    if (sol.lo && sol.hi) return cmp(sol.lo, sol.hi) === 0 ? v + ' = ' + str(sol.lo) : str(sol.lo) + (sol.loIn ? ' \u2264 ' : ' < ') + v + (sol.hiIn ? ' \u2264 ' : ' < ') + str(sol.hi);
    return sol.lo ? v + (sol.loIn ? ' \u2265 ' : ' > ') + str(sol.lo) : v + (sol.hiIn ? ' \u2264 ' : ' < ') + str(sol.hi);
  }
  function interval(sol) {
    if (sol.none) return '\u2205 (empty)';
    if (sol.all) return '(' + M + INF + ', ' + INF + ')';
    if (sol.lo && sol.hi && cmp(sol.lo, sol.hi) === 0) return '{' + str(sol.lo) + '}';
    return (sol.lo ? (sol.loIn ? '[' : '(') + str(sol.lo) : '(' + M + INF) + ', ' + (sol.hi ? str(sol.hi) + (sol.hiIn ? ']' : ')') : INF + ')');
  }
  function ints(sol) {
    if (sol.all) return 'all of them'; if (sol.none) return 'none';
    var lo = sol.lo && ceil(sol.lo), hi = sol.hi && floor(sol.hi);
    if (sol.lo && !sol.loIn && sol.lo.d === 1n) lo += 1n;
    if (sol.hi && !sol.hiIn && sol.hi.d === 1n) hi -= 1n;
    if (sol.lo && sol.hi) {
      var n = hi - lo + 1n, out = [];
      if (n <= 0n) return 'none';
      if (n > 8n) return big(lo) + ', ' + big(lo + 1n) + ', \u2026, ' + big(hi) + ' (' + n + ' of them)';
      for (var i = lo; i <= hi; i++) out.push(big(i));
      return out.join(', ');
    }
    return sol.lo ? [lo, lo + 1n, lo + 2n].map(big).join(', ') + ', \u2026' : '\u2026, ' + [hi - 2n, hi - 1n, hi].map(big).join(', ');
  }

  // ---- the number line ----
  // view: first tick = m·s, k ticks wide, s an exact step
  function view(sol) {
    var lo = sol.lo || sol.hi, hi = sol.hi || sol.lo;
    if (!lo) return { m: -6n, k: 12, s: F(1) };
    var span = val(sub(hi, lo)), s = F(1);
    if (span >= 1.5 || span === 0) { var up3 = [2n, 5n, 10n], p = 1n, j = 0; while (span / val(s) > 8) { s = F(up3[j] * p); if (++j === 3) { j = 0; p *= 10n; } } }
    else { var dn = [2n, 5n, 10n], r = 1n, h = 0; while (span / val(s) < 2 && r < 1000000n) { s = F(1, dn[h] * r); if (++h === 3) { h = 0; r *= 10n; } } }
    var pad = sol.lo && sol.hi && span > 0 ? 2n : 5n;
    var a = floor(div(lo, s)) - pad, b = ceil(div(hi, s)) + pad;
    return { m: a, k: Number(b - a), s: s };
  }
  var NS = 'http://www.w3.org/2000/svg', PAD = 26;
  function draw(box, sol, vw, test, v) {
    var W = Math.max(260, box.clientWidth || 320), H = test ? 112 : 92, y = 46, span = W - 2 * PAD;
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('role', 'img');
    function el(n, at, t) { var e = document.createElementNS(NS, n); for (var k in at) e.setAttribute(k, at[k]); if (t !== undefined) e.textContent = t; svg.appendChild(e); return e; }
    var m = val(mul(F(vw.m), vw.s)), w = vw.k * val(vw.s);
    function X(f) { return PAD + (val(f) - m) / w * span; }
    el('line', { x1: 4, x2: W - 4, y1: y, y2: y, 'class': 'nl-ax' });
    el('path', { d: 'M12 ' + (y - 6) + 'L4 ' + y + 'L12 ' + (y + 6), 'class': 'nl-ar' });
    el('path', { d: 'M' + (W - 12) + ' ' + (y - 6) + 'L' + (W - 4) + ' ' + y + 'L' + (W - 12) + ' ' + (y + 6), 'class': 'nl-ar' });
    var lens = 0, i, f;
    for (i = 0; i <= vw.k; i++) { f = mul(F(vw.m + BigInt(i)), vw.s); lens = Math.max(lens, lab(f).length); }
    var every = BigInt(Math.max(1, Math.ceil((lens * 9 + 8) / (span / vw.k))));
    for (i = 0; i <= vw.k; i++) {
      var id = vw.m + BigInt(i); f = mul(F(id), vw.s); var x = X(f), on = id % every === 0n;
      el('line', { x1: x, x2: x, y1: y - (on ? 7 : 4), y2: y + (on ? 7 : 4), 'class': 'nl-ax' });
      if (on) el('text', { x: x, y: y + 27, 'class': 'nl-t' }, lab(f));
    }
    if (!sol.none) {
      var x1 = sol.lo ? X(sol.lo) : 6, x2 = sol.hi ? X(sol.hi) : W - 6;
      el('line', { x1: x1, x2: x2, y1: y, y2: y, 'class': 'nl-s' });
      if (!sol.lo) el('path', { d: 'M18 ' + (y - 10) + 'L4 ' + y + 'L18 ' + (y + 10) + 'Z', 'class': 'nl-h' });
      if (!sol.hi) el('path', { d: 'M' + (W - 18) + ' ' + (y - 10) + 'L' + (W - 4) + ' ' + y + 'L' + (W - 18) + ' ' + (y + 10) + 'Z', 'class': 'nl-h' });
      [[sol.lo, sol.loIn], [sol.hi, sol.hiIn]].forEach(function (e) {
        if (!e[0]) return;
        el('circle', { cx: X(e[0]), cy: y, r: 8.5, 'class': e[1] ? 'nl-in' : 'nl-o' });
        if (test) el('text', { x: X(e[0]), y: 24, 'class': 'nl-e' }, str(e[0]));
      });
    }
    if (test) {
      var tx = X(test);
      if (tx >= 0 && tx <= W) {
        var good = inside(sol, test) ? ' ok' : ' no';
        el('line', { x1: tx, x2: tx, y1: y + 40, y2: H, 'class': 'nl-p' + good });
        el('path', { d: 'M' + (tx - 6) + ' ' + (y + 43) + 'L' + tx + ' ' + (y + 33) + 'L' + (tx + 6) + ' ' + (y + 43) + 'Z', 'class': 'nl-pa' + good });
      }
    }
    svg.setAttribute('aria-label', describe(sol, v || 'x'));
    box.textContent = ''; box.appendChild(svg);
  }
  function lab(f) { if (f.d === 1n) return str(f); var n = val(f); return (n < 0 ? M : '') + String(+Math.abs(n).toPrecision(8)); }
  function describe(sol) {
    if (sol.all) return 'Number line with the whole line shaded'; if (sol.none) return 'Number line with nothing shaded';
    var p = function (i, f) { return (i ? 'filled dot at ' : 'open circle at ') + str(f); };
    if (sol.lo && sol.hi) return 'Number line: ' + p(sol.loIn, sol.lo) + ', ' + p(sol.hiIn, sol.hi) + (cmp(sol.lo, sol.hi) ? ', shaded between them' : '');
    return 'Number line: ' + (sol.lo ? p(sol.loIn, sol.lo) + ', shaded to the right' : p(sol.hiIn, sol.hi) + ', shaded to the left');
  }

  // ---- page ----
  var Q = null, R = null, V = null, T = ZERO;
  function node(tag, cls, t) { var e = document.createElement(tag); if (cls) e.className = cls; if (t !== undefined) e.textContent = t; return e; }

  // a tidy number that is in `inn` and not in `out`
  function pick(inn, out) {
    for (var k = 0n; k < 40n; k++) for (var sg = 0; sg < 2; sg++) {
      var base = (R.sol.hi || R.sol.lo || ZERO), c = F(floor(base) + (sg ? -k : k));
      if (inn(c) && !out(c)) return c;
    }
    return null;
  }
  function run() {
    var raw = $('q').value;
    try { Q = read(raw); R = solve(Q); } catch (e) {
      if (!(e instanceof Err)) throw e;
      $('err').textContent = e.msg; $('q').setAttribute('aria-invalid', 'true'); $('out').classList.add('stale'); return;
    }
    $('err').textContent = ''; $('q').removeAttribute('aria-invalid'); $('out').classList.remove('stale');
    V = view(R.sol);
    $('ans').textContent = words(R.sol, R.v);
    $('say').textContent = R.sol.all || R.sol.none ? '' : sentence(R.sol, R.v);
    $('t-int').textContent = interval(R.sol); $('t-who').textContent = ints(R.sol);
    var ol = $('steps'); ol.textContent = '';
    R.steps.forEach(function (s, k) {
      var li = node('li', s.flip ? 'fl' : k === R.steps.length - 1 && k ? 'last' : '');
      li.appendChild(node('span', 'why', s.why)); li.appendChild(node('b', '', s.eq));
      if (s.end) li.appendChild(node('span', 'end', s.end));
      ol.appendChild(li);
    });
    var tr = $('trap'); tr.hidden = true;
    if (R.flipped && !R.sol.none) {
      var bad = pick(function (x) { return inside(R.noflip, x); }, function (x) { return inside(R.sol, x); });
      if (bad && !R.noflip.none) {
        tr.hidden = false;
        $('trap-t').textContent = 'Forget to turn the sign and you would get ' + words(R.noflip, R.v) + '. Then ' + R.v + ' = ' + str(bad) + ' should work. It does not: ' + check(bad).text.replace(/ /g, '\u00a0') + '.';
        $('trap-b').textContent = 'Test ' + R.v + ' = ' + str(bad); $('trap-b').onclick = function () { setT(bad); $('line').scrollIntoView({ block: 'nearest' }); };
      }
    }
    var r = $('sl'); r.max = V.k * 2;
    $('b-end').hidden = !(R.sol.lo || R.sol.hi);
    var mid = R.sol.lo && R.sol.hi ? mul(add(R.sol.lo, R.sol.hi), F(1, 2)) : null;
    setT(mid || pick(function (x) { return inside(R.sol, x); }, function (x) { return (R.sol.lo && !cmp(x, R.sol.lo)) || (R.sol.hi && !cmp(x, R.sol.hi)); }) || R.sol.hi || R.sol.lo || ZERO);
    try { history.replaceState(null, '', '#q=' + encodeURIComponent(raw.trim())); } catch (e) { /* file preview */ }
  }
  function sentence(s, v) {
    var i = function (b) { return b ? ' included' : ' not included'; };
    if (s.lo && s.hi) return cmp(s.lo, s.hi) ? 'Every number between ' + str(s.lo) + ' (' + i(s.loIn).trim() + ') and ' + str(s.hi) + ' (' + i(s.hiIn).trim() + ').' : 'Only one number works.';
    return s.lo ? 'Every number above ' + str(s.lo) + ', with ' + str(s.lo) + ' itself' + i(s.loIn) + '.' : 'Every number below ' + str(s.hi) + ', with ' + str(s.hi) + ' itself' + i(s.hiIn) + '.';
  }
  function check(x) {
    var vals = Q.s.map(function (e) { return add(mul(e.a, x), e.b); });
    var ok = Q.ops.every(function (o, k) { return holds(vals[k], o, vals[k + 1]); });
    return { vals: vals, ok: ok, text: vals.map(function (f, k) { return str(f) + (k < Q.ops.length ? ' ' + Q.ops[k] + ' ' : ''); }).join('') + ' is ' + ok };
  }
  function setT(x) {
    T = x;
    var pos = val(sub(div(x, V.s), F(V.m))) * 2, c = check(x);
    $('sl').value = Math.max(0, Math.min(V.k * 2, Math.round(pos)));
    $('sl').setAttribute('aria-valuetext', R.v + ' = ' + str(x) + ', ' + (c.ok ? 'works' : 'does not work'));
    var box = $('test'); box.className = 'test ' + (c.ok ? 'ok' : 'no');
    $('tx').textContent = R.v + ' = ' + str(x);
    $('tv').textContent = c.ok ? 'works' : 'does not work';
    var sub1 = $('ts'); sub1.textContent = '';
    Q.s.forEach(function (e, k) { if (e.a.n) sub1.appendChild(node('span', '', Q.txt[k] + ' = ' + str(c.vals[k]))); });
    sub1.appendChild(node('strong', '', c.text));
    draw($('line'), R.sol, V, T, R.v);
  }
  $('sl').addEventListener('input', function () { setT(mul(add(F(V.m), F(BigInt(this.value), 2n)), V.s)); });
  $('b-in').addEventListener('click', function () { var s = R.sol, x = s.none ? null : s.lo && s.hi ? mul(add(s.lo, s.hi), F(1, 2)) : s.lo ? F(floor(s.lo) + 2n) : s.hi ? F(ceil(s.hi) - 2n) : ZERO; if (x) setT(x); });
  $('b-end').addEventListener('click', function () { var s = R.sol; setT(s.lo && s.hi && !cmp(T, s.lo) ? s.hi : s.lo || s.hi); });
  $('b-out').addEventListener('click', function () { var s = R.sol; if (s.all) return; setT(s.none ? ZERO : s.hi ? F(ceil(s.hi) + 1n) : F(floor(s.lo) - 1n)); });
  $('q').addEventListener('input', function () { run(); });
  $('qf').addEventListener('submit', function (e) { e.preventDefault(); run(); $('q').blur(); });
  $('keys').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var q = $('q'), a = q.selectionStart === null ? q.value.length : q.selectionStart, z = q.selectionEnd === null ? a : q.selectionEnd, m;
    // the sign already there is replaced when the cursor is not choosing another place
    if (document.activeElement !== q && (m = q.value.match(/<=|>=|[<>\u2264\u2265]/g)) && m.length === 1) q.value = q.value.replace(m[0], b.textContent);
    else { q.value = q.value.slice(0, a) + b.textContent + q.value.slice(z); q.focus(); q.setSelectionRange(a + 1, a + 1); }
    run();
  });
  $('keys').addEventListener('mousedown', function (e) { e.preventDefault(); });
  $('ex').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { $('q').value = b.textContent; run(); } });

  // ---- quiz: read the line ----
  var Z = null, score = 0, tries = 0;
  function rnd(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function newQ() {
    var two = Math.random() < 0.4, a = rnd(-6, 5), b = a + rnd(2, 5), all = [], i, j;
    for (i = 0; i < 2; i++) for (j = 0; j < 2; j++)
      all.push(two ? { lo: F(a), hi: F(b), loIn: !!i, hiIn: !!j } : i ? { lo: F(a), hi: null, loIn: !!j, hiIn: false } : { lo: null, hi: F(a), loIn: false, hiIn: !!j });
    var right = all[rnd(0, 3)];
    for (i = 3; i > 0; i--) { j = rnd(0, i); var t = all[i]; all[i] = all[j]; all[j] = t; }
    Z = { right: right, two: two, done: false };
    draw($('qz'), right, view(right));
    var box = $('qo'); box.textContent = '';
    all.forEach(function (s) { var b2 = node('button', '', words(s, 'x')); b2.type = 'button'; b2.sol = s; box.appendChild(b2); });
    $('qm').textContent = ''; $('qm').className = ''; $('qn').hidden = true;
  }
  function why(s, r) {
    var out = [];
    if (!Z.two && !!s.lo !== !!r.lo) out.push('The shading goes to the ' + (r.lo ? 'right, towards bigger numbers, so x is greater' : 'left, towards smaller numbers, so x is less') + '.');
    [['lo', 'loIn'], ['hi', 'hiIn']].forEach(function (k) {
      if (r[k[0]] && s[k[0]] && s[k[1]] !== r[k[1]]) out.push(r[k[1]] ? 'The dot at ' + str(r[k[0]]) + ' is filled, so ' + str(r[k[0]]) + ' is included.' : 'The circle at ' + str(r[k[0]]) + ' is open, so ' + str(r[k[0]]) + ' is not included.');
    });
    if (!Z.two && !!s.lo !== !!r.lo) { var si = s.lo ? s.loIn : s.hiIn, ri = r.lo ? r.loIn : r.hiIn; if (si !== ri) out.push(ri ? 'The dot is filled, so the end number is included.' : 'The circle is open, so the end number is not included.'); }
    return out.join(' ');
  }
  $('qo').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || Z.done) return;
    Z.done = true; tries++;
    var ok = b.sol === Z.right; if (ok) score++;
    [].forEach.call($('qo').children, function (c) { c.setAttribute('aria-disabled', 'true'); if (c.sol === Z.right) c.className = 'r'; else if (c === b) c.className = 'w'; });
    $('qm').className = ok ? 'ok' : 'no';
    $('qm').textContent = ok ? 'Right: ' + words(Z.right, 'x') + '.' : 'Not this one. ' + why(b.sol, Z.right) + ' It is ' + words(Z.right, 'x') + '.';
    $('qs').textContent = score + ' of ' + tries + ' right'; $('qn').hidden = false; $('qn').focus({ preventScroll: true });
  });
  $('qn').addEventListener('click', function () { newQ(); $('qo').firstChild.focus({ preventScroll: true }); });

  $('ask-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var t = $('ask-text').value.trim(), st = $('ask-status');
    if (!t) { st.textContent = 'Write a few words first.'; return; }
    fetch('https://ntfy.sh/colony-feedback-8b797e9bd338', { method: 'POST', body: t, headers: { Title: 'inequalities' } })
      .then(function (r) { if (!r.ok) throw 0; st.textContent = 'Sent. Thank you.'; $('ask-text').value = ''; })
      .catch(function () { st.textContent = 'Not sent. Please try again later.'; });
  });

  function fromHash() { var m = /^#q=(.+)$/.exec(location.hash); if (m) try { $('q').value = decodeURIComponent(m[1]).slice(0, 80); } catch (e) { /* bad link: keep the example */ } }
  window.addEventListener('hashchange', function () { fromHash(); run(); });
  fromHash(); run();
  if (!R) { var was = $('q').value, msg = $('err').textContent; $('q').value = '7 - 2x \u2264 1'; run(); $('q').value = was; $('err').textContent = msg; $('out').classList.add('stale'); }
  newQ();
  if (window.ResizeObserver) { var lw = 0; new ResizeObserver(function () { var w = $('line').clientWidth; if (w && w !== lw) { lw = w; if (V) draw($('line'), R.sol, V, T, R.v); draw($('qz'), Z.right, view(Z.right)); } }).observe($('line')); }
  window.ineqLab = { solve: function (t) { try { var q = read(t), r = solve(q); return { ans: words(r.sol, r.v), int: interval(r.sol), who: ints(r.sol), steps: r.steps.map(function (s) { return s.eq; }), q: q, r: r }; } catch (e) { if (e instanceof Err) return { err: e.msg }; throw e; } }, F: F, add: add, mul: mul, holds: holds, inside: inside, cmp: cmp };
})();
