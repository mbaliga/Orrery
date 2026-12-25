/* Before the page reads its data: if you keep a workspace on this device, turn its files into the two things the page is
   drawn from, the graph (projects and, when a scan is there, their commits) and the content (tasks, notes, dates). With no
   scan the graph is honest about it: your projects and nothing counted. The builders are pure and run in node too
   (scan/wsloadtest.js). */
(function (root) {
  'use strict';
  var F = typeof module !== 'undefined' && module.exports ? require('./wsfiles.js') : root.ORRERY_FILES;
  function zeros(n) { var a = []; for (var i = 0; i < n; i++) a.push(0); return a; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  // a graph with nothing counted: the shape every view expects, and no numbers that were not measured
  function emptyGraph(now) {
    now = now ? new Date(now) : new Date();
    var days = []; for (var i = 111; i >= 0; i--) days.push([F.day(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)), 0, 0, 0, 0]);
    return { none: true, scanned_at: now.toISOString(), since: days[0][0], clusters: [], projects: [], langs: [], tech: [], tech_folded: [], shared: [],
      agents: [{ id: 'you', name: 'You', kind: 'person', commits: 0 }], lanes: [], lane_share: {}, days: days, work_hours: {}, agent_hours: {}, hours_ist: zeros(24), hours_ag: zeros(24),
      wdays: { you: zeros(7), ag: zeros(7) }, recent: [], totals: { repos_scanned: 0, projects: 0, commits: 0, by_agent: {}, by_model: {}, named: {} }, changes: [], merged: [], moves: [],
      digest_since: new Date(now.getTime() - 864e5).toISOString(), agent_last: {} };
  }
  function has(list, id) { return list.some(function (x) { return x[0] === id; }); }
  // the projects you wrote down join the ones a scan found; for the same project your name, group and state win
  function graphFrom(base, files, now) {
    var g = base ? clone(base) : emptyGraph(now), man = files['orrery.json'] ? F.readManifest(files['orrery.json']) : null, by = {};
    if (man) man.clusters.forEach(function (c) { var at = g.clusters.filter(function (x) { return x[0] === c[0]; })[0]; if (at) at[1] = c[1]; else g.clusters.push(c.slice()); });
    g.projects.forEach(function (p) { by[p.id] = p; });
    Object.keys(files).sort().forEach(function (path) {
      var k = F.kindOf(path); if (!k || k.kind !== 'project') return;
      var r = F.read(path, files[path]), cl = r.cluster || 'mine', p = by[r.id];
      if (!has(g.clusters, cl)) g.clusters.push([cl, cl === 'mine' ? 'Projects' : cl.charAt(0).toUpperCase() + cl.slice(1).replace(/-/g, ' ')]);
      if (!p) { p = by[r.id] = { id: r.id, src: 'notes', repo: '', branch: '', commits: 0, last: '', source_files: 0, langs: {}, tech: [], shared: [], agents: {}, weeks: {} }; g.projects.push(p); p.cluster = cl; }
      p.name = r.name; p.state = r.state; p.vis = r.vis; p.mine = true;
      if (r.cluster) p.cluster = r.cluster;
      if (r.repo && p.src !== 'scan') p.repo = r.repo;
      r.tech.forEach(function (t) { if (p.tech.indexOf(t) < 0) p.tech.push(t); if (g.tech.indexOf(t) < 0) g.tech.push(t); });
      r.shared.forEach(function (s) { if (p.shared.indexOf(s) < 0) p.shared.push(s); if (!g.shared.some(function (x) { return x.id === s; })) g.shared.push({ id: s, name: s, home: '', users: [] }); });
    });
    // whoever holds a task has a name on the page, even when no scan knows them
    var who = {}; g.agents.forEach(function (a) { who[a.id] = 1; });
    Object.keys(files).forEach(function (path) { var k = F.kindOf(path); if (!k || k.kind !== 'task') return; var o = F.read(path, files[path]).agent; if (!who[o]) { who[o] = 1; g.agents.push({ id: o, name: o, kind: 'other', commits: 0 }); } });
    g.totals.projects = g.projects.length;
    return g;
  }
  var SOUNDS = [['none', 'Silence'], ['brown', 'Brown noise'], ['pink', 'Pink noise'], ['rain', 'Rain'], ['drone', 'Drone']].map(function (s) { return { id: s[0], name: s[1], kind: 'gen', median: 0, n: 0 }; });
  function emptySeed() {
    return { tracks: F.LANES.slice(), tasks: [], schedule: [], undated: [], pulse: { days: [], hourIst: 9, from: '2000-01-02', to: '2000-01-01', off: [] }, sprint: null, pages: {}, repoOwner: '', aliases: {}, ambitions: {},
      earlier: '', chains: [], notes: [], completion: [], throughput: { opened: [], closed: [], cycleDays: 0 }, sounds: clone(SOUNDS), blocks: [], agentRoles: {}, platforms: {}, platformsNot: {}, targets: [], facts: {} };
  }
  // a task's own due date counts down beside the dates, and is held by the task until the task is done
  function dueOf(t) { return t.due && t.status !== 'done' ? { id: 'due-' + t.id, of: t.id, title: t.title, at: F.when(t.due), lane: F.DATE_LANES.indexOf(t.lane) >= 0 ? t.lane : 'release', hard: false, committed: false, p: t.p, ladder: [1], by: [t.id], real: true } : null; }
  function records(files, extra) {
    var out = { tasks: [], notes: [], schedule: [], bad: {} };
    Object.keys(files).sort().forEach(function (path) {
      var k = F.kindOf(path); if (!k || k.kind === 'project') return;
      var r = F.read(path, files[path]); if (r.bad) { out.bad[path] = r.bad; return; }
      if (k.kind === 'note') { var x = extra && extra[r.id]; if (x) Object.keys(x).forEach(function (q) { r[q] = x[q]; }); out.notes.push(r); }
      else if (k.kind === 'task') { out.tasks.push(r); var d = dueOf(r); if (d) out.schedule.push(d); }
      else out.schedule.push(r);
    });
    return out;
  }
  // what the chains view opens on: the dated things and gates that something waits for
  function chainsOf(rec) {
    var held = rec.schedule.filter(function (s) { return !s.of && (s.by || []).length; }).sort(function (a, b) { return new Date(a.at) - new Date(b.at); }).map(function (s) { return s.id; });
    return held.concat(rec.tasks.filter(function (t) { return t.status !== 'done' && (t.by || []).length && !rec.tasks.concat(rec.schedule).some(function (o) { return !o.of && (o.by || []).indexOf(t.id) >= 0; }); }).map(function (t) { return t.id; })).slice(0, 12);
  }
  function seedFrom(files, extra) {
    var s = emptySeed(), man = files['orrery.json'] ? F.readManifest(files['orrery.json']) : null, r = records(files, extra);
    if (man) s.tracks = man.lanes;
    s.tasks = r.tasks; s.notes = r.notes; s.schedule = r.schedule; s.chains = chainsOf(r); s.bad = r.bad;
    Object.keys(files).forEach(function (path) { var k = F.kindOf(path); if (!k || k.kind !== 'project') return; var p = F.read(path, files[path]); if (p.purpose) s.ambitions[p.id] = p.purpose; if (p.platforms.length) s.platforms[p.id] = p.platforms; });
    return s;
  }
  function scanOf(files) { var t = files['scan/constellation.json']; if (!t) return null; try { var g = JSON.parse(t); return g && Array.isArray(g.projects) && Array.isArray(g.clusters) && Array.isArray(g.days) && g.days.length ? g : null; } catch (e) { return null; } }

  var API = { emptyGraph: emptyGraph, emptySeed: emptySeed, graphFrom: graphFrom, seedFrom: seedFrom, records: records, chainsOf: chainsOf, dueOf: dueOf, scanOf: scanOf };
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }
  root.ORRERY_LOAD = API;
  var raw = null;
  try {
    raw = localStorage.getItem('tracker.ws'); var st = raw ? JSON.parse(raw) : null;
    if (st && st.files) {
      var build = root.ORRERY_BUILD || {}, base = scanOf(st.files) || (root.ORRERY_USER || !build.sample ? root.TRACKER_GRAPH : null);
      root.ORRERY_WS = st;
      root.TRACKER_GRAPH = graphFrom(base, st.files);
      root.TRACKER_SEED = seedFrom(st.files, st.extra);
    }
  } catch (e) {
    root.ORRERY_WS_ERR = String(e && e.message || e);
    try { if (raw) localStorage.setItem('tracker.ws.unread', raw); } catch (e2) { /* it still stands under its own name */ }
  }
})(typeof window !== 'undefined' ? window : this);
