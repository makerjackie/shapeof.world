import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowClockwise, ChartLine, CirclesThree, HandGrabbing, Info, Pause, Play, Question, Scales, Spiral,
} from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { useAudioTransport, Action, Card, Hint, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption, type ShareState } from '~/lib/share-state'
import { useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { AU, BEFORE, bright, holeRadius, PEAK, SUN_KM, SUNLIGHT, tearRadius } from './orbit'
import { FAR, MOMENTS, NEAR, START, Theatre, VIEWS, type Live, type News } from './theatre'
import { chapterFor, CUES, DAYS, DISTANCES, follow, massCue, orbitCue, TITLES, WEIGHTS, type Chapter, type Cue } from './course'
import { explanation, heavyWords, MILKY, notes } from './words'
import { TideSound } from './sound'
import { Passage, type Follow } from './Passage'
import { CLOSE_PASS, compare, PASS_SUNS, readPass, sharePass } from './pass'
import './styles/tidal-disruption.css'

const LAST = 170
const FIRST: News = { away: START, mass: 1, over: .3, held: false, moved: false, phase: 'hold', since: 0, at: [-999, 0], wide: 100, curve: -BEFORE }

function arrival(incoming: Record<string, string>) {
  const view = readOption(incoming, 'view', VIEWS, 'tear')
  const suns = 10 ** readNumber(incoming, 'suns', 4, { min: 4, max: 10 })
  const moment = readOption(incoming, 'at', MOMENTS, 'none')
  const step = readOption(incoming, 'step', CUES, 'intro')
  const cue: Cue = view === 'heavy' ? massCue(suns)
    : moment === 'edge' ? 'edge' : moment === 'flood' ? 'stretch' : step
  const away = readNumber(incoming, 'r', DISTANCES[cue as keyof typeof DISTANCES] ?? START, { min: NEAR, max: FAR })
  // A malformed value must not freeze an otherwise live guide. Use a
  // sentinel outside the valid range for absent or non-numeric fields.
  const day = readNumber(incoming, 'day', NaN, { min: -BEFORE, max: LAST })
  const mass = readNumber(incoming, 'm', NaN, { min: .03, max: 1 })
  const time = readNumber(incoming, 't', NaN, { min: 0, max: 9 })
  const fragment = moment === 'flood' && Number.isFinite(mass) ? { radius: away, mass } : undefined
  const seconds = step === 'ring' && Number.isFinite(time) ? time : undefined
  const fixedDay = Number.isFinite(day)
  return { cue, view, moment, suns, away, day: fixedDay ? day : DAYS[cue as keyof typeof DAYS] ?? -BEFORE, fixedDay, fragment, seconds }
}

export function TidalDisruption({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en'
  const incoming = useIncomingShareState(), calm = useWorldReducedMotion(), { muted } = useSiteBgm()
  const [start] = useState(() => arrival(incoming))
  const [pass, setPass] = useState(() => readPass(incoming))
  const places = useRef<Follow | null>(null), passing = useRef(pass)
  passing.current = pass
  const live = useRef<Live>({ view: start.view, suns: start.suns, moment: start.moment, fragment: start.fragment, calm })
  const host = useRef<HTMLDivElement>(null), hand = useRef<HTMLSpanElement>(null)
  const theatre = useRef<Theatre | null>(null), sound = useRef<TideSound | null>(null)
  const [cue, setCue] = useState<Cue>(start.cue), current = useRef(cue)
  const [suns, setSuns] = useState(start.suns), [news, tell] = useState(FIRST)
  // The orbit can still be easing in when someone presses a key. Move the
  // slider and the shared distance from its destination, not a transient frame.
  const [distance, setDistance] = useState(start.moment === 'edge' ? DISTANCES.edge : start.away)
  const [ready, setReady] = useState(false), [broken, setBroken] = useState(false)
  const [diagram, setDiagram] = useState(false)
  const [sheet, setSheet] = useState(-1), [paused, setPaused] = useState(start.moment === 'flood')
  const chapter = chapterFor(cue), heavy = chapter === 'mass'
  const orbit = cue === 'safe' || cue === 'spill' || cue === 'edge'
  const curve = cue === 'peak' || cue === 'fade'
  const describe = heavy ? heavyWords(suns) : { title: TITLES[cue], text: explanation(cue, news.mass) }

  function mark(next: Cue) {
    if (current.current === next) return
    current.current = next
    setCue(next)
  }

  function weight(value: number) {
    const t = theatre.current
    if (!t) return
    const entering = live.current.view !== 'heavy'
    Object.assign(live.current, { view: 'heavy', suns: value, moment: 'none' })
    if (entering) t.enter()
    else t.weigh()
    mark(massCue(value))
    setSuns(value); setPaused(false)
  }

  function visit(next: Cue, initial = false) {
    const t = theatre.current
    if (!t) return
    setSheet(-1); setPaused(false)
    mark(next)
    if (next === 'pass') {
      const now = initial ? pass : readPass({})
      setPass(now)
      t.pass(now.radius, now.compared)
      return
    }
    t.land()
    if (next in WEIGHTS) {
      weight(initial && start.view === 'heavy' ? start.suns : WEIGHTS[next as keyof typeof WEIGHTS])
      return
    }
    if (initial && start.moment !== 'none') {
      setPaused(t.paused)
      return
    }
    live.current.moment = 'none'
    if (live.current.view === 'heavy') {
      live.current.view = 'tear'
      t.enter()
    }
    if (next === 'intro') {
      if (!initial) t.again()
      tell(FIRST)
    } else if (next in DISTANCES) {
      const radius = initial ? start.away : DISTANCES[next as keyof typeof DISTANCES]
      t.orbit(radius, initial)
      setDistance(radius)
    } else if (next === 'stretch') {
      t.play()
    } else if (next === 'ring') {
      t.seek('ring')
      if (initial && start.seconds !== undefined) {
        t.since = start.seconds
        t.paused = true
        setPaused(true)
      }
    } else if (next === 'peak' || next === 'fade') {
      t.seek('glow', initial ? start.day : DAYS[next])
      if (initial && start.fixedDay) { t.setDay(start.day); setPaused(true) }
    }
  }

  const syncAudio = useAudioTransport(!paused, cue)
  const toggle = () => {
    const t = theatre.current
    if (!t) return
    if (live.current.moment !== 'none') live.current.moment = 'none'
    if (curve && news.curve >= LAST) { t.seek('glow', -BEFORE); mark('peak'); setPaused(false); return }
    t.paused = !t.paused
    setPaused(t.paused)
  }
  function scrub(day: number) {
    theatre.current?.setDay(day)
    mark(follow('glow', day)!)
    setPaused(true)
    tell(old => ({ ...old, curve: day }))
  }
  /** Another closest approach, from the hand, the slider or the button. */
  function aim(radius: number, glide = false) {
    const next = compare(passing.current, radius), { flyby } = theatre.current ?? {}
    if (flyby && next.radius !== flyby.goal) flyby.move(next.radius, glide)
    passing.current = next
    setSheet(-1); setPass(next)
  }
  const share: ShareState = cue === 'pass' ? sharePass(pass)
    : heavy ? { view: 'heavy', suns: Math.log10(suns) }
    : cue === 'intro' ? {}
    : cue === 'stretch' && news.phase === 'tear' ? { at: 'flood', r: news.away, m: news.mass }
    : cue === 'ring' ? { step: 'ring', t: news.phase === 'ring' ? news.since : 3.2 }
    : live.current.moment !== 'none' ? { at: live.current.moment }
    : orbit ? { step: cue, r: Math.round(distance * 10) / 10 }
    : cue === 'stretch' ? { at: 'flood' }
    : curve ? { step: cue, day: Math.round(news.curve * 10) / 10 } : { step: cue }
  useShareableState({ state: share, summary: tx(describe.title) })
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))

  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(host.current!, live.current) }
    catch (error) { console.error(error); setBroken(true); return }
    const field = sound.current = new TideSound()
    const wake = () => field.wake()
    let count = 0
    t.onAim = radius => aim(radius)
    t.onPlaces = now => {
      places.current?.(now)
      const { away, since, stage } = now
      field.update({ away, phase: since > 0 ? 'tear' : 'hold', mass: Math.max(0, 1 - since / 3), over: 0, curve: 0 }, PASS_SUNS, stage === 'rest')
    }
    t.onReady = () => { setReady(true); setDiagram(t.diagram) }
    t.onError = () => setBroken(true)
    // Even a quick drag released between frames counts as an experiment.
    t.onDrag = radius => {
      if (t.phase === 'hold') {
        mark(orbitCue(radius))
        setDistance(radius)
      }
      setPaused(false)
    }
    t.onNews = now => {
      const { view, suns } = live.current
      if (hand.current) hand.current.style.transform = 'translate(' + now.at[0].toFixed(1) + 'px, ' + now.at[1].toFixed(1) + 'px)'
      field.update(now, view === 'tear' ? MILKY : suns, t.paused)
      if (view === 'heavy') return
      const next = follow(now.phase, now.curve)
      if (next) mark(next)
      if (++count % 3 && !now.held && !t.paused) return
      tell(old => old.phase === now.phase && old.held === now.held
        && (now.phase !== 'ring' || Math.abs(old.since - now.since) < .1)
        && Math.abs(old.away - now.away) < .04 && Math.abs(old.mass - now.mass) < (t.paused ? 1e-5 : .01)
        && Math.abs(old.curve - now.curve) < .12 && (old.curve >= LAST) === (now.curve >= LAST)
        ? old : now)
    }
    const visibility = () => field.mute(document.hidden || mutedRef.current)
    document.addEventListener('visibilitychange', visibility)
    document.addEventListener('pointerup', wake)
    document.addEventListener('keydown', wake)
    visit(start.cue, true)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      document.removeEventListener('pointerup', wake)
      document.removeEventListener('keydown', wake)
      field.close(); t.dispose()
      sound.current = null; theatre.current = null
    }
    // This is the lifetime of the GL canvas. Step changes drive the existing scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const mutedRef = useRef(muted)
  useEffect(() => { mutedRef.current = muted; sound.current?.mute(muted || document.hidden) }, [muted])
  useEffect(() => { live.current.calm = calm }, [calm])
  useEffect(() => {
    if (sheet < 0) return
    function key(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      setSheet(-1)
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [sheet])

  function orbitTo(v: number) {
    const away = FAR - v
    mark(orbitCue(away))
    theatre.current?.orbit(away, true)
    setDistance(away)
  }
  const count = (v: number, digits = 0) => v.toLocaleString(english ? 'en-US' : 'zh-CN', { maximumFractionDigits: digits })
  function length(km: number): string {
    const three = (n: number) => count(Number(n.toPrecision(3)), 2)
    if (km > 3 * AU) return three(km / AU) + (english ? ' AU' : ' 个日地距离')
    if (english) return km < 1e6 ? three(km) + ' km' : three(km / 1e6) + ' million km'
    return km < 1e8 ? three(km / 1e4) + ' 万公里' : (km / 1e8).toFixed(2) + ' 亿公里'
  }
  const unit = english ? suns < 1e6 ? 1e3 : suns < 1e9 ? 1e6 : 1e9 : suns < 1e8 ? 1e4 : 1e8
  const rank = english ? suns < 1e6 ? 'K' : suns < 1e9 ? 'M' : 'B' : suns < 1e8 ? ' 万' : ' 亿'
  const horizon = holeRadius(suns), disruption = tearRadius(suns)
  const longest = Math.max(horizon, disruption)
  const stages: Step<Chapter>[] = CUES.map(id => ({
    id, chapter: chapterFor(id), title: tx(TITLES[id]), enter: () => visit(id),
    show: id === 'pass' ? () => aim(CLOSE_PASS, true) : undefined,
    seconds: id === 'stretch' || id === 'ring' ? 13 : id === 'pass' ? 11 : id === 'peak' ? 14 : 8,
  }))
  const canPause = cue === 'stretch' || cue === 'ring'
  const playLabel = tx(paused ? '继续播放' : '暂停演示')
  const solar = bright(news.curve) / SUNLIGHT
  const value = english ? count(solar / 1e9, 2) + ' billion Suns' : count(solar / 1e8, 1) + ' 亿个太阳'
  const credit = sheet === notes.length
  const note = notes[sheet]
  const turn = (by: number) => setSheet((sheet + by + notes.length) % notes.length)

  return (
    <WorldStage id="tidal-disruption" label={tx(TITLES.intro)} controls={controls} shade="none">
      <div ref={host} className="td-stage" data-view={heavy ? 'heavy' : 'tear'} data-phase={news.phase}
        data-diagram={diagram || undefined} data-ready={ready || undefined} data-opening={cue === 'intro' || undefined} data-paused={paused || undefined} />
      {broken && <p className="td-broken" role="status">{tx('当前设备未能启动三维画面。请开启硬件加速后重新打开。')}</p>}
      {cue === 'intro' && ready && <span ref={hand} className="td-hand" data-experience-overlay="true" aria-hidden="true"><i><HandGrabbing weight="fill" /></i></span>}
      {cue === 'pass' ? <Passage value={pass} change={setPass} aim={aim} again={() => theatre.current?.flyby?.go()} follow={places} length={length} quiet={sheet >= 0} />
        : <WorldTitle key={cue} opening={cue === 'intro'}
        kicker={tx(diagram ? '轨道示意 · 二维视图' : heavy ? '同一颗太阳，不同的黑洞' : curve ? '观测实例 · AT2019qiz' : cue === 'ring' ? '吸积盘 · 时间已加快' : '潮汐撕裂')}
        title={tx(describe.title).replace('怎么', '怎么\u200b')} text={tx(describe.text)}
        more={heavy ? <dl className="td-facts">
          <div><dt>{tx('黑洞的边缘')}</dt><dd>{length(horizon * SUN_KM)}</dd>
            <div aria-hidden="true" className="td-gauge"><i style={{ width: 100 * horizon / longest + '%' }} /></div>
          </div>
          <div><dt>{tx('太阳在这里被扯碎')}</dt><dd>{length(disruption * SUN_KM)}</dd>
            <div aria-hidden="true" className="td-gauge"><i style={{ width: 100 * disruption / longest + '%' }} /></div>
          </div>
        </dl> : undefined}>
        {cue === 'intro' && <Action outline icon={CirclesThree} onClick={() => visit('pass')}>{tx('看它一掠而过')}</Action>}
        {canPause && <Action outline icon={paused ? Play : Pause} onClick={() => { syncAudio(); toggle() }}>{playLabel}</Action>}
        {(heavy || curve) && <Action icon={Question} onClick={() => setSheet(heavy ? 3 : 0)}>{tx(heavy ? '为什么会这样' : '这次观测')}</Action>}
      </WorldTitle>}

      {cue === 'intro' && <p className="td-anchor" data-experience-overlay="true"><b>{length(START * SUN_KM)}</b>{tx('约一个日地距离')}</p>}
      {orbit && <Transport label={tx('恒星到黑洞中心的距离')} value={FAR - distance}
        max={FAR - NEAR} step={.1} start={tx('远')} end={tx('近')} readout={length(distance * SUN_KM)}
        onChange={orbitTo} />}
      {heavy && <Transport label={tx('黑洞质量')} value={Math.log10(suns)} min={4} max={10} step={.005}
        onChange={v => weight(10 ** v)} start={tx('轻')} end={tx('重')} readout={count(suns / unit, 2) + rank + (english ? ' Suns' : '个太阳')} />}
      {curve && <>
        <Curve now={news.curve} value={value} label={tx('亮度拟合')} peak={tx('相对峰值')} onSeek={scrub} />
        <Transport label={tx('相对亮度峰值的天数')} min={-BEFORE} max={LAST} value={news.curve} step={.1}
          start={tx('变亮')} end={tx('变暗')} playLabel={news.curve >= LAST ? tx('重播光变') : playLabel}
          playing={!paused && news.curve < LAST} onPlay={toggle}
          readout={news.curve > -.5 && news.curve < .5 ? tx('峰值') : (news.curve > 0 ? '+' : '−') + Math.round(Math.abs(news.curve)) + tx('天')}
          onChange={scrub} />
      </>}
      {sheet >= 0 && <Card kicker={credit ? tx('画面与声音') : (sheet + 1) + ' / ' + notes.length}
        title={tx(credit ? '模型与原始资料' : note.title)}
        onClose={() => setSheet(-1)} closeLabel={tx('关闭')} onPrevious={credit ? undefined : () => turn(-1)}
        onNext={credit ? undefined : () => turn(1)} previousLabel={tx('上一条')} nextLabel={tx('下一条')}>
        {credit ? <>
          <p>{tx(cue === 'pass'
            ? '黑洞重一百万个太阳。黑洞、圆圈和路线按比例，恒星和气流放大 32 倍，所以气体绕回来的路短了很多。光线弯曲按不自转的黑洞计算，只画最亮的一重像，没有画出恒星和气流自身的变形。声音表示潮汐强弱。'
            : '轨道距离和黑洞半径按比例计算。背景星光和圆环的弯曲按不自转的黑洞计算，恒星和近处气流没有算弯曲。恒星形变、气流和发光过程采用简化模型，颜色经过增强。声音用来表示潮汐强弱。')}</p>
          <a href="https://svs.gsfc.nasa.gov/30362/" target="_blank" rel="noreferrer">{tx('太阳表面')} · NASA/SDO/AIA, STEREO/EUVI</a>
          <a href="https://www.eso.org/public/images/eso0932a/" target="_blank" rel="noreferrer">ESO/S. Brunier</a>
          <a href="https://www.eso.org/public/images/eso0934a/" target="_blank" rel="noreferrer">ESO/S. Guisard (www.eso.org/~sguisard)</a>
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">{tx('银河背景经改编')} · CC BY 4.0</a>
        </> : <><p>{tx(note.text)}</p><a href={note.url} target="_blank" rel="noreferrer">{tx(note.source)}</a></>}
      </Card>}
      <StepBar world="tidal-disruption" label={tx('选择体验')} steps={stages} now={cue} shown={cue === 'pass' && pass.compared} chapters={[
        { id: 'tide', label: tx('撕开恒星'), icon: Spiral },
        { id: 'light', label: tx('亮度变化'), icon: ChartLine },
        { id: 'pass', label: tx('近掠'), icon: CirclesThree },
        { id: 'mass', label: tx('换黑洞'), icon: Scales },
      ]} />
      <Hint>{tx(cue === 'pass' || cue === 'intro' || orbit ? '拖动恒星 · 拖空处旋转' : '拖动旋转 · 滚轮或双指缩放')}</Hint>
      <Tools>
        <Tool icon={Info} label={tx('模型与原始资料')} onClick={() => setSheet(credit ? -1 : notes.length)} />
        <Tool icon={ArrowClockwise} label={tx('换一颗新的星')} onClick={() => visit('intro')} />
      </Tools>
    </WorldStage>
  )
}

const W = 250, H = 76
const across = (t: number) => ((t + BEFORE) / (LAST + BEFORE)) * W
const up = (t: number) => H - (bright(t) / PEAK) * (H - 8)
const LIGHTS = Array.from({ length: 141 }, (_, i) => -BEFORE + (i / 140) * (LAST + BEFORE)).concat(0).sort((a, b) => a - b)
const DRAWN = LIGHTS.map((t, i) => (i ? 'L' : 'M') + across(t).toFixed(1) + ' ' + up(t).toFixed(1)).join(' ')

function Curve({ now, label, peak, value, onSeek }: {
  now: number; label: string; peak: string; value: string; onSeek: (day: number) => void
}) {
  function seek(svg: SVGSVGElement, x: number) {
    const rect = svg.getBoundingClientRect()
    const day = -BEFORE + Math.max(0, Math.min(1, (x - rect.left) / rect.width)) * (LAST + BEFORE)
    // A fingertip should be able to hit the narrow peak.
    onSeek(Math.abs(day) < 1.8 ? 0 : Math.round(day * 10) / 10)
  }
  const x = across(Math.min(LAST, now)), y = up(Math.min(LAST, now))
  return (
    <figure className="td-curve" data-experience-overlay="true">
      <figcaption>{label} <b>{value}</b></figcaption>
      <svg viewBox="0 0 250 78" preserveAspectRatio="none" role="img" aria-label={label + ' ' + value}
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          seek(e.currentTarget, e.clientX)
        }}
        onPointerMove={e => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(e.currentTarget, e.clientX)
        }}>
        <path d={DRAWN} className="td-all" />
        <path d={DRAWN} className="td-past" style={{ clipPath: 'inset(-6px ' + (W - x).toFixed(1) + 'px -6px -6px)' }} />
        <line x1={x} x2={x} y1={y} y2={H} />
        <circle cx={x} cy={y} r="3.1" />
      </svg>
      <p><span>{peak}</span><b>{Math.round(100 * bright(now) / PEAK)}%</b></p>
    </figure>
  )
}
