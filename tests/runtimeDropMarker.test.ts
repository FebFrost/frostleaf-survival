import { expect, it } from 'vitest';
import { Sprite } from 'pixi.js';
import { MemoryStorage } from '../src/core/save';
import { GameWorld } from '../src/core/world';
import { InputManager } from '../src/engine/input';
import { HD2DRenderer } from '../src/engine/renderer';
import { markerChoice, modes } from '../src/firstNight/markerMotion';
import { FirstNightWorld } from '../src/firstNight/world';

it.each([true,false])('reuses one glint without flashing the drop body and removes it after collection (night=%s)',night=>{
  const w=night ? new FirstNightWorld(new MemoryStorage()) : new GameWorld(new MemoryStorage());
  const r=new HD2DRenderer();
  r['mountWorldLayers']();
  const d={uid:'drop1',itemId:'medicine',count:1,x:720,y:440,z:530,alt:90,vAlt:0,bobPhase:0,age:0};
  w.getRuntime().drops.push(d);
  r['renderDrops'](w);
  const node=r['dropNodes'].get(d.uid)!;
  const [body,star]=node.item.children;
  expect(body).toBeInstanceOf(Sprite);
  expect(node.root.children).toHaveLength(2);
  expect(node.item.children).toHaveLength(2);
  const previous={...markerChoice};
  try {
    for (const mode of modes) {
      Object.assign(markerChoice,{mode,still:false});
      let lit=0;
      for (let i=0;i<80;i++) {
        d.z=530+i;
        d.bobPhase=i*.2;
        d.alt=90-i;
        r['animClock']=(i+.5)/60;
        r['renderDrops'](w);
        expect(node.root.getChildrenByLabel('loot-glint',true)).toEqual([star]);
        expect(body.visible && body.alpha===1 && node.item.visible).toBe(true);
        expect(node.item.scale.x).toBeCloseTo(w.getDepthScale(d.z));
        expect(node.item.y).toBeCloseTo(-d.alt + 4*Math.sin(d.bobPhase));
        expect(star.y).toBeLessThan(body.y-14);
        if (star.visible) lit++;
      }
      expect(lit).toBe({A:48,B:80,C:60}[mode]);
    }
    markerChoice.still=true;
    r['animClock']=0;
    r['renderDrops'](w);
    expect(star.visible).toBe(true);
    d.count=0;
    r['renderDrops'](w);
    expect(star.visible).toBe(false);
    d.count=1;
  } finally { Object.assign(markerChoice,previous); }
  Object.assign(d,{x:w.player.x,z:w.player.z,alt:0});
  const before=w.inventory.getCount('medicine');
  w.step(1/60,new InputManager().sampleAndReset());
  expect(w.inventory.getCount('medicine')).toBe(before+1);
  r['renderDrops'](w);
  expect(r['dropNodes'].size).toBe(0);
  expect([node.root,node.item,body,star].every(n=>n.destroyed)).toBe(true);
  expect(r['depthContainer'].getChildrenByLabel('loot-glint',true)).toHaveLength(0);
});
