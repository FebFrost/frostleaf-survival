import { afterEach, expect, it, vi } from 'vitest';
import type { FieldPart, FieldSkin } from '../src/ui/field/theme';

vi.mock('../src/ui/field/upper.css?inline', () => ({ default: 'upper' }));
vi.mock('../src/ui/field/messages.css?inline', () => ({ default: 'messages' }));
vi.mock('../src/ui/field/pause.css?inline', () => ({ default: 'pause' }));
vi.mock('../src/ui/field/surfaces.css?inline', () => ({ default: 'surfaces' }));
vi.mock('../src/ui/field/records.css?inline', () => ({ default: 'records' }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const key = 'frostleaf.field-skin.v1';
const release='mix1-EECAAAECC0AEEEEACAAEEEEEE';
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
  return { ...theme, localStorage, values, appendChild, listen, notify, attributes, current:() => attributes.get('data-field-skin') };
}

it('imports CSS as inert text and keeps the sample page unmounted even on explicit writes', async () => {
  const f = await fixture();
  expect(f.fieldCSS).toBe('upper\nmessages\npause\nsurfaces\nrecords');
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

it('installs the exact release plan on DOM and Pixi without writing a preference',async()=>{
  const f=await fixture();
  f.mountFieldSkin();
  expect(f.fieldTrial(f.readFieldPlan())).toBe('?ui='+release);
  expect(f.readFieldSelection().projectDefault).toBe(true);
  expect(f.attributes.size).toBe(24);
  expect(f.current()).toBeUndefined();
  for(const [i,p] of f.FIELD_PARTS.entries()){
    const code=release.slice(5)[i];
    expect(f.attributes.get('data-field-'+p)).toBe(code==='0'?undefined:code);
    expect(f.getActiveFieldSkin(p)).toBe(code==='0'?'base':code);
  }
  expect(f.attributes.get('data-field-weapon')).toBe('C');
  expect(f.attributes.get('data-field-quests')).toBe('A');
  expect(f.attributes.get('data-field-saves')).toBe('C');
  expect(f.attributes.has('data-field-temperature')).toBe(false);
  expect(f.getActiveFieldSkin('prompt')).toBe('E');
  expect(f.getActiveFieldSkin('danger')).toBe('E');
  f.readFieldPlan().weapon='base';
  expect(f.readFieldPlan().weapon).toBe('C');
  expect(f.localStorage.setItem).not.toHaveBeenCalled();
  expect(f.localStorage.removeItem).not.toHaveBeenCalled();
});

it('keeps every unchanged release part on the first edit, even after a corrupt record',async()=>{
  const f=await fixture();
  for(const bad of [null,'mix1-invalid']){
    if(bad)f.values.set(key,bad);
    expect(f.applyFieldParts(['toast'],'base')).toBe(true);
    expect(f.readFieldPlan()).toEqual({...f.DEFAULT_FIELD_PLAN,toast:'base'});
    expect(f.readFieldSelection().projectDefault).toBe(false);
  }
});

it('honours an old trial exactly even when only saves differs from the release',async()=>{
  const prior='mix1-EECAAAECC0AEEEEAEAAEEEEEE';
  const f=await fixture('?ui='+prior);
  f.mountFieldSkin();
  expect(f.getActiveFieldSkin('saves')).toBe('E');
  expect(f.readFieldPlan().saves).toBe('C');
  f.notify('base');
  expect(f.attributes.get('data-field-saves')).toBe('E');
  expect(f.localStorage.setItem).not.toHaveBeenCalled();
});

it('keeps an explicit old full restore without inferring it from partial review data',async()=>{
  const f=await fixture();
  f.values.set(f.fieldReviewKey,JSON.stringify({weapon:'base'}));
  expect(f.readFieldPlan()).toEqual(f.DEFAULT_FIELD_PLAN);
  f.values.set(f.fieldReviewKey,JSON.stringify(f.uniformFieldPlan('base')));
  f.mountFieldSkin();
  expect(f.attributes.size).toBe(0);
  expect(f.localStorage.setItem).not.toHaveBeenCalled();
  expect(f.applyFieldParts(['weapon'],'C')).toBe(true);
  expect(f.readFieldPlan()).toEqual({...f.uniformFieldPlan('base'),weapon:'C'});
});

it('uses the release when preference storage is unavailable',async()=>{
  const f=await fixture();
  Object.defineProperty(window,'localStorage',{get(){throw Error('denied');}});
  f.mountFieldSkin();
  expect(f.readFieldPlan()).toEqual(f.DEFAULT_FIELD_PLAN);
  expect(f.getActiveFieldSkin('danger')).toBe('E');
  expect(f.attributes.get('data-field-saves')).toBe('C');
  expect(f.applyFieldParts(['task'],'C')).toBe(false);
  expect(f.applyFieldSkin('base')).toBe(false);
});

it('mounts once and persists the explicit original without touching unrelated values', async () => {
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
  expect([...f.values]).toEqual([['unrelated','untouched'],[key,'base']]);
  expect(f.readFieldPlan()).toEqual(f.uniformFieldPlan('base'));
  expect(f.localStorage.getItem.mock.calls.every(([k]) => k === key || k===f.fieldReviewKey)).toBe(true);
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
  expect(f.getActiveFieldSkin('weapon')).toBe('C');
  expect(f.getActiveFieldSkin()).toBe('base');
  expect(f.current()).toBeUndefined();
  f.notify('A');
  f.notify(null,null);
  expect(f.getActiveFieldSkin('prompt')).toBe('E');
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

it('adopts and restores each individual region without changing its neighbours', async () => {
  const f = await fixture('', 'base');
  f.mountFieldSkin();
  expect(new Set(f.FIELD_PARTS).size).toBe(25);
  for (const part of f.FIELD_PARTS) {
    for (const skin of ['A','C','E','base'] as const) {
      expect(f.applyFieldParts([part],skin)).toBe(true);
      expect(f.readFieldPlan()).toEqual({...f.uniformFieldPlan('base'),[part]:skin});
      expect(f.getActiveFieldSkin(part)).toBe(skin);
      expect(f.getActiveFieldSkin()).toBe('base');
      expect(Object.fromEntries(f.attributes)).toEqual(skin==='base'?{}:{['data-field-'+part]:skin});
    }
    expect(f.values.get(key)).toBe('base');
  }
});

it('merges the newest persisted plan before each edit and collapses uniform choices', async () => {
  const f = await fixture('', 'A');
  f.mountFieldSkin();
  expect(f.attributes.size).toBe(26);
  f.values.set(key,'E'); // another page saved before its storage event arrived
  expect(f.applyFieldParts(['task','pause'],'C')).toBe(true);
  expect(f.applyFieldParts(['prompt'],'A')).toBe(true);
  expect(f.applyFieldParts(['pause'],'base')).toBe(true);
  const plan = {...f.uniformFieldPlan('E'),task:'C',prompt:'A',pause:'base'} as const;
  expect(f.readFieldPlan()).toEqual(plan);
  expect(f.readFieldSkin()).toBe('base');
  expect(Object.fromEntries(f.attributes)).toEqual(f.fieldAttributes(plan));
  expect(f.current()).toBeUndefined();
  expect(f.attributes.has('data-field-pause')).toBe(false);
  expect(f.applyFieldParts(['task','prompt','pause'],'E')).toBe(true);
  expect(f.current()).toBe('E');
  expect(f.values.get(key)).toBe('E');
  expect(f.applyFieldSkin('base')).toBe(true);
  expect(f.attributes.size).toBe(0);
  expect([...f.values]).toEqual([['unrelated','untouched'],[key,'base']]);
});

it('round-trips mixed trial URLs without writing or letting storage replace the preview', async () => {
  const f = await fixture('', 'A');
  const plan = f.uniformFieldPlan('base');
  for (const skin of ['A','C','E','base'] as const)
    expect(f.fieldTrial(f.uniformFieldPlan(skin))).toBe('?ui='+skin);
  plan.prompt='C';
  plan.danger='A';
  plan.travel='E';
  location.search=f.fieldTrial(plan);
  f.mountFieldSkin();
  expect(f.localStorage.setItem).not.toHaveBeenCalled();
  expect(f.readFieldSkin()).toBe('A');
  f.notify('E');
  expect(f.applyFieldParts(['map'],'C')).toBe(true);
  expect(f.readFieldPlan()).toEqual({...f.uniformFieldPlan('A'),map:'C'});
  expect(Object.fromEntries(f.attributes)).toEqual(f.fieldAttributes(plan));
  f.localStorage.getItem.mockClear();
  for (const part of f.FIELD_PARTS) expect(f.getActiveFieldSkin(part)).toBe(plan[part]);
  expect(f.localStorage.getItem).not.toHaveBeenCalled();
});

it('syncs mixed plans and removes stale per-region attributes on clear', async () => {
  const f = await fixture('', 'C');
  f.mountFieldSkin();
  const mixed = {...f.uniformFieldPlan('base'),prompt:'A',danger:'E'} as const;
  f.notify(new URLSearchParams(f.fieldTrial(mixed)).get('ui'));
  expect(f.getActiveFieldSkin('prompt')).toBe('A');
  expect(f.getActiveFieldSkin('danger')).toBe('E');
  expect(f.attributes.size).toBe(2);
  f.notify(null,null);
  expect(Object.fromEntries(f.attributes)).toEqual(f.fieldAttributes(f.DEFAULT_FIELD_PLAN));
  expect(f.getActiveFieldSkin('danger')).toBe('E');
});

it('rejects unknown parts atomically and keeps mixed state if reading, saving or restoring is denied', async () => {
  const f = await fixture('', 'E');
  f.mountFieldSkin();
  f.applyFieldParts(['zone'],'A');
  const saved = f.values.get(key);
  for (const bad of ['__proto__','constructor','prototype','toString','skin','']) {
    expect(f.applyFieldParts(['task',bad as FieldPart],'C')).toBe(false);
    expect(f.getActiveFieldSkin(bad as FieldPart)).toBe('base');
  }
  expect(f.applyFieldParts([],'A')).toBe(false);
  expect(f.applyFieldParts(['zone'],'D' as FieldSkin)).toBe(false);
  const denied = () => { throw Error('quota'); };
  f.localStorage.getItem.mockImplementationOnce(denied);
  expect(f.applyFieldParts(['map'],'C')).toBe(false);
  f.localStorage.setItem.mockImplementationOnce(denied);
  expect(f.applyFieldParts(['task'],'C')).toBe(false);
  f.localStorage.setItem.mockImplementationOnce(denied);
  expect(f.applyFieldSkin('base')).toBe(false);
  expect(f.values.get(key)).toBe(saved);
  expect(f.getActiveFieldSkin('zone')).toBe('A');
  expect(f.getActiveFieldSkin('task')).toBe('E');
});

it.each(['mix1-A','mix1-'+ 'E'.repeat(26),'mix1-B'+'0'.repeat(24),'{"__proto__":{"status":"C"}}',
  'mix1-'+ 'C'.repeat(25)+'&ui=A'])('ignores malformed plan %s in storage and preview', async bad => {
  const f = await fixture('?ui='+bad,bad);
  expect(f.readFieldPlan()).toEqual(f.DEFAULT_FIELD_PLAN);
  f.values.set(key,'E');
  f.mountFieldSkin();
  expect(f.getActiveFieldSkin('status')).toBe('E');
  expect(f.current()).toBe('E');
});
