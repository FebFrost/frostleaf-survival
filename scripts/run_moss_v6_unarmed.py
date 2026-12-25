import json
import sys
import time
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_model_benchmark as bm
import run_moss_v5_exact as v5

PROJ = bm.PROJ
WORK_DIR = PROJ / "assets_raw" / "moss_v4_work"
OUT_ROOT = bm.OUT_ROOT
MANIFEST_PATH = OUT_ROOT / "manifest.json"
MOSS_STUDIO = next(s for s in bm.STUDIOS if s["id"] == "moss")


def main():
    # Use ONLY clean_frostleaf_single.png (ZERO weapons in reference!) so Frame 1 never spawns a stray axe!
    ref_clean = bm.upload_ref(MOSS_STUDIO, WORK_DIR / "clean_frostleaf_single.png")

    out_dir = OUT_ROOT / "moss_v6_unarmed"
    out_dir.mkdir(exist_ok=True)

    entry = {
        "id": "moss_v6_unarmed",
        "name": "MOSS v6 · 无武器纯净三视图（4帧全统一 · 推荐）",
        "type": "local",
        "supportsRef": True,
        "params": "1280×640 · 10 steps · CFG 1 · 单无武器参考图",
        "walk": {},
        "run": {},
    }

    for act in ("walk", "run"):
        is_walk = act == "walk"
        act_desc = (
            "4帧循环侧视行走动画（4帧全部严格纯右侧面朝右，绝不画正面！第1帧右脚向前迈步左臂前摆；第2帧双腿交错重心微沉；第3帧左脚向前迈步右臂前摆；第4帧抬脚过渡回到第1帧）"
            if is_walk
            else "4帧循环侧视高速奔跑动画（4帧全部严格纯右侧面朝右前倾冲刺，绝不画正面！第1帧右腿大步前跨腾空；第2帧前脚着地缓冲；第3帧左腿大步前跨腾空；第4帧后蹬腾空过渡，红黑外套下摆与蓬松银黑狐尾向后飘扬）"
        )
        pos = (
            f"2D横版动作游戏高清二次元像素精灵表（Sprite Sheet），单行1×4水平等距排列4个角色帧。"
            f"铁律：4帧全部必须严格纯侧面朝向右方（right-facing side profile），绝不画正面，4帧红黑外套配色、帽子KEE字样、红耳机、膝盖红X护膝、短靴与身高基线100%完全一致。"
            f"角色严格还原图1《明日方舟》霜叶：银白短发、黑色带KEE字样毛线帽与黑狐耳（耳内暗红）、红色头戴耳机、红袖黑身宽松冬装外套、灰色内搭、黑偏红裤袜带红X护膝、黑色系带短靴、蓬松银灰黑尖大狐尾、红瞳，双手完全空手、无任何武器。"
            f"画风：3.5头身精致高密HD-2D像素画（类似Eastward与合金弹头），锐利1px深色像素描边，干净2-3档赛璐璐明暗色块。"
            f"动作：{act_desc}。4帧间距均匀互不重叠。"
            f"背景必须是100%纯平亮荧光绿（#00FF00），无渐变、无网格线、无地面阴影、无文字、无边框。"
        )
        payload = {
            "positive": pos,
            "width": 1280,
            "height": 640,
            "steps": 10,
            "cfg": 1,
            "turbo": 1,
            "seed": 9611 if is_walk else 9612,
            "references": [
                {"file": ref_clean, "label": "主角霜叶的完整外观与红黑服饰配色（仅参考外貌与服装细节，忽略其正面站姿，输出的4帧全部必须严格纯侧面朝右且完全空手）"},
            ],
        }
        raw_bytes, elapsed = v5.submit_and_wait_exact(MOSS_STUDIO, payload, timeout_sec=180)
        raw_path = out_dir / f"{act}_raw.png"
        raw_path.write_bytes(raw_bytes)
        im = Image.open(raw_path).convert("RGB")
        frames = bm.slice_4_frames(im, out_dir, act)
        entry[act] = {
            "status": "ok",
            "timeSec": elapsed,
            "frames": [f"moss_v6_unarmed/{f}" for f in frames],
            "raw": f"moss_v6_unarmed/{act}_raw.png",
            "prompt": pos,
        }

    bm.free_engine_vram(MOSS_STUDIO)

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    filtered = [m for m in manifest["models"] if m["id"] != "moss_v6_unarmed"]
    baseline = [m for m in filtered if m["id"] == "baseline"]
    others = [m for m in filtered if m["id"] != "baseline"]
    manifest["models"] = baseline + [entry] + others
    manifest["generatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print("MOSS v6 UNARMED COMPLETE!")


if __name__ == "__main__":
    main()
