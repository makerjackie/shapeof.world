import { ArrowCounterClockwise, ArrowsLeftRight, Pause, Play } from '@phosphor-icons/react'
import { Action, Card, Slider, Tabs, Tool } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { caseFrame, chosenWait, handoff, longestWait, minuteSecond, waits, wallClock, type CaseClock, type PickedWait } from './case-clock'
import { caseClock, reportReceipt, type Story } from './model'
import type { Update } from './Controls'

const names = {
  transit: '运输与接收', line: '等检验', process: '处理', review: '等核验', check: '核验',
  send: '电子传输', visible: '诊室已收到',
}

function delta(seconds: number) {
  return (seconds > 0 ? '+' : seconds < 0 ? '−' : '') + minuteSecond(Math.abs(seconds))
}

function Result({ state, retry }: { state: Story; retry: () => void }) {
  const tx = useExperienceI18n()
  const { arrivals, pick } = state
  const clock = caseClock(arrivals)
  const selected = chosenWait(clock, pick)
  const longest = longestWait(clock)
  const baseline = caseClock(48)
  const title = !longest.length ? tx('两处都没有排队')
    : longest.length === 2 ? tx('两段等待一样长')
    : longest[0] === 'line' ? tx('等检验更久') : tx('等核验更久')
  const choice = pick === 'demo' ? tx('示范') : tx('你的选择')
  const change = clock.total - baseline.total
  return (
    <Card kicker={choice + (selected ? ' · ' + tx(names[selected]) : '')}
      title={title + (longest.length ? ' · ' + minuteSecond(clock[longest[0]].seconds) : '')}
      onClose={retry} closeLabel={tx('同条件再试')}>
      <div className="hospital-answer" role="status" data-match={selected && longest.includes(selected) ? 'yes' : 'no'}>
        {arrivals !== 48 ? <>
          <strong>{wallClock(baseline.total)} → {wallClock(clock.total)} · {change > 0 ? '+' : ''}{change / 60} {tx('分钟')}</strong>
          <p>{tx('比 48 人/时，等检验 {a}，等核验 {b}。')
            .replace('{a}', delta(clock.line.seconds - baseline.line.seconds))
            .replace('{b}', delta(clock.review.seconds - baseline.review.seconds))}</p>
        </> : <p>{tx('08:33 到就能处理。08:39 出结果，08:40 核验。')}</p>}
        <p>{tx('假设每 5 分钟核验一批。')}</p>
      </div>
    </Card>
  )
}

// All three lanes share the same origin, seconds per pixel and playhead.
// Labels carry the state as text too. Only the two hatched intervals count.
function Lanes({ clock, s, update }: { clock: CaseClock; s: Story; update: Update }) {
  const tx = useExperienceI18n()
  const { phase, t, ahead } = caseFrame(clock, s.p, reportReceipt)
  const { transit, line, process, review, check, send, total } = clock
  const patient = t < handoff ? tx('去候诊') : t < send.start ? tx('候诊') : tx('回诊室')
  const sample = ahead ? tx('前有 {n} 份').replace('{n}', String(ahead)) : t < process.end ? tx(names[phase]) : tx('样本留存')
  const result = t < review.start ? tx('尚无结果') : tx(names[phase])
  const duration = phase === 'visible' ? tx('全程') + ' ' + minuteSecond(clock.total)
    : tx(names[phase]) + ' ' + minuteSecond(clock[phase].seconds)
  const readout = wallClock(t) + ' · ' + duration
  const band = (duration: number, style = '') =>
    <i className={style} style={{ width: (duration * 100 / total) + '%' }} />
  return (
    <>
      <div className="hospital-lanes" data-ahead={ahead}>
        <span>{tx('A17 患者')}</span>
        <div>{band(handoff)}{band(send.start - handoff, 'is-still')}{band(send.seconds)}</div>
        <span>{patient}</span>
        <span>{tx('A17 样本')}</span>
        <div>{band(transit.seconds, 'is-travel')}{band(line.seconds, 'is-wait')}
          {band(process.seconds)}{band(total - process.end, 'is-still')}</div>
        <span>{sample}</span>
        <span>{tx('A17 报告')}</span>
        <div>{band(review.start, 'is-empty')}{band(review.seconds, 'is-wait')}
          {band(check.seconds)}{band(send.seconds, 'is-travel')}</div>
        <span>{result}</span>
        <Slider label={tx('回看 A17 的时间线')} min={0} max={total} step={1} value={t}
          readout={[readout, patient, sample, result].join(' · ')}
          onChange={seconds => update({ p: seconds / total, running: false })} />
      </div>
      <div className="hospital-playhead">
        <Tool icon={s.running ? Pause : s.p >= 1 ? ArrowCounterClockwise : Play}
          label={tx(s.running ? '暂停' : s.p >= 1 ? '重播' : '继续播放')}
          onClick={() => update({ p: s.p >= 1 ? 0 : s.p, running: !s.running })} />
        <output data-phase={phase} aria-live="off">{readout}</output>
        <small>{tx('用时 · 分:秒')}</small>
      </div>
    </>
  )
}

export function CaseTimeline({ state: s, inspect, update }: {
  state: Story; inspect: (pick: PickedWait, arrivals?: number) => void; update: Update
}) {
  const tx = useExperienceI18n()
  const clock = caseClock(s.arrivals)
  const selected = chosenWait(clock, s.pick)
  return (
    <>
      {s.pick && <Result state={s} retry={() => inspect('')} />}
      <section className="hospital-clock wk-glass" data-experience-overlay="true" aria-label={tx('A17 模拟时间线')}
        data-rate={s.arrivals} data-choice={s.pick || 'pending'}>
        <div className="hospital-clock-head">
          <span>{tx('模拟')} · {s.arrivals} {tx('人/时')}</span>
          <span>{tx('诊室可见')} <b>{wallClock(clock.total)}</b></span>
        </div>
        <Lanes clock={clock} s={s} update={update} />
        <div className="hospital-pick">
          <Tabs label={tx('哪段等待更久？')} value={selected}
            tabs={waits.map(id => ({ id, label: tx(names[id]) + ' ' + minuteSecond(clock[id].seconds) }))}
            onChange={id => inspect(id)} />
          <Action outline icon={ArrowsLeftRight} onClick={() => inspect(s.pick, s.arrivals === 48 ? s.comparison : 48)}>
            {s.arrivals === 48 ? tx('改为 96 人/时').replace('96', String(s.comparison)) : tx('回到 48 人/时')}
          </Action>
        </div>
      </section>
    </>
  )
}
