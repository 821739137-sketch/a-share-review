import AppKit
import ApplicationServices
import Foundation
import UniformTypeIdentifiers
import WebKit

private let homeURL = URL(string: "reviewdesk://app/index.html")!
private let appName = "🔥A股复盘"
private let supportFolderName = "复盘台社区版"

private enum AppError: LocalizedError {
    case invalidRequest, unavailable, readRecords, alreadyOpen

    var errorDescription: String? {
        switch self {
        case .invalidRequest: return "无法处理这项请求。"
        case .unavailable: return "公开数据源暂不可用。"
        case .readRecords: return "无法读取本机复盘记录，原文件已保留。"
        case .alreadyOpen: return "🔥A股复盘已打开，请切回正在使用的窗口。"
        }
    }
}

private final class AppFiles {
    private let recordsFile: URL
    private let attachments: URL
    private let lockFile: FileHandle
    private(set) var records: [String: String] = [:]

    init(folder: URL) throws {
        recordsFile = folder.appendingPathComponent("记录.json")
        attachments = folder.appendingPathComponent("附件", isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true,
                                                attributes: [.posixPermissions: 0o700])
        let descriptor = open(folder.appendingPathComponent(".lock").path, O_CREAT | O_RDWR, mode_t(0o600))
        guard descriptor != -1 else { throw AppError.readRecords }
        lockFile = FileHandle(fileDescriptor: descriptor, closeOnDealloc: true)
        guard flock(descriptor, LOCK_EX | LOCK_NB) == 0 else { throw AppError.alreadyOpen }
        try FileManager.default.createDirectory(at: attachments, withIntermediateDirectories: true,
                                                attributes: [.posixPermissions: 0o700])
        if FileManager.default.fileExists(atPath: recordsFile.path) {
            do {
                records = try JSONDecoder().decode([String: String].self, from: Data(contentsOf: recordsFile))
                if let document = records["review-desk-v1"],
                   (try JSONSerialization.jsonObject(with: Data(document.utf8))) as? [String: Any] == nil {
                    throw AppError.readRecords
                }
            } catch {
                throw AppError.readRecords
            }
        }
    }

    func write(_ value: String, to key: String) throws {
        guard ["review-desk-v1", "review-desk-market-sort", "review-desk-broker-sync", "review-desk-broker-client", "review-desk-broker-modern-trades"].contains(key) else { throw AppError.invalidRequest }
        var next = records
        next[key] = value
        try JSONEncoder().encode(next).write(to: recordsFile, options: .atomic)
        records = next
    }

    func attachment(_ operation: String, key: String, text: String?) throws -> String? {
        guard key.range(of: #"^(image:|quotes:bars:)[a-zA-Z0-9:|.\-]{1,100}$"#, options: .regularExpression) != nil else {
            throw AppError.invalidRequest
        }
        let filename = Data(key.utf8).base64EncodedString().replacingOccurrences(of: "/", with: "_")
        let url = attachments.appendingPathComponent(filename + ".json")
        let exists = FileManager.default.fileExists(atPath: url.path)
        switch operation {
        case "get": return exists ? try String(contentsOf: url, encoding: .utf8) : nil
        case "put":
            guard let text else { throw AppError.invalidRequest }
            try Data(text.utf8).write(to: url, options: .atomic)
            return nil
        case "delete":
            if exists { try FileManager.default.removeItem(at: url) }
            return nil
        default: throw AppError.invalidRequest
        }
    }
}

private final class EmbeddedAssets: NSObject, WKURLSchemeHandler {
    private let folder: URL
    private let types = ["index.html": "text/html", "style.css": "text/css", 
                         "data.js": "text/javascript", "app.js": "text/javascript",
                         "quotes.js": "text/javascript", "news.js": "text/javascript", "review-stats.js": "text/javascript",
                         "layout.css": "text/css"]

    init(folder: URL) { self.folder = folder }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, url.host == homeURL.host,
              let type = types[url.lastPathComponent], url.path == "/" + url.lastPathComponent else {
            task.didFailWithError(AppError.invalidRequest)
            return
        }
        do {
            let data = try Data(contentsOf: folder.appendingPathComponent(url.lastPathComponent))
            let headers = ["Content-Type": "\(type); charset=utf-8",
                           "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; base-uri 'none'; form-action 'none'"]
            task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!)
            task.didReceive(data)
            task.didFinish()
        } catch {
            task.didFailWithError(error)
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

private final class PublicData: NSObject, URLSessionTaskDelegate {
    private let paths: [String: Set<String>] = [
        "push2.eastmoney.com": ["/api/qt/ulist.np/get", "/api/qt/clist/get"],
        "79.push2.eastmoney.com": ["/api/qt/clist/get"],
        "emweb.securities.eastmoney.com": ["/PC_HSF10/CoreConception/PageAjax"],
        "push2delay.eastmoney.com": ["/api/qt/ulist.np/get", "/api/qt/clist/get", "/api/qt/stock/get"],
        "searchapi.eastmoney.com": ["/api/suggest/get"],
        "push2his.eastmoney.com": ["/api/qt/stock/kline/get", "/api/qt/stock/trends2/get", "/api/qt/stock/fflow/daykline/get"],
        "push2ex.eastmoney.com": ["/getTopicZTPool", "/getTopicDTPool", "/getTopicZBPool", "/getAllStockChanges"],
        "ifzq.gtimg.cn": ["/appstock/app/fqkline/get", "/appstock/app/day/query"],
        "api-one-wscn.awtmt.com": ["/apiv1/content/lives"],
        "np-anotice-stock.eastmoney.com": ["/api/security/ann"],
        "datacenter-web.eastmoney.com": ["/api/data/v1/get"]
    ]
    private lazy var session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = 9
        config.timeoutIntervalForResource = 12
        config.httpShouldSetCookies = false
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        return URLSession(configuration: config, delegate: self, delegateQueue: nil)
    }()

    @MainActor func get(_ address: String) async throws -> String {
        guard let url = URL(string: address), url.scheme == "https", let host = url.host,
              url.user == nil, url.password == nil, url.port == nil, paths[host]?.contains(url.path) == true else {
            throw AppError.invalidRequest
        }
        let (data, response) = try await session.data(from: url)
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode),
              let text = String(data: data, encoding: .utf8) else { throw AppError.unavailable }
        return text
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

private final class DesktopApp: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandlerWithReply {
    private var window: NSWindow!
    private var webView: WKWebView!
    private var files: AppFiles!
    private let publicData = PublicData()
    @MainActor private lazy var voiceInput = VoiceInput()
    private let brokerQueue = DispatchQueue(label: "ReviewDesk broker reader", qos: .userInitiated)

    func applicationDidFinishLaunching(_ notification: Notification) {
        do {
            let support = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                                       appropriateFor: nil, create: true)
            let defaultFolder = support.appendingPathComponent(supportFolderName, isDirectory: true)
            let folder = defaultFolder
            files = try AppFiles(folder: folder)
            let resources = Bundle.main.resourceURL!
            let columns = try String(contentsOf: resources.appendingPathComponent("BrokerColumns.json"), encoding: .utf8)
            let initial = String(decoding: try JSONEncoder().encode(files.records), as: UTF8.self)
            let bridge = try String(contentsOf: resources.appendingPathComponent("DesktopBridge.js"), encoding: .utf8)
            let config = WKWebViewConfiguration()
            config.websiteDataStore = .nonPersistent()
            config.setURLSchemeHandler(EmbeddedAssets(folder: resources.appendingPathComponent("web")), forURLScheme: "reviewdesk")
            config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "reviewDesk")
            config.userContentController.addUserScript(WKUserScript(source: "window.reviewDeskInitialRecords = \(initial);\nwindow.reviewDeskBrokerColumns = \(columns);\n" + bridge,
                                                                    injectionTime: .atDocumentStart, forMainFrameOnly: true))
            webView = WKWebView(frame: .zero, configuration: config)
            webView.navigationDelegate = self
            webView.uiDelegate = self
            window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1260, height: 850),
                              styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
            window.title = appName
            window.minSize = NSSize(width: 620, height: 440)
            window.contentView = webView
            window.center()
            window.setFrameAutosaveName("ReviewDesk Community Window")
            configureMenu()
            showWindow()
            webView.load(URLRequest(url: homeURL))
        } catch {
            let alert = NSAlert(error: error)
            alert.messageText = "\(appName)无法打开"
            alert.runModal()
            NSApp.terminate(nil)
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    @MainActor func applicationWillTerminate(_ notification: Notification) {
        voiceInput.reset()
    }

    private func showWindow() {
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    private func configureMenu() {
        let menu = NSMenu()
        let appMenu = NSMenu(title: appName)
        appMenu.addItem(withTitle: "关于\(appName)", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        let backup = appMenu.addItem(withTitle: "备份与恢复", action: #selector(showBackup), keyEquivalent: "b")
        backup.target = self
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "退出\(appName)", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let editMenu = NSMenu(title: "编辑")
        for (label, action, key) in [("撤销", "undo:", "z"), ("重做", "redo:", "Z"), ("剪切", "cut:", "x"),
                                     ("复制", "copy:", "c"), ("粘贴", "paste:", "v"), ("全选", "selectAll:", "a")] {
            editMenu.addItem(withTitle: label, action: Selector(action), keyEquivalent: key)
        }
        for submenu in [appMenu, editMenu] {
            let item = NSMenuItem(title: submenu.title, action: nil, keyEquivalent: "")
            item.submenu = submenu
            menu.addItem(item)
        }
        NSApp.mainMenu = menu
    }

    @objc private func showBackup() {
        webView.evaluateJavaScript("document.querySelector('.sidebar-foot [data-act=backup]').click()")
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler reply: @escaping (Any?, String?) -> Void) {
        let origin = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, origin.`protocol` == homeURL.scheme, origin.host == homeURL.host,
              let body = message.body as? [String: Any], let action = body["action"] as? String else {
            reply(nil, AppError.invalidRequest.localizedDescription)
            return
        }
        do {
            switch action {
            case "speechStart", "speechStatus", "speechStop", "speechCancel":
                guard let id = body["id"] as? String, !id.isEmpty, id.count <= 64 else { throw AppError.invalidRequest }
                Task { @MainActor in
                    switch action {
                    case "speechStart": reply(await voiceInput.start(id), nil)
                    case "speechStatus": reply(voiceInput.status(id), nil)
                    case "speechStop": reply(voiceInput.stop(id), nil)
                    default:
                        voiceInput.cancel(id)
                        reply(NSNull(), nil)
                    }
                }
            case "store":
                guard let value = body["value"] as? String, let key = body["key"] as? String else { throw AppError.invalidRequest }
                try files.write(value, to: key)
                reply(NSNull(), nil)
            case "attachment":
                guard let operation = body["operation"] as? String, let key = body["key"] as? String else { throw AppError.invalidRequest }
                reply(try files.attachment(operation, key: key, text: body["value"] as? String) as Any? ?? NSNull(), nil)
            case "quote":
                guard let url = body["url"] as? String else { throw AppError.invalidRequest }
                Task {
                    do { reply(try await publicData.get(url), nil) }
                    catch { reply(nil, error.localizedDescription) }
                }
            case "saveFile":
                guard let text = body["text"] as? String, let name = body["name"] as? String else { throw AppError.invalidRequest }
                saveFile(name, text: text, reply: reply)
            case "openModernBroker":
                guard let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: ModernBroker.bundleID) else {
                    throw BrokerReadError("这台 Mac 上没有找到东方财富新版。")
                }
                if let app = NSRunningApplication.runningApplications(withBundleIdentifier: ModernBroker.bundleID).first {
                    app.unhide()
                    if app.activate(options: [.activateIgnoringOtherApps, .activateAllWindows]) { reply(true, nil); return }
                }
                NSWorkspace.shared.openApplication(at: url, configuration: NSWorkspace.OpenConfiguration()) { app, error in
                    reply(app != nil, error?.localizedDescription)
                }
            case "listBrokerTargets":
                reply(GenericBroker.applications(), nil)
            case "readGenericBroker":
                guard let kind = body["kind"] as? String, ["trade", "position"].contains(kind),
                      let id = body["target"] as? String, let pid = Int32(id),
                      pid != ProcessInfo.processInfo.processIdentifier,
                      let broker = NSRunningApplication(processIdentifier: pid),
                      broker.activationPolicy == .regular else {
                    throw BrokerReadError("请重新选择已打开的交易软件。")
                }
                if !AXIsProcessTrusted() {
                    let options = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary
                    _ = AXIsProcessTrustedWithOptions(options)
                    throw BrokerReadError("请在系统设置的「辅助功能」中允许🔥A股复盘读取交易表，或复制表格导入。")
                }
                let schema = Bundle.main.resourceURL!.appendingPathComponent("BrokerColumns.json")
                let columns = try JSONDecoder().decode(GenericBrokerColumns.self, from: Data(contentsOf: schema))
                brokerQueue.async {
                    do {
                        let result = try BrokerTable.readGeneric(app: broker, kind: kind, columns: columns)
                        DispatchQueue.main.async { reply(result, nil) }
                    } catch {
                        DispatchQueue.main.async { reply(nil, error.localizedDescription) }
                    }
                }
            case "readBroker":
                guard let source = body["source"] as? String, ["classic", "modern"].contains(source),
                      let expected = body["kind"] as? String, ["", "trade", "position"].contains(expected) else { throw AppError.invalidRequest }
                let prompt = body["prompt"] as? Bool == true
                if source == "modern" {
                    guard expected != "" else { throw AppError.invalidRequest }
                    Task.detached {
                        do {
                            if let direct = BrokerTable.readModern(expected) {
                                await MainActor.run { reply(direct, nil) }
                                return
                            }
                            guard await MainActor.run(body: { CGPreflightScreenCaptureAccess() }) else {
                                if prompt { await MainActor.run { _ = CGRequestScreenCaptureAccess() } }
                                throw BrokerReadError("东方财富新版没有提供可直接读取的表格文字。请允许 macOS「屏幕与系统音频录制」，再重新打开🔥A股复盘。窗口图像只在本机识别。")
                            }
                            let result = try await ModernBroker.read(expected)
                            await MainActor.run { reply(result, nil) }
                        } catch {
                            let reason = error.localizedDescription
                            await MainActor.run { reply(nil, reason) }
                        }
                    }
                    return
                }
                if prompt, !AXIsProcessTrusted() {
                    let options = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary
                    _ = AXIsProcessTrustedWithOptions(options)
                }
                brokerQueue.async {
                    do {
                        let result = try BrokerTable.read(expected)
                        DispatchQueue.main.async { reply(result, nil) }
                    } catch {
                        let reason = error.localizedDescription
                        DispatchQueue.main.async { reply(nil, reason) }
                    }
                }
            default: throw AppError.invalidRequest
            }
        } catch {
            reply(nil, error.localizedDescription)
        }
    }

    private func saveFile(_ name: String, text: String, reply: @escaping (Any?, String?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = name
        panel.allowedContentTypes = [name.hasSuffix(".csv") ? .commaSeparatedText : .json]
        panel.beginSheetModal(for: window) { result in
            guard result == .OK, let url = panel.url else { reply(false, nil); return }
            do {
                try Data(text.utf8).write(to: url, options: .atomic)
                reply(true, nil)
            } catch {
                reply(nil, error.localizedDescription)
            }
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = action.request.url, url.scheme == homeURL.scheme, url.host == homeURL.host,
           url.path == homeURL.path, action.targetFrame?.isMainFrame == true {
            decisionHandler(.allow)
            return
        }
        if action.navigationType == .linkActivated, let url = action.request.url, ["https", "http"].contains(url.scheme) {
            NSWorkspace.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if action.navigationType == .linkActivated, let url = action.request.url, ["https", "http"].contains(url.scheme) {
            NSWorkspace.shared.open(url)
        }
        return nil
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.beginSheetModal(for: window) { result in completionHandler(result == .OK ? panel.urls : nil) }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: "确认")
        alert.addButton(withTitle: "取消")
        alert.beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn) }
    }

}

@main
struct ReviewDeskMain {
    @MainActor static func main() {
        let app = NSApplication.shared
        let delegate = DesktopApp()
        app.setActivationPolicy(.regular)
        app.delegate = delegate
        withExtendedLifetime(delegate) { app.run() }
    }
}
