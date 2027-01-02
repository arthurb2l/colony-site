/* Age calculator for one to four people. All dates are whole day numbers (UTC), so time zones cannot shift them. */
(function () {
  'use strict';
  var MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var COL = ['#ffb454', '#5ad1ff', '#a6e36e', '#f59ad0'];
  var YEAR = 365.2425;
  var $ = function (id) { return document.getElementById(id); };

  // ---------- dates ----------
  function dim(y, m) { return [31, (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; }
  function num(y, m, d) { var t = new Date(0); t.setUTCFullYear(y, m - 1, d); return Math.round(t.getTime() / 864e5); }
  function ymd(n) { var t = new Date(n * 864e5); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
  function parse(s) {
    var p = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || '');
    if (!p) return null;
    var y = +p[1], m = +p[2], d = +p[3];
    return y < 1583 || m < 1 || m > 12 || d < 1 || d > dim(y, m) ? null : num(y, m, d);
  }
  function say(n) { var p = ymd(n); return p.d + ' ' + MON[p.m - 1] + ' ' + p.y; }
  function wday(n) { return WD[(((n + 4) % 7) + 7) % 7]; }
  function iso(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }
  // The date k months after b. If that month is too short, its last day is used.
  function addMonths(b, k) {
    var p = ymd(b), t = p.y * 12 + p.m - 1 + k, y = Math.floor(t / 12), m = t - y * 12 + 1;
    return num(y, m, Math.min(p.d, dim(y, m)));
  }
  // Exact age: most whole months that fit, then the days left over. Never negative.
  function age(b, t) {
    var p = ymd(b), q = ymd(t), k = (q.y - p.y) * 12 + q.m - p.m;
    if (addMonths(b, k) > t) k--;
    return { y: Math.floor(k / 12), m: k % 12, d: t - addMonths(b, k), k: k, n: t - b };
  }
  function fmt(n) { return n.toLocaleString('en-GB'); }
  function pl(n, w) { return fmt(n) + ' ' + w + (n === 1 ? '' : 's'); }

  // ---------- state ----------
  var people = [{ name: 'You', born: '1998-05-14' }, { name: 'Mum', born: '1969-09-03' }];
  var example = true, sel = 0, view = 'both', all = false, hot = null, shown = [], live = [];

  function isYou(p) { return /^(you|me)$/i.test(p.label); }
  function who(p, start) { return isYou(p) ? (start ? 'You' : 'you') : p.label; }
  function be(p) { return isYou(p) ? 'are' : 'is'; }
  function was(p) { return isYou(p) ? 'were' : 'was'; }
  function own(p) { return isYou(p) ? 'your' : p.label + '\u2019s'; }

  // ---------- moments ----------
  function moments(list, ref) {
    var out = [];
    function add(n, title, why, ps) {
      var oldest = Math.min.apply(null, ps.map(function (p) { return p.b; }));
      var youngest = Math.max.apply(null, ps.map(function (p) { return p.b; }));
      if (n <= youngest || n > addMonths(oldest, 1200)) return;
      out.push({ n: n, title: title, why: why, ps: ps });
    }
    list.forEach(function (p) {
      var a = age(p.b, ref), next = a.y + 1, W = who(p, true), turn = isYou(p) ? ' turn ' : ' turns ';
      add(addMonths(p.b, next * 12), W + turn + next, 'The next birthday', [p]);
      for (var t = 10; t <= 100; t += 10) if (t !== next) add(addMonths(p.b, t * 12), W + turn + t, 'A round birthday', [p]);
      for (var d = 5000; d <= 35000; d += 5000) add(p.b + d, W + ' ' + be(p) + ' ' + fmt(d) + ' days old', 'Birth date + ' + fmt(d) + ' days', [p]);
      for (var w = 1000; w <= 5000; w += 1000) if (w !== 5000) add(p.b + w * 7, W + ' ' + be(p) + ' ' + fmt(w) + ' weeks old', fmt(w) + ' × 7 = ' + fmt(w * 7) + ' days', [p]);
      [[1, 11574, '1 h 46 min'], [2, 23148, '3 h 33 min'], [3, 34722, '5 h 20 min']].forEach(function (s) {
        add(p.b + s[1], W + ' ' + be(p) + ' ' + s[0] + ' billion seconds old', fmt(s[1]) + ' days and ' + s[2] + ' after birth, so it can fall on the next day', [p]);
      });
    });
    for (var i = 0; i < list.length; i++) for (var j = i + 1; j < list.length; j++) pair(list[i], list[j]);
    function pair(p, q) {
      if (p.b === q.b) return;
      var A = p.b < q.b ? p : q, B = A === p ? q : p, gap = B.b - A.b, two = [A, B];
      add(ref + gap, who(B, true) + ' ' + be(B) + ' as old as ' + who(A) + ' ' + be(A) + ' now', 'This date + the ' + fmt(gap) + ' days between the two births', two);
      add(ref - gap, who(A, true) + ' ' + was(A) + ' as old as ' + who(B) + ' ' + be(B) + ' now', 'This date − the ' + fmt(gap) + ' days between the two births', two);
      [[10, '10 times'], [5, '5 times'], [4, '4 times'], [3, '3 times'], [2, 'twice'], [1.5, 'one and a half times']].forEach(function (r) {
        // A's age = r × B's age, so B's age = gap ÷ (r − 1)
        var n = Math.ceil(gap / (r[0] - 1));
        add(B.b + n, who(A, true) + ' ' + be(A) + ' ' + r[1] + ' ' + own(B) + ' age', who(B, true) + ' ' + be(B) + ' ' + fmt(n) + ' days old, ' + who(A) + ' ' + be(A) + ' ' + fmt(n + gap), two);
      });
      var on = false;
      for (var k = 10; k < 100; k++) {
        [addMonths(B.b, k * 12), addMonths(A.b, k * 12)].forEach(function (n) {
          var x = age(A.b, n).y, y = n < B.b ? 0 : age(B.b, n).y;
          if (x > 99 || y < 10 || x === y || Math.floor(x / 10) !== y % 10 || Math.floor(y / 10) !== x % 10) return;
          if (!out.some(function (m) { return m.flip === x + '/' + y && m.ps[0] === A && m.ps[1] === B; })) {
            add(n, 'Mirror ages: ' + who(A) + ' ' + x + ', ' + who(B) + ' ' + y, 'The same two digits, swapped', two);
            if (out.length && out[out.length - 1].n === n) out[out.length - 1].flip = x + '/' + y;
          }
        });
      }
    }
    if (list.length > 1) {
      var sum = list.reduce(function (s, p) { return s + p.b; }, 0);
      for (var T = 50; T <= 400; T += 50) add(Math.ceil((T * YEAR + sum) / list.length), 'The ages add up to ' + T + ' years', (list.length === 2 ? 'Both' : 'All ' + list.length) + ' ages together, with an average year of 365.2425 days', list);
    }
    return out.sort(function (a, b) { return a.n - b.n; });
  }

  // ---------- small DOM helpers ----------
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function fill(node, kids) { node.textContent = ''; kids.forEach(function (k) { node.appendChild(k); }); }
  function distance(n, ref) {
    if (n === ref) return 'today';
    var a = n > ref ? age(ref, n) : age(n, ref);
    var t = a.y ? pl(a.y, 'year') + (a.m ? ', ' + pl(a.m, 'month') : '') : a.m ? pl(a.m, 'month') + (a.d ? ', ' + pl(a.d, 'day') : '') : pl(a.d, 'day');
    return n > ref ? 'in ' + t : t + ' ago';
  }

  // ---------- people form ----------
  function rows() {
    fill($('people'), people.map(function (p, i) {
      var r = el('div', 'person'); r.style.setProperty('--c', COL[i]);
      var a = el('label', 'pn'), b = el('label', 'pb'), x = el('button', 'px', '×');
      a.appendChild(el('span', '', 'Name'));
      var n = el('input'); n.type = 'text'; n.maxLength = 16; n.value = p.name; n.autocomplete = 'off'; a.appendChild(n);
      b.appendChild(el('span', '', 'Birth date'));
      var d = el('input'); d.type = 'date'; d.min = '1583-01-01'; d.max = '9999-12-31'; d.value = p.born; b.appendChild(d);
      n.addEventListener('input', function () { p.name = n.value; draw(); });
      d.addEventListener('input', function () { p.born = d.value; example = false; sel = i; draw(); });
      x.type = 'button'; x.setAttribute('aria-label', 'Remove ' + (p.name || 'person ' + (i + 1)));
      x.hidden = people.length < 2;
      x.addEventListener('click', function () {
        people.splice(i, 1); sel = 0; rows(); draw(); $('add').focus();
      });
      r.appendChild(a); r.appendChild(b); r.appendChild(x);
      return r;
    }));
    $('add').hidden = people.length >= 4;
  }

  // ---------- drawing ----------
  function draw() {
    var ref = parse($('ref').value), errs = [];
    if (ref === null) errs.push('Enter a real date to count to.');
    live = [];
    people.forEach(function (p, i) {
      var b = parse(p.born), label = p.name.trim() || 'Person ' + (i + 1);
      if (b === null) { errs.push(label + ': enter a full birth date.'); return; }
      if (ref !== null && b > ref) { errs.push(label + ': the birth date is after the date to count to.'); return; }
      live.push({ b: b, label: label, c: COL[i], i: i });
    });
    $('err').textContent = errs.join(' ');
    $('eg').hidden = !example;
    var good = ref !== null && live.length > 0;
    $('out').hidden = $('wk').hidden = !good;
    if (!good) return;

    var p = live.filter(function (q) { return q.i === sel; })[0] || live[0], a = age(p.b, ref);
    $('who').hidden = live.length < 2;
    fill($('who'), live.map(function (q) {
      var t = el('button', '', q.label); t.type = 'button'; t.style.setProperty('--c', q.c);
      t.setAttribute('aria-pressed', String(q === p));
      t.addEventListener('click', function () { sel = q.i; draw(); var s = $('who').querySelector('[aria-pressed=true]'); if (s) s.focus(); });
      return t;
    }));
    fill($('big'), [[a.y, 'year'], [a.m, 'month'], [a.d, 'day']].map(function (u) {
      var s = el('span'); s.appendChild(el('b', '', String(u[0]))); s.appendChild(document.createTextNode(' ' + u[1] + (u[0] === 1 ? '' : 's'))); return s;
    }));
    $('big').style.setProperty('--c', p.c);
    var nb = addMonths(p.b, (a.y + 1) * 12);
    fill($('tiles'), [
      ['Born on a', wday(p.b)], ['Days lived', fmt(a.n)], ['In weeks', fmt(Math.floor(a.n / 7)) + (a.n % 7 ? ' + ' + pl(a.n % 7, 'day') : '')],
      ['In months', fmt(a.k)], ['Turning ' + (a.y + 1), 'in ' + pl(nb - ref, 'day')], ['That birthday', wday(nb)]
    ].map(function (t) { var d = el('div'); d.appendChild(el('dt', '', t[0])); d.appendChild(el('dd', '', t[1])); return d; }));

    var last = addMonths(p.b, a.y * 12), mon = addMonths(p.b, a.k);
    fill($('steps'), [
      ['Whole years. ', (a.y ? 'The last birthday was ' + say(last) + ', number ' + a.y + '. ' : 'No birthday yet. ') + 'That gives ' + pl(a.y, 'year') + '.'],
      ['Whole months. ', 'From ' + say(last) + ', ' + pl(a.m, 'full month') + (a.m === 1 ? ' fits' : ' fit') + (a.m ? ', which reaches ' + say(mon) : '') + '.'],
      ['Days left over. ', 'From ' + say(mon) + ' to ' + say(ref) + ' is ' + pl(a.d, 'day') + '.'],
      ['Check in days. ', say(p.b) + ' to ' + say(ref) + ' is ' + pl(a.n, 'day') + ' in total.']
    ].map(function (s) { var li = el('li'); li.appendChild(el('b', '', s[0])); li.appendChild(document.createTextNode(s[1])); return li; }));
    $('work-who').textContent = live.length > 1 ? 'for ' + who(p) : '';

    list(ref);
  }

  function list(ref) {
    var ms = moments(live, ref), next = ms.filter(function (m) { return m.n >= ref; }), past = ms.filter(function (m) { return m.n < ref; }).reverse();
    var two = live.length > 1, v = view === 'both' && !two ? 'next' : view;
    var src = v === 'past' ? past : v === 'next' ? next : next.filter(function (m) { return m.ps.length > 1; });
    $('v-both').hidden = !two;
    $('seg').classList.toggle('three', two);
    ['both', 'next', 'past'].forEach(function (k) { $('v-' + k).setAttribute('aria-pressed', String(v === k)); });
    shown = all ? src : src.slice(0, 7);
    hot = null;
    fill($('list'), shown.map(function (m) {
      var li = el('li'), dots = el('span', 'dots'), t = el('div', 'mt'), when = el('div', 'mw');
      dots.setAttribute('aria-hidden', 'true');
      m.ps.forEach(function (p) { var i = el('i'); i.style.background = p.c; dots.appendChild(i); });
      t.appendChild(el('strong', '', m.title)); t.appendChild(el('span', '', m.why));
      when.appendChild(el('b', '', say(m.n))); when.appendChild(el('span', '', wday(m.n) + ', ' + distance(m.n, ref)));
      li.appendChild(dots); li.appendChild(t); li.appendChild(when);
      if (v !== 'past') {
        var c = el('button', 'cal', '+ Calendar'); c.type = 'button';
        c.setAttribute('aria-label', 'Download a calendar file: ' + m.title);
        c.addEventListener('click', function () { ics(m); });
        li.appendChild(c);
      }
      li.addEventListener('pointerenter', function () { hot = m; chart(ref); });
      li.addEventListener('pointerleave', function () { hot = null; chart(ref); });
      return li;
    }));
    $('none').hidden = shown.length > 0;
    $('more').hidden = src.length <= 7;
    $('more').textContent = all ? 'Show fewer' : 'Show all ' + src.length;
    chart(ref);
  }

  function chart(ref) {
    var box = $('chart'), W = Math.max(280, box.clientWidth || 600), L = 8, R = 8, rowH = 46, top = 30, H = top + live.length * rowH + 24;
    var lo = Math.min.apply(null, live.map(function (p) { return p.b; })), hi = ref;
    shown.forEach(function (m) { if (m.n > hi) hi = m.n; });
    hi += (hi - lo) * 0.04 + 1;
    var X = function (n) { return L + (n - lo) / (hi - lo) * (W - L - R); };
    var NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    function s(tag, at, text) { var e = document.createElementNS(NS, tag); for (var k in at) e.setAttribute(k, at[k]); if (text != null) e.textContent = text; svg.appendChild(e); return e; }
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('aria-hidden', 'true');
    var Y = function (p) { return top + live.indexOf(p) * rowH + 30; };
    var span = (hi - lo) / YEAR, step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].filter(function (v) { return span / v <= W / 75; })[0] || 1000;
    for (var y = Math.ceil(ymd(lo).y / step) * step; y <= ymd(hi).y; y += step) {
      var gx = X(num(y, 1, 1)); if (gx < L || gx > W - 20) continue;
      s('line', { x1: gx, x2: gx, y1: top, y2: H - 20, 'class': 'gl' }); s('text', { x: gx, y: H - 4, 'class': 'ax', 'text-anchor': gx < 24 ? 'start' : 'middle' }, y);
    }
    live.forEach(function (p) {
      var py = Y(p);
      s('line', { x1: X(ref), x2: W - R, y1: py, y2: py, stroke: p.c, 'stroke-width': 3, 'stroke-dasharray': '2 6', opacity: .6 });
      s('line', { x1: X(p.b), x2: Math.max(X(ref), X(p.b) + 1), y1: py, y2: py, stroke: p.c, 'stroke-width': 8, 'stroke-linecap': 'round' });
      var end = X(p.b) > W - 130;
      s('text', { x: end ? W - R : Math.max(L, X(p.b) - 4), y: py - 11, 'class': 'pl', fill: p.c, 'text-anchor': end ? 'end' : 'start' }, p.label);
    });
    var rx = X(ref);
    s('line', { x1: rx, x2: rx, y1: 20, y2: H - 20, 'class': 'now' });
    s('text', { x: Math.min(W - 24, Math.max(24, rx)), y: 15, 'class': 'nowt', 'text-anchor': 'middle' }, ref === today ? 'Today' : 'Your date');
    shown.forEach(function (m) {
      var x = X(m.n), ys = m.ps.map(Y), h = hot === m, o = hot && !h ? .25 : 1;
      if (ys.length > 1) s('line', { x1: x, x2: x, y1: Math.min.apply(null, ys), y2: Math.max.apply(null, ys), stroke: '#e8ecff', 'stroke-width': h ? 3 : 1.5, opacity: o });
      m.ps.forEach(function (p) { s('circle', { cx: x, cy: Y(p), r: h ? 8 : 5, fill: h ? '#fff' : '#0b1020', stroke: p.c, 'stroke-width': 2.5, opacity: o }); });
    });
    fill(box, [svg]);
  }

  // ---------- calendar file ----------
  function ics(m) {
    var esc = function (t) { return t.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1'); }, d = function (n) { return iso(n).replace(/-/g, ''); };
    var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    // Long lines are folded after 60 characters, as the iCalendar format asks.
    var fold = function (t) { var c = Array.from(t), o = []; while (c.length) o.push(c.splice(0, o.length ? 35 : 36).join('')); return o.join('\r\n '); };
    var text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Colony//Age calculator//EN', 'BEGIN:VEVENT', 'UID:' + stamp + '-' + m.n + '-' + Math.random().toString(36).slice(2), 'DTSTAMP:' + stamp,
      'DTSTART;VALUE=DATE:' + d(m.n), 'DTEND;VALUE=DATE:' + d(m.n + 1), 'SUMMARY:' + esc(m.title), 'DESCRIPTION:' + esc(m.why), 'END:VEVENT', 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
    var a = el('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' })); a.download = 'moment-' + iso(m.n) + '.ics';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    $('calmsg').textContent = 'Calendar file downloaded for ' + say(m.n) + '. Open it to add the day.';
  }

  // ---------- wiring ----------
  var now = new Date(), today = num(now.getFullYear(), now.getMonth() + 1, now.getDate());
  $('ref').value = iso(today);
  $('ref').addEventListener('input', draw);
  $('today').addEventListener('click', function () { $('ref').value = iso(today); draw(); });
  $('add').addEventListener('click', function () {
    people.push({ name: ['You', 'Mum', 'Dad', 'Friend'].filter(function (n) { return !people.some(function (p) { return p.name === n; }); })[0] || '', born: '' });
    rows(); draw(); var d = $('people').lastChild.querySelector('input[type=date]'); if (d) d.focus();
  });
  ['both', 'next', 'past'].forEach(function (v) { $('v-' + v).addEventListener('click', function () { view = v; all = false; draw(); }); });
  $('more').addEventListener('click', function () { all = !all; draw(); });
  rows(); draw();
  if (window.ResizeObserver) { var lw = 0; new ResizeObserver(function () { var w = $('chart').clientWidth; if (w !== lw && !$('out').hidden) { lw = w; var r = parse($('ref').value); if (r !== null) chart(r); } }).observe($('chart')); }

  $('ask-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var t = $('ask-text').value.trim(), st = $('ask-status');
    if (!t) { st.textContent = 'Write a few words first.'; return; }
    fetch('https://ntfy.sh/colony-feedback-8b797e9bd338', { method: 'POST', body: t, headers: { Title: 'age' } })
      .then(function (r) { if (!r.ok) throw 0; st.textContent = 'Sent. Thank you.'; $('ask-text').value = ''; })
      .catch(function () { st.textContent = 'Not sent. Please try again later.'; });
  });
  window.ageLab = { age: age, num: num, moments: moments, addMonths: addMonths, iso: iso, parse: parse };
})();
