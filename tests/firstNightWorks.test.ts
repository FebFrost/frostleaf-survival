import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { FirstNightWorld } from '../src/firstNight/world';
import { WORKS_SECONDS } from '../src/firstNight/works';

const idle = new InputManager().sampleAndReset();
const auto = 'frostleaf.first-night.v1.auto';
const shop = 'fn_works', control = 'fn_works_control', yard = 'fn_siding';

function session() {
  const storage = new MemoryStorage();
  const w = new FirstNightWorld(storage);
  w.startNew(1217);
  function at(id:string, object:string) {
    const z = w.zones[id];
    const p = [...z.objects,...z.exits].find(o => o.id === object)!;
    w.enterZoneImmediate(id,p.x,p.z,p.alt);
  }
  function ticks(frames:number, hz=60) {
    for (let i=0;i<frames;i++) w.step(1/hz,idle);
  }
  function usePower() {
    at(control,'fn_works_power');
    w.drainEvents();
    expect(w.tryInteract()).toBe(true);
    expect(w.night.worksSeconds).toBe(6);
    expect(w.tryInteract()).toBe(false);
    expect(w.drainEvents()).toMatchObject([{type:'sfx',payload:{name:'works_start'}}]);
  }
  function door(zone:string,id:string) {
    at(zone,id);
    expect(w.tryInteract()).toBe(true);
    ticks(36);
    expect(w.transitionState).toBe('none');
    expect(w.currentZoneId).toBe(w.zones[zone].exits.find(e=>e.id===id)!.targetZone);
  }
  return { w,storage,ticks,at,usePower,door };
}

it('suppresses only routine hints in the two industrial rooms', () => {
  const { w,at } = session();
  const objective = w.objective;
  for (const [zone,id] of [[shop,'fn_works_west'],[control,'fn_works_power']]) {
    at(zone,id);
    expect(w.hint).toBe('');
    expect(w.objective).toBe(objective);
    expect(w.getActiveInteractPrompt()?.id).toBe(id);
    w.night.home = {zoneId:'fn_snow_start_room',x:355,z:585};
    expect(w.hint).toBe('返回守林人木屋，在床上休息至清晨 (2/13)');
    w.night.completed = true;
    expect(w.hint).toBe('');
    w.night.survival.temperature = 33;
    expect(w.hint).toContain('极寒');
    w.night.survival.temperature = 37;
    w.night.home = null;
    w.night.completed = false;
  }
  at(yard,'fn_siding_works_west');
  expect(w.hint).toContain('进入木屋');
});

it('silences only new room arrivals, keeping other messages and the outdoor arrival', () => {
  const { w,door } = session();
  const messages = () => w.drainEvents().filter(e=>e.type==='toast').map(e=>e.payload?.text);
  w.drainEvents();
  w.emit('toast',{text:'进入区域：'+w.zones[shop].name});
  w.emit('toast',{text:'极寒冻伤'});
  door(yard,'fn_siding_works_west');
  expect(messages()).toEqual(['进入区域：'+w.zones[shop].name,'极寒冻伤']);
  door(shop,'fn_works_to_control');
  door(control,'fn_works_control_return');
  expect(messages()).toEqual([]);
  door(shop,'fn_works_west');
  expect(messages()).toEqual(['进入区域：'+w.zones[yard].name]);
});

it.each([20,60,120])('starts once and opens exactly after six active seconds at %i Hz', hz => {
  const { w,ticks,usePower } = session();
  usePower();
  ticks(WORKS_SECONDS*hz-1,hz);
  w.step(0,idle);
  expect(w.night.worksSeconds).toBeCloseTo(1/hz);
  expect(w.night.flags.fn_works_gate).toBeFalsy();
  expect(w.tryInteract()).toBe(false);
  expect(w.drainEvents()).toEqual([]);
  ticks(1,hz);
  expect(w.night.worksSeconds).toBe(0);
  expect(w.night.flags.fn_works_gate).toBe(true);
  expect(w.night.flags.fn_works_passed).toBeFalsy();
  expect(w.currentZoneId).toBe(control);
  expect(w.drainEvents()).toMatchObject([{type:'sfx',payload:{name:'works_open'}}]);
  ticks(hz*10,hz);
  expect(w.tryInteract()).toBe(false);
  expect(w.drainEvents()).toEqual([]);
});

it('locks both shortcuts silently until the player runs through the open shutter, then allows both ways', () => {
  const { w,at,usePower,ticks,door } = session();
  const gate = w.zones[shop].objects.find(o=>o.kind==='shutter')!;
  for (const [zone,id] of [[yard,'fn_siding_works_east'],[shop,'fn_works_east']]) {
    at(zone,id);
    w.drainEvents();
    expect(w.tryInteract()).toBe(false);
    expect(w.drainEvents()).toEqual([]);
  }
  door(yard,'fn_siding_works_west');
  const run = {...idle,moveX:1,sprintHeld:true};
  for (let i=0;i<450;i++) w.step(1/60,{...run,jumpJustPressed:i%35===0});
  expect(w.player.x).toBeLessThan(gate.x-gate.width!/2);
  expect(w.night.flags.fn_works_passed).toBeFalsy();
  door(shop,'fn_works_to_control');
  usePower();
  door(control,'fn_works_control_return');
  expect(w.night.worksSeconds).toBeCloseTo(5.4);
  expect(w.activeCover().some(b=>b.id===gate.id)).toBe(true);
  ticks(324);
  expect(w.activeCover().some(b=>b.id===gate.id)).toBe(false);
  expect(w.drainEvents().filter(e=>e.payload?.name==='works_open')).toHaveLength(1);
  at(yard,'fn_siding_works_east');
  expect(w.tryInteract()).toBe(false);
  door(yard,'fn_siding_works_west');
  for (let i=0;i<450 && !w.night.flags.fn_works_passed;i++) w.step(1/60,run);
  expect(w.player.x).toBeGreaterThan(gate.x+gate.width!/2);
  expect(w.night.flags.fn_works_passed).toBe(true);
  expect(w.continueGame('auto')).toBe(true);
  expect(w.night.flags.fn_works_passed).toBe(true);
  at(shop,'fn_works_supply');
  w.drainEvents();
  expect(w.tryInteract()).toBe(true);
  expect(w.drainEvents().some(e=>e.type==='toast')).toBe(true);
  const items = w.inventory.serialize();
  ticks(1);
  expect(w.continueGame('auto')).toBe(true);
  expect(w.tryInteract()).toBe(false);
  expect(w.inventory.serialize()).toEqual(items);
  door(shop,'fn_works_east');
  door(yard,'fn_siding_works_east');
  door(shop,'fn_works_west');
  expect(w.night.flags.fn_works_gate).toBe(true);
});

it('loads partial progress without replaying start or open, and never leaks state across restarts', () => {
  const { w,ticks,usePower,storage } = session();
  usePower();
  ticks(144);
  const left = JSON.parse(storage.getItem(auto)!).night.worksSeconds;
  expect(left).toBeCloseTo(4,1);
  w.startNew(2);
  expect(w.night.worksSeconds ?? 0).toBe(0);
  expect(w.night.flags.fn_works_power).toBeFalsy();
  expect(w.continueGame('auto')).toBe(true);
  expect(w.night.worksSeconds).toBe(left);
  expect(w.drainEvents().some(e=>e.type==='sfx')).toBe(false);
  ticks(240);
  expect(w.drainEvents()).toMatchObject([{type:'sfx',payload:{name:'works_open'}}]);
  expect(JSON.parse(storage.getItem(auto)!).night.flags.fn_works_gate).toBe(true);
  expect(w.continueGame('auto')).toBe(true);
  ticks(60);
  expect(w.drainEvents().some(e=>e.type==='sfx')).toBe(false);
});

it('loads pre-branch v1 slots without either room and keeps the tutorial switch unchanged', () => {
  const { w,storage,ticks,at } = session();
  w.autoSaveTimer = 30;
  ticks(1);
  const old = JSON.parse(storage.getItem(auto)!);
  delete old.night.worksSeconds;
  delete old.runtime[shop];
  delete old.runtime[control];
  storage.setItem(auto,JSON.stringify(old));
  expect(w.continueGame('auto')).toBe(true);
  expect(storage.getItem(auto)).toBe(JSON.stringify(old));
  expect(w.night.flags.fn_works_power).toBeFalsy();
  at(shop,'fn_works_west');
  expect(w.activeCover().some(b=>b.id==='fn_works_gate')).toBe(true);
  at('fn_control','fn_power');
  w.night.flags.fn_ordnance = true;
  w.drainEvents();
  expect(w.tryInteract()).toBe(true);
  expect(w.drainEvents().some(e=>e.type==='toast')).toBe(true);
  expect(w.night.flags.fn_works_power).toBeFalsy();
});
