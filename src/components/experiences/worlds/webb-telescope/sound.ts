import { haptic } from '~/lib/app-bridge'
import { getSiteBgmController } from '~/lib/site-bgm'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'

/** Tactile feedback for the visitor's hand control. No exterior sound. */
export function ratchet() {
  const bank = new SoundBank(recordings, {}, 2)
  const site = getSiteBgmController()
  const off = site.subscribe(() => { if (site.isMuted()) bank.stop() })
  let last = -Infinity
  let armed = false
  return {
    arm() { armed = true; if (!site.isMuted()) bank.open() },
    click(latch = false) {
      if (!armed || (!latch && performance.now() - last < 64)) return
      haptic(latch ? 'tap' : 'tick', latch ? .6 : .35)
      if (!site.isMuted() && bank.play(latch ? 'lock' : 'catch', latch ? .88 : .84)) last = performance.now()
    },
    lock() {
      if (!armed) return
      haptic('tap')
      if (!site.isMuted()) bank.play('lock', .93, .87)
    },
    dispose() { off(); armed = false; bank.close() },
  }
}
