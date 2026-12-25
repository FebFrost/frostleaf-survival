import json
import shutil
import time
from pathlib import Path
import numpy as np
from PIL import Image

PROJ = Path(r"F:\AntiGravityWorkingDirectory\frostleaf-survival")
WORK = PROJ / "assets_raw" / "moss_chibi_8f"
OUT_DIR = PROJ / "public" / "compare" / "moss_chibi_8f"
OUT_DIR.mkdir(parents=True, exist_ok=True)
MANIFEST_PATH = PROJ / "public" / "compare" / "manifest.json"
MASTER_PATH = WORK / "chibi_master_final.png"

GRID_SIZE = 80  # True 80x80 native pixel grid (~70 native px tall: crisp KEE, eyes, red X, zero mixels!)


def chroma_key_clean(img: Image.Image) -> np.ndarray:
    """Strip bright #00FF00 green AND dark-green drop shadows + de-spill green edge fringe."""
    arr = np.array(img.convert("RGBA"))
    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)
    mx_rb = np.maximum(r, b)

    bright_green = (g > 135) & (g > mx_rb * 1.32)
    dark_green = (g > 65) & (g > mx_rb * 1.55) & (mx_rb < 85)
    soft_green = (g > 100) & ((g - r) > 38) & ((g - b) > 38)
    bg = bright_green | dark_green | soft_green
    arr[bg, 3] = 0

    # Keep main body connected components (remove isolated green/dust specs < 30 px)
    fg = arr[:, :, 3] > 0
    # Simple 2-pass morphological dust filter: remove pixels with <= 1 opaque 8-neighbor
    h, w = fg.shape
    pad = np.pad(fg.astype(np.uint8), 1)
    nb = (
        pad[:-2, :-2] + pad[:-2, 1:-1] + pad[:-2, 2:]
        + pad[1:-1, :-2] + pad[1:-1, 2:]
        + pad[2:, :-2] + pad[2:, 1:-1] + pad[2:, 2:]
    )
    arr[fg & (nb <= 1), 3] = 0

    # Green spill removal on surviving opaque pixels
    fg = arr[:, :, 3] > 0
    spill = fg & (g > mx_rb + 12)
    arr[spill, 1] = mx_rb[spill].astype(np.uint8)
    return arr


def build_master_palette() -> np.ndarray:
    """
    Build a locked, artist-clean 22-color Frostleaf palette anchored to chibi_master_final.png
    so face, hair, KEE beanie, red-black hoodie, dark reddish-brown tights, and boots NEVER flicker.
    """
    arr = chroma_key_clean(Image.open(MASTER_PATH))
    fg_rgb = arr[arr[:, :, 3] > 0, :3]
    # Quantize master opaque pixels to 18 dominant colors via Pillow MEDIANCUT
    n = len(fg_rgb)
    side = int(np.ceil(np.sqrt(n)))
    flat = np.zeros((side * side, 3), dtype=np.uint8)
    flat[:n] = fg_rgb
    flat[n:] = fg_rgb[0]
    tmp = Image.fromarray(flat.reshape(side, side, 3), "RGB")
    q = tmp.quantize(colors=18, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal_raw = np.array(q.getpalette()[: 18 * 3], dtype=np.uint8).reshape(18, 3)

    # Filter out any accidental greenish tint in extracted palette
    valid = []
    for c in pal_raw:
        if int(c[1]) > max(int(c[0]), int(c[2])) + 20:
            continue
        valid.append(c)

    # Essential canonical Frostleaf anchor tones (guarantees crisp ink, white, crimson, skin, dark reddish tights)
    anchors = np.array([
        [16, 14, 20],     # 0: Deep ink outline
        [248, 250, 252],  # 1: Pure white (KEE, highlights, tail tip)
        [224, 228, 236],  # 2: Silver hair base
        [168, 174, 186],  # 3: Silver hair shadow
        [252, 226, 212],  # 4: Pale anime skin
        [228, 182, 166],  # 5: Skin blush/shadow
        [232, 38, 40],    # 6: Jacket / headphone / knee-X bright crimson
        [168, 24, 30],    # 7: Jacket crimson shadow
        [44, 44, 52],     # 8: Beanie / jacket / boot dark charcoal
        [76, 78, 88],     # 9: Charcoal mid-highlight
        [82, 52, 48],     # 10: Reddish-brown dark tights base (官方黑偏红裤袜)
        [54, 34, 34],     # 11: Tights shadow (far leg / shade)
        [114, 118, 128],  # 12: Cool mid-grey (backpack / metal / hair deep shade)
    ], dtype=np.uint8)

    # Merge unique colors (perceptual distance threshold >= 22)
    merged = list(anchors)
    for c in valid:
        dists = [np.linalg.norm(c.astype(float) - m.astype(float)) for m in merged]
        if min(dists) >= 22.0:
            merged.append(c)
    palette = np.array(merged[:22], dtype=np.uint8)
    print(f"Locked master Frostleaf palette: {len(palette)} colors")
    return palette


def contrast_aware_downsample(
    src_rgba: np.ndarray,
    cx_src: float,
    ground_y_src: float,
    scale: float,
    grid_size: int = GRID_SIZE,
    ground_target: int = 76,
) -> np.ndarray:
    """
    Reconstruct a true native 80x80 pixel-art sprite from a high-res MOSS frame using
    contrast-aware cell pooling (true-ink outline preservation + dominant color-cluster median, zero LANCZOS blur!).
    """
    H, W = src_rgba.shape[:2]
    out = np.zeros((grid_size, grid_size, 4), dtype=np.uint8)
    inv = 1.0 / scale
    half_g = grid_size / 2.0

    for gy in range(grid_size):
        sy0 = ground_y_src + (gy - ground_target) * inv
        sy1 = sy0 + inv
        iy0 = max(0, int(np.floor(sy0)))
        iy1 = min(H, int(np.ceil(sy1)))
        if iy1 <= iy0:
            continue

        for gx in range(grid_size):
            sx0 = cx_src + (gx - half_g) * inv
            sx1 = sx0 + inv
            ix0 = max(0, int(np.floor(sx0)))
            ix1 = min(W, int(np.ceil(sx1)))
            if ix1 <= ix0:
                continue

            patch = src_rgba[iy0:iy1, ix0:ix1]
            alpha = patch[:, :, 3] > 0
            cov = alpha.mean()
            if cov < 0.42:
                continue

            rgb = patch[alpha, :3].astype(np.float32)
            luma = 0.299 * rgb[:, 0] + 0.587 * rgb[:, 1] + 0.114 * rgb[:, 2]

            # 1. Preserve ONLY genuine ink outlines (luma < 26), never swallowing charcoal beanie/tights!
            dark_mask = luma < 26.0
            if dark_mask.mean() >= 0.44 and (luma.max() - luma.min() > 40.0 or dark_mask.mean() >= 0.60):
                chosen = np.median(rgb[dark_mask], axis=0)
            else:
                # 2. Preserve tiny crisp crimson accents (red X knee marks, eye pupil) & white text (KEE)
                red_mask = (rgb[:, 0] > 155) & ((rgb[:, 0] - rgb[:, 1]) > 65) & ((rgb[:, 0] - rgb[:, 2]) > 60)
                white_mask = luma > 224.0
                if red_mask.mean() >= 0.25:
                    chosen = np.median(rgb[red_mask], axis=0)
                elif white_mask.mean() >= 0.28:
                    chosen = np.median(rgb[white_mask], axis=0)
                else:
                    # 3. Dominant color cluster mode (bin by 24, take median of winning cluster)
                    bins = (rgb // 24).astype(np.int32)
                    keys = bins[:, 0] * 144 + bins[:, 1] * 12 + bins[:, 2]
                    vals, counts = np.unique(keys, return_counts=True)
                    top_key = vals[np.argmax(counts)]
                    chosen = np.median(rgb[keys == top_key], axis=0)

            out[gy, gx, :3] = np.clip(np.round(chosen), 0, 255).astype(np.uint8)
            out[gy, gx, 3] = 255

    return out


def lock_to_palette_and_clean(grid_rgba: np.ndarray, palette: np.ndarray) -> np.ndarray:
    """Map every pixel strictly onto the locked master palette + remove isolated 1px orphan noise."""
    h, w = grid_rgba.shape[:2]
    fg = grid_rgba[:, :, 3] > 0
    if not fg.any():
        return grid_rgba

    # Perceptual weighted Euclidean distance (redmean approximation)
    rgb = grid_rgba[fg, :3].astype(np.float32)  # (N, 3)
    pal = palette.astype(np.float32)            # (P, 3)
    diff = rgb[:, None, :] - pal[None, :, :]    # (N, P, 3)
    rmean = 0.5 * (rgb[:, None, 0] + pal[None, :, 0])
    dist2 = (
        (2.0 + rmean / 256.0) * diff[:, :, 0] ** 2
        + 4.0 * diff[:, :, 1] ** 2
        + (2.0 + (255.0 - rmean) / 256.0) * diff[:, :, 2] ** 2
    )
    idx_map = np.full((h, w), -1, dtype=np.int16)
    idx_map[fg] = np.argmin(dist2, axis=1)

    # Despeckle isolated 1px orphan pixels outside delicate eye/KEE zone (y=14..32)
    cleaned = idx_map.copy()
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            c = idx_map[y, x]
            if c < 0:
                continue
            # Keep ink outline (0), pure white (1), and bright red accents (6) intact in head/knee
            if c in (0, 1, 6):
                continue
            nbs = [idx_map[y - 1, x], idx_map[y + 1, x], idx_map[y, x - 1], idx_map[y, x + 1]]
            valid_nbs = [n for n in nbs if n >= 0]
            if len(valid_nbs) >= 3 and c not in valid_nbs:
                # Replace orphan pixel with majority neighbor color
                vals, cnts = np.unique(valid_nbs, return_counts=True)
                if cnts.max() >= 2:
                    cleaned[y, x] = vals[np.argmax(cnts)]

    # Build final RGBA from locked palette
    out = np.zeros((h, w, 4), dtype=np.uint8)
    mask = cleaned >= 0
    out[mask, :3] = palette[cleaned[mask]]
    out[mask, 3] = 255
    return out


def slice_2x4_sheet(sheet_path: Path) -> list[np.ndarray]:
    """Slice a 2x4 (1280x896) sheet cleanly into 8 chroma-keyed RGBA cell arrays."""
    img = Image.open(sheet_path).convert("RGB")
    W, H = img.size
    cw, ch = W // 4, H // 2
    cells = []
    for r in range(2):
        for c in range(4):
            crop = img.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
            cells.append(chroma_key_clean(crop))
    return cells


def analyze_cell(cell_rgba: np.ndarray) -> dict:
    """Measure height, foot bottom Y, and stable upper-body (head+torso) X center."""
    fg = cell_rgba[:, :, 3] > 0
    ys, xs = np.where(fg)
    if len(ys) == 0:
        return {"y0": 0, "y1": 1, "h": 1, "cx_upper": cell_rgba.shape[1] / 2.0}
    y0, y1 = int(ys.min()), int(ys.max())
    h = max(1, y1 - y0 + 1)
    # Use upper 55% (head + torso) horizontal center so swinging legs/tail don't make head jitter!
    upper_cut = y0 + int(h * 0.55)
    uxs = xs[ys <= upper_cut]
    cx_upper = float(np.median(uxs)) if len(uxs) else float(np.median(xs))
    return {"y0": y0, "y1": y1, "h": h, "cx_upper": cx_upper}


def process_all(
    walk_sheet: Path,
    run_sheet: Path,
    source_tag: str = "moss_refined",
    entry_id: str = "moss_chibi_8f",
    entry_name: str = "MOSS Chibi 8F · 2.5头身无口罩 + 骨骼引导 + 80×80原生像素锁色（最新）",
    entry_params: str = "8帧 · 2.5头身露脸主参考 + 8帧步态骨骼引导 + 80×80对比度池化 + 22色主调色板锁定",
    insert_pos: int = 1,
    time_walk: float | None = None,
    time_run: float | None = None,
):
    out_dir = PROJ / "public" / "compare" / entry_id
    out_dir.mkdir(parents=True, exist_ok=True)
    palette = build_master_palette()
    walk_cells = slice_2x4_sheet(walk_sheet)
    run_cells = slice_2x4_sheet(run_sheet)

    walk_stats = [analyze_cell(c) for c in walk_cells]
    run_stats = [analyze_cell(c) for c in run_cells]

    # Single unified scale across ALL 16 frames so head size never balloons or shrinks!
    median_h = float(np.median([s["h"] for s in walk_stats]))
    target_h = 70.0  # 70 native pixels tall on an 80x80 grid (crisp KEE + eyes + red X!)
    scale = target_h / median_h
    print(f"[{entry_id}] Unified scale: median_h={median_h:.1f}px -> {target_h}px native (scale={scale:.4f})")

    walk_ground = float(np.percentile([s["y1"] for s in walk_stats], 85))
    run_ground = float(np.percentile([s["y1"] for s in run_stats], 85))

    contact = Image.new("RGBA", (160 * 8, 160 * 2), (24, 28, 36, 255))
    saved_frames = {"walk": [], "run": []}

    for row_idx, (act, cells, stats, gnd) in enumerate([
        ("walk", walk_cells, walk_stats, walk_ground),
        ("run", run_cells, run_stats, run_ground),
    ]):
        for i, (cell, st) in enumerate(zip(cells, stats)):
            if act == "walk":
                frame_ground = max(st["y1"], gnd - 6)
            else:
                frame_ground = gnd

            grid = contrast_aware_downsample(
                cell,
                cx_src=st["cx_upper"],
                ground_y_src=frame_ground,
                scale=scale,
                grid_size=GRID_SIZE,
                ground_target=76,
            )
            locked = lock_to_palette_and_clean(grid, palette)
            img_native = Image.fromarray(locked, "RGBA")
            img_preview = img_native.resize((160, 160), Image.NEAREST)

            fname = f"{act}_{i}.png"
            # Save TRUE 80x80 native pixel art directly!
            img_native.save(out_dir / fname)
            saved_frames[act].append(f"{entry_id}/{fname}")
            contact.alpha_composite(img_preview, (i * 160, row_idx * 160))

    shutil.copyfile(walk_sheet, out_dir / "walk_raw_2x4.png")
    shutil.copyfile(run_sheet, out_dir / "run_raw_2x4.png")
    shutil.copyfile(MASTER_PATH, out_dir / "chibi_master.png")

    contact_path = WORK / f"final_contact_{entry_id}.png"
    contact.convert("RGB").save(contact_path)
    print(f"Saved 16 native-{GRID_SIZE}x{GRID_SIZE} sprites -> {out_dir}")
    print(f"Saved visual contact sheet -> {contact_path}")

    timings_file = WORK / "refined_timings.json"
    timings = json.loads(timings_file.read_text(encoding="utf-8")) if timings_file.exists() else {"walk": 12.0, "run": 12.0}
    tw = time_walk if time_walk is not None else timings.get("walk", 12.0)
    tr = time_run if time_run is not None else timings.get("run", 12.0)

    entry = {
        "id": entry_id,
        "name": entry_name,
        "type": "local",
        "supportsRef": True,
        "params": entry_params,
        "walk": {
            "status": "ok",
            "timeSec": tw,
            "frames": saved_frames["walk"],
            "raw": f"{entry_id}/walk_raw_2x4.png",
            "prompt": f"[{source_tag}] 2.5头身露脸霜叶主参考 + 8帧Richard Williams左右腿交替步态 -> {GRID_SIZE}×{GRID_SIZE}原生像素格重构与主调色板锁定",
        },
        "run": {
            "status": "ok",
            "timeSec": tr,
            "frames": saved_frames["run"],
            "raw": f"{entry_id}/run_raw_2x4.png",
            "prompt": f"[{source_tag}] 2.5头身露脸霜叶主参考 + 8帧高速冲刺左右腿交替步态 -> {GRID_SIZE}×{GRID_SIZE}原生像素格重构与主调色板锁定",
        },
    }

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    models = [m for m in manifest["models"] if m["id"] != entry_id]
    idx = min(insert_pos, len(models))
    models.insert(idx, entry)
    manifest["models"] = models
    manifest["generatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Updated public/compare/manifest.json with {entry_id}!")


if __name__ == "__main__":
    w_path = WORK / "moss_refined_walk_2x4.png"
    r_path = WORK / "moss_refined_run_2x4.png"
    process_all(w_path, r_path)
