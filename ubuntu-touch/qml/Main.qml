// Orrery on Ubuntu Touch.
import QtQuick 2.12
import Lomiri.Components 1.3

MainView {
    id: main
    // also names the one folder a confined app may write to, so the page is only loaded once this has taken effect
    applicationName: "orrery.asoc"
    width: units.gu(45)
    height: units.gu(80)
    backgroundColor: "black"
    anchorToKeyboard: true

    Loader { id: app; anchors.fill: parent }
    // Lomiri measures in grid units, eight page pixels each
    Component.onCompleted: app.setSource("App.qml", { factor: units.gu(1) / 8, hubFrom: "Files.qml" })
}
