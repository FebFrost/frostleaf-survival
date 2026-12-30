import { afterEach, expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { GameWorld } from '../src/core/world';
import { classicBag } from '../src/ui/classicBag';
import { mountBag } from '../src/ui/bag';
import { FirstNightWorld } from '../src/firstNight/world';
import { gearSlots } from '../src/firstNight/combat';
import { recordKey } from '../src/ui/bagRecords';
import { withNightBag, type NightBagPanel } from './nightBagFixture';

afterEach(()=>vi.unstubAllGlobals());

function contextHarness(ui:Pick<NightBagPanel,'shell'>){
  class Node {
    children:Node[]=[];
    textContent='';
    style={left:'',top:''};
    removed=false;
    clientWidth=320;clientHeight=180;offsetWidth=116;offsetHeight=160;
    setAttribute(){}
    append(child:Node){this.children.push(child);}
    focus(){Object.assign(document,{activeElement:this});}
    remove(){this.removed=true;}
    onclick=(_e:unknown)=>{};
    click(){this.onclick({target:this,stopPropagation(){}});}
    getBoundingClientRect(){return {left:20,top:30,width:480,height:270};}
  }
  let layer:Node|undefined;
  Object.assign(document,{createElement:()=>new Node()});
  Object.assign(ui.shell,{append:(n:Node)=>{layer=n;}});
  function open(dataset:Record<string,string>){
    const cell={dataset,getBoundingClientRect:()=>({left:450,right:495,top:268})};
    const event={target:{closest:()=>cell},preventDefault:vi.fn(),stopPropagation:vi.fn()};
    (ui.shell as unknown as HTMLElement).oncontextmenu!(event as unknown as PointerEvent);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
    return layer?.removed?undefined:layer?.children[0];
  }
  return {open,outside:()=>layer!.click()};
}

it('right click only opens actions, clamps them to a scaled stage and leaves loot unread until use',()=>{
  const w=new FirstNightWorld(new MemoryStorage());
  w.night.food=2;w.night.unreadItems=['food'];
  withNightBag(w,ui=>{
    const c=contextHarness(ui);
    const food=c.open({slot:'0'})!;
    expect(food.children[0].textContent).toBe('食用');
    expect(parseFloat(food.style.left)+food.offsetWidth).toBeLessThan(320);
    expect(parseFloat(food.style.top)+food.offsetHeight).toBeLessThan(180);
    expect(ui.key('Escape')).toBe(true);
    expect(ui.input.uiBlocked).toBe(true);
    c.open({slot:'0'});c.outside();
    expect(w.night.food).toBe(2);
    expect(w.night.unreadItems).toEqual(['food']);
    c.open({slot:'0'})!.children[0].click();
    expect(w.night.food).toBe(1);
    expect(w.night.unreadItems).toEqual([]);
    expect(c.open({slot:'19'})).toBeUndefined();
    ui.key('F3');expect(c.open({slot:'0'})).toBeUndefined();
    ui.key('F4');expect(c.open({slot:'0'})).toBeUndefined();
  });
});

it('uses actual clothing and treatment callbacks and skips disabled healing',()=>{
  const w=new FirstNightWorld(new MemoryStorage());
  w.night.hasCoat=true;w.night.coat=false;w.inventory.addItem('medicine',2);
  withNightBag(w,ui=>{
    const {open}=contextHarness(ui);
    expect(open({slot:'1'})).toBeUndefined();
    open({slot:'0'});ui.key('Enter');
    expect(w.night.coat).toBe(true);
    open({slot:'0'})!.children[0].click();
    expect(w.night.coat).toBe(false);
    w.player.hp=40;ui.key('F2');
    // Refresh the model through the existing outfit action.
    open({slot:'0'})!.children[0].click();
    open({slot:'1'})!.children[0].click();
    expect(w.player.hp).toBeGreaterThan(40);
    expect(w.inventory.getCount('medicine')).toBe(1);
  });
});

it('binds and releases a grenade from inventory and rail without throwing it',()=>{
  const w=new FirstNightWorld(new MemoryStorage());
  w.inventory.addItem('grenade',3);
  withNightBag(w,ui=>{
    const {open}=contextHarness(ui);
    expect(open({slot:'0'})?.children.map(b=>b.textContent)).toEqual(['装备']);
    ui.key('Enter');
    expect(gearSlots(w)[0]).toBe('grenade');
    open({gear:'1'});ui.key('Digit4');
    expect(gearSlots(w)[3]).toBe('grenade');
    const menu=open({gear:'4'})!;
    expect(menu.children.map(b=>b.textContent)).toEqual(['卸下']);
    menu.children[0].click();
    expect(gearSlots(w)).not.toContain('grenade');
    expect(w.inventory.getCount('grenade')).toBe(3);
    expect(ui.input.sampleAndReset()).toMatchObject({rightClickJustPressed:false,leftClickJustPressed:false});
  });
});

it('shows only useful weapon actions and equips into the first gap without moving other bindings',()=>{
  const w=new FirstNightWorld(new MemoryStorage());
  w.night.weapons=['axe','pistol','mp5'];
  w.night.gearSlots=['axe',null,'pistol',null];
  w.player.weaponSlot=1;
  w.player.unarmed=false;
  w.night.unreadItems=['mp5'];
  withNightBag(w,ui=>{
    const {open}=contextHarness(ui);
    const menu=open({slot:'2'})!;
    expect(menu.children.map(b=>b.textContent)).toEqual(['装备']);
    expect(w.night.unreadItems).toEqual(['mp5']);
    menu.children[0].click();
    expect(gearSlots(w)).toEqual(['axe','mp5','pistol',null]);
    expect(w.night.unreadItems).toEqual([]);
    const existing=open({gear:'3'})!;
    expect(existing.children.map(b=>b.textContent)).toEqual(['持用','卸下']);
    existing.children[0].click();
    expect(w.player.weaponSlot).toBe(3);
    expect(open({slot:'1'})?.children.map(b=>b.textContent)).toEqual(['卸下']);
    ui.key('Delete');
    expect(gearSlots(w)).toEqual(['axe','mp5',null,null]);
  });
});

it('does not overwrite gear when the last open slot fills before confirmation',()=>{
  const w=new FirstNightWorld(new MemoryStorage());
  w.night.weapons=['axe','pistol','mp5','crowbar'];
  w.night.gearSlots=['axe','pistol','mp5',null];
  w.inventory.addItem('grenade',2);
  w.night.unreadItems=['grenade'];
  withNightBag(w,ui=>{
    const {open}=contextHarness(ui);
    const menu=open({slot:'4'})!;
    w.night.gearSlots=['axe','pistol','mp5','crowbar'];
    menu.children[0].click();
    expect(open({slot:'4'})).toBeUndefined();
    expect(gearSlots(w)).toEqual(['axe','pistol','mp5','crowbar']);
    expect(w.night.unreadItems).toEqual(['grenade']);
    expect(w.inventory.getCount('grenade')).toBe(2);
    expect(w.projectiles).toHaveLength(0);
  });
});

it('uses classic armor actions and refreshes only the quest tab marker on acknowledgement',()=>{
  const w=new GameWorld(new MemoryStorage());
  w.inventory.slots.fill(null);
  w.inventory.armor.fill(null);
  w.inventory.addItem('protective_vest',1);
  const shell={innerHTML:'',setAttribute(){},focus(){},isConnected:true,onclick:(_e:unknown)=>{},
    querySelector:(s:string)=>['.bag-grid','.modal-body'].includes(s)?{scrollTop:0,querySelector:()=>null}:null};
  vi.stubGlobal('window',new EventTarget());
  vi.stubGlobal('document',Object.assign(new EventTarget(),{createElement:()=>shell}));
  vi.stubGlobal('MutationObserver',class {observe(){}});
  let unread=true;
  const sound={play:vi.fn()} as unknown as Parameters<typeof classicBag>[1];
  mountBag({replaceChildren(){},contains:()=>true} as unknown as HTMLElement,()=>({
    ...classicBag(w,sound),
    pages:{questUnread:unread,quests:()=>'',saves:()=>'',onClick:()=>{unread=false;}},
  }),()=>{});
  const {open}=contextHarness({shell});
  const cell={slot:'0'};
  expect(open(cell)?.children.map(b=>b.textContent)).toEqual(['装备','寄存']);
  open(cell)!.children[0].click();
  expect(w.inventory.armor[0]?.id).toBe('protective_vest');
  open(cell)!.children[0].click();
  expect(w.inventory.getCount('protective_vest')).toBe(1);
  open(cell)!.children[1].click();
  expect(w.inventory.getCount('protective_vest')).toBe(0);
  open(cell)!.children[0].click();
  expect(w.inventory.getCount('protective_vest')).toBe(1);
  expect(shell.innerHTML).toContain('data-tab="quests" data-quest-unread');
  const click=(dataset:Record<string,string>)=>shell.onclick({target:{closest:()=>({dataset})},stopPropagation(){}});
  click({tab:'quests'});click({questId:'first'});
  expect(shell.innerHTML).not.toContain('data-quest-unread');
});

it('prevents the stage context menu while preserving canvas right presses only during play',()=>{
  vi.stubGlobal('window',new EventTarget());
  const stage=new EventTarget();
  const canvas=Object.assign(new EventTarget(),{closest:()=>stage,getBoundingClientRect:()=>null});
  const input=new InputManager();
  input.attach(canvas as unknown as HTMLCanvasElement);
  expect(stage.dispatchEvent(new Event('contextmenu',{cancelable:true}))).toBe(false);
  for(const blocked of [false,true]){
    input.uiBlocked=blocked;
    canvas.dispatchEvent(Object.assign(new Event('mousedown'),{button:2}));
    expect(input.sampleAndReset().rightClickJustPressed).toBe(!blocked);
  }
});

it.each([2,5])('navigates %i columns, card actions, page buttons, cancellation and quests',columns=>{
  const doc={activeElement:null as unknown};
  vi.stubGlobal('document',doc);
  const button=()=>({focus(){doc.activeElement=this;},click:vi.fn(),matches:()=>true,hasAttribute:()=>false});
  const rows=Array.from({length:10},()=>[button(),button()]);
  const cards=rows.map((row,i)=>({offsetTop:Math.floor(i/columns)*90,querySelectorAll:()=>row}));
  const prev=button(),next=button(),cancel=button(),quests=[button(),button(),button()];
  const pane={contains:()=>true,querySelectorAll:(s:string)=>s==='.save-card'?cards:quests,
    querySelector:(s:string)=>s.includes('prev')?prev:s.includes('next')?next:cancel};
  const root={querySelector:()=>pane} as unknown as HTMLElement;
  const key=(code:string,saves=true)=>recordKey(root,saves,code,false);
  rows[0][0].focus();
  key('ArrowDown');key('ArrowRight');key('End');key('Enter');
  expect(rows[columns+1][1].click).toHaveBeenCalledOnce();
  key('ArrowUp');key('Home');key('Space');
  expect(rows[1][0].click).toHaveBeenCalledOnce();
  key('PageDown');key('PageUp');key('Escape');
  for(const b of [prev,next,cancel])expect(b.click).toHaveBeenCalledOnce();
  quests[0].focus();key('ArrowRight',false);key('Enter',false);
  expect(quests[1].click).toHaveBeenCalledOnce();
  key('ArrowDown',false);key('Space',false);
  expect(quests[2].click).toHaveBeenCalledOnce();
});
