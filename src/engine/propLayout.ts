import type { LootNodeDef, ZoneDef } from '../core/types';

// Dimensions at depth scale 1. Shared with the dev-only prop lab.
export const stationSize: Record<string, [number, number]> = {
  ticket_desk: [76, 83],
  pump_valve: [80, 92],
  signal_radio: [89, 107],
  service_counter: [140.25, 85.8],
  workbench: [133.2, 93.6],
  quest_board: [131.4, 115.2],
  bed: [192, 59.25],
};

export const lootSize: Record<LootNodeDef['kind'], [string, number, number]> = {
  crate: ['scavenge_crate', 68, 38],
  medical_crate: ['medical_supply_crate', 64, 46],
  safe: ['safe_locked', 47.5, 63],
  floorboard: ['floorboard_loose', 93, 28],
  lore: ['lore_note', 59.4, 81.6],
};

export const doorScale = 0.6;
export const beaconSize = [59.5, 58] as const;

export function propFootZ(zone: ZoneDef, prop: ZoneDef['props'][number]) {
  const z = prop.z ?? zone.zMin + 16;
  // Clear the 18px wall seam and keep the feet in the rear walking lane.
  if (prop.type !== 'stairs') return z;
  const lane = Math.round((zone.floorY - zone.zMin) * 0.38);
  return Math.max(z, Math.min(zone.floorY, zone.zMin + Math.max(24, lane)));
}

export function alignPropLights(zone: ZoneDef, depth: (z: number) => number) {
  return zone.lights.map(light => {
    const prop = zone.props.find(p => p.x === light.x && p.z === light.z);
    if (!prop || prop.z == null || !['street_lamp', 'campfire'].includes(prop.type)) return light;
    const scale = depth(prop.z);
    const lamp = prop.type === 'street_lamp';
    const offset = lamp ? (86 / 138 - 0.5) * prop.width * (prop.flip ? -1 : 1) : 0;
    const rise = lamp ? (341 - 84) / 343 : (242 - 68) / 244;
    return { ...light, x: prop.x + scale * offset, y: prop.z - (prop.alt ?? 0) - scale * rise * prop.height };
  });
}
