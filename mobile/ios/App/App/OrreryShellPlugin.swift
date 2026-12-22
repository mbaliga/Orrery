import Capacitor
import Security
import UIKit

/// What the page asks of the app around it. The calls, the same in every shell, are described in native/README.md.
class OrreryShellPlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentPickerDelegate {
    let identifier = "OrreryShellPlugin"
    let jsName = "OrreryShell"
    let pluginMethods: [CAPPluginMethod] = [
        "info", "backState", "secretSet", "secretGet", "secretRemove", "mirrorWrite", "mirrorRead", "saveFile", "phase", "checked"
    ].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    private let secrets = Secrets()
    private var saving: CAPPluginCall?

    @objc func info(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve([
                "version": Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "",
                "fontScale": Double(UIFontMetrics.default.scaledValue(for: 100) / 100)
            ])
        }
    }

    /// An iPhone has no back button of its own; the page closes things by itself.
    @objc func backState(_ call: CAPPluginCall) { call.resolve() }

    // MARK: secrets

    @objc func secretSet(_ call: CAPPluginCall) {
        guard let key = call.getString("key"), let value = call.getString("value") else { return call.reject("a key and a value are needed") }
        if secrets.set(key, value) { call.resolve() } else { call.reject("the keychain refused") }
    }

    @objc func secretGet(_ call: CAPPluginCall) {
        if let v = secrets.get(call.getString("key") ?? "") { call.resolve(["value": v]) } else { call.resolve([:]) }
    }

    @objc func secretRemove(_ call: CAPPluginCall) {
        secrets.remove(call.getString("key") ?? "")
        call.resolve()
    }

    // MARK: the app's own copy of the workspace, beside what the web view keeps

    private var mirror: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("workspace.json")
    }

    @objc func mirrorWrite(_ call: CAPPluginCall) {
        let text = call.getString("text") ?? ""
        do {
            if text.isEmpty {
                if FileManager.default.fileExists(atPath: mirror.path) { try FileManager.default.removeItem(at: mirror) }
            } else {
                try Data(text.utf8).write(to: mirror, options: .atomic)
            }
            call.resolve()
        } catch {
            call.reject("the copy could not be written")
        }
    }

    @objc func mirrorRead(_ call: CAPPluginCall) {
        call.resolve(["text": (try? String(contentsOf: mirror, encoding: .utf8)) ?? ""])
    }

    // MARK: a file you save where you choose, through the Files sheet

    @objc func saveFile(_ call: CAPPluginCall) {
        guard let b64 = call.getString("base64"), let bytes = Data(base64Encoded: b64) else { return call.reject("nothing to save") }
        let name = ((call.getString("name") ?? "orrery") as NSString).lastPathComponent
        let file = FileManager.default.temporaryDirectory.appendingPathComponent(name)
        do { try bytes.write(to: file, options: .atomic) } catch { return call.reject("it could not be prepared") }
        #if DEBUG
        if Check.on { return call.resolve(["saved": true]) }
        #endif
        DispatchQueue.main.async {
            guard self.saving == nil, let from = self.bridge?.viewController else { return call.reject("a file is being saved already") }
            self.saving = call
            let sheet = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
            sheet.delegate = self
            from.present(sheet, animated: true)
        }
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) { finish(true) }
    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { finish(false) }
    private func finish(_ saved: Bool) {
        saving?.resolve(["saved": saved])
        saving = nil
    }

    // MARK: only for the start test (native/check.js), and only in a debug build

    @objc func phase(_ call: CAPPluginCall) {
        #if DEBUG
        if Check.on { return call.resolve(Check.phase(call)) }
        #endif
        call.reject("no such call")
    }

    @objc func checked(_ call: CAPPluginCall) {
        #if DEBUG
        if Check.on { return Check.finish(call) }
        #endif
        call.reject("no such call")
    }
}

/// The keychain: this device only, readable while it is unlocked, never in iCloud and never in a backup to another device.
struct Secrets {
    init() {
        // the keychain outlives an app that is deleted; a fresh install starts without what the last one kept
        let mark = "secrets.started"
        if !UserDefaults.standard.bool(forKey: mark) {
            SecItemDelete([kSecClass: kSecClassGenericPassword, kSecAttrService: service] as CFDictionary)
            UserDefaults.standard.set(true, forKey: mark)
        }
    }

    private let service = "com.asoc.orrery"
    private func query(_ key: String) -> [CFString: Any] {
        [kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecAttrAccount: key]
    }

    func set(_ key: String, _ value: String) -> Bool {
        remove(key)
        var q = query(key)
        q[kSecValueData] = Data(value.utf8)
        q[kSecAttrAccessible] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        return SecItemAdd(q as CFDictionary, nil) == errSecSuccess
    }

    func get(_ key: String) -> String? {
        var q = query(key)
        q[kSecReturnData] = true
        var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    func remove(_ key: String) { SecItemDelete(query(key) as CFDictionary) }
}
