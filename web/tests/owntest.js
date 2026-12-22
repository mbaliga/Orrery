// A stranger with no data, on the page as it ships (dist/index.html): start empty, add things, find them on the board, the day,
// the time list and the year, close and come back, export and bring the export to another device. And the sample, plainly said
// to be one. No request leaves the page in any of it.
process.chdir(__dirname + '/..'); require('fs').mkdirSync('shots', { recursive: true });
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs'), { execSync } = require('child_process');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const URLP = 'file://' + path.resolve('dist/index.html');
const BANNED = /in the build|coming soon|not implemented|prototype|placeholder|lorem|MW75|crocodyl|fonebrew|personal-tracker|surveil|monitoring you|overseer/i;
(async () => {
  const b = await chromium.launch(); const out = [], errors = [];
  async function open(w, h, o) {
    const ctx = await b.newContext(Object.assign({ viewport: { width: w, height: h }, colorScheme: 'dark', acceptDownloads: true, hasTouch: w < 900, deviceScaleFactor: w < 900 ? 2 : 1 }, o || {})); const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(w + ': ' + e.message + ' ' + (e.stack || '').split('\n')[1])); p.on('console', m => { if (m.type() === 'error') errors.push(w + ' console: ' + m.text()); });
    ctx.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) out.push(r.url()); }); await p.goto(URLP); await p.waitForTimeout(900); return { ctx, p };
  }
  const loaded = p => p.waitForLoadState('load').then(() => p.waitForTimeout(900)); const shot = (p, n) => p.screenshot({ path: 'shots/own-' + n + '.png' });
  const views = ['today', 'board', 'time', 'canopy', 'dial', 'chains', 'releases', 'resume'];

  for (const [name, w, h] of [['phone', 390, 844], ['desk', 1440, 900], ['wide', 3440, 1440]]) {
    const { ctx, p } = await open(w, h);
    ok(await p.locator('.sheet.ws .ws-choice').count() === 4, name + ': a new person sees the first screen, with four ways on'); await shot(p, name + '-0start');
    await p.click('.ws-choice.first'); await loaded(p);
    let s = await p.evaluate(() => ({ on: T.ws.on(), t: T.tasks.length, n: T.notes.length, d: T.SEED.schedule.length, p: T.G.projects.length, v: T.S.view, sheet: T.sheetOpen() }));
    ok(s.on && s.t + s.n + s.d + s.p === 0 && !s.sheet && (name === 'wide' || s.v === 'today'), name + ': starting empty is empty, and opens on the day: ' + JSON.stringify(s));
    ok(await p.locator('#ownDay').isVisible() && /Nothing here yet/.test(await p.textContent('#ownDay')), name + ': and it says how to begin'); await shot(p, name + '-1empty');
    ok(!await p.locator('#m-widgets').isVisible() && !await p.locator('#m-usage').isVisible(), name + ': with no measures drawn where there are none');
    for (const v of views) { await p.evaluate(x => T.setView(x), v); await p.waitForTimeout(250); await shot(p, name + '-empty-' + v); if (name === 'wide') await p.evaluate(x => T.openSheet(x, false), 'chains'); }
    for (const [f, n] of [['openYear', 'year'], ['openMap', 'map'], ['openBody', 'body']]) { await p.evaluate(x => T[x](), f); await p.waitForTimeout(700); await shot(p, name + '-empty-' + n); await p.evaluate(x => T['close' + x.slice(4)](), f); await p.waitForTimeout(450); }
    await p.evaluate(() => T.leanBack(false)); await p.waitForTimeout(700); await shot(p, name + '-empty-sky'); await p.evaluate(() => T.leanIn()); await p.waitForTimeout(500);
    for (const q of ['what is next?', 'what needs me?', 'who is working?', 'how many commits?', 'plan', 'where was i', 'when am i most productive', 'how do i feel?', 'what moved?', 'audit', 'body']) { await p.evaluate(() => T.openAsk('')); await p.fill('#askIn', q); await p.waitForTimeout(60); const t = await p.textContent('#ask'); if (/NaN|undefined|null|Infinity/.test(t) || BANNED.test(t)) ok(false, name + ': Ask, “' + q + '” says: ' + t.slice(0, 200)); await p.evaluate(() => T.closeAsk()); }
    // a form that was typed in is not lost to one careless back
    { await p.evaluate(() => T.edit('note')); await p.waitForTimeout(150); ok(await p.evaluate(() => { T.back(); return !T.sheetOpen(); }), name + ': back closes an untouched form'); await p.evaluate(() => T.edit('note')); await p.waitForTimeout(150); await p.fill('.ws-form textarea >> nth=0', 'half a thought');
      ok(await p.evaluate(() => { T.back(); return T.sheetOpen(); }), name + ': one with words in it stays'); ok(await p.evaluate(() => { const r = document.querySelector('.ws-form .ws-main').getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0; }), name + ': with Keep in reach'); ok(await p.evaluate(() => { T.back(); return !T.sheetOpen() && T.notes.length === 0; }), name + ': until back is pressed again'); }
    // a task with a new project, through the form
    await p.evaluate(v => { if (T.S.mode !== 'pano') T.setView(v); }, 'today'); await p.waitForTimeout(200); await p.click('#ownDay .kadd:has-text("Task")'); await p.waitForTimeout(200); await shot(p, name + '-2form');
    await p.fill('.ws-form textarea >> nth=0', 'Water the figs'); await p.fill('.ws-form textarea >> nth=1', 'Twice a week.\n- [ ] the small one'); await p.click('.ws-form .ws-chip:has-text("In progress")');
    await p.selectOption('.ws-two select', '+'); await p.fill('.ws-two input', 'Garden'); await p.click('.ws-form .ws-main'); await p.waitForTimeout(500); await loaded(p);
    s = await p.evaluate(() => ({ t: T.tasks.map(t => [t.title, t.p, t.status, t.note]), g: T.G.projects.map(x => x.name), f: Object.keys(T.ws.state().files).sort() }));
    ok(s.t.length === 1 && s.t[0][0] === 'Water the figs' && s.t[0][1] === 'garden' && s.t[0][2] === 'doing' && /small one/.test(s.t[0][3]) && s.g.join() === 'Garden' && s.f.includes('projects/garden.md'), name + ': a task and its new project are kept: ' + JSON.stringify(s.t));
    // a date and a note
    await p.click('#ownDay .kadd:has-text("Date")'); await p.waitForTimeout(150); await p.fill('.ws-form textarea >> nth=0', 'Plant sale'); const at = new Date(Date.now() + 5 * 864e5); at.setHours(10, 0, 0, 0);
    await p.fill('.ws-form input[type=datetime-local]', new Date(at - at.getTimezoneOffset() * 6e4).toISOString().slice(0, 16)); await p.click('.ws-form .ws-chip:has-text("A fixed date")'); await p.selectOption('.ws-waits select', { label: 'Water the figs' }); await p.click('.ws-form .ws-main'); await p.waitForTimeout(300);
    await p.click('#ownDay .kadd:has-text("Note")'); await p.waitForTimeout(150); await p.fill('.ws-form textarea >> nth=0', 'Figs like it dry in winter'); await p.click('.ws-form .ws-main'); await p.waitForTimeout(300);
    s = await p.evaluate(() => ({ d: T.SEED.schedule.map(x => [x.title, x.hard, (x.by || []).length]), n: T.notes.map(x => x.text) })); ok(s.d.length === 1 && s.d[0][1] === true && s.d[0][2] === 1 && s.n.length === 1, name + ': a date that waits for the task, and a note: ' + JSON.stringify(s));
    if (name !== 'wide') { ok(/Water the figs/.test(await p.textContent('#ownDay')), name + ': the task is in the day'); ok(/Plant sale/.test(await p.textContent('#due')), name + ': and what goes out this week shows the date'); }
    await shot(p, name + '-3today');
    // on the board, then moved, then in time and on the year
    await p.evaluate(() => { if (T.S.mode !== 'pano') T.setView('board'); }); await p.waitForTimeout(200); const card = p.locator('.kcard:has-text("Water the figs")'); ok(await card.count() === 1 && await card.getAttribute('data-s') === 'doing', name + ': it is on the board, in progress'); await shot(p, name + '-4board');
    await card.click(); await p.waitForTimeout(150); await shot(p, name + '-5pop'); ok(BANNED.test(await p.textContent('.pop')) === false && await p.locator('.pop .chip:has-text("Edit")').count() === 1, name + ': its card opens, and can be changed');
    await p.click('.pop .chip:has-text("In review")'); await p.waitForTimeout(200); ok(await p.evaluate(() => /status: review/.test(Object.values(T.ws.state().files).join())), name + ': moving it writes the file');
    if (name !== 'wide') { await p.evaluate(() => T.setView('time')); await p.waitForTimeout(200); ok(/Plant sale/.test(await p.textContent('#clocks')) && /Plant sale/.test(await p.textContent('#agenda')), name + ': the date counts down'); await shot(p, name + '-6time'); }
    await p.evaluate(() => T.openYear()); await p.waitForTimeout(900); await shot(p, name + '-7year'); ok(/Plant sale/.test(await p.textContent('#year')), name + ': and it is on the year, by its whole name'); ok(!/commit|\bscan|daily record/i.test(await p.textContent('#year')), name + ': which speaks of no commits, for there are none'); await p.evaluate(() => T.closeYear()); await p.waitForTimeout(400);
    // closed and opened again
    await p.reload(); await p.waitForTimeout(900); s = await p.evaluate(() => [T.tasks[0].status, T.SEED.schedule[0].title, T.notes[0].text, T.G.projects[0].name]); ok(s.join('|') === 'review|Plant sale|Figs like it dry in winter|Garden', name + ': closed and opened again, all of it is there');
    for (const v of views) { await p.evaluate(x => T.setView(x), v); await p.waitForTimeout(200); await shot(p, name + '-full-' + v); if (name === 'wide') await p.evaluate(x => T.openSheet(x, false), 'chains'); }
    // every setting's words, and no width lost
    const words = await p.evaluate(() => { const o = []; T.openSettings('workspace'); const n = document.querySelectorAll('#xTabs .x-tab').length; for (let i = 0; i < n; i++) { document.querySelectorAll('#xTabs .x-tab')[i].click(); const r = document.querySelectorAll('#xList .x-row').length; for (let j = 0; j < r; j++) { document.querySelectorAll('#xList .x-row')[j].dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' })); o.push(document.querySelector('#xSide').textContent); } } T.closeSettings(); document.querySelector('#blueprint').hidden = false; o.push(document.querySelector('#blueprint').textContent); document.querySelector('#blueprint').hidden = true; return o; });
    const bad = words.filter(x => BANNED.test(x) || /NaN|undefined/.test(x)); ok(words.length > 40 && !bad.length, name + ': ' + words.length + ' settings speak only of what is here' + (bad.length ? ': ' + bad[0].slice(0, 200) : ''));
    await p.evaluate(() => T.openSettings('workspace')); await p.waitForTimeout(400); await shot(p, name + '-8settings'); await p.evaluate(() => T.closeSettings());
    if (name === 'phone') for (const z of [1.3, 2]) { await p.evaluate(x => T.setTextScale(x), z); ok(await p.evaluate(z => { T.setView('today'); return Math.abs(parseFloat(getComputedStyle(document.querySelector('#ownDay .kadd')).fontSize) / 15 - z) < .02; }, z), 'phone: the text is really ' + z * 100 + '%'); for (const v of ['today', 'board', 'time', 'canopy', 'dial', 'chains', 'releases', 'resume']) { await p.evaluate(x => T.setView(x), v); await p.waitForTimeout(200); const o = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); ok(o <= 1, 'phone: ' + v + ' at ' + z * 100 + '% text does not run off the side (' + o + ')'); await shot(p, 'text' + z * 100 + '-' + v); } await p.evaluate(() => T.edit('task', T.tasks[0])); await p.waitForTimeout(200); ok(await p.evaluate(() => { const s = document.querySelector('.sheet.ws'); return s.scrollWidth - s.clientWidth; }) <= 1, 'phone: and so does a form at ' + z * 100 + '%'); await shot(p, 'text' + z * 100 + '-form'); await p.evaluate(() => T.closeDialog()); await p.evaluate(() => T.openSettings('workspace')); await p.waitForTimeout(300); await shot(p, 'text' + z * 100 + '-settings'); await p.evaluate(() => T.closeSettings()); } await p.evaluate(() => T.setTextScale(1));
    // everything out, and in again elsewhere
    const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => { T.exportEverything(); })]); const zp = 'shots/' + name + '.zip'; await dl.saveAs(zp);
    const ls = execSync('unzip -l ' + zp).toString(); ok(/^orrery-\d{4}-\d\d-\d\d\.zip$/.test(dl.suggestedFilename()) && /tasks\/.*\.md/.test(ls) && /dates\/.*\.md/.test(ls) && /notes\/.*\.md/.test(ls) && /projects\/garden\.md/.test(ls) && /local\/device\.json/.test(ls) && /orrery\.json/.test(ls), name + ': the export holds every file');
    const two = await open(w, h); await two.p.evaluate(async b64 => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); await T.ws.importZip(a); T.ws.fresh(); }, fs.readFileSync(zp).toString('base64')); await loaded(two.p);
    s = await two.p.evaluate(() => [T.tasks[0].status, T.SEED.schedule[0].title, T.notes[0].text, T.G.projects[0].name, T.checkins.length]); ok(s.slice(0, 4).join('|') === 'review|Plant sale|Figs like it dry in winter|Garden', name + ': and another device opens it'); await two.ctx.close();
    // delete, and erase
    await p.evaluate(() => T.edit('task', T.tasks[0])); await p.waitForTimeout(150); await p.click('.ws-warn'); ok(await p.evaluate(() => T.tasks.length) === 1, name + ': one press on Delete does not delete'); await p.click('.ws-warn'); await p.waitForTimeout(200); ok(await p.evaluate(() => T.tasks.length === 0 && !T.SEED.schedule[0].by && !Object.keys(T.ws.state().files).some(f => /^tasks/.test(f))), name + ': two do, and nothing keeps waiting for it');
    await ctx.close();
  }
  // the sample
  { const { ctx, p } = await open(390, 844); await p.click('.ws-choice:has-text("Look around first")'); await p.waitForTimeout(400); await p.evaluate(() => { if (T.isLeanBack()) T.leanIn(true); T.setView('board'); }); await p.waitForTimeout(500);
    ok(await p.locator('#syncBtn').isVisible() && await p.textContent('#syncBtn') === 'Sample', 'the sample says it is one, at the top'); ok(await p.evaluate(() => new Set(T.$$('#dock button').map(b => b.getBoundingClientRect().top)).size) === 1, 'and every view stands in one line'); await shot(p, 'sample-board'); ok(await p.evaluate(() => T.tasks.length > 15 && T.G.projects.length > 8), 'and has something in it');
    for (const v of ['canopy', 'dial', 'resume', 'today', 'crew', 'time', 'chains', 'releases']) { await p.evaluate(x => T.setView(x), v); await p.waitForTimeout(350); await shot(p, 'sample-' + v); }
    await p.evaluate(() => T.setView('board')); await p.click('.kadd >> nth=0'); await p.waitForTimeout(200); ok(/This is the sample/.test(await p.textContent('.sheet.ws')), 'adding there offers a workspace of your own'); await p.click('.ws-main'); await loaded(p); ok(await p.evaluate(() => T.ws.on() && T.tasks.length === 0), 'which starts empty, with nothing of the sample in it');
    await p.reload(); await p.waitForTimeout(700); ok(await p.locator('.sheet.ws').count() === 0, 'and the first screen does not come back'); await ctx.close(); }
  { const { ctx, p } = await open(3440, 1440); await p.click('.ws-choice:has-text("Look around first")'); await p.waitForTimeout(900); await shot(p, 'sample-wide'); await p.evaluate(() => T.openYear()); await p.waitForTimeout(1200); await shot(p, 'sample-wide-year'); await ctx.close(); }
  ok(out.length === 0, 'nothing left the page in all of this: ' + [...new Set(out)].join(' ')); ok(errors.length === 0, 'and no errors: ' + [...new Set(errors)].slice(0, 6).join(' | '));
  console.log(fail ? fail + ' FAIL' : 'own ok'); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL ' + (e.stack || e)); process.exit(1); });
