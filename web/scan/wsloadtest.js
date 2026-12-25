// From files to what the page draws, in node: an empty workspace, one with content, and one laid over a scan.
const W = require('../src/wsfiles.js'), L = require('../src/wsload.js'); let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const g0 = L.graphFrom(null, { 'orrery.json': W.manifest('x') }), s0 = L.seedFrom({ 'orrery.json': W.manifest('x') });
ok(g0.none && !g0.projects.length && g0.days.length === 112 && g0.days[111][0] === W.day() && g0.hours_ist.length === 24, 'an empty workspace has a graph with today in it and nothing counted');
ok(!s0.tasks.length && s0.tracks.length > 3 && s0.sounds.every(x => x.n === 0), 'and content with lanes and no sample numbers');
const f = { 'orrery.json': W.setManifest(W.manifest('x'), { clusters: [{ id: 'home', name: 'At home' }] }), 'projects/birch.md': '---\nname: Birch\ncluster: home\nplatforms: [android]\ntech: [Room]\n---\nWhat it is for.\n', 'projects/ash.md': '---\nname: Ash\n---\n',
  'tasks/t1.md': '---\ntitle: One\nproject: birch\nstatus: doing\ndue: 2030-01-02\nowner: mira\n---\n', 'tasks/t2.md': '---\ntitle: Two\nkind: gate\nblocked_by: [t1]\n---\n', 'dates/d.md': '---\ntitle: Show\nat: 2030-02-01T10:00:00Z\nhard: true\nblocked_by: [t2]\n---\n', 'dates/bad.md': '---\ntitle: No time\n---\n', 'notes/n.md': 'plain\n' };
const g = L.graphFrom(null, f), s = L.seedFrom(f, { n: { ctx: { view: 'today' } } });
ok(g.projects.length === 2 && g.clusters.map(c => c[1]).join() === 'At home,Projects' && g.projects.find(p => p.id === 'birch').tech[0] === 'Room' && g.tech.includes('Room'), 'projects, their groups and what they are built with');
ok(g.agents.some(a => a.id === 'mira'), 'whoever holds a task has a name');
ok(s.schedule.some(x => x.of === 't1' && x.by[0] === 't1' && new Date(x.at).getDate() === 2) && s.schedule.length === 2, 'a task\'s due date counts down beside the dates');
ok(s.bad['dates/bad.md'], 'a date that cannot be read is reported, not dropped in silence');
ok(s.chains.join() === 'd', 'chains open on what others lead to: ' + s.chains);
ok(s.ambitions.birch === 'What it is for.' && s.platforms.birch[0] === 'android' && s.notes[0].ctx.view === 'today', 'purpose, platforms, and what only this device knows of a note');
const scan = Object.assign(L.emptyGraph(), { none: false, clusters: [['g', 'G']], projects: [{ id: 'birch', name: 'birch', cluster: 'g', src: 'scan', repo: 'birch', commits: 9, langs: {}, tech: [], shared: [], agents: { you: 9 }, state: 'active', vis: 'public' }] });
const m = L.graphFrom(scan, f), b = m.projects.find(p => p.id === 'birch'); ok(b.commits === 9 && b.name === 'Birch' && b.cluster === 'home' && m.projects.length === 2 && scan.projects[0].name === 'birch', 'over a scan, your name and group win and its counts stay');
ok(L.scanOf({ 'scan/constellation.json': '{"projects":[]}' }) === null, 'a scan file that is not one is ignored');
console.log(fail ? fail + ' FAIL' : 'load ok'); process.exit(fail ? 1 : 0);
