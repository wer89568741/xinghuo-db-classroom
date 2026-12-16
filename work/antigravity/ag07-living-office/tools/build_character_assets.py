"""AG07 Unified Character Asset & Sprite Sheet Pipeline.

Processes:
1. Existing 5440x3060 reference turnaround sheets (`hiressheet-{who}.png`) -> 8 base frames per character
2. Existing 2x seated layers (`seat-{who}-{work,slack}.png`) -> preserved with exact 1344x756 logical coordinates
3. All newly generated NanoBanana3 4x2 sprite sheets (`src/assets/raw/generated/*.jpg|png`) -> chroma-keyed,
   spill-suppressed, connected-component cleaned, scale-normalized, foot-anchored transparent 2x PNG frames!

Outputs:
- `src/assets/characters/{who}/*.png`
- `src/assets/characters/manifest.json` (logical 1344x756 metrics + anchor points)
"""
from __future__ import annotations

import json
import shutil
from pathlib import Path
import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
REFS = ROOT / "src" / "assets" / "raw" / "refs"
GEN = ROOT / "src" / "assets" / "raw" / "generated"
OUT = ROOT / "src" / "assets" / "characters"

WHO = ["chen", "tang", "lu", "su", "xu"]
BASE_FRAMES = ["idle", "front_a", "front_b", "coffee", "back_a", "back_b", "side_a", "side_b"]
TARGET_IDLE_H = 262.0
DPI = 2.0
HEIGHT_FACTOR = {"chen": 1.0, "tang": 0.97, "lu": 1.05, "su": 0.97, "xu": 1.0}

# Mapping of generated 4x2 NanoBanana3 sheets -> (character, list of 8 frame names, normalize_mode)
# normalize_mode:
#   'standing' -> scale so character height matches TARGET_IDLE_H * HEIGHT_FACTOR[who], anchor at foot bottom-center
#   'mixed'    -> row 0 is standing (match standing height), row 1 is seated action (match seated height ~0.88 * standing)
GENERATED_SHEETS: list[tuple[str, str, list[str], str]] = [
    (
        "tang-walk-side-8f",
        "tang",
        [
            "walk_side_0", "walk_side_1", "walk_side_2", "walk_side_3",
            "walk_side_4", "walk_side_5", "walk_side_6", "walk_side_7",
        ],
        "standing",
    ),
    (
        "tang-actions-sheet",
        "tang",
        [
            "stand_peek", "coffee_brew", "stand_wave", "stand_rise",
            "seat_stretch", "seat_look_neighbor", "seat_drink_coffee", "seat_fix_hair",
        ],
        "mixed",
    ),
    (
        "chen-actions-sheet",
        "chen",
        [
            "stand_ask", "coffee_brew", "stand_wave", "stand_rise",
            "seat_stretch", "seat_look_neighbor", "seat_scratch_head", "seat_snack",
        ],
        "mixed",
    ),
    (
        "su-actions-sheet",
        "su",
        [
            "stand_wave", "coffee_brew", "stand_rise", "stand_peek",
            "seat_stretch", "seat_headphones", "seat_startled", "seat_think",
        ],
        "mixed",
    ),
    (
        "xu-actions-sheet",
        "xu",
        [
            "stand_patrol", "stand_nod", "coffee_brew", "stand_rise",
            "seat_folder", "seat_think", "seat_look_camera", "seat_drink_coffee",
        ],
        "mixed",
    ),
    (
        "lu-actions-sheet",
        "lu",
        [
            "stand_guide", "coffee_brew", "stand_wave", "stand_rise",
            "seat_stretch", "seat_glasses", "seat_think", "seat_look_camera",
        ],
        "mixed",
    ),
    (
        "chen-walk-side-8f",
        "chen",
        [
            "walk_side_0", "walk_side_1", "walk_side_2", "walk_side_3",
            "walk_side_4", "walk_side_5", "walk_side_6", "walk_side_7",
        ],
        "standing",
    ),
    (
        "su-walk-side-8f",
        "su",
        [
            "walk_side_0", "walk_side_1", "walk_side_2", "walk_side_3",
            "walk_side_4", "walk_side_5", "walk_side_6", "walk_side_7",
        ],
        "standing",
    ),
    (
        "xu-walk-side-8f",
        "xu",
        [
            "walk_side_0", "walk_side_1", "walk_side_2", "walk_side_3",
            "walk_side_4", "walk_side_5", "walk_side_6", "walk_side_7",
        ],
        "standing",
    ),
    (
        "lu-walk-side-8f",
        "lu",
        [
            "walk_side_0", "walk_side_1", "walk_side_2", "walk_side_3",
            "walk_side_4", "walk_side_5", "walk_side_6", "walk_side_7",
        ],
        "standing",
    ),
]


# Specific frames that need horizontal mirror to match their desk orientation cleanly
FLIP_FRAMES: set[tuple[str, str]] = {
    ("xu", "seat_look_camera"),
    ("xu", "seat_drink_coffee"),
}


def key_magenta(img: np.ndarray) -> np.ndarray:
    """Studio-grade magenta (#FF00FF) chroma key with JPEG-halo decontamination and edge choke."""
    f = img.astype(np.float32)
    b, g, r = f[:, :, 0], f[:, :, 1], f[:, :, 2]

    # Pure magenta has high R and high B, very low G
    mag = np.minimum(r, b) - g
    # Tighter threshold removes JPEG magenta compression fringe cleanly
    alpha = np.clip(1.0 - (mag - 34.0) / 58.0, 0.0, 1.0)
    a_u8 = (alpha * 255.0).astype(np.uint8)

    # Slight morphological cleanup + 1px choke on outer edge to kill residual pink fringe
    k = 3 if img.shape[1] > 2000 else 2
    a_u8 = cv2.morphologyEx(a_u8, cv2.MORPH_OPEN, np.ones((k, k), np.uint8))
    eroded = cv2.erode(a_u8, np.ones((3, 3), np.uint8))
    # Soften only the outermost 1px rim
    a_u8 = np.minimum(a_u8, cv2.GaussianBlur(eroded, (3, 3), 0.7))

    # Identify outer 4px halo band near transparency for aggressive magenta color decontamination
    solid = (a_u8 > 245).astype(np.uint8) * 255
    inner = cv2.erode(solid, np.ones((7, 7), np.uint8))
    rim = (a_u8 > 0) & (inner == 0)

    # Neutralize magenta spill on rim pixels (clamping excess R and B toward neutral/dark brown lineart)
    # Note: coral-red scrunchie has high R, LOW B (so min(R,B) is LOW -> never touched!)
    excess = np.clip(np.minimum(r, b) - g - 4.0, 0.0, None)
    spill = np.where(rim, excess, np.clip(mag - 24.0, 0.0, None) * (a_u8 < 250))
    f[:, :, 0] = np.clip(b - spill * 1.05, 0, 255)
    f[:, :, 2] = np.clip(r - spill * 0.95, 0, 255)

    out = np.dstack([f, a_u8.astype(np.float32)]).astype(np.uint8)
    return out


def slice_4x2(rgba: np.ndarray) -> list[np.ndarray]:
    """Slice a 4x2 sprite sheet into 8 tightly cropped, dust-cleaned RGBA frames."""
    h, w = rgba.shape[:2]
    scale_area = (w / 1344.0) ** 2
    min_part = int(120 * scale_area)
    k_dil = max(5, int(round(5 * (w / 1344.0)))) | 1
    res = []
    for row in range(2):
        for col in range(4):
            y0, y1 = row * h // 2, (row + 1) * h // 2
            x0, x1 = col * w // 4, (col + 1) * w // 4
            c = rgba[y0:y1, x0:x1].copy()
            a = c[:, :, 3]
            n, lab, st, _ = cv2.connectedComponentsWithStats((a > 40).astype(np.uint8))
            if n <= 1:
                res.append(c)
                continue
            big = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
            keep = np.zeros_like(a, bool)
            for i in range(1, n):
                if i == big or st[i, cv2.CC_STAT_AREA] >= min_part:
                    keep |= lab == i
            keep_dil = cv2.dilate(keep.astype(np.uint8), np.ones((k_dil, k_dil), np.uint8))
            c[:, :, 3] = np.where(keep_dil > 0, c[:, :, 3], 0)
            ys, xs = np.where(c[:, :, 3] > 10)
            if len(xs) == 0:
                res.append(c)
            else:
                res.append(c[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1])
    return res


def find_gen_file(stem: str) -> Path | None:
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        p = GEN / f"{stem}{ext}"
        if p.exists():
            return p
    return None


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    layers_meta = json.loads((REFS / "layers.json").read_text(encoding="utf-8"))

    manifest: dict = {"canvas": {"w": 1344, "h": 756}, "characters": {}}

    # 1. Base turnaround sheets & existing seated layers for all 5 characters
    for who in WHO:
        cdir = OUT / who
        cdir.mkdir(parents=True, exist_ok=True)
        entry: dict = {"seated": {}, "sprites": {}}

        # Copy 2x seated work & slack layers
        for pose in ("work", "slack"):
            src_png = REFS / f"seat-{who}-{pose}.png"
            dst_png = cdir / f"seat-{pose}.png"
            shutil.copy2(src_png, dst_png)
            meta = layers_meta["seated"][who][pose]
            entry["seated"][pose] = {
                "file": f"{who}/seat-{pose}.png",
                "x": meta["x"],
                "y": meta["y"],
                "w": meta["w"],
                "h": meta["h"],
            }

        # Slice 5440x3060 turnaround sheet
        sheet = REFS / f"hiressheet-{who}.png"
        rgba = key_magenta(cv2.imread(str(sheet)))
        frames = slice_4x2(rgba)
        base_h = TARGET_IDLE_H * HEIGHT_FACTOR[who]
        scale = base_h / frames[0].shape[0]
        for fname, fr in zip(BASE_FRAMES, frames):
            fh, fw = fr.shape[:2]
            s = scale
            ratio = base_h / (fh * scale)
            if 1.0 < ratio < 1.12:
                s = scale * ratio
            lw = max(1, round(fw * s))
            lh = max(1, round(fh * s))
            pw = max(1, round(fw * s * DPI))
            ph = max(1, round(fh * s * DPI))
            fr2 = cv2.resize(fr, (pw, ph), interpolation=cv2.INTER_AREA)
            out_file = f"{fname}.png"
            cv2.imwrite(str(cdir / out_file), fr2)
            entry["sprites"][fname] = {
                "file": f"{who}/{out_file}",
                "w": lw,
                "h": lh,
                "ax": round(lw / 2, 1),
                "ay": lh,
            }

        manifest["characters"][who] = entry
        print(f"Base {who}: 2 seated + {len(BASE_FRAMES)} base sprites ready")

    # 2. Newly generated NanoBanana3 sheets
    for stem, who, names, mode in GENERATED_SHEETS:
        src = find_gen_file(stem)
        if not src:
            print(f"  [pending] {stem} not found yet")
            continue
        cdir = OUT / who
        rgba = key_magenta(cv2.imread(str(src)))
        frames = slice_4x2(rgba)
        base_h = TARGET_IDLE_H * HEIGHT_FACTOR[who]
        # Compute median height of row 0 as standing reference height
        r0_hs = [fr.shape[0] for fr in frames[:4] if fr.shape[0] > 20]
        ref_h_r0 = float(np.median(r0_hs)) if r0_hs else 1.0

        for idx, (fname, fr) in enumerate(zip(names, frames)):
            if (who, fname) in FLIP_FRAMES:
                fr = cv2.flip(fr, 1)
            fh, fw = fr.shape[:2]
            if mode == "standing" or idx < 4:
                # Standing / walk / transition frame: preserve relative height variation (e.g. walk bob or crouch!)
                s = base_h / ref_h_r0
                # Gentle clamp so frames don't diverge wildly
                target_lh = fh * s
                if target_lh > base_h * 1.10:
                    s = (base_h * 1.06) / fh
                elif target_lh < base_h * 0.78:
                    s = (base_h * 0.85) / fh
            else:
                # Seated action frame: normalize proportionally to standing scale (seated poses are ~0.92..1.05 of standing height, e.g. stretching arms up is slightly taller)
                s = (base_h * 0.96) / ref_h_r0
                if fname.endswith("stretch"):
                    s = (base_h * 1.02) / max(fh, ref_h_r0)
            lw = max(1, round(fw * s))
            lh = max(1, round(fh * s))
            pw = max(1, round(fw * s * DPI))
            ph = max(1, round(fh * s * DPI))
            fr2 = cv2.resize(fr, (pw, ph), interpolation=cv2.INTER_AREA)
            out_file = f"{fname}.png"
            cv2.imwrite(str(cdir / out_file), fr2)
            manifest["characters"][who]["sprites"][fname] = {
                "file": f"{who}/{out_file}",
                "w": lw,
                "h": lh,
                "ax": round(lw / 2, 1),
                "ay": lh,
            }
        print(f"  [built] {stem} -> {who}: {len(names)} frames ({', '.join(names[:4])}...)")

    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {OUT / 'manifest.json'}")


if __name__ == "__main__":
    main()
