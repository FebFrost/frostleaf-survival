import {expect,it} from 'vitest';
import {MemoryStorage} from '../src/core/save';
import {InputManager} from '../src/engine/input';
import {FirstNightWorld} from '../src/firstNight/world';
import {assignGear,equippedGear,gearSlots} from '../src/firstNight/combat';
import {SNOW_ID} from '../src/firstNight/contracts';

const room = SNOW_ID+'_room', other = 'fn_woods_room';
const idle = new InputManager().sampleAndReset();
function session() {
  const storage = new MemoryStorage();
  const w = new FirstNightWorld(storage);
  w.startNew(1217);
  w.night.stage='home';
  for (const id of ['boards','gap','meds','food','pistol','near','far','ordnance','power','coat','warmed'])
    w.night.flags['fn_'+id]=true;
  function at(kind:'home'|'bed'|'hearth',zone=room) {
    const o=w.zones[zone].objects.find(item=>item.kind===kind)!;
    w.enterZoneImmediate(zone,o.x,o.z);
    return o;
  }
  function press() { w.step(.05,{...idle,interactJustPressed:true}); }
  function tick(frames:number) { for(let i=0;i<frames;i++) w.step(.05,idle); }
  return {w,storage,at,press,tick};
}

it.each([room,'fn_siding_room',other])('rests directly below the pillow in %s before and after food pickup',id=>{
  const {w,at,press,tick}=session();
  const pillow=(x=80,z=554)=>w.enterZoneImmediate(id,x,z);
  const prompt=()=>w.getActiveInteractPrompt()?.id;
  pillow();
  expect(prompt()).toBe(id+'_cache_840');
  at('home',id);
  press();
  expect(w.night.home?.zoneId).toBe(id);
  pillow();
  expect(prompt()).toBe(id+'_bed');
  tick(1);
  expect(w.night.flags[id+'_cache_840']).toBe(true);
  for (const [x,z] of [[80,554],[80.18,560],[80,570],[152,554]]) {
    pillow(x,z);
    expect(prompt()).toBe(id+'_bed');
  }
  pillow(228,554);
  expect(prompt()).not.toBe(id+'_bed');
  pillow(306,527);
  expect(prompt()).toBe(id+'_home');
  pillow();
  press();
  expect(w.sleepPhase).toBe('fade_out');
  tick(12);
  expect(w.night.flags.fn_rested).toBe(true);
  expect(w.getClockString()).toBe('06:00');
});

it('only the current home bed starts sleep, with grounded contact and a separate key press',()=>{
  const {w,at,press}=session();
  at('bed');
  press();
  expect(w.night.home).toBeNull();
  expect(w.sleeping).toBe(false);
  const terminal=at('home');
  press();
  expect(w.night.home).toMatchObject({zoneId:room,x:terminal.x,z:terminal.z});
  expect(w.objective).toBe('到床边休息至清晨');
  press();
  expect(w.sleeping).toBe(false);
  expect(w.getActiveInteractPrompt()?.sublabel).toBe('已设为家');
  at('hearth');
  expect(w.hint).toBe('走到床边 · [E] 休息至清晨 (12/13)');
  at('bed',other);
  press();
  expect(w.sleeping).toBe(false);
  at('home',other);
  press();
  expect(w.night.home?.zoneId).toBe(other);
  at('bed');
  press();
  expect(w.sleeping).toBe(false);
  const bed=at('bed',other);
  w.player.onGround=false;
  expect(w.tryInteract()).toBe(false);
  w.player.onGround=true;
  w.player.x=bed.x+bed.radius!+1;
  expect(w.tryInteract()).toBe(false);
  at('bed',other);
  press();
  expect(w.sleepPhase).toBe('fade_out');
});

it('keeps the return cue across zones and loads, commits exactly at blackout and retains the terminal anchor',()=>{
  const {w,at,press,tick}=session();
  at('home');
  press();
  const anchor={...w.night.home};
  for(const zone of ['fn_woods','fn_camp','fn_timber',room+'_loft',other]) {
    w.enterZoneImmediate(zone,440,w.zones[zone].floorY);
    expect(w.hint).toBe('返回守林人木屋，在床上休息至清晨 (12/13)');
    expect(w.objective).toBe('回家上床休息');
  }
  expect(w.saveManual()).toBe(true);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.hint).toContain('返回守林人木屋');
  expect(w.objective).toBe('回家上床休息');
  at('bed');
  press();
  tick(11);
  expect(w.night.flags.fn_rested).toBeFalsy();
  expect(w.hint).toBe('');
  expect(w.dayCount).toBe(1);
  tick(1);
  expect(w.sleepPhase).toBe('black');
  expect(w.night.flags.fn_rested).toBe(true);
  expect(w.continueGame('auto')).toBe(true);
  expect(w.night.home).toEqual(anchor);
  expect(w.night.flags.fn_rested).toBe(true);
  expect(w.sleeping).toBe(false);
  expect(w.dayCount).toBe(2);
  expect(w.getClockString()).toBe('06:00');
  expect(w.hint).not.toContain('/13)');
  expect(w.getActiveInteractPrompt()?.id).toBe(room+'_bed');
});

it('distinguishes a new natural dawn from a completed legacy save with no bed flag',()=>{
  const {w,storage,at,press,tick}=session();
  w.night.clockMinutes=1439.999;
  at('home');
  press();
  expect(w.night.completed).toBe(true);
  expect(w.objective).toBe('到床边休息至清晨');
  expect(w.continueGame('auto')).toBe(true);
  expect(w.objective).toBe('到床边休息至清晨');
  expect(w.hint).toContain('休息至清晨 (12/13)');
  const key='frostleaf.first-night.v1.auto';
  const old=JSON.parse(storage.getItem(key)!);
  delete old.night.flags.fn_rested;
  at('bed');
  press();
  tick(28);
  expect(w.dayCount).toBe(3);
  expect(w.objective).toBe('第一夜完成 · 天亮了');
  expect(w.night.flags.fn_rested).toBe(true);
  expect(w.drainEvents().some(e=>e.payload?.name==='level_up')).toBe(false);
  storage.setItem(key,JSON.stringify(old));
  expect(w.continueGame('auto')).toBe(true);
  expect(w.hint).toBe('已度过第一夜 · 可继续探索');
  expect(w.objective).toBe('第一夜完成 · 天亮了');
  expect(w.tryInteract()).toBe(false);
});

it('uses the same grounded, unobstructed reach for direct calls and automatic claims',()=>{
  const {w,tick}=session();
  w.enterZoneImmediate('fn_woods',990,560);
  const loot={kind:'loot' as const,id:'reach',label:'木材',x:w.player.x+61,z:560,alt:0,items:[{id:'wood' as const,count:1}]};
  w.getZone().objects.push(loot);
  tick(1);
  expect(w.night.wood).toBe(0);
  expect(w.night.flags.reach).toBeFalsy();
  expect(w.tryInteract()).toBe(false);
  expect(w.night.wood).toBe(0);
  loot.x=w.player.x+60;
  expect(w.getActiveInteractPrompt()?.id).toBe(loot.id);
  loot.x=1038;
  loot.alt=12;
  expect(w.tryInteract()).toBe(false);
  loot.alt=0;
  w.player.onGround=false;
  expect(w.tryInteract()).toBe(false);
  w.player.onGround=true;
  w.getZone().objects.push({kind:'barrier',id:'wall',label:'wall',x:1016,z:560,width:4,height:140,hp:1});
  tick(1);
  expect(w.tryInteract()).toBe(false);
  expect(w.night.wood).toBe(0);
  w.hitObject('wall',1);
  expect(w.getActiveInteractPrompt()?.sublabel).toBe('自动拾取');
  expect(w.tryInteract()).toBe(true);
  tick(2);
  expect(w.night.wood).toBe(1);
  expect(w.drainEvents().filter(e=>e.payload?.name==='pickup')).toHaveLength(1);
});

it.each(['pistol','grenade'] as const)('collects a weapon without interrupting a live %s attack',weapon=>{
  const {w}=session();
  w.enterZoneImmediate('fn_woods',990,560);
  if(weapon==='grenade') w.inventory.addItem('grenade',2);
  else { w.night.weapons.push(weapon); w.player.mags.pistol=6; }
  expect(assignGear(w,2,weapon)).toBe(true);
  w.getZone().objects.push({kind:'loot',id:'sample',x:990,z:560,label:'手斧',items:[{id:'axe',count:1}]});
  w.step(1/60,{...idle,leftClickJustPressed:true,leftHeld:true,aimScreen:{x:800,y:300}});
  expect(w.night.flags.sample).toBe(true);
  expect(gearSlots(w)).toContain('axe');
  expect(equippedGear(w)).toBe(weapon);
  expect(w.player.attackCooldown).toBeGreaterThan(0);
  if(weapon==='grenade') expect(w.player.actionPose?.kind).toBe('throw');
  else {
    expect(w.player.mags.pistol).toBe(5);
    expect(w.player.aiming).toBe(true);
    expect(w.player.actionPose).toBeUndefined();
  }
});
