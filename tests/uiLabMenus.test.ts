import { describe, expect, it } from 'vitest';
import { renderMenus } from '../src/uiLab/menus';

describe('menu studies', () => {
  it.each(['A','B','C','D','E'])('%s has four distinct states for each menu and isolated references',style=>{
    const all = new Set<string>();
    for (const id of [1,2,3]) {
      const states = [0,1,2,3].map(state=>renderMenus(id,style,state,'same'));
      expect(new Set(states).size).toBe(4);
      for (let s=0;s<4;s++) {
        const prefix = 'UI'+style+id+'S'+s+'X';
        const svg=renderMenus(id,style,s,prefix);
        expect(svg).not.toMatch(/<svg|foreignObject|var\(|NaN|undefined|Infinity/);
        const refs=[...svg.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
        for(const ref of refs) {
          expect(ref.startsWith(prefix)).toBe(true);
          expect(all.has(ref)).toBe(false);
          all.add(ref);
        }
        for(const [,ref] of svg.matchAll(/url\(#([^)]+)\)/g)) expect(refs).toContain(ref);
        if(id===1){
          for(const str of ['开始新旅程','第一夜','读取存档','原型旅程与白线','游戏设置',s===2?'暂无存档':'继续第一夜'])
            expect(svg).toContain(str);
          expect(svg).not.toMatch(/Tab|WASD|鼠标/);
        }else if(id===2){
          for(const str of ['游戏暂停','继续探索','存档管理','游戏设置','返回标题界面']) expect(svg).toContain(str);
        }else{
          expect(svg).toContain(['主音量','交互　按 E','请按下新键','已用于地图'][s]);
          for(const str of s===0?['音效与环境','背景音乐','试听音效','静音']:['恢复默认键位','武器 4','背包 / 存档'])
            expect(svg).toContain(str);
          expect(svg).not.toMatch(/手榴弹|急救包/);
        }
      }
    }
  });
  it('keeps distinct silhouettes even without text and paint',()=>{
    for(const id of [1,2,3]) {
      const shapes=Array.from('ABCDE',style=>renderMenus(id,style,0,'x')
        .replace(/<defs>.*?<\/defs>/s,'').replace(/<text.*?<\/text>/gs,'')
        .replace(/ (fill|stroke|opacity)="[^"]*"/g,''));
      expect(new Set(shapes).size).toBe(5);
    }
  });
});

it.each([0,1,2,3])('keeps the five workshop title plates clear of the dial in state %i', state=>{
  const svg=renderMenus(1,'D',state,'workshop');
  const plates=[...svg.matchAll(/<g transform="translate\(([\d.-]+) ([\d.-]+)\)\s*"><path d="M0 32L21 0H287/g)]
    .map(([,x,y])=>({x:Number(x),y:Number(y)}));
  expect(plates).toHaveLength(5);
  plates.forEach(({x,y},i)=>{
    // The outer rim is centred at (185,368) with a radius of 164.
    expect(x).toBeGreaterThan(185+164);
    expect(x+301).toBeLessThan(1280);
    expect(y).toBeGreaterThan(0);
    expect(y+64).toBeLessThan(720);
    if(i) expect(y-plates[i-1].y).toBeGreaterThan(64+24);
  });
});
