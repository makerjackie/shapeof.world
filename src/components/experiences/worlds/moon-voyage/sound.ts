/**
 * What you hear: the two real recordings, kept in step with the mission clock, and the shaking of the engines, made on the spot.
 * Nothing carries sound in space, so between the launch and the landing this stays silent and the site's music plays.
 */
export type ClipId = 'launch' | 'landing'
export type Mood = { clip: ClipId | null; /** Seconds into the recording. */ at: number; running: boolean; /** How hard the rocket shakes the ground, 0 to 1. */ roar: number; /** The lunar module's engine, felt through its frame, 0 to 1. */ hum: number }

export class VoyageSound {
  private context: AudioContext | null = null
  private master: GainNode | null = null
  private roar: GainNode | null = null
  private hum: GainNode | null = null
  private clips = new Map<ClipId, AudioBuffer | 'coming'>()
  private voice: { id: ClipId; source: AudioBufferSourceNode; level: GainNode; begun: number } | null = null
  private on = false
  private closed = false
  constructor(private files: Record<ClipId, string>) {}

  /** Browsers allow sound only after a tap or a key, so this is called from one. */
  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext) return
    if (!this.context) this.build(new window.AudioContext())
    void this.context!.resume().catch(() => {}); this.on = true; this.master!.gain.setTargetAtTime(1, this.context!.currentTime, 0.2)
  }
  mute() { this.on = false; if (this.context && this.master) this.master.gain.setTargetAtTime(0, this.context.currentTime, 0.06) }

  private build(c: AudioContext) {
    this.context = c; const gain = (v: number) => { const g = c.createGain(); g.gain.value = v; return g }, filter = (type: BiquadFilterType, at: number, q = 0.7) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = at; f.Q.value = q; return f }
    const master = this.master = gain(0), squeeze = c.createDynamicsCompressor(); master.connect(squeeze).connect(c.destination)
    const long = c.sampleRate * 5, noise = c.createBuffer(1, long, c.sampleRate), d = noise.getChannelData(0); let slow = 0; for (let i = 0; i < long; i++) { slow = slow * 0.985 + (Math.random() * 2 - 1) * 0.12; d[i] = slow } for (let i = 0; i < 4000; i++) d[i] = d[i] * (i / 4000) + d[long - 4000 + i] * (1 - i / 4000)
    const loop = (rate: number) => { const s = c.createBufferSource(); s.buffer = noise; s.loop = true; s.loopEnd = 5 - 4000 / c.sampleRate; s.playbackRate.value = rate; s.start(); return s }, sway = (speed: number, depth: number, to: AudioParam) => { const o = c.createOscillator(), g = gain(depth); o.frequency.value = speed; o.connect(g).connect(to); o.start() }
    // The crackle of a big rocket: deep noise whose strength jumps about.
    this.roar = gain(0); this.roar.connect(master); const deep = filter('lowpass', 210), tear = filter('bandpass', 620, 0.5), flap = gain(0.35); loop(0.8).connect(deep).connect(this.roar); loop(1.7).connect(tear).connect(flap).connect(this.roar); sway(13.7, 0.22, flap.gain); sway(8.3, 0.2, flap.gain)
    this.hum = gain(0); this.hum.connect(master); const low = filter('lowpass', 130, 1.2); loop(0.6).connect(low).connect(this.hum)
  }
  /** Fetches a recording before it is needed. */
  prepare(id: ClipId) {
    const c = this.context; if (!c || this.clips.has(id)) return
    this.clips.set(id, 'coming'); void fetch(this.files[id]).then(a => a.arrayBuffer()).then(b => c.decodeAudioData(b)).then(b => { this.clips.set(id, b) }).catch(() => { this.clips.delete(id) })
  }
  private hush() { const v = this.voice, c = this.context; if (!v || !c) return; this.voice = null; v.level.gain.setTargetAtTime(0, c.currentTime, 0.04); try { v.source.stop(c.currentTime + 0.25) } catch { /* already over */ } }

  update({ clip, at, running, roar, hum }: Mood) {
    const c = this.context; if (!c || c.state !== 'running') return
    const now = c.currentTime; this.roar!.gain.setTargetAtTime(this.on && running ? roar * 1.5 : 0, now, 0.25); this.hum!.gain.setTargetAtTime(this.on && running ? hum * 1.6 : 0, now, 0.12)
    if (clip) this.prepare(clip); const data = clip ? this.clips.get(clip) : undefined
    if (!clip || !running || !this.on || !(data instanceof AudioBuffer) || at < 0 || at >= data.duration - 0.05) { this.hush(); return }
    if (this.voice?.id === clip && Math.abs(now - this.voice.begun - at) < 0.3) return
    this.hush(); const source = c.createBufferSource(), level = c.createGain(); source.buffer = data; level.gain.value = 0; level.gain.setTargetAtTime(1.15, now, 0.03); source.connect(level).connect(this.master!); source.start(now, at); this.voice = { id: clip, source, level, begun: now - at }
  }
  /** The blue light on Eagle's panel came on when a probe under a foot touched the ground. */
  beep() { const c = this.context; if (!c || !this.on) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.frequency.value = 880; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.02); g.gain.setTargetAtTime(0, t + 0.16, 0.05); o.connect(g).connect(this.master!); o.start(t); o.stop(t + 0.6) }
  dispose() { this.closed = true; this.hush(); void this.context?.close().catch(() => {}); this.context = null }
}
