import { Assets, type Graphics, type Text, type Texture } from 'pixi.js';
import { getActiveFieldSkin, type FieldSkin } from '../ui/field/theme';

// One shared request per material. The active plate notices the texture on
// its next draw, so a late result can never paint over a different skin.
const surfaces = new Map<FieldSkin, Texture | null>();
function material(skin: FieldSkin) {
  if (skin !== 'A' && skin !== 'C') return null;
  if (!surfaces.has(skin) && typeof document !== 'undefined') {
    const name = skin === 'A' ? 'paper' : 'radio';
    surfaces.set(skin, null);
    const url = new URL('./ui-skins/' + name + '.png', document.baseURI).href;
    void Assets.load<Texture>(url).then(tex => surfaces.set(skin, tex))
      .catch(error => console.warn('Field plate texture unavailable', name, error));
  }
  return surfaces.get(skin) ?? null;
}

// Title, key binding, death reason. Keep the existing Text objects and metrics.
const inks = {
  base: [0xf8fbff, 0xff5a66, 0xfff3f1],
  A: [0x2c241c, 0x793722, 0x812b1b],
  C: [0xffedb7, 0xffcb74, 0xffab80],
  E: [0x102c36, 0x185862, 0x913825],
};

function paint(g: Graphics, skin: FieldSkin, w: number, cause: boolean, texture: Texture | null) {
  const x = -w / 2, r = w / 2, y = cause ? -19 : -42, b = cause ? 19 : 0;
  const h = b - y, mid = (b + y) / 2;
  g.clear();
  if (skin === 'base') {
    if (cause) {
      g.rect(x, y, w, h).fill(0x10131a)
        .rect(x, y, 4, h).fill(0xe6323e)
        .rect(x, b - 1, w, 1).fill(0xa64b56)
        .poly([-6, 19, 6, 19, 0, 25]).fill(0xe6323e);
    } else {
      g.rect(x, y, w, h).fill({ color: 0x0a0c10, alpha: .86 })
        .rect(x, y, 3, h).fill({ color: 0xe6323e, alpha: .96 })
        .rect(x, b - 1, w, 1).fill({ color: 0xffffff, alpha: .25 });
    }
    return;
  }

  if (skin === 'A') {
    // Punched ticket, clipped corners, a torn stub and a diagonal fold.
    const edge = [x, y+8, x+8, y, r-11, y+1, r-7, y, r, y+1, r-1, mid-3,
      r-4, mid, r, mid+3, r-1, b-1, x+7, b, x, b-8];
    g.poly(edge).fill(texture ? { texture, textureSpace: 'local' } : 0xead7ac)
      .stroke({ color: 0x523f2b, width: 1.5 });
    g.poly([x+w*.39, y+1, x+w*.43, y+1, x+w*.33, b-1]).fill({ color: 0x604125, alpha: .14 });
    g.moveTo(x+w*.43, y+1).lineTo(x+w*.33, b-1).stroke({ color: 0xfff7cd, alpha: .65, width: 1 });
    g.circle(x+6, mid, 3.5).fill(0x926439).circle(x+6, mid, 2).fill(0x30251d);
    for (let t = y+4; t < b-3; t += 5) g.rect(r-8, t, 1, 3).fill(0x82604a);
    g.poly([r-10, b-1, r-1, b-10, r-1, b-1]).fill(0xb58753);
  } else if (skin === 'C') {
    const rim = [x, y+4, x+4, y, r-4, y, r, y+4, r, b-4, r-4, b, x+4, b, x, b-4];
    g.poly(rim).fill(texture ? { texture, textureSpace: 'local' } : 0x393f2c)
      .stroke({ color: 0x131910, width: 2 });
    g.rect(x+4, y+1, w-8, 1).fill(0x95947a).rect(x+4, b-3, w-8, 2).fill(0x1b2116);
    for (let i = 0; i < 7; i++) {
      g.rect(x+4, mid-13+i*4, i % 3 ? 3 : 6, 2).fill(i < 2 ? 0x9a9374 : 0xffc465);
    }
    g.roundRect(r-9, y+6, 6, h-12, 2).fill(0x141a10);
    g.rect(r-8, mid-5, 4, 10).fill(cause ? 0xff9565 : 0xc5da85);
    for (const [dx, dy] of [[7,3],[10,4],[13,3],[w-13,h-5],[w-17,h-4]]) {
      g.rect(x+dx, y+dy, 1.5, 1).fill({ color: 0xf9e5bd, alpha: .7 });
    }
  } else {
    g.roundRect(x, y, w, h, 10).fill(0xe6f1ef).stroke({ color: 0x315563, width: 1.5 });
    for (let i = 0; i < 5; i++) {
      const a = x+10+i*w*.09;
      g.moveTo(a, y+1).bezierCurveTo(a-6, mid, a+w*.39, mid-13, a+w*.28, b-1)
        .stroke({ color: 0x397374, width: .9, alpha: .22 });
    }
    const accent = cause ? 0x913825 : 0x185862;
    g.circle(x+6, mid, 3).stroke({ color: accent, width: 1.5 })
      .moveTo(x+6, mid-6).lineTo(x+6, mid+6).stroke({ color: accent, width: 1 });
    for (let i = -1; i <= 1; i++) g.rect(r-7, mid+i*4, i ? 3 : 6, 1.5).fill(accent);
    g.rect(r-22, y+2, 12, 2).fill(accent);
  }
  if (cause) g.poly([-6, 19, 6, 19, 0, 25]).fill(inks[skin][2]);
}

export class FieldPlate {
  private skin: FieldSkin = 'base';
  private width = -1;
  private texture: Texture | null = null;

  constructor(private readonly bg: Graphics) {}

  draw(width: number, title: Text, sub?: Text) {
    const skin = getActiveFieldSkin(sub ? 'prompt' : 'danger');
    const texture = material(skin);
    if (skin === this.skin && width === this.width && texture === this.texture) return;
    if (skin !== this.skin) {
      title.style.fill = inks[skin][sub ? 0 : 2];
      if (sub) sub.style.fill = inks[skin][1];
    }
    paint(this.bg, skin, width, !sub, texture);
    this.skin = skin;
    this.width = width;
    this.texture = texture;
  }
}
