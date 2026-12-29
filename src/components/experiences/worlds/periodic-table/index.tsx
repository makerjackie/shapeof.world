import { lazy, Suspense, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState } from '~/components/experiences/useShareableState'
import { useI18n } from '~/i18n'
import { readOption } from '~/lib/share-state'
import { WorldStage } from '~/components/experiences/world-kit'
import type { Gas } from './Desk'
import { opensAtBench } from './museum-entry'
import { PeriodicTable as Cabinet } from './PeriodicTable'

// The lamp bench is a side room; its code comes when somebody asks for a light.
const SpectrumLab = lazy(() => import('./SpectrumLab').then(m => ({ default: m.SpectrumLab })))

export function PeriodicTable({ controls }: { controls: ExperienceControls }) {
  const { locale } = useI18n()
  const incoming = useIncomingShareState()
  const capture = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('capture') === '1'
  const [bench, setBench] = useState(() => opensAtBench(readOption(incoming, 'step', ['table', 'tubes', 'scan', 'sign'] as const, ''), capture))
  /** The cabinet stays as it was left, with the same element still out, while the visitor is at the bench. */
  const [cabinet, setCabinet] = useState(!bench)
  const [gas, setGas] = useState<Gas>()
  const [wanted, setWanted] = useState<{ symbol: Gas }>()

  function browse(symbol?: Gas) {
    controls.registerInteraction()
    setWanted(symbol && { symbol })
    setCabinet(true)
    setBench(false)
  }
  function light(from?: Gas) {
    controls.registerInteraction()
    setWanted(undefined)
    setGas(from)
    setBench(true)
  }
  return <WorldStage id="periodic-table" controls={controls} label={locale === 'en' ? 'The periodic table' : '元素周期表'} shade="none">
    {cabinet && <Cabinet controls={controls} active={!bench} wanted={wanted} onSpectrum={light}/>}
    {bench && <Suspense fallback={<div className="sl-wait"/>}><SpectrumLab fresh={cabinet} from={gas} onBrowse={browse}/></Suspense>}
  </WorldStage>
}

export { PeriodicTable as worldRenderer }
