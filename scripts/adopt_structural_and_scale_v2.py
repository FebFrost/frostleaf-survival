from pathlib import Path
from PIL import Image

PROJ = Path(r"F:\AntiGravityWorkingDirectory\frostleaf-survival")
PROPS_OUT = PROJ / "public" / "assets" / "props"
SL_ROOT = PROJ / "public" / "still_life_compare"
PC_ROOT = PROJ / "public" / "props_compare"

EXPORTS = [
    # (out_name, src_path, max_w, max_h)
    ("campfire.png",       SL_ROOT / "nanobanana" / "campfire.png",     160, 240),
    ("street_lamp.png",    SL_ROOT / "nanobanana" / "street_lamp.png",  220, 360),
    ("barrel.png",         SL_ROOT / "nanobanana" / "barrel.png",       130, 160),
    ("platform_steel.png", PC_ROOT / "krea2" / "platform_v1.png",       520, 140),
    ("platform_wood.png",  PC_ROOT / "krea2" / "platform_v2.png",       520, 160),
    ("vehicle_suv.png",    PC_ROOT / "krea2" / "vehicle_v1.png",        480, 250),
    ("vehicle_sedan.png",  PC_ROOT / "krea2" / "vehicle_v2.png",        500, 180),
]


def main():
    for out_name, src, max_w, max_h in EXPORTS:
        if not src.exists():
            raise FileNotFoundError(src)
        im = Image.open(src).convert("RGBA")
        bb = im.getbbox()
        if bb:
            im = im.crop(bb)
        sw, sh = im.size
        # Downscale cleanly if larger than 2x target box; never blur by upscaling small crisp art
        scale = min(1.0, max_w / sw, max_h / sh)
        nw = max(2, int(round(sw * scale)))
        nh = max(2, int(round(sh * scale)))
        if scale < 1.0:
            im = im.resize((nw, nh), Image.Resampling.LANCZOS)

        # Add clean 2px transparent pad for linear filtering
        canvas = Image.new("RGBA", (nw + 4, nh + 4), (0, 0, 0, 0))
        canvas.paste(im, (2, 2))
        dst = PROPS_OUT / out_name
        canvas.save(dst)
        cbb = canvas.getbbox()
        anc_y = round(cbb[3] / canvas.height, 3) if cbb else 0.99
        print(f"  [OK] {out_name:20s} src={sw}x{sh} -> out={canvas.size} ratio={nw/nh:.2f} ancY={anc_y}")


if __name__ == "__main__":
    main()
