import { describe, expect, it } from 'vitest';
import { GameWorld } from '../src/core/world';
import { MemoryStorage } from '../src/core/save';
import { CONFIG } from '../src/data/config';
import { InputManager } from '../src/engine/input';
import { FirstNightWorld } from '../src/firstNight/world';

const idle = new InputManager().sampleAndReset();
const walk = { ...idle, moveX: 1 };
const sprint = { ...walk, sprintHeld: true };

function frame(world: GameWorld, input: typeof idle, fps: number) {
  // Repeat a clear patch of floor without resetting velocity or the gait timer.
  world.player.x = 210;
  world.step(1 / fps, input);
  return world.drainEvents().filter(e => e.type === 'sfx').map(e => e.payload!);
}

function measure(world: GameWorld, running: boolean, fps: number) {
  const input = running ? sprint : walk;
  for (let i=0; i<fps; i++) frame(world,input,fps);
  const contacts:number[] = [];
  const volumes = new Set<number>();
  for (let i=0; i<30*fps; i++) {
    for (const sound of frame(world,input,fps)) {
      if (!String(sound.name).startsWith('step_')) continue;
      contacts.push(i);
      volumes.add(Number(sound.volume));
    }
  }
  expect(world.player.vx).toBe(running ? CONFIG.RUN_SPEED : CONFIG.WALK_SPEED);
  expect(volumes).toEqual(new Set([running ? .38 : .24]));
  const gaps = contacts.slice(1).map((t,i) => (t-contacts[i])/fps);
  return { hz: gaps.length / ((contacts.at(-1)! - contacts[0])/fps), min: Math.min(...gaps), max: Math.max(...gaps) };
}

describe('first night footsteps', () => {
  it.each([20,30,60,90,120,144])('measures steady travel at %i Hz', fps => {
    const world = new FirstNightWorld(new MemoryStorage());
    const prototype = new GameWorld(new MemoryStorage());
    const walking = measure(world,false,fps);
    const reference = measure(prototype,true,fps);
    const running = measure(world,true,fps);
    console.log({ fps, walk:walking.hz, original:reference.hz, run:running.hz, reduction:1-running.hz/reference.hz });
    expect(walking.hz).toBeCloseTo(fps/Math.ceil(.37*fps),5);
    expect(reference.hz).toBeCloseTo(fps/Math.ceil(.37*fps/1.72),5);
    expect(walking.min).toBeGreaterThan(.36);
    expect(Math.abs(1/running.hz - .28)).toBeLessThan(.0005);
    expect(running.min).toBeGreaterThanOrEqual(.28 - 1/fps);
    expect(running.max).toBeLessThanOrEqual(.28 + 1/fps);
  });

  it('keeps every running contact within one tick of the same beat under mixed frame times', () => {
    const world = new FirstNightWorld(new MemoryStorage());
    for (let i=0; i<60; i++) frame(world,sprint,60);
    world.player.stepTimer = .37;
    const rates = [144,20,30,59,60,61,24,120,90,37,78,41,118];
    let elapsed = 0, count = 0, maxDelay = 0;
    for (let i=0; elapsed<60; i++) {
      const fps = rates[i % rates.length];
      elapsed += 1/fps;
      for (const sound of frame(world,sprint,fps)) {
        if (sound.name !== 'step_concrete') continue;
        const delay = elapsed - ++count * .28;
        maxDelay = Math.max(maxDelay,delay);
        expect(delay).toBeGreaterThanOrEqual(-1e-8);
        expect(delay).toBeLessThanOrEqual(1/fps + 1e-8);
      }
    }
    expect(count).toBe(Math.floor(elapsed/.28));
    console.log({elapsed,count,maxDelay});
  });

  it.each([20,30,60,120,144])('counts landing once and skips airborne frames at %i Hz', fps => {
    const world = new FirstNightWorld(new MemoryStorage());
    for (let i=0; i<fps; i++) frame(world,sprint,fps);
    const jump = frame(world,{...sprint,jumpJustPressed:true},fps);
    expect(jump.some(e=>e.name==='jump')).toBe(true);
    expect(world.player.onGround).toBe(false);
    // Arrange a step due immediately on recontact.
    world.player.stepTimer = .001;
    let landings = 0, landedAt = -1, firstStep = -1;
    for (let i=0; i<2*fps; i++) {
      for (const e of frame(world,sprint,fps)) {
        if (e.name === 'land_concrete') {
          landings++;
          landedAt = i;
        }
        if (e.name === 'step_concrete') {
          expect(world.player.onGround).toBe(true);
          if (firstStep < 0) firstStep = i;
        }
      }
    }
    expect(landings).toBe(1);
    expect((firstStep-landedAt)/fps).toBeGreaterThanOrEqual(.28);
    expect((firstStep-landedAt)/fps).toBeLessThanOrEqual(.28 + 1/fps);
  });

  it('stops when stationary and resumes without a burst', () => {
    const world = new FirstNightWorld(new MemoryStorage());
    for (let i=0; i<60; i++) frame(world,sprint,60);
    for (let i=0; i<20; i++) frame(world,idle,60);
    expect(world.player.locomotion).toBe('IDLE');
    const steps = (input:typeof idle) => frame(world,input,60).filter(e=>e.name==='step_concrete').length;
    for (let i=0; i<60; i++) expect(steps(idle)).toBe(0);
    const resumed = Array.from({length:60},()=>steps(sprint));
    expect(Math.max(...resumed)).toBe(1);
    expect(resumed.reduce((a,b)=>a+b)).toBeGreaterThanOrEqual(3);
  });
});
