import Capacitor
import UIKit
import WebKit

/// The one screen: the page, with our plugin beside it.
class OrreryViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(OrreryShellPlugin())
        #if DEBUG
        if let js = Check.script {
            webView?.configuration.userContentController.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        }
        #endif
    }
}

#if DEBUG
/// The start test: the lane names native/check.js in the environment when it launches the app in the simulator, and reads what is
/// printed. Nothing of it is in a release build.
enum Check {
    static let script: String? = ProcessInfo.processInfo.environment["ORRERY_CHECK"].flatMap { try? String(contentsOfFile: $0, encoding: .utf8) }
    static var on: Bool { script != nil }
    private static var starts = 0
    private static var kept: JSObject = [:]

    static func phase(_ call: CAPPluginCall) -> JSObject {
        if let log = call.getArray("log") {
            kept = ["log": log, "bad": call.getInt("bad") ?? 0]
            return [:]
        }
        starts += 1
        return kept.merging(["n": starts - 1]) { _, new in new }
    }

    static func finish(_ call: CAPPluginCall) {
        for line in call.getArray("log") ?? [] { print("check: \(line)") }
        let ok = call.getBool("ok") ?? false
        print(ok ? "check ok" : "check FAILED")
        fflush(stdout)
        call.resolve()
        // left open, so that the lane can take a picture of the first screen before it closes the app
    }
}
#endif
