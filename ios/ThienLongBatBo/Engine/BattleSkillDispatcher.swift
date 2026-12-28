import Foundation
import CoreGraphics

/// Complete skill execution engine for all 10 Playable Champions (40 unique arts) + Boss signature patterns.
enum BattleSkillDispatcher {

    @discardableResult
    static func castSkill(engine: BattleEngine, caster: UnitState, skillIndex: Int, aimPoint: CGPoint) -> Bool {
        guard !caster.dead, skillIndex >= 0, skillIndex < caster.def.skills.count else { return false }
        let sk = caster.def.skills[skillIndex]

        // CC Cleanse rules: gallery [W] & Du Thản Chi [E] & Tiêu Viễn Sơn [W] can break CC!
        let canBreakCC = (skillIndex == 1 && [.moDungBac, .tieuVienSon, .thienSonDongLao, .lyThuThuy].contains(caster.def.id))
            || (skillIndex == 2 && caster.def.id == .duThanChi)
            || (skillIndex == 3 && caster.def.id == .duThanChi)

        let wasCCed = caster.stunTimer > 0 || caster.freezeTimer > 0 || caster.pullActive
        if wasCCed && !canBreakCC { return false }
        if caster.cds[skillIndex] > 0 { return false }
        if caster.qi < sk.qi { return false }

        // Spend Qi & set cooldown
        caster.qi = max(0, caster.qi - sk.qi)
        let cdScale: Double = (caster.team == .player && !caster.isDuel) ? engine.save.cdMult : 1.0
        var finalCd = sk.cd * cdScale
        if wasCCed && canBreakCC {
            caster.stunTimer = 0
            caster.freezeTimer = 0
            caster.pullActive = false
            if caster.isDuel && skillIndex == 1 { finalCd += 1.2 }
        }

        // Tiêu Phong 3-stage Q window handling
        if sk.kind == "tp_q" {
            let stage = caster.tpQStage
            caster.tpQStage = (stage + 1) % 3
            caster.tpQWindow = caster.tpQStage == 0 ? 0 : 3.6
            caster.cds[skillIndex] = caster.tpQStage == 0 ? finalCd : 0.42
        } else {
            caster.cds[skillIndex] = finalCd
        }

        // Cưu Ma Trí 72 Tuyệt Kỹ 3rd-cast empower passive
        var cmtEmpower: CGFloat = 1.0
        if caster.def.id == .cuuMaTri {
            caster.shaolinCount += 1
            if caster.shaolinCount >= 3 {
                caster.shaolinCount = 0
                cmtEmpower = 1.30
                for j in 0..<3 where j != skillIndex {
                    caster.cds[j] = max(0, caster.cds[j] - 1.3)
                }
                engine.spawnFloater(pos: CGPoint(x: caster.pos.x, y: caster.pos.y + 46), text: "☸ 72 TUYỆT KỸ +30%!", colorHex: "#ffd966", size: 16, crit: true)
            }
        }

        // Đoàn Dự passive: casting empowers next basic attack
        if caster.def.id == .doanDu && skillIndex != 1 {
            caster.empNextAA = true
        }

        let origin = caster.pos
        let aimAngle = engine.angle(from: origin, to: aimPoint)
        caster.facing = aimAngle
        caster.castPose = 0.32
        caster.castSkillKey = sk.key

        let foes = engine.enemiesOf(caster.team)
        let color = caster.def.col.aura
        let volleyId = "\(sk.kind)_\(caster.uid)_\(Int(engine.time * 100))"

        if let q = sk.quote, caster.team == .player {
            engine.announce(sk.name.uppercased(), sub: q, duration: 2.0)
        }

        switch sk.kind {
        // ============================================================
        // 1. TIÊU PHONG (Giáng Long Thập Bát Chưởng)
        // ============================================================
        case "tp_q":
            let stage = (caster.tpQStage + 2) % 3 // 0, 1, 2
            WuxiaAudioEngine.shared.play("dragon")
            if stage == 0 {
                let dashEnd = offset(origin, angle: aimAngle, dist: 145)
                engine.dashUnit(caster, to: dashEnd, dur: 0.16)
                let p = ProjectileEntity(kind: "dragon_wave", team: caster.team, ownerUid: caster.uid, pos: origin, vel: velVec(aimAngle, 720), radius: 24, dmg: caster.atk * 1.45, colorHex: "#ffb838", life: 0.65, pierce: true)
                p.applyDragon = true
                engine.projectiles.append(p)
            } else if stage == 1 {
                for off in [-0.16, 0.16] as [CGFloat] {
                    let p = ProjectileEntity(kind: "dragon_wave", team: caster.team, ownerUid: caster.uid, pos: origin, vel: velVec(aimAngle + off, 740), radius: 22, dmg: caster.atk * 1.18, colorHex: "#ffd25a", life: 0.68, pierce: true)
                    p.applyDragon = true
                    p.volleyId = volleyId
                    engine.projectiles.append(p)
                }
            } else {
                let p = ProjectileEntity(kind: "dragon_ult", team: caster.team, ownerUid: caster.uid, pos: origin, vel: velVec(aimAngle, 780), radius: 34, dmg: caster.atk * 2.05, colorHex: "#ffe166", life: 0.72, pierce: true)
                p.applyDragon = true
                p.stunDur = 0.5
                p.knockbackDist = 90
                engine.projectiles.append(p)
                engine.spawnEffect(kind: "seal_stamp", pos: offset(origin, angle: aimAngle, dist: 120), radius: 95, colorHex: "#ffd866", text: "亢龍", dur: 0.55)
            }

        case "tp_w":
            WuxiaAudioEngine.shared.play("bell")
            engine.grantShield(caster, amount: 240, dur: 2.8)
            engine.spawnEffect(kind: "shockwave", pos: origin, radius: 200, width: 12, colorHex: "#ffb838", dur: 0.36)
            for f in foes where !f.dead && engine.distance(origin, f.pos) <= sk.range + f.radius {
                let aToFoe = engine.angle(from: origin, to: f.pos)
                if angleDiff(aToFoe, aimAngle) <= 0.85 {
                    let pullTo = offset(origin, angle: aimAngle, dist: 72)
                    engine.pullUnit(f, to: pullTo, dur: 0.16)
                    _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.48, applyDragon: true, stun: 0.7, colorHex: "#ffcf58")
                    // Detonate Dragon Crater if near [E]
                    if let craterIdx = engine.decals.firstIndex(where: { $0.kind == "dragon_crater" && $0.ownerUid == caster.uid && engine.distance($0.pos, f.pos) <= $0.radius + 90 }) {
                        let crater = engine.decals.remove(at: craterIdx)
                        _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.25, applyDragon: true, colorHex: "#ff7426")
                        caster.hp = min(caster.maxHp, caster.hp + caster.maxHp * 0.032)
                        caster.cds[1] = max(0, caster.cds[1] - 1.6)
                        engine.spawnEffect(kind: "shockwave", pos: crater.pos, radius: 195, width: 18, colorHex: "#ff8c28", dur: 0.42)
                        engine.spawnFloater(pos: CGPoint(x: crater.pos.x, y: crater.pos.y + 48), text: "💥 NỔ LONG MẠCH!", colorHex: "#ffe166", size: 18, crit: true)
                    }
                }
            }

        case "tp_e":
            WuxiaAudioEngine.shared.play("dragon")
            let dest = engine.clampToArena(aimPoint)
            engine.dashUnit(caster, to: dest, dur: 0.28, invuln: 0.30, jumpPeak: 85)
            engine.schedule(after: 0.27) {
                WuxiaAudioEngine.shared.play("crit")
                engine.screenShake = max(engine.screenShake, 10)
                engine.spawnEffect(kind: "shockwave", pos: dest, radius: sk.radius, width: 18, colorHex: "#ff9e36", dur: 0.45)
                engine.decals.append(HazardDecal(kind: "dragon_crater", team: caster.team, ownerUid: caster.uid, pos: dest, radius: sk.radius * 0.88, colorHex: "#ff7c24", dmgPerTick: caster.atk * 0.34, tickInterval: 0.55, dur: 4.5))
                for f in foes where !f.dead && engine.distance(dest, f.pos) <= sk.radius + f.radius {
                    _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.82, applyDragon: true, stun: 0.65, colorHex: "#ffb838")
                }
            }

        case "tp_r":
            WuxiaAudioEngine.shared.play("ult")
            WuxiaAudioEngine.shared.play("dragon")
            caster.unstoppableTimer = max(caster.unstoppableTimer, 0.8)
            caster.dragonRageTimer = 4.0
            engine.grantShield(caster, amount: 220, dur: 3.5)
            engine.screenShake = max(engine.screenShake, 14)
            engine.spawnEffect(kind: "seal_stamp", pos: offset(origin, angle: aimAngle, dist: 140), radius: 130, colorHex: "#ffe178", text: "降龍十八掌", dur: 1.1)
            for k in -2...2 {
                let a = aimAngle + CGFloat(k) * 0.17
                let p = ProjectileEntity(kind: "dragon_ult", team: caster.team, ownerUid: caster.uid, pos: origin, vel: velVec(a, 760), radius: 26, dmg: caster.atk * 1.38, colorHex: "#ffbe38", life: 0.92, pierce: true)
                p.isUlt = true
                p.applyDragon = true
                p.volleyId = volleyId
                engine.projectiles.append(p)
            }
            engine.schedule(after: 0.28) {
                let grand = ProjectileEntity(kind: "dragon_ult", team: caster.team, ownerUid: caster.uid, pos: caster.pos, vel: velVec(aimAngle, 840), radius: 44, dmg: caster.atk * 2.25, colorHex: "#ffe875", life: 0.95, pierce: true)
                grand.isUlt = true
                grand.applyDragon = true
                grand.stunDur = 0.55
                grand.volleyId = volleyId
                engine.projectiles.append(grand)
            }

        // ============================================================
        // 2. ĐOÀN DỰ (Lục Mạch Thần Kiếm & Lăng Ba Tàng Hình)
        // ============================================================
        case "dd_q":
            WuxiaAudioEngine.shared.play("sword")
            let form = caster.ddQForm
            caster.ddQForm = (form + 1) % 3
            let beamColors = ["#ff6868", "#5cd8ff", "#c48aff"]
            let col = beamColors[form]
            if form == 0 {
                let p = ProjectileEntity(kind: "sword_wave", team: caster.team, ownerUid: caster.uid, pos: origin, vel: velVec(aimAngle, 860), radius: 18, dmg: caster.atk * 1.65, colorHex: col, life: 0.72, pierce: true)
                p.knockbackDist = 72
                engine.projectiles.append(p)
            } else if form == 1 {
                for off in [-0.14, 0, 0.14] as [CGFloat] {
                    let p = ProjectileEntity(kind: "sword_wave", team: caster.team, ownerUid: caster.uid, pos: origin, vel: velVec(aimAngle + off, 840), radius: 13, dmg: caster.atk * 1.05, colorHex: col, life: 0.72)
                    p.volleyId = volleyId
                    engine.projectiles.append(p)
                }
            } else {
                for off in [-0.12, 0.12] as [CGFloat] {
                    let p = ProjectileEntity(kind: "sword_wave", team: caster.team, ownerUid: caster.uid, pos: offset(origin, angle: aimAngle + (off > 0 ? 1.5 : -1.5), dist: 20), vel: velVec(aimAngle - off * 0.4, 860), radius: 15, dmg: caster.atk * 1.25, colorHex: col, life: 0.74)
                    p.volleyId = volleyId
                    engine.projectiles.append(p)
                }
            }
            // Refraction through [E] Bắc Minh Black Hole!
            for d in engine.decals where d.kind == "blackhole" && d.ownerUid == caster.uid {
                let segDist = engine.pointToSegmentDistance(p: d.pos, a: origin, b: offset(origin, angle: aimAngle, dist: sk.range))
                if segDist <= d.radius + 35 {
                    for off in [-0.35, 0, 0.35] as [CGFloat] {
                        let ref = ProjectileEntity(kind: "sword_wave", team: caster.team, ownerUid: caster.uid, pos: d.pos, vel: velVec(aimAngle + off, 820), radius: 13, dmg: caster.atk * 0.85, colorHex: "#8ef4ff", life: 0.65)
                        ref.volleyId = volleyId
                        engine.projectiles.append(ref)
                    }
                    engine.spawnFloater(pos: CGPoint(x: d.pos.x, y: d.pos.y + 42), text: "✨ KHÚC XẠ LỤC MẠCH!", colorHex: "#8ef4ff", size: 15, crit: true)
                    break
                }
            }

        case "dd_w":
            WuxiaAudioEngine.shared.play("dash")
            let dest = offset(origin, angle: aimAngle, dist: sk.range)
            engine.dashUnit(caster, to: dest, dur: 0.18, invuln: 0.28)
            caster.perfectDodgeTimer = 0.28
            caster.stealthTimer = 2.0
            caster.stealthAmbushReady = true
            caster.speedBoostTimer = max(caster.speedBoostTimer, 2.0)
            engine.grantShield(caster, amount: 200, dur: 2.5)
            engine.spawnEffect(kind: "ring", pos: origin, radius: 66, width: 8, colorHex: "#5cd8ff", dur: 1.4)
            engine.spawnFloater(pos: CGPoint(x: origin.x, y: origin.y + 40), text: "☯ LĂNG BA ẨN THÂN!", colorHex: "#8af4ff", size: 16, crit: true)
            // Decoy fires a sword bolt at nearest foe
            if let near = engine.findNearestVisibleEnemy(from: origin, team: caster.team) {
                let da = engine.angle(from: origin, to: near.pos)
                let p = ProjectileEntity(kind: "sword_wave", team: caster.team, ownerUid: caster.uid, pos: origin, vel: velVec(da, 760), radius: 14, dmg: caster.atk * 0.95, colorHex: "#8ef4ff", life: 0.8)
                p.homingUid = near.uid
                engine.projectiles.append(p)
            }

        case "dd_e":
            WuxiaAudioEngine.shared.play("bell")
            let center = engine.clampToArena(aimPoint)
            let hole = HazardDecal(kind: "blackhole", team: caster.team, ownerUid: caster.uid, pos: center, radius: sk.radius, colorHex: "#5cd8ff", dmgPerTick: caster.atk * 0.42, tickInterval: 0.46, dur: 2.8)
            hole.pullStrength = 16
            hole.slowDur = 0.9
            hole.grantsStealthToOwner = true
            engine.decals.append(hole)
            engine.spawnEffect(kind: "shockwave", pos: center, radius: sk.radius, width: 12, colorHex: "#5cd8ff", dur: 0.45)

        case "dd_r":
            WuxiaAudioEngine.shared.play("ult")
            let targetCenter = engine.clampToArena(aimPoint)
            caster.stealthTimer = 2.2
            caster.stealthAmbushReady = true
            engine.grantShield(caster, amount: 110, dur: 2.4)
            engine.dashUnit(caster, to: offset(origin, angle: aimAngle + .pi, dist: 140), dur: 0.16, invuln: 0.25)
            engine.spawnEffect(kind: "seal_stamp", pos: targetCenter, radius: sk.radius, colorHex: "#8ef4ff", text: "六脈神劍", dur: 1.2)
            let rainColors = ["#ff6868", "#ffe268", "#5cd8ff", "#64f5b8", "#c48aff", "#ffffff"]
            for wave in 0..<6 {
                engine.schedule(after: 0.10 + Double(wave) * 0.12) {
                    WuxiaAudioEngine.shared.play("sword")
                    let c = rainColors[wave % rainColors.count]
                    engine.spawnEffect(kind: "shockwave", pos: targetCenter, radius: sk.radius * 0.92, width: 8, colorHex: c, dur: 0.25)
                    for f in foes where !f.dead && engine.distance(targetCenter, f.pos) <= sk.radius + f.radius {
                        _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 0.56, volleyId: volleyId, colorHex: c)
                    }
                }
            }
            engine.schedule(after: 0.88) {
                WuxiaAudioEngine.shared.play("crit")
                engine.spawnEffect(kind: "shockwave", pos: targetCenter, radius: sk.radius * 1.1, width: 18, colorHex: "#ffffff", dur: 0.42)
                for f in foes where !f.dead && engine.distance(targetCenter, f.pos) <= sk.radius + f.radius {
                    engine.pullUnit(f, to: targetCenter, dur: 0.14)
                    _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.78, stun: 0.55, colorHex: "#baf2ff")
                }
            }

        // ============================================================
        // 3. HƯ TRÚC (Sinh Tử Phù & Thiên Sơn Lục Dương Chưởng)
        // ============================================================
        case "ht_q":
            WuxiaAudioEngine.shared.play("ice")
            for off in [-0.18, 0, 0.18] as [CGFloat] {
                let p = ProjectileEntity(kind: "ice_talisman", team: caster.team, ownerUid: caster.uid, pos: origin, vel: velVec(aimAngle + off, 700), radius: 14, dmg: caster.atk * 0.95, colorHex: "#64ebbf", life: 1.35, pierce: true)
                p.applyIce = true
                p.boomerang = true
                p.boomerangTurnT = 0.52
                p.volleyId = volleyId
                engine.projectiles.append(p)
            }

        case "ht_w":
            WuxiaAudioEngine.shared.play("dash")
            let dest = engine.clampToArena(offset(origin, angle: aimAngle, dist: min(sk.range, engine.distance(origin, aimPoint) + 60)))
            engine.dashUnit(caster, to: dest, dur: 0.18, invuln: 0.28)
            engine.schedule(after: 0.18) {
                engine.spawnEffect(kind: "shockwave", pos: dest, radius: 120, width: 12, colorHex: "#64ebbf", dur: 0.34)
                var hitAny = false
                for f in foes where !f.dead && engine.distance(dest, f.pos) <= 135 + f.radius {
                    hitAny = true
                    _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.68, applyIce: true, freeze: 0.78, colorHex: "#8efce0")
                    f.iceStacks = min(5, f.iceStacks + 1)
                }
                if hitAny {
                    let heal = round(caster.maxHp * (caster.isDuel ? 0.048 : 0.068))
                    caster.hp = min(caster.maxHp, caster.hp + heal)
                    engine.spawnFloater(pos: CGPoint(x: caster.pos.x, y: caster.pos.y + 42), text: "💚 +\(Int(heal)) HP", colorHex: "#64ebbf", size: 16, crit: true)
                }
            }

        case "ht_e":
            WuxiaAudioEngine.shared.play("bell")
            caster.orbitOrbsTimer = 4.0
            caster.orbitHitTick = 0.1
            engine.grantShield(caster, amount: 245, dur: 4.0)
            engine.spawnEffect(kind: "ring", pos: origin, radius: 140, width: 10, colorHex: "#64ebbf", dur: 0.45)

        case "ht_r":
            WuxiaAudioEngine.shared.play("ult")
            let endPt = offset(origin, angle: aimAngle, dist: sk.range)
            engine.screenShake = max(engine.screenShake, 12)
            engine.spawnEffect(kind: "beam", pos: origin, endPos: endPt, width: 58, angle: aimAngle, colorHex: "#64ebbf", dur: 0.65)
            engine.spawnEffect(kind: "seal_stamp", pos: offset(origin, angle: aimAngle, dist: 190), radius: 110, colorHex: "#ffe188", text: "六陽掌", dur: 0.9)
            for f in foes where !f.dead {
                let onBeam = engine.pointToSegmentDistance(p: f.pos, a: origin, b: endPt) <= 64 + f.radius
                if onBeam {
                    let stackBonus = CGFloat(f.iceStacks) * 0.55
                    _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * (2.35 + stackBonus), freeze: 0.85, colorHex: "#b8ffea")
                }
                if f.iceStacks > 0 {
                    let stacks = f.iceStacks
                    f.iceStacks = 0
                    let heal = round(caster.maxHp * 0.025 * CGFloat(stacks) * (caster.isDuel ? 0.72 : 1.0))
                    caster.hp = min(caster.maxHp, caster.hp + heal)
                    if !onBeam {
                        _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 0.55 * CGFloat(stacks), colorHex: "#64ebbf")
                    }
                    engine.spawnFloater(pos: CGPoint(x: f.pos.x, y: f.pos.y + 48), text: "❄ NỔ \(stacks) PHÙ!", colorHex: "#b8ffea", size: 17, crit: true)
                }
            }

        // ============================================================
        // 4. CƯU MA TRÍ (72 Tuyệt Kỹ Thiếu Lâm & Hỏa Diễm Đao)
        // ============================================================
        case "cmt_q":
            WuxiaAudioEngine.shared.play("dragon")
            for side in [-1.0, 1.0] as [CGFloat] {
                let startOff = offset(origin, angle: aimAngle + side * .pi * 0.45, dist: 38)
                let toTarget = engine.angle(from: startOff, to: aimPoint)
                let p = ProjectileEntity(kind: "flame_blade", team: caster.team, ownerUid: caster.uid, pos: startOff, vel: velVec(toTarget, 760), radius: 22, dmg: caster.atk * 1.18 * cmtEmpower, colorHex: "#ff6e2b", life: 0.74, pierce: true)
                p.volleyId = volleyId
                engine.projectiles.append(p)
            }
            engine.decals.append(HazardDecal(kind: "fire_pool", team: caster.team, ownerUid: caster.uid, pos: engine.clampToArena(aimPoint), radius: 75, colorHex: "#ff5c24", dmgPerTick: caster.atk * 0.34, tickInterval: 0.45, dur: 2.4))

        case "cmt_w":
            WuxiaAudioEngine.shared.play("bell")
            engine.grantShield(caster, amount: 180, dur: 2.8)
            let p = ProjectileEntity(kind: "lotus_bolt", team: caster.team, ownerUid: caster.uid, pos: origin, vel: velVec(aimAngle, 920), radius: 18, dmg: caster.atk * 1.62 * cmtEmpower, colorHex: "#ffd966", life: 0.65)
            p.stunDur = 0.85
            p.knockbackDist = 105
            engine.projectiles.append(p)

        case "cmt_e":
            WuxiaAudioEngine.shared.play("bell")
            let center = engine.clampToArena(aimPoint)
            engine.spawnEffect(kind: "buddha_palm", pos: center, radius: sk.radius, colorHex: "#ffd260", text: "如來神掌", dur: 0.9)
            engine.schedule(after: 0.32) {
                WuxiaAudioEngine.shared.play("crit")
                engine.screenShake = max(engine.screenShake, 11)
                engine.spawnEffect(kind: "shockwave", pos: center, radius: sk.radius, width: 18, colorHex: "#ff9b36", dur: 0.42)
                for f in foes where !f.dead && engine.distance(center, f.pos) <= sk.radius + f.radius {
                    _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 2.05 * cmtEmpower, stun: 0.85, colorHex: "#ffd97a")
                }
            }

        case "cmt_r":
            WuxiaAudioEngine.shared.play("ult")
            caster.dharmaFormTimer = 5.5
            caster.dharmaSpinTick = 0.1
            engine.grantShield(caster, amount: 290, dur: 5.5)
            engine.spawnEffect(kind: "seal_stamp", pos: origin, radius: 170, colorHex: "#ffd966", text: "大輪明王", dur: 1.1)
            engine.spawnEffect(kind: "shockwave", pos: origin, radius: sk.radius, width: 18, colorHex: "#ff7033", dur: 0.5)
            for f in foes where !f.dead && engine.distance(origin, f.pos) <= sk.radius + f.radius {
                _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.45 * cmtEmpower, colorHex: "#ff8c38")
            }

        // ============================================================
        // 5. MỘ DUNG PHỤC (Tham Hợp Chỉ, Tàn Ảnh & Đẩu Chuyển [E])
        // ============================================================
        case "mdp_q":
            WuxiaAudioEngine.shared.play("sword")
            let p = ProjectileEntity(kind: "star_lance", team: caster.team, ownerUid: caster.uid, pos: origin, vel: velVec(aimAngle, 960), radius: 15, dmg: caster.atk * 1.56, colorHex: "#9eb8ff", life: 0.7, pierce: true)
            p.applyStar = true
            p.onHitReduceW = 1.05
            engine.projectiles.append(p)

        case "mdp_w":
            WuxiaAudioEngine.shared.play("dash")
            let dest = engine.clampToArena(offset(origin, angle: aimAngle, dist: sk.range))
            engine.dashUnit(caster, to: dest, dur: 0.18, invuln: 0.28)
            engine.grantShield(caster, amount: 135, dur: 2.2)
            engine.spawnEffect(kind: "ring", pos: origin, radius: 50, width: 6, colorHex: "#8ea8ff", dur: 0.45)
            for f in foes where !f.dead && engine.pointToSegmentDistance(p: f.pos, a: origin, b: dest) <= 52 + f.radius {
                _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.25, applyStar: true, colorHex: "#b8d0ff")
                f.slowTimer = max(f.slowTimer, 1.3)
            }
            engine.schedule(after: 0.36) {
                WuxiaAudioEngine.shared.play("sword")
                engine.spawnEffect(kind: "constellation_slash", pos: origin, endPos: caster.pos, width: 18, colorHex: "#d6e6ff", dur: 0.35)
                for f in foes where !f.dead && engine.pointToSegmentDistance(p: f.pos, a: origin, b: caster.pos) <= 52 + f.radius {
                    _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.35, applyStar: true, colorHex: "#e4eeff")
                }
            }

        case "mdp_e":
            WuxiaAudioEngine.shared.play("reflect")
            caster.reflectTimer = 0.93
            caster.reflectDamageStored = 0
            engine.grantShield(caster, amount: 155, dur: 1.5)
            engine.spawnEffect(kind: "ring", pos: origin, radius: 85, width: 10, colorHex: "#a8c4ff", dur: 0.93)
            engine.spawnFloater(pos: CGPoint(x: origin.x, y: origin.y + 42), text: "🪞 ĐẨU CHUYỂN PHẢN KÍNH!", colorHex: "#b8d4ff", size: 16, crit: true)
            engine.schedule(after: 0.93) {
                let stored = caster.reflectDamageStored
                caster.reflectDamageStored = 0
                let bonus = min(caster.isDuel ? 340 : 880, stored * (caster.isDuel ? 0.95 : 1.35))
                let endPt = offset(caster.pos, angle: caster.facing, dist: sk.range)
                engine.spawnEffect(kind: "constellation_slash", pos: caster.pos, endPos: endPt, width: 26, colorHex: "#d6e6ff", dur: 0.38)
                for f in foes where !f.dead && engine.pointToSegmentDistance(p: f.pos, a: caster.pos, b: endPt) <= 68 + f.radius {
                    _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.35 + bonus, applyStar: true, colorHex: "#d6e6ff")
                }
            }

        case "mdp_r":
            WuxiaAudioEngine.shared.play("ult")
            let anchor = engine.findNearestVisibleEnemy(from: aimPoint, team: caster.team)?.pos ?? engine.clampToArena(aimPoint)
            caster.invulnTimer = max(caster.invulnTimer, 1.05)
            engine.grantShield(caster, amount: 60, dur: 1.8)
            engine.spawnEffect(kind: "seal_stamp", pos: anchor, radius: 130, colorHex: "#c8dcff", text: "北斗七星", dur: 1.1)
            for k in 0..<7 {
                engine.schedule(after: Double(k) * 0.13) {
                    WuxiaAudioEngine.shared.play("sword")
                    let a = CGFloat(k) * (.pi * 2 / 7)
                    let prev = caster.pos
                    let next = engine.clampToArena(offset(anchor, angle: a, dist: 105))
                    caster.pos = next
                    engine.spawnEffect(kind: "constellation_slash", pos: prev, endPos: next, width: 16, colorHex: k == 6 ? "#ffe49e" : "#a8c4ff", dur: 0.32)
                    for f in foes where !f.dead && engine.distance(anchor, f.pos) <= 175 + f.radius {
                        let missingBonus: CGFloat = (k == 6) ? (1.0 - f.hp / max(1, f.maxHp)) * 1.4 : 0
                        let mult: CGFloat = (k == 6) ? (1.45 + missingBonus) : 0.48
                        _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * mult, applyStar: k == 6, volleyId: k == 6 ? nil : volleyId, colorHex: "#d6e6ff")
                    }
                }
            }

        // ============================================================
        // 6. DU THẢN CHI (Băng Tằm Hàn Độc & Dịch Cân Kinh)
        // ============================================================
        case "dtc_q":
            WuxiaAudioEngine.shared.play("ice")
            let p = ProjectileEntity(kind: "venom_hook", team: caster.team, ownerUid: caster.uid, pos: origin, vel: velVec(aimAngle, 760), radius: 20, dmg: caster.atk * 1.42, colorHex: "#3cf0be", life: 0.68)
            p.applyVenom = true
            p.attachTether = true
            p.lifestealPct = 0.24
            engine.projectiles.append(p)

        case "dtc_w":
            WuxiaAudioEngine.shared.play("dash")
            caster.unstoppableTimer = max(caster.unstoppableTimer, 0.55)
            let dest = engine.clampToArena(offset(origin, angle: aimAngle, dist: sk.range))
            engine.dashUnit(caster, to: dest, dur: 0.24)
            for s in 0..<4 {
                let f = CGFloat(s) / 3.0
                let p = CGPoint(x: origin.x + (dest.x - origin.x) * f, y: origin.y + (dest.y - origin.y) * f)
                let pool = HazardDecal(kind: "venom_pool", team: caster.team, ownerUid: caster.uid, pos: p, radius: 68, colorHex: "#3cf0be", dmgPerTick: caster.atk * 0.34, tickInterval: 0.45, dur: 3.4)
                pool.slowDur = 0.9
                engine.decals.append(pool)
            }
            for f in foes where !f.dead && engine.pointToSegmentDistance(p: f.pos, a: origin, b: dest) <= 62 + f.radius {
                _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.55, applyVenom: true, colorHex: "#5cf7cc")
            }

        case "dtc_e":
            WuxiaAudioEngine.shared.play("bell")
            let sacrifice = round(caster.maxHp * 0.08)
            caster.hp = max(1, caster.hp - sacrifice)
            engine.grantShield(caster, amount: 285, dur: 3.6)
            caster.berserkTimer = 3.6
            caster.speedBoostTimer = max(caster.speedBoostTimer, 3.6)
            engine.spawnEffect(kind: "shockwave", pos: origin, radius: sk.radius, width: 14, colorHex: "#3cf0be", dur: 0.42)
            for f in foes where !f.dead && engine.distance(origin, f.pos) <= sk.radius + f.radius {
                _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.15, applyVenom: true, colorHex: "#5cf7cc")
            }

        case "dtc_r":
            WuxiaAudioEngine.shared.play("ult")
            caster.giantTimer = 4.6
            caster.unstoppableTimer = max(caster.unstoppableTimer, 1.0)
            engine.grantShield(caster, amount: 268, dur: 4.6)
            engine.spawnEffect(kind: "seal_stamp", pos: origin, radius: 145, colorHex: "#5cf7cc", text: "冰蠶王", dur: 1.0)
            let nearest = engine.findNearestVisibleEnemy(from: origin, team: caster.team)
            for k in 0..<6 {
                let a = CGFloat(k) * (.pi * 2 / 6)
                let p = ProjectileEntity(kind: "ice_worm", team: caster.team, ownerUid: caster.uid, pos: origin, vel: velVec(a, 540), radius: 18, dmg: caster.atk * 1.12, colorHex: "#5cf7cc", life: 1.75)
                p.isUlt = true
                p.isWormUlt = true
                p.applyVenom = true
                p.leavePool = true
                p.lifestealPct = caster.isDuel ? 0.12 : 0.155
                p.volleyId = volleyId
                p.homingUid = nearest?.uid
                engine.projectiles.append(p)
            }

        // ============================================================
        // 7. MỘ DUNG BÁC — PRO MAX [R] ĐẨU CHUYỂN TINH DI • VẠN TINH QUY NGUYÊN!
        // ============================================================
        case "mdb_q":
            WuxiaAudioEngine.shared.play("sword")
            let endPt = offset(origin, angle: aimAngle, dist: sk.range)
            engine.spawnEffect(kind: "star_thread", pos: origin, endPos: endPt, width: 16, colorHex: "#bd8aff", dur: 0.34)
            for f in foes where !f.dead && engine.pointToSegmentDistance(p: f.pos, a: origin, b: endPt) <= 26 + f.radius {
                if engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.78, applySwallow: true, volleyId: volleyId, colorHex: "#d6adff") > 0 {
                    if (f.swallow?.count ?? 0) >= 2 {
                        engine.grantShield(caster, amount: 120, dur: 1.7)
                    }
                }
            }
            if let nest = caster.swallowNest, nest.until > engine.time {
                let na = engine.angle(from: nest.pos, to: aimPoint)
                let ray = offset(nest.pos, angle: na, dist: sk.range)
                engine.spawnEffect(kind: "star_thread", pos: nest.pos, endPos: ray, width: 18, colorHex: "#ffdfa4", dur: 0.38)
                for f in foes where !f.dead && engine.pointToSegmentDistance(p: f.pos, a: nest.pos, b: ray) <= 28 + f.radius {
                    _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.1, volleyId: volleyId, colorHex: "#ffdfa4")
                }
            }

        case "mdb_w":
            WuxiaAudioEngine.shared.play("dash")
            caster.swallowNest = TimedAnchor(pos: origin, until: engine.time + 3.8, radius: sk.radius)
            engine.grantShield(caster, amount: 195, dur: 2.4)
            caster.perfectDodgeTimer = 0.25
            engine.dashUnit(caster, to: offset(origin, angle: aimAngle + .pi, dist: sk.range), dur: 0.16, invuln: 0.30)
            caster.cds[0] = max(0, caster.cds[0] - 1.15)
            engine.spawnEffect(kind: "ring", pos: origin, radius: sk.radius, width: 8, colorHex: "#bd8aff", dur: 0.7)
            engine.schedule(after: 0.4) {
                engine.spawnEffect(kind: "shockwave", pos: origin, radius: sk.radius, width: 12, colorHex: "#d2a6ff", dur: 0.34)
                for f in foes where !f.dead && engine.distance(origin, f.pos) <= sk.radius + f.radius {
                    _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.4, applySwallow: true, colorHex: "#d2a6ff")
                }
            }

        case "mdb_e":
            WuxiaAudioEngine.shared.play("bell")
            let center = engine.clampToArena(aimPoint)
            engine.spawnEffect(kind: "ring", pos: center, radius: sk.radius, width: 10, colorHex: "#bd8aff", dur: 0.6)
            if let nest = caster.swallowNest, nest.until > engine.time {
                engine.spawnEffect(kind: "star_thread", pos: nest.pos, endPos: center, width: 18, colorHex: "#ffdfa4", dur: 0.55)
                for f in foes where !f.dead && engine.pointToSegmentDistance(p: f.pos, a: nest.pos, b: center) <= 38 + f.radius {
                    if engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.0, colorHex: "#ffdfa4") > 0 {
                        f.slowTimer = max(f.slowTimer, 1.25)
                    }
                }
            }
            engine.schedule(after: 0.3) {
                engine.spawnEffect(kind: "shockwave", pos: center, radius: sk.radius, width: 14, colorHex: "#bd8aff", dur: 0.36)
                for f in foes where !f.dead && engine.distance(center, f.pos) <= sk.radius + f.radius {
                    _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.8, applySwallow: true, stun: 0.9, colorHex: "#e6ceff")
                }
            }

        case "mdb_r":
            // [CHIÊU CUỐI PRO MAX] ĐẨU CHUYỂN TINH DI • VẠN TINH QUY NGUYÊN!
            WuxiaAudioEngine.shared.play("ult")
            WuxiaAudioEngine.shared.play("reflect")
            let center = engine.clampToArena(aimPoint)
            let rad = sk.radius
            caster.reflectTimer = max(caster.reflectTimer, 1.1)
            caster.reflectDamageStored = 0
            caster.starField = TimedAnchor(pos: center, until: engine.time + 1.1, radius: rad, reflected: 0)
            caster.unstoppableTimer = max(caster.unstoppableTimer, 0.28)
            engine.grantShield(caster, amount: 185, dur: 2.6)
            engine.screenShake = max(engine.screenShake, 10)
            engine.spawnEffect(kind: "mdb_r", pos: center, radius: rad, width: 16, colorHex: "#bd8aff", dur: 1.15)
            engine.spawnEffect(kind: "seal_stamp", pos: CGPoint(x: center.x, y: center.y + 22), radius: rad, colorHex: "#ffe49e", text: "斗轉星移", dur: 1.15)
            engine.spawnEffect(kind: "shockwave", pos: center, radius: rad * 1.1, width: 16, colorHex: "#d2a6ff", dur: 0.45)
            engine.spawnFloater(pos: CGPoint(x: caster.pos.x, y: caster.pos.y + 46), text: "🪞 ĐẨU CHUYỂN TINH DI!", colorHex: "#ffe49e", size: 19, crit: true)

            // 7 Big Dipper constellation spokes sweep inward & shift foes gently toward center
            for k in 0..<7 {
                engine.schedule(after: 0.09 + Double(k) * 0.072) {
                    let star = offset(center, angle: aimAngle + CGFloat(k) * (.pi * 2 / 7), dist: rad)
                    engine.spawnEffect(kind: "star_thread", pos: star, endPos: center, width: 14, colorHex: "#d6adff", dur: 0.32)
                    for f in foes where !f.dead && engine.pointToSegmentDistance(p: f.pos, a: star, b: center) <= 28 + f.radius {
                        if engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 0.32, noCrit: true, volleyId: volleyId, colorHex: "#d2a6ff") > 0 {
                            if f.unstoppableTimer <= 0 && f.invulnTimer <= 0 && !f.dead {
                                let d = engine.distance(f.pos, center)
                                if d > 30 {
                                    let pa = engine.angle(from: f.pos, to: center)
                                    let pull = min(14, d * 0.14)
                                    f.pos = engine.clampToArena(CGPoint(x: f.pos.x + cos(pa) * pull, y: f.pos.y + sin(pa) * pull))
                                }
                            }
                        }
                    }
                }
            }

            let releaseCounter: (CGFloat, Bool) -> Void = { counterBonus, allowCenter in
                var hitCenter = false
                if allowCenter {
                    for f in foes where !f.dead && engine.distance(center, f.pos) <= rad + f.radius {
                        let n = (f.swallow != nil && f.swallow!.until > engine.time) ? f.swallow!.count : 0
                        let totalRaw = (1.7 + 0.85 * CGFloat(n)) * caster.atk + counterBonus
                        if engine.dealDamage(attacker: caster, target: f, rawDmg: totalRaw, noCrit: true, colorHex: counterBonus > 0 ? "#ffe899" : color) > 0 {
                            hitCenter = true
                            f.swallow = nil
                            if n >= 2 {
                                caster.cds[1] = max(0, caster.cds[1] - 2.2)
                                caster.cds[0] = max(0, caster.cds[0] - 1.0)
                            }
                        }
                    }
                }
                if counterBonus > 0 {
                    engine.spawnFloater(pos: CGPoint(x: center.x, y: center.y + 52), text: "✦ HOÀN THI BỈ THÂN (+\(Int(counterBonus)))!", colorHex: "#ffe899", size: 19, crit: true)
                    if !hitCenter, let nearest = engine.findNearestVisibleEnemy(from: center, team: caster.team), engine.distance(center, nearest.pos) < 540 {
                        engine.spawnEffect(kind: "constellation_slash", pos: center, endPos: nearest.pos, width: 22, colorHex: "#ffe49e", dur: 0.42)
                        _ = engine.dealDamage(attacker: caster, target: nearest, rawDmg: counterBonus, noCrit: true, applySwallow: true, colorHex: "#ffe899")
                    }
                }
            }

            // Wave 1 (0.58s)
            engine.schedule(after: 0.58) {
                WuxiaAudioEngine.shared.play("crit")
                let stored = caster.reflectDamageStored
                caster.reflectDamageStored = 0
                let bonus = min(caster.isDuel ? 165 : 850, round(stored * (caster.isDuel ? 0.75 : 1.4)))
                engine.screenShake = max(engine.screenShake, 14)
                engine.spawnEffect(kind: "shockwave", pos: center, radius: rad * 1.18, width: 20, colorHex: "#ffe49e", dur: 0.44)
                releaseCounter(bonus, true)
            }

            // Wave 2 (1.04s): Late Star-Shifting Echo
            engine.schedule(after: 1.04) {
                let stored2 = caster.reflectDamageStored
                caster.reflectDamageStored = 0
                let bonus2 = min(caster.isDuel ? 95 : 650, round(stored2 * (caster.isDuel ? 0.6 : 1.3)))
                if bonus2 > 0 {
                    WuxiaAudioEngine.shared.play("crit")
                    engine.spawnEffect(kind: "shockwave", pos: center, radius: rad, width: 14, colorHex: "#d2a6ff", dur: 0.36)
                    releaseCounter(bonus2, false)
                }
            }

        // ============================================================
        // 8. TIÊU VIỄN SƠN (Thiết Kỵ & Nhạn Môn Chấn Sơn)
        // ============================================================
        case "tvs_q":
            WuxiaAudioEngine.shared.play("dragon")
            caster.unstoppableTimer = max(caster.unstoppableTimer, 0.36)
            let dest = engine.clampToArena(offset(origin, angle: aimAngle, dist: sk.range))
            engine.dashUnit(caster, to: dest, dur: 0.20, invuln: 0.13)
            engine.schedule(after: 0.19) {
                for f in foes where !f.dead && engine.pointToSegmentDistance(p: f.pos, a: origin, b: dest) <= 52 + f.radius {
                    let cracked = f.faultUntil > engine.time
                    let pushed = offset(dest, angle: aimAngle, dist: 120)
                    let clamped = engine.clampToArena(pushed)
                    let wall = (clamped.x != pushed.x || clamped.y != pushed.y) && f.unstoppableTimer <= 0
                    let mult: CGFloat = (wall ? 2.42 : 1.75) + (cracked ? 0.92 : 0)
                    if engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * mult, stun: (wall || cracked) ? 0.88 : 0.35, colorHex: "#ff9b48") > 0 {
                        engine.pullUnit(f, to: clamped, dur: 0.14)
                        if cracked {
                            f.faultUntil = 0
                            caster.cds[2] = max(0, caster.cds[2] - 3.0)
                            engine.grantShield(caster, amount: 126, dur: 1.9)
                        }
                    }
                }
            }

        case "tvs_w":
            WuxiaAudioEngine.shared.play("bell")
            engine.grantShield(caster, amount: 268, dur: 2.3)
            caster.unstoppableTimer = max(caster.unstoppableTimer, 0.76)
            caster.venomStacks = 0
            caster.speedBoostTimer = max(caster.speedBoostTimer, 1.8)
            let initialShield = caster.shield
            engine.spawnEffect(kind: "ring", pos: origin, radius: 95, width: 12, colorHex: "#eeaa49", dur: 0.5)
            engine.schedule(after: 1.1) {
                let absorbed = max(0, min(268, initialShield - caster.shield))
                engine.spawnEffect(kind: "shockwave", pos: caster.pos, radius: sk.radius, width: 16, colorHex: "#ff853f", dur: 0.4)
                for f in foes where !f.dead && engine.distance(caster.pos, f.pos) <= sk.radius + f.radius {
                    if engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.18 + absorbed * 0.72, colorHex: "#ffaa52") > 0 {
                        f.faultUntil = engine.time + 4.0
                    }
                }
                if absorbed >= 120 { caster.cds[0] = max(0, caster.cds[0] - 1.6) }
            }

        case "tvs_e":
            WuxiaAudioEngine.shared.play("crit")
            for k in 0..<3 {
                engine.schedule(after: Double(k) * 0.13) {
                    let c = engine.clampToArena(offset(origin, angle: aimAngle, dist: 125 + CGFloat(k) * 130))
                    engine.spawnEffect(kind: "shockwave", pos: c, radius: 85, width: 12, colorHex: "#ff853f", dur: 0.34)
                    for f in foes where !f.dead && engine.distance(c, f.pos) <= 88 + f.radius {
                        if engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.12, volleyId: volleyId, colorHex: "#ff9b48") > 0 {
                            f.slowTimer = max(f.slowTimer, 1.3)
                            f.faultUntil = engine.time + 4.0
                        }
                    }
                }
            }

        case "tvs_r":
            WuxiaAudioEngine.shared.play("ult")
            let dest = engine.clampToArena(aimPoint)
            engine.dashUnit(caster, to: dest, dur: 0.30, invuln: 0.32, jumpPeak: 95)
            engine.schedule(after: 0.29) {
                WuxiaAudioEngine.shared.play("crit")
                engine.grantShield(caster, amount: 222, dur: 3.0)
                caster.speedBoostTimer = max(caster.speedBoostTimer, 2.0)
                engine.screenShake = max(engine.screenShake, 14)
                engine.spawnEffect(kind: "seal_stamp", pos: dest, radius: sk.radius, colorHex: "#ffe499", text: "雁門震山", dur: 0.95)
                engine.spawnEffect(kind: "shockwave", pos: dest, radius: sk.radius, width: 20, colorHex: "#ff853f", dur: 0.48)
                var centerHit = false
                for f in foes where !f.dead && engine.distance(dest, f.pos) <= sk.radius + f.radius {
                    let cracked = f.faultUntil > engine.time
                    if cracked { f.faultUntil = 0 }
                    if engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * (2.35 + (cracked ? 1.1 : 0)), stun: 0.95, colorHex: "#ffe499") > 0 {
                        if engine.distance(dest, f.pos) <= sk.radius * 0.6 { centerHit = true }
                    }
                }
                if centerHit { caster.cds[0] = 0 }
            }

        // ============================================================
        // 9. THIÊN SƠN ĐỒNG LÃO (Mai Hoa Cấm & Bát Hoang Lục Hợp)
        // ============================================================
        case "tsdl_q":
            WuxiaAudioEngine.shared.play("ice")
            for off in [-0.15, 0, 0.15] as [CGFloat] {
                let endPt = offset(origin, angle: aimAngle + off, dist: sk.range)
                engine.spawnEffect(kind: "star_thread", pos: origin, endPos: endPt, width: 10, colorHex: "#ff7296", dur: 0.26)
                for f in foes where !f.dead && engine.pointToSegmentDistance(p: f.pos, a: origin, b: endPt) <= 28 + f.radius {
                    let had2 = (f.petals != nil && f.petals!.until > engine.time && f.petals!.count >= 2)
                    if engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.48, volleyId: volleyId, colorHex: "#ff88a8") > 0 {
                        let prev = (f.petals != nil && f.petals!.until > engine.time) ? f.petals!.count : 0
                        f.petals = TimedStacks(count: min(3, prev + 1), until: engine.time + 6.0)
                        if had2 {
                            engine.grantShield(caster, amount: 130, dur: 2.0)
                            caster.cds[1] = max(0, caster.cds[1] - 1.25)
                        }
                    }
                }
            }

        case "tsdl_w":
            WuxiaAudioEngine.shared.play("dash")
            let dest = engine.clampToArena(offset(origin, angle: aimAngle, dist: sk.range))
            engine.grantShield(caster, amount: 185, dur: 2.4)
            engine.dashUnit(caster, to: dest, dur: 0.18, invuln: 0.28)
            var hitAny = false
            for f in foes where !f.dead && engine.pointToSegmentDistance(p: f.pos, a: origin, b: dest) <= 50 + f.radius {
                if engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.32, colorHex: "#ff88a8") > 0 {
                    hitAny = true
                }
            }
            if hitAny { caster.cds[0] = 0 }
            if let orch = caster.orchard, orch.until > engine.time, engine.pointToSegmentDistance(p: orch.pos, a: origin, b: dest) <= orch.radius + 40 {
                caster.orchard?.pos = dest
                caster.cds[2] = max(0, caster.cds[2] - 1.8)
                engine.spawnEffect(kind: "shockwave", pos: dest, radius: 135, width: 12, colorHex: "#ff7296", dur: 0.36)
                for f in foes where !f.dead && engine.distance(dest, f.pos) <= 135 + f.radius {
                    engine.applyFreeze(f, dur: 0.65)
                }
            }

        case "tsdl_e":
            WuxiaAudioEngine.shared.play("ice")
            let center = engine.clampToArena(aimPoint)
            caster.orchard = TimedAnchor(pos: center, until: engine.time + 3.2, radius: sk.radius)
            engine.spawnEffect(kind: "ring", pos: center, radius: sk.radius, width: 10, colorHex: "#ff7296", dur: 3.2)
            for pulse in 0..<4 {
                engine.schedule(after: 0.24 + Double(pulse) * 0.72) {
                    let pos = caster.orchard?.pos ?? center
                    engine.spawnEffect(kind: "shockwave", pos: pos, radius: sk.radius, width: 10, colorHex: "#ff92b0", dur: 0.3)
                    for f in foes where !f.dead && engine.distance(pos, f.pos) <= sk.radius + f.radius {
                        let dmgMult: CGFloat = pulse == 0 ? 1.35 : 0.62
                        if engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * dmgMult, freeze: pulse == 0 ? 0.65 : 0, colorHex: "#ff88a8") > 0 {
                            let prev = (f.petals != nil && f.petals!.until > engine.time) ? f.petals!.count : 0
                            f.petals = TimedStacks(count: min(3, prev + (pulse == 0 ? 2 : 1)), until: engine.time + 6.0)
                        }
                    }
                }
            }

        case "tsdl_r":
            WuxiaAudioEngine.shared.play("ult")
            engine.grantShield(caster, amount: 245, dur: 3.0)
            caster.speedBoostTimer = max(caster.speedBoostTimer, 2.5)
            engine.spawnEffect(kind: "seal_stamp", pos: origin, radius: 145, colorHex: "#ffe79b", text: "八荒六合", dur: 1.0)
            engine.spawnEffect(kind: "shockwave", pos: origin, radius: sk.range, width: 16, colorHex: "#ff7296", dur: 0.5)
            var totalPetals = 0
            for f in foes where !f.dead && engine.distance(origin, f.pos) <= sk.range + f.radius {
                let n = (f.petals != nil && f.petals!.until > engine.time) ? f.petals!.count : 0
                f.petals = nil
                totalPetals += n
                _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * (1.85 + 0.68 * CGFloat(n)), freeze: 0.45 + Double(n) * 0.16, colorHex: "#ff88a8")
            }
            if totalPetals > 0 {
                let heal = CGFloat(min(6, totalPetals)) * (caster.isDuel ? 30 : 40)
                caster.hp = min(caster.maxHp, caster.hp + heal)
                engine.spawnFloater(pos: CGPoint(x: caster.pos.x, y: caster.pos.y + 44), text: "🌸 THU \(totalPetals) PHÙ +\(Int(heal)) HP!", colorHex: "#ffe79b", size: 17, crit: true)
            }

        // ============================================================
        // 10. LÝ THU THỦY (Bạch Hồng Chưởng & Kính Hoa Thủy Nguyệt)
        // ============================================================
        case "ltt_q":
            WuxiaAudioEngine.shared.play("sword")
            caster.moonUntil = engine.time + 0.9
            let spawnMoon: (CGPoint, CGFloat) -> Void = { from, ang in
                let p = ProjectileEntity(kind: "moon_blade", team: caster.team, ownerUid: caster.uid, pos: from, vel: velVec(ang, 720), radius: 18, dmg: caster.atk * 1.45, colorHex: "#5dedd7", life: 1.25, pierce: true)
                p.boomerang = true
                p.boomerangTurnT = 0.48
                p.onHitReduceW = 0.72
                p.volleyId = volleyId
                engine.projectiles.append(p)
            }
            spawnMoon(origin, aimAngle)
            if let m = caster.mirror, m.until > engine.time {
                spawnMoon(m.pos, engine.angle(from: m.pos, to: aimPoint))
            }

        case "ltt_w":
            WuxiaAudioEngine.shared.play("dash")
            caster.mirror = TimedAnchor(pos: origin, until: engine.time + 3.5)
            engine.grantShield(caster, amount: 188, dur: 2.4)
            let dest = engine.clampToArena(offset(origin, angle: aimAngle, dist: sk.range))
            engine.dashUnit(caster, to: dest, dur: 0.18, invuln: 0.28)
            engine.spawnEffect(kind: "ring", pos: origin, radius: 52, width: 8, colorHex: "#5dedd7", dur: 1.2)
            if caster.moonUntil > engine.time {
                caster.cds[0] = max(0, caster.cds[0] - 1.15)
                let bonus = ProjectileEntity(kind: "moon_blade", team: caster.team, ownerUid: caster.uid, pos: origin, vel: velVec(aimAngle, 780), radius: 16, dmg: caster.atk * 1.15, colorHex: "#dafffa", life: 0.65, pierce: true)
                engine.projectiles.append(bonus)
            }

        case "ltt_e":
            WuxiaAudioEngine.shared.play("sword")
            var hitCount: [String: Int] = [:]
            let slashFrom: (CGPoint) -> Void = { from in
                let a = engine.angle(from: from, to: aimPoint)
                engine.spawnEffect(kind: "slash", pos: offset(from, angle: a, dist: 110), radius: 130, width: 14, angle: a, colorHex: "#5dedd7", dur: 0.28)
                for f in foes where !f.dead && engine.distance(from, f.pos) <= sk.range + f.radius {
                    if angleDiff(engine.angle(from: from, to: f.pos), a) <= 0.65 {
                        hitCount[f.uid, default: 0] += 1
                        _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.48, stun: hitCount[f.uid]! >= 2 ? 0.85 : 0, colorHex: "#9effef")
                    }
                }
            }
            slashFrom(origin)
            if let m = caster.mirror, m.until > engine.time { slashFrom(m.pos) }

        case "ltt_r":
            WuxiaAudioEngine.shared.play("ult")
            let center = engine.clampToArena(aimPoint)
            engine.grantShield(caster, amount: 235, dur: 2.8)
            engine.spawnEffect(kind: "seal_stamp", pos: center, radius: sk.radius, colorHex: "#dafffa", text: "鏡花水月", dur: 1.0)
            for k in 0..<3 {
                engine.schedule(after: Double(k) * 0.14) {
                    WuxiaAudioEngine.shared.play("sword")
                    let a = aimAngle + CGFloat(k - 1) * 1.05
                    engine.spawnEffect(kind: "constellation_slash", pos: offset(center, angle: a + .pi, dist: sk.radius), endPos: offset(center, angle: a, dist: sk.radius), width: 18, colorHex: "#5dedd7", dur: 0.34)
                    for f in foes where !f.dead && engine.distance(center, f.pos) <= sk.radius + f.radius {
                        _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.08, volleyId: volleyId, colorHex: "#9effef")
                    }
                }
            }
            if let m = caster.mirror, m.until > engine.time {
                caster.mirror = nil
                caster.cds[1] = max(0, caster.cds[1] - 2.6)
                engine.schedule(after: 0.44) {
                    WuxiaAudioEngine.shared.play("crit")
                    let through = offset(center, angle: aimAngle, dist: 120)
                    engine.dashUnit(caster, to: through, dur: 0.16, invuln: 0.24)
                    engine.spawnEffect(kind: "constellation_slash", pos: m.pos, endPos: through, width: 24, colorHex: "#ffe49e", dur: 0.4)
                    for f in foes where !f.dead && engine.distance(center, f.pos) <= sk.radius + f.radius {
                        _ = engine.dealDamage(attacker: caster, target: f, rawDmg: caster.atk * 1.75, colorHex: "#ffe49e")
                    }
                }
            }

        default:
            break
        }

        return true
    }

    // MARK: - Boss Signature Patterns (Can be reflected by Mộ Dung Bác [R] & Mộ Dung Phục [E]!)

    static func castBossMove(engine: BattleEngine, boss: UnitState, move: String, target: UnitState) {
        let a = engine.angle(from: boss.pos, to: target.pos)
        boss.facing = a
        boss.castPose = 0.45
        let phaseMult: CGFloat = boss.bossPhase == 3 ? 1.24 : (boss.bossPhase == 2 ? 1.12 : 1.0)

        switch move {
        case "flame_fan", "star_cones":
            WuxiaAudioEngine.shared.play("dragon")
            let count = boss.bossPhase == 3 ? 7 : 5
            let col = boss.def.col.aura
            for k in 0..<count {
                let off = (CGFloat(k) - CGFloat(count - 1) / 2.0) * 0.22
                let p = ProjectileEntity(kind: "boss_orb", team: .enemy, ownerUid: boss.uid, pos: boss.pos, vel: velVec(a + off, 540), radius: 18, dmg: boss.atk * 1.35 * phaseMult, colorHex: col, life: 1.65)
                p.isUlt = boss.bossPhase == 3 && k == count / 2
                engine.projectiles.append(p)
            }

        case "buddha_palms", "crutch_slam":
            WuxiaAudioEngine.shared.play("bell")
            let slamPos = target.pos
            engine.spawnEffect(kind: "buddha_palm", pos: slamPos, radius: 165, colorHex: boss.def.col.glow, text: move == "buddha_palms" ? "如來掌" : "一陽指", dur: 0.9)
            engine.schedule(after: 0.58) {
                WuxiaAudioEngine.shared.play("crit")
                engine.spawnEffect(kind: "shockwave", pos: slamPos, radius: 170, width: 16, colorHex: boss.def.col.aura, dur: 0.4)
                if !target.dead && engine.distance(slamPos, target.pos) <= 165 + target.radius {
                    _ = engine.dealDamage(attacker: boss, target: target, rawDmg: boss.atk * 2.1 * phaseMult, stun: 0.6, colorHex: boss.def.col.aura)
                }
            }

        case "dharma_storm", "sword_rain", "yijin_blizzard":
            WuxiaAudioEngine.shared.play("ult")
            let ringCount = boss.bossPhase == 3 ? 12 : 8
            for k in 0..<ringCount {
                let ang = a + CGFloat(k) * (.pi * 2 / CGFloat(ringCount))
                let p = ProjectileEntity(kind: "boss_ult_orb", team: .enemy, ownerUid: boss.uid, pos: boss.pos, vel: velVec(ang, 460), radius: 19, dmg: boss.atk * 1.45 * phaseMult, colorHex: boss.def.col.aura, life: 1.8)
                p.isUlt = (k % 2 == 0)
                engine.projectiles.append(p)
            }

        case "mirror_shield":
            WuxiaAudioEngine.shared.play("reflect")
            boss.reflectTimer = 1.4
            engine.grantShield(boss, amount: boss.maxHp * 0.06, dur: 2.5)
            engine.spawnFloater(pos: CGPoint(x: boss.pos.x, y: boss.pos.y + 56), text: "🪞 HỘ THỂ PHẢN ĐÒN!", colorHex: "#ffe49e", size: 17, crit: true)

        case "poison_rings", "vortex_drain", "frost_venom_nova":
            WuxiaAudioEngine.shared.play("ice")
            let pool = HazardDecal(kind: "venom_pool", team: .enemy, ownerUid: boss.uid, pos: target.pos, radius: 145, colorHex: boss.def.col.aura, dmgPerTick: boss.atk * 0.55 * phaseMult, tickInterval: 0.5, dur: 3.2)
            pool.slowDur = 1.0
            if move == "vortex_drain" { pool.pullStrength = 14 }
            engine.decals.append(pool)
            engine.spawnEffect(kind: "shockwave", pos: target.pos, radius: 150, width: 12, colorHex: boss.def.col.aura, dur: 0.42)

        default: // yiyang_lines, ice_worm_volley
            WuxiaAudioEngine.shared.play("sword")
            for k in -1...1 {
                let p = ProjectileEntity(kind: "dragon_ult", team: .enemy, ownerUid: boss.uid, pos: boss.pos, vel: velVec(a + CGFloat(k) * 0.2, 620), radius: 20, dmg: boss.atk * 1.65 * phaseMult, colorHex: boss.def.col.glow, life: 1.45)
                p.isUlt = k == 0
                engine.projectiles.append(p)
            }
        }
    }

    // MARK: - Math Utilities

    private static func offset(_ p: CGPoint, angle: CGFloat, dist: CGFloat) -> CGPoint {
        CGPoint(x: p.x + cos(angle) * dist, y: p.y + sin(angle) * dist)
    }

    private static func velVec(_ angle: CGFloat, _ speed: CGFloat) -> CGPoint {
        CGPoint(x: cos(angle) * speed, y: sin(angle) * speed)
    }

    private static func angleDiff(_ a: CGFloat, _ b: CGFloat) -> CGFloat {
        var d = a - b
        while d > .pi { d -= .pi * 2 }
        while d < -.pi { d += .pi * 2 }
        return abs(d)
    }
}
