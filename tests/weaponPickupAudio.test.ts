import { afterEach, expect, it, vi } from 'vitest';
import { SoundEngine } from '../src/engine/audio';
import { settings } from '../src/engine/settings';
import { adoptPickup, pickupKey, selectedPickup } from '../src/engine/weaponPickup';
import { openSettings } from '../src/ui/settingsDialog';

const original={volume:settings.volume,muted:settings.muted};
afterEach(()=>{
  Object.assign(settings,original);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup() {
  const values = new Map<string,string>();
  vi.stubGlobal('localStorage',{getItem:(key:string)=>values.get(key),setItem:(key:string,v:string)=>values.set(key,v)});
  vi.stubGlobal('window',Object.assign(new EventTarget(),{location:{search:''}}));
  settings.muted=false;
  settings.volume={master:50,effects:25,music:0};
  const fetched=vi.fn(async (path:string)=>({ok:true,arrayBuffer:async()=>path}));
  vi.stubGlobal('fetch',fetched);
  const heard:string[]=[];
  const stop=vi.fn();
  const connect=vi.fn();
  const gain={value:0};
  const ctx={
    state:'running',
    decodeAudioData:vi.fn(async (path:string)=>path),
    createBufferSource:()=>({buffer:'',connect:vi.fn(),stop,start(){heard.push(this.buffer);}}),
    createGain:()=>({gain,connect}),
  };
  const effects={bus:'effects'};
  const sound=new SoundEngine();
  Object.assign(sound,{ctx,mix:{effects}});
  return {sound,values,heard,fetched,ctx,effects,connect,gain,stop};
}

const file=(id:string)=>'./audio/weapon-pickup/message-'+id+'.wav';
it('defaults to the water drop without recording a choice or stacking previews',async()=>{
  const {sound,values,heard,stop}=setup();
  sound.play('weapon_pickup');
  await vi.waitFor(()=>expect(heard).toEqual([file('c')]));
  await sound.previewPickup('A');
  await sound.previewPickup('B');
  expect(stop).toHaveBeenCalledOnce();
  expect(heard).toEqual([file('c'),file('a'),file('b')]);
  expect(values.has(pickupKey)).toBe(false);
});
it('uses C without writing when reading preferences fails',async()=>{
  const {sound,heard}=setup();
  const setItem=vi.fn();
  vi.stubGlobal('localStorage',{getItem(){throw new Error('blocked')},setItem});
  expect(selectedPickup()).toBe('C');
  sound.play('weapon_pickup');
  await vi.waitFor(()=>expect(heard).toEqual([file('c')]));
  expect(setItem).not.toHaveBeenCalled();
});
it.each(['A','B','C'])('keeps the previously adopted letter %s without rewriting it',async letter=>{
  const {sound,values,heard}=setup();
  values.set('frostleaf.weapon-pickup.v1',letter);
  expect(selectedPickup()).toBe(letter);
  sound.play('weapon_pickup');
  await vi.waitFor(()=>expect(heard).toEqual([file(letter.toLowerCase())]));
  expect([...values]).toEqual([['frostleaf.weapon-pickup.v1',letter]]);
});
it('loads only the requested take and routes each grant once through effects',async()=>{
  const {sound,values,heard,fetched,ctx,effects,connect,gain}=setup();
  values.set(pickupKey,'../invalid');
  expect(selectedPickup()).toBe('C');
  expect(fetched).not.toHaveBeenCalled();
  sound.play('weapon_pickup');
  sound.play('weapon_pickup');
  await vi.waitFor(()=>expect(heard).toEqual([file('c'),file('c')]));
  expect(ctx.decodeAudioData).toHaveBeenCalledOnce();
  expect(fetched).toHaveBeenCalledExactlyOnceWith(file('c'));
  expect(gain.value).toBe(.65);
  expect(connect.mock.calls).toEqual([[effects],[effects]]);
  expect(values.get(pickupKey)).toBe('../invalid');
  values.set(pickupKey,'A'); // another tab adopted while this game was running
  sound.play('weapon_pickup',.37);
  await vi.waitFor(()=>expect(heard).toEqual([file('c'),file('c'),file('a')]));
  expect(gain.value).toBe(.37);
});

it('honours mute and volume before and after decode, retries missing files',async()=>{
  const {sound,heard,fetched}=setup();
  settings.muted=true;
  sound.play('weapon_pickup');
  settings.muted=false;
  for (const bus of ['master','effects'] as const) {
    settings.volume[bus]=0;
    expect(await sound.previewPickup('C')).toBe(false);
    sound.play('weapon_pickup');
    settings.volume[bus]=100;
  }
  expect(fetched).not.toHaveBeenCalled();
  fetched.mockRejectedValueOnce(new Error('missing'));
  expect(await sound.previewPickup('B')).toBe(false);
  const pending=sound.previewPickup('B');
  settings.muted=true;
  expect(await pending).toBe(false);
  expect(heard).toEqual([]);
  settings.muted=false;
  expect(await sound.previewPickup('B')).toBe(true);
  expect(heard).toEqual([file('b')]);
  expect(fetched).toHaveBeenCalledTimes(2);
});

it('does not start stale previews after rapid changes or closing',async()=>{
  const {sound,heard,stop}=setup();
  const first=sound.previewPickup('A');
  const second=sound.previewPickup('B');
  expect(await Promise.all([first,second])).toEqual([false,true]);
  const last=sound.previewPickup('C');
  sound.stopPickupPreview();
  expect(await last).toBe(false);
  expect(heard).toEqual([file('b')]);
  expect(stop).toHaveBeenCalledOnce();
});

it('offers three separate preview and adoption controls before play, even in a muted game',async()=>{
  const {sound,values,heard,fetched}=setup();
  const button=(take:string)=>({dataset:{listen:take,adopt:take},disabled:false,
    textContent:'',setAttribute:vi.fn(),onclick:async()=>{}});
  const listen=['A','B','C'].map(button), adopt=['A','B','C'].map(button);
  const other=button('');
  const dialog={
    innerHTML:'',setAttribute:vi.fn(),showModal:vi.fn(),remove:vi.fn(),onclose:()=>{},
    querySelector:()=>other,
    querySelectorAll:(id:string)=>id==='[data-listen]'?listen:id==='[data-adopt]'?adopt:[],
  };
  vi.stubGlobal('document',{body:{append:vi.fn()},createElement:()=>dialog});
  settings.muted=true;
  openSettings(sound,()=>{});
  expect(listen.every(b=>b.disabled)).toBe(true);
  expect(adopt.map(b=>b.textContent)).toEqual(['采纳','采纳','已选']);
  expect(adopt[2].setAttribute).toHaveBeenCalledWith('aria-pressed','true');
  expect(dialog.innerHTML).toContain('C · 水滴（默认）');
  expect(values.has(pickupKey)).toBe(false);
  expect(dialog.innerHTML.match(/data-listen=/g)).toHaveLength(3);
  expect(dialog.innerHTML.match(/data-adopt=/g)).toHaveLength(3);
  for(const label of ['A 清铃','B 双音','C 水滴']){
    expect(dialog.innerHTML).toContain('aria-label="试听 '+label+'"');
    expect(dialog.innerHTML).toContain('aria-label="采纳 '+label+'"');
  }
  await adopt[1].onclick();
  expect(values.get(pickupKey)).toBe('B');
  expect(fetched).not.toHaveBeenCalled();
  settings.muted=false;
  window.dispatchEvent(new Event('storage'));
  expect(listen.every(b=>!b.disabled)).toBe(true);
  await listen[2].onclick();
  expect(heard).toEqual([file('c')]);
  expect(selectedPickup()).toBe('B');
  expect(adopt[1].textContent).toBe('已选');
  dialog.onclose();
  sound.play('weapon_pickup');
  await vi.waitFor(()=>expect(heard).toEqual([file('c'),file('b')]));
  expect([...values.keys()]).toEqual([pickupKey]);
  expect(adoptPickup('A')).toBe(true);
  expect(selectedPickup()).toBe('A');
});

it('keeps the direct page silent until requested, with its own volume below the game mix',async()=>{
  const {ctx,values,heard,connect,fetched,gain}=setup();
  const created=vi.fn();
  const resume=vi.fn();
  const destination={};
  const bus={gain:{value:0},connect:vi.fn()};
  vi.stubGlobal('AudioContext',class {
    constructor(){
      created();
      const first={...ctx,state:'suspended',destination,createGain:vi.fn(ctx.createGain).mockReturnValueOnce(bus),
        resume:async()=>{resume(); first.state='running';}};
      return first;
    }
  });
  const level={valueAsNumber:60,value:'60',oninput:()=>{}};
  const output={textContent:''};
  const listen={disabled:false,dataset:{listen:'A'},onclick:async()=>{}};
  const adopt={dataset:{adopt:'A'},setAttribute:vi.fn(),onclick:()=>{}};
  const root={innerHTML:'',querySelector:()=>({}),querySelectorAll:(q:string)=>q==='[data-listen]'?[listen]:[adopt]};
  vi.stubGlobal('document',{querySelector:(q:string)=>q==='#sounds'?root:q==='#level'?level:output});
  await import('../src/weaponPickupPreview');
  for(const label of ['A · 清铃','B · 双音','C · 水滴']) expect(root.innerHTML).toContain(label);
  expect(created).not.toHaveBeenCalled();
  adopt.onclick();
  expect(values.get(pickupKey)).toBe('A');
  expect(fetched).not.toHaveBeenCalled();
  await listen.onclick();
  expect(created).toHaveBeenCalledOnce();
  expect(resume).toHaveBeenCalledOnce();
  expect(heard).toEqual([file('a')]);
  expect(gain.value).toBe(.65);
  expect(connect).toHaveBeenCalledWith(bus);
  expect(bus.connect).toHaveBeenCalledWith(destination);
  expect(bus.gain.value).toBeCloseTo(.6*.5*.25);
  level.valueAsNumber=0;
  level.oninput();
  expect(bus.gain.value).toBe(0);
  expect(listen.disabled).toBe(true);
  expect([...values.keys()]).toEqual([pickupKey]);
  const fsModule='node:fs';
  const {readFileSync}=await import(fsModule);
  expect(readFileSync(new URL('../weapon-pickup.html',import.meta.url),'utf8')).toContain('href="./first-night.html"');
});

it('cancels an outstanding unlock when returning to the game',async()=>{
  const {sound,ctx,fetched}=setup();
  ctx.state='suspended';
  let resume!:()=>void;
  Object.assign(ctx,{resume:()=>new Promise<void>(resolve=>{resume=resolve;})});
  const attempt=sound.previewPickup('A');
  sound.stopPickupPreview();
  ctx.state='running';
  resume();
  expect(await attempt).toBe(false);
  expect(fetched).not.toHaveBeenCalled();
});

it.each([undefined,'B'] as const)('plays one take for a real first-night mixed loot grant with choice %s',async choice=>{
  const {FirstNightWorld}=await import('../src/firstNight/world');
  const {MemoryStorage}=await import('../src/core/save');
  const {InputManager}=await import('../src/engine/input');
  const {sound,heard}=setup();
  const world=new FirstNightWorld(new MemoryStorage());
  world.startNew(1217);
  world.enterZoneImmediate('fn_woods',990,560);
  world.drainEvents();
  world.getZone().objects.push({kind:'loot',id:'pickup_audio',label:'手斧',x:990,z:560,
    items:[{id:'food',count:1},{id:'axe',count:1}]});
  if (choice) adoptPickup(choice);
  const idle=new InputManager().sampleAndReset();
  for(let i=0;i<60;i++) world.step(1/60,idle);
  const cues=world.drainEvents().filter(e=>e.type==='sfx')
    .map(e=>String(e.payload?.name)).filter(name=>['weapon_pickup','pickup','weapon_switch'].includes(name));
  expect(cues).toEqual(['weapon_pickup']);
  cues.forEach(name=>sound.play(name));
  await vi.waitFor(()=>expect(heard).toEqual([file(choice ? 'b' : 'c')]));
});

it('resolves every requested path to a complete non-silent local PCM file without audio output',async()=>{
  const fsModule='node:fs';
  const {readFileSync}=await import(fsModule);
  const {sound,fetched,heard}=setup();
  const samples=new Set<string>();
  for(const id of ['A','B','C'] as const) {
    await sound.previewPickup(id);
    const path=heard.at(-1);
    expect(path).toBe(file(id.toLowerCase()));
    const wav=readFileSync(new URL('../public/'+path,import.meta.url));
    expect(wav.toString('ascii',0,4)).toBe('RIFF');
    expect(wav.toString('ascii',8,12)).toBe('WAVE');
    expect(wav.readUInt16LE(20)).toBe(1);
    expect(wav.readUInt16LE(34)).toBe(16);
    const start=wav.indexOf('data')+8;
    expect(start).toBeGreaterThanOrEqual(44);
    const size=wav.readUInt32LE(start-4);
    expect(start+size).toBe(wav.length);
    expect(size/wav.readUInt32LE(28)).toBeLessThan(2);
    let peak=0;
    for(let i=start;i<start+size;i+=2) peak=Math.max(peak,Math.abs(wav.readInt16LE(i)));
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThan(32767);
    samples.add(wav.toString('base64',start,start+size));
  }
  expect(samples.size).toBe(3);
  expect(fetched).toHaveBeenCalledTimes(3);
});
