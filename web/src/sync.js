/* Keeping the workspace on this device and the one in your repository the same.
   The device's copy is always whole and always works; the repository is met when there is a network and a token. For each
   file the last version both sides agreed on is remembered, so what you did offline is simply what differs from it, and
   that is the queue: nothing is lost if the page closes. A round is: read the list of files, take in what changed there,
   merge what changed on both sides field by field, keep a real conflict for you to settle, then send what is left as one
   commit made on top of what was just read. If the repository moved meanwhile the write is refused and the round is made
   again on the fresh files. Pure: the state, the files' format and the host are handed in (scan/synctest.js). */
(function (root) {
  'use strict';
  var F = typeof module !== 'undefined' && module.exports ? require('./wsfiles.js') : root.ORRERY_FILES;

  // state: {files: {path: text}, base: {path: {s: sha, t: text when it differs from files[path]}}, conflicts, held, last}
  function fresh() { return { files: {}, base: {}, conflicts: {}, held: {}, last: { ok: null, err: null, code: null, until: 0 } }; }
  function baseText(st, p) { var b = st.base[p]; return b ? (b.t !== undefined ? b.t : st.files[p]) : undefined; }
  function setBase(st, p, sha, text) { st.base[p] = { s: sha }; if (st.files[p] !== text) st.base[p].t = text; }
  // change a file on the device; its agreed version is kept beside it from the first change on
  function put(st, p, text) {
    var old = st.files[p]; if (old === text) return false;
    var b = st.base[p]; if (b && b.t === undefined && old !== undefined) b.t = old;
    if (text === null || text === undefined) delete st.files[p]; else st.files[p] = text;
    if (b && b.t !== undefined && b.t === st.files[p]) delete b.t;
    if (st.held[p]) delete st.held[p];
    return true;
  }
  function dirty(st, p) { var b = st.base[p], f = st.files[p]; if (!b) return f !== undefined; return f === undefined || (b.t !== undefined && b.t !== f); }
  function changes(st) {
    var all = {}, out = []; Object.keys(st.files).forEach(function (p) { all[p] = 1; }); Object.keys(st.base).forEach(function (p) { all[p] = 1; });
    Object.keys(all).forEach(function (p) { if (p !== 'scan/constellation.json' && dirty(st, p)) out.push(p); });
    return out.sort(function (a, b) { return (a === 'orrery.json' ? 0 : 1) - (b === 'orrery.json' ? 0 : 1) || (a < b ? -1 : 1); });
  }
  function waiting(st) { return changes(st).filter(function (p) { return !st.conflicts[p] && !st.held[p]; }); }

  // take in one file's version from the repository. Gives 'taken', 'merged', 'same' or 'conflict'.
  function takeIn(st, p, sha, theirs) {
    var mine = st.files[p], base = baseText(st, p), old = st.conflicts[p];
    if (theirs === null) {                                              // it is gone there
      if (mine === undefined) { delete st.base[p]; delete st.conflicts[p]; return 'same'; }
      if (!dirty(st, p)) { delete st.files[p]; delete st.base[p]; delete st.conflicts[p]; return 'taken'; }
      st.conflicts[p] = { kind: 'gone', at: Date.now() }; return 'conflict';
    }
    if (mine === theirs) { st.base[p] = { s: sha }; delete st.conflicts[p]; return 'same'; }
    if (mine === undefined && !st.base[p]) { st.files[p] = theirs; st.base[p] = { s: sha }; return 'taken'; }
    if (mine === undefined) {                                           // taken out here, changed there
      if (theirs === base) { setBase(st, p, sha, theirs); return 'same'; }
      st.conflicts[p] = { kind: 'removed', theirs: theirs, at: Date.now() }; setBase(st, p, sha, theirs); return 'conflict';
    }
    if (st.base[p] && !dirty(st, p)) { st.files[p] = theirs; st.base[p] = { s: sha }; return 'taken'; }
    if (/^ledger\//.test(p)) { st.files[p] = F.union(mine, theirs); setBase(st, p, sha, theirs); return 'merged'; }
    if (p === 'scan/constellation.json') { st.files[p] = theirs; st.base[p] = { s: sha }; return 'taken'; }
    if (p === 'orrery.json') {                                          // the manifest merges key by key; a key both changed is theirs, being the shared one
      var o = tryJson(base), a = tryJson(mine), b = tryJson(theirs);
      if (b) { if (a && o) Object.keys(a).forEach(function (k) { if (!F.same(a[k], o[k]) && F.same(b[k], o[k])) b[k] = a[k]; }); st.files[p] = JSON.stringify(b, null, 2) + '\n'; if (F.same(b, tryJson(theirs))) st.files[p] = theirs; }
      setBase(st, p, sha, theirs); return 'merged';
    }
    var m = F.merge(base === undefined ? null : base, mine, theirs);
    st.files[p] = m.text; setBase(st, p, sha, theirs);
    var still = m.conflicts.concat((old && old.fields || []).filter(function (c) { return !m.conflicts.some(function (x) { return x.field === c.field; }); }));
    if (still.length) { st.conflicts[p] = { kind: 'fields', fields: still, at: Date.now() }; return 'conflict'; }
    return 'merged';
  }
  function tryJson(t) { try { var j = JSON.parse(t); return j && typeof j === 'object' && !Array.isArray(j) ? j : null; } catch (e) { return null; } }

  // settle a conflict. picks: {field: 'mine'|'theirs'} for fields; 'mine'|'theirs' for a file taken out on one side.
  // What was not chosen goes to the ledger, so it can still be found.
  function settle(st, p, picks, now) {
    var c = st.conflicts[p], lost = {}; if (!c) return false;
    now = now || new Date();
    if (c.kind === 'fields') {
      c.fields.forEach(function (f) { lost[f.field] = picks[f.field] === 'theirs' ? f.mine : f.theirs; if (lost[f.field] === undefined) lost[f.field] = null; });
      var t = F.choose(st.files[p], c.fields, picks); delete st.conflicts[p]; put(st, p, t);
    } else if (c.kind === 'removed') {
      delete st.conflicts[p];
      if (picks === 'theirs') put(st, p, c.theirs); else lost.file = c.theirs;
    } else {
      delete st.conflicts[p];
      if (picks === 'theirs') { lost.file = st.files[p]; delete st.files[p]; delete st.base[p]; } else delete st.base[p];   // kept: it goes back as a new file
    }
    var lp = 'ledger/' + F.day(now).slice(0, 7) + '.jsonl', line = JSON.stringify({ at: F.stamp(now), kind: 'not_chosen', path: p, was: lost }) + '\n';
    if (Object.keys(lost).length) put(st, lp, (st.files[lp] || '') + line);
    return true;
  }

  // the words of a commit: what a person would write
  function title(p, text) { var r = text == null ? null : F.read(p, text), t = r && !r.bad ? r.title || r.text || r.name || '' : ''; return t.length > 60 ? t.slice(0, 58) + '\u2026' : t; }
  function message(st, ps) {
    function one(p) {
      var k = F.kindOf(p), now = st.files[p], was = baseText(st, p);
      if (!k) return p === 'orrery.json' ? (st.base[p] ? 'workspace: settings' : 'workspace: start') : p.indexOf('ledger/') === 0 ? 'ledger' : p;
      if (now === undefined) return 'remove ' + k.kind + ': ' + title(p, was);
      if (!st.base[p]) return 'add ' + k.kind + ': ' + title(p, now);
      if (k.kind === 'task') { var a = F.read(p, was || ''), b = F.read(p, now); if (a.status !== b.status) return 'task \u2192 ' + b.status + ': ' + title(p, now); }
      return k.kind + ': ' + title(p, now);
    }
    if (ps.length === 1) return one(ps[0]);
    var main = ps.filter(function (p) { return p.indexOf('ledger/') !== 0; }), list = main.length ? main : ps;
    if (list.length === 1) return one(list[0]);
    return list.length + ' changes from Orrery\n\n' + list.slice(0, 40).map(function (p) { return '- ' + one(p); }).join('\n') + (list.length > 40 ? '\n- and ' + (list.length - 40) + ' more' : '');
  }

  // run fn over items, a few at a time
  function each(items, n, fn) {
    var i = 0, err = null;
    function next() { if (err || i >= items.length) return Promise.resolve(); var x = items[i++]; return fn(x).then(next, function (e) { err = err || e; }); }
    var ws = []; for (var k = 0; k < Math.min(n, items.length); k++) ws.push(next());
    return Promise.all(ws).then(function () { if (err) throw err; });
  }

  // one round. opts: {allowDeletes, now, onStep, author}. Resolves to {taken, merged, sent, conflicts, held}; rejects with a HostError.
  function round(st, host, opts) {
    opts = opts || {};
    var out = { taken: 0, merged: 0, sent: 0, gone: 0, changed: [] }, tries = 0;
    function pull() {
      return host.list().then(function (l) {
        var there = {}, get = [], lost = [];
        Object.keys(l.files).forEach(function (p) { if (F.managed(p)) there[p] = l.files[p]; });
        if (!there['orrery.json'] && st.base['orrery.json']) throw Object.assign(new Error('The workspace is no longer in this repository (there is no orrery.json). Nothing was changed on this device.'), { code: 'vanished' });
        Object.keys(there).forEach(function (p) { var b = st.base[p]; if (!b || b.s !== there[p]) get.push(p); });
        Object.keys(st.base).forEach(function (p) { if (!there[p]) lost.push(p); });
        // a great many files gone at once is more likely a mistake there than a wish; ask before following it
        var clean = lost.filter(function (p) { return !dirty(st, p); });
        if (!opts.allowDeletes && clean.length > 10 && clean.length > Object.keys(st.base).length / 3) throw Object.assign(new Error(clean.length + ' files are gone from the repository. They are still on this device.'), { code: 'manygone', n: clean.length });
        return each(get, 6, function (p) {
          var known = st.files[p] !== undefined && F.blobSha(st.files[p]) === there[p];
          return (known ? Promise.resolve(st.files[p]) : host.read(p, there[p])).then(function (t) { note(p, takeIn(st, p, there[p], t)); });
        }).then(function () { lost.forEach(function (p) { var r = takeIn(st, p, null, null); if (r === 'taken') out.gone++; note(p, r); }); return l; });
      });
    }
    function note(p, r) { if (r === 'taken') out.taken++; if (r === 'merged') out.merged++; if (r !== 'same') out.changed.push(p); }
    function push(l) {
      var ps = waiting(st).filter(function (p) { var t = st.files[p], s = t === undefined ? null : F.secretIn(t); if (s) { st.held[p] = 'It holds ' + s + '. Take it out and it will be sent.'; return false; } return true; });
      if (!ps.length) return Promise.resolve();
      if (l.empty) ps = [ps[0]];                                        // the first file makes the branch; the rest follow as one commit
      var sent = ps.map(function (p) { return { path: p, text: st.files[p] === undefined ? null : st.files[p], sha: st.base[p] && st.base[p].s }; }), msg = message(st, ps);
      var act = sent.length === 1 ? host.put(sent[0].path, sent[0].text, sent[0].sha, msg) : host.commit(sent, l.head, msg);
      return act.then(function () {
        sent.forEach(function (c) { if (c.text === null) { delete st.base[c.path]; } else setBase(st, c.path, F.blobSha(c.text), c.text); });
        out.sent += sent.length;
        if (l.empty) return host.list().then(push);
      });
    }
    function go() {
      return pull().then(push).catch(function (e) {
        if (e && e.code === 'stale' && ++tries < 5) return new Promise(function (r) { setTimeout(r, opts.wait === undefined ? 200 * tries * tries : opts.wait); }).then(go);
        throw e;
      });
    }
    return go().then(function () {
      st.last = { ok: (opts.now || new Date()).toISOString(), err: null, code: null, until: 0 };
      out.conflicts = Object.keys(st.conflicts).length; out.held = Object.keys(st.held).length;
      return out;
    }, function (e) {
      st.last = { ok: st.last.ok, err: e && e.message || 'Something went wrong.', code: e && e.code || 'error', until: e && e.until || 0 };
      e.changed = out.changed; throw e;
    });
  }

  // the state in plain words. on: is a repository connected; can: is there a token for it in this session
  function describe(st, on, can, online, busy) {
    var n = waiting(st).length, c = Object.keys(st.conflicts).length, h = Object.keys(st.held).length, w = n ? n + (n === 1 ? ' change' : ' changes') + ' waiting' : '';
    if (!on) return { short: 'On this device', long: 'Kept on this device only. Connect a repository of yours to have it elsewhere too.', tone: 'local' };
    if (c) return { short: c + (c === 1 ? ' conflict' : ' conflicts'), long: 'Changed here and in the repository. Choose which to keep; nothing is overwritten until you do.', tone: 'ask' };
    if (!can) return { short: 'Token needed', long: 'Type your passphrase, or paste the token again, to sync.' + (w ? ' ' + cap(w) + '.' : ''), tone: 'ask' };
    if (busy) return { short: 'Syncing', long: 'Reading and writing your repository.', tone: 'busy' };
    if (!online || st.last.code === 'offline') return { short: 'Offline' + (n ? ', ' + n + ' waiting' : ''), long: (st.last.code === 'offline' && online ? st.last.err + ' ' : 'No network. ') + (w ? cap(w) + '; they go when you are back.' : 'Everything is up to date as of the last sync.'), tone: 'wait' };
    if (st.last.code === 'limit') return { short: 'Waiting', long: st.last.err + (w ? ' ' + cap(w) + '.' : ''), tone: 'wait' };
    if (st.last.err) return { short: 'Not synced', long: st.last.err + (w ? ' ' + cap(w) + '.' : ''), tone: 'ask' };
    if (h) return { short: h + ' held back', long: h + (h === 1 ? ' file was' : ' files were') + ' not sent, because it seems to hold a key or a password.', tone: 'ask' };
    if (n) return { short: n + ' waiting', long: cap(w) + '.', tone: 'wait' };
    return { short: 'Synced', long: 'The same here and in your repository.', tone: 'ok' };
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  var API = { fresh: fresh, put: put, dirty: dirty, changes: changes, waiting: waiting, takeIn: takeIn, settle: settle, message: message, round: round, describe: describe, baseText: baseText };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.ORRERY_SYNC = API;
})(typeof window !== 'undefined' ? window : this);
