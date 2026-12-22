/* The git host, spoken to through its own API: GitHub, and Gitea or Forgejo on a server of your own. A page has no git, so
   this reads the list of files with git's names for their contents, reads a file, and writes one or several as one commit.
   Every write says which version it was made from; if the host has moved on, the write is refused (code 'stale') and
   nothing is lost. The network call is handed in, so node tests it against a pretend host (scan/hosttest.js).
   The token goes in one header, to the address you gave, and nowhere else. */
(function (root) {
  'use strict';
  function HostError(code, message, extra) { this.name = 'HostError'; this.code = code; this.message = message; Object.assign(this, extra || {}); }
  HostError.prototype = Object.create(Error.prototype);

  function bytesToB64(b) { var s = '', i; for (i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
  function toB64(t) { return bytesToB64(new TextEncoder().encode(t)); }
  function fromB64(s) { var b = atob(String(s).replace(/\s+/g, '')), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new TextDecoder().decode(a); }
  function enc(path) { return path.split('/').map(encodeURIComponent).join('/'); }

  // what you type or paste: owner/name, or the repository's address
  function parseRepo(text, kind) {
    var t = String(text || '').trim().replace(/\.git$/, '').replace(/\/+$/, ''), m;
    if ((m = t.match(/^(https?):\/\/([^\/]+)\/(.*?\/)?([^\/]+)\/([^\/]+)$/i))) {
      var h = m[2].toLowerCase(), sub = (m[3] || '').replace(/\/$/, '');
      if (m[1].toLowerCase() !== 'https' && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(h)) return { err: 'Use an address that starts with https, so the token is not sent in the open.' };
      if (/@/.test(h)) return { err: 'Leave your name and token out of the address; the token has its own box.' };
      if (h === 'github.com' || h === 'www.github.com') return sub ? { err: 'That is not a repository\u2019s address.' } : { host: 'github', api: 'https://api.github.com', web: 'https://github.com', owner: m[4], repo: m[5] };
      var origin = m[1].toLowerCase() + '://' + m[2] + (sub ? '/' + sub : '');
      return { host: 'gitea', api: origin + '/api/v1', web: origin, owner: m[4], repo: m[5] };
    }
    if ((m = t.match(/^([\w.-]+)\/([\w.-]+)$/))) return kind === 'gitea' ? { err: 'Paste the repository\u2019s whole address, so Orrery knows which server it is on.' } : { host: 'github', api: 'https://api.github.com', web: 'https://github.com', owner: m[1], repo: m[2] };
    return { err: 'Write it as owner/name, or paste the repository\u2019s address.' };
  }

  // cfg: {host, api, owner, repo, branch}; token: a string; net(url, {method, headers, body}) → {status, text, header(name)}
  function create(cfg, token, net) {
    var gh = cfg.host !== 'gitea', base = cfg.api + '/repos/' + encodeURIComponent(cfg.owner) + '/' + encodeURIComponent(cfg.repo), where = gh ? 'GitHub' : cfg.web.replace(/^https?:\/\//, '');
    function call(method, path, body, ok) {
      var h = gh ? { Accept: 'application/vnd.github+json' } : { Accept: 'application/json' };
      if (token) h.Authorization = (gh ? 'Bearer ' : 'token ') + token;
      if (body) h['Content-Type'] = 'application/json';
      return net(base + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined }).then(function (r) {
        var j = null; try { j = r.text ? JSON.parse(r.text) : null; } catch (e) { /* not JSON */ }
        if (r.status >= 200 && r.status < 300) return j;
        if (ok && ok.indexOf(r.status) >= 0) return { _status: r.status, _body: j };
        throw describe(r, j);
      }, function () { throw new HostError('offline', 'Could not reach ' + where + '.' + (gh ? '' : ' If it is running, its owner may need to allow requests from other pages (CORS).')); });
    }
    function describe(r, j) {
      var s = r.status, said = j && typeof j.message === 'string' ? j.message : '', left = r.header('x-ratelimit-remaining'), after = r.header('retry-after'), reset = r.header('x-ratelimit-reset');
      if (s === 429 || (s === 403 && (after || left === '0' || /rate limit|abuse/i.test(said)))) {
        var until = after ? Date.now() + Number(after) * 1000 : reset ? Number(reset) * 1000 : Date.now() + 60000;
        return new HostError('limit', where + ' asked Orrery to wait. It tries again by itself.', { until: until });
      }
      if (s === 401) return new HostError('auth', where + ' did not accept the token. It may have expired or been taken back.');
      if (s === 403) return new HostError('denied', 'The token may read this repository but not write to it. It needs Contents: read and write.');
      if (s === 404) return new HostError('missing', where + ' shows no repository ' + cfg.owner + '/' + cfg.repo + ' to this token. Check the name, and that the token covers it.');
      if (s === 409 || s === 412) return new HostError('stale', 'The repository moved on.', { said: said });
      if (s === 422) return new HostError(/sha|fast.?forward|exist|reference/i.test(said) ? 'stale' : 'host', where + ' refused that: ' + (said || 'no reason given') + '.', { said: said });
      return new HostError('host', where + ' answered with an error (' + s + ').', { said: said });
    }
    var branch = cfg.branch || '';
    function ref() { return encodeURIComponent(branch); }

    var api = {
      where: where,
      branch: function () { return branch; },
      // the repository itself: is it there, may we write, can others read it
      info: function () {
        return call('GET', '', null).then(function (j) {
          branch = branch || j.default_branch || 'main';
          var p = j.permissions || {};
          return { branch: branch, write: p.push !== false, open: j.private === false, name: j.full_name || cfg.owner + '/' + cfg.repo, empty: j.empty === true, archived: j.archived === true };
        });
      },
      // every file, by git's name for its content, at one commit
      list: function () {
        var files = {}, head = null;
        function take(j) { if (j.truncated && gh) throw new HostError('host', 'This repository has too many files for Orrery to read through ' + where + '. Use one that holds only your workspace.'); (j.tree || []).forEach(function (x) { if (x.type === 'blob') files[x.path] = x.sha; }); }
        if (gh) return call('GET', '/git/ref/heads/' + enc(branch), null, [404, 409]).then(function (r) {
          if (r._status) return api.info().then(function () { return { empty: true, head: null, files: {} }; });
          head = r.object.sha;
          return call('GET', '/git/trees/' + head + '?recursive=1', null).then(function (j) { take(j); return { empty: false, head: head, files: files }; });
        });
        return call('GET', '/branches/' + enc(branch), null, [404, 409]).then(function (r) {
          if (r._status) return api.info().then(function () { return { empty: true, head: null, files: {} }; });
          head = r.commit.id;
          function page(n) { return call('GET', '/git/trees/' + head + '?recursive=true&per_page=1000&page=' + n, null).then(function (j) { take(j); var seen = n * (j.per_page || 1000); if ((j.truncated || (j.total_count || 0) > seen) && (j.tree || []).length && n < 100) return page(n + 1); return { empty: false, head: head, files: files }; }); }
          return page(1);
        });
      },
      read: function (path, sha) {
        return call('GET', '/git/blobs/' + sha, null).then(function (j) { return j.encoding === 'utf-8' ? j.content : fromB64(j.content || ''); });
      },
      // one file: text null takes it out. sha is the version this was made from, null for a new file. Gives back the new sha.
      put: function (path, text, sha, message) {
        var body = { message: message, branch: branch || undefined }, u = '/contents/' + enc(path);
        if (sha) body.sha = sha;
        if (text === null) return call('DELETE', u, body, [404]).then(function () { return null; });
        body.content = toB64(text);
        return call(gh || sha ? 'PUT' : 'POST', u, body).then(function (j) { return j && j.content ? j.content.sha : null; });
      },
      // several files as one commit made on top of `head`; refused whole if the branch is no longer there
      commit: function (changes, head, message) {
        if (!gh) return call('POST', '/contents', { branch: branch, message: message, files: changes.map(function (c) {
          var f = { path: c.path, operation: c.text === null ? 'delete' : c.sha ? 'update' : 'create' }; if (c.sha) f.sha = c.sha; if (c.text !== null) f.content = toB64(c.text); return f;
        }) }).then(function (j) { return j && j.commit ? j.commit.sha : null; });
        return call('GET', '/git/commits/' + head, null).then(function (c0) {
          return call('POST', '/git/trees', { base_tree: c0.tree.sha, tree: changes.map(function (c) { return c.text === null ? { path: c.path, mode: '100644', type: 'blob', sha: null } : { path: c.path, mode: '100644', type: 'blob', content: c.text }; }) });
        }).then(function (t) { return call('POST', '/git/commits', { message: message, tree: t.sha, parents: [head] }); })
          .then(function (c1) { return call('PATCH', '/git/refs/heads/' + enc(branch), { sha: c1.sha, force: false }).then(function () { return c1.sha; }); });
      }
    };
    return api;
  }

  // the browser's own fetch, asked never to answer from its cache: a saved answer would hide someone else's change
  function browserNet(url, o) {
    var ac = typeof AbortController !== 'undefined' ? new AbortController() : null, t = setTimeout(function () { if (ac) ac.abort(); }, 30000);
    return fetch(url, { method: o.method, headers: o.headers, body: o.body, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ac ? ac.signal : undefined }).then(function (r) {
      return r.text().then(function (x) { clearTimeout(t); return { status: r.status, text: x, header: function (n) { return r.headers.get(n); } }; });
    }).catch(function (e) { clearTimeout(t); throw e; });
  }

  var API = { create: create, parseRepo: parseRepo, HostError: HostError, browserNet: browserNet, toB64: toB64, fromB64: fromB64 };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.ORRERY_HOST = API;
})(typeof window !== 'undefined' ? window : this);
