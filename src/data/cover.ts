import type { ZoneDef } from '../core/types';
import { CONFIG } from './config';
import { lootSize, stationSize } from '../engine/propLayout';

export type CoverBox = {
  id: string;
  xMin: number; xMax: number;
  zMin: number; zMax: number;
  bottom: number; top: number;
  solid: boolean;
  maxHp?: number;
  propIndex?: number;
  platformIndex?: number;
  platformPart?: 'deck' | 'post';
  stationId?: string;
  lootId?: string;
};

// Fractions of the rendered canvas occupied by the solid silhouette.
// Ignore flames, handles, pillows, table ornaments and the snow fringe.
const profiles: Record<string, [width: number, height: number, depth: number, hp?: number]> = {
  barrel: [0.81, 0.93, 20, 75],
  campfire: [0.76, 0.61, 20],
  rock: [0.84, 0.70, 22],
  table: [0.89, 0.85, 24, 55],
  bed: [0.96, 0.75, 27],
  hospital_bed: [0.93, 0.78, 28],
  scavenge_crate: [0.95, 0.91, 26, 65],
};

export function timberPosts(x: number, width: number) {
  const spans = Math.max(1, Math.round(width / 230));
  return Array.from({ length: spans + 1 }, (_, i) =>
    i === 0 ? x + 12 : i === spans ? x + width - 22 : x + Math.round((width * i) / spans) - 5);
}

const cache = new WeakMap<ZoneDef, readonly CoverBox[]>();
export function coverForZone(zone: ZoneDef): readonly CoverBox[] {
  const cached = cache.get(zone);
  if (cached) return cached;
  const boxes: CoverBox[] = [];
  function footprint(x: number, z: number, bottom: number, width: number, height: number, depth: number) {
    const t = Math.max(0, Math.min(1, (z - zone.zMin) / Math.max(1, zone.zMax - zone.zMin)));
    const scale = CONFIG.DEPTH_SCALE_MIN + t * (CONFIG.DEPTH_SCALE_MAX - CONFIG.DEPTH_SCALE_MIN);
    const half = width * scale / 2;
    return { xMin: x - half, xMax: x + half, bottom, top: bottom + height * scale,
      zMin: Math.max(zone.zMin, z - depth * 0.65 * scale), zMax: Math.min(zone.zMax, z + depth * 0.35 * scale) };
  }
  zone.props.forEach((p, propIndex) => {
    const profile = profiles[p.type];
    if (!profile) return;
    const [w, h, depth, maxHp] = profile;
    const z = p.z ?? zone.zMin + 16;
    boxes.push({ id: `prop:${p.type}:${p.x}:${z}`, propIndex, solid: true, maxHp,
      ...footprint(p.x, z, p.alt ?? 0, p.width * w, p.height * h, depth) });
  });
  for (const s of zone.stations) {
    const size = stationSize[s.prop];
    if (!size || s.prop === 'quest_board') continue;
    const [w, h] = size;
    boxes.push({ id: 'station:' + s.id, stationId: s.id, solid: false,
      ...footprint(s.x, s.z ?? zone.zMin + 14, s.alt ?? 0, w * 0.88, h * (s.prop === 'workbench' ? 0.65 : 0.76), 18) });
  }
  for (const n of zone.lootNodes) {
    if (n.kind === 'lore' || n.kind === 'floorboard') continue;
    const [, w, h] = lootSize[n.kind];
    boxes.push({ id: 'loot:' + n.id, lootId: n.id, solid: false,
      ...footprint(n.x, n.z ?? zone.floorY, n.alt ?? 0, w * 0.94, h * 0.93, 18) });
  }
  zone.platforms.forEach(({ x, zMin, zMax, width, height, style, vehicle }, platformIndex) => {
    const id = `platform:${style}:${x}:${height}:${zMin}`;
    if (style === 'car') {
      const suv = vehicle === 'suv';
      const belt = height * (suv ? 0.63 : 0.61);
      boxes.push({ id, platformIndex, solid: true, xMin: x + 3, xMax: x + width - 3,
        zMin, zMax, bottom: 0, top: belt });
      boxes.push({ id: id + ':cab', platformIndex, solid: true, xMin: x + width * (suv ? 0.05 : 0.12),
        xMax: x + width * (suv ? 0.66 : 0.72), zMin, zMax, bottom: belt, top: height });
      return;
    }
    const bottom = Math.max(0, height - (style === 'wood' ? 18 : 20));
    boxes.push({ id, platformIndex, platformPart: 'deck', solid: true, xMin: x, xMax: x + width, zMin, zMax, bottom, top: height });
    if (!bottom) return;
    // Two rows of narrow posts leave the centre lane clear for shots under the deck.
    function post(left: number, w: number, front: boolean) {
      const depth = Math.min(w, (zMax - zMin) / 3);
      boxes.push({ id: id + (front ? ':front:' : ':back:') + left, platformIndex, platformPart: 'post', solid: true,
        xMin: left, xMax: left + w, zMin: front ? zMax - depth : zMin, zMax: front ? zMax : zMin + depth,
        bottom: 0, top: bottom });
    }
    if (style === 'wood') {
      for (const px of timberPosts(x, width)) {
        post(px, 10, true);
        post(px + 3, 8, false);
      }
    } else {
      const concrete = style === 'concrete';
      const pier = Math.min(28, Math.max(18, Math.round(width * 0.14)));
      for (const front of [true, false]) {
        const inset = concrete ? (front ? 6 : 14) : (front ? 10 : 16);
        const w = concrete ? (front ? pier : pier - 4) : (front ? 9 : 7);
        post(x + inset, w, front);
        post(x + width - inset - w, w, front);
      }
    }
  });
  cache.set(zone, boxes);
  return boxes;
}
