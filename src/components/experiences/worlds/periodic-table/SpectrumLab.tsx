import { useWorldCue } from '~/components/experiences/world-kit/feedback'
import { useRef, useState, type CSSProperties } from 'react'
import { ArrowCounterClockwise, ArrowLeft, Barcode, CircleHalf, GridNine, Lightbulb, Plug, Power, Shuffle, Star } from '@phosphor-icons/react'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, StepBar, Tool, Tools, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { encodeShareState } from '~/lib/share-state'
import { worldPath } from '~/lib/world-urls'
import { another, connect, gases, inspect, orders, restore, share, start, type Gas, type Round, type Stage } from './SpectrumModel'
import { SpectrumScope } from './SpectrumScope'
import { light, SpectrumSign } from './SpectrumSign'
import { useRelay } from './SpectrumSound'
import './styles/SpectrumLab.css'

/** A workbench behind the cabinet: an old sign has gone dark, and only the lines in its light say which gas it held. */
export function SpectrumLab({ onBrowse, fresh, from }: {
  /** Back to the cabinet, taking out `element` when one is named. */
  onBrowse: (element?: Gas) => void
  /** True for a visitor from the cabinet; otherwise the link in the address bar says where to begin. */
  fresh?: boolean
  /** The gas the visitor was holding. Its tube is already lit. */
  from?: Gas
}) {
  const { locale } = useI18n(), en = locale === 'en', say = (zh: string, english: string) => en ? english : zh
  const incoming = useIncomingShareState()
  const [round, update] = useState<Round>(() => {
    const order = Math.floor(Math.random() * orders.length)
    if (from) return { ...start(gases.indexOf(from), order), step: 'scan', slot: orders[order].indexOf(from) }
    return fresh ? start(0, order) : restore(incoming, order)
  })
  const { gas, rack, lit, target, comparison } = inspect(round)
  const { step, tried, slot, line } = round
  const cue = useWorldCue()
  const { play, stop } = useRelay()
  const lock = useRef(0)
  const [mono, setMono] = useState(false), [known, setKnown] = useState(!!from)
  const name = (of: Gas) => en ? { Ne: 'neon', He: 'helium', H: 'hydrogen' }[of] : { Ne: '氖', He: '氦', H: '氢' }[of]
  const letter = 'ABC'[slot]
  const why = lit && gas === 'Ne' ? say('通电的氖原子会发出许多条红光和橙光。叠在一起，就是霓虹灯的橙红色。', 'Powered neon atoms give off many red and orange lines. Together they make the red-orange of a neon sign.')
    : say('通电的原子只发出自己那几种颜色的光。看亮线，就能认出是谁。', 'Powered atoms give off only their own few colours. The lines tell you which atom it is.')
  const copy = lit ? why
    : tried ? say('亮线错开了，招牌没有亮。换一管试试。', 'The lines are out of place, so the sign stays dark. Try another tube.')
    : gas && known && !round.inspected ? say('这是' + name(gas) + '的光，拆开只有这几条线。拖动观察窗，和旧招牌的比一比。', `This is ${name(gas)}'s light, split into its few lines. Drag the window and compare it with the old sign.`)
    : gas ? say('拖动观察窗，四条线都对得上吗？', 'Drag the window. Do all four lines line up?')
    : say('旧招牌不亮了。三支灯管里，有一支和它原来的光一样。', 'The old sign has gone dark. One of these three tubes gives the same light it had.')
  const title = lit ? say('是' + name(target) + '，招牌亮了', `It was ${name(target)}`) : say('找回那盏灯', 'The lost light')
  useShareableState({ state: share(round), summary: copy })

  function reset(next: Round) {
    stop()
    setKnown(false)
    update(next)
  }
  function choose(index: number) {
    // Suppress contact bounce when tapping a power switch in quick succession.
    if (performance.now() < lock.current) return
    lock.current = performance.now() + 300
    setKnown(false)
    play(index === slot ? 'off' : 'test')
    update({ ...round, slot: index === slot ? -1 : index, tried: false, inspected: false,
      step: index === slot || step === 'tubes' ? 'tubes' : 'scan' })
  }
  function select(i: number) {
    if (gas) update({ ...round, step: lit ? 'sign' : 'scan', inspected: true, line: i })
    else update({ ...round, line: i })
  }
  function attempt() {
    if (!gas) return
    if (comparison?.match) {
      stop()
      cue('correct')
    } else play('open')
    update(connect(round))
  }

  // Choosing a tube or moving the slit counts immediately, so StepBar never has to replay that action.
  const chapters = [
    { id: 'tubes', label: say('试灯', 'Test'), icon: Lightbulb },
    { id: 'scan', label: say('比谱', 'Compare'), icon: Barcode },
    { id: 'sign', label: say('亮招牌', 'Light up'), icon: Star },
    { id: 'cabinet', label: say('展柜', 'Cabinet'), icon: GridNine },
  ] as const
  const steps: Step<Stage | 'cabinet'>[] = [
    { id: 'tubes', chapter: 'tubes', title: chapters[0].label,
      enter: () => reset(start(round.target, round.order)),
      show: () => update({ ...round, slot: 0 }) },
    { id: 'scan', chapter: 'scan', title: chapters[1].label,
      enter: () => {
        stop()
        update({ ...round, step: 'scan', slot: Math.max(0, slot), inspected: false, tried: false })
      },
      show: () => update({ ...round, line: comparison?.match ? 2 : comparison?.clearest ?? 0, inspected: true }) },
    { id: 'sign', chapter: 'sign', title: chapters[2].label,
      enter: () => {
        stop()
        update(connect({ ...round, slot: rack.indexOf(target) }))
      } },
    { id: 'cabinet', chapter: 'cabinet', title: say('回到展柜', 'Back to the cabinet'), enter: () => onBrowse() },
  ]
  const flame = worldPath('campfire', locale) + '?s=' + encodeShareState({ at: 'spectrum', nm: Number(inspect(round).reference[line].toFixed(1)) })
  return <>
    <div className="sl-night" data-mono={mono}>
      <button type="button" className="sl-back" onClick={() => onBrowse()}><ArrowLeft aria-hidden="true"/>
        {from ? say('回到' + name(from), `Back to ${name(from)}`) : say('回到展柜', 'Back to the cabinet')}</button>
      <div className="sl-bench" data-state={lit ? 'lit' : tried ? 'miss' : gas ? 'test' : 'ready'}>
        <div className="sl-copy"><WorldTitle key={lit ? 'lit' : step} title={title} text={copy}/></div>
        <SpectrumSign gas={lit ? gas : undefined}/>
        <div className="sl-rack">
          {rack.map((candidate, i) => {
            const active = slot === i, id = 'ABC'[i]
            return <button type="button" className="sl-tube" key={id}
              aria-label={(active ? say('关闭灯管 ', 'Switch off ') : say('点亮灯管 ', 'Test tube ')) + id}
              aria-pressed={active} onClick={() => choose(i)}
              style={active ? { '--sl-glow': light[candidate] } as CSSProperties : undefined}>
              <b>{id}</b><span className="sl-glass"><i/></span><Power aria-hidden="true"/>
            </button>
          })}
        </div>
        <SpectrumScope en={en} round={round} select={select}/>
        <div className="sl-controls" data-experience-overlay="true">
          {gas && !lit && !tried && <Action outline icon={Plug} onClick={attempt}>{say('把 ' + letter + ' 接上招牌', `Wire ${letter} into the sign`)}</Action>}
          {tried && !lit && <Action outline icon={ArrowCounterClockwise} onClick={() => reset(start(round.target, round.order))}>{say('重试', 'Try again')}</Action>}
          {lit && gas && <>
            <Action outline onClick={() => onBrowse(gas)}>{say('取出' + name(gas), `Take out ${name(gas)}`)}</Action>
            <Action outline icon={Shuffle} onClick={() => reset(another(round))}>{say('换一块招牌', 'Another sign')}</Action>
            <span className="sl-links"><a href={flame}>{say('看篝火的光', 'See a campfire’s light')}</a><a href={worldPath('rainbow', locale)}>{say('看阳光', 'See sunlight')}</a></span>
          </>}
        </div>
      </div>
    </div>
    <Tools><Tool icon={CircleHalf} label={say('去掉颜色，只看位置', 'Remove colour, compare positions')} pressed={mono} onClick={() => setMono(!mono)}/></Tools>
    <StepBar world="periodic-table" label={say('找回那盏灯', 'The lost light')} now={step} steps={steps} chapters={chapters}
      shown={step === 'tubes' ? !!gas : round.inspected}/>
  </>
}
