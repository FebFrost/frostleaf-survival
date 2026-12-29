// Coordinates are in the 1280 × 720 scene. Every surface and label is local to one preview.
const ink = '#322f2a', paper = '#fff1cf', rust = '#974433', ice = '#eafaff', navy = '#18384b';
const amber = '#ffda8c', moss = '#202b25', brass = '#efbc78', hide = '#342320', white = '#fcfffa';
const repeat = (n:number, render:(i:number)=>string) => Array.from({length:n},(_,i)=>render(i)).join('');
const path = (d:string, fill:string, stroke='none', w=1, extra='') =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" ${extra}/>`;
const line = (d:string, stroke:string, w=1, extra='') => path(d,'none',stroke,w,extra);
const dot = (x:number,y:number,r:number,fill:string,stroke='none',w=1) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
const box = (x:number,y:number,w:number,h:number,r:number,c:string,b='none',s=1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" stroke="${b}" stroke-width="${s}"/>`;
const at = (x:number,y:number,body:string,angle=0) => `<g transform="translate(${x} ${y}) rotate(${angle})">${body}</g>`;
const fade = (a:number,body:string) => `<g opacity="${a}">${body}</g>`;
const text = (x:number,y:number,s:string,n:number,c:string,anchor='middle',mono=false,outline='') =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${n}" font-weight="700" fill="${c}"${mono?' font-family="Consolas,monospace"':''}${outline?' stroke="'+outline+'" stroke-width="4" paint-order="stroke"':''}>${s}</text>`;
const art = (key:string,x:number,y:number,w:number,h=w) => {
  const url = './assets/'+key+'.png';
  return `<image x="${x-w/2}" y="${y-h/2}" width="${w}" height="${h}" href="${url}" xlink:href="${url}" preserveAspectRatio="xMidYMid meet"/>`;
};
const rule = (x:number,y:number,n:number,step:number,c:string) =>
  line(repeat(n,i=>'M'+(x+i*step)+' '+y+'v'+(i%5 ? 4 : 9)),c,1.4);
const rivet = (x:number,y:number) => at(x,y,dot(0,1,5,'#1f1917')+dot(0,0,4,brass,'#895c36')+line('M-2 2L2 -2',hide,1.5));
const ticks = (x:number,y:number,r:number,c:string,n=36) => at(x,y,repeat(n,i=>
  line('M0 -'+r+'v'+(i%3 ? 4:8),c,i%3?1:2,`transform="rotate(${360*i/n})"`)));
const corner = (r:number,c:string) => repeat(4,i=>line(`M${r-14} -${r}h14v14`,c,3,`transform="rotate(${90*i})"`));
const terrain = (x:number,y:number) => fade(.56,at(x,y,repeat(6,i=>
  line('M-80 8Q-78 -30 -34 -31T22 -45Q74 -54 78 -4T44 39Q14 27 -25 48T-80 8Z',white,1.3,
    `transform="scale(${1-i*.135}) rotate(${i*7})"`))));
const seal = (x:number,y:number,label:string) => at(x,y,
  dot(0,0,25,'none',rust,2)+dot(0,0,21,'none',rust)+line('M-15 -10H15M-15 10H15',rust,1.5)
  +text(0,5,label,15,rust)+path('M0 -19L4 -15L0 -12L-4 -15ZM0 19L4 15L0 12L-4 15Z',rust),-13);
const dial = (x:number,y:number,r:number) => at(x,y,
  dot(0,3,r+2,hide)+dot(0,0,r,hide,brass,3)+dot(0,0,r-4,'#593630','#956345',2)
  +ticks(0,0,r-5,brass)+dot(0,0,r-13,'#2a211f','#c68952',1.5)
  +path(`M-5 -${r+1}h10l-5 9Z`,paper));
const led = (x:number,y:number,count:number,lit:number) => at(x,y,repeat(count,i=>
  box(i*7,0,4,11,1,i<lit ? amber : '#4a5143')));
const switcher = (x:number,y:number) => at(x,y,box(-9,-20,18,40,7,'#151e1a','#77816c',1.5)
  +box(-11,-15,22,18,3,'#67705c','#111b17',2)+line('M-7 -11H7M-7 -7H7M-7 -3H7','#c8ca9e',1.5));
const fold = (x:number,y:number) => at(x,y,path('M0 0h22L0 20Z','#b18b5d')+line('M0 20V0H22',paper,2));

function materials(prefix:string) {
  const url = (k:string) => 'url(#'+prefix+k+')';
  const gradient = (id:string,colors:string[]) =>
    `<linearGradient id="${prefix+id}" x2="0" y2="1">${colors.map((c,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  const pattern = (id:string,size:number,body:string) =>
    `<pattern id="${prefix+id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse">${body}</pattern>`;
  const defs = '<defs>'
    +gradient('glass',['#f9ffff','#c7e6ef','#93bdd3'])
    +gradient('metal',['#777c63','#454e3e','#283329'])
    +gradient('copper',['#ffe4a4','#c78b52','#8d5433','#f2c68b'])
    +pattern('stock',37,box(0,0,37,37,0,'#efddb8')+fade(.17,line('M2 4l8 -1M15 9l2 1M22 23l14 -3M7 29l6 2M30 5l2 3M2 17l4 1','#72583d'))+fade(.34,line('M16 2l9 2M5 24l17 -4M20 30l12 3',white)))
    +pattern('dots',5,box(0,0,5,5,0,moss)+dot(2,2,.85,'#424c39'))
    +pattern('leather',9,box(0,0,9,9,0,'#462e28')+line('M0 6L4 3L8 4M5 8L7 7','#573a31'))
    +'</defs>';
  return {defs, glass:url('glass'), stock:url('stock'), metal:url('metal'), screen:url('dots'), copper:url('copper'), leather:url('leather')};
}
type Paint = ReturnType<typeof materials>;

function lessonIcon(state:number,c:string) {
  if (state===0) return art('firstNight/range_disc',0,0,42);
  if (state===1) return dot(0,0,14,'none',c,2)+dot(0,0,4,c)
    +line('M0 -21V-9M0 9V21M-21 0H-9M9 0H21',c,2.5);
  if (state===2) return path('M0 19Q-22 14 -10 -7Q-9 1 -5 0Q1 -9 -3 -20Q12 -13 9 0L15 -5Q21 13 0 19Z',c)
    +path('M0 18Q-8 14 0 3Q10 15 0 18Z',hide);
  return line('M-23 6H23M-15 11H15M-6 16H6M-11 5A11 11 0 0 1 11 5M0 -19V-13M-15 -14L-11 -9M15 -14L11 -9M18 0L23 -2M-18 0L-23 -2',c,2.6);
}

// Split the receipt and lesson into separate rows, so a pickup never replaces the next action.
function message(v:string,s:number,p:Paint) {
  const title = ['远靶射击','装填手枪','壁炉已点燃','第一夜完成'][s];
  const cue = ['瞄准远靶后点左键 (6/13)','按 R 装填手枪 (5/13)','靠近炉火回暖 (11/13)','天亮了 · 自由探索 (13/13)'][s];
  const icon = (x:number,y:number,c:string) => at(x,y,lessonIcon(s,c));
  const gain = s===1;
  const name = gain ? '手枪弹' : '木材', source = gain ? '靶场补给' : '壁炉点火';
  const delta = gain ? '+8' : '−1';
  const badge = (x:number,y:number) => art(gain?'ui/ammo_45':'firstNight/firewood',x,y,58);
  const amount = (x:number,y:number,dark=false) => text(x,y,delta,32,dark ? (gain?'#90e9b1':'#ff9489') : (gain?'#11623d':'#a52b29'),'middle',true);
  let lesson='',receipt='';
  if (v==='A') {
    lesson = at(0,0,path('M-218 -37L200 -41L221 -20L218 37L86 35L74 39L-222 36L-218 15L-224 7L-218 -1Z',p.stock,ink,2)
      +repeat(5,i=>dot(-202,-26+i*13,3,ink))+line('M-188 -31V31M-103 -6H194','#9c8969',1.4)
      +seal(-147,0,s===3?'通过':'巡线')+fold(198,-40)
      +text(-100,-13,'N° 0'+(s+1),15,rust,'start',true)+text(-33,-12,title,17,rust,'start')
      +text(-100,21,cue,21,ink,'start'),-1);
    receipt = at(0,0,path('M-171 -31H145L172 -7V30H-170L-165 20L-173 14L-166 8L-172 2L-166 -4Z',p.stock,ink,2)
      +badge(-128,0)+text(-86,8,name,22,ink,'start')+line('M-5 -28V28',rust,1.5,'stroke-dasharray="3 4"')
      +amount(30,10)+text(105,6,source,17,rust)+fold(146,-31),1);
  } else if (v==='B') {
    lesson = fade(.68,path('M-212 -11L-90 -45L194 -25L153 34L-173 45Z','#608ba1',ice))
      +path('M-139 -30L-126 -42H160L129 -5H-151Z',navy,ice)
      +text(-105,-15,title,19,ice,'start')+line('M5 -22H125M116 -30L109 -15',ice,1.5)
      +fade(.95,path('M-155 -6H223L201 18L204 25L177 40H-149L-168 14Z',p.glass,white,2))
      +path('M-209 -12L-173 -47L-130 -12L-150 34L-186 41Z',p.glass,white,2)
      +path('M-209 -12L-188 7L-186 41Z','#709cb6')+icon(-171,-4,navy)+text(24,24,cue,21,navy);
    receipt = path('M-144 -24L92 -28L134 1L114 29H-153L-176 10Z',p.glass,white,2)
      +path('M91 -7L128 -37L171 -17L153 26L113 32Z',ice,white,2)+amount(131,9)
      +badge(-125,-2)+text(-82,8,name,22,navy,'start')+text(41,7,source,16,navy);
  } else if (v==='C') {
    lesson = box(-223,-42,446,84,15,p.metal,moss,3)+box(-179,-33,362,66,5,p.screen,'#101911',3)
      +switcher(-201,0)+text(-158,-9,title,17,amber,'start')+led(-42,-22,18,7+s*3)
      +text(147,-10,'0'+(s+1),16,amber,'middle',true)+text(2,20,cue,21,paper)
      +repeat(7,i=>box(197,-22+i*7,14,3,1,moss));
    receipt = box(-171,-32,342,64,7,p.metal,moss,3)+box(-163,-26,326,52,4,p.screen)
      +badge(-131,0)+text(-86,7,name,21,paper,'start')+text(36,6,source,16,amber)
      +line('M85 -19V19','#768776',2)+amount(124,10,true);
  } else if (v==='D') {
    lesson = path('M-153 -31H187L219 0L187 32H-165Z',p.leather,p.copper,4)
      +line('M-123 -24H181L207 0L181 25H-123',brass,1.2,'stroke-dasharray="4 5"')
      +dial(-167,0,49)+icon(-167,0,brass)+box(-49,-49,144,29,7,'#81462d',brass,2)
      +text(23,-28,title,18,paper)+text(28,9,cue,21,paper)+rivet(191,0);
    receipt = box(-143,-25,294,50,24,p.leather,p.copper,3)+dot(-134,0,34,hide,brass,3)
      +badge(-134,0)+text(-87,8,name,22,paper,'start')+text(32,6,source,16,brass)
      +dot(132,0,34,hide,p.copper,4)+amount(132,10,true);
  } else {
    lesson = terrain(-141,0)+line('M-221 34H205L224 13M-163 34V-25H-116',navy,5)
      +line('M-221 34H205L224 13M-163 34V-25H-116',white,2)+dot(-163,2,27,navy,white,2)
      +icon(-163,2,white)+text(-112,-12,title,18,white,'start',false,navy)
      +text(-110,19,cue,22,white,'start',false,navy)+rule(35,-24,29,6,white)+dot(205,34,5,white,navy,2);
    receipt = line('M-163 0H-94L-80 18H149',navy,5)+line('M-163 0H-94L-80 18H149',white,2)
      +dot(-130,0,30,white,navy,2)+badge(-130,0)+text(-78,7,name,22,white,'start',false,navy)
      +text(40,6,source,17,white,'middle',false,navy)+dot(131,-2,29,white,navy,2)+amount(131,8);
  }
  return at(640,480,'<g transform="scale(.9)">'+lesson+'</g>')+(s===1||s===2 ? at(640,396,'<g transform="scale(.88)">'+receipt+'</g>') : '');
}

// The pointer ends above the object, clear of the actor's head at (640,345).
function bubble(v:string,s:number,p:Paint) {
  const label=['木材','守林人木屋','前哨补给箱','战术制作台'][s];
  const automatic=s===0||s===2;
  const verb=['拾取','进入','拾取','制作'][s];
  const asset=['firstNight/firewood','firstNight/cabin','ui/scavenge_crate','props/workbench'][s];
  const image=(x:number,y:number,n:number)=>art(asset,x,y,n,n*.84);
  const key=(x:number,y:number,base:string,c:string)=>automatic
    ? at(x,y,box(-20,-12,40,26,7,base)+text(0,7,'自动',17,c))
    : at(x,y,box(-16,-14,32,31,5,base,c,2)
    +line('M-13 12H13',c,1.2)+text(0,8,'E',23,c,'middle',true));
  const tip= (x:number,y:number,c:string)=>at(x,y,path('M-10 -9L0 3L10 -9L0 -5Z',c,ink,1.5));
  let body='';
  if (v==='A') {
    // Folded inventory tag with its stub still attached to the twine.
    body = line('M-125 13Q-160 67 -50 89L-45 101',ink,5)+line('M-125 13Q-160 67 -50 89L-45 101',paper,2)
      +tip(-45,105,paper)+at(0,0,path('M-158 -8L-115 -53H135L143 -47L150 -54L156 -49L162 -54V47L153 41L146 48L134 43L-117 49L-158 14Z',p.stock,ink,2)
      +dot(-134,5,10,brass,rust,2)+dot(-134,5,5,ink)+line('M-47 -42V36',rust,1.6,'stroke-dasharray="3 4"')
      +image(-87,-4,70)+text(-29,-18,'Nº  0'+(s+1),14,rust,'start',true)+text(-33,22,label,23,ink,'start')
      +at(127,30,box(-31,-26,62,77,1,rust,ink)+key(0,-3,paper,ink)+text(0,39,verb,18,paper),6),-4);
  } else if (v==='B') {
    body = path('M-131 -57L59 -79L171 -25L82 13L-50 100L-45 32Z','#82aec8',ice,1.6,'opacity=".68"')
      +path('M-141 -36L-53 -66L-18 -13L-97 45L-154 16Z',p.glass,white,2)
      +path('M-65 -33L141 -48L119 -19L150 -18L126 19H-85Z',p.glass,white,2)
      +image(-106,-6,71)+text(28,-1,label,25,navy)
      +path('M-23 27H122L96 66H-8L-34 43Z',navy,ice,2)+key(8,45,ice,navy)
      +text(62,54,verb,21,white)+tip(-50,103,white);
  } else if (v==='C') {
    body = line('M-57 39V81H-45V99',moss,7)+line('M-57 39V81H-45V99',amber,2)+tip(-45,106,amber)
      +box(-164,-52,315,102,11,p.metal,moss,3)+box(-151,-39,200,75,4,p.screen,moss,3)
      +image(-116,0,59)+text(-14,5,label,21,paper)+led(-76,15,16,5+s*3)
      +rule(-75,-30,16,7,amber)+switcher(130,1)+box(64,-42,49,50,6,moss,ink,2)
      +key(88,-19,amber,moss)+text(89,33,verb,20,amber);
  } else if (v==='D') {
    body = line('M-46 32V86',hide,7)+line('M-46 32V86',brass,3)+dot(-46,90,6,hide,brass,2)+tip(-46,106,brass)
      +path('M-97 -39H99L141 0L100 40H-97Z',p.leather,p.copper,4)
      +line('M-72 -29H97M-72 29H97',brass,1.4,'stroke-dasharray="4 4"')
      +dial(-110,-3,64)+image(-110,-3,92)+text(23,9,label,23,paper)
      +at(131,0,dot(0,0,35,hide,p.copper,4)+dot(0,0,27,'#804429',brass,2)+(automatic?text(0,7,'自动',18,paper):text(0,10,'E',32,paper,'middle',true)))
      +box(56,40,100,34,12,hide,brass,2)+text(106,64,verb,20,paper)+rivet(68,56)+rivet(144,56);
  } else {
    body = terrain(-77,-6)+line('M-45 99V60L-109 -4H151',navy,6)+line('M-45 99V60L-109 -4H151',white,2)
      +dot(-45,97,7,white,navy,3)+dot(-109,-4,40,ice,navy,2)+image(-109,-4,77)
      +text(-47,-19,label,28,white,'start',false,navy)+key(-13,26,white,navy)
      +text(20,35,verb,22,white,'start',false,navy)+rule(74,7,12,6,white)+dot(151,-4,4,white,navy,2);
  }
  return at(818,273,body);
}

// A bearing, incoming projectile, or door under attack all refer to one world-space anchor.
function threat(v:string,s:number,p:Paint) {
  const title = ['鸣灯蛾','冷光弹来袭','即将破门','断桥坠落'][s];
  const sub = ['已锁定目标','上下移动闪避','远离门口','返回安全点'][s];
  const code = ['01','!','03','1.2'][s];
  const urgency = s===1 || s===2;
  const tone = urgency ? '#ffa374' : ice;
  const target = s===3 ? '' : s===2
    ? art('props/doorway_door',884,337,125,143)
      +line('M881 279L869 314L899 308L875 353L877 324L854 331Z',hide,5)
      +line('M881 279L869 314L899 308L875 353L877 324L854 331Z',amber,2)
    : art('white_line_creatures/wisp_'+(s===0?'mid':'cast'),890,s===0?312:299,154);
  const trajectory = s!==1 ? '' : at(831,357,
    line('M0 0H-173',navy,6)+line('M0 0H-173',ice,2,'stroke-dasharray="10 6"')
    +repeat(3,i=>at(-106-i*18,0,line('M7 -9L-3 0L7 9',navy,7)+line('M7 -9L-3 0L7 9',tone,3)))
    +fade(.25,dot(-56,0,22,'#b8edff'))
    +path('M-15 -3L-56 -10L-69 0L-56 10L-15 3L-32 0Z','#7fbdde',navy,2)+dot(-56,0,6,white),-24);
  const anchor = (body:string) => s===3 ? '' : at(884,333,body);
  const plate = (body:string) => at(s===3?640:606,s===3?242:212,body);
  const count = s===2 || s===3;
  const timer = code + (count?'s':'');
  const symbol = (c:string) => [
    dot(0,0,16,'none',c,2)+corner(22,c)+dot(0,0,4,c),
    path('M0 -23L24 19H-24Z','none',c,3)+text(0,12,'!',27,c,'middle',true),
    line('M-20 21V-21H19V21M-3 -15L-10 3H4L-3 17L12 -4H0L6 -15',c,3),
    line('M-26 -4H-9L-16 9M26 -4H9L16 9M0 -20V15M-6 10L0 17L6 10',c,3),
  ][s];
  let body='';
  if(v==='A') {
    body = anchor(corner(74,ink)+corner(71,paper)+at(0,97,seal(0,0,['追踪','警戒','撤离'][s])))
      +plate(at(0,0,path('M-167 -52L160 -49L182 -23V43L48 48L-170 40L-162 21L-173 7Z',p.stock,ink,2)
        +line('M-83 -41V35M-67 1H150',rust,1.4)+at(-124,-6,symbol(rust),-10)
        +text(-62,-10,title,25,ink,'start')+text(-62,26,sub,19,ink,'start')
        +text(116,-9,timer,23,rust,'middle',true)+fold(159,-49)
        +repeat(6,i=>dot(-153+i*12,29,2.7,ink)),-4));
  } else if(v==='B') {
    body = anchor(repeat(3,i=>path('M-56 -64L0 -85L56 -64L9 -71L0 -54L-9 -71Z',tone,navy,2,`transform="rotate(${120*i})"`))
      +dot(0,0,65,'none',ice,1))
      +plate(fade(.75,path('M-159 -15L56 -66L183 -2L-45 39Z',p.glass,ice))
        +path('M-155 8L-109 -55L-69 -20L-101 38Z',navy,ice,2)+at(-111,-9,symbol(tone))
        +path('M-69 -42H163L140 7H-87Z',p.glass,white,2)
        +text(-54,-9,title,25,navy,'start')+text(105,-9,timer,23,navy,'middle',true)
        +path('M-66 16H108L78 55H-41Z',navy,ice)+text(15,43,sub,19,white));
  } else if(v==='C') {
    body = anchor(dot(0,0,80,'none',moss,6)+dot(0,0,80,'none',amber,2)+ticks(0,0,76,amber,48)
      +fade(.25,path('M0 0L-70 -37A80 80 0 0 1 12 -79Z',amber))+line('M0 0L12 -79',amber,2))
      +plate(box(-181,-52,362,104,12,p.metal,moss,3)+box(-168,-41,285,82,4,p.screen,moss,3)
        +at(-130,-6,symbol(amber))+text(-89,-5,title,25,paper,'start')+text(-89,24,sub,18,amber,'start')
        +text(60,0,timer,30,amber,'middle',true)+led(26,14,11,urgency?10:5)+switcher(148,0)
        +repeat(5,i=>dot(-151+10*i,26,2,amber)));
  } else if(v==='D') {
    body = anchor(dot(0,0,81,'none',hide,7)+dot(0,0,82,'none',p.copper,4)
      +ticks(0,0,77,brass,24)+repeat(4,i=>at(0,0,path('M-11 -83H11L0 -64Z',brass,hide,2),i*90)))
      +plate(path('M-131 -39H123L164 0L123 39H-131Z',p.leather,p.copper,4)
        +dial(-124,0,65)+text(-124,10,timer,count?28:36,paper,'middle',true)
        +text(-36,-5,title,25,brass,'start')+text(-36,23,sub,18,paper,'start')
        +rivet(133,0)+line('M-49 -30H112M-49 31H112',brass,1.2,'stroke-dasharray="4 4"'));
  } else {
    body = anchor(corner(74,navy)+corner(71,white)+rule(-60,80,21,6,white)+dot(-72,-72,5,white,navy,2))
      +plate(terrain(-102,0)+line('M-174 1H149L206 49',navy,5)+line('M-174 1H149L206 49',white,2)
        +dot(-138,1,34,navy,white,2)+at(-138,1,symbol(tone))
        +text(-83,-14,title,27,white,'start',false,navy)+text(-83,32,sub,19,white,'start',false,navy)
        +text(105,-13,timer,28,tone,'middle',true,navy)+rule(52,8,16,6,white)+dot(206,49,5,white,navy,2));
  }
  return target+trajectory+body;
}

// A normal world interaction uses the upper notification lane, not the pickup queue.
function notice(v:string,p:Paint) {
  const lock = (x:number,y:number,c:string) => at(x,y,
    line('M-11 -3V-12A11 11 0 0 1 11 -12',c,4)
    +box(-16,-3,32,22,3,'none',c,3)+line('M-8 6L-2 12L9 2',c,3));
  const message = '电源接通 · 门锁打开';
  if(v==='A') return at(640,63,
    path('M-202 -34L163 -39L193 -12V33L118 31L110 36L-183 34L-202 16L-195 6L-204 -1Z',p.stock,ink,2)
    +repeat(4,i=>dot(-182,-22+i*13,3,ink))+line('M-158 -30V29M108 -30V26',rust,1.3,'stroke-dasharray="3 4"')
    +lock(-128,1,ink)+text(4,8,message,22,ink)+seal(146,1,'通行')+fold(165,-37),-1.5);
  if(v==='B') return at(640,64,
    fade(.55,path('M-212 4L-122 -47L189 -15L121 32L-113 42Z',p.glass,white))
    +path('M-120 -29H196L170 4L183 5L146 29H-138Z',p.glass,white,2)
    +path('M-182 -8L-139 -47L-100 -7L-137 38Z',navy,ice,2)
    +lock(-140,-3,ice)+text(13,8,message,23,navy)
    +line('M142 -16L123 16M154 -16L135 16',white,2));
  if(v==='C') return at(640,56,
    box(-207,-39,414,78,10,p.metal,moss,3)+box(-155,-29,313,56,4,p.screen,moss,3)
    +switcher(-180,0)+lock(-122,1,amber)+text(22,8,message,23,paper)
    +repeat(3,i=>dot(182,-16+i*16,5,i===0?amber:'#84886a',moss,2))
    +led(-84,31,24,24));
  if(v==='D') return at(640,63,
    path('M-136 -32H153L190 0L153 32H-136Z',p.leather,p.copper,4)
    +line('M-98 -23H144L171 0L144 23H-98',brass,1.4,'stroke-dasharray="5 4"')
    +dial(-140,0,48)+lock(-140,1,brass)+text(22,8,message,23,paper)+rivet(148,0));
  return at(640,62,terrain(-128,0)+line('M-223 -13H-174L-134 23H135L171 -13H225',navy,5)
    +line('M-223 -13H-174L-134 23H135L171 -13H225',white,2)
    +dot(-153,0,29,navy,ice,2)+lock(-153,1,white)+text(7,8,message,24,white,'middle',false,navy)
    +rule(63,25,13,6,white)+dot(170,-13,5,white,navy,2));
}

// Only the outer annulus receives the low-health wash. The strongest marks are
// deliberately asymmetric: the sample depicts a 12-point impact from the right.
function wounded(v:string,p:Paint,prefix:string) {
  const blood='#922f2b', ember='#ffae82';
  const tint = ({A:'#76392f',B:'#693846',C:'#582c1e',D:'#672620',E:'#582931'} as Record<string,string>)[v];
  const wash = `<defs><radialGradient id="${prefix}pulse" r=".68">
    <stop offset=".55" stop-color="${tint}" stop-opacity="0"/>
    <stop offset=".76" stop-color="${tint}" stop-opacity=".31"/>
    <stop offset="1" stop-color="${tint}" stop-opacity=".93"/>
    </radialGradient></defs>`+box(0,0,1280,720,0,'url(#'+prefix+'pulse)');
  const signal = (x:number,y:number,c:string,bg:string) => at(x,y,
    text(0,0,'−12',34,c,'middle',true,bg)+text(0,27,'生命垂危',18,c,'middle',false,bg));
  const edges = (body:string) => body+'<g transform="translate(1280 720) rotate(180)" opacity=".48">'+body+'</g>';
  if(v==='A') {
    const smear = repeat(48,i=>at(1276-(i*37%101),8+i*15,
      path('M0 0l-5 -7l-34 2l14 1l-37 6l50 -1Z',i%4?blood:paper),-22));
    return wash+edges(fade(.56,smear)+path('M1280 50L1253 166L1260 163L1228 304L1236 329L1263 456L1246 462L1280 627Z',p.stock))
      +at(1138,345,path('M-122 0L-25 -53L108 -44L101 -29L119 -19L108 49L-22 52Z',p.stock,ink,2)
        +line('M45 -39V43',rust,2,'stroke-dasharray="4 5"')+seal(80,0,'急救')+signal(-7,-7,rust,paper)
        +path('M-106 0L-64 -17L-74 0L-64 17Z',rust),-2);
  }
  if(v==='B') {
    const split = repeat(10,i=>at(1280,27+i*72,
      path(`M0 -26L-${48+(i*67%119)} ${i%2?-41:48}L-23 27L0 65Z`,i%3?'#adc6d8':'#ac5352',ice)));
    return wash+edges(fade(.53,split)+line('M1280 95L1182 142L1163 196L1077 215M1182 142L1098 128M1280 560L1150 525L1142 486L1084 454',ice,2))
      +path('M1010 348L1210 255L1178 353L1223 415Z',navy,ice,2)
      +path('M984 350L1070 309L1049 347L1071 376Z','#bc5547',ice,2)+signal(1128,341,ice,navy);
  }
  if(v==='C') {
    const track = repeat(41,i=>box(1250-(i%5?0:35),37+i*16,i%5?24:59,7,1,i>14&&i<24?amber:'#985336',moss,2));
    return wash+edges(track+line('M930 24H1010L1020 16L1030 33L1045 8L1057 26H1220',amber,3))
      +at(1138,345,box(-75,-55,150,110,10,p.metal,moss,3)+box(-63,-44,126,87,3,p.screen)
        +signal(0,-5,amber,moss)+led(-40,30,12,2)
        +repeat(3,i=>at(-95-i*23,0,line('M9 -28L-9 0L9 28',moss,13)+line('M9 -28L-9 0L9 28',i===2?amber:ember,7))));
  }
  if(v==='D') {
    const rim = path('M1280 25Q1110 340 1280 695Z',p.leather,p.copper,4)
      +line('M1279 66Q1138 340 1279 654',brass,2,'stroke-dasharray="7 7"')
      +repeat(7,i=>rivet(1227+5*(i-3)**2,155+i*68));
    return wash+edges(rim)+path('M987 344L1156 297V391Z',blood,p.copper,4)
      +dial(1142,344,84)+signal(1142,338,paper,hide)
      +line('M1097 380H1127L1136 365L1146 389L1156 380H1185',ember,3);
  }
  const contours = repeat(8,i=>at(-i*19,0,line('M1279 0Q1193 122 1265 210T1215 382Q1147 475 1250 532Q1279 600 1279 720',i===3?ember:white,i===3?3:1.2)));
  return wash+edges(fade(.7,contours))+line('M980 339L1070 293H1180L1220 252',navy,6)
    +line('M980 339L1070 293H1180L1220 252',white,2)+dot(1220,252,6,white,navy,3)
    +path('M950 355L1028 297L1012 328L1047 336Z',blood,white,2)
    +signal(1114,342,white,blood)+rule(1065,382,17,6,white);
}

// P45 hit on a 42 HP wisp. The sight, hit strokes and floating damage are
// separate from the health track, and the enemy remains visible through the sight.
function aim(v:string,p:Paint) {
  const mob = art('white_line_creatures/wisp_recoil',899,298,192);
  const center = (body:string) => at(892,336,body);
  const hit = (c:string) => repeat(4,i=>at(0,0,line('M10 10L17 17',ink,5)+line('M10 10L17 17',c,2.6),i*90));
  const damage = (c:string,bg:string) => text(972,286,'−18',29,c,'middle',true,bg);
  const count = '24 / 42';
  const track = (c:string,bg:string) => box(-84,0,168,9,2,bg,c,1.2)+box(-84,0,96,9,2,c);
  const label = (c:string,bg:string) => text(-83,-10,'鸣灯蛾',19,c,'start',false,bg)+text(83,-10,count,17,c,'end',true,bg);
  const sight = (c:string) => repeat(4,i=>at(0,0,line('M0 9V27',ink,5)+line('M0 9V27',c,2.4),90*i));
  const point = dot(0,0,3,white,ink,1.5);
  if(v==='A') return mob+at(892,229,path('M-113 -36H92L112 -19L105 17H-111L-106 6Z',p.stock,ink,2)
    +label(ink,paper)+track(rust,paper)+repeat(3,i=>dot(-98,-25+i*15,3,ink))+fold(90,-36),-3)
    +center(corner(36,paper)+sight(paper)+hit('#ffbe8b')+point)
    +at(977,275,path('M-39 -17H27L41 0L25 18H-38Z',rust,paper,1.5)+text(0,9,'−18',26,paper,'middle',true),-10);
  if(v==='B') return mob+at(892,224,path('M-116 11L-85 -37H110L85 11Z',navy,ice,1.5)
    +label(white,navy)+repeat(7,i=>at(-84+24*i,0,path('M0 12L5 0H25L20 12Z',i<4?ice:'#54788d',navy))))
    +center(dot(0,0,35,'none',navy,4)+dot(0,0,35,'none',ice,2)+repeat(4,i=>at(0,0,path('M-6 -42L0 -23L6 -42Z',ice,navy,2),i*90))
      +hit(white)+point)+damage(white,navy);
  if(v==='C') return mob+at(892,223,box(-104,-38,208,62,7,p.metal,moss,3)+box(-94,-32,188,49,3,p.screen)
    +label(amber,moss)+repeat(21,i=>box(-83+i*8,0,6,10,1,i<12?amber:'#60664c')))
    +center(ticks(0,0,49,amber,36)+sight(amber)+hit(white)+point)+damage(amber,moss);
  if(v==='D') return mob+at(892,227,path('M-115 -8L-93 -37H93L115 -8L93 23H-93Z',p.leather,p.copper,3)
    +label(paper,hide)+track(p.copper,hide)+rivet(-101,-6)+rivet(101,-6))
    +center(repeat(3,i=>at(0,0,line('M-31 -29A42 42 0 0 1 31 -29',hide,7)
      +line('M-31 -29A42 42 0 0 1 31 -29',brass,3)+path('M-7 -41L0 -21L7 -41Z',brass,hide,2),i*120))
      +hit(paper)+point)+damage(brass,hide);
  return mob+at(892,227,label(white,navy)+line('M-84 0H84L116 32',navy,5)
    +line('M-84 0H84L116 32',white,1.5)+line('M-84 0H12',white,5)+dot(12,0,5,white,navy,2)
    +rule(-84,6,29,6,white)+dot(116,32,4,white,navy,2))
    +center(line('M-90 0H-12M12 0H90M0 -55V-12M0 12V55',navy,3)
      +line('M-90 0H-12M12 0H90M0 -55V-12M0 12V55',white,1.4)
      +rule(-78,2,10,6,white)+rule(24,2,10,6,white)+hit(white)+point)+damage(white,navy);
}

export function renderEvents(id:number, style:string, state:number, prefix:string):string {
  if (![10,11,12].includes(id) || !['A','B','C','D','E'].includes(style) ||
      !Number.isInteger(state) || state<0 || state>(id===10 ? 4 : id===12 ? 5 : 3)) return '';
  const p = materials(prefix);
  const draw = id===10 ? message : id===11 ? bubble : threat;
  const body = state<4 ? draw(style,state,p) : id===10 ? notice(style,p)
    : state===4 ? wounded(style,p,prefix) : aim(style,p);
  return p.defs+'<g stroke-linecap="round" stroke-linejoin="round">'+body+'</g>';
}
