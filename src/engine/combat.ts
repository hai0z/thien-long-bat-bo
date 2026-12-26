import { AudioFX } from '../audio/AudioFX';
import { SHAOLIN_72 } from '../data/champions';
import type { SaveData, Unit, WorldState } from '../types/game';
import { angleTo, dist2D } from './math';
import { getMeridianStats } from './save';
import { addScreenJuice, spawnEffect, spawnFloater, spawnParticles, triggerGpuShockwave } from './world';

export interface DamageOptions {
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

  // 1. HÓA GIẢI PHẢN ĐÒN (Active Parry Window — C / Shift)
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
      spawnFloater(world, target.x, target.y - 24, '⚡ NÉ HOÀN HẢO! (+40% ST)', '#8af4ff', 17, true);
    } else {
      spawnFloater(world, target.x, target.y, 'MIỄN THƯƠNG!', '#8cefff', 14, false);
    }
    return 0;
  }

  // Crit roll for player / PvP unit
  let crit = !!opts.crit;
  if (attacker && (attacker.team === 'player' || attacker.isPvp) && !crit && !opts.noCrit) {
    const cc = attacker.isPvp ? 0.14 : getMeridianStats(save).critChance;
    if (Math.random() < cc) crit = true;
  }
  let mult = crit ? 1.48 : 1;

  if (attacker && attacker.counterBuffTimer > 0 && !opts.silent) {
    mult *= 1.4;
    attacker.counterBuffTimer = 0;
    crit = true;
  }

  // Boss Inner-Force Armor (18% reduction; broken while Stunned/Frozen)
  if (target.isBoss && target.team === 'enemy' && target.stunTimer <= 0 && target.freezeTimer <= 0) {
    mult *= 0.82;
  }
  // Anti-One-Shot Multi-Hit Volley Falloff
  if ((target.isBoss || target.isPvp) && opts.volleyId) {
    const prevHits = target.volleyHits[opts.volleyId] || 0;
    target.volleyHits[opts.volleyId] = prevHits + 1;
    if (prevHits >= 1) mult *= target.isPvp ? 0.5 : 0.44;
  }

  let dmg = Math.round(rawDmg * mult);
  if (target.team === 'player' && world.mode === 'demo') dmg = Math.round(dmg * 0.4);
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

  if (attacker && (attacker.team === 'player' || attacker.isPvp)) {
    if (attacker === world.player) world.dmgDealt += dmg;
    const vampRate = attacker.isPvp ? 0.04 : getMeridianStats(save).omnivamp;
    const vamp = Math.round(dmg * vampRate);
    if (vamp > 0 && attacker.hp < attacker.maxHp) {
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + vamp);
    }

    // Tiêu Phong Long Ấn (3-stack True Damage Explosion + 5% MaxHP Heal)
    if (attacker.def.id === 'tieu_phong' && opts.applyDragon && !target.dead) {
      target.dragonStacks = (target.dragonStacks || 0) + (opts.dragonCount || 1);
      if (target.dragonStacks >= 3) {
        target.dragonStacks = 0;
        const burst = Math.round(attacker.atk * 1.45 + Math.min(240, target.maxHp * 0.026));
        target.hp = Math.max(0, target.hp - burst);
        const healAmt = Math.round(attacker.maxHp * 0.05);
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + healAmt);
        AudioFX.play('crit');
        spawnEffect(world, { kind: 'shockwave', x: target.x, y: target.y, r0: 14, r1: 115, color: '#ffcf48', width: 14, dur: 0.36 });
        spawnEffect(world, { kind: 'seal_stamp', x: target.x, y: target.y - 16, text: '龍', color: '#ffe378', dur: 0.72 });
        spawnFloater(world, target.x, fltY - 18, `LONG HỒN -${burst}!`, '#ffdf5e', 21, true);
        addScreenJuice(world, 0.32, 0.035);
      }
    }

    // Hư Trúc Sinh Tử Phù Stacking
    if (attacker.def.id === 'hu_truc' && opts.applyIce && !target.dead) {
      target.iceStacks = Math.min(5, (target.iceStacks || 0) + (opts.iceCount || 1));
      target.iceTimer = 6.5;
      target.slowTimer = Math.max(target.slowTimer, 2.8);
    }
  }

  if (opts.stun && !target.dead) {
    target.stunTimer = Math.max(
      target.stunTimer,
      target.isBoss ? opts.stun * 0.5 : target.isPvp ? opts.stun * 0.7 : opts.stun
    );
  }
  if (opts.freeze && !target.dead) {
    target.freezeTimer = Math.max(
      target.freezeTimer,
      target.isBoss ? opts.freeze * 0.5 : target.isPvp ? opts.freeze * 0.7 : opts.freeze
    );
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
  u.aaTimer = u.aaCd;
  AudioFX.play('aa');

  const isPlayer = u.team === 'player';
  if (isPlayer || u.isPvp) {
    u.cds[3] = Math.max(0, u.cds[3] - 0.45);
    u.qi = Math.min(u.maxQi, u.qi + 6);
  }

  const id = u.def.id;
  if (u.range <= 175) {
    spawnEffect(world, {
      kind: 'slash_arc',
      x: u.x,
      y: u.y,
      angle: u.facing,
      radius: u.range * 0.85,
      sweep: 1.55,
      color: u.def.col.aura,
      width: 16,
      dur: 0.22,
    });
    const targets = isPlayer ? world.enemies : world.player ? [world.player] : [];
    targets.forEach((t) => {
      if (t.dead) return;
      const d = dist2D(u.x, u.y, t.x, t.y);
      if (d <= u.range + t.radius + 16) {
        const diff = Math.abs(
          Math.atan2(
            Math.sin(angleTo(u.x, u.y, t.x, t.y) - u.facing),
            Math.cos(angleTo(u.x, u.y, t.x, t.y) - u.facing)
          )
        );
        if (diff <= 1.25 || d < 65) {
          dealDamage(world, save, cb, u, t, u.atk, { applyDragon: id === 'tieu_phong', applyIce: id === 'hu_truc' });
        }
      }
    });
  } else {
    const ang = u.facing;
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
        len: 54,
        width: 9,
        life: 0.85,
        t: 0,
        pierce: false,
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
      fireBolt(-0.07, 0.75, '#ff6274');
      fireBolt(0.07, 0.75, '#5ce4ff');
      AudioFX.play('sword');
    } else {
      fireBolt(0, 1.0, u.def.col.aura);
    }
  }
}
