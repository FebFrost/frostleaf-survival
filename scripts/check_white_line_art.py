"""Check White Line PNGs and optionally preview the renderer's scenery crop.

python scripts/check_white_line_art.py
python scripts/check_white_line_art.py --preview .git/white-line-preview
"""

import argparse
from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "public/assets"
SCENES = {
    "white_yard": (2450, 480, 655, 0.35),
    "thaw_pump": (1830, 512, 642, 0.82),
    "wind_signal": (2050, 494, 658, 0.35),
}


def check():
    for name, (width, back, front, parallax) in SCENES.items():
        with Image.open(ASSETS / f"backgrounds/bg_{name}.png") as bg, \
             Image.open(ASSETS / f"grounds/ground_{name}.png") as floor:
            for im in (bg, floor):
                assert im.format == 'PNG' and im.convert("RGBA").getchannel("A").getextrema() == (255, 255), im.filename
            span = 1280 + (width - 1280) * parallax
            scale = max(720 / bg.height, span / bg.width)
            assert bg.width >= span and 565 - back / scale >= 0 and bg.height >= 559, name
            assert floor.size == (1536, 256)
            assert floor.crop((0, 0, 1, 256)).tobytes() == floor.crop((1535, 0, 1536, 256)).tobytes(), name
            pitch = (front - back + 22) * 1.15 * floor.width / floor.height
            print(f"{name}: bg {bg.size}, visible y {565-back/scale:.1f}..{565-6/scale:.1f}, floor pitch {pitch:.1f}")


def preview(folder):
    raise SystemExit("Browser disabled. Queue and notify dispatcher: python scripts/browser_queue.py add preview --case <N> --agent <UUID> --head (or --draft <SHA256>)")
    from playwright.sync_api import sync_playwright
    folder.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True, args=["--disable-gpu"])
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        # Local files only. The game and its save systems never boot.
        page.goto((ROOT / "README.md").as_uri())
        page.set_content('<body style="margin:0"><canvas width="1280" height="720"></canvas></body>')
        for name, scene in SCENES.items():
            for side in (0, 0.5, 1):
                page.evaluate("""async ([name,[width,back,front,ratio],side]) => {
                  const c=document.querySelector('canvas').getContext('2d');
                  const load=async file=>{
                    const img=new Image();img.src='./public/assets/'+file+'.png';await img.decode();return img;
                  };
                  const [bg,ground,player]=await Promise.all([
                    load('backgrounds/bg_'+name),load('grounds/ground_'+name),
                    load('characters/frostleaf_v2/base/idle/idle_0')]);
                  const camera=(width-1280)*side, s=Math.max(720/bg.height,(1280+(width-1280)*ratio)/bg.width);
                  c.fillStyle='#080b12';c.fillRect(0,0,1280,720);
                  c.drawImage(bg,-camera*ratio,back-565*s,bg.width*s,bg.height*s);
                  const h=front-back+22, w=h*1.15*ground.width/ground.height;
                  c.save();c.translate(-camera,back-6);c.scale(w/ground.width,h/ground.height);
                  c.fillStyle=c.createPattern(ground,'repeat-x');c.fillRect(0,0,width*ground.width/w,ground.height);c.restore();
                  c.fillStyle='rgba(9,13,22,.48)';c.fillRect(0,back-10,1280,10);
                  c.fillStyle='rgba(7,10,17,.86)';c.fillRect(0,front+12,1280,720-front);
                  const d=0.51*0.96;
                  c.drawImage(player,640-124*d,(front+back)/2-242*d,256*d,256*d);
                }""", [name, scene, side])
                page.screenshot(path=folder / f"{name}-{side}.png")
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", type=Path)
    args = parser.parse_args()
    check()
    if args.preview:
        preview(args.preview)
