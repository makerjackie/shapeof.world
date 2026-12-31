import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import type { Beat, Frame } from './lens'

type Cue = 'pick' | 'cut' | 'focus' | 'jump' | 'effort' | 'seek' | 'mark'

/** Dry table contacts only. Neither the stomach nor the blood has a loop. */
export function makeFoley() {
  const bank = new SoundBank(recordings, {}, 3)
  let hidden = false, enabled = false, current: Beat = 'meal'
  let previous = -Infinity
  function sync() {
    if (hidden || !enabled) bank.stop()
    else bank.open()
  }

  return {
    enable(on: boolean) { enabled = on; sync() },
    hide(suspended: boolean) { hidden = suspended; sync() },
    update(f: Frame) { current = f.beat },
    stop() { bank.stop() },
    cue(name: Cue) {
      const t = performance.now()
      if (t - previous < 78) return
      previous = t
      if (name !== 'seek') haptic(name === 'cut' ? 'tap' : 'tick', .4)
      if (!enabled || hidden) return
      if (name === 'jump' || name === 'mark') bank.cancelShots()
      if (name === 'pick' && current === 'meal') bank.play('rim', .88)
      else if (name === 'cut' || name === 'effort') bank.play('board', .93)
      else bank.play('mark', name === 'seek' ? .68 : .91, .93)
    },
    dispose() { enabled = false; bank.close() },
  }
}
