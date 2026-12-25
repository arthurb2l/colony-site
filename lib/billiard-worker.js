/* Quantum billiards worker: solves a table off the main thread. */
importScripts('billiard-core.js');
var S = null;
self.onmessage = function (ev) {
  var m = ev.data;
  try {
    if (m.cmd === 'solve') {
      var T = BilliardCore.makeTable(m.key, m.poly);
      S = BilliardCore.solve(T, { K: m.K, nTarget: m.nTarget }, function (frac, steps) {
        self.postMessage({ type: 'progress', id: m.id, frac: frac, steps: steps });
      });
      self.postMessage({ type: 'done', id: m.id, levels: S.levels, nConv: S.nConv, n: S.n, m: S.m, b: S.b,
        h: S.g.h, NX: S.g.NX, NY: S.g.NY, bound: S.bound, inertia: S.inertia, ms: S.ms });
    } else if (m.cmd === 'mode' && S) {
      var d = BilliardCore.density(S, m.k);
      self.postMessage({ type: 'mode', id: m.id, k: m.k, data: d }, [d.buffer]);
    }
  } catch (e) {
    self.postMessage({ type: 'error', id: m.id, msg: String(e && e.message || e) });
  }
};
