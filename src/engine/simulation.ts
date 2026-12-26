import { AudioFX } from '../audio/AudioFX';
import type { SaveData, Unit, WorldState } from '../types/game';
import { type CombatCallbacks, dealDamage, performBasicAttack } from './combat';
import { angleTo, clamp, dist2D, lerp } from './math';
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
  const spd = hero.speed * (hero.speedBoostTimer > 0 ? 1.35 : 1) * (hero.slowTimer > 0 ? 0.72 : 1);

  let kx = 0;
  let ky = 0;
  const allowArrowsForP1 = !(world.pvp.active && world.pvp.mode === 'local');
  if (allowArrowsForP1) {
    if (world.keys['ArrowUp']) ky -= 1;
    if (world.keys['ArrowDown']) ky += 1;
    if (world.keys['ArrowLeft']) kx -= 1;
    if (world.keys['ArrowRight']) kx += 1;
  }

  if (kx !== 0 || ky !== 0) {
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

  // Smart Auto-Attack (ON by default — strikes smoothly in both PvE & PvP without mashing left-click!)
  if (world.autoAttackOn && hero.aaTimer <= 0) {
    let nearest: Unit | null = null;
    let bestD = hero.range + 46;
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (e.dead) continue;
      const d = dist2D(hero.x, hero.y, e.x, e.y) - e.radius;
      if (d <= bestD) {
        bestD = d;
        nearest = e;
      }
    }
    if (nearest) performBasicAttack(world, save, cb, hero, nearest);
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
  for (let i = 0; i < 4; i++) if (u.cds[i] > 0) u.cds[i] = Math.max(0, u.cds[i] - dt);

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
    const slowMult = u.slowTimer > 0 && u.team === 'enemy' ? 0.65 : 1;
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

export function updateProjectiles(world: WorldState, save: SaveData, cb: CombatCallbacks, dt: number) {
  for (let i = world.projectiles.length - 1; i >= 0; i--) {
    const p = world.projectiles[i];
    p.t += dt;
    if (p.t >= p.life) {
      world.projectiles.splice(i, 1);
      continue;
    }

    if (p.homing && !p.homing.dead) {
      const desired = angleTo(p.x, p.y, p.homing.x, p.homing.y);
      const cur = Math.atan2(p.vy, p.vx);
      const spd = Math.hypot(p.vx, p.vy);
      const diff = Math.atan2(Math.sin(desired - cur), Math.cos(desired - cur));
      const nextA = cur + clamp(diff, -8 * dt, 8 * dt);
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
      const perp = (p.baseAngle ?? Math.atan2(p.vy, p.vx)) + Math.PI * 0.5;
      const wave = Math.sin(p.t * 16 + (p.seed || 0)) * 125;
      p.x += (p.vx + Math.cos(perp) * wave) * dt;
      p.y += (p.vy + Math.sin(perp) * wave) * dt;
      if (p.trail) {
        p.trail.unshift({ x: p.x, y: p.y });
        if (p.trail.length > 10) p.trail.pop();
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

    if (p.x < 40 || p.x > world.arena.w - 40 || p.y < 40 || p.y > world.arena.h - 40) {
      world.projectiles.splice(i, 1);
      continue;
    }

    const targets = p.team === 'player' ? world.enemies : world.player ? [world.player] : [];
    let destroyed = false;
    for (let j = 0; j < targets.length; j++) {
      const tgt = targets[j];
      if (tgt.dead || p.hitSet.has(tgt.uid)) continue;
      if (dist2D(p.x, p.y, tgt.x, tgt.y) <= p.radius + tgt.radius) {
        if (tgt.reflectTimer > 0 && !p.reflected && !p.isUlt && p.kind !== 'dragon_ult') {
          p.reflected = true;
          p.team = tgt.team;
          p.owner = tgt;
          p.vx = -p.vx * 1.18;
          p.vy = -p.vy * 1.18;
          p.dmg = Math.round(p.dmg * (tgt.team === 'player' ? 2.1 : 0.35));
          p.color = tgt.def.id === 'mo_dung_phuc' ? '#a8c4ff' : tgt.team === 'player' ? '#6ef7cc' : '#a8c8ff';
          p.hitSet.clear();
          p.life = p.t + 0.9;
          if (tgt.def.id === 'mo_dung_phuc') {
            tgt.starStacks = Math.min(3, (tgt.starStacks || 0) + 1);
            tgt.cds[0] = Math.max(0, tgt.cds[0] - 0.8);
          }
          if (!tgt.lastReflectPop || world.time - tgt.lastReflectPop > 0.45) {
            tgt.lastReflectPop = world.time;
            AudioFX.play('mdp_e');
            spawnEffect(world, { kind: 'shockwave', x: tgt.x, y: tgt.y, r0: 15, r1: 95, color: p.color, dur: 0.32 });
            spawnFloater(
              world,
              tgt.x,
              tgt.y - 12,
              tgt.def.id === 'mo_dung_phuc' ? '🪞 ĐẨU CHUYỂN TINH DI!' : '☯ PHẢN ĐÒN!',
              p.color,
              17,
              true
            );
          }
          break;
        }
        p.hitSet.add(tgt.uid);
        dealDamage(world, save, cb, p.owner, tgt, p.dmg, {
          applyDragon: p.applyDragon,
          dragonCount: p.dragonCount || 1,
          applyIce: p.applyIce,
          iceCount: p.iceCount || 1,
          applyStar: p.applyStar,
          applyVenom: p.applyVenom,
          venomCount: p.venomCount || 1,
          sparkColor: p.color,
          volleyId: p.volleyId,
        });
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
      world.decals.splice(i, 1);
      continue;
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
        foes.forEach((e) => {
          if (e.dead) return;
          if (dist2D(d.x, d.y, e.x, e.y) <= d.radius + e.radius * 0.7) {
            if (d.kind === 'blackhole') {
              dealDamage(world, save, cb, owner, e, owner.atk * 0.34, { color: '#78e8ff', silent: true });
              spawnEffect(world, { kind: 'pull_tether', x1: e.x, y1: e.y, x2: owner.x, y2: owner.y, color: '#68ecff', dur: 0.25 });
              if (!owner.dead) {
                owner.hp = Math.min(owner.maxHp, owner.hp + 22);
                owner.qi = Math.min(owner.maxQi, owner.qi + 6);
              }
            } else if (d.kind === 'fire_pool') {
              dealDamage(world, save, cb, owner, e, owner.atk * 0.22, { color: '#ff8a38', silent: true, noCrit: true });
            } else if (d.kind === 'poison_pool') {
              dealDamage(world, save, cb, owner, e, owner.atk * 0.35, { color: '#58f092', silent: true, noCrit: true });
            } else if (d.kind === 'venom_frost_pool') {
              e.slowTimer = Math.max(e.slowTimer, 1.1);
              dealDamage(world, save, cb, owner, e, owner.atk * 0.34, {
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
