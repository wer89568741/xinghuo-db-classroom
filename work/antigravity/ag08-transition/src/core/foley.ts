import type { HeroId, TransitionRoute } from './types.ts'

/**
 * Deterministic procedural foley synthesizer for AG08 cinematic transitions.
 * Produces mono Float32Array PCM used both in real-time Web Audio and offline FFmpeg video muxing.
 *
 * Design principles:
 * - Restrained, realistic, tactile office foley (no loud sci-fi lasers or unauthorized music).
 * - Distinct subtle timbre for Chen Yihang (slightly crisper/deeper mechanical-feel mouse & hoodie cloth)
 *   vs Tang Yue (slightly brighter wireless mouse microswitch & soft knit/trench fabric).
 * - Includes: subtle chair shift, cloth rustle when passing shoulder, spatial air motion,
 *   tactile mouse press + release, office room-tone fade down/up, and warm damped arrival tone.
 */

export interface RouteAudioCues {
  durationSec: number
  chairShiftAt?: number
  clothPassAt?: number
  airSweepAt?: number
  airSweepDur?: number
  mousePressAt?: number
  mouseReleaseAt?: number
  comicSnapAt?: number
  landAt: number
}

export const AUDIO_CUES: Record<HeroId, Record<TransitionRoute, RouteAudioCues>> = {
  chen: {
    first: {
      durationSec: 3.0,
      chairShiftAt: 0.16,
      clothPassAt: 0.62,
      airSweepAt: 0.56,
      airSweepDur: 0.78,
      mousePressAt: 1.72,
      mouseReleaseAt: 1.81,
      landAt: 2.95,
    },
    daily: {
      durationSec: 0.68,
      clothPassAt: 0.10,
      airSweepAt: 0.06,
      airSweepDur: 0.56,
      mousePressAt: 0.24,
      mouseReleaseAt: 0.30,
      landAt: 0.66,
    },
    drama: {
      durationSec: 1.65,
      comicSnapAt: 0.14,
      mousePressAt: 0.56,
      mouseReleaseAt: 0.65,
      clothPassAt: 0.88,
      airSweepAt: 0.84,
      airSweepDur: 0.75,
      landAt: 1.62,
    },
    exit: {
      durationSec: 0.96,
      airSweepAt: 0.04,
      airSweepDur: 0.86,
      clothPassAt: 0.36,
      chairShiftAt: 0.68,
      landAt: 0.94,
    },
  },
  tang: {
    first: {
      durationSec: 3.15,
      chairShiftAt: 0.18,
      clothPassAt: 0.66,
      airSweepAt: 0.60,
      airSweepDur: 0.84,
      mousePressAt: 1.82,
      mouseReleaseAt: 1.90,
      landAt: 3.10,
    },
    daily: {
      durationSec: 0.72,
      clothPassAt: 0.11,
      airSweepAt: 0.07,
      airSweepDur: 0.58,
      mousePressAt: 0.26,
      mouseReleaseAt: 0.32,
      landAt: 0.70,
    },
    drama: {
      durationSec: 1.70,
      comicSnapAt: 0.15,
      mousePressAt: 0.58,
      mouseReleaseAt: 0.67,
      clothPassAt: 0.92,
      airSweepAt: 0.88,
      airSweepDur: 0.76,
      landAt: 1.67,
    },
    exit: {
      durationSec: 1.0,
      airSweepAt: 0.04,
      airSweepDur: 0.90,
      clothPassAt: 0.38,
      chairShiftAt: 0.72,
      landAt: 0.98,
    },
  },
}

export function synthesizeFoley(
  hero: HeroId,
  route: TransitionRoute,
  sampleRate: number,
): Float32Array {
  const cue = AUDIO_CUES[hero][route]
  const totalSec = cue.durationSec + 0.28
  const out = new Float32Array(Math.round(totalSec * sampleRate))
  const tau = Math.PI * 2
  const isTang = hero === 'tang'
  let seed = (isTang ? 0x7a41b3 : 0x591607) + Math.round(cue.durationSec * 1000)

  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }

  function layer(startSec: number, durSec: number, fn: (t: number, p: number) => number) {
    const offset = Math.round(startSec * sampleRate)
    const length = Math.round(durSec * sampleRate)
    for (let i = 0; i < length; i++) {
      const idx = offset + i
      if (idx >= 0 && idx < out.length) {
        const t = i / sampleRate
        out[idx] += fn(t, i / Math.max(1, length))
      }
    }
  }

  // 1. Subtle office ambient room-tone (ducks down when entering desktop, rises when returning)
  {
    let lp1 = 0
    let lp2 = 0
    const isExit = route === 'exit'
    layer(0, cue.durationSec, (_t, p) => {
      const n = noise()
      lp1 += 0.018 * (n - lp1)
      lp2 += 0.006 * (lp1 - lp2)
      const env = isExit ? Math.pow(p, 1.3) : Math.pow(1 - p, 1.5)
      const edgeFade = Math.min(1, p * 12) * Math.min(1, (1 - p) * 12)
      return lp2 * 0.14 * env * edgeFade
    })
  }

  // 2. Band-passed air movement (smooth camera dolly motion)
  function airBrush(start: number, dur: number, fFrom: number, fTo: number, gain: number) {
    let hi = 0
    let lo = 0
    let smooth = 0
    layer(start, dur, (_t, p) => {
      const freq = fFrom + (fTo - fFrom) * p
      const a = 1 - Math.exp((-tau * freq) / sampleRate)
      const n = noise()
      hi += a * (n - hi)
      lo += a * 0.24 * (n - lo)
      smooth += a * (hi - lo - smooth)
      return gain * smooth * Math.sin(Math.PI * p) ** 1.8
    })
  }

  // 3. Soft fabric / clothing rustle when passing close to shoulder
  function clothRustle(start: number, dur: number, gain: number) {
    let bp = 0
    let lp = 0
    const centerHz = isTang ? 1480 : 1120
    layer(start, dur, (_t, p) => {
      const n = noise()
      const a = 1 - Math.exp((-tau * (centerHz * (0.85 + 0.3 * Math.sin(Math.PI * p)))) / sampleRate)
      bp += a * (n - bp)
      lp += a * 0.45 * (bp - lp)
      const flutter = 0.72 + 0.28 * Math.sin(p * Math.PI * 5.2)
      const env = Math.sin(Math.PI * p) ** 2
      return (bp - lp) * gain * env * flutter
    })
  }

  // 4. Subtle ergonomic chair cushion / swivel shift
  function chairShift(start: number, gain: number) {
    let lp = 0
    layer(start, 0.24, (t, p) => {
      const n = noise()
      lp += 0.04 * (n - lp)
      const lowThump = Math.sin(tau * (92 - 22 * p) * t) * Math.exp(-t * 18) * 0.55
      const creak = Math.sin(tau * (210 + 35 * p) * t) * Math.exp(-t * 24) * 0.18
      return gain * (lp * 0.45 + lowThump + creak) * Math.sin(Math.PI * p)
    })
  }

  // 5. Tactile mouse button click (press + spring release)
  function mouseClick(start: number, pitchScale: number, gain: number) {
    const basePitch = (isTang ? 1.09 : 0.96) * pitchScale
    layer(start, 0.048, (t) => {
      const ph = tau * t * basePitch
      const snap = (noise() * 0.18 + 0.15 * Math.sin(ph * 3520)) * Math.exp(-t * 980)
      const shell = (0.16 * Math.sin(ph * 1740) + 0.11 * Math.sin(ph * 890)) * Math.exp(-t * 350)
      const body = 0.095 * Math.sin(ph * 360) * Math.exp(-t * 150)
      return gain * Math.min(1, t * 13000) * (snap + shell + body)
    })
  }

  // Schedule foley events
  if (cue.chairShiftAt !== undefined) {
    chairShift(cue.chairShiftAt, 0.14)
  }
  if (cue.clothPassAt !== undefined) {
    clothRustle(cue.clothPassAt, route === 'daily' ? 0.20 : 0.44, route === 'daily' ? 0.16 : 0.22)
  }
  if (cue.airSweepAt !== undefined && cue.airSweepDur !== undefined) {
    if (route === 'exit') {
      airBrush(cue.airSweepAt, cue.airSweepDur, 1280, 290, 0.24)
    } else {
      airBrush(cue.airSweepAt, cue.airSweepDur * 0.55, 360, 1320, 0.17)
      airBrush(cue.airSweepAt + cue.airSweepDur * 0.45, cue.airSweepDur * 0.7, 1100, 260, 0.25)
    }
  }
  if (cue.comicSnapAt !== undefined) {
    // Crisp anime page-cut whoosh
    airBrush(cue.comicSnapAt, 0.18, 900, 3200, 0.18)
  }
  if (cue.mousePressAt !== undefined) {
    mouseClick(cue.mousePressAt, route === 'drama' ? 0.88 : 1.0, route === 'drama' ? 1.0 : 0.88)
  }
  if (cue.mouseReleaseAt !== undefined) {
    mouseClick(cue.mouseReleaseAt, route === 'drama' ? 1.15 : 1.32, 0.50)
  }

  // 6. Final push into monitor gentle breeze (first route)
  if (route === 'first') {
    airBrush(cue.durationSec - 0.95, 0.92, 960, 240, 0.26)
  }

  // 7. Gentle damped fifth settling cue (warm & understated)
  const settleHz = isTang
    ? route === 'exit' ? 392.0 : 783.99
    : route === 'exit' ? 329.63 : 659.26
  layer(cue.landAt, 0.22, (t) => {
    const ph = tau * t * settleHz
    const env = Math.min(1, t / 0.008) * Math.exp(-t * 24) * Math.min(1, (0.22 - t) * 55)
    return env * (0.068 * Math.sin(ph) + 0.028 * Math.sin(ph * 1.498) * Math.exp(-t * 16))
  })

  // Soft limiter to guarantee zero clipping
  for (let i = 0; i < out.length; i++) {
    const v = out[i]
    if (v > 0.92) out[i] = 0.92 + 0.08 * Math.tanh((v - 0.92) * 4)
    else if (v < -0.92) out[i] = -0.92 + 0.08 * Math.tanh((v + 0.92) * 4)
  }

  return out
}
