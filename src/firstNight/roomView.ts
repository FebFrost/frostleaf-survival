import type { ZoneDef } from '../core/types';
import { VIEWPORT } from '../data/config';

export const roomArt = ['cabin_room_v2', 'clinic_room_v2', 'loft_room_v2'] as const;
export type RoomArt = typeof roomArt[number];

export function roomKey(zone?: ZoneDef) {
  if (zone?.zoneType !== 'indoor') return;
  return roomArt.find(key => zone.background === './assets/firstNight/' + key + '.png');
}

export function roomView(zone: ZoneDef) {
  const zoom = VIEWPORT.WIDTH / zone.width;
  const height = VIEWPORT.HEIGHT / zoom;
  const wall = height * 0.69;
  return { zoom, height, wall, top: zone.zMin - wall };
}

export function backgroundTravel(zone: ZoneDef, firstNight: boolean) {
  return zone.zoneType === 'outdoor' ? 0.35 : firstNight ? 1 : 0.82;
}
