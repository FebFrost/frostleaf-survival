import { Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import type { BiomeId, ZoneDef } from '../core/types';

// Pixel landmarks in the 1280×720 paintings. Only the window bay to the
// right of the doorway may repeat. The office has half a door at its left edge.
const walls: Partial<Record<BiomeId, {
  center: number; sill: number; scale: number; bay: number; end: number;
}>> = {
  house: { center: 335, sill: 605, scale: 0.75, bay: 545, end: 1174 },
  hospital: { center: 376, sill: 574, scale: 0.63, bay: 546, end: 1130 },
  base_1f: { center: 0, sill: 590, scale: 0.72, bay: 646, end: 1145 },
};

export function roomWall(zone: ZoneDef, texture: Texture) {
  const wall = walls[zone.biome];
  const exit = zone.exits.find(e => e.kind === 'door');
  if (!wall || !exit || texture.width < wall.end) return;
  const { center, sill, scale, bay, end } = wall;
  const root = new Container();
  const left = exit.x - center * scale;
  const top = Math.round(zone.zMin - 6 - sill * scale);
  // Keep the doorway in world space, including during camera shake.
  function strip(start: number, stop: number, x: number, mirror: boolean) {
    const frame = new Rectangle(start, 0, stop - start, sill + 4);
    const sp = new Sprite(new Texture({ source: texture.source, frame }));
    const right = x + frame.width * scale;
    sp.position.set(Math.round(mirror ? right : x), top);
    sp.scale.set((mirror ? -1 : 1) * (Math.round(right) - Math.round(x)) / frame.width, scale);
    root.addChild(sp);
    // Extend the unlit ceiling above the lamps without stretching the door.
    const ceilingFrame = new Rectangle(start, 0, frame.width, 54);
    const ceiling = new Sprite(new Texture({ source: texture.source, frame: ceilingFrame }));
    ceiling.position.copyFrom(sp.position);
    ceiling.scale.set(sp.scale.x, -top / ceilingFrame.height);
    root.addChild(ceiling);
    return right;
  }
  if (left > 0) {
    const width = Math.ceil(left / scale);
    strip(0, width, left - width * scale, true);
  }
  let x = strip(0, end, left, false);
  for (let flip = true; x < zone.width; flip = !flip) x = strip(bay, end, x, flip);
  const trim = new Graphics();
  const step = (top + 34) / 48;
  for (let i = 0; i < 48; i++) {
    trim.rect(0, i * step, zone.width, step).fill({ color: 0x0b101b, alpha: 0.92 * (1 - i / 48) });
  }
  if (zone.biome === 'base_1f') {
    trim.rect(exit.x - 1, zone.zMin - 186, 2, 180).fill(0x1d1b19);
  }
  root.addChild(trim);
  return root;
}

// Draw only nailed boards so the painted door and its handles stay visible.
export function doorBoards(width: number) {
  const root = new Container();
  for (const [y, angle] of [[-47, 0.12], [-82, -0.1]]) {
    const board = new Graphics();
    board.position.set(0, y);
    board.rotation = angle;
    const x = -width / 2;
    board.rect(x - 1, -6, width + 2, 15).fill({ color: 0x100f14, alpha: 0.8 });
    board.rect(x, -5, width, 10).fill(0x77513a);
    board.rect(x, -5, width, 2).fill(0xab805a);
    board.rect(x + 5, 1, width * 0.48, 1).fill(0x533929);
    board.rect(2, -2, width * 0.36, 1).fill(0x96694a);
    for (const nail of [x + 7, -x - 7]) {
      board.circle(nail, 0, 2).fill(0x241e1c);
      board.rect(nail - 1, -1, 2, 1).fill(0xc0b5a1);
    }
    root.addChild(board);
  }
  return root;
}
