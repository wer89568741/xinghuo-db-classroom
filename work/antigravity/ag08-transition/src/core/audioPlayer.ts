import { synthesizeFoley } from './foley'
import type { HeroId, TransitionRoute } from './types'

/**
 * Web Audio playback engine for AG08 transitions.
 * - Caches synthesized AudioBuffers per (hero, route)
 * - Supports playbackRate (0.25x / 0.5x / 1x / 2x), pause/resume at exact offset, and instant mute.
 */
export class TransitionAudioPlayer {
  private ctx: AudioContext | null = null
  private source: AudioBufferSourceNode | null = null
  private cache = new Map<string, AudioBuffer>()

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined' || !window.AudioContext) return null
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext()
      } catch {
        return null
      }
    }
    return this.ctx
  }

  private getBuffer(hero: HeroId, route: TransitionRoute): AudioBuffer | null {
    const ctx = this.ensureContext()
    if (!ctx) return null
    const key = `${hero}:${route}`
    const hit = this.cache.get(key)
    if (hit) return hit
    try {
      const pcm = synthesizeFoley(hero, route, ctx.sampleRate)
      const buf = ctx.createBuffer(1, pcm.length, ctx.sampleRate)
      buf.getChannelData(0).set(pcm)
      this.cache.set(key, buf)
      return buf
    } catch {
      return null
    }
  }

  public stop(): void {
    if (!this.source) return
    try {
      this.source.stop()
    } catch {
      /* already stopped */
    }
    try {
      this.source.disconnect()
    } catch {
      /* ignore */
    }
    this.source = null
  }

  public play(
    hero: HeroId,
    route: TransitionRoute,
    offsetMs = 0,
    rate = 1,
    muted = false,
  ): void {
    this.stop()
    if (muted) return
    const ctx = this.ensureContext()
    const buf = this.getBuffer(hero, route)
    if (!ctx || !buf) return
    const offsetSec = Math.max(0, offsetMs / 1000)
    if (offsetSec >= buf.duration) return
    try {
      const src = ctx.createBufferSource()
      src.buffer = buf
      src.playbackRate.value = Math.max(0.25, Math.min(2, rate))
      src.connect(ctx.destination)
      void ctx.resume().catch(() => this.stop())
      src.start(0, offsetSec)
      this.source = src
    } catch {
      this.stop()
    }
  }

  public dispose(): void {
    this.stop()
    if (this.ctx) {
      void this.ctx.close().catch(() => {})
      this.ctx = null
    }
    this.cache.clear()
  }
}
