import json
import sys
import time
import urllib.request
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_props_benchmark as pb

OUT_ROOT = pb.OUT_ROOT
MANIFEST_PATH = OUT_ROOT / "manifest.json"


def submit_exact(studio: dict, payload: dict, timeout_sec: int = 90) -> tuple[bytes, float]:
    """Submit to studio /render and fetch the EXACT output filename from engine /history/{prompt_id}."""
    sp = studio["studio_port"]
    ep = studio["engine_port"]
    prefix = studio["engine_prefix"]
    base = f"http://127.0.0.1:{sp}"
    t0 = time.time()
    resp = pb.http_json(f"{base}/render", f"127.0.0.1:{sp}", origin=base, payload=payload, timeout=30)
    if "error" in resp:
        raise RuntimeError(resp["error"])
    pid = resp["prompt_id"]
    deadline = t0 + timeout_sec
    while time.time() < deadline:
        time.sleep(1.5)
        try:
            hist = pb.http_json(f"http://127.0.0.1:{ep}{prefix}history/{pid}", f"127.0.0.1:{ep}", timeout=8)
        except Exception:
            continue
        if pid in hist:
            job = hist[pid]
            if job.get("status", {}).get("status_str") == "error":
                raise RuntimeError(f"Job {pid} failed")
            for out in job.get("outputs", {}).values():
                imgs = out.get("images", [])
                if imgs:
                    fname = imgs[0]["filename"]
                    elapsed = round(time.time() - t0, 1)
                    req = urllib.request.Request(f"{base}/image?name={fname}", headers={"Host": f"127.0.0.1:{sp}"})
                    with pb.OPENER.open(req, timeout=30) as r:
                        return r.read(), elapsed
    raise TimeoutError(f"Timeout {timeout_sec}s on {studio['id']}")


def main():
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    for s in pb.STUDIOS:
        pb.free_vram(s)

    # 1. Re-run MOSS door, ground, vehicle WITHOUT background reference image (clean isolated props!)
    moss_studio = next(s for s in pb.STUDIOS if s["id"] == "moss")
    moss_entry = next(m for m in manifest["models"] if m["id"] == "moss")
    moss_entry["name"] = "MOSS Image (本地 · HD-2D 像素)"
    moss_dir = OUT_ROOT / "moss"

    for cid in ("door", "ground", "vehicle"):
        cat = next(c for c in pb.CATEGORIES if c["id"] == cid)
        for v_idx, vkey in enumerate(("v1", "v2")):
            # Clean text-to-image prompt (remove "参考图1" phrase so MOSS doesn't hallucinate reference background)
            pos = cat["versions"][vkey]["zh"].replace("参考图1的", "冷蓝雪原末日风格，").replace("参考图1", "冷蓝雪原末日")
            w, h = cat["size"]
            payload = {
                "positive": pos,
                "width": w,
                "height": h,
                "steps": 10,
                "cfg": 1,
                "turbo": 1,
                "seed": 9500 + v_idx * 17 + len(cid) * 13,
                "references": [],
            }
            try:
                raw_bytes, elapsed = submit_exact(moss_studio, payload, timeout_sec=60)
                raw_fname = f"{cid}_{vkey}_raw.png"
                (moss_dir / raw_fname).write_bytes(raw_bytes)
                im = Image.open(moss_dir / raw_fname).convert("RGB")
                if cat["transparent"]:
                    cut = pb.chroma_key_and_trim(im)
                    cut_fname = f"{cid}_{vkey}.png"
                    cut.save(moss_dir / cut_fname)
                    final_rel = f"moss/{cut_fname}"
                else:
                    final_rel = f"moss/{raw_fname}"
                moss_entry["items"][cid][vkey] = {
                    "status": "ok",
                    "file": final_rel,
                    "raw": f"moss/{raw_fname}",
                    "timeSec": elapsed,
                    "size": f"{w}×{h}",
                    "prompt": pos,
                }
                print(f"  [OK] moss clean {cid}/{vkey} in {elapsed}s")
            except Exception as ex:
                print(f"  [ERR] moss {cid}/{vkey}: {ex}")
    pb.free_vram(moss_studio)

    # 2. Try Qwen 2.1 pure text-to-image (much faster & lighter VRAM than ref-edit!)
    qwen_studio = next(s for s in pb.STUDIOS if s["id"] == "qwen21")
    qwen_entry = next((m for m in manifest["models"] if m["id"] == "qwen21"), None)
    if qwen_entry is None:
        qwen_entry = {"id": "qwen21", "name": "Qwen Image 2.1 Turbo (本地 · 文生图)", "status": "done", "note": "", "items": {c["id"]: {"v1": None, "v2": None} for c in pb.CATEGORIES}}
        manifest["models"].append(qwen_entry)
    else:
        qwen_entry["name"] = "Qwen Image 2.1 Turbo (本地 · 文生图)"
    qwen_dir = OUT_ROOT / "qwen21"
    qwen_dir.mkdir(exist_ok=True)

    # Clear any stuck Qwen21 queue first
    try:
        req = urllib.request.Request("http://127.0.0.1:8229/queue", data=json.dumps({"clear": True}).encode(), headers={"Content-Type": "application/json"})
        pb.OPENER.open(req, timeout=5).read()
    except Exception:
        pass

    if pb.wake_qwen21_if_needed():
        qwen_ok = True
        for c_idx, cat in enumerate(pb.CATEGORIES):
            if not qwen_ok:
                break
            cid = cat["id"]
            w, h = cat["size"]
            qw = max(512, (int(w * 0.75) // 32) * 32)
            qh = max(384, (int(h * 0.75) // 32) * 32)
            for v_idx, vkey in enumerate(("v1", "v2")):
                pos = cat["versions"][vkey]["zh"].replace("参考图1的", "冷蓝雪原末日风格，").replace("参考图1", "冷蓝雪原末日")
                payload = {
                    "positive": pos,
                    "negative": "模糊, 3D写实, 倾斜透视, 地面阴影, 渐变背景, 文字, 人物",
                    "width": qw,
                    "height": qh,
                    "steps": 8,
                    "cfg": 1,
                    "variant": "turbo",
                    "seed": 9800 + c_idx * 10 + v_idx,
                    "references": [],
                }
                try:
                    raw_bytes, elapsed = submit_exact(qwen_studio, payload, timeout_sec=75)
                    raw_fname = f"{cid}_{vkey}_raw.png"
                    (qwen_dir / raw_fname).write_bytes(raw_bytes)
                    im = Image.open(qwen_dir / raw_fname).convert("RGB")
                    if cat["transparent"]:
                        cut = pb.chroma_key_and_trim(im)
                        cut_fname = f"{cid}_{vkey}.png"
                        cut.save(qwen_dir / cut_fname)
                        final_rel = f"qwen21/{cut_fname}"
                    else:
                        final_rel = f"qwen21/{raw_fname}"
                    qwen_entry["items"][cid][vkey] = {
                        "status": "ok",
                        "file": final_rel,
                        "raw": f"qwen21/{raw_fname}",
                        "timeSec": elapsed,
                        "size": f"{qw}×{qh}",
                        "prompt": pos,
                    }
                    print(f"  [OK] qwen21 {cid}/{vkey} in {elapsed}s")
                except Exception as ex:
                    print(f"  [ERR] qwen21 {cid}/{vkey}: {ex}")
                    qwen_entry["items"][cid][vkey] = {"status": "error", "error": str(ex), "prompt": pos}
                    qwen_entry["note"] = "Qwen 2.1 在 16GB 显存下推理耗时较长/受限"
                    qwen_ok = False
                    break
                pb.save_manifest(manifest)
        pb.free_vram(qwen_studio)
        qwen_entry["status"] = "done"

    # Ensure ZTurbo diagnostic card exists once
    if not any(m["id"] == "zturbo" for m in manifest["models"]):
        manifest["models"].append({
            "id": "zturbo",
            "name": "Z-Image Turbo (本地 · 加载器异常)",
            "status": "error",
            "note": "本地 UNETLoader 加载 safetensors 触发 PyO3 Panic（需修复权重加载配置后可用）",
            "items": {},
        })

    pb.save_manifest(manifest)
    print("POLISH BENCHMARK COMPLETE!")


if __name__ == "__main__":
    main()
