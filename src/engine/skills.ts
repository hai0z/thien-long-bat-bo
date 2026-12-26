import { AudioFX } from '../audio/AudioFX';
import { SHAOLIN_72 } from '../data/champions';
import type { SaveData, SkillDef, Unit, Vec2, WorldState } from '../types/game';
import { type CombatCallbacks, dealDamage } from './combat';
import { angleTo, clamp, dist2D, lerp } from './math';
import { getMeridianStats } from './save';
import { addScreenJuice, spawnDecal, spawnEffect, spawnFloater, spawnParticles, triggerGpuShockwave } from './world';

export interface SkillContext {
  world: WorldState;
  save: SaveData;
  cb: CombatCallbacks;
  screenToWorld: (sx: number, sy: number) => Vec2;
}

export function getAimPoint(
  ctx: SkillContext,
  hero: Unit,
  sk: SkillDef | null,
  fromHudClick = false,
  overrideAim: Vec2 | null = null
) {
  const { world } = ctx;
  if (!overrideAim && hero === world.player) {
    const mw = ctx.screenToWorld(world.mouse.sx, world.mouse.sy);
    world.mouse.wx = mw.x;
    world.mouse.wy = mw.y;
  }
  let tx = overrideAim ? overrideAim.x : world.mouse.wx;
  let ty = overrideAim ? overrideAim.y : world.mouse.wy;
  const foes = hero.team === 'player' ? world.enemies : world.player ? [world.player] : [];
  const aliveEnemies = foes.filter((e) => !e.dead);

  if (fromHudClick && aliveEnemies.length > 0) {
    let best = aliveEnemies[0];
    let bestD = Infinity;
    aliveEnemies.forEach((e) => {
      const d = dist2D(hero.x, hero.y, e.x, e.y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    });
    tx = best.x;
    ty = best.y;
  } else if (!overrideAim && (!sk || sk.aim !== 'dash') && aliveEnemies.length > 0) {
    let snap: Unit | null = null;
    let snapD = 22;
    aliveEnemies.forEach((e) => {
      const d = dist2D(tx, ty, e.x, e.y);
      if (d < snapD) {
        snapD = d;
        snap = e;
      }
    });
    if (snap) {
      tx = (snap as Unit).x;
      ty = (snap as Unit).y;
    }
  }

  const dx = tx - hero.x;
  const dy = ty - hero.y;
  const ang = Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01 ? hero.facing : Math.atan2(dy, dx);
  const maxR = sk ? sk.range || 450 : 450;
  const d = Math.min(maxR, Math.hypot(dx, dy));
  return {
    x: clamp(hero.x + Math.cos(ang) * d, 95, world.arena.w - 95),
    y: clamp(hero.y + Math.sin(ang) * d, 95, world.arena.h - 95),
    angle: ang,
    dist: d,
  };
}

export function spawnDragonProjectile(
  world: WorldState,
  owner: Unit,
  x: number,
  y: number,
  angle: number,
  isUlt = false,
  volleyId: string | null = null
) {
  const segCount = isUlt ? 26 : 15;
  const segs: Vec2[] = [];
  for (let i = 0; i < segCount; i++) {
    segs.push({ x: x - Math.cos(angle) * i * 11, y: y - Math.sin(angle) * i * 11 });
  }
  const spd = isUlt ? 640 : 710;
  world.projectiles.push({
    kind: isUlt ? 'dragon_ult' : 'dragon_q',
    team: owner.team,
    owner,
    isUlt,
    volleyId,
    x,
    y,
    baseAngle: angle,
    vx: Math.cos(angle) * spd,
    vy: Math.sin(angle) * spd,
    speed: spd,
    radius: isUlt ? 48 : 34,
    dmg: Math.round(owner.atk * (isUlt ? 2.05 : 1.5)),
    color: '#ffb838',
    lightR: isUlt ? 115 : 80,
    life: isUlt ? 1.25 : 0.72,
    t: 0,
    pierce: true,
    hitSet: new Set(),
    applyDragon: true,
    dragonCount: isUlt ? 2 : 1,
    segs,
    seed: Math.random() * 12,
    fireTimer: 0,
  });
}

export function castSkill(
  ctx: SkillContext,
  hero: Unit | null,
  idx: number,
  fromHudClick = false,
  overrideAim: Vec2 | null = null
): boolean {
  const { world, save, cb } = ctx;
  if (!hero || hero.dead || !hero.def.skills || !hero.def.skills[idx]) return false;
  if (hero.stunTimer > 0 || hero.freezeTimer > 0 || hero.jumpT > 0 || hero.dashT > 0) return false;
  const sk = hero.def.skills[idx];
  if (hero.cds[idx] > 0) return false;
  if (hero.qi < sk.qi) {
    if (hero === world.player && world.mode === 'play') {
      spawnFloater(world, hero.x, hero.y - 10, 'Thiếu Nội Lực!', '#7ce0ff', 14);
    }
    return false;
  }

  // Zero-delay responsiveness: W / dashes immediately cancel hitstop & auto-attack backswing!
  if (idx === 1 || sk.aim === 'dash' || sk.aim === 'self') {
    world.hitstop = 0;
    hero.aaTimer = Math.min(hero.aaTimer, 0.08);
  }

  const ms = !hero.isPvp && hero.team === 'player' ? getMeridianStats(save) : { cdMult: 1 };
  hero.qi = Math.max(0, hero.qi - sk.qi);
  hero.cds[idx] = sk.cd * ms.cdMult;
  hero.attackAnim = 1.0;
  hero.castPose = 0.42;
  hero.castSkill = sk.key;

  if (hero.def.id === 'doan_du') hero.empNextAA = true;
  let empMult = 1.0;
  if (hero.def.id === 'cuu_ma_tri') {
    hero.shaolinIdx = (hero.shaolinIdx + 1) % SHAOLIN_72.length;
    hero.shaolinCount++;
    const art = SHAOLIN_72[hero.shaolinIdx];
    if (hero.shaolinCount % 3 === 0) {
      empMult = 1.32;
      AudioFX.play('bell');
      spawnEffect(world, { kind: 'seal_stamp', x: hero.x, y: hero.y - 35, text: art.short, color: '#ffe16b', dur: 0.8 });
      spawnFloater(world, hero.x, hero.y - 45, `★ ${art.name.toUpperCase()} (+32%)!`, '#ffe16b', 16, true);
    } else if (hero === world.player && world.mode === 'play') {
      spawnFloater(world, hero.x, hero.y - 35, `${art.hanzi} • ${art.name}`, art.color, 13);
    }
  }

  const aim = getAimPoint(ctx, hero, sk, fromHudClick, overrideAim);
  hero.facing = aim.angle;
  const foes = hero.team === 'player' ? world.enemies : world.player ? [world.player] : [];
  const volleyId = sk.kind + '_' + Math.random().toString(36).slice(2, 7);

  if (idx === 3 && (hero === world.player || hero.isPvp)) {
    cb.onAnnounce(
      hero.isPvp ? `${hero.name.toUpperCase()} • CHIÊU CUỐI [R]` : 'TUYỆT HỌC TRẤN THẾ • CHIÊU CUỐI [R]',
      sk.name.toUpperCase(),
      sk.quote || '',
      1.9
    );
    addScreenJuice(world, 0.55, 0.055, hero.def.col.aura, 0.28);
    triggerGpuShockwave(world, hero.x, hero.y, { dur: 0.72, amplitude: 22, wavelength: 140, speed: 620 });
    world.cam.targetZoom = 1.05;
    world.delayedActions.push({
      t: 0.65,
      fn: () => {
        world.cam.targetZoom = 1.0;
      },
    });
  }

  switch (sk.kind) {
    /* ================= TIÊU PHONG ================= */
    case 'tp_q': {
      AudioFX.play('tp_q');
      hero.dashStartX = hero.x;
      hero.dashStartY = hero.y;
      hero.dashEndX = clamp(hero.x + Math.cos(aim.angle) * 86, 95, world.arena.w - 95);
      hero.dashEndY = clamp(hero.y + Math.sin(aim.angle) * 86, 95, world.arena.h - 95);
      hero.dashT = 0.001;
      hero.dashDur = 0.09;
      spawnDragonProjectile(world, hero, hero.x + Math.cos(aim.angle) * 28, hero.y + Math.sin(aim.angle) * 28, aim.angle, false);
      spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 10, r1: 82, color: '#ffca4a', dur: 0.3 });
      addScreenJuice(world, 0.24);
      break;
    }
    case 'tp_w': {
      AudioFX.play('tp_w');
      hero.shield = Math.min(hero.maxHp * 0.55, hero.shield + 420);
      hero.shieldTimer = 4.4;
      spawnEffect(world, {
        kind: 'slash_arc',
        x: hero.x,
        y: hero.y,
        angle: aim.angle,
        radius: 205,
        sweep: 1.85,
        width: 22,
        color: '#ffcf54',
        dur: 0.28,
      });
      spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 18, r1: 365, color: '#ffcf54', width: 10, dur: 0.32 });
      spawnFloater(world, hero.x, hero.y - 25, '+420 GIÁP HÀO KHÍ', '#fff6cc', 15);
      const pullX = clamp(hero.x + Math.cos(aim.angle) * 76, 100, world.arena.w - 100);
      const pullY = clamp(hero.y + Math.sin(aim.angle) * 76, 100, world.arena.h - 100);
      foes.forEach((e) => {
        if (e.dead) return;
        const d = dist2D(hero.x, hero.y, e.x, e.y);
        const aDiff = Math.abs(
          Math.atan2(
            Math.sin(angleTo(hero.x, hero.y, e.x, e.y) - aim.angle),
            Math.cos(angleTo(hero.x, hero.y, e.x, e.y) - aim.angle)
          )
        );
        if (d <= 395 && (aDiff <= 1.08 || d < 135)) {
          spawnEffect(world, { kind: 'pull_tether', x1: hero.x, y1: hero.y, x2: e.x, y2: e.y, color: '#ffe16b', dur: 0.38 });
          e.pullStartX = e.x;
          e.pullStartY = e.y;
          e.pullEndX = clamp(pullX + (Math.random() - 0.5) * 28, 98, world.arena.w - 98);
          e.pullEndY = clamp(pullY + (Math.random() - 0.5) * 28, 98, world.arena.h - 98);
          e.pullT = 0.001;
          e.pullDur = 0.11;
          dealDamage(world, save, cb, hero, e, hero.atk * 1.45, { stun: 1.1, applyDragon: true, color: '#ffda5e' });
        }
      });
      addScreenJuice(world, 0.3);
      break;
    }
    case 'tp_e': {
      AudioFX.play('dd_w');
      hero.jumpStartX = hero.x;
      hero.jumpStartY = hero.y;
      hero.jumpEndX = aim.x;
      hero.jumpEndY = aim.y;
      hero.jumpT = 0.001;
      hero.jumpDur = 0.34;
      hero.invulnTimer = Math.max(hero.invulnTimer, 0.36);
      hero.moveTarget = null;
      hero.jumpOnLand = () => {
        AudioFX.play('tp_e');
        addScreenJuice(world, 0.5, 0.045, '#ffbe42', 0.18);
        triggerGpuShockwave(world, hero.x, hero.y, { dur: 0.55, amplitude: 18, wavelength: 120, speed: 540 });
        spawnDecal(world, { kind: 'crater', x: hero.x, y: hero.y, radius: 175, dur: 4.5 });
        spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 20, r1: 190, color: '#ffbd38', width: 18, fill: true, dur: 0.42 });
        spawnEffect(world, { kind: 'seal_stamp', x: hero.x, y: hero.y, text: '龍', color: '#ffdf6b', dur: 0.7 });
        spawnParticles(world, hero.x, hero.y, 48, { color: ['#fff5bd', '#ffbe38', '#ff641c'], speedMin: 90, speedMax: 360, sizeMax: 7 });
        foes.forEach((e) => {
          if (!e.dead && dist2D(hero.x, hero.y, e.x, e.y) <= 190 + e.radius) {
            dealDamage(world, save, cb, hero, e, hero.atk * 1.92, { stun: 1.0, applyDragon: true, dragonCount: 2, color: '#ffcf48' });
          }
        });
      };
      break;
    }
    case 'tp_r': {
      AudioFX.play('tp_r');
      spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 15, r1: 240, color: '#ffb838', width: 20, dur: 0.55 });
      spawnEffect(world, { kind: 'seal_stamp', x: hero.x, y: hero.y - 30, text: '降龍', color: '#ffe578', dur: 1.1 });
      const offsets = [-0.44, -0.22, 0, 0.22, 0.44];
      offsets.forEach((off, k) => {
        world.delayedActions.push({
          t: k * 0.06,
          fn: () => {
            if (hero.dead) return;
            AudioFX.play('flame');
            spawnDragonProjectile(
              world,
              hero,
              hero.x + Math.cos(aim.angle + off) * 34,
              hero.y + Math.sin(aim.angle + off) * 34,
              aim.angle + off,
              true,
              volleyId
            );
            addScreenJuice(world, 0.32);
          },
        });
      });
      break;
    }

    /* ================= ĐOÀN DỰ ================= */
    case 'dd_q': {
      AudioFX.play('dd_q');
      const fireLaser = (col: string, delay: number) => {
        world.delayedActions.push({
          t: delay,
          fn: () => {
            if (hero.dead) return;
            if (delay > 0) AudioFX.play('sword');
            world.projectiles.push({
              kind: 'meridian_laser',
              team: hero.team,
              owner: hero,
              x: hero.x + Math.cos(aim.angle) * 28,
              y: hero.y + Math.sin(aim.angle) * 28,
              vx: Math.cos(aim.angle) * 1140,
              vy: Math.sin(aim.angle) * 1140,
              radius: 20,
              dmg: Math.round(hero.atk * 0.92),
              color: col,
              len: 92,
              width: 13,
              life: 0.6,
              t: 0,
              pierce: true,
              hitSet: new Set(),
              trail: [],
            });
          },
        });
      };
      fireLaser('#ff5268', 0);
      fireLaser('#52e0ff', 0.1);
      break;
    }
    case 'dd_w': {
      AudioFX.play('dd_w');
      const ox = hero.x;
      const oy = hero.y;
      const dashDist = Math.max(175, Math.min(330, aim.dist));
      const nx = clamp(ox + Math.cos(aim.angle) * dashDist, 95, world.arena.w - 95);
      const ny = clamp(oy + Math.sin(aim.angle) * dashDist, 95, world.arena.h - 95);
      spawnDecal(world, { kind: 'bagua', x: ox, y: oy, radius: 74, dur: 2.2 });
      for (let i = 1; i <= 4; i++) {
        const f = i / 5;
        spawnEffect(world, {
          kind: 'afterimage',
          x: lerp(ox, nx, f),
          y: lerp(oy, ny, f),
          charId: hero.def.id,
          facing: aim.angle,
          color: '#64ebff',
          dur: 0.42,
        });
      }
      hero.dashStartX = ox;
      hero.dashStartY = oy;
      hero.dashEndX = nx;
      hero.dashEndY = ny;
      hero.dashT = 0.001;
      hero.dashDur = 0.11;
      hero.invulnTimer = Math.max(hero.invulnTimer, 0.36);
      hero.perfectDodgeTimer = Math.max(hero.perfectDodgeTimer, 0.25);
      hero.moveTarget = null;
      spawnDecal(world, { kind: 'bagua', x: nx, y: ny, radius: 70, dur: 2.0 });
      spawnParticles(world, nx, ny, 26, { color: ['#64ebff', '#ffffff', '#6ef5c8'], speedMin: 70, speedMax: 240 });

      const cols = ['#ff5268', '#ffe84f', '#52e0ff', '#c278ff'];
      const alive = foes.filter((e) => !e.dead);
      for (let i = 0; i < 4; i++) {
        const tgt = alive.length > 0 ? alive[i % alive.length] : null;
        const a = tgt ? angleTo(nx, ny, tgt.x, tgt.y) + (Math.random() - 0.5) * 0.18 : aim.angle + (i - 1.5) * 0.35;
        world.projectiles.push({
          kind: 'meridian_laser',
          team: hero.team,
          owner: hero,
          volleyId,
          x: nx,
          y: ny,
          vx: Math.cos(a) * 960,
          vy: Math.sin(a) * 960,
          radius: 15,
          dmg: Math.round(hero.atk * 0.52),
          color: cols[i],
          len: 60,
          width: 10,
          life: 0.72,
          t: 0,
          pierce: false,
          homing: tgt,
          hitSet: new Set(),
          trail: [],
        });
      }
      break;
    }
    case 'dd_e': {
      AudioFX.play('dd_e');
      spawnDecal(world, {
        kind: 'blackhole',
        team: hero.team,
        owner: hero,
        x: aim.x,
        y: aim.y,
        radius: 180,
        dur: 2.6,
        tickRate: 0.36,
      });
      spawnEffect(world, { kind: 'shockwave', x: aim.x, y: aim.y, r0: 180, r1: 20, color: '#64e3ff', width: 10, dur: 0.4 });
      break;
    }
    case 'dd_r': {
      AudioFX.play('dd_r');
      const cx = aim.x;
      const cy = aim.y;
      const rad = 260;
      spawnDecal(world, { kind: 'hex_array', x: cx, y: cy, radius: rad, dur: 2.3 });
      const cols = ['#ff4f5e', '#ffae38', '#ffe84f', '#4ef29c', '#4fd8ff', '#c278ff'];

      for (let b = 0; b < 36; b++) {
        world.delayedActions.push({
          t: b * 0.038,
          fn: () => {
            const a1 = Math.random() * Math.PI * 2;
            const a2 = a1 + Math.PI + (Math.random() - 0.5) * 0.85;
            const x1 = cx + Math.cos(a1) * rad * 1.05;
            const y1 = cy + Math.sin(a1) * rad * 1.05;
            const x2 = cx + Math.cos(a2) * rad * 1.05;
            const y2 = cy + Math.sin(a2) * rad * 1.05;
            const col = cols[b % 6];
            spawnEffect(world, { kind: 'beam_laser', x1, y1, x2, y2, color: col, width: 15, dur: 0.28 });
            if (b % 3 === 0) {
              AudioFX.play('sword');
              addScreenJuice(world, 0.18);
              spawnParticles(world, cx + (Math.random() - 0.5) * rad, cy + (Math.random() - 0.5) * rad, 12, {
                color: [col, '#ffffff'],
                shape: 'spark',
                speedMax: 290,
              });
              foes.forEach((e) => {
                if (!e.dead && dist2D(cx, cy, e.x, e.y) <= rad + e.radius) {
                  dealDamage(world, save, cb, hero, e, hero.atk * 0.28, { color: col, sparkColor: col, silent: true });
                }
              });
            }
          },
        });
      }
      world.delayedActions.push({
        t: 1.48,
        fn: () => {
          AudioFX.play('crit');
          addScreenJuice(world, 0.6, 0.055, '#8cf0ff', 0.3);
          triggerGpuShockwave(world, cx, cy, { dur: 0.65, amplitude: 22, wavelength: 140, speed: 620 });
          spawnEffect(world, { kind: 'shockwave', x: cx, y: cy, r0: 20, r1: rad * 1.15, color: '#78e8ff', width: 20, fill: true, dur: 0.45 });
          spawnEffect(world, { kind: 'seal_stamp', x: cx, y: cy, text: '六脈', color: '#baf6ff', dur: 0.9 });
          foes.forEach((e) => {
            if (!e.dead && dist2D(cx, cy, e.x, e.y) <= rad + e.radius) {
              dealDamage(world, save, cb, hero, e, hero.atk * 1.5, { color: '#78e8ff' });
            }
          });
        },
      });
      break;
    }

    /* ================= HƯ TRÚC ================= */
    case 'ht_q': {
      AudioFX.play('ht_q');
      const spread = [-0.34, -0.17, 0, 0.17, 0.34];
      spread.forEach((off) => {
        const a = aim.angle + off;
        world.projectiles.push({
          kind: 'ice_talisman',
          team: hero.team,
          owner: hero,
          volleyId,
          x: hero.x + Math.cos(a) * 24,
          y: hero.y + Math.sin(a) * 24,
          vx: Math.cos(a) * 820,
          vy: Math.sin(a) * 820,
          radius: 21,
          dmg: Math.round(hero.atk * 0.98),
          color: '#7ef4ff',
          life: 0.72,
          t: 0,
          pierce: true,
          hitSet: new Set(),
          applyIce: true,
          iceCount: 2,
          seed: Math.random() * 10,
        });
      });
      break;
    }
    case 'ht_w': {
      AudioFX.play('ht_w');
      const healAmt = Math.round(hero.maxHp * 0.14);
      hero.hp = Math.min(hero.maxHp, hero.hp + healAmt);
      hero.shield = Math.min(hero.maxHp * 0.55, hero.shield + 360);
      hero.shieldTimer = 4.2;
      hero.reflectTimer = 2.2;
      spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 15, r1: 225, color: '#68f2c8', width: 16, fill: true, dur: 0.42 });
      spawnFloater(world, hero.x, hero.y - 24, `+${healAmt} HP • PHẢN ĐÒN!`, '#7df7ce', 17, true);
      foes.forEach((e) => {
        if (!e.dead && dist2D(hero.x, hero.y, e.x, e.y) <= 225 + e.radius) {
          const a = angleTo(hero.x, hero.y, e.x, e.y);
          e.pullStartX = e.x;
          e.pullStartY = e.y;
          e.pullEndX = clamp(e.x + Math.cos(a) * 125, 95, world.arena.w - 95);
          e.pullEndY = clamp(e.y + Math.sin(a) * 125, 95, world.arena.h - 95);
          e.pullT = 0.001;
          e.pullDur = 0.12;
          dealDamage(world, save, cb, hero, e, hero.atk * 1.3, { applyIce: true, color: '#78f5cf' });
        }
      });
      break;
    }
    case 'ht_e': {
      AudioFX.play('ht_e');
      const cx = aim.x;
      const cy = aim.y;
      const rad = 185;
      spawnDecal(world, { kind: 'ice_vortex', x: cx, y: cy, radius: rad, dur: 2.0 });
      spawnEffect(world, { kind: 'shockwave', x: cx, y: cy, r0: 16, r1: rad, color: '#8af6ff', width: 14, dur: 0.42 });
      spawnParticles(world, cx, cy, 38, { color: ['#9ef8ff', '#ffffff', '#68f2c8'], speedMin: 60, speedMax: 280 });
      foes.forEach((e) => {
        if (!e.dead && dist2D(cx, cy, e.x, e.y) <= rad + e.radius) {
          dealDamage(world, save, cb, hero, e, hero.atk * 1.78, { freeze: 1.25, applyIce: true, iceCount: 2, color: '#9cf8ff' });
        }
      });
      addScreenJuice(world, 0.28);
      break;
    }
    case 'ht_r': {
      AudioFX.play('ht_r');
      const cx = aim.x;
      const cy = aim.y;
      const rad = 275;
      spawnEffect(world, { kind: 'taiji_collide', x: cx, y: cy, radius: rad, dur: 1.15 });
      world.delayedActions.push({
        t: 0.58,
        fn: () => {
          AudioFX.play('ht_e');
          addScreenJuice(world, 0.68, 0.065, '#8ef5ff', 0.34);
          triggerGpuShockwave(world, cx, cy, { dur: 0.72, amplitude: 24, wavelength: 150, speed: 640 });
          spawnEffect(world, { kind: 'shockwave', x: cx, y: cy, r0: 25, r1: rad * 1.2, color: '#ff7038', width: 22, dur: 0.5 });
          spawnEffect(world, { kind: 'shockwave', x: cx, y: cy, r0: 10, r1: rad * 0.95, color: '#6ef2ff', width: 16, dur: 0.45 });
          spawnEffect(world, { kind: 'seal_stamp', x: cx, y: cy, text: '太極', color: '#fff3c2', dur: 1.0 });
          spawnParticles(world, cx, cy, 78, { color: ['#ff6833', '#6ef2ff', '#ffffff', '#ffe078'], speedMin: 110, speedMax: 440, sizeMax: 8 });
          foes.forEach((e) => {
            if (e.dead) return;
            const inArea = dist2D(cx, cy, e.x, e.y) <= rad + e.radius;
            const stacks = e.iceStacks || 0;
            if (inArea) {
              dealDamage(world, save, cb, hero, e, hero.atk * 2.2, { freeze: 1.1, color: '#ff9457' });
            }
            if (stacks > 0 && (inArea || dist2D(cx, cy, e.x, e.y) <= rad * 1.7)) {
              e.iceStacks = 0;
              spawnEffect(world, { kind: 'ice_pillar', layer: 'sorted', x: e.x, y: e.y, dur: 1.05 });
              const shatter = Math.round(hero.atk * (0.58 * stacks));
              dealDamage(world, save, cb, hero, e, shatter, { color: '#9cfaff' });
              spawnFloater(world, e.x, e.y - 42, `KÍCH NỔ ${stacks} SINH TỬ PHÙ!`, '#9cfaff', 17, true);
            }
          });
        },
      });
      break;
    }

    /* ================= CƯU MA TRÍ ================= */
    case 'cmt_q': {
      AudioFX.play('cmt_q');
      const art = SHAOLIN_72[hero.shaolinIdx % SHAOLIN_72.length];
      [-0.1, 0, 0.1].forEach((off, k) => {
        world.delayedActions.push({
          t: k * 0.055,
          fn: () => {
            if (hero.dead) return;
            const a = aim.angle + off;
            world.projectiles.push({
              kind: 'shaolin_finger',
              team: hero.team,
              owner: hero,
              volleyId,
              x: hero.x + Math.cos(a) * 28,
              y: hero.y + Math.sin(a) * 28,
              vx: Math.cos(a) * 1020,
              vy: Math.sin(a) * 1020,
              radius: 19,
              dmg: Math.round(hero.atk * 0.78 * empMult),
              color: art.color,
              hanzi: art.short,
              life: 0.65,
              t: 0,
              pierce: true,
              hitSet: new Set(),
            });
          },
        });
      });
      break;
    }
    case 'cmt_w': {
      AudioFX.play('cmt_w');
      spawnEffect(world, { kind: 'slash_arc', x: hero.x, y: hero.y, angle: aim.angle, radius: 75, sweep: 1.9, width: 16, color: '#ff7b24', dur: 0.22 });
      [-0.28, 0, 0.28].forEach((off) => {
        const a = aim.angle + off;
        world.projectiles.push({
          kind: 'flame_blade',
          team: hero.team,
          owner: hero,
          volleyId,
          x: hero.x + Math.cos(a) * 32,
          y: hero.y + Math.sin(a) * 32,
          vx: Math.cos(a) * 760,
          vy: Math.sin(a) * 760,
          radius: 38,
          bladeR: 50,
          dmg: Math.round(hero.atk * 1.12 * empMult),
          color: '#ff6e24',
          lightR: 92,
          life: 0.7,
          t: 0,
          pierce: true,
          hitSet: new Set(),
          fireTimer: 0,
        });
      });
      addScreenJuice(world, 0.28);
      break;
    }
    case 'cmt_e': {
      AudioFX.play('cmt_e');
      const cx = aim.x;
      const cy = aim.y;
      const rad = 180;
      spawnEffect(world, { kind: 'buddha_palm', x: cx, y: cy, radius: rad, dur: 1.05 });
      world.delayedActions.push({
        t: 0.56,
        fn: () => {
          AudioFX.play('tp_e');
          addScreenJuice(world, 0.56, 0.05, '#ffcf54', 0.22);
          triggerGpuShockwave(world, cx, cy, { dur: 0.6, amplitude: 20, wavelength: 130, speed: 560 });
          spawnDecal(world, { kind: 'crater', x: cx, y: cy, radius: rad * 0.95, dur: 4.0 });
          spawnEffect(world, { kind: 'shockwave', x: cx, y: cy, r0: 20, r1: rad * 1.15, color: '#ffcf54', width: 20, fill: true, dur: 0.45 });
          spawnParticles(world, cx, cy, 52, { color: ['#fff5bd', '#ffbe38', '#ff641c'], speedMin: 100, speedMax: 380, sizeMax: 7 });
          foes.forEach((e) => {
            if (!e.dead && dist2D(cx, cy, e.x, e.y) <= rad + e.radius) {
              dealDamage(world, save, cb, hero, e, hero.atk * 1.85 * empMult, { stun: 1.0, color: '#ffd966' });
            }
          });
        },
      });
      break;
    }
    case 'cmt_r': {
      AudioFX.play('cmt_r');
      const cx = aim.x;
      const cy = aim.y;
      const rad = 285;
      const palmVolley = volleyId + '_p';
      spawnDecal(world, { kind: 'dharma_mandala', x: cx, y: cy, radius: rad, dur: 3.0 });
      spawnEffect(world, { kind: 'seal_stamp', x: cx, y: cy - 30, text: '七十二', color: '#ffe578', dur: 1.1 });

      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        world.projectiles.push({
          kind: 'flame_blade',
          team: hero.team,
          owner: hero,
          isUlt: true,
          volleyId,
          x: cx + Math.cos(a) * 35,
          y: cy + Math.sin(a) * 35,
          vx: Math.cos(a) * 620,
          vy: Math.sin(a) * 620,
          radius: 34,
          bladeR: 44,
          dmg: Math.round(hero.atk * 0.9 * empMult),
          color: '#ff6e24',
          lightR: 85,
          life: 0.78,
          t: 0,
          pierce: true,
          hitSet: new Set(),
          fireTimer: 0,
        });
      }
      const palmPts = [
        { x: cx, y: cy, delay: 0.05 },
        { x: cx - 125, y: cy - 60, delay: 0.35 },
        { x: cx + 125, y: cy + 60, delay: 0.65 },
      ];
      palmPts.forEach((pt) => {
        world.delayedActions.push({
          t: pt.delay,
          fn: () => {
            spawnEffect(world, { kind: 'buddha_palm', x: pt.x, y: pt.y, radius: 170, dur: 1.0 });
            world.delayedActions.push({
              t: 0.5,
              fn: () => {
                AudioFX.play('cmt_e');
                addScreenJuice(world, 0.45, 0.035, '#ffcf54', 0.16);
                triggerGpuShockwave(world, pt.x, pt.y, { dur: 0.5, amplitude: 16, wavelength: 120, speed: 540 });
                spawnEffect(world, { kind: 'shockwave', x: pt.x, y: pt.y, r0: 15, r1: 190, color: '#ffcf54', width: 18, dur: 0.42 });
                foes.forEach((e) => {
                  if (!e.dead && dist2D(pt.x, pt.y, e.x, e.y) <= 190 + e.radius) {
                    dealDamage(world, save, cb, hero, e, hero.atk * 1.25 * empMult, {
                      stun: 0.75,
                      color: '#ffcf54',
                      volleyId: palmVolley,
                    });
                  }
                });
              },
            });
          },
        });
      });
      break;
    }

    /* ================= MỘ DUNG PHỤC ================= */
    case 'mdp_q': {
      AudioFX.play('mdp_q');
      const perp = aim.angle + Math.PI * 0.5;
      [-22, 0, 22].forEach((offset, k) => {
        world.delayedActions.push({
          t: k * 0.04,
          fn: () => {
            if (hero.dead) return;
            const a = aim.angle + (k - 1) * 0.055;
            world.projectiles.push({
              kind: 'star_sword',
              team: hero.team,
              owner: hero,
              volleyId,
              x: hero.x + Math.cos(a) * 28 + Math.cos(perp) * offset,
              y: hero.y + Math.sin(a) * 28 + Math.sin(perp) * offset,
              vx: Math.cos(a) * 1040,
              vy: Math.sin(a) * 1040,
              radius: 19,
              dmg: Math.round(hero.atk * 0.88),
              color: k === 1 ? '#e4eeff' : '#8ea8ff',
              len: 88,
              width: 12,
              lightR: 92,
              life: 0.62,
              t: 0,
              pierce: true,
              hitSet: new Set(),
              applyStar: true,
              seed: Math.random() * 10,
            });
          },
        });
      });
      break;
    }
    case 'mdp_w': {
      AudioFX.play('mdp_w');
      const ox = hero.x;
      const oy = hero.y;
      const dashDist = Math.min(310, Math.max(175, aim.dist));
      const nx = clamp(hero.x + Math.cos(aim.angle) * dashDist, 95, world.arena.w - 95);
      const ny = clamp(hero.y + Math.sin(aim.angle) * dashDist, 95, world.arena.h - 95);
      for (let i = 1; i <= 4; i++) {
        spawnEffect(world, {
          kind: 'afterimage',
          x: lerp(ox, nx, i / 5),
          y: lerp(oy, ny, i / 5),
          charId: hero.def.id,
          facing: aim.angle,
          color: '#9bb6ff',
          dur: 0.36,
        });
      }
      hero.dashStartX = ox;
      hero.dashStartY = oy;
      hero.dashEndX = nx;
      hero.dashEndY = ny;
      hero.dashT = 0.001;
      hero.dashDur = 0.14;
      hero.invulnTimer = Math.max(hero.invulnTimer, 0.24);
      hero.perfectDodgeTimer = Math.max(hero.perfectDodgeTimer, 0.24);
      hero.shield = Math.min(hero.maxHp * 0.55, hero.shield + 240);
      hero.shieldTimer = 3.6;

      world.delayedActions.push({
        t: 0.12,
        fn: () => {
          if (hero.dead) return;
          spawnEffect(world, {
            kind: 'slash_arc',
            x: hero.x,
            y: hero.y,
            angle: aim.angle,
            radius: 138,
            sweep: Math.PI * 1.7,
            width: 24,
            color: '#9eb8ff',
            dur: 0.3,
          });
          spawnEffect(world, {
            kind: 'shockwave',
            x: hero.x,
            y: hero.y,
            r0: 18,
            r1: 155,
            color: '#d6e6ff',
            width: 10,
            dur: 0.32,
          });
          spawnParticles(world, hero.x, hero.y, 26, {
            color: ['#ffffff', '#9eb8ff', '#ffe28a'],
            speedMin: 80,
            speedMax: 300,
            shape: 'spark',
          });
          foes.forEach((e) => {
            if (!e.dead && dist2D(hero.x, hero.y, e.x, e.y) <= 165 + e.radius) {
              e.slowTimer = Math.max(e.slowTimer, 1.6);
              dealDamage(world, save, cb, hero, e, hero.atk * 1.48, {
                applyStar: true,
                color: '#c2d8ff',
              });
            }
          });
        },
      });
      break;
    }
    case 'mdp_e': {
      AudioFX.play('mdp_e');
      hero.shield = Math.min(hero.maxHp * 0.6, hero.shield + 320);
      hero.shieldTimer = 4.0;
      hero.reflectTimer = 2.0;
      hero.cds[0] = Math.max(0, hero.cds[0] - 1.5);
      hero.cds[1] = Math.max(0, hero.cds[1] - 1.5);
      hero.starStacks = Math.min(3, (hero.starStacks || 0) + 1);
      spawnEffect(world, {
        kind: 'shockwave',
        x: hero.x,
        y: hero.y,
        r0: 16,
        r1: 220,
        color: '#9eb8ff',
        width: 16,
        fill: true,
        dur: 0.42,
      });
      spawnEffect(world, { kind: 'seal_stamp', x: hero.x, y: hero.y - 22, text: '星移', color: '#dce8ff', dur: 0.78 });
      spawnFloater(world, hero.x, hero.y - 28, '🪞 ĐẨU CHUYỂN TINH DI (PHẢN x1.8)!', '#c8dcff', 17, true);
      foes.forEach((e) => {
        if (!e.dead && dist2D(hero.x, hero.y, e.x, e.y) <= 220 + e.radius) {
          e.slowTimer = Math.max(e.slowTimer, 1.8);
          dealDamage(world, save, cb, hero, e, hero.atk * 1.32, {
            applyStar: true,
            color: '#b8d0ff',
          });
        }
      });
      break;
    }
    case 'mdp_r': {
      AudioFX.play('mdp_r');
      const cx = aim.x;
      const cy = aim.y;
      const rad = 265;
      spawnDecal(world, {
        kind: 'star_array',
        team: hero.team,
        owner: hero,
        x: cx,
        y: cy,
        radius: rad,
        dur: 2.8,
        tickRate: 0.5,
      });
      spawnEffect(world, { kind: 'seal_stamp', x: cx, y: cy - 30, text: '斗轉星移', color: '#dce8ff', dur: 1.15 });
      triggerGpuShockwave(world, cx, cy, { dur: 0.75, amplitude: 24, wavelength: 145, speed: 650 });
      addScreenJuice(world, 0.55, 0.05, '#a8c4ff', 0.24);

      for (let k = 0; k < 9; k++) {
        world.delayedActions.push({
          t: 0.08 + k * 0.095,
          fn: () => {
            const ang = (k / 9) * Math.PI * 2 + 0.35;
            const dist = k === 8 ? 0 : rad * (0.34 + (k % 2) * 0.38);
            const sx = cx + Math.cos(ang) * dist;
            const sy = cy + Math.sin(ang) * dist;
            spawnEffect(world, {
              kind: 'sky_sword',
              x: sx,
              y: sy,
              radius: k === 8 ? 165 : 108,
              color: k % 2 === 0 ? '#9ab8ff' : '#ffe28a',
              dur: 0.72,
            });
            world.delayedActions.push({
              t: 0.28,
              fn: () => {
                AudioFX.play(k === 8 ? 'crit' : 'sword');
                if (k === 8) {
                  addScreenJuice(world, 0.58, 0.055, '#dce8ff', 0.28);
                  triggerGpuShockwave(world, sx, sy, { dur: 0.6, amplitude: 20, wavelength: 130, speed: 580 });
                }
                spawnEffect(world, {
                  kind: 'shockwave',
                  x: sx,
                  y: sy,
                  r0: 12,
                  r1: k === 8 ? 220 : 115,
                  color: k === 8 ? '#ffe28a' : '#9ab8ff',
                  width: k === 8 ? 18 : 11,
                  dur: 0.36,
                });
                spawnParticles(world, sx, sy, k === 8 ? 48 : 18, {
                  color: ['#ffffff', '#9ab8ff', '#ffe28a'],
                  speedMin: 80,
                  speedMax: k === 8 ? 380 : 240,
                  shape: 'spark',
                });
                foes.forEach((e) => {
                  if (!e.dead && dist2D(sx, sy, e.x, e.y) <= (k === 8 ? 205 : 112) + e.radius) {
                    dealDamage(world, save, cb, hero, e, hero.atk * (k === 8 ? 1.75 : 0.76), {
                      stun: k === 8 ? 0.9 : 0,
                      applyStar: true,
                      color: k === 8 ? '#ffe899' : '#b8d4ff',
                      volleyId,
                    });
                  }
                });
              },
            });
          },
        });
      }
      break;
    }

    /* ================= DU THẢN CHI ================= */
    case 'dtc_q': {
      AudioFX.play('dtc_q');
      spawnEffect(world, {
        kind: 'slash_arc',
        x: hero.x,
        y: hero.y,
        angle: aim.angle,
        radius: 82,
        sweep: 1.75,
        width: 18,
        color: '#3cf0be',
        dur: 0.24,
      });
      [-0.26, 0, 0.26].forEach((off) => {
        const a = aim.angle + off;
        world.projectiles.push({
          kind: 'venom_frost',
          team: hero.team,
          owner: hero,
          volleyId,
          x: hero.x + Math.cos(a) * 28,
          y: hero.y + Math.sin(a) * 28,
          vx: Math.cos(a) * 760,
          vy: Math.sin(a) * 760,
          baseAngle: a,
          radius: 26,
          dmg: Math.round(hero.atk * 1.06),
          color: '#3cf0be',
          lightR: 88,
          life: 0.68,
          t: 0,
          pierce: true,
          hitSet: new Set(),
          applyVenom: true,
          venomCount: 1,
          seed: Math.random() * 12,
          trail: [],
        });
      });
      break;
    }
    case 'dtc_w': {
      AudioFX.play('dtc_w');
      const cx = aim.x;
      const cy = aim.y;
      const rad = 170;
      spawnDecal(world, {
        kind: 'venom_frost_pool',
        team: hero.team,
        owner: hero,
        x: cx,
        y: cy,
        radius: rad,
        dur: 4.2,
        tickRate: 0.52,
      });
      spawnEffect(world, {
        kind: 'shockwave',
        x: cx,
        y: cy,
        r0: 16,
        r1: rad,
        color: '#3cf0be',
        width: 15,
        fill: true,
        dur: 0.42,
      });
      spawnParticles(world, cx, cy, 42, {
        color: ['#b4ffec', '#3cf0be', '#42e878'],
        speedMin: 60,
        speedMax: 280,
      });
      foes.forEach((e) => {
        if (!e.dead && dist2D(cx, cy, e.x, e.y) <= rad + e.radius) {
          e.slowTimer = Math.max(e.slowTimer, 2.5);
          dealDamage(world, save, cb, hero, e, hero.atk * 1.45, {
            applyVenom: true,
            venomCount: 2,
            color: '#7ef7d6',
          });
        }
      });
      addScreenJuice(world, 0.25);
      break;
    }
    case 'dtc_e': {
      AudioFX.play('dtc_e');
      hero.stunTimer = 0;
      hero.freezeTimer = 0;
      hero.slowTimer = 0;
      hero.shield = Math.min(hero.maxHp * 0.6, hero.shield + 380);
      hero.shieldTimer = 4.5;
      hero.speedBoostTimer = 3.2;
      hero.empNextAA = true;
      spawnEffect(world, {
        kind: 'shockwave',
        x: hero.x,
        y: hero.y,
        r0: 18,
        r1: 225,
        color: '#ffd866',
        width: 16,
        fill: true,
        dur: 0.42,
      });
      spawnEffect(world, {
        kind: 'shockwave',
        x: hero.x,
        y: hero.y,
        r0: 12,
        r1: 185,
        color: '#3cf0be',
        width: 12,
        dur: 0.38,
      });
      spawnEffect(world, { kind: 'seal_stamp', x: hero.x, y: hero.y - 22, text: '易筋', color: '#ffe585', dur: 0.78 });
      spawnFloater(world, hero.x, hero.y - 28, '🛡 DỊCH CÂN HỘ THỂ • GIẢI KHỐNG CHẾ!', '#ffe899', 17, true);
      foes.forEach((e) => {
        if (!e.dead && dist2D(hero.x, hero.y, e.x, e.y) <= 220 + e.radius) {
          const a = angleTo(hero.x, hero.y, e.x, e.y);
          e.pullStartX = e.x;
          e.pullStartY = e.y;
          e.pullEndX = clamp(e.x + Math.cos(a) * 145, 95, world.arena.w - 95);
          e.pullEndY = clamp(e.y + Math.sin(a) * 145, 95, world.arena.h - 95);
          e.pullT = 0.001;
          e.pullDur = 0.14;
          dealDamage(world, save, cb, hero, e, hero.atk * 1.38, {
            applyVenom: true,
            venomCount: 1,
            color: '#a8ffdf',
          });
        }
      });
      addScreenJuice(world, 0.3);
      break;
    }
    case 'dtc_r': {
      AudioFX.play('dtc_r');
      const cx = aim.x;
      const cy = aim.y;
      const rad = 275;
      spawnDecal(world, {
        kind: 'venom_frost_pool',
        team: hero.team,
        owner: hero,
        x: cx,
        y: cy,
        radius: rad,
        dur: 4.2,
        tickRate: 0.48,
      });
      spawnEffect(world, { kind: 'seal_stamp', x: cx, y: cy - 30, text: '冰蠶王', color: '#9cfaff', dur: 1.15 });
      triggerGpuShockwave(world, cx, cy, { dur: 0.8, amplitude: 25, wavelength: 155, speed: 660 });
      addScreenJuice(world, 0.65, 0.06, '#5cf7d2', 0.3);

      // Erupt 8 circular Frost-Venom Crystal Pillars sequentially
      for (let k = 0; k < 8; k++) {
        world.delayedActions.push({
          t: k * 0.06,
          fn: () => {
            const a = (k / 8) * Math.PI * 2;
            const px = cx + Math.cos(a) * (rad * 0.56);
            const py = cy + Math.sin(a) * (rad * 0.56);
            spawnEffect(world, { kind: 'venom_ice_pillar', layer: 'sorted', x: px, y: py, dur: 1.25 });
            spawnParticles(world, px, py, 14, {
              color: ['#d6fff5', '#3cf0be', '#42e878'],
              speedMin: 70,
              speedMax: 260,
            });
          },
        });
      }

      // Main center pillar + Freeze + Venom Stack Detonation!
      world.delayedActions.push({
        t: 0.34,
        fn: () => {
          AudioFX.play('ht_e');
          spawnEffect(world, { kind: 'venom_ice_pillar', layer: 'sorted', x: cx, y: cy, dur: 1.35 });
          spawnEffect(world, {
            kind: 'shockwave',
            x: cx,
            y: cy,
            r0: 20,
            r1: rad * 1.15,
            color: '#3cf0be',
            width: 22,
            fill: true,
            dur: 0.5,
          });
          spawnParticles(world, cx, cy, 72, {
            color: ['#ffffff', '#8ef8ff', '#3cf0be', '#46e87a'],
            speedMin: 110,
            speedMax: 440,
            sizeMax: 8,
          });
          foes.forEach((e) => {
            if (e.dead) return;
            const inArea = dist2D(cx, cy, e.x, e.y) <= rad + e.radius;
            const vStacks = e.venomStacks || 0;
            if (inArea) {
              dealDamage(world, save, cb, hero, e, hero.atk * 2.15, {
                freeze: 1.5,
                applyVenom: true,
                venomCount: 2,
                color: '#7ef8dc',
                volleyId,
              });
            }
            if (vStacks > 0 && (inArea || dist2D(cx, cy, e.x, e.y) <= rad * 1.55)) {
              e.venomStacks = 0;
              spawnEffect(world, { kind: 'venom_ice_pillar', layer: 'sorted', x: e.x, y: e.y, dur: 1.15 });
              const burst = Math.round(hero.atk * (0.62 * vStacks));
              dealDamage(world, save, cb, hero, e, burst, { color: '#5effc8' });
              const heal = Math.round(hero.maxHp * 0.04 * vStacks);
              if (!hero.dead) hero.hp = Math.min(hero.maxHp, hero.hp + heal);
              spawnFloater(world, e.x, e.y - 44, `BẠO ĐỘC ${vStacks} TẦNG BĂNG TẰM!`, '#6effcf', 18, true);
            }
          });
        },
      });
      break;
    }
  }
  return true;
}

export function castParry(ctx: SkillContext, hero: Unit | null): boolean {
  const { world, save } = ctx;
  if (!hero || hero.dead || hero.parryCd > 0 || hero.stunTimer > 0 || hero.freezeTimer > 0) return false;
  world.hitstop = 0;
  AudioFX.play('parry');
  const cdMult = !hero.isPvp && hero.team === 'player' ? getMeridianStats(save).cdMult : 1;
  hero.parryTimer = 0.38;
  hero.parryCd = 4.4 * cdMult;
  hero.castPose = 0.38;
  spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 44, r1: 16, color: '#ffe57a', width: 8, dur: 0.34 });
  spawnFloater(world, hero.x, hero.y - 20, '☯ HÓA GIẢI!', '#ffe98a', 14);
  return true;
}

export function castFlash(ctx: SkillContext, hero: Unit | null, overrideAim: Vec2 | null = null): boolean {
  const { world, save } = ctx;
  if (!hero || hero.dead || hero.flashCd > 0 || hero.jumpT > 0) return false;
  world.hitstop = 0;
  AudioFX.play('flash');
  if (!overrideAim && hero === world.player) {
    const mw = ctx.screenToWorld(world.mouse.sx, world.mouse.sy);
    world.mouse.wx = mw.x;
    world.mouse.wy = mw.y;
  }
  const tx = overrideAim ? overrideAim.x : world.mouse.wx;
  const ty = overrideAim ? overrideAim.y : world.mouse.wy;
  const ox = hero.x;
  const oy = hero.y;
  const dx = tx - ox;
  const dy = ty - oy;
  const ang = Math.hypot(dx, dy) > 15 ? Math.atan2(dy, dx) : hero.facing;
  const dist = Math.min(315, Math.max(185, Math.hypot(dx, dy)));
  const nx = clamp(ox + Math.cos(ang) * dist, 95, world.arena.w - 95);
  const ny = clamp(oy + Math.sin(ang) * dist, 95, world.arena.h - 95);

  spawnEffect(world, { kind: 'shockwave', x: ox, y: oy, r0: 10, r1: 72, color: '#ffe878', width: 8, dur: 0.3 });
  for (let i = 1; i <= 3; i++) {
    spawnEffect(world, {
      kind: 'afterimage',
      x: lerp(ox, nx, i / 4),
      y: lerp(oy, ny, i / 4),
      charId: hero.def.id,
      facing: ang,
      color: '#ffe57a',
      dur: 0.36,
    });
  }
  hero.dashStartX = ox;
  hero.dashStartY = oy;
  hero.dashEndX = nx;
  hero.dashEndY = ny;
  hero.dashT = 0.001;
  hero.dashDur = 0.08;
  hero.facing = ang;
  const cdMult = !hero.isPvp && hero.team === 'player' ? getMeridianStats(save).cdMult : 1;
  hero.flashCd = 4.6 * cdMult;
  hero.invulnTimer = Math.max(hero.invulnTimer, 0.34);
  hero.perfectDodgeTimer = Math.max(hero.perfectDodgeTimer, 0.24);
  hero.stunTimer = 0;
  hero.freezeTimer = 0;
  hero.slowTimer = 0;
  hero.moveTarget = null;
  spawnEffect(world, { kind: 'shockwave', x: nx, y: ny, r0: 12, r1: 88, color: '#fff099', width: 10, dur: 0.35 });
  spawnParticles(world, nx, ny, 26, { color: ['#fff6b8', '#ffcf48', '#ffffff'], speedMin: 60, speedMax: 240 });
  spawnFloater(world, nx, ny - 20, '⚡ TỐC BIẾN!', '#ffea80', 15);
  return true;
}

export function castHeal(ctx: SkillContext, hero: Unit | null): boolean {
  const { world, save } = ctx;
  if (!hero || hero.dead || hero.healCd > 0) return false;
  AudioFX.play('heal');
  const healAmt = Math.round(hero.maxHp * 0.28);
  hero.hp = Math.min(hero.maxHp, hero.hp + healAmt);
  hero.qi = Math.min(hero.maxQi, hero.qi + 35);
  hero.speedBoostTimer = 2.2;
  const cdMult = !hero.isPvp && hero.team === 'player' ? getMeridianStats(save).cdMult : 1;
  hero.healCd = 14.0 * cdMult;
  spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 14, r1: 125, color: '#5ef5b8', width: 12, fill: true, dur: 0.45 });
  spawnParticles(world, hero.x, hero.y, 28, { color: ['#7efad0', '#ffffff', '#ffe88a'], speedMin: 50, speedMax: 210 });
  spawnFloater(world, hero.x, hero.y - 24, `+${healAmt} HP • +35 NỘI LỰC`, '#7cf7c9', 17, true);
  return true;
}

export function switchPartyHero(world: WorldState, idx: number, forced = false): boolean {
  if (idx < 0 || idx >= world.party.length || idx === world.partyIdx) return false;
  if (!forced && world.swapCd > 0) return false;
  const next = world.party[idx];
  if (!next || next.dead) return false;
  const prev = world.player;
  next.x = prev ? prev.x : world.arena.w * 0.5;
  next.y = prev ? prev.y : world.arena.h * 0.5;
  next.facing = prev ? prev.facing : 0;
  next.moveTarget = null;
  next.attackTarget = null;
  next.invulnTimer = 0.55;
  next.ribbon.forEach((r) => {
    r.x = next.x;
    r.y = next.y;
  });
  world.partyIdx = idx;
  world.player = next;
  world.swapCd = 1.4;

  AudioFX.play('flash');
  spawnEffect(world, { kind: 'shockwave', x: next.x, y: next.y, r0: 15, r1: 145, color: next.def.col.aura, width: 14, dur: 0.4 });
  spawnFloater(world, next.x, next.y - 30, `☯ ĐỔI TƯỚNG: ${next.name.toUpperCase()}`, next.def.col.glow, 17, true);
  world.enemies.forEach((e) => {
    if (!e.dead && dist2D(next.x, next.y, e.x, e.y) < 150) {
      const a = angleTo(next.x, next.y, e.x, e.y);
      e.x = clamp(e.x + Math.cos(a) * 65, 95, world.arena.w - 95);
      e.y = clamp(e.y + Math.sin(a) * 65, 95, world.arena.h - 95);
    }
  });
  return true;
}
