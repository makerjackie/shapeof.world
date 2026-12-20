/**
 * Draws one engine `Frame` with three.js (c0-rendering.md §2.3).
 *
 * - Flat scenes, one top-level Object3D per drawn item, `matrix = draw.matrix` verbatim
 *   (matrixAutoUpdate off). The camera stays at the identity, so three's modelViewMatrix
 *   equals the engine's matrix exactly; only the projection changes per slice.
 * - Sky first (no depth), then each slice far → near with its own near/far after a depth clear.
 * - Focus sink (the only way "inside", sink.ts): the tissue in a slice is split by planes
 *   clip plane parallel to the skin, just above the nucleus. Each layer is drawn into its own
 *   multisampled target, blurred by its own circle of confusion (a downsampled pyramid plus a
 *   separable Gaussian at the coarsest useful level, so blurs of hundreds of px stay smooth)
 *   and composited: lower layer, then the upper layer with its opacity. A layer whose blur is
 *   < 0.3 px is drawn straight to the screen.
 * - Visuals may register a per-frame `update` (size-driven weights, weights.ts).
 * - Probes (probe:1): up to eight 4-px quads drawn with the matrix of a real draw at a vertex
 *   in that draw's local units, read back with readPixels to measure the GPU's error. The
 *   candidates are ranked by their float32-emulated error, so the probes sit where an error
 *   would be largest (a positive control, dbg:bigmesh, must therefore show its error).
 * - dbg:naive: a conventional absolute-metre scene with logarithmic depth, for comparison.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  HalfFloatType,
  Matrix4,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OrthographicCamera,
  PerspectiveCamera,
  Plane,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type Object3D,
  type WebGLRenderer,
} from 'three'
import type { CameraState } from '../engine/camera'
import { viewOf } from '../engine/camera'
import { perspectiveElements, type Frame, type FrameDraw } from '../engine/frame'
import { gpuScreen, toF32 } from '../engine/gpu-emulation'
import { mat3Mul, mat3MulVec, type Mat3, type Vec3 } from '../engine/math'
import { probesForDraw } from '../engine/probes'
import { nodeTransform, type View } from '../engine/relative'
import { getNode, type NodeId, type ScaleGraph } from '../engine/scale-graph'
import { selectVisible, focalLengthPx, K_MAX, projectedRadiusPx, type Viewport } from '../engine/visibility'
import { SINK, sinkFor, type SinkState } from './sink'
import { SUN_ENU, SUN_ENU_FRAME } from '../engine/sun'
import type { FrameContext, ObjectState, VisualContext, VisualFactory, VisualInstance } from './visual-types'

export type { SinkState }

const BG_COOL = new Color(0x07090b)
/** Below the chromatin (s < −8.5 → −10) the empty ground is a warm near-black, not the cold sky
 * (the micro scenes keep their warmth down to the nucleus, C1 review). */
const BG_WARM = new Color(0x2e211b)
const BG = new Color(0x07090b)
export function bgAt(s: number, out: Color = new Color()): Color {
  const t = Math.min(1, Math.max(0, (s + 8.5) / -1.5))
  return out.copy(BG_COOL).lerp(BG_WARM, t * t * (3 - 2 * t))
}

interface Entry {
  inst: VisualInstance
  drawKey: string
  lastFrame: number
  state: ObjectState
  tissue: boolean
  draw: FrameDraw
}

export interface ProbeReading {
  key: string
  colour: number
  /** Predicted window position (device px, y down). */
  pred: [number, number]
  meas: [number, number] | null
  err: number | null
  /** float32-emulated error at this probe (px): what the GPU should show. */
  emu: number
  kEff: number
}

export interface RenderOptions {
  dbgK: boolean
  probes: boolean
  measure: boolean
  dpr: number
  cssHeight: number
}

const PROBE_COLOURS = [0xff0000, 0x00ff00, 0x0000ff, 0xffff00, 0xff00ff, 0x00ffff, 0xff0000, 0x00ff00]

const PROBE_VERT = /* glsl */ `
attribute vec2 aCorner;
uniform vec2 uViewport;
uniform float uSizePx;
void main() {
  vec4 clip = projectionMatrix * (modelViewMatrix * vec4(position, 1.0));
  gl_Position = clip + vec4(aCorner * uSizePx * 2.0 / uViewport * clip.w, 0.0, 0.0);
}
`
const PROBE_FRAG = /* glsl */ `
uniform vec3 uColor;
void main() { gl_FragColor = vec4(uColor, 1.0); }
`

const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`
/** 2× downsample: four bilinear taps at ±0.5 source texel (a 4×4 tent), premultiplied rgba. */
const DOWN_FRAG = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec2 o = uTexel * 0.5;
  gl_FragColor = 0.25 * (texture2D(tMap, vUv + vec2(-o.x, -o.y)) + texture2D(tMap, vUv + vec2(o.x, -o.y)) + texture2D(tMap, vUv + vec2(-o.x, o.y)) + texture2D(tMap, vUv + vec2(o.x, o.y)));
}
`
const BLUR_FRAG = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uDir;
uniform float uSigma;
varying vec2 vUv;
void main() {
  float step = max(1.0, uSigma * 3.0 / 7.0);
  vec4 acc = vec4(0.0);
  float wsum = 0.0;
  for (int i = -7; i <= 7; i++) {
    float x = float(i) * step;
    float w = exp(-0.5 * x * x / (uSigma * uSigma));
    acc += texture2D(tMap, vUv + uDir * x) * w;
    wsum += w;
  }
  gl_FragColor = acc / wsum;
}
`
const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D tMap;
uniform float uAlpha;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(tMap, vUv);
  vec3 rgb = c.a > 1e-4 ? c.rgb / c.a : vec3(0.0);
  gl_FragColor = vec4(rgb, 1.0);
  #include <colorspace_fragment>
  float a = c.a * uAlpha;
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}
`

export class ScaleRenderer {
  readonly scene = new Scene()
  readonly sky = new Scene()
  private readonly probeScene = new Scene()
  private readonly quadScene = new Scene()
  private readonly camera = new PerspectiveCamera()
  private readonly quadCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private readonly pool = new Map<string, Entry>()
  private frameNo = 0
  private rtUpper: WebGLRenderTarget | null = null
  /** Per pyramid level l (size w>>l × h>>l): downsampled copy, and two blur ping-pong targets. */
  private pyramid: { down: WebGLRenderTarget; a: WebGLRenderTarget; b: WebGLRenderTarget }[] = []
  private readonly quad: Mesh
  private readonly downMat: ShaderMaterial
  private readonly blurMat: ShaderMaterial
  private readonly compMat: ShaderMaterial
  private readonly probeMeshes: Mesh[] = []
  readonly ctx: VisualContext
  sink: SinkState = { active: false, layers: [], top: 0, bottom: 0, focalHeightM: 0 }
  /** Cut planes, top to bottom: keepBelow[i] keeps what is under split i, keepAbove[i] what is over it. */
  private readonly keepBelow = SINK.splitHeightM.map(() => new Plane())
  private readonly keepAbove = SINK.splitHeightM.map(() => new Plane())
  private underGround: Set<NodeId> | null = null
  probeReadings: ProbeReading[] = []
  stats = { calls: 0, triangles: 0 }

  constructor(
    private readonly gl: WebGLRenderer,
    private readonly graph: ScaleGraph,
    private readonly registry: Record<NodeId, VisualFactory>,
    pxScale: { value: number },
  ) {
    this.ctx = { graph, pxScale }
    for (const s of [this.scene, this.sky, this.probeScene, this.quadScene]) s.matrixWorldAutoUpdate = true
    const c = this.camera
    c.matrixAutoUpdate = false
    c.matrixWorldAutoUpdate = false
    c.matrixWorld.identity()
    c.matrixWorldInverse.identity()
    const tri = new BufferGeometry()
    tri.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.downMat = new ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader: DOWN_FRAG,
      uniforms: { tMap: { value: null }, uTexel: { value: new Vector2() } },
      depthTest: false,
      depthWrite: false,
    })
    this.blurMat = new ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader: BLUR_FRAG,
      uniforms: { tMap: { value: null }, uDir: { value: new Vector2() }, uSigma: { value: 1 } },
      depthTest: false,
      depthWrite: false,
    })
    this.compMat = new ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: { tMap: { value: null }, uAlpha: { value: 1 } },
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendSrcAlpha: OneFactor,
      blendDstAlpha: OneMinusSrcAlphaFactor,
    })
    this.quad = new Mesh(tri, this.blurMat)
    this.quad.frustumCulled = false
    this.quadScene.add(this.quad)
    for (let i = 0; i < 8; i++) {
      const g = new BufferGeometry()
      g.setAttribute('position', new BufferAttribute(new Float32Array(12), 3))
      g.setAttribute('aCorner', new BufferAttribute(new Float32Array([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5]), 2))
      g.setIndex([0, 1, 2, 0, 2, 3])
      const m = new ShaderMaterial({
        vertexShader: PROBE_VERT,
        fragmentShader: PROBE_FRAG,
        uniforms: { uColor: { value: new Color(PROBE_COLOURS[i]) }, uViewport: { value: new Vector2(1, 1) }, uSizePx: { value: 4 } },
        depthTest: false,
        depthWrite: false,
      })
      m.toneMapped = false
      const mesh = new Mesh(g, m)
      mesh.matrixAutoUpdate = false
      mesh.frustumCulled = false
      mesh.visible = false
      this.probeMeshes.push(mesh)
      this.probeScene.add(mesh)
    }
  }

  dispose() {
    for (const e of this.pool.values()) this.drop(e)
    this.pool.clear()
    this.disposeTargets()
    this.downMat.dispose()
    this.blurMat.dispose()
    this.compMat.dispose()
  }

  private disposeTargets() {
    this.rtUpper?.dispose()
    for (const l of this.pyramid) {
      l.down.dispose()
      l.a.dispose()
      l.b.dispose()
    }
    this.pyramid = []
  }

  private drop(e: Entry) {
    e.inst.object.removeFromParent()
    e.inst.dispose?.()
  }

  /** Get or build the object for a draw; refresh its matrix and per-object state. */
  private acquire(draw: FrameDraw, prefix: string, sky: boolean): Entry | null {
    const key = `${prefix}${draw.key}|${draw.rep}`
    let e = this.pool.get(key)
    if (!e) {
      const factory = this.registry[draw.id]
      if (!factory) return null
      const inst = factory(draw, this.ctx)
      if (!inst) return null
      const state: ObjectState = { sunDir: [0, 0, 1], dbg: [0, 0, 0, 0] }
      const root = inst.object
      root.matrixAutoUpdate = false
      root.traverse((o: Object3D) => {
        o.frustumCulled = false
        const r = o as Object3D & { material?: ShaderMaterial }
        if (r.material && (r.material as ShaderMaterial).isShaderMaterial) {
          o.onBeforeRender = (_r, _s, _c, _g, material) => {
            const m = material as ShaderMaterial
            const u = m.uniforms
            if (u.uSunDir) (u.uSunDir.value as Vector3).set(state.sunDir[0], state.sunDir[1], state.sunDir[2])
            if (u.uDbg) u.uDbg.value.set(state.dbg[0], state.dbg[1], state.dbg[2], state.dbg[3])
            m.uniformsNeedUpdate = true
          }
        }
      })
      ;(sky ? this.sky : this.scene).add(root)
      e = { inst, drawKey: draw.key, lastFrame: this.frameNo, state, tissue: !!inst.tissue, draw }
      this.pool.set(key, e)
    }
    e.lastFrame = this.frameNo
    e.draw = draw
    const root = e.inst.object
    root.matrix.fromArray(draw.matrix)
    root.matrixWorldNeedsUpdate = true
    root.visible = false
    return e
  }

  private evict() {
    for (const [k, e] of this.pool) {
      if (this.frameNo - e.lastFrame > 90) {
        this.drop(e)
        this.pool.delete(k)
      }
    }
  }

  private setProjection(p: readonly number[]) {
    this.camera.projectionMatrix.fromArray(p)
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert()
  }

  private ensureTargets(w: number, h: number) {
    if (this.rtUpper && this.rtUpper.width === w && this.rtUpper.height === h) return
    this.disposeTargets()
    this.rtUpper = new WebGLRenderTarget(w, h, { type: HalfFloatType, samples: 4 })
    for (let l = 0; l < 9; l++) {
      const lw = Math.max(1, w >> l)
      const lh = Math.max(1, h >> l)
      const mk = () => new WebGLRenderTarget(lw, lh, { type: HalfFloatType, depthBuffer: false })
      this.pyramid.push({ down: mk(), a: mk(), b: mk() })
    }
  }

  private pass(mat: ShaderMaterial, target: WebGLRenderTarget) {
    this.quad.material = mat
    this.gl.setRenderTarget(target)
    this.gl.render(this.quadScene, this.quadCamera)
  }

  /**
   * Gaussian blur of a premultiplied texture by sigma (device px). Coarse blurs run on a
   * downsampled level (each 2× step adds ~σ 0.5·2^l of its own, subtracted from the request)
   * with ≤ 4 texels of Gaussian there, then are upsampled bilinearly by the composite.
   */
  private blur(src: WebGLRenderTarget, sigma: number): WebGLRenderTarget['texture'] {
    if (sigma < 0.3) return src.texture
    const L = Math.min(this.pyramid.length - 1, Math.max(0, Math.ceil(Math.log2(sigma / 4))))
    let tex = src.texture
    let w = src.width
    let h = src.height
    for (let l = 1; l <= L; l++) {
      this.downMat.uniforms.tMap.value = tex
      this.downMat.uniforms.uTexel.value.set(1 / w, 1 / h)
      const t = this.pyramid[l].down
      this.pass(this.downMat, t)
      tex = t.texture
      w = t.width
      h = t.height
    }
    const pre2 = L > 0 ? 0.25 * 4 ** L : 0
    const sigmaL = Math.sqrt(Math.max(sigma * sigma - pre2, 0.09)) / 2 ** L
    const lv = this.pyramid[L]
    this.blurMat.uniforms.uSigma.value = Math.max(0.3, sigmaL)
    this.blurMat.uniforms.tMap.value = tex
    this.blurMat.uniforms.uDir.value.set(1 / w, 0)
    this.pass(this.blurMat, lv.a)
    this.blurMat.uniforms.tMap.value = lv.a.texture
    this.blurMat.uniforms.uDir.value.set(0, 1 / h)
    this.pass(this.blurMat, lv.b)
    return lv.b.texture
  }

  /** Draw the shown entries into `rt` (cleared transparent), blur, composite premultiplied over the screen. */
  private layer(rt: WebGLRenderTarget, sigma: number, alpha: number) {
    const gl = this.gl
    gl.setRenderTarget(rt)
    gl.setClearColor(0x000000, 0)
    gl.clear(true, true, true)
    gl.render(this.scene, this.camera)
    gl.clippingPlanes = []
    const tex = this.blur(rt, sigma)
    gl.setClearColor(BG, 1)
    this.compMat.uniforms.tMap.value = tex
    this.compMat.uniforms.uAlpha.value = alpha
    this.quad.material = this.compMat
    gl.setRenderTarget(null)
    gl.render(this.quadScene, this.quadCamera)
  }

  /** Sun direction (view axes) from each draw's origin, in doubles. */
  private sunDirs(graph: ScaleGraph, view: View, draws: Iterable<{ e: Entry; t: Vec3 }>) {
    const sun = nodeTransform(graph, view, 'sun').t
    // Everything at the field (the ground and below) is lit by the one hub sun (engine/sun.ts).
    if (!this.underGround) {
      this.underGround = new Set()
      for (const n of graph.nodes.values()) {
        let p: NodeId | null = n.id
        while (p && p !== SUN_ENU_FRAME) p = getNode(graph, p).parent
        if (p) this.underGround.add(n.id)
      }
    }
    const enu = mat3MulVec(nodeTransform(graph, view, SUN_ENU_FRAME).R, SUN_ENU as Vec3)
    const en = Math.hypot(enu[0], enu[1], enu[2]) || 1
    for (const { e, t } of draws) {
      if (this.underGround.has(e.draw.id)) {
        e.state.sunDir = [enu[0] / en, enu[1] / en, enu[2] / en]
        continue
      }
      const d: Vec3 = [sun[0] - t[0], sun[1] - t[1], sun[2] - t[2]]
      const n = Math.hypot(d[0], d[1], d[2]) || 1
      e.state.sunDir = [d[0] / n, d[1] / n, d[2] / n]
    }
  }

  /** Main path. */
  render(frame: Frame, vp: Viewport, opts: RenderOptions) {
    const gl = this.gl
    bgAt(frame.view.s, BG)
    this.frameNo++
    gl.info.autoReset = false
    gl.info.reset()
    gl.autoClear = false
    gl.setRenderTarget(null)
    gl.setClearColor(BG, 1)
    gl.clear(true, true, true)

    // Acquire everything drawn this frame.
    const entries = new Map<string, Entry>()
    const lit: { e: Entry; t: Vec3 }[] = []
    for (const d of frame.sky) {
      const e = this.acquire(d, 'sky:', true)
      if (e) e.inst.object.visible = true
    }
    // Measurement scripts may hide nodes to find which one draws a defect (window.__soeHide).
    const hidden = (globalThis as { __soeHide?: Set<string> }).__soeHide
    for (const d of frame.draws.values()) {
      if (hidden?.has(d.id)) continue
      const e = this.acquire(d, '', false)
      if (!e) continue
      entries.set(d.key, e)
      lit.push({ e, t: d.transform.t })
      const over = d.kEff / K_MAX
      e.state.dbg = opts.dbgK ? (over > 1 ? [1, 0.05, 0.05, 0.65] : [over, 1 - over, 0.1, 0.25]) : [0, 0, 0, 0]
    }
    this.sunDirs(this.graph, frame.view, lit)
    const fc = this.frameContext(frame.view, vp)
    for (const e of this.pool.values()) if (e.lastFrame === this.frameNo) e.inst.update?.(e.draw, fc)
    this.evict()

    // Sky (rotation-only matrices on the unit sphere; no depth).
    this.setProjection(perspectiveElements(vp.fovY, vp.width / vp.height, 0.1, 10))
    gl.render(this.sky, this.camera)
    for (const c of this.sky.children) c.visible = false

    // Focus sink state for this frame.
    this.sink = sinkFor(frame.U, opts.cssHeight, vp.fovY)
    const sinkOn = this.sink.active
    if (sinkOn) this.updateSplitPlanes(frame.view)
    // Allocate the sink's targets (and compile its clipped shaders) well before the first pull.
    if (frame.U < 3e-3 && frame.U > SINK.minU) this.ensureTargets(gl.domElement.width, gl.domElement.height)

    for (const slice of frame.slices) {
      this.setProjection(slice.projection)
      gl.clearDepth()
      const plain: Entry[] = []
      const tissue: Entry[] = []
      for (const k of slice.keys) {
        const e = entries.get(k)
        if (!e) continue
        ;(sinkOn && e.tissue ? tissue : plain).push(e)
      }
      this.show(plain)
      gl.render(this.scene, this.camera)
      if (tissue.length) this.drawSink(tissue, opts.dpr)
      this.hide(plain)
      this.hide(tissue)
    }

    if (opts.probes) this.drawProbes(frame, vp, opts.measure)
    this.stats = { calls: gl.info.render.calls, triangles: gl.info.render.triangles }
  }

  private show(list: Entry[]) {
    for (const c of this.scene.children) c.visible = false
    for (const e of list) e.inst.object.visible = true
  }

  private hide(list: Entry[]) {
    for (const e of list) e.inst.object.visible = false
  }

  /** Per-frame context for visual `update` hooks (doubles, cached per node). */
  private frameContext(view: View, vp: Viewport): FrameContext {
    const cache = new Map<NodeId, { px: number; dist: number }>()
    const get = (id: NodeId) => {
      let c = cache.get(id)
      if (!c) {
        const tr = nodeTransform(this.graph, view, id)
        c = { px: projectedRadiusPx(tr.radiusU, tr.dist, vp), dist: tr.dist }
        cache.set(id, c)
      }
      return c
    }
    return { view, vp, pxOf: (id) => get(id).px, distOf: (id) => get(id).dist }
  }

  /**
   * The sink's layers, bottom first: each drawn between its two cut planes, blurred by its own
   * circle of confusion (CoC radius → Gaussian sigma ≈ r/2, device px) and composited with its
   * opacity. A sharp, opaque layer is drawn straight to the screen.
   */
  private drawSink(tissue: Entry[], dpr: number) {
    const gl = this.gl
    const sk = this.sink
    const last = sk.layers.length - 1
    for (let i = sk.bottom; i >= sk.top; i--) {
      const l = sk.layers[i]
      if (l.alpha <= 0.002) continue
      const planes: Plane[] = []
      if (i > 0) planes.push(this.keepBelow[i - 1])
      if (i < last) planes.push(this.keepAbove[i])
      const sigma = (l.blurPx * dpr) / 2
      this.show(tissue)
      gl.clippingPlanes = planes
      if (sigma < 0.3 && l.alpha >= 0.999) gl.render(this.scene, this.camera)
      else {
        this.ensureTargets(gl.domElement.width, gl.domElement.height)
        this.layer(this.rtUpper!, sigma, l.alpha)
      }
      gl.clippingPlanes = []
    }
  }

  /** Cut planes parallel to the skin at SINK.splitHeightM above HOME (view axes, U). */
  private updateSplitPlanes(view: View) {
    const home = nodeTransform(this.graph, view, 'chromatin')
    const skin = nodeTransform(this.graph, view, 'corneocytes')
    const n = mat3MulVec(skin.R, [0, 0, 1])
    SINK.splitHeightM.forEach((hM, i) => {
      const h = hM / view.U
      const p0: Vec3 = [home.t[0] + n[0] * h, home.t[1] + n[1] * h, home.t[2] + n[2] * h]
      const d = n[0] * p0[0] + n[1] * p0[1] + n[2] * p0[2]
      // three keeps points with signed distance ≥ 0.
      this.keepBelow[i].set(new Vector3(-n[0], -n[1], -n[2]), d)
      this.keepAbove[i].set(new Vector3(n[0], n[1], n[2]), -d)
    })
  }

  // ---- Probes ----

  private chosen: { draw: FrameDraw; v: Vec3; ref: [number, number]; depth: number; emu: number }[] = []

  /**
   * Probe candidates from every draw, ranked by their float32-emulated error (worse of FMA /
   * no FMA, with the draw's own slice projection): the probes go where an error would be
   * largest. Ties (most draws emulate ~0) fall back to the nearest depth.
   */
  private pickProbes(frame: Frame, vp: Viewport) {
    const cand: typeof this.chosen = []
    const margin = 40
    for (const d of frame.draws.values()) {
      const slice = frame.slices.find((sl) => sl.keys.includes(d.key))
      if (!slice) continue
      const mv32 = toF32(d.matrix)
      const p32 = toF32(slice.projection)
      for (const p of probesForDraw(this.graph, d, vp, 24)) {
        if (p.ref[0] < margin || p.ref[1] < margin || p.ref[0] > vp.width - margin || p.ref[1] > vp.height - margin) continue
        let emu = 0
        for (const fma of [false, true]) {
          const g = gpuScreen(mv32, p32, p.v, vp, fma)
          emu = Math.max(emu, g ? Math.hypot(g[0] - p.ref[0], g[1] - p.ref[1]) : 0)
        }
        cand.push({ draw: d, v: p.v, ref: p.ref, depth: p.depth, emu })
      }
    }
    cand.sort((a, b) => b.emu - a.emu || a.depth - b.depth)
    const out: typeof this.chosen = []
    for (const c of cand) {
      if (out.length >= 8) break
      if (out.some((q) => Math.hypot(q.ref[0] - c.ref[0], q.ref[1] - c.ref[1]) < 80)) continue
      out.push(c)
    }
    this.chosen = out
  }

  private drawProbes(frame: Frame, vp: Viewport, measure: boolean) {
    const gl = this.gl
    this.pickProbes(frame, vp)
    let near = Infinity
    let far = 0
    this.probeMeshes.forEach((m, i) => {
      const c = this.chosen[i]
      m.visible = !!c
      if (!c) return
      const pos = m.geometry.getAttribute('position') as BufferAttribute
      for (let k = 0; k < 4; k++) pos.setXYZ(k, c.v[0], c.v[1], c.v[2])
      pos.needsUpdate = true
      m.matrix.fromArray(c.draw.matrix)
      m.matrixWorldNeedsUpdate = true
      const mat = m.material as ShaderMaterial
      mat.uniforms.uViewport.value.set(vp.width, vp.height)
      near = Math.min(near, c.depth)
      far = Math.max(far, c.depth)
    })
    if (!this.chosen.length) {
      this.probeReadings = []
      return
    }
    this.setProjection(perspectiveElements(vp.fovY, vp.width / vp.height, near * 0.5, far * 2))
    if (!measure) {
      gl.render(this.probeScene, this.camera)
      return
    }
    // Read each probe's 64×64 window before and after drawing the markers: the markers are
    // the only change, so the centroid of the change is the marker, whatever the scene's colours.
    const ctx = gl.getContext()
    const W = gl.domElement.width
    const H = gl.domElement.height
    const windows = this.chosen.map((c) => {
      const gx0 = Math.max(0, Math.min(W - 64, Math.floor(c.ref[0]) - 32))
      const gy0 = Math.max(0, Math.min(H - 64, H - Math.floor(c.ref[1]) - 32))
      const before = new Uint8Array(64 * 64 * 4)
      ctx.readPixels(gx0, gy0, 64, 64, ctx.RGBA, ctx.UNSIGNED_BYTE, before)
      return { gx0, gy0, before }
    })
    gl.render(this.probeScene, this.camera)
    const buf = new Uint8Array(64 * 64 * 4)
    const readings: ProbeReading[] = []
    this.chosen.forEach((c, i) => {
      const colour = PROBE_COLOURS[i]
      const { gx0, gy0, before } = windows[i]
      ctx.readPixels(gx0, gy0, 64, 64, ctx.RGBA, ctx.UNSIGNED_BYTE, buf)
      const target = [(colour >> 16) & 255, (colour >> 8) & 255, colour & 255]
      let sw = 0
      let sx = 0
      let sy = 0
      for (let iy = 0; iy < 64; iy++) {
        for (let ix = 0; ix < 64; ix++) {
          const o = (iy * 64 + ix) * 4
          // Coverage: how far the pixel moved from the scene toward the marker colour.
          let num = 0
          let den = 0
          for (let ch = 0; ch < 3; ch++) {
            const d = target[ch] - before[o + ch]
            num += (buf[o + ch] - before[o + ch]) * d
            den += d * d
          }
          if (den < 900) continue
          const w = num / den
          if (w <= 0.03) continue
          sw += w
          sx += w * (gx0 + ix + 0.5)
          sy += w * (H - (gy0 + iy) - 0.5)
        }
      }
      const meas: [number, number] | null = sw > 0.5 ? [sx / sw, sy / sw] : null
      readings.push({ key: c.draw.key, colour, pred: c.ref, meas, err: meas ? Math.hypot(meas[0] - c.ref[0], meas[1] - c.ref[1]) : null, emu: c.emu, kEff: c.draw.kEff })
    })
    this.probeReadings = readings
  }

  // ---- dbg:naive: absolute metres in the root frame, one scene, logarithmic depth ----

  renderNaive(camera: CameraState, viewFrame: NodeId, vp: Viewport) {
    const gl = this.gl
    const graph = this.graph
    this.frameNo++
    gl.info.autoReset = false
    gl.info.reset()
    gl.autoClear = false
    gl.setRenderTarget(null)
    gl.setClearColor(BG, 1)
    gl.clear(true, true, true)
    const view = viewOf(graph, camera, viewFrame)
    const vis = selectVisible(graph, view, vp, { kMax: Infinity, frustumCull: false })
    // Absolute placement of every node, summed from the root in doubles (the naive way).
    const abs = new Map<NodeId, { P: Vec3; R: Mat3 }>()
    const place = (id: NodeId): { P: Vec3; R: Mat3 } => {
      const hit = abs.get(id)
      if (hit) return hit
      const n = getNode(graph, id)
      let out: { P: Vec3; R: Mat3 }
      if (n.parent === null) out = { P: [0, 0, 0], R: [1, 0, 0, 0, 1, 0, 0, 0, 1] }
      else {
        const p = place(n.parent)
        const pu = getNode(graph, n.parent).unitM
        const o = mat3MulVec(p.R, [n.offset[0] * pu, n.offset[1] * pu, n.offset[2] * pu])
        out = { P: [p.P[0] + o[0], p.P[1] + o[1], p.P[2] + o[2]], R: mat3Mul(p.R, n.rotM) }
      }
      abs.set(id, out)
      return out
    }
    const a = place(camera.anchor)
    const eyeOff = mat3MulVec(a.R, view.eyeM)
    const eye: Vec3 = [a.P[0] + eyeOff[0], a.P[1] + eyeOff[1], a.P[2] + eyeOff[2]]
    const Rc = mat3Mul(a.R, view.camRot)
    const cam = this.camera
    cam.matrixWorld.set(Rc[0], Rc[1], Rc[2], eye[0], Rc[3], Rc[4], Rc[5], eye[1], Rc[6], Rc[7], Rc[8], eye[2], 0, 0, 0, 1)
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert()
    cam.near = view.U * 1e-3
    cam.far = 1e27
    const sunAbs = place('sun').P
    const lit: { e: Entry; t: Vec3 }[] = []
    for (const item of vis.draws) {
      if (item.rep === 'sky') continue
      const node = getNode(graph, item.id)
      const p = place(item.id)
      const c = item.tile ? item.tile.centre : item.chunk ? item.chunk.centre : [0, 0, 0]
      const co = mat3MulVec(p.R, [c[0] * node.unitM, c[1] * node.unitM, c[2] * node.unitM])
      const P: Vec3 = [p.P[0] + co[0], p.P[1] + co[1], p.P[2] + co[2]]
      const k = node.unitM
      const R = p.R
      const m = new Matrix4().set(R[0] * k, R[1] * k, R[2] * k, P[0], R[3] * k, R[4] * k, R[5] * k, P[1], R[6] * k, R[7] * k, R[8] * k, P[2], 0, 0, 0, 1)
      const draw = { ...item, matrix: m.elements as unknown as number[], near: 0, far: 0, focalOffset: 0 } as FrameDraw
      const e = this.acquire(draw, 'naive:', false)
      if (!e) continue
      // Matrices are world (metres) here; three forms modelView = camera⁻¹ · world in doubles.
      e.inst.object.visible = true
      const toSun = mat3MulVec([Rc[0], Rc[3], Rc[6], Rc[1], Rc[4], Rc[7], Rc[2], Rc[5], Rc[8]], [sunAbs[0] - P[0], sunAbs[1] - P[1], sunAbs[2] - P[2]])
      lit.push({ e, t: [-toSun[0], -toSun[1], -toSun[2]] })
    }
    for (const { e, t } of lit) {
      const n = Math.hypot(t[0], t[1], t[2]) || 1
      e.state.sunDir = [-t[0] / n, -t[1] / n, -t[2] / n]
    }
    this.evict()
    cam.projectionMatrix.fromArray(perspectiveElements(vp.fovY, vp.width / vp.height, cam.near, cam.far))
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    gl.render(this.scene, cam)
    for (const c of this.scene.children) c.visible = false
    this.stats = { calls: gl.info.render.calls, triangles: gl.info.render.triangles }
  }

  /** Focal length in px for the current viewport (HUD / debug). */
  static focal(vp: Viewport) {
    return focalLengthPx(vp)
  }
}
