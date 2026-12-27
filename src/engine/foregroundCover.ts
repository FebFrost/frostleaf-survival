import { Container, Sprite, Texture } from 'pixi.js';

export interface ForegroundCover {
  node: Container;
  left: number;
  right: number;
  top: number;
  bottom: number;
  cutout?: Sprite;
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
  if (box.node.zIndex <= depth || x + 56 <= box.left || x - 56 >= box.right ||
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
