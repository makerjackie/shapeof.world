import { haptic } from '~/lib/app-bridge'
import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused } from '~/lib/world-playback'
import { ease, MAX_DEPTH } from './model'
import { CABIN_SECONDS, cabinResponse, LoadChanges, strain, STRAIN_RATE } from './strain'
import type { View } from './journey'

// Sound design, not a hydrophone simulation. A breaking crest vanishes as the
// camera submerges. The remaining low wash dies away much more gradually.
export function waterMix(depth: number) {
  const air = 1 - ease(.06, 1.32, depth)
  const wash = Math.exp(-Math.sqrt(depth / 115))
  return { cutoff: 122 + 4820*air + 663*wash, gain: .013 + .094*wash + .107*air }
}

function surf(ctx: AudioContext) {
  const seconds = 13
  const sampleRate = 22050
  const buffer = ctx.createBuffer(2, seconds*sampleRate, sampleRate)
  let seed = 6214
  for (let channel=0; channel<2; channel++) {
    const data = buffer.getChannelData(channel)
    let undertow = 0
    for (let i=0; i<data.length; i++) {
      seed = (Math.imul(seed,1664525)+1013904223) >>> 0
      const s = seed/2147483648 - 1
      const a = 2*Math.PI*i/data.length
      const crest = .53 + .22*Math.sin(3*a) + .14*Math.sin(4*a+1.4) + .089*Math.sin(7*a-.8*channel)
      undertow = .967*undertow + .033*s
      data[i] = (1.13 + 1.48*crest)*undertow + (.051 + crest**3)*s
    }
  }
  return buffer
}

class Mix {
  readonly ctx = new AudioContext()
  private output = this.ctx.createGain()
  private wash = this.ctx.createGain()
  private tone = this.ctx.createBiquadFilter()
  private motor = this.ctx.createGain()
  private foam = surf(this.ctx)
  private cabin = this.ctx.createConvolver()
  private loads: LoadChanges

  constructor(view: View) {
    const ctx = this.ctx
    this.output.gain.value = 0
    this.output.connect(ctx.destination)
    this.loads = new LoadChanges(view.depth)
    const room = ctx.createBuffer(2, Math.round(CABIN_SECONDS*ctx.sampleRate), ctx.sampleRate)
    for (let channel=0; channel<2; channel++) room.copyToChannel(cabinResponse(channel, ctx.sampleRate), channel)
    this.cabin.normalize = false
    this.cabin.buffer = room
    this.cabin.connect(this.output)
    const source = ctx.createBufferSource()
    source.buffer = this.foam
    source.loop = true
    this.tone.type = 'lowpass'
    this.tone.Q.value = -.2
    source.connect(this.tone).connect(this.wash).connect(this.output)
    source.start()
    // A narrow band of vibration from the equipment inside the sphere.
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 101
    filter.Q.value = 14
    source.connect(filter).connect(this.motor).connect(this.output)
    this.motor.gain.value = this.wash.gain.value = 0
    this.update(view)
    this.output.gain.setTargetAtTime(.82,ctx.currentTime,.043)
  }

  /** Damped shell modes with a short noisy attack. Each node stops by itself. */
  private tap(hz: number, strength: number, seconds: number, delay=0, noisy=false) {
    const c = this.ctx, start=c.currentTime+delay
    const envelope = c.createGain()
    envelope.gain.setValueAtTime(0,start)
    envelope.gain.linearRampToValueAtTime(strength,start+.007)
    envelope.gain.exponentialRampToValueAtTime(.00001,start+seconds)
    envelope.connect(this.output)
    if (noisy) {
      const node = c.createBufferSource(), band = c.createBiquadFilter()
      node.buffer = this.foam
      band.type = 'bandpass'
      band.frequency.value = hz
      band.Q.value = .7
      node.connect(band).connect(envelope)
      node.start(start,1.9,seconds)
    } else {
      const node = c.createOscillator()
      node.frequency.setValueAtTime(hz*1.11,start)
      node.frequency.exponentialRampToValueAtTime(hz*.889,start+seconds*.53)
      node.connect(envelope)
      node.start(start)
      node.stop(start+seconds)
    }
  }

  update(v: View, prev?: View, drop=false) {
    const t = this.ctx.currentTime
    const depth = v.depth
    const { gain, cutoff } = waterMix(depth)
    const landed = depth === MAX_DEPTH && !drop
    this.wash.gain.setTargetAtTime(landed ? 0 : gain,t,.066)
    this.tone.frequency.setTargetAtTime(cutoff,t,.046)
    this.motor.gain.setTargetAtTime(landed ? 0 : .122*ease(2,108,depth),t,.084)
    if (!prev || isWorldAudioMuted() || isWorldPaused()) return
    if (drop) {
      this.tap(793,.29,.29,0,true)
      this.tap(271,.041,.51,.044)
      this.tap(163,.034,.56,.178)
      this.tap(85,.077,.56,.251)
    } else if (landed && prev.depth < MAX_DEPTH && v.phase === 'landing') {
      this.tap(69,.156,1.37)
      this.tap(147,.049,.72,.027)
      this.tap(271,.21,1.58,.048,true)
    } else if (depth < MAX_DEPTH) {
      if ((prev.depth<.65) !== (depth<.65)) {
        this.tap(493,.47,1.41,0,true)
        this.tap(132,.26,1.65,.056,true)
        this.loads.reset(depth,t)
      } else if (v.lamp!==prev.lamp && depth===prev.depth) {
        this.tap(2050,.33,.104,0,true)
        this.tap(448,.026,.107,.021)
      } else {
        const seed = this.loads.advance(depth,prev.depth,t)
        if (seed === undefined) return
        const samples = strain(seed)
        const source = this.ctx.createBufferSource()
        source.buffer = this.ctx.createBuffer(1,samples.length,STRAIN_RATE)
        source.buffer.copyToChannel(samples,0)
        source.connect(this.cabin)
        source.start()
      }
    }
  }

  close() {
    this.output.disconnect()
    void this.ctx.close().catch(() => {})
  }
}

/** Keep the shell's mute switch authoritative. Nothing is allocated before
 * an interaction, and transient sounds cannot accumulate behind a muted tab. */
export class DiveSound {
  private mix?: Mix
  private off: () => void
  private unlocked = false
  private view: View
  private release = -1

  constructor(initial: View, stage: HTMLElement, signal: AbortSignal) {
    this.view = { ...initial }
    this.off = getSiteBgmController().subscribe(() => {
      if (navigator.userActivation?.isActive) this.unlocked = true
      this.sync()
    })
    signal.addEventListener('abort', () => { this.off(); this.mix?.close() }, { once:true })
    document.addEventListener('visibilitychange', this.sync, { signal })
    for (const event of ['pointerdown','pointerup','wheel','click']) {
      stage.addEventListener(event, this.activate, { signal, passive:true, capture:true })
    }
    window.addEventListener('keydown', this.activate, { signal, capture:true })
  }

  private activate = () => { this.unlocked = true; this.sync() }
  private sync = () => {
    if (getSiteBgmController().isMuted() || document.hidden) {
      this.mix?.close()
      this.mix = undefined
    } else if (this.unlocked && typeof AudioContext !== 'undefined') {
      try {
        this.mix ??= new Mix(this.view)
        if (this.mix.ctx.state !== 'running') void this.mix.ctx.resume().catch(() => {})
      } catch { /* Device unavailable. The dive remains usable without sound. */ }
    }
  }

  update(v: View, release: number) {
    const drop = this.release < 0 && release >= 0 && v.phase === 'ascent'
    this.release = release
    if (!drop && v.depth===this.view.depth && v.lamp===this.view.lamp && v.phase===this.view.phase) return
    if (drop || (v.phase==='landing' && v.depth===MAX_DEPTH && this.view.depth<MAX_DEPTH)) haptic('thud')
    else if ((this.view.depth<.65) !== (v.depth<.65)) haptic('tap')
    this.mix?.update(v, this.view, drop)
    this.view = { ...v }
  }
}
