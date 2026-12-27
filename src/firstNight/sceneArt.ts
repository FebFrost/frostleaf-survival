import { Assets, Container, Sprite, Texture } from 'pixi.js';
import type { NightZone } from './contracts';
import { backgroundTravel, roomArt } from './roomView';

const forestViews = new Set(['woods', 'lumberyard']);
const backdrops = new Set<string>(['cabin_wall', 'frozen_lake', 'ice_ground', ...roomArt, ...forestViews]);
const props = ['cabin', 'terminal', 'ration', 'broken_plank'];
const gear = ['pistol', 'mp5', 'axe', 'crowbar'];
const loaded = new Map<string, Texture>();
const pending = new Map<string, Promise<Texture>>();
const anchors: Record<string, number> = { cabin: .995, ration: 94 / 96, broken_plank: 76 / 78 };

// Fit the whole camera traverse and the sky above the floor. The clear snow
// below the tree roots and mill feet is hidden by the existing forest ground.
export function forestFraming(zone: NightZone, viewWidth: number, imageWidth: number) {
  const inset = 30;
  const span = viewWidth + Math.max(0, zone.width - viewWidth) * backgroundTravel(zone, true);
  const scale = Math.max((zone.zMin + 2) / 582, (span + inset + 2) / imageWidth);
  return { scale, inset, top: zone.zMin - 582 * scale };
}

// Only local first-night PNGs are resolved here. Other biomes keep the
// renderer’s existing manifests, including the painted wall door system.
function sceneName(path?: string) {
  const key = path?.match(/^(?:(?:\.\/|\/)?assets\/firstNight\/)?([\w-]+)(?:\.png)?$/)?.[1];
  return key && backdrops.has(key) ? key : undefined;
}

function textureFor(asset: string) {
  let source = pending.get(asset);
  if (!source) {
    const group = gear.includes(asset) ? 'ui' : 'firstNight';
    const url = new URL('./assets/' + group + '/' + asset + '.png', document.baseURI).href;
    source = Assets.load<Texture>(url).then(t => {
      if (group === 'firstNight') t.source.scaleMode = 'linear';
      loaded.set(asset, t);
      return t;
    }).catch(error => {
      console.warn('First night texture missing', asset, error);
      return Texture.EMPTY;
    });
    pending.set(asset, source);
  }
  return source;
}

const prepared = new WeakSet<Record<string, NightZone>>();
export function sceneArt(zones: Record<string, NightZone>, zone: NightZone, refresh: () => void) {
  if (!prepared.has(zones)) {
    prepared.add(zones);
    for (const asset of [...props, ...gear]) void textureFor(asset);
    for (const z of Object.values(zones)) {
      for (const key of [sceneName(z.background), sceneName(z.groundPlane)]) {
        if (key && !forestViews.has(key)) void textureFor(key);
      }
    }
  }
  const bg = sceneName(zone.background), ground = sceneName(zone.groundPlane);
  const fallback = (bg === 'cabin_room_v2' || bg === 'loft_room_v2') && !loaded.has(bg)
    ? 'cabin_wall' : undefined;
  // Request each wide painting only on first visiting its room.
  const wall = zone.id === 'fn_control' ? 'control_wall' : zone.id === 'fn_range' ? 'range_wall' : undefined;
  for (const key of [bg, ground, fallback, wall]) {
    if (!key || loaded.has(key)) continue;
    // Do not wait for fallback art before showing a finished room.
    void textureFor(key).then(texture => {
      if (texture !== Texture.EMPTY && !(key === fallback && bg && loaded.has(bg))) refresh();
    });
  }
  return {
    background: bg ? loaded.get(bg) : undefined,
    forestView: !!bg && forestViews.has(bg) && loaded.has(bg),
    ground: ground ? loaded.get(ground) : undefined,
    fallback: fallback ? loaded.get(fallback) : undefined,
    wall: wall ? loaded.get(wall) : undefined,
  };
}

export function nightSprite(root: Container, asset: string, width: number, height: number) {
  const sp = root.addChild(new Sprite());
  sp.anchor.set(.5, anchors[asset] ?? 1);
  function apply(texture: Texture) {
    if (sp.destroyed) return;
    sp.texture = texture;
    if (gear.includes(asset)) sp.scale.set(width / Math.max(texture.width, texture.height));
    else { sp.width = width; sp.height = height; }
  }
  const texture = loaded.get(asset);
  if (texture) apply(texture);
  else void textureFor(asset).then(apply);
  return sp;
}
