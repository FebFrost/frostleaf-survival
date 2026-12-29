// Static SVG plates for the style lab. Coordinates are in the 1280 × 720 design space.
const repeat = (n:number, f:(i:number)=>string) => Array.from({length:n},(_,i)=>f(i)).join('')
const pad = (n:number) => String(n).padStart(2,'0')
const group = (x:number,y:number,content:string,k=1) =>
  `<g transform="translate(${x} ${y}) scale(${k})">${content}</g>`
const path = (d:string,stroke:string,width=1,fill='none',alpha=1) =>
  `<path d="${d}" stroke="${stroke}" stroke-width="${width}" fill="${fill}" opacity="${alpha}"/>`
const box = (x:number,y:number,w:number,h:number,c:string,r=0,a=1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" opacity="${a}"/>`
const dot = (x:number,y:number,r:number,c:string,s='none',w=1) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${s}" stroke-width="${w}"/>`
function art(file:string,x:number,y:number,w:number,h=w,crop=false) {
  const src='./assets/'+file+(file.endsWith('.webp')?'':'.png')
  return `<image x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid ${crop?'slice':'meet'}" href="${src}" xlink:href="${src}"/>`
}
const assets=['firstNight/ration','ui/medicine','ui/axe','ui/pistol','ui/mp5','ui/crowbar','ui/grenade',
  'firstNight/coat','ui/ammo_45','ui/ammo_9mm','firstNight/firewood','ui/material_scrap']
const counts=[4,2,1,1,1,1,3,1,24,60,6,8]
const names=['口粮','急救包','手斧','手枪','步枪','撬棍','手榴弹','防寒衣','手枪弹','步枪弹','木材','废金属材料']
const all=assets.map((_,i)=>i)
// Same 24-unit silhouettes as ui/bagIcons.ts, without the nested SVG wrapper.
const categoryMarks=[
  'M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z',
  'M3 5h18v5h-6l-2 5H9l-1 5H2l3-10H3zm7 5-1 3h3l1-3zM18 3h2v2h-2z',
  'M5 2h4q3 6 6 0h4q-2 7 3 8l-2 11H4L2 10q5-1 3-8zM7 12v2h10v-2z',
  'M9 3h6l2 4h4v14H3V7h4zm1 4h4l-1-2h-2zm1 3v3H8v2h3v3h2v-3h3v-2h-3v-3z',
  'M4 17V8l3-6 3 6v9zm0 1h6v3H4zm9-1V8l3-6 3 6v9zm0 1h6v3h-6z',
  'M2 7l10-5 10 5-10 5zm0 2 9 5v8l-9-5zm20 0-9 5v8l9-5z',
]
const symbols=[
  'M-13 10V-2L0-13 13-2V10H4V1H-4V10ZM-17 0L0-16 17 0',
  'M-11 12L-4-13 3-4 8-8 12 12ZM-16 12H16',
  'M-14-5H-5V-14H5V-5H14V5H5V14H-5V5H-14Z',
  'M-14 12V-3L-4-10V-3L6-10V-3H10V-14H14V12ZM-9 4H-5M0 4H4',
  'M0-16L-10-3H-5L-14 8H14L5-3H10ZM0 8V16',
  'M-12 11L-5-11H5L12 11M-8 3H8M-15-5Q-22-12-14-18M15-5Q22-12 14-18',
]
export function renderPanels(id:number,style:string,state:number,prefix:string):string {
  const s='ABCDE'.indexOf(style), n=state
  if (s<0 || id<13 || id>16 || n<0 || n>(id===16?6:3)) return ''
  const [paper,shade,ink,accent,dim]=[
    ['#f4e6c6','#c9b487','#342f27','#963d27','#62543d'],
    ['#37536b','#152838','#f1fbff','#a4e3ff','#b9d6e6'],
    ['#424a37','#20281e','#f7f0ce','#ffce76','#cbd2ac'],
    ['#583d32','#281c1b','#ffecd2','#ffc17e','#debaa0'],
    ['#20363d','#0c1c24','#f6fff9','#bdeedb','#c6d8d9']
  ][s]
  const dark='#11202a', light='#fff7df', url=(key:string)=>'url(#'+prefix+key+')'
  const t=(x:number,y:number,value:string|number,size=20,color=ink,anchor='start',weight=550)=>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="${color}">${value}</text>`
  const center=(x:number,y:number,label:string|number,size=20,color=ink)=>t(x,y,label,size,color,'middle',650)
  const rule=(d:string,a=.52,w=1)=>path(d,dim,w,'none',a)
  const icon=(i:number,x:number,y:number,k=1,c=accent)=>group(x,y,path(symbols[i],c,2.3),k)
  const etch=s===0?'M1 3h6m4 6h2M7 15h9':s===1?'M0 19L19 0':s===2?'M3 3h2M12 12h2':s===3?'M0 4l4-4M8 18L18 8':'M0 1H18M1 0V18'
  const defs=`<defs><linearGradient id="${prefix}plate" x2=".35" y2="1">
    <stop stop-color="${paper}"/><stop offset="1" stop-color="${shade}"/></linearGradient>
    <pattern id="${prefix}grain" width="18" height="18" patternUnits="userSpaceOnUse">${path(etch,ink,s===2?2:1,'none',s===0?.11:.055)}</pattern></defs>`
  const ticks=(x:number,y:number,length:number)=>group(x,y,repeat(Math.floor(length/8),i=>rule('M'+8*i+' 0v'+(i%5?5:12),.68,i%5?1:2)))
  function wheel(x:number,y:number,r:number) {
    return group(x,y,dot(0,0,r,dark,accent,2)+dot(0,0,r-7,'none',dim)+
      repeat(48,i=>`<g transform="rotate(${i*7.5})">${path('M0 '+(9-r)+'v'+(i%4?4:11),accent,i%4?1:3)}</g>`)+
      dot(0,0,r*.69,url('plate'),dim)+dot(0,0,r*.64,'none',dim))
  }
  function surface(x:number,y:number,w:number,h:number) {
    const d=[
      `M0 6L${w-29} 0L${w} 29V${h-6}L${w*.62} ${h}l-11 -5L4 ${h-2}Z`,
      `M0 40L40 0H${w-58}L${w-22} 16L${w} 12V${h-48}L${w-50} ${h}H14L0 ${h-16}Z`,
      `M0 14L14 0H${w-14}l14 14V${h-14}l-14 14H14L0 ${h-14}Z`,
      `M0 24Q24 24 24 0H${w-24}q0 24 24 24V${h-24}q-24 0-24 24H24Q24 ${h-24} 0 ${h-24}Z`,
    ][s]
    if(s===4) return group(x,y,rule(`M0 42V0H${w-42}l42 42M0 ${h}H${w}v-44`,.85)+
      dot(0,0,4,accent)+dot(w,h,4,accent)+ticks(12,0,w-80))
    const details=[
      repeat(Math.floor((h-34)/36),i=>dot(12,29+i*36,4,'#664f39',light))+
        path(`M${w-29} 1v29h28`,dim,1,shade)+box(w*.4,-6,80,19,'#e5cc92',0,.77),
      path(`M2 42L41 2H${w-58}M${w-1} ${h-48}l-50 46h-91`,accent,3)+
        path(`M0 40L76 0H40ZM${w} ${h-103}l-92 103h42l50-48Z`,'none',0,accent,.2),
      box(14,17,6,h-34,dark,3)+box(w-20,17,6,h-34,dark,3)+ticks(34,9,w-66)+
        repeat(4,i=>box(w-90+14*i,h-16,10,5,i<3?accent:dark,1)),
      `<rect x="12" y="12" width="${w-24}" height="${h-24}" rx="19" stroke="${dim}" stroke-dasharray="4 5" fill="none"/>`+
        repeat(4,i=>group(i%2?w-23:23,i<2?23:h-23,dot(0,0,6,'#c38d4e',dark,2)+path('M-3 2L3-2',dark,2)))
    ][s]
    return group(x,y,group(s===1?-9:6,8,path(d,shade,1,s===1?'#618ead':'#080e14',.65))+
      path(d,dim,2,url('plate'),s===1?.86:1)+path(d,'none',0,url('grain'))+details)
  }
  function tag(x:number,y:number,w:number,label:string,on=true) {
    const d=[`M0 0H${w-13}l13 19-13 19H0Z`,`M12 0H${w}l-12 38H0Z`,
      `M0 0H${w}V38H0Z`,`M10 0H${w-10}l10 10v18l-10 10H10L0 28V10Z`,`M0 0H${w}V38H0Z`][s]
    return group(x,y,path(d,on?accent:dim,1,on?accent:'none',s===4?.18:1)+
      (s===4?path('M0 38H'+w,accent,on?3:1)+dot(0,38,3,accent):'')+
      (label?center(w/2,26,label,19,on&&s!==4?s===0?light:dark:ink):''))
  }
  function header(title:string,sub:string,hint:string,badge=4) {
    return t(86,83,title,36,ink,'start',800)+t(86,114,sub,18,dim)+
      t(1184,94,hint,19,ink,'end')+rule('M86 132H1190')+
      (s===0?group(566,90,`<g transform="rotate(-9)">${path('M-70-22H70V20H-70Z',accent,3)+center(0,9,'北 境  ·  '+id,22,accent)}</g>`):
      s===1?path('M587 52L660 122L624 55L703 108Z','none',0,accent,.35):
      s===2?group(592,79,repeat(24,i=>box(i*9,-(Math.sin(i*.6)**2)*18-3,5,Math.sin(i*.6)**2*36+6,accent,1,.82))):
      s===3?wheel(640,83,36)+icon(badge,640,83,.87):ticks(450,74,332))
  }

  function bag() {
    const cat=[0,1,2,1][n], active=[0,3,7,6][n]
    const list=[all,[2,3,4,5,6],[7],[2,3,4,5,6]][n]
    const [gx,gy,cols,size,ax,ay,dx,dy]=[
      [130,232,5,92,814,292,740,474],
      [666,232,5,92,233,302,105,476],
      [392,221,7,74,204,308,398,490],
      [98,226,5,89,1074,313,584,462],
      [340,229,8,75,165,314,357,510]
    ][s]
    const slots=[
      [[966,210],[1072,210],[966,316],[1072,316]],
      [[355,241],[461,241],[355,347],[461,347]],
      [[994,190],[994,296],[994,402],[994,508]],
      [[738,185],[842,316],[737,349],[613,265]],
      [[1032,188],[1090,293],[1032,398],[1090,503]],
    ][s]
    let out=header('随身背包','第一夜   /   霜叶     ·     '+list.length+' 件物品','Q   /   E    切换分类       Tab    收起')
    const width=cols*size
    const rows=Math.ceil(20/cols)
    out+=surface(gx-32,gy-74,width+60,rows*size+100)
    if(s!==3) out+=surface(dx-30,dy-16,s===2?535:460,162)
    if(s===0) out+=surface(694,153,514,286)
    if(s===1) out+=surface(75,153,512,308)
    if(s===2) out+=surface(64,153,277,476)+surface(948,151,242,486)
    if(s===3) out+=surface(556,442,481,170)+wheel(780,305,152)+wheel(780,305,77)
    if(s===4) out+=rule('M208 323H305L325 303M946 321L1074 230L1132 335L1074 440L1132 545',.88,2)
    const compact=s===2
    out+=group(ax,ay,dot(0,0,105,'none',dim)+dot(0,0,96,'none',dim)+
      rule('M-114 0H-84M84 0H114M0-115V-87M0 88V115')+
      art('characters/frostleaf_v2/coat/idle/idle_0',-123,-133,246)+
      center(0,compact?158:132,'霜叶   /   防寒衣',18))
    if(compact) out+=center(ax,526,'体温   36.8 ℃',21,accent)+center(ax,564,'生命   86 / 100',19)
    if(s===3) out+=center(780,309,'装备',22,accent)
    const categories=['全部','武器','防具','补给','弹药','材料']
    const pitch=(width-110)/5
    out+=categories.map((label,i)=>{
      const on=i===cat, color=on?(s===0?light:s===4?accent:dark):s===0?'#675e52':'#b4bcbf'
      const mid=on?76:pitch/2
      return group(gx+i*pitch+(i>cat?110-pitch:0),gy-51,
        (on?tag(0,0,105,'')+center(33,26,label,18,color):'')+
        group(mid-16,3,`<path fill="${color}" fill-rule="evenodd" d="${categoryMarks[i]}"/>`,1.34)+
        ([1,3,5].includes(i)?dot(mid+14,5,4.5,'#d33932','#ffe9bc',1.5):''))
    }).join('')
    function cell(x:number,y:number,b:number,item:number|undefined,sel:boolean,num=0) {
      const empty=item===undefined
      const line=sel?(s===0?'#eaa458':accent):'#87979b'
      const span=b-4, small=b-11
      const corners=`M0 16V0H16M${span-16} 0h16v16M0 ${span-16}v16h16M${span} ${span-16}v16h-16`
      return group(x,y,box(0,0,span,span,empty?'#d7dede':sel?'#334855':'#18242d',s===3?14:3,empty?.87:.97)+
        path(corners,line,sel?4:1.3)+
        (empty?path(`M${small/2-2} ${small/2+3}h11m-5-5v10`,'#748084',1.5):
          art(assets[item],4,4,small-2)+
          (counts[item]>1?box(span-31,span-22,30,21,dark,3,.88)+t(span-4,span-5,counts[item],17,light,'end',700):'')+
          (!num&&[1,4,10].includes(item)?dot(span-7,6,6,'#d33932','#ffe9bc',2):''))+
        (sel?path('M1 1H20L1 20Z','none',0,line):'')+
        (num?dot(4,4,14,accent,dark,2)+center(4,10,num,18,s===0?light:dark):''))
    }
    out+=repeat(cols*rows,i=>cell(gx+i%cols*size,gy+Math.floor(i/cols)*size,size,list[i],list[i]===active))
    out+=group(dx,dy,art(assets[active],0,12,78)+t(94,37,names[active],27,accent)+
      t(94,72,['恢复 8 点生命，补充饱食度','手枪弹   6 / 8     备用 24','暴雪中减缓失温','松开替换步枪'][n],19)+
      tag(4,92,202,['确认   食用','装备至   2','已穿戴   ·   脱下','替换至   3'][n])+
      t(226,118,n===3?'Esc   取消':'持有   × '+counts[active],18,dim))
    out+=slots.map(([x,y],i)=>cell(x,y,87,[2,3,4,5][i],n===3?i===2:i===1,i+1)+
      (compact?t(x+96,y+48,names[[2,3,4,5][i]],19):'')).join('')
    if(n===3) {
      const [x,y]=slots[2], a=gx+4.5*size,b=gy+size/2
      out+=`<path d="M${a} ${b} Q${(x+a)/2} ${b-72} ${x+42} ${y+42}" stroke="#141e23" stroke-width="5" fill="none"/><path d="M${a} ${b} Q${(x+a)/2} ${b-72} ${x+42} ${y+42}" stroke="#ffd994" stroke-width="2.5" stroke-dasharray="7 6" fill="none"/>`+
        group(x+(compact?7:22),y-24,box(4,6,79,79,'#000',5,.31)+box(0,0,79,79,'#ffdb92',5,.78)+art(assets[6],3,3,73)+
          path('M57 46L59 78L67 70L75 83L82 79L74 66L86 65Z',dark,2,'white'))
    }
    return out+center(640,s===0?660:681,'1 – 4    快捷装备        /        拖动武器换位        /        移出槽位解除绑定',18,s===0?ink:light)
  }

  // A facing folio, B floating panes, C console and monitor, D flywheel, E open survey.
  function spread(title:string,sub:string,hint:string,main:string,side:string,badge:number) {
    const top=header(title,sub,hint,badge)
    switch(s) {
      case 0:return top+surface(69,156,685,487)+surface(770,151,437,496)+
        repeat(7,i=>box(737,190+i*65,53,9,'#776647',4)+box(739,191+i*65,49,3,'#ffebbe',2))+
        group(107,188,main)+group(803,199,side)
      case 1:return top+surface(54,188,444,450)+surface(528,148,690,482)+
        group(573,180,main)+group(92,213,side)
      case 2:return top+surface(62,147,1156,502)+box(93,177,656,440,'#141d16',16)+
        box(98,183,646,428,url('grain'),13)+group(118,194,main)+group(804,186,side)+
        repeat(6,i=>group(773,223+64*i,box(-8,-21,16,42,dark,7)+box(-11,i%3?-20:4,22,16,'#b5b995',3)))
      case 3:return top+surface(551,157,657,476)+wheel(289,395,241)+
        path('M112 214H466L493 242V543L463 570H115L88 543V242Z',dim,2,url('plate'))+
        group(575,188,main)+group(133,229,side,.85)
      default:return top+rule('M120 374H513L571 316H1195M550 164V618',.38)+
        path('M83 164H508M83 628H508M577 164H1188M577 628H1188',accent,2)+
        group(581,190,main)+group(115,202,side)+
        repeat(id===16?7:6,i=>dot(550,177+(id===16?72:86)*i,4,i===n?accent:shade,dim))
    }
  }
  const scene=(file:string,w:number,h:number)=>art(file,0,0,w,h,true)+
    box(0,h-34,w,34,dark,0,.72)
  function journal() {
    const old=n===2,confirm=n===3
    const title=['任务日志','第一夜存档','原型旅程','覆盖存档'][n]
    let main='',side=''
    if(!n){
      const tasks=['收集过夜物资','设立第一个家','睡到次日清晨']
      main=t(2,34,'第一夜',30)+t(604,33,'教程     12/13',19,accent,'end')+
        rule('M3 54H604M27 99V325')
      tasks.forEach((label,i)=>{
        const y=[108,208,312][i]
        main+=dot(27,y-8,19,i===2?shade:accent,accent,2)+
          (i===2?dot(27,y-8,7,accent):path('M18 '+(y-8)+'l7 7 12-15',s===0?light:dark,3))+
          t(69,y,label,25,i===2?accent:ink)+
          t(70,y+34,['口粮、急救包与防寒衣已备齐','已在终端将守林人木屋设为家','到床边按 E 休息至次日 06:00'][i],19,dim)+
          t(604,y,i===2?'进行中':'完成',18,dim,'end')
      })
      main+=ticks(69,384,532)
      side=scene('firstNight/cabin_room_v2',368,156)+t(13,145,'守林人木屋',19,light)+
        t(0,208,'距清晨',22)+t(367,208,'07 时 20 分',26,accent,'end')+
        box(0,234,366,7,shade)+box(0,234,254,7,accent)+
        t(0,289,'壁炉已熄灭    /    木材 × 6',20)+tag(0,349,211,'M    查看住所')
    } else {
      const files=old?['办事处 1F','霜叶村屋','医院地下 B1','空存档','空存档','空存档']:
        ['守林人木屋','树林','末班货台','空存档']
      const selected=old?2:confirm?1:0
      main=t(0,31,old?'旅程记录   /   18 槽':'松针横渡   #1217',25)+
        t(602,31,old?'‹    1 / 3    ›':'自动 1   ·   手动 3',18,dim,'end')
      files.forEach((place,i)=>{
        const h=old?58:86, y=55+i*h,yes=i===selected
        const code=old?'档案 '+pad(i+1):i?'手动 '+pad(i):'自动'
        main+=group(0,y,rule('M0 0H605')+(yes?path('M0 4H593L607 '+h/2+'L593 '+(h-4)+'H0Z','none',0,accent,.17)+box(0,4,5,h-8,accent):'')+
          t(21,h/2+7,code,19,yes?accent:dim)+t(148,h/2+7,place,21)+
          t(583,h/2+7,i>2?'—':old?['00:12:34','01:15:08','02:33:45'][i]:['第 1 天   22:40','第 1 天   15:06','第 1 天   20:12'][i],18,dim,'end'))
      })
      side=scene(old?'backgrounds/bg_bunker':confirm?'firstNight/woods':'firstNight/cabin_room_v2',366,154)+
        t(14,143,files[selected],19,light)+t(0,202,confirm?'覆盖手动存档 01？':old?'回收加密黑匣子':'到床边休息至清晨',25,accent)+
        t(0,248,confirm?'树林   15:06   →   木屋   22:40':old?'金库已开启   ·   返回办事处':'生命 86 / 100    ·    体温 36.8 ℃',19)+
        t(0,289,confirm?'原有进度将无法恢复。':old?'难度   标准':'住所   守林人木屋',19,dim)+
        tag(0,347,169,confirm?'确认覆盖':'读取进度')+tag(190,347,165,'取消',false)
      if(confirm) {
        main=scene('firstNight/cabin_room_v2',608,402)+box(0,0,608,402,'#08121b',4,.48)+
          group(27,77,path('M0 18L18 0H526L551 25V240L531 260H19L0 241Z',accent,2,url('plate'))+
          icon(0,50,55,1.2)+t(89,65,'保存当前旅程？',28,accent)+rule('M27 95H521')+
          t(31,145,'守林人木屋    /    第 1 天   22:40',22)+
          t(31,204,'手动 01   ·   原记录不会保留',20,dim))
      }
    }
    return spread(title,old?'罗德岛办事处    /    行动记录':'第一夜    /    第 1 天   22:40','任务日志      /      存档          Esc    返回',main,side,0)
  }

  function atlas() {
    // Seed 1217 in row-major order, including the nearest free woods cell.
    const sites=['','','树林','','','猎人火塘','雾凇洼地','失联车队','卸煤坡','裂镜冰原',
      '末班货台','雪地救护站','守林人岔口','白桦村道','霜叶村废墟','积雪农舍','','冻石采场','伐木场','风标断崖']
    const kinds=[0,0,4,0,0,0,4,1,3,1,3,2,0,4,0,0,0,1,4,5]
    const cur=[12,2,10,14][n]
    const x=(i:number)=>56+i%5*124,y=(i:number)=>45+Math.floor(i/5)*100
    let main=repeat(5,i=>rule('M'+x(i)+' 5V408M0 '+(5+i*100)+'H608',.19))
    main+=repeat(10,i=>rule(`M0 ${47+i*7}Q90 ${-22+i*7} 175 ${24+i*7}T396 ${34+i*7}T610 ${i*10}`,.15))
    if(s===2)main+=repeat(3,i=>dot(304,208,63+i*60,'none','#73805b'))
    if(s===3)main+=repeat(4,i=>dot(304,208,54+i*43,'none','#9e7651'))
    main+=group(552,51,path('M0-23L11 15L0 8L-11 15Z',accent,2)+path('M0-23V8L-11 15Z','none',0,accent)+center(0,38,'北',16))
    sites.forEach((label,i)=>{
      if (!label) return
      for(const j of [i+1,i+5]) if(sites[j]&&(j===i+5||i%5<4)){
        const route=n===3&&(i===12||i===13)&&j===i+1
        const d='M'+x(i)+' '+y(i)+'L'+x(j)+' '+y(j)
        main+=path(d,route?accent:dim,route?5:2,'none',route?1:.65)
        if(route)main+=path('M'+(x(i)+56)+' '+(y(i)-8)+'l10 8-10 8',accent,4)
      }
    })
    sites.forEach((label,i)=>{
      if(!label)return
      const sel=cur===i, home=i===12||i===2
      const color=sel?accent:paper
      const symbol=sel?(s===0?light:dark):ink
      main+=group(x(i),y(i),(sel?dot(0,0,29,'none',accent,2):'')+
        (s===1?path('M0-24L25 0L0 24L-25 0Z',dim,1,color):dot(0,0,20,color,home?accent:dim,home?3:1))+
        icon(kinds[i],0,0,.78,symbol)+
        box(-label.length*9.5-4,26,19*label.length+8,25,s===0?'#eadcb9':shade,3)+
        center(0,45,label,18,sel?accent:ink))
    })
    const files=['firstNight/woods','firstNight/cabin_room_v2','backgrounds/bg_thaw_pump','backgrounds/bg_village']
    const side=scene(files[n],368,148)+t(12,137,['C3    /    当前位置','C1    /    庇护所','A3    /    机修车间','E3    /    目的地'][n],18,light)+
      t(0,200,['守林人岔口','林间旧屋','卷闸   A-01','霜叶村废墟'][n],28,accent)+
      t(0,246,['向东沿村道前行','可设为住所    ·    有床铺','配电间已通电    ·    开启中','守林人岔口  →  白桦村道'][n],20)+
      t(0,284,['北侧车队留有弹药','壁炉熄灭    /    木材 × 6','西门    →    卷闸    →    东门','沿公路向东再走一段'][n],18,dim)+
      (n===2?repeat(6,i=>box(i*42,343,35,22,i<3?accent:dim,2,i<3?1:.32))+t(366,364,'03 秒',23,accent,'end'):
       icon(0,16,355,.85)+t(43,362,'住所',18)+icon(2,145,355,.75)+t(172,362,'急救',18)+dot(260,355,9,accent)+t(281,362,'选中',18))
    return spread('雪原地图','松针横渡    /    地图种子   1217','第一夜     ·     第 1 天   18:42         M    收起',main,side,5)
  }
  function shop() {
    const goods=['9mm 冲锋枪弹 ×15','.45 口径手枪弹 ×10','战地急救包 ×1','罗德岛战术防弹衣 ×1']
    const items=[assets[9],assets[8],assets[1],'ui/protective_vest']
    let main=t(15,27,'军需物资',23,accent)+center(405,27,'持有',18,dim)+center(540,27,'废金属',18,dim)
    goods.forEach((name,i)=>{
      const y=48+i*86
      main+=group(0,y,rule('M0 0H599')+
        (i===2?box(0,4,599,78,accent,4,.14)+box(0,4,5,78,accent):'')+
        art(items[i],14,10,66)+t(94,51,name,21,i===2?accent:ink)+
        center(405,51,[30,20,2,0][i],22)+art(assets[11],491,22,42)+center(558,51,[2,2,4,8][i],23,accent))
    })
    const side=scene('backgrounds/bg_base_1f',365,128)+t(12,116,'罗德岛办事处   /   1F',18,light)+
      art(assets[1],0,150,91)+t(106,185,'战地急救包',25,accent)+t(106,221,'立即恢复 45 点生命',19)+
      t(0,277,'废金属材料',19,dim)+t(360,277,'12  →  8',23,ink,'end')+rule('M0 297H360')+
      path('M3 326l7 7 15-17',accent,3)+t(39,334,'交易成功    急救包 +1',20,accent)+
      tag(0,358,210,'再次购买')
    return spread('军需商店','罗德岛军需商人    /    原型旅程','物资交易          Esc    离开',main,side,2)
  }
  function archive() {
    const lines=['撤离前我们在霜叶村屋二楼阁楼留了一个','加密保险箱，里面封存着防弹衣与弹药，',
      '密码是「0417」。','此外，医院地下避难所的密码记录留在村屋里。']
    const main=t(0,38,'北境侦察日志',31,ink)+t(600,38,'#04',32,accent,'end')+rule('M0 64H600')+
      lines.map((line,i)=>group(0,119+54*i+(i===3?22:0),t(3,0,pad(i+1),16,dim)+
        t(48,0,line,22,i===2?accent:ink)+rule('M44 14H600',.28))).join('')+
      ticks(0,366,602)
    const side=scene('backgrounds/bg_base_2f',366,174)+t(12,162,'办事处 2F   /   加密情报终端',18,light)+
      t(0,225,'村屋阁楼保险箱',22)+repeat(4,i=>group(i*95,249,
        path('M0 0H78V69H0Z',dim,1,shade)+center(39,49,'0417'[i],36,accent)))+
      icon(0,18,368,.85)+t(51,375,'已自动记录密码至地图情报',19,accent)
    return spread('情报档案','撤离记录    /    原型旅程','北境侦察队          Esc    合上',main,side,5)
  }
  function journey() {
    const main=t(3,28,'当前目标',19,dim)+t(2,94,'回家上床休息',40,accent)+
      rule('M0 128H600M0 304H600')+
      icon(4,22,174)+t(62,182,'树林',24)+t(591,182,'第 1 天    22:40',23,ink,'end')+
      icon(0,22,259)+t(62,266,'家',24)+t(591,266,'守林人木屋',23,ink,'end')+
      tag(0,346,264,'Tab  或  I     ›     存档',false)+tag(301,346,280,'Esc     ›     存档管理',false)
    const side=scene('firstNight/woods',364,216)+t(12,204,'当前位置    /    树林',18,light)+
      group(0,236,scene('firstNight/cabin_room_v2',364,155)+t(12,143,'家    /    守林人木屋',18,light))
    return spread('旅程信息','第一夜    /    霜叶','F1   /   Esc    关闭',main,side,0)
  }
  function story() {
    if(n===4) return shop()
    if(n===5) return archive()
    if(n===6) return journey()
    const file=['backgrounds/bg_base_2f','backgrounds/bg_base_1f','backgrounds/bg_house','backgrounds/bg_white_yard'][n]
    const location=['办事处 2F','办事处 1F','霜叶村屋阁楼','白线编组场'][n]
    const title=['战术制作台','任务公告板','保险箱','停驶的电车'][n]
    const item=['ui/medicine','ui/field-pack','ui/protective_vest','ui/cenmao.webp'][n]
    const side=scene(file,366,184)+t(12,172,location,18,light)+
      (s===3?wheel(181,271,86):dot(181,267,72,shade,dim))+
      art(item,113,198,136)+center(182,387,['战地急救包','罗德岛办事处','阁楼密码箱','岑铆'][n],23,accent)
    let main=t(0,37,['制作    /    医疗','医院地下的求救信号','输入四位密码','岑铆'][n],29,accent)+rule('M0 61H602')
    if(n===0) {
      main+=art(assets[11],4,105,98)+t(127,142,'废金属材料',24)+t(128,183,'持有 8    /    消耗 3',19,dim)+
        path('M326 157H416m-15-15 15 15-15 15',accent,3)+art(assets[1],456,101,115)+
        t(4,267,'战地急救包  × 1      恢复 45 点生命',22)+
        tag(0,342,248,'确认制作')+tag(270,342,208,'高爆手榴弹',false)
    }
    if(n===1)main+=['我们截获了来自医院地下的求救频段。','先去二楼的终端查阅撤离记录，','找到村屋保险箱的密码。','务必带回罗德岛加密黑匣子。'].map((line,i)=>t(4,120+i*54,line,23)).join('')+
      tag(0,348,212,'追踪任务')+t(594,375,'01    /    03',19,dim,'end')
    if(n===2)main+=repeat(4,i=>group(19+i*147,112,
      (s===3?wheel(52,59,64):path('M0 0H104V118H0Z',i===3?accent:dim,i===3?3:1,shade))+
      center(52,78,['0','4','1','_'][i],49,i===3?accent:ink)))+
      t(10,298,'线索   /   办事处 2F 撤离记录',20,dim)+
      tag(0,346,205,'确认解锁')+tag(230,346,197,'退格删除',false)
    if(n===3)main+=t(0,120,'“你听，那是打票机的声音。',24)+
      t(0,165,'停运这么久了，怎么还在往医院发车？”',24)+
      ['翻看装卸工单的背面','问起医院的方向','稍后再来'].map((v,i)=>tag(0,227+i*60,558,pad(i+1)+'     '+v,i===0)).join('')
    return spread(title,location+'    /    原型旅程','确认   Enter          返回   Esc',main,side,[2,5,0,3][n])
  }
  const background=box(0,0,1280,720,'#08131c',0,s===4?.84:.65)
  const base=s===0?surface(37,29,1206,662):s===4?repeat(12,i=>rule(`M0 ${640-i*11}Q220 ${390-i*13} 470 ${624-i*9}T918 ${594-i*12}T1280 ${394-i*14}`,.11)):surface(48,32,1184,109)
  return '<g stroke-linejoin="round" stroke-linecap="round">'+defs+background+base+
    [bag,journal,atlas,story][id-13]()+'</g>'
}
