import { Graphics, GraphicsContext, type Sprite } from 'pixi.js';

// Coordinates are in the original PNGs, including their transparent gutters.
function fire(g: GraphicsContext, frame: number) {
  const phase = frame * Math.PI / 3;
  const sway = Math.sin(phase);
  const tip = 27 + 8 * Math.cos(phase * 2);
  g.poly([54, 84, 60, 66, 67, 69, 68 + 8 * sway, 52, 67 + 12 * sway, tip,
    80 + 7 * sway, 51, 80, 67, 91, 56, 89, 77, 96, 82, 76, 80, 68, 86])
    .fill({ color: 0xff9b35, alpha: 0.44 });
  g.poly([61, 85, 72 + 5 * sway, 55 + 7 * Math.cos(phase), 76, 73,
    83 - 3 * sway, 67, 82, 80, 73, 80])
    .fill({ color: 0xffef94, alpha: 0.78 });
  for (let i = 0; i < 3; i++) {
    const age = (frame + i * 2) % 6;
    const x = 48 + i * 23 + 6 * Math.sin(i + age);
    g.rect(x, 56 - age * 10, 3, 5).fill({ color: 0xffbc4b, alpha: 1 - age / 6 });
  }
}

function beacon(g: GraphicsContext, frame: number) {
  // Sample at each step's midpoint to match the ground light's sin(6t).
  const pulse = (1 + Math.sin((frame + 0.5) * Math.PI / 3)) / 2;
  for (const radius of [22, 17, 12, 8]) {
    g.circle(61, 39, radius).fill({ color: 0x41ff85, alpha: 0.12 * pulse });
  }
  g.roundRect(57, 34, 8, 9, 3).fill({ color: 0xcaffcc, alpha: 0.85 * pulse });
}

function terminal(g: GraphicsContext, frame: number) {
  // Follow the slanted edges of the CRT glass, staying inside the bezel.
  const x = 29 - frame * 0.5;
  const y = 35 + frame * 3.8;
  g.rect(x, y, 29, 3).fill({ color: 0x55fce9, alpha: 0.22 });
  g.rect(x, y, 29, 1.5).fill({ color: 0xc3fff9, alpha: 0.68 });
}

const effects = {
  campfire: { fps: 12, draw: fire },
  supply_beacon: { fps: 18 / Math.PI, draw: beacon },
  lore_note: { fps: 6, draw: terminal },
};
type Kind = keyof typeof effects;

export class StillLifeEffects {
  private readonly frames = new Map<Kind, GraphicsContext[]>();
  private readonly active: { sprite: Sprite; layer: Graphics; frames: GraphicsContext[]; fps: number }[] = [];

  attach(kind: Kind, sprite: Sprite) {
    // The renderer substitutes a 1px white texture for missing assets.
    if (!sprite.parent || sprite.texture.width <= 1) return;
    const { draw, fps } = effects[kind];
    let frames = this.frames.get(kind);
    if (!frames) {
      frames = Array.from({ length: 6 }, (_, i) => {
        const context = new GraphicsContext();
        draw(context, i);
        return context;
      });
      this.frames.set(kind, frames);
    }
    const layer = new Graphics({ context: frames[0] });
    layer.pivot.set(sprite.anchor.x * sprite.texture.width, sprite.anchor.y * sprite.texture.height);
    sprite.parent.addChild(layer);
    this.active.push({ sprite, layer, frames, fps });
  }

  update(seconds: number) {
    for (const { sprite, layer, frames, fps } of this.active) {
      if (!sprite.parent?.visible) continue;
      layer.position.copyFrom(sprite.position);
      layer.scale.copyFrom(sprite.scale);
      layer.context = frames[Math.floor(seconds * fps) % frames.length];
    }
  }

  clear() {
    // Keep shared frames for future zones, release their listeners and detach
    // overlays from the persistent beacon container.
    for (const { layer } of this.active) layer.destroy();
    this.active.length = 0;
  }
}
