import { afterEach, expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { FirstNightWorld } from '../src/firstNight/world';
import { assignGear, equippedGear } from '../src/firstNight/combat';
import { nightEffects, throwSight } from '../src/firstNight/effects';
import type { HudController } from '../src/ui/hud';

vi.mock('../src/firstNight/rime',()=>({makeRime:()=>''}));
afterEach(()=>vi.unstubAllGlobals());

class Layer {
  className='';
  isConnected=true;
  hidden=false;
  inert=false;
  textContent='';
  offsetHeight=0;
  offsetWidth=0;
  style={maskImage:'',transform:'',bottom:'',visibility:'',setProperty(){}};
  append(){}
  before(){}
  setAttribute(){}
  addEventListener(){}
}

function setup(width:number,height:number,{ordnanceClaimed=false}={}){
  const w=new FirstNightWorld(new MemoryStorage());
  w.setCameraZoom(1.45);
  w.enterZoneImmediate('fn_control',430,560);
  // The sight regression stands directly on the two-grenade tutorial pickup.
  if(ordnanceClaimed) w.night.flags.fn_ordnance=true;
  w.inventory.addItem('grenade',2);
  assignGear(w,4,'grenade');
  const idle=new InputManager().sampleAndReset();
  for(let i=0;i<180;i++) w.step(1/60,idle);
  const nodes:Layer[]=[];
  const reads=vi.fn(()=>({width,height,bottom:height,top:height*.86}));
  const dock={isConnected:true,parentElement:new Layer(),getBoundingClientRect:reads};
  let resize!:()=>void;
  vi.stubGlobal('ResizeObserver',class{
    constructor(fn:()=>void){ resize=fn; }
    observe(){}
    unobserve(){}
  });
  vi.stubGlobal('document',{
    body:new Layer(),getElementById:()=>new Layer(),querySelector:()=>dock,
    createElement:()=>{const el=Object.assign(new Layer(),{getBoundingClientRect:reads});nodes.push(el);return el;},
  });
  let blocked=false;
  const hud={isBlocked:()=>blocked,itemFeed:{show(){}}} as unknown as HudController;
  const run=nightEffects(w,hud);
  const frame=()=>run(1/60);
  frame();
  resize();
  function aim(dx:number,dy:number){
    for(let i=0;i<72;i++){
      const p=w.player;
      const aimScreen={x:(p.x+dx-w.cameraX)*w.cameraZoom,y:(p.y+dy-w.cameraY)*w.cameraZoom};
      w.step(1/60,{...idle,rightClickJustPressed:!p.aiming,aimScreen});
      frame();
    }
  }
  const node=(cls:string)=>nodes.find(n=>n.className===cls)!;
  return {w,frame,aim,reads,resize,node,dock,block:(v:boolean)=>{blocked=v;frame();}};
}

it.each([
  [1280,720,557.4,596.5],[960,540,417.8,447],[645,789,280.4,299.8],[390,844,169.2,180.6],
])('centres both cutouts on the low throw at %i x %i without per-frame layout reads',(vw,vh,x,y)=>{
  const width=Math.min(vw,vh*16/9)-2, height=Math.min(vh,vw*9/16)-2;
  const {aim,node,dock,reads,w}=setup(width,height);
  const guide=node('journey-guide-layer');
  reads.mockClear();
  for(const dx of [-45,45]){
    aim(dx,23);
    const sight=throwSight(w)!;
    expect(dock.parentElement.inert).toBe(true);
    expect(dock.parentElement.style.maskImage).toBe(guide.style.maskImage);
    const [px,py,radius]=guide.style.maskImage.match(/[\d.]+/g)!.map(Number);
    expect(Math.abs(px*width/100-(dx<0?x:width/2))).toBeLessThan(1);
    expect(Math.abs(py*height/100-y)).toBeLessThan(1);
    expect(radius*12.8).toBeGreaterThanOrEqual(14);
    expect(sight.edge).toBeLessThanOrEqual(70);
  }
  expect(reads).not.toHaveBeenCalled();
});

it.each([
  // Stage dimensions and cue geometry from the low-throw regression.
  [643,360.8125,282.8,190,18,true],
  [388,217.375,173.4,172,12,true],
  [958,538,451,237,29,false],
  [1278,718,619,316,38,false],
] as const)('clears only the narrow tutorial crossing at stage width %i',(width,height,bottom,cw,ch,narrow)=>{
  const {w,aim,frame,node,reads,resize,block}=setup(width,height);
  const cue=node('journey-cue'), feed=node('journey-items');
  cue.offsetHeight=ch;
  cue.offsetWidth=cw;
  feed.offsetHeight=16;
  feed.offsetWidth=120;
  node('journey-guidance').offsetHeight=ch+17;
  reads.mockReturnValue({width,height,bottom:height,top:bottom+(width<=600?2:Math.max(6,height*.015))});
  resize();
  reads.mockClear();
  for(const dx of [48,-48]){
    aim(dx,27);
    expect(cue.style.visibility).toBe(narrow?'hidden':'');
    expect(feed.style.visibility).toBe('');
    expect(feed.hidden).toBe(false);
    block(true);
    expect(cue.style.visibility).toBe('');
    block(false);
    expect(cue.style.visibility).toBe(narrow?'hidden':'');
    w.player.aiming=false;
    frame();
    expect(cue.style.visibility).toBe('');
  }
  aim(48,-25);
  expect(cue.style.visibility).toBe('');
  aim(240,27);
  expect(cue.style.visibility).toBe('');
  expect(reads).not.toHaveBeenCalled();
});

it('lifts a receipt only during overlap and restores after pause, HUD rebuild, aim exit and gun selection',()=>{
  const {w,node,dock,resize,aim,frame,block}=setup(1278,718);
  const feed=node('journey-items'), guidance=node('journey-guidance'), mask=node('journey-guide-layer');
  feed.offsetHeight=36;
  feed.offsetWidth=200;
  guidance.offsetHeight=60;
  resize();
  aim(0,0);
  expect(feed.style.transform).toMatch(/translateY\(-/);
  aim(-295,0);
  expect(feed.style.transform).toBe('');
  block(true);
  expect(mask.style.maskImage).toBe('');
  expect(dock.parentElement.inert).toBe(false);
  block(false);
  expect(dock.parentElement.inert).toBe(true);
  dock.parentElement=new Layer();
  frame();
  expect(dock.parentElement.style.maskImage).toMatch(/^radial-gradient/);
  w.player.aiming=false;
  frame();
  expect(dock.parentElement.inert).toBe(false);
  expect(mask.style.maskImage).toBe('');
  w.night.weapons.push('pistol');
  assignGear(w,1,'pistol');
  w.player.aiming=true;
  frame();
  expect(mask.style.maskImage).toBe('');
  expect(dock.parentElement.inert).toBe(false);
});

it('accepts a canvas throw and right-click release at the obstructed sight',()=>{
  const {w,aim,dock,frame}=setup(643,360.8125,{ordnanceClaimed:true});
  expect(equippedGear(w)).toBe('grenade');
  aim(-45,23);
  const canvas=Object.assign(new EventTarget(),{
    getBoundingClientRect:()=>({left:1,top:214,width:643,height:360.8125}),
  });
  const win=new EventTarget();
  vi.stubGlobal('window',win);
  const input=new InputManager();
  input.attach(canvas as unknown as HTMLCanvasElement);
  function tap(button:number){
    expect(dock.parentElement.inert).toBe(true);
    canvas.dispatchEvent(Object.assign(new Event('mousedown'),{button,clientX:281.4,clientY:513.8}));
    win.dispatchEvent(Object.assign(new Event('mouseup'),{button}));
    w.step(1/60,input.sampleAndReset());
    frame();
  }
  tap(2);
  expect(w.player.aiming).toBe(false);
  expect(dock.parentElement.inert).toBe(false);
  aim(-45,23);
  expect(w.inventory.getCount('grenade')).toBe(2);
  tap(0);
  expect(w.inventory.getCount('grenade')).toBe(1);
  expect(w.projectiles.filter(p=>p.kind==='grenade')).toHaveLength(1);
});
