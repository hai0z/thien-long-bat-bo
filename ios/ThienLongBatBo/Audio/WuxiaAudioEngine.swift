import Foundation
import AVFoundation

/// Native iOS real-time procedural Wuxia sound synthesizer (zero external mp3 files, glitch-free pre-rendered PCM buffers).
final class WuxiaAudioEngine {
    static let shared = WuxiaAudioEngine()

    var enabled: Bool = true
    private let engine = AVAudioEngine()
    private let format: AVAudioFormat
    private var players: [AVAudioPlayerNode] = []
    private var nextPlayerIndex = 0
    private var buffers: [String: AVAudioPCMBuffer] = [:]
    private var started = false
    private let lock = NSLock()

    private init() {
        let sampleRate: Double = 44100
        self.format = AVAudioFormat(standardFormatWithSampleRate: sampleRate, channels: 1)!
        configureAudioSession()
        buildPool()
        synthesizeAllBuffers()
        startEngineIfNeeded()
    }

    private func configureAudioSession() {
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.ambient, mode: .default, options: [.mixWithOthers])
        try? session.setActive(true)
    }

    private func buildPool() {
        let mixer = engine.mainMixerNode
        mixer.outputVolume = 0.55
        for _ in 0..<10 {
            let p = AVAudioPlayerNode()
            engine.attach(p)
            engine.connect(p, to: mixer, format: format)
            players.append(p)
        }
    }

    private func startEngineIfNeeded() {
        guard !started else { return }
        do {
            try engine.start()
            started = true
        } catch {
            started = false
        }
    }

    func play(_ key: String) {
        guard enabled else { return }
        lock.lock()
        defer { lock.unlock() }
        if !engine.isRunning {
            started = false
            startEngineIfNeeded()
        }
        guard started, let buffer = buffers[key] ?? buffers["slash"] else { return }
        let player = players[nextPlayerIndex]
        nextPlayerIndex = (nextPlayerIndex + 1) % players.count
        if player.isPlaying { player.stop() }
        player.scheduleBuffer(buffer, at: nil, options: [], completionHandler: nil)
        player.play()
    }

    private func makeBuffer(duration: Double, generator: (Double, Double) -> Double) -> AVAudioPCMBuffer? {
        let sr = format.sampleRate
        let count = AVAudioFrameCount(max(1, Int(sr * duration)))
        guard let buf = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: count) else { return nil }
        buf.frameLength = count
        guard let ptr = buf.floatChannelData?[0] else { return nil }
        for i in 0..<Int(count) {
            let t = Double(i) / sr
            let p = t / duration
            // Soft attack & tail fade to guarantee zero pop/click
            let fadeIn = min(1.0, t / 0.008)
            let fadeOut = min(1.0, max(0.0, (duration - t) / 0.018))
            let raw = generator(t, p) * fadeIn * fadeOut
            ptr[i] = Float(tanh(raw * 0.9))
        }
        return buf
    }

    private func synthesizeAllBuffers() {
        let tau = Double.pi * 2.0

        buffers["slash"] = makeBuffer(duration: 0.16) { t, p in
            let freq = 620 - 380 * p
            let noise = sin(t * 9137.3) * sin(t * 3421.7) * 0.35
            return (sin(tau * freq * t) * 0.5 + noise) * exp(-p * 5.0) * 0.5
        }

        buffers["sword"] = makeBuffer(duration: 0.24) { t, p in
            let f1 = 1320 - 440 * p
            let f2 = 1980 - 600 * p
            return (sin(tau * f1 * t) * 0.55 + sin(tau * f2 * t) * 0.35) * exp(-p * 4.2) * 0.55
        }

        buffers["dragon"] = makeBuffer(duration: 0.42) { t, p in
            let f1 = 165 - 75 * p + sin(t * 36) * 14
            let f2 = 330 - 140 * p
            let roar = sin(tau * f1 * t) * 0.65 + sin(tau * f2 * t) * 0.3 + sin(t * 4871) * 0.18
            return roar * exp(-p * 2.4) * 0.72
        }

        buffers["ice"] = makeBuffer(duration: 0.28) { t, p in
            let chime = sin(tau * 1760 * t) * 0.4 + sin(tau * 2637 * t) * 0.35 + sin(tau * 3520 * t) * 0.2
            return chime * exp(-p * 4.5) * 0.52
        }

        buffers["bell"] = makeBuffer(duration: 0.58) { t, p in
            let bell = sin(tau * 440 * t) * 0.5 + sin(tau * 880 * t) * 0.25 + sin(tau * 1190 * t) * 0.18
            return bell * exp(-p * 2.8) * 0.62
        }

        buffers["reflect"] = makeBuffer(duration: 0.36) { t, p in
            let sweep = 780 + 820 * p
            let crystal = sin(tau * sweep * t) * 0.5 + sin(tau * (sweep * 1.5) * t) * 0.35 + sin(tau * 2349 * t) * 0.25
            return crystal * exp(-p * 3.1) * 0.65
        }

        buffers["dash"] = makeBuffer(duration: 0.18) { t, p in
            let whoosh = sin(tau * (340 + 420 * (1 - p)) * t) * 0.35 + sin(t * 6221) * sin(t * 2113) * 0.45
            return whoosh * exp(-p * 4.4) * 0.48
        }

        buffers["crit"] = makeBuffer(duration: 0.34) { t, p in
            let boom = sin(tau * (140 - 70 * p) * t) * 0.75 + sin(tau * 1046 * t) * 0.3 * exp(-p * 6)
            return boom * exp(-p * 3.4) * 0.78
        }

        buffers["heal"] = makeBuffer(duration: 0.40) { t, p in
            let freq = 523.25 + 261.6 * p
            return (sin(tau * freq * t) * 0.5 + sin(tau * freq * 1.5 * t) * 0.25) * exp(-p * 2.5) * 0.48
        }

        buffers["ult"] = makeBuffer(duration: 0.65) { t, p in
            let sub = sin(tau * (110 - 40 * p) * t) * 0.65
            let gong = sin(tau * 293.66 * t) * 0.35 + sin(tau * 587.33 * t) * 0.28 + sin(tau * 880 * t) * 0.2
            return (sub + gong) * exp(-p * 2.1) * 0.75
        }

        buffers["ko"] = makeBuffer(duration: 0.75) { t, p in
            let chord = sin(tau * 220 * t) * 0.45 + sin(tau * 329.63 * t) * 0.35 + sin(tau * 440 * t) * 0.35
            return chord * exp(-p * 2.0) * 0.7
        }
    }
}
