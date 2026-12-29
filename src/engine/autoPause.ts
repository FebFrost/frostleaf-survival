import type { InputManager } from './input';
import type { HudController } from '../ui/hud';

/** Visibility requests a pause. Focus and pointer loss only release stale inputs. */
export function bindAutoPause(input: InputManager, hud: Pick<HudController, 'isBlocked' | 'pauseOnFocusLoss'>,
  canPause: () => boolean) {
  let pending = false;
  function flush() {
    // Also catch hidden startup and keep requests across a suspended ticker.
    if (!pending && !document.hidden) return;
    if (hud.isBlocked()) {
      pending = false;
    } else if (canPause()) {
      pending = false;
      hud.pauseOnFocusLoss();
    } else {
      // Finish non-interactive transitions without carrying input into play.
      pending = true;
      input.clearInput();
    }
  }
  const release = () => input.clearInput();
  document.addEventListener('mouseleave', event => {
    if (event.target === document) release();
  });
  window.addEventListener('blur', release);
  window.addEventListener('pagehide', release);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      release();
      flush();
    }
  });
  flush();
  return flush;
}
