export type Team = 'player' | 'enemy';

export type AimType = 'line' | 'cone' | 'aoe' | 'dash' | 'self';

export type DifficultyId = 'giang_ho' | 'cao_thu' | 'tong_su';

export type ArenaId = 'shaolin' | 'tianlong' | 'juxian' | 'leigu' | 'cangjing' | 'yanmen';

export type PlayableHeroId =
  | 'tieu_phong'
  | 'doan_du'
  | 'hu_truc'
  | 'cuu_ma_tri'
  | 'mo_dung_phuc'
  | 'du_than_chi'
  | 'mo_dung_bac'
  | 'tieu_vien_son'
  | 'thien_son_dong_lao'
  | 'ly_thu_thuy';

export type ChampionId =
  | PlayableHeroId
  | 'dinh_xuan_thu'
  | 'doan_dien_khanh'
  | 'vo_danh_than_tang'
  | 'phien_tang'
  | 'tuhien_kiem'
  | 'tinhtuc_detu'
  | 'yen_kiemkhach';

export interface ChampionColors {
  robe: string;
  inner: string;
  sash: string;
  aura: string;
  glow: string;
  skin: string;
  hair: string;
}

export interface SkillDef {
  key: 'Q' | 'W' | 'E' | 'R';
  name: string;
  short: string;
  icon: string;
  qi: number;
  cd: number;
  aim: AimType;
  range: number;
  radius?: number;
  kind: string;
  quote?: string;
  desc: string;
}

export interface ChampionDef {
  id: ChampionId;
  name: string;
  seal: string;
  playable?: boolean;
  isBoss?: boolean;
  isMob?: boolean;
  role?: string;
  summary?: string;
  hp: number;
  atk: number;
  bossHp?: number;
  bossAtk?: number;
  speed: number;
  bossSpeed?: number;
  range: number;
  aaCd: number;
  bossAaCd?: number;
  maxQi?: number;
  col: ChampionColors;
  style: 'broad' | 'scholar' | 'monk' | 'lama' | 'noble' | 'elder' | 'gaunt';
  passive?: string;
  skills?: SkillDef[];
  bossMoves?: string[];
}

export interface ShaolinArt {
  name: string;
  hanzi: string;
  short: string;
  color: string;
}

export interface ArenaDef {
  id: ArenaId;
  name: string;
  w: number;
  h: number;
  bg: string;
  tileA: string;
  tileB: string;
  rim: string;
  accent: string;
  weather: 'leaves' | 'petals' | 'embers' | 'mist' | 'lotus' | 'snow';
  emblem: string;
}

export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  tag: string;
  desc: string;
  hpMult: number;
  atkMult: number;
  cdMult: number;
  teleMult: number;
  rewardMult: number;
}

export interface MeridianDef {
  id: 'nham' | 'doc' | 'xung' | 'ky';
  name: string;
  hanzi: string;
  desc: string;
  maxLv: number;
  base: number;
  step: number;
}

export interface ChapterBonus {
  ultCharge?: boolean;
  atkBonus?: number;
  shield?: number;
}

export interface CutsceneChoice {
  label: string;
  bonus: ChapterBonus;
}

export interface CutsceneStep {
  side: 'narrator' | 'left' | 'right';
  left?: ChampionId;
  right?: ChampionId;
  scene?: string;
  mood?: string;
  sfx?: string;
  speaker: string;
  role?: string;
  text: string;
  choices?: CutsceneChoice[];
}

export interface BossWaveEntry {
  id: ChampionId;
  name?: string;
  hp?: number;
  atk?: number;
}

export type WaveEntry = ChampionId | BossWaveEntry;

export interface StoryChapter {
  id: number;
  num: string;
  title: string;
  arena: ArenaId;
  party: PlayableHeroId[];
  reward: number;
  sceneTag: string;
  waves: WaveEntry[][];
  summary: string;
  cutscene: CutsceneStep[];
  outro: string;
}

export type PerfMode = 'high' | 'smooth';

export interface SaveData {
  qi: number;
  cleared: number[];
  meridians: Record<string, number>;
  difficulty: DifficultyId;
  perfMode?: PerfMode;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface UnitOverrides {
  uid?: string;
  name?: string;
  hp?: number;
  atk?: number;
  speed?: number;
  aaCd?: number;
  isBoss?: boolean;
  isPvp?: boolean;
}

export interface Unit {
  uid: string;
  def: ChampionDef;
  name: string;
  team: Team;
  isBoss: boolean;
  isPvp: boolean;
  scale: number;
  radius: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  jumpZ: number;
  jumpT: number;
  jumpDur: number;
  jumpStartX: number;
  jumpStartY: number;
  jumpEndX: number;
  jumpEndY: number;
  jumpOnLand: (() => void) | null;
  dashT: number;
  dashDur: number;
  dashStartX: number;
  dashStartY: number;
  dashEndX: number;
  dashEndY: number;
  pullT: number;
  pullDur: number;
  pullStartX: number;
  pullStartY: number;
  pullEndX: number;
  pullEndY: number;
  facing: number;
  moving: boolean;
  moveTarget: Vec2 | null;
  attackTarget: Unit | null;
  hp: number;
  maxHp: number;
  shield: number;
  shieldTimer: number;
  qi: number;
  maxQi: number;
  atk: number;
  speed: number;
  range: number;
  aaCd: number;
  aaTimer: number;
  cds: [number, number, number, number];
  parryCd: number;
  parryTimer: number;
  counterBuffTimer: number;
  perfectDodgeTimer: number;
  flashCd: number;
  healCd: number;
  dragonStacks: number;
  iceStacks: number;
  iceTimer: number;
  starStacks: number;
  venomStacks: number;
  venomTimer: number;
  venomBurstUntil?: number;
  dragonBurstUntil?: number;
  starBurstUntil?: number;
  orbitBlockUntil?: number;
  empNextAA: boolean;
  shaolinIdx: number;
  shaolinCount: number;
  stunTimer: number;
  freezeTimer: number;
  slowTimer: number;
  invulnTimer: number;
  reflectTimer: number;
  speedBoostTimer: number;
  hitFlash: number;
  attackAnim: number;
  // Combo windows, in simulation seconds
  spatialRift?: Vec2 & { until: number };
  starField?: Vec2 & { radius: number; until: number; reflected?: number };
  faultUntil?: number;
  ironHits?: number;
  orchard?: Vec2 & { until: number };
  moonUntil?: number;
  swallow?: { count: number; until: number };
  petals?: { count: number; until: number };
  prismWall?: {
    x: number;
    y: number;
    ax: number;
    ay: number;
    bx: number;
    by: number;
    angle: number;
    halfLen: number;
    until: number;
    blockCd?: number;
  };
  votuongStacks?: number;
  castPose: number;
  castSkill?: SkillDef['key']; // Animation only during castPose.
  bossWindup: { t: number; dur: number; color: string; label?: string } | null;
  dead: boolean;
  seed: number;
  ribbon: Vec2[];
  volleyHits: Record<string, number>;
  lastReflectPop?: number;
  aiTimer: number;
  dashCd: number;
  aiMoveIdx: number;
  phase2: boolean;
  phase3: boolean;
  strafeDir: number;
  netTx?: number;
  netTy?: number;
  netTz?: number;
  // Unique champion signature mechanics (v5.8 & v5.9)
  orbitOrbsTimer?: number;
  orbitOrbsTick?: number;
  dharmaFormTimer?: number;
  dharmaFireTick?: number;
  dharmaWheelTick?: number;
  berserkTimer?: number;
  giantTimer?: number;
  unstoppableTimer?: number;
  reflectDamageStored?: number;
  venomTetherTarget?: Unit | null;
  venomTetherTimer?: number;
  venomTetherTick?: number;
  // Đoàn Dự Stealth (Tàng Hình) & 3-Form Lục Mạch + Tiêu Phong 3-Stage Q & Dragon Rage
  stealthTimer?: number;
  stealthLockout?: number;
  stealthAmbushReady?: boolean;
  ddQForm?: number;
  tpQStage?: number;
  tpQWindow?: number;
  dragonRageTimer?: number;
  ccTenacityTimer?: number;
}

export interface Projectile {
  kind: string;
  team: Team;
  owner: Unit | null;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  dmg: number;
  color: string;
  t: number;
  life: number;
  pierce?: boolean;
  hitSet: Set<string>;
  len?: number;
  width?: number;
  bladeR?: number;
  lightR?: number;
  hanzi?: string;
  homing?: Unit | null;
  applyDragon?: boolean;
  dragonCount?: number;
  applyIce?: boolean;
  iceCount?: number;
  applyStar?: boolean;
  applySwallow?: boolean;
  applyVenom?: boolean;
  venomCount?: number;
  isUlt?: boolean;
  reflected?: boolean;
  volleyId?: string | null;
  seed?: number;
  speed?: number;
  baseAngle?: number;
  segs?: Vec2[] | null;
  trail?: Vec2[];
  fireTimer?: number;
  vfxTimer?: number;
  // Creative projectile behaviors (v5.8 & v5.9)
  boomerang?: boolean;
  returning?: boolean;
  returnDelay?: number;
  curveSign?: number;
  curveRate?: number;
  chainLeft?: number;
  stunDur?: number;
  lifestealPct?: number;
  onHitReduceW?: number;
  attachTether?: boolean;
  isWormUlt?: boolean;
  scaleMult?: number;
  knockbackDist?: number;
  blackholeRefracted?: boolean;
  prismRefracted?: boolean;
  slowDur?: number;
  forceCrit?: boolean;
}

export interface Telegraph {
  team: Team;
  shape: 'circle' | 'line' | 'cone' | 'ring';
  x: number;
  y: number;
  radius?: number;
  innerR?: number;
  angle?: number;
  length?: number;
  width?: number;
  spread?: number;
  color?: string;
  t: number;
  dur: number;
  onTrigger?: () => void;
}

export interface Decal {
  kind:
    | 'crater'
    | 'bagua'
    | 'bagua_decoy'
    | 'blackhole'
    | 'fire_pool'
    | 'hex_array'
    | 'ice_vortex'
    | 'dharma_mandala'
    | 'poison_pool'
    | 'star_array'
    | 'venom_frost_pool';
  team?: Team;
  owner?: Unit | null;
  x: number;
  y: number;
  radius: number;
  t: number;
  dur: number;
  tickRate?: number;
  tickTimer: number;
  seed: number;
  facing?: number;
  detonated?: boolean;
}

export interface VisualEffect {
  kind:
    | 'shockwave'
    | 'slash_arc'
    | 'beam_laser'
    | 'buddha_palm'
    | 'taiji_collide'
    | 'ice_pillar'
    | 'pull_tether'
    | 'seal_stamp'
    | 'afterimage'
    | 'sky_sword'
    | 'venom_ice_pillar'
    | 'taiji_cannon'
    | 'constellation_slash'
    | 'lotus_chain'
    | 'art';
  x?: number;
  y?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  r0?: number;
  r1?: number;
  radius?: number;
  angle?: number;
  sweep?: number;
  width?: number;
  color?: string;
  alpha?: number;
  fill?: boolean;
  text?: string;
  charId?: ChampionId;
  facing?: number;
  scale?: number;
  layer?: 'sorted' | 'top';
  t: number;
  dur: number;
  seed?: number;
  _netSent?: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  t: number;
  life: number;
  drag: number;
  alpha: number;
  add: boolean;
  shrink: boolean;
  shape: 'circle' | 'spark';
}

export interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  crit: boolean;
  t: number;
  life: number;
  _netSent?: boolean;
}

export interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  s: number;
  alpha: number;
  rot: number;
  vrot: number;
}

export interface DelayedAction {
  t: number;
  fn: () => void;
}

export interface GpuShockwave {
  wx: number;
  wy: number;
  t: number;
  dur: number;
  wavelength: number;
  amplitude: number;
  speed: number;
}

export interface GuestInputState {
  kx: number;
  ky: number;
  mx: number;
  my: number;
  rightDown: boolean;
  moveTarget: Vec2 | null;
  attackTarget: boolean;
}

export interface TouchAimState {
  active: boolean;
  skillIdx: number; // 0..3 for Q..R, or -2 for Flash
  isFlash?: boolean;
  cancelling?: boolean;
  dx: number;
  dy: number;
  mag: number; // 0..1
}

export interface PvpState {
  active: boolean;
  mode: 'online' | 'local' | 'ai';
  role: 'host' | 'guest';
  p1Name: string;
  p2Name: string;
  p1Hero: PlayableHeroId;
  p2Hero: PlayableHeroId;
  bestOf: number;
  round: number;
  p1Score: number;
  p2Score: number;
  ping: number;
  roundOverTimer: number;
  p1Unit: Unit | null;
  p2Unit: Unit | null;
  guestInput: GuestInputState;
}

export interface DuelConfig {
  mode: 'boss' | 'trio' | 'survival';
  hero: PlayableHeroId;
  boss: ChampionId;
  arena: ArenaId;
}

export interface WorldState {
  mode: 'demo' | 'cutscene' | 'play' | 'result';
  matchType: 'demo' | 'story' | 'duel' | 'trio' | 'survival' | 'pvp_online' | 'pvp_local';
  arena: ArenaDef;
  time: number;
  hitstop: number;
  slowMoTimer: number;
  shake: number;
  flash: { color: string; alpha: number };
  gpuShockwave: GpuShockwave | null;
  cam: { x: number; y: number; zoom: number; targetZoom: number };
  player: Unit | null;
  party: Unit[];
  partyIdx: number;
  swapCd: number;
  enemies: Unit[];
  boss: Unit | null;
  bossArtLabel: string;
  projectiles: Projectile[];
  telegraphs: Telegraph[];
  decals: Decal[];
  effects: VisualEffect[];
  particles: Particle[];
  floaters: Floater[];
  ambient: AmbientMote[];
  delayedActions: DelayedAction[];
  movePing: { x: number; y: number; t: number; maxT: number; kind: 'move' | 'attack' } | null;
  mouse: { sx: number; sy: number; wx: number; wy: number; rightDown: boolean; hoverTarget: Unit | null };
  touchJoy: { x: number; y: number; active: boolean };
  touchAim: TouchAimState | null;
  touchAttackHeld: boolean;
  keys: Record<string, boolean>;
  hoverSkillIdx: number;
  autoAttackOn: boolean;
  showBossTelegraphs: boolean;
  inputBuffer: { action: 'skill' | 'parry' | 'flash' | 'heal'; idx: number; ts: number; aimX: number; aimY: number } | null;
  chapter: StoryChapter | null;
  waves: WaveEntry[][];
  waveIdx: number;
  survivalTimer: number;
  kills: number;
  killStreak: number;
  streakTimer: number;
  dmgDealt: number;
  matchTime: number;
  annTimer: number;
  banterTimer: number;
  csIdx: number;
  csList: CutsceneStep[];
  csFullText: string;
  csShownChars: number;
  csCharSpeed: number;
  csBgAnim: number;
  duelCfg: DuelConfig;
  pvp: PvpState;
}

export type ActiveLayer = 'title' | 'cutscene' | 'hud' | 'result';
export type ActiveModal = 'none' | 'story' | 'arena' | 'meridian' | 'pvp';
export type PvpTab = 'host' | 'join' | 'ai' | 'local';

export interface AnnouncerState {
  visible: boolean;
  sub: string;
  title: string;
  quote: string;
}

export interface BanterState {
  visible: boolean;
  charId: ChampionId;
  speaker: string;
  text: string;
}

export interface ResultSnapshot {
  isPvp: boolean;
  victory: boolean;
  seal: string;
  title: string;
  desc: string;
  kills: number;
  dmgDealt: number;
  matchTime: number;
  qiEarned: number;
  p1Name?: string;
  p2Name?: string;
  p1Score?: number;
  p2Score?: number;
  pingMs?: number;
  nextChapterId: number | null;
  chapterId: number | null;
  pvpRole: 'host' | 'guest';
  pvpMode: 'online' | 'local' | 'ai';
  pvpConnected: boolean;
}

export interface PvpLobbySnapshot {
  tab: PvpTab;
  status: string;
  statusKind: 'info' | 'wait' | 'ok' | 'err';
  roomCode: string;
  joinInput: string;
  connected: boolean;
  guestReady: boolean;
  pingMs: number;
  myName: string;
  peerName: string;
  myHero: PlayableHeroId;
  peerHero: PlayableHeroId;
  localP1Hero: PlayableHeroId;
  localP2Hero: PlayableHeroId;
  arena: ArenaId;
  bestOf: number;
}

export interface HudUnitSnapshot {
  id: ChampionId;
  name: string;
  seal: string;
  hp: number;
  maxHp: number;
  shield: number;
  qi: number;
  maxQi: number;
  cds: [number, number, number, number];
  parryCd: number;
  flashCd: number;
  healCd: number;
  dead: boolean;
  passiveText: string;
  shaolinCount: number;
  shaolinArtName: string;
  starStacks: number;
  stealthTimer?: number;
  tpQStage?: number;
  tpQWindow?: number;
  ddQForm?: number;
  dragonRageTimer?: number;
  skills: SkillDef[];
}

export interface UiSnapshot {
  layer: ActiveLayer;
  modal: ActiveModal;
  audioHigh: boolean;
  autoAttackOn: boolean;
  perfMode: PerfMode;
  fps: number;
  save: SaveData;
  duelCfg: DuelConfig;
  matchType: WorldState['matchType'];
  arenaId: ArenaId;
  arenaShortName: string;
  diffName: string;
  waveText: string;
  enemiesCount: number;
  kills: number;
  player: HudUnitSnapshot | null;
  party: Array<{
    id: PlayableHeroId;
    name: string;
    seal: string;
    hpPct: number;
    dead: boolean;
    active: boolean;
  }>;
  boss: {
    id: ChampionId;
    name: string;
    seal: string;
    artTag: string;
    hp: number;
    maxHp: number;
    shield: number;
    phase: 1 | 2 | 3;
  } | null;
  pvpHud: {
    active: boolean;
    mode: 'online' | 'local' | 'ai';
    pingMs: number;
    p1Name: string;
    p2Name: string;
    p1Score: number;
    p2Score: number;
    round: number;
    bestOf: number;
  } | null;
  cutscene: {
    chapterNum: string;
    chapterTitle: string;
    arenaId: ArenaId;
    sceneTag: string;
    stepIdx: number;
    totalSteps: number;
    step: CutsceneStep;
    shownText: string;
    finishedTyping: boolean;
  } | null;
  announcer: AnnouncerState;
  banter: BanterState;
  result: ResultSnapshot | null;
  pvpLobby: PvpLobbySnapshot;
}
