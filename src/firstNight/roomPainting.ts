import { Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import type { ZoneDef } from '../core/types';
import { roomView, type RoomArt } from './roomView';

// Native source pixels, half-open intervals. Inset each pane by another
// two pixels to protect the inner bevel from linear filtering.
type Glass = { windows: number[][][]; rows: number[][] };
export const landmarks: Record<RoomArt, { sill: number; glass?: Glass }> = {
  cabin_room_v2: { sill: 699, glass: {
    windows: [
      [[390,432],[440,482],[490,532],[540,582]],
      [[1093,1135],[1143,1185],[1192,1234],[1242,1285]],
    ],
    rows: [[363,414],[422,478],[486,539]],
  } },
  clinic_room_v2: { sill: 646, glass: {
    windows: [
      [[411,460],[469,516],[526,574],[583,632]],
      [[1032,1081],[1089,1137],[1147,1194],[1204,1252]],
    ],
    rows: [[324,378],[386,441],[449,505]],
  } },
  loft_room_v2: { sill: 653 },
};

export class RoomPainting extends Container {
  private snow = new Graphics();
  private glass?: Glass;

  constructor(zone: ZoneDef, key: RoomArt, texture: Texture) {
    super();
    const { height, top, wall } = roomView(zone);
    const { sill: cut, glass } = landmarks[key];
    this.position.y = top;
    // Keep both halves of the illustration, registering the door threshold
    // to the walkable plane even when paintings have different floor depths.
    const strip = (y: number, h: number, start: number, end: number) => {
      const sprite = this.addChild(new Sprite(new Texture({
        source: texture.source, frame: new Rectangle(0, start, texture.width, end - start),
      })));
      sprite.y = y;
      sprite.width = zone.width;
      sprite.height = h;
    };
    strip(0, wall, 0, cut);
    strip(wall, height - wall, cut, texture.height);
    if (!glass) return;
    this.glass = glass;
    const panes = this.addChild(new Container());
    panes.scale.set(zone.width / texture.width, wall / cut);
    const mask = panes.addChild(new Graphics());
    for (const columns of glass.windows) for (const [x, right] of columns) {
      for (const [y, bottom] of glass.rows) mask.rect(x + 2, y + 2, right - x - 4, bottom - y - 4);
    }
    mask.fill(0xffffff);
    panes.addChild(this.snow).mask = mask;
  }

  drift(seconds: number) {
    const glass = this.glass;
    if (!glass) return;
    const g = this.snow.clear();
    const top = glass.rows[0][0];
    const height = glass.rows[glass.rows.length - 1][1] - top;
    for (const columns of glass.windows) {
      const x = columns[0][0];
      const width = columns[columns.length - 1][1] - x;
      for (let j = 0; j < 28; j++) {
        const k = j + x;
        const u = (k * 71.3 + seconds * (9 + k % 11) + Math.sin(k + seconds) * 6) % (width + 6);
        const v = (k * 49.7 + seconds * (30 + k % 31)) % (height + 6);
        g.circle(x + u - 3, top + v - 3, 1.2 + .45 * (j % 4))
          .fill({ color: 0xf7fcff, alpha: .38 + .12 * (j % 5) });
      }
      const glint = x + width * .62 + Math.sin(seconds * .43 + x) * 11;
      g.poly([glint, top, glint + 22, top, glint - 50, top + height, glint - 72, top + height])
        .fill({ color: 0xe1f7ff, alpha: .065 + .025 * Math.sin(seconds * .7) });
    }
  }
}
