import Foundation
import CoreGraphics
import SwiftUI
import UIKit

// MARK: - Identifiers & Enums

enum ChampionId: String, CaseIterable, Codable, Identifiable, Hashable {
    // 10 Playable Heroes
    case tieuPhong = "tieu_phong"
    case doanDu = "doan_du"
    case huTruc = "hu_truc"
    case cuuMaTri = "cuu_ma_tri"
    case moDungPhuc = "mo_dung_phuc"
    case duThanChi = "du_than_chi"
    case moDungBac = "mo_dung_bac"
    case tieuVienSon = "tieu_vien_son"
    case thienSonDongLao = "thien_son_dong_lao"
    case lyThuThuy = "ly_thu_thuy"

    // Dedicated Story Bosses
    case dinhXuanThu = "dinh_xuan_thu"
    case doanDienKhanh = "doan_dien_khanh"
    case voDanhThanTang = "vo_danh_than_tang"

    // Minions
    case phienTang = "phien_tang"
    case tuHienKiem = "tuhien_kiem"
    case tinhTucDeTu = "tinhtuc_detu"
    case yenKiemKhach = "yen_kiemkhach"

    var id: String { rawValue }

    static let playableHeroes: [ChampionId] = [
        .tieuPhong, .doanDu, .huTruc, .cuuMaTri, .moDungPhuc,
        .duThanChi, .moDungBac, .tieuVienSon, .thienSonDongLao, .lyThuThuy
    ]

    static let arenaBosses: [ChampionId] = [
        .cuuMaTri, .moDungPhuc, .duThanChi, .dinhXuanThu, .doanDienKhanh, .voDanhThanTang
    ]
}

enum ArenaId: String, CaseIterable, Codable, Identifiable, Hashable {
    case shaolin
    case tianlong
    case juxian
    case leigu
    case cangjing
    case yanmen

    var id: String { rawValue }
}

enum DifficultyId: String, CaseIterable, Codable, Identifiable, Hashable {
    case giangHo = "giang_ho"
    case caoThu = "cao_thu"
    case tongSu = "tong_su"

    var id: String { rawValue }
}

enum SkillAimType: String, Codable {
    case line
    case cone
    case aoe
    case dash
    case selfCast = "self"
}

enum HeroVisualStyle: String, Codable {
    case broad
    case scholar
    case monk
    case lama
    case noble
    case elder
    case gaunt
}

enum UnitTeam: String {
    case player
    case enemy
}

enum BattleMode: Equatable {
    case story(chapterId: Int)
    case freeBoss(hero: ChampionId, boss: ChampionId, arena: ArenaId)
    case soloDuel(hero: ChampionId, opponent: ChampionId, arena: ArenaId)
}

enum WeatherStyle: String {
    case leaves
    case petals
    case embers
    case mist
    case lotus
    case snow
}

// MARK: - Static Definitions

struct ChampionColors {
    let robe: String
    let inner: String
    let sash: String
    let aura: String
    let glow: String
    let skin: String
    let hair: String
}

struct SkillDef: Identifiable {
    var id: String { kind }
    let key: String       // "Q", "W", "E", "R"
    let kind: String      // "tp_q", "mdb_r", etc.
    let name: String
    let short: String
    let icon: String
    let qi: CGFloat
    let cd: Double
    let aim: SkillAimType
    let range: CGFloat
    let radius: CGFloat
    let desc: String
    let quote: String?
}

struct ChampionDef: Identifiable {
    let id: ChampionId
    let name: String
    let seal: String
    let playable: Bool
    let isBoss: Bool
    let isMob: Bool
    let role: String
    let summary: String
    let passive: String
    let hp: CGFloat
    let bossHp: CGFloat
    let atk: CGFloat
    let bossAtk: CGFloat
    let speed: CGFloat
    let bossSpeed: CGFloat
    let range: CGFloat
    let aaCd: Double
    let bossAaCd: Double
    let maxQi: CGFloat
    let style: HeroVisualStyle
    let col: ChampionColors
    let skills: [SkillDef]
    let bossMoves: [String]
}

struct ArenaDef: Identifiable {
    let id: ArenaId
    let name: String
    let width: CGFloat
    let height: CGFloat
    let bgHex: String
    let tileAHex: String
    let tileBHex: String
    let rimHex: String
    let accentHex: String
    let weather: WeatherStyle
    let emblem: String
}

struct DifficultyDef: Identifiable {
    let id: DifficultyId
    let name: String
    let tag: String
    let desc: String
    let hpMult: CGFloat
    let atkMult: CGFloat
    let cdMult: Double
    let rewardMult: Double
}

struct MeridianDef: Identifiable {
    let id: String
    let name: String
    let hanzi: String
    let desc: String
    let maxLv: Int
    let baseCost: Int
    let stepCost: Int
}

// MARK: - Story Definitions

struct CutsceneBonus {
    var ultCharge: Bool = false
    var atkBonus: CGFloat = 0
    var shield: CGFloat = 0
}

struct CutsceneChoice: Identifiable {
    let id = UUID()
    let label: String
    let bonus: CutsceneBonus
}

struct CutsceneLine: Identifiable {
    let id = UUID()
    let side: String // "left", "right", "narrator"
    let left: ChampionId
    let right: ChampionId
    let scene: String?
    let mood: String
    let sfx: String?
    let speaker: String
    let role: String
    let text: String
    let choices: [CutsceneChoice]
}

struct BossWaveEntry {
    let id: ChampionId
    let name: String
    let hp: CGFloat
    let atk: CGFloat
}

struct StoryChapter: Identifiable {
    let id: Int
    let num: String
    let title: String
    let arena: ArenaId
    let party: [ChampionId]
    let reward: Int
    let sceneTag: String
    let mobWave: [ChampionId]
    let bossWave: BossWaveEntry
    let summary: String
    let cutscene: [CutsceneLine]
    let outro: String
}

// MARK: - Persistent Save Data

struct SaveData: Codable {
    var qi: Int = 240
    var clearedChapters: [Int] = []
    var meridians: [String: Int] = ["nham": 0, "doc": 0, "xung": 0, "ky": 0]
    var difficulty: DifficultyId = .caoThu
    var autoAttackOn: Bool = true
    var soundEnabled: Bool = true
    var hapticsEnabled: Bool = true

    func meridianLevel(_ id: String) -> Int {
        meridians[id] ?? 0
    }

    var bonusHp: CGFloat { CGFloat(meridianLevel("nham")) * 180 }
    var omnivamp: CGFloat { 0.03 + CGFloat(meridianLevel("nham")) * 0.015 }
    var dmgMult: CGFloat { 1.0 + CGFloat(meridianLevel("doc")) * 0.12 }
    var cdMult: Double { max(0.58, 1.0 - Double(meridianLevel("xung")) * 0.07) }
    var qiRegenMult: CGFloat { 1.0 + CGFloat(meridianLevel("xung")) * 0.16 }
    var bonusSpeed: CGFloat { CGFloat(meridianLevel("ky")) * 15 }
    var critChance: Double { 0.10 + Double(meridianLevel("ky")) * 0.05 }

    static let storageKey = "tlbb_ios_save_v1"

    static func load() -> SaveData {
        guard let data = UserDefaults.standard.data(forKey: storageKey),
              let decoded = try? JSONDecoder().decode(SaveData.self, from: data) else {
            return SaveData()
        }
        return decoded
    }

    func persist() {
        if let data = try? JSONEncoder().encode(self) {
            UserDefaults.standard.set(data, forKey: SaveData.storageKey)
        }
    }
}

// MARK: - Runtime Combat Entities

struct TimedAnchor {
    var pos: CGPoint
    var until: Double
    var radius: CGFloat = 0
    var reflected: Int = 0
}

struct TimedStacks {
    var count: Int
    var until: Double
}

final class UnitState: Identifiable {
    let uid: String
    var id: String { uid }
    let def: ChampionDef
    var name: String
    var team: UnitTeam
    var isBoss: Bool
    var isDuel: Bool

    var pos: CGPoint
    var vel: CGPoint = .zero
    var facing: CGFloat = 0
    var moving: Bool = false
    var radius: CGFloat
    var jumpZ: CGFloat = 0

    var maxHp: CGFloat
    var hp: CGFloat
    var shield: CGFloat = 0
    var shieldTimer: Double = 0
    var maxQi: CGFloat
    var qi: CGFloat
    var atk: CGFloat
    var speed: CGFloat
    var range: CGFloat
    var aaCd: Double
    var aaTimer: Double = 0

    var cds: [Double] = [0, 0, 0, 0]
    var flashCd: Double = 0
    var healCd: Double = 0
    var parryCd: Double = 0
    var parryTimer: Double = 0
    var counterBuffTimer: Double = 0

    // Crowd control & defense
    var stunTimer: Double = 0
    var freezeTimer: Double = 0
    var slowTimer: Double = 0
    var invulnTimer: Double = 0
    var unstoppableTimer: Double = 0
    var speedBoostTimer: Double = 0
    var reflectTimer: Double = 0
    var reflectDamageStored: CGFloat = 0
    var lastReflectPop: Double = -10
    var perfectDodgeTimer: Double = 0
    var hitFlash: Double = 0
    var attackAnim: Double = 0
    var castPose: Double = 0
    var castSkillKey: String = ""
    var dead: Bool = false

    // Dash / Pull / Jump kinematics
    var dashActive: Bool = false
    var dashStart: CGPoint = .zero
    var dashEnd: CGPoint = .zero
    var dashT: Double = 0
    var dashDur: Double = 0.2
    var dashJumpPeak: CGFloat = 0

    var pullActive: Bool = false
    var pullStart: CGPoint = .zero
    var pullEnd: CGPoint = .zero
    var pullT: Double = 0
    var pullDur: Double = 0.16

    // Hero-specific passive & combo states
    var dragonStacks: Int = 0
    var dragonBurstUntil: Double = 0
    var tpQStage: Int = 0
    var tpQWindow: Double = 0
    var dragonRageTimer: Double = 0

    var ddQForm: Int = 0
    var empNextAA: Bool = false
    var stealthTimer: Double = 0
    var stealthLockout: Double = 0
    var stealthAmbushReady: Bool = false

    var iceStacks: Int = 0
    var iceTimer: Double = 0
    var orbitOrbsTimer: Double = 0
    var orbitHitTick: Double = 0

    var shaolinCount: Int = 0
    var dharmaFormTimer: Double = 0
    var dharmaSpinTick: Double = 0

    var starStacks: Int = 0
    var starBurstUntil: Double = 0

    var venomStacks: Int = 0
    var venomTimer: Double = 0
    var venomFreezeUntil: Double = 0
    var venomTetherTargetUid: String?
    var venomTetherTimer: Double = 0
    var venomTetherTick: Double = 0
    var berserkTimer: Double = 0
    var giantTimer: Double = 0

    // 4 Grandmasters states (incl. Mộ Dung Bác)
    var swallowNest: TimedAnchor?
    var starField: TimedAnchor?
    var swallow: TimedStacks?
    var faultUntil: Double = 0
    var ironHits: Int = 0
    var orchard: TimedAnchor?
    var petals: TimedStacks?
    var mirror: TimedAnchor?
    var moonUntil: Double = 0

    // Multi-hit volley tracking
    var volleyHits: [String: Int] = [:]

    // Boss & AI timers
    var bossPhase: Int = 1
    var aiDecisionTimer: Double = 0.4
    var aiMoveCd: Double = 1.6
    var aiMoveIndex: Int = 0

    init(uid: String, def: ChampionDef, team: UnitTeam, pos: CGPoint, isBoss: Bool = false, isDuel: Bool = false, customHp: CGFloat? = nil, customAtk: CGFloat? = nil, save: SaveData? = nil) {
        self.uid = uid
        self.def = def
        self.name = def.name
        self.team = team
        self.isBoss = isBoss
        self.isDuel = isDuel
        self.pos = pos
        self.radius = isBoss ? 34 : (def.isMob ? 21 : 25)

        let baseHp: CGFloat
        let baseAtk: CGFloat
        if isDuel, let tuned = ChampionCatalog.duelStats[def.id] {
            baseHp = tuned.hp
            baseAtk = tuned.atk
        } else if isBoss {
            baseHp = customHp ?? def.bossHp
            baseAtk = customAtk ?? def.bossAtk
        } else {
            baseHp = (customHp ?? def.hp) + (team == .player && !isDuel ? (save?.bonusHp ?? 0) : 0)
            baseAtk = (customAtk ?? def.atk) * (team == .player && !isDuel ? (save?.dmgMult ?? 1.0) : 1.0)
        }

        self.maxHp = baseHp
        self.hp = baseHp
        self.atk = baseAtk
        self.maxQi = def.maxQi
        self.qi = def.maxQi
        self.speed = (isBoss ? def.bossSpeed : def.speed) + (team == .player && !isDuel ? (save?.bonusSpeed ?? 0) : 0)
        self.range = def.range
        self.aaCd = isBoss ? def.bossAaCd : def.aaCd
    }
}

final class ProjectileEntity: Identifiable {
    let id = UUID()
    var kind: String
    var team: UnitTeam
    var ownerUid: String
    var pos: CGPoint
    var vel: CGPoint
    var radius: CGFloat
    var dmg: CGFloat
    var colorHex: String
    var t: Double = 0
    var life: Double
    var pierce: Bool
    var hitUids: Set<String> = []
    var isUlt: Bool = false
    var reflected: Bool = false
    var homingUid: String?
    var volleyId: String?

    var applyDragon: Bool = false
    var applyIce: Bool = false
    var applyStar: Bool = false
    var applySwallow: Bool = false
    var applyVenom: Bool = false
    var stunDur: Double = 0
    var knockbackDist: CGFloat = 0
    var lifestealPct: CGFloat = 0
    var onHitReduceW: Double = 0
    var attachTether: Bool = false

    // Boomerang & Worm behavior
    var boomerang: Bool = false
    var boomerangTurnT: Double = 0.52
    var boomerangReturning: Bool = false
    var isWormUlt: Bool = false
    var leavePool: Bool = false
    var poolTick: Double = 0

    init(kind: String, team: UnitTeam, ownerUid: String, pos: CGPoint, vel: CGPoint, radius: CGFloat, dmg: CGFloat, colorHex: String, life: Double, pierce: Bool = false) {
        self.kind = kind
        self.team = team
        self.ownerUid = ownerUid
        self.pos = pos
        self.vel = vel
        self.radius = radius
        self.dmg = dmg
        self.colorHex = colorHex
        self.life = life
        self.pierce = pierce
    }
}

final class HazardDecal: Identifiable {
    let id = UUID()
    let kind: String // "fire_pool", "venom_pool", "blackhole", "dragon_crater", "orchard"
    let team: UnitTeam
    let ownerUid: String
    var pos: CGPoint
    var radius: CGFloat
    var colorHex: String
    var dmgPerTick: CGFloat
    var tickInterval: Double
    var tickAcc: Double = 0
    var t: Double = 0
    var dur: Double
    var pullStrength: CGFloat = 0
    var slowDur: Double = 0
    var grantsStealthToOwner: Bool = false

    init(kind: String, team: UnitTeam, ownerUid: String, pos: CGPoint, radius: CGFloat, colorHex: String, dmgPerTick: CGFloat, tickInterval: Double, dur: Double) {
        self.kind = kind
        self.team = team
        self.ownerUid = ownerUid
        self.pos = pos
        self.radius = radius
        self.colorHex = colorHex
        self.dmgPerTick = dmgPerTick
        self.tickInterval = tickInterval
        self.dur = dur
    }
}

struct VisualEffectItem: Identifiable {
    let id = UUID()
    let kind: String // "shockwave", "slash", "beam", "seal_stamp", "mdb_r", "constellation_slash", "buddha_palm", "star_thread", "ring"
    var pos: CGPoint
    var endPos: CGPoint = .zero
    var radius: CGFloat = 60
    var width: CGFloat = 14
    var angle: CGFloat = 0
    var colorHex: String
    var text: String = ""
    var t: Double = 0
    var dur: Double
}

struct DamageFloater: Identifiable {
    let id = UUID()
    var pos: CGPoint
    let text: String
    let colorHex: String
    let fontSize: CGFloat
    let crit: Bool
    var t: Double = 0
    var dur: Double = 0.9
}

struct DelayedAction {
    var remaining: Double
    let block: () -> Void
}

// MARK: - Wild Rift Aim Preview State

struct WildRiftAimState {
    var active: Bool = false
    var skillIndex: Int = 0
    var isFlash: Bool = false
    var aimType: SkillAimType = .line
    var dir: CGVector = CGVector(dx: 1, dy: 0)
    var magnitude: CGFloat = 0 // 0...1
    var range: CGFloat = 420
    var radius: CGFloat = 140
    var isCancelling: Bool = false
}

// MARK: - UI Snapshot (Published cleanly to SwiftUI HUD)

struct BattleHudSnapshot {
    var heroId: ChampionId = .tieuPhong
    var heroName: String = "Tiêu Phong"
    var heroSeal: String = "蕭"
    var heroAuraHex: String = "#ffb838"
    var hp: CGFloat = 2180
    var maxHp: CGFloat = 2180
    var shield: CGFloat = 0
    var qi: CGFloat = 100
    var maxQi: CGFloat = 100
    var cds: [Double] = [0, 0, 0, 0]
    var maxCds: [Double] = [4.7, 6.65, 7.6, 21]
    var flashCd: Double = 0
    var healCd: Double = 0
    var parryCd: Double = 0
    var passiveStatus: String = ""
    var isStealthed: Bool = false
    var isReflecting: Bool = false
    var isStunned: Bool = false
    var skills: [SkillDef] = []

    var bossVisible: Bool = false
    var bossName: String = ""
    var bossSeal: String = ""
    var bossRole: String = ""
    var bossHp: CGFloat = 0
    var bossMaxHp: CGFloat = 1
    var bossShield: CGFloat = 0
    var bossPhase: Int = 1
    var bossAuraHex: String = "#ff6e2b"

    var waveText: String = ""
    var arenaName: String = ""
    var bannerText: String? = nil
    var bannerSub: String? = nil
    var elapsedSec: Int = 0

    var party: [ChampionId] = []
    var activePartyIndex: Int = 0

    var finished: Bool = false
    var victory: Bool = false
    var rewardQi: Int = 0
    var dmgDealt: Int = 0
    var outroText: String? = nil
}

// MARK: - Color Hex Helpers

extension UIColor {
    convenience init(hex: String, alpha: CGFloat = 1.0) {
        var cleaned = hex.trimmingCharacters(in: .whitespacesAndNewlines)
        if cleaned.hasPrefix("#") { cleaned.removeFirst() }
        var rgb: UInt64 = 0
        Scanner(string: cleaned).scanHexInt64(&rgb)
        let r = CGFloat((rgb >> 16) & 0xFF) / 255.0
        let g = CGFloat((rgb >> 8) & 0xFF) / 255.0
        let b = CGFloat(rgb & 0xFF) / 255.0
        self.init(red: r, green: g, blue: b, alpha: alpha)
    }
}

extension Color {
    init(hex: String, opacity: Double = 1.0) {
        var cleaned = hex.trimmingCharacters(in: .whitespacesAndNewlines)
        if cleaned.hasPrefix("#") { cleaned.removeFirst() }
        var rgb: UInt64 = 0
        Scanner(string: cleaned).scanHexInt64(&rgb)
        let r = Double((rgb >> 16) & 0xFF) / 255.0
        let g = Double((rgb >> 8) & 0xFF) / 255.0
        let b = Double(rgb & 0xFF) / 255.0
        self.init(.sRGB, red: r, green: g, blue: b, opacity: opacity)
    }
}
