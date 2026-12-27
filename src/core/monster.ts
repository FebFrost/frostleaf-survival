import type { MonsterEntity, MonsterKind } from './types';
import { isCivilian, northSpecs } from './northExtra';

let monsterUidCounter = 1;

export interface MonsterSpec {
  name: string;
  maxHp: number;
  speed: number;
  damage: number;
  attackRange: number;
  detectRange: number;
  width: number;
  height: number;
  knockbackTaken: number;
  xpReward: number;
  windupDuration: number;
  attackCooldown: number;
  drops: Array<{ id: string; chance: number; min: number; max: number }>;
}

export const MONSTER_SPECS: Record<MonsterKind, MonsterSpec> = {
  ...northSpecs,
  clacker: {
    name: '扣轨蟹',
    maxHp: 116, speed: 74, damage: 21, attackRange: 238, detectRange: 500,
    width: 80, height: 55, knockbackTaken: 0.22, xpReward: 64,
    windupDuration: 0.68, attackCooldown: 1.65,
    drops: [
      { id: 'material', chance: 1, min: 3, max: 5 },
      { id: 'ammo_45', chance: 0.42, min: 3, max: 6 },
    ],
  },
  wisp: {
    name: '鸣灯蛾',
    maxHp: 42, speed: 97, damage: 12, attackRange: 390, detectRange: 540,
    width: 48, height: 48, knockbackTaken: 1.1, xpReward: 44,
    windupDuration: 0.85, attackCooldown: 2.1,
    drops: [
      { id: 'material', chance: 0.8, min: 1, max: 2 },
      { id: 'medicine', chance: 0.32, min: 1, max: 1 },
    ],
  },
  zombie: {
    name: '感染者',
    maxHp: 58,
    speed: 78,
    damage: 13,
    attackRange: 52,
    detectRange: 380,
    width: 38,
    height: 82,
    knockbackTaken: 1.0,
    xpReward: 28,
    windupDuration: 0.34,
    attackCooldown: 1.15,
    drops: [
      { id: 'material', chance: 0.72, min: 1, max: 3 },
      { id: 'ammo_9mm', chance: 0.35, min: 4, max: 9 },
      { id: 'medicine', chance: 0.12, min: 1, max: 1 },
    ],
  },
  hound: {
    name: '霜原野狗',
    maxHp: 38,
    speed: 192,
    damage: 11,
    attackRange: 48,
    detectRange: 460,
    width: 52,
    height: 46,
    knockbackTaken: 1.25,
    xpReward: 34,
    windupDuration: 0.22,
    attackCooldown: 0.85,
    drops: [
      { id: 'material', chance: 0.6, min: 1, max: 2 },
      { id: 'ammo_45', chance: 0.25, min: 2, max: 5 },
    ],
  },
  raider: {
    name: '废土掠夺者',
    maxHp: 74,
    speed: 108,
    damage: 16,
    attackRange: 58,
    detectRange: 480,
    width: 38,
    height: 84,
    knockbackTaken: 0.85,
    xpReward: 46,
    windupDuration: 0.3,
    attackCooldown: 1.05,
    drops: [
      { id: 'material', chance: 0.85, min: 2, max: 4 },
      { id: 'ammo_45', chance: 0.45, min: 4, max: 8 },
      { id: 'ammo_9mm', chance: 0.35, min: 6, max: 14 },
      { id: 'grenade', chance: 0.14, min: 1, max: 1 },
    ],
  },
  survivor: {
    name: '北境生还者',
    maxHp: 90,
    speed: 85,
    damage: 14,
    attackRange: 55,
    detectRange: 300,
    width: 38,
    height: 84,
    knockbackTaken: 0.8,
    xpReward: 30,
    windupDuration: 0.35,
    attackCooldown: 1.2,
    drops: [{ id: 'material', chance: 0.8, min: 2, max: 3 }],
  },
};

export function createMonster(
  kind: MonsterKind,
  x: number,
  z: number,
  threatLevel = 1,
  opts?: { neutral?: boolean; dialogue?: string; alt?: number },
): MonsterEntity {
  const spec = MONSTER_SPECS[kind];
  const scale = 1 + Math.max(0, threatLevel - 1) * 0.16;
  const maxHp = Math.round(spec.maxHp * scale);
  const alt = opts?.alt || (kind === 'wisp' ? 46 : 0);
  // Deterministic slight lane offset so enemy packs fan out naturally across Z depth
  const uidNum = monsterUidCounter++;
  const laneOffset = ((uidNum % 3) - 1) * 18;
  return {
    uid: `m_${uidNum}`,
    kind,
    x,
    y: z - alt,
    z,
    alt,
    vx: 0,
    vy: 0,
    vz: 0,
    vAlt: 0,
    laneOffset,
    facing: -1,
    hp: maxHp,
    maxHp,
    speed: spec.speed,
    damage: Math.round(spec.damage * (1 + Math.max(0, threatLevel - 1) * 0.1)),
    attackRange: spec.attackRange,
    detectRange: spec.detectRange,
    width: spec.width,
    height: spec.height,
    knockbackTaken: spec.knockbackTaken,
    xpReward: Math.round(spec.xpReward * scale),
    state: 'idle',
    neutral: opts?.neutral ?? (kind === 'survivor' || isCivilian(kind)),
    dialogue: opts?.dialogue,
    gifted: false,
    aiTimer: 0.2,
    attackCooldown: 0,
    windupTimer: 0,
    stunTimer: 0,
    flashTimer: 0,
    animTime: Math.random() * 5,
    targetX: null,
    targetZ: null,
    patrolOriginX: x,
    patrolOriginZ: z,
    deathTimer: 0,
    rangedCooldown: 1.4,
  };
}

export function applyDamageToMonster(
  m: MonsterEntity,
  amount: number,
  dir: number,
  knockback: number,
): boolean {
  if (m.state === 'dead') return false;
  // Attacking a neutral survivor turns them hostile!
  if (m.neutral) m.neutral = false;
  m.hp = Math.max(0, m.hp - amount);
  m.flashTimer = 0.14;
  // The boiler shell carries momentum through light hits once the dash begins.
  if (m.hp > 0 && m.kind === 'clacker' && m.state === 'attack') return false;
  m.stunTimer = 0.15;
  m.vx = dir * knockback * m.knockbackTaken;
  if (m.hp <= 0) {
    m.state = 'dead';
    m.deathTimer = 0.7;
    return true;
  }
  m.state = 'stun';
  m.windupTimer = 0;
  return false;
}

export function rollMonsterDrops(kind: MonsterKind, rng = Math.random): Array<{ id: string; count: number }> {
  const spec = MONSTER_SPECS[kind];
  const result: Array<{ id: string; count: number }> = [];
  for (const d of spec.drops) {
    if (rng() <= d.chance) {
      const count = d.min + Math.floor(rng() * (d.max - d.min + 1));
      result.push({ id: d.id, count });
    }
  }
  return result;
}
