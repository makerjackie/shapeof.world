import { ChartBar, ArrowCounterClockwise } from '@phosphor-icons/react'
import { Action, Card } from '~/components/experiences/world-kit'
import { DECISION, MARKED, type Run } from '~/lib/elevator-dispatch'
import { change, type Method } from './model'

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

export function comparison({ run, baseline, en }: Props) {
  const { worst, best, sooner, later } = change(run, baseline)
  const first = run.floor ?? run.auto
  const helped = run.people.find(p => p.from === first && p.car === 1 && p.board > DECISION)
  const gain = helped && baseline.people[helped.id].wait - helped.wait
  const same = !sooner && !later
  if (same) return en ? 'Every passenger waited exactly as long as with nearest pickup.' : '每个人的等待都和就近派梯相同。'
  const upside = helped && gain && gain > 0 ? { person: helped, diff: -gain } : best
  const a = upside.person.from, b = worst.person.from
  const good = en ? `A rider on floor ${a} saves ${-upside.diff} s` : `${a} 层有人少等 ${-upside.diff} 秒`
  const bad = en ? `a rider on floor ${b} waits ${worst.diff} s longer` : `${b} 层有人多等 ${worst.diff} 秒`
  if (sooner && later) return en ? good + ', but ' + bad + '.' : good + '，' + bad + '。'
  if (sooner) return en ? good + '. Nobody waits longer.' : good + '，没人多等。'
  return en ? 'No one saves time, and ' + bad + '.' : '没人更快上车，' + bad + '。'
}

/** Describe what has actually happened so far. Do not reveal a future boarding time. */
export function rideStory({ run, baseline, en }: Props, t: number) {
  const first = run.floor ?? run.auto
  const person = run.people[MARKED]
  const base = baseline.people[MARKED]
  const picked = run.people.find(p => p.from === first && p.car === 1 && p.board >= DECISION)
  const displaced = baseline.people.find(p => p.car === 1 && p.from === baseline.auto && p.board >= DECISION)
  if (t < DECISION) return en ? 'Watch A leave the lobby full.' : '留意满载离开大堂的 A 梯。'
  if (t < person.board) {
    if (first !== baseline.auto && displaced && t >= displaced.board) {
      return en ? `B went to floor ${first}. The rider on floor ${displaced.from} would already be aboard with nearest pickup.`
        : `B 梯先去 ${first} 层。按就近方案，${displaced.from} 层那位乘客这时已经上车了。`
    }
    if (picked && t >= picked.board) return en ? 'B has picked up its first group. Mina is still waiting.'
      : 'B 梯接到了人，小满还在大堂等。'
    return en ? `B is heading to floor ${first}. Watch the yellow marker on floor 1.`
      : `B 梯正赶往 ${first} 层。留意 1 层的黄色标记。`
  }
  const saved = base.wait - person.wait
  if (t < person.exit) {
    if (!saved) return en ? 'Mina boarded at the same time as with nearest pickup. How about the others?'
      : '小满和就近方案同时上车。其他人呢？'
    return en ? `Mina boards ${Math.abs(saved)} s ${saved > 0 ? 'sooner' : 'later'} than with nearest pickup. Who else was affected?`
      : `比起就近派梯，小满${saved > 0 ? '少' : '多'}等了 ${Math.abs(saved)} 秒。还有谁受影响？`
  }
  return en ? 'Mina has arrived. Finish the rush to include everyone still waiting.'
    : '小满到了。等最后一个人到站，才能算清全楼的等待。'
}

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
  const { later, sooner, worst } = change(run, baseline)
  const { stats, people } = run
  const rider = people[MARKED]
  const scale = Math.max(...stats.histogram, ...baseline.stats.histogram, 1)
  return <Card kicker={en ? 'All trips complete' : '全部到站'} title={en ? 'Who waited longer?' : '谁多等了？'}
    onClose={close} closeLabel={en ? 'Close breakdown' : '收起分布'}>
    <p>{en ? `${people.length} people · ${sooner} sooner · ${later} later · ${stats.unboarded} unboarded`
      : `共 ${people.length} 人 · ${sooner} 人少等 · ${later} 人多等 · ${stats.unboarded} 人未上车`}</p>
    {later > 0 && <p>{en
      ? `Biggest delay · Floor ${worst.person.from} → ${worst.person.to}. This rider waited ${worst.person.wait} s instead of ${baseline.people[worst.person.id].wait} s.`
      : `多等最久的一位从 ${worst.person.from} 层去 ${worst.person.to} 层，等待从 ${baseline.people[worst.person.id].wait} 秒变成 ${worst.person.wait} 秒。`}</p>}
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
    <p>{en ? `P90 · ${baseline.stats.p90} → ${stats.p90} s. At least 90% boarded within ${stats.p90} s.`
      : `P90 · ${baseline.stats.p90} → ${stats.p90} 秒。本次至少九成人在 ${stats.p90} 秒内上车。`}</p>
    <p>{en ? `Mina waited ${rider.wait} s and rode for ${rider.exit - rider.board} s. Only the wait counts. Initial riders are included.`
      : `小满等了 ${rider.wait} 秒，乘梯 ${rider.exit - rider.board} 秒。只统计上车前的等待，含开场已在梯内的人。`}</p>
    <p>{en ? `Synthetic rush #${run.seed}. Four per lift, 2 s per floor, 4 s for doors and boarding. Priority after 30 s. Diagram not to scale.`
      : `教学客流 #${run.seed}。限乘 4 人，每层 2 秒，开关门和上下客共 4 秒，等满 30 秒优先。画面为示意。`}</p>
  </Card>
}
