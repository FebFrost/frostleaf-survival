import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { GameWorld } from '../src/core/world';
import { bindSaveCover } from '../src/engine/saveCover';
import { ClassicRecords, classicQuests } from '../src/ui/classicRecords';

const key = (slot: number) => 'frostleaf_v2_save_slot_' + slot;
const jpeg = 'data:image/jpeg;base64,' + btoa('\xff\xd8\xff' + 'x'.repeat(48) + '\xff\xd9');

it('keeps 18 read-only on both pages, exposes exactly 1–17 and loads the automatic record', () => {
  const w = new GameWorld(new MemoryStorage()), ui = new ClassicRecords();
  w.saveToSlot(18);
  w.dayCount = 9;
  const first = ui.saves(w);
  ui.click(w, {savePage:'next'});
  const second = ui.saves(w);
  for (const page of [first,second]) {
    expect(page.match(/class="save-card"/g)).toHaveLength(10);
    expect(page.match(/data-night-slot="(\d+)"/)?.[1]).toBe('18');
    expect(page).toContain('data-record="load" data-slot="18"');
    expect(page.match(/data-save-focus/g)).toHaveLength(1);
  }
  expect([...(first+second).matchAll(/data-record="save" data-slot="(\d+)"/g)].map(m=>Number(m[1])))
    .toEqual(Array.from({length:17},(_,i)=>i+1));
  const unused = second.split('data-night-slot="unused"')[1].split('<nav')[0];
  expect(unused).toContain('不可存档');
  expect(unused).not.toContain('<button');
  for (const record of ['save','confirm']) ui.click(w,{record,slot:'18'});
  expect(ui.click(w,{record:'load',slot:'18'})).toBe(true);
  expect(w.dayCount).toBe(1);
});

it('opens the quick-save confirmation without writing or changing other slots', () => {
  const storage = new MemoryStorage(), w = new GameWorld(storage), ui = new ClassicRecords();
  w.saveToSlot(1);
  w.saveToSlot(18);
  w.dayCount = 6;
  ui.confirmQuickSave();
  expect(ui.saves(w)).toMatch(/data-record="cancel" data-slot="1"[^>]*data-save-focus/);
  expect(w.saveManager.load(1)?.dayCount).toBe(1);
  ui.click(w,{record:'confirm',slot:'1'});
  expect(w.saveManager.load(1)?.dayCount).toBe(6);
  expect(w.saveManager.load(18)?.dayCount).toBe(1);
});

it('uses real delivery inventory and retains completion after handing items over', () => {
  const w = new GameWorld(new MemoryStorage());
  const supply = () => classicQuests(w).find(q=>q.id==='side_scrap_supply')!;
  expect(w.acceptQuest('side_scrap_supply')).toBe(true);
  expect(supply().meter?.done).toBe(w.inventory.getCount('material'));
  w.inventory.addItem('material',8-w.inventory.getCount('material'));
  expect(supply().hint).toContain('交付');
  expect(w.submitOrClaimQuest('side_scrap_supply')).toBe(true);
  expect(w.inventory.getCount('material')).toBe(0);
  expect(supply().steps.every(step=>step.done)).toBe(true);
});

it('requires a fresh confirmation after cancel or paging, retaining the original v2 key', () => {
  const storage = new MemoryStorage(), w = new GameWorld(storage), ui = new ClassicRecords();
  const click = (record:string) => ui.click(w,{record,slot:'13'});
  ui.click(w,{savePage:'next'});
  click('save');
  const original = storage.getItem(key(13));
  expect(original).toBeTruthy();
  w.dayCount = 7;
  click('save');
  expect(ui.saves(w)).toMatch(/data-record="cancel"[^>]*data-save-focus data-cancel-night/);
  click('cancel');
  click('confirm');
  click('save');
  ui.click(w,{savePage:'prev'});
  ui.click(w,{savePage:'next'});
  click('confirm');
  expect(storage.getItem(key(13))).toBe(original);
  click('save');
  click('confirm');
  expect(w.saveManager.load(13)?.dayCount).toBe(7);
  expect(click('load')).toBe(true);
});

it('keeps old saves without covers, unread flags or rail quests, and rejects hostile artwork', () => {
  const storage = new MemoryStorage(), w = new GameWorld(storage), ui = new ClassicRecords();
  const old = w.captureSave();
  delete old.unreadQuestIds;
  delete old.quests.white_roll;
  old.quests.main_blackbox.status = 'claimed';
  storage.setItem(key(17), JSON.stringify(old));
  expect(w.loadFromSlot(17)).toBe(true);
  expect(w.unreadQuestIds.size).toBe(0);
  expect(classicQuests(w)[0].steps.every(step=>step.done)).toBe(true);
  expect(w.quests.white_roll.status).toBe('available');
  storage.setItem(key(1), JSON.stringify({...old,cover:'https://invalid.test/image',zoneName:'<img src=x>'}));
  expect(ui.saves(w)).not.toContain('<img');
  expect(w.saveManager.load(1)?.cover).toBeUndefined();
  storage.setItem(key(2),'broken');
  ui.click(w,{record:'save',slot:'2'});
  expect(storage.getItem(key(2))).toBe('broken');
});

it('captures a cover, retries without it under quota, and preserves the prior slot on total failure', () => {
  class Limited extends MemoryStorage {
    limit = Infinity;
    setItem(k:string,v:string) {
      if (v.length > this.limit) throw Error('quota');
      super.setItem(k,v);
    }
  }
  const storage = new Limited(), w = new GameWorld(storage), ui = new ClassicRecords();
  const data = new Uint8ClampedArray(192*256*4).fill(255);
  data[0] = data[1] = data[2] = 0;
  bindSaveCover(w,()=>({width:192,height:256,getContext:()=>({
    getImageData:()=>({data} as ImageData),
  }),toDataURL:()=>jpeg}));
  expect(w.saveToSlot(1)).toBe(true);
  expect(ui.saves(w)).toContain(jpeg);
  storage.limit = storage.getItem(key(1))!.length - 32;
  w.dayCount = 3;
  expect(w.saveToSlot(1)).toBe(true);
  expect(w.saveManager.load(1)?.cover).toBeUndefined();
  expect(w.saveManager.load(1)?.dayCount).toBe(3);
  storage.limit = 0;
  w.dayCount = 4;
  ui.click(w,{record:'save',slot:'1'});
  ui.click(w,{record:'confirm',slot:'1'});
  expect(ui.saves(w)).toContain('保存失败');
  expect(w.saveManager.load(1)?.dayCount).toBe(3);
});

it('renders 1 + 7 quests, marks only the clicked row read, and restores live progress and dots', () => {
  const w = new GameWorld(new MemoryStorage()), ui = new ClassicRecords();
  w.acceptQuest('side_hunt_hounds');
  w.recordQuestKill('hound');
  w.enterZoneImmediate('white_yard',178,566);
  expect(classicQuests(w).every(q=>q.image?.startsWith('./assets/'))).toBe(true);
  expect(ui.quests(w).match(/data-quest-id=/g)).toHaveLength(1);
  ui.click(w,{questTab:'side'});
  expect(ui.quests(w).match(/data-quest-id=/g)).toHaveLength(7);
  expect(w.unreadQuestIds.size).toBe(4);
  ui.click(w,{questId:'side_hunt_hounds'});
  expect(ui.quests(w)).toContain('value="1" max="3"');
  expect(w.saveToSlot(3)).toBe(true);
  ui.click(w,{questId:'white_roll'});
  expect(w.unreadQuestIds.size).toBe(2);
  expect(w.loadFromSlot(3)).toBe(true);
  expect([...w.unreadQuestIds].sort()).toEqual(['main_blackbox','white_manifest','white_roll']);
  expect(classicQuests(w).find(q=>q.id==='side_hunt_hounds')?.unread).toBe(false);
});
