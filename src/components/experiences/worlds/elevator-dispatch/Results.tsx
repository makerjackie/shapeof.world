import { ChartBar, ArrowCounterClockwise } from '@phosphor-icons/react'
import { Action, Card } from '~/components/experiences/world-kit'
import type { Run } from '~/lib/elevator-dispatch'
import type { Method } from './model'
import { detailStory } from './story'

export function planLabel(run: Run, method: Method, en: boolean) {
  const labels = en
    ? { hand: 'Chosen pickup', auto: 'Automatic', demo: 'Demo', mean: 'Lowest mean', oldest: 'Longest in line' }
    : { hand: '指定接人', auto: '自动派梯', demo: '示范', mean: '最低平均', oldest: '先接等最久的人' }
  return labels[method] + ' · B → ' + (run.floor ?? run.auto) + (en ? 'F' : ' 层')
}

function number(n: number) {
  return Number(n.toFixed(2)).toString()
}

function Delta({ diff, en }: { diff: number, en: boolean }) {
  return <span data-change={diff < 0 ? 'less' : diff > 0 ? 'more' : 'same'}>
    {diff === 0 ? (en ? 'Same' : '不变') : (diff < 0 ? '−' : '+') + number(Math.abs(diff)) + (en ? ' s' : ' 秒')}
  </span>
}

type Props = { run: Run, baseline: Run, en: boolean }

export function Results({ run, baseline, en, showDetails, retry }: Props & {
  showDetails: () => void, retry: () => void
}) {
  const a = baseline.stats, b = run.stats
  const unit = en ? ' s' : ' 秒'
  const rows = [
    [en ? 'Mina' : '小满', a.marked, b.marked],
    [en ? 'Mean' : '平均', a.mean, b.mean],
    [en ? 'Longest' : '最长', a.max, b.max],
  ] as const
  return <>
    <div className="ed-results" role="table" aria-label={en ? 'Waiting times' : '等待时间对比'}>
      <div role="row">
        {[en ? 'Wait' : '候梯', en ? 'Nearest' : '就近', en ? 'This run' : '本次', en ? 'Change' : '变化'].map(text =>
          <span role="columnheader" key={text}>{text}</span>)}
      </div>
      {rows.map(([name, before, after]) =>
        <div role="row" key={name}>
          <span role="rowheader">{name}</span><span role="cell">{number(before)}{unit}</span>
          <strong role="cell">{number(after)}{unit}</strong><span role="cell"><Delta diff={after - before} en={en}/></span>
        </div>)}
    </div>
    <div className="ed-actions">
      <Action outline icon={ArrowCounterClockwise} onClick={retry}>{en ? 'Try again' : '重派一次'}</Action>
      <Action icon={ChartBar} onClick={showDetails}>{en ? 'Breakdown' : '等待分布'}</Action>
    </div>
  </>
}

export function Details({ run, baseline, en, close }: Props & { close: () => void }) {
  const { stats } = run
  const text = detailStory({ run, baseline, en })
  const scale = Math.max(...stats.histogram, ...baseline.stats.histogram, 1)
  return <Card kicker={en ? 'All trips complete' : '全部到站'} title={en ? 'Who waited longer?' : '谁多等了？'}
    onClose={close} closeLabel={en ? 'Close breakdown' : '收起分布'}>
    <p>{text.counts}</p>
    {text.delay && <p>{text.delay}</p>}
    <div className="ed-hist">
      <p>{en ? 'Wait (s) · nearest / this run' : '等待秒数 · 就近人数 / 本次人数'}</p>
      {['0–9', '10–19', '20–29', '≥30'].map((bin, i) =>
        <div key={bin}>
          <span>{bin}</span>
          <div aria-hidden="true"><i style={{ width: 100 * baseline.stats.histogram[i] / scale + '%' }}/>
            <i style={{ width: 100 * stats.histogram[i] / scale + '%' }}/></div>
          <span>{baseline.stats.histogram[i]} / <b>{stats.histogram[i]}</b></span>
        </div>)}
    </div>
    <p>{text.p90}</p>
    <p>{text.rider}</p>
    <p>{text.rules}</p>
  </Card>
}
