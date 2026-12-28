import { expect, it, vi } from 'vitest';
import { FirstNightWorld } from '../src/firstNight/world';
import { assignGear, equipWeapon, equippedId, gearSlots } from '../src/firstNight/combat';
import { InputManager } from '../src/engine/input';
import type { InputSnapshot } from '../src/core/world';

const idle = new InputManager().sampleAndReset();
function tick(w:FirstNightWorld, count = 1, patch:Partial<InputSnapshot> = {}) {
  for(let i=0;i<count;i++) w.step(1/60, {...idle,...patch});
}
function range() {
  const w = new FirstNightWorld();
  w.enterZoneImmediate('fn_range',295,560);
  tick(w,1,{interactJustPressed:true});
  expect(equippedId(w)).toBe('pistol');
  expect(w.player.mags.pistol).toBe(8);
  return w;
}
const aim = (w:FirstNightWorld, x:number, y=x===1310 ? 304 : 508) => ({
  x:(x-w.cameraX)*w.cameraZoom, y:(y-w.cameraY)*w.cameraZoom,
});

it('starts empty, refuses missing guns, swaps slots and persists fists even with axe owned',()=>{
  const w = new FirstNightWorld();
  expect(w.player.mags.pistol + w.player.mags.mp5).toBe(0);
  expect(w.isUnarmed()).toBe(true);
  expect(assignGear(w,2,'mp5')).toBe(false);
  tick(w,1,{weaponSlotJustPressed:2,leftClickJustPressed:true});
  expect(w.projectiles).toHaveLength(0);
  w.night.weapons.push('pistol','mp5','axe','crowbar');
  assignGear(w,1,'axe');
  assignGear(w,2,'mp5');
  assignGear(w,3,'pistol');
  assignGear(w,2,'pistol');
  expect(gearSlots(w)).toEqual(['axe','pistol','mp5',null]);
  tick(w,1,{weaponWheelDelta:1});
  expect(equippedId(w)).toBe('mp5');
  tick(w,1,{weaponSlotJustPressed:1});
  expect(equippedId(w)).toBe('axe');
  equipWeapon(w,null);
  w.autoSaveTimer=31;
  tick(w);
  expect(w.continueGame('auto')).toBe(true);
  expect(w.isUnarmed()).toBe(true);
  expect(gearSlots(w)).toEqual(['axe','pistol','mp5',null]);
});

it('stops at the boards, hits at extension, never emits slash, and opens after two blows',()=>{
  const w = new FirstNightWorld();
  tick(w,220,{moveX:1});
  expect(w.player.x).toBeLessThan(595);
  tick(w,1,{leftClickJustPressed:true});
  expect(w.night.damage.fn_boards).toBeUndefined();
  tick(w,6);
  expect(w.night.damage.fn_boards).toBe(1);
  expect(w.drainEvents().some(e=>e.type==='slash')).toBe(false);
  tick(w,25);
  tick(w,1,{leftClickJustPressed:true});
  tick(w,50,{moveX:1});
  expect(w.night.flags.fn_boards).toBe(true);
  expect(w.player.x).toBeGreaterThan(650);
});
it.each([37,38,39])('fist boundary %i px',d=>{
  const w = new FirstNightWorld();
  w.player.x=595-d;
  tick(w,1,{leftClickJustPressed:true});
  tick(w,8);
  expect(!!w.night.damage.fn_boards).toBe(d<=38);
});

it('sweeps a thin barrier before disk and bounces a grenade without duplicating it',()=>{
  const w=range();
  w.enterZoneImmediate('fn_range',535,560);
  w.getZone().objects.push({kind:'barrier',id:'shield',x:589,z:560,width:1,height:180,hp:100,label:'shield'});
  tick(w,1,{leftClickJustPressed:true,aimScreen:aim(w,660)});
  expect(w.night.damage.shield).toBe(18);
  expect(w.night.flags.fn_near).toBeFalsy();
  w.inventory.addItem('grenade',1);
  expect(assignGear(w,4,'grenade')).toBe(true);
  tick(w,20);
  tick(w,1,{leftClickJustPressed:true,aimScreen:aim(w,760,560)});
  tick(w,10);
  expect(w.projectiles[0].vx).toBeLessThan(0);
  expect(w.inventory.getCount('grenade')).toBe(0);
  tick(w,100);
  expect(w.projectiles).toHaveLength(0);
});

it('reloads only available reserve, cancels on switch, blooms on the second click',()=>{
  const w=range();
  w.player.mags.pistol=2;
  w.inventory.consumeItem('ammo_45',13);
  w.startReload();
  tick(w,20);
  tick(w,1,{weaponSlotJustPressed:4});
  expect(w.inventory.getCount('ammo_45')).toBe(3);
  tick(w,1,{weaponSlotJustPressed:2,reloadJustPressed:true});
  tick(w,80);
  expect(w.player.mags.pistol).toBe(5);
  expect(w.inventory.getCount('ammo_45')).toBe(0);
  tick(w,1,{rightClickJustPressed:true});
  tick(w,44);
  expect(w.player.crosshairSpread).toBeCloseTo(.014);
  tick(w,1,{rightClickJustPressed:true});
  tick(w,12);
  expect(w.player.crosshairSpread).toBeCloseTo(.21);
});

it('measures physical disk strikes independently from tutorial credit at three ranges',()=>{
  const w=range();
  const rng=vi.spyOn(Math,'random');
  try {
    for(const [distance,target] of [[125,660],[350,1310],[540,1310]] as const) {
      const far=target===1310;
      for(const focus of [false,true]) {
        let hits=0,credits=0;
        const n=300;
        for(let i=0;i<n;i++) {
          w.enterZoneImmediate('fn_range',target-distance,560);
          w.setCameraZoom(1); // Keep the entire 540-unit shot in frame.
          w.night.flags.fn_near=far;
          w.night.flags.fn_far=false;
          w.player.attackCooldown=0;
          w.player.crosshairSpread=.21;
          w.player.mags.pistol=8;
          if(focus) {
            tick(w,1,{rightClickJustPressed:true});
            tick(w,41);
          }
          w.drainEvents();
          rng.mockReturnValue((i+.5)/n);
          tick(w,1,{aimScreen:aim(w,target),leftClickJustPressed:true});
          tick(w,7);
          const events=w.drainEvents();
          if(events.some(e=>e.payload?.name==='bullet_hit')) hits++;
          if(w.night.flags[far?'fn_far':'fn_near']) credits++;
          expect(w.player.mags.pistol).toBe(7);
        }
        console.log({distance,focus,hits,credits,n});
        if(!far || focus) expect(hits).toBe(n);
        else expect(hits).toBeLessThan(n*.35);
        expect(credits).toBe(far && !focus ? 0 : hits);
      }
    }
  } finally { rng.mockRestore(); }
});
it.each([1040,1600])('far disk sparks but gives no credit from x=%i',x=>{
  const w=range();
  w.night.flags.fn_near=true;
  w.enterZoneImmediate('fn_range',x,560);
  tick(w,1,{rightClickJustPressed:true,aimScreen:aim(w,1310)});
  tick(w,43,{aimScreen:aim(w,1310)});
  tick(w,1,{aimScreen:aim(w,1310),leftClickJustPressed:true});
  tick(w,6);
  expect(w.drainEvents().some(e=>e.payload?.name==='bullet_hit')).toBe(true);
  expect(w.night.flags.fn_far).toBeFalsy();
});

it('keeps dead hands unchanged and loads only rifle rounds for sustained fire',()=>{
  const w=range();
  w.night.weapons.push('mp5');
  w.player.dead=true;
  expect(assignGear(w,3,'mp5')).toBe(false);
  expect(equipWeapon(w,null)).toBe(false);
  expect(equippedId(w)).toBe('pistol');
  w.player.dead=false;
  expect(assignGear(w,3,'mp5')).toBe(true);
  tick(w,1,{weaponSlotJustPressed:3});
  expect(w.player.mags.mp5).toBe(0);
  expect(w.startReload()).toBe(false);
  w.inventory.addItem('ammo_9mm',33);
  expect(w.startReload()).toBe(true);
  tick(w,110);
  expect(w.player.mags.mp5).toBe(30);
  expect(w.inventory.getCount('ammo_9mm')).toBe(3);
  tick(w,1,{leftClickJustPressed:true,leftHeld:true,aimScreen:aim(w,660)});
  tick(w,12,{leftHeld:true,aimScreen:aim(w,660)});
  expect(w.player.mags.mp5).toBe(27);
  expect(w.inventory.getCount('ammo_45')).toBe(16);
  expect(w.player.mags.pistol).toBe(8);
  expect(Math.hypot(w.projectiles[0].vx,w.projectiles[0].vy)).toBeCloseTo(8280);
});
