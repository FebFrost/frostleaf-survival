import type { Graphics, Sprite } from 'pixi.js';

// The original 264×234 staircase ends flush at the underside of the first
// step. Reserve the last four units for the steel shoe beneath it.
const width = 264, height = 234, shoe = 4;
export const stairAnchor = (height + shoe) / height;

/** Backing shares the stair's depth wrapper and foreground mask. The origin
 * of the drawing is the upper left of the unmirrored source illustration. */
export function drawStairFrame(frame: Graphics, flight: Sprite) {
  const sx = flight.width / width * Math.sign(flight.scale.x);
  const sy = flight.height / height;
  frame.scale.set(sx, sy);
  frame.position.set(flight.x - sx * width / 2, flight.y - sy * (height + shoe));
  const ink = 0x211e24, steel = 0x565461, edge = 0x92847b;
  const rect = (x: number, y: number, w: number, h: number, color: number) =>
    frame.rect(x, y, w, h).fill(color);
  // Shallow cast shadow, with separate, tight contact patches at the feet.
  frame.poly([8,238, 44,225, 258,225, 249,238]).fill({ color: 0x070c18, alpha: 0.2 });
  for (const [x, span] of [[23, 30], [239, 21]]) {
    frame.ellipse(x, 238, span + 6, 5).fill({ color: 0x070b15, alpha: 0.38 });
    frame.ellipse(x, 238, span, 2.5).fill({ color: 0x070b15, alpha: 0.68 });
  }
  // A knee brace joins the outside I-beam to the landing and stringer.
  for (const [weight, color] of [[10, ink], [6, steel], [2, edge]]) {
    frame.moveTo(209, 72).lineTo(239, 108).stroke({ width: weight, color });
  }
  rect(231, 69, 16, 166, ink);
  rect(233, 71, 12, 162, 0x3e3b44);
  rect(234, 76, 3, 151, edge);
  rect(242, 76, 2, 151, steel);
  // Broken highlights and oxidation match the weathered stringer.
  for (const y of [92, 119, 154, 183, 211]) {
    rect(234, y, 2, 5, 0x725044);
    rect(235, y + 4, 3, 2, 0x57413e);
    rect(242, y - 3, 2, 7, 0x43373a);
    rect(233, y + 7, 2, 3, 0xb29e85);
  }
  rect(233, 112, 12, 8, 0x343039);
  rect(234, 120, 3, 4, 0x675351);
  rect(233, 212, 12, 8, 0x51413e);
  rect(213, 69, 51, 8, ink);
  rect(217, 72, 45, 3, 0x806652);
  for (const y of [77, 103, 220]) {
    rect(229, y, 20, 9, ink);
    rect(230, y + 1, 18, 6, steel);
    rect(230, y + 1, 18, 1, edge);
    for (const x of [233, 243]) rect(x, y + 3, 2, 2, 0xbfa68a);
  }
  for (const [x, span] of [[1, 46], [222, 34]]) {
    rect(x, 232, span, 6, ink);
    rect(x + 1, 233, span - 2, 3, 0x73645b);
    rect(x + 2, 233, span - 4, 1, 0xc79d6b);
    for (const bolt of [x + 3, x + span - 6]) rect(bolt, 231, 3, 3, ink);
  }
}
