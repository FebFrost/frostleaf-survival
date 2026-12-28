import type { Graphics, Sprite, Texture } from 'pixi.js';
import type { OutfitSkin } from '../core/types';
import type { GameWorld } from '../core/world';
import { grenadePreview } from '../firstNight/grenade';

// Near-hand grips measured in the 256px pose sheets. Keep the original stride.
export type Grip = readonly [number, number];
export const grenadeGrips: Record<OutfitSkin, Record<"idle"|"walk"|"run"|"jump"|"ready", Grip[]>> = {
  base: {
    idle: [[124,179],[124,178],[124,178],[124,179]],
    walk: [[100,179],[110,179],[129,178],[148,167],[154,166],[147,170],[122,179],[103,179]],
    run: [[83,162],[95,176],[140,171],[159,140],[157,137],[154,155],[111,181],[88,165]],
    jump: [[108,182],[158,138],[149,149],[93,165]],
    ready: [[166,134]],
  },
  coat: {
    idle: [[123,177],[123,176],[123,176],[123,177]],
    walk: [[104,171],[111,169],[128,170],[144,163],[152,165],[146,165],[122,174],[106,172]],
    run: [[90,155],[98,167],[137,165],[159,138],[157,135],[151,153],[110,175],[92,157]],
    jump: [[111,177],[155,133],[151,145],[91,160]],
    ready: [[166,134]],
  },
};

export function holdGrenade(hand: Sprite, texture: Texture, body: Sprite, grip: Grip) {
  hand.texture = texture;
  // The existing 64px item art has a ring at the top and its body below the grip.
  hand.anchor.set(.5, 23/64);
  hand.position.set((grip[0]-124)*body.scale.x, body.y + (grip[1]-242)*body.scale.y);
  hand.scale.set(40*body.scale.x/texture.width, 40*body.scale.y/texture.width);
  hand.alpha = body.alpha;
  hand.tint = body.tint;
  hand.visible = true;
}

export function drawThrowGuide(g: Graphics, world: GameWorld, hand: Sprite, body: Sprite) {
  const points = grenadePreview(world);
  const stride = Math.max(1, Math.ceil((points.length-1)/10));
  const p = world.player, zoom = world.cameraZoom;
  const distance = Math.max(0, Math.hypot(p.aimOffsetX, p.aimOffsetY) - 34);
  const gap = Math.max(5, zoom * distance * Math.tan(p.crosshairSpread));
  const clearance = 2.3 + 1 / zoom;
  const scale = body.scale.y;
  // Only the stationary throw_1 grip exposes the far hand here. Its centre
  // in the 256px sheet is (164,175) in base and (166,164) in coat.
  const ready = hand.visible && p.locomotion === 'IDLE' &&
    hand.x === 42*body.scale.x && hand.y === body.y-108*scale;
  const coat = ready && world.getActiveSkin() === 'coat';
  let last = points[0];
  for (let i = stride; i < points.length; i += stride) {
    const pt = points[i], y = pt.z - pt.alt;
    if (Math.hypot(pt.x-last.x, y-(last.z-last.alt)) < 7) continue;
    const dx = pt.x-p.x, dy = y-p.z;
    // Keep clear of the head, torso and legs in the current airborne/depth pose.
    const height = body.y-dy;
    const halfWidth = height > 130*scale ? 58 : height > 66*scale ? 44 : 34;
    if (height >= -clearance && height <= 238*scale+clearance &&
        Math.abs(dx) < halfWidth*scale+clearance) continue;
    // The 64px icon's opaque bounds are [17,46) x [6,58), grip at (32,23).
    if (hand.visible && Math.abs(dx-hand.x) < 16*Math.abs(hand.scale.x)+clearance &&
        Math.abs(dy-hand.y-9*hand.scale.y) < 26*hand.scale.y+clearance) continue;
    const sx = Math.abs(pt.x-p.x-p.aimOffsetX)*zoom;
    const sy = Math.abs(y-p.y+52-p.aimOffsetY)*zoom;
    if (Math.hypot(sx,sy) <= gap+clearance*zoom ||
        (Math.min(sx,sy) <= clearance*zoom && Math.max(sx,sy) <= gap+9+clearance*zoom)) continue;
    // Preserve the original spacing of the remaining close-drop samples.
    last = pt;
    if (ready && Math.hypot(dx-(coat ? 42 : 40)*body.scale.x,
        height-(coat ? 78 : 67)*scale) < 8*scale+clearance) continue;
    // Keep a thin rim against snow even at the faint end of the arc.
    const progress = i / points.length;
    g.circle(pt.x, y, 2.3).fill({ color: 0x18202c, alpha: .64 - .12*progress });
    g.circle(pt.x, y, 1.6).fill({ color: 0xffe4a8, alpha: .82 - .18*progress });
  }
}
