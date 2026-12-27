import { expect, it } from 'vitest';
import { pitProjection } from '../src/engine/pitProjection';

const bridge = { x: 1010, width: 70, zMin: 490, zMax: 640 };

it.each([490, 560, 640])('keeps descent monotone and inside the bridge at z=%i', z => {
  for (const x of [1010, 1045, 1080]) {
    let last = pitProjection(bridge, x, z, 0, true);
    expect(x + last.dx).toBe(x);
    expect([last.dy, last.scale, last.alpha]).toEqual([0, 1, 1]);
    for (let depth = 1; depth <= 152; depth++) {
      const view = pitProjection(bridge, x, z, depth, true);
      expect(view.dy).toBeGreaterThan(last.dy);
      expect(view.alpha).toBeLessThanOrEqual(last.alpha);
      if (depth >= 52) {
        expect(view.dx - view.left).toBeGreaterThanOrEqual(26);
        expect(view.right - view.dx).toBeGreaterThanOrEqual(26);
      }
      last = view;
    }
    expect(last.alpha).toBe(0);
    expect(last.bottom + z).toBe(650);
  }
});

it('keeps ice fragments in front of the body on both banks and at the front tip', () => {
  const ice = { x: 760, width: 125, zMin: 494, zMax: 588 };
  for (const x of [760, 822, 885]) {
    const f = pitProjection(ice, x, 588, 70, false);
    expect([x + f.left, x + f.right, 588 + f.bottom]).toEqual([770, 875, 578]);
    expect(f.rim).toBe(f.bottom);
  }
});
