// Connecting a repository, through the page's own screens, against a pretend GitHub and a pretend Gitea: two devices, work done
// offline, a real conflict settled by hand, and a token that is never kept in the clear, exported or sent elsewhere.
process.chdir(__dirname + '/..'); require('fs').mkdirSync('shots', { recursive: true });
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs'), { execSync } = require('child_process'); const { fakeHost } = require('./fakehost.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const URLP = 'file://' + path.resolve('dist/index.html'), TOKEN = 'tok-SECRET-123';
(async () => {
  const b = await chromium.launch(); const errors = [];
  for (const kind of ['github', 'gitea']) {
    const repo = fakeHost({ kind, token: TOKEN }), at = kind === 'github' ? 'me/work' : 'https://git.example.org/me/work', base = kind === 'github' ? 'https://api.github.com/**' : 'https://git.example.org/**', say = m => kind + ': ' + m; let elsewhere = [];
    async function device(w, h) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: 'dark', acceptDownloads: true }); const p = await ctx.newPage(); p.on('pageerror', e => errors.push(kind + ' ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
      ctx.on('request', r => { if (!/^(file|data|blob):/.test(r.url()) && !r.url().startsWith(base.slice(0, -2))) elsewhere.push(r.url()); });
      await ctx.route(base, r => { const q = r.request(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, content-type', 'access-control-allow-methods': '*' }; if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); try { const x = repo.handle(q.method(), q.url(), q.headers(), q.postData()); r.fulfill({ status: x.status, headers: Object.assign({}, x.headers, cors), body: x.body }); } catch (e) { r.abort('connectionfailed'); } });
      await p.goto(URLP); await p.waitForTimeout(800); return { ctx, p };
    }
    const loaded = p => p.waitForLoadState('load').then(() => p.waitForTimeout(1000)), settled = p => p.evaluate(async () => { for (let i = 0; i < 40; i++) { const o = await T.ws.sync(); if (!T.ws.busy() && !T.ws.waiting()) return o; } });
    async function connect(p, pass) { await p.fill('.ws-form .ws-text >> nth=0', at); await p.fill('.ws-form input[type=password] >> nth=0', TOKEN); if (pass) await p.fill('.ws-form input[type=password] >> nth=1', pass); await p.click('.ws-main'); await p.waitForSelector('.ws-facts', { timeout: 5000 }); }
    const A = await device(1440, 900); await A.p.click('.ws-choice.first'); await loaded(A.p); await A.p.evaluate(() => { T.addTask('Water the figs'); T.addNote('Figs like it dry', null, true); });
    ok(!await A.p.locator('#syncBtn').isVisible(), say('with no repository there is nothing to say at the top'));
    await A.p.evaluate(() => T.openConnect()); await A.p.waitForTimeout(150); await A.p.screenshot({ path: 'shots/repo-' + kind + '-1.png' });
    await A.p.fill('.ws-form .ws-text >> nth=0', 'not a repository'); await A.p.click('.ws-main'); ok(/owner\/name/.test(await A.p.textContent('.ws-msg')), say('a wrong address is said to be one'));
    await A.p.fill('.ws-form .ws-text >> nth=0', at); await A.p.fill('.ws-form input[type=password] >> nth=0', 'wrong'); await A.p.click('.ws-main'); await A.p.waitForTimeout(400); ok(/did not accept the token/.test(await A.p.textContent('.ws-msg')), say('a wrong token is said to be one'));
    await connect(A.p, 'a long passphrase'); ok(/empty/.test(await A.p.textContent('.ws-facts')) && /stay on this device/.test(await A.p.textContent('.ws-facts')), say('it says what is there and what will be written, before writing')); ok(Object.keys(repo.files()).length === 0, say('and has written nothing yet')); await A.p.screenshot({ path: 'shots/repo-' + kind + '-2.png' });
    await A.p.click('.ws-main'); await A.p.waitForTimeout(900); await loaded(A.p); let f = repo.files(); ok(Object.keys(f).some(x => /^tasks\//.test(x)) && Object.keys(f).some(x => /^notes\//.test(x)) && f['orrery.json'], say('the workspace is in the repository: ' + Object.keys(f)));
    // the page started again: locked until the passphrase
    let ls = await A.p.evaluate(() => JSON.stringify(localStorage)); ok(!ls.includes(TOKEN), say('the token is not in the browser\'s storage in the clear')); ok(await A.p.textContent('#syncBtn') === 'Token needed', say('after a restart it asks for the passphrase'));
    await A.p.click('#syncBtn'); await A.p.fill('.ws-form input', 'a long passphrase'); await A.p.click('.ws-main'); await A.p.waitForTimeout(700); ok(/Synced/.test(await A.p.textContent('#syncBtn')), say('and says it is synced: ' + await A.p.textContent('#syncBtn'))); await A.p.screenshot({ path: 'shots/repo-' + kind + '-3.png' });
    // a second device opens it
    const B = await device(390, 844); await B.p.click('.ws-choice:has-text("Connect a repository")'); await B.p.waitForTimeout(150); await connect(B.p); ok(/workspace in it already/.test(await B.p.textContent('.ws-facts')), say('a second device finds the workspace')); await B.p.click('.ws-main'); await B.p.waitForTimeout(900); await loaded(B.p);
    ok(await B.p.evaluate(() => T.tasks.length === 1 && T.tasks[0].title === 'Water the figs' && T.notes.length === 1), say('and has the same task and note'));
    const reopen = async d => { await d.p.evaluate(t => T.ws.setToken(t), TOKEN); await settled(d.p); }; await reopen(B);
    // changes cross by themselves
    await A.p.evaluate(() => T.moveTask(T.tasks[0].id, 'doing')); await A.p.waitForTimeout(5200); ok(/status: doing/.test(Object.entries(repo.files()).find(x => /^tasks/.test(x[0]))[1]), say('a move is sent by itself a few seconds later')); await settled(B.p); ok(await B.p.evaluate(() => T.tasks[0].status) === 'doing', say('and shows on the other device without a reload'));
    // offline: the queue, and its return
    repo.down = true; await B.p.evaluate(() => { T.addTask('Prune the vine'); }); await B.p.evaluate(() => T.ws.sync()); await B.p.waitForTimeout(200); ok(/Offline, 1 waiting/.test(await B.p.textContent('#syncBtn')), say('without a network it waits and says so: ' + await B.p.textContent('#syncBtn'))); await B.p.screenshot({ path: 'shots/repo-' + kind + '-4offline.png' });
    await B.p.reload(); await B.p.waitForTimeout(900); ok(await B.p.evaluate(() => T.tasks.length === 2 && T.ws.waiting() === 1), say('closed and opened offline, the work is still there and still waiting')); repo.down = false; await reopen(B); ok(Object.values(repo.files()).join().includes('Prune the vine'), say('and goes when the network is back')); await settled(A.p); ok(await A.p.evaluate(() => T.tasks.length) === 2, say('to the other device too'));
    // both change the same thing
    await A.p.evaluate(() => T.moveTask(T.tasks.find(t => /figs/.test(t.title)).id, 'review')); await B.p.evaluate(() => T.moveTask(T.tasks.find(t => /figs/.test(t.title)).id, 'done')); await settled(A.p); const was = JSON.stringify(repo.files()); await B.p.evaluate(() => T.ws.sync()); await B.p.waitForTimeout(200);
    ok(await B.p.textContent('#syncBtn') === '1 conflict' && JSON.stringify(repo.files()) === was, say('the same thing changed twice is a conflict; the repository is not touched')); await B.p.click('#syncBtn'); await B.p.waitForTimeout(200); const sheet = await B.p.textContent('.sheet.ws'); ok(/In review/.test(sheet) && /Done/.test(sheet) && await B.p.locator('.ws-conf .ws-main').isDisabled(), say('both versions are shown, and neither is chosen for you')); await B.p.screenshot({ path: 'shots/repo-' + kind + '-5conflict.png' });
    await B.p.click('.ws-side:has-text("In the repository")'); await B.p.click('.ws-conf .ws-main'); await B.p.waitForTimeout(200); await B.p.evaluate(() => T.closeDialog()); await settled(B.p); ok(await B.p.evaluate(() => T.tasks.find(t => /figs/.test(t.title)).status) === 'review' && Object.keys(repo.files()).some(x => /^ledger/.test(x)), say('the choice holds, and what was not chosen is in the ledger'));
    // the export and the storage hold no token; nothing went anywhere else
    const [dl] = await Promise.all([B.p.waitForEvent('download'), B.p.evaluate(() => { T.exportEverything(); })]); await dl.saveAs('shots/repo.zip'); const all = execSync('unzip -p shots/repo.zip').toString(); ok(!all.includes(TOKEN) && !(await B.p.evaluate(() => JSON.stringify(localStorage))).includes(TOKEN) && !Object.values(repo.files()).join().includes(TOKEN), say('no token in the export, the storage or the repository')); ok(repo.log.every(l => !l.auth || l.auth.includes(TOKEN) || l.auth.includes('wrong')) && elsewhere.length === 0, say('and nothing was asked of anyone else ' + elsewhere));
    await B.p.evaluate(() => { T.checkIn(1, 4); T.logSession({ kind: 'walk' }); }); await settled(B.p); ok(!/mood|energy|walk/i.test(Object.values(repo.files()).join()), say('check-ins and training are not written to the repository'));
    // a project added there reaches here
    repo.change({ 'projects/orchard.md': '---\nid: orchard\nname: Orchard\n---\nApples.\n' }); await A.p.evaluate(() => T.ws.sync()); await A.p.waitForTimeout(700); await loaded(A.p); ok(await A.p.evaluate(() => T.G.projects.some(p => p.name === 'Orchard')), say('a project added elsewhere takes its place'));
    // leaving keeps everything on both sides
    await B.p.evaluate(() => T.ws.leave()); await B.p.waitForTimeout(100); ok(await B.p.evaluate(() => T.ws.on() && T.tasks.length === 2 && !T.ws.remote()) && Object.keys(repo.files()).length > 3, say('disconnecting deletes nothing')); await A.ctx.close(); await B.ctx.close();
  }
  ok(errors.length === 0, 'no errors: ' + [...new Set(errors)].slice(0, 6).join(' | ')); console.log(fail ? fail + ' FAIL' : 'repo ok'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL ' + (e.stack || e)); process.exit(1); });
