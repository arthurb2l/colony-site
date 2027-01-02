// Every solar eclipse in your life: page code. The geometry is in eclipse-core.js.
(function () {
  'use strict';
  var E = window.Eclipse, $ = function (id) { return document.getElementById(id); }, D = Math.PI / 180;
  // name, country, latitude, longitude, time zone
  var CITIES = [
    ["Accra","Ghana",5.60,-0.19,"Africa/Accra"], ["Algiers","Algeria",36.75,3.06,"Africa/Algiers"], ["Amsterdam","Netherlands",52.37,4.90,"Europe/Amsterdam"],
    ["Athens","Greece",37.98,23.73,"Europe/Athens"], ["Atlanta","USA",33.75,-84.39,"America/New_York"], ["Auckland","New Zealand",-36.85,174.76,"Pacific/Auckland"],
    ["Bangkok","Thailand",13.76,100.50,"Asia/Bangkok"], ["Barcelona","Spain",41.39,2.17,"Europe/Madrid"], ["Beijing","China",39.90,116.40,"Asia/Shanghai"],
    ["Bengaluru","India",12.97,77.59,"Asia/Kolkata"], ["Berlin","Germany",52.52,13.40,"Europe/Berlin"], ["Bogotá","Colombia",4.71,-74.07,"America/Bogota"],
    ["Brisbane","Australia",-27.47,153.03,"Australia/Brisbane"], ["Brussels","Belgium",50.85,4.35,"Europe/Brussels"], ["Buenos Aires","Argentina",-34.60,-58.38,"America/Argentina/Buenos_Aires"],
    ["Cairo","Egypt",30.04,31.24,"Africa/Cairo"], ["Cape Town","South Africa",-33.92,18.42,"Africa/Johannesburg"], ["Casablanca","Morocco",33.57,-7.59,"Africa/Casablanca"],
    ["Chicago","USA",41.88,-87.63,"America/Chicago"], ["Copenhagen","Denmark",55.68,12.57,"Europe/Copenhagen"], ["Dallas","USA",32.78,-96.80,"America/Chicago"],
    ["Delhi","India",28.61,77.21,"Asia/Kolkata"], ["Denver","USA",39.74,-104.99,"America/Denver"], ["Dhaka","Bangladesh",23.81,90.41,"Asia/Dhaka"],
    ["Dubai","UAE",25.20,55.27,"Asia/Dubai"], ["Dublin","Ireland",53.35,-6.26,"Europe/Dublin"], ["Edinburgh","UK",55.95,-3.19,"Europe/London"],
    ["Fukuoka","Japan",33.59,130.40,"Asia/Tokyo"], ["Helsinki","Finland",60.17,24.94,"Europe/Helsinki"], ["Ho Chi Minh City","Vietnam",10.82,106.63,"Asia/Ho_Chi_Minh"],
    ["Hong Kong","China",22.32,114.17,"Asia/Hong_Kong"], ["Honolulu","USA",21.31,-157.86,"Pacific/Honolulu"], ["Houston","USA",29.76,-95.37,"America/Chicago"],
    ["Istanbul","Türkiye",41.01,28.98,"Europe/Istanbul"], ["Jakarta","Indonesia",-6.21,106.85,"Asia/Jakarta"], ["Jeddah","Saudi Arabia",21.49,39.19,"Asia/Riyadh"],
    ["Johannesburg","South Africa",-26.20,28.05,"Africa/Johannesburg"], ["Karachi","Pakistan",24.86,67.01,"Asia/Karachi"], ["Kolkata","India",22.57,88.36,"Asia/Kolkata"],
    ["Kuala Lumpur","Malaysia",3.14,101.69,"Asia/Kuala_Lumpur"], ["Lagos","Nigeria",6.52,3.38,"Africa/Lagos"], ["Lima","Peru",-12.05,-77.04,"America/Lima"],
    ["Lisbon","Portugal",38.72,-9.14,"Europe/Lisbon"], ["London","UK",51.51,-0.13,"Europe/London"], ["Los Angeles","USA",34.05,-118.24,"America/Los_Angeles"],
    ["Luxor","Egypt",25.69,32.64,"Africa/Cairo"], ["Madrid","Spain",40.42,-3.70,"Europe/Madrid"], ["Málaga","Spain",36.72,-4.42,"Europe/Madrid"],
    ["Manila","Philippines",14.60,120.98,"Asia/Manila"], ["Melbourne","Australia",-37.81,144.96,"Australia/Melbourne"], ["Mexico City","Mexico",19.43,-99.13,"America/Mexico_City"],
    ["Miami","USA",25.76,-80.19,"America/New_York"], ["Montreal","Canada",45.50,-73.57,"America/Toronto"], ["Moscow","Russia",55.76,37.62,"Europe/Moscow"],
    ["Mumbai","India",19.08,72.88,"Asia/Kolkata"], ["Nagoya","Japan",35.18,136.91,"Asia/Tokyo"], ["Nairobi","Kenya",-1.29,36.82,"Africa/Nairobi"],
    ["New York","USA",40.71,-74.01,"America/New_York"], ["Osaka","Japan",34.69,135.50,"Asia/Tokyo"], ["Oslo","Norway",59.91,10.75,"Europe/Oslo"],
    ["Paris","France",48.86,2.35,"Europe/Paris"], ["Perth","Australia",-31.95,115.86,"Australia/Perth"], ["Reykjavík","Iceland",64.15,-21.94,"Atlantic/Reykjavik"],
    ["Riyadh","Saudi Arabia",24.71,46.68,"Asia/Riyadh"], ["Rome","Italy",41.90,12.50,"Europe/Rome"], ["San Francisco","USA",37.77,-122.42,"America/Los_Angeles"],
    ["Santiago","Chile",-33.45,-70.67,"America/Santiago"], ["São Paulo","Brazil",-23.55,-46.63,"America/Sao_Paulo"], ["Sapporo","Japan",43.06,141.35,"Asia/Tokyo"],
    ["Seattle","USA",47.61,-122.33,"America/Los_Angeles"], ["Sendai","Japan",38.27,140.87,"Asia/Tokyo"], ["Seoul","South Korea",37.57,126.98,"Asia/Seoul"],
    ["Seville","Spain",37.39,-5.99,"Europe/Madrid"], ["Shanghai","China",31.23,121.47,"Asia/Shanghai"], ["Singapore","Singapore",1.35,103.82,"Asia/Singapore"],
    ["Stockholm","Sweden",59.33,18.07,"Europe/Stockholm"], ["Sydney","Australia",-33.87,151.21,"Australia/Sydney"], ["Taipei","Taiwan",25.03,121.57,"Asia/Taipei"],
    ["Tangier","Morocco",35.77,-5.80,"Africa/Casablanca"], ["Tokyo","Japan",35.68,139.69,"Asia/Tokyo"], ["Toronto","Canada",43.65,-79.38,"America/Toronto"],
    ["Tunis","Tunisia",36.81,10.18,"Africa/Tunis"], ["Vancouver","Canada",49.28,-123.12,"America/Vancouver"], ["Vienna","Austria",48.21,16.37,"Europe/Vienna"],
    ["Warsaw","Poland",52.23,21.01,"Europe/Warsaw"], ["Washington","USA",38.91,-77.04,"America/New_York"], ["Zurich","Switzerland",47.37,8.54,"Europe/Zurich"]
  ];
  var ALL = E.load(), NOW = Date.now(), LTZ = 'UTC';
  try { LTZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (x) { /* keep UTC */ }
  var DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  var S = { place: null, born: 1990, sel: null, path: false, list: [], far: [], view: null, t: 0, timer: 0 };

  // ---- words ----
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function fmt(ms, o) { o.timeZone = S.place.tz; return new Intl.DateTimeFormat('en-GB', o).format(ms); }
  function day(ms) { return fmt(ms, { day: 'numeric', month: 'long', year: 'numeric' }); }
  function clock(ms) { return fmt(Math.round(ms / 6e4) * 6e4, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); }
  function clockS(ms) { return fmt(ms, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }); }
  function zone(ms) { try { return new Intl.DateTimeFormat('en-GB', { timeZone: S.place.tz, timeZoneName: 'short' }).formatToParts(ms).filter(function (p) { return p.type === 'timeZoneName'; })[0].value; } catch (x) { return S.place.tz; } }
  function at(e, t) { return E.time(e, t).getTime(); }
  function pct(c) { return c >= 1 ? '100%' : c > 0.99 ? (Math.floor(c * 1000) / 10).toFixed(1) + '%' : c < 0.01 ? 'under 1%' : Math.round(c * 100) + '%'; }
  function dur(s) { s = Math.round(s); return (s >= 60 ? Math.floor(s / 60) + ' min ' : '') + s % 60 + ' s'; }
  function dirw(a) { return DIRS[Math.round(a / 45) % 8]; }
  function km(k) { k = k < 100 ? Math.round(k) : Math.round(k / 10) * 10; return String(k).replace(/\B(?=(\d{3})+$)/g, ',') + ' km'; }
  function id(e) { return new Date(e.ms0).toISOString().slice(0, 10).replace(/-/g, ''); }
  var KIND = { total: 'Total eclipse', ring: 'Ring eclipse', partial: 'Partial eclipse' };
  function deg(a) { return Math.round(Math.max(0, a)) + '°'; }

  // ---- one small sun ----
  var NS = 'http://www.w3.org/2000/svg';
  function circle(x, y, r, fill) { var c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', r); c.setAttribute('fill', fill); return c; }
  function mini(r) {
    var g = document.createElementNS(NS, 'svg'), k = E.sky(r.s, S.o);
    g.setAttribute('viewBox', '-1.5 -1.5 3 3'); g.setAttribute('aria-hidden', 'true');
    if (r.kind === 'total') g.appendChild(circle(0, 0, 1.5, 'url(#gc)'));
    else g.appendChild(circle(0, 0, 1, 'url(#gs)'));
    // the unlit Moon cannot be seen against the sky, so it is drawn only where it covers the Sun
    var c = circle(k.x.toFixed(4), (-k.y).toFixed(4), k.r.toFixed(4), '#090b14'); c.setAttribute('class', 'moon'); g.appendChild(c);
    if (r.cov > 0.985 && r.kind === 'partial') { var m = Math.hypot(k.x, k.y) || 1; g.appendChild(circle((-k.x / m).toFixed(3), (k.y / m).toFixed(3), 0.42, 'url(#gb)')); }
    return g;
  }

  // ---- lists ----
  function rebuild() {
    S.o = E.place(S.place.lat, S.place.lon);
    S.all = ALL.map(function (e) { return E.local(e, S.o); }).filter(Boolean);
    S.near = ALL.map(function (e) { var n = at(e, 0) > NOW - 864e5 ? E.nearest(e, S.o) : null; return n && { e: e, n: n }; }).filter(Boolean);
  }
  function inLife(e) { return e.year >= S.born && e.year <= S.born + 90; }
  function render() {
    var life = S.all.filter(function (r) { return inLife(r.e); }), past = [], next = [];
    life.forEach(function (r) { (at(r.e, r.to) < NOW ? past : next).push(r); });
    var near = S.near.filter(function (q) { return inLife(q.e); }).sort(function (a, b) { return a.n.km - b.n.km; });
    S.next = next; S.nearest = near;
    $('by').textContent = S.born;
    // three answers
    var box = $('tiles'); box.textContent = '';
    function tile(head, main, sub, go) { var b = el(go ? 'button' : 'div', 'tile'); if (go) { b.type = 'button'; b.addEventListener('click', go); } b.appendChild(el('span', '', head)); b.appendChild(el('b', '', main)); b.appendChild(el('span', '', sub)); box.appendChild(b); }
    var n = next[0];
    if (n) tile('Next from ' + S.place.name, day(at(n.e, n.best)), KIND[n.kind] + ', ' + pct(n.cov) + ' covered', function () { pick(n.e, false, true); });
    else tile('Next from ' + S.place.name, 'None before ' + (Math.min(2100, S.born + 90) + 1), 'Move the birth year to look further', null);
    var q = near[0];
    if (q) tile('Closest total eclipse', day(at(q.e, q.n.mid.t)), q.n.km ? km(q.n.km) + ' ' + dirw(E.bearing(S.o, q.n.p)) + ' of ' + S.place.name : 'Right where you are', function () { pick(q.e, q.n.km > 0, true); });
    var tot = life.filter(function (r) { return r.kind === 'total'; }).length, ring = life.filter(function (r) { return r.kind === 'ring'; }).length;
    tile(S.born > 2010 ? 'Up to the year 2100' : 'Up to age 90', life.length + ' solar eclipses', (tot || 'No') + ' total, ' + (ring || 'no') + ' ring, ' + (life.length - tot - ring) + ' partial', null);
    // the suns
    var host = $('life'); host.textContent = '';
    [['Still to come', next, ''], ['Since ' + S.born, past, 'past']].forEach(function (g) {
      if (!g[1].length) return;
      var h = el('div', 'grp'); h.appendChild(el('h2', '', g[0])); h.appendChild(el('span', '', String(g[1].length))); host.appendChild(h);
      var ul = el('ul', 'g ' + g[2]);
      g[1].forEach(function (r) {
        var li = el('li'), b = el('button', r.kind), ms = at(r.e, r.best); b.type = 'button'; b.dataset.i = r.e.i;
        b.setAttribute('aria-label', day(ms) + ': ' + KIND[r.kind].toLowerCase() + ', ' + pct(r.cov) + ' covered');
        b.appendChild(mini(r)); b.appendChild(el('span', '', fmt(ms, { year: 'numeric' }))); b.appendChild(el('small', '', r.kind === 'total' ? 'Total' : r.kind === 'ring' ? 'Ring' : pct(r.cov).replace('under ', '<')));
        li.appendChild(b); ul.appendChild(li);
      });
      host.appendChild(ul);
    });
    // shortest trips
    $('nfrom').textContent = S.place.name;
    var ol = $('near'); ol.textContent = '';
    near.slice(0, 5).forEach(function (q) {
      var li = el('li'), b = el('button'); b.type = 'button';
      var c = E.local(q.e, E.place(q.n.mid.lat, q.n.mid.lon));
      b.appendChild(el('span', 'km', q.n.km ? km(q.n.km) : 'Here')); b.appendChild(el('b', '', day(at(q.e, q.n.mid.t))));
      b.appendChild(el('small', '', (q.n.km ? 'The path starts ' + dirw(E.bearing(S.o, q.n.p)) + ' of you. ' : '') + (c && c.dur ? 'Dark for up to ' + dur(c.dur) + ' on its centre line.' : '')));
      b.addEventListener('click', function () { pick(q.e, q.n.km > 0, true); });
      li.appendChild(b); ol.appendChild(li);
    });
    if (!near.length) ol.appendChild(el('li', 'fine', 'None left in these years. Move the birth year to look further.'));
    mark();
  }
  function mark() { [].forEach.call(document.querySelectorAll('.g button'), function (b) { b.setAttribute('aria-pressed', String(+b.dataset.i === S.sel.i)); }); }

  // ---- the chosen eclipse ----
  function pick(e, path, scroll) {
    stop(); S.sel = e; S.path = !!path; var pts = E.path(e), ms, near = null;
    if (pts.length) pts.forEach(function (p) { var d = E.dist(S.o, p); if (!near || d < near.d) near = { d: d, p: p }; });
    if (!near) S.path = false;
    S.mid = near && near.p;
    S.vo = S.path ? E.place(near.p.lat, near.p.lon) : S.o;
    var r = S.view = E.local(e, S.vo);
    ms = r ? at(e, r.best) : at(e, 0);
    $('sh').textContent = day(ms);
    $('seg').hidden = !near || near.d < 15; $('v-home').textContent = S.place.name.charAt(0).toUpperCase() + S.place.name.slice(1);
    $('v-home').setAttribute('aria-pressed', String(!S.path)); $('v-path').setAttribute('aria-pressed', String(S.path));
    $('seen').hidden = !r; $('unseen').hidden = !!r; $('ics').hidden = !r || at(e, r.to) < NOW; $('did').textContent = '';
    if (!r) {
      $('ssub').textContent = e.type === 'partial' ? 'Partial eclipse elsewhere' : (e.type === 'ring' ? 'Ring' : 'Total') + ' eclipse elsewhere';
      $('unseen').textContent = 'Nothing to see from ' + S.place.name + '. ' + (near ? 'The path passes ' + km(near.d) + ' away. Choose “In the path” to stand there.' : 'Tap a bright part of the map below to stand there.');
    } else {
      $('ssub').textContent = KIND[r.kind] + (S.path ? ' on the centre line, ' + km(near.d) + ' ' + dirw(E.bearing(S.o, near.p)) + ' of ' + S.place.name : ' from ' + S.place.name);
      var f = [[r.rise ? 'Rises eclipsed' : 'Starts', clock(at(e, r.from))], ['Deepest', clock(at(e, r.best))], [r.set ? 'Sets eclipsed' : 'Ends', clock(at(e, r.to))], ['Covered', pct(r.cov)], ['Look', dirw(E.azimuth(r.s, S.vo)) + ', ' + deg(r.s.alt) + ' up']];
      if (r.dur > 0) f.push([r.kind === 'total' ? 'Fully dark for' : 'Ring lasts', dur(r.dur)]);
      else f.push(['Lasts', dur60((r.to - r.from) * 60)]);
      var dl = $('facts'); dl.textContent = '';
      f.forEach(function (x) { var d = el('div'); d.appendChild(el('dt', '', x[0])); d.appendChild(el('dd', '', x[1])); dl.appendChild(d); });
      S.t = r.best; $('t').value = Math.round(1000 * (r.best - r.from) / (r.to - r.from)); curve(); draw();
    }
    $('msub').textContent = $('sh').textContent + (e.type === 'partial' ? '. Partial everywhere, with no path.' : '');
    $('kp').textContent = e.type === 'ring' ? 'Path of the ring' : 'Path of totality'; $('kp').parentNode.hidden = e.type === 'partial';
    mark(); map();
    if (scroll) { var b = $('show').getBoundingClientRect(); if (b.top < 0 || b.top > innerHeight * 0.55) $('show').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }
  }
  function dur60(m) { m = Math.round(m); return (m >= 60 ? Math.floor(m / 60) + ' h ' : '') + m % 60 + ' min'; }
  function fit(c) { var b = c.getBoundingClientRect(), d = Math.min(3, window.devicePixelRatio || 1), w = Math.round(b.width * d), h = Math.round(b.height * d); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } var g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, b.width, b.height); return { g: g, w: b.width, h: b.height, d: d }; }

  function draw() {
    var r = S.view; if (!r) return;
    var c = fit($('sun')), g = c.g, s = E.at(r.e, S.vo, S.t), k = E.sky(s, S.vo), R = c.h * 0.29, x = c.w / 2, y = c.h / 2, mx = x + k.x * R, my = y - k.y * R, cov = E.covered(s), full = s.L2 < 0 && s.m < -s.L2, a, i;
    g.fillStyle = '#04050a'; g.fillRect(0, 0, c.w, c.h);
    if (full) {
      // the corona: soft glow, with streamers that are only a drawing
      a = g.createRadialGradient(x, y, R * 0.95, x, y, R * 1.72); a.addColorStop(0, 'rgba(255,255,255,.95)'); a.addColorStop(0.12, 'rgba(214,226,255,.55)'); a.addColorStop(0.5, 'rgba(170,192,255,.16)'); a.addColorStop(1, 'rgba(150,175,255,0)');
      g.fillStyle = a; g.fillRect(0, 0, c.w, c.h);
      for (i = 0; i < 46; i++) {
        var q = i * 2.39996 + r.e.i, len = R * (1.2 + 0.5 * Math.abs(Math.sin(i * 7.3 + r.e.i))), w = 0.05 + 0.05 * Math.abs(Math.cos(i * 3.1));
        g.fillStyle = 'rgba(210,224,255,.07)'; g.beginPath(); g.moveTo(x + R * Math.cos(q - w), y + R * Math.sin(q - w)); g.lineTo(x + len * Math.cos(q), y + len * Math.sin(q)); g.lineTo(x + R * Math.cos(q + w), y + R * Math.sin(q + w)); g.fill();
      }
      g.fillStyle = '#04050a'; g.beginPath(); g.arc(mx, my, k.r * R, 0, 7); g.fill();
    } else {
      a = g.createRadialGradient(x, y, R * 0.9, x, y, R * 1.7); a.addColorStop(0, 'rgba(255,170,60,' + (0.34 * (1 - cov)).toFixed(3) + ')'); a.addColorStop(1, 'rgba(255,150,40,0)'); g.fillStyle = a; g.fillRect(0, 0, c.w, c.h);
      a = g.createRadialGradient(x, y, 0, x, y, R); a.addColorStop(0, '#ffe2a0'); a.addColorStop(0.7, '#ffc04d'); a.addColorStop(1, '#ff9a2e');
      g.fillStyle = a; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill();
      g.fillStyle = '#04050a'; g.beginPath(); g.arc(mx, my, k.r * R, 0, 7); g.fill();
      if (cov > 0.985 && s.m > Math.abs(s.L2)) { // the last sliver is too thin to draw, but it still dazzles
        var m = Math.hypot(k.x, k.y), bx = x - k.x / m * R, by = y + k.y / m * R; a = g.createRadialGradient(bx, by, 0, bx, by, R * 0.45); a.addColorStop(0, '#fff3d6'); a.addColorStop(0.12, 'rgba(255,205,110,.9)'); a.addColorStop(0.35, 'rgba(255,180,80,.28)'); a.addColorStop(1, 'rgba(255,160,60,0)'); g.fillStyle = a; g.beginPath(); g.arc(bx, by, R * 0.45, 0, 7); g.fill();
      }
      g.strokeStyle = 'rgba(169,176,204,.35)'; g.setLineDash([3, 5]); g.beginPath(); g.arc(mx, my, k.r * R, 0, 7); g.stroke(); g.setLineDash([]);
    }
    // the horizon, at true scale: the Sun is about half a degree wide
    var gy = y + (s.alt + 0.57) * R / 0.266; if (gy < c.h) { g.fillStyle = '#1d2a22'; g.fillRect(0, gy, c.w, c.h - gy); g.fillStyle = '#4b6353'; g.fillRect(0, gy, c.w, 1.5); }
    var ms = at(r.e, S.t), z = zone(ms);
    $('now').textContent = clockS(ms) + ' ' + z + ' · ' + (full ? 'fully dark' : pct(cov) + ' covered') + ' · ' + deg(s.alt) + ' up, ' + dirw(E.azimuth(s, S.vo));
  }
  function curve() {
    var r = S.view, c = fit($('curve')), g = c.g, i, n = 80, p = 12; g.beginPath(); g.moveTo(p, c.h);
    for (i = 0; i <= n; i++) g.lineTo(p + (c.w - 2 * p) * i / n, c.h - (c.h - 2) * E.covered(E.at(r.e, S.vo, r.from + (r.to - r.from) * i / n)));
    g.lineTo(c.w - p, c.h); g.fillStyle = 'rgba(255,192,77,.28)'; g.fill();
  }
  function stop() { if (S.timer) cancelAnimationFrame(S.timer); S.timer = 0; $('play').textContent = 'Play'; $('play').setAttribute('aria-label', 'Play the eclipse'); }
  $('play').addEventListener('click', function () {
    if (S.timer) return stop();
    var r = S.view, len = 12000, f = (S.t - r.from) / (r.to - r.from), from = Math.abs(S.t - r.best) < 1e-3 || f > 0.99 ? 0 : f, t0 = 0;
    this.textContent = 'Pause'; this.setAttribute('aria-label', 'Pause');
    (function step(now) {
      if (now) { t0 = t0 || now; var g = Math.min(1, from + (now - t0) / len); S.t = r.from + (r.to - r.from) * g; $('t').value = Math.round(g * 1000); draw(); if (g >= 1) return stop(); }
      S.timer = requestAnimationFrame(step);
    })();
  });
  $('t').addEventListener('input', function () { stop(); var r = S.view; S.t = r.from + (r.to - r.from) * this.value / 1000; draw(); });

  // ---- map: x = (lon + 180) * 4, y = (90 - lat) * 4, cut to 84 N .. 76 S ----
  var LAND = new Path2D(window.ISS_LAND), TOP = 6, SPAN = 160;
  function shade(e) {
    if (e.shade) return e.shade;
    var c = document.createElement('canvas'), W = 120, H = 60, g, im, i, j; c.width = W; c.height = H; g = c.getContext('2d'); im = g.createImageData(W, H);
    for (j = 0; j < H; j++) for (i = 0; i < W; i++) {
      var r = E.local(e, E.place(88.5 - j * 3, -178.5 + i * 3)), k = (j * W + i) * 4;
      im.data[k] = 255; im.data[k + 1] = 170; im.data[k + 2] = 64; im.data[k + 3] = r ? 30 + 165 * r.cov : 0;
    }
    g.putImageData(im, 0, 0); return (e.shade = c);
  }
  function map() {
    var c = fit($('map')), g = c.g, e = S.sel, k = c.w / 1440, sy = c.h / (SPAN * 4);
    g.save(); g.scale(k, sy); g.translate(0, -TOP * 4);
    g.fillStyle = '#2b3350'; g.fill(LAND);
    g.imageSmoothingEnabled = true; g.globalAlpha = 0.85; g.drawImage(shade(e), 0, 0, 1440, 720); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(9,11,20,.75)'; g.lineWidth = 1 / k; g.stroke(LAND);
    g.restore();
    var X = function (p) { return (p.lon + 180) * 4 * k; }, Y = function (p) { return ((90 - p.lat) - TOP) * 4 * sy; }, last = null;
    function line() { g.beginPath(); last = null; E.path(e).forEach(function (p) { if (last && Math.abs(p.lon - last.lon) < 180) g.lineTo(X(p), Y(p)); else g.moveTo(X(p), Y(p)); last = p; }); }
    g.lineJoin = 'round'; line(); g.strokeStyle = 'rgba(9,11,20,.8)'; g.lineWidth = 6; g.stroke(); line(); g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.stroke();
    var v = S.path && S.mid; if (v) { g.fillStyle = '#fff'; g.beginPath(); g.arc(X(v), Y(v), 6, 0, 7); g.fill(); }
    g.beginPath(); g.arc(X(S.place), Y(S.place), 6, 0, 7); g.strokeStyle = '#090b14'; g.lineWidth = 6; g.stroke(); g.strokeStyle = '#6fe0ff'; g.lineWidth = 3; g.stroke();
  }
  $('map').addEventListener('click', function (ev) {
    var b = this.getBoundingClientRect(), lon = (ev.clientX - b.left) / b.width * 360 - 180, lat = 90 - TOP - (ev.clientY - b.top) / b.height * SPAN;
    lat = Math.round(lat * 10) / 10; lon = Math.round(lon * 10) / 10;
    go({ name: coords(lat, lon), lat: lat, lon: lon, tz: 'UTC' }, S.sel, false); say('You are standing at ' + S.place.name + '. Times are in UTC.');
  });
  function coords(a, b) { return Math.abs(a) + '°' + (a < 0 ? 'S' : 'N') + ' ' + Math.abs(b) + '°' + (b < 0 ? 'W' : 'E'); }
  function say(t) { $('msg').textContent = t; }

  // ---- state ----
  function go(p, e, path) {
    S.place = p; rebuild();
    var i = CITIES.indexOf(p.c), sel = $('city'), x = sel.querySelector('[value=x]');
    if (i < 0) { if (!x) { x = el('option'); x.value = 'x'; sel.insertBefore(x, sel.firstChild); } x.textContent = p.name.charAt(0).toUpperCase() + p.name.slice(1); sel.value = 'x'; } else { if (x) x.remove(); sel.value = i; }
    var first = S.all.filter(function (r) { return at(r.e, r.to) > NOW; })[0];
    S.sel = e || (first ? first.e : ALL[ALL.length - 1]); render(); pick(S.sel, path);
  }
  function city(c) { return { name: c[0], lat: c[2], lon: c[3], tz: c[4], c: c }; }
  CITIES.forEach(function (c, i) { var o = el('option', '', c[0] + ', ' + c[1]); o.value = i; $('city').appendChild(o); });
  $('city').addEventListener('change', function () { if (this.value !== 'x') { say(''); go(city(CITIES[+this.value])); } });
  $('born').addEventListener('input', function () { S.born = +this.value; render(); });
  $('life').addEventListener('click', function (ev) { var b = ev.target.closest('button'); if (b) pick(ALL[+b.dataset.i], false, true); });
  $('v-home').addEventListener('click', function () { pick(S.sel, false); });
  $('v-path').addEventListener('click', function () { pick(S.sel, true); });
  $('loc').addEventListener('click', function () {
    if (!navigator.geolocation) return say('This browser cannot share a location. Pick a city, or tap the map.');
    say('Finding you…');
    navigator.geolocation.getCurrentPosition(function (p) { say('Using your location. It stays in your browser.'); go({ name: 'your place', lat: Math.round(p.coords.latitude * 100) / 100, lon: Math.round(p.coords.longitude * 100) / 100, tz: LTZ }); },
      function () { say('No location was shared. Pick a city, or tap the map.'); }, { timeout: 10000, maximumAge: 6e5 });
  });
  function link() { var p = S.place; return 'p=' + (p.c ? encodeURIComponent(p.name) : p.lat + ',' + p.lon) + '&b=' + S.born + '&e=' + id(S.sel) + (S.path ? '&v=path' : ''); }
  function open() {
    var q = new URLSearchParams(location.hash.slice(1)), p = q.get('p'), b = +q.get('b'), e = q.get('e'), pl = null, m;
    if (p) { CITIES.forEach(function (c) { if (c[0] === p) pl = city(c); }); m = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(p); if (!pl && m && Math.abs(m[1]) <= 90 && Math.abs(m[2]) <= 180) pl = { name: coords(+m[1], +m[2]), lat: +m[1], lon: +m[2], tz: 'UTC' }; }
    if (!pl) pl = S.place;
    if (!pl) { // a first guess from the clock's time zone
      CITIES.forEach(function (c) { if (c[4] === LTZ && (!pl || /^(Tokyo|New York|London|Chicago|Los Angeles|Madrid|Johannesburg|Cairo|Delhi|Toronto|Riyadh|Shanghai)$/.test(c[0]))) pl = city(c); });
      if (!pl) { var off = -new Date().getTimezoneOffset() / 4, bd = 999; CITIES.forEach(function (c) { var d = Math.abs(c[3] - off); if (d < bd) { bd = d; pl = city(c); } }); }
    }
    if (b >= 1930 && b <= 2026) S.born = Math.round(b);
    $('born').value = S.born;
    var hit = e && ALL.filter(function (x) { return id(x) === e; })[0];
    go(pl, hit, q.get('v') === 'path');
    if (hit) setTimeout(function () { $('show').scrollIntoView({ block: 'start' }); }, 0);
  }
  addEventListener('hashchange', open);
  // a link to the eclipse already in the address bar must still work when it is tapped again
  document.querySelector('.next').addEventListener('click', function (ev) { var a = ev.target.closest('a'); if (a && a.hash === location.hash) { ev.preventDefault(); open(); } });
  var rz = 0, lastW = innerWidth; addEventListener('resize', function () { if (innerWidth === lastW) return; lastW = innerWidth; clearTimeout(rz); rz = setTimeout(function () { map(); if (S.view) { curve(); draw(); } }, 120); });

  $('copy').addEventListener('click', function () {
    var u = location.href.split('#')[0] + '#' + link(), bad = function () { history.replaceState(null, '', '#' + link()); $('did').textContent = 'Copy it from the address bar.'; };
    if (!navigator.clipboard) return bad();
    navigator.clipboard.writeText(u).then(function () { $('did').textContent = 'Copied.'; }, bad);
  });
  $('ics').addEventListener('click', function () {
    var r = S.view, z = function (t) { return new Date(at(r.e, t)).toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z'; }, where = S.path ? coords(Math.round(S.mid.lat * 10) / 10, Math.round(S.mid.lon * 10) / 10) : S.place.name;
    var txt = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//colony//eclipses//EN', 'BEGIN:VEVENT', 'UID:' + id(r.e) + '-' + S.vo.lat.toFixed(2) + '-' + S.vo.lon.toFixed(2) + '@colony', 'DTSTAMP:' + new Date().toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z', 'DTSTART:' + z(r.from), 'DTEND:' + z(r.to), 'SUMMARY:' + KIND[r.kind] + ' (' + pct(r.cov) + ')', 'LOCATION:' + where, 'DESCRIPTION:Deepest at ' + clock(at(r.e, r.best)) + ' ' + zone(at(r.e, r.best)) + '. Use eclipse glasses.', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
    var a = el('a'), u = URL.createObjectURL(new Blob([txt], { type: 'text/calendar' })); a.href = u; a.download = 'eclipse-' + id(r.e) + '.ics'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 5000);
    $('did').textContent = 'Calendar file saved.';
  });
  $('ask').addEventListener('submit', function (ev) {
    ev.preventDefault(); var t = $('ask-t').value.trim(), s = $('ask-s'); if (!t) { s.textContent = 'Write a few words first.'; return; }
    fetch('https://ntfy.sh/colony-feedback-8b797e9bd338', { method: 'POST', body: t, headers: { Title: 'eclipses' } })
      .then(function (r) { if (!r.ok) throw 0; s.textContent = 'Sent. Thank you.'; $('ask-t').value = ''; }).catch(function () { s.textContent = 'Not sent. Please try again later.'; });
  });
  open();
})();
