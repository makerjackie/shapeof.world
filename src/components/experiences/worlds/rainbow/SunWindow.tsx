import { ArrowCounterClockwise, Sun } from '@phosphor-icons/react'
import { Card, Slider, Tool } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { LONG_NM, SHORT_NM, MAX_SUN, START_SUN, sighting } from './observation'

export type Observation = 'gesture' | 'demo' | 'shared' | null

/** When the window cuts a band, show the same two samples in the same
 * order on the card, so that swapping their heights is visible without hue. */
export function SunWindow({ sun, observed, change, reset }: {
  sun: number
  observed: Observation
  change: (degrees: number) => void
  reset: () => void
}) {
  const tx = useExperienceI18n()
  const { band, crossing, order, between } = sighting(sun)
  const name = order === 1 ? tx('主虹') : tx('副虹')
  const direction = band.offset > 0 ? tx('在窗线上方') : tx('在窗线下方')
  const distance = Math.abs(band.offset)
  const title = crossing ? (order === 1 ? tx('主虹穿过窗线') : tx('副虹穿过窗线'))
    : band.high < 0 ? tx('两处标记都在地平线下')
    : [name, direction, distance < 0.05 ? '< 0.1°' : distance.toFixed(1) + '°'].join(' ')
  const meaning = crossing
    ? order === 1 ? tx('水滴把阳光分成连续色带，长波在上。') : tx('多一次内反射，短波的方块移到上方。')
    : between ? tx('升高太阳看副虹，降低太阳看主虹。')
    : band.offset > 0 ? tx('升高太阳，让这段色带下移。') : tx('降低太阳，让这段色带升回窗线。')
  const readout = sun.toFixed(1) + '°'
  return (
    <>
      {observed && (
        <Card title={title}>
          <div className="rb-samples" aria-live="polite" aria-atomic="true">
            <span>□ {SHORT_NM} nm <b>{band.short.toFixed(1)}°</b></span>
            <span>○ {LONG_NM} nm <b>{band.long.toFixed(1)}°</b></span>
          </div>
          <p>{meaning}</p>
        </Card>
      )}
      <div className="wk-transport rb-sun" data-experience-overlay="true" data-observation={observed ?? 'ready'}>
        <div className="wk-glass">
          <Sun aria-hidden="true" />
          <span>{tx('太阳高度')}</span>
          <Slider label={tx('太阳高度')} value={sun} max={MAX_SUN} step={0.1} onChange={change}
            readout={observed ? readout + ' · ' + title : readout} />
          <output>{readout}</output>
          <Tool icon={ArrowCounterClockwise} label={tx('重试，太阳回到') + ' ' + START_SUN + '°'} onClick={reset} />
        </div>
      </div>
    </>
  )
}
