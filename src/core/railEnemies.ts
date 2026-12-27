import { MONSTER_SPECS } from './monster';
import type { MonsterEntity, PlayerState, ProjectileEntity, ZoneDef } from './types';
import { CONFIG } from '../data/config';

const DASH_SPEED = 530;
export const CRUSH_DEPTH = 24;
export const LAMP_HEIGHT = 19;

// Snapshot all three coordinates at the start of the warning. No homing after that.
function coldlight(m: MonsterEntity): ProjectileEntity {
  const x = m.x + m.facing * 16;
  const alt = m.alt + LAMP_HEIGHT;
  const dx = m.targetX! - x;
  const dz = m.targetZ! - m.z;
  const da = m.targetAlt! - alt;
  const time = Math.max(0.18, Math.hypot(dx, dz, da) / 258);
  const life = time + 0.55;
  return {
    uid: 'cold_' + m.uid + '_' + m.animTime, kind: 'coldlight', fromPlayer: false,
    origin: { x: m.x, z: m.z, alt },
    x, z: m.z, alt, y: m.z - alt, vx: dx / time, vz: dz / time,
    vAlt: da / time, vy: (dz - da) / time,
    damage: m.damage, knockback: 0, radius: 6, life, maxLife: life,
  };
}

// GameWorld advances shared clocks, handles stun/death, clamps movement and resolves gravity.
export function tickRailEnemy(
  m: MonsterEntity, p: PlayerState, zone: ZoneDef, dt: number,
  shots: ProjectileEntity[], hit: (damage: number, dir: number) => void,
): void {
  const flying = m.kind === 'wisp';
  const spec = MONSTER_SPECS[m.kind];
  m.vx = m.vz = 0;
  if (m.state === 'windup') {
    m.windupTimer = Math.max(0, m.windupTimer - dt);
    if (m.windupTimer > 0) return;
    m.state = 'attack';
    if (flying) {
      shots.push(coldlight(m));
      m.attackCooldown = spec.attackCooldown;
      return;
    }
  }
  if (!flying && m.state === 'attack') {
    const remaining = Math.abs(m.targetX! - m.x);
    const travel = Math.min(DASH_SPEED * dt, remaining);
    m.vx = m.facing * DASH_SPEED;
    m.x += m.facing * travel;
    const contact = Math.abs(m.x - p.x) <= 47 && Math.abs(m.z - p.z) <= CRUSH_DEPTH
      && Math.abs(m.alt - p.alt) <= 42;
    if (contact || travel >= remaining) {
      if (contact) hit(m.damage, m.facing);
      m.state = 'idle';
      m.vx = 0;
      m.attackCooldown = spec.attackCooldown;
    }
    return;
  }
  if (flying) {
    const hover = 46 + 6 * Math.sin(m.animTime * 4);
    m.alt += Math.max(-90 * dt, Math.min(90 * dt, hover - m.alt));
  }
  m.state = 'idle';
  if (m.attackCooldown > spec.attackCooldown - 0.46 || p.dead) return;
  const dx = p.x - m.x;
  const dz = p.z - m.z;
  const distance = Math.hypot(dx, dz);
  const elevation = Math.abs(p.alt - m.alt);
  if (distance > m.detectRange || elevation > CONFIG.MONSTER_DETECT_ALT_RANGE) return;
  if (dx) m.facing = dx > 0 ? 1 : -1;

  const aligned = flying || (Math.abs(dz) <= 18 && elevation <= 42);
  if (aligned && distance <= m.attackRange && m.attackCooldown <= 0) {
    m.state = 'windup';
    m.windupTimer = spec.windupDuration;
    m.targetX = flying ? p.x : Math.max(36, Math.min(zone.width - 36, m.x + m.facing * 280));
    m.targetZ = flying ? p.z : m.z;
    m.targetAlt = flying ? p.alt + 40 : m.alt;
    return;
  }

  // Back away between shots. Ground enemies close depth first when already alongside.
  const goalX = flying ? dx - m.facing * 255 : Math.abs(dx) < 65 ? 0 : dx;
  const goalZ = flying ? dz + m.laneOffset : dz;
  const length = Math.hypot(goalX, goalZ);
  if (length < 5) return;
  m.state = 'chase';
  m.vx = m.speed * goalX / length;
  m.vz = m.speed * goalZ / length;
  m.x += m.vx * dt;
  m.z += m.vz * dt;
}
