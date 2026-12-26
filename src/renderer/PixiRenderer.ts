import { AdvancedBloomFilter, ShockwaveFilter } from 'pixi-filters';
import { Application, CanvasSource, Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { RendererBridge } from '../engine/GameController';
import type { ArenaId, Vec2, VisualEffect, WorldState } from '../types/game';
import { buildArenaFloorCanvas, getBrazierPositions } from './arenaBuilder';
import { drawMinimap } from './minimap';
import {
  drawDecals,
  drawFloaters,
  drawGroundUI,
  drawProjectiles,
  drawSingleEffect,
  drawTelegraphs,
  drawTopEffects,
} from './vfxCanvas';
import { type GpuVfxTextures, createGpuVfxTextures } from './vfxTextures';
import { softenOverlappingEffects } from './techniques';
import { drawBrazier, drawUnit, drawUnitOverhead } from './wuxiaRig';

interface CanvasOverlay {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  source: CanvasSource;
  texture: Texture;
  sprite: Sprite;
}

const tintCache = new Map<string, number>();

function hexToTint(color: string | undefined, fallback = 0xffffff): number {
  if (!color) return fallback;
  const cached = tintCache.get(color);
  if (cached !== undefined) return cached;
  let hex = fallback;
  if (color.startsWith('#')) {
    const raw = color.slice(1);
    if (raw.length === 3) {
      const r = parseInt(raw[0] + raw[0], 16);
      const g = parseInt(raw[1] + raw[1], 16);
      const b = parseInt(raw[2] + raw[2], 16);
      if (!Number.isNaN(r + g + b)) hex = (r << 16) | (g << 8) | b;
    } else if (raw.length >= 6) {
      const parsed = parseInt(raw.slice(0, 6), 16);
      if (!Number.isNaN(parsed)) hex = parsed;
    }
  }
  tintCache.set(color, hex);
  return hex;
}

const MAX_GPU_LIGHTS = 64;
const MAX_GPU_PARTICLES = 720;
const MAX_GPU_WEATHER = 64;
const CLOUD_COUNT = 12;

export class PixiRenderer implements RendererBridge {
  private app: Application | null = null;
  private containerEl: HTMLElement | null = null;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private destroyed = false;
  private ready = false;
  private dpr = 1;
  private viewW = 1280;
  private viewH = 800;

  private textures: GpuVfxTextures | null = null;
  private cachedArenaId: ArenaId | null = null;
  private arenaTexture: Texture | null = null;
  private braziers: Vec2[] = [];

  // Scene Graph
  private worldRoot = new Container();
  private arenaWorldContainer = new Container();
  private arenaSprite = new Sprite();
  private centerQiRing = new Graphics();
  private cloudLayer = new Container();
  private cloudSprites: Sprite[] = [];
  private floorLightLayer = new Container();
  private lightSprites: Sprite[] = [];

  private decalBloomContainer = new Container();
  private decalOverlay: CanvasOverlay | null = null;

  private entityOverlay: CanvasOverlay | null = null;

  private vfxBloomContainer = new Container();
  private vfxOverlay: CanvasOverlay | null = null;
  private gpuParticleWorldContainer = new Container();
  private particleSprites: Sprite[] = [];

  private floaterOverlay: CanvasOverlay | null = null;
  private weatherContainer = new Container();
  private weatherSprites: Sprite[] = [];
  private flashGraphic = new Graphics();
  private vignetteSprite = new Sprite();

  // GPU WebGL Shaders / Filters
  private decalBloomFilter: AdvancedBloomFilter | null = null;
  private vfxBloomFilter: AdvancedBloomFilter | null = null;
  private shockwaveFilter: ShockwaveFilter | null = null;
  private shockwaveApplied = false;
  private decalBloomApplied = false;
  private decalWasNonEmpty = true;
  private floaterWasNonEmpty = true;

  async init(container: HTMLElement): Promise<void> {
    this.containerEl = container;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    const app = new Application();
    try {
      await app.init({
        resizeTo: container,
        backgroundColor: 0x090b10,
        antialias: true,
        autoDensity: true,
        resolution: this.dpr,
        preference: 'webgl',
        powerPreference: 'high-performance',
      });
    } catch {
      await app.init({
        resizeTo: container,
        backgroundColor: 0x090b10,
        antialias: true,
        autoDensity: true,
        resolution: this.dpr,
      });
    }

    if (this.destroyed) {
      app.destroy(true);
      return;
    }

    this.app = app;
    app.canvas.style.width = '100%';
    app.canvas.style.height = '100%';
    app.canvas.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(app.canvas);

    this.viewW = Math.max(1, app.screen.width || container.clientWidth || 1280);
    this.viewH = Math.max(1, app.screen.height || container.clientHeight || 800);

    this.textures = createGpuVfxTextures();

    // Build GPU Sprite Pools
    for (let i = 0; i < CLOUD_COUNT; i++) {
      const sp = new Sprite(this.textures.cloudPuff);
      sp.anchor.set(0.5);
      this.cloudLayer.addChild(sp);
      this.cloudSprites.push(sp);
    }

    for (let i = 0; i < MAX_GPU_LIGHTS; i++) {
      const sp = new Sprite(this.textures.glowOrb);
      sp.anchor.set(0.5);
      sp.blendMode = 'add';
      sp.visible = false;
      this.floorLightLayer.addChild(sp);
      this.lightSprites.push(sp);
    }

    for (let i = 0; i < MAX_GPU_PARTICLES; i++) {
      const sp = new Sprite(this.textures.glowOrb);
      sp.anchor.set(0.5);
      sp.visible = false;
      this.gpuParticleWorldContainer.addChild(sp);
      this.particleSprites.push(sp);
    }

    for (let i = 0; i < MAX_GPU_WEATHER; i++) {
      const sp = new Sprite(this.textures.petalLeaf);
      sp.anchor.set(0.5);
      sp.visible = false;
      this.weatherContainer.addChild(sp);
      this.weatherSprites.push(sp);
    }

    this.vignetteSprite.texture = this.textures.vignette;

    // Build Offscreen Canvas Overlays backed by PixiJS v8 CanvasSource
    this.decalOverlay = this.createCanvasOverlay(this.viewW, this.viewH);
    this.entityOverlay = this.createCanvasOverlay(this.viewW, this.viewH);
    this.vfxOverlay = this.createCanvasOverlay(this.viewW, this.viewH);
    this.floaterOverlay = this.createCanvasOverlay(this.viewW, this.viewH);

    // Assemble Scene Graph Hierarchy
    this.arenaWorldContainer.addChild(this.arenaSprite);
    this.arenaWorldContainer.addChild(this.centerQiRing);
    this.arenaWorldContainer.addChild(this.cloudLayer);
    this.arenaWorldContainer.addChild(this.floorLightLayer);

    this.decalBloomContainer.addChild(this.decalOverlay.sprite);

    this.vfxBloomContainer.addChild(this.vfxOverlay.sprite);
    this.vfxBloomContainer.addChild(this.gpuParticleWorldContainer);

    this.worldRoot.addChild(this.arenaWorldContainer);
    this.worldRoot.addChild(this.decalBloomContainer);
    this.worldRoot.addChild(this.entityOverlay.sprite);
    this.worldRoot.addChild(this.vfxBloomContainer);

    app.stage.addChild(this.worldRoot);
    app.stage.addChild(this.floaterOverlay.sprite);
    app.stage.addChild(this.weatherContainer);
    app.stage.addChild(this.flashGraphic);
    app.stage.addChild(this.vignetteSprite);

    // Attach True WebGL Shaders (Balanced Cinema HDR Bloom + Shockwave Space Warp)
    try {
      this.decalBloomFilter = new AdvancedBloomFilter({
        threshold: 0.54,
        bloomScale: 0.48,
        brightness: 1.02,
        blur: 4.0,
        quality: 3,
      });
      this.vfxBloomFilter = new AdvancedBloomFilter({
        threshold: 0.52,
        bloomScale: 0.58,
        brightness: 1.02,
        blur: 4.5,
        quality: 3,
      });
      this.shockwaveFilter = new ShockwaveFilter({
        center: { x: this.viewW * 0.5, y: this.viewH * 0.5 },
        amplitude: 28,
        wavelength: 140,
        speed: 780,
        brightness: 1.15,
        radius: 640,
        time: 0,
      });
      this.vfxBloomContainer.filters = [this.vfxBloomFilter];
      this.syncFilterAreas();
    } catch {
      this.decalBloomFilter = null;
      this.vfxBloomFilter = null;
      this.shockwaveFilter = null;
    }

    this.ready = true;
  }

  private createCanvasOverlay(w: number, h: number): CanvasOverlay {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * this.dpr));
    canvas.height = Math.max(1, Math.round(h * this.dpr));
    const ctx = canvas.getContext('2d')!;
    const source = new CanvasSource({ resource: canvas, resolution: this.dpr });
    const texture = new Texture({ source });
    const sprite = new Sprite(texture);
    sprite.width = w;
    sprite.height = h;
    return { canvas, ctx, source, texture, sprite };
  }

  private resizeCanvasOverlay(ov: CanvasOverlay, w: number, h: number) {
    const pw = Math.max(1, Math.round(w * this.dpr));
    const ph = Math.max(1, Math.round(h * this.dpr));
    if (ov.canvas.width === pw && ov.canvas.height === ph) return;
    ov.canvas.width = pw;
    ov.canvas.height = ph;
    const oldTex = ov.texture;
    const oldSrc = ov.source;
    ov.source = new CanvasSource({ resource: ov.canvas, resolution: this.dpr });
    ov.texture = new Texture({ source: ov.source });
    ov.sprite.texture = ov.texture;
    ov.sprite.width = w;
    ov.sprite.height = h;
    oldTex.destroy(false);
    oldSrc.destroy();
  }

  private syncFilterAreas() {
    if (!this.app) return;
    const screen = this.app.screen;
    this.decalBloomContainer.filterArea = screen;
    this.vfxBloomContainer.filterArea = screen;
    this.worldRoot.filterArea = screen;
  }

  private ensureViewportSync() {
    if (!this.app || !this.containerEl) return;
    const cw = Math.max(1, Math.round(this.app.screen.width || this.containerEl.clientWidth || 1280));
    const ch = Math.max(1, Math.round(this.app.screen.height || this.containerEl.clientHeight || 800));
    if (cw !== this.viewW || ch !== this.viewH) {
      this.viewW = cw;
      this.viewH = ch;
      if (this.decalOverlay) this.resizeCanvasOverlay(this.decalOverlay, cw, ch);
      if (this.entityOverlay) this.resizeCanvasOverlay(this.entityOverlay, cw, ch);
      if (this.vfxOverlay) this.resizeCanvasOverlay(this.vfxOverlay, cw, ch);
      if (this.floaterOverlay) this.resizeCanvasOverlay(this.floaterOverlay, cw, ch);
      this.syncFilterAreas();
    }
    this.vignetteSprite.width = this.viewW;
    this.vignetteSprite.height = this.viewH;
  }

  private ensureArenaTexture(world: WorldState) {
    if (this.cachedArenaId === world.arena.id && this.arenaTexture) return;
    this.cachedArenaId = world.arena.id;
    const floorCanvas = buildArenaFloorCanvas(world.arena);
    const oldTex = this.arenaTexture;
    this.arenaTexture = Texture.from(floorCanvas);
    this.arenaSprite.texture = this.arenaTexture;
    this.arenaSprite.width = world.arena.w;
    this.arenaSprite.height = world.arena.h;
    if (oldTex) oldTex.destroy(true);

    this.braziers = getBrazierPositions(world.arena);

    // Pre-draw crisp center Qi Ring geometry
    const rimTint = hexToTint(world.arena.rim, 0xd8a84e);
    this.centerQiRing.clear();
    this.centerQiRing.position.set(world.arena.w * 0.5, world.arena.h * 0.5);
    this.centerQiRing.setStrokeStyle({ width: 2.2, color: rimTint, alpha: 0.34 });
    const dashCount = 18;
    const r = 134;
    for (let k = 0; k < dashCount; k++) {
      const a0 = (k / dashCount) * Math.PI * 2;
      const a1 = a0 + (Math.PI * 2) / (dashCount * 1.85);
      this.centerQiRing.moveTo(Math.cos(a0) * r, Math.sin(a0) * r);
      this.centerQiRing.arc(0, 0, r, a0, a1);
    }
    this.centerQiRing.stroke();
  }

  setMinimapCanvas(el: HTMLCanvasElement | null) {
    this.minimapCanvas = el;
  }

  getViewSize(): { w: number; h: number } {
    return { w: this.viewW, h: this.viewH };
  }

  screenToWorld(sx: number, sy: number, cam: WorldState['cam']): Vec2 {
    return {
      x: cam.x + (sx - this.viewW * 0.5) / cam.zoom,
      y: cam.y + (sy - this.viewH * 0.5) / cam.zoom,
    };
  }

  private worldToScreen(wx: number, wy: number, camX: number, camY: number, zoom: number): Vec2 {
    return {
      x: this.viewW * 0.5 + (wx - camX) * zoom,
      y: this.viewH * 0.5 + (wy - camY) * zoom,
    };
  }

  render(world: WorldState): void {
    if (!this.ready || !this.app || !this.textures) return;
    if (world.mode === 'cutscene') return;
    this.ensureViewportSync();
    this.ensureArenaTexture(world);

    const w = this.viewW;
    const h = this.viewH;
    const dpr = this.dpr;
    const sh = world.shake * world.shake * 22;
    const ox = (Math.random() - 0.5) * sh;
    const oy = (Math.random() - 0.5) * sh;
    const zoom = world.cam.zoom;
    const camX = world.cam.x;
    const camY = world.cam.y;

    const stageShiftX = w * 0.5 + ox - camX * zoom;
    const stageShiftY = h * 0.5 + oy - camY * zoom;

    // 1. Update GPU World-Space Transforms (Arena, Clouds, Lights, GPU Particles)
    this.arenaWorldContainer.position.set(stageShiftX, stageShiftY);
    this.arenaWorldContainer.scale.set(zoom, zoom);
    this.gpuParticleWorldContainer.position.set(stageShiftX, stageShiftY);
    this.gpuParticleWorldContainer.scale.set(zoom, zoom);
    this.centerQiRing.rotation = world.time * 0.24;

    // Outer mountain drifting clouds on GPU
    const aw = world.arena.w;
    const ah = world.arena.h;
    for (let i = 0; i < CLOUD_COUNT; i++) {
      const sp = this.cloudSprites[i];
      const cx = ((i * 290 + world.time * 22) % (aw + 440)) - 220;
      const cy = i % 2 === 0 ? 34 : ah - 34;
      sp.position.set(cx, cy);
      sp.scale.set(1.5, 0.9);
      sp.alpha = 0.65;
    }

    // 2. Native GPU Dynamic Additive Floor Lighting (Torches, Heroes, Bosses, Projectiles)
    let lightIdx = 0;
    const pushLight = (x: number, y: number, radius: number, tint: number, alpha: number) => {
      if (lightIdx >= MAX_GPU_LIGHTS) return;
      const sp = this.lightSprites[lightIdx++];
      sp.visible = true;
      sp.position.set(x, y);
      const s = (radius * 2) / 96;
      sp.scale.set(s, s * 0.72);
      sp.tint = tint;
      sp.alpha = alpha;
    };

    for (let i = 0; i < this.braziers.length; i++) {
      const b = this.braziers[i];
      const flick = Math.sin(world.time * 11 + b.x) * 8;
      pushLight(b.x, b.y, 132 + flick, 0xff8c2e, 0.32);
    }
    if (world.player && !world.player.dead) {
      pushLight(world.player.x, world.player.y, 118, hexToTint(world.player.def.col.aura, 0xffd25a), 0.24);
    }
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (e.dead) continue;
      if (e.isBoss || e.isPvp) {
        const boost = e.phase3 ? 0.38 : e.phase2 ? 0.3 : 0.22;
        pushLight(e.x, e.y, e.phase3 ? 168 : 138, hexToTint(e.phase3 ? '#ff4a28' : e.def.col.aura, 0xff5a36), boost);
      }
    }
    for (let i = 0; i < world.projectiles.length && lightIdx < MAX_GPU_LIGHTS; i++) {
      const p = world.projectiles[i];
      const lr = p.kind === 'dragon_ult' ? 195 : p.kind === 'dragon_q' ? 140 : p.lightR || 95;
      pushLight(p.x, p.y, lr, hexToTint(p.color, 0xffcf54), 0.3);
    }
    for (let i = lightIdx; i < MAX_GPU_LIGHTS; i++) {
      this.lightSprites[i].visible = false;
    }

    // Helper to prepare screen-sized overlay canvas in camera transform
    const beginCamera2D = (ov: CanvasOverlay) => {
      const c = ov.ctx;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);
      c.save();
      c.translate(w * 0.5 + ox, h * 0.5 + oy);
      c.scale(zoom, zoom);
      c.translate(-camX, -camY);
      return c;
    };

    // 3. Decal Bloom Layer (Ground Formations -> Real WebGL AdvancedBloomFilter only when active!)
    if (this.decalOverlay) {
      const hasDecals = world.decals.length > 0;
      if (hasDecals) {
        const dCtx = beginCamera2D(this.decalOverlay);
        drawDecals(dCtx, world);
        dCtx.restore();
        this.decalOverlay.source.update();
        this.decalWasNonEmpty = true;
        if (this.decalBloomFilter && !this.decalBloomApplied) {
          this.decalBloomContainer.filters = [this.decalBloomFilter];
          this.decalBloomApplied = true;
        }
      } else if (this.decalWasNonEmpty) {
        this.decalOverlay.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.decalOverlay.ctx.clearRect(0, 0, w, h);
        this.decalOverlay.source.update();
        this.decalWasNonEmpty = false;
        if (this.decalBloomApplied) {
          this.decalBloomContainer.filters = null;
          this.decalBloomApplied = false;
        }
      }
    }

    // 4. Crisp Un-Blurred Entity Layer (Telegraphs, Tactical Ground UI, Braziers, Restored Wuxia Vector Heroes, Overhead Bars)
    if (this.entityOverlay) {
      const eCtx = beginCamera2D(this.entityOverlay);
      drawTelegraphs(eCtx, world);
      drawGroundUI(eCtx, world);

      type Renderable =
        | { y: number; type: 'brazier'; b: Vec2 }
        | { y: number; type: 'unit'; u: NonNullable<WorldState['player']> }
        | { y: number; type: 'effect'; ef: VisualEffect };

      const list: Renderable[] = [];
      for (let i = 0; i < this.braziers.length; i++) {
        list.push({ y: this.braziers[i].y, type: 'brazier', b: this.braziers[i] });
      }
      if (world.player && !world.player.dead) {
        list.push({ y: world.player.y, type: 'unit', u: world.player });
      }
      for (let i = 0; i < world.enemies.length; i++) {
        if (!world.enemies[i].dead) list.push({ y: world.enemies[i].y, type: 'unit', u: world.enemies[i] });
      }
      for (let i = 0; i < world.effects.length; i++) {
        if (world.effects[i].layer === 'sorted') {
          list.push({ y: world.effects[i].y || 0, type: 'effect', ef: world.effects[i] });
        }
      }
      list.sort((a, b) => a.y - b.y);

      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        if (it.type === 'brazier') drawBrazier(eCtx, it.b, world);
        else if (it.type === 'unit') drawUnit(eCtx, it.u, world);
        else drawSingleEffect(eCtx, it.ef, world);
      }

      if (world.player && !world.player.dead) drawUnitOverhead(eCtx, world.player, world);
      for (let i = 0; i < world.enemies.length; i++) {
        if (!world.enemies[i].dead) drawUnitOverhead(eCtx, world.enemies[i], world);
      }

      eCtx.restore();
      this.entityOverlay.source.update();
    }

    // 5. Skill VFX + GPU Particle Layer (Wrapped in Real WebGL AdvancedBloomFilter!)
    if (this.vfxOverlay) {
      const vCtx = beginCamera2D(this.vfxOverlay);
      drawProjectiles(vCtx, world);
      drawTopEffects(vCtx, world);
      if (world.projectiles.length || world.effects.length) {
        if (world.player) softenOverlappingEffects(vCtx, world.player);
        for (const unit of world.enemies) {
          if (unit.isBoss || unit.isPvp) softenOverlappingEffects(vCtx, unit);
        }
      }
      vCtx.restore();
      this.vfxOverlay.source.update();
    }

    // Sync up to 720 Native GPU Batched Particle Sprites inside vfxBloomContainer
    const pCount = Math.min(MAX_GPU_PARTICLES, world.particles.length);
    for (let i = 0; i < pCount; i++) {
      const pt = world.particles[i];
      const sp = this.particleSprites[i];
      const lifeRatio = Math.max(0, 1 - pt.t / Math.max(0.01, pt.life));
      const r = Math.max(1, pt.size * (pt.shrink ? 0.32 + 0.68 * lifeRatio : 1));
      sp.visible = true;
      sp.position.set(pt.x, pt.y);
      sp.tint = hexToTint(pt.color, 0xffffff);
      sp.alpha = Math.min(1, lifeRatio * (pt.alpha || 1));
      sp.blendMode = pt.add ? 'add' : 'normal';
      if (pt.shape === 'spark') {
        sp.texture = this.textures.sparkStreak;
        sp.rotation = Math.atan2(pt.vy, pt.vx);
        sp.scale.set((r * 4.8) / 64, (r * 1.45) / 16);
      } else {
        sp.texture = this.textures.glowOrb;
        sp.rotation = 0;
        const sc = (r * 2.5) / 96;
        sp.scale.set(sc, sc);
      }
    }
    for (let i = pCount; i < MAX_GPU_PARTICLES; i++) {
      this.particleSprites[i].visible = false;
    }

    // 6. WebGL ShockwaveFilter Space Distortion on Ultimates / Parries / Boss Phase / KO!
    if (this.shockwaveFilter) {
      const sw = world.gpuShockwave;
      if (sw && sw.t < sw.dur) {
        const sp = this.worldToScreen(sw.wx, sw.wy, camX, camY, zoom);
        this.shockwaveFilter.center = { x: sp.x, y: sp.y };
        this.shockwaveFilter.time = sw.t;
        // Keep the silhouettes legible as the wave crosses the caster.
        this.shockwaveFilter.amplitude = Math.min(sw.amplitude, 9) * (1 - (sw.t / sw.dur) * 0.45);
        this.shockwaveFilter.wavelength = sw.wavelength;
        this.shockwaveFilter.speed = sw.speed;
        this.shockwaveFilter.radius = sw.dur * sw.speed;
        this.shockwaveFilter.brightness = 1.15;
        if (!this.shockwaveApplied) {
          this.worldRoot.filters = [this.shockwaveFilter];
          this.shockwaveApplied = true;
        }
      } else if (this.shockwaveApplied) {
        this.worldRoot.filters = null;
        this.shockwaveApplied = false;
      }
    }

    // 7. Crisp Damage Floaters Overlay (outside Shockwave & Bloom)
    if (this.floaterOverlay) {
      if (world.floaters.length > 0) {
        const fCtx = beginCamera2D(this.floaterOverlay);
        drawFloaters(fCtx, world);
        fCtx.restore();
        this.floaterOverlay.source.update();
        this.floaterWasNonEmpty = true;
      } else if (this.floaterWasNonEmpty) {
        this.floaterOverlay.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.floaterOverlay.ctx.clearRect(0, 0, w, h);
        this.floaterOverlay.source.update();
        this.floaterWasNonEmpty = false;
      }
    }

    // 8. Native GPU Ambient Weather Sprites
    const wtype = world.arena.weather;
    const wCount = Math.min(MAX_GPU_WEATHER, world.ambient.length);
    for (let i = 0; i < wCount; i++) {
      const a = world.ambient[i];
      const sp = this.weatherSprites[i];
      sp.visible = true;
      sp.position.set(a.x, a.y);
      sp.rotation = a.rot;
      sp.alpha = a.alpha;
      if (wtype === 'embers') {
        sp.texture = this.textures.glowOrb;
        sp.tint = 0xff9138;
        sp.blendMode = 'add';
        const sc = (a.s * 3.4) / 96;
        sp.scale.set(sc, sc);
      } else if (wtype === 'snow') {
        sp.texture = this.textures.glowOrb;
        sp.tint = 0xe8f4ff;
        sp.blendMode = 'normal';
        const sc = (a.s * 2.8) / 96;
        sp.scale.set(sc, sc);
      } else if (wtype === 'mist') {
        sp.texture = this.textures.glowOrb;
        sp.tint = 0x7ef5dc;
        sp.blendMode = 'add';
        const sc = (a.s * 3.8) / 96;
        sp.scale.set(sc, sc);
      } else {
        sp.texture = this.textures.petalLeaf;
        sp.tint = wtype === 'petals' ? 0xf28fa6 : wtype === 'lotus' ? 0xffd27a : 0xd47d3b;
        sp.blendMode = 'normal';
        sp.scale.set((a.s * 2.2) / 32, (a.s * 1.4) / 20);
      }
    }
    for (let i = wCount; i < MAX_GPU_WEATHER; i++) {
      this.weatherSprites[i].visible = false;
    }

    // 9. Screen Impact Flash Overlay
    this.flashGraphic.clear();
    if (world.flash.alpha > 0.01) {
      this.flashGraphic.rect(0, 0, w, h);
      this.flashGraphic.fill({
        color: hexToTint(world.flash.color, 0xffffff),
        alpha: Math.min(0.42, world.flash.alpha),
      });
    }

    // 10. Minimap Render
    if (this.minimapCanvas && world.mode === 'play') {
      drawMinimap(this.minimapCanvas, world, w, h);
    }
  }

  destroy() {
    this.destroyed = true;
    this.ready = false;
    this.worldRoot.filters = null;
    this.decalBloomContainer.filters = null;
    this.vfxBloomContainer.filters = null;
    this.decalBloomFilter?.destroy();
    this.vfxBloomFilter?.destroy();
    this.shockwaveFilter?.destroy();
    if (this.arenaTexture) this.arenaTexture.destroy(true);
    this.textures?.destroy();
    this.app?.destroy(true, { children: true, texture: false });
    this.app = null;
  }
}
