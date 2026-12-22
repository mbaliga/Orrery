/* The workspace, on the page. What you do on the board, the canopy or in a form ends as a change to a file kept on this
   device; what arrives from your repository ends as a change on the page. This file is that seam, the sync's timing, where
   the token is kept, and the one-file export that holds everything. The forms and the words are in wsui.js. */
(function () {
  'use strict';
  var T = window.T, F = window.ORRERY_FILES, L = window.ORRERY_LOAD, Y = window.ORRERY_SYNC, H = window.ORRERY_HOST, SEED = T.SEED;
  var st = window.ORRERY_WS || null, shown = {}, busy = null, again = false, soon = 0, token = null, full = false, needReload = false, mirrorT = 0;
  var WS = T.ws = {};
  WS.on = function () { return !!st; };
  WS.state = function () { return st; };

  // ---------------------------------------------------------------- keeping it
  function save(quiet) {
    if (!st) return;
    try { localStorage.setItem('tracker.ws', JSON.stringify(st)); if (full) { full = false; T.emit('sync'); } }
    catch (e) { full = true; T.toast('This device would not keep that: its storage is full or blocked. Export your workspace now, from Settings, Workspace.'); T.emit('sync'); }
    if (!quiet) T.emit('sync');
    if (T.shell.native) { clearTimeout(mirrorT); mirrorT = setTimeout(mirror, 800); }
  }
  // an app also keeps the workspace in its own files, since a system may clear what a web view stores
  function mirror() { clearTimeout(mirrorT); mirrorT = 0; if (st && T.shell.native) T.shell.call('mirrorWrite', { text: JSON.stringify(st) }).catch(function () {}); }
  WS.full = function () { return full; };

  // ---------------------------------------------------------------- the page → files
  function extraOf(n) { var x = {}; ['ctx', 'hour', 'wd', 'fresh'].forEach(function (k) { if (n[k] !== undefined) x[k] = n[k]; }); return x; }
  function keep(kind, rec) {
    var p = F.pathOf(kind, rec.id), was = shown[p], next = F.toFile(kind, rec, was === undefined ? null : was);
    if (was !== undefined && next === was) return false;
    var cur = st.files[p]; shown[p] = next;
    if (was !== undefined && cur !== undefined && cur !== was) next = F.merge(was, next, cur).text;   // it moved under us while a sync was reading: both changes stand
    return Y.put(st, p, next);
  }
  // read the page's own lists back into files; called whenever the board or the notes say they changed
  WS.capture = function () {
    if (!st) return false;
    var ch = 0, live = {};
    T.tasks.forEach(function (t) { live[F.pathOf('task', t.id)] = 1; if (keep('task', t)) ch++; });
    T.notes.forEach(function (n) { live[F.pathOf('note', n.id)] = 1; if (keep('note', n)) ch++; st.extra[n.id] = extraOf(n); });
    SEED.schedule.forEach(function (s) { if (s.of) return; live[F.pathOf('date', s.id)] = 1; if (keep('date', s)) ch++; });
    Object.keys(shown).forEach(function (p) { var k = F.kindOf(p); if (!k || k.kind === 'project' || live[p] || st.files[p] !== shown[p]) return; delete shown[p]; if (k.kind === 'note') delete st.extra[k.id]; if (Y.put(st, p, null)) ch++; });
    if (ch) { dues(); save(); WS.syncSoon(); }
    return !!ch;
  };
  // the due dates of tasks sit among the dates; made again whenever a task changes
  function dues() {
    for (var i = SEED.schedule.length - 1; i >= 0; i--) if (SEED.schedule[i].of) SEED.schedule.splice(i, 1);
    T.tasks.forEach(function (t) { var d = L.dueOf(t); if (d) SEED.schedule.push(d); });
    SEED.chains.length = 0; L.chainsOf({ tasks: T.tasks, schedule: SEED.schedule }).forEach(function (c) { SEED.chains.push(c); });
  }

  // ---------------------------------------------------------------- files → the page
  function remember() { shown = {}; if (!st) return; Object.keys(st.files).forEach(function (p) { var k = F.kindOf(p); if (k && !(SEED.bad || {})[p]) shown[p] = st.files[p]; }); }
  function fill(list, next) { list.length = 0; next.forEach(function (x) { list.push(x); }); }
  WS.apply = function () {
    if (!st) return;
    var r = L.records(st.files, st.extra), old = {}, projects = false;
    T.notes.forEach(function (n) { old[n.id] = n; });
    r.notes = r.notes.map(function (n) { var o = old[n.id], p = F.pathOf('note', n.id); return o && shown[p] === st.files[p] ? o : n; });
    Object.keys(st.files).concat(Object.keys(shown)).forEach(function (p) { if ((p === 'orrery.json' || p.indexOf('projects/') === 0 || p.indexOf('scan/') === 0) && st.files[p] !== shownStatic[p]) projects = true; });
    SEED.bad = r.bad; fill(T.tasks, r.tasks); fill(T.notes, r.notes); fill(SEED.schedule, r.schedule); fill(SEED.chains, L.chainsOf(r)); fill(SEED.tasks, r.tasks);
    remember();
    if (T.compileAll) T.compileAll();
    T.emit('dates'); T.emit('tasks'); if (T.renderNotes) T.renderNotes(); T.emit('notes');
    if (T.canopyRedraw) T.canopyRedraw();
    if (projects) reloadSoon();
  };
  // projects, groups and a scan shape the ring itself, which is laid out once; the page reads them again on a fresh start,
  // as soon as nothing is open that you could lose
  var shownStatic = {};
  function rememberStatic() { shownStatic = {}; if (st) Object.keys(st.files).forEach(function (p) { if (p === 'orrery.json' || p.indexOf('projects/') === 0 || p.indexOf('scan/') === 0) shownStatic[p] = st.files[p]; }); }
  function reloadSoon() {
    if (needReload) return; needReload = true;
    (function wait() {
      var a = document.activeElement, tag = a && (a.tagName || '').toLowerCase();
      if ((T.sheetOpen && T.sheetOpen()) || (T.settingsOpen && T.settingsOpen()) || (T.askOpen && T.askOpen()) || tag === 'input' || tag === 'textarea' || (T.focusRunning && T.focusRunning())) { setTimeout(wait, 1500); return; }
      save(true); location.reload();
    })();
  }
  WS.redraw = function () { save(true); mirrorNow().then(function () { location.reload(); }); };
  function mirrorNow() { return T.shell.native && st ? T.shell.call('mirrorWrite', { text: JSON.stringify(st) }).catch(function () {}) : Promise.resolve(); }

  // ---------------------------------------------------------------- beginning, adding, taking out
  function begin(files) { st = Y.fresh(); st.v = 1; st.made = new Date().toISOString(); st.extra = {}; Object.keys(files).forEach(function (p) { st.files[p] = files[p]; }); if (!st.files['orrery.json']) st.files['orrery.json'] = F.manifest(); T.store.del('tasks'); T.store.del('notes'); T.store.set('welcomeSeen', true); }
  WS.startEmpty = function (name) { begin({ 'orrery.json': F.manifest(name) }); WS.fresh(); };
  // a first look at your own workspace opens on the day, not on an empty sky
  WS.fresh = function () { T.store.set('view', 'today'); T.store.set('lean', 'in'); WS.redraw(); };
  // what this page shows now, as files: for a build made with your own data, or to keep going from a scan
  WS.fromPage = function (name) {
    var files = { 'orrery.json': F.setManifest(F.manifest(name), { clusters: T.G.clusters.map(function (c) { return { id: c[0], name: c[1] }; }), lanes: SEED.tracks.map(function (l) { return { id: l[0], name: l[1] }; }) }) };
    T.G.projects.forEach(function (p) { if (p.src !== 'scan') files[F.pathOf('project', p.id)] = F.toFile('project', { id: p.id, name: p.name, cluster: p.cluster, repo: p.repo, state: p.state, vis: p.vis, tech: p.tech, shared: p.shared, platforms: p.platforms, purpose: (SEED.ambitions || {})[p.id] }, null); });
    T.tasks.forEach(function (t) { files[F.pathOf('task', t.id)] = F.toFile('task', t, null); });
    T.notes.forEach(function (n) { files[F.pathOf('note', n.id)] = F.toFile('note', n, null); });
    SEED.schedule.forEach(function (s) { if (!s.of) files[F.pathOf('date', s.id)] = F.toFile('date', s, null); });
    var extra = {}; T.notes.forEach(function (n) { extra[n.id] = extraOf(n); });
    begin(files); st.extra = extra; WS.fresh();
  };
  WS.newId = function () { return F.newId(new Date(), function (id) { return !!(st && ['task', 'note', 'date'].some(function (k) { return st.files[F.pathOf(k, id)] !== undefined; })); }); };
  T.newId = function (prefix) { return st ? WS.newId() : prefix + '-' + Date.now() + Math.floor(Math.random() * 1000); };
  WS.upsert = function (kind, rec) {
    if (kind === 'project') {
      var p = F.pathOf('project', rec.id), t = F.toFile('project', rec, st.files[p] === undefined ? null : st.files[p]);
      Y.put(st, p, t); shown[p] = t; save(); WS.syncSoon(); return true;
    }
    var list = kind === 'task' ? T.tasks : kind === 'note' ? T.notes : SEED.schedule, i = list.map(function (x) { return x.id; }).indexOf(rec.id);
    if (i >= 0) { var o = list[i]; Object.keys(o).forEach(function (k) { if (!(k in rec)) delete o[k]; }); Object.assign(o, rec); } else list.push(rec);
    WS.capture(); refresh(kind); return i < 0;
  };
  function refresh(kind) { if (T.compileAll && kind === 'note') T.compileAll(); if (kind === 'note') { T.renderNotes(); T.emit('notes'); } T.emit('dates'); T.emit('tasks'); if (T.canopyRedraw) T.canopyRedraw(); }
  WS.remove = function (kind, id) {
    if (kind === 'project') { Y.put(st, F.pathOf('project', id), null); delete shown[F.pathOf('project', id)]; save(); WS.syncSoon(); return; }
    var list = kind === 'task' ? T.tasks : kind === 'note' ? T.notes : SEED.schedule, i = list.map(function (x) { return x.id; }).indexOf(id);
    if (i < 0) return; list.splice(i, 1);
    // nothing keeps waiting for what is gone
    T.tasks.concat(SEED.schedule).forEach(function (x) { if (x.by) { x.by = x.by.filter(function (b) { return b !== id; }); if (!x.by.length) delete x.by; } if (x.send) x.send.forEach(function (s) { if (s[1] === id) s[1] = ''; }); });
    WS.capture(); refresh(kind);
  };
  // a note of several paragraphs: the page shows it on one line, its file keeps it as written
  WS.noteBody = function (n, whole, flat) { var p = F.pathOf('note', n.id), next = F.write(st.files[p] || '', { id: n.id }, whole, 'note'); Y.put(st, p, next); shown[p] = next; n.text = flat; delete n.lines; };
  // content from a seed.json, for a workspace that already exists: what is not here yet is added
  WS.takeSeed = function (seed) {
    var n = 0; [['task', seed.tasks], ['note', seed.notes], ['date', seed.schedule]].forEach(function (x) { (x[1] || []).forEach(function (r) { if (!r || !r.id) return; var p = F.pathOf(x[0], r.id); if (st.files[p] === undefined) { Y.put(st, p, F.toFile(x[0], r, null)); n++; } }); });
    save(); return n;
  };
  WS.manifest = function () { return st ? F.readManifest(st.files['orrery.json'] || '') : null; };
  WS.setManifest = function (patch) { Y.put(st, 'orrery.json', F.setManifest(st.files['orrery.json'] || '', patch)); save(); WS.syncSoon(); };
  WS.clear = function () {
    st = null; shown = {}; token = null; localStorage.removeItem('tracker.ws'); T.store.del('userdata'); T.store.del('welcomeSeen'); T.store.del('tasks'); T.store.del('notes'); T.store.del('view'); T.store.del('lean');
    var gone = T.shell.native ? Promise.all([T.shell.call('secretRemove', { key: 'git' }), T.shell.call('mirrorWrite', { text: '' })]).catch(function () {}) : Promise.resolve();
    T.llm.drop('git'); return gone.then(function () { location.reload(); });
  };

  // ---------------------------------------------------------------- the token: the system's own keeping in an app; in a browser
  // this session, or encrypted under your passphrase, the same one the model keys use. Never in the workspace or an export.
  WS.hasToken = function () { return !!token; };
  WS.tokenWhere = function () { return T.shell.native ? { android: 'Android\u2019s keystore', ios: 'the iOS keychain', macos: 'the Mac\u2019s keychain', windows: 'Windows\u2019 credential manager', linux: 'your keyring', ubuntutouch: 'the app\u2019s own confined storage' }[T.shell.platform] || 'the system\u2019s keystore' : T.llm.sessionOnly('git') ? 'memory, until this page closes' : T.llm.hasKey('git') ? 'this browser, encrypted under your passphrase' : 'nowhere yet'; };
  WS.setToken = function (t) {
    token = String(t || '').trim() || null;
    if (T.shell.native) return (token ? T.shell.call('secretSet', { key: 'git', value: token }) : T.shell.call('secretRemove', { key: 'git' })).then(function () { T.emit('sync'); return true; }, function (e) { T.toast('The system would not keep the token (' + (e && e.message || 'refused') + '). It works until you close the app.'); return false; });
    if (!token) { T.llm.drop('git'); return Promise.resolve(true); }
    return T.llm.keep('git', token).then(function () { return true; });
  };
  function readToken() { if (T.shell.native) return T.shell.call('secretGet', { key: 'git' }).then(function (r) { token = r && r.value || null; }, function () { token = null; }); token = T.llm.recall('git'); return Promise.resolve(); }

  // ---------------------------------------------------------------- the repository
  function host(cfg, tok) { return H.create(cfg || st.remote, tok || token, T.shell.net()); }
  WS.remote = function () { return st && st.remote || null; };
  // look before joining: is it there, may we write, who else can read it, and is a workspace already in it
  WS.look = function (cfg, tok) { var h = host(cfg, tok); return h.info().then(function (i) { cfg.branch = i.branch; return h.list().then(function (l) { i.workspace = !!l.files['orrery.json']; i.files = Object.keys(l.files).length; return i; }); }); };
  // join it. With a workspace on this device and one there, the two are brought together; nothing is thrown away.
  WS.join = function (cfg, tok) { if (!st) begin({}); st.remote = { host: cfg.host, api: cfg.api, web: cfg.web, owner: cfg.owner, repo: cfg.repo, branch: cfg.branch }; st.base = {}; st.conflicts = {}; st.held = {}; st.last = Y.fresh().last; save(); return WS.setToken(tok).then(function () { return WS.sync(); }); };
  // a workspace that lives there, on a device that has none: its files as they are, and no manifest of ours in the way
  WS.open = function (cfg, tok) { begin({}); delete st.files['orrery.json']; return WS.join(cfg, tok); };
  WS.leave = function () { if (!st) return Promise.resolve(); delete st.remote; st.base = {}; st.conflicts = {}; st.held = {}; st.last = Y.fresh().last; save(); return WS.setToken(null); };

  WS.busy = function () { return !!busy; };
  WS.sync = function (opts) {
    if (!st || !st.remote || !token) return Promise.resolve(null);
    if (busy) { again = true; return busy; }
    clearTimeout(soon); soon = 0;
    var mine = st;
    busy = Y.round(st, host(), opts || {}).then(function (r) { return { ok: true, r: r, changed: r.changed }; }, function (e) { return { ok: false, e: e, changed: e.changed || [] }; }).then(function (o) {
      busy = null; if (st !== mine) return o;
      if (o.changed.length) WS.apply(); save();
      if (o.e && o.e.code === 'limit') soon = setTimeout(WS.sync, Math.min(36e5, Math.max(5000, o.e.until - Date.now())));
      else if (again || (o.ok && Y.waiting(st).length)) { again = false; WS.syncSoon(); }
      again = false; return o;
    });
    T.emit('sync');
    return busy;
  };
  // changes made within a few seconds of each other go together
  WS.syncSoon = function (ms) { if (!st || !st.remote || !token || (st.last.until || 0) > Date.now()) return; clearTimeout(soon); soon = setTimeout(WS.sync, ms || 4000); };
  WS.status = function () {
    if (!st) return { short: 'Sample', long: 'Invented data, to look around in.', tone: 'local' };
    if (full) return { short: 'Not kept', long: 'This device\u2019s storage is full or blocked. Export your workspace before you close Orrery.', tone: 'ask' };
    return Y.describe(st, !!st.remote, !!token, navigator.onLine !== false, !!busy);
  };
  WS.waiting = function () { return st ? Y.waiting(st).length : 0; };
  WS.settle = function (p, picks) { if (Y.settle(st, p, picks)) { WS.apply(); save(); WS.syncSoon(500); } };
  WS.askLoad = function () { return st ? { conflicts: st.conflicts, held: st.held, bad: SEED.bad || {} } : { conflicts: {}, held: {}, bad: {} }; };

  // ---------------------------------------------------------------- everything, in one file you can open without Orrery
  // The workspace's own folders, and beside them what never leaves this device by itself. No token and no key.
  var SECRET = /^(ws|keyvault|userdata)$/;
  WS.exportAll = function () {
    var files = [], local = {}, i, k;
    if (st) Object.keys(st.files).sort().forEach(function (p) { files.push({ name: p, text: st.files[p] }); });
    else { var B = {}; T.tasks.forEach(function (t) { B[F.pathOf('task', t.id)] = F.toFile('task', t, null); }); T.notes.forEach(function (n) { B[F.pathOf('note', n.id)] = F.toFile('note', n, null); }); SEED.schedule.forEach(function (s) { if (!s.of) B[F.pathOf('date', s.id)] = F.toFile('date', s, null); }); Object.keys(B).sort().forEach(function (p) { files.push({ name: p, text: B[p] }); }); }
    for (i = 0; i < localStorage.length; i++) { k = localStorage.key(i); if (k.indexOf('tracker.') !== 0 || SECRET.test(k.slice(8))) continue; try { local[k.slice(8)] = JSON.parse(localStorage.getItem(k)); } catch (e) { /* not ours */ } }
    if (st) local['notes-context'] = st.extra;
    files.push({ name: 'local/device.json', text: JSON.stringify({ orrery: 'device/1', at: new Date().toISOString(), what: 'What this device keeps to itself: check-ins, sessions, the body map, the day\u2019s measures and your settings. No token and no key is in here.', data: local }, null, 1) });
    files.push({ name: 'READ ME.txt', text: 'Your Orrery workspace, exported ' + new Date().toString() + '.\n\ntasks, notes, dates and projects are Markdown files with a few lines of front matter; any editor opens them.\nlocal/device.json is what stays on the device: check-ins, sessions and settings.\nOrrery reads this file back: Settings, Workspace, Open an export.\n' });
    return window.ORRERY_ZIP.zip(files);
  };
  // read an export (or a zip of a workspace folder) back in. With a workspace here already the two are brought together.
  WS.importZip = function (bytes) {
    return window.ORRERY_ZIP.unzip(bytes).then(function (list) {
      var files = {}, local = null, n = 0, root = null;
      list.forEach(function (f) { var m = /^(.*?)orrery\.json$/.exec(f.name); if (m && (root === null || m[1].length < root.length)) root = m[1]; });
      if (root === null) { list.forEach(function (f) { var m = /^(.*?)(tasks|notes|dates|projects)\/[^\/]+\.md$/.exec(f.name); if (m && root === null) root = m[1]; }); }
      if (root === null) throw new Error('No workspace in that file. It should hold an orrery.json, or folders named tasks, notes and dates.');
      list.forEach(function (f) { if (f.name.indexOf(root) !== 0) return; var p = f.name.slice(root.length); if (F.managed(p)) { files[p] = f.text; n++; } if (p === 'local/device.json') try { local = JSON.parse(f.text); } catch (e) { /* the rest still stands */ } });
      var had = !!st; if (!had) { begin(files); }
      else Object.keys(files).forEach(function (p) {
        var cur = st.files[p]; if (cur === files[p] || p === 'orrery.json') return;
        if (cur === undefined) { Y.put(st, p, files[p]); return; }
        if (/^ledger\//.test(p)) { Y.put(st, p, F.union(cur, files[p])); return; }
        var m = F.merge(null, cur, files[p]); if (m.conflicts.length) st.conflicts[p] = { kind: 'fields', fields: m.conflicts, at: Date.now() }; Y.put(st, p, m.text);
      });
      if (local && local.data && typeof local.data === 'object') Object.keys(local.data).forEach(function (k) {
        if (SECRET.test(k) || k === 'tasks' || k === 'notes') return;
        if (k === 'notes-context') { Object.keys(local.data[k] || {}).forEach(function (id) { if (!st.extra[id]) st.extra[id] = local.data[k][id]; }); return; }
        if (!had || T.store.get(k, null) == null) T.store.set(k, local.data[k]);
      });
      save(); WS.syncSoon(); return n;
    });
  };

  // ---------------------------------------------------------------- timing
  remember(); rememberStatic();
  WS.init = function () {
    if (T.shell.native && !st && !T.store.get('welcomeSeen', false)) T.shell.call('mirrorRead').then(function (r) {   // the web view's storage was cleared: the app's own copy brings it back
      if (!r || !r.text) return; var j = null; try { j = JSON.parse(r.text); } catch (e) { return; }
      if (j && j.files) { try { localStorage.setItem('tracker.ws', JSON.stringify(j)); T.store.set('welcomeSeen', true); location.reload(); } catch (e) { /* say nothing false: the start sheet shows */ } }
    }, function () {});
    if (!st) return;
    readToken().then(function () { T.emit('sync'); WS.syncSoon(1200); });
    T.on('llm', function () { if (T.shell.native) return; var had = token; token = T.llm.recall('git'); if (token && !had) WS.syncSoon(300); T.emit('sync'); });
    setInterval(function () { WS.syncSoon(10); }, 5 * 60 * 1000);
    window.addEventListener('online', function () { T.emit('sync'); WS.syncSoon(800); });
    window.addEventListener('offline', function () { T.emit('sync'); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { if (mirrorT) mirror(); if (st && Y.waiting(st).length) WS.syncSoon(50); return; }
      if (st && st.remote && Date.now() - new Date(st.last.ok || 0).getTime() > 60000) WS.syncSoon(400);
    });
    window.addEventListener('pagehide', function () { if (mirrorT) mirror(); });
    // another window of Orrery on this device changed it
    window.addEventListener('storage', function (ev) { if (ev.key !== 'tracker.ws' || !ev.newValue || busy) return; try { st = JSON.parse(ev.newValue); WS.apply(); T.emit('sync'); } catch (e) { /* ours stands */ } });
  };
})();
