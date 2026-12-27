import type { NightState, NightZone } from './contracts';
import type { FirstNightWorld } from './world';

const gateId = 'fn_works_gate';

export function shutterState(n: NightState) {
  return n.flags.fn_works_gate ? 'open' : n.flags.fn_works_power ? 'moving' : 'locked';
}

function lock(open: boolean) {
  return `<path fill="none" stroke="currentColor" stroke-width="2" d="${open ? 'M9 8V4a3 3 0 0 1 6 0v1' : 'M5 8V5a3 3 0 0 1 6 0v3'}"/>
    <path fill="currentColor" fill-rule="evenodd" d="M2 7h12v8H2zM7 9h2v4H7z"/>`;
}

function sign(n: NightState) {
  const state = shutterState(n);
  if (state === 'moving') return `<text x="8" y="13" fill="currentColor" font-size="14" font-weight="bold" text-anchor="middle">${Math.ceil(n.worksSeconds ?? 0)}<tspan font-size="10">s</tspan></text>`;
  return lock(state === 'open');
}

export function gateBadge(n: NightState, compact = false) {
  const state = shutterState(n);
  const label = state === 'open' ? '已开启' : state === 'locked' ? '未通电' : `开启中，剩余 ${Math.ceil(n.worksSeconds ?? 0)} 秒`;
  return `<span class="works-badge" data-gate="${state}" aria-label="A-01 ${label}" title="${label}">
    ${compact ? '' : 'A-01'}<svg viewBox="0 0 16 16" aria-hidden="true">${sign(n)}</svg></span>`;
}

// The key occupies a reserved gutter. Its leader runs between rows, away from the home glyph.
export function miniGate(n: NightState, x: number, y: number) {
  return `<g class="works-mini" data-gate="${shutterState(n)}">
    <path d="M${x+7} ${y+4}v3H149l4 -5" fill="none" stroke="currentColor" stroke-dasharray="2 2"/>
    <g transform="translate(152 ${y-8})">
      <path fill="#08090cda" d="M0 0h44v16H0z"/>
      <g class="works-symbol">${sign(n)}</g>
      <text x="19" y="12" fill="#fff" font-size="10" font-weight="bold">A-01</text>
    </g></g>`;
}

const symbols = {
  door:'M3 15V2h10v13M1 15h14M9 9h2',
  power:'M9 1 3 9h5l-1 6 6-9H8z',
  gate:'M2 15V2h12v13M4 5h8M4 8h8M4 11h8',
  supply:'M1 5h14v9H1zM3 5V2h10v3M6 9h4M8 7v4',
};

export function worksRoute(w: FirstNightWorld, zone: NightZone): string {
  if (zone.id !== 'fn_siding' && zone.siteId !== 'fn_siding') return '';
  const scale = (x: number) => 100*x/zone.width;
  const marker = (id: string, x: number, label: string, icon: keyof typeof symbols, locked=false) =>
    `<span data-point="${id}" class="works-point ${locked ? 'locked' : ''}" style="left:${scale(x)}%">
      <svg viewBox="0 0 16 16" aria-hidden="true">${locked ? lock(false) :
        `<path d="${symbols[icon]}" stroke="currentColor" stroke-width="1.7" fill="none"/>`}</svg>${label}</span>`;
  const doors = zone.exits.filter(e => zone.siteId || e.targetZone === 'fn_works').map(e => {
    const label = zone.id === 'fn_works_control' && e.targetZone === 'fn_works'
      ? `<span>${w.zones[e.targetZone].name} · ${gateBadge(w.night)}</span>`
      : e.label.replace(' · ','');
    return marker(e.id,e.x,label,'door',e.requires?.some(flag=>!w.night.flags[flag]));
  });
  const objects = zone.objects.map(o => {
    if (o.id === gateId) return marker(o.id,o.x,gateBadge(w.night),'gate');
    if (o.id === 'fn_works_power') return marker(o.id,o.x,'电闸','power');
    if (o.id === 'fn_works_supply' && !w.night.flags[o.id]) return marker(o.id,o.x,'补给','supply');
    return '';
  });
  return `<div class="works-route"><div>${doors.join('')}${objects.join('')}
    <span class="works-player" aria-label="当前位置" style="left:${scale(w.player.x)}%"></span></div></div>`;
}

const unit = (x: number) => Math.min(1,Math.max(0,x));

// Keep an edge arrow until the target is comfortably inside the camera, then point down.
export function worksCue(w: FirstNightWorld) {
  const { flags } = w.night;
  const p = w.player;
  if (!flags.fn_works_power || flags.fn_works_passed || p.dead || w.falling ||
      w.transitionState !== 'none') return null;
  const zone = w.getZone();
  const control = zone.id === 'fn_works_control';
  const target = control ? zone.exits.find(e=>e.targetZone === 'fn_works') :
    zone.id === 'fn_works' ? zone.objects.find(o=>o.id === gateId) : null;
  if (!target) return null;
  const distance = control ? p.x-target.x : target.x-p.x;
  if (distance < 120) return null;
  const screen = (target.x-w.cameraX)/w.viewWidth;
  const edge = control ? screen : 1-screen;
  // Leave both upper HUD corners clear and arc around the physical A-01 plate.
  const blend = unit((edge-.12)/.18);
  const above = ((target.z ?? zone.floorY) - ('height' in target ? target.height ?? 250 : 160) - w.cameraY-30)/w.viewHeight;
  const offset = (control ? .09 : -.09) * (1-unit((blend-.64)/.36));
  const x = Math.min(.95,Math.max(.05,screen+offset));
  const y = .52 + (Math.max(.13,above)-.52)*blend;
  const aimX = (p.x + p.aimOffsetX-w.cameraX)/w.viewWidth;
  const aimY = (p.y-52+p.aimOffsetY-w.cameraY)/w.viewHeight;
  if (Math.abs(aimX-x)<.061 && aimY-y<.075 && aimY-y>-.14) return null;
  const turn = unit((blend-.4)/.6);
  return { x,y,angle:(control ? 180 : 0) + (control ? -90 : 90)*turn,
    opacity:unit((distance-120)/100)*.9 };
}

// Only the symbol changes on a timer tick. Do not replace HUD buttons under the pointer.
export class WorksGuide {
  private mini?: SVGGElement;
  private cue?: HTMLElement;
  private previous = '';

  bind(root: HTMLElement) {
    this.mini = root.querySelector<SVGGElement>('.works-mini') ?? undefined;
    this.cue = undefined;
    this.previous = '';
  }

  update(root: HTMLElement, w: FirstNightWorld, blocked: boolean) {
    if (!this.mini) return;
    const n = w.night;
    const seconds = Math.ceil(n.worksSeconds ?? 0);
    const state = shutterState(n);
    const key = state + seconds;
    if (this.previous !== key) {
      this.previous = key;
      this.mini.dataset.gate = state;
      this.mini.querySelector('.works-symbol')!.innerHTML = sign(n);
      if (this.cue) this.cue.querySelector('b')!.textContent = seconds ? seconds+'s' : '';
    }
    const point = !blocked && worksCue(w);
    if (!point) {
      if (this.cue) this.cue.hidden = true;
      return;
    }
    if (!this.cue) {
      this.cue = document.createElement('div');
      this.cue.className = 'works-cue';
      this.cue.innerHTML = `<svg viewBox="0 0 20 20"><path d="M5 3l10 7-10 7 2-7z" fill="currentColor"/></svg><b>${seconds ? seconds+'s' : ''}</b>`;
      root.append(this.cue);
    }
    this.cue.hidden = false;
    this.cue.style.left = point.x*100+'%';
    this.cue.style.top = point.y*100+'%';
    this.cue.style.opacity = String(point.opacity);
    this.cue.style.setProperty('--turn',point.angle+'deg');
  }
}
