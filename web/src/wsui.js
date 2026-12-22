/* The workspace's own screens: the first one a new person sees, the forms for a task, a note, a date and a project,
   connecting a repository, settling a conflict, the rows under Settings, and the one word at the top that says whether
   everything is kept. Plain forms on the same black, no steps to click through. */
(function () {
  'use strict';
  var T = window.T, S = T.S, el = T.el, F = window.ORRERY_FILES, H = window.ORRERY_HOST, SEED = T.SEED, WS = T.ws, BUILD = window.ORRERY_BUILD || {};
  var sampleOn = function () { return !WS.on() && BUILD.sample && !T.userDataActive(); };

  // ---------------------------------------------------------------- the pieces of a form
  function btn(label, fn, cls) { return el('button', { class: 'ws-btn' + (cls ? ' ' + cls : ''), type: 'button', on: { click: fn } }, label); }
  function label(text, node, hint) { return el('label', { class: 'ws-l' }, el('span', null, text), node, hint ? el('span', { class: 'ws-h' }, hint) : null); }
  function field(text, node, hint) { return el('div', { class: 'ws-l', role: 'group', 'aria-label': text }, el('span', null, text), node, hint ? el('span', { class: 'ws-h' }, hint) : null); }
  function input(v, ph, type) { return el('input', { type: type || 'text', class: 'ws-text', value: v == null ? '' : v, placeholder: ph || '', autocomplete: 'off' }); }
  function area(v, ph, rows) { var a = el('textarea', { class: 'ws-text', rows: String(rows || 2), placeholder: ph || '' }); a.value = v || ''; function grow() { a.style.height = 'auto'; a.style.height = Math.max(a.scrollHeight, 30) + 'px'; } a.addEventListener('input', grow); setTimeout(grow, 0); return a; }
  function select(opts, v) { var s = el('select', { class: 'ws-text ws-sel' }); opts.forEach(function (o) { s.appendChild(el('option', { value: o[0] }, o[1])); }); s.value = v == null ? '' : v; if (s.selectedIndex < 0) s.selectedIndex = 0; return s; }
  // a row of choices, one or several
  function chips(opts, v, many) {
    var w = el('div', { class: 'ws-chips' }), cur = many ? (v || []).slice() : v;
    function on(o) { return many ? cur.indexOf(o) >= 0 : cur === o; }
    opts.forEach(function (o) {
      var b = el('button', { type: 'button', class: 'ws-chip' + (on(o[0]) ? ' on' : ''), 'aria-pressed': String(on(o[0])), on: { click: function () {
        if (many) { if (on(o[0])) cur = cur.filter(function (x) { return x !== o[0]; }); else cur.push(o[0]); } else cur = o[0];
        T.$$('.ws-chip', w).forEach(function (x, i) { x.classList.toggle('on', on(opts[i][0])); x.setAttribute('aria-pressed', String(on(opts[i][0]))); });
        if (w.onpick) w.onpick(cur);
      } } }, o[1]);
      w.appendChild(b);
    });
    Object.defineProperty(w, 'value', { get: function () { return cur; } });
    return w;
  }
  function msg() { return el('p', { class: 'ws-msg', role: 'status' }); }
  // a second press does it; the first says so
  function twice(text, sure, fn) { var armed = 0, b = btn(text, function () { if (Date.now() - armed < 4000) { fn(); return; } armed = Date.now(); b.textContent = sure; setTimeout(function () { if (b.isConnected) { b.textContent = text; armed = 0; } }, 4000); }, 'ws-warn'); return b; }
  function projectPick(v) {
    var ps = T.G.projects.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (p) { return [p.id, p.name]; });
    if (v && !T.P.has(v)) ps.unshift([v, v]);
    var s = select([['', 'No project']].concat(ps, [['+', 'A new project\u2026']]), v || ''), name = input('', 'Its name'), w = el('div', { class: 'ws-two' }, s, name);
    name.hidden = true; name.setAttribute('aria-label', 'The new project\u2019s name');
    s.addEventListener('change', function () { name.hidden = s.value !== '+'; if (!name.hidden) name.focus(); });
    // gives the project's id, making the project when it is a new one
    w.take = function () { if (s.value !== '+') return { id: s.value }; var n = name.value.trim(); if (!n) return { id: '' }; var id = freshSlug(n); WS.upsert('project', { id: id, name: n, state: 'active', vis: 'private' }); return { id: id, made: true }; };
    return w;
  }
  function freshSlug(n) { var b = F.slug(n), id = b, i = 2; while (T.P.has(id) || WS.state().files[F.pathOf('project', id)] !== undefined) id = b + '-' + (i++); return id; }
  // what it waits for: tasks chosen one at a time from those still open
  function waits(by, self) {
    var cur = (by || []).slice(), w = el('div', { class: 'ws-waits' });
    function paint() {
      T.clear(w);
      cur.forEach(function (id) { var n = T.node(id); w.appendChild(el('button', { type: 'button', class: 'ws-chip on', title: 'Stop waiting for this', 'aria-label': 'Stop waiting for ' + (n ? n.title : id), on: { click: function () { cur = cur.filter(function (x) { return x !== id; }); paint(); } } }, (n ? n.title : id) + ' \u00d7')); });
      // never offer something that already waits for this one
      var open = T.tasks.filter(function (t) { return t.status !== 'done' && t.id !== self && cur.indexOf(t.id) < 0 && (!self || T.upstream(t.id).indexOf(self) < 0); });
      if (!open.length) { if (!cur.length) w.appendChild(el('span', { class: 'ws-h' }, 'Nothing else is open to wait for.')); return; }
      var s = select([['', 'Add a task\u2026']].concat(open.map(function (t) { return [t.id, t.title]; })), ''); s.setAttribute('aria-label', 'Add a task this waits for'); s.addEventListener('change', function () { if (s.value) { cur.push(s.value); paint(); } }); w.appendChild(s);
    }
    paint(); Object.defineProperty(w, 'value', { get: function () { return cur; } }); return w;
  }
  function localInput(at) { var d = new Date(at); return isNaN(d) ? '' : F.day(d) + 'T' + T.pad(d.getHours()) + ':' + T.pad(d.getMinutes()); }
  function copy(r) { return JSON.parse(JSON.stringify(r)); }

  // ---------------------------------------------------------------- add or change something
  T.edit = function (kind, rec, start) {
    if (!WS.on()) { needOwn(kind); return; }
    ({ task: editTask, note: editNote, date: editDate, project: editProject })[kind](rec, start || {});
  };
  function sheet(title, kids, save, remove) {
    var m = msg(), form = el('form', { class: 'ws-form', on: { submit: function (ev) { ev.preventDefault(); go(); } } });
    function go() { var err = save(); if (typeof err === 'string') { m.textContent = err; return; } T.closeDialog(); if (err && err.redraw) { T.toast('Kept. Drawing it.'); setTimeout(WS.redraw, 250); } }
    kids.forEach(function (k) { if (k) form.appendChild(k); });
    form.appendChild(m);
    form.appendChild(el('div', { class: 'ws-row' }, el('button', { class: 'ws-btn ws-main', type: 'submit' }, 'Keep'), btn('Cancel', T.closeDialog), remove ? twice('Delete', 'Press again to delete', function () { T.closeDialog(); remove(); }) : null));
    form.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); go(); } });
    var wrote = false, said = 0;
    ['input', 'change'].forEach(function (e) { form.addEventListener(e, function () { wrote = true; }); });
    T.dialog(title, [el('h2', null, title), form]).unkept = function () { if (!wrote || Date.now() - said < 5000) return false; said = Date.now(); return true; };
    var first = form.querySelector('textarea,input'); if (first) first.focus();
  }
  function lensProject() { var e = S.lens && T.E.get(S.lens); return e && e.band === 'p' ? e.p.id : ''; }
  function editTask(t, start) {
    var isNew = !t, r = t ? copy(t) : { id: WS.newId(), kind: start.kind || 'task', title: start.title || '', p: start.p || lensProject(), lane: (SEED.tracks[0] || ['build'])[0], status: start.status || 'ready', agent: 'you', owner: 'you', real: true };
    var title = area(r.title, 'What has to happen', 1), note = area(r.note, 'Anything worth knowing. Markdown is fine.', 2), project = projectPick(r.p), st = chips(T.STATUS.map(function (s) { return [s[0], s[1]]; }), r.status);
    var gate = chips([['task', 'Work'], ['gate', 'A decision or a check only you can clear']], r.kind), lane = select(SEED.tracks.concat(SEED.tracks.some(function (l) { return l[0] === r.lane; }) ? [] : [[r.lane, r.lane]]), r.lane);
    var due = input(r.due ? F.day(F.when(r.due)) : '', '', 'date'), who = input(r.owner === 'you' ? '' : r.owner, 'you'), by = waits(r.by, isNew ? null : r.id);
    sheet(isNew ? 'A new task' : 'Task', [label('Task', title), label('Details', note), field('Where it stands', st), field('Project', project), el('div', { class: 'ws-cols' }, label('Due', due), label('Kind of work', lane), label('Who has it', who)), field('What it is', gate), field('Waits for', by)], function () {
      if (!title.value.trim()) return 'Give it a few words first.';
      r.title = title.value.trim().replace(/\s*\n\s*/g, ' '); setOr(r, 'note', note.value.trim()); r.lane = lane.value; r.kind = gate.value; r.owner = r.agent = who.value.trim() || 'you';
      var was = t && t.due ? F.day(F.when(t.due)) : ''; if (due.value !== was) setOr(r, 'due', due.value);
      setOr(r, 'by', by.value.length ? by.value : null);
      if (r.status !== st.value) { r.status = st.value; if (r.status === 'done') { r.at = new Date().toISOString(); if (T.logDone && t) T.logDone(t.id); } else delete r.at; }
      var p = project.take(); r.p = p.id; var newWho = r.agent !== 'you' && !T.E.has('a:' + r.agent);
      WS.upsert('task', r); if (!p.made && !newWho) T.toast(isNew ? 'Added to ' + T.STATUS.filter(function (s) { return s[0] === r.status; })[0][1] + '.' : 'Kept.');
      return { redraw: p.made || newWho };
    }, isNew ? null : function () { WS.remove('task', r.id); T.toast('Task deleted.'); });
  }
  function setOr(o, k, v) { if (v === '' || v == null) delete o[k]; else o[k] = v; }
  function editDate(d, start) {
    var isNew = !d, soon = new Date(Date.now() + 7 * 864e5); soon.setHours(18, 0, 0, 0);
    var r = d ? copy(d) : { id: WS.newId(), title: start.title || '', at: F.stamp(soon), lane: 'release', hard: false, committed: false, ladder: [7, 1], p: start.p || lensProject(), real: true };
    var title = area(r.title, 'What is on that day', 1), at = input(localInput(r.at), '', 'datetime-local'), hard = chips([['0', 'My target'], ['1', 'A fixed date']], r.hard ? '1' : '0'), lane = chips(F.DATE_LANES.map(function (l) { return [l, l.charAt(0).toUpperCase() + l.slice(1)]; }), r.lane);
    var project = projectPick(r.p), where = input(r.where, 'A place, or a link'), ladder = input((r.ladder || []).join(', '), '14, 7, 3, 1'), by = waits((r.by || []).filter(function (b) { return !(r.send || []).some(function (x) { return x[1] === b; }); }), null), note = area(r.note, '', 1);
    sheet(isNew ? 'A new date' : 'Date', [label('Date', title), label('When', at), field('How firm', hard), field('Project', project), field('Shown under', lane), el('div', { class: 'ws-cols' }, label('Where', where), label('Remind, days before', ladder)), field('Waits for', by), label('Details', note)], function () {
      if (!title.value.trim()) return 'Give it a few words first.';
      var w = new Date(at.value); if (!at.value || isNaN(w)) return 'Choose a day and a time.';
      r.title = title.value.trim().replace(/\s*\n\s*/g, ' '); if (localInput(r.at) !== at.value) r.at = F.stamp(w);
      r.hard = hard.value === '1'; r.committed = r.hard; r.lane = lane.value; setOr(r, 'where', where.value.trim()); setOr(r, 'note', note.value.trim());
      r.ladder = ladder.value.split(/[^\d]+/).map(Number).filter(function (n, i, a) { return n > 0 && n < 1000 && a.indexOf(n) === i; }).sort(function (a, b) { return b - a; });
      var all = by.value.concat((r.send || []).map(function (x) { return x[1]; }).filter(Boolean)); setOr(r, 'by', all.length ? all : null);
      var p = project.take(); r.p = p.id; WS.upsert('date', r); if (!p.made) T.toast(isNew ? 'Added. ' + T.leftShort(r.at).replace(/^in /, 'In ') + '.' : 'Kept.'); return { redraw: p.made };
    }, isNew ? null : function () { WS.remove('date', r.id); T.toast('Date deleted.'); });
  }
  function editNote(n, start) {
    var isNew = !n, p0 = n ? F.pathOf('note', n.id) : null, whole = n ? F.parse(WS.state().files[p0] || '').body.trim() : '', long = /\n/.test(whole), r = n || null;
    var text = area(isNew ? start.text || '' : long ? whole : n.text, 'A thought', 3), tag = input(isNew ? '' : n.tag === 'idea' ? '' : n.tag, 'idea'), tie = projectPick(isNew ? start.p || lensProject() : n.att), pin = chips([['0', 'With the others'], ['1', 'Pinned']], n && n.pin ? '1' : '0');
    sheet(isNew ? 'A new note' : 'Note', [label('Note', text), label('Tag', tag), field('Beside a project', tie), field('Place', pin)], function () {
      var v = text.value.trim(); if (!v) return 'Write something first.';
      var p = tie.take(), quiet = T.toast; 
      if (isNew) { T.toast = function () {}; try { r = T.addNote(v.replace(/\s*\n\s*/g, ' ') || v, null, true); } finally { T.toast = quiet; } }
      r.tag = tag.value.trim().replace(/^#/, '').toLowerCase().replace(/\s+/g, '-') || (isNew ? r.tag : 'idea'); if (p.id) { r.att = p.id; if (r.lift == null) r.lift = 0; } else if (r.att) { if (T.noteFree) T.noteFree(r); delete r.att; }
      if (pin.value === '1') r.pin = true; else delete r.pin;
      var flat = v.replace(/\s*\n\s*/g, ' ');
      if (long || /\n/.test(v)) WS.noteBody(r, v, flat); else r.text = flat;
      if (T.compileNote) T.compileNote(r, isNew); T.saveNotes(); if (!p.made) T.toast('Kept.'); return { redraw: p.made };
    }, isNew ? null : function () { WS.remove('note', n.id); T.toast('Note deleted.'); });
  }
  function editProject(p, start) {
    var isNew = !p, r = p ? { id: p.id, name: p.name, cluster: p.cluster, repo: p.src === 'scan' ? '' : p.repo, state: p.state || 'active', vis: p.vis || 'private', tech: p.src === 'scan' ? [] : p.tech, shared: p.src === 'scan' ? [] : p.shared, platforms: (p.platforms || []).slice(), purpose: (SEED.ambitions || {})[p.id] || '' } : { name: start.name || '', state: 'active', vis: 'private', platforms: [], cluster: '' };
    var name = input(r.name, 'What you call it'), why = area(r.purpose, 'What it is for, in a sentence or two. It is what you read when you have been away.', 2), groups = T.G.clusters.map(function (c) { return [c[0], c[1]]; });
    var group = select([['', 'No group']].concat(groups.filter(function (g) { return g[0] !== 'mine'; }), [['+', 'A new group\u2026']]), r.cluster === 'mine' ? '' : r.cluster), gname = input('', 'Its name'); gname.hidden = true; gname.setAttribute('aria-label', 'The new group\u2019s name'); group.addEventListener('change', function () { gname.hidden = group.value !== '+'; if (!gname.hidden) gname.focus(); });
    var state = chips([['active', 'Active'], ['paused', 'Paused'], ['stalled', 'Stalled'], ['shipped', 'Shipped']], r.state), runs = chips(T.PLATFORMS.map(function (f) { return [f.id, f.name]; }), r.platforms, true), repo = input(r.repo, 'its-repository'), vis = chips([['private', 'Private'], ['public', 'Public']], r.vis);
    sheet(isNew ? 'A new project' : r.name, [label('Name', name), label('Purpose', why), field('How it is', state), field('Group', el('div', { class: 'ws-two' }, group, gname)), field('Where it runs', runs, 'Releases then shows what each of these asks for.'), p && p.src === 'scan' ? null : label('Repository, if it has one', repo), field('Seen by', vis)], function () {
      if (!name.value.trim()) return 'Give it a name first.';
      if (isNew) r.id = freshSlug(name.value); r.name = name.value.trim(); r.purpose = why.value.trim(); r.state = state.value; r.vis = vis.value; r.platforms = runs.value; if (!(p && p.src === 'scan')) r.repo = repo.value.trim();
      if (group.value === '+' && gname.value.trim()) { var man = WS.manifest(), gid = F.slug(gname.value), cl = man.clusters.map(function (c) { return { id: c[0], name: c[1] }; }); if (!cl.some(function (c) { return c.id === gid; })) { cl.push({ id: gid, name: gname.value.trim() }); WS.setManifest({ clusters: cl }); } r.cluster = gid; }
      else r.cluster = group.value === '+' ? '' : group.value;
      var over = T.store.get('platforms', {}) || {}; if (over[r.id]) { delete over[r.id]; T.store.set('platforms', over); }
      WS.upsert('project', r); return { redraw: true };
    }, isNew || !WS.state().files[F.pathOf('project', r.id)] ? null : function () { WS.remove('project', r.id); T.toast('Project deleted. Its tasks and dates stay.'); setTimeout(WS.redraw, 400); });
  }
  T.openProjects = function () {
    if (!WS.on()) { needOwn('project'); return; }
    var list = el('div', { class: 'ws-list' });
    T.G.projects.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).forEach(function (p) { list.appendChild(el('button', { type: 'button', class: 'ws-item', on: { click: function () { editProject(p, {}); } } }, el('b', null, p.name), el('span', null, [p.state, T.clusterName[p.cluster] === 'Projects' ? '' : T.clusterName[p.cluster], T.plural(T.openIn(p.id), 'open task')].filter(Boolean).join(', ')))); });
    if (!T.G.projects.length) list.appendChild(el('p', null, 'None yet. A project gathers its tasks, notes and dates, and has a place on the ring.'));
    T.dialog('Projects', [el('h2', null, 'Projects'), list, el('div', { class: 'ws-row' }, btn('A new project', function () { editProject(null, {}); }, 'ws-main'), btn('Done', T.closeDialog))]);
  };

  // ---------------------------------------------------------------- the first screen
  function choice(title, sub, fn, main) { return el('button', { type: 'button', class: 'ws-choice' + (main ? ' first' : ''), on: { click: fn } }, el('b', null, title), el('span', null, sub)); }
  T.openStart = function () {
    var m = msg(), own = WS.on();
    T.dialog('Orrery', [
      el('h2', null, 'Everything you have in hand, in one view'),
      el('p', null, 'Tasks, notes and dates, around the projects they belong to. They are files on this device. There is no account, and nothing leaves unless you connect a repository of your own.'),
      el('div', { class: 'ws-choices' },
        own ? null : choice('Start empty', 'A workspace of your own, on this device', function () { WS.startEmpty(); }, true),
        choice('Connect a repository', 'Open a workspace you keep in git, or start one there', function () { T.openConnect(); }),
        choice('Open an export', 'A file you saved from Orrery before', function () { pickZip(m); }),
        own ? null : choice('Look around first', 'A sample, with every name invented. Start your own when you like', function () { T.store.set('welcomeSeen', true); T.closeDialog(); })),
      m
    ], function () { if (!WS.on()) T.store.set('welcomeSeen', true); });
  };
  function pickZip(m) {
    var f = el('input', { type: 'file', accept: '.zip,application/zip', class: 'sr' }); document.body.appendChild(f);
    f.addEventListener('change', function () { var x = f.files[0]; f.remove(); if (!x) return; if (m) m.textContent = 'Reading\u2026'; x.arrayBuffer().then(function (b) { return WS.importZip(new Uint8Array(b)); }).then(function (n) { T.toast(T.plural(n, 'file') + ' brought in.'); setTimeout(WS.fresh, 500); }).catch(function (e) { (m ? function (t) { m.textContent = t; } : T.toast)(e && e.message || 'That file could not be read.'); }); });
    f.click();
  }
  T.openExport = function () { pickZip(null); };
  T.exportEverything = function () { try { return T.saveFile('orrery-' + F.day() + '.zip', WS.exportAll(), 'application/zip'); } catch (e) { T.toast('The export could not be made: ' + (e && e.message || e)); return Promise.resolve(false); } };
  // someone reaches for a form while looking at the sample, or at a page built with its own data
  function needOwn(kind) {
    var word = { task: 'tasks', note: 'notes', date: 'dates', project: 'projects' }[kind] || 'things';
    if (sampleOn()) T.dialog('This is the sample', [el('h2', null, 'This is the sample'), el('p', null, 'Everything here is invented, so there is nowhere to keep your own ' + word + ' yet. A workspace of your own starts empty and stays on this device.'), el('div', { class: 'ws-row' }, btn('Start my own', function () { WS.startEmpty(); }, 'ws-main'), btn('Connect a repository', T.openConnect), btn('Keep looking', T.closeDialog))]);
    else T.dialog('Make this a workspace', [el('h2', null, 'Make this your workspace'), el('p', null, 'This page was made with your data built in. To add and change ' + word + ' here, keep them as files on this device: what you see now becomes the start of it. The page\u2019s own data is not touched.'), el('div', { class: 'ws-row' }, btn('Keep it as my workspace', function () { WS.fromPage(); }, 'ws-main'), btn('Not now', T.closeDialog))]);
  }

  // ---------------------------------------------------------------- a repository
  T.openConnect = function () {
    var r = WS.remote(), m = msg(), addr = input(r ? (r.host === 'github' ? '' : r.web + '/') + r.owner + '/' + r.repo : '', 'your-name/workspace'), tok = el('input', { type: 'password', class: 'ws-text', autocomplete: 'off', spellcheck: 'false', placeholder: 'Paste it here' });
    var pass = el('input', { type: 'password', class: 'ws-text', autocomplete: 'off', placeholder: T.llm.kept() ? 'The one you set before' : 'Six characters or more' }), app = T.shell.native, busy = false, go = btn('Look at it', step, 'ws-main'), row = el('div', { class: 'ws-row' }, go, btn('Cancel', T.closeDialog)), kind = el('div');
    function help() {
      T.clear(kind); var c = H.parseRepo(addr.value), gh = !addr.value.trim() || c.host === 'github';
      kind.appendChild(gh ? el('p', { class: 'ws-h' }, 'On GitHub, ', link('https://github.com/settings/personal-access-tokens/new', 'make a fine-grained token'), ' for this one repository, with Contents set to read and write. Nothing else is needed.')
        : el('p', { class: 'ws-h' }, 'On Gitea or Forgejo, make a token under Settings, Applications, with read and write for repositories.' + (app ? '' : ' The server has to allow requests from other pages (CORS).')));
    }
    addr.addEventListener('input', help); help();
    function say(t) { m.textContent = t; }
    function step() {
      if (busy) return; var cfg = H.parseRepo(addr.value); if (cfg.err) { say(cfg.err); return; } var t = tok.value.trim(); if (!t) { say('Paste a token first. It is what lets Orrery read and write that one repository.'); return; }
      busy = true; say('Looking at ' + cfg.owner + '/' + cfg.repo + '\u2026');
      unlock().then(function (ok) { if (!ok) throw new Error('That passphrase does not open what is kept here. Leave it empty to hold the token until you close this page.'); return WS.look(cfg, t); }).then(function (i) { busy = false; ask(cfg, t, i); }, function (e) { busy = false; say(e && e.message || 'That did not work.'); });
    }
    function unlock() { if (app || !pass.value) return Promise.resolve(true); return T.llm.unlock(pass.value); }
    function ask(cfg, t, i) {
      var have = WS.on() ? Object.keys(WS.state().files).filter(F.kindOf).length : 0, facts = el('ul', { class: 'ws-facts' });
      function fact(x, warn) { facts.appendChild(el('li', { class: warn ? 'warn' : null }, x)); }
      if (!i.write) { say('That token can read ' + i.name + ' but not write to it. Make one with Contents set to read and write.'); return; }
      if (i.archived) { say(i.name + ' is archived, so nothing can be written to it.'); return; }
      fact(i.workspace ? 'There is a workspace in it already.' : i.files ? 'It holds ' + T.plural(i.files, 'file') + ' and no workspace. Orrery adds its own folders and leaves the rest alone.' : 'It is empty.');
      if (have) fact(T.plural(have, 'thing') + ' on this device ' + (i.workspace ? 'will be brought together with it. Nothing is overwritten; where the two disagree you choose.' : 'will be written to it.'));
      if (i.open) fact('Anyone can read this repository. Your tasks, notes and dates would be public.', true);
      fact('Check-ins, sessions, the body map and the day\u2019s measures stay on this device.');
      T.dialog(i.name, [el('h2', null, i.name), facts, m, el('div', { class: 'ws-row' }, btn(i.open ? 'Use it anyway' : i.workspace && !have ? 'Open it' : 'Connect', function (ev) {
        if (busy) return; busy = true; ev.currentTarget.disabled = true; say('Reading and writing\u2026');
        (!WS.on() && i.workspace ? WS.open(cfg, t) : WS.join(cfg, t)).then(function (o) { busy = false; if (o && o.ok) { T.toast('Connected to ' + i.name + '.'); WS.fresh(); } else { say((o && o.e && o.e.message || 'It did not finish.') + ' What is on this device is safe; it tries again by itself.'); } });
      }, 'ws-main'), btn('Back', T.openConnect))]);
      say('');
    }
    T.dialog('Connect a repository', [
      el('h2', null, r ? 'Your repository' : 'Connect a repository'),
      el('p', null, 'Your workspace, as Markdown files in a git repository you own. It is the copy that every device meets in, and its history is your undo. A private repository made for this is best.'),
      el('div', { class: 'ws-form' }, label('Repository', addr, 'owner/name on GitHub, or the whole address on a Gitea or Forgejo server'), label('Token', tok), kind,
        app ? el('p', { class: 'ws-h' }, 'The token is kept in ' + WS.tokenWhere() + ', and sent only to that server.') : label('Passphrase, if it should stay', pass, 'With one, the token is kept in this browser, encrypted; you type the passphrase after a restart. Without one it is gone when this page closes.')),
      m, row]);
  };
  function link(u, t) { return el('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, t); }
  // after a restart in a browser: the passphrase, or the token again
  T.openUnlock = function () {
    var m = msg(), p = el('input', { type: 'password', class: 'ws-text', autocomplete: 'off', placeholder: T.llm.kept() ? 'Your passphrase' : 'The token' }), kept = T.llm.kept() && T.llm.hasKey('git') && !T.shell.native;
    if (!kept) p.placeholder = 'Paste the token again';
    function go(ev) { ev.preventDefault(); if (!p.value) return; (kept ? T.llm.unlock(p.value) : WS.setToken(p.value)).then(function (ok) { if (!ok && kept) { m.textContent = 'That passphrase does not open it.'; return; } T.closeDialog(); WS.sync(); }); }
    T.dialog('Sync again', [el('h2', null, 'Sync again'), el('p', null, kept ? 'The token is kept here encrypted. Your passphrase opens it for this session.' : 'The token was only held while the page was open.'), el('form', { class: 'ws-form', on: { submit: go } }, label(kept ? 'Passphrase' : 'Token', p), m, el('div', { class: 'ws-row' }, el('button', { type: 'submit', class: 'ws-btn ws-main' }, 'Go on'), btn('A different token', T.openConnect), btn('Not now', T.closeDialog)))]);
    p.focus();
  };

  // ---------------------------------------------------------------- two versions, side by side
  var WORD = { status: 'Where it stands', title: 'Title', body: 'Text', project: 'Project', lane: 'Kind', owner: 'Who has it', due: 'Due', blocked_by: 'Waits for', kind: 'What it is', at: 'When', hard: 'How firm', tag: 'Tag', tie: 'Beside', place: 'Its place', desk: 'Its place on the desk', pin: 'Pinned', name: 'Name', cluster: 'Group', state: 'State', platforms: 'Where it runs', ladder: 'Reminders' };
  function saidOf(f, v) {
    if (v === undefined || v === null || v === '') return 'nothing';
    if (f === 'status') return (T.STATUS.filter(function (s) { return s[0] === v; })[0] || [0, v])[1];
    if (f === 'project' || f === 'tie') return T.projectName(v);
    if (f === 'blocked_by') return v.map(function (b) { var n = T.node(b); return n ? n.title : b; }).join(', ');
    if (f === 'at' && !isNaN(new Date(v)) && String(v).length > 10) return T.dayTime(v);
    if (f === 'hard') return v ? 'a fixed date' : 'my target';
    if (f === 'place' || f === 'desk') return 'moved';
    if (v === true) return 'yes'; if (v === false) return 'no';
    return Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v);
  }
  T.openConflicts = function () {
    var a = WS.askLoad(), ps = Object.keys(a.conflicts), kids = [el('h2', null, ps.length ? 'Changed in two places' : 'Nothing to settle')];
    kids.push(el('p', null, ps.length ? 'These were changed here and in your repository. Choose what to keep; what you do not choose is noted in the ledger, so it can still be found.' : 'Everything agrees.'));
    ps.forEach(function (p) {
      var c = a.conflicts[p], k = F.kindOf(p), file = WS.state().files[p] || c.theirs || '', r = F.read(p, file) || {}, name = r.title || r.text || r.name || p, picks = {}, box = el('section', { class: 'ws-conf' });
      box.appendChild(el('h3', null, (k ? k.kind : 'file')));
      box.appendChild(el('p', { class: 'ws-ct' }, name.slice(0, 160)));
      function two(f, mine, theirs, cb) {
        var w = el('div', { class: 'ws-vs', role: 'radiogroup', 'aria-label': f }), bs = [['mine', 'Here', mine], ['theirs', 'In the repository', theirs]].map(function (o) { var b = el('button', { type: 'button', role: 'radio', 'aria-checked': 'false', class: 'ws-side', on: { click: function () { bs.forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); }); cb(o[0]); } } }, el('span', null, o[1]), el('b', null, o[2])); return b; });
        bs.forEach(function (b) { w.appendChild(b); }); return w;
      }
      var done = btn('Keep what I chose', function () { WS.settle(p, c.kind === 'fields' ? picks : picks.all); T.openConflicts(); }, 'ws-main'); done.disabled = true;
      if (c.kind === 'fields') c.fields.forEach(function (f) { box.appendChild(el('p', { class: 'ws-l' }, WORD[f.field] || f.field)); box.appendChild(two(f.field, saidOf(f.field, f.mine), saidOf(f.field, f.theirs), function (v) { picks[f.field] = v; done.disabled = Object.keys(picks).length < c.fields.length; })); });
      else box.appendChild(two('file', c.kind === 'gone' ? 'Changed here' : 'Deleted here', c.kind === 'gone' ? 'Deleted there' : 'Changed there', function (v) { picks.all = v; done.disabled = false; }));
      box.appendChild(el('div', { class: 'ws-row' }, done)); kids.push(box);
    });
    kids.push(el('div', { class: 'ws-row' }, btn(ps.length ? 'Later' : 'Done', T.closeDialog, ps.length ? '' : 'ws-main')));
    T.dialog('Changed in two places', kids);
  };

  // ---------------------------------------------------------------- the word at the top
  function chip() {
    var b = T.$('#syncBtn'); if (!b) return; var s = WS.status(), show = sampleOn() || (WS.on() && (WS.remote() || s.tone === 'ask'));
    b.hidden = !show; T.$('#top').setAttribute('data-chip', show ? '1' : '0'); if (!show) return; b.setAttribute('data-tone', s.tone); b.textContent = s.short; b.title = s.long; b.setAttribute('aria-label', s.short + '. ' + s.long);
  }
  function chipTap() {
    if (sampleOn()) { needOwn(''); return; }
    var s = WS.status(), st = WS.state();
    if (Object.keys(st.conflicts).length) { T.openConflicts(); return; }
    if (WS.remote() && !WS.hasToken()) { T.openUnlock(); return; }
    if (st.last.code === 'manygone') { askGone(); return; }
    if (s.tone === 'ask') { T.openSettings('workspace'); return; }
    T.toast(s.long + (st.last.ok ? ' Last synced ' + T.ago(st.last.ok) + ' ago.' : '')); WS.sync();
  }
  function askGone() {
    T.dialog('Files are gone from the repository', [el('h2', null, 'Many files are gone there'), el('p', null, WS.state().last.err + ' Delete them here as well, or leave this device as it is and look at the repository first?'), el('div', { class: 'ws-row' }, btn('Leave them here', T.closeDialog, 'ws-main'), twice('Delete them here too', 'Press again to delete them here', function () { T.closeDialog(); WS.sync({ allowDeletes: true }); }))]);
  }

  // ---------------------------------------------------------------- Settings → Workspace
  T.workspaceRows = function (close) {
    var on = WS.on(), r = WS.remote(), s = WS.status(), a = WS.askLoad(), rows = [], nc = Object.keys(a.conflicts).length, held = Object.keys(a.held), bad = Object.keys(a.bad);
    function act(id, label, run, about, o) { rows.push(Object.assign({ id: id, label: label, kind: 'action', run: run, about: about }, o || {})); }
    if (!on) act('wown', sampleOn() ? 'Start my own' : 'Keep this as my workspace', function () { close(); if (sampleOn()) WS.startEmpty(); else needOwn(''); }, sampleOn() ? 'What you see is a sample; every name in it is invented. Your own workspace starts empty and is kept on this device.' : 'This page was made with your data built in. This turns it into files on this device, which you can then change, sync and export.');
    if (on) rows.push({ id: 'wname', label: 'Name', kind: 'text', maxlength: 60, get: function () { return WS.manifest().name; }, set: function (v) { clearTimeout(nameT); nameT = setTimeout(function () { WS.setManifest({ name: v.trim() || 'My workspace' }); }, 700); }, about: 'What you call this workspace. It is written in orrery.json.' });
    if (on) act('wproj', 'Projects', function () { close(); T.openProjects(); }, 'Add a project, say what it is for and where it runs, or change one.');
    if (on) rows.push({ id: 'wstate', label: 'Sync', kind: 'info', value: s.short, about: function () { var st = WS.state(); return s.long + (r ? ' ' + r.owner + '/' + r.repo + ' on ' + (r.host === 'github' ? 'GitHub' : r.web.replace(/^https?:\/\//, '')) + ', branch ' + r.branch + '. The token is in ' + WS.tokenWhere() + '.' + (st.last.ok ? ' Last synced ' + T.dayTime(st.last.ok) + '.' : '') : ''); } });
    if (r && !WS.hasToken()) act('wunlock', 'Sync again', function () { close(); T.openUnlock(); }, 'The token is not open in this session.');
    if (r && WS.hasToken()) act('wsync', 'Sync now', function () { WS.sync().then(function (o) { if (o) T.toast(o.ok ? (o.r.taken + o.r.merged || o.r.sent ? T.plural(o.r.sent, 'change') + ' sent, ' + (o.r.taken + o.r.merged) + ' read.' : 'Nothing new on either side.') : o.e.message); }); }, 'It also happens by itself: a few seconds after a change, every five minutes, and when you come back.');
    if (nc) act('wconf', 'Settle ' + T.plural(nc, 'conflict'), function () { close(); T.openConflicts(); }, 'Changed here and in the repository. Both versions are shown, and you choose.');
    if (WS.on() && WS.state().last.code === 'manygone') act('wgone', 'Files gone from the repository', function () { close(); askGone(); }, WS.state().last.err);
    if (held.length) rows.push({ id: 'wheld', label: 'Held back', kind: 'info', value: String(held.length), about: held.map(function (p) { return p + ': ' + a.held[p]; }).join(' ') });
    if (bad.length) rows.push({ id: 'wbad', label: 'Could not be read', kind: 'info', value: String(bad.length), about: bad.map(function (p) { return p + ': ' + a.bad[p]; }).join(' ') + ' The files are left exactly as they are.' });
    act('wconn', r ? 'The repository' : 'Connect a repository', function () { close(); T.openConnect(); }, r ? 'Change the token, or use another repository.' : 'Keep the workspace as Markdown files in a git repository you own, on GitHub, Gitea or Forgejo, and have it on every device. Without one it stays on this device.');
    if (r) act('wleave', 'Disconnect', function () { WS.leave().then(function () { T.toast('Disconnected. Everything stays on this device, and in the repository.'); }); }, 'Forgets the token and stops syncing. Nothing is deleted anywhere. Press twice.', { danger: true, ask: true, cid: 'wleave' });
    act('wexport', 'Export everything', function () { T.exportEverything(); }, 'One zip: your tasks, notes, dates and projects as Markdown, and beside them a file with what only this device knows, check-ins, sessions, measures and settings. No token and no key is in it.');
    act('wimport', 'Open an export', function () { close(); T.openExport(); }, 'Reads a file made by Export everything, or a zip of a workspace folder.' + (on ? ' It is brought together with what is here; where the two disagree you choose.' : ''));
    act('wscan', 'Add a scan of your repositories', function () { close(); T.openScan(); }, 'For people who write code: a scan made on your computer adds commits, languages and pull requests to the ring, the crew and the year.' + (T.noScan ? ' There is none in this workspace.' : ''));
    if (on) act('wclear', 'Erase this workspace from the device', function () { WS.clear(); }, (r ? 'The copy in ' + r.owner + '/' + r.repo + ' stays. ' : 'There is no other copy unless you exported one. ') + 'Removes tasks, notes, dates, projects and the token from this device. Press twice.', { danger: true, ask: true, cid: 'wclear' });
    return rows;
  };
  var nameT = 0;

  // ---------------------------------------------------------------- Ask, Today, and reminders while the page is open
  T.addCommands = function () {
    if (!WS.on() && !sampleOn() && !BUILD.sample) return [];
    return [['task', 'New task'], ['date', 'New date'], ['note', 'New note'], ['project', 'New project']].map(function (x) { return { k: 'Add', title: x[1], sub: { task: 'Something to do', date: 'A deadline, or a day you are aiming for', note: 'A thought to keep', project: 'What tasks, notes and dates gather round' }[x[0]], run: function () { if (T.isLeanBack && T.isLeanBack()) T.leanIn(); T.edit(x[0]); } }; });
  };
  // with nothing scanned, Today is your own plan: the day's slots, and what to add when it is empty
  T.renderOwnDay = function () {
    var host = T.$('#ownDay'); if (!host) return; T.clear(host); host.hidden = !WS.on(); if (host.hidden) return;
    var empty = !T.tasks.length && !SEED.schedule.length && !T.notes.length;
    T.$('#m-today').classList.toggle('none', empty);
    if (empty) host.appendChild(el('p', { class: 'own-0' }, 'Nothing here yet, and that is fine. Begin with one thing you have in hand.'));
    host.appendChild(el('div', { class: 'own-add' }, el('button', { class: 'kadd', on: { click: function () { T.edit('task'); } } }, '+ Task'), el('button', { class: 'kadd', on: { click: function () { T.edit('date'); } } }, '+ Date'), el('button', { class: 'kadd', on: { click: function () { T.edit('note'); } } }, '+ Note')));
    if (!empty && S.mode !== 'pano') T.renderDay(host, 0, { compact: true });
  };
  var said = {}, from = Date.now();
  function remind() {
    var now = Date.now();
    SEED.schedule.forEach(function (s) { if (T.isDone(s.id)) return; T.nudgesFor(s).forEach(function (n) { var t = n.when.getTime(), k = s.id + '|' + t; if (t > now || t <= from || said[k]) return; said[k] = 1; var x = s.title + ', ' + T.leftShort(s.at); T.toast(x); if (T.nudges().system && 'Notification' in window && Notification.permission === 'granted' && document.hidden) try { new Notification('Orrery', { body: x, silent: true }); } catch (e) { /* the toast stands */ } }); });
  }

  T.initWsUi = function () {
    var gear = T.$('#setBtn'), b = el('button', { class: 'hud-l sync-b', id: 'syncBtn', hidden: true, on: { click: chipTap } }); gear.parentNode.insertBefore(b, gear);
    document.documentElement.setAttribute('data-scan', T.noScan ? '0' : '1');
    T.on('sync', chip); T.on('tasks', chip); chip(); WS.init();
    setInterval(function () { remind(); chip(); }, 30000);
    if (window.ORRERY_WS_ERR) T.toast('The workspace kept here could not be read. It has not been touched; export or reload before changing anything.');
    if (sampleOn() && !T.store.get('welcomeSeen', false) && !T.isVisitor()) setTimeout(T.openStart, 400);
  };
})();
