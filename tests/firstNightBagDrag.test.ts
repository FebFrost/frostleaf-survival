import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { equippedGear, gearSlots } from '../src/firstNight/combat';
import { FirstNightWorld } from '../src/firstNight/world';
import { withNightBag, type NightBagPanel } from './nightBagFixture';

// The captured event always points at the source. Only elementFromPoint sees the rail.
function pointerPanel(ui:NightBagPanel) {
  const classes = () => {
    const values = new Set<string>();
    return {add:(key:string)=>values.add(key),remove:(key:string)=>values.delete(key),has:(key:string)=>values.has(key)};
  };
  type Ghost = {style:{transform:string;cssText:string}; parent?:string};
  const ghosts = new Set<Ghost>();
  let captured = 0, x = 553.25;
  function cell(dataset:Record<string,string>) {
    return {
      dataset, classList:classes(),
      closest(){return this;},
      prepend(g:Ghost){ g.parent=dataset.gear; },
      querySelector:()=>dataset.gear && !ui.html().includes(`class="bag-cell filled" data-gear="${dataset.gear}"`)
        ? null : {cloneNode:()=>({style:{transform:'',cssText:''},remove(){ghosts.delete(this);}})},
      getBoundingClientRect:()=>{
        const y=Number(dataset.gear)*40;
        return {width:36,left:x-18,right:x+18,top:y-18,bottom:y+18};
      },
      setPointerCapture(id:number){captured=id;},
      hasPointerCapture(id:number){return id===captured;},
      releasePointerCapture(){captured=0;},
    };
  }
  const rail = [1,2,3,4].map(i=>cell({gear:String(i)}));
  const outside = cell({gear:'1'});
  const shell = Object.assign(ui.shell,{classList:classes(),contains:(b:typeof outside)=>rail.includes(b)});
  Object.assign(document,{
    body:{append:(g:Ghost)=>{g.parent='body';ghosts.add(g);}},
    // Simulate even a hit reported for the protruding arrow and corner decoration.
    elementFromPoint:(cx:number,cy:number)=>Math.abs(cx-x)<=24?rail[Math.round(cy/40)-1]??null:cx===-1?outside:null,
  });
  let source = outside;
  function send(name:string,clientX:number,clientY:number,extra={}) {
    const fn = (shell as unknown as Record<string,(e:unknown)=>void>)['onpointer'+name];
    fn.call(shell,{target:source,clientX,clientY,pointerId:5,pointerType:'mouse',
      button:0,buttons:name==='up'?0:1,...extra});
  }
  function down(data:Record<string,string>, extra={}) {
    source = data.gear ? rail[Number(data.gear)-1] : cell(data);
    send('down',20,30,extra);
  }
  function move(to:number) { send('move',x,40*to); }
  function up(to:number) { send('up',x,40*to); }
  function clean() {
    expect(captured).toBe(0);
    expect(ghosts.size).toBe(0);
    expect(shell.classList.has('bag-dragging')).toBe(false);
    expect(source.classList.has('bag-origin')).toBe(false);
    expect(rail.some(b=>b.classList.has('bag-target'))).toBe(false);
  }
  return {down,move,up,send,clean,rail,ghosts,resize:()=>{x=341.625;},
    lost:()=> (shell as unknown as HTMLElement).onlostpointercapture!({pointerId:5} as PointerEvent)};
}

function run(test:(w:FirstNightWorld,ui:NightBagPanel,p:ReturnType<typeof pointerPanel>)=>void) {
  const w = new FirstNightWorld(new MemoryStorage());
  w.night.weapons=['axe','pistol','mp5'];
  w.night.gearSlots=['axe','pistol',null,null];
  w.player.weaponSlot=2;
  w.player.unarmed=false;
  w.player.mags.pistol=6;
  w.inventory.addItem('grenade',3);
  w.inventory.addItem('ammo_45',27);
  w.night.food=2;
  w.night.unreadItems=['grenade','mp5'];
  withNightBag(w,ui=>test(w,ui,pointerPanel(ui)));
  expect(w.player.mags.pistol).toBe(6);
  expect(w.inventory.getCount('ammo_45')).toBe(27);
  expect(w.inventory.getCount('grenade')).toBe(3);
  expect(w.projectiles).toHaveLength(0);
  expect(w.night.food).toBe(2);
  expect(w.night.weapons).toEqual(['axe','pistol','mp5']);
}

it('centers the pistol beneath the empty slot number at its left edge and unsnaps outside',()=>run((w,ui,p)=>{
  p.down({slot:'1'});
  p.send('move',535.25,120);
  const ghost = [...p.ghosts][0];
  expect(ghost.parent).toBe('3');
  expect(ghost.style.cssText).toContain('inset:9%;width:82%;height:82%');
  p.send('move',535,120);
  expect(ghost.parent).toBe('body');
  expect(ghost.style.transform).toContain('translate3d(535px,120px,0)');
  p.send('up',535,120);
  expect(gearSlots(w)).toEqual(['axe','pistol',null,null]);
  p.clean();
}));

it('drops the pointed item, rechecks live coordinates, and suppresses the trailing click',()=>run((w,ui,p)=>{
  p.down({slot:'3'});
  p.move(1);
  expect(p.ghosts.size).toBe(1);
  expect([...p.ghosts][0].style.transform).toContain('translate(-132%,-50%) scale(.78)');
  expect(p.rail[0].classList.has('bag-target')).toBe(true);
  p.resize();
  p.up(4);
  p.clean();
  ui.click({gear:'1'});
  expect(equippedGear(w)).toBe('grenade');
  expect(w.night.unreadItems).toEqual(['mp5']);
  expect(gearSlots(w)).toEqual(['axe','pistol',null,'grenade']);
  p.down({slot:'2'});
  p.up(1);
  p.clean();
  expect(gearSlots(w)).toEqual(['mp5','pistol',null,'grenade']);
  p.down({slot:'1'});
  p.move(4);
  p.up(4);
  expect(gearSlots(w)).toEqual(['mp5','grenade',null,'pistol']);
  expect(equippedGear(w)).toBe('pistol');
}));

it('ignores a context request during a rail drag and completes just the intended swap',()=>run((w,ui,p)=>{
  p.down({gear:'1'});
  p.move(2);
  const blocked={preventDefault(){},stopPropagation(){},target:{closest:()=>p.rail[1]}};
  (ui.shell as unknown as HTMLElement).oncontextmenu!(blocked as unknown as PointerEvent);
  expect(gearSlots(w)).toEqual(['axe','pistol',null,null]);
  expect(p.ghosts.size).toBe(1);
  p.up(2);
  p.clean();
  expect(gearSlots(w)).toEqual(['pistol','axe',null,null]);
  expect(equippedGear(w)).toBe('pistol');
  expect(w.night.unreadItems).toEqual(['grenade','mp5']);
}));

it('reorders only bindings, preserving aim, selection and unread state',()=>run((w,ui,p)=>{
  w.player.aiming=true;
  w.player.crosshairSpread=.1;
  p.down({gear:'1'});
  p.move(2);
  p.up(2);
  expect(w.player.weaponSlot).toBe(1);
  p.down({gear:'1'});
  p.move(3);
  p.up(3);
  p.clean();
  expect(gearSlots(w)).toEqual([null,'axe','pistol',null]);
  expect(w.player.weaponSlot).toBe(3);
  expect(w.player.aiming).toBe(true);
  expect(w.player.crosshairSpread).toBe(.1);
  expect(w.night.unreadItems).toEqual(['grenade','mp5']);
  expect(w.drainEvents().some(e=>e.type==='weapon_switched')).toBe(false);
  expect(ui.input.sampleAndReset()).toMatchObject({leftClickJustPressed:false,weaponSlotJustPressed:null});
}));

it('moves a held grenade, preserves fists, and ignores another pointer during a drag',()=>run((w,ui,p)=>{
  p.down({slot:'3'});
  p.up(4);
  p.down({gear:'4'});
  p.move(1);
  p.send('up',553.25,80,{pointerId:7});
  expect(p.ghosts.size).toBe(1);
  p.up(1);
  expect(gearSlots(w)).toEqual(['grenade','pistol',null,'axe']);
  expect(equippedGear(w)).toBe('grenade');
  expect(w.player.weaponSlot).toBe(1);
  ui.key('Delete');
  expect(equippedGear(w)).toBeNull();
  p.down({gear:'2'});
  p.up(1);
  expect(gearSlots(w)).toEqual(['pistol',null,null,'axe']);
  expect(equippedGear(w)).toBeNull();
  p.clean();
}));

it('does not acknowledge unread loot on a rejected drop, and accepts the next click',()=>run((w,ui,p)=>{
  p.down({slot:'3'});
  p.move(2);
  p.up(0);
  ui.click({slot:'3'});
  expect(w.night.unreadItems).toEqual(['grenade','mp5']);
  p.down({gear:'1'});
  p.send('up',20,30);
  ui.click({gear:'1'});
  expect(equippedGear(w)).toBe('axe');
  expect(gearSlots(w)).toEqual(['axe','pistol',null,null]);
  p.clean();
}));

it.each(['same','outside','foreign','arrow','corner','escape','blur','lost','cancel','page','category','close','tab','buttons','hidden'])(
  'cancels cleanly on %s',mode=>run((w,ui,p)=>{
    p.down({gear:'1'});
    p.move(2);
    switch(mode) {
      case 'same': p.up(1); break;
      case 'outside': p.up(0); break;
      case 'foreign': p.send('up',-1,20); break;
      case 'arrow': p.send('up',553.25-22,80); break;
      case 'corner': p.send('up',553.25+18,80-18.5); break;
      case 'escape': expect(ui.key('Escape')).toBe(true); break;
      case 'blur': ui.blur(); break;
      case 'lost': p.lost(); break;
      case 'cancel': p.send('cancel',20,30); break;
      case 'page': ui.key('F3'); break;
      case 'category': ui.key('KeyE'); break;
      case 'close': ui.close(); break;
      case 'tab': ui.key('Tab'); break;
      case 'buttons': p.send('move',40,30,{buttons:0}); break;
      case 'hidden': document.dispatchEvent(new Event('visibilitychange')); break;
    }
    p.clean();
    p.up(2);
    ui.click({gear:'1'});
    expect(gearSlots(w)).toEqual(['axe','pistol',null,null]);
    expect(equippedGear(w)).toBe('pistol');
    expect(w.night.unreadItems).toEqual(['grenade','mp5']);
  }));

it('ignores non-weapons, empty cells and other buttons, preserving short clicks',()=>run((w,ui,p)=>{
  const ignored:Record<string,string>[] = [{slot:'4'},{slot:'5'},{slot:'18'},{gear:'3'}];
  for(const data of ignored) {
    p.down(data);
    p.move(1);
    p.clean();
  }
  p.down({slot:'3'},{button:2});
  p.move(1);
  p.clean();
  p.down({slot:'3'});
  p.send('move',22,33);
  expect(p.ghosts.size).toBe(0);
  p.send('up',22,33);
  ui.click({slot:'3'});
  ui.click({gear:'4'});
  expect(gearSlots(w)).toEqual(['axe','pistol',null,'grenade']);
  ui.key('Delete');
  expect(gearSlots(w)).toEqual(['axe','pistol',null,null]);
  p.clean();
}));
