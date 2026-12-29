import type { NightState } from './contracts';
import type { FirstNightWorld } from './world';

const milestones = [
  'fn_boards', 'fn_gap', 'fn_meds', 'fn_food', 'fn_pistol', 'fn_near', 'fn_far',
  'fn_ordnance', 'fn_power', 'fn_coat', 'fn_warmed', 'home', 'fn_rested',
] as const;

// Finished saves predating the bed remain free to explore. In new games natural
// dawn settles survival, but explicitly leaves the bed lesson outstanding.
export function tutorialFinished(n: NightState): boolean {
  return n.flags.fn_rested ?? n.completed;
}

export function tutorialProgress(w: FirstNightWorld): {done:number; total:number} {
  const n = w.night, f = n.flags;
  // The medical kit has always been beyond the gap. Rations used to be before it.
  const crossed = f.fn_gap ?? !!(f.fn_meds || f.fn_pistol || f.fn_warmed || n.home);
  let done = 0;
  for (const key of milestones) {
    if (key === 'home' ? n.home : key === 'fn_gap' ? crossed : f[key]) done++;
  }
  return {done, total:milestones.length};
}

function safeToGuide(w: FirstNightWorld): boolean {
  return !w.player.dead && !w.fallPit && !w.sleeping && w.transitionState === 'none';
}

// The same cold player may see a bed, fire or movement lesson indoors.
function emergency(text:string) {
  return text === '极寒' || text.startsWith('极寒 · ');
}

export function withTutorialProgress(w: FirstNightWorld, text: string): string {
  if (!text.trim() || !safeToGuide(w)) return '';
  if (tutorialFinished(w.night) || emergency(text)) return text;
  const {done,total} = tutorialProgress(w);
  return text + ' (' + done + '/' + total + ')';
}

// Local to the bottom cue. A load replaces the night object and must never
// replay the celebration, even when the loaded slot is the dawn autosave.
export function createRestCue(w: FirstNightWorld) {
  let night = w.night;
  let finished = tutorialFinished(night);
  let remaining = 0;
  return (dt:number): string => {
    if (night !== w.night) {
      night = w.night;
      finished = tutorialFinished(night);
      remaining = 0;
    }
    if (!finished && night.flags.fn_rested) remaining = 5;
    finished = tutorialFinished(night);
    if (!remaining || !safeToGuide(w) || emergency(w.hint)) return '';
    remaining = Math.max(0,remaining-dt);
    const {done,total} = tutorialProgress(w);
    return done === total ? '天亮了 · 自由探索 (' + done + '/' + total + ')' : '';
  };
}
