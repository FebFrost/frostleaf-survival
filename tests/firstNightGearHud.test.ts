import { afterEach, expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { GameWorld } from '../src/core/world';
import { settings } from '../src/engine/settings';
import { InputManager } from '../src/engine/input';
import { assignGear, equippedGear, gearSlots } from '../src/firstNight/combat';
import { nightDock } from '../src/firstNight/hudExtras';
import { FirstNightWorld } from '../src/firstNight/world';
import { HudController } from '../src/ui/hud';

afterEach(()=>{ settings.resetKeys(); vi.unstubAllGlobals(); });

class NodeStub extends EventTarget {
  children:NodeStub[]=[];
  alt='';
  src='';
  innerHTML='';
  append(child:NodeStub){ this.children.push(child); }
  cloneNode(){ return Object.assign(new NodeStub(),{alt:this.alt,src:this.src,innerHTML:this.innerHTML}); }
}

// Exercise the HUD diff, event handlers and icons without a layout engine.
function mount(world:GameWorld) {
  vi.stubGlobal('document',{createElement:()=>new NodeStub()});
  const gauge={
    classList:{toggle(){},contains:()=>false},querySelector:()=>({}),setAttribute(){},
    style:{getPropertyValue:()=>'',setProperty(){}},
  };
  let left:NodeStub,right:NodeStub,active:NodeStub,stage:NodeStub,html='';
  const root={
    classList:{toggle(){}},
    set innerHTML(content:string){
      html=content;
      left=new NodeStub(); right=new NodeStub(); active=new NodeStub(); stage=new NodeStub();
    },
    querySelectorAll:()=>[left,right],
    querySelector:(q:string)=>({
      '.night-thermo':gauge,'.active-weapon-icon-wrap':active,'.weapon-carousel-stage':stage,
      '#active-weapon-dock':stage,'.night-clock':{},'.night-countdown':{},
    } as Record<string,unknown>)[q]??null,
  };
  const hud:HudController=Object.assign(Object.create(HudController.prototype),{
    firstNight:'night' in world?world:null,world,hudRoot:root,unreadQuestIds:new Set(),
    sound:{muted:false,play(){}},worksGuide:{bind(){},update(){}},hudTickAcc:0,titleOpen:false,activeModal:null,
    weaponIcon:(id:string)=>Object.assign(new NodeStub(),{src:id}),
  });
  hud.forceHudRefresh();
  return {
    hud,
    refresh(){ hud.update(.1); },
    html:()=>html,
    icon:()=>active.children[0],
    previews:()=>[left.children[0],right.children[0]],
    click:(dir:number)=>(dir<0?left:right).dispatchEvent(new Event('click')),
    wheel:(deltaY:number)=>stage.dispatchEvent(Object.assign(new Event('wheel'),{deltaY})),
  };
}

it('renders a grenade stack in a rebound slot and returns to fists when spent',()=>{
  const w=new FirstNightWorld(new MemoryStorage());
  vi.stubGlobal('localStorage',new MemoryStorage());
  settings.bind('Digit3','KeyX');
  w.inventory.addItem('grenade',2);
  expect(assignGear(w,3,'grenade')).toBe(true);
  const ui=mount(w);
  expect(ui.icon()).toMatchObject({alt:'手榴弹',src:'./assets/ui/grenade.png'});
  expect(ui.html()).toContain('3·X');
  expect(ui.html()).toContain('×2');
  expect(ui.html()).not.toMatch(/手斧|弹匣|主手|副手|ammo-mag|ammo-pip|btn-quick/);
  expect(w.throwGrenade()).toBe(true);
  ui.refresh();
  expect(ui.html()).toContain('×1');
  w.player.attackCooldown=0;
  expect(w.throwGrenade()).toBe(true);
  ui.refresh();
  expect(ui.html()).toContain('night-unarmed');
  expect(ui.html()).not.toMatch(/night-stock|night-cycle/);
  expect(ui.icon().innerHTML).toContain('徒手');
  expect(gearSlots(w)[2]).toBeNull();
});

it('follows the slot cycle for both side buttons and wheel, including swaps, gaps and fists',()=>{
  const w=new FirstNightWorld(new MemoryStorage());
  w.night.weapons=['pistol','mp5','axe','crowbar'];
  w.inventory.addItem('grenade',1);
  assignGear(w,4,'pistol');
  assignGear(w,1,'mp5');
  assignGear(w,2,'grenade');
  assignGear(w,1,'pistol');
  expect(gearSlots(w)).toEqual(['pistol','grenade',null,'mp5']);
  const ui=mount(w);
  expect(ui.icon().alt).toBe('手枪');
  expect(ui.html()).toContain('手枪弹');
  expect(ui.html()).toContain('active-slot-num">1<');
  expect(ui.previews()[1].alt).toBe('手榴弹');
  ui.click(1);
  ui.refresh();
  expect(ui.icon().alt).toBe('手榴弹');
  w.player.aiming=true;
  ui.click(-1);
  expect(equippedGear(w)).toBe('grenade');
  w.player.aiming=false;
  ui.click(-1);
  expect(equippedGear(w)).toBe('pistol');
  ui.click(1);
  ui.wheel(100);
  ui.refresh();
  expect(ui.icon().alt).toBe('步枪');
  expect(ui.html()).toContain('步枪弹');
  expect(ui.html()).toContain('active-slot-num">4<');
  ui.click(1);
  ui.refresh();
  expect(equippedGear(w)).toBeNull();
  expect(nightDock(w).slotLabel).toBe('');
  ui.click(-1);
  ui.refresh();
  expect(equippedGear(w)).toBe('mp5');
  ui.hud.activeModal='pause';
  ui.wheel(-1);
  ui.click(-1);
  expect(equippedGear(w)).toBe('mp5');
});

it('preserves the prototype dock and fixed-slot wheel',()=>{
  const w=new GameWorld(new MemoryStorage());
  w.player.weaponSlot=1;
  const ui=mount(w);
  expect(ui.html()).toContain('btn-quick-grenade');
  expect(ui.html()).not.toContain('night-cycle');
  ui.wheel(1);
  expect(w.player.weaponSlot).toBe(2);
});

it('keeps an empty slot distinct from wheel-selected fists and follows remapped number keys',()=>{
  const w=new FirstNightWorld(new MemoryStorage());
  vi.stubGlobal('localStorage',new MemoryStorage());
  const win=new EventTarget();
  vi.stubGlobal('window',win);
  vi.stubGlobal('HTMLInputElement',class {});
  vi.stubGlobal('HTMLTextAreaElement',class {});
  const input=new InputManager();
  input.attach(Object.assign(new EventTarget(),{getBoundingClientRect:()=>null}) as unknown as HTMLCanvasElement);
  w.night.weapons=['crowbar','axe'];
  assignGear(w,1,'crowbar');
  assignGear(w,4,'axe');
  expect(settings.bind('Digit1','KeyX')).toBe('');
  const ui=mount(w);
  function tap(code:string){
    for(const type of ['keydown','keyup']) win.dispatchEvent(Object.assign(new Event(type),{code}));
    w.step(1/60,input.sampleAndReset());
    ui.refresh();
  }
  tap('Digit1');
  expect(ui.icon().alt).toBe('手斧');
  tap('KeyX');
  expect(ui.icon().alt).toBe('撬棍');
  expect(ui.html()).toContain('active-slot-num">1·X<');
  tap('Digit2');
  expect(ui.html()).toContain('active-slot-num">2<');
  expect(ui.html()).toContain('night-unarmed');
  expect(ui.icon().innerHTML).toContain('徒手');
});
