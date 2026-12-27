import type { ZoneDef } from '../core/types';

// Each beacon marks a take-off point. Gaps widen either side of the rest deck.
const decks = [300, 548, 802, 1064, 1398, 1674, 1936, 2194].map((x, i) => ({
  x, width: i === 7 ? 396 : i === 3 ? 272 : 206, height: (i + 1) * 76,
  zMin: 508, zMax: 590, style: 'steel' as const,
}));

export const beaconX = (p: { x: number; width: number }, i: number) =>
  p.x + p.width - (i === decks.length - 1 ? 204 : 48);

export const RELAY_TOWER: ZoneDef = {
  id: 'relay_tower', name: '折光检修塔', subtitle: '沿黄灯向右跳上八层钢台，取回高空救援箱',
  zoneType: 'outdoor', biome: 'base_roof', weather: 'snow',
  background: './assets/backgrounds/bg_relay_tower.png',
  groundPlane: './assets/grounds/ground_roof.png', groundTile: './assets/backgrounds/indoor_concrete.png',
  width: 2710, floorY: 550, zMin: 485, zMax: 650, mapPos: { x: 1, y: -3 },
  isSafe: true, ambientDarkness: 0, threatLevel: 0, resourceTier: '救援储备',
  platforms: decks, props: [], stations: [], initialSpawns: [],
  lights: [
    ...decks.map((p, i) => ({ x: beaconX(p, i), y: p.zMin - p.height - 32,
      radius: 145, color: i === 7 ? 0x76f8ff : 0xffb344, intensity: 1.08 })),
    { x: 116, y: 408, radius: 190, color: 0x7bdcff, intensity: 0.8 },
    { x: 2070, y: -282, radius: 152, color: 0xff4934, intensity: 1.2, flicker: true },
  ],
  exits: [
    { id: 'relay_back', kind: 'door', x: 110, z: 522, width: 116, targetZone: 'base_roof',
      targetX: 1220, targetZ: 572, label: '返回天台哨塔' },
    { id: 'relay_lift', kind: 'door', x: 2500, z: 532, alt: decks[7].height, width: 124,
      targetZone: 'base_roof', targetX: 1220, targetZ: 572, label: '乘检修梯直达天台哨塔' },
  ],
  lootNodes: [
    { id: 'relay_log', kind: 'lore', x: 241, z: 549, label: '登塔须知 · 黄灯起跳',
      loreTitle: '检修班的交接簿',
      loreText: '地面结冰，塔梯只肯往下开。救援箱还在八号台，谁去取一趟？\n\n沿钢台中线向右跑，靠近每盏黄灯时向右冲刺跳。四号台留了绷带。摔下来就从左边再爬，取完箱子搭最上面的检修梯回天台。' },
    { id: 'relay_kit', kind: 'medical_crate', x: 1168, z: 554, alt: decks[3].height,
      label: '四号台 · 防寒包', guaranteedItems: [{ id: 'medicine', count: 1 }] },
    { id: 'relay_cache', kind: 'crate', x: 2312, z: 549, alt: decks[7].height, label: '八号台 · 高空救援箱',
      guaranteedItems: [{ id: 'medicine', count: 2 }, { id: 'material', count: 8 }, { id: 'ammo_9mm', count: 30 }] },
  ],
};
