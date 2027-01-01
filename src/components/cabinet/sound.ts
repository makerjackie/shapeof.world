import { getSiteBgmController } from '~/lib/site-bgm'
import type { Piece } from '~/lib/cabinet'
import { balanceHz } from './model'

// Each seating is a short series of contacts. The key touches at the bow
// and the blade in turn. The two glass edges settle almost together. A
// softer, longer burst through the tube accounts for the paper and cloth.
const modes = {
  // Three inharmonic resonances in Hz, decay in seconds, ring, wood, friction and output gain.
  lock: [1368, 3830, 5516, 0.033, 0.23, 0.34, 0.008, 0.151],
  snowflake: [3132, 5169, 7605, 0.068, 0.238, 0.156, 0.004, 0.135],
  'watch-movement': [3848, 5012, 7154, 0.017, 0.163, 0.136, 0.006, 0.118],
  'qingming-scroll': [1762, 2540, 4413, 0.059, 0.267, 0.38, 0.009, 0.151],
  'typhoon-eye': [317, 565, 826, 0.032, 0.084, 0.18, 0.033, 0.128],
  'sewing-machine': [1741, 3017, 6812, 0.063, 0.247, 0.2, 0.011, 0.114],
  'power-grid': [3176, 4762, 5719, 0.043, 0.184, 0.091, 0.004, 0.115],
  'bee-swarm': [1128, 1861, 2860, 0.011, 0.037, 0.086, 0.007, 0.086],
  teeth: [2043, 4152, 7022, 0.033, 0.14, 0.097, 0.004, 0.109],
  'vegetation-atlas': [1522, 2927, 3494, 0.016, 0.039, 0.067, 0.052, 0.102],
  ear: [440, 2771, 6483, 0.068, 0.146, 0.236, 0.009, 0.091],
  'car-teardown': [782, 1611, 3857, 0.037, 0.24, 0.461, 0.023, 0.126],
  'moon-voyage': [2148, 3691, 6802, 0.078, 0.163, 0.226, 0.006, 0.126],
  rainbow: [1967, 3862, 6011, 0.052, 0.224, 0.308, 0.007, 0.111],
  volcano: [691, 1786, 2569, 0.014, 0.088, 0.312, 0.038, 0.144],
  'deep-dive': [1835, 2404, 3120, 0.047, 0.109, 0.397, 0.017, 0.147],
  campfire: [491, 823, 1644, 0.021, 0.11, 0.2, 0.061, 0.122],
  'tshirt-world': [2380, 4851, 7026, 0.041, 0.221, 0.126, 0.006, 0.135],
  heartbeat: [931, 2543, 4820, 0.035, 0.174, 0.174, 0.016, 0.165],
  'earth-spin-orbit': [807, 1591, 3659, 0.056, 0.241, 0.382, 0.013, 0.131],
  ring: [440, 2763, 7702, 0.76, 0.408, 0.063, 0.001, 0.167],
  runner: [292, 548, 806, 0.069, 0.028, 0.026, 0.11, 0.049],
  hinge: [346, 697, 1067, 0.052, 0.108, 0.06, 0.057, 0.045],
  shut: [850, 1407, 3238, 0.018, 0.096, 0.425, 0.007, 0.146],
  catch: [475, 1335, 2280, 0.023, 0.106, 0.33, 0.007, 0.099],
  tick: [3370, 4520, 7938, 0.005, 0.2, 0, 0.002, 0.047],
  tock: [2240, 4680, 6915, 0.006, 0.218, 0, 0.0023, 0.05],
}
type Impact = keyof typeof modes
const settling: Partial<Record<Impact, [number, number][]>> = {
  lock: [
    [0.024, 0.68],
    [0.043, 0.145],
  ],
  snowflake: [[0.0075, 0.4]],
  'watch-movement': [[0.014, 0.31]],
  'qingming-scroll': [
    [0.032, 0.39],
    [0.046, 0.168],
  ],
  'typhoon-eye': [
    [0.038, 0.41],
    [0.082, 0.22],
  ],
  campfire: [
    [0.01, 0.54],
    [0.054, 0.43],
    [0.085, 0.14],
  ],
  'car-teardown': [[0.033, 0.52]],
  'power-grid': [[0.017, 0.432]],
  'earth-spin-orbit': [
    [0.012, 0.33],
    [0.019, 0.256],
  ],
  'tshirt-world': [[0.015, 0.43]],
  'sewing-machine': [[0.043, 0.62]],
  runner: [
    [0.044, 0.49],
    [0.114, 0.52],
    [0.193, 0.45],
    [0.221, 0.42],
    [0.286, 0.17],
  ],
  hinge: [
    [0.047, 0.29],
    [0.115, 0.37],
    [0.146, 0.13],
  ],
  shut: [[0.025, 0.39]],
  catch: [[0.021, 0.21]],
  tick: [[0.004, 0.32]],
  tock: [[0.005, 0.39]],
}

function tap(ctx: AudioContext, kind: Impact) {
  const tick = kind === 'tick' || kind === 'tock'
  const [a, b, c, life, ring, weight, friction, gain] = modes[kind]
  const rate = ctx.sampleRate
  const n = Math.round(rate * (kind === 'ring' ? 4.89 : tick ? 0.065 : 0.46))
  const sound = ctx.createBuffer(1, n, rate)
  const wave = sound.getChannelData(0)
  let seed = Math.round(a * 239)
  function excite(at: number, intensity: number) {
    const start = Math.round(at * rate)
    const end = Math.min(n, start + Math.ceil(rate * Math.max(0.082, life * 7, friction * 7)))
    let mid = 0,
      low = 0
    for (let i = start; i < end; i++) {
      const t = (i - start) / rate,
        w = t * Math.PI * 2
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      const noise = seed / 2147483648 - 1
      mid += 0.56 * (noise - mid)
      low += 0.19 * (mid - low)
      const wood =
        weight *
        ((Math.sin(w * 182) + 0.56 * Math.sin(w * 317)) * Math.exp(-t / 0.019) +
          (0.62 * Math.sin(w * 489) + 0.43 * Math.sin(w * 927)) * Math.exp(-t / 0.009))
      const hit =
        ring *
        (kind === 'ring'
          ? 0.823 * Math.sin(w * a) * Math.exp(-t / life) +
            0.162 * Math.sin(w * b) * Math.exp(-t / 0.042) +
            0.059 * Math.sin(w * c) * Math.exp(-t / 0.017)
          : (0.64 * Math.sin(w * a) + 0.4 * Math.sin(w * (a + 23))) * Math.exp(-t / life) +
            (0.73 * Math.sin(w * b) + 0.28 * Math.sin(w * c)) * Math.exp((-2.1 * t) / life))
      const rustle =
        kind === 'typhoon-eye' || kind === 'runner' || kind === 'hinge' ? low * 1.5 + 0.26 * mid : mid + 0.43 * noise
      const grain = rustle * Math.exp(-t / friction)
      wave[i] +=
        Math.min(1, (n - i) / 500, t * (kind === 'runner' ? 80 : 3700)) * (wood + hit + grain) * gain * intensity
    }
  }
  excite(0, 1)
  for (const [start, level] of settling[kind] ?? []) excite(start, level)
  return sound
}

export class CabinetSound {
  private ctx?: AudioContext
  private active = new Set<AudioBufferSourceNode>()
  private buffers = new Map<Impact, AudioBuffer>()
  private speed = 1
  private next = 0
  private odd = false
  private timer = 0
  private master = getSiteBgmController()
  private unsubscribe = this.master.subscribe(() => this.quiet())
  constructor(signal: AbortSignal) {
    document.addEventListener('visibilitychange', this.quiet, { signal })
  }
  wake = () => {
    if (this.master.isMuted() || document.hidden || typeof AudioContext === 'undefined') return
    try {
      this.ctx ??= new AudioContext()
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {})
    } catch {
      /* Browsers may disable Web Audio independently of storage. */
    }
  }
  private quiet = () => {
    if (document.hidden || this.master.isMuted()) {
      this.next = 0
      for (const node of this.active) node.stop()
      this.active.clear()
      void this.ctx?.suspend().catch(() => {})
    } else if (this.ctx && this.timer) this.wake()
  }
  play(kind: Impact, time = 0) {
    const ctx = this.ctx
    if (!ctx || document.hidden || this.master.isMuted()) return
    if (!this.buffers.has(kind)) this.buffers.set(kind, tap(ctx, kind))
    const node = ctx.createBufferSource()
    node.buffer = this.buffers.get(kind)!
    node.connect(ctx.destination)
    this.active.add(node)
    node.onended = () => this.active.delete(node)
    node.start(time)
  }
  action(id: Piece, on: boolean) {
    if (id === 'ear') this.play('ring')
    if (id === 'watch-movement') this.speed = on ? 0.18 : 1
    if (id === 'campfire') this.play('runner')
    if (id === 'sewing-machine' || id === 'earth-spin-orbit') this.play(on ? 'hinge' : 'catch')
    if (id === 'heartbeat') this.play('tick')
    if (id === 'car-teardown') this.play('tock')
  }
  private beat = () => {
    const ctx = this.ctx
    if (!ctx || ctx.state !== 'running' || document.hidden || this.master.isMuted()) return
    if (this.next < ctx.currentTime) this.next = ctx.currentTime + 0.014
    if (this.next > ctx.currentTime + 0.045) return
    this.play(this.odd ? 'tick' : 'tock', this.next)
    this.next += 0.5 / (balanceHz * this.speed)
    this.odd = !this.odd
  }
  run(on: boolean) {
    window.clearInterval(this.timer)
    this.speed = 1
    this.next = this.timer = 0
    if (on) this.timer = window.setInterval(this.beat, 31)
  }
  dispose() {
    this.unsubscribe()
    this.run(false)
    void this.ctx?.close().catch(() => {})
  }
}
