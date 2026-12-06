import AppKit
import ApplicationServices

struct BrokerReadError: LocalizedError {
    let reason: String

    init(_ reason: String) { self.reason = reason }
    var errorDescription: String? { reason }
}

enum BrokerTable {
    static let bundleID = "com.emmac.mac"

    static let positionRequired = ["证券代码", "持仓数量"]
    static let tradeRequired = ["成交时间", "证券代码", "委托方向", "成交数量", "成交均价"]
    static let positionExtra = ["证券名称", "持仓占比", "最新市值", "币种"]
    static let tradeExtra = ["证券名称", "成交日期", "成交编号", "手续费", "佣金", "交易规费", "印花税", "过户费"]
    static let aliases: [String: [String]] = [
        "证券代码": ["股票代码", "代码"], "证券名称": ["股票名称", "证券简称"],
        "持仓数量": ["证券数量", "股票余额", "股份余额", "当前持仓", "持仓股数", "持仓数量(股)"],
        "持仓占比": ["个股仓位", "仓位", "仓位(%)", "市值占比", "持仓占比(%)"],
        "最新市值": ["参考市值", "证券市值", "持仓市值", "市值"], "币种": ["货币单位"],
        "委托方向": ["买卖标志", "买卖方向", "成交方向", "交易类别", "操作", "方向", "买卖"],
        "成交日期": ["交易日期", "发生日期"], "成交均价": ["成交价格", "成交价"],
        "成交数量": ["成交股数"], "成交编号": ["成交序号"], "手续费": ["费用合计", "手续费合计"]
    ]

    private static func attribute<T>(_ element: AXUIElement, _ name: String) -> T? {
        var value: CFTypeRef?
        guard AXUIElementCopyAttributeValue(element, name as CFString, &value) == .success else { return nil }
        return value as? T
    }

    private static func children(_ element: AXUIElement) -> [AXUIElement] {
        attribute(element, "AXChildren") ?? []
    }

    private static func strings(_ element: AXUIElement) -> [String] {
        ["AXTitle", "AXValue", "AXDescription", "AXIdentifier", "AXLabel"].compactMap { name in
            let value: Any? = attribute(element, name)
            if let text = value as? String { return text.trimmingCharacters(in: .whitespacesAndNewlines) }
            if let text = value as? NSAttributedString { return text.string.trimmingCharacters(in: .whitespacesAndNewlines) }
            if let number = value as? NSNumber, CFGetTypeID(number) != CFBooleanGetTypeID() { return number.stringValue }
            return nil
        }.filter { !$0.isEmpty }
    }

    private static func visit(_ root: AXUIElement, depth: Int = 16, limit: Int = Int.max, deadline: Date,
                              matches: (AXUIElement) -> Bool) -> [AXUIElement] {
        var results: [AXUIElement] = []
        var queue = [(root, 0)]
        var index = 0
        while index < queue.count && index < 1600 && Date() < deadline {
            let (item, level) = queue[index]
            index += 1
            if matches(item) {
                results.append(item)
                if results.count >= limit { break }
            }
            let role: String? = attribute(item, "AXRole")
            // A table's rows and columns are inspected only after its heading is recognized.
            if level < depth && role != "AXTable" { queue.append(contentsOf: children(item).map { ($0, level + 1) }) }
        }
        return results
    }

    private static func labels(_ element: AXUIElement) -> [String] {
        let own = strings(element)
        return own.isEmpty ? children(element).flatMap(strings) : own
    }

    private static func field(_ text: String) -> String {
        let word = text.replacingOccurrences(of: "（", with: "(").replacingOccurrences(of: "）", with: ")")
        return aliases.first(where: { $0.value.contains(word) })?.key ?? word
    }

    private static func header(_ table: AXUIElement) -> [String] {
        let direct: AXUIElement? = attribute(table, "AXHeader")
        let candidates = direct.map { [$0] } ?? children(table).filter { item in
            let role: String? = attribute(item, "AXRole")
            return ["AXGroup", "AXUnknown"].contains(role ?? "")
        }
        for candidate in candidates {
            let values = children(candidate).map { field(labels($0).first ?? "") }
            if direct != nil, values.contains(where: { !$0.isEmpty }) { return values }
            if values.contains("证券代码") { return values }
        }
        let columns: [AXUIElement] = attribute(table, "AXColumns") ?? []
        return columns.map { item in
            let label: AXUIElement? = attribute(item, "AXHeader")
            return field((label.map(labels) ?? labels(item)).first ?? "")
        }
    }

    private static func cell(_ element: AXUIElement) -> String {
        if let role: String = attribute(element, "AXRole"), role == "AXCell" {
            if let value: String = attribute(element, "AXValue"), !value.isEmpty { return value }
            return children(element).flatMap(strings).first ?? strings(element).first ?? ""
        }
        return strings(element).first ?? ""
    }

    private static func readRows(_ table: AXUIElement, header: [String], fields: [String], deadline: Date) throws -> [[String]] {
        guard let rows: [AXUIElement] = attribute(table, "AXRows"), rows.count <= 500 else {
            throw BrokerReadError("交易表数据太多或暂不可读。请缩短成交查询日期，或导入券商文件。")
        }
        if let total: Int = attribute(table, "AXRowCount"), total != rows.count {
            throw BrokerReadError("交易软件只提供了部分行。请导入完整券商文件。")
        }
        guard !rows.isEmpty else { throw BrokerReadError("交易表暂时没有可读取的记录。请确认账户和查询日期。") }
        let indices = fields.map { header.firstIndex(of: $0)! }
        var result = [fields]
        for row in rows {
            guard Date() < deadline else { throw BrokerReadError("读取交易软件超时，请重试或导入券商文件。") }
            let cells = children(row)
            result.append(indices.map { cells.indices.contains($0) ? cell(cells[$0]).trimmingCharacters(in: .whitespacesAndNewlines) : "" })
        }
        return result
    }

    static func readModern(_ expected: String) -> [String: Any]? {
        guard AXIsProcessTrusted(), let broker = NSRunningApplication.runningApplications(withBundleIdentifier: ModernBroker.bundleID).first else { return nil }
        let app = AXUIElementCreateApplication(broker.processIdentifier)
        AXUIElementSetMessagingTimeout(app, 0.2)
        let deadline = Date().addingTimeInterval(1.2)
        let windows: [AXUIElement] = attribute(app, "AXWindows") ?? []
        for window in windows.prefix(4) where Date() < deadline {
            let controls = visit(window, depth: 4, deadline: deadline) { item in
                let role: String? = attribute(item, "AXRole")
                return role == "AXButton"
            }.flatMap(strings)
            guard controls.contains("锁定"), controls.contains("重新登录") else { continue }
            let tables = visit(window, deadline: deadline) { attribute($0, "AXRole") == "AXTable" }
            for table in tables {
                let columns = header(table)
                let required = expected == "position" ? positionRequired : tradeRequired
                guard required.allSatisfy(columns.contains) else { continue }
                let fields = required + (expected == "position" ? positionExtra : tradeExtra).filter(columns.contains)
                guard let rows = try? readRows(table, header: columns, fields: fields, deadline: deadline),
                      rows.dropFirst().contains(where: { $0.prefix(required.count).allSatisfy { !$0.isEmpty } }) else { continue }
                if expected == "trade", !fields.contains("成交日期"),
                   !rows.dropFirst().allSatisfy({ $0[0].range(of: #"^20\d{2}[-/.]?\d{2}[-/.]?\d{2}\s"#, options: .regularExpression) != nil }) { continue }
                return ["kind": expected, "rows": rows, "directModern": true]
            }
        }
        return nil
    }

    static func readGeneric(app broker: NSRunningApplication, kind: String, columns: GenericBrokerColumns) throws -> [String: Any] {
        let app = AXUIElementCreateApplication(broker.processIdentifier)
        AXUIElementSetMessagingTimeout(app, 0.25)
        let deadline = Date().addingTimeInterval(6)
        guard let window: AXUIElement = attribute(app, "AXFocusedWindow") ?? attribute(app, "AXMainWindow") ??
            (attribute(app, "AXWindows") as [AXUIElement]?)?.first else {
            throw BrokerReadError("所选软件没有可读取的窗口。请打开持仓或成交查询页再试。")
        }
        let tables = visit(window, deadline: deadline) {
            let role: String? = attribute($0, "AXRole")
            return role == "AXTable" || role == "AXOutline"
        }
        var result: [[String]]?
        for table in tables where Date() < deadline {
            let headers = header(table), columnCount = headers.count
            guard let fields = columns.fields(headers, kind: kind),
                  let rows: [AXUIElement] = attribute(table, "AXRows"),
                  !rows.isEmpty else { continue }
            if result != nil { throw BrokerReadError("窗口内有多个符合条件的表格。请复制要导入的那一张表。") }
            guard rows.count <= 500 else { throw BrokerReadError("单次最多读取 500 行。请缩小查询范围。") }
            var collected = [fields.map { $0.1 }]
            for row in rows {
                guard Date() < deadline else { throw BrokerReadError("读取表格超时。请缩小查询范围，或复制表格导入。") }
                let cells = children(row)
                collected.append(fields.map { cells.count == columnCount && cells.indices.contains($0.0) ? cell(cells[$0.0]) : "" })
            }
            result = collected
        }
        guard let result else {
            throw BrokerReadError("没有读到可识别的持仓或成交表。请检查是否打开了查询页，也可复制带表头的表格。")
        }
        return ["kind": kind, "rows": result, "generic": true, "partial": true]
    }

    static func accountAssets(_ accountTexts: [String]) -> [String: String] {
        let texts = Set(accountTexts.map { $0.split(whereSeparator: \.isWhitespace).map(String.init) })
        // In the classic client's asset panel the labels and their values are exposed separately.
        let order = ["总资产", "总市值", "持仓盈亏", "当日参考盈亏", "可用资金", "可取资金", "冻结资金", "资金余额", "货币单位"]
        guard texts.contains(where: { $0.filter(order.contains) == order }) else { return [:] }
        let units = ["人民币", "港币", "港元", "美元", "CNY", "RMB", "HKD", "USD"]
        let candidates = Set(texts.compactMap { fields -> [String]? in
            guard fields.count == order.count, units.contains(fields.last ?? ""),
                  let assets = Double(fields[0].replacingOccurrences(of: ",", with: "")), assets.isFinite, assets > 0,
                  fields.dropLast().allSatisfy({ Double($0.replacingOccurrences(of: ",", with: "").replacingOccurrences(of: "−", with: "-")) != nil || ["--", "-", "—"].contains($0) })
            else { return nil }
            return [String(assets), fields[8]]
        })
        guard candidates.count == 1, let value = candidates.first else { return [:] }
        return ["totalAssets": value[0], "currency": value[1]]
    }

    static func read(_ expected: String) throws -> [String: Any] {
        guard AXIsProcessTrusted() else { throw BrokerReadError("请先在系统设置的「辅助功能」中允许🔥A股复盘读取交易表。") }
        guard let broker = NSRunningApplication.runningApplications(withBundleIdentifier: bundleID).first else {
            throw BrokerReadError("请打开东方财富经典版并进入「交易」。")
        }
        let app = AXUIElementCreateApplication(broker.processIdentifier)
        AXUIElementSetMessagingTimeout(app, 0.4)
        let deadline = Date().addingTimeInterval(8)
        guard let window: AXUIElement = attribute(app, "AXMainWindow") ?? attribute(app, "AXFocusedWindow") ??
            (attribute(app, "AXWindows") as [AXUIElement]?)?.first else {
            throw BrokerReadError("请打开东方财富经典版的普通交易窗口。")
        }
        let account = visit(window, limit: 1, deadline: deadline) { strings($0).contains("account_up") }.first
        guard let account else { throw BrokerReadError("请切到东方财富经典版的普通交易页面。") }
        let accountTexts = visit(account, depth: 4, deadline: deadline) { _ in true }.flatMap(strings)
        let signedIn = accountTexts.contains { $0.contains("已登录") }
        let locked = accountTexts.contains { value in ["未登录", "已锁定", "已断开", "已退出", "已离线"].contains { value.contains($0) } }
        guard signedIn, !locked else { throw BrokerReadError("请先在东方财富经典版登录证券账户并保持在线。") }
        let assets = accountAssets(accountTexts)
        let tradeGroup = visit(window, limit: 1, deadline: deadline) { strings($0).contains("trade_list") }.first ?? window
        let tables = visit(tradeGroup, deadline: deadline) { attribute($0, "AXRole") == "AXTable" }
        for table in tables {
            let columns = header(table)
            if expected != "position", tradeRequired.allSatisfy(columns.contains) {
                let fields = tradeRequired + tradeExtra.filter(columns.contains)
                let rows = try readRows(table, header: columns, fields: fields, deadline: deadline)
                return ["kind": "trade", "rows": rows]
            }
            if expected != "trade", positionRequired.allSatisfy(columns.contains) && !columns.contains("成交时间") {
                let fields = positionRequired + positionExtra.filter(columns.contains)
                let rows = try readRows(table, header: columns, fields: fields, deadline: deadline)
                return ["kind": "position", "rows": rows, "account": assets]
            }
        }
        let page = expected == "trade" ? "成交" : expected == "position" ? "持仓" : "持仓或成交"
        throw BrokerReadError("请在东方财富经典版的「交易」里打开「\(page)」。")
    }
}
