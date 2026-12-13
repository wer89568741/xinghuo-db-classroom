"""从「无人底图 + 同机位加人编辑图」差分提取坐姿图层。

做法：逐座位矩形内计算与底图的色差，阈值 -> 闭运算 -> 外扩 -> 填洞 -> 羽化。
外扩与填洞只会多包进与底图几乎一致的像素，叠回底图时不可见，因此遮挡关系
（椅背挡住人、桌子挡住腿）天然正确。输出 RGBA 裁片与 layers.json。
用法：python -X utf8 tools/extract_layers.py
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "src" / "assets" / "raw"
OUT = ROOT / "src" / "assets" / "layers"

# 座位裁切多边形，坐标基于 1344x756 底图。相邻人物之间沿背景缝隙切开，避免串人。
SEATS = {
    "chen": [(355, 352), (527, 352), (527, 446), (570, 446), (570, 712), (355, 712)],
    "tang": [(797, 366), (948, 366), (948, 712), (745, 712), (745, 402), (797, 402)],
    "lu": [(528, 220), (668, 220), (668, 462), (528, 462)],
    "su": [(668, 222), (848, 222), (848, 374), (806, 374), (806, 392), (789, 392), (789, 462), (668, 462)],
    "xu": [(1028, 268), (1248, 268), (1248, 582), (1028, 582)],
}
# 前排屏幕区域：这里会叠加真实桌面，图层只保留真正的人物像素，不外扩，避免薄荷色描边。
SCREEN_RECTS = [(469, 400, 111, 71), (739, 400, 113, 70)]
POSES = {"work": "seated-work.jpg", "slack": "seated-slack.jpg"}
THRESH = 11


def fill_holes(mask: np.ndarray) -> np.ndarray:
    h, w = mask.shape
    flood = mask.copy()
    ff = np.zeros((h + 2, w + 2), np.uint8)
    cv2.floodFill(flood, ff, (0, 0), 255)
    return mask | cv2.bitwise_not(flood)


def extract(bg: np.ndarray, im: np.ndarray, poly: list[tuple[int, int]]) -> tuple[np.ndarray, tuple[int, int, int, int]]:
    pts = np.array(poly, np.int32)
    x0, y0 = pts.min(axis=0)
    x1, y1 = pts.max(axis=0)
    region = np.zeros((y1 - y0, x1 - x0), np.uint8)
    cv2.fillPoly(region, [pts - [x0, y0]], 255)
    a = cv2.cvtColor(bg[y0:y1, x0:x1], cv2.COLOR_BGR2LAB).astype(np.float32)
    b = cv2.cvtColor(im[y0:y1, x0:x1], cv2.COLOR_BGR2LAB).astype(np.float32)
    diff = np.linalg.norm(a - b, axis=2)
    m = ((diff > THRESH) & (region > 0)).astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    keep = np.zeros_like(m)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] >= 60:
            keep[lab == i] = 255
    m = cv2.morphologyEx(keep, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
    m = cv2.dilate(m, np.ones((9, 9), np.uint8))
    # 边框处补零，便于填洞
    pad = np.pad(m, 1)
    pad = fill_holes(pad)
    m = pad[1:-1, 1:-1] & region
    strict = ((diff > THRESH * 2.2) & (region > 0)).astype(np.uint8) * 255
    strict = cv2.morphologyEx(strict, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    for sx, sy, sw, sh in SCREEN_RECTS:
        ax0, ay0 = max(sx - x0, 0), max(sy - y0, 0)
        ax1, ay1 = min(sx + sw - x0, m.shape[1]), min(sy + sh - y0, m.shape[0])
        if ax0 < ax1 and ay0 < ay1:
            m[ay0:ay1, ax0:ax1] = strict[ay0:ay1, ax0:ax1]
    alpha = cv2.GaussianBlur(m, (0, 0), 2.2)
    alpha = np.minimum(alpha, cv2.GaussianBlur(region, (0, 0), 1.5))
    # 矩形边缘强制淡出，避免硬边
    edge = 6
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
    ys, xs = np.where(alpha > 0)
    cx0, cy0, cx1, cy1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    return rgba[cy0:cy1, cx0:cx1], (int(x0 + cx0), int(y0 + cy0), int(cx1 - cx0), int(cy1 - cy0))


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    bg = cv2.imread(str(RAW / "bg-empty.jpg"))
    cv2.imwrite(str(OUT / "bg-empty.jpg"), bg, [cv2.IMWRITE_JPEG_QUALITY, 95])
    manifest: dict = {"canvas": {"w": int(bg.shape[1]), "h": int(bg.shape[0])}, "seated": {}}
    for pose, fname in POSES.items():
        im = cv2.imread(str(RAW / fname))
        for who, box in SEATS.items():
            rgba, (x, y, w, h) = extract(bg, im, box)
            name = f"seat-{who}-{pose}.png"
            cv2.imwrite(str(OUT / name), rgba)
            manifest["seated"].setdefault(who, {})[pose] = {"file": name, "x": x, "y": y, "w": w, "h": h}
            print(f"{name}: x={x} y={y} w={w} h={h}")
    (OUT / "layers.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
