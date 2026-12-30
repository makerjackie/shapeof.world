import { getSiteBgmController, SITE_BGM_VOLUME } from '~/lib/site-bgm'
import mantle from './audio/mantle.m4a'
import scout from './audio/scout.m4a'
import dance from './audio/dance.m4a'
import pipe from './audio/pipe.m4a'
import lift from './audio/lift.m4a'
import wood from './audio/wood.m4a'
import garden from './audio/garden.m4a'
import wind from './audio/wind.m4a'
import { clamp, smooth, type Shot } from './model'

const clips = { mantle, scout, dance, pipe, lift, wood, garden, wind }
type Clip = keyof typeof clips
// AAC wraps each seamless loop in 125ms of the same signal at both ends.
// Neither the encoder priming nor the container padding falls in the loop.
const loops = { mantle: 6.85, scout: 3.95, dance: 1.98, wood: 7.85, garden: 13.78, wind: 3.5 }
type Loop = keyof typeof loops
type OneShot = 'pipe' | 'lift'

export type SoundFrame = {
  shot: Shot
  time: number
  speed: number
  turn: number
  pulse: number
  wing: number
  walk: number
  warmth: number
  atSwarm: number
  distance: number
}
type Voice = {
  source: AudioBufferSourceNode
  volume: GainNode
  pan: StereoPannerNode
  filter: BiquadFilterNode
}

class Soundstage {
  readonly ctx = new AudioContext()
  private master = this.ctx.createGain()
  private buffers: Partial<Record<Clip, AudioBuffer>> = {}
  private tracks: Partial<Record<Clip, Voice>> = {}
  private last: SoundFrame | null = null
  private stop = new AbortController()
  private targets = new WeakMap<AudioParam, number>()
  private cue: Record<OneShot, number> = { lift: -1, pipe: -1 }
  constructor() {
    this.master.gain.value = SITE_BGM_VOLUME
    this.master.connect(this.ctx.destination)
    for (const key of Object.keys(clips) as Clip[]) void this.load(key)
  }
  private async load(key: Clip) {
    try {
      const res = await fetch(clips[key], { signal: this.stop.signal })
      if (!res.ok) return
      const buffer = await this.ctx.decodeAudioData(await res.arrayBuffer())
      if (this.stop.signal.aborted) return
      this.buffers[key] = buffer
      if (this.last) this.update(this.last)
    } catch {
      /* A missing decoder must not prevent the user exploring. */
    }
  }
  private voice(key: Clip, buffer: AudioBuffer) {
    const ctx = this.ctx,
      source = ctx.createBufferSource(),
      volume = ctx.createGain()
    const filter = ctx.createBiquadFilter(),
      pan = ctx.createStereoPanner()
    source.buffer = buffer
    filter.type = 'lowpass'
    filter.frequency.value = 12600
    filter.Q.value = -1.1
    volume.gain.value = 0
    source.connect(filter).connect(pan).connect(volume).connect(this.master)
    const voice = { source, volume, filter, pan }
    this.tracks[key] = voice
    source.onended = () => {
      source.disconnect()
      filter.disconnect()
      pan.disconnect()
      volume.disconnect()
      if (this.tracks[key] === voice) delete this.tracks[key]
    }
    return voice
  }
  private fade(key: Clip, duration = 0.077) {
    const track = this.tracks[key]
    if (!track) return
    track.volume.gain.setTargetAtTime(0, this.ctx.currentTime, duration)
    track.source.stop(this.ctx.currentTime + duration * 6)
    delete this.tracks[key]
  }
  private move(param: AudioParam, value: number, seconds: number) {
    if (this.targets.get(param) === value) return
    param.setTargetAtTime(value, this.ctx.currentTime, seconds)
    this.targets.set(param, value)
  }
  private loop(key: Loop, level: number, hz = 8600, rate = 1, direction = 0) {
    const buffer = this.buffers[key]
    if (!buffer) return
    let channel = this.tracks[key]
    if (!channel) {
      if (level <= 0) return
      channel = this.voice(key, buffer)
      const source = channel.source
      source.loop = true
      source.loopStart = 0.125
      source.loopEnd = 0.125 + loops[key]
      source.start(0, source.loopStart)
    }
    const { volume, pan, source, filter } = channel
    this.move(volume.gain, clamp(level), key === 'dance' ? 0.013 : 0.092)
    this.move(filter.frequency, hz, 0.105)
    this.move(source.playbackRate, rate, 0.064)
    this.move(pan.pan, direction, 0.075)
  }
  private once(key: OneShot, id: number, level: number, offset: number, pan = 0) {
    const buffer = this.buffers[key]
    if (!buffer || this.cue[key] === id || offset >= buffer.duration) return
    this.fade(key, 0.022)
    this.cue[key] = id
    const v = this.voice(key, buffer)
    v.volume.gain.setTargetAtTime(level, this.ctx.currentTime, 0.009)
    v.pan.pan.value = pan
    v.source.start(0, offset)
  }
  update(frame: SoundFrame) {
    const { shot, time, speed, wing, turn, walk, pulse, distance, atSwarm, warmth } = frame
    if (shot !== this.last?.shot || time + 0.024 < this.last.time) {
      this.fade('pipe')
      this.fade('lift')
      this.cue.lift = this.cue.pipe = -1
      // Keep the birds and any continuing buzz at their original position
      // in the loop. Restart only sounds tied to a particular action.
      if (shot !== 'dance' && shot !== 'vote') this.fade('dance')
      if (shot !== 'scout' && shot !== 'flight') this.fade('wind')
      if (shot !== 'scout' && shot !== 'quorum' && shot !== 'flight') this.fade('scout')
      if (shot !== 'measure' && shot !== 'scout' && shot !== 'quorum') this.fade('wood')
      if (shot === 'scout' || shot === 'measure') this.fade('mantle')
    }
    this.last = frame
    const flight = shot === 'flight',
      passage = shot === 'scout',
      hollow = shot === 'measure'
    const visit = shot === 'quorum' ? 1 - atSwarm : 0
    const behind = passage ? smooth((time - 9.37) / 2.36) : 0
    if (flight && time >= 12.5) {
      this.fade('wind')
      this.fade('scout')
      this.fade('mantle')
    }
    const closeness = 1 / (1 + 0.47 * distance)
    const x = flight ? Math.sin(time * 4.18) : turn
    const pass = flight ? smooth((time - 2.8) / 1.25) * (1 - smooth((time - 9.1) / 2.2)) : 0
    const sweep = pass * Math.exp(-5.5 * x * x)
    const air = passage ? speed * wing : pass * 0.44
    const walking = hollow ? 0.281 * walk : 0
    const swarm = flight ? (1 - smooth((time - 9.81) / 2.63)) * (0.55 + 0.37 * pass) : atSwarm * (0.76 + 0.18 * warmth)
    this.loop('garden', hollow ? 0.021 : 0.25 - 0.137 * behind, hollow ? 1450 : 9200, 1, -0.23)
    this.loop('wood', hollow ? 0.298 + walking : 0.148 * visit + 0.184 * behind, 2550, 1 + 0.115 * walk, 0.19)
    this.loop('wind', air * 0.63, 1710 + 6280 * air, 0.754 + 0.466 * air, -turn * 0.38)
    this.loop(
      'scout',
      passage ? wing * (0.44 + 0.39 * speed) : 0.17 * visit + 0.56 * sweep,
      2610 + speed * 3110,
      0.89 + 0.22 * speed - 0.099 * pass * x,
      clamp(x * 0.787, -1, 1),
    )
    this.loop('mantle', swarm * closeness, 870 + 1551 * closeness, 1 + 0.082 * warmth, 0.15)
    this.loop('dance', pulse * 0.641, 4360, 1, 0.23)
    if (shot === 'quorum' && warmth > 0) this.once('pipe', 0, 0.646, 0.0, 0.225)
    if (flight && time < 4.42) this.once('lift', 0, 0.784, 3.58 + time)
    if (flight && time > 5.21) this.fade('lift')
  }
  clear() {
    this.stop.abort()
    void this.ctx.close().catch(() => {})
  }
}

export class Sound {
  private site = getSiteBgmController()
  private mix: Soundstage | null = null
  private input = false
  private enabled = false
  private last: SoundFrame | null = null
  private off: () => void
  constructor() {
    this.off = this.site.subscribe(this.sync)
    window.addEventListener('pointerup', this.unlock)
    window.addEventListener('keydown', this.unlock)
    document.addEventListener('visibilitychange', this.sync)
    this.sync()
  }
  private unlock = () => {
    this.input = true
    this.sync()
  }
  private sync = () => {
    if (this.site.isActive()) {
      this.site.yieldPlayback()
      return
    }
    this.enabled = this.input && !this.site.isMuted() && !document.hidden
    if (!this.enabled) {
      if (this.mix?.ctx.state === 'running') void this.mix.ctx.suspend().catch(() => {})
      return
    }
    if (!window.AudioContext) return
    try {
      this.mix ??= new Soundstage()
      if (this.mix.ctx.state === 'suspended') void this.mix.ctx.resume().catch(() => {})
      if (this.last) this.mix.update(this.last)
    } catch {
      this.enabled = false
    }
  }
  update = (frame: SoundFrame) => {
    this.last = frame
    if (this.enabled) this.mix?.update(frame)
  }
  dispose() {
    this.off()
    window.removeEventListener('pointerup', this.unlock)
    window.removeEventListener('keydown', this.unlock)
    document.removeEventListener('visibilitychange', this.sync)
    this.mix?.clear()
  }
}
