// The answers to the page's calls. What is kept lies in the app's own confined data, which no other app can read; the system has
// no keyring that a confined app may use, so a token is as safe as that folder and not safer (docs/NOT_YET.md).
import QtQuick 2.12
import QtQuick.LocalStorage 2.0

QtObject {
    id: shell
    property var page
    property var files
    property string check: ""

    property var _save: null
    property int _starts: 0
    property var _log: []
    property int _bad: 0

    function db(work) {
        var out = null
        LocalStorage.openDatabaseSync("orrery", "1", "kept by the app", 1000000).transaction(function (t) {
            t.executeSql("CREATE TABLE IF NOT EXISTS kept (k TEXT PRIMARY KEY, v TEXT)")
            out = work(t)
        })
        return out
    }
    function put(k, v) { db(function (t) { t.executeSql("INSERT OR REPLACE INTO kept VALUES (?, ?)", [k, v]) }) }
    function get(k) { return db(function (t) { var r = t.executeSql("SELECT v FROM kept WHERE k = ?", [k]); return r.rows.length ? r.rows.item(0).v : null }) }
    function drop(k) { db(function (t) { t.executeSql("DELETE FROM kept WHERE k = ?", [k]) }) }

    function tell(id, ok, value) {
        page.runJavaScript("OrreryNative.answer(" + id + "," + ok + "," + JSON.stringify(value === undefined ? null : value) + ")")
    }

    function answer(text) {
        var calls = JSON.parse(text || "[]")
        for (var i = 0; i < calls.length; i++) {
            var c = calls[i]
            try {
                if (c.method === "saveFile") { shell._save = { id: c.id, name: c.params.name }; continue }
                tell(c.id, true, act(c.method, c.params))
            } catch (e) {
                tell(c.id, false, typeof e === "string" ? e : "the app could not keep that")
            }
        }
    }

    function act(m, p) {
        switch (m) {
        case "info": return { version: "", fontScale: 1 }
        case "backState": return null
        case "secretSet": put("secret:" + p.key, p.value); return null
        case "secretGet": return { value: get("secret:" + p.key) }
        case "secretRemove": drop("secret:" + p.key); return null
        case "mirrorWrite": if (p.text) put("mirror", p.text); else drop("mirror"); return null
        case "mirrorRead": return { text: get("mirror") || "" }
        }
        if (check !== "" && m === "phase") {
            if (p.log) { _log = p.log; _bad = p.bad; return null }
            return { n: _starts++, log: _log, bad: _bad }
        }
        if (check !== "" && m === "checked") {
            for (var i = 0; i < p.log.length; i++) console.log("check: " + p.log[i])
            console.log(p.ok ? "check ok" : "check FAILED")
            Qt.quit()
            return null
        }
        throw "no such call"
    }

    // a download the page started for saveFile: first into the app's own folder, then to the app you pick for it
    function fileName() { return (_save && _save.name || "orrery").replace(/[\/\\]/g, "-") }
    function saved(download, alone) {
        var s = _save
        _save = null
        if (!s) return
        if (download.state !== 2 /* completed */) return tell(s.id, false, "it could not be prepared")
        if (alone) return tell(s.id, true, { saved: true })
        if (!files) return tell(s.id, false, "this system has no way to hand over a file")
        files.give("file://" + download.path, function (ok) { tell(s.id, true, { saved: ok }) })
    }
}
