import { keyLabel, movementKeys } from '../engine/settings';
import { itemReceipt } from './pickupReceipt';
import { equippedGear, gearSlots } from './combat';
import { TUTORIAL_ID, type NightMap, type NightObject, type NightSpawn, type NightZone } from './contracts';
import type { FirstNightWorld } from './world';

const lane = 560;
const chasm = { x: 1010, width: 70, zMin: 490, zMax: 640 };
const wall = chasm.zMin;
const meds = { x: 1270, z: lane };
const food = { x: 1418, z: 540 };
const highTarget = { x: 1310, z: lane, alt: 204, radius: 21 };
const controlWall = 525;
const watchEntry = { zoneId: 'fn_watch', x: 440, z: 560 };
const watchFire = { x: 220, z: 525 };
const spawn = (zoneId: string): NightSpawn => ({ zoneId, x: 145, z: lane });
const lamp = (x: number, color = 0xffb770, wallZ = wall) =>
  ({ x, y: wallZ - 58, z: wallZ + 9, radius: 226, color, intensity: 0.88 });

function room(id: string, name: string, subtitle: string, width: number, biome: NightZone['biome'],
  index: number, objects: NightObject[], next: NightSpawn, label: string, requires: string[], hint: string): NightZone {
  const outdoor = biome === 'highway';
  return {
    id, name, subtitle, tutorial: true, width, biome, floorY: lane, zMin: chasm.zMin, zMax: chasm.zMax,
    zoneType: outdoor ? 'outdoor' : 'indoor', weather: outdoor ? 'blizzard' : 'dust',
    background: './assets/backgrounds/bg_' + biome + '.png',
    groundPlane: './assets/grounds/ground_' + (biome === 'base_2f' ? 'base_indoor' : biome) + '.png',
    groundTile: './assets/backgrounds/' + (outdoor ? 'roadside_gravel' : 'indoor_concrete') + '.png',
    isSafe: true, threatLevel: 0, resourceTier: '应急储备', ambientDarkness: outdoor ? 0 : 0.24,
    mapPos: { x: index, y: 0 }, platforms: [], stations: [], lootNodes: [], initialSpawns: [],
    props: [], lights: [], objects,
    exits: [{ id: id + '_out', x: width - 108, z: wall, width: 124, kind: 'door', label,
      targetZone: next.zoneId, targetX: next.x, targetZ: next.z, targetAlt: next.alt, requires, hint }],
  };
}

export function createTutorial(snowSpawn: NightSpawn): NightMap {
  const hall = room(TUTORIAL_ID, '地下候车室', '断轨以东还有灯光', 1640, 'bunker', 0, [
    { id: 'fn_boards', kind: 'barrier', label: '松动木障', x: 622, z: lane, width: 54, height: 132, hp: 2 },
    { id: 'fn_warning', kind: 'sign', label: '断桥 · 坠落致命', x: 876, z: wall },
    { id: 'fn_meds', kind: 'loot', label: '急救包', ...meds, radius: 64, items: [{ id: 'medicine', count: 2 }] },
    { id: 'fn_food', kind: 'loot', label: '值班口粮', ...food, radius: 38, items: [{ id: 'food', count: 2 }] },
  ], spawn('fn_range'), '进入警备靶场', ['fn_boards', 'fn_meds', 'fn_food'], '先拿齐急救包和值班口粮');
  hall.pits = [{ ...chasm }];
  hall.lights = [lamp(955, 0xff523d), lamp(meds.x, 0x80edca), lamp(food.x)];
  hall.props = [{ type: 'barrel', x: 92, z: 508, width: 52, height: 64 }];

  const range = room('fn_range', '警备靶场', '两盏靶灯转绿后放行', 1720, 'base_2f', 1, [
    { id: 'fn_pistol', kind: 'loot', label: '手枪与手枪弹', x: 295, z: lane,
      items: [{ id: 'pistol', count: 1 }, { id: 'ammo_45', count: 16 }] },
    { id: 'fn_near', kind: 'target_near', label: '近靶', x: 660, z: lane, width: 82, height: 106, radius: 32 },
    { id: 'fn_refill', kind: 'sign', label: '远射线 · 缺弹自动补给', x: 960, z: wall },
    { id: 'fn_far', kind: 'target_far', label: '远靶', ...highTarget, width: 52, height: 106,
      requires: ['fn_near'] },
  ], spawn('fn_control'), '进入控制室', ['fn_pistol', 'fn_near', 'fn_far'], '用手枪依次命中近靶和远靶');
  range.exits[0].x = 1440;
  range.lights = [lamp(295), lamp(660, 0xff715a), lamp(960),
    { ...lamp(highTarget.x, 0x6de8ff), y: highTarget.z - highTarget.alt - 52 }];

  const control = room('fn_control', '风闸控制室', '扳下墙边的开关', 1350, 'hospital', 2, [
    { id: 'fn_ordnance', kind: 'loot', label: '步枪弹与手雷', x: 430, z: lane,
      items: [{ id: 'ammo_9mm', count: 30 }, { id: 'grenade', count: 2 }] },
    { id: 'fn_power', kind: 'switch', label: '风闸电源', x: 905, z: controlWall, radius: 30, requires: ['fn_ordnance'], hint: '先拿左边的步枪弹和手雷' },
  ], spawn('fn_crossing'), '推开风闸', ['fn_ordnance', 'fn_power'], '拿走弹药，再打开风闸电源');
  control.zMin = controlWall;
  control.zMax = 595;
  control.exits[0].z = controlWall;
  control.lights = [lamp(430, undefined, controlWall), lamp(905, 0x7de1ff, controlWall)];
  control.props = [{ type: 'table', x: 658, z: 594, width: 115, height: 46 }];

  const crossing = room('fn_crossing', '背风道口', '风里有一扇亮着的窗', 2260, 'highway', 3, [
    { id: 'fn_coat', kind: 'loot', label: '巡路人的防寒衣', x: 1700, z: lane, items: [{ id: 'coat', count: 1 }] },
  ], watchEntry, '进入守夜屋', ['fn_coat'], '先拿门边的防寒衣');
  crossing.props = [510, 1120, 1680].map(x => ({ type: 'street_lamp', x, z: 497, width: 106, height: 264 }));
  crossing.props.push({ type: 'rock', x: 825, z: 610, width: 108, height: 57 });
  crossing.lights = crossing.props.slice(0, 3).map(p => ({ ...lamp(p.x), z: p.z, y: 302 }));

  const watch = room(watchEntry.zoneId, '守夜屋', '烤暖双手再出发', 880, 'house', 4, [
    { id: 'fn_warmed', kind: 'fire', label: '炉火', ...watchFire, radius: 151 },
  ], snowSpawn, '前往雪原', ['fn_warmed'], '先靠近左边的炉火');
  watch.background = './assets/firstNight/cabin_room_v2.png';
  watch.zMin = 500;
  watch.zMax = 600;
  watch.floorY = 550;
  Object.assign(watch.exits[0], { x: watchEntry.x, z: watch.zMin, width: 90 });
  watch.props = [{ type: 'table', x: 711, z: 516, width: 157, height: 68 }];
  watch.lights = [
    { ...watchFire, y: watchFire.z - 48, color: 0xff933a, radius: 235, intensity: .92, flicker: true },
    { x: watchEntry.x, y: 352, radius: 330, color: 0xffd29c, intensity: .55 },
  ];
  const zones = Object.fromEntries([hall, range, control, crossing, watch].map(z => [z.id, z]));
  return { zones, spawn: spawn(TUTORIAL_ID) };
}

export function tutorialRefill(w: FirstNightWorld) {
  const f = w.night.flags;
  // Only replace depleted practice rounds. Never stockpile ammunition.
  if (w.currentZoneId !== 'fn_range' || !f.fn_pistol || f.fn_far ||
    w.player.dead || w.player.mags.pistol || w.inventory.getCount('ammo_45')) return;
  const added = w.inventory.addItem('ammo_45', 8);
  if (!added) return;
  const text = '靶场补发手枪弹 ×' + added + ' · ' + keyLabel('KeyR') + ' 装弹';
  w.emit('toast', { ...itemReceipt('ammo_45', added, text), source: '靶场补给' });
}

const slotKeys = ['Digit1', 'Digit2', 'Digit3', 'Digit4'] as const;
function gearHint(w: FirstNightWorld, id: 'pistol' | 'grenade') {
  const name = id === 'pistol' ? '手枪' : '手雷';
  const slot = gearSlots(w).indexOf(id);
  return slot < 0 ? 'Tab 把' + name + '装入 1–4 槽' : keyLabel(slotKeys[slot]) + ' 切换' + name;
}

export function tutorialHint(w: FirstNightWorld): string {
  const p = w.player, f = w.night.flags;
  const e = keyLabel('KeyE'), sprint = keyLabel('ShiftLeft'), jump = keyLabel('Space');
  const arrow = (x: number) => x < p.x - 44 ? '← ' : x > p.x + 44 ? '→ ' : '';
  const zone = w.getZone(), exit = zone.exits[0];
  const prompt = w.getActiveInteractPrompt();
  const approach = (x:number, action:string, z = lane) => {
    const direction = Math.abs(p.x-x) > 20 ? (p.x < x ? '→ ' : '← ')
      : Math.abs(p.z-z) > 20 ? (p.z < z ? '↓ ' : '↑ ') : '';
    return direction + '靠近' + action;
  };
  const interact = (x: number, action: string, z = lane) => {
    const direction = prompt?.x === x ? '' : Math.abs(x - p.x) > 20 ? (x < p.x ? '← ' : '→ ') : (p.z > z ? '↑ ' : '↓ ');
    if (direction && prompt) return direction + action;
    return direction + e + ' ' + action;
  };
  switch (w.currentZoneId) {
    case TUTORIAL_ID:
      if (p.dead || w.fallPit) return '';
      if (p.x < 270 && !f.fn_boards) return movementKeys() + ' 移动 · 留意左下生命值 · 向右走';
      if (!f.fn_boards) return '→ 贴近木障，指向木板点左键出拳';
      if (p.x < chasm.x + chasm.width) return '坠落致命 · 向右按住 ' + sprint + '，到边缘按 ' + jump;
      if (!f.fn_meds) return approach(meds.x, '急救包 · Tab 背包治疗');
      if (!f.fn_food) return approach(food.x, '值班口粮 · Tab 背包进食', food.z);
      break;
    case 'fn_range':
      if (!f.fn_pistol) return approach(295, '手枪和子弹');
      if (f.fn_near && f.fn_far) break;
      if (equippedGear(w) !== 'pistol') return gearHint(w, 'pistol');
      if (p.reloading) return '装弹中 · 留在射击线附近';
      if (!p.mags.pistol) return keyLabel('KeyR') + ' 装填手枪';
      if (Math.abs(p.z - lane) > 30) return (p.z > lane ? '↑' : '↓') + (f.fn_near ? ' 回到通道中间' : ' 与靶架站在同一排');
      if (!f.fn_near) {
        if (p.x < 511 || p.x > 596) return (p.x < 511 ? '→ ' : '← ') + '走到近靶前的蓝线';
        return p.aiming ? '对准近靶红心 · 左键射击' : '指向近靶红心 · 左键开火并保持瞄准';
      }
      if (p.x < 921) return '→ 向右走到黄色线 · 远靶在右上方';
      if (p.x > 1015) return '← 退回黄色线';
      if (!p.aiming) return '点一次右键瞄准 · 松开后准星继续收紧';
      return p.crosshairSpread > 0.045 ? '等准星收紧 · 再点右键退出' : '对准靶心点左键 · 再点右键退出';
    case 'fn_control':
      if (!f.fn_ordnance) return approach(430, '步枪弹和手雷');
      if (!f.fn_power && p.x < 785 && w.inventory.getCount('grenade')) {
        if (equippedGear(w) === 'grenade')
          return p.aiming ? '→ 风闸 · 准星越小越准，左键投雷' : '→ 风闸 · 点右键瞄准，左键投雷';
        if (Math.abs(p.x - 430) < 120) return '→ 风闸开关 · ' + gearHint(w, 'grenade');
      }
      if (!f.fn_power) return interact(905, '拉下后墙风闸开关', zone.zMin);
      break;
    case 'fn_crossing':
      if (p.x < 1320 && !f.fn_coat) return '风雪正在带走体温 · 按住 ' + sprint + ' 向右跑';
      if (!f.fn_coat) return approach(1700, '防寒衣自动穿上');
      if (p.x < 1950) return '防寒衣减慢失温 · 进右侧小屋烤火';
      break;
    case 'fn_watch':
      if (!f.fn_warmed) return arrow(watchFire.x) + '靠近炉火回暖，留意体温';
      if (w.nearFire) return arrow(exit.x) + '回到中央木门 · 前往雪原';
      break;
    default: return '';
  }
  if (prompt?.id !== exit.id) {
    const lower = exit.z === zone.zMax;
    return (arrow(exit.x) || (lower ? '↓ ' : '↑ ')) + (lower ? '靠近下方墙门 · ' : '靠近上方墙门 · ') + exit.label;
  }
  return e + ' ' + exit.label;
}
