import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { FirstNightWorld } from '../src/firstNight/world';
import { assignHand, equipWeapon } from '../src/firstNight/combat';
import { SNOW_ID, TUTORIAL_ID } from '../src/firstNight/contracts';

const idle = new InputManager().sampleAndReset();
function session() {
  const storage = new MemoryStorage();
  const world = new FirstNightWorld(storage);
  world.startNew(1217);
  function advance(seconds:number) {
    for (let i=0; i<Math.round(20*seconds); i++) world.step(0.05,idle);
  }
  function use(zoneId:string, id:string) {
    const object = world.zones[zoneId].objects.find(o=>o.id === id)!;
    world.enterZoneImmediate(zoneId,object.x,object.z,object.alt);
    expect(world.tryInteract()).toBe(true);
  }
  function gear() {
    use(TUTORIAL_ID,'fn_food');
    use(TUTORIAL_ID,'fn_meds');
    use('fn_range','fn_pistol');
    use('fn_control','fn_ordnance');
    use('fn_crossing','fn_coat');
  }
  function fall() {
    world.enterZoneImmediate(TUTORIAL_ID,1020,560);
    advance(.05);
    expect(world.falling).toBe(true);
    expect(world.player.dead).toBe(false);
    advance(.5);
    expect(world.player.dead).toBe(true);
  }
  return { storage, world, advance, use, gear, fall };
}
const room = SNOW_ID+'_room';

it('blocks inventory actions while dead, keeps consumables and resets the full night on death', () => {
  const {world:w, advance, gear, use, fall} = session();
  gear();
  use(room,room+'_home');
  advance(170);
  expect(w.remaining).toBeCloseTo(10);
  fall();
  const counts = w.inventory.serialize();
  const hands = structuredClone(w.player.hands);
  expect(w.useQuickHeal()).toBe(false);
  expect(w.activateInventorySlot(w.inventory.slots.findIndex(i=>i?.id==='medicine'))).toBe(false);
  expect(w.throwGrenade()).toBe(false);
  expect(w.startReload()).toBe(false);
  expect(w.tryInteract()).toBe(false);
  expect(w.eat()).toBe(false);
  expect(w.toggleOutfit()).toBe('coat');
  expect(w.player.hp).toBe(0);
  expect(w.inventory.serialize()).toEqual(counts);
  expect(w.night.food).toBe(2);
  expect(w.projectiles).toHaveLength(0);
  expect(assignHand(w,'main',null)).toBe(false);
  expect(equipWeapon(w,null)).toBe(false);
  expect(w.player.hands).toEqual(hands);
  advance(12);
  expect(w.currentZoneId).toBe(room);
  expect(w.player.hp).toBe(w.player.maxHp);
  expect(w.night.completed).toBe(false);
  expect(w.remaining).toBeGreaterThan(165);
  expect(w.night.flags.fn_food).toBe(true);
});

it('saves home, hand assignments, clothing and survival progress separately from legacy slots', () => {
  const {storage, world:w, gear, use, advance} = session();
  storage.setItem('frostleaf_v2_save_slot_18','untouched');
  gear();
  assignHand(w,'off','pistol');
  equipWeapon(w,null);
  w.toggleOutfit();
  use(room,room+'_home');
  advance(31);
  expect(w.saveManual()).toBe(true);
  const saved = structuredClone(w.night);
  w.startNew(8429,2);
  expect(w.night.seed).toBe(8429);
  expect(w.night.home).toBeNull();
  expect(w.inventory.slots.every(s=>!s)).toBe(true);
  expect(w.continueGame()).toBe(true);
  expect(w.night).toEqual(saved);
  expect(w.player.hands?.off).toBe('pistol');
  expect(w.player.unarmed).toBe(true);
  expect(w.saveInfo('auto')?.seed).toBe(1217);
  expect(w.saveInfo('manual')?.seed).toBe(1217);
  expect(storage.getItem('frostleaf_v2_save_slot_18')).toBe('untouched');
  storage.setItem('frostleaf.first-night.v1.manual','{');
  expect(w.continueGame('manual')).toBe(false);
  expect(w.continueGame()).toBe(true);
  expect(w.currentZoneId).toBe(room);
});

it('resets pending transitions, thrown projectiles, death countdown and timer on restart', () => {
  const {world:w, gear, advance, fall} = session();
  gear();
  advance(28);
  expect(w.throwGrenade()).toBe(true);
  w.beginTransition('fn_watch',400);
  w.startNew(8430);
  advance(3);
  expect(w.currentZoneId).toBe(TUTORIAL_ID);
  expect(w.projectiles).toHaveLength(0);
  expect(w.saveInfo('auto')).toBeNull();
  fall();
  w.startNew(1217);
  advance(4);
  expect(w.player.x).toBe(145);
  expect(w.night.deaths).toBe(0);
  expect(w.player.dead).toBe(false);
  expect(w.night.weapons).toEqual([]);
  expect(w.player.hands).toEqual({main:null,off:null});
});

it('starts time only after an explicit home claim, cancels rest on movement, and saves dawn once', () => {
  const {world:w, gear, use, advance} = session();
  gear();
  w.enterZoneImmediate(room,w.zones[room].width/2,w.zones[room].floorY);
  advance(185);
  expect(w.remaining).toBe(180);
  use(room,room+'_home');
  advance(2);
  expect(w.remaining).toBeCloseTo(178);
  expect(w.tryInteract()).toBe(true);
  advance(1);
  expect(w.remaining).toBeCloseTo(168);
  w.step(.05,{...idle, moveX:1});
  expect(w.resting).toBe(false);
  advance(169);
  expect(w.getClockString()).toBe('06:00');
  expect(w.night.stage).toBe('complete');
  expect(w.getActiveInteractPrompt()).toBeNull();
  expect(w.continueGame('auto')).toBe(true);
  expect(w.night.completed).toBe(true);
  expect(w.dayCount).toBe(2);
});
