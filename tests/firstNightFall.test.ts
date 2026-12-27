import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { assignHand, equipWeapon } from '../src/firstNight/combat';
import { SNOW_ID, TUTORIAL_ID } from '../src/firstNight/contracts';
import { FirstNightWorld, FALL_DEATH_DEPTH } from '../src/firstNight/world';

const idle = new InputManager().sampleAndReset();
const run = { ...idle, moveX: 1, sprintHeld: true };
const auto = 'frostleaf.first-night.v1.auto';
function setup() {
  const storage = new MemoryStorage();
  const w = new FirstNightWorld(storage);
  w.startNew(1217);
  function tick(count: number) {
    for (let i=0; i<count; i++) w.step(.05,idle);
  }
  return { w, storage, tick };
}

it.each([20,30,60,120])('falls under gravity once with a fixed camera at %i Hz', hz => {
  const { w } = setup();
  w.enterZoneImmediate(TUTORIAL_ID,990,560);
  for (let i=0; i<hz && !w.falling; i++) w.step(1/hz,run);
  expect(w.falling).toBe(true);
  const camera = [w.cameraX,w.cameraY];
  let frames = 1;
  while (w.falling && frames < hz) {
    expect(w.player).toMatchObject({dead:false, onGround:false, alt:-w.fallDepth});
    expect(w.player.y).toBeCloseTo(w.player.z+w.fallDepth);
    expect(w.fallDepth).toBeCloseTo(560*(frames/hz)**2);
    expect(w.deathReason).toBe('');
    w.step(1/hz,{...run,moveX:-1,jumpJustPressed:true,leftClickJustPressed:true});
    frames++;
  }
  expect(frames/hz).toBeGreaterThanOrEqual(.45);
  expect(frames/hz).toBeLessThanOrEqual(.60);
  expect(w.player.dead).toBe(true);
  expect(w.fallDepth).toBe(FALL_DEATH_DEPTH);
  expect(w.deathReason).toBe('断桥坠落');
  for (let i=0; i<hz; i++) w.step(1/hz,run);
  expect([w.cameraX,w.cameraY]).toEqual(camera);
  expect(w.fallPit).not.toBeNull();
  expect(w.night.deaths).toBe(1);
  expect(w.drainEvents().filter(e=>e.type==='sfx' && e.payload?.name==='player_death')).toHaveLength(1);
  for (let i=0; i<hz; i++) w.step(1/hz,idle);
  expect(w.player).toMatchObject({x:850,z:560,alt:0,dead:false});
  expect(w.fallPit).toBeNull();
  expect(w.deathReason).toBe('');
  for (let i=0; i<hz*2 && w.player.x<1180; i++) {
    w.step(1/hz,{...run,jumpJustPressed:w.player.x>945 && w.player.x<970 && w.player.onGround});
  }
  expect(w.player.x).toBeGreaterThanOrEqual(1180);
  expect(w.night.deaths).toBe(1);
});

it('carries descent into the pit and blocks actions, autosave and stale state after load/restart', () => {
  const { w, tick, storage } = setup();
  w.night.food = 2;
  w.night.hasCoat = true;
  w.inventory.addItem('medicine',2);
  w.inventory.addItem('grenade',2);
  w.player.hp = 45;
  tick(602);
  const save = storage.getItem(auto);
  expect(save).toBeTruthy();
  w.enterZoneImmediate(TUTORIAL_ID,1030,560,2);
  w.player.onGround = false;
  w.player.vAlt = -200;
  w.autoSaveTimer = 30;
  tick(1);
  expect(w.fallDepth).toBeCloseTo(48*.05+560*.05**2);
  const inventory = w.inventory.serialize();
  expect(w.eat()).toBe(false);
  expect(w.toggleOutfit()).toBe('base');
  expect(w.useQuickHeal()).toBe(false);
  expect(w.tryInteract()).toBe(false);
  expect(w.startReload()).toBe(false);
  expect(w.throwGrenade()).toBe(false);
  expect(w.inventory.serialize()).toEqual(inventory);
  expect(w.night.food).toBe(2);
  expect(assignHand(w,'off',null)).toBe(false);
  expect(equipWeapon(w,null)).toBe(false);
  w.enterAim();
  expect(w.player.aiming).toBe(false);
  tick(8);
  expect(w.falling).toBe(true);
  tick(1);
  expect(w.player.dead).toBe(true);
  expect(storage.getItem(auto)).toBe(save);
  expect(w.continueGame('auto')).toBe(true);
  expect(w.fallPit).toBeNull();
  expect(w.deathReason).toBe('');
  w.enterZoneImmediate(TUTORIAL_ID,1020,560);
  tick(2);
  expect(w.falling).toBe(true);
  w.startNew(42);
  tick(45);
  expect(w.fallPit).toBeNull();
  expect(w.night.deaths).toBe(0);
});

it('can load mid-fall and respawns in the snow before establishing a home, independently of the saved position', () => {
  const { w,tick,storage } = setup();
  w.night.flags.fn_warmed = true;
  w.enterZoneImmediate('fn_watch',440,560);
  expect(w.saveManual()).toBe(true);
  const manual = 'frostleaf.first-night.v1.manual';
  const snapshot = storage.getItem(manual);
  expect(snapshot).toBeTruthy();
  const pit = w.zones.fn_ice.pits![0];
  w.enterZoneImmediate('fn_ice',pit.x+10,pit.zMin+10);
  tick(5);
  expect(w.falling).toBe(true);
  expect(w.saveManual()).toBe(false);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.fallPit).toBeNull();
  expect(w.currentZoneId).toBe('fn_watch');
  w.enterZoneImmediate('fn_ice',pit.x+10,pit.zMin+10);
  tick(12);
  expect(w.player.dead).toBe(true);
  expect(w.saveManual()).toBe(false);
  tick(33);
  expect(w.currentZoneId).toBe(SNOW_ID);
  expect(w.night.deaths).toBe(1);
  expect(storage.getItem(manual)).toBe(snapshot);
  const after = JSON.parse(storage.getItem(auto)!);
  expect(after.zoneId).toBe(SNOW_ID);
  expect(after.player).toMatchObject({dead:false,alt:0,x:545});
});

it('repairs unsafe old coordinates without writing back or losing loot', () => {
  const { w, tick, storage } = setup();
  tick(602);
  const old = JSON.parse(storage.getItem(auto)!);
  old.night.flags.fn_boards = true;
  old.night.food = 4;
  old.night.stage = 'survive';
  old.anchor = old.night.home = { zoneId:TUTORIAL_ID,x:1030,z:560 };
  Object.assign(old.player,{ x:1030,alt:-10 });
  storage.setItem(auto,JSON.stringify(old));
  expect(w.continueGame()).toBe(true);
  tick(45);
  expect(w.player).toMatchObject({x:850,z:560,alt:0});
  expect(w.night).toMatchObject({home:null,stage:'home',food:4,deaths:0});
  expect(storage.getItem(auto)).toEqual(JSON.stringify(old));
});

it.each(['ice','pond'])('returns to the established home after falling through %s', type => {
  const { w,tick } = setup();
  const find = () => Object.values(w.zones).find(z=>z.nodeType===type);
  for (let seed=1; !find() && seed<30; seed++) w.startNew(seed);
  const zone = find()!, pit = zone.pits![0];
  const room = SNOW_ID+'_room';
  const home = w.zones[room].objects.find(o=>o.kind==='home')!;
  w.night.stage = 'home';
  w.enterZoneImmediate(room,home.x,home.z);
  expect(w.tryInteract()).toBe(true);
  w.enterZoneImmediate(zone.id,pit.x+10,pit.zMin+10);
  tick(10);
  expect(w.falling).toBe(true);
  tick(1);
  expect(w.deathReason).toBe(type==='pond'?'冰面塌陷':'坠入冰隙');
  tick(35);
  expect(w.currentZoneId).toBe(room);
  expect(w.night.deaths).toBe(1);
  expect(w.deathReason).toBe('');
});

it('distinguishes fatal cold from falling', () => {
  const { w } = setup();
  w.enterZoneImmediate(SNOW_ID,545,560);
  w.player.hp = 2;
  Object.assign(w.night.survival,{temperature:32,frostSeconds:4.99});
  w.step(.005,idle);
  expect(w.player).toMatchObject({ hp:2, dead:false });
  expect(w.deathReason).toBe('');
  w.step(.005,idle);
  expect(w.player.dead).toBe(true);
  expect(w.falling).toBe(false);
  expect(w.fallPit).toBeNull();
  expect(w.deathReason).toBe('极寒失温');
});
