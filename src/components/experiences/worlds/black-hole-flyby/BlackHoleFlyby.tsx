import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { Aperture, ArrowCounterClockwise, ArrowDown, ArrowUp, CameraRotate, Info, NavigationArrow, PaintBrush, Planet, RocketLaunch, SlidersHorizontal, Sparkle, SpeakerHigh, SpeakerSlash } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, Slider, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { haptic } from '~/lib/app-bridge'
import { readBoolean } from '~/lib/share-state'
import { useSiteBgm } from '~/lib/site-bgm'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import cabinStill from './assets/still-cabin.webp?url'
import driftStill from './assets/still-drift.webp?url'
import farStill from './assets/still-far.webp?url'
import flatStill from './assets/still-flat.webp?url'
import freeStill from './assets/still-free.webp?url'
import hoverStill from './assets/still-hover.webp?url'
import nearStill from './assets/still-near.webp?url'
import passStill from './assets/still-pass.webp?url'
import photoStill from './assets/still-photo.webp?url'
import shipStill from './assets/still-ship.webp?url'
import skyStill from './assets/still-sky.webp?url'
import { createFlybyAudio } from './black-hole-flyby-audio'
import { Director, GAS_RATE, passNearest, type News } from './director'
import { HOVER, nextLook, readJourney, scene, shareJourney, stopFor, stops, type Chapter, type Dials, type Stop, type Wish } from './journey'
import { hoverClock, weightAt } from './orbit'
import { extraPerHour, daysPerSecond, hoverAt, hoverShare, tidy } from './readout'
import { LightPath, RayPins } from './LightPath'
import { sampleSource, type Pick } from './ray'
import type { Spots } from './trace'
import './styles/BlackHoleFlyby.css'

/** Milky Way pictures and the star list. Large, so they come from the asset store. */
const FOLDER = '/assets/black-hole-flyby/v1/'
type Sky = 'waiting' | 'shown' | 'failed'
type Tx = (text: string) => string

// URLs only. WebGL-capable browsers never fetch these recovery frames.
const stills: Record<Stop, string> = {
  see: shipStill, near: hoverStill, cabin: cabinStill, drift: driftStill, pass: passStill,
  arch: nearStill, faces: farStill, sky: skyStill, photo: photoStill, free: freeStill,
}

export function BlackHoleFlyby({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), en = useI18n().locale === 'en'
  const incoming = useIncomingShareState()
  const [calm, setCalm] = useState(worldPrefersReducedMotion)
  const [start] = useState(() => readJourney(incoming, calm))
  const first = useRef(start)
  const [wish, setWish] = useState(start.wish)
  const [dials, setDials] = useState(start.dials)
  const [news, setNews] = useState<News | null>(null)
  // Resetting a dial does not undo trying the experiment. Restore this
  // separately from the camera so Next will not replay a completed demo.
  const [tried, setTried] = useState(() => !!wish.source || readBoolean(incoming, 'tried',
    wish.gone || dials.bend < .98 || dials.at > 0 || (wish.look === 'free' && !!(start.position.az || start.position.el))))
  const [miss, setMiss] = useState<Extract<Pick, string> | null>(null)
  const [heading, setHeading] = useState<0 | 1 | null>(null)
  const [panel, setPanel] = useState(false)
  const [sky, setSky] = useState<Sky>('waiting')
  const [lost, setLost] = useState(false)
  const [missing, setMissing] = useState<'ship' | 'cabin' | null>(null)
  const failed = lost || (wish.mode === 'ship' && wish.look !== 'free' && (missing === 'ship' || (missing === 'cabin' && wish.look === 'cabin')))
  const [size, setSize] = useState({ width: 0, height: 0 })
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null)
  const director = useRef<Director | null>(null)
  const { sound, muted, toggle } = useFlightSound(failed)
  const { mode, leg, spot } = wish, now = stopFor(wish), aboard = mode === 'ship' && !wish.opening && now !== 'free'

  const shared = shareJourney(wish, dials, news?.position ?? start.position)
  if (tried) shared.tried = true
  useShareableState({ state: shared })
  useShareCapture(useCallback(() => director.current?.snapshot() ?? null, []))
  const ask = (next: Partial<Wish>) => setWish(was => ({ ...was, ...next }))
  const dial = (next: Partial<Dials>) => {
    setHeading(null)
    director.current?.dial(next)
    setDials(was => ({ ...was, ...next }))
  }

  useEffect(() => observeWorldReducedMotion(() => {
    const still = worldPrefersReducedMotion()
    setCalm(still)
    if (still) setWish(was => ({ ...was, playing: false }))
  }), [])

  useEffect(() => {
    if (failed) return
    const small = window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 720
    let made: Director
    try {
      const { wish, dials, position } = first.current
      made = new Director(canvas.current!, wish, dials, FOLDER, small, position, worldPrefersReducedMotion())
    } catch (error) { console.warn('black hole', error); setLost(true); return }
    director.current = made
    made.onPick = picked => {
      setHeading(null)
      setPanel(false)
      setMiss(typeof picked === 'string' ? picked : null)
      if (typeof picked !== 'string') { setTried(true); haptic('tick') }
      ask({ source: typeof picked === 'string' ? undefined : picked })
    }
    made.onNews = next => {
      // Keep sound live, but let an unchanged disc view keep its card and SVG.
      setNews(was => next.ring && next.ring === was?.ring ? was : next)
      sound.hear({ ...next, offset: next.ring?.source && next.ring.path?.offset })
      setDials(was => was.at === next.at && was.bend === next.bend && was.along === next.along ? was : { at: next.at, bend: next.bend, along: next.along })
      if (next.ended) setWish(was => was.playing && was === made.wish ? { ...was, playing: false } : was)
    }
    made.onSky = setSky
    made.onMissing = setMissing
    const watch = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width && height) { made.resize(width, height); setSize({ width, height }) }
    })
    watch.observe(box.current!)
    let frame = 0, last = 0, seen = false
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      if (document.hidden) { last = 0; return }
      const ms = last ? now - last : 16
      last = now
      try {
        if (made.frame(ms) && !seen) {
          seen = true
          box.current?.setAttribute('data-lit', 'true')
          controls.completeOnboarding()
        }
      } catch (error) { console.warn('black hole', error); cancelAnimationFrame(frame); setLost(true) }
    }
    frame = requestAnimationFrame(draw)
    const contextLost = (event: Event) => { event.preventDefault(); cancelAnimationFrame(frame); setLost(true) }
    const surface = canvas.current!
    surface.addEventListener('webglcontextlost', contextLost)
    return () => {
      surface.removeEventListener('webglcontextlost', contextLost)
      cancelAnimationFrame(frame)
      watch.disconnect()
      made.dispose()
      director.current = null
    }
    // The picture is made once. Wishes reach it through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failed])

  useEffect(() => { director.current?.setCalm(calm) }, [calm])
  useEffect(() => { director.current?.tell(wish) }, [wish])

  const enter = (stop: Stop) => {
    const next = scene(stop, calm || lost)
    first.current = next
    if (failed) { setNews(null); setMissing(null) }
    setPanel(false)
    setTried(false)
    setMiss(null)
    setHeading(null)
    setDials(next.dials)
    setWish(next.wish)
    director.current?.cue(next.wish, next.dials)
  }
  const play = () => {
    setTried(true)
    if (mode === 'photo' && dials.at >= 1) dial({ at: 0 })
    if (now === 'pass' && dials.along >= 1) dial({ along: 0 })
    ask({ playing: !wish.playing })
  }
  const bend = (goal: 0 | 1) => {
    setMiss(null)
    setTried(true)
    if (calm) dial({ bend: goal })
    else { setHeading(goal); director.current?.bendTo(goal) }
  }
  const reveal = () => { setTried(true); ask({ gone: !wish.gone }) }
  const keys = (event: KeyboardEvent) => {
    // The shared guide owns the unmodified left and right arrows.
    const made = director.current
    if (!made || event.altKey || event.metaKey || event.ctrlKey) return
    const key = event.key.toLowerCase()
    if (!event.shiftKey && (key === 'arrowleft' || key === 'arrowright')) return
    const step = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1], a: [-1, 0], d: [1, 0], w: [0, -1], s: [0, 1] }[key]
    if (step) made.turn(step[0] * 5, step[1] * 3)
    else if (key === '+' || key === '=') made.zoom(1.12)
    else if (key === '-') made.zoom(1 / 1.12)
    else return
    if (now === 'free') setTried(true)
    event.preventDefault()
  }

  const ring = mode === 'ring' && !failed && !panel && news?.ring?.spot === spot && news.ring.source === wish.source ? news.ring : null
  const demonstrate = () => {
    // Even a second press during the camera flight should demonstrate the ray.
    ask({ source: ring?.sample ?? sampleSource(11 * Math.PI / 180) })
    setPanel(false)
    bend(0)
  }
  const moves: Record<Stop, Omit<Step<Chapter>, 'id' | 'enter'>> = {
    see: { chapter: 'ship', title: tx('看清一个黑洞') },
    near: { chapter: 'ship', title: tx('靠近黑洞') },
    cabin: { chapter: 'ship', title: tx('进舱'), seconds: 8 },
    drift: { chapter: 'ship', title: tx('熄火'), seconds: 13 },
    pass: { chapter: 'ship', title: tx('飞越'), seconds: 30 },
    arch: { chapter: 'ring', title: tx('光环从哪来'), show: demonstrate },
    faces: { chapter: 'ring', title: tx('看见盘的两面') },
    sky: { chapter: 'sky', title: tx('没有气体的黑洞'), show: reveal, seconds: 9 },
    photo: { chapter: 'photo', title: tx('第一张黑洞照片'), show: () => {
      if (calm) { setTried(true); dial({ at: 1 }) } else play()
    }, seconds: tried ? 11 : 6 },
    free: { chapter: 'free', title: tx('你来飞'), show: () => { setTried(true); director.current?.dive() } },
  }
  const steps = stops.map(id => ({ ...moves[id], id, enter: () => enter(id) }))
  const story = tell({ tx, en, wish, dials, news, sky, reveal, bend, heading, retry: () => director.current?.fetchSky(), paint: () => ask({ tint: !wish.tint }) })
  const notice = miss === 'sky' ? tx('这条视线没有碰到薄盘。试试看亮弧。')
    : miss === 'shadow' ? tx('这里是影子。换到上方的亮弧试试。')
    : miss === 'multiple' ? tx('这里有多重像。请点旁边较宽的亮弧。') : null
  const playWord = wish.playing ? tx('暂停') : tx('播放')
  const days = tidy(daysPerSecond(news?.rate ?? GAS_RATE))
  const pace = `${tx('画面里 1 秒约等于')} ${days} ${en && days === '1' ? 'day' : tx('天')}`
  const still = mode === 'ring' && dials.bend < .5 ? flatStill : aboard && wish.look === 'cabin' ? cabinStill : stills[now]
  const retry = () => {
    first.current = { wish, dials, position: news?.position ?? start.position }
    setMissing(null)
    setPanel(false)
    setLost(false)
  }
  const change = () => { setPanel(false); ask({ look: nextLook(wish.look) }) }

  return (
    <WorldStage id="black-hole-flyby" label={tx('看清一个黑洞')} controls={controls} shade={wish.opening ? 'side' : 'ends'}>
      <div ref={box} className="bh-stage" data-step={now} data-ray={!!ring?.source || undefined} data-photo={(mode === 'photo' && dials.at < .3) || undefined} onKeyDown={keys}
        onPointerMove={event => { if (!tried && now === 'free' && event.buttons) setTried(true) }}
        onWheel={() => { if (now === 'free') setTried(true) }}>
        {failed ? <img src={still} alt={tx('黑洞和它周围发光的盘')} /> : (
          <canvas ref={canvas} tabIndex={0} role="img" aria-label={mode === 'ring'
            ? tx('点亮弧追光。拖动或按 W、A、S、D 转动视角。')
            : mode === 'sky' ? tx('一个黑洞挡在银河前面，星光绕着它弯成一圈。拖动可以移动黑洞。') : tx('黑洞和它周围发光的盘。拖动可以换个角度看。')} />
        )}
      </div>
      {ring?.spots && <Labels spots={ring.spots} size={size} bend={dials.bend} tint={wish.tint} tx={tx} />}
      {ring && (ring.source
        ? <LightPath tx={tx} size={size} source={ring.source} path={ring.path} bend={dials.bend}
            flat={heading === null ? dials.bend < .5 : heading === 0} change={bend} close={() => ask({ source: undefined })} />
        : <RayPins tx={tx} size={size} ring={ring} choose={at => director.current?.choose(at)} />)}

      <WorldTitle key={now} opening={wish.opening} title={story.title} text={failed ? tx('暂时只能显示静态画面。') : notice ?? story.text} more={failed ? null : story.facts}>
        {failed ? <Action outline icon={ArrowCounterClockwise} onClick={retry}>{tx('重新加载')}</Action> : wish.opening
          ? <Action outline icon={Planet} onClick={() => enter('arch')}>{tx('追一道弧光')}</Action> : story.action}
      </WorldTitle>

      {!failed && mode === 'photo' && (
        <Transport label={tx('从模糊到清楚')} value={dials.at} onChange={at => { setTried(true); ask({ playing: false }); dial({ at }) }} playing={wish.playing} onPlay={play} playLabel={playWord} start={tx('模糊')} end={tx('看清')} />
      )}
      {!failed && mode === 'ring' && (
        <Transport label={tx('光弯多少')} value={dials.bend} onChange={bend => { setTried(true); setMiss(null); dial({ bend }) }} start={tx('光走直线')} end={tx('光会弯')} />
      )}
      {!failed && mode === 'ship' && !wish.opening && (
        leg === 'hover' ? (
          <Transport label={tx('离黑洞多远')} value={hoverShare(Math.min(HOVER.max, now === 'free' ? news?.r ?? wish.hover : wish.hover))}
            onChange={share => { if (now === 'free') setTried(true); director.current?.useDistanceSlider(); ask({ hover: hoverAt(share) }) }} start={tx('贴近')} end={tx('远处')} />
        ) : leg === 'drift' ? (
          <Transport label={tx('时间快慢')} value={wish.pace} min={.25} max={3} step={.05} onChange={pace => ask({ pace })} playing={wish.playing} onPlay={play} playLabel={playWord} start={tx('慢')} end={tx('快')} />
        ) : (
          <Transport label={tx('飞到哪里')} value={dials.along} onChange={along => { ask({ playing: false }); dial({ along }) }} playing={wish.playing} onPlay={play} playLabel={playWord} start={tx('飞来')} end={tx('飞走')} />
        )
      )}

      {panel && !failed && (
        <Card title={mode === 'ship' ? tx('飞行设置') : tx('哪些是真的')} onClose={() => setPanel(false)} closeLabel={tx('关闭')}>
          <Action outline icon={ArrowCounterClockwise} onClick={() => { director.current?.home(); setPanel(false) }}>{tx('视角复位')}</Action>
          {mode === 'ship' && <>
            <Choice label={tx('引力与运动引起的变色')} options={[{ id: 'on', label: tx('开') }, { id: 'off', label: tx('关') }]} value={wish.colourShift ? 'on' : 'off'} onChange={id => ask({ colourShift: id === 'on' })} />
            <label className="bh-field"><span>{tx('盘的颜色（示意）')}</span><Slider label={tx('盘的颜色（示意）')} value={wish.warmth} min={.8} max={2.4} step={.02} onChange={warmth => ask({ warmth })} /></label>
            {leg === 'pass' && <label className="bh-field"><span>{tx('时间快慢')}</span><Slider label={tx('时间快慢')} value={wish.pace} min={.25} max={3} step={.05} onChange={pace => ask({ pace })} /></label>}
            <p>{pace}</p>
          </>}
          <details className="bh-notes" open={mode !== 'ship'}>
            <summary>{tx('模拟依据')}</summary>
            <p>{tx('光线按广义相对论逐条计算，引力和气体运动会改变光的方向、颜色和亮度。')}</p>
            <p>{tx('这是一个不自转的黑洞。自转会改变影子和盘的形状。')}</p>
            <p>{tx('内盘画得像纸一样薄，外缘有起伏。真实的气体分布可能厚得多。颜色和转速经过调整。')}</p>
            {mode === 'ring' && <p>{tx('光路示意把盘看成薄片。实线是光路，虚线是直视方向。标记固定在盘上的一处，气体会流过这里。')}</p>}
            <p>{tx('背景来自银河照片。我们移除亮星，按星表逐颗画回去，再设定整片星空的位置和亮度。')}</p>
            <p>{tx('黑洞的质量取 M87 中心黑洞的估计值，约为太阳的 65 亿倍。速度以当地悬停的观察者为准。')}</p>
            <p>{tx('飞船长约 90 米，画面按比例放大了飞船。船身随吸积盘和星光实时变亮、变暗。')}</p>
            <p>{tx('太空里听不见声音。引擎、气流和低鸣由程序合成，随镜头和飞行状态变化。')}</p>
          </details>
          <Credit tx={tx} />
        </Card>
      )}

      <StepBar world="black-hole-flyby" label={tx('选择旅程')} steps={steps} now={now} shown={tried || failed} chapters={[
        { id: 'ship', label: tx('飞船'), icon: RocketLaunch },
        { id: 'ring', label: tx('光环'), icon: Planet },
        { id: 'sky', label: tx('星空'), icon: Sparkle },
        { id: 'photo', label: tx('照片'), icon: Aperture },
        { id: 'free', label: tx('自己飞'), icon: NavigationArrow },
      ]} />
      <Credit tx={tx} />
      {!failed && !panel && <Hint>{mode === 'sky' ? tx('拖着黑洞划过银河') : aboard && wish.look !== 'round' ? tx('拖动，朝四周看') : tx('拖动换个角度 · 滚轮或双指缩放')}</Hint>}
      {!failed && (
        <Tools>
          {aboard && <button type="button" className="bh-camera wk-glass" aria-label={tx('换视角')} onClick={change}>
            <CameraRotate aria-hidden="true" /><span>{tx('换视角')}</span>
          </button>}
          <Tool icon={muted ? SpeakerSlash : SpeakerHigh} label={muted ? tx('打开声音') : tx('静音')} pressed={muted} onClick={toggle} />
          <Tool icon={mode === 'ship' ? SlidersHorizontal : Info} label={mode === 'ship' ? tx('飞行设置') : tx('哪些是真的')} pressed={panel} onClick={() => setPanel(!panel)} />
        </Tools>
      )}
    </WorldStage>
  )
}

/** This world owns the sound. Only user gestures start a context. */
function useFlightSound(failed: boolean) {
  const { muted, toggleMuted } = useSiteBgm()
  // The observer needs no audio context. Only toggle playback after a gesture.
  const [sound] = useState(createFlybyAudio)
  const unlocked = useRef(false)
  const turn = useCallback((on: boolean) => {
    if (on) unlocked.current = true
    if (sound.running !== on) sound.toggle()
  }, [sound])
  useEffect(() => {
    if (muted || failed) { turn(false); return }
    const start = () => turn(!document.hidden)
    const rest = () => { if (unlocked.current) start() }
    rest()
    document.addEventListener('pointerdown', start)
    document.addEventListener('keydown', start)
    document.addEventListener('visibilitychange', rest)
    return () => {
      document.removeEventListener('pointerdown', start)
      document.removeEventListener('keydown', start)
      document.removeEventListener('visibilitychange', rest)
    }
  }, [muted, failed, turn])
  useEffect(() => () => sound.dispose(), [sound])
  return { sound, muted, toggle: () => { toggleMuted(); turn(muted) } }
}

const far = (r: number) => r < 10 ? r.toFixed(r < 2 ? 2 : 1) : String(Math.round(r))
type Story = { title: string; text: string; facts?: ReactNode; action?: ReactNode }

function tell({ tx, en, wish, dials, news, sky, heading, bend, reveal, retry, paint }: {
  tx: Tx; en: boolean; wish: Wish; dials: Dials; news: News | null; sky: Sky; heading: 0 | 1 | null
  bend: (goal: 0 | 1) => void; reveal: () => void; retry: () => void; paint: () => void
}): Story {
  const { mode, spot, leg } = wish
  if (wish.opening) return {
    title: tx('看清一个黑洞'),
    text: tx('光经过它身边会拐弯。跟着飞船靠过去，看看它头顶那道弧光是从哪里来的。'),
  }
  if (mode === 'photo') {
    if (dials.at < .03 && !wish.playing) return { title: tx('第一张黑洞照片'), text: tx('把模拟画面模糊到 2019 年望远镜的分辨率，光环就只剩下这一圈橙色。') }
    if (dials.at < .38) return { title: tx('先去掉模糊'), text: tx('正对着盘看，亮环绕着一块暗影。真实的望远镜还看不到这么细。') }
    if (dials.at < .97) return { title: tx('再绕到侧面'), text: tx('镜头慢慢贴近平盘，远端的光却一直悬在黑洞上方。') }
    return { title: tx('同一个盘，变了模样'), text: tx('从一圈模糊的橙光，到眼前这道弧线，每一条光线都由程序算出。') }
  }
  if (mode === 'ring') {
    if (spot === 'far' && dials.bend < .1) return {
      title: tx('盘底藏起来了'),
      text: tx('光线走直后，你只能看到盘朝上的一面。把滑杆向右拉，让盘底的光绕回来。'),
      action: <Action outline icon={ArrowUp} onClick={() => bend(1)}>{tx('让光弯回来')}</Action>,
    }
    if (spot === 'far') return {
      title: tx('一眼看见盘的两面'),
      text: wish.tint ? tx('金色是盘面，蓝色是盘底。分别点上下两道弧，看看光走了哪条路。') : tx('上方的弧光来自盘面，下方的弧光来自盘底。试着把它们涂成两种颜色。'),
      action: <Action outline icon={PaintBrush} onClick={paint}>{wish.tint ? tx('恢复原色') : tx('标出两面')}</Action>,
    }
    const flat = heading === null ? dials.bend < .5 : heading === 0
    return {
      title: flat ? tx('原来是一张平盘') : tx('头顶的光从哪来？'),
      text: flat ? tx('只把引力调小，光就渐渐走直，悬在头顶的弧线落回了盘的远端。') : tx('点一下头顶的弧光，再把光拉直。它落在盘的哪一边？'),
      action: <Action outline icon={flat ? ArrowUp : ArrowDown} onClick={() => bend(flat ? 1 : 0)}>{flat ? tx('让光弯回来') : tx('让光走直线')}</Action>,
    }
  }
  if (mode === 'sky') {
    if (sky === 'failed') return { title: tx('银河照片没有取到'), text: tx('检查一下网络，再试一次。'), action: <Action outline icon={ArrowCounterClockwise} onClick={retry}>{tx('再试一次')}</Action> }
    if (sky === 'waiting') return { title: tx('如果它周围没有气体'), text: tx('正在取银河的照片…') }
    return {
      title: wish.gone ? tx('银河本来的样子') : tx('如果它周围没有气体'),
      text: wish.gone ? tx('移开黑洞，刚才挤成一圈的星光又散回银河。') : tx('黑洞自己不发光。拖着它划过银河，看看哪些星星会绕成一圈。'),
      action: <Action outline icon={wish.gone ? ArrowDown : ArrowUp} onClick={reveal}>{wish.gone ? tx('放回黑洞') : tx('把黑洞拿走')}</Action>,
    }
  }

  const r = news?.r ?? wish.hover
  const here: [string, string, string] = [tx('离黑洞中心'), far(r), tx('倍黑洞半径')]
  const clock: [string, string, string] = [tx('你过 1 小时，远方多过'), extraPerHour(news?.clock ?? hoverClock(r), en), '']
  if (wish.look === 'free') return {
    title: tx('你来飞'),
    text: tx('拖动绕到盘底，或向左拉近。越靠近黑洞，留给星空的地方就越小。'),
    facts: <Facts items={[here, clock]} />,
  }
  if (leg === 'hover') {
    const weight = weightAt(r), cabin = wish.look === 'cabin'
    return {
      title: r < 1.65 ? tx('黑暗从四周合拢') : cabin ? tx('从舷窗看出去') : tx('靠近它，你的钟走慢了'),
      text: r < 1.65 ? tx('整片星空缩成了头顶一小块。') : cabin && wish.colourShift ? tx('迎面转来的气体更亮。拖动视线，光也在舷窗边缘流动。') : tx('悬停时，发动机要一直开着。再近一点，远处的钟会比你的快多少？'),
      facts: <Facts items={[here, [tx('相当地球体重'), weight < 10 ? weight.toFixed(1) : String(Math.round(weight)), tx('倍')], clock]} />,
    }
  }
  const speed: [string, string, string] = [tx('你的速度'), String(Math.round((news?.speed ?? 0) * 100)), tx('% 光速')]
  const facts = <Facts items={[here, speed, clock]} />
  if (leg === 'drift') return {
    title: tx('熄火后，你失重了'),
    text: tx('飞船已有足够的侧向速度。发动机一停，它一边下落，一边绕着黑洞转。'),
    facts,
  }
  const { along } = dials
  return {
    title: along < passNearest - .07 ? tx('从远处飞来') : along < passNearest + .07 ? tx('在最近处转弯') : along < .97 ? tx('再飞回远处') : tx('黑洞渐渐远去'),
    text: tx('这次飞得更快。航线偏离黑洞中心，飞船转过弯，还能飞向远方。'),
    facts,
  }
}

function Facts({ items }: { items: Array<[string, string, string]> }) {
  return <dl className="bh-facts">{items.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl>
}

function Choice<Id extends string>({ label, options, value, onChange }: { label: string; options: readonly { id: Id; label: string }[]; value: Id; onChange: (id: Id) => void }) {
  return (
    <div className="bh-field" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="bh-choice">{options.map(option => <button key={option.id} type="button" aria-pressed={option.id === value} onClick={() => onChange(option.id)}>{option.label}</button>)}</div>
    </div>
  )
}

/** Who took the pictures of the Milky Way. Not marked as an overlay on purpose: it stays when the controls are hidden.
 * Phones have no room for it below the buttons. They show it on the first page and in front of the Milky Way, and keep it in the card. */
function Credit({ tx }: { tx: Tx }) {
  const link = (href: string, text: string) => <a href={href} target="_blank" rel="noreferrer">{text}</a>
  return (
    <p className="bh-credit">
      {tx('银河影像')} {link('https://www.eso.org/public/images/eso0932a/', 'ESO/S. Brunier')}{tx('、')}{link('https://www.eso.org/public/images/eso0934a/', 'ESO/S. Guisard')} ({link('https://www.eso.org/~sguisard', 'www.eso.org/~sguisard')}){tx('，')}{link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}{tx('，有改动')}
    </p>
  )
}

/** Names on the picture, with a thin line to the part they mean. */
function Labels({ spots: found, size, bend, tint, tx }: { spots: Spots; size: { width: number; height: number }; bend: number; tint: boolean; tx: Tx }) {
  const bent = bend > .9, flat = bend < .1, { width: w, height: h } = size, phone = w <= 720 || w <= .9 * h
  // The text already describes the two faces. Omit the leader lines when
  // there is no space for them between the title and the scrubber.
  if (!w || h <= 510 || (phone && h < 700) || (!bent && !flat)) return null
  const at = (spot?: { x: number; y: number }) => spot && { x: (spot.x + 1) / 2 * w, y: (1 - spot.y) / 2 * h }
  const over = at(found.over), under = at(found.under), near = at(found.near), shadow = at(found.shadow)
  const reach = phone ? 58 : Math.min(150, w * .1), rise = phone ? 66 : 92
  /** About how wide a line of words comes out. */
  const wide = (words: string, size: number) => [...words].reduce((sum, letter) => sum + (letter > '\u2e80' ? 1 : .55), 0) * size
  type Item = { key: string; from: { x: number; y: number }; to: { x: number; y: number }; title: string; note?: string; tone?: 'warm' | 'cool' }
  const items: Item[] = []
  if (over) items.push({ key: 'over', from: over, to: { x: over.x + reach, y: over.y - rise }, title: tx('盘的远端，朝上的一面'), note: bent ? tx('光从黑洞上方绕过来') : tx('就平躺在后面'), tone: tint ? 'warm' : undefined })
  if (bent && under) items.push({ key: 'under', from: under, to: { x: under.x + reach, y: under.y + rise * .72 }, title: tx('盘的远端，朝下的一面'), note: tx('你看见了它的肚皮'), tone: tint ? 'cool' : undefined })
  if (flat && near) items.push({ key: 'near', from: near, to: { x: near.x + reach, y: near.y + rise * .8 }, title: tx('盘的近端'), tone: tint ? 'warm' : undefined })
  const visible = items.filter(({ from, to }) => {
    if (from.x < 8 || from.x > w - 8 || from.y < 8 || from.y > h - 8) return false
    const first = phone ? 276 : 92, last = h - (phone ? 192 : 174)
    const target = Math.min(last, Math.max(first, to.y))
    if (Math.abs(target - to.y) > rise * .77) return false
    to.y = target
    return true
  })
  for (const item of visible) item.to.x = Math.min(item.to.x, w - 20 - Math.max(wide(item.title, phone ? 13 : 14), wide(item.note ?? '', 12)))
  return (
    <div className="bh-labels" data-experience-overlay="true" aria-hidden="true">
      <svg width={w} height={h}>{visible.map(({ key, from, to }) => <g key={key}><line x1={from.x} y1={from.y} x2={to.x} y2={to.y} /><circle cx={from.x} cy={from.y} r={3.5} /></g>)}</svg>
      {visible.map(({ key, to, title, note, tone }) => <p key={key} data-tone={tone} style={{ left: to.x + 8, top: to.y } as CSSProperties}><b>{title}</b>{note && <span>{note}</span>}</p>)}
      {bent && shadow && !phone && w > 960 && h > 650 && <p className="is-shadow" style={{ left: shadow.x, top: shadow.y } as CSSProperties}><b>{tx('影子')}</b><span>{tx('宽度约是黑洞本身的 2.6 倍')}</span></p>}
    </div>
  )
}
