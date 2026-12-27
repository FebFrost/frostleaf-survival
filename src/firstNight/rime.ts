// A fixed crystal field. The HUD reveals it from the edge inward, without
// changing branch positions or consuming the world's random stream.
export function makeRime() {
  const glass = document.createElement('canvas');
  glass.width = 1280;
  glass.height = 720;
  const ctx = glass.getContext('2d')!;
  let seed = 843;
  function rand() {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function twig(x:number,y:number,angle:number,len:number,depth:number) {
    const dx = len*Math.cos(angle), dy = len*Math.sin(angle);
    ctx.beginPath();
    ctx.moveTo(x-dy*.027,y+dx*.027);
    ctx.lineTo(x+dx,y+dy);
    ctx.lineTo(x+dy*.021,y-dx*.021);
    ctx.fillStyle = rand()<.5 ? '#a7dffb' : '#f0fcff';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x+dx,y+dy);
    ctx.stroke();
    if (!depth) return;
    for (let j=1;j<=5;j++) {
      const f = j*.155;
      for (const side of [-1,1]) {
        if (rand()<.2) continue;
        twig(x+dx*f,y+dy*f,angle+side*(.68+rand()*.37),len*(1-f)*(.34+.33*rand()),depth-1);
      }
    }
  }

  ctx.strokeStyle = '#e0f8ff';
  ctx.lineWidth = .85;
  for (let edge=0;edge<4;edge++) {
    ctx.save();
    ctx.translate(edge===1||edge===2?1280:0,edge>=2?720:0);
    ctx.rotate(edge*Math.PI/2);
    const size = edge%2 ? 720 : 1280;
    for (let x=0;x<size;x+=7+21*rand()) {
      const density = Math.max(0,1-Math.min(x,size-x)/240);
      const length = (16 + 59*rand()**2)*(1+density*1.45);
      const tilt = (x<size/2?-1:1)*density*.75 + (rand()-.5)*1.3;
      ctx.globalAlpha = .36 + rand()*.5;
      twig(x,0,Math.PI/2+tilt,length,2);
      if (rand()<.18) {
        const y = 30+rand()*55, r = 4+rand()*9;
        for(let i=0;i<6;i++) twig(x,y,tilt+i*Math.PI/3,r,1);
      }
    }
    for(let i=0;i<size*3;i++) {
      ctx.globalAlpha = rand()*.8;
      ctx.fillRect(rand()*size,rand()**3*90,1+rand()*2,1+rand());
    }
    ctx.restore();
  }
  return glass;
}
