// The app, told to run the start test. Desktop QtWebEngine 5.15, the version Ubuntu Touch 24.04 carries; not a device.
import QtQuick 2.12
import QtQuick.Window 2.12
import "../qml"

Window {
    visible: true
    width: 412
    height: 846
    App {
        anchors.fill: parent
        check: "@CHECK@"
        saveTo: "@SAVE@"
    }
}
