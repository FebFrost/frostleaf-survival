"""CPU-only additive staging for the four player actions. Run after stage_game_sprites_v2."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import numpy as np
import run_all_actions_2skins as rig
from player_edges import repair

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "public/assets"
DEST = ASSETS / "characters/frostleaf_v2"
PREVIEW = ROOT / "docs/player-actions.png"


def pose(lean, head, legs, near, far, tail, **props):
    return dict(lift=0, lean_deg=lean, head_deg=head, tail_deg=tail,
                r_thigh=legs[0], r_shin=legs[1], l_thigh=legs[2], l_shin=legs[3],
                r_uarm=near[0], r_farm=near[1], l_uarm=far[0], l_farm=far[1], **props)


def carry(key, angle, reach=24):
    return dict(weapon=key, weapon_deg=angle, weapon_fwd=reach)


# Absolute segment angles in the project's two-link rig. The live projectile
# owns the grenade from input onwards, so the throwing hand remains empty.
ACTIONS = {
    "throw": [
        pose(8, 4, (16, -20, 16, 2), (-74, -113), (54, 73), 12),
        pose(-4, 1, (22, -32, 21, 0), (68, 119), (14, 42), -3),
        pose(-19, -6, (7, -33, 34, -3), (89, 104), (-48, -40), -22),
        pose(-22, -10, (8, -38, 40, -12), (57, 62), (-52, -39), -26),
        pose(-11, -5, (12, -26, 24, -6), (18, 37), (-26, -9), -12),
        pose(-3, 0, (9, -6, 7, -3), (6, 19), (-7, 10), -5),
    ],
    "heal": [
        pose(-5, -8, (14, -11, 7, -7), (-38, 40), (26, 54), -4),
        pose(-9, -15, (21, -19, 14, -12), (12, 62), (42, 75), -7, **carry("kit", -14, 44)),
        pose(-10, -16, (26, -22, 17, -17), (37, 91), (30, 92), -11, **carry("kit", 2, 58)),
        pose(-6, -11, (20, -16, 15, -14), (7, 121), (15, 118), -6, **carry("kit", 9, 40)),
        pose(-3, -6, (12, -10, 9, -8), (2, 103), (11, 100), 2, **carry("kit", 0, 20)),
        pose(-2, -3, (8, 1, -6, -6), (-14, 34), (7, 22), 3),
    ],
    "land": [
        pose(-6, -2, (18, -25, 25, -8), (-57, -38), (54, 65), -19),
        pose(-18, -12, (43, -52, 48, -35), (-48, -22), (40, 43), -26),
        pose(-27, -19, (62, -71, 68, -53), (-4, 16), (47, 34), -32),
        pose(-20, -14, (48, -56, 53, -39), (7, 25), (38, 44), -19),
        pose(-8, -4, (26, -32, 30, -17), (-16, 5), (23, 36), -5),
        pose(-1, 1, (9, -5, 2, -7), (-11, 7), (11, 23), 5),
    ],
    "loot": [
        pose(-10, -10, (18, -28, 27, -10), (8, 30), (32, 50), -8),
        pose(-24, -24, (44, -55, 55, -33), (23, 39), (35, 47), -23),
        pose(-32, -29, (66, -76, 74, -56), (31, 30), (18, 40), -29),
        pose(-26, -24, (57, -68, 64, -46), (35, 51), (24, 57), -22, **carry("salvage", -15, 35)),
        pose(-13, -16, (32, -41, 42, -26), (24, 85), (12, 77), -11, **carry("salvage", 10, 26)),
        pose(-4, -5, (12, -7, 6, -7), (-6, 32), (13, 31), -4),
    ],
}


def stage(parts, skin):
    idle = rig.render_action_frame(parts, 1024, 926, rig.IDLE_4[0])
    y, x = np.where(np.asarray(idle)[:, :, 3] >= 128)
    anchor = np.median(x[y < y.min() + 310])
    for action, poses in ACTIONS.items():
        folder = DEST / skin / action
        folder.mkdir(exist_ok=True)
        for i, key in enumerate(poses):
            raw = rig.render_action_frame(parts, 1024, 926, key)
            im = raw.resize((264, 264), Image.Resampling.LANCZOS)
            bottom = np.where(np.asarray(im)[:, :, 3] >= 128)[0].max()
            canvas = Image.new("RGBA", (256, 256))
            canvas.alpha_composite(im, (round(124 - anchor * 264 / 1024), 242 - int(bottom)))
            repair(canvas).save(folder / f"{action}_{i}.png")
        print(skin, action, flush=True)


def compare():
    sheet = Image.new("RGB", (1100, 1084), "#101923")
    pen = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.truetype("consola.ttf", 16)
    except OSError:
        font = ImageFont.load_default()
    pen.text((20, 16), "FROSTLEAF    /    FIELD ACTIONS     +48F", font=font, fill="#ebf5ff")
    for i, step in enumerate(["IDLE", "01", "02", "03", "04", "05", "06"]):
        pen.text((177 + i * 140, 47), step, font=font, fill="#9fbad3")
    for row, act in enumerate(ACTIONS):
        for j, skin in enumerate(("base", "coat")):
            top = 72 + row * 252 + j * 123
            pen.rectangle((14, top, 1086, top + 121), fill=("#213040", "#1b2836")[j])
            pen.text((26, top + 41), act.upper(), font=font, fill="#84e2eb")
            pen.text((26, top + 65), skin, font=font, fill="#ffb891")
            pen.line((128, top + 116, 1080, top + 116), fill="#354959")
            for i in range(7):
                sub, idx = ("idle", 0) if i == 0 else (act, i - 1)
                im = Image.open(DEST / skin / sub / f"{sub}_{idx}.png").resize((126, 126), Image.Resampling.LANCZOS)
                sheet.paste(im, (132 + i * 140, top - 3), im)
    sheet.save(PREVIEW)


if __name__ == "__main__":
    for key, name, width in [("kit", "medicine", 112), ("salvage", "material_scrap", 90)]:
        img = Image.open(ASSETS / "ui" / (name + ".png")).convert("RGBA")
        img = img.crop(img.getbbox())
        img = img.resize((width, round(width * img.height / img.width)), Image.Resampling.NEAREST)
        rig.WEAPONS[key] = (img, (width // 2, img.height // 2))
    coat, base = rig.uni.build_unified_parts()
    stage(base, "base")
    stage(coat, "coat")
    compare()
