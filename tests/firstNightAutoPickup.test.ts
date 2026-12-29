import { expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { autoPickup, canTakeLoot } from '../src/firstNight/autoPickup';
import { assignGear } from '../src/firstNight/combat';
import type { NightObject } from '../src/firstNight/contracts';
import { FirstNightWorld } from '../src/firstNight/world';

const idle = new InputManager().sampleAndReset();
function start(zone='fn_woods',x=990,z=560) {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(1217);
  w.enterZoneImmediate(zone,x,z);
  w.drainEvents();
  return w;
}
function bundle(w:FirstNightWorld, patch: Partial<NightObject>={}) {
  const o:NightObject = {kind:'loot',id:'sample',label:'sample',x:w.player.x,z:w.player.z,
    items:[{id:'medicine',count:2}], ...patch};
  w.getZone().objects.push(o);
  return o;
}
function fill(w: FirstNightWorld) {
  w.inventory.addItem('material',50*w.inventory.slots.length);
}

it('checks horizontal, depth, custom radius, support and height limits',()=>{
  const w=start(), o=bundle(w);
  const scan=()=>{
    const claim=vi.fn(()=>true);
    autoPickup(w,claim);
    return claim.mock.calls.length;
  };
  o.x+=60;
  expect(scan()).toBe(1);
  o.x+=.01;
  expect(scan()).toBe(0);
  o.x=w.player.x;
  o.z+=46.875;
  expect(scan()).toBe(1);
  o.z+=.01;
  expect(scan()).toBe(0);
  o.z=w.player.z;
  o.radius=38;
  o.x+=39;
  expect(scan()).toBe(0);
  o.x--;
  expect(scan()).toBe(1);
  o.alt=78;
  expect(scan()).toBe(0);
  w.player.alt=78;
  w.player.onGround=false;
  expect(scan()).toBe(0);
});

it('rejects malformed or empty loot and accounts for repeated entries in one draft',()=>{
  const w=start(),o=bundle(w);
  fill(w);
  w.inventory.slots[0]={id:'medicine',count:6};
  expect(canTakeLoot(w,o)).toBe(true);
  o.items!.push({id:'medicine',count:1});
  expect(canTakeLoot(w,o)).toBe(false);
  expect(w.inventory.getCount('medicine')).toBe(6);
  for (const count of [0,-1,.5,NaN,Infinity]) {
    o.items=[{id:'food',count}];
    expect(canTakeLoot(w,o)).toBe(false);
  }
  o.items=[];
  expect(canTakeLoot(w,o)).toBe(false);
});

it.each([20,30,60,120])('collects both tutorial bundles in one sprint without E at %i Hz',hz=>{
  const w=start('fn_tutorial',1150);
  w.night.flags.fn_boards=true;
  for(let i=0;i<hz*1.5;i++) w.step(1/hz,{...idle,moveX:1,sprintHeld:true});
  expect(w.player.x).toBeGreaterThan(1470);
  expect(w.inventory.getCount('medicine')).toBe(2);
  expect(w.night.food).toBe(2);
  expect(w.drainEvents().filter(e=>e.type==='sfx' && e.payload?.name==='pickup')).toHaveLength(2);
  expect(w.saveManual()).toBe(true);
  expect(w.continueGame('manual')).toBe(true);
  for(let i=0;i<hz*1.5;i++) w.step(1/hz,{...idle,moveX:-1,sprintHeld:true});
  expect(w.inventory.getCount('medicine')).toBe(2);
  expect(w.night.food).toBe(2);
});

it('leaves weapon and ammo together until a partial stack has room, without toast spam',()=>{
  const w=start('fn_range',295);
  fill(w);
  w.inventory.slots[0]={id:'ammo_45',count:45};
  for(let i=0;i<120;i++) w.step(1/60,idle);
  expect(w.night.flags.fn_pistol).toBeFalsy();
  expect(w.night.weapons).not.toContain('pistol');
  expect(w.inventory.getCount('ammo_45')).toBe(45);
  expect(w.drainEvents().filter(e=>e.type==='toast' || e.payload?.name==='pickup')).toEqual([]);
  expect(w.inventory.consumeItem('ammo_45',1)).toBe(true);
  w.step(1/60,idle);
  expect(w.inventory.getCount('ammo_45')).toBe(60);
  expect(w.night.weapons).toEqual(['pistol']);
  expect(w.night.flags.fn_pistol).toBe(true);
});

it('requires room for both kinds in a workshop crate before granting food or ammo',()=>{
  const w=start('fn_works',1400,560);
  fill(w);
  w.inventory.slots[0]=null;
  w.step(1/60,idle);
  expect(w.night.food).toBe(0);
  expect(w.inventory.slots[0]).toBeNull();
  w.inventory.slots[1]=null;
  w.step(1/60,idle);
  expect(w.night.food).toBe(2);
  expect(w.inventory.getCount('medicine')).toBe(1);
  expect(w.inventory.getCount('ammo_9mm')).toBe(24);
});

it('collects independent supplies even when another nearby object cannot fit',()=>{
  const w=start();
  fill(w);
  bundle(w);
  bundle(w,{id:'special',items:[{id:'food',count:1},{id:'wood',count:2},{id:'coat',count:1},{id:'axe',count:1}]});
  w.step(1/60,idle);
  expect(w.night.flags.sample).toBeFalsy();
  expect(w.night).toMatchObject({food:1,wood:2,hasCoat:true,weapons:['axe']});
});

it('blocks a locked bundle and the same bundle behind a solid barrier until both clear',()=>{
  const w=start();
  bundle(w,{x:1040,requires:['unlocked']});
  w.getZone().objects.push({kind:'barrier',id:'wall',label:'wall',width:4,height:140,x:1016,z:560,hp:1});
  w.step(1/60,idle);
  expect(w.night.flags.sample).toBeFalsy();
  w.night.flags.unlocked=true;
  w.step(1/60,idle);
  expect(w.night.flags.sample).toBeFalsy();
  w.hitObject('wall',1);
  w.step(1/60,idle);
  expect(w.inventory.getCount('medicine')).toBe(2);
});

it('keeps the same bundle behind cover, in a full pack and during a jump until landing',()=>{
  const w=start();
  const o=bundle(w,{x:1038});
  w.getZone().objects.push({kind:'barrier',id:'wall',label:'wall',width:4,height:140,x:1016,z:560,hp:1});
  w.step(1/60,idle);
  expect(w.tryInteract()).toBe(false);
  expect(w.inventory.getCount('medicine')).toBe(0);
  fill(w);
  w.hitObject('wall',1);
  for(let i=0;i<60;i++) w.step(1/60,idle);
  expect(w.night.flags[o.id]).toBeFalsy();
  expect(w.getActiveInteractPrompt()?.sublabel).toBe('背包已满');
  w.step(1/60,{...idle,jumpJustPressed:true});
  expect(w.player.onGround).toBe(false);
  expect(w.inventory.consumeItem('material',50)).toBe(true);
  for(let i=0;i<90 && !w.player.onGround;i++) {
    expect(w.night.flags[o.id]).toBeFalsy();
    expect(w.tryInteract()).toBe(false);
    w.step(1/60,idle);
  }
  expect(w.player.onGround).toBe(true);
  expect(w.night.flags[o.id]).toBe(true);
  expect(w.inventory.getCount('medicine')).toBe(2);
  expect(w.tryInteract()).toBe(false);
  expect(w.drainEvents().filter(e=>e.type==='sfx' && e.payload?.name==='pickup')).toHaveLength(1);
});

it('collects timber only after chopping and approaching the new drop, once across saves',()=>{
  const w=start('fn_timber',220,520);
  w.night.weapons.push('axe');
  assignGear(w,1,'axe');
  const id='fn_timber_chop_290';
  w.hitObject(id,1);
  w.hitObject(id,1);
  expect(w.night.flags[id]).toBe(true);
  w.step(1/60,idle);
  expect(w.night.wood).toBe(0);
  expect(w.saveManual() && w.continueGame('manual')).toBe(true);
  w.drainEvents();
  for(let i=0;i<40;i++) w.step(1/60,{...idle,moveX:1});
  expect(w.night.wood).toBe(2);
  const receipts = w.drainEvents().filter(e=>e.type==='toast' && e.payload?.itemChanges);
  expect(receipts.map(e=>e.payload!.itemChanges)).toEqual([[{id:'wood',delta:2}]]);
  expect(w.saveManual() && w.continueGame('manual')).toBe(true);
  w.step(1/60,idle);
  expect(w.night.wood).toBe(2);
  expect(w.drainEvents().some(e=>e.payload?.itemChanges)).toBe(false);
});

it('skips transition, sleep, hitstop, death and falls',()=>{
  const w=start();
  bundle(w);
  const claim=vi.fn(()=>true);
  w.transitionState='fade_out';
  autoPickup(w,claim);
  w.transitionState='none';
  const sleep=vi.spyOn(w,'sleeping','get').mockReturnValue(true);
  autoPickup(w,claim);
  sleep.mockRestore();
  w.hitstopTimer=.1;
  autoPickup(w,claim);
  w.hitstopTimer=0;
  w.player.dead=true;
  autoPickup(w,claim);
  w.player.dead=false;
  w.fallPit={x:980,width:50,zMin:520,zMax:610};
  autoPickup(w,claim);
  expect(claim).not.toHaveBeenCalled();
});

it('collects generated supplies at their actual support height across tutorial, snow and lofts',()=>{
  const w=start();
  const types = new Set<string>();
  let checked=0;
  for (let seed=1;seed<=32;seed++) {
    w.startNew(seed);
    for (const zone of Object.values(w.zones)) {
      for (const o of zone.objects.filter(o=>o.kind==='loot')) {
        w.inventory.slots.fill(null);
        w.enterZoneImmediate(zone.id,o.x,o.z,o.alt);
        w.step(1/60,idle);
        expect(w.night.flags[o.id],seed+' '+zone.id+' '+o.id).toBe(true);
        for (const item of o.items!) types.add(item.id);
        checked++;
      }
    }
  }
  expect(checked).toBeGreaterThan(900);
  expect(types.size).toBe(12);
});

it('cannot take the elevated railway tool from underneath',()=>{
  const w=start('fn_siding',740,525);
  const tool=w.getZone().objects.find(o=>o.kind==='loot')!;
  w.step(1/60,idle);
  expect(w.night.flags[tool.id]).toBeFalsy();
  w.enterZoneImmediate('fn_siding',tool.x,tool.z,tool.alt);
  w.step(1/60,idle);
  expect(w.night.weapons).toContain('crowbar');
});
