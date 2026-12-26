import json
from pathlib import Path
from PIL import Image

PROJ = Path(r"F:\AntiGravityWorkingDirectory\frostleaf-survival")
COMPARE_ROOT = PROJ / "public" / "still_life_compare"
PROPS_OUT = PROJ / "public" / "assets" / "props"
MANIFEST_PATH = COMPARE_ROOT / "manifest.json"

# User's 15 picked still-life props + exact natural-aspect-ratio in-game display targets (vs Frostleaf V2 = 107px visible height)
# Saved at 2x Retina resolution using LANCZOS for crisp rendering at DPR 1x~2x without nearest-neighbor shimmer.
ADOPT_PLAN = {
    # id: (model, target_game_w, target_game_h)
    "street_lamp":          ("nanobanana", 64,  152),
    "tree":                 ("nanobanana", 110, 168),
    "bush":                 ("krea2",      76,  54),
    "rock":                 ("nanobanana", 86,  44),
    "barrel":               ("nanobanana", 45,  54),
    "workbench":            ("nanobanana", 108, 76),
    "service_counter":      ("nanobanana", 124, 76),
    "quest_board":          ("nanobanana", 107, 94),
    "hospital_bed":         ("nanobanana", 115, 58),
    "stairs":               ("krea2",      132, 116),
    "safe_locked":          ("moss",       46,  61),
    "medical_supply_crate": ("moss",       61,  44),
    "floorboard_loose":     ("nanobanana", 86,  26),
    "lore_note":            ("nanobanana", 48,  66),
    "supply_beacon":        ("nanobanana", 58,  56),
}

# Real 1:1 in-game display heights for still-life-picker.html (Frostleaf V2 visible height = 107px)
REAL_PICKER_H = {
    "street_lamp": 152,
    "campfire": 68,
    "tree": 168,
    "bush": 54,
    "rock": 44,
    "barrel": 54,
    "workbench": 76,
    "service_counter": 76,
    "quest_board": 94,
    "bed": 58,
    "hospital_bed": 58,
    "stairs": 116,
    "table": 58,
    "medical_supply_crate": 44,
    "safe_locked": 61,
    "floorboard_loose": 26,
    "lore_note": 66,
    "supply_beacon": 56,
}


def main():
    anchors = {}
    for pid, (model, gw, gh) in ADOPT_PLAN.items():
        src = COMPARE_ROOT / model / f"{pid}.png"
        if not src.exists():
            raise FileNotFoundError(src)
        im = Image.open(src).convert("RGBA")
        # Tightly trim transparent edges first, then add tiny 2px pad so bottom anchor is ~0.99
        bb = im.getbbox()
        if bb:
            im = im.crop(bb)
        # Preserve exact source aspect ratio inside 2x target box (fit to target height, verify width)
        sw, sh = im.size
        target_h = gh * 2
        target_w = max(2, int(round(target_h * (sw / sh))))
        resized = im.resize((target_w, target_h), Image.Resampling.LANCZOS)

        # Add clean 2px transparent border around sprite to avoid linear-filter edge clamping artifacts
        canvas = Image.new("RGBA", (target_w + 4, target_h + 4), (0, 0, 0, 0))
        canvas.paste(resized, (2, 2))
        dst = PROPS_OUT / f"{pid}.png"
        canvas.save(dst)

        cbb = canvas.getbbox()
        anc_y = round(cbb[3] / canvas.height, 3) if cbb else 0.99
        anchors[f"prop_{pid}"] = anc_y
        print(f"  [ADOPT] {pid:22s} <- {model:10s} src={sw}x{sh} -> out={canvas.size} game={round(target_w/2)}x{gh} ancY={anc_y}")

    # Sync picker manifest displayH to exact 1:1 in-game heights (vs Frostleaf V2 107px)
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    for p in manifest["props"]:
        if p["id"] in REAL_PICKER_H:
            p["displayH"] = REAL_PICKER_H[p["id"]]
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print("\nPROP_ANCHOR_Y updates:")
    for k, v in anchors.items():
        print(f"  {k}: {v},")


if __name__ == "__main__":
    main()
