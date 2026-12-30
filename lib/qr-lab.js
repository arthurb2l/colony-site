(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('cv'), g = cv.getContext('2d');
  var state = { text: 'https://colony.arthurbrejon.com/', level: 'M', enc: null, grid: null, view: 'damage', best: {} };
  var QZ = 4; // quiet zone, in modules
  var COL = {
    dark: '#10131c', light: '#ffffff',
    badD: '#b3002d', badL: '#ffc9d3',
    fixD: '#0a6a3c', fixL: '#bff0d3',
    funD: '#8a4b00', funL: '#ffe0b0'
  };
  var REGTINT = { 1: 'rgba(60,120,255,.55)', 2: 'rgba(150,80,255,.55)', 3: 'rgba(0,170,170,.55)', 4: 'rgba(255,140,0,.6)', 5: 'rgba(255,140,0,.6)' };
  var last = null; // last decode result

  function params() {
    try {
      var q = new URLSearchParams(location.search);
      if (q.get('t')) state.text = q.get('t').slice(0, 200);
      if (/^[LMQH]$/.test(q.get('l') || '')) state.level = q.get('l');
    } catch (e) { /* ignore */ }
    try { state.best = JSON.parse(localStorage.getItem('qrlab-best') || '{}') || {}; } catch (e) { state.best = {}; }
  }

  function rebuild() {
    var e = QR.encode(state.text, state.level);
    var msg = $('tmsg');
    if (!e) {
      msg.textContent = 'Too long for this lab at level ' + state.level + ': at most ' + QR.capacity(QR.MAXV, state.level) + ' bytes. Shorten it or pick a lower level.';
      msg.className = 'tmsg bad';
      return;
    }
    var bytes = e.bytes.length;
    msg.textContent = bytes + ' byte' + (bytes === 1 ? '' : 's') + ' · version ' + e.version + ' (' + e.size + '×' + e.size + ' squares) · room for ' + QR.capacity(e.version, state.level) + ' at this size';
    msg.className = 'tmsg';
    state.enc = e;
    state.grid = e.modules.map(function (r) { return r.slice(); });
    sized();
    update();
  }

  var cell = 10;
  function sized() {
    var e = state.enc; if (!e) return;
    var n = e.size + QZ * 2, css = cv.parentNode.clientWidth || 360;
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    cell = Math.max(2, Math.floor(css * dpr / n));
    cv.width = cv.height = cell * n;
  }

  function damagedSet() {
    var e = state.enc, out = [];
    for (var y = 0; y < e.size; y++) for (var x = 0; x < e.size; x++) if (state.grid[y][x] !== e.modules[y][x]) out.push([x, y]);
    return out;
  }

  // which modules belong to codewords the decoder repaired
  function fixedModules(r) {
    var set = {};
    if (!r || !r.blocks) return set;
    var e = state.enc, order = e.layout.order;
    var bad = {};
    r.blocks.forEach(function (b, bi) { (b.fixed || []).forEach(function (idx) { bad[bi + ':' + idx] = 1; }); });
    r.map.forEach(function (p, k) {
      if (!bad[p[0] + ':' + p[1]]) return;
      for (var bit = 0; bit < 8; bit++) { var q = order[k * 8 + bit]; if (q) set[q[0] + ',' + q[1]] = 1; }
    });
    return set;
  }

  function draw() {
    var e = state.enc, n = e.size, c = cell, reg = e.layout.reg;
    g.fillStyle = COL.light; g.fillRect(0, 0, cv.width, cv.height);
    var fixed = fixedModules(last), ok = last && last.ok;
    var dataBlockOf = null;
    if (state.view === 'parts') {
      dataBlockOf = {};
      e.map.forEach(function (p, k) {
        var isEc = p[1] >= e.shape[p[0]].data;
        for (var bit = 0; bit < 8; bit++) { var q = e.layout.order[k * 8 + bit]; if (q) dataBlockOf[q[0] + ',' + q[1]] = isEc ? 2 : 1; }
      });
    }
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var on = state.grid[y][x], changed = on !== e.modules[y][x], col;
      if (!changed) col = on ? COL.dark : COL.light;
      else if (reg[y][x] !== 0) col = on ? COL.funD : COL.funL;
      else if (ok && fixed[x + ',' + y]) col = on ? COL.fixD : COL.fixL;
      else if (fixed[x + ',' + y] && last.blocks) col = on ? COL.fixD : COL.fixL;
      else col = on ? COL.badD : COL.badL;
      var px = (x + QZ) * c, py = (y + QZ) * c;
      if (col !== COL.light) { g.fillStyle = col; g.fillRect(px, py, c, c); }
      if (dataBlockOf) {
        var r = reg[y][x], tint = r ? REGTINT[r] : (dataBlockOf[x + ',' + y] === 2 ? 'rgba(255,180,40,.55)' : dataBlockOf[x + ',' + y] === 1 ? 'rgba(40,160,255,.45)' : 'rgba(160,160,160,.5)');
        g.fillStyle = tint; g.fillRect(px, py, c, c);
      }
    }
    if (state.view === 'parts') {
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = Math.max(1, c / 10);
      // outline each codeword in block colours is too busy; outline the grid lightly
      for (var i = 0; i <= n; i++) { g.beginPath(); g.moveTo((QZ + i) * c, QZ * c); g.lineTo((QZ + i) * c, (QZ + n) * c); g.stroke(); g.beginPath(); g.moveTo(QZ * c, (QZ + i) * c); g.lineTo((QZ + n) * c, (QZ + i) * c); g.stroke(); }
    }
  }

  function pct(a, b) { return b ? Math.round(100 * a / b) : 0; }

  function update() {
    var e = state.enc; if (!e) return;
    last = QR.decode(state.grid);
    draw();
    var dmg = damagedSet(), total = e.size * e.size, reg = e.layout.reg, funHit = 0, finderHit = 0;
    dmg.forEach(function (p) { var r = reg[p[1]][p[0]]; if (r) funHit++; if (r === 1) finderHit++; });
    var share = pct(dmg.length, total);
    $('dmg').textContent = dmg.length ? (dmg.length + ' squares changed (' + share + '% of the code)') : 'Nothing damaged yet';
    var res = $('result'), rt = $('rtext');
    var stillMatches = last.ok && last.text === e.text;
    if (last.ok && stillMatches) {
      res.className = 'panel result ok';
      $('rhead').textContent = dmg.length ? 'Still reads, after repair' : 'Reads perfectly';
      rt.textContent = last.text;
      var key = state.level;
      if (dmg.length && (!state.best[key] || share > state.best[key])) { state.best[key] = share; try { localStorage.setItem('qrlab-best', JSON.stringify(state.best)); } catch (x) { /* ignore */ } }
    } else if (last.ok) {
      res.className = 'panel result warn';
      $('rhead').textContent = 'Reads, but says the wrong thing';
      rt.textContent = last.text;
    } else {
      res.className = 'panel result bad';
      $('rhead').textContent = 'Can\u2019t be read';
      rt.textContent = last.stage === 'format' ? 'The format strip is too damaged: the reader cannot tell which level and mask were used.'
        : last.stage === 'rs' ? 'Too many damaged bytes in one block. The repair needs more spare bytes than this level has.'
        : 'The repaired bytes do not make a valid message.';
    }
    // format line
    var f = last.format, ftxt;
    if (!f) ftxt = '';
    else if (f.dist > 3) ftxt = 'Both copies of the format strip are too damaged (' + Math.min(f.distA, f.distB) + ' of 15 bits wrong in the better one).';
    else ftxt = 'Format strip: level ' + f.lv + ', mask ' + f.mask + '. ' + (f.distA === 0 && f.distB === 0 ? 'Both copies are intact.' : f.dist === 0 ? 'One copy is damaged, but the other is intact.' : 'The better copy has ' + f.dist + ' wrong bit' + (f.dist === 1 ? '' : 's') + ', and up to 3 can be fixed.');
    $('fmt').textContent = ftxt;
    // blocks
    var bl = $('blocks'); bl.textContent = '';
    var worst = -1, worstTxt = '';
    if (last.blocks) {
      // count damaged bytes per block by comparing with the original
      var orig = e.blocks;
      last.raw.forEach(function (b, bi) {
        var wrong = 0; b.forEach(function (v, i) { if (v !== orig[bi][i]) wrong++; });
        var cap = last.blocks[bi].cap, okb = last.blocks[bi].ok;
        var li = document.createElement('li'); li.className = okb ? (wrong ? 'fixed' + (wrong * 2 > cap ? ' mid' : '') : '') : 'broken';
        var lab = document.createElement('span'); lab.className = 'bl';
        lab.textContent = (last.raw.length > 1 ? 'Block ' + (bi + 1) + ': ' : '') + wrong + ' of ' + b.length + ' bytes damaged';
        var meter = document.createElement('span'); meter.className = 'meter'; meter.setAttribute('aria-hidden', 'true');
        var fill = document.createElement('i'); fill.style.width = Math.min(100, 80 * wrong / Math.max(1, cap)) + '%'; meter.appendChild(fill);
        var mark = document.createElement('b'); mark.style.left = '80%'; mark.setAttribute('data-l', 'limit ' + cap); meter.appendChild(mark);
        if (cap && wrong / cap > worst) { worst = wrong / cap; worstTxt = wrong + ' of ' + cap + ' byte fixes used'; }
        var capt = document.createElement('span'); capt.className = 'cap';
        capt.textContent = okb ? (wrong ? 'All repaired. ' + (cap - wrong) + ' more can still be fixed.' : 'Up to ' + cap + ' damaged bytes can be fixed.') : (wrong - cap) + ' over the limit, so it cannot be repaired.';
        li.appendChild(lab); li.appendChild(meter); li.appendChild(capt); bl.appendChild(li);
      });
    }
    var strip = $('strip');
    strip.className = 'strip ' + (last.ok && stillMatches ? 'ok' : last.ok ? 'warn' : 'bad');
    $('sv').textContent = last.ok && stillMatches ? (dmg.length ? '\u2713 Still reads' : '\u2713 Reads') : last.ok ? '! Wrong text' : '\u2717 Unreadable';
    $('ss').textContent = dmg.length ? (worstTxt && last.ok ? worstTxt : share + '% damaged') : 'Draw on the code';
    $('warn').hidden = finderHit === 0;
    $('heal').disabled = !(last.ok && dmg.length);
    $('best').textContent = state.best[state.level] ? 'At level ' + state.level + ': ' + state.best[state.level] + '% damaged and it still read. Can you beat it?' : 'At level ' + state.level + ': none yet. How much can you break before it fails?';
  }

  // painting
  var paint = null;
  function cellAt(ev) {
    var r = cv.getBoundingClientRect(), n = state.enc.size + QZ * 2;
    var x = Math.floor((ev.clientX - r.left) / r.width * n) - QZ, y = Math.floor((ev.clientY - r.top) / r.height * n) - QZ;
    if (x < 0 || y < 0 || x >= state.enc.size || y >= state.enc.size) return null;
    return [x, y];
  }
  var raf = 0;
  function soon() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; update(); }); }
  function brush(p) {
    var r = +$('brush').value - 1;
    for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
      var x = p[0] + dx, y = p[1] + dy;
      if (x < 0 || y < 0 || x >= state.enc.size || y >= state.enc.size) continue;
      if (r > 0 && dx * dx + dy * dy > r * r + r) continue;
      state.grid[y][x] = paint;
    }
  }
  cv.addEventListener('pointerdown', function (ev) {
    if (!state.enc) return; var p = cellAt(ev); if (!p) return;
    ev.preventDefault(); cv.setPointerCapture(ev.pointerId);
    var tool = document.querySelector('#tool [aria-pressed=true]').dataset.t;
    paint = tool === 'ink' ? true : tool === 'erase' ? false : !state.grid[p[1]][p[0]];
    brush(p); soon();
  });
  cv.addEventListener('pointermove', function (ev) { if (paint === null) return; var p = cellAt(ev); if (p) { brush(p); soon(); } });
  function end() { paint = null; }
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);

  function seg(id, fn) {
    var box = $(id);
    box.addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b) return;
      box.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      fn(b);
    });
  }
  seg('level', function (b) { state.level = b.dataset.l; rebuild(); });
  seg('tool', function () { });
  seg('view', function (b) { state.view = b.dataset.v; $('legend-d').hidden = state.view !== 'damage'; $('legend-p').hidden = state.view !== 'parts'; draw(); });

  var tIn = $('t'), tt = 0;
  tIn.addEventListener('input', function () { clearTimeout(tt); tt = setTimeout(function () { state.text = tIn.value; rebuild(); }, 150); });

  function rand(n) { return Math.floor(Math.random() * n); }
  $('splash').addEventListener('click', function () {
    var n = state.enc.size, cx = 2 + rand(n - 4), cy = 2 + rand(n - 4), rr = 1.2 + Math.random() * n / 9, ink = Math.random() < 0.6;
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var d = Math.hypot(x - cx, y - cy) + (Math.random() - 0.5) * 1.6;
      if (d < rr) state.grid[y][x] = ink;
    }
    update();
  });
  $('logo').addEventListener('click', function () {
    var n = state.enc.size, s = Math.round(n * 0.3), o = Math.floor((n - s) / 2);
    for (var y = o; y < o + s; y++) for (var x = o; x < o + s; x++) state.grid[y][x] = false;
    var s2 = Math.max(1, Math.round(s * 0.45)), o2 = Math.floor((n - s2) / 2);
    for (y = o2; y < o2 + s2; y++) for (x = o2; x < o2 + s2; x++) state.grid[y][x] = true;
    update();
  });
  $('tear').addEventListener('click', function () {
    var n = state.enc.size, k = Math.round(n * 0.42);
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if ((n - 1 - x) + (n - 1 - y) < k - (Math.random() < 0.3 ? 1 : 0)) state.grid[y][x] = false;
    update();
  });
  $('heal').addEventListener('click', function () {
    if (!last || !last.ok) return;
    var e = QR.encode(last.text, last.level, last.mask);
    if (e && e.size === state.enc.size) { state.grid = e.modules.map(function (r) { return r.slice(); }); update(); }
  });
  $('reset').addEventListener('click', function () { state.grid = state.enc.modules.map(function (r) { return r.slice(); }); update(); });
  $('save').addEventListener('click', function () {
    var a = document.createElement('a'); a.download = 'scratched-qr.png'; a.href = cv.toDataURL('image/png'); document.body.appendChild(a); a.click(); a.remove();
  });
  $('link').addEventListener('click', function () {
    var u = location.origin + location.pathname + '?t=' + encodeURIComponent(state.text) + '&l=' + state.level;
    var done = function () { $('linkmsg').textContent = 'Link copied.'; };
    if (navigator.clipboard) navigator.clipboard.writeText(u).then(done, function () { $('linkmsg').textContent = u; });
    else $('linkmsg').textContent = u;
  });
  window.addEventListener('resize', function () { if (state.enc) { sized(); draw(); } });

  params();
  tIn.value = state.text;
  document.querySelectorAll('#level button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.l === state.level ? 'true' : 'false'); });
  rebuild();
})();
