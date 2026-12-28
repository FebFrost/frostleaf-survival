import { afterEach, expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import type { NightObject } from '../src/firstNight/contracts';
import { nightBag } from '../src/firstNight/nightBag';
import { NIGHT_ITEM_NAMES } from '../src/firstNight/pickupReceipt';
import { FirstNightWorld } from '../src/firstNight/world';

afterEach(()=>vi.unstubAllGlobals());
const start = 'fn_snow_start';
const loft = 'fn_snow_start_room_loft';

function session(seed=1217) {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(seed);
  // Node-only input targets. Exercise the configured E and Tab bindings.
  const input = new InputManager();
  const events = new EventTarget();
  vi.stubGlobal('window',events);
  vi.stubGlobal('document',{querySelector:()=>null});
  vi.stubGlobal('HTMLInputElement',class {});
  vi.stubGlobal('HTMLTextAreaElement',class {});
  input.attach(Object.assign(new EventTarget(),{getBoundingClientRect:()=>null}) as unknown as HTMLCanvasElement);
  function press(code:string) {
    for (const type of ['keydown','keyup']) events.dispatchEvent(Object.assign(new Event(type),{code}));
  }
  const find = (zone:string,label:string) => w.zones[zone].objects.find(o=>o.label===label)!;
  function bag(id:string) {
    let items: ReturnType<typeof nightBag>['items'] = [];
    input.onToggleInventory = () => { items = nightBag(w).items; };
    press('Tab');
    return items.find(item=>item?.id===id);
  }
  const receipts:unknown[] = [];
  function take(zone:string,o:NightObject) {
    w.enterZoneImmediate(zone,o.x,o.z,o.alt);
    expect(w.getActiveInteractPrompt()?.id).toBe(o.id);
    w.drainEvents();
    press('KeyE');
    w.step(1/60,input.sampleAndReset());
    const toasts = w.drainEvents().filter(e=>e.type==='toast');
    receipts.push(...toasts.map(e=>e.payload?.itemChanges));
    for (const e of toasts) if (e.payload?.itemChanges) expect(e.payload.source).toBe(o.label);
    return toasts.map(e=>e.payload?.text);
  }
  return {w,find,bag,take,receipts};
}

it('reports the actual carpentry and loft contents and restores the Tab stack and unread state',()=>{
  const variants = new Set<string>();
  for (const seed of [1217,8429,8430,1,2,3,4]) {
    const {w,find,bag,take,receipts} = session(seed);
    const pack = find(start,'木工包');
    const count = pack.items![0].count;
    const packText = take(start,pack);
    expect(packText).toEqual(['木工包 · 废金属材料 +'+count]);
    expect(bag('material')).toMatchObject({name:'废金属材料',count,onRead:expect.any(Function)});
    bag('material')!.onRead!();
    expect(bag('material')?.onRead).toBeUndefined();
    const box = find(loft,'应急箱');
    const id = box.items![0].id;
    variants.add(id);
    const name = id==='material' ? '废金属材料' : '急救包';
    const total = id==='material' ? count+2 : 2;
    const boxText = take(loft,box);
    expect(boxText).toEqual(['应急箱 · '+name+' +2']);
    expect(receipts).toEqual([[{id:'material',delta:count}],[{id,delta:2}]]);
    expect(bag(id)).toMatchObject({name,count:total,onRead:expect.any(Function)});
    expect(w.saveManual()).toBe(true);
    w.startNew(42);
    expect(w.continueGame('manual')).toBe(true);
    expect(bag(id)).toMatchObject({name,count:total,onRead:expect.any(Function)});
    expect(w.night.flags[pack.id] && w.night.flags[box.id]).toBe(true);
    expect(w.tryInteract()).toBe(false);
    if (variants.size===2) break;
  }
  expect(variants).toEqual(new Set(['medicine','material']));
});

it('rejects a full bag atomically and lists all transferred contents once when space opens',()=>{
  const {w,find,take,bag,receipts} = session();
  const box = find('fn_works','检修补给箱');
  w.inventory.addItem('ammo_45',100000);
  expect(take('fn_works',box)).toEqual(['背包已满']);
  expect(w.night.flags[box.id]).toBeFalsy();
  expect(w.night.unreadItems).toBeUndefined();
  expect(bag('food')).toBeUndefined();
  w.inventory.slots[0] = w.inventory.slots[1] = null;
  expect(take('fn_works',box)).toEqual(['检修补给箱 · 步枪弹 +24、急救包 +1、口粮 +2']);
  expect(receipts).toEqual([undefined,[{id:'ammo_9mm',delta:24},{id:'medicine',delta:1},{id:'food',delta:2}]]);
  expect(nightBag(w).items.filter(i=>i?.onRead).map(i=>i?.name).sort()).toEqual(['步枪弹','急救包','口粮'].sort());
});

it('does not claim another copy of a unique item or mark it as new',()=>{
  const {w,find,take,bag,receipts} = session();
  w.night.weapons.push('pistol');
  w.night.hasCoat = true;
  expect(take('fn_range',find('fn_range','手枪与手枪弹'))).toEqual(['手枪已持有、手枪弹 +16']);
  expect(take('fn_crossing',find('fn_crossing','巡路人的防寒衣'))).toEqual(['巡路人的防寒衣 · 防寒衣已持有']);
  expect(w.night.unreadItems).toEqual(['ammo_45']);
  expect(receipts).toEqual([[{id:'ammo_45',delta:16}],undefined]);
  expect(bag('pistol')?.count).toBe(1);
  expect(bag('coat')?.count).toBe(1);
});

it('combines repeated quantities and avoids repeating the count in a wood label',()=>{
  const {w,take,receipts} = session();
  const loot:NightObject = {id:'bundle',kind:'loot',label:'木材 ×2',x:300,z:565,
    items:[{id:'wood',count:1},{id:'wood',count:1}]};
  w.zones[start].objects.push(loot);
  expect(take(start,loot)).toEqual(['木材 +2']);
  expect(receipts).toEqual([[{id:'wood',delta:2}]]);
  expect(w.night.wood).toBe(2);
});

it('matches every pickup name to the actual Tab model',()=>{
  const {w,take} = session();
  const loot:NightObject = {id:'all',kind:'loot',label:'物资',x:300,z:565,
    items:Object.keys(NIGHT_ITEM_NAMES).map(id=>({id:id as keyof typeof NIGHT_ITEM_NAMES,count:1}))};
  w.zones[start].objects.push(loot);
  expect(take(start,loot)).toHaveLength(1);
  const names = Object.fromEntries(nightBag(w).items.flatMap(item=>item ? [[item.id,item.name]] : []));
  expect(names).toEqual(NIGHT_ITEM_NAMES);
});
