import {afterEach,expect,it,vi} from 'vitest';
import {fieldRight,healthSilhouette,iconCSS,objectiveCard,pausePanel,toastItem} from '../src/ui/field/fragments';
import {temperatureGauge, temperaturePosition} from '../src/firstNight/hudExtras';
import {mountLive} from '../src/uiLab/live';
import {previewWeaponDock} from '../src/ui/field/weaponDock';
import {recordPreview} from '../src/uiLab/records';
import {paint} from '../src/uiLab/preview';
import {DEFAULT_FIELD_PLAN,FIELD_PARTS,uniformFieldPlan} from '../src/ui/field/theme';

afterEach(()=>vi.unstubAllGlobals());

// Node-only sink for the production markup and the preview's single shadow tree.
function fixture() {
  const append = vi.fn();
  const buttons = Array.from({length:4},()=>({classList:{add:vi.fn()}}));
  const value={textContent:''};
  const gauge={querySelector:()=>value,classList:{toggle:vi.fn(),contains:()=>false},setAttribute:vi.fn(),
    style:{setProperty:vi.fn(),getPropertyValue:()=>''}};
  const shadow = {innerHTML:'',querySelector:(key:string)=>key==='#hud-root'?{querySelector:()=>gauge}:{append},querySelectorAll:()=>buttons};
  const host = {shadowRoot:null as null|typeof shadow,attachShadow:vi.fn(()=>{
    host.shadowRoot = shadow;
    return shadow;
  })};
  vi.stubGlobal('document',{createElement:()=>({})});
  vi.stubGlobal('localStorage',{getItem:vi.fn(),setItem:vi.fn()});
  return {host:host as unknown as HTMLElement,shadow,buttons,append,gauge,value,
    markup:()=>shadow.innerHTML.split('</style>').at(-1)!};
}

it('shares gameplay fragments across skins and stages without mounting a game or reading storage',()=>{
  const {host,markup,append}=fixture();
  for (const skin of ['A','C','E','base'] as const) {
    for (const scene of [0,1,2]) {
      mountLive(host,skin,scene,'all',0);
      const html=markup();
      expect(html.includes('data-field-skin=')).toBe(skin!=='base');
      expect(html).toContain('inert aria-hidden="true"');
      expect(html).toContain(objectiveCard(scene===1?'到床边休息至清晨':'回家上床休息','距天亮 10时35分'));
      expect(html).toContain(healthSilhouette(86,100,86,95,1,false));
      expect(html).toContain('id="hud-minimap-btn"');
      expect(html).toMatch(/id="btn-hud-inv" title="背包与存档 \[Tab\]">\s*<span class="keycap">Tab<\/span>/);
      expect(html).toContain('data-mark="home"');
      expect(html).toContain('data-base-icon');
      expect(html).toContain('data-field-icon');
      expect(html).not.toMatch(/<iframe|id="title-root"|bag-shell|onclick=/);
    }
  }
  expect(append).toHaveBeenCalledTimes(12);
  expect(host.attachShadow).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem).not.toHaveBeenCalled();
  expect(localStorage.setItem).not.toHaveBeenCalled();
});

it.each(['all','left','right','toast'])('matches each long notification location and raised attic layout in %s',focus=>{
  const {host,markup,append,shadow}=fixture();
  for (const [scene,name] of ['树林','霜叶村屋','末班货台'].entries()) {
    append.mockClear();
    mountLive(host,'C',scene,focus,2);
    expect(markup()).toContain('class="zone-title chroma-hud">'+name+'</div>');
    expect(markup().includes('hud-top-right stair-hud')).toBe(scene===1);
    expect(markup()).not.toContain('data-mark="home"');
    expect(append).toHaveBeenCalledTimes(3);
    expect(append.mock.calls[0][0].textContent).toBe('进入区域 · '+name);
    expect(shadow.innerHTML).not.toMatch(/#toast-root\s*\{\s*visibility:hidden/);
  }
});

it.each(['A','C','E','base'] as const)('guides the player to bed after setting home in %s',skin=>{
  const {host,markup,append}=fixture();
  mountLive(host,skin,1,'all',3);
  expect(markup()).toContain('到床边休息至清晨');
  expect(markup()).toContain('走到床边 · [E] 休息至清晨 (12/13)');
  expect(append.mock.calls[0][0].textContent).toContain('家已设在守林人木屋');
  mountLive(host,skin,1,'all',2);
  expect(markup()).toContain('在雪原设立第一个家');
  expect(markup()).not.toContain('(12/13)');
});

it('uses highway art for the route clue and the yard art at dusk',()=>{
  const {host,markup,append}=fixture();
  mountLive(host,'E',0,'all',3);
  expect(markup()).toContain('荒废雪原公路');
  expect(markup()).toContain('bg_highway.png');
  expect(markup()).toContain('ground_highway.png');
  expect(markup()).not.toMatch(/woods.png|night-thermo|data-mark=/);
  expect(append.mock.calls[0][0].textContent).toContain('西侧路灯');
  mountLive(host,'E',2,'all',3);
  expect(markup()).toContain('bg_white_yard.png');
  expect(markup()).toContain('>白线编组场</div>');
});

it('uses the real temperature gauge, frost state, trend and cursor',()=>{
  const {host,markup,value,gauge}=fixture();
  mountLive(host,'A',0,'all',1);
  expect(markup()).toContain(temperatureGauge());
  expect(value.textContent).toBe('32.8°C ↓↓');
  expect(gauge.classList.toggle).toHaveBeenCalledWith('freezing',true);
  expect(gauge.style.setProperty).toHaveBeenCalledWith('--cursor',temperaturePosition(32.8).toFixed(2)+'%');
  mountLive(host,'C',1,'all',0);
  expect(value.textContent).toBe('36.8°C ↑');
});

it('pairs each upper icon once with mutually exclusive base and skin display rules',()=>{
  const {host,markup}=fixture();
  for (const skin of ['base','A','C','E'] as const) {
    mountLive(host,skin,0,'all',0);
    expect(markup().match(/<svg data-base-icon /g)).toHaveLength(7);
    expect(markup().match(/<svg data-field-icon /g)).toHaveLength(7);
    for (const part of FIELD_PARTS) expect(markup().includes(`data-field-${part}="${skin}"`)).toBe(skin!=='base');
  }
  expect(iconCSS).not.toContain('data-field-skin');
  expect(iconCSS).toContain('#hud-root [data-field-icon], #modal-root .field-pause-icon { display:none }');
  expect(iconCSS).toContain('[data-field-pause] #modal-root .field-pause-icon { display:inline-flex }');
  for (const [part,wrapper] of Object.entries({
    status:'.armor-icon-stat',task:'.quest-entry-pill',zone:'.clock-inline',quick:'.hud-quick-btns .icon-key-btn',
  })) {
    const scope=`[data-field-${part}] #hud-root ${wrapper} >`;
    expect(iconCSS).toContain(scope+' [data-base-icon] { display:none !important }');
    expect(iconCSS).toContain(scope+' [data-field-icon] { display:inline-block }');
  }
});

it('applies only chosen parts inside .fit and clears stale choices on redraw',()=>{
  const {host,markup}=fixture();
  const plan=uniformFieldPlan('base');
  Object.assign(plan,{status:'A',task:'C',zone:'E',minimap:'A',pause:'C',weapon:'E',saves:'C'});
  const view={area:'pause',skin:'E',scene:0,state:1} as const;
  paint(host,view,plan);
  const attrs=markup().match(/<div class="fit"[^>]*>/)![0];
  expect(attrs.match(/data-field-\w+="\w+"/g)?.sort()).toEqual([
    'data-field-minimap="A"','data-field-pause="C"','data-field-saves="C"','data-field-status="A"',
    'data-field-task="C"','data-field-weapon="E"','data-field-zone="E"',
  ]);
  expect(markup().match(/class="field-pause-icon"/g)).toHaveLength(4);
  mountLive(host,{...uniformFieldPlan('base'),quick:'C'},1,'right',2);
  expect(markup()).toContain('data-field-quick="C"');
  expect(markup()).not.toMatch(/data-field-(status|task|zone|minimap|pause|skin)=/);
  paint(host,view);
  expect(markup()).toContain('data-field-skin="E"');
  paint(host,{...view,skin:'base'});
  expect(markup()).not.toMatch(/data-field-(skin|status|pause|quick)=/);
  expect(localStorage.setItem).not.toHaveBeenCalled();
});

it('keeps secondary SVG studies on view.skin regardless of the live plan',()=>{
  const {host,markup}=fixture();
  mountLive(host,'A',0,'all',0);
  const view={area:10,skin:'C',scene:0,state:1} as const;
  paint(host,view,uniformFieldPlan('A'));
  expect(markup()).toBe('<slot></slot>');
  const reference=host.innerHTML.replaceAll(/Study\d+/g,'Study');
  expect(reference).toContain('<svg');
  paint(host,view,uniformFieldPlan('E'));
  expect(host.innerHTML.replaceAll(/Study\d+/g,'Study')).toBe(reference);
  paint(host,{...view,skin:'A'});
  expect(host.innerHTML.replaceAll(/Study\d+/g,'Study')).not.toBe(reference);
});

it('keeps danger, long notifications and indoor samples distinct',()=>{
  const {host,markup,append}=fixture();
  mountLive(host,'A',0,'left',1);
  expect(markup()).toContain('饥饿');
  expect(markup()).toContain('is-critical');
  append.mockClear();
  mountLive(host,'C',2,'toast',2);
  expect(append).toHaveBeenCalledTimes(3);
  expect(append.mock.calls[1][0].className).toBe('toast-item');
  expect(toastItem('<strong>')).toEqual({className:'toast-item',textContent:'<strong>'});
  mountLive(host,'E',1,'right',3);
  expect(markup()).toContain('守林人木屋');
  mountLive(host,'E',2,'left',3);
  expect(markup()).toContain('白线 01 · 没有车头的末班车');
});

it('uses both actual pause variants and preserves the four button ids and feedback order',()=>{
  const {host,markup,buttons}=fixture();
  expect(pausePanel(false)).toContain('快速存档（槽位 #1）');
  expect(pausePanel(false)).not.toContain('journey-pause');
  for (const [i,key] of ['resume','settings','save','title'].entries()) {
    mountLive(host,'E',0,'pause',i);
    expect(markup()).toContain(pausePanel(true));
    expect(markup()).toContain('id="btn-pause-'+key+'"');
    expect(buttons[i].classList.add).toHaveBeenCalledTimes(1);
  }
});

it('retains the real key labels, clothing availability and prototype debug control',()=>{
  const data={zone:{name:'树林',threatLevel:1},day:2,clock:'07:30',clockIcon:'sun' as const,
    mapSvg:'',fn:true,stairs:true,hasCoat:false,coat:false,activeCoat:false,muted:true,
    keys:{outfit:'P',map:'J'}};
  const hud=fieldRight(data);
  expect(hud).not.toContain('btn-hud-outfit');
  expect(hud).toContain('背包与存档 [Tab]');
  expect(hud).toContain('世界地图 [J]');
  expect(hud).toContain('stair-hud');
  const classic=fieldRight({...data,fn:false});
  expect(classic).toContain('背包与存档 [Tab]');
  expect(classic).toContain('切换皮肤 [P]');
  expect(classic).toContain('调试与传送面板 [F1]');
});

it.each(['base','A','C','E'] as const)('paints every live lower HUD and record state on all backgrounds for %s',skin=>{
  const {host,markup,value,gauge,append}=fixture();
  for(const scene of [0,1,2]) for(const state of [0,1,2,3]){
    const view={skin,scene,state};
    paint(host,{...view,area:8});
    expect(markup()).toContain('data-focus="weapon"');
    expect(markup()).toContain(previewWeaponDock(state));
    expect(markup()).toContain(temperatureGauge());
    expect(markup()).not.toContain('bag-shell');
    paint(host,{...view,area:9});
    expect(markup()).toContain('data-focus="temperature"');
    expect(markup()).toContain(previewWeaponDock(1));
    expect(markup()).toContain(temperatureGauge());
    expect(value.textContent).toBe(['37.0°C →','34.9°C ↓','32.8°C ↓↓','35.4°C ↑↑'][state]);
    expect(gauge.classList.toggle).toHaveBeenLastCalledWith('freezing',state===2);
    paint(host,{...view,area:14});
    expect(markup()).toContain('data-focus="records"');
    expect(markup()).toContain('<div id="modal-root">'+recordPreview(state)+'</div>');
    expect(markup()).toContain('class="modal-backdrop bag-shell"');
    expect(markup().includes('data-field-skin=')).toBe(skin!=='base');
    expect(markup()).not.toMatch(/NaN|undefined|onclick=/);
  }
  expect(host.attachShadow).toHaveBeenCalledOnce();
  expect(append).not.toHaveBeenCalled();
  expect(localStorage.getItem).not.toHaveBeenCalled();
  expect(localStorage.setItem).not.toHaveBeenCalled();
});

it('uses only the saves choice for the inert title load preview and restores the game preview',()=>{
  const {host,markup,append}=fixture();
  const view={area:14,skin:'base',scene:1,state:4} as const;
  for(const saves of ['base','A','C','E'] as const){
    paint(host,view,{...DEFAULT_FIELD_PLAN,saves});
    expect(markup()).toContain(recordPreview(4));
    expect(markup()).toContain('bg_outpost.png');
    expect(markup()).not.toMatch(/id="(?:title|hud|modal)-root"|bag-shell|night-thermo/);
    expect(markup().includes('data-field-saves=')).toBe(saves!=='base');
    if(saves!=='base') expect(markup()).toContain('data-field-saves="'+saves+'"');
    expect(markup()).toContain('data-field-quests="A"');
  }
  paint(host,{...view,state:1},DEFAULT_FIELD_PLAN);
  expect(markup()).not.toContain('title-loads');
  expect(markup()).toContain(recordPreview(1));
  expect(append).not.toHaveBeenCalled();
  expect(localStorage.getItem).not.toHaveBeenCalled();
  expect(localStorage.setItem).not.toHaveBeenCalled();
});

it('keeps the release record pair separate from local choices and the base comparison',()=>{
  const current=fixture(), reference=fixture();
  for(const state of [0,1,2,3]){
    const view={area:14,skin:'base',scene:2,state} as const;
    paint(current.host,view,DEFAULT_FIELD_PLAN);
    paint(reference.host,view,uniformFieldPlan('base'));
    expect(current.markup()).toContain('data-field-quests="A"');
    expect(current.markup()).toContain('data-field-saves="C"');
    expect(reference.markup()).not.toMatch(/data-field-(quests|saves)=/);
    const modal=(html:string)=>html.split('<div id="modal-root">')[1];
    expect(modal(current.markup())).toBe(modal(reference.markup()));
    paint(current.host,view,{...DEFAULT_FIELD_PLAN,quests:'base',saves:'E'});
    expect(current.markup()).not.toContain('data-field-quests=');
    expect(current.markup()).toContain('data-field-saves="E"');
    expect(modal(current.markup())).toBe(modal(reference.markup()));
  }
  expect(localStorage.getItem).not.toHaveBeenCalled();
  expect(localStorage.setItem).not.toHaveBeenCalled();
});

it('keeps adjacent choices independent across panorama, zoom and base comparison',()=>{
  const current=fixture(), reference=fixture();
  const plan={...uniformFieldPlan('base'),weapon:'C',quests:'A',saves:'E'} as const;
  for(const area of ['all',8,9,14] as const){
    const view={area,skin:'base',scene:1,state:1} as const;
    paint(current.host,view,plan);
    paint(reference.host,view,{...plan,weapon:'base'});
    expect(current.markup()).toContain('data-field-weapon="C"');
    expect(reference.markup()).not.toContain('data-field-weapon=');
    for(const {markup} of [current,reference]){
      expect(markup()).not.toContain('data-field-temperature=');
      expect(markup()).toContain('data-field-quests="A"');
      expect(markup()).toContain('data-field-saves="E"');
      expect(markup()).toContain(previewWeaponDock(1));
      expect(markup()).toContain(temperatureGauge());
    }
  }
});
