import { useMemo, type PointerEvent } from 'react'
import { useExperienceI18n } from '~/i18n/experience'
import { at, course, days, growth, trace, type Day, type Run } from './course'
import { clamp } from './math'

/** Each line runs from its lowest to its highest; virus and T cells by factors of ten, because they span so many. */
const lines = [
  { id: 'virus', of: (d: Day, most: number) => clamp(1 - Math.log10(most / Math.max(d.virus, 1e-9)) / -Math.log10(trace)) },
  { id: 'fever', of: (d: Day) => clamp((d.fever - 36.6) / 2.4) },
  { id: 'cells', of: (d: Day) => clamp(Math.log2(Math.max(1, d.army)) / growth.divisions) },
  { id: 'antibodies', of: (d: Day) => d.antibodies },
] as const
const wide = 560, tall = 118

/** The whole fight on one sheet; touch it to go to a day. */
export function Chart({ run, day, onDay }: { run: Run; day: number; onDay: (day: number) => void }) {
  const tx = useExperienceI18n()
  const { list, paths, most } = useMemo(() => {
    const list = course(run), most = course('first').reduce((top, d) => Math.max(top, d.virus), 0)
    return { list, most, paths: lines.map(line => list.filter((_, i) => i % 2 === 0).map((d, i) => `${i ? 'L' : 'M'}${(d.day / days * wide).toFixed(1)} ${(tall - 4 - line.of(d, most) * (tall - 12)).toFixed(1)}`).join('')) }
  }, [run])
  const now = at(list, day), names = { virus: tx('病毒'), fever: `${tx('体温')} ${now.fever.toFixed(1)}°C`, cells: tx('T 细胞'), antibodies: tx('抗体') }
  const pick = (event: PointerEvent<SVGSVGElement>) => { if (event.type === 'pointerdown') event.currentTarget.setPointerCapture(event.pointerId); else if (!event.buttons) return; const box = event.currentTarget.getBoundingClientRect(); onDay(clamp((event.clientX - box.left) / box.width) * days) }
  return (
    <figure className="im-course" data-experience-overlay="true">
      <figcaption>{lines.map(({ id }) => <span key={id} data-line={id}>{names[id]}</span>)}</figcaption>
      <svg viewBox={`0 0 ${wide} ${tall}`} preserveAspectRatio="none" onPointerDown={pick} onPointerMove={pick} aria-hidden="true">
        {Array.from({ length: days / 2 - 1 }, (_, i) => <line key={i} x1={(i + 1) * 2 / days * wide} x2={(i + 1) * 2 / days * wide} y1={0} y2={tall} />)}
        {lines.map(({ id }, i) => <path key={id} data-line={id} d={paths[i]} />)}
        <line className="is-now" x1={day / days * wide} x2={day / days * wide} y1={0} y2={tall} />
      </svg>
      {lines.map(({ id, of }) => <i key={id} data-line={id} style={{ left: `${day / days * 100}%`, top: `calc(100% - ${(4 + of(now, most) * (tall - 12)) / tall} * var(--im-tall))` }} />)}
    </figure>
  )
}
