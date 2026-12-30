import { useCallback } from 'react'
import { haptic } from '~/lib/app-bridge'
import { useWorldSounds } from '~/lib/use-world-sounds'
import { recordings } from './recordings'

/** One drop on crossing the marked interval. The secondary is lighter. */
export function useRainCue() {
  const bank = useWorldSounds(recordings)
  const stop = useCallback(() => bank.stop(), [bank])
  const play = useCallback((order: number) => {
    haptic('tick', .5)
    bank.cancelShots()
    bank.play('drop', .92, order === 1 ? .91 : 1.15)
  }, [bank])
  return { play, stop }
}
