import { describe, expect, it, vi } from 'vitest';
import { Graphics } from 'pixi.js';
import { drawCombatFx } from '../src/engine/combatFx';

const base = {
  kind: 'slash', x: 150, y: 340, z: 420, size: 56,
  life: 0.6, maxLife: 1, alpha: 0.9, color: 0x7de8ff,
};

function render(options: Partial<Parameters<typeof drawCombatFx>[1]>) {
  const g = new Graphics();
  const polygons = vi.spyOn(g, 'poly');
  const rings = vi.spyOn(g, 'ellipse');
  const fills = vi.spyOn(g, 'fill');
  drawCombatFx(g, { ...base, ...options });
  const bounds = g.getBounds();
  const result = {
    points: polygons.mock.calls.map(([points]) => points as number[]),
    rings: rings.mock.calls,
    // Pixi's final overload only declares ColorSource. We pass FillInput objects.
    fills: fills.mock.calls.map(([fill]) => fill as unknown as { color: number; alpha: number }),
    minX: bounds.minX, maxX: bounds.maxX, minY: bounds.minY, maxY: bounds.maxY,
  };
  g.destroy();
  return result;
}

describe('combat effects', () => {
  it.each([['slash', 9], ['muzzle', 6], ['explosion', 16]] as const)(
    '%s plays distinct, deterministic frames and disappears at expiry', (kind, count) => {
      const frames = new Set<string>();
      for (let i = 0; i < count; i++) {
        const params = { kind, life: 1 - (i + 0.5) / count };
        const frame = render(params);
        expect(frame.points.length).toBeGreaterThan(0);
        expect(frame.points.flat().every(Number.isFinite)).toBe(true);
        expect(frame.fills.every(f => f.alpha > 0 && f.alpha <= base.alpha)).toBe(true);
        expect(render(params).points).toEqual(frame.points);
        frames.add(JSON.stringify(frame.points));
      }
      expect(frames.size).toBe(count);
      expect(render({ kind, life: 0 })).toMatchObject({ points: [], rings: [] });
    },
  );

  it('mirrors the downward sweep without turning it upside down', () => {
    const right = render({ facing: 1 });
    const left = render({ facing: -1 });
    expect(right.minX).toBeGreaterThan(base.x);
    expect(left.maxX).toBeLessThan(base.x);
    expect(left.minX + right.maxX).toBeCloseTo(2 * base.x);
    expect(left.minY).toBeCloseTo(right.minY);
    expect(left.maxY).toBeCloseTo(right.maxY);
    expect(render({ life: 0.9 }).maxY).toBeLessThan(render({ life: 0.2 }).maxY);
    expect(right.fills.map(f => f.color)).toContain(0x7de8ff);
    expect(render({ color: 0xf0b260 }).fills.map(f => f.color)).toContain(0xf0b260);
  });

  it('rotates around the muzzle with the shot', () => {
    const right = render({ kind: 'muzzle', angle: 0 });
    const up = render({ kind: 'muzzle', angle: -Math.PI / 2 });
    expect(right.minX).toBeCloseTo(base.x);
    expect(up.maxY).toBeCloseTo(base.y);
    expect(right.maxX - base.x).toBeCloseTo(base.y - up.minY);
  });

  it('keeps the expanding shockwave on the ground beneath an airborne blast', () => {
    const early = render({ kind: 'explosion', life: 0.95 });
    const late = render({ kind: 'explosion', life: 0.1 });
    expect(early.rings[0].slice(0, 2)).toEqual([base.x, base.z]);
    expect(early.rings[0][2]).toBeLessThan(late.rings[0][2]);
    expect(late.rings[0][2]).toBeLessThanOrEqual(base.size);
    expect(early.points.flat().filter((_, i) => i % 2).every(y => y < base.z)).toBe(true);
    expect(late.fills.map(f => f.color)).not.toContain(0xffffdf);
  });
});
