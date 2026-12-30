import { haptic } from '~/lib/app-bridge'
import { SoundBank } from '~/lib/sound-bank'
import { recordings } from './recordings'
import { useEffect, useState } from 'react'
import { getSiteBgmController } from '~/lib/site-bgm'

export type MarketCue = 'pick' | 'place' | 'tick' | 'cut'

const limit = (x: number) => Math.min(1, Math.max(0, x))

export class MarketSound {
  private bank = new SoundBank(recordings, {}, 4)
  private lastBatch = -Infinity
  private last = new Map<MarketCue, number>()

  listen() { return this.bank.listen() }

  unlock(confirm = false) {
    this.bank.open()
    if (confirm) this.play('tick')
  }

  /** The freezer and the aisle recede independently. No added motor tone. */
  mix(cold: number, crowd: number) {
    this.bank.bed('aisle', [.42 + .52 * limit(cold), .38 + .62 * limit(crowd)])
  }

  play(cue: MarketCue, gain = 1, pan = 0) {
    const now = performance.now(), minGap = cue === 'tick' ? 64 : 115
    if (gain <= 0 || now - (this.last.get(cue) ?? -Infinity) < minGap) return
    // The time-lapse can move several cartons per frame. Give a group
    // just one contact, without debouncing the manual or slow view.
    if (gain <= .45 && (cue === 'place' || cue === 'pick')) {
      if (now - this.lastBatch < 620) return
      this.lastBatch = now
    }
    this.last.set(cue, now)
    if ((cue === 'place' || cue === 'pick') && gain > .5) haptic(cue === 'place' ? 'tap' : 'tick', gain)
    else if (cue === 'cut' || cue === 'tick') haptic('tick', .64 * limit(gain))
    this.bank.play(cue, .58 + .41 * limit(gain), 1, 0, 'action', { pan: Math.max(-1, Math.min(1, pan)), hz: 16900 })
  }

  close() {
    this.bank.close()
    this.last.clear()
  }
}

/** The shell's speaker controls every layer of the store.
 * A route change alone cannot start audio on the listener's device. */
export function useMarketSound() {
  const [audio] = useState(() => new MarketSound())
  useEffect(() => {
    const site = getSiteBgmController()
    let wasMuted = site.isMuted()
    const sync = () => {
      if (site.isActive()) site.yieldPlayback()
      if (site.isMuted()) audio.close()
      else if (wasMuted) audio.unlock(true)
      wasMuted = site.isMuted()
    }
    sync()
    const unsubscribe = site.subscribe(sync)
    const release = audio.listen()
    return () => { unsubscribe(); release() }
  }, [audio])
  return { audio }
}
