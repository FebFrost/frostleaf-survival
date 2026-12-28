import { ITEM_DEFS, WEAPON_DEFS } from '../data/items';
import type { NightItem, NightState } from './contracts';
import { isNightItem, NIGHT_ITEM_NAMES, type ItemChange } from './pickupReceipt';

const art: Partial<Record<NightItem,string>> = {
  food:'./assets/firstNight/ration.png',
  coat:'./assets/firstNight/coat_field.png',
  wood:'./assets/firstNight/firewood.png',
  axe:WEAPON_DEFS.axe.icon, crowbar:WEAPON_DEFS.crowbar.icon,
  pistol:WEAPON_DEFS.pistol.icon, mp5:WEAPON_DEFS.mp5.icon,
};

interface Line { source:string; changes:ItemChange[] }

// One visible line at a time. Only adjacent receipts with the same source can combine.
export class ItemFeed {
  private session?:NightState;
  private lines:Line[] = [];
  private elapsed = 0;
  private rendered?:Line;

  private sync(night:NightState) {
    if (night === this.session) return;
    this.session = night;
    this.lines = [];
    this.elapsed = 0;
  }

  receive(night:NightState, payload:Record<string,unknown>) {
    if (!Array.isArray(payload.itemChanges)) return false;
    this.sync(night);
    const changes:ItemChange[] = [];
    for (const part of payload.itemChanges) {
      if (typeof part?.id === 'string' && isNightItem(part.id) && Number.isSafeInteger(part.delta) && part.delta)
        changes.push({id:part.id,delta:part.delta});
    }
    if (!changes.length) return false;
    const label = typeof payload.source === 'string' ? payload.source.trim() : '';
    const direct = label.replace(/\s*×\s*\d+$/,'').replace('手雷','手榴弹') ===
      changes.map(c=>NIGHT_ITEM_NAMES[c.id]).join('与');
    const source = direct ? '' : label;
    for (const change of changes) {
      const tail = this.lines.at(-1);
      if (tail && tail.source === source && (this.lines.length > 1 || this.elapsed < .75)) {
        const same = tail.changes.find(c=>c.id === change.id && Math.sign(c.delta) === Math.sign(change.delta));
        if (same || tail.changes.length < 2) {
          if (same) same.delta += change.delta;
          else tail.changes.push(change);
          // Invalidate the rendered line without resetting its age indefinitely.
          this.lines[this.lines.length-1] = {...tail};
          continue;
        }
      }
      this.lines.push({source,changes:[change]});
    }
    return true;
  }

  // Called only for unobstructed gameplay frames, never on a wall-clock timer.
  show(node:HTMLElement, night:NightState, dt:number) {
    this.sync(night);
    if (this.lines.length && this.elapsed >= this.duration) {
      this.lines.shift();
      this.elapsed = 0;
    }
    const line = this.lines[0];
    if (this.rendered !== line) {
      this.rendered = line;
      node.replaceChildren();
      if (line) renderLine(node,line);
    }
    if (!line) return;
    const remaining = this.duration - this.elapsed;
    if (remaining < .3 || !this.elapsed) node.style.opacity = String(Math.min(1,remaining/.3));
    this.elapsed += dt;
  }

  private get duration() { return this.lines.length > 1 ? 1.65 : 2.65; }
}

function renderLine(node:HTMLElement, {source,changes}:Line) {
  if (source) {
    const origin = document.createElement('small');
    origin.textContent = source;
    node.append(origin);
  }
  for (const {id,delta} of changes) {
    const entry = document.createElement('span');
    entry.className = delta > 0 ? 'gain' : 'loss';
    const icon = art[id] ?? ITEM_DEFS[id]?.icon;
    if (icon) {
      const img = document.createElement('img');
      img.alt = '';
      img.onerror = () => img.remove();
      img.src = icon;
      entry.append(img);
    }
    const amount = document.createElement('b');
    amount.textContent = (delta > 0 ? '+' : '−') + Math.abs(delta);
    entry.append(NIGHT_ITEM_NAMES[id],amount);
    node.append(entry);
  }
}
