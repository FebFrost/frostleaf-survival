import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { GameWorld } from '../src/core/world';
import { InputManager } from '../src/engine/input';
import { equipWeapon } from '../src/firstNight/combat';
import type { NightItem } from '../src/firstNight/contracts';
import { FirstNightWorld } from '../src/firstNight/world';

const idle = new InputManager().sampleAndReset();
function session() {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(1217);
  w.enterZoneImmediate('fn_woods',990,560);
  w.drainEvents();
  function loot(id:string,...items:NightItem[]) {
    w.getZone().objects.push({kind:'loot',id,label:id,x:w.player.x,z:w.player.z,
      items:items.map(id=>({id,count:1}))});
    w.step(1/60,idle);
  }
  return {w,loot};
}
function sounds(events:ReturnType<GameWorld['drainEvents']>) {
  return events.filter(e=>e.type==='sfx').map(e=>e.payload?.name)
    .filter(name=>['pickup','weapon_pickup','weapon_switch'].includes(String(name)));
}
function drop(w:GameWorld) {
  const {x,z}=w.player;
  w.getRuntime().drops.push({uid:'test',itemId:'grenade',count:1,x,z,y:z,alt:0,vAlt:0,bobPhase:0,age:0});
  w.step(1/60,idle);
  return sounds(w.drainEvents());
}

it('plays one acquisition sound per bundle and keeps the HUD event and manual switching',()=>{
  const {w,loot}=session();
  loot('cache','pistol','ammo_45','grenade');
  const events=w.drainEvents();
  expect(sounds(events)).toEqual(['weapon_pickup']);
  expect(events.filter(e=>e.type==='weapon_switched')).toHaveLength(1);
  w.step(1/60,idle);
  expect(sounds(w.drainEvents())).toEqual([]);
  loot('repeat','pistol','grenade');
  expect(sounds(w.drainEvents())).toEqual(['pickup']);
  loot('medicine','medicine');
  expect(sounds(w.drainEvents())).toEqual(['pickup']);
  expect(equipWeapon(w,null)).toBe(true);
  expect(equipWeapon(w,'pistol')).toBe(true);
  expect(sounds(w.drainEvents())).toEqual(['weapon_switch','weapon_switch']);
});

it('waits for capacity, grants a busy player the weapon without switching and never replays on load',()=>{
  const {w,loot}=session();
  w.inventory.addItem('material',50*w.inventory.slots.length);
  loot('blocked','axe','ammo_45');
  expect(w.night.weapons).toEqual([]);
  expect(sounds(w.drainEvents())).toEqual([]);
  expect(w.inventory.consumeItem('material',50)).toBe(true);
  w.player.attackCooldown=.4;
  w.step(1/60,idle);
  expect(w.night.weapons).toEqual(['axe']);
  expect(sounds(w.drainEvents())).toEqual(['weapon_pickup']);
  expect(w.saveManual()).toBe(true);
  expect(w.continueGame('manual')).toBe(true);
  expect(sounds(w.drainEvents())).toEqual([]);
});

it('shares grenade discovery between drops and caches, including restocking after empty and reload',()=>{
  const {w,loot}=session();
  expect(drop(w)).toEqual(['weapon_pickup']);
  expect(w.inventory.consumeItem('grenade',1)).toBe(true);
  expect(w.saveManual()).toBe(true);
  expect(w.continueGame('manual')).toBe(true);
  loot('refill','grenade');
  expect(sounds(w.drainEvents())).toEqual(['pickup']);
  expect(drop(w)).toEqual(['pickup']);
  const other=session();
  other.loot('first','grenade','ammo_9mm');
  expect(sounds(other.w.drainEvents())).toEqual(['weapon_pickup']);
  expect(drop(other.w)).toEqual(['pickup']);
});

it('recognizes grenades carried by older saves even after the stack runs out',()=>{
  const {w,loot}=session();
  w.inventory.addItem('grenade',1);
  expect(w.night.flags.got_grenade).toBeFalsy();
  expect(w.saveManual()).toBe(true);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.inventory.consumeItem('grenade',1)).toBe(true);
  loot('new_supply','grenade');
  expect(sounds(w.drainEvents())).toEqual(['pickup']);
});

it('keeps prototype refills ordinary and emits only the destination name for arrival',()=>{
  const w=new GameWorld(new MemoryStorage());
  expect(w.inventory.getCount('grenade')).toBeGreaterThan(0);
  w.drainEvents();
  expect(drop(w)).toEqual(['pickup']);
  const dest=Object.values(w.getZone().exits)[0];
  w.beginTransition(dest.targetZone,dest.targetX,dest.targetZ);
  for(let i=0;i<5;i++) w.step(.05,idle);
  expect(w.currentZoneId).toBe(dest.targetZone);
  expect(w.drainEvents().filter(e=>e.type==='toast').map(e=>e.payload?.text)).toEqual([w.getZone().name]);
});

it('marks only accepted beds at fade-out, persists through dawn, travel and saves, and permits reuse',()=>{
  const {w}=session();
  w.night.stage='home';
  const room='fn_snow_start_room';
  function at(kind:'home'|'bed',zone=room) {
    const o=w.zones[zone].objects.find(o=>o.kind===kind)!;
    w.enterZoneImmediate(zone,o.x,o.z);
    return o.id;
  }
  const bed=at('bed');
  expect(w.tryInteract()).toBe(false);
  expect(w.night.flags[bed]).toBeFalsy();
  const home=at('home');
  expect(w.tryInteract()).toBe(true);
  expect(w.night.flags[home]).toBe(true);
  const other=at('bed','fn_woods_room');
  expect(w.tryInteract()).toBe(false);
  expect(w.night.flags[other]).toBeFalsy();
  at('bed');
  expect(w.tryInteract()).toBe(true);
  expect(w.sleepPhase).toBe('fade_out');
  expect(w.night.flags[bed]).toBe(true);
  expect(w.night.flags.fn_rested).toBeFalsy();
  for(let i=0;i<12;i++) w.step(.05,idle);
  expect(w.continueGame('auto')).toBe(true);
  expect(w.night.flags[bed]).toBe(true);
  at('bed','fn_woods_room');
  expect(w.saveManual()).toBe(true);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.night.flags[other]).toBeFalsy();
  at('bed');
  expect(w.night.flags[home]).toBe(true);
  expect(w.night.flags[bed]).toBe(true);
  expect(w.tryInteract()).toBe(true);
});
