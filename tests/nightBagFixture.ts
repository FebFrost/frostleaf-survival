import { expect, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { InputManager } from '../src/engine/input';
import { mountNightBag } from '../src/firstNight/nightBag';
import type { FirstNightWorld } from '../src/firstNight/world';

// Node only. Dispatch capture handlers before the game's window listeners.
export type NightBagPanel = ReturnType<typeof panel>;
export function withNightBag(w: FirstNightWorld, run: (ui: NightBagPanel) => void) {
  try { run(panel(w)); } finally { vi.unstubAllGlobals(); }
}

function panel(w: FirstNightWorld) {
  vi.stubGlobal('localStorage',new MemoryStorage());
  const capture = new EventTarget(), bubble = new EventTarget();
  let detached = () => {};
  const pane = { scrollTop: 0, querySelector: () => null };
  const shell = {
    innerHTML: '', setAttribute() {}, focus() {},
    get isConnected() { return mounted; },
    querySelector: (s: string) => ['.bag-grid','.modal-body'].includes(s) ? pane : null,
    onclick: (_e: unknown) => {},
  };
  let mounted = false;
  const root = {
    replaceChildren() { mounted = true; },
    contains: (node: unknown) => mounted && node === shell,
  };
  vi.stubGlobal('window', {
    addEventListener(type: string, fn: EventListener, first: boolean) {
      (first === true ? capture : bubble).addEventListener(type, fn);
    },
    removeEventListener(type: string, fn: EventListener, first: boolean) {
      (first === true ? capture : bubble).removeEventListener(type, fn);
    },
  });
  vi.stubGlobal('document', Object.assign(new EventTarget(),{ createElement: () => shell, querySelector: () => null }));
  vi.stubGlobal('HTMLInputElement', class {});
  vi.stubGlobal('HTMLTextAreaElement', class {});
  vi.stubGlobal('MutationObserver', class {
    constructor(cb:()=>void) { detached=cb; }
    observe() {}
    disconnect() {}
  });
  const input = new InputManager();
  const canvas = Object.assign(new EventTarget(), { getBoundingClientRect: () => null });
  input.attach(canvas as unknown as HTMLCanvasElement);
  const close = () => {
    mounted = false;
    input.uiBlocked = false;
    detached();
  };
  input.onToggleInventory = () => {
    if (mounted) return close();
    mountNightBag(root as unknown as HTMLElement, w, close, () => false);
    input.uiBlocked = true;
  };
  function key(code: string, repeat = false) {
    const e = Object.assign(new Event('keydown', { cancelable: true }), { code, repeat });
    let stopped = false;
    e.stopImmediatePropagation = () => { stopped = true; Event.prototype.stopImmediatePropagation.call(e); };
    capture.dispatchEvent(e);
    if (!stopped) bubble.dispatchEvent(e);
    bubble.dispatchEvent(Object.assign(new Event('keyup'), { code }));
    return stopped && e.defaultPrevented;
  }
  function click(dataset: Record<string,string>, detail = 1) {
    let stopped = false;
    shell.onclick({target: {closest: () => ({dataset})}, detail, preventDefault(){}, stopPropagation() { stopped = true; }});
    expect(stopped).toBe(true);
  }
  key('Tab');
  expect(input.uiBlocked).toBe(true);
  return {key, click, input, html: () => shell.innerHTML, shell, close, blur:()=>bubble.dispatchEvent(new Event('blur'))};
}

