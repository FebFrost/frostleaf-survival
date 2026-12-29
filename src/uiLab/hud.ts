// Independent SVG studies. All distances are local to the corresponding HUD slot.
const origins: Record<number,number[]> = {
  4:[20,20], 5:[22,578], 6:[20,135], 7:[938,18], 8:[367,605], 9:[422,538],
};
const repeat = (n:number, draw:(i:number)=>string) => Array.from({length:n},(_,i)=>draw(i)).join('');
const path = (d:string,fill:string,stroke='none',weight=1,opacity=1) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${weight}" opacity="${opacity}" stroke-linejoin="round"/>`;
const line = (d:string,color:string,w=1,a=1) => path(d,'none',color,w,a);
const dot = (x:number,y:number,r:number,f:string,s='none',w=1) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`;
const box = (x:number,y:number,w:number,h:number,f:string,r=0) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}"/>`;
const group = (x:number,y:number,content:string,angle=0) =>
  `<g transform="translate(${x} ${y}) rotate(${angle})">${content}</g>`;
const art = (name:string,x:number,y:number,size:number) => {
  const url='./assets/ui/'+name+'.png';
  return `<image href="${url}" xlink:href="${url}" x="${x}" y="${y}" width="${size}" height="${size}" preserveAspectRatio="xMidYMid meet"/>`;
};
const glyphs = {
  shield:'M0 -10L9 -7V0Q8 7 0 11Q-8 7 -9 0V-7Z M-4 0L-1 3L5 -4',
  plus:'M-3 -9H3V-3H9V3H3V9H-3V3H-9V-3H-3Z',
  snow:'M0 -10V10M-9 -5L9 5M-9 5L9 -5M-4 -8L0 -5L4 -8M-4 8L0 5L4 8M-9 0L-5 -3V-8M9 0L5 3V8M9 0L5 -3V-8M-9 0L-5 3V8',
  fire:'M0 10C-12 9 -8 -2 -5 -5L-4 0Q2 -5 0 -11C10 -5 12 8 0 10Z M0 10Q-4 7 1 2Q5 7 0 10',
  flag:'M-6 10V-10L8 -6L-6 0',
  check:'M-9 0L-3 7L9 -8',
  up:'M-9 6L0 -2L9 6M-9 -2L0 -10L9 -2',
  time:'M0 -9A9 9 0 1 1 -.1 -9M0 -5V0L5 2',
  house:'M-10 0L0 -9L10 0M-7 -2V8H-2V2H2V8H7V-2',
  gate:'M-9 9V-9H9V9M-5 -5H5M-5 -1H5M-5 3H5',
  hazard:'M0 -10L10 8H-10Z M0 -4V2M0 4V6',
  target:'M0 -7A7 7 0 1 1 -.1 -7M0 -11V-4M0 11V4M-11 0H-4M11 0H4',
};
type Glyph = keyof typeof glyphs;
const icon = (name:Glyph,x:number,y:number,c:string,k=1) =>
  `<g transform="translate(${x} ${y}) scale(${k})">${line(glyphs[name],c,2)}</g>`;

export function renderHud(id:number,style:string,state:number,prefix:string):string {
  if (!origins[id]) return '';
  const [x,y]=origins[id], s=state, a=style==='A', b=style==='B', c=style==='C', d=style==='D', e=style==='E';
  const key=prefix+'hud'+id+style;
  const ink=a?'#302d28':b?'#143951':c?'#ffdf98':d?'#ffe8c0':'#0d292d';
  const accent=a?'#99412d':b?'#175b87':c?'#ccdb95':d?'#ffb476':'#064b46';
  const warning=a||b||e?'#9c351e':'#ff9e77';
  const deep=c?'#181e16':d?'#251914':'#25383a';
  const [light,dark]=a?['#f7edcf','#ceb88e']:b?['#f0fcff','#96c3d8']:c?['#535a40','#282f27']:d?['#673f2e','#322221']:['#ffffff','#cde1dc'];
  const material=`url(#${key}m)`, brass=`url(#${key}b)`;
  const defs=`<defs><linearGradient id="${key}m" x2="0.25" y2="1"><stop stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
    <linearGradient id="${key}b" x2=".35" y2="1"><stop stop-color="#fae3a9"/><stop offset=".34" stop-color="#b27548"/><stop offset=".6" stop-color="#ffcf83"/><stop offset="1" stop-color="#895533"/></linearGradient>
    <pattern id="${key}p" patternUnits="userSpaceOnUse" width="8" height="8">
    ${c?dot(2,2,1,'#cdd981'):d?line('M0 6L4 2L8 6M0 1L1 0','#f0c995',.65):line('M0 2H3M5 5H8M2 7H4',ink,.8)}</pattern></defs>`;
  // Separate passes keep rasterizers without SVG paint-order support from filling the counters.
  const txt=(x:number,y:number,str:string,size=16,color=ink,align='start',num=false)=>{
    const face=`x="${x}" y="${y}" text-anchor="${align}" font-size="${e?Math.max(17,size):size}" font-weight="${e?800:700}" ${num?'font-family="Consolas,monospace"':''}`;
    const edge=e?`<g aria-hidden="true" stroke-linejoin="round">
      <text ${face} transform="translate(0 1.4)" stroke="#253f4c" stroke-width="4.5" opacity=".36">${str}</text>
      <text ${face} stroke="#f4ffff" stroke-width="3" opacity=".93">${str}</text></g>`:'';
    return edge+`<text ${face} fill="${color}">${str}</text>`;
  };
  const mid=(x:number,y:number,str:string,size=16,color=ink)=>txt(x,y,str,size,color,'middle');
  const bolt=(x:number,y:number)=>dot(x,y,4,deep)+dot(x,y,3,d?brass:'#919577')+line(`M${x-2} ${y+1}l4 -2`,deep);
  const panel=(shape:string)=>group(0,2,path(shape,'#172127','none',0,.44))+
    path(shape,material,d?brass:b?'#f6ffff':deep,d?3:1,b ? .88 : 1)+
    path(shape,`url(#${key}p)`,'none',0,c ? .14 : .09);
  const paper=(x:number,y:number,w:number,h:number)=>group(x,y,
    panel(`M1 3L${w-13} 0l11 6 -1 ${h/2-10}q-10 5 0 10L${w-5} ${h-2}l-20 -2 -8 3 -14 -2L3 ${h}l2 -12 -4 -9Z`)+
    repeat(3,i=>dot(10,10+i*(h-20)/2,3,'#564d3a','#fff5db'))+
    `<path d="M18 6V${h-4}" stroke="#84674b" stroke-dasharray="3 3"/>`);
  const glass=(x:number,y:number,w:number,h:number)=>group(x,y,
    panel(`M1 ${h-13}L14 1H${w-26}L${w} 14L${w-13} ${h-8}L${w-43} ${h}L${w-52} ${h-5}H12Z`)+
    path(`M15 2H${w-28}L7 ${h*.7}Z`,'white','none',0,.36)+
    path(`M${w-25} 3l7 19 16 -8 -12 ${h-23}Z`,'#fff','none',0,.52));
  const radio=(x:number,y:number,w:number,h:number)=>group(x,y,
    panel(`M8 1H${w-8}l7 7V${h-8}l-7 7H8l-7 -7V8Z`)+box(11,8,w-22,h-16,deep,4)+
    box(11,8,w-22,h-16,`url(#${key}p)`,4).replace('<rect','<rect opacity=".12"')+
    bolt(6,8)+bolt(w-6,h-8));
  const leather=(x:number,y:number,w:number,h:number)=>group(x,y,
    panel(`M12 2H${w-18}Q${w-2} 2 ${w-2} 16V${h-16}Q${w-2} ${h-2} ${w-18} ${h-2}H12L2 ${h-12}V12Z`)+
    `<path d="M15 8H${w-16}M15 ${h-8}H${w-16}" stroke="#d9ad7c" stroke-dasharray="4 4"/>`+bolt(w-10,h/2));
  const dial=(x:number,y:number,r:number,value:number)=>group(x,y,
    dot(0,0,r,brass,deep,2)+dot(0,0,r-5,deep,'#995230',2)+
    repeat(33,i=>group(0,0,line(`M0 ${7-r}v${i%4?4:8}`,i<=32*value?ink:'#685144',2),-135+i*270/32))+
    group(0,0,path(`M-4 ${16-r}l4 -8 4 8Z`,'#f09854'),-135+270*value));
  const ruler=(x:number,y:number,w:number,n:number)=>group(x,y,repeat(n+1,i=>line(`M${i*w/n} 0v${i%5?4:9}`,ink,1.3)));
  const topo=(x:number,y:number,w:number,h:number)=>group(x,y,
    repeat(6,i=>line(`M0 ${i*4+4}Q${w*.33} ${h-i*5} ${w*.55} ${h*.55+i*3}T${w} ${i*6+6}`,'#edfff5',1,.65))+
    line(`M0 ${h}V${h-9}M0 ${h-4}H${w}m-1 -6v11`,'white',3)+line(`M0 ${h-4}H${w}`,ink));
  const strip=(x:number,y:number,w:number,h:number,n:number,v:number,col=accent)=>repeat(n,i=>
    box(x+i*w/n,y,w/n-2,h,i<n*v?col:(c||d?'#615b44':'#9aa5a1'),1));
  let body='';

  if(id===4){
    const status=['常规防护','等级提升','护甲减伤','失温警报'][s], lv=s===1?'04':'03';
    const effect=['16%','+ 1','32%','寒冷'][s], col=s===3?warning:accent;
    const sign=(x:number,y:number)=>icon((['shield','up','shield','snow'] as const)[s],x,y,col);
    const portrait=(cx:number,cy:number,r:number,shape:string)=>{
      const img=art('frostleaf_portrait',cx-r,cy-r,r*2);
      return `<defs><clipPath id="${key}face">${shape}</clipPath></defs>${shape}<g clip-path="url(#${key}face)">${img}</g>`;
    };
    if(a) body=paper(2,2,276,96)+box(24,6,91,91,'#fff6db')+art('frostleaf_portrait',28,10,83)+
      group(48,4,box(0,0,43,11,'#bca781'),-4)+txt(126,40,'霜 叶',25)+txt(201,38,'LV.'+lv,16,accent)+line('M125 48H257',ink)+
      sign(136,70)+txt(154,76,status,17,col)+group(309,47,dot(0,0,37,'#e5d1ab',col,3)+dot(0,0,31,'none',col)+line('M-18 -13H18M-18 14H18',col,1.2)+mid(0,7,effect,18,col),-12);
    if(b) body=glass(73,6,212,54)+glass(105,60,218,39)+
      portrait(56,52,49,path('M4 58L34 5H93L105 65L68 99H25Z',deep,'white',4))+
      txt(120,41,'霜叶',24)+txt(193,40,'Lv. '+lv,18,accent)+sign(137,79)+txt(156,84,status+'   '+effect,15,col);
    if(c) body=radio(2,6,363,89)+art('frostleaf_portrait',16,18,65)+txt(94,42,'霜叶',21)+txt(155,41,'LV '+lv,16,accent)+
      sign(104,66)+txt(122,72,status,16,col)+line('M213 20V80','#767855',2)+mid(257,46,effect,21,col)+
      strip(226,57,65,13,8,[.16,1,.32,.21][s])+repeat(3,i=>box(303+i*8,24,4,49,'#414534',2))+box(333,21,7,55,'#535638',3)+box(327,22+s*11,19,18,accent,3)+line('M330 '+(31+s*11)+'h13',deep,2);
    if(d) body=leather(48,16,286,71)+dial(53,51,49,.8)+portrait(53,51,35,dot(53,51,35,deep,brass,3))+
      txt(115,48,'霜叶',23)+txt(181,46,'Lv.'+lv,16)+txt(117,69,status,15,col)+dial(293,51,40,[.16,1,.32,.18][s])+mid(293,57,effect,17,col);
    if(e) body=topo(11,24,320,63)+portrait(46,44,39,dot(46,44,39,ink,'white',4))+
      txt(102,39,'霜叶',25)+txt(168,37,'Lv. '+lv,17)+txt(102,69,status,17,col)+
      path('M213 48L228 21H310L320 50L300 72H226Z','#edf6ee','none',0,.92)+sign(238,47)+txt(257,53,effect,17,col);
  }
  if(id===5){
    const hp=[96,61,14,78][s], v=hp/100, col=s===1||s===2?warning:accent;
    const label=['生命稳定','受击  −35','濒危  急救','恢复  +24'][s];
    const pulse=(x:number,y:number,w:number)=>group(x,y,line(`M0 0h${w*.25}l7 -7 7 13 8 -${s===2?14:23} 9 ${s===2?17:26} 8 -9H${w}`,col,2.5));
    if(a) body=paper(3,12,296,98)+path('M30 22L94 21L97 99L28 103Z',deep)+art('frostleaf_hp_silhouette',20,19,83)+txt(104,61,String(hp),40)+txt(160,59,'/100',15)+
      strip(106,74,164,17,20,v,col)+group(262,30,box(-51,-16,102,32,col,2)+mid(0,6,label,16,'#fff4de'),7);
    if(b) body=glass(4,36,303,76)+glass(44,3,144,43)+txt(73,30,label,16,col)+txt(28,86,String(hp),37)+
      repeat(10,i=>group(90+i*21,55,path('M0 33L9 1L25 0L16 32Z',i<hp/10?col:'#e6f3f6','white')));
    if(c) body=radio(2,13,329,93)+txt(22,66,String(hp),41,ink,'start',true)+txt(23,87,'/ 100',16)+
      strip(96,32,211,24,25,v,col)+pulse(99,79,87)+txt(205,84,label,16,col);
    if(d) body=leather(59,28,262,68)+dial(59,60,55,v)+mid(59,71,String(hp),33,col)+
      icon('plus',137,52,col)+txt(157,59,label,18)+box(128,70,166,10,deep,5)+box(129,71,164*v,8,col,4)+bolt(287,50);
    if(e) body=topo(4,26,315,73)+txt(9,77,String(hp),49,col)+txt(83,73,'/100',17)+
      txt(148,43,label,17,col)+line('M148 68H317','white',6)+pulse(148,68,169)+
      box(6,92,310,6,'#fff')+box(6,92,310*v,6,col)+ruler(6,99,310,25);
  }
  if(id===6){
    const small=s===2, title=['设立第一个家','到床边休息至清晨','第一夜','迎来清晨'][s];
    const detail=['进入木屋，在闪光的终端设家','在床边按 E 睡到次日 06:00','任务已收起','已在庇护所度过第一夜'][s];
    const tag=['新任务','待休息','追踪中','已完成'][s], value=['11/13','12/13','11/13','13/13'][s];
    const sign=(x:number,y:number)=>icon((['flag','time','flag','check'] as const)[s],x,y,accent);
    if(a) body=paper(5,9,small?212:316,small?61:148)+group(32,4,box(0,0,84,29,accent)+mid(42,21,tag,16,'#fff2ce'),-2)+
      txt(33,small?59:73,title,small?18:23)+txt(small?121:205,small?57:39,value,17)+
      (small?'':line('M33 85H292',ink)+txt(33,110,detail,16)+txt(33,139,'[ M ]   查看地图',14,accent)+txt(196,139,'N°  017',14)+sign(284,133));
    if(b) body=glass(3,4,small?234:282,62)+sign(35,33)+txt(57,40,title,21)+
      (small?txt(140,40,value,16):glass(35,67,301,52)+txt(59,97,detail,16)+glass(8,124,188,41)+txt(32,149,tag+'   '+value,16,accent));
    if(c) body=radio(1,7,small?236:329,small?64:133)+sign(33,38)+txt(55,45,title,21)+
      (small?txt(144,44,value,16):txt(246,43,tag,15,accent)+line('M23 59H305',accent)+txt(23,84,detail,16)+
      repeat(8,i=>dot(28+i*15,111,4,i<([2,6,1,8][s])?accent:'#494c35'))+txt(210,119,value,23,ink,'start',true));
    if(d) body=leather(36,13,small?208:284,66)+dial(41,47,39,[.33,.74,.33,1][s])+sign(41,47)+txt(92,54,title,21)+
      (small?txt(164,53,value,15):leather(62,83,260,59)+txt(81,118,detail,16)+group(14,93,box(0,0,39,87,deep,7)+bolt(19,8)+
      repeat(3,i=>mid(19,31+i*21,tag[i],15,accent)))+txt(238,53,value,15,accent));
    if(e) body=topo(7,4,small?186:292,48)+dot(23,30,19,'#f5fff9',ink)+sign(23,30)+txt(56,38,title,22)+
      (small?txt(132,37,value,15):line('M23 51V111H47','#fff',4)+line('M23 51V111H47',ink,1.5)+
      dot(23,77,5,ink,'white',2)+txt(56,82,detail,16)+txt(56,118,tag+'   /   '+value,17,accent));
  }
  if(id===7){
    const name=['守林人岔口','守林人木屋','机修车间','失联车队'][s];
    const note=['室外  −18°C','室内  +6°C','A-01  05s','发现威胁'][s];
    const col=s===3?warning:accent;
    const marker=(x:number,y:number)=>icon((['snow','house','gate','hazard'] as const)[s],x,y,col,.85);
    const mesh=(cx:number,cy:number,dx:number,dy:number,turn:number)=>{
      const coords=[[0,0],[1,0],[2,0],[-1,0],[-2,0],[0,1],[-1,1],[0,-1],[1,-1],[-1,-1],[2,1]];
      const edges=[[0,1],[1,2],[0,3],[3,4],[0,5],[5,6],[3,6],[0,7],[7,8],[1,8],[7,9],[2,10]];
      const pt=(i:number)=>coords[i][0]*dx+' '+coords[i][1]*dy;
      const links=edges.map(([u,v])=>`M${pt(u)}L${pt(v)}`).join('');
      const i=[0,0,8,4][s];
      return group(cx,cy,
        line(links,e?'#fff':ink,e?5:1.7,.8)+(e?line(links,ink,2.3):'')+
        coords.map(([x,y],n)=>group(x*dx,y*dy,
          n===i?dot(0,0,12,col,light,2)+path('M0 -8L7 6L0 3L-7 6Z',c||d?deep:'#fff'):
          n===0?dot(0,0,10,light)+icon('house',0,0,deep,.86):
          n===2?dot(0,0,10,light)+icon('flag',0,0,deep,.8):
          n===9&&s===3?dot(0,0,11,warning)+icon('hazard',0,0,'white',.8):
          b?path('M0 -7L8 0L0 7L-8 0Z','#dcf9ff',ink):
          a?box(-5,-5,10,10,ink):dot(0,0,e?5.5:4.6,n%3?ink:light,e&&n%3?light:ink,e?2:1.5)
        )).join(''),turn);
    };
    if(a) body=paper(23,3,292,198)+line('M139 47L131 181M215 51L221 185','#a08a68',1.6)+
      txt(53,35,name,21)+txt(292,33,'[ M ]',15,ink,'end')+line('M50 44H298',ink)+
      mesh(174,105,49,33,-5)+group(14,162,box(0,0,163,36,'#f4e8c9')+marker(22,18)+txt(43,24,note,16,col),-4)+
      txt(199,185,'D1  15:00',16);
    if(b) body=glass(52,5,263,55)+txt(87,40,name,21)+txt(215,38,'15:00',17)+
      glass(8,60,285,116)+mesh(147,115,49,31,5)+glass(139,174,173,44)+marker(166,193)+txt(184,199,note,16,col);
    if(c) body=radio(5,4,311,196)+dot(102,102,79,'#202d22','#757858',2)+
      repeat(3,i=>dot(102,102,25+i*23,'none','#545f3d'))+line('M102 26V177M26 102H179','#798254')+
      path('M102 102L62 41A73 73 0 0 1 113 30Z',accent,'none',0,.17)+mesh(102,102,27,29,0)+
      txt(190,52,name,19)+txt(190,82,'15:00',21,ink,'start',true)+marker(199,108)+txt(215,113,note,14,col)+
      strip(192,134,91,12,12,s===3?1:.6)+txt(191,172,'M   地图',15,accent);
    if(d) body=leather(12,45,199,124)+txt(25,81,name,18)+txt(30,110,'D1  15:00',16)+marker(40,137)+txt(55,142,note,13,col)+
      dial(225,105,89,.74)+mesh(225,105,24,28,-8)+mid(225,53,'北',14)+mid(225,169,'M',14);
    if(e) body=topo(13,35,295,126)+txt(23,30,name,22)+txt(294,28,'D1   15:00',16,ink,'end')+
      mesh(156,101,56,36,0)+ruler(16,160,285,30)+marker(30,190)+txt(52,196,note,17,col)+txt(225,195,'[M] 地图',16);
  }
  if(id===8){
    const item=['axe','pistol','pistol','grenade'][s];
    const name=['手斧','P45 战术手枪','P45 战术手枪','高爆手榴弹'][s];
    const count=['近战','06','02','03'][s], reserve=['左键挥砍','/ 08   备弹 24','换弹中   62%','投掷准备'][s];
    const num=s===3?'4':s===0?'1':'2';
    const indicator=(x:number,y:number,w:number)=>s===0?repeat(3,i=>group(x+i*24,y,line('M0 10L10 0L20 10',accent,3))):
      s===2?box(x,y,w,8,deep,4)+box(x,y,w*.62,8,accent,4):
      s===3?repeat(3,i=>dot(x+7+i*22,y+4,6,accent)):
      repeat(8,i=>group(x+w*i/8,y,path('M0 10V2L3 -2H6L9 2V10Z',i<6?accent:'none',accent)));
    const slots=(x:number,y:number,step:number)=>['1','2','3','4'].map((n,i)=>group(x+i*step,y,
      `<g data-slot="${n}" data-equipped="${n===num}">${dot(0,0,a?11:13,n===num?(c||d?accent:'#f6e8b7'):deep,n===num?ink:light,1.5)}
        <text y="5" text-anchor="middle" font-weight="700" font-size="15" fill="${n===num?deep:'#fff'}">${n}</text></g>`)).join('');
    if(a) body=paper(11,3,369,96)+art(item,38,7,87)+txt(138,41,name,20)+indicator(142,64,133)+
      group(331,51,dot(0,0,32,'none',accent,2)+mid(0,9,count,24,accent),-9)+
      paper(377,18,157,71)+txt(404,44,reserve,15)+slots(414,66,31);
    if(b) body=slots(54,15,35)+glass(11,28,200,69)+glass(316,12,220,82)+txt(45,56,name,19)+indicator(45,69,121)+
      path('M182 72L214 4H322L338 33L305 102H203Z',material,'white',2)+art(item,211,5,97)+
      txt(351,62,count,29)+txt(418,58,reserve,14,accent);
    if(c) body=radio(6,6,531,90)+art(item,24,14,75)+txt(110,44,name,20)+slots(126,68,34)+
      line('M269 20V80','#797d56',2)+txt(290,61,count,34)+txt(380,45,reserve,17)+indicator(380,62,118);
    if(d) body=leather(18,16,504,75)+slots(47,54,33)+dial(214,52,50,[.86,.75,.62,1][s])+art(item,180,18,68)+
      txt(279,49,name,19)+txt(280,73,reserve,16,accent)+dot(469,52,37,deep,brass,4)+mid(469,61,count,26);
    if(e) body=topo(24,13,492,74)+dot(75,50,44,'#e5f2eb',ink,1.5)+art(item,36,11,78)+
      txt(136,46,name,22)+slots(148,68,34)+txt(296,65,count,32)+
      txt(383,43,reserve,17)+indicator(402,60,109);
  }
  if(id===9){
    // The displayed samples occupy the 30–37°C portion of the live 30–39°C scale.
    const temp=[37,34,30,35.5][s], v=(temp-30)*.75/7;
    const val=temp.toFixed(1)+'°C', label=['平稳','失温 ↓','冻伤','回暖 ↑'][s];
    const col=s===2?warning:accent;
    const scale=(x:number,y:number,w:number)=>{
      const at=w*v;
      return group(x,y,box(0,0,w,8,deep,4)+box(1,1,w*.75-1,6,'#80b3c9',3)+
        box(w*.75,1,w*.25-1,6,'#d99764',3)+line(`M${w*.75} -5v18`,ink,1.5)+
        group(at,0,path('M-6 -11H6L0 -2Z',col,light)+box(-2,-1,4,11,'white',1)));
    };
    if(a) body=paper(3,2,425,56)+txt(31,37,val,20,col)+scale(124,24,204)+
      line('M350 10V49',ink)+mid(388,36,label,15,col);
    if(b) body=glass(1,5,125,52)+txt(19,37,val,20,col)+
      repeat(12,i=>group(127+i*17,0,path(`M0 45L8 ${27-i}H21L13 45Z`,i<v*12?(i<9?'#83c7e1':'#e0aa83'):'#d5e6eb','white')))+
      group(127+204*v,0,path('M-6 5H6L0 15Z',ink,'white'))+glass(339,9,94,45)+mid(384,35,label,14,col);
    if(c) body=radio(2,2,431,57)+icon(s===3?'fire':'snow',29,30,col,.85)+txt(46,38,val,18)+
      strip(133,22,192,16,24,v,col)+ruler(133,40,190,16)+mid(374,36,label,16,col);
    if(d) body=leather(16,8,415,46)+dial(33,31,29,v)+icon(s===3?'fire':'snow',33,31,col,.85)+
      txt(74,37,val,18)+scale(164,28,166)+mid(378,37,label,15,col);
    if(e) body=topo(6,4,422,49)+txt(11,36,val,21,col)+scale(108,24,236)+
      ruler(108,34,236,20)+mid(389,36,label,16,col);
  }
  return `<g transform="translate(${x} ${y})" data-hud="${id}">${defs}${body}</g>`;
}
