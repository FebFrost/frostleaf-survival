import type { NightPit } from './contracts';
import { Graphics } from 'pixi.js';

// Layer fractured ice shelves over a tapered cutaway. The collision edge
// tracks the outer rim, with the broken tips projecting into the hole.
export function drawIce(g: Graphics, p: NightPit) {
  const { x, zMin: y, width: w } = p, h = p.zMax - y;
  let seed = x * 71 + y;
  function roll(max: number) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return Math.floor(max * seed / 4294967296);
  }
  const rim: number[][] = [];
  const points = [[0, 13], [10, 2], [w * .28, 1], [w * .36, 6], [w * .56, 0], [w - 18, 3],
  [w - 5, 9], [w - 1, h * .32], [w - 6, h * .54], [w, h - 16], [w - 16, h - 1],
  [w * .61, h - 3], [w * .47, h - 9], [w * .3, h], [7, h - 5], [1, h - 22], [6, h * .49]];
  for (let i = 0; i < points.length; i++) {
    const [a, b] = points[i], [c, d] = points[(i + 1) % points.length];
    const n = Math.ceil(Math.hypot(c - a, d - b) / 13);
    for (let j = 0; j < n; j++) rim.push([x + a + (c - a) * j / n + roll(5) - 2, y + b + (d - b) * j / n + roll(5) - 2]);
  }
  const inset = (a: number, b: number, k: number) => [
    a + (x + w * .5 - a) / w * k * 2, b + (y + h * .5 - b) / h * k * 2
  ];
  for (const [k, c, alpha] of [[-11, 0x95acc8, .24], [-6, 0x567691, .6], [-3, 0x1f334c, .85], [0, 0x0a1527, 1], [9, 0x040b16, 1]]) {
    g.poly(rim.flatMap(([a, b]) => inset(a, b, k))).fill({ color: c, alpha });
  }
  for (let i = 0; i < rim.length; i++) {
    const [a, b] = rim[i], [c, d] = rim[(i + 1) % rim.length];
    const back = b < y + h * .4;
    const [e, f] = inset(a, b, roll(9) + 2);
    const [u, v] = inset(c, d, roll(5) + 2);
    const depth = back ? 12 + roll(17) : 4 + roll(5);
    const [a1, b1] = inset(a, b, -roll(9) - 2);
    const [c1, d1] = inset(c, d, -roll(9) - 2);
    g.poly([a, b, c, d, u, v + depth * .45, e, f + depth]).fill(back ? 0x18354d : 0x142337);
    g.poly([a, b, c, d, u, v + depth * .37, e, f + depth * .6]).fill(back ? 0x346080 : 0x243952);
    g.poly([a, b, e, f + depth * .6, a + 1, b]).fill(0x6a9ab3);
    g.poly([a1, b1, c1, d1, u, v, e, f]).fill([0x6b89a6, 0x829ab2, 0x9ab7cd, 0x517493][roll(4)]);
    g.poly([a1, b1, c1, d1, e, f]).fill({ color: 0xdff6ff, alpha: roll(9) * .1 });
    g.poly([e, f, u, v]).stroke({ color: iceEdge, width: 1 + roll(2), alpha: .65 });
    if (roll(4) === 0) {
      const [a2, end] = inset(a, b, -18 - roll(15));
      const b2 = Math.min(y + h + 8, Math.max(y - 8, end));
      const [a3, b3] = inset(a, b, -10);
      g.poly([a, b, a3 + 3, b3, a2, b2, a3, b3 + 2]).fill(0x18263c);
    }
  }
  for (let i = 0; i < w / 4; i++) {
    const a = x + 20 + roll(w - 49), b = y + h * .45 + roll(h * .27);
    g.rect(a, b, 2 + roll(12), 1).fill({ color: 0x5386a6, alpha: roll(6) * .085 });
    if (i % 7 === 0) {
      g.poly([a, b, a + 4, b - 3, a + 10, b - 1, a + 7, b + 2]).fill(0x47749a);
      g.poly([a, b - 1, a + 4, b - 4, a + 10, b - 2, a + 7, b]).fill(0x91b2c6);
    }
  }
}
const iceEdge = 0xb2cde0;
