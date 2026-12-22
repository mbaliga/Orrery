/* The sample's content: tasks, dates and notes for the same made-up person, set around today. All of it is invented. */
window.TRACKER_SEED = (function () {
  'use strict';
  function at(days, h, m) { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, h == null ? 12 : h, m || 0).toISOString(); }
  function day(n) { var d = new Date(); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return d.getFullYear() + '-' + (d.getMonth() < 9 ? '0' : '') + (d.getMonth() + 1) + '-' + (d.getDate() < 10 ? '0' : '') + d.getDate(); }
  // id, title, project, lane, status, who, then anything else
  function T(id, title, p, lane, status, agent, o) { var t = { id: id, title: title, p: p, lane: lane, status: status, agent: agent || 'you' }; Object.keys(o || {}).forEach(function (k) { t[k] = o[k]; }); if (t.kind === 'gate') t.owner = 'you'; return t; }
  var tasks = [
    T('g-name', 'Choose the name on the shop sign', 'p1', 'release', 'ready', 'you', { kind: 'gate', stalled: '9 days' }),
    T('g-test', 'Walk the harbour with the test build', 'p1', 'release', 'ready', 'you', { kind: 'gate', by: ['t-quarter'] }),
    T('g-price', 'Decide whether the chart pack costs anything', 'p12', 'release', 'backlog', 'you', { kind: 'gate' }),
    T('t-quarter', 'Round every tide to the quarter hour', 'p1', 'build', 'review', 'claude-sonnet', { also: ['p4'] }),
    T('t-shots', 'Take the store pictures at low tide', 'p1', 'release', 'ready', 'you', { by: ['g-name'], note: 'Early light, from the north pier.\n\n- [ ] phone\n- [ ] tablet' }),
    T('t-listing', 'Write the store listing', 'p1', 'release', 'doing', 'you'),
    T('t-legend', 'Move the legend under the chart', 'p2', 'design', 'doing', 'you'),
    T('t-first', 'Make the first run shorter', 'p2', 'build', 'doing', 'claude-opus'),
    T('t-units', 'Explain the units once, not everywhere', 'p2', 'design', 'ready', 'you'),
    T('t-camera', 'Ask for the camera only when it is needed', 'p3', 'build', 'backlog', 'codex'),
    T('t-watch', 'Bigger numerals for wet hands', 'p4', 'design', 'ready', 'you'),
    T('t-links', 'Quieter links', 'p5', 'design', 'done', 'you', { at: day(-2), real: true }),
    T('t-contrast', 'Check every ink on every paper', 'p5', 'design', 'ready', 'claude-sonnet'),
    T('t-log2', 'Read the new log format', 'p6', 'build', 'review', 'codex', { also: ['p8', 'p13'] }),
    T('t-probe', 'Solder the second probe', 'p6', 'admin', 'ready', 'you'),
    T('t-export', 'Export to a spreadsheet', 'p7', 'build', 'backlog', 'codex', { stalled: '29 days' }),
    T('t-draft', 'Keep the draft when the app closes', 'p8', 'build', 'done', 'claude-sonnet', { at: day(-4), real: true }),
    T('t-window', 'Remember where the window was', 'p8', 'build', 'ready', 'claude-sonnet'),
    T('t-front', 'A smaller front page', 'p9', 'publish', 'doing', 'you'),
    T('t-essay', 'Full draft of the essay on slack water, 1,800 words', 'p10', 'publish', 'ready', 'you'),
    T('t-figures', 'Redraw the three figures', 'p10', 'publish', 'backlog', 'you', { by: ['t-essay'] }),
    T('t-abstract', 'Abstract, 400 words', 'p11', 'research', 'ready', 'you', { slipped: '6 days' }),
    T('t-refs', 'Find the 1911 survey', 'p11', 'research', 'backlog', 'you'),
    T('t-refund', 'Answer the two refund questions', 'p12', 'admin', 'ready', 'you'),
    T('t-fuzz', 'Feed the logbook nonsense and see', 'p13', 'build', 'backlog', 'claude-sonnet'),
    T('t-frame', 'Cut the frame for the wall chart', 'p14', 'admin', 'backlog', 'you')
  ];
  function D(id, title, days, h, lane, p, o) { var s = { id: id, title: title, lane: lane, at: at(days, h), hard: false, p: p, ladder: [1] }; Object.keys(o || {}).forEach(function (k) { s[k] = o[k]; }); return s; }
  var schedule = [
    D('s-shop', 'Alder opens in the shop', 19, 10, 'release', 'p1', { hard: true, committed: true, ladder: [14, 7, 3, 1], early: 2, by: ['t-shots', 't-listing', 'g-test'], send: [['The store pictures', 't-shots'], ['The listing', 't-listing'], ['A test build that has been outside', 'g-test']] }),
    D('s-call', 'Abstract due for the coastal meeting', 33, 17, 'research', 'p11', { hard: true, committed: true, ladder: [28, 14, 7, 3, 1], early: 2, where: 'by the web form', by: ['t-abstract', 't-refs'], send: [['Abstract, 400 words', 't-abstract'], ['One figure', '']] }),
    D('s-essay', 'The essay on slack water', 11, 9, 'publish', 'p10', { minor: 'M', by: ['t-essay', 't-figures'], send: [['The essay', 't-essay'], ['Three figures', 't-figures']] }),
    D('s-letter', 'Letter to the readers', 3, 9, 'publish', 'p9', { minor: 'N', send: [['The letter', '']] }),
    D('s-letter2', 'Letter to the readers', 31, 9, 'publish', 'p9', { minor: 'N' }),
    D('s-front', 'The new front page', 6, 15, 'release', 'p9', { by: ['t-front'] }),
    D('s-fair', 'Table at the winter fair', 52, 8, 'release', 'p14', { hard: true, committed: false, ladder: [14, 7, 2], by: ['t-frame'] }),
    D('s-watch', 'Damson on the watch', 74, 12, 'release', 'p4', { by: ['t-watch', 't-quarter'] }),
    D('s-log', 'Logbook 2', 27, 12, 'release', 'p13', { by: ['t-log2', 't-fuzz'] }),
    D('s-talk', 'Talk at the sailing club', 97, 19, 'research', 'p11', { hard: true, committed: true, ladder: [28, 14, 7, 1], where: 'the club house', send: [['Slides', '']] }),
    D('s-old', 'Nutmeg, the autumn update', -12, 12, 'release', 'p12', {})
  ];
  return {
    tracks: [['build', 'Build'], ['design', 'Design'], ['release', 'Release'], ['research', 'Research'], ['publish', 'Publish'], ['admin', 'Admin']],
    tasks: tasks, schedule: schedule, undated: [['A boat', 'Undated on purpose.', 'p14']],
    pulse: { days: [2, 5], hourIst: 9, from: day(-40), to: day(38), off: [], title: 'A short post', p: 'p9' }, sprint: { from: day(-40), to: day(38), label: 'The winter stretch' },
    pages: {}, repoOwner: '', aliases: {},
    ambitions: {
      p1: 'Tide times for one harbour at a time, readable at arm\u2019s length in the rain.', p2: 'The same tides on the web, with a chart you can hand to somebody.', p3: 'Photograph a tide board and have it read.', p4: 'The next high water, on a wrist.',
      p5: 'One set of inks, papers and type for everything else here.', p6: 'A home-made tide gauge that writes its own log.', p7: 'Look through ten years of logs without a spreadsheet.', p8: 'A notebook for the bench that never loses a page.',
      p9: 'Where the writing lives.', p10: 'Essays about water that is neither coming nor going.', p11: 'What the old surveys got right.', p12: 'Wallpaper that follows the tide. Finished, and looked after.', p13: 'The log format the others share.', p14: 'A chart for the wall, cut by hand.' },
    earlier: 'Nutmeg went out in the summer', chains: ['s-shop', 's-call', 's-essay', 's-log', 's-watch'],
    notes: [
      { id: 'n1', text: 'A tide table is a promise about water, so say how sure it is', tag: 'writing', pin: true, at: day(-21) },
      { id: 'n2', text: 'Two inks are enough if the paper does some of the work', tag: 'p5', at: day(-17) },
      { id: 'n3', text: 'Ask the harbour master what people actually ring up about', tag: 'idea', pin: true, at: day(-12) },
      { id: 'n4', text: 'A link should look like a place to go, not a warning', tag: 'p5', at: day(-9) },
      { id: 'n5', text: 'Nobody reads the units twice', tag: 'design', at: day(-8) },
      { id: 'n6', text: 'The gauge drifts when the sun reaches the box', tag: 'p6', at: day(-6) },
      { id: 'n7', text: 'Start the essay at the hour when nothing moves', tag: 'p10', at: day(-5) },
      { id: 'n8', text: 'People kept the wallpaper for the colour of dusk, not the tide', tag: 'p12', at: day(-3) },
      { id: 'n9', text: 'What would this look like if it were quiet?', tag: 'idea', at: day(-1) }
    ],
    completion: [{ p: 'p1', label: 'Shop checklist', v: 0.7 }, { p: 'p9', label: 'New front page', v: 0.45 }, { p: 'p13', label: 'Logbook 2', v: 0.6 }],
    throughput: { opened: [5, 7, 4, 8, 6, 5, 7, 6], closed: [3, 5, 5, 6, 7, 4, 6, 5], cycleDays: 3.2 },
    sounds: [{ id: 'none', name: 'Silence', kind: 'none', median: 34, n: 6 }, { id: 'brown', name: 'Brown noise', kind: 'gen', median: 46, n: 8 }, { id: 'pink', name: 'Pink noise', kind: 'gen', median: 38, n: 3 }, { id: 'rain', name: 'Rain', kind: 'gen', median: 41, n: 5 }, { id: 'drone', name: 'Drone', kind: 'gen', median: 29, n: 2 }],
    blocks: [[9.5, 46], [11, 38], [15.25, 50]],
    agentRoles: { you: 'design, writing, the harbour', 'claude-sonnet': 'builder', 'claude-opus': 'builder', codex: 'builder' }
  };
})();
