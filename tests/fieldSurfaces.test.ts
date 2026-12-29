/// <reference types="vite/client" />
import { expect, it } from 'vitest';
import hud from '../src/ui/hud.ts?raw';
import bag from '../src/ui/bag.ts?raw';
import rail from '../src/ui/whiteLine.ts?raw';
import map from '../src/firstNight/uiMap.ts?raw';

// Vitest stubs CSS imports in Node. Read the source without installing DOM shims.
const fsModule = 'node:fs';
const fs = await import(fsModule);
const source: string = fs.readFileSync(new URL('../src/ui/field/surfaces.css',import.meta.url),'utf8');

it('limits every surface to opt-in game dialogs or the compact dock', () => {
  // Only inspect the outer rules. The component rules use CSS nesting.
  const headers = source.split(/\r?\n/).filter(line => /^\S.*\{$/.test(line));
  expect(headers.length).toBeGreaterThanOrEqual(8);
  for (const line of headers) {
    expect(line).toMatch(/^(?:\:is\()?\[data-field-skin="[ACE]"\]/);
    if (line.includes('#modal-root')) {
      expect(line).toContain('> .modal-backdrop:not(.field-pause,.journey-pause,.bag-shell,[data-pause-saves])');
      expect(line).toContain('> .modal-box:not([data-page],:has(.modal-tabs,#btn-pause-resume))');
    } else {
      expect(line).toContain('#hud-root .hud-bottom-compact');
    }
  }
  expect(bag).toContain('modal-backdrop bag-shell');
  expect(bag).toContain('class="modal-box" data-page=');
  expect(source).not.toMatch(/#title-root|\.hud-bottom-left|\.thermo-(value|track|cursor)|font(?:-family)?:|data-field-skin="[BD]"/);
  expect(source).not.toMatch(/(?:animation|transform|transition|overflow|visibility):/);
});

it('keeps both textures and the survey contours in the game stylesheet', () => {
  expect(source).toContain('/ui-skins/paper.png');
  expect(source).toContain('/ui-skins/radio.png');
  expect(source).toContain('data:image/svg+xml');
  for (const skin of ['A','C','E']) {
    expect(source).toContain('[data-field-skin="'+skin+'"] #modal-root');
    expect(source).toContain('[data-field-skin="'+skin+'"] #hud-root .hud-bottom-compact');
  }
});

it('targets the live dialog, map and equipment class names', () => {
  for (const [markup, classes] of [
    [hud, ['modal-body','modal-title','passcode-input','recipe-row','cost-ok','cost-bad','active-weapon-dock','ammo-pip','night-stock']],
    [rail, ['line-choices','line-dialogue','line-band','rail-map']],
    [map, ['fn-atlas','fn-location','map-node-card','fn-room']],
  ] as const) {
    for (const name of classes) {
      expect(markup).toContain(name);
      expect(source).toContain('.'+name);
    }
  }
});
