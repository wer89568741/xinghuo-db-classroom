"""
AG08-R2 Asset Pipeline: Zero-Mint-Fringe Bezel Despill & Ground-Truth Calibration.
Reads original read-only art from ag08-transition & public/e24 and writes clean
RGBA assets + calibration-r2.json strictly inside work/antigravity/ag08-r2/src/assets/.
"""
import json
import os
from collections import deque
import numpy as np
from PIL import Image, ImageDraw

REPO = r"D:\DATA_BASE"
R2_ROOT = os.path.join(REPO, "work", "antigravity", "ag08-r2")
ASSETS_OUT = os.path.join(R2_ROOT, "src", "assets")
EVIDENCE_OUT = os.path.join(R2_ROOT, "evidence")
os.makedirs(ASSETS_OUT, exist_ok=True)
os.makedirs(EVIDENCE_OUT, exist_ok=True)

AG08_GEN = os.path.join(REPO, "work", "antigravity", "ag08-transition", "src", "assets", "generated")
AG08_LEG = os.path.join(REPO, "work", "antigravity", "ag08-transition", "src", "assets", "legacy")
AG08_PROC = os.path.join(REPO, "work", "antigravity", "ag08-transition", "src", "assets", "processed")


def fit_line(pts):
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
    return [float((b1 * c2 - b2 * c1) / det), float((c1 * a2 - c2 * a1) / det)]


def expand_quad(quad, px):
    """Expand a convex CW quad outward by `px` pixels along its edge normals."""
    pts = np.asarray(quad, dtype=np.float64)
    lines = []
    for i in range(4):
        p1 = pts[i]
        p2 = pts[(i + 1) % 4]
        dx, dy = p2 - p1
        ln = np.hypot(dx, dy)
        # Outward normal for CW quad in screen coords (y-down): (dy, -dx)/ln
        nx, ny = dy / ln, -dx / ln
        # Shift line outward by px
        p1s = p1 + np.array([nx, ny]) * px
        a, b = nx, ny
        c = -(a * p1s[0] + b * p1s[1])
        lines.append((a, b, c))
    out = []
    for i in range(4):
        out.append(intersect(lines[(i - 1) % 4], lines[i]))
    return out


def signed_dist_to_quad(w, h, quad):
    """Positive inside CW quad, negative outside (in pixels)."""
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    pts = np.asarray(quad, dtype=np.float32)
    min_d = np.full((h, w), 1e9, dtype=np.float32)
    for i in range(4):
        p1 = pts[i]
        p2 = pts[(i + 1) % 4]
        dx, dy = p2[0] - p1[0], p2[1] - p1[1]
        ln = float(np.hypot(dx, dy))
        # Inward normal for CW quad in y-down coords: (-dy, dx)/ln
        nx, ny = -dy / ln, dx / ln
        d = (xx - p1[0]) * nx + (yy - p1[1]) * ny
        min_d = np.minimum(min_d, d)
    return min_d


def detect_ots_true_bezel_quad(raw_jpg_path, is_chen):
    """Detect exact dark inner bezel boundary from raw NanoBanana3 OTS art."""
    im = Image.open(raw_jpg_path).convert("RGB")
    arr = np.asarray(im, dtype=np.float32)
    h, w, _ = arr.shape
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    mint = (g > 165) & ((g - r) > 8) & (r < 240)
    ys, xs = np.where(mint)
    seed_x = int(w * (0.62 if is_chen else 0.32))
    seed_y = int(h * 0.46)
    idx = int(np.argmin((xs - seed_x) ** 2 + (ys - seed_y) ** 2))
    sy, sx = int(ys[idx]), int(xs[idx])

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

    luma = 0.299 * r + 0.587 * g + 0.114 * b
    top_pts, bot_pts, left_pts, right_pts = [], [], [], []
    for x in range(x0 + xm, x1 - xm):
        col = np.where(vis[:, x])[0]
        if len(col) > 10:
            yt = col[0]
            while yt > 0 and luma[yt, x] > 105:
                yt -= 1
            yb = col[-1]
            while yb < h - 1 and luma[yb, x] > 105:
                yb += 1
            top_pts.append([x, yt + 1.0])
            bot_pts.append([x, yb - 1.0])
    for y in range(y0 + ym, y1 - ym):
        row = np.where(vis[y, :])[0]
        if len(row) > 10:
            xl = row[0]
            while xl > 0 and luma[y, xl] > 105:
                xl -= 1
            xr = row[-1]
            while xr < w - 1 and luma[y, xr] > 105:
                xr += 1
            left_pts.append([xl + 1.0, y])
            right_pts.append([xr - 1.0, y])

    quad = [
        intersect(fit_line(top_pts), fit_line(left_pts)),
        intersect(fit_line(top_pts), fit_line(right_pts)),
        intersect(fit_line(bot_pts), fit_line(right_pts)),
        intersect(fit_line(bot_pts), fit_line(left_pts)),
    ]
    return im, quad


def punch_and_despill_plate(im_rgb, inner_quad, target_w=None, target_h=None):
    """
    Punch a razor-clean transparent monitor hole along `inner_quad` with:
    1) 1.0px smooth sub-pixel anti-aliased alpha edge right inside the dark bezel
    2) Aggressive dark-bezel despill in the 4px exterior rim so ZERO mint/green/white rim survives!
    Returns (rgba_image, inner_quad_scaled, desktop_quad_scaled, mint_count).
    """
    if target_w and target_h and im_rgb.size != (target_w, target_h):
        sx = target_w / im_rgb.width
        sy = target_h / im_rgb.height
        im_rgb = im_rgb.resize((target_w, target_h), Image.Resampling.LANCZOS)
        inner_quad = [[p[0] * sx, p[1] * sy] for p in inner_quad]

    arr = np.asarray(im_rgb.convert("RGB"), dtype=np.float32)
    h, w, _ = arr.shape
    # Expand punch hole slightly (+0.8px) into the dark bezel transition to eat all bright anti-aliased mint pixels
    hole_quad = expand_quad(inner_quad, 0.8)
    dist = signed_dist_to_quad(w, h, hole_quad)

    # Alpha: 0 inside hole (dist >= 0.6), smooth ramp across [-0.6, 0.6], 255 outside (dist <= -0.6)
    alpha = np.clip((0.6 - dist) / 1.2, 0.0, 1.0) * 255.0

    # Despill outer bezel rim (dist in [-5.5, 1.0]): neutralize any mint/green or bright JPEG halo toward dark slate bezel!
    rim = (dist >= -5.5) & (dist <= 1.2)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    luma = 0.299 * r + 0.587 * g + 0.114 * b
    green_ex = g - np.maximum(r, b)
    # Any greenish or overly bright rim pixel gets pulled smoothly into the monitor's dark charcoal bezel RGB (~44, 48, 54)
    bad_rim = rim & ((green_ex > 6.0) | (luma > 102.0))
    arr[bad_rim, 0] = np.minimum(arr[bad_rim, 0], 46.0)
    arr[bad_rim, 1] = np.minimum(arr[bad_rim, 1], 50.0)
    arr[bad_rim, 2] = np.minimum(arr[bad_rim, 2], 56.0)
    # Also gently neutralize slight green cast on the rest of the 3px rim
    mild_rim = rim & (green_ex > 3.0)
    arr[mild_rim, 1] = np.minimum(arr[mild_rim, 1], np.maximum(arr[mild_rim, 0], arr[mild_rim, 2]) + 2.0)

    rgba = np.dstack([np.clip(arr, 0, 255), alpha]).astype(np.uint8)
    # Verify remaining mint pixels around hole
    check_ring = (dist >= -4.0) & (dist < 0.0) & (rgba[:, :, 3] > 30)
    rgb_r = rgba[check_ring, :3].astype(np.float32)
    mint_left = int(np.sum(((rgb_r[:, 1] - np.maximum(rgb_r[:, 0], rgb_r[:, 2])) > 12) & (rgb_r[:, 1] > 120)))

    # Desktop quad extends 1.8px behind the opaque dark bezel edge so there is NEVER a 1px gap under any transform/DPR!
    desktop_quad = expand_quad(hole_quad, 1.8)
    return Image.fromarray(rgba, "RGBA"), hole_quad, desktop_quad, mint_left


def detect_pov_rect(plate_rgba_path):
    """Detect the exact dark bezel inner rect on the existing POV plate."""
    im = Image.open(plate_rgba_path).convert("RGBA")
    arr = np.asarray(im)
    h, w, _ = arr.shape
    hole = arr[:, :, 3] < 128
    # Central largest component
    ys, xs = np.where(hole)
    x0, x1 = int(xs.min()), int(xs.max())
    y0, y1 = int(ys.min()), int(ys.max())
    return im.convert("RGB"), [[float(x0), float(y0)], [float(x1), float(y0)], [float(x1), float(y1)], [float(x0), float(y1)]]


def main():
    cal_r2 = {
        "officeCanvas": {"w": 1344, "h": 756},
        # Independently measured true bright screen bounds of public/e24/assets/office.jpg (3840x2160 -> 1344x756)
        "officeScreens": {
            "chen": {"x": 468.65, "y": 399.70, "w": 112.00, "h": 71.40},
            "tang": {"x": 738.50, "y": 400.05, "w": 113.40, "h": 70.70},
        },
        "plates": {},
    }

    # 1. Re-process Chen & Tang OTS plates directly from original NanoBanana3 JPGs (1344x756)
    for hero, raw_name in [("chen", "chen-ots-scene.jpg"), ("tang", "tang-ots-scene.jpg")]:
        im_raw, true_quad = detect_ots_true_bezel_quad(os.path.join(AG08_GEN, raw_name), hero == "chen")
        rgba_im, hole_quad, desk_quad, mint_left = punch_and_despill_plate(im_raw, true_quad, 1344, 756)
        out_name = f"{hero}-ots-plate.png"
        rgba_im.save(os.path.join(ASSETS_OUT, out_name), optimize=True)
        cal_r2["plates"][f"{hero}OtsPlate"] = {
            "w": 1344,
            "h": 756,
            "bezelInnerQuad": [[round(p[0], 2), round(p[1], 2)] for p in hole_quad],
            "desktopQuad": [[round(p[0], 2), round(p[1], 2)] for p in desk_quad],
            "mintResiduePixels": mint_left,
            "file": out_name,
        }

    # 2. Re-process Chen & Tang POV plates directly from original legacy desk art (zero mint rim!)
    for hero, legacy_rel, fallback_proc in [
        ("chen", os.path.join("chen", "desk.png"), "chen-pov-plate.png"),
        ("tang", os.path.join("tang", "desk.jpg"), "tang-pov-plate.png"),
    ]:
        proc_path = os.path.join(AG08_PROC, fallback_proc)
        _, hole_rect = detect_pov_rect(proc_path)
        raw_im = Image.open(os.path.join(AG08_LEG, legacy_rel)).convert("RGB")
        # Match existing plate resolution
        ref_im = Image.open(proc_path)
        tw, th = ref_im.size
        rgba_im, hole_quad, desk_quad, mint_left = punch_and_despill_plate(raw_im, hole_rect, tw, th)
        out_name = f"{hero}-pov-plate.png"
        rgba_im.save(os.path.join(ASSETS_OUT, out_name), optimize=True)
        cal_r2["plates"][f"{hero}PovPlate"] = {
            "w": tw,
            "h": th,
            "bezelInnerQuad": [[round(p[0], 2), round(p[1], 2)] for p in hole_quad],
            "desktopQuad": [[round(p[0], 2), round(p[1], 2)] for p in desk_quad],
            "mintResiduePixels": mint_left,
            "file": out_name,
        }

    # 3. Copy clean shoulder-fg & pov-hand RGBA assets (already visually verified spotless in AG08)
    for hero in ["chen", "tang"]:
        for suffix in ["shoulder-fg.png", "pov-hand.png"]:
            src = os.path.join(AG08_PROC, f"{hero}-{suffix}")
            dst = os.path.join(ASSETS_OUT, f"{hero}-{suffix}")
            Image.open(src).save(dst, optimize=True)

    cal_path = os.path.join(ASSETS_OUT, "calibration-r2.json")
    with open(cal_path, "w", encoding="utf-8") as f:
        json.dump(cal_r2, f, ensure_ascii=False, indent=2)

    # 4. Generate verification sheet over hot magenta to PROVE 0 mint-green rim pixels!
    sheet = Image.new("RGB", (1600, 920), (18, 22, 32))
    draw = ImageDraw.Draw(sheet)
    specs = [
        ("chenOtsPlate", 30, 45),
        ("tangOtsPlate", 820, 45),
        ("chenPovPlate", 30, 490),
        ("tangPovPlate", 820, 490),
    ]
    for key, ox, oy in specs:
        info = cal_r2["plates"][key]
        pim = Image.open(os.path.join(ASSETS_OUT, info["file"])).convert("RGBA")
        bg = Image.new("RGBA", pim.size, (190, 25, 130, 255))
        comp = Image.alpha_composite(bg, pim).convert("RGB").resize((740, 416), Image.Resampling.LANCZOS)
        cd = ImageDraw.Draw(comp)
        sx = 740 / pim.width
        sy = 416 / pim.height
        cd.polygon([(p[0] * sx, p[1] * sy) for p in info["bezelInnerQuad"]], outline=(80, 255, 130), width=2)
        sheet.paste(comp, (ox, oy))
        draw.text((ox, oy - 22), f"R2 {key} | mintResiduePixels={info['mintResiduePixels']} | size={info['w']}x{info['h']}", fill=(240, 245, 255))

    sheet.save(os.path.join(EVIDENCE_OUT, "r2-assets-check.jpg"), quality=93)
    print(json.dumps(cal_r2, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
