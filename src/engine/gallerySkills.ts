import { AudioFX } from '../audio/AudioFX';
import type { SkillDef, Unit, Vec2 } from '../types/game';
import type { SkillContext } from './skills';
import { dealDamage, type DamageOptions } from './combat';
import { clamp, pointToSegDist } from './math';
import { addScreenJuice, spawnEffect, spawnFloater, spawnParticles, triggerGpuShockwave } from './world';

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const offset = (o: Vec2, a: number, d: number) => ({ x: o.x + Math.cos(a) * d, y: o.y + Math.sin(a) * d });
function onSegment(e: Unit, a: Vec2, b: Vec2, width: number) {
  return pointToSegDist(e.x, e.y, a.x, a.y, b.x, b.y) <= width + e.radius;
}

export function castGallerySkill(
  {world, save, cb}: SkillContext, hero: Unit, sk: SkillDef, foes: Unit[],
  aim: Vec2 & {angle: number; dist: number}, shield: (amount: number, duration: number) => number
) {
  if (sk.key === 'W') {
    const cleansedHardCc = hero.stunTimer > 0 || hero.freezeTimer > 0;
    hero.pullT = hero.stunTimer = hero.freezeTimer = hero.slowTimer = 0;
    hero.unstoppableTimer = Math.max(hero.unstoppableTimer ?? 0, 0.35);
    if (cleansedHardCc && hero.isPvp) hero.cds[1] += 1.2;
  }
  const origin = {x: hero.x, y: hero.y};
  const color = hero.def.col.aura;
  const end = offset(origin, aim.angle, sk.range);
  const volleyId = sk.kind + '_' + Math.random().toString(36).slice(2, 7);
  const later = (t: number, fn: () => void) => world.delayedActions.push({
    t, fn: () => { if (!hero.dead && (!world.pvp.active || !world.pvp.roundOverTimer)) fn(); },
  });
  const art = (text: string, from: Vec2, to: Vec2, radius: number, dur: number) =>
    spawnEffect(world, {kind: 'art', text, color, x: from.x, y: from.y, x2: to.x, y2: to.y,
      radius, angle: Math.atan2(to.y - from.y, to.x - from.x), dur});
  const hit = (e: Unit, power: number, opts: DamageOptions = {}) =>
    dealDamage(world, save, cb, hero, e, power * hero.atk, {sparkColor: color, ...opts}) > 0;
  const area = (at: Vec2, r: number, fn: (e: Unit) => void) => {
    for (const e of foes) if (!e.dead && distance(at, e) <= r + e.radius) fn(e);
  };
  const dash = (to: Vec2, seconds: number, dodge: number) => {
    hero.dashStartX = origin.x;
    hero.dashStartY = origin.y;
    hero.dashEndX = clamp(to.x, 95, world.arena.w - 95);
    hero.dashEndY = clamp(to.y, 95, world.arena.h - 95);
    hero.dashT = 0.001;
    hero.dashDur = seconds;
    hero.moveTarget = null;
    hero.invulnTimer = Math.max(hero.invulnTimer, dodge);
    return {x: hero.dashEndX, y: hero.dashEndY};
  };
  const stacks = (e: Unit, k: 'swallow' | 'petals') => {
    const mark = e[k];
    return mark && mark.until > world.time ? mark.count : 0;
  };
  const mark = (e: Unit, k: 'swallow' | 'petals', n = 1) => {
    const count = Math.min(3, stacks(e, k) + n);
    e[k] = {count, until: world.time + 6};
    spawnFloater(world, e.x, e.y - 40, (k === 'swallow' ? '✦ Yến Ấn ×' : 'Sinh Tử Phù ×') + count, color, 14);
  };
  // Sweep consecutive segments rather than sampling a single point each frame.
  // Each flight has one shared hit set, including all three shards in a fan.
  const flight = (from: Vec2, paths: Vec2[], width: number, impact: (e: Unit) => void) => {
    const struck = new Set<Unit>();
    for (let i = 0; i < 9; i++) later((i + 0.5) * 0.036, () => {
      for (const to of paths) {
        const at = (n: number) => ({x: from.x + (to.x - from.x) * n / 9, y: from.y + (to.y - from.y) * n / 9});
        const a = at(i), b = at(i + 1);
        for (const e of foes) if (!e.dead && !struck.has(e) && onSegment(e, a, b, width)) {
          struck.add(e);
          impact(e);
        }
      }
    });
  };
  const echo = hero.mirror && hero.mirror.until > world.time ? hero.mirror : null;
  const nest = hero.swallowNest && hero.swallowNest.until > world.time ? hero.swallowNest : null;
  const grove = hero.orchard && hero.orchard.until > world.time ? hero.orchard : null;
  const refund = (idx: number, amount: number) => { hero.cds[idx] = Math.max(0, hero.cds[idx] - amount); };
  const radius = sk.radius ?? sk.range;
  const isPvp = hero.isPvp;
  switch (sk.kind) {
    /* ================= MỘ DUNG BÁC — REWORKED PRO MAX GRANDMASTER KIT ================= */
    case 'mdb_q': {
      // Tham Hợp Chỉ • Tam Tinh Quán Nhật: converging triple star-lance + 3-stack detonation + full-power shadow crossfire!
      AudioFX.play('mdp_q');
      art(sk.kind, origin, end, 32, 0.38);
      for (const side of [-1, 1]) {
        const flank = offset(origin, aim.angle + side * 0.42, 72);
        art('thread', flank, end, 20, 0.3);
      }
      spawnEffect(world, { kind: 'shockwave', x: origin.x, y: origin.y, r0: 10, r1: 78, color: '#d2a6ff', width: 8, dur: 0.24 });
      spawnParticles(world, origin.x + Math.cos(aim.angle) * 28, origin.y + Math.sin(aim.angle) * 28, 14, {
        color: ['#ffffff', '#e6ceff', '#bd8aff', '#ffdfa4'],
        speedMin: 60,
        speedMax: 210,
        shape: 'spark',
      });

      const procStarDetonate = (e: Unit) => {
        if (stacks(e, 'swallow') < 3) return;
        shield(isPvp ? 85 : 155, 1.9);
        refund(1, isPvp ? 0.6 : 1.0);
        const healAmt = Math.round(hero.maxHp * (isPvp ? 0.009 : 0.032));
        hero.hp = Math.min(hero.maxHp, hero.hp + healAmt);
        art('thread', e, hero, 22, 0.42);
        spawnEffect(world, { kind: 'shockwave', x: e.x, y: e.y, r0: 14, r1: 112, color: '#ffdfa4', width: 12, dur: 0.32 });
        spawnParticles(world, e.x, e.y, 20, { color: ['#ffffff', '#ffdfa4', '#bd8aff'], speedMin: 70, speedMax: 240, shape: 'spark' });
        spawnFloater(world, e.x, e.y - 36, `✦ THAM HỢP BẠO TINH! (+${healAmt} HP)`, '#ffe49e', 16, true);
        area(e, 108, (t) => {
          hit(t, isPvp ? 0.35 : 0.86, { noCrit: true, color: '#ffe49e', sparkColor: '#ffdfa4' });
        });
      };

      for (const e of foes) {
        if (onSegment(e, origin, end, 32) && hit(e, isPvp ? 1.1 : 2.05)) {
          const prev = stacks(e, 'swallow');
          mark(e, 'swallow');
          if (prev >= 2) procStarDetonate(e);
        }
      }

      if (nest) {
        const rayAngle = Math.atan2(aim.y - nest.y, aim.x - nest.x);
        const ray = offset(nest, rayAngle, sk.range);
        art('mdb_q', nest, ray, 32, 0.44);
        spawnEffect(world, { kind: 'shockwave', x: nest.x, y: nest.y, r0: 10, r1: 68, color: '#ffdfa4', width: 7, dur: 0.24 });
        for (const e of foes) {
          if (onSegment(e, nest, ray, 32) && hit(e, isPvp ? 0.54 : 1.32, { color: '#e6ceff' })) {
            const prev = stacks(e, 'swallow');
            mark(e, 'swallow');
            if (prev >= 2) procStarDetonate(e);
          }
        }
      }
      addScreenJuice(world, 0.16);
      break;
    }
    case 'mdb_w': {
      // Yến Phản • Di Hình Hoán Ảnh: cleanses CC, dashes TOWARD aim (free 360° mobility!), leaves 4.8s spectral shadow + fast Swallow Nova peel!
      AudioFX.play('mdp_w');
      hero.swallowNest = { ...origin, until: world.time + 4.8 };
      shield(isPvp ? 155 : 225, 2.5);
      hero.perfectDodgeTimer = 0.32;
      hero.speedBoostTimer = Math.max(hero.speedBoostTimer, 1.65);
      const dashTarget = aim.dist < 110 ? offset(origin, aim.angle, sk.range) : aim;
      const landed = dash(dashTarget, 0.15, 0.34);
      refund(0, isPvp ? 0.9 : 1.35);

      spawnEffect(world, { kind: 'afterimage', x: origin.x, y: origin.y, charId: hero.def.id, facing: hero.facing, scale: hero.scale, color: '#bd8aff', dur: 0.48 });
      art('nest', origin, landed, 62, 4.8);
      art(sk.kind, origin, landed, radius, 0.72);
      spawnParticles(world, origin.x, origin.y, 18, { color: ['#ffffff', '#bd8aff', '#ffdfa4'], speedMin: 60, speedMax: 220, shape: 'spark' });

      later(0.18, () => {
        AudioFX.play('mdp_q');
        spawnEffect(world, { kind: 'shockwave', x: origin.x, y: origin.y, r0: 16, r1: radius, color: '#d2a6ff', width: 12, dur: 0.34 });
        spawnParticles(world, origin.x, origin.y, 22, { color: ['#ffffff', '#e6ceff', '#bd8aff', '#ffdfa4'], speedMin: 75, speedMax: 260, shape: 'spark' });
        area(origin, radius, (e) => {
          if (hit(e, isPvp ? 0.9 : 1.72)) {
            mark(e, 'swallow');
            e.slowTimer = Math.max(e.slowTimer, 1.5);
            if (!e.unstoppableTimer && !e.dead && e.invulnTimer <= 0) {
              const ka = Math.atan2(e.y - origin.y, e.x - origin.x);
              e.x = clamp(e.x + Math.cos(ka) * (isPvp ? 45 : 58), 95, world.arena.w - 95);
              e.y = clamp(e.y + Math.sin(ka) * (isPvp ? 45 : 58), 95, world.arena.h - 95);
            }
          }
        });
      });
      break;
    }
    case 'mdb_e': {
      // Vô Tướng Phong Huyệt • Thất Tinh Tỏa Mệnh: instant gravity draw-in + shadow Star Thread + fast 0.22s acupoint stun seal!
      AudioFX.play('bell');
      art(sk.kind, aim, origin, radius, 0.66);
      spawnEffect(world, { kind: 'shockwave', x: aim.x, y: aim.y, r0: radius, r1: 24, color: '#bd8aff', width: 10, dur: 0.24 });

      // Opening astral gravity pull so nimble foes can't effortlessly walk out before acupoint lock!
      area(aim, radius, (e) => {
        if (!e.dead && e.invulnTimer <= 0) {
          e.slowTimer = Math.max(e.slowTimer, 1.2);
          if (!e.unstoppableTimer) {
            const d = distance(e, aim);
            if (d > 28) {
              const pa = Math.atan2(aim.y - e.y, aim.x - e.x);
              const pull = Math.min(isPvp ? 36 : 46, d * 0.32);
              e.x = clamp(e.x + Math.cos(pa) * pull, 95, world.arena.w - 95);
              e.y = clamp(e.y + Math.sin(pa) * pull, 95, world.arena.h - 95);
            }
          }
        }
      });

      if (nest) {
        art('thread', nest, aim, 48, 0.68);
        spawnEffect(world, { kind: 'constellation_slash', x1: nest.x, y1: nest.y - 22, x2: aim.x, y2: aim.y - 22, color: '#d2a6ff', width: 15, dur: 0.38 });
        for (const e of foes) {
          if (onSegment(e, nest, aim, 48) && hit(e, isPvp ? 0.54 : 1.28)) {
            e.slowTimer = Math.max(e.slowTimer, 1.45);
          }
        }
      }

      later(0.22, () => {
        AudioFX.play('crit');
        spawnEffect(world, { kind: 'seal_stamp', x: aim.x, y: aim.y - 20, text: '封', color: '#ffe49e', dur: 0.72 });
        spawnEffect(world, { kind: 'shockwave', x: aim.x, y: aim.y, r0: 14, r1: radius * 1.05, color: '#ffdfa4', width: 14, dur: 0.34 });
        spawnParticles(world, aim.x, aim.y, 26, { color: ['#ffffff', '#ffdfa4', '#bd8aff'], speedMin: 80, speedMax: 270, shape: 'spark' });
        addScreenJuice(world, 0.28);
        area(aim, radius, (e) => {
          const bonus = stacks(e, 'swallow') > 0 ? (isPvp ? 0.22 : 0.56) : 0;
          if (hit(e, (isPvp ? 1.16 : 2.22) + bonus, { stun: isPvp ? 0.78 : 1.05 })) {
            mark(e, 'swallow');
          }
        });
      });
      break;
    }
    case 'mdb_r': {
      // [CHIÊU CUỐI PRO MAX] ĐẨU CHUYỂN TINH DI • VẠN TINH QUY NGUYÊN:
      // 1.75s Supreme Star-Mirror Domain: reflects ALL projectiles (even Ultimates!), absorbs 26% PvP / 55% PvE of ALL damage,
      // instant opening collapse + 7 Big Dipper constellation slashes + Yến Ấn Grand Detonation + CD reset + Final Counter-Lance!
      AudioFX.play('mdp_r');
      AudioFX.play('mdp_e');
      hero.reflectTimer = Math.max(hero.reflectTimer, 1.75);
      hero.reflectDamageStored = 0;
      hero.starField = { x: aim.x, y: aim.y, radius, until: world.time + 1.75, reflected: 0 };
      hero.unstoppableTimer = Math.max(hero.unstoppableTimer ?? 0, isPvp ? 0.52 : 0.8);
      shield(isPvp ? 170 : 270, 3.0);
      art(sk.kind, aim, origin, radius, 1.75);
      spawnEffect(world, { kind: 'seal_stamp', x: aim.x, y: aim.y - 28, text: '斗轉星移', color: '#ffe49e', dur: 1.45 });
      spawnEffect(world, { kind: 'shockwave', x: aim.x, y: aim.y, r0: 22, r1: radius * 1.15, color: '#d2a6ff', width: 18, dur: 0.48 });
      spawnParticles(world, aim.x, aim.y, 34, { color: ['#ffffff', '#e6ceff', '#bd8aff', '#ffe49e'], speedMin: 85, speedMax: 320, shape: 'spark' });
      spawnFloater(world, hero.x, hero.y - 38, '🪞 ĐẨU CHUYỂN TINH DI • VẠN TINH QUY NGUYÊN!', '#ffe49e', 18, true);
      triggerGpuShockwave(world, aim.x, aim.y, { dur: 0.68, amplitude: 22, wavelength: 140, speed: 590 });
      addScreenJuice(world, 0.42, 0.035, '#bd8aff', 0.18);

      // Immediate opening Star-Collapse so pressing [R] hits right away & draws targets inward!
      area(aim, radius, (e) => {
        if (hit(e, isPvp ? 0.48 : 1.15, { noCrit: true, color: '#e6ceff' })) {
          e.slowTimer = Math.max(e.slowTimer, 1.25);
          if (!e.unstoppableTimer && !e.dead && e.invulnTimer <= 0) {
            const d = distance(e, aim);
            if (d > 26) {
              const pa = Math.atan2(aim.y - e.y, aim.x - e.x);
              const pull = Math.min(isPvp ? 32 : 40, d * 0.26);
              e.x = clamp(e.x + Math.cos(pa) * pull, 95, world.arena.w - 95);
              e.y = clamp(e.y + Math.sin(pa) * pull, 95, world.arena.h - 95);
            }
          }
        }
      });

      // Seven Big Dipper constellation slashes sweep inward & compress targets toward the cosmic vortex!
      for (let k = 0; k < 7; k++) later(0.09 + k * 0.068, () => {
        const star = offset(aim, aim.angle + k * Math.PI * 2 / 7, radius);
        art('thread', star, aim, 32, 0.34);
        spawnEffect(world, { kind: 'constellation_slash', x1: star.x, y1: star.y - 16, x2: aim.x, y2: aim.y - 16, color: k % 2 === 0 ? '#ffe49e' : '#bd8aff', width: 11, dur: 0.28 });
        for (const e of foes) {
          if (!e.dead && onSegment(e, star, aim, 34) && hit(e, isPvp ? 0.14 : 0.4, { silent: true, noCrit: true, volleyId })) {
            if (!e.unstoppableTimer && !e.dead && e.invulnTimer <= 0) {
              const d = distance(e, aim);
              if (d > 24) {
                const pa = Math.atan2(aim.y - e.y, aim.x - e.x);
                const pull = Math.min(isPvp ? 16 : 20, d * 0.18);
                e.x = clamp(e.x + Math.cos(pa) * pull, 95, world.arena.w - 95);
                e.y = clamp(e.y + Math.sin(pa) * pull, 95, world.arena.h - 95);
              }
            }
          }
        }
      });

      const releaseCounterBolt = (counterBonus: number, allowCenterHit: boolean, baseWaveMult = 0) => {
        let hitCenter = false;
        if (allowCenterHit) {
          area(aim, radius, (e) => {
            const n = stacks(e, 'swallow');
            const totalRaw =
              ((isPvp ? 1.12 : 2.35) + (isPvp ? 0.36 : 0.88) * n) * hero.atk + counterBonus;
            if (
              dealDamage(world, save, cb, hero, e, totalRaw, {
                noCrit: true,
                stun: isPvp ? 0.42 : 0.75,
                sparkColor: '#ffe49e',
                color: counterBonus > 0 ? '#ffe899' : '#e6ceff',
              }) > 0
            ) {
              hitCenter = true;
              e.swallow = undefined;
              if (n >= 2) {
                hero.cds[0] = 0;
                refund(1, isPvp ? 2.0 : 2.8);
                refund(2, isPvp ? 1.6 : 2.2);
              }
            }
          });
        } else if (baseWaveMult > 0) {
          area(aim, radius, (e) => {
            if (
              dealDamage(world, save, cb, hero, e, baseWaveMult * hero.atk + counterBonus, {
                noCrit: true,
                sparkColor: '#ffe49e',
                color: '#ffe899',
              }) > 0
            ) {
              hitCenter = true;
            }
          });
        }

        if (counterBonus > 0) {
          spawnFloater(world, aim.x, aim.y - 44, `✦ HOÀN THI BỈ THÂN (+${counterBonus} ST)!`, '#ffe899', 19, true);
        }
        if ((counterBonus > 0 || baseWaveMult > 0) && !hitCenter) {
          let nearest: Unit | null = null;
          let bestD = 680;
          for (const e of foes) {
            if (e.dead || (e.stealthTimer && e.stealthTimer > 0 && distance(aim, e) > 120)) continue;
            const d = distance(aim, e);
            if (d < bestD) { bestD = d; nearest = e; }
          }
          if (nearest) {
            art('thread', aim, nearest, 34, 0.45);
            spawnEffect(world, { kind: 'constellation_slash', x1: aim.x, y1: aim.y - 18, x2: nearest.x, y2: nearest.y - 18, color: '#ffe49e', width: 22, dur: 0.44 });
            const boltDmg = Math.max(Math.round(hero.atk * (isPvp ? 0.44 : 1.05)), counterBonus);
            if (dealDamage(world, save, cb, hero, nearest, boltDmg, { noCrit: true, sparkColor: '#ffe49e', color: '#ffe899' }) > 0) {
              mark(nearest, 'swallow');
            }
          }
        }
      };

      // Wave 1 (0.58s): Grand Cosmic Detonation — consumes Yến Ấn + Shadow Resonance + unleashes stored Đẩu Chuyển force!
      later(0.58, () => {
        AudioFX.play('crit');
        const stored = hero.reflectDamageStored || 0;
        hero.reflectDamageStored = 0;
        const counterBonus = Math.min(isPvp ? 170 : 1200, Math.round(stored * (isPvp ? 0.75 : 1.55)));
        addScreenJuice(world, 0.58, 0.05, '#ffe49e', 0.25);
        triggerGpuShockwave(world, aim.x, aim.y, { dur: 0.68, amplitude: 26, wavelength: 150, speed: 660 });
        spawnEffect(world, { kind: 'shockwave', x: aim.x, y: aim.y, r0: 18, r1: radius * 1.2, color: '#ffe49e', width: 22, fill: true, dur: 0.46 });
        spawnParticles(world, aim.x, aim.y, 48, { color: ['#ffffff', '#e6ceff', '#bd8aff', '#ffe49e'], speedMin: 100, speedMax: 370, shape: 'spark' });
        releaseCounterBolt(counterBonus, true);
        if (nest && nest.until > world.time) {
          art('mdb_q', nest, aim, 36, 0.44);
          spawnEffect(world, { kind: 'constellation_slash', x1: nest.x, y1: nest.y - 20, x2: aim.x, y2: aim.y - 20, color: '#ffe49e', width: 18, dur: 0.4 });
          for (const e of foes) {
            if (!e.dead && onSegment(e, nest, aim, 40)) {
              hit(e, isPvp ? 0.42 : 1.1, { noCrit: true, color: '#ffe49e' });
            }
          }
        }
      });

      // Wave 2 (1.35s): Final Star-Mirror Echo — detonates domain & returns all late-absorbed force before barrier closes!
      later(1.35, () => {
        const stored2 = hero.reflectDamageStored || 0;
        hero.reflectDamageStored = 0;
        const counterBonus2 = Math.min(isPvp ? 110 : 950, Math.round(stored2 * (isPvp ? 0.65 : 1.45)));
        AudioFX.play('crit');
        spawnEffect(world, { kind: 'shockwave', x: aim.x, y: aim.y, r0: 16, r1: radius * 1.05, color: '#d2a6ff', width: 16, dur: 0.38 });
        spawnParticles(world, aim.x, aim.y, 30, { color: ['#ffffff', '#ffe49e', '#bd8aff'], speedMin: 80, speedMax: 280, shape: 'spark' });
        releaseCounterBolt(counterBonus2, false, isPvp ? 0.44 : 1.15);
      });
      break;
    }
    case 'tvs_q': {
      AudioFX.play('tp_q');
      hero.unstoppableTimer = Math.max(hero.unstoppableTimer ?? 0, 0.36);
      const to = dash(aim, 0.21, 0.13);
      art(sk.kind, origin, to, 48, 0.4);
      later(0.2, () => {
        for (const e of foes) {
          if (e.dead || !onSegment(e, origin, to, 48)) continue;
          const pushed = offset(to, aim.angle, 125);
          const x = clamp(pushed.x, 95, world.arena.w - 95);
          const y = clamp(pushed.y, 95, world.arena.h - 95);
          const wall = (x !== pushed.x || y !== pushed.y) && !e.unstoppableTimer;
          const cracked = (e.faultUntil ?? 0) > world.time;
          if (!hit(e, (wall ? 2.42 : 1.75) + (cracked ? 0.92 : 0), {stun: wall || cracked ? 0.88 : 0.35}) || e.unstoppableTimer || e.dead) continue;
          e.pullStartX = e.x; e.pullStartY = e.y;
          e.pullEndX = x; e.pullEndY = y;
          e.pullT = 0.001; e.pullDur = 0.14;
          if (cracked) {
            e.faultUntil = 0;
            refund(2, 3.0);
            shield(126, 1.9);
          }
          if (wall || cracked) art('fracture', {x,y}, origin, 80, 0.42);
        }
      });
      break;
    }
    case 'tvs_w': {
      AudioFX.play('bell');
      shield(268, 2.3);
      hero.unstoppableTimer = 0.76;
      // Hold the stance through a rapid series of hits, or spend it on the initial clash.
      hero.venomStacks = 0;
      hero.venomTimer = 0;
      hero.speedBoostTimer = Math.max(hero.speedBoostTimer, 1.8);
      const initial = hero.shield;
      art(sk.kind, origin, aim, 71, 0.45);
      later(1.1, () => {
        const absorbed = clamp(initial - hero.shield, 0, 268);
        art('fracture', hero, aim, radius, 0.42);
        area(hero, radius, e => {
          if(hit(e, 1.16 + absorbed / 190)) e.faultUntil = world.time+4;
        });
        if (absorbed >= 120) refund(0, 1.6);
      });
      break;
    }
    case 'tvs_e': {
      AudioFX.play('tp_e');
      const struck = new Set<Unit>();
      for (let j = 1; j <= 3; j++) later(j * 0.1, () => {
        const at = offset(origin, aim.angle, (j - 0.5) * sk.range / 3);
        art(sk.kind, at, end, 89, 0.5);
        area(at, 89, e => {
          if (struck.has(e)) return;
          struck.add(e);
          if (hit(e, 1.84)) {
            e.faultUntil = world.time+4;
            e.slowTimer = Math.max(e.slowTimer, 1.48);
            art('fault',e,origin,48,0.55);
          }
        });
      });
      break;
    }
    case 'tvs_r':
      AudioFX.play('tp_r');
      hero.jumpStartX = hero.x; hero.jumpStartY = hero.y;
      hero.jumpEndX = aim.x; hero.jumpEndY = aim.y;
      hero.jumpT = 0.001; hero.jumpDur = 0.45;
      hero.invulnTimer = Math.max(hero.invulnTimer, 0.45);
      hero.moveTarget = null;
      art(sk.kind, aim, origin, radius, 0.46);
      hero.jumpOnLand = () => {
        if (hero.dead) return;
        addScreenJuice(world, 0.52, 0.05);
        AudioFX.play('tp_e');
        art('fracture', aim, origin, radius, 0.78);
        shield(222, 2.9);
        hero.speedBoostTimer = 2.3;
        for (let i=1;i<=3;i++) later(i*0.38,()=>{
          art('fault',aim,origin,65+i*42,0.39);
          area(aim,65+i*42,e=>hit(e,0.59,{noCrit:true,volleyId}));
        });
        area(aim, radius, e => {
          const center = distance(aim, e) <= 90;
          if(hit(e, (center ? 2.68 : 1.98)+((e.faultUntil??0)>world.time ? 0.95:0), {stun: center ? 0.92 : 0.44, noCrit: true})) {
            e.faultUntil = 0;
            if(center) refund(0, 4.3);
          }
        });
      };
      break;
    case 'tsdl_q': {
      AudioFX.play('ht_q');
      const paths = [-0.25, 0, 0.25].map(a => offset(origin, aim.angle + a, sk.range));
      for (const to of paths) art(sk.kind, origin, to, 24, 0.36);
      flight(origin, paths, 24, e => {
        const n = stacks(e,'petals');
        if(!hit(e, 1.63+0.28*n)) return;
        mark(e, 'petals');
        if(n>=2) {
          shield(130, 1.95);
          refund(1,1.25);
          art('harvest',e,hero,20,0.46);
        }
      });
      break;
    }
    case 'tsdl_w': {
      AudioFX.play('dd_w');
      const to = dash(aim, 0.15, 0.32);
      shield(185, 2);
      // Crossing the plum blossom opens it early and carries the next pulses along.
      if(grove && pointToSegDist(grove.x,grove.y,origin.x,origin.y,to.x,to.y)<=140) {
        grove.x=to.x; grove.y=to.y;
        art('bloom',to,origin,158,0.58);
        area(to,158,e=>{if(hit(e,1.33,{freeze:0.48}))mark(e,'petals');});
        refund(2,1.8);
      }
      art(sk.kind, origin, to, 55, 0.78);
      let crossed = false;
      for (const e of foes) if (onSegment(e, origin, to, 55) && hit(e, 1.0)) {
        e.slowTimer = Math.max(e.slowTimer, 1.35);
        crossed = true;
      }
      if (crossed) hero.cds[0] = 0;
      break;
    }
    case 'tsdl_e': {
      AudioFX.play('ht_e');
      art(sk.kind, aim, origin, radius, 0.9);
      const flower = hero.orchard = {x:aim.x,y:aim.y,until:world.time+3.2};
      for(let i=0;i<4;i++) later(0.45+i*0.8,()=>{
        art('bloom',flower,origin,radius,0.77);
        area(flower,radius,e=>{
          if(hit(e,i===0?1.54:0.52,{freeze:i===0?0.8:0})) mark(e,'petals',i===0?2:1);
        });
      });
      break;
    }
    case 'tsdl_r':
      AudioFX.play('ht_r');
      art(sk.kind, origin, aim, radius, 0.84);
      shield(245, 3.1);
      hero.speedBoostTimer=2.2;
      // The seal count determines how many shards fly back after the harvest.
      later(0.32, () => {
        let total = 0;
        area(origin, radius, e => {
          const n = stacks(e, 'petals');
          if (!hit(e, 2.14 + n * 0.72, {freeze: 0.32 * n, noCrit: true})) return;
          art('harvest', e, origin, 24, 0.48);
          for(let i=0;i<n;i++)later(0.35+i*0.22,()=>{
            if (e.dead || distance(hero,e)>520 || (e.stealthTimer && e.stealthTimer > 0 && distance(hero, e) > 120)) return;
            const start=offset(hero,world.time*4,84);
            const to={x:e.x,y:e.y};
            art('tsdl_q',start,to,22,0.36);
            flight(start,[to],24,t=>hit(t,0.87,{noCrit:true,volleyId}));
          });
          total += n;
          e.petals = undefined;
        });
        hero.hp = Math.min(hero.maxHp, hero.hp + Math.min(6, total) * (hero.isPvp ? 30 : 40));
      });
      break;
    /* ================= LÝ THU THỦY — REWORKED PRO MAX TIÊU DAO ASSASSIN KIT ================= */
    case 'ltt_q': {
      // Bạch Hồng Chưởng • Khúc Chiết Nguyệt Luân: twin curving palm-crescents + full-power Mirror crossfire + healing/shielding return boomerang!
      AudioFX.play('sword');
      const struckMain = new Set<Unit>();
      const triggerShatter = (e: Unit) => {
        shield(isPvp ? 65 : 100, 1.8);
        spawnEffect(world, { kind: 'shockwave', x: e.x, y: e.y, r0: 12, r1: 96, color: '#75ffe1', width: 10, dur: 0.28 });
        spawnParticles(world, e.x, e.y, 18, { color: ['#ffffff', '#75ffe1', '#ffd777'], speedMin: 70, speedMax: 230, shape: 'spark' });
        spawnFloater(world, e.x, e.y - 34, '✦ VÔ TƯỚNG PHÁ KÍNH!', '#9effed', 15, true);
        hit(e, isPvp ? 0.29 : 0.68, { noCrit: true, color: '#9effed' });
      };

      // Twin curving Bạch Hồng palm arcs bending left & right to converge at `end`!
      const curvePaths = [-0.22, 0, 0.22].map((da) => offset(origin, aim.angle + da, sk.range * (da === 0 ? 1 : 0.94)));
      art(sk.kind, origin, end, 44, 0.36);
      art('mirror_cut', origin, end, 38, 0.34);
      spawnParticles(world, origin.x + Math.cos(aim.angle) * 26, origin.y + Math.sin(aim.angle) * 26, 14, {
        color: ['#ffffff', '#75ffe1', '#5dedd7', '#ffd777'],
        speedMin: 60,
        speedMax: 200,
        shape: 'spark',
      });
      flight(origin, curvePaths, 44, (e) => {
        if (hit(e, isPvp ? 0.88 : 1.72)) {
          struckMain.add(e);
          e.slowTimer = Math.max(e.slowTimer, 1.25);
        }
      });
      hero.moonUntil = world.time + 0.85;

      // Mirror fires an independent full-power Bạch Hồng crescent toward `aim` (no shared volleyId nerf!)
      if (echo) {
        const echoAngle = Math.atan2(aim.y - echo.y, aim.x - echo.x);
        const echoEnd = offset(echo, echoAngle, sk.range);
        art(sk.kind, echo, echoEnd, 44, 0.38);
        spawnEffect(world, { kind: 'shockwave', x: echo.x, y: echo.y, r0: 10, r1: 68, color: '#75ffe1', width: 7, dur: 0.22 });
        flight(echo, [echoEnd], 44, (e) => {
          if (hit(e, isPvp ? 0.56 : 1.32, { color: '#9effed' }) && struckMain.has(e)) {
            triggerShatter(e);
          }
        });
      }

      // Return Bạch Hồng Nguyệt Luân curves back to Lý Thu Thủy's current position — shields, heals & refunds W!
      later(0.32, () => {
        AudioFX.play('sword');
        const retTo = { x: hero.x, y: hero.y };
        art(sk.kind, end, retTo, 48, 0.36);
        flight(end, [retTo], 48, (e) => {
          if (hit(e, isPvp ? 0.82 : 1.62, { color: '#dafffa' })) {
            refund(1, isPvp ? 1.1 : 1.6);
            shield(isPvp ? 98 : 145, 2.0);
            const healAmt = Math.round(hero.maxHp * (isPvp ? 0.009 : 0.032));
            hero.hp = Math.min(hero.maxHp, hero.hp + healAmt);
            spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 12, r1: 82, color: '#75ffe1', width: 8, dur: 0.24 });
          }
        });
      });
      break;
    }
    case 'ltt_w': {
      // Lăng Ba Lưu Ảnh • Đạp Nguyệt Vô Ảnh: cleanses CC, dashes 345px slicing enemies along path + leaves 5s Mirror + Q-in-flight bonus crescent!
      AudioFX.play('dd_w');
      hero.mirror = { ...origin, until: world.time + 5.0 };
      hero.perfectDodgeTimer = 0.3;
      hero.speedBoostTimer = Math.max(hero.speedBoostTimer, 1.8);
      shield(isPvp ? 162 : 220, 2.5);
      const dashDest = aim.dist < 90 ? offset(origin, aim.angle, 240) : aim;
      const to = dash(dashDest, 0.15, 0.34);

      spawnEffect(world, { kind: 'afterimage', x: origin.x, y: origin.y, charId: hero.def.id, facing: hero.facing, scale: hero.scale, color: '#5dedd7', dur: 0.5 });
      art(sk.kind, origin, to, 46, 0.65);
      spawnEffect(world, { kind: 'slash_arc', x: (origin.x + to.x) * 0.5, y: (origin.y + to.y) * 0.5, angle: aim.angle, radius: 115, sweep: 1.8, width: 16, color: '#75ffe1', dur: 0.28 });
      spawnParticles(world, origin.x, origin.y, 18, { color: ['#ffffff', '#75ffe1', '#ffd777'], speedMin: 60, speedMax: 220, shape: 'spark' });

      // Lăng Ba Kiếm Mang slices every foe along the dash path so W is always deadly on its own!
      for (const e of foes) {
        if (!e.dead && onSegment(e, origin, to, 58) && hit(e, isPvp ? 0.75 : 1.56)) {
          e.slowTimer = Math.max(e.slowTimer, 1.35);
          spawnEffect(world, { kind: 'shockwave', x: e.x, y: e.y, r0: 10, r1: 72, color: '#75ffe1', width: 8, dur: 0.22 });
        }
      }

      // Q-in-flight combo bonus: Mirror fires an extra curving Bạch Hồng blade & refunds Q!
      if ((hero.moonUntil ?? 0) > world.time) {
        const bonusTarget = offset(origin, Math.atan2(aim.y - origin.y, aim.x - origin.x), 460);
        art('ltt_q', origin, bonusTarget, 42, 0.36);
        flight(origin, [bonusTarget], 42, (e) => hit(e, isPvp ? 0.66 : 1.42, { color: '#9effed' }));
        refund(0, isPvp ? 0.95 : 1.35);
        spawnFloater(world, origin.x, origin.y - 34, '✦ LĂNG BA SONG NGUYỆT!', '#9effed', 15, true);
      }
      break;
    }
    case 'ltt_e': {
      // Hàn Ngọc Đoản Kiếm • Băng Nguyệt Giao Thoa: wide 410px frost-jade fan (slows & chills solo!) + Mirror cross-fan STUN & SHATTER!
      AudioFX.play('sword');
      const struck = new Set<Unit>();
      const cut = (from: Vec2, angle: number, power: number, isEchoCut: boolean) => {
        art(sk.kind, from, offset(from, angle, sk.range), sk.range, 0.42);
        spawnEffect(world, { kind: 'slash_arc', x: from.x, y: from.y, angle, radius: sk.range * 0.72, sweep: 1.75, width: 18, color: isEchoCut ? '#ffd777' : '#75ffe1', dur: 0.3 });
        area(from, sk.range, (e) => {
          if ((e.x - from.x) * Math.cos(angle) + (e.y - from.y) * Math.sin(angle) < distance(from, e) * Math.cos(0.9)) return;
          const crossHit = struck.has(e);
          if (
            hit(e, power + (crossHit ? (isPvp ? 0.26 : 0.65) : 0), {
              stun: crossHit ? (isPvp ? 0.72 : 0.98) : 0,
              freeze: !crossHit ? (isPvp ? 0.22 : 0.48) : 0,
              color: crossHit ? '#ffe9a6' : '#75ffe1',
            })
          ) {
            e.slowTimer = Math.max(e.slowTimer, 1.6);
            if (crossHit) {
              refund(1, isPvp ? 0.95 : 1.5);
              shield(isPvp ? 75 : 115, 1.9);
              spawnEffect(world, { kind: 'seal_stamp', x: e.x, y: e.y - 22, text: '寒玉', color: '#9effed', dur: 0.65 });
              spawnEffect(world, { kind: 'shockwave', x: e.x, y: e.y, r0: 14, r1: 118, color: '#9effed', width: 14, dur: 0.32 });
              spawnParticles(world, e.x, e.y, 24, { color: ['#ffffff', '#75ffe1', '#96b3ff', '#ffd777'], speedMin: 80, speedMax: 270, shape: 'spark' });
              spawnFloater(world, e.x, e.y - 38, '❄ KÍNH PHÁ HÀN NGỌC! (CHOÁNG)', '#b5fff4', 16, true);
            }
            struck.add(e);
          }
        });
      };
      cut(origin, aim.angle, isPvp ? 1.15 : 2.1, false);
      if (echo) cut(echo, Math.atan2(aim.y - echo.y, aim.x - echo.x), isPvp ? 0.64 : 1.45, true);
      addScreenJuice(world, 0.22);
      break;
    }
    case 'ltt_r': {
      // [CHIÊU CUỐI PRO MAX] KÍNH HOA THỦY NGUYỆT • VÔ TƯỚNG CỬU KIẾM:
      // Untargetable Moon-Blink + 3 crisp Moon-Mirror cross slashes (NO volleyId self-nerf!) + Missing-HP Moon-Glass Shatter execution + W reset!
      AudioFX.play('mdp_r');
      const hadEcho = !!echo;
      hero.mirror = undefined;
      const ultInvuln = isPvp ? 0.44 : 0.62;
      hero.invulnTimer = Math.max(hero.invulnTimer, ultInvuln);
      hero.speedBoostTimer = Math.max(hero.speedBoostTimer, 2.0);
      shield(isPvp ? 178 : 265, 2.8);

      const destination = offset(aim, aim.angle, 88);
      const landed = dash(destination, 0.24, ultInvuln);
      spawnEffect(world, { kind: 'afterimage', x: origin.x, y: origin.y, charId: hero.def.id, facing: hero.facing, scale: hero.scale, color: '#75ffe1', dur: 0.65 });
      spawnEffect(world, { kind: 'shockwave', x: aim.x, y: aim.y, r0: 20, r1: radius * 1.12, color: '#75ffe1', width: 16, dur: 0.48 });
      spawnEffect(world, { kind: 'seal_stamp', x: aim.x, y: aim.y - 28, text: '水月', color: '#dafffa', dur: 1.05 });
      spawnFloater(world, hero.x, hero.y - 38, hadEcho ? '🌙 SONG ẢNH KÍNH HOA THỦY NGUYỆT!' : '🌙 KÍNH HOA THỦY NGUYỆT!', '#a6fff2', 18, true);
      triggerGpuShockwave(world, aim.x, aim.y, { dur: 0.65, amplitude: 22, wavelength: 135, speed: 600 });
      addScreenJuice(world, 0.42, 0.035, '#5dedd7', 0.18);

      if (hadEcho && echo) {
        refund(1, isPvp ? 2.4 : 3.6);
        art('mirror_cut', origin, landed, 52, 0.56);
        art('mirror_cut', echo, aim, 52, 0.56);
        spawnEffect(world, { kind: 'constellation_slash', x1: echo.x, y1: echo.y - 18, x2: aim.x, y2: aim.y - 18, color: '#ffd777', width: 18, dur: 0.44 });
      } else {
        // If cast without an existing Mirror, summon a fresh Lưu Ảnh at takeoff so passive & follow-up combos stay active!
        hero.mirror = { ...origin, until: world.time + 4.5 };
        art('mirror_cut', origin, landed, 48, 0.5);
      }

      // 3 Rapid Moonlit Mirror Cross-Slashes (independent damage — no self-crippling volleyId!)
      for (let i = 0; i < 3; i++) later(i * 0.14, () => {
        AudioFX.play('sword');
        const a = aim.angle + i * Math.PI / 3;
        const start = offset(aim, a, -radius), finish = offset(aim, a, radius);
        art(sk.kind, start, finish, 66, 0.4);
        spawnEffect(world, { kind: 'constellation_slash', x1: start.x, y1: start.y - 18, x2: finish.x, y2: finish.y - 18, color: i === 1 ? '#ffd777' : '#75ffe1', width: 16, dur: 0.34 });
        for (const e of foes) {
          if (!e.dead && onSegment(e, start, finish, 66) && hit(e, isPvp ? 0.54 : 1.2, { noCrit: true, color: '#9effed' })) {
            e.slowTimer = Math.max(e.slowTimer, 1.05);
            if (!e.unstoppableTimer && !e.dead && e.invulnTimer <= 0) {
              const d = distance(e, aim);
              if (d > 24) {
                const pa = Math.atan2(aim.y - e.y, aim.x - e.x);
                const pull = Math.min(22, d * 0.2);
                e.x = clamp(e.x + Math.cos(pa) * pull, 95, world.arena.w - 95);
                e.y = clamp(e.y + Math.sin(pa) * pull, 95, world.arena.h - 95);
              }
            }
          }
        }
      });

      // Final Shatter (0.46s): Thủy Nguyệt Bạo Kính — AoE Missing-HP Execute + Stun + Self-Heal!
      later(0.46, () => {
        AudioFX.play('crit');
        addScreenJuice(world, 0.55, 0.05, '#75ffe1', 0.24);
        triggerGpuShockwave(world, aim.x, aim.y, { dur: 0.65, amplitude: 24, wavelength: 145, speed: 660 });
        spawnEffect(world, { kind: 'shockwave', x: aim.x, y: aim.y, r0: 18, r1: radius * 1.18, color: '#75ffe1', width: 22, fill: true, dur: 0.44 });
        spawnParticles(world, aim.x, aim.y, 46, { color: ['#ffffff', '#75ffe1', '#96b3ff', '#ffd777'], speedMin: 100, speedMax: 360, shape: 'spark' });
        if (hadEcho && echo) {
          art(sk.kind, echo, aim, 76, 0.44);
        }
        let struckAny = false;
        area(aim, radius, (e) => {
          const missingHp = Math.max(0, e.maxHp - e.hp);
          const execBonus = Math.min(isPvp ? 148 : 950, Math.round(missingHp * (isPvp ? 0.065 : 0.14)));
          const echoMult = hadEcho ? (isPvp ? 0.39 : 1.05) : 0;
          const totalRaw = ((isPvp ? 0.95 : 2.05) + echoMult) * hero.atk + execBonus;
          if (
            dealDamage(world, save, cb, hero, e, totalRaw, {
              noCrit: true,
              stun: isPvp ? 0.4 : 0.68,
              sparkColor: '#ffd777',
              color: '#ffe9a6',
            }) > 0
          ) {
            struckAny = true;
          }
        });
        if (struckAny) {
          const healAmt = Math.round(hero.maxHp * (isPvp ? 0.018 : 0.06));
          hero.hp = Math.min(hero.maxHp, hero.hp + healAmt);
          spawnFloater(world, hero.x, hero.y - 34, `✦ THỦY NGUYỆT BẠO KÍNH (+${healAmt} HP)!`, '#b5fff4', 17, true);
        }
      });
      break;
    }
  }
}
