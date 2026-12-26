import { Slider, Tabs } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import type { Director, View } from './director'
import { clock, minuteAt, TARGET, TASKS, type Plan } from './model'

export const WORK = { bags: '行李', clean: '清洁', fuel: '加油' }

export function Dispatch({ director, view, schedule }: { director: Director; view: View; schedule: Plan }) {
  const tx = useExperienceI18n()
  const p = schedule
  const until = minuteAt('delay', view.u, p)
  const paths: [string, number, number, boolean][] = [
    [tx('清洁'), p.deplane, p.clean, view.task === 'clean'],
    [tx('配餐'), 4, p.catering, false],
    [tx('加油'), 10, p.fuel, view.task === 'fuel'],
    [tx('登机至撤桥'), p.boarding, p.closed, p.last !== 'bags'],
    [tx('行李转运与装载'), 13, p.bags, view.task === 'bags' || p.last !== 'cabin'],
  ]
  const pct = (m: number) => (100 * m / 64).toFixed(2) + '%'
  const delay = '+' + view.delay + ' ' + tx('分钟')
  return <div className="airport-dispatch">
    <Tabs label={tx('延误环节')} tabs={TASKS.map(id => ({ id, label: tx(WORK[id]) }))}
      value={view.task} onChange={task => director.change({ task })} />
    <div className="airport-adjust">
      <Slider label={tx('晚几分钟')} min={0} max={20} step={1} value={view.delay} readout={delay}
        onChange={n => director.change({ delay: n })} />
      <output>{delay}</output>
    </div>
    <div className="airport-lines">
      {paths.map(([name, start, end, active]) => <div key={name} data-highlight={active || undefined}>
        <span>{name}</span>
        <span className="airport-track" aria-hidden="true">
          <i style={{ left: pct(start), width: pct(end - start) }} />
          <b style={{ left: pct(TARGET) }} />
          <em style={{ left: pct(until) }} />
        </span>
        <time>{clock(end)}</time>
      </div>)}
    </div>
    <div className="airport-milestones">
      <span>{tx('客舱')} <time>{clock(p.closed)}</time></span>
      <span>{tx('货舱')} <time>{clock(p.bags)}</time></span>
      <span>{tx('计划')} <time>{clock(TARGET)}</time></span>
    </div>
    <div className="airport-result" aria-live="polite">
      <span>{tx('推出')}<strong>{clock(p.push)}</strong></span>
      <span>{tx('吸收')}<strong>{p.absorbed} {tx('分钟')}</strong></span>
      <span>{tx('推出延误')}<strong>{p.push - TARGET} {tx('分钟')}</strong></span>
      <span>{tx('后续航班')}<strong>{p.next ? '+' + p.next + ' ' + tx('分钟') : tx('准点')}</strong></span>
    </div>
  </div>
}

export function Outcome({ p, queue = false }: { p: Plan; queue?: boolean }) {
  const tx = useExperienceI18n()
  const delta = (n: number) => n === 0 ? tx('准点') : '+' + n + ' ' + tx('分钟')
  return <div className="airport-outcome" aria-live="polite">
    <div><span>{tx('推出')}</span><strong>{clock(p.push)}</strong><span>{delta(p.push - TARGET)}</span></div>
    {queue && <div><span>{tx('额外等待')}</span><strong>{p.blocked} {tx('分钟')}</strong></div>}
    <div><span>{tx('起飞')}</span><strong>{clock(p.takeoff)}</strong><span>{delta(p.slip)}</span></div>
    {!queue && <div><span>{tx('下一班')}</span><strong>{delta(p.next)}</strong></div>}
  </div>
}
