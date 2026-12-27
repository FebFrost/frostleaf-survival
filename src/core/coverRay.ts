import type { CoverBox } from '../data/cover';
import { CONFIG } from '../data/config';
import type { MonsterEntity, PlayerState, ProjectileEntity } from './types';

type Point = { x: number; z: number; alt: number };
type Axis = keyof Point;

// Clip the same [0,1] interval on all axes. Retain the entering face for bounces.
function intersection(a: Point, b: Point, bounds: Pick<CoverBox, 'xMin' | 'xMax' | 'zMin' | 'zMax' | 'bottom' | 'top'>) {
  let t = -Infinity;
  let exit = Infinity;
  let axis: Axis = 'x';
  function clip(key: Axis, min: number, max: number) {
    const d = b[key] - a[key];
    if (!d) return a[key] >= min && a[key] <= max;
    const lo = (min - a[key]) / d;
    const hi = (max - a[key]) / d;
    const enter = Math.min(lo, hi);
    if (enter > t) { t = enter; axis = key; }
    exit = Math.min(exit, Math.max(lo, hi));
    return t <= exit && t <= 1 && exit >= 0;
  }
  if (clip('x', bounds.xMin, bounds.xMax) && clip('z', bounds.zMin, bounds.zMax) &&
      clip('alt', bounds.bottom, bounds.top)) return { t, exit, axis: axis as Axis };
}

export function firstCover(boxes: readonly CoverBox[], start: Point, end: Point) {
  let first: { box: CoverBox; t: number; axis: Axis } | undefined;
  for (const box of boxes) {
    const hit = intersection(start, end, box);
    if (!hit || hit.exit <= 0) continue;
    // A drop-through, old save or station can surround the launch point.
    // Ignore only the exit; any subsequent entry still blocks the shot.
    if (hit.t < 0 && (!box.solid || box.platformPart)) continue;
    const t = Math.max(0, hit.t);
    if (!first || t < first.t) first = { box, t, axis: hit.axis };
  }
  return first;
}

export function pointAt(a: Point, b: Point, t: number): Point {
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, alt: a.alt + (b.alt - a.alt) * t };
}

export function traceShot(boxes: readonly CoverBox[], start: Point, end: Point, fromPlayer: boolean,
    monsters: MonsterEntity[], player: PlayerState, safe: boolean) {
  const cover = firstCover(boxes, start, end);
  let best = cover?.t ?? Infinity;
  let monster: MonsterEntity | undefined;
  const targets = fromPlayer ? monsters : [player];
  for (const actor of targets) {
    const enemy = 'kind' in actor ? actor : undefined;
    if (enemy && (enemy.state === 'dead' || (safe && enemy.neutral))) continue;
    const w = (enemy?.width ?? CONFIG.PLAYER_WIDTH) * 0.55;
    const depth = enemy ? CONFIG.BULLET_Z_TOLERANCE : CONFIG.MONSTER_ATTACK_Z_RANGE;
    const hit = intersection(start, end, {
      xMin: actor.x - w, xMax: actor.x + w, zMin: actor.z - depth, zMax: actor.z + depth,
      bottom: actor.alt - (enemy ? 8 : 6), top: actor.alt + (enemy ? enemy.height + 10 : CONFIG.PLAYER_HEIGHT + 8),
    });
    if (hit && Math.max(0, hit.t) < best) {
      best = Math.max(0, hit.t);
      monster = enemy;
    }
  }
  if (best !== Infinity) return { point: pointAt(start, end, best), monster, box: cover?.t === best ? cover.box : undefined };
}

// Sweep to contact before reflecting. Retreat slightly so the next tick
// starts outside the surface (including when a grenade rests on a deck).
export function bounceCover(pr: ProjectileEntity, start: Point, end: Point, hit: NonNullable<ReturnType<typeof firstCover>>) {
  const point = pointAt(start, end, Math.max(0, hit.t - 0.0001));
  pr.x = point.x;
  pr.z = point.z;
  pr.alt = point.alt;
  const velocity = hit.axis === 'x' ? 'vx' : hit.axis === 'z' ? 'vz' : 'vAlt';
  const impact = Math.abs(pr[velocity]);
  pr[velocity] *= -0.42;
  if (hit.axis === 'alt') {
    pr.vx *= 0.62;
    pr.vz *= 0.62;
  }
  return impact;
}
