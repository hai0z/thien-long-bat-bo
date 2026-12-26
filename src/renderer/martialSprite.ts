import { drawGallerySprite } from './gallerySprite';
import type { ChampionDef, SkillDef } from '../types/game';

export interface RigPoseState {
  time?: number;
  seed?: number;
  dir?: number;
  moving?: boolean;
  attackAnim?: number;
  castPose?: number;
  skill?: SkillDef['key'];
  airborne?: boolean;
  dashing?: boolean;
  flinch?: number;
  windup?: { t: number; dur: number; color: string; label?: string } | null;
  mood?: string;
  portrait?: boolean;
  isHero?: boolean;
  isBoss?: boolean;
}

const ink = '#10121e',
  gold = '#efbd62',
  light = '#ffedaf',
  steel = '#a1c5dc',
  white = '#fff9e7';
const tau = 2 * Math.PI;
const paths = new Map<string, Path2D>();
type Paint = string | CanvasGradient;
// Only static SVG outlines go in this cache. Articulated parts move in local space.
function outline(d: string) {
  let shape = paths.get(d);
  if (!shape) {
    shape = new Path2D(d);
    paths.set(d, shape);
  }
  return shape;
}

class Brush {
  c: CanvasRenderingContext2D;
  constructor(c: CanvasRenderingContext2D) {
    this.c = c;
  }
  shape(d: string, fill: Paint, edge: Paint = ink, width = 1.1) {
    const c = this.c,
      p = outline(d);
    c.fillStyle = fill;
    c.fill(p);
    if (width) {
      c.lineWidth = width;
      c.strokeStyle = edge;
      c.stroke(p);
    }
  }
  flat(d: string, fill: Paint) {
    this.shape(d, fill, ink, 0);
  }
  line(d: string, color: Paint, width = 0.65) {
    const c = this.c;
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke(outline(d));
  }
  dot(x: number, y: number, r: number, fill: Paint, edge?: Paint, w = 0.6) {
    const c = this.c;
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fillStyle = fill;
    c.fill();
    if (edge) {
      c.strokeStyle = edge;
      c.lineWidth = w;
      c.stroke();
    }
  }
  silk(a: string, b: string, d: string, w = 12) {
    const g = this.c.createLinearGradient(-w, -4, w, 6);
    g.addColorStop(0, a);
    g.addColorStop(0.57, b);
    g.addColorStop(1, d);
    return g;
  }
  glow(x: number, y: number, r: number, col: string) {
    const g = this.c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, white);
    g.addColorStop(0.18, col);
    g.addColorStop(1, col + '00');
    this.dot(x, y, r, g);
  }
}

function head(b: Brush, def: ChampionDef, effort: number, wind: number, blink: boolean) {
  const { id, col } = def,
    c = b.c;
  const chief = id === 'tieu_phong',
    lama = id === 'cuu_ma_tri',
    iron = id === 'du_than_chi';
  const elder = id === 'dinh_xuan_thu' || id === 'vo_danh_than_tang',
    scar = id === 'doan_dien_khanh';
  const shaven = col.hair.startsWith('bald') || lama;
  const hair = elder ? '#e4f4ff' : '#151723',
    shine = elder ? '#8199ac' : '#41465c';
  const bronze = b.silk('#a25828', light, '#cb7828', 7);
  if (iron) {
    b.shape('M-10 3L-11 -5Q-7 -13 2 -12L10 -7L11 2L8 9L3 12L-6 8Z', b.silk('#182438', '#687c8c', '#263347'));
    b.shape('M-6 -2L3 1L10 -2L8 3L2 5L-6 2Z', '#080f16');
    b.flat('M-4 0L2 1.5L0 2.2L-3 1.8ZM5 1.5L9 .1L8 1.7L6 2Z', col.aura);
    b.shape('M3 -11L5 -9L4 -1L5 4L3 6L1 4Z', steel, ink, 0.7);
    b.shape('M-8 2L2 5L10 2L8 9L3 12L-5 9Z', '#253142', steel, 0.7);
    b.line('M-3 5L-2 8M0 6L1 10M3 7V10M6 6V9', col.aura, 0.8);
    b.line('M-8 -3Q-3 -6 2 -5M5 -5L9 -6M-9 -6L-6 -9L-2 -10', steel, 1);
    for (const x of [-8, 8]) b.dot(x, -4, 0.85, gold, ink);
    return;
  }
  // Three-quarter jaw, cheek shadow, near ear and a lit forehead.
  b.shape(
    'M-8 -1Q-9 -10 0 -10Q9 -10 9 -2L8 1L9 3L8 4L7 8L3 10L-4 7L-7 3Z',
    b.silk('#ac6447', col.skin, '#ffe2b6', 9),
  );
  b.flat('M-7 -6Q-6 -1 -2 3L-1 6L4 9.6L-4 7L-8 2Z', '#8d422f77');
  b.shape('M-6 0C-11 -4 -10 4 -5 4L-4 2', col.skin, ink, 0.7);
  b.line('M-8 .3Q-7 .2 -6 2M4 -.3L5.3 3L4 3.6', '#905137', 0.65);
  if (scar) b.flat('M-3 -8L-1 -4L-2 -3L2 6L0 4L-4 -4Z', '#a64331');
  const fierce = chief || lama || scar || effort > 0.45;
  if (!blink) {
    b.flat('M-4 -.4L2.8 1L1.4 2.5L-2 2ZM5.4 1L8.8 -.7L7.6 1.9L6.3 2Z', white);
    b.dot(0.65, 1.4, 1.03, ink);
    b.dot(7.35, 1.05, 0.87, ink);
    b.dot(1.04, 1.03, 0.28, white);
    b.dot(7.65, 0.8, 0.23, white);
  }
  b.line('M-4 -.3Q-2 -.1 2.4 1M5.5 .9L8.6 -.6', ink, 0.79);
  b.flat(
    fierce
      ? 'M-5 -3L-1 -2.9L3.1 -.1L-3.3 -1.5ZM5.3 -.5L8.5 -3.8L9 -2Z'
      : 'M-4 -2.8Q-.8 -3.7 3 -.8L-2 -2ZM5.6 -1.1L8 -3.2L9 -2.7Z',
    elder ? white : ink,
  );
  b.line(effort > 0.76 ? 'M1 6L4 5.1L6.6 5.9L3 6.8Z' : 'M1.6 5.8Q4 5 6.3 5.6', '#733928', 0.7);
  if ((id === 'hu_truc' || id === 'doan_du') && effort < 0.3) {
    b.line('M1 5Q3 7 6 5', '#874634', 0.67);
  }
  if (chief || elder || scar || lama) {
    const beard = elder ? '#eaf2ff' : hair;
    c.save();
    c.translate(0, 6);
    c.rotate(wind * 0.06);
    b.shape(
      elder
        ? 'M-6 -5L-1 0L3 2L8 -2C8 6 5 10 7 17L3 12L1 20L-2 13L-5 16L-4 9Q-8 5 -6 -5Z'
        : 'M-6 -5L-2 -.7L3 2L7.8 -.7L6 4L4 6L3 5L0 6L-1 4L-4 3Z',
      beard,
      ink,
      0.6,
    );
    if (elder) b.line('M-5 1Q-5 6 1 13M6 2L4 10M0 4L2 15', shine, 0.55);
    b.flat('M4 -2Q1 -2 -3 1L1 .1L4 -1L8 .2L6 -1.7Z', beard);
    c.restore();
  }
  if (shaven) {
    b.line('M-6 -6Q-4 -9 1 -9', '#fff2ca', 0.95);
    for (let i = 0; i < 6; i++) b.dot((i % 3) * 2.55 - 0.8, -6.8 + Math.floor(i / 3) * 2.25, 0.53, '#985633');
  } else {
    b.shape(
      'M-7 2L-10 -3L-12 -3Q-11 -10 -5 -11Q-1 -15 6 -11L11 -6L8 -4L6 -7Q4 -5 -1 -4L1 -6L-5 -3L-4 4Z',
      hair,
      ink,
      0.8,
    );
    b.line('M-9 -5Q-6 -10 1 -10M-5 -6Q2 -7 4 -10M6 -10L9 -7', shine, 1.05);
    b.flat('M-5 -4Q-4 1 -2 4Q-6 1 -7 -3ZM6 -8L11 -5L11 1L9 -3Z', hair);
    if (chief) {
      b.shape('M-10 -6Q-2 -9 9 -6L10 -3Q3 -5 -10 -2Z', '#bd3421', ink, 0.7);
      b.line('M-9 -5L1 -6L7 -5', '#ff8c49', 0.85);
    } else {
      b.shape('M-6 -10L-7 -15Q-4 -20 1 -16L2 -11Z', hair);
      b.shape('M-7 -14L1 -14L3 -11L-6 -10Z', id === 'doan_du' ? steel : bronze, ink, 0.6);
      b.line('M-11 -11L5 -14', light, 1);
      b.dot(-9, -11.4, 1.45, col.aura, ink);
      if (id === 'mo_dung_phuc') b.shape('M-6 -12L-8 -18L-4 -16L-1 -20L1 -16L5 -17L2 -12Z', bronze, ink, 0.8);
    }
  }
  if (lama) {
    b.shape('M-10 -3L-12 -12L-6 -9L-4 -15L0 -11L4 -17L7 -10L11 -13L9 -4Q0 -6 -10 -3Z', bronze);
    b.line('M-9 -7L-3 -8L4 -9L9 -8', '#8e341a', 1.1);
    b.shape('M3 -13L6 -9L3 -5L.5 -9Z', '#cc3022', light, 0.7);
    b.dot(-8, 4, 1.6, gold, ink);
  }
}

function blade(b: Brush, angle: number) {
  const c = b.c;
  c.save();
  c.rotate(angle);
  b.shape('M-9 -1.5H6V1.5H-9Z', '#39304a', gold, 0.7);
  b.shape('M5 -2L34 -1.6L42 0L34 1.6L5 2Z', '#95baff', '#223052', 0.95);
  b.flat('M5 -1.6L34 -1.4L42 0H5Z', white);
  b.line('M7 .3L36 0', '#516da2', 0.6);
  b.shape('M2 -1L1 -6L4 -5L6 -2L9 -1L6 2L4 5L1 6Z', gold, ink, 0.7);
  b.dot(4, 0, 1.4, '#4b75ce', light);
  b.dot(-9, 0, 2, gold, ink);
  c.restore();
}

function weapon(b: Brush, def: ChampionDef, swing: number, cast: number, t: number) {
  const c = b.c,
    { id, col } = def;
  if (id === 'mo_dung_phuc' || id === 'yen_kiemkhach' || id === 'tuhien_kiem') {
    blade(b, -0.48 - 0.5 * Math.sin(swing * 3) + 0.77 * swing - 0.25 * cast);
  } else if (id === 'doan_du') {
    c.save();
    c.rotate(0.09 + cast * 0.32);
    b.shape('M0 0L6 -17Q18 -16 21 -4L0 1Z', '#f8f6e8', '#244970', 0.9);
    for (let j = 0; j < 8; j++) {
      const a = -1.22 + 0.146 * j;
      c.save();
      c.rotate(a);
      b.line('M0 0L18.5 0', '#937446', 0.54);
      b.line('M17.5 0L20 0', '#77cadd', 1.2);
      c.restore();
    }
    b.flat('M7 -8L10 -13L11 -10L14 -8L13 -9L17 -6L10 -7Z', '#396380');
    c.restore();
  } else if (id === 'doan_dien_khanh' || id === 'vo_danh_than_tang' || id === 'dinh_xuan_thu') {
    c.save();
    c.rotate(0.29 + 0.66 * swing);
    b.shape('M-1.4 -23H1.4V32H-1.4Z', id === 'doan_dien_khanh' ? steel : '#994f21');
    b.line('M-1 -19V31', light, 0.58);
    for (const y of [-22, -7, 29]) b.dot(0, y, 1.9, gold, ink);
    if (id === 'vo_danh_than_tang') {
      b.shape('M-1 24L-8 36Q0 39 8 36L1 24Z', '#deaf59');
      b.line('M-1 28L-4 35M0 29V36M1 29L4 35', '#7a4b2b');
    } else if (id === 'dinh_xuan_thu') {
      b.shape('M0 -20Q-11 -27 -3 -34L1 -29L7 -32L4 -24Z', '#357452', gold);
      b.dot(0, -27, 3, col.aura, white);
    } else b.line('M-6 -22H5', steel, 3.5);
    c.restore();
  } else if (id === 'cuu_ma_tri') {
    c.save();
    c.translate(10, -2);
    c.rotate(t * 2);
    b.dot(0, 0, 8, '#9f240788', light, 1.4);
    for (let j = 0; j < 8; j++) {
      c.rotate(tau / 8);
      b.shape('M-1 -6L0 -12L2 -8L1 -5Z', gold, '#972b12', 0.55);
    }
    b.dot(0, 0, 4, '#ef4724', light);
    c.restore();
  }
}

function sleeve(b: Brush, def: ChampionDef, x: number, y: number, dx: number, dy: number, fore: boolean) {
  const c = b.c,
    { col } = def,
    len = Math.hypot(dx, dy);
  c.save();
  c.translate(x, y);
  c.rotate(Math.atan2(dy, dx));
  c.scale(len / 15, 1);
  b.shape(fore ? 'M-2 -4L13 -4L14 5L7 7L-3 4Z' : 'M-3 -5L15 -4L17 5L7 7L-4 5Z', col.robe);
  b.flat('M-3 1L10 3L14 -1L14 5L7 6.5L-2 4Z', '#060e214f');
  b.line('M-2 -4Q4 -3 11 -3.5', def.id === 'doan_du' ? steel : '#fff3d393', 0.94);
  if (fore) {
    b.shape('M7 -4L14 -4L14 4L8 5Z', def.id === 'du_than_chi' ? steel : col.inner, ink, 0.62);
    b.line('M8 -4L9 4M13 -4L13 4', gold, 0.82);
  }
  c.restore();
}

// Local origin at the feet. Separate chains for each arm keep the grip attached
// as the elbow folds, the torso twists and the front foot takes the weight.
export function drawWuxiaRig(c: CanvasRenderingContext2D, def: ChampionDef, st: RigPoseState) {
  if (drawGallerySprite(c, def.id, st)) return;
  const b = new Brush(c),
    { id, col } = def,
    t = st.time ?? 0,
    seed = st.seed ?? 0;
  const chief = id === 'tieu_phong',
    noble = id === 'mo_dung_phuc',
    iron = id === 'du_than_chi',
    lama = id === 'cuu_ma_tri',
    scholar = id === 'doan_du',
    monk = id === 'hu_truc' || id === 'vo_danh_than_tang' || lama;
  const heavy = def.style === 'broad' || lama;
  const windup = st.windup ? Math.min(1, st.windup.t / Math.max(0.01, st.windup.dur)) : 0;
  const run = !!st.moving && !st.airborne;
  const step = t * 15 + seed,
    stride = run ? Math.sin(step) : 0;
  const swing = Math.sin(Math.PI * (st.attackAnim ?? 0));
  const cast = Math.min(1, (st.castPose ?? 0) * 4);
  const ultimate = st.skill === 'R' && cast > 0;
  const pull = st.skill === 'W' ? cast : 0;
  const high = st.skill === 'E' ? 0.55 * cast : ultimate ? cast : 0;
  const reach = Math.max(swing, cast * (1 - 0.6 * pull));
  const lean =
    (st.dashing ? 0.39 : run ? 0.21 : iron ? 0.12 : 0.035) +
    reach * 0.2 -
    windup * 0.2 -
    (st.flinch ?? 0) * 0.22;
  const wind = Math.sin(t * 5 + seed),
    breathe = Math.sin(t * 3.3 + seed);
  const lift = st.dashing ? 1 : run ? 0.58 : reach * 0.4;
  const trim = iron ? col.aura : scholar ? '#84d7fd' : gold;
  const metal = b.silk('#765032', '#ffda7a', '#a35725');
  c.save();
  c.scale((st.dir ?? 1) < 0 ? -1 : 1, 1);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  if (def.isMob) c.scale(0.88, 0.88);
  if ((lama || id === 'vo_danh_than_tang') && !def.isMob) {
    c.save();
    c.translate(-4, -53);
    c.rotate(t * (lama ? 0.76 : 0.36));
    c.globalAlpha *= 0.78;
    b.dot(0, 0, 25, '#ff942b14', gold, 1.25);
    b.dot(0, 0, 21, '#0000', light, 0.65);
    for (let j = 0; j < 12; j++) {
      c.rotate(tau / 12);
      b.line('M0 -15V-21', gold, 1.1);
      b.shape('M-2 -23L0 -29L2 -23L0 -20Z', lama ? '#e85723' : gold, light, 0.55);
    }
    c.restore();
  }
  if (!st.portrait) {
    for (const side of [-1, 1]) {
      const dx = side * (run ? stride * 14 + 4 : 11 + swing * 5);
      const dy = st.airborne ? (side === 1 ? 11 : 3) : run ? Math.max(0, Math.cos(step) * side) * 8 : 0;
      c.save();
      c.translate(dx, -dy);
      c.rotate(st.airborne ? -0.35 : run ? 0.31 * stride * side : side * 0.06);
      b.shape('M-4 -14L-6 -22L4 -24L5 -16L3 -11Z', col.robe);
      b.shape('M-4 -18L4 -18L3 -6L8 -3L9 0L-4 0L-5 -3L-3 -8Z', '#1f2331');
      b.line('M-4 -12L3 -11M-3 -9L3 -8M-3 -1H8', trim, 1);
      b.flat('M-3 -8L1 -6L5 -2L-3 -3Z', '#495064');
      c.restore();
    }
  }
  const bob = run ? 1.25 * Math.abs(Math.cos(step)) : breathe * 0.47;
  c.translate(0, -31 + bob + 1.8 * swing);
  // Two tails of the overcoat, with a separate waist panel in front.
  c.save();
  c.rotate(0.04 + 0.27 * lift + 0.06 * wind);
  b.shape('M-9 -8Q-13 12 -27 20L-19 19L-23 23Q-6 25 6 14L9 -3Z', col.inner);
  b.flat('M-12 9L-17 19L-5 10L-6 17L5 9L6 0Z', '#08112375');
  b.line('M-22 22Q-9 21 -2 16', gold, 1);
  c.restore();
  c.save();
  c.rotate(-0.14 * stride);
  b.shape('M-9 -5Q-10 9 -16 18L-3 23L1 13L11 20L19 16Q13 9 9 -6Z', col.robe);
  b.flat('M-6 0L-12 17L-5 12L-5 20L1 8L11 17L10 7L16 15L8 -1Z', '#07102c5c');
  b.shape('M-5 -1L6 0L9 21L1 24L-5 20Z', col.inner, ink, 0.8);
  b.line('M-11 13Q-10 16 -7 16Q-5 14 -8 14L-7 10M12 10Q16 14 12 13L10 11', trim, 0.68);
  b.line('M-14 17L-6 20M9 17L16 14M-3 0L-3 19L1 21L7 19L4 1', trim, 1);
  b.flat('M-1 15L1.5 10L4 15L1.5 18Z', trim);
  c.restore();
  c.rotate(lean);
  if (heavy) c.scale(1.09, 1);
  // Wind catches the back layer before it reaches the outer locks and ribbons.
  if (chief || noble || scholar || lama || iron) {
    c.save();
    c.translate(-8, -22);
    c.rotate(lift * 0.68 + wind * 0.066);
    const cape = chief ? '#9d211b' : lama ? '#bc3818' : iron ? '#30394e' : noble ? '#27427d' : '#d9eafa';
    b.shape('M3 -2C-13 -3 -7 22 -25 34L-18 33L-21 39Q-1 36 5 20Z', cape);
    b.flat('M1 3Q-4 25 -18 36L-5 31L6 23Z', '#0a13215c');
    b.line('M-3 3Q-7 26 -21 32M-19 37L-8 32', trim, 0.87);
    c.restore();
  }
  if (!col.hair.startsWith('bald') && !lama) {
    const grey = id === 'dinh_xuan_thu';
    c.save();
    c.translate(-2, -34);
    c.rotate(lift * 0.82 + 0.08 * wind);
    b.shape(
      'M-1 -6C-16 -5 -6 9 -22 15L-16 15L-24 24L-11 19Q-14 24 -20 27Q-4 25 -2 14L2 17L5 5Z',
      grey ? '#d5e7ea' : '#141725',
    );
    b.line('M-5 -2Q-8 12 -17 14M-4 4Q-4 14 -16 20M-9 21L-6 17', grey ? '#7997ac' : '#444e68', 0.85);
    c.restore();
  }
  if (chief || iron || scholar || noble) {
    c.save();
    c.translate(-6, chief ? -37 : -23);
    c.rotate(-0.15 + 0.17 * wind + lift * 0.4);
    const cloth = chief || iron ? '#d43922' : scholar ? '#58cefa' : '#799bff';
    b.shape('M0 0C-14 -7 -18 8 -37 2Q-29 10 -19 7L-24 11Q-17 11 -9 5L0 4Z', cloth, ink, 0.8);
    b.line('M-3 1Q-26 13 -34 11', cloth, 1.2);
    c.restore();
  }
  const backX = 18 + swing * 5 + pull * 6,
    backY = -9 - reach * 9 - high * 9;
  sleeve(b, def, 7, -18, 7, 12, false);
  sleeve(b, def, 14, -6, backX - 14, backY + 6, true);
  c.save();
  c.translate(backX, backY);
  b.shape('M-3 -1L0 -3L3 -3L4 0L1 3L-3 2Z', col.skin, ink, 0.95);
  b.line('M0 -1L3 -1M0 1L2 1', '#794339', 0.59);
  c.restore();
  if (id === 'doan_dien_khanh') b.line('M17 -24L21 30', steel, 2.3);
  // Robe folds, crossed collar and brocade edging.
  b.shape('M-5 -25L5 -25L13 -20L11 -10L8 1L-9 1L-14 -19Z', col.robe);
  b.flat('M-12 -19L-2 -12L9 -14L3 -7L10 -9L7 0H-8Z', '#12132959');
  b.shape('M-5 -27H5L7 -20L3 -13L-4 -18Z', col.skin, ink, 0.8);
  b.shape('M-5 -25L6 -13L4 -6L-10 -21Z', col.inner, ink, 0.8);
  b.shape('M7 -24L11 -21L-2 -1L-8 -2Z', col.inner, ink, 0.75);
  b.line('M-7 -23L3 -12M9 -22L-5 -1M-9 -11L-6 -10', trim, 1.18);
  if (chief) {
    b.shape('M-13 -24L-10 -28L-7 -25L-7 -29L-2 -24L3 -20L-3 -11L-6 -15L-10 -13L-13 -17L-17 -17Z', '#cca16f');
    b.flat('M-13 -22L-6 -18L-4 -13L-11 -17L-16 -19Z', '#815236');
    b.shape('M-9 -25Q0 -19 10 -24L9 -19L4 -16L-6 -20Z', '#bb3021', ink, 0.85);
    b.line('M-6 -23Q0 -20 6 -21', '#ff8152');
  } else if (iron || noble) {
    b.shape('M-14 -22L-8 -27L3 -15L11 -23L12 -17L4 -10Z', iron ? '#832626' : '#324777', trim, 1);
  } else if (monk) {
    for (let i = 0; i <= 9; i++) {
      const f = i / 9,
        x = -8 + 18 * f,
        y = -22 + 13 * Math.sin(f * Math.PI);
      b.dot(x, y, lama ? 2.25 : 1.92, '#733625', ink, 0.8);
      b.dot(x + 0.35, y - 0.67, 0.82, gold);
    }
    b.shape('M0 -8L2 -10L4 -8L2 -4Z', light, ink, 0.55);
  }
  b.shape('M-10 -5L9 -5L10 0L-10 1Z', '#492634');
  b.line('M-9 -4H9M-8 0L9 -1', trim, 0.85);
  b.dot(2, -2, 2.8, metal, ink);
  b.dot(2, -2, 1.15, col.aura);
  if (chief) {
    b.dot(-10, 3, 2.5, '#b57128', ink);
    b.dot(-11, 8, 4.2, '#d89737', ink, 1);
    b.dot(-12, 6, 1.2, light);
  }
  c.save();
  c.translate(1, -32 + breathe * 0.4);
  c.rotate(-lean * 0.65 + windup * 0.2);
  head(b, def, Math.max(swing, cast, windup), wind, !st.portrait && (t + seed) % 4.8 < 0.092);
  c.restore();
  // Near arm: guard, thrust, overhead technique, then recovery.
  const elbowX = -14 + reach * 15 - pull * 2,
    elbowY = -6 - reach * 7 - high * 6;
  const staff = def.style === 'elder' || def.style === 'gaunt';
  const handX = (staff ? 10 : scholar ? 6 : noble ? 4 : 0) + reach * (staff ? 9 : 17) - pull * 3;
  const handY = (staff ? -4 : -9) - reach * 8 - high * 7 + pull * 5 + stride * 3;
  sleeve(b, def, -10, -18, elbowX + 10, elbowY + 18, false);
  sleeve(b, def, elbowX, elbowY, handX - elbowX, handY - elbowY, true);
  if (chief || noble || iron) {
    b.shape(
      'M-17 -18L-14 -23L-7 -22L-4 -17L-10 -13L-18 -14Z',
      iron ? steel : noble ? '#496294' : '#965633',
      ink,
      0.9,
    );
    b.line('M-17 -16L-10 -15L-6 -18M-15 -19L-11 -21L-8 -19', trim, 0.96);
    b.dot(-11, -18, 1.55, metal, ink);
  }
  c.save();
  c.translate(handX, handY);
  weapon(b, def, swing, cast, t);
  if ((chief || monk || iron) && reach > 0.3 && !lama) {
    b.shape('M-3 -1L-2 -6L0 -7L.5 -3L2 -8L3 -7L3 -1L4 1L1 3L-3 2Z', col.skin);
  } else {
    b.shape('M-3 -2L1 -3L4 -1L3 2L0 3L-3 1Z', col.skin, ink, 0.9);
    b.line('M-1 -1L2 0M0 1L2 1.5', '#76493d', 0.55);
  }
  if ((cast || windup || swing) && !st.portrait) {
    c.globalCompositeOperation = 'lighter';
    b.glow(5, -1, 4 + 7 * swing + 6 * cast + 6 * windup, st.windup?.color ?? col.aura);
  }
  c.restore();
  c.restore();
}
