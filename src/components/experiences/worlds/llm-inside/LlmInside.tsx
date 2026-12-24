import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowArcLeft, ArrowClockwise, Boat, GitFork, Ghost, Island, Eye, TreeStructure } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import { closed, joined, unfold, type Packed, type Tale } from './model'
import type { Atlas } from './isles'
import type { Gaze } from './lookback'
import { atlasFiles, gazeFiles, GAZES, MYTHS, openAtlas, reedWords, tales as shelf, TALES, type GazeId, type PackedAtlas, type TaleId } from './tales'
import { SEA } from './isles'
import { Theatre, type Live, type ModeId } from './theatre'
import type { Branch } from './delta'
import type { Phase } from './voyage'
import './styles/LlmInside.css'

const MODES = ['drift', 'back', 'map', 'myth'] as const
/** Numbers in the model, and years of 365.25 days if someone did one sum a second. */
const NUMBERS = 1_720_574_976, YEARS = NUMBERS / 31_557_600
type Fork = { step: number; phase: Phase; given: string[]; words: string[]; ways: { branch: Branch; word: string; share: number }[]; rest: number }
const nothing: Fork = { step: 0, phase: 'read', given: [], words: [], ways: [], rest: 0 }

export function LlmInside({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), lang = useI18n().locale === 'en' ? 'en' : 'zh', incoming = useIncomingShareState(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live), tales = useRef<{ drift: TaleId; myth: TaleId }>(null as unknown as { drift: TaleId; myth: TaleId })
  if (!live.current) {
    const mode = readOption(incoming, 'mode', MODES, 'drift'), tale = readOption<TaleId | ''>(incoming, 'tale', [...TALES, ...MYTHS], '')
    live.current = { mode, started: mode !== 'drift' || tale !== '', bold: readNumber(incoming, 'bold', 1, { min: 0, max: 2 }), auto: mode === 'drift' && tale === '', high: false, gaze: Math.round(readNumber(incoming, 'word', -1, { min: -1, max: 40 })), pick: Math.round(readNumber(incoming, 'pick', -1, { min: -1, max: 4000 })), still: worldPrefersReducedMotion() }
    tales.current = { drift: TALES.find(t => t === tale) ?? TALES[0], myth: MYTHS.find(t => t === tale) ?? MYTHS[0] }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [tale, setTale] = useState(() => ({ ...tales.current })), [fork, setFork] = useState<Fork>(nothing), [broken, setBroken] = useState(false)
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm }, [calm])
  const [gazeId, setGazeId] = useState<GazeId>(() => readOption(incoming, 'look', GAZES, GAZES[0])), [gazes, setGazes] = useState<Record<GazeId, Gaze & { ask: number }> | null>(null), [atlas, setAtlas] = useState<Atlas | null>(null)
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), marks = useRef(new Map<number, HTMLElement>()), steps = useRef(0), told = useRef(0), kept = useRef(new Map<string, Tale>())
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))
  const river = ui.mode === 'drift' || ui.mode === 'myth', id = ui.mode === 'myth' ? tale.myth : tale.drift
  useShareableState({ state: { ...(ui.mode !== 'drift' ? { mode: ui.mode } : {}), ...(river && ui.started ? { tale: id } : {}), ...(ui.mode === 'back' ? { look: gazeId, word: ui.gaze } : {}), ...(ui.mode === 'map' && ui.pick >= 0 ? { pick: ui.pick } : {}), ...(ui.mode === 'drift' && Math.abs(ui.bold - 1) > .01 ? { bold: Math.round(ui.bold * 20) / 20 } : {}) } })

  const read = useCallback(() => {
    const v = theatre.current?.voyage; if (!v) return; const f = v.fork
    setFork({ step: steps.current, phase: v.phase, given: v.tale.given, words: v.words, ways: v.phase === 'choose' || v.phase === 'read' ? f.kids.map(b => ({ branch: b, word: b.node.word, share: b.share })) : [], rest: Math.max(0, 1 - f.kids.reduce((a, c) => a + c.share, 0)) })
  }, [])
  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, live.current) } catch { setBroken(true); return }
    t.plant(reedWords[lang]); t.onTick = d => { told.current += d; if (told.current > .12 && t.voyage && t.voyage.phase !== 'sail') { told.current = 0; read() } }
    t.onPick = pick => { if (pick >= 0) goTo(pick) }; t.onName = i => { const n = t.isles?.atlas.names[i]; if (n) t.fly(n[1] * SEA, n[2] * SEA, t.narrow ? 51 : 44) }; t.onPlaced = at => { const here = t.marks; for (const [i, el] of marks.current) { const m = here[i]; if (!m) { el.style.visibility = 'hidden'; continue } const top = at(m.x, m.y, m.z), foot = at(m.x, 0, m.z); el.style.visibility = top.seen ? 'visible' : 'hidden'; el.style.transform = `translate(${top.x.toFixed(1)}px, ${top.y.toFixed(1)}px)`; el.style.setProperty('--tall', `${Math.max(30, foot.y - top.y).toFixed(0)}px`); el.style.setProperty('--real', `${(foot.y - top.y).toFixed(1)}px`) } }
    return () => { t.dispose(); theatre.current = null }
  }, [lang, read])
  useEffect(() => {
    const t = theatre.current; if (!t || !river) return; let gone = false; const { file } = shelf[lang][id]
    const go = (tale: Tale) => { if (gone || theatre.current !== t) return; const v = t.launch(tale); v.onStep = () => { steps.current++; if (v.phase === 'done') { if (live.current.auto || live.current.started) change({ high: true }) } read() }; read() }
    const had = kept.current.get(file); if (had) go(had); else void fetch(file).then(a => a.ok ? a.json() as Promise<Packed> : Promise.reject(new Error(file))).then(d => { const made = unfold(d); kept.current.set(file, made); go(made) }).catch(() => {})
    return () => { gone = true }
  }, [lang, id, river, read, change])
  useEffect(() => {
    if (ui.mode !== 'back') return; const file = gazeFiles[lang]; let gone = false
    void fetch(file).then(a => a.ok ? a.json() as Promise<Record<GazeId, Gaze & { ask: number }>> : Promise.reject(new Error(file))).then(d => { if (!gone) setGazes(d) }).catch(() => {})
    return () => { gone = true }
  }, [ui.mode, lang])
  useEffect(() => { const g = gazes?.[gazeId], t = theatre.current; if (!g || !t) return; if (live.current.gaze < 0 || live.current.gaze >= g.words.length) change({ gaze: g.ask }); t.ask(g) }, [gazes, gazeId, lang, change])
  useEffect(() => {
    if (ui.mode !== 'map') return; const file = atlasFiles[lang]; let gone = false
    void fetch(file).then(a => a.ok ? a.json() as Promise<PackedAtlas> : Promise.reject(new Error(file))).then(d => { const t = theatre.current; if (gone || !t) return; const a = openAtlas(d); t.chart(a); setAtlas(a); const p = live.current.pick; if (p >= 0 && p < a.words.length) goTo(p, a); else change({ pick: -1 }) }).catch(() => {})
    return () => { gone = true }
  }, [ui.mode, lang, change])
  const goTo = useCallback((pick: number, from?: Atlas) => { const t = theatre.current, a = from ?? t?.isles?.atlas; if (!t || !a) return; change({ pick }); t.isles?.light(pick, pick >= 0 ? a.near[pick] : []); if (pick >= 0) t.fly(a.x[pick] * SEA, a.z[pick] * SEA, Math.min(t.over.far, 46)) }, [change])
  // The show starts over by itself for as long as nobody has taken the helm.
  useEffect(() => { if (fork.phase !== 'done' || ui.started) return; const wait = setTimeout(() => { change({ high: false }); theatre.current?.voyage?.restart() }, 7000); return () => clearTimeout(wait) }, [fork.phase, ui.started, change])

  const enter = (mode: ModeId) => { if (mode === live.current.mode && live.current.started) return; theatre.current?.recentre(); change({ mode, started: true, high: false, auto: false, bold: mode === 'myth' ? 1 : live.current.bold }) }
  const again = (auto = live.current.auto) => { change({ high: false, auto }); theatre.current?.voyage?.restart() }
  const take = (b: Branch) => { if (!live.current.started) change({ started: true }); change({ auto: false }); theatre.current?.voyage?.take(b) }
  const percent = (s: number) => s >= .995 ? '99%+' : s >= .01 ? `${Math.round(s * 100)}%` : '<1%'
  const fill = (text: string, values: Record<string, string | number>) => Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), tx(text))
  const line = useMemo(() => <Line fork={fork} lang={lang} />, [fork, lang])

  return (
    <WorldStage id="llm-inside" label={tx('大模型是怎么接话的')} controls={controls} shade="side">
      <div ref={host} className="li-stage" data-mode={ui.mode}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="li-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {river && !ui.high && <div className="li-marks" role="group" aria-label={tx('下一个词')} data-experience-overlay="true">{fork.ways.map((w, i) => <button key={`${fork.words.length} ${i}`} type="button" className="li-mark" style={{ '--n': [...w.word].length } as CSSProperties} aria-label={`${w.word} ${percent(w.share)}`} ref={el => { if (el) marks.current.set(i, el); else marks.current.delete(i) }} onClick={() => take(w.branch)}><span>{percent(w.share)}</span></button>)}</div>}
      {ui.mode === 'drift' && (ui.started ? driftView() : openingView())}
      {ui.mode === 'myth' && mythView()}
      {ui.mode === 'back' && backView()}
      {ui.mode === 'map' && mapView()}
      <ModeBar label={tx('选择体验')} value={ui.mode} onChange={enter} modes={[{ id: 'drift', label: tx('漂流'), icon: Boat }, { id: 'back', label: tx('回头看'), icon: Eye }, { id: 'map', label: tx('词的群岛'), icon: Island }, { id: 'myth', label: tx('没有的事'), icon: Ghost }]} />
    </WorldStage>
  )

  function openingView() {
    return (
      <WorldTitle opening title={tx('大模型是怎么\u200b接话的？')} text={tx('它每次只猜下一个词。河在每个词后面分岔，水越宽，越可能。')} more={<p className="li-now">{line}</p>}>
        <Action primary icon={GitFork} onClick={() => { change({ started: true, auto: false }); if (fork.phase === 'done') again(false) }}>{tx('我来选路')}</Action>
      </WorldTitle>
    )
  }
  function ending() { const n = fork.words.length, years = Math.round(YEARS * n); return fill('没走的路还有这么多。每猜一个词，模型里的 17 亿个数全都要算一遍。一个人一秒算一个，猜一个词要 54 年，这句话要 {years} 年。', { years: years.toLocaleString('en-US') }) }
  function driftView() {
    const done = fork.phase === 'done', text = done ? ending() : tx(ui.bold <= .1 ? '胆子最小：永远走最宽的那条。来多少次，都是同一句话。' : ui.bold > 1.35 ? '胆子太大：水漫得到处都是，什么词都可能冒出来。' : id === 'poem' ? '这首它见过太多遍，河几乎不分岔。把胆子调大，看它会不会背错。' : '水越宽，越可能。点一个词，走那条岔道。')
    return (
      <>
        <Tabs label={tx('换一句开头')} value={tale.drift} onChange={(drift: TaleId) => { change({ high: false }); setTale(t => ({ ...t, drift })) }} tabs={TALES.map(t => ({ id: t, label: shelf[lang][t].name }))} />
        <WorldTitle className="li-title" title={line} text={text}>{done && <Action primary icon={ArrowClockwise} onClick={() => again()}>{tx('再漂一次')}</Action>}</WorldTitle>
        <Transport label={tx('胆子大小')} value={ui.bold} min={0} max={2} step={.05} onChange={bold => change({ bold })} playing={ui.auto} onPlay={() => { if (fork.phase === 'done') again(true); else change({ auto: !live.current.auto }) }} playLabel={tx(ui.auto ? '停下' : '让它自己漂')} start={tx('胆小')} end={tx('胆大')} readout={ui.bold.toFixed(2)} />
        {riverTools()}
      </>
    )
  }
  function mythView() {
    const done = fork.phase === 'done'
    return (
      <>
        <Tabs label={tx('换一句开头')} value={tale.myth} onChange={(myth: TaleId) => { change({ high: false }); setTale(t => ({ ...t, myth })) }} tabs={MYTHS.map(t => ({ id: t, label: shelf[lang][t].name }))} />
        <WorldTitle className="li-title" title={line} text={tx(done ? '它没有去查资料，只是一直在猜哪个词接着最顺。听着再像真的，也可能是编的。' : id === 'body' ? '鲸鱼没有第三只眼。可水总得往前流，没有一条岔道写着“没这回事”。' : '月亮上没有海水。可水总得往前流，没有一条岔道写着“没这回事”。')}>{done && <Action primary icon={ArrowClockwise} onClick={() => again()}>{tx('再漂一次')}</Action>}</WorldTitle>
        {riverTools()}
      </>
    )
  }
  function backView() {
    const g = gazes?.[gazeId], pick = Math.max(0, Math.min(ui.gaze, (g?.words.length ?? 1) - 1)), row = g?.look[pick] ?? [], best = row.slice(0, pick).reduce((b, v, i) => v > (row[b] ?? 0) ? i : b, 0), word = g?.words[pick] ?? ''
    return (
      <>
        <Tabs label={tx('换一句话')} value={gazeId} onChange={(id: GazeId) => { change({ gaze: -1 }); setGazeId(id) }} tabs={GAZES.map(id => ({ id, label: gazes ? tail(gazes[id], lang) : tx(gazeNames[id]) }))} />
        {g && <div className="li-marks is-back" role="group" aria-label={tx('点一个词，看它回头看谁')} data-experience-overlay="true">{g.words.map((w, i) => <button key={i} type="button" className="li-mark" aria-pressed={i === pick} style={{ '--n': [...w].length * (lang === 'en' ? .62 : 1) } as CSSProperties} aria-label={i < pick && row[i] >= .01 ? `${w} ${percent(row[i])}` : w} ref={el => { if (el) marks.current.set(i, el); else marks.current.delete(i) }} onClick={() => change({ gaze: i })}>{i < pick && row[i] >= .03 && <span>{percent(row[i])}</span>}</button>)}</div>}
        <WorldTitle title={g ? fill('“{word}”在回头看谁？', { word }) : tx('回头看')} text={!g ? '' : pick === 0 ? tx('第一个词前面什么都没有，没处可看。点后面的词试试。') : `${fill('它把 {share} 的注意力给了“{best}”。', { best: g.words[best], share: percent(row[best] ?? 0) })}${lang === 'en' ? ' ' : ''}${tx(gazeId !== 'one' && pick === g.ask ? '另一句只换了这一个词，它看的就不是同一个了。' : '每猜一个词，前面的词都要这样再看一遍。这样的眼睛它有 448 双，这里借的是最好懂的一双。')}`} />
        <Hint>{tx('点一个词，看它回头看谁')}</Hint>
      </>
    )
  }
  function mapView() {
    const a = atlas, pick = a && ui.pick >= 0 ? ui.pick : -1
    return (
      <>
        <WorldTitle title={tx('意思近的词，住得也近')} text={tx('在模型心里，每个词是 2,048 个数。把它们压平成一张地图，意思近的词自己聚成了岛，没人教过它怎么分。')} />
        {a && pick >= 0 && <Card kicker={tx('离它最近的词')} title={a.words[pick]} onClose={() => goTo(-1)} closeLabel={tx('关闭')}><ol className="li-near">{a.near[pick].map(i => <li key={i}><button type="button" onClick={() => goTo(i)}>{a.words[i]}</button></li>)}</ol><p>{tx('远近是用全部 2,048 个数量的。压成平的以后会走样，所以有的邻居在图上隔得远。')}</p></Card>}
        <Hint>{tx('点一座岛飞过去 · 再点一个词')}</Hint>
        <Tools><Tool icon={ArrowClockwise} label={tx('看整片海')} onClick={() => { goTo(-1); const t = theatre.current; t?.fly(0, 0, t.farthest) }} /></Tools>
      </>
    )
  }
  function riverTools() {
    return (
      <Tools>
        <Tool icon={ArrowArcLeft} label={tx('退回一个词')} onClick={() => { change({ high: false, auto: false }); theatre.current?.voyage?.undo() }} />
        <Tool icon={TreeStructure} label={tx(ui.high ? '回到船上' : '看整条河')} pressed={ui.high} onClick={() => change({ high: !live.current.high })} />
      </Tools>
    )
  }
}
const gazeNames: Record<GazeId, string> = { one: '第一句', two: '第二句', three: '第三句' }
/** The last words of a sentence, enough to tell it from the others. */
const tail = (g: Gaze, lang: 'zh' | 'en') => { const from = Math.max(0, g.words.length - (lang === 'en' ? 4 : 3)); return `…${g.words.slice(from).map((w, i, all) => joined(all, i, lang) + w).join('')}` }

/** The sentence so far. It lights up from the first word whenever the model reads it again. */
function Line({ fork, lang }: { fork: Fork; lang: 'zh' | 'en' }) {
  const all = [...fork.given, ...fork.words], n = all.length
  return <span className="li-line" data-phase={fork.phase} key={`${n} ${fork.phase === 'sail'}`}>{all.map((w, i) => <Fragment key={i}>{joined(all, i, lang)}<span data-given={i < fork.given.length || undefined} style={{ '--at': i / n } as CSSProperties}>{w}</span></Fragment>)}{fork.phase === 'done' ? closed(all) : <i aria-hidden="true" />}</span>
}
