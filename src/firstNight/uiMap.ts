import type { NightZone } from './contracts';
import { SNOW_ID } from './contracts';
import type { FirstNightWorld } from './world';
import { gateBadge, worksRoute } from './worksGuide';
import { inlineMark } from './mapMarks';
import './uiMap.css';

// Follow the shortest way outside when a room has no explicit site.
function roomSite(zones: Record<string, NightZone>, start: NightZone) {
  const site = start.siteId ? zones[start.siteId] : undefined;
  if (site?.cell) return site;
  const queue = [start];
  const seen = new Set([start.id]);
  for (const zone of queue) {
    if (zone.cell || zone.tutorial) return zone;
    for (const exit of zone.exits) {
      const next = zones[exit.targetZone];
      if (!next || next.tutorial || seen.has(next.id)) continue;
      seen.add(next.id);
      queue.push(next);
    }
  }
  return start;
}

export function nightAtlas(w: FirstNightWorld) {
  const current = w.getZone();
  const all = Object.values(w.zones);
  const tutorial = !!current.tutorial;
  const sites = new Map(all.map(z => [z, roomSite(w.zones, z)]));
  const outdoor = (z: NightZone) => sites.get(z)!;
  const here = outdoor(current);
  const home = w.night.home && w.zones[w.night.home.zoneId];
  const origin = w.zones[SNOW_ID];
  const nodes = tutorial
    ? [...all.filter(z => z.tutorial).sort((a,b) => a.mapPos.x - b.mapPos.x), origin]
    : all.filter(z => z.cell);
  const points = nodes.map((z,i) => tutorial ? { x:i, y:0 } : z.cell!);
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const left = Math.min(...xs), top = Math.min(...ys);
  const cols = Math.max(...xs) - left + 1, rows = Math.max(...ys) - top + 1;
  const cells = new Map(nodes.map((z,i) => [z.id, {
    x:points[i].x - left, y:points[i].y - top,
    rooms:all.filter(t => !t.tutorial && !t.cell && outdoor(t) === z),
  }]));
  return { current, nodes, cells, cols, rows, tutorial, here, home, base:home && outdoor(home) };
}

export function nightMapBody(w: FirstNightWorld): string {
  const {current, nodes, cells, cols, tutorial, here, home, base} = nightAtlas(w);
  const route = worksRoute(w,current);
  const visited = (id: string) => !!w.zoneRuntimes[id]?.visited;
  const occupied = (id: string) => id === 'fn_camp_room' && home?.id !== id && !w.night.flags.hunter_invited;
  const destinations = current.exits.map(e => {
    if (route && (current.siteId || e.targetZone === 'fn_works')) return '';
    const dst = w.zones[e.targetZone];
    if (!dst) return '';
    const locked = e.requires?.some(id => !w.night.flags[id]);
    const dir = current.tutorial ? '→' :
      e.kind === 'stairs_up' ? '上楼' : e.kind === 'stairs_down' ? '下楼' :
      !current.cell ? '出屋' : !dst.cell ? '进屋' :
      dst.cell.x !== current.cell.x ? (dst.cell.x > current.cell.x ? '→' : '←') :
      dst.cell.y > current.cell.y ? '↓' : '↑';
    if (occupied(dst.id)) return `<span>${dst.name} · 有人居住</span>`;
    return `<span>${dir} ${dst.name}${locked ? ' · 未解锁' : ''}</span>`;
  }).join('');
  const cards = nodes.map(z => {
    const cell = cells.get(z.id)!;
    const isHere = z === here;
    const discovered = isHere || visited(z.id) || cell.rooms.some(r => visited(r.id)) || w.night.flags.fn_works_power;
    const gate = z.id === 'fn_siding' && discovered ? gateBadge(w.night, !!current.siteId && !!route) : '';
    const shelter = cell.rooms.some(r => !occupied(r.id) && r.objects.some(o => o.kind === 'home'));
    const icon = !tutorial && !gate ? inlineMark(z.id, z === base) : '';
    const badge = z === base ? '家' : shelter && !tutorial ? '可安家' : '';
    const links = z.exits.map(e => {
      const dst = cells.get(e.targetZone);
      if (!dst) return '';
      if (dst.x === cell.x + 1) return '<i class="east"></i>';
      if (dst.y === cell.y + 1) return '<i class="south"></i>';
      return '';
    }).join('');
    return `<div class="map-node-card ${isHere ? 'current' : ''} ${visited(z.id) ? 'visited' : ''}"
      data-zone="${z.id}" style="grid-area:${cell.y+1}/${cell.x+1}">
      ${links}<strong>${icon}${z.name}${gate}</strong>
      <div>${isHere ? (current === here ? '当前' : '当前 · 屋内') : visited(z.id) ? '已探索' : '未探索'}
      ${badge ? `<b class="threat-badge threat-0">${badge}</b>` : ''}</div>
    </div>`;
  }).join('');
  const indoor = current !== here;
  const roomNotes = (cells.get(here.id)?.rooms ?? []).map(r =>
    `${r.name} · ${r === current ? '当前' : visited(r.id) ? '已探索' : '未探索'}`).join('　');
  const facilities = indoor ? current.objects.filter(o => (o.kind === 'home' && !occupied(current.id)) ||
    (o.kind === 'bed' && home === current) || o.kind === 'fire' || o.kind === 'hearth')
    .sort((a,b) => a.x-b.x).map(o => {
      if (o.kind === 'home') return home === current ? '家' : '可安家';
      if (o.kind === 'bed') return '床铺 · 可休息';
      if (o.kind === 'hearth') return w.night.flags[o.id] ? '壁炉已点燃' : '壁炉未燃 · 需木材 ×1';
      return o.label;
    }).join('　') : '';
  const wood = current.objects.some(o => !w.night.flags[o.id] && o.items?.some(item => item.id === 'wood'));
  return `<section class="fn-atlas${route ? ' works-atlas' : ''}">
    <div class="map-node-card current fn-location">
      <strong>${current.name} (当前)</strong>
      <span class="threat-badge threat-${current.threatLevel}">${current.isSafe ? 'SAFE' : 'L'+current.threatLevel}</span>
      ${home ? `<span>家 · ${home.name}</span>` : ''}
      ${wood ? '<small>可拾取木材</small>' : current.objects.some(o => o.kind === 'hearth') ? `<small>随身木材 ×${w.night.wood ?? 0}</small>` : ''}
      ${destinations ? `<div class="fn-directions">${destinations}</div>` : ''}
      ${route}
    </div>
    <div class="world-map-grid" style="--cols:${cols}">${cards}</div>
    ${roomNotes ? `<div class="fn-room">${roomNotes}${facilities ? '　 /　'+facilities : ''}</div>` : ''}
  </section>`;
}

export function nightMap(zones: Record<string, NightZone>, current: NightZone, home: string | undefined, runtime: Record<string, {visited:boolean}>) {
  const at = (z?: NightZone) => z && roomSite(zones, z);
  const here = current.tutorial ? undefined : at(current);
  const base = home ? at(zones[home]) : undefined;
  const list = Object.values(zones);
  const grid = Array.from({ length: 25 }, (_, i) => {
    const x = i % 5, y = Math.floor(i / 5);
    const z = list.find(v => v.cell?.x === x && v.cell.y === y);
    if (!z) return '<i></i>';
    const house = z.exits.some(e => e.targetZone !== 'fn_camp_room' && zones[e.targetZone]?.objects.some(o => o.kind === 'home'));
    const roads = z.exits.map(e => {
      const dest = zones[e.targetZone]?.cell;
      if (!dest || (dest.x === x && dest.y === y)) return '';
      return '<b class="' + (dest.x > x ? 'east' : dest.x < x ? 'west' : dest.y > y ? 'south' : 'north') + '"></b>';
    }).join('');
    const symbol = inlineMark(z.id, z === base) || (house ? '⌂' : z.id === 'fn_snow_start' ? '入' : '');
    return `<i class="land ${runtime[z.id]?.visited ? '' : 'unknown'} ${z === here ? 'here' : ''} ${house || z === base ? 'shelter' : ''}" title="${z.name}">
      ${roads}<strong>${symbol}</strong><span>${z.name}</span></i>`;
  });
  return '<div class="night-grid">' + grid.join('') + '</div>';
}

export function localRoute(zone: NightZone, x: number, z: number) {
  const marker = (pos: number, depth: number, label: string, cls = '') =>
    `<i class="${cls}" style="left:${100 * pos / zone.width}%;top:${Math.max(12, Math.min(88, 100 * (depth - zone.zMin) / (zone.zMax - zone.zMin)))}%">${label}</i>`;
  return '<div class="night-route">' +
    zone.exits.map(e => marker(e.x, e.z ?? zone.floorY, '◇')).join('') +
    zone.objects.map(o => o.kind === 'fire' ? marker(o.x,o.z,'火') :
      o.kind === 'home' ? marker(o.x,o.z,'⌂') : '').join('') +
    marker(x,z,'●','me') + '</div>';
}
