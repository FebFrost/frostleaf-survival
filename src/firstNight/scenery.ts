import { nightSprite } from './sceneArt';
import { drawIce } from './ice';
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { LightDef } from '../core/types';
import type { StillLifeEffects } from '../engine/stillLifeEffects';
import type { NightZone, NightObject, NightState, NightPit } from './contracts';

type Tick = (state: NightState, time: number, dt: number) => void;
type Art = (key: string) => Texture;
const ink = 0x101620, ice = 0xdaedf5, gold = 0xffbe50, green = 0x69ffb7, red = 0xff4931;
function art(root: Container, texture: Texture, x: number, y: number, w: number, h: number) {
  const sp = root.addChild(new Sprite(texture));
  sp.anchor.set(.5, 1);
  sp.position.set(x, y);
  sp.width = w;
  sp.height = h;
  return sp;
}
function pen(root: Container) { return root.addChild(new Graphics()); }
function foot(root: Container, w: number) {
  const g = pen(root);
  for (const r of [1, .82, .6]) g.ellipse(0, 0, w * r, Math.min(11, w * .26) * r).fill({ color: 0x040812, alpha: .32 });
}
function line(g: Graphics, pts: number[], color: number, width = 2) {
  g.poly(pts, false).stroke({ color, width });
}
function chevron(g: Graphics, x: number, y: number, color: number) {
  line(g, [x - 6, y - 10, x + 3, y, x - 6, y + 10], ink, 8);
  line(g, [x - 6, y - 10, x + 3, y, x - 6, y + 10], color, 4);
}

// The shaft interrupts both floor and front curb. Back lintel, exposed
// cross-sections and broken rebar extend into the shadow beneath the apron.
function shaft(root: Container, pit: NightPit, tex: Art) {
  const { x, width: w, zMin, zMax } = pit;
  const y = zMin - 6, bottom = zMax + 12;
  const g = pen(root);
  g.rect(x, y, w, bottom - y + 80).fill(0x03050b);
  art(root, tex('prop_platform_steel_face'), x + w / 2, y + 25, w, 25).tint = 0x8796a6;
  const edge = pen(root);
  for (let i = 0; i < 18; i++) edge.rect(x, y + 9 + i * 2, w, 2).fill({ color: 0x03050b, alpha: Math.min(1, i / 9) });
  for (const side of [1, -1]) {
    const a = side === 1 ? x : x + w;
    for (let j = y; j < bottom; j += 9) {
      const n = (j * 31) % 13;
      const width = 6 + n * .55;
      edge.rect(a - side * 5 - (side < 0 ? width : 0), j, width, 9).fill(0x273442);
      edge.rect(a - side * (3 + n * .4) - (side < 0 ? 4 : 0), j, 4, 9).fill(n % 2 ? 0x657582 : 0x435460);
      edge.rect(a - side * (8 + n * .4) - (side < 0 ? 5 : 0), j, 5, 3).fill(0x111a26);
      if (n < 3) line(edge, [a, j, a + side * 11, j + 5, a + side * 13, j + 13], 0x664034);
    }
    edge.poly([a - side * 38, bottom, a + side * 5, bottom - 3, a, bottom + 26, a - side * 8, bottom + 36, a - side * 14, bottom + 10, a - side * 38, bottom + 7]).fill(0x233042);
    for (const d of [22, 78, 139]) {
      line(edge, [a - side * 2, y + d, a - side * 13, y + d - 8, a - side * 25, y + d - 5, a - side * 35, y + d - 14], 0x18212c);
    }
  }
  edge.rect(x - 23, y + 2, 12, bottom - y - 4).fill(ink);
  for (let i = y + 5; i < bottom - 8; i += 16) edge.poly([x - 23, i + 5, x - 11, i, x - 11, i + 7, x - 23, i + 12]).fill(gold);
  for (let i = 0; i < 3; i++) chevron(edge, x - 68 + 14 * i, (zMin + zMax) / 2, gold);
}

function timber(root: Container, o: NightObject, tex: Art): Tick {
  const h = o.height ?? 110, w = o.width ?? 54;
  const wall = root.addChild(new Container());
  foot(wall, w * .8);
  for (const side of [-1, 1]) {
    const sp = art(wall, tex('prop_platform_wood_face'), side * w * .32, -h / 2, h, 13);
    sp.anchor.set(.5); sp.rotation = Math.PI / 2;
  }
  const broken: Sprite[] = [];
  for (let i = 0; i < 6; i++) {
    const plank = nightSprite(wall, 'broken_plank', w + 20 - (i % 3) * 3, h / 6 + 3);
    plank.y = -(i + .5) * h / 6;
    plank.anchor.set(.5);
    plank.rotation = [-.09, .04, -.2, .12, -.03, .09][i];
    plank.tint = i % 2 ? 0xffcb97 : 0xffe6bf;
    if (i === 2 || i === 3) broken.push(plank);
  }
  const slash = pen(wall);
  for (const d of [-1, 1]) {
    line(slash, [-17, -h / 2 - d * 12, 17, -h / 2 + d * 12], 0xd3ad71, 5);
  }
  const split = wall.addChild(new Container());
  const damaged = nightSprite(split, 'broken_plank', w + 17, 25);
  damaged.y = -h * .44;
  damaged.rotation = .32;
  const chips = pen(split);
  for (const d of [-1, 1]) {
    chips.poly([d * 24, -h * .42, d * 7, -h * .35, d * 18, -h * .36, d * 17, -h * .3]).fill(0xc98a54);
  }
  const debris = root.addChild(new Container());
  for (let i = 0; i < 9; i++) {
    const sp = art(debris, tex('prop_platform_wood_face'), (i * 29) % 77 - 38, 4 - i, 12 + i * 2, 6);
    sp.rotation = Math.sin(i * 11) * .37;
  }
  let previous: number | undefined, hit = 0;
  return (s, t, dt) => {
    const hpLost = s.damage[o.id] ?? 0;
    if (previous !== undefined && previous !== hpLost) hit = .2;
    previous = hpLost; hit = Math.max(0, hit - dt);
    wall.x = hit * 25 * Math.sin(t * 66);
    wall.visible = !s.flags[o.id];
    split.visible = hpLost > 0;
    slash.visible = !split.visible;
    for (const p of broken) p.visible = !split.visible;
    debris.visible = !wall.visible || split.visible;
    debris.scale.set(wall.visible ? .55 : 1);
  };
}

function target(root: Container, o: NightObject, floor: Container, zone: NightZone): Tick {
  const far = o.kind === 'target_far', r = o.radius ?? 22;
  const x = o.x - (far ? 350 : 125);
  const paint = pen(floor);
  for (let y = zone.zMin + 8; y < zone.zMax; y += 20) {
    paint.rect(x - 4, y, 8, 15).fill(ink).rect(x - 2, y + 1, 4, 13).fill(far ? gold : 0x62dfff);
  }
  for (let i = 0; i < (far ? 3 : 1); i++) chevron(paint, x + 14 + 13 * i, o.z, far ? gold : ice);
  foot(root, 32);
  const stand = pen(root);
  for (const d of [-1, 1]) {
    line(stand, [d * 21, 0, d * 6, -31, 0, -52], ink, 8);
    line(stand, [d * 21, -2, d * 6, -31, 0, -52], 0x76818c, 3);
  }
  const disc = pen(root);
  disc.y = -52;
  for (const [scale, c] of [[1.13, ink], [1, ice], [.81, 0xbd301e], [.63, ice], [.44, 0xca3222], [.23, ice], [.14, red]]) disc.circle(0, 0, r * scale).fill(c);
  const signal = pen(root);
  signal.rect(-13, -12, 26, 9).fill(ink);
  const lamp = pen(root);
  lamp.rect(-10, -10, 20, 5).fill(0xffffff);
  const sparks = pen(root);
  for (let i = 0; i < 10; i++) {
    const a = i * .628;
    line(sparks, [16 * Math.cos(a), 16 * Math.sin(a), (29 + i % 4 * 6) * Math.cos(a), (29 + i % 4 * 6) * Math.sin(a)], i % 2 ? gold : ice, 3);
  }
  sparks.y = -52;
  let down: boolean | undefined, age = 1;
  return (s, _t, dt) => {
    const done = !!s.flags[o.id], ready = o.requires?.every(id => s.flags[id]) ?? true;
    if (done && down === false) age = 0;
    age += dt;
    down = done;
    sparks.visible = age < .27;
    sparks.scale.set(.4 + age * 3);
    sparks.alpha = Math.max(0, 1 - age * 3.7);
    disc.scale.y = done ? Math.max(.14, 1 - age * 3) : 1;
    disc.tint = done ? 0x729894 : ready ? 0xffffff : 0x707c88;
    lamp.tint = done ? green : ready ? red : 0x57606a;
    paint.alpha = done ? .18 : ready ? 1 : .45;
  };
}

function supplies(root: Container, o: NightObject, tex: Art): Tick {
  const items = o.items ?? [];
  foot(root, items.length * 24 + 13);
  const pile = root.addChild(new Container()); pile.y = 10;
  items.forEach(({ id }, i) => {
    const x = (i - (items.length - 1) / 2) * 43;
    if (id === 'coat') {
      const g = pen(pile);
      g.poly([-12, -58, 12, -58, 24, -49, 31, -22, 20, -19, 16, -32, 19, -10, -19, -10, -16, -32, -20, -19, -31, -22, -24, -49]).fill(0xa34c23).stroke({ color: ink, width: 3 });
      for (const d of [-1, 1]) {
        g.rect(d * 9 - 5, -32, 10, 9).fill(0x743621);
        g.rect(d * 9 - 5, -32, 10, 2).fill(0xf6984c);
        g.rect(d * 10 - 6, -19, 12, 3).fill(0x75311f);
        g.rect(d * 10 - 6, -15, 12, 2).fill(0xf29547);
        line(g, [d * 15, -50, d * 12, -42, d * 17, -37], 0x81331a, 3);
        line(g, [d * 22, -48, d * 27, -28], gold, 3);
      }
      g.rect(-2, -49, 4, 39).fill(ink).rect(-14, -63, 28, 13).fill(ink);
      line(g, [-15, -60, -12, -52, 0, -46, 12, -52, 15, -60], ice, 7);
    } else if (id === 'food') {
      nightSprite(root, 'ration', 42, 32).x = x;
    } else if (['pistol', 'mp5', 'axe', 'crowbar'].includes(id)) {
      const size = id === 'pistol' ? 49 : 72;
      const weapon = nightSprite(pile, id, size, size);
      weapon.position.set(x, -5);
    } else {
      const t = tex('item_' + id), k = 44 / Math.max(t.width, t.height);
      art(pile, t, x, -6, t.width * k, t.height * k);
    }
  });
  const glint = pen(root);
  glint.rect(-1, -7, 2, 15).fill(ice).rect(-6, -1, 12, 2).fill(gold).rect(-2, -2, 4, 4).fill(0xffffff);
  const y = -Math.max(root.height, items.some(item => ['mp5', 'axe', 'crowbar'].includes(item.id)) ? 75 : 46) - 6;
  return (s, t) => {
    root.visible = !s.flags[o.id];
    glint.y = y + 3 * Math.sin(t * 3);
    glint.scale.set(.7 + .34 * Math.sin(t * 4 + o.x));
  };
}

function device(root: Container, o: NightObject, zone: NightZone): Tick {
  const power = o.kind === 'switch', home = o.kind === 'home';
  foot(root, 35);
  nightSprite(root, 'terminal', 64, 93);
  const symbol = pen(root);
  symbol.y = -65;
  if (power) {
    const slot = pen(root);
    slot.rect(-4, -79, 8, 28).fill(0x2d3e43);
    root.setChildIndex(symbol, root.children.length - 1);
    symbol.rect(-2, -10, 4, 19).fill(0xb4c4c6).rect(-14, -12, 28, 8).fill(0xffffff);
    symbol.rect(-12, -11, 24, 2).fill(0xfff5e8);
  } else if (home) {
    line(symbol, [-14, 1, 0, -11, 14, 1], 0xffffff, 3);
    symbol.rect(-9, -1, 18, 12).fill(0xffffff).rect(-3, 3, 6, 8).fill(ink);
  } else {
    symbol.rect(-11, -11, 22, 22).fill(0xffffff).rect(-6, -11, 13, 8).fill(ink).rect(-8, 1, 16, 8).fill(ink).rect(-5, 3, 10, 2).fill(ice);
  }
  const scan = pen(root);
  for (let y = -78; y < -50; y += 3) scan.rect(-20, y, 40, 1).fill({ color: ink, alpha: .28 });
  const led = pen(root);
  led.rect(-9, -90, 18, 3).fill(0xffffff);
  const active = pen(root);
  line(active, [-7, -24, -2, -19, 8, -30], green, 3);
  return (s, t) => {
    const on = home ? s.home?.zoneId === zone.id : !!s.flags[o.id];
    led.tint = symbol.tint = on ? green : power ? red : home ? gold : 0x65efff;
    led.alpha = on ? 1 : .75 + .25 * Math.sin(t * 5);
    if (power) symbol.scale.y = on ? -1 : 1;
    active.visible = on;
  };
}

function cabin(root: Container, ex: NightZone['exits'][number], home: boolean, theme?: string): Tick {
  foot(root, 164);
  const house = nightSprite(root, 'cabin', 315, 220);
  // Same footprint, cold unoccupied windows and a thematic gable sign.
  house.tint = home || ex.requires?.length ? 0xffffff : 0x9ab5d3;
  if (theme === 'siding') house.tint = 0xc6d6ed;
  const crest = pen(root);
  crest.y = -155;
  if (home) {
    line(crest, [-16, 2, 0, -11, 16, 2], 0xffffff, 4);
    crest.rect(-10, 0, 20, 11).fill(0xffffff).rect(-3, 3, 6, 9).fill(ink);
  } else if (theme === 'clinic') {
    crest.rect(-14, -4, 28, 9).fill(red).rect(-4, -13, 9, 27).fill(red);
  } else if (theme === 'relay') {
    for (const d of [-1, 1]) line(crest, [d * 9, -9, d * 15, -2, d * 9, 6], ice, 3);
    crest.circle(0, -2, 4).fill(ice);
  }
  const opening = pen(root);
  opening.position.set(-22, -15);
  opening.rect(0, -84, 44, 84).fill(0x0d0f15);
  for (let i = 0; i < 4; i++) opening.rect(3 + i * 3, -3 - i * 3, 38 - i * 6, 2).fill(0x704a38);
  const lamp = pen(root);
  lamp.rect(-7, -120, 14, 8).fill(0xffffff);
  let amount: number | undefined;
  return (s, _t, dt) => {
    const open = !!ex.requires?.length && ex.requires.every(id => s.flags[id]);
    amount = amount === undefined ? Number(open) : Math.max(0, Math.min(1, amount + (open ? 1 : -1) * dt * 3));
    opening.scale.x = amount;
    lamp.visible = !!ex.requires?.length;
    lamp.tint = open ? green : red;
    if (home) crest.tint = s.home?.zoneId === ex.targetZone ? green : gold;
  };
}

function gate(root: Container, ex: NightZone['exits'][number], tex: Art, light: LightDef): Tick {
  foot(root, 76);
  const frame = pen(root);
  frame.rect(-63, -173, 126, 174).fill(ink).rect(-49, -152, 98, 149).fill(0x030813);
  for (const d of [-1, 1]) {
    frame.rect(d * 55 - 4, -162, 8, 162).fill(0x55606e);
    for (let j = 0; j < 10; j++) frame.rect(d * 55 - 2, -152 + j * 15, 4, 6).fill(0xa1aaa8);
  }
  art(root, tex('prop_platform_steel_face'), 0, -150, 136, 20);
  const path = pen(root);
  for (let i = 0; i < 6; i++) {
    const w = 47 - i * 5;
    path.rect(-w, -4 - i * 4, 2 * w, 3).fill(0x627482 - i * 0x0a0908);
    for (const d of [-1, 1]) path.rect(d * (w - 3), -148 + i * 6, 3, 138 - i * 10).fill(0x263449 - i * 0x030507);
  }
  for (let i = 0; i < 3; i++) chevron(path, -18 + i * 14, -68, green);
  const door = art(root, tex('prop_doorway_door'), 50, 0, 100, 154);
  door.anchor.x = 1;
  const lamp = pen(root);
  lamp.rect(-24, -183, 48, 12).fill(ink).rect(-21, -181, 42, 7).fill(0xffffff);
  let progress: number | undefined;
  return (s, t, dt) => {
    const open = ex.requires?.every(id => s.flags[id]) ?? false;
    progress = progress === undefined ? Number(open) : Math.max(0, Math.min(1, progress + (open ? 1 : -1) * dt * 2.2));
    door.width = 100 - 92 * progress;
    door.tint = open ? 0x8ca0ae : 0xffffff;
    path.alpha = .88 + .12 * Math.sin(t * 4);
    light.color = lamp.tint = open ? green : red;
    light.intensity = .8 + .15 * Math.cos(t * 5);
  };
}

function post(root: Container, o: NightObject, zone: NightZone, tex: Art) {
  if (o.id === 'fn_refill') {
    foot(root, 34);
    art(root, tex('prop_scavenge_crate'), 0, 0, 66, 37);
    art(root, tex('item_ammo_45'), 0, -31, 36, 34);
    return;
  }
  if (zone.nodeType === 'start') root.position.set(o.x - 29, o.z - 46);
  foot(root, 18);
  const g = pen(root);
  g.rect(-4, -75, 8, 75).fill(ink).rect(-3, -74, 3, 72).fill(0x94705a);
  if (zone.pits?.length) {
    g.poly([-26, -41, 0, -88, 26, -41]).fill(gold).stroke({ color: ink, width: 4 });
    g.rect(-3, -71, 6, 14).fill(ink).rect(-3, -54, 6, 6).fill(ink);
  } else {
    const board = root.addChild(new Container());
    board.y = -72;
    if (zone.nodeType === 'start') board.rotation = -.33;
    art(board, tex('prop_platform_wood_face'), 0, 13, 68, 26);
    const mark = pen(board);
    mark.poly([-34, -13, -22, -16, -10, -14, 3, -17, 25, -16, 33, -11, -32, -10]).fill(ice);
    line(mark, [-17, 0, 15, 0], gold, 4);
    line(mark, [7, -8, 17, 0, 7, 8], gold, 4);
    for (const d of [-1, 1]) mark.circle(d * 27, 0, 1.7).fill(0x97a7ab);
  }
}

interface Layers {
  ground: Container; depth: Container; lights: LightDef[]; effects: StillLifeEffects;
  tex: Art; scale: (z: number) => number; order: (x: number, z: number, alt: number) => number;
  zoneById: (id: string) => NightZone | undefined;
}

// Roots belong to world layers. The renderer keeps all camera transforms,
// depth sorting, lighting and shared texture ownership.
export class NightScenery {
  private roots: Container[] = [];
  private ticks: Tick[] = [];
  handlesExit(ex: NightZone['exits'][number]) {
    return ex.kind === 'hatch' || (ex.kind === 'door' && (this.zone.zoneType === 'outdoor' || !!ex.requires?.length));
  }
  constructor(readonly zone: NightZone, l: Layers) {

    const floor = l.ground.addChild(new Container());
    this.roots.push(floor);
    const place = (x: number, z: number, alt = 0) => {
      const root = l.depth.addChild(new Container());
      this.roots.push(root);
      root.position.set(x, z - alt);
      root.zIndex = l.order(x, z, alt);
      root.scale.set(l.scale(z));
      return root;
    };
    const light = (x: number, y: number, radius: number, color: number, intensity: number) => {
      const source: LightDef = { x, y, radius, color, intensity };
      l.lights.push(source);
      return source;
    };
    for (const pit of zone.pits ?? []) {
      if (zone.tutorial) shaft(floor, pit, l.tex);
      else {
        drawIce(pen(floor), pit);
        light(pit.x + pit.width / 2, pit.zMin, 140, 0x95ccff, .29).nightOnly = true;
      }
    }
    for (const ex of zone.exits) {
      const z = ex.z ?? zone.zMin + 12;
      if (ex.kind === 'hatch' || ex.kind === 'edge') {
        light(ex.x, ex.kind === 'edge' ? zone.zMin - 48 : z, 72, gold, .47).nightOnly = true;
      }
      if (ex.kind === 'hatch') {
        const d = ex.label.startsWith('↓') ? 1 : -1;
        const a = pen(floor);
        a.position.set(ex.x, z);
        a.scale.y = d;
        for (const dx of [-20, 20]) {
          for (let j = 0; j < 3; j++) {
            const y = j * 10 - 14;
            a.ellipse(dx, y, 4, 6).fill({ color: ink, alpha: .45 });
            a.ellipse(dx, y - 2, 3, 4).fill({ color: ice, alpha: .45 });
          }
        }
        for (const y of [-9, 2]) {
          line(a, [-12, y, 0, y + 7, 12, y], ink, 7);
          line(a, [-12, y, 0, y + 7, 12, y], gold, 4);
        }
      }
      if (ex.kind !== 'door') continue;
      const root = place(ex.x, z, ex.alt);
      root.zIndex = zone.zMin - 1;
      const house = l.zoneById(ex.targetZone)?.nodeType === 'shelter';
      if (zone.zoneType === 'outdoor') {
        root.scale.set(l.scale(z) * 1.11);
        this.ticks.push(cabin(root, ex, house, zone.nodeType));
        if (house || ex.requires?.length) for (const d of [-1, 1])
          light(ex.x + d * 75 * root.scale.x, z - 79 * root.scale.y, 104, 0xff9235, .65);
      } else if (ex.requires?.length) {
        const lamp = light(ex.x, z - 175 * l.scale(z), 100, red, .85);
        this.ticks.push(gate(root, ex, l.tex, lamp));
      }
      const control = zone.objects.find(o => o.kind === 'switch' && ex.requires?.includes(o.id));
      if (control) {
        const wire = pen(floor);
        const path = [control.x, control.z - 83, control.x, zone.zMin - 135, ex.x - 90, zone.zMin - 135, ex.x - 90, z - 50, ex.x, z - 50];
        line(wire, path, ink, 7);
        const core = pen(floor);
        line(core, path, 0xffffff, 2);
        this.ticks.push(s => { core.tint = s.flags[control.id] ? green : 0xb54c38; });
      }
    }
    for (const o of zone.objects) {
      const root = place(o.x, o.z, o.alt);
      const y = root.y;
      switch (o.kind) {
        case 'target_near': case 'target_far':
          root.scale.set(1);
          this.ticks.push(target(root, o, floor, zone));
          break;
        case 'barrier':
          root.scale.set(1);
          this.ticks.push(timber(root, o, l.tex));
          break;
        case 'loot': {
          const source = light(o.x, y - 25, 86, 0xffda93, .5);
          this.ticks.push(s => { source.intensity = s.flags[o.id] ? 0 : .5; }, supplies(root, o, l.tex));
          break;
        }
        case 'sign':
          post(root, o, zone, l.tex);
          if (!zone.tutorial) light(root.x, root.y - 65, 84, gold, .46).nightOnly = true;
          break;
        case 'fire': {
          foot(root, 40);
          const fire = art(root, l.tex('prop_campfire'), 0, 1, 64, 110);
          l.effects.attach('campfire', fire);
          if (!l.lights.some(a => a.x === o.x && a.flicker)) light(o.x, y - 70, 240, 0xff8837, 1);
          break;
        }
        default: {
          const source = light(o.x, y - 74, 101, green, .6);
          this.ticks.push(device(root, o, zone), s => {
            source.color = (o.kind === 'home' ? s.home?.zoneId === zone.id : s.flags[o.id]) ? green : o.kind === 'switch' ? red : o.kind === 'home' ? gold : 0x58efff;
          });
        }
      }
    }
  }
  update(state: NightState, t: number, dt: number) {
    for (const tick of this.ticks) tick(state, t, dt);
  }
  destroy() {
    for (const root of this.roots) root.destroy({ children: true });
  }
}
