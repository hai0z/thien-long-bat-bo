import SwiftUI
import UIKit

// MARK: - Hardware Multi-Touch Capture Layer (Zero-Contention Simultaneous Thumbs like Wild Rift)

private final class SingleTouchPadUIView: UIView {
    var onBegan: ((CGPoint) -> Void)?
    var onMoved: ((CGPoint) -> Void)?
    var onEnded: ((CGPoint, Bool) -> Void)?

    private weak var trackedTouch: UITouch?

    override init(frame: CGRect) {
        super.init(frame: frame)
        isMultipleTouchEnabled = true
        backgroundColor = .clear
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard trackedTouch == nil, let t = touches.first else { return }
        trackedTouch = t
        onBegan?(t.location(in: self))
    }

    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard let t = trackedTouch, touches.contains(t) else { return }
        onMoved?(t.location(in: self))
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard let t = trackedTouch, touches.contains(t) else { return }
        let pt = t.location(in: self)
        trackedTouch = nil
        onEnded?(pt, false)
    }

    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard let t = trackedTouch, touches.contains(t) else { return }
        let pt = t.location(in: self)
        trackedTouch = nil
        onEnded?(pt, true)
    }
}

struct MultiTouchPad: UIViewRepresentable {
    var onBegan: (CGPoint) -> Void
    var onMoved: (CGPoint) -> Void
    var onEnded: (CGPoint, Bool) -> Void

    func makeUIView(context: Context) -> UIView {
        let v = SingleTouchPadUIView()
        v.onBegan = onBegan
        v.onMoved = onMoved
        v.onEnded = onEnded
        return v
    }

    func updateUIView(_ uiView: UIView, context: Context) {
        guard let v = uiView as? SingleTouchPadUIView else { return }
        v.onBegan = onBegan
        v.onMoved = onMoved
        v.onEnded = onEnded
    }
}

// MARK: - Floating Virtual Left Joystick (Wild Rift Style)

struct FloatingJoystickView: View {
    let onVectorChange: (CGVector) -> Void

    @State private var isActive = false
    @State private var baseCenter = CGPoint(x: 96, y: 120)
    @State private var knobOffset = CGSize.zero

    private let maxRadius: CGFloat = 52
    private let idleCenter = CGPoint(x: 96, y: 120)

    var body: some View {
        ZStack {
            // Visual joystick ring + thumb knob
            ZStack {
                Circle()
                    .fill(
                        RadialGradient(
                            colors: [Color(hex: "#d8b45c", opacity: isActive ? 0.18 : 0.08), Color.black.opacity(0.32)],
                            center: .center, startRadius: 6, endRadius: maxRadius + 8
                        )
                    )
                    .frame(width: (maxRadius + 10) * 2, height: (maxRadius + 10) * 2)
                    .overlay(
                        Circle()
                            .stroke(Color(hex: isActive ? "#ffe49e" : "#d8b45c", opacity: isActive ? 0.78 : 0.36), lineWidth: 2)
                    )

                // Subtle directional ticks
                ForEach(0..<4, id: \.self) { i in
                    Rectangle()
                        .fill(Color(hex: "#ffe49e", opacity: isActive ? 0.55 : 0.2))
                        .frame(width: 2, height: 8)
                        .offset(y: -(maxRadius + 2))
                        .rotationEffect(.degrees(Double(i) * 90))
                }

                // Thumbstick Knob
                Circle()
                    .fill(
                        RadialGradient(
                            colors: [Color(hex: "#fff4c8"), Color(hex: "#c9963e")],
                            center: .topLeading, startRadius: 2, endRadius: 26
                        )
                    )
                    .frame(width: 46, height: 46)
                    .overlay(Circle().stroke(Color.white.opacity(0.75), lineWidth: 1.5))
                    .shadow(color: Color(hex: "#ffe49e", opacity: isActive ? 0.65 : 0.2), radius: 8)
                    .offset(knobOffset)
            }
            .position(isActive ? baseCenter : idleCenter)
            .allowsHitTesting(false)

            // Hardware multi-touch capture layer across left thumb zone
            MultiTouchPad(
                onBegan: { pt in
                    isActive = true
                    baseCenter = CGPoint(x: max(62, min(176, pt.x)), y: max(62, min(168, pt.y)))
                    knobOffset = .zero
                    onVectorChange(.zero)
                },
                onMoved: { pt in
                    let dx = pt.x - baseCenter.x
                    let dy = pt.y - baseCenter.y
                    let dist = hypot(dx, dy)
                    let clamped = min(maxRadius, dist)
                    let nx = dist > 0.001 ? dx / dist : 0
                    let ny = dist > 0.001 ? dy / dist : 0
                    knobOffset = CGSize(width: nx * clamped, height: ny * clamped)
                    let mag = clamped / maxRadius
                    // Convert UIKit (+Y down) -> SpriteKit (+Y up)
                    onVectorChange(CGVector(dx: nx * mag, dy: -ny * mag))
                },
                onEnded: { _, _ in
                    isActive = false
                    knobOffset = .zero
                    onVectorChange(.zero)
                }
            )
        }
        .frame(width: 240, height: 215)
    }
}

// MARK: - Wild Rift Drag-to-Aim Skill Button (Tap Smart-Cast / Drag Aim / Drag to Cancel X)

struct WildRiftSkillButton: View {
    let skill: SkillDef
    let index: Int
    let cdRemaining: Double
    let maxCd: Double
    let hasEnoughQi: Bool
    let isUlt: Bool
    let size: CGFloat
    let onAimUpdate: (WildRiftAimState) -> Void
    let onCast: (CGVector?, CGFloat) -> Void
    let onCancelChanged: (Bool) -> Void

    @State private var isDragging = false
    @State private var dragDelta = CGSize.zero
    @State private var isCancelling = false

    private var isReady: Bool { cdRemaining <= 0.01 && hasEnoughQi }
    private var accentHex: String {
        if isUlt { return skill.kind == "mdb_r" ? "#d6adff" : "#ffcf5c" }
        switch index {
        case 0: return "#7ce3ff"
        case 1: return "#7cf5c4"
        default: return "#c49bff"
        }
    }

    var body: some View {
        ZStack {
            // Base circular button
            Circle()
                .fill(
                    RadialGradient(
                        colors: [
                            Color(hex: isReady ? accentHex : "#333842", opacity: isReady ? 0.35 : 0.25),
                            Color(hex: "#10141f", opacity: 0.92)
                        ],
                        center: .center, startRadius: 4, endRadius: size * 0.55
                    )
                )
                .overlay(
                    Circle()
                        .stroke(
                            isCancelling
                                ? Color.red
                                : Color(hex: isReady ? accentHex : "#586070", opacity: isReady ? 0.95 : 0.5),
                            lineWidth: isUlt ? 2.8 : 2.0
                        )
                )
                .shadow(color: Color(hex: accentHex, opacity: isReady ? (isUlt ? 0.55 : 0.3) : 0), radius: isUlt ? 9 : 5)

            // Cooldown sweep overlay
            if cdRemaining > 0.01 {
                Circle()
                    .fill(Color.black.opacity(0.65))
                Text(cdRemaining >= 10 ? "\(Int(ceil(cdRemaining)))" : String(format: "%.1f", cdRemaining))
                    .font(.system(size: size * 0.32, weight: .black, design: .rounded))
                    .foregroundColor(.white)
            } else {
                VStack(spacing: 1) {
                    Text(skill.icon)
                        .font(.system(size: size * 0.38))
                    Text(skill.short)
                        .font(.system(size: 8.5, weight: .bold))
                        .foregroundColor(Color(hex: "#f7ecd5"))
                        .lineLimit(1)
                        .minimumScaleFactor(0.7)
                        .padding(.horizontal, 4)
                }
                .opacity(hasEnoughQi ? 1.0 : 0.45)
            }

            // Key chip ("Q", "W", "E", "R")
            Text(skill.key)
                .font(.system(size: 9, weight: .black, design: .rounded))
                .foregroundColor(.black)
                .padding(.horizontal, 4.5)
                .padding(.vertical, 1)
                .background(Capsule().fill(Color(hex: accentHex)))
                .offset(x: -size * 0.36, y: -size * 0.36)

            // Qi cost chip
            if skill.qi > 0 {
                Text("\(Int(skill.qi))")
                    .font(.system(size: 8.5, weight: .bold, design: .monospaced))
                    .foregroundColor(hasEnoughQi ? Color(hex: "#8ef4ff") : Color(hex: "#ff6b6b"))
                    .offset(x: size * 0.35, y: size * 0.36)
            }

            // Live mini drag reticle indicator when aiming
            if isDragging {
                Circle()
                    .stroke(isCancelling ? Color.red : Color(hex: accentHex, opacity: 0.7), lineWidth: 1.8)
                    .frame(width: size + 24, height: size + 24)
                Circle()
                    .fill(isCancelling ? Color.red : Color(hex: accentHex))
                    .frame(width: 12, height: 12)
                    .offset(
                        x: max(-36, min(36, dragDelta.width * 0.65)),
                        y: max(-36, min(36, dragDelta.height * 0.65))
                    )
            }

            // Multi-touch surface
            MultiTouchPad(
                onBegan: { _ in
                    guard isReady else { return }
                    isDragging = true
                    dragDelta = .zero
                    isCancelling = false
                    onCancelChanged(false)
                    HapticEngine.shared.tap()
                    emitAim(dx: 0, dy: 0, cancelling: false)
                },
                onMoved: { pt in
                    guard isDragging else { return }
                    let dx = pt.x - size * 0.5
                    let dy = pt.y - size * 0.5
                    dragDelta = CGSize(width: dx, height: dy)
                    // Drag far upper-right into cancel zone -> Cancel Skill!
                    let cancelNow = (dy < -88 && dx > 16) || (dy < -118)
                    if cancelNow != isCancelling {
                        isCancelling = cancelNow
                        onCancelChanged(cancelNow)
                        if cancelNow { HapticEngine.shared.cancel() }
                    }
                    emitAim(dx: dx, dy: dy, cancelling: cancelNow)
                },
                onEnded: { pt, systemCancelled in
                    guard isDragging else { return }
                    let dx = pt.x - size * 0.5
                    let dy = pt.y - size * 0.5
                    let dist = hypot(dx, dy)
                    let wasCancel = systemCancelled || isCancelling
                    isDragging = false
                    dragDelta = .zero
                    isCancelling = false
                    onCancelChanged(false)
                    onAimUpdate(WildRiftAimState())

                    guard !wasCancel else { return }
                    if dist < 14 {
                        // Quick Tap -> Wild Rift Smart-Cast!
                        onCast(nil, 0.75)
                    } else {
                        let mag = min(1.0, dist / 68.0)
                        // Convert UIKit (+Y down) -> SpriteKit (+Y up)
                        onCast(CGVector(dx: dx / dist, dy: -dy / dist), mag)
                    }
                }
            )
        }
        .frame(width: size, height: size)
        .scaleEffect(isDragging ? 1.08 : 1.0)
        .animation(.easeOut(duration: 0.1), value: isDragging)
    }

    private func emitAim(dx: CGFloat, dy: CGFloat, cancelling: Bool) {
        let dist = hypot(dx, dy)
        let dir = dist > 6 ? CGVector(dx: dx / dist, dy: -dy / dist) : CGVector(dx: 1, dy: 0)
        let mag = min(1.0, max(0.35, dist / 68.0))
        onAimUpdate(WildRiftAimState(
            active: true,
            skillIndex: index,
            isFlash: false,
            aimType: skill.aim,
            dir: dir,
            magnitude: mag,
            range: skill.range,
            radius: skill.radius,
            isCancelling: cancelling
        ))
    }
}

// MARK: - Complete Wild Rift Controls Overlay

struct WildRiftControlsView: View {
    @ObservedObject var engine: BattleEngine
    @Binding var autoAttackOn: Bool

    @State private var showingCancelZone = false
    @State private var cancelHighlighted = false
    @State private var attackHeldVisual = false

    private var hud: BattleHudSnapshot { engine.hud }

    var body: some View {
        ZStack {
            // BOTTOM-LEFT: Floating Analog Movement Joystick
            VStack {
                Spacer()
                HStack {
                    FloatingJoystickView { vec in
                        engine.joystickVector = vec
                    }
                    .padding(.leading, 8)
                    .padding(.bottom, 4)
                    Spacer()
                }
            }

            // BOTTOM-RIGHT: Wild Rift Curved Skill Wheel + Basic Attack + Summoner Spells
            VStack {
                Spacer()
                HStack {
                    Spacer()
                    ZStack {
                        // Floating Cancel Skill "X" indicator (appears while dragging any skill!)
                        if showingCancelZone {
                            VStack(spacing: 2) {
                                Image(systemName: "xmark.circle.fill")
                                    .font(.system(size: 32))
                                Text("HỦY")
                                    .font(.system(size: 9, weight: .black))
                            }
                            .foregroundColor(cancelHighlighted ? .white : Color(hex: "#ff7272"))
                            .padding(10)
                            .background(
                                Circle()
                                    .fill(cancelHighlighted ? Color.red.opacity(0.9) : Color.black.opacity(0.65))
                                    .overlay(Circle().stroke(Color.red, lineWidth: 2))
                            )
                            .scaleEffect(cancelHighlighted ? 1.2 : 1.0)
                            .offset(x: 56, y: -158)
                            .animation(.easeOut(duration: 0.12), value: cancelHighlighted)
                            .allowsHitTesting(false)
                        }

                        // Curved Arc Skill Buttons: Q, W, E, R
                        if hud.skills.count == 4 {
                            let offsets: [CGPoint] = [
                                CGPoint(x: -102, y: 12),   // Q
                                CGPoint(x: -90, y: -62),   // W
                                CGPoint(x: -30, y: -112),  // E
                                CGPoint(x: 42, y: -116),   // R (Ultimate Crown)
                            ]
                            ForEach(0..<4, id: \.self) { idx in
                                let sk = hud.skills[idx]
                                WildRiftSkillButton(
                                    skill: sk,
                                    index: idx,
                                    cdRemaining: idx < hud.cds.count ? hud.cds[idx] : 0,
                                    maxCd: idx < hud.maxCds.count ? hud.maxCds[idx] : sk.cd,
                                    hasEnoughQi: hud.qi >= sk.qi,
                                    isUlt: idx == 3,
                                    size: idx == 3 ? 64 : 56,
                                    onAimUpdate: { state in
                                        engine.aimPreview = state
                                        showingCancelZone = state.active
                                    },
                                    onCast: { dir, mag in
                                        engine.triggerSkill(index: idx, aimDir: dir, aimMagnitude: mag)
                                    },
                                    onCancelChanged: { isC in
                                        cancelHighlighted = isC
                                    }
                                )
                                .offset(x: offsets[idx].x, y: offsets[idx].y)
                            }
                        }

                        // Summoner / Martial Utility Mini-Buttons: Flash, Heal, Parry
                        utilityButton(icon: "⚡", label: "Biến", cd: hud.flashCd, tint: "#ffe680") {
                            engine.triggerFlash(aimDir: nil)
                        }
                        .offset(x: -168, y: 46)

                        utilityButton(icon: "💚", label: "Hồi", cd: hud.healCd, tint: "#62f5a8") {
                            engine.triggerHeal()
                        }
                        .offset(x: -164, y: -6)

                        utilityButton(icon: "🛡", label: "Đỡ", cd: hud.parryCd, tint: "#98f5ff") {
                            engine.triggerParry()
                        }
                        .offset(x: -146, y: -56)

                        // Auto-Attack Toggle Pill
                        Button {
                            autoAttackOn.toggle()
                            engine.save.autoAttackOn = autoAttackOn
                            engine.save.persist()
                            HapticEngine.shared.tap()
                        } label: {
                            Text(autoAttackOn ? "Tự đánh: BẬT" : "Tự đánh: TẮT")
                                .font(.system(size: 9.5, weight: .bold))
                                .foregroundColor(autoAttackOn ? Color(hex: "#8ef4ff") : Color.white.opacity(0.6))
                                .padding(.horizontal, 8)
                                .padding(.vertical, 4)
                                .background(Capsule().fill(Color.black.opacity(0.62)).overlay(Capsule().stroke(Color.white.opacity(0.22), lineWidth: 1)))
                        }
                        .offset(x: -102, y: 66)

                        // BIG GOLDEN BASIC ATTACK BUTTON (Bottom-Right Corner Anchor)
                        ZStack {
                            Circle()
                                .fill(
                                    RadialGradient(
                                        colors: [Color(hex: "#ffe49e", opacity: 0.45), Color(hex: "#4a2a0a", opacity: 0.92)],
                                        center: .center, startRadius: 6, endRadius: 44
                                    )
                                )
                                .overlay(
                                    Circle()
                                        .stroke(Color(hex: "#ffe182"), lineWidth: attackHeldVisual ? 3.5 : 2.2)
                                )
                                .shadow(color: Color(hex: "#ffb838", opacity: attackHeldVisual ? 0.8 : 0.35), radius: 10)

                            VStack(spacing: 1) {
                                Text("⚔️")
                                    .font(.system(size: 30))
                                Text("ĐÁNH")
                                    .font(.system(size: 10, weight: .black))
                                    .foregroundColor(Color(hex: "#fff4d0"))
                            }

                            MultiTouchPad(
                                onBegan: { _ in
                                    attackHeldVisual = true
                                    engine.attackButtonHeld = true
                                    engine.triggerBasicAttack()
                                    HapticEngine.shared.tap()
                                },
                                onMoved: { _ in },
                                onEnded: { _, _ in
                                    attackHeldVisual = false
                                    engine.attackButtonHeld = false
                                }
                            )
                        }
                        .frame(width: 82, height: 82)
                        .scaleEffect(attackHeldVisual ? 0.92 : 1.0)
                        .offset(x: 18, y: 20)
                    }
                    .frame(width: 240, height: 225)
                    .padding(.trailing, 22)
                    .padding(.bottom, 12)
                }
            }
        }
    }

    @ViewBuilder
    private func utilityButton(icon: String, label: String, cd: Double, tint: String, action: @escaping () -> Void) -> some View {
        let ready = cd <= 0.01
        ZStack {
            Circle()
                .fill(Color.black.opacity(0.76))
                .overlay(Circle().stroke(Color(hex: ready ? tint : "#555a66"), lineWidth: 1.6))

            if ready {
                VStack(spacing: 0) {
                    Text(icon).font(.system(size: 16))
                    Text(label).font(.system(size: 8, weight: .bold)).foregroundColor(Color(hex: tint))
                }
            } else {
                Text("\(Int(ceil(cd)))")
                    .font(.system(size: 13, weight: .black, design: .rounded))
                    .foregroundColor(.white)
            }

            MultiTouchPad(
                onBegan: { _ in if ready { action() } },
                onMoved: { _ in },
                onEnded: { _, _ in }
            )
        }
        .frame(width: 42, height: 42)
    }
}
