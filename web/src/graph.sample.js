/* The sample's graph: a made-up person's made-up projects, drawn afresh around today so the page never looks abandoned.
   Every name, count and commit here is invented by the few lines below; nothing in it was ever anybody's. */
window.TRACKER_GRAPH = (function () {
  'use strict';
  var seed = 20261222; function rnd() { seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  function int(a, b) { return a + Math.floor(rnd() * (b - a + 1)); }
  function pick(a) { return a[Math.floor(rnd() * a.length)]; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function key(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function zeros(n) { var a = []; while (n--) a.push(0); return a; }
  var now = new Date(), SPAN = 112, scan = new Date(now.getTime() - 3 * 36e5);
  function back(n) { return new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, 12); }
  function monday(d) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return key(x); }

  var clusters = [['shore', 'Shoreline'], ['bench', 'Workbench'], ['page', 'Pages'], ['common', 'Common ground']];
  // id, name, group, state, seen by, scanned, languages, built with, shared, how busy, who mostly
  var P = [
    ['p1', 'Alder', 'shore', 'active', 'public', 1, { Kotlin: 0.92, Shell: 0.08 }, ['Jetpack Compose', 'Room', 'GitHub Actions'], ['tide-core', 'ink'], 9, 'claude'],
    ['p2', 'Birch', 'shore', 'active', 'public', 1, { TypeScript: 0.8, 'HTML and CSS': 0.2 }, ['Vite', 'React', 'D3'], ['tide-core', 'charts'], 7, 'you'],
    ['p3', 'Cedar', 'shore', 'paused', 'private', 1, { Kotlin: 1 }, ['Jetpack Compose', 'CameraX'], ['ink'], 2, 'codex'],
    ['p4', 'Damson', 'shore', 'active', 'public', 1, { 'Monkey C': 1 }, ['Connect IQ'], ['tide-core'], 3, 'you'],
    ['p5', 'Elder', 'common', 'active', 'public', 1, { JavaScript: 0.7, 'HTML and CSS': 0.3 }, ['Lit'], ['ink'], 5, 'you'],
    ['p6', 'Fig', 'bench', 'active', 'private', 1, { Python: 1 }, ['bleak', 'GitHub Actions'], ['logbook'], 4, 'claude'],
    ['p7', 'Ginkgo', 'bench', 'stalled', 'private', 1, { Rust: 0.9, Shell: 0.1 }, ['Tauri'], ['logbook', 'charts'], 1, 'codex'],
    ['p8', 'Hazel', 'bench', 'active', 'public', 1, { Rust: 0.6, TypeScript: 0.4 }, ['Tauri', 'Vite'], ['logbook', 'ink'], 6, 'claude'],
    ['p9', 'Juniper', 'page', 'active', 'public', 1, { 'HTML and CSS': 0.6, JavaScript: 0.4 }, ['Astro', 'Vercel'], ['ink'], 4, 'you'],
    ['p10', 'Larch', 'page', 'active', 'private', 0, {}, [], [], 0, 'you'],
    ['p11', 'Maple', 'page', 'paused', 'private', 0, {}, [], [], 0, 'you'],
    ['p12', 'Nutmeg', 'shore', 'shipped', 'public', 1, { Kotlin: 0.95, GLSL: 0.05 }, ['Jetpack Compose', 'Play Billing'], ['ink'], 2, 'claude'],
    ['p13', 'Olive', 'common', 'active', 'public', 1, { Rust: 1 }, ['GitHub Actions'], ['logbook'], 3, 'claude'],
    ['p14', 'Quince', 'bench', 'active', 'private', 0, {}, [], [], 0, 'you']
  ];
  var KIND = { you: 'you', claude: 'claude-sonnet', codex: 'codex' }, NAMES = { you: 'You', 'claude-sonnet': 'Claude Sonnet', 'claude-opus': 'Claude Opus', codex: 'Codex' };
  var days = [], dayAt = {}, i; for (i = SPAN - 1; i >= 0; i--) { dayAt[key(back(i))] = days.length; days.push([key(back(i)), 0, 0, 0, 0]); }
  var hy = zeros(24), ha = zeros(24), wy = zeros(7), wa = zeros(7), workH = {}, agentH = {}, last = {}, byAgent = {}, recent = [], merged = [], total = 0;
  var SAID = ['Round the tide to the quarter hour', 'Read the old log format', 'Say why a sync failed', 'Move the legend under the chart', 'Test the empty shelf', 'Fix the drift on slow phones', 'Name the harbour, not its number', 'Keep the draft when the app closes', 'Smaller images on the front page', 'Drop a setting nobody opened', 'Explain the units once', 'Make the first run shorter'];
  var projects = P.map(function (x) {
    var p = { id: x[0], name: x[1], repo: x[1].toLowerCase(), cluster: x[2], state: x[3], vis: x[4], src: x[5] ? 'scan' : 'notes', branch: 'main', branches: 0, files: 0, commits: 0, last: '', source_files: 0, langs: x[6], tech: x[7], shared: x[8], agents: {}, weeks: {} };
    if (!x[5]) { p.repo = ''; return p; }
    p.hours = { you: zeros(24), ag: zeros(24) }; p.wdays = { you: zeros(7), ag: zeros(7) }; p.branches = int(1, 7); p.files = int(40, 600); p.source_files = Math.round(p.files * 0.6);
    var quiet = x[3] === 'stalled' ? 45 : x[3] === 'paused' ? 28 : x[3] === 'shipped' ? 9 : 0;
    days.forEach(function (row, n) {
      var ago = SPAN - 1 - n, wd = (back(ago).getDay() + 6) % 7; if (ago < quiet || rnd() > x[9] / 14 * (wd > 4 ? 0.5 : 1)) return;
      for (var k = int(1, 1 + Math.ceil(x[9] / 2)); k > 0; k--) {
        var r = rnd(), who = r < 0.55 ? x[10] : r < 0.8 ? 'you' : r < 0.93 ? 'claude' : 'codex', a = who === 'claude' && rnd() < 0.25 ? 'claude-opus' : KIND[who], me = who === 'you';
        var h = me ? pick([9, 10, 10, 11, 14, 15, 15, 16, 17, 20, 21]) : pick([2, 3, 9, 11, 13, 16, 18, 19, 22, 23]), w = monday(back(ago)), wk = p.weeks[w] || (p.weeks[w] = {}), kk = me ? 'person' : who;
        if (ago === 0 && h > scan.getHours()) h = Math.max(0, scan.getHours() - 1);
        wk[kk] = (wk[kk] || 0) + 1; p.agents[a] = (p.agents[a] || 0) + 1; byAgent[a] = (byAgent[a] || 0) + 1; p.commits++; total++; p.last = row[0]; last[a] = last[a] > row[0] ? last[a] : row[0];
        row[me ? 1 : who === 'claude' ? 2 : 3]++; (me ? hy : ha)[h]++; (me ? wy : wa)[wd]++; p.hours[me ? 'you' : 'ag'][h]++; p.wdays[me ? 'you' : 'ag'][wd]++;
        if (me) workH[row[0]] = Math.round(((workH[row[0]] || 0) + 0.5) * 10) / 10; else { var ah = agentH[row[0]] || (agentH[row[0]] = {}); ah[who] = Math.round(((ah[who] || 0) + 0.6) * 10) / 10; }
        if (ago < 14) { var t = back(ago); t.setHours(h, int(0, 59)); recent.push({ t: t.toISOString(), p: p.id, s: pick(SAID), a: a, who: NAMES[a], ref: 'main' }); }
      }
    });
    p.prs = Math.round(p.commits / 9); p.prs_open = x[3] === 'active' && x[4] === 'public' ? int(0, 2) : 0; p.prs_merged = p.prs - p.prs_open;
    return p;
  });
  recent.sort(function (a, b) { return a.t < b.t ? 1 : -1; });
  function hoursAgo(h) { return new Date(now.getTime() - h * 36e5).toISOString(); }
  var changes = [['fix/quarter-hour', 'Round tides to the quarter hour', 'claude-sonnet', [['p1', 41, 3], ['p4', 12, 1]], 5], ['draft/smaller-front', 'A smaller front page', 'you', [['p9', 18, 4]], 27], ['log-v2', 'Read the new log format', 'codex', [['p6', 9, 6], ['p8', 22, 2], ['p13', 7, 5]], 51], ['first-run', 'A shorter first run', 'claude-opus', [['p2', 33, 2]], 120], ['old/export', 'Export to a spreadsheet', 'codex', [['p7', 3, 9]], 700]]
    .map(function (c) { return { id: 'c:' + c[0], branch: c[0], title: c[1], agent: c[2], who: [NAMES[c[2]]], repos: c[3], last: hoursAgo(c[4]) }; });
  changes.forEach(function (c) { c.repos.forEach(function (r) { var p = projects.filter(function (x) { return x.id === r[0]; })[0]; p.prs_open = Math.max(1, p.prs_open); }); });
  [['p1', 40, 'Name the harbour, not its number', 30], ['p5', 15, 'Quieter links', 52], ['p8', 21, 'Keep the draft when the app closes', 97], ['p12', 28, 'Say what a purchase is for', 260]].forEach(function (m) { merged.push({ p: m[0], pr: m[1], title: m[2], date: hoursAgo(m[3]), agent: 'you' }); });
  var moves = [['fix/quarter-hour', 'Round tides to the quarter hour', 'claude-sonnet', ['p1', 'p4'], 6, 5, 2], ['main', 'Quieter links', 'you', ['p5'], 4, 20, 0], ['log-v2', 'Read the new log format', 'codex', ['p6', 'p8', 'p13'], 9, 51, 3], ['draft/smaller-front', 'A smaller front page', 'you', ['p9'], 5, 27, 1]]
    .map(function (m) { return { id: 'm:' + m[0] + m[3][0], branch: m[0], title: m[1], agent: m[2], agents: [m[2]], ps: m[3], n: m[4], last: hoursAgo(m[5]), prs: m[6] }; });
  var langs = [], tech = [], share = {};
  projects.forEach(function (p) { Object.keys(p.langs).forEach(function (l) { if (langs.indexOf(l) < 0) langs.push(l); }); p.tech.forEach(function (t) { if (tech.indexOf(t) < 0) tech.push(t); }); if (p.src === 'scan') share[p.id] = { build: 0.3 + rnd() * 0.3, fix: rnd() * 0.25, docs: rnd() * 0.15, test: rnd() * 0.2, design: rnd() * 0.12 }; });
  return { scanned_at: scan.toISOString(), since: days[0][0], clusters: clusters, projects: projects, langs: langs, tech: tech, tech_folded: [],
    shared: [['tide-core', 'Tide core', 'p1'], ['ink', 'Ink', 'p5'], ['charts', 'Charts', 'p2'], ['logbook', 'Logbook', 'p13']].map(function (s) { return { id: s[0], name: s[1], home: s[2], users: projects.filter(function (p) { return p.shared.indexOf(s[0]) >= 0; }).map(function (p) { return p.id; }) }; }),
    agents: Object.keys(NAMES).map(function (a) { return { id: a, name: NAMES[a], kind: a === 'you' ? 'person' : 'cloud', commits: byAgent[a] || 0 }; }),
    lanes: [['build', 'Build'], ['fix', 'Fix'], ['docs', 'Docs'], ['test', 'Test'], ['design', 'Design']], lane_share: share, days: days, work_hours: workH, agent_hours: agentH, hours_ist: hy, hours_ag: ha, wdays: { you: wy, ag: wa }, recent: recent.slice(0, 60),
    totals: { repos_scanned: projects.filter(function (p) { return p.src === 'scan'; }).length, projects: projects.length, commits: total, by_agent: byAgent, by_model: {}, named: {} }, changes: changes, merged: merged, moves: moves,
    digest_since: new Date(now.getTime() - 30 * 36e5).toISOString(), agent_last: last };
})();
