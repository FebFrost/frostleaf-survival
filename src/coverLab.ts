import { GameWorld } from './core/world';
import { MemoryStorage } from './core/save';
import { VIEWPORT } from './data/config';
import { coverForZone, type CoverBox } from './data/cover';
import { ZONE_LIST } from './data/zones';
import { HD2DRenderer } from './engine/renderer';

const el = (id: string) => document.getElementById(id)!;
const field = (id: string) => el(id) as HTMLInputElement;
const zones = el('zone') as HTMLSelectElement;
const targets = el('target') as HTMLSelectElement;
const overlay = el('overlay') as HTMLCanvasElement;
const plan = el('plan') as HTMLCanvasElement;
const world = new GameWorld(new MemoryStorage());
const renderer = new HD2DRenderer();
const { WIDTH, HEIGHT } = VIEWPORT;
let boxes: readonly CoverBox[] = [];
let current: CoverBox | undefined;

function clamp(v: number, limit: number, min = 0) {
  return Math.max(min, Math.min(v, limit));
}

function focus() {
  const zone = world.getZone();
  const x = current ? (current.xMin + current.xMax) / 2 : zone.width / 2;
  const y = current ? (current.zMin + current.zMax - current.bottom - current.top) / 2 : zone.floorY;
  field('pan').max = String(Math.ceil(zone.width - world.viewWidth));
  field('tilt').min = String(world.cameraTop);
  field('tilt').max = String(Math.ceil(HEIGHT - world.viewHeight));
  field('pan').value = String(x - world.viewWidth / 2);
  field('tilt').value = String(y - world.viewHeight * 0.64);
  pan();
}

function pan() {
  world.cameraX = clamp(field('pan').valueAsNumber, world.getZone().width - world.viewWidth);
  world.cameraY = clamp(field('tilt').valueAsNumber, HEIGHT - world.viewHeight, world.cameraTop);
}

function status() {
  const b = current;
  const hp = b && world.getCoverHp(b.id);
  el('hp').textContent = !b ? '' : hp == null ? '不可破坏' : hp === 0 ? '已击毁' : hp + ' / ' + b.maxHp;
  field('hit').disabled = field('break').disabled = !hp;
  const range = (a: number, end: number) => [a, end].map(n => +n.toFixed(1)).join(' – ');
  el('status').textContent = b
    ? [b.id, 'X ' + range(b.xMin, b.xMax), 'Z ' + range(b.zMin, b.zMax),
      '高度 ' + range(b.bottom, b.top), b.solid ? '挡路与弹道' : '仅挡弹道'].join('　/　')
    : '本区暂无掩体';
}

function enter() {
  const zone = world.getZone(zones.value);
  world.enterZoneImmediate(zone.id, 320, zone.floorY);
  boxes = coverForZone(zone);
  targets.replaceChildren(...boxes.map(b => new Option((b.maxHp ? '◆ ' : '') + b.id, b.id)));
  current = boxes.find(b => b.maxHp && world.getCoverHp(b.id)) ?? boxes[0];
  targets.value = current?.id ?? '';
  focus();
  status();
}

function hit(amount: number) {
  if (!current || !world.getCoverHp(current.id)) return;
  const b = current;
  world.damageCover(b, amount, (b.xMin + b.xMax) / 2, (b.zMin + b.zMax - b.top - b.bottom) / 2);
  status();
}

function draw(surface: HTMLCanvasElement) {
  const ctx = surface.getContext('2d')!;
  const zone = world.getZone();
  const bird = surface === plan;
  ctx.resetTransform();
  ctx.clearRect(0, 0, surface.width, surface.height);
  if (!bird && !field('debug').checked) return;
  const sx = bird ? surface.width / zone.width : world.cameraZoom;
  const sy = bird ? surface.height / (zone.zMax - zone.zMin) : world.cameraZoom;
  ctx.scale(sx, sy);
  ctx.translate(bird ? 0 : -world.cameraX, bird ? -zone.zMin : -world.cameraY);
  if (bird) {
    ctx.strokeStyle = '#ffffff99';
    ctx.lineWidth = 2 / sx;
    ctx.strokeRect(world.cameraX, zone.zMin + 2, world.viewWidth, zone.zMax - zone.zMin - 4);
  }
  function box(b: CoverBox) {
    const selected = current === b;
    const color = b.solid ? '#ffb667' : '#66dfe8';
    const y = bird ? b.zMin : b.zMin - b.top;
    const h = bird ? b.zMax - b.zMin : b.zMax - b.bottom - y;
    ctx.strokeStyle = selected ? '#ffffff' : color;
    ctx.fillStyle = color + (selected ? '55' : '20');
    ctx.lineWidth = (selected ? 2.5 : 1.25) / sx;
    ctx.fillRect(b.xMin, y, b.xMax - b.xMin, h);
    ctx.strokeRect(b.xMin, y, b.xMax - b.xMin, h);
    if (!bird) {
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(b.xMin, b.zMin - b.bottom, b.xMax - b.xMin, b.zMax - b.zMin);
      ctx.setLineDash([]);
    }
  }
  for (const b of boxes) if (current !== b && world.getCoverHp(b.id) !== 0) box(b);
  if (current && world.getCoverHp(current.id) !== 0) box(current);
}

function pick(surface: HTMLCanvasElement, event: MouseEvent) {
  const bird = surface === plan;
  if (!bird && !field('debug').checked) return;
  const bounds = surface.getBoundingClientRect();
  const zone = world.getZone();
  const u = (event.clientX - bounds.left) / bounds.width;
  const v = (event.clientY - bounds.top) / bounds.height;
  const x = bird ? u * zone.width : world.cameraX + u * world.viewWidth;
  const y = bird ? zone.zMin + v * (zone.zMax - zone.zMin) : world.cameraY + v * world.viewHeight;
  const hits = boxes.filter(b => x >= b.xMin && x <= b.xMax && world.getCoverHp(b.id) !== 0 &&
    y >= b.zMin - (bird ? 0 : b.top) && y <= b.zMax - (bird ? 0 : b.bottom));
  if (!hits.length) return;
  current = hits[((current ? hits.indexOf(current) : -1) + 1) % hits.length];
  targets.value = current.id;
  if (bird) focus();
  status();
}

function zoom() {
  world.setCameraZoom(field('zoom').valueAsNumber);
  el('zoomValue').textContent = world.cameraZoom.toFixed(2) + '×';
  focus();
}

async function init() {
  await renderer.init(el('stage'));
  for (const z of ZONE_LIST) zones.add(new Option(z.name, z.id));
  const fromUrl = new URLSearchParams(location.search).get('zone');
  if (fromUrl && ZONE_LIST.some(z => z.id === fromUrl)) zones.value = fromUrl;
  zones.onchange = enter;
  targets.onchange = () => { current = boxes[targets.selectedIndex]; focus(); status(); };
  field('hit').onclick = () => hit(25);
  field('break').onclick = () => hit(current?.maxHp ?? 0);
  field('reset').onclick = () => { world.getRuntime().coverHp = {}; status(); };
  field('pan').oninput = field('tilt').oninput = pan;
  field('zoom').oninput = zoom;
  field('locate').onclick = focus;
  field('bird').onchange = () => { plan.hidden = !field('bird').checked; };
  for (const surface of [overlay, plan]) surface.onclick = e => pick(surface, e);
  enter();
  zoom();
  renderer.app.ticker.add(ticker => {
    renderer.consumeEvents(world.drainEvents());
    renderer.render(world, Math.min(ticker.deltaMS / 1000, 0.05));
    draw(overlay);
    if (!plan.hidden) draw(plan);
  });
}

init().catch(e => { el('status').textContent = '加载失败 · ' + e; console.error(e); });
