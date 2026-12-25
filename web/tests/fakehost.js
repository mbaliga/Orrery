// A pretend git host for the tests: enough of GitHub's and Gitea's API to hold a repository in memory, with the refusals the
// real ones give (a wrong token, an old version of a file, a branch that moved on, an empty repository).
const F = require('../src/wsfiles.js');
function fakeHost(opt) {
  opt = Object.assign({ kind: 'github', token: 'tok', files: null, open: false, branch: 'main' }, opt || {});
  const S = { commits: [], trees: {}, blobs: {}, head: null, log: [], fail: null, down: false, before: null }; let n = 0;
  const id = () => (++n).toString(16).padStart(40, '0');
  const blob = t => { const s = F.blobSha(t); S.blobs[s] = t; return s; };
  function commit(tree, message, parent) { const t = id(); S.trees[t] = tree; const c = { sha: id(), tree: t, message, parent }; S.commits.push(c); return c; }
  S.files = () => { const c = S.commits.find(x => x.sha === S.head), o = {}; if (c) Object.entries(S.trees[c.tree]).forEach(([p, s]) => { o[p] = S.blobs[s]; }); return o; };
  // someone else commits: {path: text or null}
  S.change = (files, message) => { const cur = S.commits.find(x => x.sha === S.head), t = Object.assign({}, cur ? S.trees[cur.tree] : {}); Object.entries(files).forEach(([p, x]) => { if (x === null) delete t[p]; else t[p] = blob(x); }); S.head = commit(t, message || 'elsewhere', S.head).sha; };
  if (opt.files) S.change(opt.files, 'start');
  const now = () => S.commits.find(x => x.sha === S.head), tree = () => S.head ? S.trees[now().tree] : {};
  S.handle = (method, url, headers, body) => {
    const h = {}; Object.keys(headers || {}).forEach(k => { h[k.toLowerCase()] = headers[k]; });
    const b = body ? JSON.parse(body) : {}, u = new URL(url), gh = opt.kind === 'github', R = (status, j, hd) => ({ status, body: j === undefined ? '' : JSON.stringify(j), headers: Object.assign({ 'content-type': 'application/json' }, hd || {}) });
    S.log.push({ method, path: u.pathname, auth: h.authorization || null, message: b.message });
    if (S.down) throw new Error('network');
    if (S.fail) { const f = S.fail; if (!f.when || f.when(method, u.pathname)) { if (!f.keep) S.fail = null; return R(f.status, f.body || { message: 'no' }, f.headers); } }
    const pre = (gh ? '' : '/api/v1') + '/repos/me/work'; if (!u.pathname.startsWith(pre)) return R(404, { message: 'Not Found' });
    if (h.authorization !== (gh ? 'Bearer ' : 'token ') + opt.token) return R(h.authorization ? 401 : 404, { message: h.authorization ? 'Bad credentials' : 'Not Found' });
    const p = decodeURIComponent(u.pathname.slice(pre.length)); let m;
    if (method !== 'GET' && opt.readOnly) return R(403, { message: 'Resource not accessible by personal access token' });
    if (method !== 'GET' && S.before) { const f = S.before; S.before = null; f(); }
    if (method === 'GET' && p === '') return R(200, { full_name: 'me/work', private: !opt.open, default_branch: opt.branch, permissions: { push: !opt.readOnly }, empty: !S.head });
    if (gh && method === 'GET' && (m = p.match(/^\/git\/ref\/heads\/(.+)$/))) return !S.head ? R(409, { message: 'Git Repository is empty.' }) : m[1] === opt.branch ? R(200, { object: { sha: S.head } }) : R(404, { message: 'Not Found' });
    if (!gh && method === 'GET' && (m = p.match(/^\/branches\/(.+)$/))) return S.head && m[1] === opt.branch ? R(200, { commit: { id: S.head } }) : R(404, { message: 'branch does not exist' });
    if (method === 'GET' && (m = p.match(/^\/git\/trees\/(\w+)$/))) { const c = S.commits.find(x => x.sha === m[1]); return R(200, { truncated: false, total_count: Object.keys(S.trees[c.tree]).length, tree: Object.entries(S.trees[c.tree]).map(([path, sha]) => ({ path, sha, type: 'blob', mode: '100644' })) }); }
    if (method === 'GET' && (m = p.match(/^\/git\/blobs\/(\w+)$/))) return S.blobs[m[1]] === undefined ? R(404, { message: 'Not Found' }) : R(200, { encoding: 'base64', content: Buffer.from(S.blobs[m[1]]).toString('base64').replace(/(.{60})/g, '$1\n') });
    if (method === 'GET' && (m = p.match(/^\/git\/commits\/(\w+)$/))) { const c = S.commits.find(x => x.sha === m[1]); return R(200, { sha: c.sha, tree: { sha: c.tree } }); }
    const oldShape = gh ? 409 : 422;
    if ((m = p.match(/^\/contents\/(.+)$/)) && method !== 'GET') {
      const has = tree()[m[1]]; if (b.branch && S.head && b.branch !== opt.branch) return R(404, { message: 'Branch not found' });
      if (!gh && method === 'POST' && has) return R(422, { message: 'repository file already exists [path: ' + m[1] + ']' });
      if (gh && has && !b.sha) return R(422, { message: 'Invalid request.\n\n"sha" wasn\'t supplied.' });
      if (method === 'DELETE' && !has) return R(404, { message: 'Not Found' });
      if (has && b.sha !== has) return R(oldShape, { message: gh ? m[1] + ' does not match ' + b.sha : 'sha does not match [given: ' + b.sha + ', expected: ' + has + ']' });
      if (method === 'DELETE') { S.change({ [m[1]]: null }, b.message); return R(200, { content: null }); }
      const t = Buffer.from(b.content, 'base64').toString('utf8'); S.change({ [m[1]]: t }, b.message); return R(has ? 200 : 201, { content: { sha: F.blobSha(t) } });
    }
    if (!gh && p === '/contents' && method === 'POST') {
      for (const f of b.files) { const has = tree()[f.path]; if (f.operation === 'create' ? has : has !== f.sha) return R(422, { message: 'sha does not match [given: ' + f.sha + ', expected: ' + has + ']' }); }
      const ch = {}; b.files.forEach(f => { ch[f.path] = f.operation === 'delete' ? null : Buffer.from(f.content, 'base64').toString('utf8'); }); S.change(ch, b.message); return R(201, { commit: { sha: S.head } });
    }
    if (gh && method === 'POST' && p === '/git/trees') { const t = Object.assign({}, S.trees[b.base_tree]); for (const e of b.tree) { if (e.sha === null) { if (!t[e.path]) return R(422, { message: 'GitRPC::BadObjectState' }); delete t[e.path]; } else t[e.path] = blob(e.content); } const s = id(); S.trees[s] = t; return R(201, { sha: s }); }
    if (gh && method === 'POST' && p === '/git/commits') { const c = { sha: id(), tree: b.tree, message: b.message, parent: b.parents[0] }; S.commits.push(c); return R(201, { sha: c.sha }); }
    if (gh && method === 'PATCH' && p === '/git/refs/heads/' + opt.branch) { const c = S.commits.find(x => x.sha === b.sha); if (c.parent !== S.head && !b.force) return R(422, { message: 'Update is not a fast forward' }); S.head = c.sha; return R(200, { object: { sha: c.sha } }); }
    return R(404, { message: 'Not Found ' + method + ' ' + p });
  };
  // the shape host.js wants of a network call
  S.net = (url, o) => new Promise((ok, no) => { try { const r = S.handle(o.method, url, o.headers, o.body); setTimeout(() => ok({ status: r.status, text: r.body, header: k => r.headers[k.toLowerCase()] || null }), 0); } catch (e) { no(e); } });
  return S;
}
module.exports = { fakeHost };
