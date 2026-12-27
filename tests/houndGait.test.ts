import { describe, expect, it } from 'vitest';
import { createMonster } from '../src/core/monster';
import { CONFIG } from '../src/data/config';
import { sampleHoundGait } from '../src/engine/houndGait';

function movingHound() {
  const m = createMonster('hound', 0, 0);
  m.state = 'chase';
  m.animTime = 0;
  m.vx = m.speed;
  return m;
}

describe('H2 stride', () => {
  it('plants both pairs at y=242 and retains two aerial phases in order', () => {
    const m = movingHound();
    const bottoms = [234, 238, 226, 211, 241, 250, 227, 223];
    const frames: number[] = [];
    const heights: number[] = [];
    for (let i = 0; i <= 810; i++) {
      m.x = i / 100 * 172 / 13.5;
      const { frame, offsetY } = sampleHoundGait(m)!;
      if (frames[frames.length - 1] === frame) continue;
      frames.push(frame);
      heights.push(242 - bottoms[frame] - offsetY);
    }
    expect(frames).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 0]);
    expect(heights).toEqual([0, 0, 12, 22, 0, 0, 12, 17, 0]);
  });

  it('keeps phase across AI switches, repeated draws and long time gaps', () => {
    const m = movingHound();
    sampleHoundGait(m);
    m.x = 172 * 2.5 / 13.5;
    const pose = sampleHoundGait(m);
    expect(pose?.frame).toBe(2);
    m.animTime += 101;
    m.state = 'patrol';
    expect(sampleHoundGait(m)).toEqual(pose);
    expect(sampleHoundGait(m)).toEqual(pose);
    m.x -= 0.38 * 172 / 8.5;
    expect(sampleHoundGait(m)?.frame).toBe(3);
  });

  it('matches diagonal and depth motion without sharing progress between hounds', () => {
    const a = movingHound();
    const b = movingHound();
    sampleHoundGait(a);
    sampleHoundGait(b);
    a.x = 5 * 172 * Math.SQRT1_2 / 13.5;
    a.z = a.x * CONFIG.Z_SPEED_RATIO;
    expect(sampleHoundGait(a)?.frame).toBe(4);
    expect(sampleHoundGait(b)?.frame).toBe(0);
    b.z = -5 * 172 * CONFIG.Z_SPEED_RATIO / 13.5;
    expect(sampleHoundGait(b)).toEqual(sampleHoundGait(a));
  });

  it('releases the stride on stops and attacks and reenters on a contact frame', () => {
    const m = movingHound();
    sampleHoundGait(m);
    m.x += 40;
    expect(sampleHoundGait(m)?.frame).toBe(2);
    m.vx = 0;
    expect(sampleHoundGait(m)).toBeNull();
    m.vx = m.speed;
    expect(sampleHoundGait(m)?.frame).toBe(0);
    m.state = 'attack';
    expect(sampleHoundGait(m)).toBeNull();
  });
});
