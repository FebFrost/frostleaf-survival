import { MemoryStorage } from '../core/save';
import { SNOW_ID, TUTORIAL_ID } from './contracts';
import { tutorialRefill } from './tutorial';
import type { FirstNightWorld } from './world';

const stops: Record<string, [outside: string, inside?: string]> = {
  hall: [TUTORIAL_ID],
  range: ['fn_range'],
  control: ['fn_control'],
  cold: ['fn_crossing'],
  trail: [SNOW_ID],
  woods: ['fn_woods'],
  timber: ['fn_timber'],
  hunter: ['fn_camp', 'fn_camp_room'],
  hearth: ['fn_woods', 'fn_woods_room'],
  siding: ['fn_siding', 'fn_siding_room'],
  works: ['fn_siding', 'fn_works'],
  cabin: [SNOW_ID, 'fn_snow_start_room'],
  clinic: ['fn_clinic', 'fn_clinic_room'],
  stairs: ['fn_village', 'fn_village_house'],
};

export function getTrial(name: string | null) {
  if (!name || !Object.hasOwn(stops, name)) return null;
  const [outside, inside] = stops[name];
  return {
    storage: new MemoryStorage(),
    prepare: name === 'hall' ? null : (world: FirstNightWorld) => prepare(world, outside, inside),
  };
}

function prepare(world: FirstNightWorld, outside: string, inside?: string) {
  world.startNew(1217);
  // Follow the real exits, stopping before touching anything in the requested lesson.
  while (world.getZone().tutorial && world.currentZoneId !== outside) {
    const zone = world.getZone();
    const exit = zone.exits[0];
    for (const obj of zone.objects) {
      if (!exit.requires?.includes(obj.id)) continue;
      world.enterZoneImmediate(zone.id, obj.x, obj.z, obj.alt);
      if (obj.kind === 'loot' || obj.kind === 'switch') {
        if (world.getActiveInteractPrompt()?.id !== obj.id || !world.tryInteract())
          throw new Error('Trial interaction unavailable: ' + obj.id);
        tutorialRefill(world);
      } else if (obj.kind === 'fire') {
        if (world.nearFire) world.night.flags[obj.id] = true;
      } else {
        world.hitObject(obj.id, obj.hp ?? 1);
      }
    }
    if (exit.requires?.some(id => !world.night.flags[id]))
      throw new Error('Incomplete trial prerequisites: ' + exit.id);
    world.enterZoneImmediate(exit.targetZone, exit.targetX, exit.targetZ, exit.targetAlt);
  }
  const yard = world.getZone(outside);
  if (outside === 'fn_woods' || outside === 'fn_timber') {
    const bundles = yard.objects.filter(o => o.items?.some(i => i.id === 'wood')).sort((a,b) => a.x - b.x);
    if (!inside) {
      const first = bundles[0];
      world.enterZoneImmediate(outside, first.x - 48, first.z);
    } else {
      // Let the real pickups mark the two bundles as collected in the trial save.
      for (const bundle of bundles.slice(0, 2)) {
        world.enterZoneImmediate(outside, bundle.x, bundle.z);
        if (world.getActiveInteractPrompt()?.id !== bundle.id || !world.tryInteract())
          throw new Error('Trial wood unavailable: ' + bundle.id);
      }
      if ((world.night.wood ?? 0) < 2) throw new Error('Insufficient trial firewood');
    }
  }
  if (inside) {
    const door = yard.exits.find(e => e.kind === 'door' && e.targetZone === inside &&
      (outside === 'fn_camp' || !e.requires?.length));
    if (!door) throw new Error('Missing trial entrance: ' + inside);
    world.enterZoneImmediate(outside, door.x, (door.z ?? yard.zMin) + 24);
  } else if (outside === SNOW_ID) {
    const sign = yard.objects.find(o => o.kind === 'sign')!;
    // Leave space for the snow trail's directional chevrons beside the sign.
    world.enterZoneImmediate(outside, sign.x - 194, yard.floorY);
  } else if (outside === 'fn_crossing') {
    const coat = yard.objects.find(o => o.items?.some(i => i.id === 'coat'))!;
    world.enterZoneImmediate(outside, coat.x - 60, coat.z);
  }
  if (!world.saveManual()) throw new Error('Could not create trial checkpoint');
}
