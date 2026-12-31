import { useWorldCue } from '~/components/experiences/world-kit/feedback'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowCounterClockwise, ArrowRight, ArrowsSplit, CalendarBlank, Crosshair, Drop, HandPointing, Pause, Play, PuzzlePiece, UsersThree, Wind } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { usePausedAudio, Action, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { Readout } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { Chart } from './Chart'
import { days, growth, type Run } from './course'
import { places, type Control, type PlaceId, type Reading } from './places'
import { Scene } from './Scene'
import { receptors, type Receptor, type ShapeView } from './shapes'
import { useStage } from './useStage'
import { hurry } from './vessel'
import './styles/immune-battle.css'

const runs = ['first', 'second'] as const, views = ['virus', 'receptor'] as const
const createControl = (place: PlaceId, view: ShapeView): Control => ({ place, view, paused: false, pointer: null, pressed: false, later: null, node: null, vessel: null, airway: null, shapes: null, turn() {}, zoom() {}, tap() {}, still() {} })

export function ImmuneBattle({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState()
  // A shared link opens where the sender was.
  const [from] = useState(() => ({ place: readOption(incoming, 'place', ['', ...places] as const, ''), view: readOption(incoming, 'view', views, 'virus'), receptor: readOption(incoming, 'receptor', receptors, 'tax'), day: readNumber(incoming, 'day', 0, { min: 0, max: days }), run: readOption(incoming, 'run', runs, 'first') }))
  const control = useRef<Control>(null!); control.current ??= createControl(from.place || 'node', from.view)
  const stage = useRef<HTMLDivElement>(null)
  const [opening, setOpening] = useState(!from.place), [place, setPlace] = useState<PlaceId>(from.place || 'node'), [view, setView] = useState<ShapeView>(from.view), [receptor, setReceptor] = useState<Receptor>(from.receptor)
  const [reading, setReading] = useState<Reading | null>(null), [paused, setPaused] = useState(false), [playing, setPlaying] = useState(!from.day), [helpers, setHelpers] = useState(1)
  usePausedAudio(paused)
  useStage(stage, control)
  const { node, vessel, airway, shapes } = reading ?? {}
  useShareableState({ state: opening ? {} : { place, ...(place === 'shapes' ? view === 'virus' ? {} : { view, receptor } : {}), ...(place === 'days' && airway ? { day: Math.round(airway.day * 10) / 10, ...(airway.run === 'first' ? {} : { run: airway.run }) } : {}) } })

  // What was in the link is handed over as soon as the place is there.
  const handed = useRef(!from.place)
  useEffect(() => {
    if (handed.current || !reading) return
    handed.current = true
    if (from.place === 'node') control.current.node?.search()
    if (from.place === 'days' && control.current.airway) Object.assign(control.current.airway.state, { day: from.day, run: from.run, playing: !from.day })
    if (from.place === 'shapes') control.current.shapes?.pick(from.receptor)
  }, [reading, from])
  const go = (id: PlaceId) => {
    setOpening(false); setPlace(id); control.current.place = id
    if (id === 'node' && control.current.node?.state.phase === 'look') control.current.node.search()
    if (id === 'days' && place !== 'days') { setPlaying(true); control.current.later = () => Object.assign(control.current.airway!.state, { day: 0, run: 'first', playing: true }) }
  }
  const search = useCallback(() => { setOpening(false); control.current.node?.search() }, [])
  /** Starts the search again out of sight. */
  const restart = (run: Run) => { control.current.later = () => control.current.node?.begin(run, 'search') }
  const hold = () => { control.current.paused = !paused; setPaused(!paused) }
  const look = (id: ShapeView) => { setView(id); control.current.view = id }
  const cue = useWorldCue()
  const pick = (id: Receptor) => {
    if (id === 'flu' && id !== receptor) cue('correct')
    setReceptor(id)
    control.current.shapes?.pick(id)
  }
  const send = () => { const now = control.current.airway; if (now) { now.state.killers = 8; setHelpers(8) } }
  const again = () => { const now = control.current.airway; if (now) { now.state.killers = 1; setHelpers(1); control.current.later = () => now.reset() } }
  const day = (value: number) => { const now = control.current.airway; if (now) Object.assign(now.state, { day: value, playing: false }); setPlaying(false) }
  const play = () => { const now = control.current.airway; if (!now) return; if (now.state.day >= days) now.state.day = 0; now.state.playing = !playing; setPlaying(!playing) }
  useEffect(() => { if (place === 'days' && playing && (airway?.day ?? 0) >= days) setPlaying(false) }, [place, playing, airway?.day])
  const live = place === reading?.place ? place : null, many = (n: number) => Math.round(n).toLocaleString('en-US')

  return (
    <WorldStage id="immune-battle" label={tx('打赢一次流感')} controls={controls} shade={opening ? 'side' : 'ends'}>
      <div ref={stage} className="im-stage" data-phase={live === 'node' ? node?.phase : live ?? undefined}><Scene control={control} opening={opening} onRead={setReading} /></div>

      {opening && <WorldTitle opening title={tx('打赢一次流感')} text={tx('这种流感你还没得过，可身体里早就有细胞认得它。难的是找到它。')}><Action primary icon={ArrowRight} onClick={search}>{tx('去找它')}</Action></WorldTitle>}

      {!opening && live === 'node' && node && <>
        {node.phase === 'search' && (node.run === 'first'
          ? <WorldTitle title={tx('拿着碎片，一个个碰')} text={tx('绿点是流感病毒的碎片。每个 T 细胞只认一种形状，几千到上百万个里，才有一个认得它。')} />
          : <WorldTitle title={tx('同一种病毒又来了')} text={tx('这次不用从头找。金色的都认得它，随手一碰就中。')} />)}
        {node.phase === 'search' && <Readout rows={[[tx('碰过'), String(node.touched)]]} />}
        {node.phase === 'found' && <WorldTitle title={tx('就是它')} text={node.run === 'first' ? tx('你只碰了一百来个，是我们帮了忙。没有谁照着病毒把它造出来，它的形状是早就随机拼好的。') : tx('一下就找到了。它们早就准备好，马上就能分裂。')}><Action primary icon={ArrowsSplit} onClick={() => control.current.node?.divide()}>{tx('让它分裂')}</Action></WorldTitle>}
        {node.phase === 'divide' && <>
          <WorldTitle title={!node.end ? tx('一个变两个，两个变四个') : node.run === 'first' ? tx('从一个，到一支军队') : tx('第 3 天，仗就快打完了')}
            text={!node.end ? tx('大约每 9 小时翻一倍。它们全都认得同一种病毒。') : node.run === 'first' ? tx('一个星期，约 52 万个，全是它的后代。画面里只画了 4,096 个。') : tx('打完以后，大部分会死去，留下一小批记住它。疫苗做的就是这件事：不用先病一场，也能把它们养出来。')}>
            {node.end && (node.run === 'first' ? <Action primary icon={HandPointing} onClick={() => restart('second')}>{tx('同一种病毒再来一次')}</Action> : <Action primary icon={CalendarBlank} onClick={() => go('days')}>{tx('看整场仗')}</Action>)}
          </WorldTitle>
          <Readout rows={[[tx('认得它的'), many(node.army)]]} />
          <Transport label={tx('第几天')} value={node.day} min={node.run === 'first' ? growth.wakes : 1} max={node.run === 'first' ? growth.wakes + growth.takes : 3.5} step={0.01} onChange={value => { const now = control.current.node; if (now) { now.state.day = value; now.state.playing = false } }} readout={tx('第 {n} 天').replace('{n}', node.day.toFixed(1))} />
        </>}
      </>}

      {!opening && live === 'vessel' && vessel && <>
        <WorldTitle title={tx('刹车，再从缝里挤出去')} text={tx('最先赶来的是中性粒细胞。点一下血管壁，那里就会变黏，路过的白细胞便在那里停下，钻出去。')} />
        <Readout rows={[[tx('它正在'), { roll: tx('贴着壁滚'), stop: tx('停住摊开'), cross: tx('挤过缝隙'), out: tx('去找病毒') }[vessel.step]], [tx('时间'), vessel.step === 'roll' ? tx('真实速度') : tx('快进 {n} 倍').replace('{n}', String(hurry))]]} />
      </>}

      {!opening && live === 'airway' && airway && (airway.sick
        ? <WorldTitle title={tx('贴住几分钟，再松手')} text={helpers === 1 ? tx('点一个沾满病毒的细胞。金色的 T 细胞贴上去，留下一道“拆掉自己”的命令就走，那个细胞会自己散掉。') : tx('小鼠身上量过，一个 T 细胞一天只解决 2 到 16 个。所以要先变成一支军队。')}>{helpers === 1 && <Action icon={UsersThree} onClick={send}>{tx('多来几个')}</Action>}</WorldTitle>
        : <WorldTitle title={tx('这一片清干净了')} text={tx('病毒离开细胞就造不出新的。拆掉这些细胞，等于关掉它的工厂。底下的细胞会慢慢把空地补上。')}><Action icon={ArrowCounterClockwise} onClick={again}>{tx('再来一次')}</Action></WorldTitle>)}
      {!opening && live === 'airway' && airway && <Readout rows={[[tx('还在造病毒'), String(airway.sick)]]} />}

      {!opening && live === 'shapes' && shapes && <>
        <Tabs label={tx('看哪一处')} value={view} onChange={look} tabs={[{ id: 'virus', label: tx('抗体抓病毒') }, { id: 'receptor', label: tx('T 细胞认碎片') }]} />
        {view === 'virus' ? (shapes.released && shapes.bound > 60
          ? <WorldTitle title={tx('粘满了，就进不去')} text={tx('绿色的尖刺是病毒开门的钥匙。钥匙被抗体占住，它就贴不上你的细胞。')}><Action icon={ArrowCounterClockwise} onClick={() => control.current.shapes?.again()}>{tx('再来一次')}</Action></WorldTitle>
          : <WorldTitle title={tx('流感病毒长这样')} text={tx('一万个排成一列，才约 1 毫米。绿色尖刺用来抓住细胞，红色的用来脱身。都照实测的结构画。')}>{!shapes.released && <Action primary icon={ArrowRight} onClick={() => control.current.shapes?.release()}>{tx('放出抗体')}</Action>}</WorldTitle>)
          : <WorldTitle title={receptor === 'flu' ? tx('形状对上了') : tx('这一种对不上')} text={{ tax: tx('下面是 T 细胞的探头，上面托着一小段流感病毒（绿色）。这个探头认的是另一种病毒，碰一下就分开。'), eso: tx('这个探头认的是某些肿瘤细胞上的碎片。它不认流感。'), cmv: tx('这个探头认的是巨细胞病毒。也不认流感。'), flu: tx('严丝合缝，紧紧咬住。每个 T 细胞只带一种探头，所以才要一个个地找。') }[receptor]}>
            <div className="im-choice" role="group" aria-label={tx('换一个探头')}><span>{tx('换一个探头')}</span>{receptors.map((id, i) => <button key={id} type="button" aria-pressed={id === receptor} onClick={() => pick(id)}>{i + 1}</button>)}</div>
          </WorldTitle>}
      </>}

      {!opening && live === 'days' && airway && <>
        <Tabs label={tx('第几次遇到它')} value={airway.run} onChange={run => { control.current.later = () => Object.assign(control.current.airway!.state, { run, day: 0, playing: true }); setPlaying(true) }} tabs={[{ id: 'first', label: tx('第一次得') }, { id: 'second', label: tx('同一种再来') }]} />
        <WorldTitle {...story(airway.run, airway.day)} />
        <Chart run={airway.run} day={airway.day} onDay={day} />
        <Transport label={tx('第几天')} value={airway.day} min={0} max={days} step={0.01} onChange={day} playing={playing} onPlay={play} playLabel={playing ? tx('停下') : tx('播放')} readout={tx('第 {n} 天').replace('{n}', airway.day.toFixed(1))} />
      </>}

      <ModeBar label={tx('去哪里看')} value={opening ? ('' as PlaceId) : place} onChange={go} modes={[
        { id: 'vessel', label: tx('血管'), icon: Drop },
        { id: 'node', label: tx('淋巴结'), icon: Crosshair },
        { id: 'airway', label: tx('气道'), icon: Wind },
        { id: 'shapes', label: tx('形状'), icon: PuzzlePiece },
        { id: 'days', label: tx('十四天'), icon: CalendarBlank },
      ]} />
      <Hint>{live === 'node' && node?.phase === 'search' ? tx('移动鼠标或手指，带着它走') : tx('拖动旋转 · 滚轮或双指放大')}</Hint>
      <Tools>
        <Tool icon={paused ? Play : Pause} label={paused ? tx('继续') : tx('定格')} onClick={hold} />
        {live === 'node' && !opening && node?.phase !== 'search' && <Tool icon={ArrowCounterClockwise} label={tx('从头再找')} onClick={() => restart('first')} />}
      </Tools>
    </WorldStage>
  )

  /** What is going on, by the day. */
  function story(run: Run, day: number) {
    if (run === 'second') return day < 1 ? { title: tx('同一种流感又来了'), text: tx('这次抗体早就在，记得它的 T 细胞也早就在。') }
      : day < 3 ? { title: tx('还没难受，就快结束了'), text: tx('病毒刚要多起来，就被认了出来。') }
        : { title: tx('得过，就不怕它'), text: tx('可流感病毒一直在变样子，换了一身尖刺再来，身体又得重新认。所以流感疫苗要年年更新。') }
    return day < 1 ? { title: tx('还什么都没感觉到'), text: tx('病毒落进气道，钻进细胞。约 6 小时后，第一批新病毒就放出来了。') }
      : day < 3.5 ? { title: tx('最难受的两天'), text: tx('发烧、浑身酸痛，大多不是病毒干的，是身体自己拉响的警报。') }
        : day < 6 ? { title: tx('先压住，等援军'), text: tx('警报让没感染的细胞关紧门，病毒开始变少。能认出它的 T 细胞，还在淋巴结里分裂。') }
          : day < 9.5 ? { title: tx('援军到了'), text: tx('金色的 T 细胞赶到气道，把还在造病毒的细胞一个个拆掉。') }
            : { title: tx('打赢了，也记住了'), text: tx('大部分 T 细胞会死去，留下一小批。抗体还在变多。空出来的地方先铺上一层矮细胞，绒毛要再等几个星期。') }
  }
}
