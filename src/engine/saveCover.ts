import type { GameWorld } from '../core/world';

// Limit the full URL (including base64 expansion), not just compressed bytes.
export const SAVE_COVER_LIMIT = 32 * 1024;
const width = 192, height = 256;
const sources = new WeakMap<GameWorld, () => CoverCanvas | undefined>();

interface CoverCanvas {
  width: number;
  height: number;
  getContext(type: '2d'): Pick<CanvasRenderingContext2D, 'getImageData'> | null;
  toDataURL?(type: string, quality: number): string;
}

/** Accept only bounded, inline raster data with a matching file signature. */
export function safeSaveCover(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > SAVE_COVER_LIMIT) return;
  const match = /^data:image\/(webp|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length % 4) return;
  try {
    const bytes = atob(match[2]);
    if (bytes.length < 32) return;
    if (match[1] === 'jpeg') {
      if (bytes.startsWith('\xff\xd8\xff') && bytes.endsWith('\xff\xd9')) return value;
    } else {
      const size = bytes.charCodeAt(4) | bytes.charCodeAt(5) << 8 |
        bytes.charCodeAt(6) << 16 | bytes.charCodeAt(7) << 24;
      if (bytes.startsWith('RIFF') && size === bytes.length - 8 &&
          /^WEBPVP8[ LX]/.test(bytes.slice(8,16))) return value;
    }
  } catch { /* A corrupt optional picture must not invalidate a save. */ }
}

/** Logical screen coordinates, independent of display pixel density. */
export function saveCoverFrame(x: number, y: number, screenWidth: number, screenHeight: number) {
  const w = width * 2, h = height * 2;
  if (![x,y,screenWidth,screenHeight].every(Number.isFinite) || screenWidth < w || screenHeight < h ||
      x < 0 || y < 0 || x > screenWidth || y > screenHeight) return;
  return {
    x: Math.min(screenWidth - w, Math.max(0, Math.round(x - w/2))),
    y: Math.min(screenHeight - h, Math.max(0, Math.round(y - h/2))),
    width: w, height: h,
  };
}

export function bindSaveCover(world: GameWorld, source: () => CoverCanvas | undefined) {
  sources.set(world, source);
}

export function captureSaveCover(world: GameWorld): string | undefined {
  try {
    const canvas = sources.get(world)?.();
    if (!canvas?.toDataURL || canvas.width !== width || canvas.height !== height) return;
    const pixels = canvas.getContext('2d')?.getImageData(0,0,width,height).data;
    if (!pixels?.length) return;
    // Lost contexts can return a transparent, black or clear-colour buffer.
    let min = 255, max = 0, visible = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i+3] < 128) continue;
      visible++;
      const light = (pixels[i] + 2*pixels[i+1] + pixels[i+2]) / 4;
      min = Math.min(min, light);
      max = Math.max(max, light);
    }
    if (visible < width*height/2 || max-min < 12) return;
    for (const type of ['image/webp','image/jpeg']) {
      for (const quality of [.76,.52]) {
        const url = canvas.toDataURL(type,quality);
        if (!url.startsWith('data:'+type+';')) break;
        const cover = safeSaveCover(url);
        if (cover) return cover;
      }
    }
  } catch { /* Missing textures, tainted canvas or context loss: save without art. */ }
}
