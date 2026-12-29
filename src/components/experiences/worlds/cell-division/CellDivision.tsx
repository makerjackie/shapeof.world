import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { ArrowCounterClockwise, Binoculars, Fingerprint, HandGrabbing, Play, Robot, Rows, Scissors } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { Readout } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { useSiteBgm } from '~/lib/site-bgm'
import lifeUrl from './art/life.bin?url'
import type { Phase, Round } from './catch'
import { chromosomes } from './genome'
import { PER_SECOND } from './sea'
import { Harp } from './sound'
import { modes, placeOf, secondAt, Theatre, type Live, type ModeId } from './theatre'
import { sayAt, stages, starts, type Say } from './words'
import './styles/cell-division.css'

const LOOSE = [1, 5, 46] as const
type Seen = { phase: Phase; left: number; waited: number; news: Round['news']; fresh: boolean; skipped: boolean; alone: boolean; a: number; b: number; odd: string; ready: boolean; empty: number }
const blank: Seen = { phase: 'catch', left: 1, waited: 0, news: '', fresh: false, skipped: false, alone: false, a: 46, b: 46, odd: '', ready: false, empty: 0 }
type Spot = { id: string; name: string; x: number; y: number; odd: boolean }

export function CellDivision({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) {
    const mode = readOption(incoming, 'mode', ['', ...modes] as const, ''), at = readNumber(incoming, 'at', -1, { min: -1, max: 1 }), loose = readNumber(incoming, 'loose', 1, { min: 1, max: 46 })
    live.current = { mode: mode || 'watch', started: mode !== '' || at >= 0, still: worldPrefersReducedMotion(), at: at < 0 ? 0.575 : at, playing: false, loose: LOOSE.find(n => n === loose) ?? 1, set: readOption(incoming, 'set', ['one', 'two'] as const, 'two'), out: readNumber(incoming, 'out', 1, { min: 0, max: 1 }) }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [seen, look] = useState<Seen>(blank), [spots, setSpots] = useState<Spot[]>([]), [heads, setHeads] = useState<{ x: number; y: number; side: number }[]>([]), [broken, setBroken] = useState(false), [born, setBorn] = useState(0)
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), told = useRef(0), opened = useRef(0), marks = useRef<HTMLDivElement>(null), harp = useRef<Harp | null>(null)
  const { muted } = useSiteBgm(), quiet = useRef(muted)
  useEffect(() => { quiet.current = muted; if (muted && harp.current) harp.current.on = false }, [muted])
  useEffect(() => { const h = harp.current = new Harp(), wake = () => { if (!quiet.current) h.start() }; window.addEventListener('pointerdown', wake); window.addEventListener('keydown', wake); return () => { window.removeEventListener('pointerdown', wake); window.removeEventListener('keydown', wake); h.dispose() } }, [])
  useShareableState({ state: !ui.started ? {} : ui.mode === 'watch' ? { at: Math.round(ui.at * 1000) / 1000 } : ui.mode === 'rope' ? { mode: 'rope', ...(ui.loose > 1 ? { loose: ui.loose } : {}) } : ui.mode === 'count' ? { mode: 'count', ...(ui.set === 'one' ? { set: 'one' } : {}) } : { mode: 'now', ...(ui.out < 1 ? { out: Math.round(ui.out * 100) / 100 } : {}) } })
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))

  const tick = useCallback((dt: number) => {
    told.current += dt; if (told.current < 0.1) return
    told.current = 0; const t = theatre.current; if (!t) return
    show(old => old.at === live.current.at && old.playing === live.current.playing ? old : { ...live.current })
    if (live.current.mode === 'now') setBorn((performance.now() - opened.current) / 1000 * PER_SECOND)
    const r = t.round, sides = r?.phase === 'done' ? r.sides() : null
    look(old => {
      const next: Seen = { ...blank, left: live.current.loose, ready: t.ready, empty: t.life ? t.life.waiting(secondAt(live.current.at)) : 0 }
      if (r) Object.assign(next, { phase: r.phase, left: r.left, waited: Math.max(0, Math.floor(r.waited / 60)), news: r.news, fresh: r.cell.time - r.newsAt < 170, skipped: r.skipped, alone: r.alone })
      if (sides && t.life) { next.a = sides.filter(s => s < 0).length; next.b = 92 - next.a; const { chains } = t.life, names = [...new Set(chromosomes.map(c => c.name))]; next.odd = names.filter((_, kind) => chains.filter((c, i) => c.kind === kind && sides[i] < 0).length !== 2).join('、') }
      return (Object.keys(next) as (keyof Seen)[]).every(k => next[k] === old[k]) ? old : next
    })
    setSpots(old => { if (!t.labels.length) return old.length ? [] : old; const next = t.labels.map(l => ({ id: `${l.side}${l.name}`, name: l.name, x: Math.round(l.sx), y: Math.round(l.sy), odd: l.count !== 2 })); return old.length === next.length && old.every((o, i) => o.id === next[i].id && o.x === next[i].x && o.y === next[i].y && o.odd === next[i].odd) ? old : next })
    setHeads(old => { const next = t.labels.length ? t.heads.map(h => ({ x: Math.round(h.x), y: Math.round(h.y), side: h.side })) : []; return JSON.stringify(old) === JSON.stringify(next) ? old : next })
  }, [])
  useEffect(() => {
    opened.current = performance.now(); let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, lifeUrl, live.current) } catch (e) { console.error(e); setBroken(true); return }
    t.onRound = () => { look({ ...blank, ready: t.ready, left: t.live.loose }) }
    t.onTick = tick; t.onBroken = () => setBroken(true); t.onPluck = (c, tight) => { harp.current?.pluck(chromosomes[c].kind, tight ? 1 : 0.55); if (tight) harp.current?.pluck(Math.max(0, chromosomes[c].kind - 5), 0.5, 0.09) }
    t.onMarks = place(marks); return () => { t.dispose(); theatre.current = null }
  }, [tick])
  useEffect(() => { if (seen.phase === 'split' && ui.mode === 'rope') harp.current?.chord() }, [seen.phase, ui.mode])

  const enter = (mode: ModeId) => { if (mode === 'watch' && ui.mode === 'watch' && ui.started) return; change({ mode, started: true, ...(mode === 'watch' && !ui.started ? { at: 0, playing: true } : { playing: false }), ...(mode === 'now' ? { out: 1 } : {}), ...(mode === 'count' ? { set: 'two' as const } : {}) }) }
  const again = (loose: number) => { theatre.current?.newRound(loose); change({ loose, mode: 'rope', started: true }) }

  return (
    <WorldStage id="cell-division" label={tx('细胞怎么把自己分成两个？')} controls={controls} shade={ui.started ? 'ends' : 'side'}>
      <div ref={host} className="cd-stage" data-mode={ui.started ? ui.mode : undefined} data-phase={seen.phase}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="cd-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {!ui.started && <WorldTitle opening title={tx('细胞怎么把自己分成两个？').replace('自己', '自己\n')} text={tx('46 条染色体，两边要分得一条不差。拉它们的绳子却是瞎的，只能一遍遍乱抓，抓对为止。')}>
        <Action primary icon={Play} onClick={() => enter('watch')}>{tx('从头看一遍')}</Action>
        <Action icon={HandGrabbing} onClick={() => enter('rope')}>{tx('我来当绳子')}</Action>
      </WorldTitle>}
      {ui.started && ui.mode === 'watch' && watchView()}
      {ui.started && ui.mode === 'rope' && ropeView()}
      {ui.started && ui.mode === 'count' && countView()}
      {ui.started && ui.mode === 'now' && nowView()}
      <div ref={marks} className="cd-marks" aria-hidden="true" data-experience-overlay="true" hidden={!(ui.started && ui.mode === 'rope' && seen.phase === 'catch')} />
      <ModeBar label={tx('选择体验')} value={ui.started ? ui.mode : ('' as ModeId)} onChange={enter} modes={[{ id: 'watch', label: tx('看它分'), icon: Play }, { id: 'rope', label: tx('当绳子'), icon: HandGrabbing }, { id: 'count', label: tx('数一数'), icon: Rows }, { id: 'now', label: tx('此刻的你'), icon: Fingerprint }]} />
      {(!ui.started || ui.mode === 'watch') && <Hint>{tx('拖动旋转 · 滚轮或双指缩放')}</Hint>}
    </WorldStage>
  )

  function watchView() {
    const head = theatre.current?.life?.head, second = secondAt(ui.at); if (!head) return null
    const say = sayAt(second, head), at = starts(head), minutes = Math.abs(Math.round(second / 60)), hunting = second > 0 && second < head.tied, ended = ui.at >= 0.999
    return (
      <>
        <WorldTitle title={tx(say.title)} text={tx(say.text)}>
          {hunting && second > head.few && !ui.playing && <Action primary icon={HandGrabbing} onClick={() => enter('rope')}>{tx('我来抓最后一条')}</Action>}
          {ended && <><Action primary icon={HandGrabbing} onClick={() => enter('rope')}>{tx('我来当绳子')}</Action><Action icon={Rows} onClick={() => enter('count')}>{tx('数一数')}</Action></>}
        </WorldTitle>
        <Readout className="cd-count" rows={[[tx(second < 0 ? '离墙拆开还有' : '墙拆开以后'), `${minutes} ${tx('分钟')}`], hunting && [tx('空着的钩子'), `${seen.empty} / 92`]]} />
        <div className="cd-stages" role="group" aria-label={tx('课本上的名字')} data-experience-overlay="true">{stages.map((name, i) => <button key={name} type="button" aria-pressed={say.stage === i} onClick={() => change({ at: placeOf(at[i]) + 0.001 })}>{tx(name)}</button>)}</div>
        <Transport label={tx('时间')} value={ui.at} onChange={v => change({ at: v, playing: false })} playing={ui.playing} onPlay={() => change({ playing: !ui.playing, at: ui.at >= 0.999 ? 0 : ui.at })} playLabel={tx(ui.playing ? '暂停' : '播放')} />
      </>
    )
  }

  function ropeView() {
    const { phase, left, news, fresh, skipped, alone, a, b, odd, waited } = seen, r = theatre.current?.round, all = ui.loose === 46
    const say: Say = phase === 'done' ? (skipped && odd ? { title: a === b ? '都是 46 条，却分错了' : '左边 {a} 条，右边 {b} 条', text: '两份都被带到了同一边：{odd} 号。这样的细胞大多就此停住，或者死掉。健康的细胞大约分一百次才错一次。' } : skipped ? { title: '这回碰巧对了', text: '没抓牢就硬分，两份各去哪边全凭运气。再来一次，未必还这么走运。' } : all ? { title: '全抓齐了，用了 {n} 分钟', text: '录像里的那个细胞用了 16 分钟。它有几千根绳子，可没有一根看得见。' } : { title: '两边各 46 条，一条不差', text: '你等的那一下，每个细胞都会等。只要还有一条没抓牢，它就不分。' })
      : phase === 'split' ? (skipped ? { title: '没等它，就这么分了', text: '没抓牢的那条，两份还在一起。看它们去了哪边。' } : { title: '46 对，一起松手', text: '粘着两份的胶，一两分钟里全被剪断。' })
        : phase === 'set' ? { title: '全都绷紧了', text: '最后一个钩子也不喊停了。真的细胞还要再等几分钟，这里快进。' }
          : alone ? { title: '细胞自己来，全靠瞎摸', text: '绳子长出去，扑空，断回来，再换个方向。没有谁在指挥，撞上了才算数。' }
            : fresh && news === 'same' ? { title: '两份都被同一头拉走了', text: '没有对着拉的劲，绳子绷不紧，一会儿就会松开重来。细胞就是这样发现抓错的。' }
              : fresh && news === 'slip' ? { title: '松开了，再抓一次', text: '只有一头在拉，绳子是松的，待不久。得赶紧从另一头也拉一根。' }
                : fresh && news === 'one' ? { title: '抓住一份了', text: '它正被拽过去。快从另一头拉一根，抓住它的另一份。' }
                  : fresh && news === 'tight' && left > 0 ? { title: '拉紧了，它会自己挪到中间', text: '两头对着拉，哪头的绳子长，哪头就更使劲。' }
                    : ui.loose === 1 ? { title: '45 条都好了，就等这一条', text: '从亮着的一头拖出绳子，去碰红钩子。它有两份，一头各拉一份。' }
                      : { title: all ? '46 条，全归你' : '这回散了 5 条', text: '从两头拖出绳子，去碰红钩子。一笔可以连着抓好几条。' }
    const text = (s: string) => tx(s).replace('{a}', String(a)).replace('{b}', String(b)).replace('{odd}', odd.replaceAll('、', tx('、'))).replace('{n}', String(waited))
    return (
      <>
        <WorldTitle title={text(say.title)} text={text(say.text)}>
          {phase === 'catch' && !all && !alone && <Action icon={Scissors} onClick={() => r?.skip()}>{tx('不等了，现在就分')}</Action>}
          {phase === 'done' && <><Action primary icon={skipped ? ArrowCounterClockwise : HandGrabbing} onClick={() => again(skipped ? ui.loose : ui.loose === 1 ? 5 : 46)}>{tx(skipped ? '重来，这次等它' : ui.loose === 1 ? '再来，散了 5 条' : ui.loose === 5 ? '46 条全归我' : '再来一次')}</Action><Action icon={Rows} onClick={() => enter('count')}>{tx('数一数')}</Action></>}
        </WorldTitle>
        <Readout className="cd-count" rows={[phase === 'catch' && [tx('还没拉紧'), `${left} ${tx('条')}`], [tx('细胞等了'), `${waited} ${tx('分钟')}`]]} />
        {phase === 'catch' && <Tabs label={tx('散了几条')} value={String(ui.loose) as '1'} onChange={n => again(Number(n))} tabs={LOOSE.map(n => ({ id: String(n) as '1', label: `${n} ${tx('条')}` }))} />}
        {phase === 'catch' && <Tools><Tool icon={Robot} label={tx('让细胞自己抓')} pressed={alone} onClick={() => { if (r && !r.alone) r.letItself() }} /></Tools>}
      </>
    )
  }

  function countView() {
    const two = ui.set === 'two', round = theatre.current?.round?.phase === 'done' && two, off = round && seen.odd !== ''
    const say: Say = !two ? { title: '46 条，两两成对', text: '一半来自妈妈，一半来自爸爸。每条都已经抄好了第二份，在腰上粘着，所以看着像个 X。' }
      : off ? { title: seen.a === seen.b ? '都是 46 条，却分错了' : '左边 {a} 条，右边 {b} 条', text: '错的是 {odd} 号。同样的事要是出在卵子或精子形成时，又正好是 21 号，孩子就会多一条 21 号染色体，这就是唐氏综合征。' }
        : { title: '左右两边，一模一样', text: '从最长的 1 号到最短的 21 号，各两条，外加两条 X。两米长的 DNA，一边一份。' }
    const text = (s: string) => tx(s).replace('{a}', String(seen.a)).replace('{b}', String(seen.b)).replace('{odd}', seen.odd.replaceAll('、', tx('、')))
    return (
      <>
        <WorldTitle title={text(say.title)} text={text(say.text)}>{off ? <Action primary icon={ArrowCounterClockwise} onClick={() => again(1)}>{tx('重来，这次等它')}</Action> : null}</WorldTitle>
        <Tabs label={tx('什么时候')} value={ui.set} onChange={set => change({ set })} tabs={[{ id: 'one', label: tx('分开前') }, { id: 'two', label: tx('分开后') }]} />
        <div className="cd-chart" aria-hidden="true" data-experience-overlay="true">
          {heads.length === (two ? 2 : 1) && spots.map(s => <span key={s.id} data-odd={s.odd || undefined} style={{ transform: `translate(${s.x}px, ${s.y}px)` }}>{s.name}</span>)}
          {two && heads.length === 2 && heads.map(h => <b key={h.side} data-odd={off || undefined} style={{ transform: `translate(${h.x}px, ${h.y}px)` }}>{h.side < 0 ? (round ? seen.a : 46) : (round ? seen.b : 46)} {tx('条')}</b>)}
        </div>
      </>
    )
  }

  function nowView() {
    const far = ui.out > 0.5, crowd = theatre.current?.crowd ?? 38200
    return (
      <>
        <WorldTitle title={tx(far ? '眨一下眼，一百多万个' : '它只是其中一个')} text={tx(far ? '你身上每秒约有 380 万个细胞分完。这一大片是 {n} 个，只够你用{t}秒。旧细胞也死得这么快，所以你没有变大。' : '往外拉，看看此刻有多少个细胞正在做同样的事。').replace('{n}', crowd.toLocaleString('en-US')).replace('{t}', tx(crowd > 20000 ? '百分之一' : '三百分之一'))}>
          {far && <Action icon={HandGrabbing} onClick={() => enter('rope')}>{tx('回去当绳子')}</Action>}
        </WorldTitle>
        <Readout className="cd-count" rows={[[tx('你打开这一页以来'), `${Math.round(born / 1e5) >= 1000 ? (tx('亿') === '亿' ? `${(born / 1e8).toFixed(2)} 亿` : `${(born / 1e9).toFixed(3)} billion`) : tx('亿') === '亿' ? `${Math.round(born / 1e4).toLocaleString('en-US')} 万` : `${(born / 1e6).toFixed(1)} million`}`]]} />
        <Transport label={tx('拉多远')} value={ui.out} onChange={out => change({ out })} start={tx('一个细胞')} end={tx('一大片')} />
        <Tools><Tool icon={Binoculars} label={tx(far ? '回到这一个' : '拉远')} onClick={() => change({ out: far ? 0 : 1 })} /></Tools>
      </>
    )
  }
}

/** Poles and loose hooks are marked on the picture every frame, without going through React. */
const place = (box: RefObject<HTMLDivElement | null>) => (poles: number[][], hooks: { id: number; x: number; y: number }[]) => {
  const el = box.current; if (!el || el.hidden) return; const need = 2 + hooks.length
  while (el.children.length < need) el.appendChild(document.createElement('i')); while (el.children.length > need) el.lastElementChild!.remove()
  poles.forEach(([x, y], i) => { const n = el.children[i] as HTMLElement; n.className = 'is-pole'; n.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` })
  hooks.forEach((h, i) => { const n = el.children[i + 2] as HTMLElement; n.className = ''; n.style.transform = `translate(${h.x.toFixed(1)}px, ${h.y.toFixed(1)}px)` })
}
