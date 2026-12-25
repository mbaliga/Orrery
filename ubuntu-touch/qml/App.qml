// The page in a web view, and the few calls it makes of the app around it (native/README.md). Nothing here needs Ubuntu Touch
// itself, so that tests/start.sh can start it on any machine with Qt 5.15; what does need it comes in through Main.qml.
import QtQuick 2.12
import QtWebEngine 1.7

Item {
    id: root

    // how large a page pixel is on this screen
    property real factor: 1
    // the QML file that picks and hands over files
    property string hubFrom: ""
    // set only by the start test: its script, and where a saved file goes without anyone to ask
    property string check: ""
    property string saveTo: ""

    Shell {
        id: shell
        page: web
        files: hub.item
        check: root.check
    }

    WebEngineProfile {
        id: kept
        storageName: "orrery"
        offTheRecord: false
        persistentCookiesPolicy: WebEngineProfile.NoPersistentCookies
        httpCacheType: WebEngineProfile.NoCache
        onDownloadRequested: function (download) {
            download.path = root.saveTo !== "" ? root.saveTo : kept.persistentStoragePath + "/" + shell.fileName()
            download.accept()
        }
        onDownloadFinished: function (download) {
            shell.saved(download, root.saveTo !== "")
        }
    }

    WebEngineView {
        id: web
        anchors.fill: parent
        profile: kept
        backgroundColor: "black"
        zoomFactor: root.factor
        url: Qt.resolvedUrl("../www/index.html")
        settings.localContentCanAccessRemoteUrls: true
        settings.showScrollBars: false
        settings.pluginsEnabled: false

        userScripts: root.check === "" ? [bridge] : [bridge, test]

        // a call waits in the page; the page says so in one word on its console, and the answer goes back as a script
        onJavaScriptConsoleMessage: function (level, message, line, source) {
            if (message === "orrery-shell") web.runJavaScript("OrreryNative.take()", shell.answer)
            else if (level === WebEngineView.ErrorMessageLevel) console.log("page: " + message + " (" + line + ")")
        }
        // the window shows the page and nothing else; a link to anywhere else opens in the browser
        onNavigationRequested: function (request) {
            var to = request.url.toString()
            if (to.indexOf("file:") === 0 || to.indexOf("blob:") === 0) return
            request.action = WebEngineNavigationRequest.IgnoreRequest
            if (/^https?:/.test(to)) Qt.openUrlExternally(request.url)
        }
        onNewViewRequested: function (request) {
            if (/^https?:/.test(request.requestedUrl.toString())) Qt.openUrlExternally(request.requestedUrl)
        }
        onFileDialogRequested: function (request) {
            if (!hub.item) return
            request.accepted = true
            hub.item.pick(request)
        }
        onRenderProcessTerminated: web.reload()
    }

    WebEngineScript {
        id: bridge
        name: "bridge"
        injectionPoint: WebEngineScript.DocumentCreation
        worldId: WebEngineScript.MainWorld
        sourceUrl: Qt.resolvedUrl("bridge.js")
    }
    WebEngineScript {
        id: test
        name: "check"
        injectionPoint: WebEngineScript.DocumentReady
        worldId: WebEngineScript.MainWorld
        sourceCode: root.check
    }

    Loader {
        id: hub
        anchors.fill: parent
        source: root.hubFrom
    }
}
