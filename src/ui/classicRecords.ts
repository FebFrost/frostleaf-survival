import { CONFIG } from '../data/config';
import { QUEST_DEFS } from '../data/quests';
import { ZONE_DEFS } from '../data/zones';
import { railLock } from '../core/whiteLine';
import type { GameWorld } from '../core/world';
import { renderQuestLog, type QuestEntry, type QuestTab } from './questLog';
import { renderSaveGrid, type SaveCard } from './saveGrid';

const scenes: Record<string, string> = {
  main_blackbox: 'underground_bunker', side_clear_infected: 'frost_forest',
  side_hunt_hounds: 'desolate_highway', side_scrap_supply: 'base_1f', white_roll: 'white_yard',
};
const railSteps: Record<string, string[]> = {
  white_manifest: ['查看站口打票机', '翻看装卸工单背页'],
  white_heat: ['排尽空气', '接通冷水', '向车厢送热'],
  white_signal: ['守住广播，等候回执', '决定余热去向'],
};

export function classicQuests(world: GameWorld): QuestEntry[] {
  return QUEST_DEFS.map(q => {
    const { status, count } = world.quests[q.id];
    const available = status === 'available', claimed = status === 'claimed';
    const deliver = q.objectiveType === 'deliver';
    const live = deliver ? world.inventory.getCount(q.targetId) : count;
    const n = claimed ? q.targetCount : Math.min(live, q.targetCount);
    const progress = n + ' / ' + q.targetCount;
    const accept = railLock(q.id) || (q.objectiveType === 'rail' ? '进入白线编组场' : '前往 1F 任务板接取');
    const turnIn = deliver ? '回 1F 任务板交付' : '回 1F 任务板领奖';
    const steps = [{ title: accept, done: !available }];
    const objectives = railSteps[q.id];
    if (objectives) {
      objectives.forEach((title, i) => steps.push({ title, done: i < n }));
    } else {
      const goal = q.id === 'main_blackbox' ? '取回 B1 金库的黑匣子'
        : q.id === 'white_roll' ? '查阅沿线工号牌' : deliver ? '收集废金属'
        : q.targetId === 'hound' ? '击退野狗' : '清理感染者';
      steps.push({ title: goal + ' · ' + progress, done: n >= q.targetCount });
    }
    steps.push({ title: turnIn + ' · ' + q.rewards.xp + ' XP', done: claimed });
    return {
      id: q.id, title: q.title.replace(/^【主线】/, ''), tab: q.isMain ? 'main' : 'side',
      hint: claimed ? '已完成' : steps.find(s => !s.done)!.title,
      meter: { done: available ? 0 : n, total: q.targetCount },
      progress: claimed ? '已完成' : available ? '待接取' : progress,
      image: ZONE_DEFS[scenes[q.id] ?? q.targetId]?.background, steps,
      location: q.location, description: q.description, unread: world.unreadQuestIds.has(q.id),
    };
  });
}

const auto = CONFIG.MAX_SAVE_SLOTS;
const perPage = 9;
const pages = Math.ceil((auto - 1) / perPage);

export class ClassicRecords {
  private tab: QuestTab = 'main';
  private selected?: string;
  private page = 0;
  private focus = 1;
  private pending?: number;
  private message = '';
  private failed = false;

  quests(world: GameWorld) {
    return renderQuestLog({ entries: classicQuests(world), selected: this.selected, tab: this.tab });
  }

  saves(world: GameWorld) {
    const slots = world.saveManager.listSlots();
    const cards = Array.from({ length: perPage + 1 }, (_, i): SaveCard => {
      const slot = i === 0 ? auto : this.page * perPage + i;
      if (i && slot >= auto) return { slot: 'unused', title: '—', zoneName: '未分配', message: '不可存档', actions: '' };
      const s = slots[slot - 1], asking = this.pending === slot;
      const title = slot === auto ? '自动存档 #18' : '手动存档 #' + slot;
      const button = (action: string, label: string, primary = false) =>
        `<button class="mini-btn" data-record="${action}" data-slot="${slot}" aria-label="${title} · ${label}"
          ${primary && this.focus === slot ? 'data-save-focus' : ''} ${action === 'cancel' ? 'data-cancel-night' : ''}>${label}</button>`;
      const actions = asking ? button('cancel', '取消', true) + button('confirm', '确认覆盖')
        : (slot === auto ? '' : button('save', '保存', true)) + (s.empty ? '' : button('load', '读取', slot === auto));
      return {
        slot, title, actions, auto: slot === auto, zoneName: s.zoneName, cover: s.cover, savedAt: s.savedAt,
        message: asking ? '覆盖原存档？' : this.focus === slot && this.message ? this.message
          : s.empty ? '' : 'Lv.' + s.level + ' · 第 ' + s.dayCount + ' 天',
        warning: asking || (this.focus === slot && this.failed),
      };
    });
    return renderSaveGrid({ cards, page: this.page, pages });
  }

  confirmQuickSave() {
    this.page = 0;
    this.focus = this.pending = 1;
  }

  // The parent closes the bag only after a successful load.
  click(world: GameWorld, data: DOMStringMap): boolean {
    if (data.questTab === 'main' || data.questTab === 'side') {
      this.tab = data.questTab;
      this.selected = undefined;
    } else if (data.questId) {
      const q = QUEST_DEFS.find(q => q.id === data.questId);
      if (q && q.isMain === (this.tab === 'main')) {
        this.selected = q.id;
        world.unreadQuestIds.delete(q.id);
      }
    } else if (data.savePage === 'prev' || data.savePage === 'next') {
      this.page = Math.max(0, Math.min(pages - 1, this.page + (data.savePage === 'prev' ? -1 : 1)));
      this.focus = 1 + this.page * perPage;
      this.pending = undefined;
      this.message = '';
      this.failed = false;
    } else if (data.record) {
      const slot = Number(data.slot);
      if (!Number.isInteger(slot) || slot < 1 || slot > auto ||
          (slot !== auto && Math.floor((slot - 1) / perPage) !== this.page)) return false;
      const confirmed = this.pending === slot && data.record === 'confirm';
      this.pending = undefined;
      this.message = '';
      this.failed = false;
      this.focus = slot;
      if (data.record === 'load') {
        if (world.loadFromSlot(slot)) return true;
        this.failed = true;
        this.message = '读取失败';
      } else if (slot !== auto && (data.record === 'save' || confirmed)) {
        if (!confirmed && world.saveManager.occupied(slot)) this.pending = slot;
        else {
          this.failed = !world.saveToSlot(slot);
          this.message = this.failed ? '保存失败' : '已保存';
        }
      }
    }
    return false;
  }
}
