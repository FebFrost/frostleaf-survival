import { describe, expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import type { InputSnapshot } from '../src/core/world';
import { InputManager } from '../src/engine/input';
import { FirstNightWorld } from '../src/firstNight/world';
import { SNOW_ID, TUTORIAL_ID } from '../src/firstNight/contracts';

const idle = new InputManager().sampleAndReset();
function session(hz: number, zoom = 1.45, intensity = 1) {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(1217, intensity);
  w.setCameraZoom(zoom);
  const frame = (input: Partial<InputSnapshot> = {}) => w.step(1 / hz, { ...idle, ...input });
  function wait(seconds: number, input: Partial<InputSnapshot> = {}) {
    for (let i = 0; i < seconds * hz; i++) frame(input);
  }
  function go(x: number) {
    const moveX = Math.sign(x - w.player.x);
    for (let i = 0; i < 12 * hz && moveX * (x - w.player.x) > 20 && !w.player.dead; i++)
      frame({ moveX, sprintHeld: true });
    wait(0.3);
    expect(Math.abs(x - w.player.x), w.currentZoneId + ' → ' + x).toBeLessThan(23);
  }
  function use(id: string) {
    expect(w.getActiveInteractPrompt()?.id).toBe(id);
    frame({ interactJustPressed: true });
    wait(0.65);
  }
  function leave(next: string) {
    const exit = w.getZone().exits[0];
    go(exit.x);
    use(exit.id);
    expect(w.currentZoneId).toBe(next);
  }
  function aim(x: number) {
    return { x: (x - w.cameraX) * zoom, y: (508 - w.cameraY) * zoom };
  }
  function shoot(x: number, focused: boolean) {
    const click = { rightClickJustPressed: true, rightHeld: false };
    if (focused) {
      frame({ ...click, aimScreen: aim(x) });
      const initial = w.player.crosshairSpread;
      wait(0.8, { aimScreen: aim(x), rightHeld: false });
      expect(w.player.aiming).toBe(true);
      expect(w.player.crosshairSpread).toBeLessThan(initial);
      expect(w.player.crosshairSpread).toBeLessThan(0.02);
    }
    frame({ aimScreen: aim(x), leftClickJustPressed: true });
    wait(0.4);
    if (focused) {
      expect(w.player.aiming).toBe(true);
      frame(click);
      expect(w.player.aiming).toBe(false);
    }
  }
  return { w, frame, wait, go, use, leave, shoot };
}

describe.each([20, 30, 60, 120])('first night training at %i Hz', hz => {
  it('walks from empty hands through a fatal fall, retry, live fire, cold, manual save and snow exit', () => {
    const { w, frame, wait, go, use, leave, shoot } = session(hz, hz === 20 ? 1 : hz === 120 ? 1.55 : 1.45, 0.5);
    expect(w.night.weapons).toEqual([]);
    expect(w.inventory.slots.every(s => !s)).toBe(true);
    go(370);
    use('fn_food');
    expect(w.drainEvents().filter(e => String(e.payload?.text).includes('吃口粮'))).toHaveLength(1);
    expect(w.eat()).toBe(true);
    expect(w.inventory.getCount('medicine')).toBe(0);
    wait(1.4, { moveX: 1, sprintHeld: true });
    expect(w.player.x).toBeLessThan(600);
    for (let i = 0; i < 2; i++) {
      frame({ leftClickJustPressed: true });
      wait(0.6);
    }
    expect(w.night.flags.fn_boards).toBe(true);
    go(850);
    expect(w.hint).toContain('致命');
    wait(1, { moveX: 1, sprintHeld: true });
    expect(w.player.dead).toBe(true);
    expect(w.player.hp).toBe(0);
    wait(2);
    expect(w.player.x).toBe(850);
    expect(w.night.deaths).toBe(1);
    expect(w.night.food).toBe(1);
    wait(0.45, { moveX: 1, sprintHeld: true });
    frame({ moveX: 1, sprintHeld: true, jumpJustPressed: true });
    wait(1, { moveX: 1, sprintHeld: true });
    expect(w.player.dead).toBe(false);
    go(1270);
    use('fn_meds');
    leave('fn_range');
    go(295);
    use('fn_pistol');
    go(535);
    shoot(660, false);
    expect(w.night.flags.fn_near).toBe(true);
    expect(w.hint).toContain('→ 向右走到黄色线');
    go(960);
    shoot(1310, true);
    expect(w.night.flags.fn_far).toBe(true);
    leave('fn_control');
    go(430);
    use('fn_ordnance');
    expect(w.inventory.getCount('ammo_9mm')).toBe(30);
    expect(w.inventory.getCount('grenade')).toBe(2);
    expect(w.night.weapons).toEqual(['pistol']);
    go(905);
    use('fn_power');
    expect(w.night.flags.fn_power).toBe(true);
    leave('fn_crossing');
    go(1700);
    use('fn_coat');
    expect(w.night.coat).toBe(true);
    go(2110);
    expect(w.night.survival.temperature).toBeLessThan(36);
    expect(w.night.survival.trend).toBeLessThan(0);
    leave('fn_watch');
    go(450);
    expect(w.nearFire).toBe(true);
    expect(w.night.survival.trend).toBeGreaterThan(0);
    go(900);
    use('fn_save');
    expect(w.continueGame('manual')).toBe(true);
    expect(w.night.flags.fn_save).toBe(true);
    leave(SNOW_ID);
    expect(w.night.stage).toBe('home');
  });

  it('registers an unfocused impact without passing, refuses close shots and replenishes a depleted pistol', () => {
    const { w, frame, use, go, shoot, wait } = session(hz);
    w.enterZoneImmediate('fn_range', 295, 560);
    use('fn_pistol');
    go(535);
    shoot(660, false);
    go(960);
    w.drainEvents();
    const rng = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    try {
      shoot(1310, false);
      expect(w.drainEvents().some(e => e.type === 'hit_spark')).toBe(true);
      expect(w.night.flags.fn_far).toBeFalsy();
      go(1160);
      expect(w.hint).toContain('← 退回黄色线');
      shoot(1310, true);
      expect(w.night.flags.fn_far).toBeFalsy();
    } finally { rng.mockRestore(); }
    go(960);
    // Three shots spent above. Fire the other 21 away from the targets.
    for (let i = 0; i < 21; i++) {
      if (w.player.reloading) wait(1.6);
      shoot(780, false);
    }
    expect(w.player.mags.pistol).toBe(0);
    expect(w.drainEvents().filter(e => String(e.payload?.text).includes('补发'))).toHaveLength(1);
    expect(w.inventory.getCount('ammo_45')).toBe(8);
    frame({ reloadJustPressed: true });
    wait(1.6);
    shoot(1310, true);
    expect(w.night.flags.fn_far).toBe(true);
    expect(w.inventory.getCount('ammo_45')).toBe(0);
  });
});

it('blocks skipped steps and never awards repeated pickups', () => {
  const { w, go, use } = session(60);
  for (const id of [TUTORIAL_ID, 'fn_range', 'fn_control', 'fn_crossing', 'fn_watch']) {
    const exit = w.getZone(id).exits[0];
    w.enterZoneImmediate(id, exit.x, exit.z);
    expect(w.getActiveInteractPrompt()?.id).toBe(exit.id);
    expect(w.tryInteract()).toBe(false);
    expect(w.transitionState).toBe('none');
  }
  w.enterZoneImmediate('fn_control', 905, 510);
  expect(w.tryInteract()).toBe(false);
  expect(w.night.flags.fn_power).toBeFalsy();
  go(430);
  use('fn_ordnance');
  expect(w.tryInteract()).toBe(false);
  expect(w.inventory.getCount('grenade')).toBe(2);
  expect(w.drainEvents().filter(e => String(e.payload?.text).includes('投手雷'))).toHaveLength(1);
});

it('routes a player who ran past the food back across the gap and allows a second crossing', () => {
  const { w, frame, wait, go, use, leave } = session(60);
  function cross(dir: number) {
    const run = { moveX: dir, sprintHeld: true };
    frame({ ...run, jumpJustPressed: true });
    wait(1, run);
    wait(0.3);
    expect(w.player.dead).toBe(false);
  }
  go(575);
  for (let i = 0; i < 2; i++) {
    frame({ leftClickJustPressed: true });
    wait(0.55);
  }
  go(935);
  cross(1);
  go(1270);
  use('fn_meds');
  expect(w.hint).toContain('口粮');
  go(1532);
  use('fn_tutorial_out');
  expect(w.currentZoneId).toBe(TUTORIAL_ID);
  go(1150);
  expect(w.hint).toContain('向左');
  cross(-1);
  go(370);
  use('fn_food');
  go(935);
  cross(1);
  leave('fn_range');
});
