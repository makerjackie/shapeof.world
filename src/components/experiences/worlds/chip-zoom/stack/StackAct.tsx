import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowCounterClockwise, ArrowRight, Pause, Play } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useShareCapture, useShareableState } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { useI18n } from '~/i18n/index'
import type { ShareState } from '~/lib/share-state'
import { loadStack } from './czs'
import { DIE_PADS, loadDieTextures, type DieTextures } from './die'
import { exagLabel, FIELD, POSES, SCAN, SHOTS, zoomNeighbour, type ScanPhase, type Shot, type ShotPose } from './shots'
import { BUILD_ORDER, FEED_KIND, FEED_NAMES, STACK, thickness, type BuildLayer } from './sky130'
import { StackScene, type FrameInfo, type LabelAnchor, type Overlay, type RigApi, type StackData } from './StackScene'
import cornerUrl from './data/corner.czs?url'
import cellsUrl from './data/cells.czs?url'

const LAYER_TAG: Record<BuildLayer, string> = { li1: 'li1', met1: 'met1', met2: 'met2', met3: 'met3', met4: 'met4', met5: 'met5' }
const POSTER = { mobile: '/assets/posters/mobile/chip-zoom.webp', desktop: '/assets/posters/desktop/chip-zoom.webp', master: '/assets/posters/chip-zoom.webp' }

/** One download per page, shared by every mount (StrictMode mounts twice; returning from the
 * journey mounts again). Started as soon as this module is evaluated, before the first render. */
let stackData: Promise<StackData> | null = null
function loadStackData() {
  if (!stackData) {
    stackData = Promise.all([loadStack(cornerUrl), loadStack(cellsUrl)]).then(([corner, cells]) => ({ corner, cells }))
    stackData.catch(() => { stackData = null })
  }
  return stackData
}
/** Phones get the half-resolution die images (a quarter of the bytes). */
const DIE_LEVEL: 'hi' | 'lo' = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse) and (max-width: 820px)').matches ? 'lo' : 'hi'
if (typeof window !== 'undefined') {
  loadDieTextures(DIE_LEVEL).catch(() => undefined)
  loadStackData().catch(() => undefined)
}

/** Developer framing aid: ?czpose=x,y,z,distance,elevation,azimuth,fov,exag */
function debugPose(): ShotPose | null {
  if (typeof window === 'undefined') return null
  const raw = new URLSearchParams(window.location.search).get('czpose')
  const v = raw?.split(',').map(Number)
  if (!v || v.length < 8 || v.some((n) => !Number.isFinite(n))) return null
  return { target: [v[0], v[1], v[2]], distance: v[3], elevation: v[4], azimuth: v[5], fov: v[6], exag: v[7], swing: 0, period: 60 }
}

type Label = {
  id: string; at: [number, number, number]; title: string; note?: string; side: 'left' | 'right'
  wide: [number, number]; narrow: [number, number]; delay: number
  dim?: { a: [number, number, number]; b: [number, number, number] }
  /** Scan tags: distance behind the slit (µm). */
  zone?: number
}
/** The steps of one patterning cycle, in the order they happen. */
const STEPS = ['hole', 'deposit', 'coat', 'expose', 'develop', 'etch', 'strip'] as const
type Step = typeof STEPS[number]

/** Which step is happening at the middle of the field right now. */
function stepAt(phase: ScanPhase | null, behind: number): Step | null {
  if (!phase || phase === 'pull' || phase === 'rewind') return null
  if (phase === 'rise') return 'hole'
  if (phase === 'deposit') return 'deposit'
  if (phase === 'coat') return 'coat'
  if (phase === 'card') return 'strip'
  if (behind < SCAN.fronts.develop) return 'expose'
  if (behind < SCAN.fronts.etch) return 'develop'
  if (behind < SCAN.fronts.strip) return 'etch'
  return 'strip'
}

export function StackAct({ controls, initialShot, initialLayer, initialProgress = 0, initialPaused = false, onJourney, onLogic, onPrefetch }: {
  controls: ExperienceControls
  initialShot: Shot
  initialLayer: BuildLayer
  /** Scan progress 0–1 within the level (from a shared link). */
  initialProgress?: number
  initialPaused?: boolean
  /** Leave for the journey or the adder lab, with the last frame to show while it loads. */
  onJourney: (frame: string | null) => void
  onLogic: (frame: string | null) => void
  onPrefetch: () => void
}) {
  const tx = useExperienceI18n()
  const { locale } = useI18n()
  const [shot, setShot] = useState<Shot>(initialShot)
  const [startLayer, setStartLayer] = useState<BuildLayer>(initialLayer)
  const [data, setData] = useState<StackData | null>(null)
  const [dieTextures, setDieTextures] = useState<DieTextures | null>(null)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [ready, setReady] = useState(false)
  const [loadingGone, setLoadingGone] = useState(false)
  const [playing, setPlaying] = useState(!initialPaused)
  const progress = useRef(initialProgress)
  const [frozenAt, setFrozenAt] = useState(initialPaused ? initialProgress : 0)
  const [revision, setRevision] = useState(0)
  const [layer, setLayer] = useState<BuildLayer>(initialLayer)
  const [phase, setPhase] = useState<ScanPhase | null>(null)
  const [step, setStep] = useState<Step | null>(null)
  const [exag, setExag] = useState(POSES[initialShot].exag)
  const reduced = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const compact = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse) and (max-width: 820px)').matches, [])
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 720px)').matches)
  const pose = useMemo(debugPose, [])
  const anchors = useRef<LabelAnchor[]>([])
  const overlay = useRef<Overlay>({ zones: [], scaleBar: null, scaleText: null })
  const rigApi = useRef<RigApi | null>(null)
  const capture = useRef<(() => string | null) | null>(null)
  const focusGlow = useRef(1)
  const root = useRef<HTMLDivElement>(null)
  const plaque = useRef<HTMLElement>(null)
  const readout = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLElement>(null)
  const steps = useRef<HTMLOListElement>(null)

  useEffect(() => {
    let live = true
    setFailed(false)
    loadDieTextures(DIE_LEVEL).then((t) => { if (live) setDieTextures(t) }).catch(() => { if (live) setFailed(true) })
    loadStackData().then((d) => { if (live) setData(d) }).catch(() => { if (live) setFailed(true) })
    return () => { live = false }
  }, [retry])
  useEffect(() => {
    if (!ready) return
    const timer = window.setTimeout(() => setLoadingGone(true), 900)
    return () => window.clearTimeout(timer)
  }, [ready])
  useEffect(() => {
    const query = window.matchMedia('(max-width: 720px)')
    const change = () => setNarrow(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])

  const onFrame = useCallback((info: FrameInfo) => {
    progress.current = info.progress
    if (info.layer) setLayer((prev) => (prev === info.layer ? prev : info.layer!))
    setPhase((prev) => (prev === info.phase ? prev : info.phase))
    // The step under the middle of the field, for the step strip.
    const next = info.shot === 'scan' ? stepAt(info.phase, (info.x - (FIELD[0] + FIELD[2]) / 2) * info.dir) : null
    setStep((prev) => (prev === next ? prev : next))
    const rounded = Math.round(info.exag * 10) / 10
    setExag((prev) => (Math.abs(prev - rounded) < 0.05 ? prev : rounded))
  }, [])
  const interact = useCallback(() => controls.registerInteraction(), [controls])
  // Stable callbacks keep the memoised scene from re-rendering when the readout changes.
  const onReady = useCallback(() => setReady(true), [])
  const choose = (next: Shot) => {
    interact()
    if (next === 'scan' && shot !== 'scan') { setStartLayer('li1'); setLayer('li1') }
    setShot(next)
  }
  // Wheel or pinch on past the end of a shot's range: the next shot along die → corner → cell.
  const shotRef = useRef(shot)
  shotRef.current = shot
  const onZoomPast = useCallback((direction: 1 | -1) => {
    const next = zoomNeighbour(shotRef.current, direction)
    if (next) { controls.registerInteraction(); setShot(next) }
  }, [controls])
  const pickLayer = (id: BuildLayer) => {
    interact()
    setStartLayer(id)
    setLayer(id)
    setRevision((v) => v + 1)
  }
  const resetView = () => { interact(); rigApi.current?.reset() }
  const leave = (to: 'journey' | 'logic') => {
    interact()
    const frame = capture.current?.() ?? null
    if (to === 'journey') onJourney(frame)
    else onLogic(frame)
  }

  // Keyboard: arrows turn and tilt, + and − zoom, 0 resets.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      const target = e.target as HTMLElement | null
      if (target && (target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]'))) return
      const api = rigApi.current
      if (!api) return
      const moves: Record<string, [number, number, number]> = {
        ArrowLeft: [8, 0, 0], ArrowRight: [-8, 0, 0], ArrowUp: [0, 5, 0], ArrowDown: [0, -5, 0],
        '+': [0, 0, -0.15], '=': [0, 0, -0.15], '-': [0, 0, 0.15], _: [0, 0, 0.15],
      }
      if (e.key === '0' || e.key === 'Home') { api.reset(); interact(); e.preventDefault(); return }
      const m = moves[e.key]
      if (!m) return
      // Arrow keys on a focused button still move focus between buttons.
      if (e.key.startsWith('Arrow') && target && target.closest('button, a') && target !== document.body) return
      api.nudge(m[0], m[1], m[2])
      interact()
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [interact])

  const material = layer === 'li1' ? tx('氮化钛') : tx('铝')
  const titles: Record<Shot, string> = {
    die: tx('一颗真芯片'),
    corner: tx('一颗真芯片的一角'),
    cells: tx('钻进标准单元'),
    scan: tx('光扫过，一层被刻出来'),
  }
  const leads: Record<Shot, string> = {
    die: narrow
      ? tx('Caravel 芯片，3.6 × 5.2 毫米，图案全来自它的真实版图。四周是焊盘，中间的空区留给用户，下边是管理处理器。')
      : tx('Caravel 芯片，3.6 × 5.2 毫米，图案全来自它的真实版图。四周一圈焊盘；中间的空区留给用户放自己的电路，现在只有电源网格；下边一条是管理用的处理器和存储。滚轮推近，进到右下角。'),
    corner: tx('Caravel 芯片的右下角：焊盘、电源环，和一块内务管理逻辑（housekeeping）。六层导线的厚度按 SKY130 的真实比例画，竖直方向放大了 5 倍。'),
    cells: tx('最底下是晶体管：深灰的多晶硅栅横跨蓝灰的有源区。钢灰的柱子是接触孔，金色的是氮化钛局部互连，银白的是铝。上面几层被逐层切开，好看到下层。'),
    // Phones get the same order of steps in fewer words.
    scan: narrow
      ? (layer === 'li1'
        ? tx('每层先铺满整层氮化钛、涂上光刻胶；光透过掩模在胶上留下潜像，再显影、刻蚀、去胶，剩下导线。')
        : tx('每层先铺满整层铝、涂上光刻胶；光透过掩模在胶上留下潜像，再显影、刻蚀、去胶，剩下导线。'))
      : layer === 'li1'
        ? tx('每一层都先铺满一整层氮化钛，再涂光刻胶。光透过掩模照在胶上，留下潜像；显影洗掉曝光的胶，刻蚀去掉没有胶保护的氮化钛，最后去胶，剩下的就是导线。')
        : tx('每一层都先铺满一整层铝，再涂光刻胶。光透过掩模照在胶上，留下潜像；显影洗掉曝光的胶，刻蚀去掉没有胶保护的铝，最后去胶，剩下的就是导线。'),
  }
  const layerNames: Record<BuildLayer, string> = {
    li1: tx('局部互连'), met1: tx('第一层金属'), met2: tx('第二层金属'), met3: tx('第三层金属'), met4: tx('第四层金属'), met5: tx('第五层金属'),
  }
  const stepNames: Record<Step, string> = {
    hole: FEED_KIND[layer] === 'contact' ? tx('接触孔') : tx('通孔'),
    deposit: tx('沉积'), coat: tx('涂胶'), expose: tx('曝光'), develop: tx('显影'), etch: tx('刻蚀'), strip: tx('去胶'),
  }
  const pad = DIE_PADS.find(([x0, y0]) => x0 > 500 && y0 > 480 && y0 < 600) ?? DIE_PADS[0]
  const allLabels: Label[] = shot === 'die' ? [
    { id: 'die-pad', at: [(pad[0] + pad[2]) / 2, (pad[1] + pad[3]) / 2, STACK.pad.z1], title: tx('焊盘'), note: tx('铝从玻璃开窗里露出来，引线焊在这里'), side: 'right', wide: [60, 46], narrow: [-120, 70], delay: 0.5 },
    { id: 'die-user', at: [-1155, 3300, STACK.met5.z1], title: tx('用户项目区 · 2.92 × 3.52 mm'), note: tx('留给用户的电路；这一版是空的，只有电源网格'), side: 'left', wide: [-90, -70], narrow: [-20, -90], delay: 1.2 },
    { id: 'die-mgmt', at: [-2100, 640, STACK.met5.z1], title: tx('管理区'), note: tx('一颗 RISC-V 管理处理器和它的存储'), side: 'left', wide: [-70, 60], narrow: [-30, 70], delay: 2.0 },
  ] : shot === 'corner' ? [
    { id: 'ring', at: [500, 140, STACK.met5.z1], title: tx('电源环 · 第五层金属'), note: tx('铝，厚 1.26 µm，最厚的一层'), side: 'right', wide: [64, -84], narrow: [-30, -84], delay: 0.4 },
    { id: 'pad', at: [203.5, 64.6, STACK.pad.z1], title: tx('焊盘 · 裸露的铝'), note: tx('钝化层在这里开窗，引线焊在这里'), side: 'right', wide: [70, 64], narrow: [24, 60], delay: 1.2 },
  ] : shot === 'cells' ? [
    // A clkbuf_16 in the housekeeping block; this finger is 0.150 µm across where it crosses active area.
    { id: 'gate', at: [288.51, 512.86, STACK.poly.z1], title: tx('多晶硅栅'), note: tx('栅长 0.15 µm（两条短线之间）'), side: 'left', wide: [-118, -92], narrow: [-26, 92], delay: 0.3,
      dim: { a: [288.435, 512.4, STACK.poly.z1], b: [288.585, 512.4, STACK.poly.z1] } },
    { id: 'post', at: [288.725, 513.05, STACK.licon.z1], title: tx('接触孔'), note: tx('把晶体管接到上面的局部互连'), side: 'right', wide: [112, -118], narrow: [30, 150], delay: 1.1 },
  ] : [
    // Tags that ride with the slit: what has happened to the resist and the film at each distance behind it.
    { id: 'z-expose', zone: 0, at: [0, 0, 0], title: tx('曝光'), side: 'right', wide: [0, -26], narrow: [0, -22], delay: 0 },
    { id: 'z-latent', zone: SCAN.fronts.develop / 2, at: [0, 0, 0], title: tx('潜像'), side: 'right', wide: [0, 0], narrow: [0, 0], delay: 0 },
    { id: 'z-develop', zone: (SCAN.fronts.develop + SCAN.fronts.etch) / 2, at: [0, 0, 0], title: tx('显影'), side: 'right', wide: [0, 0], narrow: [0, 0], delay: 0 },
    { id: 'z-etch', zone: (SCAN.fronts.etch + SCAN.fronts.strip) / 2, at: [0, 0, 0], title: tx('刻蚀'), side: 'right', wide: [0, 0], narrow: [0, 0], delay: 0 },
    { id: 'z-strip', zone: SCAN.fronts.strip + 7, at: [0, 0, 0], title: tx('去胶'), side: 'right', wide: [0, 0], narrow: [0, 0], delay: 0 },
  ]
  const labels = allLabels.map((l) => ({ ...l, offset: narrow ? l.narrow : l.wide }))
  // Keep anchor objects stable across renders so the scene can write to their DOM nodes.
  const anchorKey = labels.map((l) => `${l.id}:${l.offset.join(',')}`).join('|')
  if (anchors.current.map((a) => `${a.id}:${a.offset.join(',')}`).join('|') !== anchorKey) {
    anchors.current = labels.map((l) => ({ id: l.id, at: l.at, offset: l.offset, side: l.side, delay: l.delay, el: null, line: null, dot: null, dim: l.dim, dimEl: null, zone: l.zone }))
  }

  // Areas the labels must not cover: the shell's top bar, the title block, the readout, the bar, the steps.
  const measure = useCallback(() => {
    const box = root.current?.getBoundingClientRect()
    if (!box) return
    const zones = [{ x0: 0, y0: 0, x1: box.width, y1: 64 }]
    for (const el of [plaque.current, readout.current, bar.current, steps.current]) {
      if (!el) continue
      const r = el.getBoundingClientRect()
      if (r.width && r.height) zones.push({ x0: r.left - box.left, y0: r.top - box.top, x1: r.right - box.left, y1: r.bottom - box.top })
    }
    overlay.current.zones = zones
  }, [])
  useLayoutEffect(() => { measure() })
  useEffect(() => {
    const el = root.current
    if (!el) return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [measure])

  const scanning = shot === 'scan'
  const summary = scanning ? `${tx('正在刻：')}${layerNames[layer]}` : titles[shot]
  // A paused scan shares the exact moment; a running one shares the level.
  const shared: ShareState = { a: 'stack', v: shot, l: layer }
  if (scanning && !playing) { shared.t = Math.round(frozenAt * 100) / 100; shared.p = true }
  useShareableState({ state: shared, summary })
  const shareFrame = useCallback(() => capture.current?.() ?? null, [])
  useShareCapture(shareFrame)

  const card = scanning && phase === 'card'
  const showLabels = ready && labels.length > 0
  // Phones get the same statements, shorter.
  const facts: string[] = shot === 'die'
    ? [`${tx('竖直放大')} ×${exagLabel(exag)}${tx('（只用在切面的导线层）')}`, narrow ? tx('颜色、芯片厚度是示意') : tx('颜色是示意：玻璃下深浅不同的导线，在显微镜下会显出不同的颜色；芯片厚度也是示意')]
    : shot === 'corner'
    ? [`${tx('竖直放大')} ×${exagLabel(exag)}`, narrow ? tx('铝、氮化钛用本色，深层偏青是示意') : tx('铝、氮化钛用本色；越深的层越暗、偏青，是隔着绝缘层看的示意')]
    : shot === 'cells'
      ? [`${tx('竖直')} ×${exagLabel(exag)}${exag < 1.05 ? tx('（真实比例）') : ''}`, tx('上面几层被逐层切开'), narrow ? tx('多晶硅、有源区、接触孔的颜色是示意') : tx('多晶硅、有源区、接触孔和光刻胶的颜色是示意')]
      : narrow
        ? [`${tx('竖直放大')} ×${exagLabel(exag)}`, tx('几步合成一扫'), tx('光缝、掩模不按比例'), tx('层间绝缘没画')]
        : [`${tx('竖直放大')} ×${exagLabel(exag)}`, tx('几步合成一扫：真实工艺每一步都对整片晶圆做完，才做下一步'), tx('光缝和掩模的尺度是示意：真实光缝比整颗芯片还宽，是看不见的紫外光'), tx('层间绝缘没画')]
  return <div className="cz-stack" ref={root} data-shot={shot} data-ready={ready} data-layer={scanning ? layer : ''} data-card={card}>
    <div className="cz-stack-canvas" aria-label={tx('一颗真芯片的金属层立体堆叠，可拖动旋转、滚轮缩放、双击复位')}>
      <StackScene data={data} shot={shot} playing={playing} reduced={reduced} startLayer={startLayer} startProgress={initialProgress} revision={revision}
        quality={compact ? 'mobile' : 'high'} anchors={anchors} overlay={overlay} rigApi={rigApi} capture={capture} focusGlow={focusGlow}
        debugPose={pose} dieTextures={dieTextures} onFrame={onFrame} onReady={onReady} onInteract={interact} onZoomPast={onZoomPast} />
    </div>
    <div className="cz-stack-vignette" aria-hidden="true" />
    {!loadingGone && <div className="cz-stack-loading" role="status" data-poster={initialShot === 'die'}>
      {initialShot === 'die' && <picture>
        <source media="(max-width: 720px)" srcSet={POSTER.mobile} type="image/webp" />
        <source media="(min-width: 721px)" srcSet={POSTER.desktop} type="image/webp" />
        <img src={POSTER.master} alt="" decoding="async" />
      </picture>}
      <span>{failed
        ? <>{tx('版图加载失败')}<button type="button" onClick={() => setRetry((v) => v + 1)}>{tx('重新加载')}</button></>
        : tx('正在叠起真实版图')}</span>
    </div>}

    <header ref={plaque} className="cz-stack-plaque" data-experience-overlay="true" aria-live="polite">
      <span>{tx('真实版图')} · Caravel · SKY130{scanning ? ` · ${tx('合成工艺')}` : ''}</span>
      <strong key={shot}>{titles[shot]}</strong>
      <p key={`${shot}-lead-${scanning ? material : ''}`}>{leads[shot]}</p>
    </header>

    {showLabels && <div className="cz-stack-labels" data-experience-overlay="true" aria-hidden="true">
      <svg>{labels.map((l, i) => l.zone === undefined && <g key={l.id}>
        <line ref={(el) => { if (anchors.current[i]) anchors.current[i].line = el }} x1="0" y1="0" x2="0" y2="0" />
        <circle ref={(el) => { if (anchors.current[i]) anchors.current[i].dot = el }} r="3" cx="0" cy="0" />
        {l.dim && <g className="cz-stack-dim" ref={(el) => { if (anchors.current[i]) anchors.current[i].dimEl = el }}><line /><line /><line /></g>}
      </g>)}</svg>
      {labels.map((l, i) => <div key={l.id} className={`cz-stack-label is-${l.zone === undefined ? l.side : 'tag'}`} style={{ '--dx': `${l.offset[0]}px`, '--dy': `${l.offset[1]}px` } as CSSProperties}
        ref={(el) => { if (anchors.current[i]) anchors.current[i].el = el }}>
        <strong>{l.title}</strong>{l.note && <small>{l.note}</small>}
      </div>)}
    </div>}

    <div ref={readout} className="cz-stack-readout" data-experience-overlay="true">
      {scanning && <div className="cz-stack-layer" key={layer}>
        <span>{layerNames[layer]}</span><b>{LAYER_TAG[layer]}</b><em>{material} · {tx('厚度')} {thickness(layer).toFixed(layer === 'li1' ? 2 : 3).replace(/0$/, '')} µm</em>
      </div>}
      {scanning && <ol className="cz-stack-process" aria-label={tx('这一层的工序')}>
        {STEPS.map((s) => <li key={s} data-on={step === s}>{stepNames[s]}{s === 'hole' ? <small>{FEED_NAMES[layer]}</small> : null}</li>)}
      </ol>}
      <div className="cz-stack-facts">
        {shot !== 'scan' && <span className="cz-stack-scale"><i ref={(el) => { overlay.current.scaleBar = el }} /><b ref={(el) => { overlay.current.scaleText = el }}>100 µm</b></span>}
        {facts.map((f) => <span key={f}>{f}</span>)}
      </div>
    </div>

    <nav ref={bar} className="cz-stack-bar" data-experience-overlay="true" aria-label={tx('镜头')}>
      <div className="cz-stack-shots" role="group">
        {SHOTS.map((s) => <button key={s} type="button" aria-pressed={shot === s} onClick={() => choose(s)}>
          {/* “标准单元” is “Standard cell” in the journey; the bar needs a word that fits a phone. */}
          {s === 'die' ? tx('整颗芯片') : s === 'corner' ? tx('芯片一角') : s === 'cells' ? (locale === 'en' ? 'Cells' : tx('标准单元')) : tx('扫描曝光')}
        </button>)}
      </div>
      <button type="button" className="cz-stack-icon" aria-label={playing ? tx('暂停动画') : tx('播放动画')} onClick={() => { interact(); if (playing) setFrozenAt(progress.current); setPlaying((v) => !v) }}>
        {playing ? <Pause size={16} weight="fill" /> : <Play size={16} weight="fill" />}
      </button>
      <button type="button" className="cz-stack-icon" aria-label={tx('复位镜头')} title={tx('复位镜头')} onClick={resetView}>
        <ArrowCounterClockwise size={16} weight="bold" />
      </button>
      <span className="cz-stack-sep" aria-hidden="true" />
      <div className="cz-stack-links">
        <button type="button" className="cz-stack-link" onPointerEnter={onPrefetch} onFocus={onPrefetch} onTouchStart={onPrefetch} onClick={() => leave('journey')}>{tx('从手机到原子')}<ArrowRight size={13} /></button>
        <button type="button" className="cz-stack-link" onPointerEnter={onPrefetch} onFocus={onPrefetch} onTouchStart={onPrefetch} onClick={() => leave('logic')}>{tx('算一次加法')}<ArrowRight size={13} /></button>
      </div>
    </nav>
    {scanning && <ol ref={steps} className="cz-stack-steps" data-experience-overlay="true" aria-label={tx('从下往上造导线')}>
      {[...BUILD_ORDER].reverse().map((id) => <li key={id} data-on={layer === id} data-done={BUILD_ORDER.indexOf(id) < BUILD_ORDER.indexOf(layer)}>
        <button type="button" aria-pressed={layer === id} onClick={() => pickLayer(id)}>
          <span>{layerNames[id]}</span><b>{LAYER_TAG[id]}</b>
          <i style={{ '--t': `${(thickness(id) / thickness('met5')) * 100}%` } as CSSProperties} />
        </button>
      </li>)}
    </ol>}
    {card && <div className="cz-stack-card" aria-hidden="true"><b>{layerNames[layer]}</b><span>{LAYER_TAG[layer]} · {material} · {tx('厚度')} {thickness(layer).toFixed(layer === 'li1' ? 2 : 3).replace(/0$/, '')} µm</span></div>}
  </div>
}
