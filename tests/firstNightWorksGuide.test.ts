import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { CONFIG } from '../src/data/config';
import { SNOW_ID } from '../src/firstNight/contracts';
import { nightAtlas, nightMapBody } from '../src/firstNight/uiMap';
import { WorksGuide, worksCue, worksRoute } from '../src/firstNight/worksGuide';
import { FirstNightWorld } from '../src/firstNight/world';
import { HudController } from '../src/ui/hud';

function session() {
  const w = new FirstNightWorld(new MemoryStorage());
  w.setCameraZoom(CONFIG.CAMERA_ZOOM);
  w.startNew(1217);
  const enter = (id:string, x:number) => w.enterZoneImmediate(id,x,w.zones[id].floorY);
  return { w,enter };
}

it('hides the running shutter cue before rendering M without waiting for a frame', () => {
  const { w, enter } = session();
  enter('fn_works_control',940);
  w.night.flags.fn_works_power = true;
  w.night.worksSeconds = 4.2;
  // Only the mounted HUD nodes are doubles. No browser, animation frame or clock tick.
  const label = { textContent: '' };
  const cue = { hidden: true, style: { setProperty() {} }, querySelector: () => label };
  const mini = { dataset: {}, querySelector: () => ({ innerHTML: '' }) };
  const guide = new WorksGuide();
  Object.assign(guide, { cue, mini });
  const root = {} as HTMLElement;
  guide.update(root, w, false);
  expect(cue.hidden).toBe(false);
  let hiddenAtRender = false;
  const hud: HudController = Object.assign(Object.create(HudController.prototype), {
    firstNight: w, hudRoot: root, worksGuide: guide, toastRoot: {}, sound: { play() {} },
    renderModal() { hiddenAtRender = cue.hidden; },
  });
  hud.toggleMap();
  expect(hiddenAtRender).toBe(true);
  expect(cue.hidden).toBe(true);
  expect(w.night.worksSeconds).toBe(4.2);
  expect(label.textContent).toBe('5s');
  guide.update(root, w, false);
  expect(cue.hidden).toBe(false);
});

it('marks only discovered shutters and preserves the home on the shared site', () => {
  const { w,enter } = session();
  enter(SNOW_ID,450);
  expect(nightMapBody(w)).not.toContain('data-gate');
  enter('fn_siding',918);
  expect(nightMapBody(w)).toContain('data-gate="locked"');
  const room = w.zones.fn_siding_room;
  w.night.home = { zoneId:room.id,x:400,z:room.floorY };
  for (const id of ['fn_works','fn_works_control']) {
    enter(id,660);
    const atlas = nightAtlas(w);
    expect(atlas.here.id).toBe('fn_siding');
    expect(atlas.base).toBe(atlas.here);
    expect(nightMapBody(w).match(/A-01</g)).toHaveLength(1);
  }
  enter(SNOW_ID,450);
  expect(nightMapBody(w)).toContain('data-gate="locked"');
  expect(worksRoute(w,w.getZone())).toBe('');
});

it('attaches time to the return door and the physical shutter, never to the switch', () => {
  const { w,enter } = session();
  enter('fn_works_control',940);
  expect(worksCue(w)).toBeNull();
  w.night.flags.fn_works_power = true;
  w.night.worksSeconds = 4.2;
  const route = worksRoute(w,w.getZone());
  expect(route).toMatch(/fn_works_control_return[\s\S]*A-01[\s\S]*>5<tspan[\s\S]*fn_works_power/);
  expect(worksCue(w)?.angle).toBe(180);
  enter('fn_works',660);
  expect(worksRoute(w,w.getZone())).toMatch(/fn_works_gate[\s\S]*A-01/);
  expect(worksCue(w)?.angle).toBe(0);
  w.player.dead = true;
  expect(worksCue(w)).toBeNull();
  w.player.dead = false;
  w.night.flags.fn_works_gate = true;
  w.night.worksSeconds = 0;
  enter('fn_works',1040);
  expect(worksCue(w)).toBeNull();
  w.night.flags.fn_works_passed = true;
  enter('fn_works',660);
  expect(worksCue(w)).toBeNull();
  enter(SNOW_ID,450);
  expect(nightMapBody(w)).toContain('data-gate="open"');
});
