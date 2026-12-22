// Files come and go through the system's content hub: you pick the app that gives a file or takes it, and nothing else is opened.
import QtQuick 2.12
import Lomiri.Components 1.3
import Lomiri.Content 1.3

Rectangle {
    id: sheet
    visible: false
    color: theme.palette.normal.background

    property var request: null
    property var done: null
    property string file: ""
    property var transfer: null

    function pick(r) { sheet.request = r; sheet.file = ""; sheet.visible = true }
    function give(url, then) { sheet.file = url; sheet.done = then; sheet.visible = true }
    function end(ok, paths) {
        sheet.visible = false
        sheet.transfer = null
        if (sheet.request) { var r = sheet.request; sheet.request = null; if (paths && paths.length) r.dialogAccept(paths); else r.dialogReject() }
        if (sheet.done) { var f = sheet.done; sheet.done = null; f(ok) }
    }

    Component { id: item; ContentItem {} }

    ContentPeerPicker {
        anchors.fill: parent
        visible: parent.visible
        contentType: ContentType.All
        handler: sheet.file !== "" ? ContentHandler.Destination : ContentHandler.Source
        onPeerSelected: {
            peer.selectionType = ContentTransfer.Single
            sheet.transfer = peer.request()
            if (sheet.file !== "") {
                sheet.transfer.items = [item.createObject(sheet, { url: sheet.file })]
                sheet.transfer.state = ContentTransfer.Charged
                sheet.end(true)
            }
        }
        onCancelPressed: sheet.end(false)
    }

    Connections {
        target: sheet.transfer
        onStateChanged: {
            if (!sheet.transfer || !sheet.request) return
            if (sheet.transfer.state === ContentTransfer.Charged) {
                var paths = []
                for (var i = 0; i < sheet.transfer.items.length; i++) paths.push(sheet.transfer.items[i].url.toString().replace("file://", ""))
                sheet.end(true, paths)
            } else if (sheet.transfer.state === ContentTransfer.Aborted) sheet.end(false)
        }
    }
}
