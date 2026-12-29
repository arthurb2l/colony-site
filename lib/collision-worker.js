/* Collision lab worker: runs the hunt, the birthday experiment and the speed test off the main thread. */
importScripts('collision-core.js');
var C = self.CollisionCore;

function now() { return (self.performance && performance.now) ? performance.now() : Date.now(); }

function hunt(n, cross) {
  var h = new C.Hunter(n), t0 = now(), last = t0, same = 0;
  for (;;) {
    var pair = h.run(4096), t = now();
    if (pair) {
      var mixed = (pair.a % 2) !== (pair.b % 2);
      if (!cross || mixed) {
        postMessage({ type: 'found', a: pair.a, b: pair.b, hashes: h.hashes, ms: t - t0, same: same, trails: h.trails });
        return;
      }
      same++;
      postMessage({ type: 'same', a: pair.a, b: pair.b, same: same });
    }
    if (t - last > 150) {
      last = t;
      postMessage({ type: 'prog', hashes: h.hashes, ms: t - t0, trails: h.trails, same: same });
    }
  }
}

/* Naive birthday hunts: hash random notes, keep every fingerprint, stop at the first repeat. */
function bday(n, trials) {
  var N = Math.pow(2, n), ks = [], hashes = 0, t0 = now(), last = t0;
  for (var t = 0; trials > t; t++) {
    var m = new Map(), k = 0;
    for (;;) {
      var x = Math.floor(Math.random() * N), f = C.F(x, n);
      k++;
      var p = m.get(f);
      if (p !== undefined && p !== x) break;
      m.set(f, x);
    }
    hashes += k; ks.push(k);
    var tt = now();
    if (tt - last > 120) { last = tt; postMessage({ type: 'bprog', done: t + 1, trials: trials }); }
  }
  postMessage({ type: 'bdone', ks: ks, hashes: hashes, ms: now() - t0, n: n });
}

function bench() {
  var t0 = now(), k = 0, x = 12345;
  while (400 > now() - t0) { for (var i = 0; 500 > i; i++) x = C.F(x, 48); k += 500; }
  postMessage({ type: 'bench', rate: k / ((now() - t0) / 1000) });
}

self.addEventListener('message', function (e) {
  var d = e.data;
  if (d.cmd === 'hunt') hunt(d.n, d.cross);
  else if (d.cmd === 'bday') bday(d.n, d.trials);
  else if (d.cmd === 'bench') bench();
});
