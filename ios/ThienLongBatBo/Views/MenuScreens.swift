import SwiftUI

// MARK: - Shared Wuxia Button Styles

struct WuxiaPrimaryButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 13.5, weight: .black, design: .serif))
            .foregroundColor(Color(hex: "#1c1206"))
            .padding(.horizontal, 18)
            .padding(.vertical, 9)
            .background(
                RoundedRectangle(cornerRadius: 12)
                    .fill(LinearGradient(colors: [Color(hex: "#ffe89e"), Color(hex: "#d49b3c")], startPoint: .top, endPoint: .bottom))
            )
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.white.opacity(0.6), lineWidth: 1))
            .shadow(color: Color(hex: "#ffb838", opacity: 0.45), radius: 6)
            .scaleEffect(configuration.isPressed ? 0.95 : 1.0)
    }
}

struct WuxiaSecondaryButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.system(size: 13, weight: .bold))
            .foregroundColor(Color(hex: "#f2e5ca"))
            .padding(.horizontal, 14)
            .padding(.vertical, 8)
            .background(
                RoundedRectangle(cornerRadius: 12)
                    .fill(Color.white.opacity(0.08))
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color(hex: "#d8b45c", opacity: 0.45), lineWidth: 1))
            )
            .scaleEffect(configuration.isPressed ? 0.96 : 1.0)
    }
}

// MARK: - Title Screen (Landscape Ink-Wash Hero Banner)

struct TitleScreenView: View {
    @Binding var save: SaveData
    let onOpenStory: () -> Void
    let onOpenArena: () -> Void
    let onOpenDuel: () -> Void
    let onOpenMeridians: () -> Void

    var body: some View {
        ZStack {
            LinearGradient(
                colors: [Color(hex: "#090c14"), Color(hex: "#161b2a"), Color(hex: "#1f1410")],
                startPoint: .topLeading, endPoint: .bottomTrailing
            )
            .ignoresSafeArea()

            // Subtle decorative calligraphy backdrop
            Text("天龍八部")
                .font(.system(size: 150, weight: .black, design: .serif))
                .foregroundColor(Color(hex: "#e6b85c", opacity: 0.05))
                .allowsHitTesting(false)

            HStack(spacing: 24) {
                // LEFT: Title, Crest & Quick Hero Parade
                VStack(alignment: .leading, spacing: 10) {
                    Text("VÕ LÂM HUYỀN THOẠI • BẢN iPHONE TỐC CHIẾN")
                        .font(.system(size: 10.5, weight: .black))
                        .tracking(1.6)
                        .foregroundColor(Color(hex: "#7ce3ff"))

                    Text("THIÊN LONG BÁT BỘ")
                        .font(.system(size: 34, weight: .black, design: .serif))
                        .foregroundStyle(
                            LinearGradient(colors: [Color(hex: "#fff4d0"), Color(hex: "#e6b24c")], startPoint: .top, endPoint: .bottom)
                        )
                        .shadow(color: Color(hex: "#ffb838", opacity: 0.35), radius: 10)

                    Text("10 Cao Thủ Đỉnh Phong • Điều khiển cảm ứng đa chạm chuẩn Tốc Chiến (Joystick trái + Kéo-thả ngắm chiêu Q/W/E/R + Hủy X) • Mộ Dung Bác [R] Đẩu Chuyển Tinh Di PRO MAX.")
                        .font(.system(size: 12))
                        .foregroundColor(.white.opacity(0.8))
                        .frame(maxWidth: 360, alignment: .leading)

                    HStack(spacing: -8) {
                        ForEach(ChampionId.playableHeroes.prefix(7)) { hid in
                            HeroPortraitView(championId: hid, size: 38, highlighted: hid == .moDungBac)
                        }
                        Text("+3")
                            .font(.system(size: 11, weight: .black))
                            .foregroundColor(Color(hex: "#ffe49e"))
                            .frame(width: 34, height: 34)
                            .background(Circle().fill(Color.black.opacity(0.7)).overlay(Circle().stroke(Color(hex: "#e6b85c"), lineWidth: 1)))
                            .padding(.leading, 10)
                    }
                    .padding(.top, 2)

                    HStack(spacing: 12) {
                        Label("\(save.qi) Chân Khí", systemImage: "flame.fill")
                            .font(.system(size: 11.5, weight: .bold))
                            .foregroundColor(Color(hex: "#ffe49e"))
                        Label("\(save.clearedChapters.count)/6 Hồi", systemImage: "book.fill")
                            .font(.system(size: 11.5, weight: .bold))
                            .foregroundColor(Color(hex: "#7cf5c4"))
                        Toggle(isOn: Binding(
                            get: { save.soundEnabled },
                            set: { v in
                                save.soundEnabled = v
                                WuxiaAudioEngine.shared.enabled = v
                                save.persist()
                            }
                        )) {
                            Text("Âm thanh").font(.system(size: 11, weight: .semibold)).foregroundColor(.white.opacity(0.8))
                        }
                        .toggleStyle(.switch)
                        .labelsHidden()
                        Text(save.soundEnabled ? "🔊" : "🔇")
                            .font(.system(size: 13))
                    }
                    .padding(.top, 4)
                }

                Spacer()

                // RIGHT: 4 Action Mode Cards
                VStack(spacing: 10) {
                    menuCard(
                        icon: "📜",
                        title: "CỐT TRUYỆN 6 HỒI",
                        sub: "Thiên Long Tự → Nhạn Môn Quan • Đổi Tam Huynh Đệ",
                        accent: "#ffcf5c",
                        action: onOpenStory
                    )
                    menuCard(
                        icon: "⚔️",
                        title: "SOLO 1v1 CAO THỦ",
                        sub: "Đủ 10 Tướng (Cân bằng v6.2 PRO • Mộ Dung Bác Đẩu Chuyển)",
                        accent: "#bd8aff",
                        action: onOpenDuel
                    )
                    menuCard(
                        icon: "🐉",
                        title: "VÕ ĐÀI BOSS TỰ DO",
                        sub: "Chọn 1 trong 10 Cao Thủ quyết đấu 6 Đại Ma Đầu",
                        accent: "#64ebbf",
                        action: onOpenArena
                    )
                    menuCard(
                        icon: "☯️",
                        title: "ĐẢ THÔNG KINH MẠCH",
                        sub: "Nâng Nhâm • Đốc • Xung • Bát Mạch bằng Chân Khí",
                        accent: "#7ce3ff",
                        action: onOpenMeridians
                    )
                }
                .frame(width: 295)
            }
            .padding(.horizontal, 28)
            .padding(.vertical, 18)
        }
    }

    private func menuCard(icon: String, title: String, sub: String, accent: String, action: @escaping () -> Void) -> some View {
        Button {
            HapticEngine.shared.tap()
            WuxiaAudioEngine.shared.play("sword")
            action()
        } label: {
            HStack(spacing: 12) {
                Text(icon)
                    .font(.system(size: 24))
                    .frame(width: 40, height: 40)
                    .background(Circle().fill(Color(hex: accent, opacity: 0.18)))

                VStack(alignment: .leading, spacing: 2) {
                    Text(title)
                        .font(.system(size: 13.5, weight: .black, design: .serif))
                        .foregroundColor(Color(hex: accent))
                    Text(sub)
                        .font(.system(size: 10.5))
                        .foregroundColor(.white.opacity(0.78))
                        .lineLimit(2)
                        .multilineTextAlignment(.leading)
                }
                Spacer()
                Image(systemName: "chevron.right")
                    .font(.system(size: 12, weight: .bold))
                    .foregroundColor(Color(hex: accent, opacity: 0.7))
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 9)
            .background(
                RoundedRectangle(cornerRadius: 14)
                    .fill(Color.black.opacity(0.5))
                    .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color(hex: accent, opacity: 0.45), lineWidth: 1.2))
            )
        }
    }
}

// MARK: - Story 6-Chapter Map

struct StoryMapView: View {
    @Binding var save: SaveData
    let onSelectChapter: (StoryChapter) -> Void
    let onBack: () -> Void

    var body: some View {
        ZStack {
            Color(hex: "#0d111a").ignoresSafeArea()
            VStack(spacing: 10) {
                HStack {
                    Button("← Sảnh") { onBack() }.buttonStyle(WuxiaSecondaryButtonStyle())
                    Text("CỐT TRUYỆN THIÊN LONG BÁT BỘ")
                        .font(.system(size: 18, weight: .black, design: .serif))
                        .foregroundColor(Color(hex: "#ffe49e"))
                    Spacer()
                    Picker("Độ khó", selection: $save.difficulty) {
                        ForEach(DifficultyId.allCases) { d in
                            Text(ChampionCatalog.difficulties[d]?.name ?? "").tag(d)
                        }
                    }
                    .pickerStyle(.segmented)
                    .frame(width: 240)
                }
                .padding(.horizontal, 20)

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 14) {
                        ForEach(StoryCatalog.chapters) { ch in
                            let cleared = save.clearedChapters.contains(ch.id)
                            VStack(alignment: .leading, spacing: 8) {
                                HStack {
                                    Text(ch.num)
                                        .font(.system(size: 11, weight: .black))
                                        .foregroundColor(.black)
                                        .padding(.horizontal, 8)
                                        .padding(.vertical, 2)
                                        .background(Capsule().fill(Color(hex: cleared ? "#64ebbf" : "#ffe49e")))
                                    Spacer()
                                    Text("+\(ch.reward) ☯")
                                        .font(.system(size: 11, weight: .bold))
                                        .foregroundColor(Color(hex: "#ffe49e"))
                                }
                                Text(ch.title)
                                    .font(.system(size: 14, weight: .black, design: .serif))
                                    .foregroundColor(.white)
                                    .lineLimit(2)

                                Text(ch.summary)
                                    .font(.system(size: 11))
                                    .foregroundColor(.white.opacity(0.76))
                                    .lineLimit(4)

                                Spacer()

                                HStack(spacing: 6) {
                                    ForEach(ch.party) { pid in
                                        HeroPortraitView(championId: pid, size: 32)
                                    }
                                    Text("VS")
                                        .font(.system(size: 10, weight: .black))
                                        .foregroundColor(Color(hex: "#ff6b6b"))
                                    HeroPortraitView(championId: ch.bossWave.id, size: 34)
                                    Spacer()
                                }

                                Button(cleared ? "Đánh Lại Hồi Này" : "Khởi Chiến") {
                                    HapticEngine.shared.tap()
                                    onSelectChapter(ch)
                                }
                                .buttonStyle(WuxiaPrimaryButtonStyle())
                                .frame(maxWidth: .infinity)
                            }
                            .padding(14)
                            .frame(width: 245, height: 255)
                            .background(
                                RoundedRectangle(cornerRadius: 16)
                                    .fill(Color(hex: "#151a26"))
                                    .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color(hex: cleared ? "#64ebbf" : "#d8b45c", opacity: 0.55), lineWidth: 1.4))
                            )
                        }
                    }
                    .padding(.horizontal, 20)
                }
            }
            .padding(.vertical, 12)
        }
    }
}

// MARK: - Visual Novel Cutscene with Tactical Pre-Battle Choices

struct CutsceneView: View {
    let chapter: StoryChapter
    let onStartBattle: (CutsceneBonus) -> Void
    let onSkip: () -> Void

    @State private var lineIndex = 0

    private var currentLine: CutsceneLine {
        chapter.cutscene[min(lineIndex, chapter.cutscene.count - 1)]
    }

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: "#0a0e18"), Color(hex: "#1c1522")], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()

            VStack(spacing: 12) {
                HStack {
                    Text("\(chapter.num) • \(chapter.title)")
                        .font(.system(size: 14, weight: .black, design: .serif))
                        .foregroundColor(Color(hex: "#ffe49e"))
                    Spacer()
                    Button("Bỏ qua →") {
                        onSkip()
                    }
                    .buttonStyle(WuxiaSecondaryButtonStyle())
                }

                Spacer()

                HStack(alignment: .bottom, spacing: 20) {
                    HeroPortraitView(championId: currentLine.left, size: 78, highlighted: currentLine.side == "left")
                        .opacity(currentLine.side == "right" ? 0.45 : 1.0)

                    VStack(alignment: .leading, spacing: 6) {
                        HStack {
                            Text(currentLine.speaker)
                                .font(.system(size: 15, weight: .black, design: .serif))
                                .foregroundColor(Color(hex: "#ffe49e"))
                            Text("• \(currentLine.role)")
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundColor(Color(hex: "#8ef4ff"))
                            Spacer()
                            Text(currentLine.mood)
                                .font(.system(size: 10, weight: .black))
                                .foregroundColor(.black)
                                .padding(.horizontal, 7)
                                .padding(.vertical, 2)
                                .background(Capsule().fill(Color(hex: "#ffcf5c")))
                        }

                        Text(currentLine.text)
                            .font(.system(size: 13.5))
                            .foregroundColor(.white.opacity(0.95))
                            .fixedSize(horizontal: false, vertical: true)

                        if !currentLine.choices.isEmpty {
                            HStack(spacing: 10) {
                                ForEach(currentLine.choices) { ch in
                                    Button(ch.label) {
                                        HapticEngine.shared.skillCast(isUlt: false)
                                        onStartBattle(ch.bonus)
                                    }
                                    .buttonStyle(WuxiaPrimaryButtonStyle())
                                }
                            }
                            .padding(.top, 4)
                        } else {
                            HStack {
                                Spacer()
                                Button(lineIndex < chapter.cutscene.count - 1 ? "Tiếp tục ▶" : "KHAI CHIẾN! ⚔️") {
                                    HapticEngine.shared.tap()
                                    if lineIndex < chapter.cutscene.count - 1 {
                                        lineIndex += 1
                                    } else {
                                        onStartBattle(CutsceneBonus())
                                    }
                                }
                                .buttonStyle(WuxiaPrimaryButtonStyle())
                            }
                        }
                    }
                    .padding(16)
                    .background(
                        RoundedRectangle(cornerRadius: 16)
                            .fill(Color.black.opacity(0.75))
                            .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color(hex: "#e6b85c", opacity: 0.6), lineWidth: 1.4))
                    )

                    HeroPortraitView(championId: currentLine.right, size: 78, highlighted: currentLine.side == "right")
                        .opacity(currentLine.side == "left" ? 0.45 : 1.0)
                }
            }
            .padding(20)
        }
    }
}

// MARK: - 10-Champion Roster Selector (Solo 1v1 Duel OR Free Boss Arena)

struct RosterSelectView: View {
    let isSoloDuel: Bool
    @Binding var save: SaveData
    let onLaunch: (ChampionId, ChampionId, ArenaId) -> Void
    let onBack: () -> Void

    @State private var selectedHero: ChampionId = .moDungBac
    @State private var selectedOpponent: ChampionId = .cuuMaTri
    @State private var selectedArena: ArenaId = .shaolin

    private var heroDef: ChampionDef { ChampionCatalog.champion(selectedHero) }
    private var oppChoices: [ChampionId] { isSoloDuel ? ChampionId.playableHeroes : ChampionId.arenaBosses }

    var body: some View {
        ZStack {
            Color(hex: "#0c1018").ignoresSafeArea()
            VStack(spacing: 8) {
                // Header
                HStack {
                    Button("← Sảnh") { onBack() }.buttonStyle(WuxiaSecondaryButtonStyle())
                    Text(isSoloDuel ? "SOLO 1v1 CAO THỦ (10 TƯỚNG • v6.2 PRO)" : "VÕ ĐÀI BOSS TỰ DO")
                        .font(.system(size: 16, weight: .black, design: .serif))
                        .foregroundColor(Color(hex: "#ffe49e"))
                    Spacer()
                    Picker("Đấu trường", selection: $selectedArena) {
                        ForEach(ArenaId.allCases) { a in
                            Text(ChampionCatalog.arena(a).emblem).tag(a)
                        }
                    }
                    .pickerStyle(.segmented)
                    .frame(width: 220)

                    Button("KHAI CHIẾN ⚔️") {
                        HapticEngine.shared.skillCast(isUlt: true)
                        onLaunch(selectedHero, selectedOpponent, selectedArena)
                    }
                    .buttonStyle(WuxiaPrimaryButtonStyle())
                }
                .padding(.horizontal, 16)

                HStack(spacing: 14) {
                    // LEFT: 10 Playable Champions Grid
                    VStack(alignment: .leading, spacing: 6) {
                        Text("CHỌN CAO THỦ CỦA BẠN (10 TƯỚNG)")
                            .font(.system(size: 10.5, weight: .black))
                            .foregroundColor(Color(hex: "#7ce3ff"))

                        ScrollView {
                            LazyVGrid(columns: [GridItem(.adaptive(minimum: 82), spacing: 8)], spacing: 8) {
                                ForEach(ChampionId.playableHeroes) { hid in
                                    let d = ChampionCatalog.champion(hid)
                                    Button {
                                        selectedHero = hid
                                        HapticEngine.shared.tap()
                                    } label: {
                                        VStack(spacing: 3) {
                                            HeroPortraitView(championId: hid, size: 46, highlighted: hid == selectedHero)
                                            Text(d.name)
                                                .font(.system(size: 10, weight: .bold))
                                                .foregroundColor(hid == selectedHero ? Color(hex: "#ffe49e") : .white.opacity(0.85))
                                                .lineLimit(1)
                                        }
                                        .padding(6)
                                        .frame(maxWidth: .infinity)
                                        .background(
                                            RoundedRectangle(cornerRadius: 10)
                                                .fill(hid == selectedHero ? Color(hex: d.col.aura, opacity: 0.22) : Color.white.opacity(0.04))
                                        )
                                    }
                                }
                            }
                        }
                    }
                    .frame(width: 275)

                    // CENTER: Selected Champion Kit Showcase (Q / W / E / R)
                    VStack(alignment: .leading, spacing: 6) {
                        HStack(spacing: 10) {
                            HeroPortraitView(championId: selectedHero, size: 52, highlighted: true)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(heroDef.name)
                                    .font(.system(size: 17, weight: .black, design: .serif))
                                    .foregroundColor(Color(hex: "#ffe49e"))
                                Text(heroDef.role)
                                    .font(.system(size: 11, weight: .semibold))
                                    .foregroundColor(Color(hex: heroDef.col.aura))
                                let stats = isSoloDuel ? ChampionCatalog.duelStats[selectedHero] : nil
                                Text("HP \(Int(stats?.hp ?? heroDef.hp)) • ATK \(Int(stats?.atk ?? heroDef.atk)) • Tầm \(Int(heroDef.range))")
                                    .font(.system(size: 10.5, weight: .bold, design: .monospaced))
                                    .foregroundColor(.white.opacity(0.8))
                            }
                        }

                        ScrollView {
                            VStack(alignment: .leading, spacing: 6) {
                                Text("Nội tại: \(heroDef.passive)")
                                    .font(.system(size: 10.5))
                                    .foregroundColor(Color(hex: "#c4e4ff"))
                                    .padding(6)
                                    .background(RoundedRectangle(cornerRadius: 8).fill(Color.white.opacity(0.05)))

                                ForEach(heroDef.skills) { sk in
                                    HStack(alignment: .top, spacing: 8) {
                                        Text("\(sk.key) \(sk.icon)")
                                            .font(.system(size: 11, weight: .black))
                                            .foregroundColor(sk.key == "R" ? Color(hex: "#ffe49e") : Color(hex: "#7ce3ff"))
                                            .frame(width: 44, alignment: .leading)
                                        VStack(alignment: .leading, spacing: 1) {
                                            Text("\(sk.name)  (\(String(format: "%.1f", sk.cd))s)")
                                                .font(.system(size: 11, weight: .bold))
                                                .foregroundColor(.white)
                                            Text(sk.desc)
                                                .font(.system(size: 10))
                                                .foregroundColor(.white.opacity(0.76))
                                        }
                                    }
                                    .padding(6)
                                    .background(RoundedRectangle(cornerRadius: 8).fill(sk.kind == "mdb_r" ? Color(hex: "#bd8aff", opacity: 0.16) : Color.black.opacity(0.35)))
                                }
                            }
                        }
                    }
                    .padding(10)
                    .background(RoundedRectangle(cornerRadius: 14).fill(Color(hex: "#141925")).overlay(RoundedRectangle(cornerRadius: 14).stroke(Color(hex: heroDef.col.aura, opacity: 0.4), lineWidth: 1.2)))

                    // RIGHT: Opponent / Boss Selector
                    VStack(alignment: .leading, spacing: 6) {
                        Text(isSoloDuel ? "ĐỐI THỦ SOLO AI" : "CHỌN ĐẠI BOSS")
                            .font(.system(size: 10.5, weight: .black))
                            .foregroundColor(Color(hex: "#ff8c7a"))

                        ScrollView {
                            VStack(spacing: 6) {
                                ForEach(oppChoices) { oid in
                                    let od = ChampionCatalog.champion(oid)
                                    Button {
                                        selectedOpponent = oid
                                        HapticEngine.shared.tap()
                                    } label: {
                                        HStack(spacing: 8) {
                                            HeroPortraitView(championId: oid, size: 34, highlighted: oid == selectedOpponent)
                                            VStack(alignment: .leading, spacing: 1) {
                                                Text(od.name)
                                                    .font(.system(size: 11, weight: .bold))
                                                    .foregroundColor(oid == selectedOpponent ? Color(hex: "#ffe49e") : .white)
                                                    .lineLimit(1)
                                                Text(isSoloDuel ? "Solo AI" : "HP \(Int(od.bossHp))")
                                                    .font(.system(size: 9.5))
                                                    .foregroundColor(.white.opacity(0.65))
                                            }
                                            Spacer()
                                        }
                                        .padding(6)
                                        .background(RoundedRectangle(cornerRadius: 10).fill(oid == selectedOpponent ? Color(hex: "#ff6e2b", opacity: 0.24) : Color.white.opacity(0.04)))
                                    }
                                }
                            }
                        }
                    }
                    .frame(width: 170)
                }
                .padding(.horizontal, 16)
            }
            .padding(.vertical, 10)
        }
    }
}

// MARK: - Kinh Mạch Meridian Upgrade Screen

struct MeridianUpgradeView: View {
    @Binding var save: SaveData
    let onBack: () -> Void

    var body: some View {
        ZStack {
            Color(hex: "#0c111a").ignoresSafeArea()
            VStack(spacing: 12) {
                HStack {
                    Button("← Sảnh") { onBack() }.buttonStyle(WuxiaSecondaryButtonStyle())
                    Text("ĐẢ THÔNG KỲ KINH BÁT MẠCH")
                        .font(.system(size: 18, weight: .black, design: .serif))
                        .foregroundColor(Color(hex: "#ffe49e"))
                    Spacer()
                    Text("Chân Khí: \(save.qi) ☯")
                        .font(.system(size: 14, weight: .black, design: .monospaced))
                        .foregroundColor(Color(hex: "#7cf5c4"))
                        .padding(.horizontal, 12)
                        .padding(.vertical, 6)
                        .background(Capsule().fill(Color.black.opacity(0.6)))
                }
                .padding(.horizontal, 20)

                HStack(spacing: 14) {
                    ForEach(ChampionCatalog.meridians) { m in
                        let lv = save.meridianLevel(m.id)
                        let cost = m.baseCost + lv * m.stepCost
                        let maxed = lv >= m.maxLv
                        let canAfford = !maxed && save.qi >= cost

                        VStack(spacing: 8) {
                            Text(m.hanzi)
                                .font(.system(size: 32, weight: .black, design: .serif))
                                .foregroundColor(Color(hex: "#ffe49e"))
                            Text(m.name)
                                .font(.system(size: 13, weight: .black))
                                .foregroundColor(.white)
                                .multilineTextAlignment(.center)
                            Text("Tầng \(lv) / \(m.maxLv)")
                                .font(.system(size: 12, weight: .bold, design: .monospaced))
                                .foregroundColor(Color(hex: "#7ce3ff"))
                            Text(m.desc)
                                .font(.system(size: 11))
                                .foregroundColor(.white.opacity(0.78))
                                .multilineTextAlignment(.center)
                            Spacer()
                            Button(maxed ? "VIÊN MÃN" : "Nâng (\(cost) ☯)") {
                                guard canAfford else { return }
                                save.qi -= cost
                                save.meridians[m.id] = lv + 1
                                save.persist()
                                WuxiaAudioEngine.shared.play("heal")
                                HapticEngine.shared.skillCast(isUlt: false)
                            }
                            .buttonStyle(WuxiaPrimaryButtonStyle())
                            .disabled(!canAfford)
                            .opacity(canAfford ? 1.0 : 0.45)
                        }
                        .padding(14)
                        .frame(maxWidth: .infinity, maxHeight: 245)
                        .background(
                            RoundedRectangle(cornerRadius: 16)
                                .fill(Color(hex: "#151c2a"))
                                .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color(hex: "#d8b45c", opacity: 0.45), lineWidth: 1.2))
                        )
                    }
                }
                .padding(.horizontal, 20)
            }
            .padding(.vertical, 14)
        }
    }
}
