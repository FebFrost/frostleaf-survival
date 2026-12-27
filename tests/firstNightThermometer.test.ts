import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { survivalNotice, temperaturePosition } from '../src/firstNight/hudExtras';
import { FirstNightWorld } from '../src/firstNight/world';
import { supplyArt } from '../src/ui/bagIcons';

it('reserves the last quarter of the scale for warming above 37°C', () => {
  expect(temperaturePosition(37)).toBe(75);
  expect(temperaturePosition(38.5)).toBe(93.75);
  expect(temperaturePosition(28)).toBe(0);
  expect(temperaturePosition(40)).toBe(100);
  for (let tenth=300; tenth<390; tenth++) {
    expect(temperaturePosition(tenth/10)).toBeLessThan(temperaturePosition((tenth+1)/10));
  }
});

it('leaves only hunger in the side notice, including during frost damage', () => {
  const w = new FirstNightWorld(new MemoryStorage());
  const state = w.night.survival;
  state.temperature = 32;
  state.trend = -2;
  expect(survivalNotice(w)).toBe('');
  state.hunger = 20;
  expect(survivalNotice(w)).toContain('饥饿');
  expect(survivalNotice(w)).not.toMatch(/冻伤|°C/);
});

it('selects the field coat without changing the ration art', () => {
  expect(supplyArt('coat')).toContain('/firstNight/coat_field.png');
  expect(supplyArt('food')).toContain('/firstNight/ration.png');
});
