// node scripts/export-game-icon.cjs [--self-test|--dry-run|--export|--check] [directory containing node_modules]
// Offline codec only: @napi-rs/canvas 0.1.80. Never imported by Vite.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const [mode, modules] = process.argv.slice(2);
assert([undefined, '--self-test', '--dry-run', '--check', '--export'].includes(mode), 'Use --self-test, --dry-run, --check or --export');
process.env.DISABLE_SYSTEM_FONTS_LOAD = '1';
const { createCanvas, loadImage } = require(require.resolve('@napi-rs/canvas', { paths: [modules || __dirname] }));
const root = path.join(__dirname, '..');
const sizes = [16,20,24,32,40,48,64,96,128,180,192,256,512,1024];
const windows = sizes.filter(n => n <= 128 || n === 256);
const pngFile = n => path.join(root, n===1024 ? 'artwork/game-icon' : 'public/icons', 'frostleaf-' + n + '.png');
const icoFile = path.join(root, 'public/favicon.ico');
const pixels = c => c.getContext('2d').getImageData(0,0,c.width,c.height).data;

function bounds(data,n) {
  let x=n,y=n,r=0,b=0;
  for (let i=0;i<n*n;i++) {
    if (data[i*4+3] < 12) continue; // Ignore nearly invisible export noise.
    const u=i%n, v=Math.floor(i/n);
    x=Math.min(x,u); y=Math.min(y,v); r=Math.max(r,u+1); b=Math.max(b,v+1);
  }
  assert(x<r && y<b, 'Empty icon');
  return {x,y,w:r-x,h:b-y};
}

async function raster(png) {
  assert.equal(png.subarray(1,4).toString(),'PNG');
  const img=await loadImage(png);
  assert.equal(img.width,img.height,'Expected a square icon');
  const out=createCanvas(img.width,img.height);
  out.getContext('2d').drawImage(img,0,0);
  return out;
}

function resize(source,box,n) {
  // Fit the visible silhouette, not the original canvas. Keep fractional optical margins.
  const {x,y,w,h}=box;
  const margin=n<=32 ? 0.55 : n*0.035;
  const scale=(n-2*margin)/Math.max(w,h);
  // Downsample in halves so fine features contribute even at 16px.
  let side=n;
  while (side*2<=n/scale) side*=2;
  const k=scale*side/n;
  let out=createCanvas(side,side);
  // Align the fox's eye with a pixel centre at 16px without redrawing any detail.
  const dx=n===16 ? 0.15*side/n : 0, dy=n===16 ? -0.2*side/n : 0;
  out.getContext('2d').drawImage(source,side/2+dx-(x+w/2)*k,side/2+dy-(y+h/2)*k,source.width*k,source.height*k);
  while (side>n) {
    side/=2;
    const prev=out;
    out=createCanvas(side,side);
    out.getContext('2d').drawImage(prev,0,0,side,side);
  }
  return out.toBuffer('image/png');
}

function dib(n,data) {
  const stride=Math.ceil(n/32)*4, mask=40+n*n*4;
  const out=Buffer.alloc(mask+stride*n);
  out.writeUInt32LE(40,0);
  out.writeInt32LE(n,4);
  out.writeInt32LE(2*n,8); // bottom-up XOR bitmap plus 1-bit AND mask
  out.writeUInt16LE(1,12);
  out.writeUInt16LE(32,14);
  out.writeUInt32LE(n*n*4,20);
  for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
    const src=4*((n-1-y)*n+x), dst=40+4*(y*n+x);
    out[dst]=data[src+2]; out[dst+1]=data[src+1];
    out[dst+2]=data[src]; out[dst+3]=data[src+3];
    if (!out[dst+3]) out[mask+y*stride+(x>>3)] |= 128>>(x%8);
  }
  return out;
}

function pack(frames) {
  const dir=Buffer.alloc(6+16*windows.length);
  dir.writeUInt16LE(1,2);
  dir.writeUInt16LE(windows.length,4);
  let offset=dir.length;
  const payloads=windows.map((n,i)=>{
    const frame=frames.get(n), payload=n===256 ? frame.png : dib(n,frame.data);
    const p=6+16*i;
    dir[p]=dir[p+1]=n%256;
    dir.writeUInt16LE(1,p+4); dir.writeUInt16LE(32,p+6);
    dir.writeUInt32LE(payload.length,p+8); dir.writeUInt32LE(offset,p+12);
    offset+=payload.length;
    return payload;
  });
  return Buffer.concat([dir,...payloads]);
}

function verify(ico,frames) {
  assert.deepEqual([...ico.subarray(0,6)],[0,0,1,0,10,0]);
  let offset=166;
  windows.forEach((n,i)=>{
    const p=6+16*i, frame=frames.get(n);
    assert.deepEqual([...ico.subarray(p,p+8)],[n%256,n%256,0,0,1,0,32,0]);
    assert.equal(ico.readUInt32LE(p+12),offset);
    const length=ico.readUInt32LE(p+8);
    const block=ico.subarray(offset,offset+length);
    offset+=length;
    if (n===256) return assert.deepEqual(block,frame.png);
    const stride=Math.ceil(n/32)*4;
    assert.equal(block.length,40+4*n*n+n*stride);
    assert.deepEqual([0,4,8,12,16].map(j=>block.readUInt32LE(j)),[40,n,n*2,0x200001,0]);
    for(let i=0;i<n*n;i++) {
      const x=i%n, row=n-1-Math.floor(i/n), pos=40+4*(row*n+x);
      const rgba=frame.data, j=i*4;
      assert.equal(block.readUInt32LE(pos),(rgba[j+3]*0x1000000+rgba[j]*65536+rgba[j+1]*256+rgba[j+2]));
      const bit=block[40+4*n*n+row*stride+(x>>3)] & (128>>(x%8));
      assert.equal(!!bit,!rgba[j+3]);
    }
  });
  assert.equal(offset,ico.length);
}

function writeChanged(file,bytes) {
  if (fs.existsSync(file) && bytes.equals(fs.readFileSync(file))) return;
  fs.writeFileSync(file,bytes);
  console.log('Wrote',path.relative(root,file));
}

async function main() {
  let source;
  if (mode==='--self-test') {
    source=createCanvas(1024,1024);
    const ctx=source.getContext('2d');
    ctx.scale(2,2);
    ctx.fillStyle='#bd4521'; ctx.fillRect(47,84,390,186);
    ctx.fillStyle='#c4e5fa99'; ctx.fillRect(122,192,200,212);
  } else source=await raster(fs.readFileSync(path.join(root,'artwork/game-icon/master.png')));
  assert(source.width>=Math.max(...sizes));
  const box=bounds(pixels(source),source.width), frames=new Map();
  console.log('Source',source.width,box);
  for (const n of sizes) {
    const png=resize(source,box,n);
    if(mode==='--check') assert(png.equals(fs.readFileSync(pngFile(n))), 'Stale PNG: '+n);
    assert.deepEqual([...png.subarray(24,26)],[8,6]); // RGBA8
    const image=await raster(png);
    assert.equal(image.width,n);
    const data=pixels(image), visible=bounds(data,n);
    const alpha=data.filter((_,i)=>i%4===3);
    // Resampling near-opaque originals can yield 254. Do not force opacity.
    assert(alpha.includes(0) && alpha.some(a=>a>=250) && alpha.some(a=>a>0 && a<250),'Missing alpha range: '+n);
    assert(Math.max(visible.w,visible.h)>=0.88*n,'Excess margin: '+n);
    console.log(n,visible);
    frames.set(n,{png,data});
  }
  const ico=mode==='--check' ? fs.readFileSync(icoFile) : pack(frames);
  verify(ico,frames);
  if(mode==='--export' || !mode) {
    fs.mkdirSync(path.dirname(pngFile(16)),{recursive:true});
    for(const [n,frame] of frames) writeChanged(pngFile(n),frame.png);
    writeChanged(icoFile,ico);
  }
  console.log('Verified',frames.size,'PNG /',windows.length,'ICO frames',mode || '--export');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
