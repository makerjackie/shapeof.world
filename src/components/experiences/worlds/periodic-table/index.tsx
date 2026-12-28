import { lazy, Suspense, useEffect, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { readOption, readPattern } from '~/lib/share-state'
import { SpectrumLab } from './SpectrumLab'
import { cabinetFirst, rememberVisit } from './museum-entry'

// Keep the photos, element records and 118 tiles off the first experiment's critical path.
const Cabinet = lazy(() => import('./PeriodicTable').then(m => ({ default: m.PeriodicTable })))

export function PeriodicTable({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const incoming = useIncomingShareState()
  const entry = readOption(incoming, 'step', ['table', 'tubes', 'scan', 'sign'] as const, '')
  const capture = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('capture') === '1'
  const [cabinet, setCabinet] = useState(() => cabinetFirst(entry, capture))
  const [visitedCabinet, setVisitedCabinet] = useState(cabinet)
  const [candidate, setCandidate] = useState<'Ne'>()
  const [exhibit, setExhibit] = useState(() => !capture && entry === 'table'
    ? readPattern(incoming, 'el', /^[A-Z][a-z]?$/, '') || undefined : undefined)

  useEffect(() => {
    if (!capture) rememberVisit()
  }, [capture])

  function browse(element?: 'Ne') {
    controls.registerInteraction()
    setExhibit(element)
    setVisitedCabinet(true)
    setCabinet(true)
  }
  function compare(element?: 'Ne') {
    controls.registerInteraction()
    setExhibit(undefined)
    setCandidate(element)
    setCabinet(false)
  }
  return <>
    {visitedCabinet && <Suspense fallback={<p role="status">{tx('正在打开元素展柜…')}</p>}>
      <Cabinet controls={controls} active={cabinet} onSpectrum={compare} exhibit={exhibit}/>
    </Suspense>}
    {!cabinet && <SpectrumLab controls={controls} fresh={visitedCabinet} initialCandidate={candidate} onBrowse={browse}/>}
  </>
}

export { PeriodicTable as worldRenderer }
