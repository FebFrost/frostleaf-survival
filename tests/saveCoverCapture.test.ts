import { expect, it, vi } from 'vitest';
import { Container, Sprite, Texture, TextureSource, TilingSprite } from 'pixi.js';
import { GameWorld } from '../src/core/world';
import { InputManager } from '../src/engine/input';
import { CONFIG } from '../src/data/config';
import { MemoryStorage } from '../src/core/save';
import { FirstNightWorld } from '../src/firstNight/world';
import { HD2DRenderer } from '../src/engine/renderer';
import { bindSaveCover, captureSaveCover, safeSaveCover, saveCoverFrame, SAVE_COVER_LIMIT } from '../src/engine/saveCover';

const webp = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';
const jpeg = 'data:image/jpeg;base64,'+btoa('\xff\xd8\xff\xe0\x00\x10JFIF\x00'+'x'.repeat(24)+'\xff\xd9');
function canvas() {
  const data = new Uint8ClampedArray(192*256*4).fill(255);
  data.fill(90,0,data.length/4);
  for(let i=3;i<data.length;i+=4) data[i]=255;
  return { width:192,height:256,data,
    getContext:()=>({getImageData:()=>({width:192,height:256,colorSpace:'srgb' as const,data})}),
    toDataURL:vi.fn((_type:string,_quality:number)=>webp) };
}

it('limits embedded content by signature, scheme and full encoded size',()=>{
  expect(safeSaveCover(webp)).toBe(webp);
  expect(safeSaveCover(jpeg)).toBe(jpeg);
  for(const value of [null, {}, undefined, 'https://example.invalid/a.jpg','blob:test',
    'data:image/svg+xml;base64,'+btoa('<svg/>'), 'data:image/jpeg;base64,'+btoa('<svg/>'.repeat(12)),
    webp.replace('webp','jpeg'), jpeg.replace('jpeg','webp'), webp.slice(0,-4),
    webp+'\n', jpeg+'"', webp+'A'.repeat(SAVE_COVER_LIMIT)]) {
    expect(safeSaveCover(value)).toBeUndefined();
  }
});

it('clamps logical crops on all sides and rejects invalid screen positions',()=>{
  expect(saveCoverFrame(640,360,1280,720)).toEqual({x:448,y:104,width:384,height:512});
  expect(saveCoverFrame(2,5,1280,720)).toMatchObject({x:0,y:0});
  expect(saveCoverFrame(1279,719,1280,720)).toMatchObject({x:896,y:208});
  for(const x of [NaN,Infinity,-1,1281]) expect(saveCoverFrame(x,360,1280,720)).toBeUndefined();
});

it('is lazy, retries oversized images, falls back to JPEG and rejects blank or inaccessible pixels',()=>{
  const w=new GameWorld(new MemoryStorage());
  expect(captureSaveCover(w)).toBeUndefined();
  const c=canvas(), source=vi.fn(()=>c);
  bindSaveCover(w,source);
  expect(source).not.toHaveBeenCalled();
  c.toDataURL.mockReturnValueOnce(webp+'A'.repeat(SAVE_COVER_LIMIT));
  expect(captureSaveCover(w)).toBe(webp);
  expect(c.toDataURL.mock.calls[1][1]).toBeLessThan(c.toDataURL.mock.calls[0][1]);
  c.toDataURL.mockReturnValueOnce('data:image/png;base64,QQ==').mockReturnValueOnce(jpeg);
  expect(captureSaveCover(w)).toBe(jpeg);
  c.data.fill(0);
  expect(captureSaveCover(w)).toBeUndefined();
  for(let i=3;i<c.data.length;i+=4) c.data[i]=255;
  expect(captureSaveCover(w)).toBeUndefined();
  expect(c.toDataURL).toHaveBeenCalledTimes(4);
  bindSaveCover(w,()=>{throw Error('lost context');});
  expect(captureSaveCover(w)).toBeUndefined();
});

it.each([true,false])('persists manual and automatic covers and clears stale art on a failed capture (night=%s)',night=>{
  const w=night ? new FirstNightWorld(new MemoryStorage()) : new GameWorld(new MemoryStorage());
  const take=vi.fn(()=>canvas());
  bindSaveCover(w,take);
  const manual=()=>w instanceof FirstNightWorld ? w.saveManual() : w.saveToSlot(1);
  const read=(auto=false)=> w instanceof FirstNightWorld ? w.saveInfo(auto?'auto':'manual')
    : w.saveManager.load(auto?CONFIG.MAX_SAVE_SLOTS:1);
  expect(manual()).toBe(true);
  expect(read()?.cover).toBe(webp);
  w.autoSaveTimer=1000;
  w.step(1/60,new InputManager().sampleAndReset());
  expect(read(true)?.cover).toBe(webp);
  expect(take).toHaveBeenCalledTimes(2);
  bindSaveCover(w,()=>undefined);
  expect(manual()).toBe(true);
  expect(read()).not.toBeNull();
  expect(read()?.cover).toBeUndefined();
  expect(read(true)?.cover).toBe(webp);
});

// Exercise the shared renderer registration and transforms without a DOM,
// asset loads, a GL context, or a running ticker.
it.each([false,true])('extracts the paused scene only on demand and restores all overlays (night=%s)',night=>{
  const w=night ? new FirstNightWorld(new MemoryStorage()) : new GameWorld(new MemoryStorage());
  const r=new HD2DRenderer();
  const stage=new Container();
  const c=canvas();
  const extract=vi.fn((_options:unknown)=>{
    expect(r['screenOverlay'].visible).toBe(false);
    expect(r['reloadRing'].visible).toBe(false);
    expect(r['floatingTextContainer'].visible).toBe(false);
    return c;
  });
  r.app={stage,renderer:{extract:{canvas:extract}}} as unknown as typeof r.app;
  r['mountWorldLayers']();
  const layer=r['worldContainer'];
  stage.addChild(r['bgContainer'],layer,r['screenOverlay']);
  const tex=new Texture({source:new TextureSource({width:256,height:256})});
  r['bgTiling']=new TilingSprite({texture:tex});
  r['bgContainer'].addChild(r['bgTiling']);
  r['depthContainer'].addChild(r['playerRoot']);
  const sprite=r['playerSprite']=r['playerRoot'].addChild(new Sprite(tex));
  sprite.anchor.set(124/256,242/256);
  r['builtZoneId']=w.currentZoneId;
  r['floatingTextContainer'].visible=false;
  r['renderPlayer']=()=>{
    r['playerRoot'].position.set(w.player.x,w.player.z);
    sprite.position.set(0,-w.player.alt);
    sprite.scale.set(.5);
  };
  for(const method of ['renderMonsters','renderDrops','renderWorldFx','renderWeather','renderLighting','renderScreenOverlay'] as const)
    r[method]=()=>{};
  w.enterZoneImmediate(w.currentZoneId,690,560,80);
  w.setCameraZoom(night?1.45:1);
  w.transitionAlpha=1;
  r.render(w,0);
  r.render(w,0);
  expect(extract).not.toHaveBeenCalled();
  expect(captureSaveCover(w)).toBe(webp);
  const options=extract.mock.calls[0][0] as {target:Container;resolution:number;frame:object};
  expect(options.target).toBe(stage);
  expect(options.resolution).toBe(.5);
  expect(options.frame).toMatchObject(saveCoverFrame(layer.x+690*layer.scale.x,
    layer.y+(560-80-57)*layer.scale.y,1280,720)!);
  expect(r['screenOverlay'].visible).toBe(true);
  expect(r['floatingTextContainer'].visible).toBe(false);
  extract.mockImplementationOnce(()=>{throw Error('extract failed');});
  expect(captureSaveCover(w)).toBeUndefined();
  expect(r['screenOverlay'].visible).toBe(true);
  expect(r['reloadRing'].visible).toBe(true);
  w.player.x+=120;
  expect(captureSaveCover(w)).toBeUndefined();
  w.enterZoneImmediate(night?'fn_range':'frost_forest',690,560,80);
  expect(captureSaveCover(w)).toBeUndefined();
  expect(extract).toHaveBeenCalledTimes(2);
});
