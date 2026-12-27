import { Container, Graphics } from 'pixi.js';
import { nightSprite } from './sceneArt';

export function edgeSign(root: Container, direction: -1 | 1) {
  root.addChild(new Graphics()).ellipse(0, -1, 17, 3).fill({ color: 0x0a1019, alpha: .36 });
  // Mirror around the post, independently of nightSprite's asynchronous sizing.
  const facing = root.addChild(new Container());
  facing.scale.x = direction;
  const sign = nightSprite(facing, 'edge_sign', 90, 90);
  sign.anchor.set(569 / 1254, 1242 / 1254);
}
