/**
 * The R3F canvas. Rendering is taken over by one useFrame(cb, 1): step the input, build the
 * engine frame (doubles), hand it to ScaleRenderer. No React state changes per frame; the
 * HUD is fed at ~8 Hz through `onHud`.
 */
import { memo, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Vector2 } from 'three'
import { isWorldPaused } from '~/lib/world-playback'
import { cameraAt } from '../engine/camera'
import { buildFrame, type Frame } from '../engine/frame'
import { autopilotAt, buildAutopilot, type AutopilotKey } from '../engine/input'
import { frameLabel } from '../engine/label'
import { createSpikeGraph, SPIKE_FOV_Y, SPIKE_VIEW_FRAME } from '../engine/spike-graph'
import { PERSON_S, TOUR, TOUR_SPEED, type Controller } from '../controller'
import { spikeRegistry } from './registry'
import { ScaleRenderer, type ProbeReading, type SinkState } from './renderer'
import { opaqueLayerOf } from './sink'
import { LabelLayer, placeLabels } from './world-labels'

export type DebugMode = 'none' | 'naive' | 'bigmesh' | 'k'

export interface Hud {
  s: number
  yaw: number
  pitch: number
  level: string
  anchor: string
  playing: boolean
  slices: number
  draws: number
  overLimit: { id: string; kEff: number }[]
  sink: SinkState
  calls: number
  triangles: number
}

export interface SpikeCanvasProps {
  controller: Controller
  debug: DebugMode
  probe: boolean
  rings: boolean
  mobile: boolean
  /** Upper bound of the canvas pixel ratio (default 1.5 desktop, 1.25 phone; captures may raise it). */
  maxDpr?: number
  /** In-world labels go into this layer (absent or null: no labels). */
  labels?: { current: HTMLDivElement | null }
  locale?: string
  onHud: (hud: Hud) => void
  captureRef: { current: (() => string | null) | null }
}

interface FrameStat {
  t: number
  s: number
  calls: number
  triangles: number
  slices: number
}

interface ProbeApi {
  ready: boolean
  frames: number
  setS(s: number, yaw?: number, pitch?: number): void
  autopilot(keys: AutopilotKey[], speed?: number): void
  stop(): void
  playing(): boolean
  state(): Record<string, unknown>
  measure(on: boolean): void
  takeSamples(): { frame: number; s: number; probes: ProbeReading[] }[]
  record(on: boolean): void
  takeFrames(): FrameStat[]
  /** The default tour from the person, as the controller plays it: segment ends (s) and s at time t. */
  tour(speed?: number): { duration: number; segments: { from: number; to: number; t0: number; moveT: number; dwell: number }[] }
  tourAt(t: number, speed?: number): number
  /** Play the default tour from wherever the view is (as the 自动缩放 button does). */
  playTour(speed?: number): void
}

declare global {
  interface Window {
    __scaleProbe?: ProbeApi
  }
}

function Driver(p: SpikeCanvasProps) {
  const gl = useThree((st) => st.gl)
  const graph = useMemo(() => createSpikeGraph(), [])
  const shared = useMemo(() => ({ invU: { value: 1 }, rings: { value: p.rings ? 1 : 0 }, bigmesh: { value: p.debug === 'bigmesh' ? 1 : 0 }, pxScale: { value: 1 } }), [])
  const renderer = useMemo(() => new ScaleRenderer(gl, graph, spikeRegistry(graph, shared), shared.pxScale), [gl, graph, shared])
  useEffect(() => () => renderer.dispose(), [renderer])
  const size = useMemo(() => new Vector2(), [])
  const hudAt = useRef(0)
  const live = useRef({ measure: false, record: false, samples: [] as { frame: number; s: number; probes: ProbeReading[] }[], frames: [] as FrameStat[], count: 0, last: null as Frame | null })
  const props = useRef(p)
  props.current = p
  const labelLayer = useRef<LabelLayer | null>(null)
  useEffect(() => () => labelLayer.current?.dispose(), [])

  const draw = (dt: number) => {
    const c = props.current.controller
    const { s, yaw, pitch } = c.step(dt)
    gl.getDrawingBufferSize(size)
    const dpr = gl.getPixelRatio()
    shared.pxScale.value = dpr
    shared.invU.value = 10 ** -s
    shared.rings.value = props.current.rings ? 1 : 0
    const vp = { width: size.x, height: size.y, fovY: SPIKE_FOV_Y }
    const cam = cameraAt(graph, s, yaw, pitch)
    const debug = props.current.debug
    let frame: Frame | null = null
    if (debug === 'naive') renderer.renderNaive(cam, SPIKE_VIEW_FRAME, vp)
    else {
      // Over-limit nodes are always drawn; dbg:k tints them (red over the limit).
      frame = buildFrame(graph, cam, vp, { viewFrame: SPIKE_VIEW_FRAME, force: debug === 'bigmesh' ? ['earth'] : undefined })
      renderer.render(frame, vp, { dbgK: debug === 'k' || debug === 'bigmesh', probes: props.current.probe && live.current.measure, measure: live.current.measure, dpr, cssHeight: size.y / dpr })
    }
    const layerEl = props.current.labels?.current ?? null
    if (frame && layerEl) {
      if (!labelLayer.current) labelLayer.current = new LabelLayer(graph, layerEl)
      labelLayer.current.update(placeLabels(graph, frame, vp, dpr, opaqueLayerOf(renderer.sink)), props.current.locale ?? 'zh')
    }
    const L = live.current
    L.count++
    L.last = frame
    if (L.measure && props.current.probe) L.samples.push({ frame: L.count, s, probes: renderer.probeReadings })
    if (L.record) L.frames.push({ t: performance.now(), s, calls: renderer.stats.calls, triangles: renderer.stats.triangles, slices: frame?.slices.length ?? 1 })
    const now = performance.now()
    if (now - hudAt.current > 120) {
      hudAt.current = now
      props.current.onHud({
        s,
        yaw,
        pitch,
        level: frame
          ? frameLabel(graph, vp, {
              view: frame.view,
              drawn: new Set([...frame.draws.values(), ...frame.sky].map((d) => d.id)),
              opaqueLayer: opaqueLayerOf(renderer.sink),
            })
          : graph.root,
        anchor: cam.anchor,
        playing: c.playing,
        slices: frame?.slices.length ?? 1,
        draws: frame ? frame.draws.size : 0,
        overLimit: frame?.overLimit ?? [],
        sink: renderer.sink,
        calls: renderer.stats.calls,
        triangles: renderer.stats.triangles,
      })
    }
  }

  useFrame((_, delta) => {
    if (isWorldPaused()) return
    draw(Math.min(delta, 0.1))
  }, 1)

  useEffect(() => {
    p.captureRef.current = () => {
      draw(0)
      try {
        return gl.domElement.toDataURL('image/jpeg', 0.86)
      } catch {
        return null
      }
    }
    return () => {
      p.captureRef.current = null
    }
  })

  useEffect(() => {
    if (!p.probe) return
    const L = live.current
    const api: ProbeApi = {
      ready: true,
      get frames() {
        return L.count
      },
      setS: (s, yaw = 0, pitch = 0) => props.current.controller.set(s, yaw, pitch),
      autopilot: (keys, speed = 0.8) => props.current.controller.play(keys, speed),
      stop: () => props.current.controller.stop(),
      playing: () => props.current.controller.playing,
      state: () => ({
        s: props.current.controller.s,
        anchor: L.last?.anchor,
        slices: L.last?.slices.map((sl) => ({ near: sl.near, far: sl.far, keys: sl.keys.length })),
        draws: L.last ? [...L.last.draws.values()].map((d) => ({ key: d.key, rep: d.rep, kEff: Math.round(d.kEff), px: Math.round(Math.min(d.px, 1e6)) })) : [],
        overLimit: L.last?.overLimit,
        sink: renderer.sink,
        stats: renderer.stats,
        width: gl.domElement.width,
        height: gl.domElement.height,
        dpr: gl.getPixelRatio(),
      }),
      measure: (on) => {
        L.measure = on
        L.samples = []
      },
      takeSamples: () => {
        const out = L.samples
        L.samples = []
        return out
      },
      record: (on) => {
        L.record = on
        L.frames = []
      },
      takeFrames: () => {
        const out = L.frames
        L.frames = []
        return out
      },
      tour: (speed = TOUR_SPEED) => {
        const plan = buildAutopilot(PERSON_S, TOUR, speed)
        return { duration: plan.duration, segments: plan.segments }
      },
      tourAt: (t, speed = TOUR_SPEED) => autopilotAt(buildAutopilot(PERSON_S, TOUR, speed), t).s,
      playTour: (speed = TOUR_SPEED) => props.current.controller.play(TOUR, speed),
    }
    window.__scaleProbe = api
    return () => {
      if (window.__scaleProbe === api) delete window.__scaleProbe
    }
  }, [p.probe])
  return null
}

export const SpikeCanvas = memo(function SpikeCanvas(p: SpikeCanvasProps) {
  const naive = p.debug === 'naive'
  return (
    <Canvas
      key={naive ? 'naive' : 'main'}
      flat
      dpr={[1, p.maxDpr ?? (p.mobile ? 1.25 : 1.5)]}
      gl={{ antialias: true, alpha: false, powerPreference: 'high-performance', logarithmicDepthBuffer: naive }}
      style={{ position: 'absolute', inset: 0 }}
    >
      <Driver {...p} />
    </Canvas>
  )
})
