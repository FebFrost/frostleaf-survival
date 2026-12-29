import { hasNightSave, nightSaveInfo, openNight, testSeed } from '../firstNight/menuLink';
import { openTitleLoads, prototypeInfo } from './titleLoads';
import './titlePack.css';
import type { FirstNightWorld } from '../firstNight/world';
import { NIGHT_SLOTS, type NightSlot } from '../firstNight/contracts';
import { dialogueHints, keyHints, keyLabel, weaponKeys } from '../engine/settings';
import { openSettings } from './settingsDialog';
import { CRAFTING_RECIPES, ITEM_DEFS, MERCHANT_OFFERS, SLOT_TO_WEAPON, WEAPON_DEFS } from '../data/items';
import { QUEST_DEFS } from '../data/quests';
import { ZONE_DEFS, ZONE_LIST } from '../data/zones';
import { nightAtlas, nightMapBody } from '../firstNight/uiMap';
import { mapMark } from '../firstNight/mapMarks';
import { miniGate, WorksGuide } from '../firstNight/worksGuide';
import type { GameEvent, MonsterKind } from '../core/types';
import type { GameWorld } from '../core/world';
import type { SoundEngine } from '../engine/audio';
import { preloadWeaponIcons } from './weaponIcons';
import { dawnCountdown, nightDock, nightIcon, nightObjective, survivalNotice, temperatureGauge, updateTemperature } from '../firstNight/hudExtras';
import { ItemFeed } from '../firstNight/itemFeed';
import { AMMO_NAMES } from '../firstNight/combat';
import { mountBag } from './bag';
import { mountNightBag } from '../firstNight/nightBag';
import { classicBag } from './classicBag';
import { railLock, type RailScene } from '../core/whiteLine';
import { lineGuide, railMap, renderRail } from './whiteLine';

type ModalKind =
  | null
  | 'inventory'
  | 'workbench'
  | 'merchant'
  | 'quest_board'
  | 'map'
  | 'pause'
  | 'debug'
  | 'passcode'
  | 'lore'
  | 'rail'
  | 'dialogue';

interface ActiveQuestNotification {
  questId: string;
  elapsed: number;
  duration: number;
  pinnedByHover: boolean;
}

// Custom stylized tactical SVG icons (ZERO Emojis!)
const ICONS = {
  shield: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"><path d="M12 2L4 5.5v6.2c0 5.1 3.4 9.2 8 10.3 4.6-1.1 8-5.2 8-10.3V5.5L12 2z"/><path d="M12 6.5v11" stroke-opacity="0.5"/></svg>`,
  bag: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M6 7h12l1.5 13h-15L6 7z"/><path d="M9 7V5a3 3 0 0 1 6 0v2"/><path d="M9 12h6"/></svg>`,
  map: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6z"/><path d="M9 4v14M15 6v14"/></svg>`,
  soundOn: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 9.5h4.5L14 5v14l-5.5-4.5H4v-5z"/><path d="M17.5 8.5a5 5 0 0 1 0 7"/><path d="M20 6a8.5 8.5 0 0 1 0 12"/></svg>`,
  soundOff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 9.5h4.5L14 5v14l-5.5-4.5H4v-5z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>`,
  debug: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M7 9l3 3-3 3M12.5 15h4.5"/></svg>`,
  quest: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M6 3h12v18l-6-3.5L6 21V3z"/><path d="M9.5 8.5h5M9.5 12h3.5"/></svg>`,
  sun: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>`,
  moon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>`,
  indoor: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10.5L12 3l9 7.5V21H3V10.5z"/><path d="M9.5 21v-6h5v6"/></svg>`,
  coat: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M8 4l4 2.5L16 4l4 3-2 4.5-2-1V20H8v-9.5l-2 1L4 7l4-3z"/><path d="M12 6.5V20" stroke-opacity="0.55"/></svg>`,
  closeX: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
};

const RING_RADIUS = 8;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export class HudController {
  readonly firstNight: FirstNightWorld | null;
  private hudRoot: HTMLElement;
  private modalRoot: HTMLElement;
  private toastRoot: HTMLElement;
  private titleRoot: HTMLElement;

  private world: GameWorld;
  private sound: SoundEngine;

  titleOpen = true;
  private titleStudy = new URLSearchParams(location.search).get('titleStudy');
  activeModal: ModalKind = null;
  private autoPaused = false;
  private invTab: 'bag' | 'quests' | 'saves' = 'bag';
  private selectedBagIndex = 0;

  private passcodeState: { nodeId: string; label: string } | null = null;
  private loreState: { title: string; text: string; code?: string } | null = null;
  private dialogueState: { speaker: string; text: string } | null = null;
  private railScene: RailScene = 'tickets';

  // Quest 10s circular-ring toast & unread badge state
  private unreadQuestIds = new Set<string>();
  private activeQuestNotif: ActiveQuestNotification | null = null;

  // Weapon scroll-switch transition state
  private readonly weaponIcon = preloadWeaponIcons();
  private weaponGhostTimer = 0;
  private weaponPopCounter = 0;
  private displayedPop = 0;
  private lastNotice = '';

  // Bottom-left silhouette HP trail & hit-feedback state
  private lastObservedHp: number | null = null;
  private hpTrail = 100;
  private hpTrailHold = 0;
  private hpHitTimer = 0;

  private hudTickAcc = 0;
  private lastHudHash = '';
  private lastNightLock: 'falling' | 'dead' | null = null;
  private readonly worksGuide = new WorksGuide();
  readonly itemFeed = new ItemFeed();

  private get nightLock() {
    if (this.firstNight?.falling) return 'falling';
    return this.firstNight?.player.dead ? 'dead' : null;
  }

  onUiBlockingChanged?: (blocked: boolean) => void;
  onStartGame?: () => void;

  constructor(world: GameWorld, sound: SoundEngine) {
    this.world = world;
    this.firstNight = 'night' in world ? world as FirstNightWorld : null;
    this.sound = sound;
    this.hudRoot = document.getElementById('hud-root')!;
    this.modalRoot = document.getElementById('modal-root')!;
    this.toastRoot = document.getElementById('toast-root')!;
    this.titleRoot = document.getElementById('title-root')!;
    this.sound.startTitleAudio();
    this.renderTitleScreen();
    this.notifyBlocking();
  }

  private notifyBlocking(): void {
    if (this.firstNight) this.toastRoot.hidden = this.isBlocked();
    this.onUiBlockingChanged?.(this.titleOpen || this.activeModal !== null);
  }

  isBlocked(): boolean {
    return this.titleOpen || this.activeModal !== null;
  }

  private renderTitleScreen(): void {
    if (!this.titleOpen) {
      if (this.titleStudy !== 'base') this.titleStudy = null;
      this.titleRoot.innerHTML = '';
      return;
    }
    const latest = this.firstNight ? null : this.world.saveManager.latestSlot();
    const latestSave = latest && prototypeInfo(this.world.saveManager, latest.slot);
    const canResumeNight = this.firstNight
      ? NIGHT_SLOTS.some(slot => this.firstNight!.saveInfo(slot))
      : hasNightSave();
    const study = this.titleStudy;
    const pack = new URLSearchParams(location.search).get('pack');
    const previewPack = study !== 'base' &&
      (study === 'ink' || study === 'signal' || pack === 'paint' || pack === 'line');
    const painted = pack === 'paint' || (pack !== 'line' && study === 'signal');

    this.titleRoot.innerHTML = `
      <div class="title-screen">
        <div class="title-backdrop"></div>
        <div class="title-vignette"></div>
        <div class="title-scanlines"></div>

        <div class="title-header-block">
          <div class="title-kicker">MAIN MENU // NORTH SECTOR 04</div>
          <h1 class="title-h1 chroma-title">FROSTLEAF<br/>SURVIVAL</h1>
          <div class="title-sub-cn">霜叶 · 北境末日求生</div>
        </div>

        <div class="title-mid-row${previewPack && study !== 'ink' && study !== 'signal' ? ' pack-preview' : ''}">
          <div class="title-menu-list">
            <button class="title-nav-item primary-focus" id="btn-start-new">
              <span class="nav-arrow">▸</span><span>开始新旅程 <small style="font-size:11px;color:#ffca7c">第一夜</small></span>
            </button>
            ${this.firstNight || canResumeNight ? `
            <button class="title-nav-item red-hover" id="${this.firstNight ? 'btn-continue-save' : 'btn-continue-night'}" ${canResumeNight ? '' : 'disabled'}>
              <span class="nav-arrow">▸</span><span>${canResumeNight ? '继续第一夜' : '继续上次存档（暂无）'}</span>
            </button>` : ''}
            <button class="title-nav-item red-hover" id="btn-title-load">
              <span class="nav-arrow">▸</span><span>读取存档</span>
            </button>
            ${this.firstNight ? `
            <button class="title-nav-item red-hover" id="btn-prototype-menu">
              <span class="nav-arrow">▸</span><span>原型旅程与白线</span>
            </button>` : `
            <button class="title-nav-item red-hover" id="btn-prototype-new">
              <span class="nav-arrow">▸</span><span>原型旅程</span>
            </button>
            <button class="title-nav-item red-hover" id="btn-continue-save" ${latestSave ? '' : 'disabled'}>
              <span class="nav-arrow">▸</span><span id="prototype-save-name"></span>
            </button>
            <button class="title-nav-item red-hover" id="btn-white-line" title="新旅程 · 从编组场开始">
              <span class="nav-arrow">▸</span><span>白线末班车 <small style="font-size:11px;color:#ffca7c">章节直达</small></span>
            </button>`}
            <button class="title-nav-item red-hover" id="btn-title-settings">
              <span class="nav-arrow">▸</span><span>游戏设置</span>
            </button>
          </div>

          <div class="title-controls-drawer" id="title-controls-drawer" hidden inert></div>
          ${previewPack ? `<div class="title-pack${painted ? ' painted' : ''}" role="img" aria-label="Tab 打开背包">
            <kbd>Tab</kbd>
          </div>` : ''}
        </div>

        <div class="title-footer-bar">
          <div class="title-profile-left">
            <div class="profile-row">
              <img src="./assets/ui/frostleaf_portrait.png" alt="Frostleaf" />
              <span>00 PROFILE: <strong>霜叶</strong> // RHODES NORTH OUTPOST</span>
            </div>
            <div class="rss-ticker">// SIGNAL LIVE // TEMP -24°C // BLIZZARD ADVISORY // HD-2D V2.2 //</div>
          </div>
          <div class="title-prompts-right" hidden inert aria-hidden="true"></div>
        </div>
      </div>
    `;

    const prototypeLabel = this.titleRoot.querySelector('#prototype-save-name');
    if (prototypeLabel) prototypeLabel.textContent = latestSave
      ? `继续原型 #${latestSave.slot} · ${latestSave.zoneName}` : '继续原型（暂无）';
    if (study === 'ink' || study === 'signal') {
      const screen = this.titleRoot.firstElementChild;
      void import('./titleGlyph').then(({ mountTitleGlyph }) => {
        if (screen?.isConnected) mountTitleGlyph(this.titleRoot, study);
      });
    }
    this.titleRoot.querySelector('#btn-title-settings')?.addEventListener('click', () => {
      openSettings(this.sound, () => {
        this.renderTitleScreen();
        this.titleRoot.querySelector<HTMLElement>('#btn-title-settings')?.focus();
      });
    });

    const start = (rail: boolean) => {
      this.sound.unlock();
      this.sound.play('ui_click', 0.5);
      this.unreadQuestIds.clear();
      this.activeQuestNotif = null;
      this.resetHpFeedback();
      this.world.resetNewGame();
      if (rail) {
        this.world.drainEvents();
        this.world.enterZoneImmediate('white_yard', 178, 566);
      }
      this.titleOpen = false;
      this.renderTitleScreen();
      this.notifyBlocking();
      // Trigger the initial main quest 10s circular-ring toast immediately!
      this.triggerQuestNotification(rail ? 'white_manifest' : 'main_blackbox');
      this.forceHudRefresh();
      this.onStartGame?.();
    };
    this.titleRoot.querySelector('#btn-start-new')?.addEventListener('click', () => {
      if (this.firstNight) this.startNight();
      else openNight('new');
    });
    this.titleRoot.querySelector('#btn-prototype-new')?.addEventListener('click', () => start(false));
    this.titleRoot.querySelector('#btn-prototype-menu')?.addEventListener('click', () => location.assign('./'));
    this.titleRoot.querySelector('#btn-continue-night')?.addEventListener('click', () => openNight('continue'));
    this.titleRoot.querySelector('#btn-white-line')?.addEventListener('click', () => start(true));

    const read = this.titleRoot.querySelector<HTMLButtonElement>('#btn-title-load');
    read?.addEventListener('click', () => {
      const night = this.firstNight;
      openTitleLoads({
        nightInfo: slot => night ? night.saveInfo(slot) : nightSaveInfo(slot),
        loadNight: slot => {
          if (night) return this.loadNightSave(slot);
          openNight(slot);
          return true;
        },
        prototype: night ? undefined : {
          manager: this.world.saveManager, load: slot => this.loadPrototypeSave(slot),
        },
      }, read);
    });
    this.titleRoot.querySelector('#btn-continue-save')?.addEventListener('click', () => {
      if (this.firstNight) this.loadNightSave();
      else if (latest && !this.loadPrototypeSave(latest.slot)) this.titleError('无法读取原型存档');
    });
  }

  private titleError(message:string): void {
    if (document.querySelector('.title-loads[open]')) return;
    const error = this.titleRoot.querySelector('.title-load-error') ?? document.createElement('div');
    error.className = 'title-load-error';
    error.setAttribute('role', 'status');
    error.textContent = message;
    this.titleRoot.firstElementChild?.append(error);
  }

  private loadPrototypeSave(slot:number): boolean {
    if (this.firstNight || !prototypeInfo(this.world.saveManager, slot)) return false;
    try {
      if (!this.world.loadFromSlot(slot)) return false;
    } catch { return false; }
    this.sound.unlock();
    this.sound.play('ui_click', 0.5);
    this.unreadQuestIds.clear();
    this.activeQuestNotif = null;
    this.resetHpFeedback();
    this.titleOpen = false;
    this.renderTitleScreen();
    this.notifyBlocking();
    this.forceHudRefresh();
    this.onStartGame?.();
    return true;
  }

  startNight(): void {
    if (!this.firstNight) return;
    this.firstNight.startNew(testSeed());
    this.enterNight();
  }

  loadNightSave(slot?: NightSlot): boolean {
    let loaded = false;
    try { loaded = !!this.firstNight?.continueGame(slot); } catch { /* damaged save */ }
    if (!loaded) {
      if (this.titleOpen) this.titleError('无法读取第一夜存档');
      else this.pushToast('无法读取第一夜存档');
      return false;
    }
    this.enterNight();
    return true;
  }

  private enterNight(): void {
    this.autoPaused = false;
    this.sound.unlock();
    this.sound.play('ui_click', 0.5);
    this.unreadQuestIds.clear();
    this.activeQuestNotif = null;
    this.resetHpFeedback();
    this.weaponGhostTimer = 0;
    this.toastRoot.replaceChildren();
    this.titleOpen = false;
    this.renderTitleScreen();
    this.closeModal();
    this.onStartGame?.();
  }

  private resetHpFeedback(): void {
    this.lastObservedHp = null;
    this.hpTrail = this.world.player.hp;
    this.hpTrailHold = 0;
    this.hpHitTimer = 0;
  }

  private syncHpFeedback(dt: number): void {
    const p = this.world.player;
    const hp = Math.max(0, p.hp);
    const maxHp = Math.max(1, p.maxHp);

    if (this.lastObservedHp === null) {
      this.lastObservedHp = hp;
      this.hpTrail = hp;
      this.hpTrailHold = 0;
      this.hpHitTimer = 0;
    } else if (hp < this.lastObservedHp) {
      this.hpTrail = Math.max(this.hpTrail, this.lastObservedHp);
      this.hpTrailHold = 0.22;
      this.hpHitTimer = 0.24;
      this.lastObservedHp = hp;
    } else if (hp > this.lastObservedHp) {
      this.hpTrail = Math.max(hp, this.hpTrail);
      if (this.hpTrail < hp) this.hpTrail = hp;
      this.lastObservedHp = hp;
    }

    if (this.hpHitTimer > 0) {
      this.hpHitTimer = Math.max(0, this.hpHitTimer - dt);
    }
    if (this.hpTrail > hp) {
      if (this.hpTrailHold > 0) {
        this.hpTrailHold = Math.max(0, this.hpTrailHold - dt);
      } else {
        this.hpTrail = Math.max(hp, this.hpTrail - maxHp * 0.55 * dt);
      }
    } else {
      this.hpTrail = hp;
    }

    const hpEl = this.hudRoot.querySelector<HTMLElement>('.hud-bottom-left');
    if (!hpEl) return;
    const hpPct = Math.max(0, Math.min(100, (hp / maxHp) * 100));
    const trailPct = Math.max(hpPct, Math.min(100, (this.hpTrail / maxHp) * 100));
    const edgeVis = hpPct > 1 && hpPct < 99 ? 1 : 0;
    hpEl.style.setProperty('--hp-pct', `${hpPct.toFixed(2)}%`);
    hpEl.style.setProperty('--trail-pct', `${trailPct.toFixed(2)}%`);
    hpEl.style.setProperty('--edge-vis', String(edgeVis));
    hpEl.classList.toggle('is-critical', hpPct > 0 && hpPct <= 25);
    hpEl.classList.toggle('is-full', hpPct >= 99.5);
    hpEl.classList.toggle('is-hit', this.hpHitTimer > 0);
    const curEl = hpEl.querySelector('.hp-sil-cur');
    if (curEl) {
      const txt = String(Math.ceil(hp));
      if (curEl.textContent !== txt) curEl.textContent = txt;
    }
    const maxEl = hpEl.querySelector('.hp-sil-max-val');
    if (maxEl) {
      const txt = String(Math.round(maxHp));
      if (maxEl.textContent !== txt) maxEl.textContent = txt;
    }
  }

  private triggerQuestNotification(questId: string): void {
    this.unreadQuestIds.add(questId);
    this.activeQuestNotif = {
      questId,
      elapsed: 0,
      duration: 10,
      pinnedByHover: false,
    };
    this.lastHudHash = '';
  }

  consumeEvents(events: GameEvent[]): void {
    for (const ev of events) {
      const p = ev.payload ?? {};
      if (ev.type === 'toast') {
        if (this.firstNight && this.itemFeed.receive(this.firstNight.night,p)) continue;
        this.pushToast(keyHints(String(p.text ?? '')));
      } else if (ev.type === 'quest_received') {
        const qid = String(p.questId ?? '');
        if (qid && !this.titleOpen) {
          this.triggerQuestNotification(qid);
        }
      } else if (ev.type === 'weapon_switched') {
        this.weaponGhostTimer = 1.25;
        this.weaponPopCounter += 1;
        this.lastHudHash = '';
      } else if (ev.type === 'station_open') {
        const k = String(p.stationKind);
        if (k === 'workbench' || k === 'merchant' || k === 'quest_board') {
          this.openModal(k);
        }
      } else if (ev.type === 'passcode_prompt') {
        this.passcodeState = { nodeId: String(p.nodeId), label: String(p.label) };
        this.openModal('passcode');
      } else if (ev.type === 'lore_open') {
        this.loreState = {
          title: String(p.title),
          text: String(p.text),
          code: p.code ? String(p.code) : undefined,
        };
        this.openModal('lore');
      } else if (ev.type === 'rail_panel') {
        this.railScene = p.scene as RailScene;
        this.openModal('rail');
      } else if (ev.type === 'dialogue') {
        this.dialogueState = { speaker: String(p.speaker), text: String(p.text) };
        this.openModal('dialogue');
      }
    }
  }

  pushToast(text: string): void {
    if (!text || this.titleOpen) return;
    const last = this.toastRoot.lastElementChild;
    if (last && last.textContent === text) return;
    const el = document.createElement('div');
    el.className = 'toast-item';
    el.textContent = text;
    this.toastRoot.appendChild(el);
    while (this.toastRoot.children.length > 4) {
      this.toastRoot.removeChild(this.toastRoot.firstChild!);
    }
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }

  pauseOnFocusLoss(): void {
    if (this.isBlocked()) return;
    this.autoPaused = true;
    this.openModal('pause');
  }

  openModal(kind: ModalKind): void {
    if (this.titleOpen) return;
    if (this.nightLock && (kind === 'map' || kind === 'inventory')) return;
    if (this.nightLock === 'falling' && kind === 'debug') return;
    this.sound.play('ui_click', 0.45);
    this.activeModal = kind;
    // The map can pause the next HUD tick. Hide the route cue before the modal appears.
    if (kind === 'map' && this.firstNight) this.worksGuide.update(this.hudRoot, this.firstNight, true);
    this.renderModal();
    this.notifyBlocking();
  }

  closeModal(): void {
    if (this.autoPaused && this.activeModal === 'inventory') return this.openModal('pause');
    this.autoPaused = false;
    this.activeModal = null;
    this.modalRoot.innerHTML = '';
    this.notifyBlocking();
    this.forceHudRefresh();
  }

  toggleInventory(defaultTab: 'bag' | 'quests' | 'saves' = 'bag'): void {
    if (this.autoPaused && defaultTab !== 'saves') return;
    if (this.titleOpen) return;
    if (this.activeModal === 'inventory') this.closeModal();
    else if (!this.nightLock) {
      this.invTab = defaultTab;
      if (defaultTab === 'quests') {
        this.unreadQuestIds.clear();
        this.activeQuestNotif = null;
      }
      this.openModal('inventory');
    }
  }

  toggleMap(): void {
    if (this.autoPaused) return;
    if (this.titleOpen) return;
    if (this.activeModal === 'map') this.closeModal();
    else this.openModal('map');
  }

  toggleDebug(): void {
    if (this.autoPaused) return;
    if (this.titleOpen) return;
    if (this.activeModal === 'debug') this.closeModal();
    else this.openModal('debug');
  }

  togglePauseOrClose(): void {
    if (this.titleOpen) return;
    if (this.activeModal === 'inventory' && this.modalRoot.querySelector('[data-pause-saves]')) {
      return this.openModal('pause');
    }
    if (this.activeModal !== null) this.closeModal();
    else this.openModal('pause');
  }

  update(dt: number): void {
    if (this.titleOpen) return;

    // 1. Update 10s quest circular progress ring smoothly via direct SVG attribute update (never breaks hover!)
    if (this.activeQuestNotif && !this.activeQuestNotif.pinnedByHover && this.activeModal === null) {
      this.activeQuestNotif.elapsed += dt;
      if (this.activeQuestNotif.elapsed >= this.activeQuestNotif.duration) {
        // Auto-collapse after 10s, keeping the quest unread!
        this.activeQuestNotif = null;
        this.forceHudRefresh();
      } else {
        const arc = this.hudRoot.querySelector<SVGCircleElement>('#quest-ring-arc');
        if (arc) {
          const frac = Math.max(0, 1 - this.activeQuestNotif.elapsed / this.activeQuestNotif.duration);
          arc.style.strokeDashoffset = `${RING_CIRCUMFERENCE * (1 - frac)}`;
        }
      }
    }

    // 2. Fade out flanking scroll-switch ghost weapons after 1.25s
    if (this.weaponGhostTimer > 0) {
      this.weaponGhostTimer = Math.max(0, this.weaponGhostTimer - dt);
      if (this.weaponGhostTimer === 0) {
        this.hudRoot.querySelectorAll('.weapon-ghost').forEach((g) => g.classList.remove('visible'));
      }
    }

    // 2.5 Smoothly animate bottom-left silhouette HP drain trail & hit feedback
    this.syncHpFeedback(dt);

    // 3. Throttled HUD diff refresh
    this.hudTickAcc += dt;
    // Update input targets on the first frame of a fall or respawn.
    if (this.hudTickAcc >= 0.08 || this.lastNightLock !== this.nightLock) {
      this.hudTickAcc = 0;
      this.refreshHudIfChanged();
    }
    if (this.firstNight) this.worksGuide.update(this.hudRoot, this.firstNight, this.isBlocked());
  }

  forceHudRefresh(): void {
    this.lastHudHash = '';
    this.refreshHudIfChanged();
  }

  private refreshHudIfChanged(): void {
    const p = this.world.player;
    const fn = this.firstNight;
    const dock = fn && nightDock(fn);
    const notice = fn ? survivalNotice(fn) : '';
    const zone = this.world.getZone();
    const w = this.world.getEquippedWeapon();
    const reserve = w.ammoId ? this.world.inventory.getCount(w.ammoId) : 0;
    const mag = p.mags[w.id] ?? 0;
    const medCnt = fn ? 0 : this.world.inventory.getCount('medicine');
    const grenCnt = fn ? 0 : this.world.inventory.getCount('grenade');
    const dr = Math.round(this.world.inventory.getArmorReduction() * 100);
    const clock = this.world.getClockString();
    const night = this.world.getNightFactor() > 0.35;
    const notifSig = this.activeQuestNotif
      ? `${this.activeQuestNotif.questId}:${this.activeQuestNotif.pinnedByHover}`
      : `collapsed:${this.unreadQuestIds.size}`;
    const ghostsVis = this.weaponGhostTimer > 0;
    const guide = fn ? '' : lineGuide(this.world);
    const hold = fn ? null : this.world.rail.hold;
    const bar = this.hudRoot.querySelector<HTMLProgressElement>('.line-guide progress');
    if (bar && hold) bar.value = hold.elapsed;

    const hash = [
      p.hp,
      p.maxHp,
      p.xp,
      p.level,
      p.weaponSlot,
      this.weaponPopCounter,
      ghostsVis,
      mag,
      reserve,
      p.reloading,
      medCnt,
      grenCnt,
      dr,
      this.world.getActiveSkin(),
      zone.id,
      this.world.dayCount,
      fn ? '' : clock,
      night,
      this.sound.muted,
      this.world.supplyDrop.active ? this.world.supplyDrop.zoneId : '',
      notifSig,
      fn ? fn.objective : this.world.rail.guide,
      fn ? fn.night.stage : this.world.quests.white_roll.count,
      fn?.night.home?.zoneId, fn?.night.hasCoat, this.nightLock,
      dock?.id, dock?.slotLabel, dock?.prev, dock?.next, dock?.grenades,
      hold && Math.ceil(hold.duration - hold.elapsed),
    ].join('#');

    if (hash === this.lastHudHash) {
      if (fn) {
        // Preserve button targets while time and temperature change.
        updateTemperature(this.hudRoot,fn.night.survival);
        const time = this.hudRoot.querySelector('.night-clock')!;
        if (time.textContent !== clock) time.textContent = clock;
        const countdown = this.hudRoot.querySelector('.night-countdown')!;
        const left = dawnCountdown(fn);
        if (countdown.textContent !== left) countdown.textContent = left;
        if (notice !== this.lastNotice) {
          this.hudRoot.querySelector('.night-condition')!.innerHTML = notice;
          this.lastNotice = notice;
        }
      }
      return;
    }
    this.lastHudHash = hash;
    this.lastNightLock = this.nightLock;
    this.lastNotice = notice;

    const hpVal = Math.max(0, p.hp);
    const maxHpVal = Math.max(1, p.maxHp);
    if (this.lastObservedHp === null) {
      this.lastObservedHp = hpVal;
      this.hpTrail = hpVal;
    }
    const hpPct = Math.max(0, Math.min(100, (hpVal / maxHpVal) * 100));
    const trailPct = Math.max(hpPct, Math.min(100, (this.hpTrail / maxHpVal) * 100));
    const hpEdgeVis = hpPct > 1 && hpPct < 99 ? 1 : 0;
    const xpPct = Math.max(0, Math.min(100, (p.xp / this.world.getXpForNextLevel()) * 100));

    // Left quest widget: either 10s circular-ring toast OR collapsed unread-badge entry button
    let questSectionHtml = '';
    if (fn) {
      questSectionHtml = nightObjective(fn);
    } else if (this.activeQuestNotif) {
      const qDef = QUEST_DEFS.find((q) => q.id === this.activeQuestNotif!.questId);
      const frac = Math.max(0, 1 - this.activeQuestNotif.elapsed / this.activeQuestNotif.duration);
      const dashOffset = RING_CIRCUMFERENCE * (1 - frac);
      const ringOrX = this.activeQuestNotif.pinnedByHover
        ? ICONS.closeX
        : `<svg class="quest-ring-svg" viewBox="0 0 22 22">
             <circle class="quest-ring-track" cx="11" cy="11" r="${RING_RADIUS}" />
             <circle id="quest-ring-arc" class="quest-ring-arc" cx="11" cy="11" r="${RING_RADIUS}"
               stroke-dasharray="${RING_CIRCUMFERENCE}" stroke-dashoffset="${dashOffset}" />
           </svg>`;
      questSectionHtml = `
        <div class="quest-toast-card" id="quest-toast-card">
          <div class="quest-toast-top">
            <span class="quest-toast-label">// NEW MISSION</span>
            <button class="quest-ring-btn" id="btn-quest-dismiss" title="关闭并标记已读">${ringOrX}</button>
          </div>
          <div class="quest-toast-title chroma-hud">${qDef?.title ?? '新任务'}</div>
          <div class="quest-toast-sub">${qDef?.location ?? ''}</div>
        </div>
      `;
    } else {
      const unread = this.unreadQuestIds.size;
      questSectionHtml = `
        <button class="quest-entry-pill" id="btn-quest-entry" title="查看任务日志">
          ${ICONS.quest}
          <span class="unread-badge ${unread > 0 ? 'has-unread' : 'none'}">
            <span class="unread-dot"></span>${unread}
          </span>
        </button>
      `;
    }

    // Active-weapon compact showcase with adjacent ghost previews
    const prevSlot = ((((p.weaponSlot - 2) % 4) + 4) % 4 + 1) as 1 | 2 | 3 | 4;
    const nextSlot = (((p.weaponSlot % 4) + 4) % 4 + 1) as 1 | 2 | 3 | 4;

    let weaponMetaHtml = '';
    if (dock?.id === 'grenade') {
      weaponMetaHtml = `<div class="active-weapon-meta">
        <div class="night-stock"><span>${dock.name}</span>
          <strong class="chroma-hud">×${dock.grenades}</strong></div>
      </div>`;
    } else if (w.type === 'ranged' && w.magSize) {
      const pipsCount = Math.min(w.magSize, 30);
      let pips = '';
      for (let i = 0; i < pipsCount; i++) {
        pips += `<span class="ammo-pip ${i < mag ? '' : 'empty'}"></span>`;
      }
      weaponMetaHtml = `
        <div class="active-weapon-meta">
          <div class="ammo-top-line">
            <div><span class="ammo-mag chroma-hud">${mag}</span><span class="ammo-res">/ ${reserve}</span></div>
            <span style="font-family:var(--font-mono);font-size:10px;color:${p.reloading ? '#f5c445' : '#ff4754'};font-weight:800;">${dock && w.ammoId
              ? `<span class="night-ammo">${p.reloading ? '装填中' : AMMO_NAMES[w.ammoId]}</span>`
              : p.reloading ? 'RELOAD' : w.id.toUpperCase()}</span>
          </div>
          <div class="ammo-pips">${pips}</div>
        </div>
      `;
    } else {
      weaponMetaHtml = `
        <div class="active-weapon-meta" style="min-width:86px;">
          <div class="chroma-hud" style="font-family:var(--font-display);font-size:14px;font-weight:900;color:#ffffff;line-height:1.1;letter-spacing:0.6px;">${dock?.name ?? w.name}</div>
          <div style="font-family:var(--font-mono);font-size:9.5px;color:#ff4754;letter-spacing:0.8px;">${dock ? dock.id ? '近战' : '贴近 · 左键出拳' : w.id === 'crowbar' ? '// MELEE · PRY' : '// MELEE · CLEAVE'}</div>
        </div>
      `;
    }

    const clockIcon = zone.zoneType === 'indoor' ? ICONS.indoor : night ? ICONS.moon : ICONS.sun;
    const mapSvg = this.buildMiniMapSvg();
    this.hudRoot.classList.toggle('night-hud', !!fn);
    const switching = ghostsVis && (!fn || this.displayedPop !== this.weaponPopCounter);
    const side = (label:string) => dock && dock.next !== dock.id
      ? `<button type="button" class="weapon-ghost night-cycle ${ghostsVis ? 'visible' : ''}" aria-label="${label}"></button>`
      : `<div class="weapon-ghost ${ghostsVis ? 'visible' : ''}"></div>`;
    this.displayedPop = this.weaponPopCounter;

    this.hudRoot.innerHTML = `
      <div class="hud-top-left">
        <div class="status-frame-fused">
          <div class="status-left-cell">
            <div class="portrait-box">
              <img src="./assets/ui/frostleaf_portrait.png" alt="Frostleaf" />
              <div class="xp-micro-rail"><div class="xp-micro-fill" style="width:${xpPct}%"></div></div>
            </div>
            <div class="left-meta-row">
              <span class="lv-tag">Lv.${p.level}</span>
              <span class="armor-icon-stat" title="护甲减伤 ${dr}%">${ICONS.shield}${dr}%</span>
            </div>
          </div>
        </div>
        ${fn ? `<div class="night-condition">${notice}</div>` : ''}
        ${questSectionHtml}
        ${guide}
      </div>

      <div class="hud-bottom-left ${hpPct > 0 && hpPct <= 25 ? 'is-critical' : ''} ${hpPct >= 99.5 ? 'is-full' : ''} ${this.hpHitTimer > 0 ? 'is-hit' : ''}"
           aria-label="生命值 ${Math.ceil(hpVal)} / ${Math.round(maxHpVal)}"
           style="--hp-sil-mask: url('./assets/ui/frostleaf_hp_silhouette.png'); --hp-pct: ${hpPct.toFixed(2)}%; --trail-pct: ${trailPct.toFixed(2)}%; --edge-vis: ${hpEdgeVis};">
        <div class="hp-sil-box">
          <div class="hp-sil-mask">
            <div class="hp-sil-trail"></div>
            <div class="hp-sil-fill"></div>
          </div>
        </div>
        <div class="hp-sil-readout">
          <div class="hp-sil-cur">${Math.ceil(hpVal)}</div>
          <div class="hp-sil-divider"></div>
          <div class="hp-sil-max-row">
            <span class="hp-sil-max-prefix">/</span>
            <span class="hp-sil-max-val">${Math.round(maxHpVal)}</span>
          </div>
        </div>
      </div>

      <div class="hud-top-right${fn?.getZone().exits.some(e => e.kind === 'stairs_up' && (e.alt ?? 0) > 0) ? ' stair-hud' : ''}">
        <div class="zone-card">
          <div class="zone-title chroma-hud">${zone.name}</div>
          <div class="zone-meta">
            <span class="threat-badge threat-${zone.threatLevel}">
              ${zone.threatLevel === 0 ? 'SAFE' : `L${zone.threatLevel}`}
            </span>
            <span class="clock-inline">${clockIcon}D${this.world.dayCount} // ${fn ? `<span class="night-clock">${clock}</span>` : clock}</span>
          </div>
        </div>
        <div class="minimap-box" id="hud-minimap-btn" title="世界地图 [${keyLabel('KeyM')}]">
          ${mapSvg}
        </div>
        <div class="hud-quick-btns">
          ${!fn || fn.night.hasCoat ? `<button class="icon-key-btn ${this.world.getActiveSkin() === 'coat' ? 'active-skin' : ''}" id="btn-hud-outfit" title="${fn ? fn.night.coat ? '脱下防寒衣' : '穿上防寒衣' : '切换皮肤'} [${keyLabel('KeyV')}]（当前：${this.world.getActiveSkin() === 'coat' ? '红黑外套' : '原始无袖'}）">
            <span class="keycap">${keyLabel('KeyV')}</span>${ICONS.coat}
          </button>` : ''}
          <button class="icon-key-btn" id="btn-hud-inv" title="背包与存档 [${keyLabel('KeyI')}]">
            <span class="keycap">${keyLabel('KeyI')}</span>${ICONS.bag}
          </button>
          <button class="icon-key-btn" id="btn-hud-map" title="世界地图 [${keyLabel('KeyM')}]">
            <span class="keycap">${keyLabel('KeyM')}</span>${ICONS.map}
          </button>
          <button class="icon-key-btn ${this.sound.muted ? 'muted' : ''}" id="btn-hud-mute" title="${this.sound.muted ? '取消静音' : '静音切换'}">
            ${this.sound.muted ? ICONS.soundOff : ICONS.soundOn}
          </button>
          <button class="icon-key-btn" id="btn-hud-f1" title="${fn ? '旅程信息' : '调试与传送面板'} [F1]">
            <span class="keycap">F1</span>${ICONS.debug}
          </button>
        </div>
      </div>

      ${fn ? '<div class="night-dock-layer">' : ''}
      <div class="hud-bottom-compact">
        ${fn ? temperatureGauge() : ''}
        <div class="weapon-carousel-stage">
          ${side('上一件武器')}
          <div class="active-weapon-dock ${switching ? 'switching' : ''}${dock && !dock.id ? ' night-unarmed' : ''}${dock?.id === 'grenade' ? ' night-grenade' : ''}" id="active-weapon-dock" title="鼠标滚轮或 ${weaponKeys()} 切换武器${fn ? ' · 空槽徒手' : ''}">
            <div class="active-weapon-icon-wrap">
              <span class="active-slot-num">${dock?.slotLabel ?? keyLabel(`Digit${p.weaponSlot}`)}</span>
            </div>
            ${weaponMetaHtml}
          </div>
          ${side('下一件武器')}
        </div>
        ${fn ? '' : `<div class="micro-consumables">
          <div class="micro-pill" id="btn-quick-grenade" title="高爆手榴弹 [${keyLabel('KeyQ')}]">
            <span class="k">${keyLabel('KeyQ')}</span><img src="./assets/ui/grenade.png" alt="${keyLabel('KeyQ')}" /><span class="c">${grenCnt}</span>
          </div>
          <div class="micro-pill" id="btn-quick-heal" title="战地急救包 [${keyLabel('KeyH')}]">
            <span class="k">${keyLabel('KeyH')}</span><img src="./assets/ui/medicine.png" alt="${keyLabel('KeyH')}" /><span class="c">${medCnt}</span>
          </div>
        </div>`}
      </div>
      ${fn ? '</div>' : ''}
    `;

    if (fn) {
      updateTemperature(this.hudRoot,fn.night.survival);
      this.worksGuide.bind(this.hudRoot);
    }
    // Reattach the loaded nodes instead of requesting the icons on every HUD rebuild.
    const [left, right] = this.hudRoot.querySelectorAll('.weapon-ghost');
    const activeIcon = this.hudRoot.querySelector('.active-weapon-icon-wrap')!;
    if (dock) {
      activeIcon.append(nightIcon(this.weaponIcon, dock.id));
      if (dock.next !== dock.id) {
        const next = nightIcon(this.weaponIcon, dock.next);
        right.append(next);
        left.append(dock.prev === dock.next ? next.cloneNode(true) : nightIcon(this.weaponIcon, dock.prev));
        for (const [button, dir] of [[left,-1],[right,1]] as const) {
          button.addEventListener('mousedown', e => e.preventDefault());
          button.addEventListener('click', () => {
            if (!this.isBlocked() && !(dock.id === 'grenade' && p.aiming)) dock.scroll(dir);
          });
        }
      }
    } else {
      left.append(this.weaponIcon(SLOT_TO_WEAPON[prevSlot]));
      activeIcon.append(this.weaponIcon(w.id));
      right.append(this.weaponIcon(SLOT_TO_WEAPON[nextSlot]));
    }
    if (this.nightLock) {
      this.hudRoot.querySelectorAll<HTMLElement>('.hud-bottom-compact, #btn-quest-entry, #btn-hud-outfit, #btn-hud-inv, #btn-hud-map, #hud-minimap-btn')
        .forEach(el => el.inert = true);
      if (this.nightLock === 'falling') this.hudRoot.querySelector<HTMLElement>('#btn-hud-f1')!.inert = true;
    }

    // Bind Quest hover-to-pin -> X dismiss & collapsed quest entry
    const qCard = this.hudRoot.querySelector('#quest-toast-card');
    if (qCard && this.activeQuestNotif && !this.activeQuestNotif.pinnedByHover) {
      qCard.addEventListener('mouseenter', () => {
        if (!this.activeQuestNotif || this.activeQuestNotif.pinnedByHover) return;
        this.activeQuestNotif.pinnedByHover = true;
        const btn = this.hudRoot.querySelector('#btn-quest-dismiss');
        if (btn) btn.innerHTML = ICONS.closeX;
      });
    }
    this.hudRoot.querySelector('#btn-quest-dismiss')?.addEventListener('click', () => {
      if (this.activeQuestNotif) {
        this.unreadQuestIds.delete(this.activeQuestNotif.questId);
        this.activeQuestNotif = null;
        this.sound.play('ui_click', 0.45);
        this.forceHudRefresh();
      }
    });
    this.hudRoot.querySelector('#btn-quest-entry')?.addEventListener('click', () => {
      this.toggleInventory('quests');
    });

    // Bind top-right icon buttons & consumables
    this.hudRoot.querySelector('#btn-hud-outfit')?.addEventListener('click', () => {
      this.world.toggleOutfit();
      this.forceHudRefresh();
    });
    this.hudRoot.querySelector('#btn-hud-inv')?.addEventListener('click', () => this.toggleInventory('bag'));
    this.hudRoot.querySelector('#btn-hud-map')?.addEventListener('click', () => this.toggleMap());
    this.hudRoot.querySelector('#hud-minimap-btn')?.addEventListener('click', () => this.toggleMap());
    this.hudRoot.querySelector('#btn-hud-f1')?.addEventListener('click', () => this.toggleDebug());
    this.hudRoot.querySelector('#btn-hud-mute')?.addEventListener('click', () => {
      this.sound.toggleMute();
      this.forceHudRefresh();
    });
    this.hudRoot.querySelector('#btn-quick-grenade')?.addEventListener('click', () => {
      this.world.throwGrenade();
      this.forceHudRefresh();
    });
    this.hudRoot.querySelector('#btn-quick-heal')?.addEventListener('click', () => {
      this.world.useQuickHeal();
      this.forceHudRefresh();
    });

    // Allow scroll wheel directly over the weapon dock too!
    this.hudRoot.querySelector(dock ? '.weapon-carousel-stage' : '#active-weapon-dock')?.addEventListener(
      'wheel',
      (e) => {
        const we = e as WheelEvent;
        we.preventDefault();
        if (dock) {
          if (!this.isBlocked()) dock.scroll(we.deltaY);
          return;
        }
        const dir = we.deltaY > 0 ? 1 : -1;
        const next = ((((this.world.player.weaponSlot - 1 + dir) % 4) + 4) % 4 + 1) as 1 | 2 | 3 | 4;
        this.world.player.weaponSlot = next;
        this.world.cancelReload();
        if (WEAPON_DEFS[SLOT_TO_WEAPON[next]].type !== 'ranged') this.world.player.aiming = false;
        this.sound.play('weapon_switch', 0.55);
        this.weaponGhostTimer = 1.25;
        this.weaponPopCounter += 1;
        this.forceHudRefresh();
      },
      { passive: false },
    );
  }

  private buildMiniMapSvg(): string {
    const atlas = this.firstNight ? nightAtlas(this.firstNight) : null;
    const areas = atlas?.nodes ?? ZONE_LIST;
    const byId = this.firstNight?.zones ?? ZONE_DEFS;
    const siding = atlas?.here.id === 'fn_siding' ? atlas.cells.get('fn_siding') : undefined;
    const dx = atlas && !siding ? 32 : 27;
    const dy = atlas ? 16 : 17;
    const cx = atlas ? (siding ? 76 : 98) - (atlas.cols - 1) * dx / 2 : 71;
    const cy = atlas ? 41 - (atlas.rows - 1) * dy / 2 : 64;
    const position = (z: typeof ZONE_LIST[number]) => atlas?.cells.get(z.id) ?? z.mapPos;
    const lines: string[] = [];
    const seenEdge = new Set<string>();

    for (const z of areas) {
      for (const ex of z.exits) {
        const dst = byId[ex.targetZone];
        if (!dst || (atlas && !atlas.cells.has(dst.id))) continue;
        const key = [z.id, dst.id].sort().join('--');
        if (seenEdge.has(key)) continue;
        seenEdge.add(key);
        lines.push(
          `<line x1="${cx + position(z).x * dx}" y1="${cy + position(z).y * dy}" x2="${cx + position(dst).x * dx}" y2="${cy + position(dst).y * dy}" stroke="rgba(255,255,255,0.28)" stroke-width="1.2" />`,
        );
      }
    }

    const nodes = areas.map((z) => {
      const nx = cx + position(z).x * dx;
      const ny = cy + position(z).y * dy;
      const isCur = z.id === (atlas?.here.id ?? this.world.currentZoneId);
      const visited = this.world.zoneRuntimes[z.id]?.visited;
      const hasDrop = this.world.supplyDrop.active && this.world.supplyDrop.zoneId === z.id;
      const fill = isCur ? '#ffffff' : hasDrop ? '#58e39a' : visited ? 'rgba(235,240,248,0.42)' : 'rgba(255,255,255,0.12)';
      const rect = `<rect x="${nx - 9}" y="${ny - 4.5}" width="18" height="9" rx="1" fill="${fill}" stroke="${isCur ? '#ff4754' : 'rgba(255,255,255,0.34)'}" stroke-width="${isCur ? 1.8 : 0.9}" />`;
      if (!atlas) return rect;
      const home = atlas.base?.id === z.id;
      const mark = mapMark(z.id, home, nx, ny);
      const tile = mark ? `<rect x="${nx - 10}" y="${ny - 6.5}" width="20" height="13" rx="1"
        fill="#101217" stroke="${isCur ? '#ff4754' : visited ? '#aaa' : '#555'}" stroke-width="${isCur ? 1.8 : 0.9}" />` : rect;
      return `<g><title>${home ? '家 · ' : ''}${isCur ? atlas.current.name : z.name}</title>${tile}${mark}</g>`;
    }).join('');

    const gate = siding && this.firstNight ? miniGate(this.firstNight.night, cx+siding.x*dx,cy+siding.y*dy) : '';
    return `<svg width="196" height="82" viewBox="0 0 196 82">${lines.join('')}${nodes}${gate}</svg>`;
  }

  private renderModal(): void {
    if (!this.activeModal) {
      this.modalRoot.innerHTML = '';
      return;
    }

    if (this.activeModal === 'inventory') this.renderInventoryModal();
    else if (this.activeModal === 'workbench') this.renderRecipeModal('战术制作台 · 合成消耗品与弹药', CRAFTING_RECIPES, 'craft');
    else if (this.activeModal === 'merchant') this.renderRecipeModal('罗德岛军需商人 · 物资交易', MERCHANT_OFFERS, 'buy');
    else if (this.activeModal === 'quest_board') this.renderQuestBoardModal();
    else if (this.activeModal === 'map') this.renderMapModal();
    else if (this.activeModal === 'passcode') this.renderPasscodeModal();
    else if (this.activeModal === 'lore') this.renderLoreModal();
    else if (this.activeModal === 'dialogue') this.renderDialogueModal();
    else if (this.activeModal === 'rail') {
      renderRail(this.modalRoot, this.world, this.railScene, () => this.closeModal(),
        () => this.sound.play('breach_bang', 0.45));
      this.bindModalClose();
    }
    else if (this.activeModal === 'debug') this.renderDebugModal();
    else if (this.activeModal === 'pause') this.renderPauseModal();
  }

  private selectInventoryTab(tab: 'bag' | 'quests' | 'saves'): void {
    this.sound.play('ui_click', 0.4);
    this.invTab = tab;
    if (tab === 'quests') {
      this.unreadQuestIds.clear();
      this.activeQuestNotif = null;
    }
  }

  private inventoryBody(tab: 'bag' | 'quests' | 'saves'): string {
    const inv = this.world.inventory;
    let bodyHtml = '';

    if (tab === 'bag') {
      const selItem = inv.slots[this.selectedBagIndex];
      const selDef = selItem ? ITEM_DEFS[selItem.id] : null;
      const bagFull = !inv.slots.includes(null);
      bodyHtml = `
        <div style="font-size:12px;color:#8ea4bf;margin-bottom:8px;">
          护甲栏（总减伤 <strong style="color:#ffffff;">${Math.round(inv.getArmorReduction() * 100)}%</strong>，上限 65%，点击护甲可卸下）
          ${inv.slots.some(item => item && ITEM_DEFS[item.id]?.category === 'armor') ? '选中背包内的护甲可寄存，随时取回。' : ''}
        </div>
        <div class="armor-strip">
          ${inv.armor
            .map((a, idx) => {
              const def = a ? ITEM_DEFS[a.id] : null;
              return `
                <div class="inv-cell armor-cell" data-armor="${idx}" style="height:56px;">
                  ${def ? `<img src="${def.icon}" style="width:26px;height:26px;" /><span class="cell-name">${def.name}</span>` : '<span style="font-size:11px;color:#5a6f88;">空护甲槽</span>'}
                </div>
              `;
            })
            .join('')}
        </div>
        <div class="inv-layout">
          <div class="inv-grid">
            ${inv.slots
              .map((s, idx) => {
                const def = s ? ITEM_DEFS[s.id] : null;
                return `
                  <div class="inv-cell bag-cell ${idx === this.selectedBagIndex ? 'selected' : ''}" data-slot="${idx}">
                    ${
                      def && s
                        ? `<img src="${def.icon}" /><span class="cell-name">${def.name}</span><span class="cell-cnt">×${s.count}</span>`
                        : '<span style="font-size:11px;color:#3d5068;">空</span>'
                    }
                  </div>
                `;
              })
              .join('')}
          </div>
          <div class="detail-card">
            ${
              selDef && selItem
                ? `
                  <div style="display:flex;align-items:center;gap:10px;">
                    <img src="${selDef.icon}" style="width:44px;height:44px;image-rendering:pixelated;border:1px solid rgba(255,255,255,0.25);padding:4px;" />
                    <div>
                      <div style="font-size:14px;font-weight:700;">${selDef.name}</div>
                      <div style="font-size:11px;color:#ffbe55;">持有 ×${selItem.count} / 上限 ${selDef.stackMax}</div>
                    </div>
                  </div>
                  <div style="font-size:12px;color:#b7cae0;line-height:1.5;">${keyHints(selDef.description)}</div>
                  ${
                    selDef.category === 'consumable' || selDef.category === 'armor'
                      ? `<button class="tac-btn primary" id="btn-use-item"><span>${selDef.category === 'armor' ? '装备到护甲栏' : '立即使用'}</span><span>USE</span></button>`
                      : ''
                  }
                  ${selDef.category === 'armor' ? '<button class="tac-btn" id="btn-store-armor"><span>寄存这件护甲</span><span>STORE</span></button>' : ''}
                `
                : '<div style="font-size:12px;color:#7a90ab;">点击左侧物品格查看详情、使用急救包或装备防弹衣。</div>'
            }
            ${inv.storedArmor.size ? `
              <div style="margin-top:auto;display:grid;gap:5px;">
                <div style="font-size:12px;color:var(--signal-amber);">护甲寄存 · ${bagFull ? '背包已满' : '每次取回一件'}</div>
                ${Array.from(inv.storedArmor, ([id, count]) => `
                  <button class="tac-btn" style="padding:6px 8px;font-size:12px;" data-retrieve-armor="${id}" ${bagFull ? 'disabled' : ''}>
                    <span>${ITEM_DEFS[id].name} ×${count}</span><span>取回</span>
                  </button>`).join('')}
              </div>` : ''}
          </div>
        </div>
      `;
    } else if (tab === 'quests') {
      this.unreadQuestIds.clear();
      bodyHtml = `
        <div class="quest-list">
          ${QUEST_DEFS.map((q) => {
            const qp = this.world.quests[q.id];
            const live = q.objectiveType === 'deliver' ? this.world.inventory.getCount(q.targetId) : qp.count;
            const statusMap: Record<string, string> = {
              available: railLock(q.id) || (q.objectiveType === 'rail' ? '到编组场自动接取' : '可接取（前往 1F 任务板）'),
              active: `进行中 ${live}/${q.targetCount}`,
              done: '已达成（前往 1F 任务板领奖）',
              claimed: '已完成 ✓',
            };
            return `
              <div class="recipe-row">
                <div>
                  <div style="font-weight:700;color:${q.isMain ? '#ffbe55' : '#eef5ff'};">${q.title}</div>
                  <div style="font-size:12px;color:#a8bed8;margin-top:4px;">${q.description}</div>
                  <div style="font-size:11px;color:#f5c445;margin-top:4px;">地点：${q.location} · 奖励：${q.rewards.xp} XP</div>
                </div>
                <div style="font-size:12px;white-space:nowrap;color:${qp.status === 'claimed' ? '#4ee69d' : '#ffbe55'};">${statusMap[qp.status]}</div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else {
      const slots = this.world.saveManager.listSlots();
      bodyHtml = `
        <div style="font-size:12px;color:#8ea4bf;margin-bottom:10px;">支持 18 个独立存档位（槽位 #18 为每 5 分钟自动存档位）。</div>
        <div class="save-grid">
          ${slots
            .map(
              (s) => `
              <div class="save-card">
                <div style="display:flex;justify-content:space-between;font-weight:700;">
                  <span style="color:#ffffff;">槽位 #${s.slot}${s.slot === 18 ? ' (自动)' : ''}</span>
                  <span style="color:#8ea4bf;">${s.empty ? '空' : `Lv.${s.level} D${s.dayCount}`}</span>
                </div>
                <div style="color:#c6d9ee;min-height:28px;">${s.empty ? '— 尚无记录 —' : `${s.zoneName}<br/><span style="font-size:10px;color:#7d92ab;">${s.savedAt}</span>`}</div>
                <div style="display:flex;gap:5px;">
                  <button class="mini-btn btn-save-slot" data-slot="${s.slot}">保存</button>
                  ${!s.empty ? `<button class="mini-btn btn-load-slot" data-slot="${s.slot}">读取</button>` : ''}
                </div>
              </div>
            `,
            )
            .join('')}
        </div>
      `;
    }

    return bodyHtml;
  }

  private inventorySaveAction(button: HTMLButtonElement): void {
    const slot = Number(button.dataset.slot);
    if (button.classList.contains('btn-save-slot')) this.world.saveToSlot(slot);
    if (button.classList.contains('btn-load-slot')) {
      this.world.loadFromSlot(slot);
      this.closeModal();
    }
  }

  private renderInventoryModal(): void {
    if (this.firstNight) {
      return mountNightBag(this.modalRoot, this.firstNight, () => this.closeModal(),
        slot => this.loadNightSave(slot), this.invTab);
    }
    // Both presentations use the same quest and save templates and actions.
    if (new URLSearchParams(location.search).get('bag') !== 'legacy') {
      return mountBag(this.modalRoot, () => ({
        ...classicBag(this.world, this.sound),
        defaultTab: this.invTab,
        pages: {
          quests: () => this.inventoryBody('quests'),
          saves: () => this.inventoryBody('saves'),
          onTab: tab => this.selectInventoryTab(tab),
          onClick: button => this.inventorySaveAction(button),
        },
      }), () => this.closeModal());
    }
    const inv = this.world.inventory;
    const bodyHtml = this.inventoryBody(this.invTab);
    this.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box">
          <div class="modal-header">
            <div class="modal-tabs">
              <button class="tab-btn ${this.invTab === 'bag' ? 'active' : ''}" data-tab="bag">背包与护甲</button>
              <button class="tab-btn ${this.invTab === 'quests' ? 'active' : ''}" data-tab="quests">任务日志</button>
              <button class="tab-btn ${this.invTab === 'saves' ? 'active' : ''}" data-tab="saves">存档 (18 槽)</button>
            </div>
            <button class="modal-close" id="btn-modal-close">关闭 [Esc]</button>
          </div>
          <div class="modal-body">${bodyHtml}</div>
        </div>
      </div>
    `;

    this.bindModalClose();
    this.modalRoot.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectInventoryTab((btn as HTMLElement).dataset.tab as 'bag' | 'quests' | 'saves');
        this.renderModal();
      });
    });
    this.modalRoot.querySelectorAll('.bag-cell').forEach((cell) => {
      cell.addEventListener('click', () => {
        const idx = Number((cell as HTMLElement).dataset.slot);
        if (this.selectedBagIndex === idx) {
          this.world.activateInventorySlot(idx);
        } else {
          this.selectedBagIndex = idx;
          this.sound.play('ui_click', 0.35);
        }
        this.renderModal();
      });
    });
    this.modalRoot.querySelectorAll('.armor-cell').forEach((cell) => {
      cell.addEventListener('click', () => {
        const idx = Number((cell as HTMLElement).dataset.armor);
        if (this.world.inventory.unequipArmorSlot(idx)) {
          this.sound.play('pickup', 0.4);
          this.renderModal();
        }
      });
    });
    this.modalRoot.querySelector('#btn-use-item')?.addEventListener('click', () => {
      this.world.activateInventorySlot(this.selectedBagIndex);
      this.renderModal();
    });
    this.modalRoot.querySelector('#btn-store-armor')?.addEventListener('click', () => {
      if (inv.storeArmor(this.selectedBagIndex)) {
        this.sound.play('pickup', 0.4);
        this.renderModal();
      }
    });
    this.modalRoot.querySelectorAll<HTMLButtonElement>('[data-retrieve-armor]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (inv.retrieveArmor(btn.dataset.retrieveArmor!)) {
          this.sound.play('pickup', 0.4);
          this.renderModal();
        }
      });
    });
    this.modalRoot.querySelectorAll<HTMLButtonElement>('.btn-save-slot, .btn-load-slot').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.inventorySaveAction(btn);
        if (this.activeModal === 'inventory') this.renderModal();
      });
    });
  }

  private renderRecipeModal(title: string, list: typeof CRAFTING_RECIPES, mode: 'craft' | 'buy'): void {
    const matCount = this.world.inventory.getCount('material');
    this.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box">
          <div class="modal-header">
            <div class="modal-title">${title}</div>
            <div style="display:flex;align-items:center;gap:12px;">
              <span style="font-size:12px;color:#ffbe55;">当前废金属材料：<strong>${matCount}</strong></span>
              <button class="modal-close" id="btn-modal-close">关闭 [Esc]</button>
            </div>
          </div>
          <div class="modal-body">
            <div class="recipe-list">
              ${list
                .map((rec) => {
                  const costsHtml = rec.costs
                    .map((c) => {
                      const have = this.world.inventory.getCount(c.id);
                      return `<span class="${have >= c.count ? 'cost-ok' : 'cost-bad'}">${ITEM_DEFS[c.id]?.name} ${have}/${c.count}</span>`;
                    })
                    .join(' · ');
                  const can = this.world.inventory.previewTransaction(rec.costs, rec.outputs).ok;
                  return `
                    <div class="recipe-row">
                      <div>
                        <div style="font-weight:700;font-size:14px;">${rec.name}</div>
                        <div style="font-size:12px;color:#9eb5ce;margin-top:3px;">${rec.description}</div>
                        <div style="font-size:12px;margin-top:5px;">消耗：${costsHtml}</div>
                      </div>
                      <button class="tac-btn ${can ? 'primary' : ''} btn-do-rec" data-id="${rec.id}" style="width:120px;" ${can ? '' : 'disabled'}>
                        <span>${mode === 'craft' ? '制作' : '购买'}</span><span>→</span>
                      </button>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindModalClose();
    this.modalRoot.querySelectorAll('.btn-do-rec').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.id!;
        if (mode === 'craft') this.world.craftRecipe(id);
        else this.world.buyOffer(id);
        this.renderModal();
        this.forceHudRefresh();
      });
    });
  }

  private renderQuestBoardModal(): void {
    this.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box">
          <div class="modal-header">
            <div class="modal-title">罗德岛前哨 · 作战任务公告板</div>
            <button class="modal-close" id="btn-modal-close">关闭 [Esc]</button>
          </div>
          <div class="modal-body">
            <div class="quest-list">
              ${QUEST_DEFS.map((q) => {
                const qp = this.world.quests[q.id];
                const live = q.objectiveType === 'deliver' ? this.world.inventory.getCount(q.targetId) : qp.count;
                const canDeliver = qp.status === 'active' && q.objectiveType === 'deliver' && live >= q.targetCount;
                let actionBtn = '';
                if (qp.status === 'available' && railLock(q.id)) {
                  actionBtn = `<span style="font-size:12px;white-space:nowrap;color:#b6c4d0">${railLock(q.id)}</span>`;
                } else if (qp.status === 'available') {
                  actionBtn = `<button class="tac-btn primary btn-q-accept" data-id="${q.id}" style="width:124px;"><span>接取任务</span><span>+</span></button>`;
                } else if (qp.status === 'done' || canDeliver) {
                  actionBtn = `<button class="tac-btn primary btn-q-claim" data-id="${q.id}" style="width:124px;"><span>交付领奖</span><span>✓</span></button>`;
                } else if (qp.status === 'claimed') {
                  actionBtn = `<span style="color:#4ee69d;font-weight:700;font-size:12px;">已完成 ✓</span>`;
                } else {
                  actionBtn = `<span style="color:#ffbe55;font-size:12px;">进行中 ${live}/${q.targetCount}</span>`;
                }
                const rewardText = q.id === 'white_signal' && !this.world.rail.route
                  ? '急救包×3 或废金属材料×12，取决于送热路线'
                  : this.world.rail.rewards(q).map((r) => `${ITEM_DEFS[r.id]?.name}×${r.count}`).join('、');
                return `
                  <div class="recipe-row">
                    <div>
                      <div style="font-weight:700;color:${q.isMain ? '#ffbe55' : '#eef5ff'};">${q.title}</div>
                      <div style="font-size:12px;color:#a8bed8;margin-top:4px;">${q.description}</div>
                      <div style="font-size:11px;color:#f5c445;margin-top:4px;">奖励：${q.rewards.xp} XP · ${rewardText}</div>
                    </div>
                    <div>${actionBtn}</div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindModalClose();
    this.modalRoot.querySelectorAll('.btn-q-accept').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qid = (btn as HTMLElement).dataset.id!;
        if (this.world.acceptQuest(qid)) {
          this.triggerQuestNotification(qid);
        }
        this.renderModal();
        this.forceHudRefresh();
      });
    });
    this.modalRoot.querySelectorAll('.btn-q-claim').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.world.submitOrClaimQuest((btn as HTMLElement).dataset.id!);
        this.renderModal();
        this.forceHudRefresh();
      });
    });
  }

  private renderMapModal(): void {
    const night = this.firstNight;
    const codes = Object.values(this.world.discoveredCodes);
    this.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box">
          <div class="modal-header">
            <div class="modal-title">${night ? (night.getZone().tutorial ? '第一夜 · 出发路线' : '第一夜 · 雪原地图') : '北境探索区域总览'} [${keyLabel('KeyM')}]</div>
            <button class="modal-close" id="btn-modal-close">关闭 [Esc]</button>
          </div>
          <div class="modal-body">
            ${night ? nightMapBody(night) : `
            ${
              codes.length > 0
                ? `<div style="margin-bottom:12px;padding:8px 12px;background:rgba(36,20,24,0.78);border-left:3px solid #e6323e;font-size:12px;">已破译密码线索：<strong>${codes.join(' / ')}</strong></div>`
                : ''
            }
            ${railMap(this.world)}
            <div class="world-map-grid">
              ${ZONE_LIST.map((z) => {
                const rt = this.world.zoneRuntimes[z.id];
                const isCur = z.id === this.world.currentZoneId;
                const alive = rt.monsters.filter((m) => m.state !== 'dead' && !m.neutral).length;
                const hasDrop = this.world.supplyDrop.active && this.world.supplyDrop.zoneId === z.id;
                return `
                  <div class="map-node-card ${isCur ? 'current' : ''}">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <strong style="color:${isCur ? '#ff4754' : '#f4f7fb'};">${z.name}${isCur ? ' (当前)' : ''}</strong>
                      <span class="threat-badge threat-${z.threatLevel}">${z.threatLevel === 0 ? 'SAFE' : `L${z.threatLevel}`}</span>
                    </div>
                    <div style="font-size:11px;color:#9eb5ce;margin-top:4px;">${z.subtitle}</div>
                    <div style="font-size:11px;color:#7994b3;margin-top:4px;">
                      状态：${!rt.visited ? '未探索' : rt.spawned ? `已探索 · 剩余敌对 ${alive}` : '已探索 · 敌情未知'} ${hasDrop ? '· <strong style="color:#4ee69d;">[空投信标活跃]</strong>' : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>`}
          </div>
        </div>
      </div>
    `;
    this.bindModalClose();
  }

  private renderPasscodeModal(): void {
    if (!this.passcodeState) return;
    const hints = Object.values(this.world.discoveredCodes);
    this.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box narrow">
          <div class="modal-header">
            <div class="modal-title">${this.passcodeState.label}</div>
            <button class="modal-close" id="btn-modal-close">取消</button>
          </div>
          <div class="modal-body">
            <div style="font-size:12.5px;color:#b8cde3;">请输入 4 位数字密码解锁保险箱：</div>
            ${
              hints.length > 0
                ? `<div style="margin-top:6px;font-size:12px;color:#f5c445;">已记录线索密码：<strong>${hints.join(' 、 ')}</strong></div>`
                : '<div style="margin-top:6px;font-size:11.5px;color:#8ea4bf;">提示：可在办事处 2F 情报终端与村屋笔记中查找密码。</div>'
            }
            <input type="text" maxlength="4" class="passcode-input" id="passcode-field" placeholder="----" autocomplete="off" />
            <button class="tac-btn primary" id="btn-passcode-submit" style="width:100%;">
              <span>确认解锁</span><span>UNLOCK →</span>
            </button>
          </div>
        </div>
      </div>
    `;
    this.bindModalClose();
    const field = this.modalRoot.querySelector('#passcode-field') as HTMLInputElement;
    field?.focus();
    const submit = () => {
      if (!this.passcodeState) return;
      if (this.world.tryUnlockSafe(this.passcodeState.nodeId, field.value)) {
        this.closeModal();
      }
    };
    this.modalRoot.querySelector('#btn-passcode-submit')?.addEventListener('click', submit);
    field?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submit();
    });
  }

  private renderLoreModal(): void {
    if (!this.loreState) return;
    this.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box narrow">
          <div class="modal-header">
            <div class="modal-title">${this.loreState.title}</div>
            <button class="modal-close" id="btn-modal-close">关闭 [Esc]</button>
          </div>
          <div class="modal-body">
            <p style="font-size:13.5px;line-height:1.75;color:#dbe9fa;margin:0 0 14px;">${this.loreState.text}</p>
            ${
              this.loreState.code
                ? `<div style="padding:10px;background:rgba(36,20,24,0.8);border-left:3px solid #e6323e;color:#ffffff;font-size:13px;">已自动记录密码至地图情报：<strong>${this.loreState.code}</strong></div>`
                : ''
            }
          </div>
        </div>
      </div>
    `;
    this.bindModalClose();
  }

  private renderDialogueModal(): void {
    if (!this.dialogueState) return;
    this.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box narrow">
          <div class="modal-header">
            <div class="modal-title">${this.dialogueState.speaker}</div>
            <button class="modal-close" id="btn-modal-close">继续 [Esc]</button>
          </div>
          <div class="modal-body">
            <p style="font-size:13.5px;line-height:1.75;color:#e5f1ff;white-space:pre-line;margin:0;">${dialogueHints(this.dialogueState.text)}</p>
          </div>
        </div>
      </div>
    `;
    this.bindModalClose();
  }

  private renderDebugModal(): void {
    if (this.firstNight) {
      const w = this.firstNight;
      this.modalRoot.innerHTML = `
        <div class="modal-backdrop"><div class="modal-box narrow">
          <div class="modal-header"><div class="modal-title">第一夜 · 旅程信息</div>
            <button class="modal-close" id="btn-modal-close">关闭 [F1/Esc]</button></div>
          <div class="modal-body"><strong>${w.objective}</strong>
            <p>${w.getZone().name} · 第 ${w.dayCount} 天 · ${w.getClockString()}</p>
            <p>家 · ${w.night.home ? w.zones[w.night.home.zoneId].name : '尚未设立'}</p>
            <p>[Tab] 或 [${keyLabel('KeyI')}] → 存档　·　[Esc] → 存档管理</p>
          </div>
        </div></div>`;
      this.bindModalClose();
      return;
    }
    this.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box">
          <div class="modal-header">
            <div class="modal-title">[F1] 调试与快速体验面板</div>
            <button class="modal-close" id="btn-modal-close">关闭 [F1/Esc]</button>
          </div>
          <div class="modal-body">
            <div style="font-size:12px;color:#8ea4bf;margin-bottom:8px;">快捷操作</div>
            <div class="debug-grid" style="margin-bottom:16px;">
              <button class="tac-btn" id="dbg-daynight"><span>切换昼夜</span><span>D/N</span></button>
              <button class="tac-btn" id="dbg-supply"><span>发放补给</span><span>+物资</span></button>
              <button class="tac-btn" id="dbg-heal"><span>满血恢复</span><span>HP</span></button>
              <button class="tac-btn" id="dbg-zombie"><span>生成僵尸</span><span>+Z</span></button>
              <button class="tac-btn" id="dbg-hound"><span>生成野狗</span><span>+H</span></button>
              <button class="tac-btn" id="dbg-raider"><span>生成掠夺者</span><span>+R</span></button>
              <button class="tac-btn" id="dbg-clacker"><span>生成扣轨蟹</span><span>+C</span></button>
              <button class="tac-btn" id="dbg-wisp"><span>生成鸣灯蛾</span><span>+W</span></button>
            </div>
            <div style="font-size:12px;color:#8ea4bf;margin-bottom:8px;">快速传送至任意区域（共 ${ZONE_LIST.length} 个区域）</div>
            <div class="debug-grid">
              ${ZONE_LIST.map(
                (z) => `<button class="mini-btn dbg-tp" data-zone="${z.id}" style="padding:8px;text-align:left;">${z.name}</button>`,
              ).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
    this.bindModalClose();
    this.modalRoot.querySelector('#dbg-daynight')?.addEventListener('click', () => {
      this.world.debugToggleDayNight();
      this.closeModal();
    });
    this.modalRoot.querySelector('#dbg-supply')?.addEventListener('click', () => {
      this.world.debugGrantSupplies();
      this.closeModal();
    });
    this.modalRoot.querySelector('#dbg-heal')?.addEventListener('click', () => {
      this.world.player.hp = this.world.player.maxHp;
      this.pushToast('[F1] 生命值已恢复至满值');
      this.closeModal();
    });
    const sp = (k: MonsterKind) => {
      this.world.debugSpawnMonster(k);
      this.closeModal();
    };
    this.modalRoot.querySelector('#dbg-zombie')?.addEventListener('click', () => sp('zombie'));
    this.modalRoot.querySelector('#dbg-hound')?.addEventListener('click', () => sp('hound'));
    this.modalRoot.querySelector('#dbg-raider')?.addEventListener('click', () => sp('raider'));
    this.modalRoot.querySelector('#dbg-clacker')?.addEventListener('click', () => sp('clacker'));
    this.modalRoot.querySelector('#dbg-wisp')?.addEventListener('click', () => sp('wisp'));
    this.modalRoot.querySelectorAll('.dbg-tp').forEach((btn) => {
      btn.addEventListener('click', () => {
        const zid = (btn as HTMLElement).dataset.zone!;
        const z = ZONE_DEFS[zid];
        this.world.enterZoneImmediate(zid, Math.min(360, z.width * 0.3), z.floorY, 0);
        this.closeModal();
      });
    });
  }

  private renderPauseModal(): void {
    const night = this.firstNight;
    this.modalRoot.innerHTML = `
      <div class="modal-backdrop${night ? ' journey-pause' : ''}">
        <div class="modal-box narrow">
          <div class="modal-header">
            <div class="modal-title">游戏暂停</div>
            <button class="modal-close" id="btn-modal-close">继续 [Esc]</button>
          </div>
          <div class="modal-body" style="display:flex;flex-direction:column;gap:10px;">
            <button class="tac-btn primary" id="btn-pause-resume"><span>继续探索</span><span>→</span></button>
            <button class="tac-btn" id="btn-pause-settings"><span>游戏设置</span><span>SETTINGS</span></button>
            <button class="tac-btn" id="btn-pause-save"><span>${night ? '存档管理' : '快速存档（槽位 #1）'}</span><span>SAVE</span></button>
            <button class="tac-btn" id="btn-pause-title"><span>返回标题界面</span><span>MENU</span></button>
          </div>
        </div>
      </div>
    `;
    this.bindModalClose();
    const resume = this.modalRoot.querySelector<HTMLButtonElement>('#btn-pause-resume');
    resume?.addEventListener('click', () => this.closeModal());
    if (this.autoPaused) resume?.addEventListener('keydown', event => {
      if (event.repeat && ['Enter', 'NumpadEnter', 'Space'].includes(event.code)) event.preventDefault();
    });
    if (night) {
      const buttons = [...this.modalRoot.querySelectorAll<HTMLButtonElement>('.modal-body button')];
      buttons[0].focus({ preventScroll: true });
      buttons.forEach((button, i) => button.addEventListener('keydown', event => {
        if (event.code !== 'ArrowDown' && event.code !== 'ArrowUp') return;
        event.preventDefault();
        const dir = event.code === 'ArrowDown' ? 1 : -1;
        buttons[(i + dir + buttons.length) % buttons.length].focus();
      }));
    }
    this.modalRoot.querySelector('#btn-pause-settings')?.addEventListener('click', () => {
      openSettings(this.sound, () => { this.lastHudHash = ''; });
    });
    this.modalRoot.querySelector('#btn-pause-save')?.addEventListener('click', () => {
      if (night) {
        // The pause menu still allows loading during the fall/respawn lock.
        if (this.nightLock) {
          this.activeModal = 'inventory';
          this.invTab = 'saves';
          this.renderInventoryModal();
        } else {
          this.toggleInventory('saves');
        }
        this.modalRoot.firstElementChild?.setAttribute('data-pause-saves', '');
        return;
      }
      this.world.saveToSlot(1);
      if (!this.autoPaused) this.closeModal();
    });
    this.modalRoot.querySelector('#btn-pause-title')?.addEventListener('click', () => {
      this.closeModal();
      this.titleOpen = true;
      this.hudRoot.replaceChildren();
      this.toastRoot.replaceChildren();
      this.renderTitleScreen();
      this.notifyBlocking();
    });
  }

  private bindModalClose(): void {
    this.modalRoot.querySelector('#btn-modal-close')?.addEventListener('click', () => this.closeModal());
    this.modalRoot.querySelector('.modal-backdrop')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget && !(this.autoPaused && this.activeModal === 'pause')) this.closeModal();
    });
  }
}
