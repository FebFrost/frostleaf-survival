import { CONFIG, VIEWPORT } from '../data/config';
import { SoundEngine } from '../engine/audio';
import { InputManager } from '../engine/input';
import { bindAutoPause } from '../engine/autoPause';
import { HD2DRenderer } from '../engine/renderer';
import { settings } from '../engine/settings';
import '../ui/styles.css';
import { HudController } from '../ui/hud';
import { nightEffects } from './effects';
import { FirstNightWorld } from './world';
import { equippedGear, gearSlots } from './combat';

async function bootstrap() {
  settings.backpackOnly = true;
  const action = location.hash;
  if (action === '#new' || action === '#continue') {
    history.replaceState(history.state, '', location.pathname + location.search);
  }
  const params = new URLSearchParams(location.search);
  const trial = (import.meta as ImportMeta & { env: { DEV: boolean } }).env.DEV &&
    ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname) &&
    params.has('trial')
    ? (await import('./worksTrial.dev')).getTrial(params.get('trial')) : null;
  const world = new FirstNightWorld(trial?.storage);
  world.setCameraZoom(params.get('wide') === '1' ? 1 : CONFIG.CAMERA_ZOOM);
  const sound = new SoundEngine();
  const input = new InputManager();
  const renderer = new HD2DRenderer();
  const canvas = await renderer.init(document.getElementById('canvas-mount')!);
  input.attach(canvas);
  const hud = new HudController(world,sound);
  const effects = nightEffects(world,hud);
  const hudRoot = document.getElementById('hud-root')!;
  const locked = () => world.falling || world.player.dead || world.sleeping;
  function syncInput() {
    const blocked = locked() || hud.isBlocked();
    if (input.uiBlocked !== blocked) input.uiBlocked = blocked;
    if (hudRoot.inert !== locked()) hudRoot.inert = locked();
  }
  syncInput();
  hud.onUiBlockingChanged = syncInput;
  input.onToggleInventory = () => { if (!locked()) hud.toggleInventory(); };
  input.onToggleMap = () => { if (!locked()) hud.toggleMap(); };
  input.onToggleDebug = () => { if (!locked()) hud.toggleDebug(); };
  input.onTogglePause = () => { if (!world.sleeping) hud.togglePauseOrClose(); };
  if (trial?.prepare) {
    trial.prepare(world);
    hud.loadNightSave('manual');
    world.drainEvents();
  } else if (trial || action === '#new') hud.startNight();
  else if (action === '#continue') hud.loadNightSave();
  const flushPause = bindAutoPause(input, hud, () => !locked());
  // A full navigation can require the next input to unlock Web Audio.
  for (const event of ['keydown','pointerdown']) window.addEventListener(event, () => sound.unlock(), {once:true});

  Object.defineProperty(window,'__FIRST_NIGHT_STATE__',{value: () => {
    const zone = world.getZone(), p = world.player;
    return structuredClone({
      titleOpen:hud.titleOpen, activeModal:hud.activeModal, zoneId:zone.id, zoneName:zone.name,
      player:p, night:world.night, objects:zone.objects, exits:zone.exits, pits:zone.pits ?? [],
      fallPit:world.fallPit, falling:world.falling, fallDepth:world.fallDepth, deathReason:world.deathReason,
      interaction:world.getActiveInteractPrompt(), objective:world.objective, hint:world.hint,
      nearFire:world.nearFire, remaining:world.remaining, resting:world.resting,
      sleeping:world.sleeping, sleepAlpha:world.sleepAlpha,
      time:world.time, clock:world.getClockString(), day:world.dayCount, equipped:equippedGear(world), gearSlots:gearSlots(world),
      camera:{ x:world.cameraX, y:world.cameraY, zoom:world.cameraZoom }, viewport:VIEWPORT,
      inventory:world.inventory.serialize(), transitionState:world.transitionState,
      monsters:world.getRuntime().monsters, projectiles:world.projectiles, cell:zone.cell,
      map:Object.values(world.zones).filter(z=>z.cell).map(z=>({id:z.id,cell:z.cell,type:z.nodeType})),
    });
  }});

  renderer.app.ticker.add(ticker => {
    const dt = Math.min(ticker.deltaMS/1000,0.05);
    flushPause();
    const snapshot = input.sampleAndReset();
    const previousDay = world.dayCount;
    if (!hud.isBlocked()) world.step(dt,snapshot);
    // A respawn or wake-up may have finished in this step. Pause before unlocking input.
    flushPause();
    syncInput();
    const events = world.drainEvents();
    for (const ev of events) if (ev.type === 'sfx')
      sound.play(String(ev.payload?.name ?? ''),Number(ev.payload?.volume ?? 0.65));
    renderer.consumeEvents(events);
    hud.consumeEvents(events);
    const z = world.getZone();
    sound.updateSceneAudio(dt,z.zoneType,z.biome,z.isSafe,z.weather==='blizzard',world.getNightFactor(),hud.titleOpen);
    renderer.render(world,dt);
    // Commit both parts of the HUD clock on the dawn frame, even between HUD ticks.
    if (world.dayCount !== previousDay) hud.forceHudRefresh();
    hud.update(dt);
    effects(dt);
  });
}

void bootstrap();
