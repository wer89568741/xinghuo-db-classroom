"""把洋红底 4x2 精灵表切成透明单帧，并记录逻辑尺寸与脚底锚点。

优先读取 src/assets/raw/hires/ 下的高清图（兼容 hiressheet-*.png 与 sheet-*.png）。
输出 PNG 为 2x 逻辑分辨率（超采样，1080p/4K 显示更锐利），sprites.json 存 1344x756 逻辑宽高。
帧顺序：idle, front_a, front_b, coffee, back_a, back_b, side_a, side_b（side 朝右）。

用法：python -X utf8 tools/slice_sprites.py
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "src" / "assets" / "raw"
HIRES = RAW / "hires"
OUT = ROOT / "src" / "assets" / "sprites"
FRAMES = ["idle", "front_a", "front_b", "coffee", "back_a", "back_b", "side_a", "side_b"]
WHO = ["chen", "tang", "lu", "su", "xu"]
TARGET_IDLE_H = 262  # 逻辑高度（1344x756 坐标系）
SPRITE_DPI = 2.0  # 输出 PNG 像素为逻辑尺寸的 2 倍
HEIGHT_FACTOR = {"chen": 1.0, "tang": 0.97, "lu": 1.05, "su": 0.97, "xu": 1.0}


def find_sheet(who: str) -> Path | None:
    for p in [
        HIRES / f"hiressheet-{who}.png",
        HIRES / f"hiressheet-{who}.jpg",
        HIRES / f"sheet-{who}.png",
        HIRES / f"sheet-{who}.jpg",
        RAW / f"sheet-{who}.jpg",
        RAW / f"sheet-{who}.png",
    ]:
        if p.exists():
            return p
    return None


def key_magenta(img: np.ndarray) -> np.ndarray:
    f = img.astype(np.float32)
    b, g, r = f[:, :, 0], f[:, :, 1], f[:, :, 2]
    mag = np.minimum(r, b) - g
    alpha = np.clip(1.0 - (mag - 60) / 90.0, 0, 1)
    spill = np.clip(np.minimum(r, b) - g - 20, 0, None) * (alpha < 1)
    f[:, :, 0] -= spill * 0.6
    f[:, :, 2] -= spill * 0.6
    out = np.dstack([np.clip(f, 0, 255), alpha * 255]).astype(np.uint8)
    a = out[:, :, 3]
    k = 3 if img.shape[1] > 2500 else 2
    a = cv2.morphologyEx(a, cv2.MORPH_OPEN, np.ones((k, k), np.uint8))
    out[:, :, 3] = a
    return out


def cells(rgba: np.ndarray) -> list[np.ndarray]:
    h, w = rgba.shape[:2]
    scale_area = (w / 1344.0) ** 2
    min_part = int(150 * scale_area)
    k_dil = max(5, int(round(5 * (w / 1344.0)))) | 1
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
                if i == big or st[i, cv2.CC_STAT_AREA] > min_part:
                    keep |= lab == i
            c = c.copy()
            c[:, :, 3] = np.where(cv2.dilate(keep.astype(np.uint8), np.ones((k_dil, k_dil), np.uint8)) > 0, c[:, :, 3], 0)
            ys, xs = np.where(c[:, :, 3] > 10)
            res.append(c[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1])
    return res


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    manifest: dict = {}
    for who in WHO:
        src = find_sheet(who)
        if not src:
            print(f"skip {who}: missing")
            continue
        rgba = key_magenta(cv2.imread(str(src)))
        frames = cells(rgba)
        base_h = TARGET_IDLE_H * HEIGHT_FACTOR[who]
        scale = base_h / frames[0].shape[0]
        manifest[who] = {}
        for name, fr in zip(FRAMES, frames):
            h, w = fr.shape[:2]
            s = scale
            ratio = base_h / (h * scale)
            if 1.0 < ratio < 1.12:
                s = scale * ratio
            lw = max(1, round(w * s))
            lh = max(1, round(h * s))
            pw = max(1, round(w * s * SPRITE_DPI))
            ph = max(1, round(h * s * SPRITE_DPI))
            fr2 = cv2.resize(fr, (pw, ph), interpolation=cv2.INTER_AREA)
            file = f"{who}-{name}.png"
            cv2.imwrite(str(OUT / file), fr2)
            manifest[who][name] = {"file": file, "w": lw, "h": lh, "ax": lw / 2, "ay": lh}
        print(f"{who} ({src.name}): logical_h={[manifest[who][n]['h'] for n in FRAMES]}, px_idle={round(manifest[who]['idle']['w']*SPRITE_DPI)}x{round(manifest[who]['idle']['h']*SPRITE_DPI)}")
    (OUT / "sprites.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
