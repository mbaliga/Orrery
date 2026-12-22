// Two devices and one repository, in node: the round trip, work done offline, stale writes, conflicts, and what is never done silently.
const W = require('../src/wsfiles.js'), H = require('../src/host.js'), S = require('../src/sync.js'), { fakeHost } = require('../tests/fakehost.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const cfgs = { github: { host: 'github', api: 'https://api.github.com', web: 'https://github.com', owner: 'me', repo: 'work', branch: 'main' }, gitea: { host: 'gitea', api: 'https://git.example.org/api/v1', web: 'https://git.example.org', owner: 'me', repo: 'work', branch: 'main' } };
const task = (id, o) => W.toFile('task', Object.assign({ id, title: 'Task ' + id, status: 'ready', lane: 'build', kind: 'task', agent: 'you', p: '' }, o || {}), null, new Date('2026-12-01T10:00:00Z'));
const set = (st, p, o) => { const k = W.kindOf(p), r = W.read(p, st.files[p]); Object.assign(r, o); S.put(st, p, W.toFile(k.kind, r, st.files[p], new Date('2026-12-02T10:00:00Z'))); };
const err = async f => { try { await f(); return null; } catch (e) { return e; } };
(async () => {
  // addresses
  ok(H.parseRepo('me/work').api === 'https://api.github.com' && H.parseRepo('https://github.com/me/work.git').repo === 'work' && H.parseRepo('https://git.example.org/me/work/').api === 'https://git.example.org/api/v1' && H.parseRepo('https://x.org/git/me/work').api === 'https://x.org/git/api/v1', 'a repository is found from owner/name or its address');
  ok(H.parseRepo('http://git.example.org/me/work').err && H.parseRepo('https://me:tok@git.example.org/me/work').err && H.parseRepo('nonsense').err && !H.parseRepo('http://localhost:3000/me/work').err, 'a token is never sent in the open, or taken from an address');

  for (const kind of ['github', 'gitea']) {
    const say = m => kind + ': ' + m, repo = fakeHost({ kind }), host = () => H.create(cfgs[kind], 'tok', repo.net), wait = { wait: 0 };
    const A = S.fresh(), B = S.fresh();
    S.put(A, 'orrery.json', W.manifest('Mine')); for (let i = 0; i < 8; i++) S.put(A, 'tasks/t' + i + '.md', task('t' + i)); S.put(A, 'notes/n.md', '---\nid: n\n---\nA naïve ☕ thought\n');
    let r = await S.round(A, host(), wait);
    ok(r.sent === 10 && Object.keys(repo.files()).length === 10 && !S.changes(A).length, say('an empty repository is filled, and nothing is left waiting'));
    ok(repo.commits.filter(c => c.sha && /./.test(c.message)).length === 2, say('in two commits: the first makes the branch, the rest go together'));
    ok(repo.log.every(l => l.auth === (kind === 'github' ? 'Bearer tok' : 'token tok')), say('the token travels only in its header'));
    r = await S.round(B, host(), wait); ok(r.taken === 10 && B.files['notes/n.md'] === A.files['notes/n.md'], say('a second device reads the same files'));
    const quiet = repo.log.length; await S.round(B, host(), wait); ok(repo.log.slice(quiet).every(l => l.method === 'GET') && repo.log.length - quiet === 2, say('a quiet round is two reads'));
    // one change each, different files, at the same time
    set(A, 'tasks/t1.md', { status: 'doing' }); set(B, 'tasks/t2.md', { status: 'done' }); await S.round(A, host(), wait); r = await S.round(B, host(), wait); await S.round(A, host(), wait);
    ok(W.read('tasks/t1.md', B.files['tasks/t1.md']).status === 'doing' && W.read('tasks/t2.md', A.files['tasks/t2.md']).status === 'done', say('changes to different files cross'));
    ok(repo.commits.some(c => c.message === 'task → doing: Task t1'), say('a commit says what a person would say'));
    // the same file, different fields
    set(A, 'tasks/t3.md', { status: 'doing' }); set(B, 'tasks/t3.md', { title: 'Renamed' }); await S.round(A, host(), wait); r = await S.round(B, host(), wait); await S.round(A, host(), wait);
    const t3 = W.read('tasks/t3.md', A.files['tasks/t3.md']); ok(r.merged === 1 && !r.conflicts && t3.title === 'Renamed' && t3.status === 'doing' && A.files['tasks/t3.md'] === B.files['tasks/t3.md'], say('two fields of one file merge'));
    // someone writes between our read and our write
    set(A, 'tasks/t4.md', { status: 'review' }); set(A, 'tasks/t5.md', { status: 'review' }); repo.before = () => repo.change({ 'tasks/t4.md': repo.files()['tasks/t4.md'].replace('Task t4', 'Changed there') });
    r = await S.round(A, host(), wait); let f = repo.files()['tasks/t4.md']; ok(/Changed there/.test(f) && /status: review/.test(f) && r.merged === 1, say('a write made on an old version is refused, read again and merged: neither change is lost'));
    set(A, 'tasks/t4.md', { status: 'done' }); repo.before = () => repo.change({ 'tasks/t4.md': repo.files()['tasks/t4.md'].replace('Changed there', 'And again') });
    await S.round(A, host(), wait); f = repo.files()['tasks/t4.md']; ok(/And again/.test(f) && /status: done/.test(f), say('and the same for a single file'));
    // a real conflict
    await S.round(B, host(), wait); set(A, 'tasks/t6.md', { status: 'doing' }); set(B, 'tasks/t6.md', { status: 'done' }); await S.round(A, host(), wait); const before = repo.files()['tasks/t6.md']; r = await S.round(B, host(), wait);
    ok(r.conflicts === 1 && repo.files()['tasks/t6.md'] === before && W.read('tasks/t6.md', B.files['tasks/t6.md']).status === 'done', say('the same field on both sides is kept as a conflict: the repository and the device both stand'));
    set(B, 'tasks/t7.md', { status: 'doing' }); await S.round(B, host(), wait); ok(repo.files()['tasks/t6.md'] === before && /doing/.test(repo.files()['tasks/t7.md']) && B.conflicts['tasks/t6.md'], say('everything else still syncs around it'));
    ok(S.describe(B, true, true, true, false).tone === 'ask', say('and it is said'));
    S.settle(B, 'tasks/t6.md', { status: 'theirs' }); await S.round(B, host(), wait);
    const led = Object.keys(repo.files()).filter(p => /^ledger/.test(p)); ok(W.read('tasks/t6.md', B.files['tasks/t6.md']).status === 'doing' && led.length === 1 && /"status":"done"/.test(repo.files()[led[0]]), say('the choice is written, and what was not chosen is in the ledger'));
    // gone on one side, changed on the other
    await S.round(A, host(), wait); S.put(A, 'tasks/t0.md', null); set(B, 'tasks/t0.md', { title: 'Still wanted' }); await S.round(A, host(), wait); r = await S.round(B, host(), wait);
    ok(!repo.files()['tasks/t0.md'] && B.conflicts['tasks/t0.md'].kind === 'gone' && B.files['tasks/t0.md'], say('a file taken out there and changed here is asked about'));
    S.settle(B, 'tasks/t0.md', 'mine'); await S.round(B, host(), wait); ok(/Still wanted/.test(repo.files()['tasks/t0.md']), say('keeping it puts it back'));
    await S.round(A, host(), wait); S.put(A, 'tasks/t0.md', null); await S.round(A, host(), wait); await S.round(B, host(), wait); ok(!B.files['tasks/t0.md'], say('a file taken out and untouched elsewhere goes there too'));
    // offline
    repo.down = true; set(A, 'tasks/t1.md', { status: 'done' }); S.put(A, 'tasks/new.md', task('new')); let e = await err(() => S.round(A, host(), wait));
    ok(e.code === 'offline' && S.waiting(A).length === 2 && /Offline, 2 waiting/.test(S.describe(A, true, true, true, false).short), say('offline, the work waits and says so'));
    const kept = JSON.parse(JSON.stringify(A)); repo.down = false; await S.round(kept, host(), wait); ok(!S.waiting(kept).length && repo.files()['tasks/new.md'], say('and goes once the network is back, even after the page was closed'));
    // refusals, in words
    e = await err(() => S.round(S.fresh(), H.create(cfgs[kind], 'wrong', repo.net), wait)); ok(e.code === 'auth', say('a wrong token is named'));
    set(kept, 'tasks/t1.md', { title: 'x' }); repo.fail = { status: 403, body: { message: 'Resource not accessible by personal access token' }, when: m => m !== 'GET' }; e = await err(() => S.round(kept, host(), wait)); ok(e.code === 'denied' && S.waiting(kept).length === 1, say('a read-only token is named, and the change still waits'));
    repo.fail = { status: 403, body: { message: 'API rate limit exceeded' }, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 90) } }; e = await err(() => S.round(kept, host(), wait)); ok(e.code === 'limit' && e.until > Date.now(), say('a host that asks for a pause gets one'));
    await S.round(kept, host(), wait);
    // a key in a note stays home
    S.put(kept, 'notes/k.md', '---\nid: k\n---\ntoken ghp_' + 'Z'.repeat(36) + '\n'); await S.round(kept, host(), wait); ok(!repo.files()['notes/k.md'] && kept.held['notes/k.md'], say('a note with a key in it is held back')); S.put(kept, 'notes/k.md', '---\nid: k\n---\nclean\n'); await S.round(kept, host(), wait); ok(repo.files()['notes/k.md'], say('and goes once the key is out'));
    // files that are not ours
    repo.change({ 'README.md': 'theirs', 'src/tasks/x.md': 'no' }); await S.round(kept, host(), wait); ok(!kept.files['README.md'] && !kept.files['src/tasks/x.md'] && repo.files()['README.md'] === 'theirs', say('other files in the repository are left alone'));
    // the workspace emptied there
    const big = {}; for (let i = 0; i < 30; i++) big['notes/b' + i + '.md'] = 'note ' + i + '\n'; repo.change(big); await S.round(kept, host(), wait); const none = {}; Object.keys(big).forEach(p => { none[p] = null; }); repo.change(none); e = await err(() => S.round(kept, host(), wait));
    ok(e.code === 'manygone' && kept.files['notes/b3.md'], say('many files gone at once is asked about first')); await S.round(kept, host(), { wait: 0, allowDeletes: true }); ok(!kept.files['notes/b3.md'], say('and followed when you say so'));
    const all = {}; Object.keys(repo.files()).forEach(p => { all[p] = null; }); repo.change(all); e = await err(() => S.round(kept, host(), wait)); ok(e.code === 'vanished' && Object.keys(kept.files).length > 5, say('a workspace that vanished there is never emptied here'));
  }
  // edits made while a round is on its way
  const repo = fakeHost({ files: { 'orrery.json': W.manifest('x'), 'tasks/a.md': task('a') } }), A = S.fresh(), host = H.create(cfgs.github, 'tok', repo.net); await S.round(A, host, { wait: 0 });
  set(A, 'tasks/a.md', { status: 'doing' }); repo.before = () => set(A, 'tasks/a.md', { title: 'Typed meanwhile' }); await S.round(A, host, { wait: 0 });
  ok(S.waiting(A).join() === 'tasks/a.md' && !/Typed/.test(repo.files()['tasks/a.md']), 'what you type while it sends is still waiting afterwards'); await S.round(A, host, { wait: 0 }); ok(/Typed/.test(repo.files()['tasks/a.md']) && !S.waiting(A).length, 'and goes in the next round');
  ok(!JSON.stringify(A).includes('tok') || !/"tok"|Bearer/.test(JSON.stringify(A)), 'the token is not in the state');
  console.log(fail ? fail + ' FAIL' : 'sync ok'); process.exit(fail ? 1 : 0);
})();
