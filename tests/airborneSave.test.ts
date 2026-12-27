import { it, expect } from 'vitest';
import { GameWorld } from '../src/core/world';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';

const idle = new InputManager().sampleAndReset();
const jump = { ...idle, jumpJustPressed: true };

it.each([20, 60, 120])('does not refresh jump grace via repeated midair saves under tower deck eight at %i Hz', fps => {
  const w = new GameWorld(new MemoryStorage());
  w.enterZoneImmediate('relay_tower', 2309, 550);
  for (let i = 0; i < fps * 0.4; i++) w.step(1 / fps, i ? idle : jump);
  expect(w.player.alt).toBeGreaterThan(86);
  for (let i = 0; i < 6; i++) {
    const speed = w.player.vAlt;
    w.saveToSlot(1);
    w.loadFromSlot(1);
    expect(w.player.onGround).toBe(false);
    expect(w.player.coyoteTimer).toBe(0);
    expect(w.player.vAlt).toBe(speed);
    w.step(1 / fps, jump);
    expect(w.player.alt).toBeLessThan(89);
    expect(w.player.vAlt).toBeLessThan(speed);
  }
  for (let i = 0; i < fps; i++) w.step(1 / fps, idle);
  expect(w.player.alt).toBe(0);
});

it('loads legacy airborne v2 saves without granting a jump', () => {
  const w = new GameWorld(new MemoryStorage());
  w.enterZoneImmediate('relay_tower', 2309, 550, 88);
  const old = w.captureSave();
  delete old.player.vAlt;
  w.saveManager.save(7, old);
  w.loadFromSlot(7);
  expect(w.player.onGround).toBe(false);
  w.step(1 / 60, jump);
  expect(w.player.alt).toBeLessThan(88);
});

it('restores jump permission at the floor, on a deck and on surviving cover only', () => {
  const w = new GameWorld(new MemoryStorage());
  const barrel = w.activeCover().find(b => b.id === 'prop:barrel:1070:626')!;
  for (const [zone, x, z, alt] of [
    ['relay_tower', 2309, 550, 0],
    ['relay_tower', 2309, 550, 608],
    ['base_exterior', 1070, 626, barrel.top],
  ] as const) {
    w.enterZoneImmediate(zone, x, z, alt);
    w.saveToSlot(3);
    w.loadFromSlot(3);
    expect(w.player.onGround).toBe(true);
    w.step(1 / 60, jump);
    expect(w.player.alt).toBeGreaterThan(alt);
  }
  w.loadFromSlot(3);
  w.damageCover(barrel, 100, 1070, 600);
  w.saveToSlot(3);
  w.loadFromSlot(3);
  expect(w.player.onGround).toBe(false);
});
