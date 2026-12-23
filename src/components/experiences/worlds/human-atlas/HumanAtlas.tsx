import { ArrowCounterClockwise, ArrowLeft, ArrowRight, Eye, Hand, MagnifyingGlass, PersonSimple, SlidersHorizontal, SquaresFour, Stack, Target, X } from '@phosphor-icons/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { FEATURED_CONCEPT_NAMES, STRUCTURE_NOTES, SYSTEM_LABELS, SYSTEM_NOTES, SYSTEMS, type SystemId } from './anatomy'
import { loadConcepts, loadFirst, type Atlas, type Concept } from './atlas-file'
import { anatomySearchHaystack, translateAnatomyName } from './anatomy-names'
import type { Live, Mode, View } from './Body'
import { ANSWER, handsAndFeet, LAYERS, ORGAN, organPieces, ORGANS, type OrganId } from './content'
import { Scene, type Shot } from './Stage'
import { BASE, STAGES, type StageId } from './shapes'
import './styles/HumanAtlas.css'

const modes = ['whole', 'layers', 'apart', 'close'] as const satisfies readonly Mode[]
const NONE: readonly number[] = [], SOLID = SYSTEMS.map(s => s.id).filter(s => s !== 'integumentary')
const WHOLE: Shot = { at: [0, .87, 0], from: [.1, .05, 1], radius: .98, wide: .44 }
const STAGE_SHOT: Record<StageId, Shot> = {
  skin: { at: [0, .87, 0], from: [.34, .07, 1], radius: .96, wide: .42 }, muscle: { at: [0, .87, 0], from: [.34, .07, 1], radius: .96, wide: .42 },
  vessels: { at: [0, .87, 0], from: [.12, .05, 1], radius: .96, wide: .42 }, organs: { at: [0, 1.24, 0], from: [.2, .06, 1], radius: .55, wide: .3 }, bones: { at: [0, .87, 0], from: [.3, .06, 1], radius: .96, wide: .42 },
}
const ease = (t: number) => t * t * (3 - 2 * t)

export function HumanAtlas({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), { locale } = useI18n(), incoming = useIncomingShareState(), chinese = locale !== 'en'
  const [mode, setMode] = useState<Mode>(() => readOption(incoming, 'mode', modes, 'whole')), [stage, setStage] = useState<StageId>(() => readOption(incoming, 'layer', STAGES, 'skin')), [organ, setOrgan] = useState<OrganId>(() => readOption(incoming, 'organ', ORGANS, 'heart'))
  const [peel, setPeel] = useState(() => STAGES.indexOf(stage)), [explode, setExplode] = useState(() => readNumber(incoming, 'open', 1, { min: 0, max: 1 }))
  const [atlas, setAtlas] = useState<Atlas | null>(null), [concepts, setConcepts] = useState<Concept[]>([]), [failed, setFailed] = useState(false), [ready, setReady] = useState(false), [fine, setFine] = useState(0)
  const [chosen, setChosen] = useState<Concept | null>(null), [alone, setAlone] = useState(false), [systems, setSystems] = useState<SystemId[] | null>(null), [panel, setPanel] = useState<'find' | 'systems' | null>(null), [query, setQuery] = useState('')
  const [answer, setAnswer] = useState(false), [lit, setLit] = useState(false), [reset, setReset] = useState(0), [busy, setBusy] = useState(false)
  const still = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const view = useRef<View>({ mode, peel, explode: 0, systems: null, picked: NONE, only: null, still }), live = useRef<Live | null>(null), spin = useRef(true), act = useRef<{ what: 'peel' | 'open'; from: number; to: number; t: number; seconds: number } | null>(null)
  useShareableState({ state: { mode, ...(mode === 'layers' ? { layer: stage } : mode === 'apart' ? { open: Math.round(explode * 100) / 100 } : mode === 'close' ? { organ } : {}), ...(chosen ? { part: Number(chosen.id.replace('FMA', '')) } : {}) } })

  const start = useCallback(() => { const abort = new AbortController(); setFailed(false); loadFirst(abort.signal).then(a => { setAtlas(a); loadConcepts(abort.signal).then(setConcepts).catch(() => undefined) }).catch(e => { if (!abort.signal.aborted) { console.error(e); setFailed(true) } }); return () => abort.abort() }, [])
  useEffect(start, [start])
  const shared = useRef(readNumber(incoming, 'part', 0, { min: 0, max: 9_999_999 }))
  useEffect(() => { if (!shared.current || !concepts.length) return; const c = concepts.find(x => x.id === `FMA${shared.current}`); shared.current = 0; if (c) setChosen(c) }, [concepts])

  const organSet = useMemo(() => atlas && concepts.length ? organPieces(organ, atlas, concepts) : NONE, [atlas, concepts, organ]), limbs = useMemo(() => atlas ? handsAndFeet(atlas) : NONE, [atlas])
  const picked = chosen?.pieces ?? (answer && mode === 'layers' && stage === 'bones' || lit && mode === 'apart' ? limbs : NONE)
  const v = view.current; v.mode = mode; v.systems = systems; v.picked = picked; v.only = alone && chosen ? chosen.pieces : mode === 'close' && organSet.length ? organSet : null; v.still = still
  if (!act.current) { v.peel = peel; v.explode = mode === 'apart' ? explode : 0 }

  const tick = useCallback((dt: number) => {
    const a = act.current; if (!a) return
    a.t = still ? 1 : Math.min(1, a.t + dt / a.seconds); const at = a.from + (a.to - a.from) * ease(a.t)
    if (a.what === 'peel') { view.current.peel = at; setPeel(at) } else { view.current.explode = at; setExplode(at) }
    if (a.t === 1) { act.current = null; setBusy(false) }
  }, [still])
  const run = (what: 'peel' | 'open', from: number, to: number, seconds: number) => { act.current = { what, from, to, t: 0, seconds }; setBusy(true) }
  const stop = () => { act.current = null; setBusy(false) }
  const clear = () => { setChosen(null); setAlone(false) }
  const goStage = (next: StageId) => { const from = mode === 'layers' ? peel : 0, to = STAGES.indexOf(next); setMode('layers'); setStage(next); setSystems(null); setAnswer(false); clear(); if (from === to) { stop(); setPeel(to) } else run('peel', from, to, 1.5 + Math.abs(to - from) * .6) }
  const goOrgan = (next: OrganId) => { stop(); setMode('close'); setOrgan(next); setSystems(null); clear(); spin.current = true }
  const enter = (next: Mode) => {
    setPanel(null); clear(); setLit(false); setAnswer(false); spin.current = true
    if (next === 'layers') return goStage('skin')
    if (next === 'close') return goOrgan(organ)
    stop(); setMode(next); setSystems(null)
    if (next === 'apart') { view.current.explode = 0; setExplode(0); run('open', 0, 1, 6) }
  }
  const pick = useCallback((i: number) => { controls.registerInteraction(); const p = atlas?.pieces[i]; if (!p) return; spin.current = false; setPanel(null); setAlone(false); setChosen({ id: p.conceptId, name: p.name, pieces: [i] }) }, [atlas, controls])
  const choose = (c: Concept) => { setPanel(null); setChosen(c); setAlone(true); setSystems(null) }
  const toggle = (id: SystemId) => { clear(); const now = systems ?? SOLID; setSystems(now.includes(id) ? now.filter(x => x !== id) : [...now, id]) }
  const openSystems = () => { setPanel(p => p === 'systems' ? null : 'systems'); if (mode === 'close') { setMode('whole'); clear() } if (!systems) setSystems([...SOLID]) }
  const home = () => { setReset(n => n + 1); setSystems(null); clear(); setPanel(null); spin.current = true }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest?.('input,textarea')
      if (e.key === '/' && !typing) { e.preventDefault(); setPanel('find') }
      if (e.key === 'Escape') { setPanel(null); setChosen(null); setAlone(false) }
    }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key)
  }, [])

  const nameOf = useCallback((english: string) => chinese ? translateAnatomyName(english) : english.charAt(0).toUpperCase() + english.slice(1), [chinese])
  const countOf = (n: number) => `${n} ${chinese ? tx('件') : n === 1 ? 'piece' : 'pieces'}`
  const results = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return FEATURED_CONCEPT_NAMES.map(n => concepts.find(c => c.name.toLowerCase() === n)).filter((c): c is Concept => !!c)
    return concepts.filter(c => anatomySearchHaystack(c.name).includes(term) || c.id.toLowerCase().includes(term)).sort((a, b) => a.name.length - b.name.length).slice(0, 80)
  }, [concepts, query])
  const counts = useMemo(() => { const n = {} as Record<SystemId, number>; atlas?.pieces.forEach(p => { n[p.system] = (n[p.system] ?? 0) + 1 }); return n }, [atlas])

  const boxOf = (set: readonly number[]): { at: [number, number, number]; size: [number, number, number] } | null => {
    if (!atlas || !set.length) return null
    const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const i of set) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], atlas.pieces[i].low[k]); hi[k] = Math.max(hi[k], atlas.pieces[i].high[k]) }
    return { at: [0, 1, 2].map(k => (lo[k] + hi[k]) / 2) as [number, number, number], size: [0, 1, 2].map(k => hi[k] - lo[k]) as [number, number, number] }
  }
  const around = (set: readonly number[], from: Shot['from']): Shot | null => { const b = boxOf(set); if (!b) return null; const [x, y, z] = b.size, w = Math.hypot(x * Math.abs(from[2]), z * Math.abs(from[0])) / Math.hypot(from[0], from[2]); return { at: b.at, from, radius: Math.max(.012, y / 2 * 1.12, Math.max(x, z) * .32), wide: Math.max(.012, w / 2 * 1.12) } }
  const lone = alone && chosen ? around(chosen.pieces, [.4, .12, 1]) : null, near = mode === 'close' ? around(organSet, ORGAN[organ].from) : null
  const shot = lone ?? near ?? (mode === 'layers' ? STAGE_SHOT[stage] : WHOLE), shotKey = lone ? `lone-${chosen!.id}-${chosen!.pieces.length}` : near ? `organ-${organ}` : `${mode}-${mode === 'layers' ? stage : ''}`
  const system = chosen && atlas ? atlas.pieces[chosen.pieces[0]].system : null, note = chosen && system ? STRUCTURE_NOTES[chosen.name.toLowerCase()] : undefined
  const told = LAYERS[stage], following = STAGES[STAGES.indexOf(stage) + 1], beside = (by: number) => goOrgan(ORGANS[(ORGANS.indexOf(organ) + by + ORGANS.length) % ORGANS.length])
  const everything = SYSTEMS.every(s => systems?.includes(s.id)), tidy = !!chosen || !!panel

  return (
    <WorldStage id="human-atlas" label={tx('人体可以一件一件拆开')} controls={controls} shade="side">
      <Scene atlas={atlas} view={view} live={live} mode={mode} shot={shot} shotKey={shotKey} reset={reset} spin={spin} card={tidy} label={tx('可以转动的人体模型。拖动旋转，点一件看名字。')} onPick={pick} onReady={useCallback(() => setReady(true), [])} onFine={setFine} onTick={tick} />
      {mode === 'whole' && !systems && !chosen && !panel && (
        <WorldTitle opening kicker={tx('2,234 件，每一件都能点')} title={tx('人体可以一件一件拆开').replace('人体可以', '人体可以\n')} text={tx('皮肤、肌肉、骨骼，一层套着一层。脱开看看，再把它们全部摊在桌上。')}>
          <Action primary icon={Stack} onClick={() => goStage('muscle')}>{tx('一层层脱开')}</Action>
        </WorldTitle>
      )}
      {mode === 'layers' && !systems && (
        <>
          <Tabs label={tx('五层')} value={stage} onChange={goStage} tabs={STAGES.map(id => ({ id, label: tx(LAYERS[id].tab) }))} />
          <WorldTitle title={tx(answer ? ANSWER.title : told.title)} text={tx(answer ? ANSWER.text : told.text)}>
            <Action primary icon={following ? ArrowRight : answer ? SquaresFour : Hand} onClick={() => following ? goStage(following) : answer ? enter('apart') : (clear(), setAnswer(true))}>{tx(answer ? ANSWER.next : told.next)}</Action>
            {answer && <Action icon={Eye} onClick={() => goOrgan('hand')}>{tx('拿近看手')}</Action>}
          </WorldTitle>
          <Transport label={tx('脱到哪一层')} value={peel} max={STAGES.length - 1} step={.01} start={tx('皮肤')} end={tx('骨骼')} note={stage === 'vessels' ? tx('四肢的神经没有画。透明的轮廓是皮肤。') : stage === 'organs' ? tx('肺只画了气管，海绵状的部分没有画。') : undefined}
            onChange={x => { stop(); clear(); setAnswer(false); view.current.peel = x; setPeel(x); setStage(STAGES[Math.round(x)]) }} />
        </>
      )}
      {mode === 'apart' && !systems && (
        <>
          <WorldTitle title={tx(explode > .7 ? '两千多件，全摊开了' : '拆开身体')} text={tx(lit ? '亮着的都是手和脚的骨头，一共 106 块。' : explode > .7 ? '从大到小排好。拖动可以挪，放大可以细看，点一件就知道它是谁。' : '先按系统散开，再一件件摆平。')}>
            <Action primary={!lit} icon={Hand} onClick={() => { clear(); setLit(x => !x) }}>{tx(lit ? '熄灭' : '找出手和脚的骨头')}</Action>
          </WorldTitle>
          <Transport label={tx('拆开多少')} value={explode} start={tx('合上')} end={tx('摊平')} playing={busy} playLabel={tx(explode > .5 ? '合上' : '摊平')} onPlay={() => { if (busy) return stop(); run('open', explode, explode > .5 ? 0 : 1, 5) }} onChange={x => { stop(); view.current.explode = x; setExplode(x) }} />
        </>
      )}
      {mode === 'close' && !systems && (
        <WorldTitle kicker={`${tx('拿近看')} ${ORGANS.indexOf(organ) + 1} / ${ORGANS.length}`} title={tx(ORGAN[organ].title)} text={tx(ORGAN[organ].text)}>
          <Action primary icon={ArrowRight} onClick={() => beside(1)}>{tx('下一个')}</Action>
          <Action icon={ArrowLeft} onClick={() => beside(-1)}>{tx('上一个')}</Action>
        </WorldTitle>
      )}
      {systems && !panel && <WorldTitle title={tx('自己选着看')} text={tx('再点右下角的滑杆，可以换几个系统。')}><Action primary icon={ArrowCounterClockwise} onClick={home}>{tx('回到完整的身体')}</Action></WorldTitle>}
      {chosen && system && (
        <Card kicker={tx(SYSTEM_LABELS[system])} title={nameOf(chosen.name)} onClose={clear} closeLabel={tx('关闭')}>
          <p>{tx(note ?? SYSTEM_NOTES[system])}</p>
          <p className="ha-fact">{chosen.pieces.length > 1 && <>{countOf(chosen.pieces.length)} · </>}{tx('图集编号')} {chosen.id}</p>
          <div className="wk-actions"><Action icon={alone ? PersonSimple : Target} onClick={() => setAlone(x => !x)}>{tx(alone ? '放回身体里' : '单独看')}</Action></div>
          {chosen.pieces.length > 1 && atlas && <ul className="ha-list">{chosen.pieces.slice(0, 40).map(i => <li key={i}><button type="button" onClick={() => pick(i)}>{nameOf(atlas.pieces[i].name)}</button></li>)}</ul>}
        </Card>
      )}
      {panel === 'find' && (
        <section className="ha-panel wk-glass" data-experience-overlay="true" aria-label={tx('查找结构')}>
          <header><h3>{tx('查找结构')}</h3><button type="button" className="wk-round" aria-label={tx('关闭')} onClick={() => setPanel(null)}><X aria-hidden="true" /></button></header>
          <input autoFocus value={query} onChange={e => setQuery(e.target.value)} placeholder={tx('心脏、股骨、颅神经…')} aria-label={tx('搜索已命名的解剖结构')} />
          <ul className="ha-list">{results.length ? results.map(c => <li key={c.id}><button type="button" onClick={() => choose(c)}><span>{nameOf(c.name)}</span><small>{countOf(c.pieces.length)}</small></button></li>) : <li>{tx(concepts.length ? '没有匹配的结构。' : '名单正在载入。')}</li>}</ul>
        </section>
      )}
      {panel === 'systems' && systems && (
        <section className="ha-panel wk-glass" data-experience-overlay="true" aria-label={tx('解剖系统')}>
          <header><h3>{tx('系统')}</h3><button type="button" className="wk-round" aria-label={tx('关闭')} onClick={() => setPanel(null)}><X aria-hidden="true" /></button></header>
          <div className="ha-quick"><button type="button" onClick={() => { clear(); setSystems(everything ? [] : SYSTEMS.map(s => s.id)) }}>{tx(everything ? '全部隐藏' : '全部')}</button><button type="button" onClick={() => { clear(); setSystems(['skeletal']) }}>{tx('骨骼')}</button><button type="button" onClick={() => { clear(); setSystems(['cardiac', 'respiratory', 'digestive', 'urinary', 'endocrine', 'reproductive']) }}>{tx('器官')}</button></div>
          <ul className="ha-list">{SYSTEMS.map(s => <li key={s.id}><label><input type="checkbox" checked={systems.includes(s.id)} onChange={() => toggle(s.id)} /><i style={{ background: BASE[s.id] }} /><span>{tx(SYSTEM_LABELS[s.id])}</span><small>{counts[s.id] ?? 0}</small></label></li>)}</ul>
        </section>
      )}
      {!ready && !failed && <p className="ha-status" role="status" data-experience-overlay="true">{tx('正在准备人体')}</p>}
      {failed && <div className="ha-status" role="alert" data-experience-overlay="true"><p>{tx('人体模型没有载入成功。')}</p><Action primary onClick={start}>{tx('再试一次')}</Action></div>}
      {ready && fine < 1 && <i className="ha-fine" style={{ transform: `scaleX(${fine})` }} aria-hidden="true" />}
      <ModeBar label={tx('选择看法')} value={mode} onChange={enter} modes={[{ id: 'whole', label: tx('整个人'), icon: PersonSimple }, { id: 'layers', label: tx('一层层'), icon: Stack }, { id: 'apart', label: tx('全拆开'), icon: SquaresFour }, { id: 'close', label: tx('拿近看'), icon: Eye }]} />
      {(mode === 'whole' || mode === 'close') && !tidy && <Hint>{tx('拖动旋转 · 点一件看名字')}</Hint>}
      <Tools>
        <Tool icon={MagnifyingGlass} label={tx('查找')} pressed={panel === 'find'} onClick={() => setPanel(p => p === 'find' ? null : 'find')} />
        <Tool icon={SlidersHorizontal} label={tx('系统')} pressed={panel === 'systems'} onClick={openSystems} />
        <Tool icon={ArrowCounterClockwise} label={tx('复位')} onClick={home} />
      </Tools>
    </WorldStage>
  )
}
