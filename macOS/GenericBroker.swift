import AppKit
import Foundation

struct GenericBrokerColumns: Decodable {
    let common: [String: [String]]
    let position: [String: [String]]
    let trade: [String: [String]]
    let requiredPosition: [String]
    let requiredTrade: [String]
    let orderOnly: Set<String>

    private static func normalize(_ value: String) -> String {
        let text = value.precomposedStringWithCompatibilityMapping.lowercased()
        let compact = text.replacingOccurrences(of: #"\s+"#, with: "", options: .regularExpression)
        return compact.replacingOccurrences(of: #"\((股|份|元|%)\)$|%$"#, with: "", options: .regularExpression)
    }

    func fields(_ headers: [String], kind: String) -> [(Int, String)]? {
        let names = headers.map(Self.normalize)
        let orderLabels = Set(orderOnly.map(Self.normalize))
        guard !names.contains(where: orderLabels.contains) else { return nil }
        let definitions = common.merging(kind == "trade" ? trade : position) { _, value in value }
        let aliases = definitions.reduce(into: [String: String]()) { result, definition in
            for name in [definition.key] + definition.value { result[Self.normalize(name)] = definition.key }
        }
        var seen = Set<String>()
        let matched: [(Int, String)] = names.enumerated().compactMap { index, name in
            guard let field = aliases[name], seen.insert(field).inserted else { return nil }
            return (index, field)
        }
        let required = kind == "trade" ? requiredTrade : requiredPosition
        return required.allSatisfy(seen.contains) ? matched : nil
    }
}

enum GenericBroker {
    static func applications() -> [[String: String]] {
        let own = ProcessInfo.processInfo.processIdentifier
        return NSWorkspace.shared.runningApplications.compactMap { app in
            guard app.activationPolicy == .regular, !app.isTerminated, app.processIdentifier != own,
                  let name = app.localizedName, !name.isEmpty else { return nil }
            return ["id": String(app.processIdentifier), "name": name]
        }.sorted { $0["name"]!.localizedStandardCompare($1["name"]!) == .orderedAscending }
    }
}
