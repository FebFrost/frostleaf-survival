import { QUEST_DEFS } from '../data/quests';
import { WHITE_LINE_ZONES } from '../data/whiteLineZones';
import { CONFIG } from '../data/config';
import { createMonster } from './monster';
import type { GameWorld } from './world';
import type { QuestDef, SaveSlotPayload } from './types';

export type HeatRoute = NonNullable<SaveSlotPayload['heatRoute']>;
export type RailScene = 'tickets' | 'sheet' | 'heat' | 'ready' | 'choice' | 'ending';
export const VALVES = ['wl_vent', 'wl_return', 'wl_supply'];
export const RAIL_MAPS = Object.keys(WHITE_LINE_ZONES);
export const RADIO = WHITE_LINE_ZONES.wind_signal.stations[0];
export const SIGNAL_RANGE = { x: 225, z: 106 };
export const HEAT_OUTCOMES = {
  carriage: {
    title: '集中送热到车厢', supply: '急救包 ×3',
    cost: '保住重症车厢的温度。候车亭停暖，工班要摸黑步行。',
    echo: '车窗化开一小块了。能看见外头的脚印。我们给走来的人留着灯。',
    items: [{ id: 'medicine', count: 3 }],
  },
  shelters: {
    title: '分流到沿线候车亭', supply: '废金属材料 ×12',
    cost: '让工班在原地等接应。车厢提前停暖，前哨要连夜转移病人。',
    echo: '三座站台都有人答到。车厢那边，担架已经到了。再给我们送几床毯子。',
    items: [{ id: 'material', count: 12 }],
  },
} as const;

const steps = [
  { id: 'wl_tickets', zone: 'white_yard', cue: '查看站口打票机' },
  { id: 'wl_sheet', zone: 'white_yard', cue: '跳上东侧木台，查看工单背页' },
  { id: 'wl_vent', zone: 'thaw_pump', cue: '先放掉管道里的空气' },
  { id: 'wl_return', zone: 'thaw_pump', cue: '再接通冷水回路' },
  { id: 'wl_supply', zone: 'thaw_pump', cue: '最后把热水送往车厢' },
  { id: 'wl_radio', zone: 'wind_signal', cue: '与迟音通话，准备守台' },
  { id: 'wl_radio', zone: 'wind_signal', cue: '接听回执，决定余热去向' },
];

export function railLock(id: string) {
  if (id === 'white_heat') return '查完编组场工单后接取';
  if (id === 'white_signal') return '恢复泵房供热后接取';
  return '';
}

// Stable progress lives in the standard quest log. A live radio attempt is transient:
// reloading, dying or leaving the map resets the wave and timer together.
export class WhiteLine {
  route?: HeatRoute;
  hold: { elapsed: number; duration: number } | null = null;
  constructor(private world: GameWorld) {}

  get step() {
    const q = this.world.quests;
    return q.white_manifest.count + q.white_heat.count + q.white_signal.count;
  }

  get next() { return steps[this.step]; }

  get duration() { return 22 - this.world.quests.white_roll.count * 2; }

  get inRange() {
    const p = this.world.player;
    return p.alt < 120 && Math.hypot((p.x - RADIO.x) / SIGNAL_RANGE.x, (p.z - RADIO.z) / SIGNAL_RANGE.z) <= 1;
  }

  get guide() {
    const w = this.world;
    const zone = w.currentZoneId;
    if (zone === 'desolate_highway' && w.player.x < 640 && !this.route) return '白线入口 · 西侧路灯左边，靠近后墙';
    if (!RAIL_MAPS.includes(zone)) return '';
    if (this.hold) return this.inRange ? '守住广播 · 等待第二声回执' : '信号中断 · 回到电台光圈内';
    if (!this.next) return zone === 'wind_signal' ? '回执已收 · 用电台呼叫返程车' : '回前哨一层任务板领取报酬';
    if (this.next.zone !== zone) {
      const right = RAIL_MAPS.indexOf(zone) < RAIL_MAPS.indexOf(this.next.zone);
      const dest = w.getZone(RAIL_MAPS[RAIL_MAPS.indexOf(zone) + (right ? 1 : -1)]);
      return (right ? '往右' : '往左') + ' · 前往' + dest.name;
    }
    const station = w.getZone().stations.find(s => s.id === this.next.id)!;
    const dx = station.x - w.player.x;
    const dz = (station.z ?? w.getZone().floorY) - w.player.z;
    const dir = Math.abs(dx) > 55 ? (dx > 0 ? '→' : '←')
      : Math.abs(dz) > 42 ? (dz > 0 ? '↓' : '↑') : (station.alt ?? 0) > w.player.alt + 64 ? '跳' : '◆';
    return dir + '  ' + this.next.cue;
  }

  rewards(q: QuestDef) {
    return q.id === 'white_signal' && this.route ? [...HEAT_OUTCOMES[this.route].items] : q.rewards.items;
  }

  enter(zone: string) {
    this.stopHold();
    if (!RAIL_MAPS.includes(zone)) return;
    this.activate('white_roll', false);
    this.activate('white_manifest', true);
  }

  private activate(id: string, notify: boolean) {
    const progress = this.world.quests[id];
    if (progress.status !== 'available') return;
    progress.status = 'active';
    if (notify) this.world.emit('quest_received', { questId: id });
  }

  private advance(id: string) {
    const progress = this.world.quests[id];
    if (progress.status !== 'active') return;
    const q = QUEST_DEFS.find(q => q.id === id)!;
    progress.count++;
    if (progress.count >= q.targetCount) {
      progress.status = 'done';
      if (id === 'white_manifest') this.activate('white_heat', true);
      if (id === 'white_heat') this.activate('white_signal', true);
    }
    this.world.emit('sfx', { name: 'pickup' });
  }

  recordTag() {
    this.advance('white_roll');
    const count = this.world.quests.white_roll.count;
    this.world.emit('toast', { text: count === 3 ? '工号牌 3/3 · 三个人都记下了' : '已补录工号 ' + count + '/3' });
  }

  private panel(scene: RailScene) { this.world.emit('rail_panel', { scene }); }

  interact(id: string) {
    const w = this.world;
    if (id === 'wl_tickets') {
      if (this.step === 0) this.advance('white_manifest');
      this.panel('tickets');
    } else if (id === 'wl_sheet' && this.step >= 1) {
      if (this.step === 1) this.advance('white_manifest');
      this.panel('sheet');
    } else if (VALVES.includes(id) && this.step >= 2) {
      const opened = w.quests.white_heat.count;
      if (opened === 3) this.panel('heat');
      else if (id === VALVES[opened]) {
        this.advance('white_heat');
        w.emit('sfx', { name: 'crowbar_pry', volume: 0.6 });
        if (opened === 2) this.panel('heat');
        else w.emit('toast', { text: opened === 0 ? '排气完成 · 水压下降，接回冷水' : '回路充满 · 送热阀可以开了' });
      } else if (VALVES.indexOf(id) < opened) {
        w.emit('toast', { text: '这只手轮已经锁定。' + this.next.cue });
      } else {
        w.emit('sfx', { name: 'error' });
        w.emit('toast', { text: '压力锁未释放 · ' + this.next.cue });
      }
    } else if (id === 'wl_radio' && this.step >= 5) {
      if (this.hold) w.emit('toast', { text: '正在发报，留在光圈内即可' });
      else this.panel(this.route ? 'ending' : this.step === 6 ? 'choice' : 'ready');
    } else {
      w.emit('toast', { text: '线路尚未接通 · ' + this.guide });
      return false;
    }
    return true;
  }

  // Recheck the station when acting on a modal. A stale button must never award a second choice.
  radio(action: 'start' | 'return' | HeatRoute) {
    const w = this.world;
    if (w.player.dead || this.hold || w.transitionState !== 'none' || w.getActiveInteractPrompt()?.id !== RADIO.id) return false;
    if (action === 'start' && this.step === 5) {
      this.hold = { elapsed: 0, duration: this.duration };
      w.emit('sfx', { name: 'ui_click' });
      return true;
    }
    if ((action === 'carriage' || action === 'shelters') && this.step === 6 && !this.route) {
      this.route = action;
      this.advance('white_signal');
      this.panel('ending');
      return true;
    }
    if (action === 'return' && this.route) {
      w.beginTransition('base_exterior', 820, 540);
      return true;
    }
    return false;
  }

  private stopHold() {
    if (!this.hold) return;
    this.hold = null;
    const rt = this.world.getRuntime('wind_signal');
    rt.monsters = rt.monsters.filter(m => !m.signalWave);
  }

  update(dt: number) {
    const w = this.world;
    if (!this.hold) return;
    if (w.player.dead || w.currentZoneId !== 'wind_signal') { this.stopHold(); return; }
    if (!this.inRange || w.transitionState !== 'none') return;
    const hold = this.hold;
    const prev = hold.elapsed;
    hold.elapsed += dt;
    const rt = w.getRuntime();
    for (const [at, kind, offset, z] of [
      [0.7, 'clacker', -341, 600], [7, 'wisp', 345, 524], [14, 'hound', -368, 538],
    ] as const) {
      if (prev >= at || hold.elapsed < at || rt.monsters.filter(m => !m.neutral && m.state !== 'dead').length >= CONFIG.MAX_ZONE_MONSTERS) continue;
      const enemy = createMonster(kind, RADIO.x + offset, z, 2);
      enemy.signalWave = true;
      rt.monsters.push(enemy);
      w.emit('toast', { text: offset < 0 ? '铁轨有动静 · 左侧来袭' : '右侧有冷光 · 留意弹道' });
    }
    if (prev < hold.duration - 0.55 && hold.elapsed >= hold.duration - 0.55) {
      w.emit('sfx', { name: 'breach_bang', volume: 0.42 });
      w.emit('toast', { text: '〔电台里传来敲击声〕咚。' });
    }
    if (hold.elapsed + 1e-7 >= hold.duration) {
      w.emit('sfx', { name: 'breach_bang', volume: 0.55 });
      this.advance('white_signal');
      this.stopHold();
      w.emit('toast', { text: '咚！第二声回执 · 回到发报台分配余热' });
    }
  }
}
