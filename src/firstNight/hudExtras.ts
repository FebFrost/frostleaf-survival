import type { WeaponId } from '../core/types';
import type { FirstNightWorld } from './world';
import { cycleGear, equippedGear, gearSlots, type NightGear } from './combat';
import { NIGHT_ITEM_NAMES } from './pickupReceipt';
import { ITEM_DEFS } from '../data/items';
import { keyLabel } from '../engine/settings';
import { FROST_THRESHOLD, hungerBand, temperatureTrend } from './survival';
import type { SurvivalState } from './contracts';
import './hudExtras.css';

export function dawnCountdown(world: FirstNightWorld) {
  if (world.night.stage !== 'survive') return '';
  const remaining = Math.max(0, Math.ceil(world.remaining));
  const hours = Math.floor(remaining / 60);
  const minutes = remaining % 60;
  if (!hours) return `距天亮 ${minutes}分钟`;
  return minutes ? `距天亮 ${hours}时${minutes}分` : `距天亮 ${hours}小时`;
}

export function nightObjective(world: FirstNightWorld) {
  return `<button class="quest-toast-card night-objective" id="btn-quest-entry" title="查看任务日志">
    <span class="quest-toast-top"><span class="quest-toast-label">// 第一夜</span><span class="night-countdown">${dawnCountdown(world)}</span></span>
    <span class="quest-toast-title chroma-hud">${world.objective}</span>
  </button>`;
}

export function survivalNotice(world: FirstNightWorld) {
  return hungerBand(world.night.survival) === 'hungry' ? '<span class="danger">饥饿</span>' : '';
}

// Give the cold range more travel. The fixed long index marks normal body temperature.
export function temperaturePosition(t:number) {
  return Math.max(0,Math.min(100,t <= 37 ? (t-30)*75/7 : 75+(t-37)*25/2));
}

export function temperatureGauge() {
  return `<div class="night-thermo" role="meter" aria-label="体温" aria-valuemin="30" aria-valuemax="39">
    <span class="thermo-alert">! 冻伤</span>
    <svg class="thermo-cold" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none">
      <path d="M12 0v24M2 6l20 12M2 18 22 6M8 2l4 4 4-4M8 22l4-4 4 4M2 11l5-2-1-5M22 13l-5 2 1 5M6 20l1-5-5-2M18 4l-1 5 5 2"/>
    </svg>
    <div class="thermo-track" style="--frost:${temperaturePosition(FROST_THRESHOLD)}%">
      <i class="thermo-cursor"></i>
    </div>
    <svg class="thermo-hot" viewBox="0 0 24 24" fill="currentColor">
      <path d="M11 1c1 7-10 11-6 18q2 3 6 4c-4-4 1-6 2-11 5 6 3 9 1 11 7-2 8-9 5-15l-2 4Q17 5 11 1"/>
    </svg>
    <span class="thermo-value"></span>
  </div>`;
}

export function updateTemperature(root:HTMLElement, state:SurvivalState) {
  const gauge = root.querySelector<HTMLElement>('.night-thermo')!;
  const t = state.temperature;
  const trend = ['↓↓','↓','→','↑','↑↑'][temperatureTrend(state)+2];
  const freezing = t <= FROST_THRESHOLD;
  const label = `${t.toFixed(1)}°C ${trend}`;
  const pos = temperaturePosition(t).toFixed(2)+'%';
  if (gauge.style.getPropertyValue('--cursor') !== pos) gauge.style.setProperty('--cursor',pos);
  const value = gauge.querySelector('.thermo-value')!;
  if (value.textContent === label && freezing === gauge.classList.contains('freezing')) return;
  value.textContent = label;
  gauge.classList.toggle('freezing',freezing);
  gauge.setAttribute('aria-valuenow',t.toFixed(1));
  gauge.setAttribute('aria-valuetext',freezing ? '冻伤 '+label : label);
}

// Match the canvas wheel cycle, including bare hands even after all slots fill.
export function nightDock(world: FirstNightWorld) {
  const id = equippedGear(world);
  const slots = gearSlots(world);
  const cycle = [null, ...slots.filter(item => item !== null)];
  const index = cycle.indexOf(id);
  const adjacent = (dir:number) => cycle[(index + dir + cycle.length) % cycle.length];
  // Wheel-selected fists can share the last slot index with a bound weapon.
  const slot = world.player.weaponSlot;
  const key = keyLabel(`Digit${slot}`);
  return {
    id, name: id ? NIGHT_ITEM_NAMES[id] : '徒手',
    slotLabel: slots[slot-1] !== id ? '' : key === String(slot) ? key : `${slot}·${key}`,
    grenades: id === 'grenade' ? world.inventory.getCount(id) : 0,
    prev: adjacent(-1), next: adjacent(1),
    scroll(delta:number) {
      cycleGear(world,delta);
    },
  };
}

export function nightIcon(icon:(id:WeaponId)=>HTMLImageElement, id:NightGear|null) {
  if (id === 'grenade') {
    const img = document.createElement('img');
    img.src = ITEM_DEFS.grenade.icon;
    img.alt = NIGHT_ITEM_NAMES[id];
    return img;
  }
  if (id) {
    const img = icon(id);
    img.alt = NIGHT_ITEM_NAMES[id];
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
