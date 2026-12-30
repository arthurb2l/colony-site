/* QR code core: byte-mode encoder and grid decoder with Reed-Solomon repair.
   Versions 1-5, levels L M Q H. Written for the colony's Scratch-a-QR lab. */
(function (G) {
  'use strict';
  var LEVELS = ['L', 'M', 'Q', 'H'];
  var FMT = { L: 1, M: 0, Q: 3, H: 2 };
  // [ec codewords per block, number of blocks] by version 1..5, level L M Q H
  var EC = {
    1: { L: [7, 1], M: [10, 1], Q: [13, 1], H: [17, 1] },
    2: { L: [10, 1], M: [16, 1], Q: [22, 1], H: [28, 1] },
    3: { L: [15, 1], M: [26, 1], Q: [18, 2], H: [22, 2] },
    4: { L: [20, 1], M: [18, 2], Q: [26, 2], H: [16, 4] },
    5: { L: [26, 1], M: [24, 2], Q: [18, 4], H: [22, 4] }
  };
  var ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30] };
  var MAXV = 5;

  // GF(256) with polynomial 0x11d
  var EXP = new Array(512), LOG = new Array(256);
  (function () { var x = 1; for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; })();
  function mul(a, b) { return (a && b) ? EXP[LOG[a] + LOG[b]] : 0; }
  function div(a, b) { if (!b) throw new Error('div0'); return a ? EXP[(LOG[a] + 255 - LOG[b]) % 255] : 0; }
  function inv(a) { return EXP[255 - LOG[a]]; }

  function rawCodewords(v) { var r = (16 * v + 128) * v + 64; if (v >= 2) { var n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; } return r >> 3; }
  function dataCodewords(v, lv) { var e = EC[v][lv]; return rawCodewords(v) - e[0] * e[1]; }
  function capacity(v, lv) { return dataCodewords(v, lv) - 2; } // bytes in byte mode (4+8 bit header, round)

  // generator polynomial, coefficients highest first, leading 1 omitted
  function generator(deg) {
    var g = [1];
    for (var i = 0; i < deg; i++) {
      var n = new Array(g.length + 1).fill(0);
      for (var j = 0; j < g.length; j++) { n[j] ^= g[j]; n[j + 1] ^= mul(g[j], EXP[i]); }
      g = n;
    }
    return g; // length deg+1, g[0]=1
  }
  function rsEncode(data, deg) {
    var g = generator(deg), r = data.concat(new Array(deg).fill(0));
    for (var i = 0; i < data.length; i++) { var c = r[i]; if (c) for (var j = 1; j <= deg; j++) r[i + j] ^= mul(g[j], c); }
    return r.slice(data.length);
  }
  // codeword c[0] is the highest power: c(x) = sum c[i] x^(n-1-i)
  function rsDecode(cw, deg) {
    var n = cw.length, S = [], bad = false;
    for (var i = 0; i < deg; i++) { var s = 0, a = EXP[i]; for (var j = 0; j < n; j++) s = mul(s, a) ^ cw[j]; S.push(s); if (s) bad = true; }
    if (!bad) return { ok: true, data: cw.slice(), fixed: [] };
    // Berlekamp-Massey, polynomials lowest power first
    var C = [1], B = [1], L = 0, m = 1, b = 1;
    for (var k = 0; k < deg; k++) {
      var d = S[k];
      for (i = 1; i <= L; i++) d ^= mul(C[i] || 0, S[k - i]);
      if (d === 0) { m++; continue; }
      var T = C.slice(), coef = div(d, b);
      for (i = 0; i < B.length; i++) { while (C.length <= i + m) C.push(0); C[i + m] ^= mul(coef, B[i]); }
      if (2 * L <= k) { L = k + 1 - L; B = T; b = d; m = 1; } else m++;
    }
    while (C.length > 1 && C[C.length - 1] === 0) C.pop();
    if (C.length - 1 !== L || 2 * L > deg) return { ok: false };
    // Chien search: position p (index from the end) is an error if C(X^-1)=0, X = alpha^p
    var pos = [];
    for (var p = 0; p < n; p++) {
      var xi = EXP[(255 - p) % 255], v = 0;
      for (i = C.length - 1; i >= 0; i--) v = mul(v, xi) ^ C[i];
      if (v === 0) pos.push(p);
    }
    if (pos.length !== L) return { ok: false };
    // Forney: Omega = S(x) C(x) mod x^deg
    var Om = new Array(deg).fill(0);
    for (i = 0; i < deg; i++) for (j = 0; j <= i && j < C.length; j++) Om[i] ^= mul(C[j], S[i - j]);
    var out = cw.slice(), fixed = [];
    for (var q = 0; q < pos.length; q++) {
      p = pos[q];
      var X = EXP[p], Xinv = inv(X), num = 0, den = 0, pw = 1;
      for (i = 0; i < deg; i++) { num ^= mul(Om[i], pw); pw = mul(pw, Xinv); }
      pw = 1; // C'(x) = sum over odd i of C[i] x^(i-1)
      for (i = 1; i < C.length; i += 2) { den ^= mul(C[i], i === 1 ? 1 : EXP[(LOG[Xinv] * (i - 1)) % 255]); }
      if (!den) return { ok: false };
      var e = mul(X, div(num, den)); // b=0 convention: e = X * Omega(X^-1) / C'(X^-1)
      var idx = n - 1 - p;
      out[idx] ^= e; fixed.push(idx);
    }
    // verify
    for (i = 0; i < deg; i++) { s = 0; a = EXP[i]; for (j = 0; j < n; j++) s = mul(s, a) ^ out[j]; if (s) return { ok: false }; }
    return { ok: true, data: out, fixed: fixed.sort(function (x, y) { return x - y; }) };
  }

  function formatBits(lv, mask) {
    var d = (FMT[lv] << 3) | mask, r = d;
    for (var i = 0; i < 10; i++) r = (r << 1) ^ ((r >> 9) * 0x537);
    return ((d << 10) | r) ^ 0x5412;
  }

  // function-pattern map and region labels for a version
  // region codes: 0 data, 1 finder(+separator), 2 timing, 3 alignment, 4 format, 5 dark module
  function layout(v) {
    var size = v * 4 + 17, reg = [], mod = [], dx, dy, x, j;
    for (var y = 0; y < size; y++) { reg.push(new Array(size).fill(0)); mod.push(new Array(size).fill(false)); }
    function set(x, y, dark, r) { mod[y][x] = dark; reg[y][x] = r; }
    for (var i = 0; i < size; i++) { set(6, i, i % 2 === 0, 2); set(i, 6, i % 2 === 0, 2); }
    [[3, 3], [size - 4, 3], [3, size - 4]].forEach(function (c) {
      for (var ey = -4; ey <= 4; ey++) for (var ex = -4; ex <= 4; ex++) {
        var x = c[0] + ex, y = c[1] + ey; if (x < 0 || y < 0 || x >= size || y >= size) continue;
        var d = Math.max(Math.abs(ex), Math.abs(ey)); set(x, y, d !== 2 && d !== 4, 1);
      }
    });
    var al = ALIGN[v], n = al.length;
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
      for (dy = -2; dy <= 2; dy++) for (dx = -2; dx <= 2; dx++) set(al[i] + dx, al[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1, 3);
    }
    var fp = formatPositions(size);
    fp[0].concat(fp[1]).forEach(function (p) { set(p[0], p[1], false, 4); });
    set(8, size - 8, true, 5);
    // zigzag order of data module positions
    var order = [];
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) for (j = 0; j < 2; j++) {
        x = right - j; var up = ((right + 1) & 2) === 0; y = up ? size - 1 - vert : vert;
        if (reg[y][x] === 0) order.push([x, y]);
      }
    }
    return { v: v, size: size, reg: reg, base: mod, order: order };
  }
  // positions of format bit i (0..14) in copy A and copy B, as [x,y]
  function formatPositions(size) {
    var a = [], b = [], i;
    for (i = 0; i <= 5; i++) a.push([8, i]);
    a.push([8, 7]); a.push([8, 8]); a.push([7, 8]);
    for (i = 9; i < 15; i++) a.push([14 - i, 8]);
    for (i = 0; i < 8; i++) b.push([size - 1 - i, 8]);
    for (i = 8; i < 15; i++) b.push([8, size - 15 + i]);
    return [a, b];
  }
  function maskFn(m, x, y) {
    switch (m) {
      case 0: return (x + y) % 2 === 0;
      case 1: return y % 2 === 0;
      case 2: return x % 3 === 0;
      case 3: return (x + y) % 3 === 0;
      case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
      case 5: return x * y % 2 + x * y % 3 === 0;
      case 6: return (x * y % 2 + x * y % 3) % 2 === 0;
      default: return ((x + y) % 2 + x * y % 3) % 2 === 0;
    }
  }

  function blockShape(v, lv) {
    var e = EC[v][lv], nb = e[1], ecl = e[0], raw = rawCodewords(v);
    var nshort = nb - raw % nb, shortLen = Math.floor(raw / nb), out = [];
    for (var i = 0; i < nb; i++) out.push({ data: shortLen - ecl + (i < nshort ? 0 : 1), ec: ecl });
    return out;
  }
  // order[k] = [block, index within block] of interleaved codeword k
  function interleaveMap(v, lv) {
    var bs = blockShape(v, lv), maxD = 0, map = [];
    bs.forEach(function (b) { maxD = Math.max(maxD, b.data); });
    for (var i = 0; i < maxD; i++) for (var j = 0; j < bs.length; j++) if (i < bs[j].data) map.push([j, i]);
    for (i = 0; i < bs[0].ec; i++) for (j = 0; j < bs.length; j++) map.push([j, bs[j].data + i]);
    return map;
  }

  function penalty(m, size) {
    var p = 0, x, y, run, c, dark = 0;
    for (var pass = 0; pass < 2; pass++) for (var a = 0; a < size; a++) {
      run = 1;
      for (var b = 1; b <= size; b++) {
        var cur = b < size ? (pass ? m[b][a] : m[a][b]) : null, prev = pass ? m[b - 1][a] : m[a][b - 1];
        if (cur === prev) run++; else { if (run >= 5) p += run - 2; run = 1; }
      }
      // finder-like 1011101 with 4 light on either side
      for (b = 0; b + 7 <= size; b++) {
        var g = function (k) { return pass ? m[k][a] : m[a][k]; };
        if (g(b) && !g(b + 1) && g(b + 2) && g(b + 3) && g(b + 4) && !g(b + 5) && g(b + 6)) {
          var before = true, after = true;
          for (c = 1; c <= 4; c++) { if (b - c >= 0 && g(b - c)) before = false; if (b + 6 + c < size && g(b + 6 + c)) after = false; }
          if (before || after) p += 40;
        }
      }
    }
    for (y = 0; y + 1 < size; y++) for (x = 0; x + 1 < size; x++) { c = m[y][x]; if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3; }
    for (y = 0; y < size; y++) for (x = 0; x < size; x++) if (m[y][x]) dark++;
    p += Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
    return p;
  }

  function utf8(s) { return Array.from(new TextEncoder().encode(s)); }

  // encode text; returns null if too long
  function encode(text, lv, forceMask) {
    var bytes = utf8(text), v;
    for (v = 1; v <= MAXV; v++) if (bytes.length <= capacity(v, lv)) break;
    if (v > MAXV) return null;
    var nd = dataCodewords(v, lv), bits = [];
    function put(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
    put(4, 4); put(bytes.length, 8); bytes.forEach(function (b) { put(b, 8); });
    put(0, Math.min(4, nd * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    var data = [];
    for (var i = 0; i < bits.length; i += 8) { var b = 0; for (var j = 0; j < 8; j++) b = (b << 1) | bits[i + j]; data.push(b); }
    var padStart = data.length;
    for (i = 0; data.length < nd; i++) data.push(i % 2 ? 0x11 : 0xEC);
    var bs = blockShape(v, lv), blocks = [], k = 0;
    bs.forEach(function (s) { var d = data.slice(k, k + s.data); k += s.data; blocks.push(d.concat(rsEncode(d, s.ec))); });
    var map = interleaveMap(v, lv), seq = map.map(function (p) { return blocks[p[0]][p[1]]; });
    var L = layout(v), size = L.size;
    function build(mask) {
      var m = L.base.map(function (r) { return r.slice(); });
      L.order.forEach(function (p, idx) {
        var bit = idx < seq.length * 8 ? (seq[idx >> 3] >> (7 - (idx & 7))) & 1 : 0;
        m[p[1]][p[0]] = !!bit !== maskFn(mask, p[0], p[1]);
      });
      var f = formatBits(lv, mask), fp = formatPositions(size);
      for (var t = 0; t < 15; t++) { var on = ((f >> t) & 1) === 1; m[fp[0][t][1]][fp[0][t][0]] = on; m[fp[1][t][1]][fp[1][t][0]] = on; }
      return m;
    }
    var best = null, scores = [];
    for (var mk = 0; mk < 8; mk++) {
      var mm = build(mk), sc = penalty(mm, size); scores.push(sc);
      if (forceMask == null ? (!best || sc < best.score) : mk === forceMask) best = { mask: mk, score: sc, m: mm };
    }
    return { text: text, bytes: bytes, level: lv, version: v, size: size, mask: best.mask, scores: scores, modules: best.m,
      layout: L, data: data, padStart: padStart, blocks: blocks, seq: seq, map: map, shape: bs };
  }

  function popcount(x) { var c = 0; while (x) { c += x & 1; x >>>= 1; } return c; }

  // decode a grid (array of rows of booleans). Assumes the grid is aligned (a camera would also
  // have to find the corner squares first).
  function decode(m) {
    var size = m.length, v = (size - 17) / 4;
    if (v < 1 || v > MAXV || v % 1) return { ok: false, stage: 'size' };
    var L = layout(v), fp = formatPositions(size), read = [0, 0];
    for (var t = 0; t < 15; t++) for (var c = 0; c < 2; c++) if (m[fp[c][t][1]][fp[c][t][0]]) read[c] |= 1 << t;
    var bestF = null;
    LEVELS.forEach(function (lv) { for (var mk = 0; mk < 8; mk++) {
      var f = formatBits(lv, mk), d = Math.min(popcount(f ^ read[0]), popcount(f ^ read[1]));
      if (!bestF || d < bestF.dist) bestF = { lv: lv, mask: mk, dist: d, distA: popcount(f ^ read[0]), distB: popcount(f ^ read[1]) };
    } });
    var fmt = bestF;
    if (fmt.dist > 3) return { ok: false, stage: 'format', format: fmt, version: v };
    var lv = fmt.lv, mask = fmt.mask, bs = blockShape(v, lv), map = interleaveMap(v, lv);
    var seq = new Array(map.length).fill(0);
    L.order.forEach(function (p, idx) {
      if (idx >= seq.length * 8) return;
      var bit = m[p[1]][p[0]] !== maskFn(mask, p[0], p[1]);
      if (bit) seq[idx >> 3] |= 1 << (7 - (idx & 7));
    });
    var blocks = bs.map(function (s) { return new Array(s.data + s.ec).fill(0); });
    map.forEach(function (p, k) { blocks[p[0]][p[1]] = seq[k]; });
    var results = blocks.map(function (b, i) { var r = rsDecode(b, bs[i].ec); r.cap = Math.floor(bs[i].ec / 2); return r; });
    var allOk = results.every(function (r) { return r.ok; });
    var out = { ok: false, stage: 'rs', format: fmt, level: lv, mask: mask, version: v, blocks: results, shape: bs, map: map, raw: blocks };
    if (!allOk) return out;
    var data = [];
    results.forEach(function (r, i) { data = data.concat(r.data.slice(0, bs[i].data)); });
    var pos = 0;
    function take(n) { var x = 0; for (var i = 0; i < n; i++) { var bi = pos >> 3; x = (x << 1) | ((data[bi] >> (7 - (pos & 7))) & 1); pos++; } return x; }
    var mode = take(4);
    if (mode !== 4) { out.stage = 'mode'; return out; }
    var count = take(8);
    if (count > data.length - 2) { out.stage = 'mode'; return out; }
    var bytes = []; for (var i = 0; i < count; i++) bytes.push(take(8));
    out.ok = true; out.stage = 'done';
    out.text = new TextDecoder('utf-8').decode(new Uint8Array(bytes));
    return out;
  }

  G.QR = { encode: encode, decode: decode, layout: layout, rsEncode: rsEncode, rsDecode: rsDecode, formatBits: formatBits,
    capacity: capacity, blockShape: blockShape, interleaveMap: interleaveMap, LEVELS: LEVELS, MAXV: MAXV, maskFn: maskFn };
})(window);
