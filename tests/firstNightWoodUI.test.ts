import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { WEAPON_DEFS } from '../src/data/items';
import { NIGHT_WEAPONS } from '../src/firstNight/combat';
import { dawnCountdown } from '../src/firstNight/hudExtras';
import { nightBag } from '../src/firstNight/nightBag';
import { markNewItem } from '../src/firstNight/unreadItems';
import { FirstNightWorld } from '../src/firstNight/world';

it('keeps firewood separate from scrap and hides an exhausted or missing stack', () => {
  const w = new FirstNightWorld(new MemoryStorage());
  w.inventory.addItem('material',3);
  const materials = () => nightBag(w).items.filter(item => item?.group === 'material');
  delete w.night.wood;
  expect(materials()).toHaveLength(1);
  w.night.wood = 2;
  markNewItem(w.night,'wood');
  expect(materials().map(item => [item?.id,item?.count])).toEqual([['material',3],['wood',2]]);
  expect(materials()[1]?.image).toContain('firewood.png');
  materials()[1]?.onRead?.();
  expect(materials()[1]?.onRead).toBeUndefined();
  markNewItem(w.night,'wood');
  expect(materials()[1]?.onRead).toBeDefined();
  w.night.wood = 0;
  expect(materials()).toHaveLength(1);
});

it('shortens the First Night axe label without modifying shared weapon stats', () => {
  expect(NIGHT_WEAPONS.axe).toEqual({...WEAPON_DEFS.axe,name:'手斧'});
  expect(WEAPON_DEFS.axe.name).toBe('霜刃战术手斧');
});

it('uses game hours and rounds partial minutes up until dawn', () => {
  const w = new FirstNightWorld(new MemoryStorage());
  w.night.stage = 'survive';
  w.night.clockMinutes = 600.5;
  expect(dawnCountdown(w)).toBe('距天亮 14小时');
  w.night.clockMinutes = 601.2;
  expect(dawnCountdown(w)).toBe('距天亮 13时59分');
  w.night.clockMinutes = 1439.8;
  expect(dawnCountdown(w)).toBe('距天亮 1分钟');
  w.night.stage = 'complete';
  expect(dawnCountdown(w)).toBe('');
});
