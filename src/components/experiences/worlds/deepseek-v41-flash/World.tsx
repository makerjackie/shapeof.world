import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useI18n } from '~/i18n'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState } from '~/components/experiences/useShareableState'
import { decodeShareState, SHARE_STATE_PARAM, withShareState } from '~/lib/share-state'
import { isUnder } from './deep/state'
import { restore } from './page/state'
import { PaperPage } from './page/Page'

// The four sheets under the page bring the whole vocabulary with them, so they load when someone turns the page.
const load = () => import('./deep/Under')
const Under = lazy(load)

const here = () => decodeShareState(new URL(location.href).searchParams.get(SHARE_STATE_PARAM))

/** Opens on the page. Links to what lies under it, old ones included, open there. */
export function World({ controls }: { controls: ExperienceControls }) {
  const incoming = useIncomingShareState()
  const { locale } = useI18n(), lang = locale === 'en' ? 'en' : 'zh'
  const [deep, setDeep] = useState<false | 'link' | 'turned'>(() => isUnder(incoming) && 'link')
  useEffect(() => {
    const path = location.pathname
    const back = () => { if (location.pathname === path) setDeep(isUnder(here()) && 'link') }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [])
  // Coming back finds the sentence as it was left. Someone who came by a link starts at the beginning.
  const left = useRef({ link: 'at:two', words: '' })
  const move = useCallback((into: boolean) => {
    controls.registerInteraction()
    if (into) left.current = { link: new URL(location.href).searchParams.get(SHARE_STATE_PARAM) || 'at:two', words: document.querySelector<HTMLElement>('.dsp')?.style.getPropertyValue('--words') ?? '' }
    const { link } = left.current, { v = '0' } = decodeShareState(link)
    try { history.pushState(history.state, '', withShareState(location.href, into ? 'at:stack' + (Number(v) > 0 ? ',v:' + v : '') : link)) } catch { /* The view still changes. */ }
    setDeep(into && 'turned')
  }, [controls])
  if (!deep) return <PaperPage controls={controls} onDeep={() => move(true)} onNear={load} />
  return <Suspense fallback={<div className="dsu-wait" />}><Under controls={controls} turned={deep === 'turned'} page={restore(decodeShareState(left.current.link), lang)} words={left.current.words} onBack={() => move(false)} /></Suspense>
}
