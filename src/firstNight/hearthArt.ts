import type { Container } from 'pixi.js';
import type { LightDef } from '../core/types';
import type { NightObject, NightState } from './contracts';
import { nightSprite } from './sceneArt';

export function hearthArt(root: Container, o: NightObject, light: LightDef) {
  // Both paintings share the same brick baseline. At this scale the visible
  // stove is 80 x 95, with the flame centered 52 units above the bricks.
  const cold = nightSprite(root, 'hearth_off', 100, 97);
  const hot = nightSprite(root, 'hearth_on', 100, 97);
  for (const sprite of [cold, hot]) sprite.anchor.set(.497, 1347 / 1367);
  hot.visible = false;
  light.color = 0xff913e;
  light.intensity = 0;

  return (s: NightState, t: number, _dt: number) => {
    hot.visible = !!s.flags[o.id];
    if (!hot.visible) {
      light.intensity = 0;
      return;
    }
    // Blend over the unlit painting so only the firebox visibly fluctuates.
    const pulse = .5 * Math.sin(t * 5.2) + .3 * Math.sin(t * 11.7) + .2 * Math.sin(t * 17.9);
    hot.alpha = .91 + .09 * pulse;
    light.intensity = .86 + .12 * pulse;
  };
}
