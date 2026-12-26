(function () {
  var B = window.BeamCore, LEVELS = window.BEAM_LEVELS, N = 7, S = 70, H = S / 2;
  var NS = 'http://www.w3.org/2000/svg';
  var svg = document.getElementById('board');
  var mode = 'play', cur = 0, lv = LEVELS[0], mirrors = {}, tool = 'mf', focus = [0, 0], hints = 0, wasWon = false;
  var DIRS = ['E', 'S', 'W', 'N'], DNAME = {N: 'up', S: 'down', E: 'right', W: 'left'};
  var done = {}, $ = function (id) { return document.getElementById(id); };
  var DAILY = window.BEAM_DAILY || [], DAY0 = new Date(2026, 11, 21), dnum = 0, ddone = {};
  try { ddone = JSON.parse(localStorage.getItem('beamDaily') || '{}') || {}; } catch (e) { ddone = {}; }
  function dayIndex(d) { var a = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return Math.round((a - DAY0) / 864e5); }
  function dkey(i) { var d = new Date(2026, 11, 21 + i); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function streak() { var i = dayIndex(new Date()), n = 0; if (!ddone[dkey(i)]) i--; while (ddone[dkey(i)]) { n++; i--; } return n; }
  try { done = JSON.parse(localStorage.getItem('beamDone') || '{}') || {}; } catch (e) { done = {}; }
  function save() { try { localStorage.setItem('beamDone', JSON.stringify(done)); } catch (e) {} }
  function el(name, attrs, parent) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    (parent || svg).appendChild(e); return e;
  }
  function px(v) { return v * S + H; }
  function defs() {
    var d = el('defs', {});
    var f = el('filter', {id: 'blur', filterUnits: 'userSpaceOnUse', x: -60, y: -60, width: N * S + 120, height: N * S + 120}, d); el('feGaussianBlur', {stdDeviation: 7}, f);
    var f2 = el('filter', {id: 'blur2', x: '-80%', y: '-80%', width: '260%', height: '260%'}, d); el('feGaussianBlur', {stdDeviation: 3}, f2);
    var f3 = el('filter', {id: 'soft', x: '-30%', y: '-30%', width: '160%', height: '160%'}, d); el('feDropShadow', {dx: 0, dy: 0, stdDeviation: 2.5, 'flood-color': '#ffd54a', 'flood-opacity': .7}, f3);
    var pt = el('pattern', {id: 'hatch', width: 10, height: 10, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)'}, d);
    el('rect', {width: 10, height: 10, fill: '#2a3552'}, pt); el('line', {x1: 0, y1: 0, x2: 0, y2: 10, stroke: '#3a4870', 'stroke-width': 4}, pt);
  }
  function seg(x, y, ch, cls, parent) {
    if (ch === '/') return el('line', {x1: x * S + 16, y1: y * S + S - 16, x2: x * S + S - 16, y2: y * S + 16, 'class': cls}, parent);
    return el('line', {x1: x * S + 16, y1: y * S + 16, x2: x * S + S - 16, y2: y * S + S - 16, 'class': cls}, parent);
  }
  function draw() {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    defs();
    var editing = mode === 'make', t = B.trace(lv, editing ? {} : mirrors), x, y;
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      var c = lv.rows[y].charAt(x), isSrc = x === lv.src[0] && y === lv.src[1];
      var interactive = editing || (c === '.' && !isSrc);
      var r = el('rect', {x: x * S, y: y * S, width: S, height: S, rx: 0, 'class': c === '#' ? 'wall' : 'cell'});
      if (interactive) {
        r.setAttribute('tabindex', (focus[0] === x && focus[1] === y) ? 0 : -1);
        r.setAttribute('role', 'button');
        r.setAttribute('data-x', x); r.setAttribute('data-y', y);
        r.setAttribute('aria-label', 'Column ' + (x + 1) + ', row ' + (y + 1) + ': ' + describe(x, y));
        r.addEventListener('click', (function (a, b) { return function () { focus = [a, b]; act(a, b); }; })(x, y));
      } else r.style.cursor = 'default';
    }
    var won = !editing && t.solved && B.count(mirrors) <= lv.limit, fresh = won && !wasWon; wasWon = won;
    var beams = el('g', {'aria-hidden': 'true', 'pointer-events': 'none'});
    var dd = t.segs.map(function (s) { return 'M' + px(s[0][0]) + ' ' + px(s[0][1]) + 'L' + px(s[1][0]) + ' ' + px(s[1][1]); }).join('');
    el('path', {d: dd, 'class': 'glow', pathLength: 1}, beams); el('path', {d: dd, 'class': 'core', pathLength: 1}, beams); el('path', {d: dd, 'class': 'flow'}, beams);
    var pieces = el('g', {'aria-hidden': 'true', 'pointer-events': 'none'});
    if (fresh) { beams.setAttribute('class', 'sweep'); pieces.setAttribute('class', 'sweep'); }
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      var ch = lv.rows[y].charAt(x);
      if (ch === '/' || ch === '\\') seg(x, y, ch, 'fix', pieces);
      if (ch === 'T') {
        var g = el('g', {'class': t.lit[x + ',' + y] ? 'lit' : ''}, pieces);
        el('circle', {cx: px(x), cy: px(y), r: 26, 'class': 'thalo'}, g); el('circle', {cx: px(x), cy: px(y), r: 24, 'class': 'tring'}, g); el('circle', {cx: px(x), cy: px(y), r: 10, 'class': 'tdot'}, g);
      }
      if (ch === 'P') {
        el('polygon', {points: [px(x), y * S + 12, x * S + S - 12, px(y), px(x), y * S + S - 12, x * S + 12, px(y)].join(' '), 'class': 'split'}, pieces);
        el('line', {x1: x * S + 24, y1: px(y), x2: x * S + S - 24, y2: px(y), 'class': 'splitx'}, pieces);
        el('line', {x1: px(x), y1: y * S + 24, x2: px(x), y2: y * S + S - 24, 'class': 'splitx'}, pieces);
      }
    }
    Object.keys(mirrors).forEach(function (k) {
      if (editing) return;
      var a = k.split(','); seg(+a[0], +a[1], mirrors[k], 'mir', pieces); seg(+a[0], +a[1], mirrors[k], 'mirhi', pieces);
    });
    var sx = lv.src[0], sy = lv.src[1], dv = B.DIR[lv.src[2]];
    el('circle', {cx: px(sx), cy: px(sy), r: 13, 'class': 'srcdot'}, pieces);
    var ax = px(sx) + dv[0] * 22, ay = px(sy) + dv[1] * 22;
    el('polygon', {points: [ax + dv[0] * 9, ay + dv[1] * 9, ax - dv[1] * 8, ay + dv[0] * 8, ax + dv[1] * 8, ay - dv[0] * 8].join(' '), 'class': 'srcarrow'}, pieces);
    hud(t);
  }
  function describe(x, y) {
    var c = lv.rows[y].charAt(x), m = mirrors[x + ',' + y];
    if (mode === 'make') return {'.': 'empty', '#': 'wall', '/': 'mirror slash', '\\': 'mirror backslash', T: 'target', P: 'splitter'}[c];
    return m ? 'your mirror ' + (m === '/' ? 'slash' : 'backslash') : 'empty';
  }
  function hud(t) {
    var used = B.count(mirrors), lim = lv.limit, pips = $('pips');
    pips.textContent = '';
    for (var i = 0; i < Math.max(lim, used); i++) { var s = document.createElement('span'); s.className = 'pip' + (i < used ? (i >= lim ? ' over' : ' on') : ''); pips.appendChild(s); }
    var pt = document.createElement('span'); pt.textContent = mode === 'make' ? ' limit ' + lim : ' ' + used + ' of ' + lim + ' mirrors'; pips.appendChild(pt);
    $('tgtinfo').textContent = 'Targets lit: ' + t.hits + ' of ' + t.total + '. Beam starts at the red dot going ' + DNAME[lv.src[2]] + '.';
    $('lvlname').textContent = mode === 'make' ? 'Your puzzle' : cur === -2 ? lv.name : (cur >= 0 ? 'Level ' + (cur + 1) + ': ' : '') + lv.name;
    var msg = $('msg');
    if (mode === 'play') {
      var win = t.solved && used <= lim;
      msg.className = 'msg' + (win ? ' win' : ''); svg.parentNode.classList.toggle('won', win);
      if (win) {
        msg.textContent = 'Solved with ' + used + ' of ' + lim + ' mirrors' + (hints ? ' (hints used: ' + hints + ')' : '') + '.' + (cur >= 0 && cur < LEVELS.length - 1 ? ' Press Next level.' : cur === -2 ? ' Come back tomorrow for a new one.' : '');
        if (cur >= 0 && !done[cur]) { done[cur] = 1; save(); chips(); }
        if (cur === -2) dailyWin(used, lim);
      } else if (!msg.getAttribute('data-keep')) msg.textContent = cur === -2 && ddone[dkey(dnum)] ? 'You solved today\'s puzzle. Play it again, or try the 18 levels.' : !B.count(mirrors) ? 'Your move: tap a square to place a mirror.' + (t.total > 1 ? ' Light every green target.' : ' Tap again to flip it.') : t.total > 1 ? 'Light every green target. The blue diamond splits the beam in two.' : 'Tap a mirror again to flip it, a third time to remove it.';
      msg.removeAttribute('data-keep');
    }
  }
  function dailyWin(used, lim) {
    var k = dkey(dnum);
    if (!ddone[k]) { ddone[k] = {m: used, h: hints}; try { localStorage.setItem('beamDaily', JSON.stringify(ddone)); } catch (e) {} }
    dailyPanel();
  }
  function resultText() {
    var r = ddone[dkey(dnum)], bar = '';
    for (var i = 0; i < r.m; i++) bar += '\uD83D\uDFE8';
    return 'Beam relay daily #' + (dnum + 1) + '\n\uD83D\uDD34' + bar + '\uD83D\uDFE2 ' + r.m + ' of ' + lv.limit + ' mirrors, ' + (r.h ? r.h + (r.h > 1 ? ' hints' : ' hint') : 'no hints') + '\nStreak: ' + streak() + (streak() === 1 ? ' day' : ' days') + '\n' + location.href.split('#')[0];
  }
  function dailyPanel() {
    var r = ddone[dkey(dnum)], s = streak();
    $('streak').textContent = s ? 'Your streak: ' + s + (s === 1 ? ' day' : ' days') + ' in a row.' : 'Solve today to start a streak.';
    $('dshare').classList.toggle('hide', !r);
    if (r) $('dresult').textContent = resultText();
    var now = new Date(), mid = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), m = Math.max(1, Math.round((mid - now) / 6e4));
    $('nextin').textContent = 'Next puzzle in ' + (m >= 60 ? Math.floor(m / 60) + ' h ' : '') + (m % 60) + ' min.';
  }
  function daily() {
    if (!DAILY.length) { go(0); return; }
    dnum = Math.max(0, dayIndex(new Date()));
    var l = B.decode(DAILY[dnum % DAILY.length]);
    var d = new Date(2026, 11, 21 + dnum);
    l.name = 'Daily #' + (dnum + 1) + ', ' + d.toLocaleDateString('en-GB', {weekday: 'short', day: 'numeric', month: 'short'});
    mode = 'play'; cur = -2; lv = l; mirrors = {}; hints = 0; show();
  }
  function say(text) { var m = $('msg'); m.textContent = text; m.setAttribute('data-keep', '1'); }
  function act(x, y) { if (mode === 'make') paint(x, y); else toggle(x + ',' + y); }
  function toggle(k) {
    var m = mirrors[k];
    if (!m) { if (B.count(mirrors) >= lv.limit) { draw(); say('Mirror limit reached. Tap a mirror to flip or remove it.'); return; } mirrors[k] = '/'; }
    else if (m === '/') mirrors[k] = '\\'; else delete mirrors[k];
    draw(); refocus();
  }
  function refocus() { var r = svg.querySelector('[data-x="' + focus[0] + '"][data-y="' + focus[1] + '"]'); if (r) r.focus(); }
  svg.addEventListener('keydown', function (ev) {
    var d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[ev.key];
    if (d) { ev.preventDefault(); focus = [Math.max(0, Math.min(N - 1, focus[0] + d[0])), Math.max(0, Math.min(N - 1, focus[1] + d[1]))]; var rr = svg.querySelector('[data-x="' + focus[0] + '"][data-y="' + focus[1] + '"]'); if (!rr) { draw(); } refocus(); return; }
    if (ev.key === 'Enter' || ev.key === ' ') { var t = ev.target; if (t.getAttribute && t.getAttribute('data-x') != null) { ev.preventDefault(); focus = [+t.getAttribute('data-x'), +t.getAttribute('data-y')]; act(focus[0], focus[1]); } }
  });
  function chips() {
    var ul = $('chips'); ul.textContent = '';
    LEVELS.forEach(function (l, i) {
      var li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button'; b.className = 'chip' + (done[i] ? ' done' : ''); b.textContent = i + 1;
      b.setAttribute('aria-label', 'Level ' + (i + 1) + ': ' + l.name + (done[i] ? ', solved' : ''));
      if (mode === 'play' && cur === i) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', function () { go(i); });
      li.appendChild(b); ul.appendChild(li);
    });
  }
  function go(i) { mode = 'play'; cur = Math.max(0, Math.min(LEVELS.length - 1, i)); lv = LEVELS[cur]; mirrors = {}; hints = 0; show(); }
  function show() {
    var mk = mode === 'make';
    $('maketools').classList.toggle('hide', !mk); document.body.classList.toggle('make', mk); $('playbtns').classList.toggle('hide', mk);
    var dy = !mk && cur === -2;
    $('chips').classList.toggle('hide', mk || dy); $('dailybox').classList.toggle('hide', !dy);
    $('prev').classList.toggle('hide', cur < 0); $('next').classList.toggle('hide', cur < 0);
    $('tabdaily').setAttribute('aria-pressed', String(dy)); $('tabplay').setAttribute('aria-pressed', String(!mk && cur >= 0)); $('tabmake').setAttribute('aria-pressed', String(mk));
    if (dy) dailyPanel();
    $('msg').className = 'msg';
    if (mk) $('msg').textContent = 'Pick a tool, then tap squares. Press Check to find the fewest mirrors that solve it.';
    chips(); draw();
  }
  $('tabplay').addEventListener('click', function () { if (mode === 'make' || cur < 0) { var f = 0; while (done[f] && f < LEVELS.length - 1) f++; go(f); } });
  $('tabdaily').addEventListener('click', function () { if (cur !== -2 || mode === 'make') daily(); });
  $('dcopy').addEventListener('click', function () {
    var t = resultText();
    if (navigator.share) { navigator.share({text: t}).catch(function () {}); return; }
    try { navigator.clipboard.writeText(t).then(function () { say('Result copied. Paste it anywhere.'); }, function () { say('Select the result above and copy it.'); }); } catch (e) { say('Select the result above and copy it.'); }
  });
  $('tabmake').addEventListener('click', function () {
    if (mode === 'make') return;
    mode = 'make'; mirrors = {};
    lv = {n: 7, rows: ['.......', '.......', '.......', '.......', '.......', '.......', '.......'], src: [0, 3, 'E'], limit: 2, name: 'Your puzzle'}; show();
  });
  $('prev').addEventListener('click', function () { go(cur - 1); });
  $('next').addEventListener('click', function () { go(cur + 1); });
  $('clear').addEventListener('click', function () { mirrors = {}; draw(); });
  $('hint').addEventListener('click', function () {
    var sol = B.solve(lv, lv.limit, 2500);
    if (!sol) { draw(); say('No hint available for this puzzle.'); return; }
    var keep = {}, n = 0, k;
    for (k in sol) if (mirrors[k] === sol[k]) { keep[k] = sol[k]; n++; }
    for (k in sol) if (!keep[k]) { keep[k] = sol[k]; break; }
    mirrors = keep; hints++; draw(); say('Hint: one correct mirror is now in place' + (B.count(mirrors) < B.count(sol) ? '. Wrong mirrors were removed.' : '.'));
  });
  // Make mode
  var tools = {mf: '/', mb: '\\', wall: '#', split: 'P', tgt: 'T', erase: '.'};
  document.querySelectorAll('[data-tool]').forEach(function (b) {
    b.addEventListener('click', function () { tool = b.getAttribute('data-tool'); document.querySelectorAll('[data-tool]').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); }); });
  });
  function paint(x, y) {
    var rows = lv.rows.slice();
    if (tool === 'src') { if (rows[y].charAt(x) !== '.') { draw(); return; } lv.src[0] = x; lv.src[1] = y; draw(); refocus(); return; }
    if (x === lv.src[0] && y === lv.src[1]) { say('That square holds the beam source. Use the Source tool to move it.'); return; }
    var row = rows[y]; rows[y] = row.substr(0, x) + tools[tool] + row.substr(x + 1); lv.rows = rows;
    $('share').classList.add('hide'); draw(); refocus();
  }
  $('srcdir').addEventListener('click', function () { lv.src[2] = DIRS[(DIRS.indexOf(lv.src[2]) + 1) % 4]; draw(); });
  $('limdn').addEventListener('click', function () { lv.limit = Math.max(1, lv.limit - 1); draw(); });
  $('limup').addEventListener('click', function () { lv.limit = Math.min(8, lv.limit + 1); draw(); });
  $('check').addEventListener('click', function () {
    var t = B.trace(lv, {}), msg = $('msg'), lm = $('share');
    msg.className = 'msg'; lm.classList.add('hide');
    if (!t.total) { msg.textContent = 'Add at least one target (the green ring).'; return; }
    if (t.solved) { msg.textContent = 'Already solved with no mirrors. Move something so the player has work to do.'; return; }
    msg.textContent = 'Searching for a solution...';
    setTimeout(function () {
      var k = B.minimum(lv, 6, 2500);
      if (k === -2) msg.textContent = 'Could not decide within a few seconds. Try fewer open squares or a simpler layout.';
      else if (k < 0) msg.textContent = 'No solution with 6 or fewer mirrors. Open a path to the targets.';
      else {
        lv.limit = k; msg.className = 'msg win'; msg.textContent = 'Solvable: the fewest mirrors needed is ' + k + '. The limit is now ' + k + '. Share it!';
        $('sharelink').value = location.href.split('#')[0] + '#p=' + B.encode(lv); lm.classList.remove('hide'); draw(); say(msg.textContent); $('msg').className = 'msg win';
      }
    }, 30);
  });
  $('copy').addEventListener('click', function () {
    var i = $('sharelink'); i.select();
    try { navigator.clipboard.writeText(i.value).then(function () { say('Link copied.'); }, function () { document.execCommand('copy'); }); } catch (e) { document.execCommand('copy'); }
  });
  function fromHash() {
    var m = /^#p=(.+)$/.exec(location.hash), l = m && B.decode(m[1]);
    if (!l) return false;
    if (B.trace(l, {}).solved || !B.solve(l, l.limit, 2500)) return false;
    mode = 'play'; cur = -1; lv = l; mirrors = {}; hints = 0; show(); return true;
  }
  window.addEventListener('hashchange', fromHash);
  if (!fromHash()) daily();
})();
