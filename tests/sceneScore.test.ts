import { describe, expect, it } from 'vitest';
import { selectScene } from '../src/engine/sceneScore';

describe('scene music', () => {
  it('prioritizes the title and keeps the same theme across the base', () => {
    expect(selectScene(true, false, 'hospital', 1)).toBe('title');
    for (const zone of ['outpost', 'base_1f', 'base_2f', 'base_roof'] as const) {
      expect(selectScene(false, true, zone, 1)).toBe('base');
    }
  });

  it('keeps the hospital and bunker independent of time', () => {
    for (const zone of ['hospital', 'bunker'] as const) {
      for (const darkness of [0, 1]) expect(selectScene(false, false, zone, darkness)).toBe(zone);
    }
  });

  it('does not alternate tracks near dusk or dawn', () => {
    expect(selectScene(false, false, 'forest', 0.48, 'day')).toBe('day');
    expect(selectScene(false, false, 'forest', 0.54, 'day')).toBe('night');
    expect(selectScene(false, false, 'highway', 0.45, 'night')).toBe('night');
    expect(selectScene(false, false, 'village', 0.4, 'night')).toBe('day');
  });
});
