import { expect, it } from 'vitest'
import { renderPanels } from '../src/uiLab/panels'
import { createSnow } from '../src/firstNight/snow'

it.each([13,14,15,16])('provides five isolated styles and all states for %i', id => {
  const shapes = new Set<string>()
  const images = new Set<string>()
  const count = id===16 ? 7 : 4
  for(const style of 'ABCDE') {
    const states = new Set<string>()
    for(let n=0; n<count; n++) {
      const svg = renderPanels(id,style,n,'Plate')
      expect(svg).not.toMatch(/<svg|foreignObject|undefined|NaN|var\(/)
      expect(svg).toEqual(renderPanels(id,style,n,'Other').replaceAll('Other','Plate'))
      const defs = [...svg.matchAll(/ id="([^"]+)"/g)].map(m=>m[1])
      expect(new Set(defs).size).toBe(defs.length)
      expect(defs.every(key=>key.startsWith('Plate'))).toBe(true)
      for(const [,key] of svg.matchAll(/url\(#([^)]+)\)/g)) expect(defs).toContain(key)
      for(const [,file] of svg.matchAll(/ href="\.\/([^"]+)" xlink:href="\.\/\1"/g)) images.add(file)
      if (n===0) shapes.add(svg.replace(/#[0-9a-f]{6}/gi,'').replace(/<text[^>]+>.*?<\/text>/g,''))
      states.add(svg)
    }
    expect(states.size).toBe(count)
  }
  expect(shapes.size).toBe(5)
  expect(images.size).toBeGreaterThan(2)
  for(const file of images) expect(file).toMatch(/^assets\/[\w/.-]+\.(png|webp)$/)
})

it.each([...'ABCDE'])('shows the merchant, terminal and first night summary in %s',style=>{
  const shop = renderPanels(16,style,4,'Shop')
  for (const term of ['废金属','持有','交易成功','战地急救包','罗德岛战术防弹衣','9mm 冲锋枪弹','.45 口径手枪弹']) {
    expect(shop).toContain(term)
  }
  const archive = renderPanels(16,style,5,'Archive')
  expect(archive).toContain('北境侦察日志')
  expect(archive).toContain('「0417」')
  expect(archive).toContain('已自动记录密码至地图情报')
  const journey = renderPanels(16,style,6,'Summary')
  for(const term of ['回家上床休息','树林','第 1 天','守林人木屋','存档管理','F1']) expect(journey).toContain(term)
  const tasks=renderPanels(14,style,0,'Tasks')
  for(const term of ['12/13','睡到次日清晨','到床边按 E 休息至次日 06:00']) expect(tasks).toContain(term)
  expect(journey).not.toContain('原型旅程')
  expect(journey).toMatch(/Tab\s+›\s+存档/)
  expect(renderPanels(15,style,4,'NoExtra')).toBe('')
})

it('uses the snow sample and its real world coordinates',()=>{
  const svg=renderPanels(15,'A',0,'Map')
  const outdoors=Object.values(createSnow(1217).zones).filter(zone=>zone.cell)
  expect(outdoors.length).toBeGreaterThan(10)
  for(const zone of outdoors){
    const {x,y}=zone.cell!
    const start=svg.indexOf('translate('+(56+x*124)+' '+(45+y*100)+')')
    expect(start,zone.name).toBeGreaterThan(0)
    expect(svg.slice(start).split('</text>')[0]).toContain('>'+zone.name)
  }
})

it('shows all items, bindings, drag target and separate save modes',()=>{
  for (const s of 'ABCDE') {
    for(const [state,label] of ['全部','武器','防具','武器'].entries()) {
      const svg=renderPanels(13,s,state,'Class')
      expect(svg.match(/fill-rule="evenodd"/g)).toHaveLength(6)
      expect(svg.match(/>(全部|武器|防具|补给|弹药|材料)<\/text>/g)).toEqual(['>'+label+'</text>'])
    }
    const bag=renderPanels(13,s,0,'Bag')
    // Twelve items, four equipped slots, the character and the selected item's detail.
    expect((bag.match(/<image /g)??[]).length).toBe(18)
    expect((bag.match(/#d7dede/g)??[]).length).toBeGreaterThanOrEqual(8)
    expect(renderPanels(13,s,3,'Drag')).toContain('替换至   3')
    expect(renderPanels(14,s,1,'Night')).toContain('手动 03')
    expect(renderPanels(14,s,2,'Old')).toContain('18 槽')
    expect(renderPanels(14,s,3,'Confirm')).toContain('确认覆盖')
  }
})
