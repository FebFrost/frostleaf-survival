import { afterEach, expect, it, vi } from 'vitest';
import { SLOT_TO_WEAPON, WEAPON_DEFS } from '../src/data/items';
import { preloadWeaponIcons } from '../src/ui/weaponIcons';

afterEach(() => { vi.unstubAllGlobals(); });

it('loads every slot before switching and keeps the same images across carousel rotations', () => {
  const requests: string[] = [];
  vi.stubGlobal('Image', class {
    set src(url: string) { requests.push(url); }
  });
  const icon = preloadWeaponIcons();
  const ids = Object.values(SLOT_TO_WEAPON);
  expect(requests).toEqual(ids.map(id => `./assets/ui/${id}.png`));
  const original = ids.map(icon);
  expect(new Set(original).size).toBe(ids.length);
  for (const [slot, id] of ids.entries()) {
    expect(icon(id)).toBe(original[slot]);
    expect(icon(id).alt).toBe(WEAPON_DEFS[id].name);
  }
  expect(requests).toHaveLength(ids.length);
});

it('retries a broken preload once without flooding the server on HUD refresh', () => {
  const requests: string[] = [];
  vi.stubGlobal('Image', class {
    complete = true;
    naturalWidth = 0;
    set src(url: string) { requests.push(url); }
  });
  const icon = preloadWeaponIcons();
  requests.length = 0;
  for (let i = 0; i < 10; i++) icon('mp5');
  expect(requests).toEqual([WEAPON_DEFS.mp5.icon]);
});
