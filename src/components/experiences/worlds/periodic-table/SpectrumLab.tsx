import { useRef, useState, type CSSProperties } from 'react'
import { ArrowCounterClockwise, Barcode, GridNine, Lightbulb, Plug, Power, Shuffle, Star } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, StepBar, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { encodeShareState, readOption } from '~/lib/share-state'
import { worldPath } from '~/lib/world-urls'
import { another, connect, inspect, orders, restore, share, start, type Round, type Stage } from './SpectrumModel'
import { SpectrumScope } from './SpectrumScope'
import { light, SpectrumSign } from './SpectrumSign'
import { useRelay } from './SpectrumSound'
import './styles/SpectrumLab.css'

export function SpectrumLab({ controls, onBrowse, fresh, initialCandidate }: {
  controls: ExperienceControls
  onBrowse: (element?: 'Ne') => void
  fresh?: boolean
  initialCandidate?: 'Ne'
}) {
  const { locale } = useI18n()
  const en = locale === 'en'
  const incoming = useIncomingShareState()
  const [round, update] = useState<Round>(() => {
    const order = Math.floor(Math.random() * orders.length)
    if (initialCandidate) return { ...start(0, order), step: 'scan', slot: orders[order].indexOf(initialCandidate) }
    return fresh ? start(0, order) : restore(incoming, order)
  })
  const { gas, rack, lit, target, reference, comparison } = inspect(round)
  const { step, tried, slot, line } = round
  const { play, stop } = useRelay()
  const [via, setVia] = useState<'ready' | 'demo' | 'player' | 'link'>(() =>
    initialCandidate ? 'player' : !fresh && readOption(incoming, 'step', ['tubes', 'scan', 'sign'] as const, '') ? 'link' : 'ready')
  const demo = via === 'demo'
  const lock = useRef(0)
  const [mono, setMono] = useState(false)
  const label = en ? 'The lost light' : '找回那盏灯'
  const name = en ? { Ne: 'Neon', He: 'Helium', H: 'Hydrogen' } : { Ne: '氖', He: '氦', H: '氢' }
  const identity = gas ? name[gas] + ' · ' + gas : ''
  const copy = lit
    ? (en ? name[target] + ' lights the sign. All four lines match.' : '四条亮线重合，' + name[target] + '灯点亮了招牌。')
    : tried ? en ? 'Lines out of place. Try another tube.' : '亮线错开了。换一管试试。'
    : step === 'scan' && !round.inspected
      ? en ? 'Slide along the top row to check the lines below.' : '沿着上排移动观察窗，找下排离它最近的线。'
    : gas ? en ? 'Drag the window. Do all four lines line up?' : '拖动观察窗，四条线都对得上吗？'
    : en ? 'Tap a tube to find the light that fits the old sign.' : '试试三支灯管，找回旧招牌的光。'
  useShareableState({ state: share(round), summary: copy })

  function reset(next: Round) {
    stop()
    setVia('ready')
    update(next)
  }
  function choose(index: number) {
    // Suppress contact bounce when tapping a power switch in quick succession.
    if (performance.now() < lock.current) return
    lock.current = performance.now() + 300
    setVia('player')
    play(index === slot ? 'off' : 'test')
    update({ ...round, slot: index === slot ? -1 : index, tried: false, inspected: false,
      step: index === slot || step === 'tubes' ? 'tubes' : 'scan' })
  }
  function select(i: number) {
    if (!tried) setVia('player')
    if (gas) update({ ...round, step: lit ? 'sign' : 'scan', inspected: true, line: i })
    else update({ ...round, line: i })
  }
  function attempt() {
    if (!gas) return
    play(comparison?.match ? 'lit' : 'open')
    setVia('player')
    update(connect(round))
  }

  // Chapters are observations. Choosing a tube or moving the slit counts
  // immediately, so StepBar never has to replay that action.
  const chapters = [
    { id: 'tubes', label: en ? 'Test' : '试灯', icon: Lightbulb },
    { id: 'scan', label: en ? 'Scan' : '比谱', icon: Barcode },
    { id: 'sign', label: en ? 'Light up' : '亮招牌', icon: Star },
  ] as const
  const steps: Step<Stage>[] = [
    { id: 'tubes', chapter: 'tubes', title: chapters[0].label,
      enter: () => reset(start(round.target, round.order)),
      show: () => { setVia('demo'); update({ ...round, slot: 0 }) } },
    { id: 'scan', chapter: 'scan', title: chapters[1].label,
      enter: () => {
        stop()
        if (slot < 0) setVia('demo')
        update({ ...round, step: 'scan', slot: Math.max(0, slot), inspected: false, tried: false })
      },
      show: () => {
        setVia('demo')
        update({ ...round, line: comparison?.match ? 2 : comparison?.clearest ?? 0, inspected: true })
      } },
    { id: 'sign', chapter: 'sign', title: chapters[2].label,
      enter: () => {
        stop()
        setVia('demo')
        update(connect({ ...round, slot: rack.indexOf(target) }))
      } },
  ]
  const browse = () => onBrowse()
  const retry = () => reset(start(round.target, round.order))
  const flame = worldPath('campfire', locale) + '?s=' + encodeShareState({ at: 'spectrum', nm: Number(reference[line].toFixed(1)) })
  const sky = worldPath('rainbow', locale)
  return <WorldStage id="periodic-table" controls={controls} label={label} shade="none">
    <div className="sl-night" data-mono={mono}>
      <div className="sl-bench" data-state={lit ? 'lit' : tried ? 'miss' : gas ? 'test' : 'ready'} data-source={via}>
        <div className="sl-copy">
          <WorldTitle key={step} kicker={en ? 'Periodic table' : '元素周期表'} title={label} text={copy}>
            <Action outline icon={GridNine} onClick={browse}>{en ? 'All 118 elements' : '浏览 118 种元素'}</Action>
          </WorldTitle>
        </div>
        <SpectrumSign gas={lit ? gas : undefined}/>
        <div className="sl-rack">
          {rack.map((candidate, i) => {
            const active = slot === i
            const id = 'ABC'[i]
            return <button type="button" className="sl-tube" key={id}
              aria-label={(active ? (en ? 'Switch off ' : '关闭灯管 ') : (en ? 'Test tube ' : '点亮灯管 ')) + id}
              aria-pressed={active} onClick={() => choose(i)}
              style={active ? { '--sl-glow': light[candidate] } as CSSProperties : undefined}>
              <b>{id}</b><span className="sl-glass"><i/></span><Power aria-hidden="true"/>
            </button>
          })}
        </div>
        <SpectrumScope en={en} round={round} select={select}/>
        <div className="sl-info" aria-live="polite">
          {gas && <Card title={(demo ? en ? 'Demo · ' : '示范 · ' : '') +
            (tried ? 'ABC'[slot] + ' · ' + identity : (en ? 'Tube ' : '灯管 ') + 'ABC'[slot])}>
            {lit ? <>
              <p>{gas === 'Ne'
                ? en ? 'Excited neon atoms emit many red and orange lines. Together they give the tube its glow.' : '放电激发氖原子。它们发出的许多红光和橙光叠在一起，灯管就显出橙红色。'
                : en ? 'Excited atoms emit specific wavelengths as they drop to lower energy levels.' : '放电激发原子。原子回到较低能级时，发出特定波长的光。'}</p>
              <div className="sl-links">
                <a href={flame}>{en ? 'Compare sparks' : '看火星'} ↗</a>
                <a href={sky}>{en ? 'Compare sunlight' : '看阳光'} ↗</a>
              </div>
            </> : tried && comparison ?
              <p>{en ? 'Original and nearest line' : '窗内原线与最近入选线'} · {comparison.pairs[line].nm.toFixed(2)} ↔ {comparison.pairs[line].other.toFixed(2)} nm</p> :
              <p>{en ? 'Triangles mark the original and the nearest line below. Colour and brightness are illustrative.' : '三角标出原线和下排最近的入选线。颜色、亮度为示意。'}</p>}
          </Card>}
        </div>
        <div className="sl-controls" data-experience-overlay="true">
          {gas && !lit && !tried && <Action outline icon={Plug} onClick={attempt}>{en ? 'Connect ' : '接通 '}{'ABC'[slot]}</Action>}
          {tried && <Action outline icon={ArrowCounterClockwise} onClick={retry}>{en ? 'Retry' : '原样重试'}</Action>}
          {lit && <Action outline icon={Shuffle} onClick={() => reset(another(round))}>{en ? 'New sign' : '换一盏灯'}</Action>}
          {!lit && <button type="button" className="sl-mono" aria-pressed={mono} onClick={() => setMono(!mono)}>
            <i/>{en ? 'Greyscale' : '灰度'}
          </button>}
          {lit && gas === 'Ne' && <Action onClick={() => onBrowse('Ne')}>{en ? 'Ne exhibit' : '看氖展品'}</Action>}
        </div>
      </div>
    </div>
    <StepBar world="periodic-table" label={label} now={step} steps={steps} chapters={chapters}
      shown={step === 'tubes' ? !!gas : round.inspected}/>
  </WorldStage>
}
