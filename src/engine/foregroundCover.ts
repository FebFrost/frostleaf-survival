import { Container, Sprite, Texture } from 'pixi.js';

export interface ForegroundCover {
  node: Container;
  left: number;
  right: number;
  top: number;
  bottom: number;
  alwaysInFront?: boolean;
  cutout?: Sprite;
}

export interface DepthLayers {
  depth: Container;
  foreground?: Container;
  scale: (z: number) => number;
  order: (x: number, z: number, alt: number) => number;
  cover?: ForegroundCover[];
}

export interface ScenePlacement {
  plane?: 'back' | 'foot' | 'front' | 'silhouette';
  scale?: number;
  // Optional reveal aperture. Bounds are in local unscaled coordinates.
  reveal?: Pick<ForegroundCover, 'left' | 'right' | 'top' | 'bottom'>;
}

export class SceneDepth {
  private roots: Container[] = [];
  private reveals: ForegroundCover[] = [];

  constructor(private layers: DepthLayers, private backZ: number) {}

  place = (x: number, z: number, alt = 0, options: ScenePlacement = {}) => {
    const { plane = 'foot', scale = this.layers.scale(z), reveal } = options;
    if (reveal && !this.layers.cover) throw new Error('Missing foreground cover list');
    // Hard foreground covers weapons and world effects, never progress text.
    // Standalone scenes without an effects layer can share a sorted parent.
    const hard = plane === 'front' || plane === 'silhouette';
    const parent = hard && this.layers.foreground ? this.layers.foreground : this.layers.depth;
    const front = this.layers.foreground ? 0 : Number.MAX_SAFE_INTEGER - 1;
    const root = parent.addChild(new Container());
    this.roots.push(root);
    root.position.set(x, z - alt);
    root.scale.set(scale);
    root.zIndex = plane === 'back' ? this.backZ - 1
      : plane === 'front' ? front
      : plane === 'silhouette' ? front + 1
      : this.layers.order(x, z, alt);
    if (reveal && this.layers.cover) {
      const box = { node: root, alwaysInFront: hard, left: x + reveal.left * scale, right: x + reveal.right * scale,
        top: root.y + reveal.top * scale, bottom: root.y + reveal.bottom * scale };
      this.layers.cover.push(box);
      this.reveals.push(box);
    }
    return root;
  };

  destroy() {
    for (const box of this.reveals) {
      clearCover(box);
      const list = this.layers.cover!;
      const i = list.indexOf(box);
      if (i >= 0) list.splice(i, 1);
    }
    for (const root of this.roots) root.destroy({ children: true });
    this.reveals.length = this.roots.length = 0;
  }
}

// Mask the composited object once, including its backing, trim and supports.
// Fading the container instead accumulates opacity across all those layers.
export function createCoverTexture(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255,255,255,0.94)');
  gradient.addColorStop(0.57, 'rgba(255,255,255,0.91)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = Texture.from(canvas);
  texture.source.scaleMode = 'linear';
  return texture;
}

export function clearCover(box: ForegroundCover) {
  if (!box.cutout) return;
  box.node.mask = null;
  box.cutout.destroy();
  box.cutout = undefined;
}

export function updateCover(box: ForegroundCover, texture: Texture, x: number, y: number, depth: number) {
  const cy = y - 48;
  if ((!box.alwaysInFront && box.node.zIndex <= depth) || x + 56 <= box.left || x - 56 >= box.right ||
      cy + 86 <= box.top || cy - 86 >= box.bottom) {
    clearCover(box);
    return;
  }
  if (!box.cutout) {
    const mask = new Sprite(texture);
    mask.anchor.set(0.5);
    mask.width = 112;
    mask.height = 172;
    box.node.parent!.addChild(mask);
    box.node.setMask({ mask, inverse: true, channel: 'alpha' });
    box.cutout = mask;
  }
  box.cutout.position.set(x, cy);
}
