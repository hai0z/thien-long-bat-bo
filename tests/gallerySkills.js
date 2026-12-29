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
      updateProjectiles(world,save,cb,dt);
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
    if(id==='mo_dung_bac' && i===1) assert(hero.spatialRift && hero.spatialRift.until > world.time);
    if(id==='ly_thu_thuy' && i===1) assert(hero.prismWall && hero.prismWall.until > world.time);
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
  // Mộ Dung Bác: E (1 stack) -> Q (Cross-Star -> 3 stacks + detonation) -> R (consumes Yến Ấn & resets Q!)
  const a=duel('mo_dung_bac',flip);
  a.cast(2);a.tick(25);a.cast(0);
  assert.equal(a.foe.swallow.count,3);
  assert(a.world.effects.some(e=>e.text==='cross_star'),'MDB Q must unleash Cross-Star counter slash on marked foe');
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

  // Lý Thu Thủy: W erects Prism Wall -> E shatters Prism Wall (stun + W refund) -> R 6-Mirror Cage spawns fresh Prism Wall!
  const d=duel('ly_thu_thuy',flip,220);
  d.cast(1,{x:d.hero.x+70,y:d.hero.y-60});d.tick(13);
  assert(d.hero.prismWall && d.hero.prismWall.until > d.world.time,'LTT W must erect Crystal Prism Wall');
  d.cast(2);
  assert(!d.hero.prismWall,'LTT E intersecting Prism Wall must shatter it');
  assert(d.foe.stunTimer>0,'LTT E Prism Shatter must stun foe');
  assert(d.hero.cds[1] < 5.2,'LTT E Prism Shatter must refund W cooldown');
  d.cast(3);d.tick(45);
  assert(d.world.effects.some(e=>e.text==='prism_cage'),'LTT R must summon 6-Mirror Hexagonal Prism Cage');
  assert(d.hero.prismWall && d.hero.prismWall.until > d.world.time,'LTT R final shatter must leave fresh Prism Wall');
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

  // Mộ Dung Bác: W Spatial-Swap pulls foe straight into Spatial Rift + E collapses Rift!
  const m=duel('mo_dung_bac',flip,150)
  const mOriginX = m.hero.x
  const mFoeStartX = m.foe.x
  m.cast(1,{x:m.foe.x+80,y:m.hero.y})
  m.tick(12)
  assert(m.hero.spatialRift && m.hero.spatialRift.until > m.world.time,'MDB W must open Spatial Rift')
  assert(m.foe.x < mFoeStartX - 60 && Math.abs(m.foe.x - mOriginX) < 30,'MDB W must spatially swap foe straight to origin rift')
  m.cast(2,{x:mOriginX,y:m.hero.y})
  m.tick(20)
  assert(!m.hero.spatialRift,'MDB E overlapping Spatial Rift must collapse it for Càn Khôn Đại Chấn')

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

  // Lý Thu Thủy: W Prism Wall blocks incoming enemy projectile & fires counter shard + Q passing through Prism Wall REFRACTS & DUPLICATES!
  const l=duel('ly_thu_thuy',flip,260)
  l.cast(1,{x:l.hero.x+95,y:l.hero.y-40})
  l.tick(12)
  assert(l.hero.prismWall,'LTT W must erect Prism Wall')
  const enemyOrb = {
    kind:'aa_bolt', team:l.foe.team, owner:l.foe,
    x:l.foe.x-30, y:l.foe.y, vx:-720, vy:0,
    radius:16, dmg:140, color:'#ff5238', t:0, life:1.2, hitSet:new Set(),
  }
  l.world.projectiles.push(enemyOrb)
  const foeHpBeforeBlock = l.foe.hp
  l.tick(25)
  assert(l.foe.hp < foeHpBeforeBlock,'LTT Prism Wall must block enemy projectile and counter-fire jade shard hitting shooter')
  const wCdBeforeRefract = l.hero.cds[1]
  l.cast(0)
  l.tick(16)
  assert(l.world.projectiles.some(p=>p.kind==='jade_crescent' && p.prismRefracted),'LTT Q passing through Prism Wall must refract & duplicate')
  assert(l.hero.cds[1] < wCdBeforeRefract - 0.5,'LTT Q refraction must refund W cooldown')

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
  r.tick(20)
  assert(ultProj.reflected && ultProj.homing === r.foe, 'Ultimate Đẩu Chuyển Tinh Di must reflect & home enemy ultimate projectile')
  assert(r.foe.hp < r.foe.maxHp, 'Ultimate Đẩu Chuyển Tinh Di reflected projectile must damage foe')
  assert(r.foe.swallow && r.foe.swallow.count >= 1, 'Ultimate Đẩu Chuyển Tinh Di reflected hit must apply Yến Ấn')
  const hpAfterReflect = r.foe.hp
  r.tick(35)
  assert(r.foe.hp < hpAfterReflect && !r.foe.swallow, 'Ultimate Đẩu Chuyển Tinh Di Wave 1 must detonate and consume reflected Yến Ấn')
}
console.log('Zero-clone Spatial-Swap, Crystal Prism Wall, Ultimate Đẩu Chuyển Tinh Di and symmetry tests passed!')
