import { AudioFX } from '../audio/AudioFX';
import { SHAOLIN_72 } from '../data/champions';
import { BOSS_BANTER } from '../data/story';
import type { ChampionId, SaveData, Unit, WorldState } from '../types/game';
import { type CombatCallbacks, dealDamage, performBasicAttack } from './combat';
import { angleTo, clamp, dist2D, lerp, pointToSegDist } from './math';
import { getDiff } from './save';
import { type SkillContext, castSkill } from './skills';
import { addScreenJuice, createUnit, spawnDecal, spawnEffect, spawnFloater, triggerGpuShockwave } from './world';

export interface BossAiCallbacks extends CombatCallbacks {
  onBanter: (charId: ChampionId, speaker: string, text: string, dur?: number) => void;
}

export function spawnBossReinforcements(world: WorldState, save: SaveData, b: Unit) {
  if (world.mode !== 'play') return;
  const guardMap: Partial<Record<ChampionId, ChampionId>> = {
    cuu_ma_tri: 'phien_tang',
    mo_dung_phuc: 'yen_kiemkhach',
    du_than_chi: 'tinhtuc_detu',
    dinh_xuan_thu: 'tinhtuc_detu',
    doan_dien_khanh: 'tuhien_kiem',
    vo_danh_than_tang: 'phien_tang',
  };
  const gId = guardMap[b.def.id] || 'phien_tang';
  const curMobs = world.enemies.filter((e) => !e.dead && !e.isBoss).length;
  if (curMobs >= 3) return;
  for (let k = 0; k < 2; k++) {
    const a = Math.random() * Math.PI * 2;
    const gx = clamp(b.x + Math.cos(a) * 190, 130, world.arena.w - 130);
    const gy = clamp(b.y + Math.sin(a) * 190, 130, world.arena.h - 130);
    const m = createUnit(world, save, gId, 'enemy', gx, gy);
    world.enemies.push(m);
    spawnEffect(world, { kind: 'shockwave', x: gx, y: gy, r0: 8, r1: 85, color: m.def.col.aura, dur: 0.38 });
  }
}

export function updateBossAI(world: WorldState, save: SaveData, cb: BossAiCallbacks, b: Unit, dt: number) {
  const target = world.player;
  if (!target || target.dead) return;
  if (b.stunTimer > 0 || b.freezeTimer > 0) return;

  const diff = world.mode === 'play' ? getDiff(save) : { cdMult: 1, teleMult: 1 };

  // Phase 2 at 70% HP
  if (!b.phase2 && b.hp <= b.maxHp * 0.7) {
    b.phase2 = true;
    AudioFX.play('phase_roar');
    b.shield = Math.round(b.maxHp * 0.16);
    b.shieldTimer = 15;
    b.aiTimer = Math.min(b.aiTimer, 0.75);
    spawnEffect(world, { kind: 'shockwave', x: b.x, y: b.y, r0: 15, r1: 290, color: b.def.col.aura, width: 22, dur: 0.55 });
    addScreenJuice(world, 0.48, 0.04, b.def.col.aura, 0.18);
    triggerGpuShockwave(world, b.x, b.y, { dur: 0.65, amplitude: 20, wavelength: 140, speed: 580 });
    cb.onAnnounce(
      'BỘC PHÁT CÔNG LỰC • GIAI ĐOẠN 2 (70%)',
      `${b.name.toUpperCase()} BẬT KHIÊN HỘ THỂ!`,
      'Đọc thế tụ khí trên thân Boss • Canh [D] Tốc Biến Hoàn Hảo!',
      2.1
    );
    const bt = BOSS_BANTER[b.def.id];
    if (bt && bt.p2) cb.onBanter(b.def.id, b.name, bt.p2, 4.4);
    spawnBossReinforcements(world, save, b);
    if (dist2D(b.x, b.y, target.x, target.y) < 185) {
      const ka = angleTo(b.x, b.y, target.x, target.y);
      target.pullStartX = target.x;
      target.pullStartY = target.y;
      target.pullEndX = clamp(target.x + Math.cos(ka) * 125, 95, world.arena.w - 95);
      target.pullEndY = clamp(target.y + Math.sin(ka) * 125, 95, world.arena.h - 95);
      target.pullT = 0.001;
      target.pullDur = 0.14;
    }
  }

  // Phase 3 at 35% HP
  if (!b.phase3 && b.hp <= b.maxHp * 0.35) {
    b.phase3 = true;
    AudioFX.play('phase_roar');
    b.shield = Math.round(b.maxHp * 0.2);
    b.shieldTimer = 18;
    b.aiTimer = 0.6;
    spawnEffect(world, { kind: 'shockwave', x: b.x, y: b.y, r0: 20, r1: 350, color: '#ff4b36', width: 26, fill: true, dur: 0.6 });
    spawnEffect(world, { kind: 'seal_stamp', x: b.x, y: b.y - 30, text: '狂怒', color: '#ff7048', dur: 1.1 });
    addScreenJuice(world, 0.68, 0.06, '#ff4b36', 0.26);
    triggerGpuShockwave(world, b.x, b.y, { dur: 0.75, amplitude: 25, wavelength: 150, speed: 640 });
    cb.onAnnounce(
      'TUYỆT MỆNH BẠO PHÁT • GIAI ĐOẠN 3 (35%)',
      `${b.name.toUpperCase()} CUỒNG NỘ TUYỆT HỌC!`,
      'Chiêu liên hoàn không báo trước — Canh [D / Space] Tốc Biến né đòn!',
      2.3
    );
    const bt = BOSS_BANTER[b.def.id];
    if (bt && bt.p3) cb.onBanter(b.def.id, b.name, bt.p3, 4.8);
    spawnBossReinforcements(world, save, b);
  }

  // Stealth & Bagua Decoy detection: Bosses chase & attack Đoàn Dự's Bagua Decoy or lose target when invisible!
  const decoy =
    target.stealthTimer && target.stealthTimer > 0
      ? world.decals.find((dc) => dc.kind === 'bagua_decoy' && dc.team === target.team) || null
      : null;
  const lostTarget = !!(target.stealthTimer && target.stealthTimer > 0 && !decoy);

  if (lostTarget) {
    if (!b.lastReflectPop || world.time - b.lastReflectPop > 1.8) {
      b.lastReflectPop = world.time;
      spawnFloater(world, b.x, b.y - 44, '❓ MẤT DẤU ẨN THÂN!', '#b8ecff', 14);
    }
    b.facing += dt * 1.6 * b.strafeDir;
    b.vx = Math.cos(b.facing) * b.speed * 0.42;
    b.vy = Math.sin(b.facing) * b.speed * 0.42;
    b.moving = true;
    b.aiTimer = Math.max(0.45, b.aiTimer - dt * 0.25);
    return;
  }

  const tx = decoy ? decoy.x : target.x;
  const ty = decoy ? decoy.y : target.y;
  const d = dist2D(b.x, b.y, tx, ty);
  const ang = angleTo(b.x, b.y, tx, ty);
  b.facing = ang;

  b.dashCd -= dt * (b.phase3 ? 1.5 : b.phase2 ? 1.25 : 1.0);
  if (b.dashCd <= 0 && world.mode === 'play') {
    b.dashCd = (3.3 + Math.random() * 1.1) * diff.cdMult;
    const dashAng = ang + (Math.random() < 0.5 ? 0.92 : -0.92);
    const ox = b.x;
    const oy = b.y;
    const nx = clamp(b.x + Math.cos(dashAng) * 215, 120, world.arena.w - 120);
    const ny = clamp(b.y + Math.sin(dashAng) * 215, 120, world.arena.h - 120);
    for (let i = 1; i <= 3; i++) {
      spawnEffect(world, {
        kind: 'afterimage',
        x: lerp(ox, nx, i / 4),
        y: lerp(oy, ny, i / 4),
        charId: b.def.id,
        facing: dashAng,
        color: b.def.col.aura,
        dur: 0.34,
      });
    }
    b.dashStartX = ox;
    b.dashStartY = oy;
    b.dashEndX = nx;
    b.dashEndY = ny;
    b.dashT = 0.001;
    b.dashDur = 0.14;
    AudioFX.play('flash');
  }

  const moveMult = b.phase3 ? 1.26 : b.phase2 ? 1.15 : 1.04;
  const desired = b.range * 0.78;
  if (d > desired + 36) {
    b.vx = Math.cos(ang) * b.speed * moveMult;
    b.vy = Math.sin(ang) * b.speed * moveMult;
    b.moving = true;
  } else if (d < desired - 75) {
    b.vx = -Math.cos(ang) * b.speed * 0.72 * moveMult;
    b.vy = -Math.sin(ang) * b.speed * 0.72 * moveMult;
    b.moving = true;
  } else {
    b.vx = Math.cos(ang + Math.PI * 0.5 * b.strafeDir) * b.speed * 0.72 * moveMult;
    b.vy = Math.sin(ang + Math.PI * 0.5 * b.strafeDir) * b.speed * 0.72 * moveMult;
    b.moving = true;
  }

  if (b.aaTimer <= 0 && d <= b.range + 82) {
    if (decoy) {
      // Boss is baited into swinging at Đoàn Dự's Bagua Decoy!
      b.aaTimer = b.aaCd;
      b.attackAnim = 1.0;
      AudioFX.play('aa');
      spawnEffect(world, { kind: 'shockwave', x: decoy.x, y: decoy.y, r0: 10, r1: 68, color: '#64ebff', width: 6, dur: 0.24 });
      spawnFloater(world, decoy.x, decoy.y - 32, '☯ ĐÁNH TRÚNG ẢO ẢNH!', '#8cf6ff', 14);
    } else {
      performBasicAttack(world, save, cb, b, target);
    }
  }

  const speedRate = b.phase3 ? 1.62 : b.phase2 ? 1.32 : 1.05;
  b.aiTimer -= dt * speedRate;
  if (b.aiTimer <= 0) {
    b.aiTimer = (1.78 + Math.random() * 0.52) * diff.cdMult;
    b.strafeDir *= -1;
    triggerBossTelegraphSkill(world, save, cb, b, target, diff);
  }
}

export function triggerBossTelegraphSkill(
  world: WorldState,
  save: SaveData,
  cb: CombatCallbacks,
  b: Unit,
  target: Unit,
  diff: { teleMult: number } = { teleMult: 1 }
) {
  const id = b.def.id;
  const decoy =
    target.stealthTimer && target.stealthTimer > 0
      ? world.decals.find((dc) => dc.kind === 'bagua_decoy' && dc.team === target.team) || null
      : null;
  const leadX = clamp(decoy ? decoy.x : target.x + (target.vx || 0) * 0.34, 110, world.arena.w - 110);
  const leadY = clamp(decoy ? decoy.y : target.y + (target.vy || 0) * 0.34, 110, world.arena.h - 110);
  const ang = angleTo(b.x, b.y, leadX, leadY);
  const tMult = (b.phase3 ? 0.78 : b.phase2 ? 0.86 : 0.94) * (diff.teleMult || 1);
  const dmgScale = b.phase3 ? 1.36 : b.phase2 ? 1.22 : 1.1;

  const startWindup = (label: string, dur: number, color?: string) => {
    b.bossWindup = { t: 0, dur, color: color || b.def.col.aura, label };
    b.castPose = dur;
    AudioFX.play('boss_charge');
  };

  if (id === 'cuu_ma_tri') {
    b.shaolinIdx = (b.shaolinIdx + 1) % SHAOLIN_72.length;
    const art = SHAOLIN_72[b.shaolinIdx];
    world.bossArtLabel = `72 Tuyệt Kỹ • ${art.name}`;
  }

  const move = b.aiMoveIdx % (b.phase2 ? 4 : 3);
  b.aiMoveIdx++;

  if (id === 'cuu_ma_tri' || id === 'vo_danh_than_tang') {
    if (move === 0) {
      const windDur = 0.78 * tMult;
      startWindup(id === 'cuu_ma_tri' ? 'Hỏa Diễm Đao' : 'Phật Quang Chưởng', windDur, '#ff6e24');
      const blades = b.phase3
        ? [-0.52, -0.35, -0.17, 0, 0.17, 0.35, 0.52]
        : b.phase2
          ? [-0.46, -0.23, 0, 0.23, 0.46]
          : [-0.32, 0, 0.32];
      world.telegraphs.push({
        shape: 'cone',
        team: 'enemy',
        x: b.x,
        y: b.y,
        angle: ang,
        radius: 520,
        spread: b.phase2 ? 1.2 : 0.92,
        t: 0,
        dur: windDur,
        onTrigger: () => {
          if (b.dead) return;
          const liveAng =
            world.player && !world.player.dead && !(world.player.stealthTimer && world.player.stealthTimer > 0)
              ? angleTo(b.x, b.y, world.player.x + (world.player.vx || 0) * 0.22, world.player.y + (world.player.vy || 0) * 0.22)
              : ang;
          AudioFX.play('cmt_w');
          blades.forEach((off) => {
            const a = liveAng + off;
            world.projectiles.push({
              kind: id === 'cuu_ma_tri' ? 'flame_blade' : 'shaolin_finger',
              team: 'enemy',
              owner: b,
              x: b.x,
              y: b.y,
              vx: Math.cos(a) * 740,
              vy: Math.sin(a) * 740,
              radius: 32,
              bladeR: 46,
              dmg: Math.round(b.atk * 1.9 * dmgScale),
              color: '#ff6e24',
              hanzi: '佛',
              life: 0.98,
              t: 0,
              pierce: true,
              hitSet: new Set(),
              fireTimer: 0,
            });
          });
        },
      });
    } else if (move === 1) {
      const count = b.phase3 ? 4 : b.phase2 ? 3 : 2;
      startWindup('Như Lai Thần Chưởng', 0.85 * tMult, '#ffcf54');
      for (let k = 0; k < count; k++) {
        world.delayedActions.push({
          t: k * 0.28,
          fn: () => {
            if (b.dead || !world.player || world.player.dead) return;
            const liveDecoy =
              world.player.stealthTimer && world.player.stealthTimer > 0
                ? world.decals.find((dc) => dc.kind === 'bagua_decoy' && dc.team === 'player') || null
                : null;
            const basePx = liveDecoy ? liveDecoy.x : world.player.stealthTimer && world.player.stealthTimer > 0 ? leadX : world.player.x + (world.player.vx || 0) * 0.38;
            const basePy = liveDecoy ? liveDecoy.y : world.player.stealthTimer && world.player.stealthTimer > 0 ? leadY : world.player.y + (world.player.vy || 0) * 0.38;
            const px = clamp(basePx + (k === 0 ? 0 : (Math.random() - 0.5) * 110), 120, world.arena.w - 120);
            const py = clamp(basePy + (k === 0 ? 0 : (Math.random() - 0.5) * 110), 120, world.arena.h - 120);
            AudioFX.play('cmt_e');
            spawnEffect(world, { kind: 'buddha_palm', x: px, y: py, radius: 152, dur: 1.05 });
            world.delayedActions.push({
              t: 0.54,
              fn: () => {
                if (b.dead) return;
                AudioFX.play('tp_e');
                addScreenJuice(world, 0.42);
                spawnDecal(world, { kind: 'crater', x: px, y: py, radius: 145, dur: 3.2 });
                spawnEffect(world, { kind: 'shockwave', x: px, y: py, r0: 15, r1: 156, color: '#ffcf54', width: 16, dur: 0.4 });
                if (world.player && !world.player.dead && dist2D(px, py, world.player.x, world.player.y) <= 150) {
                  dealDamage(world, save, cb, b, world.player, b.atk * 2.25 * dmgScale, { stun: 0.65 });
                }
              },
            });
          },
        });
      }
    } else if (move === 2) {
      const cx = b.x;
      const cy = b.y;
      const windDur = 0.88 * tMult;
      startWindup(id === 'cuu_ma_tri' ? 'Đại Pháp Luân 72 Tuyệt Kỹ' : 'Tam Xích Khí Tường', windDur, '#ffb838');
      world.telegraphs.push({
        shape: 'circle',
        team: 'enemy',
        x: cx,
        y: cy,
        radius: 225,
        t: 0,
        dur: windDur,
        onTrigger: () => {
          if (b.dead) return;
          AudioFX.play('cmt_r');
          spawnDecal(world, { kind: 'dharma_mandala', x: cx, y: cy, radius: 240, dur: 2.2 });
          spawnEffect(world, { kind: 'shockwave', x: cx, y: cy, r0: 20, r1: 230, color: '#ffcf54', width: 20, fill: true, dur: 0.42 });
          const projCount = b.phase3 ? 14 : 10;
          for (let k = 0; k < projCount; k++) {
            const a = (k / projCount) * Math.PI * 2;
            world.projectiles.push({
              kind: 'shaolin_finger',
              team: 'enemy',
              owner: b,
              x: cx,
              y: cy,
              vx: Math.cos(a) * 560,
              vy: Math.sin(a) * 560,
              radius: 18,
              dmg: Math.round(b.atk * 1.55 * dmgScale),
              color: '#ffbd42',
              hanzi: SHAOLIN_72[k % SHAOLIN_72.length].short,
              life: 1.25,
              t: 0,
              pierce: false,
              hitSet: new Set(),
            });
          }
          if (world.player && !world.player.dead && dist2D(cx, cy, world.player.x, world.player.y) <= 228) {
            dealDamage(world, save, cb, b, world.player, b.atk * 2.15 * dmgScale);
          }
          if (b.phase2) {
            startWindup('Ngoại Vòng Hỏa Diễm!', 0.85 * tMult, '#ff4d24');
            world.telegraphs.push({
              shape: 'ring',
              team: 'enemy',
              x: cx,
              y: cy,
              innerR: 165,
              radius: 430,
              t: 0,
              dur: 0.85 * tMult,
              onTrigger: () => {
                if (b.dead) return;
                AudioFX.play('cmt_w');
                addScreenJuice(world, 0.45);
                spawnEffect(world, { kind: 'shockwave', x: cx, y: cy, r0: 165, r1: 435, color: '#ff6e24', width: 24, dur: 0.45 });
                if (world.player && !world.player.dead) {
                  const pd = dist2D(cx, cy, world.player.x, world.player.y);
                  if (pd >= 160 && pd <= 435) {
                    dealDamage(world, save, cb, b, world.player, b.atk * 2.35 * dmgScale, { stun: 0.55 });
                  }
                }
              },
            });
          }
        },
      });
    } else {
      const windDur = 0.78 * tMult;
      const lanes = b.phase3 ? 6 : 4;
      startWindup('Đa La Diệp Chỉ Trận', windDur, '#ffe066');
      for (let k = 0; k < lanes; k++) {
        const a = ang + (k / lanes) * Math.PI * 2;
        world.telegraphs.push({
          shape: 'line',
          team: 'enemy',
          x: b.x,
          y: b.y,
          angle: a,
          length: 650,
          width: 62,
          t: 0,
          dur: windDur,
          onTrigger: () => {
            if (b.dead) return;
            AudioFX.play('cmt_q');
            const x2 = b.x + Math.cos(a) * 650;
            const y2 = b.y + Math.sin(a) * 650;
            spawnEffect(world, { kind: 'beam_laser', x1: b.x, y1: b.y, x2, y2, color: '#ffcf48', width: 24, dur: 0.35 });
            if (world.player && !world.player.dead && pointToSegDist(world.player.x, world.player.y, b.x, b.y, x2, y2) <= 42) {
              dealDamage(world, save, cb, b, world.player, b.atk * 2.1 * dmgScale);
            }
          },
        });
      }
    }
  } else if (id === 'mo_dung_phuc') {
    if (move === 0) {
      b.shield = Math.min(b.maxHp * 0.24, b.shield + Math.round(b.maxHp * 0.055));
      b.shieldTimer = 6;
      b.reflectTimer = 1.7;
      const windDur = 0.75 * tMult;
      startWindup('Đẩu Chuyển Tinh Di', windDur, '#a8c8ff');
      const fan = b.phase2 ? [-0.48, -0.32, -0.16, 0, 0.16, 0.32, 0.48] : [-0.32, -0.16, 0, 0.16, 0.32];
      world.telegraphs.push({
        shape: 'cone',
        team: 'enemy',
        x: b.x,
        y: b.y,
        angle: ang,
        radius: 480,
        spread: 1.15,
        t: 0,
        dur: windDur,
        onTrigger: () => {
          if (b.dead) return;
          AudioFX.play('mdp_q');
          fan.forEach((off) => {
            const a = ang + off;
            world.projectiles.push({
              kind: 'star_sword',
              team: 'enemy',
              owner: b,
              x: b.x,
              y: b.y,
              vx: Math.cos(a) * 780,
              vy: Math.sin(a) * 780,
              radius: 17,
              dmg: Math.round(b.atk * 1.65 * dmgScale),
              color: '#a8c8ff',
              len: 82,
              width: 12,
              life: 0.95,
              t: 0,
              pierce: false,
              hitSet: new Set(),
            });
          });
        },
      });
    } else if (move === 1 || move === 3) {
      const cnt = b.phase3 ? 7 : b.phase2 ? 5 : 4;
      const windDur = 0.85 * tMult;
      startWindup('Cửu Thiên Tinh Trận', windDur, '#9ab9f5');
      for (let k = 0; k < cnt; k++) {
        const px = clamp(leadX + (k === 0 ? 0 : Math.cos((k / cnt) * Math.PI * 2) * 195), 110, world.arena.w - 110);
        const py = clamp(leadY + (k === 0 ? 0 : Math.sin((k / cnt) * Math.PI * 2) * 195), 110, world.arena.h - 110);
        spawnEffect(world, { kind: 'sky_sword', x: px, y: py, radius: 125, color: '#9ab9f5', dur: windDur + 0.35 });
        world.telegraphs.push({
          shape: 'circle',
          team: 'enemy',
          x: px,
          y: py,
          radius: 125,
          t: 0,
          dur: (0.85 + k * 0.05) * tMult,
          onTrigger: () => {
            if (b.dead) return;
            AudioFX.play('sword');
            spawnEffect(world, { kind: 'shockwave', x: px, y: py, r0: 10, r1: 130, color: '#9ab9f5', width: 15, fill: true, dur: 0.35 });
            if (world.player && !world.player.dead && dist2D(px, py, world.player.x, world.player.y) <= 128) {
              dealDamage(world, save, cb, b, world.player, b.atk * 2.05 * dmgScale);
            }
          },
        });
      }
    } else {
      const lanes = b.phase3 ? 6 : 4;
      const windDur = 0.78 * tMult;
      startWindup('Tham Hợp Chỉ Kiếm', windDur, '#bcd8ff');
      for (let k = 0; k < lanes; k++) {
        const a = ang + (k / lanes) * Math.PI * 2;
        world.telegraphs.push({
          shape: 'line',
          team: 'enemy',
          x: b.x,
          y: b.y,
          angle: a,
          length: 610,
          width: 58,
          t: 0,
          dur: windDur,
          onTrigger: () => {
            if (b.dead) return;
            AudioFX.play('mdp_q');
            const x2 = b.x + Math.cos(a) * 610;
            const y2 = b.y + Math.sin(a) * 610;
            spawnEffect(world, { kind: 'beam_laser', x1: b.x, y1: b.y, x2, y2, color: '#9ec4ff', width: 22, dur: 0.35 });
            if (world.player && !world.player.dead && pointToSegDist(world.player.x, world.player.y, b.x, b.y, x2, y2) <= 40) {
              dealDamage(world, save, cb, b, world.player, b.atk * 2.05 * dmgScale, { stun: 0.45 });
            }
          },
        });
      }
    }
  } else if (id === 'du_than_chi') {
    if (move === 0) {
      const windDur = 0.78 * tMult;
      startWindup('Băng Tằm Độc Chưởng', windDur, '#3cf0be');
      const fan = b.phase3 ? [-0.52, -0.26, 0, 0.26, 0.52] : [-0.34, 0, 0.34];
      world.telegraphs.push({
        shape: 'cone',
        team: 'enemy',
        x: b.x,
        y: b.y,
        angle: ang,
        radius: 500,
        spread: 1.12,
        t: 0,
        dur: windDur,
        onTrigger: () => {
          if (b.dead) return;
          AudioFX.play('dtc_q');
          fan.forEach((off) => {
            const a = ang + off;
            world.projectiles.push({
              kind: 'venom_frost',
              team: 'enemy',
              owner: b,
              x: b.x,
              y: b.y,
              vx: Math.cos(a) * 700,
              vy: Math.sin(a) * 700,
              baseAngle: a,
              radius: 26,
              dmg: Math.round(b.atk * 1.75 * dmgScale),
              color: '#3cf0be',
              life: 0.92,
              t: 0,
              pierce: true,
              hitSet: new Set(),
              seed: Math.random() * 10,
              trail: [],
            });
          });
        },
      });
    } else if (move === 1 || move === 3) {
      const cnt = b.phase3 ? 6 : b.phase2 ? 4 : 3;
      const windDur = 0.84 * tMult;
      startWindup('Vạn Độc Băng Trụ', windDur, '#5cf7d2');
      for (let k = 0; k < cnt; k++) {
        const px = clamp(leadX + (k === 0 ? 0 : Math.cos((k / cnt) * Math.PI * 2) * 185), 110, world.arena.w - 110);
        const py = clamp(leadY + (k === 0 ? 0 : Math.sin((k / cnt) * Math.PI * 2) * 185), 110, world.arena.h - 110);
        world.telegraphs.push({
          shape: 'circle',
          team: 'enemy',
          x: px,
          y: py,
          radius: 130,
          t: 0,
          dur: (0.82 + k * 0.06) * tMult,
          onTrigger: () => {
            if (b.dead) return;
            AudioFX.play('ht_e');
            spawnEffect(world, { kind: 'venom_ice_pillar', layer: 'sorted', x: px, y: py, dur: 1.15 });
            spawnDecal(world, { kind: 'venom_frost_pool', team: 'enemy', owner: b, x: px, y: py, radius: 118, dur: 3.4, tickRate: 0.65 });
            if (world.player && !world.player.dead && dist2D(px, py, world.player.x, world.player.y) <= 132) {
              dealDamage(world, save, cb, b, world.player, b.atk * 1.95 * dmgScale, { freeze: 0.65 });
            }
          },
        });
      }
    } else {
      const windDur = 0.8 * tMult;
      startWindup('Dịch Cân Hàn Bạo', windDur, '#ffe285');
      world.telegraphs.push({
        shape: 'circle',
        team: 'enemy',
        x: b.x,
        y: b.y,
        radius: 265,
        t: 0,
        dur: windDur,
        onTrigger: () => {
          if (b.dead) return;
          AudioFX.play('dtc_e');
          b.shield = Math.min(b.maxHp * 0.25, b.shield + 480);
          b.shieldTimer = 6.0;
          spawnEffect(world, { kind: 'shockwave', x: b.x, y: b.y, r0: 20, r1: 270, color: '#3cf0be', width: 20, fill: true, dur: 0.45 });
          if (world.player && !world.player.dead && dist2D(b.x, b.y, world.player.x, world.player.y) <= 270) {
            dealDamage(world, save, cb, b, world.player, b.atk * 2.05 * dmgScale, { stun: 0.5 });
          }
        },
      });
    }
  } else if (id === 'doan_dien_khanh') {
    if (move === 0 || move === 2) {
      const windDur = 0.8 * tMult;
      startWindup('Nhất Dương Chỉ Lục Đạo', windDur, '#ffcf48');
      const offs = b.phase3 ? [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5] : b.phase2 ? [-0.4, -0.2, 0, 0.2, 0.4] : [-0.26, 0, 0.26];
      offs.forEach((off) => {
        const a = ang + off;
        world.telegraphs.push({
          shape: 'line',
          team: 'enemy',
          x: b.x,
          y: b.y,
          angle: a,
          length: 650,
          width: 60,
          t: 0,
          dur: windDur,
          onTrigger: () => {
            if (b.dead) return;
            AudioFX.play('dd_q');
            const x2 = b.x + Math.cos(a) * 650;
            const y2 = b.y + Math.sin(a) * 650;
            spawnEffect(world, { kind: 'beam_laser', x1: b.x, y1: b.y, x2, y2, color: '#ffcf48', width: 24, dur: 0.35 });
            if (world.player && !world.player.dead && pointToSegDist(world.player.x, world.player.y, b.x, b.y, x2, y2) <= 42) {
              dealDamage(world, save, cb, b, world.player, b.atk * 2.15 * dmgScale, { stun: 0.55 });
            }
          },
        });
      });
    } else {
      const windDur = 0.78 * tMult;
      startWindup('Thiết Trượng Địa Chấn', windDur, '#ffbd42');
      world.telegraphs.push({
        shape: 'circle',
        team: 'enemy',
        x: leadX,
        y: leadY,
        radius: 170,
        t: 0,
        dur: windDur,
        onTrigger: () => {
          if (b.dead) return;
          const liveDecoy =
            world.player && world.player.stealthTimer && world.player.stealthTimer > 0
              ? world.decals.find((dc) => dc.kind === 'bagua_decoy' && dc.team === 'player') || null
              : null;
          const targetX = liveDecoy
            ? liveDecoy.x
            : world.player && !(world.player.stealthTimer && world.player.stealthTimer > 0)
              ? world.player.x
              : leadX;
          const targetY = liveDecoy
            ? liveDecoy.y
            : world.player && !(world.player.stealthTimer && world.player.stealthTimer > 0)
              ? world.player.y
              : leadY;
          const tx = clamp(targetX, 120, world.arena.w - 120);
          const ty = clamp(targetY, 120, world.arena.h - 120);
          b.dashStartX = b.x;
          b.dashStartY = b.y;
          b.dashEndX = tx;
          b.dashEndY = ty;
          b.dashT = 0.001;
          b.dashDur = 0.14;
          world.delayedActions.push({
            t: 0.14,
            fn: () => {
              if (b.dead) return;
              AudioFX.play('tp_e');
              addScreenJuice(world, 0.45);
              spawnDecal(world, { kind: 'crater', x: tx, y: ty, radius: 165, dur: 3.5 });
              spawnEffect(world, { kind: 'shockwave', x: tx, y: ty, r0: 15, r1: 180, color: '#ffbd42', width: 18, dur: 0.4 });
              if (world.player && !world.player.dead && dist2D(tx, ty, world.player.x, world.player.y) <= 172) {
                dealDamage(world, save, cb, b, world.player, b.atk * 2.25 * dmgScale, { stun: 0.7 });
              }
            },
          });
        },
      });
    }
  } else {
    // Đinh Xuân Thu
    if (move === 1 && b.phase2) {
      const cx = b.x;
      const cy = b.y;
      const windDur = 0.88 * tMult;
      startWindup('Tinh Túc Độc Hải', windDur, '#4ee888');
      world.telegraphs.push({
        shape: 'ring',
        team: 'enemy',
        x: cx,
        y: cy,
        innerR: 155,
        radius: 420,
        t: 0,
        dur: windDur,
        onTrigger: () => {
          if (b.dead) return;
          AudioFX.play('dd_e');
          spawnEffect(world, { kind: 'shockwave', x: cx, y: cy, r0: 155, r1: 420, color: '#4ee888', width: 22, dur: 0.45 });
          if (world.player && !world.player.dead) {
            const pd = dist2D(cx, cy, world.player.x, world.player.y);
            if (pd >= 150 && pd <= 425) {
              dealDamage(world, save, cb, b, world.player, b.atk * 2.2 * dmgScale);
              b.hp = Math.min(b.maxHp, b.hp + Math.round(b.maxHp * 0.045));
              spawnFloater(world, b.x, b.y - 25, 'HÓA CÔNG HÚT MÁU!', '#6ef5a4', 15);
            }
          }
        },
      });
    } else {
      const cnt = b.phase3 ? 6 : b.phase2 ? 4 : 3;
      const windDur = 0.84 * tMult;
      startWindup('Hóa Công Độc Chưởng', windDur, '#4ee888');
      for (let k = 0; k < cnt; k++) {
        const px = clamp(leadX + (k === 0 ? 0 : (Math.random() - 0.5) * 290), 110, world.arena.w - 110);
        const py = clamp(leadY + (k === 0 ? 0 : (Math.random() - 0.5) * 240), 110, world.arena.h - 110);
        world.telegraphs.push({
          shape: 'circle',
          team: 'enemy',
          x: px,
          y: py,
          radius: 135,
          t: 0,
          dur: windDur,
          onTrigger: () => {
            if (b.dead) return;
            AudioFX.play('dd_e');
            spawnDecal(world, { kind: 'poison_pool', team: 'enemy', owner: b, x: px, y: py, radius: 135, dur: 3.8, tickRate: 0.5 });
            spawnEffect(world, { kind: 'shockwave', x: px, y: py, r0: 12, r1: 140, color: '#4ee888', width: 14, dur: 0.38 });
            if (world.player && !world.player.dead && dist2D(px, py, world.player.x, world.player.y) <= 138) {
              dealDamage(world, save, cb, b, world.player, b.atk * 2.0 * dmgScale);
            }
          },
        });
      }
    }
  }
}

export function updateMobAI(world: WorldState, save: SaveData, cb: CombatCallbacks, m: Unit) {
  const target = world.player;
  if (!target || target.dead || m.stunTimer > 0 || m.freezeTimer > 0) return;

  const decoy =
    target.stealthTimer && target.stealthTimer > 0
      ? world.decals.find((dc) => dc.kind === 'bagua_decoy' && dc.team === target.team) || null
      : null;
  if (target.stealthTimer && target.stealthTimer > 0 && !decoy) {
    m.vx = 0;
    m.vy = 0;
    m.moving = false;
    return;
  }

  const tx = decoy ? decoy.x : target.x;
  const ty = decoy ? decoy.y : target.y;
  const d = dist2D(m.x, m.y, tx, ty);
  const ang = angleTo(m.x, m.y, tx, ty);
  m.facing = ang;

  if (d > m.range - 10) {
    m.vx = Math.cos(ang) * m.speed;
    m.vy = Math.sin(ang) * m.speed;
    m.moving = true;
  } else {
    m.vx = 0;
    m.vy = 0;
    m.moving = false;
    if (m.aaTimer <= 0 && !decoy) performBasicAttack(world, save, cb, m, target);
  }
}

export function updateDemoAI(skillCtx: SkillContext, dt: number) {
  const { world, save, cb } = skillCtx;
  const p = world.player;
  const b = world.boss;
  if (!p || !b) return;
  const d = dist2D(p.x, p.y, b.x, b.y);
  const ang = angleTo(p.x, p.y, b.x, b.y);
  p.facing = ang;
  p.qi = p.maxQi;
  if (d > 165) {
    p.vx = Math.cos(ang) * p.speed * 0.72;
    p.vy = Math.sin(ang) * p.speed * 0.72;
    p.moving = true;
  } else {
    p.vx = Math.cos(ang + Math.PI * 0.5) * p.speed * 0.5;
    p.vy = Math.sin(ang + Math.PI * 0.5) * p.speed * 0.5;
    p.moving = true;
  }
  p.aiTimer -= dt;
  if (p.aiTimer <= 0) {
    p.aiTimer = 1.9 + Math.random() * 1.0;
    world.mouse.wx = b.x;
    world.mouse.wy = b.y;
    const roll = Math.random();
    if (roll < 0.24 && p.cds[3] <= 0) castSkill(skillCtx, p, 3, false, { x: b.x, y: b.y });
    else if (roll < 0.52 && p.cds[2] <= 0) castSkill(skillCtx, p, 2, false, { x: b.x, y: b.y });
    else if (roll < 0.82 && p.cds[0] <= 0) castSkill(skillCtx, p, 0, false, { x: b.x, y: b.y });
    else performBasicAttack(world, save, cb, p, b);
  }
}
