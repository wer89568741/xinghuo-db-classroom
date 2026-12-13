// Deterministic mono PCM. Web Audio and the offline film use the same cues.
const cues = {
  first: { press: 0.46, cut: 0.60, land: 1.30 },
  daily: { press: 0.13, cut: 0.13, land: 0.60 },
  comic: { press: 0.38, cut: 0.53, land: 0.90 },
  back:  { press: 0, cut: 0.18, land: 0.46 },
}

export function foley(mode: 'first' | 'daily' | 'comic' | 'back', sampleRate: number) {
  const { press, cut, land } = cues[mode]
  const out = new Float32Array(Math.round((land + 0.21) * sampleRate))
  const tau = Math.PI * 2
  let seed = 0x591607 + Math.round(100 * land)
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2147483648 - 1
  }
  function layer(start: number, duration: number, sound: (t: number) => number) {
    const offset = Math.round(start * sampleRate)
    const length = Math.min(out.length - offset, Math.round(duration * sampleRate))
    for (let i = 0; i < length; i++) {
      const at = offset + i
      out[at] = out[at]! + sound(i / sampleRate)
    }
  }

  // A narrow band of moving air, with a smooth envelope at both ends.
  function brush(start: number, duration: number, from: number, to: number, level: number) {
    let high = 0
    let low = 0
    let soft = 0
    layer(start, duration, t => {
      const p = t / duration
      const a = 1 - Math.exp(-tau * (from + (to - from) * p) / sampleRate)
      const n = noise()
      high += a * (n - high)
      low += a * 0.22 * (n - low)
      soft += a * (high - low - soft)
      return level * soft * Math.sin(Math.PI * p) ** 2
    })
  }

  // Switch contact, hollow shell and a lighter spring return.
  function tick(start: number, pitch: number, gain: number) {
    layer(start, 0.053, t => {
      const phase = tau * t * pitch
      const contact = (noise() * 0.19 + 0.14 * Math.sin(phase * 3340)) * Math.exp(-t * 950)
      const shell = (0.16 * Math.sin(phase * 1690) + 0.12 * Math.sin(phase * 865)) * Math.exp(-t * 340)
      const base = 0.105 * Math.sin(phase * 348) * Math.exp(-t * 143)
      return gain * Math.min(1, t * 12500) * (contact + shell + base)
    })
  }
  if (mode === 'back') {
    brush(0, 0.44, 1330, 275, 0.28)
  } else {
    const key = mode === 'comic'
    tick(press, key ? 0.74 : 1, 1)
    tick(press + (key ? 0.098 : 0.071), key ? 1.01 : 1.34, 0.57)
    brush(cut - 0.13, 0.29, 400, 1660, 0.19)
    brush(cut, land - cut, 1050, 290, 0.32)
    if (key) brush(cut - 0.055, 0.12, 1280, 3900, 0.13)
  }

  // A felt-like, damped fifth. The return cue settles an octave lower.
  layer(land, 0.21, t => {
    const phase = tau * t * (mode === 'back' ? 329.63 : 659.26)
    const envelope = Math.min(1, t / 0.006) * Math.exp(-t * 25) * Math.min(1, (0.21 - t) * 60)
    return envelope * (0.084 * Math.sin(phase) + 0.036 * Math.sin(phase * 1.498) * Math.exp(-t * 15))
  })
  return out
}
