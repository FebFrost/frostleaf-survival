import {afterEach,expect,it,vi} from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { FirstNightWorld } from '../src/firstNight/world';
import { fieldAttributes, uniformFieldPlan } from '../src/ui/field/theme';
import { recordPreview } from '../src/uiLab/records';
import { withNightBag } from './nightBagFixture';

afterEach(()=>vi.unstubAllGlobals());

it('keeps grid layout after bag defaults and uses only existing artwork',async()=>{
  const fsModule='node:fs';
  const {readFileSync,existsSync}=await import(fsModule);
  const source=(path:string):string=>readFileSync(new URL('../src/'+path,import.meta.url),'utf8');
  expect(source('uiLab/live.ts')).toMatch(/recordStyles,\s*fieldCSS,\s*recordComponentStyles/);
  expect(source('uiLab/records.ts')).toContain('questLog.css?inline');
  expect(source('uiLab/records.ts')).toContain('[questCSS,saveGridStyles]');
  const grid=source('ui/saveGrid.css');
  expect(grid).toMatch(/grid-template-columns:\s*repeat\(5,/);
  expect(grid).toMatch(/grid-template-rows:\s*repeat\(2,/);
  for (const state of [0,1,2,3]) {
    const images=[...recordPreview(state).matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)];
    expect(images.length).toBeGreaterThan(0);
    for(const [,path] of images){
      expect(path).toMatch(/^\.\/assets\/[\w./-]+$/);
      expect(existsSync(new URL('../public/'+path,import.meta.url)),path).toBe(true);
    }
  }
});

it('renders only inert fixture data for all four record states',()=>{
  const storage={getItem:vi.fn(),setItem:vi.fn(),removeItem:vi.fn()};
  vi.stubGlobal('localStorage',storage);
  const [quests,night,classic,confirm]=[0,1,2,3].map(recordPreview);
  for(const html of [quests,night,classic,confirm]) {
    expect(html).toContain('class="modal-backdrop bag-shell" inert');
    expect(html).not.toMatch(/data-page="bag"|bag-grid|title-loads|onclick=|undefined/);
    expect(html).toContain('class="modal-body"');
  }
  expect(quests).toContain('data-page="quests"');
  expect(quests).toContain('data-quest-tab="main"');
  expect(quests).toContain('data-quest-tab="side"');
  expect(quests).toContain('data-quest-id="first_night"');
  expect(quests).toMatch(/class="ql-index"[\s\S]+class="ql-stock"[\s\S]+<article><figure><img/);
  expect(quests).toContain('12 / 13');
  for(const item of ['口粮','急救包','防寒衣']) expect(quests).toContain('✓ '+item);
  expect(quests.match(/data-step="done"/g)).toHaveLength(12);
  expect(quests.match(/data-step="now"/g)).toHaveLength(1);
  expect(quests).toMatch(/data-phase="now"[\s\S]+睡到次日清晨/);
  for(const html of [night,classic,confirm]) {
    expect(html).toContain('data-page="saves"');
    expect(html.match(/class="save-card"/g)).toHaveLength(10);
    expect(html.match(/data-night-slot="[^"]+"[^>]*>/)?.[0]).toContain('data-auto');
    expect(html.match(/data-auto/g)).toHaveLength(1);
    expect(html).toContain('data-save-page="prev" disabled');
    expect(html).toContain('1 / 2');
    expect(html).toContain('data-save-page="next"');
    expect(html).not.toContain('data-save-page="next" disabled');
    expect(html).toContain('— 空 —');
    expect(html.match(/<img src="\.\/assets\//g)).toHaveLength(5);
  }
  expect(night).toContain('无封面');
  expect(night).toContain('data-load-night="auto"');
  expect(night).not.toContain('data-save-night="auto"');
  expect(classic).toContain('data-record="load" data-slot="18"');
  expect(classic).not.toContain('data-record="save" data-slot="18"');
  expect(classic).toContain('自动存档 #18');
  expect(classic).not.toContain('data-save-night');
  expect(confirm).toContain('data-confirm-night="manual"');
  expect(confirm).toContain('data-cancel-night="manual"');
  for (const method of Object.values(storage)) expect(method).not.toHaveBeenCalled();
});

it('uses the same body, slot controls and overwrite states as the live Tab menu',()=>{
  const storage=new MemoryStorage();
  const w=new FirstNightWorld(storage);
  w.startNew(1217);
  const shape=(html:string)=>html.slice(html.indexOf('<div class="modal-box"'))
    .match(/<[^>]+>/g) ?? [];
  withNightBag(w,ui=>{
    ui.click({tab:'quests'});
    for (const page of [ui.html(),recordPreview(0)]) {
      const phases=[...page.matchAll(/<li class="ql-leg" data-phase="(done|now|later)"/g)].map(m=>m[1]);
      const steps=[...page.matchAll(/<span data-step="(done|now|later)"/g)].map(m=>m[1]);
      expect(phases).toHaveLength(6);
      expect(steps).toHaveLength(13);
      expect(phases.filter(p=>p==='now')).toHaveLength(1);
      expect(steps.filter(p=>p==='now')).toHaveLength(1);
      const active=page.split('<li class="ql-leg" data-phase="now">')[1].split('</li>')[0];
      expect(active).toContain('data-step="now"');
      expect(active).toContain('<p>当前 · ');
      expect(page).toContain('value="'+steps.filter(p=>p==='done').length+'" max="13"');
    }
    // The live tutorial has different artwork, location and collected items.
    const questShape=(html:string)=>shape(html.replace(/<p>当前 · [^<]+<\/p>/g,'')).map(tag=>tag.replace(
      / (src|value|data-phase|data-step|data-done)="[^"]*"/g,''));
    expect(questShape(ui.html())).toEqual(questShape(recordPreview(0)).slice(0,-1));
    ui.click({tab:'saves'});
    ui.click({saveNight:'manual'});
    expect(ui.html()).toContain('已保存');
    const key='frostleaf.first-night.v1.manual';
    const previous=storage.getItem(key);
    const info=w.saveInfo('manual')!;
    const occupied = ['auto','manual','manual2','manual5','manual6','manual8'];
    const read=vi.spyOn(w,'saveInfo').mockImplementation(slot=>occupied.includes(slot)?info:null);
    const gridShape=(html:string)=>shape(html
      .replace(/<div class="save-image"[^>]*>.*?<\/div>/g,'')
      .replace(/class="night-slot-info" title="[^"]*"/g,'class="night-slot-info"'));
    ui.click({saveNight:'manual'});
    expect(gridShape(ui.html())).toEqual(gridShape(recordPreview(3)).slice(0,-1));
    ui.click({cancelNight:'manual'});
    expect(gridShape(ui.html())).toEqual(gridShape(recordPreview(1)).slice(0,-1));
    ui.click({savePage:'next'});
    expect(ui.html()).toContain('2 / 2');
    expect(ui.html()).toContain('data-save-page="next" disabled');
    expect(ui.html()).toContain('data-night-slot="manual18"');
    expect(ui.html()).not.toContain('data-night-slot="manual"');
    expect(ui.html().match(/data-night-slot=/g)).toHaveLength(10);
    ui.click({savePage:'prev'});
    expect(gridShape(ui.html())).toEqual(gridShape(recordPreview(1)).slice(0,-1));
    expect(storage.getItem(key)).toBe(previous);
    read.mockRestore();
    ui.click({saveNight:'manual'});
    ui.click({confirmNight:'manual'});
    expect(storage.getItem(key)).not.toBe(previous);
    ui.click({tab:'bag'});
    expect(ui.html()).not.toContain('night-records');
    ui.close();
  });
});

it('pairs the paper texture only with the corresponding A page in mixed plans',async()=>{
  const moduleName='node:fs';
  const fs=await import(moduleName);
  const css:string=fs.readFileSync(new URL('../src/ui/field/records.css',import.meta.url),'utf8');
  expect(css).toContain("url('/ui-skins/paper.png')");
  expect(css).not.toMatch(/data-field-skin|data-page="bag"|title-root|title-loads|font-family/);
  const selectors=[...css.matchAll(/\[data-field-(\w+)="A"\] #modal-root .*?\[data-page="(\w+)"\]/g)];
  for(const [quests,saves] of [['A','E'],['C','A'],['A','A'],['base','base']] as const) {
    const attrs=fieldAttributes({...uniformFieldPlan('base'),quests,saves});
    for(const [page,skin] of Object.entries({quests,saves})) {
      expect(selectors.some(([,part,target])=>page===target && attrs['data-field-'+part]==='A')).toBe(skin==='A');
    }
  }
});
