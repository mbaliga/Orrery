// node scan/homescreentest.js — what the home screen widgets are told: full, empty, no workspace, and nothing that should stay on the page
const h = require('../src/homescreen.js'); let fail = 0;
const ok = (x, m) => { console.log((x ? 'ok   ' : 'FAIL ') + m); if (!x) fail++; };
const now = Date.parse('2026-12-30T09:00:00Z'), day = 864e5, iso = d => new Date(now + d * day).toISOString();
const full = {
  own: true, now,
  gates: [{ title: 'Choose  the\nferry timetable', soon: iso(2) }, { title: 'Approve the lamp order', soon: null }],
  plan: { day: '2026-12-30', used: 2.5, cap: 3, items: [{ title: 'Draw the harbour map', kind: 'task', due: iso(5) }, { title: 'Approve the lamp order', kind: 'gate' }] },
  dates: [{ title: 'Later', at: iso(9), open: 0 }, { title: 'Gone', at: iso(-1), open: 1 }, { title: 'Lantern night', at: iso(2), open: 2 }, { title: 'Broken', at: 'soon', open: 0 }],
  tasks: [{ status: 'doing' }, { status: 'doing' }, { status: 'ready' }, { status: 'done' }, { status: 'backlog' }],
  projects: [{ group: 0, open: 1, doing: false, name: 'Secret name' }, { group: 1, open: 3, doing: true, name: 'Other name' }],
  blocks: [{ at: iso(-5), min: 50 }, { at: iso(-0.1), min: 49.6, sound: 'rain' }],
  measures: { day: '2026-12-30', list: [{ key: 'steps', text: '7,567' }] },
  fortnight: { key: 'steps', src: 'google fit', day: '2026-12-30', to: '2026-12-30', text: '7,567', days: [{ day: 'a', v: null }, { day: 'b', v: 7567 }] }
};
let s = h.summary(full);
ok(s.needs.n === 2 && s.needs.list[0].t === 'Choose the ferry timetable' && s.needs.list[0].at === now + 2 * day && s.needs.list[1].at === 0, 'what waits for you, in order, on one line, with its day or none');
ok(s.plan.used === 2.5 && s.plan.cap === 3 && s.plan.n === 2 && s.plan.list[1].k === 'gate' && s.plan.list[1].at === 0, 'the day: slots, kinds, due days');
ok(s.dates.n === 2 && s.dates.list.map(d => d.t).join() === 'Lantern night,Later' && s.dates.list[0].open === 2, 'dates ahead, nearest first; passed and unreadable ones are left out');
ok(JSON.stringify(s.board) === '{"doing":2,"review":0,"ready":1,"backlog":1}', 'the board in counts, without what is done');
ok(s.sky.n === 2 && s.sky.open === 4 && s.sky.list[0].n === 3 && s.sky.list[0].on === true && !/name/i.test(JSON.stringify(s)), 'the sky: sizes and groups, never a name');
ok(s.focus.length === 1 && s.focus[0].min === 50 && !('sound' in s.focus[0]), 'focus: the last two days, minutes only');
ok(s.measures.list[0].v === '7,567' && s.fortnight.days.join() === '-1,7567', 'measures as the page writes them; a day with none is -1, never 0');
s = h.summary({ own: true, now, gates: [], plan: { day: '2026-12-30', used: 0, cap: 2, items: [] }, dates: [], tasks: [], projects: [], blocks: [] });
ok(s.own && s.needs.n === 0 && s.plan.n === 0 && s.dates.n === 0 && s.sky.n === 0 && s.measures === null && s.fortnight === null, 'an empty workspace is empty, and no measure is made up');
s = h.summary(Object.assign({}, full, { own: false }));
ok(!s.own && !s.needs && !s.plan && !s.dates && !s.board && !s.sky && !/ferry|Lantern|harbour/.test(JSON.stringify(s)), 'without a workspace of your own nothing of the sample goes out');
s = h.summary(Object.assign({}, full, { gates: Array.from({ length: 40 }, () => ({ title: 'x'.repeat(500) })), projects: Array.from({ length: 300 }, (_, i) => ({ group: i, open: i, doing: false })) }));
ok(s.needs.n === 40 && s.needs.list.length === 12 && s.needs.list[0].t.length === 120 && s.sky.n === 300 && s.sky.list.length === 60 && JSON.stringify(s).length < 60000, 'long lists are cut and still counted');
ok(['import:google-fit', 'import:csv', 'orrery', null].map(h.source).join('|') === 'Google Fit|a file|orrery|', 'where a figure came from, in words');
ok(h.place('board') === 'board' && ['', 'Board', 'javascript:1', 'board:1', null, undefined, {}].every(x => h.place(x) === ''), 'a press opens only what is on the list');
process.exit(fail ? 1 : 0);
