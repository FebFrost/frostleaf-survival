// All geometry is in a 24-unit dial. Only these static fragments enter the SVG.
const speaker = '<path fill="currentColor" fill-opacity=".22" d="M3 9h3l5-4q1-1 1 1v12q0 2-1 1l-5-4H3z"/>';
const dial = '<circle cx="12" cy="12" r="9.5"/>';
const icons: Record<string, string> = {
  shield: '<path d="M12 2.4Q16 5 20 5.5v5Q20 18 12 22 4 18 4 10.5v-5Q8 5 12 2.4Z"/><path fill="currentColor" stroke="none" d="M12 6v12.5q5-3 5-8V8z"/>',
  coat: '<path d="M9 3h6l5 4 2 10-3.5 1-2-7 1 10h-11l1-10-2 7L2 17 4 7zM9 3l3 5 3-5M12 8v13M8 16l1.4-1M16 16l-1.4-1"/>',
  bag: '<path d="M9 5V4q0-2 3-2t3 2v1M4 18v-7a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v7q0 3-3 3H7q-3 0-3-3ZM9 9h6v1.5"/><rect x="7.5" y="13" width="9" height="5" rx="1.6" fill="currentColor" fill-opacity=".24"/>',
  map: '<path d="M11 5 9 4 2.5 6.5v14L9 18l6 2 6.5-2.5v-4M9 4v4m0 7v3m6-2v4M3 15l5-4 4 1"/><path d="M21 7c0 3-4 7-4 7s-4-4-4-7a4 4 0 0 1 8 0Z"/><circle cx="17" cy="7" r="1.4" fill="currentColor" stroke="none"/>',
  soundOn: speaker + '<path d="M15.5 9q3 3 0 6M18.5 5.5q6.5 6.5 0 13"/>',
  soundOff: speaker + '<path d="m16 9 5.5 6m0-6L16 15"/>',
  debug: '<rect x="6" y="7" width="12" height="14" rx="6"/><path d="M9 7 7 3m8 4 2-4M3 7l3.5 3M2 14h4m-3 6 4-3m14-10-3.5 3M22 14h-4m3 6-4-3M6 12h12m-6 0v8"/>',
  indoor: '<path d="M2 11 10.5 4q1.5-1.3 3 0L22 11M5 9v10q0 2 2 2h10q2 0 2-2V9"/><rect x="9.5" y="12" width="5" height="9" rx="1" fill="currentColor" fill-opacity=".28"/>',
  sun: '<circle cx="12" cy="12" r="5" fill="currentColor" fill-opacity=".25"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path fill="currentColor" fill-opacity=".22" d="M11 3a9 9 0 1 0 10 11A8 8 0 0 1 11 3Z"/><path d="M18 3v5m-2.5-2.5h5"/>',
  warning: '<path d="M10.2 4.5q1.8-3 3.6 0l8 13.5q1.4 2.5-1.8 2.5H4Q.8 20.5 2.2 18Z"/><path stroke-width="2.4" d="M12 9v4.3M12 17h0"/>',
  info: dial + '<path stroke-width="2.3" d="M12 7h0m-1.5 4H12v6m-2 0h4"/>',
  objective: '<circle cx="11" cy="13" r="8.5"/><circle cx="11" cy="13" r="4.5"/><path d="M11 13 21 3m-4 4V3m0 4h4"/>',
  resume: dial + '<path fill="currentColor" d="m10 8 6 4-6 4z"/>',
  settings: '<path d="M3 6h3m5 0h10M3 12h10m5 0h3M3 18h5m5 0h8"/><g fill="currentColor" fill-opacity=".25"><rect x="6" y="3.5" width="5" height="5" rx="1.6"/><rect x="13" y="9.5" width="5" height="5" rx="1.6"/><rect x="8" y="15.5" width="5" height="5" rx="1.6"/></g>',
  save: '<path d="M5 3h11l5 5v11q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM7 3v6h9V3m-3 2v2M7 21v-7q0-1 1-1h8q1 0 1 1v7m-7-4h4"/>',
  exit: '<path d="M12 4H5Q3 4 3 6v12q0 2 2 2h7M9 12h12m-5-5 5 5-5 5"/>',
  clock: dial + '<path d="M12 3v1.5M21 12h-1.5M12 21v-1.5M3 12h1.5M12 8v4l3.5 2"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  check: '<path stroke-width="2.7" d="m4 12 5 5L20 6"/>',
  lock: '<path d="M7 10V8a5 5 0 0 1 10 0v2"/><rect x="4" y="10" width="16" height="11" rx="3" fill="currentColor" fill-opacity=".18"/><path stroke-width="2.5" d="M12 14v3"/>',
  compass: dial + '<path d="M17 7 14 14 7 17l3-7z"/><path fill="currentColor" d="m10 10 7-3-3 7z"/>',
  radio: '<path d="M5 8l13-6M5.5 12h6m-6 3h6m-6 3h4"/><rect x="2" y="8" width="20" height="13" rx="3"/><circle cx="16.7" cy="14.8" r="3" fill="currentColor" fill-opacity=".22"/><path d="m16.7 14.8 1.8-2.2"/>',
  therm: '<path d="M8 13.5V5a3 3 0 0 1 6 0v8.5a4.7 4.7 0 1 1-6 0ZM11 10v7m6-12h3m-3 4h2m-2 4h3"/><circle cx="11" cy="17" r="1.6" fill="currentColor" stroke="none"/>',
  ammo: '<path d="M4 20V9q0-4 3-6 3 2 3 6v11zm10 0V9q0-4 3-6 3 2 3 6v11zM4 10h6m4 0h6M4 17h6m4 0h6"/>',
};

export function fieldIcon(name: string): string {
  const body = typeof name === 'string' && Object.hasOwn(icons, name) ? icons[name] : icons.info;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}
