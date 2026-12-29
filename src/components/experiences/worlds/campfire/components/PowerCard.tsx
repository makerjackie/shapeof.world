import { Card } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import type { Instruments } from '../measurements'

/** How strong the fire is, in kettles, with the last twenty seconds behind it. */
export function PowerCard({ data, onClose }: { data: Instruments | null; onClose(): void }) {
  const tx = useExperienceI18n(), rows = data?.series ?? [], end = rows.at(-1)?.time ?? 20
  const kw = rows.length ? rows.reduce((sum, r) => sum + r.chemicalKw, 0) / rows.length : undefined
  const max = Math.max(10, ...rows.map(r => r.chemicalKw))
  const path = rows.map((r, i) => (i ? 'L' : 'M') + ((r.time - end + 20) / 20 * 300).toFixed(1) + ' ' + (88 - r.chemicalKw / max * 80).toFixed(1)).join(' ')
  return <Card title={tx('约等于 {n} 个电水壶').replace('{n}', kw === undefined ? '…' : (kw / 2).toFixed(0))} onClose={onClose} closeLabel={tx('关闭')}>
    <svg className="cf-chart" viewBox="0 0 300 92" role="img" aria-label={tx('最近20秒放热曲线')}>
      <path d="M0 88H300" opacity=".3"/><path d={path}/>
    </svg>
    <p>{tx('火苗每跳一下，烧掉的气就多一点、少一点。')}</p>
    <details className="cf-details"><summary>{tx('功率怎么量的')}</summary>
      <p>{tx('累加每格燃料消耗，假定14 MJ/kg、密度353/T kg/m³。克数是等效可燃气，非木柴称重；水壶按2 kW。')}</p></details>
  </Card>
}
