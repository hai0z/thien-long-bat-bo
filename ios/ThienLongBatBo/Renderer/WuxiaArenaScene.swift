import SpriteKit
import UIKit

/// 60–120 FPS SpriteKit Arena Renderer for Thiên Long Bát Bộ iOS.
/// Renders Wuxia ink-wash arenas, articulated hero rigs, Wild Rift live aiming reticles, VFX, seals, and floaters.
final class WuxiaArenaScene: SKScene {
    unowned let engine: BattleEngine

    private let cameraNode = SKCameraNode()
    private let floorLayer = SKNode()
    private let decalLayer = SKNode()
    private let aimLayer = SKNode()
    private let unitLayer = SKNode()
    private let projLayer = SKNode()
    private let vfxLayer = SKNode()
    private let floaterLayer = SKNode()
    private let weatherLayer = SKNode()

    private var lastUpdateTime: TimeInterval = 0
    private var weatherDots: [(node: SKShapeNode, vel: CGPoint)] = []
    private var didBuildArena = false

    init(engine: BattleEngine, size: CGSize) {
        self.engine = engine
        super.init(size: size)
        self.scaleMode = .resizeFill
        self.backgroundColor = UIColor(hex: engine.arena.bgHex)
    }

    required init?(coder aDecoder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func didMove(to view: SKView) {
        super.didMove(to: view)
        view.preferredFramesPerSecond = 120
        view.ignoresSiblingOrder = true

        if !didBuildArena {
            didBuildArena = true
            addChild(floorLayer)
            addChild(decalLayer)
            addChild(aimLayer)
            addChild(unitLayer)
            addChild(projLayer)
            addChild(vfxLayer)
            addChild(floaterLayer)
            addChild(weatherLayer)
            addChild(cameraNode)
            self.camera = cameraNode

            floorLayer.zPosition = 0
            decalLayer.zPosition = 10
            aimLayer.zPosition = 20
            unitLayer.zPosition = 30
            projLayer.zPosition = 40
            vfxLayer.zPosition = 50
            floaterLayer.zPosition = 60
            weatherLayer.zPosition = 70

            buildStaticArena()
            buildWeatherParticles()
        }
        updateCameraScale()
    }

    override func didChangeSize(_ oldSize: CGSize) {
        super.didChangeSize(oldSize)
        updateCameraScale()
    }

    private func updateCameraScale() {
        guard size.width > 10 && size.height > 10 else { return }
        // Frame ~1050 world points horizontally on iPhone landscape so combat feels crisp & spacious like Wild Rift
        let targetVisibleWidth: CGFloat = 1080
        let scale = targetVisibleWidth / max(320, size.width)
        cameraNode.setScale(max(0.82, min(1.55, scale)))
    }

    // MARK: - Static Ink-Wash Arena Builder

    private func buildStaticArena() {
        floorLayer.removeAllChildren()
        let ar = engine.arena
        let rect = CGRect(x: 0, y: 0, width: ar.width, height: ar.height)

        let bg = SKShapeNode(rect: rect)
        bg.fillColor = UIColor(hex: ar.tileBHex)
        bg.strokeColor = .clear
        floorLayer.addChild(bg)

        // Subtle stone checkerboard grid
        let step: CGFloat = 92
        let tilePath = CGMutablePath()
        var gx: CGFloat = 0
        while gx <= ar.width {
            tilePath.move(to: CGPoint(x: gx, y: 0))
            tilePath.addLine(to: CGPoint(x: gx, y: ar.height))
            gx += step
        }
        var gy: CGFloat = 0
        while gy <= ar.height {
            tilePath.move(to: CGPoint(x: 0, y: gy))
            tilePath.addLine(to: CGPoint(x: ar.width, y: gy))
            gy += step
        }
        let grid = SKShapeNode(path: tilePath)
        grid.strokeColor = UIColor(hex: ar.rimHex, alpha: 0.11)
        grid.lineWidth = 1.2
        floorLayer.addChild(grid)

        // Center Martial Ring & Giant Hanzi Medallion
        let center = CGPoint(x: ar.width * 0.5, y: ar.height * 0.5)
        let outerRing = SKShapeNode(circleOfRadius: 270)
        outerRing.position = center
        outerRing.fillColor = UIColor(hex: ar.tileAHex, alpha: 0.65)
        outerRing.strokeColor = UIColor(hex: ar.rimHex, alpha: 0.32)
        outerRing.lineWidth = 3.0
        floorLayer.addChild(outerRing)

        let innerRing = SKShapeNode(circleOfRadius: 170)
        innerRing.position = center
        innerRing.fillColor = .clear
        innerRing.strokeColor = UIColor(hex: ar.accentHex, alpha: 0.24)
        innerRing.lineWidth = 2.0
        floorLayer.addChild(innerRing)

        let emblem = SKLabelNode(text: ar.emblem)
        emblem.fontName = "Songti SC"
        emblem.fontSize = 110
        emblem.fontColor = UIColor(hex: ar.rimHex, alpha: 0.14)
        emblem.verticalAlignmentMode = .center
        emblem.horizontalAlignmentMode = .center
        emblem.position = center
        floorLayer.addChild(emblem)

        // Glowing arena border
        let border = SKShapeNode(rect: CGRect(x: 56, y: 56, width: ar.width - 112, height: ar.height - 112), cornerRadius: 28)
        border.fillColor = .clear
        border.strokeColor = UIColor(hex: ar.rimHex, alpha: 0.55)
        border.lineWidth = 5.0
        border.glowWidth = 6.0
        floorLayer.addChild(border)
    }

    private func buildWeatherParticles() {
        weatherLayer.removeAllChildren()
        weatherDots.removeAll()
        let ar = engine.arena
        let color: UIColor = {
            switch ar.weather {
            case .leaves: return UIColor(hex: "#f2a449", alpha: 0.55)
            case .petals: return UIColor(hex: "#ffadc6", alpha: 0.55)
            case .embers: return UIColor(hex: "#ff6e2b", alpha: 0.7)
            case .mist: return UIColor(hex: "#7cf5d0", alpha: 0.35)
            case .lotus: return UIColor(hex: "#c4b5ff", alpha: 0.5)
            case .snow: return UIColor(hex: "#e8f6ff", alpha: 0.65)
            }
        }()

        for _ in 0..<26 {
            let r = CGFloat.random(in: 2.2...4.8)
            let dot = SKShapeNode(circleOfRadius: r)
            dot.fillColor = color
            dot.strokeColor = .clear
            dot.position = CGPoint(x: CGFloat.random(in: 60...(ar.width - 60)), y: CGFloat.random(in: 60...(ar.height - 60)))
            weatherLayer.addChild(dot)
            let vx = CGFloat.random(in: -38 ... -12)
            let vy: CGFloat = ar.weather == .embers ? CGFloat.random(in: 24...55) : CGFloat.random(in: -44 ... -16)
            weatherDots.append((dot, CGPoint(x: vx, y: vy)))
        }
    }

    // MARK: - Main Frame Loop

    override func update(_ currentTime: TimeInterval) {
        let dt: Double
        if lastUpdateTime == 0 {
            dt = 1.0 / 60.0
        } else {
            dt = min(0.05, max(0.001, currentTime - lastUpdateTime))
        }
        lastUpdateTime = currentTime

        engine.update(dt: dt)
        stepWeather(dt: dt)
        updateCamera()
        renderFrame()
    }

    private func stepWeather(dt: Double) {
        let w = engine.arena.width, h = engine.arena.height
        for item in weatherDots {
            item.node.position.x += item.vel.x * CGFloat(dt)
            item.node.position.y += item.vel.y * CGFloat(dt)
            if item.node.position.x < 40 { item.node.position.x = w - 40 }
            if item.node.position.y < 40 { item.node.position.y = h - 40 }
            if item.node.position.y > h - 40 { item.node.position.y = 40 }
        }
    }

    private func updateCamera() {
        var target = engine.player.pos
        if let foe = engine.findNearestVisibleEnemy(from: engine.player.pos, team: .player) {
            // Soft MOBA lead toward enemy
            target.x = engine.player.pos.x * 0.78 + foe.pos.x * 0.22
            target.y = engine.player.pos.y * 0.78 + foe.pos.y * 0.22
        }
        let halfW = (size.width * cameraNode.xScale) * 0.5
        let halfH = (size.height * cameraNode.yScale) * 0.5
        let minX = min(engine.arena.width * 0.5, max(0, halfW - 40))
        let maxX = max(engine.arena.width * 0.5, engine.arena.width - halfW + 40)
        let minY = min(engine.arena.height * 0.5, max(0, halfH - 40))
        let maxY = max(engine.arena.height * 0.5, engine.arena.height - halfH + 40)

        let clamped = CGPoint(x: max(minX, min(maxX, target.x)), y: max(minY, min(maxY, target.y)))
        let smoothX = cameraNode.position.x == 0 ? clamped.x : cameraNode.position.x + (clamped.x - cameraNode.position.x) * 0.14
        let smoothY = cameraNode.position.y == 0 ? clamped.y : cameraNode.position.y + (clamped.y - cameraNode.position.y) * 0.14

        let shakeX = engine.screenShake > 0 ? CGFloat.random(in: -engine.screenShake...engine.screenShake) : 0
        let shakeY = engine.screenShake > 0 ? CGFloat.random(in: -engine.screenShake...engine.screenShake) : 0
        cameraNode.position = CGPoint(x: smoothX + shakeX, y: smoothY + shakeY)
    }

    // MARK: - Dynamic Layer Rendering

    private func renderFrame() {
        decalLayer.removeAllChildren()
        aimLayer.removeAllChildren()
        unitLayer.removeAllChildren()
        projLayer.removeAllChildren()
        vfxLayer.removeAllChildren()
        floaterLayer.removeAllChildren()

        renderDecals()
        renderWildRiftAimReticle()
        renderUnits()
        renderProjectiles()
        renderVisualEffects()
        renderFloaters()
    }

    private func renderDecals() {
        for d in engine.decals {
            let fade = min(1.0, max(0.15, (d.dur - d.t) / 0.6))
            let ring = SKShapeNode(circleOfRadius: d.radius)
            ring.position = d.pos
            ring.fillColor = UIColor(hex: d.colorHex, alpha: 0.22 * CGFloat(fade))
            ring.strokeColor = UIColor(hex: d.colorHex, alpha: 0.72 * CGFloat(fade))
            ring.lineWidth = 3.0
            ring.glowWidth = 4.0
            decalLayer.addChild(ring)

            if d.kind == "blackhole" {
                let core = SKShapeNode(circleOfRadius: d.radius * 0.32)
                core.position = d.pos
                core.fillColor = UIColor(hex: "#080f1a", alpha: 0.85)
                core.strokeColor = UIColor(hex: "#8ef4ff", alpha: 0.85)
                core.lineWidth = 2.5
                decalLayer.addChild(core)
            }
        }
    }

    private func renderWildRiftAimReticle() {
        let aim = engine.aimPreview
        guard aim.active, !engine.player.dead else { return }

        let baseColor = aim.isCancelling ? UIColor(hex: "#ff4848") : UIColor(hex: "#78f0ff")
        let p = engine.player.pos
        let len = max(0.001, hypot(aim.dir.dx, aim.dir.dy))
        let nx = aim.dir.dx / len
        let ny = aim.dir.dy / len
        let ang = atan2(ny, nx)

        // Outer range boundary ring
        let outer = SKShapeNode(circleOfRadius: aim.range)
        outer.position = p
        outer.fillColor = baseColor.withAlphaComponent(0.05)
        outer.strokeColor = baseColor.withAlphaComponent(0.45)
        outer.lineWidth = 2.0
        aimLayer.addChild(outer)

        switch aim.aimType {
        case .line, .dash:
            let path = CGMutablePath()
            let endPt = CGPoint(x: p.x + nx * aim.range, y: p.y + ny * aim.range)
            path.move(to: p)
            path.addLine(to: endPt)
            let lane = SKShapeNode(path: path)
            lane.strokeColor = baseColor.withAlphaComponent(0.65)
            lane.lineWidth = aim.isFlash ? 16 : 26
            lane.lineCap = .round
            aimLayer.addChild(lane)

            let tip = SKShapeNode(circleOfRadius: aim.isFlash ? 18 : 14)
            tip.position = endPt
            tip.fillColor = baseColor.withAlphaComponent(0.45)
            tip.strokeColor = baseColor
            tip.lineWidth = 2.5
            aimLayer.addChild(tip)

        case .cone:
            let path = CGMutablePath()
            path.move(to: p)
            path.addArc(center: p, radius: aim.range, startAngle: ang - 0.52, endAngle: ang + 0.52, clockwise: false)
            path.closeSubpath()
            let cone = SKShapeNode(path: path)
            cone.fillColor = baseColor.withAlphaComponent(0.22)
            cone.strokeColor = baseColor.withAlphaComponent(0.85)
            cone.lineWidth = 2.5
            aimLayer.addChild(cone)

        case .aoe:
            let dist = aim.range * max(0.32, min(1.0, aim.magnitude))
            let targetPt = CGPoint(x: p.x + nx * dist, y: p.y + ny * dist)
            let zone = SKShapeNode(circleOfRadius: aim.radius)
            zone.position = targetPt
            zone.fillColor = baseColor.withAlphaComponent(0.22)
            zone.strokeColor = baseColor
            zone.lineWidth = 3.0
            zone.glowWidth = 4.0
            aimLayer.addChild(zone)

        case .selfCast:
            let zone = SKShapeNode(circleOfRadius: max(120, aim.radius))
            zone.position = p
            zone.fillColor = baseColor.withAlphaComponent(0.20)
            zone.strokeColor = baseColor
            zone.lineWidth = 3.0
            aimLayer.addChild(zone)
        }
    }

    private func renderUnits() {
        var all: [UnitState] = [engine.player]
        all.append(contentsOf: engine.enemies)
        // Sort by Y descending so lower-Y heroes render in front (clean 2.5D depth)
        all.sort { $0.pos.y > $1.pos.y }

        for u in all where !u.dead {
            // Render anchors (Yến Phản Nest, Lý Thu Thủy Mirror, Thiên Sơn Orchard)
            if let nest = u.swallowNest, nest.until > engine.time {
                let n = SKShapeNode(circleOfRadius: 24)
                n.position = nest.pos
                n.fillColor = UIColor(hex: "#bd8aff", alpha: 0.25)
                n.strokeColor = UIColor(hex: "#ffdfa4", alpha: 0.85)
                n.lineWidth = 2.5
                unitLayer.addChild(n)
            }
            if let m = u.mirror, m.until > engine.time {
                let n = SKShapeNode(circleOfRadius: 22)
                n.position = m.pos
                n.fillColor = UIColor(hex: "#5dedd7", alpha: 0.28)
                n.strokeColor = UIColor(hex: "#dafffa", alpha: 0.85)
                n.lineWidth = 2.5
                unitLayer.addChild(n)
            }

            // Du Thản Chi Living Venom Tether Chain
            if u.venomTetherTimer > 0, let tid = u.venomTetherTargetUid, let tgt = engine.findUnit(uid: tid), !tgt.dead {
                let path = CGMutablePath()
                path.move(to: u.pos)
                path.addLine(to: tgt.pos)
                let chain = SKShapeNode(path: path)
                chain.strokeColor = UIColor(hex: "#3cf0be", alpha: 0.9)
                chain.lineWidth = 4.5
                chain.glowWidth = 5.0
                unitLayer.addChild(chain)
            }

            drawWuxiaUnit(u)
        }
    }

    private func drawWuxiaUnit(_ u: UnitState) {
        let root = SKNode()
        root.position = u.pos
        if u.stealthTimer > 0 {
            root.alpha = u.team == .player ? 0.44 : 0.08
        }
        let scale: CGFloat = (u.isBoss ? 1.32 : (u.def.isMob ? 0.86 : 1.0)) * (u.giantTimer > 0 ? 1.28 : 1.0)
        let bob: CGFloat = u.moving ? sin(CGFloat(engine.time) * 14) * 3.0 : sin(CGFloat(engine.time) * 3.5) * 1.4
        let bodyY = u.jumpZ + bob

        // Ground shadow
        let shadow = SKShapeNode(ellipseOf: CGSize(width: 44 * scale, height: 18 * scale))
        shadow.fillColor = UIColor.black.withAlphaComponent(0.45)
        shadow.strokeColor = .clear
        shadow.position = CGPoint(x: 0, y: -14 * scale)
        root.addChild(shadow)

        // Team / Hero Ground Aura Ring
        let auraRing = SKShapeNode(ellipseOf: CGSize(width: 56 * scale, height: 24 * scale))
        auraRing.fillColor = .clear
        auraRing.strokeColor = UIColor(hex: u.team == .player ? u.def.col.aura : "#ff5a4a", alpha: 0.72)
        auraRing.lineWidth = u.team == .player ? 2.6 : 2.0
        auraRing.position = CGPoint(x: 0, y: -14 * scale)
        root.addChild(auraRing)

        // Articulated Martial Body Group
        let body = SKNode()
        body.position = CGPoint(x: 0, y: bodyY)
        let dirSign: CGFloat = cos(u.facing) >= 0 ? 1 : -1

        // Outer Martial Robe
        let robePath = CGMutablePath()
        robePath.move(to: CGPoint(x: -16 * scale, y: -12 * scale))
        robePath.addLine(to: CGPoint(x: 16 * scale, y: -12 * scale))
        robePath.addLine(to: CGPoint(x: 12 * scale, y: 18 * scale))
        robePath.addLine(to: CGPoint(x: -12 * scale, y: 18 * scale))
        robePath.closeSubpath()
        let robe = SKShapeNode(path: robePath)
        robe.fillColor = u.hitFlash > 0 ? .white : UIColor(hex: u.def.col.robe)
        robe.strokeColor = UIColor(hex: u.def.col.sash, alpha: 0.9)
        robe.lineWidth = 1.8
        body.addChild(robe)

        // Inner Tunic V-Fold
        let inner = SKShapeNode(rectOf: CGSize(width: 11 * scale, height: 20 * scale), cornerRadius: 4)
        inner.position = CGPoint(x: 0, y: 4 * scale)
        inner.fillColor = UIColor(hex: u.def.col.inner)
        inner.strokeColor = .clear
        body.addChild(inner)

        // Waist Sash
        let sash = SKShapeNode(rectOf: CGSize(width: 24 * scale, height: 5 * scale), cornerRadius: 2)
        sash.position = CGPoint(x: 0, y: -1 * scale)
        sash.fillColor = UIColor(hex: u.def.col.sash)
        sash.strokeColor = .clear
        body.addChild(sash)

        // Head
        let head = SKShapeNode(circleOfRadius: 10.5 * scale)
        head.position = CGPoint(x: 0, y: 26 * scale)
        head.fillColor = UIColor(hex: u.def.col.skin)
        head.strokeColor = UIColor(hex: "#1a1410", alpha: 0.6)
        head.lineWidth = 1.2
        body.addChild(head)

        // Hair / Headgear distinction
        if u.def.col.hair == "crown" {
            let crown = SKShapeNode(rectOf: CGSize(width: 16 * scale, height: 7 * scale), cornerRadius: 2)
            crown.position = CGPoint(x: 0, y: 35 * scale)
            crown.fillColor = UIColor(hex: "#f2c357")
            crown.strokeColor = UIColor(hex: "#a82414")
            body.addChild(crown)
        } else if u.def.col.hair == "iron_mask" {
            let mask = SKShapeNode(circleOfRadius: 10.8 * scale)
            mask.position = CGPoint(x: 0, y: 26 * scale)
            mask.fillColor = UIColor(hex: "#59636e")
            mask.strokeColor = UIColor(hex: "#3cf0be")
            mask.lineWidth = 1.6
            body.addChild(mask)
        } else if u.def.col.hair != "bald" && u.def.col.hair != "bald_white" {
            let hair = SKShapeNode(ellipseOf: CGSize(width: 21 * scale, height: 11 * scale))
            hair.position = CGPoint(x: 0, y: 33 * scale)
            hair.fillColor = UIColor(hex: u.def.col.hair)
            hair.strokeColor = .clear
            body.addChild(hair)
        }

        // Glowing Martial Aura Hand / Weapon Slash Arc
        let palmReach: CGFloat = (u.attackAnim > 0 || u.castPose > 0) ? 26 * scale : 18 * scale
        let weaponOrb = SKShapeNode(circleOfRadius: (u.castPose > 0 ? 8.5 : 5.5) * scale)
        weaponOrb.position = CGPoint(x: dirSign * palmReach, y: 10 * scale)
        weaponOrb.fillColor = UIColor(hex: u.def.col.glow)
        weaponOrb.strokeColor = UIColor(hex: u.def.col.aura)
        weaponOrb.glowWidth = u.castPose > 0 ? 8.0 : 4.0
        body.addChild(weaponOrb)

        // Hero Seal Medallion on chest
        let seal = SKLabelNode(text: u.def.seal)
        seal.fontName = "Songti SC"
        seal.fontSize = 11 * scale
        seal.fontColor = UIColor(hex: u.def.col.glow)
        seal.verticalAlignmentMode = .center
        seal.position = CGPoint(x: 0, y: 6 * scale)
        body.addChild(seal)

        root.addChild(body)

        // Special Active Barriers & Orbitals
        if u.reflectTimer > 0 || u.shield > 0 {
            let isMdb = u.def.id == .moDungBac && u.reflectTimer > 0
            let isMdp = u.def.id == .moDungPhuc && u.reflectTimer > 0
            let barR = (isMdb ? 46 : 38) * scale
            let barrier = SKShapeNode(circleOfRadius: barR)
            barrier.position = CGPoint(x: 0, y: bodyY + 12 * scale)
            barrier.fillColor = UIColor(hex: isMdb ? "#c48eff" : (isMdp ? "#9bbcff" : "#ffe38a"), alpha: u.reflectTimer > 0 ? 0.24 : 0.11)
            barrier.strokeColor = UIColor(hex: isMdb ? "#ffdfa4" : (isMdp ? "#b4d0ff" : "#ffe38a"), alpha: 0.92)
            barrier.lineWidth = u.reflectTimer > 0 ? 3.2 : 1.8
            barrier.glowWidth = u.reflectTimer > 0 ? 7.0 : 2.0
            root.addChild(barrier)

            if isMdb {
                // Orbiting 7 Big Dipper mini-stars around Mộ Dung Bác during Đẩu Chuyển Tinh Di!
                for k in 0..<7 {
                    let a = CGFloat(engine.time) * 3.8 + CGFloat(k) * (.pi * 2 / 7)
                    let star = SKShapeNode(circleOfRadius: 3.6)
                    star.fillColor = UIColor(hex: "#ffe49e")
                    star.strokeColor = .clear
                    star.position = CGPoint(x: cos(a) * (barR + 7), y: bodyY + 12 * scale + sin(a) * (barR + 7))
                    root.addChild(star)
                }
            }
        }

        if u.orbitOrbsTimer > 0 {
            for k in 0..<3 {
                let a = CGFloat(engine.time) * 5.2 + CGFloat(k) * (.pi * 2 / 3)
                let orb = SKShapeNode(circleOfRadius: 9)
                orb.fillColor = k % 2 == 0 ? UIColor(hex: "#64ebbf") : UIColor(hex: "#ffaa48")
                orb.strokeColor = .white
                orb.glowWidth = 5
                orb.position = CGPoint(x: cos(a) * 68, y: 12 + sin(a) * 68)
                root.addChild(orb)
            }
        }

        if u.dharmaFormTimer > 0 {
            for k in 0..<3 {
                let a = CGFloat(engine.time) * 4.6 + CGFloat(k) * (.pi * 2 / 3)
                let wheel = SKShapeNode(circleOfRadius: 14)
                wheel.fillColor = UIColor(hex: "#ff6e2b", alpha: 0.7)
                wheel.strokeColor = UIColor(hex: "#ffd966")
                wheel.lineWidth = 2.5
                wheel.glowWidth = 6
                wheel.position = CGPoint(x: cos(a) * 86, y: 14 + sin(a) * 86)
                root.addChild(wheel)
            }
        }

        if u.freezeTimer > 0 {
            let ice = SKShapeNode(circleOfRadius: 32 * scale)
            ice.position = CGPoint(x: 0, y: bodyY + 12 * scale)
            ice.fillColor = UIColor(hex: "#78ecff", alpha: 0.34)
            ice.strokeColor = UIColor(hex: "#dffbff")
            ice.lineWidth = 2.4
            root.addChild(ice)
        }

        // Overhead Compact HP + Shield Bar
        let barW: CGFloat = u.isBoss ? 86 : 56
        let barH: CGFloat = u.isBoss ? 8 : 6
        let barY = bodyY + 46 * scale
        let bgBar = SKShapeNode(rectOf: CGSize(width: barW, height: barH), cornerRadius: 3)
        bgBar.position = CGPoint(x: 0, y: barY)
        bgBar.fillColor = UIColor.black.withAlphaComponent(0.75)
        bgBar.strokeColor = UIColor.white.withAlphaComponent(0.25)
        bgBar.lineWidth = 1.0
        root.addChild(bgBar)

        let hpRatio = max(0, min(1, u.hp / max(1, u.maxHp)))
        let fillW = max(1, (barW - 2) * hpRatio)
        let hpBar = SKShapeNode(rect: CGRect(x: -barW * 0.5 + 1, y: barY - barH * 0.5 + 1, width: fillW, height: barH - 2), cornerRadius: 2)
        hpBar.fillColor = u.team == .player ? UIColor(hex: "#4cf2a1") : UIColor(hex: "#ff5648")
        hpBar.strokeColor = .clear
        root.addChild(hpBar)

        if u.shield > 0 {
            let shRatio = max(0, min(1, u.shield / max(1, u.maxHp)))
            let shBar = SKShapeNode(rect: CGRect(x: -barW * 0.5 + 1, y: barY + barH * 0.5 - 2, width: (barW - 2) * shRatio, height: 3), cornerRadius: 1)
            shBar.fillColor = UIColor(hex: "#ffe899")
            shBar.strokeColor = .clear
            root.addChild(shBar)
        }

        // Status Tag Badge
        var badge: String?
        var badgeHex = "#ffe49e"
        if u.def.id == .moDungBac && u.reflectTimer > 0 {
            badge = "🪞 ĐẨU CHUYỂN TINH DI"
            badgeHex = "#ffe49e"
        } else if u.def.id == .moDungPhuc && u.reflectTimer > 0 {
            badge = "🪞 ĐẨU CHUYỂN"
            badgeHex = "#b8d4ff"
        } else if u.stunTimer > 0 {
            badge = "⚡ CHOÁNG"
            badgeHex = "#ffe268"
        } else if u.freezeTimer > 0 {
            badge = "❄ ĐÓNG BĂNG"
            badgeHex = "#8ef4ff"
        } else if let sw = u.swallow, sw.until > engine.time {
            badge = "Yến Ấn ×\(sw.count)"
            badgeHex = "#d6adff"
        }
        if let txt = badge {
            let lbl = SKLabelNode(text: txt)
            lbl.fontName = "Helvetica-Bold"
            lbl.fontSize = 11
            lbl.fontColor = UIColor(hex: badgeHex)
            lbl.position = CGPoint(x: 0, y: barY + 10)
            root.addChild(lbl)
        }

        unitLayer.addChild(root)
    }

    private func renderProjectiles() {
        for p in engine.projectiles {
            let col = UIColor(hex: p.colorHex)
            let ang = atan2(p.vel.y, p.vel.x)
            let node = SKNode()
            node.position = p.pos
            node.zRotation = ang

            let core = SKShapeNode(ellipseOf: CGSize(width: p.radius * 2.5, height: p.radius * 1.45))
            core.fillColor = col
            core.strokeColor = p.reflected ? UIColor(hex: "#ffe49e") : .white
            core.lineWidth = p.isUlt || p.reflected ? 2.6 : 1.4
            core.glowWidth = p.isUlt || p.reflected ? 7.0 : 3.5
            node.addChild(core)

            projLayer.addChild(node)
        }
    }

    private func renderVisualEffects() {
        for ef in engine.effects {
            let progress = CGFloat(min(1, ef.t / max(0.01, ef.dur)))
            let alpha = max(0, 1.0 - progress)
            let col = UIColor(hex: ef.colorHex)

            switch ef.kind {
            case "shockwave":
                let r = max(8, ef.radius * (0.25 + 0.85 * progress))
                let ring = SKShapeNode(circleOfRadius: r)
                ring.position = ef.pos
                ring.fillColor = col.withAlphaComponent(0.14 * alpha)
                ring.strokeColor = col.withAlphaComponent(alpha)
                ring.lineWidth = max(1.5, ef.width * alpha)
                ring.glowWidth = 5.0 * alpha
                vfxLayer.addChild(ring)

            case "ring":
                let ring = SKShapeNode(circleOfRadius: ef.radius)
                ring.position = ef.pos
                ring.fillColor = col.withAlphaComponent(0.10 * alpha)
                ring.strokeColor = col.withAlphaComponent(0.85 * alpha)
                ring.lineWidth = ef.width * 0.5
                vfxLayer.addChild(ring)

            case "mdb_r":
                // PRO MAX Twin Counter-Rotating Cosmic Mirror Rings + 7 Orbiting Big Dipper Stars!
                let outer = SKShapeNode(circleOfRadius: ef.radius)
                outer.position = ef.pos
                outer.fillColor = UIColor(hex: "#3a1b66", alpha: 0.24 * alpha)
                outer.strokeColor = UIColor(hex: "#d2a6ff", alpha: 0.92 * alpha)
                outer.lineWidth = 4.0
                outer.glowWidth = 9.0
                vfxLayer.addChild(outer)

                let inner = SKShapeNode(circleOfRadius: ef.radius * 0.68)
                inner.position = ef.pos
                inner.fillColor = .clear
                inner.strokeColor = UIColor(hex: "#ffe49e", alpha: 0.88 * alpha)
                inner.lineWidth = 2.6
                vfxLayer.addChild(inner)

                let dipperPath = CGMutablePath()
                for k in 0..<7 {
                    let a = CGFloat(ef.t) * 2.8 + CGFloat(k) * (.pi * 2 / 7)
                    let pt = CGPoint(x: ef.pos.x + cos(a) * ef.radius * 0.88, y: ef.pos.y + sin(a) * ef.radius * 0.88)
                    if k == 0 { dipperPath.move(to: pt) } else { dipperPath.addLine(to: pt) }
                    let star = SKShapeNode(circleOfRadius: 5.5)
                    star.position = pt
                    star.fillColor = UIColor(hex: "#ffe49e", alpha: alpha)
                    star.strokeColor = .white
                    star.glowWidth = 6
                    vfxLayer.addChild(star)
                }
                dipperPath.closeSubpath()
                let lines = SKShapeNode(path: dipperPath)
                lines.strokeColor = UIColor(hex: "#ffe49e", alpha: 0.55 * alpha)
                lines.lineWidth = 1.8
                vfxLayer.addChild(lines)

            case "star_thread", "constellation_slash", "beam":
                let path = CGMutablePath()
                path.move(to: ef.pos)
                path.addLine(to: ef.endPos)
                let line = SKShapeNode(path: path)
                line.strokeColor = col.withAlphaComponent(alpha)
                line.lineWidth = max(2, ef.width * alpha)
                line.lineCap = .round
                line.glowWidth = ef.kind == "beam" ? 12.0 : 5.0
                vfxLayer.addChild(line)

            case "slash":
                let path = CGMutablePath()
                path.addArc(center: ef.pos, radius: ef.radius * 0.55, startAngle: ef.angle - 0.8, endAngle: ef.angle + 0.8, clockwise: false)
                let arc = SKShapeNode(path: path)
                arc.strokeColor = col.withAlphaComponent(alpha)
                arc.lineWidth = ef.width * alpha
                arc.lineCap = .round
                arc.glowWidth = 5.0
                vfxLayer.addChild(arc)

            case "seal_stamp", "buddha_palm":
                let ring = SKShapeNode(circleOfRadius: ef.radius * (0.9 + 0.12 * progress))
                ring.position = ef.pos
                ring.fillColor = col.withAlphaComponent(0.16 * alpha)
                ring.strokeColor = col.withAlphaComponent(0.9 * alpha)
                ring.lineWidth = 3.2
                ring.glowWidth = 8.0
                vfxLayer.addChild(ring)

                let lbl = SKLabelNode(text: ef.text)
                lbl.fontName = "Songti SC"
                lbl.fontSize = ef.kind == "buddha_palm" ? 42 : 34
                lbl.fontColor = col.withAlphaComponent(alpha)
                lbl.verticalAlignmentMode = .center
                lbl.position = ef.pos
                vfxLayer.addChild(lbl)

            default:
                break
            }
        }
    }

    private func renderFloaters() {
        for f in engine.floaters {
            let progress = CGFloat(min(1, f.t / max(0.01, f.dur)))
            let lbl = SKLabelNode(text: f.text)
            lbl.fontName = f.crit ? "Helvetica-Bold" : "Helvetica"
            lbl.fontSize = f.fontSize
            lbl.fontColor = UIColor(hex: f.colorHex, alpha: max(0, 1.0 - progress * progress))
            lbl.position = f.pos
            floaterLayer.addChild(lbl)
        }
    }
}
