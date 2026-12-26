import { GALLERY_IDS } from '../data/champions';
import type { Projectile, Unit } from '../types/game';

type Context = CanvasRenderingContext2D;
const turn = Math.PI * 2;
const glyphs = new Map<string, Path2D>();
function shape(ctx: Context, d: string, fill: string | CanvasGradient, line?: string, width = 1) {
  let path = glyphs.get(d);
  if (!path) {
    path = new Path2D(d);
    glyphs.set(d, path);
  }
  ctx.fillStyle = fill;
  ctx.fill(path);
  if (line) {
    ctx.strokeStyle = line;
    ctx.lineWidth = width;
    ctx.stroke(path);
  }
}
function arc(ctx: Context, x: number, y: number, r: number, col: string, w: number, start = 0, end = turn) {
  ctx.beginPath();
  ctx.arc(x, y, r, start, end);
  ctx.strokeStyle = col;
  ctx.lineWidth = w;
  ctx.stroke();
}
function sparkle(ctx: Context, x: number, y: number, s: number, col: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  shape(ctx, 'M0 -1L.15 -.14L.8 0L.15 .14L0 1L-.15 .14L-.8 0L-.15 -.14Z', col);
  ctx.restore();
}

// A single mirrored half keeps antlers, brows and whiskers aligned as the neck turns.
export function dragonHead(c: Context, t: number, ult: boolean) {
  const pulse = Math.sin(t * 16);
  const red = ult ? '#9d1d09' : '#873008',
    border = '#602509',
    rim = '#ffefad';
  c.globalCompositeOperation = 'source-over';
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const gold = c.createLinearGradient(-16, -14, 14, 16);
  gold.addColorStop(0, '#fff1ad');
  gold.addColorStop(0.47, '#ffb225');
  gold.addColorStop(1, '#e75e0e');
  for (const sign of [-1, 1]) {
    c.save();
    c.scale(1, sign);
    c.save();
    c.rotate(pulse * 0.07);
    shape(
      c,
      'M7 -4Q-4 -28 -33 -32L-23 -24Q-45 -27 -55 -18L-34 -19L-45 -11Q-28 -14 -15 -4Z',
      red,
      '#ffae19',
      1.4,
    );
    shape(c, 'M-2 -8Q-8 -21 -23 -26L-14 -18Q-31 -23 -39 -20L-22 -16L-28 -12Z', '#ff9a14');
    c.restore();
    shape(
      c,
      'M-6 -9Q-16 -18 -17 -31L-19 -23L-35 -35L-28 -25L-43 -27L-27 -21L-15 -11L-21 -5Z',
      gold,
      border,
      1.3,
    );
    shape(c, 'M-8 -9L-34 -32L-24 -21L-39 -26L-25 -20Z', rim);
    c.restore();
  }
  shape(
    c,
    'M-25 0L-19 -14L-2 -18L12 -13L19 -9L31 -9L37 -5L36 6L31 9L20 9L10 14L-2 18L-19 14Z',
    gold,
    border,
    1.6,
  );
  for (const sign of [-1, 1]) {
    c.save();
    c.scale(1, sign);
    shape(c, 'M-18 -8L-21 -17L-9 -13L-11 -19L4 -13L15 -9L10 -4L-2 -6L-9 -1Z', red, border, 1);
    shape(c, 'M-2 -12L13 -7Q4 -3 -2 -12Z', '#ffffd2');
    shape(c, 'M5 -10L8 -8L7 -6L5 -7Z', '#482118');
    shape(c, 'M-21 -16L-12 -17L-16 -23Q-3 -15 3 -16L15 -8L0 -12L-3 -10L-8 -13Z', gold, border);
    shape(c, 'M-18 -20L-10 -15L-13 -19L1 -14L8 -13L-5 -14L-1 -12Z', rim);
    shape(c, 'M0 -3L10 -2L22 -7L31 -6L25 -3L9 0Z', rim);
    shape(c, 'M17 -9L22 -14L23 -8L29 -10L26 -5Z', rim, border);
    shape(c, 'M29 -6Q37 -6 32 -2L28 -3Z', border);
    c.globalCompositeOperation = 'lighter';
    c.beginPath();
    c.moveTo(28, -6);
    c.bezierCurveTo(38, -32, -4, -16, -18, -30 + pulse * 7);
    c.bezierCurveTo(-42, -46 + pulse * 4, -55, -26, -79, -34 + pulse * 9);
    c.strokeStyle = '#ffbf35';
    c.lineWidth = 1.8;
    c.stroke();
    sparkle(c, 6, -8, 3.7, '#fff5af');
    c.restore();
  }
  shape(c, 'M-22 0L-14 -7L-4 0L-14 7Z', '#dc450c', rim, 1.3);
  sparkle(c, -14, 0, 5, rim);
}

function crest(c: Context, id: Unit['def']['id'], phase: number, color: string) {
  switch (id) {
    case 'tieu_phong':
      c.rotate(0.24 * Math.sin(phase * 5));
      shape(c, 'M-5 6L-11 -2L-6 -1L-10 -10L0 -6L10 -10L6 -1L11 -2L5 6L0 10Z', '#ed6419', '#fff19e', 1);
      shape(c, 'M-7 -5L-1 0L-3 2L-6 1ZM7 -5L1 0L3 2L6 1Z', '#fffad3');
      break;
    case 'doan_du':
    case 'mo_dung_phuc':
      c.rotate(id === 'doan_du' ? 0.24 : -0.38);
      shape(c, 'M0 -15L2 -9L1 3L6 6L1 5L0 11L-1 5L-6 6L-1 3L-2 -9Z', color, '#eeffff');
      shape(c, 'M0 -14V3H-1L-1 -8Z', '#fff');
      if (id === 'mo_dung_phuc') sparkle(c, 0, 4, 5, '#fff3b9');
      break;
    case 'hu_truc':
      for (let i = 0; i < 5; i++) {
        c.save();
        c.rotate((i - 2) * 0.51);
        shape(c, 'M0 7Q-6 0 0 -9Q6 0 0 7Z', i === 2 ? '#ffe5b7' : '#2a9986', '#b1ffed', 1);
        c.restore();
      }
      break;
    case 'cuu_ma_tri':
      shape(c, 'M-5 7Q-12 0 -6 -6L-5 -1Q0 -5 -1 -14Q7 -10 5 -4L9 -7Q11 6 3 9Z', '#ff5722', '#ffe794');
      shape(c, 'M-2 8Q-6 3 1 -4Q0 1 4 2Q5 9 -2 8Z', '#fff7a4');
      break;
    case 'du_than_chi':
      for (let i = 0; i < 3; i++) {
        c.save();
        c.rotate((i - 1) * 0.61);
        shape(c, 'M0 -13L3 -3L0 9L-3 -3Z', '#32c199', '#d1fff7');
        shape(c, 'M0 -12V8L-2 -3Z', '#9ceaff');
        c.restore();
      }
      break;
    default:
      sparkle(c, 0, 0, 9, color);
  }
}

// This is anchored to the caster, never the target. It does not show or alter hit ranges.
export function technique(c: Context, u: Unit) {
  if (GALLERY_IDS.some(id => id === u.def.id)) return;
  if (!u.castSkill || u.castPose <= 0 || u.freezeTimer > 0 || u.stunTimer > 0) return;
  const { aura, glow } = u.def.col;
  const p = 1 - Math.min(1, u.castPose / 0.42);
  const ult = u.castSkill === 'R',
    swirl = u.castSkill === 'W',
    high = u.castSkill === 'E';
  const count = ult ? 8 : high ? 5 : swirl ? 3 : 2;
  const r = (ult ? 57 : swirl ? 48 : high ? 42 : 34) * (1 - 0.33 * (1 - p) ** 3);
  c.save();
  c.translate(0, -34);
  c.globalAlpha *= Math.min(1, (1 - p) * 2.4);
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  for (let j = 0; j < 3; j++) {
    const a = p * (swirl ? -3.9 : 2.2) + (j * turn) / 3;
    arc(c, 0, 0, r - 2 * j, aura, j ? 0.9 : 1.85, a, a + 1.23);
    arc(c, 0, 0, r + 3, glow, 0.8, a + 0.55, a + 1.36);
  }
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.25) * turn) / count + p * (swirl ? -2.7 : 1.2);
    const x = Math.cos(a) * r,
      y = Math.sin(a) * r;
    c.save();
    c.translate(x, y);
    const size = (ult ? 1 : 0.68) * (1 - 0.22 * p);
    c.scale(size, size);
    c.globalCompositeOperation = 'source-over';
    crest(c, u.def.id, p, aura);
    c.restore();
  }
  c.restore();
}

// A tapered wake aligned with the projectile's velocity, independent of network trail samples.
export function wake(c: Context, p: Projectile, t: number) {
  if (p.kind === 'dragon_q' || p.kind === 'dragon_ult' || p.kind === 'aa_bolt') return;
  const fire = p.kind === 'flame_blade' || p.kind === 'shaolin_finger';
  const frost = p.kind === 'venom_frost' || p.kind === 'ice_talisman';
  const star = p.kind === 'star_sword';
  const col = p.color || '#ffdc73';
  const len = Math.min(166, Math.max(50, (p.len || 68) * 1.6));
  const spread = fire ? 23 : frost ? 17 : 12;
  c.save();
  c.translate(p.x, p.y);
  c.rotate(Math.atan2(p.vy, p.vx));
  c.globalCompositeOperation = 'lighter';
  const tint = c.createLinearGradient(-len, 0, 0, 0);
  tint.addColorStop(0, 'transparent');
  tint.addColorStop(0.72, col);
  tint.addColorStop(1, '#fff1cc');
  const seed = p.seed || 0;
  for (const sign of [-1, 1]) {
    const h = spread * sign,
      wave = Math.sin(t * 20 + seed + sign) * h;
    c.beginPath();
    c.moveTo(4, 0);
    c.bezierCurveTo(-14, h * 1.6, -len * 0.6, h + wave, -len, h * 0.7);
    c.quadraticCurveTo(-len * 0.42, wave * 0.55, -7, 0);
    c.globalAlpha = 0.45;
    c.fillStyle = tint;
    c.fill();
    c.globalAlpha = 0.94;
    c.strokeStyle = tint;
    c.lineWidth = 1.1;
    c.stroke();
  }
  for (let i = 0; i < 7; i++) {
    const q = (t * 2.2 + seed + i * 0.618) % 1;
    const y = Math.sin(i * 3.8 + seed) * spread * (0.66 + q);
    c.globalAlpha = (1 - q) * 0.88;
    if (fire) {
      c.fillStyle = i % 2 ? col : '#ffc16a';
      c.beginPath();
      c.ellipse(-q * len, y - q * 13, 7, 1.7, -0.2, 0, turn);
      c.fill();
    } else if (frost) {
      c.save();
      c.translate(-q * len, y);
      c.rotate(i + t * 3);
      shape(c, 'M0 -6L2 0L0 5L-2 0Z', '#9efaff', '#ecffff', 0.75);
      c.restore();
    } else sparkle(c, -q * len, y, (star ? 8 : 4) * (1.2 - q), i % 2 ? col : '#fff');
  }
  c.restore();
}

export function impact(c: Context, x: number, y: number, r: number, p: number, seed: number, col: string) {
  c.save();
  c.translate(x, y);
  c.rotate(seed + p * 0.2);
  const n = r > 110 ? 14 : 8;
  const length = Math.min(50, r * 0.38) * (1 - p);
  c.lineCap = 'round';
  for (let j = 0; j < n; j++) {
    c.rotate(turn / n);
    const offset = (Math.sin(j * 13.71 + seed) + 1) * 0.5;
    const end = r + length * (0.3 + offset);
    c.globalAlpha = (1 - p) * 0.74;
    c.beginPath();
    c.moveTo(r + 2, 0);
    c.lineTo(end, -3 - offset * 6);
    c.lineTo(r - 5, 3);
    c.fillStyle = col;
    c.fill();
    c.strokeStyle = '#fff2c7';
    c.lineWidth = 1.15;
    c.stroke();
    if (j % 2 === 0) sparkle(c, end + 7, 0, 3 + 3 * offset, '#fff');
  }
  c.restore();
}

// Reduce additive glare locally before the bloom pass. Keep the outer edge
// of the technique and the feet visible for positioning.
export function softenOverlappingEffects(c: Context, u: Unit) {
  if (u.dead) return;
  c.save();
  c.translate(u.x, u.y - u.jumpZ);
  c.scale(u.scale, u.scale * 1.65);
  c.globalCompositeOperation = 'destination-out';
  const mask = c.createRadialGradient(0, -42, 4, 0, -42, 33);
  mask.addColorStop(0, 'rgba(0,0,0,.83)');
  mask.addColorStop(0.45, 'rgba(0,0,0,.57)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = mask;
  c.fillRect(-33, -75, 66, 66);
  c.restore();
}
