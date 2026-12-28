import { afterEach, expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { GameWorld } from '../src/core/world';
import type { SoundEngine } from '../src/engine/audio';
import { nightBag } from '../src/firstNight/nightBag';
import { NIGHT_ITEM_NAMES } from '../src/firstNight/pickupReceipt';
import { FirstNightWorld } from '../src/firstNight/world';
import { mountBag, type BagModel } from '../src/ui/bag';
import { classicBag } from '../src/ui/classicBag';

afterEach(() => vi.unstubAllGlobals());

// Exercise the real bag render and handlers in Node. No layout engine or browser.
function panel(read:()=>BagModel) {
  let keydown: (e:Partial<KeyboardEvent>)=>void;
  const pane = { scrollTop:0, querySelector:()=>null };
  const shell = {
    innerHTML:'', setAttribute() {}, focus() {},
    querySelector:(selector:string)=>selector === '.bag-grid' ? pane : null,
    onclick: (_event:unknown)=>{},
  };
  vi.stubGlobal('document',{createElement:()=>shell});
  vi.stubGlobal('window',{addEventListener:(_:string,fn:typeof keydown)=>{keydown=fn;}});
  vi.stubGlobal('MutationObserver',class { observe() {} });
  mountBag({replaceChildren(){},contains:()=>true} as unknown as HTMLElement,read,()=>{});
  return {
    html:()=>shell.innerHTML,
    dots:()=>Array.from(shell.innerHTML.matchAll(/data-group="(\w+)"[^>]* data-unread/g),m=>m[1]),
    cells:()=>shell.innerHTML.match(/bag-cell filled unread/g)?.length ?? 0,
    click:(dataset:Record<string,string>)=>shell.onclick({
      target:{closest:()=>({dataset})}, stopPropagation(){}, detail:1,
    }),
    key:(code:string)=>keydown({code,preventDefault(){},stopImmediatePropagation(){}}),
  };
}

it('tracks unread categories across filters until the last matching item is read',()=>{
  const w = new FirstNightWorld(new MemoryStorage());
  w.night.food = 2;
  w.inventory.addItem('medicine',3);
  w.inventory.addItem('material',5);
  w.player.hp = 40;
  w.night.unreadItems = ['food','medicine','material','wood']; // exhausted wood has no cell
  const ui = panel(()=>nightBag(w));
  expect(ui.html()).toContain('data-group="all" aria-label="全部" aria-pressed="true"');
  expect(ui.dots()).toEqual(['supply','material']);
  expect(ui.cells()).toBe(3);
  ui.key('KeyQ');
  expect(ui.cells()).toBe(1);
  ui.key('KeyE');
  ui.click({group:'supply'});
  ui.key('ArrowRight');
  expect(ui.html()).toContain('恢复 45 点生命。');
  expect(ui.html()).toContain('治疗</button>');
  expect(ui.cells()).toBe(2);
  ui.key('Space');
  expect(ui.cells()).toBe(1);
  expect(ui.dots()).toEqual(['supply','material']);
  ui.click({slot:'0'});
  expect(ui.cells()).toBe(0);
  expect(ui.dots()).toEqual(['material']);
  ui.click({group:'material'});
  expect(ui.html()).toContain('木工包等容器里的零件，目前只能留存。');
  ui.key('Enter');
  expect(ui.dots()).toEqual([]);
  expect(w.night.food).toBe(2);
  expect(w.inventory.getCount('medicine')).toBe(3);
  expect(w.inventory.getCount('material')).toBe(5);
  expect(w.player.hp).toBe(40);
  ui.click({group:'supply'});
  ui.key('ArrowRight');
  ui.key('Enter');
  expect(w.inventory.getCount('medicine')).toBe(2);
  expect(w.player.hp).toBe(85);
});

it('relights the same stack for a work bag and a room cache, without marking legacy supplies',()=>{
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(1);
  w.inventory.addItem('material',50);
  delete w.night.unreadItems;
  expect(panel(()=>nightBag(w)).dots()).toEqual([]);
  for (const source of ['木工包','应急箱']) {
    const z = Object.values(w.zones).find(zone=>zone.objects.some(o=>
      o.label===source && o.items?.[0].id==='material'))!;
    const o = z.objects.find(o=>o.label===source)!;
    const before = w.inventory.getCount('material');
    w.enterZoneImmediate(z.id,o.x,o.z,o.alt);
    expect(w.tryInteract()).toBe(true);
    const ui = panel(()=>nightBag(w));
    expect(ui.dots()).toEqual(['material']);
    expect(ui.cells()).toBe(1);
    expect(ui.html()).toContain(NIGHT_ITEM_NAMES.material+' ×'+(before+o.items![0].count));
    ui.click({slot:'0'});
    expect(ui.dots()).toEqual([]);
  }
});

it('does not equip on Space or add category markers to the prototype',()=>{
  const w = new FirstNightWorld(new MemoryStorage());
  w.night.weapons=['pistol'];
  w.night.hasCoat=true;
  w.inventory.addItem('ammo_45',12);
  w.night.unreadItems=['pistol','coat','ammo_45'];
  const ui = panel(()=>nightBag(w));
  expect(ui.dots()).toEqual(['weapon','armor','ammo']);
  ui.key('Space');
  expect(w.player.unarmed).toBe(true);
  expect(ui.dots()).toEqual(['armor','ammo']);
  const classic = new GameWorld(new MemoryStorage());
  const original = panel(()=>classicBag(classic,{} as SoundEngine));
  expect(original.html()).toContain('bag-cell filled');
  expect(original.dots()).toEqual([]);
});
