import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { NIGHT_MANUAL_SLOTS, NIGHT_SLOTS, SNOW_ID, TUTORIAL_ID } from '../src/firstNight/contracts';
import { FirstNightWorld } from '../src/firstNight/world';
import { migrateRooms } from '../src/firstNight/roomTransition';

const idle = new InputManager().sampleAndReset();
const key = (slot:string) => 'frostleaf.first-night.v1.'+slot;
const house = 'fn_village_house';
const cabin = SNOW_ID+'_room';
const watch = 'fn_watch';
function setup(storage = new MemoryStorage()) {
  const w = new FirstNightWorld(storage);
  w.startNew(1217);
  function step(count=1) {
    for (let i=0;i<count;i++) w.step(1/60,idle);
  }
  function slot(id='manual') { return JSON.parse(storage.getItem(key(id))!); }
  return {w,storage,step,slot};
}

it('keeps old hunter homes invited through a move but does not invite an old guest', () => {
  const {w,storage,slot,step} = setup();
  w.startNew(8429); // The camp at this seed had a bed terminal in v1.
  const camp = 'fn_camp_room';
  w.enterZoneImmediate(camp,306,527);
  w.night.stage = 'home';
  expect(w.saveManual()).toBe(true);
  const old = slot();
  delete old.night.clockMinutes;
  delete old.night.wood;
  storage.setItem(key('manual'),JSON.stringify(old));
  expect(w.continueGame('manual')).toBe(true);
  expect(w.tryInteract()).toBe(false);
  w.enterZoneImmediate(camp,440,500);
  expect(w.tryInteract()).toBe(true);
  step(45);
  expect(w.currentZoneId).toBe('fn_camp');
  const door = w.getZone().exits.find(e=>e.targetZone===camp)!;
  w.enterZoneImmediate('fn_camp',door.x,door.z);
  expect(w.hint).not.toContain('进入木屋');
  expect(w.getActiveInteractPrompt()?.sublabel).toBe('有人居住');
  expect(w.tryInteract()).toBe(false);

  old.night.home = {zoneId:camp,x:306,z:527};
  old.night.stage = 'complete';
  old.night.completed = true;
  storage.setItem(key('manual'),JSON.stringify(old));
  expect(w.continueGame('manual')).toBe(true);
  expect(w.night.clockMinutes).toBe(1440);
  expect(w.night.flags.hunter_invited).toBe(true);
  expect(w.getActiveInteractPrompt()?.id).toBe(camp+'_home');
  const bed = w.zones[cabin].objects.find(o=>o.kind==='home')!;
  w.enterZoneImmediate(cabin,bed.x,bed.z);
  expect(w.tryInteract()).toBe(true);
  expect(w.saveManual('manual2')).toBe(true);
  expect(w.continueGame('manual2')).toBe(true);
  w.enterZoneImmediate('fn_camp',door.x,door.z);
  expect(w.tryInteract()).toBe(true);
  step(45);
  expect(w.currentZoneId).toBe(camp);
});

it.each([[905,490],[658,615],[1242,640],[658,590]])('migrates the old control-room player and checkpoint at %i,%i without losing the switch or supplies', (x,z) => {
  const {w,storage,slot,step} = setup();
  const room = w.zones.fn_control;
  const supply = room.objects.find(o=>o.id==='fn_ordnance')!;
  const power = room.objects.find(o=>o.id==='fn_power')!;
  for (const o of [supply,power]) {
    w.enterZoneImmediate(room.id,o.x,o.z);
    expect(w.tryInteract()).toBe(true);
  }
  expect(w.saveManual()).toBe(true);
  const old = slot();
  old.anchor = {zoneId:room.id,x,z};
  Object.assign(old.player,{x,z,alt:z===615 ? 40 : 0});
  const original = JSON.stringify(old);
  storage.setItem(key('manual'),original);
  w.startNew(42);
  expect(w.continueGame()).toBe(true);
  expect(w.currentZoneId).toBe(room.id);
  expect(w.player).toMatchObject({x,z:room.floorY,alt:0,onGround:true});
  expect(w.night.flags).toMatchObject({fn_ordnance:true,fn_power:true});
  expect(w.inventory.serialize()).toEqual(old.inventory);
  expect(w.saveManual('manual2')).toBe(true);
  expect(slot('manual2').anchor).toMatchObject({zoneId:room.id,x,z:room.floorY,alt:0});
  expect(storage.getItem(key('manual'))).toBe(original);
  Object.assign(w.player,{dead:true,hp:0,respawnTimer:.01});
  step(2);
  expect(w.currentZoneId).toBe(room.id);
  expect(w.player).toMatchObject({dead:false,x,z:room.floorY});
  for(let i=0;i<24;i++) w.step(1/60,{...idle,moveX:-1});
  expect(w.player.x).toBeLessThan(x-20);
  const door = room.exits[0];
  w.enterZoneImmediate(room.id,door.x,door.z);
  expect(w.tryInteract()).toBe(true);
  step(40);
  expect(w.currentZoneId).toBe(door.targetZone);
});

it('preserves a valid control-room position and the locked door in a fresh slot', () => {
  const {w} = setup();
  const room = w.zones.fn_control;
  const door = room.exits[0];
  w.enterZoneImmediate(room.id,door.x,door.z);
  expect(w.saveManual()).toBe(true);
  expect(w.continueGame()).toBe(true);
  expect(w.player).toMatchObject({x:door.x,z:door.z});
  expect(w.tryInteract()).toBe(false);
  expect(w.transitionState).toBe('none');
});

it.each([[900,560],[1192,490]])('recovers the old watch checkpoint and player at x=%i z=%i via the one-way entrance', (x,z) => {
  const {w,storage,slot,step} = setup();
  w.night.stage='home';
  w.night.flags.fn_warmed = w.night.flags.fn_save = true;
  w.enterZoneImmediate(watch,440,560);
  expect(w.saveManual()).toBe(true);
  const old = slot();
  old.anchor = {zoneId:watch,x:900,z:560};
  Object.assign(old.player,{x,z});
  if (x===900) for (const id of Object.keys(old.runtime)) {
    if (id.endsWith('_loft')) delete old.runtime[id];
  }
  const original = JSON.stringify(old);
  storage.setItem(key('manual'),original);
  w.startNew(123);
  expect(w.continueGame()).toBe(true);
  expect(w.currentZoneId).toBe(watch);
  expect(w.player).toMatchObject({x:440,z:560,alt:0,onGround:true});
  expect(w.night.flags).toMatchObject({fn_warmed:true,fn_save:true});
  expect(w.getActiveInteractPrompt()).toBeNull();
  expect(w.saveManual('manual2')).toBe(true);
  expect(slot('manual2').anchor).toMatchObject({zoneId:watch,x:440,z:560});
  expect(storage.getItem(key('manual'))).toBe(original);
  // Exercise the actual countdown rather than just inspecting the serialized anchor.
  Object.assign(w.player,{dead:true,hp:0,respawnTimer:0.01,x:610});
  step(2);
  expect(w.currentZoneId).toBe(watch);
  expect(w.player).toMatchObject({dead:false,x:440,z:560,alt:0});
  const door = w.getZone().exits[0];
  w.enterZoneImmediate(watch,door.x,door.z);
  expect(w.tryInteract()).toBe(true);
  step(45);
  expect(w.currentZoneId).toBe(SNOW_ID);
  expect(slot('auto').anchor.zoneId).toBe(SNOW_ID);
});

it('preserves new watch saves before warming up and falls back safely if no arrival route exists', () => {
  const {w,slot} = setup();
  w.enterZoneImmediate(watch,610,573);
  expect(w.saveManual('manual3')).toBe(true);
  expect(w.continueGame('manual3')).toBe(true);
  expect(w.player).toMatchObject({x:610,z:573,alt:0});
  expect(w.night.flags.fn_warmed).toBeFalsy();
  const door = w.getZone().exits[0];
  w.enterZoneImmediate(watch,door.x,door.z);
  expect(w.tryInteract()).toBe(false);
  const old = slot('manual3');
  old.player.x=1192;
  const zones = {...w.zones};
  delete zones.fn_crossing;
  migrateRooms(old,zones);
  expect(old.player).toMatchObject({x:440,z:550,alt:0,onGround:true});
});

it('isolates all eighteen manual slots from automatic transitions and skips corrupt newer slots', () => {
  const {w,step,storage,slot} = setup();
  for (const [i,s] of NIGHT_MANUAL_SLOTS.entries()) {
    w.startNew(100+i);
    expect(w.saveManual(s)).toBe(true);
  }
  const originals = NIGHT_MANUAL_SLOTS.map(s=>storage.getItem(key(s)));
  w.startNew(203);
  w.beginTransition('fn_range',300,560);
  expect(w.saveManual()).toBe(false);
  step(16);
  expect(w.transitionState).toBe('fade_in');
  expect(w.saveManual('manual2')).toBe(false);
  step(24);
  expect(NIGHT_MANUAL_SLOTS.map(s=>storage.getItem(key(s)))).toEqual(originals);
  expect(NIGHT_SLOTS.map(s=>w.saveInfo(s)?.seed)).toEqual([...Array.from({length:18},(_,i)=>100+i),203]);
  expect(w.continueGame()).toBe(true);
  expect(w.night.seed).toBe(203);
  storage.setItem(key('auto'),'{');
  const bad = slot('manual18');
  bad.runtime[bad.zoneId].drops = null;
  storage.setItem(key('manual18'),JSON.stringify(bad));
  expect(w.continueGame('manual18')).toBe(false);
  expect(w.night.seed).toBe(203);
  expect(w.continueGame()).toBe(true);
  expect(w.night.seed).toBe(116);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.night.seed).toBe(100);
  expect(w.saveManual('manual2')).toBe(true);
  expect(slot('manual2').ms).toBeGreaterThan(slot().ms);
  expect(w.continueGame()).toBe(true);
  expect(w.night.seed).toBe(100);
});

it('returns false on a failed write without changing the prior slot or the active journey', () => {
  class Full extends MemoryStorage {
    fail = false;
    override setItem(k:string,v:string) {
      if (this.fail) throw new Error('quota');
      super.setItem(k,v);
    }
  }
  const storage = new Full();
  const {w} = setup(storage);
  expect(w.saveManual()).toBe(true);
  const before = storage.getItem(key('manual'));
  storage.fail = true;
  w.startNew(1218);
  expect(w.saveManual()).toBe(false);
  expect(w.saveManual('manual3')).toBe(false);
  expect(w.night.seed).toBe(1218);
  expect(storage.getItem(key('manual'))).toBe(before);
  expect(w.continueGame()).toBe(true);
  expect(w.night.seed).toBe(1217);
});

it('resumes a normal jump, a snowy combat area and the walkable screen edge', () => {
  const {w,step} = setup();
  w.enterZoneImmediate('fn_convoy',320,560);
  expect(w.getRuntime().monsters.length).toBeGreaterThan(0);
  w.step(1/60,{...idle,jumpJustPressed:true});
  step(8);
  const {alt,vAlt} = w.player;
  expect(alt).toBeGreaterThan(0);
  expect(w.saveManual('manual2')).toBe(true);
  w.startNew(1);
  expect(w.continueGame('manual2')).toBe(true);
  expect(w.player).toMatchObject({alt,vAlt,onGround:false});
  step(60);
  expect(w.player).toMatchObject({alt:0,onGround:true});
  w.enterZoneImmediate(cabin,40,560);
  for(let i=0;i<30;i++) w.step(1/60,{...idle,moveX:-1});
  const x=w.player.x;
  expect(w.saveManual()).toBe(true);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.player.x).toBe(x);
});

it('resumes a jump beside the bridge without drifting into a pit or replacing a slot over the void', () => {
  const {w,step,storage} = setup();
  const pit = w.getZone().pits![0];
  w.enterZoneImmediate(TUTORIAL_ID,pit.x-16,560);
  w.player.vx = 255;
  const run = {...idle,sprintHeld:true,moveX:1};
  w.step(1/60,{...run,jumpJustPressed:true});
  expect(w.player.onGround).toBe(false);
  expect(w.saveManual()).toBe(true);
  const prev = storage.getItem(key('manual'));
  for (let i=0;i<6;i++) w.step(1/60,run);
  expect(w.player.x).toBeGreaterThan(pit.x);
  expect(w.saveManual()).toBe(false);
  expect(storage.getItem(key('manual'))).toBe(prev);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.player.onGround).toBe(false);
  step(70);
  expect(w.player).toMatchObject({alt:0,onGround:true,dead:false});
  expect(w.player.x).toBeLessThan(pit.x);
  expect(w.night.deaths).toBe(0);
});

it('keeps local room hints distinct from the workshop even at the same outdoor site', () => {
  const {w} = setup();
  w.night.stage='home';
  for (const [id,hint] of [['fn_siding_room','设家'],[cabin,'设家'],[house,'断梯'],['fn_clinic_room','急救药箱']]) {
    w.enterZoneImmediate(id,440,560);
    expect(w.hint).toContain(hint);
  }
  for (const room of [cabin,house]) {
    const loft = w.zones[room+'_loft'];
    const loot = loft.objects.find(o=>o.kind==='loot')!;
    w.enterZoneImmediate(loft.id,loot.x,loot.z);
    expect(w.hint).toContain(loot.label);
    expect(w.tryInteract()).toBe(true);
    expect(w.hint).toContain('下楼');
  }
  w.enterZoneImmediate('fn_works',300,550);
  expect(w.hint).toBe('');
});

it('requires support on the top broken step even when a midair save is at precisely the right height', () => {
  const {w,step} = setup();
  const zone = w.zones[house];
  const up = zone.exits.find(e=>e.kind==='stairs_up')!;
  expect(up.alt).toBe(148);
  w.enterZoneImmediate(house,up.x,up.z,74);
  expect(w.tryInteract()).toBe(false);
  w.enterZoneImmediate(house,up.x,up.z,up.alt);
  w.player.onGround = false;
  w.player.vAlt = -10;
  expect(w.saveManual()).toBe(true);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.tryInteract()).toBe(false);
  step();
  expect(w.player.onGround).toBe(true);
  expect(w.saveManual('manual2')).toBe(true);
  expect(w.continueGame('manual2')).toBe(true);
  expect(w.tryInteract()).toBe(true);
  step(42);
  expect(w.currentZoneId).toBe(up.targetZone);
  expect(w.continueGame('auto')).toBe(true);
  expect(w.currentZoneId).toBe(up.targetZone);
  const down = w.getZone().exits[0];
  w.enterZoneImmediate(up.targetZone,down.x,down.z);
  expect(w.saveManual('manual3')).toBe(true);
  expect(w.continueGame('manual3')).toBe(true);
  expect(w.tryInteract()).toBe(true);
  step(42);
  expect(w.currentZoneId).toBe(house);
  expect(w.player).toMatchObject({alt:up.alt,onGround:true});
  expect(w.getActiveInteractPrompt()).toBeNull();
});

it.each([cabin,'fn_camp_room','fn_clinic_room',house])('relocates old v1 %s saves while preserving rewards, home and elapsed time', id => {
  const {w,step,slot,storage} = setup();
  w.enterZoneImmediate(id,440,560);
  expect(w.saveManual()).toBe(true);
  const old = slot();
  for (const name of Object.keys(old.runtime)) if (name.endsWith('_loft')) delete old.runtime[name];
  old.anchor = {zoneId:cabin,x:660,z:585};
  old.night.home = {zoneId:cabin,x:355,z:585};
  old.night.flags.fn_save = old.night.flags[house+'_cache_1230'] = true;
  old.night.stage = 'survive';
  old.night.elapsed = 59;
  delete old.night.clockMinutes;
  delete old.night.wood;
  old.night.food = 4;
  Object.assign(old.player,{x:1230,z:556,alt:152});
  const raw = JSON.stringify(old);
  storage.setItem(key('manual'),raw);
  expect(w.continueGame('manual')).toBe(true);
  const enter = w.zones[w.getZone().siteId!].exits.find(e=>e.targetZone===id)!;
  const bed = w.zones[cabin].objects.find(o=>o.kind==='home')!;
  expect(w.player).toMatchObject({x:enter.targetX,z:enter.targetZ,alt:0,onGround:true});
  expect(w.currentZoneId).toBe(id);
  expect(w.getActiveInteractPrompt()).toBeNull();
  expect(w.night).toMatchObject({stage:'survive',elapsed:59,food:4,home:{zoneId:cabin,x:bed.x,z:bed.z}});
  expect(w.night.clockMinutes).toBeCloseTo(956);
  expect(w.night.wood).toBe(0);
  expect(storage.getItem(key('manual'))).toBe(raw);
  const loft = w.zones[house+'_loft'], bag = loft.objects.find(o=>o.kind==='loot')!;
  w.enterZoneImmediate(loft.id,bag.x,bag.z);
  expect(w.tryInteract()).toBe(false);
  const pit = w.zones.fn_ice.pits![0];
  w.enterZoneImmediate('fn_ice',pit.x+20,pit.zMin+10);
  step(135);
  expect(w.currentZoneId).toBe(cabin);
  expect(w.player).toMatchObject({x:bed.x,z:bed.z,alt:0,dead:false});
});
