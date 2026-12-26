import { AudioFX } from '../audio/AudioFX';
import type { SkillDef, Unit, Vec2 } from '../types/game';
import type { SkillContext } from './skills';
import { dealDamage, type DamageOptions } from './combat';
import { clamp, pointToSegDist } from './math';
import { addScreenJuice, spawnEffect, spawnFloater } from './world';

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
    hero.pullT = hero.stunTimer = hero.freezeTimer = hero.slowTimer = 0;
    hero.unstoppableTimer = Math.max(hero.unstoppableTimer ?? 0, 0.65);
  }
  const origin = {x: hero.x, y: hero.y};
  const color = hero.def.col.aura;
  const end = offset(origin, aim.angle, sk.range);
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
      art(sk.kind, origin, end, 18, 0.34);
      for (const e of foes) if (onSegment(e, origin, end, 18) && hit(e, 2.12)) {
        mark(e, 'swallow');
        if (stacks(e, 'swallow') === 2) {
          art('thread', e, hero, 16, 0.4);
          shield(155, 1.6);
        }
      }
      if (nest) {
        const ray = offset(nest, Math.atan2(aim.y-nest.y,aim.x-nest.x), sk.range);
        art('mdb_q', nest, ray, 24, 0.42);
        for (const e of foes) if (onSegment(e,nest,ray,24)) hit(e, 1.25);
      }
      break;
    case 'mdb_w':
      AudioFX.play('mdp_w');
      hero.swallowNest = {...origin, until:world.time+3.6};
      shield(230,2.5);
      hero.perfectDodgeTimer = 0.25;
      dash(offset(origin, aim.angle, -sk.range), 0.16, 0.32);
      art('nest',origin,aim,55,3.6);
      refund(0,1.3);
      art(sk.kind, origin, aim, radius, 0.7);
      later(0.45, () => area(origin, radius, e => { if (hit(e, 1.55)) mark(e,'swallow'); }));
      break;
    case 'mdb_e':
      AudioFX.play('bell');
      art(sk.kind, aim, origin, radius, 0.68);
      if (nest) {
        art('thread',nest,aim,36,0.72);
        for (const e of foes) if (onSegment(e,nest,aim,36) && hit(e,1.15)) e.slowTimer = 1.25;
      }
      later(0.35, () => area(aim, radius, e => {
        if (hit(e, 1.95, {stun: 1.05})) mark(e, 'swallow');
      }));
      break;
    case 'mdb_r':
      AudioFX.play('mdp_r');
      art(sk.kind, aim, origin, radius, 1.05);
      shield(320, 3);
      // Opponents can cross a gap between the seven moving spokes.
      for(let k=0;k<7;k++) later(0.10+k*0.10,()=>{
        const star = offset(aim,aim.angle+k*Math.PI*2/7,radius);
        art('thread',star,aim,26,0.32);
        for(const e of foes) if(onSegment(e,star,aim,26)) hit(e,0.56,{silent:true,noCrit:true});
      });
      later(0.65, () => {
        AudioFX.play('crit');
        area(aim, radius, e => {
          const n = stacks(e,'swallow');
          if (hit(e, 2.5 + 1.55 * n, {noCrit: true})) {
            e.swallow = undefined;
            if (n === 2) { refund(1,3); refund(0,1.4); }
          }
        });
      });
      break;
    case 'tvs_q': {
      AudioFX.play('tp_q');
      hero.unstoppableTimer = Math.max(hero.unstoppableTimer ?? 0, 0.42);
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
          if (!hit(e, (wall ? 3.45 : 2.3) + (cracked ? 1.7 : 0), {stun: wall || cracked ? 1 : 0.35}) || e.unstoppableTimer || e.dead) continue;
          e.pullStartX = e.x; e.pullStartY = e.y;
          e.pullEndX = x; e.pullEndY = y;
          e.pullT = 0.001; e.pullDur = 0.14;
          if (cracked) {
            e.faultUntil = 0;
            refund(2, 3.2);
            shield(200,2);
          }
          if (wall || cracked) art('fracture', {x,y}, origin, 80, 0.42);
        }
      });
      break;
    }
    case 'tvs_w': {
      AudioFX.play('bell');
      shield(460, 2.4);
      hero.unstoppableTimer = 1.15;
      // Hold the stance through a rapid series of hits, or spend it on the initial clash.
      hero.venomStacks = 0;
      hero.venomTimer = 0;
      hero.speedBoostTimer = Math.max(hero.speedBoostTimer, 2.1);
      const initial = hero.shield;
      art(sk.kind, origin, aim, 71, 0.45);
      later(1.1, () => {
        const absorbed = clamp(initial - hero.shield, 0, 460);
        art('fracture', hero, aim, radius, 0.42);
        area(hero, radius, e => {
          if(hit(e, 1.5 + absorbed / 155)) e.faultUntil = world.time+4;
        });
        if (absorbed >= 150) refund(0, 2.2);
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
          if (hit(e, 2.45)) {
            e.faultUntil = world.time+4;
            e.slowTimer = Math.max(e.slowTimer, 1.6);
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
        shield(320, 3);
        hero.speedBoostTimer = 2.6;
        for (let i=1;i<=3;i++) later(i*0.38,()=>{
          art('fault',aim,origin,65+i*42,0.39);
          area(aim,65+i*42,e=>hit(e,0.82,{noCrit:true}));
        });
        area(aim, radius, e => {
          const center = distance(aim, e) <= 90;
          if(hit(e, (center ? 4.65 : 3.1)+((e.faultUntil??0)>world.time ? 1.55:0), {stun: center ? 1.2 : 0.45, noCrit: true})) {
            e.faultUntil = 0;
            if(center) refund(0, 4.3);
          }
        });
      };
      break;
    case 'tsdl_q': {
      AudioFX.play('ht_q');
      const paths = [-0.25, 0, 0.25].map(a => offset(origin, aim.angle + a, sk.range));
      for (const to of paths) art(sk.kind, origin, to, 20, 0.36);
      flight(origin, paths, 20, e => {
        const n = stacks(e,'petals');
        if(!hit(e, 2.15+0.32*n)) return;
        mark(e, 'petals');
        if(n>=2) {
          shield(195,2);
          refund(1,1.5);
          art('harvest',e,hero,20,0.46);
        }
      });
      break;
    }
    case 'tsdl_w': {
      AudioFX.play('dd_w');
      const to = dash(aim, 0.15, 0.36);
      shield(220,2);
      // Crossing the plum blossom opens it early and carries the next pulses along.
      if(grove && pointToSegDist(grove.x,grove.y,origin.x,origin.y,to.x,to.y)<=132) {
        grove.x=to.x; grove.y=to.y;
        art('bloom',to,origin,154,0.58);
        area(to,154,e=>{if(hit(e,1.58,{freeze:0.48}))mark(e,'petals');});
        refund(2,1.5);
      }
      art(sk.kind, origin, to, 55, 0.78);
      let crossed = false;
      for (const e of foes) if (onSegment(e, origin, to, 55) && hit(e, 1.08)) {
        e.slowTimer = Math.max(e.slowTimer, 1.35);
        crossed = true;
      }
      if (crossed) hero.cds[0] = 0;
      break;
    }
    case 'tsdl_e': {
      AudioFX.play('ht_e');
      art(sk.kind, aim, origin, radius, 0.96);
      const flower = hero.orchard = {x:aim.x,y:aim.y,until:world.time+3.2};
      for(let i=0;i<4;i++) later(0.65+i*0.8,()=>{
        art('bloom',flower,origin,radius,0.77);
        area(flower,radius,e=>{
          if(hit(e,i===0?2:0.64,{freeze:i===0?0.88:0})) mark(e,'petals',i===0?2:1);
        });
      });
      break;
    }
    case 'tsdl_r':
      AudioFX.play('ht_r');
      art(sk.kind, origin, aim, radius, 0.84);
      shield(285,3.5);
      hero.speedBoostTimer=2.4;
      // The seal count determines how many shards fly back after the harvest.
      later(0.36, () => {
        let total = 0;
        area(origin, radius, e => {
          const n = stacks(e, 'petals');
          if (!hit(e, 2.55 + n * 0.95, {freeze: 0.34 * n, noCrit: true})) return;
          art('harvest', e, origin, 24, 0.48);
          for(let i=0;i<n;i++)later(0.37+i*0.24,()=>{
            if (e.dead || distance(hero,e)>520) return;
            const start=offset(hero,world.time*4,84);
            const to={x:e.x,y:e.y};
            art('tsdl_q',start,to,20,0.36);
            flight(start,[to],22,t=>hit(t,1.12,{noCrit:true}));
          });
          total += n;
          e.petals = undefined;
        });
        hero.hp = Math.min(hero.maxHp, hero.hp + Math.min(6, total) * (hero.isPvp ? 30 : 40));
      });
      break;
    case 'ltt_q': {
      AudioFX.play('sword');
      const crescent = (from: Vec2, to: Vec2, power: number) => {
        art(sk.kind, from, to, 36, 0.36);
        flight(from, [to], 36, e => {
          if(hit(e,power) && from===end){
            refund(1,1.65);
            shield(170,1.75);
          }
        });
      };
      crescent(origin, end, 1.38);
      hero.moonUntil=world.time+0.72;
      if(echo) crescent(echo,aim,1.35);
      later(0.36, () => crescent(end, {x: hero.x, y: hero.y}, 1.3));
      break;
    }
    case 'ltt_w': {
      AudioFX.play('dd_w');
      hero.mirror = {...origin, until: world.time + 3.5};
      hero.perfectDodgeTimer=0.27;
      shield(225,2.7);
      if ((hero.moonUntil??0)>world.time) {
          art('ltt_q', origin, aim, 36, 0.36);
          flight(origin,[aim],36,e=>hit(e,1.45));
        refund(0,1.2);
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
          if (hit(e, power, {stun: struck.has(e) ? 0.72 : 0})) struck.add(e);
        });
      };
      cut(origin, aim.angle, 2.28);
      if (echo) cut(echo, Math.atan2(aim.y - echo.y, aim.x - echo.x), 1.55);
      break;
    }
    case 'ltt_r':
      AudioFX.play('mdp_r');
      hero.mirror = undefined;
      hero.invulnTimer=Math.max(hero.invulnTimer,0.36);
      shield(290,2.5);
      if (echo) {
        refund(1,3);
        const destination = offset(aim,aim.angle,90);
        dash(destination,0.26,0.36);
        art('mirror_cut',origin,destination,44,0.51);
        art('mirror_cut',echo,aim,44,0.51);
      }
      for (let i = 0; i < 3; i++) later(i * 0.19, () => {
        const a = aim.angle + i * Math.PI / 3;
        const start = offset(aim, a, -radius), finish = offset(aim, a, radius);
        art(sk.kind, start, finish, 52, 0.36);
        for (const e of foes) if (onSegment(e, start, finish, 52)) hit(e, 1.78, {noCrit: true});
      });
      if (echo) later(0.58, () => {
        art(sk.kind, echo, aim, 66, 0.41);
        for (const e of foes) if (onSegment(e, echo, aim, 66)) hit(e, 1.6, {noCrit: true});
      });
      break;
  }
}
