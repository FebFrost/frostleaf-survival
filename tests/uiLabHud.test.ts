import { describe, expect, it } from 'vitest';
import { renderHud } from '../src/uiLab/hud';

const states = [0, 1, 2, 3];
const ids = [4, 5, 6, 7];
const styles = ['A', 'B', 'C', 'D', 'E'];

describe('常驻 HUD 选样', () => {
  it('keeps the remaining SVG instances deterministic, standalone and safe to combine', () => {
    const used = new Set<string>();
    for (const id of ids) for (const style of styles) {
      const samples = states.map(state => {
        const prefix = 'slot' + id + style + state;
        const svg = renderHud(id,style,state,prefix);
        expect(svg).toBe(renderHud(id,style,state,prefix));
        expect(svg).not.toMatch(/NaN|undefined|Infinity|<svg|foreignObject|var\(|<script/);
        const localIds = [...svg.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
        for (const key of localIds) {
          expect(key.startsWith(prefix)).toBe(true);
          expect(used.has(key)).toBe(false);
          used.add(key);
        }
        for (const m of svg.matchAll(/url\(#([^)]+)\)/g)) expect(localIds).toContain(m[1]);
        return svg.replaceAll(prefix,'');
      });
      expect(new Set(samples).size).toBe(4);
    }
  });

  it.each(styles)('%s has distinct silhouettes, real equipment, timing and landmark text', style => {
    const sample = (id:number,state=0) => renderHud(id,style,state,'demo');
    expect(sample(4)).toContain('frostleaf_portrait.png');
    expect(sample(5,2)).toContain('14');
    expect(sample(6,1)).toContain('到床边休息至清晨');
    expect(sample(6,1)).toContain('12/13');
    expect(sample(6,2)).not.toContain('进入木屋');
    expect(sample(7,2)).toContain('A-01');
  });
});
it('keeps different structures across the five families, independent of color or captions', () => {
  for (const id of ids) {
    const outlines = styles.map(style =>
      [...renderHud(id,style,0,'unit').matchAll(/<(path|rect|circle|image)\b/g)].map(m => m[1]).join(' '));
    expect(new Set(outlines).size).toBe(5);
  }
});
it.each([8,9])('leaves live HUD part %i to the game renderer', id => {
  for (const style of styles) for (const state of states) expect(renderHud(id,style,state,'live')).toBe('');
});
