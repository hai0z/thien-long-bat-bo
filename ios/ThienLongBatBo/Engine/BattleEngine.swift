import Foundation
import CoreGraphics
import Combine

/// Core 60Hz deterministic martial-arts battle simulation driving both SpriteKit visuals and SwiftUI HUD.
final class BattleEngine: ObservableObject {
    @Published var hud = BattleHudSnapshot()
    @Published var isPaused: Bool = false

    let mode: BattleMode
    var save: SaveData
    let arena: ArenaDef

    var time: Double = 0
    var player: UnitState!
    var partyUnits: [UnitState] = []
    var activePartyIndex: Int = 0
    var enemies: [UnitState] = []
    var projectiles: [ProjectileEntity] = []
    var decals: [HazardDecal] = []
    var effects: [VisualEffectItem] = []
    var floaters: [DamageFloater] = []
    var delayedActions: [DelayedAction] = []

    // Camera & feel
    var screenShake: CGFloat = 0
    var hitstop: Double = 0
    var dmgDealt: CGFloat = 0

    // Story / Wave state
    var currentWaveIndex: Int = 0
    var chapter: StoryChapter?
    var storyBonus = CutsceneBonus()
    var finished: Bool = false
    var victory: Bool = false

    // Banner notification
    var bannerText: String?
    var bannerSub: String?
    var bannerUntil: Double = 0

    // Live Wild Rift Touch Inputs
    var joystickVector: CGVector = .zero
    var attackButtonHeld: Bool = false
    var aimPreview = WildRiftAimState()

    private var hudPublishAcc: Double = 0
    private var onMatchComplete: ((Bool, Int) -> Void)?

    init(mode: BattleMode, save: SaveData, storyBonus: CutsceneBonus = CutsceneBonus(), onComplete: ((Bool, Int) -> Void)? = nil) {
        self.mode = mode
        self.save = save
        self.storyBonus = storyBonus
        self.onMatchComplete = onComplete

        switch mode {
        case .story(let chId):
            let ch = StoryCatalog.chapter(chId)
            self.chapter = ch
            self.arena = ChampionCatalog.arena(ch.arena)
        case .freeBoss(_, _, let arenaId):
            self.arena = ChampionCatalog.arena(arenaId)
        case .soloDuel(_, _, let arenaId):
            self.arena = ChampionCatalog.arena(arenaId)
        }

        setupMatch()
    }

    // MARK: - Setup & Waves

    private func setupMatch() {
        time = 0
        projectiles.removeAll()
        decals.removeAll()
        effects.removeAll()
        floaters.removeAll()
        delayedActions.removeAll()
        enemies.removeAll()
        partyUnits.removeAll()
        finished = false
        victory = false
        dmgDealt = 0
        currentWaveIndex = 0

        let startPos = CGPoint(x: arena.width * 0.28, y: arena.height * 0.5)

        switch mode {
        case .story:
            guard let ch = chapter else { return }
            for (idx, heroId) in ch.party.enumerated() {
                let def = ChampionCatalog.champion(heroId)
                let u = UnitState(uid: "p_\(idx)_\(heroId.rawValue)", def: def, team: .player, pos: startPos, save: save)
                if storyBonus.atkBonus > 0 { u.atk *= (1.0 + storyBonus.atkBonus) }
                if storyBonus.shield > 0 {
                    u.shield = storyBonus.shield
                    u.shieldTimer = 18.0
                }
                u.cds[3] = storyBonus.ultCharge ? 3.5 : 8.0
                partyUnits.append(u)
            }
            activePartyIndex = 0
            player = partyUnits[0]
            spawnStoryWave(0)

        case .freeBoss(let heroId, let bossId, _):
            let def = ChampionCatalog.champion(heroId)
            let u = UnitState(uid: "p_0_\(heroId.rawValue)", def: def, team: .player, pos: startPos, save: save)
            u.cds[3] = 5.0
            partyUnits = [u]
            activePartyIndex = 0
            player = u
            spawnBossUnit(id: bossId, customName: nil, customHp: nil, customAtk: nil)
            announce("VÕ ĐÀI THÍ LUYỆN", sub: "\(def.name) vs \(ChampionCatalog.champion(bossId).name)")

        case .soloDuel(let heroId, let oppId, _):
            let pDef = ChampionCatalog.champion(heroId)
            let oDef = ChampionCatalog.champion(oppId)
            let p1 = UnitState(uid: "duel_p1", def: pDef, team: .player, pos: CGPoint(x: arena.width * 0.34, y: arena.height * 0.5), isDuel: true)
            let p2 = UnitState(uid: "duel_p2", def: oDef, team: .enemy, pos: CGPoint(x: arena.width * 0.66, y: arena.height * 0.5), isDuel: true)
            p1.cds[3] = 6.0
            p2.cds[3] = 6.0
            p2.facing = .pi
            partyUnits = [p1]
            activePartyIndex = 0
            player = p1
            enemies = [p2]
            announce("SOLO 1v1 CAO THỦ", sub: "\(pDef.name) vs \(oDef.name) (Cân bằng v6.2 PRO)")
        }

        publishHud(force: true)
    }

    private func spawnStoryWave(_ idx: Int) {
        guard let ch = chapter else { return }
        currentWaveIndex = idx
        enemies.removeAll()
        let diff = ChampionCatalog.difficulties[save.difficulty] ?? ChampionCatalog.difficulties[.caoThu]!

        if idx == 0 {
            let count = ch.mobWave.count
            for (i, mobId) in ch.mobWave.enumerated() {
                let def = ChampionCatalog.champion(mobId)
                let angle = -0.75 + 1.5 * (CGFloat(i) / max(1, CGFloat(count - 1)))
                let pos = clampToArena(CGPoint(
                    x: arena.width * 0.66 + cos(angle) * 140,
                    y: arena.height * 0.5 + sin(angle) * 240
                ))
                let mob = UnitState(
                    uid: "mob_\(i)_\(mobId.rawValue)",
                    def: def, team: .enemy, pos: pos,
                    customHp: def.hp * diff.hpMult,
                    customAtk: def.atk * diff.atkMult
                )
                mob.facing = .pi
                enemies.append(mob)
            }
            announce("\(ch.num) • ĐỢT 1", sub: ch.sceneTag)
        } else {
            let b = ch.bossWave
            spawnBossUnit(id: b.id, customName: b.name, customHp: b.hp, customAtk: b.atk)
            announce("BOSS XUẤT HIỆN!", sub: b.name)
            WuxiaAudioEngine.shared.play("ult")
            HapticEngine.shared.skillCast(isUlt: true)
        }
    }

    private func spawnBossUnit(id: ChampionId, customName: String?, customHp: CGFloat?, customAtk: CGFloat?) {
        let def = ChampionCatalog.champion(id)
        let diff = ChampionCatalog.difficulties[save.difficulty] ?? ChampionCatalog.difficulties[.caoThu]!
        let hp = (customHp ?? def.bossHp) * diff.hpMult
        let atk = (customAtk ?? def.bossAtk) * diff.atkMult
        let boss = UnitState(
            uid: "boss_\(id.rawValue)",
            def: def, team: .enemy,
            pos: CGPoint(x: arena.width * 0.70, y: arena.height * 0.5),
            isBoss: true, customHp: hp, customAtk: atk
        )
        if let n = customName { boss.name = n }
        boss.facing = .pi
        enemies = [boss]
    }

    // MARK: - Party Switch (Multi-Hero Story Chapters)

    func switchPartyHero(to index: Int) {
        guard !finished, index >= 0, index < partyUnits.count, index != activePartyIndex else { return }
        let next = partyUnits[index]
        guard !next.dead else { return }
        next.pos = player.pos
        next.facing = player.facing
        next.invulnTimer = max(next.invulnTimer, 0.35)
        activePartyIndex = index
        player = next
        spawnEffect(kind: "shockwave", pos: player.pos, radius: 110, width: 10, colorHex: player.def.col.aura, dur: 0.35)
        spawnFloater(pos: CGPoint(x: player.pos.x, y: player.pos.y + 44), text: "✦ ĐỔI TƯỚNG: \(player.name)", colorHex: player.def.col.glow, size: 17, crit: true)
        WuxiaAudioEngine.shared.play("dash")
        HapticEngine.shared.tap()
        publishHud(force: true)
    }

    // MARK: - Public Controls (Called from Wild Rift SwiftUI Controls)

    func triggerBasicAttack() {
        guard !finished, !isPaused, !player.dead else { return }
        guard let tgt = findNearestVisibleEnemy(from: player.pos, team: .player) else { return }
        if distance(player.pos, tgt.pos) <= player.range + tgt.radius + 54 {
            performBasicAttack(attacker: player, target: tgt)
        }
    }

    func triggerSkill(index: Int, aimDir: CGVector?, aimMagnitude: CGFloat) {
        guard !finished, !isPaused, !player.dead else { return }
        guard index >= 0 && index < player.def.skills.count else { return }
        let sk = player.def.skills[index]
        let aimPoint = resolveAimPoint(caster: player, skill: sk, aimDir: aimDir, magnitude: aimMagnitude)
        let success = BattleSkillDispatcher.castSkill(engine: self, caster: player, skillIndex: index, aimPoint: aimPoint)
        if success {
            HapticEngine.shared.skillCast(isUlt: index == 3)
            publishHud(force: true)
        }
    }

    func triggerFlash(aimDir: CGVector?) {
        guard !finished, !isPaused, !player.dead, player.flashCd <= 0 else { return }
        let angle: CGFloat
        if let d = aimDir, hypot(d.dx, d.dy) > 0.15 {
            angle = atan2(d.dy, d.dx)
        } else if hypot(joystickVector.dx, joystickVector.dy) > 0.15 {
            angle = atan2(joystickVector.dy, joystickVector.dx)
        } else {
            angle = player.facing
        }
        let origin = player.pos
        let dest = clampToArena(CGPoint(x: origin.x + cos(angle) * 285, y: origin.y + sin(angle) * 285))
        player.pos = dest
        player.facing = angle
        player.invulnTimer = max(player.invulnTimer, 0.25)
        player.perfectDodgeTimer = 0.25
        player.stunTimer = 0
        player.freezeTimer = 0
        player.pullActive = false
        player.flashCd = 9.0 * (player.isDuel ? 1.0 : save.cdMult)
        spawnEffect(kind: "shockwave", pos: origin, radius: 75, width: 8, colorHex: "#ffe680", dur: 0.28)
        spawnEffect(kind: "star_thread", pos: origin, endPos: dest, width: 12, colorHex: "#fff2a8", dur: 0.25)
        spawnEffect(kind: "shockwave", pos: dest, radius: 95, width: 10, colorHex: "#fff2a8", dur: 0.3)
        spawnFloater(pos: CGPoint(x: dest.x, y: dest.y + 42), text: "⚡ TỐC BIẾN!", colorHex: "#ffe680", size: 16, crit: true)
        WuxiaAudioEngine.shared.play("dash")
        HapticEngine.shared.skillCast(isUlt: false)
        publishHud(force: true)
    }

    func triggerHeal() {
        guard !finished, !isPaused, !player.dead, player.healCd <= 0 else { return }
        let healAmt = round(player.maxHp * (player.isDuel ? 0.145 : 0.22))
        player.hp = min(player.maxHp, player.hp + healAmt)
        player.qi = min(player.maxQi, player.qi + 25)
        player.speedBoostTimer = max(player.speedBoostTimer, 1.8)
        player.healCd = 16.0 * (player.isDuel ? 1.0 : save.cdMult)
        spawnEffect(kind: "shockwave", pos: player.pos, radius: 115, width: 10, colorHex: "#62f5a8", dur: 0.4)
        spawnFloater(pos: CGPoint(x: player.pos.x, y: player.pos.y + 42), text: "💚 +\(Int(healAmt)) HP", colorHex: "#62f5a8", size: 18, crit: true)
        WuxiaAudioEngine.shared.play("heal")
        HapticEngine.shared.tap()
        publishHud(force: true)
    }

    func triggerParry() {
        guard !finished, !isPaused, !player.dead, player.parryCd <= 0 else { return }
        player.parryTimer = 0.36
        player.parryCd = 4.2 * (player.isDuel ? 1.0 : save.cdMult)
        spawnEffect(kind: "ring", pos: player.pos, radius: 52, width: 6, colorHex: "#98f5ff", dur: 0.36)
        spawnFloater(pos: CGPoint(x: player.pos.x, y: player.pos.y + 40), text: "🛡 ĐỠ ĐÒN!", colorHex: "#98f5ff", size: 15, crit: false)
        WuxiaAudioEngine.shared.play("bell")
        HapticEngine.shared.tap()
        publishHud(force: true)
    }

    func resolveAimPoint(caster: UnitState, skill: SkillDef, aimDir: CGVector?, magnitude: CGFloat) -> CGPoint {
        if let d = aimDir, hypot(d.dx, d.dy) > 0.14 {
            let len = hypot(d.dx, d.dy)
            let nx = d.dx / len
            let ny = d.dy / len
            let distFactor = skill.aim == .aoe ? max(0.32, min(1.0, magnitude)) : 1.0
            let dist = skill.range * distFactor
            return clampToArena(CGPoint(x: caster.pos.x + nx * dist, y: caster.pos.y + ny * dist))
        }
        // Smart-cast toward nearest visible foe (Wild Rift tap-to-cast!)
        if let tgt = findNearestVisibleEnemy(from: caster.pos, team: caster.team) {
            let d = distance(caster.pos, tgt.pos)
            if d <= skill.range * 1.15 {
                return tgt.pos
            }
            let a = angle(from: caster.pos, to: tgt.pos)
            return clampToArena(CGPoint(x: caster.pos.x + cos(a) * skill.range, y: caster.pos.y + sin(a) * skill.range))
        }
        return clampToArena(CGPoint(x: caster.pos.x + cos(caster.facing) * skill.range, y: caster.pos.y + sin(caster.facing) * skill.range))
    }

    // MARK: - Main Simulation Tick (Called every frame from SKScene)

    func update(dt rawDt: Double) {
        guard !isPaused else { return }
        let dt = min(0.05, max(0.001, rawDt))

        if screenShake > 0 { screenShake = max(0, screenShake - CGFloat(dt) * 28) }
        if hitstop > 0 {
            hitstop = max(0, hitstop - dt)
            return
        }
        guard !finished else {
            updateVisuals(dt: dt)
            return
        }

        time += dt

        // 1. Delayed actions
        for i in stride(from: delayedActions.count - 1, through: 0, by: -1) {
            delayedActions[i].remaining -= dt
            if delayedActions[i].remaining <= 0 {
                let action = delayedActions.remove(at: i)
                action.block()
            }
        }

        // 2. Player movement & Wild Rift auto-attack
        stepPlayerInput(dt: dt)

        // 3. Step all units physics & active abilities
        var allUnits: [UnitState] = [player]
        allUnits.append(contentsOf: enemies)
        for u in allUnits {
            stepUnitPhysics(u, dt: dt)
            stepUnitActiveAbilities(u, dt: dt)
        }

        // 4. Enemy AI (Solo Duel AI vs Boss/Minion AI)
        for foe in enemies where !foe.dead {
            if foe.isDuel {
                stepDuelOpponentAI(foe, dt: dt)
            } else if foe.isBoss {
                stepBossAI(foe, dt: dt)
            } else {
                stepMinionAI(foe, dt: dt)
            }
        }

        // 5. Soft unit separation
        separateUnits(allUnits)

        // 6. Projectiles, Decals, Visual Effects
        updateProjectiles(dt: dt)
        updateDecals(dt: dt)
        updateVisuals(dt: dt)

        // 7. Win / Loss / Wave progression checks
        checkMatchProgress()

        // 8. Throttled SwiftUI HUD sync (~20Hz smooth without overloading SwiftUI diffs)
        hudPublishAcc += dt
        if hudPublishAcc >= 0.05 {
            hudPublishAcc = 0
            publishHud(force: false)
        }
    }

    private func stepPlayerInput(dt: Double) {
        guard !player.dead else { return }
        if player.dashActive || player.pullActive || player.stunTimer > 0 || player.freezeTimer > 0 {
            player.vel = .zero
            player.moving = false
            return
        }

        let jLen = hypot(joystickVector.dx, joystickVector.dy)
        let spd = effectiveSpeed(player)
        if jLen > 0.12 {
            let nx = joystickVector.dx / max(1.0, jLen)
            let ny = joystickVector.dy / max(1.0, jLen)
            player.vel = CGPoint(x: nx * spd, y: ny * spd)
            player.facing = atan2(ny, nx)
            player.moving = true
        } else {
            player.vel = .zero
            player.moving = false
        }

        let wantsAttack = attackButtonHeld || save.autoAttackOn
        if wantsAttack && player.aaTimer <= 0 && !(player.stealthTimer > 0 && !attackButtonHeld) {
            if let tgt = findNearestVisibleEnemy(from: player.pos, team: .player) {
                let d = distance(player.pos, tgt.pos) - tgt.radius
                if d <= player.range + 46 {
                    performBasicAttack(attacker: player, target: tgt)
                }
            }
        }
    }

    func effectiveSpeed(_ u: UnitState) -> CGFloat {
        var s = u.speed
        if u.slowTimer > 0 && u.unstoppableTimer <= 0 { s *= 0.72 }
        if u.speedBoostTimer > 0 || u.berserkTimer > 0 || u.stealthTimer > 0 { s *= 1.32 }
        if u.dharmaFormTimer > 0 { s *= 1.25 }
        if u.dragonRageTimer > 0 { s *= 1.25 }
        return s
    }

    private func stepUnitPhysics(_ u: UnitState, dt: Double) {
        guard !u.dead else { return }
        for i in 0..<4 where u.cds[i] > 0 {
            let cdRate: Double = (u.def.id == .cuuMaTri && u.dharmaFormTimer > 0 && i < 3) ? 1.54 : ((u.def.id == .tieuPhong && u.dragonRageTimer > 0 && i == 0) ? 1.54 : 1.0)
            u.cds[i] = max(0, u.cds[i] - dt * cdRate)
        }
        if u.aaTimer > 0 { u.aaTimer = max(0, u.aaTimer - dt) }
        if u.flashCd > 0 { u.flashCd = max(0, u.flashCd - dt) }
        if u.healCd > 0 { u.healCd = max(0, u.healCd - dt) }
        if u.parryCd > 0 { u.parryCd = max(0, u.parryCd - dt) }
        if u.parryTimer > 0 { u.parryTimer = max(0, u.parryTimer - dt) }
        if u.counterBuffTimer > 0 { u.counterBuffTimer = max(0, u.counterBuffTimer - dt) }
        if u.stunTimer > 0 { u.stunTimer = max(0, u.stunTimer - dt) }
        if u.freezeTimer > 0 { u.freezeTimer = max(0, u.freezeTimer - dt) }
        if u.slowTimer > 0 { u.slowTimer = max(0, u.slowTimer - dt) }
        if u.invulnTimer > 0 { u.invulnTimer = max(0, u.invulnTimer - dt) }
        if u.unstoppableTimer > 0 { u.unstoppableTimer = max(0, u.unstoppableTimer - dt) }
        if u.speedBoostTimer > 0 { u.speedBoostTimer = max(0, u.speedBoostTimer - dt) }
        if u.reflectTimer > 0 { u.reflectTimer = max(0, u.reflectTimer - dt) }
        if u.perfectDodgeTimer > 0 { u.perfectDodgeTimer = max(0, u.perfectDodgeTimer - dt) }
        if u.hitFlash > 0 { u.hitFlash = max(0, u.hitFlash - dt) }
        if u.attackAnim > 0 { u.attackAnim = max(0, u.attackAnim - dt) }
        if u.castPose > 0 { u.castPose = max(0, u.castPose - dt) }
        if u.stealthTimer > 0 { u.stealthTimer = max(0, u.stealthTimer - dt) }
        if u.stealthLockout > 0 { u.stealthLockout = max(0, u.stealthLockout - dt) }
        if u.dragonRageTimer > 0 { u.dragonRageTimer = max(0, u.dragonRageTimer - dt) }
        if u.orbitOrbsTimer > 0 { u.orbitOrbsTimer = max(0, u.orbitOrbsTimer - dt) }
        if u.dharmaFormTimer > 0 { u.dharmaFormTimer = max(0, u.dharmaFormTimer - dt) }
        if u.berserkTimer > 0 { u.berserkTimer = max(0, u.berserkTimer - dt) }
        if u.giantTimer > 0 { u.giantTimer = max(0, u.giantTimer - dt) }
        if u.tpQWindow > 0 {
            u.tpQWindow = max(0, u.tpQWindow - dt)
            if u.tpQWindow == 0 { u.tpQStage = 0 }
        }
        if u.shieldTimer > 0 {
            u.shieldTimer = max(0, u.shieldTimer - dt)
            if u.shieldTimer == 0 { u.shield = 0 }
        }
        if u.iceTimer > 0 {
            u.iceTimer = max(0, u.iceTimer - dt)
            if u.iceTimer == 0 { u.iceStacks = 0 }
        }
        if u.venomTimer > 0 {
            u.venomTimer = max(0, u.venomTimer - dt)
            if u.venomTimer == 0 { u.venomStacks = 0 }
        }

        // Qi regen
        let qiRegen: CGFloat = (u.team == .player && !u.isDuel) ? (9.5 * save.qiRegenMult) : 9.0
        u.qi = min(u.maxQi, u.qi + qiRegen * CGFloat(dt))

        // Dash / Pull / Free movement
        if u.dashActive {
            u.dashT += dt
            let f = min(1.0, u.dashT / max(0.05, u.dashDur))
            u.pos = CGPoint(
                x: u.dashStart.x + (u.dashEnd.x - u.dashStart.x) * CGFloat(f),
                y: u.dashStart.y + (u.dashEnd.y - u.dashStart.y) * CGFloat(f)
            )
            u.jumpZ = u.dashJumpPeak > 0 ? sin(CGFloat(f) * .pi) * u.dashJumpPeak : 0
            if f >= 1.0 {
                u.dashActive = false
                u.jumpZ = 0
                u.pos = clampToArena(u.pos)
            }
        } else if u.pullActive {
            u.pullT += dt
            let f = min(1.0, u.pullT / max(0.05, u.pullDur))
            u.pos = CGPoint(
                x: u.pullStart.x + (u.pullEnd.x - u.pullStart.x) * CGFloat(f),
                y: u.pullStart.y + (u.pullEnd.y - u.pullStart.y) * CGFloat(f)
            )
            if f >= 1.0 {
                u.pullActive = false
                u.pos = clampToArena(u.pos)
            }
        } else if u.stunTimer <= 0 && u.freezeTimer <= 0 {
            u.pos = clampToArena(CGPoint(x: u.pos.x + u.vel.x * CGFloat(dt), y: u.pos.y + u.vel.y * CGFloat(dt)))
        }
    }

    private func stepUnitActiveAbilities(_ u: UnitState, dt: Double) {
        guard !u.dead else { return }
        let foes = enemiesOf(u.team)

        // Hư Trúc [E] 3 Orbiting Yin-Yang Orbs: block enemy projectiles + slash nearby foes
        if u.orbitOrbsTimer > 0 {
            u.orbitHitTick -= dt
            for idx in stride(from: projectiles.count - 1, through: 0, by: -1) {
                let p = projectiles[idx]
                if p.team == u.team || p.isUlt { continue }
                if distance(p.pos, u.pos) <= 135 {
                    spawnEffect(kind: "shockwave", pos: p.pos, radius: 52, width: 6, colorHex: "#64ebbf", dur: 0.22)
                    projectiles.remove(at: idx)
                }
            }
            if u.orbitHitTick <= 0 {
                u.orbitHitTick = 0.42
                for f in foes where !f.dead && distance(u.pos, f.pos) <= 148 + f.radius {
                    _ = dealDamage(attacker: u, target: f, rawDmg: u.atk * 0.44, applyIce: true, colorHex: "#7cf5d0")
                }
            }
        }

        // Cưu Ma Trí [R] Dharma Form 3 Fire Wheels spinning
        if u.dharmaFormTimer > 0 {
            u.dharmaSpinTick -= dt
            if u.dharmaSpinTick <= 0 {
                u.dharmaSpinTick = 0.46
                for f in foes where !f.dead && distance(u.pos, f.pos) <= 220 + f.radius {
                    _ = dealDamage(attacker: u, target: f, rawDmg: u.atk * 0.56, colorHex: "#ff9a3c")
                }
                if let near = findNearestVisibleEnemy(from: u.pos, team: u.team) {
                    let a = angle(from: u.pos, to: near.pos)
                    let proj = ProjectileEntity(
                        kind: "flame_blade", team: u.team, ownerUid: u.uid,
                        pos: u.pos, vel: CGPoint(x: cos(a) * 620, y: sin(a) * 620),
                        radius: 16, dmg: u.atk * 0.72, colorHex: "#ff7a2b", life: 0.85
                    )
                    projectiles.append(proj)
                }
            }
        }

        // Du Thản Chi [Q] Living Frost-Venom Tether Chain
        if u.venomTetherTimer > 0, let tgtUid = u.venomTetherTargetUid, let tgt = findUnit(uid: tgtUid) {
            if tgt.dead || distance(u.pos, tgt.pos) > 490 {
                u.venomTetherTimer = 0
                u.venomTetherTargetUid = nil
            } else {
                u.venomTetherTimer -= dt
                u.venomTetherTick -= dt
                if u.venomTetherTick <= 0 {
                    u.venomTetherTick = 0.36
                    let dealt = dealDamage(attacker: u, target: tgt, rawDmg: u.atk * 0.48, applyVenom: true, colorHex: "#3cf0be")
                    if dealt > 0 {
                        u.hp = min(u.maxHp, u.hp + dealt * 0.24)
                    }
                }
                if u.venomTetherTimer <= 0 && !tgt.dead {
                    applyFreeze(tgt, dur: 0.62)
                    spawnFloater(pos: CGPoint(x: tgt.pos.x, y: tgt.pos.y + 44), text: "❄ XÍCH ĐÓNG BĂNG!", colorHex: "#7efce0", size: 16, crit: true)
                    u.venomTetherTargetUid = nil
                }
            }
        }
    }

    // MARK: - Basic Attacks & Combat Damage Pipeline

    func performBasicAttack(attacker: UnitState, target: UnitState) {
        guard !attacker.dead, !target.dead else { return }
        attacker.facing = angle(from: attacker.pos, to: target.pos)
        let spdMult: Double = attacker.berserkTimer > 0 ? 1.28 : 1.0
        attacker.aaTimer = attacker.aaCd / spdMult
        attacker.attackAnim = 0.22

        // Breaking Đoàn Dự stealth triggers ambush crit + 2 homing blades
        let ambush = attacker.def.id == .doanDu && (attacker.stealthTimer > 0 || attacker.stealthAmbushReady)
        if ambush {
            attacker.stealthTimer = 0
            attacker.stealthAmbushReady = false
            attacker.stealthLockout = 1.0
        }

        let isRanged = attacker.range >= 200
        if isRanged {
            let a = attacker.facing
            let spd: CGFloat = 760
            let mult: CGFloat = (attacker.def.id == .doanDu && attacker.empNextAA) ? 1.45 : 1.0
            let proj = ProjectileEntity(
                kind: "aa_bolt", team: attacker.team, ownerUid: attacker.uid,
                pos: CGPoint(x: attacker.pos.x + cos(a) * 24, y: attacker.pos.y + sin(a) * 24),
                vel: CGPoint(x: cos(a) * spd, y: sin(a) * spd),
                radius: 10, dmg: attacker.atk * mult, colorHex: attacker.def.col.aura, life: 0.85
            )
            proj.applyIce = attacker.def.id == .huTruc
            proj.applyDragon = attacker.def.id == .tieuPhong
            proj.applyStar = attacker.def.id == .moDungPhuc
            projectiles.append(proj)

            if attacker.def.id == .doanDu && attacker.empNextAA {
                attacker.empNextAA = false
                attacker.cds[0] = max(0, attacker.cds[0] - 0.5)
                let p2 = ProjectileEntity(
                    kind: "aa_bolt", team: attacker.team, ownerUid: attacker.uid,
                    pos: CGPoint(x: attacker.pos.x + cos(a + 0.14) * 22, y: attacker.pos.y + sin(a + 0.14) * 22),
                    vel: CGPoint(x: cos(a + 0.08) * spd, y: sin(a + 0.08) * spd),
                    radius: 9, dmg: attacker.atk * 0.65, colorHex: "#baf2ff", life: 0.85
                )
                p2.homingUid = target.uid
                projectiles.append(p2)
            }
            if ambush {
                for off in [-0.28, 0.28] as [CGFloat] {
                    let b = ProjectileEntity(
                        kind: "sword_wave", team: attacker.team, ownerUid: attacker.uid,
                        pos: attacker.pos, vel: CGPoint(x: cos(a + off) * 780, y: sin(a + off) * 780),
                        radius: 11, dmg: attacker.atk * 0.72, colorHex: "#7cf5ff", life: 0.9
                    )
                    b.homingUid = target.uid
                    projectiles.append(b)
                }
                spawnFloater(pos: CGPoint(x: attacker.pos.x, y: attacker.pos.y + 44), text: "⚔ PHÁ ẨN THÂN!", colorHex: "#8af4ff", size: 16, crit: true)
            }
            WuxiaAudioEngine.shared.play("sword")
        } else {
            let dealt = dealDamage(
                attacker: attacker, target: target, rawDmg: attacker.atk,
                isBasic: true, forceCrit: ambush,
                applyDragon: attacker.def.id == .tieuPhong,
                applyIce: attacker.def.id == .huTruc,
                applyStar: attacker.def.id == .moDungPhuc,
                applyVenom: attacker.def.id == .duThanChi
            )
            if attacker.def.id == .duThanChi && attacker.berserkTimer > 0 && dealt > 0 {
                attacker.hp = min(attacker.maxHp, attacker.hp + dealt * (attacker.isDuel ? 0.11 : 0.135))
            }
            spawnEffect(kind: "slash", pos: target.pos, radius: 52, width: 10, angle: attacker.facing, colorHex: attacker.def.col.glow, dur: 0.18)
            WuxiaAudioEngine.shared.play("slash")
        }
    }

    @discardableResult
    func dealDamage(
        attacker: UnitState?,
        target: UnitState,
        rawDmg: CGFloat,
        isBasic: Bool = false,
        forceCrit: Bool = false,
        noCrit: Bool = false,
        applyDragon: Bool = false,
        applyIce: Bool = false,
        applyStar: Bool = false,
        applySwallow: Bool = false,
        applyVenom: Bool = false,
        stun: Double = 0,
        freeze: Double = 0,
        volleyId: String? = nil,
        colorHex: String? = nil
    ) -> CGFloat {
        guard !target.dead else { return 0 }

        // Parry check
        if target.parryTimer > 0 {
            target.parryTimer = 0
            target.counterBuffTimer = 2.6
            target.shield = max(target.shield, 120)
            target.shieldTimer = max(target.shieldTimer, 2.0)
            spawnEffect(kind: "shockwave", pos: target.pos, radius: 105, width: 12, colorHex: "#98f5ff", dur: 0.34)
            spawnFloater(pos: CGPoint(x: target.pos.x, y: target.pos.y + 44), text: "✦ ĐỠ ĐÒN HOÀN HẢO!", colorHex: "#98f5ff", size: 18, crit: true)
            WuxiaAudioEngine.shared.play("reflect")
            HapticEngine.shared.reflect()
            return 0
        }

        // Invulnerability / Perfect Dodge
        if target.invulnTimer > 0 {
            if target.perfectDodgeTimer > 0 {
                target.perfectDodgeTimer = 0
                target.counterBuffTimer = 2.4
                if target.def.id == .doanDu {
                    target.stealthTimer = max(target.stealthTimer, 0.8)
                    target.cds[1] *= 0.5
                    spawnFloater(pos: CGPoint(x: target.pos.x, y: target.pos.y + 44), text: "☯ LĂNG BA HOÀN MỸ!", colorHex: "#8af4ff", size: 16, crit: true)
                } else {
                    spawnFloater(pos: CGPoint(x: target.pos.x, y: target.pos.y + 44), text: "⚡ NÉ HOÀN HẢO!", colorHex: "#8af4ff", size: 16, crit: true)
                }
                HapticEngine.shared.reflect()
            } else {
                spawnFloater(pos: CGPoint(x: target.pos.x, y: target.pos.y + 32), text: "MIỄN THƯƠNG", colorHex: "#8cefff", size: 13, crit: false)
            }
            return 0
        }

        let isDuelHit = target.isDuel || (attacker?.isDuel ?? false)
        var crit = forceCrit
        if !crit && !noCrit, let atk = attacker, (atk.team == .player || atk.isDuel) {
            let cc = atk.isDuel ? 0.12 : save.critChance
            if Double.random(in: 0..<1) < cc { crit = true }
        }
        var mult: CGFloat = crit ? (isDuelHit ? 1.35 : 1.48) : 1.0

        if let atk = attacker, atk.counterBuffTimer > 0 {
            mult *= isDuelHit ? 1.28 : 1.38
            atk.counterBuffTimer = 0
            crit = true
        }

        // Tiêu Phong low-HP rage scaling
        var tpMissing: CGFloat = 0
        if let atk = attacker, atk.def.id == .tieuPhong {
            tpMissing = min(0.8, max(0, 1.0 - atk.hp / max(1, atk.maxHp)))
            mult *= 1.0 + tpMissing * (isDuelHit ? 0.195 : 0.25)
        }

        // Basic attack style passives
        if let atk = attacker, isBasic && !atk.dead {
            switch atk.def.id {
            case .huTruc where target.iceStacks > 0:
                mult *= 1.0 + 0.045 * CGFloat(min(5, target.iceStacks))
            case .moDungBac:
                if let sw = target.swallow, sw.until > time {
                    mult *= 1.0 + 0.25 * CGFloat(sw.count)
                    atk.cds[0] = max(0, atk.cds[0] - 0.30)
                }
            case .tieuVienSon:
                atk.ironHits = (atk.ironHits + 1) % 3
                if atk.ironHits == 0 {
                    mult *= 1.85
                    atk.cds[1] = max(0, atk.cds[1] - 0.96)
                    atk.hp = min(atk.maxHp, atk.hp + atk.maxHp * (isDuelHit ? 0.018 : 0.0255))
                    spawnEffect(kind: "shockwave", pos: target.pos, radius: 90, width: 10, colorHex: "#ff8432", dur: 0.34)
                }
            case .thienSonDongLao:
                if let p = target.petals, p.until > time {
                    mult *= 1.0 + 0.15 * CGFloat(p.count)
                    atk.cds[2] = max(0, atk.cds[2] - 0.35)
                    target.slowTimer = max(target.slowTimer, 0.65)
                }
            case .lyThuThuy:
                if let m = atk.mirror, m.until > time, distance(m.pos, target.pos) < 480 {
                    mult *= 1.53
                    atk.cds[0] = max(0, atk.cds[0] - 0.27)
                    spawnEffect(kind: "star_thread", pos: m.pos, endPos: target.pos, width: 10, colorHex: "#68dccc", dur: 0.24)
                }
            default:
                break
            }
        }

        if isDuelHit { mult *= 0.88 }
        if target.isBoss && target.team == .enemy && target.stunTimer <= 0 && target.freezeTimer <= 0 {
            mult *= 0.82
        }
        if let vId = volleyId, (target.isBoss || target.isDuel) {
            let prev = target.volleyHits[vId] ?? 0
            target.volleyHits[vId] = prev + 1
            if prev >= 1 { mult *= target.isDuel ? 0.52 : 0.44 }
        }

        var dmg = max(1, round(rawDmg * mult))

        // Mộ Dung Phục [E] & Mộ Dung Bác [R Ultimate] Đẩu Chuyển Tinh Di Counter-Stance Absorption!
        if (target.def.id == .moDungPhuc || target.def.id == .moDungBac) && target.reflectTimer > 0 {
            let isMdb = target.def.id == .moDungBac
            let absorbRatio: CGFloat = isMdb ? (target.isDuel ? 0.26 : 0.48) : 0.41
            let absorbed = round(dmg * absorbRatio)
            dmg = max(1, dmg - absorbed)
            let cap: CGFloat = target.isDuel ? (isMdb ? 165 : 400) : (isMdb ? 850 : 920)
            target.reflectDamageStored = min(cap, target.reflectDamageStored + absorbed)
            spawnEffect(kind: "shockwave", pos: target.pos, radius: 74, width: 7, colorHex: isMdb ? "#d2a6ff" : "#b4ceff", dur: 0.24)
        }

        // Shield absorption
        let hadShield = target.shield > 0
        var rem = dmg
        if target.shield > 0 {
            let abs = min(target.shield, rem)
            target.shield -= abs
            rem -= abs
        }
        if hadShield && target.shield <= 0 {
            spawnFloater(pos: CGPoint(x: target.pos.x, y: target.pos.y + 52), text: "✦ PHÁ KHIÊN!", colorHex: "#fff5b8", size: 15, crit: true)
        }

        target.hp = max(0, target.hp - rem)
        target.hitFlash = 0.18

        let textColor = colorHex ?? (target.uid == player.uid ? "#ff6959" : (crit ? "#ffe159" : "#fff5de"))
        spawnFloater(
            pos: CGPoint(x: target.pos.x + CGFloat.random(in: -14...14), y: target.pos.y + (target.isBoss ? 54 : 38)),
            text: (crit ? "✦ -" : "-") + "\(Int(dmg))",
            colorHex: textColor,
            size: crit ? 20 : 15,
            crit: crit
        )

        if attacker?.uid == player.uid {
            dmgDealt += dmg
            HapticEngine.shared.hit(crit: crit)
            if crit { screenShake = max(screenShake, 5) }
        }

        // Omnivamp & Hero Stack Passives
        if let atk = attacker, !atk.dead {
            let baseVamp: CGFloat = atk.isDuel ? 0.03 : save.omnivamp
            let vamp = round(dmg * (baseVamp + tpMissing * (isDuelHit ? 0.09 : 0.15)))
            if vamp > 0 { atk.hp = min(atk.maxHp, atk.hp + vamp) }

            if atk.def.id == .tieuPhong && applyDragon && !target.dead {
                target.dragonStacks += 1
                if target.dragonBurstUntil > time { target.dragonStacks = min(2, target.dragonStacks) }
                if target.dragonStacks >= 3 {
                    target.dragonBurstUntil = time + (isDuelHit ? 1.38 : 1.05)
                    target.dragonStacks = 0
                    let burst = round((atk.atk * 0.84 + min(125, target.maxHp * 0.015)) * (isDuelHit ? 0.88 : 1.0))
                    target.hp = max(0, target.hp - burst)
                    let heal = round(atk.maxHp * (isDuelHit ? 0.019 : 0.026))
                    atk.hp = min(atk.maxHp, atk.hp + heal)
                    spawnEffect(kind: "seal_stamp", pos: target.pos, radius: 90, colorHex: "#ffe378", text: "龍", dur: 0.65)
                    spawnFloater(pos: CGPoint(x: target.pos.x, y: target.pos.y + 56), text: "LONG HỒN -\(Int(burst))!", colorHex: "#ffdf5e", size: 19, crit: true)
                    WuxiaAudioEngine.shared.play("crit")
                }
            }

            if atk.def.id == .huTruc && applyIce && !target.dead {
                target.iceStacks = min(5, target.iceStacks + 1)
                target.iceTimer = 6.5
                target.slowTimer = max(target.slowTimer, 2.2)
            }

            if atk.def.id == .moDungBac && applySwallow && !target.dead {
                let prev = (target.swallow != nil && target.swallow!.until > time) ? target.swallow!.count : 0
                let next = min(2, prev + 1)
                target.swallow = TimedStacks(count: next, until: time + 5.0)
                spawnFloater(pos: CGPoint(x: target.pos.x, y: target.pos.y + 44), text: "Yến Ấn ×\(next)", colorHex: "#bd8aff", size: 14, crit: false)
            }

            if atk.def.id == .moDungPhuc && applyStar && !target.dead {
                atk.starStacks += 1
                if atk.starBurstUntil > time { atk.starStacks = min(2, atk.starStacks) }
                if atk.starStacks >= 3 {
                    atk.starBurstUntil = time + 1.3
                    atk.starStacks = 0
                    let burst = round(atk.atk * 0.92)
                    target.hp = max(0, target.hp - burst)
                    atk.qi = min(atk.maxQi, atk.qi + 18)
                    atk.speedBoostTimer = max(atk.speedBoostTimer, 1.5)
                    spawnFloater(pos: CGPoint(x: target.pos.x, y: target.pos.y + 52), text: "✦ HÀN TINH -\(Int(burst))!", colorHex: "#c8dcff", size: 17, crit: true)
                }
            }

            if atk.def.id == .duThanChi && applyVenom && !target.dead {
                target.venomStacks = min(4, target.venomStacks + 1)
                target.venomTimer = 5.5
                target.slowTimer = max(target.slowTimer, 1.5)
                if target.venomStacks >= 4 && target.venomFreezeUntil <= time {
                    target.venomStacks = 0
                    target.venomFreezeUntil = time + (isDuelHit ? 2.15 : 1.5)
                    applyFreeze(target, dur: 0.72)
                    let burst = round(atk.atk * 0.95)
                    target.hp = max(0, target.hp - burst)
                    atk.hp = min(atk.maxHp, atk.hp + round(atk.maxHp * (isDuelHit ? 0.024 : 0.032)))
                    spawnFloater(pos: CGPoint(x: target.pos.x, y: target.pos.y + 56), text: "❄ BĂNG TẰM NỔ -\(Int(burst))!", colorHex: "#5cf7cc", size: 18, crit: true)
                }
            }
        }

        if stun > 0 { applyStun(target, dur: stun) }
        if freeze > 0 { applyFreeze(target, dur: freeze) }

        // Boss 3-Phase transitions
        if target.isBoss && target.hp > 0 {
            let ratio = target.hp / max(1, target.maxHp)
            if target.bossPhase == 1 && ratio <= 0.66 {
                target.bossPhase = 2
                target.shield = max(target.shield, target.maxHp * 0.08)
                target.shieldTimer = 4.0
                let line = StoryCatalog.bossBanter[target.def.id]?.p2 ?? "Giai đoạn 2 — Toàn lực khai chiến!"
                announce("\(target.name) • GIAI ĐOẠN II", sub: line)
                WuxiaAudioEngine.shared.play("ult")
            } else if target.bossPhase == 2 && ratio <= 0.33 {
                target.bossPhase = 3
                target.shield = max(target.shield, target.maxHp * 0.11)
                target.shieldTimer = 4.5
                let line = StoryCatalog.bossBanter[target.def.id]?.p3 ?? "Giai đoạn 3 — Tuyệt học tối thượng!"
                announce("\(target.name) • CUỒNG BẠO!", sub: line)
                WuxiaAudioEngine.shared.play("ult")
            }
        }

        if target.hp <= 0 {
            target.dead = true
            spawnEffect(kind: "shockwave", pos: target.pos, radius: 130, width: 14, colorHex: "#ffe178", dur: 0.5)
            WuxiaAudioEngine.shared.play("ko")
            screenShake = max(screenShake, 12)
        }

        return dmg
    }

    func applyStun(_ u: UnitState, dur: Double) {
        guard !u.dead, u.unstoppableTimer <= 0, u.invulnTimer <= 0 else { return }
        let d = u.isBoss ? dur * 0.55 : dur
        u.stunTimer = max(u.stunTimer, d)
    }

    func applyFreeze(_ u: UnitState, dur: Double) {
        guard !u.dead, u.unstoppableTimer <= 0, u.invulnTimer <= 0 else { return }
        let d = u.isBoss ? dur * 0.55 : dur
        u.freezeTimer = max(u.freezeTimer, d)
    }

    // MARK: - Projectiles (Including Mộ Dung Bác PRO MAX Ultimate Đẩu Chuyển Tinh Di!)

    private func updateProjectiles(dt: Double) {
        for i in stride(from: projectiles.count - 1, through: 0, by: -1) {
            let p = projectiles[i]
            p.t += dt
            if p.t >= p.life {
                projectiles.remove(at: i)
                continue
            }

            // Boomerang return logic (Hư Trúc Q / Lý Thu Thủy Q)
            if p.boomerang && !p.boomerangReturning && p.t >= p.boomerangTurnT {
                p.boomerangReturning = true
                p.hitUids.removeAll()
                p.dmg *= 1.25
                p.homingUid = p.ownerUid
            }

            // Homing guidance
            if let hUid = p.homingUid, let hTgt = findUnit(uid: hUid), !hTgt.dead {
                let spd = max(320, hypot(p.vel.x, p.vel.y))
                let desired = angle(from: p.pos, to: hTgt.pos)
                let cur = atan2(p.vel.y, p.vel.x)
                var diff = desired - cur
                while diff > .pi { diff -= .pi * 2 }
                while diff < -.pi { diff += .pi * 2 }
                let turn = max(-9.5 * CGFloat(dt), min(9.5 * CGFloat(dt), diff))
                let nextA = cur + turn
                p.vel = CGPoint(x: cos(nextA) * spd, y: sin(nextA) * spd)
                if p.boomerangReturning && distance(p.pos, hTgt.pos) <= 34 {
                    hTgt.qi = min(hTgt.maxQi, hTgt.qi + 10)
                    projectiles.remove(at: i)
                    continue
                }
            }

            p.pos.x += p.vel.x * CGFloat(dt)
            p.pos.y += p.vel.y * CGFloat(dt)

            if p.leavePool {
                p.poolTick -= dt
                if p.poolTick <= 0 {
                    p.poolTick = 0.22
                    decals.append(HazardDecal(kind: "venom_pool", team: p.team, ownerUid: p.ownerUid, pos: p.pos, radius: 52, colorHex: "#3cf0be", dmgPerTick: p.dmg * 0.22, tickInterval: 0.45, dur: 2.2))
                }
            }

            if !p.boomerang && !p.isWormUlt && (p.pos.x < 30 || p.pos.x > arena.width - 30 || p.pos.y < 30 || p.pos.y > arena.height - 30) {
                projectiles.remove(at: i)
                continue
            }

            // Target collision & Đẩu Chuyển Tinh Di Reflection!
            let targets = enemiesOf(p.team)
            var destroyed = false
            for tgt in targets {
                if tgt.dead || p.hitUids.contains(tgt.uid) { continue }
                let hitBody = distance(p.pos, tgt.pos) <= p.radius + tgt.radius
                let mdbReflectReady = !tgt.isDuel || (tgt.starField?.reflected ?? 0) < 2
                let isMdbUltActive = tgt.def.id == .moDungBac && tgt.reflectTimer > 0 && mdbReflectReady
                let hitMdbAura = !hitBody && isMdbUltActive && !p.reflected && distance(p.pos, tgt.pos) <= p.radius + 66
                let origOwner = findUnit(uid: p.ownerUid)
                let awayFromShooter = origOwner == nil || distance(p.pos, origOwner!.pos) >= 115
                let hitMdbStarField: Bool = {
                    guard !hitBody, !hitMdbAura, isMdbUltActive, !p.reflected, awayFromShooter,
                          let sf = tgt.starField, sf.until > time else { return false }
                    return distance(p.pos, sf.pos) <= p.radius + sf.radius
                }()

                if hitBody || hitMdbAura || hitMdbStarField {
                    let canReflect = !p.reflected && (isMdbUltActive || (tgt.def.id != .moDungBac && tgt.reflectTimer > 0 && !p.isUlt && p.kind != "dragon_ult"))
                    if canReflect {
                        p.reflected = true
                        p.team = tgt.team
                        p.ownerUid = tgt.uid
                        let isMdb = tgt.def.id == .moDungBac
                        let spdBoost: CGFloat = isMdb ? 1.32 : 1.24
                        p.vel = CGPoint(x: -p.vel.x * spdBoost, y: -p.vel.y * spdBoost)
                        let refMult: CGFloat = isMdb
                            ? (tgt.isDuel ? 0.85 : (tgt.team == .player ? 2.0 : 0.42))
                            : (tgt.isDuel ? 1.05 : (tgt.team == .player ? 1.68 : 0.35))
                        let rawRef = round(p.dmg * refMult)
                        p.dmg = isMdb ? min(tgt.isDuel ? 175 : 950, rawRef) : rawRef
                        p.colorHex = isMdb ? "#e2b4ff" : "#a8c4ff"
                        p.hitUids.removeAll()
                        p.life = p.t + (isMdb ? 1.15 : 0.9)

                        if isMdb {
                            tgt.starField?.reflected += 1
                            p.applySwallow = true
                            p.volleyId = "mdb_ref_\(tgt.uid)_\(Int((tgt.starField?.until ?? time) * 10))"
                            if let orig = origOwner, !orig.dead, orig.stealthTimer <= 0 {
                                p.homingUid = orig.uid
                            }
                            let cap: CGFloat = tgt.isDuel ? 165 : 850
                            tgt.reflectDamageStored = min(cap, tgt.reflectDamageStored + round(p.dmg * 0.25))
                        } else if tgt.def.id == .moDungPhuc {
                            tgt.starStacks = min(3, tgt.starStacks + 1)
                            tgt.cds[0] = max(0, tgt.cds[0] - 0.8)
                            let cap: CGFloat = tgt.isDuel ? 400 : 920
                            tgt.reflectDamageStored = min(cap, tgt.reflectDamageStored + round(p.dmg * 0.3))
                        }

                        if time - tgt.lastReflectPop > 0.36 {
                            tgt.lastReflectPop = time
                            if isMdb { tgt.cds[0] = max(0, tgt.cds[0] - 0.5) }
                            let rx = hitMdbStarField ? p.pos : tgt.pos
                            spawnEffect(kind: "shockwave", pos: rx, radius: isMdb ? 115 : 95, width: isMdb ? 12 : 8, colorHex: p.colorHex, dur: 0.34)
                            spawnFloater(pos: CGPoint(x: rx.x, y: rx.y + 38), text: "🪞 ĐẨU CHUYỂN TINH DI!", colorHex: isMdb ? "#ffe49e" : "#b8d4ff", size: 17, crit: true)
                            WuxiaAudioEngine.shared.play("reflect")
                            HapticEngine.shared.reflect()
                        }
                        break
                    }

                    guard hitBody else { continue }
                    p.hitUids.insert(tgt.uid)
                    let owner = findUnit(uid: p.ownerUid)
                    let dealt = dealDamage(
                        attacker: owner, target: tgt, rawDmg: p.dmg,
                        isBasic: p.kind == "aa_bolt" && !p.reflected,
                        applyDragon: p.applyDragon, applyIce: p.applyIce,
                        applyStar: p.applyStar, applySwallow: p.applySwallow,
                        applyVenom: p.applyVenom, stun: p.stunDur,
                        volleyId: p.volleyId, colorHex: p.colorHex
                    )
                    if p.knockbackDist > 0 && !tgt.dead && tgt.unstoppableTimer <= 0 {
                        let ka = atan2(p.vel.y, p.vel.x)
                        pullUnit(tgt, to: CGPoint(x: tgt.pos.x + cos(ka) * p.knockbackDist, y: tgt.pos.y + sin(ka) * p.knockbackDist), dur: 0.12)
                    }
                    if p.lifestealPct > 0, let ow = owner, !ow.dead, dealt > 0 {
                        ow.hp = min(ow.maxHp, ow.hp + round(dealt * p.lifestealPct))
                    }
                    if p.onHitReduceW > 0, let ow = owner, !ow.dead {
                        ow.cds[1] = max(0, ow.cds[1] - p.onHitReduceW)
                    }
                    if p.attachTether, let ow = owner, !ow.dead, !tgt.dead {
                        ow.venomTetherTargetUid = tgt.uid
                        ow.venomTetherTimer = 2.2
                        ow.venomTetherTick = 0.2
                        spawnFloater(pos: CGPoint(x: tgt.pos.x, y: tgt.pos.y + 42), text: "⛓ XÍCH BĂNG TẰM!", colorHex: "#5cf7cc", size: 15, crit: true)
                    }
                    if !p.pierce {
                        destroyed = true
                        break
                    }
                }
            }
            if destroyed { projectiles.remove(at: i) }
        }
    }

    private func updateDecals(dt: Double) {
        for i in stride(from: decals.count - 1, through: 0, by: -1) {
            let d = decals[i]
            d.t += dt
            if d.t >= d.dur {
                decals.remove(at: i)
                continue
            }
            if d.grantsStealthToOwner, let ow = findUnit(uid: d.ownerUid), !ow.dead, ow.stealthLockout <= 0 {
                if distance(ow.pos, d.pos) <= d.radius {
                    ow.stealthTimer = max(ow.stealthTimer, 0.35)
                    ow.stealthAmbushReady = true
                }
            }
            d.tickAcc += dt
            if d.tickAcc >= d.tickInterval {
                d.tickAcc = 0
                let owner = findUnit(uid: d.ownerUid)
                for f in enemiesOf(d.team) where !f.dead && distance(f.pos, d.pos) <= d.radius + f.radius {
                    _ = dealDamage(attacker: owner, target: f, rawDmg: d.dmgPerTick, noCrit: true, applyVenom: d.kind == "venom_pool", colorHex: d.colorHex)
                    if d.slowDur > 0 { f.slowTimer = max(f.slowTimer, d.slowDur) }
                    if d.pullStrength > 0 && f.unstoppableTimer <= 0 {
                        let a = angle(from: f.pos, to: d.pos)
                        f.pos = clampToArena(CGPoint(x: f.pos.x + cos(a) * d.pullStrength, y: f.pos.y + sin(a) * d.pullStrength))
                    }
                }
            }
        }
    }

    private func updateVisuals(dt: Double) {
        for i in stride(from: effects.count - 1, through: 0, by: -1) {
            effects[i].t += dt
            if effects[i].t >= effects[i].dur { effects.remove(at: i) }
        }
        for i in stride(from: floaters.count - 1, through: 0, by: -1) {
            floaters[i].t += dt
            floaters[i].pos.y += CGFloat(dt) * 34
            if floaters[i].t >= floaters[i].dur { floaters.remove(at: i) }
        }
    }

    // MARK: - AI Controllers (Minion, 3-Phase Boss, 10-Hero Solo Duelist)

    private func stepMinionAI(_ m: UnitState, dt: Double) {
        guard !player.dead, m.stunTimer <= 0, m.freezeTimer <= 0, !m.pullActive else {
            m.vel = .zero; m.moving = false; return
        }
        let d = distance(m.pos, player.pos)
        let blind = player.stealthTimer > 0 && d > 130
        if blind { m.vel = .zero; m.moving = false; return }
        let a = angle(from: m.pos, to: player.pos)
        m.facing = a
        if d > m.range + player.radius {
            let s = effectiveSpeed(m)
            m.vel = CGPoint(x: cos(a) * s, y: sin(a) * s)
            m.moving = true
        } else {
            m.vel = .zero
            m.moving = false
            if m.aaTimer <= 0 { performBasicAttack(attacker: m, target: player) }
        }
    }

    private func stepBossAI(_ b: UnitState, dt: Double) {
        guard !player.dead, b.stunTimer <= 0, b.freezeTimer <= 0, !b.pullActive else {
            b.vel = .zero; b.moving = false; return
        }
        let d = distance(b.pos, player.pos)
        let blind = player.stealthTimer > 0 && d > 130
        if blind { b.vel = .zero; b.moving = false; return }

        let a = angle(from: b.pos, to: player.pos)
        b.facing = a
        let desiredDist = max(125, b.range * 0.85)
        if d > desiredDist + 24 {
            let s = effectiveSpeed(b)
            b.vel = CGPoint(x: cos(a) * s, y: sin(a) * s)
            b.moving = true
        } else {
            let strafe = sin(time * 1.9) * 0.55
            let s = effectiveSpeed(b) * 0.55
            b.vel = CGPoint(x: -sin(a) * strafe * s, y: cos(a) * strafe * s)
            b.moving = true
            if b.aaTimer <= 0 && d <= b.range + player.radius + 26 {
                performBasicAttack(attacker: b, target: player)
            }
        }

        b.aiMoveCd -= dt
        if b.aiMoveCd <= 0 && !b.def.bossMoves.isEmpty {
            let diff = ChampionCatalog.difficulties[save.difficulty] ?? ChampionCatalog.difficulties[.caoThu]!
            let phaseSpeedup: Double = b.bossPhase == 3 ? 0.72 : (b.bossPhase == 2 ? 0.86 : 1.0)
            b.aiMoveCd = max(1.9, 3.3 * diff.cdMult * phaseSpeedup)
            let move = b.def.bossMoves[b.aiMoveIndex % b.def.bossMoves.count]
            b.aiMoveIndex += 1
            BattleSkillDispatcher.castBossMove(engine: self, boss: b, move: move, target: player)
        }
    }

    private func stepDuelOpponentAI(_ foe: UnitState, dt: Double) {
        guard !player.dead, !foe.dashActive, !foe.pullActive else {
            foe.vel = .zero; foe.moving = false; return
        }
        if foe.stunTimer > 0 || foe.freezeTimer > 0 {
            // Try W cleanse if gallery/cleanse champion
            if foe.cds[1] <= 0 && [.moDungBac, .tieuVienSon, .thienSonDongLao, .lyThuThuy].contains(foe.def.id) {
                _ = BattleSkillDispatcher.castSkill(engine: self, caster: foe, skillIndex: 1, aimPoint: player.pos)
            }
            foe.vel = .zero; foe.moving = false; return
        }

        let d = distance(foe.pos, player.pos)
        let blind = player.stealthTimer > 0 && d > 130
        if blind { foe.vel = .zero; foe.moving = false; return }

        let a = angle(from: foe.pos, to: player.pos)
        foe.facing = a
        let ideal = foe.range * 0.92
        let walk: CGFloat = d > ideal + 24 ? 1 : (d < ideal - 34 ? -0.65 : 0)
        let strafe: CGFloat = sin(time * 2.3) * 0.72
        let spd = effectiveSpeed(foe)
        let norm = max(1, hypot(walk, strafe))
        let dx = cos(a), dy = sin(a)
        foe.vel = CGPoint(x: (dx * walk - dy * strafe) * spd / norm, y: (dy * walk + dx * strafe) * spd / norm)
        foe.moving = true

        if foe.aaTimer <= 0 && d <= foe.range + player.radius + 22 {
            performBasicAttack(attacker: foe, target: player)
        }

        foe.aiDecisionTimer -= dt
        if foe.aiDecisionTimer <= 0 {
            foe.aiDecisionTimer = 0.34
            if foe.hp < foe.maxHp * 0.45 && foe.healCd <= 0 {
                foe.hp = min(foe.maxHp, foe.hp + round(foe.maxHp * 0.145))
                foe.healCd = 16.0
                spawnFloater(pos: CGPoint(x: foe.pos.x, y: foe.pos.y + 42), text: "💚 HỒI MÁU", colorHex: "#62f5a8", size: 15, crit: false)
                return
            }
            let order = [3, 2, 0, 1]
            for idx in order where idx < foe.def.skills.count && foe.cds[idx] <= 0 {
                let sk = foe.def.skills[idx]
                let reach = sk.aim == .selfCast ? max(sk.range, 260) : sk.range
                if d <= reach + 24 {
                    if BattleSkillDispatcher.castSkill(engine: self, caster: foe, skillIndex: idx, aimPoint: player.pos) {
                        return
                    }
                }
            }
        }
    }

    // MARK: - Match Progress & HUD

    private func checkMatchProgress() {
        if player.dead {
            // Auto-switch to living party teammate if available
            if let aliveIdx = partyUnits.firstIndex(where: { !$0.dead }) {
                switchPartyHero(to: aliveIdx)
                return
            }
            finishMatch(won: false)
            return
        }

        let livingEnemies = enemies.filter { !$0.dead }
        if livingEnemies.isEmpty {
            if case .story = mode, currentWaveIndex == 0 {
                spawnStoryWave(1)
            } else {
                finishMatch(won: true)
            }
        }
    }

    private func finishMatch(won: Bool) {
        guard !finished else { return }
        finished = true
        victory = won
        var reward = 0
        if won {
            let diff = ChampionCatalog.difficulties[save.difficulty] ?? ChampionCatalog.difficulties[.caoThu]!
            switch mode {
            case .story:
                reward = Int(Double(chapter?.reward ?? 180) * diff.rewardMult)
            case .freeBoss:
                reward = Int(220.0 * diff.rewardMult)
            case .soloDuel:
                reward = 150
            }
        }
        HapticEngine.shared.victory(won)
        announce(won ? "CHIẾN THẮNG OANH LIỆT!" : "THẤT BẠI — TÁI CHIẾN!", sub: won ? "Nhận +\(reward) Chân Khí" : "Hãy nâng Kinh Mạch & tập né chiêu")
        publishHud(force: true, reward: reward)
        onMatchComplete?(won, reward)
    }

    func publishHud(force: Bool, reward: Int = 0) {
        var snap = BattleHudSnapshot()
        snap.heroId = player.def.id
        snap.heroName = player.name
        snap.heroSeal = player.def.seal
        snap.heroAuraHex = player.def.col.aura
        snap.hp = player.hp
        snap.maxHp = player.maxHp
        snap.shield = player.shield
        snap.qi = player.qi
        snap.maxQi = player.maxQi
        snap.cds = player.cds
        snap.maxCds = player.def.skills.map { max(0.5, $0.cd * (player.isDuel ? 1.0 : save.cdMult)) }
        snap.flashCd = player.flashCd
        snap.healCd = player.healCd
        snap.parryCd = player.parryCd
        snap.skills = player.def.skills
        snap.isStealthed = player.stealthTimer > 0
        snap.isReflecting = player.reflectTimer > 0
        snap.isStunned = player.stunTimer > 0 || player.freezeTimer > 0
        snap.passiveStatus = buildPassiveText(player)

        if let mainFoe = enemies.first(where: { !$0.dead && ($0.isBoss || $0.isDuel) }) ?? enemies.first(where: { !$0.dead }) {
            snap.bossVisible = mainFoe.isBoss || mainFoe.isDuel
            snap.bossName = mainFoe.name
            snap.bossSeal = mainFoe.def.seal
            snap.bossRole = mainFoe.def.role
            snap.bossHp = mainFoe.hp
            snap.bossMaxHp = mainFoe.maxHp
            snap.bossShield = mainFoe.shield
            snap.bossPhase = mainFoe.bossPhase
            snap.bossAuraHex = mainFoe.def.col.aura
        }

        switch mode {
        case .story:
            snap.waveText = currentWaveIndex == 0 ? "\(chapter?.num ?? "") • Đợt 1/2" : "\(chapter?.num ?? "") • BOSS"
        case .freeBoss:
            snap.waveText = "VÕ ĐÀI BOSS"
        case .soloDuel:
            snap.waveText = "SOLO 1v1 • v6.2 PRO"
        }

        snap.arenaName = arena.name
        if time <= bannerUntil {
            snap.bannerText = bannerText
            snap.bannerSub = bannerSub
        }
        snap.elapsedSec = Int(time)
        snap.party = partyUnits.map { $0.def.id }
        snap.activePartyIndex = activePartyIndex
        snap.finished = finished
        snap.victory = victory
        snap.rewardQi = reward
        snap.dmgDealt = Int(dmgDealt)
        snap.outroText = (victory && chapter != nil) ? chapter?.outro : nil

        hud = snap
    }

    private func buildPassiveText(_ u: UnitState) -> String {
        if u.def.id == .moDungBac && u.reflectTimer > 0 {
            let pct = u.isDuel ? "26%" : "48%"
            return "🪞 ĐẠI TRẬN ĐẨU CHUYỂN TINH DI (\(String(format: "%.1f", u.reflectTimer))s): Phản vạn đạn & hấp thụ \(pct) ST!"
        }
        if u.def.id == .doanDu && u.stealthTimer > 0 {
            return "☯ LĂNG BA ẨN THÂN (\(String(format: "%.1f", u.stealthTimer))s): Đòn đánh kế chắc chắn CHÍ MẠNG!"
        }
        if u.def.id == .tieuPhong && u.dragonRageTimer > 0 {
            return "🐉 LONG THẦN XUẤT THẾ (\(String(format: "%.1f", u.dragonRageTimer))s): +25% Tốc chạy & -35% Hồi Q!"
        }
        if u.def.id == .cuuMaTri && u.dharmaFormTimer > 0 {
            return "☸ ĐẠI LUÂN PHÁP TƯỚNG (\(String(format: "%.1f", u.dharmaFormTimer))s): -35% Hồi chiêu & Pháp Luân tự quay!"
        }
        if u.def.id == .duThanChi && u.giantTimer > 0 {
            return "❄ BĂNG TẰM VƯƠNG KHỔNG LỒ HÓA (\(String(format: "%.1f", u.giantTimer))s)!"
        }
        if let nest = u.swallowNest, nest.until > time {
            return "Bóng Yến còn \(String(format: "%.1f", nest.until - time))s • [Q] Song Chỉ, [E] Nối Chỉ!"
        }
        if let m = u.mirror, m.until > time {
            return "Ảo Ảnh Lưu Ảnh còn \(String(format: "%.1f", m.until - time))s • +53% ST đánh thường!"
        }
        return u.def.passive
    }

    // MARK: - Helpers

    func announce(_ title: String, sub: String? = nil, duration: Double = 2.6) {
        bannerText = title
        bannerSub = sub
        bannerUntil = time + duration
    }

    func schedule(after delay: Double, _ block: @escaping () -> Void) {
        delayedActions.append(DelayedAction(remaining: delay, block: block))
    }

    func spawnEffect(kind: String, pos: CGPoint, endPos: CGPoint = .zero, radius: CGFloat = 60, width: CGFloat = 12, angle: CGFloat = 0, colorHex: String, text: String = "", dur: Double = 0.35) {
        effects.append(VisualEffectItem(kind: kind, pos: pos, endPos: endPos, radius: radius, width: width, angle: angle, colorHex: colorHex, text: text, dur: dur))
    }

    func spawnFloater(pos: CGPoint, text: String, colorHex: String, size: CGFloat, crit: Bool) {
        floaters.append(DamageFloater(pos: pos, text: text, colorHex: colorHex, fontSize: size, crit: crit))
    }

    func dashUnit(_ u: UnitState, to target: CGPoint, dur: Double, invuln: Double = 0, jumpPeak: CGFloat = 0) {
        u.dashActive = true
        u.dashStart = u.pos
        u.dashEnd = clampToArena(target)
        u.dashT = 0
        u.dashDur = max(0.08, dur)
        u.dashJumpPeak = jumpPeak
        if invuln > 0 { u.invulnTimer = max(u.invulnTimer, invuln) }
    }

    func pullUnit(_ u: UnitState, to target: CGPoint, dur: Double) {
        guard u.unstoppableTimer <= 0, u.invulnTimer <= 0 else { return }
        u.pullActive = true
        u.pullStart = u.pos
        u.pullEnd = clampToArena(target)
        u.pullT = 0
        u.pullDur = max(0.08, dur)
    }

    func grantShield(_ u: UnitState, amount: CGFloat, dur: Double) {
        let amt = u.isDuel ? round(amount * 0.8) : amount
        u.shield = max(u.shield, amt)
        u.shieldTimer = max(u.shieldTimer, dur)
    }

    func clampToArena(_ p: CGPoint) -> CGPoint {
        CGPoint(x: max(75, min(arena.width - 75, p.x)), y: max(75, min(arena.height - 75, p.y)))
    }

    func enemiesOf(_ team: UnitTeam) -> [UnitState] {
        team == .player ? enemies : [player]
    }

    func findUnit(uid: String) -> UnitState? {
        if player.uid == uid { return player }
        return enemies.first(where: { $0.uid == uid })
    }

    func findNearestVisibleEnemy(from origin: CGPoint, team: UnitTeam) -> UnitState? {
        var best: UnitState?
        var bestD: CGFloat = .greatestFiniteMagnitude
        for f in enemiesOf(team) where !f.dead {
            let d = distance(origin, f.pos)
            if f.stealthTimer > 0 && d > 130 { continue }
            if d < bestD { bestD = d; best = f }
        }
        return best
    }

    private func separateUnits(_ units: [UnitState]) {
        for i in 0..<units.count {
            let a = units[i]
            if a.dead || a.dashActive { continue }
            for j in (i + 1)..<units.count {
                let b = units[j]
                if b.dead || b.dashActive { continue }
                let minD = (a.radius + b.radius) * 0.85
                let dx = a.pos.x - b.pos.x
                let dy = a.pos.y - b.pos.y
                let d = max(1, hypot(dx, dy))
                if d < minD {
                    let push = (minD - d) * 0.5 / d
                    a.pos = clampToArena(CGPoint(x: a.pos.x + dx * push, y: a.pos.y + dy * push))
                    b.pos = clampToArena(CGPoint(x: b.pos.x - dx * push, y: b.pos.y - dy * push))
                }
            }
        }
    }

    func distance(_ a: CGPoint, _ b: CGPoint) -> CGFloat {
        hypot(a.x - b.x, a.y - b.y)
    }

    func angle(from a: CGPoint, to b: CGPoint) -> CGFloat {
        atan2(b.y - a.y, b.x - a.x)
    }

    func pointToSegmentDistance(p: CGPoint, a: CGPoint, b: CGPoint) -> CGFloat {
        let vx = b.x - a.x, vy = b.y - a.y
        let len2 = vx * vx + vy * vy
        guard len2 > 0.001 else { return distance(p, a) }
        let t = max(0, min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / len2))
        let proj = CGPoint(x: a.x + t * vx, y: a.y + t * vy)
        return distance(p, proj)
    }
}
