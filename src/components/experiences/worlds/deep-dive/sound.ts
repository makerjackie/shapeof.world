import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import { haptic } from '~/lib/app-bridge'
import { getSiteBgmController } from '~/lib/site-bgm'
import { isWorldAudioMuted, isWorldPaused } from '~/lib/world-playback'
import { ease, MAX_DEPTH } from './model'
import { LoadChanges } from './strain'
import type { View } from './journey'

// Sound design, not a hydrophone simulation. A breaking crest vanishes as the
// camera submerges. The remaining low wash dies away much more gradually.
export function waterMix(depth: number) {
  const air = 1 - ease(.06, 1.32, depth)
  const wash = Math.exp(-Math.sqrt(depth / 115))
  return { cutoff: 122 + 4820*air + 663*wash, gain: .043 + .075*wash + .105*air }
}

class Mix {
  private bank = new SoundBank(recordings)
  readonly ctx = new AudioContext({ latencyHint: 'interactive' })
  private loads: LoadChanges

  constructor(view: View) {
    this.loads = new LoadChanges(view.depth)
    this.bank.open(this.ctx)
    this.update(view)
  }

  update(v: View, prev?: View, drop = false) {
    const t = this.ctx.currentTime
    const depth = v.depth
    const { gain, cutoff } = waterMix(depth)
    const landed = depth === MAX_DEPTH && !drop
    // Spray occupies the upper part of the recording. Both attenuation
    // and bandwidth follow the depth, leaving only the low cabin at rest.
    this.bank.bed('cabin', landed ? .19 : 6.3 * gain * (.76 + .24 * Math.exp(-depth / 2400)), 1, 530 + cutoff)
    if (!prev || isWorldAudioMuted() || isWorldPaused()) return
    if (drop) this.bank.play('ballast')
    else if (landed && prev.depth < MAX_DEPTH && v.phase === 'landing') {
      this.bank.play('sand', .91, 1, 0, 'event')
    } else if (depth < MAX_DEPTH) {
      if ((prev.depth < .65) !== (depth < .65)) {
        this.bank.play('splash', .94)
        this.loads.reset(depth, t)
      } else if (v.lamp !== prev.lamp && depth === prev.depth) {
        this.bank.play('switch')
      } else if (this.loads.advance(depth, prev.depth, t) !== undefined) {
        this.bank.play('settle', .76)
      }
    }
  }

  close() {
    this.bank.close()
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
    else if (v.lamp !== this.view.lamp && v.depth === this.view.depth) haptic('tick')
    this.mix?.update(v, this.view, drop)
    this.view = { ...v }
  }
}
