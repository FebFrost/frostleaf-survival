import { Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import type { ZoneDef } from '../core/types';

// Source pixels in the three 1280 x 720 paintings. The last few pixels of
// the sill tuck under the floor. Only the scenery layer draws usable gates.
const walls = {
  fn_tutorial: { sill: 553, scale: .69, ceiling: 50 },
  fn_range: { sill: 588, scale: .66, ceiling: 100 },
  fn_control: { sill: 582, scale: .55, ceiling: 57 },
};

export function tutorialWall(zone: ZoneDef, source: Texture, detail?: Texture, full?: Texture) {
  const spec = walls[zone.id as keyof typeof walls];
  if (!spec || source.width !== 1280 || source.height !== 720) return;
  const { sill, scale, ceiling } = spec;
  const root = new Container();
  const top = zone.zMin - 3 - (full ? full.height * zone.width / full.width : sill * scale);
  let x = 0;
  function bay(start: number, end: number, desk = false) {
    const width = Math.min(Math.abs(end - start), Math.ceil((zone.width - x) / scale));
    const flip = start > end;
    const left = flip ? start - width : start;
    const panel = (y: number, height: number, up: boolean) => {
      const texture = desk && detail?.width === 1280 ? detail : source;
      const frame = new Rectangle(left, desk ? 15 : 0, width, height);
      const piece = root.addChild(new Sprite(new Texture({ source: texture.source, frame })));
      if (desk) piece.tint = 0x899bb0;
      piece.position.set(flip ? x + width * scale : x, y);
      piece.scale.set(flip ? -scale : scale, up ? -scale : scale);
    };
    panel(top, sill + 3, false);
    // Continue the roof into the wide camera's headroom, never the windows.
    const step = ceiling * scale;
    for (let y = top; y > 0; y -= step * 2) {
      panel(y, ceiling, true);
      if (y > step) panel(y - step * 2, ceiling, false);
    }
    x += width * scale;
  }
  if (full) {
    // Own the frame but not the shared asset, which survives a zone change.
    const wall = root.addChild(new Sprite(new Texture({ source: full.source })));
    wall.y = top;
    wall.scale.set(zone.width / full.width);
    if (top > 0) {
      const roof = new Texture({ source: full.source, frame: new Rectangle(0, 0, full.width, 48) });
      const step = roof.height * wall.scale.y;
      for (let y = top; y > 0; y -= step) {
        const strip = root.addChild(new Sprite(roof));
        strip.position.y = y;
        strip.scale.set(wall.scale.x, -wall.scale.y);
      }
    }
  } else if (zone.id === 'fn_tutorial') {
    // One double door, a utility recess, then the existing dispatch desk.
    // Keep the static red lamp out of the animated exit at x1532.
    bay(91, 1168);
    bay(1168, 936);
    bay(621, 703);
    bay(79, 653, true);
    bay(565, 703);
    bay(936, 1168);
    bay(1168, 1060);
  } else if (zone.id === 'fn_control') {
    // Exclude the painted exit while loading or offline.
    for (let reverse = false; x < zone.width; reverse = !reverse)
      reverse ? bay(1120, 544) : bay(544, 1120);
  } else {
    // Seam between each steel upright and the next rack. The original
    // half-windows at x=0 and x=1280 have different props in front of them.
    bay(254, 1150);
    while (x < zone.width) bay(191, 1150);
  }
  // Continue the shallow control room floor below the walkable edge.
  if (zone.id === 'fn_control' && detail?.width === 1280 && detail.height === 720) {
    const frame = new Rectangle(0, 611, 1280, 109);
    const fascia = root.addChild(new Sprite(new Texture({ source: detail.source, frame })));
    fascia.y = zone.zMax + 12;
    fascia.scale.set(zone.width / frame.width);
  }
  if (top <= 0) return root;
  const shade = root.addChild(new Graphics());
  const step = (top + 22) / 48;
  for (let i = 0; i < 48; i++) {
    shade.rect(0, i * step, zone.width, step).fill({ color: 0x080c13, alpha: .94 * (1 - (i / 48) ** 3) });
  }
  return root;
}
