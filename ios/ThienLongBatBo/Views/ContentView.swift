import SwiftUI

enum AppRoute {
    case title
    case storyMap
    case cutscene(StoryChapter)
    case soloSelect
    case bossSelect
    case meridians
    case battle(mode: BattleMode, bonus: CutsceneBonus, instanceId: UUID)
}

struct ContentView: View {
    @State private var save: SaveData = SaveData.load()
    @State private var route: AppRoute = .title

    var body: some View {
        ZStack {
            switch route {
            case .title:
                TitleScreenView(
                    save: $save,
                    onOpenStory: { route = .storyMap },
                    onOpenArena: { route = .bossSelect },
                    onOpenDuel: { route = .soloSelect },
                    onOpenMeridians: { route = .meridians }
                )

            case .storyMap:
                StoryMapView(
                    save: $save,
                    onSelectChapter: { ch in
                        route = .cutscene(ch)
                    },
                    onBack: { route = .title }
                )

            case .cutscene(let ch):
                CutsceneView(
                    chapter: ch,
                    onStartBattle: { bonus in
                        route = .battle(mode: .story(chapterId: ch.id), bonus: bonus, instanceId: UUID())
                    },
                    onSkip: {
                        route = .battle(mode: .story(chapterId: ch.id), bonus: CutsceneBonus(), instanceId: UUID())
                    }
                )

            case .soloSelect:
                RosterSelectView(
                    isSoloDuel: true,
                    save: $save,
                    onLaunch: { hero, opp, arena in
                        route = .battle(mode: .soloDuel(hero: hero, opponent: opp, arena: arena), bonus: CutsceneBonus(), instanceId: UUID())
                    },
                    onBack: { route = .title }
                )

            case .bossSelect:
                RosterSelectView(
                    isSoloDuel: false,
                    save: $save,
                    onLaunch: { hero, boss, arena in
                        route = .battle(mode: .freeBoss(hero: hero, boss: boss, arena: arena), bonus: CutsceneBonus(), instanceId: UUID())
                    },
                    onBack: { route = .title }
                )

            case .meridians:
                MeridianUpgradeView(save: $save, onBack: { route = .title })

            case .battle(let mode, let bonus, let instanceId):
                BattleScreenView(
                    mode: mode,
                    save: save,
                    storyBonus: bonus,
                    onComplete: { won, reward in
                        if won {
                            save.qi += reward
                            if case .story(let chId) = mode, !save.clearedChapters.contains(chId) {
                                save.clearedChapters.append(chId)
                            }
                            save.persist()
                        }
                    },
                    onExit: {
                        route = .title
                    },
                    onRetry: {
                        route = .battle(mode: mode, bonus: bonus, instanceId: UUID())
                    }
                )
                .id(instanceId)
            }
        }
        .onAppear {
            WuxiaAudioEngine.shared.enabled = save.soundEnabled
            HapticEngine.shared.enabled = save.hapticsEnabled
        }
    }
}
