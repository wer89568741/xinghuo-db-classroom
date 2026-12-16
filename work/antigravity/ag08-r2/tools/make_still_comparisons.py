"""
Generates side-by-side Before (v1) vs After (AG08-R2) high-res still comparison sheets
at the exact forensic bug timestamps (Chen t=360ms, t=565ms, t=1448ms/1455ms; Tang t=580ms).
"""
import os
from PIL import Image, ImageDraw

ROOT = r"D:\DATA_BASE\work\antigravity\ag08-r2"
FORENSICS = os.path.join(ROOT, "evidence", "forensics")
R1 = os.path.join(ROOT, "evidence", "review-r1")
FINAL = os.path.join(ROOT, "evidence", "final")
os.makedirs(FINAL, exist_ok=True)

pairs = [
    (
        "Chen 1920x1080 @ t=360ms — EXACT USER SCREENSHOT BUG (v1: rotated bezel + floating sharp sticker + exposed mint vs R2: 0.00px locked!)",
        os.path.join(FORENSICS, "before-chen-1920x1080-t0360.jpg"),
        os.path.join(R1, "after-chen-first-t0360.jpg"),
        "still-compare-chen-t0360.jpg",
    ),
    (
        "Chen 1920x1080 @ t=555–565ms — SHOULDER PASS (v1: floating sticker over blurred shoulder vs R2: clean aligned OTS!)",
        os.path.join(FORENSICS, "before-chen-1920x1080-t0565.jpg"),
        os.path.join(R1, "after-chen-first-t0555.jpg"),
        "still-compare-chen-t0555.jpg",
    ),
    (
        "Chen 1920x1080 @ t=1448–1455ms — OTS->POV HANDOFF (v1: double bezels/thermos/sticky-notes vs R2: 0.00px projective orbit!)",
        os.path.join(FORENSICS, "before-chen-1920x1080-t1448.jpg"),
        os.path.join(R1, "after-chen-first-t1455.jpg"),
        "still-compare-chen-t1455.jpg",
    ),
    (
        "Tang 1920x1080 @ t=580ms — LEFT-SHOULDER PASS (v1: floating sharp sticker over neck vs R2: real SSMS locked in OTS bezel!)",
        os.path.join(FORENSICS, "before-tang-1920x1080-t0580.jpg"),
        os.path.join(R1, "after-tang-first-ssms-t0580.jpg"),
        "still-compare-tang-t0580.jpg",
    ),
]

tw, th = 940, 529
rows = []
for title, b_path, a_path, out_name in pairs:
    if not (os.path.exists(b_path) and os.path.exists(a_path)):
        print("Skipping missing:", b_path, a_path)
        continue
    b_im = Image.open(b_path).convert("RGB").resize((tw, th), Image.Resampling.LANCZOS)
    a_im = Image.open(a_path).convert("RGB").resize((tw, th), Image.Resampling.LANCZOS)
    card = Image.new("RGB", (tw * 2 + 30, th + 54), (16, 22, 34))
    d = ImageDraw.Draw(card)
    d.text((16, 10), title, fill=(245, 248, 255))
    d.text((16, 30), "BEFORE (v1 integrated)", fill=(251, 191, 36))
    d.text((tw + 20, 30), "AFTER (AG08-R2 fixed)", fill=(74, 222, 128))
    card.paste(b_im, (10, 48))
    card.paste(a_im, (tw + 20, 48))
    card.save(os.path.join(FINAL, out_name), quality=93)
    rows.append(card)

if rows:
    W = rows[0].width
    H = sum(c.height + 10 for c in rows) + 10
    all_im = Image.new("RGB", (W, H), (10, 14, 22))
    y = 10
    for c in rows:
        all_im.paste(c, (0, y))
        y += c.height + 10
    all_im.save(os.path.join(FINAL, "still-before-vs-after-summary.jpg"), quality=92)
    print("Saved still-before-vs-after-summary.jpg and 4 individual comparison stills!")
