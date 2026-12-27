import { MemoryStorage } from '../core/save';
import { NightJournal } from './journal';
import type { FirstNightWorld } from './world';

// One isolated journey per page load. Settings keep their usual storage.
export const storage = new MemoryStorage();

const entrances = {
  works: ['fn_siding', 'fn_works'],
  cabin: ['fn_snow_start', 'fn_snow_start_room'],
  clinic: ['fn_clinic', 'fn_clinic_room'],
  stairs: ['fn_village', 'fn_village_house'],
} as const;

export function getTrial(name: string | null) {
  if (!name || !Object.hasOwn(entrances, name)) return null;
  const [outside, inside] = entrances[name as keyof typeof entrances];
  return { storage, prepare: (world: FirstNightWorld) => prepare(world, outside, inside) };
}

function prepare(world: FirstNightWorld, outside: string, inside: string) {
  world.startNew(1217);
  // Use the real pickups so the inventory, equipment and collection flags agree.
  for (const zone of Object.values(world.zones)) {
    if (!zone.tutorial) continue;
    for (const obj of zone.objects) {
      if (obj.kind === 'loot') {
        world.enterZoneImmediate(zone.id, obj.x, obj.z, obj.alt);
        if (world.getActiveInteractPrompt()?.id !== obj.id || !world.tryInteract())
          throw new Error('Trial pickup unavailable: ' + obj.id);
      }
    }
    for (const exit of zone.exits)
      for (const flag of exit.requires ?? []) world.night.flags[flag] = true;
  }
  const yard = world.getZone(outside);
  const door = yard.exits.find(e => e.kind === 'door' && e.targetZone === inside && !e.requires?.length);
  if (!door) throw new Error('Missing trial entrance: ' + inside);
  const anchor = { zoneId: yard.id, x: door.x, z: (door.z ?? yard.zMin) + 24 };
  world.enterZoneImmediate(yard.id, anchor.x, anchor.z);
  if (!new NightJournal(storage).write('manual', {
    anchor, zoneId: yard.id, zoneName: yard.name, time: world.time,
    night: world.night, player: world.player, inventory: world.inventory.serialize(),
    runtime: world.zoneRuntimes,
  })) throw new Error('Could not create trial checkpoint');
}
