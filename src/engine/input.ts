import { settings } from './settings';
import type { InputSnapshot } from '../core/world';
import { VIEWPORT } from '../data/config';

export class InputManager {
  private keysDown = new Set<string>();
  private lastHorizDir: -1 | 1 = 1;
  private lastDepthDir: -1 | 1 = 1;

  private sprintJustPressed = false;
  private jumpJustPressed = false;
  private leftClickJustPressed = false;
  private leftHeld = false;
  private rightHeld = false;
  private rightClickJustPressed = false;
  private reloadJustPressed = false;
  private grenadeJustPressed = false;
  private interactJustPressed = false;
  private healJustPressed = false;
  private flashlightJustPressed = false;
  private toggleOutfitJustPressed = false;
  private weaponSlotJustPressed: 1 | 2 | 3 | 4 | null = null;
  private weaponWheelDelta = 0;

  private leftPressScreen?: InputSnapshot['aimScreen'];
  private pointer?: { x: number; y: number };
  private canvas?: HTMLCanvasElement;

  lastKeyCode = '—';
  private blocked = false;
  get uiBlocked() { return this.blocked; }
  set uiBlocked(value: boolean) {
    this.blocked = value;
    if (value) this.clearInput();
  }

  clearInput() {
    this.keysDown.clear();
    this.leftHeld = this.rightHeld = false;
    this.sampleAndReset();
  }

  onToggleInventory?: () => void;
  onToggleMap?: () => void;
  onToggleDebug?: () => void;
  onTogglePause?: () => void;

  attach(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => {
      // Allow typing inside modal inputs (e.g. passcode safe input)
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        if (e.code === 'Escape') this.onTogglePause?.();
        return;
      }

      this.lastKeyCode = e.code;

      const code = settings.resolve(e.code);
      if (code === 'Tab' && document.querySelector('#title-root .title-screen')) return;
      if (!code || e.repeat) return;
      if (code === 'F1') {
        e.preventDefault();
        this.onToggleDebug?.();
        return;
      }
      if (code === 'Escape') {
        e.preventDefault();
        this.onTogglePause?.();
        return;
      }
      if (code === 'KeyI' || code === 'Tab') {
        e.preventDefault();
        this.onToggleInventory?.();
        return;
      }
      if (code === 'KeyM') {
        e.preventDefault();
        this.onToggleMap?.();
        return;
      }

      if (this.uiBlocked) return;

      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        e.preventDefault();
      }

      const wasDown = this.keysDown.has(code);
      this.keysDown.add(code);

      if (code === 'KeyA' || code === 'ArrowLeft') this.lastHorizDir = -1;
      if (code === 'KeyD' || code === 'ArrowRight') this.lastHorizDir = 1;
      if (code === 'KeyW' || code === 'ArrowUp') this.lastDepthDir = -1;
      if (code === 'KeyS' || code === 'ArrowDown') this.lastDepthDir = 1;

      if (!wasDown) {
        if (code === 'ShiftLeft' || code === 'ShiftRight') this.sprintJustPressed = true;
        if (code === 'Space') this.jumpJustPressed = true;
        if (code === 'KeyR') this.reloadJustPressed = true;
        if (code === 'KeyQ') this.grenadeJustPressed = true;
        if (code === 'KeyE') this.interactJustPressed = true;
        if (code === 'KeyH') this.healJustPressed = true;
        if (code === 'KeyF') this.flashlightJustPressed = true;
        if (code === 'KeyV') this.toggleOutfitJustPressed = true;
        if (code === 'Digit1') this.weaponSlotJustPressed = 1;
        if (code === 'Digit2') this.weaponSlotJustPressed = 2;
        if (code === 'Digit3') this.weaponSlotJustPressed = 3;
        if (code === 'Digit4') this.weaponSlotJustPressed = 4;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(settings.resolve(e.code));
    });

    // Cover modal siblings too. Let the bag handle the same event locally.
    const stage = canvas.closest?.('#game-stage') ?? canvas;
    stage.addEventListener('contextmenu', e => e.preventDefault(), true);
    stage.addEventListener('mousedown', e => {
      if ((e as MouseEvent).button === 2 && e.target !== canvas) e.preventDefault();
    }, true);
    // Settings is a native dialog outside the stage; secondary presses must
    // not cancel a pending rebind in its pointerdown handler.
    canvas.ownerDocument?.addEventListener('contextmenu', e => {
      if ((e.target as Element).closest?.('dialog.settings')) e.preventDefault();
    }, true);
    canvas.ownerDocument?.addEventListener('pointerdown', e => {
      if (e.button === 2 && (e.target as Element).closest?.('dialog.settings')) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    canvas.addEventListener('mousedown', (e) => {
      if (this.uiBlocked) return;
      this.pointer = { x: e.clientX, y: e.clientY };
      if (e.button === 0) {
        // Preserve the down-event position if the pointer moves before the next sample.
        this.leftPressScreen = this.screenPoint(this.pointer);
        this.leftClickJustPressed = true;
        this.leftHeld = true;
      } else if (e.button === 2) {
        this.rightHeld = this.rightClickJustPressed = true;
      }
    });

    canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.uiBlocked) return;
        e.preventDefault();
        if (e.deltaY > 0) this.weaponWheelDelta += 1;
        else if (e.deltaY < 0) this.weaponWheelDelta -= 1;
      },
      { passive: false },
    );

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.leftHeld = false;
      if (e.button === 2) this.rightHeld = false;
    });

    window.addEventListener('mousemove', (e) => {
      if (this.uiBlocked) return;
      this.pointer = { x: e.clientX, y: e.clientY };
    });
  }

  private screenPoint(pointer?: { x: number; y: number }) {
    const rect = this.canvas?.getBoundingClientRect();
    return pointer && rect?.width && rect.height ? {
      x: (pointer.x - rect.left) * VIEWPORT.WIDTH / rect.width,
      y: (pointer.y - rect.top) * VIEWPORT.HEIGHT / rect.height,
    } : undefined;
  }

  sampleAndReset(): InputSnapshot {
    const aimScreen = this.screenPoint(this.pointer);
    const left = this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft');
    const right = this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight');
    const up = this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp');
    const down = this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown');
    let moveX = 0;
    if (left && right) moveX = this.lastHorizDir;
    else if (left) moveX = -1;
    else if (right) moveX = 1;

    let moveZ = 0;
    if (up && down) moveZ = this.lastDepthDir;
    else if (up) moveZ = -1;
    else if (down) moveZ = 1;

    const snap: InputSnapshot = {
      moveX: this.uiBlocked ? 0 : moveX,
      moveZ: this.uiBlocked ? 0 : moveZ,
      downHeld: !this.uiBlocked && (this.keysDown.has('KeyC') || this.keysDown.has('ControlLeft')),
      sprintHeld: !this.uiBlocked && (this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight')),
      sprintJustPressed: this.sprintJustPressed,
      jumpJustPressed: this.jumpJustPressed,
      leftClickJustPressed: this.leftClickJustPressed,
      leftHeld: !this.uiBlocked && this.leftHeld,
      rightHeld: !this.uiBlocked && this.rightHeld,
      rightClickJustPressed: this.rightClickJustPressed,
      aimScreen,
      leftPressScreen: this.leftPressScreen,
      aimDeltaX: 0,
      aimDeltaY: 0,
      reloadJustPressed: this.reloadJustPressed,
      grenadeJustPressed: this.grenadeJustPressed,
      interactJustPressed: this.interactJustPressed,
      healJustPressed: this.healJustPressed,
      flashlightJustPressed: this.flashlightJustPressed,
      toggleOutfitJustPressed: this.toggleOutfitJustPressed,
      weaponSlotJustPressed: this.weaponSlotJustPressed,
      weaponWheelDelta: this.weaponWheelDelta,
    };

    this.sprintJustPressed = false;
    this.jumpJustPressed = false;
    this.leftClickJustPressed = false;
    this.leftPressScreen = undefined;
    this.rightClickJustPressed = false;
    this.reloadJustPressed = false;
    this.grenadeJustPressed = false;
    this.interactJustPressed = false;
    this.healJustPressed = false;
    this.flashlightJustPressed = false;
    this.toggleOutfitJustPressed = false;
    this.weaponSlotJustPressed = null;
    this.weaponWheelDelta = 0;

    return snap;
  }
}
