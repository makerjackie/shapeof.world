import { useEffect, useRef, useState } from 'react'
import { useSiteBgm, useSoundTurnedOn } from '~/lib/site-bgm'
import { isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { Thump } from './sound'

/** One gesture unlocks Web Audio; the visitor's one speaker button counts as such. */
export function useHeartSound() {
  const { muted } = useSiteBgm()
  const [player] = useState(() => new Thump())
  const ready = useRef(false)
  useEffect(() => () => player.close(), [player])
  useEffect(() => {
    const sync = () => {
      if (document.hidden || muted) player.close()
      else if (ready.current && !isWorldPaused()) player.start()
    }
    const wake = () => { ready.current = true; sync() }
    sync()
    const unsubscribe = subscribeWorldPlayback({ onPause: () => player.hush(), onResume: sync })
    const hide = () => player.close()
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', sync)
    window.addEventListener('pointerdown', wake, true)
    window.addEventListener('pointerup', wake, true)
    window.addEventListener('keydown', wake, true)
    return () => {
      unsubscribe()
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', sync)
      window.removeEventListener('pointerdown', wake, true)
      window.removeEventListener('pointerup', wake, true)
      window.removeEventListener('keydown', wake, true)
    }
  }, [muted, player])
  useSoundTurnedOn(() => { ready.current = true; if (!document.hidden && !isWorldPaused()) player.start() })
  return player
}
