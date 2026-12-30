import { expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { bindSaveCover } from '../src/engine/saveCover';
import { FirstNightWorld } from '../src/firstNight/world';
import { saveRecords } from '../src/firstNight/nightBag';
import { withNightBag } from './nightBagFixture';
import { renderSaveGrid } from '../src/ui/saveGrid';

const key = 'frostleaf.first-night.v1.';
const cover = 'data:image/jpeg;base64,'+btoa('\xff\xd8\xff'+'x'.repeat(32)+'\xff\xd9');
function bind(w:FirstNightWorld) {
  const pixels = new Uint8ClampedArray(192*256*4).fill(255);
  pixels[0]=0;
  bindSaveCover(w,()=>({
    width:192,height:256,toDataURL:()=>cover,
    getContext:()=>({getImageData:()=>({data:pixels} as ImageData)}),
  }));
}

it('renders the unallocated classic cell as a single static label without art or focus',()=>{
  const html=renderSaveGrid({page:1,pages:2,cards:[
    {slot:'unused',title:'—',zoneName:'未分配',message:'不可存档',actions:''},
  ]});
  const card=html.split('data-night-slot="unused"')[1].split('<nav')[0];
  expect(card).toContain('aria-disabled="true"');
  expect(card).not.toMatch(/tabindex|data-save-focus|<button|<img|save-image|无封面|＋/);
  expect(card.slice(card.indexOf('>')+1).trim()).toBe('未分配</div>');
});

it('keeps auto read-only, starts each page at its first manual card and drops stale confirms',()=>{
  const storage = new MemoryStorage(), w = new FirstNightWorld(storage);
  w.startNew(1217);
  w['persist']('auto');
  const auto = storage.getItem(key+'auto');
  withNightBag(w,ui=>{
    ui.click({tab:'saves'});
    expect(ui.html().match(/data-night-slot="[^"]+"/g)).toHaveLength(10);
    expect(ui.html()).toContain('data-save-page="prev" disabled');
    expect(ui.html()).not.toContain('data-save-night="manual10"');
    ui.click({savePage:'next'});
    expect(ui.html()).toContain('data-save-page="next" disabled');
    expect(ui.html()).toMatch(/data-night-slot="auto"[^]*data-load-night="auto"[^]*data-save-night="manual10"[^>]*data-save-focus/);
    expect(ui.html()).not.toContain('data-save-night="auto"');
    ui.click({saveNight:'auto'});
    ui.click({saveNight:'manual18'});
    const saved = storage.getItem(key+'manual18');
    expect(saved).toBeTruthy();
    expect(ui.html()).toContain('已保存');
    ui.click({saveNight:'manual18'});
    expect(ui.html()).toMatch(/data-cancel-night="manual18"[^>]*data-save-focus/);
    ui.click({cancelNight:'manual18'});
    ui.click({saveNight:'manual18'});
    ui.click({savePage:'prev'});
    ui.click({savePage:'next'});
    ui.click({confirmNight:'manual18'});
    expect(storage.getItem(key+'manual18')).toBe(saved);
    ui.click({saveNight:'manual18'});
    ui.click({confirmNight:'manual18'});
    expect(storage.getItem(key+'manual18')).not.toBe(saved);
    ui.click({loadNight:'manual18'}); // isolated fixture rejects all loads
    expect(ui.html()).toContain('读取失败');
    expect(ui.html()).toMatch(/data-load-night="manual18"[^>]*data-save-focus/);
    ui.click({tab:'quests'});
    ui.click({tab:'saves'});
    expect(ui.html()).toContain('1 / 2');
    expect(ui.html()).not.toContain('读取失败');
    expect(storage.getItem(key+'auto')).toBe(auto);
    ui.close();
  });
});

it('routes quest reads to the task page only and refreshes the parent unread badge',()=>{
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(1217);
  withNightBag(w,ui=>{
    ui.click({tab:'saves'});
    ui.click({questId:'first_night'});
    expect(w.night.flags.journal_read_first_night).toBeFalsy();
    ui.click({tab:'quests'});
    expect(ui.html()).toContain('data-quest-unread');
    ui.click({questId:'first_night'});
    ui.click({questTab:'side'});
    ui.click({questId:'timber'});
    ui.click({questId:'works'});
    expect(ui.html()).not.toContain('data-quest-unread');
    ui.click({saveNight:'manual'});
    expect(w.saveInfo('manual')).toBeNull();
    ui.close();
  });
});

it('asks before replacing a damaged record and never overwrites it on cancel',()=>{
  const storage = new MemoryStorage(), w = new FirstNightWorld(storage);
  storage.setItem(key+'manual2','{');
  withNightBag(w,ui=>{
    ui.click({tab:'saves'});
    expect(ui.html()).not.toContain('data-load-night="manual2"');
    ui.click({saveNight:'manual2'});
    expect(ui.html()).toContain('data-confirm-night="manual2"');
    ui.click({cancelNight:'manual2'});
    expect(storage.getItem(key+'manual2')).toBe('{');
    ui.close();
  });
});

it('uses safe covers, ignores injected URLs, invalidates metadata on external writes and restores legacy saves',()=>{
  const storage = new MemoryStorage(), w = new FirstNightWorld(storage);
  w.startNew(111);
  bind(w);
  expect(w.saveManual('manual18')).toBe(true);
  const slot = key+'manual18';
  const data = JSON.parse(storage.getItem(slot)!);
  expect(data.cover).toBe(cover);
  const draw = ()=>saveRecords(s=>w.saveInfo(s),'manual18');
  expect(draw()).toContain('<img src="'+cover+'"');
  const parse=vi.spyOn(JSON,'parse');
  try { draw(); draw(); expect(parse).not.toHaveBeenCalled(); }
  finally { parse.mockRestore(); }
  data.cover='https://example.invalid/x';
  data.zoneName='"><img src=x>';
  storage.setItem(slot,JSON.stringify(data));
  expect(draw()).not.toMatch(/example.invalid|<img/);
  expect(draw()).not.toContain('无封面');
  expect(draw()).toMatch(/data-night-slot="manual18">\s*<div class="save-image" aria-hidden="true"><\/div>/);
  delete data.cover;
  storage.setItem(key+'manual',JSON.stringify(data));
  w.startNew(222);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.night.seed).toBe(111);
});

it('retries without art on quota exhaustion and retains the entire prior record if both attempts fail',()=>{
  class Limited extends MemoryStorage {
    full = false;
    override setItem(k:string,v:string) {
      if (this.full || JSON.parse(v).cover) throw new Error('quota');
      super.setItem(k,v);
    }
  }
  const storage = new Limited(), w = new FirstNightWorld(storage);
  bind(w);
  const write=vi.spyOn(storage,'setItem');
  expect(w.saveManual('manual10')).toBe(true);
  expect(write).toHaveBeenCalledTimes(2);
  const prior = storage.getItem(key+'manual10');
  expect(JSON.parse(prior!)).not.toHaveProperty('cover');
  storage.full=true;
  w.startNew(124);
  expect(w.saveManual('manual10')).toBe(false);
  expect(storage.getItem(key+'manual10')).toBe(prior);
});
