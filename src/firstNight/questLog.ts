import { renderQuestLog, type QuestEntry, type QuestTab, type QuestStep } from '../ui/questLog';
import type { QuestGlyph } from '../ui/questGlyphs';
import { tutorialFinished, tutorialProgress } from './tutorialProgress';
import type { FirstNightWorld } from './world';

interface RecordData {
  flags:Record<string,boolean>; stage:FirstNightWorld['night']['stage']; finished:boolean;
  detail:string; zone:string; objective:string; home:string|null;
}

const readKey = (id:string) => 'journal_read_' + id;
const supply = (icon:QuestGlyph,title:string,done:boolean):QuestStep => ({icon,title,done:!!done});
const action = (icon:QuestGlyph,title:string,done:boolean,detail:string):QuestStep => ({icon,title,done:!!done,detail});
const cabin = './assets/firstNight/cabin_room_v2.png';

function mainEntry(data:RecordData, done:number|undefined, image:string):QuestEntry {
  const {flags:f, finished, home, objective, zone, detail} = data;
  const supplies = [supply('food','口粮',f.got_food), supply('medicine','急救包',f.got_medicine), supply('coat','防寒衣',f.got_coat)];
  const gap = f.fn_gap ?? !!(f.fn_meds || f.fn_pistol || f.fn_warmed || home);
  const groups: [string, QuestStep[]][] = [
    ['地下候车室', [
      action('boards','打破木障',f.fn_boards,'贴近木板，朝木板出拳。'),
      action('jump','跳过断桥',gap,'向右助跑，在缺口前起跳。'),
      action('medicine','拿急救包',f.fn_meds,'靠近断桥另一侧的药包。'),
      action('food','领值班口粮',f.fn_food,'靠近靶场门前的口粮。'),
    ]],
    ['警备靶场', [
      action('pistol','取手枪与子弹',f.fn_pistol,'靠近靶场入口旁的手枪。'),
      action('near','击中近靶',f.fn_near,'在蓝线前用手枪射击近靶红心。'),
      action('far','击中远靶',f.fn_far,'站在黄线，等准星收紧后射击右上方的远靶。'),
    ]],
    ['风闸控制室', [
      action('ordnance','拿步枪弹和手雷',f.fn_ordnance,'靠近控制室左侧补给。'),
      action('switch','启动风闸',f.fn_power,'拉下后墙的风闸开关。'),
    ]],
    ['背风道口', [action('coat','穿防寒衣',f.fn_coat,'靠近小屋前的防寒衣。')]],
    ['守夜屋', [action('fire','靠近炉火回暖',f.fn_warmed,'向左走到火边，再从中央木门出发。')]],
    ['雪原', [
      action('home','设立第一个家',!!home,'进入雪原空屋，在闪光的终端设家。'),
      action('bed','睡到次日清晨',finished,'回到'+(home ?? '家中')+'，在床边休息至次日 06:00。'),
    ]],
  ];
  const steps:QuestStep[] = groups.flatMap(([group,items])=>items.map(s=>({...s,group,done:finished || s.done})));
  const current = steps.find(s=>!s.done);
  if (current && detail) current.guide = detail;
  return {
    id:'first_night', tab:'main', title:'第一夜', unread:!f[readKey('first_night')],
    location:zone, image, hint:current ? current.title : '已完成 · 自由探索',
    description:finished ? '天亮了。沿雪原继续探索，或回家补给。' : objective,
    supplies, steps, progress:finished ? '已完成' : (done ?? steps.filter(s=>s.done).length)+' / '+steps.length,
  };
}

// A stage-only preview has no individual training flags. Never fill in live saves.
export function questRecords(data:RecordData) {
  const flags = {...data.flags};
  if (data.stage!=='collect' && !Object.keys(flags).some(id=>id.startsWith('fn_'))) {
    for (const id of ['fn_boards','fn_gap','fn_meds','fn_food','fn_pistol','fn_near','fn_far',
      'fn_ordnance','fn_power','fn_coat','fn_warmed']) flags[id] = true;
  }
  return renderQuestLog({tab:'main',entries:[mainEntry({...data,flags},undefined,cabin)]});
}

function sideEntries(w:FirstNightWorld):QuestEntry[] {
  if (w.getZone().tutorial) return [];
  const f = w.night.flags;
  const result:QuestEntry[] = [];
  const yard = w.zones.fn_timber;
  const piles = yard?.objects.filter(o=>o.kind==='chop_pile') ?? [];
  if (piles.length) {
    const axe = w.night.weapons.includes('axe');
    const chopped = piles.some(o=>f[o.id]);
    const collected = piles.some(o=>f[o.id+'_wood']);
    result.push({
      id:'timber',tab:'side',title:'劈柴备冬',unread:!f[readKey('timber')],
      location:yard.name,image:yard.background,
      hint:collected?'已完成':!axe?'伐木场 · 取手斧':!chopped?'劈开一处木堆':'靠近散落的木材',
      description:'木柴能点燃空屋里的壁炉。',
      steps:[action('axe','取得手斧',axe,'沿伐木场的木台向上跳。'),
        action('chop','劈开一处木堆',chopped,'装备手斧，贴近可劈木堆挥砍。'),
        action('wood','收好劈出的木材',collected,'靠近木堆留下的木柴。')],
    });
  }
  const works = w.zones.fn_works;
  if (works && w.zones.fn_works_control) {
    result.push({
      id:'works',tab:'side',title:'货台东捷径',unread:!f[readKey('works')],
      location:'末班货台 · 机修车间',image:works.background,
      hint:f.fn_works_passed?'已完成':f.fn_works_gate?'穿过卷闸':f.fn_works_power?'等待卷闸开启':'去配电间送电',
      description:'货台西门通往车间，沿后墙进配电间。',
      steps:[action('power','拉下 A-01 电闸',f.fn_works_power,'电闸在配电间右侧后墙。'),
        action('gate','等卷闸升起',f.fn_works_gate,'返回车间，等待指示灯变化。'),
        action('pass','穿过卷闸',f.fn_works_passed,'走到卷闸东侧，打通回货台的捷径。')],
    });
  }
  return result;
}

export function hasUnreadNightQuests(w:FirstNightWorld) {
  return !w.night.flags[readKey('first_night')] || sideEntries(w).some(q=>q.unread);
}

export function createNightQuestPage(w:FirstNightWorld) {
  let tab:QuestTab = 'main';
  let side:string|undefined;
  let focusStep:string|undefined;
  function quests() {
    const n = w.night;
    const main = mainEntry({
      flags:n.flags,stage:n.stage,finished:tutorialFinished(n),
      detail:w.hint.replace(/ \(\d+\/\d+\)$/,''), zone:w.getZone().name,objective:w.objective,
      home:n.home && w.zones[n.home.zoneId].name,
    },tutorialProgress(w).done,w.getZone().background);
    const html = renderQuestLog({tab,selected:tab==='side'?side:main.id,entries:[main,...sideEntries(w)],focusStep});
    focusStep = undefined;
    return html;
  }
  function onClick(button:HTMLButtonElement) {
    const {questTab,questId,questStep} = button.dataset;
    // The bag redraws after every click. Restore focus without selecting or reading a quest.
    if (questStep) { focusStep = questStep; return; }
    if (questTab==='main' || questTab==='side') {
      tab = questTab;
      return;
    }
    if (!questId || (tab==='main' ? questId!=='first_night' : !sideEntries(w).some(q=>q.id===questId))) return;
    if (tab==='side') side = questId;
    w.night.flags[readKey(questId)] = true;
  }
  return {quests,onClick};
}
