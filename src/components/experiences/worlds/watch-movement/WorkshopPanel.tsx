import type { ReactNode } from 'react'
import { ArrowCounterClockwise, ArrowRight, CaretDoubleLeft, CaretDoubleRight, CaretLeft, CaretRight, MagnifyingGlass, Pause, Play, Wrench } from '@phosphor-icons/react'
import { useAudioTransport, Action, Card, Transport, WorldTitle } from '~/components/experiences/world-kit'
import { useExperienceI18n } from '~/i18n/experience'
import { elapsedOnDial, INSPECT, type Suspect, type Trial } from './challenge'
import type { Mark } from './content'
import { BALANCE, crossing, DEFAULT_SETTINGS, FORK, RESERVE_HOURS, wheel, type WatchState } from './model'
import { sourceOf, STOP, type Press } from './repair'
import { progress, slowdown } from './slowmo'
import type { Workshop } from './useWorkshop'

const names: Record<Suspect, string> = {
  barrel: '发条盒', center: '中心轮', third: '三轮', fourth: '四轮', escape: '擒纵轮', fork: '擒纵叉', balance: '摆轮',
}
const clues: Record<Suspect, string> = {
  barrel: '发条还紧着。后面卡住，它也转不了。',
  center: '发条盒推着它转，它再去推下一个轮子。',
  third: '中心轮推它，它再推下一个。沿着边上的齿往下找。',
  fourth: '秒针就插在它的轴上。是什么顶住了它的齿？',
  escape: '它在等前一个轮子推它。看看两个轮子碰在一起的地方。',
  fork: '叉子要等轮子推它一把，才能再去推摆轮。',
  balance: '它在等小叉子推它。顺着叉子往回找。',
}
// Each clue leads a single mesh closer, whether tracing from the spring or from the balance.
const toward: Record<Exclude<Suspect, 'fourth'>, Suspect> = {
  barrel: 'center', center: 'third', third: 'fourth', escape: 'fourth', fork: 'escape', balance: 'fork',
}
const centers: Record<Suspect, Mark> = {
  barrel: { piece: 'barrel', part: 'barrel', at: [wheel('barrel').x, wheel('barrel').y + 2.6, 1.1] },
  center: { piece: 'train', part: 'center', at: [1.75, -.85, 1.5] },
  third: { piece: 'train', part: 'third', at: [wheel('third').x - 1.3, wheel('third').y + 1.2, 1] },
  fourth: { piece: 'train', part: 'fourth', at: [wheel('fourth').x, wheel('fourth').y, 1.4] },
  escape: { piece: 'escape', part: 'escape', at: [wheel('escape').x, wheel('escape').y - 1.2, 1.9] },
  fork: { piece: 'fork', part: 'fork', at: [FORK[0] + .7, FORK[1] - .2, 1.9] },
  balance: { piece: 'balance', part: 'balance', at: [BALANCE[0] + 2.7, BALANCE[1] + 1.3, 3] },
}
const dial: Mark[] = [
  { piece: 'crown', part: 'crown', at: [20.5, 0, 1.2], name: '向上搓表冠', always: true },
  { piece: 'hands', part: 'secondHand', at: [0, -3.1, -2.8], turns: true, name: '检查小秒针' },
]
const proof: Mark[] = [
  { piece: 'fork', part: 'fork', at: [...FORK, 1.9], name: '近看叉子' },
  { piece: 'hands', part: 'secondHand', at: [0, -3.8, -2.8], turns: true, name: '看表盘' },
]
const pin: Mark[] = [{ piece: 'train', part: 'stop', at: STOP, name: '拔掉小钉', always: true }]

export function trialMarks(t: Trial): Mark[] | undefined {
  if (t.view === 'dial') return dial
  if (t.view === 'proof') return proof
  if (t.view === 'contact') return undefined
  if (t.view !== 'train' || t.open < .8 || t.outcome) return []
  if (t.selected === 'fourth') return pin
  const prev = t.selected && sourceOf(t.selected)
  return INSPECT.map(id => ({ ...centers[id], name: names[id],
    always: t.selected ? id === t.selected || id === prev : id === 'barrel' || id === 'balance',
  }))
}

export function tapMark(w: Workshop, m: Mark, point?: Press) {
  const t = w.trial
  if (t?.view === 'dial') return m.part === 'crown' ? w.windCrown() : w.find()
  if (t?.view === 'proof') return m.part === 'fork' ? w.contact() : w.look('face')
  if (t?.view === 'contact') return w.step(0)
  if (m.part === 'stop') return w.pick('stop', point)
  const hit = INSPECT.find(id => id === m.part)
  if (hit) w.pick(hit, point)
}

type Stride = -2 | -1 | 0 | 1 | 2
/** At a landing, two beats are a whole tooth. A single beat shows the other stone. */
export function LockControls({ state, move }: { state: WatchState; move: (by: Stride) => void }) {
  const tx = useExperienceI18n()
  const { beat } = crossing(state, DEFAULT_SETTINGS)
  const key = (n: Stride, label: string, icon: typeof CaretLeft) => {
    const Icon = icon
    return <button type="button" className="wk-round" title={label} aria-label={label} disabled={beat + n < 0} onClick={() => move(n)}><Icon /></button>
  }
  return <div className="wm-lock" role="group" aria-label={tx('逐齿观察')} onKeyDown={e => {
    if (e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
    e.preventDefault(); e.stopPropagation()
    move(e.key === 'ArrowLeft' ? e.shiftKey ? -2 : -1 : e.shiftKey ? 2 : 1)
  }}>
    {key(-2, tx('上一齿'), CaretDoubleLeft)}
    {key(-1, tx('上一拍'), CaretLeft)}
    <button type="button" title={tx('停住细看')} onClick={() => move(0)}>{tx('定格')}</button>
    {key(1, tx('下一拍'), CaretRight)}
    {key(2, tx('下一齿'), CaretDoubleRight)}
  </div>
}

const verbs = { unlock: '放开', impulse: '推一把', drop: '齿落下', lock: '挡住了', swing: '来回荡' } as const
function Reading({ state, locked, outcome }: { state: WatchState; locked?: boolean; outcome: Trial['outcome'] }) {
  const tx = useExperienceI18n()
  const { beat, stage } = crossing(state, DEFAULT_SETTINGS)
  const seconds = elapsedOnDial(state)
  return <div className="wm-meter" data-repair={outcome} data-beat={beat}>
    <span className="wm-ticks" aria-hidden="true">{Array.from({ length: 8 }, (_, i) =>
      <i key={i} data-lit={!state.jammed && i === beat % 8 || undefined} />)}</span>
    <span>{locked ? tx('挡住了') : state.jammed ? tx('停住') : tx(verbs[stage])}</span>
    <strong>{tx('秒针')} +{Math.max(0, seconds).toFixed(2)} s</strong>
  </div>
}

export function WorkshopPanel({ work: w, trial: t, state: s, more }: { work: Workshop; trial: Trial; state: WatchState; more: ReactNode }) {
  const syncAudio = useAudioTransport(t.playing, t.view)
  const tx = useExperienceI18n()
  const status = t.outcome === 'demo' ? tx('示范') : t.outcome === 'shared' ? tx('分享的瞬间') : tx('亲手修好')
  const stored = tx('发条还能走') + ' ' + (s.reserve * RESERVE_HOURS).toFixed(1) + ' ' + tx('小时')
  if (t.view === 'dial') return (
    <WorldTitle opening className="wm-intro" kicker={stored} title={tx('秒针怎么停了？')}
      text={tx(t.wound ? '发条卷得更紧了，秒针还在原处。打开后盖，看看哪里卡住了。' : '发条还有力气。再上点弦，或打开后盖找找哪里卡住了。')}>
      <Action outline icon={Wrench} onClick={w.find}>{tx('打开后盖')}</Action>
    </WorldTitle>
  )
  if (t.view === 'contact') {
    return <>
      <WorldTitle className="wm-work" kicker={status} title={tx('响两声，走过一个齿')}
        text={tx('叉子放行一次，秒针走一步。点双箭头，蓝点走过一齿，秒针走过 0.25 秒。')}
        more={<Reading state={s} outcome={t.outcome} locked={t.locked} />}>
        <LockControls state={s} move={w.step} />
        {more}
      </WorldTitle>
      <Transport label={tx('一滴一答的进度')} value={progress(s)} start={tx('滴')} end={tx('答')}
        readout={w.trial?.playing ? tx('放慢') + ' ' + slowdown(s).toLocaleString('en-US') + '×' : tx('暂停')}
        playing={t.playing} onPlay={w.play} playLabel={tx(t.playing ? '暂停' : '慢放')} onChange={w.scrub} />
    </>
  }
  if (t.outcome && !s.jammed) {
    return <WorldTitle key={t.view} className="wm-work" kicker={status + ' · ' + tx('每秒 8 拍')}
      title={tx('秒针走了')}
      text={tx('拔掉卡在齿间的小钉，再拨一下摆轮。小叉子每放行一次，秒针就走一步。')}
      more={<Reading state={s} outcome={t.outcome} />}>
      <Action outline icon={MagnifyingGlass} onClick={w.contact}>{tx('停住细看')}</Action>
      <button type="button" className="wk-round" onClick={() => { syncAudio(); w.play() }} aria-label={tx(t.playing ? '暂停' : '播放')}>{t.playing ? <Pause /> : <Play />}</button>
      <button type="button" className="wm-text" onClick={w.retry} title={tx('再修一次')} aria-label={tx('再修一次')}><ArrowCounterClockwise /><span>{tx('再修一次')}</span></button>
    </WorldTitle>
  }
  const selected = t.selected
  const stopped = selected === 'fourth' ? stored + ' · ' + tx('秒针') + ' +0.00\u00a0s' : stored
  return <>
    {selected ? <div className="wm-clue" data-experience-overlay="true">
      <Card kicker={t.outcome ? tx('示范') : stopped} title={tx(names[selected])} onClose={t.outcome ? undefined : w.clearPick} closeLabel={tx('看全部齿轮')}>
        <span aria-live="polite">{tx(t.outcome ? '就是这颗小钉，顶住了轮子的齿。拔掉它，再拨一下摆轮。' : clues[selected])}</span>
        {selected !== 'fourth' && <Action outline icon={ArrowRight} onClick={() => w.pick(toward[selected])}>{tx('追到')}{' '}{tx(names[toward[selected]])}</Action>}
      </Card>
    </div> : <WorldTitle key="check" className="wm-work" kicker={stored}
      title={tx('力传到哪里了？')} text={tx('点点齿轮，看看谁推着谁。齿边多了什么？')} />}
    {!selected && <Transport label={tx('打开机芯')} value={t.open} start={tx('合上')} end={tx('拆开')}
      onChange={w.open} playing={w.opening} onPlay={w.uncover} playLabel={tx(w.opening ? '暂停' : t.open < .8 ? '打开后盖' : '合上')} />}
  </>
}
