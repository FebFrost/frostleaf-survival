import { describe, expect, it } from 'vitest';
import { FirstNightWorld } from '../src/firstNight/world';
import { InputManager } from '../src/engine/input';
import { getTrial } from '../src/firstNight/worksTrial.dev';
import { gearSlots, equippedGear } from '../src/firstNight/combat';

function start(name: string) {
  const trial = getTrial(name)!;
  const w = new FirstNightWorld(trial.storage);
  if (trial.prepare) {
    trial.prepare(w);
    expect(w.continueGame('manual')).toBe(true);
  } else w.startNew();
  return w;
}

describe('local First Night trial checkpoints', () => {
  it('starts the hall empty and keeps each journey isolated', () => {
    const hall = start('hall');
    expect(hall.currentZoneId).toBe('fn_tutorial');
    expect(hall.night.flags).toEqual({});
    expect(hall.saveManual()).toBe(true);
    expect(start('hall').continueGame()).toBe(false);
    expect(getTrial('constructor')).toBeNull();
  });

  it('leaves both targets and the pistol for the range player', () => {
    const w = start('range');
    expect(w.currentZoneId).toBe('fn_range');
    expect(w.night.food).toBe(2);
    expect(w.inventory.getCount('medicine')).toBe(2);
    expect(w.night.weapons).toEqual([]);
    expect(w.night.flags.fn_boards).toBe(true);
    for (const id of ['fn_pistol','fn_near','fn_far']) expect(w.night.flags[id]).toBeFalsy();
  });

  it('starts control after both targets but before ordnance and power', () => {
    const w = start('control');
    expect(w.currentZoneId).toBe('fn_control');
    expect(w.night.flags).toMatchObject({ fn_near:true, fn_far:true, fn_pistol:true });
    expect(w.inventory.getCount('ammo_45')).toBe(16);
    expect(w.inventory.getCount('grenade')).toBe(0);
    expect(w.night.flags.fn_ordnance || w.night.flags.fn_power).toBeFalsy();
  });

  it('starts warm, in pickup range, without owning a coat', () => {
    const w = start('cold');
    expect(w.night.flags).toMatchObject({ fn_power:true, fn_ordnance:true });
    expect(w.inventory.getCount('grenade')).toBe(2);
    expect(gearSlots(w)).toEqual([null,'pistol',null,null]);
    expect(equippedGear(w)).toBe('pistol');
    expect(w.night.survival.temperature).toBe(37);
    expect(w.night.hasCoat || w.night.coat).toBe(false);
    expect(w.getActiveInteractPrompt()?.id).toBe('fn_coat');
    expect(w.tryInteract()).toBe(true);
    expect(w.night.coat).toBe(true);
    expect(start('cold').night.hasCoat).toBe(false);
  });

  it('automatically equips the coat from the cold checkpoint without E', () => {
    const w = start('cold');
    const coat = w.getZone().objects.find(o=>o.id==='fn_coat')!;
    expect(Math.abs(coat.x-w.player.x)).toBe(60);
    const idle = new InputManager().sampleAndReset();
    w.step(1/60,idle);
    expect(w.night.flags.fn_coat).toBe(true);
    expect(w.night.hasCoat && w.night.coat).toBe(true);
    expect(equippedGear(w)).toBe('pistol');
    expect(w.tryInteract()).toBe(false);
  });

  it('arrives beside the trail sign after warming up', () => {
    const w = start('trail');
    expect(w.currentZoneId).toBe('fn_snow_start');
    expect(w.night.flags.fn_warmed).toBe(true);
    expect(w.night.coat).toBe(true);
    const sign = w.getZone().objects.find(o => o.kind === 'sign')!;
    expect(sign.x - w.player.x).toBeGreaterThan(90);
    expect(sign.x - w.player.x).toBeLessThan(200);
  });

  it.each(['woods','timber'])('places %s beside unclaimed wood', name => {
    const w = start(name);
    expect(w.currentZoneId).toBe('fn_'+name);
    expect(w.night.wood ?? 0).toBe(0);
    const bundle = w.getZone().objects.find(o => o.items?.some(i => i.id === 'wood'))!;
    expect(w.getActiveInteractPrompt()?.id).toBe(bundle.id);
    expect(w.tryInteract()).toBe(true);
    expect(w.night.wood).toBe(1);
    expect(start(name).night.flags[bundle.id]).toBeFalsy();
  });

  it('keeps the occupied cabin locked', () => {
    const w = start('hunter');
    expect(w.currentZoneId).toBe('fn_camp');
    expect(w.night.flags.hunter_invited).toBeFalsy();
    expect(w.getActiveInteractPrompt()?.id).toBe('fn_camp_enter');
    expect(w.tryInteract()).toBe(false);
    expect(w.transitionState).toBe('none');
  });

  it('spends collected wood only when lighting the abandoned cabin hearth', () => {
    const w = start('hearth');
    const piles = w.getZone().objects.filter(o => o.items?.some(i => i.id === 'wood'));
    expect(piles.filter(o => w.night.flags[o.id])).toHaveLength(2);
    expect(w.night.wood).toBe(2);
    expect(w.getActiveInteractPrompt()?.id).toBe('fn_woods_enter');
    expect(w.tryInteract()).toBe(true);
    const idle = new InputManager().sampleAndReset();
    for (let i=0; i<60; i++) w.step(1/60, idle);
    expect(w.currentZoneId).toBe('fn_woods_room');
    const room = w.getZone();
    const fire = room.objects.find(o => o.kind === 'hearth')!;
    expect(room.objects.some(o => o.kind === 'home')).toBe(true);
    w.enterZoneImmediate(room.id,fire.x,fire.z);
    expect(w.nearFire).toBe(false);
    expect(w.tryInteract()).toBe(true);
    expect(w.nearFire).toBe(true);
    expect(w.tryInteract()).toBe(true);
    expect(w.nearFire).toBe(false);
    expect(w.night.wood).toBe(1);
    expect(start('hearth').night.wood).toBe(2);
  });

  it.each(['works','cabin','clinic','stairs','siding'])('preserves the %s entrance', name => {
    const w = start(name);
    expect(w.getActiveInteractPrompt()?.kind).toBe('exit');
    expect(w.tryInteract()).toBe(true);
  });
});
