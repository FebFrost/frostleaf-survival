import { afterEach, expect, it, vi } from 'vitest';
import type { GameWorld } from '../src/core/world';
import type { HudController } from '../src/ui/hud';
import type { FirstNightWorld } from '../src/firstNight/world';
import { MemoryStorage } from '../src/core/save';

const rig = vi.hoisted(() => ({
  frame: undefined as unknown as (t:{deltaMS:number})=>void,
  hud: undefined as unknown as HudController,
  world: undefined as unknown as GameWorld,
  canvas: Object.assign(new EventTarget(), {getBoundingClientRect:()=>({left:0,top:120,width:640,height:360})}),
  sound: vi.fn(),
}));
vi.mock('../src/engine/renderer',()=>({HD2DRenderer:class {
  app={ticker:{add:(fn:typeof rig.frame)=>{rig.frame=fn;}}};
  init(){return rig.canvas;}
  render(){}
  consumeEvents(){}
}}));
vi.mock('../src/engine/audio',()=>({SoundEngine:class {
  play=rig.sound;
  unlock(){}
  updateSceneAudio(){}
}}));
vi.mock('../src/firstNight/effects',()=>({nightEffects:()=>()=>{}}));
vi.mock('../src/ui/settingsDialog',()=>({openSettings:(_sound:unknown,done:()=>void)=>done()}));

// Retain the actual blocking, ESC, pause markup and resume handlers. Skip artwork and title rendering.
vi.mock('../src/ui/hud',async importOriginal=>{
  const {HudController}=await importOriginal<typeof import('../src/ui/hud')>();
  return {HudController:class {
    constructor(world:GameWorld,sound:unknown){
      rig.world=world;
      rig.hud=Object.assign(Object.create(HudController.prototype), {
        world,sound,firstNight:'night' in world ? world : null,titleOpen:true,activeModal:null,
        unreadQuestIds:new Set(),renderTitleScreen(){},toastRoot:{replaceChildren(){}},
        modalRoot:document.getElementById('modal-root'),update(){},consumeEvents(){},forceHudRefresh(){},
      });
      return rig.hud;
    }
  }};
});

afterEach(()=>{vi.unstubAllGlobals();vi.clearAllMocks();});
it.each([['prototype',false],['night',false],['night',true]] as const)(
  '%s pauses only when hidden and requires explicit resume (initially hidden=%s)',async (mode,hidden)=>{
  vi.resetModules();
  rig.canvas=Object.assign(new EventTarget(), {getBoundingClientRect:()=>({left:0,top:120,width:640,height:360})});
  const win=Object.assign(new EventTarget(),{localStorage:new MemoryStorage()});
  const stage=Object.assign(new EventTarget(),{getBoundingClientRect:()=>({left:32,top:120,right:672,bottom:480})});
  const button=()=>Object.assign(new EventTarget(),{focus(){}});
  let resume=button(), backdrop=new EventTarget(), settings=new EventTarget(), markup='';
  const modal={
    get innerHTML(){return markup;},
    set innerHTML(html:string){
      markup=html;
      resume=button();
      backdrop=new EventTarget();
      settings=new EventTarget();
    },
    querySelectorAll:()=>[resume],querySelector:(id:string)=>
    id==='#btn-pause-resume'?resume:id==='.modal-backdrop'?backdrop:id==='#btn-pause-settings'?settings:null};
  const doc=Object.assign(new EventTarget(),{hidden,hasFocus:vi.fn(()=>false),querySelector:()=>null,
    getElementById:(id:string)=>id==='game-stage'?stage:id==='modal-root'?modal:{}});
  vi.stubGlobal('window',win);
  vi.stubGlobal('document',doc);
  vi.stubGlobal('location',{hash:mode==='prototype'?'':'#new',search:''});
  vi.stubGlobal('history',{replaceState(){}});
  vi.stubGlobal('HTMLInputElement',class {});
  vi.stubGlobal('HTMLTextAreaElement',class {});
  if(mode!=='prototype') await import('../src/firstNight/bootstrap');
  else await import('../src/main');
  const {world,hud,canvas}=rig;
  const {settings:bindings}=await import('../src/engine/settings');
  expect(bindings.backpackOnly).toBe(mode!=='prototype');
  const step=vi.spyOn(world,'step');
  const frame=()=>rig.frame({deltaMS:1000/60});
  const emit=(target:EventTarget,type:string,data={})=>target.dispatchEvent(Object.assign(new Event(type),data));
  const key=(code:string)=>emit(win,'keydown',{code});
  const activates=(code:string,repeat:boolean)=>resume.dispatchEvent(
    Object.assign(new Event('keydown',{cancelable:true}),{code,repeat}));
  const lost=()=>emit(win,'blur');
  const visibility=(hidden:boolean)=>{doc.hidden=hidden;emit(doc,'visibilitychange');};
  if(hidden){
    const survival=(world as FirstNightWorld).night.survival;
    const hunger=survival.hunger;
    expect(hud.activeModal).toBe('pause');
    for(let i=0;i<120;i++) frame();
    expect(step).not.toHaveBeenCalled();
    expect(survival.hunger).toBe(hunger);
    doc.hidden=false;
    emit(doc,'visibilitychange');
    emit(settings,'click');
    emit(backdrop,'click');
    expect(hud.activeModal).toBe('pause');
    for(const code of ['Enter','NumpadEnter','Space']){
      expect(activates(code,true)).toBe(false);
      expect(activates(code,false)).toBe(true);
    }
    key('Escape');
  } else if(mode==='prototype') {
    lost();
    visibility(true);
    frame();
    expect(hud.activeModal).toBeNull();
    visibility(false);
    hud.titleOpen=false;
    hud.onUiBlockingChanged?.(false);
  }
  frame();
  expect(doc.hasFocus).not.toHaveBeenCalled();
  expect(hud.activeModal).toBeNull();
  expect(step).toHaveBeenCalledTimes(1);
  const idle=step.mock.calls[0][1];
  emit(canvas,'mousedown',{button:2,clientX:350,clientY:220});
  emit(stage,'mouseleave',{relatedTarget:doc,clientX:350,clientY:119});
  emit(win,'mouseup',{button:2});
  frame();
  expect(step.mock.calls.at(-1)![1]).toMatchObject({rightClickJustPressed:true,rightHeld:false});
  expect(hud.activeModal).toBeNull();
  emit(canvas,'mouseleave',{relatedTarget:resume});
  emit(canvas,'mouseout',{relatedTarget:resume});
  emit(stage,'mouseleave',{relatedTarget:new EventTarget(),clientX:320,clientY:250});
  emit(resume,'click');
  emit(canvas,'mousedown',{button:2,clientX:300,clientY:240});
  emit(win,'mouseup',{button:2});
  frame();
  expect(step.mock.calls.at(-1)![1]).toMatchObject({rightClickJustPressed:true,rightHeld:false});
  emit(canvas,'mousedown',{button:0,clientX:300,clientY:240});
  frame();
  expect(step.mock.calls.at(-1)![1]).toMatchObject({leftHeld:true,leftClickJustPressed:true});
  key('KeyD');
  for(const clientY of [119,480]){
    emit(stage,'mouseleave',{relatedTarget:doc,clientX:400,clientY});
    emit(doc,'click',{clientX:400,clientY});
    frame();
    expect(hud.activeModal).toBeNull();
    expect(step.mock.calls.at(-1)![1]).toMatchObject({moveX:1,leftHeld:true,leftClickJustPressed:false});
  }
  for(const lose of [()=>emit(doc,'mouseleave'),lost,()=>emit(win,'pagehide')]){
    key('KeyD');
    emit(canvas,'mousedown',{button:0,clientX:300,clientY:240});
    emit(canvas,'mousedown',{button:2,clientX:300,clientY:240});
    const calls=step.mock.calls.length;
    lose();
    visibility(false);
    frame();
    expect(hud.activeModal).toBeNull();
    expect(step.mock.calls).toHaveLength(calls+1);
    expect(step.mock.calls.at(-1)![1]).toEqual({...idle,aimScreen:expect.any(Object)});
  }
  for(const hide of [()=>visibility(true),()=>{doc.hidden=true;frame();}]){
    for(const code of ['KeyD','KeyW','ShiftLeft','Space','KeyE','KeyV','KeyR','KeyQ','KeyH','KeyF','Digit2']) key(code);
    for(const button of [0,2]) emit(canvas,'mousedown',{button,clientX:250,clientY:200});
    emit(canvas,'wheel',{deltaY:80});
    const time=world.time, calls=step.mock.calls.length;
    rig.sound.mockClear();
    hide();
    expect(hud.activeModal).toBe('pause');
    expect(modal.innerHTML).toContain('btn-pause-resume');
    lost();
    doc.hidden=false;
    emit(doc,'visibilitychange');
    emit(win,'focus');
    emit(stage,'mouseenter');
    emit(settings,'click');
    emit(backdrop,'click');
    expect(hud.activeModal).toBe('pause');
    for(let i=0;i<60;i++) frame();
    expect(rig.sound).toHaveBeenCalledTimes(1);
    expect(world.time).toBe(time);
    expect(step).toHaveBeenCalledTimes(calls);
    if(calls%2) key('Escape'); else emit(resume,'click');
    frame();
    expect(step).toHaveBeenCalledTimes(calls+1);
    expect(step.mock.calls.at(-1)![1]).toEqual({...idle,aimScreen:expect.any(Object)});
  }
  key('KeyA');
  frame();
  expect(step.mock.calls.at(-1)![1].moveX).toBe(-1);
  emit(win,'keyup',{code:'KeyA'});
  key('Escape');
  expect(hud.activeModal).toBe('pause');
  expect(activates('Enter',true)).toBe(true);
  emit(backdrop,'click');
  expect(hud.activeModal).toBeNull();
  frame();
  expect(step.mock.calls.at(-1)![1].moveX).toBe(0);
  for(const kind of ['inventory','map','debug','dialogue','pause'] as const){
    hud.activeModal=kind;
    lost();
    visibility(true);
    frame();
    visibility(false);
    expect(hud.activeModal).toBe(kind);
  }
  hud.activeModal=null;
  const destination=mode==='night'?'fn_range':'frost_forest';
  world.beginTransition(destination,200);
  for(const phase of ['fade_out','fade_in']){
    expect(world.transitionState).toBe(phase);
    const calls=step.mock.calls.length;
    lost();
    doc.hidden=true;
    emit(doc,'visibilitychange');
    for(let i=0;i<60;i++) frame();
    expect(hud.activeModal).toBe('pause');
    expect(step).toHaveBeenCalledTimes(calls);
    expect(world.transitionState).toBe(phase);
    doc.hidden=false;
    emit(win,'focus');
    emit(backdrop,'click');
    expect(hud.activeModal).toBe('pause');
    key('Escape');
    for(let i=0;i<60 && world.transitionState===phase;i++) frame();
  }
  expect(world.transitionState).toBe('none');
  expect(world.currentZoneId).toBe(destination);
  if(mode==='night'){
    const w=world as FirstNightWorld;
    const pit=w.zones.fn_ice.pits![0];
    for(const when of ['falling','dead']){
      w.night.food=2;
      w.enterZoneImmediate('fn_ice',pit.x+10,pit.zMin+10);
      frame();
      expect(w.falling).toBe(true);
      if(when==='falling') { visibility(true); visibility(false); }
      for(let i=0;i<90 && w.falling;i++) frame();
      expect(w.player.dead).toBe(true);
      if(when==='dead') { visibility(true); visibility(false); }
      for(let i=0;i<300 && w.player.dead;i++) frame();
      expect(w.player.dead).toBe(false);
      // A key between RAF callbacks must still see the pause before control returns.
      const light=w.player.flashlightOn;
      key('KeyF');
      key('KeyT');
      expect(w.night.food).toBe(2);
      expect(hud.activeModal).toBe('pause');
      key('Escape');
      key('KeyT');
      emit(win,'keydown',{code:'KeyT',repeat:true});
      frame();
      expect(w.player.flashlightOn).toBe(light);
      expect(w.night.food).toBe(2);
    }
    // T remains available for a normal binding without eating on the side.
    expect(bindings.bind('KeyF','KeyT')).toBe('');
    key('KeyT');
    frame();
    expect(step.mock.calls.at(-1)![1].flashlightJustPressed).toBe(true);
    expect(w.night.food).toBe(2);
  }
  const fields:Record<string,string>={death:'dead',sleep:'sleeping',fall:'falling'};
  for(const state of ['death',...(mode==='night'?['sleep','fall']:[])]){
    const target=state==='death'?world.player:world;
    const field=fields[state];
    const spy=vi.spyOn(world,'step').mockImplementation(()=>{});
    Object.defineProperty(target,field,{configurable:true,writable:true,value:true});
    lost();
    frame();
    expect(hud.activeModal).toBeNull();
    Object.defineProperty(target,field,{value:false});
    frame();
    expect(hud.activeModal).toBeNull();
    Object.defineProperty(target,field,{value:true});
    visibility(true);
    visibility(false);
    frame();
    expect(hud.activeModal).toBeNull();
    Object.defineProperty(target,field,{value:false});
    const calls=spy.mock.calls.length;
    frame();
    expect(spy).toHaveBeenCalledTimes(calls);
    expect(hud.activeModal).toBe('pause');
    key('Escape');
  }
});
