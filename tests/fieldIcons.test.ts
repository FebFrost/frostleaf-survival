import { expect, it } from 'vitest';
import { fieldIcon } from '../src/ui/field/icons';

const names = [
  'shield', 'coat', 'bag', 'map', 'soundOn', 'soundOff', 'debug', 'indoor',
  'sun', 'moon', 'warning', 'info', 'objective', 'resume', 'settings', 'save',
  'exit', 'clock', 'check', 'lock', 'compass', 'radio', 'therm', 'ammo',
];

it('provides a distinct, repeatable glyph for every agreed control', () => {
  const icons = names.map(fieldIcon);
  expect(new Set(icons).size).toBe(24);
  expect(names.map(fieldIcon)).toEqual(icons);
});

it.each(names)('%s scales from the same dial and inherits the control colour', name => {
  const svg = fieldIcon(name);
  expect(svg).toMatch(/^<svg [^>]+>.*<\/svg>$/);
  for (const attr of [
    'viewBox="0 0 24 24"', 'width="24"', 'height="24"', 'aria-hidden="true"',
    'focusable="false"', 'stroke="currentColor"', 'stroke-linecap="round"', 'stroke-linejoin="round"',
  ]) expect(svg).toContain(attr);
  expect(svg).not.toMatch(/\b(?:id|class|style|href|on\w+)=|url\(|>[^<]+</i);
  for (const [, tag] of svg.matchAll(/<\/?([\w:-]+)/g)) {
    expect(['svg','path','circle','rect','g']).toContain(tag);
  }
  for (const [, paint] of svg.matchAll(/ (?:fill|stroke)="([^"]+)"/g)) {
    expect(['currentColor','none']).toContain(paint);
  }
});

it('never interpolates unknown names or resolves inherited object properties', () => {
  for (const unknown of ['', 'bag ', 'MAP', '__proto__', 'constructor', 'toString',
    'hasOwnProperty', '"><script>alert(1)</script>', 'radio" onload="alert(1)']) {
    expect(fieldIcon(unknown)).toBe(fieldIcon('info'));
  }
});
