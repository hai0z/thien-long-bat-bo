import { AudioFX } from '../audio/AudioFX';
import type { SaveData, Unit, WorldState } from '../types/game';
import { type CombatCallbacks, dealDamage, performBasicAttack } from './combat';
import { angleTo, clamp, dist2D, lerp, pointToSegDist } from './math';
import { triggerHaptic } from './nativeBridge';
import { getMeridianStats } from './save';
import { spawnDecal, spawnEffect, spawnFloater, spawnParticles } from './world';

export function findEnemyAt(world: WorldState, wx: number, wy: number, pad = 42): Unit | null {
  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (!e.dead && dist2D(wx, wy, e.x, e.y) <= e.radius + pad) return e;
  }
  return null;
}

export function updatePlayerControl(world: WorldState, save: SaveData, cb: CombatCallbacks, hero: Unit) {
  if (hero.stunTimer > 0 || hero.freezeTimer > 0 || hero.jumpT > 0 || hero.dashT > 0 || hero.pullT > 0) {
    hero.vx = 0;
    hero.vy = 0;
    hero.moving = false;
    return;
  }
  const spd =
    hero.speed *
    (hero.speedBoostTimer > 0 || (hero.berserkTimer && hero.berserkTimer > 0) || (hero.stealthTimer && hero.stealthTimer > 0) ? 1.35 : 1) *
    (hero.dharmaFormTimer && hero.dharmaFormTimer > 0 ? 1.28 : 1) *
    (hero.dragonRageTimer && hero.dragonRageTimer > 0 ? 1.25 : 1) *
    (hero.slowTimer > 0 && !(hero.unstoppableTimer && hero.unstoppableTimer > 0) ? 0.72 : 1);

  let kx = 0;
  let ky = 0;
  const allowArrowsForP1 = !(world.pvp.active && world.pvp.mode === 'local');
  if (allowArrowsForP1) {
    if (world.keys['ArrowUp']) ky -= 1;
    if (world.keys['ArrowDown']) ky += 1;
    if (world.keys['ArrowLeft']) kx -= 1;
    if (world.keys['ArrowRight']) kx += 1;
  }

  const joy = world.touchJoy;
  if (joy && joy.active && Math.hypot(joy.x, joy.y) > 0.08) {
    const jLen = Math.min(1, Math.hypot(joy.x, joy.y));
    const nx = joy.x / Math.max(0.001, Math.hypot(joy.x, joy.y));
    const ny = joy.y / Math.max(0.001, Math.hypot(joy.x, joy.y));
    // Smooth analog throttle (0.45..1.0) for crisp Wild Rift micro-spacing
    const throttle = 0.42 + 0.58 * jLen;
    hero.vx = nx * spd * throttle;
    hero.vy = ny * spd * throttle;
    hero.facing = Math.atan2(ny, nx);
    hero.moving = true;
    hero.moveTarget = null;
    hero.attackTarget = null;
  } else if (kx !== 0 || ky !== 0) {
    const len = Math.hypot(kx, ky);
    hero.vx = (kx / len) * spd;
    hero.vy = (ky / len) * spd;
    hero.facing = Math.atan2(hero.vy, hero.vx);
    hero.moving = true;
    hero.moveTarget = null;
  } else if (hero.attackTarget && !hero.attackTarget.dead) {
    const t = hero.attackTarget;
    const d = dist2D(hero.x, hero.y, t.x, t.y);
    if (d <= hero.range + t.radius) {
      hero.vx = 0;
      hero.vy = 0;
      hero.moving = false;
      if (hero.aaTimer <= 0) performBasicAttack(world, save, cb, hero, t);
    } else {
      const a = angleTo(hero.x, hero.y, t.x, t.y);
      hero.vx = Math.cos(a) * spd;
      hero.vy = Math.sin(a) * spd;
      hero.facing = a;
      hero.moving = true;
    }
  } else if (hero.moveTarget) {
    const dx = hero.moveTarget.x - hero.x;
    const dy = hero.moveTarget.y - hero.y;
    const d = Math.hypot(dx, dy);
    if (d > 10) {
      hero.vx = (dx / d) * spd;
      hero.vy = (dy / d) * spd;
      hero.facing = Math.atan2(dy, dx);
      hero.moving = true;
    } else {
      hero.vx = 0;
      hero.vy = 0;
      hero.moving = false;
      hero.moveTarget = null;
    }
  } else {
    hero.vx = 0;
    hero.vy = 0;
    hero.moving = false;
  }

  // Smart Auto-Attack + Explicit Wild Rift Basic Attack Button (pressing Attack intentionally breaks stealth & steps into range!)
  const explicitAttack = !!world.touchAttackHeld;
  if ((world.autoAttackOn || explicitAttack) && hero.aaTimer <= 0 && (explicitAttack || !(hero.stealthTimer && hero.stealthTimer > 0))) {
    let nearest: Unit | null = null;
    let bestD = explicitAttack ? hero.range + 150 : hero.range + 46;
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (e.dead) continue;
      if (e.stealthTimer && e.stealthTimer > 0 && dist2D(hero.x, hero.y, e.x, e.y) > 120) continue;
      const d = dist2D(hero.x, hero.y, e.x, e.y) - e.radius;
      if (d <= bestD) {
        bestD = d;
        nearest = e;
      }
    }
    if (nearest) {
      const gap = dist2D(hero.x, hero.y, nearest.x, nearest.y) - nearest.radius;
      if (gap <= hero.range + 46) {
        performBasicAttack(world, save, cb, hero, nearest);
      } else if (explicitAttack && !(joy && joy.active)) {
        const a = angleTo(hero.x, hero.y, nearest.x, nearest.y);
        hero.vx = Math.cos(a) * spd;
        hero.vy = Math.sin(a) * spd;
        hero.facing = a;
        hero.moving = true;
      }
    }
  }
}

export function stepUnitPhysics(world: WorldState, save: SaveData, u: Unit, dt: number) {
  if (u.aaTimer > 0) u.aaTimer = Math.max(0, u.aaTimer - dt);
  if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);
  if (u.attackAnim > 0) u.attackAnim = Math.max(0, u.attackAnim - dt * 4.5);
  if (u.castPose > 0) u.castPose = Math.max(0, u.castPose - dt);
  if (u.stunTimer > 0) u.stunTimer = Math.max(0, u.stunTimer - dt);
  if (u.freezeTimer > 0) u.freezeTimer = Math.max(0, u.freezeTimer - dt);
  if (u.slowTimer > 0) u.slowTimer = Math.max(0, u.slowTimer - dt);
  if (u.invulnTimer > 0) u.invulnTimer = Math.max(0, u.invulnTimer - dt);
  if (u.perfectDodgeTimer > 0) u.perfectDodgeTimer = Math.max(0, u.perfectDodgeTimer - dt);
  if (u.parryTimer > 0) u.parryTimer = Math.max(0, u.parryTimer - dt);
  if (u.parryCd > 0) u.parryCd = Math.max(0, u.parryCd - dt);
  if (u.counterBuffTimer > 0) u.counterBuffTimer = Math.max(0, u.counterBuffTimer - dt);
  if (u.reflectTimer > 0) u.reflectTimer = Math.max(0, u.reflectTimer - dt);
  if (u.speedBoostTimer > 0) u.speedBoostTimer = Math.max(0, u.speedBoostTimer - dt);
  if (u.flashCd > 0) u.flashCd = Math.max(0, u.flashCd - dt);
  if (u.healCd > 0) u.healCd = Math.max(0, u.healCd - dt);
  if (u.orbitOrbsTimer && u.orbitOrbsTimer > 0) u.orbitOrbsTimer = Math.max(0, u.orbitOrbsTimer - dt);
  if (u.dharmaFormTimer && u.dharmaFormTimer > 0) u.dharmaFormTimer = Math.max(0, u.dharmaFormTimer - dt);
  if (u.berserkTimer && u.berserkTimer > 0) u.berserkTimer = Math.max(0, u.berserkTimer - dt);
  if (u.giantTimer && u.giantTimer > 0) u.giantTimer = Math.max(0, u.giantTimer - dt);
  if (u.unstoppableTimer && u.unstoppableTimer > 0) u.unstoppableTimer = Math.max(0, u.unstoppableTimer - dt);
  if (u.dragonRageTimer && u.dragonRageTimer > 0) u.dragonRageTimer = Math.max(0, u.dragonRageTimer - dt);
  if (u.ccTenacityTimer && u.ccTenacityTimer > 0) u.ccTenacityTimer = Math.max(0, u.ccTenacityTimer - dt);
  if (u.stealthLockout && u.stealthLockout > 0) u.stealthLockout = Math.max(0, u.stealthLockout - dt);
  if (u.stealthTimer && u.stealthTimer > 0) {
    u.stealthTimer = Math.max(0, u.stealthTimer - dt);
    if (u.stealthTimer <= 0) u.stealthAmbushReady = false;
  }
  if (u.tpQWindow && u.tpQWindow > 0) {
    u.tpQWindow = Math.max(0, u.tpQWindow - dt);
    if (u.tpQWindow <= 0 && u.tpQStage) {
      u.tpQStage = 0;
      u.cds[0] = Math.max(u.cds[0], 1.5);
    }
  }
  if (u.bossWindup) {
    u.bossWindup.t += dt;
    if (u.bossWindup.t >= u.bossWindup.dur) u.bossWindup = null;
  }
  if (u.shieldTimer > 0) {
    u.shieldTimer -= dt;
    if (u.shieldTimer <= 0) u.shield = 0;
  }
  if (u.iceTimer > 0) {
    u.iceTimer -= dt;
    if (u.iceTimer <= 0) u.iceStacks = 0;
  }
  if (u.venomTimer > 0) {
    u.venomTimer -= dt;
    if (u.venomTimer <= 0) u.venomStacks = 0;
  }
  // Cưu Ma Trí R Minh Vương Form (+35% faster CDs Q/W/E) & Tiêu Phong R Long Thần (+35% CDR Q)!
  const cdRate = u.dharmaFormTimer && u.dharmaFormTimer > 0 ? 1.55 : 1;
  const tpQRate = u.dragonRageTimer && u.dragonRageTimer > 0 ? 1.54 : 1;
  for (let i = 0; i < 4; i++) {
    const rate = i === 0 ? Math.max(cdRate, tpQRate) : i < 3 ? cdRate : 1;
    if (u.cds[i] > 0) u.cds[i] = Math.max(0, u.cds[i] - dt * rate);
  }

  if (u.team === 'player' || u.isPvp) {
    const regen = u.isPvp ? 14 : 13 * getMeridianStats(save).qiRegenMult;
    u.qi = Math.min(u.maxQi, u.qi + regen * dt);
  }

  if (u.jumpT > 0) {
    u.jumpT += dt;
    const p = Math.min(1, u.jumpT / u.jumpDur);
    u.x = lerp(u.jumpStartX, u.jumpEndX, p);
    u.y = lerp(u.jumpStartY, u.jumpEndY, p);
    u.jumpZ = Math.sin(p * Math.PI) * 145;
    if (p >= 1) {
      u.jumpT = 0;
      u.jumpZ = 0;
      const landCb = u.jumpOnLand;
      u.jumpOnLand = null;
      if (landCb) landCb();
    }
  } else if (u.dashT > 0) {
    u.dashT += dt;
    const p = Math.min(1, u.dashT / u.dashDur);
    const ease = 1 - Math.pow(1 - p, 2.2);
    u.x = clamp(lerp(u.dashStartX, u.dashEndX, ease), 92, world.arena.w - 92);
    u.y = clamp(lerp(u.dashStartY, u.dashEndY, ease), 92, world.arena.h - 92);
    if (p >= 1) u.dashT = 0;
  } else if (u.pullT > 0) {
    u.pullT += dt;
    const p = Math.min(1, u.pullT / u.pullDur);
    const ease = 1 - Math.pow(1 - p, 2.5);
    u.x = clamp(lerp(u.pullStartX, u.pullEndX, ease), 92, world.arena.w - 92);
    u.y = clamp(lerp(u.pullStartY, u.pullEndY, ease), 92, world.arena.h - 92);
    if (p >= 1) u.pullT = 0;
  } else {
    // Only apply physics slow to PvE enemies (PvP P1 & P2 already apply symmetric 0.72x slow in their controllers!)
    const slowMult = u.slowTimer > 0 && u.team === 'enemy' && !u.isPvp ? 0.65 : 1;
    u.x = clamp(u.x + u.vx * slowMult * dt, 92, world.arena.w - 92);
    u.y = clamp(u.y + u.vy * slowMult * dt, 92, world.arena.h - 92);
  }

  // Update 6-Node Verlet Trailing Sash / Cape Ribbon
  if (u.ribbon && u.ribbon.length > 0) {
    u.ribbon[0].x = u.x - Math.cos(u.facing) * 10;
    u.ribbon[0].y = u.y - Math.sin(u.facing) * 10;
    const segLen = 9 * u.scale;
    for (let i = 1; i < u.ribbon.length; i++) {
      const prev = u.ribbon[i - 1];
      const cur = u.ribbon[i];
      cur.x += Math.sin(world.time * 7 + i + u.seed) * 12 * dt;
      cur.y += Math.cos(world.time * 6 + i + u.seed) * 10 * dt;
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const d = Math.hypot(dx, dy) || 0.01;
      if (d > segLen) {
        cur.x = prev.x + (dx / d) * segLen;
        cur.y = prev.y + (dy / d) * segLen;
      }
    }
  }
}

/* ---- ACTIVE CHAMPION SIGNATURE AURAS (HƯ TRÚC ORBS, CƯU MA TRÍ MINH VƯƠNG, DU THẢN CHI TETHER) ---- */
export function stepUnitActiveAbilities(world: WorldState, save: SaveData, cb: CombatCallbacks, u: Unit, dt: number) {
  if (u.dead) return;
  const foes = u.team === 'player' ? world.enemies : world.player ? [world.player] : [];

  // 1. HƯ TRÚC [E]: 3 Orbiting Yin-Yang Orbs — intercept enemy projectiles (0.42s ICD in PvP to avoid hard-countering ranged) & slash nearby foes!
  if (u.orbitOrbsTimer && u.orbitOrbsTimer > 0) {
    const orbR = 104;
    for (let k = 0; k < 3; k++) {
      const a = world.time * 4.6 + (k * Math.PI * 2) / 3;
      const ox = u.x + Math.cos(a) * orbR;
      const oy = u.y + Math.sin(a) * orbR * 0.62;
      // Intercept non-ult enemy projectiles passing near an orbiting Yin-Yang orb
      if (!u.isPvp || (u.orbitBlockUntil ?? 0) <= world.time) {
        for (let pi = world.projectiles.length - 1; pi >= 0; pi--) {
          const pr = world.projectiles[pi];
          if (pr.team === u.team || pr.isUlt || pr.kind === 'dragon_ult') continue;
          if (dist2D(ox, oy, pr.x, pr.y) <= 38 + pr.radius) {
            world.projectiles.splice(pi, 1);
            if (u.isPvp) u.orbitBlockUntil = world.time + 0.3;
            AudioFX.play('ht_w');
            spawnEffect(world, { kind: 'shockwave', x: ox, y: oy, r0: 8, r1: 58, color: '#7cf7dc', width: 7, dur: 0.25 });
            spawnFloater(world, ox, oy - 12, '☯ CHẶN ĐẠN!', '#8efae2', 14);
            if (u.isPvp) break;
          }
        }
      }
    }
    u.orbitOrbsTick = (u.orbitOrbsTick || 0) + dt;
    if (u.orbitOrbsTick >= 0.38) {
      u.orbitOrbsTick = 0;
      for (let i = 0; i < foes.length; i++) {
        const e = foes[i];
        if (e.dead) continue;
        if (dist2D(u.x, u.y, e.x, e.y) <= 135 + e.radius) {
          dealDamage(world, save, cb, u, e, u.atk * 0.42, {
            applyIce: true,
            iceCount: 1,
            color: '#7cf5e0',
            silent: true,
          });
        }
      }
    }
  }

  // 2. CƯU MA TRÍ [R]: Minh Vương Transformation — 3 Giant Flame Wheels scorch + auto-launch Hỏa Diễm Đao!
  if (u.dharmaFormTimer && u.dharmaFormTimer > 0) {
    u.dharmaWheelTick = (u.dharmaWheelTick || 0) + dt;
    if (u.dharmaWheelTick >= 0.48) {
      u.dharmaWheelTick = 0;
      for (let i = 0; i < foes.length; i++) {
        const e = foes[i];
        if (e.dead) continue;
        if (dist2D(u.x, u.y, e.x, e.y) <= 165 + e.radius) {
          dealDamage(world, save, cb, u, e, u.atk * 0.45, {
            color: '#ffae38',
            silent: true,
          });
        }
      }
    }
    u.dharmaFireTick = (u.dharmaFireTick || 0) + dt;
    if (u.dharmaFireTick >= 0.68) {
      u.dharmaFireTick = 0;
      let nearest: Unit | null = null;
      let bestD = 540;
      for (let i = 0; i < foes.length; i++) {
        const e = foes[i];
        if (e.dead || (e.stealthTimer && e.stealthTimer > 0 && dist2D(u.x, u.y, e.x, e.y) > 120)) continue;
        const d = dist2D(u.x, u.y, e.x, e.y);
        if (d < bestD) {
          bestD = d;
          nearest = e;
        }
      }
      if (nearest) {
        const a = angleTo(u.x, u.y, nearest.x, nearest.y);
        AudioFX.play('cmt_w');
        world.projectiles.push({
          kind: 'flame_blade',
          team: u.team,
          owner: u,
          x: u.x + Math.cos(a) * 36,
          y: u.y + Math.sin(a) * 36,
          vx: Math.cos(a) * 820,
          vy: Math.sin(a) * 820,
          radius: 30,
          bladeR: 38,
          dmg: Math.round(u.atk * 0.68),
          color: '#ff7d24',
          lightR: 80,
          life: 0.72,
          t: 0,
          pierce: true,
          hitSet: new Set(),
          fireTimer: 0,
        });
      }
    }
  }

  // 3. DU THẢN CHI [Q]: Living Frost-Venom Tether — drains HP, stacks Venom, freezes if unbroken!
  if (u.venomTetherTimer && u.venomTetherTimer > 0) {
    const tgt = u.venomTetherTarget;
    if (!tgt || tgt.dead || dist2D(u.x, u.y, tgt.x, tgt.y) > 470) {
      u.venomTetherTimer = 0;
      u.venomTetherTarget = null;
    } else {
      u.venomTetherTimer -= dt;
      u.venomTetherTick = (u.venomTetherTick || 0) + dt;
      if (u.venomTetherTick >= 0.56) {
        u.venomTetherTick = 0;
        tgt.slowTimer = Math.max(tgt.slowTimer, 1.0);
        const dealt = dealDamage(world, save, cb, u, tgt, u.atk * 0.33, {
          applyVenom: true,
          venomCount: 1,
          color: '#5cf7cc',
          silent: true,
        });
        if (dealt > 0) {
          u.hp = Math.min(u.maxHp, u.hp + Math.round(dealt * (u.isPvp ? 0.19 : 0.24)));
        }
      }
      if (u.venomTetherTimer <= 0) {
        u.venomTetherTarget = null;
        if (!tgt.dead) {
          AudioFX.play('ht_e');
          spawnEffect(world, { kind: 'venom_ice_pillar', layer: 'sorted', x: tgt.x, y: tgt.y, dur: 0.85 });
          dealDamage(world, save, cb, u, tgt, u.atk * 0.7, {
            freeze: 0.62,
            applyVenom: true,
            venomCount: 1,
            color: '#6effd2',
          });
          spawnFloater(world, tgt.x, tgt.y - 36, '❄ XÍCH ĐỘC ĐÓNG BĂNG!', '#6effd2', 16, true);
        }
      }
    }
  }

  // 4. LÝ THU THỦY [W/R]: Live Crystal Prism Wall — chills & damages enemies walking across the crystalline barrier!
  if (u.prismWall && u.prismWall.until > world.time) {
    const wall = u.prismWall;
    for (let i = 0; i < foes.length; i++) {
      const e = foes[i];
      if (e.dead || e.freezeTimer > 0 || e.slowTimer > 0.32) continue;
      if (pointToSegDist(e.x, e.y, wall.ax, wall.ay, wall.bx, wall.by) <= 26 + e.radius) {
        const dealt = dealDamage(world, save, cb, u, e, u.atk * (u.isPvp ? 0.34 : 0.75), {
          freeze: u.isPvp ? 0.24 : 0.4,
          color: '#9effed',
          silent: true,
        });
        if (dealt > 0) {
          e.slowTimer = Math.max(e.slowTimer, 1.35);
          spawnEffect(world, { kind: 'shockwave', x: e.x, y: e.y, r0: 10, r1: 68, color: '#75ffe1', width: 8, dur: 0.24 });
          spawnFloater(world, e.x, e.y - 32, '❄ CHẠM BĂNG KÍNH!', '#9effed', 14);
        }
      }
    }
  }
}

export function updateProjectiles(world: WorldState, save: SaveData, cb: CombatCallbacks, dt: number) {
  for (let i = world.projectiles.length - 1; i >= 0; i--) {
    const p = world.projectiles[i];
    p.t += dt;
    if (p.t >= p.life) {
      world.projectiles.splice(i, 1);
      continue;
    }

    // Boomerang return (Hư Trúc Q & Lý Thu Thủy Q Bạch Hồng!)
    if (p.boomerang && !p.returning && p.t >= (p.returnDelay || 0.36)) {
      p.returning = true;
      p.curveSign = 0;
      p.curveRate = 0;
      p.hitSet.clear();
      if (p.kind === 'jade_crescent') {
        p.dmg = Math.round(p.dmg * 1.15);
        p.color = p.prismRefracted ? '#ffe48a' : '#dafffa';
        p.volleyId = 'ltt_q_ret_' + (p.hanzi || '') + (p.prismRefracted ? '_r' : '');
      } else {
        p.dmg = Math.round(p.dmg * 1.25);
        p.color = '#ffe899';
      }
    }
    if (p.boomerang && p.returning && p.owner && !p.owner.dead) {
      const a = angleTo(p.x, p.y, p.owner.x, p.owner.y);
      const spd = Math.max(920, Math.hypot(p.vx, p.vy));
      p.vx = Math.cos(a) * spd;
      p.vy = Math.sin(a) * spd;
      if (dist2D(p.x, p.y, p.owner.x, p.owner.y) <= 34) {
        p.owner.qi = Math.min(p.owner.maxQi, p.owner.qi + (p.kind === 'jade_crescent' ? 4 : 6));
        if (p.kind === 'jade_crescent') {
          const sh = p.owner.isPvp ? 38 : 65;
          p.owner.shield = Math.max(p.owner.shield, sh);
          p.owner.shieldTimer = Math.max(p.owner.shieldTimer, 1.8);
        }
        world.projectiles.splice(i, 1);
        continue;
      }
    }

    // Curved converging blades / dragons / S-arc swords / Bạch Hồng arcs
    if (p.curveSign && p.curveRate) {
      const curA = Math.atan2(p.vy, p.vx);
      const spd = Math.hypot(p.vx, p.vy);
      const nextA = curA + p.curveSign * p.curveRate * dt;
      p.vx = Math.cos(nextA) * spd;
      p.vy = Math.sin(nextA) * spd;
      if (p.baseAngle !== undefined) p.baseAngle = nextA;
    }

    // Lý Thu Thủy [W + Q] Synergy: Shooting Bạch Hồng Chưởng [Q] through her Crystal Prism Wall REFRACTS & DUPLICATES it!
    if (
      p.kind === 'jade_crescent' &&
      p.boomerang &&
      !p.prismRefracted &&
      p.owner &&
      p.owner.prismWall &&
      p.owner.prismWall.until > world.time
    ) {
      const wall = p.owner.prismWall;
      if (pointToSegDist(p.x, p.y, wall.ax, wall.ay, wall.bx, wall.by) <= p.radius + 22) {
        p.prismRefracted = true;
        p.color = '#ffe48a';
        p.vx *= 1.38;
        p.vy *= 1.38;
        p.dmg = Math.round(p.dmg * (p.owner.isPvp ? 1.28 : 1.45));
        p.life = Math.max(p.life, p.t + 0.65);
        p.owner.cds[1] = Math.max(0, p.owner.cds[1] - (p.owner.isPvp ? 0.6 : 0.9));
        AudioFX.play('sword');
        spawnEffect(world, { kind: 'shockwave', x: p.x, y: p.y, r0: 10, r1: 88, color: '#ffe48a', width: 9, dur: 0.26 });
        spawnParticles(world, p.x, p.y, 14, { color: ['#ffffff', '#75ffe1', '#ffd777', '#ff9ae8'], speedMin: 60, speedMax: 215, shape: 'spark' });
        spawnFloater(world, wall.x, wall.y - 28, '✦ KHÚC XẠ LƯU LY!', '#ffe9a6', 15, true);

        // Split out a refracted rainbow-jade twin crescent homing gently toward the nearest visible enemy!
        const foes = p.team === 'player' ? world.enemies : world.player ? [world.player] : [];
        let tgt: Unit | null = null;
        let bestD = 680;
        for (let k = 0; k < foes.length; k++) {
          const e = foes[k];
          if (e.dead || (e.stealthTimer && e.stealthTimer > 0 && dist2D(p.x, p.y, e.x, e.y) > 120)) continue;
          const d = dist2D(p.x, p.y, e.x, e.y);
          if (d < bestD) { bestD = d; tgt = e; }
        }
        const baseA = Math.atan2(p.vy, p.vx);
        const splitA = tgt ? angleTo(p.x, p.y, tgt.x, tgt.y) + (p.curveSign || 1) * 0.14 : baseA + (p.curveSign || 1) * 0.24;
        const spd = Math.hypot(p.vx, p.vy);
        world.projectiles.push({
          kind: 'jade_crescent',
          team: p.team,
          owner: p.owner,
          volleyId: 'ltt_ref_' + (p.hanzi || Math.random().toString(36).slice(2, 6)),
          hanzi: p.hanzi,
          x: p.x,
          y: p.y,
          vx: Math.cos(splitA) * spd,
          vy: Math.sin(splitA) * spd,
          radius: 26,
          dmg: Math.round(p.owner.atk * (p.owner.isPvp ? 0.36 : 0.94)),
          color: '#ffd777',
          len: 58,
          width: 14,
          life: 0.62,
          t: 0,
          pierce: true,
          prismRefracted: true,
          homing: tgt,
          slowDur: 1.2,
          hitSet: new Set(),
          trail: [],
        });
      }
    }

    // Lý Thu Thủy [W/R] Crystal Prism Wall blocks enemy non-ultimate projectiles & fires back a Counter Jade Shard!
    if (!p.isUlt && p.kind !== 'dragon_ult' && !p.reflected) {
      const defenders = p.team === 'player' ? world.enemies : world.player ? [world.player] : [];
      let blockedByPrism = false;
      for (let di = 0; di < defenders.length; di++) {
        const defU = defenders[di];
        if (defU.dead || !defU.prismWall || defU.prismWall.until <= world.time) continue;
        if (world.time < (defU.prismWall.blockCd || 0)) continue;
        const wall = defU.prismWall;
        if (pointToSegDist(p.x, p.y, wall.ax, wall.ay, wall.bx, wall.by) <= p.radius + 18) {
          wall.blockCd = world.time + (defU.isPvp ? 1.2 : 0.45);
          AudioFX.play('ht_w');
          spawnEffect(world, { kind: 'shockwave', x: p.x, y: p.y, r0: 10, r1: 86, color: '#75ffe1', width: 10, dur: 0.28 });
          spawnParticles(world, p.x, p.y, 16, { color: ['#ffffff', '#75ffe1', '#96e8ff', '#ffd777'], speedMin: 60, speedMax: 225, shape: 'spark' });
          spawnFloater(world, p.x, p.y - 24, '❄ BĂNG KÍNH CHẮN ĐẠN!', '#b5fff4', 15, true);

          // Fire fast Counter Jade Shard back toward the shooter!
          const shooter = p.owner && !p.owner.dead && !(p.owner.stealthTimer && p.owner.stealthTimer > 0) ? p.owner : null;
          const retA = shooter ? angleTo(p.x, p.y, shooter.x, shooter.y) : Math.atan2(-p.vy, -p.vx);
          world.projectiles.push({
            kind: 'jade_crescent',
            team: defU.team,
            owner: defU,
            x: p.x,
            y: p.y,
            vx: Math.cos(retA) * 1120,
            vy: Math.sin(retA) * 1120,
            radius: 20,
            dmg: Math.round(defU.atk * (defU.isPvp ? 0.52 : 1.05)),
            color: '#ffd777',
            len: 52,
            width: 12,
            life: 0.72,
            t: 0,
            pierce: false,
            prismRefracted: true,
            reflected: true,
            homing: shooter,
            slowDur: 1.0,
            hitSet: new Set(),
            trail: [],
          });
          world.projectiles.splice(i, 1);
          blockedByPrism = true;
          break;
        }
      }
      if (blockedByPrism) continue;
    }

    // Đoàn Dự [E + Q] Synergy: Shooting Lục Mạch Q through friendly Black Hole refracts 3 extra beams!
    if (p.kind === 'meridian_laser' && !p.blackholeRefracted && p.owner && p.owner.def.id === 'doan_du' && p.pierce) {
      for (let di = 0; di < world.decals.length; di++) {
        const dec = world.decals[di];
        if (dec.kind !== 'blackhole' || dec.team !== p.team) continue;
        if (dist2D(p.x, p.y, dec.x, dec.y) <= dec.radius * 0.78) {
          p.blackholeRefracted = true;
          AudioFX.play('sword');
          spawnEffect(world, { kind: 'shockwave', x: dec.x, y: dec.y, r0: 14, r1: 118, color: '#8ef6ff', width: 9, dur: 0.28 });
          spawnFloater(world, dec.x, dec.y - 26, '✦ KHÚC XẠ BẮC MINH (+3 KIẾM)!', '#9efaff', 15, true);
          const foes = p.team === 'player' ? world.enemies : world.player ? [world.player] : [];
          const alive = foes.filter((e) => !e.dead);
          const refCols = ['#ff5268', '#52e0ff', '#c87dff'];
          const baseA = Math.atan2(p.vy, p.vx);
          const refVolley = 'dd_ref_' + Math.random().toString(36).slice(2, 7);
          for (let r = 0; r < 3; r++) {
            const tgt = alive.length > 0 ? alive[r % alive.length] : null;
            const ra = tgt ? angleTo(dec.x, dec.y, tgt.x, tgt.y) + (r - 1) * 0.16 : baseA + (r - 1) * 0.42;
            world.projectiles.push({
              kind: 'meridian_laser',
              team: p.team,
              owner: p.owner,
              volleyId: refVolley,
              x: dec.x,
              y: dec.y,
              vx: Math.cos(ra) * 1050,
              vy: Math.sin(ra) * 1050,
              radius: 15,
              dmg: Math.round(p.owner.atk * 0.5),
              color: refCols[r],
              len: 66,
              width: 10,
              life: 0.65,
              t: 0,
              pierce: false,
              homing: tgt,
              blackholeRefracted: true,
              hitSet: new Set(),
              trail: [],
            });
          }
          break;
        }
      }
    }

    // Living Silkworm Swarm Ult (Du Thản Chi R): curves out briefly then hunts nearest visible enemy!
    if (p.isWormUlt && p.t >= 0.36 && (!p.homing || p.homing.dead)) {
      const foes = p.team === 'player' ? world.enemies : world.player ? [world.player] : [];
      let best: Unit | null = null;
      let bestD = Infinity;
      for (let k = 0; k < foes.length; k++) {
        if (foes[k].dead || (foes[k].stealthTimer && foes[k].stealthTimer! > 0)) continue;
        const d = dist2D(p.x, p.y, foes[k].x, foes[k].y);
        if (d < bestD) {
          bestD = d;
          best = foes[k];
        }
      }
      if (best) p.homing = best;
    }

    // Stealth breaks incoming homing missile locks!
    if (p.homing && (p.homing.dead || (p.homing.stealthTimer && p.homing.stealthTimer > 0))) {
      p.homing = null;
    }

    if (p.homing && !p.homing.dead) {
      const desired = angleTo(p.x, p.y, p.homing.x, p.homing.y);
      const cur = Math.atan2(p.vy, p.vx);
      const spd = Math.hypot(p.vx, p.vy);
      const diff = Math.atan2(Math.sin(desired - cur), Math.cos(desired - cur));
      const turnRate = p.isWormUlt ? 11 : 8;
      const nextA = cur + clamp(diff, -turnRate * dt, turnRate * dt);
      p.vx = Math.cos(nextA) * spd;
      p.vy = Math.sin(nextA) * spd;
    }

    if ((p.kind === 'dragon_q' || p.kind === 'dragon_ult') && p.segs && p.segs.length > 0) {
      const perp = (p.baseAngle || 0) + Math.PI * 0.5;
      const wave = Math.sin(p.t * 14 + (p.seed || 0)) * (p.kind === 'dragon_ult' ? 240 : 165);
      p.x += (p.vx + Math.cos(perp) * wave) * dt;
      p.y += (p.vy + Math.sin(perp) * wave) * dt;
      p.segs[0].x = p.x;
      p.segs[0].y = p.y;
      const segGap = p.kind === 'dragon_ult' ? 14 : 11;
      for (let s = 1; s < p.segs.length; s++) {
        const prev = p.segs[s - 1];
        const cur = p.segs[s];
        const dx = cur.x - prev.x;
        const dy = cur.y - prev.y;
        const d = Math.hypot(dx, dy) || 0.01;
        cur.x = prev.x + (dx / d) * segGap;
        cur.y = prev.y + (dy / d) * segGap;
      }
      p.fireTimer = (p.fireTimer || 0) + dt;
      if (p.kind === 'dragon_ult' && p.fireTimer >= 0.14) {
        p.fireTimer = 0;
        spawnDecal(world, { kind: 'fire_pool', team: p.team, owner: p.owner, x: p.x, y: p.y, radius: 56, dur: 2.2, tickRate: 0.45 });
        spawnParticles(world, p.x, p.y, 5, { color: ['#fff2a8', '#ff9833', '#ff4d1c'], speedMax: 135, sizeMax: 5.2, shape: 'spark' });
      } else if (p.kind === 'dragon_q' && p.fireTimer >= 0.08) {
        p.fireTimer = 0;
        spawnParticles(world, p.x, p.y, 2, {
          color: ['#fff5bd', '#ffaa2e', '#ff591c'],
          speedMin: 20,
          speedMax: 95,
          sizeMax: 3.8,
          lifeMax: 0.35,
          shape: 'spark',
        });
      }
    } else if (p.kind === 'venom_frost') {
      const perp = Math.atan2(p.vy, p.vx) + Math.PI * 0.5;
      const wave = Math.sin(p.t * 16 + (p.seed || 0)) * (p.isWormUlt ? 165 : 105);
      p.x += (p.vx + Math.cos(perp) * wave) * dt;
      p.y += (p.vy + Math.sin(perp) * wave) * dt;
      if (p.trail) {
        p.trail.unshift({ x: p.x, y: p.y });
        if (p.trail.length > 10) p.trail.pop();
      }
      if (p.isWormUlt) {
        p.fireTimer = (p.fireTimer || 0) + dt;
        if (p.fireTimer >= 0.28) {
          p.fireTimer = 0;
          spawnDecal(world, {
            kind: 'venom_frost_pool',
            team: p.team,
            owner: p.owner,
            x: p.x,
            y: p.y,
            radius: 53,
            dur: 1.9,
            tickRate: 0.58,
          });
        }
      }
      p.vfxTimer = (p.vfxTimer || 0) + dt;
      if (p.vfxTimer >= 0.055) {
        p.vfxTimer = 0;
        spawnParticles(world, p.x, p.y, 2, {
          color: ['#b4ffec', '#3cf0be', '#42e878'],
          speedMin: 20,
          speedMax: 95,
          sizeMax: 3.6,
          lifeMax: 0.34,
        });
      }
    } else {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.trail) {
        p.trail.unshift({ x: p.x, y: p.y });
        if (p.trail.length > 7) p.trail.pop();
      }
      p.vfxTimer = (p.vfxTimer || 0) + dt;
      if (p.kind === 'flame_blade') {
        p.fireTimer = (p.fireTimer || 0) + dt;
        if (p.fireTimer >= 0.16) {
          p.fireTimer = 0;
          spawnDecal(world, { kind: 'fire_pool', team: p.team, owner: p.owner, x: p.x, y: p.y, radius: 44, dur: 1.9, tickRate: 0.45 });
        }
        if (p.vfxTimer >= 0.055) {
          p.vfxTimer = 0;
          spawnParticles(world, p.x, p.y, 2, {
            color: ['#fff4b8', '#ff9a24', '#ff4514'],
            speedMin: 30,
            speedMax: 120,
            sizeMax: 4.2,
            lifeMax: 0.32,
            shape: 'spark',
          });
        }
      } else if ((p.kind === 'meridian_laser' || p.kind === 'yiyang_beam' || p.kind === 'star_sword') && p.vfxTimer >= 0.055) {
        p.vfxTimer = 0;
        spawnParticles(world, p.x, p.y, 2, {
          color: [p.color || '#9ab8ff', '#ffffff'],
          speedMin: 20,
          speedMax: 85,
          sizeMax: 3.4,
          lifeMax: 0.28,
          shape: 'spark',
        });
      } else if (p.kind === 'ice_talisman' && p.vfxTimer >= 0.065) {
        p.vfxTimer = 0;
        spawnParticles(world, p.x, p.y, 2, {
          color: ['#dffeff', '#6cf0ff'],
          speedMin: 15,
          speedMax: 75,
          sizeMax: 3.2,
          lifeMax: 0.34,
        });
      } else if (p.kind === 'jade_crescent' && p.vfxTimer >= 0.05) {
        p.vfxTimer = 0;
        spawnParticles(world, p.x, p.y, 2, {
          color: p.prismRefracted ? ['#ffffff', '#ffe48a', '#75ffe1', '#ff9ae8'] : ['#ffffff', '#75ffe1', '#96e8ff'],
          speedMin: 18,
          speedMax: 85,
          sizeMax: 3.6,
          lifeMax: 0.3,
          shape: 'spark',
        });
      } else if (p.kind === 'shaolin_finger' && p.vfxTimer >= 0.06) {
        p.vfxTimer = 0;
        spawnParticles(world, p.x, p.y, 2, {
          color: [p.color || '#ffcf48', '#fff8d4'],
          speedMin: 20,
          speedMax: 90,
          sizeMax: 3.5,
          lifeMax: 0.3,
          shape: 'spark',
        });
      }
    }

    if (!p.boomerang && !p.isWormUlt && (p.x < 40 || p.x > world.arena.w - 40 || p.y < 40 || p.y > world.arena.h - 40)) {
      world.projectiles.splice(i, 1);
      continue;
    }

    const targets = p.team === 'player' ? world.enemies : world.player ? [world.player] : [];
    let destroyed = false;
    for (let j = 0; j < targets.length; j++) {
      const tgt = targets[j];
      if (tgt.dead || p.hitSet.has(tgt.uid)) continue;
      const hitBody = dist2D(p.x, p.y, tgt.x, tgt.y) <= p.radius + tgt.radius;
      const mdbPvpReflectReady = !tgt.isPvp || (tgt.starField?.reflected || 0) < 3;
      const isMdbUltActive = tgt.def.id === 'mo_dung_bac' && tgt.reflectTimer > 0 && mdbPvpReflectReady;
      const hitMdbAura =
        !hitBody &&
        isMdbUltActive &&
        !p.reflected &&
        dist2D(p.x, p.y, tgt.x, tgt.y) <= p.radius + 82;
      const awayFromShooter = !p.owner || dist2D(p.x, p.y, p.owner.x, p.owner.y) >= 105;
      const hitMdbStarField =
        !hitBody &&
        !hitMdbAura &&
        isMdbUltActive &&
        !p.reflected &&
        awayFromShooter &&
        !!tgt.starField &&
        tgt.starField.until > world.time &&
        dist2D(p.x, p.y, tgt.starField.x, tgt.starField.y) <= p.radius + tgt.starField.radius;
      if (hitBody || hitMdbAura || hitMdbStarField) {
        const canReflect =
          !p.reflected &&
          (isMdbUltActive || (tgt.def.id !== 'mo_dung_bac' && tgt.reflectTimer > 0 && !p.isUlt && p.kind !== 'dragon_ult'));
        if (canReflect) {
          const origOwner = p.owner;
          p.reflected = true;
          p.team = tgt.team;
          p.owner = tgt;
          const isMdb = tgt.def.id === 'mo_dung_bac';
          const isMdp = tgt.def.id === 'mo_dung_phuc';
          const spdBoost = isMdb ? 1.45 : 1.24;
          p.vx = -p.vx * spdBoost;
          p.vy = -p.vy * spdBoost;
          const refMult = isMdb
            ? tgt.isPvp
              ? 0.92
              : tgt.team === 'player'
                ? 2.35
                : 0.45
            : tgt.isPvp
              ? 1.05
              : tgt.team === 'player'
                ? 1.68
                : 0.35;
          const rawRefDmg = Math.round(p.dmg * refMult);
          p.dmg = isMdb ? Math.min(tgt.isPvp ? 195 : 1200, rawRefDmg) : rawRefDmg;
          p.color = isMdb ? '#e2b4ff' : isMdp ? '#a8c4ff' : tgt.team === 'player' ? '#6ef7cc' : '#a8c8ff';
          p.hitSet.clear();
          p.life = p.t + (isMdb ? 1.35 : 0.9);
          if (isMdp) {
            tgt.starStacks = Math.min(3, (tgt.starStacks || 0) + 1);
            tgt.cds[0] = Math.max(0, tgt.cds[0] - 0.8);
            const cap = tgt.isPvp ? 400 : 920;
            tgt.reflectDamageStored = Math.min(cap, (tgt.reflectDamageStored || 0) + Math.round(p.dmg * 0.3));
          } else if (isMdb) {
            if (tgt.starField) tgt.starField.reflected = (tgt.starField.reflected || 0) + 1;
            p.applySwallow = true;
            p.volleyId = `mdb_ref_${tgt.uid}_${Math.round((tgt.starField?.until || world.time) * 10)}`;
            if (origOwner && !origOwner.dead && !(origOwner.stealthTimer && origOwner.stealthTimer > 0)) {
              p.homing = origOwner;
            }
            const cap = tgt.isPvp ? 195 : 1400;
            tgt.reflectDamageStored = Math.min(cap, (tgt.reflectDamageStored || 0) + Math.round(p.dmg * 0.28));
          }
          if (!tgt.lastReflectPop || world.time - tgt.lastReflectPop > 0.36) {
            tgt.lastReflectPop = world.time;
            if (isMdb) tgt.cds[0] = Math.max(0, tgt.cds[0] - 0.5);
            AudioFX.play('mdp_e');
            if (tgt === world.player && world.mode === 'play') triggerHaptic('reflect');
            const rx = hitMdbStarField ? p.x : tgt.x;
            const ry = hitMdbStarField ? p.y : tgt.y;
            spawnEffect(world, { kind: 'shockwave', x: rx, y: ry, r0: 14, r1: isMdb ? 115 : 95, color: p.color, width: isMdb ? 12 : 8, dur: 0.34 });
            spawnFloater(
              world,
              rx,
              ry - 16,
              isMdb
                ? `🪞 ĐẨU CHUYỂN TINH DI!`
                : isMdp
                  ? `🪞 ĐẨU CHUYỂN TINH DI (x${refMult.toFixed(2)})!`
                  : '☯ PHẢN ĐÒN!',
              isMdb ? '#ffe49e' : p.color,
              isMdb ? 18 : 17,
              true
            );
          }
          break;
        }
        if (!hitBody) continue;
        p.hitSet.add(tgt.uid);
        const dealt = dealDamage(world, save, cb, p.owner, tgt, p.dmg, {
          basic:
            (p.kind === 'aa_bolt' ||
              (p.kind === 'ice_talisman' && !p.boomerang) ||
              (p.kind === 'jade_crescent' && p.hanzi === 'vt_aa')) &&
            !p.reflected,
          crit: !!p.forceCrit,
          applyDragon: p.applyDragon,
          dragonCount: p.dragonCount || 1,
          applyIce: p.applyIce,
          iceCount: p.iceCount || 1,
          applyStar: p.applyStar,
          applySwallow: p.applySwallow,
          applyVenom: p.applyVenom,
          venomCount: p.venomCount || 1,
          stun: p.stunDur,
          sparkColor: p.color,
          volleyId: p.volleyId,
        });
        if (p.slowDur && !tgt.dead && dealt > 0) {
          tgt.slowTimer = Math.max(tgt.slowTimer, p.slowDur);
        }
        if (p.kind === 'jade_crescent' && p.owner && !p.owner.dead && dealt > 0 && p.hitSet.size === 1) {
          if (p.hanzi === 'vt_aa') {
            // Tiểu Vô Tướng Công • Bạch Lụa Kiếm Mang passive AA sustain & CDR
            const ownerIsPvp = p.owner.isPvp;
            p.owner.qi = Math.min(p.owner.maxQi, p.owner.qi + 6);
            p.owner.cds[0] = Math.max(0, p.owner.cds[0] - (ownerIsPvp ? 0.22 : 0.36));
            p.owner.cds[2] = Math.max(0, p.owner.cds[2] - (ownerIsPvp ? 0.16 : 0.26));
            const healAmt = Math.round(p.owner.maxHp * (ownerIsPvp ? 0.007 : 0.025));
            p.owner.hp = Math.min(p.owner.maxHp, p.owner.hp + healAmt);
          } else if (p.boomerang && p.returning) {
            // Bạch Hồng Chưởng boomerang return hit rewards: shield, heal & W CD refund!
            const ownerIsPvp = p.owner.isPvp;
            p.owner.cds[1] = Math.max(0, p.owner.cds[1] - (ownerIsPvp ? 0.95 : 1.45));
            const sh = ownerIsPvp ? 78 : 135;
            p.owner.shield = Math.max(p.owner.shield, sh);
            p.owner.shieldTimer = Math.max(p.owner.shieldTimer, 2.0);
            const healAmt = Math.round(p.owner.maxHp * (ownerIsPvp ? 0.009 : 0.03));
            p.owner.hp = Math.min(p.owner.maxHp, p.owner.hp + healAmt);
            spawnEffect(world, { kind: 'shockwave', x: p.owner.x, y: p.owner.y, r0: 12, r1: 80, color: '#75ffe1', width: 8, dur: 0.24 });
          }
        }
        if (p.knockbackDist && !tgt.dead && !(tgt.unstoppableTimer && tgt.unstoppableTimer > 0)) {
          const ka = Math.atan2(p.vy, p.vx);
          tgt.pullStartX = tgt.x;
          tgt.pullStartY = tgt.y;
          tgt.pullEndX = clamp(tgt.x + Math.cos(ka) * p.knockbackDist, 95, world.arena.w - 95);
          tgt.pullEndY = clamp(tgt.y + Math.sin(ka) * p.knockbackDist, 95, world.arena.h - 95);
          tgt.pullT = 0.001;
          tgt.pullDur = 0.11;
        }
        if (p.lifestealPct && p.owner && !p.owner.dead && dealt > 0) {
          p.owner.hp = Math.min(p.owner.maxHp, p.owner.hp + Math.round(dealt * p.lifestealPct));
        }
        if (p.onHitReduceW && p.owner && !p.owner.dead) {
          p.owner.cds[1] = Math.max(0, p.owner.cds[1] - p.onHitReduceW);
          spawnFloater(world, p.owner.x, p.owner.y - 24, `✦ -${p.onHitReduceW.toFixed(1)}s HỒI [W]`, '#c4dcff', 13);
        }
        if (p.attachTether && p.owner && !p.owner.dead && !tgt.dead) {
          p.owner.venomTetherTarget = tgt;
          p.owner.venomTetherTimer = 2.2;
          p.owner.venomTetherTick = 0.2;
          spawnFloater(world, tgt.x, tgt.y - 32, '⛓ XÍCH BĂNG TẰM KHÓA HÚT!', '#5cf7cc', 15, true);
        }
        // Cưu Ma Trí W Chaining Golden Lotus Finger
        if (p.chainLeft && p.chainLeft > 0) {
          let nextTgt: Unit | null = null;
          let bestD = 320;
          for (let k = 0; k < targets.length; k++) {
            const cand = targets[k];
            if (cand.dead || cand.uid === tgt.uid || p.hitSet.has(cand.uid)) continue;
            const d = dist2D(tgt.x, tgt.y, cand.x, cand.y);
            if (d < bestD) {
              bestD = d;
              nextTgt = cand;
            }
          }
          if (nextTgt) {
            spawnEffect(world, { kind: 'lotus_chain', x1: tgt.x, y1: tgt.y - 18, x2: nextTgt.x, y2: nextTgt.y - 18, dur: 0.42 });
            dealDamage(world, save, cb, p.owner, nextTgt, Math.round(p.dmg * 0.85), {
              stun: p.stunDur,
              color: '#ffe16b',
            });
            p.chainLeft--;
          }
        }
        if (p.kind === 'meridian_laser' || p.kind === 'star_sword') {
          spawnEffect(world, { kind: 'beam_laser', x1: tgt.x - 24, y1: tgt.y - 24, x2: tgt.x + 24, y2: tgt.y + 24, color: p.color, width: 7, dur: 0.22 });
          spawnEffect(world, { kind: 'beam_laser', x1: tgt.x + 24, y1: tgt.y - 24, x2: tgt.x - 24, y2: tgt.y + 24, color: '#ffffff', width: 5, dur: 0.22 });
        }
        if (!p.pierce) {
          destroyed = true;
          break;
        }
      }
    }
    if (destroyed) world.projectiles.splice(i, 1);
  }
}

export function updateTelegraphs(world: WorldState, dt: number) {
  for (let i = world.telegraphs.length - 1; i >= 0; i--) {
    const tg = world.telegraphs[i];
    tg.t += dt;
    if (tg.t >= tg.dur) {
      world.telegraphs.splice(i, 1);
      if (tg.onTrigger) tg.onTrigger();
    }
  }
}

export function updateDecals(world: WorldState, save: SaveData, cb: CombatCallbacks, dt: number) {
  for (let i = world.decals.length - 1; i >= 0; i--) {
    const d = world.decals[i];
    d.t += dt;
    if (d.t >= d.dur) {
      // Bagua Decoy bursts into a slowing Bagua wave when it vanishes!
      if (d.kind === 'bagua_decoy' && d.owner && !d.owner.dead) {
        const owner = d.owner;
        const foes = d.team === 'player' ? world.enemies : world.player ? [world.player] : [];
        spawnEffect(world, { kind: 'shockwave', x: d.x, y: d.y, r0: 14, r1: 138, color: '#64ebff', width: 10, dur: 0.34 });
        spawnParticles(world, d.x, d.y - 18, 20, { color: ['#64ebff', '#ffffff', '#6ef5c8'], speedMin: 60, speedMax: 220 });
        foes.forEach((e) => {
          if (!e.dead && dist2D(d.x, d.y, e.x, e.y) <= 138 + e.radius) {
            e.slowTimer = Math.max(e.slowTimer, 1.4);
            dealDamage(world, save, cb, owner, e, owner.atk * 0.8, { color: '#78f0ff' });
          }
        });
      }
      world.decals.splice(i, 1);
      continue;
    }

    // Đoàn Dự [E] Bắc Minh Mê Vụ: Stepping inside his own Black Hole re-activates Stealth!
    if (
      d.kind === 'blackhole' &&
      d.owner &&
      d.owner.def.id === 'doan_du' &&
      !d.owner.dead &&
      !(d.owner.stealthLockout && d.owner.stealthLockout > 0)
    ) {
      if (dist2D(d.x, d.y, d.owner.x, d.owner.y) <= d.radius + 18) {
        const wasVisible = !(d.owner.stealthTimer && d.owner.stealthTimer > 0.15);
        d.owner.stealthTimer = Math.max(d.owner.stealthTimer || 0, 0.75);
        d.owner.stealthAmbushReady = true;
        if (wasVisible) {
          spawnFloater(world, d.owner.x, d.owner.y - 30, '☯ MÊ VỤ ẨN THÂN!', '#84f6ff', 14);
        }
      }
    }

    if (d.tickRate && d.owner) {
      d.tickTimer += dt;
      if (d.kind === 'blackhole' || d.kind === 'star_array') {
        const pullSpd = d.kind === 'blackhole' ? 185 : 110;
        const foes = d.team === 'player' ? world.enemies : world.player ? [world.player] : [];
        foes.forEach((e) => {
          if (e.dead) return;
          const dist = dist2D(d.x, d.y, e.x, e.y);
          if (dist <= d.radius + e.radius && dist > 16) {
            const a = angleTo(e.x, e.y, d.x, d.y);
            e.x += Math.cos(a) * pullSpd * dt;
            e.y += Math.sin(a) * pullSpd * dt;
          }
        });
      }
      if (d.tickTimer >= d.tickRate) {
        d.tickTimer = 0;
        const foes = d.team === 'player' ? world.enemies : world.player ? [world.player] : [];
        const owner = d.owner;

        // Bagua Decoy periodically fires a homing Lục Mạch sword at nearest visible foe!
        if (d.kind === 'bagua_decoy' && !owner.dead) {
          let best: Unit | null = null;
          let bestD = 540;
          for (let k = 0; k < foes.length; k++) {
            if (foes[k].dead || (foes[k].stealthTimer && foes[k].stealthTimer! > 0 && dist2D(d.x, d.y, foes[k].x, foes[k].y) > 120)) continue;
            const dist = dist2D(d.x, d.y, foes[k].x, foes[k].y);
            if (dist < bestD) {
              bestD = dist;
              best = foes[k];
            }
          }
          if (best) {
            const a = angleTo(d.x, d.y, best.x, best.y);
            d.facing = a;
            AudioFX.play('sword');
            world.projectiles.push({
              kind: 'meridian_laser',
              team: owner.team,
              owner,
              x: d.x + Math.cos(a) * 18,
              y: d.y + Math.sin(a) * 18,
              vx: Math.cos(a) * 980,
              vy: Math.sin(a) * 980,
              radius: 15,
              dmg: Math.round(owner.atk * 0.5),
              color: '#64ebff',
              len: 64,
              width: 10,
              life: 0.72,
              t: 0,
              pierce: false,
              homing: best,
              hitSet: new Set(),
              trail: [],
            });
          }
          continue;
        }

        foes.forEach((e) => {
          if (e.dead) return;
          if (dist2D(d.x, d.y, e.x, e.y) <= d.radius + e.radius * 0.7) {
            if (d.kind === 'blackhole') {
              dealDamage(world, save, cb, owner, e, owner.atk * 0.36, { color: '#78e8ff', silent: true });
              spawnEffect(world, { kind: 'pull_tether', x1: e.x, y1: e.y, x2: owner.x, y2: owner.y, color: '#68ecff', dur: 0.25 });
              if (!owner.dead) {
                owner.hp = Math.min(owner.maxHp, owner.hp + (owner.isPvp ? 14 : 20));
                owner.qi = Math.min(owner.maxQi, owner.qi + 6);
              }
            } else if (d.kind === 'crater' && owner.def.id === 'tieu_phong') {
              e.slowTimer = Math.max(e.slowTimer, 0.9);
              dealDamage(world, save, cb, owner, e, owner.atk * 0.2, { color: '#ff9638', silent: true, noCrit: true });
            } else if (d.kind === 'fire_pool') {
              dealDamage(world, save, cb, owner, e, owner.atk * 0.25, { color: '#ff8a38', silent: true, noCrit: true });
            } else if (d.kind === 'poison_pool') {
              dealDamage(world, save, cb, owner, e, owner.atk * 0.32, { color: '#58f092', silent: true, noCrit: true });
            } else if (d.kind === 'venom_frost_pool') {
              e.slowTimer = Math.max(e.slowTimer, 1.0);
              dealDamage(world, save, cb, owner, e, owner.atk * 0.22, {
                applyVenom: owner.def.id === 'du_than_chi',
                venomCount: 1,
                color: '#5cf7cc',
                silent: true,
                noCrit: true,
              });
            } else if (d.kind === 'star_array') {
              dealDamage(world, save, cb, owner, e, owner.atk * 0.28, {
                color: '#a8c4ff',
                silent: true,
                noCrit: true,
              });
            }
          }
        });
      }
    }
  }
}

export function updateEffectsAndParticles(world: WorldState, dt: number) {
  if (world.gpuShockwave) {
    world.gpuShockwave.t += dt;
    if (world.gpuShockwave.t >= world.gpuShockwave.dur) {
      world.gpuShockwave = null;
    }
  }
  const effects = world.effects;
  for (let i = effects.length - 1; i >= 0; i--) {
    const ef = effects[i];
    ef.t += dt;
    if (ef.t >= ef.dur) effects.splice(i, 1);
  }
  const pts = world.particles;
  const dragExp = dt * 60;
  for (let i = pts.length - 1; i >= 0; i--) {
    const pt = pts[i];
    pt.t += dt;
    if (pt.t >= pt.life) {
      // O(1) swap-pop avoids shifting hundreds of elements per frame
      const last = pts.length - 1;
      if (i !== last) pts[i] = pts[last];
      pts.pop();
      continue;
    }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    const damp = Math.pow(pt.drag, dragExp);
    pt.vx *= damp;
    pt.vy *= damp;
  }
  const floaters = world.floaters;
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.t += dt;
    f.y -= 36 * dt;
    if (f.t >= f.life) floaters.splice(i, 1);
  }
}

export function updateCamera(world: WorldState, viewW: number, viewH: number, dt: number) {
  let tx = world.arena.w * 0.5;
  let ty = world.arena.h * 0.5;
  if (world.mode === 'cutscene') {
    tx = world.arena.w * 0.5;
    ty = world.arena.h * 0.5 + 95;
    world.cam.targetZoom = 1.05;
  } else if (world.mode === 'demo' && world.player && world.boss) {
    tx = (world.player.x + world.boss.x) * 0.5 - 210;
    ty = (world.player.y + world.boss.y) * 0.5;
    world.cam.targetZoom = 0.96;
  } else if (world.pvp.active && world.pvp.mode === 'local' && world.pvp.p1Unit && world.pvp.p2Unit) {
    const p1 = world.pvp.p1Unit;
    const p2 = world.pvp.p2Unit;
    tx = (p1.x + p2.x) * 0.5;
    ty = (p1.y + p2.y) * 0.5;
    const dx = Math.abs(p1.x - p2.x) + 420;
    const dy = Math.abs(p1.y - p2.y) + 340;
    world.cam.targetZoom = clamp(Math.min(viewW / dx, viewH / dy), 0.72, 1.02);
  } else if (world.player && !world.player.dead) {
    tx = world.player.x + (world.mouse.wx - world.player.x) * 0.08;
    ty = world.player.y + (world.mouse.wy - world.player.y) * 0.08;
    world.cam.targetZoom = 1.0;
  }

  const halfW = (viewW * 0.5) / world.cam.zoom;
  const halfH = (viewH * 0.5) / world.cam.zoom;
  const minX = Math.min(world.arena.w * 0.5, halfW - 60);
  const maxX = Math.max(world.arena.w * 0.5, world.arena.w - halfW + 60);
  const minY = Math.min(world.arena.h * 0.5, halfH - 60);
  const maxY = Math.max(world.arena.h * 0.5, world.arena.h - halfH + 60);

  world.cam.x = lerp(world.cam.x, clamp(tx, minX, maxX), Math.min(1, dt * 7.5));
  world.cam.y = lerp(world.cam.y, clamp(ty, minY, maxY), Math.min(1, dt * 7.5));
  world.cam.zoom = lerp(world.cam.zoom, world.cam.targetZoom, Math.min(1, dt * 5));
}
