import type { InputManager } from './input';
import type { HudController } from '../ui/hud';

/** The stage contains both the canvas and all HUD controls, excluding letterboxing. */
export function bindAutoPause(input: InputManager, hud: Pick<HudController, 'isBlocked' | 'pauseOnFocusLoss'>,
  canPause: () => boolean) {
  let pending = false;
  let firstPlay = true;
  function flush() {
    // Async initialization may miss blur even for a visible side-by-side window.
    // Only probe focus once, after the title is gone, never on ordinary resumes.
    if (firstPlay && !hud.isBlocked()) {
      firstPlay = false;
      if (document.hasFocus() === false) pending = true;
    }
    if (document.hidden && !hud.isBlocked()) pending = true;
    if (!pending) return;
    if (hud.isBlocked()) {
      pending = false;
    } else if (canPause()) {
      pending = false;
      hud.pauseOnFocusLoss();
    } else {
      // Finish non-interactive transitions without carrying input into play.
      input.clearInput();
    }
  }
  function leave() {
    input.clearInput();
    pending = !hud.isBlocked();
    flush();
  }
  const stage = document.getElementById('game-stage')!;
  stage.addEventListener('mouseleave', event => {
    if (event.target !== stage) return;
    // A full-screen overlay (notably the sleep fade) can take the pointer
    // without the mouse actually leaving the stage.
    if (event.relatedTarget) {
      const r = stage.getBoundingClientRect();
      if (event.clientX >= r.left && event.clientX < r.right &&
          event.clientY >= r.top && event.clientY < r.bottom) return;
    }
    leave();
  });
  document.addEventListener('mouseleave', event => {
    if (event.target === document) leave();
  });
  window.addEventListener('blur', leave);
  window.addEventListener('pagehide', leave);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) leave();
  });
  flush();
  return flush;
}
