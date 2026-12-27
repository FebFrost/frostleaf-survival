import { describe, expect, it } from 'vitest';
import { isHeatSource, toggleHearth, warmsAt } from '../src/firstNight/hearth';
import { createSurvival, stepSurvival } from '../src/firstNight/survival';

const cabin = { kind: 'hearth', id: 'cabin_hearth' };
const lodge = { kind: 'hearth', id: 'lodge_hearth' };
const fire = { kind: 'fire', id: 'fn_warmed', radius: 151 };
const room = { outdoor: false, blizzard: false, coat: false, night: 1, sprint: false, intensity: 1 };

describe('First Night hearths', () => {
  it('keeps legacy visit flags and scrap separate from fire and fuel', () => {
    const old = { flags: { cabin_fire: true }, material: 99 };
    expect(isHeatSource(old, cabin)).toBe(false);
    expect(toggleHearth(old, cabin)).toEqual({ result: 'noWood', wood: 0, flags: old.flags });
    expect(old).toEqual({ flags: { cabin_fire: true }, material: 99 });
  });

  it('charges once per ignition and allows extinguishing with no wood left', () => {
    const start = Object.freeze({ wood: 1, flags: Object.freeze({ quest: true }) });
    const lit = toggleHearth(start, cabin);
    expect(lit).toEqual({ result: 'lit', wood: 0, flags: { quest: true, cabin_hearth: true } });
    const off = toggleHearth(lit, cabin);
    expect(off).toEqual({ result: 'extinguished', wood: 0, flags: { quest: true, cabin_hearth: false } });
    expect(isHeatSource(lit, cabin)).toBe(true);
    expect(toggleHearth(off, cabin).result).toBe('noWood');
    expect(toggleHearth({ ...off, wood: 2 }, cabin)).toEqual({ ...lit, wood: 1 });
  });

  it('stores each room independently through JSON round trips', () => {
    const one = toggleHearth({ flags: {}, wood: 2 }, cabin);
    expect(isHeatSource(one, lodge)).toBe(false);
    const both = toggleHearth(one, lodge);
    const { flags, wood } = toggleHearth(both, cabin);
    const restored = JSON.parse(JSON.stringify({ flags, wood }));
    expect(isHeatSource(restored, cabin)).toBe(false);
    expect(isHeatSource(restored, lodge)).toBe(true);
    expect(restored.wood).toBe(0);
  });

  it('preserves permanent fire radii and ignores unrelated flags', () => {
    const n = { wood: 2, flags: { bed: true, fn_warmed: false } };
    expect(warmsAt(n, fire, 151)).toBe(true);
    expect(warmsAt(n, fire, 151.1)).toBe(false);
    expect(warmsAt(n, { kind: 'fire', id: 'outdoor' }, 150)).toBe(true);
    expect(warmsAt(n, { kind: 'home', id: 'bed' }, 0)).toBe(false);
    expect(toggleHearth(n, fire)).toEqual({ ...n, result: 'invalid' });
  });

  it('warms slowly in an empty room and quickly only within a burning hearth radius', () => {
    const n = { wood: 2, flags: {} };
    const lit = toggleHearth(n, cabin);
    const off = toggleHearth(lit, cabin);
    function afterFiveSeconds(fire: boolean) {
      const s = { ...createSurvival(), temperature: 33 };
      stepSurvival(s, { ...room, fire }, 5);
      return s.temperature;
    }
    expect(afterFiveSeconds(warmsAt(n, cabin, 0))).toBeCloseTo(33.45);
    expect(afterFiveSeconds(warmsAt(lit, cabin, 150))).toBeCloseTo(36.25);
    expect(afterFiveSeconds(warmsAt(lit, cabin, 151))).toBeCloseTo(33.45);
    expect(afterFiveSeconds(warmsAt(off, cabin, 0))).toBeCloseTo(33.45);
    const s = createSurvival();
    for (let second = 0; second < 180; second++) {
      stepSurvival(s, { ...room, fire: warmsAt(lit, cabin, 0) }, 1);
    }
    expect(s.temperature).toBe(38.5);
    expect(lit.wood).toBe(1);
    expect(isHeatSource(lit, cabin)).toBe(true);
  });
});
