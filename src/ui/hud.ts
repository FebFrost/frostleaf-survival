import { CRAFTING_RECIPES, ITEM_DEFS, MERCHANT_OFFERS, SLOT_TO_WEAPON, WEAPON_DEFS } from '../data/items';
import { QUEST_DEFS } from '../data/quests';
import { ZONE_DEFS, ZONE_LIST } from '../data/zones';
import type { GameEvent, MonsterKind } from '../core/types';
import type { GameWorld } from '../core/world';
import type { SoundEngine } from '../engine/audio';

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
  | 'dialogue';

export class HudController {
  private hudRoot: HTMLElement;
  private modalRoot: HTMLElement;
  private toastRoot: HTMLElement;
  private titleRoot: HTMLElement;

  private world: GameWorld;
  private sound: SoundEngine;

  titleOpen = true;
  activeModal: ModalKind = null;
  private invTab: 'bag' | 'quests' | 'saves' = 'bag';
  private selectedBagIndex = 0;

  private passcodeState: { nodeId: string; label: string } | null = null;
  private loreState: { title: string; text: string; code?: string } | null = null;
  private dialogueState: { speaker: string; text: string } | null = null;

  private hudTickAcc = 0;
  private lastHudHash = '';

  onUiBlockingChanged?: (blocked: boolean) => void;
  onStartGame?: () => void;

  constructor(world: GameWorld, sound: SoundEngine) {
    this.world = world;
    this.sound = sound;
    this.hudRoot = document.getElementById('hud-root')!;
    this.modalRoot = document.getElementById('modal-root')!;
    this.toastRoot = document.getElementById('toast-root')!;
    this.titleRoot = document.getElementById('title-root')!;
    this.renderTitleScreen();
    this.notifyBlocking();
  }

  private notifyBlocking(): void {
    this.onUiBlockingChanged?.(this.titleOpen || this.activeModal !== null);
  }

  isBlocked(): boolean {
    return this.titleOpen || this.activeModal !== null;
  }

  private renderTitleScreen(): void {
    if (!this.titleOpen) {
      this.titleRoot.innerHTML = '';
      return;
    }
    const saves = this.world.saveManager.listSlots();
    const latestSave = saves.find((s) => !s.empty);

    this.titleRoot.innerHTML = `
      <div class="title-screen">
        <div class="title-left">
          <div class="title-tag">HD-2D SURVIVAL REMAKE · V2.0</div>
          <h1 class="title-h1">FROSTLEAF<br/>SURVIVAL</h1>
          <p class="title-sub">
            霜叶 · 北境末日求生。在风雪笼罩的 10 个立体室内外区域中探索、搜刮、破门突围与生存制作。<br/>
            全新 HD-2D 像素场景 · 实时动态手电与光影 · 完整战斗与生存闭环。
          </p>
          <div class="title-actions">
            <button class="tac-btn primary" id="btn-start-new">
              <span>开始新旅程</span><span>START →</span>
            </button>
            <button class="tac-btn" id="btn-continue-save" ${latestSave ? '' : 'disabled'}>
              <span>${latestSave ? `继续存档 #${latestSave.slot} (${latestSave.zoneName})` : '继续上次存档（暂无）'}</span>
              <span>LOAD</span>
            </button>
          </div>
        </div>
        <div class="title-hero-card">
          <div class="title-portrait-wrap">
            <img src="./assets/ui/frostleaf_portrait.png" alt="Frostleaf" />
            <div>
              <div style="font-size:15px;font-weight:700;color:#fff;">干员：霜叶</div>
              <div style="font-size:11px;color:#5ce1ff;margin-top:2px;">RHODES NORTH OUTPOST</div>
              <div style="font-size:11px;color:#9eb3cc;margin-top:4px;">初始装备：霜刃手斧 / P45 / MP5 / 撬棍</div>
            </div>
          </div>
          <ul class="title-feature-list">
            <li>WASD / 方向键移动，Shift 疾跑，Space 跳跃（S+Space 下落平台）</li>
            <li>近战左键直劈；枪械左/右键进入瞄准并收束准心，再左键开火</li>
            <li>F 开关战术手电，R 上弹，Q 投掷手榴弹，H 快捷急救，E 交互</li>
            <li>I / Tab 打开背包任务存档，M 世界地图，F1 调试与传送面板</li>
          </ul>
        </div>
      </div>
    `;

    this.titleRoot.querySelector('#btn-start-new')?.addEventListener('click', () => {
      this.sound.unlock();
      this.world.resetNewGame();
      this.titleOpen = false;
      this.renderTitleScreen();
      this.notifyBlocking();
      this.forceHudRefresh();
      this.onStartGame?.();
    });

    this.titleRoot.querySelector('#btn-continue-save')?.addEventListener('click', () => {
      if (!latestSave) return;
      this.sound.unlock();
      this.world.loadFromSlot(latestSave.slot);
      this.titleOpen = false;
      this.renderTitleScreen();
      this.notifyBlocking();
      this.forceHudRefresh();
      this.onStartGame?.();
    });
  }

  consumeEvents(events: GameEvent[]): void {
    for (const ev of events) {
      const p = ev.payload ?? {};
      if (ev.type === 'toast') {
        this.pushToast(String(p.text ?? ''));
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
      } else if (ev.type === 'dialogue') {
        this.dialogueState = { speaker: String(p.speaker), text: String(p.text) };
        this.openModal('dialogue');
      }
    }
  }

  pushToast(text: string): void {
    if (!text) return;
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

  openModal(kind: ModalKind): void {
    if (this.titleOpen) return;
    this.activeModal = kind;
    this.renderModal();
    this.notifyBlocking();
  }

  closeModal(): void {
    this.activeModal = null;
    this.modalRoot.innerHTML = '';
    this.notifyBlocking();
    this.forceHudRefresh();
  }

  toggleInventory(): void {
    if (this.titleOpen) return;
    if (this.activeModal === 'inventory') this.closeModal();
    else {
      this.invTab = 'bag';
      this.openModal('inventory');
    }
  }

  toggleMap(): void {
    if (this.titleOpen) return;
    if (this.activeModal === 'map') this.closeModal();
    else this.openModal('map');
  }

  toggleDebug(): void {
    if (this.titleOpen) return;
    if (this.activeModal === 'debug') this.closeModal();
    else this.openModal('debug');
  }

  togglePauseOrClose(): void {
    if (this.titleOpen) return;
    if (this.activeModal !== null) this.closeModal();
    else this.openModal('pause');
  }

  update(dt: number): void {
    if (this.titleOpen) return;
    this.hudTickAcc += dt;
    if (this.hudTickAcc >= 0.08) {
      this.hudTickAcc = 0;
      this.refreshHudIfChanged();
    }
  }

  forceHudRefresh(): void {
    this.lastHudHash = '';
    this.refreshHudIfChanged();
  }

  private refreshHudIfChanged(): void {
    const p = this.world.player;
    const zone = this.world.getZone();
    const w = this.world.getEquippedWeapon();
    const reserve = w.ammoId ? this.world.inventory.getCount(w.ammoId) : 0;
    const mag = p.mags[w.id] ?? 0;
    const medCnt = this.world.inventory.getCount('medicine');
    const grenCnt = this.world.inventory.getCount('grenade');
    const dr = Math.round(this.world.inventory.getArmorReduction() * 100);
    const clock = this.world.getClockString();
    const night = this.world.getNightFactor() > 0.35;
    const tracked = this.world.getTrackedQuests();
    const qSig = tracked.map((t) => `${t.def.id}:${t.liveCount}:${t.progress.status}`).join('|');

    const hash = [
      p.hp,
      p.maxHp,
      p.xp,
      p.level,
      p.weaponSlot,
      mag,
      reserve,
      p.reloading,
      p.flashlightOn,
      medCnt,
      grenCnt,
      dr,
      zone.id,
      this.world.dayCount,
      clock,
      night,
      this.sound.muted,
      this.world.supplyDrop.active ? this.world.supplyDrop.zoneId : '',
      qSig,
    ].join('#');

    if (hash === this.lastHudHash) return;
    this.lastHudHash = hash;

    const hpPct = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100));
    const xpPct = Math.max(0, Math.min(100, (p.xp / this.world.getXpForNextLevel()) * 100));

    // Build visual ammo pips
    let ammoHtml = '';
    if (w.type === 'ranged' && w.magSize) {
      const pipsCount = Math.min(w.magSize, 30);
      let pips = '';
      for (let i = 0; i < pipsCount; i++) {
        pips += `<span class="ammo-pip ${i < mag ? '' : 'empty'}"></span>`;
      }
      ammoHtml = `
        <div class="ammo-panel">
          <div class="ammo-numbers">
            <span class="ammo-mag">${mag}<span style="font-size:12px;color:#8ea4bf;"> / ${reserve}</span></span>
            <span style="font-size:11px;color:${p.reloading ? '#ffbe55' : '#5ce1ff'};">${p.reloading ? '上弹中...' : '[R] 装弹'}</span>
          </div>
          <div class="ammo-pips">${pips}</div>
        </div>
      `;
    } else {
      ammoHtml = `
        <div class="ammo-panel">
          <div class="ammo-numbers">
            <span style="font-size:14px;font-weight:700;color:#7de8ff;">${w.name}</span>
          </div>
          <div style="font-size:11px;color:#9eb5ce;">${w.id === 'crowbar' ? '可撬开松动地板 [E]' : '左键直劈 · 保持奔跑惯性'}</div>
        </div>
      `;
    }

    // Minimap SVG topology
    const mapSvg = this.buildMiniMapSvg();

    const questHtml =
      tracked.length > 0
        ? `
        <div class="quest-tracker">
          <div class="quest-tracker-hdr">当前任务追踪</div>
          ${tracked
            .map((t) => {
              const isDone = t.progress.status === 'done' || t.liveCount >= t.def.targetCount;
              return `
                <div class="quest-track-item">
                  <div class="q-title">${t.def.title}</div>
                  <div class="q-prog ${isDone ? 'done' : ''}">
                    ${isDone ? '✓ 目标已达成，请回 1F 任务板交付' : `进度 ${t.liveCount} / ${t.def.targetCount} · ${t.def.location}`}
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `
        : '';

    this.hudRoot.innerHTML = `
      <div class="hud-top-left">
        <div class="status-card">
          <img class="hud-portrait" src="./assets/ui/frostleaf_portrait.png" alt="Frostleaf" />
          <div class="status-bars">
            <div class="status-row">
              <strong style="color:#fff;">霜叶 <span style="color:#5ce1ff;">Lv.${p.level}</span></strong>
              <span style="font-weight:700;color:${hpPct < 35 ? '#ff6b78' : '#f1f7ff'};">HP ${p.hp} / ${p.maxHp}</span>
            </div>
            <div class="hp-track"><div class="hp-fill" style="width:${hpPct}%"></div></div>
            <div class="xp-track"><div class="xp-fill" style="width:${xpPct}%"></div></div>
            <div class="status-chips">
              <span class="chip">护甲减伤 ${dr}%</span>
              <span class="chip ${p.flashlightOn ? 'on' : ''}">[F] 手电 ${p.flashlightOn ? '开' : '关'}</span>
            </div>
          </div>
        </div>
        ${questHtml}
      </div>

      <div class="hud-top-right">
        <div class="zone-card">
          <div class="zone-title">${zone.name}</div>
          <div class="zone-meta">
            <span class="threat-badge threat-${zone.threatLevel}">
              ${zone.threatLevel === 0 ? '安全区' : `威胁 L${zone.threatLevel}`}
            </span>
            <span>Day ${this.world.dayCount} · ${clock} ${zone.zoneType === 'indoor' ? '室内' : night ? '🌙 夜' : '☀ 昼'}</span>
          </div>
        </div>
        <div class="minimap-box" id="hud-minimap-btn" title="点击打开世界地图 [M]">
          ${mapSvg}
        </div>
        <div class="hud-quick-btns">
          <button class="mini-btn" id="btn-hud-inv">[I] 背包</button>
          <button class="mini-btn" id="btn-hud-map">[M] 地图</button>
          <button class="mini-btn" id="btn-hud-mute">${this.sound.muted ? '🔇 静音' : '🔊 音效'}</button>
          <button class="mini-btn" id="btn-hud-f1">[F1] 调试</button>
        </div>
      </div>

      <div class="hud-bottom">
        <div class="hotbar-row">
          ${([1, 2, 3, 4] as const)
            .map((slot) => {
              const wd = WEAPON_DEFS[SLOT_TO_WEAPON[slot]];
              return `
                <div class="weapon-slot ${p.weaponSlot === slot ? 'active' : ''}" data-slot="${slot}">
                  <span class="slot-key">${slot}</span>
                  <img src="${wd.icon}" alt="${wd.name}" />
                  <span class="slot-name">${wd.id === 'axe' ? '手斧' : wd.id === 'pistol' ? 'P45' : wd.id === 'mp5' ? 'MP5' : '撬棍'}</span>
                </div>
              `;
            })
            .join('')}
          ${ammoHtml}
          <div class="quick-consumables">
            <div class="consumable-pill" id="btn-quick-grenade" title="投掷手榴弹 [Q]">
              <span class="slot-key">Q</span>
              <img src="./assets/ui/grenade.png" alt="grenade" />
              <span class="cnt">×${grenCnt}</span>
            </div>
            <div class="consumable-pill" id="btn-quick-heal" title="使用急救包 [H]">
              <span class="slot-key">H</span>
              <img src="./assets/ui/medicine.png" alt="med" />
              <span class="cnt">×${medCnt}</span>
            </div>
          </div>
        </div>
        <div class="controls-strip">
          WASD 移动 · Shift 疾跑 · Space 跳 / S+Space 下落 · 左键/右键瞄准开火 · E 交互 · F 手电 · R 装弹 · I 背包 · M 地图
        </div>
      </div>
    `;

    this.hudRoot.querySelector('#btn-hud-inv')?.addEventListener('click', () => this.toggleInventory());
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
    this.hudRoot.querySelectorAll('.weapon-slot').forEach((el) => {
      el.addEventListener('click', () => {
        const s = Number((el as HTMLElement).dataset.slot) as 1 | 2 | 3 | 4;
        this.world.player.weaponSlot = s;
        this.world.cancelReload();
        if (WEAPON_DEFS[SLOT_TO_WEAPON[s]].type !== 'ranged') this.world.player.aiming = false;
        this.forceHudRefresh();
      });
    });
  }

  private buildMiniMapSvg(): string {
    const cx = 104;
    const cy = 68;
    const dx = 38;
    const dy = 18;
    const lines: string[] = [];
    const seenEdge = new Set<string>();

    for (const z of ZONE_LIST) {
      for (const ex of z.exits) {
        const dst = ZONE_DEFS[ex.targetZone];
        if (!dst) continue;
        const key = [z.id, dst.id].sort().join('--');
        if (seenEdge.has(key)) continue;
        seenEdge.add(key);
        lines.push(
          `<line x1="${cx + z.mapPos.x * dx}" y1="${cy + z.mapPos.y * dy}" x2="${cx + dst.mapPos.x * dx}" y2="${cy + dst.mapPos.y * dy}" stroke="rgba(92,225,255,0.35)" stroke-width="1.5" />`,
        );
      }
    }

    const nodes = ZONE_LIST.map((z) => {
      const nx = cx + z.mapPos.x * dx;
      const ny = cy + z.mapPos.y * dy;
      const isCur = z.id === this.world.currentZoneId;
      const visited = this.world.zoneRuntimes[z.id]?.visited;
      const hasDrop = this.world.supplyDrop.active && this.world.supplyDrop.zoneId === z.id;
      const fill = isCur ? '#5ce1ff' : hasDrop ? '#4ee69d' : visited ? '#4b6c8f' : '#223045';
      return `<rect x="${nx - 9}" y="${ny - 5}" width="18" height="10" rx="2" fill="${fill}" stroke="${isCur ? '#ffffff' : 'rgba(92,225,255,0.45)'}" stroke-width="${isCur ? 1.8 : 1}" />`;
    }).join('');

    return `<svg width="196" height="92" viewBox="0 0 196 92">${lines.join('')}${nodes}</svg>`;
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
    else if (this.activeModal === 'debug') this.renderDebugModal();
    else if (this.activeModal === 'pause') this.renderPauseModal();
  }

  private renderInventoryModal(): void {
    const inv = this.world.inventory;
    let bodyHtml = '';

    if (this.invTab === 'bag') {
      const selItem = inv.slots[this.selectedBagIndex];
      const selDef = selItem ? ITEM_DEFS[selItem.id] : null;
      bodyHtml = `
        <div style="font-size:12px;color:#8ea4bf;margin-bottom:8px;">
          护甲栏（总减伤 <strong style="color:#5ce1ff;">${Math.round(inv.getArmorReduction() * 100)}%</strong>，上限 65%，点击护甲可卸下）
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
                    <img src="${selDef.icon}" style="width:44px;height:44px;image-rendering:pixelated;border:1px solid rgba(92,225,255,0.3);padding:4px;" />
                    <div>
                      <div style="font-size:14px;font-weight:700;">${selDef.name}</div>
                      <div style="font-size:11px;color:#ffbe55;">持有 ×${selItem.count} / 上限 ${selDef.stackMax}</div>
                    </div>
                  </div>
                  <div style="font-size:12px;color:#b7cae0;line-height:1.5;">${selDef.description}</div>
                  ${
                    selDef.category === 'consumable' || selDef.category === 'armor'
                      ? `<button class="tac-btn primary" id="btn-use-item"><span>${selDef.category === 'armor' ? '装备到护甲栏' : '立即使用'}</span><span>USE</span></button>`
                      : ''
                  }
                `
                : '<div style="font-size:12px;color:#7a90ab;">点击左侧物品格查看详情、使用急救包或装备防弹衣。</div>'
            }
          </div>
        </div>
      `;
    } else if (this.invTab === 'quests') {
      bodyHtml = `
        <div class="quest-list">
          ${QUEST_DEFS.map((q) => {
            const qp = this.world.quests[q.id];
            const live = q.objectiveType === 'deliver' ? this.world.inventory.getCount(q.targetId) : qp.count;
            const statusMap: Record<string, string> = {
              available: '可接取（前往 1F 任务板）',
              active: `进行中 ${live}/${q.targetCount}`,
              done: '已达成（前往 1F 任务板领奖）',
              claimed: '已完成 ✓',
            };
            return `
              <div class="recipe-row">
                <div>
                  <div style="font-weight:700;color:${q.isMain ? '#ffbe55' : '#eef5ff'};">${q.title}</div>
                  <div style="font-size:12px;color:#a8bed8;margin-top:4px;">${q.description}</div>
                  <div style="font-size:11px;color:#5ce1ff;margin-top:4px;">地点：${q.location} · 奖励：${q.rewards.xp} XP</div>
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
                  <span style="color:#5ce1ff;">槽位 #${s.slot}${s.slot === 18 ? ' (自动)' : ''}</span>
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
        this.invTab = (btn as HTMLElement).dataset.tab as 'bag' | 'quests' | 'saves';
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
    this.modalRoot.querySelectorAll('.btn-save-slot').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.world.saveToSlot(Number((btn as HTMLElement).dataset.slot));
        this.renderModal();
      });
    });
    this.modalRoot.querySelectorAll('.btn-load-slot').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.world.loadFromSlot(Number((btn as HTMLElement).dataset.slot));
        this.closeModal();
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
                if (qp.status === 'available') {
                  actionBtn = `<button class="tac-btn primary btn-q-accept" data-id="${q.id}" style="width:124px;"><span>接取任务</span><span>+</span></button>`;
                } else if (qp.status === 'done' || canDeliver) {
                  actionBtn = `<button class="tac-btn primary btn-q-claim" data-id="${q.id}" style="width:124px;"><span>交付领奖</span><span>✓</span></button>`;
                } else if (qp.status === 'claimed') {
                  actionBtn = `<span style="color:#4ee69d;font-weight:700;font-size:12px;">已完成 ✓</span>`;
                } else {
                  actionBtn = `<span style="color:#ffbe55;font-size:12px;">进行中 ${live}/${q.targetCount}</span>`;
                }
                const rewardText = q.rewards.items.map((r) => `${ITEM_DEFS[r.id]?.name}×${r.count}`).join('、');
                return `
                  <div class="recipe-row">
                    <div>
                      <div style="font-weight:700;color:${q.isMain ? '#ffbe55' : '#eef5ff'};">${q.title}</div>
                      <div style="font-size:12px;color:#a8bed8;margin-top:4px;">${q.description}</div>
                      <div style="font-size:11px;color:#5ce1ff;margin-top:4px;">奖励：${q.rewards.xp} XP · ${rewardText}</div>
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
        this.world.acceptQuest((btn as HTMLElement).dataset.id!);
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
    const codes = Object.values(this.world.discoveredCodes);
    this.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box">
          <div class="modal-header">
            <div class="modal-title">北境探索区域总览 [M]</div>
            <button class="modal-close" id="btn-modal-close">关闭 [Esc]</button>
          </div>
          <div class="modal-body">
            ${
              codes.length > 0
                ? `<div style="margin-bottom:12px;padding:8px 12px;background:rgba(28,58,82,0.7);border-left:3px solid #5ce1ff;font-size:12px;">已破译密码线索：<strong>${codes.join(' / ')}</strong></div>`
                : ''
            }
            <div class="world-map-grid">
              ${ZONE_LIST.map((z) => {
                const rt = this.world.zoneRuntimes[z.id];
                const isCur = z.id === this.world.currentZoneId;
                const alive = rt.monsters.filter((m) => m.state !== 'dead' && !m.neutral).length;
                const hasDrop = this.world.supplyDrop.active && this.world.supplyDrop.zoneId === z.id;
                return `
                  <div class="map-node-card ${isCur ? 'current' : ''}">
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <strong style="color:${isCur ? '#5ce1ff' : '#eef5ff'};">${z.name}${isCur ? ' (当前)' : ''}</strong>
                      <span class="threat-badge threat-${z.threatLevel}">${z.threatLevel === 0 ? '安全' : `L${z.threatLevel}`}</span>
                    </div>
                    <div style="font-size:11px;color:#9eb5ce;margin-top:4px;">${z.subtitle}</div>
                    <div style="font-size:11px;color:#7994b3;margin-top:4px;">
                      状态：${rt.visited ? `已探索 · 剩余敌对 ${alive}` : '未探索'} ${hasDrop ? '· <strong style="color:#4ee69d;">📦 有空投信标！</strong>' : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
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
                ? `<div style="margin-top:6px;font-size:12px;color:#5ce1ff;">已记录线索密码：<strong>${hints.join(' 、 ')}</strong></div>`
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
                ? `<div style="padding:10px;background:rgba(28,58,82,0.75);border:1px solid #5ce1ff;color:#5ce1ff;font-size:13px;">已自动记录密码至地图情报：<strong>${this.loreState.code}</strong></div>`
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
            <p style="font-size:13.5px;line-height:1.75;color:#e5f1ff;white-space:pre-line;margin:0;">${this.dialogueState.text}</p>
          </div>
        </div>
      </div>
    `;
    this.bindModalClose();
  }

  private renderDebugModal(): void {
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
              <button class="tac-btn" id="dbg-daynight"><span>切换昼夜</span><span>☀/🌙</span></button>
              <button class="tac-btn" id="dbg-supply"><span>发放补给</span><span>+物资</span></button>
              <button class="tac-btn" id="dbg-heal"><span>满血恢复</span><span>HP</span></button>
              <button class="tac-btn" id="dbg-zombie"><span>生成僵尸</span><span>+Z</span></button>
              <button class="tac-btn" id="dbg-hound"><span>生成野狗</span><span>+H</span></button>
              <button class="tac-btn" id="dbg-raider"><span>生成掠夺者</span><span>+R</span></button>
            </div>
            <div style="font-size:12px;color:#8ea4bf;margin-bottom:8px;">快速传送至任意区域（共 10 个差异生态）</div>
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
    this.modalRoot.querySelectorAll('.dbg-tp').forEach((btn) => {
      btn.addEventListener('click', () => {
        const zid = (btn as HTMLElement).dataset.zone!;
        const z = ZONE_DEFS[zid];
        this.world.enterZoneImmediate(zid, Math.min(360, z.width * 0.3), z.floorY);
        this.closeModal();
      });
    });
  }

  private renderPauseModal(): void {
    this.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-box narrow">
          <div class="modal-header">
            <div class="modal-title">游戏暂停</div>
            <button class="modal-close" id="btn-modal-close">继续 [Esc]</button>
          </div>
          <div class="modal-body" style="display:flex;flex-direction:column;gap:10px;">
            <button class="tac-btn primary" id="btn-pause-resume"><span>继续探索</span><span>→</span></button>
            <button class="tac-btn" id="btn-pause-save"><span>快速存档（槽位 #1）</span><span>SAVE</span></button>
            <button class="tac-btn" id="btn-pause-title"><span>返回标题界面</span><span>MENU</span></button>
          </div>
        </div>
      </div>
    `;
    this.bindModalClose();
    this.modalRoot.querySelector('#btn-pause-resume')?.addEventListener('click', () => this.closeModal());
    this.modalRoot.querySelector('#btn-pause-save')?.addEventListener('click', () => {
      this.world.saveToSlot(1);
      this.closeModal();
    });
    this.modalRoot.querySelector('#btn-pause-title')?.addEventListener('click', () => {
      this.closeModal();
      this.titleOpen = true;
      this.renderTitleScreen();
      this.notifyBlocking();
    });
  }

  private bindModalClose(): void {
    this.modalRoot.querySelector('#btn-modal-close')?.addEventListener('click', () => this.closeModal());
    this.modalRoot.querySelector('.modal-backdrop')?.addEventListener('click', (e) => {
      if (e.target === e.currentTarget) this.closeModal();
    });
  }
}
