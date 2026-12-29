import { describe, expect, it } from 'vitest';
import { renderEvents } from '../src/uiLab/events';

const variants = ['A','B','C','D','E'];
const rows = [
  {id:10, labels:['远靶射击','靶场补给','壁炉点火','第一夜完成','电源接通 · 门锁打开']},
  {id:11, labels:['木材','守林人木屋','前哨补给箱','战术制作台']},
  {id:12, labels:['鸣灯蛾','冷光弹来袭','即将破门','断桥坠落','生命垂危','24 / 42']},
];

describe.each(rows)('scene feedback $id', ({id,labels}) => {
  it.each(variants)('generates isolated, deterministic samples in style %s', style => {
    const states = labels.map((label,state) => {
      const prefix = 'X'+id+style+state;
      const out = renderEvents(id,style,state,prefix);
      expect(out).toContain(label);
      expect(out).toBe(renderEvents(id,style,state,prefix));
      expect(out).not.toMatch(/<svg|foreignObject|NaN|undefined|var\(|<script|https?:/);
      const keys = [...out.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
      expect(keys.every(k=>k.startsWith(prefix))).toBe(true);
      expect(new Set(keys).size).toBe(keys.length);
      for (const [,key] of out.matchAll(/url\(#([^)]+)\)/g)) expect(keys).toContain(key);
      for (const [,asset] of out.matchAll(/ href="([^"]+)"/g)) {
        expect(asset).toMatch(/^\.\/assets\/[\w/]+\.png$/);
        expect(out).toContain('xlink:href="'+asset+'"');
      }
      return out.replaceAll(prefix,'');
    });
    expect(new Set(states).size).toBe(labels.length);
  });

  it('has different geometry for each style even without text, IDs or paint', () => {
    const shapes = variants.map(v => [...renderEvents(id,v,0,'X').matchAll(/<path d="([^"]+)"/g)]
      .map(m=>m[1]).join(' '));
    expect(new Set(shapes).size).toBe(5);
  });
});

it.each(variants)('keeps receipts above the lesson and uses real game art in %s', v => {
  for (const [state,icon,delta] of [[1,'ui/ammo_45','+8'],[2,'firstNight/firewood','−1']] as const) {
    const out = renderEvents(10,v,state,'Test');
    expect(out).toContain(icon+'.png');
    expect(out).toContain('>'+delta+'</text>');
    expect(out).toContain('translate(640 396)');
    expect(out).toContain('translate(640 480)');
  }
  for (const state of [0,2]) {
    const popup=renderEvents(11,v,state,'K');
    expect(popup).toContain('>自动</text>');
    expect(popup).toContain('>拾取</text>');
    expect(popup).not.toContain('>E</text>');
  }
  for (const state of [1,3]) expect(renderEvents(11,v,state,'K')).toContain('>E</text>');
  expect(renderEvents(10,v,3,'Dawn')).toContain('天亮了 · 自由探索 (13/13)');
  expect(renderEvents(12,v,1,'S')).toContain('wisp_cast.png');
  expect(renderEvents(12,v,2,'S')).toContain('>03s</text>');
  expect(renderEvents(12,v,3,'S')).toContain('>1.2s</text>');
});

it.each(variants)('keeps top notices, incoming damage and aimed hits distinct in %s', v => {
  const notice = renderEvents(10,v,4,'N');
  expect(notice).toMatch(/translate\(640 (56|62|63|64)\)/);
  expect(notice).not.toContain('translate(640 480)');
  const hurt = renderEvents(12,v,4,'H');
  expect(hurt).toContain('>−12</text>');
  expect(hurt).toContain('offset=".55" stop-color=');
  expect(hurt).toContain('stop-opacity="0"');
  expect(hurt).toContain('url(#Hpulse)');
  const aim = renderEvents(12,v,5,'Aim');
  for (const marker of ['wisp_recoil.png','鸣灯蛾','24 / 42','−18','translate(892 336)'])
    expect(aim).toContain(marker);
  expect(aim).not.toContain('生命垂危');
  for (const [id,state] of [[10,5],[11,4],[12,6]]) expect(renderEvents(id,v,state,'X')).toBe('');
});

it.each([[10,4],[12,4],[12,5]])('changes geometry in all five variants of %i state %i', (id,state) => {
  const silhouettes = variants.map(v => [...renderEvents(id,v,state,'P').matchAll(/<path d="([^"]+)"/g)]
    .map(m=>m[1]).join(' '));
  expect(new Set(silhouettes).size).toBe(5);
});
