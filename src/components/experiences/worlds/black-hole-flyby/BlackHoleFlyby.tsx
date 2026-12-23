import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { Aperture, ArrowCounterClockwise, ArrowDown, ArrowRight, ArrowUp, Eye, Info, MagnifyingGlassMinus, PaintBrush, Planet, RocketLaunch, SlidersHorizontal, Sparkle } from '@phosphor-icons/react'

import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Slider, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { useSiteBgm } from '~/lib/site-bgm'
import { observeWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import farStill from './assets/still-far.webp?url'
import flatStill from './assets/still-flat.webp?url'
import nearStill from './assets/still-near.webp?url'
import skyStill from './assets/still-sky.webp?url'
import { createFlybyAudio, type FlybyAudio } from './black-hole-flyby-audio'
import { Director, GAS_RATE, HOVER, legs, looks, modes, passNearest, spots, type Dials, type Leg, type Look, type ModeId, type News, type Wish } from './director'
import { hoverClock, SUNS, weightAt } from './orbit'
import { extraPerHour, daysPerSecond, hoverAt, hoverShare, tidy } from './readout'
import type { Spots } from './trace'
import './styles/BlackHoleFlyby.css'

/** Milky Way pictures and the star list. Large, so they come from the asset store and only when that view opens. */
const FOLDER = '/assets/black-hole-flyby/v1/'

const legWords: Record<Leg, string> = { hover: '悬停', drift: '熄火', pass: '飞越' }
const lookWords: Record<Look, string> = { front: '看黑洞', side: '侧舷', above: '俯看', ahead: '前方', behind: '回望' }
const quiet = (value: number) => Math.round(value * 100) / 100

export function BlackHoleFlyby({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n()
  const en = useI18n().locale === 'en'
  const incoming = useIncomingShareState()
  const arrived = useArrivedFromShare()
  const [calm, setCalm] = useState(worldPrefersReducedMotion)
  const [wish, setWish] = useState<Wish>(() => {
    const mode = readOption(incoming, 'mode', modes, 'photo')
    return {
      mode, spot: readOption(incoming, 'spot', spots, 'near'), tint: readBoolean(incoming, 'tint', false),
      leg: readOption(incoming, 'leg', legs, 'hover'), hover: readNumber(incoming, 'r', 9.5, HOVER), playing: mode === 'ship' && readOption(incoming, 'leg', legs, 'hover') === 'drift' && !worldPrefersReducedMotion(), pace: 1,
      look: readOption(incoming, 'look', looks, 'front'), rocket: readBoolean(incoming, 'ship', true), colourShift: readBoolean(incoming, 'shift', true), warmth: readNumber(incoming, 'warmth', 1, { min: .8, max: 2.4 }),
      gone: false, opening: mode === 'photo' && readNumber(incoming, 'at', 0, { min: 0, max: 1 }) === 0,
    }
  })
  const [dials, setDials] = useState<Dials>(() => ({ at: readNumber(incoming, 'at', 0, { min: 0, max: 1 }), bend: readNumber(incoming, 'bend', 1, { min: 0, max: 1 }), along: readNumber(incoming, 'along', 0, { min: 0, max: 1 }) }))
  const [news, setNews] = useState<News | null>(null)
  /** The visitor has seen the ring fall flat. */
  const [flattened, setFlattened] = useState(dials.bend < .1)
  /** Where the bending is heading by itself, after a press of the button. */
  const [heading, setHeading] = useState<0 | 1 | null>(null)
  const [panel, setPanel] = useState<'info' | 'tune' | null>(null)
  const [sky, setSky] = useState<'waiting' | 'shown' | 'failed'>('waiting')
  const [failed, setFailed] = useState(false)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const box = useRef<HTMLDivElement>(null), gasCanvas = useRef<HTMLCanvasElement>(null), skyCanvas = useRef<HTMLCanvasElement>(null)
  const director = useRef<Director | null>(null), sound = useRef<FlybyAudio | null>(null)
  const first = useRef({ wish, dials }), touched = useRef(arrived)
  const { mode, leg, spot } = wish

  useShareableState({
    state: {
      mode,
      ...(mode === 'photo' ? { at: quiet(dials.at) } : mode === 'ring' ? { spot, bend: quiet(dials.bend), tint: wish.tint } : {}),
      ...(mode === 'ship' ? { leg, look: wish.look, ship: wish.rocket, shift: wish.colourShift, warmth: quiet(wish.warmth), ...(leg === 'hover' ? { r: quiet(wish.hover) } : leg === 'pass' ? { along: quiet(dials.along) } : {}) } : {}),
    },
  })
  useShareCapture(useCallback(() => director.current?.snapshot() ?? null, []))

  const ask = useCallback((next: Partial<Wish>) => setWish(was => ({ ...was, ...next })), [])
  const dial = useCallback((next: Partial<Dials>) => { setHeading(null); director.current?.dial(next); setDials(was => ({ ...was, ...next })) }, [])

  useEffect(() => observeWorldReducedMotion(() => setCalm(worldPrefersReducedMotion())), [])

  useEffect(() => {
    const small = window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 720
    let made: Director
    try { made = new Director(gasCanvas.current!, skyCanvas.current!, first.current.wish, first.current.dials, FOLDER, small) } catch (error) { console.warn('black hole', error); setFailed(true); return }
    director.current = made
    made.onNews = next => {
      setNews(next)
      setDials(was => was.at === next.at && was.bend === next.bend && was.along === next.along ? was : { at: next.at, bend: next.bend, along: next.along })
      if (next.ended) setWish(was => was.playing ? { ...was, playing: false } : was)
    }
    made.onSky = setSky
    const watch = new ResizeObserver(([entry]) => { const { width, height } = entry.contentRect; if (width && height) { made.resize(width, height); setSize({ width, height }) } })
    watch.observe(box.current!)
    let frame = 0, last = 0, seen = false
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      if (document.hidden) { last = 0; return }
      const ms = last ? now - last : 16
      last = now
      try { if (made.frame(ms) && !seen) { seen = true; box.current?.setAttribute('data-lit', 'true'); controls.completeOnboarding() } } catch (error) { console.warn('black hole', error); cancelAnimationFrame(frame); setFailed(true) }
    }
    frame = requestAnimationFrame(draw)
    const lost = (event: Event) => { event.preventDefault(); cancelAnimationFrame(frame); setFailed(true) }
    const canvases = [gasCanvas.current!, skyCanvas.current!]
    canvases.forEach(canvas => canvas.addEventListener('webglcontextlost', lost))
    return () => { canvases.forEach(canvas => canvas.removeEventListener('webglcontextlost', lost)); cancelAnimationFrame(frame); watch.disconnect(); made.dispose(); director.current = null }
    // The picture is made once; wishes reach it through the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { if (director.current) { director.current.calm = calm; director.current.wake() } }, [calm])
  useEffect(() => { director.current?.tell(wish) }, [wish])
  useEffect(() => { if (mode === 'ring' && dials.bend < .03) setFlattened(true) }, [mode, dials.bend])

  // The blurred ring clears by itself after a while, unless someone has started to play.
  useEffect(() => {
    if (calm || !wish.opening) return
    const timer = window.setTimeout(() => { if (!touched.current) ask({ opening: false, playing: true }) }, 7000)
    return () => window.clearTimeout(timer)
  }, [calm, wish.opening, ask])

  // Music starts with the first touch and obeys the speaker button in the header.
  const { muted } = useSiteBgm()
  useEffect(() => {
    const start = () => { if (muted) return; sound.current ??= createFlybyAudio(); if (!sound.current.running) sound.current.toggle() }
    if (muted) { if (sound.current?.running) sound.current.toggle(); return }
    if (touched.current && sound.current) start()
    document.addEventListener('pointerup', start); document.addEventListener('keydown', start)
    return () => { document.removeEventListener('pointerup', start); document.removeEventListener('keydown', start) }
  }, [muted])
  useEffect(() => () => { sound.current?.dispose(); sound.current = null }, [])
  const push = mode === 'ship' ? leg === 'hover' ? .2 + Math.min(.6, 1.6 / wish.hover) : .3 + (news?.speed ?? 0) * 1.1 : mode === 'ring' ? .28 : .16
  useEffect(() => { sound.current?.setIntensity(push) }, [push])

  const enter = (next: ModeId) => {
    if (next === mode && !wish.opening) return
    setPanel(null)
    if (next === 'photo') { dial({ at: 1 }); ask({ mode: next, opening: false, playing: false, gone: false }); return }
    setHeading(null)
    if (next === 'ring') { setFlattened(false); setDials(was => ({ ...was, bend: 1 })) }
    ask({ mode: next, opening: false, playing: false, gone: false, spot: 'near', tint: false })
  }
  const clear = () => { if (calm) { dial({ at: 1 }); ask({ opening: false }) } else ask({ opening: false, playing: true }) }
  const board = (next: Leg) => { setDials(was => ({ ...was, along: 0 })); ask({ leg: next, playing: next !== 'hover' && !calm, look: next === 'hover' && (wish.look === 'ahead' || wish.look === 'behind') ? 'front' : wish.look }) }
  const play = () => {
    if (mode === 'photo' && dials.at >= 1) dial({ at: 0 })
    if (mode === 'ship' && leg === 'pass' && dials.along >= 1) dial({ along: 0 })
    ask({ playing: !wish.playing })
  }
  const keys = (event: KeyboardEvent) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key], made = director.current
    if (!made) return
    if (step) { if (mode === 'sky') { made.galaxy?.nudge(step[0] * 1.5, -step[1] * 1.5); made.wake() } else made.turn(step[0] * 5, step[1] * 3); event.preventDefault() }
    if (event.key === '+' || event.key === '=') made.zoom(1.12)
    if (event.key === '-') made.zoom(1 / 1.12)
  }

  const story = tell({ tx, en, wish, dials, news, flattened, sky, clear, ask, enter, moving: heading !== null && Math.abs(dials.bend - heading) > .03, bend: goal => { if (calm) setDials(was => ({ ...was, bend: goal })); else setHeading(goal); director.current?.bendTo(goal) } })
  const playWord = wish.playing ? tx('暂停') : tx('播放')
  const days = tidy(daysPerSecond(news?.rate ?? GAS_RATE))
  const pace = `${tx('画面里 1 秒约等于')} ${days} ${en && days === '1' ? 'day' : tx('天')} · ${tx('黑洞重')} ${en ? SUNS / 1e9 : SUNS / 1e8} ${tx('亿个太阳')}`
  const shown = mode === 'sky' && sky === 'shown'
  const still = mode === 'sky' ? skyStill : mode === 'ring' ? dials.bend < .5 ? flatStill : spot === 'near' ? nearStill : farStill : mode === 'ship' ? nearStill : farStill

  return (
    <WorldStage id="black-hole-flyby" label={tx('看清一个黑洞')} controls={controls} shade={mode === 'sky' ? 'ends' : wish.opening ? 'side' : 'ends'}>
      <div ref={box} className="bh-stage" data-sky={shown || undefined} data-photo={(mode === 'photo' && dials.at < .3) || undefined} onPointerDown={() => { touched.current = true }} onKeyDown={keys}>
        {failed ? <img src={still} alt={tx('黑洞和它周围发光的盘')} /> : (
          <>
            <canvas ref={gasCanvas} tabIndex={shown ? -1 : 0} role="img" aria-label={tx('黑洞和它周围发光的盘。拖动可以换个角度看。')} />
            <canvas ref={skyCanvas} tabIndex={shown ? 0 : -1} role="img" aria-hidden={!shown} aria-label={tx('一个黑洞挡在银河前面，星光绕着它弯成一圈。拖动可以移动黑洞。')} />
          </>
        )}
      </div>
      {mode === 'ring' && spot === 'far' && !failed && news?.spots && !panel && <Labels spots={news.spots} size={size} bend={dials.bend} tint={wish.tint} tx={tx} />}

      <WorldTitle opening={wish.opening} title={story.title} text={story.text}>{story.extra}</WorldTitle>

      {mode === 'photo' && !wish.opening && !failed && (
        <Transport label={tx('从模糊到清楚')} value={dials.at} onChange={at => { ask({ playing: false }); dial({ at }) }} playing={wish.playing} onPlay={play} playLabel={playWord} start={tx('照片那么糊')} end={tx('看清')} />
      )}
      {mode === 'ring' && (
        <>
          <Tabs label={tx('站在哪里看')} value={spot} onChange={next => ask({ spot: next })} tabs={[{ id: 'near', label: tx('贴着盘') }, { id: 'far', label: tx('退远看') }]} />
          <Transport label={tx('光弯多少')} value={dials.bend} onChange={bend => dial({ bend })} start={tx('光走直线')} end={tx('光会弯')} note={tx('拖动改的是黑洞的质量，每一帧都重新算过')} />
        </>
      )}
      {mode === 'ship' && !failed && (
        <>
          <Tabs label={tx('怎么飞')} value={leg} onChange={board} tabs={legs.map(id => ({ id, label: tx(legWords[id]) }))} />
          {leg === 'hover' ? (
            <Transport label={tx('离黑洞多远')} value={hoverShare(wish.hover)} onChange={share => ask({ hover: hoverAt(share) })} start={tx('贴近')} end={tx('远处')} note={pace} />
          ) : leg === 'drift' ? (
            <Transport label={tx('时间快慢')} value={wish.pace} min={.25} max={3} step={.05} onChange={pace => ask({ pace })} playing={wish.playing} onPlay={play} playLabel={playWord} start={tx('慢')} end={tx('快')} note={pace} />
          ) : (
            <Transport label={tx('飞到哪里')} value={dials.along} onChange={along => { ask({ playing: false }); dial({ along }) }} playing={wish.playing} onPlay={play} playLabel={playWord} start={tx('飞来')} end={tx('飞走')} note={pace} />
          )}
        </>
      )}

      {panel === 'info' && (
        <Card title={tx('哪些是真的')} onClose={() => setPanel(null)} closeLabel={tx('关闭')}>
          <p>{tx('光线是按广义相对论一条条算的：怎样绕着黑洞拐弯，为什么一边亮一边暗，都算在里面。')}</p>
          <p>{tx('这是一个不自转的黑洞。真实的黑洞都在转，影子和盘的样子会有些不同。')}</p>
          <p>{tx('盘画得像纸一样薄。实际观测到的，更像厚厚的甜甜圈。')}</p>
          <p>{tx('盘的颜色是示意。真正的盘热得多，主要发紫外线和 X 射线。气体转动也加快了。')}</p>
          <p>{mode === 'sky' ? tx('这里的银河是真实照片，动手去掉了亮星，再一颗颗画回去。') : tx('背景里的星星是画的，不是真实星图。')}</p>
          {mode === 'ship' && <p>{tx('船上的数字按 65 亿个太阳那么重的黑洞算，和 M87 星系中心的差不多。速度是跟悬停在原地的人比。')}</p>}
          {mode === 'ship' && <p>{tx('飞船模型')} <a href="https://github.com/ebruneton/black_hole_shader" target="_blank" rel="noreferrer">Eric Bruneton</a> (BSD-3-Clause)</p>}
        </Card>
      )}
      {panel === 'tune' && (
        <Card title={tx('在船上')} onClose={() => setPanel(null)} closeLabel={tx('关闭')}>
          <Choice label={tx('朝哪边看')} options={(leg === 'hover' ? looks.slice(0, 3) : looks).map(id => ({ id, label: tx(lookWords[id]) }))} value={wish.look} onChange={look => ask({ look })} />
          <Choice label={tx('飞船')} options={[{ id: 'on', label: tx('显示') }, { id: 'off', label: tx('藏起来') }]} value={wish.rocket ? 'on' : 'off'} onChange={id => ask({ rocket: id === 'on' })} />
          <Choice label={tx('一边亮一边暗')} options={[{ id: 'on', label: tx('真实') }, { id: 'off', label: tx('关掉') }]} value={wish.colourShift ? 'on' : 'off'} onChange={id => ask({ colourShift: id === 'on' })} />
          <label className="bh-field"><span>{tx('盘的颜色（示意）')}</span><Slider label={tx('盘的颜色（示意）')} value={wish.warmth} min={.8} max={2.4} step={.02} onChange={warmth => ask({ warmth })} /></label>
          {leg === 'pass' && <label className="bh-field"><span>{tx('时间快慢')}</span><Slider label={tx('时间快慢')} value={wish.pace} min={.25} max={3} step={.05} onChange={pace => ask({ pace })} /></label>}
        </Card>
      )}

      <ModeBar label={tx('选择视角')} value={mode} onChange={enter} modes={[
        { id: 'photo', label: tx('看清'), icon: Aperture },
        { id: 'ring', label: tx('光环'), icon: Planet },
        { id: 'sky', label: tx('没有气体'), icon: Sparkle },
        { id: 'ship', label: tx('飞船'), icon: RocketLaunch },
      ]} />
      {mode === 'sky' && <Credit tx={tx} />}
      {!wish.opening && !failed && <Hint>{mode === 'sky' ? tx('拖着黑洞划过银河') : mode === 'ship' ? tx('拖动，朝四周看') : tx('拖动换个角度 · 滚轮或双指缩放')}</Hint>}
      {!wish.opening && (
        <Tools>
          {mode === 'ring' && !failed && <Tool icon={PaintBrush} label={tx('两面涂成两种颜色')} pressed={wish.tint} onClick={() => ask({ tint: !wish.tint })} />}
          {mode === 'ship' && !failed && <Tool icon={SlidersHorizontal} label={tx('船上的设置')} pressed={panel === 'tune'} onClick={() => setPanel(panel === 'tune' ? null : 'tune')} />}
          <Tool icon={Info} label={tx('哪些是真的')} pressed={panel === 'info'} onClick={() => setPanel(panel === 'info' ? null : 'info')} />
          {!failed && <Tool icon={ArrowCounterClockwise} label={tx('视角复位')} onClick={() => director.current?.home()} />}
        </Tools>
      )}
    </WorldStage>
  )
}

type Tx = (text: string) => string
type Story = { title: string; text: ReactNode; extra?: ReactNode }

/** The one title, the one sentence and the one button for whatever is on screen. */
function tell({ tx, en, wish, dials, news, flattened, moving, sky, clear, ask, enter, bend }: {
  tx: Tx; en: boolean; wish: Wish; dials: Dials; news: News | null; flattened: boolean; moving: boolean; sky: 'waiting' | 'shown' | 'failed'
  clear: () => void; ask: (next: Partial<Wish>) => void; enter: (mode: ModeId) => void; bend: (goal: 0 | 1) => void
}): Story {
  const { mode, spot, leg } = wish
  if (mode === 'photo') {
    if (wish.opening) return { title: tx('看清一个黑洞'), text: tx('我们算出一个黑洞，再把它模糊到 2019 年第一张黑洞照片的清晰度。'), extra: <Action primary icon={Eye} onClick={clear}>{tx('看清它')}</Action> }
    if (dials.at < .38) return { title: tx('先去掉模糊'), text: tx('真实的望远镜还看不到这么细。这幅画面从头到尾都是算出来的，不是照片。') }
    if (dials.at < .97) return { title: tx('再绕到侧面'), text: tx('从地球看 M87 的黑洞，几乎正对着盘。镜头往侧面绕，它就变了样子。') }
    return { title: tx('这是算出来的，不是照片'), text: tx('朝你转来的左边更亮。可头顶为什么竖着一道光？'), extra: <Action primary icon={ArrowRight} onClick={() => enter('ring')}>{tx('看看那道光')}</Action> }
  }
  if (mode === 'ring') {
    const flat = dials.bend < .03, full = dials.bend > .97
    const lay = <Action primary icon={ArrowDown} onClick={() => bend(0)}>{tx('让光走直线')}</Action>, raise = <Action primary icon={ArrowUp} onClick={() => bend(1)}>{tx('让光弯回来')}</Action>
    if (flat) return { title: tx('它原来是一张平盘'), text: spot === 'near' ? tx('盘没有弯，弯的是光。刚才竖在头顶的，就是盘的远端。') : tx('盘没有弯，弯的是光。头顶是盘的远端，脚下是它的肚皮。'), extra: raise }
    if (!full) return { title: tx('黑洞越轻，光弯得越少'), text: tx('盘和镜头都没有动，变的只有黑洞的质量。'), extra: moving ? undefined : flattened ? raise : lay }
    if (spot === 'far') return { title: tx('脚下那道，是盘的肚皮'), text: tx('光从黑洞底下绕过来，让你看见了盘朝下的一面。'), extra: lay }
    if (flattened) return { title: tx('盘没有弯，弯的是光'), text: tx('盘的远端躺在后面，光从黑洞上方绕过来，像竖在头顶。'), extra: <Action primary icon={MagnifyingGlassMinus} onClick={() => ask({ spot: 'far', tint: true })}>{tx('退远看，脚下还有一道')}</Action> }
    return { title: tx('头顶那道光是什么？'), text: tx('让光走直线，看它会变成什么。'), extra: lay }
  }
  if (mode === 'sky') {
    if (sky === 'failed') return { title: tx('银河照片没有取到'), text: tx('检查一下网络，再试一次。'), extra: <Action primary icon={ArrowCounterClockwise} onClick={() => { ask({ mode: 'ring' }); window.setTimeout(() => ask({ mode: 'sky' }), 60) }}>{tx('再试一次')}</Action> }
    if (sky === 'waiting') return { title: tx('如果它周围没有气体'), text: tx('正在取银河的照片…') }
    return wish.gone
      ? { title: tx('这才是银河本来的样子'), text: tx('刚才那圈光，全是这些星星。黑洞自己一点光也不发。'), extra: <Action primary icon={ArrowDown} onClick={() => ask({ gone: false })}>{tx('放回黑洞')}</Action> }
      : { title: tx('如果它周围没有气体'), text: tx('它自己不发光。你看见的，是身后的银河被弯成了一圈。'), extra: <Action icon={ArrowUp} onClick={() => ask({ gone: true })}>{tx('把黑洞拿走')}</Action> }
  }
  const still = leg === 'hover', r = still ? wish.hover : news?.r ?? 18, far: [string, string, string] = [tx('离黑洞中心'), r < 10 ? r.toFixed(r < 2 ? 2 : 1) : String(Math.round(r)), tx('倍黑洞半径')]
  const clock: [string, string, string] = [tx('你过 1 小时，远方多过'), extraPerHour(still ? hoverClock(r) : news?.clock ?? 1, en), '']
  if (still) {
    const weight = weightAt(r), heavy = weight > 9
    return {
      title: r < 1.65 ? tx('黑暗从四周合拢') : tx('越靠近黑洞，你的时间比远方走得越慢'),
      text: r < 1.65 ? tx('整片星空缩成了头顶一小块。') : heavy ? tx('你感觉不到，对表才知道。可这样的体重，没有人受得了。') : tx('你感觉不到，对表才知道。停在这里，发动机得一直开着。'),
      extra: <Facts items={[far, [tx('你的体重'), weight < 10 ? weight.toFixed(1) : String(Math.round(weight)), tx('倍')], clock]} />,
    }
  }
  const speed: [string, string, string] = [tx('你的速度'), String(Math.round((news?.speed ?? 0) * 100)), tx('% 光速')]
  if (leg === 'drift') return { title: tx('关掉发动机，你不会掉进去'), text: tx('不够快，飞不走；也不够慢，掉不下去。就一直绕着它转。'), extra: <Facts items={[far, speed, clock]} /> }
  const { along } = dials
  return {
    title: along < passNearest - .07 ? tx('从远处飞来') : along < passNearest + .07 ? tx('在最近处转弯') : along < .97 ? tx('再飞回远处') : tx('它在身后越缩越小'),
    text: tx('速度够快，又没有正对着它，转个弯就能逃向远处。'),
    extra: <Facts items={[far, speed, clock]} />,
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

/** Who took the pictures of the Milky Way. Not marked as an overlay on purpose: it stays when the controls are hidden. */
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
  const bent = bend > .9, flat = bend < .1, { width: w, height: h } = size, phone = w <= 720
  if (!w || h <= 510 || (!bent && !flat)) return null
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
  for (const item of items) item.to.x = Math.min(item.to.x, w - 20 - Math.max(wide(item.title, phone ? 13 : 14), wide(item.note ?? '', phone ? 11 : 12)))
  return (
    <div className="bh-labels" data-experience-overlay="true" aria-hidden="true">
      <svg width={w} height={h}>{items.map(({ key, from, to }) => <g key={key}><line x1={from.x} y1={from.y} x2={to.x} y2={to.y} /><circle cx={from.x} cy={from.y} r={3.5} /></g>)}</svg>
      {items.map(({ key, to, title, note, tone }) => <p key={key} data-tone={tone} style={{ left: to.x + 8, top: to.y } as CSSProperties}><b>{title}</b>{note && <span>{note}</span>}</p>)}
      {bent && shadow && !phone && <p className="is-shadow" style={{ left: shadow.x, top: shadow.y } as CSSProperties}><b>{tx('影子')}</b><span>{tx('宽度约是黑洞本身的 2.6 倍')}</span></p>}
    </div>
  )
}
