import SwiftUI

/// Crisp vector-rendered Wuxia champion medallion for Champion Select, HUD, Party Switcher, and Story Cutscenes.
struct HeroPortraitView: View {
    let championId: ChampionId
    var size: CGFloat = 56
    var highlighted: Bool = false

    private var def: ChampionDef { ChampionCatalog.champion(championId) }

    var body: some View {
        ZStack {
            // Radial martial aura backdrop
            Circle()
                .fill(
                    RadialGradient(
                        colors: [
                            Color(hex: def.col.aura, opacity: 0.55),
                            Color(hex: def.col.robe, opacity: 0.92),
                            Color(hex: "#0d1018")
                        ],
                        center: .center,
                        startRadius: 2,
                        endRadius: size * 0.55
                    )
                )

            // Stylized martial shoulders & robe silhouette
            VStack(spacing: 0) {
                Spacer(minLength: size * 0.14)
                ZStack {
                    Circle()
                        .fill(Color(hex: def.col.skin))
                        .frame(width: size * 0.30, height: size * 0.30)
                        .overlay(
                            Group {
                                if def.col.hair == "iron_mask" {
                                    Circle()
                                        .fill(Color(hex: "#58626e"))
                                        .overlay(Circle().stroke(Color(hex: "#3cf0be"), lineWidth: 1.2))
                                } else if def.col.hair == "crown" {
                                    RoundedRectangle(cornerRadius: 2)
                                        .fill(Color(hex: "#f2c357"))
                                        .frame(width: size * 0.24, height: size * 0.10)
                                        .offset(y: -size * 0.14)
                                } else if def.col.hair != "bald" && def.col.hair != "bald_white" {
                                    Capsule()
                                        .fill(Color(hex: def.col.hair))
                                        .frame(width: size * 0.34, height: size * 0.15)
                                        .offset(y: -size * 0.10)
                                }
                            }
                        )
                }
                RoundedRectangle(cornerRadius: size * 0.14)
                    .fill(Color(hex: def.col.robe))
                    .frame(width: size * 0.58, height: size * 0.38)
                    .overlay(
                        RoundedRectangle(cornerRadius: 3)
                            .fill(Color(hex: def.col.inner))
                            .frame(width: size * 0.18, height: size * 0.32)
                    )
                    .overlay(
                        Rectangle()
                            .fill(Color(hex: def.col.sash))
                            .frame(width: size * 0.54, height: max(2, size * 0.06))
                    )
            }
            .clipShape(Circle())

            // Calligraphic Hanzi Clan Seal watermark
            Text(def.seal)
                .font(.system(size: size * 0.28, weight: .black, design: .serif))
                .foregroundColor(Color(hex: def.col.glow))
                .shadow(color: .black, radius: 3, x: 0, y: 1)
                .offset(x: size * 0.25, y: size * 0.25)
                .padding(3)
                .background(
                    Circle()
                        .fill(Color.black.opacity(0.7))
                        .frame(width: size * 0.34, height: size * 0.34)
                        .offset(x: size * 0.25, y: size * 0.25)
                )
        }
        .frame(width: size, height: size)
        .overlay(
            Circle()
                .stroke(
                    highlighted ? Color(hex: "#ffe49e") : Color(hex: def.col.aura, opacity: 0.78),
                    lineWidth: highlighted ? 2.8 : 1.6
                )
        )
        .shadow(color: Color(hex: def.col.aura, opacity: highlighted ? 0.65 : 0.25), radius: highlighted ? 8 : 3)
    }
}
