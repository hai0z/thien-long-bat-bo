// Seeded 1v1 simulation. Use the same inputs for baseline and candidate builds.
import {createInitialWorld,createUnit} from '../src/engine/world'
import {castSkill,castFlash,castHeal} from '../src/engine/skills'
import {performBasicAttack} from '../src/engine/combat'
import {stepUnitPhysics,stepUnitActiveAbilities,updateProjectiles,updateDecals,updateTelegraphs,updateEffectsAndParticles} from '../src/engine/simulation'
import {loadSave} from '../src/engine/save'
import {AudioFX} from '../src/audio/AudioFX'
import {PLAYABLE_HERO_IDS as ids} from '../src/data/champions'
AudioFX.play=()=>{}
let seed=1
Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const save=loadSave(),cb={onAnnounce(){},onPvpRoundKO(){}}
const plans=[
  [2,1,3,0],[2,3,0,1],[2,1,0,3],[3,2,0,1],[2,3,1,0],[2,1,3,0],
  [2,0,3,1],[1,2,0,3],[2,0,1,3],[0,1,2,3]
]
const dt=1/60
function fight(i,j,n) {
  seed=19+n*37
  const world=createInitialWorld(), c={world,save,cb}
  world.mode='play'
  world.pvp.active=true
  const d0=[120,300,500][n%3],cx=world.arena.w/2
  const a=world.player=createUnit(world,save,ids[i],'player',cx-d0/2,550,{isPvp:true})
  const b=createUnit(world,save,ids[j],'enemy',cx+d0/2,550,{isPvp:true})
  world.enemies.push(b)
  world.pvp.p1Unit=a;world.pvp.p2Unit=b
  a.cds[3]=b.cds[3]=6
  function act(u,v,id,k){
    u.vx=u.vy=0
    if(u.dead||v.dead||u.jumpT||u.dashT)return
    if(u.pullT||u.stunTimer||u.freezeTimer){
      if(n%2===1 && !u.cds[1] && k%8===0)castSkill(c,u,1,false,v)
      return
    }
    const dx=v.x-u.x,dy=v.y-u.y,d=Math.hypot(dx,dy)||1
    const blind=v.stealthTimer>0&&d>120
    const range=u.range*(n%4===0?0.62:1.02)
    const walk=d>range+14?1:d<range-24&&n%4!==1?-1:0
    const strafe=n%4>=2?Math.sin(k/16+id)*0.78:0
    const speed=u.speed*(u.slowTimer&&!u.unstoppableTimer?0.72:1)*(u.speedBoostTimer||u.berserkTimer||u.stealthTimer?1.35:1)*(u.dharmaFormTimer?1.28:1)*(u.dragonRageTimer?1.25:1)
    const scale=speed/d/Math.max(1,Math.hypot(walk,strafe))
    u.vx=(dx*walk-dy*strafe)*scale
    u.vy=(dy*walk+dx*strafe)*scale
    if(!blind&&!u.aaTimer&&!u.stealthTimer&&d<=u.range+v.radius+16)performBasicAttack(world,save,cb,u,v)
    if((k+(n*7+id*3)%12)%(11+(n*3+id*7)%13)!==0||v.dead)return
    if(n%3!==0&&u.hp<u.maxHp*0.49&&!u.healCd)castHeal(c,u)
    if(n%2&&v.castSkill==='R'&&v.castPose>0.16&&!u.flashCd){
      castFlash(c,u,{x:u.x-dy/d*265,y:u.y+dx/d*265});return
    }
    if(blind)return
    if (n%4===3 && u.range>200 && d<155 && !u.flashCd) {
      castFlash(c,u,{x:u.x-dx/d*290,y:u.y-dy/d*290});return
    }
    if (n%4===2 && d>320 && u.range<200 && !u.flashCd) {
      castFlash(c,u,v);return
    }
    const order=n%3===0?[3,0,1,2]:plans[id]
    for(const idx of order){
      if(u.cds[idx]>0)continue
      const sk=u.def.skills[idx]
      let reach=sk.range
      if(sk.aim==='self')reach=Math.max(reach,320)
      if(idx===1&&[1,6].includes(id))reach=175
      if(idx===1&&id===7)reach=360
      if(idx===3&&id===8)reach=410
      if(d>reach+12)continue
      let aim=v
      if((id===1||id===6)&&idx===1)aim={x:u.x-dx/d*275,y:u.y-dy/d*275}
      if(id===9&&idx===1)aim={x:v.x+dx/d*78,y:v.y+dy/d*78}
      if(castSkill(c,u,idx,false,aim))return
    }
  }
  for(let k=0;k<60*35&&!a.dead&&!b.dead;k++){
    world.time+=dt
    for(let m=world.delayedActions.length-1;m>=0;m--){
      const action=world.delayedActions[m]
      if((action.t-=dt)<=0){world.delayedActions.splice(m,1);action.fn()}
    }
    if(n%2)act(a,b,i,k)
    act(b,a,j,k)
    if(!(n%2))act(a,b,i,k)
    for(const u of [a,b]){
      stepUnitPhysics(world,save,u,dt)
      stepUnitActiveAbilities(world,save,cb,u,dt)
    }
    const dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy)||1
    if(!a.jumpT&&!b.jumpT&&!a.dashT&&!b.dashT&&d<(a.radius+b.radius)*0.82){
      const f=((a.radius+b.radius)*0.82-d)/d/2
      a.x+=dx*f;a.y+=dy*f;b.x-=dx*f;b.y-=dy*f
    }
    updateProjectiles(world,save,cb,dt)
    updateTelegraphs(world,dt)
    updateDecals(world,save,cb,dt)
    world.particles.length=world.floaters.length=0
    updateEffectsAndParticles(world,dt)
  }
  return a.hp/a.maxHp-b.hp/b.maxHp
}
const N=Number(process.argv[2]||12),start=Number(process.argv[3]||0)
for(let i=Number(process.argv[4]??6);i<10;i++){
  let sum=0,margin=0
  const list=[]
  for(let j=0;j<Number(process.argv[5]??6);j++){
    if(i===j){list.push("-");continue}
    let wins=0
    for(let n=start;n<start+N;n++)for(const flip of [false,true]){
      const m=flip?-fight(j,i,n):fight(i,j,n)
      if(!Number.isFinite(m))throw Error('Invalid result')
      margin+=m
      wins+=m>0?1:m===0?0.5:0
    }
    sum+=wins
    list.push(Math.round(wins*50/N))
  }
  const rounds=2*N*list.filter(v=>v!=="-").length
  console.log(ids[i],list.join(' '),'overall',+(sum*100/rounds).toFixed(1),'HP',+(margin*100/rounds).toFixed(1))
}
