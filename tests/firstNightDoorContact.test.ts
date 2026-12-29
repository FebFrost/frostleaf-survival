import { expect, it } from 'vitest';
import { GameWorld, type InputSnapshot } from '../src/core/world';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { FirstNightWorld } from '../src/firstNight/world';
import { SNOW_SAMPLES } from '../src/firstNight/snow';
import { assignHand, equipWeapon, switchNightWeapon } from '../src/firstNight/combat';

const idle = new InputManager().sampleAndReset();
const hall = 'fn_tutorial';
function frames(w: GameWorld, count: number, patch: Partial<InputSnapshot> = {}, fps = 60) {
  for (let i=0;i<count;i++) w.step(1/fps, {...idle,...patch});
}

it('automatically collects the medical kit at its original 50-unit depth boundary',()=>{
  const w=new FirstNightWorld(new MemoryStorage());
  const loot=w.getZone(hall).objects.find(o=>o.id==='fn_meds')!;
  w.enterZoneImmediate(hall,loot.x,loot.z+50.01);
  frames(w,1);
  expect(w.inventory.getCount('medicine')).toBe(0);
  w.enterZoneImmediate(hall,loot.x,loot.z+50);
  frames(w,1);
  expect(w.night.flags.fn_meds).toBe(true);
  expect(w.inventory.getCount('medicine')).toBe(2);
  frames(w,30);
  expect(w.inventory.getCount('medicine')).toBe(2);
});

it.each(SNOW_SAMPLES)('checks the actual sill, prompt, E and transition for every wall door in seed $seed', ({seed}) => {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(seed);
  w.night.stage='home';
  let doors=0;
  for(const zone of Object.values(w.zones)) for(const door of zone.exits) {
    if(door.kind!=='door') continue;
    doors++;
    const z=door.z!;
    expect([zone.zMin,zone.zMax],door.id).toContain(z);
    const dir=z===zone.zMin ? 1 : -1;
    for(const id of door.requires ?? []) w.night.flags[id]=true;
    // Check both jambs at the sill and the inner edge of the Z band.
    const half = (zone.zoneType==='outdoor' ? 35 : door.width/2) * w.getDepthScale(z,zone);
    for(const side of [-1,1]) for(const depth of [z,z+dir*30]) {
      w.enterZoneImmediate(zone.id,door.x+side*(half+0.1),depth);
      expect(w.getActiveInteractPrompt()?.id,door.id).not.toBe(door.id);
      frames(w,1,{interactJustPressed:true});
      expect(w.transitionState,door.id).toBe('none');
      w.enterZoneImmediate(zone.id,door.x+side*(half-0.1),depth);
      expect(w.getActiveInteractPrompt()?.id,door.id).toBe(door.id);
    }
    for(const depth of [z+dir*30.01,(zone.zMin+zone.zMax)/2,z===zone.zMin?zone.zMax:zone.zMin]) {
      w.enterZoneImmediate(zone.id,door.x,depth);
      expect(w.getActiveInteractPrompt()?.id,door.id).not.toBe(door.id);
      frames(w,1,{interactJustPressed:true});
      expect(w.transitionState,door.id).toBe('none');
    }
    for(const depth of [z+dir*30,z]) {
      w.enterZoneImmediate(zone.id,door.x,depth);
      expect(w.getActiveInteractPrompt(),door.id).toMatchObject({kind:'exit',id:door.id,z,y:z-(door.alt??0)});
      frames(w,1,{interactJustPressed:true});
      expect(w.transitionState,door.id).toBe('fade_out');
      frames(w,40);
      expect(w.currentZoneId,door.id).toBe(door.targetZone);
    }
  }
  expect(doors).toBeGreaterThan(5);
  console.log({seed,doors});
});

it('mirrors the 30-unit contact band at the lower wall and respects missing keys',()=>{
  const w=new FirstNightWorld(new MemoryStorage());
  const z=w.getZone(), door=z.exits[0];
  door.z=z.zMax;
  for(const side of [-1,1]) {
    w.enterZoneImmediate(hall,door.x+side*64,z.zMax);
    expect(w.getActiveInteractPrompt()?.id).toBe(door.id);
    w.enterZoneImmediate(hall,door.x+side*65,z.zMax);
    expect(w.getActiveInteractPrompt()).toBeNull();
  }
  w.enterZoneImmediate(hall,door.x,z.zMax-31);
  expect(w.getActiveInteractPrompt()).toBeNull();
  expect(w.tryInteract()).toBe(false);
  w.enterZoneImmediate(hall,door.x,z.zMax-30);
  expect(w.getActiveInteractPrompt()?.id).toBe(door.id);
  expect(w.tryInteract()).toBe(false);
  for(const id of door.requires ?? []) w.night.flags[id]=true;
  expect(w.tryInteract()).toBe(true);
});

it('leaves ordinary floor items, hatches, stairs, edge exits and prototype doors at their original ranges',()=>{
  const w=new FirstNightWorld(new MemoryStorage());
  const zone=w.getZone(), door=zone.exits[0];
  const loot=zone.objects.find(o=>o.id==='fn_meds')!;
  w.enterZoneImmediate(hall,loot.x,loot.z+50);
  expect(w.getActiveInteractPrompt()?.id).toBe(loot.id);
  expect(w.tryInteract()).toBe(true);
  for(const kind of ['hatch','stairs_down','stairs_up','edge'] as const) {
    door.kind=kind;
    door.z=zone.zMin+12;
    w.enterZoneImmediate(hall,door.x+80,kind==='edge'?zone.zMax:door.z+58);
    expect(w.getActiveInteractPrompt()?.id).toBe(door.id);
  }
  const old=new GameWorld(new MemoryStorage());
  const legacy=old.getZone();
  const exit={...door,id:'test_legacy',kind:'door' as const,x:300,z:legacy.zMin};
  const fixture={...legacy,exits:[exit],lootNodes:[],stations:[]};
  old.getZone=()=>fixture;
  old.player.x=exit.x+80;
  old.player.z=exit.z+58;
  expect(old.getActiveInteractPrompt()?.id).toBe(exit.id);
  old.player.z++;
  expect(old.getActiveInteractPrompt()).toBeNull();
});

it.each([20,30,60,120])('blocks running jumps and diagonal bypass on all three lanes at %i Hz',fps=>{
  const w=new FirstNightWorld(new MemoryStorage());
  for(const z of [490,560,640]) {
    w.enterZoneImmediate(hall,390,z);
    const run={moveX:1,sprintHeld:true};
    frames(w,Math.round(fps*.34),run,fps);
    let peak=0;
    for(let i=0;i<fps;i++) {
      frames(w,1,{...run,jumpJustPressed:i===0},fps);
      peak=Math.max(peak,w.player.alt);
      expect(w.player.x).toBeLessThanOrEqual(578);
    }
    expect(peak).toBeGreaterThan(118);
    expect(peak).toBeLessThan(132);
    frames(w,fps*2,{...run,moveZ:z===640?1:-1},fps);
    expect(w.player.x).toBe(578);
  }
});

it('both blows connect from every integer depth and the whole lane opens after the second',()=>{
  const w=new FirstNightWorld(new MemoryStorage());
  for(let z=490;z<=640;z++) {
    delete w.night.flags.fn_boards;
    delete w.night.damage.fn_boards;
    w.enterZoneImmediate(hall,578,z);
    for(let blow=1;blow<=2;blow++) {
      frames(w,1,{leftClickJustPressed:true});
      frames(w,26);
      expect(w.night.damage.fn_boards,z.toString()).toBe(blow);
      expect(!!w.night.flags.fn_boards).toBe(blow===2);
    }
    frames(w,64,{moveX:1});
    expect(w.player.x).toBeGreaterThan(666);
    w.drainEvents();
  }
});

it.each([490,560,640])('blocks a fast shot at z=%i and consumes the breaking bullet',z=>{
  const w=new FirstNightWorld(new MemoryStorage());
  w.night.weapons.push('pistol');
  w.player.mags.pistol=8;
  equipWeapon(w,'pistol');
  for(const x of [450,578]) {
    delete w.night.flags.fn_boards;
    delete w.night.damage.fn_boards;
    w.enterZoneImmediate(hall,x,z);
    const aimScreen={x:(622-w.cameraX)*w.cameraZoom,y:(z-52-w.cameraY)*w.cameraZoom};
    frames(w,1,{leftClickJustPressed:true,aimScreen},20);
    expect(w.night.flags.fn_boards).toBe(true);
    expect(w.projectiles).toHaveLength(0);
    frames(w,20);
  }
});
it('rejects direct HUD hand, slot and wheel changes during a live fall and death, then unlocks at respawn',()=>{
  const w=new FirstNightWorld(new MemoryStorage());
  w.night.weapons.push('pistol','mp5');
  expect(assignHand(w,'main','pistol')).toBe(true);
  w.enterZoneImmediate(hall,1045,560);
  frames(w,2);
  expect(w.falling).toBe(true);
  const verifyLocked=()=>{
    expect(assignHand(w,'main','mp5')).toBe(false);
    expect(equipWeapon(w,null)).toBe(false);
    switchNightWeapon(w,{...idle,weaponSlotJustPressed:3});
    switchNightWeapon(w,{...idle,weaponWheelDelta:1});
    expect(w.player.hands).toEqual({main:'pistol',off:null});
    expect(w.player.weaponSlot).toBe(2);
    expect(w.isUnarmed()).toBe(false);
  };
  verifyLocked();
  frames(w,40);
  expect(w.player.dead).toBe(true);
  verifyLocked();
  frames(w,100);
  expect(w.player.dead).toBe(false);
  expect(w.player.x).toBe(850);
  expect(equipWeapon(w,'mp5')).toBe(true);
});

it('keeps the ration-side rear approach and the opposite jamb outside the unlocked range door',()=>{
  const w=new FirstNightWorld(new MemoryStorage());
  const door=w.getZone().exits[0];
  w.enterZoneImmediate(hall,door.x-84,520);
  expect(w.getActiveInteractPrompt()).toBeNull();
  expect(w.tryInteract()).toBe(false);
  w.enterZoneImmediate(hall,door.x-54,520);
  expect(w.getActiveInteractPrompt()?.id).toBe(door.id);
  expect(w.tryInteract()).toBe(false);
  expect(w.night.food).toBe(0);
  for(const id of door.requires ?? []) w.night.flags[id]=true;
  for(const x of [1452.77,1477,1587,1599]) {
    w.enterZoneImmediate(hall,x,490);
    expect(w.getActiveInteractPrompt()).toBeNull();
    expect(w.tryInteract()).toBe(false);
  }
  for(const x of [1478,1532,1586]) {
    w.enterZoneImmediate(hall,x,520);
    expect(w.getActiveInteractPrompt()?.id).toBe(door.id);
  }
});
