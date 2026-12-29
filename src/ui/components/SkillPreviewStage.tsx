import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { AudioFX } from '../../audio/AudioFX';
import { ARENAS } from '../../data/arenas';
import { CHAMPIONS } from '../../data/champions';
import { AIM_TYPE_VI, CHAMPION_COMBOS, type ComboStepKey } from '../../data/combos';
import type { CombatCallbacks } from '../../engine/combat';
import {
  stepUnitActiveAbilities,
  stepUnitPhysics,
  updateDecals,
  updateEffectsAndParticles,
  updateProjectiles,
  updateTelegraphs,
} from '../../engine/simulation';
import { type SkillContext, castSkill } from '../../engine/skills';
import { clearArenaEntities, createInitialWorld, createUnit, spawnEffect } from '../../engine/world';
import {
  drawDecals,
  drawFloaters,
  drawProjectiles,
  drawSingleEffect,
  drawTopEffects,
} from '../../renderer/vfxCanvas';
import { drawUnit, drawUnitOverhead } from '../../renderer/wuxiaRig';
import type { PlayableHeroId, SaveData, SkillDef, Unit, WorldState } from '../../types/game';
import { SkillIcon } from './SkillIcon';

interface SkillPreviewStageProps {
  heroId: PlayableHeroId;
  compact?: boolean;
}

const PREVIEW_ARENA_W = 860;
const PREVIEW_ARENA_H = 420;
const HERO_HOME_X = 245;
const HERO_HOME_Y = 235;
const DUMMY_HOME_X = 565;
const DUMMY_HOME_Y = 235;

const PREVIEW_SAVE: SaveData = {
  qi: 0,
  cleared: [],
  meridians: { nham: 0, doc: 0, xung: 0, ky: 0 },
  difficulty: 'cao_thu',
  perfMode: 'high',
};

const NOOP_CB: CombatCallbacks = {
  onAnnounce: () => {},
  onPvpRoundKO: () => {},
  onCheckWaveProgression: () => {},
  onSwitchPartyHero: () => {},
  onFinishMatch: () => {},
};

const KEY_CHIP_COLORS: Record<ComboStepKey, string> = {
  Q: 'border-[#7ce3ff] bg-[#10324a] text-[#b4f2ff]',
  W: 'border-[#7cf5c4] bg-[#10382a] text-[#a8ffdd]',
  E: 'border-[#c49bff] bg-[#2a1945] text-[#e5d4ff]',
  R: 'border-[#ffcf5c] bg-[#592310] text-[#fff0a8]',
  AA: 'border-white/35 bg-white/10 text-[#f2e8d5]',
  D: 'border-[#ffe28a] bg-[#3b2f10] text-[#ffefa8]',
};

function spawnIncomingPreviewOrbs(world: WorldState, dummy: Unit, hero: Unit) {
  const dx = hero.x - dummy.x;
  const dy = hero.y - dummy.y;
  const baseA = Math.atan2(dy, dx);
  [-0.1, 0.1].forEach((off) => {
    const a = baseA + off;
    const spd = 480;
    world.projectiles.push({
      kind: 'sword_wave',
      team: 'enemy',
      owner: dummy,
      x: dummy.x + Math.cos(a) * 24,
      y: dummy.y + Math.sin(a) * 24,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      speed: spd,
      radius: 16,
      len: 44,
      dmg: 140,
      color: '#ff5238',
      life: 1.4,
      t: 0,
      pierce: false,
      hitSet: new Set(),
      seed: Math.random() * 10,
    });
  });
}

function drawPreviewBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, accent: string) {
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, w * 0.65);
  bg.addColorStop(0, '#181e2b');
  bg.addColorStop(0.62, '#0f131c');
  bg.addColorStop(1, '#080a0f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle dojo stone grid
  ctx.strokeStyle = 'rgba(216, 174, 96, 0.08)';
  ctx.lineWidth = 1;
  const step = 44;
  ctx.beginPath();
  for (let x = 22; x < w; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
  }
  for (let y = 20; y < h; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
  }
  ctx.stroke();

  // Martial training ring in center
  ctx.save();
  ctx.translate(w * 0.5, h * 0.54);
  ctx.scale(1, 0.48);
  ctx.strokeStyle = accent + '44';
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, Math.min(w, h) * 0.62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

export const SkillPreviewStage = memo(function SkillPreviewStage({
  heroId,
  compact = false,
}: SkillPreviewStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const def = CHAMPIONS[heroId] || CHAMPIONS.tieu_phong;
  const guide = CHAMPION_COMBOS[heroId] || CHAMPION_COMBOS.tieu_phong;
  const skills = (def.skills || []) as SkillDef[];

  const [selectedSkillIdx, setSelectedSkillIdx] = useState<number>(0);
  const [mode, setMode] = useState<'combo' | 'single'>('combo');
  const [comboStepIdx, setComboStepIdx] = useState<number>(0);
  const [bannerText, setBannerText] = useState<string>('');

  // Mutable simulation state held inside ref (zero React overhead per frame!)
  const simRef = useRef<{
    world: WorldState;
    ctx: SkillContext;
    hero: Unit | null;
    dummy: Unit | null;
    mode: 'combo' | 'single';
    singleIdx: number;
    seqIdx: number;
    timer: number;
    audible: boolean;
    heroId: PlayableHeroId;
  } | null>(null);

  const resetPositions = useCallback((w: WorldState, hero: Unit, dummy: Unit, clearAll = false, preserveCycle = false) => {
    const prevTpStage = preserveCycle ? hero.tpQStage || 0 : 0;
    const prevTpWin = preserveCycle ? hero.tpQWindow || 0 : 0;
    const prevDdForm = preserveCycle ? hero.ddQForm || 0 : 0;
    if (clearAll) {
      w.projectiles.length = 0;
      w.decals.length = 0;
      w.effects.length = 0;
      w.particles.length = 0;
      w.floaters.length = 0;
      w.delayedActions.length = 0;
      w.telegraphs.length = 0;
    }
    hero.x = HERO_HOME_X;
    hero.y = HERO_HOME_Y;
    hero.vx = 0;
    hero.vy = 0;
    hero.jumpT = 0;
    hero.jumpZ = 0;
    hero.dashT = 0;
    hero.pullT = 0;
    hero.facing = 0;
    hero.hp = hero.maxHp;
    hero.qi = hero.maxQi;
    hero.shield = 0;
    hero.cds = [0, 0, 0, 0];
    hero.stunTimer = 0;
    hero.freezeTimer = 0;
    hero.slowTimer = 0;
    hero.reflectTimer = 0;
    hero.reflectDamageStored = 0;
    hero.orbitOrbsTimer = 0;
    hero.dharmaFormTimer = 0;
    hero.berserkTimer = 0;
    hero.giantTimer = 0;
    hero.unstoppableTimer = 0;
    hero.venomTetherTimer = 0;
    hero.venomTetherTarget = null;
    hero.stealthTimer = 0;
    hero.stealthLockout = 0;
    hero.stealthAmbushReady = false;
    hero.dragonRageTimer = 0;
    hero.tpQStage = prevTpStage;
    hero.tpQWindow = prevTpWin;
    hero.ddQForm = prevDdForm;
    hero.spatialRift = hero.prismWall = hero.starField = hero.orchard = undefined;
    hero.votuongStacks = 0;
    hero.moonUntil = dummy.faultUntil = 0;
    hero.ironHits = 0;
    dummy.petals = dummy.swallow = undefined;
    hero.castPose = 0;
    hero.attackAnim = 0;
    for (let i = 0; i < hero.ribbon.length; i++) {
      hero.ribbon[i].x = HERO_HOME_X - i * 6;
      hero.ribbon[i].y = HERO_HOME_Y;
    }

    dummy.x = DUMMY_HOME_X;
    dummy.y = DUMMY_HOME_Y;
    dummy.vx = 0;
    dummy.vy = 0;
    dummy.pullT = 0;
    dummy.dashT = 0;
    dummy.hp = dummy.maxHp;
    dummy.facing = Math.PI;
    dummy.stunTimer = 0;
    dummy.freezeTimer = 0;
    dummy.slowTimer = 0;
    dummy.dragonStacks = 0;
    dummy.iceStacks = 0;
    dummy.venomStacks = 0;
  }, []);

  const executePreviewSkill = useCallback(
    (skillIdx: number, audible: boolean, forceIncomingOrb = false) => {
      const sim = simRef.current;
      if (!sim || !sim.hero || !sim.dummy) return;
      const { world, ctx, hero, dummy } = sim;

      // Always keep hero ready & well-framed inside the preview dojo
      hero.cds = [0, 0, 0, 0];
      hero.qi = hero.maxQi;
      hero.stunTimer = 0;
      hero.freezeTimer = 0;
      if (dummy.hp < dummy.maxHp * 0.4) dummy.hp = dummy.maxHp;

      const sk = hero.def.skills?.[skillIdx];
      if (!sk) return;

      // For reflect / barrier-block skills (Hư Trúc E / Mộ Dung Phục E / Mộ Dung Bác R / Lý Thu Thủy W Prism Wall), fire mock enemy orbs!
      const isReflectSkill = sk.kind === 'ht_e' || sk.kind === 'mdp_e' || sk.kind === 'mdb_r' || sk.kind === 'ltt_w' || forceIncomingOrb;
      if (isReflectSkill) {
        spawnIncomingPreviewOrbs(world, dummy, hero);
        if (sk.kind === 'mdb_r') {
          world.delayedActions.push({
            t: 0.36,
            fn: () => {
              const a = Math.atan2(hero.y - dummy.y, hero.x - dummy.x);
              const spd = 520;
              world.projectiles.push({
                kind: 'dragon_ult',
                isUlt: true,
                team: 'enemy',
                owner: dummy,
                x: dummy.x + Math.cos(a) * 28,
                y: dummy.y + Math.sin(a) * 28,
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd,
                speed: spd,
                radius: 22,
                len: 64,
                dmg: 220,
                color: '#ff6428',
                life: 1.5,
                t: 0,
                pierce: false,
                hitSet: new Set(),
                seed: Math.random() * 10,
              });
            },
          });
        }
      }

      // Compute ideal aim point for the preview showcase
      let aimX = dummy.x;
      let aimY = dummy.y;
      if (sk.kind === 'ltt_w') {
        // Dash diagonally so the Crystal Prism Wall stands directly between Lý Thu Thủy & Dummy (blocks orbs, refracts Q, shatters on E!)
        aimX = hero.x + 88;
        aimY = HERO_HOME_Y - 70;
      } else if (sk.kind === 'mdb_w') {
        // Blink across toward Dummy so Di Hình Hoán Vị spatially swaps Dummy straight into the Spatial Rift!
        aimX = dummy.x - 10;
        aimY = dummy.y - 36;
      } else if (sk.kind === 'tvs_w' && sim.mode === 'single') {
        dummy.x = hero.x + 122;
        dummy.stunTimer = 1.15;
      } else if (sk.kind === 'dd_w') {
        // Flank diagonally so both the Bagua Decoy and stealthed Đoàn Dự are clearly visible!
        aimX = Math.min(dummy.x - 95, hero.x + 175);
        aimY = HERO_HOME_Y - 68;
      } else if (sk.kind === 'dd_e') {
        // Place Black Hole right in front of dummy so subsequent Q refracts cleanly through it!
        aimX = dummy.x - 45;
        aimY = dummy.y;
      } else if (sk.kind === 'tp_e') {
        aimX = dummy.x - 48;
        aimY = dummy.y;
      } else if (sk.kind === 'mdp_w') {
        // Dash right past the dummy so Echo Clone cuts straight through the dummy!
        aimX = Math.min(PREVIEW_ARENA_W - 140, dummy.x + 70);
        aimY = dummy.y;
      } else if (sk.kind === 'ht_w' || sk.kind === 'dtc_w') {
        aimX = dummy.x;
        aimY = dummy.y;
      }

      const prevSuppressed = !audible;
      AudioFX.setSfxSuppressed(prevSuppressed);
      try {
        if (isReflectSkill) {
          // Slight delay so incoming red orbs travel halfway before being intercepted/reflected!
          world.delayedActions.push({
            t: 0.16,
            fn: () => {
              AudioFX.setSfxSuppressed(prevSuppressed);
              try {
                castSkill(ctx, hero, skillIdx, false, { x: aimX, y: aimY });
              } finally {
                AudioFX.setSfxSuppressed(false);
              }
            },
          });
        } else {
          castSkill(ctx, hero, skillIdx, false, { x: aimX, y: aimY });
        }
      } finally {
        AudioFX.setSfxSuppressed(false);
      }
    },
    []
  );

  // Trigger single skill preview immediately (with real audio!)
  const handleSelectSkill = useCallback(
    (idx: number) => {
      const sim = simRef.current;
      setSelectedSkillIdx(idx);
      setMode('single');
      const sk = skills[idx];
      if (sk) setBannerText(`[${sk.key}] ${sk.name}`);
      if (!sim || !sim.hero || !sim.dummy) return;
      sim.mode = 'single';
      sim.singleIdx = idx;
      sim.audible = true;
      resetPositions(sim.world, sim.hero, sim.dummy, true);
      executePreviewSkill(idx, true);
      const isCyclingQ = idx === 0 && (sim.heroId === 'tieu_phong' || sim.heroId === 'doan_du');
      sim.timer = idx === 3 ? 2.5 : isCyclingQ ? 1.05 : sk?.kind === 'dd_w' ? 2.4 : 1.75;
    },
    [executePreviewSkill, resetPositions, skills]
  );

  // Trigger full choreographed combo preview (with real audio!)
  const handlePlayCombo = useCallback(() => {
    const sim = simRef.current;
    setMode('combo');
    setComboStepIdx(0);
    const first = guide.previewSequence[0];
    if (first) {
      setSelectedSkillIdx(first.skillIdx);
      setBannerText(`COMBO: ${first.label}`);
    }
    if (!sim || !sim.hero || !sim.dummy) return;
    sim.mode = 'combo';
    sim.seqIdx = 0;
    sim.audible = true;
    resetPositions(sim.world, sim.hero, sim.dummy, true);
    if (first) {
      executePreviewSkill(first.skillIdx, true, !!first.spawnIncomingOrb);
      sim.seqIdx = 1;
      sim.timer = first.delayAfter;
    }
  }, [executePreviewSkill, guide.previewSequence, resetPositions]);

  // Initialize / switch champion in isolated preview WorldState + run lightweight 60fps 2D loop
  useEffect(() => {
    const world = createInitialWorld();
    world.mode = 'demo';
    world.arena = { ...ARENAS.shaolin, w: PREVIEW_ARENA_W, h: PREVIEW_ARENA_H };
    world.cam = { x: 405, y: 220, zoom: 1, targetZoom: 1 };
    clearArenaEntities(world);

    const hero = createUnit(world, PREVIEW_SAVE, heroId, 'player', HERO_HOME_X, HERO_HOME_Y, {
      hp: 99999,
    });
    hero.hp = hero.maxHp;
    hero.scale = 1.08;

    const dummy = createUnit(world, PREVIEW_SAVE, 'tuhien_kiem', 'enemy', DUMMY_HOME_X, DUMMY_HOME_Y, {
      name: 'Mộc Nhân Thử Chiêu',
      hp: 99999,
      atk: 45,
      isBoss: false,
    });
    dummy.scale = 1.04;
    dummy.facing = Math.PI;

    world.player = hero;
    world.enemies = [dummy];

    const skillCtx: SkillContext = {
      world,
      save: PREVIEW_SAVE,
      cb: NOOP_CB,
      screenToWorld: () => ({ x: dummy.x, y: dummy.y }),
    };

    const g = CHAMPION_COMBOS[heroId] || CHAMPION_COMBOS.tieu_phong;
    const firstStep = g.previewSequence[0];

    simRef.current = {
      world,
      ctx: skillCtx,
      hero,
      dummy,
      mode: 'combo',
      singleIdx: 0,
      seqIdx: 0,
      timer: 0.35,
      audible: false, // Passive auto-loop on champion switch stays quiet until user clicks a skill/combo!
      heroId,
    };

    setMode('combo');
    setComboStepIdx(0);
    setSelectedSkillIdx(firstStep ? firstStep.skillIdx : 0);
    setBannerText(firstStep ? `COMBO: ${firstStep.label}` : '');

    spawnEffect(world, { kind: 'shockwave', x: HERO_HOME_X, y: HERO_HOME_Y, r0: 10, r1: 75, color: hero.def.col.aura, dur: 0.38 });

    let rafId = 0;
    let lastTs = performance.now();

    const stepLoop = (ts: number) => {
      rafId = requestAnimationFrame(stepLoop);
      if (typeof document !== 'undefined' && document.hidden) {
        lastTs = ts;
        return;
      }

      const sim = simRef.current;
      const canvas = canvasRef.current;
      if (!sim || !canvas || !sim.hero || !sim.dummy) return;

      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const w = sim.world;
      w.time += dt;
      if (w.shake > 0) w.shake = Math.max(0, w.shake - dt * 2.8);

      // Step delayed multi-hit skill effects (36 swords, 9 star swords, 8 ice pillars, 3 Buddha palms!)
      for (let i = w.delayedActions.length - 1; i >= 0; i--) {
        const da = w.delayedActions[i];
        da.t -= dt;
        if (da.t <= 0) {
          w.delayedActions.splice(i, 1);
          const suppress = !sim.audible;
          AudioFX.setSfxSuppressed(suppress);
          try {
            da.fn();
          } catch {
            // ignore stale preview callback
          } finally {
            AudioFX.setSfxSuppressed(false);
          }
        }
      }

      // Gently spring hero & dummy back toward home anchors when idle so they stay framed
      const h = sim.hero;
      const d = sim.dummy;
      if (d.pullT <= 0 && d.stunTimer <= 0 && d.freezeTimer <= 0) {
        d.x += (DUMMY_HOME_X - d.x) * Math.min(1, dt * 2.2);
        d.y += (DUMMY_HOME_Y - d.y) * Math.min(1, dt * 2.2);
      }
      if (d.hp < d.maxHp * 0.5) d.hp = d.maxHp;
      if (h.hp < h.maxHp * 0.5) h.hp = h.maxHp;

      stepUnitPhysics(w, PREVIEW_SAVE, h, dt);
      stepUnitPhysics(w, PREVIEW_SAVE, d, dt);
      const suppress = !sim.audible;
      AudioFX.setSfxSuppressed(suppress);
      try {
        stepUnitActiveAbilities(w, PREVIEW_SAVE, NOOP_CB, h, dt);
        updateProjectiles(w, PREVIEW_SAVE, NOOP_CB, dt);
        updateTelegraphs(w, dt);
        updateDecals(w, PREVIEW_SAVE, NOOP_CB, dt);
        updateEffectsAndParticles(w, dt);
      } finally {
        AudioFX.setSfxSuppressed(false);
      }

      // Advance preview choreography timer
      sim.timer -= dt;
      if (sim.timer <= 0) {
        const seq = (CHAMPION_COMBOS[sim.heroId] || CHAMPION_COMBOS.tieu_phong).previewSequence;
        if (sim.mode === 'combo') {
          const curStep = seq[sim.seqIdx % seq.length];
          if (sim.seqIdx === 0) {
            resetPositions(w, h, d, false);
          }
          setComboStepIdx(sim.seqIdx % seq.length);
          setSelectedSkillIdx(curStep.skillIdx);
          setBannerText(`COMBO: ${curStep.label}`);
          executePreviewSkill(curStep.skillIdx, sim.audible, !!curStep.spawnIncomingOrb);
          sim.seqIdx++;
          if (sim.seqIdx >= seq.length) {
            sim.seqIdx = 0;
            sim.audible = false; // Play audio once on user click, then loop quietly
            sim.timer = curStep.delayAfter + 0.55;
          } else {
            sim.timer = curStep.delayAfter;
          }
        } else {
          // Repeat single skill cleanly (cycle through all 3 stages/forms for Tiêu Phong Q & Đoàn Dự Q!)
          const isCyclingQ = sim.singleIdx === 0 && (sim.heroId === 'tieu_phong' || sim.heroId === 'doan_du');
          const isDdStealth = sim.singleIdx === 1 && sim.heroId === 'doan_du';
          resetPositions(w, h, d, false, isCyclingQ);
          sim.audible = false; // Repeat loops quietly after initial audible cast
          executePreviewSkill(sim.singleIdx, false);
          sim.timer = sim.singleIdx === 3 ? 2.4 : isCyclingQ ? 1.05 : isDdStealth ? 2.4 : 1.7;
        }
      }

      // Render crisp 2D preview frame
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const cw = canvas.width;
      const ch = canvas.height;
      const scale = Math.min(cw / 610, ch / 315);
      const sh = w.shake * w.shake * 7;
      const ox = sh > 0.05 ? (Math.random() - 0.5) * sh : 0;
      const oy = sh > 0.05 ? (Math.random() - 0.5) * sh : 0;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      drawPreviewBackdrop(ctx, cw, ch, h.def.col.aura);

      ctx.save();
      ctx.translate(cw * 0.5 + ox, ch * 0.54 + oy);
      ctx.scale(scale, scale);
      ctx.translate(-405, -235);

      // 1. Ground decals
      if (w.decals.length > 0) drawDecals(ctx, w);

      // 2. Units & sorted effects
      const drawables: Array<{ y: number; run: () => void }> = [
        { y: h.y, run: () => drawUnit(ctx, h, w) },
        { y: d.y, run: () => drawUnit(ctx, d, w) },
      ];
      for (let i = 0; i < w.effects.length; i++) {
        const ef = w.effects[i];
        if (ef.layer === 'sorted') drawables.push({ y: ef.y || 0, run: () => drawSingleEffect(ctx, ef, w) });
      }
      drawables.sort((a, b) => a.y - b.y);
      for (let i = 0; i < drawables.length; i++) drawables[i].run();

      drawUnitOverhead(ctx, h, w);
      drawUnitOverhead(ctx, d, w);

      // 3. Projectiles & top VFX
      drawProjectiles(ctx, w);
      drawTopEffects(ctx, w);

      // 4. Crisp additive preview particles
      for (let i = 0; i < w.particles.length; i++) {
        const pt = w.particles[i];
        const lr = Math.max(0, 1 - pt.t / Math.max(0.01, pt.life));
        const r = Math.max(1, pt.size * (pt.shrink ? 0.35 + 0.65 * lr : 1));
        ctx.save();
        ctx.globalAlpha = Math.min(1, lr * (pt.alpha || 1));
        if (pt.add) ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = pt.color;
        if (pt.shape === 'spark') {
          ctx.translate(pt.x, pt.y);
          ctx.rotate(Math.atan2(pt.vy, pt.vx));
          ctx.fillRect(-r * 1.9, -r * 0.45, r * 3.8, r * 0.9);
        } else {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 5. Damage & status floaters
      if (w.floaters.length > 0) drawFloaters(ctx, w);

      ctx.restore();
    };

    rafId = requestAnimationFrame(stepLoop);
    return () => {
      cancelAnimationFrame(rafId);
      AudioFX.setSfxSuppressed(false);
    };
  }, [heroId, executePreviewSkill, resetPositions]);

  const activeSkill = skills[selectedSkillIdx] || skills[0];

  if (compact) {
    return (
      <div className="p-2.5 bg-black/55 border border-[#d6ad5e]/40 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="seal px-1.5 py-0.5 text-[10px] shrink-0">{def.seal}</span>
            <span className="text-xs font-bold text-[#ffeaad] truncate">
              Preview Chiêu &amp; Combo: {def.name}
            </span>
            <span className="text-[10px] px-1.5 py-0.5 bg-[#16273b] border border-[#6be8ff]/45 text-[#9ef0ff] shrink-0">
              {guide.difficulty}
            </span>
          </div>
          <button
            type="button"
            onClick={handlePlayCombo}
            className={`wx-btn !py-0.5 !px-2.5 text-[11px] ${mode === 'combo' ? 'wx-btn-primary' : 'wx-btn-gold'}`}
          >
            ▶ Xem Combo Mẫu
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-stretch">
          {/* Compact Live Canvas */}
          <div className="md:col-span-6 relative border border-[#d6ad5e]/35 bg-[#080a0f] overflow-hidden rounded-sm">
            <canvas ref={canvasRef} width={440} height={176} className="w-full h-[148px] block object-cover" />
            {bannerText && (
              <div className="absolute top-1.5 left-1.5 px-2 py-0.5 bg-black/75 border border-[#d6ad5e]/55 text-[10px] font-bold text-[#ffe899]">
                {bannerText}
              </div>
            )}
            <div className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 bg-black/70 text-[9px] text-[#9eb4cc] font-mono">
              Bấm Q/W/E/R để xem thử
            </div>
          </div>

          {/* Skill Buttons + Quick Combos */}
          <div className="md:col-span-6 flex flex-col justify-between gap-2">
            <div className="grid grid-cols-4 gap-1.5">
              {skills.map((sk, idx) => {
                const isSel = selectedSkillIdx === idx;
                return (
                  <button
                    key={sk.key}
                    type="button"
                    onClick={() => handleSelectSkill(idx)}
                    className={`p-1.5 border text-left cursor-pointer transition flex flex-col items-center gap-0.5 ${
                      isSel
                        ? 'border-[#ffe28a] bg-[#d6a84c]/25'
                        : 'border-white/15 bg-black/55 hover:border-[#d6ad5e]/55'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-[10px] font-mono font-bold text-[#ffe28a]">{sk.key}</span>
                      <span className="text-[9px] font-mono text-[#7ce3ff]">{sk.cd}s</span>
                    </div>
                    <SkillIcon skill={sk} />
                    <span className="text-[9px] font-bold text-[#fff1d4] truncate max-w-full">{sk.short}</span>
                  </button>
                );
              })}
            </div>

            {activeSkill && (
              <div className="text-[11px] text-[#dcd0b8] leading-snug bg-black/45 px-2 py-1.5 border border-white/10">
                <strong className="text-[#ffe28a]">
                  [{activeSkill.key}] {activeSkill.name}:
                </strong>{' '}
                {activeSkill.desc}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
              <span className="font-bold text-[#ffcf5c]">Combo chuẩn:</span>
              {guide.combos[1].steps.map((k, i) => (
                <span key={`${k}-${i}`} className="inline-flex items-center gap-1">
                  <span className={`px-1.5 py-0.5 font-mono font-bold border ${KEY_CHIP_COLORS[k]}`}>{k}</span>
                  {i < guide.combos[1].steps.length - 1 && <span className="text-[#a89b84]">→</span>}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3 bg-[#0a0d14]/90 border border-[#d6ad5e]/45 space-y-3">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="seal px-2 py-0.5 text-[11px] shrink-0">{def.seal}</span>
          <div className="min-w-0">
            <div className="font-bold text-sm text-[#ffeaad] flex items-center gap-2 flex-wrap">
              <span>Tâm Pháp &amp; Demo Chiêu Thức — {def.name}</span>
              <span className="text-[10px] font-normal px-1.5 py-0.5 bg-[#13263a] border border-[#6be8ff]/50 text-[#9cf0ff]">
                {guide.difficulty}
              </span>
            </div>
            <div className="text-[11px] text-[#b8c6d8] truncate">{guide.playstyle}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={handlePlayCombo}
          className={`wx-btn !py-1 !px-3 text-xs shrink-0 ${mode === 'combo' ? 'wx-btn-primary' : 'wx-btn-gold'}`}
        >
          ⚡ Chạy Demo Combo Mẫu
        </button>
      </div>

      {/* Main 2-Column Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* LEFT: Real-Engine Live Skill Canvas + Interactive Q W E R Triggers */}
        <div className="lg:col-span-7 space-y-2">
          <div className="relative border border-[#d6ad5e]/40 bg-[#080a0f] rounded-sm overflow-hidden">
            <canvas ref={canvasRef} width={540} height={224} className="w-full h-[196px] sm:h-[214px] block" />

            {/* Live step indicator pill */}
            {bannerText && (
              <div className="absolute top-2 left-2 px-2.5 py-1 bg-black/80 border border-[#f0c464]/65 text-[11px] font-bold text-[#ffeb9e] shadow">
                {bannerText}
              </div>
            )}

            {/* Live combo progress dots when running combo */}
            {mode === 'combo' && (
              <div className="absolute bottom-2 left-2 flex items-center gap-1 bg-black/75 px-2 py-1 border border-white/15">
                {guide.previewSequence.map((step, i) => {
                  const key = skills[step.skillIdx]?.key || 'Q';
                  const active = comboStepIdx === i;
                  return (
                    <span key={`${key}-${i}`} className="inline-flex items-center gap-1">
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-mono font-bold border transition ${
                          active
                            ? 'border-[#ffe28a] bg-[#c73424] text-white scale-105'
                            : 'border-white/20 bg-black/60 text-[#bfb29b]'
                        }`}
                      >
                        {key}
                      </span>
                      {i < guide.previewSequence.length - 1 && <span className="text-[10px] text-white/35">→</span>}
                    </span>
                  );
                })}
              </div>
            )}

            <div className="absolute bottom-2 right-2 px-2 py-0.5 bg-black/70 text-[10px] text-[#9eb4cc] font-mono">
              Bấm ô chiêu bên dưới để xem trực tiếp
            </div>
          </div>

          {/* 4 Interactive Skill Buttons (Q / W / E / R) */}
          <div className="grid grid-cols-4 gap-1.5">
            {skills.map((sk, idx) => {
              const isSelected = selectedSkillIdx === idx;
              return (
                <button
                  key={sk.key}
                  type="button"
                  onClick={() => handleSelectSkill(idx)}
                  className={`p-2 border text-left cursor-pointer transition flex flex-col items-center gap-1 ${
                    isSelected
                      ? 'border-[#ffe28a] bg-[#d6a84c]/25 shadow-[0_0_12px_rgba(240,196,100,0.28)]'
                      : 'border-white/15 bg-black/55 hover:border-[#d6ad5e]/55'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-mono font-bold border ${
                        KEY_CHIP_COLORS[sk.key]
                      }`}
                    >
                      {sk.key}
                    </span>
                    <span className="text-[10px] font-mono text-[#7ce3ff]">{sk.cd}s</span>
                  </div>
                  <div className="my-0.5">
                    <SkillIcon skill={sk} />
                  </div>
                  <div className="text-[11px] font-bold text-[#fff3d6] truncate max-w-full">{sk.short}</div>
                </button>
              );
            })}
          </div>

          {/* Active Skill Detail Box */}
          {activeSkill && (
            <div className="p-2.5 bg-black/55 border border-[#d6ad5e]/30 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-bold text-xs sm:text-sm text-[#ffe699]">
                  [{activeSkill.key}] {activeSkill.name}
                </span>
                <div className="flex items-center gap-1.5 text-[10px] font-mono">
                  <span className="px-1.5 py-0.5 bg-white/10 text-[#d8e6f5]">
                    {AIM_TYPE_VI[activeSkill.aim] || activeSkill.aim}
                  </span>
                  <span className="text-[#7ce3ff]">
                    {activeSkill.qi > 0 ? `${activeSkill.qi} Nội Lực` : '0 Nội Lực'} • Hồi {activeSkill.cd}s
                  </span>
                </div>
              </div>
              <p className="text-xs text-[#e0d4be] m-0 leading-relaxed">{activeSkill.desc}</p>
            </div>
          )}
        </div>

        {/* RIGHT: Stats + Passive + 2 Pro Combo Cards */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-2.5">
          {/* Stat Bars */}
          <div className="p-2.5 bg-black/50 border border-white/15 space-y-1.5">
            <div className="text-[10px] font-bold text-[#f0c464] uppercase tracking-wider">Chỉ Số Chiến Đấu</div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
              {[
                { label: 'Sinh Lực', val: guide.stats.hp, raw: `${def.hp} HP`, col: '#4be89e' },
                { label: 'Sát Thương', val: guide.stats.dmg, raw: `${def.atk} ATK`, col: '#ff964f' },
                { label: 'Tầm Đánh', val: guide.stats.range, raw: `${def.range}`, col: '#6ce4ff' },
                { label: 'Cơ Động', val: guide.stats.mobility, raw: `${def.speed}`, col: '#ffe07d' },
              ].map((st) => (
                <div key={st.label} className="space-y-0.5">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-[#cfc3ad]">{st.label}</span>
                    <span className="font-mono text-[#fff1d4]">{st.raw}</span>
                  </div>
                  <div className="h-1.5 bg-white/10 overflow-hidden">
                    <div className="h-full" style={{ width: `${st.val}%`, background: st.col }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Passive Synergy */}
          {def.passive && (
            <div className="p-2.5 bg-[#1a150b]/80 border border-[#f0c464]/45 space-y-0.5">
              <div className="text-[10px] font-bold text-[#ffe28a] uppercase tracking-wider">
                ✦ Nội Tại Cốt Lõi (Kết Hợp Combo)
              </div>
              <p className="text-[11px] text-[#ebe0c9] m-0 leading-snug">{def.passive}</p>
            </div>
          )}

          {/* 2 Pro Combo Recipes */}
          <div className="space-y-2 flex-1">
            {guide.combos.map((combo, cIdx) => (
              <div
                key={combo.title}
                className={`p-2.5 border space-y-1.5 ${
                  cIdx === 1
                    ? 'border-[#ff9d5c]/55 bg-[#29130d]/65'
                    : 'border-[#6be8ff]/40 bg-[#0d1c2b]/65'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#fff2d6]">{combo.title}</span>
                  <span
                    className={`text-[9px] font-bold px-1.5 py-0.5 uppercase shrink-0 ${
                      cIdx === 1
                        ? 'bg-[#b53020]/70 text-[#ffebb8]'
                        : 'bg-[#174b75]/75 text-[#b4f2ff]'
                    }`}
                  >
                    {combo.tag}
                  </span>
                </div>

                {/* Visual Key Sequence */}
                <div className="flex flex-wrap items-center gap-1">
                  {combo.steps.map((stepKey, idx) => (
                    <span key={`${stepKey}-${idx}`} className="inline-flex items-center gap-1">
                      <span
                        className={`px-2 py-0.5 text-[11px] font-mono font-bold border ${KEY_CHIP_COLORS[stepKey]}`}
                      >
                        {stepKey === 'AA' ? 'Đánh Thường' : stepKey}
                      </span>
                      {idx < combo.steps.length - 1 && <span className="text-xs text-[#d8c8a8]">→</span>}
                    </span>
                  ))}
                </div>

                <p className="text-[11px] text-[#dfd4be] m-0 leading-snug">{combo.tip}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
});
