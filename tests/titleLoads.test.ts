import { afterEach, expect, it, vi } from 'vitest';
import { MemoryStorage } from '../src/core/save';
import { GameWorld } from '../src/core/world';
import { FirstNightWorld } from '../src/firstNight/world';
import { consumeNightAction, openNight } from '../src/firstNight/menuLink';
import { NIGHT_SLOTS } from '../src/firstNight/contracts';
import { HudController } from '../src/ui/hud';
import { renderTitleLoadPanel } from '../src/ui/titleLoadPanel';
import { pageSlots } from '../src/firstNight/savePages';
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
  onkeyup?:(event:Partial<KeyboardEvent>)=>void;
  parent?:Control;
  set innerHTML(html:string) {
    this.html = html;
    this.parts.clear();
    for (const [,id] of html.matchAll(/id="([^"]+)"/g)) this.parts.set('#'+id,new Control());
    if (html.includes('data-back')) {
      for (const key of ['nav','[data-back]','footer','.title-load-list','.save-grid-pages']) this.parts.set(key,new Control());
      this.querySelector('footer').textContent=html.match(/<footer[^>]*>(.*?)<\/footer>/)?.[1] ?? '';
      for (const [,mode] of html.matchAll(/data-mode="([^"]+)"/g)) {
        const button=new Control();
        button.dataset.mode=mode;
        this.querySelector('nav').append(button);
      }
      for (const [,kind,value,attrs] of html.matchAll(/data-(slot|save-page)="([^"]+)"([^>]*)>/g)) {
        const button=new Control();
        button.dataset[kind==='slot'?'slot':'savePage']=value;
        button.disabled=attrs.includes('disabled');
        if (kind==='slot') {
          const card=new Control();
          card.html=html.split('data-night-slot="'+value+'"')[1].split('data-night-slot=')[0];
          if (card.html.split('>')[0].includes('data-loadable')) button.parent=card;
        }
        this.querySelector('.title-load-list').append(button);
      }
    }
  }
  querySelector(key:string):Control { return this.parts.get(key) ?? this.querySelectorAll(key)[0]; }
  querySelectorAll(key:string):Control[] {
    if (key==='[data-mode]') return this.querySelector('nav').children;
    if (key==='[data-slot]'||key==='[data-save-page]') return this.querySelector('.title-load-list').children
      .filter(c=>c.dataset[key==='[data-slot]'?'slot':'savePage']);
    if (key === 'button') return this.children;
    return key === 'button:enabled' ? this.children.filter(c=>!c.disabled) : [];
  }
  setAttribute() {}
  addEventListener(type:string,fn:()=>void) { if (type==='click') this.onclick=fn; }
  closest(key:string) { return key==='[data-loadable]' ? this.parent : undefined; }
  click() {
    if (this.disabled) return;
    this.onclick?.();
    this.parent?.onclick?.();
  }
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

it('shares both night pages without storage access, unsafe artwork, markup or write controls',()=>{
  const storage={getItem:vi.fn(),setItem:vi.fn()};
  vi.stubGlobal('localStorage',storage);
  for (const page of [0,1]) {
    const html=renderTitleLoadPanel({mode:'prototype',allowPrototype:false,page,slots:[
      {slot:'auto',zoneName:'<img src=x>',savedAt:'" onfocus="bad',cover:'https://example.invalid'},
      {slot:18,zoneName:'白线',savedAt:'2026'},
    ]});
    expect(html).toMatch(/^<div class="modal-box" data-page="saves">/);
    expect(html).toContain('class="modal-body title-load-list"');
    expect([...html.matchAll(/data-night-slot="([^"]+)"/g)].map(m=>m[1])).toEqual(pageSlots(page));
    expect(html).not.toMatch(/data-mode="prototype"|白线|<img|example.invalid|" onfocus="|保存|无封面|＋/);
    expect(html).toContain('&lt;img src=x&gt;');
    expect(html.match(/data-loadable/g)).toHaveLength(1);
    expect(html.match(/data-slot="[^"]+"[^>]* disabled/g)).toHaveLength(9);
  }
  expect(storage.getItem).not.toHaveBeenCalled();
  expect(storage.setItem).not.toHaveBeenCalled();
});

it('follows the current grid width vertically and skips disabled cells in the same column',()=>{
  const {world,mount,open}=setup(true);
  const w=world as FirstNightWorld;
  for (const slot of ['manual','manual2','manual3','manual4','manual6','manual7'] as const) w.saveManual(slot);
  mount();
  const d=open();
  let tracks='220px 220px';
  vi.stubGlobal('getComputedStyle',(grid:Control)=>{
    expect(grid).toBe(d.querySelector('.save-grid-pages'));
    return {gridTemplateColumns:tracks};
  });
  d.key('Home');
  d.key('ArrowDown');
  expect(document.activeElement).toBe(d.row('manual3'));
  d.key('ArrowDown');
  expect(document.activeElement).toBe(d.row('manual7'));
  d.key('ArrowUp');
  expect(document.activeElement).toBe(d.row('manual3'));
  d.key('ArrowLeft');
  expect(document.activeElement).toBe(d.row('manual2'));
  tracks='150px 150px 150px 150px 150px';
  d.key('ArrowDown');
  expect(document.activeElement).toBe(d.row('manual7'));
  d.key('Escape');
});

it('isolates key events, navigates occupied cards, and moves focus on page changes',()=>{
  const {world,mount,open,storage}=setup(true);
  const w=world as FirstNightWorld;
  for (const slot of ['manual','manual2','manual6','manual18'] as const) w.saveManual(slot);
  const write=vi.spyOn(storage,'setItem');
  mount();
  const d=open(), stopPropagation=vi.fn();
  d.onkeydown?.({key:'q',stopPropagation});
  d.onkeyup?.({key:'q',stopPropagation});
  expect(stopPropagation).toHaveBeenCalledTimes(2);
  d.key('ArrowDown');
  d.key('ArrowDown');
  expect(document.activeElement).toBe(d.row('manual6'));
  d.key('ArrowUp');
  d.key('ArrowRight');
  expect(document.activeElement).toBe(d.row('manual2'));
  d.querySelectorAll('[data-save-page]')[1].click();
  expect(document.activeElement).toBe(d.row('manual18'));
  d.key('PageUp');
  expect(document.activeElement).toBe(d.row('manual'));
  d.key('Escape');
  expect(write).not.toHaveBeenCalled();
});

it('renders the prototype auto cover on both pages, revalidates the card and retries without writing',()=>{
  const {world,storage,mount,open}=setup(false);
  expect(world.saveToSlot(18)).toBe(true);
  const key='frostleaf_v2_save_slot_18';
  const data=JSON.parse(storage.getItem(key)!);
  data.cover='data:image/jpeg;base64,'+btoa('\xff\xd8\xff'+'x'.repeat(32)+'\xff\xd9');
  const raw=JSON.stringify(data);
  storage.setItem(key,raw);
  const hud=mount(), dialog=open();
  dialog.key('ArrowRight');
  const tab=dialog.querySelector('nav').children[1];
  expect(document.activeElement).toBe(tab);
  tab.click();
  expect(dialog.row(18).parent!.html).toContain(data.cover);
  dialog.key('PageDown');
  expect(dialog.row(18).parent!.html).toContain(data.cover);
  expect(dialog.html).toContain('data-night-slot="unused"');
  const card=dialog.row(18).parent!;
  storage.removeItem(key);
  card.click();
  expect(dialog.querySelector('footer').textContent).toContain('读取失败');
  expect(document.activeElement).toBe(dialog.row(18));
  expect(hud.onStartGame).not.toHaveBeenCalled();
  storage.setItem(key,raw);
  const write=vi.spyOn(storage,'setItem');
  card.click();
  expect(hud.onStartGame).toHaveBeenCalledTimes(1);
  expect(write).not.toHaveBeenCalled();
});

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
  if (!dialog.row(slot)) dialog.key('PageDown');
  const button=dialog.row(slot);
  expect(button.parent!.html).toContain(w.getZone().name);
  expect(button.parent!.html).toContain('<small>'+w.saveInfo(slot)!.savedAt+'</small>');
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
    const dialog=open();
    if (!dialog.row(action)) dialog.key('PageDown');
    dialog.row(action).click();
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
