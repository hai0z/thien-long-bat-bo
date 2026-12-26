import type { ArenaDef, Vec2 } from '../types/game';

export function buildArenaFloorCanvas(arena: ArenaDef): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = arena.w;
  off.height = arena.h;
  const c = off.getContext('2d')!;
  const W = arena.w;
  const H = arena.h;
  const pad = 76;

  c.fillStyle = arena.bg;
  c.fillRect(0, 0, W, H);

  c.save();
  c.beginPath();
  c.roundRect(pad, pad, W - pad * 2, H - pad * 2, 24);
  c.clip();

  const ts = 92;
  for (let gy = pad; gy < H - pad; gy += ts) {
    for (let gx = pad; gx < W - pad; gx += ts) {
      const ix = Math.floor(gx / ts);
      const iy = Math.floor(gy / ts);
      const checker = (ix + iy) % 2 === 0;
      c.fillStyle = checker ? arena.tileA : arena.tileB;
      c.fillRect(gx, gy, ts, ts);

      c.strokeStyle = 'rgba(0,0,0,0.34)';
      c.lineWidth = 2;
      c.strokeRect(gx + 1, gy + 1, ts - 2, ts - 2);
      c.strokeStyle = 'rgba(255,235,195,0.035)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(gx + 3, gy + ts - 3);
      c.lineTo(gx + 3, gy + 3);
      c.lineTo(gx + ts - 3, gy + 3);
      c.stroke();

      const hsh = ((ix * 73856093) ^ (iy * 19349663)) & 255;
      if (hsh < 44) {
        c.strokeStyle = 'rgba(0,0,0,0.28)';
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(gx + 18 + (hsh % 30), gy + 14);
        c.lineTo(gx + 40 + (hsh % 25), gy + 48);
        c.lineTo(gx + 26 + (hsh % 35), gy + 74);
        c.stroke();
      }
    }
  }

  const rg = c.createRadialGradient(W * 0.5, H * 0.5, 60, W * 0.5, H * 0.5, W * 0.55);
  rg.addColorStop(0, 'rgba(255,220,150,0.075)');
  rg.addColorStop(0.6, 'rgba(0,0,0,0)');
  rg.addColorStop(1, 'rgba(0,0,0,0.48)');
  c.fillStyle = rg;
  c.fillRect(pad, pad, W - pad * 2, H - pad * 2);

  c.fillStyle = 'rgba(255, 224, 160, 0.045)';
  c.fillRect(W * 0.5 - 70, pad, 140, H - pad * 2);
  c.fillRect(pad, H * 0.5 - 70, W - pad * 2, 140);

  const cx = W * 0.5;
  const cy = H * 0.5;
  c.save();
  c.translate(cx, cy);
  [275, 245, 196, 130].forEach((r, i) => {
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.strokeStyle = i % 2 === 0 ? arena.rim + '55' : 'rgba(255,235,190,0.16)';
    c.lineWidth = i === 0 ? 4 : 2;
    c.stroke();
  });

  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    c.save();
    c.rotate(a);
    c.strokeStyle = arena.rim + '36';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(132, 0);
    c.lineTo(244, 0);
    c.stroke();
    c.fillStyle = arena.rim + '45';
    for (let b = 0; b < 3; b++) {
      const bx = 205 + b * 11;
      const split = ((i >> b) & 1) === 1;
      if (split) {
        c.fillRect(bx, -22, 5, 18);
        c.fillRect(bx, 4, 5, 18);
      } else {
        c.fillRect(bx, -22, 5, 44);
      }
    }
    c.restore();
  }

  c.globalAlpha = 0.14;
  c.fillStyle = arena.rim;
  c.beginPath();
  c.arc(0, 0, 126, -Math.PI * 0.5, Math.PI * 0.5);
  c.arc(0, 63, 63, Math.PI * 0.5, -Math.PI * 0.5, true);
  c.arc(0, -63, 63, Math.PI * 0.5, -Math.PI * 0.5, false);
  c.closePath();
  c.fill();
  c.globalAlpha = 1;

  c.font = 'bold 92px "Palatino Linotype", Georgia, serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = arena.rim + '22';
  c.fillText(arena.emblem, 0, 4);
  c.strokeStyle = arena.rim + '44';
  c.lineWidth = 1.5;
  c.strokeText(arena.emblem, 0, 4);
  c.restore();

  c.restore();

  c.strokeStyle = arena.rim + 'aa';
  c.lineWidth = 5;
  c.beginPath();
  c.roundRect(pad, pad, W - pad * 2, H - pad * 2, 24);
  c.stroke();

  c.strokeStyle = 'rgba(255,244,210,0.22)';
  c.lineWidth = 1.5;
  c.beginPath();
  c.roundRect(pad + 10, pad + 10, W - pad * 2 - 20, H - pad * 2 - 20, 18);
  c.stroke();

  const corners = [
    [pad + 26, pad + 26],
    [W - pad - 26, pad + 26],
    [pad + 26, H - pad - 26],
    [W - pad - 26, H - pad - 26],
  ];
  corners.forEach(([x, y]) => {
    c.beginPath();
    c.arc(x, y, 22, 0, Math.PI * 2);
    c.fillStyle = '#151210';
    c.fill();
    c.strokeStyle = arena.rim;
    c.lineWidth = 3;
    c.stroke();
  });

  return off;
}

export function getBrazierPositions(arena: ArenaDef): Vec2[] {
  const pad = 76;
  return [
    { x: pad + 26, y: pad + 26 },
    { x: arena.w * 0.5, y: pad + 14 },
    { x: arena.w - pad - 26, y: pad + 26 },
    { x: arena.w - pad - 14, y: arena.h * 0.5 },
    { x: arena.w - pad - 26, y: arena.h - pad - 26 },
    { x: arena.w * 0.5, y: arena.h - pad - 14 },
    { x: pad + 26, y: arena.h - pad - 26 },
    { x: pad + 14, y: arena.h * 0.5 },
  ];
}
