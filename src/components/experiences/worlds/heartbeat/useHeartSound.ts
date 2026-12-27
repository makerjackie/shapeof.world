import { useEffect, useRef, useState } from 'react'
import { useSiteBgm } from '~/lib/site-bgm'
import { isWorldPaused, subscribeWorldPlayback } from '~/lib/world-playback'
import { Thump } from './sound'

/** One gesture unlocks Web Audio. The shell and the local speaker share a mute preference. */
export function useHeartSound() {
  const { muted, toggleMuted } = useSiteBgm()
  const [player] = useState(() => new Thump())
  const [unlocked, setUnlocked] = useState(false)
  const ready = useRef(false)
  useEffect(() => () => player.close(), [player])
  useEffect(() => {
    const sync = () => {
      if (document.hidden || muted) player.close()
      else if (ready.current && !isWorldPaused()) player.start()
    }
    const wake = (event: Event) => {
      // Let the speaker handle its very first gesture itself.
      if (event.target instanceof Element && event.target.closest('.wk-tools [aria-pressed]')) return
      if (!ready.current) { ready.current = true; setUnlocked(true) }
      sync()
    }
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
  const toggle = () => {
    if (!ready.current && !muted) player.start()
    else if (toggleMuted()) player.close()
    else player.start()
    ready.current = true
    setUnlocked(true)
  }
  return { player, audible: unlocked && !muted, toggle }
}
