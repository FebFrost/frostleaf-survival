from collections import deque
from pathlib import Path
from PIL import Image

ARTIFACTS = Path(r"C:\Users\FebFrost\.gemini\antigravity\brain\7faadc2a-a9f1-429b-8d73-b9c64df54792")
NB_DIR = Path(r"F:\AntiGravityWorkingDirectory\frostleaf-survival\public\still_life_compare\nanobanana")

ATLASES = {
    "outdoor": {
        "src": ARTIFACTS / "nb_still_outdoor_atlas_1798277505576.jpg",
        "names": [
            ["street_lamp", "campfire", "tree"],
            ["bush", "rock", "barrel"],
        ],
    },
    "base": {
        "src": ARTIFACTS / "nb_still_base_atlas_v2_1798277531017.jpg",
        "names": [
            ["workbench", "service_counter", "quest_board"],
            ["bed", "hospital_bed", "stairs"],
        ],
    },
    "explore": {
        "src": ARTIFACTS / "nb_still_explore_atlas_1798277509014.jpg",
        "names": [
            ["table", "medical_supply_crate", "safe_locked"],
            ["floorboard_loose", "lore_note", "supply_beacon"],
        ],
    },
}


def key_atlas(img: Image.Image) -> Image.Image:
    """Chroma-key pure #00FF00 atlas background while preserving bright glowing green/cyan lights."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    def is_chroma_green(r, g, b):
        # Pure neon green chromakey (#00FF00 plus JPEG ringing up to r,b ~ 85 when g is near 255)
        # Keep glowing white-green beacon highlights (r > 95 and b > 95) and dark olive metal (g < 155)
        if g < 150:
            return False
        if r > 92 or b > 92:
            # Allow slight anti-alias / glow transition ONLY if green dominates hugely
            return g > 215 and (g - max(r, b)) > 110 and max(r, b) < 115
        return (g - max(r, b)) > 75

    visited = [[False] * w for _ in range(h)]
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_chroma_green(*px[x, y][:3]):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x] and is_chroma_green(*px[x, y][:3]):
                visited[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                if is_chroma_green(*px[nx, ny][:3]):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Remove unmistakable interior #00FF00 pockets (stair railings, bed frames, tree branches)
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a > 0 and g > 195 and r < 68 and b < 68 and (g - max(r, b)) > 130:
                px[x, y] = (0, 0, 0, 0)

    # 2-pass gentle edge despill & 1px neon-green fringe cleanup
    for _ in range(2):
        to_del = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if any(px[nx, ny][3] == 0 for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))):
                    # Do NOT eat bright glowing beacon highlight pixels (high r & b)
                    if r > 95 and b > 95:
                        continue
                    if g > max(r, b) + 28:
                        if g > 155 and r < 85 and b < 85:
                            to_del.append((x, y))
                        else:
                            px[x, y] = (r, min(g, int((r + b) * 0.55 + 10)), b, 255)
        for x, y in to_del:
            px[x, y] = (0, 0, 0, 0)

    return rgba


def find_6_components(rgba: Image.Image) -> list[tuple[int, int, int, int]]:
    """Find connected foreground regions using coarse 4x4 grid dilation so nearby detached sparks/twigs merge into their prop."""
    w, h = rgba.size
    px = rgba.load()
    step = 4
    gw, gh = (w + step - 1) // step, (h + step - 1) // step
    occ = [[False] * gw for _ in range(gh)]
    for gy in range(gh):
        y0, y1 = gy * step, min(h, (gy + 1) * step)
        for gx in range(gw):
            x0, x1 = gx * step, min(w, (gx + 1) * step)
            found = False
            for y in range(y0, y1):
                for x in range(x0, x1):
                    if px[x, y][3] > 0:
                        found = True
                        break
                if found:
                    break
            occ[gy][gx] = found

    # Dilate by 2 coarse cells (8px) so tiny floating snow flakes / fire sparks stay attached to their prop
    dil = [[False] * gw for _ in range(gh)]
    for gy in range(gh):
        for gx in range(gw):
            if occ[gy][gx]:
                for dy in range(-2, 3):
                    for dx in range(-2, 3):
                        ny, nx = gy + dy, gx + dx
                        if 0 <= ny < gh and 0 <= nx < gw:
                            dil[ny][nx] = True

    vis = [[False] * gw for _ in range(gh)]
    boxes = []
    for gy in range(gh):
        for gx in range(gw):
            if dil[gy][gx] and not vis[gy][gx]:
                q = deque([(gx, gy)])
                vis[gy][gx] = True
                minx = maxx = gx
                miny = maxy = gy
                area = 0
                while q:
                    cx, cy = q.popleft()
                    if occ[cy][cx]:
                        area += 1
                    minx, maxx = min(minx, cx), max(maxx, cx)
                    miny, maxy = min(miny, cy), max(maxy, cy)
                    for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                        if 0 <= nx < gw and 0 <= ny < gh and dil[ny][nx] and not vis[ny][nx]:
                            vis[ny][nx] = True
                            q.append((nx, ny))
                if area >= 60:
                    boxes.append((minx * step, miny * step, min(w, (maxx + 1) * step), min(h, (maxy + 1) * step), area))

    # Take top 6 largest components
    boxes.sort(key=lambda b: b[4], reverse=True)
    top6 = boxes[:6]
    # Sort into top row (3) and bottom row (3) by y-center, then x-center
    top6.sort(key=lambda b: (b[1] + b[3]) / 2)
    row0 = sorted(top6[:3], key=lambda b: (b[0] + b[2]) / 2)
    row1 = sorted(top6[3:6], key=lambda b: (b[0] + b[2]) / 2)
    return [(b[0], b[1], b[2], b[3]) for b in row0 + row1]


def main():
    NB_DIR.mkdir(parents=True, exist_ok=True)
    for grp, cfg in ATLASES.items():
        im = Image.open(cfg["src"]).convert("RGB")
        keyed = key_atlas(im)
        boxes = find_6_components(keyed)
        assert len(boxes) == 6, f"{grp}: expected 6 components, got {len(boxes)}"
        names = cfg["names"][0] + cfg["names"][1]
        for pid, (x0, y0, x1, y1) in zip(names, boxes):
            crop = keyed.crop((x0, y0, x1, y1))
            bb = crop.getbbox()
            if bb:
                pad = 6
                cx0, cy0 = max(0, bb[0] - pad), max(0, bb[1] - pad)
                cx1, cy1 = min(crop.width, bb[2] + pad), min(crop.height, bb[3] + pad)
                crop = crop.crop((cx0, cy0, cx1, cy1))
            crop.save(NB_DIR / f"{pid}.png")
            print(f"  [RESLICE OK] {grp}/{pid} -> {crop.size}", flush=True)


if __name__ == "__main__":
    main()
