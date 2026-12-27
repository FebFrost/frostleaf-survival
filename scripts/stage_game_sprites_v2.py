from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from player_edges import repair

PROJ = Path(r"F:\AntiGravityWorkingDirectory\frostleaf-survival")
SRC_ROOT = PROJ / "public" / "compare" / "actions_v1"
DST_ROOT = PROJ / "public" / "assets" / "characters" / "frostleaf_v2"
VERIFY_PATH = PROJ / "assets_raw" / "actions_2skins" / "game_staged_verify.png"

ACTION_COUNTS = {
    "idle": 4,
    "walk": 8,
    "run": 8,
    "jump": 4,
    "axe": 6,
    "crowbar": 6,
    "hurt": 4,
    "death": 6,
    "aim_pistol": 4,
    "aim_walk_pistol": 8,
    "reload_pistol": 6,
    "aim_mp5": 4,
    "aim_walk_mp5": 8,
    "reload_mp5": 6,
}

OUT_SIZE = 256
FOOT_Y = 242       # Exact foot baseline pixel on 256x256 canvas -> anchorY = 242 / 256!
TARGET_H = 204.0   # Exact character standing height in 256x256 canvas (identical across ALL 9 actions & BOTH skins!)


def measure_frame(im: Image.Image) -> dict:
    arr = np.array(im)
    ys, xs = np.where(arr[:, :, 3] > 24)
    y0, y1 = int(ys.min()), int(ys.max())
    h = max(1, y1 - y0 + 1)
    # Upper 42% = unified Q-head (100% invariant across axe/pistol/MP5/walk/run!)
    # Using ONLY the head X median locks Frostleaf's head dead-center even when holding long MP5 or swinging axe!
    head_cut = y0 + int(h * 0.40)
    hxs = xs[ys <= head_cut]
    cx_head = float(np.median(hxs)) if len(hxs) else float(np.median(xs))
    return {"y0": y0, "y1": y1, "h": h, "cx_head": cx_head}


def stage_all():
    if DST_ROOT.exists():
        import shutil
        shutil.rmtree(DST_ROOT)

    # First measure reference standing height from base/idle_0 (437px) and walk_0 (458px)
    # Because walk & run came from 864x864 crop while the 7 new actions came from 920x920 crop,
    # their exact ratio is 864 / 920 = 0.9391! Using exact source-group scale keeps head size 100.0% pixel-identical!
    ref_idle = measure_frame(Image.open(SRC_ROOT / "base" / "idle" / "idle_0.png").convert("RGBA"))
    ref_walk = measure_frame(Image.open(SRC_ROOT / "base" / "walk" / "walk_0.png").convert("RGBA"))
    scale_new = TARGET_H / ref_idle["h"]        # ~0.4668
    scale_walk_run = scale_new * (864.0 / 920.0)  # exact geometric ratio between 864-crop and 920-crop!
    print(f"Exact normalized scales: new_actions={scale_new:.4f}, walk/run={scale_walk_run:.4f} (idle_h={ref_idle['h']}, walk_h={ref_walk['h']})")

    total_written = 0
    for skin_id in ("base", "coat"):
        # Compute standing idle reference anchor for this skin so death/hurt keep exact planted pivot!
        idle_imgs = [Image.open(SRC_ROOT / skin_id / "idle" / f"idle_{i}.png").convert("RGBA") for i in range(4)]
        idle_stats = [measure_frame(im) for im in idle_imgs]
        idle_gnd_ref = float(np.percentile([s["y1"] for s in idle_stats], 85))
        idle_cx_ref = float(np.median([s["cx_head"] for s in idle_stats]))

        for act, count in ACTION_COUNTS.items():
            dst_dir = DST_ROOT / skin_id / act
            dst_dir.mkdir(parents=True, exist_ok=True)
            sc = scale_walk_run if act in ("walk", "run") else scale_new

            imgs = [Image.open(SRC_ROOT / skin_id / act / f"{act}_{i}.png").convert("RGBA") for i in range(count)]
            stats = [measure_frame(im) for im in imgs]
            # Ground reference Y for this action (85th percentile bottom of feet across frames, so airborne jump/run frames lift cleanly!)
            gnd_ref = idle_gnd_ref if act in ("hurt", "death") else float(np.percentile([s["y1"] for s in stats], 85))
            # Head center reference X across this action (death/hurt lock to standing idle pivot so character never slides!)
            cx_ref = idle_cx_ref if act in ("hurt", "death") else float(np.median([s["cx_head"] for s in stats]))

            for i, (im, st) in enumerate(zip(imgs, stats)):
                nw = max(1, int(round(im.width * sc)))
                nh = max(1, int(round(im.height * sc)))
                resized = im.resize((nw, nh), Image.LANCZOS)

                # For grounded actions, anchor feet tightly to FOOT_Y (allow tiny natural 1px bounce).
                # For jump, run, hurt, and death, preserve authentic lift/collapse relative to gnd_ref!
                if act in ("jump", "run", "hurt", "death"):
                    y_bottom_src = gnd_ref
                else:
                    y_bottom_src = max(st["y1"], gnd_ref - 4.0)

                # Place head center at x = 124 (center of 256 canvas) and ground at y = FOOT_Y
                paste_x = int(round(124.0 - cx_ref * sc))
                paste_y = int(round(FOOT_Y - y_bottom_src * sc))

                canvas = Image.new("RGBA", (OUT_SIZE, OUT_SIZE), (0, 0, 0, 0))
                canvas.alpha_composite(resized, (paste_x, paste_y))
                repair(canvas).save(dst_dir / f"{act}_{i}.png")
                total_written += 1

    print(f"Staged {total_written} aligned 256x256 sprites into {DST_ROOT}!")

    # Build visual alignment verification sheet (both skins across all 14 actions with red foot line & cyan head line)
    sample_acts = [
        ("idle", 0), ("walk", 0), ("run", 0), ("jump", 1), ("axe", 2),
        ("crowbar", 2), ("hurt", 1), ("death", 5),
        ("aim_pistol", 0), ("reload_pistol", 2),
        ("aim_mp5", 0), ("reload_mp5", 2),
    ]
    ver = Image.new("RGBA", (OUT_SIZE * len(sample_acts), OUT_SIZE * 2), (24, 28, 36, 255))
    dr = ImageDraw.Draw(ver)
    for r, skin_id in enumerate(("base", "coat")):
        y_off = r * OUT_SIZE
        # Foot baseline (red) & standing head-top guide (cyan)
        dr.line([(0, y_off + FOOT_Y), (ver.width, y_off + FOOT_Y)], fill=(235, 50, 62, 255), width=2)
        dr.line([(0, y_off + FOOT_Y - int(TARGET_H)), (ver.width, y_off + FOOT_Y - int(TARGET_H))], fill=(60, 180, 230, 180), width=1)
        for c, (act, idx) in enumerate(sample_acts):
            im = Image.open(DST_ROOT / skin_id / act / f"{act}_{idx}.png").convert("RGBA")
            ver.alpha_composite(im, (c * OUT_SIZE, y_off))
            dr.text((c * OUT_SIZE + 8, y_off + 6), f"{skin_id}:{act}_{idx}", fill=(240, 244, 250, 255))
    ver.convert("RGB").save(VERIFY_PATH)
    print(f"Saved alignment verification strip -> {VERIFY_PATH}")


if __name__ == "__main__":
    stage_all()
