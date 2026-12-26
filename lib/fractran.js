// FRACTRAN lab. A number is kept as the exponents of its primes, so it never overflows.
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };

  var PRIMEGAME = [[17, 91], [78, 85], [19, 51], [23, 38], [29, 33], [77, 29], [95, 23], [77, 19], [1, 17], [11, 13], [13, 11], [15, 14], [15, 2], [55, 1]];
  var MULT = [[455, 33], [11, 13], [1, 11], [3, 7], [11, 2], [1, 3]];
  var NOTES = {
    primes: "<b>PRIMEGAME</b>, by John Conway. Started at 2, it lands on 2<sup>2</sup>, 2<sup>3</sup>, 2<sup>5</sup>, 2<sup>7</sup>… and never on any other power of 2.",
    add: "One fraction adds two numbers. Start at 2<sup>a</sup>·3<sup>b</sup>: each step swaps a 2 for a 3, and it stops at 3<sup>a+b</sup>.",
    mul: "Six fractions multiply. Start at 2<sup>a</sup>·3<sup>b</sup> and it stops at 5<sup>a×b</sup>. 7, 11 and 13 mark where it is in its loops.",
    own: "Type fractions separated by spaces, and a start number such as <code>2^4 * 3^2</code> or <code>144</code>. It stops when no fraction gives a whole number."
  };

  // ---------- numbers ----------
  function factor(x) {
    var out = {};
    for (var p = 2; p * p <= x; p++) while (x % p === 0) { out[p] = (out[p] || 0) + 1; x /= p; }
    if (x > 1) out[x] = (out[x] || 0) + 1;
    return out;
  }
  function parseStart(txt) {
    var parts = txt.replace(/[·×x]/g, "*").split("*"), m = {};
    for (var i = 0; i < parts.length; i++) {
      var t = parts[i].trim();
      if (!t) continue;
      var mm = /^(\d{1,10})(?:\s*\^\s*(\d{1,5}))?$/.exec(t);
      if (!mm) throw new Error("Can't read \u201c" + t + "\u201d in the start number. Use whole numbers, ^ and *.");
      var base = +mm[1], ex = mm[2] ? +mm[2] : 1;
      if (base < 1) throw new Error("The start number must be at least 1.");
      var f = factor(base);
      for (var p in f) m[p] = (m[p] || 0) + f[p] * ex;
    }
    return m;
  }
  function parseFracs(txt) {
    var toks = txt.split(/[\s,;]+/).filter(Boolean), list = [];
    if (!toks.length) throw new Error("Type at least one fraction, like 3/2.");
    if (toks.length > 40) throw new Error("Up to 40 fractions, please.");
    toks.forEach(function (t) {
      var mm = /^(\d{1,9})(?:\/(\d{1,9}))?$/.exec(t);
      if (!mm || +mm[1] < 1 || (mm[2] && +mm[2] < 1)) throw new Error("Can't read \u201c" + t + "\u201d. Write fractions like 3/2.");
      list.push([+mm[1], mm[2] ? +mm[2] : 1]);
    });
    return list;
  }

  // ---------- machine ----------
  var M = null; // compiled program and its state
  function compile(fracs, start) {
    var set = {};
    fracs.forEach(function (f) { for (var p in factor(f[0])) set[p] = 1; for (var q in factor(f[1])) set[q] = 1; });
    for (var s in start) set[s] = 1;
    set[2] = 1;
    var primes = Object.keys(set).map(Number).sort(function (a, b) { return a - b; });
    if (primes.length > 16) throw new Error("That uses " + primes.length + " different primes; the lab shows up to 16.");
    var L = primes.length, at = {};
    primes.forEach(function (p, i) { at[p] = i; });
    var F = fracs.length, need = [], touch = [], delta = [];
    fracs.forEach(function (f) {
      var a = factor(f[0]), b = factor(f[1]), d = new Float64Array(L), nd = [], tc = [], dl = [];
      for (var p in a) d[at[p]] += a[p];
      for (var q in b) { d[at[q]] -= b[q]; nd.push(at[q], b[q]); }
      for (var i = 0; i < L; i++) if (d[i] !== 0) { tc.push(i); dl.push(d[i]); }
      need.push(nd); touch.push(tc); delta.push(dl);
    });
    var e = new Float64Array(L), nz = 0;
    for (var t in start) { e[at[t]] = start[t]; }
    for (var j = 0; j < L; j++) if (e[j] > 0) nz++;
    return { fracs: fracs, primes: primes, L: L, F: F, need: need, touch: touch, delta: delta, start: start,
      e: e, nz: nz, two: at[2], steps: 0, fires: new Float64Array(F), last: -1, prev: null,
      halted: false, found: [], ring: new Int16Array(240).fill(-1), rp: 0 };
  }

  // one step; returns the index of the fraction used, or -1 if none fits
  function step1(m) {
    var e = m.e, need = m.need;
    for (var f = 0; f < m.F; f++) {
      var nd = need[f], ok = true;
      for (var k = 0; k < nd.length; k += 2) if (e[nd[k]] < nd[k + 1]) { ok = false; break; }
      if (!ok) continue;
      var tc = m.touch[f], dl = m.delta[f];
      for (var i = 0; i < tc.length; i++) {
        var o = e[tc[i]], w = o + dl[i];
        e[tc[i]] = w;
        m.nz += (w > 0 ? 1 : 0) - (o > 0 ? 1 : 0);
      }
      m.steps++; m.fires[f]++; m.last = f;
      m.ring[m.rp] = f; m.rp = (m.rp + 1) % m.ring.length;
      if (m.nz === 1 && e[m.two] > 0) m.found.push([e[m.two], m.steps]);
      return f;
    }
    m.halted = true; m.last = -1;
    return -1;
  }
  function isPow2(m) { return m.nz === 1 && m.e[m.two] > 0; }

  // run until the time budget, a stop condition, or a step limit
  function runFor(m, ms, maxSteps, stopAtPow2) {
    var t0 = performance.now(), n0 = m.steps, f0 = m.found.length;
    while (!m.halted && m.steps - n0 < maxSteps) {
      for (var i = 0; i < 2048 && !m.halted && m.steps - n0 < maxSteps; i++) {
        step1(m);
        if (stopAtPow2 && m.found.length > f0) return true;
      }
      if (performance.now() - t0 > ms) break;
    }
    return false;
  }

  // ---------- view ----------
  var which = "primes", speed = 60, playing = false, seeking = false, raf = 0, acc = 0, tPrev = 0, rateS = 0, rateT = 0, rate = 0;
  var colors = [];
  function hue(i, F) { return "hsl(" + Math.round((i * 360) / F + 20) % 360 + " 75% 62%)"; }

  function sup(n) { return n === 1 ? "" : "<sup>" + n + "</sup>"; }
  function fmt(n) { return n.toLocaleString("en-US"); }
  function numberHtml(m) {
    var parts = [], lg = 0;
    for (var i = 0; i < m.L; i++) if (m.e[i] > 0) { parts.push(m.primes[i] + sup(m.e[i])); lg += m.e[i] * Math.log10(m.primes[i]); }
    if (!parts.length) return '1<span class="dec">no prime factors left</span>';
    var html = parts.join('<span class="x">·</span>');
    if (lg < 30) {
      var v = 1n;
      for (var j = 0; j < m.L; j++) for (var k = 0; k < m.e[j]; k++) v *= BigInt(m.primes[j]);
      if (parts.length > 1 || m.e.some(function (x) { return x > 1; })) html += '<span class="dec">= ' + v.toLocaleString("en-US") + "</span>";
      else html += '<span class="dec">a single prime</span>';
    } else html += '<span class="dec">a number with ' + fmt(Math.floor(lg) + 1) + " digits</span>";
    return html;
  }

  function buildList() {
    var ol = $("fr"); ol.textContent = "";
    colors = M.fracs.map(function (_, i) { return hue(i, M.F); });
    M.fracs.forEach(function (f, i) {
      var li = document.createElement("li");
      li.innerHTML = '<span class="sw" style="background:' + colors[i] + '"></span><span class="k">' + (i + 1) + '</span><span class="q"><span>' + f[0] + "</span><span>" + f[1] + '</span></span><span class="c">0</span>';
      li.setAttribute("aria-label", "Fraction " + (i + 1) + ": " + f[0] + " over " + f[1]);
      ol.appendChild(li);
    });
    $("stn").textContent = M.F;
    var st = $("strip"); st.textContent = "";
    M.fracs.forEach(function (f, i) {
      var c = document.createElement("li");
      c.innerHTML = '<span class="sw" style="background:' + colors[i] + '"></span>' + f[0] + "/" + f[1];
      st.appendChild(c);
    });
    var rg = $("regs"); rg.textContent = "";
    var L = M.primes.length, rows = Math.ceil(L / 10), pr = Math.ceil(L / 5);
    rg.style.setProperty("--n", Math.ceil(L / rows));
    rg.style.setProperty("--m", Math.ceil(L / pr));
    M.primes.forEach(function (p) {
      var d = document.createElement("div"); d.className = "reg";
      d.innerHTML = "<small>" + p + "s</small><b>0</b><i></i>";
      rg.appendChild(d);
    });
  }

  function stEnd() {
    var st = $("strip");
    $("stw").classList.toggle("end", st.scrollLeft + st.clientWidth >= st.scrollWidth - 4);
  }
  $("strip").addEventListener("scroll", stEnd, { passive: true });

  function render(detail) {
    var m = M, lis = $("fr").children, regs = $("regs").children, st = $("strip"), chips = st.children;
    for (var i = 0; i < m.F; i++) {
      lis[i].className = i === m.last ? "hit" : detail && m.last >= 0 && i < m.last ? "skip" : "";
      lis[i].lastChild.textContent = m.fires[i] ? fmt(m.fires[i]) : "0";
      chips[i].className = lis[i].className;
      if (i === m.last) { lis[i].style.setProperty("--hc", colors[i]); chips[i].style.setProperty("--hc", colors[i]); }
    }
    if (detail && m.last >= 0 && st.scrollWidth > st.clientWidth) {
      var c = chips[m.last];
      st.scrollLeft = c.offsetLeft - st.offsetLeft - (st.clientWidth - c.offsetWidth) / 2;
    }
    var mx = 1;
    for (var r = 0; r < m.L; r++) mx = Math.max(mx, m.e[r]);
    for (var j = 0; j < m.L; j++) {
      var v = m.e[j], el = regs[j];
      el.children[1].textContent = fmt(v);
      el.children[2].style.width = (100 * v / mx) + "%";
      el.className = "reg" + (v ? "" : " z") + (detail && m.prev && m.prev[j] !== v ? " ch" : "");
    }
    var nv = $("nval"); nv.innerHTML = numberHtml(m);
    if (detail && m.steps) { nv.classList.remove("tk"); void nv.offsetWidth; nv.classList.add("tk"); }
    stEnd();
    $("stepn").textContent = "step " + fmt(m.steps);
    var eq;
    if (m.halted) eq = "No fraction gives a whole number, so the program stops." + resultText();
    else if (m.last < 0) eq = "Press Step. The machine tries fraction 1, then 2, and so on, and uses the first that gives a whole number.";
    else if (!detail) eq = playing && speed === 0 ? (rate ? "Running at about " + fmt(Math.round(rate / 1000) * 1000) + " steps a second." : "Running as fast as your browser can.") : "Last step used fraction " + (m.last + 1) + ".";
    else {
      var f = m.fracs[m.last];
      eq = 'Multiplied by <b class="fc" style="color:' + colors[m.last] + '">' + f[0] + "/" + f[1] + "</b> (fraction " + (m.last + 1) + ")." +
        (m.last ? (m.last === 1 ? " Fraction 1 was skipped:" : " Fractions 1 to " + m.last + " were skipped:") + " n has too few of the primes below their line." : " It was the first in the list.");
      if (isPow2(m) && which === "primes") eq += " <b>A power of 2!</b> Its exponent " + m.e[m.two] + " is prime.";
    }
    $("eq").innerHTML = eq;
    drawCode();
    renderFound();
  }

  function resultText() {
    var e = M.e, P = M.primes;
    function ex(p) { var i = P.indexOf(p); return i < 0 ? 0 : e[i]; }
    if (which === "add") return " It stopped at 3<sup>" + ex(3) + "</sup>, and " + $("a").value + " + " + $("b").value + " = " + ex(3) + ".";
    if (which === "mul") return " It stopped at 5<sup>" + ex(5) + "</sup>, and " + $("a").value + " × " + $("b").value + " = " + ex(5) + ".";
    return "";
  }

  var shown = 0;
  function renderFound() {
    var ol = $("found");
    if (which !== "primes") { ol.textContent = ""; shown = 0; return; }
    if (M.found.length === shown) return;
    shown = M.found.length;
    var html = "", from = Math.max(0, shown - 60);
    for (var i = from; i < shown; i++) html += "<li" + (i === shown - 1 ? ' class="new"' : "") + "><b>" + M.found[i][0] + "</b><span>step " + fmt(M.found[i][1]) + "</span></li>";
    ol.innerHTML = html;
    $("rate").textContent = shown + (shown === 1 ? " prime" : " primes") + " in " + fmt(M.steps) + " steps";
    drawChart();
  }

  // ---------- canvases ----------
  function fit(cv) {
    var dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = +cv.getAttribute("height");
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.height = h + "px"; }
    var ctx = cv.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }
  function drawCode() {
    var c = fit($("code")), ctx = c.ctx, R = M.ring, n = R.length, cw = c.w / n;
    ctx.clearRect(0, 0, c.w, c.h);
    var cnt = Math.min(n, M.steps), base = (M.rp - cnt + n) % n;
    if (!cnt) {
      ctx.fillStyle = "#26315a";
      for (var t = 0; t < n; t += 8) ctx.fillRect(t * cw, c.h - 12, 1, 6);
      ctx.fillStyle = "#a3aedb"; ctx.font = "15px system-ui,sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("Press Step or Play to fill this strip", c.w / 2, c.h / 2 - 4);
      return;
    }
    for (var i = 0; i < cnt; i++) {
      var f = R[(base + i) % n];
      if (f < 0) continue;
      ctx.fillStyle = colors[f];
      ctx.fillRect(i * cw, 6, Math.max(1, cw - (cw > 3 ? 1 : 0)), c.h - 12);
    }
  }
  function drawChart() {
    var cv = $("chart");
    if (which !== "primes") { cv.hidden = true; return; }
    cv.hidden = false;
    var c = fit(cv), ctx = c.ctx, pts = M.found, padL = 64, padB = 34, padT = 14, padR = 16;
    ctx.clearRect(0, 0, c.w, c.h);
    var W = c.w - padL - padR, H = c.h - padT - padB;
    var xmax = Math.max(30, pts.length ? pts[pts.length - 1][0] * 1.08 : 30);
    var ymax = Math.max(1000, pts.length ? pts[pts.length - 1][1] * 1.1 : 1000);
    var X = function (v) { return padL + (v / xmax) * W; }, Y = function (v) { return padT + H - (v / ymax) * H; };
    ctx.font = "13px system-ui,sans-serif"; ctx.fillStyle = "#a3aedb"; ctx.strokeStyle = "#26315a"; ctx.lineWidth = 1;
    var yt = nice(ymax / 4);
    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    for (var y = 0; y <= ymax; y += yt) { ctx.beginPath(); ctx.moveTo(padL, Y(y)); ctx.lineTo(padL + W, Y(y)); ctx.stroke(); ctx.fillText(short(y), padL - 8, Y(y)); }
    var xt = nice(xmax / 6);
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    for (var x = 0; x <= xmax; x += xt) ctx.fillText(String(x), X(x), padT + H + 6);
    ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillStyle = "#e8ecff";
    ctx.fillText("steps needed", padL + 6, padT);
    ctx.textAlign = "right"; ctx.textBaseline = "bottom";
    ctx.fillText("prime found \u2192", padL + W, padT + H - 4);
    if (!pts.length) return;
    ctx.strokeStyle = "rgba(255,180,84,.55)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(0), Y(0));
    pts.forEach(function (p) { ctx.lineTo(X(p[0]), Y(p[1])); }); ctx.stroke();
    ctx.fillStyle = "#ffb454";
    pts.forEach(function (p) { ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), 3.5, 0, 7); ctx.fill(); });
  }
  function nice(v) { var p = Math.pow(10, Math.floor(Math.log10(v))), r = v / p; return (r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10) * p; }
  function short(v) { return v >= 1e6 ? (v / 1e6) + "M" : v >= 1e3 ? (v / 1e3) + "k" : String(v); }

  // ---------- control ----------
  function snapshot() { M.prev = Array.prototype.slice.call(M.e); }
  function doStep() { if (M.halted) return; snapshot(); step1(M); render(true); }

  function loop(t) {
    raf = 0;
    if (!playing) return;
    var dt = tPrev ? Math.min(250, t - tPrev) : 16; tPrev = t;
    if (speed === 0 || seeking) {
      var n0 = M.steps, hit = runFor(M, 14, 5e7, seeking);
      rateS += M.steps - n0; rateT += dt;
      if (rateT > 500) { rate = rateS * 1000 / rateT; rateS = 0; rateT = 0; }
      if (hit) { stop(); snapshot(); render(true); return; }
      render(false);
    } else {
      acc += dt * speed / 1000;
      var did = false;
      while (acc >= 1 && !M.halted) { acc -= 1; snapshot(); step1(M); did = true; }
      if (did) render(speed <= 10);
    }
    if (M.halted) { stop(); render(true); return; }
    raf = requestAnimationFrame(loop);
  }
  function play() { if (M.halted) return; playing = true; tPrev = 0; acc = 0; rateS = rateT = 0; $("play").textContent = "Pause"; if (!raf) raf = requestAnimationFrame(loop); }
  function stop() { playing = false; seeking = false; $("play").textContent = "Play"; $("next").disabled = false; }

  function startState() {
    if (which === "primes") return { 2: 1 };
    if (which === "add" || which === "mul") { var s = {}, a = +$("a").value, b = +$("b").value; if (a) s[2] = a; if (b) s[3] = b; return s; }
    return parseStart($("start").value);
  }
  function fracsFor() {
    if (which === "primes") return PRIMEGAME;
    if (which === "add") return [[3, 2]];
    if (which === "mul") return MULT;
    return parseFracs($("src").value);
  }
  function load() {
    stop();
    $("err").textContent = "";
    try { M = compile(fracsFor(), startState()); }
    catch (err) { $("err").textContent = err.message; return false; }
    shown = 0; $("found").textContent = "";
    $("outh").parentNode.parentNode.hidden = which !== "primes";
    $("next").textContent = which === "primes" ? "Next prime" : "Run to the end";
    buildList(); render(true); drawChart();
    if (which === "own") {
      var h = "#f=" + M.fracs.map(function (f) { return f[1] === 1 ? f[0] : f[0] + "/" + f[1]; }).join(",") + "&n=" + encodeURIComponent($("start").value.replace(/\s+/g, ""));
      history.replaceState(null, "", h);
    } else if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    return true;
  }
  function choose(p) {
    which = p;
    document.querySelectorAll("[data-prog]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-prog") === p ? "true" : "false"); });
    $("pnote").innerHTML = NOTES[p];
    $("ownbox").hidden = p !== "own";
    $("ab").hidden = !(p === "add" || p === "mul");
    $("a").max = p === "mul" ? 9 : 40; $("b").max = p === "mul" ? 9 : 40;
    if (+$("a").value > +$("a").max) $("a").value = $("a").max;
    if (+$("b").value > +$("b").max) $("b").value = $("b").max;
    $("av").textContent = $("a").value; $("bv").textContent = $("b").value;
    load();
  }

  document.querySelectorAll("[data-prog]").forEach(function (b) { b.addEventListener("click", function () { choose(b.getAttribute("data-prog")); }); });
  document.querySelectorAll("[data-s]").forEach(function (b) {
    b.addEventListener("click", function () {
      speed = +b.getAttribute("data-s");
      document.querySelectorAll("[data-s]").forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
      if (!playing) play();
    });
  });
  ["a", "b"].forEach(function (id) { $(id).addEventListener("input", function () { $(id[0] + "v").textContent = this.value; load(); }); });
  $("step").addEventListener("click", function () { stop(); doStep(); });
  $("play").addEventListener("click", function () { if (playing) { stop(); render(true); } else play(); });
  $("next").addEventListener("click", function () {
    if (M.halted) return;
    if (which === "primes") { seeking = true; $("next").disabled = true; play(); }
    else { speed = 0; document.querySelectorAll("[data-s]").forEach(function (o) { o.setAttribute("aria-pressed", o.getAttribute("data-s") === "0" ? "true" : "false"); }); play(); }
  });
  $("reset").addEventListener("click", load);
  $("load").addEventListener("click", load);
  window.addEventListener("resize", function () { drawCode(); drawChart(); });

  // shared programs: fractran.html#f=5/6,5/2&n=2^4*3^2
  var hp = new URLSearchParams(location.hash.slice(1));
  if (hp.get("f")) {
    $("src").value = hp.get("f").split(",").join(" ").slice(0, 600);
    if (hp.get("n")) $("start").value = hp.get("n").slice(0, 120);
    choose("own");
  } else choose("primes");
})();
