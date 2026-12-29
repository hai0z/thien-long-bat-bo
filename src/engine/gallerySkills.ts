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
  const rift = hero.spatialRift && hero.spatialRift.until > world.time ? hero.spatialRift : null;
  const grove = hero.orchard && hero.orchard.until > world.time ? hero.orchard : null;
  const refund = (idx: number, amount: number) => { hero.cds[idx] = Math.max(0, hero.cds[idx] - amount); };
  const gainVotuong = (n = 1) => {
    hero.votuongStacks = Math.min(3, (hero.votuongStacks || 0) + n);
  };
  const erectPrismWall = (center: Vec2, facingAngle: number, duration = 4.6) => {
    const wallAngle = facingAngle + Math.PI / 2;
    const halfLen = 110;
    const cx = clamp(center.x, 125, world.arena.w - 125);
    const cy = clamp(center.y, 125, world.arena.h - 125);
    const wall = {
      x: cx,
      y: cy,
      ax: cx - Math.cos(wallAngle) * halfLen,
      ay: cy - Math.sin(wallAngle) * halfLen,
      bx: cx + Math.cos(wallAngle) * halfLen,
      by: cy + Math.sin(wallAngle) * halfLen,
      angle: wallAngle,
      halfLen,
      until: world.time + duration,
      blockCd: 0,
    };
    hero.prismWall = wall;
    spawnEffect(world, { kind: 'shockwave', x: cx, y: cy, r0: 14, r1: 115, color: '#75ffe1', width: 10, dur: 0.3 });
    spawnParticles(world, cx, cy, 20, { color: ['#ffffff', '#75ffe1', '#96d8ff', '#ffd777'], speedMin: 55, speedMax: 205, shape: 'spark' });
    return wall;
  };
  const radius = sk.radius ?? sk.range;
  const isPvp = hero.isPvp;
  switch (sk.kind) {
    /* ================= MỘ DUNG BÁC — ZERO-CLONE SPATIAL-SWAP & TÀNG KINH CÁC GRANDMASTER ================= */
    case 'mdb_q': {
      // Tham Hợp Chỉ • Lăng Không Thập Tự: piercing 600px beam that ricochets to 2 nearby foes OR cuts a 90° Cross-Star slash through marked targets; 3 Yến Ấn detonates THAM HỢP BẠO TINH!
      AudioFX.play('mdp_q');
      art(sk.kind, origin, end, 34, 0.38);
      spawnEffect(world, { kind: 'shockwave', x: origin.x, y: origin.y, r0: 10, r1: 78, color: '#d2a6ff', width: 8, dur: 0.24 });
      spawnParticles(world, origin.x + Math.cos(aim.angle) * 28, origin.y + Math.sin(aim.angle) * 28, 14, {
        color: ['#ffffff', '#e6ceff', '#bd8aff', '#ffdfa4'],
        speedMin: 60,
        speedMax: 210,
        shape: 'spark',
      });

      const detonated = new Set<Unit>();
      const procStarDetonate = (e: Unit) => {
        if (detonated.has(e) || stacks(e, 'swallow') < 3) return;
        detonated.add(e);
        shield(isPvp ? 88 : 160, 2.0);
        refund(1, isPvp ? 0.65 : 1.1);
        const healAmt = Math.round(hero.maxHp * (isPvp ? 0.01 : 0.034));
        hero.hp = Math.min(hero.maxHp, hero.hp + healAmt);
        art('thread', e, hero, 22, 0.42);
        spawnEffect(world, { kind: 'shockwave', x: e.x, y: e.y, r0: 14, r1: 115, color: '#ffdfa4', width: 12, dur: 0.32 });
        spawnParticles(world, e.x, e.y, 22, { color: ['#ffffff', '#ffdfa4', '#bd8aff'], speedMin: 70, speedMax: 245, shape: 'spark' });
        spawnFloater(world, e.x, e.y - 38, `✦ THAM HỢP BẠO TINH! (+${healAmt} HP)`, '#ffe49e', 16, true);
        area(e, 112, (t) => {
          hit(t, isPvp ? 0.36 : 0.9, { noCrit: true, color: '#ffe49e', sparkColor: '#ffdfa4' });
        });
      };

      const ricocheted = new Set<Unit>();
      for (const e of foes) {
        if (e.dead || !onSegment(e, origin, end, 34)) continue;
        const prev = stacks(e, 'swallow');
        if (!hit(e, isPvp ? 1.14 : 2.12)) continue;
        mark(e, 'swallow');

        // Look for up to 2 nearby enemies to ricochet Tham Hợp Chỉ!
        const nearby = foes
          .filter((t) => !t.dead && t !== e && !ricocheted.has(t) && distance(e, t) <= 380 && !(t.stealthTimer && t.stealthTimer > 0 && distance(e, t) > 120))
          .sort((a, b) => distance(e, a) - distance(e, b))
          .slice(0, 2);

        if (nearby.length > 0) {
          for (const t of nearby) {
            ricocheted.add(t);
            art('thread', e, t, 26, 0.36);
            spawnEffect(world, { kind: 'constellation_slash', x1: e.x, y1: e.y - 16, x2: t.x, y2: t.y - 16, color: '#e6ceff', width: 11, dur: 0.3 });
            if (hit(t, isPvp ? 0.62 : 1.38, { color: '#e6ceff' })) {
              mark(t, 'swallow');
              if (stacks(t, 'swallow') >= 3) procStarDetonate(t);
            }
          }
        } else if (prev >= 1 && !e.dead) {
          // Single-target / Boss Cross-Star Counter Slash: perpendicular 90° astral cross-cut!
          const perpA = aim.angle + Math.PI / 2;
          const p1 = offset(e, perpA, -145);
          const p2 = offset(e, perpA, 145);
          art('cross_star', p1, p2, 34, 0.4);
          spawnEffect(world, { kind: 'constellation_slash', x1: p1.x, y1: p1.y - 16, x2: p2.x, y2: p2.y - 16, color: '#ffdfa4', width: 15, dur: 0.34 });
          spawnFloater(world, e.x, e.y - 54, '✦ THẬP TỰ PHẢN CHẤN!', '#ffe49e', 15, true);
          if (hit(e, isPvp ? 0.56 : 1.28, { color: '#ffe49e' })) {
            mark(e, 'swallow');
          }
        }

        if (stacks(e, 'swallow') >= 3) procStarDetonate(e);
      }
      addScreenJuice(world, 0.16);
      break;
    }
    case 'mdb_w': {
      // Di Hình Hoán Vị • Càn Khôn Đảo Ngược: cleanses CC, blinks 310px, opens Khe Nứt Không Gian (NO clone!), and SPATIALLY SWAPS nearest foe straight to origin!
      AudioFX.play('mdp_w');
      hero.spatialRift = { ...origin, until: world.time + 4.4 };
      shield(isPvp ? 152 : 230, 2.5);
      hero.perfectDodgeTimer = 0.32;
      hero.speedBoostTimer = Math.max(hero.speedBoostTimer, 1.7);
      const dashTarget = aim.dist < 110 ? offset(origin, aim.angle, sk.range) : aim;
      const landed = dash(dashTarget, 0.08, 0.36);
      refund(0, isPvp ? 0.95 : 1.4);

      art('spatial_rift', origin, landed, 76, 4.4);
      art(sk.kind, origin, landed, radius, 0.65);
      spawnEffect(world, { kind: 'shockwave', x: origin.x, y: origin.y, r0: 14, r1: 112, color: '#bd8aff', width: 11, dur: 0.32 });
      spawnEffect(world, { kind: 'shockwave', x: landed.x, y: landed.y, r0: 10, r1: 86, color: '#ffdfa4', width: 9, dur: 0.28 });
      spawnParticles(world, origin.x, origin.y, 20, { color: ['#ffffff', '#bd8aff', '#ffdfa4'], speedMin: 65, speedMax: 230, shape: 'spark' });
      spawnParticles(world, landed.x, landed.y, 16, { color: ['#ffffff', '#e6ceff', '#ffdfa4'], speedMin: 55, speedMax: 210, shape: 'spark' });

      // Find nearest enemy within 225px of takeoff or 115px of blink line for SPATIAL INVERSION!
      let swapTarget: Unit | null = null;
      let bestScore = Infinity;
      for (const e of foes) {
        if (e.dead || (e.stealthTimer && e.stealthTimer > 0 && distance(origin, e) > 120)) continue;
        const dOrig = distance(origin, e);
        const dSeg = pointToSegDist(e.x, e.y, origin.x, origin.y, landed.x, landed.y);
        if (dOrig <= 225 + e.radius || dSeg <= 115 + e.radius) {
          const score = Math.min(dOrig, dSeg * 1.15);
          if (score < bestScore) { bestScore = score; swapTarget = e; }
        }
      }

      const swappedSet = new Set<Unit>();
      if (swapTarget) {
        swappedSet.add(swapTarget);
        const targetPrev = { x: swapTarget.x, y: swapTarget.y };
        art('thread', targetPrev, origin, 36, 0.46);
        spawnEffect(world, { kind: 'constellation_slash', x1: targetPrev.x, y1: targetPrev.y - 18, x2: origin.x, y2: origin.y - 18, color: '#ffdfa4', width: 14, dur: 0.38 });
        if (hit(swapTarget, isPvp ? 0.94 : 1.88)) {
          mark(swapTarget, 'swallow');
          swapTarget.slowTimer = Math.max(swapTarget.slowTimer, 1.65);
          if (!swapTarget.dead && swapTarget.invulnTimer <= 0 && !(swapTarget.unstoppableTimer && swapTarget.unstoppableTimer > 0)) {
            swapTarget.pullStartX = swapTarget.x;
            swapTarget.pullStartY = swapTarget.y;
            swapTarget.pullEndX = clamp(origin.x, 95, world.arena.w - 95);
            swapTarget.pullEndY = clamp(origin.y, 95, world.arena.h - 95);
            swapTarget.pullT = 0.001;
            swapTarget.pullDur = 0.13;
            spawnFloater(world, swapTarget.x, swapTarget.y - 38, '🌀 DI HÌNH HOÁN VỊ!', '#ffe49e', 16, true);
          }
        }
      }

      // Spatial Rift distortion wave at origin hits any other foes near the rift!
      later(0.14, () => {
        AudioFX.play('mdp_q');
        spawnEffect(world, { kind: 'shockwave', x: origin.x, y: origin.y, r0: 16, r1: radius, color: '#d2a6ff', width: 12, dur: 0.34 });
        spawnParticles(world, origin.x, origin.y, 20, { color: ['#ffffff', '#e6ceff', '#bd8aff', '#ffdfa4'], speedMin: 70, speedMax: 250, shape: 'spark' });
        area(origin, radius, (e) => {
          if (swappedSet.has(e)) return;
          if (hit(e, isPvp ? 0.78 : 1.56)) {
            mark(e, 'swallow');
            e.slowTimer = Math.max(e.slowTimer, 1.45);
          }
        });
      });
      break;
    }
    case 'mdb_e': {
      // Tàng Kinh Các • Đại Lực Kim Cang & Phong Huyệt: Stage 1 Ma Ha Cầm Nã pull + damage; Stage 2 Phong Huyệt stun + +45% Shield-Breaker + Spatial Rift collapse!
      AudioFX.play('bell');
      art(sk.kind, aim, origin, radius, 0.68);
      spawnEffect(world, { kind: 'shockwave', x: aim.x, y: aim.y, r0: radius, r1: 22, color: '#bd8aff', width: 10, dur: 0.24 });

      // Stage 1 (0.0s): Đại Lực Kim Cang Trảo pulls enemies inward & deals opening claw damage!
      area(aim, radius, (e) => {
        if (!e.dead && e.invulnTimer <= 0) {
          hit(e, isPvp ? 0.34 : 0.76, { noCrit: true, color: '#e6ceff' });
          e.slowTimer = Math.max(e.slowTimer, 1.35);
          if (!e.unstoppableTimer && !e.dead) {
            const d = distance(e, aim);
            if (d > 26) {
              const pa = Math.atan2(aim.y - e.y, aim.x - e.x);
              const pull = Math.min(isPvp ? 46 : 58, d * 0.42);
              e.x = clamp(e.x + Math.cos(pa) * pull, 95, world.arena.w - 95);
              e.y = clamp(e.y + Math.sin(pa) * pull, 95, world.arena.h - 95);
            }
          }
        }
      });

      // Stage 2 (0.24s): Phong Huyệt Stun + +45% Shield-Breaker + Spatial Rift Collapse Resonance!
      later(0.24, () => {
        AudioFX.play('crit');
        spawnEffect(world, { kind: 'seal_stamp', x: aim.x, y: aim.y - 20, text: '封', color: '#ffe49e', dur: 0.74 });
        spawnEffect(world, { kind: 'shockwave', x: aim.x, y: aim.y, r0: 14, r1: radius * 1.06, color: '#ffdfa4', width: 14, dur: 0.34 });
        spawnParticles(world, aim.x, aim.y, 26, { color: ['#ffffff', '#ffdfa4', '#bd8aff'], speedMin: 80, speedMax: 270, shape: 'spark' });
        addScreenJuice(world, 0.28);
        area(aim, radius, (e) => {
          const hadShield = e.shield > 0;
          const swallowBonus = stacks(e, 'swallow') > 0 ? (isPvp ? 0.2 : 0.5) : 0;
          const baseMult = (isPvp ? 1.02 : 2.02) + swallowBonus;
          const totalMult = hadShield ? baseMult * 1.45 : baseMult;
          if (hit(e, totalMult, { stun: isPvp ? 0.78 : 1.05, color: hadShield ? '#fff0a6' : undefined })) {
            mark(e, 'swallow');
            if (hadShield) {
              spawnFloater(world, e.x, e.y - 46, '✦ KIM CANG PHÁ KHIÊN (+45%)!', '#fff0a6', 16, true);
            }
          }
        });

        // Collapse active Spatial Rift if overlapping [E] for CÀN KHÔN ĐẠI CHẤN bonus AoE burst!
        const liveRift = hero.spatialRift && hero.spatialRift.until > world.time ? hero.spatialRift : null;
        if (liveRift && distance(liveRift, aim) <= radius + 115) {
          const rPos = { x: liveRift.x, y: liveRift.y };
          hero.spatialRift = undefined;
          art('cross_star', rPos, aim, 44, 0.45);
          spawnEffect(world, { kind: 'shockwave', x: rPos.x, y: rPos.y, r0: 16, r1: radius * 1.25, color: '#ffe49e', width: 16, fill: true, dur: 0.38 });
          spawnParticles(world, rPos.x, rPos.y, 30, { color: ['#ffffff', '#ffe49e', '#bd8aff'], speedMin: 85, speedMax: 300, shape: 'spark' });
          spawnFloater(world, rPos.x, rPos.y - 36, '✦ CÀN KHÔN ĐẠI CHẤN!', '#ffe49e', 17, true);
          const hitRift = new Set<Unit>();
          const burstRift = (e: Unit) => {
            if (hitRift.has(e)) return;
            hitRift.add(e);
            hit(e, isPvp ? 0.54 : 1.32, { noCrit: true, color: '#ffe49e', sparkColor: '#ffdfa4' });
          };
          area(rPos, radius + 24, burstRift);
          area(aim, radius, burstRift);
        }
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

      // Wave 1 (0.58s): Grand Cosmic Detonation — consumes Yến Ấn + Spatial Rift Resonance + unleashes stored Đẩu Chuyển force!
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
        if (rift && rift.until > world.time) {
          hero.spatialRift = undefined;
          art('cross_star', rift, aim, 42, 0.46);
          spawnEffect(world, { kind: 'constellation_slash', x1: rift.x, y1: rift.y - 20, x2: aim.x, y2: aim.y - 20, color: '#ffe49e', width: 18, dur: 0.4 });
          for (const e of foes) {
            if (!e.dead && onSegment(e, rift, aim, 44)) {
              hit(e, isPvp ? 0.42 : 1.12, { noCrit: true, color: '#ffe49e' });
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
    /* ================= LÝ THU THỦY — ZERO-CLONE BẠCH HỒNG CURVING & CRYSTAL PRISM WALL KIT ================= */
    case 'ltt_q': {
      // Bạch Hồng Chưởng • Khúc Chiết Loan Cung: 2 REAL curving jade_crescent projectiles curving outward & crossing at aim, then boomeranging back; passing through Prism Wall REFRACTS & DUPLICATES them!
      AudioFX.play('sword');
      gainVotuong(1);
      art(sk.kind, origin, end, 44, 0.34);
      spawnParticles(world, origin.x + Math.cos(aim.angle) * 26, origin.y + Math.sin(aim.angle) * 26, 16, {
        color: ['#ffffff', '#75ffe1', '#5dedd7', '#ffd777'],
        speedMin: 60,
        speedMax: 210,
        shape: 'spark',
      });

      const baseSpd = 1020;
      const bladeDmg = Math.round(hero.atk * (isPvp ? 0.64 : 1.38));
      for (const side of [-1, 1] as const) {
        const launchA = aim.angle + side * 0.38;
        world.projectiles.push({
          kind: 'jade_crescent',
          team: hero.team,
          owner: hero,
          volleyId,
          hanzi: volleyId,
          x: origin.x + Math.cos(launchA) * 26,
          y: origin.y + Math.sin(launchA) * 26,
          vx: Math.cos(launchA) * baseSpd,
          vy: Math.sin(launchA) * baseSpd,
          radius: 28,
          dmg: bladeDmg,
          color: side === -1 ? '#75ffe1' : '#96e8ff',
          len: 54,
          width: 14,
          life: 0.98,
          t: 0,
          pierce: true,
          boomerang: true,
          returnDelay: 0.42,
          curveSign: -side,
          curveRate: 1.85,
          slowDur: 1.25,
          hitSet: new Set(),
          trail: [],
        });
      }
      hero.moonUntil = world.time + 0.9;
      break;
    }
    case 'ltt_w': {
      // Tiểu Vô Tướng • Lưu Ly Băng Kính: cleanses CC, dashes 335px slicing enemies along path, and erects a 220px Translucent Jade Crystal Prism Wall (NO character clone!)
      AudioFX.play('dd_w');
      gainVotuong(1);
      hero.perfectDodgeTimer = 0.3;
      hero.speedBoostTimer = Math.max(hero.speedBoostTimer, 1.8);
      shield(isPvp ? 158 : 225, 2.5);
      const dashDest = aim.dist < 90 ? offset(origin, aim.angle, 240) : aim;
      const to = dash(dashDest, 0.15, 0.34);

      art(sk.kind, origin, to, 46, 0.62);
      spawnEffect(world, { kind: 'slash_arc', x: (origin.x + to.x) * 0.5, y: (origin.y + to.y) * 0.5, angle: aim.angle, radius: 115, sweep: 1.8, width: 16, color: '#75ffe1', dur: 0.28 });
      spawnParticles(world, origin.x, origin.y, 18, { color: ['#ffffff', '#75ffe1', '#ffd777'], speedMin: 60, speedMax: 220, shape: 'spark' });

      // Lăng Ba Kiếm Mang slices every foe along the dash path
      for (const e of foes) {
        if (!e.dead && onSegment(e, origin, to, 58) && hit(e, isPvp ? 0.72 : 1.54)) {
          e.slowTimer = Math.max(e.slowTimer, 1.35);
          spawnEffect(world, { kind: 'shockwave', x: e.x, y: e.y, r0: 10, r1: 72, color: '#75ffe1', width: 8, dur: 0.22 });
        }
      }

      // Place the Crystal Prism Wall smartly between landing position and nearest visible enemy (or midpoint of dash)
      let nearFoe: Unit | null = null;
      let bestD = 660;
      for (const e of foes) {
        if (e.dead || (e.stealthTimer && e.stealthTimer > 0 && distance(to, e) > 120)) continue;
        const d = distance(to, e);
        if (d < bestD) { bestD = d; nearFoe = e; }
      }
      const wallFacing = nearFoe ? Math.atan2(nearFoe.y - to.y, nearFoe.x - to.x) : aim.angle;
      const wallCenter = nearFoe
        ? offset(to, wallFacing, clamp(bestD * 0.46, 76, 145))
        : { x: (origin.x + to.x) * 0.5, y: (origin.y + to.y) * 0.5 };
      const wall = erectPrismWall(wallCenter, wallFacing, 4.6);
      spawnFloater(world, wall.x, wall.y - 34, '💎 LƯU LY BĂNG KÍNH!', '#9effed', 15, true);

      // Immediately chill & damage enemies caught right on the emerging Crystal Prism Wall
      for (const e of foes) {
        if (e.dead) continue;
        if (pointToSegDist(e.x, e.y, wall.ax, wall.ay, wall.bx, wall.by) <= 40 + e.radius) {
          if (hit(e, isPvp ? 0.44 : 0.96, { freeze: isPvp ? 0.26 : 0.44, color: '#9effed' })) {
            e.slowTimer = Math.max(e.slowTimer, 1.4);
          }
        }
      }
      break;
    }
    case 'ltt_e': {
      // Bạch Lụa Phi Tiên • Đoạt Mệnh Phá Kính: sweeps twin silk ribbons chilling & pulling foes toward Prism Wall; intersecting Prism Wall SHATTERS it into a 480px crystal fan STUN!
      AudioFX.play('sword');
      gainVotuong(1);
      art('silk_whip', origin, end, sk.range, 0.44);
      spawnEffect(world, { kind: 'slash_arc', x: origin.x, y: origin.y, angle: aim.angle, radius: sk.range * 0.72, sweep: 1.78, width: 18, color: '#75ffe1', dur: 0.3 });

      const liveWall = hero.prismWall && hero.prismWall.until > world.time ? hero.prismWall : null;
      const pullAnchor = liveWall ? { x: liveWall.x, y: liveWall.y } : origin;

      // Stage 1: Twin Silk Ribbon Sweep — chills & pulls foes toward the Prism Wall (or caster)
      area(origin, sk.range, (e) => {
        const d = distance(origin, e);
        if (d > 48 && (e.x - origin.x) * Math.cos(aim.angle) + (e.y - origin.y) * Math.sin(aim.angle) < d * Math.cos(0.94)) return;
        if (
          hit(e, isPvp ? 1.02 : 1.98, {
            freeze: isPvp ? 0.24 : 0.42,
            color: '#75ffe1',
          })
        ) {
          e.slowTimer = Math.max(e.slowTimer, 1.55);
          if (!e.dead && e.invulnTimer <= 0 && !(e.unstoppableTimer && e.unstoppableTimer > 0)) {
            const distToAnchor = distance(e, pullAnchor);
            if (distToAnchor > 34) {
              const pa = Math.atan2(pullAnchor.y - e.y, pullAnchor.x - e.x);
              const pullDist = Math.min(isPvp ? 68 : 95, distToAnchor * 0.58);
              e.pullStartX = e.x;
              e.pullStartY = e.y;
              e.pullEndX = clamp(e.x + Math.cos(pa) * pullDist, 95, world.arena.w - 95);
              e.pullEndY = clamp(e.y + Math.sin(pa) * pullDist, 95, world.arena.h - 95);
              e.pullT = 0.001;
              e.pullDur = 0.14;
            }
          }
        }
      });

      // Stage 2: Check if Silk Ribbon Cone intersects active Prism Wall -> SHATTER IT into a 480px crystal shard storm!
      if (liveWall) {
        const wallPts: Vec2[] = [
          { x: liveWall.x, y: liveWall.y },
          { x: liveWall.ax, y: liveWall.ay },
          { x: liveWall.bx, y: liveWall.by },
        ];
        const distWallSeg = pointToSegDist(origin.x, origin.y, liveWall.ax, liveWall.ay, liveWall.bx, liveWall.by);
        const wallInCone =
          distWallSeg <= 135 ||
          wallPts.some((pt) => {
            const d = distance(origin, pt);
            if (d > sk.range + 55) return false;
            const dot = (pt.x - origin.x) * Math.cos(aim.angle) + (pt.y - origin.y) * Math.sin(aim.angle);
            return dot >= d * Math.cos(1.08);
          });

        if (wallInCone) {
          const wPos = { x: liveWall.x, y: liveWall.y };
          hero.prismWall = undefined;
          const shatterAngle = aim.angle;
          const shatterRange = 480;
          AudioFX.play('crit');
          shield(isPvp ? 85 : 135, 2.0);
          refund(1, isPvp ? 1.2 : 1.65);
          art('prism_shatter', wPos, offset(wPos, shatterAngle, shatterRange), shatterRange, 0.5);
          spawnEffect(world, { kind: 'seal_stamp', x: wPos.x, y: wPos.y - 24, text: '碎鏡', color: '#9effed', dur: 0.72 });
          spawnEffect(world, { kind: 'shockwave', x: wPos.x, y: wPos.y, r0: 16, r1: 185, color: '#9effed', width: 15, fill: true, dur: 0.36 });
          spawnParticles(world, wPos.x, wPos.y, 32, { color: ['#ffffff', '#75ffe1', '#96c8ff', '#ffd777'], speedMin: 95, speedMax: 320, shape: 'spark' });
          spawnFloater(world, wPos.x, wPos.y - 40, '✦ KÍNH TOÁI BĂNG BẠO! (CHOÁNG)', '#ffe9a6', 17, true);
          addScreenJuice(world, 0.34, 0.03, '#75ffe1', 0.14);

          area(wPos, shatterRange, (e) => {
            const d = distance(wPos, e);
            const inFan =
              d <= 150 ||
              (e.x - wPos.x) * Math.cos(shatterAngle) + (e.y - wPos.y) * Math.sin(shatterAngle) >= d * Math.cos(1.15);
            if (!inFan) return;
            hit(e, isPvp ? 0.72 : 1.65, {
              stun: isPvp ? 0.78 : 1.0,
              color: '#ffe9a6',
              sparkColor: '#75ffe1',
            });
          });
        }
      }
      addScreenJuice(world, 0.22);
      break;
    }
    case 'ltt_r': {
      // [CHIÊU CUỐI PRO MAX] KÍNH HOA THỦY NGUYỆT • LỤC GIÁC LĂNG KÍNH TRẬN:
      // 0.62s invuln + shield + +2 Vô Tướng stacks, summons a 6-Mirror Hexagonal Prism Cage around target zone,
      // bounces a Bạch Hồng laser zig-zag 6 times between all 6 mirrors drawing a 6-pointed star, then shatters all 6 mirrors inward with Missing-HP Execute + spawns a fresh Prism Wall!
      AudioFX.play('mdp_r');
      gainVotuong(2);
      const ultInvuln = isPvp ? 0.44 : 0.62;
      hero.invulnTimer = Math.max(hero.invulnTimer, ultInvuln);
      hero.speedBoostTimer = Math.max(hero.speedBoostTimer, 2.0);
      shield(isPvp ? 175 : 270, 2.9);

      const destination = offset(aim, aim.angle, 92);
      const landed = dash(destination, 0.22, ultInvuln);
      art('prism_cage', aim, origin, radius, 0.92);
      art('mirror_cut', origin, landed, 46, 0.46);
      spawnEffect(world, { kind: 'shockwave', x: aim.x, y: aim.y, r0: 22, r1: radius * 1.15, color: '#75ffe1', width: 16, dur: 0.48 });
      spawnEffect(world, { kind: 'seal_stamp', x: aim.x, y: aim.y - 28, text: '水月', color: '#dafffa', dur: 1.1 });
      spawnFloater(world, hero.x, hero.y - 38, '💎 LỤC GIÁC LĂNG KÍNH TRẬN!', '#a6fff2', 18, true);
      triggerGpuShockwave(world, aim.x, aim.y, { dur: 0.68, amplitude: 22, wavelength: 140, speed: 610 });
      addScreenJuice(world, 0.42, 0.035, '#5dedd7', 0.18);

      const verts = Array.from({ length: 6 }, (_, k) => offset(aim, aim.angle + (k * Math.PI) / 3, radius));
      const bounceOrder = [0, 3, 1, 4, 2, 5, 0];

      // 6 Zig-Zag Bạch Hồng Laser Bounces between all 6 Hexagonal Mirrors!
      for (let i = 0; i < 6; i++) {
        later(0.08 + i * 0.068, () => {
          if (i % 2 === 0) AudioFX.play('sword');
          const pA = verts[bounceOrder[i]];
          const pB = verts[bounceOrder[i + 1]];
          art('mirror_cut', pA, pB, 46, 0.34);
          spawnEffect(world, {
            kind: 'constellation_slash',
            x1: pA.x,
            y1: pA.y - 16,
            x2: pB.x,
            y2: pB.y - 16,
            color: i % 2 === 0 ? '#75ffe1' : '#ffd777',
            width: 14,
            dur: 0.3,
          });
          spawnParticles(world, pB.x, pB.y, 7, { color: ['#ffffff', '#75ffe1', '#ffd777'], speedMin: 40, speedMax: 160, shape: 'spark' });
          for (const e of foes) {
            if (!e.dead && onSegment(e, pA, pB, 58) && hit(e, isPvp ? 0.25 : 0.64, { silent: i % 2 === 1, noCrit: true, volleyId, color: '#9effed' })) {
              e.slowTimer = Math.max(e.slowTimer, 1.05);
              if (!e.unstoppableTimer && !e.dead && e.invulnTimer <= 0) {
                const d = distance(e, aim);
                if (d > 24) {
                  const pa = Math.atan2(aim.y - e.y, aim.x - e.x);
                  const pull = Math.min(20, d * 0.18);
                  e.x = clamp(e.x + Math.cos(pa) * pull, 95, world.arena.w - 95);
                  e.y = clamp(e.y + Math.sin(pa) * pull, 95, world.arena.h - 95);
                }
              }
            }
          }
        });
      }

      // Final 6-Mirror Implosion Shatter (0.54s): Thủy Nguyệt Bạo Kính — Missing-HP Execute + Stun + Heal + Fresh Prism Wall!
      later(0.54, () => {
        AudioFX.play('crit');
        addScreenJuice(world, 0.56, 0.05, '#75ffe1', 0.24);
        triggerGpuShockwave(world, aim.x, aim.y, { dur: 0.65, amplitude: 24, wavelength: 145, speed: 660 });
        art('prism_shatter', aim, landed, radius * 1.15, 0.5);
        spawnEffect(world, { kind: 'shockwave', x: aim.x, y: aim.y, r0: 18, r1: radius * 1.18, color: '#75ffe1', width: 22, fill: true, dur: 0.44 });
        spawnParticles(world, aim.x, aim.y, 48, { color: ['#ffffff', '#75ffe1', '#96b3ff', '#ffd777'], speedMin: 100, speedMax: 360, shape: 'spark' });

        let struckAny = false;
        area(aim, radius, (e) => {
          const missingHp = Math.max(0, e.maxHp - e.hp);
          const execBonus = Math.min(isPvp ? 148 : 980, Math.round(missingHp * (isPvp ? 0.065 : 0.15)));
          const totalRaw = (isPvp ? 1.18 : 2.55) * hero.atk + execBonus;
          if (
            dealDamage(world, save, cb, hero, e, totalRaw, {
              noCrit: true,
              stun: isPvp ? 0.44 : 0.72,
              sparkColor: '#ffd777',
              color: '#ffe9a6',
            }) > 0
          ) {
            struckAny = true;
          }
        });
        if (struckAny) {
          const healAmt = Math.round(hero.maxHp * (isPvp ? 0.022 : 0.068));
          hero.hp = Math.min(hero.maxHp, hero.hp + healAmt);
          spawnFloater(world, hero.x, hero.y - 34, `✦ THỦY NGUYỆT BẠO KÍNH (+${healAmt} HP)!`, '#b5fff4', 17, true);
        }

        // Leave 1 fresh Crystal Prism Wall at the edge of the shattered cage for instant follow-up Q refraction or E shatter!
        const wallFace = Math.atan2(aim.y - hero.y, aim.x - hero.x);
        const wallPos = offset(hero, wallFace, clamp(distance(hero, aim) * 0.5, 76, 130));
        erectPrismWall(wallPos, wallFace, 4.6);
      });
      break;
    }
  }
}
