import { afterEach, describe, expect, it, vi } from 'vitest';
import { actionIds, dialogueHints, GameSettings, keyHints, settings } from '../src/engine/settings';

afterEach(() => {
  vi.unstubAllGlobals();
  settings.resetKeys();
});

describe('local game settings', () => {
  it('rejects conflicts and fixed shortcuts without losing the original binding', () => {
    const config = new GameSettings();
    expect(config.bind('KeyE', 'KeyM')).toContain('地图');
    for (const code of ['Tab', 'Escape', 'F1', 'ArrowUp', 'ControlLeft', 'ShiftRight'])
      expect(config.bind('KeyE', code)).not.toBe('');
    expect(config.resolve('KeyE')).toBe('KeyE');
    expect(config.resolve('ShiftRight')).toBe('ShiftLeft');
  });

  it('frees old keys, renders prompts once, and restores all defaults', () => {
    expect(settings.bind('KeyE', 'KeyG')).toBe('');
    expect(settings.resolve('KeyE')).toBe('');
    expect(settings.bind('Digit4', 'KeyE')).toBe('');
    expect(settings.resolve('KeyE')).toBe('Digit4');
    expect(keyHints('[E] 用撬棍 [4] 撬开')).toBe('[G] 用撬棍 [E] 撬开');
    settings.resetKeys();
    for (const id of actionIds) expect(settings.resolve(id)).toBe(id);
  });

  it('updates crowbar titles and NPC controls once without editing story codes', () => {
    settings.bind('KeyE', 'KeyG');
    settings.bind('Digit4', 'KeyE');
    settings.bind('KeyW', 'KeyY');
    settings.bind('KeyS', 'KeyW');
    settings.bind('Space', 'KeyS');
    expect(keyHints('松动的木栈板（需撬棍 [4]）')).toBe('松动的木栈板（需撬棍 [E]）');
    expect(keyHints('霜冻松林 [L1]')).toBe('霜冻松林 [L1]');
    expect(dialogueHints('用 W/S 走位，Space 起跳！1F 记录 [4]，密码 0426。'))
      .toBe('用 Y/W 走位，S 起跳！1F 记录 [4]，密码 0426。');
  });

  it('keeps audio preferences across sessions and key resets without touching saves', () => {
    const store = new Map([['save', 'old game']]);
    vi.stubGlobal('localStorage', { getItem: store.get.bind(store), setItem: store.set.bind(store) });
    const first = new GameSettings();
    first.volume = { master: 65, effects: 0, music: 31 };
    first.muted = true;
    first.bind('KeyM', 'KeyB');
    const next = new GameSettings();
    expect(next.label('KeyM')).toBe('B');
    next.resetKeys();
    expect(new GameSettings()).toMatchObject({ volume: first.volume, muted: true });
    expect(store.get('save')).toBe('old game');
    expect(store.size).toBe(2);
  });

  it('recovers from invalid storage, duplicate keys and blocked writes', () => {
    vi.stubGlobal('localStorage', { getItem: () => '{' });
    expect(new GameSettings().label('KeyA')).toBe('A');
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({
      keys: { KeyE: 'KeyW' }, volume: { master: -2, music: 777, effects: 'loud' },
    }) });
    const config = new GameSettings();
    expect(config.label('KeyE')).toBe('E');
    expect(config.volume).toEqual({ master: 0, effects: 100, music: 100 });
    config.bind('KeyE', 'KeyG');
    expect(config.saved).toBe(false);
    expect(config.resolve('KeyG')).toBe('KeyE');
  });
});
