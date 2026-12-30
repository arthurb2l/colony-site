(function () {
  'use strict';
  var q = document.getElementById('q'), qn = document.getElementById('qn'), none = document.getElementById('none');
  if (!q) return;
  var secs = [].slice.call(document.querySelectorAll('.tp section'));
  var chips = {};
  [].forEach.call(document.querySelectorAll('.jump a'), function (a) { chips[a.getAttribute('href').slice(1)] = a; });
  var items = [];
  secs.forEach(function (s) {
    [].forEach.call(s.querySelectorAll('li'), function (li) {
      var a = li.querySelector('a'), t = a.querySelector('.t');
      items.push({ li: li, a: a, t: t, sec: s, text: t.textContent, key: norm(a.textContent + ' ' + a.getAttribute('href').replace(/[-.]/g, ' ')) });
    });
  });
  var total = items.length;
  function norm(t) { return t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function esc(t) { return t.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function mark(text, words) {
    // highlight the first match of each word in the visible title
    var low = norm(text), spans = [];
    words.forEach(function (w) { var i = low.indexOf(w); if (i >= 0) spans.push([i, i + w.length]); });
    spans.sort(function (x, y) { return x[0] - y[0]; });
    var out = '', at = 0;
    spans.forEach(function (sp) { if (sp[0] < at) return; out += esc(text.slice(at, sp[0])) + '<mark>' + esc(text.slice(sp[0], sp[1])) + '</mark>'; at = sp[1]; });
    return out + esc(text.slice(at));
  }
  function run() {
    var words = norm(q.value).split(/\s+/).filter(Boolean), shown = 0, per = {};
    items.forEach(function (it) {
      var ok = words.every(function (w) { return it.key.indexOf(w) >= 0; });
      it.li.hidden = !ok;
      if (words.length && ok) it.t.innerHTML = mark(it.text, words); else it.t.textContent = it.text;
      if (ok) { shown++; per[it.sec.id] = (per[it.sec.id] || 0) + 1; }
    });
    secs.forEach(function (s) {
      var n = per[s.id] || 0, c = chips[s.id];
      s.hidden = n === 0;
      s.querySelector('h2 .n').textContent = n;
      if (c) { c.querySelector('span').textContent = n; c.classList.toggle('empty', n === 0); }
    });
    none.hidden = shown > 0;
    qn.textContent = words.length ? (shown === 1 ? '1 page matches.' : shown + ' of ' + total + ' pages match.') : '';
  }
  q.addEventListener('input', run);
  q.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { var first = items.filter(function (it) { return !it.li.hidden; })[0]; if (first && q.value.trim()) { e.preventDefault(); location.href = first.a.href; } }
    if (e.key === 'Escape') { q.value = ''; run(); }
  });
  var jw = document.querySelector('.jump-wrap'), jn = document.getElementById('jump');
  function edge() { if (jw && jn) jw.classList.toggle('end', jn.scrollLeft + jn.clientWidth >= jn.scrollWidth - 4); }
  if (jn) { jn.addEventListener('scroll', edge, { passive: true }); window.addEventListener('resize', edge); edge(); }
  if (q.value) run();
})();
