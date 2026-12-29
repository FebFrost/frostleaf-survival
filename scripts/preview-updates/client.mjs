/** Native module injected into dev HTML only. The HTML revision, not the first
 * poll, identifies what the player actually loaded. */
const initial = new URL(import.meta.url).searchParams.get('revision');
const installed = Symbol.for('frostleaf.previewUpdates');

if (initial && !window[installed]) {
  window[installed] = true;
  watchRevision(initial);
}

function watchRevision(baseline) {
  let timer;
  let active = false;
  let pending = false;
  let notified = false;

  const available = () => !document.hidden && navigator.onLine !== false;

  async function check() {
    clearTimeout(timer);
    if (!available()) return;
    if (active) {
      pending = true;
      return;
    }
    active = true;
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch('/__frostleaf_updates/revision', {
        cache: 'no-store', signal: controller.signal,
      });
      if (!response.ok) return;
      const { revision } = await response.json();
      if (available() && typeof revision === 'string' && revision.trim() &&
          revision !== baseline && !notified) {
        showNotice();
        // The page remains outdated even if later revisions arrive. Keep
        // polling, but never recreate or expand a dismissed notice.
        notified = true;
      }
    } catch {
      // A dev-server restart or an interrupted response can wait for the next poll.
    } finally {
      clearTimeout(deadline);
      active = false;
      if (available()) timer = setTimeout(check, pending ? 0 : 4000);
      pending = false;
    }
  }

  document.addEventListener('visibilitychange', check);
  window.addEventListener('online', check);
  window.addEventListener('offline', check);
  window.addEventListener('pageshow', event => { if (event.persisted) check(); });
  check();
}

function showNotice() {
  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host {
        all: initial; position: fixed; z-index: 2147483647;
        right: max(8px, env(safe-area-inset-right)); top: 50%; transform: translateY(-50%);
        color: #eef6f7; font: 14px/1.5 system-ui, sans-serif; color-scheme: dark;
      }
      [hidden] { display: none }
      section, button {
        box-sizing: border-box; border: 1px solid #64808b; border-radius: 5px;
        background: #172833; color: inherit;
      }
      section, #open { box-shadow: 0 4px 18px #05151f59 }
      section {
        position: absolute; right: 0; top: calc(100% + 6px);
        max-height: calc(50vh - 30px); overflow: auto;
        width: min(216px, 94vw); padding: 12px 14px; border-left: 3px solid #afd4da;
        background: linear-gradient(125deg,#233b47,#14232efc);
      }
      p { color: #c4d7df; margin: 0 0 11px; font-size: 13px }
      footer { display: flex; gap: 8px }
      button { cursor: pointer; font: inherit; min-height: 32px; padding: 4px 9px; flex: 1 }
      #refresh { background: #c6dee3; color: #11242f }
      #open { font-size: 13px; color: #c6dee3; white-space: nowrap }
      #open.quiet:not([aria-expanded="true"]) { opacity: .84; box-shadow: none }
      button:hover, button:focus-visible { outline: 2px solid #e6f6ff; outline-offset: 1px }
    </style>
    <button type="button" id="open" aria-expanded="false" aria-controls="details" aria-label="有资源更新">↻ 有资源更新</button>
    <section id="details" aria-label="资源更新" hidden>
      <p>刷新前请先保存当前进度</p>
      <footer>
        <button type="button" id="refresh">刷新</button>
        <button type="button" id="later">稍后</button>
      </footer>
    </section>
  `;
  const panel = root.querySelector('section');
  const open = root.querySelector('#open');
  const refresh = root.querySelector('#refresh');
  const later = root.querySelector('#later');

  // Leave mouseup and keyup alone: the game must still release held controls.
  for (const type of ['pointerdown', 'mousedown', 'click', 'dblclick', 'contextmenu', 'wheel']) {
    root.addEventListener(type, event => {
      event.stopPropagation();
      if (type === 'mousedown' || type === 'contextmenu') event.preventDefault();
    });
  }
  root.addEventListener('keydown', event => {
    if (['Enter', ' ', 'Tab'].includes(event.key)) {
      event.stopPropagation();
      if (event.repeat && event.key !== 'Tab') event.preventDefault();
    }
  });

  // Keep the trigger stationary. A second click at the same point can only
  // toggle the panel, never hit the refresh action below it.
  function expand(show) {
    panel.hidden = !show;
    open.setAttribute('aria-expanded', String(show));
  }
  open.onclick = () => expand(panel.hidden);
  later.onclick = () => {
    expand(false);
    open.textContent = '↻ 更新';
    open.className = 'quiet';
  };
  refresh.onclick = event => {
    if (panel.hidden || !event.isTrusted || refresh.disabled) return;
    refresh.disabled = true;
    window.location.reload();
  };

  function place() {
    // Keep native modal dialogs above us. Their contents may be replaced on close.
    const parent = document.fullscreenElement || document.documentElement;
    if (parent !== host.parentNode) parent.append(host);
  }
  document.addEventListener('fullscreenchange', place);
  place();
}
