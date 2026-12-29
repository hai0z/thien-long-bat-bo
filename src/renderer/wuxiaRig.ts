import { CHAMPIONS } from '../data/champions';
import type { ArenaId, ChampionId, Unit, Vec2, WorldState } from '../types/game';

import { technique } from './techniques';
import { drawWuxiaRig } from './martialSprite';
export { drawWuxiaRig, type RigPoseState } from './martialSprite';
/* ---- HIGH-RES BUST PORTRAIT RENDERER (VN CUTSCENES, HUD, BANTER, PVP) ---- */
export function drawPortrait(canvasEl: HTMLCanvasElement | null, charId: ChampionId, mood = 'heroic') {
  if (!canvasEl) return;
  const def = CHAMPIONS[charId] || CHAMPIONS.tieu_phong;
  const pc = canvasEl.getContext('2d');
  if (!pc) return;
  const w = canvasEl.width;
  const h = canvasEl.height;
  pc.clearRect(0, 0, w, h);

  const bg = pc.createRadialGradient(w * 0.5, h * 0.44, 6, w * 0.5, h * 0.48, Math.max(w, h) * 0.52);
  bg.addColorStop(0, def.col.aura + '48');
  bg.addColorStop(0.6, def.col.robe + '30');
  bg.addColorStop(1, 'rgba(8,10,14,0)');
  pc.fillStyle = bg;
  pc.fillRect(0, 0, w, h);

  const dir = mood === 'right' ? -1 : 1;
  pc.save();
  // Frame the face in HUD icons and include the weapon shoulder in dialogue.
  const inset = w < 160;
  const s = Math.min(w / (inset ? 39 : 59), h / (inset ? 39 : 59));
  pc.translate(w * 0.5 - dir * 2 * s, h * 0.5 + (inset ? 63 : 55) * s);
  pc.scale(s, s);
  drawWuxiaRig(pc, def, {
    time: 0.5,
    dir,
    moving: false,
    attackAnim: mood === 'fierce' ? 0.22 : 0,
    castPose: mood === 'fierce' ? 0.3 : 0,
    mood,
    portrait: true,
    isHero: true,
  });
  pc.restore();
}

export function drawBrazier(ctx: CanvasRenderingContext2D, b: Vec2, world: WorldState) {
  const flick = Math.sin(world.time * 11 + b.x) * 3;
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath();
  ctx.ellipse(4, 10, 22, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2d2722';
  ctx.strokeStyle = world.arena.rim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ff6a22';
  ctx.beginPath();
  ctx.arc(0, -2, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  const fg = ctx.createRadialGradient(0, -6, 2, 0, -6, 26 + flick);
  fg.addColorStop(0, '#fff7c2');
  fg.addColorStop(0.35, '#ff9833');
  fg.addColorStop(1, 'rgba(255,80,10,0)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.arc(0, -6, 26 + flick, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawUnit(ctx: CanvasRenderingContext2D, u: Unit, world: WorldState) {
  const col = u.def.col;
  const scale = u.scale || 1;
  const z = u.jumpZ || 0;
  const moveBob = u.moving ? Math.abs(Math.sin(world.time * 15 + u.seed)) * 4.2 : Math.sin(world.time * 3.5 + u.seed) * 1.1;

  const isStealth = !!(u.stealthTimer && u.stealthTimer > 0);
  const hiddenOnlineEnemy =
    isStealth &&
    world.pvp.active &&
    world.pvp.mode === 'online' &&
    u !== world.player &&
    !!world.player &&
    Math.hypot(u.x - world.player.x, u.y - world.player.y) > 120;

  ctx.save();
  // MỘ DUNG BÁC [W]: KHE NỨT KHÔNG GIAN — Swirling Space-Time Vortex (NO character clone!)
  if (u.spatialRift && u.spatialRift.until > world.time && !hiddenOnlineEnemy) {
    const r = u.spatialRift;
    const rem = Math.min(1, r.until - world.time);
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.globalAlpha = Math.min(1, rem * 1.4);
    ctx.globalCompositeOperation = 'lighter';
    const rg = ctx.createRadialGradient(0, 0, 4, 0, 0, 62);
    rg.addColorStop(0, 'rgba(255, 228, 158, 0.65)');
    rg.addColorStop(0.4, 'rgba(189, 138, 255, 0.42)');
    rg.addColorStop(1, 'transparent');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(0, 0, 62, 28, 0, 0, Math.PI * 2);
    ctx.fill();

    // Counter-rotating cosmic void rings
    ctx.save();
    ctx.scale(1, 0.46);
    ctx.rotate(world.time * 2.4);
    ctx.strokeStyle = '#d2a6ff';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, 50, 0, Math.PI * 2);
    ctx.stroke();
    ctx.rotate(-world.time * 5.2);
    ctx.strokeStyle = '#ffdfa4';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([9, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Vertical Glowing Space-Time Rift Tear Floating Above Floor
    const pulse = 1 + Math.sin(world.time * 9) * 0.08;
    ctx.fillStyle = 'rgba(22, 10, 46, 0.85)';
    ctx.strokeStyle = '#ffe49e';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -54 * pulse);
    ctx.quadraticCurveTo(15 * pulse, -26, 0, 2);
    ctx.quadraticCurveTo(-15 * pulse, -26, 0, -54 * pulse);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -44 * pulse);
    ctx.quadraticCurveTo(5, -26, 0, -8);
    ctx.quadraticCurveTo(-5, -26, 0, -44 * pulse);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // LÝ THU THỦY [W/R]: TƯỜNG GƯƠNG LƯU LY — Translucent Jade Crystal Prism Wall (NO character clone!)
  if (u.prismWall && u.prismWall.until > world.time && !hiddenOnlineEnemy) {
    const w = u.prismWall;
    const rem = Math.min(1, w.until - world.time);
    const blockReady = world.time >= (w.blockCd || 0);
    const h = 64;
    ctx.save();
    ctx.globalAlpha = Math.min(1, rem * 1.5);

    // Ground crystalline shadow & glow seam
    ctx.strokeStyle = blockReady ? 'rgba(117, 255, 225, 0.9)' : 'rgba(160, 210, 235, 0.65)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w.ax, w.ay);
    ctx.lineTo(w.bx, w.by);
    ctx.stroke();

    // Standing Translucent 3D Crystal Mirror Pane
    const paneGrad = ctx.createLinearGradient(w.x, w.y - h, w.x, w.y);
    paneGrad.addColorStop(0, blockReady ? 'rgba(218, 255, 250, 0.62)' : 'rgba(170, 230, 255, 0.42)');
    paneGrad.addColorStop(0.45, blockReady ? 'rgba(93, 237, 215, 0.38)' : 'rgba(120, 185, 225, 0.25)');
    paneGrad.addColorStop(1, 'rgba(255, 215, 119, 0.28)');
    ctx.fillStyle = paneGrad;
    ctx.beginPath();
    ctx.moveTo(w.ax, w.ay);
    ctx.lineTo(w.bx, w.by);
    ctx.lineTo(w.bx, w.by - h);
    ctx.lineTo(w.ax, w.ay - h);
    ctx.closePath();
    ctx.fill();

    // Faceted Crystal Shimmer Diagonal Glints inside the Prism Pane
    ctx.globalCompositeOperation = 'lighter';
    for (let f = 1; f <= 4; f++) {
      const frac = ((f * 0.23 + world.time * 0.28) % 0.88) + 0.06;
      const fx = w.ax + (w.bx - w.ax) * frac;
      const fy = w.ay + (w.by - w.ay) * frac;
      ctx.strokeStyle = f % 2 === 0 ? 'rgba(255, 255, 255, 0.7)' : 'rgba(255, 228, 138, 0.55)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(fx - 5, fy - 4);
      ctx.lineTo(fx + 6, fy - h + 6);
      ctx.stroke();
    }

    // Glowing Crystal Prism Frame Outline
    ctx.strokeStyle = blockReady ? '#dafffa' : '#96d8ff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(w.ax, w.ay);
    ctx.lineTo(w.ax, w.ay - h);
    ctx.lineTo(w.bx, w.by - h);
    ctx.lineTo(w.bx, w.by);
    ctx.stroke();

    // Twin Diamond Crystal Pillar Caps at Wall Ends + Center Prism Rune
    for (const [px, py] of [
      [w.ax, w.ay - h * 0.5],
      [w.bx, w.by - h * 0.5],
      [w.x, w.y - h * 0.52],
    ]) {
      const isCenter = px === w.x && py === w.y - h * 0.52;
      const ds = isCenter ? 11 + Math.sin(world.time * 7) * 2 : 8;
      ctx.fillStyle = isCenter ? (blockReady ? '#ffe48a' : '#75ffe1') : '#ffffff';
      ctx.beginPath();
      ctx.moveTo(px, py - ds);
      ctx.lineTo(px + ds * 0.65, py);
      ctx.lineTo(px, py + ds);
      ctx.lineTo(px - ds * 0.65, py);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.translate(u.x, u.y);

  // Truly invisible enemy in Online PvP (>120px away): only a whisper-faint shimmer!
  if (hiddenOnlineEnemy) {
    ctx.globalAlpha = 0.07;
    ctx.strokeStyle = '#64ebff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 4, 24 * scale, 12 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (isStealth) {
    ctx.globalAlpha = 0.34;
  }

  const shadowScale = Math.max(0.45, 1 - z / 320);
  ctx.fillStyle = 'rgba(0,0,0,0.52)';
  ctx.beginPath();
  ctx.ellipse(0, 6 * scale, 26 * scale * shadowScale, 13 * scale * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  if (u.team === 'player' || u.isPvp) {
    const ringCol = isStealth ? '#64ebff' : u === world.player ? col.aura : '#ff6b57';
    ctx.strokeStyle = ringCol + 'cc';
    ctx.lineWidth = 2.4;
    if (isStealth) ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.ellipse(0, 4, 27 * scale, 15 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (isStealth) ctx.setLineDash([]);

    ctx.save();
    ctx.translate(0, 4);
    ctx.rotate(u.facing);
    ctx.fillStyle = u === world.player ? col.glow : '#ff9c8a';
    ctx.beginPath();
    ctx.moveTo(33 * scale, 0);
    ctx.lineTo(25 * scale, -5.5 * scale);
    ctx.lineTo(25 * scale, 5.5 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (u.isBoss) {
    ctx.save();
    ctx.translate(0, 4);
    ctx.scale(1, 0.56);
    if (u.phase3) {
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 1 + Math.sin(world.time * 10) * 0.1;
      const g = ctx.createRadialGradient(0, 0, 14 * scale, 0, 0, 58 * scale * pulse);
      g.addColorStop(0, 'rgba(255,60,30,0.48)');
      g.addColorStop(0.65, 'rgba(255,140,30,0.22)');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 58 * scale * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.rotate(-world.time * 2.6);
      ctx.strokeStyle = '#ff4b36';
      ctx.lineWidth = 4;
      ctx.setLineDash([16, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, 46 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.rotate(world.time * 4.4);
    } else if (u.phase2) {
      ctx.rotate(-world.time * 1.6);
      ctx.strokeStyle = '#ff9d3b';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([14, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, 42 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.rotate(world.time * 2.5);
    }
    ctx.rotate(world.time * 0.9);
    ctx.strokeStyle = (u.phase3 ? '#ffcf54' : col.aura) + 'cc';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, 36 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Passive Stack Orbs
  if (u.dragonStacks > 0) {
    for (let s = 0; s < u.dragonStacks; s++) {
      const a = world.time * 3.6 + (s / 3) * Math.PI * 2;
      const ox = Math.cos(a) * (32 * scale);
      const oy = Math.sin(a) * (16 * scale) - 18;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#ffd559';
      ctx.beginPath();
      ctx.arc(ox, oy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(ox, oy, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  if (u.iceStacks > 0) {
    for (let s = 0; s < u.iceStacks; s++) {
      const a = -world.time * 2.8 + (s / Math.max(1, u.iceStacks)) * Math.PI * 2;
      const ox = Math.cos(a) * (34 * scale);
      const oy = Math.sin(a) * (17 * scale) - 18;
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(a);
      ctx.fillStyle = '#8ef5ff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(5, 0);
      ctx.lineTo(0, 7);
      ctx.lineTo(-5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
  if (u.venomStacks > 0) {
    for (let s = 0; s < u.venomStacks; s++) {
      const a = world.time * 3.2 + (s / Math.max(1, u.venomStacks)) * Math.PI * 2;
      const ox = Math.cos(a) * (35 * scale);
      const oy = Math.sin(a) * (17 * scale) - 22;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#3cf0be';
      ctx.beginPath();
      ctx.arc(ox, oy, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e2fff8';
      ctx.beginPath();
      ctx.arc(ox, oy, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  if (u.starStacks > 0) {
    for (let s = 0; s < u.starStacks; s++) {
      const a = -world.time * 3.8 + (s / 3) * Math.PI * 2;
      const ox = Math.cos(a) * (34 * scale);
      const oy = Math.sin(a) * (16 * scale) - 24;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(ox, oy);
      ctx.fillStyle = '#dbe8ff';
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(2, -2);
      ctx.lineTo(7, 0);
      ctx.lineTo(2, 2);
      ctx.lineTo(0, 7);
      ctx.lineTo(-2, 2);
      ctx.lineTo(-7, 0);
      ctx.lineTo(-2, -2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  if (u.votuongStacks && u.votuongStacks > 0) {
    for (let s = 0; s < u.votuongStacks; s++) {
      const a = world.time * 3.4 + (s / 3) * Math.PI * 2;
      const ox = Math.cos(a) * (34 * scale);
      const oy = Math.sin(a) * (16 * scale) - 24;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(ox, oy);
      ctx.fillStyle = s % 2 === 0 ? '#75ffe1' : '#ffe48a';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(5.5, 0);
      ctx.lineTo(0, 8);
      ctx.lineTo(-5.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // Flowing Verlet Silk Sash Ribbon
  if (u.ribbon && u.ribbon.length > 1) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < u.ribbon.length - 1; i++) {
      const n1 = u.ribbon[i];
      const n2 = u.ribbon[i + 1];
      const w = (1 - i / u.ribbon.length) * 5 * scale + 1;
      ctx.strokeStyle = col.inner;
      ctx.globalAlpha = (isStealth ? 0.25 : 0.78) * (1 - i / (u.ribbon.length + 1));
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(n1.x - u.x, n1.y - u.y - z - 30 * scale);
      ctx.lineTo(n2.x - u.x, n2.y - u.y - z - 30 * scale);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.translate(0, -z - moveBob);

  // Organic In-World Boss Wind-up Charge Aura
  if (u.bossWindup) {
    const wp = Math.min(1, u.bossWindup.t / Math.max(0.1, u.bossWindup.dur));
    const wCol = u.bossWindup.color || '#ff5a36';
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const r = (58 - wp * 34) * scale;
    ctx.strokeStyle = wCol;
    ctx.lineWidth = 2.5 + wp * 3.5;
    ctx.globalAlpha = 0.45 + wp * 0.55;
    ctx.beginPath();
    ctx.arc(0, -28 * scale, Math.max(8, r), 0, Math.PI * 2);
    ctx.stroke();
    if (wp > 0.65) {
      const flashG = ctx.createRadialGradient(0, -34 * scale, 2, 0, -34 * scale, 48 * scale);
      flashG.addColorStop(0, '#ffffff');
      flashG.addColorStop(0.4, wCol);
      flashG.addColorStop(1, 'transparent');
      ctx.fillStyle = flashG;
      ctx.beginPath();
      ctx.arc(0, -34 * scale, 48 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Render Cel-Shaded Vector Hero (scaled up during Du Thản Chi Giant Form!)
  const giantMult = u.giantTimer && u.giantTimer > 0 ? 1.28 : 1;
  ctx.save();
  ctx.scale(scale * giantMult, scale * giantMult);
  if ((u.faultUntil ?? 0)>world.time) {
    ctx.save();
    ctx.strokeStyle='#ffae43';ctx.lineWidth=2;
    for (const side of [-1,1]) {
      ctx.beginPath();ctx.moveTo(side*12,20);ctx.lineTo(side*3,25);ctx.lineTo(side*9,28);ctx.lineTo(0,35);ctx.stroke();
    }
    ctx.restore();
  }
  if (u.swallow || u.petals) {
    for (const mark of [u.swallow, u.petals]) {
      if (!mark || mark.until <= world.time) continue;
      const petals = mark === u.petals;
      ctx.fillStyle = petals ? '#ff82a8' : '#ba97ff';
      ctx.strokeStyle = '#fff4d4';
      ctx.lineWidth = 1;
      for (let i = 0; i < mark.count; i++) {
        ctx.save();
        ctx.translate((i - (mark.count - 1) / 2) * 14, (petals ? 24 : 36) + Math.sin(world.time * 4 + i) * 2);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-4,-4,8,8);
        ctx.strokeRect(-4,-4,8,8);
        ctx.restore();
      }
    }
  }
  technique(ctx, u);
  drawWuxiaRig(ctx, u.def, {
    time: world.time,
    seed: u.seed,
    dir: Math.cos(u.facing) >= 0 ? 1 : -1,
    moving: u.moving,
    attackAnim: u.attackAnim,
    skill: u.castPose > 0 ? u.castSkill : undefined,
    dashing: u.dashT > 0,
    airborne: u.jumpZ > 0,
    flinch: Math.min(1, u.hitFlash * 7),
    castPose: u.castPose,
    windup: u.bossWindup,
    isHero: u.team === 'player' || u.isPvp,
    isBoss: u.isBoss,
  });

  if (u.counterBuffTimer > 0) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#ffe878';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, -28, 30 + Math.sin(world.time * 18) * 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (u.hitFlash > 0) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.75, u.hitFlash * 4)})`;
    ctx.beginPath();
    ctx.ellipse(0, -33, 20, 35, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // ĐOÀN DỰ STEALTH (TÀNG HÌNH) ETHEREAL BÁT QUÁI CLOAK SHIMMER
  if (isStealth) {
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.translate(0, -30 * scale);
    ctx.globalCompositeOperation = 'lighter';
    const sg = ctx.createRadialGradient(0, 0, 12 * scale, 0, 0, 44 * scale);
    sg.addColorStop(0, 'rgba(100, 235, 255, 0.08)');
    sg.addColorStop(0.65, 'rgba(92, 245, 220, 0.28)');
    sg.addColorStop(1, 'transparent');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(0, 0, 44 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(world.time * 3.2);
    ctx.strokeStyle = '#7cf4ff';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, 35 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // TIÊU PHONG [R] LONG THẦN BỘC PHÁT & LOW-HP HÀO KHÍ BẤT KHUẤT AURA
  const tpRage = !!(u.dragonRageTimer && u.dragonRageTimer > 0);
  const tpLowHp = u.def.id === 'tieu_phong' && !u.dead && u.hp < u.maxHp * 0.65;
  if (tpRage || tpLowHp) {
    ctx.save();
    ctx.translate(0, -32 * scale);
    ctx.globalCompositeOperation = 'lighter';
    const r = (tpRage ? 52 : 42) * scale;
    const pulse = 1 + Math.sin(world.time * 12) * 0.08;
    const dg = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * pulse);
    dg.addColorStop(0, 'transparent');
    dg.addColorStop(0.65, tpRage ? 'rgba(255, 168, 38, 0.42)' : 'rgba(255, 118, 28, 0.26)');
    dg.addColorStop(1, 'transparent');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(-world.time * (tpRage ? 5.2 : 2.8));
    ctx.strokeStyle = tpRage ? '#ffe066' : '#ff8c2e';
    ctx.lineWidth = tpRage ? 3.2 : 2;
    ctx.setLineDash([16, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // DU THẢN CHI [E] DỊCH CÂN CUỒNG HUYẾT & [R] KHỔNG LỒ HÓA AURA
  if ((u.berserkTimer && u.berserkTimer > 0) || (u.giantTimer && u.giantTimer > 0)) {
    ctx.save();
    ctx.translate(0, -34 * scale);
    ctx.globalCompositeOperation = 'lighter';
    const auraR = (u.giantTimer && u.giantTimer > 0 ? 58 : 44) * scale;
    const g = ctx.createRadialGradient(0, 0, auraR * 0.35, 0, 0, auraR);
    g.addColorStop(0, 'transparent');
    g.addColorStop(0.72, u.berserkTimer && u.berserkTimer > 0 ? 'rgba(255,214,82,0.34)' : 'rgba(60,240,190,0.32)');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(world.time * 4.2);
    ctx.strokeStyle = u.berserkTimer && u.berserkTimer > 0 ? '#ffe066' : '#4cf5c8';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, auraR * 0.88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // HƯ TRÚC [E] 3 ORBITING YIN-YANG PALM ORBS (Intercepts enemy projectiles!)
  if (u.orbitOrbsTimer && u.orbitOrbsTimer > 0) {
    ctx.save();
    ctx.translate(0, -24 * scale);
    ctx.globalCompositeOperation = 'lighter';
    const orbR = 104;
    ctx.strokeStyle = 'rgba(130, 245, 232, 0.25)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, orbR, orbR * 0.62, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let k = 0; k < 3; k++) {
      const a = world.time * 4.6 + (k * Math.PI * 2) / 3;
      const ox = Math.cos(a) * orbR;
      const oy = Math.sin(a) * orbR * 0.62;
      const isYang = k % 2 === 0;
      const og = ctx.createRadialGradient(ox, oy, 2, ox, oy, 22);
      og.addColorStop(0, '#ffffff');
      og.addColorStop(0.45, isYang ? '#ff7a38' : '#58f2ff');
      og.addColorStop(1, 'transparent');
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(ox, oy, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isYang ? '#ffe28a' : '#d6feff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ox, oy, 11, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // CƯU MA TRÍ [R] MINH VƯƠNG TRANSFORMATION — 3 GIANT BLAZING DHARMA WHEELS!
  if (u.dharmaFormTimer && u.dharmaFormTimer > 0) {
    ctx.save();
    ctx.translate(0, -28 * scale);
    ctx.globalCompositeOperation = 'lighter';
    // Blazing golden radiance behind Minh Vương
    const halo = ctx.createRadialGradient(0, -14, 8, 0, -14, 68 * scale);
    halo.addColorStop(0, 'rgba(255, 244, 178, 0.55)');
    halo.addColorStop(0.55, 'rgba(255, 118, 28, 0.34)');
    halo.addColorStop(1, 'transparent');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, -14, 68 * scale, 0, Math.PI * 2);
    ctx.fill();

    // 3 Orbiting Giant Flame Dharma Wheels
    const wheelOrbit = 132;
    for (let k = 0; k < 3; k++) {
      const a = world.time * 3.4 + (k * Math.PI * 2) / 3;
      const wx = Math.cos(a) * wheelOrbit;
      const wy = Math.sin(a) * wheelOrbit * 0.66;
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(-world.time * 9 + k);
      const wg = ctx.createRadialGradient(0, 0, 4, 0, 0, 30);
      wg.addColorStop(0, '#fff7c2');
      wg.addColorStop(0.5, '#ff7d24');
      wg.addColorStop(1, 'transparent');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffdf75';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.stroke();
      for (let sp = 0; sp < 6; sp++) {
        const sa = (sp / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(sa) * 24, Math.sin(sa) * 24);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  // DU THẢN CHI [Q] LIVING FROST-VENOM TETHER CHAIN
  if (u.venomTetherTimer && u.venomTetherTimer > 0 && u.venomTetherTarget && !u.venomTetherTarget.dead) {
    const tgt = u.venomTetherTarget;
    const dx = tgt.x - u.x;
    const dy = tgt.y - u.y;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#3cf0be';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    for (let s = 1; s < 8; s++) {
      const f = s / 8;
      const wave = Math.sin(world.time * 18 + s * 1.4) * 10;
      ctx.lineTo(dx * f + wave, -24 + dy * f + wave * 0.5);
    }
    ctx.lineTo(dx, dy - 24);
    ctx.stroke();
    ctx.strokeStyle = '#e0fff8';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  }

  // Active Parry / Reflect / Shield Bubble
  if (u.parryTimer > 0) {
    ctx.save();
    ctx.translate(0, -35 * scale);
    ctx.rotate(world.time * 9);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#fff0a6';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 36 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#6cf2ff';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, 42 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  } else if (u.reflectTimer > 0 || u.shield > 0) {
    ctx.save();
    ctx.translate(0, -35 * scale);
    ctx.globalCompositeOperation = 'lighter';
    const isReflect = u.reflectTimer > 0;
    const isMdpMirror = isReflect && u.def.id === 'mo_dung_phuc';
    const isMdbMirror = isReflect && u.def.id === 'mo_dung_bac';
    const r = 43 * scale;
    const g = ctx.createRadialGradient(0, 0, r * 0.55, 0, 0, r);
    g.addColorStop(0, 'transparent');
    g.addColorStop(
      0.85,
      isMdbMirror
        ? 'rgba(196,142,255,0.62)'
        : isMdpMirror
          ? 'rgba(155,188,255,0.58)'
          : isReflect
            ? 'rgba(92,250,205,0.48)'
            : 'rgba(255,232,148,0.28)'
    );
    g.addColorStop(1, isMdbMirror ? '#ffdfa4' : isMdpMirror ? '#dceaff' : isReflect ? '#98ffe0' : '#fff0b3');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isMdbMirror ? '#d6adff' : isMdpMirror ? '#b4d0ff' : isReflect ? '#7cf7cf' : '#ffe38a';
    ctx.lineWidth = isReflect ? 3.2 : 2;
    ctx.stroke();
    if (isMdbMirror) {
      // Patriarch cosmic starlight ring orbiting the Đẩu Chuyển Tinh Di barrier
      ctx.strokeStyle = 'rgba(255, 223, 164, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 7, world.time * 4, world.time * 4 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  // Frozen Ice Crystal Encasement
  if (u.freezeTimer > 0) {
    ctx.save();
    ctx.translate(0, -32 * scale);
    ctx.fillStyle = 'rgba(120, 236, 255, 0.42)';
    ctx.strokeStyle = '#dffbff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -45 * scale);
    ctx.lineTo(24 * scale, -10 * scale);
    ctx.lineTo(18 * scale, 34 * scale);
    ctx.lineTo(-18 * scale, 34 * scale);
    ctx.lineTo(-24 * scale, -10 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

export function drawUnitOverhead(ctx: CanvasRenderingContext2D, u: Unit, world: WorldState) {
  if (world.mode === 'cutscene') return;
  const isStealth = !!(u.stealthTimer && u.stealthTimer > 0);
  if (
    isStealth &&
    world.pvp.active &&
    world.pvp.mode === 'online' &&
    u !== world.player &&
    world.player &&
    Math.hypot(u.x - world.player.x, u.y - world.player.y) > 120
  ) {
    return;
  }

  const scale = u.scale || 1;
  const z = u.jumpZ || 0;
  const bw = u.isBoss ? 96 : u.team === 'player' || u.isPvp ? 78 : 56;
  const bh = u.team === 'player' || u.isPvp ? 8 : u.isBoss ? 9 : 6;
  const bx = u.x - bw * 0.5;
  const by = u.y - z - (u.def.isMob ? 77 : 88) * scale - bh;

  ctx.save();
  if (u.team === 'player' || u.isBoss || u.isPvp) {
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = isStealth ? '#8cf6ff' : u === world.player ? '#ffefba' : '#ffb8a8';
    ctx.strokeStyle = 'rgba(0,0,0,0.88)';
    ctx.lineWidth = 3;
    ctx.strokeText(u.name, u.x, by - 5);
    ctx.fillText(u.name, u.x, by - 5);
  }

  let ccTxt = '';
  let ccCol = '#ffe47a';
  if (u.bossWindup && u.bossWindup.label) {
    ccTxt = '⚡ ' + u.bossWindup.label.toUpperCase() + '!';
    ccCol = '#ff9466';
  } else if (u.parryTimer > 0) {
    ccTxt = '☯ HÓA GIẢI';
    ccCol = '#fff099';
  } else if (u.freezeTimer > 0) {
    ccTxt = '❄ ĐÓNG BĂNG';
    ccCol = '#9cf8ff';
  } else if (u.stunTimer > 0) {
    ccTxt = '★ PHÁ GIÁP CHOÁNG';
    ccCol = '#ffe47a';
  } else if (isStealth) {
    ccTxt = `☯ ẨN THÂN • ${(u.stealthTimer || 0).toFixed(1)}s`;
    ccCol = '#84f6ff';
  } else if (u.dragonRageTimer && u.dragonRageTimer > 0) {
    ccTxt = `🔥 LONG THẦN • ${u.dragonRageTimer.toFixed(1)}s`;
    ccCol = '#ffe066';
  } else if (u.reflectTimer > 0) {
    ccTxt = u.def.id === 'mo_dung_bac' ? '🪞 ĐẨU CHUYỂN TINH DI' : u.def.id === 'mo_dung_phuc' ? '🪞 ĐẨU CHUYỂN' : '☯ PHẢN ĐÒN';
    ccCol = u.def.id === 'mo_dung_bac' ? '#ffe49e' : u.def.id === 'mo_dung_phuc' ? '#b8d4ff' : '#7ef7c8';
  }
  if (ccTxt) {
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = ccCol;
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3.2;
    ctx.strokeText(ccTxt, u.x, by - 20);
    ctx.fillText(ccTxt, u.x, by - 20);
  }

  ctx.fillStyle = 'rgba(8, 10, 14, 0.88)';
  ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);

  const totalPool = Math.max(u.maxHp, u.hp + u.shield);
  const hpW = Math.max(0, (u.hp / totalPool) * bw);
  const shW = Math.max(0, (u.shield / totalPool) * bw);

  ctx.fillStyle = u === world.player ? '#36d186' : u.isBoss ? '#e83c2c' : '#d64538';
  ctx.fillRect(bx, by, hpW, bh);

  if (shW > 0) {
    ctx.fillStyle = '#edf6ff';
    ctx.fillRect(bx + hpW, by, Math.min(bw - hpW, shW), bh);
  }

  const ticks = Math.floor(u.maxHp / 500);
  if (ticks >= 1 && ticks <= 12) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    for (let t = 1; t <= ticks; t++) {
      const tx = bx + ((t * 500) / totalPool) * bw;
      if (tx < bx + bw - 2) ctx.fillRect(tx, by, 1, bh);
    }
  }

  ctx.strokeStyle = 'rgba(240, 200, 110, 0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx - 0.5, by - 0.5, bw + 1, bh + 1);

  if (u.team === 'player') {
    ctx.fillStyle = '#090d14';
    ctx.fillRect(bx, by + bh + 1, bw, 3);
    ctx.fillStyle = '#52caff';
    ctx.fillRect(bx, by + bh + 1, bw * Math.max(0, u.qi / u.maxQi), 3);
  }
  ctx.restore();
}

/* ---- PAINTED CINEMATIC VISUAL NOVEL CHAPTER BACKDROPS ---- */
export function drawVNBackdrop(canvasEl: HTMLCanvasElement | null, arenaId: ArenaId, t = 0) {
  if (!canvasEl) return;
  const tw = canvasEl.clientWidth || 1280;
  const thPx = canvasEl.clientHeight || 720;
  if (canvasEl.width !== tw) canvasEl.width = tw;
  if (canvasEl.height !== thPx) canvasEl.height = thPx;
  const w = canvasEl.width;
  const h = canvasEl.height;
  const c = canvasEl.getContext('2d');
  if (!c) return;

  const themes: Record<
    ArenaId,
    { sky1: string; sky2: string; sky3: string; mt: string; accent: string; moon: string; pCol: string }
  > = {
    tianlong: { sky1: '#1c120d', sky2: '#5c2d17', sky3: '#c77a34', mt: '#26140d', accent: '#ffe182', moon: '#fff0be', pCol: '#ffd87a' },
    juxian: { sky1: '#1a0a09', sky2: '#6b1810', sky3: '#d14c22', mt: '#260c0a', accent: '#ff8a47', moon: '#ffbd75', pCol: '#ff7033' },
    leigu: { sky1: '#071416', sky2: '#123b3b', sky3: '#266d62', mt: '#091f20', accent: '#6cf2d0', moon: '#d6fff4', pCol: '#7ef7d6' },
    shaolin: { sky1: '#180d0b', sky2: '#5e2418', sky3: '#b85c28', mt: '#24110c', accent: '#ffcf5c', moon: '#ffe49e', pCol: '#ffbe54' },
    cangjing: { sky1: '#140c16', sky2: '#3f1e30', sky3: '#8f3a2e', mt: '#1d101b', accent: '#ff9659', moon: '#ffd9b3', pCol: '#ff6e42' },
    yanmen: { sky1: '#0a121d', sky2: '#1c324a', sky3: '#4a6e8c', mt: '#111f2e', accent: '#a8dcff', moon: '#eaf6ff', pCol: '#ffffff' },
  };
  const th = themes[arenaId] || themes.shaolin;

  const sg = c.createLinearGradient(0, 0, 0, h);
  sg.addColorStop(0, th.sky1);
  sg.addColorStop(0.55, th.sky2);
  sg.addColorStop(1, th.sky3);
  c.fillStyle = sg;
  c.fillRect(0, 0, w, h);

  const mx = w * 0.5;
  const my = h * 0.34;
  const mg = c.createRadialGradient(mx, my, 10, mx, my, h * 0.42);
  mg.addColorStop(0, th.moon + 'cc');
  mg.addColorStop(0.28, th.accent + '44');
  mg.addColorStop(1, 'transparent');
  c.fillStyle = mg;
  c.fillRect(0, 0, w, h);
  c.fillStyle = th.moon;
  c.beginPath();
  c.arc(mx, my, Math.min(w, h) * 0.11, 0, Math.PI * 2);
  c.fill();

  for (let layer = 0; layer < 3; layer++) {
    c.fillStyle = layer === 0 ? th.mt + '88' : layer === 1 ? th.mt + 'cc' : '#0b0c10';
    c.beginPath();
    const baseY = h * (0.56 + layer * 0.11);
    c.moveTo(0, h);
    for (let x = 0; x <= w + 40; x += 40) {
      const ridge =
        Math.sin(x * (0.0035 + layer * 0.002) + layer * 2.1) * (65 - layer * 14) +
        Math.cos(x * 0.009 + layer) * (24 - layer * 5);
      c.lineTo(x, baseY + ridge);
    }
    c.lineTo(w, h);
    c.closePath();
    c.fill();
  }

  c.save();
  c.fillStyle = '#090a0e';
  c.strokeStyle = th.accent + '55';
  c.lineWidth = 1.6;
  if (arenaId === 'tianlong' || arenaId === 'shaolin' || arenaId === 'cangjing') {
    for (let tier = 0; tier < 3; tier++) {
      const twRoof = 240 - tier * 56;
      const ty = h * 0.56 - tier * 52;
      c.beginPath();
      c.moveTo(mx - twRoof * 0.62, ty);
      c.quadraticCurveTo(mx, ty - 26, mx + twRoof * 0.62, ty);
      c.lineTo(mx + twRoof * 0.44, ty + 16);
      c.lineTo(mx - twRoof * 0.44, ty + 16);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillRect(mx - twRoof * 0.34, ty + 16, twRoof * 0.68, 36);
    }
    c.fillStyle = '#ffcf5c';
    [-78, 78].forEach((lx) => {
      c.beginPath();
      c.arc(mx + lx, h * 0.59, 6 + Math.sin(t * 4 + lx) * 1.2, 0, Math.PI * 2);
      c.fill();
    });
  } else if (arenaId === 'yanmen') {
    const gy = h * 0.62;
    c.fillRect(0, gy, w, h - gy);
    for (let x = 0; x < w; x += 48) c.fillRect(x, gy - 18, 28, 18);
    c.strokeRect(0, gy, w, 2);
  } else if (arenaId === 'leigu') {
    c.save();
    c.translate(mx, h * 0.66);
    c.scale(1, 0.36);
    c.strokeStyle = 'rgba(124,247,214,0.35)';
    c.lineWidth = 2;
    for (let g = -4; g <= 4; g++) {
      c.beginPath();
      c.moveTo(g * 36, -144);
      c.lineTo(g * 36, 144);
      c.stroke();
      c.beginPath();
      c.moveTo(-144, g * 36);
      c.lineTo(144, g * 36);
      c.stroke();
    }
    c.restore();
  } else if (arenaId === 'juxian') {
    [-260, -130, 130, 260].forEach((px) => {
      c.fillStyle = '#140807';
      c.fillRect(mx + px - 12, h * 0.16, 24, h * 0.62);
    });
  }
  c.restore();

  c.save();
  for (let i = 0; i < 36; i++) {
    const seed = i * 97.3;
    const px =
      (((seed * 17 + t * (arenaId === 'yanmen' ? -55 : 22) * (0.6 + (i % 4) * 0.25)) % (w + 40)) + (w + 40)) %
        (w + 40) -
      20;
    const dirY = arenaId === 'juxian' || arenaId === 'shaolin' ? -1 : 1;
    const py =
      (((seed * 23 + t * dirY * (28 + (i % 5) * 14)) % (h + 40)) + (h + 40)) % (h + 40) - 20;
    c.globalAlpha = 0.25 + (i % 5) * 0.12;
    c.fillStyle = th.pCol;
    c.beginPath();
    c.arc(px, py, 1.6 + (i % 3) * 1.1, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}
