import { AudioFX } from '../audio/AudioFX';
import { SHAOLIN_72 } from '../data/champions';
import type { SaveData, Unit, WorldState } from '../types/game';
import { angleTo, dist2D } from './math';
import { triggerHaptic } from './nativeBridge';
import { getMeridianStats } from './save';
import { addScreenJuice, spawnEffect, spawnFloater, spawnParticles, triggerGpuShockwave } from './world';

export interface DamageOptions {
  basic?: boolean;
  ignoreInvuln?: boolean;
  crit?: boolean;
  noCrit?: boolean;
  silent?: boolean;
  volleyId?: string | null;
  color?: string;
  sparkColor?: string;
  applyDragon?: boolean;
  dragonCount?: number;
  applyIce?: boolean;
  iceCount?: number;
  applyStar?: boolean;
  applySwallow?: boolean;
  applyVenom?: boolean;
  venomCount?: number;
  stun?: number;
  freeze?: number;
}

export interface CombatCallbacks {
  onAnnounce: (sub: string, title: string, quote?: string, dur?: number) => void;
  onPvpRoundKO: (deadUnit: Unit) => void;
  onCheckWaveProgression: () => void;
  onSwitchPartyHero: (idx: number, forced?: boolean) => void;
  onFinishMatch: (victory: boolean) => void;
}

export function breakStealthAmbush(world: WorldState, hero: Unit, aimAngle: number): boolean {
  if (hero.def.id !== 'doan_du') return false;
  const wasStealthed = !!(hero.stealthTimer && hero.stealthTimer > 0) || !!hero.stealthAmbushReady;
  if (!wasStealthed) return false;
  hero.stealthTimer = 0;
  hero.stealthAmbushReady = false;
  hero.stealthLockout = 0.72;

  AudioFX.play('sword');
  spawnEffect(world, { kind: 'shockwave', x: hero.x, y: hero.y, r0: 12, r1: 110, color: '#7cf4ff', width: 10, dur: 0.3 });
  spawnParticles(world, hero.x, hero.y - 20, 20, {
    color: ['#7cf4ff', '#ffffff', '#ff6274', '#c87dff'],
    speedMin: 75,
    speedMax: 260,
    shape: 'spark',
  });
  spawnFloater(world, hero.x, hero.y - 34, '✦ PHÁ ẨN THẦN KIẾM! (CHÍ MẠNG)', '#8ef8ff', 17, true);

  // Fire 2 bonus homing rainbow Lục Mạch swords on Ambush break (shared volleyId prevents PvP burst spike)
  const foes = hero.team === 'player' ? world.enemies : world.player ? [world.player] : [];
  const alive = foes.filter((e) => !e.dead);
  const ambushCols = ['#ff5268', '#52e0ff'];
  const ambushVolley = 'dd_ambush_' + Math.random().toString(36).slice(2, 7);
  for (let i = 0; i < 2; i++) {
    const tgt = alive.length > 0 ? alive[i % alive.length] : null;
    const a = aimAngle + (i === 0 ? -0.34 : 0.34);
    world.projectiles.push({
      kind: 'meridian_laser',
      team: hero.team,
      owner: hero,
      volleyId: ambushVolley,
      x: hero.x + Math.cos(a) * 24,
      y: hero.y + Math.sin(a) * 24,
      vx: Math.cos(a) * 1020,
      vy: Math.sin(a) * 1020,
      radius: 16,
      dmg: Math.round(hero.atk * 0.48),
      color: ambushCols[i],
      len: 68,
      width: 11,
      life: 0.78,
      t: 0,
      pierce: false,
      homing: tgt,
      forceCrit: true,
      hitSet: new Set(),
      trail: [],
    });
  }
  return true;
}

export function dealDamage(
  world: WorldState,
  save: SaveData,
  cb: CombatCallbacks,
  attacker: Unit | null,
  target: Unit | null,
  rawDmg: number,
  opts: DamageOptions = {}
): number {
  if (!target || target.dead) return 0;

  // 1. HÓA GIẢI PHẢN ĐÒN (Active Parry Window — legacy guard)
  if (target.parryTimer > 0 && !opts.ignoreInvuln) {
    target.parryTimer = 0;
    target.invulnTimer = Math.max(target.invulnTimer, 0.35);
    target.counterBuffTimer = 4.2;
    target.parryCd = Math.min(target.parryCd, 1.4);
    target.qi = Math.min(target.maxQi, target.qi + 28);
    AudioFX.play('parry_clang');
    world.slowMoTimer = 0.16;
    addScreenJuice(world, 0.36, 0.04, '#fff2b0', 0.22);
    triggerGpuShockwave(world, target.x, target.y, { dur: 0.55, amplitude: 16, wavelength: 100, speed: 520 });
    spawnEffect(world, { kind: 'shockwave', x: target.x, y: target.y, r0: 14, r1: 135, color: '#ffe47a', width: 14, dur: 0.36 });
    spawnEffect(world, { kind: 'seal_stamp', x: target.x, y: target.y - 18, text: '化', color: '#fff2a6', dur: 0.65 });
    spawnParticles(world, target.x, target.y, 28, {
      color: ['#ffffff', '#ffe47a', '#6ef5ff'],
      speedMin: 90,
      speedMax: 340,
      shape: 'spark',
    });
    spawnFloater(world, target.x, target.y - 26, '☯ HÓA GIẢI HOÀN HẢO! (+40% PHẢN ĐÒN)', '#ffe878', 18, true);
    if (attacker && !attacker.dead && dist2D(attacker.x, attacker.y, target.x, target.y) < 165) {
      attacker.stunTimer = Math.max(attacker.stunTimer, attacker.isBoss ? 0.45 : 0.75);
    }
    return 0;
  }

  // 2. NÉ ĐÒN HOÀN HẢO (Perfect Dodge during Flash D / Lăng Ba W) or Invulnerability
  if (target.invulnTimer > 0 && !opts.ignoreInvuln) {
    if (target.perfectDodgeTimer > 0) {
      target.perfectDodgeTimer = 0;
      target.counterBuffTimer = 3.5;
      target.qi = Math.min(target.maxQi, target.qi + 20);
      AudioFX.play('perfect_dodge');
      world.slowMoTimer = 0.12;
      addScreenJuice(world, 0.22, 0.025, '#8ef4ff', 0.16);
      spawnEffect(world, { kind: 'shockwave', x: target.x, y: target.y, r0: 12, r1: 95, color: '#7cf4ff', width: 10, dur: 0.3 });
      if (target.def.id === 'doan_du') {
        target.stealthTimer = Math.max(target.stealthTimer || 0, 1.2) + 0.8;
        target.stealthAmbushReady = true;
        target.cds[1] = target.cds[1] * 0.5;
        target.qi = Math.min(target.maxQi, target.qi + 10);
        spawnFloater(world, target.x, target.y - 24, '☯ LĂNG BA HOÀN MỸ! (+0.8s ẨN THÂN • -50% CD W)', '#8af4ff', 17, true);
      } else {
        spawnFloater(world, target.x, target.y - 24, '⚡ NÉ HOÀN HẢO! (+30% ST)', '#8af4ff', 17, true);
      }
    } else {
      spawnFloater(world, target.x, target.y, 'MIỄN THƯƠNG!', '#8cefff', 14, false);
    }
    return 0;
  }

  const isPvpHit = !!(target.isPvp || (attacker && attacker.isPvp));

  // Crit roll for player / PvP unit (PvP crits moderated to 1.35x to curb RNG spikes)
  let crit = !!opts.crit;
  if (attacker && (attacker.team === 'player' || attacker.isPvp) && !crit && !opts.noCrit) {
    const cc = attacker.isPvp ? 0.12 : getMeridianStats(save).critChance;
    if (Math.random() < cc) crit = true;
  }
  let mult = crit ? (isPvpHit ? 1.35 : 1.48) : 1;

  if (attacker && attacker.counterBuffTimer > 0 && !opts.silent) {
    mult *= isPvpHit ? 1.28 : 1.38;
    attacker.counterBuffTimer = 0;
    crit = true;
  }

  // Tiêu Phong Hào Khí Bất Khuất: lower HP -> up to +16% PvP / +20% PvE damage & +7.5% PvP / +12% PvE lifesteal
  let tpMissingRatio = 0;
  if (attacker && attacker.def.id === 'tieu_phong') {
    tpMissingRatio = Math.min(0.8, Math.max(0, 1 - attacker.hp / Math.max(1, attacker.maxHp)));
    mult *= 1 + tpMissingRatio * (isPvpHit ? 0.195 : 0.25);
  }

  // Only confirmed basic hits advance the style passives. Delayed strikes never proc themselves.
  if (attacker && opts.basic && !attacker.dead) {
    const id = attacker.def.id;
    const reduce = (index: number, sec: number) => {
      attacker.cds[index] = Math.max(0, attacker.cds[index] - sec);
    };
    if (id === 'hu_truc' && target.iceStacks > 0) {
      mult *= 1 + 0.045 * Math.min(5, target.iceStacks);
    }
    if (id === 'mo_dung_bac' && target.swallow && target.swallow.until > world.time) {
      mult *= 1 + (isPvpHit ? 0.1 : 0.18) * target.swallow.count;
      attacker.qi = Math.min(attacker.maxQi, attacker.qi + 8);
      reduce(0, isPvpHit ? 0.21 : 0.35);
    }
    if (id === 'tieu_vien_son') {
      attacker.ironHits = ((attacker.ironHits ?? 0) + 1) % 3;
      if (!attacker.ironHits) {
        mult *= 1.85;
        reduce(1, 0.96);
        const healAmt = Math.round(attacker.maxHp * 0.0255 * (isPvpHit ? 0.72 : 1));
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + healAmt);
        spawnEffect(world, {kind: 'art', text: 'fracture', x: target.x, y: target.y, radius: 92, dur: 0.38, color: '#ff8432'});
      }
    }
    if (id === 'thien_son_dong_lao' && target.petals && target.petals.until > world.time) {
      mult *= 1 + 0.15 * target.petals.count;
      reduce(2, 0.35);
      target.slowTimer = Math.max(target.slowTimer, 0.65);
    }
  }

  // Global PvP damage pacing (0.88x) so Solo rounds feel like tactical back-and-forth LoL duels
  if (isPvpHit) {
    mult *= 0.88;
  }

  // Boss Inner-Force Armor (18% reduction; broken while Stunned/Frozen)
  if (target.isBoss && target.team === 'enemy' && target.stunTimer <= 0 && target.freezeTimer <= 0) {
    mult *= 0.82;
  }
  // Anti-One-Shot Multi-Hit Volley Falloff
  if ((target.isBoss || target.isPvp) && opts.volleyId) {
    const prevHits = target.volleyHits[opts.volleyId] || 0;
    target.volleyHits[opts.volleyId] = prevHits + 1;
    if (prevHits >= 1) mult *= target.isPvp ? 0.52 : 0.44;
  }

  let dmg = Math.round(rawDmg * mult);
  if (target.team === 'player' && world.mode === 'demo') dmg = Math.round(dmg * 0.4);

  // Mộ Dung Phục [E] / Mộ Dung Bác [R Ultimate] Đẩu Chuyển Tinh Di Counter-Stance: absorbs incoming dmg to unleash back!
  if ((target.def.id === 'mo_dung_phuc' || target.def.id === 'mo_dung_bac') && target.reflectTimer > 0 && !opts.ignoreInvuln) {
    const isMdb = target.def.id === 'mo_dung_bac';
    const absorbRatio = isMdb ? (target.isPvp ? 0.26 : 0.55) : 0.41;
    const absorbed = Math.round(dmg * absorbRatio);
    dmg = Math.max(1, dmg - absorbed);
    const storeCap = target.isPvp ? (isMdb ? 170 : 400) : isMdb ? 1400 : 920;
    target.reflectDamageStored = Math.min(storeCap, (target.reflectDamageStored || 0) + absorbed);
    spawnEffect(world, {
      kind: 'shockwave',
      x: target.x,
      y: target.y,
      r0: 14,
      r1: 72,
      color: isMdb ? '#d2a6ff' : '#b4ceff',
      width: 7,
      dur: 0.24,
    });
  }
  dmg = Math.max(1, dmg);

  const hadShield = target.shield > 0;
  let rem = dmg;
  if (target.shield > 0) {
    const abs = Math.min(target.shield, rem);
    target.shield -= abs;
    rem -= abs;
  }
  const fltY = target.y - (target.isBoss ? 58 : target.team === 'player' || target.isPvp ? 40 : 28);
  if (hadShield && target.shield <= 0) {
    AudioFX.play('shield_break');
    spawnFloater(world, target.x, fltY - 14, '✦ PHÁ VỠ KHIÊN HỘ THỂ!', '#fff5b8', 17, true);
    spawnParticles(world, target.x, target.y, 22, { color: ['#ffffff', '#ffe999'], speedMin: 80, speedMax: 280 });
  }
  target.hp = Math.max(0, target.hp - rem);
  target.hitFlash = 0.2;

  const col = opts.color || (target === world.player ? '#ff6959' : crit ? '#ffe159' : '#fff5de');
  spawnFloater(world, target.x + (Math.random() - 0.5) * 20, fltY, (crit ? '✦ ' : '-') + dmg, col, crit ? 21 : 16, crit);
  spawnParticles(world, target.x, target.y, crit ? 15 : 8, {
    color: [opts.sparkColor || col, '#ffffff'],
    speedMin: 60,
    speedMax: crit ? 280 : 180,
    shape: 'spark',
    sizeMin: 2,
    sizeMax: 4.5,
  });

  const pvpHealMult = isPvpHit ? 0.72 : 1.0;

  if (attacker && (attacker.team === 'player' || attacker.isPvp)) {
    if (attacker === world.player) {
      world.dmgDealt += dmg;
      if (world.mode === 'play') triggerHaptic(crit ? 'crit' : 'hit');
    }
    const baseVamp = attacker.isPvp ? 0.03 : getMeridianStats(save).omnivamp;
    const vampRate = baseVamp + tpMissingRatio * (isPvpHit ? 0.09 : 0.15);
    const vamp = Math.round(dmg * vampRate);
    if (vamp > 0 && attacker.hp < attacker.maxHp) {
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + vamp);
    }

    // Tiêu Phong Long Ấn (3-stack True Damage Explosion + 2.6% MaxHP Heal; fair ICD curbs DPS inflation)
    if (attacker.def.id === 'tieu_phong' && opts.applyDragon && !target.dead) {
      target.dragonStacks = (target.dragonStacks || 0) + (opts.dragonCount || 1);
      if ((target.dragonBurstUntil ?? 0) > world.time) {
        target.dragonStacks = Math.min(2, target.dragonStacks);
      }
      if (target.dragonStacks >= 3) {
        target.dragonBurstUntil = world.time + (isPvpHit ? 1.38 : 1.05);
        target.dragonStacks = 0;
        const burst = Math.round((attacker.atk * 0.84 + Math.min(125, target.maxHp * 0.015)) * (isPvpHit ? 0.88 : 1));
        target.hp = Math.max(0, target.hp - burst);
        const healAmt = Math.round(attacker.maxHp * 0.026 * pvpHealMult);
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + healAmt);
        AudioFX.play('crit');
        spawnEffect(world, { kind: 'shockwave', x: target.x, y: target.y, r0: 14, r1: 118, color: '#ffcf48', width: 14, dur: 0.36 });
        spawnEffect(world, { kind: 'seal_stamp', x: target.x, y: target.y - 16, text: '龍', color: '#ffe378', dur: 0.72 });
        spawnFloater(world, target.x, fltY - 18, `LONG HỒN -${burst}! (+${healAmt} HP)`, '#ffdf5e', 21, true);
        addScreenJuice(world, 0.32, 0.035);
      }
    }

    // Hư Trúc Sinh Tử Phù Stacking
    if (attacker.def.id === 'hu_truc' && opts.applyIce && !target.dead) {
      target.iceStacks = Math.min(5, (target.iceStacks || 0) + (opts.iceCount || 1));
      target.iceTimer = 6.5;
      target.slowTimer = Math.max(target.slowTimer, 2.4);
    }

    // Mộ Dung Bác Đẩu Chuyển Tinh Di Reflected Mark (Yến Ấn)
    if (attacker.def.id === 'mo_dung_bac' && opts.applySwallow && !target.dead) {
      const prev = target.swallow && target.swallow.until > world.time ? target.swallow.count : 0;
      const count = Math.min(3, prev + 1);
      target.swallow = { count, until: world.time + 6 };
      spawnFloater(world, target.x, target.y - 40, `✦ Yến Ấn ×${count}`, '#bd8aff', 14);
    }

    // Mộ Dung Phục Tinh Di Kiếm Ý (3-stack Starlight Armor-Pierce + 18 Qi + Speed Burst; 1.3s PvP ICD)
    if (attacker.def.id === 'mo_dung_phuc' && opts.applyStar && !target.dead) {
      attacker.starStacks = (attacker.starStacks || 0) + 1;
      if ((attacker.starBurstUntil ?? 0) > world.time) {
        attacker.starStacks = Math.min(2, attacker.starStacks);
      }
      if (attacker.starStacks >= 3) {
        attacker.starBurstUntil = world.time + (isPvpHit ? 1.3 : 1.0);
        attacker.starStacks = 0;
        const burst = Math.round((attacker.atk * 0.8 + Math.min(115, target.maxHp * 0.014)) * (isPvpHit ? 0.88 : 1));
        target.hp = Math.max(0, target.hp - burst);
        attacker.qi = Math.min(attacker.maxQi, attacker.qi + 18);
        attacker.speedBoostTimer = Math.max(attacker.speedBoostTimer, 1.35);
        AudioFX.play('sword');
        spawnEffect(world, { kind: 'shockwave', x: target.x, y: target.y, r0: 12, r1: 108, color: '#a8c4ff', width: 12, dur: 0.34 });
        spawnEffect(world, { kind: 'seal_stamp', x: target.x, y: target.y - 16, text: '星', color: '#dce8ff', dur: 0.68 });
        spawnFloater(world, target.x, fltY - 18, `HÀN TINH -${burst}!`, '#c4dcff', 20, true);
        addScreenJuice(world, 0.24, 0.028);
      }
    }

    // Du Thản Chi Băng Tằm Độc Sương (4-stack Frost-Venom Detonation + Freeze + 3.2% MaxHP Heal; fair ICD prevents perma-freeze)
    if (attacker.def.id === 'du_than_chi' && opts.applyVenom && !target.dead) {
      target.venomStacks = (target.venomStacks || 0) + (opts.venomCount || 1);
      target.venomTimer = 6.2;
      target.slowTimer = Math.max(target.slowTimer, 2.0);
      if ((target.venomBurstUntil ?? 0) > world.time) {
        target.venomStacks = Math.min(3, target.venomStacks);
      }
      if (target.venomStacks >= 4) {
        target.venomBurstUntil = world.time + (isPvpHit ? 2.15 : 1.65);
        target.venomStacks = 0;
        const burst = Math.round((attacker.atk * 1.04 + Math.min(150, target.maxHp * 0.017)) * (isPvpHit ? 0.88 : 1));
        target.hp = Math.max(0, target.hp - burst);
        const passiveFrz = target.isBoss ? 0.55 : target.isPvp ? (target.ccTenacityTimer && target.ccTenacityTimer > 0 ? 0.38 : 0.58) : 0.85;
        if (!(target.unstoppableTimer && target.unstoppableTimer > 0)) {
          target.freezeTimer = Math.max(target.freezeTimer, passiveFrz);
          if (target.isPvp) target.ccTenacityTimer = Math.max(target.ccTenacityTimer || 0, passiveFrz + 2.25);
        }
        const healAmt = Math.round(attacker.maxHp * 0.032 * pvpHealMult);
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + healAmt);
        AudioFX.play('ht_e');
        spawnEffect(world, { kind: 'venom_ice_pillar', layer: 'sorted', x: target.x, y: target.y, dur: 0.95 });
        spawnEffect(world, { kind: 'shockwave', x: target.x, y: target.y, r0: 14, r1: 120, color: '#3cf0be', width: 14, dur: 0.38 });
        spawnFloater(world, target.x, fltY - 18, `BĂNG TẰM BẠO ĐỘC -${burst}! (+${healAmt} HP)`, '#6effd2', 20, true);
        addScreenJuice(world, 0.3, 0.032);
      }
    }
  }

  // PvP Anti-Chain-CC Tenacity: back-to-back hard CC within 2.2s is reduced by 45% so nobody gets permastunned!
  const pvpCcMult = target.isPvp ? (target.ccTenacityTimer && target.ccTenacityTimer > 0 ? 0.42 : 0.72) : 1;
  if (opts.stun && !target.dead && !(target.unstoppableTimer && target.unstoppableTimer > 0)) {
    const dur = target.isBoss ? opts.stun * 0.5 : target.isPvp ? opts.stun * pvpCcMult : opts.stun;
    target.stunTimer = Math.max(target.stunTimer, dur);
    if (target.isPvp) target.ccTenacityTimer = Math.max(target.ccTenacityTimer || 0, dur + 2.2);
  }
  if (opts.freeze && !target.dead && !(target.unstoppableTimer && target.unstoppableTimer > 0)) {
    const dur = target.isBoss ? opts.freeze * 0.5 : target.isPvp ? opts.freeze * pvpCcMult : opts.freeze;
    target.freezeTimer = Math.max(target.freezeTimer, dur);
    if (target.isPvp) target.ccTenacityTimer = Math.max(target.ccTenacityTimer || 0, dur + 2.2);
  }

  if (crit) AudioFX.play('crit');
  else if (!opts.silent) AudioFX.play('hit');

  if (target.hp <= 0) handleUnitDeath(world, cb, target);
  return dmg;
}

export function handleUnitDeath(world: WorldState, cb: CombatCallbacks, unit: Unit) {
  if (world.mode === 'demo') {
    unit.hp = unit.maxHp;
    unit.shield = 250;
    spawnEffect(world, { kind: 'shockwave', x: unit.x, y: unit.y, r0: 10, r1: 120, color: unit.def.col.aura, dur: 0.45 });
    return;
  }
  unit.dead = true;
  spawnParticles(world, unit.x, unit.y, unit.isBoss || unit.isPvp ? 75 : 30, {
    color: [unit.def.col.aura, '#ffe48a', '#ffffff'],
    speedMin: 80,
    speedMax: unit.isBoss || unit.isPvp ? 420 : 260,
    lifeMax: 0.85,
    sizeMax: 7,
  });
  spawnEffect(world, {
    kind: 'shockwave',
    x: unit.x,
    y: unit.y,
    r0: 10,
    r1: unit.isBoss || unit.isPvp ? 220 : 105,
    color: unit.def.col.aura,
    width: 16,
    dur: 0.5,
  });
  if (unit.isBoss || unit.isPvp) {
    triggerGpuShockwave(world, unit.x, unit.y, { dur: 0.75, amplitude: 24, wavelength: 145, speed: 600 });
  }

  if (world.pvp.active) {
    cb.onPvpRoundKO(unit);
    return;
  }

  if (unit.team === 'enemy') {
    AudioFX.play('kill');
    world.kills++;
    world.killStreak++;
    world.streakTimer = 5.5;
    addScreenJuice(
      world,
      unit.isBoss ? 0.72 : 0.28,
      unit.isBoss ? 0.08 : 0.025,
      unit.isBoss ? '#ffe89c' : null,
      unit.isBoss ? 0.35 : 0
    );

    if (unit.isBoss) {
      cb.onAnnounce('ĐẠI CAO THỦ BẠI TRẬN', `ĐÃ HẠ GỤC ${unit.name.toUpperCase()}!`, 'Uy danh chấn động giang hồ!', 2.4);
    } else if (world.killStreak >= 2 && world.player) {
      const labels = ['', '', 'SONG SÁT!', 'TAM SÁT!', 'TỨ SÁT!', 'NGŨ SÁT THẦN SẦU!'];
      const lbl = labels[Math.min(5, world.killStreak)];
      cb.onAnnounce('CHUỖI HẠ GỤC', lbl, `${world.player.name} đang càn quét võ đài!`, 1.5);
    }

    if (world.player && world.player.attackTarget === unit) world.player.attackTarget = null;
    cb.onCheckWaveProgression();
  } else if (unit.team === 'player') {
    const aliveIdx = world.party.findIndex((h) => !h.dead && h.hp > 0);
    if (aliveIdx >= 0) {
      cb.onSwitchPartyHero(aliveIdx, true);
      if (world.player) {
        cb.onAnnounce(
          'HUYNH ĐỆ ỨNG CỨU',
          `${world.player.name.toUpperCase()} XUẤT TRẬN!`,
          'Chưa gục ngã! Huynh đệ thay nhau giữ đài!',
          1.8
        );
      }
    } else {
      cb.onFinishMatch(false);
    }
  }
}

export function performBasicAttack(world: WorldState, save: SaveData, cb: CombatCallbacks, u: Unit, target: Unit | null) {
  if (!target || target.dead) return;
  u.facing = angleTo(u.x, u.y, target.x, target.y);
  u.attackAnim = 1.0;
  const isBerserk = !!(u.berserkTimer && u.berserkTimer > 0);
  u.aaTimer = isBerserk ? u.aaCd * 0.73 : u.aaCd;
  AudioFX.play('aa');

  const isPlayer = u.team === 'player';
  if (isPlayer || u.isPvp) {
    u.cds[3] = Math.max(0, u.cds[3] - 0.45);
    u.qi = Math.min(u.maxQi, u.qi + 6);
  }

  const id = u.def.id;
  if (u.range <= 175) {
    const cleaveR = isBerserk ? u.range * 1.15 : u.range * 0.85;
    spawnEffect(world, {
      kind: 'slash_arc',
      x: u.x,
      y: u.y,
      angle: u.facing,
      radius: cleaveR,
      sweep: isBerserk ? 2.1 : 1.55,
      color: isBerserk ? '#ffe16b' : u.def.col.aura,
      width: isBerserk ? 22 : 16,
      dur: 0.22,
    });
    if (id === 'mo_dung_phuc') AudioFX.play('sword');
    const empDtc = id === 'du_than_chi' && u.empNextAA;
    if (empDtc) {
      u.empNextAA = false;
      AudioFX.play('dtc_q');
      spawnEffect(world, { kind: 'shockwave', x: u.x, y: u.y, r0: 14, r1: 135, color: '#ffe585', width: 10, dur: 0.3 });
    }
    const targets = isPlayer ? world.enemies : world.player ? [world.player] : [];
    targets.forEach((t) => {
      if (t.dead) return;
      const d = dist2D(u.x, u.y, t.x, t.y);
      if (d <= (isBerserk ? u.range + 42 : u.range) + t.radius + 16) {
        const diff = Math.abs(
          Math.atan2(
            Math.sin(angleTo(u.x, u.y, t.x, t.y) - u.facing),
            Math.cos(angleTo(u.x, u.y, t.x, t.y) - u.facing)
          )
        );
        if (diff <= (isBerserk ? 1.55 : 1.25) || d < 75) {
          const dealt = dealDamage(world, save, cb, u, t, empDtc ? u.atk * 1.24 : isBerserk ? u.atk * 1.03 : u.atk, {
            basic: true,
            applyDragon: id === 'tieu_phong',
            applyIce: id === 'hu_truc',
            applyStar: id === 'mo_dung_phuc',
            applyVenom: id === 'du_than_chi',
            venomCount: empDtc ? 2 : 1,
            color: isBerserk ? '#7efad0' : undefined,
          });
          if (isBerserk && dealt > 0 && !u.dead) {
            const ls = u.isPvp ? 0.105 : 0.135;
            u.hp = Math.min(u.maxHp, u.hp + Math.round(dealt * ls));
          }
        }
      }
    });
  } else {
    const ang = u.facing;
    const isAmbush = (isPlayer || u.isPvp) && id === 'doan_du' ? breakStealthAmbush(world, u, ang) : false;
    const fireBolt = (angOff: number, dmgMult = 1, col = u.def.col.aura, kind = 'aa_bolt') => {
      const a = ang + angOff;
      const spd = id === 'doan_du' ? 980 : 760;
      world.projectiles.push({
        kind:
          id === 'doan_du'
            ? 'meridian_laser'
            : id === 'hu_truc'
              ? 'ice_talisman'
              : id === 'cuu_ma_tri'
                ? 'shaolin_finger'
                : kind,
        team: u.team,
        owner: u,
        x: u.x + Math.cos(a) * 26,
        y: u.y + Math.sin(a) * 26,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        radius: 15,
        dmg: Math.round(u.atk * dmgMult),
        color: col,
        len: isAmbush ? 72 : 54,
        width: isAmbush ? 12 : 9,
        life: 0.85,
        t: 0,
        pierce: false,
        forceCrit: isAmbush,
        hitSet: new Set(),
        applyIce: id === 'hu_truc',
        hanzi: id === 'cuu_ma_tri' ? SHAOLIN_72[u.shaolinIdx % SHAOLIN_72.length].short : '',
        seed: Math.random() * 10,
        trail: [],
      });
    };

    if ((isPlayer || u.isPvp) && id === 'doan_du' && u.empNextAA) {
      u.empNextAA = false;
      u.cds[0] = Math.max(0, u.cds[0] - 0.5);
      fireBolt(-0.07, 0.85, '#ff6274');
      fireBolt(0.07, 0.85, '#5ce4ff');
      AudioFX.play('sword');
    } else if ((isPlayer || u.isPvp) && id === 'ly_thu_thuy' && (u.votuongStacks || 0) > 0) {
      u.votuongStacks = Math.max(0, (u.votuongStacks || 0) - 1);
      const spd = 980;
      world.projectiles.push({
        kind: 'jade_crescent',
        team: u.team,
        owner: u,
        x: u.x + Math.cos(ang) * 26,
        y: u.y + Math.sin(ang) * 26,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        radius: 22,
        dmg: Math.round(u.atk * (u.isPvp ? 1.24 : 1.48)),
        color: '#9effed',
        len: 68,
        width: 14,
        life: 0.46,
        t: 0,
        pierce: true,
        hitSet: new Set(),
        hanzi: 'vt_aa',
        seed: Math.random() * 10,
        trail: [],
      });
      AudioFX.play('sword');
    } else {
      fireBolt(0, 1.0, u.def.col.aura);
    }
  }
}
