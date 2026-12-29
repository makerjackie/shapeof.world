import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowClockwise, ArrowCounterClockwise, ArrowRight, ArrowsClockwise, CaretDown, Eye, Mountains, PaintBrush, Question, SquaresFour, Trash } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, StepBar, Tool, Tools, Transport, WorldStage, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { localizePathname } from '~/lib/locale'
import { readBoolean, readNumber, readOption, readPattern, type ShareState } from '~/lib/share-state'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import fast from './art/net.wasm?url'
import hill from './art/hill.bin?url'
import plain from './art/net-plain.wasm?url'
import steps from './art/steps.webp?url'
import { flat } from './flat'
import { PAINTINGS } from './pictures'
import { STRIDES, type Fate } from './land'
import { count, SIZES, type Size } from './net'
import { COLOURS, BRUSHES, FISH, pack, PIECES, SEA, unpack, type Stroke } from './strokes'
import { MODES, still, Theatre, type Live, type ModeId } from './theatre'
import './styles/NeuralPlayground.css'

const FILES = { fast, plain, hill }
const NAMES: Record<Size, string> = { small: '小网络', middle: '中网络', large: '大网络' }
type StepId = 'open' | 'wrong' | 'down' | 'leap' | 'parts' | 'without' | 'pearl' | 'few' | 'cover' | 'draw' | 'wave' | 'size'
/** What the button draws when the visitor would rather watch: a patch over her lips, and an eel above the fish. */
const LIPS: Stroke = { colour: 0, size: 1, points: [[0.345, 0.545], [0.4, 0.545]] }
const EEL: Stroke = { colour: 4, size: 1, points: Array.from({ length: 26 }, (_, i) => [0.12 + i * 0.026, 0.13 + 0.035 * Math.sin(i * 0.62)] as [number, number]) }
type Seen = { landed: number; fate: Fate | null; jumping: boolean; walked: number; high: number; step: number; error: number; reached: number; shown: number; done: boolean; looking: boolean; seen: number; unseen: number }
type Art = { drawing: Stroke[]; paper: number; cover: Stroke[] }

export function NeuralPlayground({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), { locale } = useI18n(), incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const say = (text: string, words: Record<string, string | number>) => Object.entries(words).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), tx(text))
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) {
    const quiet = worldPrefersReducedMotion()
    live.current = { mode: readOption(incoming, 'mode', MODES, 'learn'), opened: readBoolean(incoming, 'opened', arrived), playing: true, stride: readNumber(incoming, 'stride', Math.log10(STRIDES.right), { min: -3.5, max: -0.3 }), laid: readNumber(incoming, 'laid', quiet ? 64 : 0, { min: 0, max: 64 }), pick: Math.round(readNumber(incoming, 'pick', -1, { min: -1, max: 63 })), hide: readOption(incoming, 'hide', ['eye', 'pearl', 'few', 'mine'], 'eye'), copy: readOption(incoming, 'copy', ['mine', 'girl', 'wave', 'starry'], 'mine'), size: readOption(incoming, 'size', ['small', 'middle', 'large'], 'middle'), hand: still(), still: quiet }
    if ('laid' in incoming) live.current.playing = false
  }
  const [art, setArt] = useState<Art>(() => {
    const own = unpack(Array.from({ length: PIECES }, (_, i) => readPattern(incoming, `d${i}`, /^[\w-]{1,60}$/, '')).join('')), mode = live.current.mode
    return { drawing: mode === 'play' && own.length ? own : FISH, paper: mode === 'play' ? Math.round(readNumber(incoming, 'paper', SEA, { min: 0, max: 7 })) : SEA, cover: mode === 'test' ? own : [] }
  })
  const first = useRef(art); first.current = art
  const [colour, setColour] = useState(2), [brush, setBrush] = useState(1), [sizing, setSizing] = useState(false)
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [seen, setSeen] = useState<Seen>({ landed: 0, fate: null, jumping: false, walked: 0, high: 0, step: 0, error: 0, reached: 0, shown: 0, done: false, looking: false, seen: 0, unseen: 0 })
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), [broken, setBroken] = useState<'' | 'flat' | 'dead'>(''), [life, setLife] = useState(0)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))
  const stopped = ui.playing || seen.shown > 0.995 ? undefined : Math.round(seen.shown * 100) / 100
  const shared = useMemo((): ShareState => {
    const at: ShareState = stopped === undefined ? {} : { at: stopped }
    const m = ui.mode, own = (strokes: Stroke[]) => Object.fromEntries(pack(strokes).map((p, i) => [`d${i}`, p]))
    if (m === 'hill') return { mode: m, stride: ui.stride }
    if (m === 'parts') return { mode: m, laid: Math.round(ui.laid), pick: ui.pick }
    if (m === 'test') return { mode: m, hide: ui.hide, ...at, ...(ui.hide === 'mine' ? own(art.cover) : {}) }
    if (m === 'play') return { mode: m, copy: ui.copy, size: ui.size, ...(ui.copy === 'mine' ? { paper: art.paper, ...(art.drawing === FISH ? {} : own(art.drawing)) } : {}) }
    return ui.opened ? { mode: m, ...at } : { mode: m, opened: false }
  }, [ui, art, stopped])
  useShareableState({ state: shared })

  const stop = useRef(readNumber(incoming, 'at', 1, { min: 0, max: 1 }))
  const told = useRef(0), names = useRef<(HTMLSpanElement | null)[]>([])
  const tick = useCallback((delta: number) => {
    const t = theatre.current, l = live.current; if (!t) return; const n = t.learner; if (n.failed) setBroken('dead')
    if (l.mode === 'learn' || l.mode === 'test' || l.mode === 'play') { if (l.playing || l.mode === 'play' && l.copy === 'mine') { n.playing = true; n.tick(delta, l.still ? 6 : 1, l.still ? 60 : 13); n.replay(delta) } else n.playing = false
      // A link can stop the lesson at the moment that was on screen.
      if (stop.current < 1 && n.reached >= stop.current) { stop.current = 1; change({ playing: false }) } }
    if (l.mode === 'parts' && l.playing && l.pick < 0 && t.parts.ready) { if (l.laid < 64) change({ laid: Math.min(64, l.laid + delta * (l.laid < 6 ? 1.15 : 2 + (l.laid - 6) / 3.2)) }); else change({ playing: false }) }
    told.current += delta; if (told.current < 0.08) return; told.current = 0; const m = n.moment
    const w = t.hill.walker
    setSeen({ landed: t.parts.landed, fate: w?.fate ?? null, jumping: w?.jumping ?? false, walked: w ? w.trail.length - 1 : 0, high: w?.error ?? 0, step: m?.step ?? 0, error: m?.error ?? 0, reached: n.reached, shown: n.shown, done: n.done, looking: n.looking, seen: (l.mode === 'play' ? t.play : t.test).seen, unseen: t.test.unseen })
  }, [change])
  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, FILES, live.current) } catch (e) { console.warn(e); setBroken('flat'); return }
    t.play.strokes = [...first.current.drawing]; t.play.paper = first.current.paper; t.test.cover = [...first.current.cover]
    t.onTick = tick; t.parts.onPick = pick => change({ pick, playing: false, ...(pick >= 0 ? { laid: 64 } : {}) })
    t.play.onStroke = () => setArt(a => ({ ...a, drawing: [...t.play.strokes] })); t.test.onStroke = () => { setArt(a => ({ ...a, cover: [...t.test.cover] })); change({ playing: true }) }
    t.onNames = at => names.current.forEach((n, i) => { if (!n) return; n.style.visibility = at ? 'visible' : 'hidden'; if (at) n.style.transform = `translate(${at[i].x.toFixed(1)}px, ${at[i].y.toFixed(1)}px) translateY(-100%)` })
    // After the graphics card was lost and came back, everything on it has to be built again.
    const c = canvas.current!, lost = (e: Event) => e.preventDefault(), back = () => setLife(n => n + 1); c.addEventListener('webglcontextlost', lost); c.addEventListener('webglcontextrestored', back)
    t.start(); return () => { c.removeEventListener('webglcontextlost', lost); c.removeEventListener('webglcontextrestored', back); t.dispose(); theatre.current = null }
  }, [tick, change, life])
  const plainBoard = useRef<HTMLCanvasElement>(null), lessonOnly = useRef<ReturnType<typeof flat> | null>(null)
  useEffect(() => { if (broken !== 'flat' || !plainBoard.current) return; const f = lessonOnly.current = flat(plainBoard.current, FILES, () => setBroken('dead')); return () => f.dispose() }, [broken])
  useEffect(() => { const t = theatre.current; if (!t) return; t.play.strokes = [...art.drawing]; t.play.paper = art.paper; t.test.cover = [...art.cover] }, [art])
  useEffect(() => { const t = theatre.current; if (t) { t.play.colour = colour; t.play.size = brush } }, [colour, brush])

  const enter = (mode: ModeId, patch: Partial<Live> = {}) => { const same = mode === live.current.mode; stop.current = 1; setSizing(false); change({ mode, hand: still(), playing: true, pick: -1, laid: live.current.still ? 64 : 0, ...patch }); return same }
  const again = () => { theatre.current?.learn.begin(live.current); change({ playing: true }) }
  const downhill = (stride: number) => () => { if (enter('hill', { stride: Math.log10(stride) })) theatre.current?.hill.again() }
  const test = (hide: Live['hide']) => () => { enter('test', { hide }) }, teach = (copy: Live['copy'], size: Size = 'middle') => () => { enter('play', { copy, size }) }
  const strokes = (next: (s: Stroke[]) => Stroke[], paper = art.paper) => { const drawing = next(art.drawing), t = theatre.current; setArt(a => ({ ...a, drawing, paper })); if (t) { t.play.strokes = [...drawing]; t.play.paper = paper; t.play.redraw(live.current) } }
  const patch = (cover: Stroke[]) => { setArt(a => ({ ...a, cover })); const t = theatre.current; if (t) { t.test.cover = [...cover]; t.test.redraw(live.current) } change({ playing: true }) }
  const lacking = (n: number) => say('少了第 {n} 片', { n })
  const route: Step<ModeId>[] = [
    { id: 'open', chapter: 'learn', title: tx('机器怎么学会画画'), seconds: 9, enter: () => { enter('learn', { opened: false }) } },
    { id: 'wrong', chapter: 'learn', title: tx('错的地方，会站起来'), seconds: 13, enter: () => { if (enter('learn', { opened: true })) theatre.current?.learn.begin(live.current) } },
    { id: 'down', chapter: 'hill', title: tx('蒙着雾，往低处走'), seconds: 14, enter: downhill(STRIDES.right) },
    { id: 'leap', chapter: 'hill', title: tx('步子太大，来回乱跳'), seconds: 9, enter: downhill(STRIDES.large) },
    { id: 'parts', chapter: 'parts', title: tx('一幅画，拆成 64 片花纹'), seconds: 16, enter: () => { enter('parts') } },
    { id: 'without', chapter: 'parts', title: lacking(1), enter: () => { enter('parts', { laid: 64, pick: 0, playing: false }) } },
    { id: 'pearl', chapter: 'test', title: tx('遮住耳环，再教它'), seconds: 16, enter: test('pearl') },
    { id: 'few', chapter: 'test', title: tx('只给它看 2% 的点'), seconds: 16, enter: test('few') },
    { id: 'cover', chapter: 'test', title: tx('你来遮，它来猜'), seconds: 9, enter: test('mine'), show: () => patch([LIPS]) },
    { id: 'draw', chapter: 'play', title: tx('你画，它学'), enter: teach('mine'), show: () => { setSizing(false); strokes(s => [...s, EEL]) } },
    { id: 'wave', chapter: 'play', title: tx('大浪'), seconds: 16, enter: teach('wave') },
    { id: 'size', chapter: 'play', title: tx('网络有多大'), seconds: 14, enter: teach('girl', 'small'), show: () => change({ size: 'large', playing: true }) },
  ]
  // Two lessons that said the same thing again left the walk: a hidden eye, and The Starry Night. Old links still open them.
  const here: StepId = ui.mode === 'learn' ? ui.opened ? 'wrong' : 'open' : ui.mode === 'hill' ? ui.stride > -1.35 ? 'leap' : 'down' : ui.mode === 'parts' ? ui.pick >= 0 ? 'without' : 'parts'
    : ui.mode === 'test' ? ui.hide === 'mine' ? 'cover' : ui.hide === 'few' ? 'few' : 'pearl' : ({ mine: 'draw', wave: 'wave', starry: 'wave', girl: 'size' } as const)[ui.copy]
  const shown = here === 'cover' ? art.cover.length > 0 : here === 'draw' ? art.drawing !== FISH : here === 'size' ? ui.size !== 'small' : false
  const percent = (v: number) => `${(v * 100).toFixed(v < 0.0995 ? 1 : 0)}%`
  if (broken) return (
    <WorldStage id="neural-playground" label={tx('机器怎么学会画画')} controls={controls} shade="none">
      <div className="np-stage" />
      {broken === 'flat' ? <canvas ref={plainBoard} className="np-flat" aria-hidden="true" /> : <figure className="np-flat np-steps"><img src={steps} alt={tx('它学画的四个瞬间：从一团糊，到看得清她的脸')} /><figcaption>{tx('第 6、24、120、3,000 步画成的样子')}</figcaption></figure>}
      <WorldTitle opening kicker={tx('一个只有 8,707 个数的小网络')} title={tx('机器怎么\u200b学会画画？')} text={tx(broken === 'flat' ? '这台设备放不了三维画面，只能看它从头学画一遍。它正在你的浏览器里学。' : '这个浏览器跑不了它，只能看提前存好的四步。换一个新一点的浏览器，就能看它现学。')}>
        {broken === 'flat' && <Action primary icon={ArrowsClockwise} onClick={() => lessonOnly.current?.again()}>{tx('从头再学')}</Action>}
      </WorldTitle>
    </WorldStage>
  )
  return (
    <WorldStage id="neural-playground" label={tx('机器怎么学会画画')} controls={controls} shade={ui.mode === 'learn' || ui.mode === 'hill' ? 'side' : 'none'}>
      <div ref={host} className="np-stage"><canvas ref={canvas} aria-hidden="true" /></div>
      {ui.mode === 'learn' && learnView()}
      {ui.mode === 'hill' && hillView()}
      {ui.mode === 'parts' && partsView()}
      {(ui.mode === 'test' || ui.mode === 'play') && <>
        <span ref={e => { names.current[0] = e }} className="np-name">{ui.mode === 'test' ? tx('给它看的') : tx({ mine: '你画的', girl: '原画 · 维米尔，约 1665 年', wave: '原画 · 葛饰北斋，约 1831 年', starry: '原画 · 梵高，1889 年' }[ui.copy])}</span>
        <span ref={e => { names.current[1] = e }} className="np-name">{tx('它画的')}{ui.mode === 'play' && ui.copy === 'mine' && <button type="button" className="np-size" data-experience-overlay="true" aria-expanded={sizing} aria-label={tx('网络有多大')} onClick={() => setSizing(!sizing)}>{tx(NAMES[ui.size])}<CaretDown weight="bold" aria-hidden="true" /></button>}</span>
      </>}
      {ui.mode === 'test' && testView()}
      {ui.mode === 'play' && playView()}
      <StepBar world="neural-playground" label={tx('选择体验')} steps={route} now={here} shown={shown} chapters={[
        { id: 'learn', label: tx('看它学'), icon: Eye }, { id: 'hill', label: tx('下山'), icon: Mountains }, { id: 'parts', label: tx('拆开看'), icon: SquaresFour }, { id: 'test', label: tx('考考它'), icon: Question }, { id: 'play', label: tx('教它画'), icon: PaintBrush },
      ]} />
      <Hint>{tx('拖动旋转 · 滚轮或双指缩放')}</Hint>
      <Tools><Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={() => change({ hand: still() })} /></Tools>
    </WorldStage>
  )

  function hillView() {
    const f = seen.fate, far = ui.stride > -1.35, big = f === 'walking' && (seen.jumping || far && seen.walked > 3) || f === 'tired' && ui.stride > -1.7
    const [title, text] = f === 'arrived' ? ['走到谷底，她出来了', '山上每一个位置，都是一整套数，也就是一幅画。越低，画得越像。'] : f === 'gone' ? ['步子太大，飞出去了', '坡越陡，它一步迈得越远。下山变成了弹弓。'] : f === 'stuck' && far ? ['步子太大，跨过了谷底', '每一步都落在对面的坡上，最后掉进旁边的小坑。画还是糊的。'] : f === 'stuck' ? ['卡在一个小坑里', '四面都比脚下高，它以为到底了。点山上别的地方，换个地方出发。'] : f === 'tired' && !big ? ['步子太小，走不到', '方向是对的。可是走了 90 步，还在半山腰。'] : big ? ['步子太大，来回乱跳', '每一步都跨过了谷底，落在对面的坡上。'] : ['蒙着雾，往低处走', '这座山是算出来的：站在哪里，天上就是它在那里画的画。越高，错得越多。它看不见山谷，只能试出脚下哪边更低，往那边走一步。']
    const go = (stride: number) => { change({ stride, playing: true }); theatre.current?.hill.again() }
    return (
      <>
        <WorldTitle title={tx(title)} text={tx(text)}><Facts items={[[tx('走了'), seen.walked, tx('步')], [tx('颜色平均差'), percent(seen.high), '']]} /></WorldTitle>
        <Transport label={tx('步子大小')} value={ui.stride} min={-3.5} max={-0.3} step={0.01} onChange={go} playing={ui.playing && f === 'walking'} onPlay={() => { if (f === 'walking') change({ playing: !ui.playing }); else go(ui.stride) }} playLabel={tx(ui.playing && f === 'walking' ? '暂停' : '播放')} start={tx('步子小')} end={tx('步子大')} note={tx('真正的山有 8,707 个方向，画不出来。这里只切了其中两个')} />
      </>
    )
  }
  function partsView() {
    const p = theatre.current?.parts.pieces, n = ui.playing ? seen.landed : Math.round(ui.laid), all = n >= 64, gone = ui.pick >= 0
    return (
      <>
        <WorldTitle title={gone ? lacking(ui.pick + 1) : tx(all ? '64 片叠完，她在这里' : '一幅画，拆成 64 片花纹')} text={gone ? tx('看看画里哪些地方变了。64 片里，最有用的排在最前。') : tx(all ? '有几片已经带着她的影子，可单看哪一片都不是她。点一片，看看画里少了它会怎样。' : '网络的最后一排有 64 个小单元，每个只会画一片花纹。先铺一层底色，再一片一片叠上去。')}>
          <Facts items={[[tx('叠了'), gone ? 63 : n, tx('片')], [tx('颜色平均差'), p ? percent(gone ? p.without[ui.pick] : p.after[n]) : '', '']]} />
          {gone && <Action icon={ArrowCounterClockwise} onClick={() => change({ pick: -1 })}>{tx('放回去')}</Action>}
        </WorldTitle>
        <Transport label={tx('叠上几片')} value={ui.laid} max={64} step={1} onChange={laid => change({ laid, playing: false, pick: -1 })} playing={ui.playing} onPlay={() => change(all ? { laid: 0, playing: true, pick: -1 } : { playing: !ui.playing, pick: -1 })} playLabel={tx(ui.playing ? '暂停' : '播放')} start={tx('一片也没有')} end={tx('64 片')} note={tx('墙上的花纹调亮过，叠上去的是它本来的深浅')} />
      </>
    )
  }
  function lesson() {
    const n = theatre.current?.learner
    return <Transport label={tx('学到哪里')} value={seen.shown} onChange={v => { n?.seek(v); change({ playing: false }) }} playing={ui.playing && !(seen.done && !seen.looking)} onPlay={() => { if (n && n.done && !n.looking) { n.seek(0); change({ playing: true }) } else change({ playing: !ui.playing }) }} playLabel={tx(ui.playing ? '暂停' : '播放')} start={tx('没学过')} end={tx('学会')} />
  }
  function testView() {
    const over = seen.done && !seen.looking, blank = ui.hide === 'mine' && !art.cover.length
    const [title, text] = blank ? ['你来遮，它来猜', '在原画上涂一块。涂掉的地方，它一眼也看不到。'] : !over ? { eye: ['遮住一只眼睛，再教它', '盖住的地方，它从来没有看过。看它会补上什么。'], pearl: ['遮住耳环，再教它', '她还是那个戴珍珠耳环的少女。可是没人告诉它，这里有一颗珍珠。'], few: ['只给它看 2% 的点', '整幅画 42,336 个点，只给 847 个。中间的空，它自己猜着填。'], mine: ['遮好了，再教它', '涂掉的地方，它一眼也看不到。看它会补上什么。'] }[ui.hide]
      : { eye: ['它不知道，人有两只眼睛', '看过的地方，它记得很准。没看过的地方，它只会糊上一片差不多的颜色。它背下了这一幅画，没有学会什么是脸。'], pearl: ['没有珍珠', '它只能照着周围的暗处往里填。要猜到这里有一颗珍珠，得先见过许多戴耳环的人。'], few: ['给过的点，几乎全对', '没给的地方就靠猜，画面起了皱。只看它背得准不准，会以为它全学会了。'], mine: ['没看过，就猜不准', '它背下了看过的地方。没看过的，只会从旁边接着往里涂。'] }[ui.hide]
    return (
      <>
        <WorldTitle title={tx(title)} text={tx(text)}>
          <Facts items={blank ? [[tx('颜色平均差'), percent(seen.seen), '']] : [[tx('看过的地方差'), percent(seen.seen), ''], [tx('没看过的地方差'), percent(seen.unseen), '']]} />
          {ui.hide === 'mine' && !!art.cover.length ? <Action icon={Trash} onClick={() => patch([])}>{tx('擦掉重遮')}</Action>
            : over && <a className="wk-action np-link" href={localizePathname('/cnn-vision', locale)}>{tx('去看认得出手写 3 的机器')}<ArrowRight aria-hidden="true" /></a>}
        </WorldTitle>
        {lesson()}
      </>
    )
  }
  function playView() {
    const own = ui.copy === 'mine', done = !own && seen.done && !seen.looking
    const [title, text] = own ? ['你画，它学', '在你的画上添几笔，它马上跟着改。'] : !done ? ui.copy !== 'girl' && ui.size === 'middle' ? ['换一幅给它学', '从头来过。它原来背下的东西，全忘了。'] : { small: ['只给它 643 个数', '从头学同一幅画，看它记得住多少。'], middle: ['给它 8,707 个数', '跟开头那个网络一样大。从头再学一遍。'], large: ['给它 33,795 个数', '也从头学起。看看细处多出了什么。'] }[ui.size] : { small: ['643 个数，只够画个大概', '数太少，记不下这么多细节。换大一点的网络试试。'], middle: ['8,707 个数，画得挺像', '细小的地方还差一点。'], large: ['33,795 个数，细节也记住了', '数多了，记得更细，每一步也算得更慢。'] }[ui.size]
    return (
      <>
        <WorldTitle className={own ? 'np-own' : ''} title={tx(title)} text={tx(text)}><Facts items={[[tx('第几步'), seen.step.toLocaleString('en-US'), ''], [tx('颜色平均差'), percent(seen.seen), '']]} /></WorldTitle>
        <div className="wk-transport np-bar" data-experience-overlay="true">
          {own && !sizing ? <div className="wk-glass np-paints" role="group" aria-label={tx('颜色和画笔')}>
            {COLOURS.map((c, i) => <button key={c} type="button" className="np-paint" style={{ background: c }} aria-label={say('颜色 {n}', { n: i + 1 })} aria-pressed={i === colour} onClick={() => setColour(i)} />)}
            <button type="button" className="np-brush" aria-label={tx('画笔粗细')} title={tx('画笔粗细')} onClick={() => setBrush((brush + 1) % BRUSHES.length)}><i style={{ width: 6 + brush * 7, height: 6 + brush * 7, background: COLOURS[colour] }} /></button>
            <button type="button" className="wk-round" aria-label={tx('退回一笔')} title={tx('退回一笔')} onClick={() => strokes(s => s.slice(0, -1))}><ArrowCounterClockwise aria-hidden="true" /></button>
            <button type="button" className="wk-round" aria-label={tx('换张白纸')} title={tx('换张白纸')} onClick={() => strokes(() => [], 0)}><Trash aria-hidden="true" /></button>
          </div> : <div className="wk-glass np-sizes" role="group" aria-label={tx('网络有多大')}>
            {(Object.keys(NAMES) as Size[]).map(id => <button key={id} type="button" aria-pressed={id === ui.size} onClick={() => { change({ size: id, playing: true }); setSizing(false) }}>{tx(NAMES[id])}<small>{say('{n} 个数', { n: count(SIZES[id]).toLocaleString('en-US') })}</small></button>)}
          </div>}
        </div>
      </>
    )
  }
  function learnView() {
    if (!ui.opened) return (
      <WorldTitle opening kicker={tx('一个只有 8,707 个数的小网络')} title={tx('机器怎么\u200b学会画画？')} text={tx('它什么都不会，从一团糊开始。画一遍，跟原画比一比，哪里错了就改一点。它正在你的浏览器里学。')}>
        <Action icon={ArrowsClockwise} onClick={again}>{tx('从头再学')}</Action>
      </WorldTitle>
    )
    return (
      <>
        <WorldTitle title={tx('错的地方，会站起来')} text={tx('每一步，它挑 1,024 个点跟原画比。错得越多，柱子越高。然后把 8,707 个数各改一点点，让柱子矮下去。')}>
          <Facts items={[[tx('第几步'), seen.step.toLocaleString('en-US'), ''], [tx('颜色平均差'), percent(seen.error), '']]} />
        </WorldTitle>
        <figure className="np-original" data-experience-overlay="true"><img src={PAINTINGS.girl} alt={tx('《戴珍珠耳环的少女》')} /><figcaption>{tx('原画 · 维米尔')}</figcaption></figure>
        <Transport label={tx('学到哪里')} value={seen.shown} onChange={v => { theatre.current?.learner.seek(v); change({ playing: false }) }} playing={ui.playing && !(seen.done && !seen.looking)} onPlay={() => { const n = theatre.current?.learner; if (n && n.done && !n.looking) { n.seek(0); change({ playing: true }) } else change({ playing: !ui.playing }) }} playLabel={tx(ui.playing ? '暂停' : '播放')} start={tx('没学过')} end={tx('学会')} />
      </>
    )
  }
}

type Fact = [name: string, value: string | number, unit: string]
function Facts({ items }: { items: Fact[] }) { return <dl className="np-facts">{items.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl> }
