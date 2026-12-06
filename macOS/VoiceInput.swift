import AVFoundation
import Speech

@MainActor
final class VoiceInput {
    private var id = ""
    private var phase = "idle"
    private var text = ""
    private var message = ""
    private var recognizer: SFSpeechRecognizer?
    private var task: SFSpeechRecognitionTask?
    private var recorder: AVAudioRecorder?
    private var audioFolder: URL?
    private var timeout: Task<Void, Never>?
    private var attempt = 0

    func start(_ id: String) async -> [String: String] {
        reset()
        self.id = id
        phase = "starting"
        let microphone = await AVCaptureDevice.requestAccess(for: .audio)
        guard self.id == id else { return status(id) }
        guard microphone else {
            return fail("请在「系统设置 → 隐私与安全性 → 麦克风」中允许🔥A股复盘。")
        }
        let speech = await withCheckedContinuation { continuation in
            SFSpeechRecognizer.requestAuthorization { continuation.resume(returning: $0) }
        }
        guard self.id == id else { return status(id) }
        guard speech == .authorized else {
            return fail("请在「系统设置 → 隐私与安全性 → 语音识别」中允许🔥A股复盘。")
        }
        guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "zh-CN")),
              recognizer.supportsOnDeviceRecognition else {
            return fail("本机普通话识别资源暂不可用。请检查「系统设置 → 键盘 → 听写」中的普通话设置。")
        }
        self.recognizer = recognizer

        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("ReviewDeskVoice-"+UUID().uuidString)
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false, attributes: [.posixPermissions: 0o700])
            audioFolder = folder
            let recorder = try AVAudioRecorder(url: folder.appendingPathComponent("录音.wav"), settings: [
                AVFormatIDKey: kAudioFormatLinearPCM,
                AVSampleRateKey: 16_000,
                AVNumberOfChannelsKey: 1,
                AVLinearPCMBitDepthKey: 16
            ])
            guard recorder.prepareToRecord(), recorder.record() else {
                return fail("麦克风启动失败。请检查「系统设置 → 声音 → 输入」后重试。")
            }
            self.recorder = recorder
        } catch {
            return fail("无法开始录音。请检查麦克风和本机可用空间后重试。")
        }
        phase = "listening"
        timeout = Task {
            do { try await Task.sleep(nanoseconds: 55_000_000_000) } catch { return }
            _ = stop(id)
        }
        return status(id)
    }

    func status(_ id: String) -> [String: String] {
        guard id == self.id else { return ["phase": "idle"] }
        return ["phase": phase, "text": text, "message": message]
    }

    func stop(_ id: String) -> [String: String] {
        guard id == self.id, phase == "listening", let recorder else { return status(id) }
        let duration = recorder.currentTime
        recorder.stop()
        self.recorder = nil
        timeout?.cancel()
        guard duration >= 0.25 else {
            return fail("录音时间太短。请等到显示「正在录音」，说完再点停止。")
        }
        phase = "finishing"
        recognize(recorder.url, session: id)
        return status(id)
    }

    func cancel(_ id: String) {
        if self.id == id { reset() }
    }

    func reset() {
        id = ""
        phase = "idle"
        text = ""
        message = ""
        releaseAudio()
    }

    private func recognize(_ url: URL, session: String) {
        guard let recognizer, recognizer.isAvailable else {
            _ = fail("系统语音识别暂不可用，请稍后重试。")
            return
        }
        attempt += 1
        let currentAttempt = attempt
        let request = SFSpeechURLRecognitionRequest(url: url)
        request.requiresOnDeviceRecognition = true
        request.shouldReportPartialResults = true
        request.taskHint = .dictation
        request.contextualStrings = ["市场复盘", "仓位", "涨停", "跌停", "回封", "科创板", "做T", "止损", "复核"]
        task = recognizer.recognitionTask(with: request) { [weak self] result, error in
            let transcript = result?.bestTranscription.formattedString
            let final = result?.isFinal == true
            let issue = error.map { $0 as NSError }
            Task { @MainActor in
                guard let self, self.id == session, self.phase == "finishing", self.task != nil, self.attempt == currentAttempt else { return }
                if let transcript, !transcript.isEmpty { self.text = transcript }
                if final || issue != nil && !self.text.isEmpty {
                    self.finish()
                } else if let issue {
                    self.handleRecognitionError(issue, url: url, session: session)
                }
            }
        }
        timeout = Task {
            do { try await Task.sleep(nanoseconds: 25_000_000_000) } catch { return }
            guard id == session, phase == "finishing", attempt == currentAttempt else { return }
            if text.isEmpty {
                _ = fail("本机转写超时。可以分成较短的几段再试。")
            } else {
                finish()
            }
        }
    }

    private func handleRecognitionError(_ error: NSError, url: URL, session: String) {
        switch (error.domain, error.code) {
        case ("kAFAssistantErrorDomain", 1100), ("kAFAssistantErrorDomain", 1101), ("kAFAssistantErrorDomain", 1107):
            guard attempt == 1 else {
                _ = fail("本机转写服务连接中断。请稍后重试，或使用 Mac 系统听写填写。")
                return
            }
            timeout?.cancel()
            task?.cancel()
            task = nil
            timeout = Task {
                do { try await Task.sleep(nanoseconds: 400_000_000) } catch { return }
                guard id == session, phase == "finishing" else { return }
                recognize(url, session: session)
            }
        case ("kLSRErrorDomain", 102), ("kLSRErrorDomain", 201):
            _ = fail("本机转写资源未就绪。请在「系统设置 → 键盘 → 听写」中启用普通话。")
        case ("kAFAssistantErrorDomain", 1110):
            _ = fail("录音已结束，但没有识别到语音。请检查系统声音输入后重试。")
        default:
            _ = fail("录音已结束，但本机转写失败（"+String(error.code)+"）。请重试，或使用 Mac 系统听写填写。")
        }
    }

    private func finish() {
        if text.isEmpty {
            _ = fail("录音已结束，但没有识别到语音。请检查系统声音输入后重试。")
        } else {
            phase = "finished"
            releaseAudio()
        }
    }

    private func fail(_ reason: String) -> [String: String] {
        phase = "error"
        message = reason
        releaseAudio()
        return status(id)
    }

    private func releaseAudio() {
        timeout?.cancel()
        timeout = nil
        recorder?.stop()
        recorder = nil
        task?.cancel()
        task = nil
        recognizer = nil
        attempt = 0
        if let audioFolder { try? FileManager.default.removeItem(at: audioFolder) }
        audioFolder = nil
    }
}
