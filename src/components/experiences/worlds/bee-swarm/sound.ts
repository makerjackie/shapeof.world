import { getSiteBgmController } from '~/lib/site-bgm'
import { clamp, mix, PI, random, smooth } from './model'

// Audio is synthesized once. No audio clock or allocation runs per wing beat.
const RATE = 16000
function flying(ctx: AudioContext) {
  const span = RATE * 4, fade = RATE / 4
  const sound = ctx.createBuffer(2,span,RATE)
  const left = new Float32Array(span + fade), right = new Float32Array(span + fade)
  const rng = random(9107)
  // Independent pitch drift, amplitude and position break up the beating
  // of a few continuous, perfectly periodic sources.
  for (let bee = 0; bee < 13; bee++) {
    const base = 230 + (rng() - .5) * 55, pan = .22 + .56 * rng()
    let phase = 2 * PI * rng(), drift = 0, air = 0
    for (let i = 0; i < left.length; i++) {
      drift = .9983 * drift + .69 * (rng() - .5)
      air = .89 * air + .11 * (rng() - .5)
      phase += (base + drift) * 2 * PI / RATE
      const pressure = Math.sin(phase) + .43 * Math.sin(2 * phase + .93) + .18 * Math.sin(3 * phase) + .8 * air
      const distance = 1 + .52 * Math.cos(bee * 1.68 + i / RATE * (1.5 + bee * .27))
      const amplitude = .051 * pressure / distance
      left[i] += amplitude * Math.sqrt(pan)
      right[i] += amplitude * Math.sqrt(1 - pan)
    }
  }
  for (const [channel, raw] of [left, right].entries()) {
    const out = sound.getChannelData(channel)
    out.set(raw.subarray(0,span))
    for (let i = 0; i < fade; i++) out[i] = mix(raw[i + span],raw[i],smooth(i / fade))
  }
  return sound
}

function dancer(ctx: AudioContext) {
  const rng = random(3325), interval = Math.round(.033 * RATE)
  const sound = ctx.createBuffer(1,interval * 73,RATE)
  const out = sound.getChannelData(0)
  for (let pulse = 0; pulse < 73; pulse++) {
    const carrier = 265 + 10 * (rng() - .5), gain = .55 + .38 * rng()
    for (let i = 0; i < .016 * RATE; i++) {
      const t = i / RATE, phase = 2 * PI * carrier * t
      const envelope = smooth(Math.min(t,.016 - t) / .003)
      out[pulse * interval + i] = envelope * gain * (Math.sin(phase) + .23 * Math.sin(phase * 2 + .23) + .06 * (rng() - .5))
    }
  }
  return sound
}

function loop(ctx: AudioContext, buffer: AudioBuffer, target: AudioNode) {
  const source = ctx.createBufferSource()
  const gain = ctx.createGain()
  gain.gain.value = 0
  source.buffer = buffer
  source.loop = true
  source.connect(gain).connect(target)
  source.start()
  return gain.gain
}
function mixBees() {
  const ctx = new AudioContext()
  const lowpass = ctx.createBiquadFilter()
  lowpass.type = 'lowpass'
  lowpass.Q.value = -.8
  lowpass.connect(ctx.destination)
  const swarm = loop(ctx, flying(ctx), lowpass)
  const pulse = loop(ctx, dancer(ctx), ctx.destination)
  return { ctx, lowpass, swarm, pulse }
}

export class Sound {
  private mix: ReturnType<typeof mixBees> | null = null
  private site = getSiteBgmController()
  private input = false
  private enabled = false
  private close = 0
  private waggle = 0
  private cloud = 0
  private off: () => void
  constructor() {
    this.off = this.site.subscribe(this.sync)
    window.addEventListener('pointerup',this.unlock)
    window.addEventListener('keydown',this.unlock)
    document.addEventListener('visibilitychange',this.sync)
    this.sync()
  }
  private unlock = () => { this.input = true; this.sync() }
  private sync = () => {
    if (this.site.isActive()) { this.site.yieldPlayback(); return }
    this.enabled = this.input && !this.site.isMuted() && !document.hidden
    if (!this.enabled) {
      if (this.mix?.ctx.state === 'running') void this.mix.ctx.suspend().catch(() => {})
      return
    }
    if (!window.AudioContext) return
    try {
      this.mix ??= mixBees()
      if (this.mix.ctx.state === 'suspended') void this.mix.ctx.resume().catch(() => {})
      this.levels()
    } catch { this.enabled = false }
  }
  update = (close: number, waggle: number, cloud: number) => {
    if (this.close === close && this.waggle === waggle && this.cloud === cloud) return
    this.close = close; this.waggle = waggle; this.cloud = cloud
    if (this.enabled) this.levels()
  }
  private levels() {
    if (!this.mix) return
    const { ctx, swarm, pulse, lowpass } = this.mix, now = ctx.currentTime
    // Artistic perspective. Many more workers are on the wing in the wide shot.
    const distance = mix(2.4,.19,this.close) + 8 * this.cloud
    const gain = (.14 + .98 * this.cloud) / (1 + .44 * distance)
    swarm.setTargetAtTime(gain,now,.072)
    lowpass.frequency.setTargetAtTime(700 + 1570 * this.close + 120 * this.cloud,now,.09)
    pulse.setTargetAtTime(.115 * clamp(this.waggle),now,.012)
  }
  dispose() {
    this.off()
    window.removeEventListener('pointerup',this.unlock)
    window.removeEventListener('keydown',this.unlock)
    document.removeEventListener('visibilitychange',this.sync)
    if (this.mix) void this.mix.ctx.close().catch(() => {})
  }
}
