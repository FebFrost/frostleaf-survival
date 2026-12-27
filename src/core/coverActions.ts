import type { CoverBox } from '../data/cover';
import { CONFIG } from '../data/config';
import { firstCover } from './coverRay';

type Point = { x: number; z: number; alt: number };

export function coverUnderfoot(b: CoverBox, x: number, z: number, radius: number) {
  const depth = radius * CONFIG.Z_SPEED_RATIO;
  return x > b.xMin - radius && x < b.xMax + radius && z > b.zMin - depth && z < b.zMax + depth;
}

export function meleeBlocked(boxes: readonly CoverBox[], start: Point, end: Point) {
  // Standing at a terminal or on a one-way deck must not provide melee immunity.
  const between = boxes.filter(b => b.solid ||
    (!coverUnderfoot(b, start.x, start.z, 0) && !coverUnderfoot(b, end.x, end.z, 0)));
  return !!firstCover(between, start, end);
}

function nearestPoint(b: CoverBox, p: Point): Point {
  return {
    x: Math.max(b.xMin, Math.min(b.xMax, p.x)),
    z: Math.max(b.zMin, Math.min(b.zMax, p.z)),
    alt: Math.max(b.bottom, Math.min(b.top, p.alt)),
  };
}

export function meleeCover(boxes: readonly CoverBox[], p: Point & { facing: number }, range: number, depth: number) {
  const start = { x: p.x, z: p.z, alt: p.alt + 38 };
  let nearest;
  let distance = Infinity;
  for (const box of boxes) {
    if (box.maxHp === undefined || box.bottom > p.alt + 64 || box.top <= p.alt) continue;
    if (box.propIndex != null && p.alt < box.bottom) continue;
    const point = nearestPoint(box, start);
    const dx = (point.x - p.x) * p.facing;
    const dz = Math.abs(point.z - p.z);
    const d = Math.hypot(dx, dz);
    if (dx < 0 || dx > range || dz > depth || d >= distance) continue;
    if (meleeBlocked(boxes.filter(b => b !== box), start, point)) continue;
    nearest = { box, point };
    distance = d;
  }
  return nearest;
}

export function* blastTargets(boxes: readonly CoverBox[], origin: Point) {
  const seen = new Set<string>();
  for (const box of boxes) {
    if (box.maxHp === undefined || seen.has(box.id)) continue;
    const point = nearestPoint(box, origin);
    const distance = Math.hypot(point.x - origin.x, (point.z - origin.z) * CONFIG.GRENADE_Z_SCALE);
    if (distance > CONFIG.GRENADE_RADIUS || Math.abs(point.alt - origin.alt) > 130) continue;
    if (firstCover(boxes.filter(b => b.id !== box.id), origin, point)) continue;
    seen.add(box.id);
    yield { box, point, distance };
  }
}
