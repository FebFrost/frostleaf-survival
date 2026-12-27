import type { MonsterSpec } from './monster';
import type { GameWorld } from './world';
import type { MonsterEntity, MonsterKind, PlayerState, ZoneDef } from './types';

export const northCivilians = ['quilter', 'traveller', 'worker'] as const;
export const northInfected = ['miner', 'blackice', 'mask'] as const;
export type NorthCivilian = typeof northCivilians[number];
export type NorthInfected = typeof northInfected[number];

export function isCivilian(kind: MonsterKind): kind is NorthCivilian {
  return northCivilians.some(k => k === kind);
}

export function isInfected(kind: MonsterKind): kind is NorthInfected {
  return northInfected.some(k => k === kind);
}

const civilian = {
  maxHp: 70, speed: 68, damage: 9, attackRange: 46, detectRange: 240,
  width: 38, height: 84, knockbackTaken: 1, xpReward: 0,
  windupDuration: 0.4, attackCooldown: 1.5, drops: [],
};

export const northSpecs: Record<NorthCivilian | NorthInfected, MonsterSpec> = {
  quilter: { ...civilian, name: '旧棉衣' },
  traveller: { ...civilian, name: '拄杖旅人', attackRange: 64, speed: 50 },
  worker: { ...civilian, name: '负伤工人', maxHp: 48, speed: 38 },
  miner: {
    name: '矿灯工', maxHp: 66, speed: 76, damage: 16, attackRange: 78, detectRange: 445,
    width: 42, height: 84, knockbackTaken: 0.85, xpReward: 36,
    windupDuration: 0.56, attackCooldown: 1.25,
    drops: [{ id: 'material', chance: 1, min: 2, max: 4 }],
  },
  blackice: {
    name: '黑冰侵蚀', maxHp: 88, speed: 61, damage: 19, attackRange: 90, detectRange: 405,
    width: 48, height: 84, knockbackTaken: 0.4, xpReward: 52,
    windupDuration: 0.85, attackCooldown: 1.75,
    drops: [
      { id: 'material', chance: 1, min: 2, max: 3 },
      { id: 'grenade', chance: 0.25, min: 1, max: 1 },
    ],
  },
  mask: {
    name: '破面罩', maxHp: 46, speed: 115, damage: 12, attackRange: 123, detectRange: 420,
    width: 38, height: 82, knockbackTaken: 1.15, xpReward: 38,
    windupDuration: 0.48, attackCooldown: 1.1,
    drops: [
      { id: 'ammo_9mm', chance: 0.72, min: 4, max: 9 },
      { id: 'medicine', chance: 0.25, min: 1, max: 1 },
    ],
  },
};

export const aid = {
  quilter: [{ id: 'material', count: 4 }],
  worker: [{ id: 'medicine', count: 1 }],
  survivor: [{ id: 'material', count: 3 }, { id: 'ammo_9mm', count: 12 }],
};

export function travellerHint(world: GameWorld): string {
  if (world.quests.main_blackbox.status === 'claimed') {
    if (world.rail.route === 'carriage') return '「黑匣子交上去了，我也听到了白线的回电。重症车厢暖起来了，窗边还给走夜路的工友留着灯。」';
    if (world.rail.route === 'shelters') return '「黑匣子交上去了。白线那头说，三座候车亭都有人答到，车厢那边的担架也到了。」';
    return '「黑匣子交上去了。那段求救声还在白线上传呢。去荒废公路西头，路灯左边贴着后墙，就是通往编组场的入口。」';
  }
  if (world.inventory.getCount('rhodes_blackbox') > 0) {
    return '「黑匣子带回来了？快下楼，去办事处 1F 的作战任务板交付。前哨还等着核对名单呢。」';
  }
  const roofOpen = world.getRuntime('base_roof').lootedNodes.roof_floorboard;
  const villageRead = world.getRuntime('village_house').lootedNodes.house_lore_bunker;
  if (!roofOpen) return '「右边高台的铁板空响。带撬棍上去，找边缘松动的那一块。」';
  if (!villageRead) return '「村屋里留着避难所的密码。先翻翻屋里的记录，再去医院，能少跑一趟。」';
  return '「从医院往地下走，见了黑冰就盯住脚底。冰圈合拢时跳起来，别硬扛。」';
}

// The mask commits to its facing. Travel is capped by the original target, even if it moves.
export function advanceMask(m: MonsterEntity, zone: ZoneDef, dt: number): void {
  const remaining = Math.max(0, ((m.targetX ?? m.x) - m.x) * m.facing - 32);
  const step = Math.min(remaining, 400 * Math.min(dt, Math.max(0, 0.24 - m.windupTimer)));
  m.x = Math.max(36, Math.min(zone.width - 36, m.x + m.facing * step));
}

export const iceDepth = 58;
export const slashDepth = 32;
export const bladeReach = 47;

export function northStrike(m: MonsterEntity, p: PlayerState): boolean {
  const forward = (p.x - m.x) * m.facing;
  const depth = Math.abs(p.z - m.z);
  const height = Math.abs(p.alt - m.alt);
  if (m.kind === 'blackice') {
    return height <= 18 && Math.hypot(forward / m.attackRange, depth / iceDepth) <= 1;
  }
  const reach = m.kind === 'mask' ? bladeReach : m.attackRange;
  return forward >= -10 && forward <= reach && depth <= slashDepth && height <= 56;
}
