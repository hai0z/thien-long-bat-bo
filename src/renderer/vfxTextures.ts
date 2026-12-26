import { Texture } from 'pixi.js';

export interface GpuVfxTextures {
  glowOrb: Texture;
  sparkStreak: Texture;
  petalLeaf: Texture;
  cloudPuff: Texture;
  vignette: Texture;
  destroy: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  return [cv, cv.getContext('2d')!];
}

export function createGpuVfxTextures(): GpuVfxTextures {
  // 1. Soft HDR radial glow orb (tintable white -> any color with additive blend)
  const [orbCv, orbCtx] = makeCanvas(96, 96);
  const og = orbCtx.createRadialGradient(48, 48, 2, 48, 48, 46);
  og.addColorStop(0, 'rgba(255,255,255,1)');
  og.addColorStop(0.28, 'rgba(255,255,255,0.72)');
  og.addColorStop(0.65, 'rgba(255,255,255,0.22)');
  og.addColorStop(1, 'rgba(255,255,255,0)');
  orbCtx.fillStyle = og;
  orbCtx.fillRect(0, 0, 96, 96);
  const glowOrb = Texture.from(orbCv);

  // 2. Razor velocity spark streak (oriented horizontally along +X)
  const [spkCv, spkCtx] = makeCanvas(64, 16);
  const sg = spkCtx.createLinearGradient(0, 8, 64, 8);
  sg.addColorStop(0, 'rgba(255,255,255,0)');
  sg.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  sg.addColorStop(0.82, 'rgba(255,255,255,1)');
  sg.addColorStop(1, 'rgba(255,255,255,0)');
  spkCtx.fillStyle = sg;
  spkCtx.beginPath();
  spkCtx.ellipse(32, 8, 30, 5.5, 0, 0, Math.PI * 2);
  spkCtx.fill();
  const sparkStreak = Texture.from(spkCv);

  // 3. Organic petal / autumn leaf silhouette
  const [petCv, petCtx] = makeCanvas(32, 20);
  petCtx.fillStyle = '#ffffff';
  petCtx.beginPath();
  petCtx.ellipse(16, 10, 14, 7, 0, 0, Math.PI * 2);
  petCtx.fill();
  const petalLeaf = Texture.from(petCv);

  // 4. Atmospheric mountain cloud puff around outer martial platform
  const [cldCv, cldCtx] = makeCanvas(160, 100);
  const cg = cldCtx.createRadialGradient(80, 50, 10, 80, 50, 76);
  cg.addColorStop(0, 'rgba(210, 224, 245, 0.22)');
  cg.addColorStop(0.55, 'rgba(170, 195, 225, 0.09)');
  cg.addColorStop(1, 'rgba(140, 170, 210, 0)');
  cldCtx.fillStyle = cg;
  cldCtx.fillRect(0, 0, 160, 100);
  const cloudPuff = Texture.from(cldCv);

  // 5. Cinematic radial edge vignette
  const [vigCv, vigCtx] = makeCanvas(512, 512);
  const vg = vigCtx.createRadialGradient(256, 256, 155, 256, 256, 355);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(0.7, 'rgba(4,5,9,0.16)');
  vg.addColorStop(1, 'rgba(3,4,8,0.68)');
  vigCtx.fillStyle = vg;
  vigCtx.fillRect(0, 0, 512, 512);
  const vignette = Texture.from(vigCv);

  return {
    glowOrb,
    sparkStreak,
    petalLeaf,
    cloudPuff,
    vignette,
    destroy: () => {
      glowOrb.destroy(true);
      sparkStreak.destroy(true);
      petalLeaf.destroy(true);
      cloudPuff.destroy(true);
      vignette.destroy(true);
    },
  };
}
