import { expect, it } from 'vitest';
import { TextStyle, Texture, TextureSource } from 'pixi.js';
import { FirstNightWorld } from '../src/firstNight/world';
import { backgroundTravel, roomKey } from '../src/firstNight/roomView';
import { RoomPainting } from '../src/firstNight/roomPainting';
import { equipWeapon } from '../src/firstNight/combat';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { HD2DRenderer } from '../src/engine/renderer';
import { ZONE_DEFS } from '../src/data/zones';

const idle = new InputManager().sampleAndReset();

it('moves the elevated loft prompt off the minimap without moving ground prompts', () => {
  const w = new FirstNightWorld(new MemoryStorage());
  const renderer = new HD2DRenderer();
  // Supply deterministic text metrics without requiring canvas font APIs.
  const label = () => ({ text: '', width: 48, style: new TextStyle(), position: { set() {} } });
  const promptTitle = label(), promptSub = label();
  Object.assign(renderer, { promptTitle, promptSub });
  const prompt = renderer['promptContainer'];
  for (const x of [730, 780, 825]) {
    w.enterZoneImmediate('fn_village_house', x, 522, 148);
    renderer['renderScreenOverlay'](w, w.cameraX, w.cameraY);
    expect(prompt.visible).toBe(true);
    expect(prompt.x + 36).toBeLessThan(960);
    expect(prompt.x + 36).toBeLessThan(x * w.cameraZoom - 80);
    expect(prompt.y).toBeLessThan(225);
    expect(promptTitle.style.fill).toBe(0x102c36);
    expect(promptSub.style.fill).toBe(0x185862);
  }
  w.enterZoneImmediate('fn_snow_start_room', 725, 524);
  renderer['renderScreenOverlay'](w, w.cameraX, w.cameraY);
  expect(prompt.visible).toBe(true);
  expect(prompt.x).toBeCloseTo(725 * w.cameraZoom);
});

it.each([1, 1.45, 1.55])('frames cabins independently of requested zoom %s and restores it on exit', zoom => {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(22);
  w.setCameraZoom(zoom);
  const rooms = Object.values(w.zones).filter(z => roomKey(z));
  expect(rooms.map(z => z.id)).toEqual(expect.arrayContaining([
    'fn_watch', 'fn_snow_start_room', 'fn_clinic_room', 'fn_camp_room', 'fn_village_house', 'fn_snow_start_room_loft',
  ]));
  for (const room of rooms) {
    for (const sign of [-1, 1]) {
      w.enterZoneImmediate(room.id, sign < 0 ? 40 : 840, sign < 0 ? 500 : 600);
      for (let i = 0; i < 60; i++) {
        w.step(1 / 60, { ...idle, moveX: sign, moveZ: sign, sprintHeld: true, jumpJustPressed: !i });
        expect(w.viewWidth).toBeCloseTo(880);
        expect(w.cameraX).toBe(0);
        expect(w.cameraY).toBeCloseTo(158.45);
        if (i === 20) expect(w.player.alt).toBeGreaterThan(75);
      }
    }
  }
  w.enterZoneImmediate('fn_camp_room', 440, 560);
  w.night.weapons.push('pistol');
  equipWeapon(w, 'pistol');
  w.step(1 / 60, { ...idle, rightClickJustPressed: true, aimScreen: { x: 922, y: 333 } });
  const p = w.player;
  expect((p.x + p.aimOffsetX - w.cameraX) * w.cameraZoom).toBeCloseTo(922);
  expect((p.y - 52 + p.aimOffsetY - w.cameraY) * w.cameraZoom).toBeCloseTo(333);
  w.enterZoneImmediate('fn_tutorial', 145, 560);
  expect(roomKey(w.getZone())).toBeFalsy();
  expect(w.getZone().width).toBeGreaterThan(w.viewWidth);
  expect(w.cameraZoom).toBe(zoom);
  expect(backgroundTravel(w.getZone(), true)).toBe(1);
  expect(backgroundTravel(ZONE_DEFS.base_2f, false)).toBe(0.82);
  expect(backgroundTravel(ZONE_DEFS.frost_forest, true)).toBe(0.35);
});

it('aligns door thresholds with the playable floor, masking only glazed rooms', () => {
  const w = new FirstNightWorld(new MemoryStorage());
  for (const [id, width, height, sill] of [
    ['fn_camp_room', 1672, 941, 699],
    ['fn_clinic_room', 1664, 936, 646],
    ['fn_snow_start_room_loft', 1672, 941, 653],
  ] as const) {
    const zone = w.getZone(id);
    const source = new TextureSource({ width, height });
    const room = new RoomPainting(zone, roomKey(zone)!, new Texture({ source }));
    room.drift(1);
    const [wall, floor, panes] = room.children;
    expect(room.y + floor.y).toBeCloseTo(zone.zMin);
    expect(wall.height + floor.height).toBeCloseTo(495);
    expect(wall.width).toBeCloseTo(zone.width);
    expect((wall as import('pixi.js').Sprite).texture.frame.height).toBe(sill);
    if (id.endsWith('_loft')) expect(panes).toBeUndefined();
    else expect(panes.children[1].mask).toBe(panes.children[0]);
    room.destroy({ children: true, texture: true, textureSource: false });
    expect(source.destroyed).toBe(false);
  }
});
