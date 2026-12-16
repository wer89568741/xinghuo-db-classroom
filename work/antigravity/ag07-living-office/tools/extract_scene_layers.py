"""AG07 Pixel-Exact Scene Layer, Chair & Prop Extractor.

Aligns the NanoBanana3-edited chairless/propless background (`bg-empty-clean.jpg`)
with the original 5440x3060 empty office (`hiresbg-empty.png`) and extracts:
  - bg-clean.jpg (2688x1512, 2x logical 1344x756) — zero chairs, zero pickable props
  - chair-{chen,tang,lu,su,xu}.png (2x logical RGBA) — exact cutouts for animated sit/stand chair rolling
  - prop-{tang_mug,chen_snacks,lu_thermos,su_headphones,xu_folder}.png (2x logical RGBA) — exact pickable props
  - desk-midground.png (2x logical RGBA) — desk island + monitors occlusion layer for back-row actors (Lu, Su)
  - scene-layers.json — all logical 1344x756 coordinates
"""
from __future__ import annotations

import json
from pathlib import Path
import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
REFS = ROOT / "src" / "assets" / "raw" / "refs"
GEN = ROOT / "src" / "assets" / "raw" / "generated"
OUT_SCENE = ROOT / "src" / "assets" / "scene"
OUT_PROPS = ROOT / "src" / "assets" / "props"

LOGICAL_W, LOGICAL_H = 1344, 756
DPI = 2.0
OUT_W, OUT_H = int(LOGICAL_W * DPI), int(LOGICAL_H * DPI)


def align_clean_to_orig(orig_2x: np.ndarray, clean_raw: np.ndarray) -> np.ndarray:
    """Resize and subpixel-align clean_raw to match orig_2x using phase correlation on unchanged wall/window region."""
    clean_2x = cv2.resize(clean_raw, (OUT_W, OUT_H), interpolation=cv2.INTER_AREA)
    # Use top half (ceiling/whiteboard/windows/coffee machine, completely untouched) to find exact translation shift
    g1 = cv2.cvtColor(orig_2x[: int(OUT_H * 0.45), :], cv2.COLOR_BGR2GRAY).astype(np.float32)
    g2 = cv2.cvtColor(clean_2x[: int(OUT_H * 0.45), :], cv2.COLOR_BGR2GRAY).astype(np.float32)
    (dx, dy), response = cv2.phaseCorrelate(g2, g1)
    print(f"  phaseCorrelate shift: dx={dx:.3f}px, dy={dy:.3f}px (resp={response:.3f})")
    if abs(dx) < 12 and abs(dy) < 12 and response > 0.3:
        M = np.float32([[1, 0, dx], [0, 1, dy]])
        clean_2x = cv2.warpAffine(clean_2x, M, (OUT_W, OUT_H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    return clean_2x


def fill_holes(mask: np.ndarray) -> np.ndarray:
    h, w = mask.shape
    flood = mask.copy()
    ff = np.zeros((h + 2, w + 2), np.uint8)
    cv2.floodFill(flood, ff, (0, 0), 255)
    return mask | cv2.bitwise_not(flood)


def extract_by_diff(
    orig: np.ndarray,
    clean: np.ndarray,
    poly_logical: list[tuple[float, float]],
    thresh: float = 13.0,
    min_area_logical: float = 40.0,
    keep_all_large: bool = False,
) -> tuple[np.ndarray, tuple[float, float, float, float]]:
    """Extract an object that exists in `orig` and was cleanly removed in `clean`."""
    pts = np.array([[round(x * DPI), round(y * DPI)] for x, y in poly_logical], np.int32)
    x0, y0 = max(0, int(pts[:, 0].min())), max(0, int(pts[:, 1].min()))
    x1, y1 = min(OUT_W, int(pts[:, 0].max())), min(OUT_H, int(pts[:, 1].max()))

    region = np.zeros((y1 - y0, x1 - x0), np.uint8)
    cv2.fillPoly(region, [pts - [x0, y0]], 255)

    a = cv2.cvtColor(orig[y0:y1, x0:x1], cv2.COLOR_BGR2LAB).astype(np.float32)
    b = cv2.cvtColor(clean[y0:y1, x0:x1], cv2.COLOR_BGR2LAB).astype(np.float32)
    diff = np.linalg.norm(a - b, axis=2)

    m = ((diff > thresh) & (region > 0)).astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))

    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    min_a = int(min_area_logical * DPI * DPI)
    keep = np.zeros_like(m)
    if n > 1:
        if keep_all_large:
            for i in range(1, n):
                if st[i, cv2.CC_STAT_AREA] >= min_a:
                    keep[lab == i] = 255
        else:
            big = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
            keep[lab == big] = 255
            for i in range(1, n):
                if i != big and st[i, cv2.CC_STAT_AREA] >= min_a * 2.5:
                    keep[lab == i] = 255

    # Fill interior holes (e.g., bright patches on chair cushion that happen to match wood color)
    pad = np.pad(keep, 1)
    pad = fill_holes(pad)
    keep = pad[1:-1, 1:-1] & region

    # Slight dilation + soft anti-aliased edge
    keep = cv2.dilate(keep, np.ones((3, 3), np.uint8))
    alpha = cv2.GaussianBlur(keep, (0, 0), 1.0)
    alpha = np.minimum(alpha, region)

    rgba = cv2.cvtColor(orig[y0:y1, x0:x1], cv2.COLOR_BGR2BGRA)
    rgba[:, :, 3] = alpha

    ys, xs = np.where(alpha > 4)
    if len(xs) == 0:
        raise RuntimeError(f"Empty extraction for poly {poly_logical}")
    cx0, cy0, cx1, cy1 = int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1
    crop = rgba[cy0:cy1, cx0:cx1]

    lx = round((x0 + cx0) / DPI, 2)
    ly = round((y0 + cy0) / DPI, 2)
    lw = round((cx1 - cx0) / DPI, 2)
    lh = round((cy1 - cy0) / DPI, 2)
    return crop, (lx, ly, lw, lh)


def build_midground_desk_occlusion(clean_2x: np.ndarray) -> tuple[np.ndarray, tuple[float, float, float, float]]:
    """Build midground occlusion cutout of the desk island + monitors (occludes back-row Lu & Su when behind desk)."""
    # Tight polygon tracing the top silhouette of monitors & desks in front of Lu and Su
    # Back-row actors sit/walk around y=420..475; everything in front of them (monitors, binders, desk surfaces, front cabinets) occludes their legs/lower torso.
    poly_logical = [
        (336, 540), (390, 444), (392, 412), (455, 412), (456, 392), (590, 392), (592, 415),
        (728, 415), (728, 392), (862, 392), (866, 424), (940, 424), (944, 360), (1006, 390),
        (1008, 418), (1152, 540), (1152, 686), (336, 686),
    ]
    pts = np.array([[round(x * DPI), round(y * DPI)] for x, y in poly_logical], np.int32)
    x0, y0 = int(pts[:, 0].min()), int(pts[:, 1].min())
    x1, y1 = int(pts[:, 0].max()), int(pts[:, 1].max())
    mask = np.zeros((y1 - y0, x1 - x0), np.uint8)
    cv2.fillPoly(mask, [pts - [x0, y0]], 255)
    alpha = cv2.GaussianBlur(mask, (0, 0), 1.0)
    rgba = cv2.cvtColor(clean_2x[y0:y1, x0:x1], cv2.COLOR_BGR2BGRA)
    rgba[:, :, 3] = alpha
    return rgba, (round(x0 / DPI, 2), round(y0 / DPI, 2), round((x1 - x0) / DPI, 2), round((y1 - y0) / DPI, 2))


def main() -> None:
    OUT_SCENE.mkdir(parents=True, exist_ok=True)
    OUT_PROPS.mkdir(parents=True, exist_ok=True)

    orig_raw = cv2.imread(str(REFS / "hiresbg-empty.png"))
    clean_raw = cv2.imread(str(GEN / "bg-empty-clean.jpg"))
    orig_2x = cv2.resize(orig_raw, (OUT_W, OUT_H), interpolation=cv2.INTER_AREA)
    clean_2x = align_clean_to_orig(orig_2x, clean_raw)

    # Blend ONLY the edited chair/prop areas from clean_2x onto orig_2x so untouched regions remain 100% original 4K quality!
    edit_polys = [
        # 5 chairs
        [(378, 526), (528, 526), (528, 742), (378, 742)],
        [(786, 526), (934, 526), (934, 742), (786, 742)],
        [(1108, 405), (1216, 405), (1216, 630), (1108, 630)],
        [(554, 344), (646, 344), (646, 424), (554, 424)],
        [(700, 344), (792, 344), (792, 424), (700, 424)],
        # 5 props
        [(910, 484), (960, 484), (960, 536), (910, 536)],
        [(596, 476), (668, 476), (668, 536), (596, 536)],
        [(626, 380), (666, 380), (666, 464), (626, 464)],
        [(672, 412), (736, 412), (736, 456), (672, 456)],
        [(1006, 486), (1118, 486), (1118, 540), (1006, 540)],
    ]
    patch_mask = np.zeros((OUT_H, OUT_W), np.uint8)
    for poly in edit_polys:
        pts = np.array([[round(x * DPI), round(y * DPI)] for x, y in poly], np.int32)
        cv2.fillPoly(patch_mask, [pts], 255)
    soft_mask = (cv2.GaussianBlur(patch_mask, (0, 0), 4.0).astype(np.float32) / 255.0)[:, :, None]
    bg_hybrid = np.clip(orig_2x * (1.0 - soft_mask) + clean_2x * soft_mask, 0, 255).astype(np.uint8)
    cv2.imwrite(str(OUT_SCENE / "bg-clean.jpg"), bg_hybrid, [cv2.IMWRITE_JPEG_QUALITY, 93])
    print("Saved hybrid bg-clean.jpg (original 4K sharpness + NanoBanana3 clean floor/desks)")

    manifest: dict = {"canvas": {"w": LOGICAL_W, "h": LOGICAL_H}, "chairs": {}, "props": {}, "midground": {}}

    chair_polys = {
        "chen": [(384, 532), (518, 532), (528, 738), (384, 738)],
        "tang": [(790, 532), (928, 532), (930, 738), (788, 738)],
        "xu": [(1116, 412), (1212, 412), (1212, 624), (1126, 624)],
        "lu": [(558, 350), (644, 350), (644, 420), (558, 420)],
        "su": [(702, 350), (788, 350), (788, 420), (702, 420)],
    }
    for name, poly in chair_polys.items():
        # Higher threshold (26.0) excludes soft floor cast shadows & tiny sub-pixel desk edge shifts
        rgba, (x, y, w, h) = extract_by_diff(orig_2x, clean_2x, poly, thresh=26.0, min_area_logical=45.0)
        fname = f"chair-{name}.png"
        cv2.imwrite(str(OUT_SCENE / fname), rgba)
        manifest["chairs"][name] = {"file": fname, "x": x, "y": y, "w": w, "h": h}
        print(f"  chair {name}: ({x},{y},{w},{h}) px={rgba.shape[1]}x{rgba.shape[0]}")

    prop_polys = {
        "tang_mug": [(914, 492), (952, 492), (956, 534), (914, 534)],
        "chen_snacks": [(599, 480), (666, 480), (666, 533), (599, 533)],
        "lu_thermos": [(630, 384), (662, 384), (662, 460), (630, 460)],
        "su_headphones": [(675, 416), (733, 416), (733, 452), (675, 452)],
        "xu_folder": [(1012, 490), (1114, 490), (1114, 536), (1012, 536)],
    }
    for name, poly in prop_polys.items():
        keep_multi = name == "chen_snacks"
        rgba, (x, y, w, h) = extract_by_diff(orig_2x, clean_2x, poly, thresh=22.0, min_area_logical=18.0, keep_all_large=keep_multi)
        fname = f"prop-{name}.png"
        cv2.imwrite(str(OUT_PROPS / fname), rgba)
        manifest["props"][name] = {"file": fname, "x": x, "y": y, "w": w, "h": h}
        print(f"  prop {name}: ({x},{y},{w},{h}) px={rgba.shape[1]}x{rgba.shape[0]}")

    mg_rgba, (mx, my, mw, mh) = build_midground_desk_occlusion(bg_hybrid)
    cv2.imwrite(str(OUT_SCENE / "desk-midground.png"), mg_rgba)
    manifest["midground"]["desk_island"] = {"file": "desk-midground.png", "x": mx, "y": my, "w": mw, "h": mh}
    print(f"  midground desk_island: ({mx},{my},{mw},{mh})")

    (OUT_SCENE / "scene-layers.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print("All scene layers extracted successfully!")


if __name__ == "__main__":
    main()
