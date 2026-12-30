import { Container } from 'pixi.js';
import { expect, it, vi } from 'vitest';
import { makeMarker, modes, type MarkerChoice } from '../src/firstNight/markerMotion';

it.each(modes)('%s samples one 0.75 Hz cycle at 60 FPS including hidden frames', mode=>{
  const root=new Container();
  const tick=makeMarker(root,'loot-glint',-52,{mode,still:false});
  const group=root.children[0];
  const frames=Array.from({length:80},(_,i)=>{
    const intensity=tick((i+.5)/60);
    expect(group.y).toBe(-52);
    expect(group.visible).toBe(intensity>0);
    expect(group.visible).toBe(group.alpha>0);
    expect(group.children[2].visible).toBe(mode==='A');
    return {visible:group.visible,alpha:group.alpha,size:group.scale.x,width:group.getBounds().width};
  });
  const lit=frames.filter(f=>f.visible);
  expect(lit.length).toBe({A:48,B:80,C:60}[mode]);
  const first=frames.indexOf(lit[0]);
  expect(frames.slice(first,first+lit.length)).toEqual(lit);
  expect(Math.max(...lit.map(f=>f.width))).toBeGreaterThan(75);
  if(mode==='A') expect(new Set(lit.map(f=>f.size)).size).toBe(1);
  else {
    expect(Math.min(...lit.map(f=>f.alpha))).toBeLessThan(.33);
    expect(Math.max(...lit.map(f=>f.alpha))).toBeGreaterThan(.99);
    expect(Math.min(...lit.map(f=>f.size))).toBeLessThan(.49);
    expect(Math.max(...lit.map(f=>f.size))).toBeGreaterThan(1.05);
  }
});

it('updates already mounted markers in reduced motion and hides locked hints',()=>{
  const choice: MarkerChoice={mode:'C',still:true};
  const root=new Container();
  const tick=makeMarker(root,'home-glint',0,choice);
  const group=root.children[0];
  for (const mode of modes){
    choice.mode=mode;
    const intensity=tick(0);
    expect(intensity).toBeGreaterThan(0);
    expect(tick(.5)).toBe(intensity);
    expect(group.visible).toBe(true);
    expect(tick(.5,true,false)).toBe(0);
    expect(group.visible).toBe(false);
  }
});

it.each(['A/motion','B/still','C/still'])('inherits only reduced motion from %s without overwriting old choices',async legacy=>{
  vi.resetModules();
  const oldKey='frostleaf.firstNight.marker.v1';
  const store=new Map([[oldKey,legacy]]);
  const system={matches:false};
  vi.stubGlobal('window',{localStorage:{getItem:(k:string)=>store.get(k)??null,
    setItem:(k:string,v:string)=>store.set(k,v)},matchMedia:()=>system});
  try{
    const markers=await import('../src/firstNight/markerMotion');
    expect(markers.markerChoice).toEqual({mode:'C',still:legacy.endsWith('/still')});
    expect(store.size).toBe(1);
    expect(markers.chooseMarker('A',false)).toBe(true);
    expect(store.get(oldKey)).toBe(legacy);
    vi.resetModules();
    const loaded=await import('../src/firstNight/markerMotion');
    expect(loaded.markerChoice).toEqual({mode:'A',still:false});
    const tick=loaded.makeMarker(new Container(),'loot-glint',0);
    expect(tick(0)).toBe(0);
    system.matches=true;
    expect(tick(0)).toBeGreaterThan(0);
    expect(tick(0)).toBe(tick(2/3));
  }finally{vi.unstubAllGlobals();}
});

it('keeps C by default and applies local and cross-tab choices without remounting',async()=>{
  vi.resetModules();
  const events=new Map<string,(e:{key:string,newValue:string|null})=>void>();
  const setItem=vi.fn();
  vi.stubGlobal('window',{localStorage:{getItem:()=>null,setItem},
    addEventListener:(k:string,fn:()=>void)=>events.set(k,fn)});
  try{
    const {markerChoice,chooseMarker,makeMarker}=await import('../src/firstNight/markerMotion');
    const root=new Container(), tick=makeMarker(root,'loot-glint',0);
    expect(markerChoice.mode).toBe('C');
    expect(tick(0)).toBe(0);
    expect(chooseMarker('B',false)).toBe(true);
    expect(tick(0)).toBeGreaterThan(0);
    const key=setItem.mock.calls[0][0];
    events.get('storage')!({key,newValue:'A/motion'});
    expect(tick(0)).toBe(0);
    events.get('storage')!({key,newValue:'A/still'});
    expect(tick(0)).toBeGreaterThan(0);
    events.get('storage')!({key,newValue:null});
    expect(markerChoice.mode).toBe('C');
    expect(setItem).toHaveBeenCalledTimes(1);
  }finally{vi.unstubAllGlobals();}
});
