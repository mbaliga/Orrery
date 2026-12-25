# Orrery on Ubuntu Touch

The page in a web view, in QML; nothing is compiled, so one click serves every device on 24.04.

| file | what |
|---|---|
| `qml/Main.qml` | what only the phone has: Lomiri's window, its size unit and its keyboard |
| `qml/App.qml` | the web view and the calls between page and app |
| `qml/Shell.qml` | the answers, kept in the app's confined folder ([`native/README.md`](../native/README.md)) |
| `qml/Files.qml` | files in and out through the content hub |

```bash
./stage.sh                 # builds the page and puts it in www/
clickable build            # the click, in build/
tests/start.sh             # needs qmlscene and QtWebEngine 5.15: runs a first minute with the QML that ships
```

The start test uses a desktop web engine of the version the phone carries. `Main.qml` and `Files.qml` need Lomiri and have not been
started anywhere yet: that takes a phone. The app asks for the network, the web view and the content hub, and nothing else.
