import { FIELD_PARTS, fieldTrial, readFieldPlan, uniformFieldPlan } from '../src/ui/field/theme';
import { areaPriority, firstState, locate, project, targets } from '../src/uiLab/selection';
import { afterEach, expect, it, vi } from 'vitest';
import { areas, more, skins, start, states, isStudy } from '../src/uiLab/catalog';
import { reviewKey, reviewOrder, reviewLabel } from '../src/uiLab/review';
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
  expect(start('?type=12').state).toBe(3);
  expect(start('?type=12&state=0').state).toBe(0);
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
  for(const [area] of more.filter(([id])=>isStudy(id))) for(const skin of skins) for(const state of states(area).keys()) {
    const {host}=container(skin);
    paint(host as unknown as HTMLElement,{area,skin,state,scene:0});
    expect(host.innerHTML.startsWith('<svg')).toBe(true);
    expect(host.innerHTML).not.toMatch(/NaN|undefined|FL (Sans|Serif|Kai)|foreignObject/);
  }
});

it('renders weapons, temperature and records with the live original and the three finishes',()=>{
  vi.stubGlobal('document',{createElement:()=>({})});
  for(const [area,focus] of [[8,'weapon'],[9,'temperature'],[14,'records']] as const)
    for(const skin of ['base',...skins] as const) for(const state of states(area).keys()){
      const {host,shadow}=container(skin);
      paint(host as unknown as HTMLElement,{area,skin,state,scene:0});
      const frame=shadow.innerHTML.split('</style>').pop()!;
      expect(frame).toContain('data-focus="'+focus+'"');
      expect(frame).toContain(area===8?'weapon-carousel-stage':area===9?'night-thermo':state===4?'title-loads':'bag-shell');
      expect(frame.includes('data-field-skin=')).toBe(skin!=='base');
      expect(host.innerHTML).toBe('');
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
  expect(states(14)).toEqual(['任务日志','第一夜存档','原型存档','确认覆盖','标题读档']);
  expect([0,1,2,3,4].map(i=>targets(14,i)[0])).toEqual(['quests','saves','saves','saves','saves']);
  expect(start('?type=14&state=4')).toMatchObject({area:14,state:4});
  expect(areaPriority(14,['saves','weapon'])).toBe(0);
  expect(firstState(14,['saves'])).toBe(1);
  expect(firstState(10,['items'])).toBe(1);
  expect(firstState(16,['travel'])).toBe(6);
});

async function page(initialPlan?:string,search=''){
  vi.resetModules();
  const data=new Map([['frostleaf.ui-lab.3.1.v1','old picks'],['frostleaf.first-night.v1.manual','player save']]);
  if(initialPlan)data.set('frostleaf.field-skin.v1',initialPlan);
  const setItem=vi.fn((k:string,v:string)=>data.set(k,v));
  const removeItem=vi.fn((k:string)=>data.delete(k));
  vi.stubGlobal('localStorage',{getItem:(k:string)=>data.get(k)??null,setItem,removeItem});
  vi.stubGlobal('location',{search});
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
  return {root,large,notice,click,frame,base,data,setItem,removeItem,sync:()=>sync(),current:()=>rendered[0]};
}

it('shares the title load adoption with both save pages and leaves quests and player data alone',async()=>{
  const {click,frame,data,setItem}=await page(undefined,'?type=14&state=4');
  const original=readFieldPlan();
  expect(frame(0)).toContain('title-loads');
  expect(frame(0)).toContain('data-field-saves="C"');
  expect(setItem).not.toHaveBeenCalled();
  click('adopt:E');
  expect(readFieldPlan()).toEqual({...original,saves:'E'});
  for(const i of [1,2,3,4]){
    click('state:'+i);
    expect(frame(0)).toContain('data-field-saves="E"');
    expect(frame(0)).toContain(i===4?'title-loads':'bag-shell');
  }
  click('state:0');
  expect(frame(0)).toContain('data-field-quests="A"');
  expect(data.get('frostleaf.first-night.v1.manual')).toBe('player save');
});

it('reopens the existing plan without accepting a revised weapon or replacing original temperature',async()=>{
  const key='frostleaf.field-skin.v1';
  const snapshot='mix1-EECAAAECC0AEEEEAEAAEEEEEE';
  const {root,large,click,frame,data,setItem,removeItem,sync}=await page(snapshot);
  const plan=readFieldPlan();
  expect(plan).toMatchObject({weapon:'C',temperature:'base',quests:'A',saves:'E'});
  expect(reviewOrder(plan,{}).slice(0,5)).toEqual(['weapon','quests','saves','danger','settings']);
  expect(reviewLabel('temperature',plan,{})).toBe('');
  expect(frame(0)).toContain('data-focus="weapon"');
  expect(root.innerHTML).toContain('旧选 C');
  expect(root.innerHTML).not.toContain('✓ 已选');
  for(const mark of ['暖白断线','微金属刻度','淡弧测绘'])expect(root.innerHTML).toContain(mark);
  const nav=root.innerHTML.split('<details>')[0];
  expect(nav).toContain('data-action="area:8"');
  expect(nav).toContain('data-action="area:14"');
  click('skin:A');click('state:2');
  expect(frame(0)).toContain('data-field-weapon="A"');
  expect(root.innerHTML).toContain('data-action="adopt:C" aria-pressed="true"');
  expect(root.innerHTML).toContain('✓ 旧选');
  click('expand');click('compare');
  expect(large.innerHTML.match(/data-preview=/g)).toHaveLength(2);
  click('close');click('compare');click('area:9');
  expect(root.innerHTML).toContain('已选 · 原版');
  expect(root.innerHTML).toContain('data-action="reset" aria-pressed="true"');
  expect(root.innerHTML).toContain('预览 · 原版');
  expect(frame(0)).not.toContain('data-field-temperature=');
  expect(root.innerHTML).toContain('first-night.html?ui='+snapshot);
  click('area:8');
  expect(setItem).not.toHaveBeenCalled();
  expect(removeItem).not.toHaveBeenCalled();
  click('adopt:C');
  expect(setItem).toHaveBeenCalledExactlyOnceWith(reviewKey,JSON.stringify({weapon:'C'}));
  expect(root.innerHTML).toContain('✓ 已选');
  click('adopt:C');
  expect(setItem).toHaveBeenCalledTimes(1);
  vi.resetModules();
  await import('../src/uiLab/main');
  expect(frame(0)).toContain('data-focus="records"');
  expect(root.innerHTML).toContain('待复核 · A');
  expect(root.innerHTML).not.toContain('dock-sample');
  expect(root.innerHTML).toContain('data-action="adopt:A" aria-pressed="true"');
  click('adopt:A');click('area:14');
  expect(root.innerHTML.indexOf('data-action="area:14"')).toBeLessThan(root.innerHTML.indexOf('data-action="area:8"'));
  expect(root.innerHTML).toContain('data-action="state:1" aria-pressed="true"');
  expect(root.innerHTML).toContain('data-action="adopt:E" aria-pressed="true"');
  expect(root.innerHTML).toContain('待复核 · E');
  data.set(reviewKey,JSON.stringify({weapon:'C',quests:'A',saves:'E'}));sync();
  expect(root.innerHTML).toContain('已选 · E');
  expect(data.get(key)).toBe(snapshot);
  click('mine');
  const order=()=>[...root.innerHTML.matchAll(/data-part="(\w+)"/g)].map(m=>m[1]);
  const before=order();
  expect(before.slice(0,2)).toEqual(['danger','settings']);
  click('adopt:danger:'+plan.danger);
  expect(order()).toEqual(before);
  click('mine');click('mine');
  expect(order()[0]).toBe('settings');
  click('part:settings');expect(root.innerHTML).toContain('Esc → 设置');
  click('area:12');
  expect(root.innerHTML).toContain('data-action="state:3" aria-pressed="true"');
  click('area:8'); click('reset');
  expect(readFieldPlan()).toEqual({...plan,weapon:'base'});
  expect(frame(0)).not.toContain('data-field-weapon=');
  expect(root.innerHTML).toContain('已选 · 原版');
});

it('shows the project mix on first visit and only records an explicit edit',async()=>{
  const {root,click,frame,data,setItem,removeItem,sync}=await page();
  const defaults=readFieldPlan();
  const key='frostleaf.field-skin.v1';
  expect(fieldTrial(defaults)).toBe('?ui=mix1-EECAAAECC0AEEEEACAAEEEEEE');
  expect(frame(0)).toContain('data-focus="all"');
  expect(frame(0)).toContain('data-field-weapon="C"');
  expect(frame(0)).not.toContain('data-field-temperature=');
  expect(root.innerHTML).toContain('项目默认');
  click('mine');
  expect(root.innerHTML).not.toMatch(/旧选|未选择|待复核|新版重选|核对入口/);
  click('part:weapon');
  expect(root.innerHTML).toContain('默认 · C');
  expect(root.innerHTML).toContain('✓ 默认');
  click('area:14');click('state:1');
  expect(root.innerHTML).toContain('默认 · C');
  click('area:9');
  expect(root.innerHTML).toContain('默认 · 原版');
  expect(removeItem).not.toHaveBeenCalled();
  expect(setItem).not.toHaveBeenCalled();
  click('area:toast');click('adopt:A');
  expect(readFieldPlan()).toEqual({...defaults,toast:'A'});
  vi.resetModules();
  await import('../src/uiLab/main');
  expect(frame(0)).toContain('data-focus="all"');
  expect(root.innerHTML).not.toMatch(/旧选|待核对/);
  data.set(key,'base');sync();
  expect(frame(0)).not.toContain('data-field-weapon=');
  data.delete(key);sync();
  expect(root.innerHTML).toContain('项目默认');
  expect(frame(0)).toContain('data-field-weapon="C"');
  click('restore');click('confirm');
  expect(data.get(key)).toBe('base');
  vi.resetModules();
  await import('../src/uiLab/main');
  expect(frame(0)).not.toContain('data-field-weapon=');
  expect(root.innerHTML).not.toMatch(/项目默认|待核对/);
});

it('distinguishes a local selection equal to the release from an implicit default',async()=>{
  const key='frostleaf.field-skin.v1';
  const {root,frame,data,setItem,removeItem,sync}=await page('mix1-EECAAAECC0AEEEEACAAEEEEEE');
  expect(frame(0)).toContain('data-focus="weapon"');
  expect(root.innerHTML).toContain('旧选 C');
  data.delete(key);sync();
  expect(root.innerHTML).toContain('项目默认');
  expect(root.innerHTML).not.toMatch(/旧选|未选择|新版重选/);
  data.set(key,'mix1-invalid');sync();
  expect(root.innerHTML).toContain('项目默认');
  expect(setItem).not.toHaveBeenCalled();
  expect(removeItem).not.toHaveBeenCalled();
});

it('never writes from preview, compare or zoom and only applies explicit actions via the field key',async()=>{
  const {root,large,notice,click,frame,base,data,setItem,removeItem,sync,current}=await page('base','?style=C&scene=1&state=2');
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
  expect(current().host.innerHTML.startsWith('<svg')).toBe(true);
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
  expect(root.innerHTML).toContain('href="./first-night.html" target="_blank" rel="noopener">跟随采纳');
  expect(root.innerHTML).toContain('固定搭配');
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
  expect(removeItem).not.toHaveBeenCalled();
  expect(data.get('frostleaf.field-skin.v1')).toBe('base');
  expect([...data.keys()]).toEqual(['frostleaf.ui-lab.3.1.v1','frostleaf.first-night.v1.manual','frostleaf.field-skin.v1',reviewKey]);
  expect([...data.values()].slice(0,2)).toEqual(['old picks','player save']);
});
