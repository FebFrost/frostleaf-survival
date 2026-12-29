// SVG studies for the lab. The scene (including the outpost storyboard) stays visible below.
const menu = ['开始新旅程','继续第一夜','读取存档','原型旅程与白线','游戏设置'];
const pause = ['继续探索','存档管理','游戏设置','返回标题界面'];
const channels = ['主音量','音效与环境','背景音乐'];
const bindings = [
  ['向上','W'],['向下','S'],['向左','A'],['向右','D'],['疾跑','Shift'],['跳跃','Space'],
  ['下落辅助','C'],['交互','E'],['装弹','R'],['武器 1','1'],['武器 2','2'],['武器 3','3'],
  ['武器 4','4'],['手电','F'],['换装','V'],['背包 / 存档','I'],['地图','M'],
];
const glyphs = [
  'M3 20 9 4 15 20M6 13H12M9 4 21 9 11 10M2 20H22',
  'M6 3 20 12 6 21Z',
  'M2 6H10L12 9H22L19 20H3ZM5 6V3H19V9M7 13H15',
  'M6 3 3 21M18 3 21 21M7 5H17M6 10H18M5 15H19M3 20H21',
  'M3 5H8M12 5H21M3 12H14M18 12H21M3 19H6M10 19H21M8 2V8H12V2ZM14 9V15H18V9ZM6 16V22H10V16Z',
  'M10 4 2 12 10 20M3 12H16Q21 12 21 7V4',
  'M3 12H21M12 3V21M5 5 19 19M19 5 5 19M7 3 5 5 3 7M17 21 19 19 21 17',
  'M2 9H7L13 4V20L7 15H2ZM17 8Q21 12 17 16M20 4Q27 12 20 20',
  'M2 4H22V20H2ZM6 8H7M11 8H12M16 8H17M6 12H7M11 12H12M16 12H17M8 16H16',
];
const ink='#2c302b', paper='#efe2bd', snow='#effbff', ice='#a5ddeb', navy='#133446',
  amber='#ffce78', olive='#212a23', brass='#efbe78', hide='#36251e', mint='#dcfff2', pine='#123a39';

const repeat=(n:number,fn:(i:number)=>string)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const g=(x:number,y:number,body:string,extra='')=>`<g transform="translate(${x} ${y}) ${extra}">${body}</g>`;
const rect=(x:number,y:number,w:number,h:number,c:string,r=0,a=1)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" rx="${r}" opacity="${a}"/>`;
const path=(d:string,c:string,s='none',w=1,a=1)=>`<path d="${d}" fill="${c}" stroke="${s}" stroke-width="${w}" opacity="${a}" stroke-linejoin="round" stroke-linecap="round"/>`;
const line=(d:string,c:string,w=1,a=1)=>path(d,'none',c,w,a);
const dot=(x:number,y:number,r:number,c:string,s='none',w=1)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${s}" stroke-width="${w}"/>`;
const text=(x:number,y:number,t:string|number,size:number,c:string,b=700,align='start',mono=false)=>`<text x="${x}" y="${y}" fill="${c}" font-size="${size}" font-weight="${b}" text-anchor="${align}"${mono?' font-family="monospace"':''}>${t}</text>`;
const code=(x:number,y:number,t:string,c:string,s=13,align='start')=>text(x,y,t,s,c,600,align,true);
const icon=(i:number,x:number,y:number,c:string,k=1)=>g(x,y,line(glyphs[i],c,1.9),`scale(${k})`);
const art=(src:string,x:number,y:number,w:number,h:number)=>`<image href="./assets/${src}" xlink:href="./assets/${src}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/>`;
const px=(x:number,y:number,d:number,r:number)=>[x+r*Math.cos(d*Math.PI/180),y+r*Math.sin(d*Math.PI/180)];
const ticks=(x:number,y:number,n:number,r:number,c:string,from=-135,span=270)=>repeat(n,i=>g(x,y,line(`M0 -${r}v${i%5?6:14}`,c,i%5?1:2),`rotate(${from+span*i/(n-1)})`));
const ruler=(x:number,y:number,n:number,step:number,c:string)=>g(x,y,repeat(n,i=>line(`M${i*step} 0v${i%5?5:13}`,c,i%5?1:2)));
const screw=(x:number,y:number)=>dot(x,y,6,'#211d18','#aa885b')+dot(x,y,4,'#9a815c')+line(`M${x-2} ${y+2}l4 -4`,'#392b1a',2);
const seal=(x:number,y:number,label:string)=>g(x,y,dot(0,0,42,'none','#9f422d',3)+dot(0,0,37,'none','#9f422d')+
  code(0,-18,'N / 04','#9f422d',11,'middle')+text(0,8,label,18,'#9f422d',900,'middle')+code(0,26,'*  01  *','#9f422d',10,'middle'),'rotate(-13)');
const contour=(x:number,y:number)=>g(x,y,repeat(15,i=>g(0,0,line('M-198 16C-158 -67 -69 -28 -33 -104S127 -179 135 -78S238 16 114 110S30 81 -95 113S-236 94 -198 16Z',mint,1,.26),`scale(${.25+i*.12})`)));
const punch=(x:number,y:number,n:number)=>repeat(n,i=>dot(x,y+i*43,6,'#514b3c','#fcf2cc',2)+line(`M${x-18} ${y+i*43}h18`,'#827864',4));
const iceSlab=(x:number,y:number,w:number,h:number,c:string,border:string)=>g(x,y,path(`M0 ${h}L20 0H${w-18}L${w} 15L${w-13} ${h-8}L${w-40} ${h}Z`,c,border,1.3,.96)+path(`M21 1H${w-20}L${w*.6} 8L8 ${h-6}Z`,'#ffffff','none',0,.12));
const machine=(x:number,y:number,w:number,h:number,fill:string)=>g(x,y,
  rect(3,9,w,h,'#090e0c',21,.85)+rect(0,0,w,h,'#8b9175',20)+rect(2,3,w-4,h-6,fill,18)+
  line(`M20 10H${w-20}M20 ${h-10}H${w-20}`,'#d2d6ad',1,.3)+
  screw(18,18)+screw(w-18,18)+screw(18,h-18)+screw(w-18,h-18));
const dial=(x:number,y:number,r:number,degree:number,metal:string,c:string)=>g(x,y,
  dot(0,4,r+8,'#171611','#776649',2)+dot(0,0,r,metal,'#19160e',4)+ticks(0,0,51,r-6,c)+
  dot(0,0,r*.61,'#322b20',c,2)+dot(0,0,r*.51,metal)+
  g(0,0,line(`M0 -${r*.22}V-${r*.77}`,c,5),'rotate('+degree+')'));
const routeNode=(x:number,y:number,on:boolean)=>dot(x,y,on?13:8,pine,mint,2)+dot(x,y,on?7:3,on?'#ffe386':mint);

export function renderMenus(id:number, style:string, state:number, prefix:string):string {
  if (id<1 || id>3 || !/^[A-E]$/.test(style)) return '';
  const title=id===1, setup=id===3;
  const selected=title?[0,2,0,4][state]:state;
  const empty=title && state===2;
  const items=title?menu:pause;
  const label=(i:number)=>empty && i===1?'继续（无存档）':items[i];
  const symbol=(i:number)=>title?i:[1,2,4,5][i];
  const rows=(draw:(i:number,on:boolean,c:string)=>string)=>repeat(items.length,i=>
    `<g opacity="${empty && (i===1 || i===2) ? .53 : 1}">${draw(i,i===selected,label(i))}</g>`);
  const url=(key:string)=>`url(#${prefix}${key})`;
  const grad=(key:string,a:string,b:string,vertical=true)=>`<linearGradient id="${prefix}${key}" x2="${vertical?0:1}" y2="${vertical?1:0}"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const defs=`<defs>
    ${grad('Alloy','#846043','#39251e')}${grad('Knurl','#efd294','#744222')}${grad('Radio','#50594a','#282f27')}
    ${grad('Glass','#35627a','#122e42')}${grad('Sheet','#f3e8c9','#d7c59c')}
    <linearGradient id="${prefix}Mist"><stop stop-color="#091e29" stop-opacity=".9"/><stop offset="1" stop-color="#0c2734" stop-opacity="0"/></linearGradient>
    <pattern id="${prefix}Fibres" width="31" height="23" patternUnits="userSpaceOnUse">${line('M1 4l10 -1m5 7h13M4 16l5 2m13 2h2',ink,.7,.18)+dot(14,8,.6,'#ab9665')}</pattern>
    <pattern id="${prefix}Holes" width="9" height="9" patternUnits="userSpaceOnUse">${dot(4,5,2.6,'#82856c')+dot(4,4,2.6,'#121a12')}</pattern>
    <pattern id="${prefix}Dots" width="4" height="4" patternUnits="userSpaceOnUse">${dot(2,2,.65,amber)}</pattern>
  </defs>`;
  const veil=rect(0,0,1280,720,'#0b1b23',0,title ? .19 : .55)+
    (title?rect(0,0,1030,720,url('Mist')):'');
  const metal=url('Knurl');
  const radio=url('Radio');
  const stamp=title?'第一夜':'暂停';
  const heading=title?'霜叶':'游戏暂停';
  const profile=empty?'暂无存档':title?'档案 01  ·  霜叶':'守林人木屋  ·  第 1 日  17:42';
  let body='';
  if (!setup && style==='A') {
    const sheet=title?'M0 12L35 0H412L429 18L424 188L430 196L424 396L431 408V604L391 624L245 619L230 625L0 617Z':
      'M0 0H537L582 39V229Q555 242 582 256V428L470 436L449 431L0 439V246Q24 232 0 221Z';
    body=g(title?64:344,title?46:142,
      g(8,10,path(sheet,'#5e4933'))+path(sheet,url('Sheet'))+path(sheet,url('Fibres'))+
      punch(17,40,title?13:9)+code(48,37,title?'NORTH   /   04     ·     FIELD FILE':'LINE  04     /     17:42',ink)+
      (title?
        text(47,112,heading,67,ink,950)+text(204,85,'北境末日求生',18,ink)+code(205,110,'FROSTLEAF',ink,16)+
        art('backgrounds/bg_outpost.png',49,137,338,75)+rect(49,137,338,75,'#b3905b',0,.29)+
        seal(364,77,stamp)+code(50,582,'N° 001    ──────',ink)+text(248,583,profile,15,ink):
        text(45,95,heading,42,ink,900)+seal(509,65,stamp)+
        art('ui/frostleaf_portrait.png',43,136,145,145)+text(44,317,'霜叶',25,ink)+text(44,352,'守林人木屋',18,ink)+code(44,382,'D1  /  17:42',ink,15)+line('M212 116V411','#98876b'))+
      rows((i,on,t)=>g(title?43:232,(title?235:137)+i*64,
        (on?path(`M0 3L${title?346:293} 0l18 24 -18 26L2 53L6 41Z`,ink):line(`M0 53h${title?356:307}`,'#8f836b'))+
        icon(symbol(i),13,14,on?paper:ink)+text(56,34,t,22,on?paper:ink)+
        (i===0&&title?text(223,33,'第一夜',17,on?paper:ink):'')+
        code(title?316:266,33,on?'>>':String(i+1).padStart(2,'0'),on?paper:ink,15))),'rotate(-1 200 280)');
  }
  if (!setup && style==='B') {
    if(title){
      body=path('M0 0H428L207 334 71 402 154 220Z',ice,'none',0,.14)+
        path('M42 615L170 19 69 282Z',ice,'none',0,.4)+
        g(127,85,icon(6,0,-11,ice,1.4)+code(50,12,'FROSTLEAF   /   SURVIVAL',ice,17)+
          text(-6,105,heading,87,snow,900)+text(204,87,'北境末日求生',23,snow)+
          line('M4 134H319L346 116',ice,2)+text(4,171,'第一夜',29,snow))+
        rows((i,on,t)=>g(103+i*22,288+i*65,
          iceSlab(0,0,on?374:320,55,on?snow:url('Glass'),ice)+icon(symbol(i),31,15,on?navy:snow)+
          text(78,36,t,22,on?navy:snow)+
          (on?path('M330 13L348 27 325 41Z',navy):line('M280 37L300 15',ice))))+
        text(205,655,profile,16,snow);
    } else {
      body=path('M189 358L547 86 640 169 729 94 1091 357 682 579 643 639 551 548Z',navy,ice,1,.63)+
        path('M189 358L547 86 440 305Z M1091 357L729 94 840 305Z M551 548L643 639 640 460Z',ice,'none',0,.22)+
        text(640,240,heading,42,snow,900,'middle')+text(640,275,profile,18,ice,600,'middle')+
        rows((i,on,t)=>g([302,657,331,652][i],i<2?320:415,
          iceSlab(0,0,318,77,on?snow:url('Glass'),ice)+icon(symbol(i),34,23,on?navy:ice,1.25)+
          text(88,48,t,24,on?navy:snow)+path('M272 27L282 37 272 47 262 37Z',on?navy:'none',on?navy:ice)))+
        text(640,554,'Esc    /    继续',16,snow,600,'middle');
    }
  }
  if (!setup && style==='C') {
    if(title){
      body=text(64,115,heading,76,snow,950)+code(70,154,'F R O S T L E A F',amber,21)+text(256,108,'北境末日求生',25,snow)+
        g(59,395,machine(0,0,1160,260,radio)+
          rect(35,35,270,188,olive,8)+rect(35,35,270,188,url('Dots'),8,.17)+
          code(55,67,'CH. 0'+(selected+1)+'    //   04',amber,17)+text(54,125,'第一夜',42,amber,900)+
          ruler(52,148,39,6,amber)+text(54,196,profile,17,amber)+
          rows((i,on,t)=>g(336+i%3*261,35+Math.floor(i/3)*103,
            rect(0,6,243,81,'#151a16',8)+rect(1,0,241,78,on?amber:'#434c40',6)+
            line('M12 4H231',on?paper:'#a4aa94',2)+icon(symbol(i),17,24,on?olive:snow,1.1)+
            text(56,48,t,21,on?olive:snow)+dot(225,15,5,on?olive:'#161e17')))+
          rect(859,144,117,74,url('Holes'),9)+dial(1052,181,40,selected*58-118,radio,amber));
    } else {
      body=g(415,69,machine(0,0,450,580,radio)+rect(36,35,378,132,olive,8)+rect(36,35,378,132,url('Dots'),8,.16)+
        text(56,91,heading,36,amber)+text(56,133,profile,17,amber)+icon(6,341,62,amber,2)+
        ruler(40,187,62,6,'#c4c5a9')+rect(42+state*90,181,32,21,amber,4)+
        rows((i,on,t)=>g(39,222+i*69,
          rect(0,0,370,56,on?'#151f19':'#31392e',6)+icon(symbol(i),19,15,on?amber:paper)+
          text(65,36,t,22,on?amber:paper)+rect(286,15,66,26,'#131a13',13)+
          rect(on?319:289,13,30,30,on?amber:'#828973',6)))+
        rect(41,512,226,38,url('Holes'),6)+code(303,539,'ESC',amber,18));
    }
  }
  if (!setup && style==='D') {
    const wheel=(x:number,y:number,r:number)=>g(x,y,
      dot(0,0,r+16,hide,metal,6)+dot(0,0,r,url('Alloy'),brass,2)+ticks(0,0,81,r-6,brass,-180,360)+
      dot(0,0,r-28,hide,metal,5)+repeat(8,i=>g(0,0,screw(0,-r-8),`rotate(${i*45})`)));
    if(title){
      body=wheel(185,368,148)+g(185,368,
        code(0,-61,'FROSTLEAF',brass,16,'middle')+text(0,9,heading,55,paper,950,'middle')+
        text(0,45,'北境末日求生',17,paper,700,'middle')+text(0,83,'第一夜',22,brass,800,'middle'))+
        rows((i,on,t)=>{
          const angle=i*24-48;
          const [x,y]=px(185,368,angle,282);
          return g(185,368,line('M167 0H280',on?brass:'#8a6a4e',on?9:4)+dot(176,0,8,on?brass:hide,brass,2),`rotate(${angle})`)+
            g(x-22,y-32,path('M0 32L21 0H287L301 13V51L288 64H21Z',on?metal:url('Alloy'),brass,1.6)+
              icon(symbol(i),28,19,on?hide:paper)+text(74,40,t,23,on?hide:paper)+screw(281,32));
        })+text(64,658,profile,17,paper);
    } else {
      body=wheel(640,359,172)+g(640,359,
        icon(6,-24,-101,brass,2)+text(0,-4,heading,35,paper,900,'middle')+
        text(0,37,'守林人木屋',19,brass,600,'middle')+code(0,78,'D1   17:42',paper,18,'middle'))+
        rows((i,on,t)=>{
          const x=i%2?844:143, y=i<2?208:421;
          return line(`M${x+140} ${y+43}H${i%2?815:465}`,brass,6)+
            g(x,y,rect(0,0,293,89,on?metal:url('Alloy'),44)+dot(45,45,31,hide,brass,2)+
              icon(symbol(i),30,30,brass,1.24)+text(95,53,t,23,on?hide:paper)+screw(269,45));
        });
    }
  }
  if (!setup && style==='E') {
    const pts=title?[[122,338],[278,440],[483,412],[683,510],[938,395]]:
      [[278,376],[510,441],[741,340],[979,399]];
    body=rect(0,0,1280,720,pine,0,.29)+contour(895,330)+
      ruler(60,39,117,10,mint)+line('M60 39V660H1220',mint,1,.7)+
      g(title?105:444,142,code(0,-36,'N  67° 24′     E  042° 18′',mint,17)+
        text(0,42,heading,title?72:54,snow,900)+
        text(0,87,title?'北境末日求生   /   第一夜':profile,24,mint))+
      line('M'+pts.map(pt=>pt.join(' ')).join('L'),pine,7)+line('M'+pts.map(pt=>pt.join(' ')).join('L'),mint,2)+
      rows((i,on,t)=>{
        const [x,y]=pts[i];
        return g(x,y,routeNode(0,0,on)+line('M0 14V35H24',mint,1.5)+
          (on?rect(20,17,t.length*24+60,44,mint,22):'')+
          icon(symbol(i),31,26,on?pine:snow)+
          `<g ${on?'':'stroke="#102f31" stroke-width="5" paint-order="stroke"'}>`+
          text(64,47,t,22,on?pine:snow,800)+'</g>');
      })+text(84,634,title?profile:'Esc  继续',17,mint);
  }
  if (setup) {
    const a=style==='A', b=style==='B', c=style==='C', d=style==='D', e=style==='E';
    const fg=a?ink:b?snow:c?amber:d?paper:mint;
    const accent=a?'#944025':b?ice:c?amber:d?brass:'#ffe499';
    const base=a?paper:b?navy:c?olive:d?hide:pine;
    const panel=a?
      g(128,42,path('M0 16L36 0H481L518 21L543 3H996L1022 26V617L994 629L538 618L511 634L471 616L209 630L8 625Z',url('Sheet'))+
        path('M9 16H1003V612H9Z',url('Fibres'))+line('M498 21L499 608M526 21L527 608','#978871',2)+
        punch(514,46,14)+seal(918,73,'巡线')+art('ui/frostleaf_portrait.png',38,37,74,74)):
      b?iceSlab(101,67,450,583,url('Glass'),ice)+iceSlab(577,91,597,530,url('Glass'),snow)+
        path('M78 560L99 204 148 53 83 193Z M571 84L571 431 527 560Z M1178 98L1200 338 1147 620Z',ice,'none',0,.59):
      c?machine(83,57,1114,606,radio)+rect(116,91,1048,90,olive,8)+rect(116,91,1048,90,url('Dots'),8,.15)+
        rect(123,214,179,384,url('Holes'),11)+dial(211,406,69,state?62:-60,radio,amber):
      d?g(108,50,rect(0,0,1064,620,hide,48)+rect(0,0,1064,620,url('Fibres'),48)+
        `<rect x="15" y="15" width="1034" height="590" rx="39" fill="none" stroke="${brass}" stroke-width="2" stroke-dasharray="6 5"/>`+
        repeat(9,i=>screw(52+120*i,30)+screw(52+120*i,590))+line('M338 48V564',brass,4)+
        dial(175,298,109,state?45:-45,metal,paper)+icon(state?8:7,151,274,hide,2)):
      rect(0,0,1280,720,'#082f35',0,.68)+contour(168,394)+ruler(80,56,113,10,mint)+
        line('M81 56V646H1200M405 111V615',mint,1.2,.67);
    const left=a?178:b?163:c?337:d?484:442;
    const right=a?699:b?628:c?766:d?829:862;
    const top=a?204:b?188:c?227:d?209:179;
    const width=a?384:b?326:c?331:d?288:314;
    const banner=a?text(264,126,'游戏设置',40,fg):b?text(162,138,'游戏设置',37,fg):
      c?text(145,150,'游戏设置',38,fg)+ruler(416,116,54,10,amber)+line(`M${state?821:525} 117v44`,amber,4)+code(1012,149,'FM  04',amber,20):
      d?text(189,185,'游戏设置',40,fg)+text(283,520,state?'键位':'声音',27,brass,800,'middle'):
      text(119,187,'游戏设置',46,fg)+code(120,229,'N  67° 24′   /   04',mint,16)+
        line('M136 272V428',mint)+repeat(2,i=>routeNode(136,300+103*i,i===(state?1:0))+text(170,310+103*i,i?'键位':'声音',25,fg));
    const section=(x:number,y:number,i:number)=>g(x,y,icon(7+i,0,-20,accent)+
      text(38,0,i?'键位':'声音',23,fg)+line('M0 16H159',accent,2)+
      ((state>0)===!!i?path('M169 6L182 16 169 26Z',accent):''));
    const tabs=a?section(left,181,0)+section(right,181,1):
      b?section(left,181,0)+section(right,153,1):
      c?text(213,276,state?'键位':'声音',23,fg,800,'middle')+code(213,538,state?'CH 02':'CH 01',amber,18,'middle'):
      d?section(left,164,0)+section(right,164,1):'';
    let content='';
    if(!state){
      const values=[86,72,45];
      content=repeat(3,i=>{
        const v=values[i], z=v/100;
        if(a){
          const x=left,y=245+i*91;
          return g(x,y,text(0,0,channels[i],21,ink)+code(366,0,v+'%',ink,20,'end')+
            ruler(2,30,41,9,ink)+line(`M1 28h${360*z}`,accent,5)+path(`M${360*z-7} 13h14l-7 12Z`,accent));
        }
        if(b) return g(159+117*i,228,
          path('M0 204L16 0 66 15 52 219Z','#0b2a40',ice)+
          path(`M6 199L${6+z*15} ${199-190*z}l39 10L48 210Z`,ice)+
          code(28,253,v+'%',snow,21,'middle')+text(29,296,channels[i],18,snow,700,'middle'));
        if(c) return g(left,top+i*96,
          text(0,8,channels[i],20,paper)+rect(125,-25,567,57,olive,5)+
          repeat(36,k=>rect(139+k*15,-14,10,32,k<36*z?amber:'#4b5545',1))+
          code(792,12,v+'%',amber,25,'end')+ruler(140,33,36,15,paper));
        if(d) return g(581+215*i,313,dial(0,0,83,270*z-135,metal,brass)+
          text(0,125,channels[i],20,paper,700,'middle')+code(0,164,v+'%',brass,23,'middle'));
        const y=214+i*104;
        return text(453,y,channels[i],21,mint)+line(`M590 ${y-6}H1100`,ice,1)+ruler(590,y,51,10,mint)+
          line(`M590 ${y-6}h${500*z}`,accent,4)+routeNode(590+500*z,y-6,true)+code(1185,y+3,v+'%',fg,23,'end');
      });
      if(a||b){
        content+=g(right,a?259:242,
          code(0,0,'04    /    STEREO',accent,16)+
          repeat(58,i=>{const h=5+Math.abs(Math.sin(i*.24)*Math.cos(i*.71))*49;return line(`M${4+i*6.7} ${82-h}v${2*h}`,fg,3);})+
          text(0,196,'左键攻击　右键瞄准',19,fg)+text(0,235,'滚轮切换武器　Tab 背包',18,fg));
      }
      const mx=a?left:b?right:c?left:d?531:left, my=a?552:b?559:c?548:d?553:543;
      content+=g(mx,my,icon(7,0,-20,fg)+text(37,0,'静音',19,fg)+
        rect(92,-20,53,24,a?'#998e72':'#101e1c',12)+dot(105,-8,9,fg)+
        icon(1,194,-20,fg)+text(226,0,'试听音效',19,fg));
      if(c||d||e) content+=text(c?1092:d?1092:1190,my,'滚轮切换武器',17,fg,600,'end');
    } else {
      const rowY=a?228:b?224:c?231:d?218:181;
      const gap=a?34:b?34:c?35:d?36:39;
      content=bindings.map(([name,key],i)=>{
        const active=i===7, j=i%9, chosen=active && state===3;
        const x=i<9?left:right, y=rowY+j*gap;
        const color=chosen?(a?'#a13921':'#ffb799'):active?accent:fg;
        const value=active&&state===2?'…':chosen?'M':key;
        const mark=a?line(`M0 10H${width}`,'#988b71',1,.62):
          b?path(`M0 8H${width}l-13 3H0Z`,ice,'none',0,.38):
          c?dot(3,-6,4,active?amber:olive,'#827f69'):
          d?line(`M2 10H${width}`,brass,1,.35):routeNode(0,-6,active);
        return g(x,y, (active?rect(-10,-24,width+18,32,a?'#d5bd8a':c?olive:'#082629',3,.92):'')+mark+
          text(c||e?21:4,0,name,18,color,active?900:600)+
          rect(width-80,-22,78,28,active?color:base,c?3:d?13:4,active?1:.86)+
          code(width-41,-2,value,active?base:fg,17,'middle'));
      }).join('');
      content+=g(right,rowY+8*gap,icon(5,0,-19,accent,.9)+text(34,0,'恢复默认键位',17,fg));
      const status=['','交互　按 E','交互　请按下新键','M 已用于地图，请换一个键'][state];
      const sy=a?566:b?554:c?557:d?560:567;
      content+=g(left,sy,text(0,0,status,19,state===3?(a?'#9a3021':'#ffb99a'):fg,800)+
        (state>1?text(right-left,0,'Esc  取消',17,fg):''));
    }
    const footerY=a?625:b?597:c?617:d?614:632;
    body=panel+banner+tabs+content+text(a?1092:b?1114:c?1144:d?1100:1178,footerY,'Esc  返回',17,fg,700,'end');
  }
  return defs+veil+body;
}
