import { describe, expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import type { InputSnapshot } from '../src/core/world';
import { InputManager } from '../src/engine/input';
import { FirstNightWorld, FALL_DEATH_DEPTH } from '../src/firstNight/world';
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
  function go(x: number, sprint = true) {
    const moveX = Math.sign(x - w.player.x);
    for (let i = 0; i < 12 * hz && moveX * (x - w.player.x) > 20 && !w.player.dead; i++)
      frame({ moveX, sprintHeld: sprint, sprintJustPressed: sprint && i === 0 });
    wait(0.3);
    expect(Math.abs(x - w.player.x), w.currentZoneId + ' → ' + x).toBeLessThan(23);
  }
  function until(done: () => boolean, input: Partial<InputSnapshot> = {}) {
    for (let i = 0; i < 5 * hz && !done(); i++) frame(input);
    expect(done()).toBe(true);
  }
  function wall() {
    const z = w.getZone().zMin;
    until(() => w.player.z <= z + 5, { moveZ: -1 });
    wait(0.2);
  }
  function use(id: string) {
    expect(w.getActiveInteractPrompt()?.id).toBe(id);
    frame({ interactJustPressed: true });
    wait(0.65);
  }
  function leave(next: string) {
    const exit = w.getZone().exits[0];
    expect(exit.z).toBe(w.getZone().zMin);
    if (w.currentZoneId === 'fn_watch') {
      expect(exit).toMatchObject({ x:440, z:500, width:90, kind:'door', requires:['fn_warmed'] });
    } else if (w.currentZoneId === 'fn_range') {
      expect(exit).toMatchObject({ x:1440, z:490, width:124, requires:['fn_pistol', 'fn_near', 'fn_far'] });
    } else {
      expect(exit.x).toBe(w.getZone().width - 108);
    }
    go(exit.x, w.currentZoneId !== 'fn_control');
    if (w.player.z > w.getZone().zMin + 30) {
      expect(w.getActiveInteractPrompt()).toBeNull();
      expect(w.hint).toContain('墙门');
    }
    wall();
    use(exit.id);
    expect(w.currentZoneId).toBe(next);
  }
  function aim(x: number) {
    const disk = w.getZone().objects.find(o => o.x === x && (o.kind === 'target_far' || o.kind === 'target_near'));
    const y = (disk?.z ?? w.player.z) - (disk?.alt ?? 0) - 52;
    return { x: (x - w.cameraX) * w.cameraZoom, y: (y - w.cameraY) * w.cameraZoom };
  }
  function shoot(x: number, focused: boolean) {
    const click = { rightClickJustPressed: true, rightHeld: false };
    if (focused && !w.player.aiming) {
      frame({ ...click, aimScreen: aim(x) });
      const initial = w.player.crosshairSpread;
      wait(0.8, { aimScreen: aim(x), rightHeld: false });
      expect(w.player.aiming).toBe(true);
      expect(w.player.crosshairSpread).toBeLessThan(initial);
    }
    if (focused) expect(w.player.crosshairSpread).toBeLessThan(0.02);
    const rounds = w.player.mags.pistol;
    frame({ aimScreen: aim(x), leftClickJustPressed: true });
    expect(w.player.mags.pistol).toBe(rounds - 1);
    expect(w.player.aiming).toBe(true);
    wait(0.4);
    if (focused) {
      expect(w.player.aiming).toBe(true);
      frame(click);
      expect(w.player.aiming).toBe(false);
    }
  }
  return { w, frame, wait, go, wall, until, use, leave, shoot };
}

describe.each([20, 30, 60, 120])('first night training at %i Hz', hz => {
  it.each([
    { side: 'zMin', moveZ: 1, foodArrow: '↓', doorHint: '↑ 靠近上方墙门' },
    { side: 'zMax', moveZ: -1, foodArrow: '↑', doorHint: '↓ 靠近下方墙门' },
  ] as const)('guides a player along $side to rations and then the matching wall', ({ side, moveZ, foodArrow, doorHint }) => {
    const { w, go, until, use } = session(hz);
    const hall = w.getZone(), exit = hall.exits[0];
    const food = hall.objects.find(o => o.id === 'fn_food')!;
    // Mirror only this session's door to exercise the lower-wall rule.
    exit.z = hall[side];
    Object.assign(w.night.flags, { fn_boards: true, fn_meds: true });
    w.enterZoneImmediate(hall.id, 1270, hall[side]);
    go(food.x);
    expect(w.getActiveInteractPrompt()).toBeNull();
    expect(w.hint).toBe(foodArrow + ' 靠近值班口粮');
    until(() => w.getActiveInteractPrompt()?.id === food.id, { moveZ });
    expect(w.hint).toContain('E 领取值班口粮');
    use(food.id);
    until(() => moveZ * (w.player.z - hall.floorY) >= 0, { moveZ });
    go(exit.x);
    expect(w.hint).toContain(doorHint);
    until(() => w.getActiveInteractPrompt()?.id === exit.id, { moveZ: -moveZ });
    expect(w.hint).toBe('E ' + exit.label);
    use(exit.id);
    expect(w.currentZoneId).toBe('fn_range');
  });

  it('cools without frost damage on a half-intensity run to shelter', () => {
    const { w, go, use } = session(hz, 1.45, 0.5);
    const entry = w.getZone('fn_control').exits[0];
    w.enterZoneImmediate(entry.targetZone, entry.targetX, entry.targetZ);
    const { hp } = w.player;
    const start = w.night.survival.temperature;
    go(1700);
    use('fn_coat');
    go(w.getZone().exits[0].x);
    expect(w.night.survival.temperature).toBeLessThan(start);
    expect(w.night.survival.temperature).toBeGreaterThanOrEqual(36);
    expect(w.night.survival.trend).toBeLessThan(0);
    expect(w.night.survival.frostSeconds).toBe(0);
    expect(w.player.hp).toBe(hp);
  });

  it('walks from empty hands through a fatal fall, live fire, cold and snow exit without a manual save', () => {
    const { w, frame, wait, go, wall, until, use, leave, shoot } = session(hz, hz === 20 ? 1 : hz === 120 ? 1.55 : 1.45);
    expect(w.night.weapons).toEqual([]);
    expect(w.inventory.slots.every(s => !s)).toBe(true);
    expect(w.hint).toContain('移动');
    expect(w.hint).not.toContain('口粮');
    const run = { moveX: 1, sprintHeld: true };
    const pit = w.getZone().pits![0];
    go(575);
    expect(w.hint).toContain('出拳');
    expect(w.night.food).toBe(0);
    expect(w.player.x).toBeLessThan(600);
    for (let i = 0; i < 2; i++) {
      frame({ leftClickJustPressed: true });
      wait(0.6);
    }
    expect(w.night.flags.fn_boards).toBe(true);
    go(850);
    expect(w.hint).toContain('致命');
    until(() => w.falling, run);
    expect(w.hint).toBe('');
    expect(w.player.hp).toBeGreaterThan(0);
    expect(w.fallDepth).toBeGreaterThan(0);
    until(() => w.player.dead);
    expect(w.fallDepth).toBe(FALL_DEATH_DEPTH);
    expect(w.hint).toBe('');
    expect(w.player.hp).toBe(0);
    until(() => !w.player.dead);
    expect([w.player.x, w.player.z]).toEqual([850, 560]);
    expect(w.night.deaths).toBe(1);
    expect(w.night.food).toBe(0);
    until(() => w.player.x >= pit.x - 60, run);
    frame({ ...run, jumpJustPressed: true });
    until(() => w.player.x > pit.x + pit.width && w.player.onGround, run);
    expect(w.fallPit).toBeNull();
    expect(w.hint).toContain('急救包');
    go(1270);
    use('fn_meds');
    expect(w.inventory.getCount('medicine')).toBe(2);
    expect(w.hint).toContain('值班口粮');
    go(1418);
    use('fn_food');
    expect(w.night.food).toBe(2);
    expect(w.drainEvents().filter(e => String(e.payload?.text).includes('吃口粮'))).toHaveLength(1);
    expect(w.eat()).toBe(true);
    leave('fn_range');
    go(295);
    use('fn_pistol');
    go(535);
    shoot(660, false);
    expect(w.night.flags.fn_near).toBe(true);
    expect(w.hint).toContain('→ 向右走到黄色线');
    go(960);
    expect(w.player.aiming).toBe(false);
    expect(w.hint).toContain('点一次右键瞄准');
    shoot(1310, true);
    expect(w.night.flags.fn_far).toBe(true);
    leave('fn_control');
    expect(w.getZone()).toMatchObject({ zMin:525, zMax:595, floorY:560 });
    expect(w.player.z).toBe(560);
    go(430, false);
    use('fn_ordnance');
    expect(w.inventory.getCount('ammo_9mm')).toBe(30);
    expect(w.inventory.getCount('grenade')).toBe(2);
    expect(w.night.weapons).toEqual(['pistol']);
    go(905, false);
    expect(w.hint).toContain('后墙风闸开关');
    expect(w.getActiveInteractPrompt()).toBeNull();
    wall();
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
    expect(w.getZone()).toMatchObject({ width:880, floorY:550, zMin:500, zMax:600,
      background:'./assets/firstNight/cabin_room_v2.png', platforms:[] });
    expect(w.getZone().exits).toHaveLength(1);
    expect(w.getZone().objects).toMatchObject([{ id:'fn_warmed', x:220, z:525 }]);
    expect([w.player.x,w.player.z]).toEqual([440,560]);
    expect(w.getActiveInteractPrompt()).toBeNull();
    expect(w.hint).toContain('← 靠近炉火');
    go(220);
    expect(w.nearFire).toBe(true);
    expect(w.night.survival.trend).toBeGreaterThan(0);
    expect(w.getZone().objects.some(o => o.kind === 'save')).toBe(false);
    expect(w.getZone().exits[0].requires).toEqual(['fn_warmed']);
    expect(w.hint).toContain('→ 回到中央木门');
    leave(SNOW_ID);
    expect(w.night.stage).toBe('home');
  });

  it('restores a free-position second slot before warming and still requires the fire', () => {
    const { w, go } = session(hz);
    w.enterZoneImmediate('fn_watch', 440, 560);
    const { x,z } = w.player;
    expect(w.getActiveInteractPrompt()).toBeNull();
    expect(w.saveManual('manual2')).toBe(true);
    expect(w.saveInfo('manual')).toBeNull();
    go(220);
    expect(w.night.flags.fn_warmed).toBe(true);
    expect(w.continueGame('manual2')).toBe(true);
    expect([w.player.x,w.player.z]).toEqual([x,z]);
    expect(w.night.flags.fn_warmed).toBeFalsy();
    expect(w.hint).toContain('炉火');
    go(220);
    expect(w.night.flags.fn_warmed).toBe(true);
  });

  it('keeps the first left-click aim while walking and fires at the far target without toggling', () => {
    const { w, use, go, shoot } = session(hz);
    w.enterZoneImmediate('fn_range', 295, 560);
    use('fn_pistol');
    go(535);
    expect(w.player.aiming).toBe(false);
    expect(w.hint).toContain('左键开火');
    shoot(660, false);
    expect(w.night.flags.fn_near).toBe(true);
    go(960, false);
    expect(w.player.aiming).toBe(true);
    expect(w.hint).toContain('对准靶心点左键');
    expect(w.hint).not.toContain('右键瞄准');
    shoot(1310, true);
    expect(w.night.flags.fn_far).toBe(true);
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

it.each([1, 1.45])('frames the high target, door and lamp across the firing strip at zoom %s', zoom => {
  const { w } = session(60, zoom);
  const zone = w.getZone('fn_range');
  expect(zone.objects.find(o => o.id === 'fn_refill')?.x).toBe(960);
  const door = zone.exits[0];
  for (let x = 921; x <= 1015; x++) {
    w.enterZoneImmediate(zone.id, x, zone.floorY);
    expect(w.cameraX).toBeLessThan(1310 - 33);
    expect(w.cameraX + w.viewWidth).toBeGreaterThan(door.x + door.width / 2);
    expect(w.cameraY).toBeLessThan(304 - 32);
    expect(w.cameraY + w.viewHeight).toBeGreaterThan(door.z!);
  }
});

it('keeps the far disk and its light on the high wall beyond a standing jump', () => {
  const { w, frame } = session(60);
  w.enterZoneImmediate('fn_range', 1310, 560);
  const zone = w.getZone();
  expect(zone.width).toBe(1720);
  expect(zone.objects.find(o => o.id === 'fn_far')).toMatchObject({ x:1310, z:560, alt:204, radius:21 });
  expect(zone.lights).toContainEqual(expect.objectContaining({ x:1310, y:304 }));
  let peak = 0;
  for (let i = 0; i < 90; i++) {
    frame({ jumpJustPressed: i === 0 });
    peak = Math.max(peak, w.player.alt);
  }
  expect(peak).toBeGreaterThan(0);
  expect(peak).toBeLessThan(204);
});

it('blocks skipped steps and never awards repeated pickups', () => {
  const { w, use } = session(60);
  for (const id of [TUTORIAL_ID, 'fn_range', 'fn_control', 'fn_crossing', 'fn_watch']) {
    const exit = w.getZone(id).exits[0];
    w.enterZoneImmediate(id, exit.x, exit.z);
    expect(w.getActiveInteractPrompt()?.id).toBe(exit.id);
    expect(w.tryInteract()).toBe(false);
    expect(w.transitionState).toBe('none');
  }
  w.enterZoneImmediate('fn_control', 905, w.getZone('fn_control').zMin);
  expect(w.tryInteract()).toBe(false);
  expect(w.night.flags.fn_power).toBeFalsy();
  w.enterZoneImmediate('fn_control', 430, 560);
  use('fn_ordnance');
  expect(w.tryInteract()).toBe(false);
  expect(w.inventory.getCount('grenade')).toBe(2);
  expect(w.drainEvents().filter(e => String(e.payload?.text).includes('投手雷'))).toHaveLength(1);
});

it('recovers missed supplies on the landing side without confusing either pickup with the door', () => {
  const { w, go, use, wall, leave } = session(60);
  const hall = w.getZone(), exit = hall.exits[0];
  expect(hall.objects.find(o => o.id === 'fn_food')).toMatchObject({ x: 1418, z: 540 });
  expect(hall.lights.some(l => l.x === 1418)).toBe(true);
  w.night.flags.fn_boards = true;
  // The previous interaction corner lies outside both the frame and the pack.
  w.enterZoneImmediate(hall.id, exit.x - 84, hall.zMin + 30);
  expect(w.getActiveInteractPrompt()).toBeNull();
  expect(w.tryInteract()).toBe(false);
  const halfWidth = Math.floor(exit.width * w.getDepthScale(hall.zMin, hall) / 2);
  w.enterZoneImmediate(hall.id, exit.x - halfWidth, hall.zMin + 30);
  expect(w.getActiveInteractPrompt()?.id).toBe(exit.id);
  expect(w.tryInteract()).toBe(false);
  expect(w.night.food).toBe(0);
  w.enterZoneImmediate(hall.id, 1344, hall.floorY);
  expect(w.getActiveInteractPrompt()).toBeNull();
  w.enterZoneImmediate(hall.id, exit.x, exit.z);
  expect(w.tryInteract()).toBe(false);
  expect(w.hint).toContain('← 拿急救包');
  w.enterZoneImmediate(hall.id, 1270, 560);
  use('fn_meds');
  go(exit.x);
  wall();
  expect(w.tryInteract()).toBe(false);
  expect(w.hint).toContain('← 领取值班口粮');
  w.enterZoneImmediate(hall.id, 1418, 540);
  use('fn_food');
  expect(w.tryInteract()).toBe(false);
  expect(w.night.food).toBe(2);
  leave('fn_range');
});

it('loads a hall save with rations already collected at the former pickup, even after eating', () => {
  const { w, wait, use, leave } = session(60);
  Object.assign(w.night.flags, { fn_food: true, got_food: true, fn_foodHint: true, fn_boards: true });
  w.night.food = 1;
  w.enterZoneImmediate(TUTORIAL_ID, 850, 560);
  for (let i = 0; i < 40 && !w.saveInfo('auto'); i++) wait(1);
  expect(w.continueGame('auto')).toBe(true);
  w.enterZoneImmediate(TUTORIAL_ID, 1270, 560);
  use('fn_meds');
  w.enterZoneImmediate(TUTORIAL_ID, 1418, 540);
  expect(w.getActiveInteractPrompt()).toBeNull();
  expect(w.tryInteract()).toBe(false);
  expect(w.night.food).toBe(1);
  leave('fn_range');
});
