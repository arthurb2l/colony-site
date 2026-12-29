/* Collision lab page script. The heavy work runs in collision-worker.js (or in small chunks here if workers are unavailable). */
(function () {
  'use strict';
  var C = window.CollisionCore;
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (v) { return Math.round(v).toLocaleString('en-US'); };
  var rate = 0, started = false;

  function big(v) {
    if (v < 1e6) return fmt(v);
    var u = [[1e15, 'quadrillion'], [1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million']];
    for (var i = 0; i < u.length; i++) if (v >= u[i][0]) { var q = v / u[i][0]; return (q < 10 ? q.toFixed(1) : Math.round(q)) + ' ' + u[i][1]; }
  }
  function dur(s) {
    if (s < 1) return 'under a second';
    if (s < 2) return 'about a second';
    if (s < 90) return Math.round(s) + ' seconds';
    if (s < 5400) return Math.round(s / 60) + ' minutes';
    if (s < 172800) return Math.round(s / 3600) + ' hours';
    if (s < 3 * 31557600) return Math.round(s / 86400) + ' days';
    var y = s / 31557600;
    if (y < 1e6) return big(y) + ' years';
    return null; /* caller writes a power of ten */
  }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); }
  function approx(v) { if (v < 100) return fmt(v); var p = Math.pow(10, Math.floor(Math.log10(v)) - 1); return big(Math.round(v / p) * p); }
  function expected(n) { return Math.sqrt(Math.PI / 2 * Math.pow(2, n)); }

  /* ---------- task runner: a Worker, or a chunked fallback on this thread ---------- */
  function Runner(onmsg) {
    this.onmsg = onmsg; this.w = null; this.dead = false;
    try { this.w = new Worker('lib/collision-worker.js'); var self = this; this.w.onmessage = function (e) { self.onmsg(e.data); }; this.w.onerror = function (e) { e.preventDefault && e.preventDefault(); self.fallback(); }; } catch (e) { this.w = null; }
    this.pending = null;
  }
  Runner.prototype.post = function (m) { this.pending = m; if (this.w) this.w.postMessage(m); else this.local(m); };
  Runner.prototype.fallback = function () { if (this.w) { this.w.terminate(); this.w = null; } if (this.pending && !this.dead) this.local(this.pending); };
  Runner.prototype.stop = function () { this.dead = true; if (this.w) this.w.terminate(); };
  Runner.prototype.local = function (m) {
    var self = this, send = function (d) { if (!self.dead) self.onmsg(d); }, t0 = performance.now();
    if (m.cmd === 'bench') {
      var k = 0, x = 7; while (performance.now() - t0 < 300) { for (var i = 0; i < 200; i++) x = C.F(x, 48); k += 200; }
      send({ type: 'bench', rate: k / ((performance.now() - t0) / 1000) }); return;
    }
    if (m.cmd === 'hunt') {
      var h = new C.Hunter(m.n), same = 0;
      (function step() {
        if (self.dead) return;
        var end = performance.now() + 40, pair;
        while (performance.now() < end) {
          pair = h.run(1024);
          if (pair) {
            if (!m.cross || (pair.a % 2) !== (pair.b % 2)) { send({ type: 'found', a: pair.a, b: pair.b, hashes: h.hashes, ms: performance.now() - t0, same: same, trails: h.trails }); return; }
            same++; send({ type: 'same', a: pair.a, b: pair.b, same: same });
          }
        }
        send({ type: 'prog', hashes: h.hashes, ms: performance.now() - t0, trails: h.trails, same: same });
        setTimeout(step, 0);
      })();
      return;
    }
    if (m.cmd === 'bday') {
      var N = Math.pow(2, m.n), ks = [], tot = 0, t = 0;
      (function step() {
        if (self.dead) return;
        var end = performance.now() + 40;
        while (t < m.trials && performance.now() < end) {
          var seen = new Map(), c = 0;
          for (;;) { var x = Math.floor(Math.random() * N), f = C.F(x, m.n); c++; var p = seen.get(f); if (p !== undefined && p !== x) break; seen.set(f, x); }
          ks.push(c); tot += c; t++;
        }
        if (t < m.trials) { send({ type: 'bprog', done: t, trials: m.trials }); setTimeout(step, 0); }
        else send({ type: 'bdone', ks: ks, hashes: tot, ms: performance.now() - t0, n: m.n });
      })();
    }
  };

  /* ---------- hunt controls ---------- */
  var bits = $('bits'), hunt = null, lastPair = null;
  function nBits() { return +bits.value; }
  function updBits() {
    var n = nBits(), N = Math.pow(2, n), e = expected(n);
    $('bitsv').textContent = n + ' bits';
    $('hexd').textContent = 'The first ' + (n / 4) + ' hex digits';
    $('space').textContent = big(N);
    var ex = $('expect'); clear(ex);
    ex.appendChild(document.createTextNode('Expected: about '));
    ex.appendChild(el('b', null, approx(e)));
    ex.appendChild(document.createTextNode(' notes for the first match' + (rate ? ', ' + (dur(e / rate) || 'ages') + ' on this device.' : '.')));
    if (!hunt && !lastPair && started) showSample();
  }
  bits.addEventListener('input', function () { lastPair = null; updBits(); });

  function stats(d) {
    $('s-h').textContent = big(d.hashes);
    $('s-t').textContent = (d.ms / 1000).toFixed(d.ms < 10000 ? 1 : 0) + ' s';
    if (d.ms > 200) $('s-r').textContent = big(d.hashes / (d.ms / 1000)) + '/s';
  }
  function busy(on) { $('go').disabled = on; $('stop').hidden = !on; if (on) $('hstats').hidden = false; bits.disabled = on; $('cross').disabled = on; $('res').classList.toggle('run', on); }

  $('go').addEventListener('click', function () {
    var n = nBits(), cross = $('cross').checked;
    lastPair = null; busy(true);
    $('msg').textContent = 'Hunting… walking from note to note and watching for two walks that meet.';
    $('s-h').textContent = '0'; $('s-t').textContent = '0 s'; $('s-r').textContent = '-';
    hunt = new Runner(function (d) {
      if (d.type === 'prog') { stats(d); }
      else if (d.type === 'same') {
        $('msg').textContent = 'Found a match, but both notes ' + (d.a % 2 ? 'give' : 'lend') + ' the bike. Hunting on for one of each (' + d.same + ' same-kind match' + (d.same > 1 ? 'es' : '') + ' so far)…';
        showPair(d.a, d.b, n, false);
      } else if (d.type === 'found') {
        stats(d); hunt.stop(); hunt = null; busy(false);
        lastPair = d; showPair(d.a, d.b, n, true, d);
      }
    });
    hunt.post({ cmd: 'hunt', n: n, cross: cross });
  });
  $('stop').addEventListener('click', function () {
    if (hunt) { hunt.stop(); hunt = null; }
    busy(false); $('msg').textContent = 'Stopped. Shorter fingerprints finish faster.';
  });

  /* ---------- drawing the two notes ---------- */
  function fillNote(pre, segs, other) {
    clear(pre);
    var diff = 0;
    segs.forEach(function (s, i) {
      if (s.slot === undefined) { pre.appendChild(document.createTextNode(s.t)); return; }
      if (s.slot === -1) { pre.appendChild(el('b', s.bit ? 'give' : 'lend', s.t)); if (other && other[i].bit !== s.bit) diff++; return; }
      if (other && other[i].bit !== s.bit) {
        var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s.t);
        if (m[1]) pre.appendChild(document.createTextNode(m[1]));
        pre.appendChild(el('mark', null, m[2]));
        if (m[3]) pre.appendChild(document.createTextNode(m[3]));
        diff++;
      }
      else pre.appendChild(document.createTextNode(s.t));
    });
    return diff;
  }
  function fillPrint(box, hex, n, lit) {
    clear(box);
    var k = lit ? n / 4 : 0;
    if (k) box.appendChild(el('b', 'm', hex.slice(0, k)));
    box.appendChild(el('span', null, hex.slice(k)));
  }
  function tag(t, x) { clear(t); t.appendChild(document.createTextNode(t.id === 'ta' ? 'Note A' : 'Note B')); t.appendChild(el('span', x % 2 ? 'give' : 'lend', x % 2 ? ' · gives' : ' · lends')); }

  function showSample() {
    var n = nBits(), N = Math.pow(2, n);
    var a = Math.floor(Math.random() * N), b = Math.floor(Math.random() * N);
    var sa = C.segments(a, n), sb = C.segments(b, n);
    fillNote($('pa'), sa, null); fillNote($('pb'), sb, null);
    tag($('ta'), a); tag($('tb'), b);
    fillPrint($('fa'), C.sha256Hex(C.text(a, n)), n, false);
    fillPrint($('fb'), C.sha256Hex(C.text(b, n)), n, false);
    $('res').classList.remove('hit');
    $('verdict').textContent = 'Two random notes: their fingerprints share nothing. Press Find a collision, and the page will mark the words that differ and light up the matching start of each fingerprint.';
  }

  function proof(ha, hb, n, a, b) {
    var k = n / 4;
    [['qa', ha, a], ['qb', hb, b]].forEach(function (r) {
      var c = $(r[0]); clear(c);
      c.appendChild(el('b', 'm', r[1].slice(0, k)));
      c.appendChild(el('span', null, r[1].slice(k)));
      var w = c.previousSibling.lastChild; w.className = r[2] % 2 ? 'give' : 'lend'; w.textContent = r[2] % 2 ? 'gives' : 'lends';
    });
    $('pq').textContent = 'Same first ' + k + ' hex digits (' + n + ' bits). The notes are shown in full below.';
  }
  function showPair(a, b, n, final, d) {
    var sa = C.segments(a, n), sb = C.segments(b, n), ta = C.text(a, n), tb = C.text(b, n);
    var diff = fillNote($('pa'), sa, sb); fillNote($('pb'), sb, sa);
    tag($('ta'), a); tag($('tb'), b);
    var ha = C.sha256Hex(ta), hb = C.sha256Hex(tb);
    fillPrint($('fa'), ha, n, true); fillPrint($('fb'), hb, n, true);
    $('res').classList.toggle('hit', !!final);
    if (!final) return;
    proof(ha, hb, n, a, b);
    var k = n / 4, ok = ta !== tb && ha.slice(0, k) === hb.slice(0, k);
    var v = $('verdict'); clear(v);
    v.appendChild(el('b', ok ? 'okc' : 'bad', ok ? 'Collision found. ' : 'Something went wrong. '));
    v.appendChild(document.createTextNode('The notes differ in ' + diff + ' places, yet the first ' + k + ' hex digits (' + n + ' bits) of their SHA-256 fingerprints are the same. '));
    var chk = el('span', 'chk', 'Checking with your browser’s built-in SHA-256…'); v.appendChild(chk);
 if (d.example) $('msg').textContent = 'This pair was found by this page’s own code before you arrived. Press Find a collision to hunt for a fresh pair on your device.';
    else $('msg').textContent = 'Found after ' + big(d.hashes) + ' notes in ' + (d.ms / 1000).toFixed(1) + ' s. The square-root rule predicted about ' + approx(expected(n)) + ' for the first match' + (d.same ? '; ' + d.same + ' same-kind match' + (d.same > 1 ? 'es' : '') + ' came first.' : '.');
    verify(ta, tb, k).then(function (r) {
      chk.textContent = r === null ? 'Your browser has no built-in SHA-256 here (it needs a secure page), so this used the page’s own code only.' :
        r ? 'Your browser’s built-in SHA-256 agrees ✓' : 'Your browser’s built-in SHA-256 disagrees ✗. Please tell us.';
      chk.className = 'chk ' + (r ? 'okc' : r === null ? '' : 'bad');
    });
  }
  function verify(ta, tb, k) {
    if (!(window.crypto && crypto.subtle && window.TextEncoder)) return Promise.resolve(null);
    var enc = new TextEncoder(), hx = function (buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); };
    return Promise.all([crypto.subtle.digest('SHA-256', enc.encode(ta)), crypto.subtle.digest('SHA-256', enc.encode(tb))])
      .then(function (r) { var a = hx(r[0]), b = hx(r[1]); return a === C.sha256Hex(ta) && b === C.sha256Hex(tb) && a.slice(0, k) === b.slice(0, k); }, function () { return null; });
  }

  /* ---------- birthday experiment ---------- */
  var bn = 20, bRun = null, NS = 'http://www.w3.org/2000/svg';
  function sv(tag, at, txt) { var e = document.createElementNS(NS, tag); for (var k in at) e.setAttribute(k, at[k]); if (txt != null) e.textContent = txt; return e; }
  function drawHist(n, ks) {
    var svg = $('hist'); while (svg.lastChild && svg.lastChild.tagName !== 'desc') svg.removeChild(svg.lastChild);
    var N = Math.pow(2, n), T = 200, xmax = 3.6 * Math.sqrt(N), B = 30, bw = xmax / B;
    var L = 46, R = 628, Tp = 14, Bt = 262, W = R - L, H = Bt - Tp;
    var cnt = new Array(B).fill(0); if (ks) ks.forEach(function (k) { cnt[Math.min(B - 1, Math.floor(k / bw))]++; });
    var pdf = function (k) { return k / N * Math.exp(-k * k / (2 * N)); };
    var peak = T * bw * pdf(Math.sqrt(N)), ymax = Math.max(peak * 1.15, Math.max.apply(null, cnt) * 1.1, 1);
    var X = function (k) { return L + k / xmax * W; }, Y = function (c) { return Bt - c / ymax * H; };
    var step = ymax > 40 ? 10 : 5;
    for (var g = 0; g <= ymax; g += step) { svg.appendChild(sv('line', { x1: L, x2: R, y1: Y(g), y2: Y(g), class: 'grid' })); svg.appendChild(sv('text', { x: L - 8, y: Y(g) + 5, class: 'ax', 'text-anchor': 'end' }, g)); }
    for (var i = 0; i < B; i++) if (cnt[i]) svg.appendChild(sv('rect', { x: X(i * bw) + 1, y: Y(cnt[i]), width: Math.max(1, W / B - 2), height: Bt - Y(cnt[i]), class: 'bar', rx: 2 }));
    var d = ''; for (var j = 0; j <= 120; j++) { var k = xmax * j / 120; d += (j ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(T * bw * pdf(k)).toFixed(1); }
    svg.appendChild(sv('path', { d: d, class: 'curve' }));
    var sq = Math.sqrt(N);
    [1, 2, 3].forEach(function (m) { svg.appendChild(sv('text', { x: X(m * sq), y: 290, class: 'ax', 'text-anchor': 'middle' }, m === 1 ? '√N = ' + fmt(sq) : m + '√N')); svg.appendChild(sv('line', { x1: X(m * sq), x2: X(m * sq), y1: Bt, y2: Bt + 6, class: 'tick' })); });
    svg.appendChild(sv('line', { x1: L, x2: R, y1: Bt, y2: Bt, class: 'base' }));
    svg.appendChild(sv('text', { x: 0, y: 0, class: 'ax', transform: 'translate(12 ' + (Tp + H / 2) + ') rotate(-90)', 'text-anchor': 'middle' }, 'hunts'));
    if (!ks) svg.appendChild(sv('text', { x: R - 4, y: Tp + 22, class: 'empty', 'text-anchor': 'end' }, 'Run the hunts to fill in the bars'));
  }
  function updB() {
    var N = Math.pow(2, bn);
    $('b-pre').textContent = fmt(Math.sqrt(2 * Math.LN2 * N)); $('b-N').textContent = fmt(N); $('b-med').textContent = '-';
    $('bp').textContent = ''; drawHist(bn, null);
  }
  Array.prototype.forEach.call(document.querySelectorAll('#bseg button'), function (b) {
    b.addEventListener('click', function () {
      if (bRun) return;
      Array.prototype.forEach.call(document.querySelectorAll('#bseg button'), function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      bn = +b.getAttribute('data-n'); updB();
    });
  });
  $('bgo').addEventListener('click', function () {
    if (bRun) return;
    $('bgo').disabled = true; $('bp').textContent = 'Running…';
    var n = bn;
    bRun = new Runner(function (d) {
      if (d.type === 'bprog') $('bp').textContent = d.done + ' of ' + d.trials + ' hunts';
      else if (d.type === 'bdone') {
        bRun.stop(); bRun = null; $('bgo').disabled = false;
        var s = d.ks.slice().sort(function (x, y) { return x - y; }), med = (s[99] + s[100]) / 2;
        $('b-med').textContent = fmt(med);
        $('bp').textContent = '200 hunts, ' + big(d.hashes) + ' notes in ' + (d.ms / 1000).toFixed(1) + ' s. Checking every pair would need up to ' + big(Math.pow(2, n)) + ' notes per hunt.';
        drawHist(n, d.ks);
      }
    });
    bRun.post({ cmd: 'bday', n: n, trials: 200 });
  });

  /* ---------- the "why is it safe" table ---------- */
  function sup(parent, base, exp) { parent.appendChild(document.createTextNode(base)); parent.appendChild(el('sup', null, exp)); }
  function fillSafe() {
    var tb = $('safe'); clear(tb);
    [48, 64, 80, 128, 160, 256].forEach(function (n) {
      var tr = el('tr'), e = expected(n), t = e / rate;
      tr.appendChild(el('th', null, n + ' bits' + (n === 48 ? ' (this page’s longest)' : n === 256 ? ' (full SHA-256)' : '')));
      tr.lastChild.setAttribute('scope', 'row');
      var c2 = el('td'); sup(c2, '1.25 × 2', String(n / 2)); if (e < 1e15) c2.appendChild(document.createTextNode(' (' + big(e) + ')')); tr.appendChild(c2);
      var c3 = el('td'), dd = dur(t);
      if (dd) c3.textContent = dd; else { var y = t / 31557600, p = Math.floor(Math.log10(y)); sup(c3, 'about ' + (y / Math.pow(10, p)).toFixed(1) + ' × 10', String(p)); c3.appendChild(document.createTextNode(' years')); }
      if (n === 256) tr.className = 'full';
      tr.appendChild(c3); tb.appendChild(tr);
    });
    $('rate2').textContent = 'this device’s speed, about ' + big(rate) + ' notes a second';
  }

  /* ---------- start ---------- */
  $('self').textContent = C.SELFTEST ? 'Self-test: this page’s SHA-256 matches the published answers for "abc" and the empty text.' : 'Self-test failed: this page’s SHA-256 does not match the published answers. Results below cannot be trusted.';
  $('self').className = 'self ' + (C.SELFTEST ? 'okc' : 'bad');
  updBits(); updB();
  showPair(608487866568, 383482677575, 40, true, { example: true }); lastPair = { example: true }; started = true;
  var bench = new Runner(function (d) { if (d.type === 'bench') { bench.stop(); rate = d.rate; updBits(); fillSafe(); } });
  bench.post({ cmd: 'bench' });
})();
