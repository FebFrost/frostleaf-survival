/// <reference types="vite/client" />
import { expect, it } from 'vitest';
import { fieldAttributes, uniformFieldPlan } from '../src/ui/field/theme';
import hud from '../src/ui/hud.ts?raw';
import dock from '../src/ui/field/weaponDock.ts?raw';
import bag from '../src/ui/bag.ts?raw';
import rail from '../src/ui/whiteLine.ts?raw';
import map from '../src/firstNight/uiMap.ts?raw';

// Vitest stubs CSS imports in Node. Read the source without installing DOM shims.
const fsModule = 'node:fs';
const fs = await import(fsModule);
const source: string = fs.readFileSync(new URL('../src/ui/field/surfaces.css',import.meta.url),'utf8');

const dialogs = ['map','craft','board','passcode','story','shop','lore','travel'] as const;
const details = ['quests','saves'] as const;
const skins = ['A','C','E'] as const;

it('pairs each independent selection with only its matching dialog or record body', () => {
  const plans = [
    ...skins.map(uniformFieldPlan),
    {...uniformFieldPlan('base'), map:'C', craft:'A', shop:'E', saves:'C', quests:'A'} as const,
    uniformFieldPlan('base'),
  ];
  const pairs = [...source.matchAll(/\[data-field-(\w+)="([ACE])"\] #modal-root(?:\[data-field-panel="(\w+)"\]| > \.bag-shell:not\(\.field-pause\) > \.modal-box\[data-page="(\w+)"\] > \.modal-body)/g)];
  expect(pairs).toHaveLength((dialogs.length+details.length)*skins.length);
  for (const plan of plans) {
    const attrs = fieldAttributes(plan);
    for (const part of [...dialogs,...details]) {
      const matches = pairs.filter(([,key,skin,panel,page]) =>
        (panel??page)===part && attrs['data-field-'+key]===skin);
      expect(matches.map(m=>m[2])).toEqual(plan[part]==='base'?[]:[plan[part]]);
    }
  }
  for (const line of source.split(/\r?\n/)) {
    if (line.includes('#modal-root[data-field-panel')) {
      const part = line.match(/data-field-panel="(\w+)"/)?.[1];
      expect([...line.matchAll(/data-field-(\w+)="/g)].every(m=>m[1]==='panel'||m[1]===part)).toBe(true);
    }
    if (line.includes('> .bag-shell')) {
      expect(line).toMatch(/\.modal-box\[data-page="(quests|saves)"\] > \.modal-body/);
      expect(line).not.toContain('data-pause-saves');
    }
  }
  expect(bag).toContain('modal-backdrop bag-shell');
  expect(bag).toContain('class="modal-box" data-page=');
  expect(source).toContain('.modal-backdrop:not(.field-pause,.journey-pause,.bag-shell,[data-pause-saves])');
  expect(source).not.toMatch(/data-field-skin|data-page="bag"|#title-root|\.hud-bottom-left|font(?:-family)?:|data-field-\w+="[BD]"/);
  expect(source).not.toMatch(/(?:animation|transform|transition|overflow|visibility):/);
});

it('keeps the weapon variables off the temperature gauge for every pairing', () => {
  for (const weapon of [...skins,'base'] as const) for (const temperature of [...skins,'base'] as const) {
    const attrs=fieldAttributes({...uniformFieldPlan('base'),weapon,temperature});
    const active = [...source.matchAll(/^\[data-field-(weapon|temperature)="([ACE])"\] #hud-root \.hud-bottom-compact > (.+?) \{/gm)]
      .filter(([,key,skin])=>attrs['data-field-'+key]===skin);
    expect(active.map(m=>m[3])).toEqual([
      ...(weapon==='base'?[]:[':is(.weapon-carousel-stage,.micro-consumables)']),
      ...(temperature==='base'?[]:['.night-thermo::before']),
    ]);
  }
  expect(source.match(/\.night-thermo/g)).toHaveLength(3);
  expect(source).not.toMatch(/\.thermo-(value|track|cursor)/);
});

it('keeps weapon edges translucent and inherits the original carousel dimensions', () => {
  const weapon = source.slice(source.indexOf('[data-field-weapon="A"]'), source.indexOf('/* Only the backing'));
  expect(weapon).toContain('.active-weapon-dock');
  expect(weapon).not.toMatch(/url\(|(?:^|\s)(?:width|height|padding|margin|transform|font):/m);
  expect(weapon).toContain('repeating-linear-gradient');
  expect(weapon).toContain('radial-gradient');
});

it('keeps both textures and the survey contours in the game stylesheet', () => {
  expect(source).toContain('/ui-skins/paper.png');
  expect(source).toContain('/ui-skins/radio.png');
  expect(source).toContain('data:image/svg+xml');
});

it('targets the live dialog, map and equipment class names', () => {
  for (const [markup, classes] of [
    [hud, ['modal-body','modal-title','passcode-input','recipe-row','cost-ok','cost-bad']],
    [dock, ['active-weapon-dock','ammo-pip','night-stock']],
    [rail, ['line-choices','line-dialogue','line-band','rail-map']],
    [map, ['fn-atlas','fn-location','map-node-card','fn-room']],
  ] as const) {
    for (const name of classes) {
      expect(markup).toContain(name);
      expect(source).toContain('.'+name);
    }
  }
});
