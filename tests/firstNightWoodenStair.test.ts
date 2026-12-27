import { Container, Sprite, Texture } from 'pixi.js';
import { expect, it } from 'vitest';
import { createSnow } from '../src/firstNight/snow';
import { roomStair, woodenStair } from '../src/firstNight/woodenStair';
import { roomView } from '../src/firstNight/roomView';

it('draws timber at the stair foot and landing within the fixed room camera', () => {
  const { zones } = createSnow(1217);
  const rendered: string[] = [];
  for (const zone of Object.values(zones)) {
    for (const exit of zone.exits) {
      if (!roomStair(zone, exit)) continue;
      rendered.push(zone.id);
      const root = woodenStair(zone, exit, key => {
        expect(key).toBe('prop_platform_wood_top');
        return Texture.WHITE;
      });
      expect(root.zIndex).toBeLessThan(zone.zMin);
      const bounds = root.getLocalBounds();
      const y = exit.z! - (exit.alt ?? 0);
      expect(bounds.minX).toBeGreaterThan(0);
      expect(bounds.maxX).toBeLessThan(zone.width);
      const camera = roomView(zone);
      expect((bounds.minY-camera.top)*camera.zoom).toBeGreaterThan(190);
      expect(bounds.maxY).toBeLessThan(zone.zMax);
      expect(bounds.containsPoint(exit.x,y)).toBe(true);
      const beams = root.children.filter(c => c instanceof Container && c.children[0] instanceof Sprite);
      expect(beams.length).toBeGreaterThan(6);
      // The rear rail uprights meet the visible back edge of each existing deck.
      for (const deck of zone.platforms) {
        const edge = deck.zMin - deck.height;
        expect(beams.some(c => c.x >= deck.x && c.x <= deck.x + deck.width &&
          Math.abs(c.y + Math.sin(c.rotation) * c.children[0].width - edge) < 0.01)).toBe(true);
      }
      root.destroy({ children:true });
      expect(Texture.WHITE.destroyed).toBe(false);
    }
  }
  expect(rendered.sort()).toEqual(['fn_snow_start_room','fn_snow_start_room_loft','fn_village_house','fn_village_house_loft']);
});
