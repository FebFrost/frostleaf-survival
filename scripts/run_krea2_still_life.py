import json
import subprocess
import sys
import time
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import run_still_life_benchmark as sl

KREA_PY = r"F:\ComfyUIDesktop-Workspace\ComfyUI\ComfyUI\.venv\Scripts\python.exe"
KREA_SERVER = r"E:\Krea2Local\studio\server.py"
KREA_CWD = r"E:\Krea2Local"


def ensure_krea2_studio():
    try:
        sl.http_json("http://127.0.0.1:8210/state", "127.0.0.1:8210", timeout=3)
        print("  [Krea2] Studio :8210 already up", flush=True)
        return None
    except Exception:
        pass
    print("  [Krea2] Starting headless studio :8210 (no --open)...", flush=True)
    proc = subprocess.Popen(
        [KREA_PY, KREA_SERVER],
        cwd=KREA_CWD,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        creationflags=subprocess.CREATE_NO_WINDOW,
    )
    for _ in range(25):
        time.sleep(1.0)
        try:
            st = sl.http_json("http://127.0.0.1:8210/state", "127.0.0.1:8210", timeout=3)
            if st is not None:
                print("  [Krea2] Studio :8210 ready!", flush=True)
                return proc
        except Exception:
            pass
    proc.terminate()
    raise RuntimeError("Failed to start Krea 2 studio :8210")


def main():
    manifest = json.loads(sl.MANIFEST_PATH.read_text(encoding="utf-8"))
    krea_studio = next(s for s in sl.STUDIOS if s["id"] == "krea2")
    krea_entry = next(m for m in manifest["models"] if m["id"] == "krea2")
    kdir = sl.OUT_ROOT / "krea2"
    kdir.mkdir(parents=True, exist_ok=True)

    # Free all engines first so Krea 2 gets full 16GB VRAM
    for s in sl.STUDIOS:
        sl.free_vram(s)

    proc = ensure_krea2_studio()
    try:
        for p_idx, prop in enumerate(sl.PROPS):
            pid = prop["id"]
            existing = krea_entry["items"].get(pid)
            if existing and existing.get("status") == "ok" and (kdir / f"{pid}.png").exists():
                print(f"  [SKIP] krea2/{pid} already ok", flush=True)
                continue
            seed = 7500 + p_idx * 7
            payload = sl.build_payload("krea2", prop, seed)
            try:
                raw_bytes, elapsed = sl.submit_exact(krea_studio, payload, timeout_sec=90)
                raw_name = f"{pid}_raw.png"
                (kdir / raw_name).write_bytes(raw_bytes)
                im = Image.open(kdir / raw_name).convert("RGB")
                if pid == "lore_note":
                    # Border-only flood-fill to preserve glowing green CRT screens
                    rgba = im.convert("RGBA")
                    w, h = rgba.size
                    px = rgba.load()
                    from collections import deque
                    vis = [[False] * w for _ in range(h)]
                    q = deque()
                    ok = lambda r, g, b: g > 108 and (g - max(r, b)) > 26
                    for x in range(w):
                        for y in (0, h - 1):
                            if ok(*px[x, y][:3]):
                                vis[y][x] = True
                                q.append((x, y))
                    for y in range(h):
                        for x in (0, w - 1):
                            if not vis[y][x] and ok(*px[x, y][:3]):
                                vis[y][x] = True
                                q.append((x, y))
                    while q:
                        cx, cy = q.popleft()
                        px[cx, cy] = (0, 0, 0, 0)
                        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                            if 0 <= nx < w and 0 <= ny < h and not vis[ny][nx] and ok(*px[nx, ny][:3]):
                                vis[ny][nx] = True
                                q.append((nx, ny))
                    bb = rgba.getbbox()
                    cut = rgba.crop((max(0, bb[0] - 6), max(0, bb[1] - 6), min(w, bb[2] + 6), min(h, bb[3] + 6))) if bb else rgba
                else:
                    cut = sl.chroma_key_and_trim(im, preserve_green_led=(pid in ("supply_beacon", "service_counter")))
                cut_name = f"{pid}.png"
                cut.save(kdir / cut_name)
                krea_entry["items"][pid] = {
                    "status": "ok",
                    "file": f"krea2/{cut_name}",
                    "raw": f"krea2/{raw_name}",
                    "timeSec": elapsed,
                }
                print(f"  [OK] krea2/{pid} ({elapsed}s, {cut.size})", flush=True)
            except Exception as ex:
                print(f"  [ERR] krea2/{pid}: {ex}", flush=True)
                krea_entry["items"][pid] = {"status": "error", "error": str(ex)}
            sl.save_manifest(manifest)
    finally:
        sl.free_vram(krea_studio)
        if proc is not None:
            proc.terminate()
            print("  [Krea2] Stopped temporary headless studio :8210", flush=True)

    print("KREA 2 STILL-LIFE COMPLETE!", flush=True)


if __name__ == "__main__":
    main()
