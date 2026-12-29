import UIKit

final class HapticEngine {
    static let shared = HapticEngine()
    var enabled: Bool = true

    private let lightGen = UIImpactFeedbackGenerator(style: .light)
    private let mediumGen = UIImpactFeedbackGenerator(style: .medium)
    private let heavyGen = UIImpactFeedbackGenerator(style: .heavy)
    private let rigidGen = UIImpactFeedbackGenerator(style: .rigid)
    private let notifGen = UINotificationFeedbackGenerator()

    private init() {
        prepare()
    }

    func prepare() {
        lightGen.prepare()
        mediumGen.prepare()
        heavyGen.prepare()
        rigidGen.prepare()
        notifGen.prepare()
    }

    func trigger(style: String) {
        if !Thread.isMainThread {
            DispatchQueue.main.async { [weak self] in
                self?.trigger(style: style)
            }
            return
        }
        switch style {
        case "tap":
            tap()
        case "hit":
            hit(crit: false)
        case "crit":
            hit(crit: true)
        case "cast":
            skillCast(isUlt: false)
        case "ult":
            skillCast(isUlt: true)
        case "reflect":
            reflect()
        case "cancel":
            cancel()
        case "victory":
            victory(true)
        case "defeat":
            victory(false)
        default:
            tap()
        }
    }

    func tap() {
        guard enabled else { return }
        lightGen.impactOccurred(intensity: 0.65)
    }

    func hit(crit: Bool = false) {
        guard enabled else { return }
        if crit {
            heavyGen.impactOccurred(intensity: 1.0)
        } else {
            lightGen.impactOccurred(intensity: 0.52)
        }
    }

    func skillCast(isUlt: Bool = false) {
        guard enabled else { return }
        if isUlt {
            heavyGen.impactOccurred(intensity: 1.0)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.08) { [weak self] in
                self?.rigidGen.impactOccurred(intensity: 0.92)
            }
        } else {
            mediumGen.impactOccurred(intensity: 0.78)
        }
    }

    func reflect() {
        guard enabled else { return }
        rigidGen.impactOccurred(intensity: 1.0)
    }

    func cancel() {
        guard enabled else { return }
        notifGen.notificationOccurred(.warning)
    }

    func victory(_ won: Bool) {
        guard enabled else { return }
        notifGen.notificationOccurred(won ? .success : .error)
    }
}
