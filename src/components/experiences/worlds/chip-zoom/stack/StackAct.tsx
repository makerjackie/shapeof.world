import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Pause, Play } from '@phosphor-icons/react'
import type { ExperienceControls } from '~/components/ExperienceShell'
import { useShareableState } from '~/components/experiences/useShareableState'
import { useExperienceI18n } from '~/i18n/experience'
import type { ShareState } from '~/lib/share-state'
import { loadStack } from './czs'
import { exagLabel, POSES, SHOTS, type Shot, type ShotPose } from './shots'
import { BUILD_ORDER, STACK, thickness, type BuildLayer } from './sky130'
import { StackScene, type FrameInfo, type LabelAnchor, type StackData } from './StackScene'
import cornerUrl from './data/corner.czs?url'
import cellsUrl from './data/cells.czs?url'

const LAYER_TAG: Record<BuildLayer, string> = { li1: 'li1', met1: 'met1', met2: 'met2', met3: 'met3', met4: 'met4', met5: 'met5' }

/** Developer framing aid: ?czpose=x,y,z,distance,elevation,azimuth,fov,exag */
function debugPose(): ShotPose | null {
  if (typeof window === 'undefined') return null
  const raw = new URLSearchParams(window.location.search).get('czpose')
  const v = raw?.split(',').map(Number)
  if (!v || v.length < 8 || v.some((n) => !Number.isFinite(n))) return null
  return { target: [v[0], v[1], v[2]], distance: v[3], elevation: v[4], azimuth: v[5], fov: v[6], exag: v[7], swing: 0, period: 60 }
}

type Label = { id: string; at: [number, number, number]; title: string; note?: string; side: 'left' | 'right'; dx: number; dy: number }

export function StackAct({ controls, initialShot, initialLayer, initialProgress = 0, initialPaused = false, onJourney, onLogic }: {
  controls: ExperienceControls
  initialShot: Shot
  initialLayer: BuildLayer
  /** Scan progress 0–1 to start from (from a shared link). */
  initialProgress?: number
  initialPaused?: boolean
  onJourney: () => void
  onLogic: () => void
}) {
  const tx = useExperienceI18n()
  const [shot, setShot] = useState<Shot>(initialShot)
  const [startLayer, setStartLayer] = useState<BuildLayer>(initialLayer)
  const [data, setData] = useState<StackData | null>(null)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [ready, setReady] = useState(false)
  const [playing, setPlaying] = useState(!initialPaused)
  const progress = useRef(initialProgress)
  const [frozenAt, setFrozenAt] = useState(initialPaused ? initialProgress : 0)
  const [revision, setRevision] = useState(0)
  const [layer, setLayer] = useState<BuildLayer | null>(initialShot === 'scan' ? initialLayer : null)
  const [exag, setExag] = useState(POSES[initialShot].exag)
  const reduced = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const compact = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse) and (max-width: 820px)').matches, [])
  const pose = useMemo(debugPose, [])
  const anchors = useRef<LabelAnchor[]>([])

  useEffect(() => {
    const abort = new AbortController()
    setFailed(false)
    Promise.all([loadStack(cornerUrl, abort.signal), loadStack(cellsUrl, abort.signal)])
      .then(([corner, cells]) => { if (!abort.signal.aborted) setData({ corner, cells }) })
      .catch(() => { if (!abort.signal.aborted) setFailed(true) })
    return () => abort.abort()
  }, [retry])

  const onFrame = useCallback((info: FrameInfo) => {
    progress.current = info.sweep
    setLayer((prev) => (prev === info.layer ? prev : info.layer))
    const rounded = Math.round(info.exag * 10) / 10
    setExag((prev) => (Math.abs(prev - rounded) < 0.05 ? prev : rounded))
  }, [])
  const interact = useCallback(() => controls.registerInteraction(), [controls])
  const choose = (next: Shot) => {
    interact()
    if (next === 'scan' && shot !== 'scan') setStartLayer('met3')
    setShot(next)
  }

  const titles: Record<Shot, string> = {
    corner: tx('一颗真芯片的一角'),
    cells: tx('钻进标准单元'),
    scan: tx('光扫过，一层长出来'),
  }
  const leads: Record<Shot, string> = {
    corner: tx('Caravel 芯片的右下角：焊盘、电源环和一块管理逻辑。六层导线按 SKY130 工艺的真实厚度叠起来。'),
    cells: tx('最底下是多晶硅栅和有源区。金色的局部互连和第一层金属，把晶体管连成门电路。'),
    scan: tx('扫描曝光：光缝扫过的地方印上这一层的图形，下一层的通孔先冒上来，导线再盖上去。'),
  }
  const layerNames: Record<BuildLayer, string> = {
    li1: tx('局部互连'), met1: tx('第一层金属'), met2: tx('第二层金属'), met3: tx('第三层金属'), met4: tx('第四层金属'), met5: tx('第五层金属'),
  }
  const allLabels: Label[] = shot === 'corner' ? [
    { id: 'pad', at: [212, 64, STACK.pad.z1], title: tx('焊盘'), note: tx('引线焊在这里，信号进出芯片'), side: 'right', dx: 60, dy: -78 },
    { id: 'ring', at: [500, 150, STACK.met5.z1], title: tx('第五层金属 · 电源环'), note: tx('厚 1.26 µm，最厚的一层'), side: 'right', dx: 70, dy: -92 },
    // housekeeping: 32,987 standard-cell instances, 7,624 of them logic (not fill, decap, tap or diode).
    { id: 'logic', at: [260, 560, STACK.met3.z1], title: tx('管理逻辑'), note: tx('约 7,600 个逻辑单元'), side: 'left', dx: -80, dy: -70 },
  ] : shot === 'cells' ? [
    // A clkbuf_16 in the housekeeping block: six poly fingers, each 0.150 µm across in the GDS.
    { id: 'poly', at: [290.23, 514.3, STACK.poly.z1], title: tx('多晶硅栅'), note: tx('栅长 0.15 µm'), side: 'left', dx: -110, dy: 90 },
    { id: 'post', at: [289.555, 515.21, STACK.licon.z1], title: tx('接触孔像柱子'), note: tx('把晶体管接到上面的导线'), side: 'right', dx: 120, dy: -110 },
  ] : []
  // Phones: fewer labels, pointing down and away from the title.
  const labels = compact
    ? allLabels.filter((l) => l.id !== 'logic').map((l) => ({ ...l, dx: l.side === 'left' ? -14 : 14, dy: 60, side: l.id === 'ring' ? 'left' as const : l.side, ...(l.id === 'ring' ? { dx: -14 } : {}) }))
    : allLabels
  // Keep anchor objects stable across renders so the scene can write to their DOM nodes.
  if (anchors.current.map((a) => a.id).join() !== labels.map((l) => l.id).join()) {
    anchors.current = labels.map((l) => ({ id: l.id, at: l.at, offset: [l.dx, l.dy], el: null, line: null, dot: null }))
  }

  const scanLayer = shot === 'scan' ? (layer ?? startLayer) : null
  const summary = shot === 'scan' && scanLayer
    ? `${tx('正在长出：')}${layerNames[scanLayer]}`
    : titles[shot]
  // A paused scan shares the exact moment; a running one shares the layer.
  const shared: ShareState = { a: 'stack', v: shot, l: shot === 'scan' ? (scanLayer ?? startLayer) : startLayer }
  if (shot === 'scan' && !playing) { shared.t = Math.round(frozenAt * 100) / 100; shared.p = true }
  useShareableState({ state: shared, summary })

  const showLabels = ready && labels.length > 0
  return <div className="cz-stack" data-shot={shot} data-ready={ready} data-layer={scanLayer ?? ''}>
    <div className="cz-stack-canvas" aria-label={tx('一颗真芯片的金属层立体堆叠，可拖动旋转、滚轮缩放')}>
      <StackScene data={data} shot={shot} playing={playing} reduced={reduced} startLayer={startLayer} startProgress={initialProgress} revision={revision}
        quality={compact ? 'mobile' : 'high'} anchors={anchors} debugPose={pose} onFrame={onFrame} onReady={() => setReady(true)} onInteract={interact} />
    </div>
    <div className="cz-stack-vignette" aria-hidden="true" />
    {!ready && <div className="cz-stack-loading" role="status">{failed
      ? <>{tx('版图加载失败')}<button type="button" onClick={() => setRetry((v) => v + 1)}>{tx('重新加载')}</button></>
      : tx('正在叠起真实版图')}</div>}

    <header className="cz-stack-plaque" data-experience-overlay="true" aria-live="polite">
      <span>{tx('真实版图')} · Caravel · SKY130</span>
      <strong key={shot}>{titles[shot]}</strong>
      <p key={`${shot}-lead`}>{leads[shot]}</p>
    </header>

    {showLabels && <div className="cz-stack-labels" data-experience-overlay="true" aria-hidden="true">
      <svg>{labels.map((l, i) => <g key={l.id}>
        <line ref={(el) => { if (anchors.current[i]) anchors.current[i].line = el }} x1="0" y1="0" x2="0" y2="0" />
        <circle ref={(el) => { if (anchors.current[i]) anchors.current[i].dot = el }} r="2.5" cx="0" cy="0" />
      </g>)}</svg>
      {labels.map((l, i) => <div key={l.id} className={`cz-stack-label is-${l.side}`} style={{ '--dx': `${l.dx}px`, '--dy': `${l.dy}px` } as CSSProperties}
        ref={(el) => { if (anchors.current[i]) anchors.current[i].el = el }}>
        <strong>{l.title}</strong>{l.note && <small>{l.note}</small>}
      </div>)}
    </div>}

    <div className="cz-stack-readout" data-experience-overlay="true">
      {scanLayer && <div className="cz-stack-layer">
        <b>{LAYER_TAG[scanLayer]}</b><span>{layerNames[scanLayer]}</span><em>{tx('厚度')} {thickness(scanLayer).toFixed(scanLayer === 'li1' ? 2 : 3).replace(/0$/, '')} µm</em>
      </div>}
      <div className="cz-stack-facts">
        <span>{tx('竖直放大')} ×{exagLabel(exag)}</span>
        <span>{tx('颜色是示意')}</span>
        {shot === 'scan' && <span>{tx('曝光、显影、刻蚀、沉积合成一扫')}</span>}
      </div>
    </div>

    <nav className="cz-stack-bar" data-experience-overlay="true" aria-label={tx('镜头')}>
      <div className="cz-stack-shots" role="group">
        {SHOTS.map((s) => <button key={s} type="button" aria-pressed={shot === s} onClick={() => choose(s)}>
          {s === 'corner' ? tx('芯片一角') : s === 'cells' ? tx('标准单元') : tx('扫描曝光')}
        </button>)}
      </div>
      <button type="button" className="cz-stack-icon" aria-label={playing ? tx('暂停动画') : tx('播放动画')} onClick={() => { interact(); if (playing) setFrozenAt(progress.current); setPlaying((v) => !v) }}>
        {playing ? <Pause size={16} weight="fill" /> : <Play size={16} weight="fill" />}
      </button>
      <span className="cz-stack-sep" aria-hidden="true" />
      <button type="button" className="cz-stack-link" onClick={() => { interact(); onJourney() }}>{tx('从手机到原子')}</button>
      <button type="button" className="cz-stack-link" onClick={() => { interact(); onLogic() }}>{tx('算一次加法')}</button>
    </nav>
    {shot === 'scan' && <ol className="cz-stack-steps" data-experience-overlay="true" aria-label={tx('从下往上造导线')}>
      {BUILD_ORDER.map((id) => <li key={id} data-on={scanLayer === id} data-done={scanLayer ? BUILD_ORDER.indexOf(id) < BUILD_ORDER.indexOf(scanLayer) : false}>
        <button type="button" onClick={() => { interact(); setStartLayer(id); setRevision((v) => v + 1) }}>{LAYER_TAG[id]}</button>
      </li>)}
    </ol>}
  </div>
}
