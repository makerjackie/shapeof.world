import * as T from 'three'
import {
  reachLimit,
  AIR_ROWS,
  AIR_STEP,
  clamp,
  gap,
  length,
  mix,
  random,
  returnPath,
  smooth,
  STEP_US,
  tips,
  type Flash,
  type Layout,
  type Mark,
  type Point,
  type Reach,
} from './model'
import type { AcousticMap, Location } from './acoustics'
import type { Spot } from './places'
import { pulseAt, shownFlash } from './sequence'
import { channel, type Lens, type SceneId } from './view'

export type Moment = {
  phase: SceneId
  progress: number
  time: number
  power: number
  cloudLight: number
  flare: number
  adaptation: number
  grip: number
  calm: boolean
  flash: Flash | null
  traces: Reach[]
  fork: Flash | null
  inside: number
  opening: number
  charged: number
  current: number
  updraft: number
  map: number
  soundMap: AcousticMap | null
  elapsed: number
  previous: Location[]
  shelter: number
  spot: Spot
  actor: Point | null
  pulse: number
  clear: number
}

const MAX = 12288

/** The core, violet sheath and halo share the same subpixel centreline.
 * MAX blending prevents the joints of a polyline becoming little white beads. */
const vertexShader = `
  attribute vec4 ends;
  attribute vec3 stroke;
  uniform vec2 frame;
  varying vec2 along;
  varying vec4 style;
  void main() {
    vec2 d=ends.zw-ends.xy;
    float span=max(.001,length(d));
    vec2 tangent=d/span;
    if(span<=.001) tangent=vec2(1.,0.);
    float pad=3.+stroke.x*5.0+stroke.z*8.;
    vec2 p=vec2(mix(-pad,span+pad,position.x),pad*position.y);
    vec2 pix=ends.xy+tangent*p.x+vec2(-tangent.y,tangent.x)*p.y;
    along=p;
    style=vec4(stroke,span);
    gl_Position=vec4(pix/frame*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
  }
`
const fragmentShader = `
  varying vec2 along;
  varying vec4 style;
  uniform float pixel;
  void main() {
    float d=length(vec2(along.x-clamp(along.x,0.,style.w),along.y));
    float radius=style.x;
    float a=max(.32,pixel*.71);
    float sharp=(1.-smoothstep(radius-a,radius+a,d))*min(1.,radius*2.6/a);
    float glow=exp(-d/(.45+radius*1.51));
    float haze=exp(-d*d/(1.2+radius*radius*22.));
    float head=exp(-d*d/(.9+49.*style.z));
    gl_FragColor=vec4(sharp,glow,haze,head*style.z)*style.y;
  }
`
type Segment = { a: Mark; b: Mark; main: boolean; size: number; back: number; extent: number }

function decorate(f: Flash) {
  const rng = random(f.seed + 791)
  const tree = f.air.edges,
    distances = new Map<Mark, number>()
  const near = length(f.reach.down)
  let run = near
  const segments: Segment[] = []
  for (let i = tree.length - 1; i >= 0; i--) {
    const { a, b, main } = tree[i]
    if (main) {
      distances.set(b, run)
      run += gap(a, b)
      distances.set(a, run)
    }
  }
  // Long branches conduct more light than isolated twigs. Distances are
  // measured from the junction along the actual graph, never from the image.
  const downstream = new Map<Mark, number>()
  for (let i = tree.length - 1; i >= 0; i--) {
    const { a, b } = tree[i]
    downstream.set(a, Math.max(downstream.get(a) ?? 0, 1 + (downstream.get(b) ?? 0)))
  }
  const jitter = new Map<Mark, Mark>()
  function moved(p: Mark) {
    if (p === f.air.end) return p
    if (!jitter.has(p)) {
      const dx = 4.8 * Math.sin(p.x * 0.014 + p.y * 0.045) + 3.6 * Math.sin(p.y * 0.078 - p.x * 0.013)
      jitter.set(p, { x: p.x + (rng() - 0.5) * 10.8 + dx, y: p.y + (rng() - 0.5) * 9.45, us: p.us })
    }
    return jitter.get(p)!
  }
  for (const { a, b, main } of tree) {
    const back = distances.get(a)!,
      extent = gap(a, b)
    if (!main) distances.set(b, back + extent)
    const size = main ? 1 : 0.135 + 0.421 * clamp(Math.sqrt((downstream.get(b) ?? 0) / 24))
    segments.push({ a: moved(a), b: moved(b), main, size, back, extent })
  }
  return { f, segments, total: length(returnPath(f)), near }
}

export class Channel {
  private g = new T.InstancedBufferGeometry()
  private ends = new T.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(T.DynamicDrawUsage)
  private stroke = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(T.DynamicDrawUsage)
  private material = new T.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: { frame: { value: new T.Vector2() }, pixel: { value: 1 } },
    transparent: true,
    blending: T.CustomBlending,
    blendEquation: T.MaxEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    depthTest: false,
    depthWrite: false,
  })
  private scene = new T.Scene()
  private camera = new T.Camera()
  private data?: ReturnType<typeof decorate>
  readonly spark = new T.Vector3()
  private pathView = ''
  private count = 0
  private rng = random(174)
  readonly target = new T.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })

  constructor() {
    this.g.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3))
    this.g.setIndex([0, 2, 1, 0, 3, 2])
    this.g.setAttribute('ends', this.ends)
    this.g.setAttribute('stroke', this.stroke)
    const lines = new T.Mesh(this.g, this.material)
    lines.frustumCulled = false
    this.scene.add(lines)
  }

  private segment(a: Point, b: Point, r: number, k: number, head = 0) {
    if (this.count >= MAX || k < 0.001) return
    this.ends.setXYZW(this.count, a.x, a.y, b.x, b.y)
    this.stroke.setXYZ(this.count++, r, k, head)
  }
  /** Sub-grid tortuosity is visual, not fed back into the field or the timing. */
  private kink(a: Point, b: Point, r: number, k: number, depth: number) {
    if (!depth) {
      this.segment(a, b, r, k)
      return
    }
    const t = 0.37 + this.rng() * 0.26,
      drift = (this.rng() - 0.5) * 0.474
    const middle = { x: mix(a.x, b.x, t) + (b.y - a.y) * drift, y: mix(a.y, b.y, t) - (b.x - a.x) * drift }
    this.kink(a, middle, r, k, depth - 1)
    this.kink(middle, b, r * (0.91 + this.rng() * 0.17), k, depth - 1)
  }
  private cloud(l: Lens, retreat: number) {
    if (!this.data) return
    // A glimpse through a window in the cloud. Project the branching graph
    // almost horizontally, with the far ends obscured by rain and cloud.
    const { f, segments } = this.data
    const origin = f.air.edges[0].a
    const at = (p: Point) => {
      const d = (origin.y - p.y) / (AIR_ROWS * AIR_STEP)
      const h = (origin.x - p.x) / (AIR_ROWS * AIR_STEP)
      return {
        x: l.cx + (-0.425 - retreat * 0.58 + d * 0.865 + h * 0.153) * l.skyScale,
        y: l.skyBase - (0.677 - d * 0.437 + h * 0.76) * l.skyScale,
      }
    }
    this.rng = random(170)
    const k = 0.86
    for (const { a, b, size } of segments) this.kink(at(a), at(b), 0.61 * size, k * (0.35 + 0.65 * size), 1)
  }
  private upper(l: Lens, m: Moment, front: number) {
    const { segments, f } = this.data!
    const air = m.phase === 'air'
    const us = (air ? m.progress : 1) * f.air.duration
    const thin = l.width < 560 ? 0.8 : 1
    let leader: Point | undefined
    for (const { a, b, main, size, back, extent } of segments) {
      if (a.us > us) break
      const step = clamp(1 - (b.us - us) / STEP_US)
      if (step <= 0) continue
      const p = channel(l, a),
        q = channel(l, { x: mix(a.x, b.x, step), y: mix(a.y, b.y, step) })
      const fresh = air ? clamp(1 - (us - b.us) / 112) : 0
      const hit = smooth((front - back + (main ? extent : 0) + 14) / 32)
      const radius = thin * (0.69 + hit * 0.98 + fresh * 0.15) * size
      const power = (0.48 + 0.28 * fresh + hit * (main ? 0.56 : 0.31)) * (0.44 + 0.56 * size)
      this.kink(p, q, radius, power, 2)
      if (main) {
        leader = q
        if (front >= back - extent && front <= back) {
          const t = clamp((front - back) / extent + 1)
          this.spark.set(mix(q.x, p.x, t), mix(q.y, p.y, t), 1)
          this.segment(p, q, 1, 1, 1.14)
        }
      } else if (fresh > 0.91) this.segment(q, q, 0.69, 0.58, 0.38)
    }
    if (air && leader) {
      this.segment(leader, leader, 1.6, 0.87, 0.82)
      this.spark.set(leader.x, leader.y, 0.27)
    }
  }
  private lower(l: Lens, reach: Reach, progress: number, front: number, ghost: number, layout: Layout) {
    const us = progress * reach.duration,
      thin = l.width < 560 ? 0.8 : 1
    const live = tips(layout)
    const trace = (path: Mark[], up: boolean, winner: boolean, part: number) => {
      if (path.length < 2) return
      // Each finger has its own texture stream so that one growing line
      // never changes an already visible segment of another one.
      const seed = Math.floor(reach.duration * 1e5) + part * 571
      this.rng = random(seed)
      const rng = random(seed + 22)
      let back = length(path)
      // Whilst the worker is catching up with a drag, keep the luminous
      // root on the actual tip. The next response replaces the whole path.
      const root = up && !ghost && live[part - 1] ? live[part - 1] : path[0]
      const start = channel(l, root)
      const vertex = (i: number) => {
        const a = path[i - 1],
          b = path[i],
          c = path[i + 1]
        if (!c) return channel(l, b)
        const w = 1 - smooth(i / (path.length - 1))
        return channel(l, {
          x: 0.74 * b.x + 0.13 * (a.x + c.x) + (rng() - 0.5) * 0.81 + (root.x - path[0].x) * w,
          y: b.y + (rng() - 0.5) * 0.72 + (root.y - path[0].y) * w,
        })
      }
      let tip = start
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1],
          b = path[i],
          remain = gap(a, b)
        if (a.us >= us) break
        const stepEnd = Math.min(path.length - 2, Math.ceil(i / 3) * 3)
        const final = i === path.length - 1
        const t = up || final ? clamp((us - a.us) / (b.us - a.us || 1)) : clamp(1 - (path[stepEnd].us - us) / STEP_US)
        if (t <= 0) break
        const p = tip,
          end = vertex(i)
        tip = { x: mix(p.x, end.x, t), y: mix(p.y, end.y, t) }
        back -= remain
        const hit = winner ? smooth((front - back + 4) / 12) : 0
        const fading = winner ? 1 : 1 - smooth(front / 160)
        const tipLight = clamp((b.us - us + 26) / 26) * +(front < 0)
        const k = ghost || fading * ((up ? 0.46 : 0.54) + 0.22 * tipLight + 0.59 * hit)
        const r = thin * (ghost ? 0.52 : (up ? 0.67 : 0.84) + 0.12 * tipLight + 0.81 * hit)
        this.kink(p, tip, r, k, final ? 4 : 3)
        if (!up && front >= back && front <= back + remain) {
          const u = (front - back) / remain
          this.spark.set(mix(tip.x, p.x, u), mix(tip.y, p.y, u), 1)
          this.segment(tip, tip, 1, 1, 1)
        }
      }
      if (up && winner && front >= 0) this.segment(start, start, 1.91, 0.95, 1.34)
      if (!ghost && us >= path[0].us && front < 0) {
        this.segment(tip, tip, up ? 1.15 : 1.61, 0.96, up ? 0.79 : 1.14)
        if (up) this.segment(start, start, 1.23, 0.69, 1.06)
        else this.spark.set(tip.x, tip.y, 0.39)
      }
    }
    trace(reach.down, false, true, 0)
    reach.up.forEach((f, i) => {
      if (f.site !== 'person' && (!ghost || f.site === reach.joined)) trace(f.path, true, f.site === reach.joined, i + 1)
    })
    if (progress === 1 && !ghost && front <= 0) {
      const p = channel(l, reach.junction)
      this.spark.set(p.x, p.y, 1)
      this.segment(p, p, 2.11, 1, 1.63)
    }
  }

  draw(gl: T.WebGLRenderer, l: Lens, m: Moment, dpr: number, layout: Layout) {
    // Fade the channel at composition time. Once the front reaches the
    // cloud, neither the geometry nor its halo mip levels change with power.
    const flash = shownFlash(m.phase, m.progress, m.flash, m.fork)
    const sky = m.phase === 'cloud' || m.phase === 'charge' || m.phase === 'clear'
    const lighting = m.phase === 'return' || m.phase === 'repeat'
    const f = m.phase === 'repeat' ? pulseAt(m.progress, m.calm).front : m.progress
    let view = ''
    if (sky) view = [m.phase, m.clear, l.width, l.height, l.cx, l.skyBase, l.skyScale, dpr].join('/')
    if (lighting) {
      view = [
        m.phase,
        m.flash?.seed,
        m.calm,
        f,
        l.width,
        l.height,
        dpr,
        l.cx,
        l.ground,
        l.zoom,
        l.v,
        l.skyBase,
        layout.rodX,
        layout.rodHeight,
        layout.treeHeight,
        layout.personX,
      ].join('/')
    }
    if (view && this.pathView === view && this.data?.f === flash) return false
    this.pathView = view
    this.count = 0
    this.spark.set(0, 0, 0)
    if (flash && this.data?.f !== flash) this.data = decorate(flash)
    if (sky) this.cloud(l, m.clear)
    else if (flash && this.data && m.phase !== 'shelter' && m.phase !== 'thunder') {
      const front = lighting && flash.reach.joined !== 'person' ? (m.calm ? this.data.total + 8 : this.data.total * f) : -100
      this.rng = random(m.flash?.seed ?? flash.seed)
      this.upper(l, m, front)
      if (m.phase !== 'air') {
        this.lower(l, flash.reach, Math.min(reachLimit(flash.reach), m.phase === 'reach' ? m.progress : 1), front, 0, layout)
        if (m.phase === 'repeat' && m.flash && m.flash !== flash) {
          const source = m.flash
          this.rng = random(source.seed)
          for (const { a, b, main } of source.air.edges) {
            if (main && b.y < 600) this.kink(channel(l, a), channel(l, b), 0.62, 0.239, 2)
          }
          this.lower(l, source.reach, 1, -100, 0.236, layout)
        }
        if (m.phase === 'reach') m.traces.forEach((r, i) => this.lower(l, r, 1, -100, 0.217 - 0.041 * i, layout))
      }
    }
    if (m.calm) this.spark.z *= 0.24
    this.g.instanceCount = this.count
    for (const attr of [this.ends, this.stroke]) {
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, Math.max(1, this.count) * attr.itemSize)
      attr.needsUpdate = true
    }
    this.target.setSize(Math.ceil(l.width * dpr), Math.ceil(l.height * dpr))
    this.material.uniforms.frame.value.set(l.width, l.height)
    this.material.uniforms.pixel.value = 1 / dpr
    gl.setRenderTarget(this.target)
    gl.setClearColor(0, 0)
    gl.clear()
    if (this.count) gl.render(this.scene, this.camera)
    gl.setRenderTarget(null)
    return true
  }
  dispose() {
    this.g.dispose()
    this.material.dispose()
    this.target.dispose()
  }
}
