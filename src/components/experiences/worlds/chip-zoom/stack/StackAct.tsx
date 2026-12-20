import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowCounterClockwise, ArrowRight, CaretDown, MagnifyingGlassMinus, Pause, Play } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { ShareStateContext, useIncomingShareState, useShareCapture, useShareableState } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import { useI18n } from '~/i18n/index'
import { encodeShareState, readNumber, withShareState, type ShareState } from '~/lib/share-state'
import { loadStack, type StackFile } from './czs'
import { DIE_PADS, loadDieTextures, type DieTextures } from './die'
import { exagLabel, MASK, POSES, SCAN, zoomNeighbour, type ScanPhase, type Shot, type ShotPose } from './shots'
import { BUILD_ORDER, FEED_KIND, FEED_NAMES, STACK, SURFACE, thickness, type BuildLayer } from './sky130'
import { StackScene, type FrameInfo, type LabelAnchor, type Overlay, type RigApi, type StackData } from './StackScene'
import { isNoHit, pickScene, USER_NOTE, type PickHit } from './pick'
import { rulerScale, StackRuler } from './StackRuler'
import { keepTogether, useBilingual } from './copy'
import { meaningfulOffset, readViewOffset, type ViewOffset } from './view'
import { NEXT_FROM_OPENING, OPENING_SHOT, SHOT_BUTTONS, shotOnScreen } from './opening'
import { LabelPlacer, spotsFor, type Spot } from './placer'
import { StackHint } from './StackHint'
import cornerUrl from './data/corner.czs?url'
import cellsUrl from './data/cells.czs?url'

/** Narrow screens, and phones on their side (little height), get the shorter texts. */
const NARROW = '(max-width: 720px), (max-height: 520px)'
/** Medium windows (a laptop with the browser zoomed to 150 %): the shorter lead, the caveats folded. */
const TIGHT = '(max-width: 1100px), (max-height: 700px)'
const LAYER_TAG: Record<BuildLayer, string> = { li1: 'li1', met1: 'met1', met2: 'met2', met3: 'met3', met4: 'met4', met5: 'met5' }
const POSTER = { mobile: '/assets/posters/mobile/chip-zoom.webp', desktop: '/assets/posters/desktop/chip-zoom.webp', master: '/assets/posters/chip-zoom.webp' }
/** Picks that name a block which already has a label: that label answers instead of a second tag.
 * Pads are many, so a pad's label only answers for a tap next to its own leader dot. */
const TWINS: Partial<Record<string, string[]>> = { user: ['die-user'], mgmt: ['die-mgmt'], pad: ['die-pad', 'pad'] }
const NEAR_ONLY = new Set(['pad'])

/** One download per page, shared by every mount (StrictMode mounts twice; returning from the
 * journey mounts again). Started as soon as this module is evaluated, before the first render. */
let stackData: Promise<StackData> | null = null
/** Decode in a worker (the varint streams are a few megabytes once inflated); fall back to the page. */
function loadInWorker(url: string): Promise<StackFile> {
  if (typeof Worker === 'undefined') return loadStack(url)
  return new Promise((resolve, reject) => {
    let worker: Worker
    try {
      worker = new Worker(new URL('./czs.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      loadStack(url).then(resolve, reject)
      return
    }
    worker.onmessage = (event: MessageEvent<{ file?: StackFile; error?: string }>) => {
      worker.terminate()
      if (event.data.file) resolve(event.data.file)
      else reject(new Error(event.data.error ?? 'Layout worker failed'))
    }
    worker.onerror = () => { worker.terminate(); loadStack(url).then(resolve, reject) }
    worker.postMessage({ id: 0, url: new URL(url, window.location.href).href })
  })
}
function loadStackData() {
  if (!stackData) {
    stackData = Promise.all([loadInWorker(cornerUrl), loadInWorker(cellsUrl)]).then(([corner, cells]) => ({ corner, cells }))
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

/** Where the opening was when the user left it, to come back to. */
export type ReturnPoint = { shot: Shot; layer: BuildLayer; view: ViewOffset | null }

type Label = {
  id: string; at: [number, number, number]; title: string; note?: string; side: 'left' | 'right'
  wide: [number, number]; narrow: [number, number]; delay: number
  dim?: { a: [number, number, number]; b: [number, number, number] }
  /** Scan tags: distance behind the slit (µm), and height above the level's top (µm). */
  zone?: number
  lift?: number
  /** Other places for the label when its own is covered (wide screens). */
  alts?: Spot[]
}
type Pick = PickHit & { x: number; y: number; n: number }
export function StackAct({ controls, initialShot, initialLayer, initialProgress = 0, initialPaused = false, initialView, onJourney, onLogic, onPrefetch }: {
  controls: ExperienceControls
  initialShot: Shot
  initialLayer: BuildLayer
  /** Scan progress 0–1 within the level (from a shared link). */
  initialProgress?: number
  initialPaused?: boolean
  /** The user's turn and zoom on the way back from the journey (null: none). Left out, a shared
   * link's camera (`ca`, `ce`, `cz`) is used, if it has one. */
  initialView?: ViewOffset | null
  /** Leave for the journey or the adder lab, with the last frame to show while it loads. */
  onJourney: (frame: string | null, back: ReturnPoint) => void
  onLogic: (frame: string | null, back: ReturnPoint) => void
  onPrefetch: () => void
}) {
  const tx = useExperienceI18n()
  const bi = useBilingual()
  const { locale } = useI18n()
  const [shot, setShot] = useState<Shot>(initialShot)
  const [startLayer, setStartLayer] = useState<BuildLayer>(initialLayer)
  const [data, setData] = useState<StackData | null>(null)
  const [dieTextures, setDieTextures] = useState<DieTextures | null>(null)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [ready, setReady] = useState(false)
  // The opening only needs the die pictures: the real 3D window is built after it is on screen.
  const [holdLayers, setHoldLayers] = useState(initialShot === 'die')
  const [pick, setPick] = useState<Pick | null>(null)
  const anchors = useRef<LabelAnchor[]>([])
  /** A label kept back while a tap's tag says the same thing (the tap came before the label). */
  const held = useRef<LabelAnchor | null>(null)
  const hold = (a: LabelAnchor | null) => {
    const prev = held.current
    for (const el of [prev?.el, prev?.line, prev?.dot]) el?.classList.remove('is-held')
    held.current = a
    for (const el of [a?.el, a?.line, a?.dot]) el?.classList.add('is-held')
  }
  const onPicked = useCallback((hit: (PickHit & { x: number; y: number }) | null) => {
    controls.registerInteraction()
    // Development aid: the last tap, with where it landed in the layout.
    if (import.meta.env.DEV) (window as Window & { __czPick?: unknown }).__czPick = hit
    if (!hit || isNoHit(hit)) { setPick(null); return }
    // A block that already carries its label: that label lights up instead of a second tag. If
    // the label has not come in yet, the tag shows and the label waits until the tag has gone.
    const twins = TWINS[hit.id] ?? []
    const twin = anchors.current.find((a) => {
      if (!twins.includes(a.id) || !a.el) return false
      if (!NEAR_ONLY.has(hit.id)) return true
      const ax = parseFloat(a.el.style.getPropertyValue('--ax')), ay = parseFloat(a.el.style.getPropertyValue('--ay'))
      return Number.isFinite(ax) && Math.hypot(ax - hit.x, ay - hit.y) < 44
    })
    if (twin?.el && twin.el.style.opacity === '1' && !twin.el.classList.contains('is-held')) {
      twin.el.classList.remove('is-flash')
      void twin.el.offsetWidth
      twin.el.classList.add('is-flash')
      setPick(null)
      return
    }
    hold(twin ?? null)
    setPick({ ...hit, n: Date.now() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controls])
  useEffect(() => {
    if (!pick) { hold(null); return }
    const timer = window.setTimeout(() => setPick(null), 4200)
    return () => window.clearTimeout(timer)
  }, [pick])
  useEffect(() => { setPick(null) }, [shot])
  // After a while on the opening without moving on, the way out (the whole chip) glows once.
  const [nudge, setNudge] = useState(false)
  useEffect(() => {
    if (shot !== OPENING_SHOT || !ready) { setNudge(false); return }
    const timer = window.setTimeout(() => setNudge(true), 9000)
    return () => window.clearTimeout(timer)
  }, [shot, ready])
  const [loadingGone, setLoadingGone] = useState(false)
  // Reduced motion: nothing moves until the user asks for it with the play button.
  const reduced = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const [userPlay, setUserPlay] = useState(false)
  const [playing, setPlaying] = useState(!initialPaused && !reduced)
  const progress = useRef(initialProgress)
  const [frozenAt, setFrozenAt] = useState(initialPaused ? initialProgress : 0)
  const [revision, setRevision] = useState(0)
  const [layer, setLayer] = useState<BuildLayer>(initialLayer)
  const [phase, setPhase] = useState<ScanPhase | null>(null)
  const [exag, setExag] = useState(POSES[initialShot].exag)
  /** The exact exaggeration on screen this frame (the state above is rounded for the readout). */
  const liveExag = useRef(POSES[initialShot].exag)
  // Which shot the camera is showing (the title follows it while the wheel rides between shots),
  // and whether it is still flying to the one just chosen (the buttons keep that one lit).
  const [onScreen, setOnScreen] = useState<{ near: Shot; flying: boolean }>({ near: initialShot, flying: false })
  const flight = useRef<{ from: Shot; at: number } | null>(null)
  const compact = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse) and (max-width: 820px)').matches, [])
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia(NARROW).matches)
  const [tight, setTight] = useState(() => typeof window !== 'undefined' && window.matchMedia(TIGHT).matches)
  // Phones: the longer texts wait in a sheet behind “About this”; the opening shows its lead until the first touch.
  const [infoOpen, setInfoOpen] = useState(false)
  const [leadShown, setLeadShown] = useState(true)
  const pose = useMemo(debugPose, [])
  const overlay = useRef<Overlay>({ zones: [], scaleBar: null, scaleText: null })
  const rigApi = useRef<RigApi | null>(null)
  const capture = useRef<(() => string | null) | null>(null)
  const focusGlow = useRef(1)
  const root = useRef<HTMLDivElement>(null)
  const plaque = useRef<HTMLElement>(null)
  const readout = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLElement>(null)
  const steps = useRef<HTMLOListElement>(null)
  const ruler = useRef<HTMLDivElement>(null)
  const pickBox = useRef<HTMLDivElement>(null)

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
    if (!holdLayers || !ready) return
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }
    let idle = 0
    const timer = window.setTimeout(() => {
      if (w.requestIdleCallback) idle = w.requestIdleCallback(() => setHoldLayers(false), { timeout: 2500 })
      else setHoldLayers(false)
    }, 1600)
    return () => { window.clearTimeout(timer); if (idle && w.cancelIdleCallback) w.cancelIdleCallback(idle) }
  }, [holdLayers, ready])
  useEffect(() => { if (shot !== 'die') setHoldLayers(false) }, [shot])
  useEffect(() => {
    const query = window.matchMedia(NARROW), medium = window.matchMedia(TIGHT)
    const change = () => { setNarrow(query.matches); setTight(medium.matches) }
    query.addEventListener('change', change)
    medium.addEventListener('change', change)
    return () => { query.removeEventListener('change', change); medium.removeEventListener('change', change) }
  }, [])
  // The opening's lead stays up on a phone until the first touch or twelve seconds; other shots start folded.
  useEffect(() => {
    if (shot !== OPENING_SHOT) { setLeadShown(false); return }
    const timer = window.setTimeout(() => setLeadShown(false), 12000)
    return () => window.clearTimeout(timer)
  }, [shot])
  // A tap is a finger or a pen (wider than a mouse pointer); any touch on the scene folds the sheet away.
  useEffect(() => {
    const el = root.current
    if (!el) return
    const down = (e: PointerEvent) => {
      pickScene.coarse = e.pointerType !== 'mouse'
      if ((e.target as Element | null)?.closest?.('.cz-stack-canvas')) { setInfoOpen(false); setLeadShown(false) }
    }
    el.addEventListener('pointerdown', down, true)
    return () => el.removeEventListener('pointerdown', down, true)
  }, [])

  const onFrame = useCallback((info: FrameInfo) => {
    progress.current = info.progress
    liveExag.current = info.exag
    pickScene.shot = info.shot
    pickScene.exag = info.exag
    pickScene.phase = info.phase
    pickScene.layer = info.layer
    pickScene.slit = info.shot === 'scan' ? info.x : 1e9
    if (info.layer) setLayer((prev) => (prev === info.layer ? prev : info.layer!))
    setPhase((prev) => (prev === info.phase ? prev : info.phase))
    const rounded = Math.round(info.exag * 10) / 10
    setExag((prev) => (Math.abs(prev - rounded) < 0.05 ? prev : rounded))
    const next = shotOnScreen(info.shot, info.exag, flight.current, performance.now())
    setOnScreen((prev) => (prev.near === next.near && prev.flying === next.flying ? prev : next))
  }, [])
  // A new shot: the camera flies there from the last one (a rail along the zoom chain has already arrived).
  const lastShot = useRef(shot)
  useEffect(() => {
    if (lastShot.current !== shot) flight.current = { from: lastShot.current, at: performance.now() }
    lastShot.current = shot
  }, [shot])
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
  const layerRef = useRef(layer)
  layerRef.current = layer
  const currentView = () => readViewOffset(shotRef.current, liveExag.current, shotRef.current === 'scan' ? layerRef.current : null)
  const leave = (to: 'journey' | 'logic') => {
    interact()
    const frame = capture.current?.() ?? null
    const view = currentView()
    const back: ReturnPoint = { shot, layer, view: meaningfulOffset(view) ? view : null }
    if (to === 'journey') onJourney(frame, back)
    else onLogic(frame, back)
  }
  // A shared link or the way back brings the user's own turn and zoom: applied once the scene is up.
  const incoming = useIncomingShareState()
  const [linkView] = useState<ViewOffset | null>(() => {
    const azimuth = readNumber(incoming, 'ca', NaN, { min: -180, max: 180 })
    const elevation = readNumber(incoming, 'ce', NaN, { min: -60, max: 60 })
    const zoom = readNumber(incoming, 'cz', NaN, { min: -3, max: 3 })
    if (![azimuth, elevation, zoom].some(Number.isFinite)) return null
    const or0 = (v: number) => (Number.isFinite(v) ? v : 0)
    return { azimuth: or0(azimuth), elevation: or0(elevation), zoom: or0(zoom) }
  })
  const pendingView = useRef(initialView === undefined ? linkView : initialView)
  useEffect(() => {
    if (!ready || !pendingView.current) return
    const timer = window.setTimeout(() => {
      const view = pendingView.current, api = rigApi.current
      if (!view || !api) return
      pendingView.current = null
      api.nudge(view.azimuth, view.elevation, view.zoom / 2.4)
    }, 150)
    return () => window.clearTimeout(timer)
  }, [ready])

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
  // Escape closes this world's own tag and sheet first (before the shell sees the key).
  const pickOpen = useRef(false)
  pickOpen.current = pick !== null
  const sheetOpen = useRef(false)
  sheetOpen.current = infoOpen
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (document.querySelector('dialog[open], .experience-page[data-panel-open="true"]')) return
      if (sheetOpen.current) { setInfoOpen(false); e.preventDefault(); return }
      if (pickOpen.current) { setPick(null); e.preventDefault() }
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [])

  const material = layer === 'li1' ? tx('氮化钛') : tx('铝')
  const titles: Record<Shot, string> = {
    die: tx('整颗芯片'),
    corner: tx('一颗真芯片的一角'),
    cells: tx('钻进标准单元'),
    scan: tx('光刻一层导线'),
  }
  // The opening is the corner: why the wide metal bands, who wrote the line beside them, and the
  // two ways on from here. Phones get it in fewer words; the rest waits in the sheet.
  const leadOf = (s: Shot, short: boolean): string => ({
    die: short
      ? bi('整颗 Caravel 芯片，3.6 × 5.2 毫米。开场那一角，就是离你最近的这个角。', 'The whole Caravel chip, 3.6 × 5.2 mm. The corner it opened on is the one nearest you.')
      : bi('Caravel 芯片，3.6 × 5.2 毫米，图案全来自真实版图：四周是焊盘，中间留给用户的空区只有电源网格，下边是管理处理器和存储。开场那一角，就是离你最近的这个角（版图的右下角）。',
        'The Caravel chip, 3.6 × 5.2 mm, every pattern from its real layout: bond pads all round, the empty user area with only its power grid in the middle, the management processor and memory along the bottom. The corner it opened on is the one nearest you (the layout’s bottom right).'),
    corner: short
      ? bi('Caravel 芯片的右下角：宽的是电源环，“Sailing The ICs” 是设计者写进金属里的一句话。', 'The bottom-right corner of the Caravel chip: the wide bands are power rings; “Sailing The ICs” is a line its designers wrote into the metal.')
      : bi('Caravel 芯片的右下角。几圈很宽的金属是电源环：电从焊盘进来，沿着芯片四周送开，所以用最厚的第五层金属。“Sailing The ICs” 是设计者用一套版图字体写进金属里的一句话。拉远看整颗芯片，推近看晶体管。',
        'The bottom-right corner of the Caravel chip. The wide bands are power rings: power comes in at the pads and runs around the chip’s edge, so they are made of the thickest level, metal 5. “Sailing The ICs” is a line its designers wrote into the metal with a layout font. Zoom out for the whole chip, in for the transistors.'),
    cells: tx('最底下是晶体管：红褐的多晶硅栅压在绿色的有源区上，压住的那段就是一个晶体管。钢灰的柱子是接触孔，金色是氮化钛，银白是铝。上面几层逐层切开。'),
    // Phones get the same order of steps in fewer words.
    scan: layer === 'li1'
      ? tx('光只改变胶，不碰金属。这层先铺满氮化钛（上面五层是铝）、涂胶；光透过掩模在胶上留下潜像；显影洗掉曝光的胶（正性胶），刻蚀去掉露出的氮化钛，再去胶，剩下导线。')
      : tx('光只改变胶，不碰金属。这层先铺满铝、涂胶；光透过掩模在胶上留下潜像；显影洗掉曝光的胶（正性胶），刻蚀去掉露出的铝，再去胶，剩下导线。'),
  })[s]
  const layerNames: Record<BuildLayer, string> = {
    li1: tx('局部互连'), met1: tx('第一层金属'), met2: tx('第二层金属'), met3: tx('第三层金属'), met4: tx('第四层金属'), met5: tx('第五层金属'),
  }
  // What is happening to the whole field right now (the fronts carry their own tags while the slit sweeps).
  const phaseNames: Partial<Record<ScanPhase, string>> = {
    rise: FEED_KIND[layer] === 'contact' ? tx('接触孔已经做好') : tx('通孔已经做好'),
    deposit: layer === 'li1' ? tx('沉积：整片铺上氮化钛') : tx('沉积：整片铺上铝'),
    coat: tx('涂胶：旋转铺开一层光刻胶'),
    // Exposure happens under the slit; only the later steps follow behind it.
    sweep: bi('光缝下曝光；显影、刻蚀、去胶跟在后面', 'Exposed under the slit; developing, etching and stripping follow behind it'),
    card: tx('这一层做好了'),
    pull: tx('六层都做好了'),
    rewind: tx('从头再来一遍'),
  }
  const pad = DIE_PADS.find(([x0, y0]) => x0 > 500 && y0 > 480 && y0 < 600) ?? DIE_PADS[0]
  const allLabels: Label[] = shot === 'die' ? [
    { id: 'die-pad', at: [(pad[0] + pad[2]) / 2, (pad[1] + pad[3]) / 2, STACK.pad.z1], title: tx('焊盘'), note: tx('钝化层开窗，露出铝；引线焊在这里'), side: 'right', wide: [60, 46], narrow: [-120, 70], delay: 0.5 },
    { id: 'die-user', at: [-1155, 3300, STACK.met5.z1], title: keepTogether(tx('用户项目区 · 2.92 × 3.52 mm')), note: bi(...USER_NOTE), side: 'left', wide: [-90, -70], narrow: [-20, -90], delay: 1.2 },
    { id: 'die-mgmt', at: [-2100, 640, STACK.met5.z1], title: tx('管理区'), note: tx('一颗 RISC-V 管理处理器和它的存储'), side: 'left', wide: [-70, 60], narrow: [-30, 70], delay: 2.0 },
  ] : shot === 'corner' ? [
    // The opening: the chip alone for a few seconds, then two labels at most.
    { id: 'ring', at: [500, 140, STACK.met5.z1], title: tx('电源环 · 第五层金属'), note: keepTogether(bi('铝，厚 1.26 µm，最厚的一层；同样宽，电阻约是第一层金属的 1/4', 'Aluminum, 1.26 µm thick, the thickest level; at the same width about a quarter of metal 1’s resistance')), side: 'right', wide: [64, -84], narrow: [-30, -84], delay: 0.8,
      // Other points on the ring (met5, from taps on the corner view) and places beside them.
      alts: [{ at: [474, 215, STACK.met5.z1], offset: [-60, 130], side: 'left' }, { at: [500, 140, STACK.met5.z1], offset: [40, 150], side: 'right' }, { at: [500, 140, STACK.met5.z1], offset: [-90, 150], side: 'left' },
        { at: [560, 300, STACK.met5.z1], offset: [-70, 70], side: 'left' }, { at: [432, 122, STACK.met5.z1], offset: [-60, -90], side: 'left' }] },
    // Up and to the right of the pad, clear of the "Sailing The ICs" artwork beside it.
    { id: 'pad', at: [203.5, 64.6, STACK.pad.z1], title: tx('焊盘 · 裸露的铝'), note: tx('钝化层在这里开窗，引线焊在这里'), side: 'right', wide: [70, -64], narrow: [24, -60], delay: 2.0,
      alts: [{ at: [203.5, 64.6, STACK.pad.z1], offset: [60, 120], side: 'right' }] },
  ] : shot === 'cells' ? [
    // A clkbuf_16 in the housekeeping block; this finger is 0.150 µm across where it crosses active area.
    { id: 'gate', at: [288.51, 512.86, STACK.poly.z1], title: keepTogether(tx('多晶硅栅 · 栅长 0.15 µm')), note: keepTogether(bi('两条短线之间是栅长；长边 1.0 µm 是栅宽。SKY130 最短的晶体管就是 0.15 µm', 'The gate length is between the two ticks; the long side, 1.0 µm, is the width. SKY130’s shortest transistor is 0.15 µm')), side: 'left', wide: [-150, -40], narrow: [-26, 92], delay: 0.3,
      dim: { a: [288.435, 512.3, STACK.poly.z1], b: [288.585, 512.3, STACK.poly.z1] } },
    // Active area between two gate fingers, below a contact (GDS: diff 287.3–289.7 × 512.255–513.255).
    { id: 'active', at: [288.3, 512.32, SURFACE], title: tx('有源区'), note: tx('栅压在它上面的那一段就是晶体管'), side: 'right', wide: [150, 70], narrow: [40, 120], delay: 0.8 },
    { id: 'post', at: [288.725, 513.05, STACK.licon.z1], title: tx('接触孔'), note: tx('把晶体管接到上面的局部互连'), side: 'right', wide: [140, -90], narrow: [30, 150], delay: 1.2 },
    // The gold local interconnect across the cell (li1 at 288.44, 513.83 µm): the metals above it
    // are cut away in this framing, so the label says where they went.
    { id: 'li', at: [288.44, 513.83, STACK.li1.z1], title: bi('局部互连 li1 · 氮化钛', 'Local interconnect li1 · titanium nitride'), note: bi('上面五层铝导线在这里切开了，好看见下面', 'The five aluminum levels above are cut away here to show what is below'), side: 'right', wide: [150, -60], narrow: [20, -80], delay: 1.7,
      alts: [{ at: [286.94, 513.87, STACK.li1.z1], offset: [-20, 130], side: 'left' }, { at: [290.04, 514.23, STACK.li1.z1], offset: [-30, 120], side: 'left' }] },
  ] : [
    // Tags that ride with the slit: what has happened to the resist and the film at each distance behind it.
    { id: 'z-mask', zone: 0, lift: MASK.height + 0.6, at: [0, 0, 0], title: narrow ? bi('掩模：铬下面 = 将来的导线', 'Mask: under the chrome = wires') : bi('掩模（示意）：铬挡光的地方 = 将来的导线', 'Mask (illustrative): chrome blocks the light = future wires'), side: 'right', wide: [0, -18], narrow: [0, -18], delay: 0 },
    { id: 'z-expose', zone: 0, at: [0, 0, 0], title: tx('曝光'), side: 'right', wide: [0, -26], narrow: [0, -22], delay: 0 },
    { id: 'z-latent', zone: SCAN.fronts.develop / 2, at: [0, 0, 0], title: tx('潜像'), side: 'right', wide: [0, 0], narrow: [0, 0], delay: 0 },
    { id: 'z-develop', zone: (SCAN.fronts.develop + SCAN.fronts.etch) / 2, at: [0, 0, 0], title: tx('显影'), side: 'right', wide: [0, 0], narrow: [0, 0], delay: 0 },
    { id: 'z-etch', zone: (SCAN.fronts.etch + SCAN.fronts.strip) / 2, at: [0, 0, 0], title: tx('刻蚀'), side: 'right', wide: [0, 0], narrow: [0, 0], delay: 0 },
    { id: 'z-strip', zone: SCAN.fronts.strip + 7, at: [0, 0, 0], title: tx('去胶'), side: 'right', wide: [0, 0], narrow: [0, 0], delay: 0 },
  ]
  const labels = allLabels.map((l) => ({ ...l, offset: narrow ? l.narrow : l.wide }))
  // Keep anchor objects stable across renders so the scene can write to their DOM nodes.
  const anchorKey = labels.map((l) => `${l.id}:${l.offset.join(',')}`).join('|')
  const placer = useRef(new LabelPlacer())
  const spots = useRef(new Map<string, Spot[]>())
  if (anchors.current.map((a) => `${a.id}:${a.offset.join(',')}`).join('|') !== anchorKey) {
    anchors.current = labels.map((l) => ({ id: l.id, at: l.at, offset: l.offset, side: l.side, delay: l.delay, el: null, line: null, dot: null, dim: l.dim, dimEl: null, zone: l.zone, lift: l.lift }))
    // Where each label may go when its own place is covered (the gate keeps its dimension line beside it).
    spots.current = new Map(labels.filter((l) => l.zone === undefined && !l.dim).map((l) => [l.id, spotsFor({ at: l.at, offset: l.offset, side: l.side }, narrow ? [] : l.alts)]))
    placer.current.reset()
  }

  // Areas the labels must not cover: the shell's top bar, the title block, the readout, the bar,
  // the steps, the ruler (the card itself, not the column it is centred in).
  const [room, setRoom] = useState(700)
  const measure = useCallback(() => {
    const box = root.current?.getBoundingClientRect()
    if (!box) return
    // The shell's top bar: only where its brand and icons are (the middle stays free for labels).
    const zones: { x0: number; y0: number; x1: number; y1: number }[] = []
    for (const el of document.querySelectorAll('.experience-brand, .experience-header-icon, .locale-toggle')) {
      const r = el.getBoundingClientRect()
      if (r.width && r.height && r.top < 120) zones.push({ x0: r.left - box.left - 8, y0: 0, x1: r.right - box.left + 8, y1: r.bottom - box.top + 6 })
    }
    if (!zones.length) zones.push({ x0: 0, y0: 0, x1: box.width, y1: 64 })
    const card = ruler.current?.firstElementChild ?? null
    for (const el of [plaque.current, readout.current, bar.current, steps.current, card]) {
      if (!el) continue
      const r = el.getBoundingClientRect()
      if (r.width && r.height) zones.push({ x0: r.left - box.left, y0: r.top - box.top, x1: r.right - box.left, y1: r.bottom - box.top })
    }
    overlay.current.zones = zones
    // Height for the ruler between the top bar and the shot buttons.
    const next = Math.round(box.height - 76 - 96)
    setRoom((prev) => (Math.abs(prev - next) < 4 ? prev : next))
  }, [])
  useLayoutEffect(() => { measure() })
  useEffect(() => {
    const el = root.current
    if (!el) return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [measure])
  // Labels step to a clear place when a panel or another label covers theirs.
  const showLabelsNow = ready && labels.length > 0
  useEffect(() => {
    if (!showLabelsNow) return
    const timer = window.setInterval(() => placer.current.place(anchors.current, spots.current, overlay.current.zones, liveExag.current), 150)
    return () => window.clearInterval(timer)
  }, [showLabelsNow, anchorKey])

  // The tag for a tap: beside the point, on the side with room and clear of the text panels,
  // always on screen, above everything else (the ruler included).
  useLayoutEffect(() => {
    const el = pickBox.current, box = root.current?.getBoundingClientRect()
    if (!el || !pick || !box) return
    const w = el.offsetWidth, h = el.offsetHeight, gap = 16, edge = 10
    const zones = overlay.current.zones
    const clampY = (y: number) => Math.min(box.height - edge - h, Math.max(edge + 56, y))
    const clampX = (x: number) => Math.min(box.width - edge - w, Math.max(edge, x))
    const options: [string, number, number][] = [
      ['right', pick.x + gap, clampY(pick.y - h / 2)],
      ['left', pick.x - gap - w, clampY(pick.y - h / 2)],
      ['below', clampX(pick.x - w / 2), pick.y + gap],
      ['above', clampX(pick.x - w / 2), pick.y - gap - h],
    ]
    const fits = ([, x, y]: [string, number, number]) => x >= edge && x + w <= box.width - edge && y >= edge + 56 && y + h <= box.height - edge
    const clear = ([, x, y]: [string, number, number]) => !zones.some((z) => z.x0 < x + w + 4 && z.x1 > x - 4 && z.y0 < y + h + 4 && z.y1 > y - 4)
    const [side, x, y] = options.find((o) => fits(o) && clear(o)) ?? options.find(fits) ?? options[3]
    el.style.setProperty('--tx', `${x.toFixed(1)}px`)
    el.style.setProperty('--ty', `${y.toFixed(1)}px`)
    el.dataset.side = side
  }, [pick])

  const scanning = shot === 'scan'
  const summary = scanning ? `${tx('正在刻：')}${layerNames[layer]}` : titles[shot]
  // A paused scan shares the exact moment; a running one shares the level. The camera joins the
  // link when the share button is pressed (it moves without re-rendering this component).
  const shareView = useRef<{ shot: Shot; view: ViewOffset } | null>(null)
  const shared: ShareState = { a: 'stack', v: shot, l: layer }
  // Reduced motion starts still without anyone pausing it: that is not a moment to share.
  const paused = !playing && !(reduced && !userPlay)
  if (scanning && paused) { shared.t = Math.round(frozenAt * 100) / 100; shared.p = true }
  const withView = (state: ShareState, view: ViewOffset | null) => (view ? { ...state, ca: view.azimuth, ce: view.elevation, cz: view.zoom } : state)
  const sharedNow = withView(shared, shareView.current?.shot === shot ? shareView.current.view : null)
  useShareableState({ state: sharedNow, summary })
  const shareStore = useContext(ShareStateContext)
  const sharedRef = useRef(shared)
  sharedRef.current = shared
  const summaryRef = useRef(summary)
  summaryRef.current = summary
  useEffect(() => {
    // Capture phase: before the shell's own click handler builds the link. Switching the language
    // reloads the page from the address bar, so it gets the same state first: the shot, the level
    // and the camera survive the switch.
    const click = (e: MouseEvent) => {
      const target = e.target as Element | null
      const sharing = !!target?.closest?.('.experience-share-button')
      if (!sharing && !target?.closest?.('.locale-menu-item')) return
      const view = currentView()
      const kept = meaningfulOffset(view) ? { shot: shotRef.current, view } : null
      if (sharing) shareView.current = kept
      const packed = encodeShareState(withView(sharedRef.current, kept?.view ?? null))
      if (sharing && shareStore) shareStore.current = { packed, summary: summaryRef.current }
      // The address bar says the same, for whoever copies the link from there.
      try {
        const url = withShareState(window.location.href, packed)
        if (url !== window.location.href) window.history.replaceState(window.history.state, '', url)
      } catch { /* a sandboxed frame may refuse; the share card still has the link */ }
    }
    window.addEventListener('click', click, true)
    return () => window.removeEventListener('click', click, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shareStore])
  const shareFrame = useCallback(() => capture.current?.() ?? null, [])
  useShareCapture(shareFrame)

  const card = scanning && phase === 'card'
  const showLabels = showLabelsNow
  // The scale bar only once the live camera has taken over from the poster.
  const scale = ready
  // What the title block and the facts describe: the shot the camera is showing, which along the
  // zoom chain can be a neighbour before the next shot takes over.
  const near = onScreen.near
  const pressed = onScreen.flying ? shot : near
  // The facts under the scene. Phones show the first one and keep the rest in the sheet.
  const facts: string[] = near === 'die'
    ? [`${tx('竖直放大')} ×${exagLabel(exag)}${tx('（只放大切面）')}`, tx('颜色、芯片厚度是示意')]
    : near === 'corner'
    ? [`${tx('竖直放大')} ×${exagLabel(exag)}`, tx('铝、氮化钛用本色，深层偏青是示意')]
    : near === 'cells'
      // Not stretched, but not the cross-section either: the front end follows the extraction model.
      ? [`${tx('竖直')} ×${exagLabel(exag)}${exag < 1.05 ? bi('（不放大）', ' (not stretched)') : ''}`,
        bi(`前道按提取模型（open_pdks）画：接触孔画成 ${(STACK.licon.z1 - STACK.licon.z0).toFixed(2)} µm；剖面图从硅面量是 ${STACK.li1.z0.toFixed(3)} µm`, `Front end after the extraction model (open_pdks): contacts drawn ${(STACK.licon.z1 - STACK.licon.z0).toFixed(2)} µm; ${STACK.li1.z0.toFixed(3)} µm from the silicon in the cross-section`),
        tx('上面几层被逐层切开'), tx('颜色是示意，按教科书版图的习惯')]
      : [`${tx('竖直放大')} ×${exagLabel(exag)}`, tx('几步合成一扫：真实工艺每一步都对整片晶圆做完，才做下一步'),
        bi('以扫描式光刻机为例：真机里光缝不动，掩模和硅片朝相反方向移动；真掩模的图形大 4 倍，经镜头缩小', 'As in a scanner: the real slit stays still while the mask and the wafer move in opposite directions; the real mask is 4× larger, reduced through a lens'),
        bi('掩模、光缝不按比例；真光是紫外光', 'Mask and slit not to scale; the real light is ultraviolet'),
        tx('胶的颜色和潜像亮度是示意；层间绝缘没画')]
  // While a film is deposited, its line says why it is drawn see-through (in view, not folded away).
  const phaseNote = phase === 'deposit' ? bi('膜画成半透明，是为了看见下面', 'The film is drawn see-through to show what is under it') : null
  // The scan keeps its key caveat (every step is done to the whole wafer) in view on phones too.
  // On a medium window the readout keeps to one line (two in the scan) and folds the rest, so it
  // does not cover the middle of the picture where the labels point.
  const keep = near === 'scan' ? 2 : near === 'cells' && !tight ? 2 : 1
  const foldFacts = near === 'scan' || near === 'cells' || tight
  const shownFacts = facts.slice(0, keep), moreFacts = facts.slice(keep)
  const feedNote = FEED_KIND[layer] === 'contact'
    ? bi(`下面的接触孔 ${FEED_NAMES[layer]} 已做好：另一次光刻刻孔、填满金属`, `The ${FEED_NAMES[layer]} contacts below are already made: a separate lithography step etched and filled their holes.`)
    : bi(`下面的通孔 ${FEED_NAMES[layer]} 已做好：另一次光刻刻孔、填满金属`, `The ${FEED_NAMES[layer]} vias below are already made: a separate lithography step etched and filled their holes.`)
  // The ruler is always there outside the whole-die view: folded to a slim card on the corner and
  // in the close-up until opened (one click, remembered), open in the scan where it picks the level.
  const showRuler = shot !== 'die'
  const [rulerOpen, setRulerOpen] = useState(false)
  // On a medium window an open ruler folds again when the shot changes, so the next shot's labels have room.
  useEffect(() => { if (tight) setRulerOpen(false) }, [shot, tight])
  const rulerShown = scanning || rulerOpen
  const perUm = rulerScale(room)
  const pickText = pick ? {
    title: keepTogether(locale === 'en' && pick.en?.title ? pick.en.title : tx(pick.title)),
    note: pick.note ? keepTogether(locale === 'en' && pick.en?.note ? pick.en.note : tx(pick.note)) : null,
  } : null
  const shotName = (s: Shot, short: boolean) => locale === 'en'
    ? (s === 'die' ? (short ? 'Chip' : 'Whole chip') : s === 'corner' ? 'Corner' : s === 'cells' ? 'Cells' : 'Scan')
    : short
      ? (s === 'die' ? '整颗' : s === 'corner' ? '一角' : s === 'cells' ? '单元' : '扫描')
      : s === 'die' ? tx('整颗芯片') : s === 'corner' ? tx('芯片一角') : s === 'cells' ? tx('标准单元') : tx('扫描曝光')
  const lead = leadOf(near, narrow || tight), fullLead = leadOf(near, false)
  // On a phone the short lead shows in the opening until the first touch; the full one waits in the sheet.
  const folded = narrow && (infoOpen || !(shot === OPENING_SHOT && leadShown))
  const togglePlay = () => {
    interact()
    if (playing) setFrozenAt(progress.current)
    else if (reduced) setUserPlay(true)
    setPlaying((v) => !v)
  }
  return <div className="cz-stack" ref={root} data-shot={shot} data-near={near} data-ready={ready} data-layer={scanning ? layer : ''} data-card={card} data-folded={folded} data-sheet={narrow && infoOpen}>
    <div className="cz-stack-canvas" aria-label={tx('一颗真芯片的金属层立体堆叠，可拖动旋转、滚轮缩放、双击复位')}>
      <StackScene data={holdLayers ? null : data} shot={shot} playing={playing} reduced={reduced && !userPlay} startLayer={startLayer} startProgress={initialProgress} revision={revision}
        quality={compact ? 'mobile' : 'high'} anchors={anchors} overlay={overlay} rigApi={rigApi} capture={capture} focusGlow={focusGlow}
        debugPose={pose} dieTextures={dieTextures} onFrame={onFrame} onReady={onReady} onInteract={interact} onZoomPast={onZoomPast} onPicked={onPicked} />
    </div>
    <div className="cz-stack-vignette" aria-hidden="true" />
    {pick && pickText && <div key={pick.n} className="cz-stack-pick-layer" data-experience-overlay="true">
      <i className="cz-stack-pick-dot" aria-hidden="true" style={{ left: pick.x, top: pick.y }} />
      <div ref={pickBox} className="cz-stack-pick" role="status" style={{ '--tx': `${pick.x + 16}px`, '--ty': `${pick.y}px` } as CSSProperties}>
        <strong>{pickText.title}</strong>{pickText.note && <small>{pickText.note}</small>}
      </div>
    </div>}
    {!loadingGone && <div className="cz-stack-loading" role="status" data-poster={initialShot === OPENING_SHOT}>
      {initialShot === OPENING_SHOT && <picture>
        <source media="(max-width: 720px)" srcSet={POSTER.mobile} type="image/webp" />
        <source media="(min-width: 721px)" srcSet={POSTER.desktop} type="image/webp" />
        <img src={POSTER.master} alt="" decoding="async" />
      </picture>}
      <span>{failed
        ? <>{tx('版图加载失败')}<button type="button" onClick={() => setRetry((v) => v + 1)}>{tx('重新加载')}</button></>
        : tx('正在叠起真实版图')}</span>
    </div>}

    <header ref={plaque} className="cz-stack-plaque" data-experience-overlay="true" aria-live="polite">
      <span>{tx('真实版图')} · Caravel · SKY130{near === 'scan' ? ` · ${tx('合成工艺')}` : ''}</span>
      <strong key={near}>{titles[near]}</strong>
      <p key={`${near}-lead-${near === 'scan' ? material : ''}`}>{keepTogether(lead)}</p>
      {narrow && <button type="button" className="cz-stack-more" aria-expanded={infoOpen} onClick={() => { interact(); setInfoOpen((v) => !v); setLeadShown(false) }}>
        {infoOpen ? bi('收起说明', 'Hide notes') : bi('说明和标尺', 'Notes and ruler')}<CaretDown size={14} weight="bold" />
      </button>}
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
      <StackHint shot={initialShot} ready={ready} coarse={compact} />
      {scanning && <div className="cz-stack-layer" key={layer}>
        <span>{layerNames[layer]}</span><b>{LAYER_TAG[layer]}</b><em>{material} · {tx('厚度')} {thickness(layer).toFixed(layer === 'li1' ? 2 : 3).replace(/0$/, '')} µm</em>
        <small>{feedNote}</small>
        {phase && phaseNames[phase] && <i key={phase}>{phaseNames[phase]}</i>}
        {phaseNote && <span className="cz-stack-phase-note">{phaseNote}</span>}
      </div>}
      <div className="cz-stack-facts">
        {scale && <span className="cz-stack-scale"><i ref={(el) => { overlay.current.scaleBar = el }} /><b ref={(el) => { overlay.current.scaleText = el }}>{'\u00a0'}</b></span>}
        {shownFacts.map((f) => <span key={f}>{f}</span>)}
        {/* The scan's longer caveats fold away on a large screen too: two lines stay, the rest on request. */}
        {foldFacts && moreFacts.length > 0
          ? <details className="cz-stack-caveats"><summary>{bi('哪些是示意', 'What is illustrative')}</summary>{moreFacts.map((f) => <span key={f}>{f}</span>)}</details>
          : moreFacts.map((f) => <span key={f} className="cz-stack-more-fact">{f}</span>)}
      </div>
    </div>

    {showRuler && !narrow && <div ref={ruler} className="cz-stack-ruler" data-scan={scanning} data-open={rulerShown} data-experience-overlay="true">
      <StackRuler layer={scanning ? layer : null} onPick={scanning ? pickLayer : undefined} open={rulerShown} perUm={perUm} surface={shot === 'cells'}
        onToggle={scanning ? undefined : () => { interact(); setRulerOpen((v) => !v) }} />
    </div>}

    {narrow && infoOpen && <section className="cz-stack-sheet" data-experience-overlay="true" aria-label={bi('说明', 'Notes')}>
      <p>{keepTogether(fullLead)}</p>
      {scanning && <p className="cz-stack-sheet-note">{feedNote}</p>}
      <ul>{facts.map((f) => <li key={f}>{f}</li>)}</ul>
      {showRuler && <StackRuler compact layer={scanning ? layer : null} surface={shot === 'cells'} />}
    </section>}

    <nav ref={bar} className="cz-stack-bar" data-experience-overlay="true" aria-label={tx('镜头')}>
      <div className="cz-stack-shots" role="group">
        {SHOT_BUTTONS.map((s) => <button key={s} type="button" aria-pressed={pressed === s} aria-label={shotName(s, false)} title={s === 'die' ? bi('拉远，看整颗芯片', 'Zoom out to the whole chip') : undefined}
          data-next={nudge && s === NEXT_FROM_OPENING} onClick={() => choose(s)}>
          {s === 'die' && <MagnifyingGlassMinus className="cz-shot-icon" size={15} weight="bold" aria-hidden="true" />}
          <span className="cz-full">{shotName(s, false)}</span><span className="cz-short" aria-hidden="true">{shotName(s, true)}</span>
        </button>)}
      </div>
      <button type="button" className="cz-stack-icon" aria-label={playing ? tx('暂停动画') : tx('播放动画')} title={playing ? tx('暂停动画') : tx('播放动画')} onClick={togglePlay}>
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
    {scanning && narrow && <ol ref={steps} className="cz-stack-steps" data-experience-overlay="true" aria-label={tx('从下往上造导线')}>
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
