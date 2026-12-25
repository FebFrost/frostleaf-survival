import json
import sys
import time
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_model_benchmark as bm

OUT_ROOT = bm.OUT_ROOT
MANIFEST_PATH = OUT_ROOT / "manifest.json"


def slice_top_row_facing_right(img: Image.Image, out_dir: Path, prefix: str, cols: int):
    """For 2-row sheets like Anima: crop top half, flip horizontally so sprite faces right, slice cleanly."""
    w, h = img.size
    top_half = img.crop((0, 0, w, h // 2))
    rgba = bm.auto_chroma_key(top_half)
    cw = w // cols
    crops = []
    heights = []
    for i in range(min(4, cols)):
        sub = rgba.crop((i * cw, 0, (i + 1) * cw, rgba.height))
        bb = sub.getbbox()
        if bb:
            t = sub.crop(bb).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            crops.append(t)
            heights.append(t.height)
    ref_h = max(heights) if heights else 96
    out_w, out_h, target_h, foot_y = 128, 128, 102, 118
    scale = target_h / float(ref_h)
    paths = []
    for idx, t in enumerate(crops):
        nw = max(1, int(round(t.width * scale)))
        nh = max(1, int(round(t.height * scale)))
        if nw > out_w - 8:
            s2 = (out_w - 8) / float(nw)
            nw = int(round(nw * s2))
            nh = int(round(nh * s2))
        rs = t.resize((nw, nh), Image.Resampling.NEAREST)
        canvas = Image.new("RGBA", (out_w, out_h), (0, 0, 0, 0))
        canvas.paste(rs, ((out_w - nw) // 2, foot_y - nh), rs)
        fname = f"{prefix}_{idx}.png"
        canvas.save(out_dir / fname)
        paths.append(fname)
    return paths


def main():
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))

    # 1. Fix Anima slicing (2x5 walk, 2x4 run -> top row, facing right)
    anima_dir = OUT_ROOT / "anima"
    for m in manifest["models"]:
        if m["id"] == "anima":
            if (anima_dir / "walk_raw.png").exists():
                m["walk"]["frames"] = [f"anima/{f}" for f in slice_top_row_facing_right(Image.open(anima_dir / "walk_raw.png"), anima_dir, "walk", 5)]
            if (anima_dir / "run_raw.png").exists():
                m["run"]["frames"] = [f"anima/{f}" for f in slice_top_row_facing_right(Image.open(anima_dir / "run_raw.png"), anima_dir, "run", 4)]
            print("Re-sliced Anima top row facing right!")

    # 2. Free Qwen21 & Anima VRAM, then run Z-Image Turbo cleanly!
    for s in bm.STUDIOS:
        bm.free_engine_vram(s)

    zt_studio = next(s for s in bm.STUDIOS if s["id"] == "zturbo")
    zt_dir = OUT_ROOT / "zturbo"
    zt_dir.mkdir(exist_ok=True)
    zt_entry = next(m for m in manifest["models"] if m["id"] == "zturbo")

    for act in ("walk", "run"):
        payload, pos = bm.build_prompts("zturbo", act, None)
        zt_entry["params"] = f"{payload['width']}×{payload['height']} · {payload['steps']} steps · CFG {payload['cfg']}"
        try:
            raw_bytes, elapsed = bm.submit_and_wait(zt_studio, payload, timeout_sec=120)
            raw_path = zt_dir / f"{act}_raw.png"
            raw_path.write_bytes(raw_bytes)
            im = Image.open(raw_path).convert("RGB")
            frames = bm.slice_4_frames(im, zt_dir, act)
            zt_entry[act] = {
                "status": "ok",
                "timeSec": elapsed,
                "frames": [f"zturbo/{f}" for f in frames],
                "raw": f"zturbo/{act}_raw.png",
                "prompt": pos,
            }
        except Exception as ex:
            print(f"  [ERR] zturbo/{act}: {ex}")
            zt_entry[act] = {"status": "error", "error": str(ex), "timeSec": None, "frames": [], "raw": None, "prompt": pos}

    bm.free_engine_vram(zt_studio)
    manifest["generatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print("Finished benchmark cleanup!")


if __name__ == "__main__":
    main()
