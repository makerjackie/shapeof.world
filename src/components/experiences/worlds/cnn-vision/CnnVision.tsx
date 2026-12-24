import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowClockwise, ArrowRight, Eraser, Eye, GraduationCap, PencilSimple, Stack } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useArrivedFromShare, useIncomingShareState, useShareableState, useShareCapture } from '~/components/experiences/useShareableState'
import { Action, Card, Hint, ModeBar, Tabs, Tool, Tools, Transport, WorldStage, WorldTitle } from '~/components/experiences/world-kit'
import { useI18n } from '~/i18n'
import { useExperienceI18n } from '~/i18n/experience'
import { localizePathname } from '~/lib/locale'
import { readNumber, readOption } from '~/lib/share-state'
import { useWorldReducedMotion, worldPrefersReducedMotion } from '~/lib/world-motion'
import net from './art/net.bin?url'
import school from './art/school.bin?url'
import { favourites, ONE, reach, THREE, TWO, type Favourite } from './model'
import { STEPS } from './machine'
import { openSheet, packSheet, scribble, SIDE } from './strokes'
import { sceneSeconds, still, Theatre, type Live, type ModeId, type Preset } from './theatre'
import { edges, layerWords, lessonWords, presets } from './words'
import './styles/CnnVision.css'

const MODES = ['look', 'write', 'layers', 'learn'] as const, PRESETS = presets.map(p => p.id), LAYERS = ['1', '2', '3', '4'] as const, FULL = 2 ** 36 - 1
const cellKeys = Array.from({ length: 22 }, (_, i) => `c${i}`), mapsOn = [ONE, TWO, THREE, 0]
type Seen = { shares: number[]; looked: number; written: boolean; drawn: number; school: boolean }

export function CnnVision({ controls }: { controls: ExperienceControls }) {
  const tx = useExperienceI18n(), english = useI18n().locale === 'en', incoming = useIncomingShareState(), arrived = useArrivedFromShare(), calm = useWorldReducedMotion()
  const live = useRef<Live>(null as unknown as Live)
  if (!live.current) {
    const quiet = worldPrefersReducedMotion(), mode = readOption(incoming, 'mode', MODES, 'look'), layer = Number(readOption(incoming, 'layer', LAYERS, '1'))
    live.current = { mode, preset: null, layer, pick: Math.round(readNumber(incoming, 'pick', -1, { min: -1, max: Math.max(-1, mapsOn[layer - 1] - 1) })), lesson: readNumber(incoming, 'lesson', quiet ? 1 : 0, { min: 0, max: 1 }), playing: !quiet && !arrived, hand: still(), still: quiet }
  }
  const [ui, show] = useState<Live>(() => ({ ...live.current })), [seen, setSeen] = useState<Seen>({ shares: [], looked: 0, written: false, drawn: 0, school: false })
  const change = useCallback((patch: Partial<Live>) => { Object.assign(live.current, patch); show({ ...live.current }) }, [])
  useEffect(() => { live.current.still = calm; if (calm && live.current.playing) change({ playing: false }) }, [calm, change])

  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), theatre = useRef<Theatre | null>(null), [broken, setBroken] = useState(false)
  useShareCapture(useCallback(() => theatre.current?.snapshot() ?? null, []))
  const packed = useMemo(() => ui.mode === 'write' && !ui.preset && seen.written ? Object.fromEntries((theatre.current ? packSheet(theatre.current.ink) : []).flatMap((n, i) => n ? [[cellKeys[i], n]] : [])) : {}, [ui.mode, ui.preset, seen.written, seen.drawn])
  useShareableState({ state: { mode: ui.mode, ...(ui.mode === 'write' ? (ui.preset ? { put: ui.preset } : packed) : ui.mode === 'layers' ? { layer: String(ui.layer), ...(ui.pick >= 0 ? { pick: ui.pick } : {}) } : ui.mode === 'learn' ? { lesson: Math.round(ui.lesson * 500) / 500 } : {}) } })

  const told = useRef(0)
  const tick = useCallback((delta: number) => {
    const l = live.current, t = theatre.current; if (!t) return
    if (l.mode === 'learn' && l.playing && t.classroom) { l.lesson = Math.min(1, l.lesson + delta / sceneSeconds); if (l.lesson >= 1) l.playing = false }
    told.current += delta; if (told.current < 0.08) return; told.current = 0
    show(old => old.lesson === l.lesson && old.playing === l.playing ? old : { ...l })
    const shares = t.machine ? [...t.machine.shares].map(s => Math.round(s * 1000) / 1000) : []
    setSeen(old => old.school === !!t.classroom && old.written === t.written && old.looked === Math.round(t.looked) && old.shares.length === shares.length && old.shares.every((s, i) => s === shares[i]) ? old : { ...old, shares, looked: Math.round(t.looked), written: t.written, school: !!t.classroom })
  }, [])
  useEffect(() => {
    let t: Theatre
    try { t = theatre.current = new Theatre(canvas.current!, host.current!, { net, school }, live.current) } catch { setBroken(true); return }
    t.onTick = tick; t.onTouch = () => { if (live.current.preset) change({ preset: null }); setSeen(old => ({ ...old, written: true, drawn: old.drawn + 1 })) }; t.onPick = pick => change({ pick: pick === live.current.pick ? -1 : pick })
    if (live.current.mode === 'write') { const put = readOption<Preset | ''>(incoming, 'put', ['', ...PRESETS], ''), cells = cellKeys.map(k => Math.round(readNumber(incoming, k, 0, { min: 0, max: FULL }))); if (put) { live.current.preset = put; t.put(put); change({}) } else if (cells.some(Boolean)) t.lay(openSheet(cells)) }
    return () => { t.dispose(); theatre.current = null }
  }, [tick, change, incoming])

  const enter = (mode: ModeId) => {
    if (mode === live.current.mode) return; const t = theatre.current
    if (mode === 'write') { t?.clear(); change({ mode, preset: null, hand: still() }) }
    else change({ mode, hand: still(), ...(mode === 'layers' ? { layer: 1, pick: -1 } : mode === 'learn' ? { lesson: calm ? 1 : 0, playing: !calm } : {}) })
    if (mode === 'look' && t) { t.clear(); t.clock = 0 }
  }
  const put = (preset: Preset) => { change({ preset }); theatre.current?.put(preset) }
  const wipe = () => { theatre.current?.clear(); change({ preset: null }) }
  const best = seen.shares.length ? [...seen.shares.keys()].sort((a, b) => seen.shares[b] - seen.shares[a]) : [0, 1]
  const percent = (s: number) => s > 0.995 && s < 1 ? '99.9%' : `${Math.round(s * 100)}%`
  const fill = (text: string, values: Record<string, string | number>) => Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), tx(text))

  return (
    <WorldStage id="cnn-vision" label={tx('机器怎么认字')} controls={controls} shade="side">
      <div ref={host} className="dg-stage" data-mode={ui.mode}><canvas ref={canvas} aria-hidden="true" /></div>
      {broken && <p className="dg-broken" role="status">{tx('这台设备画不出三维画面，换一个新一点的浏览器试试。')}</p>}
      {ui.mode === 'look' && lookView()}
      {ui.mode === 'write' && writeView()}
      {ui.mode === 'layers' && layersView()}
      {ui.mode === 'learn' && learnView()}
      <ModeBar label={tx('选择体验')} value={ui.mode} onChange={enter} modes={[
        { id: 'look', label: tx('看它认'), icon: Eye }, { id: 'write', label: tx('自己写'), icon: PencilSimple }, { id: 'layers', label: tx('拆开看'), icon: Stack }, { id: 'learn', label: tx('看它学'), icon: GraduationCap },
      ]} />
      <Hint>{tx(ui.mode === 'write' ? '在板上写 · 板外拖动转视角' : ui.mode === 'layers' ? '点一块看它在找什么 · 拖动旋转' : '拖动旋转 · 滚轮或双指缩放')}</Hint>
      <Tools>
        {ui.mode === 'write' && <Tool icon={Eraser} label={tx('擦掉重写')} onClick={wipe} />}
        <Tool icon={ArrowClockwise} label={tx('视角复位')} onClick={() => change({ hand: still() })} />
      </Tools>
    </WorldStage>
  )

  function lookView() {
    return (
      <WorldTitle opening kicker={tx('一个只有 9440 个数的小网络')} title={tx('机器怎么\u200b认出这个\u00a03？')} text={tx('它不认识字。它拿一个小窗口一块一块地看，找边、找弯，最后投票。')}>
        <Action primary icon={PencilSimple} onClick={() => enter('write')}>{tx('自己写一个')}</Action>
        {seen.shares.length > 0 && seen.looked > 0 && <div className="dg-now"><span>{seen.looked >= STEPS ? tx('看完了，它说') : fill('看了 {n}%，它猜', { n: Math.round((seen.looked / STEPS) * 100) })}</span><b>{best[0]}</b></div>}
      </WorldTitle>
    )
  }

  function writeView() {
    const p = seen.shares[best[0]] ?? 0, preset = presets.find(x => x.id === ui.preset), empty = !seen.written
    const title = empty ? tx('写一个数字') : p >= 0.95 ? fill('是 {a}，它很有把握', { a: best[0] }) : p >= 0.7 ? fill('多半是 {a}', { a: best[0] }) : fill('{a} 还是 {b}？它拿不准', { a: best[0], b: best[1] })
    return (
      <>
        <Tabs label={tx('放一张上去')} value={(ui.preset ?? '') as Preset} onChange={put} tabs={presets.map(x => ({ id: x.id, label: tx(x.tab) }))} />
        <WorldTitle title={title} text={tx(empty ? '在板上写，0 到 9 随便哪个。写大一点，边写边看它怎么猜。' : preset ? preset.text : '它只有十个答案，没有「不认识」这一项。写个字母、画只猫试试。')}>
          {/* An empty sheet keeps the place of the votes free, so the board stays put after the first stroke. */}
          <div className={empty ? 'dg-later' : undefined}><Votes shares={empty ? Array(10).fill(0) : seen.shares} best={best[0]} label={tx('十个数字各得了多少票')} percent={percent} /></div>
        </WorldTitle>
      </>
    )
  }

  function layersView() {
    const words = layerWords[ui.layer - 1], machine = theatre.current?.machine, go = (by: number) => { const n = mapsOn[ui.layer - 1]; change({ pick: (ui.pick + by + n) % n }) }
    return (
      <>
        <Tabs label={tx('看哪一遍')} value={LAYERS[ui.layer - 1]} onChange={id => change({ layer: Number(id), pick: -1, hand: still() })} tabs={LAYERS.map((id, i) => ({ id, label: tx(layerWords[i].tab) }))} />
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          {ui.layer < 4 ? <Facts items={[[tx('一眼看到'), `${reach[ui.layer - 1]} × ${reach[ui.layer - 1]}`, tx('格')], [tx('同时找'), mapsOn[ui.layer - 1], tx('种花纹')]]} /> : <Votes shares={seen.shares} best={best[0]} label={tx('十个数字各得了多少票')} percent={percent} />}
        </WorldTitle>
        {ui.pick >= 0 && ui.layer < 4 && machine && <MapCard machine={machine} layer={ui.layer} pick={ui.pick} tx={tx} fill={fill} close={() => change({ pick: -1 })} go={go} />}
      </>
    )
  }

  function learnView() {
    const s = theatre.current?.classroom?.school, at = s ? Math.min(s.nets.length - 1, Math.floor(ui.lesson * (s.nets.length - 1) + 1e-6)) : 0, count = s?.seen[at] ?? 0, words = lessonWords.find(w => count < w.until)!
    return (
      <>
        <WorldTitle title={tx(words.title)} text={tx(words.text)}>
          <Facts items={[[tx('看过'), count >= 1e6 && english ? (count / 1e6).toFixed(2) : count >= 1e5 && !english ? (count / 1e4).toFixed(0) : count.toLocaleString('en-US'), tx(count >= 1e6 && english ? '百万张' : count >= 1e5 && !english ? '万张' : '张')], [tx('没见过的字，认对'), `${((s?.right[at] ?? 0.1) * 100).toFixed(1)}%`, '']]} />
          {ui.lesson >= 0.999 && <a className="wk-action dg-link" href={localizePathname('/neural-playground', english ? 'en' : 'zh')}>{tx('它怎么知道往哪边改')}<ArrowRight aria-hidden="true" /></a>}
        </WorldTitle>
        <Transport label={tx('学到哪里')} value={ui.lesson} onChange={lesson => change({ lesson, playing: false })} playing={ui.playing} onPlay={() => change(live.current.lesson >= 0.999 ? { lesson: 0, playing: true } : { playing: !live.current.playing })} playLabel={tx(ui.playing ? '暂停' : '播放')} start={tx('没学过')} end={tx('学完')} note={tx('卡片上的字是我们自己写的 · 正确率用另外一万张考')} />
      </>
    )
  }
}

type Fact = [name: string, value: string | number, unit: string]
function Facts({ items }: { items: Fact[] }) { return <dl className="dg-facts">{items.map(([name, value, unit]) => <div key={name}><dt>{name}</dt><dd>{value}{unit && <small>{unit}</small>}</dd></div>)}</dl> }

/** The answer, large, and how the votes fell. */
function Votes({ shares, best, label, percent }: { shares: number[]; best: number; label: string; percent: (s: number) => string }) {
  return (
    <div className="dg-votes" role="img" aria-label={`${label}: ${shares.map((s, d) => `${d} ${percent(s)}`).join(', ')}`}>
      <div className="dg-answer"><b>{best}</b><span>{percent(shares[best] ?? 0)}</span></div>
      <ol>{shares.map((s, d) => <li key={d} data-best={d === best || undefined}><i style={{ transform: `scaleY(${Math.max(0.02, s)})` }} /><span>{d}</span></li>)}</ol>
    </div>
  )
}

let known: Favourite[][][] | null = null
function MapCard({ machine, layer, pick, tx, fill, close, go }: { machine: NonNullable<Theatre['machine']>; layer: number; pick: number; tx: (s: string) => string; fill: (s: string, v: Record<string, string | number>) => string; close: () => void; go: (by: number) => void }) {
  const colour = machine.tint[layer - 1][pick].map(v => Math.round(255 * Math.min(1, v) ** (1 / 2.2))).join(' '), weights = machine.net.one.weights.slice(pick * 25, pick * 25 + 25), most = Math.max(...weights.map(Math.abs))
  const list = useMemo(() => layer === 1 ? [] : (known ??= favourites(machine.net, Array.from({ length: 80 }, (_, i) => scribble(i % 10, 500 + i))))[layer - 2][pick], [machine, layer, pick])
  return (
    <Card kicker={fill('第 {n} 块', { n: pick + 1 })} title={layer === 1 ? fill('它在找{e}', { e: tx(edges[side(weights)]) }) : tx('让它最来劲的六处')} onClose={close} closeLabel={tx('关闭')} onPrevious={() => go(-1)} onNext={() => go(1)} previousLabel={tx('上一块')} nextLabel={tx('下一块')}>
      <div className="dg-map" style={{ '--dg-map': `rgb(${colour})` } as React.CSSProperties}>
        {layer === 1 ? <div className="dg-pattern" aria-hidden="true">{[...weights].map((w, i) => <i key={i} style={{ opacity: Math.abs(w) / most, background: w > 0 ? 'var(--dg-map)' : '#2b3a5c' }} />)}</div> : <div className="dg-bits" aria-hidden="true">{list.map((f, i) => <Bit key={i} place={f} wide={reach[layer - 1]} colour={colour} />)}</div>}
      </div>
      <p>{tx(layer === 1 ? '这 25 个数就是它的全部本事。亮的格子碰到笔画加分，暗蓝的格子碰到笔画扣分。' : layer === 2 ? '我们写了八十个数字给它看，这六处反应最强。你觉得它在找什么？' : '到这一遍，每块看到的都快是整个字了。它到底要什么，我们也只能猜。')}</p>
    </Card>
  )
}
/** Which side of a stroke this pattern answers to, in eighths of a turn. */
function side(weights: Float32Array) { let x = 0, y = 0; weights.forEach((w, i) => { x += w * ((i % 5) - 2); y += w * (Math.floor(i / 5) - 2) }); return ((Math.round(Math.atan2(y, x) / (Math.PI / 4)) % 8) + 8) % 8 }

/** A piece cut out of one of our own drawings. */
function Bit({ place, wide, colour }: { place: Favourite; wide: number; colour: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current?.getContext('2d'); if (!c) return
    const picture = c.createImageData(wide, wide), [r, g, b] = colour.split(' ').map(Number), x0 = Math.round(place.x - wide / 2), y0 = Math.round(place.y - wide / 2)
    for (let y = 0; y < wide; y++) for (let x = 0; x < wide; x++) { const u = x + x0, v = y + y0, inside = u >= 0 && u < SIDE && v >= 0 && v < SIDE, a = inside ? place.sheet[v * SIDE + u] : 0; picture.data.set([16 + (r - 16) * a, 22 + (g - 22) * a, 33 + (b - 33) * a, 255], (y * wide + x) * 4) }
    c.putImageData(picture, 0, 0)
  }, [place, wide, colour])
  return <canvas ref={ref} width={wide} height={wide} />
}
