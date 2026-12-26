import type { WorldState } from '../types/game';

export function drawMinimap(
  canvas: HTMLCanvasElement | null,
  world: WorldState,
  viewW: number,
  viewH: number
) {
  if (!canvas || world.mode !== 'play') return;
  const mctx = canvas.getContext('2d');
  if (!mctx) return;
  const mw = canvas.width;
  const mh = canvas.height;
  const sx = mw / world.arena.w;
  const sy = mh / world.arena.h;

  mctx.clearRect(0, 0, mw, mh);
  mctx.fillStyle = world.arena.bg;
  mctx.fillRect(0, 0, mw, mh);

  mctx.fillStyle = world.arena.tileA;
  mctx.strokeStyle = world.arena.rim + '88';
  mctx.lineWidth = 1.5;
  mctx.fillRect(76 * sx, 76 * sy, (world.arena.w - 152) * sx, (world.arena.h - 152) * sy);
  mctx.strokeRect(76 * sx, 76 * sy, (world.arena.w - 152) * sx, (world.arena.h - 152) * sy);

  mctx.strokeStyle = world.arena.rim + '44';
  mctx.beginPath();
  mctx.arc(mw * 0.5, mh * 0.5, 16, 0, Math.PI * 2);
  mctx.stroke();

  if (world.showBossTelegraphs) {
    for (let i = 0; i < world.telegraphs.length; i++) {
      const tg = world.telegraphs[i];
      if (tg.team === 'enemy' && tg.shape === 'circle' && tg.radius) {
        mctx.fillStyle = 'rgba(255,60,40,0.38)';
        mctx.beginPath();
        mctx.arc(tg.x * sx, tg.y * sy, Math.max(3, tg.radius * sx), 0, Math.PI * 2);
        mctx.fill();
      }
    }
  }

  for (let i = 0; i < world.enemies.length; i++) {
    const e = world.enemies[i];
    if (e.dead) continue;
    mctx.fillStyle = e.isBoss ? '#ffae38' : '#ff4c3d';
    mctx.beginPath();
    mctx.arc(e.x * sx, e.y * sy, e.isBoss || e.isPvp ? 5 : 2.8, 0, Math.PI * 2);
    mctx.fill();
    if (e.isBoss || e.isPvp) {
      mctx.strokeStyle = '#ff3824';
      mctx.lineWidth = 1.5;
      mctx.stroke();
    }
  }

  if (world.player && !world.player.dead) {
    mctx.fillStyle = '#4ef5a6';
    mctx.beginPath();
    mctx.arc(world.player.x * sx, world.player.y * sy, 4.2, 0, Math.PI * 2);
    mctx.fill();
    mctx.strokeStyle = '#ffffff';
    mctx.lineWidth = 1.2;
    mctx.stroke();
  }

  const halfW = (viewW * 0.5) / world.cam.zoom;
  const halfH = (viewH * 0.5) / world.cam.zoom;
  mctx.strokeStyle = 'rgba(255, 240, 190, 0.55)';
  mctx.lineWidth = 1;
  mctx.strokeRect((world.cam.x - halfW) * sx, (world.cam.y - halfH) * sy, halfW * 2 * sx, halfH * 2 * sy);
}
