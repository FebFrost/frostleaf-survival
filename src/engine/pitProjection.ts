import type { NightPit } from '../firstNight/contracts';

/** Coordinates relative to the actor's ground contact. Keep the upper body
 * above the rim uncut, then clip the submerged part to the open shaft. */
export function pitProjection(pit: NightPit, x: number, z: number, depth: number, bridge: boolean) {
  const inset = bridge ? 5 : 10;
  const left = pit.x - x + inset;
  const right = pit.x + pit.width - x - inset;
  const bottom = pit.zMax - z + (bridge ? 10 : -10);
  const rim = Math.min(0, bottom);
  const margin = Math.min(26, (right - left) / 2);
  const inward = Math.max(left + margin, Math.min(0, right - margin));
  const t = Math.min(1, Math.sqrt(depth / 52));
  const fade = Math.max(0, Math.min(1, (depth - 58) / 90));
  return {
    left, right, bottom, rim,
    dx: inward * t * (2 - t),
    // Foreshorten the visible descent by the near lip. At the front
    // boundary the weapon dock would otherwise cover the head before fade.
    dy: depth * (0.58 + 0.42 * Math.min(1, Math.max(0, bottom) / 104)),
    scale: 1 - 0.22 * Math.min(1, depth / 150),
    alpha: 1 - fade * fade * (3 - 2 * fade),
  };
}
