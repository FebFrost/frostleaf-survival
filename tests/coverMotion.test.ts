import { describe, expect, it } from 'vitest';
import { moveWithCover } from '../src/core/coverMotion';
import type { CoverBox } from '../src/data/cover';

const box: CoverBox = {
  id: 'crate', xMin: 100, xMax: 140, zMin: 500, zMax: 520, bottom: 0, top: 60, solid: true,
};
const point = (x: number, z: number, alt = 0) => ({ x, z, alt });

describe('swept cover movement', () => {
  it.each([20, 30, 60, 120])('slides along a wall at %i Hz and stops at its corner', fps => {
    const wall = { ...box, zMax: 610 };
    const end = { ...box, xMin: 30, zMin: 550, zMax: 590 };
    for (const boxes of [[wall, end], [end, wall]]) {
      let p = point(25, 500);
      for (let i = 0; i < fps; i++) {
        const next = point(p.x + 200 / fps, p.z + 80 / fps);
        p = { ...moveWithCover(boxes, p, next, 10, 84, false), alt: 0 };
      }
      expect(p.x).toBe(90);
      expect(p.z).toBeCloseTo(543.8);
    }
  });

  it('blocks a dash in either direction, except in another lane or above the top', () => {
    const sweep = (x: number, z: number, alt = 0) =>
      moveWithCover([box], point(x, z, alt), point(240 - x, z, alt), 10, 40, false);
    expect(sweep(0, 510).x).toBe(90);
    expect(sweep(240, 510).x).toBe(150);
    expect(sweep(0, 493).x).toBe(240);
    expect(sweep(0, 510, 60).x).toBe(240);
    expect(sweep(0, 510, 59).x).toBe(90);
  });

  it('tests height at side crossing, leaving top contact for the landing solver', () => {
    const travel = (a: number, b: number) =>
      moveWithCover([box], point(70, 510, a), point(110, 510, b), 10, 84, false);
    expect(travel(80, 50).x).toBe(110);
    expect(travel(40, 70).x).toBe(90);
    expect(travel(50, 80).x).toBe(110);
    expect(moveWithCover([box], point(96, 510, 65), point(108, 510, 52), 10, 84, false).x).toBe(108);
  });

  it('permits escape from an overlapping old spawn without skipping the next obstacle', () => {
    const other = { ...box, xMin: 200, xMax: 240 };
    expect(moveWithCover([box, other], point(120, 510), point(300, 510), 10, 84, false).x).toBe(190);
    expect(moveWithCover([box], point(90, 510), point(90, 560), 10, 84, false).z).toBe(560);
  });

  it('distinguishes overhead clearance, one-way decks and solid vehicles when dropping', () => {
    const through = (b: CoverBox, height: number, drop = false) =>
      moveWithCover([b], point(70, 510), point(160, 510), 10, height, drop).x;
    const deck = { ...box, platformPart: 'deck' as const, platformIndex: 0, bottom: 45 };
    expect(through(deck, 45)).toBe(160);
    expect(through(deck, 46)).toBe(90);
    // Dropping through the current support never disables the next side wall.
    expect(through(deck, 84, true)).toBe(90);
    expect(moveWithCover([deck], point(95, 510, 56), point(130, 510, 40), 10, 84, true).x).toBe(130);
    expect(through({ ...box, platformIndex: 0 }, 84, true)).toBe(90);
    expect(through({ ...box, solid: false }, 84)).toBe(160);
  });
});
