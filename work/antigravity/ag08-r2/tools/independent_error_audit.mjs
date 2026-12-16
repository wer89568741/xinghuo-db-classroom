/**
 * AG08-R2 Independent Pixel-Truth Inner-Bezel Error Audit.
 * NEVER uses timeline-r2.ts's own quad output to self-verify!
 * Instead:
 *   1. Injects a solid vivid calibration desktop (#FF00FF interior) into real Edge/Chrome
 *      rendering dist/demo.html across 2560x1300, 1920x1080, 1366x768, 1024x768.
 *   2. Captures raw rendered PNGs at key frames of rig-office, rig-ots, and rig-pov.
 *   3. Passes raw PNGs to Python to independently detect:
 *      (a) Actual rendered desktop pixel polygon (via magenta chroma mask)
 *      (b) Actual dark monitor bezel inner edge surrounding the desktop (via outward radial luma scan)
 *      (c) Any stray desktop pixel leaking outside the bezel OR any exposed mint-green placeholder pixel!
 */
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const demoUrl = pathToFileURL(path.join(root, 'dist', 'demo.html')).href
const auditDir = path.join(root, 'evidence', 'final', 'error-audit')
mkdirSync(auditDir, { recursive: true })

const cases = [
  { vw: 1920, vh: 1080, label: '1920x1080' },
  { vw: 2560, vh: 1300, label: '2560x1300' },
  { vw: 1366, vh: 768, label: '1366x768' },
  { vw: 1024, vh: 768, label: '1024x768' },
]

const browser = await chromium.launch({ channel: 'msedge', headless: true })
try {
  for (const c of cases) {
    const page = await browser.newPage({ viewport: { width: c.vw, height: c.vh }, deviceScaleFactor: 1 })
    await page.route('**/*', (r) => (r.request().url().startsWith('file:') ? r.continue() : r.abort()))
    for (const hero of ['chen', 'tang']) {
      await page.goto(`${demoUrl}?clean=1&hero=${hero}`)
      await page.evaluate((h) => {
        UI24.S.hero = h
        UI24.S.seen.camera = false
        UI24.R.talk = null
        UI24.setPhase('office')
      }, hero)
      await page.waitForSelector('#living[data-living=ready] canvas')
      await page.waitForTimeout(160)

      // Replace Desktop24.view() temporarily with a pure vivid magenta calibration plane (#ff00ff)
      // so the independent Python pixel detector can measure the EXACT rendered desktop pixels vs the surrounding dark bezel!
      await page.evaluate(() => {
        window.__ORIG_VIEW__ = Desktop24.view
        Desktop24.view = () => '<div style="width:100%;height:100%;background:#ff00ff;"></div>'
        let now = 30000
        let nid = 1
        const cbs = new Map()
        performance.now = () => now
        window.requestAnimationFrame = (fn) => {
          const id = nid++
          cbs.set(id, fn)
          return id
        }
        window.cancelAnimationFrame = (id) => cbs.delete(id)
        window.__STEP_TO__ = (ms) => {
          now = 30000 + ms
          const list = [...cbs.entries()]
          cbs.clear()
          for (const [, fn] of list) fn(now)
        }
      })

      await page.evaluate((h) => Shoulder24.preload(h), hero)
      await page.evaluate(() => Cinema24.cross('desk'))
      await page.waitForTimeout(50)

      const s = hero === 'tang' ? 3120 / 3000 : 1
      const probePoints = [
        { tag: 'office-mid', ms: Math.round(320 * s) },
        { tag: 'ots-wide', ms: Math.round(820 * s) },
        { tag: 'ots-orbit', ms: Math.round(1260 * s) },
        { tag: 'pov-hold', ms: Math.round(1650 * s) },
      ]
      for (const pt of probePoints) {
        await page.evaluate((t) => window.__STEP_TO__(t), pt.ms)
        const fn = `${c.label}_${hero}_${pt.tag}_t${pt.ms}.png`
        await page.screenshot({ path: path.join(auditDir, fn) })
      }
    }
    await page.close()
  }
} finally {
  await browser.close()
}

// Run independent pixel analysis in Python
execFileSync(
  'python',
  [
    '-X',
    'utf8',
    '-c',
    `
import glob, json, os
import numpy as np
from PIL import Image, ImageDraw

audit_dir = r"${auditDir}"
files = sorted(glob.glob(os.path.join(audit_dir, "*.png")))
results = []

for fp in files:
    name = os.path.basename(fp)
    im = Image.open(fp).convert("RGB")
    arr = np.asarray(im, dtype=np.float32)
    h, w, _ = arr.shape
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    # 1. Detect rendered calibration desktop pixels (magenta probe, allowing subtle sheen/brightness)
    mag = (r > 135) & (b > 135) & (g < 105) & ((np.minimum(r, b) - g) > 65)
    ys, xs = np.where(mag)
    if len(xs) < 200:
        results.append({"file": name, "status": "NO_SCREEN_FOUND"})
        continue

    # 2. Check for ANY exposed mint-green placeholder pixels strictly within the 6px bezel rim surrounding the screen!
    #    (Avoids false positives from the green potted plant 40px away on the background desk!)
    pad_m = np.pad(mag, 6, mode="constant")
    dil = np.zeros_like(mag)
    for dy in range(-6, 7, 2):
        for dx in range(-6, 7, 2):
            dil |= pad_m[6 + dy : 6 + dy + h, 6 + dx : 6 + dx + w]
    bezel_rim = dil & (~mag)
    rr, rg, rb = r[bezel_rim], g[bezel_rim], b[bezel_rim]
    mint_exposed = int(np.sum((rg > 180) & ((rg - rr) > 18) & (rb > 155) & (rr < 225)))

    # 3. Independently verify dark bezel enclosure on all 4 unoccluded bezel edges (walk 1..10px outward from magenta)
    #    Note: on office-mid, Chen's head/ear occludes left edge and Tang's hair occludes right edge, so measure clear bezel edges!
    luma = 0.299 * r + 0.587 * g + 0.114 * b
    mx0, mx1 = int(xs.min()), int(xs.max())
    my0, my1 = int(ys.min()), int(ys.max())
    xm = max(4, int((mx1 - mx0) * 0.22))
    ym = max(4, int((my1 - my0) * 0.22))
    shot_name = name.split("_")[2]
    hero_name = name.split("_")[1]

    edge_gaps = []
    # Top & bottom edges (always clean monitor bezel!)
    for x in np.linspace(mx0 + xm, mx1 - xm, 18, dtype=int):
        col = np.where(mag[:, x])[0]
        if len(col) < 8: continue
        d_top = 0
        for d in range(1, 12):
            yy = col[0] - d
            if yy < 0 or luma[yy, x] < 115:
                d_top = d - 1
                break
        else:
            d_top = 12
        d_bot = 0
        for d in range(1, 12):
            yy = col[-1] + d
            if yy >= h or luma[yy, x] < 115:
                d_bot = d - 1
                break
        else:
            d_bot = 12
        edge_gaps.extend([d_top, d_bot])
    # Left & right edges (skip protagonist's face/hair occlusion side on office-mid)
    for y in np.linspace(my0 + ym, my1 - ym, 18, dtype=int):
        row = np.where(mag[y, :])[0]
        if len(row) < 8: continue
        if not (shot_name == "office-mid" and hero_name == "chen"):
            d_left = 0
            for d in range(1, 12):
                xx = row[0] - d
                if xx < 0 or luma[y, xx] < 115:
                    d_left = d - 1
                    break
            else:
                d_left = 12
            edge_gaps.append(d_left)
        if not (shot_name == "office-mid" and hero_name == "tang"):
            d_right = 0
            for d in range(1, 12):
                xx = row[-1] + d
                if xx >= w or luma[y, xx] < 115:
                    d_right = d - 1
                    break
            else:
                d_right = 12
            edge_gaps.append(d_right)

    edge_gaps = np.asarray(edge_gaps, dtype=np.float32)
    p95_gap = float(np.percentile(edge_gaps, 95))
    max_gap = float(np.max(edge_gaps))
    mean_gap = float(np.mean(edge_gaps))
    results.append({
        "file": name,
        "viewport": name.split("_")[0],
        "hero": name.split("_")[1],
        "shot": name.split("_")[2],
        "mintExposedPx": mint_exposed,
        "meanBezelGapPx": round(mean_gap, 2),
        "p95BezelGapPx": round(p95_gap, 2),
        "maxBezelGapPx": round(max_gap, 2),
        "passUnder2Px": bool(p95_gap <= 2.0 and mint_exposed == 0),
    })

out_json = os.path.join(audit_dir, "independent-bezel-error-report.json")
with open(out_json, "w", encoding="utf-8") as f:
    json.dump(results, f, indent=2)
for r in results:
    print(f"{r['file']:38s} | mint={r.get('mintExposedPx', -1):3d} | mean={r.get('meanBezelGapPx', -1):4.2f}px | P95={r.get('p95BezelGapPx', -1):4.2f}px | max={r.get('maxBezelGapPx', -1):4.2f}px | pass={r.get('passUnder2Px')}")
`,
  ],
  { stdio: 'inherit' },
)
