interface DragSource {
  bound: number;
  drop: (to:number)=>void;
}

// Capture on the original button so a short press still generates its normal click.
export function bagDrag(shell:HTMLElement, resolve:(button:HTMLButtonElement)=>DragSource|null) {
  type Drag = DragSource & {
    id:number; x:number; y:number; button:HTMLButtonElement;
    ghost?:HTMLImageElement; target?:HTMLButtonElement; snapped?:boolean;
  };
  let drag:Drag|undefined;
  let suppress = false;

  function finish(cancelled = true) {
    const d = drag;
    if (!d) return;
    drag = undefined;
    suppress = cancelled || !!d.ghost;
    window.removeEventListener('blur',cancel);
    document.removeEventListener('visibilitychange',cancel);
    d.ghost?.remove();
    d.button.classList.remove('bag-origin');
    d.target?.classList.remove('bag-target');
    shell.classList.remove('bag-dragging');
    if (d.button.hasPointerCapture(d.id)) d.button.releasePointerCapture(d.id);
  }
  function cancel() { finish(); }

  shell.ondragstart = e => {
    if ((e.target as Element).closest('.bag-cell')) e.preventDefault();
  };
  shell.onpointerdown = e => {
    if (e.button !== 0 || e.pointerType !== 'mouse' || drag) return;
    suppress = false;
    const button = (e.target as Element).closest<HTMLButtonElement>('button.bag-cell');
    if (!button || button.disabled) return;
    const source = resolve(button);
    if (!source) return;
    try { button.setPointerCapture(e.pointerId); } catch { return; }
    drag = { ...source, button, id:e.pointerId, x:e.clientX, y:e.clientY };
    window.addEventListener('blur',cancel);
    document.addEventListener('visibilitychange',cancel);
  };

  function update(d:Drag, e:PointerEvent) {
    const {clientX:x,clientY:y} = e;
    if (!d.ghost) {
      if (Math.hypot(x-d.x,y-d.y)<5) return;
      const image = d.button.querySelector('img');
      if (!image) return cancel();
      d.ghost = image.cloneNode() as HTMLImageElement;
      d.ghost.className = 'bag-drag-icon';
      d.ghost.style.width = d.button.getBoundingClientRect().width+'px';
      document.body.append(d.ghost);
      shell.classList.add('bag-dragging');
      d.button.classList.add('bag-origin');
    }
    // Pointer capture retargets the event. Hit-test the live layout in viewport pixels.
    const hit = document.elementFromPoint(x,y)?.closest<HTMLButtonElement>('button[data-gear]');
    const box = hit?.getBoundingClientRect();
    const target = hit && box && shell.contains(hit) && Number(hit.dataset.gear)!==d.bound &&
      x>=box.left && x<box.right && y>=box.top && y<box.bottom ? hit : undefined;
    if (target !== d.target) {
      d.target?.classList.remove('bag-target');
      d.target = target;
      target?.classList.add('bag-target');
      if (target && !target.querySelector('img')) {
        // Paint inside the cell, before its number, so the keycap stays on top.
        d.snapped = true;
        d.ghost.className = '';
        d.ghost.style.cssText = 'pointer-events:none;inset:9%;width:82%;height:82%;opacity:.9';
        target.prepend(d.ghost);
      } else if (d.snapped) {
        d.snapped = false;
        d.ghost.className = 'bag-drag-icon';
        d.ghost.style.cssText = 'width:'+d.button.getBoundingClientRect().width+'px';
        document.body.append(d.ghost);
      }
    }
    if (d.snapped) return;
    // Leave the resident item and the arrow visible while previewing an exchange.
    d.ghost.style.transform = target && box
      ? `translate3d(${box.left}px,${y}px,0) translate(-132%,-50%) scale(.78)`
      : `translate3d(${x}px,${y}px,0) translate(-50%,-50%)`;
  }
  shell.onpointermove = e => {
    if (!drag || drag.id!==e.pointerId) return;
    if (!(e.buttons & 1)) return cancel();
    update(drag,e);
  };
  shell.onpointerup = e => {
    const d = drag;
    if (!d || d.id!==e.pointerId || e.button!==0) return;
    update(d,e);
    finish(false);
    if (d.target && shell.isConnected) d.drop(Number(d.target.dataset.gear));
  };
  shell.onlostpointercapture = shell.onpointercancel = e => {
    if (e.pointerId===drag?.id) cancel();
  };
  return {
    cancel,
    active:()=>!!drag,
    skipClick(e:MouseEvent) {
      if (!suppress || !e.detail) return false;
      suppress = false;
      e.preventDefault();
      return true;
    },
  };
}
