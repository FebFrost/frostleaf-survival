export const actions = {
  KeyW: '向上', KeyS: '向下', KeyA: '向左', KeyD: '向右',
  ShiftLeft: '疾跑', Space: '跳跃', KeyC: '下落辅助', KeyE: '交互',
  KeyR: '装弹', KeyQ: '手榴弹', KeyH: '急救包', KeyF: '手电',
  Digit1: '武器 1', Digit2: '武器 2', Digit3: '武器 3', Digit4: '武器 4',
  KeyV: '换装', KeyI: '背包 / 存档', KeyM: '地图',
};
export type Action = keyof typeof actions;
export const actionIds = Object.keys(actions) as Action[];
export const channels = { master: '主音量', effects: '音效与环境', music: '背景音乐' };
export type Channel = keyof typeof channels;
const storageKey = 'frostleaf.settings.v1';
const allowed = /^(Key[A-Z]|Digit[0-9]|Space|ShiftLeft|Minus|Equal|Comma|Period|Slash|Semicolon|Quote|BracketLeft|BracketRight|Backquote|Backslash)$/;
const symbols: Record<string, string> = {
  ShiftLeft: 'Shift', Minus: '-', Equal: '=', Comma: ',', Period: '.', Slash: '/',
  Semicolon: '；', Quote: '＇', BracketLeft: '［', BracketRight: '］', Backquote: '｀', Backslash: '＼',
};

export class GameSettings {
  volume = { master: 100, effects: 100, music: 100 };
  muted = false;
  saved = true;
  // Entry-specific, never persisted. The bag still resolves Q/E for category navigation.
  backpackOnly = false;
  private keys: Partial<Record<Action, string>> = {};

  get bindableActions() {
    return this.backpackOnly ? actionIds.filter(id => id !== 'KeyQ' && id !== 'KeyH') : actionIds;
  }

  constructor() {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
      for (const channel of Object.keys(channels) as Channel[]) {
        const n = data?.volume?.[channel];
        if (Number.isFinite(n)) this.volume[channel] = Math.max(0, Math.min(100, Math.round(n)));
      }
      this.muted = data?.muted === true;
      // A partial or corrupt mapping must never leave an action unreachable.
      const codes = actionIds.map(id => data?.keys?.[id] ?? id);
      if (codes.every(code => typeof code === 'string' && allowed.test(code)) && new Set(codes).size === codes.length)
        actionIds.forEach((id, i) => this.keys[id] = codes[i]);
    } catch { /* Defaults also work without browser storage. */ }
  }

  save() {
    try {
      const { keys, volume, muted } = this;
      localStorage.setItem(storageKey, JSON.stringify({ keys, volume, muted }));
      this.saved = true;
    } catch { this.saved = false; }
  }

  label(id: Action) {
    const code = this.keys[id] ?? id;
    return symbols[code] ?? code.replace(/^(Key|Digit)/, '');
  }

  resolve(code: string) {
    const key = code === 'ShiftRight' ? 'ShiftLeft' : code;
    if (!allowed.test(key)) return key;
    return actionIds.find(id => (this.keys[id] ?? id) === key) ?? '';
  }

  bind(id: Action, code: string): string {
    const available = this.bindableActions;
    if (!available.includes(id)) return '该操作在当前旅程中不可绑定';
    if (code === 'ShiftRight') code = 'ShiftLeft';
    if (!allowed.test(code)) return '请使用字母、数字、标点、Shift 或空格';
    const owner = this.resolve(code) as Action;
    if (owner && !available.includes(owner)) return '该键已由原型旅程保留，请换一个键';
    if (owner && owner !== id) return '已用于「' + actions[owner] + '」，请换一个键';
    this.keys[id] = code;
    this.save();
    return '';
  }

  resetKeys() {
    if (!this.backpackOnly) this.keys = {};
    else {
      // Preserve prototype-only bindings, even when they occupy another action's default.
      const available = this.bindableActions;
      for (const id of available) {
        const owner = this.resolve(id) as Action;
        if (owner === id || (owner && !available.includes(owner))) continue;
        if (owner) this.keys[owner] = this.keys[id] ?? id;
        delete this.keys[id];
      }
    }
    this.save();
  }
}

export const settings = new GameSettings();
export const keyLabel = (id: Action) => settings.label(id);
export const movementKeys = () => (['KeyW', 'KeyA', 'KeyS', 'KeyD'] as const).map(keyLabel).join('');
export const weaponKeys = () => (['Digit1', 'Digit2', 'Digit3', 'Digit4'] as const).map(keyLabel).join(' / ');
// Dialogue may include codes and story references in brackets. Only translate control cues.
export function dialogueHints(text: string) {
  return text.replace(/\bW\/S\b|\bSpace(?=\s*起跳)/g, token =>
    token === 'W/S' ? keyLabel('KeyW') + '/' + keyLabel('KeyS') : keyLabel('Space'));
}

export function keyHints(text: string) {
  return text.replace(/\[([A-Z0-9])\]|按 ([HQ]) 键|WASD|Space/g, (match, key, item) => {
    if (match === 'WASD') return movementKeys();
    if (match === 'Space') return keyLabel('Space');
    if (item) return '按 ' + keyLabel(('Key' + item) as Action) + ' 键';
    const id = ((/\d/.test(key) ? 'Digit' : 'Key') + key) as Action;
    return id in actions ? '[' + keyLabel(id) + ']' : match;
  });
}
