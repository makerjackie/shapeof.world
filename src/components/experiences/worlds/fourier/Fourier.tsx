import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowClockwise, ArrowCounterClockwise, Bird, CastleTurret, MusicNotes, PencilLine, ShareNetwork, SpeakerHigh, SpeakerSlash, Waves } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption, readPattern, type ShareState } from '~/lib/share-state'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { overshoot } from './circles'
import { CRANE } from './crane'
import { PIECE, PIECES, unpack } from './doodle'
import { Voice } from './sound'
import { METRE, MODES, MOST, still, Theatre, type Live, type ModeId } from './theatre'
import { share, type ToneId } from './tones'
import './styles/Fourier.css'

const START: Record<ModeId, number> = { crane: MOST.crane, draw: 999, sound: MOST.sound, tide: MOST.tide, wall: 12 }
/** The slider gives the first circles as much room as the last hundred. */
const toSlider = (n: number, most: number) => (most > 40 ? Math.log(n) / Math.log(most) : n), fromSlider = (v: number, most: number) => Math.max(1, Math.min(most, Math.round(most > 40 ? most ** v : v)))
/** One line through the whole desk. The modes of older links are its chapters. */
type StepId = 'open' | 'one' | 'draw' | 'flute' | 'violin' | 'moon' | 'sun' | 'port' | 'wall'
const size = (i: number) => Math.hypot(CRANE[i * 3 + 1], CRANE[i * 3 + 2])

export function Fourier({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), { locale } = useI18n(), incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const say = (text: string, words: Record<string, string | number>) => Object.entries(words).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), tx(text))
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) {
    const mode = readOption(incoming, 'mode', MODES, 'crane'), mine = mode === 'draw' ? unpack(Array.from({ length: PIECES }, (_, i) => readPattern(incoming, `d${i}`, new RegExp(`^[\\w-]{1,${PIECE}}$`), '')).join(''), readBoolean(incoming, 'back', false)) : null
    live.current = { mode, opened: readBoolean(incoming, 'opened', arrived), playing: !worldPrefersReducedMotion(), n: Math.round(readNumber(incoming, 'n', START[mode], { min: 1, max: 999 })), tone: readOption(incoming, 'tone', ['flute', 'violin'], 'flute'), mine, hand: still(), still: worldPrefersReducedMotion() }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [gift, setGift] = useState(() => !!live.current.mine), [missed, setMissed] = useState(false), [drawing, setDrawing] = useState(false), [told, setTold] = useState({ clock: 0, height: 0 }), [loud, setLoud] = useState(false), [broken, setBroken] = useState(false), [life, setLife] = useState(0), [grown, setGrown] = useState(false)
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), days = useRef<HTMLDivElement>(null), voice = useRef<Voice | null>(null), growing = useRef(0)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))
  const own = ui.mine?.chain.circles.length ?? 0, most = ui.mode === 'draw' ? Math.max(1, own) : MOST[ui.mode], n = Math.min(ui.n, most)
  const shared = useMemo((): ShareState => {
    const m = ui.mode
    if (m === 'crane') return ui.opened ? { mode: m, n } : { mode: m, opened: false }
    if (m === 'draw') return ui.mine ? { mode: m, back: ui.mine.back, ...(n < own ? { n } : {}), ...Object.fromEntries((ui.mine.code.match(new RegExp(`.{1,${PIECE}}`, 'g')) ?? []).map((p, i) => [`d${i}`, p])) } : { mode: m }
    return m === 'sound' ? { mode: m, tone: ui.tone, n } : { mode: m, n }
  }, [ui, n, own])
  useShareableState({ state: shared })

  const beat = useRef(0)
  const tick = useCallback((delta: number) => {
    const t = theatre.current; if (!t) return; beat.current += delta; if (beat.current < 0.1) return; beat.current = 0
    setTold({ clock: t.told.clock, height: t.told.height }); setDrawing(t.told.drawing)
  }, [])
  const dates = useMemo(() => new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'zh-CN', { timeZone: 'America/Anchorage', month: locale === 'en' ? 'short' : 'long', day: 'numeric' }), [locale]), today = tx('今天'), bodies = [tx('月亮'), tx('太阳')], names = useRef({ dates, today, bodies }); names.current = { dates, today, bodies }
  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, live.current) } catch (e) { console.warn(e); setBroken(true); return }
    t.onTick = tick; t.onDoodle = mine => { setGift(false); setMissed(!mine && !t.busy); change({ mine, n: 999, playing: true }) }
    t.onDays = (at, wheels) => {
      const box = days.current; if (!box) return; box.hidden = !at; if (!at) return
      const pace = Math.max(1, Math.ceil(62 / Math.max(1, (at[1]?.x ?? 999) - (at[0]?.x ?? 0)))), wide = host.current?.clientWidth ?? 999, tags = [...wheels.map((w, i) => ({ y: w.y, x: Math.max(26, Math.min(wide - 26, w.x)), name: names.current.bodies[i], wheel: true })), ...at.filter(q => q.day % pace === 0 && q.x > 26).map(q => ({ ...q, name: q.day === 0 ? names.current.today : names.current.dates.format(t.now + q.day * 864e5), wheel: false }))]
      while (box.children.length < tags.length) box.appendChild(document.createElement('span'))
      ;[...box.children].forEach((el, i) => { const s = el as HTMLElement, q = tags[i]; s.hidden = !q; if (!q) return; if (s.textContent !== q.name) s.textContent = q.name; s.classList.toggle('is-wheel', q.wheel); s.style.transform = `translate(${q.x.toFixed(1)}px, ${q.y.toFixed(1)}px) translate(-50%, -50%)` })
    }
    const c = canvas.current!, lost = (e: Event) => e.preventDefault(), back = () => setLife(x => x + 1); c.addEventListener('webglcontextlost', lost); c.addEventListener('webglcontextrestored', back); t.start()
    return () => { c.removeEventListener('webglcontextlost', lost); c.removeEventListener('webglcontextrestored', back); t.dispose(); theatre.current = null }
  }, [tick, change, life])
  useEffect(() => () => { voice.current?.close(); window.clearInterval(growing.current) }, [])
  useEffect(() => { voice.current?.set(ui.tone, n) }, [ui.tone, n])

  const hush = () => { if (voice.current?.on) voice.current.stop(); setLoud(false) }
  /** Clears the desk of whatever the last step left on it and lays out the next one. */
  const enter = (mode: ModeId, patch: Partial<Live> = {}) => { window.clearInterval(growing.current); hush(); setMissed(false); setGrown(false); change({ mode, hand: still(), playing: !live.current.still, opened: true, n: mode === 'draw' ? 999 : START[mode], ...patch }) }
  /** Takes the wheels off, or puts them back, one after another. */
  const sweep = (to: number, seconds: number, most: number) => {
    window.clearInterval(growing.current); if (live.current.still) { change({ n: to }); return }
    const a = toSlider(live.current.n, most), b = toSlider(to, most), t0 = performance.now(); let last = -1
    growing.current = window.setInterval(() => { const t = Math.min(1, (performance.now() - t0) / 1000 / seconds), n = fromSlider(a + (b - a) * t, most); if (n !== last) change({ n: last = n }); if (t >= 1) window.clearInterval(growing.current) }, 40)
  }
  const pick = (v: number) => { window.clearInterval(growing.current); if (shown) setGrown(true); change({ n: fromSlider(v, most) }) }
  const play = () => { voice.current ??= new Voice(live.current.tone, Math.min(live.current.n, MOST.sound)); voice.current.set(live.current.tone, Math.min(live.current.n, MOST.sound)); setLoud(voice.current.toggle()) }
  const tone = (id: ToneId) => { const same = live.current.mode === 'sound'; enter('sound', { tone: id, n: id === 'flute' ? 3 : MOST.sound }); if (same) theatre.current?.retune() }
  const steps: Step<ModeId>[] = [
    { id: 'open', chapter: 'crane', title: tx('只会转圈的圆，\u200b怎么画出一只鹤？'), enter: () => enter('crane', { opened: false }) },
    { id: 'one', chapter: 'crane', title: tx('一个圆，只会画圆'), enter: () => { const from = live.current.mode === 'crane' ? live.current.n : 1; enter('crane', { n: from }); sweep(1, 2.4, MOST.crane) }, show: () => { setGrown(true); sweep(MOST.crane, 14, MOST.crane) }, seconds: grown ? 18 : 6 },
    { id: 'draw', chapter: 'draw', title: tx('一笔画个东西'), enter: () => enter('draw'), show: () => theatre.current?.sampleCat(), seconds: ui.mine ? 14 : 6 },
    { id: 'flute', chapter: 'sound', title: tx('长笛'), enter: () => tone('flute') },
    { id: 'violin', chapter: 'sound', title: tx('小提琴'), enter: () => tone('violin') },
    { id: 'moon', chapter: 'tide', title: tx('第一个圆，是月亮'), enter: () => enter('tide', { n: 1 }) },
    { id: 'sun', chapter: 'tide', title: tx('第二个圆，是太阳'), enter: () => enter('tide', { n: 2 }) },
    { id: 'port', chapter: 'tide', title: tx('有台机器，专门算潮水'), enter: () => enter('tide') },
    { id: 'wall', chapter: 'wall', title: tx('圆想画一堵城墙'), enter: () => enter('wall', { n: 3 }), show: () => { setGrown(true); sweep(MOST.wall, 9, MOST.wall) }, seconds: grown ? 13 : 6 },
  ]
  const here: StepId = ui.mode === 'crane' ? (ui.opened ? 'one' : 'open') : ui.mode === 'sound' ? ui.tone : ui.mode === 'tide' ? (n === 1 ? 'moon' : n === 2 ? 'sun' : 'port') : ui.mode
  const shown = here === 'draw' ? !!ui.mine : here === 'one' ? grown || n >= 90 : grown || n >= 25
  /** The shell's own share panel makes the link; this presses its button. */
  const send = () => { for (const b of document.querySelectorAll<HTMLElement>('.experience-share-button')) if (b.offsetParent) { b.click(); return } }
  const bar = (words: { label: string; start: string; end: string; note?: string }) => <Transport label={tx(words.label)} value={toSlider(n, most)} min={most > 40 ? 0 : 1} max={most > 40 ? 1 : most} step={most > 40 ? 0.002 : 1} onChange={pick} playing={ui.playing} onPlay={() => change({ playing: !ui.playing })} playLabel={tx(ui.playing ? '暂停' : '播放')} start={tx(words.start)} end={tx(words.end)} readout={n === 1 ? tx('1 个圆') : say('{n} 个圆', { n })} note={words.note && tx(words.note)} />

  if (broken) return (
    <WorldStage id="fourier" label={tx('转圈的圆，画出任何东西')} controls={controls}>
      <div className="fo-stage fo-still" />
      <WorldTitle opening kicker={tx('一台只会转圈的机器')} title={tx('只会转圈的圆，\u200b怎么画出一只鹤？')} text={tx('这个浏览器放不了三维画面。换一个新一点的浏览器，就能看它现画。')} />
    </WorldStage>
  )
  return (
    <WorldStage id="fourier" label={tx('转圈的圆，画出任何东西')} controls={controls} shade={ui.mode === 'crane' && !ui.opened ? 'side' : 'none'}>
      <div ref={host} className="fo-stage"><canvas ref={canvas} aria-hidden="true" /></div>
      <div ref={days} className="fo-days" hidden />
      {ui.mode === 'crane' && (ui.opened ? craneView() : openingView())}
      {ui.mode === 'draw' && drawView()}
      {ui.mode === 'sound' && soundView()}
      {ui.mode === 'tide' && tideView()}
      {ui.mode === 'wall' && wallView()}
      <StepBar world="fourier" label={tx('选择体验')} steps={steps} now={here} shown={shown} chapters={[{ id: 'crane', label: tx('画一只鹤'), icon: Bird }, { id: 'draw', label: tx('你来画'), icon: PencilLine }, { id: 'sound', label: tx('听声音'), icon: MusicNotes }, { id: 'tide', label: tx('算潮水'), icon: Waves }, { id: 'wall', label: tx('画城墙'), icon: CastleTurret }]} />
      {!(ui.mode === 'draw' && !ui.mine) && <Hint>{tx(ui.mode === 'wall' ? '拖动放大镜 · 拨动轮子' : '拨动大轮子 · 拖动转视角')}</Hint>}
      <Tools><Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={() => change({ hand: still() })} /></Tools>
    </WorldStage>
  )

  function openingView() {
    return (
      <WorldTitle opening kicker={tx('一台只会转圈的机器')} title={tx('只会转圈的圆，\u200b怎么画出一只鹤？')} text={tx('200 个黄铜轮子，一个钉在一个的边上，每个都只会匀速转圈。笔跟着最后那个走，就画出了《瑞鹤图》里的一只鹤。那是宋徽宗九百年前的画。')}>
        <Action outline icon={PencilLine} onClick={() => enter('draw')}>{tx('我来画一笔')}</Action>
      </WorldTitle>
    )
  }
  function craneView() {
    const [title, text] = n === 1 ? ['一个圆，只会画圆', '再加几个，看它什么时候变成鹤。'] : n < 6 ? ['几个圆，像个飞镖', '第二个圆钉在第一个的边上，自己也在转。圆就变了形。'] : n < 14 ? ['咦，像只飞鼠', '每加一个圆，线就能多拐几个弯。'] : n < 36 ? ['脖子和翅膀出来了', '最大的二三十个圆，就把样子定下了。'] : n < 90 ? ['开始长羽毛', '再加上去的圆都很小，只管细处。'] : ['这才是鹤', '大圆定样子，小圆定细节。每个圆自己什么也不会，只会转。']
    return <><WorldTitle title={tx(title)} text={tx(text)}>{n > 1 && <Facts items={[[tx('最小的圆'), `1/${Math.round(size(0) / size(n - 1))}`, tx('个大圆')]]} />}{n === MOST.crane && grown && <Action outline icon={ArrowCounterClockwise} onClick={() => { setGrown(false); sweep(1, 3, MOST.crane) }}>{tx('拆到只剩一个圆')}</Action>}</WorldTitle>{bar({ label: '圆的个数', start: '1', end: '200' })}</>
  }
  function drawView() {
    if (!ui.mine) return (
      <WorldTitle title={tx(drawing ? '别抬手，一笔画完' : missed ? '太小了，画大一点' : '一笔画个东西')} text={tx(drawing ? '松开手，机器就把它拆成圆。' : '名字、小猫、爱心，都行。用手指或鼠标在纸上画，中间别抬手。')}>
        {!drawing && <Action outline icon={PencilLine} onClick={() => theatre.current?.sampleCat()}>{tx('不会画？先看它画只猫')}</Action>}
      </WorldTitle>
    )
    return (
      <>
        <WorldTitle title={gift && n === own ? tx('有人画了这个，送给你') : n < own * 0.12 ? tx('圆太少，只记得大概') : say('你的画，是 {n} 个圆', { n: own })} text={tx(gift ? '链接里没有图片，只有这些圆。机器照着转，就画出来了。' : '链接里装的就是这些圆。发给朋友，对方打开，就能看见机器在画你的画。')}>
          <Action outline icon={gift ? PencilLine : ShareNetwork} onClick={gift ? again : send}>{tx(gift ? '我也画一张' : '发给朋友')}</Action>
          <Action icon={gift ? ShareNetwork : ArrowCounterClockwise} onClick={gift ? send : again}>{tx(gift ? '发给朋友' : '再画一张')}</Action>
        </WorldTitle>
        {bar({ label: '圆的个数', start: '1', end: String(own) })}
      </>
    )
  }
  function again() { theatre.current?.clean(); setGift(false); setMissed(false); change({ mine: null, n: 999 }) }
  function soundView() {
    const flute = ui.tone === 'flute', [title, text] = n <= 2 ? ['像隔着一堵墙', '拿掉转得快的圆，声音就闷了。墙也是这样：快的挡得住，慢的挡不住，所以隔壁放歌，你只听见咚咚咚。'] : flute ? ['长笛，三个圆就很像了', '声音也是圆加起来的。转得最慢的圆定下音的高低，后面的圆决定听着像谁。'] : ['小提琴，多了一串小圆', '同一个音，同样的高低。差别在后面这些转得快的圆。']
    return (
      <>
        <WorldTitle title={tx(title)} text={tx(text)}>
          <Action outline icon={loud ? SpeakerSlash : SpeakerHigh} onClick={play}>{tx(loud ? '停下' : '听一听')}</Action>
          <Facts items={[[tx('占了原来声音的'), `${(share(ui.tone, n) * 100).toFixed(0)}%`, '']]} />
        </WorldTitle>
        {bar({ label: '留下几个圆', start: '慢的', end: '快的', note: '画面放慢了约一千倍，声音是这些圆现场加出来的' })}
      </>
    )
  }
  function tideView() {
    const metres = told.height / METRE, date = new Date((theatre.current?.now ?? Date.now()) + told.clock * 864e5), hour = new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'zh-CN', { timeZone: 'America/Anchorage', hour: '2-digit', hourCycle: 'h23' }).format(date).replace('时', '')
    const [title, text] = n === 1 ? ['第一个圆，是月亮', '海每 12 小时 25 分涨一回，跟着月亮走。'] : n === 2 ? ['第二个圆，是太阳', '两个圆时而同步，时而对着干。于是半个月里，有几天潮特别大，有几天特别小。'] : n < 12 ? ['再添几个小圆', '月亮有时近、有时远，有时偏北、有时偏南。每一样，都是一个圆。'] : ['有台机器，专门算潮水', '没有电脑的年代，港口的潮水就是拿黄铜轮子转出来的。1944 年诺曼底登陆选在哪几天，也看了它们算出的潮水。']
    return <><WorldTitle title={tx(title)} text={tx(text)}><Facts items={[[tx('画到了'), `${dates.format(date)}`, `${hour}:00`], [tx('比平均海面'), `${metres >= 0 ? '+' : '−'}${Math.abs(metres).toFixed(1)}`, tx('米')]]} /></WorldTitle>{bar({ label: '圆的个数', start: '月亮', end: '全部', note: '美国阿拉斯加的安克雷奇，从今天算起。圆的大小来自当地潮位站' })}</>
  }
  function wallView() {
    return <><WorldTitle title={tx(n < 4 ? '圆想画一堵城墙' : '有个小尖，怎么也磨不掉')} text={tx(n < 4 ? '垛口是直上直下的，圆只会拐弯。多加几个圆，看它能不能画直。' : n < 25 ? '垛口要笔直地跳上去，圆只会拐弯，一使劲就冲过了头。再加圆试试。' : '圆越多，尖越细，可它就是不变矮。加到一万个，还是冒出大约 9%。')}><Facts items={[[tx('小尖比墙垛高出'), `${(overshoot(n) * 100).toFixed(1)}%`, '']]} /></WorldTitle>{bar({ label: '圆的个数', start: '1', end: '60' })}</>
  }
}

type Fact = [name: string, value: string | number, unit: string]
function Facts({ items }: { items: Fact[] }) { return <dl className="fo-facts">{items.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl> }
