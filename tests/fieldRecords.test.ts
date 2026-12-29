import {afterEach,expect,it,vi} from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { FirstNightWorld } from '../src/firstNight/world';
import { fieldAttributes, uniformFieldPlan } from '../src/ui/field/theme';
import { recordPreview } from '../src/uiLab/records';
import { withNightBag } from './nightBagFixture';

afterEach(()=>vi.unstubAllGlobals());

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
  expect(quests.match(/class="recipe-row"/g)).toHaveLength(4);
  for(const html of [night,classic,confirm]) expect(html).toContain('data-page="saves"');
  expect(night.match(/data-night-slot=/g)).toHaveLength(4);
  expect(night).toContain('data-load-night="auto"');
  expect(night).not.toContain('data-save-night="auto"');
  expect(classic.match(/class="save-card"/g)).toHaveLength(18);
  expect(classic).toContain('槽位 #18 (自动)');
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
    expect(shape(ui.html())).toEqual(shape(recordPreview(0)).slice(0,-1));
    ui.click({tab:'saves'});
    ui.click({saveNight:'manual'});
    expect(ui.html()).toContain('已保存');
    const key='frostleaf.first-night.v1.manual';
    const previous=storage.getItem(key);
    const info=w.saveInfo('manual')!;
    const read=vi.spyOn(w,'saveInfo').mockImplementation(slot=>slot==='manual3'?null:info);
    ui.click({saveNight:'manual'});
    expect(shape(ui.html())).toEqual(shape(recordPreview(3)).slice(0,-1));
    ui.click({cancelNight:'manual'});
    expect(shape(ui.html())).toEqual(shape(recordPreview(1)).slice(0,-1));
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
