(function () {
  'use strict';
  var EXAM = 30, LATER = 60, LAST_DAY = 29, THRESH = 0.35, BOOST = 3;
  var GOAL_EXAM = 0.9, GOAL_LATER = 0.5;
  var W = 720, H = 300, L = 40, R = 14, T = 40, B = 34;
  var NS = 'http://www.w3.org/2000/svg';
  var $ = function (id) { return document.getElementById(id); };
  var svg = $('chart');
  var plan = [];
  var maxN = 5;
  var KEY = 'forgetting-curve-v1';

  // One review step: returns the new strength and whether it was remembered.
  function step(S, gap) {
    var r = Math.exp(-gap / S);
    if (r >= THRESH) return { S: S * (1 + BOOST * (1 - r)), r: r, ok: true };
    return { S: 1, r: r, ok: false };
  }
  function simulate(days) {
    var S = 1, last = 0, steps = [];
    days.forEach(function (d) {
      var gap = d - last, before = S, s = step(S, gap);
      steps.push({ day: d, gap: gap, r: s.r, ok: s.ok, before: before, after: s.S });
      S = s.S; last = d;
    });
    return { steps: steps, S: S, last: last,
      exam: Math.exp(-(EXAM - last) / S), later: Math.exp(-(LATER - last) / S) };
  }
  // Recall at time t (days) for a plan.
  function recallAt(steps, t) {
    var S = 1, last = 0;
    for (var i = 0; i < steps.length && steps[i].day <= t; i++) { S = steps[i].after; last = steps[i].day; }
    return Math.exp(-(t - last) / S);
  }

  var x = function (d) { return L + (W - L - R) * d / LATER; };
  var y = function (p) { return T + (H - T - B) * (1 - p); };
  function el(name, attrs, parent) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    (parent || svg).appendChild(e);
    return e;
  }
  function pct(p) { var v = p * 100; if (v > 0 && v < 0.05) return 'under 0.1%'; return (v >= 10 || v === 0 ? Math.round(v) : v.toFixed(1)) + '%'; }

  function fit() {
    var narrow = (svg.clientWidth || 640) < 520;
    W = narrow ? 360 : 720; H = 300; L = narrow ? 38 : 40;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  }
  function draw(res) {
    fit();
    while (svg.lastChild && svg.lastChild.nodeName !== 'desc') svg.removeChild(svg.lastChild);
    var defs = el('defs', {});
    var g = el('linearGradient', { id: 'fill', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: '0', 'stop-color': '#5ad1ff', 'stop-opacity': '.32' }, g);
    el('stop', { offset: '1', 'stop-color': '#5ad1ff', 'stop-opacity': '0' }, g);
    var cp = el('clipPath', { id: 'plotclip' }, defs);
    el('rect', { x: L, y: T - 2, width: W - L - R, height: H - T - B + 2 }, cp);
    var grid = el('g', { 'class': 'grid' }), axis = el('g', { 'class': 'axis' });
    [0, .25, .5, .75, 1].forEach(function (p) {
      el('line', { x1: L, x2: W - R, y1: y(p), y2: y(p) }, grid);
      var t = el('text', { x: L - 6, y: y(p) + 4, 'text-anchor': 'end' }, axis); t.textContent = (p * 100) + '%';
    });
    [0, 10, 20, 30, 40, 50, 60].forEach(function (d) {
      if (W < 500 && d % 20 && d !== 30) return;
      var t = el('text', { x: x(d), y: H - 12, 'text-anchor': 'middle' }, axis); t.textContent = d === 0 ? 'day 0' : d;
    });
    // Goal thresholds: 90% up to the exam, 50% from the exam to a month later.
    el('line', { 'class': 'goal g-exam', x1: L, x2: x(EXAM), y1: y(GOAL_EXAM), y2: y(GOAL_EXAM) });
    el('line', { 'class': 'goal g-later', x1: x(EXAM), x2: x(LATER), y1: y(GOAL_LATER), y2: y(GOAL_LATER) });
    var ge = el('text', { 'class': 'lab-goal g-exam', x: L + 10, y: y(GOAL_EXAM) + 15 }); ge.textContent = 'exam goal 90%';
    var gl = el('text', { 'class': 'lab-goal g-later', x: x(LATER) - 6, y: y(GOAL_LATER) - 6, 'text-anchor': 'end' }); gl.textContent = 'goal 50%';
    el('line', { 'class': 'exam', x1: x(EXAM), x2: x(EXAM), y1: T - 8, y2: H - B });
    el('line', { 'class': 'later', x1: x(LATER), x2: x(LATER), y1: T - 8, y2: H - B });
    var le = el('text', { 'class': 'lab-exam', x: x(EXAM) + 6, y: T - 16, 'text-anchor': 'start' }); le.textContent = W < 500 ? 'Exam' : 'Exam (day 30)';
    var ll = el('text', { 'class': 'lab-later', x: x(LATER), y: T - 16, 'text-anchor': 'end' }); ll.textContent = W < 500 ? 'Day 60' : 'A month later';

    // Curve: piecewise segments between reviews, jumping back to 100% at each review.
    var pts = [], S = 1, last = 0, idx = 0, steps = res.steps;
    for (var t = 0; t <= LATER + 1e-9; t += 0.25) {
      while (idx < steps.length && steps[idx].day <= t) {
        var sd = steps[idx];
        pts.push([sd.day, Math.exp(-(sd.day - last) / S)]);
        pts.push([sd.day, 1]);
        S = sd.after; last = sd.day; idx++;
      }
      pts.push([t, Math.exp(-(t - last) / S)]);
    }
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + x(p[0]).toFixed(1) + ' ' + y(p[1]).toFixed(1); }).join('');
    var plot = el('g', { 'clip-path': 'url(#plotclip)' });
    el('path', { 'class': 'area', d: d + 'L' + x(LATER) + ' ' + y(0) + 'L' + x(0) + ' ' + y(0) + 'Z' }, plot);
    el('path', { 'class': 'curve', d: d }, plot);
    var rr = W < 500 ? 4 : 5;
    steps.forEach(function (s) {
      el('line', { 'class': 'jump', x1: x(s.day), x2: x(s.day), y1: y(s.r), y2: y(1) });
    });
    steps.forEach(function (s) {
      el('line', { 'class': 'top-tick', x1: x(s.day), x2: x(s.day), y1: T - 6, y2: T - 1 });
    });
    steps.forEach(function (s) {
      el('circle', { 'class': s.ok ? 'rev-ok' : 'rev-bad', cx: x(s.day), cy: y(s.r), r: rr });
    });
    el('circle', { cx: x(EXAM), cy: y(res.exam), r: 6, fill: '#ffb454', stroke: '#121a31', 'stroke-width': 3, 'paint-order': 'stroke' });
    el('circle', { cx: x(LATER) - 1, cy: y(res.later), r: 6, fill: '#c7a6ff', stroke: '#121a31', 'stroke-width': 3, 'paint-order': 'stroke' });
  }

  function render() {
    plan.sort(function (a, b) { return a - b; });
    var res = simulate(plan);
    draw(res);
    $('s-exam').textContent = pct(res.exam);
    $('s-later').textContent = pct(res.later);
    var okE = res.exam >= GOAL_EXAM, okL = res.later >= GOAL_LATER;
    $('t-exam').classList.toggle('ok', okE);
    $('t-later').classList.toggle('ok', okL);
    var some = plan.length > 0;
    $('t-exam').classList.toggle('bad', some && !okE);
    $('t-later').classList.toggle('bad', some && !okL);
    $('t-exam').querySelector('.need').textContent = okE ? 'goal 90% ✓' : some ? '✗ below 90%' : 'goal 90%';
    $('t-later').querySelector('.need').textContent = okL ? 'goal 50% ✓' : some ? '✗ below 50%' : 'goal 50%';
    var v = $('verdict');
    v.className = okE && okL ? 'win' : '';
    v.textContent = verdict(res, okE, okL);
    // Day buttons
    Array.prototype.forEach.call($('days').children, function (b) {
      var dd = +b.dataset.d;
      if (dd <= LAST_DAY) b.setAttribute('aria-pressed', plan.indexOf(dd) >= 0 ? 'true' : 'false');
    });
    var pips = $('pips'); pips.textContent = '';
    for (var i = 0; i < maxN; i++) { var p = document.createElement('i'); if (i < plan.length) p.className = 'on'; pips.appendChild(p); }
    $('hint').textContent = plan.length >= maxN ? 'All ' + maxN + ' reviews used: tap one to remove it' : (maxN - plan.length) + ' of ' + maxN + ' reviews left: tap the chart or a day';
    // Steps table
    var tb = $('steps'); tb.textContent = '';
    if (!res.steps.length) {
      var tr0 = document.createElement('tr'), td0 = document.createElement('td');
      td0.colSpan = 5; td0.textContent = 'No reviews yet. Without any, recall on exam day is ' + pct(res.exam) + '.';
      tr0.appendChild(td0); tb.appendChild(tr0);
    }
    res.steps.forEach(function (s) {
      var tr = document.createElement('tr');
      [ 'Day ' + s.day, s.gap + (s.gap === 1 ? ' day' : ' days'),
        'e^(−' + s.gap + ' / ' + s.before.toFixed(1) + ') = ' + pct(s.r),
        s.ok ? 'Remembered' : 'Forgotten, learn again',
        s.ok ? s.before.toFixed(1) + ' × (1 + 3 × ' + (1 - s.r).toFixed(2) + ') = ' + s.after.toFixed(1) + ' days' : '1.0 day'
      ].forEach(function (t, i) {
        var td = document.createElement('td'); td.textContent = t;
        if (i === 3) td.className = s.ok ? 'ok' : 'bad';
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
    try { localStorage.setItem(KEY, JSON.stringify({ n: maxN, plan: plan })); } catch (e) {}
  }

  function verdict(res, okE, okL) {
    if (!plan.length) return 'Without reviews the fact is gone within a week. Add your first review.';
    if (okE && okL) return 'Goal met: ' + pct(res.exam) + ' on exam day and ' + pct(res.later) + ' a month later. Can you do it with fewer reviews?';
    var bad = res.steps.filter(function (s) { return !s.ok; });
    if (bad.length) return 'On day ' + bad[0].day + ' recall had fallen to ' + pct(bad[0].r) + ', so the fact was forgotten and had to be learned again. Try a shorter gap before it.';
    if (okE) return 'Fine for the exam, but it fades soon after. Spread your reviews out so the memory grows stronger.';
    if (okL) return 'Strong memory, but the exam comes too long after your last review. Move one review closer to day 30.';
    return 'Not there yet. The first review should come soon, then let the gaps grow.';
  }

  function toggle(d) {
    var i = plan.indexOf(d);
    if (i >= 0) plan.splice(i, 1);
    else if (plan.length < maxN) plan.push(d);
    else { $('verdict').className = ''; $('verdict').textContent = 'You have used all ' + maxN + ' reviews. Tap a review to remove it first.'; return; }
    render();
  }

  // Exhaustive search: every set of maxN days from 1 to 29.
  function best(n) {
    var top = null, topScore = -1, cur = [];
    function rec(start, S, last) {
      if (cur.length === n) {
        var e = Math.exp(-(EXAM - last) / S), l = Math.exp(-(LATER - last) / S);
        var score = (e >= GOAL_EXAM ? 1 : 0) + (e >= GOAL_EXAM ? l : Math.min(e, l));
        if (score > topScore + 1e-12) { topScore = score; top = cur.slice(); }
        return;
      }
      for (var d = start; d <= LAST_DAY - (n - cur.length - 1); d++) {
        var s = step(S, d - last);
        cur.push(d); rec(d + 1, s.S, d); cur.pop();
      }
    }
    rec(1, 1, 0);
    return top;
  }

  var PRESETS = {
    cram: function (n) { var a = []; for (var i = 0; i < n; i++) a.push(LAST_DAY - i); return a; },
    even: function (n) { var a = []; for (var i = 1; i <= n; i++) a.push(Math.min(LAST_DAY, i * 5)); return a; },
    grow: function (n) { var g = [1, 4, 11, 22, 29], h = { 3: [1, 4, 12], 4: [1, 4, 11, 24], 6: [1, 3, 7, 13, 21, 29], 7: [1, 3, 6, 10, 16, 23, 29] }; return (h[n] || g).slice(); }
  };

  // Build day buttons.
  var days = $('days');
  for (var dd = 1; dd <= EXAM; dd++) {
    var b = document.createElement('button');
    b.type = 'button'; b.dataset.d = dd; b.textContent = dd;
    if (dd === EXAM) { b.className = 'examday'; b.setAttribute('aria-label', 'Day 30: exam'); b.disabled = true; }
    else { b.setAttribute('aria-label', 'Review on day ' + dd); b.setAttribute('aria-pressed', 'false'); }
    days.appendChild(b);
  }
  days.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || b.disabled) return;
    toggle(+b.dataset.d);
  });
  svg.addEventListener('click', function (e) {
    var r = svg.getBoundingClientRect();
    var px = (e.clientX - r.left) * W / r.width;
    var d = Math.round((px - L) / (W - L - R) * LATER);
    if (d >= 1 && d <= LAST_DAY) toggle(d);
  });
  document.querySelectorAll('[data-p]').forEach(function (b) {
    b.addEventListener('click', function () { plan = PRESETS[b.dataset.p](maxN); render(); });
  });
  $('clear').addEventListener('click', function () { plan = []; render(); });
  function planHash() { return '#n=' + maxN + '&d=' + plan.join(','); }
  $('share').addEventListener('click', function () {
    var btn = this, url = location.href.split('#')[0] + planHash();
    try { history.replaceState(null, '', planHash()); } catch (e) {}
    function done(t) { btn.textContent = t; setTimeout(function () { btn.textContent = 'Copy link'; }, 1800); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function () { done('Link copied'); }, function () { done('Link is in the address bar'); });
    else done('Link is in the address bar');
  });
  $('best').addEventListener('click', function () {
    var btn = this; btn.disabled = true; btn.textContent = 'Searching…';
    setTimeout(function () {
      plan = best(maxN) || []; render();
      $('verdict').textContent = 'Best of every plan with ' + maxN + ' reviews: days ' + plan.join(', ') + '. ' + $('verdict').textContent.replace(/ Can you do it with fewer reviews\?$/, '');
      btn.disabled = false; btn.textContent = 'Find the best plan';
    }, 30);
  });
  $('n').addEventListener('change', function () {
    maxN = +this.value;
    if (plan.length > maxN) { plan.sort(function (a, b) { return a - b; }); plan = plan.slice(0, maxN); }
    render();
  });

  try {
    var saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && saved.n >= 3 && saved.n <= 7 && Array.isArray(saved.plan)) {
      maxN = saved.n; $('n').value = String(maxN);
      plan = saved.plan.filter(function (d, i, a) { return Number.isInteger(d) && d >= 1 && d <= LAST_DAY && a.indexOf(d) === i; }).slice(0, maxN);
    }
  } catch (e) {}
  var fromHash = /[#&]n=(\d)&d=([\d,]*)/.exec(location.hash);
  if (fromHash && +fromHash[1] >= 3 && +fromHash[1] <= 7) {
    maxN = +fromHash[1]; $('n').value = String(maxN);
    plan = fromHash[2].split(',').map(Number).filter(function (d, i, a) { return Number.isInteger(d) && d >= 1 && d <= LAST_DAY && a.indexOf(d) === i; }).slice(0, maxN);
    saved = true;
  }
  if (!saved) plan = PRESETS.cram(maxN);
  render();
  var lastNarrow = W < 500;
  window.addEventListener('resize', function () {
    if (((svg.clientWidth || 640) < 520) !== lastNarrow) { lastNarrow = !lastNarrow; render(); }
  });
})();
