import { GALLERY_IDS } from '../data/champions';
import type { ChampionId } from '../types/game';
import type { RigPoseState } from './martialSprite';

type Layers = { still: HTMLImageElement; parts: HTMLImageElement[]; scale: number };
const sprites = new Map<ChampionId, Layers>();

// Keep the gallery SVG as the only art source. Rasterize its independent joints once.
function prepare(id: ChampionId) {
  const url = './sprites/' + id.replaceAll('_', '-') + '.svg';
  const still = new Image();
  still.src = url;
  const sprite: Layers = {still, parts: [], scale: 1};
  sprites.set(id, sprite);
  fetch(url).then(res => res.text()).then(async source => {
    const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
    const root = doc.documentElement;
    const body = root.querySelector('g')!;
    sprite.scale = Number(body.getAttribute('transform')?.match(/[\d.]+/)?.[0] ?? 1);
    // Left leg, right leg, cloak, rear arm, torso, front arm.
    const layers = Array.from({length: 6}, () => body.cloneNode(false) as Element);
    let layer = 2;
    for (const node of Array.from(body.children)) {
      const transform = node.getAttribute('transform') ?? '';
      if (transform.startsWith('scale(-1 1)')) layer = 0;
      else if (transform.startsWith('scale(1 1)')) layer = 1;
      else if (transform.startsWith('translate(17 -108)')) layer = 3;
      else if (transform.startsWith('translate(-25 -108)')) layer = 5;
      layers[layer].append(node);
      if (layer <= 1) layer = 2;
      if (layer === 3) layer = 4;
    }
    if (layers.some(part => !part.childElementCount)) return;
    root.setAttribute('width','320');
    root.setAttribute('height','384');
    const images = layers.map(part => {
      body.replaceChildren(part);
      body.removeAttribute('transform');
      const im = new Image();
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(root));
      return im;
    });
    await Promise.all(images.map(im => im.decode()));
    sprite.parts = images;
  }).catch(() => { /* The intact SVG remains usable if a joint cannot be loaded. */ });
}
if (typeof Image !== 'undefined') GALLERY_IDS.forEach(prepare);

export function drawGallerySprite(c: CanvasRenderingContext2D, id: ChampionId, st: RigPoseState) {
  const sprite = sprites.get(id);
  if (!sprite) return false;
  if (!sprite.still.naturalWidth) return true;
  c.save();
  const scale = st.portrait ? 0.43 / sprite.scale : 0.43;
  c.scale((st.dir ?? 1) * scale, scale);
  if (st.portrait || !sprite.parts.length) {
    c.drawImage(sprite.still, -100, -222, 200, 240);
  } else {
    const t = st.time ?? 0, step = st.moving ? Math.sin(15 * t) : 0;
    const thrust = Math.max(Math.sin((st.attackAnim ?? 0) * Math.PI), Math.min(1, (st.castPose ?? 0) * 3));
    const joint = (i: number, x: number, y: number, angle: number) => {
      c.save();
      c.translate(x * sprite.scale, y * sprite.scale);
      c.rotate(angle);
      c.translate(-x * sprite.scale, -y * sprite.scale);
      c.drawImage(sprite.parts[i], -100, -222, 200, 240);
      c.restore();
    };
    joint(0, -20, -44, step * 0.49);
    joint(1, 20, -44, -step * 0.49);
    c.translate(0, Math.sin(t * 3) * 1.6);
    c.rotate((st.dashing ? 0.23 : 0.075 * thrust) - (st.flinch ?? 0) * 0.1);
    joint(2, 0, 0, 0);
    joint(3, 17, -108, -step * 0.12 - thrust * (st.skill === 'R' ? 1.12 : 0.46));
    joint(4, 0, 0, 0);
    const angle = st.skill === 'W' ? 0.48 : st.skill === 'R' ? -1.22 : id === 'tieu_vien_son' ? -0.7 : -0.38;
    joint(5, -25, -108, step * 0.13 + angle * thrust);
  }
  c.restore();
  return true;
}

export function waitForPortrait(id: ChampionId, redraw: () => void) {
  const img = sprites.get(id)?.still;
  if (!img || img.complete) return;
  img.addEventListener('load', redraw, {once: true});
  return () => img.removeEventListener('load', redraw);
}
