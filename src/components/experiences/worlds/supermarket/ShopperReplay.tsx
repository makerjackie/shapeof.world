import { useMemo } from 'react'
import { Tabs } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { clock, exampleShopper, type Visit } from './model'
import type { MarketSession, Milestone, ReplayVisit } from './tour'

export const ticketNumber = (id: number) => '#' + String(id + 1).padStart(3, '0')

/** One visit tells a concrete story. The table below the replay keeps the
 * all-customer averages separate from the example on the two buttons. */
export function ShopperReplay({
  session: v,
  replay,
  selected,
}: {
  session: MarketSession
  replay: ReplayVisit
  selected?: number
}) {
  const tx = useExperienceI18n()
  const id = useMemo(() => selected ?? exampleShopper(v.base.day, v.work.day), [selected, v.base.day, v.work.day])
  if (id < 0) return null
  const a = v.base.day.visits[id],
    b = v.work.day.visits[id]
  const live = selected !== undefined
  const here = v.original ? a : b
  const lane = (visit: Visit) =>
    visit.lane === -1 ? tx('放弃结账') : Math.round(visit.start - visit.join) + ' ' + tx('秒')
  const shelf = (visit: Visit) => (visit.got ? tx('拿到奶') : tx('柜里没奶'))
  function pair(at: Milestone, label: string, result: (visit: Visit) => string) {
    const active = live && (at === 'shelf' ? v.t >= here.pick && v.t < here.join : v.t >= here.join)
    return (
      <div className="sm-setting">
        <span>{label}</span>
        <Tabs
          label={label}
          value={active ? (v.original ? 'A' : 'B') : ''}
          tabs={[
            { id: 'A', label: 'A · ' + result(a) },
            { id: 'B', label: 'B · ' + result(b) },
          ]}
          onChange={(which) => replay(id, at, which === 'A')}
        />
      </div>
    )
  }
  return (
    <div className={'sm-replay' + (live ? ' is-live' : '')}>
      {!live && (
        <h3>
          {ticketNumber(id)} · {tx('同一位顾客的两次购物')}
        </h3>
      )}
      <p>
        {live
          ? clock(a.basket.entry) + ' ' + tx('到店') + ' · ' + (a.basket.dry + Number(a.basket.milk)) + ' ' + tx('件')
          : tx('点选 A 或 B，回到这位顾客做选择的那一刻。路线不同，到达时间也会变。')}
      </p>
      {a.basket.milk && pair('shelf', tx('到鲜奶柜'), shelf)}
      {pair('line', tx('结账等候'), lane)}
    </div>
  )
}
