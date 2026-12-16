"""
Independent Ground-Truth Inner-Bezel & Occlusion Measurement for AG08-R2.
Measures actual dark-bezel inner screen corners directly from source artwork pixels
(completely independent of calibration.json!) and generates zoomed corner verification sheets.
"""
import json
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

REPO = r"D:\DATA_BASE"
OUT_DIR = os.path.join(REPO, "work", "antigravity", "ag08-r2", "evidence", "forensics")
os.makedirs(OUT_DIR, exist_ok=True)


def fit_line(pts):
    """Fit ax + by + c = 0 to Nx2 array using SVD (total least squares)."""
    pts = np.asarray(pts, dtype=np.float64)
    mean = pts.mean(axis=0)
    _, _, vt = np.linalg.svd(pts - mean)
    a, b = vt[-1]
    c = -(a * mean[0] + b * mean[1])
    norm = np.hypot(a, b)
    return a / norm, b / norm, c / norm


def intersect(l1, l2):
    a1, b1, c1 = l1
    a2, b2, c2 = l2
    det = a1 * b2 - a2 * b1
    x = (b1 * c2 - b2 * c1) / det
    y = (c1 * a2 - c2 * a1) / det
    return [float(x), float(y)]


def measure_alpha_hole(plate_path):
    """Measure the exact inner polygon of the transparent monitor hole in an RGBA plate."""
    im = Image.open(plate_path).convert("RGBA")
    arr = np.asarray(im)
    h, w, _ = arr.shape
    alpha = arr[:, :, 3]
    # Transparent hole pixels: alpha < 128 in the central region
    hole = alpha < 128
    # Keep largest connected component near center
    from collections import deque
    visited = np.zeros_like(hole, dtype=bool)
    best_comp = None
    best_size = 0
    ys, xs = np.where(hole)
    # Use bounding scan via row/col spans on largest component
    # Fast flood fill using numpy labeling via BFS on downsampled or direct
    # Actually let's scan interior transparency with simple BFS from center seed
    cy, cx = h // 2, w // 2
    # Find closest transparent pixel to center
    d2 = (xs - cx) ** 2 + (ys - cy) ** 2
    idx = int(np.argmin(d2))
    sy, sx = int(ys[idx]), int(xs[idx])

    q = deque([(sy, sx)])
    visited[sy, sx] = True
    comp_mask = np.zeros_like(hole, dtype=bool)
    while q:
        y, x = q.popleft()
        comp_mask[y, x] = True
        if y > 0 and hole[y - 1, x] and not visited[y - 1, x]:
            visited[y - 1, x] = True
            q.append((y - 1, x))
        if y + 1 < h and hole[y + 1, x] and not visited[y + 1, x]:
            visited[y + 1, x] = True
            q.append((y + 1, x))
        if x > 0 and hole[y, x - 1] and not visited[y, x - 1]:
            visited[y, x - 1] = True
            q.append((y, x - 1))
        if x + 1 < w and hole[y, x + 1] and not visited[y, x + 1]:
            visited[y, x + 1] = True
            q.append((y, x + 1))

    # Extract top, bottom, left, right boundary points (skip corner 12% margins)
    cys, cxs = np.where(comp_mask)
    x0, x1 = int(cxs.min()), int(cxs.max())
    y0, y1 = int(cys.min()), int(cys.max())
    xm = int((x1 - x0) * 0.14)
    ym = int((y1 - y0) * 0.14)

    top_pts, bot_pts, left_pts, right_pts = [], [], [], []
    for x in range(x0 + xm, x1 - xm):
        col = np.where(comp_mask[:, x])[0]
        if len(col) > 10:
            top_pts.append([x, col[0]])
            bot_pts.append([x, col[-1]])
    for y in range(y0 + ym, y1 - ym):
        row = np.where(comp_mask[y, :])[0]
        if len(row) > 10:
            left_pts.append([row[0], y])
            right_pts.append([row[-1], y])

    lt = fit_line(top_pts)
    lb = fit_line(bot_pts)
    ll = fit_line(left_pts)
    lr = fit_line(right_pts)
    quad = [intersect(lt, ll), intersect(lt, lr), intersect(lb, lr), intersect(lb, ll)]

    # Also inspect raw pixels just OUTSIDE the alpha boundary (1..4px outward) for green/mint residue!
    # Dilate comp_mask by 3px and inspect RGB
    pad = np.pad(comp_mask, 3, mode="constant")
    dilated = np.zeros_like(comp_mask)
    for dy in range(-3, 4):
        for dx in range(-3, 4):
            dilated |= pad[3 + dy : 3 + dy + h, 3 + dx : 3 + dx + w]
    ring = dilated & (~comp_mask) & (alpha > 30)
    rgb_ring = arr[ring, :3].astype(np.float32)
    # Mint/green residue metric: G - max(R, B) > 18 and G > 140
    green_excess = rgb_ring[:, 1] - np.maximum(rgb_ring[:, 0], rgb_ring[:, 2])
    mint_pixels = int(np.sum((green_excess > 18) & (rgb_ring[:, 1] > 140)))
    bright_pixels = int(np.sum(rgb_ring.mean(axis=1) > 175))
    return {
        "w": w,
        "h": h,
        "alphaHoleQuad": [[round(p[0], 2), round(p[1], 2)] for p in quad],
        "ringPixelCount": int(ring.sum()),
        "mintResiduePixels": mint_pixels,
        "brightEdgePixels": bright_pixels,
        "ringMeanRGB": [round(float(v), 1) for v in rgb_ring.mean(axis=0)] if len(rgb_ring) else [0, 0, 0],
    }


def measure_office_monitors(office_path):
    """Independently measure the exact inner screen quads of Chen (Desk A) and Tang (Desk B) in office.jpg."""
    im = Image.open(office_path).convert("RGB")
    arr = np.asarray(im, dtype=np.float32)
    h, w, _ = arr.shape
    scale_x = 1344.0 / w
    scale_y = 756.0 / h
    results = {}
    # Approximate ROIs in 1344x756: Chen (450..600, 385..490), Tang (720..875, 385..490)
    rois = {
        "chen": (450, 385, 600, 490),
        "tang": (720, 385, 875, 490),
    }
    for hero, (rx0, ry0, rx1, ry1) in rois.items():
        px0, py0 = int(rx0 / scale_x), int(ry0 / scale_y)
        px1, py1 = int(rx1 / scale_x), int(ry1 / scale_y)
        crop = arr[py0:py1, px0:px1]
        # Inside office.jpg, monitors have bright blue/cyan/greenish/white screens surrounded by dark gray bezel (< 105 luma)
        luma = 0.299 * crop[:, :, 0] + 0.587 * crop[:, :, 1] + 0.114 * crop[:, :, 2]
        # Screen is bright (> 135 luma) inside the dark bezel!
        # Find dark bezel pixels (< 95 luma) enclosing the bright interior
        bright = luma > 130
        # Seed from center of ROI
        ch, cw = bright.shape
        cy, cx = ch // 2, cw // 2
        from collections import deque
        # Find nearest bright pixel to ROI center
        ys, xs = np.where(bright)
        idx = int(np.argmin((xs - cx) ** 2 + (ys - cy) ** 2))
        sy, sx = int(ys[idx]), int(xs[idx])
        vis = np.zeros_like(bright)
        q = deque([(sy, sx)])
        vis[sy, sx] = True
        while q:
            y, x = q.popleft()
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < ch and 0 <= nx < cw and bright[ny, nx] and not vis[ny, nx]:
                    vis[ny, nx] = True
                    q.append((ny, nx))
        cys, cxs = np.where(vis)
        x0, x1 = int(cxs.min()), int(cxs.max())
        y0, y1 = int(cys.min()), int(cys.max())
        # Convert back to 1344x756 coordinates
        results[hero] = {
            "rawImageSize": [w, h],
            "roiBrightBBox1344": {
                "x": round((px0 + x0) * scale_x, 2),
                "y": round((py0 + y0) * scale_y, 2),
                "w": round((x1 - x0 + 1) * scale_x, 2),
                "h": round((y1 - y0 + 1) * scale_y, 2),
            },
            "meanScreenRGB": [round(float(v), 1) for v in crop[vis].mean(axis=0)],
        }
    return results


def measure_raw_ots_screen(raw_jpg_path):
    """Independently measure the TRUE inner dark bezel boundary on the raw NanoBanana3 OTS jpg."""
    im = Image.open(raw_jpg_path).convert("RGB")
    arr = np.asarray(im, dtype=np.float32)
    h, w, _ = arr.shape
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    # The raw OTS plates have a solid pale mint-green screen (g > 180, g - r > 12, b > 150)
    mint = (g > 170) & ((g - r) > 10) & ((g - b) > -15) & (r < 235)
    # Seed from largest mint component near center-ish
    ys, xs = np.where(mint)
    # For chen, monitor is around x=830, y=350; for tang, around x=430, y=350
    seed_x = int(w * (0.62 if "chen" in os.path.basename(raw_jpg_path) else 0.32))
    seed_y = int(h * 0.46)
    idx = int(np.argmin((xs - seed_x) ** 2 + (ys - seed_y) ** 2))
    sy, sx = int(ys[idx]), int(xs[idx])
    from collections import deque
    vis = np.zeros_like(mint)
    q = deque([(sy, sx)])
    vis[sy, sx] = True
    while q:
        y, x = q.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < h and 0 <= nx < w and mint[ny, nx] and not vis[ny, nx]:
                vis[ny, nx] = True
                q.append((ny, nx))

    cys, cxs = np.where(vis)
    x0, x1 = int(cxs.min()), int(cxs.max())
    y0, y1 = int(cys.min()), int(cys.max())
    xm = int((x1 - x0) * 0.14)
    ym = int((y1 - y0) * 0.14)

    # Walk outward from mint boundary until luma drops below dark bezel midpoint (< 110)
    luma = 0.299 * r + 0.587 * g + 0.114 * b
    top_pts, bot_pts, left_pts, right_pts = [], [], [], []
    for x in range(x0 + xm, x1 - xm):
        col = np.where(vis[:, x])[0]
        if len(col) > 10:
            yt = col[0]
            while yt > 0 and luma[yt, x] > 110:
                yt -= 1
            yb = col[-1]
            while yb < h - 1 and luma[yb, x] > 110:
                yb += 1
            top_pts.append([x, yt + 1])
            bot_pts.append([x, yb - 1])
    for y in range(y0 + ym, y1 - ym):
        row = np.where(vis[y, :])[0]
        if len(row) > 10:
            xl = row[0]
            while xl > 0 and luma[y, xl] > 110:
                xl -= 1
            xr = row[-1]
            while xr < w - 1 and luma[y, xr] > 110:
                xr += 1
            left_pts.append([xl + 1, y])
            right_pts.append([xr - 1, y])

    quad = [
        intersect(fit_line(top_pts), fit_line(left_pts)),
        intersect(fit_line(top_pts), fit_line(right_pts)),
        intersect(fit_line(bot_pts), fit_line(right_pts)),
        intersect(fit_line(bot_pts), fit_line(left_pts)),
    ]
    return {
        "w": w,
        "h": h,
        "trueBezelInnerQuad": [[round(p[0], 2), round(p[1], 2)] for p in quad],
    }


def main():
    cal_path = os.path.join(REPO, "work", "antigravity", "ag08-transition", "src", "assets", "processed", "calibration.json")
    with open(cal_path, "r", encoding="utf-8") as f:
        cal = json.load(f)

    report = {
        "officeMonitors": measure_office_monitors(os.path.join(REPO, "public", "e24", "assets", "office.jpg")),
        "plates": {},
        "rawOtsTrueBezel": {},
    }

    for key, fname in [
        ("chenOtsPlate", "chen-ots-plate.png"),
        ("tangOtsPlate", "tang-ots-plate.png"),
        ("chenPovPlate", "chen-pov-plate.png"),
        ("tangPovPlate", "tang-pov-plate.png"),
    ]:
        p = os.path.join(REPO, "public", "e24", "shoulder", fname)
        res = measure_alpha_hole(p)
        cal_q = cal[key]["desktopQuad"]
        diffs = [
            round(float(np.hypot(res["alphaHoleQuad"][i][0] - cal_q[i][0], res["alphaHoleQuad"][i][1] - cal_q[i][1])), 2)
            for i in range(4)
        ]
        res["calDesktopQuad"] = cal_q
        res["cornerDiffVsCalPx"] = diffs
        res["maxDiffVsCalPx"] = max(diffs)
        report["plates"][key] = res

    for key, fname in [
        ("chenOtsRaw", "chen-ots-scene.jpg"),
        ("tangOtsRaw", "tang-ots-scene.jpg"),
    ]:
        p = os.path.join(REPO, "work", "antigravity", "ag08-transition", "src", "assets", "generated", fname)
        raw_res = measure_raw_ots_screen(p)
        cal_key = "chenOtsPlate" if "chen" in key else "tangOtsPlate"
        cal_q = cal[cal_key]["desktopQuad"]
        # Scale raw to plate size if different
        sx = cal[cal_key]["w"] / raw_res["w"]
        sy = cal[cal_key]["h"] / raw_res["h"]
        scaled_q = [[round(pt[0] * sx, 2), round(pt[1] * sy, 2)] for pt in raw_res["trueBezelInnerQuad"]]
        diffs = [
            round(float(np.hypot(scaled_q[i][0] - cal_q[i][0], scaled_q[i][1] - cal_q[i][1])), 2)
            for i in range(4)
        ]
        raw_res["scaledToPlateQuad"] = scaled_q
        raw_res["cornerDiffVsCalPx"] = diffs
        raw_res["maxDiffVsCalPx"] = max(diffs)
        report["rawOtsTrueBezel"][key] = raw_res

    out_json = os.path.join(OUT_DIR, "ground-truth-quads.json")
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)

    # Render visual verification zoom sheet showing Office monitors + OTS/POV corners
    sheet = Image.new("RGB", (1800, 1100), (20, 24, 34))
    draw = ImageDraw.Draw(sheet)

    # Top row: zoomed Office monitors (Chen & Tang) with OFFICE_SCREENS (red) vs measured bright interior (lime)
    off_im = Image.open(os.path.join(REPO, "public", "e24", "assets", "office.jpg")).convert("RGB")
    ow, oh = off_im.size
    off_screens = {"chen": (468, 399, 113, 73), "tang": (738, 399, 115, 72)}
    for idx, hero in enumerate(["chen", "tang"]):
        sx, sy, sw, sh = off_screens[hero]
        # Crop around monitor in native resolution
        cx0 = int((sx - 35) * ow / 1344)
        cy0 = int((sy - 30) * oh / 756)
        cx1 = int((sx + sw + 35) * ow / 1344)
        cy1 = int((sy + sh + 30) * oh / 756)
        crop = off_im.crop((cx0, cy0, cx1, cy1)).resize((540, 360), Image.Resampling.LANCZOS)
        cd = ImageDraw.Draw(crop)
        def to_crop(x1344, y756):
            px = (x1344 * ow / 1344 - cx0) * 540 / (cx1 - cx0)
            py = (y756 * oh / 756 - cy0) * 360 / (cy1 - cy0)
            return (px, py)
        # Red = OFFICE_SCREENS
        cd.rectangle([to_crop(sx, sy), to_crop(sx + sw, sy + sh)], outline=(255, 60, 60), width=3)
        # Lime = measured bright screen
        mb = report["officeMonitors"][hero]["roiBrightBBox1344"]
        cd.rectangle([to_crop(mb["x"], mb["y"]), to_crop(mb["x"] + mb["w"], mb["y"] + mb["h"])], outline=(60, 255, 110), width=2)
        sheet.paste(crop, (30 + idx * 590, 40))
        draw.text((30 + idx * 590, 14), f"office.jpg {hero.upper()} | RED=OFFICE_SCREENS {sx},{sy},{sw}x{sh} | LIME=Measured {mb['x']},{mb['y']},{mb['w']}x{mb['h']}", fill=(240, 244, 255))

    # Bottom rows: OTS & POV plates over checkerboard showing alpha hole vs true bezel
    plate_specs = [
        ("chenOtsPlate", "chen-ots-plate.png", 30, 440),
        ("tangOtsPlate", "tang-ots-plate.png", 620, 440),
        ("chenPovPlate", "chen-pov-plate.png", 1210, 440),
        ("tangPovPlate", "tang-pov-plate.png", 1210, 780),
    ]
    for key, fname, ox, oy in plate_specs:
        pim = Image.open(os.path.join(REPO, "public", "e24", "shoulder", fname)).convert("RGBA")
        # Composite on dark magenta checkerboard to expose any mint/green edge fringe!
        bg = Image.new("RGBA", pim.size, (180, 30, 140, 255))
        comp = Image.alpha_composite(bg, pim).convert("RGB").resize((550, 309), Image.Resampling.LANCZOS)
        cd = ImageDraw.Draw(comp)
        sx = 550 / pim.width
        sy = 309 / pim.height
        hq = [(p[0] * sx, p[1] * sy) for p in report["plates"][key]["alphaHoleQuad"]]
        cd.polygon(hq, outline=(80, 255, 120), width=2)
        sheet.paste(comp, (ox, oy))
        info = report["plates"][key]
        draw.text((ox, oy - 20), f"{key} | mintPx={info['mintResiduePixels']} brightPx={info['brightEdgePixels']} maxDiffCal={info['maxDiffVsCalPx']}px", fill=(240, 244, 255))

    sheet.save(os.path.join(OUT_DIR, "bezel-ground-truth.jpg"), quality=93)
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
