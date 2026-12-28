import { expect, it } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { settings } from '../src/engine/settings';
import { equippedGear, gearSlots } from '../src/firstNight/combat';
import { FirstNightWorld } from '../src/firstNight/world';
import { withNightBag } from './nightBagFixture';

function start() {
  const w = new FirstNightWorld(new MemoryStorage());
  w.inventory.addItem('grenade', 3);
  w.night.unreadItems = ['grenade'];
  return w;
}

it('opens grenades as weapons, with no inventory throw or input leakage', () => {
  const w = start();
  withNightBag(w, ui => {
    expect(ui.html().match(/data-gear="/g)).toHaveLength(4);
    expect(ui.html()).toContain('手榴弹 ×3，新获得');
    expect(ui.html()).not.toMatch(/投掷<\/button>|主手|副手/);
    ui.key('F3');
    ui.key('F4');
    ui.key('F2');
    ui.key('KeyQ');
    ui.key('KeyQ');
    expect(ui.html()).toContain('data-group="ammo" aria-label="弹药" aria-pressed="true"');
    expect(ui.html()).not.toContain('手榴弹');
    ui.click({group:'all'});
    ui.key('KeyE');
    expect(ui.html()).toContain('data-group="weapon" aria-label="武器" aria-pressed="true" data-unread');
    expect(ui.key('Enter')).toBe(true);
    expect(w.night.unreadItems).toEqual([]);
    ui.key('Enter', true);
    ui.key('NumpadEnter');
    ui.key('Space');
    ui.click({slot:'0'});
    ui.click({slot:'0'},2);
    expect(equippedGear(w)).toBeNull();
    ui.key('Digit4');
    expect(equippedGear(w)).toBe('grenade');
    expect(ui.html()).toMatch(/data-gear="4" aria-pressed="true"[^>]*>[^]*?<b>×3<\/b>/);
    ui.key('Enter');
    ui.key('Tab');
    expect(ui.input.uiBlocked).toBe(false);
    expect(w.inventory.getCount('grenade')).toBe(3);
    expect(w.projectiles).toHaveLength(0);
    expect(ui.input.sampleAndReset()).toMatchObject({
      leftHeld:false, leftClickJustPressed:false, grenadeJustPressed:false, weaponSlotJustPressed:null,
    });
    const idle = ui.input.sampleAndReset();
    w.step(1/60,{...idle,leftClickJustPressed:true,leftHeld:true});
    w.step(1/60,{...idle,leftHeld:true});
    expect(w.inventory.getCount('grenade')).toBe(2);
    expect(w.projectiles.filter(p=>p.kind==='grenade')).toHaveLength(1);
  });
});

it('moves, swaps, replaces and removes bindings while retaining all five items', () => {
  const w = start();
  w.night.weapons = ['axe','pistol','mp5','crowbar'];
  w.night.gearSlots = [null,null,null,null];
  withNightBag(w, ui => {
    ui.click({group:'weapon'});
    for (let i=0;i<4;i++) {
      ui.click({slot:String(i)});
      ui.click({gear:String(i+1)});
    }
    expect(gearSlots(w)).toEqual(w.night.weapons);
    ui.click({gear:'2'});
    expect(equippedGear(w)).toBe('pistol');
    ui.click({slot:'4'});
    ui.click({gear:'3'});
    expect(gearSlots(w)).toEqual(['axe','pistol','grenade','crowbar']);
    expect(ui.html().match(/data-slot="\d+"[^>]*aria-label="步枪 ×1"/g)).toHaveLength(1);
    ui.click({slot:'1'});
    ui.click({gear:'3'});
    expect(gearSlots(w)).toEqual(['axe','grenade','pistol','crowbar']);
    expect(equippedGear(w)).toBe('pistol');
    ui.click({release:'true'});
    expect(equippedGear(w)).toBeNull();
    expect(gearSlots(w)[2]).toBeNull();
    ui.key('ArrowLeft');
    ui.key('Digit3');
    expect(gearSlots(w)).toEqual([null,'grenade','axe','crowbar']);
    ui.key('Delete');
    expect(gearSlots(w)).toEqual([null,'grenade',null,'crowbar']);
    expect(w.night.weapons).toEqual(['axe','pistol','mp5','crowbar']);
    expect(w.inventory.getCount('grenade')).toBe(3);
    expect(w.projectiles).toHaveLength(0);
  });
});

it('respects rebound slot keys, ignores repeats and rejects a stale stack', () => {
  const w = start();
  withNightBag(w, ui => {
    try {
      expect(settings.bind('Digit2','KeyJ')).toBe('');
      ui.click({group:'weapon'});
      ui.key('Digit2');
      ui.key('KeyJ',true);
      expect(equippedGear(w)).toBeNull();
      ui.key('KeyJ');
      expect(gearSlots(w)).toEqual([null,'grenade',null,null]);
      expect(ui.html()).toContain('2 · J');
      w.inventory.consumeItem('grenade',3);
      ui.key('KeyJ');
      expect(ui.input.uiBlocked).toBe(true);
      expect(ui.html()).not.toContain('手榴弹');
      expect(gearSlots(w)).toEqual([null,null,null,null]);
      expect(w.projectiles).toHaveLength(0);
    } finally { settings.bind('Digit2','Digit2'); }
  });
});

it('keeps long slot keys accessible when the narrow rail shows numbers alone', () => {
  const w = start();
  withNightBag(w, ui => {
    try {
      expect(settings.bind('Space','KeyJ')).toBe('');
      expect(settings.bind('ShiftLeft','KeyK')).toBe('');
      expect(settings.bind('Digit3','ShiftLeft')).toBe('');
      expect(settings.bind('Digit4','Space')).toBe('');
      ui.click({slot:'0'});
      const html = ui.html();
      expect(html).toContain('<kbd>4<span class="long-key"> · Space</span></kbd>');
      expect(html).toContain('aria-label="4 号槽 · 装备手榴弹 · Space"');
      expect(html).toContain('title="装备手榴弹 · 4 · Space"');
      expect(html).toContain('<kbd>Shift</kbd><kbd>Space</kbd>装备');
      ui.key('Space');
      expect(gearSlots(w)).toEqual([null,null,null,'grenade']);
      ui.key('ShiftLeft');
      expect(gearSlots(w)).toEqual([null,null,'grenade',null]);
      expect(w.inventory.getCount('grenade')).toBe(3);
    } finally {
      settings.bind('Digit4','Digit4');
      settings.bind('Digit3','Digit3');
      settings.bind('ShiftLeft','ShiftLeft');
      settings.bind('Space','Space');
    }
  });
});

it('keeps the held slot accessible alongside a new stack and its narrow badge', () => {
  const w = start();
  w.night.gearSlots = [null,null,null,'grenade'];
  w.player.weaponSlot = 4;
  w.player.unarmed = false;
  withNightBag(w, ui => {
    expect(ui.html()).toContain('aria-label="手榴弹 ×3，新获得" aria-description="正在持用，4 号槽"');
    expect(ui.html()).toContain('<em class="bag-held"><span>持用 </span>4</em>');
    expect(ui.html()).toContain('data-gear="4" aria-pressed="true"');
    ui.click({slot:'0'});
    expect(ui.html()).not.toContain('新获得');
    expect(ui.html()).toContain('aria-description="正在持用，4 号槽"');
    expect(w.inventory.getCount('grenade')).toBe(3);
  });
});

it('uses food and medicine from Tab, keeps stacks and disables healing at full HP', () => {
  const w = start();
  w.player.hp = 50;
  w.night.food = 2;
  w.night.survival.hunger = 20;
  w.inventory.addItem('medicine',2);
  withNightBag(w, ui => {
    ui.click({group:'supply'});
    ui.click({act:'0'});
    expect(w.night.food).toBe(1);
    expect(w.night.survival.hunger).toBeGreaterThan(20);
    ui.key('ArrowRight');
    expect(ui.html()).toContain('治疗</button>');
    ui.key('Enter');
    expect(w.inventory.getCount('medicine')).toBe(1);
    expect(w.player.hp).toBe(w.player.maxHp);
    expect(ui.html()).toContain('disabled>');
    expect(ui.html()).toContain('生命已满');
    ui.key('Enter');
    ui.click({act:'0'});
    expect(w.inventory.getCount('medicine')).toBe(1);
    expect(w.projectiles).toHaveLength(0);
  });
});

it('persists the equipped stack and read state without throwing', () => {
  const w = start();
  withNightBag(w, ui => {
    ui.key('Digit1');
    ui.key('KeyI');
    expect(ui.input.uiBlocked).toBe(false);
  });
  expect(w.saveManual('manual')).toBe(true);
  expect(w.continueGame('manual')).toBe(true);
  withNightBag(w, ui => {
    expect(ui.html()).toContain('aria-label="手榴弹 ×3"');
    expect(ui.html()).toContain('data-gear="1" aria-pressed="true"');
    expect(w.projectiles).toHaveLength(0);
    ui.key('Tab');
    expect(w.inventory.getCount('grenade')).toBe(3);
  });
});
