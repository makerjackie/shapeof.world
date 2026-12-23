import { ArrowCounterClockwise, ArrowLeft, ArrowRight, BookOpen, Eye, Hand, Knife, MagnifyingGlass, PersonSimple, SlidersHorizontal, SquaresFour, Stack, Tag as TagIcon, Target, TShirt, X } from '@phosphor-icons/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Box3, Vector3 } from 'three'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { assetUrl } from '~/lib/asset-host'
import { readNumber, readOption } from '~/lib/share-state'
import { FEATURED_CONCEPT_NAMES, noteFor, SYSTEM_LABELS, SYSTEM_NOTES, SYSTEMS, type SystemId } from './anatomy'
import { FOLDER, loadConcepts, loadFirst, type Atlas, type Concept, type Origin, type Piece, type Point, type Who } from './atlas-file'
import { anatomySearchHaystack, translateAnatomyName } from './anatomy-names'
import { onStage, type Key, type Live, type Mode, type Place, type Sex, type View, type Way } from './Body'
import { ANSWER, CREDIT, find, LAYERS, LEVELS, NAMES, ORGAN, ORGANS, SECTION, WAYS, type OrganId } from './content'
import { useWords } from './english'
import { NameTags, type Tag, type TagRefs } from './Names'
import { Scene, type Shot } from './Stage'
import { SourceList } from './Sources'
import { BASE, handsAndFeet, isBrain, STAGES, type StageId } from './shapes'
import './styles/HumanAtlas.css'

const modes = ['whole', 'layers', 'cut', 'apart', 'close'] as const satisfies readonly Mode[], SEXES = ['both', 'her', 'him'] as const satisfies readonly Sex[], ways = ['y', 'z', 'x'] as const satisfies readonly Way[]
const SOLID = SYSTEMS.map(s => s.id).filter(s => s !== 'integumentary'), PAIR = .4
type Chosen = { id: string; name: string; zh?: string } & Partial<Record<Key, number[]>>
const isBody = (k: Key): k is Who => k !== 'part'
/** A long Chinese heading breaks at its comma, not in the middle of a word. */
const lines = (s: string) => s.length > 10 ? s.replace('，', '，\n') : s
const ease = (t: number) => t * t * (3 - 2 * t)

export function HumanAtlas({ controls }: { controls: ExperienceControls }) {
  const tx = useWords(useExperienceI18n()), { locale } = useI18n(), incoming = useIncomingShareState(), chinese = locale !== 'en'
  const [mode, setMode] = useState<Mode>(() => readOption(incoming, 'mode', modes, 'whole')), [who, setWho] = useState<Sex>(() => readOption(incoming, 'who', SEXES, 'both')), [stage, setStage] = useState<StageId>(() => readOption(incoming, 'layer', STAGES, 'skin')), [organ, setOrgan] = useState<OrganId>(() => readOption(incoming, 'organ', ORGANS, 'heart'))
  const [peel, setPeel] = useState(() => STAGES.indexOf(stage)), [explode, setExplode] = useState(() => readNumber(incoming, 'open', 1, { min: 0, max: 1 }))
  const [way, setWay] = useState<Way>(() => readOption(incoming, 'way', ways, 'y')), [cut, setCut] = useState(() => readNumber(incoming, 'cut', .24, { min: 0, max: 1 })), [open, setOpen] = useState(() => readNumber(incoming, 'knife', ORGAN[organ].cut?.start ?? 0, { min: 0, max: 1 })), [clear, setClear] = useState(false)
  // Not part of a shared link: whoever opens one always meets them dressed.
  const [dressed, setDressed] = useState(true)
  const [bodies, setBodies] = useState<Partial<Record<Who, Atlas>>>({}), [parts, setParts] = useState<Partial<Record<OrganId, Atlas>>>({}), [concepts, setConcepts] = useState<Concept[]>([]), [failed, setFailed] = useState(false), [ready, setReady] = useState<Partial<Record<Key, boolean>>>({}), [fine, setFine] = useState(1)
  const [chosen, setChosen] = useState<Chosen | null>(null), [alone, setAlone] = useState(false), [systems, setSystems] = useState<SystemId[] | null>(null), [panel, setPanel] = useState<'find' | 'systems' | 'sources' | null>(null), [query, setQuery] = useState('')
  const [answer, setAnswer] = useState(false), [lit, setLit] = useState(false), [reset, setReset] = useState(0), [busy, setBusy] = useState(false), [named, setNamed] = useState(true), [audit, setAudit] = useState(false)
  const still = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const chapter = ORGAN[organ], view = useRef<View>({ mode, who, peel, explode: 0, way, cut, organ: chapter, open, clear, systems: null, picked: {}, alone: false, places: {}, dressed, audit, still }), lives = useRef<Partial<Record<Key, Live>>>({}), spin = useRef(true), tagRefs: TagRefs = useRef({ box: [], line: [], dot: [] })
  const act = useRef<{ what: 'peel' | 'explode' | 'cut' | 'open'; from: number; to: number; t: number; seconds: number } | null>(null)
  const fma = chosen ? /^FMA(\d+)$/.exec(chosen.id)?.[1] : undefined
  useShareableState({ state: { mode, ...(who !== 'both' ? { who } : {}), ...(mode === 'layers' ? { layer: stage } : mode === 'cut' ? { way, cut: Math.round(cut * 1000) / 1000 } : mode === 'apart' ? { open: Math.round(explode * 100) / 100 } : mode === 'close' ? { organ, ...(chapter.cut ? { knife: Math.round(open * 100) / 100 } : {}) } : {}), ...(chosen && !chosen.part ? fma ? { part: Number(fma) } : { named: chosen.id } : {}) } })

  // Only what the page shows is fetched: both bodies, one body, or one organ.
  const asked = useRef(new Set<string>()), part = parts[organ], needs = mode === 'close' && !alone ? part ? 'none' : 'part' : mode === 'apart' && who === 'both' ? 'him' : who
  const fetchAll = useCallback(() => {
    setFailed(false)
    const get = (name: string, done: (a: Atlas) => void) => { if (asked.current.has(name)) return; asked.current.add(name); loadFirst(name).then(done).catch(e => { console.error(e); asked.current.delete(name); setFailed(true) }) }
    if (needs === 'part') get(`ch-${organ}`, a => setParts(p => ({ ...p, [organ]: a })))
    else if (needs !== 'none') for (const k of needs === 'both' ? ['her', 'him'] as const : [needs]) get(k, a => setBodies(b => ({ ...b, [k]: a })))
  }, [needs, organ])
  useEffect(fetchAll, [fetchAll])
  const anyone = !!bodies.her || !!bodies.him
  useEffect(() => { if (anyone && !asked.current.has('concepts')) { asked.current.add('concepts'); loadConcepts().then(setConcepts).catch(() => asked.current.delete('concepts')) } }, [anyone])
  const both = useMemo(() => bodies.her && bodies.him ? [bodies.her, bodies.him] : [], [bodies])

  const shared = useRef({ part: readNumber(incoming, 'part', 0, { min: 0, max: 9_999_999 }), done: false })
  useEffect(() => { if (shared.current.done || !concepts.length) return; shared.current.done = true; const id = shared.current.part ? `FMA${shared.current.part}` : readOption(incoming, 'named', concepts.map(c => c.id), ''), c = id ? concepts.find(x => x.id === id) : undefined; if (c) setChosen(c) }, [concepts, incoming])

  const limbs = useMemo(() => ({ her: bodies.her ? handsAndFeet(bodies.her) : [], him: bodies.him ? handsAndFeet(bodies.him) : [] }), [bodies])
  const picked = useMemo((): View['picked'] => chosen ? { her: chosen.her, him: chosen.him, part: chosen.part } : answer && mode === 'layers' && stage === 'bones' || lit && mode === 'apart' ? limbs : {}, [chosen, answer, mode, stage, lit, limbs])
  const atlasOf = (k: Key) => k === 'part' ? part : bodies[k]
  const boxOf = (k: Key, set: readonly number[]): Box3 | null => { const a = atlasOf(k); if (!a || !set.length) return null; const b = new Box3(); for (const i of set) if (a.pieces[i]) b.expandByPoint(new Vector3(...a.pieces[i].low)).expandByPoint(new Vector3(...a.pieces[i].high)); return b.isEmpty() ? null : b }
  const standing = onStage({ mode, who, alone } as View)
  /** Two people side by side; or the two copies of one chosen piece, close together. */
  const places = ((): Partial<Record<Key, Place>> => {
    const turn = mode === 'cut' && way === 'x' && !alone ? -Math.PI / 2 : 0, wide = turn ? .27 : mode === 'cut' && way === 'y' ? .35 : PAIR, two = standing.length === 2
    if (!alone || !chosen) return Object.fromEntries(standing.map((k, i) => [k, { x: two ? (i ? wide : -wide) : 0, y: 0, z: 0, turn }]))
    const boxes = standing.map(k => boxOf(k, chosen[k] ?? [])), w = Math.max(.01, ...boxes.map(b => b ? b.max.x - b.min.x : 0))
    return Object.fromEntries(standing.map((k, i) => { const c = boxes[i]?.getCenter(new Vector3()); return [k, { x: (boxes.every(Boolean) && two ? (i ? 1 : -1) * w * .62 : 0) - (c?.x ?? 0), y: 1 - (c?.y ?? 1), z: -(c?.z ?? 0), turn: 0 }] }))
  })()
  const v = view.current; Object.assign(v, { mode, who, systems, picked, alone: alone && !!chosen, places, dressed, audit, still, way, clear, organ: chapter })
  if (!act.current) { v.peel = peel; v.explode = mode === 'apart' ? explode : 0; v.cut = cut; v.open = open }

  const tick = useCallback((dt: number) => {
    const a = act.current; if (!a) return
    a.t = still ? 1 : Math.min(1, a.t + dt / a.seconds); const at = a.from + (a.to - a.from) * (a.what === 'cut' ? a.t : ease(a.t))
    view.current[a.what] = at; if (a.what === 'peel') { setPeel(at); setStage(STAGES[Math.round(a.to)]) } else ({ explode: setExplode, cut: setCut, open: setOpen })[a.what](at)
    if (a.t === 1) { act.current = null; setBusy(false) }
  }, [still])
  const run = (what: NonNullable<typeof act.current>['what'], from: number, to: number, seconds: number) => { act.current = { what, from, to, t: 0, seconds }; setBusy(true) }
  const stop = () => { act.current = null; setBusy(false) }
  const drop = () => { setChosen(null); setAlone(false) }
  const goStage = (next: StageId) => { const from = mode === 'layers' ? peel : 0, to = STAGES.indexOf(next); setMode('layers'); setStage(next); setSystems(null); setAnswer(false); drop(); if (from === to) { stop(); setPeel(to) } else run('peel', from, to, 1.5 + Math.abs(to - from) * .6) }
  const goOrgan = (next: OrganId) => { const start = ORGAN[next].cut?.start ?? 0; stop(); setMode('close'); setOrgan(next); setClear(false); setSystems(null); setPanel(null); drop(); spin.current = true; setOpen(start); view.current.open = start }
  const goCut = (next: Way) => { stop(); setMode('cut'); setWay(next); setSystems(null); drop(); const from = next === 'y' ? 0 : .12, to = next === 'y' ? .235 : .5; view.current.cut = from; setCut(from); run('cut', from, to, 2.6) }
  const enter = (next: Mode) => {
    setPanel(null); drop(); setLit(false); setAnswer(false); spin.current = true
    if (next === 'layers') return goStage('skin')
    if (next === 'close') return goOrgan(organ)
    if (next === 'cut') return goCut('y')
    stop(); setMode(next); setSystems(null)
    if (next === 'apart') { view.current.explode = 0; setExplode(0); run('explode', 0, 1, 6) }
  }
  const nameIn = useCallback((k: Key, name: string) => k === 'part' ? [] : bodies[k]?.pieces.filter(p => p.name.toLowerCase() === name.toLowerCase()).map(p => p.index) ?? [], [bodies])
  const pick = useCallback((k: Key, i: number) => {
    controls.registerInteraction(); const p = (k === 'part' ? parts[organ] : bodies[k])?.pieces[i]; if (!p) return; spin.current = false; setPanel(null); setAlone(false)
    setChosen({ id: p.conceptId, name: p.name, zh: p.zh, ...(k === 'part' ? { part: [i] } : { her: k === 'her' ? [i] : nameIn('her', p.name), him: k === 'him' ? [i] : nameIn('him', p.name) }) })
  }, [bodies, parts, organ, controls, nameIn])
  const choose = (c: Concept) => { setPanel(null); setChosen(c); setAlone(true); setSystems(null); if (mode === 'close' || mode === 'cut') setMode('whole'); if (who !== 'both' && !c[who].length) setWho(who === 'her' ? 'him' : 'her') }
  const toggle = (id: SystemId) => { drop(); const now = systems ?? SOLID; setSystems(now.includes(id) ? now.filter(x => x !== id) : [...now, id]) }
  const openSystems = () => { setPanel(p => p === 'systems' ? null : 'systems'); if (mode === 'close' || mode === 'cut') { setMode('whole'); drop() } if (!systems) setSystems([...SOLID]) }
  const home = () => { setReset(n => n + 1); setSystems(null); drop(); setPanel(null); spin.current = true }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest?.('input,textarea')
      if (e.key === '/' && !typing) { e.preventDefault(); setPanel('find') }
      if (e.key === 'Escape') { setPanel(null); setChosen(null); setAlone(false) }
    }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key)
  }, [])

  const nameOf = useCallback((p: { name: string; zh?: string }) => chinese ? p.zh ?? translateAnatomyName(p.name) : p.name.charAt(0).toUpperCase() + p.name.slice(1), [chinese])
  const countOf = (n: number) => `${n} ${chinese ? tx('件') : n === 1 ? 'piece' : 'pieces'}`
  const results = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return FEATURED_CONCEPT_NAMES.map(n => concepts.find(c => c.name.toLowerCase() === n.toLowerCase())).filter((c): c is Concept => !!c)
    return concepts.filter(c => (c.zh ? `${c.zh} ${c.name.toLowerCase()}` : anatomySearchHaystack(c.name)).includes(term) || c.id.toLowerCase().includes(term)).sort((a, b) => a.name.length - b.name.length).slice(0, 80)
  }, [concepts, query])
  const shown = standing.filter(isBody).map(k => bodies[k]).filter((a): a is Atlas => !!a)
  const counts = useMemo(() => { const n = {} as Record<SystemId, number>; for (const a of shown) for (const p of a.pieces) n[p.system] = (n[p.system] ?? 0) + 1; return n }, [shown.map(a => a.file).join()]) // eslint-disable-line react-hooks/exhaustive-deps
  const origins = useMemo(() => { const n: Record<Origin, number> = { own: 0, moved: 0, mirrored: 0, bent: 0, drawn: 0 }; for (const a of shown) for (const p of a.pieces) n[p.origin]++; return n }, [shown.map(a => a.file).join()]) // eslint-disable-line react-hooks/exhaustive-deps

  // What the camera looks at.
  const two = standing.length === 2, height = who === 'her' ? 1.6 : 1.72, full: Shot = { at: [0, height / 2, 0], from: [.1, .05, 1], radius: height / 2 * 1.08, wide: two ? .8 : .42 }
  const around = (b: Box3 | null, from: Point, room = 1): Shot | null => { if (!b) return null; const s = b.getSize(new Vector3()), c = b.getCenter(new Vector3()), flat = Math.hypot(from[0], from[2]) || 1, tilt = Math.abs(from[1]) / Math.hypot(...from), w = (s.x * Math.abs(from[2]) + s.z * Math.abs(from[0])) / flat, h = s.y * Math.sqrt(1 - tilt * tilt) + (s.z * Math.abs(from[2]) + s.x * Math.abs(from[0])) / flat * tilt; return { at: [c.x, c.y, c.z], from, radius: Math.max(.006, h / 2 * 1.06) * room, wide: Math.max(.006, w / 2 * 1.04) * room } }
  const frameBox = useMemo(() => { if (!part) return null; const b = new Box3(), re = chapter.frame; for (const p of part.pieces) if (!re || re.test(p.name)) b.expandByPoint(new Vector3(...p.low)).expandByPoint(new Vector3(...p.high)); return b }, [part, chapter])
  const lonely = (() => { if (!alone || !chosen) return null; const b = new Box3(); for (const k of standing) { const q = boxOf(k, chosen[k] ?? []), p = places[k]; if (q && p) b.union(q.translate(new Vector3(p.x, p.y, p.z))) } return b.isEmpty() ? null : around(b, [.4, .12, 1]) })()
  const near = mode === 'close' && !alone ? around(frameBox, chapter.from, chapter.room) : null
  const shot: Shot = lonely ?? near ?? (mode === 'layers' ? stage === 'organs' ? { at: [0, who === 'her' ? 1.16 : 1.2, 0], from: [.14, .05, 1], radius: .52, wide: two ? .66 : .28 } : { ...full, from: [two ? .16 : .32, .06, 1] } : mode === 'cut' ? way === 'y' ? { at: [0, 1.65 * (1 - cut), 0], from: [0, 1.15, 1], radius: two ? .27 : .24, wide: two ? .63 : .33 } : { ...full, from: [.1, .05, 1], wide: way === 'x' ? two ? .5 : .24 : full.wide } : full)
  const shotKey = lonely ? `lone-${chosen!.id}-${who}` : near ? `organ-${organ}` : mode === 'close' && !alone ? 'waiting' : `${mode}-${who}-${mode === 'layers' ? stage + (answer ? '-lit' : '') : mode === 'cut' ? way : ''}`

  // The names around it.
  const level = LEVELS.find(l => 1 - cut > l.above) ?? LEVELS[LEVELS.length - 1], tidy = !!chosen || !!panel, bare = !systems && !chosen && !answer && named && !panel
  const tags = useMemo((): Tag[] => {
    if (!bare) return []
    const make = (key: Key, a: Atlas | undefined, list: readonly { find: RegExp; text: string }[], side: Tag['side'], onFace = false) => a ? list.flatMap((l): Tag[] => { const pieces = find(a, l.find); return pieces.length ? [{ key, text: tx(l.text), pieces, side, onFace }] : [] }) : []
    if (mode === 'close') return make('part', part, chapter.labels, 0)
    const set = mode === 'layers' ? NAMES[stage] : mode === 'cut' && way === 'y' ? level : null; if (!set) return []
    return who === 'both' ? [...make('her', bodies.her, set.her, -1, mode === 'cut'), ...make('him', bodies.him, set.him, 1, mode === 'cut')] : [...make(who, bodies[who], set.her, -1, mode === 'cut'), ...make(who, bodies[who], set.him, 1, mode === 'cut')]
  }, [bare, mode, part, chapter, stage, way, level, who, bodies, tx])
  const frame = useMemo((): Partial<Record<Key, Box3>> => { const b = mode === 'layers' && stage === 'organs' ? new Box3(new Vector3(-.17, .8, -.05), new Vector3(.17, 1.6, .05)) : mode === 'cut' ? new Box3(new Vector3(-.26, .8, -.02), new Vector3(.26, .9, .02)) : new Box3(new Vector3(-.27, 0, -.02), new Vector3(.27, 1.7, .02)); return { her: b, him: b, ...(frameBox ? { part: frameBox } : {}) } }, [mode, stage, frameBox])

  const main = chosen ? (['her', 'him', 'part'] as const).map(k => ({ k, p: atlasOf(k)?.pieces[chosen[k]?.[0] ?? -1] })).filter((x): x is { k: Key; p: Piece } => !!x.p) : [], first = main[0]?.p, system = first ? isBrain(first) ? 'nervous' : first.system : null, listed = main.length ? chosen![main[0].k]! : []
  const originText = (k: Key, p: Piece) => k === 'part' ? CREDIT[chapter.source] : k === 'him' ? p.origin === 'own' ? '他：来自这副男性参照模型' : p.origin === 'bent' ? '他：借自另一位男性的扫描，放进了这副胸腔' : '他：本页自己画的' : ({ own: '她：来自人类参考图谱的女性模型', moved: '她：来自一位女性捐献者的 CT，转过姿势', mirrored: '她：这一侧没扫到，用另一侧镜像补上', bent: '她：借自男性模型，按她的身形调整，只看位置，不比大小', drawn: '她：本页自己画的' })[p.origin]
  const told = LAYERS[stage], following = STAGES[STAGES.indexOf(stage) + 1], beside = (by: number) => goOrgan(ORGANS[(ORGANS.indexOf(organ) + by + ORGANS.length) % ORGANS.length]), everything = SYSTEMS.every(s => systems?.includes(s.id)), loaded = mode === 'close' && !alone ? !!part && !!ready.part : standing.some(k => ready[k]), skinSeen = systems ? systems.includes('integumentary') : mode === 'whole' || mode === 'cut' || mode === 'layers' && peel < 1
  const shelf = useRef<HTMLDivElement>(null); useEffect(() => { const s = shelf.current, b = s?.querySelector<HTMLElement>('[aria-pressed=true]'); if (s && b) s.scrollTo({ left: b.offsetLeft - s.clientWidth / 2 + b.offsetWidth / 2, behavior: still ? 'auto' : 'smooth' }) }, [organ, mode, still])
  const scene = useMemo(() => ({ ...bodies, ...(mode === 'close' && part ? { part } : {}) }), [bodies, mode, part])

  return (
    <WorldStage id="human-atlas" label={tx('人体可以一件一件拆开')} controls={controls} shade="side">
      <Scene bodies={scene} view={view} lives={lives} mode={mode} shot={shot} shotKey={shotKey} reset={reset} spin={spin} card={tidy} label={tx('可以转动的人体模型。拖动旋转，点一件看名字。')} tags={tags} tagRefs={tagRefs} frame={frame} onPick={pick} onReady={useCallback((k: Key) => setReady(r => ({ ...r, [k]: true })), [])} onFine={setFine} onTick={tick} />
      {tags.length > 0 && <NameTags tags={tags} refs={tagRefs} label={tx('各部分的名字')} onPick={pick} />}
      {mode === 'whole' && !systems && !chosen && !panel && (
        <WorldTitle opening kicker={tx('一女一男，近 4,500 件，每一件都能点')} title={tx('人体可以一件一件拆开').replace('人体可以', '人体可以\n')} text={tx('皮肤、肌肉、骨骼，一层套着一层。可以脱开，可以切开，也可以全部摊在桌上。')}>
          <Action primary icon={Stack} onClick={() => goStage('muscle')}>{tx('一层层脱开')}</Action>
          <Action icon={Knife} onClick={() => enter('cut')}>{tx('切开看')}</Action>
        </WorldTitle>
      )}
      {mode === 'layers' && !systems && (
        <>
          <Tabs label={tx('五层')} value={stage} onChange={goStage} tabs={STAGES.map(id => ({ id, label: tx(LAYERS[id].tab) }))} />
          <WorldTitle title={lines(tx(answer ? ANSWER.title : told.title))} text={tx(answer ? ANSWER.text : told.text)}>
            <Action primary icon={following ? ArrowRight : answer ? SquaresFour : Hand} onClick={() => following ? goStage(following) : answer ? enter('apart') : (drop(), setAnswer(true))}>{tx(answer ? ANSWER.next : told.next)}</Action>
            {answer && <Action icon={Eye} onClick={() => goOrgan('hand')}>{tx('拿近看手')}</Action>}
            {stage === 'organs' && <Action icon={Eye} onClick={() => goOrgan('heart')}>{tx('拿近看心脏')}</Action>}
          </WorldTitle>
          <Transport label={tx('脱到哪一层')} value={peel} max={STAGES.length - 1} step={.01} start={tx('皮肤')} end={tx('骨骼')} note={stage === 'vessels' ? tx('流动的光是示意，真的血流各处快慢不同。四肢的神经没有画。') : stage === 'muscle' && who !== 'him' ? tx('她的肌肉借自男性模型，按身形调整过，只看位置。') : undefined}
            onChange={x => { stop(); drop(); setAnswer(false); view.current.peel = x; setPeel(x); setStage(STAGES[Math.round(x)]) }} />
        </>
      )}
      {mode === 'cut' && !systems && !alone && (
        <>
          <Tabs label={tx('从哪个方向切')} value={way} onChange={goCut} tabs={WAYS.map(w => ({ id: w.id, label: tx(w.label) }))} />
          <WorldTitle title={lines(tx(way === 'y' ? level.title : SECTION[way].title))} text={tx(way === 'y' ? level.text : SECTION[way].text)} />
          <Transport label={tx('刀走到哪里')} value={cut} start={tx(way === 'y' ? '头顶' : way === 'z' ? '前面' : '左边')} end={tx(way === 'y' ? '脚底' : way === 'z' ? '后背' : '右边')} playing={busy} playLabel={tx(busy ? '停下' : '从头切到尾')} note={tx('淡黄色是脂肪和没有画出来的组织。这是模型的切面，不是真人的断层照片。')}
            onPlay={() => { if (busy) return stop(); const from = cut > .97 ? 0 : cut; run('cut', from, 1, (1 - from) * 26) }} onChange={x => { stop(); if (chosen) drop(); view.current.cut = x; setCut(x) }} />
        </>
      )}
      {mode === 'apart' && !systems && (
        <>
          <WorldTitle title={lines(tx(explode > .7 ? '两千多件，全摊开了' : '拆开身体'))} text={tx(lit ? '亮着的都是手和脚的骨头，一共 106 块。' : explode > .7 ? '从大到小排好。拖动可以挪，放大可以细看，点一件就知道它是谁。' : '先按系统散开，再一件件摆平。')}>
            <Action primary={!lit} icon={Hand} onClick={() => { drop(); setLit(x => !x) }}>{tx(lit ? '熄灭' : '找出手和脚的骨头')}</Action>
          </WorldTitle>
          <Transport label={tx('拆开多少')} value={explode} start={tx('合上')} end={tx('摊平')} playing={busy} playLabel={tx(explode > .5 ? '合上' : '摊平')} onPlay={() => { if (busy) return stop(); run('explode', explode, explode > .5 ? 0 : 1, 5) }} onChange={x => { stop(); view.current.explode = x; setExplode(x) }} />
        </>
      )}
      {mode === 'close' && !systems && !alone && (
        <>
          <div ref={shelf} className="wk-tabs wk-glass ha-shelf" role="group" aria-label={tx('挑一个器官')} data-experience-overlay="true">
            {ORGANS.map(id => <button key={id} type="button" aria-pressed={id === organ} onClick={() => goOrgan(id)}><img src={assetUrl(`${FOLDER}/thumbs/${id}.webp`)} alt="" width={34} height={34} loading="lazy" /><span>{tx(ORGAN[id].name)}</span></button>)}
          </div>
          <WorldTitle title={lines(tx(chapter.title))} text={<>{tx(chapter.text)}<small className="ha-credit">{tx(CREDIT[chapter.source])}</small></>}>
            <Action primary icon={ArrowRight} onClick={() => beside(1)}>{tx('下一个')}</Action>
            <Action icon={ArrowLeft} onClick={() => beside(-1)}>{tx('上一个')}</Action>
            {chapter.clear && organ !== 'eye' && <Action icon={Eye} onClick={() => setClear(x => !x)}>{tx(clear ? '恢复外壳' : '看透外壳')}</Action>}
          </WorldTitle>
          {chapter.cut && <Transport label={tx('剖开多少')} value={open} start={tx('完整')} end={tx('剖开')} playing={busy} playLabel={tx(open > .5 ? '合上' : '剖开')} onPlay={() => { if (busy) return stop(); run('open', open, open > .5 ? 0 : 1, 2.4) }} onChange={x => { stop(); if (chosen) drop(); view.current.open = x; setOpen(x) }} note={chapter.life ? tx(chapter.life === 'heart' ? '心跳是示意，只画了收缩和放松。' : '呼吸是示意，幅度放大了。') : undefined} />}
        </>
      )}
      {systems && !panel && <WorldTitle title={tx('自己选着看')} text={tx('再点右下角的滑杆，可以换几个系统。')}><Action primary icon={ArrowCounterClockwise} onClick={home}>{tx('回到完整的身体')}</Action></WorldTitle>}
      {chosen && first && system && (
        <Card kicker={tx(SYSTEM_LABELS[system])} title={nameOf(chosen)} onClose={drop} closeLabel={tx('关闭')}>
          <p>{tx(noteFor(chosen.name) ?? SYSTEM_NOTES[system])}</p>
          {main.map(({ k, p }) => <p key={k} className="ha-fact">{tx(originText(k, p))}</p>)}
          {two && main.length === 1 && isBody(main[0].k) && <p className="ha-fact">{tx(main[0].k === 'her' ? '他的模型里没有单独的这一件。' : '她的模型里没有单独的这一件。')}</p>}
          <p className="ha-fact">{listed.length > 1 && <>{countOf(listed.length)} · </>}{tx('图集编号')} {chosen.id.slice(0, 40)}</p>
          {!chosen.part && <div className="wk-actions"><Action icon={alone ? PersonSimple : Target} onClick={() => setAlone(x => !x)}>{tx(alone ? '放回身体里' : '单独看')}</Action></div>}
          {listed.length > 1 && <ul className="ha-list">{listed.slice(0, 40).map(i => { const p = atlasOf(main[0].k)!.pieces[i]; return <li key={i}><button type="button" onClick={() => pick(main[0].k, i)}>{nameOf(p)}</button></li> })}</ul>}
        </Card>
      )}
      {panel && (
        <section className="ha-panel wk-glass" data-experience-overlay="true" aria-label={tx(panel === 'find' ? '查找结构' : panel === 'systems' ? '解剖系统' : '来源')}>
          <header><h3>{tx(panel === 'find' ? '查找结构' : panel === 'systems' ? '系统' : '这些模型从哪里来')}</h3><button type="button" className="wk-round" aria-label={tx('关闭')} onClick={() => setPanel(null)}><X aria-hidden="true" /></button></header>
          {panel === 'find' && <>
            <input autoFocus value={query} onChange={e => setQuery(e.target.value)} placeholder={tx('心脏、股骨、子宫…')} aria-label={tx('搜索已命名的解剖结构')} />
            <ul className="ha-list">{results.length ? results.map(c => <li key={c.id + c.name}><button type="button" onClick={() => choose(c)}><span>{nameOf(c)}</span><small>{c.her.length && c.him.length ? '' : tx(c.her.length ? '仅女性' : '仅男性')}</small></button></li>) : <li>{tx(concepts.length ? '没有匹配的结构。' : '名单正在载入。')}</li>}</ul>
          </>}
          {panel === 'systems' && systems && <>
            <div className="ha-quick"><button type="button" onClick={() => { drop(); setSystems(everything ? [] : SYSTEMS.map(s => s.id)) }}>{tx(everything ? '全部隐藏' : '全部')}</button><button type="button" onClick={() => { drop(); setSystems(['skeletal']) }}>{tx('骨骼')}</button><button type="button" onClick={() => { drop(); setSystems(['cardiac', 'respiratory', 'digestive', 'urinary', 'endocrine', 'reproductive']) }}>{tx('器官')}</button></div>
            <ul className="ha-list">{SYSTEMS.map(s => <li key={s.id}><label><input type="checkbox" checked={systems.includes(s.id)} onChange={() => toggle(s.id)} /><i style={{ background: BASE[s.id] }} /><span>{tx(SYSTEM_LABELS[s.id])}</span><small>{counts[s.id] ?? 0}</small></label></li>)}</ul>
          </>}
          {panel === 'sources' && <SourceList audit={audit} onAudit={() => { setAudit(x => !x); if (mode === 'close') setMode('whole') }} counts={origins} bodies={both.length ? both : shown} />}
        </section>
      )}
      {!loaded && !failed && <p className="ha-status" role="status" data-experience-overlay="true">{tx(mode === 'close' ? '正在拿过来' : '正在准备人体')}</p>}
      {failed && <div className="ha-status" role="alert" data-experience-overlay="true"><p>{tx('人体模型没有载入成功。')}</p><Action primary onClick={fetchAll}>{tx('再试一次')}</Action></div>}
      {loaded && fine < 1 && <i className="ha-fine" style={{ transform: `scaleX(${fine})` }} aria-hidden="true" />}
      <div className="ha-side" data-experience-overlay="true">
        {(mode !== 'close' || alone) && <div className="ha-who wk-glass" role="group" aria-label={tx('看谁')}>{SEXES.filter(s => mode !== 'apart' || s !== 'both').map(s => <button key={s} type="button" aria-pressed={standing.length === 2 ? s === 'both' : s === standing[0]} onClick={() => setWho(s)}>{tx(s === 'both' ? '一起看' : s === 'her' ? '女' : '男')}</button>)}</div>}
        {skinSeen && !alone && mode !== 'close' && <button type="button" className="wk-round wk-glass" aria-pressed={!dressed} title={tx(dressed ? '脱掉衣服' : '穿上衣服')} aria-label={tx(dressed ? '脱掉衣服' : '穿上衣服')} onClick={() => setDressed(x => !x)}><TShirt aria-hidden="true" /></button>}
      </div>
      <ModeBar label={tx('选择看法')} value={mode} onChange={enter} modes={[{ id: 'whole', label: tx('整个人'), icon: PersonSimple }, { id: 'layers', label: tx('一层层'), icon: Stack }, { id: 'cut', label: tx('切开看'), icon: Knife }, { id: 'apart', label: tx('全拆开'), icon: SquaresFour }, { id: 'close', label: tx('拿近看'), icon: Eye }]} />
      {mode === 'whole' && !tidy && !systems && <Hint>{tx('拖动旋转 · 点一件看名字')}</Hint>}
      <Tools>
        <Tool icon={BookOpen} label={tx('来源')} pressed={panel === 'sources'} onClick={() => setPanel(p => p === 'sources' ? null : 'sources')} />
        <Tool icon={TagIcon} label={tx(named ? '收起名字' : '显示名字')} pressed={named} onClick={() => setNamed(x => !x)} />
        <Tool icon={MagnifyingGlass} label={tx('查找')} pressed={panel === 'find'} onClick={() => setPanel(p => p === 'find' ? null : 'find')} />
        <Tool icon={SlidersHorizontal} label={tx('系统')} pressed={panel === 'systems'} onClick={openSystems} />
        <Tool icon={ArrowCounterClockwise} label={tx('复位')} onClick={home} />
      </Tools>
    </WorldStage>
  )
}
