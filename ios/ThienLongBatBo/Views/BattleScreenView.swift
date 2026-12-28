import SwiftUI
import SpriteKit

/// Full-screen Landscape Battle View hosting the 120Hz SpriteKit Arena + SwiftUI HUD + Wild Rift Controls.
struct BattleScreenView: View {
    @StateObject private var engine: BattleEngine
    @State private var scene: WuxiaArenaScene?
    @State private var autoAttackOn: Bool
    let onExit: () -> Void
    let onRetry: () -> Void

    init(
        mode: BattleMode,
        save: SaveData,
        storyBonus: CutsceneBonus = CutsceneBonus(),
        onComplete: @escaping (Bool, Int) -> Void,
        onExit: @escaping () -> Void,
        onRetry: @escaping () -> Void
    ) {
        let eng = BattleEngine(mode: mode, save: save, storyBonus: storyBonus, onComplete: onComplete)
        _engine = StateObject(wrappedValue: eng)
        _autoAttackOn = State(initialValue: save.autoAttackOn)
        self.onExit = onExit
        self.onRetry = onRetry
    }

    var body: some View {
        GeometryReader { geo in
            ZStack {
                // 1. 60-120 FPS SpriteKit Arena Canvas
                if let activeScene = scene {
                    SpriteView(scene: activeScene, preferredFramesPerSecond: 120)
                        .ignoresSafeArea()
                } else {
                    Color(hex: engine.arena.bgHex).ignoresSafeArea()
                }

                // 2. Top Combat HUD (Hero Status + Boss/Opponent Bar + Party Switch + Pause)
                VStack(spacing: 6) {
                    topHudBar
                    if let banner = engine.hud.bannerText {
                        VStack(spacing: 2) {
                            Text(banner)
                                .font(.system(size: 16, weight: .black, design: .serif))
                                .foregroundColor(Color(hex: "#ffe49e"))
                            if let sub = engine.hud.bannerSub {
                                Text(sub)
                                    .font(.system(size: 11, weight: .semibold))
                                    .foregroundColor(.white.opacity(0.9))
                                    .lineLimit(2)
                                    .multilineTextAlignment(.center)
                            }
                        }
                        .padding(.horizontal, 16)
                        .padding(.vertical, 6)
                        .background(
                            RoundedRectangle(cornerRadius: 12)
                                .fill(Color.black.opacity(0.76))
                                .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color(hex: "#e6b85c", opacity: 0.7), lineWidth: 1.2))
                        )
                        .transition(.opacity)
                    }
                    Spacer()
                }
                .padding(.top, 8)
                .padding(.horizontal, 14)

                // 3. Wild Rift Multi-Touch Controls Overlay
                if !engine.hud.finished && !engine.isPaused {
                    WildRiftControlsView(engine: engine, autoAttackOn: $autoAttackOn)
                }

                // 4. Pause Overlay
                if engine.isPaused && !engine.hud.finished {
                    pauseOverlay
                }

                // 5. Victory / Defeat Result Modal
                if engine.hud.finished {
                    resultOverlay
                }
            }
            .onAppear {
                if scene == nil {
                    let s = WuxiaArenaScene(engine: engine, size: geo.size)
                    scene = s
                }
            }
        }
        .statusBarHidden(true)
        .persistentSystemOverlays(.hidden)
    }

    // MARK: - Top HUD Bar

    private var topHudBar: some View {
        let hud = engine.hud
        return HStack(alignment: .top, spacing: 10) {
            // LEFT: Player Hero Portrait + HP / Shield / Qi + Passive Bar + Party Switcher
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 8) {
                    HeroPortraitView(championId: hud.heroId, size: 44, highlighted: hud.isReflecting || hud.isStealthed)

                    VStack(alignment: .leading, spacing: 3) {
                        HStack(spacing: 6) {
                            Text(hud.heroName)
                                .font(.system(size: 13, weight: .black, design: .serif))
                                .foregroundColor(Color(hex: "#fff4d6"))
                            Text("\(Int(ceil(hud.hp)))/\(Int(hud.maxHp))")
                                .font(.system(size: 10, weight: .bold, design: .monospaced))
                                .foregroundColor(Color(hex: "#90f7c4"))
                            if hud.shield > 0 {
                                Text("+\(Int(hud.shield))🛡")
                                    .font(.system(size: 10, weight: .bold, design: .monospaced))
                                    .foregroundColor(Color(hex: "#ffe49e"))
                            }
                        }

                        // HP + Shield bar
                        GeometryReader { g in
                            ZStack(alignment: .leading) {
                                Capsule().fill(Color.black.opacity(0.7))
                                Capsule()
                                    .fill(LinearGradient(colors: [Color(hex: "#28b872"), Color(hex: "#5cf5a8")], startPoint: .leading, endPoint: .trailing))
                                    .frame(width: g.size.width * max(0, min(1, hud.hp / max(1, hud.maxHp))))
                                if hud.shield > 0 {
                                    Capsule()
                                        .fill(Color(hex: "#ffe899", opacity: 0.85))
                                        .frame(width: g.size.width * max(0, min(1, hud.shield / max(1, hud.maxHp))), height: 3)
                                }
                            }
                        }
                        .frame(width: 158, height: 8)

                        // Qi bar
                        GeometryReader { g in
                            ZStack(alignment: .leading) {
                                Capsule().fill(Color.black.opacity(0.7))
                                Capsule()
                                    .fill(LinearGradient(colors: [Color(hex: "#2a7fff"), Color(hex: "#78e8ff")], startPoint: .leading, endPoint: .trailing))
                                    .frame(width: g.size.width * max(0, min(1, hud.qi / max(1, hud.maxQi))))
                            }
                        }
                        .frame(width: 158, height: 5)
                    }
                }
                .padding(.horizontal, 8)
                .padding(.vertical, 5)
                .background(RoundedRectangle(cornerRadius: 12).fill(Color.black.opacity(0.68)).overlay(RoundedRectangle(cornerRadius: 12).stroke(Color(hex: hud.heroAuraHex, opacity: 0.5), lineWidth: 1)))

                // Active Passive / Đẩu Chuyển Status Pill
                if !hud.passiveStatus.isEmpty {
                    Text(hud.passiveStatus)
                        .font(.system(size: 9.5, weight: .semibold))
                        .foregroundColor(hud.isReflecting ? Color(hex: "#ffe49e") : Color.white.opacity(0.85))
                        .lineLimit(1)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(Capsule().fill(Color.black.opacity(0.62)))
                        .frame(maxWidth: 260, alignment: .leading)
                }

                // Multi-Hero Story Party Switcher (Chapters IV, V, VI)
                if hud.party.count > 1 {
                    HStack(spacing: 6) {
                        ForEach(Array(hud.party.enumerated()), id: \.offset) { idx, heroId in
                            Button {
                                engine.switchPartyHero(to: idx)
                            } label: {
                                HeroPortraitView(championId: heroId, size: 32, highlighted: idx == hud.activePartyIndex)
                            }
                        }
                    }
                }
            }

            Spacer()

            // CENTER: Boss / Solo Opponent Health Bar
            if hud.bossVisible {
                VStack(spacing: 3) {
                    HStack(spacing: 6) {
                        Text(hud.bossName)
                            .font(.system(size: 13, weight: .black, design: .serif))
                            .foregroundColor(Color(hex: "#ffdca0"))
                        if hud.bossPhase > 1 {
                            Text("P\(hud.bossPhase)")
                                .font(.system(size: 10, weight: .black))
                                .foregroundColor(.black)
                                .padding(.horizontal, 5)
                                .padding(.vertical, 1)
                                .background(Capsule().fill(Color(hex: "#ff7033")))
                        }
                        Text("\(Int(ceil(hud.bossHp)))/\(Int(hud.bossMaxHp))")
                            .font(.system(size: 10, weight: .bold, design: .monospaced))
                            .foregroundColor(Color(hex: "#ff9e8e"))
                    }
                    GeometryReader { g in
                        ZStack(alignment: .leading) {
                            Capsule().fill(Color.black.opacity(0.75))
                            Capsule()
                                .fill(LinearGradient(colors: [Color(hex: "#b31e14"), Color(hex: "#ff5c38")], startPoint: .leading, endPoint: .trailing))
                                .frame(width: g.size.width * max(0, min(1, hud.bossHp / max(1, hud.bossMaxHp))))
                            if hud.bossShield > 0 {
                                Capsule()
                                    .fill(Color(hex: "#ffe899"))
                                    .frame(width: g.size.width * max(0, min(1, hud.bossShield / max(1, hud.bossMaxHp))), height: 3)
                            }
                        }
                    }
                    .frame(width: 220, height: 10)
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 6)
                .background(RoundedRectangle(cornerRadius: 12).fill(Color.black.opacity(0.72)).overlay(RoundedRectangle(cornerRadius: 12).stroke(Color(hex: hud.bossAuraHex, opacity: 0.65), lineWidth: 1.2)))
            }

            Spacer()

            // RIGHT: Wave Info + Pause Button
            HStack(spacing: 8) {
                VStack(alignment: .trailing, spacing: 1) {
                    Text(hud.waveText)
                        .font(.system(size: 10.5, weight: .black))
                        .foregroundColor(Color(hex: "#ffe49e"))
                    Text(String(format: "%02d:%02d", hud.elapsedSec / 60, hud.elapsedSec % 60))
                        .font(.system(size: 10, weight: .bold, design: .monospaced))
                        .foregroundColor(.white.opacity(0.8))
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 5)
                .background(RoundedRectangle(cornerRadius: 10).fill(Color.black.opacity(0.65)))

                Button {
                    engine.isPaused.toggle()
                    HapticEngine.shared.tap()
                } label: {
                    Image(systemName: engine.isPaused ? "play.fill" : "pause.fill")
                        .font(.system(size: 14, weight: .bold))
                        .foregroundColor(Color(hex: "#ffe49e"))
                        .frame(width: 36, height: 36)
                        .background(Circle().fill(Color.black.opacity(0.72)).overlay(Circle().stroke(Color(hex: "#e6b85c", opacity: 0.65), lineWidth: 1.2)))
                }
            }
        }
    }

    // MARK: - Pause & Result Overlays

    private var pauseOverlay: some View {
        ZStack {
            Color.black.opacity(0.68).ignoresSafeArea()
            VStack(spacing: 14) {
                Text("TẠM DỪNG")
                    .font(.system(size: 24, weight: .black, design: .serif))
                    .foregroundColor(Color(hex: "#ffe49e"))
                HStack(spacing: 12) {
                    Button("Tiếp Tục") {
                        engine.isPaused = false
                    }
                    .buttonStyle(WuxiaPrimaryButtonStyle())

                    Button("Đánh Lại") {
                        onRetry()
                    }
                    .buttonStyle(WuxiaSecondaryButtonStyle())

                    Button("Về Sảnh") {
                        onExit()
                    }
                    .buttonStyle(WuxiaSecondaryButtonStyle())
                }
            }
            .padding(24)
            .background(RoundedRectangle(cornerRadius: 18).fill(Color(hex: "#141824")).overlay(RoundedRectangle(cornerRadius: 18).stroke(Color(hex: "#e6b85c"), lineWidth: 1.6)))
        }
    }

    private var resultOverlay: some View {
        let hud = engine.hud
        return ZStack {
            Color.black.opacity(0.78).ignoresSafeArea()
            VStack(spacing: 12) {
                Text(hud.victory ? "🏆 ĐẠI THẮNG VÕ LÂM!" : "⚔️ THẤT BẠI")
                    .font(.system(size: 26, weight: .black, design: .serif))
                    .foregroundColor(hud.victory ? Color(hex: "#ffe49e") : Color(hex: "#ff6b6b"))

                if let outro = hud.outroText {
                    Text(outro)
                        .font(.system(size: 13))
                        .foregroundColor(.white.opacity(0.92))
                        .multilineTextAlignment(.center)
                        .frame(maxWidth: 460)
                }

                HStack(spacing: 22) {
                    VStack {
                        Text("Tổng Sát Thương")
                            .font(.system(size: 10, weight: .bold))
                            .foregroundColor(.white.opacity(0.65))
                        Text("\(hud.dmgDealt)")
                            .font(.system(size: 18, weight: .black, design: .monospaced))
                            .foregroundColor(Color(hex: "#8ef4ff"))
                    }
                    if hud.rewardQi > 0 {
                        VStack {
                            Text("Thưởng Chân Khí")
                                .font(.system(size: 10, weight: .bold))
                                .foregroundColor(.white.opacity(0.65))
                            Text("+\(hud.rewardQi) ☯")
                                .font(.system(size: 18, weight: .black, design: .monospaced))
                                .foregroundColor(Color(hex: "#ffe49e"))
                        }
                    }
                }
                .padding(.vertical, 4)

                HStack(spacing: 14) {
                    Button("Tái Chiến") { onRetry() }
                        .buttonStyle(WuxiaPrimaryButtonStyle())
                    Button("Về Sảnh Chính") { onExit() }
                        .buttonStyle(WuxiaSecondaryButtonStyle())
                }
            }
            .padding(24)
            .background(RoundedRectangle(cornerRadius: 20).fill(Color(hex: "#121622")).overlay(RoundedRectangle(cornerRadius: 20).stroke(Color(hex: hud.victory ? "#ffe49e" : "#ff6b6b"), lineWidth: 2)))
        }
    }
}
