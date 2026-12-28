import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState } from '~/components/experiences/useShareableState'
import { decodeShareState, SHARE_STATE_PARAM, withShareState } from '~/lib/share-state'
import { isDeep } from './page/state'
import { PaperPage } from './page/Page'

// The five steps on paper need no 3D. The full cutaway, with its 40 layers, loads when someone looks deeper.
const Cutaway = lazy(() => import('./DeepseekV41Flash').then(m => ({ default: m.DeepseekV41Flash })))

/** Opens on the page. Links made before there was a page name one of the cutaway's stops and still open there. */
export function World({ controls }: { controls: ExperienceControls }) {
  const incoming = useIncomingShareState()
  const [deep, setDeep] = useState(() => isDeep(incoming))
  useEffect(() => {
    const path = location.pathname
    const back = () => {
      if (location.pathname === path) setDeep(isDeep(decodeShareState(new URL(location.href).searchParams.get(SHARE_STATE_PARAM))))
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [])
  // Coming back finds the sentence as it was left. Someone who came by an old link starts at the beginning.
  const left = useRef('at:two')
  const move = useCallback((into: boolean) => {
    controls.registerInteraction()
    if (into) left.current = new URL(location.href).searchParams.get(SHARE_STATE_PARAM) || 'at:two'
    try { history.pushState(history.state, '', withShareState(location.href, into ? 'at:tokens' : left.current)) } catch { /* The view still changes. */ }
    setDeep(into)
  }, [controls])
  if (!deep) return <PaperPage controls={controls} onDeep={() => move(true)} />
  return <Suspense fallback={null}><Cutaway controls={controls} onBack={() => move(false)} /></Suspense>
}
