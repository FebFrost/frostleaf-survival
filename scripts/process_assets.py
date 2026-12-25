import os
import shutil
from pathlib import Path
from collections import deque
from PIL import Image, ImageDraw, ImageEnhance, ImageOps

ARTIFACT_DIR = Path(r"C:\Users\FebFrost\.gemini\antigravity\brain\27ef921d-f5cd-4e7a-8971-c49039d61c8f")
OLD_DEMO = Path(r"F:\OpenCodeWorkingDirectory\game_demo")
PROJ = Path(r"F:\AntiGravityWorkingDirectory\frostleaf-survival")
PUB = PROJ / "public" / "assets"


def ensure_dirs():
    for sub in ["backgrounds", "characters", "enemies", "props", "ui", "audio"]:
        (PUB / sub).mkdir(parents=True, exist_ok=True)


def process_backgrounds():
    mapping = {
        "bg_outpost.png": "bg_outpost_raw_1798167627989.jpg",
        "bg_village.png": "bg_outpost_raw_v2_1798167647346.jpg",
        "bg_base_1f.png": "bg_base_interior_raw_1798167627085.jpg",
        "bg_base_2f.png": "bg_base_interior_raw_v2_1798167663572.jpg",
        "bg_forest.png": "bg_forest_raw_1798167625541.jpg",
        "bg_highway.png": "bg_highway_raw_1798167628878.jpg",
        "bg_hospital.png": "bg_hospital_raw_v3_1798167682817.jpg",
        "bg_bunker.png": "bg_bunker_raw_1798167625880.jpg",
    }
    for out_name, src_name in mapping.items():
        src = ARTIFACT_DIR / src_name
        if not src.exists():
            print(f"[WARN] Missing {src}")
            continue
        img = Image.open(src).convert("RGB")
        # Crisp 1280x720 HD-2D standard viewport
        img = img.resize((1280, 720), Image.Resampling.LANCZOS)
        img.save(PUB / "backgrounds" / out_name, optimize=True)
        print(f"Saved background: {out_name}")

    # Village house interior: warmer weathered timber/plaster tint from alternate hospital pixel raw
    house_src = ARTIFACT_DIR / "bg_hospital_raw_pixel_1798167654768.jpg"
    if house_src.exists():
        img = Image.open(house_src).convert("RGB").resize((1280, 720), Image.Resampling.LANCZOS)
        r, g, b = img.split()
        r = r.point(lambda v: min(255, int(v * 1.12 + 8)))
        g = g.point(lambda v: min(255, int(v * 0.98 + 2)))
        b = b.point(lambda v: max(0, int(v * 0.80)))
        warm = Image.merge("RGB", (r, g, b))
        warm.save(PUB / "backgrounds" / "bg_house.png", optimize=True)
        print("Saved background: bg_house.png")


def chroma_key_green(img: Image.Image) -> Image.Image:
    """Flood-fill outer green screen + clean inner green gaps + despill border pixels."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    def is_bg_green(r, g, b):
        # Strong bright green dominance (neon green #00FF00 plus JPEG compression artifacts)
        return g > 130 and (g - max(r, b)) > 48

    def is_soft_green(r, g, b):
        return g > 95 and (g - max(r, b)) > 24

    visited = [[False] * w for _ in range(h)]
    q = deque()
    # Seed from all edges
    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_bg_green(r, g, b):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x]:
                r, g, b, _ = px[x, y]
                if is_bg_green(r, g, b):
                    visited[y][x] = True
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_soft_green(r, g, b):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Also remove enclosed bright neon-green pockets (between legs / arms)
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 0 and is_bg_green(r, g, b):
                px[x, y] = (0, 0, 0, 0)

    # Erode 1px of pure green fringe adjacent to transparent pixels & despill remaining edges
    to_clear = []
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            adj_trans = any(
                px[nx, ny][3] == 0
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))
            )
            if adj_trans and g > max(r, b) + 14:
                if g > 115 and (r + b) < 150:
                    to_clear.append((x, y))
                else:
                    # Despill green channel to neutral dark outline
                    new_g = min(g, int((r + b) * 0.52))
                    px[x, y] = (r, new_g, b, 255)
    for x, y in to_clear:
        px[x, y] = (0, 0, 0, 0)

    # Second pass gentle despill on any remaining edge green cast
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if g > max(r, b) + 18:
                adj_trans = any(
                    px[nx, ny][3] == 0
                    for nx, ny in (
                        (x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1),
                        (x - 1, y - 1), (x + 1, y + 1), (x - 1, y + 1), (x + 1, y - 1)
                    )
                )
                if adj_trans:
                    new_g = min(g, int(max(r, b) * 0.92))
                    px[x, y] = (r, new_g, b, 255)

    return rgba


def slice_horizontal_strip(rgba: Image.Image, expected_frames: int, out_w: int, out_h: int, foot_y: int, target_h: int):
    """Find opaque vertical columns, split into N sprites, scale crisply and foot-align."""
    w, h = rgba.size
    px = rgba.load()
    col_has_px = [False] * w
    for x in range(w):
        for y in range(h):
            if px[x, y][3] > 20:
                col_has_px[x] = True
                break

    segments = []
    in_seg = False
    start = 0
    for x in range(w):
        if col_has_px[x] and not in_seg:
            start = x
            in_seg = True
        elif not col_has_px[x] and in_seg:
            if x - start > 18:
                segments.append((start, x))
            in_seg = False
    if in_seg and w - start > 18:
        segments.append((start, w))

    # Fallback equal slicing if segments didn't split cleanly
    if len(segments) != expected_frames:
        print(f"  Segment count {len(segments)} != {expected_frames}, falling back to uniform cells")
        cell_w = w // expected_frames
        segments = [(i * cell_w, (i + 1) * cell_w) for i in range(expected_frames)]

    # Measure consistent reference height across frames so walk/run don't bob wildly
    crops = []
    heights = []
    for sx, ex in segments:
        sub = rgba.crop((sx, 0, ex, h))
        bbox = sub.getbbox()
        if not bbox:
            crops.append(Image.new("RGBA", (out_w, out_h), (0, 0, 0, 0)))
            continue
        tight = sub.crop(bbox)
        crops.append(tight)
        heights.append(tight.height)

    ref_h = max(heights) if heights else target_h
    scale = target_h / float(ref_h)

    frames = []
    for tight in crops:
        nw = max(1, int(round(tight.width * scale)))
        nh = max(1, int(round(tight.height * scale)))
        if nw > out_w - 4:
            s2 = (out_w - 4) / float(nw)
            nw = int(round(nw * s2))
            nh = int(round(nh * s2))
        resized = tight.resize((nw, nh), Image.Resampling.NEAREST)
        canvas = Image.new("RGBA", (out_w, out_h), (0, 0, 0, 0))
        ox = (out_w - nw) // 2
        oy = foot_y - nh
        canvas.paste(resized, (ox, oy), resized)
        frames.append(canvas)
    return frames


def create_raider_and_survivor_from_zombie(zombie_frames):
    """Stylize crisp HD-2D Raider (crimson-trimmed dark coat, gasmask goggles, crowbar/pipe) and Neutral Survivor (Rhodes cyan-slate parka)."""
    raider_frames = []
    survivor_frames = []
    for idx, zf in enumerate(zombie_frames):
        w, h = zf.size
        zpx = zf.load()
        ys = [y for y in range(h) for x in range(w) if zpx[x, y][3] > 20]
        top_y = min(ys) if ys else 20
        bot_y = max(ys) if ys else 118
        body_h = bot_y - top_y
        neck_y = top_y + int(body_h * 0.24)
        shoulder_y = top_y + int(body_h * 0.34)
        waist_y = top_y + int(body_h * 0.63)

        # Find head horizontal range
        head_xs = [x for y in range(top_y, neck_y) for x in range(w) if zpx[x, y][3] > 20]
        head_cx = (min(head_xs) + max(head_xs)) // 2 if head_xs else w // 2
        head_r = (max(head_xs) - min(head_xs)) // 2 if head_xs else 12

        # Find rightmost hand pixel for weapon placement
        hand_pts = [
            (x, y)
            for y in range(neck_y, waist_y)
            for x in range(w)
            if zpx[x, y][3] > 20
        ]
        hand_x = max(p[0] for p in hand_pts) if hand_pts else w // 2 + 20
        hand_ys = [p[1] for p in hand_pts if p[0] >= hand_x - 8]
        hand_y = sum(hand_ys) // len(hand_ys) if hand_ys else neck_y + 20

        # --- RAIDER (dark crimson-brown hooded marauder with amber eyes & tactical scarf) ---
        rf = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        rpx = rf.load()
        for y in range(h):
            for x in range(w):
                r, g, b, a = zpx[x, y]
                if a < 20:
                    continue
                lum = (r * 0.3 + g * 0.59 + b * 0.11) / 255.0
                if lum < 0.17:
                    rpx[x, y] = (18, 16, 24, 255)
                    continue
                # Detect original glowing yellow eyes
                if y < neck_y and r > 175 and g > 145 and b < 110:
                    rpx[x, y] = (255, 195, 60, 255)
                    continue
                # Detect original zombie fur collar (bright warm beige near neck & torso center)
                in_collar = (neck_y - 4 <= y <= shoulder_y + 4) and (abs(x - head_cx) <= head_r + 8)
                is_fur_tone = (r > g - 5 and r > b + 12 and lum > 0.35)
                if in_collar and is_fur_tone:
                    # Crimson tactical hood/scarf trim!
                    rpx[x, y] = (min(255, int(135 + lum * 105)), int(28 + lum * 32), int(34 + lum * 34), 255)
                elif y < neck_y:
                    # Dark hood / mask
                    v = int(26 + lum * 52)
                    rpx[x, y] = (v + 8, v + 2, v + 6, 255)
                elif y < waist_y:
                    # Rust-charcoal tactical jacket (keep shading detail!)
                    rpx[x, y] = (int(48 + lum * 78), int(34 + lum * 52), int(36 + lum * 50), 255)
                else:
                    # Dark leather boots & pants
                    v = int(28 + lum * 56)
                    rpx[x, y] = (v + 4, v + 2, v + 6, 255)

        dr = ImageDraw.Draw(rf)
        # Subtle trailing crimson scarf behind neck
        sway = (idx % 2) * 3
        dr.polygon([
            (head_cx - head_r + 2, neck_y + 2),
            (head_cx - head_r - 12, neck_y + 10 + sway),
            (head_cx - head_r - 10, neck_y + 16 + sway),
            (head_cx - head_r + 4, neck_y + 9),
        ], fill=(168, 36, 44, 255), outline=(22, 16, 24, 255))
        # Jagged metal baton/pipe gripped directly in hand
        if idx == 3:
            dr.line([(hand_x - 6, hand_y + 4), (min(w - 3, hand_x + 14), hand_y - 16)], fill=(18, 22, 30, 255), width=6)
            dr.line([(hand_x - 6, hand_y + 4), (min(w - 3, hand_x + 14), hand_y - 16)], fill=(156, 168, 182, 255), width=3)
        else:
            dr.line([(hand_x - 4, hand_y + 6), (min(w - 4, hand_x + 8), hand_y - 14)], fill=(18, 22, 30, 255), width=5)
            dr.line([(hand_x - 4, hand_y + 6), (min(w - 4, hand_x + 8), hand_y - 14)], fill=(140, 152, 168, 255), width=2)
        raider_frames.append(rf)

        # --- NEUTRAL SURVIVOR (Rhodes-allied arctic scout: navy parka, cyan fur collar/badge, warm skin) ---
        sf = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        spx = sf.load()
        for y in range(h):
            for x in range(w):
                r, g, b, a = zpx[x, y]
                if a < 20:
                    continue
                lum = (r * 0.3 + g * 0.59 + b * 0.11) / 255.0
                if lum < 0.17:
                    spx[x, y] = (16, 24, 36, 255)
                    continue
                in_collar = (neck_y - 4 <= y <= shoulder_y + 4) and (abs(x - head_cx) <= head_r + 8)
                is_fur_tone = (r > g - 5 and r > b + 12 and lum > 0.35)
                if in_collar and is_fur_tone:
                    # Bright Rhodes cyan scarf/collar
                    spx[x, y] = (int(48 + lum * 65), int(155 + lum * 85), int(185 + lum * 65), 255)
                elif y < top_y + 13:
                    # Slate-blue beanie
                    spx[x, y] = (int(36 + lum * 58), int(58 + lum * 78), int(84 + lum * 95), 255)
                elif y < neck_y:
                    # Healthy warm skin + goggles
                    spx[x, y] = (min(255, int(155 + lum * 88)), min(255, int(122 + lum * 76)), min(255, int(108 + lum * 64)), 255)
                elif y < waist_y:
                    # Cold slate-blue expedition jacket
                    spx[x, y] = (int(42 + lum * 70), int(64 + lum * 86), int(88 + lum * 96), 255)
                else:
                    # Dark expedition boots & trousers
                    spx[x, y] = (int(32 + lum * 52), int(40 + lum * 58), int(52 + lum * 68), 255)
        survivor_frames.append(sf)

    return raider_frames, survivor_frames


def process_enemies():
    # Zombie
    z_src = ARTIFACT_DIR / "zombie_sheet_raw_1798167690502.jpg"
    z_rgba = chroma_key_green(Image.open(z_src))
    z_frames = slice_horizontal_strip(z_rgba, 4, out_w=128, out_h=128, foot_y=120, target_h=96)
    for i, f in enumerate(z_frames):
        f.save(PUB / "enemies" / f"zombie_{i}.png")
    print("Saved 4 zombie frames")

    # Hound
    h_src = ARTIFACT_DIR / "hound_sheet_raw_1798167685656.jpg"
    h_rgba = chroma_key_green(Image.open(h_src))
    h_frames = slice_horizontal_strip(h_rgba, 4, out_w=144, out_h=96, foot_y=88, target_h=58)
    for i, f in enumerate(h_frames):
        f.save(PUB / "enemies" / f"hound_{i}.png")
    print("Saved 4 hound frames")

    # Raider & Survivor
    r_frames, s_frames = create_raider_and_survivor_from_zombie(z_frames)
    for i, f in enumerate(r_frames):
        f.save(PUB / "enemies" / f"raider_{i}.png")
    for i, f in enumerate(s_frames):
        f.save(PUB / "enemies" / f"survivor_{i}.png")
    print("Saved 4 raider & 4 survivor frames")


def process_frostleaf():
    src_root = OLD_DEMO / "godot" / "assets" / "characters" / "frostleaf"
    out_dir = PUB / "characters"

    # Copy base animations directly
    for anim in ["idle", "walk", "run", "jump"]:
        for f in sorted((src_root / anim).glob("*.png")):
            img = Image.open(f).convert("RGBA")
            idx = int(f.stem.split("_")[-1])
            img.save(out_dir / f"frostleaf_{anim}_{idx}.png")

    # Load crisp pixel weapon icons to composite into Frostleaf's hands!
    pistol_icon = Image.open(OLD_DEMO / "godot" / "assets" / "items" / "icons" / "pistol.png").convert("RGBA")
    mp5_icon = Image.open(OLD_DEMO / "godot" / "assets" / "items" / "icons" / "mp5.png").convert("RGBA")
    axe_icon = Image.open(OLD_DEMO / "godot" / "assets" / "items" / "icons" / "axe.png").convert("RGBA")

    # Trim transparent borders from weapons
    pistol_t = pistol_icon.crop(pistol_icon.getbbox()).resize((22, 16), Image.Resampling.NEAREST)
    mp5_t = mp5_icon.crop(mp5_icon.getbbox()).resize((32, 22), Image.Resampling.NEAREST)
    axe_t = axe_icon.crop(axe_icon.getbbox()).resize((34, 34), Image.Resampling.NEAREST)

    # Upgrade aim & aim_walk frames: place real tactical pistol & MP5 cleanly into outstretched hands (covering finger guns!)
    for anim in ["aim", "aim_walk"]:
        for f in sorted((src_root / anim).glob("*.png")):
            idx = int(f.stem.split("_")[-1])
            base = Image.open(f).convert("RGBA")
            # Trim pointing finger tips past x=80 in y=50..62 so weapon sits cleanly in hand
            bpx = base.load()
            for y in range(50, 62):
                for x in range(79, 96):
                    bpx[x, y] = (0, 0, 0, 0)
            # Pistol version
            p_frame = base.copy()
            p_frame.paste(pistol_t, (68, 49), pistol_t)
            p_frame.save(out_dir / f"frostleaf_{anim}_pistol_{idx}.png")
            # MP5 version
            m_frame = base.copy()
            m_frame.paste(mp5_t, (58, 48), mp5_t)
            m_frame.save(out_dir / f"frostleaf_{anim}_mp5_{idx}.png")

    # Synthesize 4 crisp Melee Axe Attack frames using clenched-fist run/idle stances (no finger guns!)
    run0 = Image.open(src_root / "run" / "run_00.png").convert("RGBA")
    run1 = Image.open(src_root / "run" / "run_01.png").convert("RGBA")
    walk1 = Image.open(src_root / "walk" / "walk_01.png").convert("RGBA")
    idle0 = Image.open(src_root / "idle" / "idle_00.png").convert("RGBA")

    axe_poses = [
        (idle0, axe_t.rotate(68, expand=True, resample=Image.Resampling.NEAREST), (14, 24), False),
        (run0, axe_t.rotate(18, expand=True, resample=Image.Resampling.NEAREST), (44, 14), False),
        (run0, axe_t.rotate(-48, expand=True, resample=Image.Resampling.NEAREST), (55, 36), True),
        (walk1, axe_t.rotate(-82, expand=True, resample=Image.Resampling.NEAREST), (48, 56), False),
    ]
    for i, (body, rot_axe, pos, with_slash) in enumerate(axe_poses):
        canvas = Image.new("RGBA", (96, 128), (0, 0, 0, 0))
        canvas.paste(body, (0, 0), body)
        canvas.paste(rot_axe, pos, rot_axe)
        if with_slash:
            dr = ImageDraw.Draw(canvas)
            # Crisp cyan-crimson frost cleave arc
            dr.arc([42, 20, 95, 92], start=-70, end=65, fill=(140, 235, 255, 220), width=5)
            dr.arc([46, 24, 92, 88], start=-65, end=58, fill=(235, 250, 255, 245), width=2)
        canvas.save(out_dir / f"frostleaf_axe_{i}.png")

    # High-craft HUD portrait from official Frostleaf reference art (image 6.png)
    ref_img_path = OLD_DEMO / "html_demo" / "assets_raw" / "character_ref" / "霜叶" / "图片和附件" / "image 6.png"
    if ref_img_path.exists():
        ref = Image.open(ref_img_path).convert("RGBA")
        rw, rh = ref.size
        # Crop squarely around head + red-black hoodie collar + headphones + fox ears
        crop = ref.crop((int(rw * 0.28), int(rh * 0.14), int(rw * 0.62), int(rh * 0.48)))
        bg = Image.new("RGBA", (128, 128), (18, 25, 38, 255))
        # Subtle tactical diagonal stripe
        bdr = ImageDraw.Draw(bg)
        bdr.polygon([(0, 90), (128, 45), (128, 128), (0, 128)], fill=(26, 36, 54, 255))
        crop_r = crop.resize((128, 128), Image.Resampling.LANCZOS)
        bg.paste(crop_r, (0, 0), crop_r)
        # Pixel-crisp downsample + upsample for subtle cohesive anime-pixel texture
        bg_small = bg.resize((64, 64), Image.Resampling.LANCZOS)
        bg_px = bg_small.resize((128, 128), Image.Resampling.NEAREST)
        # Blend 55% crisp + 45% smooth so eyes stay razor sharp
        portrait = Image.blend(bg, bg_px, 0.45)
        portrait.save(PUB / "ui" / "frostleaf_portrait.png")
        print("Saved frostleaf_portrait.png")

    print("Saved all upgraded Frostleaf animations!")


def create_exploration_props():
    """Craft crisp HD-2D pixel interactive exploration props: passcode safe, loose floorboard, barricade, lore terminal, campfire."""
    out = PUB / "props"

    def make_safe(unlocked: bool) -> Image.Image:
        img = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        # Heavy steel safe body
        d.rectangle([8, 10, 56, 58], fill=(54, 66, 80, 255), outline=(16, 22, 32, 255), width=2)
        d.rectangle([12, 14, 52, 54], fill=(68, 82, 98, 255), outline=(36, 44, 56, 255), width=2)
        # Top highlight
        d.line([(10, 12), (54, 12)], fill=(108, 126, 146, 255), width=2)
        # Keypad
        d.rectangle([36, 20, 48, 34], fill=(24, 32, 42, 255), outline=(14, 18, 26, 255))
        led = (70, 240, 160, 255) if unlocked else (255, 75, 65, 255)
        d.rectangle([39, 23, 45, 26], fill=led)
        # Dial / wheel
        d.ellipse([18, 24, 32, 38], fill=(95, 110, 126, 255), outline=(18, 24, 32, 255), width=2)
        if unlocked:
            d.rectangle([16, 18, 48, 50], fill=(22, 28, 36, 255))
            d.rectangle([22, 40, 38, 48], fill=(230, 190, 75, 255), outline=(20, 22, 28, 255))
        # Feet
        d.rectangle([12, 58, 20, 62], fill=(32, 38, 48, 255))
        d.rectangle([44, 58, 52, 62], fill=(32, 38, 48, 255))
        return img

    make_safe(False).save(out / "safe_locked.png")
    make_safe(True).save(out / "safe_open.png")

    def make_floorboard(pried: bool) -> Image.Image:
        img = Image.new("RGBA", (80, 28), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        if not pried:
            d.rectangle([6, 12, 74, 24], fill=(108, 76, 52, 255), outline=(22, 18, 16, 255), width=2)
            d.line([(24, 14), (28, 22)], fill=(30, 20, 14, 255), width=2)
            d.line([(50, 14), (46, 22)], fill=(30, 20, 14, 255), width=2)
            # Subtle lifted plank corner + glint
            d.polygon([(52, 12), (74, 6), (76, 14), (54, 18)], fill=(134, 96, 66, 255), outline=(22, 18, 16, 255))
            d.rectangle([62, 13, 66, 17], fill=(115, 225, 255, 255))
        else:
            d.rectangle([8, 14, 72, 25], fill=(20, 22, 28, 255), outline=(45, 34, 26, 255), width=2)
            d.polygon([(4, 6), (26, 14), (22, 20), (2, 12)], fill=(112, 78, 52, 255), outline=(22, 18, 16, 255))
        return img

    make_floorboard(False).save(out / "floorboard_loose.png")
    make_floorboard(True).save(out / "floorboard_pried.png")

    def make_barricade(broken: bool) -> Image.Image:
        img = Image.new("RGBA", (48, 112), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        # Door frame
        d.rectangle([6, 4, 42, 110], fill=(42, 48, 58, 255), outline=(16, 20, 28, 255), width=2)
        if not broken:
            d.rectangle([10, 8, 38, 108], fill=(82, 58, 42, 255), outline=(24, 18, 16, 255), width=2)
            # Crossed wooden barricade planks
            for y0, y1 in [(26, 36), (52, 42), (76, 86)]:
                d.polygon([(4, y0), (44, y1), (44, y1 + 10), (4, y0 + 10)], fill=(138, 96, 58, 255), outline=(24, 18, 14, 255))
                d.rectangle([8, y0 + 4, 11, y0 + 7], fill=(175, 185, 195, 255))
                d.rectangle([37, y1 + 4, 40, y1 + 7], fill=(175, 185, 195, 255))
        else:
            d.rectangle([10, 8, 38, 108], fill=(18, 22, 30, 255))
            d.polygon([(4, 24), (20, 32), (16, 42), (4, 34)], fill=(120, 82, 48, 255), outline=(24, 18, 14, 255))
            d.polygon([(28, 74), (44, 68), (44, 80), (30, 84)], fill=(120, 82, 48, 255), outline=(24, 18, 14, 255))
        return img

    make_barricade(False).save(out / "barricade_intact.png")
    make_barricade(True).save(out / "barricade_broken.png")

    # Lore terminal / data pad
    note = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    d = ImageDraw.Draw(note)
    d.rectangle([10, 12, 38, 42], fill=(48, 60, 76, 255), outline=(14, 18, 26, 255), width=2)
    d.rectangle([14, 16, 34, 30], fill=(42, 165, 195, 255), outline=(16, 28, 38, 255))
    d.line([(17, 20), (31, 20)], fill=(185, 250, 255, 255), width=2)
    d.line([(17, 25), (27, 25)], fill=(140, 230, 245, 255), width=2)
    d.rectangle([18, 34, 30, 38], fill=(245, 180, 65, 255))
    note.save(out / "lore_note.png")

    # Campfire barrel (warm survival barrel fire)
    fire = Image.new("RGBA", (64, 80), (0, 0, 0, 0))
    d = ImageDraw.Draw(fire)
    d.rectangle([14, 36, 50, 76], fill=(64, 74, 88, 255), outline=(16, 20, 28, 255), width=2)
    d.line([(14, 48), (50, 48)], fill=(40, 48, 58, 255), width=3)
    d.line([(14, 62), (50, 62)], fill=(40, 48, 58, 255), width=3)
    # Rust patches
    d.rectangle([20, 50, 32, 60], fill=(122, 68, 44, 255))
    # Pixel flame
    d.polygon([(18, 36), (24, 14), (32, 24), (36, 8), (44, 22), (46, 36)], fill=(255, 128, 32, 255), outline=(185, 55, 20, 255))
    d.polygon([(24, 36), (30, 18), (36, 24), (40, 36)], fill=(255, 220, 90, 255))
    fire.save(out / "campfire.png")

    # Contact sheet preview for visual inspection!
    sheet = Image.new("RGBA", (640, 280), (24, 32, 46, 255))
    samples = [
        ("characters/frostleaf_idle_0.png", (10, 10)),
        ("characters/frostleaf_aim_pistol_0.png", (110, 10)),
        ("characters/frostleaf_aim_mp5_0.png", (210, 10)),
        ("characters/frostleaf_axe_2.png", (310, 10)),
        ("ui/frostleaf_portrait.png", (430, 10)),
        ("enemies/zombie_1.png", (10, 145)),
        ("enemies/zombie_3.png", (140, 145)),
        ("enemies/hound_1.png", (270, 165)),
        ("enemies/raider_3.png", (415, 145)),
        ("enemies/survivor_0.png", (520, 145)),
    ]
    for rel, pos in samples:
        p = PUB / rel
        if p.exists():
            im = Image.open(p).convert("RGBA")
            sheet.paste(im, pos, im)
    sheet.save(PROJ / "assets_raw" / "sprite_inspection_sheet.png")
    print("Saved sprite_inspection_sheet.png")


if __name__ == "__main__":
    ensure_dirs()
    process_backgrounds()
    process_enemies()
    process_frostleaf()
    create_exploration_props()
    print("ALL ASSETS PROCESSED SUCCESSFULLY!")
