#!/usr/bin/env python3
"""Assemble the single-file page three ways: a fragment for a publisher that wraps it, a whole document (index.html) for the
apps and any static host, and a local copy for the tests. One file, no network: the fonts are carried inside when they are
installed (cd fonts && npm ci), and the system's own stand in when they are not. ORRERY_FONTS=required refuses to go on without."""
import base64
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "src")
# the data: the owner's own scan and content live outside the public tree (ORRERY_DATA, or src/ when present);
# the public tree carries derived samples so the app builds and runs for anyone
DATA = os.environ.get("ORRERY_DATA") or os.path.join(HERE, "src")
PUBLIC = os.environ.get("ORRERY_PUBLIC") == "1"   # a build for other people: whatever data of your own lies here, it stays out
def data_file(name):
    if PUBLIC: return os.path.join(HERE, "src", name.replace(".js", ".sample.js"))
    for d in (DATA, os.path.join(HERE, "src")):
        f = os.path.join(d, name)
        if os.path.exists(f): return f
    return os.path.join(HERE, "src", name.replace(".js", ".sample.js"))
DIST = os.path.join(HERE, "dist")
os.makedirs(DIST, exist_ok=True)


def read(name):
    f = data_file(name) if name in ("graph.js", "seed.js") else os.path.join(SRC, name)
    with open(f, encoding="utf-8") as fh:
        return fh.read()


FD = os.path.join(HERE, "fonts", "node_modules", "@fontsource-variable")
FACES = [("Archivo", "font-weight:100 900;font-stretch:62% 125%", "archivo/files/archivo-latin-standard-normal.woff2"),
         ("JetBrains Mono", "font-weight:100 800", "jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2")]
def font_css():
    missing = [f for _, _, f in FACES if not os.path.exists(os.path.join(FD, f))]
    if missing:
        if os.environ.get("ORRERY_FONTS") == "required":
            sys.exit("fonts are not installed (cd web/fonts && npm ci): " + ", ".join(missing))
        print("note: fonts not installed, the page uses the system's own (cd fonts && npm ci)")
        return ""
    out = []
    for name, axes, f in FACES:
        with open(os.path.join(FD, f), "rb") as fh:
            data = base64.b64encode(fh.read()).decode()
        out.append('@font-face{font-family:"%s";font-style:normal;%s;font-display:block;src:url("data:font/woff2;base64,%s") format("woff2")}' % (name, axes, data))
    return "<style>" + "".join(out) + "</style>"
FONTS = font_css()
with open(os.path.join(HERE, "VERSION"), encoding="utf-8") as fh:
    VERSION = fh.read().strip()
# the shared kit (Shared-Libraries-asoc/web/orrery-kit): read from the sibling checkout when it is there, else the vendored copy
KIT = ["cells.js", "sfx.js", "ambience.js", "rose.js", "brands.js", "graph.js", "gantt.js"]
KIT_SRC = next((d for d in [os.path.join(HERE, "..", "..", "..", "..", "..", "..", "home", "claude", "shared-libraries-asoc", "web", "orrery-kit"),
                             "/home/claude/shared-libraries-asoc/web/orrery-kit", os.path.join(SRC, "vendor", "orrery-kit")] if os.path.isdir(d)), None)
def read_kit(name):
    with open(os.path.join(KIT_SRC, name), encoding="utf-8") as f:
        return f.read()
JS = ["wsfiles.js", "host.js", "sync.js", "graph.js", "seed.js", "userdata.js", "wsload.js", "core.js", "shell.js", "sfx.js", "rhythm.js", "board.js", "plan.js", "deps.js", "horizon.js", "pulse.js", "concentration.js", "space.js", "ask.js", "sky.js", "look.js", "settings.js", "year.js", "runway.js", "dial.js", "body.js", "widgets.js", "usage.js", "providers.js", "compile.js", "recall.js", "desk.js", "map.js", "bridge.js", "targets.js", "releases.js", "audit.js", "resume.js", "workspace.js", "wspage.js", "wsui.js", "homescreen.js", "app.js"]
SAMPLE = data_file("graph.js").endswith(".sample.js")  # no data of your own was found: the page is a sample
script = ("window.ORRERY_BUILD = {sample: " + ("true" if SAMPLE else "false") + ", version: \"" + VERSION + "\"};\n" + "\n".join(read_kit(k) for k in KIT) + "\n" + "\n".join(read(j) for j in JS)).replace("</script", "<\\/script")
# keep a vendored snapshot beside the sources so the build works without the sibling checkout
vend = os.path.join(SRC, "vendor", "orrery-kit")
if KIT_SRC and not KIT_SRC.startswith(vend):
    os.makedirs(vend, exist_ok=True)
    for k in KIT:
        with open(os.path.join(vend, k), "w", encoding="utf-8") as f:
            f.write(read_kit(k))

page = "\n".join([
    "<title>Orrery</title>",
    FONTS,
    "<style>\n" + read("style.css") + "</style>",
    read("body.html"),
    "<script>\n" + script + "\n</script>",
    "",
])
out = os.path.join(DIST, "personal-tracker.html")
with open(out, "w", encoding="utf-8") as f:
    f.write(page)

# the skeleton the publisher adds, kept here so that the whole document and the test copy sit on the page the same way
BASE = (':root{color-scheme:light;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)}'
        'body{margin:0;font:14px system-ui,sans-serif;background:#faf9f5}:root:not([data-theme=light]) body,:root[data-theme=dark] body{background:#0f1012}:root:not([data-theme=light]){background:#0f1012}img{max-width:100%}[hidden]{display:none!important}')
VIEWPORT = '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'

# the whole document. Its policy lets nothing in from outside: no script, style, font or picture but its own. The network is
# open only for what you turn on yourself, a repository, a model or the weather, whose addresses are yours to choose.
CSP = ("default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: blob:; font-src data:; "
       "media-src blob: data:; connect-src 'self' https: http:; base-uri 'none'; form-action 'none'")
index = ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n' + VIEWPORT + '\n<meta http-equiv="Content-Security-Policy" content="' + CSP + '">\n'
         '<meta name="referrer" content="no-referrer">\n<meta name="theme-color" content="#000000">\n<meta name="color-scheme" content="dark">\n'
         '<meta name="description" content="Everything you have in hand, in one view: tasks, notes and dates, kept as files you own.">\n'
         '<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27%3E%3Crect width=%2724%27 height=%2724%27 fill=%27%23000%27/%3E%3Cellipse cx=%2712%27 cy=%2713%27 rx=%2710%27 ry=%273.6%27 fill=%27none%27 stroke=%27%23ece8e4%27/%3E%3Ccircle cx=%2712%27 cy=%2710.4%27 r=%273.4%27 fill=%27%23ece8e4%27/%3E%3Ccircle cx=%2720.2%27 cy=%2713.9%27 r=%271.3%27 fill=%27%238e7bff%27/%3E%3C/svg%3E">\n'
         '<style>' + BASE + '</style>\n</head>\n<body>\n' + page + '</body>\n</html>\n')
# an app's web view may not know the insets by env(); its shell hands them over as variables, which come first when they are there
index = re.sub(r"env\(safe-area-inset-(top|right|bottom|left)(?:,0px)?\)", r"var(--safe-area-inset-\1,env(safe-area-inset-\1,0px))", index)
with open(os.path.join(DIST, "index.html"), "w", encoding="utf-8") as f:
    f.write(index)

# local test copy: the same skeleton, and no first screen unless a test asks for it
skeleton = ('<!doctype html><html><head><meta charset=utf8>' + VIEWPORT + '<style>' + BASE + '</style>'
            '<script>try{if(location.search.indexOf("welcome=1")<0)localStorage.setItem("tracker.welcomeSeen","true")}catch(e){}</script></head><body>')
with open(os.path.join(DIST, "test.html"), "w", encoding="utf-8") as f:
    f.write(skeleton + page + "</body></html>")
print("built", out, len(page), "bytes, version", VERSION, "with fonts" if FONTS else "without fonts", "(sample data)" if SAMPLE else "(your data)")
