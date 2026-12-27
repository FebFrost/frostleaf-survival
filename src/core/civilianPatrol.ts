import { CONFIG } from '../data/config';
import type { CoverBox } from '../data/cover';
import type { MonsterEntity, PlayerState, ZoneDef } from './types';

export interface CivilianWalk {
  reach: number;
  speed: number;
  rest: number;
  stride: number;
  limp: number;
}

export const northWalks = {
  worker:    { reach: 74, speed: 33, rest: 1.45, stride: 43, limp: 0.24 },
  traveller: { reach: 68, speed: 39, rest: 1.05, stride: 49, limp: 0.08 },
  quilter:   { reach: 84, speed: 48, rest: 0.85, stride: 54, limp: 0 },
} satisfies Record<string, CivilianWalk>;

interface WalkState {
  direction: 1 | -1;
  wait: number;
  talking: boolean;
  distance: number;
  elapsed: number;
  stride: number;
}

// Animation and attention are transient, independent of the save format.
const walks = new WeakMap<MonsterEntity, WalkState>();

export function civilianFrame(m: MonsterEntity): number | undefined {
  const walk = walks.get(m);
  if (!walk || !m.neutral || m.state !== 'patrol') return undefined;
  return Math.floor(walk.distance / walk.stride * 6) % 6;
}

// Pick an uninterrupted stretch on the NPC's own depth lane. Include furniture
// even when players can pass it, but leave overhead and other lanes alone.
function endpoints(m: MonsterEntity, zone: ZoneDef, boxes: readonly CoverBox[], reach: number) {
  let left = Math.max(36, m.patrolOriginX - reach);
  let right = Math.min(zone.width - 36, m.patrolOriginX + reach);
  const radius = m.width * 0.4 + 3;
  const depth = radius * CONFIG.Z_SPEED_RATIO;
  for (const box of boxes) {
    if (m.z < box.zMin - depth || m.z > box.zMax + depth ||
        m.alt >= box.top || m.alt + m.height <= box.bottom) continue;
    if (box.xMin >= m.x) right = Math.min(right, box.xMin - radius);
    if (box.xMax <= m.x) left = Math.max(left, box.xMax + radius);
  }
  return { left, right };
}

export function advanceCivilian(
  m: MonsterEntity, player: PlayerState, zone: ZoneDef, boxes: readonly CoverBox[],
  profile: CivilianWalk, dt: number, resolve: () => void,
): void {
  let walk = walks.get(m);
  if (!walk) {
    walk = { direction: m.facing, wait: 0, talking: false, distance: 0, elapsed: 0, stride: profile.stride };
    walks.set(m, walk);
  }
  m.vx = m.vz = 0;
  m.state = 'idle';
  const dx = player.x - m.x;
  const range = Math.hypot(dx, (player.z - m.z) * CONFIG.INTERACT_Z_SCALE);
  walk.talking = Math.abs(player.alt - m.alt) <= 64 &&
    range <= CONFIG.INTERACT_RADIUS + (walk.talking ? 12 : -6);
  if (walk.talking) {
    if (Math.abs(dx) > 14) m.facing = dx > 0 ? 1 : -1;
    walk.wait = 0.3;
    resolve();
    return;
  }
  if (walk.wait > 0) {
    walk.wait -= dt;
    if (walk.wait > 1e-8) { resolve(); return; }
    dt = -walk.wait;
    walk.wait = 0;
    if (dt < 1e-8) { resolve(); return; }
  }
  const { left, right } = endpoints(m, zone, boxes, profile.reach);
  if (right - left < 24) { resolve(); return; }
  const start = m.x;
  const dir = walk.direction;
  const remaining = dir > 0 ? right - start : start - left;
  // Integrate a slow weight transfer on one leg and a quicker step on the other.
  const rate = Math.PI * 2 * profile.speed / profile.stride;
  const phase = rate * walk.elapsed;
  const advance = profile.speed * dt + profile.limp * profile.speed / rate *
    (Math.sin(phase + rate * dt) - Math.sin(phase));
  const step = Math.max(0, Math.min(advance, remaining));
  m.x += dir * step;
  m.vx = dir * step / dt;
  m.state = 'patrol';
  resolve();
  const actual = Math.abs(m.x - start);
  walk.distance += actual;
  walk.elapsed += dt;
  if (actual > 1e-6) m.facing = dir;
  if (remaining <= advance + 1e-6 || actual + 1e-6 < step) {
    walk.direction = dir === 1 ? -1 : 1;
    walk.wait = profile.rest - dt * (1 - actual / advance);
    walk.distance = walk.elapsed = 0;
    m.vx = 0;
    m.state = 'idle';
  }
}
