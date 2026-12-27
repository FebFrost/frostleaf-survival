import { describe, expect, it } from 'vitest';
import type { SurvivalContext } from '../src/firstNight/contracts';
import {
  coldSpeed, createSurvival, eatFood, FOOD_HEAL, hungerBand, stepRecovery,
  stepSurvival, temperatureBand, temperatureTrend,
} from '../src/firstNight/survival';

const field: SurvivalContext = {
  outdoor: true, blizzard: false, coat: false, fire: false,
  night: 0, sprint: false, intensity: 1,
};
const room = { ...field, outdoor: false };

describe('First Night survival', () => {
  it.each([
    { blizzard: false, coat: false, rate: 0.0684 },
    { blizzard: false, coat: true, rate: 0.0171 },
    { blizzard: true, coat: false, rate: 0.1824 },
    { blizzard: true, coat: true, rate: 0.114 },
  ])('preserves outdoor scaling for blizzard=$blizzard coat=$coat', ({ blizzard, coat, rate }) => {
    for (const night of [0, 1]) for (const intensity of [0.5, 1, 2]) {
      const s = createSurvival();
      const ctx = { ...field, blizzard, coat, night, intensity };
      const secondsPerDegree = 1 / (rate * intensity * (1 + night * 0.5));
      stepSurvival(s, ctx, secondsPerDegree);
      expect(s.temperature).toBeCloseTo(36, 8);
      expect(temperatureBand(s)).toBe('normal');
      stepSurvival(s, ctx, 3 * secondsPerDegree);
      expect(s.temperature).toBeCloseTo(33, 8);
      expect(stepSurvival(s, ctx, 4.99)).toBe(0);
      expect(stepSurvival(s, ctx, 0.01)).toBe(4);
      expect(stepSurvival(s, ctx, 30)).toBe(24);
    }
  });

  it('shows cold on the short crossing and warms up by the fire', () => {
    const s = createSurvival();
    const storm = { ...field, blizzard: true, sprint: true };
    expect(stepSurvival(s, storm, 6)).toBe(0);
    expect(stepSurvival(s, { ...storm, coat: true }, 2)).toBe(0);
    expect(s.temperature).toBeCloseTo(35.6776);
    expect(temperatureBand(s)).toBe('cold');
    expect(temperatureTrend(s)).toBe(-2);
    expect(coldSpeed(s)).toBeGreaterThan(0.96);
    stepSurvival(s, { ...storm, fire: true }, 2);
    expect(s.temperature).toBeCloseTo(36.9776);
    expect(temperatureTrend(s)).toBe(2);
    expect(temperatureBand(s)).toBe('normal');
    stepSurvival(s, { ...storm, fire: true }, 4);
    expect(temperatureBand(s)).toBe('hot');
    expect(temperatureTrend(s)).toBe(0);
    expect(coldSpeed(s)).toBe(1);
    stepSurvival(s, room, 1);
    expect(s.temperature).toBeCloseTo(38.41);
    expect(temperatureTrend(s)).toBe(-1);
    s.temperature = 31;
    stepSurvival(s, room, 1);
    expect(temperatureTrend(s)).toBe(1);
    expect(coldSpeed(s)).toBeCloseTo(0.82);
  });

  it('gives a coat four times the exploration time in clear weather', () => {
    const s = createSurvival();
    const clothed = createSurvival();
    stepSurvival(s, field, 15);
    stepSurvival(clothed, { ...field, coat: true }, 60);
    expect(clothed.temperature).toBeCloseTo(s.temperature);
    expect(temperatureBand(s)).toBe('cold');
    expect(coldSpeed(s)).toBeLessThan(1);
    expect(stepSurvival(s, field, 48)).toBe(0);
    expect(stepSurvival(s, field, 1)).toBe(4);
  });

  it.each([20, 60, 144])('counts only time at extreme cold at %i fps', fps => {
    const s = createSurvival();
    let damage = 0;
    for (let i = 0; i < fps * 90; i++) damage += stepSurvival(s, field, 1 / fps);
    expect(damage).toBe(24);
    const remainder = 90 - 4 / 0.0684 - 6 * 5;
    expect(s.frostSeconds).toBeCloseTo(remainder);
    expect(s.hunger).toBeCloseTo(74.2);
    const saved = JSON.stringify(s);
    for (const dt of [0, -1, NaN, Infinity]) {
      expect(stepSurvival(s, field, dt)).toBe(0);
      expect(stepRecovery(s, true, true, 50, dt)).toBe(0);
    }
    expect(JSON.stringify(s)).toBe(saved);
    const loaded = JSON.parse(saved);
    expect(stepSurvival(loaded, field, 5 - remainder)).toBe(4);
    stepSurvival(loaded, field, 2);
    expect(stepSurvival(loaded, { ...field, fire: true }, 10)).toBe(4);
    expect(loaded.frostSeconds).toBe(0);
  });

  it('keeps elapsed seconds from old saves without triggering the old three-second tick', () => {
    const s = { temperature: 32, hunger: 75, frostSeconds: 2.8 };
    expect(stepSurvival(s, field, 2.19)).toBe(0);
    expect(stepSurvival(s, field, 0.01)).toBe(4);
    expect(s.frostSeconds).toBeCloseTo(0);
    const older = { temperature: 32, hunger: 75 };
    expect(stepSurvival(older, field, 4.99)).toBe(0);
    expect(stepSurvival(older, field, 0.01)).toBe(4);
  });

  it('clears partial exposure on thaw and never bills the warm part of the frame', () => {
    const s = { ...createSurvival(), temperature: 32.94, frostSeconds: 4.8 };
    expect(stepSurvival(s, { ...room, fire: true }, 1)).toBe(0);
    expect(s.frostSeconds).toBe(0);
    expect(stepSurvival(s, field, 13.6)).toBe(0);
    expect(stepSurvival(s, field, 0.1)).toBe(4);
  });

  it('counts rest across small steps without drifting by a frame', () => {
    for (const fps of [20, 60, 144]) {
      const s = createSurvival();
      const pulses: number[] = [];
      for (let i = 1; i <= fps * 19; i++) {
        stepSurvival(s, room, 1 / fps);
        if (stepRecovery(s, false, false, 30, 1 / fps)) pulses.push(i / fps);
      }
      expect(pulses).toEqual([13, 16, 19]);
      expect(s.hunger).toBeCloseTo(85 - 19 * 0.12 - 9);
    }
  });

  it('lets a clothed survivor last a clear night and makes shelter safe in a storm', () => {
    const damage = (ctx: SurvivalContext) => {
      const s = createSurvival();
      let loss = 0;
      for (let i = 0; i < 180 * 20; i++) {
        loss += stepSurvival(s, { ...ctx, night: i / 3600 }, 0.05);
      }
      return loss;
    };
    expect(damage(field)).toBeGreaterThanOrEqual(100);
    expect(damage({ ...field, coat: true })).toBeLessThan(100);
    expect(damage({ ...room, blizzard: true, intensity: 2 })).toBe(0);
    expect(damage({ ...field, fire: true, blizzard: true, intensity: 2 })).toBe(0);
  });

  it('resumes a partial rest and interrupts on movement or damage', () => {
    const s = createSurvival();
    expect(stepRecovery(s, false, false, 20, 12.9)).toBe(0);
    const loaded = JSON.parse(JSON.stringify(s));
    expect(stepRecovery(loaded, false, false, 20, 0.1)).toBe(5);
    expect(stepRecovery(loaded, false, false, 15, 3)).toBe(5);
    expect(loaded.hunger).toBe(79);
    expect(stepRecovery(loaded, true, false, 10, 1)).toBe(0);
    expect(stepRecovery(loaded, false, false, 10, 12)).toBe(0);
    expect(stepRecovery(loaded, false, true, 14, 1)).toBe(0);
    expect(stepRecovery(loaded, false, false, 14, 12)).toBe(0);
    expect(loaded.hunger).toBe(79);
  });

  it('charges only for effective healing and blocks it only at low satiety', () => {
    const s = createSurvival();
    expect(hungerBand(s)).toBe('full');
    expect(stepRecovery(s, false, false, 0, 40)).toBe(0);
    expect(s.hunger).toBe(85);
    s.hunger = 25;
    expect(hungerBand(s)).toBe('normal');
    expect(stepRecovery(s, false, false, 2, 20)).toBe(2);
    expect(s.hunger).toBe(22);
    expect(hungerBand(s)).toBe('hungry');
    expect(stepRecovery(s, false, false, 20, 40)).toBe(0);
    expect(coldSpeed(s)).toBe(1);
    eatFood(s);
    expect(s.hunger).toBe(57);
    expect(FOOD_HEAL).toBe(8);
    eatFood(s);
    eatFood(s);
    expect(s.hunger).toBe(100);
  });
});
