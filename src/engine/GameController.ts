import { AudioFX } from '../audio/AudioFX';
import { ARENAS } from '../data/arenas';
import { CHAMPIONS, DIFFICULTIES, MERIDIANS, SHAOLIN_72 } from '../data/champions';
import { STORY_CHAPTERS } from '../data/story';
import type {
  ActiveLayer,
  ActiveModal,
  AnnouncerState,
  ArenaId,
  BanterState,
  ChampionId,
  ChapterBonus,
  DifficultyId,
  PerfMode,
  PlayableHeroId,
  PvpTab,
  ResultSnapshot,
  SaveData,
  StoryChapter,
  TouchAimState,
  UiSnapshot,
  Vec2,
  WaveEntry,
  WorldState,
} from '../types/game';
import { type BossAiCallbacks, updateBossAI, updateDemoAI, updateMobAI } from './bossAI';
import { performBasicAttack } from './combat';
import { clamp, dist2D } from './math';
import { triggerHaptic } from './nativeBridge';
import { PvpManager, normalizeRoomCode } from './pvp';
import { getDiff, loadSave, persistSave } from './save';
import {
  findEnemyAt,
  stepUnitActiveAbilities,
  stepUnitPhysics,
  updateCamera,
  updateDecals,
  updateEffectsAndParticles,
  updatePlayerControl,
  updateProjectiles,
  updateTelegraphs,
} from './simulation';
import { type SkillContext, castFlash, castHeal, castParry, castSkill, switchPartyHero } from './skills';
import {
  clearArenaEntities,
  createInitialWorld,
  createUnit,
  initAmbientWeather,
  setParticleCap,
  spawnEffect,
  spawnFloater,
} from './world';

export interface RendererBridge {
  getViewSize: () => { w: number; h: number };
  screenToWorld: (sx: number, sy: number, cam: WorldState['cam']) => Vec2;
  render: (world: WorldState) => void;
  setPerfMode?: (mode: PerfMode) => void;
}

export class GameController {
  public readonly world: WorldState = createInitialWorld();
  public save: SaveData = loadSave();
  public readonly pvp: PvpManager;

  private layer: ActiveLayer = 'title';
  private modal: ActiveModal = 'none';
  private announcer: AnnouncerState = { visible: false, sub: '', title: '', quote: '' };
  private banter: BanterState = { visible: false, charId: 'cuu_ma_tri', speaker: '', text: '' };
  private result: ResultSnapshot | null = null;

  private renderer: RendererBridge | null = null;
  private listeners = new Set<(snap: UiSnapshot) => void>();
  private rafId: number | null = null;
  private lastTs = 0;
  private hudSyncAcc = 0;
  private fpsEma = 60;
  private started = false;
  private modalBgRendered = false;

  private readonly combatCb: BossAiCallbacks;
  private readonly skillCtx: SkillContext;

  constructor() {
    setParticleCap(this.getPerfMode() === 'smooth' ? 220 : 460);

    this.combatCb = {
      onAnnounce: (sub, title, quote = '', dur = 2.15) => this.showAnnouncer(sub, title, quote, dur),
      onBanter: (charId, speaker, text, dur = 4.2) => this.showMidBattleBanter(charId, speaker, text, dur),
      onPvpRoundKO: (deadUnit) => this.pvp.handleRoundKO(deadUnit),
      onCheckWaveProgression: () => this.checkWaveProgression(),
      onSwitchPartyHero: (idx, forced) => this.switchHero(idx, forced),
      onFinishMatch: (victory) => this.finishMatch(victory),
    };

    this.skillCtx = {
      world: this.world,
      save: this.save,
      cb: this.combatCb,
      screenToWorld: (sx, sy) => this.screenToWorld(sx, sy),
    };

    this.pvp = new PvpManager({
      world: this.world,
      save: this.save,
      skillCtx: this.skillCtx,
      combatCb: this.combatCb,
      getViewSize: () => this.getViewSize(),
      screenToWorld: (sx, sy) => this.screenToWorld(sx, sy),
      onUiChange: () => this.emitSnapshot(),
      onStartHud: () => {
        this.modal = 'none';
        this.layer = 'hud';
        this.emitSnapshot();
      },
      onFinishPvp: (p1Won) => this.finishPvpMatch(p1Won),
      onReturnDemoAndOpenPvp: (tab) => {
        this.startLiveDemo();
        this.openPvpModal(tab);
      },
    });
  }

  getPerfMode(): PerfMode {
    return this.save.perfMode === 'smooth' ? 'smooth' : 'high';
  }

  togglePerfMode() {
    const next: PerfMode = this.getPerfMode() === 'high' ? 'smooth' : 'high';
    this.save = { ...this.save, perfMode: next };
    this.skillCtx.save = this.save;
    persistSave(this.save);
    setParticleCap(next === 'smooth' ? 220 : 460);
    this.renderer?.setPerfMode?.(next);
    this.modalBgRendered = false;
    AudioFX.play('ui');
    this.emitSnapshot();
  }

  attachRenderer(bridge: RendererBridge) {
    this.renderer = bridge;
    bridge.setPerfMode?.(this.getPerfMode());
    if (!this.started) {
      this.started = true;
      this.startLiveDemo();
      try {
        const invRoom = new URLSearchParams(window.location.search).get('room');
        if (invRoom && normalizeRoomCode(invRoom).length === 4) {
          this.openPvpModal('join', 'TL-' + normalizeRoomCode(invRoom));
        }
      } catch {
        // ignore URL parsing errors
      }
      this.lastTs = performance.now();
      const loop = (ts: number) => {
        this.rafId = requestAnimationFrame(loop);

        // Pause background CPU/GPU completely when browser tab is hidden
        if (typeof document !== 'undefined' && document.hidden) {
          this.lastTs = ts;
          return;
        }

        // Pause Live Demo background simulation & WebGL rendering while any full-screen modal is open!
        // Frees 100% CPU/GPU for instant menus & live 60FPS Skill Preview canvas.
        if (this.modal !== 'none' && this.world.mode === 'demo') {
          this.lastTs = ts;
          if (!this.modalBgRendered) {
            this.renderer?.render(this.world);
            this.modalBgRendered = true;
          }
          return;
        }

        const rawDelta = Math.max(0.001, (ts - this.lastTs) / 1000);
        const dt = Math.min(0.05, rawDelta);
        this.lastTs = ts;
        if (rawDelta < 0.25) {
          const instFps = 1 / rawDelta;
          this.fpsEma = this.fpsEma * 0.9 + Math.min(120, instFps) * 0.1;
        }

        this.update(dt);
        this.renderer?.render(this.world);
      };
      this.rafId = requestAnimationFrame(loop);
    }
  }

  detachRenderer() {
    this.renderer = null;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.started = false;
  }

  subscribe(fn: (snap: UiSnapshot) => void): () => void {
    this.listeners.add(fn);
    fn(this.getSnapshot());
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emitSnapshot() {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  getViewSize(): { w: number; h: number } {
    return this.renderer ? this.renderer.getViewSize() : { w: window.innerWidth || 1280, h: window.innerHeight || 800 };
  }

  screenToWorld(sx: number, sy: number): Vec2 {
    if (this.renderer) return this.renderer.screenToWorld(sx, sy, this.world.cam);
    const vs = this.getViewSize();
    return {
      x: this.world.cam.x + (sx - vs.w * 0.5) / this.world.cam.zoom,
      y: this.world.cam.y + (sy - vs.h * 0.5) / this.world.cam.zoom,
    };
  }

  /* ---- UI & MODAL NAVIGATION ---- */
  toggleAudio() {
    AudioFX.toggle();
    this.emitSnapshot();
  }

  toggleAutoAttack() {
    this.world.autoAttackOn = !this.world.autoAttackOn;
    AudioFX.play('ui');
    this.emitSnapshot();
  }

  openModal(modal: ActiveModal) {
    AudioFX.play('ui');
    this.modal = modal;
    this.modalBgRendered = false;
    this.emitSnapshot();
  }

  closeModal() {
    AudioFX.play('ui');
    this.modal = 'none';
    this.modalBgRendered = false;
    this.lastTs = performance.now();
    this.emitSnapshot();
  }

  openPvpModal(tab?: PvpTab, prefillCode?: string) {
    if (tab) this.pvp.setTab(tab);
    if (prefillCode) this.pvp.setJoinInput(prefillCode);
    this.modal = 'pvp';
    this.modalBgRendered = false;
    this.emitSnapshot();
  }

  setDifficulty(id: DifficultyId) {
    if (!DIFFICULTIES[id]) return;
    AudioFX.play('ui');
    this.save = { ...this.save, difficulty: id };
    this.skillCtx.save = this.save;
    persistSave(this.save);
    this.emitSnapshot();
  }

  updateDuelConfig(patch: Partial<WorldState['duelCfg']>) {
    AudioFX.play('ui');
    this.world.duelCfg = { ...this.world.duelCfg, ...patch };
    this.emitSnapshot();
  }

  upgradeMeridian(id: string) {
    const m = MERIDIANS.find((x) => x.id === id);
    if (!m) return;
    const lv = this.save.meridians[m.id] || 0;
    const cost = m.base + lv * m.step;
    if (lv >= m.maxLv || this.save.qi < cost) return;
    this.save = {
      ...this.save,
      qi: this.save.qi - cost,
      meridians: { ...this.save.meridians, [m.id]: lv + 1 },
    };
    this.skillCtx.save = this.save;
    persistSave(this.save);
    AudioFX.play('heal');
    this.emitSnapshot();
  }

  /* ---- ANNOUNCER & BANTER ---- */
  showAnnouncer(sub: string, title: string, quote = '', dur = 2.15) {
    if (this.world.mode === 'demo') return;
    this.announcer = { visible: true, sub, title, quote };
    this.world.annTimer = dur;
    this.emitSnapshot();
  }

  hideAnnouncer() {
    if (!this.announcer.visible) return;
    this.announcer = { ...this.announcer, visible: false };
    this.world.annTimer = 0;
    this.emitSnapshot();
  }

  showMidBattleBanter(charId: ChampionId, speaker: string, text: string, dur = 4.2) {
    this.banter = { visible: true, charId, speaker, text };
    this.world.banterTimer = dur;
    this.emitSnapshot();
  }

  /* ---- MATCH LAUNCHERS & STORY THEATER ---- */
  startLiveDemo() {
    this.world.pvp.active = false;
    this.world.pvp.p1Unit = null;
    this.world.pvp.p2Unit = null;
    this.world.mode = 'demo';
    this.world.matchType = 'demo';
    this.world.arena = ARENAS.shaolin;
    clearArenaEntities(this.world);
    const vs = this.getViewSize();
    initAmbientWeather(this.world, vs.w, vs.h);
    const tp = createUnit(this.world, this.save, 'tieu_phong', 'player', 980, 560, { hp: 2800 });
    const cmt = createUnit(this.world, this.save, 'cuu_ma_tri', 'enemy', 1240, 560, { hp: 3800, isBoss: true });
    this.world.party = [tp];
    this.world.partyIdx = 0;
    this.world.player = tp;
    this.world.enemies = [cmt];
    this.world.boss = cmt;
    this.world.cam.x = 980;
    this.world.cam.y = 560;
    this.world.cam.zoom = 0.96;
    this.world.cam.targetZoom = 0.96;
    this.layer = 'title';
    this.modal = 'none';
    this.result = null;
    this.banter = { ...this.banter, visible: false };
    this.hideAnnouncer();
    this.emitSnapshot();
  }

  leaveMatchToMenu() {
    AudioFX.play('ui');
    if (this.world.pvp.active) {
      this.world.pvp.active = false;
      this.pvp.destroyPeer(true);
    }
    this.startLiveDemo();
  }

  startStoryChapter(chapterId: number) {
    const chap = STORY_CHAPTERS.find((c) => c.id === chapterId);
    if (!chap) return;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    AudioFX.play('ui');
    this.world.pvp.active = false;
    this.world.pvp.p1Unit = null;
    this.world.pvp.p2Unit = null;
    this.world.chapter = chap;
    this.world.arena = ARENAS[chap.arena] || ARENAS.shaolin;
    clearArenaEntities(this.world);
    const vs = this.getViewSize();
    initAmbientWeather(this.world, vs.w, vs.h);

    const cx = this.world.arena.w * 0.5;
    const cy = this.world.arena.h * 0.5;
    const hero = createUnit(this.world, this.save, chap.party[0], 'player', cx - 150, cy);
    hero.facing = 0;
    const lastWave = chap.waves[chap.waves.length - 1];
    const bossDef = typeof lastWave[0] === 'object' ? lastWave[0].id : 'cuu_ma_tri';
    const boss = createUnit(this.world, this.save, bossDef, 'enemy', cx + 150, cy, { isBoss: true });
    boss.facing = Math.PI;
    this.world.party = [hero];
    this.world.partyIdx = 0;
    this.world.player = hero;
    this.world.enemies = [boss];
    this.world.boss = boss;

    this.world.mode = 'cutscene';
    this.world.csList = chap.cutscene || [];
    this.world.csIdx = 0;
    this.world.csBgAnim = 0;
    this.modal = 'none';
    this.layer = 'cutscene';
    this.setupCutsceneStep();
  }

  private setupCutsceneStep() {
    const chap = this.world.chapter;
    const step = this.world.csList[this.world.csIdx];
    if (!chap || !step) {
      if (chap) {
        this.launchBattle({
          matchType: 'story',
          arenaId: chap.arena,
          partyIds: chap.party,
          waves: chap.waves,
          chapter: chap,
          bonus: {},
        });
      }
      return;
    }
    if (step.sfx) AudioFX.play(step.sfx);
    this.world.csFullText = step.text || '';
    this.world.csShownChars = 0;
    this.emitSnapshot();
  }

  advanceCutscene() {
    if (this.world.mode !== 'cutscene') return;
    const step = this.world.csList[this.world.csIdx];
    if (!step) return;
    if (this.world.csShownChars < this.world.csFullText.length) {
      this.world.csShownChars = this.world.csFullText.length;
      this.emitSnapshot();
      return;
    }
    if (step.choices && step.choices.length > 0) return;
    AudioFX.play('ui');
    this.world.csIdx++;
    this.setupCutsceneStep();
  }

  chooseCutsceneOption(bonus: ChapterBonus) {
    const chap = this.world.chapter;
    if (!chap) return;
    AudioFX.play('heal');
    this.launchBattle({
      matchType: 'story',
      arenaId: chap.arena,
      partyIds: chap.party,
      waves: chap.waves,
      chapter: chap,
      bonus,
    });
  }

  skipCutscene() {
    const chap = this.world.chapter;
    if (!chap) return;
    AudioFX.play('ui');
    this.launchBattle({
      matchType: 'story',
      arenaId: chap.arena,
      partyIds: chap.party,
      waves: chap.waves,
      chapter: chap,
      bonus: { ultCharge: true },
    });
  }

  launchFreeArenaFromCfg() {
    const cfg = this.world.duelCfg;
    AudioFX.play('ui');
    if (cfg.mode === 'trio') {
      this.launchBattle({
        matchType: 'trio',
        arenaId: cfg.arena,
        partyIds: ['tieu_phong', 'hu_truc', 'doan_du'],
        waves: [
          [{ id: 'dinh_xuan_thu', name: 'Đinh Xuân Thu', hp: 6800, atk: 94 }],
          [{ id: 'mo_dung_phuc', name: 'Mộ Dung Phục', hp: 8000, atk: 102 }],
          [{ id: 'cuu_ma_tri', name: 'Cưu Ma Trí (72 Tuyệt Kỹ)', hp: 9400, atk: 110 }],
        ],
        bonus: { ultCharge: true },
      });
    } else if (cfg.mode === 'survival') {
      this.launchBattle({
        matchType: 'survival',
        arenaId: cfg.arena,
        partyIds: [cfg.hero],
        waves: [],
        bonus: { ultCharge: true },
      });
    } else {
      const bDef = CHAMPIONS[cfg.boss] || CHAMPIONS.cuu_ma_tri;
      this.launchBattle({
        matchType: 'duel',
        arenaId: cfg.arena,
        partyIds: [cfg.hero],
        waves: [[{ id: bDef.id, name: bDef.name, hp: bDef.bossHp || bDef.hp, atk: bDef.bossAtk || bDef.atk }]],
        bonus: {},
      });
    }
  }

  launchBattle(opts: {
    matchType: 'story' | 'duel' | 'trio' | 'survival';
    arenaId: ArenaId;
    partyIds: PlayableHeroId[];
    waves: WaveEntry[][];
    chapter?: StoryChapter | null;
    bonus?: ChapterBonus;
  }) {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    this.world.pvp.active = false;
    this.world.pvp.p1Unit = null;
    this.world.pvp.p2Unit = null;
    this.world.inputBuffer = null;
    this.world.matchType = opts.matchType;
    this.world.chapter = opts.chapter || null;
    this.world.arena = ARENAS[opts.arenaId] || ARENAS.shaolin;
    clearArenaEntities(this.world);
    const vs = this.getViewSize();
    initAmbientWeather(this.world, vs.w, vs.h);

    const cx = this.world.arena.w * 0.5;
    const cy = this.world.arena.h * 0.5;
    const bonus = opts.bonus || {};
    this.world.party = opts.partyIds.map((id) => {
      const u = createUnit(this.world, this.save, id, 'player', cx - 140, cy);
      u.cds[3] = bonus.ultCharge ? 3.5 : 7.5;
      if (bonus.shield) {
        u.shield = bonus.shield;
        u.shieldTimer = 28;
      }
      if (bonus.atkBonus) {
        u.atk = Math.round(u.atk * (1 + bonus.atkBonus));
      }
      return u;
    });
    this.world.partyIdx = 0;
    this.world.player = this.world.party[0];
    this.world.waves = opts.waves;
    this.world.waveIdx = 0;
    this.world.survivalTimer = 0.2;
    this.world.mode = 'play';
    this.world.cam.x = this.world.player.x;
    this.world.cam.y = this.world.player.y;
    this.world.cam.targetZoom = 1.0;

    this.modal = 'none';
    this.layer = 'hud';
    this.result = null;

    if (opts.matchType === 'survival') {
      this.world.waves = [];
      this.world.waveIdx = 0;
    } else {
      this.spawnWave(0);
      this.showAnnouncer(
        opts.chapter ? opts.chapter.num : `KHAI CHIẾN • ${getDiff(this.save).name.toUpperCase()}`,
        opts.chapter ? opts.chapter.title : 'VÕ ĐÀI QUYẾT ĐẤU',
        'Đọc thế tụ khí Boss (ẩn tầm chiêu) • Canh [D / Space] Tốc Biến Hoàn Hảo & [F] Hồi Máu!',
        2.3
      );
    }
    this.emitSnapshot();
  }

  private spawnWave(idx: number) {
    this.world.waveIdx = idx;
    const spec = this.world.waves[idx];
    if (!spec) return;
    this.world.boss = null;
    this.world.bossArtLabel = '';

    if (idx > 0 && this.world.player && !this.world.player.dead) {
      const heal = Math.round(this.world.player.maxHp * 0.25);
      this.world.player.hp = Math.min(this.world.player.maxHp, this.world.player.hp + heal);
      this.world.player.qi = Math.min(
        this.world.player.maxQi,
        this.world.player.qi + Math.round(this.world.player.maxQi * 0.5)
      );
      spawnFloater(this.world, this.world.player.x, this.world.player.y - 30, `+${heal} HP ĐỢT MỚI!`, '#7cf7c9', 16, true);
    }

    const cx = this.world.arena.w * 0.5;
    const cy = this.world.arena.h * 0.5;
    spec.forEach((entry, k) => {
      const isObj = typeof entry === 'object';
      const defId = isObj ? entry.id : entry;
      const a = (k / Math.max(1, spec.length)) * Math.PI * 2 + 0.4;
      const dist = isObj ? 360 : 410;
      const ex = clamp((this.world.player ? this.world.player.x : cx) + Math.cos(a) * dist, 160, this.world.arena.w - 160);
      const ey = clamp((this.world.player ? this.world.player.y : cy) + Math.sin(a) * dist, 160, this.world.arena.h - 160);
      const u = createUnit(this.world, this.save, defId, 'enemy', ex, ey, isObj ? { isBoss: true, ...entry } : {});
      this.world.enemies.push(u);
      spawnEffect(this.world, { kind: 'shockwave', x: ex, y: ey, r0: 10, r1: 110, color: u.def.col.aura, dur: 0.45 });
      if (u.isBoss) {
        this.world.boss = u;
        this.world.bossArtLabel = u.def.role || '';
        AudioFX.play('bell');
        this.showAnnouncer(
          `ĐẠI CAO THỦ XUẤT HIỆN • ${getDiff(this.save).name.toUpperCase()}`,
          u.name.toUpperCase(),
          u.def.role || '',
          2.2
        );
      }
    });
    this.emitSnapshot();
  }

  private checkWaveProgression() {
    if (this.world.mode !== 'play') return;
    const alive = this.world.enemies.filter((e) => !e.dead).length;
    if (alive > 0) return;
    if (this.world.matchType === 'survival') return;

    if (this.world.waveIdx + 1 < this.world.waves.length) {
      this.world.delayedActions.push({
        t: 0.85,
        fn: () => {
          if (this.world.mode === 'play') this.spawnWave(this.world.waveIdx + 1);
        },
      });
    } else {
      this.world.delayedActions.push({
        t: 0.9,
        fn: () => {
          if (this.world.mode === 'play') this.finishMatch(true);
        },
      });
    }
  }

  private updateSurvivalSpawner(dt: number) {
    this.world.survivalTimer -= dt;
    const alive = this.world.enemies.filter((e) => !e.dead).length;
    if (alive < 3 || this.world.survivalTimer <= 0) {
      this.world.waveIdx++;
      this.world.survivalTimer = 11.5;
      const pool: ChampionId[] = ['phien_tang', 'tuhien_kiem', 'tinhtuc_detu', 'yen_kiemkhach'];
      const count = Math.min(6, 3 + Math.floor(this.world.waveIdx / 2));
      const list: WaveEntry[] = [];
      for (let i = 0; i < count; i++) list.push(pool[(this.world.waveIdx + i) % pool.length]);
      if (this.world.waveIdx % 3 === 0) {
        const bosses: ChampionId[] = [
          'cuu_ma_tri',
          'mo_dung_phuc',
          'du_than_chi',
          'dinh_xuan_thu',
          'doan_dien_khanh',
          'vo_danh_than_tang',
        ];
        const bid = bosses[Math.floor(this.world.waveIdx / 3 - 1) % bosses.length];
        list.push({ id: bid, hp: 5600 + this.world.waveIdx * 650, atk: 112 + this.world.waveIdx * 6 });
      }
      this.world.waves[this.world.waveIdx] = list;
      this.spawnWave(this.world.waveIdx);
      this.showAnnouncer(
        `VÔ LƯỢNG SINH TỒN • ĐỢT ${this.world.waveIdx}`,
        'QUẦN HÙNG BAO VÂY!',
        'Sống sót càng lâu thưởng Chân Khí càng khủng!',
        1.6
      );
    }
  }

  private finishMatch(victory: boolean) {
    this.world.mode = 'result';
    this.layer = 'result';
    this.modal = 'none';
    const diff = getDiff(this.save);
    const baseReward = this.world.chapter
      ? this.world.chapter.reward
      : this.world.matchType === 'survival'
        ? 60 + this.world.kills * 14
        : 150;
    const qiEarned = Math.round((victory ? baseReward : Math.round(baseReward * 0.38)) * diff.rewardMult);

    const cleared = [...this.save.cleared];
    if (victory && this.world.chapter && !cleared.includes(this.world.chapter.id)) {
      cleared.push(this.world.chapter.id);
    }
    this.save = { ...this.save, qi: this.save.qi + qiEarned, cleared };
    this.skillCtx.save = this.save;
    persistSave(this.save);
    AudioFX.play(victory ? 'heal' : 'bell');
    triggerHaptic(victory ? 'victory' : 'defeat');

    const nextChap = this.world.chapter
      ? STORY_CHAPTERS.find((c) => c.id === this.world.chapter!.id + 1) || null
      : null;

    this.result = {
      isPvp: false,
      victory,
      seal: victory ? 'ĐẠI THẮNG' : 'BẠI TRẬN',
      title: victory
        ? this.world.chapter
          ? `Hoàn Thành ${this.world.chapter.num}: ${this.world.chapter.title}`
          : 'Uy Chấn Võ Lâm!'
        : 'Chân Khí Cạn Kiệt — Cần Bế Quan Tu Luyện',
      desc: victory
        ? this.world.chapter
          ? this.world.chapter.outro
          : 'Tuyệt kỹ thượng thừa! Bạn đã áp đảo toàn bộ quần hùng trên võ đài.'
        : 'Đừng nản chí! Hãy vào Kinh Mạch nâng cấp Nhâm/Đốc/Xung Mạch, quan sát đòn tụ khí Boss và căn Tốc Biến né sát đòn (+40% ST)!',
      kills: this.world.kills,
      dmgDealt: this.world.dmgDealt,
      matchTime: Math.round(this.world.matchTime),
      qiEarned,
      nextChapterId: nextChap ? nextChap.id : null,
      chapterId: this.world.chapter ? this.world.chapter.id : null,
      pvpRole: 'host',
      pvpMode: 'online',
      pvpConnected: false,
    };
    this.emitSnapshot();
  }

  private finishPvpMatch(p1Won: boolean) {
    this.world.mode = 'result';
    this.layer = 'result';
    this.modal = 'none';
    const isGuest = this.world.pvp.mode === 'online' && this.world.pvp.role === 'guest';
    const iWon = this.world.pvp.mode === 'local' ? true : isGuest ? !p1Won : p1Won;
    const winnerName = p1Won ? this.world.pvp.p1Name : this.world.pvp.p2Name;
    const winnerHero = CHAMPIONS[p1Won ? this.world.pvp.p1Hero : this.world.pvp.p2Hero].name;
    const qiReward = iWon ? 120 : 60;
    this.save = { ...this.save, qi: this.save.qi + qiReward };
    this.skillCtx.save = this.save;
    persistSave(this.save);
    AudioFX.play(iWon ? 'heal' : 'bell');
    triggerHaptic(iWon ? 'victory' : 'defeat');

    this.result = {
      isPvp: true,
      victory: iWon,
      seal: this.world.pvp.mode === 'local' ? 'KẾT QUẢ 2P' : iWon ? 'CHIẾN THẮNG PVP' : 'THẤT BẠI PVP',
      title: `${winnerName} (${winnerHero}) Giành Chiến Thắng!`,
      desc: `Trận tỷ thí BO${this.world.pvp.bestOf} tại ${this.world.arena.name.split('•')[0].trim()} khép lại với tỷ số ${this.world.pvp.p1Score} - ${this.world.pvp.p2Score}. Tuyệt kỹ ngang tài ngang sức!`,
      kills: 0,
      dmgDealt: this.world.dmgDealt,
      matchTime: Math.round(this.world.matchTime),
      qiEarned: qiReward,
      p1Name: this.world.pvp.p1Name,
      p2Name: this.world.pvp.p2Name,
      p1Score: this.world.pvp.p1Score,
      p2Score: this.world.pvp.p2Score,
      pingMs: this.world.pvp.ping,
      nextChapterId: null,
      chapterId: null,
      pvpRole: this.world.pvp.role,
      pvpMode: this.world.pvp.mode,
      pvpConnected: this.pvp.connected,
    };
    this.emitSnapshot();
  }

  requestPvpRematch() {
    AudioFX.play('ui');
    const isGuest = this.world.pvp.mode === 'online' && this.world.pvp.role === 'guest';
    if (this.world.pvp.mode === 'local' || this.world.pvp.mode === 'ai') {
      this.pvp.startMatch(this.world.pvp.mode, true, {
        arena: this.world.arena.id,
        bestOf: this.world.pvp.bestOf,
        p1Name: this.world.pvp.p1Name,
        p2Name: this.world.pvp.p2Name,
        p1Hero: this.world.pvp.p1Hero,
        p2Hero: this.world.pvp.p2Hero,
      });
    } else if (isGuest) {
      this.pvp.send({ type: 'rematch_req' });
    } else if (this.pvp.connected) {
      this.pvp.startMatch('online', true, {
        arena: this.pvp.lobby.arena,
        bestOf: this.pvp.lobby.bestOf,
        p1Name: this.pvp.lobby.myName || 'Chủ Phòng',
        p2Name: this.pvp.lobby.peerName,
        p1Hero: this.pvp.lobby.myHero,
        p2Hero: this.pvp.lobby.peerHero,
      });
    } else {
      this.openPvpModal('host');
    }
  }

  /* ---- PLAYER INPUT, WILD RIFT TOUCH CONTROLS & ZERO-DELAY BUFFER ---- */
  setHoverSkill(idx: number) {
    this.world.hoverSkillIdx = idx;
  }

  setTouchJoystick(x: number, y: number, active: boolean) {
    this.world.touchJoy.x = x;
    this.world.touchJoy.y = y;
    this.world.touchJoy.active = active;
  }

  setTouchAttackHeld(held: boolean) {
    this.world.touchAttackHeld = held;
    if (held) triggerHaptic('tap');
  }

  private computeTouchAimWorldPoint(aim: TouchAimState): Vec2 {
    const hero = this.world.player;
    if (!hero) return { x: this.world.mouse.wx, y: this.world.mouse.wy };
    const sk = aim.isFlash ? null : hero.def.skills?.[aim.skillIdx] || null;
    const maxR = aim.isFlash ? 290 : sk?.range || 450;

    if (Math.hypot(aim.dx, aim.dy) > 0.08) {
      const ang = Math.atan2(aim.dy, aim.dx);
      const distFactor = !aim.isFlash && sk?.aim === 'aoe' ? Math.max(0.18, Math.min(1, aim.mag)) : 1;
      const dist = maxR * distFactor;
      return {
        x: clamp(hero.x + Math.cos(ang) * dist, 95, this.world.arena.w - 95),
        y: clamp(hero.y + Math.sin(ang) * dist, 95, this.world.arena.h - 95),
      };
    }

    // Initial hold (before dragging): snap reticle onto nearest visible enemy or movement/facing direction!
    if (!aim.isFlash) {
      let best: Vec2 | null = null;
      let bestD = Infinity;
      for (const e of this.world.enemies) {
        if (e.dead || (e.stealthTimer && e.stealthTimer > 0 && dist2D(hero.x, hero.y, e.x, e.y) > 120)) continue;
        const d = dist2D(hero.x, hero.y, e.x, e.y);
        if (d < bestD) {
          bestD = d;
          best = { x: e.x, y: e.y };
        }
      }
      if (best) return best;
    }

    const joy = this.world.touchJoy;
    const fallbackAng =
      joy.active && Math.hypot(joy.x, joy.y) > 0.12 ? Math.atan2(joy.y, joy.x) : hero.facing;
    return {
      x: clamp(hero.x + Math.cos(fallbackAng) * maxR, 95, this.world.arena.w - 95),
      y: clamp(hero.y + Math.sin(fallbackAng) * maxR, 95, this.world.arena.h - 95),
    };
  }

  updateTouchAim(aim: TouchAimState | null) {
    this.world.touchAim = aim;
    if (!aim || !aim.active) {
      this.world.hoverSkillIdx = -1;
      return;
    }
    this.world.hoverSkillIdx = aim.isFlash ? -2 : aim.skillIdx;
    const pt = this.computeTouchAimWorldPoint(aim);
    this.world.mouse.wx = pt.x;
    this.world.mouse.wy = pt.y;
  }

  releaseTouchSkill(idx: number, aim: TouchAimState | null, smartTap: boolean) {
    this.world.touchAim = null;
    this.world.hoverSkillIdx = -1;
    if (!this.world.player || this.world.player.dead || this.world.mode !== 'play') return;
    if (aim?.cancelling) {
      triggerHaptic('cancel');
      spawnFloater(this.world, this.world.player.x, this.world.player.y - 34, '✕ ĐÃ HỦY CHIÊU', '#ff8080', 14);
      return;
    }

    const hero = this.world.player;
    const sk = hero.def.skills?.[idx];
    let targetPt: Vec2;
    if (smartTap || !aim || Math.hypot(aim.dx, aim.dy) <= 0.1) {
      // Smart-Cast on quick tap: dash skills follow joystick if moving, otherwise target nearest visible foe
      const joy = this.world.touchJoy;
      if (sk?.aim === 'dash' && joy.active && Math.hypot(joy.x, joy.y) > 0.18) {
        const a = Math.atan2(joy.y, joy.x);
        targetPt = {
          x: clamp(hero.x + Math.cos(a) * sk.range, 95, this.world.arena.w - 95),
          y: clamp(hero.y + Math.sin(a) * sk.range, 95, this.world.arena.h - 95),
        };
      } else {
        targetPt = this.computeTouchAimWorldPoint({ active: true, skillIdx: idx, dx: 0, dy: 0, mag: 0 });
      }
    } else {
      targetPt = this.computeTouchAimWorldPoint(aim);
    }

    this.world.mouse.wx = targetPt.x;
    this.world.mouse.wy = targetPt.y;

    if (this.world.pvp.active && this.world.pvp.mode === 'online' && this.world.pvp.role === 'guest') {
      this.pvp.sendGuestAction('skill', idx, targetPt.x, targetPt.y);
      triggerHaptic(idx === 3 ? 'ult' : 'cast');
      return;
    }

    const ok = castSkill(this.skillCtx, hero, idx, false, targetPt);
    if (ok) {
      this.world.inputBuffer = null;
      triggerHaptic(idx === 3 ? 'ult' : 'cast');
    } else {
      this.world.inputBuffer = { action: 'skill', idx, ts: performance.now(), aimX: targetPt.x, aimY: targetPt.y };
    }
  }

  releaseTouchFlash(aim: TouchAimState | null, smartTap: boolean) {
    this.world.touchAim = null;
    this.world.hoverSkillIdx = -1;
    if (!this.world.player || this.world.player.dead || this.world.mode !== 'play') return;
    if (aim?.cancelling) {
      triggerHaptic('cancel');
      spawnFloater(this.world, this.world.player.x, this.world.player.y - 34, '✕ ĐÃ HỦY TỐC BIẾN', '#ff8080', 14);
      return;
    }

    const hero = this.world.player;
    let targetPt: Vec2;
    if (smartTap || !aim || Math.hypot(aim.dx, aim.dy) <= 0.1) {
      const joy = this.world.touchJoy;
      const ang = joy.active && Math.hypot(joy.x, joy.y) > 0.15 ? Math.atan2(joy.y, joy.x) : hero.facing;
      targetPt = {
        x: clamp(hero.x + Math.cos(ang) * 295, 95, this.world.arena.w - 95),
        y: clamp(hero.y + Math.sin(ang) * 295, 95, this.world.arena.h - 95),
      };
    } else {
      targetPt = this.computeTouchAimWorldPoint({ ...aim, isFlash: true });
    }

    this.world.mouse.wx = targetPt.x;
    this.world.mouse.wy = targetPt.y;

    if (this.world.pvp.active && this.world.pvp.mode === 'online' && this.world.pvp.role === 'guest') {
      this.pvp.sendGuestAction('flash', 0, targetPt.x, targetPt.y);
      triggerHaptic('cast');
      return;
    }

    if (castFlash(this.skillCtx, hero, targetPt)) {
      this.world.inputBuffer = null;
      triggerHaptic('cast');
    } else {
      this.world.inputBuffer = { action: 'flash', idx: 0, ts: performance.now(), aimX: targetPt.x, aimY: targetPt.y };
    }
  }

  triggerTouchHeal() {
    if (!this.world.player || this.world.player.dead || this.world.mode !== 'play') return;
    if (this.world.pvp.active && this.world.pvp.mode === 'online' && this.world.pvp.role === 'guest') {
      this.pvp.sendGuestAction('heal', 0, this.world.player.x, this.world.player.y);
      triggerHaptic('cast');
      return;
    }
    if (castHeal(this.skillCtx, this.world.player)) {
      triggerHaptic('cast');
    }
  }

  switchHero(idx: number, forced = false) {
    if (switchPartyHero(this.world, idx, forced)) {
      triggerHaptic('tap');
      this.emitSnapshot();
    }
  }

  triggerHudSkill(idx: number) {
    if (this.world.mode !== 'play' || !this.world.player) return;
    if (this.world.pvp.active && this.world.pvp.mode === 'online' && this.world.pvp.role === 'guest') {
      this.queuePlayerAction('skill', idx);
    } else {
      if (castSkill(this.skillCtx, this.world.player, idx, true)) {
        triggerHaptic(idx === 3 ? 'ult' : 'cast');
      }
    }
  }

  queuePlayerAction(action: 'skill' | 'parry' | 'flash' | 'heal', idx = 0) {
    if (!this.world.player || this.world.player.dead) return;
    const mw = this.screenToWorld(this.world.mouse.sx, this.world.mouse.sy);
    this.world.mouse.wx = mw.x;
    this.world.mouse.wy = mw.y;

    if (this.world.pvp.active && this.world.pvp.mode === 'online' && this.world.pvp.role === 'guest') {
      this.pvp.sendGuestAction(action, idx, mw.x, mw.y);
      return;
    }

    const exec = () => {
      if (!this.world.player || this.world.player.dead) return false;
      if (action === 'skill') return castSkill(this.skillCtx, this.world.player, idx, false);
      if (action === 'parry') return castParry(this.skillCtx, this.world.player);
      if (action === 'flash') return castFlash(this.skillCtx, this.world.player);
      if (action === 'heal') return castHeal(this.skillCtx, this.world.player);
      return false;
    };

    if (!exec()) {
      this.world.inputBuffer = { action, idx, ts: performance.now(), aimX: mw.x, aimY: mw.y };
    } else {
      this.world.inputBuffer = null;
    }
  }

  private processInputBuffer() {
    const buf = this.world.inputBuffer;
    if (!buf || this.world.mode !== 'play' || !this.world.player || this.world.player.dead) return;
    if (performance.now() - buf.ts > 220) {
      this.world.inputBuffer = null;
      return;
    }
    let ok = false;
    const overridePt = { x: buf.aimX, y: buf.aimY };
    if (buf.action === 'skill') ok = castSkill(this.skillCtx, this.world.player, buf.idx, false, overridePt);
    else if (buf.action === 'parry') ok = castParry(this.skillCtx, this.world.player);
    else if (buf.action === 'flash') ok = castFlash(this.skillCtx, this.world.player, overridePt);
    else if (buf.action === 'heal') ok = castHeal(this.skillCtx, this.world.player);
    if (ok) {
      this.world.inputBuffer = null;
      triggerHaptic(buf.action === 'skill' && buf.idx === 3 ? 'ult' : 'cast');
    }
  }

  handleMouseMove(sx: number, sy: number) {
    this.world.mouse.sx = sx;
    this.world.mouse.sy = sy;
  }

  handleMouseDown(btn: number, sx: number, sy: number) {
    if (this.world.mode !== 'play' || !this.world.player || this.world.player.dead) return;
    this.world.mouse.sx = sx;
    this.world.mouse.sy = sy;
    const pt = this.screenToWorld(sx, sy);
    const enemy = findEnemyAt(this.world, pt.x, pt.y, 48);

    if (this.world.pvp.active && this.world.pvp.mode === 'online' && this.world.pvp.role === 'guest') {
      if (btn === 2 && !enemy) this.world.mouse.rightDown = true;
      this.world.movePing = {
        x: enemy ? enemy.x : clamp(pt.x, 95, this.world.arena.w - 95),
        y: enemy ? enemy.y : clamp(pt.y, 95, this.world.arena.h - 95),
        t: 0,
        maxT: 0.42,
        kind: enemy ? 'attack' : 'move',
      };
      this.pvp.sendGuestClick(btn, pt.x, pt.y);
      return;
    }

    if (btn === 2) {
      if (enemy) {
        this.world.player.attackTarget = enemy;
        this.world.player.moveTarget = null;
        this.world.movePing = { x: enemy.x, y: enemy.y, t: 0, maxT: 0.45, kind: 'attack' };
      } else {
        this.world.mouse.rightDown = true;
        this.world.player.attackTarget = null;
        this.world.player.moveTarget = {
          x: clamp(pt.x, 95, this.world.arena.w - 95),
          y: clamp(pt.y, 95, this.world.arena.h - 95),
        };
        this.world.movePing = {
          x: this.world.player.moveTarget.x,
          y: this.world.player.moveTarget.y,
          t: 0,
          maxT: 0.42,
          kind: 'move',
        };
      }
    } else if (btn === 0) {
      if (enemy) {
        this.world.player.attackTarget = enemy;
        this.world.player.moveTarget = null;
        this.world.movePing = { x: enemy.x, y: enemy.y, t: 0, maxT: 0.45, kind: 'attack' };
        if (
          dist2D(this.world.player.x, this.world.player.y, enemy.x, enemy.y) <=
            this.world.player.range + enemy.radius + 16 &&
          this.world.player.aaTimer <= 0
        ) {
          performBasicAttack(this.world, this.save, this.combatCb, this.world.player, enemy);
        }
      } else {
        this.world.player.attackTarget = null;
        this.world.player.moveTarget = {
          x: clamp(pt.x, 95, this.world.arena.w - 95),
          y: clamp(pt.y, 95, this.world.arena.h - 95),
        };
        this.world.movePing = {
          x: this.world.player.moveTarget.x,
          y: this.world.player.moveTarget.y,
          t: 0,
          maxT: 0.42,
          kind: 'move',
        };
      }
    }
  }

  handleMouseUp(btn: number) {
    if (btn === 2) this.world.mouse.rightDown = false;
  }

  handleKeyDown(e: KeyboardEvent) {
    const tag = document.activeElement?.tagName || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    this.world.keys[e.code] = true;

    if (this.world.mode === 'cutscene') {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this.advanceCutscene();
      }
      return;
    }

    if (this.world.mode !== 'play' || !this.world.player || this.world.player.dead) return;
    if (e.repeat) return;

    // Normalize code + Vietnamese Telex IME fallback (W -> 'ư')
    const keyLower = (e.key || '').toLowerCase();
    let code = e.code;
    if (keyLower === 'ư') code = 'KeyW';

    // Local 2P PvP Controls for P2 (Arrows move + H AA, J/K/L/U skills, I Flash, P Heal)
    if (
      this.world.pvp.active &&
      this.world.pvp.mode === 'local' &&
      this.world.pvp.p2Unit &&
      !this.world.pvp.p2Unit.dead
    ) {
      const p2 = this.world.pvp.p2Unit;
      const p1 = this.world.player;
      const aimP1 = { x: p1.x, y: p1.y };
      if (code === 'KeyJ') { e.preventDefault(); castSkill(this.skillCtx, p2, 0, false, aimP1); return; }
      if (code === 'KeyK') {
        e.preventDefault();
        const dx = Number(!!this.world.keys.ArrowRight) - Number(!!this.world.keys.ArrowLeft);
        const dy = Number(!!this.world.keys.ArrowDown) - Number(!!this.world.keys.ArrowUp);
        const canSteer = p2.def.id === 'ly_thu_thuy' || p2.def.id === 'thien_son_dong_lao';
        const aim = canSteer && (dx || dy) ? { x: p2.x + 340 * dx, y: p2.y + 340 * dy } : aimP1;
        castSkill(this.skillCtx, p2, 1, false, aim);
        return;
      }
      if (code === 'KeyL') { e.preventDefault(); castSkill(this.skillCtx, p2, 2, false, aimP1); return; }
      if (code === 'KeyU') { e.preventDefault(); castSkill(this.skillCtx, p2, 3, false, aimP1); return; }
      if (code === 'KeyI') { e.preventDefault(); castFlash(this.skillCtx, p2, aimP1); return; }
      if (code === 'KeyP') { e.preventDefault(); castHeal(this.skillCtx, p2); return; }
      if (code === 'KeyH') {
        e.preventDefault();
        if (p2.aaTimer <= 0 && dist2D(p2.x, p2.y, p1.x, p1.y) <= p2.range + p1.radius + 32) {
          performBasicAttack(this.world, this.save, this.combatCb, p2, p1);
        }
        return;
      }
    }

    switch (code) {
      case 'KeyQ': e.preventDefault(); this.queuePlayerAction('skill', 0); break;
      case 'KeyW': e.preventDefault(); this.queuePlayerAction('skill', 1); break;
      case 'KeyE': e.preventDefault(); this.queuePlayerAction('skill', 2); break;
      case 'KeyR': e.preventDefault(); this.queuePlayerAction('skill', 3); break;
      case 'KeyD':
      case 'Space':
        e.preventDefault();
        this.queuePlayerAction('flash', 0);
        break;
      case 'KeyF':
        e.preventDefault();
        this.queuePlayerAction('heal', 0);
        break;
      case 'Digit1': this.switchHero(0); break;
      case 'Digit2': this.switchHero(1); break;
      case 'Digit3': this.switchHero(2); break;
      case 'Escape':
        this.leaveMatchToMenu();
        break;
    }
  }

  handleKeyUp(e: KeyboardEvent) {
    this.world.keys[e.code] = false;
  }

  /* ---- MAIN 60FPS SIMULATION LOOP ---- */
  private update(rawDt: number) {
    const w = this.world;

    // Adaptive Soundtrack Intensity: Calm (Title/Story) -> Combat (Waves/PvP) -> Boss Fury (Boss/P2-P3)
    if (w.mode === 'cutscene' || w.mode === 'demo' || w.mode === 'result') {
      AudioFX.setIntensity('calm');
    } else if (w.boss && !w.boss.dead && !w.pvp.active) {
      AudioFX.setIntensity(w.boss.phase2 ? 'boss' : 'combat');
    } else {
      AudioFX.setIntensity('combat');
    }

    // Cutscene Visual Novel Theater typewriter
    if (w.mode === 'cutscene') {
      w.csBgAnim += rawDt;
      if (w.csShownChars < w.csFullText.length) {
        const prevFloor = Math.floor(w.csShownChars);
        w.csShownChars = Math.min(w.csFullText.length, w.csShownChars + w.csCharSpeed * rawDt);
        const curFloor = Math.floor(w.csShownChars);
        if (curFloor > prevFloor && curFloor % 3 === 0) {
          const ch = w.csFullText[curFloor - 1];
          if (ch && ch !== ' ') AudioFX.play('vn_tick');
        }
        this.hudSyncAcc += rawDt;
        if (this.hudSyncAcc >= 0.035 || w.csShownChars >= w.csFullText.length) {
          this.hudSyncAcc = 0;
          this.emitSnapshot();
        }
      }
      return;
    }

    let dt = rawDt;
    if (w.slowMoTimer > 0) {
      w.slowMoTimer = Math.max(0, w.slowMoTimer - rawDt);
      dt = rawDt * 0.34;
    }

    w.time += dt;
    if (w.shake > 0) w.shake = Math.max(0, w.shake - rawDt * 2.4);
    if (w.flash.alpha > 0) w.flash.alpha = Math.max(0, w.flash.alpha - rawDt * 2.1);

    if (w.annTimer > 0) {
      w.annTimer -= rawDt;
      if (w.annTimer <= 0) this.hideAnnouncer();
    }
    if (w.banterTimer > 0) {
      w.banterTimer -= rawDt;
      if (w.banterTimer <= 0) {
        this.banter = { ...this.banter, visible: false };
        this.emitSnapshot();
      }
    }

    const vs = this.getViewSize();
    for (let i = 0; i < w.ambient.length; i++) {
      const a = w.ambient[i];
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.rot += a.vrot * dt;
      if (a.y > vs.h + 15) { a.y = -15; a.x = Math.random() * vs.w; }
      if (a.y < -20) { a.y = vs.h + 15; a.x = Math.random() * vs.w; }
      if (a.x > vs.w + 20) { a.x = -15; a.y = Math.random() * vs.h; }
      if (a.x < -20) { a.x = vs.w + 15; a.y = Math.random() * vs.h; }
    }

    if (w.pvp.active && w.pvp.mode === 'online' && w.pvp.role === 'guest') {
      this.pvp.updateGuestClient(rawDt);
      if (w.touchAim && w.touchAim.active) {
        const aimPt = this.computeTouchAimWorldPoint(w.touchAim);
        w.mouse.wx = aimPt.x;
        w.mouse.wy = aimPt.y;
      }
      updateCamera(w, vs.w, vs.h, rawDt);
      this.tickHudSync(rawDt);
      return;
    }

    if (w.mode === 'play') this.processInputBuffer();

    if (w.hitstop > 0) {
      w.hitstop = Math.max(0, w.hitstop - rawDt);
      return;
    }

    if (w.mode === 'play') {
      w.matchTime += dt;
      if (w.swapCd > 0) w.swapCd = Math.max(0, w.swapCd - dt);
      if (w.streakTimer > 0) {
        w.streakTimer -= dt;
        if (w.streakTimer <= 0) w.killStreak = 0;
      }
      if (w.matchType === 'survival') this.updateSurvivalSpawner(dt);
      if (w.pvp.active) this.pvp.updateHostTick(dt);
    }

    for (let i = w.delayedActions.length - 1; i >= 0; i--) {
      const da = w.delayedActions[i];
      da.t -= dt;
      if (da.t <= 0) {
        w.delayedActions.splice(i, 1);
        try {
          da.fn();
        } catch {
          // ignore stale match action
        }
      }
    }

    if (w.touchAim && w.touchAim.active) {
      const aimPt = this.computeTouchAimWorldPoint(w.touchAim);
      w.mouse.wx = aimPt.x;
      w.mouse.wy = aimPt.y;
    } else {
      const mw = this.screenToWorld(w.mouse.sx, w.mouse.sy);
      w.mouse.wx = mw.x;
      w.mouse.wy = mw.y;
    }
    w.mouse.hoverTarget = findEnemyAt(w, w.mouse.wx, w.mouse.wy, 44);

    if (
      w.mode === 'play' &&
      w.mouse.rightDown &&
      w.player &&
      !w.player.dead &&
      w.player.dashT <= 0 &&
      w.player.jumpT <= 0
    ) {
      w.player.moveTarget = { x: clamp(w.mouse.wx, 95, w.arena.w - 95), y: clamp(w.mouse.wy, 95, w.arena.h - 95) };
    }

    if (w.movePing) {
      w.movePing.t += dt;
      if (w.movePing.t >= w.movePing.maxT) w.movePing = null;
    }

    for (let i = 0; i < w.party.length; i++) {
      const h = w.party[i];
      if (h !== w.player && !h.dead) {
        h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.04 * dt);
        h.qi = Math.min(h.maxQi, h.qi + 16 * dt);
        for (let s = 0; s < 4; s++) h.cds[s] = Math.max(0, h.cds[s] - dt);
      }
    }

    if (w.player && !w.player.dead) {
      if (w.mode === 'play') updatePlayerControl(w, this.save, this.combatCb, w.player);
      else if (w.mode === 'demo') updateDemoAI(this.skillCtx, dt);
      else {
        w.player.vx = 0;
        w.player.vy = 0;
        w.player.moving = false;
      }
      stepUnitPhysics(w, this.save, w.player, dt);
      stepUnitActiveAbilities(w, this.save, this.combatCb, w.player, dt);
    }

    for (let i = w.enemies.length - 1; i >= 0; i--) {
      const e = w.enemies[i];
      if (e.dead) {
        if (!e.isPvp) w.enemies.splice(i, 1);
        continue;
      }
      if (e.isPvp) {
        if (w.mode === 'play') this.pvp.updateOpponentControl(e);
        else {
          e.vx = 0;
          e.vy = 0;
          e.moving = false;
        }
      } else if (w.mode === 'play' || w.mode === 'demo') {
        if (e.isBoss) updateBossAI(w, this.save, this.combatCb, e, dt);
        else updateMobAI(w, this.save, this.combatCb, e);
      } else {
        e.vx = 0;
        e.vy = 0;
        e.moving = false;
      }
      stepUnitPhysics(w, this.save, e, dt);
      stepUnitActiveAbilities(w, this.save, this.combatCb, e, dt);
    }

    // Soft Unit Separation
    const units = w.enemies.filter((e) => !e.dead);
    if (w.player && !w.player.dead) units.push(w.player);
    for (let i = 0; i < units.length; i++) {
      for (let j = i + 1; j < units.length; j++) {
        const a = units[i];
        const b = units[j];
        if (a.jumpT > 0 || b.jumpT > 0 || a.dashT > 0 || b.dashT > 0) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minD = (a.radius + b.radius) * 0.82;
        const d = Math.hypot(dx, dy) || 0.01;
        if (d < minD) {
          const push = (minD - d) * 0.5;
          const nx = dx / d;
          const ny = dy / d;
          a.x = clamp(a.x - nx * push, 92, w.arena.w - 92);
          a.y = clamp(a.y - ny * push, 92, w.arena.h - 92);
          b.x = clamp(b.x + nx * push, 92, w.arena.w - 92);
          b.y = clamp(b.y + ny * push, 92, w.arena.h - 92);
        }
      }
    }

    updateProjectiles(w, this.save, this.combatCb, dt);
    updateTelegraphs(w, dt);
    updateDecals(w, this.save, this.combatCb, dt);
    updateEffectsAndParticles(w, dt);
    updateCamera(w, vs.w, vs.h, dt);
    if (w.mode === 'play') this.tickHudSync(rawDt);
  }

  private tickHudSync(rawDt: number) {
    this.hudSyncAcc += rawDt;
    if (this.hudSyncAcc >= 0.08) {
      this.hudSyncAcc = 0;
      this.emitSnapshot();
    }
  }

  /* ---- IMMUTABLE REACT UI SNAPSHOT ---- */
  getSnapshot(): UiSnapshot {
    const w = this.world;
    const hero = w.player;
    const diff = getDiff(this.save);
    const waveText = w.pvp.active
      ? `Hiệp ${w.pvp.round} / BO${w.pvp.bestOf}`
      : w.matchType === 'survival'
        ? `Đợt ${w.waveIdx} • Sinh Tồn`
        : `Đợt ${w.waveIdx + 1}/${Math.max(1, w.waves.length)}`;

    let playerSnap: UiSnapshot['player'] = null;
    if (hero) {
      const art = SHAOLIN_72[hero.shaolinIdx % SHAOLIN_72.length];
      let passiveText = hero.def.passive || '';
      if (hero.def.id === 'cuu_ma_tri') {
        if (hero.dharmaFormTimer && hero.dharmaFormTimer > 0) {
          passiveText = `☸ PHÁP TƯỚNG MINH VƯƠNG (${hero.dharmaFormTimer.toFixed(1)}s): 3 Đại Pháp Luân tự xả Hỏa Đao & giảm 35% hồi chiêu Q/W/E!`;
        } else {
          const nextEmp = 3 - (hero.shaolinCount % 3);
          passiveText = `72 Tuyệt Kỹ: ${art.name} (${art.hanzi}) • Còn ${nextEmp} chiêu cường hóa +30% & -1.4s hồi chiêu!`;
        }
      } else if (hero.def.id === 'hu_truc' && hero.orbitOrbsTimer && hero.orbitOrbsTimer > 0) {
        passiveText = `☯ TAM CHÂU ÂM DƯƠNG (${hero.orbitOrbsTimer.toFixed(1)}s): Tự động chắn tiêu hủy đạn địch & tích Sinh Tử Phù!`;
      } else if (hero.def.id === 'doan_du') {
        const ddFormNames = ['I. Thiếu Thương Đại Kiếm Đỏ', 'II. Thương Dương 3-Tia', 'III. Thiếu Trạch Cong Chữ S'];
        const formTxt = ddFormNames[(hero.ddQForm || 0) % 3];
        if (hero.stealthTimer && hero.stealthTimer > 0) {
          passiveText = `☯ LĂNG BA ẨN THÂN (${hero.stealthTimer.toFixed(1)}s): TÀNG HÌNH (+35% tốc chạy, địch mất dấu) • Tung [Q] / đánh để PHÁ ẨN CHÍ MẠNG!`;
        } else if (hero.empNextAA) {
          passiveText = `⚡ SONG KIẾM SẴN SÀNG (-0.5s hồi Q)! • Thế [Q] kế: ${formTxt}`;
        } else {
          passiveText = `Lục Mạch Ẩn Kiếm • Thế [Q] kế: ${formTxt} • [W]/[R] hoặc bước vào [E] để TÀNG HÌNH!`;
        }
      } else if (hero.def.id === 'tieu_phong') {
        const missPct = Math.min(80, Math.max(0, Math.round((1 - hero.hp / Math.max(1, hero.maxHp)) * 100)));
        const bonusDmg = Math.round(missPct * (hero.isPvp ? 0.195 : 0.25));
        const bonusVamp = Math.round(missPct * (hero.isPvp ? 0.09 : 0.15));
        if (hero.dragonRageTimer && hero.dragonRageTimer > 0) {
          passiveText = `🔥 LONG THẦN BỘC PHÁT (${hero.dragonRageTimer.toFixed(1)}s): +25% Tốc Chạy • Giảm 35% hồi [Q] • Hào Khí +${bonusDmg}% ST / +${bonusVamp}% Hút Máu!`;
        } else if (hero.tpQWindow && hero.tpQWindow > 0 && hero.tpQStage) {
          const stName = hero.tpQStage === 1 ? 'II. Song Long Thủ Thủy' : 'III. Kháng Long Hữu Hối';
          passiveText = `🐉 TAM LIÊN THỨC (${hero.tpQWindow.toFixed(1)}s): Bấm [Q] ra ${stName}! • Hào Khí +${bonusDmg}% ST / +${bonusVamp}% Hút Máu`;
        } else if (missPct >= 10) {
          passiveText = `🔥 HÀO KHÍ BẤT KHUẤT: Đang nhận +${bonusDmg}% Sát Thương & +${bonusVamp}% Hút Máu • 3 đòn nổ Long Hồn hồi 2.6% HP!`;
        }
      } else if (hero.def.id === 'mo_dung_phuc') {
        const st = hero.starStacks || 0;
        const retPct = hero.isPvp ? '80%' : '112%';
        passiveText = `✦ Tinh Di Kiếm Ý: ${st}/3 Ấn Tinh Quang${st === 2 ? ' — ĐÒN KẾ PHÓNG HÀN TINH XUYÊN GIÁP!' : ` • Phản kính [E] trả ${retPct} sát thương chặn được!`}`;
      } else if (hero.def.id === 'du_than_chi') {
        const vampTxt = hero.isPvp ? '10.5%' : '13.5%';
        const wormVampTxt = hero.isPvp ? '12%' : '15.5%';
        if (hero.giantTimer && hero.giantTimer > 0) {
          passiveText = `🦂 BĂNG TẰM VƯƠNG KHỔNG LỒ HÓA (${hero.giantTimer.toFixed(1)}s): Đàn 6 Băng Tằm truy sát hút ${wormVampTxt} Máu!`;
        } else if (hero.berserkTimer && hero.berserkTimer > 0) {
          passiveText = `🛡 DỊCH CÂN CUỒNG HUYẾT (${hero.berserkTimer.toFixed(1)}s): +28% Tốc Đánh chém lan độc & hút ${vampTxt} Máu!`;
        } else if (hero.empNextAA) {
          passiveText = '🛡 DỊCH CÂN CƯỜNG HÓA SẴN SÀNG! Đòn đánh kế tiếp gây +24% ST & 2 tầng Băng Tằm Hàn Độc!';
        }
      }
      if (hero.def.id === 'mo_dung_bac' && hero.reflectTimer > 0) {
        const absPct = hero.isPvp ? '26%' : '55%';
        passiveText = `🪞 ĐẠI TRẬN ĐẨU CHUYỂN TINH DI (${hero.reflectTimer.toFixed(1)}s): Phản vạn đạn (kể cả Chiêu Cuối) & hấp thụ ${absPct} mọi ST giáng trả!`;
      } else if (hero.def.id === 'tieu_vien_son') {
        passiveText = 'Thiết quyền ' + (hero.ironHits ?? 0) + '/3 • E đặt dấu rạn, Q hoặc R phá dấu. R trúng tâm hồi Q.';
      } else if (hero.def.id === 'ly_thu_thuy' && hero.prismWall && hero.prismWall.until > w.time) {
        const vt = hero.votuongStacks || 0;
        passiveText = `💎 Tường Gương Lưu Ly còn ${(hero.prismWall.until - w.time).toFixed(1)}s • Bắn [Q] xuyên gương khúc xạ tách đôi • Quất [E] đập vỡ kính choáng!${vt > 0 ? ` (Vô Tướng ×${vt})` : ''}`;
      } else if (hero.def.id === 'ly_thu_thuy' && (hero.votuongStacks || 0) > 0) {
        passiveText = `✦ Vô Tướng Chân Khí ×${hero.votuongStacks}/3 • Đánh thường phóng Bạch Lụa Kiếm Mang xuyên thấu, hồi Máu +6 Nội Lực & giảm hồi Q/E!`;
      } else if (hero.spatialRift && hero.spatialRift.until > w.time) {
        passiveText = `🌀 Khe Nứt Không Gian còn ${(hero.spatialRift.until - w.time).toFixed(1)}s • Đặt [E] hoặc [R] lên Khe Nứt kích nổ Càn Khôn Đại Chấn!`;
      } else if (hero.orchard && hero.orchard.until > w.time) {
        passiveText = 'Mai Hoa còn ' + (hero.orchard.until - w.time).toFixed(1) + ' giây • W xuyên hoa để chuyển trận.';
      }
      playerSnap = {
        id: hero.def.id,
        name: hero.name,
        seal: hero.def.seal,
        hp: Math.ceil(hero.hp),
        maxHp: hero.maxHp,
        shield: Math.ceil(hero.shield),
        qi: Math.floor(hero.qi),
        maxQi: hero.maxQi,
        cds: [hero.cds[0], hero.cds[1], hero.cds[2], hero.cds[3]],
        parryCd: hero.parryCd,
        flashCd: hero.flashCd,
        healCd: hero.healCd,
        dead: hero.dead,
        passiveText,
        shaolinCount: hero.shaolinCount,
        shaolinArtName: art.name,
        starStacks: hero.starStacks || 0,
        stealthTimer: hero.stealthTimer || 0,
        tpQStage: hero.tpQStage || 0,
        tpQWindow: hero.tpQWindow || 0,
        ddQForm: hero.ddQForm || 0,
        dragonRageTimer: hero.dragonRageTimer || 0,
        skills: hero.def.skills || [],
      };
    }

    const boss = w.boss && !w.boss.dead && !w.pvp.active
      ? {
          id: w.boss.def.id,
          name: w.boss.name,
          seal: w.boss.def.seal,
          artTag: w.bossArtLabel || w.boss.def.role || '',
          hp: Math.ceil(w.boss.hp),
          maxHp: w.boss.maxHp,
          shield: Math.ceil(w.boss.shield),
          phase: (w.boss.phase3 ? 3 : w.boss.phase2 ? 2 : 1) as 1 | 2 | 3,
        }
      : null;

    const cutscene =
      w.mode === 'cutscene' && w.chapter && w.csList[w.csIdx]
        ? {
            chapterNum: w.chapter.num,
            chapterTitle: w.chapter.title,
            arenaId: w.chapter.arena,
            sceneTag: w.csList[w.csIdx].scene || w.chapter.sceneTag,
            stepIdx: w.csIdx,
            totalSteps: w.csList.length,
            step: w.csList[w.csIdx],
            shownText: w.csFullText.slice(0, Math.floor(w.csShownChars)),
            finishedTyping: w.csShownChars >= w.csFullText.length,
          }
        : null;

    return {
      layer: this.layer,
      modal: this.modal,
      audioHigh: AudioFX.isHigh(),
      autoAttackOn: w.autoAttackOn,
      perfMode: this.getPerfMode(),
      fps: Math.max(1, Math.round(this.fpsEma)),
      save: this.save,
      duelCfg: w.duelCfg,
      matchType: w.matchType,
      arenaId: w.arena.id,
      arenaShortName: w.arena.name.split('•')[0].trim(),
      diffName: w.pvp.active ? 'SOLO PVP' : diff.name,
      waveText,
      enemiesCount: w.enemies.filter((e) => !e.dead).length,
      kills: w.kills,
      player: playerSnap,
      party: w.party.map((h, i) => ({
        id: h.def.id as PlayableHeroId,
        name: h.name,
        seal: h.def.seal,
        hpPct: clamp((h.hp / Math.max(1, h.maxHp)) * 100, 0, 100),
        dead: h.dead,
        active: i === w.partyIdx,
      })),
      boss,
      pvpHud: w.pvp.active
        ? {
            active: true,
            mode: w.pvp.mode,
            pingMs: w.pvp.ping,
            p1Name: w.pvp.p1Name,
            p2Name: w.pvp.p2Name,
            p1Score: w.pvp.p1Score,
            p2Score: w.pvp.p2Score,
            round: w.pvp.round,
            bestOf: w.pvp.bestOf,
          }
        : null,
      cutscene,
      announcer: { ...this.announcer },
      banter: { ...this.banter },
      result: this.result ? { ...this.result } : null,
      pvpLobby: { ...this.pvp.lobby },
    };
  }
}

export const gameController = new GameController();
