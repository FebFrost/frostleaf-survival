import type { HudController } from '../ui/hud';
import type { FirstNightWorld } from './world';
import { makeRime } from './rime';
import { FROST_THRESHOLD } from './survival';
import './effects.css';

// The HUD redraws its contents as equipment changes. Keep the frost canvas separate.
export function nightEffects(world: FirstNightWorld, hud: HudController) {
  const layer = document.createElement('div');
  layer.className = 'journey-effects';
  layer.hidden = true;
  const frost = document.createElement('div');
  frost.className = 'journey-rime';
  frost.append(makeRime());
  const hint = document.createElement('div');
  hint.className = 'journey-cue';
  const dawn = document.createElement('div');
  dawn.className = 'journey-dawn chroma-title';
  dawn.textContent = '06:00　第一夜完成';
  dawn.hidden = true;
  layer.append(frost, hint, dawn);
  document.getElementById('hud-root')!.before(layer);
  // Cover the entire viewport, including the HUD, toasts and letterbox margins.
  const sleep = document.createElement('div');
  sleep.className = 'journey-sleep';
  sleep.hidden = true;
  sleep.setAttribute('aria-hidden', 'true');
  sleep.addEventListener('contextmenu', e => e.preventDefault());
  document.body.append(sleep);
  let previous = world.night;
  let finished = previous.completed;
  let hp = world.player.hp;
  let hurt = 0;
  let celebration = 0;
  let dock: HTMLElement | null = null;
  function placeCue() {
    if (!dock?.isConnected || layer.hidden) return;
    const stage = layer.getBoundingClientRect();
    const top = dock.getBoundingClientRect().top;
    hint.style.bottom = Math.ceil(stage.bottom - top + Math.max(6,stage.height*.015)) + 'px';
  }
  const sizes = new ResizeObserver(placeCue);
  sizes.observe(layer);
  return (dt: number) => {
    const n = world.night, p = world.player;
    // No CSS interpolation: the world owns both the blackout and its commit frame.
    if (world.sleeping) {
      sleep.style.opacity = String(world.sleepAlpha);
      sleep.hidden = false;
    } else if (!sleep.hidden) {
      sleep.hidden = true;
      sleep.style.removeProperty('opacity');
    }
    if (previous !== n) {
      previous = n;
      finished = n.completed;
      hp = p.hp;
      hurt = celebration = 0;
    }
    layer.hidden = hud.isBlocked();
    if (layer.hidden) return;
    if (!dock?.isConnected) {
      if (dock) sizes.unobserve(dock);
      dock = document.querySelector<HTMLElement>('#hud-root .hud-bottom-compact');
      if (dock) sizes.observe(dock);
    }
    if (n.completed && !finished) celebration = 5;
    finished = n.completed;
    celebration = Math.max(0, celebration - dt);
    dawn.hidden = celebration === 0;
    const temperature = n.survival.temperature;
    const freeze = Math.sqrt(Math.min(1,Math.max(0,(36-temperature)/4)));
    if (p.hp < hp && temperature <= FROST_THRESHOLD) hurt = .85;
    hp = p.hp;
    hurt = Math.max(0, hurt-dt);
    frost.style.opacity = String(freeze);
    frost.style.setProperty('--depth', (12+148*freeze)/12.8+'cqw');
    layer.style.setProperty('--hurt',String(hurt));
    const cue = p.dead ? '返回' + (n.home ? '家' : '安全点') + ' · ' + Math.ceil(p.respawnTimer) + ' 秒' : world.hint;
    if (hint.textContent !== cue) hint.textContent = cue;
  };
}
