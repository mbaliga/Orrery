/* The workspace as files: one Markdown file with front matter for each task, note, date and project, plus a manifest.
   This file is the format and nothing else: it reads and writes the files, turns them into what the page draws and back,
   and merges two versions of one file field by field. It touches no storage, no network and no page, so node tests it
   (scan/wsfilestest.js). A field it does not know is kept exactly as it was written, and so is the order of the file. */
(function (root) {
  'use strict';
  var STATUS = ['backlog', 'ready', 'doing', 'review', 'done'];
  var DATE_LANES = ['release', 'research', 'publish'];
  var LANES = [['build', 'Build'], ['design', 'Design'], ['release', 'Release'], ['research', 'Research'], ['publish', 'Publish'], ['admin', 'Admin']];
  var LADDER = [14, 7, 3, 1];
  var ORDER = {
    task: ['id', 'kind', 'title', 'project', 'lane', 'status', 'owner', 'due', 'blocked_by', 'also', 'issue', 'created', 'updated'],
    note: ['id', 'at', 'tag', 'pin', 'place', 'desk', 'tie', 'updated'],
    date: ['id', 'title', 'at', 'lane', 'project', 'hard', 'committed', 'ladder', 'send_early', 'sends', 'minor', 'where', 'blocked_by', 'updated'],
    project: ['id', 'name', 'cluster', 'repo', 'state', 'vis', 'tech', 'shared', 'platforms', 'updated']
  };
  var DIR = { task: 'tasks', note: 'notes', date: 'dates', project: 'projects' };

  // ---------------------------------------------------------------- the small part of YAML the files use
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function same(a, b) {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every(function (x, i) { return same(x, b[i]); });
    if (isObj(a) && isObj(b)) { var ka = Object.keys(a).sort(), kb = Object.keys(b).sort(); return same(ka, kb) && ka.every(function (k) { return same(a[k], b[k]); }); }
    return false;
  }
  function scalar(s) {
    s = s.trim();
    if (s === '' || s === '~' || s === 'null') return null;
    if (s === 'true') return true;
    if (s === 'false') return false;
    if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(s)) return Number(s);
    return s;
  }
  // one value on one line: a quoted string, a flow list or map, or plain text
  function flow(text) {
    var i = 0;
    function ws() { while (i < text.length && /\s/.test(text[i])) i++; }
    function quoted(q) {
      var out = ''; i++;
      while (i < text.length) {
        var c = text[i];
        if (q === '"' && c === '\\') {
          var n = text[i + 1], m;
          if (n === 'u' && (m = text.slice(i + 2, i + 6)).length === 4 && /^[0-9a-f]{4}$/i.test(m)) { out += String.fromCharCode(parseInt(m, 16)); i += 6; continue; }
          out += n === 'n' ? '\n' : n === 't' ? '\t' : n === 'r' ? '\r' : n === undefined ? '' : n; i += 2; continue;
        }
        if (c === q) { if (q === "'" && text[i + 1] === "'") { out += "'"; i += 2; continue; } i++; return out; }
        out += c; i++;
      }
      return out;
    }
    function plain(stop) { var s = i; while (i < text.length && stop.indexOf(text[i]) < 0) i++; return text.slice(s, i); }
    function value(stop) {
      ws();
      var c = text[i];
      if (c === '"' || c === "'") { var q = quoted(c); ws(); return q; }
      if (c === '[') {
        var arr = []; i++; ws();
        while (i < text.length && text[i] !== ']') { arr.push(value(',]')); ws(); if (text[i] === ',') { i++; ws(); } else if (text[i] !== ']') break; }
        i++; ws(); return arr;
      }
      if (c === '{') {
        var o = {}; i++; ws();
        while (i < text.length && text[i] !== '}') {
          var k = text[i] === '"' || text[i] === "'" ? quoted(text[i]) : plain(':,}').trim(); ws();
          if (text[i] === ':') { i++; o[k] = value(',}'); } else o[k] = null;
          ws(); if (text[i] === ',') { i++; ws(); } else if (text[i] !== '}') break;
        }
        i++; ws(); return o;
      }
      return scalar(stop ? plain(stop) : text.slice(i).replace(/\s+#.*$/, ''));
    }
    return value('');
  }
  function quote(s) { return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t') + '"'; }
  function str(v, inFlow) {
    if (v == null) return inFlow ? 'null' : '';
    if (typeof v === 'boolean' || typeof v === 'number') return String(v);
    if (Array.isArray(v)) return '[' + v.map(function (x) { return str(x, true); }).join(', ') + ']';
    if (isObj(v)) return '{' + Object.keys(v).map(function (k) { return (/^[\w-]+$/.test(k) ? k : quote(k)) + ': ' + str(v[k], true); }).join(', ') + '}';
    v = String(v);
    // other readers take more words and numbers than ours does (yes, 012, 12:30), so those are quoted too
    var odd = v === '' || /^(~|y|n|yes|no|on|off|true|false|null)$/i.test(v) || /^[-+]?[.\d][\d_.,]*(e[-+]?\d+)?$/i.test(v) || /^0[xob]/i.test(v) || /^[-+]?\d+(:\d+)+$/.test(v) || v !== v.trim() || typeof scalar(v) !== 'string' || /^[\-?:,\[\]{}#&*!|>'"%@`]/.test(v) || /[\n\r\t]/.test(v) || /:\s|:$|\s#/.test(v) || (inFlow && /[,\[\]{}:]/.test(v));
    return odd ? quote(v) : v;
  }
  // a file: its front matter as ordered entries that remember how they were written, and the body
  function parse(text) {
    text = String(text == null ? '' : text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    var m = text.match(/^---[ \t]*\n([\s\S]*?)(?:\n)?---[ \t]*(?:\n|$)/), doc = { has: !!m, entries: [], val: {}, body: m ? text.slice(m[0].length) : text };
    if (!m) return doc;
    var lines = m[1].split('\n'), cur = null;
    lines.forEach(function (l) {
      var k = l.match(/^([A-Za-z_][\w-]*)[ \t]*:(?:[ \t]+(.*)|[ \t]*)$/);
      if (k) { cur = { key: k[1], raw: [l], rest: (k[2] || '').trim() }; doc.entries.push(cur); }
      else if (cur && /^(\s+\S|-\s)/.test(l)) cur.raw.push(l);
      else { cur = null; doc.entries.push({ key: null, raw: [l] }); }
    });
    doc.entries.forEach(function (e) {
      if (!e.key) return;
      var more = e.raw.slice(1).filter(function (l) { return l.trim() && !/^\s*#/.test(l); });
      if (!more.length) e.value = flow(e.rest);
      else if (/^[|>][+-]?$/.test(e.rest)) { var ind = more[0].match(/^\s*/)[0].length, ls = e.raw.slice(1).map(function (l) { return l.slice(ind); }); e.value = ls.join(e.rest[0] === '|' ? '\n' : ' ').trim(); }
      else if (!e.rest && more.every(function (l) { return /^\s*-(\s|$)/.test(l); })) e.value = more.map(function (l) { return flow(l.replace(/^\s*-\s*/, '')); });
      else if (!e.rest && more.every(function (l) { return /^\s+[\w-]+\s*:/.test(l); })) { e.value = {}; more.forEach(function (l) { var q = l.match(/^\s+([\w-]+)\s*:\s*(.*)$/); e.value[q[1]] = flow(q[2]); }); }
      else e.value = flow([e.rest].concat(more.map(function (l) { return l.trim(); })).join(' '));
      if (!(e.key in doc.val)) doc.val[e.key] = e.value;
    });
    return doc;
  }
  // write a file, changing only the fields given; undefined takes a field out; everything else stays as it was written
  function write(oldText, fields, body, kind) {
    var doc = parse(oldText), done = {}, out = [], order = ORDER[kind] || [];
    doc.entries.forEach(function (e) {
      if (!e.key || !(e.key in fields)) { out.push({ key: e.key, raw: e.raw }); return; }
      if (done[e.key]) return;
      done[e.key] = 1;
      if (fields[e.key] === undefined) return;
      out.push({ key: e.key, raw: same(e.value, fields[e.key]) ? e.raw : [e.key + ': ' + str(fields[e.key])] });
    });
    Object.keys(fields).sort(function (a, b) { var x = order.indexOf(a), y = order.indexOf(b); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y); }).forEach(function (k) {
      if (done[k] || fields[k] === undefined) return;
      var line = { key: k, raw: [k + ': ' + str(fields[k])] }, at = out.length, o = order.indexOf(k), i;
      if (o >= 0) for (i = out.length - 1; i >= 0; i--) { var oi = out[i].key ? order.indexOf(out[i].key) : -1; if (oi >= 0 && oi < o) { at = i + 1; break; } if (oi > o) at = i; }
      out.splice(at, 0, line);
    });
    var b = body === undefined ? doc.body : String(body);
    if (b && !/\n$/.test(b)) b += '\n';
    if (!out.length) return b;
    return '---\n' + out.map(function (x) { return x.raw.join('\n').replace(/[ \t]+$/, ''); }).join('\n') + '\n---\n' + b;
  }

  // ---------------------------------------------------------------- names
  var B32 = 'abcdefghijkmnpqrstuvwxyz23456789';
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function randomBytes(n) {
    var c = root.crypto || (typeof globalThis !== 'undefined' && globalThis.crypto), a = new Uint8Array(n);
    if (c && c.getRandomValues) c.getRandomValues(a); else for (var i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256);
    return a;
  }
  function newId(d, taken) {
    d = d || new Date();
    for (;;) {
      var r = randomBytes(4), s = ''; for (var i = 0; i < 4; i++) s += B32[r[i] & 31];
      var id = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '-' + s;
      if (!taken || !taken(id)) return id;
    }
  }
  function slug(name) { return String(name || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'project'; }
  // a moment with its own offset, so a file read elsewhere still says what your clock said
  function stamp(d) {
    d = d ? new Date(d) : new Date();
    var o = -d.getTimezoneOffset(), a = Math.abs(o);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) + (o < 0 ? '-' : '+') + pad(Math.floor(a / 60)) + ':' + pad(a % 60);
  }
  function day(d) { d = d ? new Date(d) : new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function kindOf(path) { var m = /^(tasks|notes|dates|projects)\/([^\/]+)\.md$/.exec(path); return m ? { kind: { tasks: 'task', notes: 'note', dates: 'date', projects: 'project' }[m[1]], id: m[2] } : null; }
  function pathOf(kind, id) { return DIR[kind] + '/' + id + '.md'; }
  // what of a repository is the workspace's; everything else in it is left alone
  function managed(path) { return path === 'orrery.json' || !!kindOf(path) || /^ledger\/\d{4}-\d{2}\.jsonl$/.test(path) || path === 'scan/constellation.json'; }

  // ---------------------------------------------------------------- a file as the page draws it
  function list(v) { return Array.isArray(v) ? v : v == null || v === '' ? [] : [v]; }
  function text(v) { return v == null ? '' : String(v); }
  function when(v) { var s = text(v); if (/^\d{4}-\d{2}-\d{2}$/.test(s)) s += 'T18:00:00'; var d = new Date(s); return s && !isNaN(d) ? s : ''; }
  function flat(b) { return b.trim().replace(/\s*\n\s*/g, ' '); }
  function read(path, fileText) {
    var k = kindOf(path); if (!k) return null;
    var doc = parse(fileText), v = doc.val, body = doc.body.trim(), r;
    if (k.kind === 'task') {
      r = { id: k.id, title: text(v.title) || flat(body).slice(0, 90) || k.id, kind: v.kind === 'gate' ? 'gate' : 'task', p: text(v.project), lane: text(v.lane) || 'build',
        status: STATUS.indexOf(v.status) >= 0 ? v.status : 'backlog', agent: text(v.owner) || 'you', owner: text(v.owner) || 'you', real: true };
      if (when(v.due)) r.due = text(v.due);
      if (list(v.blocked_by).length) r.by = list(v.blocked_by).map(text);
      if (list(v.also).length) r.also = list(v.also).map(text);
      if (v.issue) r.issue = text(v.issue);
      if (r.status === 'done' && when(v.updated)) r.at = text(v.updated);
      if (body) r.note = body;
    } else if (k.kind === 'note') {
      r = { id: k.id, text: flat(body), tag: text(v.tag) || 'idea', at: text(v.at).slice(0, 10) || k.id.slice(0, 10) };
      if (v.pin === true) r.pin = true;
      if (v.tie) r.att = text(v.tie);
      if (isObj(v.place)) ['fx', 'fy', 'shelf', 'x', 'y', 'z', 'lift'].forEach(function (q) { if (typeof v.place[q] === 'number') r[q] = v.place[q]; });
      if (isObj(v.desk)) { r.bd = {}; Object.keys(v.desk).forEach(function (q) { r.bd[q] = v.desk[q]; }); }
      var ls = body.split('\n').filter(function (l) { return /^- \d{4}-\d{2}-\d{2}: /.test(l); });
      if (ls.length) { r.lines = ls.map(function (l) { return { at: l.slice(2, 12), text: l.slice(14) }; }); r.text = flat(body.split('\n').filter(function (l) { return !/^- \d{4}-\d{2}-\d{2}: /.test(l); }).join('\n')); }
    } else if (k.kind === 'date') {
      r = { id: k.id, title: text(v.title) || k.id, at: when(v.at), lane: DATE_LANES.indexOf(v.lane) >= 0 ? v.lane : 'release', hard: v.hard === true, p: text(v.project), real: true };
      if (!r.at) return { bad: 'The date has no time Orrery can read (at).' };
      r.committed = v.committed === undefined ? r.hard : v.committed === true;
      r.ladder = Array.isArray(v.ladder) ? v.ladder.filter(function (n) { return typeof n === 'number' && n > 0; }) : r.hard ? LADDER.slice() : [1];
      if (typeof v.send_early === 'number' && v.send_early > 0) r.early = v.send_early;
      if (list(v.sends).length) r.send = list(v.sends).map(function (x) { return Array.isArray(x) ? [text(x[0]), text(x[1])] : [text(x), '']; });
      if (/^[SMN]$/.test(text(v.minor))) r.minor = v.minor;
      if (v.where) r.where = text(v.where);
      var by = list(v.blocked_by).map(text); (r.send || []).forEach(function (x) { if (x[1] && by.indexOf(x[1]) < 0) by.push(x[1]); });
      if (by.length) r.by = by;
      if (body) r.note = body;
    } else {
      r = { id: k.id, name: text(v.name) || k.id, cluster: text(v.cluster), repo: text(v.repo), state: text(v.state) || 'active', vis: text(v.vis) || 'private',
        tech: list(v.tech).map(text), shared: list(v.shared).map(text), platforms: list(v.platforms).map(text), purpose: body };
    }
    return r;
  }
  function r3(n) { return Math.round(n * 1000) / 1000; }
  // the fields of a file for what the page holds; only the ones that differ from the file are written
  function fields(kind, r) {
    if (kind === 'task') return { kind: r.kind === 'gate' ? 'gate' : 'task', title: r.title, project: r.p || undefined, lane: r.lane, status: r.status, owner: r.owner || r.agent || 'you', due: r.due || undefined,
      blocked_by: r.by && r.by.length ? r.by : undefined, also: r.also && r.also.length ? r.also : undefined, issue: r.issue || undefined };
    if (kind === 'note') {
      var place = {}; ['fx', 'fy', 'shelf', 'x', 'y', 'z', 'lift'].forEach(function (q) { if (typeof r[q] === 'number' && isFinite(r[q])) place[q] = r3(r[q]); });
      var desk; if (r.bd) { desk = {}; Object.keys(r.bd).forEach(function (q) { desk[q] = typeof r.bd[q] === 'number' ? r3(r.bd[q]) : r.bd[q]; }); }
      return { at: r.at || undefined, tag: r.tag || 'idea', pin: r.pin ? true : undefined, place: Object.keys(place).length ? place : undefined, desk: desk, tie: r.att || undefined };
    }
    if (kind === 'date') {
      var own = {}; (r.send || []).forEach(function (x) { if (x[1]) own[x[1]] = 1; });
      var by = (r.by || []).filter(function (b) { return !own[b]; });
      return { title: r.title, at: r.at, lane: r.lane, project: r.p || undefined, hard: !!r.hard, committed: r.hard ? !!r.committed : undefined, ladder: r.ladder || [], send_early: r.early || undefined,
        sends: r.send && r.send.length ? r.send : undefined, minor: r.minor || undefined, where: r.where || undefined, blocked_by: by.length ? by : undefined };
    }
    return { name: r.name, cluster: r.cluster || undefined, repo: r.repo || undefined, state: r.state || 'active', vis: r.vis || 'private', tech: r.tech && r.tech.length ? r.tech : undefined,
      shared: r.shared && r.shared.length ? r.shared : undefined, platforms: r.platforms && r.platforms.length ? r.platforms : undefined };
  }
  function bodyOf(kind, r) {
    if (kind === 'note') return r.text + (r.lines && r.lines.length ? '\n\n' + r.lines.map(function (l) { return '- ' + l.at + ': ' + flat(l.text); }).join('\n') : '');
    return kind === 'project' ? r.purpose || '' : r.note || '';
  }
  // the file for a record: a new one, or the old one with what changed. Returns the same text when nothing did.
  function toFile(kind, r, oldText, now) {
    var f = fields(kind, r), b = bodyOf(kind, r), t = stamp(now);
    if (oldText == null) {
      var all = { id: r.id }; Object.keys(f).forEach(function (k) { all[k] = f[k]; });
      if (kind === 'task') all.created = t;
      if (kind !== 'note') all.updated = t;
      return write('', all, b, kind);
    }
    var was = read(pathOf(kind, r.id), oldText), fw = was && !was.bad ? fields(kind, was) : {}, bw = was && !was.bad ? bodyOf(kind, was) : '', ch = {}, n = 0;
    Object.keys(f).forEach(function (k) { if (!same(f[k], fw[k])) { ch[k] = f[k]; n++; } });
    var newBody = b !== bw ? b : undefined;
    if (!n && newBody === undefined) return oldText;
    if (kind !== 'note' || parse(oldText).val.updated !== undefined) ch.updated = t;
    if (!parse(oldText).has && kind === 'note') ch.id = r.id;
    return write(oldText, ch, newBody, kind);
  }

  // ---------------------------------------------------------------- merging two versions of one file
  // lines that both kept from the base are the anchors; between them, one side's change is taken, two different ones conflict
  function lcs(a, b) {
    var n = a.length, m = b.length, w = m + 1, t = new Uint16Array((n + 1) * w), i, j, out = [];
    for (i = n - 1; i >= 0; i--) for (j = m - 1; j >= 0; j--) t[i * w + j] = a[i] === b[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
    for (i = 0, j = 0; i < n && j < m;) { if (a[i] === b[j]) { out.push([i, j]); i++; j++; } else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) i++; else j++; }
    return out;
  }
  function mergeText(base, mine, theirs) {
    if (mine === theirs) return { text: mine }; if (mine === base) return { text: theirs }; if (theirs === base) return { text: mine };
    var o = base.split('\n'), a = mine.split('\n'), b = theirs.split('\n');
    if (o.length > 1500 || a.length > 1500 || b.length > 1500) return { conflict: true };
    var ma = {}, mb = {}; lcs(o, a).forEach(function (p) { ma[p[0]] = p[1]; }); lcs(o, b).forEach(function (p) { mb[p[0]] = p[1]; });
    var out = [], io = 0, ia = 0, ib = 0, bad = false;
    function chunk(eo, ea, eb) {
      var co = o.slice(io, eo).join('\n'), ca = a.slice(ia, ea).join('\n'), cb = b.slice(ib, eb).join('\n'), na = ea - ia, nb = eb - ib, no = eo - io, pick;
      if (ca === cb && na === nb) pick = a.slice(ia, ea); else if (ca === co && na === no) pick = b.slice(ib, eb); else if (cb === co && nb === no) pick = a.slice(ia, ea); else { bad = true; pick = []; }
      out = out.concat(pick); io = eo; ia = ea; ib = eb;
    }
    for (var i = 0; i < o.length; i++) if (ma[i] !== undefined && mb[i] !== undefined) { chunk(i, ma[i], mb[i]); out.push(o[i]); io = i + 1; ia = ma[i] + 1; ib = mb[i] + 1; }
    chunk(o.length, a.length, b.length);
    return bad ? { conflict: true } : { text: out.join('\n') };
  }
  // base, mine, theirs: file texts (base may be null when the two never met). A field changed on one side only is taken; the
  // same field changed on both sides differently is a conflict, and mine stands in the text until you choose.
  function merge(base, mine, theirs) {
    if (mine === theirs) return { text: mine, conflicts: [] };
    var O = parse(base == null ? '' : base), A = parse(mine), B = parse(theirs), set = {}, conf = [], keys = {};
    [O, A, B].forEach(function (d) { Object.keys(d.val).forEach(function (k) { keys[k] = 1; }); });
    Object.keys(keys).forEach(function (k) {
      var o = O.val[k], a = A.val[k], b = B.val[k];
      if (same(a, b)) return;
      if (base != null && same(a, o)) { set[k] = b; return; }
      if (base != null && same(b, o)) return;
      if (k === 'updated' || k === 'created') { set[k] = new Date(text(b)) > new Date(text(a)) || a === undefined ? b : a; return; }
      if (base == null && a === undefined) { set[k] = b; return; }
      if (base == null && b === undefined) return;
      conf.push({ field: k, mine: a, theirs: b });
    });
    var bo = base == null ? null : O.body.trim(), ba = A.body.trim(), bb = B.body.trim(), mt = bo == null ? (ba === bb ? { text: ba } : !ba ? { text: bb } : !bb ? { text: ba } : { conflict: true }) : mergeText(bo, ba, bb);
    if (mt.conflict) conf.push({ field: 'body', mine: ba, theirs: bb });
    var body = mt.conflict ? ba : mt.text;
    return { text: write(mine, set, body === ba ? undefined : body), conflicts: conf };
  }
  // a ledger only ever grows: both sides' lines, once each, theirs first
  function union(mine, theirs) {
    var seen = {}, out = []; (theirs + '\n' + mine).split('\n').forEach(function (l) { if (l.trim() && !seen[l]) { seen[l] = 1; out.push(l); } });
    return out.length ? out.join('\n') + '\n' : '';
  }
  // the choices made on a conflict: {field: 'mine'|'theirs'}
  function choose(textNow, conflicts, picks) {
    var set = {}, body;
    conflicts.forEach(function (c) { if (picks[c.field] !== 'theirs') return; if (c.field === 'body') body = c.theirs; else set[c.field] = c.theirs; });
    return write(textNow, set, body);
  }

  // ---------------------------------------------------------------- the manifest
  function manifest(name) { return JSON.stringify({ version: 1, name: name || 'My workspace', sources: [], clusters: [], lanes: LANES.map(function (l) { return { id: l[0], name: l[1] }; }) }, null, 2) + '\n'; }
  function pairs(v) { return Array.isArray(v) ? v.map(function (x) { return Array.isArray(x) ? [text(x[0]), text(x[1] || x[0])] : isObj(x) ? [text(x.id), text(x.name || x.id)] : [text(x), text(x)]; }).filter(function (x) { return x[0]; }) : []; }
  function readManifest(t) {
    var m; try { m = JSON.parse(t); } catch (e) { return null; }
    if (!isObj(m)) return null;
    return { version: m.version || 1, name: text(m.name) || 'My workspace', clusters: pairs(m.clusters), lanes: pairs(m.lanes).length ? pairs(m.lanes) : LANES.slice(), raw: m };
  }
  function setManifest(t, patch) { var m; try { m = JSON.parse(t); } catch (e) { m = JSON.parse(manifest()); } Object.keys(patch).forEach(function (k) { m[k] = patch[k]; }); return JSON.stringify(m, null, 2) + '\n'; }

  // ---------------------------------------------------------------- what must never be written into a repository
  var SECRETS = [[/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'], [/\bgh[pousr]_[A-Za-z0-9]{30,}\b/, 'a GitHub token'], [/\bgithub_pat_[A-Za-z0-9_]{40,}\b/, 'a GitHub token'],
    [/\bglpat-[A-Za-z0-9_-]{20,}/, 'a GitLab token'], [/\bAKIA[0-9A-Z]{16}\b/, 'an AWS key'], [/\bAIza[0-9A-Za-z_-]{35}\b/, 'a Google API key'], [/\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{24,}\b/, 'a model provider\u2019s key'],
    [/\bxox[abprs]-[A-Za-z0-9-]{20,}/, 'a Slack token'], [/\bsk_live_[A-Za-z0-9]{20,}\b/, 'a payment key'], [/\beyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/, 'a signed token']];
  function secretIn(t) { for (var i = 0; i < SECRETS.length; i++) if (SECRETS[i][0].test(t)) return SECRETS[i][1]; return null; }

  // ---------------------------------------------------------------- git's own name for a file's content
  function utf8(s) { return new TextEncoder().encode(s); }
  function sha1(bytes) {
    var n = bytes.length, words = ((n + 8 >> 6) + 1) * 16, w = new Int32Array(words), i, h = [0x67452301, 0xEFCDAB89 | 0, 0x98BADCFE | 0, 0x10325476, 0xC3D2E1F0 | 0], x = new Int32Array(80);
    for (i = 0; i < n; i++) w[i >> 2] |= bytes[i] << (24 - (i & 3) * 8);
    w[n >> 2] |= 0x80 << (24 - (n & 3) * 8); w[words - 1] = n * 8; w[words - 2] = Math.floor(n / 0x20000000);
    for (var p = 0; p < words; p += 16) {
      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4];
      for (i = 0; i < 80; i++) {
        if (i < 16) x[i] = w[p + i]; else { var v = x[i - 3] ^ x[i - 8] ^ x[i - 14] ^ x[i - 16]; x[i] = v << 1 | v >>> 31; }
        var f = i < 20 ? (b & c | ~b & d) + 0x5A827999 : i < 40 ? (b ^ c ^ d) + 0x6ED9EBA1 : i < 60 ? (b & c | b & d | c & d) - 0x70E44324 : (b ^ c ^ d) - 0x359D3E2A;
        var t = (a << 5 | a >>> 27) + f + e + x[i] | 0; e = d; d = c; c = b << 30 | b >>> 2; b = a; a = t;
      }
      h[0] = h[0] + a | 0; h[1] = h[1] + b | 0; h[2] = h[2] + c | 0; h[3] = h[3] + d | 0; h[4] = h[4] + e | 0;
    }
    return h.map(function (q) { return ('00000000' + (q >>> 0).toString(16)).slice(-8); }).join('');
  }
  function blobSha(t) { var b = utf8(t), h = utf8('blob ' + b.length + '\0'), all = new Uint8Array(h.length + b.length); all.set(h); all.set(b, h.length); return sha1(all); }

  var API = { STATUS: STATUS, LANES: LANES, DATE_LANES: DATE_LANES, LADDER: LADDER, parse: parse, write: write, same: same, str: str, flow: flow, newId: newId, slug: slug, stamp: stamp, day: day, kindOf: kindOf, pathOf: pathOf, managed: managed,
    read: read, toFile: toFile, merge: merge, mergeText: mergeText, union: union, choose: choose, manifest: manifest, readManifest: readManifest, setManifest: setManifest, secretIn: secretIn, blobSha: blobSha, when: when };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.ORRERY_FILES = API;
})(typeof window !== 'undefined' ? window : this);
