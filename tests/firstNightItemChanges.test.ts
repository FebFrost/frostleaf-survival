import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { GameWorld } from '../src/core/world';
import { InputManager } from '../src/engine/input';
import { FirstNightWorld } from '../src/firstNight/world';
import { assignGear, equippedGear, equipWeapon, gearSlots } from '../src/firstNight/combat';
import { nightBag } from '../src/firstNight/nightBag';

const idle = new InputManager().sampleAndReset();
function setup() {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(1217);
  w.enterZoneImmediate('fn_snow_start',545,566);
  w.drainEvents();
  return w;
}
function changes(w:GameWorld) {
  return w.drainEvents().filter(e=>e.type==='toast' && e.payload?.itemChanges).map(e=>e.payload!.itemChanges);
}

it.each(['quick','slot'])('keeps fractional HP intact and trims healing feedback via %s', path=>{
  const w = setup();
  w.inventory.addItem('medicine',3);
  for (const [before,expected] of [[95.1,4.9],[99.9,0.1],[51.9,45]]) {
    w.player.hp = before;
    expect(path==='quick' ? w.useQuickHeal() : w.activateInventorySlot(0)).toBe(true);
    expect(w.player.hp).toBe(Math.min(w.player.maxHp,before+45));
    const events = w.drainEvents();
    expect(events.find(e=>e.type==='damage_number')?.payload?.value).toBe(expected);
    if (path==='quick') expect(events.find(e=>e.type==='toast')?.payload?.text).toContain('恢复 '+expected+' HP');
  }
});

it.each(['quick','slot'])('reports only effective healing and one medicine debit via %s', path=>{
  const w = setup();
  const use = () => path==='quick' ? w.useQuickHeal() :
    w.activateInventorySlot(w.inventory.slots.findIndex(i=>i?.id==='medicine'));
  w.player.hp = 95;
  expect(use()).toBe(false);
  expect(w.drainEvents().some(e=>e.type==='damage_number' || e.payload?.itemChanges)).toBe(false);
  w.inventory.addItem('medicine',2);
  expect(use()).toBe(true);
  expect(w.player.hp).toBe(100);
  expect(w.inventory.getCount('medicine')).toBe(1);
  const events = w.drainEvents();
  expect(events.filter(e=>e.type==='damage_number')).toMatchObject([{payload:{value:5,heal:true}}]);
  const receipts = events.filter(e=>e.type==='toast');
  expect(receipts).toMatchObject([{payload:{itemChanges:[{id:'medicine',delta:-1}]}}]);
  if (path==='quick') expect(receipts[0].payload?.text).toContain('恢复 5 HP');
  expect(use()).toBe(false);
  expect(w.inventory.getCount('medicine')).toBe(1);
  expect(w.drainEvents().some(e=>e.type==='damage_number' || e.payload?.itemChanges)).toBe(false);
  w.player.hp = 20;
  expect(use()).toBe(true);
  expect(w.player.hp).toBe(65);
  expect(w.drainEvents().find(e=>e.type==='damage_number')?.payload?.value).toBe(45);
});

it('ignores gameplay quick-use actions, but reports each successful bag use once',()=>{
  const w = setup();
  w.night.food = 1;
  w.inventory.addItem('medicine',2);
  w.inventory.addItem('grenade',1);
  expect(w.useQuickHeal()).toBe(false);
  expect(changes(w)).toEqual([]);
  w.player.hp = 20;
  const input = {...idle,healJustPressed:true,grenadeJustPressed:true,moveX:1};
  w.step(1/60,input);
  expect(input.healJustPressed && input.grenadeJustPressed).toBe(true);
  expect(w.player.x).toBeGreaterThan(545);
  expect(w.player.hp).toBe(20);
  expect(w.projectiles).toHaveLength(0);
  expect(changes(w)).toEqual([]);
  expect(w.eat()).toBe(true);
  expect(w.eat()).toBe(false);
  expect(changes(w)).toEqual([[{id:'food',delta:-1}]]);
  expect(w.useQuickHeal()).toBe(true);
  expect(changes(w)).toEqual([[{id:'medicine',delta:-1}]]);
  expect(w.activateInventorySlot(w.inventory.slots.findIndex(s=>s?.id==='medicine'))).toBe(true);
  expect(w.inventory.getCount('medicine')).toBe(0);
  expect(changes(w)).toEqual([[{id:'medicine',delta:-1}]]);
  expect(w.throwGrenade()).toBe(false);
  expect(assignGear(w,4,'grenade')).toBe(true);
  expect(w.throwGrenade()).toBe(true);
  expect(w.throwGrenade()).toBe(false);
  expect(w.projectiles).toHaveLength(1);
  expect(w.inventory.getCount('grenade')).toBe(0);
  expect(changes(w)).toEqual([]);
});

it('reports bag consumables but uses equipped grenades silently',()=>{
  const w = setup();
  w.player.hp = 30;
  w.night.food = 1;
  w.inventory.addItem('medicine',1);
  w.inventory.addItem('grenade',1);
  for (const id of ['food','medicine']) {
    const item = nightBag(w).items.find(i=>i?.id===id)!;
    item.actions![0].run();
    expect(changes(w)).toEqual([[{id,delta:-1}]]);
  }
  const grenade = nightBag(w).items.find(i=>i?.id==='grenade')!;
  expect(grenade.actions?.length ?? 0).toBe(0);
  expect(grenade.equip!(1)).toBe(true);
  expect(w.projectiles).toHaveLength(0);
  expect(changes(w)).toEqual([]);
  expect(w.throwGrenade()).toBe(true);
  expect(w.inventory.getCount('grenade')).toBe(0);
  expect(changes(w)).toEqual([]);
});

it.each([false,true])('throws one grenade per click without a debit, aiming=%s', aiming=>{
  const w = setup();
  w.inventory.addItem('grenade',2);
  expect(assignGear(w,3,'grenade')).toBe(true);
  const aimScreen = {x:900,y:410};
  w.step(1/60,{...idle,aimScreen,rightClickJustPressed:aiming});
  expect(w.player.aiming).toBe(aiming);
  for (const remaining of [1,0]) {
    w.drainEvents();
    w.step(1/60,{...idle,aimScreen,leftClickJustPressed:true});
    expect(w.player.actionPose?.kind).toBe('throw');
    expect(w.throwGrenade()).toBe(false);
    expect(w.inventory.getCount('grenade')).toBe(remaining);
    expect(w.projectiles.filter(p=>p.kind==='grenade')).toHaveLength(2-remaining);
    expect(w.drainEvents().filter(e=>e.type==='toast')).toEqual([]);
    expect(equippedGear(w)).toBe(remaining?'grenade':null);
    expect(gearSlots(w)[2]).toBe(remaining?'grenade':null);
    expect(w.player.aiming).toBe(remaining>0 && aiming);
    if (remaining) for(let i=0;i<30;i++) w.step(1/60,{...idle,aimScreen});
  }
});

it('reports wood on collection and ignition only, never on chopping, extinguishing or failure',()=>{
  const w = setup();
  const pile = w.zones.fn_timber.objects.find(o=>o.kind==='chop_pile')!;
  w.enterZoneImmediate('fn_timber',pile.x-66,pile.z);
  w.night.weapons.push('axe');
  equipWeapon(w,'axe');
  for (let i=0;i<120;i++) w.step(1/60,{...idle,leftClickJustPressed:i%60===0});
  expect(changes(w)).toEqual([]);
  expect(w.night.flags[pile.id]).toBe(true);
  expect(w.night.wood).toBe(0);
  expect(pile.x-w.player.x).toBeCloseTo(66);
  for (let i=0;i<20;i++) w.step(1/60,{...idle,moveX:1});
  expect(w.night.wood).toBe(2);
  expect(changes(w)).toEqual([[{id:'wood',delta:2}]]);
  for (let i=0;i<60;i++) w.step(1/60,idle);
  expect(changes(w)).toEqual([]);
  expect(w.night.wood).toBe(2);
  const room = w.zones.fn_snow_start_room;
  const hearth = room.objects.find(o=>o.kind==='hearth')!;
  w.enterZoneImmediate(room.id,hearth.x,hearth.z);
  for (let i=0;i<2;i++) {
    expect(w.tryInteract()).toBe(true);
    expect(w.night.wood).toBe(1-i);
    expect(changes(w)).toEqual([[{id:'wood',delta:-1}]]);
    expect(w.tryInteract()).toBe(true);
    expect(changes(w)).toEqual([]);
  }
  expect(w.tryInteract()).toBe(false);
  expect(changes(w)).toEqual([]);
});

it('reports only the quantity that fit and never duplicates the old ground popup',()=>{
  const w = setup();
  w.inventory.addItem('material',100000);
  w.inventory.consumeItem('material',1);
  const {x,y,z,alt} = w.player;
  w.getRuntime().drops.push({uid:'drop',itemId:'material',count:3,x,y,z,alt,vAlt:0,bobPhase:0,age:0});
  w.step(1/60,idle);
  expect(w.getRuntime().drops[0].count).toBe(2);
  expect(w.drainEvents().filter(e=>e.type==='pickup' || e.type==='toast')).toMatchObject([
    {type:'toast',payload:{itemChanges:[{id:'material',delta:1}]}},
  ]);
  w.step(1/60,idle);
  expect(changes(w)).toEqual([]);
});

it('keeps ordinary shots and reserve-to-magazine transfers silent',()=>{
  const w = setup();
  w.night.weapons.push('pistol');
  equipWeapon(w,'pistol');
  w.player.mags.pistol = 1;
  w.inventory.addItem('ammo_45',5);
  w.step(1/60,{...idle,leftClickJustPressed:true,aimScreen:{x:900,y:400}});
  expect(w.player.mags.pistol).toBe(0);
  for (let i=0;i<180;i++) w.step(1/60,{...idle,reloadJustPressed:i===30});
  expect(w.player.mags.pistol).toBe(5);
  expect(w.inventory.getCount('ammo_45')).toBe(0);
  expect(changes(w)).toEqual([]);
});

it('keeps prototype recovery and throwing outside the night receipt stream',()=>{
  const w = new GameWorld(new MemoryStorage());
  w.player.hp = 20;
  w.inventory.addItem('medicine',1);
  w.inventory.addItem('grenade',1);
  expect(w.useQuickHeal()).toBe(true);
  const before = w.inventory.getCount('grenade');
  expect(w.throwGrenade()).toBe(true);
  expect(w.inventory.getCount('grenade')).toBe(before-1);
  expect(changes(w)).toEqual([]);
});
