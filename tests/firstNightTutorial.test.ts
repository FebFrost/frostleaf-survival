import { describe, expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import type { InputSnapshot } from '../src/core/world';
import { InputManager } from '../src/engine/input';
import { settings } from '../src/engine/settings';
import { assignGear, equippedGear, gearSlots } from '../src/firstNight/combat';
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
  function collected(id: string) {
    frame();
    expect(w.night.flags[id], id).toBe(true);
    expect(w.getActiveInteractPrompt()?.id).not.toBe(id);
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
  return { w, frame, wait, go, wall, until, collected, use, leave, shoot };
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
    expect(w.hint).toBe(foodArrow + ' 靠近值班口粮 · Tab 背包进食 (3/13)');
    until(() => !!w.night.flags.fn_food, { moveZ });
    expect(w.night.food).toBe(2);
    until(() => moveZ * (w.player.z - hall.floorY) >= 0, { moveZ });
    go(exit.x);
    expect(w.hint).toContain(doorHint);
    until(() => w.getActiveInteractPrompt()?.id === exit.id, { moveZ: -moveZ });
    expect(w.hint).toBe('E ' + exit.label + ' (4/13)');
    use(exit.id);
    expect(w.currentZoneId).toBe('fn_range');
  });

  it('cools without frost damage on a half-intensity run to shelter', () => {
    const { w, go, collected } = session(hz, 1.45, 0.5);
    const entry = w.getZone('fn_control').exits[0];
    w.enterZoneImmediate(entry.targetZone, entry.targetX, entry.targetZ);
    const { hp } = w.player;
    const start = w.night.survival.temperature;
    go(1700);
    collected('fn_coat');
    go(w.getZone().exits[0].x);
    expect(w.night.survival.temperature).toBeLessThan(start);
    expect(w.night.survival.temperature).toBeGreaterThanOrEqual(36);
    expect(w.night.survival.trend).toBeLessThan(0);
    expect(w.night.survival.frostSeconds).toBe(0);
    expect(w.player.hp).toBe(hp);
  });

  it('walks from empty hands through a fatal fall, live fire, cold and snow exit without a manual save', () => {
    const { w, frame, wait, go, wall, until, collected, use, leave, shoot } = session(hz, hz === 20 ? 1 : hz === 120 ? 1.55 : 1.45);
    expect(w.night.weapons).toEqual([]);
    expect(w.inventory.slots.every(s => !s)).toBe(true);
    expect(w.hint).toContain('移动');
    expect(w.hint).toMatch(/\(0\/13\)$/);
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
    expect(w.hint).toContain('靠近急救包 · Tab 背包治疗 (2/13)');
    w.drainEvents();
    go(1270);
    collected('fn_meds');
    expect(w.inventory.getCount('medicine')).toBe(2);
    expect(w.hint).toContain('→ 靠近值班口粮 · Tab 背包进食 (3/13)');
    go(1418);
    collected('fn_food');
    expect(w.night.food).toBe(2);
    expect(w.drainEvents().filter(e => e.type === 'toast').map(e => e.payload?.source))
      .toEqual(['急救包', '值班口粮']);
    expect(w.night.flags.fn_foodHint).toBeUndefined();
    expect(w.hint).toContain('墙门');
    expect(w.eat()).toBe(true);
    leave('fn_range');
    go(295);
    collected('fn_pistol');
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
    expect(w.hint).toBe('→ 靠近步枪弹和手雷 (7/13)');
    go(430, false);
    collected('fn_ordnance');
    expect(equippedGear(w)).toBe('pistol');
    expect(w.hint).toBe('→ 风闸开关 · Tab 把手雷装入 1–4 槽 (8/13)');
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
    collected('fn_coat');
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
    expect(w.hint).toMatch(/\(11\/13\)$/);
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
    const { w, collected, go, shoot } = session(hz);
    w.enterZoneImmediate('fn_range', 295, 560);
    collected('fn_pistol');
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
    const { w, frame, collected, go, shoot, wait } = session(hz);
    w.enterZoneImmediate('fn_range', 295, 560);
    collected('fn_pistol');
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
    const refills = w.drainEvents().filter(e => e.type === 'toast' && e.payload?.source === '靶场补给');
    expect(refills).toHaveLength(1);
    expect(refills[0].payload).toMatchObject({
      text: '靶场补发手枪弹 ×8 · R 装弹', itemChanges: [{ id: 'ammo_45', delta: 8 }],
    });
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

it('reports only rounds that fit, retrying after a full bag without spamming receipts', () => {
  const { w, wait } = session(60);
  w.enterZoneImmediate('fn_range', 960, 560);
  w.night.flags.fn_pistol = true;
  w.player.mags.pistol = 0;
  w.inventory.slots.fill({ id: 'medicine', count: 1 });
  w.drainEvents();
  wait(.5);
  expect(w.drainEvents().filter(e => e.type === 'toast')).toEqual([]);
  w.inventory.slots[0] = null;
  const add = w.inventory.addItem.bind(w.inventory);
  vi.spyOn(w.inventory, 'addItem').mockImplementationOnce(id => add(id, 3));
  wait(.5);
  expect(w.inventory.getCount('ammo_45')).toBe(3);
  expect(w.drainEvents().filter(e => e.type === 'toast').map(e => e.payload)).toEqual([{
    text: '靶场补发手枪弹 ×3 · R 装弹', source: '靶场补给', itemChanges: [{ id: 'ammo_45', delta: 3 }],
  }]);
});

it('blocks skipped steps and never awards repeated pickups', () => {
  const { w, collected } = session(60);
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
  w.drainEvents();
  collected('fn_ordnance');
  expect(w.tryInteract()).toBe(false);
  expect(w.inventory.getCount('grenade')).toBe(2);
  expect(w.drainEvents().filter(e => e.type === 'toast').map(e => e.payload?.source)).toEqual(['步枪弹与手雷']);
  expect(w.night.flags.fn_throwHint).toBeUndefined();
});

it('recovers missed supplies on the landing side without confusing either pickup with the door', () => {
  const { w, go, collected, wall, leave } = session(60);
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
  expect(w.hint).toContain('← 靠近急救包');
  w.enterZoneImmediate(hall.id, 1270, 560);
  collected('fn_meds');
  wall();
  go(exit.x);
  expect(w.tryInteract()).toBe(false);
  expect(w.hint).toContain('← 靠近值班口粮');
  w.enterZoneImmediate(hall.id, 1418, 540);
  collected('fn_food');
  expect(w.tryInteract()).toBe(false);
  expect(w.night.food).toBe(2);
  leave('fn_range');
});

it.each([1, 2, 3, 4] as const)('guides the player through both targets with the pistol in slot %i', slot => {
  const { w, collected, go, frame, shoot, leave } = session(60);
  w.enterZoneImmediate('fn_range', 295, 560);
  collected('fn_pistol');
  expect(assignGear(w, w.player.weaponSlot, null)).toBe(true);
  expect(w.hint).toContain('Tab 把手枪装入 1–4 槽');
  expect(assignGear(w, slot, 'pistol')).toBe(true);
  frame({ weaponSlotJustPressed: slot === 2 ? 1 : 2 });
  expect(equippedGear(w)).toBeNull();
  expect(w.hint).toContain(slot + ' 切换手枪');
  frame({ weaponSlotJustPressed: slot });
  expect(w.hint).toContain('蓝线');
  go(535);
  shoot(660, false);
  expect(w.night.flags.fn_near).toBe(true);
  go(960);
  shoot(1310, true);
  expect(w.night.flags.fn_far).toBe(true);
  leave('fn_control');
});

it('uses the bound key for each weapon and gives throwing advice only while holding a grenade', () => {
  const { w, collected, use, frame, go, wall } = session(60);
  const label = settings.label.bind(settings);
  const remap = vi.spyOn(settings, 'label').mockImplementation(id => id === 'Digit4' ? 'P' : label(id));
  try {
    w.enterZoneImmediate('fn_range', 295, 560);
    collected('fn_pistol');
    expect(assignGear(w, 4, 'pistol')).toBe(true);
    frame({ weaponSlotJustPressed: 1 });
    expect(w.hint).toContain('P 切换手枪');
    w.enterZoneImmediate('fn_control', 430, 560);
    collected('fn_ordnance');
    w.drainEvents();
    expect(assignGear(w, 4, 'grenade')).toBe(true);
    expect(equippedGear(w)).toBe('grenade');
    expect(w.hint).toContain('点右键瞄准，左键投雷');
    frame({ weaponSlotJustPressed: 1 });
    expect(w.hint).toContain('→ 风闸开关 · P 切换手雷');
    expect(assignGear(w, 3, 'grenade')).toBe(true);
    expect(gearSlots(w)).toEqual([null, null, 'grenade', null]);
    expect(w.inventory.getCount('grenade')).toBe(2);
    expect(w.drainEvents().filter(e => e.type === 'toast')).toEqual([]);
    go(905, false);
    expect(w.hint).toContain('后墙风闸开关');
    wall();
    use('fn_power');
    expect(w.hint).toContain('墙门');
  } finally { remap.mockRestore(); }
});

it('follows tap-to-aim, focus and single throws until the grenade slot empties', () => {
  const { w, collected, frame, wait, until } = session(60);
  w.enterZoneImmediate('fn_control', 430, 560);
  collected('fn_ordnance');
  expect(assignGear(w, 1, 'grenade')).toBe(true);
  const aimScreen = { x: 1030, y: 330 };
  const tap = { rightClickJustPressed: true, rightHeld: false, aimScreen };
  frame(tap);
  const spread = w.player.crosshairSpread;
  wait(.7, { aimScreen, rightHeld: false });
  expect(w.player.aiming).toBe(true);
  expect(w.player.crosshairSpread).toBeLessThan(spread);
  expect(w.hint).toContain('准星越小越准，左键投雷');
  frame(tap);
  expect(w.hint).toContain('点右键瞄准，左键投雷');
  const toss = { leftClickJustPressed: true, leftHeld: true, aimScreen };
  frame(toss);
  until(() => w.player.attackCooldown <= 0, { leftHeld: true, aimScreen });
  frame({ leftHeld: true, aimScreen });
  expect(w.inventory.getCount('grenade')).toBe(1);
  frame();
  frame(toss);
  expect(w.inventory.getCount('grenade')).toBe(0);
  expect(equippedGear(w)).toBeNull();
  expect(gearSlots(w)[0]).toBeNull();
  expect(w.hint).toContain('→ E 拉下后墙风闸开关');
});

it.each([true, undefined])('restores the switch objective without repeating the grenade lesson (legacy flag %s)', legacy => {
  const { w, collected, wait } = session(60);
  w.enterZoneImmediate('fn_control', 430, 560);
  collected('fn_ordnance');
  if (legacy) w.night.flags.fn_throwHint = true;
  expect(w.saveManual()).toBe(true);
  expect(w.continueGame('manual')).toBe(true);
  w.drainEvents();
  wait(.5);
  expect(w.hint).toContain('→ 风闸开关 · Tab 把手雷装入 1–4 槽');
  expect(w.getActiveInteractPrompt()).toBeNull();
  expect(w.inventory.getCount('grenade')).toBe(2);
  expect(w.drainEvents().filter(e => e.type === 'toast')).toEqual([]);
});

it.each([true, undefined])('loads collected rations without replaying a lesson (legacy flag %s)', legacy => {
  const { w, wait, collected, leave } = session(60);
  Object.assign(w.night.flags, { fn_food: true, got_food: true, fn_foodHint: legacy, fn_boards: true });
  w.night.food = 1;
  w.enterZoneImmediate(TUTORIAL_ID, 850, 560);
  for (let i = 0; i < 40 && !w.saveInfo('auto'); i++) wait(1);
  expect(w.continueGame('auto')).toBe(true);
  w.drainEvents();
  w.enterZoneImmediate(TUTORIAL_ID, 1270, 560);
  collected('fn_meds');
  w.enterZoneImmediate(TUTORIAL_ID, 1418, 540);
  expect(w.getActiveInteractPrompt()).toBeNull();
  expect(w.tryInteract()).toBe(false);
  expect(w.night.food).toBe(1);
  expect(w.drainEvents().filter(e => e.type === 'toast').map(e => e.payload?.source)).toEqual(['急救包']);
  leave('fn_range');
});
