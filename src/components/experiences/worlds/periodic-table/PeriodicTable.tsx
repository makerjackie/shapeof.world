import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ChartBar, DotsThree, Flask, GridNine, Lightbulb, MagnifyingGlass, Shuffle, Swatches, Cards, Detective, X } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readOption, readPattern } from '~/lib/share-state'
import { useSiteBgm } from '~/lib/site-bgm'
import { useWorldReducedMotion } from '~/lib/world-motion'
import { subscribeWorldPlayback } from '~/lib/world-playback'
import { Action, Hint, Slider, StepBar, Tool, Tools, WorldTitle, type Step } from '~/components/experiences/world-kit'
import { Cabinet } from './Cabinet'
import { tileBounds, type CabinetBounds } from './cabinet-motion'
import { CardSound } from './card-sound'
import { Desk, loadAtomSpecimen, loadReactionLab, type Gas, type Pane } from './Desk'
import { chineseNames, elements, type Element } from './element-model'
import { elementStories } from './element-stories'
import { celsiusAt, heatingAt, heatReading, heatSamples, kinOf, looks, measureOf, measures, phase, placeOf, ROOM, short, valueOf, type Look } from './looks'
import { captureCabinet, sharedHeat } from './museum-entry'
import { readCollection, writeCollection } from './museum-collection'
import { Vapour } from './Vapour'
import { Piece, pictureSrc } from './picture'
import { experimentSymbols } from './reaction-model'
import './styles/cabinet.css'
import './styles/heat.css'
import './styles/desk.css'
import './styles/rooms.css'

const ElementDetective = lazy(() => import('./element-detective').then(m => ({ default: m.ElementDetective })))
const CardAlbum = lazy(() => import('./card-album').then(m => ({ default: m.CardAlbum })))

const of = (symbol: string) => elements.find(e => e.symbol === symbol)!
/** The pieces that take turns in the bay until somebody touches the cabinet. */
const showpieces = ['Bi', 'Au', 'Br', 'Cu', 'S', 'Ne']
type Room = 'cabinet' | 'hunt' | 'album'
type Chapter = 'shelf' | 'pattern' | 'try'

function Share({ state }: { state: Record<string, string | number> }) {
  useShareableState({ state })
  return null
}

export function PeriodicTable({ controls, active, wanted, onSpectrum }: {
  controls: ExperienceControls
  /** False while the visitor is at the lamp bench; everything here waits as it was. */
  active: boolean
  /** An element the bench asks to see. */
  wanted?: { symbol: Gas }
  onSpectrum: (gas?: Gas) => void
}) {
  const { locale } = useI18n(), en = locale === 'en', tx = useExperienceI18n()
  const say = (zh: string, english: string) => en ? english : zh
  const incoming = useIncomingShareState()
  const [capture] = useState(captureCabinet)
  const reduced = useWorldReducedMotion(), { muted } = useSiteBgm()

  const [look, setLook] = useState<Look>(() => capture ? 'all' : readOption(incoming, 'look', looks as readonly Look[] as readonly [Look, ...Look[]], 'all'))
  const [preview, setPreview] = useState<Element>(() => of(elements.find(e => e.symbol === readPattern(incoming, 'at', /^[A-Z][a-z]?$/, ''))?.symbol ?? { family: 'Na', react: 'Mg' }[look as string] ?? 'Bi'))
  const [open, setOpen] = useState<{ e: Element; from: CabinetBounds | null } | null>(() => {
    const e = !capture && elements.find(e => e.symbol === readPattern(incoming, 'el', /^[A-Z][a-z]?$/, ''))
    return e ? { e, from: null } : null
  })
  const [pane, setPane] = useState<Pane>(() => {
    const wish = readOption(incoming, 'pane', ['story', 'lab', 'atom', 'data', 'source'] as const, 'story')
    return wish === 'lab' && !(open && experimentSymbols.has(open.e.symbol)) ? 'story' : wish
  })
  /** Where the specimen goes back to; undefined while it stays on the desk. */
  const [landing, setLanding] = useState<CabinetBounds | null | undefined>(undefined)
  const [celsius, setCelsius] = useState(() => sharedHeat(incoming))
  const [room, setRoom] = useState<Room>('cabinet')
  const [panel, setPanel] = useState<'search' | 'looks' | 'more' | null>(null)
  const [query, setQuery] = useState('')
  const [tried, setTried] = useState<ReadonlySet<string>>(new Set())
  const [cue, setCue] = useState(0)
  const [touched, setTouched] = useState(false)
  const [opening, setOpening] = useState(!capture && !reduced && !open && look === 'all')
  const [collection, setCollection] = useState(() => readCollection('elements'))
  const [discoveries, setDiscoveries] = useState(() => readCollection('experiments'))
  const root = useRef<HTMLDivElement>(null), sound = useRef<CardSound | null>(null), heating = useRef(0), returnTo = useRef<string | null>(open?.e.symbol ?? null), came = useRef<'back' | 'previous' | 'next' | null>(null)

  useEffect(() => { writeCollection('elements', collection) }, [collection])
  useEffect(() => { writeCollection('experiments', discoveries) }, [discoveries])
  useEffect(() => { if (muted) sound.current?.dispose() }, [muted])
  useEffect(() => {
    const stop = () => sound.current?.dispose(), hide = () => { if (document.hidden) stop() }
    const unsubscribe = subscribeWorldPlayback({ onPause: stop })
    document.addEventListener('visibilitychange', hide)
    return () => { stop(); unsubscribe(); cancelAnimationFrame(heating.current); document.removeEventListener('visibilitychange', hide) }
  }, [])
  useEffect(() => {
    if (!opening) return
    const timer = window.setTimeout(() => setOpening(false), 2000)
    return () => clearTimeout(timer)
  }, [opening])
  useEffect(() => {
    // The views behind a specimen load once the cabinet is standing.
    const timer = window.setTimeout(() => { void loadReactionLab(); void loadAtomSpecimen() }, 2500)
    return () => clearTimeout(timer)
  }, [])
  const resting = active && look === 'all' && room === 'cabinet' && !open && !panel && !touched && !reduced && !capture
  useEffect(() => {
    if (!resting) return
    const timer = window.setInterval(() => {
      if (document.hidden) return
      setPreview(now => {
        const next = of(showpieces[(showpieces.indexOf(now.symbol) + 1) % showpieces.length])
        new Image().src = pictureSrc(of(showpieces[(showpieces.indexOf(next.symbol) + 1) % showpieces.length]), 'large')
        return next
      })
    }, 5200)
    return () => clearInterval(timer)
  }, [resting])

  const play = (cue: 'lift' | 'settle') => { if (!muted && !reduced) (sound.current ??= new CardSound())[cue]() }
  const interact = useCallback(() => controls.registerInteraction(), [controls])
  const touch = useCallback(() => { setTouched(true); interact() }, [interact])
  const show = useCallback((e: Element) => setPreview(e), [])
  const nameOf = useCallback((e: Element) => tx(chineseNames[e.atomicNumber - 1]), [tx])

  /** Specimen → desk. `node` is where it was standing. */
  const choose = useCallback((e: Element, node?: HTMLElement | null, to: Pane = 'story') => {
    const piece = node?.querySelector<HTMLElement>('.pm-piece')
    touch()
    setPanel(null)
    setCollection(now => now.has(e.symbol) ? now : new Set([...now, e.symbol]))
    setPreview(e)
    setPane(to)
    setLanding(undefined)
    setOpen({ e, from: piece ? tileBounds(piece) : null })
    returnTo.current = e.symbol
    came.current = 'back'
    play('lift')
  }, [touch, muted, reduced])
  function putBack() {
    if (!open || landing !== undefined) return
    const inside = pane === 'lab' || pane === 'atom'
    const spot = room === 'cabinet' ? root.current?.querySelector<HTMLElement>('.pm-cabinet[data-slim]') ? '.pm-hero .pm-piece' : `.pm-cell[data-element="${open.e.symbol}"] .pm-piece`
      : `.pm-album-grid [data-element="${open.e.symbol}"] .pm-piece, .pm-mystery-specimens [data-element="${open.e.symbol}"] .pm-piece`
    const piece = inside ? null : root.current?.querySelector<HTMLElement>(spot)
    play('settle')
    setLanding(piece?.offsetWidth ? tileBounds(piece) : null)
  }
  const landed = () => {
    setOpen(null)
    setLanding(undefined)
    const symbol = returnTo.current
    // Keyboard visitors carry on from the case they came from.
    if (symbol) requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`${room === 'cabinet' ? '.pm-cell' : '.pm-room-page button'}[data-element="${symbol}"]`)?.focus({ preventScroll: true }))
  }

  useEffect(() => { if (wanted) choose(of(wanted.symbol)) }, [wanted])

  const setDone = (id: string, value: boolean) => setTried(now => { const next = new Set(now); if (value) next.add(id); else next.delete(id); return next })
  const coolDown = () => cancelAnimationFrame(heating.current)
  const clear = () => { coolDown(); setPanel(null); setRoom('cabinet'); setQuery('') }
  const cellOf = (symbol: string) => root.current?.querySelector<HTMLElement>(`.pm-cell[data-element="${symbol}"]`)
  /** Light the cabinet another way, from wherever the visitor is. */
  function light(next: Look, first?: string) {
    interact()
    clear()
    putBack()
    returnTo.current = null
    if (first) { setTouched(true); setPreview(of(first)) }
    if (next === 'heat') setCelsius(ROOM)
    setLook(next)
  }
  function take(symbol: string, to: Pane, step: string) {
    clear()
    setDone(step, false)
    setLook(step === 'take' ? 'all' : 'react')
    choose(of(symbol), room === 'cabinet' && !open ? cellOf(symbol) : null, to)
  }
  function setHeat(value: number) {
    coolDown()
    if (!tried.has('heat')) setDone('heat', true)
    interact()
    setCelsius(value)
  }
  function heatUp() {
    setDone('heat', true)
    coolDown()
    const from = celsius, began = performance.now()
    if (reduced) { setCelsius(3300); return }
    const tick = (now: number) => {
      const t = Math.min(1, (now - began) / 7800)
      setCelsius(heatingAt(from, t))
      if (t < 1) heating.current = requestAnimationFrame(tick)
    }
    heating.current = requestAnimationFrame(tick)
  }

  const measure = measureOf(look), kin = kinOf(preview)
  const here = look === 'family' ? 'family' : look === 'heat' || measure ? 'heat' : look === 'react' ? 'react' : 'cabinet'
  const now = room !== 'cabinet' ? 'cabinet' : !open ? here
    : here === 'family' || here === 'heat' ? here : pane === 'lab' ? open.e.symbol === 'Ne' ? 'neon' : 'sodium' : here === 'react' ? 'react' : 'take'
  const chapters = [
    { id: 'shelf', label: say('展柜', 'Cabinet'), icon: GridNine },
    { id: 'pattern', label: say('找规律', 'Patterns'), icon: ChartBar },
    { id: 'try', label: say('动手试', 'Try it'), icon: Flask },
  ] as const
  const steps: Step<Chapter>[] = [
    { id: 'cabinet', chapter: 'shelf', title: say('元素周期表', 'The periodic table'), enter: () => { light('all', 'Bi'); setTouched(false) } },
    { id: 'take', chapter: 'shelf', title: say('取出一件', 'Take one out'), enter: () => take('Bi', 'story', 'take') },
    { id: 'family', chapter: 'pattern', title: say('同一列，脾气相近', 'One column, one temper'), enter: () => light('family', 'Na') },
    { id: 'heat', chapter: 'pattern', title: say('把整个柜子加热', 'Heat the cabinet'), enter: () => { setDone('heat', false); light('heat') }, show: heatUp, seconds: 9 },
    { id: 'react', chapter: 'try', title: say('亮着的，能动手试', 'The lit ones do something'), enter: () => light('react', 'Mg') },
    { id: 'sodium', chapter: 'try', title: say('把钠放进水里', 'Put sodium in water'), enter: () => take('Na', 'lab', 'sodium'), show: () => { setDone('sodium', true); setCue(c => c + 1) } },
    { id: 'neon', chapter: 'try', title: say('给氖通上电', 'Give neon some electricity'), enter: () => take('Ne', 'lab', 'neon'), show: () => { setDone('neon', true); setCue(c => c + 1) } },
  ]

  const words = query.trim().toLowerCase()
  const found = useMemo(() => {
    if (!words) return []
    const exact = elements.find(e => e.symbol.toLowerCase() === words || String(e.atomicNumber) === words || chineseNames[e.atomicNumber - 1] === words)
    const loose = elements.filter(e => e !== exact && e.name.toLowerCase().includes(words))
    return exact ? [exact, ...(words.length > 2 ? loose : [])] : loose
  }, [words])
  const matches = useMemo(() => panel === 'search' && words ? new Set(found.map(e => e.symbol)) : null, [panel, words, found])

  useEffect(() => {
    if (!active) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (panel) setPanel(null)
      else if (open) putBack()
      else if (room !== 'cabinet') setRoom('cabinet')
      else return
      event.preventDefault()
      event.stopPropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  const solids = look === 'heat' ? elements.filter(e => phase(e.symbol, celsius) === 'solid') : []
  const names = (list: Element[]) => en ? list.map(e => e.name.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1') : list.map(nameOf).join('和')
  const reading = heatReading(celsius)
  const heatLine = reading === ROOM ? say('室温下只有溴和汞是液体。', 'Only bromine and mercury are liquid.')
    : !solids.length ? say('没有一种还是固体了。', 'Nothing is solid any more.')
    : solids.length <= 2 ? say('只有' + names(solids) + '还是固体。', `Only ${names(solids)} ${solids.length > 1 ? 'are' : 'is'} still solid.`)
    : say('还有 ' + solids.length + ' 种是固体。', `${solids.length} are still solid.`)
  const title = measure ? say(measure.zh, measure.en) : steps.find(s => s.id === here)!.title
  const text = measure ? say(measure.note, measure.noteEn) : look === 'family' ? say(kin.zh, kin.en)
    : look === 'heat' ? say('拖一拖温度，看谁先化掉。', 'Drag the temperature and see who melts first.')
    : look === 'react' ? say('点一个，看它遇到水、氧气或者电会怎样。', 'Pick one and see what water, oxygen or electricity does to it.')
    : <>{say('118 种元素，都在这个柜子里。', 'All 118 elements in one cabinet.')}<br/>
      <span className="pm-pick">{say('点一个，拿出来看。', 'Pick one and take it out.')}</span>
      <span className="pm-swipe">{say('滑动展柜，点一个看看。', 'Swipe around and tap one.')}</span></>
  const story = elementStories[preview.symbol], amount = measure ? valueOf(preview, measure.id) : null
  const share: Record<string, string | number> = { step: 'table', ...look !== 'all' && { look }, ...look === 'family' && { at: preview.symbol },
    ...look === 'heat' && { t: celsius }, ...open && { el: open.e.symbol }, ...open && pane !== 'story' && { pane } }

  const choice = (next: Look, label: string) => <button key={next} type="button" aria-pressed={look === next} onClick={() => light(next, next === 'family' ? 'Na' : next === 'react' ? 'Mg' : measureOf(next)?.first)}>{label}</button>
  const enter = (next: Room) => { interact(); setPanel(null); setOpen(null); setLanding(undefined); setRoom(next) }

  return <div className="pm-frame" hidden={!active} inert={!active}>
    {active && <Share state={share}/>}
    <div className="pm-world" ref={root} data-capture={capture || undefined} data-locale={locale} data-out={open && landing === undefined || undefined} data-room={room} data-panel={panel ?? undefined}>
      <Cabinet look={look} preview={preview} out={open?.e.symbol} celsius={celsius} en={en} nameOf={nameOf} matches={matches} opening={opening}
        inert={!!open && landing === undefined || room !== 'cabinet'} onPreview={show} onChoose={choose} onTouched={touch}>
        <WorldTitle key={here + (measure?.id ?? '')} opening={look === 'all'} title={title}
          text={look === 'heat' ? <><span className="pm-drag">{text}</span><span className="pm-touch">{tx('拖动调温，点标本看熔点。')}</span></> : text}/>
        {look === 'heat' ? <div className="pm-heat">
          <div className="pm-samples" data-calm={reduced || undefined} role="group" aria-label={tx('点标本看熔点')}>
            {heatSamples.map(({ symbol, melt }) => {
              const state = phase(symbol, celsius)
              return <div key={symbol} data-sample={symbol} data-phase={state}>
                <Action onClick={() => setHeat(melt)}>
                  <span className="pm-metal" aria-hidden="true"/>
                  {state === 'gas' && <Vapour symbol={symbol}/>}
                  <span>{nameOf(of(symbol))}{state === 'gas' && <span className="sr-only"> {tx('气体')}</span>}</span>
                  <span className="sr-only">{tx('熔点')} {melt} °C</span>
                </Action>
              </div>
            })}
          </div>
          <output className={String(reading).length > 4 ? 'pm-precise' : undefined}>{reading}<small> °C</small></output>
          <Slider label={say('整个柜子的温度', 'Temperature of the whole cabinet')} value={placeOf(celsius)} step={.002} readout={`${reading} °C`}
            onChange={value => setHeat(celsiusAt(value))}/>
          <p aria-live="polite">{heatLine}</p>
          <small className="pm-scale">{tx('放大示意')}</small>
          <ul><li data-phase="solid">{say('固体', 'Solid')}</li><li data-phase="liquid">{say('液体', 'Liquid')}</li><li data-phase="gas">{say('气体', 'Gas')}</li><li data-phase="unknown">{say('没测过', 'Unknown')}</li></ul>
        </div> : <button type="button" className="pm-hero" data-element={preview.symbol} data-out={open?.e === preview || undefined}
          aria-label={`${say('取出来看', 'Take out')} ${nameOf(preview)}`} onClick={ev => choose(preview, ev.currentTarget, look === 'react' && experimentSymbols.has(preview.symbol) ? 'lab' : 'story')}>
          <span className="pm-spot" key={preview.symbol}><Piece e={preview} size="large" lead/></span>
          <span className="pm-caption" key={`${preview.symbol}-words`}>
            <small>{preview.atomicNumber}{look === 'family' && <> · {say(kin.name.zh, kin.name.en)}</>}</small>
            <strong>{nameOf(preview)}<b>{preview.symbol}</b></strong>
            <span>{measure ? amount === null ? say('还没有测到', 'Not measured yet') : <em>{short(amount)} {measure.unit}</em> : en ? story.titleEn : story.title}</span>
            <u>{look === 'react' && experimentSymbols.has(preview.symbol) ? say('动手试', 'Try it') : say('取出来看', 'Take it out')}<ArrowRight aria-hidden="true"/></u>
          </span>
        </button>}
      </Cabinet>

      {room !== 'cabinet' && <div className="pm-room-page" inert={!!open && landing === undefined}>
        <button type="button" className="pm-back" onClick={() => { interact(); setRoom('cabinet') }}><ArrowLeft aria-hidden="true"/>{say('回到展柜', 'Back to the cabinet')}</button>
        <Suspense fallback={null}>{room === 'hunt' ? <ElementDetective picture={e => <Piece e={e} size="large"/>} onChoose={choose} onInteract={interact}/>
          : <CardAlbum collected={collection} picture={e => <Piece e={e}/>} onChoose={choose}/>}</Suspense>
      </div>}

      {open && <Desk key={open.e.symbol} e={open.e} en={en} pane={pane} from={open.from} to={landing} reduced={reduced} active={active} cue={cue} focus={came.current} discoveries={discoveries}
        onPane={setPane} onClose={putBack} onClosed={landed} onInteract={interact} onSpectrum={gas => { sound.current?.dispose(); onSpectrum(gas) }}
        onGo={(e, way) => { choose(e, null, pane === 'lab' && !experimentSymbols.has(e.symbol) ? 'story' : pane); came.current = way }}
        onDiscover={id => setDiscoveries(now => new Set([...now, id]))} onTried={() => setDone(open.e.symbol === 'Ne' ? 'neon' : 'sodium', true)}
        onPower={on => { if (!muted) (sound.current ??= new CardSound()).switchPower(on) }}/>}
    </div>

    {active && !capture && <>
      {!open && room === 'cabinet' && <Hint>{say('展示图由 AI 参考实拍照片生成，大小不按比例。', 'Display images made by AI from real photographs. Not to scale.')}</Hint>}
      <Tools>
        <Tool icon={MagnifyingGlass} label={say('找一种元素', 'Find an element')} pressed={panel === 'search'} onClick={() => { interact(); setQuery(''); if (open) putBack(); setRoom('cabinet'); setPanel(panel === 'search' ? null : 'search') }}/>
        <Tool icon={Swatches} label={say('换一种看法', 'See it another way')} pressed={panel === 'looks'} onClick={() => { interact(); setPanel(panel === 'looks' ? null : 'looks') }}/>
        <Tool icon={DotsThree} label={say('更多', 'More')} pressed={panel === 'more'} onClick={() => { interact(); setPanel(panel === 'more' ? null : 'more') }}/>
      </Tools>
      {panel && <>{panel !== 'search' && <button type="button" className="pm-veil" tabIndex={-1} aria-label={say('收起', 'Close')} onClick={() => setPanel(null)}/>}
        <div className="pm-panel" data-panel={panel} data-experience-overlay="true">
          {panel === 'search' ? <form onSubmit={ev => { ev.preventDefault(); if (found[0]) choose(found[0], cellOf(found[0].symbol)) }}>
            <label><MagnifyingGlass aria-hidden="true"/><input autoFocus type="search" enterKeyHint="search" autoComplete="off" value={query} aria-label={say('名称、符号或序数', 'Name, symbol or number')} placeholder={say('铁、Fe 或 26', 'Iron, Fe or 26')} onChange={ev => { interact(); setQuery(ev.target.value) }}/>
              <button type="button" aria-label={say('收起', 'Close')} onClick={() => setPanel(null)}><X aria-hidden="true"/></button></label>
            {words && <ul>{found.slice(0, 5).map(e => <li key={e.symbol}><button type="button" onClick={() => choose(e, cellOf(e.symbol))}><span><Piece e={e}/></span><b>{e.symbol}</b>{nameOf(e)}<small>{e.atomicNumber}</small></button></li>)}
              {!found.length && <li>{say('柜子里没有这一种。', 'No such element in the cabinet.')}</li>}</ul>}
          </form> : panel === 'looks' ? <>
            <div>{choice('all', say('原来的样子', 'As it is'))}{choice('family', say('同一列，脾气相近', 'By column'))}{choice('heat', say('把整个柜子加热', 'Heat the cabinet'))}{choice('react', say('能动手试的', 'The ones to try'))}</div>
            <h3>{say('按数值上色', 'Shade by')}</h3>
            <div className="pm-chips">{measures.map(m => choice(m.id, say(m.zh, m.en)))}</div>
          </> : <div>
            <button type="button" onClick={() => enter('hunt')}><Detective aria-hidden="true"/>{say('元素侦探', 'Element detective')}</button>
            <button type="button" onClick={() => enter('album')}><Cards aria-hidden="true"/>{say('元素卡册', 'Your collection')}<small>{collection.size} / 118</small></button>
            <button type="button" onClick={() => { setPanel(null); setOpen(null); setLanding(undefined); onSpectrum() }}><Lightbulb aria-hidden="true"/>{say('找回那盏灯', 'The lost light')}</button>
            <button type="button" onClick={() => { const pool = elements.filter(e => !collection.has(e.symbol)), from = pool.length ? pool : elements, e = from[Math.floor(Math.random() * from.length)]; clear(); choose(e, open ? null : cellOf(e.symbol)) }}><Shuffle aria-hidden="true"/>{say('随便取一件', 'Surprise me')}</button>
          </div>}
        </div></>}
      <StepBar world="periodic-table" label={say('怎么看这个柜子', 'Ways through the cabinet')} chapters={chapters} steps={steps} now={now} shown={tried.has(now)}/>
    </>}
  </div>
}
