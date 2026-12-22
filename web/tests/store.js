// The pictures for the store listing (mobile/fastlane/metadata/android/en-US/images): the page as it ships, at a phone's size,
// with an invented workspace made the way a person would make one. Run by hand after a change you can see: node tests/store.js
process.chdir(__dirname + '/..'); require('fs').mkdirSync('shots', { recursive: true });
const { chromium } = require('playwright'), path = require('path');
const DAY = 864e5, at = (n, h) => { const d = new Date(Date.now() + n * DAY); d.setHours(h || 10, 0, 0, 0); return d.toISOString(); }, day = n => at(n).slice(0, 10);
const PROJECTS = [['allotment', 'Allotment', 'outside', ['web']], ['cookbook', 'Family cookbook', 'making', ['web', 'print']], ['workshop', 'Print workshop', 'making', []], ['walks', 'Coast walks', 'outside', ['android']], ['choir', 'Choir tour', 'people', []]];
const TASKS = [
  ['Order the seed potatoes', 'allotment', 'admin', 'done'], ['Repair the cold frame', 'allotment', 'build', 'doing', { due: day(3) }], ['Draw the spring beds', 'allotment', 'design', 'ready'], ['Test the soil by the hedge', 'allotment', 'research', 'backlog'],
  ['Photograph the winter soups', 'cookbook', 'publish', 'review'], ['Type up grandmother\u2019s letters', 'cookbook', 'research', 'doing', { due: day(9) }], ['Choose the paper', 'cookbook', 'design', 'ready', { kind: 'gate' }], ['Lay out the first chapter', 'cookbook', 'design', 'backlog', { by: ['Choose the paper'] }], ['Proof with the printer', 'cookbook', 'publish', 'backlog', { by: ['Lay out the first chapter'] }],
  ['Mix the blue', 'workshop', 'build', 'ready'], ['Cut the lino for March', 'workshop', 'build', 'backlog'], ['Mark the tide tables', 'walks', 'research', 'ready'], ['Write up the lighthouse path', 'walks', 'publish', 'backlog'],
  ['Book the ferry', 'choir', 'admin', 'ready', { kind: 'gate', due: day(5) }], ['Agree the programme', 'choir', 'research', 'review'], ['Send the rooms list', 'choir', 'admin', 'backlog', { by: ['Book the ferry'] }]];
const DATES = [['Open day at the allotments', 'allotment', 5, true, ['Repair the cold frame']], ['Cookbook to the printer', 'cookbook', 34, true, ['Proof with the printer']], ['Ferry, six in the morning', 'choir', 61, true, ['Book the ferry']], ['Spring print fair', 'workshop', 88, false, ['Cut the lino for March']], ['First long walk', 'walks', 19, false, ['Mark the tide tables']]];
const NOTES = [['Figs like it dry in winter', 'allotment'], ['Ask Ines about the second alto line', 'choir'], ['A page of smells, not only of tastes', 'cookbook'], ['The blue wants a day to settle', 'workshop'], ['Low tide is the better half of the path', 'walks']];
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 360, height: 720 }, deviceScaleFactor: 3, colorScheme: 'dark', hasTouch: true, isMobile: true, reducedMotion: 'reduce' }), p = await ctx.newPage(), errors = [];
  p.on('pageerror', e => errors.push(e.message)); await p.goto('file://' + path.resolve('dist/index.html')); await p.waitForTimeout(700);
  await p.click('.ws-choice.first'); await p.waitForTimeout(1200);
  await p.evaluate(d => {
    d.P.forEach(x => T.ws.upsert('project', { id: x[0], name: x[1], cluster: x[2], platforms: x[3], state: 'active', vis: 'private' }));
    const id = {}; d.T.forEach((x, i) => { id[x[0]] = 't' + (i + 1); });
    d.T.forEach(x => T.ws.upsert('task', Object.assign({ id: id[x[0]], title: x[0], kind: 'task', p: x[1], lane: x[2], status: x[3], agent: 'you', owner: 'you', real: true }, x[4] || {}, x[4] && x[4].by ? { by: x[4].by.map(n => id[n]) } : {})));
    d.D.forEach((x, i) => T.ws.upsert('date', { id: 'd' + (i + 1), title: x[0], at: x[2], lane: 'release', hard: x[3], committed: x[3], p: x[1], ladder: [7, 1], by: x[4].map(n => id[n]), real: true }));
    d.N.forEach((x, i) => T.ws.upsert('note', { id: 'n' + (i + 1), text: x[0], tag: 'idea', at: d.today, att: 'p:' + x[1], fx: .18 + (i % 2) * .5, fy: .1 + i * .17, shelf: 1 }));
  }, { P: PROJECTS, T: TASKS, D: DATES.map(x => [x[0], x[1], at(x[2], 9), x[3], x[4]]), N: NOTES, today: day(0) });
  await p.waitForTimeout(600); await p.reload(); await p.waitForTimeout(1200);
  const shot = async n => { await p.waitForTimeout(900); await p.screenshot({ path: 'shots/store-' + n + '.jpg', type: 'jpeg', quality: 90 }); };
  const view = v => p.evaluate(x => T.setView(x), v);
  await view('today'); await shot('1-today'); await view('board'); await shot('2-board'); await view('canopy'); await shot('3-canopy'); await view('time'); await shot('4-time');
  await view('chains'); await shot('5-chains'); await p.evaluate(() => T.openYear()); await shot('6-year'); await p.evaluate(() => { T.closeYear(); T.openConnect(); }); await shot('7-repository');
  console.log(errors.length ? 'FAIL ' + errors.join(' | ') : 'store ok'); await b.close(); process.exit(errors.length ? 1 : 0);
})().catch(e => { console.log('FAIL ' + (e.stack || e)); process.exit(1); });
