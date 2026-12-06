import AppKit
import CoreImage
import CoreMedia
import ScreenCaptureKit
import Vision

private final class BrokerFrame: NSObject, SCStreamOutput {
    private var continuation: CheckedContinuation<CGImage, Error>?
    var onFinish: (() -> Void)?
    let queue = DispatchQueue(label: "ReviewDesk window capture")

    init(_ continuation: CheckedContinuation<CGImage, Error>) {
        self.continuation = continuation
    }

    func finish(_ result: Result<CGImage, Error>) {
        guard let waiting = continuation else { return }
        continuation = nil
        let cleanup = onFinish
        onFinish = nil
        cleanup?()
        waiting.resume(with: result)
    }

    func stream(_ stream: SCStream, didOutputSampleBuffer buffer: CMSampleBuffer, of type: SCStreamOutputType) {
        guard continuation != nil, type == .screen, buffer.isValid,
              let attachments = CMSampleBufferGetSampleAttachmentsArray(buffer, createIfNecessary: false) as? [[SCStreamFrameInfo: Any]],
              attachments.first?[.status] as? Int == SCFrameStatus.complete.rawValue,
              let pixels = buffer.imageBuffer else { return }
        let input = CIImage(cvPixelBuffer: pixels)
        guard let image = CIContext().createCGImage(input, from: input.extent) else { return }
        finish(.success(image))
    }
}

enum ModernBroker {
    static let bundleID = "com.eastmoney.explore"

    private struct Word {
        let text: String
        let frame: CGRect
        var x: CGFloat { frame.midX }
        var y: CGFloat { 1 - frame.midY }
    }

    private static let allHeadings = BrokerTable.positionRequired + BrokerTable.tradeRequired +
        BrokerTable.positionExtra + BrokerTable.tradeExtra
    private static let otherHeadings = ["序号", "可用数量", "成本价", "最新价", "持仓盈亏比例", "持仓盈亏", "当日盈亏比例", "当日盈亏",
                                        "买入均价", "交易市场", "股东账号", "成交金额", "委托编号", "资金余额", "股份余额", "备注"]
    private static let headingNames: [(String, String)] = Set(allHeadings + otherHeadings).flatMap { label in
        ([label] + (BrokerTable.aliases[label] ?? [])).map { ($0, label) }
    }.sorted { $0.0.count > $1.0.count }

    private static func capture(_ window: SCWindow) async throws -> CGImage {
        let filter = SCContentFilter(desktopIndependentWindow: window)
        let size = window.frame.size
        let scale = min(2, 3200 / max(size.width, size.height))
        let config = SCStreamConfiguration()
        config.width = Int(size.width * scale)
        config.height = Int(size.height * scale)
        config.showsCursor = false
        config.capturesAudio = false
        config.queueDepth = 3
        let stream = SCStream(filter: filter, configuration: config, delegate: nil)
        return try await withCheckedThrowingContinuation { continuation in
            let output = BrokerFrame(continuation)
            do {
                try stream.addStreamOutput(output, type: .screen, sampleHandlerQueue: output.queue)
            } catch {
                output.finish(.failure(error))
                return
            }
            output.onFinish = {
                stream.stopCapture { _ in try? stream.removeStreamOutput(output, type: .screen) }
            }
            stream.startCapture { error in
                if let error { output.queue.async { output.finish(.failure(error)) } }
            }
            output.queue.asyncAfter(deadline: .now() + 2.5) {
                output.finish(.failure(BrokerReadError("读取新版交易窗口超时，请保持窗口打开后重试。")))
            }
        }
    }

    private static func rows(_ words: [Word], tolerance: CGFloat) -> [[Word]] {
        var grouped: [[Word]] = []
        for word in words.sorted(by: { $0.y < $1.y }) {
            if let last = grouped.last?.first, word.y - last.y <= tolerance {
                grouped[grouped.count - 1].append(word)
            } else {
                grouped.append([word])
            }
        }
        return grouped.map { $0.sorted { $0.x < $1.x } }
    }

    private static func words(_ recognized: [VNRecognizedTextObservation], headingsOnly: Bool) -> [Word] {
        recognized.flatMap { item -> [Word] in
            guard let candidate = item.topCandidates(1).first, candidate.confidence >= (headingsOnly ? 0.25 : 0.40) else { return [] }
            let value = candidate.string
            func frame(_ range: Range<String.Index>) -> CGRect {
                if let box = try? candidate.boundingBox(for: range) { return box.boundingBox }
                let bounds = item.boundingBox, count = max(1, value.count)
                let unit = bounds.width / CGFloat(count)
                let offset = value.distance(from: value.startIndex, to: range.lowerBound)
                return CGRect(x: bounds.minX + CGFloat(offset) * unit, y: bounds.minY,
                              width: CGFloat(value[range].count) * unit, height: bounds.height)
            }
            if headingsOnly {
                var used: [Range<String.Index>] = []
                return headingNames.compactMap { alias, canonical in
                    guard let range = value.range(of: alias), !used.contains(where: { $0.overlaps(range) }) else { return nil }
                    used.append(range)
                    return Word(text: canonical, frame: frame(range))
                }
            }
            let pieces = value.split(whereSeparator: \.isWhitespace)
            if pieces.count <= 1 { return [Word(text: value, frame: item.boundingBox)] }
            return pieces.map { Word(text: String($0), frame: frame($0.startIndex..<$0.endIndex)) }
        }
    }

    private static func selectTable(_ headings: [Word], expected: String, tolerance: CGFloat) -> (String, [Word])? {
        for line in rows(headings.filter { $0.x > 0.14 }, tolerance: tolerance) {
            let names = Set(line.map(\.text))
            if expected != "position", names.isSuperset(of: BrokerTable.tradeRequired) { return ("trade", line) }
            if expected != "trade", names.isSuperset(of: BrokerTable.positionRequired), !names.contains("成交时间") {
                return ("position", line)
            }
        }
        return nil
    }

    private static func selectedToday(_ image: CGImage, observations: [VNRecognizedTextObservation]) -> Bool {
        guard let item = observations.first(where: { $0.boundingBox.midX < 0.15 && $0.topCandidates(1).first?.string.contains("当日成交") == true }) else { return false }
        let x = max(0.01, item.boundingBox.minX - 0.015) * CGFloat(image.width)
        let y = (1 - item.boundingBox.midY) * CGFloat(image.height)
        guard let pixel = image.cropping(to: CGRect(x: Int(x), y: Int(y), width: 1, height: 1)),
              let context = CGContext(data: nil, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4,
                                      space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
        context.draw(pixel, in: CGRect(x: 0, y: 0, width: 1, height: 1))
        guard let color = context.data?.assumingMemoryBound(to: UInt8.self) else { return false }
        return color[0] > 200 && (40...175).contains(color[1]) && color[2] < 105
    }

    // OCR results stay on-device. Only named cells from the position or execution table are returned.
    static func readImage(_ image: CGImage, expected: String) throws -> [String: Any] {
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.recognitionLanguages = ["zh-Hans", "en-US"]
        request.usesLanguageCorrection = false
        try VNImageRequestHandler(cgImage: image).perform([request])
        let observations = request.results ?? []
        let lines = observations.compactMap { $0.topCandidates(1).first?.string }
        let nav = observations.filter { $0.boundingBox.midX < 0.15 }.compactMap { $0.topCandidates(1).first?.string }
        guard !lines.contains(where: { $0.contains("请输入交易密码") || $0.contains("交易已锁定") }),
              nav.contains(where: { $0.contains("资金持仓") || $0.contains("历史成交") || $0.contains("当日成交") }) else {
            throw BrokerReadError("请先登录东方财富新版，并在交易窗口打开「资金持仓」或「成交」。")
        }
        let tolerance = max(0.005, 10.0 / CGFloat(image.height))
        let headings = words(observations, headingsOnly: true)
        guard let (kind, head) = selectTable(headings, expected: expected, tolerance: tolerance) else {
            let page = expected == "trade" ? "当日成交或历史成交" : expected == "position" ? "资金持仓" : "资金持仓或成交"
            throw BrokerReadError("请在东方财富新版打开「\(page)」，并展开交易窗口以显示表头。")
        }
        let first = head[0], last = head[head.count - 1]
        let tableWords = words(observations, headingsOnly: false).filter {
            $0.y > first.y + max(first.frame.height * 0.7, tolerance) && $0.x >= max(0.14, first.x - 0.036) && $0.x <= last.x + 0.043
        }
        let fields = kind == "trade" ? BrokerTable.tradeRequired + BrokerTable.tradeExtra : BrokerTable.positionRequired + BrokerTable.positionExtra
        let columns = head.map(\.text)
        let kept = fields.filter(columns.contains)
        var result = [kept]
        var indexValues: [Int] = []
        var lastRow: CGFloat = 0
        var skipped = 0
        guard let codeIndex = columns.firstIndex(of: "证券代码") else { throw BrokerReadError("未能核实证券代码列。") }
        for row in rows(tableWords, tolerance: tolerance) {
            var cells = Array(repeating: [String](), count: columns.count)
            for word in row {
                let i = head.indices.min { abs(head[$0].x - word.x) < abs(head[$1].x - word.x) }!
                cells[i].append(word.text)
            }
            let values = cells.map { $0.joined(separator: " ") }
            let code = values[codeIndex].filter { !$0.isWhitespace }
            let ordinal = columns.firstIndex(of: "序号").flatMap { Int(values[$0]) }
            if code.range(of: #"^\d{5,6}$"#, options: .regularExpression) == nil {
                if ordinal != nil { skipped += 1 }
                continue
            }
            if let ordinal { indexValues.append(ordinal) }
            result.append(kept.map { values[columns.firstIndex(of: $0)!] })
            lastRow = row[0].y
        }
        if result.count == 1, kind == "trade", lines.contains(where: { $0.contains("暂无当日成交数据") || $0.contains("暂无历史成交数据") }) {
            return ["kind": kind, "rows": result, "visual": true, "emptyTradesConfirmed": true]
        }
        guard result.count > 1 else { throw BrokerReadError("新版交易表没有可核实的记录，或证券代码列未完整显示。") }
        let completeOrdinal = indexValues.count == result.count - 1 && indexValues.sorted() == Array(1...indexValues.count)
        let partial = skipped > 0 || !completeOrdinal || lastRow >= 0.89
        return ["kind": kind, "rows": result, "visual": true, "partial": partial, "skipped": skipped,
                "todayOnly": kind == "trade" && selectedToday(image, observations: observations)]
    }

    static func read(_ expected: String) async throws -> [String: Any] {
        let brokers = NSRunningApplication.runningApplications(withBundleIdentifier: bundleID)
        guard !brokers.isEmpty else { throw BrokerReadError("东方财富新版尚未打开。点「打开东方财富新版」，进入查询页后再读取。") }
        let pids = Set(brokers.map(\.processIdentifier))
        // The trading window can belong to another Space when the journal is in front.
        let content = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: false)
        let candidates = content.windows.filter {
            guard let owner = $0.owningApplication else { return false }
            return (owner.bundleIdentifier == bundleID || pids.contains(owner.processID)) &&
                $0.windowLayer < 20 && $0.frame.width >= 550 && $0.frame.height >= 300 && $0.title?.hasSuffix("账户登录") != true
        }.sorted {
            if $0.isOnScreen != $1.isOnScreen { return $0.isOnScreen }
            return $0.frame.width * $0.frame.height > $1.frame.width * $1.frame.height
        }
        guard !candidates.isEmpty else {
            throw BrokerReadError("东方财富新版已打开，但 macOS 暂未提供可读取的交易窗口。点「打开东方财富新版」，展开查询页后再读取。")
        }
        var tableError: Error?
        for window in candidates.prefix(4) {
            guard let image = try? await capture(window) else { continue }
            do { return try readImage(image, expected: expected) }
            catch { if tableError == nil { tableError = error } }
        }
        throw tableError ?? BrokerReadError("找到了东方财富新版窗口，但暂时无法读取画面。点「打开东方财富新版」，取消最小化后再试。")
    }
}
