// The workspace's file format, in node: reading, writing with nothing lost, ids, merging field by field, and git's blob name.
const W = require('../src/wsfiles.js'), { execSync } = require('child_process'); let fail = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? '' : '\n  got  ' + JSON.stringify(a) + '\n  want ' + JSON.stringify(b)));

// the small YAML
const f = W.parse('---\nid: a\ntitle: "Say \\"hi\\": now"\nn: 3\nf: -1.5\nyes: true\nempty:\nlist: [one, "two, three", [x, y]]\nmap: {fx: 0.52, shelf: 1, name: it}\nblock:\n  - one\n  - two: x\nwhen: 2026-10-14T05:21:00+05:30\nplain: a # note\n# a comment\nsq: \'it\'\'s\'\n---\nBody\nmore\n');
eq(f.val, { id: 'a', title: 'Say "hi": now', n: 3, f: -1.5, yes: true, empty: null, list: ['one', 'two, three', ['x', 'y']], map: { fx: 0.52, shelf: 1, name: 'it' }, block: ['one', 'two: x'], when: '2026-10-14T05:21:00+05:30', plain: 'a', sq: "it's" }, 'front matter reads strings, numbers, booleans, lists, maps and quotes');
ok(f.body === 'Body\nmore\n', 'the body is what follows');
const tricky = ['', ' lead', 'a: b', '# hash', 'x #y', '- dash', '[brackets]', '2026', 'true', 'null', 'line\nbreak', 'quote " and \\ slash', "it's", 'ends:', '{', '@at', 'naïve ☕', '100%', '%x', '01', '1e5', '~', 'yes', 'Off', '12:30', '0x1F', '1_000', '.5'];
tricky.forEach(t => { const v = W.parse(W.write('', { t, l: [t, t] }, '')).val; if (v.t !== t || v.l[0] !== t || v.l[1] !== t) ok(false, 'round trip of ' + JSON.stringify(t) + ' gave ' + JSON.stringify(v)); });
ok(true, tricky.length + ' awkward titles survive a round trip');
try { execSync('python3 -c "import yaml"', { stdio: 'ignore' }); const py = execSync('python3 -c "import yaml,json,sys;print(json.dumps([yaml.safe_load(x)[\'t\'] for x in json.load(sys.stdin)]))"', { input: JSON.stringify(tricky.map(t => 't: ' + W.str(t))) }).toString(); eq(JSON.parse(py), tricky, 'a real YAML parser reads the same values'); } catch (e) { if (/yaml/.test(String(e.message)) && !/read the same/.test(e.message)) console.log('     (no PyYAML here; skipped the cross-check)'); else throw e; }

// writing touches only what changed
const src = '---\nid: t1\n# mine\nkind: task\ntitle:   Old   title\nstatus: ready\nproject: birch\nestimate: {h: 3}\n---\nWords.\n- [ ] one\n';
const t1 = W.read('tasks/t1.md', src); ok(t1.title === 'Old   title' && t1.p === 'birch' && t1.status === 'ready' && t1.note === 'Words.\n- [ ] one', 'a task reads into what the board draws');
ok(W.toFile('task', t1, src) === src, 'nothing changed, nothing written');
t1.status = 'doing'; const s2 = W.toFile('task', t1, src, new Date('2026-12-01T10:00:00Z'));
ok(s2.includes('# mine') && s2.includes('title:   Old   title') && s2.includes('estimate: {h: 3}') && s2.includes('status: doing') && /updated: 2026-12-0/.test(s2) && s2.endsWith('Words.\n- [ ] one\n'), 'one field changes; the comment, the spacing and an unknown field stay');
t1.p = ''; ok(!/project:/.test(W.toFile('task', t1, s2)), 'an emptied field leaves the file');
const nt = W.toFile('task', { id: 'x', title: 'New: thing', status: 'ready', lane: 'build', kind: 'task', agent: 'you', p: '', due: '2026-12-24', note: 'why' }, null, new Date());
eq(Object.keys(W.parse(nt).val), ['id', 'kind', 'title', 'lane', 'status', 'owner', 'due', 'created', 'updated'], 'a new task has its fields in the contract\'s order');
// notes, dates, projects
const n1 = { id: 'n', text: 'A thought', tag: 'idea', at: '2026-12-01', pin: true, fx: 0.51234, fy: 0.3, shelf: 1, att: 'birch', lines: [{ at: '2026-12-02', text: 'again' }], ctx: { energy: 2, mood: -1 }, links: ['p:birch'], hour: 4 };
const nf = W.toFile('note', n1, null), n2 = W.read('notes/n.md', nf);
ok(!/energy|mood|ctx|links|hour/.test(nf), 'a note leaves without your check-in or what the compiler made of it');
ok(n2.text === 'A thought' && n2.fx === 0.512 && n2.att === 'birch' && n2.lines[0].text === 'again' && n2.pin, 'a note comes back with its place, tie and added lines');
ok(W.toFile('note', n2, nf) === nf, 'and writes back to the same bytes');
ok(W.read('notes/plain.md', 'Just words\nover two lines').text === 'Just words over two lines', 'a plain Markdown file is a note');
const multi = '---\nid: m\ntag: idea\n---\nOne\n\nTwo\n', mr = W.read('notes/m.md', multi); mr.pin = true; ok(W.toFile('note', mr, multi).endsWith('---\nOne\n\nTwo\n'), 'pinning a long note does not flatten it');
const d1 = W.read('dates/d.md', '---\nid: d\ntitle: Talk\nat: 2027-01-07T12:00:00Z\nhard: true\nsends: [[Slides, t9], [Bio]]\n---\n');
ok(d1.hard && d1.committed && d1.by.join() === 't9' && d1.send[1][1] === '' && d1.ladder.length > 0, 'a date reads with its sends and a ladder');
ok(W.read('dates/e.md', '---\ntitle: x\n---\n').bad, 'a date with no time says so instead of guessing');
ok(new Date(W.read('dates/f.md', '---\ntitle: x\nat: 2027-01-07\n---\n').at).getDate() === 7, 'a day with no hour stays on that day');

// ids and time
const id = W.newId(new Date(2026, 9, 14, 5, 21)); ok(/^2026-10-14-0521-[a-km-np-z2-9]{4}$/.test(id), 'an id is the minute and four letters: ' + id);
let c = 0; W.newId(new Date(), () => ++c < 3); ok(c === 3, 'a taken id is not used twice');
ok(new Date(W.stamp(new Date(1760000000000))).getTime() === 1760000000000 && /[+-]\d\d:\d\d$/.test(W.stamp()), 'a stamp carries its offset');
ok(W.slug('Café No. 9!') === 'cafe-no-9' && W.slug('東京') === 'project', 'a project\'s file name is plain letters');

// merge
const base = '---\nid: t\ntitle: A\nstatus: ready\nlane: build\nupdated: 2026-12-01T10:00:00Z\n---\none\ntwo\nthree\n';
let m = W.merge(base, base.replace('ready', 'doing').replace('01T10', '02T10'), base.replace('title: A', 'title: B').replace('01T10', '03T10').replace('three', 'three\nfour'));
ok(!m.conflicts.length && /title: B/.test(m.text) && /status: doing/.test(m.text) && /updated: 2026-12-03/.test(m.text) && /four/.test(m.text), 'different fields and the later stamp merge without asking');
m = W.merge(base, base.replace('ready', 'doing'), base.replace('ready', 'done'));
eq(m.conflicts, [{ field: 'status', mine: 'doing', theirs: 'done' }], 'the same field changed twice is a conflict');
ok(/status: doing/.test(m.text) && /status: done/.test(W.choose(m.text, m.conflicts, { status: 'theirs' })) && /status: doing/.test(W.choose(m.text, m.conflicts, { status: 'mine' })), 'mine stands until you choose, and either choice is written');
m = W.merge(base, base.replace('one', 'ONE'), base.replace('three', 'THREE')); ok(!m.conflicts.length && /ONE\ntwo\nTHREE/.test(m.text), 'separate lines of the body merge');
m = W.merge(base, base.replace('two', 'mine'), base.replace('two', 'theirs')); ok(m.conflicts.length === 1 && m.conflicts[0].field === 'body' && /theirs/.test(W.choose(m.text, m.conflicts, { body: 'theirs' })), 'the same line changed twice is a conflict');
m = W.merge(null, base, base.replace('title: A', 'title: C')); ok(m.conflicts.length === 1 && m.conflicts[0].field === 'title', 'two files that never met are compared, not overwritten');
m = W.merge(base, base.replace('lane: build\n', ''), base.replace('lane: build', 'lane: design')); ok(m.conflicts.length === 1 && m.conflicts[0].mine === undefined, 'a field taken out here and changed there is a conflict');
ok(W.union('{"a":1}\n{"b":2}\n', '{"a":1}\n{"c":3}\n') === '{"a":1}\n{"c":3}\n{"b":2}\n', 'a ledger keeps both sides\' lines');

// the manifest, secrets, git's name for a file
ok(W.readManifest(W.manifest('Mine')).name === 'Mine' && W.readManifest('nope') === null, 'the manifest reads back');
ok(/"extra": 1/.test(W.setManifest('{"version":1,"extra":1}', { name: 'x' })), 'what the manifest holds beyond our fields is kept');
ok(W.secretIn('my ghp_' + 'a'.repeat(36)) && W.secretIn('-----BEGIN OPENSSH PRIVATE ' + 'KEY-----') && !W.secretIn('a perfectly ordinary note about skiing'), 'a key pasted into a note is recognised');
const g = t => execSync('git hash-object --stdin', { input: t }).toString().trim();
['', 'hello\n', 'naïve ☕\n', 'x'.repeat(55), 'x'.repeat(56), 'y'.repeat(12345)].forEach(t => { if (W.blobSha(t) !== g(t)) ok(false, 'blob name of ' + t.length + ' chars'); }); ok(true, 'blob names match git\'s');
ok(W.managed('tasks/a.md') && W.managed('orrery.json') && !W.managed('README.md') && !W.managed('tasks/deep/a.md') && !W.managed('src/tasks/a.md'), 'only the workspace\'s own files are touched');
console.log(fail ? fail + ' FAIL' : 'files ok'); process.exit(fail ? 1 : 0);
