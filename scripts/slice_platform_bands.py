from pathlib import Path
from PIL import Image, ImageDraw

PROJ = Path(r"F:\AntiGravityWorkingDirectory\frostleaf-survival")
PC_ROOT = PROJ / "public" / "props_compare" / "krea2"
PROPS_OUT = PROJ / "public" / "assets" / "props"


def main():
    # 1. Steel front fascia (solid clean beam, trim 3px bottom lip so 100% solid opaque)
    steel = Image.open(PC_ROOT / "platform_v1.png").convert("RGBA")
    steel = steel.crop(steel.getbbox())
    sw, sh = steel.size
    st_face = steel.crop((int(sw * 0.02), int(sh * 0.27), int(sw * 0.98), int(sh * 0.63)))
    st_face = st_face.resize((360, 42), Image.Resampling.LANCZOS)
    st_face.save(PROPS_OUT / "platform_steel_face.png")

    # 2. Wood front fascia (solid clean riveted timber beam, 100% solid opaque)
    wood = Image.open(PC_ROOT / "platform_v2.png").convert("RGBA")
    wood = wood.crop(wood.getbbox())
    ww, wh = wood.size
    wd_face = wood.crop((int(ww * 0.02), int(wh * 0.23), int(ww * 0.98), int(wh * 0.39)))
    wd_face = wd_face.resize((360, 38), Image.Resampling.LANCZOS)
    wd_face.save(PROPS_OUT / "platform_wood_face.png")

    # 3. Clean seamless 2.5D steel grating top surface (matches platform_steel_face palette!)
    st_top = Image.new("RGBA", (128, 64), (54, 66, 80, 255))
    d = ImageDraw.Draw(st_top)
    # Subtle depth gradient (slightly lighter near front lip, darker at back) + industrial grating bars
    for y in range(64):
        t = y / 63.0
        base_r = int(42 + t * 24)
        base_g = int(50 + t * 26)
        base_b = int(60 + t * 28)
        d.line([(0, y), (127, y)], fill=(base_r, base_g, base_b, 255))
    # Perforated steel grating ribs (vertical & horizontal crossbars)
    for x in range(0, 128, 8):
        d.line([(x, 0), (x, 63)], fill=(28, 34, 42, 210), width=2)
        d.line([(x + 2, 0), (x + 2, 63)], fill=(86, 98, 114, 110), width=1)
    for y in range(6, 64, 12):
        d.line([(0, y), (127, y)], fill=(24, 30, 38, 190), width=2)
        d.line([(0, y + 2), (127, y + 2)], fill=(96, 108, 122, 95), width=1)
    # Subtle rust weathering patches matching steel fascia
    for rx, ry, rw, rh in ((14, 10, 26, 14), (72, 34, 32, 16), (98, 8, 20, 12)):
        d.rectangle([rx, ry, rx + rw, ry + rh], fill=(116, 70, 48, 55))
    st_top.save(PROPS_OUT / "platform_steel_top.png")

    # 4. Clean seamless 2.5D weathered timber plank top surface (sampled from Krea2 wood tones!)
    wd_top = Image.new("RGBA", (128, 64), (112, 82, 60, 255))
    dw = ImageDraw.Draw(wd_top)
    plank_colors = [(118, 86, 62), (104, 76, 55), (126, 92, 67), (108, 79, 57)]
    plank_h = 16
    for i in range(4):
        y0 = i * plank_h
        r, g, b = plank_colors[i]
        dw.rectangle([0, y0, 127, y0 + plank_h - 1], fill=(r, g, b, 255))
        # Subtle wood grain streaks
        for gy in (3, 7, 11):
            dw.line([(0, y0 + gy), (127, y0 + gy)], fill=(max(0, r - 14), max(0, g - 12), max(0, b - 10), 120))
        # Top highlight & dark plank seam
        dw.line([(0, y0 + 1), (127, y0 + 1)], fill=(min(255, r + 22), min(255, g + 18), min(255, b + 14), 140))
        dw.line([(0, y0 + plank_h - 1), (127, y0 + plank_h - 1)], fill=(38, 25, 18, 235), width=2)
        # Staggered vertical plank butt-joint + iron nail heads
        jx = (i * 47 + 22) % 112 + 8
        dw.line([(jx, y0), (jx, y0 + plank_h - 1)], fill=(38, 25, 18, 210), width=2)
        dw.rectangle([jx - 5, y0 + 4, jx - 3, y0 + 6], fill=(48, 44, 46, 220))
        dw.rectangle([jx + 3, y0 + 10, jx + 5, y0 + 12], fill=(48, 44, 46, 220))
    wd_top.save(PROPS_OUT / "platform_wood_top.png")

    print("Updated 4 clean seamless platform textures!")


if __name__ == "__main__":
    main()
