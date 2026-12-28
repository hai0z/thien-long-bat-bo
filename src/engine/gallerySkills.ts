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
    const count = Math.min(k === 'swallow' ? 2 : 3, stacks(e, k) + n);
    e[k] = {count, until: world.time + (k === 'swallow' ? 5 : 6)};
    spawnFloater(world, e.x, e.y - 40, (k === 'swallow' ? 'Yến Ấn ×' : 'Sinh Tử Phù ×') + count, color, 14);
  };
  // Sweep consecutive segments rather than sampling a single point each frame.
  // Each flight has one shared hit set, including all three shards in a fan.
  const flight = (from: Vec2, paths: Vec2[], width: number, impact: (e: Unit) => void) => {
    const struck = new Set<Unit>();
    for (let i = 0; i < 9; i++) later((i + 0.5) * 0.04, () => {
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
  switch (sk.kind) {
    case 'mdb_q':
      AudioFX.play('mdp_q');
      art(sk.kind, origin, end, 22, 0.34);
      for (const e of foes) if (onSegment(e, origin, end, 22) && hit(e, 1.78, {volleyId})) {
        mark(e, 'swallow');
        if (stacks(e, 'swallow') === 2) {
          art('thread', e, hero, 16, 0.4);
          shield(120, 1.7);
        }
      }
      if (nest) {
        const ray = offset(nest, Math.atan2(aim.y-nest.y,aim.x-nest.x), sk.range);
        art('mdb_q', nest, ray, 26, 0.42);
        for (const e of foes) if (onSegment(e,nest,ray,26)) hit(e, 1.1, {volleyId});
      }
      break;
    case 'mdb_w':
      AudioFX.play('mdp_w');
      hero.swallowNest = {...origin, until:world.time+3.8};
      shield(195, 2.4);
      hero.perfectDodgeTimer = 0.25;
      dash(offset(origin, aim.angle, -sk.range), 0.16, 0.3);
      art('nest',origin,aim,55,3.8);
      refund(0, 1.15);
      art(sk.kind, origin, aim, radius, 0.7);
      later(0.4, () => area(origin, radius, e => { if (hit(e, 1.4)) mark(e,'swallow'); }));
      break;
    case 'mdb_e':
      AudioFX.play('bell');
      art(sk.kind, aim, origin, radius, 0.62);
      if (nest) {
        art('thread',nest,aim,38,0.68);
        for (const e of foes) if (onSegment(e,nest,aim,38) && hit(e,1.0)) e.slowTimer = 1.25;
      }
      later(0.3, () => area(aim, radius, e => {
        if (hit(e, 1.8, {stun: 0.9})) mark(e, 'swallow');
      }));
      break;
    case 'mdb_r': {
      // [CHIÊU CUỐI PRO MAX] ĐẨU CHUYỂN TINH DI • VẠN TINH QUY NGUYÊN:
      // 1.2s Star-Shifting Grandmaster Domain — reflects ALL projectiles (even Ultimates!) off body aura & Star Field as homing purple-gold bolts,
      // absorbs incoming dmg, shifts foes toward center, and unleashes dual-wave "Hoàn Thi Bỉ Thân" counter-explosions!
      AudioFX.play('mdp_r');
      AudioFX.play('mdp_e');
      hero.reflectTimer = Math.max(hero.reflectTimer, 1.1);
      hero.reflectDamageStored = 0;
      hero.starField = { x: aim.x, y: aim.y, radius, until: world.time + 1.1, reflected: 0 };
      hero.unstoppableTimer = Math.max(hero.unstoppableTimer ?? 0, 0.28);
      shield(185, 2.6);
      art(sk.kind, aim, origin, radius, 1.15);
      spawnEffect(world, { kind: 'seal_stamp', x: aim.x, y: aim.y - 26, text: '斗轉星移', color: '#ffe49e', dur: 1.15 });
      spawnEffect(world, { kind: 'shockwave', x: aim.x, y: aim.y, r0: 22, r1: radius * 1.1, color: '#d2a6ff', width: 16, dur: 0.45 });
      spawnFloater(world, hero.x, hero.y - 38, '🪞 ĐẨU CHUYỂN TINH DI • DI TINH HOÁN ĐẨU!', '#e8ceff', 18, true);
      triggerGpuShockwave(world, aim.x, aim.y, { dur: 0.62, amplitude: 20, wavelength: 135, speed: 560 });
      addScreenJuice(world, 0.35, 0.03, '#bd8aff', 0.16);

      // Seven Big Dipper constellation spokes sweep inward & shift enemies gently toward the cosmic vortex!
      for (let k = 0; k < 7; k++) later(0.09 + k * 0.072, () => {
        const star = offset(aim, aim.angle + k * Math.PI * 2 / 7, radius);
        art('thread', star, aim, 28, 0.32);
        for (const e of foes) {
          if (!e.dead && onSegment(e, star, aim, 28) && hit(e, 0.32, {silent: true, noCrit: true, volleyId})) {
            if (!e.unstoppableTimer && !e.dead && e.invulnTimer <= 0) {
              const d = distance(e, aim);
              if (d > 30) {
                const pa = Math.atan2(aim.y - e.y, aim.x - e.x);
                const pull = Math.min(14, d * 0.14);
                e.x = clamp(e.x + Math.cos(pa) * pull, 95, world.arena.w - 95);
                e.y = clamp(e.y + Math.sin(pa) * pull, 95, world.arena.h - 95);
              }
            }
          }
        }
      });

      const releaseCounterBolt = (counterBonus: number, allowCenterHit: boolean) => {
        let hitCenter = false;
        if (allowCenterHit) {
          area(aim, radius, e => {
            const n = stacks(e, 'swallow');
            const totalRaw = (1.7 + 0.85 * n) * hero.atk + counterBonus;
            if (dealDamage(world, save, cb, hero, e, totalRaw, {noCrit: true, sparkColor: '#ffe49e', color: counterBonus > 0 ? '#ffe899' : color}) > 0) {
              hitCenter = true;
              e.swallow = undefined;
              if (n === 2) { refund(1, 2.2); refund(0, 1.0); }
            }
          });
        }
        if (counterBonus > 0) {
          spawnFloater(world, aim.x, aim.y - 42, `✦ HOÀN THI BỈ THÂN (+${counterBonus} ST)!`, '#ffe899', 19, true);
          if (!hitCenter) {
            let nearest: Unit | null = null;
            let bestD = 540;
            for (const e of foes) {
              if (e.dead || (e.stealthTimer && e.stealthTimer > 0 && distance(aim, e) > 120)) continue;
              const d = distance(aim, e);
              if (d < bestD) { bestD = d; nearest = e; }
            }
            if (nearest) {
              art('thread', aim, nearest, 30, 0.45);
              spawnEffect(world, { kind: 'constellation_slash', x1: aim.x, y1: aim.y - 18, x2: nearest.x, y2: nearest.y - 18, color: '#ffe49e', width: 20, dur: 0.42 });
              if (dealDamage(world, save, cb, hero, nearest, counterBonus, {noCrit: true, sparkColor: '#ffe49e', color: '#ffe899'}) > 0) {
                mark(nearest, 'swallow');
              }
            }
          }
        }
      };

      // Wave 1 (0.58s): Grand Cosmic Detonation — consumes Yến Ấn + unleashes stored Đẩu Chuyển force!
      later(0.58, () => {
        AudioFX.play('crit');
        const stored = hero.reflectDamageStored || 0;
        hero.reflectDamageStored = 0;
        const counterBonus = Math.min(hero.isPvp ? 165 : 850, Math.round(stored * (hero.isPvp ? 0.75 : 1.4)));
        addScreenJuice(world, 0.56, 0.05, '#ffe49e', 0.24);
        triggerGpuShockwave(world, aim.x, aim.y, { dur: 0.65, amplitude: 24, wavelength: 145, speed: 640 });
        spawnEffect(world, { kind: 'shockwave', x: aim.x, y: aim.y, r0: 18, r1: radius * 1.18, color: '#ffe49e', width: 20, fill: true, dur: 0.44 });
        spawnParticles(world, aim.x, aim.y, 44, { color: ['#ffffff', '#e6ceff', '#bd8aff', '#ffe49e'], speedMin: 95, speedMax: 350, shape: 'spark' });
        releaseCounterBolt(counterBonus, true);
      });

      // Wave 2 (1.04s): Final Star-Shifting Echo — returns any late-absorbed force before domain closes!
      later(1.04, () => {
        const stored2 = hero.reflectDamageStored || 0;
        hero.reflectDamageStored = 0;
        const counterBonus2 = Math.min(hero.isPvp ? 95 : 650, Math.round(stored2 * (hero.isPvp ? 0.6 : 1.3)));
        if (counterBonus2 > 0) {
          AudioFX.play('crit');
          spawnEffect(world, { kind: 'shockwave', x: aim.x, y: aim.y, r0: 16, r1: radius, color: '#d2a6ff', width: 14, dur: 0.36 });
          releaseCounterBolt(counterBonus2, false);
        }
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
    case 'ltt_q': {
      AudioFX.play('sword');
      const crescent = (from: Vec2, to: Vec2, power: number, vid?: string) => {
        art(sk.kind, from, to, 38, 0.36);
        flight(from, [to], 38, e => {
          if(hit(e,power, vid ? {volleyId: vid} : {}) && from===end){
            refund(1,1.45);
            shield(122, 1.7);
          }
        });
      };
      crescent(origin, end, 1.26, volleyId);
      hero.moonUntil=world.time+0.72;
      if(echo) crescent(echo,aim,1.1, volleyId);
      later(0.34, () => crescent(end, {x: hero.x, y: hero.y}, 1.22));
      break;
    }
    case 'ltt_w': {
      AudioFX.play('dd_w');
      hero.mirror = {...origin, until: world.time + 3.5};
      hero.perfectDodgeTimer=0.26;
      shield(188, 2.4);
      if ((hero.moonUntil??0)>world.time) {
          art('ltt_q', origin, aim, 38, 0.36);
          flight(origin,[aim],38,e=>hit(e,1.24));
        refund(0,1.15);
      }
      const to = dash(aim, 0.15, 0.28);
      art(sk.kind, origin, to, 39, 0.65);
      break;
    }
    case 'ltt_e': {
      AudioFX.play('sword');
      const struck = new Set<Unit>();
      const cut = (from: Vec2, angle: number, power: number) => {
        art(sk.kind, from, offset(from, angle, sk.range), sk.range, 0.38);
        area(from, sk.range, e => {
          if ((e.x - from.x) * Math.cos(angle) + (e.y - from.y) * Math.sin(angle) < distance(from,e) * Math.cos(0.84)) return;
          if (hit(e, power, {stun: struck.has(e) ? 0.71 : 0, volleyId})) struck.add(e);
        });
      };
      cut(origin, aim.angle, 1.76);
      if (echo) cut(echo, Math.atan2(aim.y - echo.y, aim.x - echo.x), 1.26);
      break;
    }
    case 'ltt_r':
      AudioFX.play('mdp_r');
      hero.mirror = undefined;
      hero.invulnTimer=Math.max(hero.invulnTimer,0.34);
      shield(235, 2.4);
      if (echo) {
        refund(1,2.6);
        const destination = offset(aim,aim.angle,90);
        dash(destination,0.26,0.34);
        art('mirror_cut',origin,destination,44,0.51);
        art('mirror_cut',echo,aim,44,0.51);
      }
      for (let i = 0; i < 3; i++) later(i * 0.17, () => {
        const a = aim.angle + i * Math.PI / 3;
        const start = offset(aim, a, -radius), finish = offset(aim, a, radius);
        art(sk.kind, start, finish, 56, 0.36);
        for (const e of foes) if (onSegment(e, start, finish, 56)) hit(e, 1.5, {noCrit: true, volleyId});
      });
      if (echo) later(0.52, () => {
        art(sk.kind, echo, aim, 68, 0.41);
        for (const e of foes) if (onSegment(e, echo, aim, 68)) hit(e, 1.5, {noCrit: true});
      });
      break;
  }
}
