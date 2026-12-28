import { expect, it } from 'vitest';
import { GameWorld } from '../src/core/world';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { FirstNightWorld } from '../src/firstNight/world';
import { assignGear } from '../src/firstNight/combat';

const idle = new InputManager().sampleAndReset();

for (const mode of ['prototype', 'night'] as const) {
  it.each([20, 60, 120])(`${mode} latches a quick tap and a held click exactly once at %i Hz`, hz => {
    const w = mode === 'night' ? new FirstNightWorld(new MemoryStorage()) : new GameWorld(new MemoryStorage());
    const p = w.player;
    if (w instanceof FirstNightWorld) {
      w.night.weapons.push('pistol', 'mp5');
      assignGear(w,2,'pistol');
      assignGear(w,3,'mp5');
      p.mags.pistol = 8;
    }
    const frame = (patch: Partial<typeof idle> = {}) => w.step(1/hz, { ...idle, ...patch });
    const click = { rightClickJustPressed: true, rightHeld: false };
    frame({weaponSlotJustPressed:2});
    frame(click);
    expect(p.aiming).toBe(true);
    const initial = p.crosshairSpread;
    for(let i=0;i<hz;i++) frame({moveX:1});
    expect(p.crosshairSpread).toBeLessThan(initial);
    expect(p.crosshairSpread).toBeCloseTo(w.getEquippedWeapon().spreadMin!);
    expect(p.aiming).toBe(true);
    frame({leftClickJustPressed:true});
    expect(p.mags.pistol).toBe(7);
    expect(p.aiming).toBe(true);
    frame(click);
    expect(p.aiming).toBe(false);
    frame({...click,rightHeld:true});
    for(let i=0;i<hz;i++) frame({rightHeld:true});
    frame();
    expect(p.aiming).toBe(true);
    frame({weaponSlotJustPressed:3});
    expect(p.aiming).toBe(true);
    expect(p.crosshairSpread).toBeGreaterThan(w.getEquippedWeapon().spreadMin!);
    frame({sprintJustPressed:true,sprintHeld:true});
    expect(p.aiming).toBe(false);
    frame(click);
    frame({weaponSlotJustPressed:1});
    expect(p.aiming).toBe(false);
  });
}
