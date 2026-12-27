import { describe, expect, it, vi } from 'vitest';
import { GameWorld, type InputSnapshot } from '../src/core/world';
import { MemoryStorage } from '../src/core/save';
import { civilianFrame } from '../src/core/civilianPatrol';
import type { CoverBox } from '../src/data/cover';

const input: InputSnapshot = {
  moveX: 0, moveZ: 0, downHeld: false, sprintHeld: false, sprintJustPressed: false,
  jumpJustPressed: false, leftClickJustPressed: false, leftHeld: false,
  rightClickJustPressed: false, aimDeltaX: 0, aimDeltaY: 0, reloadJustPressed: false,
  grenadeJustPressed: false, interactJustPressed: false, healJustPressed: false,
  flashlightJustPressed: false, weaponSlotJustPressed: null,
};

const homes = { worker: 'base_1f', quilter: 'base_2f', traveller: 'base_roof' };
type Visitor = keyof typeof homes;
function visit(kind: Visitor) {
  const w = new GameWorld(new MemoryStorage());
  const zone = homes[kind];
  const spawn = w.getZone(zone).initialSpawns.find(s => s.kind === kind)!;
  w.enterZoneImmediate(zone, spawn.x - 180, spawn.z);
  const npc = w.getRuntime().monsters.find(m => m.kind === kind)!;
  return { w, npc };
}

describe('Northern civilian walking', () => {
  it.each(['worker','quilter','traveller'] as const)('%s walks continuous lanes at 20–120 Hz', kind => {
    const distances: number[] = [];
    const transitions: number[] = [];
    for (const fps of [20,30,60,120]) {
      const { w, npc } = visit(kind);
      const frames = new Set<number>();
      const positions = [npc.x];
      let distance = 0, switches = 0, turns = 0, stillSteps = 0, ticks = 0, longest = 0;
      for (let i=0; i<20*fps; i++) {
        const { x, facing, state } = npc;
        w.step(1/fps,input);
        const delta = Math.abs(npc.x-x);
        distance += delta;
        positions.push(npc.x);
        if (npc.state !== state) switches++;
        if (npc.facing !== facing) turns++;
        const frame = civilianFrame(npc);
        if (frame !== undefined) frames.add(frame);
        if (delta === 0 && (frame !== undefined || npc.state === 'patrol')) stillSteps++;
        ticks = delta > 0 ? ticks + 1 : 0;
        longest = Math.max(longest, ticks);
      }
      expect(longest/fps).toBeGreaterThan(2.8);
      expect(Math.max(...positions)-Math.min(...positions)).toBeGreaterThan(120);
      expect(Math.max(...positions.slice(1).map((x,i)=>Math.abs(x-positions[i])*fps))).toBeLessThan(50);
      expect(stillSteps).toBe(0);
      expect(frames.size).toBe(6);
      expect(turns).toBeLessThanOrEqual(5);
      expect(switches).toBeLessThanOrEqual(11);
      distances.push(distance);
      transitions.push(switches);
    }
    expect(Math.max(...distances)-Math.min(...distances)).toBeLessThan(.1);
    expect(new Set(transitions).size).toBe(1);
  });

  it.each(['worker','quilter','traveller'] as const)('%s stops to talk, ignores small player shifts and resumes', kind => {
    const {w,npc} = visit(kind);
    for(let i=0;i<55;i++) w.step(1/60,input);
    const x = npc.x;
    w.player.x = x+40;
    w.step(1/60,input);
    expect(w.getActiveInteractPrompt()?.id).toBe(npc.uid);
    expect(w.tryInteract()).toBe(true);
    expect(w.drainEvents().some(e=>e.type==='dialogue')).toBe(true);
    for(let i=0;i<100;i++) {
      w.player.x=x+(i%2?5:-5);
      w.step(1/60,input);
      expect(npc.facing).toBe(1);
      expect(npc.x).toBe(x);
      expect(civilianFrame(npc)).toBeUndefined();
    }
    w.player.x=x+150;
    for(let i=0;i<60;i++) w.step(1/60,input);
    expect(Math.abs(npc.x-x)).toBeGreaterThan(10);
  });

  it('turns before a solid platform and furniture without shuffling against either face',()=>{
    const {w,npc}=visit('worker');
    const boxes: CoverBox[] = [
      {id:'test-table',xMin:870,xMax:911,zMin:600,zMax:620,solid:true,bottom:0,top:35,propIndex:0},
      {id:'test-platform',xMin:1010,xMax:1080,zMin:610,zMax:650,solid:true,bottom:63,top:81,platformIndex:0},
    ];
    vi.spyOn(w,'activeCover').mockReturnValue(boxes);
    const xs:number[]=[];
    let changes=0;
    for(let i=0;i<900;i++){
      const state=npc.state;
      w.step(1/60,input);
      xs.push(npc.x);
      if(state!==npc.state)changes++;
    }
    expect(Math.min(...xs)).toBeGreaterThan(911+npc.width*.4);
    expect(Math.max(...xs)).toBeLessThan(1010-npc.width*.4);
    expect(Math.max(...xs)-Math.min(...xs)).toBeGreaterThan(55);
    expect(changes).toBeLessThan(12);
  });
});
