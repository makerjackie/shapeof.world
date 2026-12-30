import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowClockwise, ClockCounterClockwise, Eye, FastForward, Flask, HandPalm, Question, SlidersHorizontal, Sparkle, WaveSine } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { markWorldContact } from '~/lib/app-bridge'
import { readNumber, readOption } from '~/lib/share-state'
import { useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { RANGE, rightGuess, spread, START, stripe, visibility, wavesApart } from './optics'
import { Taps } from './sound'
import { dotsFor, photonsAt, SENT, still, Theatre, type Live, type ModeId, type Spy } from './theatre'
import { blockWords, spyAt, spyWords, trials, tuneWords, views, watchAt, watchWords, waysWords } from './words'
import './styles/DoubleSlit.css'

const MODES = ['watch', 'block', 'spy', 'ways', 'tune'] as const, OPEN = ['both', 'left', 'right'] as const, SPY = ['off', 'on', 'unread'] as const, KNOBS = ['wavelength', 'gap', 'width'] as const
/** Seconds for ten times as many photons: to watch, and to hurry. */
const SLOW = 4.2, FAST = 1.15
type Knob = (typeof KNOBS)[number]
type Fact = [name: string, value: string | number, unit: string]
type Sheet = { of: 'trials' | 'views'; at: number } | null

export function DoubleSlit({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) {
    const quiet = worldPrefersReducedMotion(), mode = readOption(incoming, 'mode', MODES, 'watch'), [lw, hw] = RANGE.wavelength, [lg, hg] = RANGE.gap, [la, ha] = RANGE.width
    live.current = {
      mode, dots: readNumber(incoming, 'dots', quiet ? dotsFor(SENT) : 0, { min: 0, max: 1 }), playing: !quiet && !arrived, pace: SLOW, open: readOption(incoming, 'open', OPEN, 'both'), spy: readOption(incoming, 'spy', SPY, 'on'), knows: readNumber(incoming, 'knows', 1, { min: 0, max: 1 }),
      spot: readNumber(incoming, 'spot', stripe(START) / 2, { min: -13, max: 13 }), wavelength: readNumber(incoming, 'colour', START.wavelength, { min: lw, max: hw }), gap: readNumber(incoming, 'gap', START.gap, { min: lg, max: hg }), width: readNumber(incoming, 'width', START.width, { min: la, max: ha }), hand: still(), still: quiet,
    }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [opening, setOpening] = useState(ui.mode === 'watch' && !arrived), [knob, setKnob] = useState<Knob>(() => readOption(incoming, 'knob', KNOBS, 'wavelength')), [sheet, setSheet] = useState<Sheet>(null), [seen, setSeen] = useState({ all: 0, dark: 0 })
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  const round = (v: number, k: number) => Math.round(v * k) / k, moved = { ...(ui.wavelength !== START.wavelength ? { colour: ui.wavelength } : {}), ...(ui.gap !== START.gap ? { gap: ui.gap } : {}), ...(ui.width !== START.width ? { width: ui.width } : {}) }
  useShareableState({ state: { mode: ui.mode, ...moved, ...(ui.mode === 'watch' ? { dots: round(ui.dots, 200) } : ui.mode === 'block' ? { open: ui.open } : ui.mode === 'spy' ? { spy: ui.spy, knows: round(ui.knows, 100) } : ui.mode === 'ways' ? { spot: round(ui.spot, 100) } : { knob }) } })

  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), [broken, setBroken] = useState(false)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))
  useEffect(() => { if (theatre.current) theatre.current.opening = opening }, [opening])

  // The speaker button in the top bar also works for this world's sound, which takes the place of the site's music.
  const { muted } = useSiteBgm(), sound = useRef<Taps | null>(null), quiet = useRef(muted)
  useEffect(() => { quiet.current = muted; if (muted) sound.current?.setOn(false); else sound.current?.start() }, [muted])
  useEffect(() => {
    const player = sound.current = new Taps(), wake = () => { if (!quiet.current) player.start() }
    window.addEventListener('pointerup', wake); window.addEventListener('keydown', wake)
    return () => { window.removeEventListener('pointerup', wake); window.removeEventListener('keydown', wake); player.dispose(); sound.current = null }
  }, [])

  /** Seconds the dark stripe has been on show before we shut a slit for the visitor; -1 when that is not going to happen. */
  const told = useRef(0), demo = useRef(-1)
  const tick = useCallback((delta: number) => {
    const l = live.current, t = theatre.current
    if (l.mode === 'watch' && l.playing && !l.still) { l.dots = Math.min(1, l.dots + delta / (5 * l.pace)); if (l.dots >= 1) l.playing = false }
    // Coming into this view, the visitor sees it done once: first the dark stripe, then one slit shut.
    if (demo.current >= 0 && l.mode === 'block' && t && t.exposure.landed >= SENT && (demo.current += delta) > 2.6) { demo.current = -1; change({ open: 'left' }) }
    sound.current?.update(delta); told.current += delta
    if (told.current > 0.1) { told.current = 0; if (l.mode === 'watch') show(old => (old.dots === l.dots && old.playing === l.playing ? old : { ...l })); else if (l.mode === 'block' && t) setSeen({ all: t.exposure.landed, dark: t.inDark() }) }
  }, [change])
  const tap = useCallback((side: 'left' | 'right') => { demo.current = -1; const shut = side === 'left' ? 'right' : 'left'; change({ open: live.current.open === shut ? 'both' : shut }) }, [change])
  const point = useCallback((x: number) => change({ spot: Math.min(13, Math.max(-13, x)) }), [change])
  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, live.current) } catch (error) { console.error(error); setBroken(true); return }
    t.opening = live.current.mode === 'watch' && !arrived; t.onTick = tick; t.onTap = tap; t.onSpot = point; t.onLand = (count, x) => sound.current?.land(count, x)
    return () => { t.dispose(); theatre.current = null }
  }, [tick, tap, point, arrived])

  const enter = (mode: ModeId) => {
    setSheet(null); setOpening(false); if (mode === live.current.mode) return
    // The detector is already ticking through the change of exposure.
    if (!calm && mode !== 'watch') markWorldContact()
    demo.current = mode === 'block' ? 0 : -1
    const fresh = { mode, hand: still(), playing: false, ...(mode === 'tune' ? {} : START) }
    change(mode === 'watch' ? { ...fresh, dots: calm ? dotsFor(SENT) : 0, playing: !calm, pace: SLOW } : mode === 'block' ? { ...fresh, open: 'both' } : mode === 'spy' ? { ...fresh, spy: 'on', knows: 1 } : mode === 'ways' ? { ...fresh, spot: stripe(START) / 2 } : fresh)
  }
  const hurry = () => {
    if (!calm) markWorldContact()
    setOpening(false); change(calm ? { dots: 1 } : { pace: FAST, playing: true, ...(live.current.dots >= 0.98 ? { dots: 0 } : {}) })
  }
  const count = (v: number) => v.toLocaleString(english ? 'en-US' : 'zh-CN'), percent = (v: number) => `${Math.round(v * 100)}%`, mm = (v: number) => (v < 10 ? v.toFixed(2) : v.toFixed(1)), each = english ? '' : '个'

  return (
    <WorldStage id="photon" label={tx('双缝实验')} controls={controls} shade="side">
      <div ref={host} className="ds-stage" data-mode={ui.mode}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="ds-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {ui.mode === 'watch' && watchView()}
      {ui.mode === 'block' && blockView()}
      {ui.mode === 'spy' && spyView()}
      {ui.mode === 'ways' && waysView()}
      {ui.mode === 'tune' && tuneView()}
      {sheet && sheetView(sheet)}
      <ModeBar label={tx('选择体验')} value={ui.mode} onChange={enter} modes={[
        { id: 'watch', label: tx('看光点'), icon: Sparkle }, { id: 'block', label: tx('堵一条'), icon: HandPalm }, { id: 'spy', label: tx('查去向'), icon: Eye }, { id: 'ways', label: tx('两条路'), icon: WaveSine }, { id: 'tune', label: tx('自己调'), icon: SlidersHorizontal },
      ]} />
      <Hint>{tx(ui.mode === 'ways' ? '在屏上拖动，换一个落点' : ui.mode === 'block' ? '点一下缝，也能堵上或打开' : '拖动旋转 · 滚轮或双指缩放')}</Hint>
      <Tools><Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={() => change({ hand: still() })} /></Tools>
    </WorldStage>
  )

  function watchView() {
    const photons = photonsAt(ui.dots), words = watchWords[watchAt(photons)]
    if (opening) return (
      <WorldTitle opening kicker={tx('双缝实验 · 一次一个光子')} title={tx('它怎么知道该排成条纹？').replace('知道该', '知道\u200b该')} text={tx('光子一个一个地来，落在哪里没准。攒多了，却自己排出了条纹。')}>
        <Action primary icon={FastForward} onClick={hurry}>{tx('快进到十万个')}</Action>
      </WorldTitle>
    )
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[[tx('屏上的光点'), count(photons), each], [tx('一秒来一个，要等'), ...wait(photons)]]} />
          <Action icon={Flask} onClick={() => setSheet({ of: 'trials', at: 0 })}>{tx('真有人做过吗')}</Action>
          <Action icon={ClockCounterClockwise} onClick={() => change({ dots: 0, playing: !calm, pace: SLOW })}>{tx('从第一个看起')}</Action>
        </WorldTitle>
        <Transport label={tx('屏上的光点')} value={ui.dots} onChange={dots => change({ dots, playing: false })} playing={ui.playing} onPlay={() => change(live.current.dots >= 0.999 ? { dots: 0, playing: true, pace: FAST } : { playing: !live.current.playing, pace: FAST })} playLabel={tx(ui.playing ? '暂停' : '播放')} start={tx('1 个')} end={tx('十万')} />
      </>
    )
  }

  function blockView() {
    const shut = ui.open !== 'both', words = blockWords[shut ? 'shut' : 'both']
    return (
      <>
        <Tabs label={tx('哪条缝开着')} value={ui.open} onChange={open => { demo.current = -1; change({ open }) }} tabs={[{ id: 'both', label: tx('两条都开') }, { id: 'right', label: tx('堵左边') }, { id: 'left', label: tx('堵右边') }]} />
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[[tx('打到屏上的光子'), count(seen.all), each], [tx('落在黄线中间'), count(seen.dark), each]]} />
        </WorldTitle>
      </>
    )
  }

  function spyView() {
    const words = spyWords[spyAt(ui.spy, ui.knows)], knows = ui.spy === 'off' ? 0 : ui.knows
    return (
      <>
        <Tabs label={tx('探测器')} value={ui.spy} onChange={(spy: Spy) => change({ spy })} tabs={[{ id: 'off', label: tx('不放') }, { id: 'on', label: tx('放探测器') }, { id: 'unread', label: tx('放着，没人看') }]} />
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[...(ui.spy === 'off' ? [] : [[tx('认对走哪条缝'), percent(rightGuess(knows)), ''] as Fact]), [tx('条纹还剩'), percent(visibility(knows)), '']]} />
        </WorldTitle>
        {ui.spy !== 'off' && <Transport label={tx('探测器有多准')} value={ui.knows} step={0.01} onChange={value => change({ knows: value })} start={tx('全靠猜')} end={tx('全认得')} note={tx('设想的探测器，不挡光。两种颜色标的是走了哪条缝')} />}
      </>
    )
  }

  function waysView() {
    const apart = wavesApart(ui, ui.spot), off = Math.abs(apart - Math.round(apart)), words = waysWords[off < 0.12 ? 'crest' : off > 0.38 ? 'trough' : 'between']
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)} more={<Arrows apart={apart} label={tx('两支箭头接起来有多长，这里就有多亮')} />}>
          <Facts items={[[tx('两条路差'), Math.abs(apart).toFixed(2), tx('个波')], [tx('光点是正中间的'), percent(theatre.current?.likely() ?? 0), '']]} />
          <Action icon={Question} onClick={() => setSheet({ of: 'views', at: 0 })}>{tx('那它到底走了哪条')}</Action>
        </WorldTitle>
        <Transport label={tx('落点')} value={ui.spot} min={-13} max={13} step={0.02} onChange={point} start={tx('左')} end={tx('右')} note={tx('真的一路上有两百多万个波，这里只画了九个')} />
      </>
    )
  }

  function tuneView() {
    const words = tuneWords[knob], [low, high] = RANGE[knob]
    return (
      <>
        <Tabs label={tx('调哪一样')} value={knob} onChange={setKnob} tabs={[{ id: 'wavelength', label: tx('颜色') }, { id: 'gap', label: tx('缝的间距') }, { id: 'width', label: tx('缝的宽度') }]} />
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[[tx('条纹间隔'), mm(stripe(ui)), tx('毫米')], [tx('光斑铺到两边各'), mm(spread(ui)), tx('毫米')]]} />
        </WorldTitle>
        <Transport label={tx(knob === 'wavelength' ? '颜色' : knob === 'gap' ? '缝的间距' : '缝的宽度')} value={ui[knob]} min={low} max={high} step={knob === 'wavelength' ? 1 : knob === 'gap' ? 0.002 : 0.001} onChange={value => change({ [knob]: value })}
          readout={knob === 'wavelength' ? `${ui.wavelength} ${tx('纳米')}` : `${ui[knob].toFixed(knob === 'gap' ? 2 : 3)} ${tx('毫米')}`} note={tx(knob === 'wavelength' ? '条纹间隔 = 波长 × 到屏的距离 ÷ 缝的间距，屏在 1 米外' : knob === 'gap' ? '条纹间隔 = 波长 × 到屏的距离 ÷ 缝的间距，屏在 1 米外' : '头发丝大约 0.07 毫米粗。缝和屏都画大了')} />
      </>
    )
  }

  function sheetView({ of, at }: NonNullable<Sheet>) {
    const all = of === 'trials' ? trials : views, page = all[at], turn = (by: number) => setSheet({ of, at: (at + by + all.length) % all.length })
    return (
      <Card kicker={of === 'trials' ? trials[at].year : `${at + 1} / ${all.length}`} title={tx(page.title)} onClose={() => setSheet(null)} closeLabel={tx('关闭')} onPrevious={() => turn(-1)} onNext={() => turn(1)} previousLabel={tx('上一个')} nextLabel={tx('下一个')}>
        <p>{tx(page.text)}</p>{of === 'trials' && <a href={trials[at].url} target="_blank" rel="noreferrer">{tx(trials[at].source)}</a>}
      </Card>
    )
  }
  function wait(seconds: number): [string, string] { return seconds < 90 ? [String(seconds), tx('秒')] : seconds < 5400 ? [String(Math.round(seconds / 60)), tx('分钟')] : [(seconds / 3600).toFixed(seconds < 36000 ? 1 : 0), tx('小时')] }
}

function Facts({ items }: { items: Fact[] }) {
  return <dl className="ds-facts">{items.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl>
}

/** One arrow for each way, turned by how far along its wave it is; joined end to end they give the brightness. */
function Arrows({ apart, label }: { apart: number; label: string }) {
  const turn = Math.PI * (apart - Math.round(apart)), r = 52, x0 = 0, y0 = 0, tip = (x: number, y: number, a: number) => [x + r * Math.cos(a), y - r * Math.sin(a)] as const, one = tip(x0, y0, turn), two = tip(one[0], one[1], -turn), at = (p: readonly [number, number] | number[]) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`
  return (
    <svg className="ds-arrows" viewBox="-10 -60 130 120" role="img" aria-label={label}>
      <defs>{(['a', 'b'] as const).map(id => <marker key={id} id={`ds-${id}`} viewBox="0 0 8 8" refX="6.5" refY="4" markerWidth="3.6" markerHeight="3.6" orient="auto"><path d="M0 0.6L7.4 4L0 7.4Z" className={`is-${id}`} /></marker>)}</defs>
      <path className="is-sum" d={`M${x0} ${y0}L${at(two)}`} /><path className="is-a" markerEnd="url(#ds-a)" d={`M${x0} ${y0}L${at(one)}`} /><path className="is-b" markerEnd="url(#ds-b)" d={`M${at(one)}L${at(two)}`} />
    </svg>
  )
}
