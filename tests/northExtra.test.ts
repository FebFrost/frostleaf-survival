import { describe, expect, it } from 'vitest';
import { applyDamageToMonster, createMonster, MONSTER_SPECS } from '../src/core/monster';
import { northInfected, type NorthInfected } from '../src/core/northExtra';
import { MemoryStorage } from '../src/core/save';
import { GameWorld } from '../src/core/world';

const fresh = () => new GameWorld(new MemoryStorage());

function reload(w: GameWorld) {
  expect(w.saveToSlot(1)).toBe(true);
  expect(w.loadFromSlot(1)).toBe(true);
}

function talk(w: GameWorld, zone: string, kind: string) {
  const spawn = w.getZone(zone).initialSpawns.find(s => s.kind === kind)!;
  w.enterZoneImmediate(zone, spawn.x, spawn.z);
  expect(w.getActiveInteractPrompt()?.kind).toBe('npc');
  expect(w.tryInteract()).toBe(true);
  const event = w.drainEvents().find(e => e.type === 'dialogue');
  expect(event?.payload?.speaker).toBe(MONSTER_SPECS[spawn.kind].name);
  return event?.payload?.text;
}

describe('North visitors', () => {
  it.each([
    ['base_1f', 'worker', 'medicine', 1],
    ['base_2f', 'quilter', 'material', 4],
  ] as const)('keeps %s aid available on full bags and records a successful claim once', (zone, kind, item, count) => {
    const w = fresh();
    w.inventory.slots.fill({ id: 'protective_vest', count: 1 });
    expect(talk(w, zone, kind)).toContain('空间不足');
    expect(w.inventory.getCount(item)).toBe(0);
    reload(w);
    w.inventory.slots[0] = null;
    expect(talk(w, zone, kind)).toContain('获得补给');
    expect(w.inventory.getCount(item)).toBe(count);
    reload(w);
    w.enterZoneImmediate('frost_forest', 210);
    expect(talk(w, zone, kind)).not.toContain('获得补给');
    expect(w.inventory.getCount(item)).toBe(count);
    expect(w.getRuntime().monsters.find(m => m.kind === kind)?.gifted).toBe(true);
  });

  it('uses unique gift ids and independent ledgers', () => {
    const w = fresh();
    const ids = ['base_exterior', 'frost_forest', 'base_1f', 'base_2f']
      .map(zone => w.getZone(zone).initialSpawns.find(s => s.neutral)?.giftId);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(4);
    talk(w, 'base_1f', 'worker');
    reload(w);
    expect(talk(w, 'base_2f', 'quilter')).toContain('获得补给');
    expect(talk(w, 'base_1f', 'worker')).not.toContain('获得补给');
  });

  it('follows roof and notebook progress across saves', () => {
    const w = fresh();
    const ask = () => talk(w, 'base_roof', 'traveller');
    expect(ask()).toContain('撬棍');
    w.getRuntime().lootedNodes.roof_floorboard = true;
    expect(ask()).toContain('村屋');
    w.getRuntime('village_house').lootedNodes.house_lore_bunker = true;
    reload(w);
    expect(ask()).toContain('黑冰');
  });

  it.each([
    [undefined, '编组场'],
    ['carriage', '重症车厢'],
    ['shelters', '三座候车亭'],
  ] as const)('prioritizes the recovered box and then the saved White Line outcome (%s)', (route, reply) => {
    const w = fresh();
    if (route) {
      w.getRuntime('base_roof').lootedNodes.roof_floorboard = true;
      w.getRuntime('village_house').lootedNodes.house_lore_bunker = true;
    }
    w.enterZoneImmediate('underground_bunker', 1620, 568, 92);
    expect(w.tryUnlockSafe('bunker_vault_safe', '7392')).toBe(true);
    w.rail.route = route;
    reload(w);
    const pending = talk(w, 'base_roof', 'traveller');
    expect(pending).toContain('1F 的作战任务板交付');
    expect(pending).not.toContain('黑冰');
    expect(w.submitOrClaimQuest('main_blackbox')).toBe(true);
    reload(w);
    const delivered = talk(w, 'base_roof', 'traveller');
    expect(delivered).toContain('黑匣子交上去了');
    expect(delivered).toContain(reply);
    expect(delivered).not.toMatch(/黑冰|任务板交付/);
  });
});

function attack(kind: NorthInfected, distance: number) {
  const w = fresh();
  w.enterZoneImmediate('desolate_highway', 600 + distance, 585);
  const m = createMonster(kind, 600, 585);
  w.getRuntime().monsters = [m];
  const p = w.player;
  p.invulnTimer = 0;
  const hp = p.hp;
  const tick = (frames: number) => {
    for (let i = 0; i < frames; i++) w['updateMonsters'](1 / 60);
  };
  tick(1);
  expect(m.state).toBe('windup');
  return { m, p, hp, tick };
}

describe('North infected', () => {
  it('counts the three permanent encounters and an ordinary infected towards the existing quest', () => {
    const w = fresh();
    const id = 'side_clear_infected';
    expect(w.acceptQuest(id)).toBe(true);
    for (const [zone, kind] of [
      ['village_house', 'miner'], ['underground_bunker', 'blackice'],
      ['abandoned_hospital', 'mask'], ['frost_forest', 'zombie'],
    ] as const) {
      w.enterZoneImmediate(zone, 210);
      const m = w.getRuntime().monsters.find(v => v.kind === kind)!;
      expect(m.neutral).toBe(false);
      expect(applyDamageToMonster(m, 9999, 1, 0)).toBe(true);
      w['handleMonsterDeath'](m);
      expect(w.killCounts[kind]).toBe(1);
    }
    expect(w.quests[id]).toMatchObject({ status: 'done', count: 4 });
  });

  it.each(northInfected)('allows a depth dodge during %s windup', kind => {
    const { p, hp, tick } = attack(kind, 64);
    p.z += 64;
    tick(60);
    expect(p.hp).toBe(hp);
  });

  it.each(northInfected)('lands one %s hit on a stationary target', kind => {
    const { m, p, hp, tick } = attack(kind, kind === 'mask' ? 123 : 64);
    tick(60);
    expect(p.hp).toBe(hp - m.damage);
  });

  it('locks the miner to the lit side', () => {
    const { p, hp, tick } = attack('miner', 50);
    p.x = 560;
    tick(40);
    expect(p.hp).toBe(hp);
  });

  it('does not start a ground strike outside the ellipse or on a raised target', () => {
    const w = fresh();
    w.enterZoneImmediate('desolate_highway', 690, 617);
    const m = createMonster('blackice', 600, 585);
    w.getRuntime().monsters = [m];
    w['updateMonsters'](1 / 60);
    expect(m.state).not.toBe('windup');
    w.player.x = m.x + 40;
    w.player.z = m.z;
    w.player.alt = 35;
    w['updateMonsters'](1 / 60);
    expect(m.state).not.toBe('windup');
  });

  it('lets a jump evade the ground shock and hits behind the ice carrier', () => {
    for (const alt of [0, 30]) {
      const { m, p, hp, tick } = attack('blackice', 50);
      p.x = 560;
      p.alt = alt;
      tick(56);
      expect(p.hp).toBe(alt ? hp : hp - m.damage);
    }
  });

  it('caps the mask lunge at the original target and stops it on stagger', () => {
    const { m, p, tick } = attack('mask', 120);
    p.x = 920;
    tick(31);
    expect(m.x).toBeCloseTo(688);
    const second = attack('mask', 120);
    second.tick(17);
    const x = second.m.x;
    applyDamageToMonster(second.m, 1, 1, 0);
    second.tick(8);
    expect(second.m.x).toBe(x);
    expect(second.p.hp).toBe(second.hp);
  });
});
