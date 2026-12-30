import { afterEach, expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { GameWorld } from '../src/core/world';
import { FirstNightWorld } from '../src/firstNight/world';
import { consumeNightAction, openNight } from '../src/firstNight/menuLink';
import { NIGHT_SLOTS } from '../src/firstNight/contracts';
import { HudController } from '../src/ui/hud';
import type { SoundEngine } from '../src/engine/audio';

vi.mock('../src/firstNight/rime',()=>({makeRime:()=>''}));
afterEach(()=>vi.unstubAllGlobals());

// In-memory controls exercise the shared HUD callbacks without a browser.
class Control {
  children:Control[] = [];
  parts = new Map<string,Control>();
  dataset:Record<string,string> = {};
  disabled = false;
  isConnected = true;
  textContent = '';
  html = '';
  onclick?:()=>void;
  oncontextmenu?:(event:Event)=>void;
  onkeydown?:(event:Partial<KeyboardEvent>)=>void;
  set innerHTML(html:string) {
    this.html = html;
    this.parts.clear();
    for (const [,id] of html.matchAll(/id="([^"]+)"/g)) this.parts.set('#'+id,new Control());
    if (html.includes('data-back')) {
      for (const key of ['nav','[data-back]','footer','.title-load-list']) this.parts.set(key,new Control());
    }
  }
  querySelector(key:string) { return this.parts.get(key) ?? this.querySelectorAll(key)[0]; }
  querySelectorAll(key:string) {
    if (key === 'button') return this.children;
    return key === 'button:enabled' ? this.children.filter(c=>!c.disabled) : [];
  }
  setAttribute() {}
  addEventListener(type:string,fn:()=>void) { if (type==='click') this.onclick=fn; }
  click() { if (!this.disabled) this.onclick?.(); }
  append(child:Control) { this.children.push(child); }
  replaceChildren() { this.children=[]; }
  focus() { Object.assign(document,{activeElement:this}); }
  showModal() {}
  close() {}
  remove() { this.isConnected=false; }
  key(key:string) { this.onkeydown?.({key,stopPropagation(){},preventDefault(){}}); }
  row(slot:string|number) {
    return this.querySelector('.title-load-list').children.find(b=>b.dataset.slot===String(slot))!;
  }
}

function setup(night:boolean) {
  const storage = new MemoryStorage();
  const body = new Control(), title = new Control();
  vi.stubGlobal('localStorage',storage);
  vi.stubGlobal('Image',Control);
  vi.stubGlobal('location',{href:'https://example.invalid/play/index.html',search:'',assign:vi.fn()});
  vi.stubGlobal('document',{body,createElement:()=>new Control(),
    getElementById:(id:string)=>id==='title-root'?title:new Control(),
    querySelector:()=>body.children.find(c=>c.isConnected)});
  const world = night ? new FirstNightWorld(storage) : new GameWorld(storage);
  const sound = {startTitleAudio:vi.fn(),unlock:vi.fn(),play:vi.fn()};
  function mount() {
    const hud = new HudController(world,sound as unknown as SoundEngine);
    vi.spyOn(hud,'forceHudRefresh').mockImplementation(()=>{});
    hud.onStartGame=vi.fn();
    expect(sound.startTitleAudio).toHaveBeenCalledTimes(1);
    expect(title.html).toContain('读取存档');
    expect(title.html).toContain('title-prompts-right" hidden inert aria-hidden="true"></div>');
    expect(title.html).not.toMatch(/CLICK|WHEEL|F1/);
    return hud;
  }
  function open() {
    title.querySelector('#btn-title-load').click();
    return body.children.at(-1)!;
  }
  return {world,storage,title,mount,open};
}

it.each([true,false])('suppresses context menus only within the title load dialog (%s)',night=>{
  const {title,mount,open,storage}=setup(night);
  const write=vi.spyOn(storage,'setItem');
  const hud=mount(), dialog=open();
  const event=new Event('contextmenu',{bubbles:true,cancelable:true});
  dialog.oncontextmenu?.(event);
  expect(event.defaultPrevented).toBe(true);
  expect(event.cancelBubble).toBe(true);
  expect(document.body.oncontextmenu).toBeUndefined();
  expect(title.oncontextmenu).toBeUndefined();
  expect(dialog.isConnected).toBe(true);
  expect(hud.onStartGame).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
  dialog.key('Escape');
  expect(document.activeElement).toBe(title.querySelector('#btn-title-load'));
});

it.each([true,false])('empty and broken slots stay read-only, Esc and back restore focus (%s)',night=>{
  const {world,storage,title,mount,open}=setup(night);
  storage.setItem('frostleaf.first-night.v1.manual','{');
  storage.setItem('frostleaf_v2_save_slot_1',JSON.stringify({version:2,zoneId:'white_yard',dayNightCycle:1,player:{},inventory:{}}));
  const write=vi.spyOn(storage,'setItem'), reset=vi.spyOn(world,'resetNewGame');
  const hud=mount();
  const dialog=open();
  expect(dialog.querySelector('footer').textContent).toContain('暂无');
  expect(dialog.row('manual').disabled).toBe(true);
  if (!night) {
    dialog.querySelector('nav').children[1].click();
    expect(dialog.row(1).disabled).toBe(true);
  }
  dialog.key('ArrowUp');
  dialog.key('Escape');
  expect(dialog.isConnected).toBe(false);
  expect(document.activeElement).toBe(title.querySelector('#btn-title-load'));
  const next=open();
  next.querySelector('[data-back]').click();
  expect(next.isConnected).toBe(false);
  expect(hud.isBlocked()).toBe(true);
  expect(hud.onStartGame).not.toHaveBeenCalled();
  expect(reset).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});

it.each(NIGHT_SLOTS)('loads the exact night slot %s even with a newer save',slot=>{
  const {world,storage,mount,open}=setup(true);
  const w=world as FirstNightWorld;
  w.startNew(1217);
  expect(w['persist'](slot)).toBe(true);
  w.startNew(888);
  w.saveManual(slot==='manual'?'manual2':'manual');
  const write=vi.spyOn(storage,'setItem');
  const hud=mount(), dialog=open();
  expect(dialog.querySelector('nav').children).toHaveLength(1);
  dialog.key('ArrowDown');
  expect(document.activeElement).toBe(dialog.row(slot==='auto'?'auto':'manual'));
  const button=dialog.row(slot);
  expect(button.children[1].textContent).toBe(w.getZone().name);
  expect(button.children[2].textContent).toBeTruthy();
  button.click();
  expect(w.night.seed).toBe(1217);
  expect(hud.isBlocked()).toBe(false);
  expect(hud.onStartGame).toHaveBeenCalledTimes(1);
  expect(write).not.toHaveBeenCalled();
});

it('keeps the selector open when a listed save disappears without falling back to latest',()=>{
  const {world,storage,mount,open}=setup(true);
  const w=world as FirstNightWorld;
  w.saveManual('manual2');
  w.saveManual('manual3');
  const hud=mount(), dialog=open();
  storage.removeItem('frostleaf.first-night.v1.manual2');
  dialog.row('manual2').click();
  expect(dialog.querySelector('footer').textContent).toContain('读取失败');
  expect(hud.titleOpen).toBe(true);
  dialog.row('manual3').click();
  expect(hud.titleOpen).toBe(false);
});

it('offers both modes on the prototype title, loads White Line and never writes',()=>{
  const {world,storage,title,mount,open}=setup(false);
  new FirstNightWorld(storage).saveManual('manual2');
  world.enterZoneImmediate('white_yard',178,566);
  expect(world.saveToSlot(2)).toBe(true);
  world.resetNewGame();
  world.saveToSlot(3);
  const write=vi.spyOn(storage,'setItem');
  const hud=mount(), dialog=open();
  expect(title.html.match(/class="title-nav-item/g)).toHaveLength(7);
  expect(dialog.row('manual2').disabled).toBe(false);
  dialog.querySelector('nav').children[1].click();
  dialog.row(2).click();
  expect(world.currentZoneId).toBe('white_yard');
  expect(hud.titleOpen).toBe(false);
  expect(write).not.toHaveBeenCalled();
});

it.each([true,false])('one-click continue stays in its own mode (%s)',night=>{
  const {world,storage,title,mount}=setup(night);
  const w=night ? world as FirstNightWorld : new FirstNightWorld(storage);
  w.startNew(1217);
  w.saveManual();
  w.startNew(222);
  w.saveManual('manual18');
  w.startNew(333);
  if (!night) {
    world.enterZoneImmediate('white_yard',178,566);
    world.saveToSlot(18);
    world.resetNewGame();
  }
  const write=vi.spyOn(storage,'setItem');
  const hud=mount();
  title.querySelector('#btn-continue-save').click();
  if (night) expect(w.night.seed).toBe(222);
  else expect(world.currentZoneId).toBe('white_yard');
  expect(hud.titleOpen).toBe(false);
  expect(write).not.toHaveBeenCalled();
});

it.each([...NIGHT_SLOTS,'new','continue'] as const)('consumes relative navigation once for %s',action=>{
  const {storage,mount,open}=setup(false);
  const w=new FirstNightWorld(storage);
  const write=vi.spyOn(storage,'setItem');
  if (action==='new'||action==='continue') openNight(action);
  else {
    w['persist'](action);
    write.mockClear();
    mount();
    open().row(action).click();
  }
  const url=new URL(vi.mocked(location.assign).mock.calls[0][0]);
  expect(url.pathname).toBe('/play/first-night.html');
  vi.stubGlobal('location',url);
  vi.stubGlobal('history',{replaceState:()=>{url.hash='';}});
  expect(consumeNightAction()).toBe(action);
  expect(consumeNightAction()).toBeUndefined();
  url.hash='load-unknown';
  expect(consumeNightAction()).toBeUndefined();
  expect(write).not.toHaveBeenCalled();
});
