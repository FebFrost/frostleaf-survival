import type { HudController } from '../ui/hud';
import type { FirstNightWorld } from './world';
import { makeRime } from './rime';
import { FROST_THRESHOLD } from './survival';
import { equippedGear } from './combat';
import { VIEWPORT } from '../data/config';
import { createRestCue, tutorialFinished } from './tutorialProgress';
import './effects.css';

// Match the renderer's unshaken sight in viewport units. Both mask layers fill
// the stage before the individual widgets' compact-layout transforms.
export function throwSight(world: FirstNightWorld) {
  const p = world.player;
  if (!p.aiming || p.dead || world.falling || world.sleeping || equippedGear(world) !== 'grenade') return;
  const zoom = world.cameraZoom;
  const camX = Math.max(0, Math.min(world.getZone().width-world.viewWidth, world.cameraX));
  const camY = Math.max(world.cameraTop, Math.min(VIEWPORT.HEIGHT-world.viewHeight, world.cameraY));
  const x = (p.x+p.aimOffsetX-camX)*zoom;
  const y = (p.y-52+p.aimOffsetY-camY)*zoom;
  const distance = Math.max(0,Math.hypot(p.aimOffsetX,p.aimOffsetY)-34);
  const radius = Math.min(56,Math.max(25,zoom*distance*Math.tan(p.crosshairSpread)+16));
  const edge = radius+14;
  const unit = 100/VIEWPORT.WIDTH;
  const mask = `radial-gradient(circle at ${x*unit}% ${y*100/VIEWPORT.HEIGHT}%,transparent ${radius*unit}cqw,#000 ${edge*unit}cqw)`;
  return {x,y,edge,mask};
}

// The HUD redraws its contents as equipment changes. Keep the frost canvas separate.
export function nightEffects(world: FirstNightWorld, hud: HudController) {
  const layer = document.createElement('div');
  layer.className = 'journey-effects';
  layer.hidden = true;
  const frost = document.createElement('div');
  frost.className = 'journey-rime';
  frost.append(makeRime());
  const guideLayer = document.createElement('div');
  guideLayer.className = 'journey-guide-layer';
  const guidance = document.createElement('div');
  guidance.className = 'journey-guidance';
  const feed = document.createElement('div');
  feed.className = 'journey-items';
  feed.setAttribute('role','status');
  const hint = document.createElement('div');
  hint.className = 'journey-cue';
  guidance.append(feed,hint);
  const dawn = document.createElement('div');
  dawn.className = 'journey-dawn chroma-title';
  dawn.textContent = '06:00　第一夜完成';
  dawn.hidden = true;
  guideLayer.append(guidance);
  layer.append(frost, guideLayer, dawn);
  document.getElementById('hud-root')!.before(layer);
  // Cover the entire viewport, including the HUD, toasts and letterbox margins.
  const sleep = document.createElement('div');
  sleep.className = 'journey-sleep';
  sleep.hidden = true;
  sleep.setAttribute('aria-hidden', 'true');
  sleep.addEventListener('contextmenu', e => e.preventDefault());
  document.body.append(sleep);
  const restCue = createRestCue(world);
  let previous = world.night;
  let finished = tutorialFinished(previous);
  let hp = world.player.hp;
  let hurt = 0;
  let celebration = 0;
  let dock: HTMLElement | null = null;
  let cueBand: {top:number; bottom:number; halfWidth:number} | undefined;
  let receipt: {width:number; height:number; top:number; scale:number} | undefined;
  let lastMask = '';
  let lastControls: HTMLElement | null | undefined;
  function clearSightLine() {
    const sight = !layer.hidden && throwSight(world);
    const controls = dock?.parentElement;
    const mask = sight ? sight.mask : '';
    if (lastMask !== mask) guideLayer.style.maskImage = mask;
    if (controls && (lastControls !== controls || lastMask !== mask)) {
      controls.style.maskImage = mask;
      if (controls.inert !== !!sight) controls.inert = !!sight;
    }
    lastMask = mask;
    lastControls = controls;
    // A close, downward throw can cross the narrow tutorial strip well before
    // reaching the sight cutout. Reserve its layout so the receipt stays put.
    let crossing = false;
    if (sight && cueBand) {
      const {aimOffsetX:dx, aimOffsetY:dy} = world.player;
      const shoulderX = sight.x-dx*world.cameraZoom;
      crossing = dy > 52 && Math.hypot(dx,dy-52) <= 72 &&
        sight.y >= cueBand.top && sight.y-dy*world.cameraZoom <= cueBand.bottom &&
        Math.min(sight.x,shoulderX) <= VIEWPORT.WIDTH/2+cueBand.halfWidth &&
        Math.max(sight.x,shoulderX) >= VIEWPORT.WIDTH/2-cueBand.halfWidth;
    }
    const visibility = crossing ? 'hidden' : '';
    if (hint.style.visibility !== visibility) hint.style.visibility = visibility;
    // Keep the short-lived item count whole if it would fall inside the cutout.
    let lift = 0;
    if (sight && receipt) {
      const {width,height,top,scale} = receipt;
      const y = sight.y*scale, margin = sight.edge*scale;
      if (Math.abs(sight.x-VIEWPORT.WIDTH/2)*scale < width/2+margin &&
          y+margin > top && y-margin < top+height) {
        lift = Math.ceil(top+height+margin-y);
      }
    }
    const shift = lift ? `translateY(-${lift}px)` : '';
    if (feed.style.transform !== shift) feed.style.transform = shift;
  }
  function placeCue() {
    if (!dock?.isConnected || layer.hidden) return;
    const stage = layer.getBoundingClientRect();
    const top = dock.getBoundingClientRect().top;
    const clearance = stage.width <= 600 ? 2 : Math.max(6,stage.height*.015);
    const bottom = Math.ceil(stage.bottom - top + clearance);
    const scale = stage.width/VIEWPORT.WIDTH;
    cueBand = stage.width < 790 && hint.offsetHeight ? {
      top:(stage.height-bottom-hint.offsetHeight)/scale,
      bottom:(stage.height-bottom)/scale, halfWidth:hint.offsetWidth/(2*scale),
    } : undefined;
    receipt = feed.offsetHeight ? {
      width:feed.offsetWidth, height:feed.offsetHeight, top:stage.height-bottom-guidance.offsetHeight,
      scale,
    } : undefined;
    guidance.style.bottom = bottom + 'px';
    clearSightLine();
  }
  const sizes = new ResizeObserver(placeCue);
  sizes.observe(layer);
  sizes.observe(guidance);
  sizes.observe(hint);
  sizes.observe(feed);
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
      finished = tutorialFinished(n);
      hp = p.hp;
      hurt = celebration = 0;
    }
    layer.hidden = hud.isBlocked();
    if (layer.hidden) { clearSightLine(); return; }
    if (!dock?.isConnected) {
      if (dock) sizes.unobserve(dock);
      dock = document.querySelector<HTMLElement>('#hud-root .hud-bottom-compact');
      if (dock) sizes.observe(dock);
    }
    clearSightLine();
    const complete = tutorialFinished(n);
    if (complete && !finished) celebration = 5;
    finished = complete;
    if (!world.sleeping) celebration = Math.max(0, celebration - dt);
    dawn.hidden = world.sleeping || celebration === 0;
    const temperature = n.survival.temperature;
    const freeze = Math.sqrt(Math.min(1,Math.max(0,(36-temperature)/4)));
    if (p.hp < hp && temperature <= FROST_THRESHOLD) hurt = .85;
    hp = p.hp;
    hurt = Math.max(0, hurt-dt);
    frost.style.opacity = String(freeze);
    frost.style.setProperty('--depth', (12+148*freeze)/12.8+'cqw');
    layer.style.setProperty('--hurt',String(hurt));
    const dawnCue = restCue(dt);
    const cue = p.dead ? '返回' + (n.home ? '家' : '安全点') + ' · ' + Math.ceil(p.respawnTimer) + ' 秒' : dawnCue || world.hint;
    if (hint.textContent !== cue) hint.textContent = cue;
    feed.hidden = world.sleeping || p.dead || world.falling || world.transitionState !== 'none';
    if (!feed.hidden) hud.itemFeed.show(feed,n,dt);
  };
}
