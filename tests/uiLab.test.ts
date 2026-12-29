import { afterEach, expect, it, vi } from 'vitest';
import { adopt, applyAll, catalog, cropFor, fonts, hudIds, restore, scenes, storageKey, styles, summary } from '../src/uiLab/catalog';
import { renderScene } from '../src/uiLab/scenes';
import { preview } from '../src/uiLab/preview';

afterEach(()=>vi.unstubAllGlobals());

it('keeps only valid, independent style and font choices in lab storage',()=>{
  const picks=applyAll({style:2,font:0});
  adopt(picks,2,{style:2,font:1});
  adopt(picks,3,{style:2,font:0});
  const saved=restore(JSON.stringify({picks,font:1}));
  expect(saved.picks[1]).toEqual({style:2,font:0});
  expect(saved.picks[2]).toEqual({style:2,font:1});
  expect(saved.picks[3]).toBeUndefined();
  expect(summary(saved.picks)).toContain('02 Esc 暂停菜单　C 短波电台 / 宋体');
  expect(restore('{bad')).toEqual({picks:{},font:0});
  expect(restore('{"picks":{"1":{"style":5,"font":0},"2":{"style":1,"font":3},"17":{"style":0,"font":0}}}').picks).toEqual({});
});

function validate(svg:string) {
  const ids=Array.from(svg.matchAll(/\bid="([^"]+)"/g),m=>m[1]);
  const defs=new Set(ids);
  expect(defs.size).toBe(ids.length);
  const missing=Array.from(svg.matchAll(/(?:url\(#|href="#)([\w-]+)/g),m=>m[1]).filter(id=>!defs.has(id));
  expect(missing).toEqual([]);
  expect(svg).not.toMatch(/NaN|undefined|Infinity|foreignObject|<script\b/);
}
it('assembles all 350 views, with independent prefixes and scene-specific crops',()=>{
  expect(catalog).toHaveLength(16);
  expect(fonts).toHaveLength(3);
  expect(styles).toHaveLength(5);
  expect(scenes).toHaveLength(4);
  let total=0;
  for (const {id,states} of catalog) {
    expect(states).toHaveLength(id===10?5:id===12?6:id===16?7:4);
    for (let state=0;state<states.length;state++) {
      const strip=styles.map(([code],style)=>preview({id,style,state,scene:state%4,font:style%3},'Test'+code,true)).join('');
      total+=styles.length;
      validate(strip);
      expect(strip.includes('<g font-family="') && !/<g font-family="[^"]+"><\/g>/.test(strip),id+'/'+state).toBe(true);
      expect(strip.split('viewBox="'+(cropFor(id,state)??'0 0 1280 720')+'"').length).toBeGreaterThanOrEqual(6);
      for(const [font] of fonts) expect(strip).toContain(font);
    }
  }
  expect(total).toBe(350);
});
it('uses the item and state in the backdrop and reserves the full screen for aim and damage',()=>{
  for(const [id,state] of [[10,0],[10,4],[11,1],[11,3],[12,4],[12,5]]) {
    const svg=preview({id,state,scene:0,style:0,font:0},'Shot',true);
    expect(svg.includes(renderScene(0,'ShotG',id,state))).toBe(true);
    if(id===12) expect(svg).toContain('viewBox="0 0 1280 720"');
    if(id===10&&state===4) expect(svg).toContain('viewBox="330 0 620 180"');
  }
});
it('composes the six HUD layers with each saved font and a full-sized backdrop',()=>{
  const picks=applyAll({style:1,font:1});
  picks[7]={style:2,font:2};
  const svg=preview({id:5,state:2,scene:2,style:0,font:0},'Mixed',true,picks);
  validate(svg);
  expect(svg.includes(renderScene(2,'MixedG',0,0))).toBe(true);
  expect(svg).toContain('viewBox="0 0 1280 720"');
  for(const id of hudIds) expect(svg).toContain('MixedU'+id+'X');
  expect(svg).toContain('FL Kai');
  expect(svg).toContain('FL Serif');
});

it('operates the actual picker with in-memory click, keyboard, dialog and isolated storage substitutes',async()=>{
  const writes=new Map<string,string>();
  const handlers:Record<string,(e:unknown)=>void>={};
  const root={innerHTML:'',querySelector:()=>null};
  const pan={clientHeight:400,clientWidth:640,scrollLeft:0,scrollTop:0,scrollHeight:400,scrollWidth:640};
  const sheet={innerHTML:'',open:false,dataset:{},querySelector:()=>pan,showModal(){this.open=true;},close(){this.open=false;},
    replaceChildren(){this.innerHTML='';},addEventListener(){}};
  vi.stubGlobal('localStorage',{getItem:(k:string)=>writes.get(k)??null,setItem:(k:string,v:string)=>writes.set(k,v)});
  vi.stubGlobal('document',{querySelector:(q:string)=>q==='#lab'?root:q==='#sheet'?sheet:{},
    addEventListener:(k:string,fn:(e:unknown)=>void)=>{handlers[k]=fn;}});
  await import('../src/uiLab/main');
  const click=(doIt:string)=>handlers.click({target:{closest:()=>({dataset:{do:doIt}})}});
  const key=(code:string)=>handlers.keydown({code,preventDefault(){}});
  expect(root.innerHTML.match(/class="mini"/g)).toHaveLength(5);
  click('hud');
  expect(root.innerHTML.includes(renderScene(0,'StageMainG',0,0))).toBe(true);
  expect(root.innerHTML.includes('data-do="adopt"')).toBe(false);
  click('adopt');expect(writes.size).toBe(0);
  click('hud');
  expect(root.innerHTML.includes(renderScene(3,'StageMainG',1,0))).toBe(true);
  click('guide');
  for(const entry of catalog) expect(sheet.innerHTML).toContain(entry.states.join(' / '));
  click('go:10');click('crop');key('Digit5');
  expect(root.innerHTML.match(/viewBox="330 0 620 180"/g)).toHaveLength(6);
  click('go:12');click('compare');key('Digit6');click('zoom');
  expect(sheet.innerHTML).toContain('战斗危险 · 瞄准');
  expect((sheet.innerHTML+root.innerHTML).includes('data-do="crop"')).toBe(false);
  key('Digit7');expect(sheet.innerHTML).toContain('战斗危险 · 瞄准');
  click('close');click('go:16');key('Digit7');
  expect(root.innerHTML).toContain('1–7 状态');
  expect(root.innerHTML).toContain('data-do="state:6" aria-pressed="true"');
  click('go:8');click('style:3');click('font:2');click('adopt');
  expect(restore(writes.get(storageKey)!).picks[8]).toEqual({style:3,font:2});
  click('compare');click('pin');key('ArrowRight');key('Digit4');
  expect(root.innerHTML).toContain('参考　D  炉火工坊');
  expect(root.innerHTML).toContain('当前　E  白线测绘');
  const before=writes.get(storageKey);
  click('hud');
  const mine=root.innerHTML;
  expect(mine.match(/data-do="mix:/g)).toHaveLength(6);
  expect(mine).toContain('已选 · D  炉火工坊 · 楷体');
  for(let style=0;style<5;style++) {
    click('mix:'+style);
    const expected=preview({id:8,state:3,style,font:2,scene:0},'StageMain',false,{});
    expect(root.innerHTML.includes(expected)).toBe(true);
    expect(root.innerHTML.match(/<small>预览 · /g)).toHaveLength(6);
    expect(root.innerHTML.includes('data-do="adopt"')).toBe(false);
  }
  click('mix:mine');
  expect(root.innerHTML===mine).toBe(true);
  click('mix:1');click('zoom');click('plus');
  expect(sheet.innerHTML).toContain('整套预览 · B  霜面棱镜');
  validate(root.innerHTML+sheet.innerHTML);
  expect(sheet.innerHTML).toContain('125%');
  click('close');click('hud');
  expect(root.innerHTML).toContain('E  白线测绘 · 楷体');
  expect(writes.get(storageKey)).toBe(before);
  click('all');click('confirm');
  expect(Object.keys(restore(writes.get(storageKey)!).picks)).toHaveLength(16);
  click('undo');click('summary');
  expect(sheet.innerHTML).toContain('08 武器弹药　D 炉火工坊 / 楷体');
  expect([...writes.keys()]).toEqual([storageKey]);
});

it('opens only valid preview links without writing selections or game settings',async()=>{
  const saved=JSON.stringify({picks:{2:{style:3,font:1}},font:0});
  const setItem=vi.fn();
  vi.stubGlobal('localStorage',{getItem:(key:string)=>key===storageKey?saved:null,setItem});
  const root={innerHTML:''};
  vi.stubGlobal('document',{querySelector:(q:string)=>q==='#lab'?root:{addEventListener(){}},addEventListener(){}});
  async function open(search:string) {
    vi.resetModules();
    vi.stubGlobal('location',{search});
    await import('../src/uiLab/main');
    expect(setItem).not.toHaveBeenCalled();
    return root.innerHTML;
  }
  const defaults=await open('');
  expect((await open('?type=2')).includes('02</small> Esc 暂停菜单')).toBe(true);
  const custom=await open('?type=2&style=B&font=2');
  expect(custom.includes('B  霜面棱镜 · 楷体')).toBe(true);
  expect(custom.includes('本类已选　D  炉火工坊 · 宋体')).toBe(true);
  const damage=await open('?type=12&state=4');
  expect(damage.includes('data-do="state:4" aria-pressed="true"')).toBe(true);
  expect(damage.includes('data-do="crop"')).toBe(false);
  expect((await open('?type=13')).includes('13</small> Tab 背包与四槽')).toBe(true);
  const mine=await open('?mode=hud');
  expect(mine.includes(renderScene(0,'StageMainG',0,0))).toBe(true);
  expect(mine.includes('data-do="mix:mine" aria-pressed="true"')).toBe(true);
  const full=await open('?mode=hud&style=E');
  expect(full.includes('data-do="mix:4" aria-pressed="true"')).toBe(true);
  expect(full.includes(preview({id:1,style:4,font:0,state:0,scene:0},'StageMain',false,{}))).toBe(true);
  expect((await open('?mode=hud&style=F'))===mine).toBe(true);
  expect(await open('?type=2&state=4&style=b&font=3')).toBe(await open('?type=2'));
  for(const query of ['?type=17&mode=HUD&font=-1','?type=02&font=1.0&style=BB','?type=13&type=2&state=1e0','?type=0&state=-1'])
    expect((await open(query))===defaults).toBe(true);
});
