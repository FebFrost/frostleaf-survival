import { afterEach, describe, expect, it, vi } from 'vitest';

const fsModule = 'node:fs';
const { readFileSync } = await import(fsModule);
const source: string = readFileSync(new URL('../scripts/preview-updates/client.mjs', import.meta.url), 'utf8');
// Run the exact native client with an injected module URL and offline platform stubs.
const boot = new Function('window', 'document', 'navigator', 'fetch', 'url',
  source.replace('import.meta.url', 'url'));
const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

class Container {
  append = vi.fn((host: { parentNode: Container }) => { host.parentNode = this; });
}

function fixture() {
  vi.useFakeTimers();
  const page = new Container();
  const controls = new Map<string, { hidden: boolean; textContent: string; setAttribute: ReturnType<typeof vi.fn>; onclick?: (event: { isTrusted:boolean }) => void }>();
  const root = Object.assign(new EventTarget(), {
    innerHTML: '',
    querySelector(selector: string) {
      const tag = selector === 'section' ? /<section[^>]*>/ : new RegExp('<button[^>]*id="' + selector.slice(1) + '"[^>]*>');
      const element = { hidden: /\bhidden\b/.test(this.innerHTML.match(tag)![0]), textContent: '', setAttribute: vi.fn() };
      controls.set(selector, element);
      return element;
    },
  });
  const document = Object.assign(new EventTarget(), {
    hidden: false, documentElement: page, fullscreenElement: null as Container | null,
    createElement: vi.fn(() => ({ attachShadow: () => root })),
  });
  const reload = vi.fn();
  const window = Object.assign(new EventTarget(), { location: { reload } });
  const navigator = { onLine: true };
  const response = (revision: unknown) => ({ ok: true, json: async () => ({ revision }) });
  const fetch = vi.fn(async (_url: string, _options: RequestInit) => response('v1'));
  const install = (version = 'v1') =>
    boot(window, document, navigator, fetch, 'https://preview.invalid/__frostleaf_updates/client.js?revision=' + version);
  function visible(value: boolean) {
    document.hidden = !value;
    document.dispatchEvent(new Event('visibilitychange'));
  }
  function online(value: boolean) {
    navigator.onLine = value;
    window.dispatchEvent(new Event(value ? 'online' : 'offline'));
  }
  const click = (selector: string, isTrusted = true) => controls.get(selector)!.onclick!({ isTrusted });
  return { install, page, window, document, root, fetch, visible, online, reload, response, click, controls };
}

afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); });

describe('dev resource update notification', () => {
  it('detects changes before the first poll, installs once and waits for an explicit refresh', async () => {
    const f = fixture();
    f.fetch.mockResolvedValue(f.response('v2'));
    f.install();
    f.install('v2');
    await tick();
    expect(f.fetch).toHaveBeenCalledTimes(1);
    expect(f.fetch).toHaveBeenCalledWith('/__frostleaf_updates/revision', expect.objectContaining({cache:'no-store'}));
    expect(f.root.innerHTML).toContain('有资源更新');
    expect(f.root.innerHTML).toContain('先保存当前进度');
    expect(f.page.append).toHaveBeenCalledOnce();
    f.click('#open');
    expect(f.controls.get('section')?.hidden).toBe(false);
    f.click('#later');
    expect(f.controls.get('#open')?.textContent).toBe('↻ 更新');
    f.fetch.mockResolvedValue(f.response('v3'));
    f.window.dispatchEvent(new Event('blur'));
    f.visible(false);
    f.visible(true);
    await tick(12000);
    expect(f.document.createElement).toHaveBeenCalledOnce();
    expect(f.controls.get('section')?.hidden).toBe(true);
    expect(f.controls.get('#open')?.hidden).toBe(false);
    f.click('#open');
    expect(f.controls.get('section')?.hidden).toBe(false);
    f.click('#refresh', false);
    expect(f.reload).not.toHaveBeenCalled();
    f.click('#refresh');
    f.click('#refresh');
    expect(f.reload).toHaveBeenCalledOnce();
  });

  it('keeps refresh hidden and entirely below the stationary trigger, including repeated clicks', async () => {
    const f = fixture();
    f.install('older');
    await tick();
    expect(f.root.innerHTML).toMatch(/id="open"[^>]*>↻ 有资源更新<\/button>/);
    expect(f.root.innerHTML).toMatch(/section\s*\{\s*position: absolute; right: 0; top: calc\(100% \+ 6px\)/);
    expect(f.controls.get('section')?.hidden).toBe(true);
    f.click('#refresh');
    for (const expanded of [true,false,true,false]) {
      f.click('#open');
      expect(f.controls.get('#open')?.hidden).toBe(false);
      expect(f.controls.get('#open')?.setAttribute).toHaveBeenLastCalledWith('aria-expanded', String(expanded));
      expect(f.controls.get('section')?.hidden).toBe(!expanded);
    }
    expect(f.reload).not.toHaveBeenCalled();
  });

  it('keeps the trigger outside a native modal whose children are cleared on close', async () => {
    const f = fixture();
    const modal = Object.assign(new Container(), { open:true, close:vi.fn(), replaceChildren:vi.fn() });
    Object.assign(f.document, { activeElement:modal, querySelector:() => modal });
    f.install('older');
    await tick();
    expect(modal.close).not.toHaveBeenCalled();
    expect(modal.append).not.toHaveBeenCalled();
    const host = f.page.append.mock.calls[0][0];
    modal.open = false;
    modal.replaceChildren();
    expect(host.parentNode).toBe(f.page);
    expect(f.controls.get('#open')?.hidden).toBe(false);
    f.click('#open');
    expect(f.controls.get('section')?.hidden).toBe(false);
    expect(f.reload).not.toHaveBeenCalled();
  });

  it('stays quiet while unchanged, hidden, offline, disconnected or receiving invalid responses', async () => {
    const f = fixture();
    f.install();
    await tick();
    f.visible(false);
    await tick(20000);
    expect(f.fetch).toHaveBeenCalledOnce();
    f.online(false);
    f.visible(true);
    await tick(9000);
    expect(f.fetch).toHaveBeenCalledOnce();
    f.fetch.mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce({ ...f.response('v2'), ok:false })
      .mockResolvedValueOnce(f.response(null))
      .mockResolvedValue(f.response('v2'));
    f.online(true);
    await tick(8000);
    expect(f.fetch).toHaveBeenCalledTimes(4);
    expect(f.page.append).not.toHaveBeenCalled();
    await tick(4000);
    expect(f.page.append).toHaveBeenCalledOnce();
    expect(f.reload).not.toHaveBeenCalled();
  });

  it('ignores a response received while hidden and checks immediately on return', async () => {
    const f = fixture();
    f.install('older');
    expect(f.fetch).toHaveBeenCalledOnce();
    f.visible(false);
    await tick(12000);
    expect(f.fetch).toHaveBeenCalledOnce();
    expect(f.page.append).not.toHaveBeenCalled();
    f.visible(true);
    await tick();
    expect(f.fetch).toHaveBeenCalledTimes(2);
    expect(f.page.append).toHaveBeenCalledOnce();
    expect(f.reload).not.toHaveBeenCalled();
  });

  it('coalesces resume events and recovers from stalled requests without overlap', async () => {
    const f = fixture();
    f.fetch.mockImplementationOnce((_url, options) => new Promise((_, reject) => {
      options.signal!.addEventListener('abort', () => reject(new Error('timeout')));
    })).mockResolvedValue(f.response('v2'));
    f.install();
    f.visible(false);
    f.visible(true);
    f.online(true);
    await tick(7999);
    expect(f.fetch).toHaveBeenCalledOnce();
    await tick(10);
    expect(f.fetch).toHaveBeenCalledTimes(2);
    expect(f.page.append).toHaveBeenCalledOnce();
    expect(f.reload).not.toHaveBeenCalled();
  });

  it('reparents the same notice in fullscreen and lets game release events through', async () => {
    const f = fixture();
    f.install('older');
    await tick();
    f.click('#open');
    expect(f.controls.get('section')?.hidden).toBe(false);
    f.click('#later');
    expect(f.controls.get('#open')?.textContent).toBe('↻ 更新');
    const stage = new Container();
    f.document.fullscreenElement = stage;
    f.document.dispatchEvent(new Event('fullscreenchange'));
    expect(stage.append).toHaveBeenCalledWith(f.page.append.mock.calls[0][0]);
    f.document.fullscreenElement = null;
    f.document.dispatchEvent(new Event('fullscreenchange'));
    expect(f.page.append).toHaveBeenCalledTimes(2);
    expect(f.controls.get('section')?.hidden).toBe(true);
    for (const type of ['pointerdown', 'mousedown', 'click', 'wheel', 'keydown', 'mouseup', 'keyup']) {
      const event = Object.assign(new Event(type, {cancelable:true}), { key:'Enter', repeat:true });
      const stop = vi.spyOn(event, 'stopPropagation');
      f.root.dispatchEvent(event);
      expect(stop).toHaveBeenCalledTimes(type.endsWith('up') ? 0 : 1);
      expect(event.defaultPrevented).toBe(type === 'mousedown' || type === 'keydown');
    }
    expect(f.reload).not.toHaveBeenCalled();
  });
});
