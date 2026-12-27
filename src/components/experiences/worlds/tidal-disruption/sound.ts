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
    const seconds = 4
    const buffer = c.createBuffer(2, c.sampleRate * seconds, c.sampleRate)
    // Independent sides, with a softer shared low-frequency component.
    const left = buffer.getChannelData(0), right = buffer.getChannelData(1)
    let low = 0
    for (let i = 0; i < left.length; i++) {
      low = .982 * low + (Math.random() * 2 - 1) * .052
      left[i] = low + (Math.random() - .5) * .6
      right[i] = low + (Math.random() - .5) * .6
    }
    field.buffer = buffer; field.loop = true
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
    if (value) this.volume?.gain.setTargetAtTime(0, this.context!.currentTime, .025)
    else if (this.heard) this.wake()
  }

  update(n: Parameters<typeof tideLevels>[0], suns: number, paused: boolean) {
    const c = this.context
    if (!c || !this.field || !this.volume || c.state !== 'running' || this.quiet) return
    const t = c.currentTime
    if (t - this.last < .05) return
    this.last = t
    this.volume.gain.setTargetAtTime(paused || document.hidden ? 0 : .60, t, .09)
    if (paused) return
    const { depth, spray, disc, speed } = tideLevels(n, suns)
    const gust = Math.sin(t * 1.32) * .055 + Math.cos(t * 2.37) * .027
    this.field.playbackRate.setTargetAtTime(speed + .4 * gust, t, .2)
    const hz = [70 + 95 * depth, 280 + 1200 * spray, 720 + 1800 * disc]
    const levels = [.77 * depth, .36 * spray, .32 * disc]
    this.layers.forEach(({ filter, level }, i) => {
      filter.frequency.setTargetAtTime(hz[i] * (1 + gust), t, .14)
      level.gain.setTargetAtTime(levels[i] * (1 + 1.4 * gust), t, .13)
    })
  }

  close() {
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {})
    this.field = undefined; this.volume = undefined; this.context = undefined
    this.layers = []
  }
}
