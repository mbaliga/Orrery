# Orrery

*A System of Cells.* Your tasks, notes and dates on one quiet black page: as a board, a day, a year and a long view. It starts empty,
needs no account and works without a connection. There is no telemetry and no server of ours. If you write code, it can also read the
history of your repositories and draw every project beside the plan.

**Your workspace is yours.** It lives on your device. Connect a git repository you own (GitHub, Gitea, Forgejo) and it lives there too,
as Markdown files with a few lines of front matter that any editor can read. Changes made in two places are brought together field by
field; where they truly disagree you are shown both and you choose.

| | where | state |
|---|---|---|
| The page | [`web/`](web/README.md) | the whole interface, one HTML file, no framework and no bundler |
| Android | [`mobile/`](mobile/README.md) | `com.asoc.orrery`, started on an emulator by every build |
| iPhone, iPad | [`mobile/ios`](mobile/README.md) | started in a simulator, not signed |
| Linux, Windows, Mac | [`desktop/`](desktop/README.md) | one small program in Rust, not signed |
| Ubuntu Touch | [`ubuntu-touch/`](ubuntu-touch/README.md) | a click, started on a desktop with the same web engine |

Every app is a thin shell around the same page; [`native/README.md`](native/README.md) says what a shell lends it.

- [What it does not do yet](docs/NOT_YET.md)
- [Privacy](docs/PRIVACY.md), and [what to answer in the Play Console](docs/PLAY_STORE.md)
- [Twelve things to check on a real device](docs/DEVICE_CHECKS.md)

## Try it

```bash
(cd web/fonts && npm install)              # the two typefaces, once
cd web && ORRERY_PUBLIC=1 python3 build.py
```

Open `web/dist/index.html`. The first screen offers to start empty, look round an invented sample, or open what you exported before.

## Licence

Apache-2.0. The page carries Archivo and JetBrains Mono, both under the SIL Open Font License ([texts](web/fonts/LICENSES.txt)), and a
vendored copy of the drawing modules from [Shared-Libraries-asoc](https://github.com/mbaliga/Shared-Libraries-asoc).
