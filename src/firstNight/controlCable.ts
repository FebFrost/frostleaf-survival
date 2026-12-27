import { Assets, Container, Rectangle, Sprite, Texture } from 'pixi.js';
import type { NightState } from './contracts';

function fittings(atlas: Texture) {
  const cut = (x: number, y: number, w: number, h: number) =>
    new Texture({ source: atlas.source, frame: new Rectangle(x, y, w, h) });
  return {
    straight: cut(110, 157, 1550, 94),
    elbow: cut(100, 386, 390, 374),
    clamp: cut(836, 420, 146, 288),
    lamp: cut(1330, 394, 325, 332),
  };
}

let atlas: Promise<ReturnType<typeof fittings>> | undefined;

export function controlCable(floor: Container, path: number[], id: string) {
  const root = floor.addChild(new Container());
  const lights: Sprite[] = [];
  let powered = false;
  function update() {
    for (const lens of lights) lens.tint = powered ? 0x56ff99 : 0xff5035;
  }

  const url = new URL('./assets/firstNight/control_cable.png', document.baseURI).href;
  atlas ??= Assets.load<Texture>(url).then(fittings);
  void atlas.then(parts => {
    if (root.destroyed) return;
    const place = (texture: Texture, x: number, y: number, scale: number) => {
      const sprite = root.addChild(new Sprite(texture));
      sprite.anchor.set(.5);
      sprite.position.set(x, y);
      sprite.scale.set(scale);
      return sprite;
    };
    // Consecutive path points alternate horizontal and vertical wall runs.
    // Each elbow extends ~26 units; overlap its steel cuffs by 3 units.
    const end = path.length - 2;
    for (let i = 0; i < end; i += 2) {
      const x = path[i], y = path[i + 1];
      const dx = path[i + 2] - x, dy = path[i + 3] - y;
      const length = Math.hypot(dx, dy);
      if (!length) continue;
      const angle = Math.atan2(dy, dx);
      const a = i ? 23 : 0, b = length - (i + 2 === end ? 0 : 23);
      const along = (texture: Texture, d: number, scale: number) =>
        place(texture, x + dx * d / length, y + dy * d / length, scale);
      if (b <= a) continue;
      const run = along(parts.straight, (a + b) / 2, .09);
      run.width = b - a;
      run.rotation = angle;
      if (b - a > 100) {
        for (const t of [.17, .83]) lights.push(along(parts.lamp, a + (b - a) * t, .057));
        along(parts.clamp, (a + b) / 2, .085).rotation = angle;
      } else if (i && i + 2 < end) {
        lights.push(along(parts.lamp, (a + b) / 2, .057));
      } else if (b - a > 30) {
        along(parts.clamp, i ? a + 11 : b - 11, .08).rotation = angle;
      }
    }
    for (let i = 2; i < end; i += 2) {
      const bend = place(parts.elbow, path[i], path[i + 1], .083);
      // Anchor at the intersection of the two copper stripe centerlines.
      bend.anchor.set(330 / 390, 62 / 374);
      const x = path[i], y = path[i + 1];
      const horizontal = path[i - 2] === x ? path[i + 2] : path[i - 2];
      const vertical = path[i - 1] === y ? path[i + 3] : path[i - 1];
      bend.scale.x *= Math.sign(x - horizontal);
      bend.scale.y *= Math.sign(vertical - y);
    }
    update();
  }).catch(error => {
    atlas = undefined;
    console.warn('Control cable atlas unavailable', error);
  });
  return (s: NightState, _time: number, _dt: number) => {
    if (powered === !!s.flags[id]) return;
    powered = !!s.flags[id];
    update();
  };
}
