import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type XYZ = [number, number, number]
type Finish = 'paint' | 'steel' | 'wall' | 'light' | 'black' | 'glass'
export const PI = Math.PI, TAU = PI * 2
const up = new T.Vector3(0, 1, 0)
const normal = new T.Matrix3()
const origin = new T.Vector3()
const point = new T.Vector3()
const size = new T.Vector3()
const q = new T.Quaternion()
const e = new T.Euler()
const v = new T.Color()
const swatches: Record<Finish, () => T.Material> = {
  paint: () => new T.MeshStandardMaterial({ vertexColors: true, roughness: .37, metalness: .34, envMapIntensity: .68 }),
  steel: () => new T.MeshStandardMaterial({ vertexColors: true, roughness: .26, metalness: .81, envMapIntensity: 1.14 }),
  wall: () => new T.MeshStandardMaterial({ vertexColors: true, roughness: .92, metalness: .03, envMapIntensity: .24 }),
  light: () => new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  black: () => new T.MeshStandardMaterial({ vertexColors: true, roughness: .66, metalness: .19, envMapIntensity: .29 }),
  glass: () => new T.MeshStandardMaterial({ vertexColors: true, roughness: .12, metalness: .62, envMapIntensity: .97 }),
}

export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function group(parent: T.Object3D, name: string, p?: XYZ) {
  const g = new T.Group()
  g.name = name
  if (p) g.position.set(...p)
  parent.add(g)
  return g
}

export function curve(points: XYZ[], radius = .42) {
  const path = new T.CurvePath<T.Vector3>()
  const knots = points.map(a => new T.Vector3(...a))
  let a = knots[0]
  for (let i = 1; i < knots.length - 1; i++) {
    const o = knots[i], next = knots[i + 1]
    const l1 = a.distanceTo(o), l2 = next.distanceTo(o)
    if (l1 < .001 || l2 < .001) continue
    const corner = Math.min(l1 * .47, l2 * .47, radius)
    const b = o.clone().lerp(a, corner / l1)
    const c = o.clone().lerp(next, corner / l2)
    path.add(new T.LineCurve3(a, b))
    if (corner > 0) path.add(new T.QuadraticBezierCurve3(b, o, c))
    a = c
  }
  path.add(new T.LineCurve3(a, knots[knots.length - 1]))
  return path
}

function curvedMesh(coords: XYZ[], r: number, radius: number, sides: number) {
  // Sample the corners independently, so a long straight run doesn't consume
  // most of the tessellation and turn the two end elbows into sharp mitres.
  const samples: T.Vector3[] = []
  for (const segment of curve(coords, radius).curves) {
    const n = segment instanceof T.LineCurve3 ? 1 : 7
    for (let j = 0; j < n; j++) samples.push(segment.getPoint(j / n))
  }
  samples.push(new T.Vector3(...coords[coords.length - 1]))
  const pos = [], norm = [], index = []
  const t = new T.Vector3(), x = new T.Vector3(), y = new T.Vector3()
  const tPrev = new T.Vector3()
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i]
    const a = point.subVectors(p, samples[Math.max(0, i - 1)]).normalize()
    t.subVectors(samples[Math.min(i + 1, samples.length - 1)], p).normalize().add(a).normalize()
    if (i === 0) {
      x.crossVectors(t, Math.abs(t.y) < .97 ? up : origin.set(1, 0, 0)).normalize()
    } else {
      x.applyQuaternion(q.setFromUnitVectors(tPrev, t))
    }
    y.crossVectors(t, x).normalize()
    tPrev.copy(t)
    for (let k = 0; k < sides; k++) {
      const f = k / sides * TAU
      const n = size.copy(x).multiplyScalar(Math.cos(f)).addScaledVector(y, Math.sin(f))
      norm.push(n.x, n.y, n.z)
      pos.push(p.x + r * n.x, p.y + r * n.y, p.z + r * n.z)
      if (i) {
        const j = i * sides + k, j2 = i * sides + (k + 1) % sides
        index.push(j - sides, j2 - sides, j, j, j2 - sides, j2)
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(norm, 3))
  geometry.setIndex(index)
  return geometry
}

/** A static assembly uses one draw per finish. Repeated fittings are instanced
 * when there are many of the same primitive, leaving only short runs to bake. */
type Piece = { matrix: T.Matrix4; color: number }
type Parts = Map<T.BufferGeometry, Piece[]>
const cube = new T.BoxGeometry()
const cylinders = new Map<number, T.CylinderGeometry>()
function cylinder(n: number) {
  let g = cylinders.get(n)
  if (!g) { g = new T.CylinderGeometry(1, 1, 1, n); cylinders.set(n, g) }
  return g
}
const ball = new T.SphereGeometry(1, 12, 7)
const wheel = new T.TorusGeometry(1, .085, 7, 24)

/** Opaque parts of one assembly move, cast shadows and change focus
 * together. Two bytes at each vertex preserve its roughness and metalness
 * without a separate draw for each finish. Light sources stay separate. */
function coatedParts() {
  const mat = new T.MeshStandardMaterial({ vertexColors: true })
  mat.customProgramCacheKey = () => 'city-coating'
  mat.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec2 coating; varying vec2 vCoat;\n' + shader.vertexShader
      .replace('#include <color_vertex>', '#include <color_vertex>\nvCoat = coating;')
    shader.fragmentShader = 'varying vec2 vCoat;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vCoat.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vCoat.y;')
  }
  return mat
}

export class Workshop {
  bins = new Map<Finish, Parts>()
  put(geom: T.BufferGeometry, color: number, mat: Finish, pos: T.Vector3, rot: T.Quaternion, scale: T.Vector3) {
    let bin = this.bins.get(mat)
    if (!bin) { bin = new Map(); this.bins.set(mat, bin) }
    let objects = bin.get(geom)
    if (!objects) { objects = []; bin.set(geom, objects) }
    objects.push({ color, matrix: new T.Matrix4().compose(pos, rot, scale) })
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, mat: Finish = 'paint', rz = 0, rx = 0, ry = 0) {
    this.put(cube, color, mat, origin.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), size.set(w, h, d))
  }
  ellipsoid(x: number, y: number, z: number, w: number, h: number, d: number, color: number, mat: Finish = 'paint') {
    this.put(ball, color, mat, origin.set(x, y, z), q.identity(), size.set(w, h, d))
  }
  rod(a: XYZ, b: XYZ, r: number, color: number, mat: Finish = 'paint', n = r >= .22 ? 24 : 10) {
    origin.set(...a)
    point.set(...b).sub(origin)
    const length = point.length()
    if (length < .00001) return
    origin.addScaledVector(point, .5)
    this.put(cylinder(n), color, mat, origin, q.setFromUnitVectors(up, point.normalize()), size.set(r, length, r))
  }
  ring(x: number, y: number, z: number, r: number, color: number, mat: Finish = 'paint', axis: 'x' | 'y' | 'z' = 'z') {
    this.put(wheel, color, mat, origin.set(x, y, z), q.setFromEuler(e.set(axis === 'y' ? PI / 2 : 0, axis === 'x' ? PI / 2 : 0, 0)), size.setScalar(r))
  }
  bend(coords: XYZ[], r: number, color: number, mat: Finish = 'paint', radius = r * 2, sides = r >= .2 ? 20 : 10) {
    if (coords.length === 2) { this.rod(coords[0], coords[1], r, color, mat, sides); return }
    this.put(curvedMesh(coords, r, radius, sides), color, mat, origin.set(0, 0, 0), q.identity(), size.setScalar(1))
  }
  /** A pipe collar normal to X, with its gasket and studs visible from either side. */
  flange(x: number, y: number, z: number, r: number, color = 0x96adba, nuts = false) {
    for (const side of [-1, 1]) {
      this.rod([x + side * .019, y, z], [x + side * (.033 + r * .22), y, z], r * 1.22, color, 'steel', 20)
    }
    this.rod([x - .02, y, z], [x + .02, y, z], r * 1.16, 0x132031, 'black', 20)
    if (nuts) for (let i = 0; i < 12; i++) {
      const a = TAU * i / 12, d = .048 + r * .29
      const py = y + r * 1.11 * Math.cos(a), pz = z + r * 1.11 * Math.sin(a)
      this.rod([x - d, py, pz], [x + d, py, pz], r * .064, 0xe4e3cd, 'steel', 6)
    }
  }
  valve(x: number, y: number, z: number, r: number, c: number, hand = 0xe05332) {
    this.ellipsoid(x, y, z, r * 1.45, r * 1.35, r * 1.28, c)
    for (const side of [-1, 1]) this.flange(x + r * 1.52 * side, y, z, r, 0xafc4c9, true)
    this.rod([x, y, z + r], [x, y, z + r * 1.6], r * .67, c)
    this.rod([x, y, z + r * 1.6], [x, y, z + r * 2], r * .15, 0xf7cf91, 'steel')
    const front = z + r * 1.98
    this.ring(x, y, front, r * .89, hand)
    for (let i = 0; i < 5; i++) {
      const theta = i * TAU / 5
      this.rod([x, y, front], [x + Math.cos(theta) * r * .89, y + Math.sin(theta) * r * .89, front], .067 * r, hand, 'paint', 6)
    }
  }
  rail(a: number, b: number, y: number, z: number, color = 0xe9983c) {
    const n = Math.max(1, Math.ceil((b - a) / 2.2))
    for (let i = 0; i <= n; i++) this.rod([a + (b - a) * i / n, y, z], [a + (b - a) * i / n, y + 1.04, z], .039, color, 'paint', 7)
    for (const h of [.52, 1.04]) this.rod([a, y + h, z], [b, y + h, z], .04, color)
  }
  finish(parent: T.Object3D) {
    const opaque: T.BufferGeometry[] = []
    for (const [name, bin] of this.bins) {
      const mat = swatches[name]()
      const loose: T.BufferGeometry[] = []
      for (const [geo, items] of bin) {
        if (items.length >= 48 && geo.attributes.position.count * items.length > 7000) {
          const material = mat.clone()
          material.vertexColors = false
          const mesh = new T.InstancedMesh(geo.clone(), material, items.length)
          mesh.name = parent.name + ' / ' + name
          items.forEach(({ matrix, color }, i) => {
            mesh.setMatrixAt(i, matrix)
            mesh.setColorAt(i, v.setHex(color))
          })
          mesh.computeBoundingSphere()
          parent.add(mesh)
        } else {
          // Bake each small batch in a single typed array.
          const base = geo.attributes.position, normals = geo.attributes.normal
          const vertexCount = base.count * items.length
          const pos = new Float32Array(vertexCount * 3), rgb = new Float32Array(pos.length), ns = new Float32Array(pos.length)
          const ix: number[] = []
          items.forEach(({ matrix, color }, i) => {
            const off = i * base.count
            normal.getNormalMatrix(matrix)
            v.setHex(color)
            for (let k = 0; k < base.count; k++) {
              const at = (off + k) * 3
              point.fromBufferAttribute(base, k).applyMatrix4(matrix).toArray(pos, at)
              point.fromBufferAttribute(normals, k).applyNormalMatrix(normal).toArray(ns, at)
              v.toArray(rgb, at)
            }
            const indices = geo.index
            if (indices) for (let k = 0; k < indices.count; k++) ix.push(off + indices.getX(k))
            else for (let k = 0; k < base.count; k++) ix.push(off + k)
          })
          const bundle = new T.BufferGeometry()
          bundle.setAttribute('position', new T.BufferAttribute(pos, 3))
          bundle.setAttribute('normal', new T.BufferAttribute(ns, 3))
          bundle.setAttribute('color', new T.BufferAttribute(rgb, 3))
          bundle.setIndex(ix)
          if (mat instanceof T.MeshStandardMaterial) {
            const coating = new Uint8Array(vertexCount * 2)
            const r = Math.round(mat.roughness * 255), m = Math.round(mat.metalness * 255)
            for (let i = 0; i < coating.length; i += 2) { coating[i] = r; coating[i + 1] = m }
            bundle.setAttribute('coating', new T.BufferAttribute(coating, 2, true))
            opaque.push(bundle)
          } else loose.push(bundle)
        }
      }
      if (loose.length) {
        const geo = loose.length === 1 ? loose[0] : mergeGeometries(loose)
        const mesh = new T.Mesh(geo, mat)
        mesh.name = parent.name + ' / ' + name
        parent.add(mesh)
      }
    }
    if (opaque.length) {
      const mesh = new T.Mesh(opaque.length === 1 ? opaque[0] : mergeGeometries(opaque), coatedParts())
      mesh.name = parent.name + ' / castings'
      parent.add(mesh)
    }
    this.bins.clear()
  }
}
export function build(parent: T.Object3D, name: string, draw: (kit: Workshop) => void, at?: XYZ) {
  const g = group(parent, name, at)
  const kit = new Workshop()
  draw(kit)
  kit.finish(g)
  return g
}

export function texture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  draw(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function sign(parent: T.Object3D, p: XYZ, w: number, h: number, text: string, base: string, ink: string) {
  const width = 512
  const height = Math.min(256, Math.round(width * h / w))
  const map = texture(width, height, ctx => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, width, height)
    ctx.fillStyle = ink
    ctx.font = '600 ' + Math.floor(height * .58) + 'px system-ui, sans-serif'
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center'
    ctx.fillText(text, width / 2, height * .5, width * .93)
  })
  const face = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, toneMapped: false }))
  face.position.set(...p)
  parent.add(face)
  return face
}

export function glowMap() {
  return texture(128, 128, c => {
    const grad = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [a, strength] of [[0, 1], [.07, .66], [.21, .26], [.51, .062], [1, 0]]) {
      grad.addColorStop(a, 'rgba(255,255,255,' + strength + ')')
    }
    c.fillStyle = grad
    c.fillRect(0, 0, 128, 128)
  })
}

export function glow(parent: T.Object3D, map: T.Texture, p: XYZ, w: number, h: number, color: number, opacity: number) {
  const light = new T.Sprite(new T.SpriteMaterial({
    map, color, opacity, blending: T.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false,
  }))
  light.scale.set(w, h, 1)
  light.position.set(...p)
  parent.add(light)
  return light
}

export function disposeTree(root: T.Object3D) {
  const seen = new Set<{ dispose(): void }>()
  root.traverse(node => {
    if (node instanceof T.InstancedMesh) seen.add(node)
    if (node instanceof T.Sprite || node instanceof T.Mesh || node instanceof T.Points || node instanceof T.Line) {
      if (!(node instanceof T.Sprite)) seen.add(node.geometry)
      const materials: T.Material[] = Array.isArray(node.material) ? node.material : [node.material]
      for (const mat of materials) {
        seen.add(mat)
        for (const value of Object.values(mat)) if (value instanceof T.Texture) seen.add(value)
        if (mat instanceof T.ShaderMaterial) {
          for (const u of Object.values(mat.uniforms)) if (u.value instanceof T.Texture && !u.value.isRenderTargetTexture) seen.add(u.value)
        }
      }
    }
  })
  for (const item of seen) item.dispose()
}
