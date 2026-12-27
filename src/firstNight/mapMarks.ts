// Native atlas crops (x, y, width, height), with a few pixels of transparent bleed.
const frames = {
  home: [58, 102, 541, 489],
  village: [643, 103, 545, 482],
  grove: [90, 672, 479, 505],
  timber: [638, 718, 563, 438],
} as const;

export function mapMark(zoneId: string, home: boolean, x: number, y: number, size = 16): string {
  const key = home ? 'home' : zoneId === 'fn_village' ? 'village' :
    zoneId === 'fn_woods' ? 'grove' : zoneId === 'fn_timber' ? 'timber' : null;
  if (!key) return '';
  const frame = frames[key];
  const scale = size / Math.max(frame[2], frame[3]);
  const width = frame[2] * scale, height = frame[3] * scale;
  return `<svg aria-hidden="true" data-mark="${key}" x="${x - width / 2}" y="${y - height / 2}"
    width="${width}" height="${height}" style="width:${width}px" viewBox="${frame.join(' ')}" overflow="hidden">
    <image href="./assets/firstNight/map_marks.png" width="1254" height="1254"/>
  </svg>`;
}

export function inlineMark(zoneId: string, home: boolean): string {
  const mark = mapMark(zoneId, home, 8, 8);
  return mark ? `<svg width="16" height="16" aria-hidden="true" style="vertical-align:middle">${mark}</svg>` : '';
}
