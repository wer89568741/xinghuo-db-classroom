"""
AG08 Asset Processing & Sub-Pixel Monitor Calibration Pipeline.
1. Chroma-keys magenta (#FF00FF) foreground layers with smooth edge matting & magenta spill suppression.
2. Detects the flat mint-green monitor screen in OTS & POV plates via connected component + straight-line edge fitting,
   extracts exact sub-pixel 4-corner quads [tl, tr, br, bl], and punches a crisp transparent opening in the monitor bezel.
3. Outputs processed RGBA PNGs, `calibration.json`, and a visual verification sheet `evidence/asset-calibration-check.jpg`.
"""

import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
GEN = ROOT / "src" / "assets" / "generated"
LEG = ROOT / "src" / "assets" / "legacy"
OUT = ROOT / "src" / "assets" / "processed"
EVIDENCE = ROOT / "evidence"
OUT.mkdir(parents=True, exist_ok=True)
EVIDENCE.mkdir(parents=True, exist_ok=True)


def chroma_key_magenta(src_path: Path, dst_path: Path) -> dict:
    """High-precision magenta chroma-key with anti-aliased alpha & color spill suppression."""
    im = Image.open(src_path).convert("RGB")
    w, h = im.size
    arr = np.asarray(im, dtype=np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    # Magenta score: how strongly R and B exceed G while being close to each other
    rb_min = np.minimum(r, b)
    rb_diff = np.abs(r - b)
    magenta_excess = rb_min - g - 0.35 * rb_diff

    # Distance from pure (255, 0, 255)
    dist_pure = np.sqrt((255.0 - r) ** 2 + g ** 2 + (255.0 - b) ** 2)

    # Smooth alpha ramp:
    # magenta_excess >= 75 -> fully transparent (0)
    # magenta_excess <= 22 -> fully opaque (1)
    alpha = np.clip((78.0 - magenta_excess) / (78.0 - 20.0), 0.0, 1.0)
    # Also guard pure magenta pixels directly
    alpha = np.where(dist_pure < 75.0, 0.0, alpha)

    # Seed exterior borders PLUS any unmistakable interior pure-magenta holes (e.g. gaps between ponytail & ribbon tails)
    # Note: Tang's coral scrunchie has B < 130 & G > 70, whereas pure chroma magenta has R > 195, B > 195, G < 65!
    pure_chroma_pocket = (r > 195.0) & (b > 195.0) & (g < 65.0) & (magenta_excess > 115.0)
    bg_seed = alpha < 0.08
    visited = np.zeros((h, w), dtype=bool)
    from collections import deque
    q = deque()
    for x in range(w):
        if bg_seed[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if bg_seed[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if bg_seed[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if bg_seed[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))
    # Also seed interior pure-magenta pockets (subsampled stride 4 is plenty to hit every pocket)
    py_idx, px_idx = np.where(pure_chroma_pocket[::4, ::4])
    for sy, sx in zip(py_idx * 4, px_idx * 4):
        if not visited[sy, sx]:
            visited[sy, sx] = True
            q.append((int(sy), int(sx)))

    # Fast numpy-assisted BFS (4-connected)
    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and bg_seed[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    # Dilate exterior mask by 3px to create a clean edge transition zone; everything deeper inside stays 100% opaque
    ext_img = Image.fromarray((visited.astype(np.uint8)) * 255)
    ext_near = np.asarray(ext_img.filter(ImageFilter.MaxFilter(7))) > 0

    final_alpha = np.where(visited, 0.0, np.where(ext_near, alpha, 1.0))

    # Despill magenta fringe on edge pixels (where ext_near & final_alpha > 0)
    edge_zone = ext_near & (final_alpha > 0.01) & (final_alpha < 0.995)
    # Pull R and B down toward G + neutral dark ink on fringe pixels
    r_clean = r.copy()
    g_clean = g.copy()
    b_clean = b.copy()
    spill = np.maximum(0.0, np.minimum(r, b) - g)
    r_clean = np.where(edge_zone, np.maximum(0.0, r - 0.85 * spill), r_clean)
    b_clean = np.where(edge_zone, np.maximum(0.0, b - 0.85 * spill), b_clean)

    # Also clean tiny 1px magenta tint on just-inside boundary
    ext_near2 = np.asarray(ext_img.filter(ImageFilter.MaxFilter(5))) > 0
    inner_rim = ext_near2 & (~visited) & (magenta_excess > 12.0)
    r_clean = np.where(inner_rim, np.maximum(0.0, r_clean - 0.7 * spill), r_clean)
    b_clean = np.where(inner_rim, np.maximum(0.0, b_clean - 0.7 * spill), b_clean)

    rgba = np.stack([r_clean, g_clean, b_clean, final_alpha * 255.0], axis=-1).clip(0, 255).astype(np.uint8)
    out_im = Image.fromarray(rgba, mode="RGBA")
    out_im.save(dst_path, optimize=True)

    # Compute tight non-transparent bounding box
    ys, xs = np.where(final_alpha > 0.05)
    bbox = [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())] if len(xs) else [0, 0, w, h]
    return {"w": w, "h": h, "bbox": bbox, "file": dst_path.name}


def fit_line(pts: np.ndarray):
    """Fit a*x + b*y + c = 0 (unit normal) to 2D points using SVD."""
    mean = pts.mean(axis=0)
    centered = pts - mean
    _, _, vt = np.linalg.svd(centered)
    normal = vt[-1]
    a, b = normal[0], normal[1]
    c = -(a * mean[0] + b * mean[1])
    return a, b, c


def intersect_lines(l1, l2):
    a1, b1, c1 = l1
    a2, b2, c2 = l2
    det = a1 * b2 - a2 * b1
    x = (b1 * c2 - b2 * c1) / det
    y = (c1 * a2 - c2 * a1) / det
    return [float(x), float(y)]


def punch_mint_screen(src_path: Path, dst_path: Path, is_rect: bool = False) -> dict:
    """
    Finds the flat light-mint monitor screen (#C5F0CE-ish), fits exact 4 edge lines
    to obtain sub-pixel quad corners [tl, tr, br, bl], and punches a clean alpha cutout
    (slightly expanded by 1.5px into the dark bezel so zero green edge ever shows!).
    """
    im = Image.open(src_path).convert("RGBA")
    w, h = im.size
    arr = np.asarray(im, dtype=np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    # Mint screen signature: bright pastel green where G is clearly dominant over R and B
    mint = (g > 205) & (r > 155) & (r < 228) & (b > 165) & (b < 232) & ((g - r) > 22) & ((g - b) > 12)

    # Keep the largest connected component (the monitor screen!)
    from collections import deque
    labels = np.zeros((h, w), dtype=np.int32)
    cur_label = 0
    best_label = 0
    best_count = 0
    # Downsample step 2 for fast component finding, then refine on full res
    mint_s = mint[::2, ::2]
    hs, ws = mint_s.shape
    vis = np.zeros((hs, ws), dtype=bool)
    best_seed = None
    for y in range(hs):
        for x in range(ws):
            if mint_s[y, x] and not vis[y, x]:
                q = deque([(y, x)])
                vis[y, x] = True
                cnt = 0
                while q:
                    cy, cx = q.popleft()
                    cnt += 1
                    for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                        if 0 <= ny < hs and 0 <= nx < ws and mint_s[ny, nx] and not vis[ny, nx]:
                            vis[ny, nx] = True
                            q.append((ny, nx))
                if cnt > best_count:
                    best_count = cnt
                    best_seed = (y * 2, x * 2)

    assert best_seed is not None, f"Could not locate mint monitor screen in {src_path}"

    # Full-res BFS from best_seed
    mask = np.zeros((h, w), dtype=bool)
    q = deque([best_seed])
    mask[best_seed] = True
    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and mint[ny, nx] and not mask[ny, nx]:
                mask[ny, nx] = True
                q.append((ny, nx))

    ys, xs = np.where(mask)
    x_min, x_max = int(xs.min()), int(xs.max())
    y_min, y_max = int(ys.min()), int(ys.max())

    if is_rect:
        # Clean axis-aligned screen (POV plates): take median of inner edges (15%..85% span)
        top_ys = []
        bot_ys = []
        for x in range(int(x_min + 0.15 * (x_max - x_min)), int(x_max - 0.15 * (x_max - x_min))):
            col = np.where(mask[:, x])[0]
            if len(col) > 20:
                top_ys.append(col[0])
                bot_ys.append(col[-1])
        left_xs = []
        right_xs = []
        for y in range(int(y_min + 0.15 * (y_max - y_min)), int(y_max - 0.15 * (y_max - y_min))):
            row = np.where(mask[y, :])[0]
            if len(row) > 20:
                left_xs.append(row[0])
                right_xs.append(row[-1])
        lx = float(np.median(left_xs))
        rx = float(np.median(right_xs))
        ty = float(np.median(top_ys))
        by = float(np.median(bot_ys))
        quad = [[lx, ty], [rx, ty], [rx, by], [lx, by]]
    else:
        # Perspective quad (OTS plates): sample top, bottom, left, right boundary points in middle 64%
        top_pts, bot_pts = [], []
        for x in range(int(x_min + 0.18 * (x_max - x_min)), int(x_max - 0.18 * (x_max - x_min))):
            col = np.where(mask[:, x])[0]
            if len(col) > 30:
                top_pts.append([x, col[0]])
                bot_pts.append([x, col[-1]])
        left_pts, right_pts = [], []
        for y in range(int(y_min + 0.18 * (y_max - y_min)), int(y_max - 0.18 * (y_max - y_min))):
            row = np.where(mask[y, :])[0]
            if len(row) > 30:
                left_pts.append([row[0], y])
                right_pts.append([row[-1], y])

        l_top = fit_line(np.array(top_pts, dtype=np.float64))
        l_bot = fit_line(np.array(bot_pts, dtype=np.float64))
        l_left = fit_line(np.array(left_pts, dtype=np.float64))
        l_right = fit_line(np.array(right_pts, dtype=np.float64))

        tl = intersect_lines(l_top, l_left)
        tr = intersect_lines(l_top, l_right)
        br = intersect_lines(l_bot, l_right)
        bl = intersect_lines(l_bot, l_left)
        quad = [tl, tr, br, bl]

    # Expand the live-desktop target quad by +1.5px outward so the desktop slightly underlaps the dark bezel (zero seams!)
    cx = sum(p[0] for p in quad) / 4.0
    cy = sum(p[1] for p in quad) / 4.0
    expanded_quad = []
    for px, py in quad:
        vx, vy = px - cx, py - cy
        d = max(1e-6, (vx * vx + vy * vy) ** 0.5)
        expanded_quad.append([round(px + vx / d * 2.5, 2), round(py + vy / d * 2.5, 2)])

    # Punch out the screen cleanly in the plate PNG (using the exact quad shrunk by 0.5px, plus remove any mint fringe)
    hole_mask = Image.new("L", (w, h), 255)
    draw = ImageDraw.Draw(hole_mask)
    # Slightly expand the cutout by 0.8px to eat the 1px anti-aliased mint halo along inner bezel edge
    cut_poly = []
    for px, py in quad:
        vx, vy = px - cx, py - cy
        d = max(1e-6, (vx * vx + vy * vy) ** 0.5)
        cut_poly.append((px + vx / d * 0.8, py + vy / d * 0.8))
    draw.polygon(cut_poly, fill=0)
    # Tiny 0.6px blur on the alpha cutout edge for smooth anti-aliasing against the live desktop
    hole_mask = hole_mask.filter(ImageFilter.GaussianBlur(radius=0.5))

    alpha_arr = np.asarray(hole_mask, dtype=np.uint8)
    out_arr = np.asarray(im, dtype=np.uint8).copy()
    out_arr[:, :, 3] = alpha_arr
    Image.fromarray(out_arr, mode="RGBA").save(dst_path, optimize=True)

    return {
        "w": w,
        "h": h,
        "screenQuad": [[round(p[0], 2), round(p[1], 2)] for p in quad],
        "desktopQuad": expanded_quad,
        "file": dst_path.name,
    }


def make_checker(w: int, h: int, cell: int = 16) -> Image.Image:
    yy, xx = np.mgrid[0:h, 0:w]
    c = ((xx // cell + yy // cell) % 2 == 0)
    arr = np.where(c[:, :, None], 235, 195).astype(np.uint8)
    arr = np.repeat(arr, 3, axis=2)
    return Image.fromarray(arr, mode="RGB")


def main():
    cal = {}

    print("1. Chroma-keying foreground layers...")
    cal["chenShoulderFg"] = chroma_key_magenta(GEN / "chen-shoulder-fg.jpg", OUT / "chen-shoulder-fg.png")
    cal["tangShoulderFg"] = chroma_key_magenta(GEN / "tang-shoulder-fg.jpg", OUT / "tang-shoulder-fg.png")
    cal["chenPovHand"] = chroma_key_magenta(GEN / "chen-pov-hand.jpg", OUT / "chen-pov-hand.png")
    cal["tangPovHand"] = chroma_key_magenta(GEN / "tang-pov-hand.jpg", OUT / "tang-pov-hand.png")

    print("2. Punching transparent monitor screens & calibrating quads...")
    cal["chenOtsPlate"] = punch_mint_screen(GEN / "chen-ots-scene.jpg", OUT / "chen-ots-plate.png", is_rect=False)
    cal["tangOtsPlate"] = punch_mint_screen(GEN / "tang-ots-scene.jpg", OUT / "tang-ots-plate.png", is_rect=False)
    cal["chenPovPlate"] = punch_mint_screen(LEG / "chen" / "desk.png", OUT / "chen-pov-plate.png", is_rect=True)
    cal["tangPovPlate"] = punch_mint_screen(LEG / "tang" / "desk.jpg", OUT / "tang-pov-plate.png", is_rect=True)

    cal_path = OUT / "calibration.json"
    cal_path.write_text(json.dumps(cal, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Saved calibration -> {cal_path}")

    # Build 2x4 visual verification contact sheet
    tw, th = 640, 360
    sheet = Image.new("RGB", (tw * 2, th * 4), (24, 30, 40))
    items = [
        ("chenOtsPlate", True),
        ("tangOtsPlate", True),
        ("chenPovPlate", True),
        ("tangPovPlate", True),
        ("chenShoulderFg", False),
        ("tangShoulderFg", False),
        ("chenPovHand", False),
        ("tangPovHand", False),
    ]
    for idx, (key, has_quad) in enumerate(items):
        meta = cal[key]
        fg = Image.open(OUT / meta["file"]).convert("RGBA")
        bg = make_checker(fg.width, fg.height, 24).convert("RGBA")
        comp = Image.alpha_composite(bg, fg).convert("RGB")
        if has_quad:
            d = ImageDraw.Draw(comp)
            q = [tuple(p) for p in meta["screenQuad"]]
            d.polygon(q, outline=(255, 40, 60), width=5)
            for p in q:
                d.ellipse((p[0] - 10, p[1] - 10, p[0] + 10, p[1] + 10), fill=(255, 220, 0), outline=(220, 0, 0), width=3)
        comp = comp.resize((tw, th), Image.Resampling.LANCZOS)
        d2 = ImageDraw.Draw(comp)
        d2.rectangle((8, 8, 250, 34), fill=(15, 23, 42))
        d2.text((16, 14), f"{key} ({meta['w']}x{meta['h']})", fill=(255, 255, 255))
        col = idx % 2
        row = idx // 2
        sheet.paste(comp, (col * tw, row * th))

    check_path = EVIDENCE / "asset-calibration-check.jpg"
    sheet.save(check_path, quality=92)
    print(f"Saved verification sheet -> {check_path}")
    print(json.dumps(cal, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
