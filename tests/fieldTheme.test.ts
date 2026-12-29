import { afterEach, expect, it, vi } from 'vitest';
import type { FieldSkin } from '../src/ui/field/theme';

vi.mock('../src/ui/field/upper.css?inline', () => ({ default: 'upper' }));
vi.mock('../src/ui/field/messages.css?inline', () => ({ default: 'messages' }));
vi.mock('../src/ui/field/pause.css?inline', () => ({ default: 'pause' }));
vi.mock('../src/ui/field/surfaces.css?inline', () => ({ default: 'surfaces' }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const key = 'frostleaf.field-skin.v1';
async function fixture(search = '', saved?: string) {
  const values = new Map([['unrelated', 'untouched']]);
  if (saved) values.set(key, saved);
  const localStorage = {
    getItem: vi.fn((k: string) => values.get(k) ?? null),
    setItem: vi.fn((k: string, v: string) => { values.set(k, v); }),
    removeItem: vi.fn((k: string) => { values.delete(k); }),
  };
  const attributes = new Map<string,string>();
  const root = { setAttribute: attributes.set.bind(attributes), removeAttribute: attributes.delete.bind(attributes) };
  const appendChild = vi.fn();
  const win = Object.assign(new EventTarget(), { localStorage });
  const listen = vi.spyOn(win, 'addEventListener');
  vi.stubGlobal('window', win);
  vi.stubGlobal('location', { search });
  vi.stubGlobal('document', { documentElement:root, head:{ appendChild }, createElement:vi.fn(() => ({})) });
  const notify = (newValue: string|null, name: string|null = key, storageArea: object = localStorage) =>
    win.dispatchEvent(Object.assign(new Event('storage'), { key:name, newValue, storageArea }));
  const theme = await import('../src/ui/field/theme');
  return { ...theme, localStorage, values, appendChild, listen, notify, current:() => attributes.get('data-field-skin') };
}

it('imports CSS as inert text and keeps the sample page unmounted even on explicit writes', async () => {
  const f = await fixture();
  expect(f.fieldCSS).toBe('upper\nmessages\npause\nsurfaces');
  expect(f.localStorage.getItem).not.toHaveBeenCalled();
  expect(f.values.size).toBe(1);
  expect(f.readFieldSkin()).toBe('base');
  expect(f.applyFieldSkin('E')).toBe(true);
  expect(f.values.get(key)).toBe('E');
  expect(f.getActiveFieldSkin()).toBe('base');
  expect(f.current()).toBeUndefined();
  expect(f.appendChild).not.toHaveBeenCalled();
  expect(f.listen).not.toHaveBeenCalled();
});

it('mounts one stylesheet and listener, supports explicit choices and deletes only its own key', async () => {
  const f = await fixture();
  f.mountFieldSkin();
  f.mountFieldSkin();
  expect(f.appendChild).toHaveBeenCalledExactlyOnceWith({ id:'field-skin-css', textContent:f.fieldCSS });
  expect(f.listen).toHaveBeenCalledExactlyOnceWith('storage', expect.any(Function));
  expect(f.current()).toBeUndefined();
  for (const skin of ['A','C','E'] as const) {
    expect(f.applyFieldSkin(skin)).toBe(true);
    expect(f.readFieldSkin()).toBe(skin);
    expect(f.current()).toBe(skin);
    expect(f.getActiveFieldSkin()).toBe(skin);
  }
  expect(f.applyFieldSkin('base')).toBe(true);
  expect(f.getActiveFieldSkin()).toBe('base');
  expect(f.current()).toBeUndefined();
  expect([...f.values]).toEqual([['unrelated','untouched']]);
  expect(f.localStorage.getItem.mock.calls.every(([k]) => k === key)).toBe(true);
});

it.each(['A','C','E','base'])('honours temporary %s even across storage events and local changes', async skin => {
  const f = await fixture('?other=1&ui='+skin,'C');
  f.mountFieldSkin();
  const expected = skin === 'base' ? undefined : skin;
  expect(f.getActiveFieldSkin()).toBe(skin);
  expect(f.current()).toBe(expected);
  expect(f.readFieldSkin()).toBe('C');
  expect(f.localStorage.setItem).not.toHaveBeenCalled();
  expect(f.localStorage.removeItem).not.toHaveBeenCalled();
  f.notify('A');
  f.notify(null,null);
  expect(f.applyFieldSkin('E')).toBe(true);
  expect(f.readFieldSkin()).toBe('E');
  expect(f.getActiveFieldSkin()).toBe(skin);
  expect(f.current()).toBe(expected);
});

it.each(['B','D','a',' E','','E&ui=E','base&ui=A','C&ui=bad','<style>'])('rejects invalid or duplicate ui=%s', async value => {
  const f = await fixture('?ui='+value,'A');
  f.mountFieldSkin();
  expect(f.current()).toBe('A');
  expect(f.applyFieldSkin(value as FieldSkin)).toBe(false);
  expect(f.values.get(key)).toBe('A');
  f.notify('E');
  expect(f.current()).toBe('E');
});

it('syncs only local preferences, including removal and clear', async () => {
  const f = await fixture('', 'D');
  f.mountFieldSkin();
  expect(f.readFieldSkin()).toBe('base');
  expect(f.current()).toBeUndefined();
  f.notify('C');
  f.notify(null,'unrelated');
  f.notify('E',key,{});
  expect(f.current()).toBe('C');
  expect(f.getActiveFieldSkin()).toBe('C');
  f.notify(null);
  expect(f.getActiveFieldSkin()).toBe('base');
  expect(f.current()).toBeUndefined();
  f.notify('A');
  f.notify(null,null);
  expect(f.getActiveFieldSkin()).toBe('base');
  expect(f.current()).toBeUndefined();
  expect(f.localStorage.setItem).not.toHaveBeenCalled();
});

it('leaves the mounted selection unchanged on failed writes and reports failure', async () => {
  const f = await fixture('', 'A');
  f.mountFieldSkin();
  Object.defineProperty(window, 'localStorage', { get() { throw Error('denied'); } });
  expect(f.applyFieldSkin('E')).toBe(false);
  expect(f.applyFieldSkin('base')).toBe(false);
  expect(f.readFieldSkin()).toBe('base');
  expect(f.current()).toBe('A');
  expect(f.getActiveFieldSkin()).toBe('A');
});

it('serves the mounted skin to render frames without touching DOM or storage', async () => {
  const f = await fixture('', 'C');
  expect(f.getActiveFieldSkin()).toBe('base');
  f.mountFieldSkin();
  f.localStorage.getItem.mockClear();
  const readRoot = vi.fn(() => { throw Error('unexpected DOM read'); });
  Object.defineProperty(document, 'documentElement', { get:readRoot });
  for (let i=0; i<120; i++) expect(f.getActiveFieldSkin()).toBe('C');
  expect(readRoot).not.toHaveBeenCalled();
  expect(f.localStorage.getItem).not.toHaveBeenCalled();
});

it('tolerates missing DOM and partial game fixtures', async () => {
  const f = await import('../src/ui/field/theme');
  expect(f.mountFieldSkin).not.toThrow();
  vi.stubGlobal('document', { documentElement:{} });
  vi.stubGlobal('window', {});
  expect(f.mountFieldSkin).not.toThrow();
});
