import { Assets, Container, Sprite, Texture } from 'pixi.js';
import type { NightZone } from './contracts';

const backdrops = new Set<string>(['cabin_wall', 'frozen_lake', 'ice_ground']);
const props = ['cabin', 'terminal', 'ration', 'broken_plank'];
const gear = ['pistol', 'mp5', 'axe', 'crowbar'];
const loaded = new Map<string, Texture>();
const pending = new Map<string, Promise<Texture>>();
const anchors: Record<string, number> = { cabin: .995, ration: 94 / 96, broken_plank: 76 / 78 };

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
export function sceneArt(zones: Record<string, NightZone>, zone: NightZone, refresh: () => void): { background?: Texture; ground?: Texture } {
  if (!prepared.has(zones)) {
    prepared.add(zones);
    for (const asset of [...props, ...gear]) void textureFor(asset);
    for (const z of Object.values(zones)) {
      for (const key of [sceneName(z.background), sceneName(z.groundPlane)]) {
        if (key) void textureFor(key);
      }
    }
  }
  const bg = sceneName(zone.background), ground = sceneName(zone.groundPlane);
  const waiting = [bg, ground].filter((id): id is string => !!id && !loaded.has(id));
  if (waiting.length) {
    // Rebuild only if a new texture arrived. Missing art keeps the old biome.
    void Promise.all(waiting.map(textureFor)).then(textures => {
      if (textures.some(t => t !== Texture.EMPTY)) refresh();
    });
  }
  return { background: bg ? loaded.get(bg) : undefined, ground: ground ? loaded.get(ground) : undefined };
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
