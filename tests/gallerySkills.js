// Run from the project root with the esbuild CLI installed by Vite:
// npx esbuild tests/gallerySkills.js --bundle --platform=node --outfile=node_modules/.cache/gallery.cjs
// node node_modules/.cache/gallery.cjs
import assert from 'node:assert/strict';
import { AudioFX } from '../src/audio/AudioFX';
import { GALLERY_IDS } from '../src/data/champions';
import { loadSave } from '../src/engine/save';
import { createUnit, createInitialWorld } from '../src/engine/world';
import { castSkill } from '../src/engine/skills';
import { stepUnitPhysics, updateEffectsAndParticles, updateProjectiles } from '../src/engine/simulation';

AudioFX.play = () => {};
Math.random = () => 0.55;
const save = loadSave();
const cb = { onAnnounce() {}, onPvpRoundKO() {} };

function duel(id, flip, d = 180) {
  const world = createInitialWorld();
  world.mode = 'play';
  world.pvp.active = true;
  const hero = createUnit(world, save, id, flip ? 'enemy' : 'player', 650, 490, {isPvp: true,uid:'hero'});
  const foe = createUnit(world, save, 'tieu_phong', flip ? 'player' : 'enemy', 650+d,490,{isPvp:true,uid:'target'});
  world.player = flip ? foe : hero;
  world.enemies = [flip ? hero : foe];
  const cast = (index, at = foe) => castSkill({world, save, cb}, hero, index, false, at);
  function tick(frames) {
    for(let f=0;f<frames;f++){
      const dt = 1/60;
      world.time += dt;
      for(let i=world.delayedActions.length-1;i>=0;i--){
        const action = world.delayedActions[i];
        action.t -= dt;
        if(action.t <= 0){world.delayedActions.splice(i,1); action.fn();}
      }
      for(const unit of [hero,foe]) stepUnitPhysics(world,save,unit,dt);
      updateEffectsAndParticles(world,dt);
    }
  }
  return {world,hero,foe,cast,tick};
}
for (const id of GALLERY_IDS) for(let i=0;i<4;i++){
  const result = [false,true].map(flip=>{
    const {hero,foe,cast,tick,world} = duel(id,flip,i===1?95:180);
    assert(cast(i));
    assert(!cast(i),'cooldown');
    tick(14);
    assert(world.effects.some(e=>e.kind==='art'),id+' '+i);
    tick(230);
    assert.equal(world.delayedActions.length,0);
    assert(foe.hp < foe.maxHp,id+' '+i);
    if(id==='ly_thu_thuy' && i===1) assert(hero.mirror && hero.mirror.until > world.time);
    const dodge=duel(id,flip);
    dodge.foe.invulnTimer=2;
    assert(dodge.cast(i));
    dodge.tick(105);
    assert.equal(dodge.foe.hp,dodge.foe.maxHp);
    assert(!dodge.foe.swallow && !dodge.foe.petals);
    return [foe.hp,hero.hp,hero.qi,hero.x,foe.x];
  });
  assert.deepEqual(result[0],result[1]);
}
for (const flip of [false,true]) {
  const a=duel('mo_dung_bac',flip);
  a.cast(2);a.tick(25);a.cast(0);
  assert.equal(a.foe.swallow.count,2);
  a.cast(3);a.tick(44);
  assert(!a.foe.swallow && a.hero.cds[0] === 0);
  const b=duel('tieu_vien_son',flip);
  b.hero.x=b.world.arena.w-310;
  b.foe.x=b.world.arena.w-135;
  b.cast(0);b.tick(22);
  assert(b.foe.stunTimer>0 && b.foe.x<=b.world.arena.w-95);
  const c=duel('thien_son_dong_lao',flip);
  c.cast(0);c.tick(24);
  assert.equal(c.foe.petals.count,1);
  c.cast(2);c.tick(42);
  assert.equal(c.foe.petals.count,3);
  c.hero.hp-=200;
  c.cast(3);c.tick(30);
  assert(!c.foe.petals && c.hero.hp>=c.hero.maxHp-110 && c.foe.freezeTimer>0);
  const d=duel('ly_thu_thuy',flip);
  d.cast(1,{x:930,y:490});d.tick(13);
  d.cast(2);
  assert(d.foe.stunTimer>0);
  d.cast(3);d.tick(40);
  assert(!d.hero.mirror && d.hero.cds[1] < 3.5);
}
console.log('16 arts: damage, dodge, cooldown, P1/P2 symmetry and 4 combos passed.');

for(const flip of [false,true]){
  for(const id of GALLERY_IDS){
    const c=duel(id,flip)
    c.hero.stunTimer=c.hero.freezeTimer=c.hero.pullT=0.5
    assert(!c.cast(0))
    assert(c.cast(1))
    assert(!c.hero.freezeTimer && !c.hero.stunTimer && !c.hero.pullT)
    assert(!c.cast(1))
  }
  const m=duel('mo_dung_bac',flip,140)
  m.cast(1,{x:m.hero.x-150,y:m.hero.y});m.tick(16);m.cast(0)
  assert.equal(m.world.effects.filter(e=>e.text==='mdb_q').length,2)
  assert.equal(m.foe.swallow.count, 3)
  const t=duel('tieu_vien_son',flip)
  t.cast(2);t.tick(23)
  assert(t.foe.faultUntil>t.world.time)
  t.cast(0);t.tick(18)
  assert.equal(t.foe.faultUntil,0)
  assert(t.hero.shield>0 && t.hero.cds[2]<3)
  const f=duel('thien_son_dong_lao',flip)
  f.cast(2);f.tick(18);f.cast(0);f.tick(25);f.cast(1)
  assert.equal(f.hero.cds[0],0)
  assert(f.hero.orchard && f.hero.cds[2]<6)
  const l=duel('ly_thu_thuy',flip)
  l.cast(0);l.tick(9);l.cast(1)
  assert.equal(l.world.effects.filter(e=>e.text==='ltt_q').length,2)
  assert(l.hero.cds[0]<2)

  // Mộ Dung Bác [R Ultimate] Đẩu Chuyển Tinh Di: reflects even enemy ULTIMATE projectiles off Star Field as homing bolts & applies Yến Ấn!
  const r=duel('mo_dung_bac',flip,320)
  r.cast(3, {x: r.hero.x + 120, y: r.hero.y})
  assert(r.hero.reflectTimer >= 1.7 && r.hero.starField)
  const ultProj = {
    kind:'dragon_ult', isUlt:true, team:r.foe.team, owner:r.foe,
    x:r.hero.starField.x+110, y:r.hero.starField.y,
    vx:-520, vy:0, radius:20, dmg:200, color:'#ff5238',
    t:0, life:1.6, hitSet:new Set(),
  }
  r.world.projectiles.push(ultProj)
  for(let f=0;f<20;f++){
    r.tick(1)
    updateProjectiles(r.world,save,cb,1/60)
  }
  assert(ultProj.reflected && ultProj.homing === r.foe, 'Ultimate Đẩu Chuyển Tinh Di must reflect & home enemy ultimate projectile')
  assert(r.foe.hp < r.foe.maxHp, 'Ultimate Đẩu Chuyển Tinh Di reflected projectile must damage foe')
  assert(r.foe.swallow && r.foe.swallow.count >= 1, 'Ultimate Đẩu Chuyển Tinh Di reflected hit must apply Yến Ấn')
  const hpAfterReflect = r.foe.hp
  for(let f=0;f<35;f++){
    r.tick(1)
    updateProjectiles(r.world,save,cb,1/60)
  }
  assert(r.foe.hp < hpAfterReflect && !r.foe.swallow, 'Ultimate Đẩu Chuyển Tinh Di Wave 1 must detonate and consume reflected Yến Ấn')
}
console.log('Branch combos, Ultimate Đẩu Chuyển Tinh Di and defensive timing passed.')
