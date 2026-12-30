import { afterEach, expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { GameWorld } from '../src/core/world';
import { InputManager } from '../src/engine/input';
import { GameSettings, settings } from '../src/engine/settings';
import type { SoundEngine } from '../src/engine/audio';
import { FirstNightWorld } from '../src/firstNight/world';
import { openSettings } from '../src/ui/settingsDialog';

afterEach(()=>{
  settings.backpackOnly=false;
  settings.resetKeys();
  vi.unstubAllGlobals();
});

it.each([true,false])('keeps item hotkeys exclusive to prototype (night=%s)',night=>{
  const w=night ? new FirstNightWorld(new MemoryStorage()) : new GameWorld(new MemoryStorage());
  const win=new EventTarget();
  vi.stubGlobal('window',win);
  vi.stubGlobal('localStorage',new MemoryStorage());
  vi.stubGlobal('document',{querySelector:()=>null});
  vi.stubGlobal('HTMLInputElement',class {});
  vi.stubGlobal('HTMLTextAreaElement',class {});
  const input=new InputManager();
  input.attach(Object.assign(new EventTarget(),{getBoundingClientRect:()=>null}) as unknown as HTMLCanvasElement);
  const tab=vi.fn();
  input.onToggleInventory=tab;
  const send=(code:string,repeat=false,type='keydown')=>win.dispatchEvent(Object.assign(new Event(type),{code,repeat}));
  w.inventory.addItem('medicine',3);
  w.inventory.addItem('grenade',3);
  if(w instanceof FirstNightWorld) w.night.food=2;
  const tick=()=>w.step(1/60,input.sampleAndReset());
  for(const remapped of [false,true]){
    settings.backpackOnly=false;
    if(remapped){
      expect(settings.bind('KeyQ','KeyG')).toBe('');
      expect(settings.bind('KeyH','KeyT')).toBe('');
    }
    settings.backpackOnly=night;
    const codes=remapped?['KeyG','KeyT']:['KeyQ','KeyH'];
    const counts=()=>['grenade','medicine'].map(id=>w.inventory.getCount(id));
    const before=counts();
    w.player.hp=20;
    for(const code of codes) send(code);
    tick();
    for(let i=0;i<20;i++){
      for(const code of codes) send(code,true);
      tick();
    }
    for(const code of codes) send(code,false,'keyup');
    expect(counts()).toEqual(before.map(n=>night?n:n-1));
    if(w instanceof FirstNightWorld) expect(w.night.food).toBe(2);
    if(night) expect(w.projectiles.some(p=>p.kind==='grenade')).toBe(false);
    expect(settings.resolve(codes[0])).toBe('KeyQ');
    expect(settings.resolve('KeyE')).toBe('KeyE');
  }
  send('Tab');
  expect(tab).toHaveBeenCalledOnce();
  send('KeyI');
  expect(tab).toHaveBeenCalledTimes(2);
  expect(settings.bind('KeyI','KeyU')).toBe('');
  send('KeyI');
  expect(tab).toHaveBeenCalledTimes(2);
  send('KeyU');
  send('Tab');
  expect(tab).toHaveBeenCalledTimes(4);
});

it('keeps hidden legacy mappings intact through night settings changes and reset',()=>{
  vi.stubGlobal('localStorage',new MemoryStorage());
  settings.bind('KeyE','KeyB');
  settings.bind('KeyQ','KeyE');
  settings.bind('KeyH','KeyT');
  settings.backpackOnly=true;
  expect(settings.bind('KeyQ','KeyG')).not.toBe('');
  expect(settings.bind('KeyH','KeyK')).not.toBe('');
  expect(settings.bind('KeyM','KeyT')).not.toContain('急救');
  expect(settings.bind('KeyM','KeyT')).not.toBe('');
  expect(settings.bind('KeyM','KeyQ')).toBe('');
  settings.resetKeys();
  const legacy=new GameSettings();
  expect(legacy.resolve('KeyE')).toBe('KeyQ');
  expect(legacy.resolve('KeyT')).toBe('KeyH');
  expect(legacy.resolve('KeyB')).toBe('KeyE');
  expect(legacy.resolve('KeyM')).toBe('KeyM');
  expect(legacy.bind('KeyH','KeyG')).toBe('');
});

it('filters only the retired actions from the first-night dialog',()=>{
  vi.stubGlobal('localStorage',new MemoryStorage());
  const node={setAttribute(){}};
  const dialog={innerHTML:'',setAttribute(){},querySelector:()=>node,querySelectorAll:()=>[],showModal(){}};
  vi.stubGlobal('document',{body:{append(){}},createElement:()=>dialog});
  for(const night of [true,false]){
    settings.backpackOnly=night;
    openSettings({unlock(){},play(){}} as unknown as SoundEngine,()=>{});
    for(const id of ['KeyQ','KeyH']) expect(dialog.innerHTML.includes('data-action="'+id+'"')).toBe(!night);
    expect(dialog.innerHTML).toContain('Tab 打开背包');
    expect(dialog.innerHTML).toContain('data-action="KeyI">背包备用键');
    for(const id of ['KeyE','KeyI','KeyR']) expect(dialog.innerHTML).toContain('data-action="'+id+'"');
  }
});
