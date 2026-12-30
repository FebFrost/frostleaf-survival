import { target } from './rangeTarget';
import { tutorialFinished } from './tutorialProgress';
import { makeMarker, type MarkerChoice } from './markerMotion';
import { controlCable } from './controlCable';
import { trailSign } from './trailSign';
import { edgeSign } from './edgeSign';
import { closedEdges } from './closedEdges';
import { hearthArt } from './hearthArt';
import { timber } from './hallBarrier';
import { timberArt } from './timberArt';
import { roomStair, woodenStair } from './woodenStair';
import { breaker, shutter, worksDoor, workshopEntry } from './worksScenery';
import { SceneDepth, type DepthLayers } from '../engine/foregroundCover';
import { propFootZ } from '../engine/propLayout';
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

function supplies(root: Container, o: NightObject, tex: Art, source: LightDef, choice?: MarkerChoice, sparkle = true): Tick {
  const items = o.items ?? [];
  foot(root, items.length * 24 + 13);
  const pile = root.addChild(new Container()); pile.y = 10;
  items.forEach(({ id }, i) => {
    const x = (i - (items.length - 1) / 2) * 43;
    if (id === 'wood') {
      const bundle = nightSprite(root, 'firewood', 52, 39);
      bundle.anchor.set(.5, .9653);
      bundle.x = x;
    } else if (id === 'coat') {
      nightSprite(root, 'coat_field', 64, 64).x = x;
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
  const minHeight = items.some(item => ['mp5', 'axe', 'crowbar'].includes(item.id)) ? 75
    : items.some(item => item.id === 'coat') ? 64 : 46;
  const flash = sparkle ? makeMarker(root, 'loot-glint', -Math.max(root.height, minHeight) - 6, choice) : null;
  return (s, t) => {
    root.visible = !s.flags[o.id];
    source.intensity = root.visible ? (flash ? flash(t) : .5) : 0;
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

// The painted thresholds, rather than the canvas edges, sit on the door trigger.
const shelters: Record<string, [string, number, number]> = {
  fn_snow_start_room: ['shelter_ranger', 767, 993],
  fn_siding_room: ['shelter_siding', 770, 998],
  fn_woods_room: ['shelter_woods', 765, 996],
};

function cabin(root: Container, ex: NightZone['exits'][number], home: boolean, theme?: string): Tick {
  foot(root, 164);
  const shelter = shelters[ex.targetZone];
  const hunter = ex.targetZone === 'fn_camp_room';
  if (shelter) {
    const [asset, x, y] = shelter;
    nightSprite(root, asset, 324, 216).anchor.set(x / 1536, y / 1024);
  } else {
    const house = nightSprite(root, 'cabin', 315, 220);
    house.tint = hunter || home || ex.requires?.length ? 0xffffff : 0x9ab5d3;
  }
  const crest = pen(root);
  crest.label = 'cabin-crest';
  crest.y = shelter ? -150 : -155;
  if (home) {
    line(crest, [-16, 2, 0, -11, 16, 2], 0xffffff, 4);
    crest.rect(-10, 0, 20, 11).fill(0xffffff).rect(-3, 3, 6, 9).fill(ink);
  } else if (theme === 'clinic') {
    crest.rect(-14, -4, 28, 9).fill(red).rect(-4, -13, 9, 27).fill(red);
  } else if (theme === 'relay') {
    for (const d of [-1, 1]) line(crest, [d * 9, -9, d * 15, -2, d * 9, 6], ice, 3);
    crest.circle(0, -2, 4).fill(ice);
  }
  if (shelter) return s => { crest.tint = s.home?.zoneId === ex.targetZone ? green : gold; };
  if (hunter) {
    const lock = pen(root);
    lock.label = 'hunter-lock';
    lock.position.set(16, -54);
    lock.roundRect(-4, -10, 8, 11, 4).stroke({ color: ink, width: 4 });
    lock.roundRect(-4, -10, 8, 11, 4).stroke({ color: 0xb4c3ce, width: 2 });
    lock.roundRect(-7, -4, 14, 11, 2).fill(0xd39a4a).stroke({ color: ink, width: 2 });
    lock.rect(-1, -1, 2, 5).fill(ink);
    return s => {
      lock.visible = !s.flags.hunter_invited;
      crest.visible = home && !lock.visible;
      crest.tint = s.home?.zoneId === ex.targetZone ? green : gold;
    };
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
  const base = pen(root);
  base.poly([-63, -2, 63, -2, 72, 6, -70, 6]).fill({color:0x050811,alpha:.52});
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
  door.anchor.set(1, 290 / 292);
  art(root, tex('prop_platform_steel_top'), 0, 3, 128, 6);
  const sill = pen(root);
  sill.rect(-64, 2, 128, 2).fill(0x17181e).rect(-61, 1, 122, 1).fill(0x939795);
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

interface Layers extends DepthLayers {
  ground: Container; lights: LightDef[]; effects: StillLifeEffects;
  tex: Art;
  markerChoice?: MarkerChoice;
  zoneById: (id: string) => NightZone | undefined;
}

// Roots belong to world layers. The renderer keeps all camera transforms,
// depth sorting, lighting and shared texture ownership.
export class NightScenery {
  private readonly sceneDepth: SceneDepth;
  private roots: Container[] = [];
  private ticks: Tick[] = [];
  handlesExit(ex: NightZone['exits'][number]) {
    return roomStair(this.zone, ex) || worksDoor(ex) || ex.kind === 'edge' || ex.kind === 'hatch' || (ex.kind === 'door' && (this.zone.zoneType === 'outdoor' || !!ex.requires?.length));
  }
  constructor(readonly zone: NightZone, l: Layers) {
    this.sceneDepth = new SceneDepth(l, zone.zMin);
    const place = this.sceneDepth.place;

    const floor = l.ground.addChild(new Container());
    this.roots.push(floor);
    for (const edge of closedEdges(zone)) {
      // Feet in the right-facing painting are (34,635), (116,414), (188,280).
      // Match the full lane in one uniform projection, mirrored at the root
      // so an asynchronously loaded texture cannot reset the horizontal flip.
      const dir = edge.side === 'right' ? 1 : -1;
      const root = place(edge.nearX, edge.zMax, 0, { plane: 'back', scale: edge.scale });
      root.label = edge.box.id;
      root.scale.x *= dir;
      // Above the back-wall facade, below every reachable player foot.
      root.zIndex = edge.zMin - .5;
      const fence = nightSprite(root, 'edge_fence', 220, 652);
      fence.anchor.set(34 / 220, 635 / 652);
      const shade = pen(floor);
      shade.position.copyFrom(root.position);
      shade.scale.copyFrom(root.scale);
      line(shade, [0, 0, 82, -221, 154, -355], 0x071021, 6);
      shade.alpha = .35;
      for (const [x, y, width] of [[0, 0, 36], [82, -221, 27], [154, -355, 25]]) {
        shade.ellipse(x, y, width, 7).fill(0x071021);
      }
    }
    if (zone.id === 'fn_woods') {
      // Separate feet let the waist clear the taller branches before the boots
      // clear the low ones. Shadows stay on the snow, behind all actors.
      const bush = l.tex('prop_bush');
      const shadows = pen(floor);
      for (const [x, z, height, facing] of [
        [310, 575, 54, 1], [324, 585, 42, -1],
        [815, 572, 51, -1], [802, 583, 40, 1],
        [1507, 574, 55, -1], [1534, 583, 36, 1],
      ]) {
        const root = place(x, z);
        root.label = 'woods-shrub';
        const width = height * 157 / 112;
        const leaves = art(root, bush, 0, 0, width, height);
        leaves.anchor.y = 110 / 112;
        leaves.scale.x *= facing;
        shadows.ellipse(x, z, width * root.scale.x * .37, 5).fill({ color: 0x081621, alpha: .32 });
      }
    }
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
      if (roomStair(zone, ex)) {
        this.roots.push(l.depth.addChild(woodenStair(zone, ex, l.tex)));
        continue;
      }
      const front = ex.kind === 'door' && (ex.z ?? zone.zMin) > (zone.zMin + zone.zMax) / 2;
      const z = ex.kind === 'door' ? (front ? zone.zMax : zone.zMin) : ex.z ?? zone.zMin + 12;
      if (ex.kind === 'hatch' || ex.kind === 'edge') {
        light(ex.x, ex.kind === 'edge' ? zone.zMin - 48 : z, 72, gold, .47).nightOnly = true;
      }
      if (ex.kind === 'edge') {
        const root = place(ex.x, zone.zMin + 14);
        root.scale.set(1);
        root.zIndex = root.y;
        edgeSign(root, ex.x < zone.width / 2 ? -1 : 1);
        continue;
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
      // The watch cabin has its own painted wooden door. Its warmth requirement
      // gates the interaction only, without adding a steel door over the artwork.
      if (ex.kind !== 'door' || zone.id === 'fn_watch') continue;
      const root = place(ex.x, z, ex.alt);
      root.zIndex = z - 1;
      if (worksDoor(ex)) {
        const lamp = light(ex.x, root.y - 130 * root.scale.y, 90, green, .65);
        this.ticks.push(workshopEntry(root, ex, l.tex, lamp));
        continue;
      }
      const house = l.zoneById(ex.targetZone)?.nodeType === 'shelter';
      if (zone.zoneType === 'outdoor') {
        root.scale.set(l.scale(z) * 1.11);
        this.ticks.push(cabin(root, ex, house, zone.nodeType));
        if (shelters[ex.targetZone]) {
          const windows = [-1, 1].map(d => light(ex.x + d * 75 * root.scale.x,
            z - 79 * root.scale.y, 98, 0xff9235, 0));
          this.ticks.push(s => {
            for (const window of windows) window.intensity = s.flags[ex.targetZone + '_hearth'] ? .65 : 0;
          });
        } else if (house || ex.requires?.length || ex.targetZone === 'fn_camp_room') for (const d of [-1, 1])
          light(ex.x + d * 75 * root.scale.x, z - 79 * root.scale.y, 104, 0xff9235, .65);
      } else if (ex.requires?.length) {
        const lamp = light(ex.x, root.y - 177 * root.scale.y, 100, red, .85);
        this.ticks.push(gate(root, ex, l.tex, lamp));
      }
      const control = zone.objects.find(o => o.kind === 'switch' && ex.requires?.includes(o.id));
      if (control) {
        const exitY = root.y - 50 * root.scale.y;
        const trunk = root.y - 153 * root.scale.y;
        const path = [control.x, control.z - (control.alt ?? 0) - 89 * l.scale(control.z), control.x, trunk,
          ex.x - 90, trunk, ex.x - 90, exitY, ex.x, exitY];
        this.ticks.push(controlCable(floor, path, control.id));
      }
    }
    // Restored bundles are already in zone.objects. Route them through the
    // same pile as live drops so neither path duplicates the glint or light.
    const drops = new Set(zone.objects.filter(o => o.kind === 'chop_pile').map(o => o.id + '_wood'));
    // Only the hint belongs above actors. Keep furniture and devices in foot order.
    const homeId = zone.id + '_home';
    const marker = (o: NightObject, x: number, y: number, scale: number) => {
      const bed = o.kind === 'bed';
      const front = place(x, y, 0, { plane: 'front', scale });
      const glow = light(x, y, bed ? 70 : 58, gold, 0);
      const flash = makeMarker(front, bed ? 'bed-glint' : 'home-glint', 0, l.markerChoice);
      let checked: NightState | undefined;
      let legacyRest = false;
      this.ticks.push((s, t) => {
        const atHome = s.home?.zoneId === zone.id;
        const allowed = zone.id !== 'fn_camp_room' || !!s.flags.hunter_invited;
        // Without per-bed history, limit legacy rest to known homes. Natural
        // dawn alone leaves the bed lesson outstanding.
        if (bed && checked !== s && (atHome || s.flags[homeId]) && tutorialFinished(s)) {
          checked = s;
          legacyRest = !Object.keys(s.flags).some(id => id.endsWith('_bed') && s.flags[id]);
        }
        const needsHome = !s.home && s.stage === 'home' && !tutorialFinished(s);
        const show = bed
          ? !s.flags[o.id] && !(checked === s && legacyRest && tutorialFinished(s))
          : !atHome && (!s.flags[o.id] || needsHome);
        glow.intensity = flash(t, atHome === bed, allowed && show);
      });
    };
    for (const o of zone.objects) {
      if (drops.has(o.id)) continue;
      if (o.kind === 'bed') {
        const bed = zone.props.find(p => p.type === 'bed');
        if (bed) {
          // prop_bed (256 x 79): pillow centre (43,16), foot anchor (128,77).
          const z = propFootZ(zone, bed), scale = l.scale(z);
          marker(o, bed.x + (bed.flip ? 1 : -1) * 85 / 256 * bed.width * scale,
            z - (bed.alt ?? 0) - 61 / 79 * bed.height * scale, scale);
        }
        continue;
      }
      if (o.kind === 'log_pile' || o.kind === 'chop_pile') {
        const pile = place(o.x, o.z, o.alt, { scale: 1 });
        const strike = timberArt(pile, o);
        if (strike) {
          this.ticks.push(strike);
          const id = o.id + '_wood';
          const source = light(o.x, pile.y - 25, 86, 0xffda93, 0);
          const bundle = pile.addChild(new Container());
          let draw: Tick | undefined;
          this.ticks.push((s, t, dt) => {
            if (!draw && s.flags[o.id] && !s.flags[id]) {
              const loot = zone.objects.find(item => item.id === id && item.kind === 'loot');
              if (loot) draw = supplies(bundle, loot, l.tex, source, l.markerChoice);
            }
            bundle.visible = !!draw && !!s.flags[o.id] && !s.flags[id];
            if (!bundle.visible) source.intensity = 0;
            if (bundle.visible) draw?.(s, t, dt);
          });
        }
        continue;
      }
      if (o.kind === 'shutter') {
        const postX = o.x - (o.width ?? 62) / 2;
        const back = place(o.x, zone.zMax, o.alt, { plane: 'back', scale: 1 });
        const front = place(postX, zone.zMax, o.alt, { plane: 'front', scale: 1 });
        this.ticks.push(shutter(back, front, floor, zone, o, l.tex,
          light(postX + 10, front.y - (o.height ?? 250) + 30, 115, red, .8)));
        continue;
      }
      const root = place(o.x, o.z, o.alt);
      const y = root.y;
      if (o.kind === 'switch' && o.id === 'fn_works_power') {
        this.ticks.push(breaker(root, l.tex, light(o.x, y - 129 * root.scale.y, 110, red, .8)));
        continue;
      }
      switch (o.kind) {
        case 'target_near': case 'target_far':
          root.scale.set(1);
          this.ticks.push(target(root, o, floor, zone));
          break;
        case 'barrier':
          root.scale.set(1);
          this.ticks.push(timber(root, floor, zone, o, l.tex, l.scale));
          break;
        case 'loot': {
          const source = light(o.x, y - 25, 86, 0xffda93, .5);
          // The bedside ration's floating cross looks like a third objective by the HP mask.
          const bedside = o.id === zone.id + '_cache_840' && zone.objects.some(item => item.kind === 'bed');
          this.ticks.push(supplies(root, o, l.tex, source, l.markerChoice, !bedside));
          break;
        }
        case 'sign':
          if (!trailSign(root, o, zone)) post(root, o, zone, l.tex);
          if (!zone.tutorial) light(root.x, root.y - 65, 84, gold, .46).nightOnly = true;
          break;
        case 'hearth':
          this.ticks.push(hearthArt(root, o, light(o.x, root.y - 52 * root.scale.y, 235, 0xff933a, 0)));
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
          if (o.kind === 'home') {
            marker(o, root.x, y - 110 * root.scale.y, root.scale.y);
          }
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
    this.sceneDepth.destroy();
    for (const root of this.roots) root.destroy({ children: true });
    this.roots.length = this.ticks.length = 0;
  }
}
