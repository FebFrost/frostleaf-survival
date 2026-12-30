import { expect, it } from 'vitest';
import { InputManager } from '../src/engine/input';
import type { InputSnapshot } from '../src/core/world';
import { equipWeapon, equippedId } from '../src/firstNight/combat';
import { FirstNightWorld } from '../src/firstNight/world';

const idle = new InputManager().sampleAndReset();
const yard = 'fn_timber';
function setup(seed=1217, hz=60) {
  const w = new FirstNightWorld();
  w.startNew(seed);
  const zone = w.zones[yard];
  const piles = zone.objects.filter(o=>o.kind==='chop_pile');
  const logs = zone.objects.find(o=>o.kind==='log_pile')!;
  const at = (x:number,z:number,alt=0) => w.enterZoneImmediate(yard,x,z,alt);
  function tick(n=1, input:Partial<InputSnapshot>={}) {
    for (let i=0;i<n;i++) w.step(1/hz,{...idle,...input});
  }
  function swing() {
    tick(1,{leftClickJustPressed:true});
    tick(hz);
  }
  return {w,zone,piles,logs,at,tick,swing};
}

it.each([20,30,60,120])('blocks the rear route, leaves a ground aisle and both axe jumps at %i Hz', hz=>{
  const {w,zone,logs,at,tick} = setup(1217,hz);
  const p = w.player;
  for (const z of [zone.zMin,logs.z]) {
    at(1130,z);
    tick(hz,{moveX:1,sprintHeld:true});
    expect(p.x).toBeCloseTo(1201);
    expect(p.alt).toBe(0);
  }
  at(1130,zone.floorY);
  tick(hz*2,{moveX:1,sprintHeld:true});
  expect(p.x).toBeGreaterThan(1550);
  expect(p.alt).toBe(0);
  at(574,520);
  for (const [target,height] of [[776,84],[960,152]]) {
    for(let i=0;i<hz;i++) {
      tick(1,{jumpJustPressed:i===0,moveX:p.x<target-16?1:0,sprintHeld:true});
      if (!p.onGround || p.alt<152) expect(w.night.weapons).not.toContain('axe');
    }
    expect(p.alt).toBe(height);
    expect(p.onGround).toBe(true);
  }
  expect(equippedId(w)).toBe('axe');
  expect(w.night.flags.fn_timber_cache_960).toBe(true);
  expect(w.tryInteract()).toBe(false);
  tick(hz);
  expect(w.night.weapons).toEqual(['axe']);
  expect(w.drainEvents().filter(e=>e.type==='sfx' && ['pickup','weapon_pickup','weapon_switch'].includes(String(e.payload?.name)))
    .map(e=>e.payload?.name)).toEqual(['weapon_pickup']);
});

it.each([20,60,120])('sheds descending feet at corners and centres without becoming a jump pad at %i Hz', hz=>{
  const {w,piles,logs,at,tick} = setup(1217,hz);
  for (const o of [logs,...piles]) {
    for (const x of [o.x-o.width!/2,o.x,o.x+o.width!/2]) {
      for (const z of [o.z-o.depth!/2,o.z,o.z+o.depth!/2]) {
        at(x,z,119);
        w.player.onGround = false;
        for (let i=0;i<hz*2;i++) {
          tick();
          if (w.player.onGround) expect(w.player.alt).toBe(0);
        }
        expect(w.player.alt).toBe(0);
        expect(Math.abs(w.player.x-o.x)>=o.width!/2+17 || Math.abs(w.player.z-o.z)>=o.depth!/2+10.5).toBe(true);
      }
    }
  }
  at(180,520);
  for(let i=0;i<hz*2;i++) tick(1,{jumpJustPressed:i===3,moveX:1,sprintHeld:true});
  expect(w.player.x).toBeGreaterThan(360);
  at(1350,566);
  for(let i=0;i<hz*3;i++) {
    tick(1,{jumpJustPressed:i===0,moveZ:-1,sprintHeld:true});
    if (w.player.onGround) expect(w.player.alt).toBe(0);
  }
  expect(w.player.onGround).toBe(true);
  expect(w.player.z).toBeCloseTo(556.54);
});

it('only a real close, same-lane axe swing damages timber and swept bullets stop without chopping',()=>{
  const {w,piles,logs,at,swing,tick} = setup();
  const pile = piles[0];
  at(pile.x-66,pile.z);
  w.night.weapons.push('axe','crowbar');
  expect(w.isUnarmed()).toBe(true);
  swing();
  equipWeapon(w,'crowbar');
  swing();
  equipWeapon(w,'axe');
  at(pile.x-180,pile.z); swing();
  at(pile.x-70,pile.z+46); swing();
  at(pile.x+70,pile.z); swing();
  for (const o of [logs,...piles]) {
    const x=o.x-o.width!/2-55;
    at(x,o.z);
    w.projectiles.push({kind:'bullet',uid:'test',fromPlayer:true,x,z:o.z,alt:35,y:o.z-35,
      vx:6000,vz:0,vAlt:0,vy:0,damage:999,knockback:0,life:1,maxLife:1,radius:5});
    tick();
    expect(w.projectiles).toHaveLength(0);
    expect(w.night.damage[o.id]).toBeUndefined();
    expect(w.activeCover().some(b=>b.id===o.id)).toBe(true);
    const above = o.height!+3;
    w.projectiles.push({kind:'bullet',uid:'high',fromPlayer:true,x,z:o.z,alt:above,y:o.z-above,
      vx:6000,vz:0,vAlt:0,vy:0,damage:999,knockback:0,life:1,maxLife:1,radius:5});
    tick();
    expect(w.projectiles).toHaveLength(1);
  }
});

it('rebuilds pending wood exactly once across partial, broken, collected and off-site saves',()=>{
  const {w,at,piles,swing,tick} = setup();
  expect(piles).toHaveLength(2);
  w.night.weapons.push('axe');
  equipWeapon(w,'axe');
  for(const [i,o] of piles.entries()) {
    at(o.x-66,o.z);
    expect(w.tryInteract()).toBe(false);
    swing();
    expect(w.night.damage[o.id]).toBe(1);
    expect(w.continueGame('auto')).toBe(true);
    expect(w.night.damage[o.id]).toBe(1);
    expect(w.tryInteract()).toBe(false);
    tick(60);
    swing();
    expect(w.night.flags[o.id]).toBe(true);
    expect(w.activeCover().some(b=>b.id===o.id)).toBe(false);
    expect(w.night.wood).toBe(i*2);
    expect(w.getZone().objects.filter(a=>a.id===o.id+'_wood')).toHaveLength(1);
    expect(w.getActiveInteractPrompt()?.id).not.toBe(o.id+'_wood');
    w.enterZoneImmediate('fn_woods',560,566);
    expect(w.saveManual()).toBe(true);
    expect(w.continueGame('manual')).toBe(true);
    at(o.x-66,o.z);
    expect(w.getZone().objects.filter(a=>a.id===o.id+'_wood')).toHaveLength(1);
    tick(30,{moveX:1});
    expect(w.night.flags[o.id+'_wood']).toBe(true);
    expect(w.night.wood).toBe((i+1)*2);
    expect(w.tryInteract()).toBe(false);
    expect(w.night.unreadItems).toContain('wood');
    expect(w.saveManual('manual2')).toBe(true);
    expect(w.continueGame('manual2')).toBe(true);
    tick(30);
    expect(w.tryInteract()).toBe(false);
    expect(w.night.wood).toBe((i+1)*2);
  }
});

it.each([1217,8429,8430])('relocates embedded v1 players to the clear centre aisle for seed %i',seed=>{
  const {w,zone,at,piles,logs,tick} = setup(seed);
  for (const o of [logs,...piles]) {
    at(o.x,o.z);
    expect(w.saveManual()).toBe(true);
    expect(w.continueGame('manual')).toBe(true);
    expect(w.player).toMatchObject({x:o.x,z:zone.floorY,alt:0,onGround:true});
    tick(30,{moveX:1});
    expect(w.player.x).toBeGreaterThan(o.x+40);
  }
});
