import './ui/styles.css';
import { GameWorld } from './core/world';
import { SoundEngine } from './engine/audio';
import { InputManager } from './engine/input';
import { HD2DRenderer } from './engine/renderer';
import { HudController } from './ui/hud';

declare global {
  interface Window {
    __FROSTLEAF_STATE__?: () => {
      titleOpen: boolean;
      activeModal: string | null;
      zoneId: string;
      zoneName: string;
      playerX: number;
      playerY: number;
      playerZ: number;
      playerAlt: number;
      zoneZMin: number;
      zoneZMax: number;
      hp: number;
      maxHp: number;
      level: number;
      weaponSlot: number;
      aiming: boolean;
      flashlightOn: boolean;
      activeSkin: 'base' | 'coat';
      monsterCount: number;
      fps: number;
      nightFactor: number;
    };
  }
}

async function bootstrap() {
  const mount = document.getElementById('canvas-mount');
  if (!mount) throw new Error('Missing #canvas-mount');

  const world = new GameWorld();
  const sound = new SoundEngine();
  const input = new InputManager();
  const renderer = new HD2DRenderer();
  const canvas = await renderer.init(mount);
  input.attach(canvas);

  const hud = new HudController(world, sound);
  hud.onUiBlockingChanged = (blocked) => {
    input.uiBlocked = blocked;
  };
  input.onToggleInventory = () => hud.toggleInventory();
  input.onToggleMap = () => hud.toggleMap();
  input.onToggleDebug = () => hud.toggleDebug();
  input.onTogglePause = () => hud.togglePauseOrClose();

  let fps = 60;
  let frameCount = 0;
  let fpsTimer = 0;

  // Read-only telemetry hook for automated zero-interference browser tests
  window.__FROSTLEAF_STATE__ = () => ({
    titleOpen: hud.titleOpen,
    activeModal: hud.activeModal,
    zoneId: world.currentZoneId,
    zoneName: world.getZone().name,
    playerX: Math.round(world.player.x),
    playerY: Math.round(world.player.y),
    playerZ: Math.round(world.player.z),
    playerAlt: Math.round(world.player.alt),
    zoneZMin: world.getZone().zMin,
    zoneZMax: world.getZone().zMax,
    hp: world.player.hp,
    maxHp: world.player.maxHp,
    level: world.player.level,
    weaponSlot: world.player.weaponSlot,
    aiming: world.player.aiming,
    flashlightOn: world.player.flashlightOn,
    activeSkin: world.getActiveSkin(),
    monsterCount: world.getRuntime().monsters.filter((m) => m.state !== 'dead').length,
    fps: Math.round(fps),
    nightFactor: Number(world.getNightFactor().toFixed(2)),
  });

  // Main PixiJS ticker loop
  renderer.app.ticker.add((ticker) => {
    const dt = Math.min(ticker.deltaMS / 1000, 0.05);
    frameCount += 1;
    fpsTimer += dt;
    if (fpsTimer >= 0.5) {
      fps = frameCount / fpsTimer;
      frameCount = 0;
      fpsTimer = 0;
    }

    const snap = input.sampleAndReset();
    if (!hud.isBlocked()) {
      world.step(dt, snap);
    }

    const events = world.drainEvents();
    for (const ev of events) {
      if (ev.type === 'sfx') {
        sound.play(String(ev.payload?.name ?? ''), Number(ev.payload?.volume ?? 0.65));
      }
    }
    renderer.consumeEvents(events);
    hud.consumeEvents(events);

    const z = world.getZone();
    sound.updateSceneAudio(dt, z.zoneType, z.biome, z.isSafe, z.weather === 'blizzard', world.getNightFactor(), hud.titleOpen);

    renderer.render(world, dt);
    hud.update(dt);
  });
}

void bootstrap();
