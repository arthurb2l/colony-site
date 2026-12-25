/* Busy beaver lab: page logic. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var L = BB.L, worker = null, lastMsg = null;
  function local() {
    return { postMessage: function (d) { setTimeout(function () { BB.handle(d, function (m) { onMsg({ data: m }); }); }, 30); } };
  }
  try {
    worker = new Worker('lib/bb-worker.js');
    worker.addEventListener('message', onMsg);
    worker.addEventListener('error', function () { worker = local(); if (lastMsg) worker.postMessage(lastMsg); });
  } catch (e) { worker = local(); }
  function send(d) { lastMsg = d; worker.postMessage(d); }
  var RECORD = { 2: 6, 3: 21, 4: 107, 5: 47176870 };
  var n = 3, t = [], runId = 0, timer = 0, lastPic = null, userEdited = false;
  var fmt = function (x) { return Math.round(x).toLocaleString('en-US'); };

  function blank(k) { var a = []; for (var i = 0; i < 2 * k; i++) a.push([1, 1, 0]); a[1] = null; return a; }

  /* ---------- rule editor ---------- */
  function buildRules() {
    var box = $('#rules'); box.textContent = '';
    for (var s = 0; s < n; s++) {
      var row = document.createElement('div'); row.className = 'srow';
      var tag = document.createElement('span'); tag.className = 'stag'; tag.textContent = L[s];
      tag.setAttribute('aria-label', 'State ' + L[s]); row.appendChild(tag);
      for (var b = 0; b < 2; b++) {
        var cell = document.createElement('div'); cell.className = 'rule'; cell.dataset.i = 2 * s + b;
        var cap = document.createElement('span'); cap.className = 'rcap'; cap.textContent = 'reads ' + b;
        cap.setAttribute('aria-hidden', 'true');
        cell.appendChild(cap);
        ['w', 'm', 'x'].forEach(function (part) {
          var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'rp rp-' + part; btn.dataset.p = part;
          cell.appendChild(btn);
        });
        row.appendChild(cell);
      }
      box.appendChild(row);
    }
    paintRules();
  }
  function paintRules() {
    var cells = document.querySelectorAll('#rules .rule');
    for (var c = 0; c < cells.length; c++) {
      var i = +cells[c].dataset.i, e = t[i], st = L[i >> 1], rd = i & 1;
      var bw = cells[c].querySelector('.rp-w'), bm = cells[c].querySelector('.rp-m'), bx = cells[c].querySelector('.rp-x');
      cells[c].classList.toggle('halt', !e);
      bw.textContent = e ? String(e[0]) : '1'; bw.disabled = !e;
      bm.textContent = e ? (e[1] > 0 ? '→' : '←') : '—'; bm.disabled = !e;
      bx.textContent = e ? L[e[2]] : 'Halt';
      bw.setAttribute('aria-label', 'In ' + st + ' reading ' + rd + ': write ' + (e ? e[0] : 1) + '. Tap to change.');
      bm.setAttribute('aria-label', 'In ' + st + ' reading ' + rd + ': ' + (e ? 'move ' + (e[1] > 0 ? 'right' : 'left') : 'no move, it halts'));
      bx.setAttribute('aria-label', 'In ' + st + ' reading ' + rd + ': ' + (e ? 'go to state ' + L[e[2]] : 'halt') + '. Tap to change.');
    }
    $('#code').textContent = BB.format(n, t);
  }
  $('#rules').addEventListener('click', function (ev) {
    var btn = ev.target.closest('.rp'); if (!btn || btn.disabled) return;
    var i = +btn.closest('.rule').dataset.i, e = t[i], p = btn.dataset.p;
    if (p === 'w') e[0] ^= 1;
    else if (p === 'm') e[1] = -e[1];
    else {
      if (!e) t[i] = [1, 1, 0];
      else if (e[2] + 1 < n) e[2]++;
      else t[i] = null;
    }
    userEdited = true; paintRules(); schedule();
  });

  function setStates(k, table) {
    n = k; t = table || blank(k);
    var bs = document.querySelectorAll('#nstates button');
    for (var i = 0; i < bs.length; i++) bs[i].setAttribute('aria-pressed', String(+bs[i].dataset.n === n));
    buildRules(); schedule(0);
  }
  $('#nstates').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    userEdited = true; setStates(+b.dataset.n);
  });
  document.querySelector('.presets').addEventListener('click', function (ev) {
    var b = ev.target.closest('button[data-m]'); if (!b) return;
    load(b.dataset.m, false);
  });
  function load(code, edited) {
    var m = BB.parse(code); if (!m) return false;
    userEdited = !!edited;
    setStates(m.n, m.t);
    return true;
  }

  /* ---------- running ---------- */
  function schedule(delay) {
    clearTimeout(timer);
    timer = setTimeout(go, delay === undefined ? 120 : delay);
    try { history.replaceState(null, '', '#m=' + BB.format(n, t)); } catch (e) {}
  }
  function go() {
    runId++;
    var big = n >= 4;
    $('#verdict').textContent = big ? 'Running… (the 5-state champion takes a second or two)' : 'Running…';
    $('#verdict').className = 'verdict';
    var cv = $('#st'), w = Math.max(240, Math.round(cv.clientWidth || 600));
    send({ cmd: 'run', id: runId, n: n, t: t.map(function (e) { return e && e.slice(); }), limit: big ? 60000000 : 100000, rows: 320, cols: Math.min(600, w) });
  }

  function onMsg(ev) {
    var d = ev.data;
    if (d.cmd === 'run') { if (d.id === runId) showRun(d); }
    else if (d.cmd === 'progress') showCounts(d.counts);
    else if (d.cmd === 'search') showSearch(d);
  }

  function showRun(d) {
    var i = d.info, v = $('#verdict'), msg, cls = 'verdict ';
    var hasHalt = t.some(function (e) { return !e; });
    if (d.verdict === 'halt') {
      cls += 'ok';
      msg = 'It stops after ' + fmt(i.steps) + (i.steps === 1 ? ' step' : ' steps') + ', leaving ' + fmt(i.ones) + ' ones on the tape.';
    } else if (!hasHalt) { cls += 'no'; msg = 'It never stops: no rule says Halt, so there is nothing to stop it.'; }
    else if (d.verdict === 'cycler') { cls += 'no'; msg = 'It never stops: after a while the tape and head come back exactly as before, so it loops forever.'; }
    else if (d.verdict === 'translated') { cls += 'no'; msg = 'It never stops: it repeats the same moves, one step further out each time, and drifts away forever.'; }
    else if (d.verdict === 'backward') { cls += 'no'; msg = 'It never stops: working backwards from each Halt rule, every path dies out, so a Halt can never be reached.'; }
    else if (d.verdict === 'cps') { cls += 'no'; msg = 'It never stops: the few patterns that can ever appear near the head form a closed set with no Halt in it.'; }
    else { cls += 'q'; msg = 'Still running after ' + fmt(i.steps) + ' steps, and none of this page’s four checks can prove that it never stops.'; }
    v.className = cls; v.textContent = msg;
    lastPic = d.pic; draw();
    var p = d.pic, cap = '';
    cap += p.every <= 1 ? 'Each row is one step. ' : 'Each row is about every ' + fmt(p.every) + ' steps; brighter means more 1s. ';
    cap += 'The tape shown is ' + fmt(p.width) + ' cells wide.';
    if (d.verdict === 'halt' && d.ms > 50) cap += ' Your browser ran it in ' + (d.ms / 1000).toFixed(2) + ' s.';
    $('#cap').textContent = cap;
    goal(d);
  }
  function goal(d) {
    var g = $('#goal'), rec = RECORD[n];
    if (!userEdited || n > 3) {
      g.textContent = n > 3 ? 'This is the ' + n + '-state champion: ' + fmt(rec) + ' steps. Switch to 2 or 3 states to build your own.' : 'Change any rule and try to beat ' + rec + ' steps with ' + n + ' states.';
      g.className = 'goal'; return;
    }
    var key = 'bblab:best:' + n, best = 0;
    try { best = +localStorage.getItem(key) || 0; } catch (e) {}
    if (d.verdict === 'halt' && d.info.steps > best) { best = d.info.steps; try { localStorage.setItem(key, best); } catch (e) {} }
    var s = d.verdict === 'halt' ? d.info.steps : 0;
    if (s >= rec) { g.textContent = s + ' steps: you matched the busy beaver for ' + n + ' states. Nothing with ' + n + ' states can beat it.'; g.className = 'goal win'; }
    else g.textContent = (d.verdict === 'halt' ? 'This one: ' + s + ' steps. ' : '') + 'Your best: ' + best + ' of ' + rec + ' possible with ' + n + ' states.';
    if (s < rec) g.className = 'goal';
  }

  function draw() {
    var p = lastPic; if (!p) return;
    var cv = $('#st'), dpr = Math.min(2, window.devicePixelRatio || 1);
    var W = cv.clientWidth, Hmax = window.innerWidth <= 700 ? (p.exact ? 560 : 340) : Math.min(Math.round(window.innerHeight * 0.62), 460);
    var gut = 46, top = 22, padB = 8, aw = W - gut - 8, ah = Hmax - top - padB;
    var cw, rh;
    if (p.exact) { var rh0 = Math.min(34, ah / p.rows); cw = Math.max(2, Math.floor(Math.min(34, aw / p.cols, Math.max(rh0 * 4, 8)))); rh = Math.min(cw, rh0); }
    else { cw = aw / p.cols; rh = Math.min(6, ah / p.rows); }
    var H = p.exact ? Math.max(200, Math.round(top + rh * p.rows + padB)) : Hmax;
    cv.style.height = H + 'px';
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#070c1a'; g.fillRect(0, 0, W, H);
    var x0 = gut + (aw - cw * p.cols) / 2, y0 = top;
    var gap = p.exact && rh > 6 ? 1 : 0, cell = Math.min(cw, rh);
    /* axis: step numbers down the left, tape label along the top */
    g.font = '600 12px ui-monospace,Menlo,monospace'; g.textBaseline = 'middle';
    g.fillStyle = '#a3aedb'; g.textAlign = 'center';
    g.fillText('← tape →', x0 + cw * p.cols / 2, 10);
    g.textAlign = 'right'; g.fillText('step', gut - 8, 10);
    var tick = Math.max(1, Math.ceil(18 / rh)), nice = [1, 2, 5, 10, 20, 25, 50, 100];
    for (var q = 0; q < nice.length; q++) if (nice[q] >= tick) { tick = nice[q]; break; }
    g.strokeStyle = '#1b2547'; g.lineWidth = 1;
    for (var r = 0; r < p.rows; r += tick) {
      var yy = y0 + r * rh + rh / 2, lab = Math.round(r * p.every);
      g.fillStyle = '#a3aedb';
      g.fillText(lab >= 1e6 ? (lab / 1e6).toFixed(lab >= 1e7 ? 0 : 1) + 'M' : lab >= 1e4 ? Math.round(lab / 1e3) + 'k' : String(lab), gut - 8, yy);
      g.beginPath(); g.moveTo(gut - 4, Math.round(yy) + .5); g.lineTo(x0 - 3, Math.round(yy) + .5); g.stroke();
    }
    var SL = 'ABCDE';
    for (r = 0; r < p.rows; r++) {
      var base = r * p.cols, y = y0 + r * rh;
      if (p.exact) { g.fillStyle = '#10182f'; g.fillRect(x0, y, cw * p.cols - gap, rh - gap); }
      for (var c = 0; c < p.cols; c++) {
        var v = p.img[base + c]; if (!v) continue;
        g.fillStyle = p.exact ? '#ffb454' : 'rgba(255,180,84,' + (0.25 + 0.75 * v / 255).toFixed(3) + ')';
        g.fillRect(x0 + c * cw, y, Math.max(1, cw - gap), Math.max(1, rh - gap));
      }
      if (p.heads[r] >= 0) {
        var hx = x0 + p.heads[r] * cw;
        if (p.exact && cell >= 8) {
          g.strokeStyle = '#5ad1ff'; g.lineWidth = Math.max(1.5, cell / 10);
          g.strokeRect(hx + g.lineWidth / 2, y + g.lineWidth / 2, cw - gap - g.lineWidth, rh - gap - g.lineWidth);
          var s = p.states ? p.states[r] : 0;
          if (cell >= 14) {
            g.font = '800 ' + Math.round(cell * 0.6) + 'px system-ui,sans-serif'; g.textAlign = 'center';
            var lit = p.img[base + p.heads[r]];
            g.fillStyle = lit ? '#0b1020' : '#5ad1ff';
            g.fillText(s < 0 ? '■' : SL.charAt(s), hx + (cw - gap) / 2, y + (rh - gap) / 2 + 1);
          }
        } else { g.fillStyle = '#5ad1ff'; g.fillRect(hx - 1, y, Math.max(3, cw), Math.max(2, rh)); }
      }
    }
  }
  var rz = 0;
  window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(draw, 100); });

  /* ---------- full search ---------- */
  function showCounts(c) {
    var lis = document.querySelectorAll('#kinds li');
    for (var i = 0; i < lis.length; i++) lis[i].querySelector('b').textContent = fmt(c[lis[i].dataset.k] || 0);
  }
  $('#sbtn').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    var bs = document.querySelectorAll('#sbtn button');
    for (var i = 0; i < bs.length; i++) bs[i].disabled = true;
    showCounts({});
    $('#sres').textContent = 'Searching every ' + b.dataset.n + '-state machine…';
    $('#stime').textContent = '';
    send({ cmd: 'search', n: +b.dataset.n });
  });
  function showSearch(d) {
    showCounts(d.counts);
    var bs = document.querySelectorAll('#sbtn button');
    for (var i = 0; i < bs.length; i++) bs[i].disabled = false;
    $('#stime').textContent = fmt(d.leaves) + ' machines in ' + (d.ms / 1000).toFixed(1) + ' s';
    var box = $('#sres'); box.textContent = '';
    var p1 = document.createElement('p');
    p1.append('The longest run that stops: ', strong(d.best.steps + ' steps'), '. ');
    p1.appendChild(loadBtn(d.best.s, 'Load it'));
    p1.append(' Most ones left: ', strong(String(d.bestOnes.ones)), '. ');
    p1.appendChild(loadBtn(d.bestOnes.s, 'Load it'));
    box.appendChild(p1);
    var p2 = document.createElement('p');
    if (!d.holdouts.length) {
      p2.textContent = 'Every machine is settled: each one either stopped or was proved to run forever. So the busy beaver for ' + d.n + ' states really is ' + d.best.steps + ' steps, and your browser just proved it.';
      p2.className = 'win';
      box.appendChild(p2);
    } else {
      p2.textContent = 'Every machine but ' + d.holdouts.length + ' is settled. The holdouts below ran 4,000 steps without stopping, but these four quick checks cannot prove they never will. Lin and Radó proved in 1965 that no 3-state machine that stops can run past 21 steps, so these never stop either. Load one and watch it count.';
      box.appendChild(p2);
      var wrap = document.createElement('div'); wrap.className = 'holds';
      d.holdouts.forEach(function (s, k) { wrap.appendChild(loadBtn(s, 'Holdout ' + (k + 1))); });
      box.appendChild(wrap);
    }
  }
  function strong(s) { var b = document.createElement('strong'); b.textContent = s; return b; }
  function loadBtn(s, label) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'mini'; b.textContent = label; b.title = s;
    b.addEventListener('click', function () { load(s, true); $('.lab').scrollIntoView ? window.scrollTo({ top: $('.lab').getBoundingClientRect().top + window.scrollY - 10, behavior: 'smooth' }) : 0; });
    return b;
  }

  /* ---------- start ---------- */
  var h = location.hash.match(/m=([0-9A-Z_]+)/);
  if (!(h && load(h[1], true))) load('1RB1RZ_1LB0RC_1LC1LA', false);
})();
