/* Does it fold into a cube? Every pattern of six squares is generated and folded here; no answers are typed in. */
(function () {
'use strict';
var $ = function (id) { return document.getElementById(id); };
var CALM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
var DIR = [['r', 1, 0], ['d', 0, 1], ['l', -1, 0], ['u', 0, -1]];
function neg(v) { return v.map(function (a) { return -a; }); }
function has(s, x, y) { for (var i = 0; i < s.length; i++) if (s[i][0] === x && s[i][1] === y) return i; return -1; }

/* ---------- every way to join six squares ---------- */
function plain(s) { /* one name for all turned and flipped copies */
  var best = null;
  for (var k = 0; k < 8; k++) {
    var t = s.map(function (p) { var x = k & 4 ? -p[0] : p[0], y = p[1]; for (var r = 0; r < (k & 3); r++) { var q = x; x = -y; y = q; } return [x, y]; });
    var mx = Math.min.apply(null, t.map(function (p) { return p[0]; })), my = Math.min.apply(null, t.map(function (p) { return p[1]; }));
    var n = t.map(function (p) { return (p[0] - mx) + ',' + (p[1] - my); }).sort().join(' ');
    if (best === null || n < best) best = n;
  }
  return best;
}
function read(n) { return n.split(' ').map(function (p) { return p.split(',').map(Number); }); }
function patterns() {
  var set = { '0,0': 1 };
  for (var k = 0; k < 5; k++) {
    var more = {};
    Object.keys(set).forEach(function (n) { var s = read(n); s.forEach(function (p) { DIR.forEach(function (d) { var x = p[0] + d[1], y = p[1] + d[2]; if (has(s, x, y) < 0) more[plain(s.concat([[x, y]]))] = 1; }); }); });
    set = more;
  }
  return Object.keys(set);
}

/* ---------- folding: follow which way each square faces once the folds are made ---------- */
function plan(s) {
  var root = 0, most = -1;
  s.forEach(function (p, i) { var c = DIR.filter(function (d) { return has(s, p[0] + d[1], p[1] + d[2]) >= 0; }).length; if (c > most) { most = c; root = i; } });
  var at = {}, order = [root], kids = [], side = {}, hit = [];
  at[root] = { n: [0, 0, 1], r: [1, 0, 0], d: [0, 1, 0] };
  for (var h = 0; h < order.length; h++) {
    var i = order[h], a = at[i], k = a.n.join();
    if (side[k] !== undefined) hit.push(i); else side[k] = i;
    DIR.forEach(function (d) {
      var j = has(s, s[i][0] + d[1], s[i][1] + d[2]); if (j < 0 || at[j]) return;
      at[j] = d[0] === 'r' ? { n: a.r, r: neg(a.n), d: a.d } : d[0] === 'l' ? { n: neg(a.r), r: a.n, d: a.d } : d[0] === 'd' ? { n: a.d, r: a.r, d: neg(a.n) } : { n: neg(a.d), r: a.r, d: a.n };
      order.push(j); kids.push([i, j, d[0]]);
    });
  }
  return { root: root, at: at, kids: kids, hit: hit, ok: hit.length === 0 };
}

/* ---------- the stage ---------- */
var box = $('fold'), net = $('net3'), amt = $('amt'), cur = null, el = [], raf = 0, ry = 0, rx = 0;
function build(s) {
  cur = { s: s, p: plan(s) }; el = []; net.textContent = ''; ry = rx = 0;
  s.forEach(function (_, i) { el[i] = document.createElement('div'); el[i].appendChild(document.createElement('i')); });
  net.appendChild(el[cur.p.root]);
  cur.p.kids.forEach(function (k) { el[k[1]].className = k[2]; el[k[0]].appendChild(el[k[1]]); });
  fit(); fold(0);
}
function fit() {
  if (!cur) return;
  var xs = cur.s.map(function (p) { return p[0]; }), ys = cur.s.map(function (p) { return p[1]; }), o = cur.s[cur.p.root];
  var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
  var W = box.clientWidth, H = box.clientHeight, side = Math.min((W - 16) / (x1 - x0 + 1), H * 0.84 / (y1 - y0 + 1), 124);
  net.style.setProperty('--s', side.toFixed(1) + 'px');
  net.style.setProperty('--ox', (x0 + x1) / 2 - o[0]); net.style.setProperty('--oy', (y0 + y1) / 2 - o[1]);
  net.style.setProperty('--grow', (Math.min(150, H * 0.5) / side - 1).toFixed(3));
}
function fold(f) { net.style.setProperty('--f', f.toFixed(4)); amt.value = Math.round(f * 100); amt.style.setProperty('--v', amt.value + '%'); }
function turn() { net.style.setProperty('--ry', ry.toFixed(1) + 'deg'); net.style.setProperty('--rx', rx.toFixed(1) + 'deg'); }
function show() { /* opposite faces share a colour; a square that lands on a taken face is striped red */
  cur.s.forEach(function (_, i) { var n = cur.p.at[i].n; el[i].classList.add('k' + (n[2] ? 0 : n[0] ? 1 : 2)); if (cur.p.hit.indexOf(i) >= 0) el[i].classList.add('hit'); });
  $('slide').className = ''; amt.disabled = false;
  cancelAnimationFrame(raf); turn();
  if (CALM) { fold(1); return; }
  var t0 = null;
  (function step(now) {
    if (now !== undefined) { if (t0 === null) t0 = now; var k = Math.min(1, Math.max(0, now - t0 - 250) / 1900); fold(k < 0.5 ? 2 * k * k : 1 - Math.pow(2 - 2 * k, 2) / 2); if (k >= 1) return; }
    raf = requestAnimationFrame(step);
  })();
}
amt.addEventListener('input', function () { cancelAnimationFrame(raf); fold(amt.value / 100); });
var drag = null;
box.addEventListener('pointerdown', function (e) { drag = [e.clientX, e.clientY]; try { box.setPointerCapture(e.pointerId); } catch (x) { /* old browser */ } });
box.addEventListener('pointermove', function (e) { if (!drag || amt.disabled) return; ry += (e.clientX - drag[0]) * 0.6; rx = Math.max(-60, Math.min(85, rx - (e.clientY - drag[1]) * 0.5)); drag = [e.clientX, e.clientY]; turn(); });
['pointerup', 'pointercancel'].forEach(function (n) { box.addEventListener(n, function () { drag = null; }); });

/* ---------- the quiz ---------- */
var ALL = patterns().map(read), GOOD = ALL.filter(function (s) { return plan(s).ok; }), BAD = ALL.filter(function (s) { return !plan(s).ok; });
function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function spin(s) { /* show it a random way round, but never taller than wide */
  var fx = Math.random() < 0.5, fy = Math.random() < 0.5, w = Math.max.apply(null, s.map(function (p) { return p[0]; })), h = Math.max.apply(null, s.map(function (p) { return p[1]; }));
  return s.map(function (p) { var x = fx ? w - p[0] : p[0], y = fy ? h - p[1] : p[1]; return h > w ? [y, x] : [x, y]; });
}
var deck = [], log = [], at = 0, right = 0, done = false, first = true;
function deal() {
  deck = shuffle(GOOD.concat(shuffle(BAD.slice()).slice(0, GOOD.length))); at = right = 0; log = [];
  if (first) { /* open with the staircase: it looks wrong and is right */
    var k = plain([[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [3, 2]]), i = deck.findIndex(function (s) { return plain(s) === k; }); deck.unshift(deck.splice(i, 1)[0]); first = false;
  }
  ask();
}
function pips() { $('pips').innerHTML = deck.map(function (_, i) { return '<li class="' + (i < log.length ? (log[i] ? 'y' : 'n') : i === at ? 'now' : '') + '"></li>'; }).join(''); }
function press(b) { document.querySelectorAll('.nets button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); }
function ask() {
  done = false; press(null); build(spin(deck[at]));
  box.setAttribute('aria-label', 'Six squares. ' + words(cur.s));
  $('slide').className = 'wait'; amt.disabled = true;
  $('nq-n').textContent = 'Pattern ' + (at + 1) + ' of ' + deck.length; $('nq-score').textContent = right + ' right';
  $('nq-h').textContent = 'Does it fold into a cube?'; pips();
  $('nq-ask').hidden = false; $('nq-next').hidden = true;
  ['nq-yes', 'nq-no'].forEach(function (n) { $(n).disabled = false; $(n).className = ''; });
  $('nq-say').textContent = at ? 'Picture one square as the base, then fold the others up around it.' : 'Picture one square as the base, then fold the others up around it. Answer to watch it happen.';
}
function words(s) { /* the pattern read out row by row */
  var out = [], h = Math.max.apply(null, s.map(function (p) { return p[1]; }));
  for (var y = 0; y <= h; y++) out.push('Row ' + (y + 1) + ': columns ' + s.filter(function (p) { return p[1] === y; }).map(function (p) { return p[0] + 1; }).sort().join(', '));
  return out.join('. ') + '.';
}
function why(p) {
  if (p.ok) return 'All six squares land on different faces. Squares of the same colour end up opposite each other.';
  var n = p.hit.length;
  return (n === 1 ? 'The striped square lands on a face that is already covered, so one side of the cube stays open.' : 'The ' + n + ' striped squares land on faces that are already covered, so ' + n + ' sides of the cube stay open.');
}
function answer(yes) {
  if (done) return; done = true;
  var p = cur.p, hit = yes === p.ok; if (hit) right++; log.push(hit); pips();
  $('nq-yes').disabled = $('nq-no').disabled = true;
  $(p.ok ? 'nq-yes' : 'nq-no').className = 'right'; if (!hit) $(yes ? 'nq-yes' : 'nq-no').className = 'wrong';
  $('nq-h').textContent = hit ? (p.ok ? 'Right, it folds' : 'Right, it does not fold') : (p.ok ? 'It does fold' : 'It does not fold');
  $('nq-say').textContent = why(p);
  $('nq-score').textContent = right + ' right';
  var last = at === deck.length - 1;
  if (last) $('nq-say').textContent += ' That was the last one: you got ' + right + ' of ' + deck.length + '.';
  $('nq-next').textContent = last ? 'Play again' : 'Next pattern'; $('nq-next').hidden = false;
  $('nq-next').focus({ preventScroll: true }); /* the two answer buttons are now off */
  show();
}
$('nq-yes').addEventListener('click', function () { answer(true); });
$('nq-no').addEventListener('click', function () { answer(false); });
document.addEventListener('keydown', function (e) {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || $('nq-ask').hidden || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  var k = e.key.toLowerCase(); if (k === 'y' || k === 'n') answer(k === 'y');
});
$('nq-next').addEventListener('click', function () {
  if (!done) { ask(); } /* back from the gallery: same question again */
  else if (++at >= deck.length) deal(); else ask();
  $('nq-yes').focus({ preventScroll: true });
});
document.querySelector('.eleven').addEventListener('click', function (e) {
  var b = e.target.closest('button'); if (!b) return;
  build(read(b.dataset.n)); press(b);
  box.setAttribute('aria-label', 'A net of a cube. ' + words(cur.s));
  $('nq-ask').hidden = true; $('nq-h').textContent = 'One of the 11 nets'; $('nq-say').textContent = why(cur.p);
  $('nq-next').textContent = 'Back to the quiz'; $('nq-next').hidden = false;
  $('quiz').scrollIntoView({ behavior: CALM ? 'auto' : 'smooth', block: 'start' }); show();
});
if (window.ResizeObserver) new ResizeObserver(fit).observe(box); else window.addEventListener('resize', fit);
deal();
window.netQuiz = { ALL: ALL, GOOD: GOOD, build: build, show: show, fold: fold, answer: answer, plan: plan };
})();
