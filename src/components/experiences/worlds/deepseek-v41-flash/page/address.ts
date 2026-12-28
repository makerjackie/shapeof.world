import { useEffect, useRef } from 'react'
import { useShareableState } from '~/components/experiences/useShareableState'
import { decodeShareState, SHARE_STATE_PARAM, withShareState, type ShareState } from '~/lib/share-state'

/** The address follows the paper. A new step can be left with the browser's back button; `arrive` gets what it finds there. */
export function useAddress(state: ShareState, step: string, arrive: (data: Record<string, string>) => void) {
  const packed = useShareableState({ state })
  const now = useRef(step), restoring = useRef(true), latest = useRef(arrive)
  latest.current = arrive
  useEffect(() => {
    const path = location.pathname
    const back = () => {
      if (location.pathname !== path) return
      restoring.current = true
      latest.current(decodeShareState(new URL(location.href).searchParams.get(SHARE_STATE_PARAM)))
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [])
  useEffect(() => {
    const moved = now.current !== step
    now.current = step
    if (restoring.current) { restoring.current = false; return }
    const url = withShareState(location.href, packed)
    if (url === location.href) return
    try { history[moved ? 'pushState' : 'replaceState'](history.state, '', url) } catch { /* Sharing still works without it. */ }
  }, [packed, step])
}
