import { CONFIG } from '../data/config';
import type { CoverBox } from '../data/cover';
import type { NightZone } from './contracts';

export interface ClosedEdge {
  side: 'left' | 'right';
  scale: number;
  nearX: number;
  faceX: number;
  inset: number;
  stopX: number;
  zMin: number;
  zMax: number;
  box: CoverBox;
}

// Only a missing connection closes an end. Locks, destination flags and
// north/south hatches don't change that topology.
export function closedEdges(zone: NightZone): readonly ClosedEdge[] {
  if (zone.zoneType !== 'outdoor') return [];
  const { width, zMin, zMax } = zone;
  // edge_fence (220 x 652): post feet at rows 635 and 280, near post
  // centred on column 34, far shoe ending at 211. Include the 20px
  // steel base on the lane side, then leave the player's half-width.
  const scale = (zMax - zMin) / (635 - 280);
  const nearInset = (211 - 34) * scale;
  const inset = Math.ceil(nearInset + 20 * scale);
  const result: ClosedEdge[] = [];
  for (const side of ['left', 'right'] as const) {
    const left = side === 'left';
    if (zone.exits.some(e => e.kind === 'edge' && (e.x < width / 2) === left)) continue;
    const nearX = left ? nearInset : width - nearInset;
    const faceX = left ? inset : width - inset;
    const stopX = faceX + (left ? 1 : -1) * CONFIG.PLAYER_WIDTH / 2;
    // Cover the projectile simulation fringe and the entire vertical lane.
    // No finite landing surface, durability, drop or saved object.
    const box: CoverBox = {
      id: zone.id + '_closed_' + side,
      xMin: left ? 0 : faceX, xMax: left ? faceX : width,
      zMin: zMin - 40, zMax: zMax + 40,
      bottom: 0, top: Infinity, solid: true,
    };
    result.push({ side, scale, nearX, faceX, inset, stopX, zMin, zMax, box });
  }
  return result;
}
