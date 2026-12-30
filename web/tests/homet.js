// The home screen widgets' half that lives in the page: what is handed to the app around it, when, and where a press leads.
// The page runs in a made-up Android shell that writes down every call.
process.chdir(__dirname + '/..');
const { chromium } = require('playwright'); const path = require('path');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const URLP = 'file://' + path.resolve('dist/index.html');
const shell = platform => `window.__calls=[];window.__press='';window.OrreryNative={platform:'${platform}',call:function(m,p){window.__calls.push([m,p]);
  if(m==='widgetsPress'){var w=window.__press;window.__press='';return Promise.resolve({what:w});} return Promise.resolve(m==='info'?{fontScale:1,version:'t'}:m==='mirrorRead'?{text:''}:{});}};`;
(async () => {
  const b = await chromium.launch(), errors = [];
  async function open(platform) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true }), p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message)); await ctx.addInitScript(shell(platform)); await p.goto(URLP); await p.waitForTimeout(1500); return { ctx, p };
  }
  const written = p => p.evaluate(() => window.__calls.filter(c => c[0] === 'widgetsWrite').map(c => JSON.parse(c[1].text)));
  const press = async (p, w) => { await p.evaluate(w => { window.__press = w; return T.widgetPress(); }, w); await p.waitForTimeout(250); };

  { const { ctx, p } = await open('ios'); ok(await p.evaluate(() => !window.__calls.some(c => /^widgets/.test(c[0]))), 'no other shell is asked about widgets'); await ctx.close(); }

  const { ctx, p } = await open('android');
  let w = await written(p);
  ok(w.length === 1 && w[0].own === false && !w[0].needs && !w[0].sky, 'the sample is not reported as your work: ' + JSON.stringify(w));
  await press(p, 'app'); ok(await p.evaluate(() => !T.sheetOpen() || !!document.querySelector('.ws-choice')), 'a press on a widget that is not set up opens the app');
  await p.evaluate(() => { T.closeDialog(); T.ws.startEmpty(); }); await p.waitForLoadState('load'); await p.waitForTimeout(1500);
  w = (await written(p)).pop(); ok(w.own && w.needs.n === 0 && w.plan.n === 0 && w.dates.n === 0 && w.measures === null, 'an empty workspace is reported as empty');

  await p.evaluate(() => {
    const day = 864e5, at = n => window.ORRERY_FILES.stamp(new Date(Date.now() + n * day));
    T.ws.upsert('task', { id: 'g1', kind: 'gate', title: 'Choose the ferry timetable', p: '', lane: 'build', status: 'ready', agent: 'you', owner: 'you', real: true });
    T.ws.upsert('task', { id: 't1', kind: 'task', title: 'Draw the harbour map', p: '', lane: 'build', status: 'doing', agent: 'you', owner: 'you', real: true });
    T.ws.upsert('date', { id: 'd1', title: 'Lantern night', at: at(4), lane: 'release', hard: true, committed: true, ladder: [1], p: '', by: ['g1'], real: true });
    T.importMetricsText(JSON.stringify([{ day: window.ORRERY_FILES.day(), key: 'steps', v: 6240, src: 'import:garmin' }]), 'x.json');
  });
  await p.waitForTimeout(1200); const all = await written(p); w = all[all.length - 1];
  ok(all.length <= 3, 'four changes in a row go out together: ' + all.length);
  ok(w.needs.n === 1 && w.needs.list[0].t === 'Choose the ferry timetable' && w.needs.list[0].at > Date.now(), 'the decision that waits, with the day it is needed by');
  ok(w.plan.n === 2 && w.plan.cap > 0 && w.plan.list.some(x => x.k === 'gate'), 'the day\u2019s plan: ' + JSON.stringify(w.plan)); ok(w.dates.n === 1 && w.dates.list[0].open === 1, 'the date and what is open for it');
  ok(w.board.doing === 1 && w.board.ready === 1, 'the board'); ok(w.measures.list[0].v === '6,240' && w.fortnight.src === 'Garmin' && w.fortnight.days[13] === 6240 && w.fortnight.days[0] === -1, 'the measures');
  await p.evaluate(() => { T.emit('tasks'); T.emit('plan'); T.emit('sync'); }); await p.waitForTimeout(1000); ok((await written(p)).length === all.length, 'nothing goes out when nothing it says has changed');
  await p.evaluate(() => T.setLens('n:build')); await p.evaluate(() => T.emit('plan')); await p.waitForTimeout(1000); ok((await written(p)).length === all.length, 'the lens is a way of looking, not a change'); await p.evaluate(() => T.setLens(null));

  const at = () => p.evaluate(() => ({ v: T.S.view, sheet: T.sheetOpen() ? document.querySelector('.sheet.ws h2').textContent : '', lean: T.isLeanBack(), ask: T.askOpen(), run: T.focusRunning(), y: scrollY }));
  const top = sel => p.evaluate(s => Math.round(document.querySelector(s).getBoundingClientRect().top), sel);
  await press(p, 'board'); ok((await at()).v === 'board', 'Board opens the board'); await press(p, 'time'); ok((await at()).v === 'time', 'a date opens the dates');
  await press(p, 'needs'); ok((await at()).v === 'today' && await top('.sec-needs') < 700, 'Needs you opens on what needs you'); await press(p, 'measures'); ok((await at()).v === 'today' && await top('#m-widgets') < 700, 'the measures open on the day\u2019s measures');
  await press(p, 'focus'); ok(await top('#m-focus') < 700 && !(await at()).run, 'Focus opens on the clock and starts nothing');
  await press(p, 'start'); ok((await at()).run, 'Start a block starts one'); await press(p, 'start'); ok((await at()).run, 'and a second press does not stop it'); await p.evaluate(() => T.toggleFocus());
  await press(p, 'sky'); ok((await at()).lean, 'the sky leans back'); await press(p, 'today'); ok(!(await at()).lean && (await at()).v === 'today', 'and the plan leans in');
  await p.evaluate(() => T.openAsk('')); await press(p, 'task'); ok((await at()).sheet === 'A new task' && !(await at()).ask, 'Task opens its form, over whatever was open'); await press(p, 'date'); ok((await at()).sheet === 'A new date', 'an untouched form gives way to the next');
  await p.fill('.ws-form textarea >> nth=0', 'half a thought'); await press(p, 'board'); ok((await at()).sheet === 'A new date' && await p.inputValue('.ws-form textarea >> nth=0') === 'half a thought', 'one with words in it stays'); await p.evaluate(() => T.closeDialog());
  await p.evaluate(() => T.setView('today')); for (const x of ['Board', 'board:1', 'javascript:alert(1)', '']) await press(p, x); ok((await at()).v === 'today', 'a word that is not on the list opens nothing');
  // a press that started the app: the page asks for it by itself
  await ctx.addInitScript(() => { window.__press = 'board'; }); await p.reload(); await p.waitForTimeout(1500); ok((await at()).v === 'board', 'a press from a cold start arrives');
  ok(!errors.length, 'no error in the page' + (errors.length ? ': ' + errors[0] : ''));
  await b.close(); process.exit(fail ? 1 : 0);
})();
