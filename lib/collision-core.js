/* Collision lab core: SHA-256, the note template, and the truncated fingerprint F(x).
   Shared by the page and the worker. Plain script, no outside loads. */
(function (G) {
  'use strict';

  /* ---- SHA-256 (FIPS 180-4). Constants are derived from the primes, then checked against "abc". ---- */
  var K = new Int32Array(64), H0 = new Int32Array(8);
  (function () {
    var p = [], n = 2, i, c;
    while (p.length < 64) {
      var ok = true;
      for (i = 0; i < p.length && p[i] * p[i] <= n; i++) if (n % p[i] === 0) { ok = false; break; }
      if (ok) p.push(n);
      n++;
    }
    for (i = 0; i < 64; i++) { c = Math.cbrt(p[i]); K[i] = ((c - Math.floor(c)) * 4294967296) | 0; }
    for (i = 0; i < 8; i++) { c = Math.sqrt(p[i]); H0[i] = ((c - Math.floor(c)) * 4294967296) | 0; }
  })();

  var W = new Int32Array(64), HS = new Int32Array(8);

  /* Hash buf[0..len). buf needs len+72 bytes of room: padding is written in place. Result in HS. */
  function sha(buf, len) {
    var total = ((len + 9 + 63) >> 6) << 6, i, t, off;
    buf[len] = 0x80;
    for (i = len + 1; i < total - 4; i++) buf[i] = 0;
    var bits = len * 8;
    buf[total - 4] = (bits >>> 24) & 255; buf[total - 3] = (bits >>> 16) & 255;
    buf[total - 2] = (bits >>> 8) & 255; buf[total - 1] = bits & 255;
    var h0 = H0[0], h1 = H0[1], h2 = H0[2], h3 = H0[3], h4 = H0[4], h5 = H0[5], h6 = H0[6], h7 = H0[7];
    for (off = 0; off < total; off += 64) {
      for (t = 0; t < 16; t++) { i = off + t * 4; W[t] = (buf[i] << 24) | (buf[i + 1] << 16) | (buf[i + 2] << 8) | buf[i + 3]; }
      for (t = 16; t < 64; t++) {
        var x = W[t - 15], y = W[t - 2];
        var s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
        var s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
        W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
      }
      var a = h0, b = h1, c = h2, d = h3, e = h4, ff = h5, gg = h6, hh = h7;
      for (t = 0; t < 64; t++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var t1 = (hh + S1 + ((e & ff) ^ (~e & gg)) + K[t] + W[t]) | 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        hh = gg; gg = ff; ff = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
      h4 = (h4 + e) | 0; h5 = (h5 + ff) | 0; h6 = (h6 + gg) | 0; h7 = (h7 + hh) | 0;
    }
    HS[0] = h0; HS[1] = h1; HS[2] = h2; HS[3] = h3; HS[4] = h4; HS[5] = h5; HS[6] = h6; HS[7] = h7;
  }

  function hex8(v) { return ('0000000' + (v >>> 0).toString(16)).slice(-8); }
  function hexOf() { var s = ''; for (var i = 0; i < 8; i++) s += hex8(HS[i]); return s; }

  function ascii(s) { var u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 127; return u; }

  /* ---- The note. {a|b} is one swappable slot (one bit); [X] is the deal itself (bit 0). ASCII only. ---- */
  var DEAL = ['lend you my bike for one day', 'give you my bike to keep for ever'];
  var TEMPLATE =
    '{Dear|Hello} {Sam|friend},\n\n' +
    '{This|The} {note|letter} {says|confirms} {that|how} I {will|shall} [X]. ' +
    '{It is|That is} the {blue|old} {one|bike} {with|that has} {a|the} {bell|basket} {on|at} the {front|handlebars}. ' +
    'I {wrote|typed} {it|this} {today|this morning} {and|so} {it|that} {is|stays} {valid|binding} {from now on|from today}.\n\n' +
    '{Please|Kindly} {keep|store} {it|this note} {somewhere|anywhere} {safe|secure}. ' +
    '{If|Should} {anyone|someone} {asks|wonders}, {show|hand} them {this|the} {page|paper} {and|with} {my|the} {signature|initials} {below|underneath}. ' +
    '{Have|Enjoy} {fun|the ride}{!|.}\n\n' +
    '{Thanks|Thank you} {again|so much}, {and|then} {see you|talk} {soon|later}.\n\n' +
    '{Yours|Best wishes},\n{Robin|R.}';

  /* parts: {lit:Uint8Array, s:string} | {slot:k, v:[Uint8Array,Uint8Array], s:[str,str]} ; slot -1 is the deal */
  var PARTS = [], SLOTS = 0;
  (function () {
    var re = /\{([^|}]*)\|([^}]*)\}|\[X\]/g, last = 0, m;
    while ((m = re.exec(TEMPLATE))) {
      if (m.index > last) { var l = TEMPLATE.slice(last, m.index); PARTS.push({ lit: ascii(l), s: l }); }
      if (m[0] === '[X]') PARTS.push({ slot: -1, v: [ascii(DEAL[0]), ascii(DEAL[1])], s: DEAL });
      else { PARTS.push({ slot: SLOTS, v: [ascii(m[1]), ascii(m[2])], s: [m[1], m[2]] }); SLOTS++; }
      last = re.lastIndex;
    }
    if (last < TEMPLATE.length) { var r = TEMPLATE.slice(last); PARTS.push({ lit: ascii(r), s: r }); }
  })();
  var MAXBITS = Math.min(48, SLOTS + 1);

  var BUF = new Uint8Array(1024);
  var P32 = 4294967296;

  /* bit k of x (k = 0 is the deal; slot j uses bit j+1). Slots at or above n-1 stay on their first word. */
  function build(x, n, buf) {
    var lo = x >>> 0, hi = Math.floor(x / P32), len = 0, i, j, p, v, k, bit;
    for (i = 0; i < PARTS.length; i++) {
      p = PARTS[i];
      if (p.lit) v = p.lit;
      else {
        k = p.slot + 1;
        bit = k >= n ? 0 : (k < 32 ? (lo >>> k) & 1 : (hi >>> (k - 32)) & 1);
        v = p.v[bit];
      }
      for (j = 0; j < v.length; j++) buf[len++] = v[j];
    }
    return len;
  }

  /* The fingerprint: the first n bits of SHA-256(note(x)), as a number below 2^n (n <= 48). */
  function F(x, n) {
    sha(BUF, build(x, n, BUF));
    if (n <= 32) return n === 32 ? HS[0] >>> 0 : HS[0] >>> (32 - n);
    return (HS[0] >>> 0) * Math.pow(2, n - 32) + (HS[1] >>> (64 - n));
  }

  /* Segments of the note text for display: [{t, slot}] (slot undefined for fixed text). */
  function segments(x, n) {
    var lo = x >>> 0, hi = Math.floor(x / P32), out = [], i, p, k, bit;
    for (i = 0; i < PARTS.length; i++) {
      p = PARTS[i];
      if (p.lit) { out.push({ t: p.s }); continue; }
      k = p.slot + 1;
      bit = k >= n ? 0 : (k < 32 ? (lo >>> k) & 1 : (hi >>> (k - 32)) & 1);
      out.push({ t: p.s[bit], slot: p.slot, bit: bit });
    }
    return out;
  }
  function text(x, n) { return segments(x, n).map(function (s) { return s.t; }).join(''); }

  /* Full SHA-256 hex of a string (ASCII), with this file's code. */
  function sha256Hex(s) { var u = ascii(s), b = new Uint8Array(u.length + 72); b.set(u); sha(b, u.length); return hexOf(); }

  var SELFTEST = sha256Hex('abc') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' &&
    sha256Hex('') === 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

  /* ---- Collision hunt by parallel rho with distinguished points (van Oorschot and Wiener). ----
     Walk x -> F(x) from random starts until a point whose low d bits are zero. Two walks that end on the
     same distinguished point have merged somewhere: walk both again, in step, to find the two notes. */
  function Hunter(n, rnd) {
    this.n = n; this.N = Math.pow(2, n);
    this.d = Math.max(0, (n >> 1) - 7); this.mask = (1 << this.d) - 1; this.cap = 20 * (1 << this.d);
    this.tab = new Map(); this.hashes = 0; this.trails = 0; this.found = new Set();
    this.rnd = rnd || Math.random;
  }
  /* Run up to `budget` hashes. Returns a pair {a, b} (F(a) = F(b), a != b) or null. */
  Hunter.prototype.run = function (budget) {
    var n = this.n, mask = this.mask, stop = this.hashes + budget;
    while (this.hashes < stop) {
      var s = Math.floor(this.rnd() * this.N), x = s, L = 0;
      do { x = F(x, n); L++; } while ((x & mask) !== 0 && L < this.cap);
      this.hashes += L;
      if ((x & mask) !== 0) continue; /* stuck in a loop with no distinguished point: drop it */
      this.trails++;
      var prev = this.tab.get(x);
      if (prev === undefined) { this.tab.set(x, [s, L]); continue; }
      if (prev[0] === s) continue;
      var pair = this.resolve(prev[0], prev[1], s, L);
      if (!pair) continue;
      var key = Math.min(pair.a, pair.b) + ':' + Math.max(pair.a, pair.b);
      if (this.found.has(key)) continue;
      this.found.add(key);
      return pair;
    }
    return null;
  };
  Hunter.prototype.resolve = function (a, La, b, Lb) {
    var n = this.n;
    while (La > Lb) { a = F(a, n); La--; this.hashes++; }
    while (Lb > La) { b = F(b, n); Lb--; this.hashes++; }
    if (a === b) return null; /* one walk started on the other's path: no collision */
    for (;;) {
      var fa = F(a, n), fb = F(b, n);
      this.hashes += 2;
      if (fa === fb) return { a: a, b: b, h: fa };
      a = fa; b = fb;
    }
  };

  G.CollisionCore = {
    F: F, text: text, segments: segments, sha256Hex: sha256Hex, Hunter: Hunter,
    SLOTS: SLOTS, MAXBITS: MAXBITS, SELFTEST: SELFTEST, DEAL: DEAL
  };
})(typeof self !== 'undefined' ? self : this);
