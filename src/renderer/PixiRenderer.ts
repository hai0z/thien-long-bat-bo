import { AdvancedBloomFilter, ShockwaveFilter } from 'pixi-filters';
import { Application, CanvasSource, Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { RendererBridge } from '../engine/GameController';
import type { ArenaId, PerfMode, Unit, Vec2, VisualEffect, WorldState } from '../types/game';
import { buildArenaFloorCanvas, getBrazierPositions } from './arenaBuilder';
import { drawMinimap } from './minimap';
import { softenOverlappingEffects } from './techniques';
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
import { drawBrazier, drawUnit, drawUnitOverhead } from './wuxiaRig';

interface CanvasOverlay {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  source: CanvasSource;
  texture: Texture;
  sprite: Sprite;
  dpr: number;
}

type Renderable =
  | { y: number; type: 'brazier'; b: Vec2 }
  | { y: number; type: 'unit'; u: Unit }
  | { y: number; type: 'effect'; ef: VisualEffect };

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

const MAX_GPU_LIGHTS = 56;
const MAX_GPU_PARTICLES = 520;
const MAX_GPU_WEATHER = 56;
const CLOUD_COUNT = 10;

export class PixiRenderer implements RendererBridge {
  private app: Application | null = null;
  private containerEl: HTMLElement | null = null;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private destroyed = false;
  private ready = false;

  private perfMode: PerfMode = 'high';
  private rawDpr = 1;
  private entityDpr = 1;
  private vfxDpr = 1;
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
  private vfxBloomApplied = false;
  private decalWasNonEmpty = true;
  private vfxWasNonEmpty = true;
  private floaterWasNonEmpty = true;

  // Pooled zero-GC render list & minimap throttle counter
  private renderList: Renderable[] = [];
  private frameCounter = 0;

  private computeDprs() {
    this.rawDpr = window.devicePixelRatio || 1;
    if (this.perfMode === 'smooth') {
      this.entityDpr = 1.0;
      this.vfxDpr = 0.75;
    } else {
      // Cap crisp vectors at 1.5x (44% less VRAM upload than 2x) and bloom VFX at 1.0x (75% less upload)
      this.entityDpr = Math.min(this.rawDpr, 1.5);
      this.vfxDpr = Math.min(this.rawDpr, 1.0);
    }
  }

  async init(container: HTMLElement, initialPerfMode: PerfMode = 'high'): Promise<void> {
    this.containerEl = container;
    this.perfMode = initialPerfMode;
    this.computeDprs();

    const app = new Application();
    const initOpts = {
      resizeTo: container,
      backgroundColor: 0x090b10,
      antialias: false, // 2D canvas overlays + soft bloom handle AA; disabling MSAA speeds up WebGL dramatically
      autoDensity: true,
      autoStart: false, // Driven strictly by GameController's single synchronized RAF (zero double-render!)
      resolution: this.entityDpr,
      powerPreference: 'high-performance' as const,
    };

    try {
      await app.init({ ...initOpts, preference: 'webgl' });
    } catch {
      await app.init(initOpts);
    }

    if (this.destroyed) {
      app.destroy(true);
      return;
    }

    // Ensure Pixi's internal ticker never steals a duplicate RAF
    app.ticker.stop();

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

    // Build Dual-DPR Offscreen Canvas Overlays backed by PixiJS v8 CanvasSource
    this.decalOverlay = this.createCanvasOverlay(this.viewW, this.viewH, this.vfxDpr);
    this.entityOverlay = this.createCanvasOverlay(this.viewW, this.viewH, this.entityDpr);
    this.vfxOverlay = this.createCanvasOverlay(this.viewW, this.viewH, this.vfxDpr);
    this.floaterOverlay = this.createCanvasOverlay(this.viewW, this.viewH, this.entityDpr);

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

    // Attach Optimized Half-Resolution WebGL Shaders (4x faster GPU blur, identical soft HDR glow!)
    try {
      this.decalBloomFilter = new AdvancedBloomFilter({
        threshold: 0.56,
        bloomScale: 0.45,
        brightness: 1.02,
        blur: 3.5,
        quality: 2,
      });
      this.decalBloomFilter.resolution = 0.5;

      this.vfxBloomFilter = new AdvancedBloomFilter({
        threshold: 0.54,
        bloomScale: 0.54,
        brightness: 1.02,
        blur: 4.0,
        quality: 2,
      });
      this.vfxBloomFilter.resolution = 0.5;

      this.shockwaveFilter = new ShockwaveFilter({
        center: { x: this.viewW * 0.5, y: this.viewH * 0.5 },
        amplitude: 24,
        wavelength: 140,
        speed: 780,
        brightness: 1.12,
        radius: 640,
        time: 0,
      });
      this.shockwaveFilter.resolution = 0.75;

      this.syncFilterAreas();
    } catch {
      this.decalBloomFilter = null;
      this.vfxBloomFilter = null;
      this.shockwaveFilter = null;
    }

    this.ready = true;
  }

  setPerfMode(mode: PerfMode): void {
    if (this.perfMode === mode) return;
    this.perfMode = mode;
    this.computeDprs();
    if (!this.ready || !this.app) return;

    // Resize internal overlays to the new DPR profile cleanly
    if (this.decalOverlay) this.resizeCanvasOverlay(this.decalOverlay, this.viewW, this.viewH, this.vfxDpr);
    if (this.entityOverlay) this.resizeCanvasOverlay(this.entityOverlay, this.viewW, this.viewH, this.entityDpr);
    if (this.vfxOverlay) this.resizeCanvasOverlay(this.vfxOverlay, this.viewW, this.viewH, this.vfxDpr);
    if (this.floaterOverlay) this.resizeCanvasOverlay(this.floaterOverlay, this.viewW, this.viewH, this.entityDpr);

    // Detach WebGL post-process filters immediately when switching to Smooth mode
    if (mode === 'smooth') {
      if (this.decalBloomApplied) {
        this.decalBloomContainer.filters = null;
        this.decalBloomApplied = false;
      }
      if (this.vfxBloomApplied) {
        this.vfxBloomContainer.filters = null;
        this.vfxBloomApplied = false;
      }
      if (this.shockwaveApplied) {
        this.worldRoot.filters = null;
        this.shockwaveApplied = false;
      }
    }
    this.syncFilterAreas();
  }

  private createCanvasOverlay(w: number, h: number, dpr: number): CanvasOverlay {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    const ctx = canvas.getContext('2d', { alpha: true })!;
    const source = new CanvasSource({ resource: canvas, resolution: dpr });
    const texture = new Texture({ source });
    const sprite = new Sprite(texture);
    sprite.width = w;
    sprite.height = h;
    return { canvas, ctx, source, texture, sprite, dpr };
  }

  private resizeCanvasOverlay(ov: CanvasOverlay, w: number, h: number, dpr: number) {
    const pw = Math.max(1, Math.round(w * dpr));
    const ph = Math.max(1, Math.round(h * dpr));
    if (ov.canvas.width === pw && ov.canvas.height === ph && ov.dpr === dpr) return;
    ov.canvas.width = pw;
    ov.canvas.height = ph;
    ov.dpr = dpr;
    const oldTex = ov.texture;
    const oldSrc = ov.source;
    ov.source = new CanvasSource({ resource: ov.canvas, resolution: dpr });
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
      if (this.decalOverlay) this.resizeCanvasOverlay(this.decalOverlay, cw, ch, this.vfxDpr);
      if (this.entityOverlay) this.resizeCanvasOverlay(this.entityOverlay, cw, ch, this.entityDpr);
      if (this.vfxOverlay) this.resizeCanvasOverlay(this.vfxOverlay, cw, ch, this.vfxDpr);
      if (this.floaterOverlay) this.resizeCanvasOverlay(this.floaterOverlay, cw, ch, this.entityDpr);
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
    this.frameCounter++;

    const isHigh = this.perfMode === 'high';
    const w = this.viewW;
    const h = this.viewH;
    const sh = world.shake * world.shake * 22;
    const ox = sh > 0.05 ? (Math.random() - 0.5) * sh : 0;
    const oy = sh > 0.05 ? (Math.random() - 0.5) * sh : 0;
    const zoom = world.cam.zoom;
    const camX = world.cam.x;
    const camY = world.cam.y;

    const stageShiftX = w * 0.5 + ox - camX * zoom;
    const stageShiftY = h * 0.5 + oy - camY * zoom;

    // Camera frustum bounds (world-space) for fast off-screen culling
    const halfViewW = (w * 0.5) / zoom + 220;
    const halfViewH = (h * 0.5) / zoom + 220;
    const cullMinX = camX - halfViewW;
    const cullMaxX = camX + halfViewW;
    const cullMinY = camY - halfViewH;
    const cullMaxY = camY + halfViewH;

    // 1. Update GPU World-Space Transforms
    this.arenaWorldContainer.position.set(stageShiftX, stageShiftY);
    this.arenaWorldContainer.scale.set(zoom, zoom);
    this.gpuParticleWorldContainer.position.set(stageShiftX, stageShiftY);
    this.gpuParticleWorldContainer.scale.set(zoom, zoom);
    this.centerQiRing.rotation = world.time * 0.24;

    // Outer mountain drifting clouds on GPU
    const aw = world.arena.w;
    const ah = world.arena.h;
    const activeClouds = isHigh ? CLOUD_COUNT : 6;
    for (let i = 0; i < CLOUD_COUNT; i++) {
      const sp = this.cloudSprites[i];
      if (i >= activeClouds) {
        sp.visible = false;
        continue;
      }
      const cx = ((i * 290 + world.time * 22) % (aw + 440)) - 220;
      const cy = i % 2 === 0 ? 34 : ah - 34;
      if (cx < cullMinX - 180 || cx > cullMaxX + 180 || cy < cullMinY - 120 || cy > cullMaxY + 120) {
        sp.visible = false;
        continue;
      }
      sp.visible = true;
      sp.position.set(cx, cy);
      sp.scale.set(1.5, 0.9);
      sp.alpha = 0.65;
    }

    // 2. Native GPU Dynamic Additive Floor Lighting (Frustum-Culled!)
    let lightIdx = 0;
    const maxLights = isHigh ? MAX_GPU_LIGHTS : 28;
    const pushLight = (x: number, y: number, radius: number, tint: number, alpha: number) => {
      if (lightIdx >= maxLights) return;
      if (x + radius < cullMinX || x - radius > cullMaxX || y + radius < cullMinY || y - radius > cullMaxY) return;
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
    for (let i = 0; i < world.projectiles.length && lightIdx < maxLights; i++) {
      const p = world.projectiles[i];
      const lr = p.kind === 'dragon_ult' ? 195 : p.kind === 'dragon_q' ? 140 : p.lightR || 95;
      pushLight(p.x, p.y, lr, hexToTint(p.color, 0xffcf54), 0.3);
    }
    for (let i = lightIdx; i < MAX_GPU_LIGHTS; i++) {
      this.lightSprites[i].visible = false;
    }

    // Helper to prepare screen-sized overlay canvas in camera transform using each overlay's DPR
    const beginCamera2D = (ov: CanvasOverlay) => {
      const c = ov.ctx;
      const d = ov.dpr;
      c.setTransform(d, 0, 0, d, 0, 0);
      c.clearRect(0, 0, w, h);
      c.save();
      c.translate(w * 0.5 + ox, h * 0.5 + oy);
      c.scale(zoom, zoom);
      c.translate(-camX, -camY);
      return c;
    };

    // 3. Decal Bloom Layer (Idle-Skipped + Half-Res WebGL Bloom only in High mode!)
    if (this.decalOverlay) {
      const hasDecals = world.decals.length > 0;
      if (hasDecals) {
        const dCtx = beginCamera2D(this.decalOverlay);
        drawDecals(dCtx, world);
        dCtx.restore();
        this.decalOverlay.source.update();
        this.decalWasNonEmpty = true;
        if (isHigh && this.decalBloomFilter && !this.decalBloomApplied) {
          this.decalBloomContainer.filters = [this.decalBloomFilter];
          this.decalBloomApplied = true;
        }
      } else if (this.decalWasNonEmpty) {
        const d = this.decalOverlay.dpr;
        this.decalOverlay.ctx.setTransform(d, 0, 0, d, 0, 0);
        this.decalOverlay.ctx.clearRect(0, 0, w, h);
        this.decalOverlay.source.update();
        this.decalWasNonEmpty = false;
        if (this.decalBloomApplied) {
          this.decalBloomContainer.filters = null;
          this.decalBloomApplied = false;
        }
      }
    }

    // 4. Crisp Un-Blurred Entity Layer (Pooled RenderList + Brazier Frustum Culling)
    let hasTopEffects = false;
    if (this.entityOverlay) {
      const eCtx = beginCamera2D(this.entityOverlay);
      drawTelegraphs(eCtx, world);
      drawGroundUI(eCtx, world);

      const list = this.renderList;
      list.length = 0;

      for (let i = 0; i < this.braziers.length; i++) {
        const b = this.braziers[i];
        if (b.x >= cullMinX && b.x <= cullMaxX && b.y >= cullMinY && b.y <= cullMaxY) {
          list.push({ y: b.y, type: 'brazier', b });
        }
      }
      if (world.player && !world.player.dead) {
        list.push({ y: world.player.y, type: 'unit', u: world.player });
      }
      for (let i = 0; i < world.enemies.length; i++) {
        const e = world.enemies[i];
        if (!e.dead) list.push({ y: e.y, type: 'unit', u: e });
      }
      for (let i = 0; i < world.effects.length; i++) {
        const ef = world.effects[i];
        if (ef.layer === 'sorted') {
          list.push({ y: ef.y || 0, type: 'effect', ef });
        } else {
          hasTopEffects = true;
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
    } else {
      for (let i = 0; i < world.effects.length; i++) {
        if (world.effects[i].layer !== 'sorted') {
          hasTopEffects = true;
          break;
        }
      }
    }

    // 5. Skill VFX + GPU Particle Layer (Dynamic Idle-Skip on Canvas Upload & Bloom Filter!)
    const hasVfxCanvas = world.projectiles.length > 0 || hasTopEffects;
    if (this.vfxOverlay) {
      if (hasVfxCanvas) {
        const vCtx = beginCamera2D(this.vfxOverlay);
        drawProjectiles(vCtx, world);
        drawTopEffects(vCtx, world);
        if (world.player) softenOverlappingEffects(vCtx, world.player);
        for (let i = 0; i < world.enemies.length; i++) {
          const unit = world.enemies[i];
          if (unit.isBoss || unit.isPvp) softenOverlappingEffects(vCtx, unit);
        }
        vCtx.restore();
        this.vfxOverlay.source.update();
        this.vfxWasNonEmpty = true;
      } else if (this.vfxWasNonEmpty) {
        const d = this.vfxOverlay.dpr;
        this.vfxOverlay.ctx.setTransform(d, 0, 0, d, 0, 0);
        this.vfxOverlay.ctx.clearRect(0, 0, w, h);
        this.vfxOverlay.source.update();
        this.vfxWasNonEmpty = false;
      }
    }

    // Sync Native GPU Batched Particle Sprites (Frustum-Culled & Perf-Budgeted!)
    const particleBudget = isHigh ? MAX_GPU_PARTICLES : 220;
    const pCount = Math.min(particleBudget, world.particles.length);
    let visibleParticles = 0;
    for (let i = 0; i < pCount; i++) {
      const pt = world.particles[i];
      if (pt.x < cullMinX || pt.x > cullMaxX || pt.y < cullMinY || pt.y > cullMaxY) continue;
      const sp = this.particleSprites[visibleParticles++];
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
    for (let i = visibleParticles; i < MAX_GPU_PARTICLES; i++) {
      this.particleSprites[i].visible = false;
    }

    // Only run WebGL Bloom when in High mode AND there is actual VFX/particles on screen!
    const needVfxBloom = isHigh && this.vfxBloomFilter !== null && (hasVfxCanvas || visibleParticles > 0);
    if (needVfxBloom && !this.vfxBloomApplied) {
      this.vfxBloomContainer.filters = [this.vfxBloomFilter!];
      this.vfxBloomApplied = true;
    } else if (!needVfxBloom && this.vfxBloomApplied) {
      this.vfxBloomContainer.filters = null;
      this.vfxBloomApplied = false;
    }

    // 6. WebGL ShockwaveFilter Space Distortion (High mode only)
    if (this.shockwaveFilter) {
      const sw = isHigh ? world.gpuShockwave : null;
      if (sw && sw.t < sw.dur) {
        const sp = this.worldToScreen(sw.wx, sw.wy, camX, camY, zoom);
        this.shockwaveFilter.center = { x: sp.x, y: sp.y };
        this.shockwaveFilter.time = sw.t;
        this.shockwaveFilter.amplitude = Math.min(sw.amplitude, 9) * (1 - (sw.t / sw.dur) * 0.45);
        this.shockwaveFilter.wavelength = sw.wavelength;
        this.shockwaveFilter.speed = sw.speed;
        this.shockwaveFilter.radius = sw.dur * sw.speed;
        this.shockwaveFilter.brightness = 1.12;
        if (!this.shockwaveApplied) {
          this.worldRoot.filters = [this.shockwaveFilter];
          this.shockwaveApplied = true;
        }
      } else if (this.shockwaveApplied) {
        this.worldRoot.filters = null;
        this.shockwaveApplied = false;
      }
    }

    // 7. Crisp Damage Floaters Overlay (Idle-Skipped!)
    if (this.floaterOverlay) {
      if (world.floaters.length > 0) {
        const fCtx = beginCamera2D(this.floaterOverlay);
        drawFloaters(fCtx, world);
        fCtx.restore();
        this.floaterOverlay.source.update();
        this.floaterWasNonEmpty = true;
      } else if (this.floaterWasNonEmpty) {
        const d = this.floaterOverlay.dpr;
        this.floaterOverlay.ctx.setTransform(d, 0, 0, d, 0, 0);
        this.floaterOverlay.ctx.clearRect(0, 0, w, h);
        this.floaterOverlay.source.update();
        this.floaterWasNonEmpty = false;
      }
    }

    // 8. Native GPU Ambient Weather Sprites
    const wtype = world.arena.weather;
    const weatherBudget = isHigh ? MAX_GPU_WEATHER : 26;
    const wCount = Math.min(weatherBudget, world.ambient.length);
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

    // 10. Explicitly commit single synchronized WebGL frame (no duplicate ticker RAF!)
    this.app.renderer.render(this.app.stage);

    // 11. Throttled Minimap Render (~20 FPS instead of 60 FPS)
    if (this.minimapCanvas && world.mode === 'play' && this.frameCounter % 3 === 0) {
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
