import type { CoverBox } from '../data/cover';
import { CONFIG } from '../data/config';
import type { MonsterEntity, ZoneDef } from './types';

type Point = { x: number; z: number; alt: number };

/** Resolve new ground spawns only. The closest free point among rectangular
 * obstacles lies on one face or at the intersection of two faces. */
export function clearGroundSpawn(m: MonsterEntity, zone: ZoneDef, boxes: readonly CoverBox[]) {
  if (m.alt !== 0) return;
  const radius = m.width * 0.4;
  const depth = radius * CONFIG.Z_SPEED_RATIO;
  const bounds = boxes.filter(b => b.solid && b.top > 0 && b.bottom < m.height &&
    !(b.propIndex != null && b.bottom > 0)).map(b => ({
      left: b.xMin - radius, right: b.xMax + radius, back: b.zMin - depth, front: b.zMax + depth,
    }));
  const blocked = (x: number, z: number) => bounds.some(b =>
    x > b.left && x < b.right && z > b.back && z < b.front);
  if (!blocked(m.x, m.z)) return;
  const xs = [m.x, ...bounds.flatMap(b => [b.left, b.right])];
  const zs = [m.z, ...bounds.flatMap(b => [b.back, b.front])];
  let nearest = Infinity;
  for (const x of xs) {
    if (x < 36 || x > zone.width - 36) continue;
    for (const z of zs) {
      if (z < zone.zMin || z > zone.zMax) continue;
      const dist = (x - m.x) ** 2 + (z - m.z) ** 2;
      if (dist >= nearest || blocked(x, z)) continue;
      nearest = dist;
      m.patrolOriginX = x;
      m.patrolOriginZ = z;
    }
  }
  if (nearest < Infinity) {
    m.x = m.patrolOriginX;
    m.y = m.z = m.patrolOriginZ;
  }
}

/** Sweep a character's footprint against side faces. The world resolves landings. */
export function moveWithCover(
  boxes: readonly CoverBox[], start: Point, end: Point,
  radius: number, height: number, dropping: boolean,
): { x: number; z: number } {
  let { x, z, alt } = start;
  let dx = end.x - x;
  let dz = end.z - z;
  const depth = radius * CONFIG.Z_SPEED_RATIO;

  // A hit removes one axis. Sweep the remaining tangent again so a second
  // obstacle can stop the slide, independent of the order of the boxes.
  for (let pass = 0; pass < 2 && (dx || dz); pass++) {
    let first = 1;
    let stopX = false;
    let edge = 0;
    for (const box of boxes) {
      // Dropping releases support vertically. Keep adjacent platforms and
      // vehicle cabs solid, even during the short one-way landing cooldown.
      if (!box.solid || (dropping && box.platformPart === 'deck' &&
          start.x >= box.xMin - 10 && start.x <= box.xMax + 10 &&
          start.z >= box.zMin && start.z <= box.zMax)) continue;
      const left = box.xMin - radius, right = box.xMax + radius;
      const back = box.zMin - depth, front = box.zMax + depth;
      if (Math.max(x, x + dx) <= left || Math.min(x, x + dx) >= right ||
          Math.max(z, z + dz) <= back || Math.min(z, z + dz) >= front) continue;

      const faceX = dx > 0 ? left : right;
      const faceZ = dz > 0 ? back : front;
      const tx = dx ? (faceX - x) / dx : -Infinity;
      const tz = dz ? (faceZ - z) / dz : -Infinity;
      const t = Math.max(tx, tz);
      // After walking off a ledge the centre may be outside the deck while
      // the footprint still overlaps. Allow retreat and sliding, not re-entry
      // through the side. A legacy save or deliberate drop inside can exit.
      if (t < 0 && box.platformPart && alt < box.top && alt + height > box.bottom) {
        const inwardX = (x <= box.xMin && dx > 0) || (x >= box.xMax && dx < 0);
        const inwardZ = (z <= box.zMin && dz > 0) || (z >= box.zMax && dz < 0);
        if (inwardX || inwardZ) {
          first = 0;
          stopX = inwardX;
          edge = stopX ? x : z;
        }
      }
      if (t < 0 || t >= first) continue;
      if (dx && t >= ((dx > 0 ? right : left) - x) / dx) continue;
      if (dz && t >= ((dz > 0 ? front : back) - z) / dz) continue;
      const feet = alt + (end.alt - alt) * t;
      // Props on a one-way deck belong to its upper lane. A head protruding
      // through a low deck must not collide with the barrel above. Retain
      // contact for feet resting on the deck before gravity is resolved.
      if (box.propIndex != null && box.bottom > Math.max(start.alt, feet, 0)) continue;
      if (feet >= box.top || feet + height <= box.bottom) continue;
      first = t;
      stopX = tx >= tz;
      edge = stopX ? faceX : faceZ;
    }
    if (first === 1) return { x: x + dx, z: z + dz };
    // Snap exactly to the contacted face to avoid accumulating roundoff at rest.
    x = stopX ? edge : x + dx * first;
    z = stopX ? z + dz * first : edge;
    alt += (end.alt - alt) * first;
    dx = stopX ? 0 : end.x - x;
    dz = stopX ? end.z - z : 0;
  }
  return { x, z };
}
