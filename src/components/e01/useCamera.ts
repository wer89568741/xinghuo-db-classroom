import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { backMs, lengthMs, type Mode, type Phase } from '../../../work/antigravity/living-office/chen-cut/src/sequence'
import { foley } from '../../../work/antigravity/living-office/chen-cut/src/foley'
import { tangFoley } from '../../../work/antigravity/ag04/src/tangFoley'
import { lengthMs as tangLength, backMs as tangBack } from '../../../work/antigravity/ag04/src/tangSequence'
import type { Hero } from '../../lesson/course.ts'

export function useCamera(
  hero: Readonly<Ref<Hero | null>>,
  frozen: Readonly<Ref<boolean>>,
  reduced: Readonly<Ref<boolean>>,
  muted: Readonly<Ref<boolean>>,
  land: (stage: 'office' | 'desktop') => void,
) {
  const phase = ref<Phase>('office')
  const mode = ref<Mode>('first')
  const elapsed = ref(0)
  const moving = computed(() => phase.value === 'entering' || phase.value === 'returning')
  let length = 0
  let since = 0
  let raf = 0
  let deadline = 0
  let audio: AudioContext | undefined
  let source: AudioBufferSourceNode | undefined
  let sound: AudioBuffer | undefined

  function silence() {
    try { source?.stop() } catch { /* Already stopped. */ }
    source?.disconnect()
    source = undefined
  }

  function playFrom(at: number) {
    silence()
    if (!audio || !sound || muted.value || frozen.value) return
    try {
      source = audio.createBufferSource()
      source.buffer = sound
      source.connect(audio.destination)
      void audio.resume().catch(() => silence())
      source.start(0, at / 1000)
    } catch { silence() }
  }

  function clearClock() {
    cancelAnimationFrame(raf)
    clearTimeout(deadline)
  }

  // Only committed stages are persisted. Interrupted shots never advance a different class.
  function align(stage: string) {
    clearClock()
    silence()
    elapsed.value = 0
    phase.value = stage === 'desktop' ? 'desktop' : 'office'
  }

  function finish(skip = false) {
    if (frozen.value || !moving.value) return
    if (skip) silence()
    clearClock()
    phase.value = phase.value === 'entering' ? 'desktop' : 'office'
    elapsed.value = 0
    land(phase.value)
  }

  function draw() {
    if (!moving.value || frozen.value) return
    elapsed.value = Math.min(length, performance.now() - since)
    if (elapsed.value >= length) finish()
    else raf = requestAnimationFrame(draw)
  }

  function run() {
    if (reduced.value) return finish(true)
    playFrom(elapsed.value)
    since = performance.now() - elapsed.value
    raf = requestAnimationFrame(draw)
    deadline = window.setTimeout(() => finish(), length - elapsed.value)
  }

  function start(which: Mode | 'back') {
    if (!hero.value || moving.value || frozen.value) return
    if (which !== 'back') mode.value = which
    elapsed.value = 0
    phase.value = which === 'back' ? 'returning' : 'entering'
    const a = hero.value === 'chen'
    length = which === 'back' ? (a ? backMs : tangBack) : (a ? lengthMs : tangLength)[which]
    silence()
    sound = undefined
    if (!muted.value && !reduced.value && window.AudioContext) {
      try {
        audio ??= new AudioContext()
        const pcm = (a ? foley : tangFoley)(which, audio.sampleRate)
        sound = audio.createBuffer(1, pcm.length, audio.sampleRate)
        sound.getChannelData(0).set(pcm)
      } catch { sound = undefined }
    }
    run()
  }

  watch(frozen, stop => {
    if (stop) {
      clearClock()
      silence()
    } else if (moving.value) run()
  }, { flush: 'sync' })
  watch(reduced, value => { if (value) finish(true) })
  watch(muted, value => { if (value) silence() })
  onBeforeUnmount(() => {
    clearClock()
    silence()
    void audio?.close().catch(() => {})
  })
  return { phase, mode, elapsed, moving, align, start, finish }
}
