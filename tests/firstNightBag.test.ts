import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { acknowledgeItem } from '../src/firstNight/unreadItems';
import { FirstNightWorld } from '../src/firstNight/world';

const idle = new InputManager().sampleAndReset();

function session() {
  const storage = new MemoryStorage();
  const w = new FirstNightWorld(storage);
  w.startNew(1217);
  function pickup(zone:string,id:string) {
    const z = w.zones[zone], o = z.objects.find(item => item.id === id)!;
    w.enterZoneImmediate(zone,o.x,o.z ?? z.floorY,o.alt);
    return w.tryInteract();
  }
  function drop() {
    const {x,y,z,alt} = w.player;
    w.getRuntime().drops.push({uid:'drop',itemId:'material',count:2,x,y,z,alt,vAlt:0,bobPhase:0,age:0});
    w.step(1/60,idle);
  }
  return {w,pickup,drop,storage};
}

it('marks only collected bag slots, preserving unread stacks across a second pickup', () => {
  const {w,pickup} = session();
  expect(w.night.unreadItems).toBeUndefined();
  expect(pickup('fn_tutorial','fn_meds')).toBe(true);
  expect(pickup('fn_tutorial','fn_food')).toBe(true);
  acknowledgeItem(w.night,'food');
  expect(w.night.unreadItems).toEqual(['medicine']);
  expect(pickup('fn_range','fn_pistol')).toBe(true);
  expect(pickup('fn_control','fn_ordnance')).toBe(true);
  expect(pickup('fn_crossing','fn_coat')).toBe(true);
  w.night.flags.fn_works_passed = true;
  expect(pickup('fn_works','fn_works_supply')).toBe(true);
  expect(w.night.unreadItems).toEqual(['medicine','pistol','ammo_45','ammo_9mm','grenade','coat','food']);
  expect(w.night.food).toBe(4);
  w.startNew(8430);
  expect(w.night.unreadItems).toBeUndefined();
});

it('does not mark a rejected pickup or ground drop, then marks only successful transfers', () => {
  const {w,pickup,drop} = session();
  w.inventory.addItem('ammo_45',100000);
  expect(pickup('fn_tutorial','fn_meds')).toBe(false);
  drop();
  expect(w.getRuntime().drops).toHaveLength(1);
  expect(w.night.unreadItems).toBeUndefined();
  w.inventory.slots[0] = null;
  w.step(1/60,idle);
  expect(w.getRuntime().drops).toHaveLength(0);
  expect(w.night.unreadItems).toEqual(['material']);
  acknowledgeItem(w.night,'material');
  drop();
  expect(w.inventory.getCount('material')).toBe(4);
  expect(w.night.unreadItems).toEqual(['material']);
});

it('keeps unread status per slot and does not infer new pickups from legacy inventory', () => {
  const {w,pickup,storage} = session();
  expect(pickup('fn_tutorial','fn_food')).toBe(true);
  expect(w.saveManual()).toBe(true);
  acknowledgeItem(w.night,'food');
  expect(w.saveManual('manual2')).toBe(true);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.night.unreadItems).toEqual(['food']);
  expect(w.continueGame('manual2')).toBe(true);
  expect(w.night.unreadItems).toEqual([]);
  const key = 'frostleaf.first-night.v1.manual';
  const old = JSON.parse(storage.getItem(key)!);
  delete old.night.unreadItems;
  storage.setItem(key,JSON.stringify(old));
  expect(w.continueGame('manual')).toBe(true);
  expect(w.night.food).toBe(2);
  expect(w.night.unreadItems).toBeUndefined();
});
