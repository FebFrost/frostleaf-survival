import type { PlayerState } from '../core/types';
import type { NightPoint, NightState, NightZone } from './contracts';
import type { NightSnapshot } from './journal';
import { roomKey } from './roomView';

export function roomHint(zone: NightZone, zones: Record<string,NightZone>, n: NightState, p: PlayerState) {
  if (!roomKey(zone) || zone.objects.some(o => o.kind === 'home')) return;
  const loot = zone.objects.find(o => o.kind === 'loot' && !n.flags[o.id]);
  if (zone.nodeType === 'loft') return loot ? '搜寻' + loot.label : '沿右侧木梯下楼';
  const up = zone.exits.find(e => e.kind === 'stairs_up');
  if (up?.alt && zones[up.targetZone].objects.some(o => o.kind === 'loot' && !n.flags[o.id])) {
    return p.onGround && p.alt === up.alt ? '靠近梯口按 [E] 上阁楼' : '靠后墙跳上两段断梯，前往阁楼';
  }
  return loot ? '搜寻' + loot.label : '从后墙木门返回雪原';
}

export function canUseRoomStairs(zone: NightZone, id: string, p: PlayerState) {
  const exit = zone.exits.find(e => e.id === id);
  if (!exit || (exit.kind !== 'stairs_up' && exit.kind !== 'stairs_down') || !roomKey(zone)) return true;
  const height = exit.alt ?? 0;
  if (!p.onGround || p.vAlt !== 0 || p.alt !== height) return false;
  return height === 0 || zone.platforms.some(deck => deck.height === height &&
    p.x >= deck.x && p.x <= deck.x + deck.width && p.z >= deck.zMin && p.z <= deck.zMax);
}

function inRoom(room: NightZone, p: NightPoint) {
  return p.x >= 28 && p.x <= room.width-28 && p.z >= room.zMin && p.z <= room.zMax &&
    Number.isFinite(p.alt ?? 0) && (p.alt ?? 0) >= 0;
}

// The watch cabin is one-way: the approach is on the road, its exit in the snow.
function landing(room: NightZone, zones: Record<string,NightZone>) {
  const kind = room.nodeType === 'loft' ? 'stairs_up' : 'door';
  const entry = Object.values(zones).flatMap(z => z.exits)
    .find(e => e.targetZone === room.id && e.kind === kind);
  const fallback = {x:room.width/2,z:room.floorY,alt:0};
  if (!entry) return fallback;
  const point = {x:entry.targetX,z:entry.targetZ ?? room.floorY,alt:entry.targetAlt ?? 0};
  return inRoom(room,point) ? point : fallback;
}

// v1 stores a runtime for every generated zone, including unvisited ones. Old
// rooms predate the loft runtimes. Their loot IDs survive the move upstairs.
export function migrateRooms(data: NightSnapshot, zones: Record<string,NightZone>) {
  const anchorRoom = zones[data.anchor.zoneId];
  if (roomKey(anchorRoom) && !inRoom(anchorRoom,data.anchor)) {
    Object.assign(data.anchor,landing(anchorRoom,zones));
  }
  const home = data.night.home;
  if (home && roomKey(zones[home.zoneId])) {
    const bed = zones[home.zoneId].objects.find(o => o.kind === 'home');
    if (bed) Object.assign(home,{x:bed.x, z:bed.z, alt:bed.alt});
  }

  const room = zones[data.zoneId];
  if (!roomKey(room)) return;
  const p = data.player;
  const legacy = Object.values(zones).some(z => z.nodeType === 'loft' && !data.runtime[z.id]);
  if (!legacy && inRoom(room,p)) return;

  Object.assign(p,landing(room,zones));
  p.onGround = true;
  p.locomotion = 'IDLE';
  p.jumpBufferTimer = p.dropThroughTimer = p.movementHoldTimer = p.coyoteTimer = 0;
}
