import { duelStats } from '../data/duelStats';
import { ARENAS } from '../data/arenas';
import { CHAMPIONS } from '../data/champions';
import type {
  ChampionId,
  Decal,
  SaveData,
  Team,
  Unit,
  UnitOverrides,
  VisualEffect,
  WorldState,
} from '../types/game';
import { getDiff, getMeridianStats } from './save';

export interface ParticleSpawnOptions {
  angle?: number;
  spread?: number;
  speedMin?: number;
  speedMax?: number;
  jitter?: number;
  drag?: number;
  color?: string | string[];
  sizeMin?: number;
  sizeMax?: number;
  lifeMin?: number;
  lifeMax?: number;
  add?: boolean;
  shrink?: boolean;
  shape?: 'circle' | 'spark';
  alpha?: number;
}

export function createInitialWorld(): WorldState {
  return {
    mode: 'demo',
    matchType: 'demo',
    arena: ARENAS.shaolin,
    time: 0,
    hitstop: 0,
    slowMoTimer: 0,
    shake: 0,
    flash: { color: '#ffffff', alpha: 0 },
    gpuShockwave: null,
    cam: { x: 920, y: 560, zoom: 1.0, targetZoom: 1.0 },
    player: null,
    party: [],
    partyIdx: 0,
    swapCd: 0,
    enemies: [],
    boss: null,
    bossArtLabel: '',
    projectiles: [],
    telegraphs: [],
    decals: [],
    effects: [],
    particles: [],
    floaters: [],
    ambient: [],
    delayedActions: [],
    movePing: null,
    mouse: { sx: 640, sy: 400, wx: 920, wy: 560, rightDown: false, hoverTarget: null },
    touchJoy: { x: 0, y: 0, active: false },
    touchAim: null,
    touchAttackHeld: false,
    keys: {},
    hoverSkillIdx: -1,
    autoAttackOn: true, // Default ON for smooth effortless play in PvE & PvP
    showBossTelegraphs: false, // Hardcore Thật Chiến: hide boss red floor telegraphs
    inputBuffer: null,
    chapter: null,
    waves: [],
    waveIdx: 0,
    survivalTimer: 0,
    kills: 0,
    killStreak: 0,
    streakTimer: 0,
    dmgDealt: 0,
    matchTime: 0,
    annTimer: 0,
    banterTimer: 0,
    csIdx: 0,
    csList: [],
    csFullText: '',
    csShownChars: 0,
    csCharSpeed: 54,
    csBgAnim: 0,
    duelCfg: { mode: 'boss', hero: 'tieu_phong', boss: 'cuu_ma_tri', arena: 'shaolin' },
    pvp: {
      active: false,
      mode: 'online',
      role: 'host',
      p1Name: 'Kỳ Sĩ 1',
      p2Name: 'Kỳ Sĩ 2',
      p1Hero: 'tieu_phong',
      p2Hero: 'cuu_ma_tri',
      bestOf: 3,
      round: 1,
      p1Score: 0,
      p2Score: 0,
      ping: 0,
      roundOverTimer: 0,
      p1Unit: null,
      p2Unit: null,
      guestInput: { kx: 0, ky: 0, mx: 1100, my: 560, rightDown: false, moveTarget: null, attackTarget: false },
    },
  };
}

export function createUnit(
  world: WorldState,
  save: SaveData,
  defId: ChampionId,
  team: Team,
  x: number,
  y: number,
  overrides: UnitOverrides = {}
): Unit {
  const def = CHAMPIONS[defId] || CHAMPIONS.tieu_phong;
  const isPvp = !!overrides.isPvp;
  const isBoss = !isPvp && !!(overrides.isBoss !== undefined ? overrides.isBoss : team === 'enemy' && def.isBoss);
  const ms = !isPvp && team === 'player' ? getMeridianStats(save) : null;
  const diff = !isPvp && team === 'enemy' && world.mode !== 'demo' ? getDiff(save) : { hpMult: 1, atkMult: 1 };

  const baseHp =
    overrides.hp || (isPvp ? duelStats(def).hp : isBoss && def.bossHp ? def.bossHp : def.hp);
  const baseAtk =
    overrides.atk || (isPvp ? duelStats(def).atk : isBoss && def.bossAtk ? def.bossAtk : def.atk);
  const baseSpd =
    overrides.speed || (isPvp ? def.speed : isBoss && def.bossSpeed ? def.bossSpeed : def.speed);
  const baseAaCd =
    overrides.aaCd || (isPvp ? def.aaCd || 0.45 : isBoss && def.bossAaCd ? def.bossAaCd : def.aaCd || 0.45);

  const maxHp = Math.round(baseHp * diff.hpMult + (ms ? ms.hpBonus : 0));
  const atk = Math.round(baseAtk * diff.atkMult * (ms ? ms.atkMult : 1));
  const speed = baseSpd + (ms ? ms.speedBonus : 0);
  const scale = isBoss ? 1.28 : isPvp ? 1.1 : team === 'player' ? 1.08 : 0.94;
  const ribbon = [];
  for (let i = 0; i < 6; i++) ribbon.push({ x: x - i * 6, y });

  return {
    uid: overrides.uid || Math.random().toString(36).slice(2, 9),
    def,
    name: overrides.name || def.name,
    team,
    isBoss,
    isPvp,
    scale,
    radius: 24 * scale,
    x,
    y,
    vx: 0,
    vy: 0,
    jumpZ: 0,
    jumpT: 0,
    jumpDur: 0,
    jumpStartX: x,
    jumpStartY: y,
    jumpEndX: x,
    jumpEndY: y,
    jumpOnLand: null,
    dashT: 0,
    dashDur: 0,
    dashStartX: x,
    dashStartY: y,
    dashEndX: x,
    dashEndY: y,
    pullT: 0,
    pullDur: 0,
    pullStartX: x,
    pullStartY: y,
    pullEndX: x,
    pullEndY: y,
    facing: team === 'player' ? 0 : Math.PI,
    moving: false,
    moveTarget: null,
    attackTarget: null,
    hp: maxHp,
    maxHp,
    shield: 0,
    shieldTimer: 0,
    qi: def.maxQi || 100,
    maxQi: def.maxQi || 100,
    atk,
    speed,
    range: def.range || 120,
    aaCd: baseAaCd,
    aaTimer: 0,
    cds: [0, 0, 0, 0],
    parryCd: 0,
    parryTimer: 0,
    counterBuffTimer: 0,
    perfectDodgeTimer: 0,
    flashCd: 0,
    healCd: 0,
    dragonStacks: 0,
    iceStacks: 0,
    iceTimer: 0,
    starStacks: 0,
    venomStacks: 0,
    venomTimer: 0,
    empNextAA: false,
    shaolinIdx: 0,
    shaolinCount: 0,
    stunTimer: 0,
    freezeTimer: 0,
    slowTimer: 0,
    invulnTimer: 0,
    reflectTimer: 0,
    speedBoostTimer: 0,
    hitFlash: 0,
    attackAnim: 0,
    castPose: 0,
    bossWindup: null,
    dead: false,
    seed: Math.random() * 100,
    ribbon,
    volleyHits: {},
    aiTimer: isBoss ? 1.25 : 0.5 + Math.random() * 0.6,
    dashCd: isBoss ? 3.6 : 99,
    aiMoveIdx: 0,
    phase2: false,
    phase3: false,
    strafeDir: Math.random() < 0.5 ? 1 : -1,
  };
}

let dynamicParticleCap = 460;
let particleOverwriteIdx = 0;

export function setParticleCap(cap: number) {
  dynamicParticleCap = Math.max(120, Math.min(600, Math.round(cap)));
}

export function spawnParticles(world: WorldState, x: number, y: number, count: number, opts: ParticleSpawnOptions = {}) {
  const cap = dynamicParticleCap;
  const pts = world.particles;
  // Scale down burst count lightly in Smooth mode while keeping visual punch
  const actualCount = cap <= 240 ? Math.max(1, Math.ceil(count * 0.6)) : count;
  for (let i = 0; i < actualCount; i++) {
    const a =
      opts.angle !== undefined
        ? opts.angle + (Math.random() - 0.5) * (opts.spread || 1.2)
        : Math.random() * Math.PI * 2;
    const spd = (opts.speedMin || 45) + Math.random() * ((opts.speedMax || 220) - (opts.speedMin || 45));
    const pt = {
      x: x + (Math.random() - 0.5) * (opts.jitter || 10),
      y: y + (Math.random() - 0.5) * (opts.jitter || 10),
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      drag: opts.drag || 0.92,
      color: Array.isArray(opts.color) ? opts.color[i % opts.color.length] : opts.color || '#ffd966',
      size: (opts.sizeMin || 2.5) + Math.random() * ((opts.sizeMax || 6.5) - (opts.sizeMin || 2.5)),
      t: 0,
      life: (opts.lifeMin || 0.22) + Math.random() * ((opts.lifeMax || 0.55) - (opts.lifeMin || 0.22)),
      add: opts.add !== false,
      shrink: opts.shrink !== false,
      shape: opts.shape || ('circle' as const),
      alpha: opts.alpha || 1,
    };
    if (pts.length >= cap) {
      pts[particleOverwriteIdx % pts.length] = pt;
      particleOverwriteIdx = (particleOverwriteIdx + 1) % cap;
    } else {
      pts.push(pt);
    }
  }
}

export function spawnEffect(world: WorldState, ef: Omit<VisualEffect, 't' | 'dur'> & { t?: number; dur?: number }) {
  world.effects.push({ t: 0, dur: 0.45, ...ef });
}

export function spawnDecal(
  world: WorldState,
  dc: Omit<Decal, 't' | 'dur' | 'tickTimer' | 'seed'> & { t?: number; dur?: number; tickTimer?: number; seed?: number }
) {
  world.decals.push({ t: 0, dur: 2.5, tickTimer: 0, seed: Math.random() * 6, ...dc });
}

export function spawnFloater(
  world: WorldState,
  x: number,
  y: number,
  text: string,
  color = '#fff2c2',
  size = 18,
  crit = false
) {
  let fy = y - 62;
  for (let pass = 0; pass < 6; pass++) {
    let bumped = false;
    for (let i = 0; i < world.floaters.length; i++) {
      const o = world.floaters[i];
      if (Math.abs(o.x - x) < 145 && Math.abs(o.y - fy) < 28) {
        fy = o.y - 29;
        bumped = true;
      }
    }
    if (!bumped) break;
  }
  world.floaters.push({ x, y: fy, text, color, size: crit ? size + 5 : size, crit, t: 0, life: crit ? 1.05 : 0.82 });
}

export function addScreenJuice(
  world: WorldState,
  shake = 0.22,
  hitstop = 0,
  flashColor: string | null = null,
  flashAlpha = 0
) {
  world.shake = Math.min(1.0, Math.max(world.shake, shake));
  if (hitstop > 0) world.hitstop = Math.max(world.hitstop, hitstop);
  if (flashColor && flashAlpha > 0) {
    world.flash.color = flashColor;
    world.flash.alpha = Math.max(world.flash.alpha, flashAlpha);
  }
}

export function triggerGpuShockwave(
  world: WorldState,
  wx: number,
  wy: number,
  opts: { dur?: number; amplitude?: number; wavelength?: number; speed?: number } = {}
) {
  world.gpuShockwave = {
    wx,
    wy,
    t: 0,
    dur: opts.dur || 0.65,
    amplitude: opts.amplitude || 18,
    wavelength: opts.wavelength || 120,
    speed: opts.speed || 540,
  };
}

export function initAmbientWeather(world: WorldState, viewW: number, viewH: number) {
  const w = Math.max(800, viewW);
  const h = Math.max(540, viewH);
  world.ambient = [];
  for (let i = 0; i < 64; i++) {
    world.ambient.push({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.35) * 38,
      vy: world.arena.weather === 'embers' ? -(22 + Math.random() * 45) : 18 + Math.random() * 40,
      s: 2 + Math.random() * 3.8,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 3,
      alpha: 0.25 + Math.random() * 0.48,
    });
  }
}

export function clearArenaEntities(world: WorldState) {
  world.enemies = [];
  world.projectiles = [];
  world.telegraphs = [];
  world.decals = [];
  world.effects = [];
  world.particles = [];
  world.floaters = [];
  world.delayedActions = [];
  world.boss = null;
  world.bossArtLabel = '';
  world.movePing = null;
  world.gpuShockwave = null;
  world.kills = 0;
  world.killStreak = 0;
  world.matchTime = 0;
  world.dmgDealt = 0;
}
