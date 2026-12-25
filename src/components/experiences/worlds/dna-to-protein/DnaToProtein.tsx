import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowCounterClockwise, ArrowRight, Dna, Drop, Factory, Gauge, Knife, MagnifyingGlassMinus, MagnifyingGlassPlus, PencilSimple, Scroll, Virus } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { Readout } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'
import { readBoolean, readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import bloodUrl from './art/blood.bin?url'
import nucleus from './art/nucleus.bin?url'
import pore from './art/pore.bin?url'
import ribosome from './art/ribosome.bin?url'
import { SLOWED } from './blood'
import { EXONS, GENE } from './chromosome'
import { after, BUILD_RATE, changed, LETTERS, letterAt, LONG, message, names, OPEN, outcome, read, START, THE_ONE, wordAt, WRITE_RATE, type Letter } from './gene'
import { COPY, modes, SLOW, Theatre, type Live, type ModeId } from './theatre'
import { blood, inside, legs, outcomes } from './words'
import './styles/dna-to-protein.css'

type Seen = { made: number; done: boolean; halted: boolean; wrote: number; turned: number; /** Which part of the road to the blood is passing by; 0 anywhere else. */ leg: number }
const blank: Seen = { made: 1, done: false, halted: false, wrote: 0, turned: 0, leg: 0 }
const HERE = START + THE_ONE + 1, spots = Array.from({ length: OPEN }, (_, i) => i)

export function DnaToProtein({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), incoming = useIncomingShareState(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) {
    const mode = readOption(incoming, 'mode', ['', ...modes] as const, ''), at = readNumber(incoming, 'at', -1, { min: -1, max: OPEN - 1 }), to = readOption(incoming, 'to', ['', ...LETTERS] as const, ''), copies = readOption(incoming, 'copies', ['0', '1', '2'] as const, '2')
    live.current = { mode: mode || 'letters', started: mode !== '', still: worldPrefersReducedMotion(), letter: Math.round(readNumber(incoming, 'letter', HERE, { min: 1, max: GENE })), run: !worldPrefersReducedMotion(), real: readBoolean(incoming, 'real', false), open: readBoolean(incoming, 'open', true), change: at >= 0 && to ? { at: Math.round(at), letter: to } : null, copies: Number(copies) as 0 | 1 | 2, oxygen: readNumber(incoming, 'oxygen', 0.3, { min: 0, max: 1 }), malaria: readBoolean(incoming, 'malaria', false), inside: readBoolean(incoming, 'inside', false) }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [seen, look] = useState<Seen>(blank), [broken, setBroken] = useState(false), [tried, setTried] = useState(live.current.change !== null)
  const set = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), told = useRef(0)
  useShareableState({ state: !ui.started ? {} : ui.mode === 'letters' ? { mode: 'letters', ...(ui.letter !== HERE ? { letter: ui.letter } : {}) } : ui.mode === 'copy' ? { mode: 'copy', ...(ui.real ? { real: true } : {}) } : ui.mode === 'make' ? { mode: 'make', ...(ui.real ? { real: true } : {}), ...(ui.open ? {} : { open: false }) } : ui.mode === 'change' ? { mode: 'change', ...(ui.change ? { at: ui.change.at, to: ui.change.letter } : {}) } : { mode: 'blood', ...(ui.copies !== 2 ? { copies: String(ui.copies) } : {}), ...(ui.oxygen !== 0.3 ? { oxygen: Math.round(ui.oxygen * 100) / 100 } : {}), ...(ui.malaria ? { malaria: true } : {}), ...(ui.inside ? { inside: true } : {}) } })
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))

  const tick = useCallback((dt: number) => {
    told.current += dt; if (told.current < 0.12) return
    told.current = 0; const t = theatre.current; if (!t) return; const { ribosome: r, nucleus: n, blood: b } = t
    look(old => { const next: Seen = { made: Math.floor(r.made + 1e-6), done: r.freed >= 0, halted: r.halted, wrote: Math.max(0, Math.floor(n.wrote)), turned: Math.round((b?.turned ?? 0) * 100), leg: t.travelling && t.u > 3.03 && t.u < 3.78 ? t.u < 3.29 ? 1 : t.u < 3.45 ? 2 : t.u < 3.61 ? 3 : 4 : 0 }; return (Object.keys(next) as (keyof Seen)[]).every(k => next[k] === old[k]) ? old : next })
  }, [])
  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, { nucleus, pore, ribosome, blood: bloodUrl }, live.current) } catch (e) { console.error(e); setBroken(true); return }
    t.onTick = tick; if (live.current.mode === 'change') t.ribosome.jump(first() - 1); return () => { t.dispose(); theatre.current = null }
  }, [tick])
  /** The word that holds the changed letter, counted with the first one. */
  function first() { const c = live.current.change; return c ? Math.floor(c.at / 3) + 1 : Math.floor(THE_ONE / 3) + 1 }
  const enter = (mode: ModeId) => {
    const t = theatre.current, was = live.current.mode; set({ started: true, run: !live.current.still, real: false, ...(mode === 'blood' ? { inside: false } : {}) })
    if (mode === 'change' && was !== 'change' && t) t.ribosome.jump(Math.max(1, first() - 1)); if (mode === 'make' && was === 'change') t?.ribosome.jump(1)
    t?.go(mode); show({ ...live.current })
  }
  const place = (to: 'inside' | 'blood') => { theatre.current?.go(to); show({ ...live.current }) }

  return (
    <WorldStage id="dna-to-protein" label={tx('30 亿个字母，错一个会怎样？')} controls={controls} shade={ui.started ? 'ends' : 'side'}>
      <div ref={host} className="dp-stage" data-mode={ui.mode} data-started={ui.started || undefined}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="dp-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {!ui.started && <WorldTitle opening title={tx('30 亿个字母，错一个会怎样？').replace('，', '，\n').replace('. ', '.\n')} text={tx('红细胞本来都是圆的。中间这个成了镰刀，起因只是 DNA 里换了一个字母。')}><Action primary icon={MagnifyingGlassPlus} onClick={() => enter('letters')}>{tx('去找那个字母')}</Action></WorldTitle>}
      {ui.started && ui.mode === 'letters' && lettersView()}
      {ui.started && ui.mode === 'copy' && copyView()}
      {ui.started && ui.mode === 'make' && makeView()}
      {ui.started && ui.mode === 'change' && changeView()}
      {ui.started && ui.mode === 'blood' && bloodView()}
      <ModeBar label={tx('选择体验')} value={ui.started ? ui.mode : ('' as ModeId)} onChange={enter} modes={[{ id: 'letters', label: tx('字母'), icon: Dna }, { id: 'copy', label: tx('抄'), icon: Scroll }, { id: 'make', label: tx('造'), icon: Factory }, { id: 'change', label: tx('换一个'), icon: PencilSimple }, { id: 'blood', label: tx('血里'), icon: Drop }]} />
      <Hint>{tx('颜色是加的 · 拖动旋转')}</Hint>
    </WorldStage>
  )

  function lettersView() {
    const { letter } = ui, kept = EXONS.some(([a, b]) => letter >= a && letter <= b), here = letter === HERE
    const say = here ? { title: '换掉的就是它', text: '你的 DNA 用四种字母写成，A 总配 T，G 总配 C。一份约 30 亿个，拉直有一米长。眼前这一段，教身体造血红蛋白。' } : kept ? { title: '这一段用得上', text: '这个基因一共 1,608 个字母，留下来造蛋白质的只是其中三段。' } : { title: '这一段会剪掉', text: '抄本出门之前，中间两大段要剪掉，两头再接起来。剪的过程这里没有画。' }
    return (
      <>
        <WorldTitle title={tx(say.title)} text={tx(say.text)}>
          <Action primary icon={ArrowRight} onClick={() => enter('copy')}>{tx('抄一份')}</Action>
          {!here && <Action icon={ArrowCounterClockwise} onClick={() => set({ letter: HERE })}>{tx('回到那个字母')}</Action>}
        </WorldTitle>
        <Transport label={tx('看第几个字母')} value={letter} min={1} max={GENE} step={1} onChange={n => set({ letter: Math.round(n) })} start={tx('基因开头')} end={tx('结尾')} readout={letter.toLocaleString('en-US')} />
      </>
    )
  }

  function copyView() {
    return (
      <>
        <WorldTitle title={tx('先抄一份带走')} text={tx('原稿一直留在细胞核里。绿色的机器拆开双链，照着其中一条抄出一条 RNA。抄本里没有 T，用 U 代替。')}><Action primary icon={ArrowRight} onClick={() => enter('make')}>{tx('跟着抄本出去')}</Action></WorldTitle>
        <Readout className="dp-count" rows={[[tx('抄好了'), `${seen.wrote.toLocaleString('en-US')} ${tx('个字母')}`], [tx('快慢'), ui.real ? tx('真实速度') : tx('慢了 {n} 倍').replace('{n}', String(Math.round(WRITE_RATE / COPY)))]]} />
        <Tools><Tool icon={Gauge} label={tx('真实速度：一秒三十来个')} pressed={ui.real} onClick={() => set({ real: !ui.real })} /></Tools>
      </>
    )
  }

  function makeView() {
    const r = theatre.current?.ribosome, n = Math.min(LONG, seen.made + 1), word = wordAt(n), say = seen.done || seen.made >= LONG ? { title: '147 颗，接完了', text: '它自己折成一团，叫 β 链，是血红蛋白的四分之一。真的机器造这样一条，用不了半分钟。' } : { title: '读三个字母，接一颗', text: '这是核糖体，把它切开看。白色的是送货的，字母对上了才能停下，链子就多一颗，从上面的隧道钻出去。' }
    return (
      <>
        <WorldTitle title={tx(say.title)} text={tx(say.text)}><Action primary icon={PencilSimple} onClick={() => enter('change')}>{tx('换个字母试试')}</Action></WorldTitle>
        <Readout className="dp-count" rows={[[tx('正在读'), seen.done ? tx('停') : <span key="w"><Word word={word} rna /> {tx(names[read(word)])}</span>], [tx('快慢'), ui.real ? tx('真实速度') : tx('慢了 {n} 倍').replace('{n}', String(Math.round(BUILD_RATE * SLOW)))]]} />
        <Transport label={tx('接到第几颗')} value={Math.min(seen.made, LONG)} min={1} max={LONG} step={1} onChange={k => r?.jump(Math.round(k))} playing={ui.run} onPlay={() => set({ run: !ui.run })} playLabel={tx(ui.run ? '暂停' : '播放')} readout={`${Math.min(seen.made, LONG)} / ${LONG}`} />
        <Tools><Tool icon={Gauge} label={tx('真实速度：一秒五六颗')} pressed={ui.real} onClick={() => set({ real: !ui.real, run: true })} /><Tool icon={Knife} label={tx(ui.open ? '合上，看外面' : '切开看')} pressed={ui.open} onClick={() => set({ open: !ui.open })} /></Tools>
      </>
    )
  }

  function put(at: number) { const to = after(letterAt(at, ui.change)); setTried(true); set({ change: to === message[START + at] ? null : { at, letter: to }, run: true }); theatre.current?.rewind(Math.max(1, Math.floor(at / 3))) }
  function changeView() {
    const c = ui.change, what = outcome(c), n = first(), was = read(wordAt(n)), word = changed(n, c), now = read(word), say = outcomes[what]
    const fill = (s: string) => tx(s).replace('{word}', word).replace('{was}', tx(names[was])).replace('{now}', tx(names[now])).replace('{n}', String(n - 1)).replace('{got}', String(n - 1))
    return (
      <>
        <WorldTitle title={fill(say.title)} text={fill(say.text)}>
          {what === 'sickle' && <Action primary icon={Drop} onClick={() => { set({ copies: 2, oxygen: 0.3, malaria: false }); enter('blood') }}>{tx('到血里看看')}</Action>}
          {what !== 'none' && <Action icon={ArrowCounterClockwise} onClick={() => { set({ change: null }); theatre.current?.rewind(n - 1 || 1) }}>{tx('改回去')}</Action>}
        </WorldTitle>
        <div className="dp-gene wk-glass" role="group" aria-label={tx('基因开头的字母')} data-experience-overlay="true">
          {Array.from({ length: OPEN / 3 }, (_, w) => { const now = changed(w + 1, c), amino = read(now), mine = c && Math.floor(c.at / 3) === w; return (
            <div key={w} className="dp-word" data-now={(what !== 'start' && seen.made === w) || undefined} data-changed={mine || undefined}>
              <div>{spots.slice(w * 3, w * 3 + 3).map(i => { const l = letterAt(i, c); return <button key={i} type="button" data-letter={l} data-new={c?.at === i || undefined} data-try={!tried && i === THE_ONE || undefined} aria-label={`${i + 1} ${l} → ${after(l)}`} onClick={() => put(i)}>{l}</button> })}</div>
              <small>{mine && what === 'start' ? '–' : mine && amino !== read(wordAt(w + 1)) ? <b>{tx(names[amino])}</b> : tx(names[amino])}</small>
            </div>
          ) })}
        </div>
      </>
    )
  }

  function bloodView() {
    const { copies, oxygen, malaria } = ui, low = oxygen < 0.7
    const passing = live.current.mode === 'blood' ? seen.leg === 4 ? copies === 2 && low ? inside.fibre : undefined : legs[seen.leg - 1] : undefined
    const say = passing ?? (ui.inside ? (copies === 2 && low ? inside.fibre : copies ? { ...inside.some, ...(copies === 2 ? { title: '装着氧，就搭不上', text: '黄色是变了的那一颗。血红蛋白带着氧的时候，邻居身上那个小坑是合着的。' } : {}) } : inside.loose) : malaria ? [blood.ill0, blood.ill1, blood.ill2][copies] : copies === 0 ? blood.round : copies === 1 ? blood.one : low ? blood.two : blood.rich)
    return (
      <>
        <WorldTitle title={tx(say.title)} text={tx(say.text)}>
          {!passing && !ui.inside && !malaria && copies === 2 && <Action primary icon={ArrowRight} onClick={() => set({ copies: 1, malaria: true })}>{tx('那它为什么没消失？')}</Action>}
          {ui.inside && <Action primary icon={MagnifyingGlassMinus} onClick={() => place('blood')}>{tx('退回血管')}</Action>}
        </WorldTitle>
        {!passing && !ui.inside && <Readout className="dp-count" rows={[!malaria && [tx('变成镰刀的（示意）'), `${seen.turned}%`], [tx('快慢'), tx('慢了 {n} 倍').replace('{n}', String(SLOWED))]]} />}
        {!passing && <><Tabs label={tx('两份基因')} value={String(copies)} onChange={k => set({ copies: Number(k) as 0 | 1 | 2 })} tabs={[{ id: '0', label: tx('都没变') }, { id: '1', label: tx('变了一份') }, { id: '2', label: tx('两份都变') }]} />
        {!malaria && <Transport label={tx('血里的氧气')} value={oxygen} min={0} max={1} step={0.01} onChange={v => set({ oxygen: v })} start={tx('氧气少')} end={tx('氧气多')} />}
        <Tools>{!ui.inside && <Tool icon={MagnifyingGlassPlus} label={tx('钻进红细胞')} onClick={() => { set({ malaria: false }); place('inside') }} />}{!ui.inside && <Tool icon={Virus} label={tx(malaria ? '拿走疟原虫' : '放进疟原虫')} pressed={malaria} onClick={() => set({ malaria: !malaria })} />}</Tools></>}
      </>
    )
  }
}
/** Three letters in their colours. */
function Word({ word, rna }: { word: string; rna?: boolean }) { return <span className="dp-three">{[...word].map((l, i) => <i key={i} data-letter={l as Letter}>{rna && l === 'T' ? 'U' : l}</i>)}</span> }
