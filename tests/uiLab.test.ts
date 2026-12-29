import { FIELD_PARTS, fieldTrial, readFieldPlan, uniformFieldPlan } from '../src/ui/field/theme';
import { locate, project, targets } from '../src/uiLab/selection';
import { afterEach, expect, it, vi } from 'vitest';
import { areas, more, skins, start, states } from '../src/uiLab/catalog';
import { paint } from '../src/uiLab/preview';
import { temperaturePosition } from '../src/firstNight/hudExtras';

afterEach(()=>vi.unstubAllGlobals());

it('maps the active links and safely retires unrelated legacy links',()=>{
  const initial={area:'all',skin:'E',state:0,scene:0};
  for(const query of ['','?mode=hud','?type=1&style=A','?type=13','?style=B&type=2',
    '?type=7&style=D','?font=2&type=4','?style=A&style=C','?type=__proto__'])
    expect(start(query)).toEqual(initial);
  for(const [type,area] of [[2,'pause'],[4,'left'],[6,'left'],[7,'right'],[10,'toast']])
    expect(start('?type='+type+'&style=C&state=3')).toEqual({...initial,area,skin:'C',state:3});
  expect(start('?mode=hud&style=A')).toEqual({...initial,skin:'A'});
  expect(start('?type=12&state=5').state).toBe(5);
  expect(start('?type=16&state=7').state).toBe(0);
  expect(start('?scene=1&state=2')).toEqual({...initial,scene:1,state:2});
  expect(start('?type=7&scene=2&state=3')).toEqual({...initial,area:'right',scene:2,state:3});
  for(const bad of ['-1','3','01','1e0','1.0','1&scene=2',''])
    expect(start('?scene='+bad+'&state=2')).toEqual({...initial,state:2});
});

function container(skin:string) {
  const stack:unknown[]=[];
  const active:number[]=[];
  const value={textContent:''}, attrs=new Map<string,string>(), style=new Map<string,string>();
  const flags=new Set<string>();
  const gauge={
    querySelector:(key:string)=>key==='.thermo-value'?value:null,
    classList:{contains:(k:string)=>flags.has(k),toggle:(k:string,on:boolean)=>on?flags.add(k):flags.delete(k)},
    setAttribute:(k:string,v:string)=>attrs.set(k,v),
    style:{getPropertyValue:(k:string)=>style.get(k)??'',setProperty:(k:string,v:string)=>style.set(k,v)},
  };
  const hud={querySelector:(key:string)=>key==='.night-thermo'?gauge:null};
  const shadow={innerHTML:'',querySelector:(key:string)=>key==='#hud-root'?hud:{append:(el:unknown)=>stack.push(el)},
    querySelectorAll:()=>[0,1,2,3].map(i=>({classList:{add:()=>active.push(i)}}))};
  const host={dataset:{preview:skin},innerHTML:'',attachShadow:()=>shadow};
  return {host,shadow,active,stack,value,attrs,style,flags};
}

it('mounts the actual five live areas in independent shadow roots for all scenes, states and baseline',()=>{
  vi.stubGlobal('document',{createElement:()=>({})});
  for(const [area] of areas) for(const skin of ['base',...skins] as const)
    for(const scene of [0,1,2]) for(const state of [0,1,2,3]){
      const {host,shadow,active,stack,value,attrs,style,flags}=container(skin);
      paint(host as unknown as HTMLElement,{area,skin,state,scene});
      const frame=shadow.innerHTML.split('</style>').pop()!;
      expect(frame.includes('id="game-stage"')).toBe(true);
      expect(frame.includes('data-focus="'+area+'"')).toBe(true);
      expect(frame.includes('data-field-skin="'+skin+'"')).toBe(skin!=='base');
      expect(frame.includes('hp-sil-mask')).toBe(true);
      if(skin==='base') expect(frame.includes('data-field-skin=')).toBe(false);
      const rail=area!=='pause' && state===3 && scene!==1;
      const cold=area!=='pause' && state===1;
      const temp=cold?32.8:scene===1?36.8:36.2;
      expect(frame.includes('night-thermo')).toBe(!rail);
      expect(attrs.get('aria-valuenow')).toBe(rail?undefined:String(temp));
      expect(style.get('--cursor')).toBe(rail?undefined:temperaturePosition(temp).toFixed(2)+'%');
      expect(flags.has('freezing')).toBe(cold);
      expect(value.textContent).toBe(rail?'':temp+'°C '+(cold?'↓↓':scene===1?'↑':'↓'));
      if(area==='pause') expect(active).toEqual([state]);
      else expect(stack.length).toBeGreaterThan(0);
      expect(host.innerHTML).toBe('');
    }
});
it('retains secondary drawings only for the three current finishes',()=>{
  expect(skins).toEqual(['A','C','E']);
  for(const [area] of more) for(const skin of skins) for(const state of states(area).keys()) {
    const {host}=container(skin);
    paint(host as unknown as HTMLElement,{area,skin,state,scene:0});
    expect(host.innerHTML.startsWith('<svg')).toBe(true);
    expect(host.innerHTML).not.toMatch(/NaN|undefined|FL (Sans|Serif|Kai)|foreignObject/);
  }
});

it('routes all 25 parts and keeps shared variants on the same part',()=>{
  for(const part of FIELD_PARTS){
    const {area,state}=locate(part);
    expect(states(area)[state]).toBeTruthy();
    expect(targets(area,state)).toContain(part);
  }
  expect(targets('all',0)).toEqual(['status','task','toast','zone','minimap','quick']);
  expect([0,1,2,3].map(i=>targets(10,i)[0])).toEqual(['cue','items','items','dawn']);
  expect([0,1,2,3].map(i=>targets(14,i)[0])).toEqual(['quests','saves','saves','saves']);
});

it('never writes from preview, compare or zoom and only applies explicit actions via the field key',async()=>{
  const data=new Map([['frostleaf.ui-lab.3.1.v1','old picks'],['frostleaf.first-night.v1.manual','player save']]);
  const setItem=vi.fn((k:string,v:string)=>data.set(k,v));
  const removeItem=vi.fn((k:string)=>data.delete(k));
  vi.stubGlobal('localStorage',{getItem:(k:string)=>data.get(k)??null,setItem,removeItem});
  vi.stubGlobal('location',{search:'?style=C&scene=1&state=2'});
  let sync=()=>{};
  let rendered:ReturnType<typeof container>[]=[];
  vi.stubGlobal('window',{addEventListener:(event:string,fn:()=>void)=>{if(event==='storage')sync=fn;},setTimeout:()=>0});
  const buttons:Record<string,(e:unknown)=>void>={};
  const pan={clientHeight:400,clientWidth:640,scrollLeft:0,scrollTop:0,scrollHeight:400,scrollWidth:640};
  function surface() {
    return {innerHTML:'',open:false,showModal(){this.open=true;},close(){this.open=false;},
      replaceChildren(){this.innerHTML='';},addEventListener(){},
      querySelector:(s:string)=>s==='.pan'?pan:null,
      querySelectorAll(){rendered=[...this.innerHTML.matchAll(/data-preview="([^"]+)"/g)].map(m=>container(m[1]));return rendered.map(c=>c.host);}};
  }
  const root=surface(),large=surface(),notice={textContent:''};
  vi.stubGlobal('document',{querySelector:(s:string)=>s==='#lab'?root:s==='#large'?large:notice,
    createElement:()=>({}),addEventListener:(k:string,f:(e:unknown)=>void)=>{buttons[k]=f;}});
  await import('../src/uiLab/main');
  const click=(action:string)=>buttons.click({target:{closest:()=>({dataset:{action}})}});
  const base=uniformFieldPlan('base');
  const frame=(i:number)=>rendered[i].shadow.innerHTML.split('</style>').pop()!;
  expect(root.innerHTML).toContain('first-night.html'+fieldTrial(project(base,targets('all',0),'C')));
  expect(frame(0)).toContain('data-field-task="C"');
  expect(frame(0)).not.toMatch(/data-field-(weapon|temperature)=/);
  expect(root.innerHTML).toContain('data-action="scene:1" aria-pressed="true"');
  expect(root.innerHTML).toContain('data-action="state:2" aria-pressed="true"');
  click('state:3');
  for(const scene of [1,0,2,1]) {
    click('scene:'+scene);
    expect(root.innerHTML).toContain('data-action="scene:'+scene+'" aria-pressed="true"');
    expect(root.innerHTML).toMatch(new RegExp('data-action="state:3" aria-pressed="true"[^>]*>'+(scene===1?'室内安家':'白线任务')));
  }
  expect(root.innerHTML).not.toMatch(/标题|背包|字体选择|霜面棱镜|炉火工坊/);
  click('area:pause');click('state:2');click('scene:2');click('skin:A');click('compare');
  expect(root.innerHTML).toContain('data-preview="base"');
  click('expand');click('plus');
  expect(large.innerHTML).toContain('125%');
  expect(large.innerHTML.match(/data-preview=/g)).toHaveLength(2);
  click('close');click('compare');click('skin:base');click('area:15');
  expect(root.innerHTML).toContain('辅助示意图');
  expect(rendered[0].host.innerHTML.startsWith('<svg')).toBe(true);
  expect(root.innerHTML).toContain('first-night.html'+fieldTrial({...base,map:'E'}));
  expect(setItem).not.toHaveBeenCalled();
  expect(removeItem).not.toHaveBeenCalled();
  click('adopt:A');click('area:left');click('adopt:C');
  click('scope:task');click('adopt:E');
  expect(readFieldPlan()).toEqual({...base,map:'A',status:'C',task:'E'});
  click('area:right');click('scope:minimap');click('skin:A');click('compare');
  for(const i of [0,1]){
    expect(frame(i)).toContain('data-field-task="E"');
    expect(frame(i)).toContain('data-field-status="C"');
    expect(frame(i)).not.toMatch(/data-field-(quick|zone)=/);
  }
  expect(frame(0)).not.toContain('data-field-minimap="A"');
  expect(frame(1)).toContain('data-field-minimap="A"');
  click('adopt:A');click('mine');
  expect(root.innerHTML.match(/class="part-row"/g)).toHaveLength(25);
  for(const p of FIELD_PARTS) for(const k of skins)
    expect(root.innerHTML).toContain('data-action="adopt:'+p+':'+k+'"');
  for(const p of FIELD_PARTS){
    const before=readFieldPlan();
    for(const k of skins){
      click('adopt:'+p+':'+k);
      expect(readFieldPlan()).toEqual({...before,[p]:k});
    }
    click('reset:'+p);
    expect(readFieldPlan()).toEqual({...before,[p]:'base'});
    if(before[p]!=='base')click('adopt:'+p+':'+before[p]);
  }
  click('adopt:quick:C');click('reset:task');
  expect(readFieldPlan()).toEqual({...base,map:'A',status:'C',minimap:'A',quick:'C'});
  click('part:craft');click('state:6');click('adopt:E');
  expect(readFieldPlan().travel).toBe('E');
  vi.resetModules();
  location.search='';
  const writes=setItem.mock.calls.length;
  await import('../src/uiLab/main');
  expect(frame(0)).toContain('data-field-quick="C"');
  expect(frame(0)).toContain('data-field-minimap="A"');
  data.set('frostleaf.field-skin.v1','C');sync();
  expect(frame(0)).toContain('data-field-skin="C"');
  expect(setItem).toHaveBeenCalledTimes(writes);
  setItem.mockImplementationOnce(()=>{throw new Error('storage denied');});
  click('adopt:A');
  expect(notice.textContent).toContain('未能保存');
  expect(readFieldPlan()).toEqual(uniformFieldPlan('C'));
  click('skin:E');click('apply');
  expect(readFieldPlan()).toEqual(uniformFieldPlan('C'));
  click('confirm');
  expect(readFieldPlan()).toEqual(uniformFieldPlan('E'));
  click('restore');click('cancel');
  expect(removeItem).not.toHaveBeenCalled();
  click('restore');click('confirm');
  expect(removeItem).toHaveBeenCalledExactlyOnceWith('frostleaf.field-skin.v1');
  expect([...data.values()]).toEqual(['old picks','player save']);
});
