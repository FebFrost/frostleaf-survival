import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { FirstNightWorld } from '../src/firstNight/world';
import { assignGear, assignHand, equipWeapon } from '../src/firstNight/combat';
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

it('blocks inventory actions while dead and preserves consumables and time on death', () => {
  const {world:w, advance, gear, use, fall} = session();
  gear();
  use(room,room+'_home');
  advance(170);
  expect(w.remaining).toBeCloseTo(883);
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
  expect(w.remaining).toBeLessThan(883);
  expect(w.remaining).toBeGreaterThan(881.6);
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
  expect(assignGear(w,4,'grenade')).toBe(true);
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

it('keeps fractional time across home claim, commits only at blackout and continues after dawn', () => {
  const {world:w, gear, use, advance, storage} = session();
  expect(w.getClockString()).toBe('15:00');
  gear();
  w.enterZoneImmediate(SNOW_ID,545,560);
  advance(10);
  expect(w.getClockString()).toBe('15:02');
  w.enterZoneImmediate(room,w.zones[room].width/2,w.zones[room].floorY);
  advance(185);
  expect(w.remaining).toBeCloseTo(879.5);
  use(room,room+'_home');
  advance(2);
  expect(w.remaining).toBeCloseTo(879.3);
  const before = structuredClone(w.night);
  const auto = () => storage.getItem('frostleaf.first-night.v1.auto');
  const priorSave = auto();
  const bed = room+'_bed';
  expect(before.flags[bed]).toBeFalsy();
  expect(before.flags.fn_rested).toBeFalsy();
  expect(w.tryInteract()).toBe(false);
  expect(w.sleeping).toBe(false);
  use(room,bed);
  const fading = {...before, flags:{...before.flags,[bed]:true}};
  expect(w.sleepPhase).toBe('fade_out');
  expect(w.night).toStrictEqual(fading);
  expect(auto()).toBe(priorSave);
  expect(w.tryInteract()).toBe(false);
  expect(w.saveManual()).toBe(false);
  advance(.3);
  expect(w.sleepAlpha).toBeCloseTo(.5);
  w.step(.05,{...idle, moveX:1});
  advance(.2);
  expect(w.sleepPhase).toBe('fade_out');
  expect(w.night).toStrictEqual(fading);
  expect(w.night.flags.fn_rested).toBeFalsy();
  expect(w.night.clockMinutes).toBe(before.clockMinutes);
  expect(auto()).toBe(priorSave);
  advance(.05);
  expect(w.sleepPhase).toBe('black');
  expect(w.sleepAlpha).toBe(1);
  expect(w.night.flags.fn_rested).toBe(true);
  expect(w.night.completed).toBe(true);
  expect(w.night.clockMinutes).toBe(1440);
  expect(w.night.stage).toBe('complete');
  const black = auto();
  expect(black).not.toBe(priorSave);
  expect(JSON.parse(black!).night).toMatchObject({
    clockMinutes:1440, completed:true, stage:'complete', flags:{[bed]:true, fn_rested:true},
  });
  advance(.5);
  expect(w.sleepAlpha).toBeCloseTo(.5);
  advance(.3);
  expect(w.resting).toBe(false);
  expect(w.night.survival).toEqual(before.survival);
  expect(w.getClockString()).toBe('06:00');
  expect(w.night.stage).toBe('complete');
  expect(w.getActiveInteractPrompt()?.sublabel).toContain('休息至清晨');
  advance(20);
  expect(w.getClockString()).toBe('06:02');
  expect(auto()).toBe(black);
  expect(w.continueGame('auto')).toBe(true);
  expect(w.sleepAlpha).toBe(0);
  expect(w.night.clockMinutes).toBe(1440);
  expect(w.night.completed).toBe(true);
  expect(w.dayCount).toBe(2);
  w.drainEvents();
  expect(w.tryInteract()).toBe(true);
  advance(1.4);
  expect(w.dayCount).toBe(3);
  expect(w.drainEvents().some(e=>e.payload?.name==='level_up')).toBe(false);
  expect(w.continueGame('auto')).toBe(true);
  expect(w.night.clockMinutes).toBe(2880);
});

it('resets sleep on reload or restart and completes once on a natural dawn or a late first claim', () => {
  const {world:w, gear, use, advance} = session();
  gear();
  w.night.clockMinutes = 1439.95;
  use(room,room+'_home');
  w.saveManual();
  use(room,room+'_bed');
  advance(.3);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.sleeping).toBe(false);
  expect(w.night.clockMinutes).toBe(1439.95);
  advance(1);
  expect(w.night.completed).toBe(true);
  expect(w.getClockString()).toBe('06:00');
  expect(w.night.flags.fn_rested).toBe(false);
  w.continueGame('manual');
  use(room,room+'_bed');
  advance(.65);
  w.startNew(1217);
  expect(w.sleepAlpha).toBe(0);
  gear();
  w.night.clockMinutes = 1445;
  advance(.1);
  expect(w.night.completed).toBe(false);
  use(room,room+'_home');
  expect(w.night.completed).toBe(true);
  expect(w.getClockString()).toBe('06:05');
});

it('guides timber pickups until the yard is clear without overriding cold, home or completion', () => {
  const {world:w, use} = session();
  w.enterZoneImmediate('fn_woods',640,560);
  expect(w.hint).toContain('进入木屋');
  const yard = w.zones.fn_timber;
  w.enterZoneImmediate(yard.id,500,560);
  expect(w.hint).toBe('拾取地上的木材 · 高台上有手斧 (0/13)');
  w.night.survival.temperature = 33;
  expect(w.hint).toContain('极寒');
  w.night.survival.temperature = 37;
  use(yard.id,yard.objects.find(o=>o.items?.some(i=>i.id==='axe'))!.id);
  const wood = yard.objects.filter(o=>o.items?.some(i=>i.id==='wood'));
  for (const o of wood) {
    expect(w.hint).toBe('拾取地上的木材 (0/13)');
    use(yard.id,o.id);
  }
  expect(w.hint).toBe('[M] 寻找空屋 (0/13)');
  w.night.home = {zoneId:room,x:306,z:527};
  expect(w.hint).toContain('返回守林人木屋，在床上休息至清晨');
  w.night.completed = true;
  expect(w.hint).toContain('已度过第一夜');
});

it('tracks wood, pickups and each hearth independently through slot changes', () => {
  const {world:w, use, advance} = session();
  const fire = room+'_hearth';
  const h = w.zones[room].objects.find(o=>o.id===fire)!;
  w.enterZoneImmediate(room,h.x,h.z);
  expect(w.hint).toContain('木材');
  expect(w.nearFire).toBe(false);
  expect(w.tryInteract()).toBe(false);
  const wood = w.zones.fn_woods.objects.filter(o=>o.items?.some(i=>i.id==='wood'));
  use('fn_woods',wood[0].id);
  expect(w.tryInteract()).toBe(false);
  expect(w.night.unreadItems).toContain('wood');
  expect(w.night.wood).toBe(1);
  expect(w.saveManual()).toBe(true);
  use(room,fire);
  expect(w.nearFire).toBe(true);
  expect(w.hint).toContain('回暖');
  expect(w.night.wood).toBe(0);
  expect(w.night.unreadItems).not.toContain('wood');
  advance(.1);
  expect(w.saveManual('manual2')).toBe(true);
  expect(w.tryInteract()).toBe(true);
  expect(w.nearFire).toBe(false);
  expect(w.tryInteract()).toBe(false);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.tryInteract()).toBe(false);
  expect(w.night.wood).toBe(1);
  expect(w.continueGame('manual2')).toBe(true);
  expect(w.nearFire).toBe(true);
  expect(w.night.wood).toBe(0);
  expect(w.night.unreadItems).not.toContain('wood');
  use('fn_woods',wood[1].id);
  expect(w.night.unreadItems).toContain('wood');
  use('fn_woods',wood[2].id);
  use('fn_woods_room','fn_woods_room_hearth');
  expect(w.night.wood).toBe(1);
  expect(w.night.unreadItems).toContain('wood');
  expect(w.tryInteract()).toBe(true);
  expect(w.nearFire).toBe(false);
  expect(w.night.flags[fire]).toBe(true);
});
