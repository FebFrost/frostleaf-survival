import type { GameWorld } from '../core/world';
import { HEAT_OUTCOMES, RAIL_MAPS, type RailScene, type HeatRoute } from '../core/whiteLine';
import { keyLabel } from '../engine/settings';
import './whiteLine.css';

export function lineGuide(world: GameWorld) {
  const line = world.rail;
  const cue = line.guide;
  if (!cue) return '';
  const hold = line.hold;
  const badge = hold ? Math.ceil(hold.duration - hold.elapsed) + ' s'
    : line.route ? '回执已收' : '工号 ' + world.quests.white_roll.count + ' / 3';
  return `<section class="line-guide${hold && !line.inRange ? ' signal-lost' : ''}">
    <div><b>白线末班车</b><span>${badge}</span></div>
    <strong>${cue}</strong>
    ${hold ? '<progress value="' + hold.elapsed + '" max="' + hold.duration + '"></progress>' : ''}
  </section>`;
}

export function railMap(world: GameWorld) {
  const route = world.rail.route;
  return `<section class="rail-map">
    <header><b>白线末班车</b><span>${route ? HEAT_OUTCOMES[route].title : '从荒废公路西端的路灯左边进入'}</span></header>
    <div>${['desolate_highway', ...RAIL_MAPS].map(id => {
      const z = world.getZone(id);
      const state = world.currentZoneId === id ? 'here' : world.getRuntime(id).visited ? 'visited' : '';
      return `<span class="${state}"><i></i>${z.name}${world.currentZoneId === id ? ' · 当前' : ''}</span>`;
    }).join('')}</div>
    ${!route && world.rail.next ? '<p>下一步　' + world.getZone(world.rail.next.zone).name + ' · ' + world.rail.next.cue + '</p>' : ''}
  </section>`;
}

export function renderRail(root: HTMLElement, w: GameWorld, scene: RailScene, close: () => void, knock: () => void) {
  const line = w.rail;
  const route = line.route;
  const special = w.quests.main_blackbox.status === 'claimed' ? '原来黑匣子里那段静音，是留给人答到的。' : '';
  const result = route && HEAT_OUTCOMES[route];
  const scripts = {
    tickets: ['没有车头的末班车', '别等车了。我拆的。发动机拆下来换了管子，接的是医院的回水。摸摸看，管子还温着。', '东边木台上的工单得翻面看。有些人没有票。'],
    sheet: ['工单背面', '正面是病人的座号，背面是沿线的工班。车厢当了暖房，他们可还在风里。', '去右端的泵房。先排气，再接回水，最后送热。三只红手轮，别弄错了。'],
    heat: ['管子响了两声', '头一下是水锤，我听了十几年。后面那两下，是有人拿扳手在敲。', '从右侧门去风标信号所，找迟音。她守着医院那条频段。'],
    ready: ['留给人答到的空白', '念到最后一个名字，先别松键。听，第二下总会慢半拍。' + special,
      '在光圈内守住电台 ' + line.duration + ' 秒。离开光圈暂停计时，离开地图或读档须重新发报。已核对 ' + w.quests.white_roll.count + ' 枚工号牌。'],
    choice: ['他们都答到了', '车厢和站台都敲了两下。泵里最后一趟热水只够送往一边。你说，先送到哪儿？', '确认后无法改线。报酬在前哨一层任务板领取。'],
    ending: ['收到回执', result?.echo ?? '', (result?.title ?? '') + '。前哨一层任务板已登记补给。现在可以搭检修车回去。'],
  };
  const [title, speech, hint] = scripts[scene];
  const fitter = scene === 'tickets' || scene === 'sheet' || scene === 'heat';
  const choices = (['carriage', 'shelters'] as const).map((id, index) => {
    const option = HEAT_OUTCOMES[id];
    return `<button data-route="${id}"><b>${index ? 'B' : 'A'}　${option.title}</b><span>${option.cost}</span><em>${option.supply}</em></button>`;
  }).join('');
  const action = { tickets: '收下半张车票', sheet: '记下顺序', heat: '前往信号所', ready: '开始发报', choice: '确认送热', ending: '搭车返回前哨' }[scene];
  root.innerHTML = `<div class="modal-backdrop">
    <section class="modal-box line-panel" role="dialog" aria-labelledby="line-heading">
      <div class="modal-header"><span>白线末班车　 /　${w.getZone().name}</span>
        <button class="modal-close" id="btn-modal-close">关闭 [Esc]</button></div>
      <div class="modal-body">
        <div class="line-dialogue">
          <figure><img alt="" src="./assets/ui/${fitter ? 'cenmao' : 'chiyin'}.webp"><figcaption>${fitter ? '岑铆　轨道工' : '迟音　报务员'}</figcaption></figure>
          <div><div class="line-band">WHITE LINE　 /　CH 07</div>
          <h2 id="line-heading">${title}</h2><p>「${speech}」</p><aside>${hint}</aside></div>
        </div>
        ${scene === 'choice' ? '<div class="line-choices">' + choices + '</div>' : ''}
        <footer><span>${scene === 'choice' ? '请先选择一条线路' : scene === 'ending' ? '关闭可留在信号所' : '沿线设施按 [' + keyLabel('KeyE') + '] 交互'}</span>
          <button class="tac-btn primary" id="line-continue" ${scene === 'choice' ? 'disabled' : ''}>${action}　→</button>
        </footer>
      </div>
    </section>
  </div>`;
  if (scene === 'heat') {
    const caption = root.querySelector<HTMLElement>('.line-band')!;
    caption.setAttribute('aria-live', 'polite');
    caption.textContent = '〔管道敲击声〕咚。';
    knock();
    setTimeout(() => {
      if (!caption.isConnected) return;
      caption.textContent = '〔管道敲击声〕咚。　咚！';
      knock();
    }, 550);
  }
  let choice: HeatRoute | null = null;
  const next = root.querySelector<HTMLButtonElement>('#line-continue')!;
  const buttons = root.querySelectorAll<HTMLButtonElement>('[data-route]');
  buttons.forEach(button => button.onclick = () => {
    choice = button.dataset.route as HeatRoute;
    buttons.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    next.disabled = false;
    root.querySelector('footer span')!.textContent = HEAT_OUTCOMES[choice].title;
  });
  next.onclick = () => {
    if (scene === 'ready') line.radio('start');
    if (scene === 'choice' && choice) line.radio(choice);
    if (scene === 'ending') line.radio('return');
    close();
  };
}
