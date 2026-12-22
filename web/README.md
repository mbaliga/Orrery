# Orrery — the page

## Build
```
(cd fonts && npm install)   # Archivo and JetBrains Mono, once
python3 build.py            # → dist/index.html, dist/personal-tracker.html, dist/test.html
```
No bundler. `build.py` concatenates the shared kit (`cells.js sfx.js rose.js brands.js graph.js gantt.js`, read from a
sibling `Shared-Libraries-asoc/web/orrery-kit` checkout or from `src/vendor/orrery-kit`) and then `src/*.js` in the
order the file lists, into one page with `src/body.html` and `src/style.css`. The fonts are carried inside the page; it asks
nobody for them. Without `fonts/node_modules` it uses the system's typefaces, or stops if `ORRERY_FONTS=required`.
`dist/index.html` is the page the apps carry and the one to host; `personal-tracker.html` is the same page under its old name.

## The workspace
Tasks, notes, dates and projects are Markdown files with front matter, one to a file, whether they stay on the device or also live in a
git repository. `src/wsfiles.js` reads and writes them, `src/host.js` speaks to GitHub, Gitea and Forgejo, `src/sync.js` brings two sides
together field by field; all three are pure and run in node. `src/wsload.js` puts a workspace in the place of the seed before anything
draws, `src/wspage.js` holds the state and the token, `src/wsui.js` is the forms. Rules that must not be loosened: a stale write is
refused and tried again, a true disagreement is kept and shown until someone chooses, a file that looks like it holds a secret is not
sent, and check-ins, body notes and day measures never go to the repository.

## The data split: the app is open, your scan is yours
Two files are *data*, not code, and are not in this repository:

| file | what | where it comes from |
|---|---|---|
| `src/graph.js` | the scan: projects, commits by day and hour, languages, libraries, shared modules, agents, PRs | `scan/scan.py` (git alone, no token) → `scan/build_data.py` |
| `src/seed.js` | curated content: tasks, dated things, notes, aliases, completion | written by hand, or by the page's own Export |

The build reads them from `$ORRERY_DATA` if set, else from `src/`, else uses `src/graph.sample.js` and `src/seed.sample.js`, a small
invented studio made in code and dated relative to today. `ORRERY_PUBLIC=1` uses the sample whatever else is there; every app is
built that way.

## Make it yours (no rebuild)
For people who write code. Open the page, then Settings > Workspace > Add a scan of your repositories.
```
# 1. scan your repos with git alone (no token). The window and who "you" are come from you:
export ORRERY_ME="Your Name,you@example.com"      # your commits count as yours
export ORRERY_SINCE=2026-05-01                    # default: the last 180 days
python3 scan/scan.py cache scan.json owner/repo owner/other-repo
python3 scan/prs.py  cache scan.json prs.json
python3 scan/build_data.py scan.json prs.json graph.js [workspace.json]   # see scan/workspace.example.json for names and groups

# 2. optional: your own tasks, dates and notes, as JSON (seed.js is code; the page only ever reads JSON)
node scan/tojson.js seed.js > seed.json
```
Then load `graph.js` (and `seed.json`) in that sheet, and name your GitHub account so links
point at it. They stay in this browser (localStorage) and nothing is sent anywhere. Settings > Data > Where each project runs lets you
tick platforms a scan cannot see; your choice wins over the scan. Settings > Data > Take the scan out undoes it.
Putting your platforms, targets and facts in your own seed (`platforms`, `platformsNot`, `targets`, `facts`) keeps them across rebuilds.

## Tests
```
tests/run.sh node     # the pure parts, no browser
tests/run.sh          # all of it; needs playwright on NODE_PATH and chromium
```
`tests/owntest.js` is a stranger's first day (empty start, add, find again, export, load back), `tests/repotest.js` two devices and a
repository against a made-up host (`tests/fakehost.js`), offline and in conflict. `.github/workflows/web.yml` runs the same gate.
Shots land in `shots/`. To drive the page by hand: `node tests/steps.js <size> '<json steps>' [hash]`, with sizes
`g9 g9low ipad ipadp pane phone laptop desk`.
