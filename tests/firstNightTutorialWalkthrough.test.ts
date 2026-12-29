import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import type { InputSnapshot } from '../src/core/world';
import { InputManager } from '../src/engine/input';
import { SNOW_ID, TUTORIAL_ID } from '../src/firstNight/contracts';
import { createRestCue, tutorialProgress } from '../src/firstNight/tutorialProgress';
import { FirstNightWorld } from '../src/firstNight/world';

const room = 'fn_snow_start_room';
const idle = new InputManager().sampleAndReset();

it.each([20, 30, 60, 120])('walks all 13 lessons through bed, dawn and free exploration at %i Hz', hz => {
  const store = new MemoryStorage();
  const w = new FirstNightWorld(store);
  w.startNew(1217);
  w.setCameraZoom(1.45);
  const restCue = createRestCue(w);
  let cue = '';
  const dt = 1 / hz;
  const where = () => [w.currentZoneId, Math.round(w.player.x), Math.round(w.player.z), w.hint].join(' ');
  const frame = (input: Partial<InputSnapshot> = {}) => {
    w.step(dt, { ...idle, ...input });
    cue = restCue(dt);
  };
  function wait(seconds:number) {
    for (let i=0; i<seconds*hz; i++) frame();
  }
  function until(test:()=>boolean, input:Partial<InputSnapshot> = {}) {
    for (let i=0; i<12*hz && !test() && !w.player.dead; i++) frame(input);
    expect(test(),where()).toBe(true);
  }
  function walk(x:number, sprint=true) {
    const moveX = Math.sign(x-w.player.x);
    until(() => moveX*(x-w.player.x)<=20,{moveX,sprintHeld:sprint});
    wait(.3);
    expect(Math.abs(x-w.player.x),where()+' → '+x).toBeLessThan(23);
  }
  function wall() {
    until(()=> w.player.z <= w.getZone().zMin+5,{moveZ:-1});
    wait(.2);
  }
  function use(id:string) {
    expect(w.getActiveInteractPrompt()?.id,where()).toBe(id);
    frame({interactJustPressed:true});
  }
  function door(next:string) {
    const exit = w.getZone().exits.find(e=>e.targetZone===next)!;
    walk(exit.x,w.currentZoneId!=='fn_control');
    wall();
    use(exit.id);
    until(()=>w.currentZoneId===next && w.transitionState==='none');
    wait(.15);
  }
  function milestone(done:number, flag?:string) {
    if (flag) expect(w.night.flags[flag],where()+' '+flag).toBe(true);
    expect(tutorialProgress(w),where()).toEqual({done,total:13});
    if (done<13 && w.hint && w.night.survival.temperature>33)
      expect(w.hint,where()).toMatch(new RegExp('\\('+done+'/13\\)$'));
  }
  function collect(id:string, done:number) {
    const item = w.getZone().objects.find(o=>o.id===id)!;
    expect(w.night.flags[id],where()).toBeFalsy();
    expect(w.hint).not.toMatch(/E\s*(拿|领取|拾取|穿防寒衣)/);
    walk(item.x,w.currentZoneId!=='fn_control');
    milestone(done,id);
    expect(w.getActiveInteractPrompt()?.id).not.toBe(id);
    expect(w.hint).not.toMatch(/E\s*(拿|领取|拾取|穿防寒衣)/);
  }
  function shoot(id:string, focus:boolean) {
    const target = w.getZone().objects.find(o=>o.id===id)!;
    const aimScreen = {
      x:(target.x-w.cameraX)*w.cameraZoom,
      y:(target.z-(target.alt??0)-52-w.cameraY)*w.cameraZoom,
    };
    if (focus) {
      if (!w.player.aiming) frame({rightClickJustPressed:true,aimScreen});
      for(let i=0;i<.8*hz;i++) frame({aimScreen});
      expect(w.player.crosshairSpread).toBeLessThan(.02);
    }
    const rounds = w.player.mags.pistol;
    frame({leftClickJustPressed:true,aimScreen});
    wait(.4);
    expect(w.player.mags.pistol).toBe(rounds-1);
    if (focus && w.player.aiming) frame({rightClickJustPressed:true});
  }

  expect(w.currentZoneId).toBe(TUTORIAL_ID);
  expect(w.night.weapons).toEqual([]);
  expect(w.hint).toContain('(0/13)');
  milestone(0);
  walk(575);
  for (let hit=0;hit<2;hit++) {
    frame({leftClickJustPressed:true});
    wait(.6);
  }
  milestone(1,'fn_boards');
  walk(850);
  const pit = w.getZone().pits![0];
  const run = {moveX:1,sprintHeld:true};
  until(()=>w.player.x>=pit.x-60,run);
  frame({...run,jumpJustPressed:true});
  until(()=>w.player.x>pit.x+pit.width && w.player.onGround,run);
  milestone(2,'fn_gap');
  collect('fn_meds',3);
  collect('fn_food',4);
  // Walk across both sources a second time before ever sending interact.
  walk(1270);
  walk(1418);
  milestone(4);
  expect(w.inventory.getCount('medicine')).toBe(2);
  expect(w.night.food).toBe(2);
  const receipts = w.drainEvents().filter(e=>e.type==='toast' && e.payload?.source);
  expect(receipts.map(e=>e.payload?.source)).toEqual(['急救包','值班口粮']);

  door('fn_range');
  collect('fn_pistol',5);
  expect(w.night.weapons).toEqual(['pistol']);
  expect(w.inventory.getCount('ammo_45')).toBe(16);
  walk(535);
  shoot('fn_near',false);
  milestone(6,'fn_near');
  walk(960);
  shoot('fn_far',true);
  milestone(7,'fn_far');

  door('fn_control');
  collect('fn_ordnance',8);
  expect(w.inventory.getCount('ammo_9mm')).toBe(30);
  expect(w.inventory.getCount('grenade')).toBe(2);
  walk(905,false);
  wall();
  use('fn_power');
  milestone(9,'fn_power');
  door('fn_crossing');
  collect('fn_coat',10);
  expect(w.night.coat).toBe(true);
  door('fn_watch');
  walk(220);
  expect(w.nearFire).toBe(true);
  milestone(11,'fn_warmed');
  door(SNOW_ID);
  expect(w.night.stage).toBe('home');

  door(room);
  const terminal = w.getZone().objects.find(o=>o.kind==='home')!;
  const bed = w.getZone().objects.find(o=>o.kind==='bed')!;
  walk(bed.x,false);
  expect(w.getActiveInteractPrompt()?.id).not.toBe(bed.id);
  frame({interactJustPressed:true});
  expect(w.sleeping).toBe(false);
  expect(w.night.home).toBeNull();
  walk(terminal.x,false);
  wall();
  use(terminal.id);
  milestone(12);
  expect(w.night.home?.zoneId).toBe(room);
  expect(w.hint).toMatch(/床|睡/);
  expect(w.sleeping).toBe(false);
  frame({interactJustPressed:true});
  wait(.3);
  expect(w.sleeping).toBe(false);
  expect(w.dayCount).toBe(1);

  door(SNOW_ID);
  walk(620);
  expect(w.hint).toContain(w.zones[room].name);
  expect(w.hint).toContain('床');
  expect(w.saveManual()).toBe(true);
  w.startNew(8429);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.currentZoneId).toBe(SNOW_ID);
  expect(w.hint).toContain(w.zones[room].name);
  expect(w.hint).toContain('床');
  milestone(12);
  door(room);
  expect(w.hint).toMatch(/床|睡/);
  walk(bed.x,false);
  use(bed.id);
  expect(w.sleepPhase).toBe('fade_out');
  expect(w.night.flags.fn_rested).toBeFalsy();
  expect(w.hint).toBe('');
  until(()=>w.sleepPhase==='black');
  expect(w.sleepAlpha).toBe(1);
  expect(w.hint).toBe('');
  expect(w.getClockString()).toBe('06:00');
  expect(w.dayCount).toBe(2);
  expect(cue).toBe('');
  milestone(13,'fn_rested');
  expect(w.night.completed).toBe(true);
  until(()=>w.sleepPhase==='fade_in');
  expect(cue).toBe('');
  until(()=>!w.sleeping);
  expect(w.sleepAlpha).toBe(0);
  expect(cue).toContain('(13/13)');
  expect(cue).toContain('自由探索');
  wait(6);
  expect(cue).toBe('');
  expect(w.hint).not.toContain('/13)');
  expect(w.night.deaths).toBe(0);
  door(SNOW_ID);
  expect(w.hint).not.toContain('/13)');
  expect(w.continueGame('auto')).toBe(true);
  frame();
  expect(cue).toBe('');
  expect(w.night.stage).toBe('complete');
  expect(w.hint).not.toContain('/13)');
});
