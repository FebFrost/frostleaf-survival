import { afterEach, expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { GameWorld } from '../src/core/world';
import { FirstNightWorld } from '../src/firstNight/world';
import { assignGear } from '../src/firstNight/combat';
import { ItemFeed } from '../src/firstNight/itemFeed';
import { itemReceipt, pickupReceipt } from '../src/firstNight/pickupReceipt';
import { nightEffects } from '../src/firstNight/effects';
import { HudController } from '../src/ui/hud';

vi.mock('../src/firstNight/rime',()=>({makeRime:()=>''}));
afterEach(()=>vi.unstubAllGlobals());

// In-memory sink for the actual event consumer and effects. No browser or canvas.
class Sink {
  className = '';
  width = 640;
  hidden = false;
  textContent = '';
  src = '';
  onerror?:()=>void;
  remove = vi.fn();
  children:(Sink|string)[] = [];
  style = {bottom:'',opacity:'',setProperty(){}};
  append(...nodes:(Sink|string)[]) { this.children.push(...nodes); }
  replaceChildren() { this.children = []; }
  addEventListener() {}
  setAttribute() {}
  before() {}
  getBoundingClientRect() { const height=this.width*9/16; return {width:this.width,height,bottom:height}; }
  get text():string {
    return this.textContent + this.children.map(n=>typeof n==='string'?n:n.text).join('');
  }
}

function setup() {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(1217);
  w.drainEvents();
  const nodes:Sink[] = [];
  let resize:()=>void;
  let top = 280;
  const dock = {isConnected:true,getBoundingClientRect:()=>({top})};
  vi.stubGlobal('document',{
    body:new Sink(), getElementById:()=>new Sink(), querySelector:()=>dock,
    createElement:()=>{const n = new Sink(); nodes.push(n); return n;},
  });
  vi.stubGlobal('ResizeObserver',class {
    constructor(callback:()=>void){ resize=callback; }
    observe() {}
  });
  const hud:HudController = Object.assign(Object.create(HudController.prototype),{
    firstNight:w,world:w,itemFeed:new ItemFeed(),activeModal:null,titleOpen:false,pushToast:vi.fn(),
  });
  const run = nightEffects(w,hud);
  const node = (name:string)=>nodes.find(n=>n.className===name)!;
  const feed = node('journey-items');
  function frame(dt=.05) {
    hud.consumeEvents(w.drainEvents());
    run(dt);
    return feed.text;
  }
  return {w,hud,feed,frame,node,place(y:number){top=y;resize();}};
}

it('routes real loot once above the tutorial, preserving normal alerts and dock spacing',()=>{
  const {w,hud,frame,node,place} = setup();
  for (const zoom of [1,1.45]) {
    w.setCameraZoom(zoom);
    frame();
    for (const y of [280,260]) {
      place(y);
      expect(node('journey-guidance').style.bottom).toBe((360-y+6)+'px');
    }
  }
  expect(node('journey-guidance').children).toEqual([node('journey-items'),node('journey-cue')]);
  const z = w.zones.fn_snow_start;
  const o = z.objects.find(o=>o.label==='木工包')!;
  w.enterZoneImmediate(z.id,o.x,o.z,o.alt);
  w.drainEvents();
  expect(w.tryInteract()).toBe(true);
  expect(frame()).toBe('木工包废金属材料+'+o.items![0].count);
  expect(hud.pushToast).not.toHaveBeenCalled();
  hud.consumeEvents([{type:'toast',payload:{text:'普通提示'}}]);
  expect(hud.pushToast).toHaveBeenCalledWith('普通提示');
});

it('anchors both camera modes to the measured dock across compact and regular widths',()=>{
  const {w,frame,node,place} = setup();
  frame();
  for (const width of [318,388,428,518,519,520,521,535,536,558,600,601,643,1278]) {
    const stage = node('journey-effects');
    stage.width = width;
    const height = stage.getBoundingClientRect().height;
    const dock = width <= 350 ? 35.22 : width <= 405 ? 41.76 : width <= 460 ? 48.84
      : width <= 535 ? 60.28 : width < 790 ? 71.52 : 84;
    const expected = Math.ceil(dock+(width<=600 ? 2 : Math.max(6,height*.015)));
    for (const zoom of [1,1.45]) {
      w.setCameraZoom(zoom);
      place(height-dock);
      w.player.y += 10;
      frame();
      expect(node('journey-guidance').style.bottom).toBe(expected+'px');
      if (width <= 600) {
        const row = Math.min(14, Math.max(12,width*.03))*1.3;
        expect(height-expected-12-1-row).toBeGreaterThan(height/2);
      }
    }
  }
});

it('shows the actual grenade pickup even though throwing is silent',()=>{
  const {w,frame} = setup();
  const supply = w.zones.fn_control.objects.find(o=>o.id==='fn_ordnance')!;
  w.enterZoneImmediate('fn_control',supply.x,supply.z);
  expect(w.tryInteract()).toBe(true);
  expect(frame()).toContain('手榴弹+2');
});

it('defers bag consumption, freezes on pause, and separates a later ignition',()=>{
  const {w,hud,frame,node,feed} = setup();
  w.night.food=1;
  w.inventory.addItem('medicine',1);
  w.inventory.addItem('grenade',1);
  w.player.hp=20;
  Object.assign(hud,{activeModal:'inventory'});
  expect(w.eat() && w.useQuickHeal() && assignGear(w,4,'grenade')).toBe(true);
  expect(frame(90)).toBe('');
  Object.assign(hud,{activeModal:null});
  expect(w.throwGrenade()).toBe(true);
  expect(frame()).toBe('口粮−1急救包−1');
  Object.assign(hud,{activeModal:'pause'});
  frame(90);
  expect(node('journey-effects').hidden).toBe(true);
  Object.assign(hud,{activeModal:null});
  expect(frame(1.7)).toBe('口粮−1急救包−1');
  // With no queued grenade debit the single receipt keeps its full duration.
  expect(frame(1)).toBe('口粮−1急救包−1');
  expect(frame()).toBe('');
  w.night.wood=1;
  const z = w.zones.fn_snow_start_room;
  const fire = z.objects.find(o=>o.kind==='hearth')!;
  w.enterZoneImmediate(z.id,fire.x,fire.z);
  expect(w.tryInteract()).toBe(true);
  frame(2);
  expect(frame()).toBe('木材−1');
  expect((feed.children[0] as Sink).className).toBe('loss');
});

it('keeps both signs, retains text on a missing icon, and fades without timers',()=>{
  const {hud,frame,feed} = setup();
  hud.consumeEvents([itemReceipt('wood',2),itemReceipt('wood',-1)].map(payload=>({type:'toast',payload})));
  expect(frame(2.5)).toBe('木材+2木材−1');
  const [gain,loss] = feed.children as Sink[];
  const [icon] = gain.children as Sink[];
  expect(icon.src).toContain('firewood.png');
  expect(gain.className).toBe('gain');
  expect(loss.className).toBe('loss');
  icon.onerror!();
  expect(icon.remove).toHaveBeenCalledOnce();
  expect(frame(.2)).toBe('木材+2木材−1');
  expect(Number(feed.style.opacity)).toBeCloseTo(.5);
  expect(frame()).toBe('');
});

it('aggregates same-source stacks, keeps distinct receipts and clears on load and restart',()=>{
  const {w,hud,frame,feed} = setup();
  expect(w.saveManual()).toBe(true);
  const gain = pickupReceipt('应急箱',new Map([['material',2]]));
  hud.consumeEvents([gain,gain,pickupReceipt('木工包',new Map([['material',3]])),
    pickupReceipt('检修补给箱',new Map([['food',2],['ammo_9mm',24],['medicine',1]]))]
    .map(payload=>({type:'toast',payload})));
  expect(frame(2)).toBe('应急箱废金属材料+4');
  expect(feed.children).toHaveLength(2);
  expect(frame(2)).toBe('木工包废金属材料+3');
  expect(frame(2)).toBe('检修补给箱口粮+2步枪弹+24');
  expect(frame()).toBe('检修补给箱急救包+1');
  expect(w.continueGame('manual')).toBe(true);
  expect(frame()).toBe('');
  hud.consumeEvents([{type:'toast',payload:itemReceipt('food',1)}]);
  expect(frame()).toBe('口粮+1');
  w.startNew(2);
  expect(frame()).toBe('');
});

it('keeps the classic shortcuts and omits the entire group from the First Night dock',()=>{
  for (const night of [true,false]) {
    const world = night ? new FirstNightWorld(new MemoryStorage()) : new GameWorld(new MemoryStorage());
    world.inventory.addItem('medicine',2);
    world.inventory.addItem('grenade',2);
    let html='';
    // Stop at the HUD markup boundary before icon loading and listener attachment.
    const hud:HudController = Object.assign(Object.create(HudController.prototype),{
      firstNight:night ? world : null,world,unreadQuestIds:new Set(),sound:{muted:false},
      hudRoot:{querySelector:()=>null,classList:{toggle(){}},set innerHTML(value:string){html=value;throw Error('captured');}},
    });
    expect(()=>hud.forceHudRefresh()).toThrow('captured');
    for(const name of ['micro-consumables','btn-quick-grenade','btn-quick-heal'])
      expect(html.includes(name)).toBe(!night);
    expect(html).not.toContain('btn-quick-food');
    expect(html).toContain('active-weapon-dock');
    expect(html.includes('night-thermo')).toBe(night);
  }
});
