import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { mapMark } from '../src/firstNight/mapMarks';
import { nightMap, nightMapBody } from '../src/firstNight/uiMap';
import { FirstNightWorld } from '../src/firstNight/world';

function session() {
  const w = new FirstNightWorld(new MemoryStorage());
  w.startNew(8429);
  return w;
}

it('maps the new woods, sawmill and village and gives a home precedence', () => {
  expect(mapMark('fn_grove', false, 0, 0)).toBe('');
  for (const id of ['fn_woods', 'fn_timber', 'fn_village']) {
    expect(mapMark(id, false, 0, 0)).toContain('map_marks.png');
    expect(mapMark(id, true, 0, 0)).toContain('data-mark="home"');
  }
  const w = session();
  w.currentZoneId = 'fn_woods_room';
  const map = nightMap(w.zones,w.getZone(),w.currentZoneId,w.zoneRuntimes);
  expect(map).toContain('data-mark="home"');
  expect(map).not.toContain('data-mark="grove"');
  expect(map).toContain('data-mark="village"');
});

it('shows available wood and the actual hearth state', () => {
  const w = session();
  w.currentZoneId = 'fn_woods';
  expect(nightMapBody(w)).toContain('可拾取木材');
  for (const o of w.getZone().objects) {
    if (o.items?.some(i => i.id === 'wood')) w.night.flags[o.id] = true;
  }
  expect(nightMapBody(w)).not.toContain('可拾取木材');
  w.currentZoneId = 'fn_woods_room';
  w.night.wood = 2;
  expect(nightMapBody(w)).toContain('随身木材 ×2');
  expect(nightMapBody(w)).toContain('壁炉未燃');
  w.night.flags.fn_woods_room_hearth = true;
  expect(nightMapBody(w)).toContain('壁炉已点燃');
});

it('keeps the occupied hunting cabin off the list of available homes', () => {
  const w = session();
  w.currentZoneId = 'fn_camp';
  const body = nightMapBody(w);
  expect(body).toContain('猎人小屋 · 有人居住');
  expect(body.split('data-zone="fn_camp"')[1].split('</div>')[0]).not.toContain('可安家');
});
