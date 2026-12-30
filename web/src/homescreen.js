/* The phone's home screen widgets (docs/WIDGETS.md). Android draws them with this page closed, so the page leaves a short
   summary behind whenever something it says has changed: what waits for you, the day's plan, the dates ahead, the board in
   counts, the projects as a sky without names, focus blocks and the day's measures. It goes to the app around the page and
   no further. The other way round, a press on a widget arrives here as one word from a fixed list. The summary is pure and
   runs in node too (scan/homescreentest.js). */
(function () {
  'use strict';
  var MOST = 12, MARKS = 60, DAY = 864e5;
  // every place a widget can open; anything else is ignored
  var PLACES = ['app', 'needs', 'today', 'time', 'board', 'sky', 'focus', 'start', 'measures', 'task', 'date', 'note'];

  function line(s) { s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return s.length > 120 ? s.slice(0, 119).trim() + '\u2026' : s; }
  function ms(at) { var t = at ? new Date(at).getTime() : 0; return t > 0 ? t : 0; }
  function one(n) { return Math.round((+n || 0) * 10) / 10; }

  /* f: { own, now, gates: [{title, soon}], plan: {day, used, cap, items: [{title, kind, due}]}, dates: [{title, at, open}],
          tasks: [{status}], projects: [{group, open, doing}], blocks: [{at, min}], measures: {day, list: [{key, text}]},
          fortnight: {key, src, days: [{day, v}], day, to, text} }
     Without a workspace of your own there is nothing to say: the sample's invented work never leaves the page. */
  function summary(f) {
    var out = { v: 1, own: !!f.own };
    if (f.own) {
      var gates = f.gates || [], dates = (f.dates || []).filter(function (d) { return ms(d.at) > f.now; }).sort(function (a, b) { return ms(a.at) - ms(b.at); }), n = { doing: 0, review: 0, ready: 0, backlog: 0 };
      (f.tasks || []).forEach(function (t) { if (t.status in n) n[t.status]++; });
      out.needs = { n: gates.length, list: gates.slice(0, MOST).map(function (g) { return { t: line(g.title), at: ms(g.soon) }; }) };
      out.plan = f.plan ? { day: f.plan.day, used: one(f.plan.used), cap: one(f.plan.cap), n: f.plan.items.length, list: f.plan.items.slice(0, MOST).map(function (i) { return { t: line(i.title), k: i.kind, at: ms(i.due) }; }) } : null;
      out.dates = { n: dates.length, list: dates.slice(0, MOST).map(function (d) { return { t: line(d.title), at: ms(d.at), open: d.open || 0 }; }) };
      out.board = n;
      var ps = (f.projects || []).slice().sort(function (a, b) { return b.open - a.open; });
      out.sky = { n: ps.length, open: n.doing + n.review + n.ready + n.backlog, list: ps.slice(0, MARKS).map(function (p) { return { g: p.group, n: p.open, on: !!p.doing }; }) };
    }
    out.focus = (f.blocks || []).filter(function (b) { return ms(b.at) > f.now - 2 * DAY; }).slice(-40).map(function (b) { return { at: ms(b.at), min: Math.round(b.min) }; });
    var m = f.measures, t = f.fortnight;
    out.measures = m && m.list.length ? { day: m.day, list: m.list.map(function (x) { return { k: x.key, v: String(x.text) }; }) } : null;
    out.fortnight = t && t.days.some(function (d) { return d.v != null; }) ? { k: t.key, v: String(t.text), src: line(t.src), day: t.day, to: t.to, days: t.days.map(function (d) { return d.v == null ? -1 : one(d.v); }) } : null;
    return out;
  }
  // where a figure came from, as people write it
  function source(s) { s = String(s || '').replace('import:', ''); return s === 'csv' || s === 'json' ? 'a file' : s === 'orrery' ? s : s.replace(/-/g, ' ').replace(/\b[a-z]/g, function (x) { return x.toUpperCase(); }); }
  function place(what) { return PLACES.indexOf(what) >= 0 ? what : ''; }

  var core = { summary: summary, place: place, source: source, PLACES: PLACES };
  if (typeof module !== 'undefined' && module.exports) { module.exports = core; return; }

  var T = window.T, G = T.G, S = T.S, SEED = T.SEED, last = '', timer = 0;

  // ---------------------------------------------------------------- what the page knows, without the lens
  function facts() {
    var own = T.ws.on() || T.userDataActive() || !(window.ORRERY_BUILD || {}).sample, f = { own: own, now: Date.now(), blocks: T.focusLog() };
    if (own) {
      f.tasks = T.tasks;
      f.gates = T.tasks.filter(function (t) { return t.kind === 'gate' && t.status !== 'done' && t.owner === 'you'; }).map(function (g) { return { title: g.title, soon: T.soonestDownstream(g.id), frees: T.frees(g.id) }; })
        .sort(function (a, b) { return (a.soon || 9e15) - (b.soon || 9e15) || b.frees - a.frees; });
      var p = T.plan(), d = p.days[0];
      f.plan = { day: p.today, used: d.used, cap: d.cap, items: d.items.map(function (x) { return { title: x.it.title, kind: x.it.kind, due: x.it.due }; }) };
      f.dates = SEED.schedule.map(function (s) { return { title: s.title, at: s.at, open: T.openBlockers(s).length }; });
      var groups = {}, k = 0;
      f.projects = G.projects.map(function (q) {
        if (!(q.cluster in groups)) groups[q.cluster] = k++;
        return { group: groups[q.cluster], open: T.openIn(q.id), doing: T.tasks.some(function (t) { return t.status === 'doing' && (t.p === q.id || (t.also || []).indexOf(q.id) >= 0); }) };
      });
    }
    // the measures you chose for the page, on the newest day that has any; the first of them over fourteen days
    var keys = T.widgetList(), day = '';
    keys.forEach(function (key) { T.metricSeries(key, 14).forEach(function (r) { if (r.v != null && r.day > day) day = r.day; }); });
    if (day) f.measures = { day: day, list: keys.filter(function (key) { return T.metricGet(day, key); }).map(function (key) { return { key: key, text: T.METRICS[key].fmt(T.metricGet(day, key).v) }; }) };
    for (var i = 0; i < keys.length; i++) {
      var days = T.metricSeries(keys[i], 14), got = days.filter(function (r) { return r.v != null; }).pop(); if (!got) continue;
      f.fortnight = { key: keys[i], days: days, day: got.day, to: days[13].day, text: T.METRICS[keys[i]].fmt(got.v), src: source(got.src) }; break;
    }
    return f;
  }

  function send() {
    clearTimeout(timer); timer = 0;
    if (window.ORRERY_WS_ERR || (T.isVisitor && T.isVisitor())) return;   // what could not be read is not reported as gone
    var text; try { text = JSON.stringify(summary(facts())); } catch (e) { return; }
    if (text === last) return;
    last = text;
    T.shell.call('widgetsWrite', { text: text }).catch(function () { last = ''; });
  }
  function soon() { if (!timer) timer = setTimeout(send, 700); }

  // ---------------------------------------------------------------- a press on a widget
  function toSection(sel) { T.setView('today', true); setTimeout(function () { var e = T.$(sel); if (T.shown(e)) e.scrollIntoView({ block: 'start' }); }, 60); }
  function go(what) {
    what = place(what); if (!what || (T.isVisitor && T.isVisitor())) return;
    // a form with words in it is not thrown away for a press on the home screen
    if (T.sheetOpen()) { T.leaveDialog(); if (T.sheetOpen()) return; }
    if (what === 'app') return;
    T.closePop();
    if (T.settingsOpen()) T.closeSettings();
    if (T.askOpen()) T.closeAsk();
    if (T.bodyOpen()) T.closeBody();
    if (T.mapOpen()) T.closeMap();
    if (T.yearOpen()) T.closeYear();
    if (what === 'sky') { if (!T.isLeanBack()) T.leanBack(false); return; }
    if (T.isLeanBack()) T.leanIn(true);
    if (what === 'needs') toSection('.sec-needs');
    else if (what === 'today' || what === 'time' || what === 'board') T.setView(what);
    else if (what === 'measures') toSection('#m-widgets');
    else if (what === 'focus' || what === 'start') { toSection('#m-focus'); if (what === 'start' && !T.focusRunning()) T.toggleFocus(); }
    else T.edit(what);
  }
  T.widgetPress = function () { return T.shell.call('widgetsPress').then(function (r) { go(r && r.what); }, function () {}); };

  T.initHomescreen = function () {
    if (T.shell.platform !== 'android') return;
    ['tasks', 'dates', 'plan', 'sync', 'metrics', 'focus'].forEach(function (ev) { T.on(ev, soon); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') send(); else soon(); });
    soon();
    T.widgetPress();
  };
})();
