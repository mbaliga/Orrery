# Orrery on Linux, Windows and Mac

One window with the page in it, in Rust on [tao](https://github.com/tauri-apps/tao) and [wry](https://github.com/tauri-apps/wry). It
uses the system's own web view, so the program is a few megabytes. `src/main.rs` is the window, `src/shell.rs` answers the page's
calls ([`native/README.md`](../native/README.md)).

```bash
(cd ../web/fonts && npm install) && (cd ../web && ORRERY_PUBLIC=1 ORRERY_FONTS=required python3 build.py)
cargo build --release        # Linux needs libwebkit2gtk-4.1-dev, libgtk-3-dev and libdbus-1-dev
packaging/linux.sh           # .deb and .tar.gz in out/    (packaging/mac.sh makes Orrery.app)
```

| | needs | your data |
|---|---|---|
| Linux | WebKitGTK 4.1; a keyring (GNOME Keyring, KWallet) to keep a token | `~/.local/share/orrery` |
| Windows | WebView2, part of Windows 11 | `%LOCALAPPDATA%\Orrery` |
| Mac | macOS 11 or later | `~/Library/Application Support/com.asoc.orrery` |

A folder named `orrery-data` beside the program is used instead when there is one, so a stick can carry both (the token stays in the
computer's keyring).

`orrery --check report.txt` runs the start test in the real window and writes what it saw; `.github/workflows/desktop.yml` does this on
all three systems. Nothing is signed: Windows and macOS warn before the first start.
