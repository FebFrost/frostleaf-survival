import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { FirstNightWorld } from '../src/firstNight/world';
import { createNightQuestPage, hasUnreadNightQuests, questRecords } from '../src/firstNight/questLog';
import { renderQuestLog } from '../src/ui/questLog';
import { withNightBag } from './nightBagFixture';

function start(snow=false) {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(1217);
  if (snow) w.enterZoneImmediate('fn_snow_start',440,560);
  return w;
}

it('matches the HUD milestone count through each individual lesson and the bed',()=>{
  const w = start(), page = createNightQuestPage(w);
  const flags = ['fn_boards','fn_gap','fn_meds','fn_food','fn_pistol','fn_near','fn_far',
    'fn_ordnance','fn_power','fn_coat','fn_warmed','home','fn_rested'];
  const titles = ['打破木障','跳过断桥','拿急救包','领值班口粮','取手枪与子弹','击中近靶','击中远靶',
    '拿步枪弹和手雷','启动风闸','穿防寒衣','靠近炉火回暖','设立第一个家','睡到次日清晨'];
  flags.forEach((id,i)=>{
    const html = page.quests();
    expect(html).toContain(i+' / 13');
    expect(html).toContain('class="ql-hint">'+titles[i]);
    expect(html.match(/data-step="/g)).toHaveLength(13);
    expect(html.match(/data-step="done"/g) ?? []).toHaveLength(i);
    expect(html.match(/data-step="now"/g)).toHaveLength(1);
    expect(html).toContain('data-step="now">▸ '+titles[i]);
    if (id==='home') w.night.home = {zoneId:'fn_snow_start_room',x:306,z:527};
    else w.night.flags[id] = true;
  });
  expect(page.quests()).not.toContain('data-step="now"');
  expect(page.quests()).toContain('自由探索');
});

it('keeps the actual top tab unread until explicit selection, independent of opening and other tabs',()=>{
  const w = start();
  withNightBag(w,ui=>{
    ui.click({tab:'quests'});
    expect(ui.html()).toContain('data-quest-unread');
    ui.click({questTab:'side'});
    expect(ui.html()).toContain('支线 0');
    ui.click({questTab:'main'});
    expect(ui.html()).toContain('data-quest-unread');
    ui.click({questId:'first_night'});
    expect(ui.html()).not.toContain('data-quest-unread');
    ui.click({tab:'saves'});
    ui.click({tab:'quests'});
    expect(ui.html()).not.toContain('ql-dot');
    ui.close();
  });
  expect(hasUnreadNightQuests(w)).toBe(false);
  w.enterZoneImmediate('fn_snow_start',440,560);
  expect(hasUnreadNightQuests(w)).toBe(true);
});

it('persists only viewed IDs in each slot, never accepting arbitrary flag names',()=>{
  const w = start(true);
  const page = createNightQuestPage(w);
  const click = (dataset:Record<string,string>)=>page.onClick({dataset} as HTMLButtonElement);
  expect(w.saveManual()).toBe(true);
  click({questId:'first_night'});
  click({questTab:'side'});
  expect(page.quests()).toContain('支线 2');
  click({questId:'fn_works_gate'});
  click({questId:'works'});
  expect(w.night.flags).toEqual({journal_read_first_night:true,journal_read_works:true});
  expect(page.quests().match(/class="ql-dot"/g)).toHaveLength(2);
  expect(w.saveManual('manual2')).toBe(true);
  click({questId:'timber'});
  expect(hasUnreadNightQuests(w)).toBe(false);
  expect(w.continueGame('manual2')).toBe(true);
  expect(hasUnreadNightQuests(w)).toBe(true);
  expect(w.night.flags.journal_read_works).toBe(true);
  expect(w.continueGame('manual')).toBe(true);
  expect(w.night.flags.journal_read_works).toBeUndefined();
});

it('checks actual chopped drops and the far side of the shutter, not loose wood or just power',()=>{
  const w = start(true);
  const page = createNightQuestPage(w);
  page.onClick({dataset:{questTab:'side'}} as unknown as HTMLButtonElement);
  const f = w.night.flags;
  w.night.wood = 10;
  w.night.weapons.push('axe');
  expect(page.quests()).toContain('劈开一处木堆');
  const pile = w.zones.fn_timber.objects.find(o=>o.kind==='chop_pile')!;
  f[pile.id] = true;
  expect(page.quests()).toContain('靠近散落的木材');
  f[pile.id+'_wood'] = true;
  expect(page.quests()).toContain('3 / 3');
  page.onClick({dataset:{questId:'works'}} as unknown as HTMLButtonElement);
  f.fn_works_power = true;
  expect(page.quests()).toContain('等待卷闸开启');
  f.fn_works_gate = true;
  expect(page.quests()).toContain('穿过卷闸');
  f.fn_works_passed = true;
  expect(page.quests().match(/3 \/ 3/g)).toHaveLength(2);
});

it('escapes preview labels and preserves the original preview signature without writing flags',()=>{
  const flags = Object.freeze({got_food:true,got_medicine:true,got_coat:true});
  const html = questRecords({flags,stage:'survive',finished:false,zone:'雪原',home:'空屋',objective:'床边',detail:'<test>'});
  expect(html).toContain('12 / 13');
  expect(html).toContain('&lt;test&gt;');
  expect(html).toContain('✓ 口粮');
  const empty = renderQuestLog({tab:'side',entries:[]});
  expect(empty.match(/data-quest-focus/g)).toHaveLength(1);
});

it('uses existing local location artwork in the live main and side panels',async()=>{
  const nodeFs = 'node:fs';
  const {existsSync} = await import(nodeFs);
  const w = start();
  const page = createNightQuestPage(w);
  function picture() {
    const path = page.quests().match(/<img alt="" src="([^"]+)"/)?.[1];
    expect(path).toMatch(/^\.\/assets\//);
    expect(existsSync(new URL('../public/'+path,import.meta.url)),path).toBe(true);
  }
  picture();
  for (const room of ['fn_range','fn_control','fn_crossing','fn_watch','fn_snow_start','fn_snow_start_room']) {
    w.enterZoneImmediate(room,440,560);
    picture();
  }
  page.onClick({dataset:{questTab:'side'}} as unknown as HTMLButtonElement);
  picture();
  page.onClick({dataset:{questId:'works'}} as unknown as HTMLButtonElement);
  picture();
});
