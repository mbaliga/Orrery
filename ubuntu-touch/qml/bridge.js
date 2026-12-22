/* Runs before the page: window.OrreryNative as native/README.md describes it. Calls queue here until the app takes them. */
(function () {
  'use strict';
  if (window.OrreryNative) return;
  var n = 0, waiting = {}, queue = [];
  function send(m, p) { return new Promise(function (y, x) { var i = ++n; waiting[i] = [y, x]; queue.push({ id: i, method: m, params: p || {} }); console.log('orrery-shell'); }); }
  window.OrreryNative = {
    platform: 'ubuntutouch',
    // a file leaves the page as a download, which the app passes on to the place you pick
    call: function (m, p) {
      var got = send(m, m === 'saveFile' ? { name: p.name } : p);
      if (m !== 'saveFile') return got;
      var bin = atob(p.base64), b = new Uint8Array(bin.length); for (var i = 0; i < b.length; i++) b[i] = bin.charCodeAt(i);
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([b], { type: p.mime })); a.download = p.name;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
      return got;
    },
    take: function () { var q = queue; queue = []; return JSON.stringify(q); },
    answer: function (i, ok, v) { var w = waiting[i]; if (!w) return; delete waiting[i]; if (ok) w[0](v); else w[1](new Error(v)); }
  };
})();
