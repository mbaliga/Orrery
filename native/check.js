/* A first minute with the app, run inside it by the lane that built it (native/README.md). The page starts three times: as a
   new person sees it, with their empty workspace, and after the web view's own storage was wiped. */
(function () {
  'use strict';
  if (window.__orreryCheck) return; window.__orreryCheck = 1;
  var N = null, log = [], bad = 0;
  function ok(c, m) { log.push((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; }
  function wait(what, f, ms) { return new Promise(function (y, n) { var end = Date.now() + (ms || 25000); (function go() { var r; try { r = f(); } catch (e) { r = false; } if (r) return y(r); if (Date.now() > end) return n(new Error('waited in vain for ' + what)); setTimeout(go, 150); })(); }); }
  function call(m, p) { return window.T && T.shell && T.shell.native ? T.shell.call(m, p) : N.call(m, p); }
  function done() { return call('checked', { ok: bad === 0, log: log }); }
  function start() {
    N = window.OrreryNative;
    var errs = []; window.addEventListener('error', function (e) { errs.push(e.message); });
    wait('the page', function () { return window.T && T.shell && T.ws && T.settingsOpen; }).then(function () { return call('phase', {}); }).then(function (r) {
      var n = r.n;
      if (n === 0) return wait('the first screen', function () { return document.querySelector('.ws-choice.first'); }).then(function () { T.ws.startEmpty(); });
      if (n === 1) return wait('an empty workspace', function () { return T.ws.on() && !T.sheetOpen(); }).then(function () {
        ok(T.shell.native && !!T.shell.platform, 'the page knows it is in an app: ' + T.shell.platform);
        ok(Array.from(document.fonts).some(function (f) { return /Archivo/.test(f.family) && f.status === 'loaded'; }), 'its own typeface is in it');
        ok(!!(window.crypto && crypto.subtle), 'keys can be sealed here');
        ok(T.tasks.length === 0 && T.notes.length === 0, 'a new workspace is empty');
        T.addTask('Water the figs'); ok(T.tasks.length === 1, 'a task is added');
        ['today', 'board', 'time', 'canopy', 'dial', 'chains', 'releases', 'resume'].forEach(function (v) { T.setView(v); }); T.openSettings('workspace'); ok(T.settingsOpen() && T.back() && !T.settingsOpen(), 'back closes what is open');
        return T.shell.call('secretSet', { key: 'check', value: 'tok-\u2615-1' }).then(function () { return T.shell.call('secretGet', { key: 'check' }); }).then(function (g) { ok(g && g.value === 'tok-\u2615-1', 'a secret is kept'); return T.shell.call('secretRemove', { key: 'check' }); }).then(function () { return T.shell.call('secretGet', { key: 'check' }); }).then(function (g) { ok(!g || !g.value, 'and forgotten'); }, function (e) { ok(false, 'secrets: ' + (e && e.message || e)); });
      }).then(function () { return T.saveFile('check.zip', T.ws.exportAll(), 'application/zip'); }).then(function (s) { ok(s === true, 'the export is saved'); return T.shell.call('mirrorWrite', { text: JSON.stringify(T.ws.state()) }); }).then(function () {
        ok(errs.length === 0, 'no errors: ' + errs.join(' | ')); return call('phase', { log: log, bad: bad }); }).then(function () { localStorage.clear(); location.reload(); });
      log = r.log || []; bad = r.bad || 0;
      return wait('the workspace to come back', function () { return T.ws.on() && T.tasks.length === 1; }).then(function () { ok(T.tasks[0].title === 'Water the figs', 'the workspace comes back after the storage is wiped'); ok(document.documentElement.scrollWidth - window.innerWidth <= 1, 'nothing runs off the side'); return done(); });
    }).catch(function (e) { ok(false, String(e && e.message || e)); return done(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
