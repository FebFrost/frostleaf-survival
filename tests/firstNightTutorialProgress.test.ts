import { expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { FIRST_DAWN } from '../src/firstNight/journeyClock';
import { createRestCue, tutorialFinished, tutorialProgress, withTutorialProgress } from '../src/firstNight/tutorialProgress';
import { FirstNightWorld } from '../src/firstNight/world';

import { nightEffects } from '../src/firstNight/effects';
import { nightMapBody } from '../src/firstNight/uiMap';
import type { HudController } from '../src/ui/hud';
import { withNightBag } from './nightBagFixture';

vi.mock('../src/firstNight/rime',()=>({makeRime:()=>''}));

const idle = new InputManager().sampleAndReset();
const dt = 1/30;
const training = ['fn_boards','fn_gap','fn_meds','fn_food','fn_pistol','fn_near','fn_far',
  'fn_ordnance','fn_power','fn_coat','fn_warmed'];

function start() {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(1217);
  return w;
}

function interact(w: FirstNightWorld, room:string, kind:'bed'|'home') {
  const o = w.getZone(room).objects.find(o => o.kind === kind)!;
  w.enterZoneImmediate(room,o.x,o.z);
  expect(w.getActiveInteractPrompt()?.id).toBe(o.id);
  expect(w.tryInteract()).toBe(true);
}

function housed() {
  const w = start();
  for (const id of training) w.night.flags[id] = true;
  w.night.stage = 'home';
  interact(w,'fn_snow_start_room','home');
  return w;
}

it('counts durable lessons, not instructions, items remaining or equipment', () => {
  const w = start();
  expect(w.hint).toMatch(/\(0\/13\)$/);
  training.forEach((key,i) => {
    w.night.flags[key] = true;
    expect(tutorialProgress(w)).toEqual({done:i+1,total:13});
    expect(withTutorialProgress(w,'再试一次')).toBe('再试一次 ('+(i+1)+'/13)');
    expect(tutorialProgress(w).done).toBe(i+1);
  });
  w.night.food = 1;
  expect(w.eat()).toBe(true);
  w.night.coat = false;
  expect(tutorialProgress(w).done).toBe(11);
});

it('infers an old crossing from the far-side kit, never from old starting rations alone', () => {
  const w = start();
  Object.assign(w.night.flags,{fn_boards:true,fn_food:true});
  expect(tutorialProgress(w).done).toBe(2);
  w.night.flags.fn_meds = true;
  expect(w.saveManual()).toBe(true);
  for (let i=0;i<3;i++) {
    expect(w.continueGame('manual')).toBe(true);
    expect(tutorialProgress(w)).toEqual({done:4,total:13});
  }
});

it('keeps one home milestone after relocation and respects legacy completed saves', () => {
  const w = housed();
  expect(w.hint).toMatch(/床.*\(12\/13\)$/);
  w.enterZoneImmediate('fn_siding_room',440,560);
  expect(nightMapBody(w)).not.toContain('床铺 · 可休息');
  interact(w,'fn_siding_room','home');
  expect(nightMapBody(w)).toContain('床铺 · 可休息');
  w.enterZoneImmediate('fn_snow_start_room',440,560);
  expect(nightMapBody(w)).not.toContain('床铺 · 可休息');
  expect(tutorialProgress(w).done).toBe(12);
  const cue = createRestCue(w);
  w.night.completed = true;
  w.night.stage = 'complete';
  delete w.night.flags.fn_rested;
  expect(w.saveManual()).toBe(true);
  expect(w.continueGame('manual')).toBe(true);
  expect(tutorialFinished(w.night)).toBe(true);
  expect(w.hint).not.toContain('/13)');
  expect(cue(dt)).toBe('');
});

it('keeps natural dawn at 12 until bed, then shows one five-second cue after blackout', () => {
  const w = housed();
  const cue = createRestCue(w);
  w.night.clockMinutes = FIRST_DAWN;
  w.step(dt,idle);
  expect(w.night.completed).toBe(true);
  expect(w.night.flags.fn_rested).toBe(false);
  expect(cue(dt)).toBe('');
  expect(w.saveManual()).toBe(true);
  expect(w.continueGame('manual')).toBe(true);
  expect(cue(dt)).toBe('');
  expect(w.hint).toMatch(/床.*\(12\/13\)$/);
  for (let day=0;day<2;day++) {
    interact(w,'fn_snow_start_room','bed');
    for (let tick=0;tick<200 && w.sleeping;tick++) {
      expect(cue(dt)).toBe('');
      w.step(dt,idle);
    }
    expect(w.sleeping).toBe(false);
    expect(tutorialProgress(w).done).toBe(13);
    for (let i=0;i<5;i++) expect(cue(1)).toBe(day ? '' : '天亮了 · 自由探索 (13/13)');
    expect(cue(dt)).toBe('');
    expect(w.hint).not.toContain('/13)');
    expect(w.continueGame('auto')).toBe(true);
    expect(cue(dt)).toBe('');
  }
});

it('does not attach progress to empty, emergency, transition or death cues', () => {
  const w = start();
  expect(withTutorialProgress(w,'  ')).toBe('');
  w.night.survival.temperature = 33;
  expect(withTutorialProgress(w,'极寒')).toBe('极寒');
  w.night.survival.temperature = 37;
  w.transitionState = 'fade_out';
  expect(withTutorialProgress(w,'出门')).toBe('');
  w.transitionState = 'none';
  w.player.dead = true;
  expect(withTutorialProgress(w,'返回安全点')).toBe('');
});

it('keeps the cold lesson and bed count while prioritizing an actual emergency outside', () => {
  const w = start();
  w.night.survival.temperature = 32;
  expect(w.hint).toMatch(/移动.*\(0\/13\)$/);
  const home = housed();
  home.night.survival.temperature = 33;
  expect(home.hint).toMatch(/床.*\(12\/13\)$/);
  home.enterZoneImmediate('fn_snow_start',440,560);
  expect(home.hint).toBe('极寒 · 找火堆或进屋');
});

it('keeps counts off the log and map and stops directing finished saves to bed', () => {
  const w = housed();
  w.night.clockMinutes = FIRST_DAWN;
  w.step(dt,idle);
  expect(nightMapBody(w)).toContain('家 · '+w.getZone().name);
  expect(nightMapBody(w)).toContain('床铺 · 可休息');
  expect(nightMapBody(w)).not.toContain('/13)');
  withNightBag(w, ui => {
    ui.click({tab:'quests'});
    expect(w.objective).toMatch(/床.*休息/);
    expect(ui.html()).toContain(w.objective);
    expect(ui.html()).not.toContain('/13)');
    ui.close();
  });
  delete w.night.flags.fn_rested;
  withNightBag(w, ui => {
    ui.click({tab:'quests'});
    expect(ui.html()).toContain('自由探索');
    expect(ui.html()).not.toMatch(/去床边|走到家里的床边|床边休息|回家上床|\/13\)/);
    ui.close();
  });
});

// Run the real effects consumer in memory. No canvas, browser or game storage.
it('renders the final count on the bottom cue only after the sleep fade and clears it', () => {
  const w = housed();
  const nodes:{className:string; textContent:string; hidden:boolean}[] = [];
  function element() {
    const node = {
      className:'', textContent:'', hidden:false, append(){}, before(){}, setAttribute(){}, addEventListener(){},
      style:{setProperty(){}, removeProperty(){}},
    };
    nodes.push(node);
    return node;
  }
  vi.stubGlobal('document',{body:element(), createElement:element, getElementById:element, querySelector:()=>null});
  vi.stubGlobal('ResizeObserver',class { observe(){} });
  try {
    const run = nightEffects(w,{isBlocked:()=>false,itemFeed:{show(){}}} as unknown as HudController);
    const cue = nodes.find(n=>n.className==='journey-cue')!;
    const dawn = nodes.find(n=>n.className.includes('journey-dawn'))!;
    w.night.survival.temperature = 32;
    run(dt);
    expect(cue.textContent).toMatch(/床.*\(12\/13\)$/);
    w.night.clockMinutes = FIRST_DAWN;
    w.step(dt,idle);
    run(dt);
    expect(dawn.hidden).toBe(true);
    interact(w,'fn_snow_start_room','bed');
    for (let i=0;i<200 && w.sleeping;i++) {
      run(dt);
      expect(cue.textContent).toBe('');
      expect(dawn.hidden).toBe(true);
      w.step(dt,idle);
    }
    run(dt);
    expect(dawn.hidden).toBe(false);
    expect(dawn.textContent).toContain('第一夜完成');
    expect(cue.textContent).toBe('极寒 · 找火堆或进屋');
    w.night.survival.temperature = 34;
    run(dt);
    expect(cue.textContent).toContain('(13/13)');
    for (let i=0;i<160;i++) run(dt);
    expect(cue.textContent).not.toContain('/13)');
    expect(dawn.hidden).toBe(true);
    expect(w.continueGame('auto')).toBe(true);
    run(dt);
    expect(dawn.hidden).toBe(true);
    expect(cue.textContent).not.toContain('/13)');
  } finally { vi.unstubAllGlobals(); }
});
