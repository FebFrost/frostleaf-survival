import { Container, Graphics } from 'pixi.js';

export const modes = ['A', 'B', 'C'] as const;
export type MarkerMode = typeof modes[number];
export interface MarkerChoice { mode: MarkerMode; still: boolean }
export const MARKER_HZ = .75;
const key = 'frostleaf.firstNight.marker.v2';
const legacyKey = 'frostleaf.firstNight.marker.v1';
const media = globalThis.window?.matchMedia?.('(prefers-reduced-motion: reduce)');
export const markerChoice: MarkerChoice = { mode:'C', still:false };
function read(value: string | null) {
  const [mode, motion] = (value ?? '').split('/');
  markerChoice.mode = mode === 'A' || mode === 'B' ? mode : 'C';
  markerChoice.still = motion === 'still';
}
function restore() {
  try {
    const storage = globalThis.window?.localStorage;
    const current = storage?.getItem(key);
    // Old comparisons were provisional. Carry only the user's motion preference.
    read(current ?? (storage?.getItem(legacyKey)?.endsWith('/still') ? 'C/still' : null));
  } catch { read(null); }
}
restore();
globalThis.window?.addEventListener?.('storage', event => {
  if (event.key === key && event.newValue !== null) read(event.newValue);
  else if (event.key === key || event.key === null) restore();
});
export function chooseMarker(mode: MarkerMode, still: boolean) {
  const value = mode + (still ? '/still' : '/motion');
  try { window.localStorage.setItem(key, value); } catch { return false; }
  read(value);
  return true;
}
export const reducedMotion = () => !!media?.matches;

// A cuts out for 40% of the shared cycle, C feathers into a 25% blackout.
// A circular amber falloff is drawn once. Only visibility, scale and alpha change.
export function makeMarker(root: Container, label: string, y: number, choice = markerChoice) {
  const group = root.addChild(new Container());
  group.label = label;
  group.y = y;
  const terminal = label === 'home-glint';
  const loot = label === 'loot-glint';
  const halo = group.addChild(new Graphics());
  for (let i = 12; i > 0; i--) {
    halo.ellipse(0, 0, i * 3, i * (terminal ? 1.22 : 2.7))
      .fill({color:0xffbe43, alpha:.012 + (12-i)*.009});
  }
  const star = group.addChild(new Graphics());
  const cross = group.addChild(new Graphics());
  cross.rect(-3,-13,6,26).rect(-13,-3,26,6).fill(0x452409)
    .rect(-2,-12,4,24).rect(-12,-2,24,4).fill(0xffce55)
    .rect(-1,-10,2,20).rect(-10,-1,20,2).fill(0xffffff);
  if (loot) {
    star.scale.set(.86);
    cross.scale.set(.86);
  }
  star.poly([0,-13, 3,-4, 12,0, 3,4, 0,13, -3,4, -12,0, -3,-4])
    .fill(0xffbe50).stroke({color:0x452409,width:2,join:'round'})
    .poly([0,-10, 2,-2, 9,0, 2,2, 0,10, -2,2, -9,0, -2,-2]).fill(0xfffbdf)
    .circle(0, 0, 3).fill(0xffffff);
  return (t:number, active = true, available = true) => {
    const phase = (t * MARKER_HZ) % 1;
    const still = choice.still || reducedMotion();
    const distance = Math.abs(phase - .5);
    const mode = choice.mode;
    group.visible = available && (still || mode === 'B' ||
      (mode === 'A' ? phase >= .2 && phase < .8 : phase >= .125 && phase < .875));
    cross.visible = mode === 'A';
    star.visible = !cross.visible;
    if (!group.visible) {
      group.alpha = 0;
      return 0;
    }
    const pulse = still ? .85 : mode === 'A' ? 1 :
      .5 + .5 * Math.cos(Math.PI * distance / (mode === 'B' ? .5 : .375));
    group.alpha = (active ? 1 : .8) * (.32 + .68 * pulse);
    group.scale.set((active ? 1 : .8) * (.48 + .58 * pulse));
    halo.alpha = .18 + .82 * pulse;
    return (active ? 1 : 0) * (.14 + .62 * pulse);
  };
}
