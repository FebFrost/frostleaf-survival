import { settings } from '../engine/settings';
import type { WeaponId } from '../core/types';
import type { FirstNightWorld } from './world';
import { equippedId, equipWeapon, handWeapon, NIGHT_WEAPONS } from './combat';
import { FROST_THRESHOLD, hungerBand, temperatureBand, temperatureTrend } from './survival';
import './hudExtras.css';

export function dawnCountdown(world: FirstNightWorld) {
  if (world.night.stage !== 'survive') return '';
  const remaining = Math.max(0, Math.ceil(world.remaining));
  const clock = [Math.floor(remaining / 60), remaining % 60].map(n => String(n).padStart(2,'0')).join(':');
  return '距天亮 ' + clock;
}

export function nightObjective(world: FirstNightWorld) {
  return `<button class="quest-toast-card night-objective" id="btn-quest-entry" title="查看任务日志">
    <span class="quest-toast-top"><span class="quest-toast-label">// 第一夜</span><span class="night-countdown">${dawnCountdown(world)}</span></span>
    <span class="quest-toast-title chroma-hud">${world.objective}</span>
  </button>`;
}

export function survivalNotice(world: FirstNightWorld) {
  const s = world.night.survival;
  const band = temperatureBand(s);
  const trend = temperatureTrend(s);
  const freezing = s.temperature <= FROST_THRESHOLD;
  const temp = band !== 'normal' || trend !== 0
    ? `<span class="${freezing ? 'danger' : ''}">${freezing ? '冻伤 ' : ''}${s.temperature.toFixed(1)}°C ${['↓↓','↓','→','↑','↑↑'][trend + 2]}</span>` : '';
  const hunger = hungerBand(s) === 'hungry' ? '<span class="danger">饥饿</span>' : '';
  return temp + hunger;
}

export function foodPill(count:number) {
  if (!count) return '';
  const shortcut = settings.resolve('KeyT') ? '' : 'T';
  return `<button class="micro-pill" id="btn-quick-food" title="吃口粮${shortcut ? ' [T]' : ''}">
    ${shortcut ? '<span class="k">T</span>' : ''}口粮<span class="c">${count}</span></button>`;
}

// Match the canvas wheel cycle, including bare hands even after all slots fill.
export function nightDock(world: FirstNightWorld) {
  const id = equippedId(world);
  const cycle = [null, ...world.night.weapons];
  const index = cycle.indexOf(id);
  const adjacent = (dir:number) => cycle[(index + dir + cycle.length) % cycle.length];
  const hand = id && handWeapon(world,'main') === id ? '主手' : id && handWeapon(world,'off') === id ? '副手' : '';
  return {
    id, hand,
    prev: adjacent(-1), next: adjacent(1),
    scroll(delta:number) {
      if (delta && cycle.length > 1 && !world.player.dead) equipWeapon(world,adjacent(Math.sign(delta)));
    },
  };
}

export function nightIcon(icon:(id:WeaponId)=>HTMLImageElement, id:WeaponId|null) {
  if (id) {
    const img = icon(id);
    img.alt = NIGHT_WEAPONS[id].name;
    return img;
  }
  const fist = document.createElement('span');
  fist.className = 'night-fist';
  fist.innerHTML = `<svg role="img" aria-label="徒手" viewBox="0 0 32 32" fill="currentColor">
    <path d="M4 9h4V6h5v5H8v3H4zM14 4h5v7h-5zM20 5h5v8h-5zM26 8h4v7h-4z"/>
    <path d="M3 15h6v-3h9v4h-6v2h8v-4h5v2h5v4h-3v3h-4v3H10v-3H6v-3H3zM10 27h13v3H10z"/>
  </svg>`;
  return fist;
}
