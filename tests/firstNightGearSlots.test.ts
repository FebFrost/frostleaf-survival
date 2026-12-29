import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { FirstNightWorld } from '../src/firstNight/world';
import { assignGear, cycleGear, equippedGear, equippedId, gearSlots, swapGear, type NightGear } from '../src/firstNight/combat';

const idle = new InputManager().sampleAndReset();
const key = 'frostleaf.first-night.v1.manual';
function setup() {
  const storage = new MemoryStorage();
  const w = new FirstNightWorld(storage);
  w.startNew(1217);
  function pickup(zone:string,id:string) {
    const o = w.zones[zone].objects.find(o=>o.items?.some(i=>i.id===id))!;
    w.enterZoneImmediate(zone,o.x,o.z,o.alt);
    w.step(1/60,{...idle,interactJustPressed:true});
    expect(w.night.flags[o.id]).toBe(true);
  }
  return {w,storage,pickup};
}

it.each([1,2,3,4] as const)('reorders both ways while keeping the selection from slot %i',slot=>{
  const {w} = setup();
  w.night.weapons.push('axe','pistol');
  w.inventory.addItem('grenade',2);
  assignGear(w,1,'axe');
  assignGear(w,2,'grenade');
  assignGear(w,3,'pistol');
  w.step(1/60,{...idle,weaponSlotJustPressed:slot});
  const held = equippedGear(w);
  const inventory = w.inventory.serialize();
  w.drainEvents();
  expect(swapGear(w,1,2)).toBe(true);
  expect(gearSlots(w)).toEqual(['grenade','axe','pistol',null]);
  expect(w.player.weaponSlot).toBe(slot===1 ? 2 : slot===2 ? 1 : slot);
  expect(equippedGear(w)).toBe(held);
  expect(swapGear(w,2,1)).toBe(true);
  expect(w.player.weaponSlot).toBe(slot);
  expect(swapGear(w,2,4)).toBe(true);
  expect(gearSlots(w)).toEqual(['axe',null,'pistol','grenade']);
  expect(equippedGear(w)).toBe(held);
  expect(w.inventory.serialize()).toEqual(inventory);
  expect(w.drainEvents()).toEqual([]);
  expect(w.saveManual()).toBe(true);
  w.startNew(42);
  expect(w.continueGame('manual')).toBe(true);
  expect(gearSlots(w)).toEqual(['axe',null,'pistol','grenade']);
  expect(equippedGear(w)).toBe(held);
  expect(w.player.weaponSlot).toBe(slot===2 ? 4 : slot);
});

it('preserves a held rifle burst, reloading and the throw animation during moves',()=>{
  const {w} = setup();
  w.night.weapons.push('mp5');
  w.inventory.addItem('ammo_9mm',30);
  w.inventory.addItem('grenade',2);
  assignGear(w,1,'mp5');
  w.player.mags.mp5 = 8;
  w.step(1/60,{...idle,leftClickJustPressed:true,leftHeld:true,aimScreen:{x:900,y:400}});
  expect(w.player.mags.mp5).toBe(7);
  expect(w.player.aiming).toBe(true);
  function move(from:1|2,to:1|2) {
    const before = structuredClone(w.player);
    expect(swapGear(w,from,to)).toBe(true);
    expect(w.player).toEqual({...before,weaponSlot:to});
  }
  move(1,2);
  for (let i=0;i<12;i++) w.step(1/60,{...idle,leftHeld:true});
  expect(w.player.mags.mp5).toBeLessThan(7);
  for (let i=0;i<20;i++) w.step(1/60,idle);
  expect(w.startReload()).toBe(true);
  w.step(1/60,idle);
  move(2,1);
  assignGear(w,2,'grenade');
  expect(w.throwGrenade()).toBe(true);
  expect(w.player.actionPose?.kind).toBe('throw');
  expect(w.player.attackCooldown).toBeGreaterThan(0);
  move(2,1);
  expect(w.inventory.getCount('grenade')).toBe(1);
  expect(w.projectiles.filter(p=>p.kind==='grenade')).toHaveLength(1);
});

it('rejects invalid moves and blocked states without changing bindings or the player',()=>{
  const {w} = setup();
  w.night.weapons.push('axe');
  assignGear(w,1,'axe');
  w.drainEvents();
  function reject(from:number,to:number) {
    const player = structuredClone(w.player);
    const bindings = w.night.gearSlots;
    type Slot = typeof w.player.weaponSlot;
    expect(swapGear(w,from as Slot,to as Slot)).toBe(false);
    expect(w.night.gearSlots).toBe(bindings);
    expect(w.player).toEqual(player);
    expect(w.drainEvents()).toEqual([]);
  }
  reject(2,1);
  reject(1,1);
  reject(0,1);
  reject(1,5);
  w.player.dead = true;
  reject(1,2);
  w.player.dead = false;
  w.fallPit = {x:10,width:20,zMin:500,zMax:600};
  reject(1,2);
  w.fallPit = null;
  w.sleepPhase = 'black';
  reject(1,2);
  w.sleepPhase = 'idle';
  w.transitionState = 'fade_out';
  reject(1,2);
});

it('starts empty, honors custom assignments at pickup and stores overflow only in the bag',()=>{
  const {w,pickup} = setup();
  expect(gearSlots(w)).toEqual([null,null,null,null]);
  expect(assignGear(w,1,'grenade')).toBe(false);
  pickup('fn_range','pistol');
  expect(w.player.weaponSlot).toBe(2);
  pickup('fn_control','grenade');
  expect(equippedGear(w)).toBe('pistol');
  expect(gearSlots(w)).toEqual([null,'pistol',null,null]);
  assignGear(w,1,'pistol');
  pickup('fn_timber','axe');
  expect(gearSlots(w)).toEqual(['pistol','axe',null,null]);
  pickup('fn_lookout','mp5');
  assignGear(w,4,'grenade');
  pickup('fn_siding','crowbar');
  expect(gearSlots(w)).toEqual(['pistol','axe','mp5','grenade']);
  expect(w.night.weapons).toContain('crowbar');
  expect(equippedGear(w)).toBe('grenade');
  assignGear(w,2,'crowbar');
  expect(w.night.weapons).toContain('axe');
  expect(gearSlots(w)).toEqual(['pistol','crowbar','mp5','grenade']);
});

it('swaps, clears and cycles in slot order including fists without touching inventory',()=>{
  const {w} = setup();
  w.night.weapons.push('mp5','axe','crowbar','pistol');
  w.inventory.addItem('grenade',2);
  for (const id of ['grenade',...w.night.weapons] as NightGear[]) {
    for (const slot of [1,2,3,4] as const) {
      expect(assignGear(w,slot,id)).toBe(true);
      expect(gearSlots(w).filter(item=>item===id)).toHaveLength(1);
      expect(w.player.weaponSlot).toBe(slot);
      expect(equippedGear(w)).toBe(id);
    }
  }
  assignGear(w,2,'axe');
  assignGear(w,2,'pistol');
  expect(gearSlots(w)[3]).toBe('axe');
  assignGear(w,1,null);
  assignGear(w,3,null);
  expect(gearSlots(w)).toEqual([null,'pistol',null,'axe']);
  cycleGear(w,-1);
  expect(equippedGear(w)).toBeNull();
  cycleGear(w,-1);
  expect(equippedGear(w)).toBe('axe');
  w.step(1/60,{...idle,weaponWheelDelta:1});
  expect(equippedGear(w)).toBeNull();
  w.step(1/60,{...idle,weaponWheelDelta:1});
  expect(equippedGear(w)).toBe('pistol');
  w.step(1/60,{...idle,weaponSlotJustPressed:3});
  expect(w.player.weaponSlot).toBe(3);
  expect(equippedGear(w)).toBeNull();
  assignGear(w,1,'grenade');
  assignGear(w,4,null);
  expect(equippedGear(w)).toBe('grenade');
  assignGear(w,1,null);
  expect(equippedGear(w)).toBeNull();
  expect(w.inventory.getCount('grenade')).toBe(2);
  expect(w.saveManual()).toBe(true);
  w.startNew();
  expect(w.continueGame('manual')).toBe(true);
  expect(gearSlots(w)).toEqual([null,'pistol',null,null]);
  expect(equippedGear(w)).toBeNull();
});

it('migrates only absent bindings, filters invalid and duplicate values, keeps old inventory and original slot bytes',()=>{
  const {w,storage} = setup();
  w.night.weapons.push('mp5','axe','pistol');
  w.inventory.addItem('grenade',2);
  expect(w.saveManual()).toBe(true);
  const raw = JSON.parse(storage.getItem(key)!);
  delete raw.night.gearSlots;
  raw.night.weapons.push('axe','grenade','invalid');
  Object.assign(raw.player,{weaponSlot:3,unarmed:false,hands:{main:'mp5',off:'axe'}});
  const original = JSON.stringify(raw);
  storage.setItem(key,original);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.night.weapons).toEqual(['mp5','axe','pistol']);
  expect(gearSlots(w)).toEqual(['axe','pistol','mp5',null]);
  expect(equippedGear(w)).toBe('mp5');
  expect(w.inventory.getCount('grenade')).toBe(2);
  expect(storage.getItem(key)).toBe(original);
  raw.night.gearSlots = ['pistol','fake','pistol','crowbar','axe'];
  storage.setItem(key,JSON.stringify(raw));
  expect(w.continueGame('manual')).toBe(true);
  expect(gearSlots(w)).toEqual(['pistol',null,null,null]);
  expect(equippedGear(w)).toBeNull();
  raw.night.gearSlots = ['grenade',null,'axe',null];
  raw.inventory.slots.fill(null);
  raw.player.weaponSlot = 19;
  storage.setItem(key,JSON.stringify(raw));
  expect(w.continueGame('manual')).toBe(true);
  expect(gearSlots(w)).toEqual([null,null,'axe',null]);
  expect(w.player.weaponSlot).toBe(1);
  expect(equippedGear(w)).toBeNull();
});

it('cancels reload and grenade aim on same-slot replacement but preserves gun-to-gun aim',()=>{
  const {w} = setup();
  w.night.weapons.push('mp5','pistol');
  w.inventory.addItem('ammo_45',8);
  w.inventory.addItem('grenade',2);
  assignGear(w,1,'pistol');
  w.enterAim();
  assignGear(w,1,'mp5');
  expect(w.player.aiming).toBe(true);
  assignGear(w,1,'pistol');
  expect(w.startReload()).toBe(true);
  assignGear(w,1,'grenade');
  expect(w.player.aiming || w.player.reloading).toBe(false);
  expect(equippedId(w)).toBeNull();
  expect(w.isUnarmed()).toBe(false);
  w.enterAim();
  assignGear(w,1,'mp5');
  expect(w.player.aiming).toBe(false);
});

it('persists selected grenades and keeps the last throw pose while clearing the slot exactly once',()=>{
  const {w} = setup();
  w.inventory.addItem('grenade',1);
  expect(w.throwGrenade()).toBe(false);
  assignGear(w,3,'grenade');
  expect(w.saveManual()).toBe(true);
  w.startNew();
  expect(w.continueGame('manual')).toBe(true);
  expect(equippedGear(w)).toBe('grenade');
  w.step(1/60,{...idle,rightClickJustPressed:true});
  expect(w.player.aiming).toBe(true);
  w.step(1/60,{...idle,leftClickJustPressed:true,aimScreen:{x:900,y:400}});
  expect(w.projectiles).toHaveLength(1);
  expect(w.player.actionPose?.kind).toBe('throw');
  expect(w.player.attackCooldown).toBeGreaterThan(0);
  expect(w.player.attackCooldown).toBe(w.player.actionPose?.duration);
  expect(w.player.aiming).toBe(false);
  expect(w.player.unarmed).toBe(true);
  expect(w.night.gearSlots).toEqual([null,null,null,null]);
  expect(w.throwGrenade()).toBe(false);
  w.inventory.addItem('grenade',1);
  expect(gearSlots(w)).not.toContain('grenade');
});
