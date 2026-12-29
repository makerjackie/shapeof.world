import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { TAU, randomSeed } from './model'
import { quiet } from './quiet'

export type V = [number, number, number]
export type Tint = string | number
export type Finish = 'enamel' | 'alloy' | 'lamp' | 'window' | 'glass' | 'matte' | 'leaf'
export const ivory = '#edf2ed', porcelain = '#f6f3e7', steel = '#96acb3', rail = '#546e7c'
export const ink = '#182b38', charcoal = '#253c49', teal = '#16777e', mint = '#72dbca'
export const oak = '#c69262', gold = '#ffbc66', blue = '#337ca5', night = '#172e40'
export const whiteLight = '#ffefd1', coolLight = '#b1f5fd', signal = '#59ffe3'

export function place<TObject extends T.Object3D>(
  parent: T.Object3D, obj: TObject, x = 0, y = 0, z = 0, angle = 0,
) {
  parent.add(obj)
  obj.position.set(x, y, z)
  obj.rotation.y = angle
  return obj
}

type Part = {
  positions: number[]
  normals: number[]
  indices: number[]
  colors: number[]
}

const geometries = new Map<string, T.BufferGeometry>()
function primitive(key: string, create: () => T.BufferGeometry) {
  let g = geometries.get(key)
  if (!g) { g = create(); geometries.set(key, g) }
  return g
}
export function clearDrafts() {
  for (const geo of geometries.values()) geo.dispose()
  geometries.clear()
}
const origin = new T.Vector3(), orient = new T.Quaternion(), axis = new T.Vector3(0, 1, 0)
const vector = new T.Vector3(), color = new T.Color(), world = new T.Matrix4(), normal = new T.Matrix3()
const euler = new T.Euler(), dimensions = new T.Vector3()
export const X: V = [Math.PI / 2, 0, 0]
export const Z: V = [0, 0, Math.PI / 2]

export function material(name: Finish) {
  const common = { vertexColors: true }
  switch (name) {
    case 'lamp': return new T.MeshBasicMaterial({ ...common, toneMapped: false })
    case 'alloy': return new T.MeshStandardMaterial({ ...common, metalness: .55, roughness: .31 })
    case 'window':
    case 'glass': return new T.MeshStandardMaterial({
      ...common, roughness: .16, metalness: .24, transparent: true, depthWrite: false,
      opacity: name === 'window' ? .64 : .22, side: T.FrontSide,
    })
    case 'leaf': return new T.MeshLambertMaterial({ ...common, side: T.DoubleSide })
    case 'matte': return new T.MeshLambertMaterial(common)
    default: return new T.MeshStandardMaterial({ ...common, metalness: .07, roughness: .48 })
  }
}

/** Bake local transforms once. Thousands of small fittings become one indexed draw per
 * finish and room. The rooms can still be hidden separately for the travelling camera. */
export class Parts {
  private bins = new Map<Finish, Part>()
  private frame = new T.Matrix4()
  private frames: T.Matrix4[] = []

  at(x: number, y: number, z: number, yaw = 0, scale = 1) {
    this.frames.push(this.frame.clone())
    this.frame.multiply(new T.Matrix4().makeRotationY(yaw).scale(vector.setScalar(scale)).setPosition(x, y, z))
    return this
  }

  back() {
    this.frame = this.frames.pop() ?? new T.Matrix4()
    return this
  }

  add(g: T.BufferGeometry, c: Tint, x: number, y: number, z: number,
    w = 1, h = 1, d = 1, finish: Finish = 'enamel', rotation?: V | T.Quaternion, shade = .1) {
    let bin = this.bins.get(finish)
    if (!bin) {
      bin = { positions: [], normals: [], indices: [], colors: [] }
      this.bins.set(finish, bin)
    }
    const q = rotation instanceof T.Quaternion ? rotation :
      rotation ? orient.setFromEuler(euler.set(...rotation)) : orient.identity()
    world.compose(origin.set(x, y, z), q, dimensions.set(w, h, d)).premultiply(this.frame)
    normal.getNormalMatrix(world)
    const { position, normal: n } = g.attributes
    const first = bin.positions.length / 3
    quiet(color.set(c))
    for (let i = 0; i < position.count; i++) {
      vector.fromBufferAttribute(position, i)
      const occlusion = finish === 'lamp' ? 1 : 1 - Math.min(1.3, Math.max(0, .5 - vector.y)) * shade
      vector.applyMatrix4(world)
      bin.positions.push(vector.x, vector.y, vector.z)
      vector.fromBufferAttribute(n, i).applyNormalMatrix(normal)
      bin.normals.push(vector.x, vector.y, vector.z)
      bin.colors.push(color.r * occlusion, color.g * occlusion, color.b * occlusion)
    }
    if (g.index) {
      for (let i = 0; i < g.index.count; i++) bin.indices.push(first + g.index.getX(i))
    } else for (let i = 0; i < position.count; i++) bin.indices.push(first + i)
    return this
  }

  box(c: Tint, x: number, y: number, z: number, w: number, h: number, d: number,
    finish: Finish = 'enamel', rotation?: V) {
    return this.add(primitive('cube', () => new T.BoxGeometry()), c, x, y, z, w, h, d, finish, rotation)
  }

  soft(c: Tint, x: number, y: number, z: number, w: number, h: number, d: number, r: number,
    finish: Finish = 'enamel', rotation?: V) {
    const key = [w, h, d, r].join('/')
    const g = primitive(key, () => new RoundedBoxGeometry(w, h, d, 1, r))
    return this.add(g, c, x, y, z, 1, 1, 1, finish, rotation, .055)
  }

  cyl(c: Tint, x: number, y: number, z: number, r: number, h: number,
    finish: Finish = 'enamel', rotation?: V, n = 14, top = 1) {
    return this.add(primitive('c' + n + '/' + top, () => new T.CylinderGeometry(top, 1, 1, n)),
      c, x, y, z, r, h, r, finish, rotation)
  }

  ball(c: Tint, x: number, y: number, z: number, w: number, h: number, d: number,
    finish: Finish = 'enamel', rotation?: V, segments = 10) {
    return this.add(primitive('s' + segments, () => new T.SphereGeometry(.5, segments, Math.ceil(segments * .62))),
      c, x, y, z, w, h, d, finish, rotation, .17)
  }

  bar(c: Tint, a: V, b: V, r: number, finish: Finish = 'alloy', n = 8, top = 1) {
    const v = vector.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const h = v.length()
    if (h < .00001) return this
    orient.setFromUnitVectors(axis, v.normalize())
    return this.add(primitive('c' + n + '/' + top, () => new T.CylinderGeometry(top, 1, 1, n)),
      c, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r, h, r, finish, orient)
  }

  loop(c: Tint, x: number, y: number, z: number, radius: number, thickness: number,
    finish: Finish = 'alloy', rotation?: V, n = 32) {
    const k = thickness / radius
    return this.add(primitive('o' + n + '/' + k, () => new T.TorusGeometry(1, k, 6, n)),
      c, x, y, z, radius, radius, radius, finish, rotation, 0)
  }

  cross(c: Tint, x: number, y: number, z: number, size: number, depth: number, finish: Finish = 'lamp') {
    this.box(c, x, y, z, size * .34, size, depth, finish)
    for (const side of [-1, 1]) this.box(c, x + side * .335 * size, y, z, size * .33, size * .34, depth, finish)
    return this
  }

  finish(parent?: T.Object3D, x = 0, y = 0, z = 0, yaw = 0) {
    const group = new T.Group()
    if (parent) place(parent, group, x, y, z, yaw)
    for (const [name, b] of this.bins) {
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(b.positions, 3))
      geo.setAttribute('normal', new T.Float32BufferAttribute(b.normals, 3))
      geo.setAttribute('color', new T.Float32BufferAttribute(b.colors, 3))
      geo.setIndex(b.indices)
      geo.computeBoundingSphere()
      const mesh = new T.Mesh(geo, material(name))
      mesh.name = name
      if (name === 'glass' || name === 'window') mesh.renderOrder = 3
      group.add(mesh)
    }
    this.bins.clear()
    return group
  }
}

type Paint = (ctx: CanvasRenderingContext2D, w: number, h: number) => void
export function texture(w: number, h: number, draw: Paint) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d')!, w, h)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

export function panel(parent: T.Object3D, tex: T.Texture, x: number, y: number, z: number, w: number, h: number, yaw = 0) {
  return place(parent, new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({
    map: tex, transparent: true, depthWrite: false, toneMapped: false,
  })), x, y, z, yaw)
}

/** A single sign atlas keeps every architectural label crisp even when orbiting at arm's length. */
export class Graphics {
  private data: { text: string; color: string; bg: string; size: number; thickness: number; ratio: number }[] = []
  private pos: number[] = []
  private uv: number[] = []
  private idx: number[] = []

  label(str: string, x: number, y: number, z: number, w: number, h: number, color = '#fffefa',
    bg = '', angle = 0, size = .72, thickness = 650) {
    const id = this.data.length, first = id * 4
    this.data.push({ text: str, color, bg, size, thickness, ratio: w / h })
    for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      this.pos.push(x + Math.cos(angle) * dx * w / 2, y + dy * h / 2, z - Math.sin(angle) * dx * w / 2)
      this.uv.push((id % 4 + .5 + dx * .499) / 4, Math.floor(id / 4) + .5 - dy * .498)
    }
    this.idx.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }

  finish(parent: T.Object3D) {
    const rows = Math.ceil(this.data.length / 4)
    if (!rows) return
    const tex = texture(2048, rows * 112, ctx => {
      this.data.forEach(({ text, color, bg, size, thickness, ratio }, i) => {
        const x = i % 4 * 512, y = Math.floor(i / 4) * 112
        if (bg) { ctx.fillStyle = bg; ctx.fillRect(x, y, 512, 112) }
        ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.textAlign = 'center'
        ctx.font = thickness + ' ' + size * 112 + 'px "Helvetica Neue", "PingFang SC", "Microsoft YaHei", sans-serif'
        // Keep short marks like A17 legible on narrow plates, without stretching
        // characters on the longer overhead and room signs.
        const s = Math.max(.78, (512 / 112) / ratio)
        ctx.save(); ctx.translate(x + 256, y + 58); ctx.scale(s, 1)
        ctx.fillText(text, 0, 0, 476 / s)
        ctx.restore()
      })
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv.map((u, i) => i % 2 ? 1 - u / rows : u), 2))
    g.setIndex(this.idx)
    const mesh = new T.Mesh(g, new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }))
    mesh.renderOrder = 2
    parent.add(mesh)
  }
}

/** Instanced light pools. Their depth is tested, so a wall can hide a lamp. */
export function glowMap() {
  return texture(96, 96, c => {
    const g = c.createRadialGradient(48, 48, 0, 48, 48, 48)
    for (const [t, a] of [[0, 1], [.1, .74], [.24, .43], [.5, .13], [.8, .025], [1, 0]]) {
      g.addColorStop(t, 'rgba(255,255,255,' + a + ')')
    }
    c.fillStyle = g; c.fillRect(0, 0, 96, 96)
  })
}

export class Pools {
  spots: { p: V; w: number; d: number; c: Tint; flat: boolean }[] = []
  add(x: number, y: number, z: number, w: number, d: number, c: Tint, flat = true) {
    this.spots.push({ p: [x, y, z], w, d, c, flat })
  }
  finish(parent: T.Object3D, shadow = false, opacity = .6) {
    if (!this.spots.length) return
    const mesh = new T.InstancedMesh(new T.PlaneGeometry(), new T.MeshBasicMaterial({
      map: glowMap(), transparent: true, depthWrite: false, opacity, side: T.DoubleSide,
      blending: shadow ? T.NormalBlending : T.AdditiveBlending,
    }), this.spots.length)
    const o = new T.Object3D()
    this.spots.forEach(({ p, w, d, c, flat }, i) => {
      o.position.set(...p); o.scale.set(w, d, 1); o.rotation.x = flat ? -Math.PI * .5 : 0
      o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, color.set(c))
    })
    mesh.renderOrder = shadow ? 1 : 5
    parent.add(mesh)
    return mesh
  }
}

export function screen(parent: T.Object3D, x: number, y: number, z: number, w: number, h: number,
  drawer: Paint, yaw = 0) {
  const tex = texture(512, 320, drawer)
  const mesh = panel(parent, tex, x, y, z, w, h, yaw)
  return { mesh, tex, ctx: (tex.image as HTMLCanvasElement).getContext('2d')! }
}

export function plant(b: Parts, x: number, y: number, z: number, s = 1, seed = 1) {
  const rng = randomSeed(seed)
  b.at(x, y, z, 0, s)
  b.cyl('#e0dfd2', 0, .22, 0, .17, .44, 'enamel', undefined, 10, 1.25)
  b.cyl('#53413a', 0, .44, 0, .2, .012, 'matte')
  for (let j = 0; j < 11; j++) {
    const a = j * 2.41, h = .22 + .42 * rng(), q = .06 + .16 * rng()
    const c = ['#227665', '#489973', '#88b86e', '#3e8b70'][j % 4]
    b.bar('#3d745c', [0, .417, 0], [Math.sin(a) * q, .5 + h * .5, Math.cos(a) * q], .009, 'matte', 5, .61)
    b.ball(c, Math.sin(a) * q, .5 + h / 2, Math.cos(a) * q, .135, h, .052,
      'matte', [Math.cos(a) * .7, 0, -Math.sin(a) * .7], 6)
  }
  b.back()
}

export function clockFace(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = '#f0efdd'
  ctx.beginPath(); ctx.arc(w / 2, h / 2, w * .49, 0, TAU); ctx.fill()
  ctx.translate(w / 2, h / 2)
  for (let i = 0; i < 60; i++) {
    ctx.rotate(TAU / 60)
    ctx.fillStyle = '#1d4252'
    ctx.fillRect(i % 5 ? -2 : -5, -w * .45, i % 5 ? 4 : 10, i % 5 ? 9 : 19)
  }
  for (const [a, l] of [[2, 62], [-.9, 94]]) {
    ctx.save(); ctx.rotate(a); ctx.fillRect(-5, -l, 10, l + 15); ctx.restore()
  }
  ctx.fillStyle = '#fa753e'; ctx.fillRect(-3, -100, 5, 123)
}
