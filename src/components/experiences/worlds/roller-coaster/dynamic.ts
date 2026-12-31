import * as T from 'three'
import { Batch, brass, bulb, enamel, finish, iron, nickel, TAU, V, white, type Point } from './geometry'
import { Lamps } from './light'
import { type Route } from './line'
import { clamp, load, mix, smooth, type Motion, type Rail } from './model'
import { FRONT } from './experiments'
import { GAUGE, RAIL_RADIUS } from './train'
import { onRail } from './track'

const ferrule = finish(0xb7231b, 0.34, 0.16, 6)
const steel = finish(0xada7a1, 0.29, 0.67, 3)
const heat = { ...enamel, texture: 13 }

// Each stringer owns one fixed array. Moving a handle changes positions and
// normals in place. No geometry construction, disposal or shader changes mid-drag.
const segments = 704
const profiles = [
  { z: -GAUGE, h: 0, r: RAIL_RADIUS, n: 14 },
  { z: GAUGE, h: 0, r: RAIL_RADIUS, n: 14 },
  { z: 0, h: -0.544, r: 0.201, n: 10 },
  { z: -0.606, h: -0.407, r: 0.069, n: 7 },
  { z: 0.606, h: -0.407, r: 0.069, n: 7 },
]
const cross = profiles.flatMap(({ z, h, r, n }, tube) =>
  Array.from({ length: n }, (_, k) => {
    const a = (TAU * k) / n,
      cos = Math.cos(a),
      sin = Math.sin(a)
    return { z: z + r * sin, h: h + r * cos, sin, cos, paint: tube < 2 && cos > 0.87 ? nickel : heat }
  }),
)
const stride = cross.length
function beams() {
  const b = new Batch()
  for (let i = 0; i <= segments; i++) {
    let start = i * stride
    for (const { n } of profiles) {
      if (i) b.join(start - stride, start, n)
      start += n
    }
    for (const c of cross) b.point([0, c.h, c.z], c.paint)
  }
  return b.build()
}

function yoke() {
  const b = new Batch()
  b.box([0, -0.431, 0], [0.126, 0.12, 1.656], ferrule)
  for (const z of [-1, 1]) {
    b.beam([0, -0.409, 0.347 * z], [0, -0.028, 0.61 * z], 0.109, 0.105, enamel)
    b.box([0, -0.039, 0.592 * z], [0.125, 0.067, 0.134], enamel)
  }
  return b.build()
}

function footing() {
  const b = new Batch()
  const base = finish(0x999083, 0.82, 0.04, 8)
  for (const dir of [-1, 1]) {
    b.box([0, 0.063, 1.43 * dir], [0.694, 0.418, 0.59], base, 0.034)
    b.box([0, 0.295, 1.43 * dir], [0.362, 0.19, 0.342], iron, 0.02)
  }
  return b.build()
}
function cap() {
  const b = new Batch()
  b.box([0, -0.09, 0], [0.231, 0.2, 2.87], white, 0.014)
  b.rod([0, -0.1, 0], [0, 0.181, 0], 0.26, ferrule, 9)
  for (const sign of [-1, 1]) b.rod([0, -0.088, 1.412 * sign], [0, -0.09, 1.466 * sign], 0.068, steel, 8)
  return b.build()
}
function timber() {
  const b = new Batch()
  b.beam([0, 0, 0], [1, 0, 0], 1, 1, white, 0.064)
  return b.build()
}

function mount() {
  const b = new Batch()
  for (const sign of [-1, 1]) {
    const base: Point = [0, -0.438, sign * 0.84]
    b.rod([0, -0.438, sign * 0.724], base, 0.071, iron, 7)
    b.rod(base, [0, -0.438, sign * 0.868], 0.074, brass, 8)
    b.ball([0, -0.434, sign * 0.896], [0.066, 0.067, 0.062], bulb, 6, 4)
  }
  return b.build()
}

function instanced(geometry: T.BufferGeometry, mat: T.Material, count: number) {
  const mesh = new T.InstancedMesh(geometry, mat, count)
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return mesh
}
export class LiveTrack {
  group = new T.Group()
  private rail = beams()
  private silhouette = new T.BufferGeometry()
  private thermal = new T.BufferGeometry()
  private band: T.Mesh
  private casts = new T.BufferAttribute(new Float32Array((segments + 1) * 6), 3)
  private side = new T.BufferAttribute(new Float32Array((segments + 1) * 6), 3)
  private tint = new T.BufferAttribute(new Float32Array((segments + 1) * 2), 1)
  private yokes
  private caps
  private bases
  private studs
  private lamps
  private glints
  private layout?: Route
  private start = 0
  private step = 0
  private cursor = 0
  private last = 0
  constructor(mat: T.Material, glow: T.ShaderMaterial) {
    const rail = new T.Mesh(this.rail, mat)
    const strip: number[] = []
    for (let i = 2; i <= 2 * segments; i += 2) strip.push(i - 2, i, i - 1, i - 1, i, i + 1)
    this.silhouette.setIndex(strip)
    this.silhouette.setAttribute('position', this.casts)
    const shadow = new T.Mesh(this.silhouette, mat)
    shadow.frustumCulled = false
    shadow.layers.set(2)
    this.thermal.setIndex(strip)
    this.thermal.setAttribute('position', this.side)
    this.thermal.setAttribute('weight', this.tint)
    const paint = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `attribute float weight; varying float v; varying float f;
        void main(){ v=float(gl_VertexID%2);f=weight;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying float v,f; void main(){float d=abs(v-.5);
        float a=(.95*exp(-d*d*65.)+.28*exp(-d*d*13.))*abs(f);
        vec3 c=f>0.?vec3(1.,.097,.004):vec3(.062,.659,1.);
        gl_FragColor=vec4(c+vec3(.62,.36,.14)*exp(-d*d*389.),a);}`,
    })
    this.band = new T.Mesh(this.thermal, paint)
    this.band.layers.set(1)
    this.band.frustumCulled = false
    this.group.add(shadow, this.band)
    rail.layers.set(1)
    rail.frustumCulled = false
    this.yokes = instanced(yoke(), mat, 490)
    this.caps = instanced(cap(), mat, 90)
    this.bases = instanced(footing(), mat, 90)
    this.studs = instanced(timber(), mat, 2500)
    this.lamps = instanced(mount(), mat, 266)
    this.yokes.layers.set(1)
    this.lamps.layers.set(1)
    const lights = new Lamps()
    for (let i = 0; i < 532; i++) lights.add([0, 0, 0], 1.92)
    this.glints = lights.build(glow)
    this.glints.frustumCulled = false
    this.group.add(rail, this.yokes, this.caps, this.bases, this.studs, this.lamps, this.glints)
  }
  layoutFor(route: Route) {
    if (route === this.layout) return
    this.layout = route
    const { rail } = route
    this.start = rail.start
    this.step = (route.station + 14.15 - this.start) / segments
    const position = this.rail.getAttribute('position'),
      normal = this.rail.getAttribute('normal'),
      pattern = this.rail.getAttribute('pattern')
    for (let i = 0; i <= segments; i++) {
      const s = this.start + i * this.step,
        p = rail.at(s)
      const dx = -Math.sin(p.angle),
        dy = Math.cos(p.angle)
      for (let j = 0; j < 2; j++) {
        this.casts.setXYZ(i * 2 + j, p.x - 0.19 * dx, p.y - 0.19 * dy, j ? 0.774 : -0.774)
        const h = j === 0 ? -2.24 : 1.78
        this.side.setXYZ(i * 2 + j, p.x + h * dx, p.y + h * dy, 1.12)
        this.tint.setX(i * 2 + j, 0)
      }
      for (let j = 0; j < stride; j++) {
        const { h, z, cos, sin } = cross[j],
          k = i * stride + j
        position.setXYZ(k, p.x + h * dx, p.y + h * dy, z)
        normal.setXYZ(k, cos * dx, cos * dy, sin)
        pattern.setXYZ(k, s, z, 0)
      }
    }
    this.casts.needsUpdate = this.side.needsUpdate = this.tint.needsUpdate = true
    normal.needsUpdate = pattern.needsUpdate = position.needsUpdate = true
    const m = new T.Matrix4()
    const ptrs = this.glints.geometry.getAttribute('position')
    const span = this.step * segments
    for (const [set, pitch] of [
      [this.yokes, 0.842],
      [this.lamps, 1.732],
    ] as const) {
      set.count = Math.floor(span / pitch)
      for (let i = 0; i < set.count; i++) {
        const s = this.start + (i + 0.5) * pitch,
          p = rail.at(s)
        m.makeRotationZ(p.angle).setPosition(p.x, p.y, 0)
        set.setMatrixAt(i, m)
        if (set === this.lamps) for (let j = 0; j < 2; j++) ptrs.setXYZ(i * 2 + j, ...onRail(rail, s, -0.431, j ? 0.994 : -0.994))
      }
      set.instanceMatrix.needsUpdate = true
    }
    this.glints.geometry.setDrawRange(0, this.lamps.count * 2)
    ptrs.needsUpdate = true
    this.grow(rail, span)
    this.cursor = 0
    this.last = 0
  }
  private grow(rail: Rail, span: number) {
    const count = Math.floor(span / 4.85)
    this.caps.count = this.bases.count = count
    let beams = 0
    const v = V(),
      u = V(),
      scale = V(),
      axis = V(1, 0, 0)
    const q = new T.Quaternion(),
      m = new T.Matrix4()
    const beam = (a: Point, b: Point, w: number) => {
      v.set(...a)
      u.set(...b).sub(v)
      scale.set(u.length(), w, w * 0.907)
      q.setFromUnitVectors(axis, u.normalize())
      m.compose(v, q, scale)
      this.studs.setMatrixAt(beams++, m)
    }
    let prev = [0, 0]
    for (let i = 0; i < count; i++) {
      const s = this.start + (span * (i + 0.5)) / count,
        [x, y] = onRail(rail, s, -0.791)
      this.caps.setMatrixAt(i, m.makeTranslation(x, y, 0))
      this.bases.setMatrixAt(i, m.makeTranslation(x, 0, 0))
      for (const dir of [-1, 1]) {
        const z = dir * 1.43
        beam([x, 0.29, z], [x, y - 0.055, z], 0.235)
        beam([x, y - 0.92, z], [x, y - 0.077, 0.31 * dir], 0.141)
        if (!i) continue
        const [p, h] = prev
        const top = Math.min(y, h) - 0.18
        beam([p, h - 0.21, z], [x, y - 0.21, z], 0.165)
        for (let a = 0.48; a < top - 0.59; a += 4.34) {
          const b = Math.min(a + 4.34, top)
          beam([p, a, z], [x, a, z], 0.142)
          beam([p, a, z + 0.159], [x, b, z + 0.159], 0.143)
          beam([p, b, z - 0.159], [x, a, z - 0.159], 0.126)
        }
      }
      prev = [x, y]
    }
    this.studs.count = beams
    this.caps.instanceMatrix.needsUpdate = this.bases.instanceMatrix.needsUpdate = this.studs.instanceMatrix.needsUpdate = true
  }
  trace(m: Motion, show: boolean) {
    const p = this.rail.getAttribute('pattern')
    this.band.visible = show && m.s > 0
    if ((!show || m.s <= 0) && this.last > 0) {
      for (let i = 0; i < this.cursor * stride; i++) p.setZ(i, 0)
      this.tint.array.fill(0)
      this.tint.needsUpdate = true
      this.cursor = 0
      this.last = 0
      p.needsUpdate = true
    }
    if (!show || m.s <= this.last || !this.layout) return
    const to = Math.floor((m.s + FRONT - this.start) / this.step)
    if (to < this.cursor) return
    const start = this.cursor
    while (this.cursor <= to && this.cursor <= segments) {
      const s = this.start + this.cursor * this.step
      const g = load(this.layout.rail.at(s), mix(this.last ? this.lastV : m.v, m.v, clamp((this.cursor - start) / Math.max(1, to - start))))
      // Colour is a comparison scale for the front seat, never a safety limit.
      const heat = s < 0 ? 0 : smooth((g - 2.1) / 0.67) - smooth((0.61 - g) / 0.43)
      for (let j = 0; j < stride; j++) p.setZ(this.cursor * stride + j, heat)
      this.tint.setX(this.cursor * 2, heat)
      this.tint.setX(this.cursor * 2 + 1, heat)
      this.cursor++
    }
    p.needsUpdate = true
    this.tint.needsUpdate = true
    this.last = m.s
    this.lastV = m.v
  }
  dispose() {
    ;(this.band.material as T.ShaderMaterial).dispose()
  }
  private lastV = 0
}
