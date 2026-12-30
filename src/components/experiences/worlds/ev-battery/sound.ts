import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import type { Live, StepId } from './lab'

function graph(c: AudioContext) {
  const master = c.createGain()
  master.gain.value = 0
  master.connect(c.destination)
  return { master }
}

export class Sound {
  private context?: AudioContext
  private parts?: ReturnType<typeof graph>
  private bank = new SoundBank(recordings, {}, 2)
  private enabled = false
  private closed = false
  private playing = new Set<AudioScheduledSourceNode>()
  private before: StepId | '' = ''
  private lastIon = 0

  start() {
    if (this.closed || typeof window === 'undefined' || !window.AudioContext || document.hidden) return
    try {
      if (!this.context) { this.context = new window.AudioContext(); this.parts = graph(this.context) }
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {})
      this.bank.open(this.context)
      this.setOn(true)
    } catch { this.setOn(false) }
  }
  setOn(on: boolean) {
    if (this.enabled === on) return
    this.enabled = on; const master = this.parts?.master.gain; if (!this.context || !master) return
    const t = this.context.currentTime; master.cancelScheduledValues(t)
    if (on) { master.setTargetAtTime(.5, t, .08); return }
    this.bank.stop()
    for (const s of this.playing) s.stop(t); this.playing.clear()
    master.setValueAtTime(0, t)
  }
  /** An ion settles in: a soft glass note, lower when it goes home to the cathode. */
  private note(frequency: number, level: number) {
    const c = this.context, p = this.parts; if (!c || !p || !this.enabled || c.state !== 'running') return
    const now = c.currentTime, g = c.createGain(), o = c.createOscillator(); o.frequency.value = frequency; g.gain.setValueAtTime(.0001, now); g.gain.linearRampToValueAtTime(level * 6.3, now + .006); g.gain.exponentialRampToValueAtTime(.0001, now + .42); o.connect(g).connect(p.master); o.start(now); o.stop(now + .45); this.hold(o, [o, g])
  }
  private hold(s: AudioScheduledSourceNode, nodes: AudioNode[]) { this.playing.add(s); s.onended = () => { this.playing.delete(s); nodes.forEach(n => n.disconnect()) } }

  update(l: Live, arrived: number) {
    const changed = this.before && this.before !== l.step
    this.before = l.step
    const shell = l.step === 'open' || l.step === 'module' || l.step === 'cell'
    if (changed) haptic(shell ? 'tap' : 'tick', .35)
    const c = this.context
    if (!c || !this.enabled || c.state !== 'running') return
    const t = c.currentTime
    if (changed) this.bank.play(shell ? 'case' : 'tab')
    if (arrived && t - this.lastIon > .09) { const scale = [523, 587, 659, 784, 880]; this.note(scale[Math.floor(Math.random() * 5)] * (l.way > 0 && l.step === 'move' ? 1 : 2), .07); this.lastIon = t }
  }
  dispose() { this.closed = true; this.setOn(false); this.bank.close(); this.parts?.master.disconnect(); if (this.context) void this.context.close().catch(() => {}); this.context = undefined; this.parts = undefined }
}
