import { expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { GameWorld, type InputSnapshot } from '../src/core/world';
import { InputManager } from '../src/engine/input';
import { assignHand, equipWeapon, equippedId } from '../src/firstNight/combat';
import { FirstNightWorld } from '../src/firstNight/world';

const idle = new InputManager().sampleAndReset();
const click = { leftClickJustPressed: true };
const tap = { rightClickJustPressed: true };
const held = { leftHeld: true };
function tick(w: GameWorld, patch: Partial<InputSnapshot> = {}, n = 1, hz = 60) {
  for (let i = 0; i < n; i++) w.step(1/hz, { ...idle, ...patch });
}

function range() {
  const w = new FirstNightWorld(new MemoryStorage());
  w.enterZoneImmediate('fn_range', 295, 560);
  tick(w, { interactJustPressed: true });
  expect(equippedId(w)).toBe('pistol');
  expect(w.player.aiming).toBe(false);
  w.night.weapons.push('mp5', 'axe');
  w.player.mags.mp5 = 30;
  w.enterZoneImmediate('fn_range', 850, 560);
  w.drainEvents();
  return w;
}

it('retains the canvas down position separately from later mouse movement until one sample', () => {
  const manager = new InputManager();
  const canvas = Object.assign(new EventTarget(), {
    getBoundingClientRect: () => ({ left: 20, top: 10, width: 640, height: 360 }),
  });
  vi.stubGlobal('window', new EventTarget());
  try {
    manager.attach(canvas as unknown as HTMLCanvasElement);
    canvas.dispatchEvent(Object.assign(new Event('mousedown'), {button: 0, clientX: 220, clientY: 100}));
    window.dispatchEvent(Object.assign(new Event('mousemove'), {clientX: 540, clientY: 240}));
    window.dispatchEvent(Object.assign(new Event('mouseup'), {button: 0}));
    expect(manager.sampleAndReset()).toMatchObject({
      ...click, leftHeld: false, leftPressScreen: {x: 400, y: 180}, aimScreen: {x: 1040, y: 460},
    });
    expect(manager.sampleAndReset().leftPressScreen).toBeUndefined();
  } finally { vi.unstubAllGlobals(); }
});

it.each([20, 60, 120])('uses the down position for one full-spread shot then follows the cursor at %i Hz', hz => {
  for (const zoom of [1, 1.55]) for (const side of [-1, 1]) {
    const w = range();
    // Keep both +/-220 clicks on screen at maximum zoom with the gate in view.
    w.enterZoneImmediate('fn_range', 1000, 560);
    w.setCameraZoom(zoom);
    const p = w.player;
    const point = (dx: number) => ({x: (p.x + dx - w.cameraX)*zoom, y: (p.y - 92 - w.cameraY)*zoom});
    const leftPressScreen = point(side*220), aimScreen = point(-side*220);
    const rng = vi.spyOn(Math, 'random').mockReturnValue(.75);
    try {
      tick(w, {...click, ...held, leftPressScreen, aimScreen}, 1, hz);
    } finally { rng.mockRestore(); }
    expect(p.aiming).toBe(true);
    expect(p.facing).toBe(side);
    expect(p.mags.pistol).toBe(7);
    expect(p.crosshairSpread).toBe(.21);
    const flashes = w.drainEvents().filter(e => e.type === 'muzzle_flash');
    expect(flashes).toHaveLength(1);
    const angle = Math.atan2(-40, side*220);
    expect(flashes[0].payload?.angle).toBeCloseTo(angle);
    expect(w.projectiles[0].vx).toBeCloseTo(7020*Math.cos(angle + .105));
    expect(w.projectiles[0].focused).toBe(false);
    expect((p.x+p.aimOffsetX-w.cameraX)*zoom).toBeCloseTo(leftPressScreen.x);
    tick(w, {...held, aimScreen}, hz, hz);
    expect(p.facing).toBe(-side);
    expect(p.mags.pistol).toBe(7);
    expect(p.crosshairSpread).toBeCloseTo(.014);
    tick(w, {...click, aimScreen}, 1, hz);
    expect(p.mags.pistol).toBe(6);
    expect(p.aiming).toBe(true);
    expect(p.crosshairSpread).toBeLessThan(.21);
    expect(w.drainEvents().some(e => e.payload?.name === 'aim_enter')).toBe(false);
  }
});

it('does not aim on equip, load or pointer motion, and keeps normal walk and sprint speeds', () => {
  const w = range();
  assignHand(w, 'off', 'mp5');
  tick(w, {weaponWheelDelta: -1});
  expect(equippedId(w)).toBe('pistol');
  tick(w, {weaponSlotJustPressed: 3});
  expect(equippedId(w)).toBe('mp5');
  const aimScreen = {x: 60, y: 350};
  tick(w, {aimScreen, moveX: 1}, 24);
  expect(w.player.vx).toBeCloseTo(135);
  expect(w.player.facing).toBe(1);
  tick(w, {aimScreen, moveX: 1, sprintHeld: true}, 18);
  expect(w.player.vx).toBeCloseTo(255);
  tick(w, {aimScreen}, 24);
  expect(w.player.facing).toBe(1);
  expect(w.player.aiming).toBe(false);
  w.autoSaveTimer = 31;
  tick(w, tap);
  expect(w.continueGame('auto')).toBe(true);
  expect(equippedId(w)).toBe('mp5');
  expect(w.player.aiming).toBe(false);
});

it.each([20, 60, 120])('ends rifle bursts on Shift, lowered aim, hand swaps and zone changes at %i Hz', hz => {
  const w = range(), p = w.player;
  equipWeapon(w, 'mp5');
  const frame = (patch: Partial<InputSnapshot> = {}, n = 1) => tick(w, {...held, ...patch}, n, hz);
  frame(click);
  expect(p.mags.mp5).toBe(29);
  frame({}, hz/2);
  expect(p.mags.mp5).toBe(24);
  frame({sprintJustPressed: true, sprintHeld: true});
  expect(p.aiming).toBe(false);
  frame({sprintHeld: true, moveX: 1}, hz/2);
  expect(p.vx).toBeCloseTo(255);
  frame(tap);
  frame({}, hz/2);
  expect(p.mags.mp5).toBe(24);
  frame(click);
  frame({weaponSlotJustPressed: 2});
  frame({weaponWheelDelta: 1});
  expect(equippedId(w)).toBe('mp5');
  expect(p.aiming).toBe(true);
  frame({}, hz/2);
  expect(p.mags.mp5).toBe(23);
  frame(click);
  frame(tap);
  expect(p.aiming).toBe(false);
  frame({}, hz/2);
  expect(p.mags.mp5).toBe(22);
  frame(click);
  equipWeapon(w, 'axe');
  expect(p.aiming).toBe(false);
  equipWeapon(w, 'mp5');
  frame({}, hz/2);
  expect(p.aiming).toBe(false);
  frame(click);
  w.enterZoneImmediate('fn_range', 850, 560);
  frame({}, hz/2);
  expect(p.aiming).toBe(false);
  expect(p.mags.mp5).toBe(20);
});

it('allows empty reload to finish without spending a round on a held pistol', () => {
  const w = range();
  w.player.mags.pistol = 0;
  tick(w, {...click, ...held});
  expect(w.player.reloading).toBe(true);
  tick(w, held, 120);
  expect(w.player.reloading).toBe(false);
  expect(w.player.mags.pistol).toBe(8);
  tick(w, click);
  tick(w, click);
  expect(w.player.mags.pistol).toBe(7);
});

it('asks for tighter aim on a premature far hit without suggesting an aim toggle', () => {
  const w = range();
  w.night.flags.fn_near = true;
  const rng = vi.spyOn(Math, 'random').mockReturnValue(.5);
  try {
    tick(w, {...click, aimScreen: {x: (1310-w.cameraX)*w.cameraZoom, y: (304-w.cameraY)*w.cameraZoom}});
    tick(w, {}, 7);
  } finally { rng.mockRestore(); }
  expect(w.player.aiming).toBe(true);
  expect(w.night.flags.fn_far).toBeFalsy();
  expect(w.drainEvents().some(e => e.payload?.text === '等准星收紧后再开火')).toBe(true);
});

it('preserves prototype first-left raise without firing', () => {
  const w = new GameWorld(new MemoryStorage());
  tick(w, {weaponSlotJustPressed: 2});
  const mag = w.player.mags.pistol;
  tick(w, click);
  expect(w.player.aiming).toBe(true);
  expect(w.player.mags.pistol).toBe(mag);
});
