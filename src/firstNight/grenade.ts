import type { GameWorld } from '../core/world';
import type { ProjectileEntity } from '../core/types';
import { firstCover, pointAt } from '../core/coverRay';
import { CONFIG } from '../data/config';
import type { CoverBox } from '../data/cover';

export const THROW_SPREAD = .16;
export const THROW_FOCUS = .012;
const gravity = CONFIG.GRAVITY * .85;
const floor = 6;
type Point = { x: number; z: number; alt: number };
type Flight = Pick<ProjectileEntity, 'x' | 'z' | 'alt' | 'vx' | 'vz' | 'vAlt'>;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi));

// The pointer selects a ground point. Above the back of the lane, raise the
// arc instead. Below the feet, shorten time of flight so release is downward.
// Signed unit errors are supplied only by the actual throw.
export function grenadeLaunch(w: GameWorld, direction = 0, power = 0) {
  const p = w.player, zone = w.getZone();
  const origin = { x: p.x, z: p.z, alt: p.alt + 56 };
  const y = p.z - p.alt - 52 + p.aimOffsetY;
  const dx = p.aimOffsetX;
  // The player can stand on a deck: pointing at their boots still means
  // dropping straight down, not throwing to the rear ground lane.
  const feet = Math.hypot(dx, p.aimOffsetY - 52);
  const dz = clamp(y + p.alt * Math.max(0, 1 - feet / 32), zone.zMin, zone.zMax) - p.z;
  const reach = Math.hypot(dx, dz);
  const spread = p.aiming ? clamp(p.crosshairSpread, THROW_FOCUS, THROW_SPREAD) : THROW_SPREAD;
  const angle = direction * spread;
  const force = 1 + power * spread;
  const x = p.x + clamp(dx * .5, -18, 18);
  const drop = origin.alt - floor;
  const hang = Math.sqrt(2 * drop / gravity);
  const high = Math.max(0, zone.zMin - y);
  const low = clamp((p.aimOffsetY - 52) / 26, 0, 1);
  const arc = clamp(.32 + reach * .0015 + high * .003, .32, .98);
  const direct = hang * .70;
  const downward = Math.max(low, clamp(1 - reach / 72, 0, 1));
  const distance = Math.hypot(dx - (x - p.x), dz);
  // A distant point slightly below the boots needs time to travel. Solve
  // vertical release for that time instead of truncating a low, fast throw.
  const time = Math.min(.98, Math.max(distance / 530, arc + (direct - arc) * downward));
  const speed = Math.min(530, distance / time) * force;
  const bearing = Math.atan2(dz, dx - (x - p.x)) + angle;
  const vx = Math.cos(bearing) * speed;
  const vz = clamp(Math.sin(bearing) * speed, (zone.zMin - p.z) / time, (zone.zMax - p.z) / time);
  const vAlt = (gravity * time / 2 - drop / time) * force;
  return { origin, x, z:p.z, alt:origin.alt, vx, vz, vAlt };
}

// Solve ground contact before sweeping the segment, so a low fast throw
// cannot hit a wall beyond its first bounce on a slow frame.
export function grenadeStep(p: Flight, dt: number, boxes: readonly CoverBox[], origin?: Point) {
  const handHit = origin && firstCover(boxes, origin, p);
  const groundTime = (p.vAlt + Math.sqrt(p.vAlt ** 2 + 2 * gravity * Math.max(0, p.alt - floor))) / gravity;
  const t = Math.min(dt, groundTime);
  const end = { x:p.x + p.vx * t, z:p.z + p.vz * t,
    alt: t === groundTime ? floor : p.alt + (p.vAlt - gravity * t / 2) * t };
  const start = origin && handHit ? origin : p;
  const target = handHit ? { x:p.x, z:p.z, alt:p.alt } : end;
  const hit = handHit ?? firstCover(boxes, p, end);
  return { start, target, hit, vAlt: p.vAlt - gravity * (handHit ? 0 : t * (hit?.t ?? 1)) };
}

export function grenadePreview(w: GameWorld): Point[] {
  const p = grenadeLaunch(w);
  const boxes = w.activeCover();
  const points = [p.origin];
  const dt = 1 / 60;
  for (let i = 0; i < CONFIG.GRENADE_FUSE / dt; i++) {
    const { start, target, hit, vAlt } = grenadeStep(p, dt, boxes, i === 0 ? p.origin : undefined);
    if (hit) {
      points.push(pointAt(start, target, hit.t));
      break;
    }
    points.push(target);
    if (target.alt <= floor) break;
    Object.assign(p, target, { vAlt });
  }
  return points;
}
