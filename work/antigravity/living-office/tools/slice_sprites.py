"""把洋红底 4x2 精灵表切成透明单帧，并记录脚底锚点。

帧顺序：idle, front_a, front_b, coffee, back_a, back_b, side_a, side_b（side 朝右）。
同一张表内保持原始相对比例；不同人物统一缩放到相同的头身高度（以 idle 高度为准）。
用法：python -X utf8 tools/slice_sprites.py
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "src" / "assets" / "raw"
OUT = ROOT / "src" / "assets" / "sprites"
FRAMES = ["idle", "front_a", "front_b", "coffee", "back_a", "back_b", "side_a", "side_b"]
WHO = ["chen", "tang", "lu", "su", "xu"]
# 统一后 idle 站姿高度（像素，基于 1344x756 底图坐标系下的“前排”深度）。
TARGET_IDLE_H = 262
HEIGHT_FACTOR = {"chen": 1.0, "tang": 0.97, "lu": 1.05, "su": 0.97, "xu": 1.0}


def key_magenta(img: np.ndarray) -> np.ndarray:
    f = img.astype(np.float32)
    b, g, r = f[:, :, 0], f[:, :, 1], f[:, :, 2]
    # 洋红程度：r、b 高而 g 低
    mag = np.minimum(r, b) - g
    alpha = np.clip(1.0 - (mag - 60) / 90.0, 0, 1)  # mag<=60 不透明，>=150 全透明
    # 去洋红溢色
    spill = np.clip(np.minimum(r, b) - g - 20, 0, None) * (alpha < 1)
    f[:, :, 0] -= spill * 0.6
    f[:, :, 2] -= spill * 0.6
    out = np.dstack([np.clip(f, 0, 255), alpha * 255]).astype(np.uint8)
    a = out[:, :, 3]
    a = cv2.morphologyEx(a, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    out[:, :, 3] = a
    return out


def cells(rgba: np.ndarray) -> list[np.ndarray]:
    h, w = rgba.shape[:2]
    res = []
    for row in range(2):
        for col in range(4):
            c = rgba[row * h // 2 : (row + 1) * h // 2, col * w // 4 : (col + 1) * w // 4]
            a = c[:, :, 3]
            n, lab, st, _ = cv2.connectedComponentsWithStats((a > 40).astype(np.uint8))
            if n <= 1:
                res.append(c)
                continue
            big = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
            keep = np.zeros_like(a, bool)
            for i in range(1, n):
                # 保留主体以及靠近主体的小部件（如咖啡杯、发圈）
                if i == big or st[i, cv2.CC_STAT_AREA] > 150:
                    keep |= lab == i
            c = c.copy()
            c[:, :, 3] = np.where(cv2.dilate(keep.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0, c[:, :, 3], 0)
            ys, xs = np.where(c[:, :, 3] > 10)
            res.append(c[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1])
    return res


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    manifest: dict = {}
    for who in WHO:
        src = RAW / f"sheet-{who}.jpg"
        if not src.exists():
            print(f"skip {who}: {src.name} missing")
            continue
        rgba = key_magenta(cv2.imread(str(src)))
        frames = cells(rgba)
        base_h = TARGET_IDLE_H * HEIGHT_FACTOR[who]
        scale = base_h / frames[0].shape[0]
        manifest[who] = {}
        for name, fr in zip(FRAMES, frames):
            h, w = fr.shape[:2]
            # 生图偶尔把背面/侧面画小几个百分点，统一到站姿高度（误差 12% 以内才校正）
            s = scale
            ratio = base_h / (h * scale)
            if 1.0 < ratio < 1.12:
                s = scale * ratio
            nw, nh = max(1, round(w * s)), max(1, round(h * s))
            fr2 = cv2.resize(fr, (nw, nh), interpolation=cv2.INTER_AREA)
            file = f"{who}-{name}.png"
            cv2.imwrite(str(OUT / file), fr2)
            # 锚点：底边中点（脚底）
            manifest[who][name] = {"file": file, "w": nw, "h": nh, "ax": nw / 2, "ay": nh}
        print(who, "scale", round(scale, 3), [manifest[who][n]["h"] for n in FRAMES])
    (OUT / "sprites.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()

