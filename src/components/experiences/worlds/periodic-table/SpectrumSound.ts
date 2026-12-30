import { haptic } from '~/lib/app-bridge'
import { useWorldSounds } from '~/lib/use-world-sounds'
import { recordings } from './recordings'

const switchOnly = { relay: recordings.relay }

export function useRelay() {
  const audio = useWorldSounds(switchOnly)
  function stop() { audio.cancelShots() }
  function play(kind: 'test' | 'off' | 'open') {
    haptic('tick', .48)
    stop()
    audio.play('relay', .9, { test: 1, off: .92, open: .83 }[kind])
  }
  return { play, stop }
}
