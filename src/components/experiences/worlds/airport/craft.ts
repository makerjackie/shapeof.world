/** Small construction tools. Static features sharing a finish draw in one call. */
import * as T from 'three'

export type XYZ = [number, number, number]
export const pi = Math.PI
export const tau = pi * 2
export const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export function group(parent?: T.Object3D, x = 0, y = 0, z = 0) {
  const o = new T.Group()
  o.position.set(x, y, z)
  if (parent) parent.add(o)
  return o
}

export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

type Finish = 'paint' | 'steel' | 'glass' | 'lit' | 'black' | 'matte'
type Tint = T.ColorRepresentation
type Chunk = { p: number[], n: number[], c: number[], i: number[] }
const cube = new T.BoxGeometry()
const tube = new T.CylinderGeometry(1, 1, 1, 8)
const sphere = new T.SphereGeometry(1, 12, 8)
const UP = vec(0, 1, 0)
const transform = new T.Matrix4(), normal = new T.Matrix3()
const q = new T.Quaternion(), e = new T.Euler(), size = vec()
const a = vec(), b = vec(), c = vec(), color = new T.Color()

export class Batch {
  private readonly chunks = new Map<Finish, Chunk>()
  private chunk(finish: Finish) {
    if (!this.chunks.has(finish)) this.chunks.set(finish, { p: [], n: [], c: [], i: [] })
    return this.chunks.get(finish)!
  }

  shape(geo: T.BufferGeometry, tint: Tint, finish: Finish, origin: T.Vector3, scale: T.Vector3, rotation: T.Quaternion) {
    const { p, n, c: colors, i } = this.chunk(finish)
    const { position, normal: ns } = geo.attributes
    const offset = p.length / 3
    color.set(tint)
    transform.compose(origin, rotation, scale)
    normal.getNormalMatrix(transform)
    for (let j = 0; j < position.count; j++) {
      a.fromBufferAttribute(position, j).applyMatrix4(transform)
      b.fromBufferAttribute(ns, j).applyMatrix3(normal).normalize()
      p.push(a.x, a.y, a.z)
      n.push(b.x, b.y, b.z)
      const shade = .945 + .055 * position.getY(j)
      colors.push(color.r * shade, color.g * shade, color.b * shade)
    }
    if (geo.index) for (const id of geo.index.array) i.push(offset + id)
    else for (let j = 0; j < position.count; j++) i.push(offset + j)
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, tint: Tint, finish: Finish = 'paint', ry = 0, rz = 0, rx = 0) {
    this.shape(cube, tint, finish, c.set(x, y, z), size.set(w, h, d), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')))
  }
  orb(x: number, y: number, z: number, w: number, h: number, d: number, tint: Tint, finish: Finish = 'paint', rz = 0, rx = 0) {
    this.shape(sphere, tint, finish, c.set(x, y, z), size.set(w, h, d), q.setFromEuler(e.set(rx, 0, rz)))
  }
  beam(from: XYZ, to: XYZ, radius: number, tint: Tint, finish: Finish = 'steel', square = false) {
    a.set(...from); b.set(...to)
    c.lerpVectors(a, b, .5)
    const dir = b.sub(a), length = dir.length()
    if (length < .00001) return
    const k = square ? 2 * radius : radius
    this.shape(square ? cube : tube, tint, finish, c, size.set(k, length, k), q.setFromUnitVectors(UP, dir.normalize()))
  }
  quad(tl: XYZ, bl: XYZ, br: XYZ, tr: XYZ, tint: Tint, finish: Finish = 'paint') {
    const { p, n, c: colors, i } = this.chunk(finish)
    const offset = p.length / 3
    color.set(tint)
    a.set(...tl)
    b.set(...bl).sub(a).cross(c.set(...br).sub(a)).normalize()
    p.push(...tl, ...bl, ...br, ...tr)
    for (let j = 0; j < 4; j++) {
      n.push(b.x, b.y, b.z); colors.push(color.r, color.g, color.b)
    }
    i.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3)
  }
  /** Ribbon on horizontal ground. */
  stripe(x1: number, z1: number, x2: number, z2: number, w: number, tint: Tint, y = .031, finish: Finish = 'matte') {
    const dx = x2 - x1, dz = z2 - z1
    const k = .5 * w / (Math.hypot(dx, dz) || 1), X = k * dz, Z = -k * dx
    this.quad([x1 + X, y, z1 + Z], [x1 - X, y, z1 - Z], [x2 - X, y, z2 - Z], [x2 + X, y, z2 + Z], tint, finish)
  }

  finish(parent: T.Object3D, shadows = true, double = false) {
    const items: T.Mesh[] = []
    for (const [kind, data] of this.chunks) {
      const g = new T.BufferGeometry()
      g.setIndex(data.i)
      g.setAttribute('position', new T.Float32BufferAttribute(data.p, 3))
      g.setAttribute('normal', new T.Float32BufferAttribute(data.n, 3))
      g.setAttribute('color', new T.Float32BufferAttribute(data.c, 3))
      const common = { vertexColors: true, side: double ? T.DoubleSide : T.FrontSide } as const
      const mat = kind === 'lit'
        ? new T.MeshBasicMaterial({ ...common, toneMapped: false })
        : new T.MeshStandardMaterial({ ...common,
          roughness: kind === 'matte' ? .96 : kind === 'glass' ? .14 : kind === 'steel' ? .39 : .62,
          metalness: kind === 'glass' ? .55 : kind === 'steel' ? .52 : .06,
          transparent: kind === 'glass', opacity: kind === 'glass' ? .46 : 1,
          depthWrite: kind !== 'glass',
        })
      const mesh = new T.Mesh(g, mat)
      mesh.name = kind
      mesh.castShadow = shadows && kind !== 'lit' && kind !== 'glass'
      mesh.receiveShadow = kind !== 'lit'
      parent.add(mesh); items.push(mesh)
    }
    this.chunks.clear()
    return items
  }
}

export function painted(w: number, h: number, paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, repeat = false) {
  const sheet = document.createElement('canvas')
  sheet.width = w; sheet.height = h
  paint(sheet.getContext('2d')!, w, h)
  const texture = new T.CanvasTexture(sheet)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  if (repeat) texture.wrapS = texture.wrapT = T.RepeatWrapping
  return texture
}

export function panel(parent: T.Object3D, map: T.Texture, w: number, h: number, position: XYZ, ry = 0, rx = 0, bright = false) {
  const mat = bright ? new T.MeshBasicMaterial({ map, transparent: true, toneMapped: false, alphaTest: .2 })
    : new T.MeshStandardMaterial({ map, transparent: true, roughness: .58, alphaTest: .15, metalness: .08 })
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), mat)
  mesh.receiveShadow = !bright
  mesh.position.set(...position)
  mesh.rotation.set(rx, ry, 0, 'YXZ')
  parent.add(mesh)
  return mesh
}

/** A single contact map, reused under wheels, people, luggage and canopy feet. */
export function shadowMap() {
  return painted(96, 96, ctx => {
    const grad = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
    grad.addColorStop(0, 'rgba(8,13,19,.94)'); grad.addColorStop(.52, 'rgba(11,18,26,.48)')
    grad.addColorStop(1, 'rgba(12,18,23,0)')
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 96, 96)
  })
}
export function shadow(parent: T.Object3D, map: T.Texture, x: number, y: number, z: number, w: number, h: number, opacity = .7) {
  const mat = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity, polygonOffset: true, polygonOffsetFactor: -1 })
  const o = new T.Mesh(new T.PlaneGeometry(w, h), mat)
  o.position.set(x, y, z); o.rotation.x = -pi / 2
  parent.add(o)
  return o
}

/** Free shared resources once, even after several scene changes. */
export function dispose(root: T.Object3D) {
  const geometries = new Set<T.BufferGeometry>()
  const materials = new Set<T.Material>()
  const maps = new Set<T.Texture>()
  root.traverse((obj) => {
    const mesh = obj as T.Mesh
    if (mesh.geometry) geometries.add(mesh.geometry)
    if (mesh.material) for (const mat of [mesh.material].flat()) materials.add(mat)
    if (obj instanceof T.InstancedMesh) obj.dispose()
    if (obj instanceof T.SkinnedMesh) obj.skeleton.dispose()
    if (obj instanceof T.DirectionalLight) obj.shadow.dispose()
  })
  for (const g of geometries) g.dispose()
  for (const m of materials) {
    for (const value of Object.values(m)) if (value instanceof T.Texture) maps.add(value)
    if (m instanceof T.ShaderMaterial) for (const u of Object.values(m.uniforms)) if (u.value instanceof T.Texture) maps.add(u.value)
    m.dispose()
  }
  for (const t of maps) t.dispose()
}
