/* Busy beaver lab worker: long runs and the full search, off the main thread. */
importScripts('bb-core.js');
self.addEventListener('message', function (ev) { BB.handle(ev.data, function (m) { self.postMessage(m); }); });
