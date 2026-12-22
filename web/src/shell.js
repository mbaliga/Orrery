/* The installed app around the page. The page is the whole interface everywhere; a shell only lends it what a page cannot
   have: a place for secrets that the system guards, a save dialog, a copy of the workspace outside the browser's own
   storage, and the back gesture. Every shell answers the same few calls (native/README.md), so nothing above this file
   knows which one it is in, and in a plain browser each falls back to what a browser can do. */
(function () {
  'use strict';
  var T = window.T, cap = window.Capacitor, nat = window.OrreryNative, SH = T.shell = { platform: '', native: false };
  if (cap && cap.isNativePlatform && cap.isNativePlatform()) {
    SH.native = true; SH.platform = cap.getPlatform();
    SH.call = function (m, p) { return cap.nativePromise('OrreryShell', m, p || {}); };
  } else if (nat && nat.call) { SH.native = true; SH.platform = nat.platform || 'desktop'; SH.call = function (m, p) { return nat.call(m, p || {}); }; }
  else SH.call = function () { return Promise.reject(new Error('not in an app')); };
  document.documentElement.setAttribute('data-shell', SH.platform || 'browser');
  SH.name = { android: 'Android app', ios: 'iPhone and iPad app', linux: 'Linux app', windows: 'Windows app', macos: 'Mac app', ubuntutouch: 'Ubuntu Touch app' }[SH.platform] || 'browser';

  function b64(bytes) { var s = ''; for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
  // save a file where you choose: the system's own dialog in an app, a download in a browser. Resolves true when it was saved.
  T.saveFile = function (name, data, type) {
    var bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    if (SH.native) return SH.call('saveFile', { name: name, mime: type || 'application/octet-stream', base64: b64(bytes) }).then(function (r) { if (r && r.saved) T.toast('Saved ' + name + '.'); return !!(r && r.saved); }, function (e) { T.toast('That was not saved: ' + (e && e.message || 'the system refused') + '.'); return false; });
    var a = T.el('a', { href: URL.createObjectURL(new Blob([bytes], { type: type || 'application/octet-stream' })), download: name });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
    return Promise.resolve(true);
  };
  // the git host's answers, without the browser's cross-origin limits where the shell can fetch by itself
  SH.net = function () {
    var plain = window.ORRERY_HOST.browserNet;
    if (!(SH.native && cap && cap.nativePromise)) return plain;
    return function (url, o) {
      if (url.indexOf('https://api.github.com/') === 0) return plain(url, o);
      return cap.nativePromise('CapacitorHttp', 'request', { url: url, method: o.method, headers: o.headers, data: o.body, responseType: 'text', connectTimeout: 30000, readTimeout: 30000 }).then(function (r) {
        var h = {}; Object.keys(r.headers || {}).forEach(function (k) { h[k.toLowerCase()] = r.headers[k]; });
        return { status: r.status, text: typeof r.data === 'string' ? r.data : JSON.stringify(r.data), header: function (n) { return h[n.toLowerCase()] || null; } };
      });
    };
  };

  // ---------------------------------------------------------------- back: close what is on top, one thing at a time
  function vis(sel) { var e = T.$(sel); return !!e && !e.hidden; }
  function top() {
    if (T.$('.pop')) return T.closePop;
    if (vis('#noteTools') || vis('#noteNew')) return T.closeNoteUi;
    if (T.sheetOpen && T.sheetOpen()) return T.closeDialog;
    if (vis('#blueprint')) return function () { T.$('#blueprint').hidden = true; };
    if (T.settingsOpen && T.settingsOpen()) return T.closeSettings;
    if (T.askOpen && T.askOpen()) return T.closeAsk;
    if (T.bodyOpen && T.bodyOpen()) return T.closeBody;
    if (T.mapOpen && T.mapOpen()) return T.closeMap || function () { T.$('#mapX').click(); };
    if (T.yearOpen && T.yearOpen()) return T.closeYear;
    if (T.$('#app').classList.contains('clear')) return function () { T.$('#deskBack').click(); };
    if (T.isLeanBack && T.isLeanBack()) return null;
    if (T.S.lens) return function () { T.setLens(null); };
    if (T.S.mode !== 'pano' && T.S.view !== 'today') return function () { T.setView('today'); };
    return null;
  }
  T.back = function () { var f = top(); if (!f) return false; f(); setTimeout(tell, 60); return true; };
  // the system is told whether back has something to do here, so its own "leaving the app" gesture is right when it has not
  var told = null;
  function tell() { if (!SH.native) return; var can = !!top(); if (can === told) return; told = can; SH.call('backState', { can: can }).catch(function () {}); }
  T.initShell = function () {
    if (!SH.native) return;
    ['pointerup', 'keyup', 'click'].forEach(function (e) { window.addEventListener(e, function () { setTimeout(tell, 90); }, true); });
    setInterval(tell, 1500); setTimeout(tell, 400);
    // the system's text size is where the page starts, until you choose your own here
    SH.call('info').then(function (r) { if (r && r.fontScale && r.fontScale !== 1 && T.store.get('textScale', null) == null && T.systemTextScale) T.systemTextScale(r.fontScale); if (r && r.version) SH.version = r.version; }, function () {});
  };
})();
