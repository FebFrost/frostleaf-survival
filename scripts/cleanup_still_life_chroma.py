from collections import deque
from pathlib import Path
from PIL import Image

OUT_ROOT = Path(r"F:\AntiGravityWorkingDirectory\frostleaf-survival\public\still_life_compare")

# Props that have hollow structural gaps (legs, railings, branches) where chroma green pockets can get trapped
HOLLOW_PROPS = {
    "street_lamp", "tree", "bush", "workbench", "quest_board", "bed", "hospital_bed", "stairs", "table"
}
# Props with green/cyan glowing screens or beacons where interior pockets should NOT be aggressively removed
PROTECT_INTERIOR = {"lore_note", "supply_beacon", "service_counter"}


def clean_one(raw_path: Path, out_path: Path, pid: str) -> tuple[int, int]:
    im = Image.open(raw_path).convert("RGBA")
    w, h = im.size
    px = im.load()

    samples = [px[cx, cy][:3] for cx in (2, w - 3, w // 2) for cy in (2, h - 3)]
    bg_r = sorted(s[0] for s in samples)[len(samples) // 2]
    bg_g = sorted(s[1] for s in samples)[len(samples) // 2]
    bg_b = sorted(s[2] for s in samples)[len(samples) // 2]
    is_green = bg_g > 120 and (bg_g - max(bg_r, bg_b)) > 34

    def is_bg_border(r, g, b):
        if is_green:
            return g > 105 and (g - max(r, b)) > 24
        return abs(r - bg_r) + abs(g - bg_g) + abs(b - bg_b) < 105

    visited = [[False] * w for _ in range(h)]
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg_border(*px[x, y][:3]):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x] and is_bg_border(*px[x, y][:3]):
                visited[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                if is_bg_border(*px[nx, ny][:3]):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    if is_green and pid not in PROTECT_INTERIOR:
        # Remove interior green/lime chroma pockets cleanly
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if pid in HOLLOW_PROPS:
                    # Catch both pure #00FF00 and Krea2's warm lime chroma green (e.g. rgb(105, 240, 45))
                    if g > 165 and (g - max(r, b)) > 65 and b < 115 and r < 155:
                        px[x, y] = (0, 0, 0, 0)
                else:
                    if g > 185 and (g - max(r, b)) > 110 and r < 80 and b < 80:
                        px[x, y] = (0, 0, 0, 0)

    if is_green:
        # 2-pass edge fringe cleanup & despill
        for _ in range(2):
            to_del = []
            for y in range(1, h - 1):
                for x in range(1, w - 1):
                    r, g, b, a = px[x, y]
                    if a == 0:
                        continue
                    if any(px[nx, ny][3] == 0 for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))):
                        if g > max(r, b) + 16:
                            if g > 130 and (r + b) < 185 and b < 95:
                                to_del.append((x, y))
                            else:
                                px[x, y] = (r, min(g, int((r + b) * 0.52)), b, 255)
            for x, y in to_del:
                px[x, y] = (0, 0, 0, 0)

    bb = im.getbbox()
    if bb:
        pad = 6
        x0, y0 = max(0, bb[0] - pad), max(0, bb[1] - pad)
        x1, y1 = min(w, bb[2] + pad), min(h, bb[3] + pad)
        im = im.crop((x0, y0, x1, y1))
    im.save(out_path)
    return im.size


def main():
    for model in ("moss", "krea2", "anima"):
        mdir = OUT_ROOT / model
        if not mdir.exists():
            continue
        for raw in sorted(mdir.glob("*_raw.png")):
            pid = raw.name[:-8]
            sz = clean_one(raw, mdir / f"{pid}.png", pid)
            print(f"  [CLEAN] {model}/{pid} -> {sz}", flush=True)


if __name__ == "__main__":
    main()
