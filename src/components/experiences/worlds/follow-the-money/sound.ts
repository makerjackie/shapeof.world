import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'

export class PaperSound {
  private bank = new SoundBank(recordings, {}, 4)
  private lastCut = -Infinity
  private release = this.bank.listen()

  play(cue: 'snip' | 'fly' | 'take' | 'back') {
    // The animation closes the blades seven times along a strip. Accent
    // only the first closure so the whole cut feels like one gesture.
    const t = performance.now()
    const first = cue !== 'snip' || t - this.lastCut > 240
    if (cue === 'snip') this.lastCut = t
    if (cue === 'snip' || cue === 'take') haptic(cue === 'snip' ? 'tick' : 'tap', .7)
    else haptic('tick', .45)
    this.bank.play(cue === 'back' ? 'fly' : cue, first ? .92 : .61, cue === 'back' ? .85 : 1)
  }

  dispose() { this.release() }
}
