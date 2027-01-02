// Days between two dates, working days, and adding days to a date. Dates are whole-day counts from 1970-01-01.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var ORDER = [1, 2, 3, 4, 5, 6, 0], MS = 86400000;
  var S = { add: false, back: false, work: false, off: [0, 6], mine: {} };

  // ---- whole-day arithmetic ----
  function num(y, m, d) { var t = new Date(0); t.setUTCFullYear(y, m - 1, d); return Math.round(t.getTime() / MS); }
  function ymd(n) { var t = new Date(n * MS); return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()]; }
  function wd(n) { return (((n + 4) % 7) + 7) % 7; }
  function iso(n) { var p = ymd(n); return ('000' + p[0]).slice(-4) + '-' + ('0' + p[1]).slice(-2) + '-' + ('0' + p[2]).slice(-2); }
  var LOW = num(1600, 1, 1), HIGH = num(9999, 12, 31);
  function parse(s) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || '');
    if (!m) return null;
    var n = num(+m[1], +m[2], +m[3]);
    return iso(n) === s && n >= LOW && n <= HIGH ? n : null;
  }
  function addMonths(n, k) {
    var p = ymd(n), t = p[0] * 12 + p[1] - 1 + k, y = Math.floor(t / 12), m = t - y * 12 + 1;
    return num(y, m, Math.min(p[2], ymd(num(y, m + 1, 0))[2]));
  }
  function parts(a, b) {
    var p = ymd(a), q = ymd(b), k = (q[0] - p[0]) * 12 + q[1] - p[1];
    if (addMonths(a, k) > b) k--;
    return [Math.floor(k / 12), k % 12, b - addMonths(a, k)];
  }
  // how many days in lo..hi fall on weekday w
  function hits(lo, hi, w) { return hi < lo ? 0 : Math.floor((hi + 4 - w) / 7) - Math.floor((lo - 1 + 4 - w) / 7); }
  function isOff(n, off, mine) { return off.indexOf(wd(n)) >= 0 || !!mine[n]; }
  function working(lo, hi, off, mine) {
    var c = Math.max(0, hi - lo + 1);
    off.forEach(function (w) { c -= hits(lo, hi, w); });
    Object.keys(mine).forEach(function (k) { k = +k; if (k >= lo && k <= hi && off.indexOf(wd(k)) < 0) c--; });
    return c;
  }
  // the k-th day (or working day) after or before a; null if there is none in range
  function step(a, k, dir, work, off, mine) {
    if (!work) { var r = a + dir * k; return r < LOW || r > HIGH ? null : r; }
    if (off.length === 7 && k) return null;
    var n = a;
    while (k > 0) { n += dir; if (n < LOW || n > HIGH) return null; if (!isOff(n, off, mine)) k--; }
    return n;
  }

  // ---- words ----
  function com(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, ','); }
  function pl(n, w) { return com(n) + ' ' + w + (n === 1 ? '' : 's'); }
  function date(n) { var p = ymd(n); return p[2] + ' ' + MON[p[1] - 1] + ' ' + p[0]; }
  function full(n) { return DAY[wd(n)] + ' ' + date(n); }
  function split(a, b) {
    var p = parts(a, b), t = [];
    if (p[0]) t.push(pl(p[0], 'year')); if (p[1]) t.push(pl(p[1], 'month')); if (p[2] || !t.length) t.push(pl(p[2], 'day'));
    return t.join(', ');
  }
  function weeks(n) { var w = Math.floor(n / 7), r = n % 7; return !w ? pl(r, 'day') : pl(w, 'week') + (r ? ', ' + pl(r, 'day') : ''); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

  // ---- calendar ----
  function month(y, m, v) {
    var box = el('div', 'mon'), a = num(y, m, 1), z = num(y, m + 1, 0), lo = Math.max(a, v.lo), hi = Math.min(z, v.hi), h = el('h3', '', MON[m - 1] + ' ' + y);
    if (hi >= lo) h.appendChild(el('small', '', working(lo, hi, S.off, S.mine) + ' working'));
    box.appendChild(h);
    var g = el('div', 'g'), i, n;
    ORDER.forEach(function (w) { var c = el('span', 'h', DAY[w].slice(0, 2)); c.setAttribute('aria-hidden', 'true'); g.appendChild(c); });
    for (i = 0; i < (wd(a) + 6) % 7; i++) g.appendChild(el('span'));
    for (n = a; n <= z; n++) {
      var inside = n >= v.lo && n <= v.hi, off = inside && isOff(n, S.off, S.mine), tap = inside && (S.off.indexOf(wd(n)) < 0 || S.mine[n]), c = el(tap ? 'button' : 'span', inside ? '' : 'n', n - a + 1), note = '';
      if (n === v.start) { c.classList.add('s'); note += ', start'; }
      if (n === v.end) { c.classList.add('e'); note += ', end'; }
      if (inside) {
        if (off) c.classList.add('off');
        if (S.mine[n]) c.classList.add('mine');
        if (tap) { c.type = 'button'; c.dataset.n = n; c.setAttribute('aria-label', full(n) + note + (off ? ', day off' : ', working day')); }
      }
      g.appendChild(c);
    }
    box.appendChild(g);
    return box;
  }
  function calendar(v) {
    var p = ymd(Math.min(v.start, v.end)), q = ymd(Math.max(v.start, v.end)), first = p[0] * 12 + p[1] - 1, last = q[0] * 12 + q[1] - 1, box = $('cal'), k;
    box.textContent = '';
    var long = last - first > 12;
    for (k = first; k <= last; k++) {
      if (long && k === first + 6) {
        box.appendChild(el('p', 'skip', pl(last - first - 11, 'month') + ' in between ' + (last - first === 12 ? 'is' : 'are') + ' counted but not drawn.'));
        k = last - 5;
      }
      box.appendChild(month(Math.floor(k / 12), k % 12 + 1, v));
    }
  }

  // ---- one pass: read, count, show ----
  function fail(m) { $('err').textContent = m; $('out').classList.add('empty'); $('out').inert = true; }
  function run() {
    var a = parse($('d1').value), b, lo, hi, big, say, facts, v;
    $('clear').hidden = !Object.keys(S.mine).length;
    $('copied').textContent = '';
    if (a === null) return fail('Enter a start date between the years 1600 and 9999.');
    if (S.add) {
      var raw = $('n').value.trim(), k = Number(raw), dir = S.back ? -1 : 1;
      if (!/^\d+$/.test(raw) || k > 100000) return fail('Enter a whole number of days from 0 to 100,000.');
      if (S.work && S.off.length === 7 && k) return fail('Every weekday is marked as off, so there are no working days to count.');
      b = step(a, k, dir, S.work, S.off, S.mine);
      if (b === null) return fail('That goes past the years this page covers, 1600 to 9999.');
      lo = S.back ? b : a + 1; hi = S.back ? a - 1 : b;
      big = full(b);
      say = pl(k, S.work ? 'working day' : 'day') + (S.back ? ' before ' : ' after ') + full(a) + '.';
      facts = [['All days', pl(Math.abs(b - a), 'day')], ['Working days', pl(working(lo, hi, S.off, S.mine), 'day')], ['In weeks', weeks(Math.abs(b - a))]];
      v = { lo: lo, hi: hi, start: a, end: b };
    } else {
      b = parse($('d2').value);
      if (b === null) return fail('Enter an end date between the years 1600 and 9999.');
      var s = Math.min(a, b), e = Math.max(a, b), inc = $('inc').checked;
      lo = inc ? s : s + 1; hi = e;
      var n = hi - lo + 1, w = working(lo, hi, S.off, S.mine);
      big = pl(n, 'day');
      say = 'From ' + full(s) + ' to ' + full(e) + (inc ? ', counting both dates.' : '.') + (a > b ? ' Your end date came first, so they are swapped here.' : '');
      facts = [['Working days', pl(w, 'day')], ['Days off', pl(n - w, 'day')], ['In weeks', weeks(n)], ['In months', split(s, inc ? e + 1 : e)]];
      v = { lo: lo, hi: hi, start: s, end: e };
    }
    $('err').textContent = ''; $('out').classList.remove('empty'); $('out').inert = false;
    $('big').textContent = big; $('say').textContent = say;
    var dl = $('facts'); dl.textContent = '';
    facts.forEach(function (f) { var d = el('div'); d.appendChild(el('dt', '', f[0])); d.appendChild(el('dd', '', f[1])); dl.appendChild(d); });
    calendar(v);
  }

  // ---- controls ----
  function press(id, yes) { $(id).setAttribute('aria-pressed', String(!!yes)); }
  function sync() {
    press('t-two', !S.add); press('t-add', S.add); $('p-two').hidden = S.add; $('p-add').hidden = !S.add;
    press('fwd', !S.back); press('back', S.back); press('u-all', !S.work); press('u-work', S.work);
    [].forEach.call($('wk').children, function (b) { b.setAttribute('aria-pressed', String(S.off.indexOf(+b.dataset.w) >= 0)); });
    run();
  }
  function set(id, key, value) { $(id).addEventListener('click', function () { S[key] = value; sync(); }); }
  set('t-two', 'add', false); set('t-add', 'add', true); set('fwd', 'back', false); set('back', 'back', true); set('u-all', 'work', false); set('u-work', 'work', true);
  ORDER.forEach(function (w) {
    var b = el('button', '', DAY[w].slice(0, 2)); b.type = 'button'; b.dataset.w = w; b.setAttribute('aria-label', DAY[w] + ' off');
    b.addEventListener('click', function () { var i = S.off.indexOf(w); if (i < 0) S.off.push(w); else S.off.splice(i, 1); sync(); });
    $('wk').appendChild(b);
  });
  ['d1', 'd2', 'n', 'inc'].forEach(function (id) { $(id).addEventListener('input', run); });
  $('cal').addEventListener('click', function (ev) {
    var b = ev.target.closest('button'); if (!b) return;
    var n = +b.dataset.n;
    if (S.mine[n]) delete S.mine[n]; else S.mine[n] = 1;
    run();
    var again = $('cal').querySelector('[data-n="' + n + '"]'); if (again) again.focus({ preventScroll: true });
  });
  $('clear').addEventListener('click', function () { S.mine = {}; run(); $('copy').focus(); });
  function today() { var t = new Date(); return num(t.getFullYear(), t.getMonth() + 1, t.getDate()); }
  $('ch-two').addEventListener('click', function (ev) {
    var k = ev.target.dataset.k; if (!k) return;
    var t = today(), p = ymd(t), a = t, b = k === 'month' ? num(p[0], p[1] + 1, 0) : num(p[0], 12, 31);
    if (k === 'since') { a = num(p[0], 1, 1); b = t; }
    $('d1').value = iso(a); $('d2').value = iso(b); run();
  });

  // ---- shareable link ----
  function link() {
    var h = 's=' + $('d1').value + (S.add ? '&n=' + $('n').value + (S.back ? '&b=1' : '') + (S.work ? '&w=1' : '') : '&e=' + $('d2').value + ($('inc').checked ? '&i=1' : ''));
    h += '&off=' + S.off.slice().sort().join('');
    var x = Object.keys(S.mine).map(function (k) { return iso(+k); });
    return h + (x.length ? '&x=' + x.join(',') : '');
  }
  function open() {
    var q = new URLSearchParams(location.hash.slice(1)), a = parse(q.get('s')), b = parse(q.get('e')), t = today();
    $('d1').value = iso(a === null ? t : a); $('d2').value = iso(b === null ? Math.min(HIGH, (a === null ? t : a) + 45) : b);
    S.add = q.has('n'); S.back = q.has('b'); S.work = q.has('w'); $('inc').checked = q.has('i'); S.mine = {};
    S.off = q.has('off') ? ORDER.filter(function (w) { return q.get('off').indexOf(w) >= 0; }) : [0, 6];
    if (S.add) $('n').value = q.get('n');
    (q.get('x') || '').split(',').forEach(function (s) { var n = parse(s); if (n !== null) S.mine[n] = 1; });
    sync();
  }
  $('copy').addEventListener('click', function () {
    history.replaceState(null, '', '#' + link());
    var bad = function () { $('copied').textContent = 'The link is in the address bar. Copy it from there.'; };
    if (!navigator.clipboard) return bad();
    navigator.clipboard.writeText(location.href).then(function () { $('copied').textContent = 'Copied.'; }, bad);
  });
  window.addEventListener('hashchange', open);
  open();

  $('ask-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var t = $('ask-text').value.trim(), st = $('ask-status');
    if (!t) { st.textContent = 'Write a few words first.'; return; }
    fetch('https://ntfy.sh/colony-feedback-8b797e9bd338', { method: 'POST', body: t, headers: { Title: 'days-between' } })
      .then(function (r) { if (!r.ok) throw 0; st.textContent = 'Sent. Thank you.'; $('ask-text').value = ''; })
      .catch(function () { st.textContent = 'Not sent. Please try again later.'; });
  });
  window.betweenLab = { num: num, ymd: ymd, wd: wd, iso: iso, parse: parse, parts: parts, addMonths: addMonths, working: working, step: step, isOff: isOff, link: link, S: S };
})();
