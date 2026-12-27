import type { MonsterEntity } from '../core/types';
import { CONFIG } from '../data/config';

// H2 lift is baked into the poses. At alpha >= 128 the exclusive paw
// bottoms are 234, 238, 226, 211, 241, 250, 227, 223 on a y=242 rig.
// Plant hind (0,1) and fore (4,5) paws, keeping both suspended phases.
// Give grounded poses more travel for the paw's backwards sweep.
const poses = [
  { end: 1, offsetY: 8 },
  { end: 2.35, offsetY: 4 },
  { end: 3.15, offsetY: 4 },
  { end: 4, offsetY: 9 },
  { end: 5.45, offsetY: 1 },
  { end: 6.35, offsetY: -8 },
  { end: 7.15, offsetY: 3 },
  { end: 8, offsetY: 2 },
] as const;

const strides = new WeakMap<MonsterEntity, { x: number; z: number; phase: number }>();

/** Advance only by ground covered, preserving phase through patrol/chase changes. */
export function sampleHoundGait(m: MonsterEntity) {
  if ((m.state !== 'chase' && m.state !== 'patrol') || m.speed <= 0 || Math.hypot(m.vx, m.vz) <= 4) {
    strides.delete(m);
    return null;
  }
  const chasing = m.state === 'chase';
  const fps = chasing ? 13.5 : 8.5;
  let stride = strides.get(m);
  if (!stride) {
    // Enter on a planted paw. Stagger packs using the per-entity animation seed.
    stride = { x: m.x, z: m.z, phase: Math.floor(m.animTime * fps) % 2 === 0 ? 0 : 4 };
    strides.set(m, stride);
  } else {
    // Invert the simulation's axis-specific movement factors to recover
    // distance at full speed, including diagonal and depth-only movement.
    const dx = (m.x - stride.x) / (chasing ? 1 : 0.38);
    const dz = (m.z - stride.z) / (chasing ? CONFIG.Z_SPEED_RATIO : 0.25);
    // Preserve the original paw travel at 172 px/s as chase speed changes.
    stride.phase = (stride.phase + Math.hypot(dx, dz) * fps / 172) % poses.length;
    stride.x = m.x;
    stride.z = m.z;
  }
  const phase = stride.phase;
  const frame = poses.findIndex(pose => phase < pose.end);
  return { frame, offsetY: poses[frame].offsetY };
}
