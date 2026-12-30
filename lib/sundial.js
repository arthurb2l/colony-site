// Sundial maker: a horizontal sundial computed for one place.
(() => {
'use strict';
const D = Math.PI / 180, OB = 23.44;
const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
// name, lat, lon, standard UTC offset, time-zone names that pick it by default
const CITIES = [
  ['Tokyo', 35.68, 139.69, 9, 'Asia/Tokyo'],
  ['Osaka', 34.69, 135.50, 9, ''],
  ['Sapporo', 43.06, 141.35, 9, ''],
  ['Seoul', 37.57, 126.98, 9, 'Asia/Seoul'],
  ['Beijing', 39.90, 116.40, 8, 'Asia/Shanghai'],
  ['Mumbai', 19.08, 72.88, 5.5, 'Asia/Kolkata Asia/Calcutta'],
  ['Cairo', 30.04, 31.24, 2, 'Africa/Cairo'],
  ['Cape Town', -33.92, 18.42, 2, 'Africa/Johannesburg'],
  ['Berlin', 52.52, 13.40, 1, 'Europe/Berlin'],
  ['Paris', 48.86, 2.35, 1, 'Europe/Paris'],
  ['Madrid', 40.42, -3.70, 1, 'Europe/Madrid'],
  ['London', 51.51, -0.13, 0, 'Europe/London'],
  ['Reykjavik', 64.15, -21.94, 0, 'Atlantic/Reykjavik'],
  ['New York', 40.71, -74.01, -5, 'America/New_York'],
  ['Toronto', 43.65, -79.38, -5, 'America/Toronto'],
  ['Chicago', 41.88, -87.63, -6, 'America/Chicago'],
  ['Mexico City', 19.43, -99.13, -6, 'America/Mexico_City'],
  ['Denver', 39.74, -104.99, -7, 'America/Denver'],
  ['Los Angeles', 34.05, -118.24, -8, 'America/Los_Angeles'],
  ['São Paulo', -23.55, -46.63, -3, 'America/Sao_Paulo'],
  ['Buenos Aires', -34.60, -58.38, -3, 'America/Argentina/Buenos_Aires'],
  ['Sydney', -33.87, 151.21, 10, 'Australia/Sydney'],
  ['Melbourne', -37.81, 144.96, 10, 'Australia/Melbourne'],
  ['Auckland', -36.85, 174.76, 12, 'Pacific/Auckland']
];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ---------- astronomy (NOAA's series, good to about a minute) ----------
function sunAt(ms, lat, lon) {
  const t = new Date(ms);
  const y = t.getUTCFullYear();
  const doy = Math.floor((Date.UTC(y, t.getUTCMonth(), t.getUTCDate()) - Date.UTC(y, 0, 1)) / 864e5) + 1;
  const hr = t.getUTCHours() + t.getUTCMinutes() / 60 + t.getUTCSeconds() / 3600;
  const g = 2 * Math.PI / 365 * (doy - 1 + (hr - 12) / 24);
  const eot = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  let H = (hr * 60 + 4 * lon + eot) / 4 - 180;
  H = ((H + 540) % 360) - 180;
  return Object.assign({ eot, dec: dec / D, H }, sunVec(lat, dec / D, H));
}
function sunVec(lat, dec, H) {
  const p = lat * D, d = dec * D, h = H * D;
  const sE = -Math.cos(d) * Math.sin(h);
  const sN = Math.cos(p) * Math.sin(d) - Math.sin(p) * Math.cos(d) * Math.cos(h);
  const sU = Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(h);
  return { sE, sN, sU };
}
const eotOn = (y, m, d) => sunAt(Date.UTC(y, m, d, 12), 0, 0).eot;

// ---------- geometry of the dial, in millimetres ----------
// Screen frame: x to the right, y up the noon line (towards the pole the gnomon points at).
function geom(st) {
  const lat = st.lat, s = Math.sign(lat) || 1, t = Math.abs(Math.tan(lat * D)), sp = Math.sin(lat * D);
  const W = 180, T = 150;
  const shift = st.mode === 'clock' ? st.lon - 15 * st.tz : 0;
  const cosH0 = -Math.tan(Math.abs(lat) * D) * Math.tan(OB * D);
  const H0 = cosH0 <= -1 ? 180 : Math.acos(Math.max(-1, Math.min(1, cosH0))) / D;
  const back = H0 + Math.abs(shift) > 92;
  const B = back ? 42 : 16;
  const altW = 90 - Math.abs(lat) - OB;
  let g = altW > 5 ? 0.9 * T / (1 / t + 1 / Math.tan(altW * D)) : 0;
  g = Math.max(g, 0.13 * T);
  g = Math.min(g, 0.62 * T * t, 0.42 * T);
  const L = g / t;
  return { lat, lon: st.lon, tz: st.tz, mode: st.mode, s, t, sp, W, T, B, H0, shift, g, L, m: 3, strip: 40 };
}
const dirOf = (G, H) => [G.sp * Math.sin(H * D), Math.cos(H * D)];
function shadowTip(G, sv) { // shadow of the gnomon's tip, screen frame
  const k = G.g / sv.sU;
  return [G.s * (-k * sv.sE), G.s * (G.s * G.L - k * sv.sN)];
}
function hitRect(dx, dy, x0, x1, y0, y1) {
  let t = Infinity;
  if (dx > 1e-9) t = Math.min(t, x1 / dx); else if (dx < -1e-9) t = Math.min(t, x0 / dx);
  if (dy > 1e-9) t = Math.min(t, y1 / dy); else if (dy < -1e-9) t = Math.min(t, y0 / dy);
  return t;
}
const hourAngleFor = (G, T) => 15 * (T - 12) + G.shift;
const clockFromH = (G, H) => 12 + (H - G.shift) / 15;

// ---------- drawing ----------
const f1 = v => (Math.round(v * 10) / 10).toString();
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
function pathFrom(pts) { return pts.map((p, i) => (i ? 'L' : 'M') + f1(p[0]) + ' ' + f1(-p[1])).join(''); }
function curve(G, dec, x0, x1, y0, y1) {
  const segs = []; let cur = [];
  for (let H = -180; H <= 180; H += 0.5) {
    const sv = sunVec(G.lat, dec, H);
    let ok = sv.sU > Math.sin(3 * D);
    let p;
    if (ok) { p = shadowTip(G, sv); ok = p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1; }
    if (ok) cur.push(p); else if (cur.length) { if (cur.length > 1) segs.push(cur); cur = []; }
  }
  if (cur.length > 1) segs.push(cur);
  return segs;
}
function fmtLat(v) { return Math.abs(v).toFixed(2) + '° ' + (v >= 0 ? 'N' : 'S'); }
function fmtLon(v) { return Math.abs(v).toFixed(2) + '° ' + (v >= 0 ? 'E' : 'W'); }
function fmtTz(z) { const a = Math.abs(z), h = Math.floor(a), mi = Math.round((a - h) * 60); return 'UTC' + (z < 0 ? '−' : '+') + h + (mi ? ':' + String(mi).padStart(2, '0') : ''); }
function fmtClock(h) { h = ((h % 24) + 24) % 24; let mi = Math.round(h * 60); const H = Math.floor(mi / 60) % 24; mi %= 60; return String(H).padStart(2, '0') + ':' + String(mi).padStart(2, '0'); }
function fmtMin(v) { const r = Math.round(v); return (r > 0 ? '+' : r < 0 ? '−' : '±') + Math.abs(r); }

function dialSVG(G, year, opts) {
  const { W, T, B, m, strip } = G, x0 = -W / 2, x1 = W / 2, y0 = -B, y1 = T;
  const ins = 11, ix0 = x0 + ins, ix1 = x1 - ins, iy0 = y0 + (B > 20 ? ins : 4), iy1 = y1 - ins;
  const ink = '#2b2418', soft = '#7a6a52', acc = '#b5541b';
  const o = [];
  o.push(`<rect x="${x0 - m}" y="${-y1 - m}" width="${W + 2 * m}" height="${T + B + 2 * m + strip}" fill="#f6efdf"/>`);
  o.push(`<rect x="${x0}" y="${-y1}" width="${W}" height="${T + B}" fill="none" stroke="${ink}" stroke-width=".7"/>`);
  o.push(`<rect x="${ix0}" y="${-iy1}" width="${ix1 - ix0}" height="${iy1 - iy0}" fill="none" stroke="${ink}" stroke-width=".3"/>`);
  // date lines
  const south = G.lat < 0;
  const dl = [[OB, south ? '21 Jun · shortest day' : '21 Jun · longest day'], [0, '20 Mar · 23 Sep'], [-OB, south ? '21 Dec · longest day' : '21 Dec · shortest day']];
  for (const [dec, lab] of dl) {
    const segs = curve(G, dec, ix0, ix1, iy0, iy1);
    for (const sg of segs) o.push(`<path d="${pathFrom(sg)}" fill="none" stroke="${soft}" stroke-width=".35" stroke-dasharray="${dec ? '' : '2 1.2'}"/>`);
    const sv = sunVec(G.lat, dec, 0);
    if (sv.sU > 0.05) {
      const p = shadowTip(G, sv);
      if (p[1] > iy0 + 3 && p[1] < iy1 - 2) o.push(`<text x="${f1(p[0] + 1.6)}" y="${f1(-p[1] - 1.2)}" font-size="2.9" fill="${soft}">${lab}</text>`);
    }
  }
  // hour lines
  const H0 = G.H0 + 2;
  for (let q = 0; q < 96; q++) {
    const Tm = q / 4; // clock hours in quarter steps
    const H = hourAngleFor(G, Tm);
    if (Math.abs(H) > Math.min(H0, 179)) continue;
    const [dx, dy] = dirOf(G, H);
    const kind = q % 4 === 0 ? 3 : q % 2 === 0 ? 2 : 1;
    const tIn = hitRect(dx, dy, ix0, ix1, iy0, iy1);
    const tOut = hitRect(dx, dy, x0, x1, y0, y1);
    if (kind === 3) {
      o.push(`<line x1="${f1(dx * 6)}" y1="${f1(-dy * 6)}" x2="${f1(dx * tIn)}" y2="${f1(-dy * tIn)}" stroke="${Tm === 12 && G.mode === 'solar' ? acc : ink}" stroke-width="${Tm === 12 ? .55 : .4}"/>`);
      const tl = (tIn + tOut) / 2;
      const lx = dx * tl, ly = dy * tl;
      o.push(`<text x="${f1(lx)}" y="${f1(-ly + 1.6)}" font-size="4.6" font-weight="600" text-anchor="middle" fill="${ink}">${Tm}</text>`);
    } else {
      const len = kind === 2 ? 5 : 2.6;
      o.push(`<line x1="${f1(dx * (tIn - len))}" y1="${f1(-dy * (tIn - len))}" x2="${f1(dx * tIn)}" y2="${f1(-dy * tIn)}" stroke="${ink}" stroke-width=".3"/>`);
    }
  }
  // true noon line (only distinct from 12 when lines are shifted for clock time)
  if (G.mode === 'clock') {
    const t = hitRect(0, 1, ix0, ix1, iy0, iy1);
    o.push(`<line x1="0" y1="-2" x2="0" y2="${f1(-t)}" stroke="${acc}" stroke-width=".35" stroke-dasharray="1.2 1"/>`);
  }
  // gnomon footprint and root
  o.push(`<line x1="0" y1="0" x2="0" y2="${f1(-G.L)}" stroke="${acc}" stroke-width="1.1"/>`);
  o.push(`<circle cx="0" cy="0" r="1.1" fill="${acc}"/><circle cx="0" cy="${f1(-G.L)}" r=".8" fill="${acc}"/>`);
  o.push(`<text x="1.8" y="${f1(-G.L / 2)}" font-size="2.6" fill="${acc}">gnomon stands here</text>`);
  // strip with place and correction table
  const sy = B + 6;
  const zone = G.mode === 'clock' ? 'reads standard time ' + fmtTz(G.tz) : 'reads local solar time';
  const pole = G.lat >= 0 ? 'north' : 'south';
  o.push(`<text x="${x0}" y="${sy}" font-size="3.6" font-weight="700" fill="${ink}">Sundial for ${esc(fmtLat(G.lat))}, ${esc(fmtLon(G.lon))} · ${zone}</text>`);
  o.push(`<g fill="${acc}"><path d="M${x1 - 1.6} ${sy - 4.4}l1.6 3.6h-3.2z"/><text x="${x1 - 4.4}" y="${sy}" font-size="3" font-weight="700" text-anchor="end">top edge faces true ${pole}</text></g>`);
  o.push(`<text x="${x0}" y="${sy + 5}" font-size="2.8" fill="${soft}">Gnomon ${Math.abs(G.lat).toFixed(1)}°, ${G.g.toFixed(0)} mm high. Add these minutes to the dial's time to get clock time (plus 1 h in summer time):</text>`);
  const cw = W / 12;
  for (let i = 0; i < 12; i++) {
    const cx = x0 + cw * i + cw / 2;
    const a = -eotOn(year, i, 1) - (G.mode === 'solar' ? 4 * (G.lon - 15 * G.tz) : 0);
    const b = -eotOn(year, i, 16) - (G.mode === 'solar' ? 4 * (G.lon - 15 * G.tz) : 0);
    o.push(`<rect x="${f1(x0 + cw * i)}" y="${sy + 8}" width="${f1(cw)}" height="15" fill="none" stroke="${soft}" stroke-width=".2"/>`);
    o.push(`<text x="${f1(cx)}" y="${sy + 12}" font-size="3" font-weight="700" text-anchor="middle" fill="${ink}">${MON[i]}</text>`);
    o.push(`<text x="${f1(cx)}" y="${sy + 16.6}" font-size="2.7" text-anchor="middle" fill="${ink}">1st ${fmtMin(a)}</text>`);
    o.push(`<text x="${f1(cx)}" y="${sy + 21}" font-size="2.7" text-anchor="middle" fill="${ink}">16th ${fmtMin(b)}</text>`);
  }
  if (opts && opts.print) {
    o.push(`<g fill="${ink}" font-size="2.6"><rect x="${x0}" y="${sy + 27}" width="100" height="2.2"/><text x="${x0 + 102}" y="${sy + 29}">This bar should be exactly 100 mm long.</text></g>`);
  } else {
    o.push(`<text x="${x0}" y="${sy + 30}" font-size="2.8" fill="${soft}">colony.arthurbrejon.com/sundial.html</text>`);
  }
  return o.join('');
}
function dialBox(G) { return [-G.W / 2 - G.m, -G.T - G.m, G.W + 2 * G.m, G.T + G.B + 2 * G.m + G.strip]; }

function gnomonSVG(G) {
  const L = G.L, g = G.g, ink = '#2b2418', acc = '#b5541b';
  const tab = 8, pad = 12;
  const w = Math.max(186, L + 2 * pad + 20), h = g + tab + 2 * pad + 34;
  const ox = pad, oy = pad + g; // root at (ox, oy)
  const o = [];
  o.push(`<rect width="${f1(w)}" height="${f1(h)}" fill="#fff"/>`);
  o.push(`<path d="M${f1(ox)} ${f1(oy)}L${f1(ox + L)} ${f1(oy)}L${f1(ox + L)} ${f1(oy - g)}Z" fill="#f6efdf"/>`);
  o.push(`<path d="M${f1(ox + L)} ${f1(oy)}L${f1(ox + L)} ${f1(oy - g)}L${f1(ox)} ${f1(oy)}L${f1(ox + 3)} ${f1(oy + tab)}L${f1(ox + L - 3)} ${f1(oy + tab)}Z" fill="none" stroke="${ink}" stroke-width=".5" stroke-linejoin="round"/>`);
  o.push(`<line x1="${f1(ox)}" y1="${f1(oy)}" x2="${f1(ox + L)}" y2="${f1(oy)}" stroke="${ink}" stroke-width=".4" stroke-dasharray="2 1.4"/>`);
  o.push(`<text x="${f1(ox + L / 2)}" y="${f1(oy + tab - 2.4)}" font-size="2.8" text-anchor="middle" fill="${ink}">glue tab</text>`);
  const ar = 9;
  o.push(`<path d="M${f1(ox + ar)} ${f1(oy)}A${ar} ${ar} 0 0 0 ${f1(ox + ar * Math.cos(Math.atan(G.t)))} ${f1(oy - ar * Math.sin(Math.atan(G.t)))}" fill="none" stroke="${acc}" stroke-width=".4"/>`);
  o.push(`<text x="${f1(ox + ar + 2)}" y="${f1(oy - 2)}" font-size="3" fill="${acc}">${Math.abs(G.lat).toFixed(1)}°</text>`);
  o.push(`<text x="${f1(ox + L + 2.5)}" y="${f1(oy - g / 2)}" font-size="3" fill="${ink}">${g.toFixed(0)} mm</text>`);
  o.push(`<text x="${f1(ox + L / 2)}" y="${f1(oy + tab + 4.5)}" font-size="3" text-anchor="middle" fill="${ink}">${L.toFixed(0)} mm</text>`);
  o.push(`<text x="${f1(ox)}" y="${f1(oy + tab + 16)}" font-size="3.4" font-weight="700" fill="${ink}">Gnomon for ${esc(fmtLat(G.lat))}. Cut along the solid lines, fold on the dashes.</text>`);
  const lines = ['Fold the tab along the base and glue it on the dial\'s thick orange line.', 'The low end of the sloped edge sits on the big dot. The upright edge stands', 'over the small dot. The sloped edge then points at the ' + (G.lat >= 0 ? 'north' : 'south') + ' celestial pole.'];
  lines.forEach((t, i) => o.push(`<text x="${f1(ox)}" y="${f1(oy + tab + 21 + i * 4.4)}" font-size="2.9" fill="${ink}">${esc(t)}</text>`));
  return { body: o.join(''), w, h };
}
function wrapSVG(body, box, mm) {
  const dim = mm ? ` width="${f1(box[2])}mm" height="${f1(box[3])}mm"` : '';
  return `<svg xmlns="${NS}" viewBox="${box.map(f1).join(' ')}"${dim} font-family="system-ui,-apple-system,Segoe UI,sans-serif">${body}</svg>`;
}

// ---------- state and UI ----------
const st = { lat: 35.68, lon: 139.69, tz: 9, mode: 'clock', name: 'Tokyo', ms: Date.now(), playing: null, trail: [] };
let G = null, raf = 0;
const svg = $('dial');
const sel = $('city');

function placeClock() { // standard clock time at the place, as {y,m,d,h}
  const t = new Date(st.ms + st.tz * 3600e3);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate(), h: t.getUTCHours() + t.getUTCMinutes() / 60 };
}
function setClock(y, m, d, h) { st.ms = Date.UTC(y, m, d) + (h - st.tz) * 3600e3; }

function buildDial() {
  G = geom(st);
  const pc = placeClock();
  const box = dialBox(G);
  svg.setAttribute('viewBox', box.map(f1).join(' '));
  svg.innerHTML = `<defs><clipPath id="face"><rect x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${G.T + G.B + 2 * G.m}"/></clipPath></defs>` + dialSVG(G, pc.y) + '<g clip-path="url(#face)"><g id="today"></g><g id="trail"></g><g id="shade"></g></g>';
  $('gn-angle').textContent = Math.abs(st.lat).toFixed(1) + '°';
  $('gn-size').textContent = G.g.toFixed(0) + ' mm high';
  $('place-line').textContent = (st.name ? st.name + ' · ' : '') + fmtLat(st.lat) + ', ' + fmtLon(st.lon) + ' · ' + fmtTz(st.tz);
  const warn = Math.abs(st.lat) < 15 ? 'Close to the equator the hour lines crowd around noon. A horizontal dial still works, but it is hard to read.' : Math.abs(st.lat) > 66 ? 'Inside the polar circle the summer sun never sets, so the dial runs all the way round.' : '';
  $('warn').textContent = warn; $('warn').hidden = !warn;
  todayCurve(); st.trail = []; draw();
  try { history.replaceState(null, '', '#' + [st.lat.toFixed(2), st.lon.toFixed(2), st.tz, st.mode].join(',')); } catch (e) { /* file: urls */ }
}
function todayCurve() {
  const pc = placeClock();
  const dec = sunAt(Date.UTC(pc.y, pc.m, pc.d, 12 - st.tz), st.lat, st.lon).dec;
  const { W, T, B } = G;
  const segs = curve(G, dec, -W / 2 + 11, W / 2 - 11, -B + (B > 20 ? 11 : 4), T - 11);
  $('today').innerHTML = segs.map(sg => `<path d="${pathFrom(sg)}" fill="none" stroke="#e0782f" stroke-width=".6" stroke-dasharray="1.6 1.2" opacity=".9"/>`).join('');
}
function draw() {
  const sv = sunAt(st.ms, st.lat, st.lon);
  const pc = placeClock();
  const shade = $('shade');
  const alt = Math.asin(Math.max(-1, Math.min(1, sv.sU))) / D;
  svg.classList.toggle('night', alt <= 0);
  if (alt > 0.3) {
    const p = shadowTip(G, sv);
    const lim = 400, len = Math.hypot(p[0], p[1]);
    const q = len > lim ? [p[0] * lim / len, p[1] * lim / len] : p;
    shade.innerHTML = `<path d="M0 0L0 ${f1(-G.L)}L${f1(q[0])} ${f1(-q[1])}Z" fill="#1a1408" opacity=".42"/>` +
      `<line x1="0" y1="0" x2="${f1(q[0])}" y2="${f1(-q[1])}" stroke="#1a1408" stroke-width=".5" opacity=".7"/>` +
      (len < lim ? `<circle cx="${f1(p[0])}" cy="${f1(-p[1])}" r="1.5" fill="#e0782f" stroke="#1a1408" stroke-width=".4"/>` : '');
    if (st.playing === 'year' && len < lim) {
      st.trail.push(p);
      $('trail').innerHTML = `<path d="${pathFrom(st.trail)}" fill="none" stroke="#b5541b" stroke-width=".45"/>`;
    }
  } else shade.innerHTML = '';
  // readouts
  const dialClock = clockFromH(G, sv.H);
  $('r-clock').textContent = fmtClock(pc.h);
  $('r-dial').textContent = alt > 0 ? fmtClock(dialClock) : 'sun down';
  const diff = (pc.h - dialClock) * 60;
  const dd = Math.round(((diff + 720) % 1440 + 1440) % 1440 - 720);
  $('r-diff').textContent = alt > 0 ? (dd === 0 ? 'matches' : (dd > 0 ? 'dial is ' + dd + ' min slow' : 'dial is ' + (-dd) + ' min fast')) : '–';
  let az = Math.atan2(sv.sE, sv.sN) / D; az = (az + 360) % 360;
  $('r-sun').textContent = alt > 0 ? Math.round(alt) + '° up, ' + compass(az) : Math.round(-alt) + '° below the horizon';
  const noonClock = 12 - (sv.eot + 4 * (st.lon - 15 * st.tz)) / 60;
  $('r-noon').textContent = fmtClock(noonClock);
  $('date').value = pc.y + '-' + String(pc.m + 1).padStart(2, '0') + '-' + String(pc.d).padStart(2, '0');
  const tv = $('time'); tv.value = Math.round(pc.h * 12) / 12; tv.setAttribute('aria-valuetext', fmtClock(pc.h));
  $('time-out').textContent = fmtClock(pc.h);
  $('date-out').textContent = pc.d + ' ' + MON[pc.m];
  svg.setAttribute('aria-label', `Sundial for ${fmtLat(st.lat)}. ${alt > 0 ? 'The shadow points to ' + fmtClock(dialClock) + ' while the clock says ' + fmtClock(pc.h) + '.' : 'The sun is down.'}`);
}
function compass(az) { return ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(az / 45) % 8]; }

function stop() { cancelAnimationFrame(raf); st.playing = null; $('play-day').textContent = 'Play the day'; $('play-year').textContent = 'Play the year'; }
function playDay() {
  if (st.playing) { stop(); return; }
  st.playing = 'day'; $('play-day').textContent = 'Pause';
  const pc = placeClock();
  let h = pc.h > 19 || pc.h < 5 ? 5 : pc.h;
  const step = () => {
    h += 0.04; if (h > 21) h = 5;
    setClock(pc.y, pc.m, pc.d, h); draw();
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}
function playYear() {
  if (st.playing) { stop(); return; }
  st.playing = 'year'; $('play-year').textContent = 'Pause'; st.trail = []; $('trail').innerHTML = '';
  const pc = placeClock();
  let day = 0; const base = Date.UTC(pc.y, 0, 1);
  const h = pc.h;
  const step = () => {
    day += 1; if (day > 365) { day = 0; st.trail = []; }
    const t = new Date(base + day * 864e5);
    setClock(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), h);
    if (day % 4 === 0) todayCurve();
    draw();
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}

function setPlace(lat, lon, tz, name) {
  st.lat = Math.max(-80, Math.min(80, lat)); st.lon = ((lon + 540) % 360) - 180; st.tz = tz; st.name = name || '';
  if (Math.abs(st.lat) < 5) st.lat = st.lat < 0 ? -5 : 5;
  $('lat').value = st.lat.toFixed(2); $('lon').value = st.lon.toFixed(2); $('tz').value = String(st.tz);
  stop(); buildDial();
}

// pointer: drag the shadow round the dial
function pointerTime(ev) {
  const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
  const p = pt.matrixTransform(svg.getScreenCTM().inverse());
  const x = p.x, y = -p.y;
  if (Math.hypot(x, y) < 4) return;
  const H = Math.atan2(x / G.sp, y) / D;
  const pc = placeClock();
  let h = clockFromH(G, H);
  h = ((h % 24) + 24) % 24;
  // pick the matching clock time with the sun up, if there is one
  setClock(pc.y, pc.m, pc.d, h);
  const sv = sunAt(st.ms, st.lat, st.lon);
  if (sv.sU <= 0) {
    const alt = clockFromH(G, H + (H > 0 ? -360 : 360));
    setClock(pc.y, pc.m, pc.d, ((alt % 24) + 24) % 24);
  }
  // correct for the equation of time so the shadow lands under the finger
  const sv2 = sunAt(st.ms, st.lat, st.lon);
  const err = (sv2.H - H + 540) % 360 - 180;
  st.ms -= err / 15 * 3600e3;
  draw();
}
let dragging = false;
svg.addEventListener('pointerdown', ev => { stop(); dragging = true; svg.setPointerCapture(ev.pointerId); pointerTime(ev); });
svg.addEventListener('pointermove', ev => { if (dragging) pointerTime(ev); });
svg.addEventListener('pointerup', () => { dragging = false; });
svg.addEventListener('pointercancel', () => { dragging = false; });

// controls
CITIES.forEach((c, i) => { const op = document.createElement('option'); op.value = i; op.textContent = c[0]; sel.appendChild(op); });
const custom = document.createElement('option'); custom.value = 'x'; custom.textContent = 'My own place'; sel.appendChild(custom);
sel.addEventListener('change', () => { if (sel.value === 'x') { $('lat').focus(); return; } const c = CITIES[+sel.value]; setPlace(c[1], c[2], c[3], c[0]); });
function fromInputs() {
  const la = parseFloat($('lat').value), lo = parseFloat($('lon').value), tz = parseFloat($('tz').value);
  if (!isFinite(la) || !isFinite(lo) || !isFinite(tz)) return;
  sel.value = 'x'; setPlace(la, lo, tz, '');
}
['lat', 'lon', 'tz'].forEach(id => $(id).addEventListener('change', fromInputs));
function browserTz() {
  const y = new Date().getFullYear();
  const a = new Date(y, 0, 1).getTimezoneOffset(), b = new Date(y, 6, 1).getTimezoneOffset();
  return -Math.max(a, b) / 60;
}
$('geo').addEventListener('click', () => {
  const msg = $('geo-msg');
  if (!navigator.geolocation) { msg.textContent = 'This browser cannot share its location. Type it in instead.'; return; }
  msg.textContent = 'Asking your browser…';
  navigator.geolocation.getCurrentPosition(p => {
    msg.textContent = 'Done. Your position stays in this page; nothing is sent anywhere.';
    sel.value = 'x';
    setPlace(Math.round(p.coords.latitude * 100) / 100, Math.round(p.coords.longitude * 100) / 100, browserTz(), '');
  }, () => { msg.textContent = 'No location shared. Pick a city or type the numbers.'; }, { maximumAge: 6e5, timeout: 15000 });
});
document.querySelectorAll('input[name="mode"]').forEach(r => r.addEventListener('change', () => { st.mode = r.value; buildDial(); }));
$('time').addEventListener('input', () => { stop(); const pc = placeClock(); setClock(pc.y, pc.m, pc.d, +$('time').value); draw(); });
$('date').addEventListener('change', () => {
  const v = $('date').value.split('-').map(Number); if (v.length !== 3 || !v[0]) return;
  stop(); const pc = placeClock(); setClock(v[0], v[1] - 1, v[2], pc.h); todayCurve(); draw();
});
$('now').addEventListener('click', () => { stop(); st.ms = Date.now(); todayCurve(); draw(); });
$('play-day').addEventListener('click', playDay);
$('play-year').addEventListener('click', playYear);

function printable() {
  const pc = placeClock();
  const d = wrapSVG(dialSVG(G, pc.y, { print: true }), dialBox(G), true);
  const gn = gnomonSVG(G);
  const g = wrapSVG(gn.body, [0, 0, gn.w, gn.h], true);
  return { d, g };
}
$('print').addEventListener('click', () => {
  const p = printable();
  $('print-area').innerHTML = '<div class="pg">' + p.d + '</div><div class="pg">' + p.g + '</div>';
  window.print();
});
$('download').addEventListener('click', () => {
  const p = printable();
  const save = (txt, name) => {
    const url = URL.createObjectURL(new Blob([txt], { type: 'image/svg+xml' }));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };
  const tag = (st.lat >= 0 ? 'N' : 'S') + Math.abs(st.lat).toFixed(1);
  save(p.d, 'sundial-' + tag + '.svg'); setTimeout(() => save(p.g, 'gnomon-' + tag + '.svg'), 400);
});

// start: from the link, else the visitor's time zone, else Tokyo
(function init() {
  const h = location.hash.slice(1).split(',');
  if (h.length >= 3 && h.slice(0, 3).every(v => isFinite(parseFloat(v)))) {
    if (h[3] === 'solar') { st.mode = 'solar'; $('m-solar').checked = true; }
    sel.value = 'x'; setPlace(parseFloat(h[0]), parseFloat(h[1]), parseFloat(h[2]), ''); return;
  }
  let zone = '';
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* old browser */ }
  let i = CITIES.findIndex(c => c[4] && c[4].split(' ').includes(zone));
  if (i < 0) i = 0;
  sel.value = i; const c = CITIES[i]; setPlace(c[1], c[2], c[3], c[0]);
})();
})();
