import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { NightZone } from './contracts';
import { roomKey } from './roomView';

type Exit = NightZone['exits'][number];
const edge = 0x210f0c, warm = 0xe19753, brass = 0xffc365;

export function roomStair(zone: NightZone, ex: Exit) {
  return (ex.kind === 'stairs_up' || ex.kind === 'stairs_down') && !!roomKey(zone);
}

// One world unit per drawing unit. Platform tops and the wall/floor seam
// already include perspective, so applying the prop depth scale would skew the joints.
export function woodenStair(zone: NightZone, ex: Exit, tex: (key: string) => Texture) {
  const root = new Container({ label: ex.id });
  root.zIndex = zone.zMin - 1;
  const wood = tex('prop_platform_wood_top');
  const pen = (parent = root) => parent.addChild(new Graphics());
  const mark = (g: Graphics, path: number[], color: number, width = 1) =>
    g.poly(path, false).stroke({ color, width, cap: 'square' });
  // Grain runs along the length of a rail, including sloped and splintered ends.
  function beam(x: number, y: number, endX: number, endY: number, h: number, shade = 0xffc091) {
    const length = Math.hypot(endX - x, endY - y);
    const board = root.addChild(new Container());
    board.position.set(x,y);
    board.rotation = Math.atan2(endY-y,endX-x);
    const skin = board.addChild(new Sprite(wood));
    skin.anchor.y = .5;
    skin.width = length;
    skin.height = h;
    skin.tint = shade;
    const g = pen(board);
    // Deterministic knots and worn grain break up the repeated plank texture.
    if (length > 32 && h >= 7) {
      const t = Math.abs(Math.round(x + y*3)) % 19;
      const knot = length * (.24 + t/36);
      g.ellipse(knot,0,4,1.5).fill({color:0x2e1009,alpha:.84});
      g.rect(knot-3,1,5,1).fill({color:warm,alpha:.53});
      for (let i=0;i<5;i++) {
        const a = 5 + (t*7+i*23) % (length-15);
        g.rect(a,(i-2)*h/7,Math.min(7+(i*13+t)%24,length-a-3),.8)
          .fill({color:i%2 ? 0x240e0a : 0xff9950,alpha:.38});
      }
    }
    g.rect(0, -h/2, length, h).stroke({ color:edge, width:1.6 });
    g.rect(1, -h/2+1, length-2, 1.4).fill({ color:warm, alpha:.72 });
    g.rect(1, h/2-2, length-2, 2).fill({ color:edge, alpha:.6 });
    for (const i of [4,length-4]) {
      g.circle(i,0,1.65).fill(edge).circle(i,-.55,.86).fill(brass);
    }
    return g;
  }
  function newel(x: number, y: number, h = 37) {
    beam(x,y-h,x,y,10);
    const top = y-h, g = pen();
    for (const dy of [0, h-9]) {
      g.rect(x-6,top+dy,12,7).fill(0x40221c).stroke({color:edge,width:1});
      g.rect(x-6,top+dy,12,1.7).fill(0xb1743d);
      g.circle(x,top+dy+3,1.3).fill(brass);
    }
    g.poly([x-7,top,x-4,top-5,x+4,top-5,x+7,top]).fill(0xa35629).stroke({color:edge,width:1.5});
    g.rect(x-4,top-5,8,1.6).fill(brass);
  }
  function waymark(x: number, y: number, dir: number) {
    const g = pen();
    g.poly([x-15,y-13,x+15,y-13,x+15,y+11,x,y+16,x-15,y+11])
      .fill(0x281912).stroke({color:0xad692e,width:2});
    for (const d of [-4,3]) mark(g,[x-8,y+d-3*dir,x,y+d+3*dir,x+8,y+d-3*dir],brass,2.6);
  }
  // The landing is open to the dark roof space. Receding treads distinguish
  // it from the closed wooden exterior door on the same back wall.
  function landing(x: number, y: number) {
    const g = pen();
    g.rect(x-52,y-61,104,61).fill({color:0x0e0806,alpha:.72});
    g.rect(x-43,y-52,86,52).fill(0x100c10);
    for (let i=0;i<5;i++) {
      const w = 37-i*4, top = y-11-i*7;
      const step = beam(x-w,top+3,x+w,top+3,7,0x995839);
      step.parent!.alpha = 1-i*.16;
    }
    for (const d of [-1,1]) {
      const px = x+44*d;
      beam(px,y-52,px,y,12);
      beam(px,y-31,x+d*24,y-51,7);
    }
    beam(x-55,y-53,x+55,y-53,13);
    beam(x-51,y-3,x+51,y-3,7);
  }

  const x = ex.x, z = ex.z ?? zone.floorY;
  if (ex.kind === 'stairs_down') {
    const back = zone.zMin + 2, front = z + (z-back);
    const g = pen();
    g.ellipse(x,z,86,front-z+10).fill({color:0x10080a,alpha:.52});
    g.rect(x-57,back,114,front-back).fill(0x0c080b);
    for (let i=0;i<5;i++) {
      const w = 49-i*4, y = front-8-i*7;
      g.rect(x-w,y,w*2,6).fill(0x432518);
      g.rect(x-w,y,w*2,2).fill({color:0xffb266,alpha:1-i*.19});
    }
    beam(x-62,back,x+62,back,9);
    beam(x-62,front,x+62,front,7);
    for (const dx of [-59,59]) {
      beam(x+dx,back,x+dx,front,10);
      newel(x+dx,back,55);
      newel(x+dx,front,36);
      beam(x+dx,back-49,x+dx,front-30,7);
    }
    beam(x-59,back-49,x+59,back-49,8);
    beam(x-59,back-26,x+59,back-26,5);
    waymark(x,back-48,1);
    return root;
  }

  const decks = zone.platforms.filter(p => p.style === 'wood' && p.height <= (ex.alt ?? 0))
    .sort((a,b) => a.height-b.height);
  if (!decks.length) {
    const top = zone.zMin - 148, run = z-top;
    const cx = Math.min(zone.width-67, x+45);
    pen().poly([x-74,z+4,cx-56,top,cx+59,top,x+79,z+4]).fill({color:0x10090b,alpha:.8});
    pen().ellipse(x,z,85,8).fill({color:0x10090b,alpha:.55});
    landing(cx,top);
    const steps = 12;
    for (let i=0;i<steps;i++) {
      const t = i/steps, mid = cx+(x-cx)*t, half = 44+19*t;
      const y = top+run*t, h = run/steps;
      beam(mid-half,y+h/2,mid+half,y+h/2,h,i%2 ? 0xeeac82 : 0xffcc9c);
      const g = pen();
      g.rect(mid-half-1,y,half*2+2,4).fill(0xaa6638);
      g.rect(mid-half-1,y,half*2+2,1.3).fill(0xffba71);
    }
    for (const d of [-1,1]) {
      const a = cx+d*45, b = x+d*64;
      beam(a,top,b,z,10);
      for (let j=0;j<6;j++) {
        const t = j/6, px = a+(b-a)*t, y = top+run*t;
        beam(px,y-31,px,y,5,0xce8f65);
      }
      beam(a,top-32,b,z-32,10);
      newel(b,z,41);
    }
    waymark(x-64,z-24,-1);
    return root;
  }

  // The engine already draws the two solid wood decks. Join the broken
  // stringers to their rear corners, leaving the actual jump gaps open.
  function snapped(ax: number, ay: number, bx: number, by: number, width: number) {
    const g = beam(ax,ay,bx,by,width), length = Math.hypot(bx-ax,by-ay);
    const r = width/2;
    g.poly([length-2,-r,length+7,-r,length+1,-1,length+10,1,length-1,r])
      .fill(0xb57542).stroke({color:edge,width:1});
    mark(g,[length-3,-r+1,length+4,-r+1],brass);
  }
  let prevX = decks[0].x-32;
  let prevY = z;
  for (const deck of decks) {
    const left = deck.x, right = left+deck.width, y = deck.zMin-deck.height;
    const dx = left-prevX, dy = y-prevY;
    const stub = Math.min(18,dx*.27);
    snapped(prevX,prevY,prevX+stub,prevY+dy*.25,12);
    snapped(left+6,y+4,left-stub,y-dy*.24,13);
    snapped(prevX,prevY-31,prevX+stub,prevY-31+dy*.19,7);
    snapped(left+6,y-31,left-stub,y-31-dy*.27,7);
    if (deck === decks[0]) {
      pen().ellipse(prevX,prevY,17,4).fill({color:edge,alpha:.72});
      beam(prevX-9,prevY-5,prevX+12,prevY-5,8);
      newel(prevX,prevY);
    }
    newel(left+6,y);
    newel(right-6,y);
    if (deck === decks.at(-1)) {
      landing(x,y);
      waymark(left+6,y-23,-1);
    } else {
      beam(left+5,y-31,right-5,y-31,8);
      beam(left+5,y-15,right-5,y-15,5);
    }
    prevX = right-6;
    prevY = y;
  }
  return root;
}
