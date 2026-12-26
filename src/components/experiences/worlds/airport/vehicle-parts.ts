import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export type V3 = [number, number, number]

/** One swatch per finish, with extra strips for the vehicle markings. */
const strips = [
  'paint', 'steel', 'rubber', 'glass', 'warning', 'reflector', 'checker', 'grille',
  'bay', 'switches', 'jet', 'bus', 'floor', 'head', 'brake', 'amber',
  'tow', 'tractor', 'loader', 'lift', 'pump', 'shuttle', 'cabin', 'ops',
  'cart1', 'cart2', 'cart3', 'caution', 'rim1', 'rim2', 'rim3', 'rim4',
] as const

type Finish = typeof strips[number]
const strip = (finish: Finish) => strips.indexOf(finish)
const count = strips.length

function markings() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  const w = canvas.width = 512
  const h = 64
  canvas.height = h * count
  const context = canvas.getContext('2d')
  if (!context) return null
  const c = context
  c.fillStyle = 'white'
  c.fillRect(0, 0, w, canvas.height)
  function row(key: Finish, fill: string | CanvasGradient) {
    c.setTransform(1, 0, 0, 1, 0, (count - strip(key) - 1) * h)
    c.fillStyle = fill
    c.fillRect(0, 0, w, h)
  }
  function word(text: string, x: number, ink: string, size: number) {
    c.fillStyle = ink
    c.textBaseline = 'middle'
    c.font = 'bold ' + size + 'px Arial, sans-serif'
    c.fillText(text, x, h * 0.53)
  }
  const glass = c.createLinearGradient(0, 0, 0, h)
  glass.addColorStop(0, '#253949')
  glass.addColorStop(0.34, '#516b7a')
  glass.addColorStop(0.5, '#6c8691')
  glass.addColorStop(0.57, '#374e5a')
  glass.addColorStop(0.78, '#253944')
  glass.addColorStop(1, '#0b151e')
  row('glass', glass)
  // A canopy and ground-reflection band, with pared-down seat and dashboard silhouettes.
  for (let x = 0; x < w; x += 8) {
    const top = 31 + 2 * Math.sin(x * 0.046) + 1.6 * Math.sin(x * 0.32)
    c.fillStyle = '#0a161f3e'
    c.fillRect(x, top, 8, 47 - top)
  }
  for (const x of [64, 341]) {
    c.fillStyle = '#09182753'
    c.beginPath()
    c.roundRect(x + 22, 19, 63, 14, 6)
    c.roundRect(x, 32, 108, 25, 7)
    c.fill()
  }
  c.fillStyle = '#10222d92'
  c.fillRect(0, 51, w, 13)
  c.fillStyle = '#172730a1'
  c.fillRect(0, 0, w, 8)
  for (const x of [112, 156, 402]) {
    c.fillStyle = '#e6faff10'
    c.beginPath()
    c.moveTo(x + 80, 0)
    c.lineTo(x + 112, 0)
    c.lineTo(x + 32, h)
    c.lineTo(x, h)
    c.fill()
  }
  row('warning', '#fdb22a')
  c.fillStyle = '#1d2c33'
  for (let x = -64; x < w; x += 64) {
    c.beginPath()
    c.moveTo(x + 54, 0)
    c.lineTo(x + 86, 0)
    c.lineTo(x + 32, h)
    c.lineTo(x, h)
    c.fill()
  }
  row('reflector', '#eaedef')
  c.fillStyle = '#d73b2d'
  for (let x = 0; x < w; x += 64) c.fillRect(x, 0, 32, h)
  row('checker', '#f6ce38')
  c.fillStyle = '#15202a'
  for (let x = 0; x < w; x += 32) c.fillRect(x, (x / 32 % 2) * 32, 32, 32)
  row('grille', '#13202a')
  c.fillStyle = '#4d626e'
  for (let y = 2; y < h; y += 12) c.fillRect(0, y, w, 4)
  row('bay', '#f4f6f2')
  c.fillStyle = '#e5a338'
  c.beginPath()
  c.moveTo(6, 6)
  c.lineTo(48, 31)
  c.lineTo(94, 20)
  c.lineTo(81, 29)
  c.lineTo(54, 38)
  c.lineTo(69, 57)
  c.lineTo(7, 53)
  c.lineTo(34, 41)
  c.fill()
  word('BAY AIR', 110, '#073d54', 53)
  c.fillStyle = '#087689'
  c.fillRect(342, 22, 170, 13)
  c.fillStyle = '#f4ae42'
  c.fillRect(342, 39, 170, 4)
  const tags: [Finish, string, string][] = [
    ['tow', 'PB', '04'], ['tractor', 'BT', '26'], ['loader', 'BL', '12'],
    ['lift', 'CT', '18'], ['pump', 'RF', '07'], ['shuttle', 'BUS', '23'], ['cabin', 'CS', '16'],
    ['ops', 'OPS', '03'], ['cart1', 'D', '11'], ['cart2', 'D', '12'], ['cart3', 'D', '13'],
  ]
  for (const [label, kind, serial] of tags) {
    row(label, '#09394f')
    c.fillStyle = '#ffc45b'
    c.fillRect(3, 0, 16, h)
    word(kind, 69, '#e8f0f0', 52)
    c.fillStyle = '#6194a3'
    c.fillRect(235, 7, 3, 50)
    word(serial, 274, '#f6f5ed', 57)
    c.fillStyle = '#86aeb9'
    for (let j = 0; j < 17; j++) c.fillRect(404 + 4 * j, 14, j % 3 ? 2 : 3, 29)
  }
  row('caution', '#eae8dd')
  for (let i = 0; i < 5; i++) {
    const x = 53 + i * 101
    c.fillStyle = '#20262a'
    c.beginPath()
    c.moveTo(x, 4)
    c.lineTo(x + 36, 59)
    c.lineTo(x - 36, 59)
    c.fill()
    c.fillStyle = '#f6b039'
    c.beginPath()
    c.moveTo(x, 11)
    c.lineTo(x + 27, 55)
    c.lineTo(x - 27, 55)
    c.fill()
    word('!', x - 5, '#312920', 35)
  }
  row('switches', '#253d48')
  for (let i = 0; i < 6; i++) {
    const x = 47 + i * 83
    c.fillStyle = i === 0 || i === 5 ? '#e55b33' : i === 2 ? '#8acf95' : '#acb5b1'
    c.beginPath()
    c.arc(x, 27, 16, 0, 2 * Math.PI)
    c.fill()
    c.fillStyle = '#c9d8d6'
    c.fillRect(x - 19, 49, 38, 5)
  }
  row('jet', '#b62e25')
  word('J E T    A - 1', 93, '#fff9e7', 53)
  row('bus', '#131d23')
  word('T 1     ›     A 1 2', 58, '#ffbc4e', 57)
  row('floor', '#627079')
  c.fillStyle = '#94a1a8'
  for (let i = 0; i < 64; i++) {
    for (let j = 0; j < 8; j++) c.fillRect(i * 8 + (j % 2) * 4, j * 8, 4, 2)
  }
  // Four contiguous rows at the top hold a radial wheel face. The tyre shoulders
  // and axle are solid geometry. Bolt heads, vents and moulding grooves live here.
  c.setTransform(1, 0, 0, 1, 128, 128)
  function dot(x: number, y: number, r: number, fill: string) {
    c.fillStyle = fill
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
  }
  dot(0, 0, 128, '#252d33')
  for (const [r, col] of [
    [119, '#172027'], [117, '#272f35'], [113, '#343c40'], [110, '#232c31'],
    [100, '#30393d'], [98, '#232c31'], [85, '#141b1e'], [81, '#d1d4cf'],
    [76, '#758891'], [72, '#3d494f'], [63, '#859297'], [53, '#bcc4c6'],
    [39, '#49555b'], [35, '#acb9c0'],
  ] as const) dot(0, 0, r, col)
  for (let i = 0; i < 8; i++) {
    const a = Math.PI * i / 4
    const x = Math.cos(a), y = Math.sin(a)
    dot(x * 60, y * 60 + 1, 8, '#ced6d5')
    dot(x * 60, y * 60, 7, '#1f282d')
    dot(x * 44, y * 44 + 1, 5, '#374249')
    dot(x * 44, y * 44, 3.2, '#d2d6d3')
  }
  dot(0, 0, 26, '#454b50')
  dot(0, 0, 24, '#97a6ae')
  c.fillStyle = '#d5a342'
  c.fillRect(44, 76, 8, 3)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

// Pack surface type and lamp emission in two tiny lookup tables. All fixtures, tyres,
// windows and decals on a rigid section can then be drawn in a single pass.
function lookup(lights: boolean) {
  const data = new Uint8Array(count * 4)
  for (const [i, name] of strips.entries()) {
    const color = lights
      ? name === 'head' ? [255, 228, 185] : name === 'brake' ? [208, 11, 2] :
        name === 'amber' ? [245, 93, 4] : name === 'bus' ? [22, 13, 2] : [0, 0, 0]
      : name.startsWith('rim') ? [0, 151, 44] : name === 'steel' ? [0, 85, 154] : name === 'rubber' ? [0, 211, 0] :
        name === 'glass' ? [0, 49, 74] : [0, 118, 24]
    data.set([...color, 255], i * 4)
  }
  const map = new THREE.DataTexture(data, 1, count)
  map.needsUpdate = true
  return map
}

let sharedPaint: THREE.MeshStandardMaterial | undefined
export function vehiclePaint() {
  if (!sharedPaint) {
    const properties = lookup(false)
    sharedPaint = new THREE.MeshStandardMaterial({
      name: 'GSE · paint, glass & fittings',
      vertexColors: true,
      map: markings(),
      roughness: 1,
      roughnessMap: properties,
      metalness: 1,
      metalnessMap: properties,
      emissive: 0xffffff,
      emissiveIntensity: 0.27,
      emissiveMap: lookup(true),
    })
  }
  return sharedPaint
}

const block = new THREE.BoxGeometry()
const cylinders = new Map<number, THREE.CylinderGeometry>()
const up = new THREE.Vector3(0, 1, 0)
const axis = new THREE.Vector3(0, 0, 1)
const unit = new THREE.Vector3(1, 1, 1)
const identity = new THREE.Quaternion()

/** CPU assembly only. No per-bolt scene graph or materials survive the bake. */
export class Part {
  private positions: number[] = []
  private normals: number[] = []
  private colors: number[] = []
  private uvs: number[] = []
  private indices: number[] = []

  get vertexCount() {
    return this.positions.length / 3
  }

  private append(g: THREE.BufferGeometry, offset: THREE.Vector3, scale: THREE.Vector3,
    turn: THREE.Quaternion, tint: number, finish: Finish) {
    const color = new THREE.Color(tint)
    const p = new THREE.Vector3()
    const n = new THREE.Vector3()
    const { position, normal } = g.attributes
    const base = this.positions.length / 3
    const v = (strip(finish) + 0.5) / count
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).multiply(scale).applyQuaternion(turn).add(offset)
      n.fromBufferAttribute(normal, i).divide(scale).normalize().applyQuaternion(turn)
      this.positions.push(p.x, p.y, p.z)
      this.normals.push(n.x, n.y, n.z)
      this.colors.push(color.r, color.g, color.b)
      this.uvs.push(0.5, v)
    }
    const index = g.getIndex()
    const size = index?.count ?? position.count
    for (let i = 0; i < size; i++) this.indices.push(base + (index ? index.getX(i) : i))
  }

  box(x: number, y: number, z: number, length: number, height: number, width: number,
    tint: number, radius = 0, finish: Finish = 'paint', angle = 0) {
    const rounded = radius > 0
    const geo = rounded ? new RoundedBoxGeometry(length, height, width, 1, radius) : block
    this.append(geo, new THREE.Vector3(x, y, z), rounded ? unit : new THREE.Vector3(length, height, width),
      angle ? new THREE.Quaternion().setFromAxisAngle(axis, angle) : identity, tint, finish)
    if (rounded) geo.dispose()
  }

  tube(a: V3, b: V3, radius: number, tint: number, finish: Finish = 'steel', sides = 8) {
    if (!cylinders.has(sides)) cylinders.set(sides, new THREE.CylinderGeometry(1, 1, 1, sides))
    const start = new THREE.Vector3(...a)
    const end = new THREE.Vector3(...b)
    const scale = new THREE.Vector3(radius, start.distanceTo(end), radius)
    const turn = new THREE.Quaternion().setFromUnitVectors(up, end.clone().sub(start).normalize())
    this.append(cylinders.get(sides)!, start.lerp(end, 0.5), scale, turn, tint, finish)
  }

  /** Orthogonal patch, with u cross v pointing out of the panel. */
  decal(center: V3, u: V3, v: V3, key: Finish, tint = 0xffffff) {
    const color = new THREE.Color(tint)
    const n = new THREE.Vector3(...u).cross(new THREE.Vector3(...v)).normalize()
    const base = this.positions.length / 3
    for (let i = 0; i < 4; i++) {
      const a = (i & 1) - 0.5
      const b = (i >> 1) - 0.5
      for (let k = 0; k < 3; k++) this.positions.push(center[k] + a * u[k] + b * v[k])
      this.normals.push(n.x, n.y, n.z)
      this.colors.push(color.r, color.g, color.b)
      this.uvs.push(0.5 + a * 0.99, (strip(key) + 0.5 + b * 0.91) / count)
    }
    this.indices.push(base, base + 1, base + 3, base, base + 3, base + 2)
  }

  side(s: number, x: number, y: number, z: number, l: number, h: number, key: Finish, tint?: number) {
    this.decal([x, y, z * s], [l * s, 0, 0], [0, h, 0], key, tint)
  }

  end(s: number, x: number, y: number, w: number, h: number, key: Finish) {
    this.decal([x, y, 0], [0, 0, -w * s], [0, h, 0], key)
  }

  tyre() {
    const n = 24
    const profile = [[0.85, -0.49], [0.96, -0.458], [1, -0.318], [1, 0.318], [0.965, 0.447], [0.908, 0.506]]
    const casing = new THREE.LatheGeometry(profile.map(([radius, z]) => new THREE.Vector2(radius, z)), n)
    casing.rotateX(Math.PI / 2)
    this.append(casing, new THREE.Vector3(), unit, identity, 0x202830, 'rubber')
    casing.dispose()
    for (const side of [-1, 1]) {
      const base = this.positions.length / 3
      for (let i = 0; i <= n; i++) {
        const a = (2 * Math.PI * i) / n
        const x = i === n ? 0 : Math.cos(a)
        const y = i === n ? 0 : Math.sin(a)
        const r = side > 0 ? 0.909 : 0.851
        this.positions.push(x * r, y * r, side > 0 ? 0.506 : -0.49)
        this.normals.push(0, 0, side)
        if (side > 0) {
          this.colors.push(1, 1, 1)
          this.uvs.push(0.25 + x * 0.24, 0.9375 + y * 0.06)
        } else {
          this.colors.push(0.017, 0.02, 0.024)
          this.uvs.push(0.5, 0.5 / count)
        }
        if (i < n) this.indices.push(base + n, base + i, base + (i + side + n) % n)
      }
    }
    this.tube([0, 0, 0.506], [0, 0, 0.594], 0.217, 0x697980, 'steel', 12)
    this.tube([0, 0, 0.593], [0, 0, 0.631], 0.158, 0xb4bec1, 'steel', 10)
  }

  bake() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2))
    geometry.setIndex(this.indices)
    geometry.computeBoundingSphere()
    return geometry
  }
}

// Neutral contact occlusion for overcast skies. The scene supplies directional shadows.
let contact: THREE.MeshBasicMaterial | undefined
export function shadowPaint() {
  if (!contact) {
    const size = 48
    const pixels = new Uint8Array(size * size * 4)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const a = (2 * x + 1) / size - 1
        const b = (2 * y + 1) / size - 1
        const falloff = Math.max(0, 1 - (a * a + b * b))
        pixels.set([255, 255, 255, Math.round(falloff ** 1.55 * 255)], (y * size + x) * 4)
      }
    }
    const map = new THREE.DataTexture(pixels, size, size)
    map.magFilter = THREE.LinearFilter
    map.minFilter = THREE.LinearFilter
    map.needsUpdate = true
    contact = new THREE.MeshBasicMaterial({
      color: 0x0c1823, transparent: true, opacity: 0.55, depthWrite: false,
      map, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    })
  }
  return contact
}

export function underbody(spots: [number, number, number, number][]) {
  const geo = new THREE.BufferGeometry()
  const positions: number[] = [], uvs: number[] = [], index: number[] = []
  for (const [x, z, length, width] of spots) {
    const base = positions.length / 3
    for (let i = 0; i < 4; i++) {
      const a = i & 1, b = i >> 1
      positions.push(x + length * (a - 0.5), 0.032, z - width * (b - 0.5))
      uvs.push(a, b)
    }
    index.push(base, base + 1, base + 3, base, base + 3, base + 2)
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(index)
  return geo
}

/** Unit wheel with its visible hub on local +Z. Reused at every radius and track. */
let wheel: THREE.BufferGeometry | undefined
export function tyreGeometry() {
  if (!wheel) {
    const p = new Part()
    p.tyre()
    wheel = p.bake()
  }
  return wheel
}
