import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { nightAtlas, nightMapBody } from '../src/firstNight/uiMap';
import { FirstNightWorld } from '../src/firstNight/world';

it.each([
  ['fn_snow_start_room', 'fn_snow_start'],
  ['fn_village_house', 'fn_village'],
])('keeps both floors of %s on one snow cell', (id, site) => {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(2);
  const room = w.zones[id];
  const stairs = room.exits.find(e => e.kind === 'stairs_up')!;
  const upper = w.zones[stairs.targetZone];
  w.night.home = {zoneId:'fn_snow_start_room', x:440, z:550};
  w.currentZoneId = id;
  const lower = nightMapBody(w);
  expect(lower).not.toMatch(/记录仪|存档/);
  expect(lower).toContain('出屋 ' + w.zones[site].name);
  expect(lower).toContain('上楼 ' + upper.name);
  w.currentZoneId = upper.id;
  const atlas = nightAtlas(w);
  expect(atlas.here.id).toBe(site);
  expect(atlas.base?.id).toBe('fn_snow_start');
  expect(atlas.cells.get(site)?.rooms).toEqual(expect.arrayContaining([room, upper]));
  expect(atlas.nodes).toHaveLength(Object.values(w.zones).filter(z => z.cell).length);
  const html = nightMapBody(w);
  expect(html).toContain('下楼 ' + room.name);
  expect(html).not.toContain('出屋');
  expect(html.match(/当前 · 屋内/g)).toHaveLength(1);
  // Resolve stairs without site hints, then isolate the cycle.
  room.siteId = upper.siteId = undefined;
  expect(nightAtlas(w).here.id).toBe(site);
  room.exits = [stairs];
  expect(() => nightMapBody(w)).not.toThrow();
});
