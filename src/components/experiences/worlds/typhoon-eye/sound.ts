import { levelAmbience, noiseBuffer } from '~/lib/ambient-audio'
import { haptic } from '~/lib/app-bridge'
import { megi, smooth, windAt } from './model'

/** Wind, rain, sea and thunder. Every layer follows where the visitor is and how hard it blows. */

const base = '/assets/typhoon-eye/v1/sound/'
export const layerNames = ['high', 'band', 'wall', 'rain', 'sea', 'eye'] as const
export type LayerName = (typeof layerNames)[number]
export type Levels = Record<LayerName, number>
const shots = ['thunder1', 'thunder2', 'thunder3', 'gust', 'burst'] as const
export type ShotName = (typeof shots)[number]

/** Seconds two copies of a layer overlap, so the join cannot be heard. */
const overlap = 3

/** A stable gain curve lets a listener sweep back and forth to locate
 * the strongest ring. Random gusts belong in the flight, not the gauge. */
export function probeSound(radius: number) {
  const flow = windAt(radius) / megi.wind
  const heart = 1 - smooth(3, 13, radius)
  const levels: Levels = {
    high: 0.08, band: 0.5 * flow, wall: 0.9 * flow ** 3, rain: 0.54 * flow ** 2,
    sea: 0.1 + 0.27 * flow, eye: 0.24 * heart,
  }
  return { levels, muffle: 0.7 * heart, flow }
}

type Layer = { gain: GainNode; pan: StereoPannerNode; filter: BiquadFilterNode; next: number; playing: AudioBufferSourceNode[] }

export class StormSound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private layers = new Map<LayerName, Layer>()
  private buffers = new Map<string, AudioBuffer>()
  private wanted = new Set<string>()
  private retries = new Map<string, number>()
  private wind: { gain: GainNode; filter: BiquadFilterNode; source: AudioBufferSourceNode } | null = null
  private quietUntil = 0
  private strikes = new Map<AudioBufferSourceNode, GainNode>()
  private abort = new AbortController()
  private closed = false
  private on = false

  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined' || document.hidden) return
    if (!this.context) {
      const Context = window.AudioContext
      if (!Context) return
      let context: AudioContext
      try { context = this.context = new Context() } catch { return }
      const limit = context.createDynamicsCompressor()
      limit.threshold.value = -9; limit.ratio.value = 12; limit.attack.value = 0.002; limit.release.value = 0.3
      this.master = context.createGain()
      this.master.gain.value = 0
      this.master.connect(limit).connect(context.destination)
      for (const name of layerNames) {
        const gain = context.createGain(), pan = context.createStereoPanner(), filter = context.createBiquadFilter()
        gain.gain.value = 0; filter.type = 'lowpass'; filter.frequency.value = 18000
        filter.connect(gain).connect(pan).connect(this.master)
        this.layers.set(name, { gain, pan, filter, next: 0, playing: [] })
      }
    }
    if (this.context.state !== 'running') void this.context.resume().catch(() => {})
    this.setOn(true)
  }

  setOn(on: boolean) {
    if (this.closed || this.on === on) return
    this.on = on
    if (!on) {
      this.cancelShots()
      this.stopWind(0)
      const end = this.context?.currentTime ?? 0
      for (const layer of this.layers.values()) {
        for (const source of layer.playing) source.stop(end)
        layer.playing = []
        layer.next = end
      }
    }
    if (!this.context || !this.master) return
    const t = this.context.currentTime
    this.master.gain.cancelScheduledValues(t)
    if (on) this.master.gain.setTargetAtTime(.76, t, .18)
    else this.master.gain.setValueAtTime(0, t)
  }

  /** On a slow link the first sweep must be audible. Filter a short loop
   * of noise on-device, then let the weather recordings take over. */
  private startWind(flow: number) {
    const context = this.context
    if (!context || !this.master) return
    const now = context.currentTime
    if (!this.wind) {
      const noise = noiseBuffer(context, 9127, 1)
      const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain()
      source.buffer = noise; source.loop = true
      gain.gain.value = 0
      filter.type = 'lowpass'; filter.frequency.value = 180
      source.connect(filter).connect(gain).connect(this.master)
      source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect() }
      source.start(Math.max(now, this.quietUntil))
      this.wind = { source, filter, gain }
    }
    this.wind.gain.gain.setTargetAtTime(.009 + .002 * flow, now, 0.07)
    this.wind.filter.frequency.setTargetAtTime(345 + 710 * flow ** 2, now, 0.09)
  }

  private stopWind(seconds: number) {
    if (!this.wind || !this.context) return
    const now = this.context.currentTime
    if (seconds) this.wind.gain.gain.setTargetAtTime(0, now, seconds / 4)
    this.quietUntil = now + seconds
    this.wind.source.stop(this.quietUntil)
    this.wind = null
  }

  probe(radius: number, angle: number) {
    const { levels, muffle, flow } = probeSound(radius)
    this.update(levels, muffle, -Math.cos(angle), flow)
  }

  /** A thunderclap must not follow someone to another view or a new point in time. */
  cancelShots() {
    const now = this.context?.currentTime ?? 0
    for (const [source, gain] of this.strikes) {
      gain.gain.setValueAtTime(0, now)
      source.stop(now)
    }
    this.strikes.clear()
  }

  private cache(name: string, buffer: AudioBuffer) {
    if (layerNames.some(layer => layer === name)) {
      levelAmbience(buffer, name === 'high' || name === 'eye' ? .0025 : .0018, name === 'eye' ? 205 : 85)
    }
    this.buffers.set(name, buffer)
  }

  private load(name: string) {
    if (this.wanted.has(name) || !this.context || (this.retries.get(name) ?? 0) > Date.now()) return
    this.wanted.add(name)
    const context = this.context
    void fetch(`${base}${name}.mp3`, { signal: this.abort.signal })
      .then(answer => { if (!answer.ok) throw new Error(String(answer.status)); return answer.arrayBuffer() })
      .then(data => context.decodeAudioData(data))
      .then(buffer => { if (!this.closed) this.cache(name, buffer) })
      // A missing sound is no reason to stop the flight.
      .catch(() => { this.wanted.delete(name); this.retries.set(name, Date.now() + 8000) })
  }

  /** Fetch the one-off sounds before they are needed. */
  prepare(needShots = true) { if (this.on) for (const name of needShots ? [...layerNames, ...shots] : layerNames) this.load(name) }

  /**
   * Called every frame. levels are 0..1. muffle 0..1 puts the storm behind a wall of cloud;
   * side -1..1 is where its roar comes from.
   */
  update(levels: Levels, muffle: number, side: number, windRatio?: number) {
    const context = this.context
    if (!context || !this.on || context.state !== 'running') return
    const missingWind = !this.buffers.has('wall') || !this.buffers.has('band')
    if (windRatio !== undefined && missingWind) this.startWind(windRatio)
    else this.stopWind(missingWind ? 0.09 : 0.8)
    const now = context.currentTime
    for (const [name, layer] of this.layers) {
      const level = levels[name]
      if (level > 0.01) this.load(name)
      layer.gain.gain.setTargetAtTime(level, now, 0.18)
      const far = name === 'wall' || name === 'band' || name === 'rain'
      layer.filter.frequency.setTargetAtTime(far ? 18000 * (260 / 18000) ** muffle : 18000, now, 0.25)
      layer.pan.pan.setTargetAtTime(far ? side * muffle * 0.75 : 0, now, 0.2)
      const buffer = this.buffers.get(name)
      if (!buffer || level <= 0.01 || now < layer.next - 0.6) continue
      const begin = Math.max(now + 0.05, layer.next), source = context.createBufferSource(), fade = context.createGain()
      const first = layer.next < now || layer.playing.length === 0
      source.buffer = buffer
      fade.gain.setValueAtTime(0, begin)
      fade.gain.setValueCurveAtTime(ramp(true), begin, first ? 0.8 : overlap)
      fade.gain.setValueCurveAtTime(ramp(false), begin + buffer.duration - overlap, overlap)
      source.connect(fade).connect(layer.filter)
      source.start(begin)
      layer.playing.push(source)
      source.onended = () => { source.disconnect(); fade.disconnect(); layer.playing = layer.playing.filter(other => other !== source) }
      layer.next = begin + buffer.duration - overlap
    }
  }

  /** wait: seconds before it is heard. side: -1 left, 1 right. dull: 0 sharp and near, 1 far away. */
  shot(name: ShotName, volume: number, wait = 0, side = 0, dull = 0) {
    if (!wait) haptic(name === 'burst' ? 'thud' : 'rumble', volume)
    const context = this.context, buffer = this.buffers.get(name)
    if (!context || !this.master || !this.on || !buffer || context.state !== 'running') return
    const source = context.createBufferSource(), gain = context.createGain(), pan = context.createStereoPanner(), filter = context.createBiquadFilter()
    source.buffer = buffer
    source.playbackRate.value = 0.9 + Math.random() * 0.2
    gain.gain.value = volume * (name === 'gust' ? .18 : .43); pan.pan.value = Math.max(-1, Math.min(1, side)); filter.type = 'lowpass'; filter.frequency.value = 16000 * (350 / 16000) ** dull
    source.connect(filter).connect(gain).connect(pan).connect(this.master)
    this.strikes.set(source, gain)
    source.start(context.currentTime + wait)
    source.onended = () => { this.strikes.delete(source); source.disconnect(); filter.disconnect(); gain.disconnect(); pan.disconnect() }
  }

  /** For checks: what is loaded and playing. */
  get report() {
    return { state: this.context?.state ?? 'none', on: this.on, preview: Boolean(this.wind), strikes: this.strikes.size, loaded: [...this.buffers.keys()], levels: Object.fromEntries([...this.layers].map(([name, layer]) => [name, +layer.gain.gain.value.toFixed(3)])), playing: [...this.layers].filter(([, layer]) => layer.playing.length).map(([name]) => name) }
  }

  dispose() {
    this.closed = true
    this.on = false
    this.abort.abort()
    this.stopWind(0)
    this.cancelShots()
    if (this.context) void this.context.close().catch(() => {})
    this.context = null; this.master = null
    this.layers.clear(); this.buffers.clear()
  }
}

/** Equal-power fade, so the loudness holds steady through the overlap. */
function ramp(rising: boolean) {
  return Float32Array.from({ length: 33 }, (_, i) => Math.sin(((rising ? i : 32 - i) / 32) * Math.PI * 0.5))
}
