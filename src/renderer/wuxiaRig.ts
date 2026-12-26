import { CHAMPIONS } from '../data/champions';
import type { ArenaId, ChampionDef, ChampionId, Unit, Vec2, WorldState } from '../types/game';

export interface RigPoseState {
  time?: number;
  seed?: number;
  dir?: number;
  moving?: boolean;
  attackAnim?: number;
  castPose?: number;
  windup?: { t: number; dur: number; color: string; label?: string } | null;
  mood?: string;
  portrait?: boolean;
  isHero?: boolean;
  isBoss?: boolean;
}

/* ---- STUDIO 3/4 PERSPECTIVE CEL-SHADED WUXIA CHARACTER VECTOR RIG ---- */
export function drawWuxiaRig(c: CanvasRenderingContext2D, def: ChampionDef, st: RigPoseState) {
  const col = def.col;
  const id = def.id;
  const t = st.time || 0;
  const dir = (st.dir ?? 1) >= 0 ? 1 : -1;
  const stride = st.moving ? Math.sin(t * 15 + (st.seed || 0)) : 0;
  const breathe = Math.sin(t * 3.4 + (st.seed || 0)) * 1.3;
  const swing = (st.attackAnim || 0) > 0 ? Math.sin((st.attackAnim || 0) * Math.PI) : 0;
  const cast = (st.castPose || 0) > 0 ? Math.min(1, (st.castPose || 0) * 3) : 0;
  const wind = st.windup ? Math.min(1, st.windup.t / Math.max(0.1, st.windup.dur)) : 0;
  const isPortrait = !!st.portrait;
  const INK = '#140e0b';

  c.save();
  c.scale(dir, 1);

  // 0. Back Halo / Dharma Wheel (Cưu Ma Trí & Vô Danh Thần Tăng)
  if (id === 'cuu_ma_tri' || id === 'vo_danh_than_tang') {
    c.save();
    c.translate(-2, -40 + breathe * 0.5);
    c.rotate(t * (id === 'cuu_ma_tri' ? 1.65 : 0.75) * dir);
    c.globalCompositeOperation = 'lighter';
    const wr = id === 'cuu_ma_tri' ? 28 : 26;
    const haloG = c.createRadialGradient(0, 0, 4, 0, 0, wr * 1.25);
    haloG.addColorStop(0, id === 'cuu_ma_tri' ? 'rgba(255,155,40,0.45)' : 'rgba(255,240,165,0.45)');
    haloG.addColorStop(1, 'transparent');
    c.fillStyle = haloG;
    c.beginPath();
    c.arc(0, 0, wr * 1.25, 0, Math.PI * 2);
    c.fill();

    c.strokeStyle = id === 'cuu_ma_tri' ? '#ffd262' : '#fff0a8';
    c.lineWidth = 2.4;
    c.beginPath();
    c.arc(0, 0, wr, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 1.3;
    c.beginPath();
    c.arc(0, 0, wr * 0.68, 0, Math.PI * 2);
    c.stroke();
    const spokes = id === 'cuu_ma_tri' ? 8 : 12;
    for (let k = 0; k < spokes; k++) {
      const a = (k / spokes) * Math.PI * 2;
      c.beginPath();
      c.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
      c.lineTo(Math.cos(a) * wr, Math.sin(a) * wr);
      c.stroke();
      if (id === 'cuu_ma_tri') {
        c.fillStyle = '#ff6b24';
        c.beginPath();
        c.arc(Math.cos(a) * wr, Math.sin(a) * wr, 2.8, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  }

  // 1. Flowing Back Cape / Cloak
  const capeWave = Math.sin(t * 6.5 + (st.seed || 0)) * (st.moving ? 6 : 2.5);
  if (id === 'tieu_phong' || id === 'mo_dung_phuc' || id === 'cuu_ma_tri' || id === 'doan_du') {
    c.fillStyle =
      id === 'tieu_phong'
        ? '#6b2016'
        : id === 'mo_dung_phuc'
          ? '#182a4f'
          : id === 'cuu_ma_tri'
            ? '#7a120b'
            : '#d8e7f5';
    c.strokeStyle = INK;
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(-7, -38 + breathe);
    c.quadraticCurveTo(
      -22 - Math.abs(stride) * 5,
      -22 + capeWave * 0.4,
      -20 - Math.abs(stride) * 7,
      -4 + capeWave * 0.5
    );
    c.lineTo(-4, -8);
    c.closePath();
    c.fill();
    c.stroke();
  }

  // 2. Animated Legs & Martial Boots
  if (!isPortrait) {
    const lLegX = -5 - stride * 7;
    const rLegX = 5 + stride * 7;
    const lLegY = -2 + Math.max(0, stride) * 3;
    const rLegY = -2 + Math.max(0, -stride) * 3;
    c.strokeStyle = INK;
    c.lineWidth = 1.7;
    c.fillStyle = '#1b1715';
    c.beginPath();
    c.roundRect(lLegX - 4, -17, 8, 15, 3);
    c.fill();
    c.stroke();
    c.fillStyle = '#2b231e';
    c.beginPath();
    c.ellipse(lLegX + 2, lLegY, 7, 3.6, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#1e1916';
    c.beginPath();
    c.roundRect(rLegX - 4, -17, 8, 15, 3);
    c.fill();
    c.stroke();
    c.fillStyle = '#332922';
    c.beginPath();
    c.ellipse(rLegX + 2.5, rLegY, 7.5, 3.8, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }

  // 3. Layered Cel-Shaded Hanfu / Kasaya Skirt
  const torsoLean = swing * 0.16 + (st.moving ? 0.08 : 0) - wind * 0.14;
  c.save();
  c.translate(0, -14 + breathe);
  c.rotate(torsoLean);

  if (!isPortrait) {
    const skirtGrad = c.createLinearGradient(-15, -4, 15, 12);
    skirtGrad.addColorStop(0, col.robe);
    skirtGrad.addColorStop(0.55, col.inner);
    skirtGrad.addColorStop(1, col.robe);
    c.fillStyle = skirtGrad;
    c.strokeStyle = INK;
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(-11, -5);
    c.lineTo(11, -5);
    c.lineTo(16 + stride * 3, 12);
    c.lineTo(2, 10);
    c.lineTo(-16 - stride * 3, 12);
    c.closePath();
    c.fill();
    c.stroke();
    c.strokeStyle = col.sash;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-14 - stride * 3, 10.5);
    c.lineTo(2, 8.5);
    c.lineTo(14 + stride * 3, 10.5);
    c.stroke();
  }

  // 4. Back Arm
  const lArmAng = -0.35 - swing * 0.65 - cast * 0.55 - wind * 0.7;
  c.save();
  c.translate(-10, -21);
  c.rotate(lArmAng);
  c.fillStyle = col.robe;
  c.strokeStyle = INK;
  c.lineWidth = 1.7;
  c.beginPath();
  c.moveTo(-4, -3);
  c.lineTo(14, -2);
  c.lineTo(12, 9);
  c.lineTo(-5, 6);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = col.skin;
  c.beginPath();
  c.arc(15, 2, 4.2, 0, Math.PI * 2);
  c.fill();
  c.stroke();

  if (id === 'doan_du') {
    c.fillStyle = '#e8f8f5';
    c.strokeStyle = '#3dc9a8';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(15, 2);
    c.arc(15, 2, 14, -1.1, 0.35);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (id === 'dinh_xuan_thu') {
    c.fillStyle = '#3be882';
    c.strokeStyle = '#0f301e';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(15, 2);
    c.arc(15, 2, 16, -1.2, 0.4);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (id === 'doan_dien_khanh') {
    c.strokeStyle = '#9aa3ad';
    c.lineWidth = 3.2;
    c.beginPath();
    c.moveTo(15, -6);
    c.lineTo(19, 26);
    c.stroke();
  } else if (id === 'hu_truc') {
    c.save();
    c.globalCompositeOperation = 'lighter';
    const ig = c.createRadialGradient(17, 2, 1, 17, 2, 10);
    ig.addColorStop(0, '#fff');
    ig.addColorStop(0.5, '#4ee6ff');
    ig.addColorStop(1, 'transparent');
    c.fillStyle = ig;
    c.beginPath();
    c.arc(17, 2, 10, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  c.restore();

  // 5. Sculpted Upper Torso & Lapels
  const shW = id === 'tieu_phong' || id === 'cuu_ma_tri' ? 16 : id === 'mo_dung_phuc' ? 14.5 : 13;
  const torsoG = c.createLinearGradient(-shW, -28, shW, 0);
  torsoG.addColorStop(0, col.robe);
  torsoG.addColorStop(0.45, col.inner);
  torsoG.addColorStop(1, col.robe);
  c.fillStyle = torsoG;
  c.strokeStyle = INK;
  c.lineWidth = 1.9;
  c.beginPath();
  c.moveTo(-shW, -24);
  c.quadraticCurveTo(0, -29, shW, -24);
  c.lineTo(shW - 3.5, -3);
  c.lineTo(-shW + 3.5, -3);
  c.closePath();
  c.fill();
  c.stroke();

  c.strokeStyle = col.sash;
  c.lineWidth = 2.6;
  c.beginPath();
  c.moveTo(-6, -26);
  c.lineTo(4, -10);
  c.moveTo(7, -26);
  c.lineTo(-2, -13);
  c.stroke();

  c.fillStyle = col.sash;
  c.strokeStyle = INK;
  c.lineWidth = 1.5;
  c.beginPath();
  c.roundRect(-shW + 2.5, -8, (shW - 2.5) * 2, 6, 2);
  c.fill();
  c.stroke();
  c.fillStyle = col.glow;
  c.beginPath();
  c.arc(2, -5, 3, 0, Math.PI * 2);
  c.fill();

  if (id === 'tieu_phong') {
    c.fillStyle = '#856548';
    c.strokeStyle = INK;
    c.lineWidth = 1.5;
    c.beginPath();
    c.ellipse(-11, -24, 7.5, 5.5, -0.25, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.ellipse(11, -24, 7.5, 5.5, 0.25, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#d99838';
    c.beginPath();
    c.arc(-11, -2, 4.2, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.arc(-11, -6.8, 2.7, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  } else if (id === 'hu_truc') {
    for (let b = 0; b < 7; b++) {
      const bx = -8 + b * 2.7;
      const by = -22 + Math.sin((b / 6) * Math.PI) * 10;
      c.fillStyle = b % 2 === 0 ? '#d98f32' : '#7a4518';
      c.strokeStyle = INK;
      c.lineWidth = 0.9;
      c.beginPath();
      c.arc(bx, by, 2.3, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
  } else if (id === 'cuu_ma_tri') {
    c.fillStyle = '#d99b26';
    c.strokeStyle = INK;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(-15, -25);
    c.lineTo(13, -11);
    c.lineTo(11, -5);
    c.lineTo(-15, -18);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (id === 'mo_dung_phuc') {
    c.fillStyle = '#b9cef2';
    c.strokeStyle = INK;
    c.lineWidth = 1.5;
    c.beginPath();
    c.ellipse(-12, -23, 6.5, 4.5, -0.3, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.ellipse(12, -23, 6.5, 4.5, 0.3, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  } else if (id === 'vo_danh_than_tang') {
    c.fillStyle = '#7d7362';
    c.strokeStyle = '#3b352d';
    c.lineWidth = 1.1;
    c.fillRect(-8, -19, 6, 7);
    c.strokeRect(-8, -19, 6, 7);
  }

  // 6. Head, Face, Eyes & Headgear
  c.save();
  c.translate(1, -36);
  c.fillStyle = col.skin;
  c.fillRect(-3.5, 5, 7, 7);

  if (col.hair !== 'bald' && col.hair !== 'bald_white') {
    c.fillStyle = col.hair === 'crown' ? '#1c1412' : col.hair;
    c.strokeStyle = INK;
    c.lineWidth = 1.6;
    c.beginPath();
    c.arc(-2, -1, 12.2, Math.PI * 0.45, Math.PI * 1.72);
    c.lineTo(-12, 13 + capeWave * 0.25);
    c.lineTo(-3, 9);
    c.closePath();
    c.fill();
    c.stroke();
  }

  const skinG = c.createRadialGradient(2, -3, 2, 0, 0, 13);
  skinG.addColorStop(0, '#ffe8d2');
  skinG.addColorStop(0.75, col.skin);
  skinG.addColorStop(1, '#c49674');
  c.fillStyle = skinG;
  c.strokeStyle = INK;
  c.lineWidth = 1.7;
  c.beginPath();
  c.moveTo(-9, -6);
  c.quadraticCurveTo(-10, 5, -1, 10.5);
  c.quadraticCurveTo(9, 9.5, 10.5, 1);
  c.quadraticCurveTo(11, -10, 0, -11.5);
  c.quadraticCurveTo(-9, -11, -9, -6);
  c.closePath();
  c.fill();
  c.stroke();

  const fierce =
    swing > 0.1 ||
    wind > 0.05 ||
    st.mood === 'fierce' ||
    id === 'tieu_phong' ||
    id === 'cuu_ma_tri' ||
    id === 'doan_dien_khanh';
  c.strokeStyle = col.hair === 'bald_white' || id === 'dinh_xuan_thu' ? '#f2f6fa' : '#1a120e';
  c.lineWidth = id === 'tieu_phong' || id === 'vo_danh_than_tang' ? 2.4 : 1.8;
  c.lineCap = 'round';
  c.beginPath();
  if (id === 'vo_danh_than_tang') {
    c.moveTo(-4, -3.5);
    c.quadraticCurveTo(-9, -2, -13, 3);
    c.moveTo(4, -3.5);
    c.quadraticCurveTo(10, -2, 14, 2);
  } else {
    c.moveTo(-4.5, fierce ? -4.2 : -3.5);
    c.lineTo(0.2, fierce ? -2.4 : -3.8);
    c.moveTo(3.2, fierce ? -2.4 : -3.8);
    c.lineTo(8.5, fierce ? -4.4 : -3.4);
  }
  c.stroke();

  const eyeGlow = wind > 0.1 || cast > 0.1;
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.ellipse(-1.8, -0.5, 2.4, 1.7, 0, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.ellipse(5.8, -0.5, 2.4, 1.7, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = eyeGlow ? col.glow : id === 'cuu_ma_tri' ? '#c93818' : '#181414';
  c.beginPath();
  c.arc(-1.2, -0.5, 1.45, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.arc(6.2, -0.5, 1.45, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.arc(-1.7, -1.1, 0.55, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.arc(5.7, -1.1, 0.55, 0, Math.PI * 2);
  c.fill();

  c.strokeStyle = '#8a5d42';
  c.lineWidth = 1.1;
  c.beginPath();
  c.moveTo(3, 1.2);
  c.lineTo(3.8, 3.2);
  c.stroke();
  c.strokeStyle = '#6e3d2c';
  c.lineWidth = 1.3;
  c.beginPath();
  if (fierce && id !== 'vo_danh_than_tang') {
    c.moveTo(0.5, 6);
    c.lineTo(5.5, 5.5);
  } else {
    c.moveTo(0.5, 5.5);
    c.quadraticCurveTo(3, 7, 5.5, 5.3);
  }
  c.stroke();

  if (id === 'dinh_xuan_thu' || id === 'vo_danh_than_tang') {
    c.fillStyle = '#eef3f7';
    c.strokeStyle = '#8b96a3';
    c.lineWidth = 1.1;
    c.beginPath();
    c.moveTo(-4, 6);
    c.quadraticCurveTo(3, 22, 8, 6);
    c.quadraticCurveTo(2, 11, -4, 6);
    c.fill();
    c.stroke();
  } else if (id === 'tieu_phong') {
    c.strokeStyle = 'rgba(30,22,18,0.45)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.arc(2, 7.5, 4.5, 0.2, Math.PI - 0.2);
    c.stroke();
  } else if (id === 'doan_dien_khanh') {
    c.strokeStyle = '#8f251b';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(4.5, -5);
    c.lineTo(7.5, 5.5);
    c.stroke();
  }

  if (col.hair === 'iron_mask') {
    // DU THẢN CHI (Thiết Đầu Nhân): Wild Dark Back Hair + Riveted Dark Iron Helmet-Mask + Glowing Jade-Cyan Eyes!
    c.fillStyle = '#151820';
    c.strokeStyle = INK;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(-8, -8);
    c.lineTo(-17, -11);
    c.lineTo(-13, -3);
    c.lineTo(-19, 3);
    c.lineTo(-10, 6);
    c.closePath();
    c.fill();
    c.stroke();

    // Metallic Iron Helmet-Mask Shell (3D Shaded Gunmetal Gradient)
    const mg = c.createLinearGradient(-10, -14, 12, 10);
    mg.addColorStop(0, '#5a6675');
    mg.addColorStop(0.45, '#343c47');
    mg.addColorStop(1, '#181c22');
    c.fillStyle = mg;
    c.strokeStyle = INK;
    c.lineWidth = 1.8;
    c.beginPath();
    c.roundRect(-11.5, -13.5, 23, 24.5, [10, 10, 7, 7]);
    c.fill();
    c.stroke();

    // Forged Center Ridge + Iron Brow Band + Rivets
    c.strokeStyle = '#7e8c9e';
    c.lineWidth = 1.3;
    c.beginPath();
    c.moveTo(1.5, -13);
    c.lineTo(1.5, 10);
    c.stroke();
    c.fillStyle = '#202630';
    c.fillRect(-10.5, -4, 21, 5.2);
    // Brass Rivets on Mask
    c.fillStyle = '#c9a664';
    [
      [-8, -9],
      [9, -9],
      [-7.5, 6.5],
      [8.5, 6.5],
    ].forEach(([rx, ry]) => {
      c.beginPath();
      c.arc(rx, ry, 1.35, 0, Math.PI * 2);
      c.fill();
    });

    // Eerie Glowing Ice-Silkworm Jade-Cyan Eyes Peering Through Visor Slit
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = '#6effdf';
    c.beginPath();
    c.ellipse(-2.2, -1.4, 3.0, 1.45, -0.1, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.ellipse(6.2, -1.4, 3.0, 1.45, 0.1, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(-1.8, -1.4, 1.0, 0, Math.PI * 2);
    c.arc(6.5, -1.4, 1.0, 0, Math.PI * 2);
    c.fill();
    c.restore();

    // Breathing Grille Slits on Lower Iron Mask
    c.strokeStyle = '#0e1116';
    c.lineWidth = 1.3;
    for (let g = -2; g <= 2; g++) {
      c.beginPath();
      c.moveTo(1.5 + g * 2.4, 4.2);
      c.lineTo(1.5 + g * 2.4, 8.2);
      c.stroke();
    }
  } else if (col.hair === 'bald' || col.hair === 'bald_white') {
    c.fillStyle = '#e8b33c';
    for (let r = 0; r < 2; r++) {
      for (let k = -1; k <= 1; k++) {
        c.beginPath();
        c.arc(1.5 + k * 2.7, -8.5 + r * 2.3, 0.9, 0, Math.PI * 2);
        c.fill();
      }
    }
  } else if (col.hair === 'crown') {
    c.fillStyle = '#e8ad2c';
    c.strokeStyle = INK;
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(-11, -5);
    c.lineTo(-10, -14);
    c.lineTo(-5, -10);
    c.lineTo(0, -18);
    c.lineTo(5, -10);
    c.lineTo(10, -14);
    c.lineTo(11, -5);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = '#e02418';
    c.strokeStyle = '#fff0a8';
    c.lineWidth = 1.2;
    c.beginPath();
    c.arc(0, -10.5, 3.3, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  } else {
    c.fillStyle = col.hair;
    c.strokeStyle = INK;
    c.lineWidth = 1.6;
    c.beginPath();
    c.arc(0, -3.5, 11.4, Math.PI * 0.98, Math.PI * 2.08);
    c.lineTo(10, -4);
    c.lineTo(6, -7.5);
    c.lineTo(2, -4.5);
    c.lineTo(-4, -7.5);
    c.lineTo(-9, -3);
    c.closePath();
    c.fill();
    c.stroke();
    c.beginPath();
    c.ellipse(-2, -15, 5.2, 4.4, -0.15, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    if (id === 'tieu_phong') {
      c.fillStyle = '#cf2a1d';
      c.strokeStyle = INK;
      c.lineWidth = 1.2;
      c.beginPath();
      c.roundRect(-10.5, -9, 21.5, 3.6, 1.5);
      c.fill();
      c.stroke();
      c.strokeStyle = '#e03526';
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(-10, -7.2);
      c.quadraticCurveTo(-18, -5 + capeWave * 0.4, -22, 1 + capeWave * 0.5);
      c.stroke();
    } else if (id === 'doan_du') {
      c.strokeStyle = '#5cf2cf';
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(-9, -15);
      c.lineTo(6, -15);
      c.stroke();
      c.fillStyle = '#b8ffef';
      c.beginPath();
      c.arc(-9, -15, 2.2, 0, Math.PI * 2);
      c.fill();
    } else if (id === 'mo_dung_phuc') {
      // Noble Royal Silver-Gold Hairpin Crown (Ngọc Quan Cô Tô)
      c.fillStyle = '#dbe8ff';
      c.strokeStyle = INK;
      c.lineWidth = 1.3;
      c.beginPath();
      c.roundRect(-6.8, -19, 9.6, 6.8, 2);
      c.fill();
      c.stroke();
      c.fillStyle = '#f0c464';
      c.beginPath();
      c.arc(-2, -15.6, 2.0, 0, Math.PI * 2);
      c.fill();
    } else if (id === 'tuhien_kiem' || id === 'yen_kiemkhach') {
      c.fillStyle = id === 'tuhien_kiem' ? '#b08b54' : '#3a4c6e';
      c.strokeStyle = INK;
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(-18, -7);
      c.lineTo(0, -18);
      c.lineTo(18, -7);
      c.closePath();
      c.fill();
      c.stroke();
    }
  }
  c.restore();

  // 7. Front Arm & Signature Weapons
  const rArmAng = 0.25 - swing * 1.45 - cast * 0.85 - wind * 0.9;
  c.save();
  c.translate(9, -20);
  c.rotate(rArmAng);
  c.fillStyle = col.robe;
  c.strokeStyle = INK;
  c.lineWidth = 1.7;
  c.beginPath();
  c.moveTo(-4, -3.5);
  c.lineTo(15, -2.5);
  c.lineTo(14, 7.5);
  c.lineTo(-4, 5.5);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = col.sash;
  c.fillRect(10, -2.5, 4.5, 9.5);
  c.fillStyle = id === 'du_than_chi' ? '#3a424d' : col.skin;
  c.beginPath();
  c.arc(17, 2, 4.4, 0, Math.PI * 2);
  c.fill();
  c.stroke();

  if (id === 'mo_dung_phuc' || id === 'tuhien_kiem' || id === 'yen_kiemkhach') {
    c.save();
    c.translate(17, 2);
    c.rotate(-0.55 + swing * 0.9);
    if (id === 'mo_dung_phuc') {
      c.save();
      c.globalCompositeOperation = 'lighter';
      const sg = c.createLinearGradient(0, 0, 38, 0);
      sg.addColorStop(0, 'rgba(142,168,255,0.5)');
      sg.addColorStop(1, 'rgba(228,238,255,0.85)');
      c.strokeStyle = sg;
      c.lineWidth = 7;
      c.beginPath();
      c.moveTo(2, 0);
      c.lineTo(36, 0);
      c.stroke();
      c.restore();
    }
    c.fillStyle = '#e8f4ff';
    c.strokeStyle = '#334d75';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(0, -2.5);
    c.lineTo(36, 0);
    c.lineTo(0, 2.5);
    c.closePath();
    c.fill();
    c.stroke();
    c.strokeStyle = '#ffffff';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(2, 0);
    c.lineTo(32, 0);
    c.stroke();
    c.fillStyle = '#f0c464';
    c.strokeStyle = INK;
    c.lineWidth = 1.2;
    c.fillRect(-3, -6.5, 4.5, 13);
    c.strokeRect(-3, -6.5, 4.5, 13);
    c.restore();
  } else if (id === 'du_than_chi') {
    // Swirling Băng Tằm Hàn Độc Toxic-Frost Palm Aura + Orbiting Ice Crystal!
    c.save();
    c.globalCompositeOperation = 'lighter';
    const r = 15 + swing * 7 + wind * 9;
    const vg = c.createRadialGradient(20, 2, 2, 20, 2, r);
    vg.addColorStop(0, '#ffffff');
    vg.addColorStop(0.38, '#5cf7d2');
    vg.addColorStop(0.75, 'rgba(40, 215, 130, 0.55)');
    vg.addColorStop(1, 'transparent');
    c.fillStyle = vg;
    c.beginPath();
    c.arc(20, 2, r, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#b4ffec';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(20, 2, 10.5, t * 6, t * 6 + 2.4);
    c.stroke();
    c.restore();
  } else if (id === 'vo_danh_than_tang') {
    c.strokeStyle = '#8f693e';
    c.lineWidth = 3.4;
    c.beginPath();
    c.moveTo(12, -16);
    c.lineTo(24, 24);
    c.stroke();
    c.fillStyle = '#d9b568';
    c.strokeStyle = INK;
    c.lineWidth = 1.3;
    c.beginPath();
    c.moveTo(21, 18);
    c.lineTo(31, 30);
    c.lineTo(15, 30);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (id === 'doan_dien_khanh') {
    c.strokeStyle = '#b8c0c8';
    c.lineWidth = 3.6;
    c.beginPath();
    c.moveTo(15, -6);
    c.lineTo(24, 26);
    c.stroke();
  } else if (id === 'cuu_ma_tri') {
    c.save();
    c.globalCompositeOperation = 'lighter';
    const fg = c.createRadialGradient(20, 2, 2, 20, 2, 16 + wind * 10);
    fg.addColorStop(0, '#fff9d6');
    fg.addColorStop(0.45, '#ff6e24');
    fg.addColorStop(1, 'transparent');
    c.fillStyle = fg;
    c.beginPath();
    c.arc(20, 2, 16 + wind * 10, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#ffae38';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(16, 2, 14, -1.1, 0.9);
    c.stroke();
    c.restore();
  } else {
    c.save();
    c.globalCompositeOperation = 'lighter';
    const qCol = id === 'hu_truc' ? '#ff7438' : col.aura;
    const qr = (st.isHero || st.isBoss ? 12 : 7) + swing * 6 + wind * 8;
    const qg = c.createRadialGradient(19, 2, 1, 19, 2, qr);
    qg.addColorStop(0, '#ffffff');
    qg.addColorStop(0.45, qCol);
    qg.addColorStop(1, 'transparent');
    c.fillStyle = qg;
    c.beginPath();
    c.arc(19, 2, qr, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  c.restore();

  c.restore();
  c.restore();
}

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
  if (w >= 160) {
    const s = Math.min((h * 0.88) / 72, (w * 0.86) / 86);
    const tx = w * 0.5 - dir * 4 * s;
    const ty = h * 0.08 + 58 * s;
    pc.translate(tx, ty);
    pc.scale(s, s);
  } else {
    const s = (h * 0.9) / 62;
    const tx = w * 0.5 - dir * 1.8 * s;
    const ty = h * 0.09 + 56 * s;
    pc.translate(tx, ty);
    pc.scale(s, s);
  }
  drawWuxiaRig(pc, def, {
    time: performance.now() * 0.001,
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

  ctx.save();
  ctx.translate(u.x, u.y);

  const shadowScale = Math.max(0.45, 1 - z / 320);
  ctx.fillStyle = 'rgba(0,0,0,0.52)';
  ctx.beginPath();
  ctx.ellipse(0, 6 * scale, 26 * scale * shadowScale, 13 * scale * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  if (u.team === 'player' || u.isPvp) {
    const ringCol = u === world.player ? col.aura : '#ff6b57';
    ctx.strokeStyle = ringCol + 'cc';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 4, 27 * scale, 15 * scale, 0, 0, Math.PI * 2);
    ctx.stroke();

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

  // Flowing Verlet Silk Sash Ribbon
  if (u.ribbon && u.ribbon.length > 1) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < u.ribbon.length - 1; i++) {
      const n1 = u.ribbon[i];
      const n2 = u.ribbon[i + 1];
      const w = (1 - i / u.ribbon.length) * 10 * scale + 2.5;
      ctx.strokeStyle = i % 2 === 0 ? col.sash : col.inner;
      ctx.globalAlpha = 0.78 * (1 - i / (u.ribbon.length + 1));
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(n1.x - u.x, n1.y - u.y - z - 24 * scale);
      ctx.lineTo(n2.x - u.x, n2.y - u.y - z - 22 * scale);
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

  // Render Cel-Shaded Vector Hero
  ctx.save();
  ctx.scale(scale, scale);
  drawWuxiaRig(ctx, u.def, {
    time: world.time,
    seed: u.seed,
    dir: Math.cos(u.facing) >= 0 ? 1 : -1,
    moving: u.moving,
    attackAnim: u.attackAnim,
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
    ctx.ellipse(0, -26, 20, 32, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Active Parry / Reflect / Shield Bubble
  if (u.parryTimer > 0) {
    ctx.save();
    ctx.translate(0, -28 * scale);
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
    ctx.translate(0, -28 * scale);
    ctx.globalCompositeOperation = 'lighter';
    const isReflect = u.reflectTimer > 0;
    const r = 36 * scale;
    const g = ctx.createRadialGradient(0, 0, r * 0.55, 0, 0, r);
    g.addColorStop(0, 'transparent');
    g.addColorStop(0.85, isReflect ? 'rgba(92,250,205,0.48)' : 'rgba(255,232,148,0.28)');
    g.addColorStop(1, isReflect ? '#98ffe0' : '#fff0b3');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isReflect ? '#7cf7cf' : '#ffe38a';
    ctx.lineWidth = isReflect ? 3 : 2;
    ctx.stroke();
    ctx.restore();
  }

  // Frozen Ice Crystal Encasement
  if (u.freezeTimer > 0) {
    ctx.save();
    ctx.translate(0, -24 * scale);
    ctx.fillStyle = 'rgba(120, 236, 255, 0.42)';
    ctx.strokeStyle = '#dffbff';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -34 * scale);
    ctx.lineTo(24 * scale, -10 * scale);
    ctx.lineTo(18 * scale, 26 * scale);
    ctx.lineTo(-18 * scale, 26 * scale);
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
  const scale = u.scale || 1;
  const z = u.jumpZ || 0;
  const bw = u.isBoss ? 96 : u.team === 'player' || u.isPvp ? 78 : 56;
  const bh = u.team === 'player' || u.isPvp ? 8 : u.isBoss ? 9 : 6;
  const bx = u.x - bw * 0.5;
  const by = u.y - z - 68 * scale - bh;

  ctx.save();
  if (u.team === 'player' || u.isBoss || u.isPvp) {
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = u === world.player ? '#ffefba' : '#ffb8a8';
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
  } else if (u.reflectTimer > 0) {
    ccTxt = '☯ PHẢN ĐÒN';
    ccCol = '#7ef7c8';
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
