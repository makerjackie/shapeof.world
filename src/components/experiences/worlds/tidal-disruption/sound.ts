import { noiseBuffer } from '~/lib/ambient-audio'
import { BEFORE, bright, PEAK, tearRadius } from './orbit'
import type { News } from './theatre'

/**
 * A sonification, not a microphone in space. The tidal gradient controls the
 * band of a turbulent noise field. Its upper edge opens with stellar mass loss,
 * and the disc's sound fades with the light curve. There are no sampled sounds.
 */
export function tideLevels(n: Pick<News, 'phase' | 'mass' | 'curve' | 'away' | 'over'>, suns: number) {
  const tide = Math.min(1, (tearRadius(suns) / Math.max(n.away, 1)) ** 3)
  const spray = n.phase === 'hold' ? Math.min(1, n.over * 1.75) : n.phase === 'tear' ? 1 - n.mass * .48 : 0
  const disc = n.phase === 'ring' ? .28 : n.phase === 'glow' ? .16 + .84 * Math.sqrt(bright(Math.max(-BEFORE, n.curve)) / PEAK) : 0
  return {
    depth: n.phase === 'glow' ? .17 + .63 * disc : .18 + .66 * tide,
    spray, disc, speed: .74 + .54 * tide + .18 * disc,
  }
}

export class TideSound {
  private context?: AudioContext
  private volume?: GainNode
  private field?: AudioBufferSourceNode
  private layers: { filter: BiquadFilterNode; level: GainNode }[] = []
  private last = -1
  private heard = false
  private quiet = false

  /** The page calls this only from trusted gestures. A blocked output never stops the picture. */
  wake() {
    this.heard = true
    if (this.quiet || document.hidden || typeof AudioContext === 'undefined') return
    try {
      if (!this.context) this.create()
      if (this.context?.state === 'suspended') void this.context.resume().catch(() => {})
    } catch { this.close() }
  }

  private create() {
    const c = this.context = new AudioContext()
    const field = this.field = c.createBufferSource()
    field.buffer = noiseBuffer(c, 4919)
    field.loop = true
    const volume = this.volume = c.createGain()
    volume.gain.value = 0
    volume.connect(c.destination)
    this.layers = [1.8, 1.2, 2.4].map(q => {
      const filter = c.createBiquadFilter(), level = c.createGain()
      filter.type = 'bandpass'; filter.Q.value = q
      level.gain.value = 0
      field.connect(filter).connect(level).connect(volume)
      return { filter, level }
    })
    field.start()
  }

  mute(value: boolean) {
    this.quiet = value
    this.last = -1
    if (value) {
      this.silence()
      void this.context?.suspend().catch(() => {})
    } else if (this.heard) this.wake()
  }

  private silence() {
    if (!this.context || !this.volume) return
    const t = this.context.currentTime
    this.volume.gain.cancelScheduledValues(t)
    this.volume.gain.setValueAtTime(0, t)
    this.last = -1
  }

  update(n: Parameters<typeof tideLevels>[0], suns: number, paused: boolean) {
    const c = this.context
    if (!c || !this.field || !this.volume || c.state !== 'running' || this.quiet) return
    if (paused || document.hidden) { if (this.last >= 0) this.silence(); return }
    const t = c.currentTime
    if (t - this.last < .05) return
    this.last = t
    const { depth, spray, disc, speed } = tideLevels(n, suns)
    this.volume.gain.setTargetAtTime(spray || disc ? .26 + .09 * depth : 0, t, .09)
    this.field.playbackRate.setTargetAtTime(speed, t, .2)
    const hz = [186 + 144 * depth, 280 + 1200 * spray, 720 + 1800 * disc]
    const levels = [.77 * depth, .36 * spray, .32 * disc]
    this.layers.forEach(({ filter, level }, i) => {
      filter.frequency.setTargetAtTime(hz[i], t, .14)
      level.gain.setTargetAtTime(levels[i], t, .13)
    })
  }

  close() {
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {})
    this.field = undefined; this.volume = undefined; this.context = undefined
    this.layers = []
  }
}
