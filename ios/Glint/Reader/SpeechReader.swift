import AVFoundation

/// Speaks one passage at a time with the system voices.
@Observable
final class SpeechReader: NSObject {
    private(set) var isActive = false
    @ObservationIgnored private let synthesizer = AVSpeechSynthesizer()
    @ObservationIgnored private var continuation: CheckedContinuation<Bool, Never>?

    override init() {
        super.init()
        synthesizer.delegate = self
    }

    func start() {
        isActive = true
        // Reading goes on with the ring switch silent, as audiobooks do.
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
        try? AVAudioSession.sharedInstance().setActive(true)
    }

    func stop() {
        guard isActive else { return }
        isActive = false
        synthesizer.stopSpeaking(at: .immediate)
        finish(false)
        try? AVAudioSession.sharedInstance().setActive(
            false, options: .notifyOthersOnDeactivation)
    }

    /// Returns true when the passage was read to its end, and false when it was stopped.
    func speak(_ text: String, _ preferences: Preferences) async -> Bool {
        let utterance = AVSpeechUtterance(string: text)
        let isJapanese = Self.hasJapanese(text)
        let chosen = isJapanese ? preferences.japaneseVoice : preferences.voice
        utterance.voice =
            AVSpeechSynthesisVoice(identifier: chosen)
            ?? AVSpeechSynthesisVoice(language: isJapanese ? "ja-JP" : "en-US")
        utterance.rate = min(
            AVSpeechUtteranceMaximumSpeechRate,
            AVSpeechUtteranceDefaultSpeechRate * Self.systemRate(preferences.rate))
        return await withCheckedContinuation { continuation in
            self.continuation = continuation
            synthesizer.speak(utterance)
        }
    }

    /// The system's rate is not linear: a little more than its default is already fast.
    private static func systemRate(_ rate: Double) -> Float {
        rate > 1 ? Float(1 + (rate - 1) * 0.4) : Float(rate)
    }

    nonisolated static func hasJapanese(_ text: String) -> Bool {
        text.unicodeScalars.contains {
            (0x3040...0x30FF).contains($0.value) || (0x4E00...0x9FFF).contains($0.value)
        }
    }

    private func finish(_ isFinished: Bool) {
        continuation?.resume(returning: isFinished)
        continuation = nil
    }
}

extension SpeechReader: AVSpeechSynthesizerDelegate {
    nonisolated func speechSynthesizer(
        _ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance
    ) {
        Task { @MainActor in finish(true) }
    }
}
