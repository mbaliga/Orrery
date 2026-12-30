# The shells

One page (`web/`) is the whole interface on every platform. A shell puts it in a window and lends it what a page cannot have.
Every shell answers the same calls, so nothing in the page knows which one it is in (`web/src/shell.js` is the only file that asks).

| shell | where | web view | secrets |
|---|---|---|---|
| Android | `mobile/android` (Capacitor, one plugin of our own) | Android System WebView | AES key in the Android keystore |
| iPhone, iPad | `mobile/ios` (Capacitor, the same plugin in Swift) | WKWebView | keychain, this device only |
| Linux, Windows, Mac | `desktop/` (Rust: tao and wry) | WebKitGTK, WebView2, WKWebView | Secret Service, Credential Manager, keychain |
| Ubuntu Touch | `ubuntu-touch/` (QML) | QtWebEngine 5.15 | the app's own confined folder (the system has no keyring for such apps) |

## The calls

A shell without Capacitor sets `window.OrreryNative = { platform, call(method, params) → Promise }` before the page runs.

| method | in | out |
|---|---|---|
| `info` | | `{ version, fontScale }` |
| `backState` | `{ can }`: whether back has something to close in the page | |
| `secretSet` | `{ key, value }` | |
| `secretGet` | `{ key }` | `{ value }`, or null |
| `secretRemove` | `{ key }` | |
| `mirrorWrite` | `{ text }`: the workspace, kept outside the web view's storage; empty text removes it | |
| `mirrorRead` | | `{ text }` |
| `saveFile` | `{ name, mime, base64 }`: through the system's own dialog | `{ saved }` |
| `widgetsWrite` | `{ text }`: what the home screen widgets may say, Android only ([docs](../docs/WIDGETS.md)) | |
| `widgetsPress` | Android only | `{ what }`: the word of the last press on a widget, once |

A refusal rejects with a sentence a person can read. Back is `T.back()` in the page: it closes what is on top and says whether it did.

## The start test

`check.js` is a first minute with the app, run inside it by its own CI lane: the first screen, an empty workspace, a task, a secret
kept and forgotten, a file saved, and the workspace brought back after the web view's storage is wiped. A shell started in its
check mode puts the script in the page and answers two more calls, `phase` (how many times the page has started) and `checked`
(`{ ok, log }`). A shipped app never carries it in.
