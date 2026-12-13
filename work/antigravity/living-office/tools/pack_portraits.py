"""将 hires/portrait-*.png 打包为仓库可用的剧情立绘（900x1200）与方形头像（320x320）。

用法：python -X utf8 tools/pack_portraits.py
"""
from __future__ import annotations

import json
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
HIRES = ROOT / "src" / "assets" / "raw" / "hires"
OUT = ROOT / "src" / "assets" / "portraits"
EVIDENCE = ROOT / "evidence"

CAST = ["chen", "tang", "su", "lu", "xu", "zhou"]
# 头像方形裁切中心比例 (cx, cy, size_ratio_of_width)
AVATAR_CROP = {
    "chen": (0.48, 0.25, 0.56),
    "tang": (0.50, 0.28, 0.56),
    "su": (0.52, 0.26, 0.56),
    "lu": (0.52, 0.22, 0.50),
    "xu": (0.48, 0.26, 0.54),
    "zhou": (0.53, 0.25, 0.52),
}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    manifest: dict = {}
    tiles = []
    for who in CAST:
        src = HIRES / f"portrait-{who}.png"
        if not src.exists():
            print(f"skip {who}: {src.name} missing")
            continue
        im = cv2.imread(str(src))
        h, w = im.shape[:2]

        # 1) 剧情立绘 900x1200
        full = cv2.resize(im, (900, 1200), interpolation=cv2.INTER_AREA)
        f_name = f"portrait-{who}.jpg"
        cv2.imwrite(str(OUT / f_name), full, [cv2.IMWRITE_JPEG_QUALITY, 90])

        # 2) 方形头像 320x320
        cx_r, cy_r, sz_r = AVATAR_CROP[who]
        side = int(round(w * sz_r))
        x0 = max(0, min(w - side, int(round(w * cx_r - side / 2))))
        y0 = max(0, min(h - side, int(round(h * cy_r - side / 2))))
        av = cv2.resize(im[y0 : y0 + side, x0 : x0 + side], (320, 320), interpolation=cv2.INTER_AREA)
        a_name = f"avatar-{who}.jpg"
        cv2.imwrite(str(OUT / a_name), av, [cv2.IMWRITE_JPEG_QUALITY, 90])

        manifest[who] = {"portrait": f_name, "avatar": a_name, "w": 900, "h": 1200}
        tiles.append(cv2.resize(full, (450, 600), interpolation=cv2.INTER_AREA))
        print(f"{who}: wrote {f_name} & {a_name}")

    (OUT / "portraits.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    if len(tiles) == 6:
        grid = np.vstack([np.hstack(tiles[:3]), np.hstack(tiles[3:])])
        cv2.imwrite(str(EVIDENCE / "portraits-cast.jpg"), grid, [cv2.IMWRITE_JPEG_QUALITY, 88])
        print("wrote evidence/portraits-cast.jpg")


if __name__ == "__main__":
    main()
