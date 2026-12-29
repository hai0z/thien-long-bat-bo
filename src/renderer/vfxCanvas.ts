import { drawArt } from './skillArt';
import { dragonHead, impact, wake } from './techniques';
import { CHAMPIONS, SHAOLIN_72 } from '../data/champions';
import type { Projectile, Telegraph, VisualEffect, WorldState } from '../types/game';
import { drawWuxiaRig } from './wuxiaRig';

type TelegraphWithLabel = Telegraph & { label?: string };

/* ---- GROUND DECALS (CRATERS, BAGUA, BLACKHOLE, FIRE POOL, HEX ARRAY, ICE VORTEX, DHARMA WHEEL, POISON) ---- */
export function drawDecals(ctx: CanvasRenderingContext2D, world: WorldState) {
  for (let i = 0; i < world.decals.length; i++) {
    const d = world.decals[i];
    const p = d.t / Math.max(0.01, d.dur);
    const fade = p > 0.78 ? (1 - p) / 0.22 : Math.min(1, p * 6);
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.globalAlpha = Math.max(0, fade);

    if (d.kind === 'crater') {
      const scorch = ctx.createRadialGradient(0, 0, 8, 0, 0, d.radius * 1.06);
      scorch.addColorStop(0, 'rgba(18, 6, 3, 0.78)');
      scorch.addColorStop(0.55, 'rgba(42, 14, 6, 0.56)');
      scorch.addColorStop(0.84, 'rgba(92, 30, 10, 0.28)');
      scorch.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = scorch;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius * 1.06, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'lighter';
      const heatPulse = 0.85 + Math.sin(world.time * 9 + (d.seed || 0)) * 0.15;
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, d.radius * 0.85);
      g.addColorStop(0, `rgba(255, 232, 128, ${0.72 * heatPulse})`);
      g.addColorStop(0.42, `rgba(255, 98, 22, ${0.46 * heatPulse})`);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, d.radius * 0.85, 0, Math.PI * 2);
      ctx.fill();

      for (let pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass === 0 ? 'rgba(255, 92, 20, 0.85)' : '#fff4b8';
        ctx.lineWidth = pass === 0 ? 5.2 : 1.9;
        ctx.lineCap = 'round';
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2 + (d.seed || 0);
          const x1 = Math.cos(a) * 10;
          const y1 = Math.sin(a) * 10;
          const x2 = Math.cos(a + 0.14) * d.radius * 0.52;
          const y2 = Math.sin(a + 0.14) * d.radius * 0.52;
          const x3 = Math.cos(a - 0.08) * d.radius * 0.94;
          const y3 = Math.sin(a - 0.08) * d.radius * 0.94;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.lineTo(x3, y3);
          if (k % 2 === 0) {
            ctx.moveTo(x2, y2);
            ctx.lineTo(Math.cos(a + 0.34) * d.radius * 0.82, Math.sin(a + 0.34) * d.radius * 0.82);
          }
          ctx.stroke();
        }
      }
    } else if (d.kind === 'bagua' || d.kind === 'bagua_decoy') {
      ctx.globalCompositeOperation = 'lighter';
      const r = d.radius;
      const bg = ctx.createRadialGradient(0, 0, 6, 0, 0, r * 1.05);
      bg.addColorStop(0, 'rgba(130, 248, 255, 0.38)');
      bg.addColorStop(0.65, 'rgba(42, 198, 240, 0.18)');
      bg.addColorStop(1, 'transparent');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(world.time * 1.2);
      ctx.strokeStyle = '#6cf0ff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(220, 252, 255, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
        const px = Math.cos(a) * r * 0.94;
        const py = Math.sin(a) * r * 0.94;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();

      const trigrams = [7, 3, 5, 1, 6, 2, 4, 0];
      ctx.strokeStyle = '#d4fbff';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'butt';
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const bits = trigrams[k];
        ctx.save();
        ctx.rotate(a);
        for (let row = 0; row < 3; row++) {
          const rad = r * (0.58 + row * 0.11);
          const solid = (bits >> row) & 1;
          const halfW = r * 0.17;
          ctx.beginPath();
          if (solid) {
            ctx.moveTo(rad, -halfW);
            ctx.lineTo(rad, halfW);
          } else {
            ctx.moveTo(rad, -halfW);
            ctx.lineTo(rad, -halfW * 0.24);
            ctx.moveTo(rad, halfW * 0.24);
            ctx.lineTo(rad, halfW);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      const tr = Math.max(14, r * 0.36);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, tr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(185, 252, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(0, 0, tr, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.arc(0, tr * 0.5, tr * 0.5, Math.PI * 0.5, -Math.PI * 0.5, true);
      ctx.arc(0, -tr * 0.5, tr * 0.5, Math.PI * 0.5, -Math.PI * 0.5, false);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0a2238';
      ctx.beginPath();
      ctx.arc(0, -tr * 0.5, tr * 0.17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, tr * 0.5, tr * 0.17, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Ghostly Bagua Spirit Decoy of Đoàn Dự that draws Boss aggro & fires swords!
      if (d.kind === 'bagua_decoy') {
        const hover = Math.sin(world.time * 6 + d.seed) * 3.5;
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = Math.max(0, fade * (0.64 + Math.sin(world.time * 14) * 0.08));
        ctx.translate(0, -hover);
        ctx.scale(1.06, 1.06);
        drawWuxiaRig(ctx, CHAMPIONS.doan_du, {
          time: world.time,
          seed: d.seed,
          dir: Math.cos(d.facing || 0) >= 0 ? 1 : -1,
          moving: false,
          attackAnim: 0,
          castPose: 0.3,
          skill: 'W',
          isHero: true,
        });
        ctx.globalCompositeOperation = 'lighter';
        const cg = ctx.createRadialGradient(0, -34, 4, 0, -34, 42);
        cg.addColorStop(0, 'rgba(140, 248, 255, 0.45)');
        cg.addColorStop(0.7, 'rgba(72, 224, 255, 0.2)');
        cg.addColorStop(1, 'transparent');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, -34, 42, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalCompositeOperation = 'source-over';
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(0,0,0,0.85)';
        ctx.lineWidth = 3;
        ctx.strokeText('☯ ẢO ẢNH', 0, -76);
        ctx.fillStyle = '#9cf8ff';
        ctx.fillText('☯ ẢO ẢNH', 0, -76);
        ctx.restore();
      }
    } else if (d.kind === 'blackhole') {
      ctx.globalCompositeOperation = 'lighter';
      const r = d.radius;
      const g = ctx.createRadialGradient(0, 0, 8, 0, 0, r * 1.05);
      g.addColorStop(0, '#040814');
      g.addColorStop(0.24, 'rgba(98, 72, 255, 0.72)');
      g.addColorStop(0.55, 'rgba(42, 165, 255, 0.45)');
      g.addColorStop(0.85, 'rgba(92, 238, 255, 0.18)');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(128, 236, 255, 0.65)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([14, 8]);
      ctx.save();
      ctx.rotate(world.time * 1.8);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.setLineDash([]);

      ctx.save();
      ctx.rotate(-world.time * 4.4);
      for (let arm = 0; arm < 6; arm++) {
        ctx.save();
        ctx.rotate((arm / 6) * Math.PI * 2);
        ctx.strokeStyle = arm % 2 === 0 ? '#78f0ff' : '#b782ff';
        ctx.lineWidth = arm % 2 === 0 ? 3.2 : 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let s = 0; s < 16; s++) {
          const f = s / 15;
          const rad = r * (0.96 - f * 0.8);
          const th = f * 2.75 + Math.sin(f * 10 + world.time * 14) * 0.08;
          const px = Math.cos(th) * rad;
          const py = Math.sin(th) * rad;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      for (let m = 0; m < 8; m++) {
        const mf = (world.time * 1.35 + m * 0.125) % 1;
        const mr = r * (1 - mf * 0.82);
        const ma = m * 1.9 - mf * 5.2;
        const mx = Math.cos(ma) * mr;
        const my = Math.sin(ma) * mr;
        ctx.fillStyle = m % 2 === 0 ? '#ffffff' : '#7ef4ff';
        ctx.globalAlpha = Math.max(0, fade * Math.sin(mf * Math.PI));
        ctx.beginPath();
        ctx.arc(mx, my, 3.6 * (1 - mf * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = Math.max(0, fade);

      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#040712';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#6cf0ff';
      ctx.lineWidth = 6;
      ctx.globalAlpha = Math.max(0, fade * 0.48);
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.stroke();
    } else if (d.kind === 'fire_pool') {
      const pulse = 1 + Math.sin(world.time * 12 + d.x * 0.03) * 0.08;
      const r = d.radius * pulse;
      const sd = d.seed || d.x * 0.07 + d.y * 0.05;
      const ash = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 1.05);
      ash.addColorStop(0, 'rgba(28, 6, 2, 0.58)');
      ash.addColorStop(0.68, 'rgba(48, 12, 3, 0.28)');
      ash.addColorStop(1, 'transparent');
      ctx.fillStyle = ash;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, 3, 0, 0, r);
      g.addColorStop(0, 'rgba(255, 236, 138, 0.68)');
      g.addColorStop(0.38, 'rgba(255, 108, 22, 0.44)');
      g.addColorStop(0.76, 'rgba(218, 36, 8, 0.18)');
      g.addColorStop(1, 'rgba(255, 40, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(world.time * 2.4 + sd);
      ctx.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        const baseA = (k / 3) * Math.PI * 2;
        ctx.strokeStyle = k === 0 ? 'rgba(255, 220, 102, 0.65)' : 'rgba(255, 96, 24, 0.55)';
        ctx.lineWidth = k === 0 ? 2.6 : 2.0;
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.36 + k * 0.16), baseA, baseA + 1.45);
        ctx.stroke();
      }
      ctx.restore();

      for (let k = 0; k < 4; k++) {
        const ef = (world.time * 1.6 + k * 0.27 + sd) % 1;
        const ea = k * 1.65 + sd;
        const ex = Math.cos(ea) * r * (0.25 + k * 0.12) + Math.sin(ef * 6 + k) * 4;
        const ey = Math.sin(ea) * r * 0.35 - ef * 20;
        ctx.fillStyle = k % 2 === 0 ? '#fff6c2' : '#ff9428';
        ctx.globalAlpha = Math.max(0, fade * Math.sin(ef * Math.PI) * 0.9);
        ctx.beginPath();
        ctx.arc(ex, ey, 2.2 * (1 - ef * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = Math.max(0, fade);
    } else if (d.kind === 'hex_array') {
      ctx.globalCompositeOperation = 'lighter';
      const cols = ['#ff4f5e', '#ffae38', '#ffe84f', '#4ef29c', '#4fd8ff', '#c278ff'];
      const r = d.radius;

      const fg = ctx.createRadialGradient(0, 0, 12, 0, 0, r * 1.05);
      fg.addColorStop(0, 'rgba(130, 240, 255, 0.24)');
      fg.addColorStop(0.65, 'rgba(90, 160, 255, 0.14)');
      fg.addColorStop(1, 'transparent');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(-world.time * 1.5);
      ctx.strokeStyle = 'rgba(255, 224, 128, 0.78)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([12, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.04, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.rotate(world.time * 1.05);
      ctx.strokeStyle = '#9bf0ff';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 245, 200, 0.52)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.stroke();

      for (let tri = 0; tri < 2; tri++) {
        ctx.beginPath();
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2 + (tri * Math.PI) / 3;
          const x = Math.cos(a) * r * 0.94;
          const y = Math.sin(a) * r * 0.94;
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = tri === 0 ? '#5ce4ff' : '#ffd866';
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }

      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const col = cols[k];
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        const ng = ctx.createRadialGradient(x, y, 2, x, y, 18);
        ng.addColorStop(0, '#ffffff');
        ng.addColorStop(0.45, col);
        ng.addColorStop(1, 'transparent');
        ctx.fillStyle = ng;
        ctx.beginPath();
        ctx.arc(x, y, 18, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a + Math.PI);
        ctx.fillStyle = col;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(34, 0);
        ctx.lineTo(14, -4.5);
        ctx.lineTo(-4, -2.5);
        ctx.lineTo(-4, 2.5);
        ctx.lineTo(14, 4.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffe585';
        ctx.fillRect(-6, -8, 3, 16);
        ctx.restore();
      }
    } else if (d.kind === 'ice_vortex') {
      ctx.globalCompositeOperation = 'lighter';
      const r = d.radius;
      const g = ctx.createRadialGradient(0, 0, 8, 0, 0, r * 1.05);
      g.addColorStop(0, 'rgba(205, 253, 255, 0.52)');
      g.addColorStop(0.55, 'rgba(56, 214, 232, 0.30)');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.05, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(-world.time * 1.8);
      ctx.strokeStyle = 'rgba(175, 250, 255, 0.72)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.rotate(world.time * 2.1);
      ctx.strokeStyle = '#c4fbff';
      ctx.lineWidth = 2.4;
      for (let k = 0; k < 6; k++) {
        ctx.save();
        ctx.rotate((k / 6) * Math.PI * 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(r * 0.96, 0);
        ctx.stroke();
        [0.42, 0.72].forEach((frac) => {
          const bx = r * frac;
          const bl = r * 0.2;
          ctx.beginPath();
          ctx.moveTo(bx, 0);
          ctx.lineTo(bx + bl * 0.7, -bl * 0.65);
          ctx.moveTo(bx, 0);
          ctx.lineTo(bx + bl * 0.7, bl * 0.65);
          ctx.stroke();
        });
        ctx.fillStyle = '#e8feff';
        ctx.beginPath();
        ctx.moveTo(r * 1.04, 0);
        ctx.lineTo(r * 0.9, -6);
        ctx.lineTo(r * 0.82, 0);
        ctx.lineTo(r * 0.9, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const px = Math.cos(a) * r * 0.38;
        const py = Math.sin(a) * r * 0.38;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    } else if (d.kind === 'dharma_mandala') {
      ctx.globalCompositeOperation = 'lighter';
      const r = d.radius;
      const g = ctx.createRadialGradient(0, 0, 12, 0, 0, r * 1.08);
      g.addColorStop(0, 'rgba(255, 226, 108, 0.52)');
      g.addColorStop(0.58, 'rgba(255, 102, 26, 0.28)');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.08, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(-world.time * 0.75);
      for (let k = 0; k < 12; k++) {
        ctx.save();
        ctx.rotate((k / 12) * Math.PI * 2);
        ctx.fillStyle = k % 2 === 0 ? 'rgba(255, 198, 66, 0.32)' : 'rgba(255, 86, 28, 0.30)';
        ctx.strokeStyle = '#ffdf78';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(r * 0.68, 0);
        ctx.quadraticCurveTo(r * 0.9, -r * 0.14, r * 1.08, 0);
        ctx.quadraticCurveTo(r * 0.9, r * 0.14, r * 0.68, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      ctx.rotate(world.time * 1.15);
      ctx.strokeStyle = '#ffd966';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fff5bd';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.stroke();

      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        ctx.save();
        ctx.rotate(a);
        ctx.strokeStyle = '#ffdf78';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(32, 0);
        ctx.lineTo(r * 0.96, 0);
        ctx.stroke();
        ctx.fillStyle = '#fff9d6';
        ctx.beginPath();
        ctx.moveTo(r * 1.07, 0);
        ctx.lineTo(r * 0.96, -6);
        ctx.lineTo(r * 0.89, 0);
        ctx.lineTo(r * 0.96, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      ctx.font = 'bold 26px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const sx = Math.cos(a) * r * 0.83;
        const sy = Math.sin(a) * r * 0.83;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(-world.time * 1.15);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = 'rgba(156, 22, 12, 0.92)';
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffe585';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.fillStyle = '#fff8d4';
        ctx.fillText(SHAOLIN_72[k].short, 0, 2);
        ctx.restore();
      }
    } else if (d.kind === 'poison_pool') {
      const r = d.radius;
      ctx.fillStyle = 'rgba(10, 38, 22, 0.45)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, r);
      g.addColorStop(0, 'rgba(92, 255, 148, 0.56)');
      g.addColorStop(0.62, 'rgba(26, 155, 78, 0.30)');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      for (let b = 0; b < 5; b++) {
        const bf = (world.time * 1.25 + b * 0.21 + (d.seed || 0)) % 1;
        const ba = b * 1.28 + (d.seed || d.x);
        const bx = Math.cos(ba) * r * 0.55;
        const by = Math.sin(ba) * r * 0.55;
        const br = 4 + bf * 14;
        ctx.strokeStyle = `rgba(145, 255, 178, ${(1 - bf) * 0.85})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (d.kind === 'star_array') {
      // MỘ DUNG PHỤC R: BẮC ĐẨU THẤT TINH COSMIC SILVER-INDIGO ASTROLABE MANDALA!
      ctx.globalCompositeOperation = 'lighter';
      const r = d.radius;
      const g = ctx.createRadialGradient(0, 0, 10, 0, 0, r * 1.06);
      g.addColorStop(0, 'rgba(180, 212, 255, 0.42)');
      g.addColorStop(0.55, 'rgba(92, 128, 255, 0.24)');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.06, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(-world.time * 1.2);
      ctx.strokeStyle = 'rgba(255, 228, 138, 0.72)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([14, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.rotate(world.time * 0.75);
      ctx.strokeStyle = '#a8c8ff';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(230, 240, 255, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      ctx.stroke();

      // 7-Star Big Dipper (Bắc Đẩu Thất Tinh) Constellation Geometry!
      const dipper: [number, number][] = [
        [-0.68, -0.32],
        [-0.38, -0.4],
        [-0.12, -0.22],
        [0.14, -0.05],
        [0.24, 0.32],
        [0.64, 0.25],
        [0.58, -0.14],
      ];
      ctx.strokeStyle = '#dce8ff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      dipper.forEach(([sx, sy], idx) => {
        if (idx === 0) ctx.moveTo(sx * r, sy * r);
        else ctx.lineTo(sx * r, sy * r);
      });
      ctx.lineTo(dipper[3][0] * r, dipper[3][1] * r);
      ctx.stroke();

      dipper.forEach(([sx, sy], idx) => {
        const px = sx * r;
        const py = sy * r;
        const sr = idx === 3 ? 13 : 10;
        ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#ffe585';
        ctx.beginPath();
        ctx.moveTo(px + sr, py);
        ctx.lineTo(px + sr * 0.24, py - sr * 0.24);
        ctx.lineTo(px, py - sr);
        ctx.lineTo(px - sr * 0.24, py - sr * 0.24);
        ctx.lineTo(px - sr, py);
        ctx.lineTo(px - sr * 0.24, py + sr * 0.24);
        ctx.lineTo(px, py + sr);
        ctx.lineTo(px + sr * 0.24, py + sr * 0.24);
        ctx.closePath();
        ctx.fill();
      });
    } else if (d.kind === 'venom_frost_pool') {
      // DU THẢN CHI W/R: BĂNG TẰM HÀN ĐỘC FROZEN EMERALD-CYAN TOXIC SWAMP!
      const r = d.radius;
      ctx.fillStyle = 'rgba(8, 34, 32, 0.56)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, 8, 0, 0, r * 1.04);
      g.addColorStop(0, 'rgba(180, 255, 240, 0.54)');
      g.addColorStop(0.45, 'rgba(54, 240, 185, 0.36)');
      g.addColorStop(0.78, 'rgba(38, 185, 118, 0.18)');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.04, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(world.time * 1.4);
      ctx.strokeStyle = 'rgba(128, 255, 224, 0.72)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2);
        ctx.lineTo(Math.cos(a + 0.12) * r * 0.85, Math.sin(a + 0.12) * r * 0.85);
        ctx.stroke();
      }
      ctx.restore();

      for (let b = 0; b < 6; b++) {
        const bf = (world.time * 1.35 + b * 0.19 + (d.seed || 0)) % 1;
        const ba = b * 1.15 + (d.seed || d.x);
        const bx = Math.cos(ba) * r * 0.58;
        const by = Math.sin(ba) * r * 0.58;
        const br = 4 + bf * 15;
        ctx.strokeStyle = `rgba(120, 255, 215, ${(1 - bf) * 0.88})`;
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

/* ---- TELEGRAPHS (HIDDEN FOR BOSSES WHEN showBossTelegraphs = false) ---- */
export function drawTelegraphs(ctx: CanvasRenderingContext2D, world: WorldState) {
  for (let i = 0; i < world.telegraphs.length; i++) {
    const tg = world.telegraphs[i] as TelegraphWithLabel;
    const isEnemy = tg.team === 'enemy';
    if (isEnemy && !world.showBossTelegraphs) continue;
    const p = Math.min(1, tg.t / Math.max(0.01, tg.dur));
    const border = isEnemy ? '#ff3b30' : tg.color || '#ffe17a';
    const fillBg = isEnemy ? 'rgba(255, 38, 30, 0.16)' : 'rgba(255, 220, 110, 0.14)';
    const fillProg = isEnemy ? 'rgba(255, 72, 42, 0.44)' : 'rgba(255, 215, 95, 0.36)';

    ctx.save();
    ctx.translate(tg.x, tg.y);

    if (tg.shape === 'circle') {
      const rad = tg.radius || 120;
      ctx.fillStyle = fillBg;
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = fillProg;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(4, rad * p), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fff0c8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(4, rad * p), 0, Math.PI * 2);
      ctx.stroke();

      if (tg.label && isEnemy) {
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff5e6';
        ctx.strokeStyle = 'rgba(0,0,0,0.85)';
        ctx.lineWidth = 3;
        ctx.strokeText('⚠ ' + tg.label, 0, 0);
        ctx.fillText('⚠ ' + tg.label, 0, 0);
      }
    } else if (tg.shape === 'line') {
      ctx.rotate(tg.angle || 0);
      const w = tg.width || 64;
      const len = tg.length || 520;
      ctx.fillStyle = fillBg;
      ctx.fillRect(0, -w * 0.5, len, w);
      ctx.fillStyle = fillProg;
      ctx.fillRect(0, -w * 0.5, len * p, w);
      ctx.strokeStyle = border;
      ctx.lineWidth = 2.8;
      ctx.strokeRect(0, -w * 0.5, len, w);
      ctx.strokeStyle = 'rgba(255,240,200,0.75)';
      ctx.lineWidth = 2;
      const arrowX = len * p;
      ctx.beginPath();
      ctx.moveTo(arrowX - 16, -w * 0.35);
      ctx.lineTo(arrowX, 0);
      ctx.lineTo(arrowX - 16, w * 0.35);
      ctx.stroke();
    } else if (tg.shape === 'cone') {
      const half = (tg.spread || 0.8) * 0.5;
      const ang = tg.angle || 0;
      const rad = tg.radius || 240;
      const a1 = ang - half;
      const a2 = ang + half;
      ctx.fillStyle = fillBg;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, rad, a1, a2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = fillProg;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, rad * p, a1, a2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = border;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, rad, a1, a2);
      ctx.closePath();
      ctx.stroke();
    } else if (tg.shape === 'ring') {
      const rIn = tg.innerR || 155;
      const rOut = tg.radius || 360;
      const curR = rIn + (rOut - rIn) * p;
      ctx.fillStyle = fillBg;
      ctx.beginPath();
      ctx.arc(0, 0, rOut, 0, Math.PI * 2);
      ctx.arc(0, 0, rIn, 0, Math.PI * 2, true);
      ctx.fill();

      ctx.fillStyle = fillProg;
      ctx.beginPath();
      ctx.arc(0, 0, curR, 0, Math.PI * 2);
      ctx.arc(0, 0, rIn, 0, Math.PI * 2, true);
      ctx.fill();

      ctx.strokeStyle = border;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, rOut, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#6cf7c2';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, rIn, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      if (tg.label) {
        ctx.font = 'bold 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#a4ffdc';
        ctx.strokeStyle = 'rgba(0,0,0,0.88)';
        ctx.lineWidth = 3;
        ctx.strokeText('✓ VÙNG AN TOÀN • ' + tg.label, 0, -rIn + 24);
        ctx.fillText('✓ VÙNG AN TOÀN • ' + tg.label, 0, -rIn + 24);
      }
    }
    ctx.restore();
  }
}

/* ---- LOL TACTICAL GROUND UI (CLICK PING + SKILLSHOT INDICATOR + TARGET LOCK) ---- */
export function drawGroundUI(ctx: CanvasRenderingContext2D, world: WorldState) {
  if (world.mode !== 'play') return;
  const hero = world.player;

  if (world.movePing && world.movePing.t < world.movePing.maxT) {
    const mp = world.movePing;
    const p = mp.t / mp.maxT;
    const col = mp.kind === 'attack' ? '#ff5c4d' : '#58f2b2';
    ctx.save();
    ctx.translate(mp.x, mp.y);
    ctx.globalAlpha = 1 - p;
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 8 + p * 22, 0, Math.PI * 2);
    ctx.stroke();
    const dist = 24 * (1 - p * 0.72);
    for (let k = 0; k < 4; k++) {
      ctx.save();
      ctx.rotate((k * Math.PI) / 2 + Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(dist + 7, -5);
      ctx.lineTo(dist, 0);
      ctx.lineTo(dist + 7, 5);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  if (!hero || hero.dead) return;

  const lockT = hero.attackTarget && !hero.attackTarget.dead ? hero.attackTarget : world.mouse.hoverTarget;
  if (lockT && !lockT.dead) {
    ctx.save();
    ctx.translate(lockT.x, lockT.y);
    ctx.rotate(world.time * 2.2);
    ctx.strokeStyle = '#ff5447';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, (lockT.radius || 28) + 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  const cancelling = !!world.touchAim?.cancelling;
  if (world.hoverSkillIdx === -2) {
    // Wild Rift Drag-to-Aim Flash (Tốc Biến) ground reticle!
    const dx = world.mouse.wx - hero.x;
    const dy = world.mouse.wy - hero.y;
    const ang = Math.atan2(dy, dx);
    const maxR = 295;
    const tx = hero.x + Math.cos(ang) * maxR;
    const ty = hero.y + Math.sin(ang) * maxR;
    ctx.save();
    ctx.strokeStyle = cancelling ? 'rgba(255, 76, 76, 0.65)' : 'rgba(255, 232, 130, 0.5)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(hero.x, hero.y, maxR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = cancelling ? '#ff4c4c' : '#ffe882';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hero.x, hero.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    ctx.fillStyle = cancelling ? 'rgba(255, 64, 64, 0.25)' : 'rgba(255, 232, 130, 0.24)';
    ctx.beginPath();
    ctx.arc(tx, ty, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (world.hoverSkillIdx >= 0 && hero.def.skills && hero.def.skills[world.hoverSkillIdx]) {
    const sk = hero.def.skills[world.hoverSkillIdx];
    const dx = world.mouse.wx - hero.x;
    const dy = world.mouse.wy - hero.y;
    const ang = Math.atan2(dy, dx);
    const dist = Math.min(sk.range, Math.hypot(dx, dy));

    ctx.save();
    ctx.strokeStyle = cancelling ? 'rgba(255, 76, 76, 0.6)' : 'rgba(110, 224, 255, 0.45)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(hero.x, hero.y, sk.range, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (sk.aim === 'line' || sk.aim === 'dash') {
      ctx.translate(hero.x, hero.y);
      ctx.rotate(ang);
      const w = sk.aim === 'dash' ? 44 : 62;
      ctx.fillStyle = cancelling ? 'rgba(255, 64, 64, 0.2)' : 'rgba(110, 224, 255, 0.16)';
      ctx.strokeStyle = cancelling ? '#ff5252' : '#7ce8ff';
      ctx.lineWidth = 2.2;
      ctx.fillRect(0, -w * 0.5, sk.range, w);
      ctx.strokeRect(0, -w * 0.5, sk.range, w);
      ctx.beginPath();
      ctx.moveTo(sk.range - 22, -w * 0.65);
      ctx.lineTo(sk.range + 16, 0);
      ctx.lineTo(sk.range - 22, w * 0.65);
      ctx.closePath();
      ctx.fillStyle = cancelling ? 'rgba(255, 82, 82, 0.38)' : 'rgba(124, 232, 255, 0.35)';
      ctx.fill();
      ctx.stroke();
    } else if (sk.aim === 'cone') {
      ctx.translate(hero.x, hero.y);
      const half = sk.key === 'R' ? 0.58 : 0.46;
      ctx.fillStyle = cancelling ? 'rgba(255, 64, 64, 0.2)' : 'rgba(255, 206, 92, 0.17)';
      ctx.strokeStyle = cancelling ? '#ff5252' : '#ffe082';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, sk.range, ang - half, ang + half);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (sk.aim === 'aoe') {
      const tx = hero.x + Math.cos(ang) * dist;
      const ty = hero.y + Math.sin(ang) * dist;
      const rad = sk.radius || 160;
      ctx.fillStyle = cancelling ? 'rgba(255, 64, 64, 0.22)' : 'rgba(120, 232, 255, 0.17)';
      ctx.strokeStyle = cancelling ? '#ff5252' : '#7ee8ff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(tx, ty, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (sk.aim === 'self') {
      const rad = sk.radius || 200;
      ctx.fillStyle = cancelling ? 'rgba(255, 64, 64, 0.2)' : 'rgba(100, 240, 195, 0.16)';
      ctx.strokeStyle = cancelling ? '#ff5252' : '#6cf2c6';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(hero.x, hero.y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

/* ---- DONGHUA-GRADE WUXIA SKILL SPRITES ---- */
export function drawProjectiles(ctx: CanvasRenderingContext2D, world: WorldState) {
  for (let i = 0; i < world.projectiles.length; i++) {
    const p = world.projectiles[i];
    ctx.save();
    // Keep a ground marker at the collision point while drawing at wrist height.
    ctx.fillStyle = 'rgba(7,12,24,0.22)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.radius * 0.85, p.radius * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(0, -35);
    wake(ctx, p, world.time);

    if (p.kind === 'dragon_q' || p.kind === 'dragon_ult') {
      drawArticulatedDragon(ctx, p, world);
    } else if (p.kind === 'meridian_laser' || p.kind === 'yiyang_beam') {
      const ang = Math.atan2(p.vy, p.vx);
      const len = p.len || 86;
      const col = p.color || '#5ce4ff';
      const phase = world.time * 28 + (p.seed || i * 1.7);
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      ctx.globalCompositeOperation = 'lighter';

      const tg = ctx.createLinearGradient(-len * 1.45, 0, 26, 0);
      tg.addColorStop(0, 'transparent');
      tg.addColorStop(0.45, col + '55');
      tg.addColorStop(0.82, col + 'cc');
      tg.addColorStop(1, '#ffffff');
      ctx.strokeStyle = tg;
      ctx.lineCap = 'round';
      ctx.lineWidth = (p.width || 12) * 1.55;
      ctx.beginPath();
      ctx.moveTo(-len * 1.38, 0);
      ctx.lineTo(18, 0);
      ctx.stroke();

      for (let strand = 0; strand < 2; strand++) {
        ctx.strokeStyle = strand === 0 ? '#ffffff' : col;
        ctx.lineWidth = strand === 0 ? 1.8 : 2.6;
        ctx.globalAlpha = strand === 0 ? 0.85 : 0.72;
        ctx.beginPath();
        for (let s = 0; s <= 14; s++) {
          const f = s / 14;
          const sx = 14 - f * len * 1.32;
          const amp = (1 - f) * 10.5 * Math.sin(f * Math.PI);
          const sy = Math.sin(f * 9.5 - phase + strand * Math.PI) * amp;
          if (s === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      ctx.save();
      ctx.strokeStyle = '#d9fbff';
      ctx.lineWidth = 1.8;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.ellipse(2, 0, 5.5, 16, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(-12, 0, 4, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.globalCompositeOperation = 'source-over';
      const bs = Math.max(0.9, Math.min(1.68, (p.width || 12) / 12));
      ctx.save();
      ctx.scale(bs, bs);
      ctx.fillStyle = '#e8fcff';
      ctx.beginPath();
      ctx.moveTo(31, 0);
      ctx.lineTo(12, -6.5);
      ctx.lineTo(-24, -4.4);
      ctx.lineTo(-24, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(31, 0);
      ctx.lineTo(12, 6.5);
      ctx.lineTo(-24, 4.4);
      ctx.lineTo(-24, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(31, 0);
      ctx.lineTo(12, -6.5);
      ctx.lineTo(-24, -4.4);
      ctx.lineTo(-24, 4.4);
      ctx.lineTo(12, 6.5);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(26, 0);
      ctx.stroke();

      ctx.fillStyle = '#ffd966';
      ctx.strokeStyle = '#fff9d6';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-20, 0);
      ctx.lineTo(-26, -13);
      ctx.lineTo(-30, -9);
      ctx.lineTo(-25, 0);
      ctx.lineTo(-30, 9);
      ctx.lineTo(-26, 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#2d1c10';
      ctx.fillRect(-39, -2.5, 13, 5);
      ctx.fillStyle = '#ffe585';
      ctx.beginPath();
      ctx.arc(-41, 0, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(-24.5, 0, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      const tw = Math.sin(phase * 0.9) * 5.5;
      ctx.strokeStyle = '#ff6b5e';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-43, 0);
      ctx.quadraticCurveTo(-53, tw, -64, -tw * 0.65);
      ctx.stroke();

      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(43, 0);
      ctx.lineTo(32.5, -2.6);
      ctx.lineTo(30, -13);
      ctx.lineTo(27.5, -2.6);
      ctx.lineTo(18, 0);
      ctx.lineTo(27.5, 2.6);
      ctx.lineTo(30, 13);
      ctx.lineTo(32.5, 2.6);
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'flame_blade') {
      const ang = Math.atan2(p.vy, p.vx);
      const r = p.bladeR || 58;
      const cx = -r * 0.45;
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      ctx.globalCompositeOperation = 'lighter';

      for (let s = -2; s <= 2; s++) {
        const a = s * 0.42;
        const wx = cx + Math.cos(a) * (r - 6);
        const wy = Math.sin(a) * (r - 6);
        const wag = Math.sin(world.time * 34 + s * 2.1) * 7;
        const wg = ctx.createLinearGradient(wx - 48, wy, wx + 4, wy);
        wg.addColorStop(0, 'transparent');
        wg.addColorStop(0.55, 'rgba(255, 76, 16, 0.55)');
        wg.addColorStop(1, 'rgba(255, 190, 56, 0.85)');
        ctx.strokeStyle = wg;
        ctx.lineWidth = (3 - Math.abs(s) * 0.55) * 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.quadraticCurveTo(wx - 24, wy + wag, wx - 50, wy - wag * 0.5);
        ctx.stroke();
      }

      const flameG = ctx.createRadialGradient(cx, 0, r - 20, cx, 0, r + 22);
      flameG.addColorStop(0, 'rgba(180, 22, 6, 0)');
      flameG.addColorStop(0.45, 'rgba(255, 58, 12, 0.78)');
      flameG.addColorStop(0.8, 'rgba(255, 140, 26, 0.82)');
      flameG.addColorStop(1, 'rgba(255, 225, 110, 0.2)');
      ctx.fillStyle = flameG;
      ctx.beginPath();
      const steps = 16;
      for (let s = 0; s <= steps; s++) {
        const a = -1.16 + (s / steps) * 2.32;
        const env = Math.sin((s / steps) * Math.PI);
        const jag = ((s % 2 === 0 ? 15 : 5) + Math.sin(world.time * 38 + s * 2.3) * 5.5) * (0.35 + env * 0.75);
        const rx = cx + Math.cos(a) * (r + jag);
        const ry = Math.sin(a) * (r + jag);
        if (s === 0) ctx.moveTo(rx, ry);
        else ctx.lineTo(rx, ry);
      }
      for (let s = steps; s >= 0; s--) {
        const a = -1.04 + (s / steps) * 2.08;
        const rx = cx + Math.cos(a) * (r - 22);
        const ry = Math.sin(a) * (r - 22);
        ctx.lineTo(rx, ry);
      }
      ctx.closePath();
      ctx.fill();

      const bladeG = ctx.createRadialGradient(cx - 10, 0, r - 14, cx, 0, r + 9);
      bladeG.addColorStop(0, '#ff5912');
      bladeG.addColorStop(0.55, '#ffc238');
      bladeG.addColorStop(1, '#fff8cf');
      ctx.fillStyle = bladeG;
      ctx.beginPath();
      ctx.arc(cx, 0, r + 6, -1.08, 1.08);
      ctx.arc(cx - 11, 0, r - 8, 0.98, -0.98, true);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#fff5be';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.arc(cx - 2, 0, r - 2, -0.82, 0.82);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, 0, r + 5, -0.96, 0.96);
      ctx.stroke();

      [-1.06, 1.06].forEach((ta) => {
        const tx = cx + Math.cos(ta) * (r + 4);
        const ty = Math.sin(ta) * (r + 4);
        ctx.strokeStyle = '#fffbe0';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(tx + 5, ty);
        ctx.lineTo(tx - 16, ty + (ta > 0 ? 5 : -5));
        ctx.stroke();
      });
    } else if (p.kind === 'ice_talisman') {
      const ang = Math.atan2(p.vy, p.vx);
      ctx.globalCompositeOperation = 'lighter';

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      const fg = ctx.createLinearGradient(-56, 0, 6, 0);
      fg.addColorStop(0, 'transparent');
      fg.addColorStop(0.55, 'rgba(66, 224, 255, 0.42)');
      fg.addColorStop(1, 'rgba(220, 253, 255, 0.82)');
      ctx.strokeStyle = fg;
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-54, 0);
      ctx.lineTo(4, 0);
      ctx.stroke();
      ctx.restore();

      ctx.translate(p.x, p.y);

      const hg = ctx.createRadialGradient(0, 0, 3, 0, 0, 32);
      hg.addColorStop(0, 'rgba(235,254,255,0.88)');
      hg.addColorStop(0.45, 'rgba(72,226,255,0.45)');
      hg.addColorStop(1, 'transparent');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(0, 0, 32, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(-world.time * 6.5 + (p.seed || 0));
      ctx.strokeStyle = 'rgba(155, 248, 255, 0.78)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let o = 0; o < 3; o++) {
        const oa = (o / 3) * Math.PI * 2;
        const ox = Math.cos(oa) * 24;
        const oy = Math.sin(oa) * 24;
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(oa);
        ctx.fillStyle = '#e8feff';
        ctx.beginPath();
        ctx.moveTo(0, -5.5);
        ctx.lineTo(3.2, 0);
        ctx.lineTo(0, 5.5);
        ctx.lineTo(-3.2, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      ctx.globalCompositeOperation = 'source-over';
      ctx.rotate(world.time * 9 + (p.seed || 0));
      for (let k = 0; k < 6; k++) {
        ctx.rotate(Math.PI / 3);
        ctx.fillStyle = '#e2fdff';
        ctx.beginPath();
        ctx.moveTo(0, -22);
        ctx.lineTo(-4.2, -7);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#2088bd';
        ctx.beginPath();
        ctx.moveTo(0, -22);
        ctx.lineTo(4.2, -7);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -22);
        ctx.lineTo(4.2, -7);
        ctx.lineTo(0, 0);
        ctx.lineTo(-4.2, -7);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(5.5, -14);
        ctx.moveTo(0, -10);
        ctx.lineTo(-5.5, -14);
        ctx.moveTo(0, -15);
        ctx.lineTo(4.2, -18.5);
        ctx.moveTo(0, -15);
        ctx.lineTo(-4.2, -18.5);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const px = Math.cos(a) * 6.8;
        const py = Math.sin(a) * 6.8;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'shaolin_finger') {
      const ang = Math.atan2(p.vy, p.vx);
      const col = p.color || '#ffb838';
      ctx.translate(p.x, p.y);
      ctx.globalCompositeOperation = 'lighter';

      ctx.save();
      ctx.rotate(world.time * 9.5);
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      ctx.save();
      ctx.rotate(-world.time * 12);
      ctx.strokeStyle = '#fff3b8';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.save();
      ctx.rotate(ang);
      const g = ctx.createLinearGradient(-86, 0, 26, 0);
      g.addColorStop(0, 'transparent');
      g.addColorStop(0.45, col + '99');
      g.addColorStop(0.85, '#ffdf78');
      g.addColorStop(1, '#ffffff');
      ctx.strokeStyle = g;
      ctx.lineWidth = 15;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-84, 0);
      ctx.lineTo(20, 0);
      ctx.stroke();

      ctx.strokeStyle = '#fff9d6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let s = 0; s <= 12; s++) {
        const f = s / 12;
        const sx = 18 - f * 84;
        const sy = Math.sin(f * 10 - world.time * 26) * (1 - f) * 9;
        if (s === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();

      ctx.fillStyle = '#fff5bd';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(31, 0);
      ctx.lineTo(14, -10.5);
      ctx.lineTo(18, -3.5);
      ctx.lineTo(6, -13);
      ctx.lineTo(11, 0);
      ctx.lineTo(6, 13);
      ctx.lineTo(18, 3.5);
      ctx.lineTo(14, 10.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      if (p.hanzi) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = 'rgba(138, 20, 10, 0.9)';
        ctx.beginPath();
        ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffe585';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.font = 'bold 13px Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff9db';
        ctx.fillText(p.hanzi, 0, 1);
      }
    } else if (p.kind === 'star_sword') {
      // MỘ DUNG PHỤC Q: NGÂN TINH CHỈ KIẾM — CELESTIAL CONSTELLATION SPIRIT SWORD!
      const ang = Math.atan2(p.vy, p.vx);
      const len = p.len || 88;
      const col = p.color || '#9ab8ff';
      ctx.translate(p.x, p.y);
      ctx.rotate(ang);
      ctx.globalCompositeOperation = 'lighter';

      // Silver-Indigo Starlight Wake + Connected Constellation Star Nodes
      const tg = ctx.createLinearGradient(-len * 1.4, 0, 26, 0);
      tg.addColorStop(0, 'transparent');
      tg.addColorStop(0.5, col + '66');
      tg.addColorStop(0.88, '#dce8ff');
      tg.addColorStop(1, '#ffffff');
      ctx.strokeStyle = tg;
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-len * 1.35, 0);
      ctx.lineTo(22, 0);
      ctx.stroke();

      // 3 Orbiting Mini Star Diamonds along Wake
      for (let s = 1; s <= 3; s++) {
        const sx = -s * 28;
        const sy = Math.sin(world.time * 24 + s * 2.1 + (p.seed || 0)) * 9;
        ctx.fillStyle = s === 1 ? '#ffe585' : '#ffffff';
        ctx.beginPath();
        ctx.moveTo(sx + 6, sy);
        ctx.lineTo(sx, sy - 4);
        ctx.lineTo(sx - 6, sy);
        ctx.lineTo(sx, sy + 4);
        ctx.closePath();
        ctx.fill();
      }

      // Faceted Royal Silver-Indigo Sword Blade + Gold Crescent Guard
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#eef5ff';
      ctx.beginPath();
      ctx.moveTo(32, 0);
      ctx.lineTo(10, -6.5);
      ctx.lineTo(-24, -4);
      ctx.lineTo(-24, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(32, 0);
      ctx.lineTo(10, 6.5);
      ctx.lineTo(-24, 4);
      ctx.lineTo(-24, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = '#f2cc6e';
      ctx.beginPath();
      ctx.arc(-22, 0, 9.5, -Math.PI * 0.52, Math.PI * 0.52);
      ctx.lineTo(-26, 0);
      ctx.closePath();
      ctx.fill();

      // 4-Point Supernova Star-Glint at Tip
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(45, 0);
      ctx.lineTo(33, -2.8);
      ctx.lineTo(31, -13);
      ctx.lineTo(29, -2.8);
      ctx.lineTo(19, 0);
      ctx.lineTo(29, 2.8);
      ctx.lineTo(31, 13);
      ctx.lineTo(33, 2.8);
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'jade_crescent') {
      // LÝ THU THỦY Q / VÔ TƯỚNG AA: BẠCH HỒNG LOAN CUNG — CURVING JADE-SILK & RAINBOW PRISM CRESCENT!
      const ang = Math.atan2(p.vy, p.vx);
      const isRefract = !!p.prismRefracted;
      const col = p.color || (isRefract ? '#ffe48a' : '#75ffe1');
      ctx.globalCompositeOperation = 'lighter';

      // Flowing Curving Silk Ribbon Wake along p.trail
      if (p.trail && p.trail.length > 1) {
        ctx.lineCap = 'round';
        for (let k = 0; k < p.trail.length - 1; k++) {
          const frac = 1 - k / p.trail.length;
          ctx.strokeStyle = isRefract
            ? k % 2 === 0
              ? `rgba(255, 228, 138, ${frac * 0.72})`
              : `rgba(117, 255, 225, ${frac * 0.72})`
            : `rgba(117, 255, 225, ${frac * 0.68})`;
          ctx.lineWidth = (isRefract ? 15 : 11) * frac + 2;
          ctx.beginPath();
          ctx.moveTo(p.trail[k].x, p.trail[k].y);
          ctx.lineTo(p.trail[k + 1].x, p.trail[k + 1].y);
          ctx.stroke();
        }
      }

      ctx.translate(p.x, p.y);
      ctx.rotate(ang);

      // Outer Prismatic Halo Glow
      const haloR = isRefract ? 36 : 28;
      const g = ctx.createRadialGradient(4, 0, 4, 0, 0, haloR);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.42, col + 'cc');
      g.addColorStop(0.76, isRefract ? 'rgba(255, 154, 232, 0.32)' : 'rgba(117, 255, 225, 0.25)');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Razor-Sharp Curved Crescent Moon Arc Blade
      const s = isRefract ? 1.18 : 1.0;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(-14 * s, -26 * s);
      ctx.quadraticCurveTo(28 * s, 0, -14 * s, 26 * s);
      ctx.quadraticCurveTo(7 * s, 0, -14 * s, -26 * s);
      ctx.closePath();
      ctx.fill();

      // Luminous White Inner Edge
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-6 * s, -19 * s);
      ctx.quadraticCurveTo(22 * s, 0, -6 * s, 19 * s);
      ctx.quadraticCurveTo(9 * s, 0, -6 * s, -19 * s);
      ctx.closePath();
      ctx.fill();

      // Leading Crystal Glint Star
      ctx.fillStyle = isRefract ? '#fff6c4' : '#e6fffb';
      ctx.beginPath();
      ctx.moveTo(26 * s, 0);
      ctx.lineTo(15 * s, -3);
      ctx.lineTo(13 * s, -10);
      ctx.lineTo(11 * s, -3);
      ctx.lineTo(3 * s, 0);
      ctx.lineTo(11 * s, 3);
      ctx.lineTo(13 * s, 10);
      ctx.lineTo(15 * s, 3);
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'venom_frost') {
      // DU THẢN CHI Q: BĂNG TẰM HÀN ĐỘC — WRITHING JADE-CYAN ICE-SILKWORM SPIRIT WAVE!
      const ang = Math.atan2(p.vy, p.vx);
      ctx.globalCompositeOperation = 'lighter';

      // Undulating Glowing Segmented Ice-Silkworm Body Along Trail
      if (p.trail && p.trail.length > 1) {
        for (let k = p.trail.length - 1; k >= 1; k--) {
          const frac = 1 - k / p.trail.length;
          const pt1 = p.trail[k];
          const pt0 = p.trail[k - 1];
          ctx.strokeStyle = k % 2 === 0 ? '#3cf0be' : '#6cf5ff';
          ctx.globalAlpha = frac * 0.78;
          ctx.lineWidth = Math.max(4, 24 * frac);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(pt1.x, pt1.y);
          ctx.lineTo(pt0.x, pt0.y);
          ctx.stroke();

          // Glowing Silkworm Segment Ring
          ctx.fillStyle = '#d6fff5';
          ctx.globalAlpha = frac * 0.85;
          ctx.beginPath();
          ctx.arc(pt1.x, pt1.y, Math.max(2.5, 9 * frac), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      ctx.translate(p.x, p.y);
      ctx.rotate(ang);

      // Luminous Jade-Frost Aura Halo
      const g = ctx.createRadialGradient(0, 0, 3, 0, 0, 34);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, '#5cf7d2');
      g.addColorStop(0.7, 'rgba(38, 212, 132, 0.45)');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.fill();

      // Preserve contrast at the head even where multiple additive trails overlap.
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#207c80';
      ctx.strokeStyle = '#3cf0be';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.quadraticCurveTo(8, -12, -14, -8);
      ctx.lineTo(-18, 0);
      ctx.lineTo(-14, 8);
      ctx.quadraticCurveTo(8, 12, 22, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Razor Ice Fangs
      ctx.fillStyle = '#ffffff';
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.moveTo(14, side * 6);
        ctx.lineTo(28, side * 11);
        ctx.lineTo(18, side * 2);
        ctx.closePath();
        ctx.fill();
      });

      ctx.strokeStyle = '#a6fffc';
      ctx.lineWidth = 1.3;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(16, side * 3);
        ctx.bezierCurveTo(13, side * 19, -3, side * 7, -22, side * (18 + Math.sin(world.time * 17) * 4));
        ctx.stroke();
      }
      ctx.fillStyle = '#b2ff4d';
      ctx.beginPath();
      ctx.arc(7, -4, 2.5, 0, Math.PI * 2);
      ctx.moveTo(9.5, 4);
      ctx.arc(7, 4, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const ang = Math.atan2(p.vy || 0, p.vx || 1);
      const r = p.radius || 12;
      const col = p.color || '#ffd966';
      ctx.globalCompositeOperation = 'lighter';

      if (p.trail && p.trail.length > 1) {
        for (let k = 0; k < p.trail.length - 1; k++) {
          const frac = 1 - k / p.trail.length;
          ctx.strokeStyle = col;
          ctx.globalAlpha = frac * 0.65;
          ctx.lineWidth = Math.max(1.5, r * 1.15 * frac);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.trail[k].x, p.trail[k].y);
          ctx.lineTo(p.trail[k + 1].x, p.trail[k + 1].y);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }

      ctx.translate(p.x, p.y);
      ctx.rotate(ang);

      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 2.1);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, col);
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(r * 1.35, 0);
      ctx.quadraticCurveTo(0, -r * 0.82, -r * 1.1, 0);
      ctx.quadraticCurveTo(0, r * 0.82, r * 1.35, 0);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.rotate(world.time * 11 + (p.seed || i));
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.05, 0.2, 2.2);
      ctx.stroke();
      ctx.strokeStyle = col;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.05, Math.PI + 0.2, Math.PI + 2.2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
}

export function drawArticulatedDragon(ctx: CanvasRenderingContext2D, p: Projectile, world: WorldState) {
  const isUlt = p.kind === 'dragon_ult';
  const sm = p.scaleMult || 1;
  // Reveal the tail behind the travelling head instead of spawning it across the caster.
  const gap = isUlt ? 14 : 11;
  const count = Math.max(2, 1 + Math.floor((p.t * Math.hypot(p.vx, p.vy) - 20) / gap));
  const segs = p.segs?.slice(0, count);
  if (!segs || segs.length < 2) return;
  const baseR = (isUlt ? 19 : 15) * sm;
  const seed = p.seed || 0;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (let i = segs.length - 2; i >= 2; i -= isUlt ? 3 : 4) {
    const s = segs[i];
    const prev = segs[i - 1];
    const ang = Math.atan2(prev.y - s.y, prev.x - s.x);
    const side = i % 2 === 0 ? 1 : -1;
    const t = 1 - i / segs.length;
    const off = baseR * (0.9 + t * 0.9) * side;
    const cx = s.x - Math.sin(ang) * off;
    const cy = s.y + Math.cos(ang) * off;
    const cr = (isUlt ? 22 : 14) * (0.55 + t * 0.55);
    const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, cr);
    cg.addColorStop(0, 'rgba(255, 228, 128, 0.48)');
    cg.addColorStop(0.55, 'rgba(255, 102, 24, 0.34)');
    cg.addColorStop(1, 'transparent');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = isUlt ? 'rgba(255, 72, 16, 0.28)' : 'rgba(255, 126, 26, 0.44)';
  ctx.lineWidth = baseR * 2.15;
  ctx.beginPath();
  ctx.moveTo(segs[0].x, segs[0].y);
  for (let i = 1; i < segs.length; i++) ctx.lineTo(segs[i].x, segs[i].y);
  ctx.stroke();

  ctx.strokeStyle = isUlt ? 'rgba(255, 198, 62, 0.32)' : 'rgba(255, 212, 84, 0.50)';
  ctx.lineWidth = baseR * 1.75;
  ctx.stroke();

  {
    const tail = segs[segs.length - 1];
    const before = segs[segs.length - 2];
    const tang = Math.atan2(tail.y - before.y, tail.x - before.x);
    const wag = Math.sin(world.time * 26 + seed) * 0.22;
    ctx.save();
    ctx.translate(tail.x, tail.y);
    ctx.rotate(tang + wag);
    ctx.fillStyle = '#ff9824';
    ctx.strokeStyle = '#fff5bd';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(baseR * 1.1, -baseR * 0.8, baseR * 2.1, -baseR * 0.4);
    ctx.lineTo(baseR * 1.25, 0);
    ctx.lineTo(baseR * 2.35, 0);
    ctx.lineTo(baseR * 1.25, 0);
    ctx.lineTo(baseR * 2.1, baseR * 0.4);
    ctx.quadraticCurveTo(baseR * 1.1, baseR * 0.8, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  for (let i = segs.length - 1; i >= 1; i--) {
    const s = segs[i];
    const prev = segs[i - 1];
    const ang = Math.atan2(prev.y - s.y, prev.x - s.x);
    const t = 1 - i / segs.length;
    const rad = baseR * (0.28 + t * 0.86);
    const ripple = Math.sin(world.time * 26 - i * 0.9 + seed) * 0.16;

    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(ang);

    if ((isUlt && (i === 5 || i === 14)) || (!isUlt && i === 5)) {
      [-1, 1].forEach((side) => {
        const armL = rad * (isUlt ? 1.55 : 1.25);
        ctx.strokeStyle = '#ffcf48';
        ctx.lineWidth = isUlt ? 4.4 : 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, side * rad * 0.55);
        ctx.quadraticCurveTo(rad * 0.35, side * (rad + armL * 0.45), rad * 0.9, side * (rad + armL * 0.72));
        ctx.stroke();

        const kx = rad * 0.9;
        const ky = side * (rad + armL * 0.72);
        ctx.strokeStyle = '#fff9d4';
        ctx.lineWidth = 2.0;
        for (let c = -1; c <= 1; c++) {
          ctx.beginPath();
          ctx.moveTo(kx, ky);
          ctx.lineTo(kx + (10 + c * 3), ky + side * (9 - Math.abs(c) * 2));
          ctx.stroke();
        }
        if (isUlt && i === 5) {
          const og = ctx.createRadialGradient(kx + 8, ky + side * 6, 1, kx + 8, ky + side * 6, 11);
          og.addColorStop(0, '#ffffff');
          og.addColorStop(0.5, '#ffbe3b');
          og.addColorStop(1, 'transparent');
          ctx.fillStyle = og;
          ctx.beginPath();
          ctx.arc(kx + 8, ky + side * 6, 11, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = i % 2 === 0 ? '#ef8b1e' : '#b94716';
    ctx.strokeStyle = '#fff7cc';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(rad * 1.25, 0);
    ctx.quadraticCurveTo(rad * 0.35, -rad * 1.05, -rad * 0.85, -rad * 0.55);
    ctx.lineTo(-rad * 1.05, 0);
    ctx.lineTo(-rad * 0.85, rad * 0.55);
    ctx.quadraticCurveTo(rad * 0.35, rad * 1.05, rad * 1.25, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.rotate(ripple);
    ctx.fillStyle = '#fffbe0';
    ctx.beginPath();
    ctx.moveTo(rad * 0.82, 0);
    ctx.lineTo(-rad * 0.55, -rad * 0.36);
    ctx.lineTo(-rad * 0.25, 0);
    ctx.lineTo(-rad * 0.55, rad * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  const h = segs[0];
  const neck = segs[1];
  const hang = Math.atan2(h.y - neck.y, h.x - neck.x);
  ctx.translate(h.x, h.y);
  ctx.rotate(hang);
  const hs = (isUlt ? 1.21 : 1.1) * sm * Math.min(1, 0.55 + p.t * 3.5);
  ctx.scale(hs, hs);

  const breathL = 48 + Math.sin(world.time * 34 + seed) * 10;
  const bg = ctx.createRadialGradient(26, 0, 4, 38, 0, breathL);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(0.32, 'rgba(255, 220, 96, 0.88)');
  bg.addColorStop(0.68, 'rgba(255, 96, 18, 0.45)');
  bg.addColorStop(1, 'transparent');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(18, -8);
  ctx.lineTo(18 + breathL, -22);
  ctx.lineTo(18 + breathL * 1.15, 0);
  ctx.lineTo(18 + breathL, 22);
  ctx.lineTo(18, 8);
  ctx.closePath();
  ctx.fill();

  dragonHead(ctx, world.time + seed, isUlt);
  ctx.restore();
}
export function drawTopEffects(ctx: CanvasRenderingContext2D, world: WorldState) {
  for (let i = 0; i < world.effects.length; i++) {
    const ef = world.effects[i];
    if (ef.layer !== 'sorted') drawSingleEffect(ctx, ef, world);
  }
}

export function drawSingleEffect(ctx: CanvasRenderingContext2D, ef: VisualEffect, world: WorldState) {
  const p = Math.min(1, ef.t / Math.max(0.01, ef.dur));
  ctx.save();

  if (ef.kind === 'art') drawArt(ctx, ef, p);
  else if (ef.kind === 'shockwave') {
    ctx.globalCompositeOperation = 'lighter';
    const fade = 1 - p;
    ctx.globalAlpha = fade * (ef.alpha || 0.92);
    const ease = 1 - Math.pow(1 - p, 2.5);
    const r0 = ef.r0 || 10;
    const r1 = ef.r1 || 140;
    const r = Math.max(2, r0 + (r1 - r0) * ease);
    const col = ef.color || '#ffd966';
    const ex = ef.x || 0;
    const ey = ef.y || 0;

    ctx.strokeStyle = col;
    ctx.lineWidth = (ef.width || 12) * (1 - p * 0.72);
    ctx.beginPath();
    ctx.arc(ex, ey, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.2, (ef.width || 12) * 0.28 * (1 - p * 0.68));
    ctx.beginPath();
    ctx.arc(ex, ey, r + 2, 0, Math.PI * 2);
    ctx.stroke();

    if (r > 24) {
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(world.time * 3.5 + p * 2.2);
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(1.5, (ef.width || 12) * 0.24 * fade);
      ctx.setLineDash([12, 9]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    if (r1 >= 80 && p < 0.75) {
      impact(ctx, ex, ey, r, p / 0.75, ef.seed || 0, col);
    }
    if (ef.fill) {
      ctx.fillStyle = col;
      ctx.globalAlpha = fade * (ef.alpha || 0.9) * 0.22;
      ctx.beginPath();
      ctx.arc(ex, ey, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (ef.kind === 'slash_arc') {
    const fade = 1 - p;
    const sweep = ef.sweep || 1.65;
    const rad = ef.radius || 72;
    const w = (ef.width || 20) * (1.15 - p * 0.55);
    const col = ef.color || '#ffd966';

    ctx.translate(ef.x || 0, ef.y || 0);
    ctx.rotate((ef.angle || 0) + (p - 0.44) * sweep * 0.46);

    const traceCrescent = (rOut: number, thickness: number, halfSpan: number) => {
      ctx.beginPath();
      const steps = 16;
      for (let s = 0; s <= steps; s++) {
        const a = -halfSpan + (s / steps) * (halfSpan * 2);
        const px = Math.cos(a) * rOut;
        const py = Math.sin(a) * rOut;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let s = steps; s >= 0; s--) {
        const f = s / steps;
        const a = -halfSpan + f * (halfSpan * 2);
        const taper = Math.sin(f * Math.PI);
        const rIn = rOut - thickness * taper;
        ctx.lineTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      }
      ctx.closePath();
    };

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = fade * 0.52;
    ctx.fillStyle = '#09070d';
    traceCrescent(rad + w * 0.35, w * 1.45, sweep * 0.52);
    ctx.fill();

    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = fade * 0.92;
    ctx.fillStyle = col;
    traceCrescent(rad + w * 0.25, w * 1.25, sweep * 0.5);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    traceCrescent(rad + w * 0.22, w * 0.45, sweep * 0.44);
    ctx.fill();
    ctx.globalAlpha = fade * 0.67;
    ctx.fillStyle = col;
    ctx.rotate(-sweep * 0.12);
    traceCrescent(rad - w * 0.88, w * 0.18, sweep * 0.39);
    ctx.fill();
    ctx.rotate(sweep * 0.18);
    traceCrescent(rad + w * 0.65, w * 0.14, sweep * 0.32);
    ctx.fill();

    ctx.strokeStyle = col;
    ctx.globalAlpha = fade * 0.62;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, rad + w * 0.48, -sweep * 0.46, sweep * 0.46);
    ctx.stroke();
  } else if (ef.kind === 'beam_laser') {
    ctx.globalCompositeOperation = 'lighter';
    const fade = 1 - p;
    const x1 = ef.x1 || 0;
    const y1 = ef.y1 || 0;
    const x2 = ef.x2 || 0;
    const y2 = ef.y2 || 0;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);
    const midX = (x1 + x2) * 0.5;
    const midY = (y1 + y2) * 0.5;
    const halfW = (ef.width || 16) * (0.45 + fade * 0.85) * 0.65;
    const col = ef.color || '#5ce4ff';

    ctx.globalAlpha = fade;
    ctx.save();
    ctx.translate(midX, midY);
    ctx.rotate(ang);

    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(-len * 0.54, 0);
    ctx.quadraticCurveTo(0, -halfW * 1.75, len * 0.54, 0);
    ctx.quadraticCurveTo(0, halfW * 1.75, -len * 0.54, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-len * 0.5, 0);
    ctx.quadraticCurveTo(0, -halfW * 0.62, len * 0.5, 0);
    ctx.quadraticCurveTo(0, halfW * 0.62, -len * 0.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const flareR = (14 + (ef.width || 14) * 0.65) * fade;
    (
      [
        [x1, y1],
        [x2, y2],
      ] as [number, number][]
    ).forEach(([fx, fy]) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(fx + flareR, fy);
      ctx.lineTo(fx + flareR * 0.2, fy - flareR * 0.2);
      ctx.lineTo(fx, fy - flareR);
      ctx.lineTo(fx - flareR * 0.2, fy - flareR * 0.2);
      ctx.lineTo(fx - flareR, fy);
      ctx.lineTo(fx - flareR * 0.2, fy + flareR * 0.2);
      ctx.lineTo(fx, fy + flareR);
      ctx.lineTo(fx + flareR * 0.2, fy + flareR * 0.2);
      ctx.closePath();
      ctx.fill();
    });
  } else if (ef.kind === 'buddha_palm') {
    const fallP = Math.min(1, p / 0.52);
    const easeFall = fallP * fallP * fallP;
    const z = (1 - easeFall) * 440;
    const fade = p > 0.65 ? (1 - p) / 0.35 : 1;
    const rad = ef.radius || 175;

    ctx.save();
    ctx.translate(ef.x || 0, ef.y || 0);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = fade * (0.28 + easeFall * 0.42);
    const beamW = rad * (0.55 + easeFall * 0.42);
    const beamG = ctx.createLinearGradient(-beamW, 0, beamW, 0);
    beamG.addColorStop(0, 'transparent');
    beamG.addColorStop(0.25, 'rgba(255, 178, 42, 0.36)');
    beamG.addColorStop(0.5, 'rgba(255, 246, 185, 0.72)');
    beamG.addColorStop(0.75, 'rgba(255, 178, 42, 0.36)');
    beamG.addColorStop(1, 'transparent');
    ctx.fillStyle = beamG;
    ctx.fillRect(-beamW, -540, beamW * 2, 540);
    ctx.restore();

    ctx.globalAlpha = fade * (0.25 + easeFall * 0.58);
    ctx.fillStyle = 'rgba(0,0,0,0.68)';
    ctx.beginPath();
    ctx.ellipse(0, 0, rad * (0.35 + easeFall * 0.65), rad * 0.68 * (0.35 + easeFall * 0.65), 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const sealR = rad * (0.42 + easeFall * 0.58);
    ctx.rotate(world.time * 1.4);
    ctx.strokeStyle = '#ffcf54';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, sealR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#fff5bd';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, sealR * 0.76, 0, Math.PI * 2);
    ctx.stroke();
    for (let k = 0; k < 8; k++) {
      ctx.save();
      ctx.rotate((k / 8) * Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 206, 78, 0.28)';
      ctx.beginPath();
      ctx.moveTo(sealR * 0.74, 0);
      ctx.quadraticCurveTo(sealR * 0.94, -sealR * 0.14, sealR * 1.1, 0);
      ctx.quadraticCurveTo(sealR * 0.94, sealR * 0.14, sealR * 0.74, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    ctx.translate(0, -z);
    const sc = (0.72 + easeFall * 0.38) * (rad / 155);
    ctx.scale(sc, sc);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = fade * 0.96;

    const pg = ctx.createRadialGradient(0, -10, 14, 0, -10, 160);
    pg.addColorStop(0, '#fffce0');
    pg.addColorStop(0.42, 'rgba(255, 196, 48, 0.88)');
    pg.addColorStop(0.75, 'rgba(255, 102, 20, 0.42)');
    pg.addColorStop(1, 'rgba(255, 80, 12, 0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(0, -10, 160, 0, Math.PI * 2);
    ctx.fill();

    const goldG = ctx.createLinearGradient(0, -116, 0, 72);
    goldG.addColorStop(0, '#fff7cc');
    goldG.addColorStop(0.45, '#ffd452');
    goldG.addColorStop(1, '#e68a1c');
    ctx.fillStyle = goldG;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;

    ctx.beginPath();
    ctx.roundRect(-40, 52, 80, 22, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c82814';
    ctx.beginPath();
    ctx.arc(0, 63, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = goldG;

    ctx.beginPath();
    ctx.roundRect(-48, -28, 96, 84, 26);
    ctx.fill();
    ctx.stroke();

    const fingers: [number, number, number, number][] = [
      [-41, -94, 18, 74],
      [-18, -112, 19, 90],
      [6, -108, 19, 86],
      [29, -88, 17, 68],
    ];
    fingers.forEach(([fx, fy, fw, fh]) => {
      ctx.beginPath();
      ctx.roundRect(fx, fy, fw, fh, 9);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(180, 72, 12, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(fx + 3, fy + fh * 0.35);
      ctx.lineTo(fx + fw - 3, fy + fh * 0.35);
      ctx.moveTo(fx + 3, fy + fh * 0.65);
      ctx.lineTo(fx + fw - 3, fy + fh * 0.65);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
    });

    ctx.save();
    ctx.translate(-56, 12);
    ctx.rotate(-0.52);
    ctx.beginPath();
    ctx.roundRect(-10, -46, 20, 58, 10);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = 'rgba(168, 52, 10, 0.65)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-36, -6);
    ctx.quadraticCurveTo(0, 6, 36, -4);
    ctx.moveTo(-26, 44);
    ctx.quadraticCurveTo(4, 16, 28, 38);
    ctx.stroke();

    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(145, 20, 12, 0.9)';
    ctx.beginPath();
    ctx.arc(0, 16, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffe585';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.font = 'bold 42px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff5c2';
    ctx.fillText('佛', 0, 18);
    ctx.restore();
  } else if (ef.kind === 'taiji_collide') {
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(ef.x || 0, ef.y || 0);
    const rad = ef.radius || 260;
    if (p < 0.55) {
      const sp = p / 0.55;
      const orbDist = rad * 0.86 * (1 - sp * sp);
      const ang = sp * Math.PI * 4.0;
      const r1 = 36 + sp * 16;

      const ringR = rad * (1.02 - sp * 0.24);
      ctx.save();
      ctx.rotate(-sp * 2.5);
      ctx.strokeStyle = 'rgba(155, 248, 255, 0.72)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 198, 92, 0.62)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, ringR * 0.88, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255, 92, 26, 0.72)';
      ctx.lineWidth = 18 * (1 - sp * 0.25);
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(8, orbDist), ang - 1.35, ang);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(64, 224, 255, 0.72)';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(8, orbDist), ang + Math.PI - 1.35, ang + Math.PI);
      ctx.stroke();

      const sx = Math.cos(ang) * orbDist;
      const sy = Math.sin(ang) * orbDist;
      const g1 = ctx.createRadialGradient(sx, sy, 4, sx, sy, r1 * 2.0);
      g1.addColorStop(0, '#ffffff');
      g1.addColorStop(0.28, '#ffd95e');
      g1.addColorStop(0.55, '#ff4d24');
      g1.addColorStop(1, 'transparent');
      ctx.fillStyle = g1;
      ctx.beginPath();
      ctx.arc(sx, sy, r1 * 2.0, 0, Math.PI * 2);
      ctx.fill();

      const mx = -sx;
      const my = -sy;
      const g2 = ctx.createRadialGradient(mx, my, 4, mx, my, r1 * 2.0);
      g2.addColorStop(0, '#ffffff');
      g2.addColorStop(0.28, '#bdf9ff');
      g2.addColorStop(0.55, '#28bfff');
      g2.addColorStop(1, 'transparent');
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.arc(mx, my, r1 * 2.0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const bp = (p - 0.55) / 0.45;
      const fade = 1 - bp;
      const curR = rad * (0.34 + Math.pow(bp, 0.38) * 0.9);
      ctx.globalAlpha = fade;

      ctx.save();
      ctx.rotate(-bp * 1.1);
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        ctx.strokeStyle = k % 2 === 0 ? '#ffe078' : '#8ef6ff';
        ctx.lineWidth = 4.5 - bp * 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * curR * 0.65, Math.sin(a) * curR * 0.65);
        ctx.lineTo(Math.cos(a) * curR * 1.24, Math.sin(a) * curR * 1.24);
        ctx.stroke();
      }
      ctx.restore();

      ctx.rotate(bp * 2.4);
      ctx.fillStyle = 'rgba(255, 88, 30, 0.72)';
      ctx.beginPath();
      ctx.arc(0, 0, curR, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.arc(0, curR * 0.5, curR * 0.5, Math.PI * 0.5, -Math.PI * 0.5, true);
      ctx.arc(0, -curR * 0.5, curR * 0.5, Math.PI * 0.5, -Math.PI * 0.5, false);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(56, 224, 255, 0.72)';
      ctx.beginPath();
      ctx.arc(0, 0, curR, Math.PI * 0.5, -Math.PI * 0.5);
      ctx.arc(0, -curR * 0.5, curR * 0.5, -Math.PI * 0.5, Math.PI * 0.5, true);
      ctx.arc(0, curR * 0.5, curR * 0.5, -Math.PI * 0.5, Math.PI * 0.5, false);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#c4fbff';
      ctx.beginPath();
      ctx.arc(0, -curR * 0.5, curR * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe278';
      ctx.beginPath();
      ctx.arc(0, curR * 0.5, curR * 0.14, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 7 * fade;
      ctx.beginPath();
      ctx.arc(0, 0, curR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#8ef6ff';
      ctx.lineWidth = 3 * fade;
      ctx.beginPath();
      ctx.arc(0, 0, curR * 1.12, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (ef.kind === 'ice_pillar') {
    const grow = Math.min(1, p * 5.2);
    const fade = p > 0.62 ? (1 - p) / 0.38 : 1;
    const h = 128 * grow;
    ctx.translate(ef.x || 0, ef.y || 0);
    ctx.globalAlpha = fade;
    ctx.globalCompositeOperation = 'lighter';

    ctx.strokeStyle = '#9cf8ff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 6, 38 * grow, 16 * grow, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#d4fcff';
    ctx.beginPath();
    ctx.moveTo(-22, 6);
    ctx.lineTo(-4, -h);
    ctx.lineTo(2, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#28c4ff';
    ctx.beginPath();
    ctx.moveTo(2, 6);
    ctx.lineTo(-4, -h);
    ctx.lineTo(16, -h * 0.84);
    ctx.lineTo(24, 6);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-22, 6);
    ctx.lineTo(-4, -h);
    ctx.lineTo(16, -h * 0.84);
    ctx.lineTo(24, 6);
    ctx.closePath();
    ctx.moveTo(-4, -h);
    ctx.lineTo(2, 6);
    ctx.stroke();

    ctx.fillStyle = '#6cf0ff';
    ctx.beginPath();
    ctx.moveTo(-34, 9);
    ctx.lineTo(-40, -h * 0.56);
    ctx.lineTo(-12, 5);
    ctx.closePath();
    ctx.moveTo(34, 9);
    ctx.lineTo(42, -h * 0.62);
    ctx.lineTo(12, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (ef.kind === 'pull_tether') {
    ctx.globalCompositeOperation = 'lighter';
    const fade = 1 - p;
    ctx.globalAlpha = fade;
    const x1 = ef.x1 || 0;
    const y1 = ef.y1 || 0;
    const x2 = ef.x2 || 0;
    const y2 = ef.y2 || 0;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const col = ef.color || '#ffd966';

    [-1, 1].forEach((side) => {
      ctx.strokeStyle = side === 1 ? col : '#ffffff';
      ctx.lineWidth = (side === 1 ? 5 : 2.2) * (1 - p * 0.42);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let s = 0; s <= 12; s++) {
        const frac = s / 12;
        const wave = Math.sin(frac * Math.PI * 3.5 + world.time * 26) * 11 * side * Math.sin(frac * Math.PI);
        const px = x1 + dx * frac + nx * wave;
        const py = y1 + dy * frac + ny * wave;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    });

    const links = Math.max(3, Math.min(8, Math.floor(len / 48)));
    const ang = Math.atan2(dy, dx);
    for (let l = 1; l < links; l++) {
      const frac = l / links;
      const lx = x1 + dx * frac;
      const ly = y1 + dy * frac;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(ang);
      ctx.strokeStyle = '#fff5c2';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 7, 4.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    (
      [
        [x1, y1],
        [x2, y2],
      ] as [number, number][]
    ).forEach(([ax, ay]) => {
      const ag = ctx.createRadialGradient(ax, ay, 1, ax, ay, 16);
      ag.addColorStop(0, '#ffffff');
      ag.addColorStop(0.5, col);
      ag.addColorStop(1, 'transparent');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(ax, ay, 16, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (ef.kind === 'seal_stamp') {
    const fade = Math.min(1, (1 - p) * 1.4);
    ctx.globalAlpha = fade;
    ctx.translate((ef.x || 0) - 76, (ef.y || 0) - 10 - p * 29);
    const sc = 0.54 + 0.17 * Math.sin(Math.min(1, p * 4) * Math.PI * 0.5);
    ctx.scale(sc, sc);
    const txt = ef.text || '龍';
    const boxW = Math.max(58, txt.length * 36 + 22);
    const col = ef.color || '#ffe17a';

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const sg = ctx.createRadialGradient(0, 0, 6, 0, 0, boxW * 0.82);
    sg.addColorStop(0, col + '55');
    sg.addColorStop(1, 'transparent');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(0, 0, boxW * 0.82, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = 'rgba(136, 18, 12, 0.78)';
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(-boxW * 0.5, -29, boxW, 58, 6);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#fff5c2';
    ctx.beginPath();
    ctx.roundRect(-boxW * 0.5 + 4, -25, boxW - 8, 50, 3);
    ctx.stroke();

    ctx.globalCompositeOperation = 'lighter';
    ctx.font = 'bold 38px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff9db';
    ctx.fillText(txt, 0, 2);
  } else if (ef.kind === 'afterimage') {
    ctx.globalCompositeOperation = 'lighter';
    const fade = 1 - p;
    ctx.globalAlpha = fade * 0.56;
    if (ef.charId && CHAMPIONS[ef.charId]) {
      const def = CHAMPIONS[ef.charId];
      ctx.translate(ef.x || 0, ef.y || 0);
      const ag = ctx.createRadialGradient(0, -28, 2, 0, -28, 38);
      ag.addColorStop(0, (ef.color || def.col.aura) + '99');
      ag.addColorStop(1, 'transparent');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(0, -28, 38, 0, Math.PI * 2);
      ctx.fill();
      drawWuxiaRig(ctx, def, {
        time: world.time,
        dir: Math.cos(ef.facing || 0) >= 0 ? 1 : -1,
        moving: true,
        attackAnim: 0.25,
        castPose: 0.45,
      });
    } else {
      ctx.fillStyle = ef.color || '#6ce8ff';
      ctx.beginPath();
      ctx.arc(ef.x || 0, (ef.y || 0) - 26, 24 * (1 - p * 0.25), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (ef.kind === 'sky_sword') {
    // MỘ DUNG PHỤC R: GIANT CELESTIAL STARLIGHT SWORD PLUNGING FROM THE HEAVENS!
    const fallP = Math.min(1, p / 0.42);
    const easeFall = fallP * fallP * fallP;
    const z = (1 - easeFall) * 380;
    const fade = p > 0.62 ? (1 - p) / 0.38 : 1;
    const col = ef.color || '#9ab8ff';
    const rad = ef.radius || 120;
    const sc = rad / 120;

    ctx.save();
    ctx.translate(ef.x || 0, ef.y || 0);
    ctx.globalCompositeOperation = 'lighter';

    // 1. Vertical Silver Starlight Sky-Beam Shaft
    ctx.globalAlpha = fade * (0.25 + easeFall * 0.45);
    const bw = 28 * sc;
    const bg = ctx.createLinearGradient(-bw, 0, bw, 0);
    bg.addColorStop(0, 'transparent');
    bg.addColorStop(0.5, col + 'bb');
    bg.addColorStop(1, 'transparent');
    ctx.fillStyle = bg;
    ctx.fillRect(-bw, -460, bw * 2, 460);

    // 2. Ground Star-Seal Impact Ring
    ctx.globalAlpha = fade * 0.82;
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 4, rad * 0.55 * (0.35 + easeFall * 0.65), rad * 0.28 * (0.35 + easeFall * 0.65), 0, 0, Math.PI * 2);
    ctx.stroke();

    // 3. Descending Giant Faceted Celestial Blade!
    ctx.translate(0, -z);
    ctx.scale(sc, sc);
    ctx.globalAlpha = fade * 0.96;

    // Blade Halves (White-Silver Left / Indigo-Gold Right)
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#eef6ff';
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(-14, -36);
    ctx.lineTo(-10, -142);
    ctx.lineTo(0, -142);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(14, -36);
    ctx.lineTo(10, -142);
    ctx.lineTo(0, -142);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = '#4856a7';
    ctx.beginPath();
    ctx.moveTo(0, -126);
    ctx.lineTo(-5, -111);
    ctx.lineTo(0, -65);
    ctx.lineTo(5, -111);
    ctx.fill();
    // Ornate Winged Gold Cross-Guard & Pommel
    ctx.fillStyle = '#ffe285';
    ctx.beginPath();
    ctx.moveTo(0, -134);
    ctx.lineTo(-34, -152);
    ctx.lineTo(-26, -162);
    ctx.lineTo(0, -146);
    ctx.lineTo(26, -162);
    ctx.lineTo(34, -152);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-4.5, -184, 9, 36);
    ctx.beginPath();
    ctx.arc(0, -188, 7, 0, Math.PI * 2);
    ctx.fill();

    // Blazing Tip Star-Flare on Impact
    if (fallP >= 0.85) {
      const fl = 38 * fade;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(fl, 6);
      ctx.lineTo(fl * 0.2, 6 - fl * 0.2);
      ctx.lineTo(0, 6 - fl);
      ctx.lineTo(-fl * 0.2, 6 - fl * 0.2);
      ctx.lineTo(-fl, 6);
      ctx.lineTo(-fl * 0.2, 6 + fl * 0.2);
      ctx.lineTo(0, 6 + fl);
      ctx.lineTo(fl * 0.2, 6 + fl * 0.2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else if (ef.kind === 'venom_ice_pillar') {
    // DU THẢN CHI R / PASSIVE: JAGGED EMERALD-CYAN TOXIC ICE CRYSTAL CLUSTER!
    const grow = Math.min(1, p * 5.2);
    const fade = p > 0.62 ? (1 - p) / 0.38 : 1;
    const h = 136 * grow;
    ctx.translate(ef.x || 0, ef.y || 0);
    ctx.globalAlpha = fade;
    ctx.globalCompositeOperation = 'lighter';

    // Toxic Frost Fracture Ring
    ctx.strokeStyle = '#4ef5b8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 6, 44 * grow, 18 * grow, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Main Jade-Cyan Prism Crystal Spire
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#d6fff5';
    ctx.beginPath();
    ctx.moveTo(-24, 6);
    ctx.lineTo(-5, -h);
    ctx.lineTo(2, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2ad99b';
    ctx.beginPath();
    ctx.moveTo(2, 6);
    ctx.lineTo(-5, -h);
    ctx.lineTo(18, -h * 0.82);
    ctx.lineTo(26, 6);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-24, 6);
    ctx.lineTo(-5, -h);
    ctx.lineTo(18, -h * 0.82);
    ctx.lineTo(26, 6);
    ctx.closePath();
    ctx.moveTo(-5, -h);
    ctx.lineTo(2, 6);
    ctx.stroke();

    // Angled Venom-Frost Side Shards
    ctx.fillStyle = '#5cf7d2';
    ctx.beginPath();
    ctx.moveTo(-36, 9);
    ctx.lineTo(-44, -h * 0.58);
    ctx.lineTo(-14, 5);
    ctx.closePath();
    ctx.moveTo(36, 9);
    ctx.lineTo(44, -h * 0.64);
    ctx.lineTo(14, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (ef.kind === 'taiji_cannon') {
    // HƯ TRÚC R: GIANT 780PX PIERCING YIN-YANG DOUBLE-HELIX BEAM CANNON!
    const x1 = ef.x1 || 0;
    const y1 = ef.y1 || 0;
    const x2 = ef.x2 || 0;
    const y2 = ef.y2 || 0;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);
    const punch = p < 0.14 ? p / 0.14 : p > 0.72 ? (1 - p) / 0.28 : 1;
    const halfW = (ef.width || 56) * (0.65 + 0.35 * punch);

    ctx.save();
    ctx.translate(x1, y1);
    ctx.rotate(ang);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0, Math.min(1, punch));

    // Outer Yin-Yang split thermal glow (Crimson Yang top, Cyan Yin bottom)
    const beamGrad = ctx.createLinearGradient(0, -halfW * 1.4, 0, halfW * 1.4);
    beamGrad.addColorStop(0, 'rgba(255, 84, 34, 0)');
    beamGrad.addColorStop(0.24, 'rgba(255, 102, 42, 0.78)');
    beamGrad.addColorStop(0.5, 'rgba(255, 250, 232, 0.96)');
    beamGrad.addColorStop(0.76, 'rgba(72, 238, 255, 0.78)');
    beamGrad.addColorStop(1, 'rgba(64, 224, 255, 0)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(0, -halfW * 1.4, len, halfW * 2.8);

    // Blazing white-gold inner core
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, -halfW * 0.34, len, halfW * 0.68);

    // Double-Helix Fire & Ice Coils racing along the entire 780px beam
    const segs = 32;
    for (let strand = 0; strand < 2; strand++) {
      ctx.beginPath();
      for (let s = 0; s <= segs; s++) {
        const f = s / segs;
        const bx = f * len;
        const phase = f * 16 - world.time * 24 + strand * Math.PI;
        const by = Math.sin(phase) * halfW * 0.92;
        if (s === 0) ctx.moveTo(bx, by);
        else ctx.lineTo(bx, by);
      }
      ctx.strokeStyle = strand === 0 ? '#ff6428' : '#58f2ff';
      ctx.lineWidth = 6.5;
      ctx.stroke();
      ctx.strokeStyle = '#fff9df';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // Muzzle Yin-Yang Shock Rings pulsing along barrel
    for (let k = 0; k < 4; k++) {
      const rf = (p * 2.2 + k * 0.25) % 1;
      const rx = 28 + rf * (len - 56);
      ctx.strokeStyle = k % 2 === 0 ? '#ff9d4a' : '#8ef7ff';
      ctx.lineWidth = 3.2 * (1 - rf * 0.4);
      ctx.beginPath();
      ctx.ellipse(rx, 0, 12, halfW * (0.9 + rf * 0.35), 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Muzzle Flare Orb
    const mg = ctx.createRadialGradient(14, 0, 6, 14, 0, halfW * 1.65);
    mg.addColorStop(0, '#ffffff');
    mg.addColorStop(0.42, '#ffe899');
    mg.addColorStop(0.72, 'rgba(92, 240, 255, 0.55)');
    mg.addColorStop(1, 'transparent');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(14, 0, halfW * 1.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (ef.kind === 'constellation_slash') {
    // MỘ DUNG PHỤC R: BIG DIPPER STAR-NODE OMNISLASH CUT ACROSS SCREEN!
    const x1 = ef.x1 || 0;
    const y1 = ef.y1 || 0;
    const x2 = ef.x2 || 0;
    const y2 = ef.y2 || 0;
    const fade = 1 - p;
    const col = ef.color || '#a8c6ff';
    const w = (ef.width || 16) * (0.45 + fade * 0.9);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0, fade);
    ctx.lineCap = 'round';

    // Outer starlight ribbon
    ctx.strokeStyle = col;
    ctx.lineWidth = w * 1.4;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Inner blinding silver-white cut
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, w * 0.42);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // 4-point Big Dipper Star Flares at both nodes
    const drawStar = (sx: number, sy: number, r: number) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(sx, sy - r);
      ctx.lineTo(sx + r * 0.24, sy - r * 0.24);
      ctx.lineTo(sx + r, sy);
      ctx.lineTo(sx + r * 0.24, sy + r * 0.24);
      ctx.lineTo(sx, sy + r);
      ctx.lineTo(sx - r * 0.24, sy + r * 0.24);
      ctx.lineTo(sx - r, sy);
      ctx.lineTo(sx - r * 0.24, sy - r * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffe588';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 0.48, 0, Math.PI * 2);
      ctx.stroke();
    };
    drawStar(x1, y1, (14 + w * 0.7) * fade);
    drawStar(x2, y2, (20 + w * 0.9) * fade);
    ctx.restore();
  } else if (ef.kind === 'lotus_chain') {
    // CƯU MA TRÍ W: GOLDEN LOTUS BUDDHIST CHAIN ARC!
    const x1 = ef.x1 || 0;
    const y1 = ef.y1 || 0;
    const x2 = ef.x2 || 0;
    const y2 = ef.y2 || 0;
    const fade = 1 - p;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0, fade);
    ctx.strokeStyle = '#ffbe38';
    ctx.lineWidth = 6 * fade + 1.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    const steps = 6;
    for (let k = 1; k < steps; k++) {
      const f = k / steps;
      const j = (k % 2 === 0 ? 1 : -1) * 14 * Math.sin(p * 12 + k);
      ctx.lineTo(x1 + (x2 - x1) * f + j, y1 + (y2 - y1) * f - j * 0.6);
    }
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = '#fff7cc';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Blooming golden lotus halo at destination
    ctx.translate(x2, y2);
    ctx.rotate(world.time * 3);
    ctx.strokeStyle = '#ffe16b';
    ctx.lineWidth = 2.4;
    for (let pet = 0; pet < 6; pet++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.ellipse(18 * (0.5 + p * 0.6), 0, 12, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

export function drawFloaters(ctx: CanvasRenderingContext2D, world: WorldState) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < world.floaters.length; i++) {
    const f = world.floaters[i];
    const p = f.t / Math.max(0.01, f.life);
    const alpha = p > 0.7 ? (1 - p) / 0.3 : 1;
    const pop = p < 0.14 ? 0.75 + (p / 0.14) * 0.45 : p < 0.28 ? 1.2 - ((p - 0.14) / 0.14) * 0.2 : 1;
    ctx.save();
    ctx.translate(f.x, f.y - 46);
    ctx.scale(pop, pop);
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = `800 ${f.size}px system-ui, "Palatino Linotype", serif`;
    ctx.strokeStyle = 'rgba(0,0,0,0.92)';
    ctx.lineWidth = f.crit ? 5 : 3.5;
    ctx.strokeText(f.text, 0, 0);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}
