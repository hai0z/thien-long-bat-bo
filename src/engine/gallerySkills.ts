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
  const radius = sk.radius ?? sk.range;
  switch (sk.kind) {
    case 'mdb_q':
      AudioFX.play('mdp_q');
      art(sk.kind, origin, end, 18, 0.34);
      for (const e of foes) if (onSegment(e, origin, end, 18) && hit(e, 1.78)) mark(e, 'swallow');
      break;
    case 'mdb_w':
      AudioFX.play('mdp_w');
      dash(offset(origin, aim.angle, -sk.range), 0.16, 0.25);
      art(sk.kind, origin, aim, radius, 0.7);
      later(0.45, () => area(origin, radius, e => hit(e, 1.38)));
      break;
    case 'mdb_e':
      AudioFX.play('bell');
      art(sk.kind, aim, origin, radius, 0.68);
      later(0.35, () => area(aim, radius, e => {
        if (hit(e, 1.55, {stun: 0.9})) mark(e, 'swallow');
      }));
      break;
    case 'mdb_r':
      AudioFX.play('mdp_r');
      art(sk.kind, aim, origin, radius, 1.05);
      later(0.65, () => {
        AudioFX.play('crit');
        area(aim, radius, e => {
          if (hit(e, 3.1 + 1.55 * stacks(e, 'swallow'), {noCrit: true})) e.swallow = undefined;
        });
      });
      break;
    case 'tvs_q': {
      AudioFX.play('tp_q');
      const to = dash(aim, 0.21, 0);
      art(sk.kind, origin, to, 48, 0.4);
      later(0.2, () => {
        for (const e of foes) {
          if (e.dead || !onSegment(e, origin, to, 48)) continue;
          const pushed = offset(to, aim.angle, 125);
          const x = clamp(pushed.x, 95, world.arena.w - 95);
          const y = clamp(pushed.y, 95, world.arena.h - 95);
          const wall = (x !== pushed.x || y !== pushed.y) && !e.unstoppableTimer;
          if (!hit(e, wall ? 2.65 : 1.75, {stun: wall ? 1 : 0.24}) || e.unstoppableTimer || e.dead) continue;
          e.pullStartX = e.x; e.pullStartY = e.y;
          e.pullEndX = x; e.pullEndY = y;
          e.pullT = 0.001; e.pullDur = 0.14;
          if (wall) art('fracture', {x,y}, origin, 80, 0.42);
        }
      });
      break;
    }
    case 'tvs_w': {
      AudioFX.play('bell');
      shield(335, 1.5);
      const initial = hero.shield;
      art(sk.kind, origin, aim, 71, 0.45);
      later(1.1, () => {
        const absorbed = clamp(initial - hero.shield, 0, 335);
        art('fracture', hero, aim, radius, 0.42);
        area(hero, radius, e => hit(e, 1.12 + absorbed / 220));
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
          if (hit(e, 2.1)) e.slowTimer = Math.max(e.slowTimer, 1.6);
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
        area(aim, radius, e => {
          const center = distance(aim, e) <= 90;
          hit(e, center ? 5.15 : 3.1, {stun: center ? 1.2 : 0.45, noCrit: true});
        });
      };
      break;
    case 'tsdl_q': {
      AudioFX.play('ht_q');
      const paths = [-0.25, 0, 0.25].map(a => offset(origin, aim.angle + a, sk.range));
      for (const to of paths) art(sk.kind, origin, to, 20, 0.36);
      flight(origin, paths, 20, e => { if (hit(e, 1.75)) mark(e, 'petals'); });
      break;
    }
    case 'tsdl_w': {
      AudioFX.play('dd_w');
      const to = dash(aim, 0.15, 0.28);
      art(sk.kind, origin, to, 55, 0.78);
      let refund = false;
      for (const e of foes) if (onSegment(e, origin, to, 55) && hit(e, 1.08)) {
        e.slowTimer = Math.max(e.slowTimer, 1.35);
        refund = true;
      }
      if (refund) hero.cds[0] = Math.max(0, hero.cds[0] - 0.8);
      break;
    }
    case 'tsdl_e':
      AudioFX.play('ht_e');
      art(sk.kind, aim, origin, radius, 0.96);
      later(0.65, () => area(aim, radius, e => {
        if (hit(e, 1.6, {freeze: 0.88})) mark(e, 'petals', 2);
      }));
      break;
    case 'tsdl_r':
      AudioFX.play('ht_r');
      art(sk.kind, origin, aim, radius, 0.84);
      later(0.36, () => {
        let total = 0;
        area(origin, radius, e => {
          const n = stacks(e, 'petals');
          if (!hit(e, 2.55 + n * 0.95, {freeze: 0.34 * n, noCrit: true})) return;
          art('harvest', e, origin, 24, 0.48);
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
        flight(from, [to], 36, e => hit(e, power));
      };
      crescent(origin, end, 1.15);
      later(0.36, () => crescent(end, {x: hero.x, y: hero.y}, 1.3));
      break;
    }
    case 'ltt_w': {
      AudioFX.play('dd_w');
      hero.mirror = {...origin, until: world.time + 3.5};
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
      cut(origin, aim.angle, 1.85);
      if (echo) cut(echo, Math.atan2(aim.y - echo.y, aim.x - echo.x), 1.05);
      break;
    }
    case 'ltt_r':
      AudioFX.play('mdp_r');
      hero.mirror = undefined;
      for (let i = 0; i < 3; i++) later(i * 0.19, () => {
        const a = aim.angle + i * Math.PI / 3;
        const start = offset(aim, a, -radius), finish = offset(aim, a, radius);
        art(sk.kind, start, finish, 52, 0.36);
        for (const e of foes) if (onSegment(e, start, finish, 52)) hit(e, 1.43, {noCrit: true});
      });
      if (echo) later(0.58, () => {
        art(sk.kind, echo, aim, 66, 0.41);
        for (const e of foes) if (onSegment(e, echo, aim, 66)) hit(e, 1.6, {noCrit: true});
      });
      break;
  }
}
