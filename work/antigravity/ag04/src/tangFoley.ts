import type { TangCutMode } from './tangSequence'

/**
 * 唐悦 B 桌转场程序音效（纯函数，确定性单声道 PCM）。
 * 约定：
 * - TangCut.vue 只负责画面渲染，不自行发声。
 * - 宿主在进入/返回转场开始时，可调用 tangFoley(mode, audioCtx.sampleRate) 生成 Float32Array，
 *   写入 AudioBuffer 并在未静音且非减少动态时播放；慢放时同步调整 playbackRate（如 0.4）。
 * - 切点与 tangSequence.ts 中的 clickAt / povAt / lengthMs / backMs 对齐：
 *   first: press 0.46s, cut 0.60s, land 1.30s
 *   daily: press 0.13s, cut 0.13s, land 0.60s
 *   comic: press 0.38s, cut 0.53s, land 0.90s
 *   back:  cut 0.18s, land 0.46s
 */
const CUES = {
  first: { press: 0.46, cut: 0.60, land: 1.30 },
  daily: { press: 0.13, cut: 0.13, land: 0.60 },
  comic: { press: 0.38, cut: 0.53, land: 0.90 },
  back: { press: 0, cut: 0.18, land: 0.46 },
} as const

export function tangFoley(mode: TangCutMode | 'back', sampleRate: number): Float32Array {
  const { press, cut, land } = CUES[mode]
  const out = new Float32Array(Math.round((land + 0.22) * sampleRate))
  const tau = Math.PI * 2
  let seed = 0x7a41b3 + Math.round(100 * land)

  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }

  function layer(start: number, duration: number, sound: (t: number) => number) {
    const offset = Math.round(start * sampleRate)
    const length = Math.min(out.length - offset, Math.round(duration * sampleRate))
    for (let i = 0; i < length; i++) {
      const at = offset + i
      if (at >= 0 && at < out.length) {
        out[at] = out[at]! + sound(i / sampleRate)
      }
    }
  }

  // 柔和气流推进声，两端平滑包络
  function brush(start: number, duration: number, from: number, to: number, level: number) {
    let high = 0
    let low = 0
    let soft = 0
    layer(start, duration, (t) => {
      const p = t / duration
      const a = 1 - Math.exp((-tau * (from + (to - from) * p)) / sampleRate)
      const n = noise()
      high += a * (n - high)
      low += a * 0.22 * (n - low)
      soft += a * (high - low - soft)
      return level * soft * Math.sin(Math.PI * p) ** 2
    })
  }

  // 唐悦的无线鼠标轻脆微动（略高于陈一航的清脆高频与紧凑回弹）
  function click(start: number, pitch: number, gain: number) {
    layer(start, 0.048, (t) => {
      const phase = tau * t * pitch
      const contact = (noise() * 0.17 + 0.16 * Math.sin(phase * 3680)) * Math.exp(-t * 1020)
      const shell = (0.15 * Math.sin(phase * 1840) + 0.11 * Math.sin(phase * 940)) * Math.exp(-t * 360)
      const base = 0.09 * Math.sin(phase * 380) * Math.exp(-t * 160)
      return gain * Math.min(1, t * 13500) * (contact + shell + base)
    })
  }

  if (mode === 'back') {
    brush(0, 0.44, 1420, 310, 0.26)
  } else {
    const comic = mode === 'comic'
    click(press, comic ? 0.82 : 1.06, 0.96)
    click(press + (comic ? 0.092 : 0.066), comic ? 1.12 : 1.42, 0.54)
    brush(cut - 0.12, 0.28, 440, 1780, 0.18)
    brush(cut, land - cut, 1140, 320, 0.30)
    if (comic) {
      brush(cut - 0.055, 0.12, 1400, 4100, 0.13)
    }
  }

  // 落位提示音：温暖明快的纯五度阻尼轻响（返回时低八度）
  layer(land, 0.21, (t) => {
    const baseFreq = mode === 'back' ? 392.0 : 783.99 // G4 / G5
    const phase = tau * t * baseFreq
    const env = Math.min(1, t / 0.006) * Math.exp(-t * 26) * Math.min(1, (0.21 - t) * 60)
    return env * (0.072 * Math.sin(phase) + 0.03 * Math.sin(phase * 1.498) * Math.exp(-t * 16))
  })

  return out
}
