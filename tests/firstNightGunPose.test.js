import { expect, it, vi } from 'vitest';
import { Sprite, Texture } from 'pixi.js';
import { MemoryStorage } from '../src/core/save';
import { HD2DRenderer } from '../src/engine/renderer';
import { equipWeapon } from '../src/firstNight/combat';
import { FirstNightWorld } from '../src/firstNight/world';

// Exercise both renderer passes with a real Pixi sprite and graphics commands.
for (const skin of ['base', 'coat']) {
  it.each(['pistol', 'mp5'])(skin + ' keeps %s equipped while lowering its sprite and sight', gun => {
    const world = new FirstNightWorld(new MemoryStorage());
    world.enterZoneImmediate('fn_range', 510, 560);
    world.night.coat = skin === 'coat';
    world.night.weapons.push(gun);
    equipWeapon(world, gun);
    const p = world.player;
    p.mags[gun] = 7;
    const renderer = new HD2DRenderer();
    renderer.playerSprite = new Sprite();
    const texture = vi.spyOn(renderer, 'tex').mockReturnValue(Texture.WHITE);
    function check(pose, sight) {
      renderer.renderPlayer(world);
      renderer.renderScreenOverlay(world, world.cameraX, world.cameraY);
      expect(texture).toHaveBeenLastCalledWith('fl_' + skin + '_' + pose);
      expect(renderer.crosshairGraphics.context.instructions.length > 0).toBe(sight);
      expect(world.getEquippedWeapon().id).toBe(gun);
      expect(p.mags[gun]).toBe(7);
    }
    check('idle_0', false);
    p.locomotion = 'WALK';
    p.vx = 100;
    check('walk_0', false);
    p.aiming = true;
    check('aim_walk_' + gun + '_0', true);
    p.vx = 0;
    p.locomotion = 'IDLE';
    p.recoilWeapon = gun;
    p.attackCooldown = world.getEquippedWeapon().cooldown;
    check('aim_' + gun + '_2', true);
    p.aiming = false;
    check('idle_0', false);
    p.locomotion = 'RUN';
    p.vx = 230;
    check('run_0', false);
    p.onGround = false;
    p.vAlt = 400;
    check('jump_0', false);
    p.onGround = true;
    p.reloading = true;
    check('reload_' + gun + '_0', false);
  });
}
