"""从「无人底图 + 同机位加人编辑图」差分提取坐姿图层。

优先读取 src/assets/raw/hires/ 下的 2K/4K 高清图（兼容 hiresbg-empty.png 与 bg-empty.png），
在原始高清分辨率下做多边形差分抠图，然后：
  - 底图 bg-empty.jpg 输出 3840x2160（4K UHD）供推镜高清显示；
  - 坐姿图层 seat-*.png 输出 2x 逻辑分辨率（对应 2688x1512 基准），边缘锐利且体积可控；
  - layers.json 保持 1344x756 逻辑坐标系，前端无需改定位代码。

用法：python -X utf8 tools/extract_layers.py
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "src" / "assets" / "raw"
HIRES = RAW / "hires"
OUT = ROOT / "src" / "assets" / "layers"

LOGICAL_W, LOGICAL_H = 1344, 756
BG_OUT_W, BG_OUT_H = 3840, 2160
SEAT_DPI = 2.0  # 坐姿图层输出为逻辑像素的 2 倍

# 座位裁切多边形，坐标基于 1344x756 逻辑坐标系。相邻人物之间沿背景缝隙切开，避免串人。
SEATS = {
    "chen": [(355, 352), (527, 352), (527, 446), (570, 446), (570, 712), (355, 712)],
    "tang": [(797, 366), (948, 366), (948, 712), (745, 712), (745, 402), (797, 402)],
    "lu": [(528, 220), (668, 220), (668, 462), (528, 462)],
    "su": [(668, 222), (848, 222), (848, 374), (806, 374), (806, 392), (789, 392), (789, 462), (668, 462)],
    "xu": [(1028, 268), (1248, 268), (1248, 582), (1028, 582)],
}
# 前排屏幕区域（1344x756 逻辑坐标）：这里会叠加真实桌面，图层只保留真正的人物像素，不外扩。
SCREEN_RECTS = [(468, 399, 113, 73), (738, 399, 115, 72)]
THRESH = 12


def find_source(stem: str) -> Path:
    for p in [
        HIRES / f"hires{stem}.png",
        HIRES / f"hires{stem}.jpg",
        HIRES / f"{stem}.png",
        HIRES / f"{stem}.jpg",
        RAW / f"{stem}.jpg",
        RAW / f"{stem}.png",
    ]:
        if p.exists():
            return p
    raise FileNotFoundError(f"missing source for {stem}")


def fill_holes(mask: np.ndarray) -> np.ndarray:
    h, w = mask.shape
    flood = mask.copy()
    ff = np.zeros((h + 2, w + 2), np.uint8)
    cv2.floodFill(flood, ff, (0, 0), 255)
    return mask | cv2.bitwise_not(flood)


def odd(n: float) -> int:
    k = max(3, int(round(n)))
    return k if k % 2 == 1 else k + 1


def extract(
    bg: np.ndarray, im: np.ndarray, poly_logical: list[tuple[int, int]], sx: float, sy: float
) -> tuple[np.ndarray, tuple[float, float, float, float]]:
    pts = np.array([[round(x * sx), round(y * sy)] for x, y in poly_logical], np.int32)
    x0, y0 = int(pts[:, 0].min()), int(pts[:, 1].min())
    x1, y1 = int(pts[:, 0].max()), int(pts[:, 1].max())
    region = np.zeros((y1 - y0, x1 - x0), np.uint8)
    cv2.fillPoly(region, [pts - [x0, y0]], 255)

    a = cv2.cvtColor(bg[y0:y1, x0:x1], cv2.COLOR_BGR2LAB).astype(np.float32)
    b = cv2.cvtColor(im[y0:y1, x0:x1], cv2.COLOR_BGR2LAB).astype(np.float32)
    diff = np.linalg.norm(a - b, axis=2)

    m = ((diff > THRESH) & (region > 0)).astype(np.uint8) * 255
    k_open = odd(3 * sx)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((k_open, k_open), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    min_area = int(60 * sx * sy)
    keep = np.zeros_like(m)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] >= min_area:
            keep[lab == i] = 255

    k_close = odd(15 * sx)
    k_dil = odd(9 * sx)
    m = cv2.morphologyEx(keep, cv2.MORPH_CLOSE, np.ones((k_close, k_close), np.uint8))
    m = cv2.dilate(m, np.ones((k_dil, k_dil), np.uint8))
    pad = np.pad(m, 1)
    pad = fill_holes(pad)
    m = pad[1:-1, 1:-1] & region

    strict = ((diff > THRESH * 2.2) & (region > 0)).astype(np.uint8) * 255
    k_s = odd(3 * sx)
    strict = cv2.morphologyEx(strict, cv2.MORPH_CLOSE, np.ones((k_s, k_s), np.uint8))
    for rx, ry, rw, rh in SCREEN_RECTS:
        ax0 = max(int(round(rx * sx)) - x0, 0)
        ay0 = max(int(round(ry * sy)) - y0, 0)
        ax1 = min(int(round((rx + rw) * sx)) - x0, m.shape[1])
        ay1 = min(int(round((ry + rh) * sy)) - y0, m.shape[0])
        if ax0 < ax1 and ay0 < ay1:
            m[ay0:ay1, ax0:ax1] = strict[ay0:ay1, ax0:ax1]

    alpha = cv2.GaussianBlur(m, (0, 0), 2.0 * sx)
    alpha = np.minimum(alpha, cv2.GaussianBlur(region, (0, 0), 1.4 * sx))
    edge = max(6, int(round(6 * sx)))
    ramp = np.ones_like(alpha, np.float32)
    for k in range(edge):
        f = (k + 1) / (edge + 1)
        ramp[k, :] = np.minimum(ramp[k, :], f)
        ramp[-k - 1, :] = np.minimum(ramp[-k - 1, :], f)
        ramp[:, k] = np.minimum(ramp[:, k], f)
        ramp[:, -k - 1] = np.minimum(ramp[:, -k - 1], f)
    alpha = (alpha.astype(np.float32) * ramp).astype(np.uint8)

    rgba = cv2.cvtColor(im[y0:y1, x0:x1], cv2.COLOR_BGR2BGRA)
    rgba[:, :, 3] = alpha
    ys, xs = np.where(alpha > 2)
    cx0, cy0, cx1, cy1 = int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1
    crop = rgba[cy0:cy1, cx0:cx1]

    lx = (x0 + cx0) / sx
    ly = (y0 + cy0) / sy
    lw = (cx1 - cx0) / sx
    lh = (cy1 - cy0) / sy

    # 缩放到 2x 逻辑分辨率，保持锐利且控制体积
    out_w = max(1, round(lw * SEAT_DPI))
    out_h = max(1, round(lh * SEAT_DPI))
    if crop.shape[1] > out_w or crop.shape[0] > out_h:
        crop = cv2.resize(crop, (out_w, out_h), interpolation=cv2.INTER_AREA)

    return crop, (round(lx, 2), round(ly, 2), round(lw, 2), round(lh, 2))


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    bg_path = find_source("bg-empty")
    bg = cv2.imread(str(bg_path))
    H, W = bg.shape[:2]
    sx, sy = W / LOGICAL_W, H / LOGICAL_H
    print(f"bg source: {bg_path.name} ({W}x{H}, scale={sx:.3f}x)")

    if W > BG_OUT_W:
        bg_out = cv2.resize(bg, (BG_OUT_W, BG_OUT_H), interpolation=cv2.INTER_AREA)
    else:
        bg_out = bg
    cv2.imwrite(str(OUT / "bg-empty.jpg"), bg_out, [cv2.IMWRITE_JPEG_QUALITY, 92])
    print(f"wrote bg-empty.jpg ({bg_out.shape[1]}x{bg_out.shape[0]})")

    manifest: dict = {"canvas": {"w": LOGICAL_W, "h": LOGICAL_H}, "seated": {}}
    for pose, stem in [("work", "seated-work"), ("slack", "seated-slack")]:
        im_path = find_source(stem)
        im = cv2.imread(str(im_path))
        if im.shape != bg.shape:
            im = cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA)
        for who, poly in SEATS.items():
            rgba, (x, y, w, h) = extract(bg, im, poly, sx, sy)
            name = f"seat-{who}-{pose}.png"
            cv2.imwrite(str(OUT / name), rgba)
            manifest["seated"].setdefault(who, {})[pose] = {"file": name, "x": x, "y": y, "w": w, "h": h}
            print(f"{name}: logical=({x},{y},{w},{h}) px={rgba.shape[1]}x{rgba.shape[0]}")
    (OUT / "layers.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
