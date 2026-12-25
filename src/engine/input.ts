import type { InputSnapshot } from '../core/world';

export class InputManager {
  private keysDown = new Set<string>();
  private lastHorizDir: -1 | 1 = 1;
  private lastDepthDir: -1 | 1 = 1;

  private sprintJustPressed = false;
  private jumpJustPressed = false;
  private leftClickJustPressed = false;
  private leftHeld = false;
  private rightClickJustPressed = false;
  private reloadJustPressed = false;
  private grenadeJustPressed = false;
  private interactJustPressed = false;
  private healJustPressed = false;
  private flashlightJustPressed = false;
  private toggleOutfitJustPressed = false;
  private weaponSlotJustPressed: 1 | 2 | 3 | 4 | null = null;
  private weaponWheelDelta = 0;

  private aimDeltaX = 0;
  private aimDeltaY = 0;
  private lastMouseX: number | null = null;
  private lastMouseY: number | null = null;

  lastKeyCode = '—';
  uiBlocked = false;

  onToggleInventory?: () => void;
  onToggleMap?: () => void;
  onToggleDebug?: () => void;
  onTogglePause?: () => void;

  attach(canvas: HTMLCanvasElement): void {
    window.addEventListener('keydown', (e) => {
      // Allow typing inside modal inputs (e.g. passcode safe input)
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        if (e.code === 'Escape') this.onTogglePause?.();
        return;
      }

      this.lastKeyCode = e.code;

      if (e.code === 'F1') {
        e.preventDefault();
        this.onToggleDebug?.();
        return;
      }
      if (e.code === 'Escape') {
        e.preventDefault();
        this.onTogglePause?.();
        return;
      }
      if (e.code === 'KeyI' || e.code === 'Tab') {
        e.preventDefault();
        this.onToggleInventory?.();
        return;
      }
      if (e.code === 'KeyM') {
        e.preventDefault();
        this.onToggleMap?.();
        return;
      }

      if (this.uiBlocked) return;

      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }

      const wasDown = this.keysDown.has(e.code);
      this.keysDown.add(e.code);

      if (e.code === 'KeyA' || e.code === 'ArrowLeft') this.lastHorizDir = -1;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') this.lastHorizDir = 1;
      if (e.code === 'KeyW' || e.code === 'ArrowUp') this.lastDepthDir = -1;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') this.lastDepthDir = 1;

      if (!wasDown) {
        if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.sprintJustPressed = true;
        if (e.code === 'Space') this.jumpJustPressed = true;
        if (e.code === 'KeyR') this.reloadJustPressed = true;
        if (e.code === 'KeyQ') this.grenadeJustPressed = true;
        if (e.code === 'KeyE') this.interactJustPressed = true;
        if (e.code === 'KeyH') this.healJustPressed = true;
        if (e.code === 'KeyF') this.flashlightJustPressed = true;
        if (e.code === 'KeyV') this.toggleOutfitJustPressed = true;
        if (e.code === 'Digit1') this.weaponSlotJustPressed = 1;
        if (e.code === 'Digit2') this.weaponSlotJustPressed = 2;
        if (e.code === 'Digit3') this.weaponSlotJustPressed = 3;
        if (e.code === 'Digit4') this.weaponSlotJustPressed = 4;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keysDown.clear();
      this.leftHeld = false;
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    canvas.addEventListener('mousedown', (e) => {
      if (this.uiBlocked) return;
      if (e.button === 0) {
        this.leftClickJustPressed = true;
        this.leftHeld = true;
      } else if (e.button === 2) {
        this.rightClickJustPressed = true;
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
    });

    window.addEventListener('mousemove', (e) => {
      if (this.uiBlocked) return;
      if (this.lastMouseX !== null && this.lastMouseY !== null) {
        const dx = typeof e.movementX === 'number' && Math.abs(e.movementX) > 0 ? e.movementX : e.clientX - this.lastMouseX;
        const dy = typeof e.movementY === 'number' && Math.abs(e.movementY) > 0 ? e.movementY : e.clientY - this.lastMouseY;
        this.aimDeltaX += dx;
        this.aimDeltaY += dy;
      }
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    });
  }

  sampleAndReset(): InputSnapshot {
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
      rightClickJustPressed: this.rightClickJustPressed,
      aimDeltaX: this.aimDeltaX,
      aimDeltaY: this.aimDeltaY,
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
    this.rightClickJustPressed = false;
    this.aimDeltaX = 0;
    this.aimDeltaY = 0;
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
