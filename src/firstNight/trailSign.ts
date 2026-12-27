import type { Container } from 'pixi.js';
import { SNOW_ID, type NightObject, type NightZone } from './contracts';
import { nightSprite } from './sceneArt';

/** Local destination signs only. Ground crossings and warnings keep their own symbols. */
export function trailSign(root: Container, o: NightObject, zone: NightZone): boolean {
  if (o.kind !== 'sign' || zone.zoneType !== 'outdoor' || zone.tutorial) return false;
  const cabin = zone.id === SNOW_ID && o.id === 'fn_snow_start_sign';
  const village = zone.id === 'fn_road' && o.id === 'fn_road_sign';
  if (!cabin && !village) return false;

  // Keep the marker behind the spawn lane. Move the parent so the night light follows.
  if (cabin) {
    root.position.set(o.x - 42, o.z - 46);
    root.zIndex -= 46;
  }
  const sign = nightSprite(root, 'trail_sign', 99, 99);
  // The post is left of the canvas centre because of the projecting arrowhead.
  sign.anchor.set(565 / 1254, 1236 / 1254);
  return true;
}
