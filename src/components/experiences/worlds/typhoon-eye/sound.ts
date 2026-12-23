/** Wind, rain, sea and thunder. Every layer follows where the visitor is and how hard it blows. */

const base = '/assets/typhoon-eye/v1/sound/'
export const layerNames = ['high', 'band', 'wall', 'rain', 'sea', 'eye'] as const
export type LayerName = (typeof layerNames)[number]
export type Levels = Record<LayerName, number>
const shots = ['thunder1', 'thunder2', 'thunder3', 'gust', 'burst'] as const
export type ShotName = (typeof shots)[number]

/** Seconds two copies of a layer overlap, so the join cannot be heard. */
const overlap = 3

type Layer = { gain: GainNode; pan: StereoPannerNode; filter: BiquadFilterNode; next: number; asked: boolean; playing: AudioBufferSourceNode[] }

export class StormSound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private layers = new Map<LayerName, Layer>()
  private buffers = new Map<string, AudioBuffer>()
  private wanted = new Set<string>()
  private closed = false
  private on = false

  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined') return
    if (!this.context) {
      const Context = window.AudioContext
      if (!Context) return
      const context = this.context = new Context()
      const limit = context.createDynamicsCompressor()
      limit.threshold.value = -9; limit.ratio.value = 12; limit.attack.value = 0.002; limit.release.value = 0.3
      this.master = context.createGain()
      this.master.gain.value = 0
      this.master.connect(limit).connect(context.destination)
      for (const name of layerNames) {
        const gain = context.createGain(), pan = context.createStereoPanner(), filter = context.createBiquadFilter()
        gain.gain.value = 0; filter.type = 'lowpass'; filter.frequency.value = 18000
        filter.connect(gain).connect(pan).connect(this.master)
        this.layers.set(name, { gain, pan, filter, next: 0, asked: false, playing: [] })
      }
    }
    void this.context.resume().catch(() => {})
    this.setOn(true)
  }

  setOn(on: boolean) {
    this.on = on
    if (this.context && this.master) this.master.gain.setTargetAtTime(on ? 0.76 : 0, this.context.currentTime, on ? 0.7 : 0.12)
  }

  private load(name: string) {
    if (this.wanted.has(name) || !this.context) return
    this.wanted.add(name)
    const context = this.context
    void fetch(`${base}${name}.mp3`)
      .then(answer => { if (!answer.ok) throw new Error(String(answer.status)); return answer.arrayBuffer() })
      .then(data => context.decodeAudioData(data))
      .then(buffer => { if (!this.closed) this.buffers.set(name, buffer) })
      // A missing sound is no reason to stop the flight.
      .catch(() => {})
  }

  /** Fetch the one-off sounds before they are needed. */
  prepare() { for (const name of shots) this.load(name) }

  /**
   * Called every frame. levels are 0..1. muffle 0..1 puts the storm behind a wall of cloud;
   * side -1..1 is where its roar comes from.
   */
  update(levels: Levels, muffle: number, side: number) {
    const context = this.context
    if (!context || !this.on || context.state !== 'running') return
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
      const first = layer.next < now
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
    const context = this.context, buffer = this.buffers.get(name)
    if (!context || !this.master || !this.on || !buffer || context.state !== 'running') return
    const source = context.createBufferSource(), gain = context.createGain(), pan = context.createStereoPanner(), filter = context.createBiquadFilter()
    source.buffer = buffer
    source.playbackRate.value = 0.9 + Math.random() * 0.2
    gain.gain.value = volume; pan.pan.value = Math.max(-1, Math.min(1, side)); filter.type = 'lowpass'; filter.frequency.value = 16000 * (350 / 16000) ** dull
    source.connect(filter).connect(gain).connect(pan).connect(this.master)
    source.start(context.currentTime + wait)
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); pan.disconnect() }
  }

  /** For checks: what is loaded and playing. */
  get report() {
    return { state: this.context?.state ?? 'none', on: this.on, loaded: [...this.buffers.keys()], levels: Object.fromEntries([...this.layers].map(([name, layer]) => [name, +layer.gain.gain.value.toFixed(3)])), playing: [...this.layers].filter(([, layer]) => layer.playing.length).map(([name]) => name) }
  }

  dispose() {
    this.closed = true
    if (this.context) void this.context.close().catch(() => {})
    this.context = null; this.master = null
    this.layers.clear(); this.buffers.clear()
  }
}

/** Equal-power fade, so the loudness holds steady through the overlap. */
function ramp(rising: boolean) {
  return Float32Array.from({ length: 33 }, (_, i) => Math.sin(((rising ? i : 32 - i) / 32) * Math.PI * 0.5))
}
