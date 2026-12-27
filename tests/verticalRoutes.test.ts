import { describe, expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { GameWorld, type InputSnapshot } from '../src/core/world';
import { InputManager } from '../src/engine/input';
import { CONFIG, VIEWPORT } from '../src/data/config';
import { RELAY_TOWER } from '../src/data/relayTower';

const idle = new InputManager().sampleAndReset();

describe.each([20, 30, 60, 120])('relay tower at %i Hz', fps => {
  it('walks from a fresh game to the summit, collects both caches and returns by lift', () => {
    const w = new GameWorld(new MemoryStorage());
    w.setCameraZoom(CONFIG.CAMERA_ZOOM);
    const frame = (keys: Partial<InputSnapshot> = {}) => w.step(1 / fps, { ...idle, ...keys });
    const rest = () => { for (let i = 0; i < fps / 3; i++) frame(); };
    function changeLane(z: number) {
      const moveZ = Math.sign(z - w.player.z);
      const tolerance = z === w.getZone().zMax ? 0 : 3;
      for (let i = 0; i < 3 * fps && moveZ * (z - w.player.z) > tolerance; i++) frame({ moveZ });
      rest();
      expect(Math.abs(w.player.z - z)).toBeLessThan(8);
    }
    function walk(x: number) {
      const moveX = Math.sign(x - w.player.x);
      for (let i = 0; i < 12 * fps && moveX * (x - w.player.x) > 6; i++) frame({ moveX });
      rest();
      expect(Math.abs(w.player.x - x), w.currentZoneId + ' → ' + x).toBeLessThan(10);
    }
    function use(id: string) {
      expect(w.getActiveInteractPrompt()?.id).toBe(id);
      frame({ interactJustPressed: true });
      rest();
      rest();
    }
    for (let i = 0; i < fps / 2; i++) frame({ moveZ: -1 });
    walk(820);
    use('to_base_1f');
    walk(1350);
    use('stairs_to_2f');
    walk(930);
    changeLane(608);
    walk(180);
    changeLane(530);
    use('stairs_to_roof');
    changeLane(624);
    walk(1260);
    changeLane(524);
    use('roof_to_relay');
    expect(w.getZone()).toBe(RELAY_TOWER);
    use('relay_log');
    const meds = w.inventory.getCount('medicine');
    for (const [i, deck] of RELAY_TOWER.platforms.entries()) {
      for (let f = 0; f < fps; f++) {
        frame({ moveX: 1, sprintHeld: true, jumpJustPressed: f === 0 });
        if (w.player.onGround) break;
      }
      rest();
      expect(w.player.alt, 'deck ' + (i + 1)).toBe(deck.height);
      if (i === 3) use('relay_kit');
      if (i < 7) walk(deck.x + deck.width - 48);
    }
    expect(w.cameraY).toBeLessThan(-250);
    use('relay_cache');
    expect(w.inventory.getCount('medicine')).toBe(meds + 3);
    expect(w.saveToSlot(1)).toBe(true);
    expect(w.loadFromSlot(1)).toBe(true);
    expect(w.player.alt).toBe(608);
    expect(w.getRuntime().lootedNodes.relay_cache).toBe(true);
    walk(2500);
    use('relay_lift');
    expect(w.currentZoneId).toBe('base_roof');
    expect(w.cameraY).toBeGreaterThanOrEqual(0);
    walk(1260);
    use('roof_to_relay');
    walk(110);
    use('relay_back');
    expect(w.currentZoneId).toBe('base_roof');
  });

  it.each([1, CONFIG.CAMERA_ZOOM, 1.55])('frames summit jumps and long falls at zoom %f', zoom => {
    const w = new GameWorld(new MemoryStorage());
    w.setCameraZoom(zoom);
    w.enterZoneImmediate('relay_tower', 2540, 550, 608);
    let peak = 0;
    let minScreen = Infinity;
    let maxScreen = -Infinity;
    for (let i = 0; i < 3 * fps; i++) {
      w.step(1 / fps, { ...idle, moveX: 1, sprintHeld: true, jumpJustPressed: !i });
      peak = Math.max(peak, w.player.alt);
      minScreen = Math.min(minScreen, w.player.y - w.cameraY);
      maxScreen = Math.max(maxScreen, w.player.y - w.cameraY);
      if (w.cameraY < w.cameraTop || w.cameraY + w.viewHeight > VIEWPORT.HEIGHT + 1e-6) throw Error('camera outside scene');
    }
    expect(peak).toBeGreaterThan(720);
    expect(minScreen).toBeGreaterThanOrEqual(132.99);
    expect(maxScreen).toBeLessThanOrEqual(w.viewHeight - 85);
    expect(w.player.alt).toBe(0);
    expect(w.player.x).toBe(RELAY_TOWER.width - 28);
  });
});
