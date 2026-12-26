import { castGallerySkill } from './gallerySkills';
import { AudioFX } from '../audio/AudioFX';
import { GALLERY_IDS, SHAOLIN_72 } from '../data/champions';
import type { SaveData, SkillDef, Unit, Vec2, WorldState } from '../types/game';
import { type CombatCallbacks, breakStealthAmbush, dealDamage } from './combat';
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
  const aliveEnemies = foes.filter((e) => !e.dead && !(e.stealthTimer && e.stealthTimer > 0 && dist2D(hero.x, hero.y, e.x, e.y) > 120));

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

export interface DragonProjOpts {
  scaleMult?: number;
  dmgMult?: number;
  curveSign?: number;
  curveRate?: number;
  stunDur?: number;
  knockbackDist?: number;
  dragonCount?: number;
  speed?: number;
  life?: number;
  color?: string;
}

export function spawnDragonProjectile(
  world: WorldState,
  owner: Unit,
  x: number,
  y: number,
  angle: number,
  isUlt = false,
  volleyId: string | null = null,
  opts: DragonProjOpts = {}
) {
  const scaleMult = opts.scaleMult || 1;
  const segCount = isUlt ? (scaleMult > 1.2 ? 32 : 26) : scaleMult > 1.2 ? 20 : 15;
  const segs: Vec2[] = [];
  for (let i = 0; i < segCount; i++) {
    segs.push({ x: x - Math.cos(angle) * i * 11, y: y - Math.sin(angle) * i * 11 });
  }
  const spd = opts.speed || (isUlt ? 640 : 720);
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
    radius: Math.round((isUlt ? 48 : 34) * scaleMult),
    dmg: Math.round(owner.atk * (opts.dmgMult ?? (isUlt ? 1.9 : 1.42))),
    color: opts.color || '#ffb838',
    lightR: Math.round((isUlt ? 115 : 80) * scaleMult),
    life: opts.life ?? (isUlt ? 1.28 : 0.74),
    t: 0,
    pierce: true,
    hitSet: new Set(),
    applyDragon: true,
    dragonCount: opts.dragonCount ?? (isUlt ? 2 : 1),
    curveSign: opts.curveSign,
    curveRate: opts.curveRate,
    stunDur: opts.stunDur,
    knockbackDist: opts.knockbackDist,
    scaleMult,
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
  const sk = hero.def.skills[idx];
  const escape = ['mdb_w', 'tvs_w', 'tsdl_w', 'ltt_w', 'dtc_e'].includes(sk.kind);
  if (((hero.stunTimer > 0 || hero.freezeTimer > 0) && !escape) || hero.jumpT > 0 || hero.dashT > 0) return false;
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
      empMult = 1.3;
      // 72 Tuyệt Kỹ synergy: every 3rd skill cuts 1.3s off other basic skill CDs!
      for (let k = 0; k < 3; k++) {
        if (k !== idx) hero.cds[k] = Math.max(0, hero.cds[k] - 1.3);
      }
      AudioFX.play('bell');
      spawnEffect(world, { kind: 'seal_stamp', x: hero.x, y: hero.y - 35, text: art.short, color: '#ffe16b', dur: 0.8 });
      spawnFloater(world, hero.x, hero.y - 45, `★ ${art.name.toUpperCase()} (+30% • -1.3s CD)!`, '#ffe16b', 16, true);
    } else if (hero === world.player && world.mode === 'play') {
      spawnFloater(world, hero.x, hero.y - 35, `${art.hanzi} • ${art.name}`, art.color, 13);
    }
  }

  // PvP Sustain Guardrail: caps shields at 45% MaxHP & scales skill heals/shields by 0.75x in Solo PvP!
  const pvpSustain = hero.isPvp ? 0.75 : 1.0;
  const addShield = (baseAmt: number, dur: number): number => {
    const amt = Math.round(baseAmt * pvpSustain);
    hero.shield = Math.min(Math.round(hero.maxHp * 0.45), hero.shield + amt);
    hero.shieldTimer = Math.max(hero.shieldTimer, dur);
    return amt;
  };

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

  if (GALLERY_IDS.some(id => id === hero.def.id)) {
    castGallerySkill(ctx, hero, sk, foes, aim, addShield);
    return true;
  }

  switch (sk.kind) {
    /* ================= TIÊU PHONG — TAM LIÊN THẬP BÁT CHƯỞNG & LONG THẦN HÀO KHÍ ================= */
    case 'tp_q': {
      // 3-STAGE RECAST COMBO: Q1 Kiến Long → Q2 Song Long Thủ Thủy (Pincer) → Q3 Kháng Long Hữu Hối (Giant Stun)!
      const stage = (hero.tpQWindow && hero.tpQWindow > 0 ? hero.tpQStage || 0 : 0) % 3;
      const rageCdMult = hero.dragonRageTimer && hero.dragonRageTimer > 0 ? 0.65 : 1;
      AudioFX.play(stage === 2 ? 'tp_e' : 'tp_q');

      if (stage === 0) {
        // Thức 1: Kiến Long Tại Điền — Swift dash + piercing Golden Dragon
        hero.tpQStage = 1;
        hero.tpQWindow = 3.6;
        hero.cds[0] = 0.34;
        hero.dashStartX = hero.x;
        hero.dashStartY = hero.y;
        hero.dashEndX = clamp(hero.x + Math.cos(aim.angle) * 105, 95, world.arena.w - 95);
        hero.dashEndY = clamp(hero.y + Math.sin(aim.angle) * 105, 95, world.arena.h - 95);
        hero.dashT = 0.001;
        hero.dashDur = 0.09;
        spawnDragonProjectile(
          world,
          hero,
          hero.x + Math.cos(aim.angle) * 28,
          hero.y + Math.sin(aim.angle) * 28,
          aim.angle,
          false,
          null,
          { dmgMult: 0.9, speed: 760 }
        );
        spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 10, r1: 86, color: '#ffca4a', dur: 0.28 });
        spawnFloater(world, hero.x, hero.y - 30, '🐉 I. KIẾN LONG TẠI ĐIỀN!', '#ffe078', 14);
        addScreenJuice(world, 0.22);
      } else if (stage === 1) {
        // Thức 2: Song Long Thủ Thủy — Twin curved pincer dragons clamping inward!
        hero.tpQStage = 2;
        hero.tpQWindow = 3.6;
        hero.cds[0] = 0.38;
        hero.dashStartX = hero.x;
        hero.dashStartY = hero.y;
        hero.dashEndX = clamp(hero.x + Math.cos(aim.angle) * 92, 95, world.arena.w - 95);
        hero.dashEndY = clamp(hero.y + Math.sin(aim.angle) * 92, 95, world.arena.h - 95);
        hero.dashT = 0.001;
        hero.dashDur = 0.09;
        [-1, 1].forEach((side) => {
          const launchA = aim.angle + side * 0.42;
          spawnDragonProjectile(
            world,
            hero,
            hero.x + Math.cos(launchA) * 32,
            hero.y + Math.sin(launchA) * 32,
            launchA,
            false,
            volleyId,
            {
              dmgMult: 0.74,
              speed: 740,
              curveSign: -side,
              curveRate: 1.55,
              life: 0.78,
              color: '#ffaa2e',
            }
          );
        });
        spawnEffect(world, {
          kind: 'slash_arc',
          x: hero.x,
          y: hero.y,
          angle: aim.angle,
          radius: 130,
          sweep: 2.0,
          width: 18,
          color: '#ffba38',
          dur: 0.26,
        });
        spawnFloater(world, hero.x, hero.y - 30, '🐉🐉 II. SONG LONG THỦ THỦY!', '#ffca52', 15, true);
        addScreenJuice(world, 0.28);
      } else {
        // Thức 3: Kháng Long Hữu Hối — Colossal Crimson-Gold Dragon slam + Stun + Knockback!
        hero.tpQStage = 0;
        hero.tpQWindow = 0;
        hero.cds[0] = sk.cd * ms.cdMult * rageCdMult;
        hero.unstoppableTimer = Math.max(hero.unstoppableTimer || 0, 0.35);
        spawnDragonProjectile(
          world,
          hero,
          hero.x + Math.cos(aim.angle) * 34,
          hero.y + Math.sin(aim.angle) * 34,
          aim.angle,
          false,
          null,
          {
            scaleMult: 1.44,
            dmgMult: 1.26,
            dragonCount: 1,
            stunDur: 0.5,
            knockbackDist: 80,
            speed: 780,
            life: 0.85,
            color: '#ff7d24',
          }
        );
        spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 14, r1: 150, color: '#ff9628', width: 16, dur: 0.36 });
        spawnEffect(world, { kind: 'seal_stamp', x: hero.x, y: hero.y - 24, text: '亢龍', color: '#ffe578', dur: 0.78 });
        spawnParticles(world, hero.x, hero.y, 28, { color: ['#fff5bd', '#ffaa2e', '#ff4d1c'], speedMin: 80, speedMax: 300, shape: 'spark' });
        spawnFloater(world, hero.x, hero.y - 34, '🔥 III. KHÁNG LONG HỮU HỐI!', '#ffdf5e', 17, true);
        addScreenJuice(world, 0.42, 0.03, '#ffae38', 0.14);
      }
      break;
    }
    case 'tp_w': {
      AudioFX.play('tp_w');
      const shAmt = addShield(240, 3.8);
      spawnEffect(world, {
        kind: 'slash_arc',
        x: hero.x,
        y: hero.y,
        angle: aim.angle,
        radius: 215,
        sweep: 1.9,
        width: 24,
        color: '#ffcf54',
        dur: 0.28,
      });
      spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 18, r1: 380, color: '#ffcf54', width: 10, dur: 0.32 });
      spawnFloater(world, hero.x, hero.y - 25, `+${shAmt} GIÁP HÀO KHÍ`, '#fff6cc', 15);
      const pullX = clamp(hero.x + Math.cos(aim.angle) * 76, 100, world.arena.w - 100);
      const pullY = clamp(hero.y + Math.sin(aim.angle) * 76, 100, world.arena.h - 100);
      let pulledAny = false;
      foes.forEach((e) => {
        if (e.dead) return;
        const d = dist2D(hero.x, hero.y, e.x, e.y);
        const aDiff = Math.abs(
          Math.atan2(
            Math.sin(angleTo(hero.x, hero.y, e.x, e.y) - aim.angle),
            Math.cos(angleTo(hero.x, hero.y, e.x, e.y) - aim.angle)
          )
        );
        if (d <= 400 && (aDiff <= 1.1 || d < 140)) {
          pulledAny = true;
          spawnEffect(world, { kind: 'pull_tether', x1: hero.x, y1: hero.y, x2: e.x, y2: e.y, color: '#ffe16b', dur: 0.38 });
          e.pullStartX = e.x;
          e.pullStartY = e.y;
          e.pullEndX = clamp(pullX + (Math.random() - 0.5) * 28, 98, world.arena.w - 98);
          e.pullEndY = clamp(pullY + (Math.random() - 0.5) * 28, 98, world.arena.h - 98);
          e.pullT = 0.001;
          e.pullDur = 0.11;
          dealDamage(world, save, cb, hero, e, hero.atk * 1.03, { stun: 0.7, applyDragon: true, color: '#ffda5e' });
        }
      });

      // SYNERGY [E + W]: Pulling near an active friendly Dragon Crater detonates LONG MẠCH BẠO CHẤN!
      if (pulledAny) {
        const crater = world.decals.find(
          (d) =>
            d.kind === 'crater' &&
            !d.detonated &&
            d.owner === hero &&
            (dist2D(hero.x, hero.y, d.x, d.y) <= d.radius + 140 || dist2D(pullX, pullY, d.x, d.y) <= d.radius + 100)
        );
        if (crater) {
          crater.detonated = true;
          crater.t = Math.max(crater.t, crater.dur - 0.35);
          hero.cds[1] = Math.max(0, hero.cds[1] - 1.6);
          const heal = Math.round(hero.maxHp * 0.032 * pvpSustain);
          hero.hp = Math.min(hero.maxHp, hero.hp + heal);
          AudioFX.play('tp_e');
          addScreenJuice(world, 0.55, 0.04, '#ff9824', 0.22);
          triggerGpuShockwave(world, crater.x, crater.y, { dur: 0.55, amplitude: 20, wavelength: 120, speed: 560 });
          spawnEffect(world, { kind: 'shockwave', x: crater.x, y: crater.y, r0: 18, r1: crater.radius + 55, color: '#ff7d1c', width: 20, fill: true, dur: 0.42 });
          spawnEffect(world, { kind: 'seal_stamp', x: crater.x, y: crater.y - 16, text: '龍脈', color: '#ffe578', dur: 0.85 });
          spawnParticles(world, crater.x, crater.y, 44, { color: ['#fff5bd', '#ffaa24', '#ff4514'], speedMin: 100, speedMax: 360, shape: 'spark' });
          spawnFloater(world, crater.x, crater.y - 36, `🔥 KÍCH NỔ LONG MẠCH! (+${heal} HP • -1.6s CD W)`, '#ffe268', 18, true);
          foes.forEach((e) => {
            if (!e.dead && dist2D(crater.x, crater.y, e.x, e.y) <= crater.radius + 75 + e.radius) {
              dealDamage(world, save, cb, hero, e, hero.atk * 0.88, { applyDragon: true, color: '#ff9c38' });
            }
          });
        }
      }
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
        spawnDecal(world, {
          kind: 'crater',
          team: hero.team,
          owner: hero,
          x: hero.x,
          y: hero.y,
          radius: 178,
          dur: 4.5,
          tickRate: 0.45,
        });
        spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 20, r1: 196, color: '#ffbd38', width: 18, fill: true, dur: 0.42 });
        spawnEffect(world, { kind: 'seal_stamp', x: hero.x, y: hero.y, text: '龍', color: '#ffdf6b', dur: 0.72 });
        spawnParticles(world, hero.x, hero.y, 48, { color: ['#fff5bd', '#ffbe38', '#ff641c'], speedMin: 90, speedMax: 360, sizeMax: 7 });
        foes.forEach((e) => {
          if (!e.dead && dist2D(hero.x, hero.y, e.x, e.y) <= 196 + e.radius) {
            dealDamage(world, save, cb, hero, e, hero.atk * 1.26, { stun: 0.65, applyDragon: true, dragonCount: 1, color: '#ffcf48' });
          }
        });
      };
      break;
    }
    case 'tp_r': {
      // BÁ THỂ + GIÁP KIM LONG + 5 KIM LONG HÌNH QUẠT + CỰ LONG CHÍ TÔN + LONG THẦN BỘC PHÁT (4.0s)!
      AudioFX.play('tp_r');
      hero.unstoppableTimer = Math.max(hero.unstoppableTimer || 0, 1.0);
      hero.dragonRageTimer = 4.0;
      const shAmt = addShield(220, 3.8);
      spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 15, r1: 255, color: '#ffb838', width: 22, dur: 0.55 });
      spawnEffect(world, { kind: 'seal_stamp', x: hero.x, y: hero.y - 30, text: '降龍', color: '#ffe578', dur: 1.15 });
      spawnFloater(world, hero.x, hero.y - 42, `🔥 LONG THẦN BỘC PHÁT! (+${shAmt} GIÁP • BÁ THỂ)`, '#ffe272', 18, true);

      const offsets = [-0.46, -0.23, 0, 0.23, 0.46];
      offsets.forEach((off, k) => {
        world.delayedActions.push({
          t: k * 0.055,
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
              volleyId,
              { dmgMult: 1.18 }
            );
            addScreenJuice(world, 0.3);
          },
        });
      });

      // Wave 2 (0.48s): Colossal Supreme Dragon surging down center line!
      world.delayedActions.push({
        t: 0.48,
        fn: () => {
          if (hero.dead) return;
          AudioFX.play('tp_r');
          triggerGpuShockwave(world, hero.x, hero.y, { dur: 0.68, amplitude: 24, wavelength: 145, speed: 620 });
          spawnDragonProjectile(
            world,
            hero,
            hero.x + Math.cos(aim.angle) * 42,
            hero.y + Math.sin(aim.angle) * 42,
            aim.angle,
            true,
            volleyId + '_sup',
            {
              scaleMult: 1.62,
              dmgMult: 1.5,
              stunDur: 0.55,
              dragonCount: 1,
              speed: 700,
              life: 1.35,
              color: '#ff6e1f',
            }
          );
          spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 18, r1: 210, color: '#ff6e1f', width: 18, dur: 0.42 });
          spawnFloater(world, hero.x, hero.y - 36, '🐉 CỰ LONG CHÍ TÔN TRẤN SƠN HÀ!', '#ffdf5e', 18, true);
          addScreenJuice(world, 0.52, 0.04, '#ff9824', 0.22);
        },
      });
      break;
    }

    /* ================= ĐOÀN DỰ — TÀNG HÌNH BÁT QUÁI & LỤC MẠCH BIẾN HÓA ================= */
    case 'dd_q': {
      // 3-FORM CYCLING LỤC MẠCH THẦN KIẾM + STEALTH AMBUSH CRIT!
      const isAmbush = breakStealthAmbush(world, hero, aim.angle);
      const ambushMult = isAmbush ? 1.11 : 1;
      const form = (hero.ddQForm || 0) % 3;
      hero.ddQForm = (form + 1) % 3;
      AudioFX.play('dd_q');

      if (form === 0) {
        // Thế 1: Thiếu Thương Đại Kiếm (Crimson Heavy Armor-Piercing Beam + Pushback)
        world.projectiles.push({
          kind: 'meridian_laser',
          team: hero.team,
          owner: hero,
          x: hero.x + Math.cos(aim.angle) * 32,
          y: hero.y + Math.sin(aim.angle) * 32,
          vx: Math.cos(aim.angle) * 1120,
          vy: Math.sin(aim.angle) * 1120,
          radius: 28,
          dmg: Math.round(hero.atk * 1.58 * ambushMult),
          color: '#ff4764',
          len: 126,
          width: 24,
          life: 0.62,
          t: 0,
          pierce: true,
          knockbackDist: 68,
          forceCrit: isAmbush,
          hitSet: new Set(),
          trail: [],
        });
        spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 10, r1: 86, color: '#ff4764', width: 8, dur: 0.24 });
        if (!isAmbush) spawnFloater(world, hero.x, hero.y - 28, '⚔ I. THIẾU THƯƠNG ĐẠI KIẾM', '#ff7a8e', 13);
      } else if (form === 1) {
        // Thế 2: Thương Dương • Trung Xung (Triple High-Speed Fan Lasers)
        const fan = [-0.16, 0, 0.16];
        const fCols = ['#52e0ff', '#ffe85c', '#52e0ff'];
        fan.forEach((off, fi) => {
          const a = aim.angle + off;
          world.projectiles.push({
            kind: 'meridian_laser',
            team: hero.team,
            owner: hero,
            volleyId,
            x: hero.x + Math.cos(a) * 28,
            y: hero.y + Math.sin(a) * 28,
            vx: Math.cos(a) * 1240,
            vy: Math.sin(a) * 1240,
            radius: 18,
            dmg: Math.round(hero.atk * 0.94 * ambushMult),
            color: fCols[fi],
            len: 96,
            width: 12,
            life: 0.58,
            t: 0,
            pierce: true,
            forceCrit: isAmbush,
            hitSet: new Set(),
            trail: [],
          });
        });
        if (!isAmbush) spawnFloater(world, hero.x, hero.y - 28, '⚔ II. THƯƠNG DƯƠNG TAM KIẾM', '#7cf2ff', 13);
      } else {
        // Thế 3: Thiếu Trạch • Quan Xung (Curved S-Arc Twin Converging Blades!)
        [-1, 1].forEach((side) => {
          const a = aim.angle + side * 0.48;
          world.projectiles.push({
            kind: 'meridian_laser',
            team: hero.team,
            owner: hero,
            volleyId,
            x: hero.x + Math.cos(a) * 28,
            y: hero.y + Math.sin(a) * 28,
            vx: Math.cos(a) * 1080,
            vy: Math.sin(a) * 1080,
            radius: 20,
            dmg: Math.round(hero.atk * 1.21 * ambushMult),
            color: side < 0 ? '#c87dff' : '#58f7cc',
            len: 98,
            width: 15,
            life: 0.66,
            t: 0,
            pierce: true,
            curveSign: -side,
            curveRate: 2.15,
            forceCrit: isAmbush,
            hitSet: new Set(),
            trail: [],
          });
        });
        if (!isAmbush) spawnFloater(world, hero.x, hero.y - 28, '⚔ III. THIẾU TRẠCH HỒI KIẾM', '#d69eff', 13);
      }
      break;
    }
    case 'dd_w': {
      // LĂNG BA ẨN BỘ: Instant Bagua dash + 2.0s STEALTH (Tàng Hình) + Bagua Shield + Bagua Spirit Decoy baiting Boss!
      AudioFX.play('dd_w');
      const ox = hero.x;
      const oy = hero.y;
      const dashDist = Math.max(185, Math.min(340, aim.dist));
      const nx = clamp(ox + Math.cos(aim.angle) * dashDist, 95, world.arena.w - 95);
      const ny = clamp(oy + Math.sin(aim.angle) * dashDist, 95, world.arena.h - 95);

      const shAmt = addShield(200, 2.5);

      // Leave an active Bagua Decoy at origin that draws Boss aggro & fires homing swords!
      spawnDecal(world, {
        kind: 'bagua_decoy',
        team: hero.team,
        owner: hero,
        x: ox,
        y: oy,
        radius: 76,
        dur: 2.1,
        tickRate: 0.7,
        facing: aim.angle,
      });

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
      hero.invulnTimer = Math.max(hero.invulnTimer, 0.34);
      hero.perfectDodgeTimer = Math.max(hero.perfectDodgeTimer, 0.26);
      hero.stealthTimer = Math.max(hero.stealthTimer || 0, 2.0);
      hero.stealthAmbushReady = true;
      hero.stealthLockout = 0;
      hero.moveTarget = null;
      hero.attackTarget = null;

      spawnDecal(world, { kind: 'bagua', x: nx, y: ny, radius: 72, dur: 1.8 });
      spawnParticles(world, ox, oy - 18, 26, { color: ['#64ebff', '#ffffff', '#6ef5c8'], speedMin: 55, speedMax: 210 });
      spawnParticles(world, nx, ny - 18, 22, { color: ['#64ebff', '#a8fff0', '#ffffff'], speedMin: 45, speedMax: 185 });
      spawnFloater(world, nx, ny - 34, `☯ LĂNG BA ẨN THÂN (+${shAmt} GIÁP • 2.0s)!`, '#84f6ff', 16, true);

      // Decoy immediately fires 2 homing swords from origin so opponent is tricked by the clone!
      const cols = ['#ff5268', '#52e0ff'];
      const alive = foes.filter((e) => !e.dead && !(e.stealthTimer && e.stealthTimer > 0 && dist2D(ox, oy, e.x, e.y) > 120));
      for (let i = 0; i < 2; i++) {
        const tgt = alive.length > 0 ? alive[i % alive.length] : null;
        const a = tgt ? angleTo(ox, oy, tgt.x, tgt.y) + (i === 0 ? -0.18 : 0.18) : aim.angle + (i === 0 ? -0.25 : 0.25);
        world.projectiles.push({
          kind: 'meridian_laser',
          team: hero.team,
          owner: hero,
          volleyId,
          x: ox,
          y: oy,
          vx: Math.cos(a) * 960,
          vy: Math.sin(a) * 960,
          radius: 15,
          dmg: Math.round(hero.atk * 0.57),
          color: cols[i],
          len: 64,
          width: 10,
          life: 0.74,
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
      // BẮC MINH THẦN CÔNG • MÊ VỤ HẤP TINH: Does NOT break stealth; stepping inside re-cloaks Đoàn Dự + refracts Q!
      AudioFX.play('dd_e');
      spawnDecal(world, {
        kind: 'blackhole',
        team: hero.team,
        owner: hero,
        x: aim.x,
        y: aim.y,
        radius: 185,
        dur: 2.8,
        tickRate: 0.35,
      });
      spawnEffect(world, { kind: 'shockwave', x: aim.x, y: aim.y, r0: 185, r1: 20, color: '#64e3ff', width: 10, dur: 0.42 });
      break;
    }
    case 'dd_r': {
      // LỤC MẠCH THẦN KIẾM • ẨN KIẾM TRẬN PHÁP: Vanish into 2.2s STEALTH + backflip + Bagua Decoy + 36 beams + 6 Giant Converge Finisher!
      AudioFX.play('dd_r');
      const cx = aim.x;
      const cy = aim.y;
      const rad = 265;
      addShield(90, 2.4);

      // Leave Decoy & vanish backward into Stealth so Đoàn Dự flanks unseen during the sword rain!
      spawnDecal(world, {
        kind: 'bagua_decoy',
        team: hero.team,
        owner: hero,
        x: hero.x,
        y: hero.y,
        radius: 76,
        dur: 2.2,
        tickRate: 0.75,
        facing: aim.angle,
      });
      const backA = aim.angle + Math.PI;
      const bx = clamp(hero.x + Math.cos(backA) * 135, 95, world.arena.w - 95);
      const by = clamp(hero.y + Math.sin(backA) * 135, 95, world.arena.h - 95);
      hero.dashStartX = hero.x;
      hero.dashStartY = hero.y;
      hero.dashEndX = bx;
      hero.dashEndY = by;
      hero.dashT = 0.001;
      hero.dashDur = 0.14;
      hero.invulnTimer = Math.max(hero.invulnTimer, 0.36);
      hero.stealthTimer = Math.max(hero.stealthTimer || 0, 2.2);
      hero.stealthAmbushReady = true;
      hero.stealthLockout = 0;
      hero.moveTarget = null;
      hero.attackTarget = null;
      spawnFloater(world, bx, by - 36, '☯ ẨN KIẾM TRẬN PHÁP (TÀNG HÌNH 2.2s)!', '#8cf8ff', 17, true);

      spawnDecal(world, { kind: 'hex_array', x: cx, y: cy, radius: rad, dur: 2.45 });
      const cols = ['#ff4f5e', '#ffae38', '#ffe84f', '#4ef29c', '#4fd8ff', '#c278ff'];

      for (let b = 0; b < 36; b++) {
        world.delayedActions.push({
          t: b * 0.036,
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
                  dealDamage(world, save, cb, hero, e, hero.atk * 0.31, { color: col, sparkColor: col, silent: true });
                }
              });
            }
          },
        });
      }

      // FINISHER (1.46s): LỤC MẠCH HỢP NHẤT — 6 Giant Hex Beams converging straight into the center!
      world.delayedActions.push({
        t: 1.46,
        fn: () => {
          AudioFX.play('crit');
          addScreenJuice(world, 0.62, 0.055, '#8cf0ff', 0.3);
          triggerGpuShockwave(world, cx, cy, { dur: 0.68, amplitude: 24, wavelength: 145, speed: 640 });
          for (let h = 0; h < 6; h++) {
            const ha = (h / 6) * Math.PI * 2;
            const vx = cx + Math.cos(ha) * (rad * 1.18);
            const vy = cy + Math.sin(ha) * (rad * 1.18);
            spawnEffect(world, {
              kind: 'constellation_slash',
              x1: vx,
              y1: vy,
              x2: cx,
              y2: cy,
              color: cols[h],
              width: 22,
              dur: 0.52,
            });
          }
          spawnEffect(world, { kind: 'shockwave', x: cx, y: cy, r0: 20, r1: rad * 1.18, color: '#78e8ff', width: 22, fill: true, dur: 0.48 });
          spawnEffect(world, { kind: 'seal_stamp', x: cx, y: cy, text: '六脈', color: '#baf6ff', dur: 0.95 });
          spawnParticles(world, cx, cy, 46, { color: cols, shape: 'spark', speedMin: 110, speedMax: 360 });
          foes.forEach((e) => {
            if (!e.dead && dist2D(cx, cy, e.x, e.y) <= rad + e.radius) {
              // Gentle implode pull toward hex center on convergence!
              const pa = angleTo(e.x, e.y, cx, cy);
              const pullD = Math.min(90, dist2D(e.x, e.y, cx, cy) * 0.6);
              e.pullStartX = e.x;
              e.pullStartY = e.y;
              e.pullEndX = clamp(e.x + Math.cos(pa) * pullD, 95, world.arena.w - 95);
              e.pullEndY = clamp(e.y + Math.sin(pa) * pullD, 95, world.arena.h - 95);
              e.pullT = 0.001;
              e.pullDur = 0.12;
              const execBonus = Math.min(240, Math.round((e.maxHp - e.hp) * 0.1));
              dealDamage(world, save, cb, hero, e, hero.atk * 1.7 + execBonus, { stun: 0.55, color: '#8ef6ff' });
            }
          });
        },
      });
      break;
    }

    /* ================= HƯ TRÚC — TIÊU DAO BĂNG HỎA ĐẠI TÔNG SƯ ================= */
    case 'ht_q': {
      // BOOMERANG SINH TỬ PHÙ: 3 ice talismans fly out AND boomerang back to Hư Trúc (+25% dmg + Qi on return!)
      AudioFX.play('ht_q');
      const spread = [-0.22, 0, 0.22];
      spread.forEach((off) => {
        const a = aim.angle + off;
        world.projectiles.push({
          kind: 'ice_talisman',
          team: hero.team,
          owner: hero,
          volleyId,
          x: hero.x + Math.cos(a) * 24,
          y: hero.y + Math.sin(a) * 24,
          vx: Math.cos(a) * 840,
          vy: Math.sin(a) * 840,
          radius: 22,
          dmg: Math.round(hero.atk * 0.98),
          color: '#7ef4ff',
          life: 1.3,
          t: 0,
          pierce: true,
          boomerang: true,
          returnDelay: 0.38,
          hitSet: new Set(),
          applyIce: true,
          iceCount: 1,
          seed: Math.random() * 10,
        });
      });
      break;
    }
    case 'ht_w': {
      // THIÊN SƠN CHIẾT MAI THỦ: Grapple-dash through target, freeze 0.8s, drain 6.5% MaxHP & vault behind enemy!
      AudioFX.play('ht_w');
      const ox = hero.x;
      const oy = hero.y;
      let targetFoe: Unit | null = null;
      let bestD = 370;
      foes.forEach((e) => {
        if (e.dead || (e.stealthTimer && e.stealthTimer > 0 && dist2D(ox, oy, e.x, e.y) > 120)) return;
        const d = dist2D(aim.x, aim.y, e.x, e.y);
        if (d < bestD && dist2D(ox, oy, e.x, e.y) <= 420) {
          bestD = d;
          targetFoe = e;
        }
      });

      const dashAng = targetFoe ? angleTo(ox, oy, (targetFoe as Unit).x, (targetFoe as Unit).y) : aim.angle;
      const destDist = targetFoe
        ? Math.min(390, dist2D(ox, oy, (targetFoe as Unit).x, (targetFoe as Unit).y) + 88)
        : Math.max(185, Math.min(340, aim.dist));
      const nx = clamp(ox + Math.cos(dashAng) * destDist, 95, world.arena.w - 95);
      const ny = clamp(oy + Math.sin(dashAng) * destDist, 95, world.arena.h - 95);

      for (let i = 1; i <= 4; i++) {
        spawnEffect(world, {
          kind: 'afterimage',
          x: lerp(ox, nx, i / 5),
          y: lerp(oy, ny, i / 5),
          charId: hero.def.id,
          facing: dashAng,
          color: '#68f2c8',
          dur: 0.38,
        });
      }
      hero.dashStartX = ox;
      hero.dashStartY = oy;
      hero.dashEndX = nx;
      hero.dashEndY = ny;
      hero.dashT = 0.001;
      hero.dashDur = 0.14;
      hero.invulnTimer = Math.max(hero.invulnTimer, 0.28);
      hero.perfectDodgeTimer = Math.max(hero.perfectDodgeTimer, 0.24);
      hero.moveTarget = null;

      world.delayedActions.push({
        t: 0.12,
        fn: () => {
          if (hero.dead) return;
          const strikeX = targetFoe && !(targetFoe as Unit).dead ? (targetFoe as Unit).x : hero.x;
          const strikeY = targetFoe && !(targetFoe as Unit).dead ? (targetFoe as Unit).y : hero.y;
          AudioFX.play('ht_e');
          spawnEffect(world, { kind: 'slash_arc', x: strikeX, y: strikeY, angle: dashAng + Math.PI, radius: 135, sweep: Math.PI * 1.6, width: 22, color: '#68f2c8', dur: 0.3 });
          spawnEffect(world, { kind: 'shockwave', x: strikeX, y: strikeY, r0: 14, r1: 150, color: '#8af6ff', width: 12, dur: 0.34 });
          let hitAny = false;
          foes.forEach((e) => {
            if (!e.dead && (dist2D(strikeX, strikeY, e.x, e.y) <= 155 + e.radius || dist2D(hero.x, hero.y, e.x, e.y) <= 140 + e.radius)) {
              hitAny = true;
              dealDamage(world, save, cb, hero, e, hero.atk * 1.38, {
                freeze: 0.78,
                applyIce: true,
                iceCount: 2,
                color: '#8cf8ff',
              });
            }
          });
          const healAmt = Math.round(hero.maxHp * (hitAny ? 0.068 : 0.036) * pvpSustain);
          hero.hp = Math.min(hero.maxHp, hero.hp + healAmt);
          spawnFloater(world, hero.x, hero.y - 26, `☯ CHIẾT MAI HOÁN VỊ • +${healAmt} HP`, '#7df7ce', 16, true);
        },
      });
      break;
    }
    case 'ht_e': {
      // TIỂU VÔ TƯỚNG • TAM CHÂU HỘ PHÁP: Summons 3 Orbiting Yin-Yang Orbs for 4.0s that destroy enemy projectiles & slash foes!
      AudioFX.play('ht_w');
      hero.orbitOrbsTimer = 4.0;
      hero.orbitOrbsTick = 0.08;
      const shAmt = addShield(245, 3.8);
      hero.speedBoostTimer = Math.max(hero.speedBoostTimer, 2.0);
      spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 16, r1: 155, color: '#68f2c8', width: 14, dur: 0.4 });
      spawnEffect(world, { kind: 'seal_stamp', x: hero.x, y: hero.y - 26, text: '無相', color: '#9cfaff', dur: 0.8 });
      spawnFloater(world, hero.x, hero.y - 30, `☯ TAM CHÂU ÂM DƯƠNG (+${shAmt} GIÁP • 4.0s)!`, '#8efae2', 16, true);
      break;
    }
    case 'ht_r': {
      // THIÊN SƠN LỤC DƯƠNG CHƯỞNG • ĐẠI PHÁO LƯỠNG NGHI: 780px piercing Fire-Ice Double-Helix Beam Cannon!
      AudioFX.play('ht_r');
      const ang = aim.angle;
      const beamLen = 780;
      const beamHalfW = 74;
      const sx = hero.x + Math.cos(ang) * 24;
      const sy = hero.y + Math.sin(ang) * 24;
      const ex = sx + Math.cos(ang) * beamLen;
      const ey = sy + Math.sin(ang) * beamLen;

      // Brief 0.34s Yin-Yang palm convergence charge at caster
      spawnEffect(world, { kind: 'taiji_collide', x: sx + Math.cos(ang) * 26, y: sy + Math.sin(ang) * 26, radius: 85, dur: 0.42 });
      spawnEffect(world, { kind: 'seal_stamp', x: hero.x, y: hero.y - 34, text: '六陽', color: '#fff3c2', dur: 1.0 });

      world.delayedActions.push({
        t: 0.34,
        fn: () => {
          if (hero.dead) return;
          AudioFX.play('ht_e');
          AudioFX.play('crit');
          addScreenJuice(world, 0.72, 0.065, '#8ef5ff', 0.34);
          triggerGpuShockwave(world, sx, sy, { dur: 0.72, amplitude: 22, wavelength: 145, speed: 680 });
          spawnEffect(world, { kind: 'taiji_cannon', x1: sx, y1: sy, x2: ex, y2: ey, width: 58, dur: 0.78 });
          spawnParticles(world, sx, sy, 52, {
            color: ['#ff6833', '#6ef2ff', '#ffffff', '#ffe078'],
            angle: ang,
            spread: 0.45,
            speedMin: 180,
            speedMax: 520,
            sizeMax: 8,
            shape: 'spark',
          });

          // Hit every enemy along the 780px beam corridor + globally detonate ALL Sinh Tử Phù stacks!
          const bdx = ex - sx;
          const bdy = ey - sy;
          const bLenSq = Math.max(1, bdx * bdx + bdy * bdy);
          foes.forEach((e) => {
            if (e.dead) return;
            const proj = clamp(((e.x - sx) * bdx + (e.y - sy) * bdy) / bLenSq, 0, 1);
            const cx = sx + bdx * proj;
            const cy = sy + bdy * proj;
            const inBeam = dist2D(e.x, e.y, cx, cy) <= beamHalfW + e.radius;
            const stacks = e.iceStacks || 0;
            if (inBeam) {
              e.pullStartX = e.x;
              e.pullStartY = e.y;
              e.pullEndX = clamp(e.x + Math.cos(ang) * 90, 95, world.arena.w - 95);
              e.pullEndY = clamp(e.y + Math.sin(ang) * 90, 95, world.arena.h - 95);
              e.pullT = 0.001;
              e.pullDur = 0.14;
              dealDamage(world, save, cb, hero, e, hero.atk * 2.15, { freeze: 0.72, color: '#ff9457' });
            }
            if (stacks > 0) {
              e.iceStacks = 0;
              spawnEffect(world, { kind: 'ice_pillar', layer: 'sorted', x: e.x, y: e.y, dur: 1.05 });
              const shatter = Math.round(hero.atk * (0.48 * stacks));
              dealDamage(world, save, cb, hero, e, shatter, { color: '#9cfaff' });
              const heal = Math.round(hero.maxHp * 0.025 * stacks * pvpSustain);
              hero.hp = Math.min(hero.maxHp, hero.hp + heal);
              spawnFloater(world, e.x, e.y - 44, `KÍCH NỔ ${stacks} SINH TỬ PHÙ (+${heal} HP)!`, '#9cfaff', 17, true);
            }
          });
        },
      });
      break;
    }

    /* ================= CƯU MA TRÍ — ĐẠI LUÂN MINH VƯƠNG (72 TUYỆT KỸ) ================= */
    case 'cmt_q': {
      // HỎA DIỄM ĐAO • THẬP TỰ HỘI TỤ: 2 curved Flame Sabers arc outward and CONVERGE into a fiery X (shared volleyId!)
      AudioFX.play('cmt_w');
      spawnEffect(world, { kind: 'slash_arc', x: hero.x, y: hero.y, angle: aim.angle, radius: 78, sweep: 2.0, width: 16, color: '#ff7b24', dur: 0.24 });
      [-1, 1].forEach((side) => {
        const launchA = aim.angle + side * 0.44;
        world.projectiles.push({
          kind: 'flame_blade',
          team: hero.team,
          owner: hero,
          volleyId,
          x: hero.x + Math.cos(launchA) * 30,
          y: hero.y + Math.sin(launchA) * 30,
          vx: Math.cos(launchA) * 780,
          vy: Math.sin(launchA) * 780,
          radius: 36,
          bladeR: 46,
          dmg: Math.round(hero.atk * 1.24 * empMult),
          color: '#ff6e24',
          lightR: 92,
          life: 0.72,
          t: 0,
          pierce: true,
          curveSign: -side,
          curveRate: 1.55,
          hitSet: new Set(),
          fireTimer: 0,
        });
      });
      addScreenJuice(world, 0.24);
      break;
    }
    case 'cmt_w': {
      // NIÊM HOA CHỈ • KIM CANG LIÊN HOÀN: Fast Golden Finger stunning + chaining, plus Kim Cang Shield & tactical backstep!
      AudioFX.play('cmt_q');
      const shAmt = addShield(180, 2.2);
      const art = SHAOLIN_72[hero.shaolinIdx % SHAOLIN_72.length];
      world.projectiles.push({
        kind: 'shaolin_finger',
        team: hero.team,
        owner: hero,
        volleyId,
        x: hero.x + Math.cos(aim.angle) * 28,
        y: hero.y + Math.sin(aim.angle) * 28,
        vx: Math.cos(aim.angle) * 1160,
        vy: Math.sin(aim.angle) * 1160,
        radius: 22,
        dmg: Math.round(hero.atk * 1.42 * empMult),
        color: art.color,
        hanzi: art.short,
        life: 0.65,
        t: 0,
        pierce: false,
        stunDur: 0.85,
        chainLeft: 2,
        hitSet: new Set(),
      });
      // Tactical mage backstep 105px away from aim direction
      const backA = aim.angle + Math.PI;
      hero.dashStartX = hero.x;
      hero.dashStartY = hero.y;
      hero.dashEndX = clamp(hero.x + Math.cos(backA) * 105, 95, world.arena.w - 95);
      hero.dashEndY = clamp(hero.y + Math.sin(backA) * 105, 95, world.arena.h - 95);
      hero.dashT = 0.001;
      hero.dashDur = 0.12;
      spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 12, r1: 88, color: '#ffdf6b', width: 8, dur: 0.28 });
      spawnFloater(world, hero.x, hero.y - 24, `+${shAmt} KIM CANG GIÁP`, '#ffe899', 13);
      break;
    }
    case 'cmt_e': {
      // BÀN NHƯỢC CHƯỞNG • NHƯ LAI CẤM ĐỊA: Sky Buddha Palm slams down, stuns center & knocks outer foes away!
      AudioFX.play('cmt_e');
      const cx = aim.x;
      const cy = aim.y;
      const rad = 178;
      spawnEffect(world, { kind: 'buddha_palm', x: cx, y: cy, radius: rad, dur: 1.05 });
      world.delayedActions.push({
        t: 0.54,
        fn: () => {
          AudioFX.play('tp_e');
          addScreenJuice(world, 0.56, 0.05, '#ffcf54', 0.22);
          triggerGpuShockwave(world, cx, cy, { dur: 0.6, amplitude: 20, wavelength: 130, speed: 560 });
          spawnDecal(world, { kind: 'crater', x: cx, y: cy, radius: rad * 0.95, dur: 3.8 });
          spawnEffect(world, { kind: 'shockwave', x: cx, y: cy, r0: 20, r1: rad * 1.15, color: '#ffcf54', width: 20, fill: true, dur: 0.45 });
          spawnParticles(world, cx, cy, 52, { color: ['#fff5bd', '#ffbe38', '#ff641c'], speedMin: 100, speedMax: 380, sizeMax: 7 });
          foes.forEach((e) => {
            if (!e.dead && dist2D(cx, cy, e.x, e.y) <= rad + e.radius) {
              const ka = angleTo(cx, cy, e.x, e.y);
              e.pullStartX = e.x;
              e.pullStartY = e.y;
              e.pullEndX = clamp(e.x + Math.cos(ka) * 85, 95, world.arena.w - 95);
              e.pullEndY = clamp(e.y + Math.sin(ka) * 85, 95, world.arena.h - 95);
              e.pullT = 0.001;
              e.pullDur = 0.14;
              dealDamage(world, save, cb, hero, e, hero.atk * 1.82 * empMult, { stun: 0.85, color: '#ffd966' });
            }
          });
        },
      });
      break;
    }
    case 'cmt_r': {
      // ĐẠI LUÂN MINH VƯƠNG • HỎA LUÂN PHÁP TƯỚNG: 5.5s Transformation! 3 Giant Orbiting Flame Wheels + Auto Flame Sabers + 35% CDR!
      AudioFX.play('cmt_r');
      hero.dharmaFormTimer = 5.5;
      hero.dharmaFireTick = 0.2;
      hero.dharmaWheelTick = 0.15;
      const shAmt = addShield(290, 5.5);
      // Trim active Q/W/E cooldowns by 45% upon ascending!
      for (let k = 0; k < 3; k++) hero.cds[k] *= 0.55;

      spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 18, r1: 260, color: '#ff9628', width: 22, fill: true, dur: 0.55 });
      spawnEffect(world, { kind: 'seal_stamp', x: hero.x, y: hero.y - 36, text: '明王', color: '#ffe578', dur: 1.2 });
      spawnParticles(world, hero.x, hero.y, 64, { color: ['#fff6c2', '#ffb838', '#ff541c'], speedMin: 120, speedMax: 420, sizeMax: 8 });
      spawnFloater(world, hero.x, hero.y - 42, `☸ PHÁP TƯỚNG MINH VƯƠNG (+${shAmt} GIÁP • 5.5s)!`, '#ffe578', 18, true);

      // Initial Dharma Nova knocks back & scorches nearby enemies
      foes.forEach((e) => {
        if (!e.dead && dist2D(hero.x, hero.y, e.x, e.y) <= 250 + e.radius) {
          dealDamage(world, save, cb, hero, e, hero.atk * 1.4 * empMult, { stun: 0.55, color: '#ffcf54' });
        }
      });
      break;
    }

    /* ================= MỘ DUNG PHỤC — KIẾM KHÁCH SÁT THỦ BẮC ĐẨU ================= */
    case 'mdp_q': {
      // THAM HỢP CHỈ • XUYÊN TINH CHẤN: Ultra-fast 620px silver piercing snipe — hitting enemy cuts W cooldown by 1.05s!
      AudioFX.play('mdp_q');
      world.projectiles.push({
        kind: 'star_sword',
        team: hero.team,
        owner: hero,
        volleyId,
        x: hero.x + Math.cos(aim.angle) * 28,
        y: hero.y + Math.sin(aim.angle) * 28,
        vx: Math.cos(aim.angle) * 1340,
        vy: Math.sin(aim.angle) * 1340,
        radius: 20,
        dmg: Math.round(hero.atk * 1.1),
        color: '#c2d8ff',
        len: 122,
        width: 14,
        lightR: 105,
        life: 0.54,
        t: 0,
        pierce: true,
        applyStar: true,
        onHitReduceW: 1.05,
        hitSet: new Set(),
        seed: Math.random() * 10,
      });
      spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 10, r1: 66, color: '#9eb8ff', width: 8, dur: 0.24 });
      break;
    }
    case 'mdp_w': {
      // YẾN TỬ PHI VÂN • TÀN ẢNH LIÊN KIẾM: Dash leaving Starlight Clone behind; 0.36s later clone slashes a beam back to Mộ Dung Phục!
      AudioFX.play('mdp_w');
      const ox = hero.x;
      const oy = hero.y;
      const dashDist = Math.min(330, Math.max(185, aim.dist));
      const nx = clamp(ox + Math.cos(aim.angle) * dashDist, 95, world.arena.w - 95);
      const ny = clamp(oy + Math.sin(aim.angle) * dashDist, 95, world.arena.h - 95);

      // Leave persistent Echo Sword Clone at departure point
      spawnEffect(world, {
        kind: 'afterimage',
        x: ox,
        y: oy,
        charId: hero.def.id,
        facing: aim.angle,
        color: '#b8d4ff',
        dur: 0.52,
      });
      for (let i = 1; i <= 3; i++) {
        spawnEffect(world, {
          kind: 'afterimage',
          x: lerp(ox, nx, i / 4),
          y: lerp(oy, ny, i / 4),
          charId: hero.def.id,
          facing: aim.angle,
          color: '#8ea8ff',
          dur: 0.28,
        });
      }
      hero.dashStartX = ox;
      hero.dashStartY = oy;
      hero.dashEndX = nx;
      hero.dashEndY = ny;
      hero.dashT = 0.001;
      hero.dashDur = 0.13;
      hero.invulnTimer = Math.max(hero.invulnTimer, 0.21);
      hero.perfectDodgeTimer = Math.max(hero.perfectDodgeTimer, 0.22);
      addShield(135, 2.5);

      // Arrival crescent slash
      world.delayedActions.push({
        t: 0.12,
        fn: () => {
          if (hero.dead) return;
          AudioFX.play('sword');
          spawnEffect(world, { kind: 'slash_arc', x: hero.x, y: hero.y, angle: aim.angle, radius: 132, sweep: Math.PI * 1.5, width: 22, color: '#9eb8ff', dur: 0.28 });
          foes.forEach((e) => {
            if (!e.dead && dist2D(hero.x, hero.y, e.x, e.y) <= 145 + e.radius) {
              e.slowTimer = Math.max(e.slowTimer, 1.3);
              dealDamage(world, save, cb, hero, e, hero.atk * 0.82, { applyStar: true, color: '#c2d8ff' });
            }
          });
        },
      });

      // Delayed Echo Clone line-cut connecting old position (ox, oy) -> new position (hero.x, hero.y)!
      world.delayedActions.push({
        t: 0.36,
        fn: () => {
          if (hero.dead) return;
          AudioFX.play('mdp_q');
          const ex = hero.x;
          const ey = hero.y;
          spawnEffect(world, { kind: 'constellation_slash', x1: ox, y1: oy - 18, x2: ex, y2: ey - 18, color: '#a8c6ff', width: 16, dur: 0.38 });
          const dx = ex - ox;
          const dy = ey - oy;
          const lenSq = Math.max(1, dx * dx + dy * dy);
          foes.forEach((e) => {
            if (e.dead) return;
            const proj = clamp(((e.x - ox) * dx + (e.y - oy) * dy) / lenSq, 0, 1);
            const cx = ox + dx * proj;
            const cy = oy + dy * proj;
            if (dist2D(e.x, e.y, cx, cy) <= 68 + e.radius) {
              dealDamage(world, save, cb, hero, e, hero.atk * 0.87, { applyStar: true, color: '#ffe588' });
              spawnFloater(world, e.x, e.y - 30, '✦ TÀN ẢNH LIÊN KIẾM!', '#dce8ff', 15, true);
            }
          });
        },
      });
      break;
    }
    case 'mdp_e': {
      // ĐẨU CHUYỂN TINH DI: 0.93s Reflect Mirror absorbs 41% incoming dmg & reflects projectiles, then slashes stored dmg back!
      AudioFX.play('mdp_e');
      const shAmt = addShield(155, 2.5);
      hero.reflectTimer = 0.93;
      hero.reflectDamageStored = 0;
      hero.starStacks = Math.min(3, (hero.starStacks || 0) + 1);
      spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 14, r1: 115, color: '#9eb8ff', width: 12, dur: 0.36 });
      spawnEffect(world, { kind: 'seal_stamp', x: hero.x, y: hero.y - 26, text: '星移', color: '#dce8ff', dur: 0.85 });
      spawnFloater(world, hero.x, hero.y - 30, `🪞 ĐẨU CHUYỂN TINH DI (+${shAmt} GIÁP • PHẢN KÍNH)!`, '#c8dcff', 16, true);

      // 0.72s later: unleash stored counter-slash in aimed direction ("Gậy ông đập lưng ông"!)
      const slashAng = aim.angle;
      world.delayedActions.push({
        t: 0.72,
        fn: () => {
          if (hero.dead) return;
          const stored = hero.reflectDamageStored || 0;
          hero.reflectDamageStored = 0;
          const returnMult = hero.isPvp ? 0.8 : 1.12;
          const counterBonus = Math.min(hero.isPvp ? 365 : 880, Math.round(stored * returnMult));
          AudioFX.play('crit');
          const sx = hero.x;
          const sy = hero.y;
          const ex = sx + Math.cos(slashAng) * 370;
          const ey = sy + Math.sin(slashAng) * 370;
          spawnEffect(world, { kind: 'constellation_slash', x1: sx, y1: sy - 20, x2: ex, y2: ey - 20, color: counterBonus > 0 ? '#ffe588' : '#a8c6ff', width: counterBonus > 0 ? 24 : 16, dur: 0.42 });
          spawnEffect(world, { kind: 'slash_arc', x: sx, y: sy, angle: slashAng, radius: 180, sweep: 1.5, width: 22, color: '#dce8ff', dur: 0.28 });
          if (counterBonus > 0) {
            spawnFloater(world, sx, sy - 38, `✦ HOÀN THI BỈ THÂN (+${counterBonus} ST)!`, '#ffe899', 18, true);
          }
          const dx = ex - sx;
          const dy = ey - sy;
          const lenSq = Math.max(1, dx * dx + dy * dy);
          foes.forEach((e) => {
            if (e.dead) return;
            const proj = clamp(((e.x - sx) * dx + (e.y - sy) * dy) / lenSq, 0, 1);
            const cx = sx + dx * proj;
            const cy = sy + dy * proj;
            if (dist2D(e.x, e.y, cx, cy) <= 78 + e.radius) {
              dealDamage(world, save, cb, hero, e, hero.atk * 0.97 + counterBonus, {
                applyStar: true,
                stun: counterBonus > 150 ? 0.45 : 0,
                color: counterBonus > 0 ? '#ffe899' : '#c2d8ff',
              });
            }
          });
        },
      });
      break;
    }
    case 'mdp_r': {
      // BẮC ĐẨU THẤT TINH TRẢM • VÔ ẢNH LIÊN HOÀN: UNTARGETABLE 7-SLASH BIG DIPPER OMNISLASH + EXECUTE!
      AudioFX.play('mdp_r');
      addShield(60, 2.4);
      // Pick focus anchor: nearest visible enemy to cursor (respects Stealth!)
      let focus: Unit | null = null;
      let bestD = 320;
      foes.forEach((e) => {
        if (e.dead || (e.stealthTimer && e.stealthTimer > 0 && dist2D(hero.x, hero.y, e.x, e.y) > 120)) return;
        const d = dist2D(aim.x, aim.y, e.x, e.y);
        if (d < bestD) {
          bestD = d;
          focus = e;
        }
      });

      const anchorX = focus ? (focus as Unit).x : aim.x;
      const anchorY = focus ? (focus as Unit).y : aim.y;
      hero.invulnTimer = Math.max(hero.invulnTimer, 0.7);
      hero.moveTarget = null;
      spawnEffect(world, { kind: 'seal_stamp', x: anchorX, y: anchorY - 36, text: '北斗七星', color: '#dce8ff', dur: 1.25 });

      // 7 Big Dipper constellation slash angles sweeping across the target!
      const starOffsets: Array<[number, number]> = [
        [-135, -75],
        [120, -90],
        [-125, 45],
        [135, 35],
        [-95, -105],
        [110, 95],
        [0, 0],
      ];

      let prevX = hero.x;
      let prevY = hero.y;

      for (let k = 0; k < 7; k++) {
        world.delayedActions.push({
          t: k * 0.135,
          fn: () => {
            if (hero.dead) return;
            const liveTgt =
              focus && !(focus as Unit).dead && !((focus as Unit).stealthTimer && (focus as Unit).stealthTimer! > 0)
                ? (focus as Unit)
                : foes.find((e) => !e.dead && !(e.stealthTimer && e.stealthTimer > 0)) || null;
            const cx = liveTgt ? liveTgt.x : anchorX;
            const cy = liveTgt ? liveTgt.y : anchorY;
            const isFinisher = k === 6;
            const [ox, oy] = starOffsets[k];
            const nx = clamp(cx + (isFinisher ? -90 : ox), 95, world.arena.w - 95);
            const ny = clamp(cy + (isFinisher ? 20 : oy), 95, world.arena.h - 95);

            // Spawn starlight afterimage at jump origin + Big Dipper constellation slash line across target!
            spawnEffect(world, {
              kind: 'afterimage',
              x: prevX,
              y: prevY,
              charId: hero.def.id,
              facing: angleTo(prevX, prevY, nx, ny),
              color: isFinisher ? '#ffe588' : '#a8c6ff',
              dur: 0.35,
            });
            spawnEffect(world, {
              kind: 'constellation_slash',
              x1: prevX,
              y1: prevY - 22,
              x2: nx,
              y2: ny - 22,
              color: isFinisher ? '#ffe588' : k % 2 === 0 ? '#8ea8ff' : '#dce8ff',
              width: isFinisher ? 26 : 16,
              dur: isFinisher ? 0.65 : 0.48,
            });
            if (isFinisher) {
              // Giant Cross Finisher Slash on the 7th star!
              spawnEffect(world, { kind: 'constellation_slash', x1: cx - 150, y1: cy - 110, x2: cx + 150, y2: cy + 90, color: '#ffe588', width: 24, dur: 0.65 });
              spawnEffect(world, { kind: 'constellation_slash', x1: cx + 150, y1: cy - 110, x2: cx - 150, y2: cy + 90, color: '#a8c6ff', width: 22, dur: 0.65 });
              triggerGpuShockwave(world, cx, cy, { dur: 0.65, amplitude: 22, wavelength: 140, speed: 620 });
              addScreenJuice(world, 0.62, 0.06, '#dce8ff', 0.3);
            }

            hero.x = nx;
            hero.y = ny;
            hero.facing = angleTo(nx, ny, cx, cy);
            hero.attackAnim = 1.0;
            hero.castPose = 0.25;
            prevX = nx;
            prevY = ny;

            AudioFX.play(isFinisher ? 'crit' : 'sword');
            spawnParticles(world, cx, cy, isFinisher ? 44 : 14, {
              color: ['#ffffff', '#a8c6ff', '#ffe588'],
              speedMin: 90,
              speedMax: isFinisher ? 380 : 240,
              shape: 'spark',
            });

            foes.forEach((e) => {
              if (e.dead) return;
              if (dist2D(cx, cy, e.x, e.y) <= (isFinisher ? 210 : 175) + e.radius) {
                const missingHpPct = clamp(1 - e.hp / Math.max(1, e.maxHp), 0, 0.75);
                const execMult = isFinisher ? 1.25 * (1 + missingHpPct * 0.32) : 0.45;
                dealDamage(world, save, cb, hero, e, hero.atk * execMult, {
                  stun: isFinisher ? 0.55 : 0,
                  applyStar: true,
                  color: isFinisher ? '#ffe899' : '#c2d8ff',
                  volleyId: isFinisher ? volleyId + '_fin' : volleyId,
                });
              }
            });
          },
        });
      }
      break;
    }

    /* ================= DU THẢN CHI — CHIẾN BINH MẶT NẠ SẮT JUGGERNAUT ================= */
    case 'dtc_q': {
      // BĂNG TẰM ĐỘC XÍCH: Launches a giant Frost-Venom Worm that latches a 2.2s draining chain tether onto the hit target!
      AudioFX.play('dtc_q');
      spawnEffect(world, { kind: 'slash_arc', x: hero.x, y: hero.y, angle: aim.angle, radius: 85, sweep: 1.5, width: 18, color: '#3cf0be', dur: 0.22 });
      world.projectiles.push({
        kind: 'venom_frost',
        team: hero.team,
        owner: hero,
        volleyId,
        x: hero.x + Math.cos(aim.angle) * 28,
        y: hero.y + Math.sin(aim.angle) * 28,
        vx: Math.cos(aim.angle) * 860,
        vy: Math.sin(aim.angle) * 860,
        baseAngle: aim.angle,
        radius: 30,
        dmg: Math.round(hero.atk * 1.12),
        color: '#3cf0be',
        lightR: 96,
        life: 0.66,
        t: 0,
        pierce: false,
        applyVenom: true,
        venomCount: 1,
        attachTether: true,
        hitSet: new Set(),
        seed: Math.random() * 12,
        trail: [],
      });
      break;
    }
    case 'dtc_w': {
      // HỦ THI ĐỘC CHƯỚNG • CUỒNG LỘ HÀN ĐÀM: Unstoppable 340px Juggernaut Charge knocking foes aside & leaving 4 Frost-Venom pools!
      AudioFX.play('dtc_w');
      const ox = hero.x;
      const oy = hero.y;
      const chargeDist = Math.min(340, Math.max(195, aim.dist));
      const nx = clamp(ox + Math.cos(aim.angle) * chargeDist, 95, world.arena.w - 95);
      const ny = clamp(oy + Math.sin(aim.angle) * chargeDist, 95, world.arena.h - 95);

      hero.stunTimer = 0;
      hero.freezeTimer = 0;
      hero.slowTimer = 0;
      hero.unstoppableTimer = 0.55;
      hero.dashStartX = ox;
      hero.dashStartY = oy;
      hero.dashEndX = nx;
      hero.dashEndY = ny;
      hero.dashT = 0.001;
      hero.dashDur = 0.26;
      hero.moveTarget = null;
      spawnFloater(world, ox, oy - 28, '🦂 MIỄN KHỐNG CHẾ • LAO HÚC!', '#5cf7cc', 15, true);

      // Leave 4 consecutive Frost-Venom Toxic Pools along the charge path!
      for (let step = 0; step < 4; step++) {
        world.delayedActions.push({
          t: step * 0.065,
          fn: () => {
            const f = (step + 1) / 4;
            const px = lerp(ox, nx, f);
            const py = lerp(oy, ny, f);
            spawnDecal(world, {
              kind: 'venom_frost_pool',
              team: hero.team,
              owner: hero,
              x: px,
              y: py,
              radius: 95,
              dur: 3.45,
              tickRate: 0.57,
            });
            spawnEffect(world, { kind: 'shockwave', x: px, y: py, r0: 14, r1: 105, color: '#3cf0be', width: 10, dur: 0.3 });
            spawnParticles(world, px, py, 16, { color: ['#b4ffec', '#3cf0be', '#42e878'], speedMin: 60, speedMax: 220 });
            foes.forEach((e) => {
              if (!e.dead && dist2D(px, py, e.x, e.y) <= 102 + e.radius) {
                const ka = angleTo(px, py, e.x, e.y);
                e.pullStartX = e.x;
                e.pullStartY = e.y;
                e.pullEndX = clamp(e.x + Math.cos(ka) * 65, 95, world.arena.w - 95);
                e.pullEndY = clamp(e.y + Math.sin(ka) * 65, 95, world.arena.h - 95);
                e.pullT = 0.001;
                e.pullDur = 0.12;
                e.slowTimer = Math.max(e.slowTimer, 1.9);
                dealDamage(world, save, cb, hero, e, hero.atk * 0.73, {
                  applyVenom: true,
                  venomCount: 1,
                  color: '#7ef7d6',
                  volleyId,
                });
              }
            });
          },
        });
      }
      addScreenJuice(world, 0.32);
      break;
    }
    case 'dtc_e': {
      // DỊCH CÂN KINH • HẤP ĐỘC BẠO HUYẾT: Sacrifice 8% current HP & cleanse CC to enter 3.6s Berserk Overdrive!
      AudioFX.play('dtc_e');
      hero.pullT = 0;
      hero.stunTimer = 0;
      hero.freezeTimer = 0;
      hero.slowTimer = 0;
      hero.unstoppableTimer = Math.max(hero.unstoppableTimer || 0, 0.35);
      const hpCost = hero.hp > 180 ? Math.round(hero.hp * 0.08) : 0;
      hero.hp = Math.max(1, hero.hp - hpCost);
      const shAmt = addShield(285, 4.0);
      hero.berserkTimer = 3.6;
      hero.empNextAA = true;

      spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 16, r1: 195, color: '#ffd866', width: 16, fill: true, dur: 0.42 });
      spawnEffect(world, { kind: 'seal_stamp', x: hero.x, y: hero.y - 26, text: '易筋', color: '#ffe585', dur: 0.85 });
      spawnParticles(world, hero.x, hero.y, 38, { color: ['#ffe899', '#3cf0be', '#ff6438'], speedMin: 80, speedMax: 300 });
      spawnFloater(world, hero.x, hero.y - 32, `🛡 DỊCH CÂN CUỒNG HUYẾT (+${shAmt} GIÁP • +28% TỐC ĐÁNH)!`, '#ffe899', 17, true);
      addScreenJuice(world, 0.3);
      break;
    }
    case 'dtc_r': {
      // BĂNG TẰM VƯƠNG • KHỔNG LỒ HÓA & ĐÀN 6 BĂNG TẰM TRUY SÁT HÚT MÁU!
      AudioFX.play('dtc_r');
      hero.stunTimer = 0;
      hero.freezeTimer = 0;
      hero.slowTimer = 0;
      hero.giantTimer = 4.6;
      hero.unstoppableTimer = 1.05;
      const shAmt = addShield(268, 4.3);
      hero.speedBoostTimer = Math.max(hero.speedBoostTimer, 2.5);

      spawnEffect(world, { kind: 'seal_stamp', x: hero.x, y: hero.y - 36, text: '冰蠶王', color: '#9cfaff', dur: 1.25 });
      spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 20, r1: 245, color: '#3cf0be', width: 22, fill: true, dur: 0.5 });
      triggerGpuShockwave(world, hero.x, hero.y, { dur: 0.78, amplitude: 24, wavelength: 150, speed: 650 });
      addScreenJuice(world, 0.65, 0.06, '#5cf7d2', 0.3);
      spawnParticles(world, hero.x, hero.y, 70, { color: ['#ffffff', '#8ef8ff', '#3cf0be', '#46e87a'], speedMin: 120, speedMax: 420, sizeMax: 8 });
      spawnFloater(world, hero.x, hero.y - 42, `🦂 KHỔNG LỒ HÓA (+${shAmt} GIÁP) • 6 BĂNG TẰM VƯƠNG!`, '#6effcf', 18, true);

      // Immediate Frost-Venom shockwave around Du Thản Chi freezes adjacent enemies
      foes.forEach((e) => {
        if (!e.dead && dist2D(hero.x, hero.y, e.x, e.y) <= 230 + e.radius) {
          dealDamage(world, save, cb, hero, e, hero.atk * 1.14, {
            freeze: 0.58,
            applyVenom: true,
            venomCount: 1,
            color: '#7ef8dc',
          });
        }
      });

      // Unleash 6 Living Giant Frost-Venom Silkworms spiraling outward then HUNTING enemies across the arena & lifestealing!
      for (let k = 0; k < 6; k++) {
        world.delayedActions.push({
          t: k * 0.09,
          fn: () => {
            if (hero.dead) return;
            AudioFX.play('dtc_q');
            const a = aim.angle + ((k - 2.5) / 3) * Math.PI * 0.85;
            world.projectiles.push({
              kind: 'venom_frost',
              team: hero.team,
              owner: hero,
              isUlt: true,
              isWormUlt: true,
              volleyId,
              x: hero.x + Math.cos(a) * 34,
              y: hero.y + Math.sin(a) * 34,
              vx: Math.cos(a) * 560,
              vy: Math.sin(a) * 560,
              baseAngle: a,
              radius: 32,
              dmg: Math.round(hero.atk * 0.89),
              color: '#3cf0be',
              lightR: 100,
              life: 2.4,
              t: 0,
              pierce: false,
              applyVenom: true,
              venomCount: 1,
              lifestealPct: hero.isPvp ? 0.12 : 0.155,
              hitSet: new Set(),
              seed: k * 1.9,
              fireTimer: 0,
              trail: [],
            });
          },
        });
      }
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
  const healPct = hero.isPvp ? 0.2 : 0.28;
  const healAmt = Math.round(hero.maxHp * healPct);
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
