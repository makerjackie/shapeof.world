/** The element of each close-up, taken out and shown as the metal it is on its own.
 * Its atoms stream from where it works in the part, and the lump grows where they gather.
 * All of it follows the slider, so it can be put back. The lumps are not to scale. */
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ease, mix } from './model'
import type { PartId } from './words'

type V3 = [number, number, number]
type Kind = 'Al' | 'In' | 'Ir' | 'Au' | 'Ga' | 'Nd' | 'Li' | 'Cu' | 'malachite'
const TAU = Math.PI * 2, ATOMS = 420
const rnd = (i: number) => { const a = Math.sin(i * 917.31 + 3.7) * 43758.5; return a - Math.floor(a) }

/** A body given by the distance to its surface in every direction. Normals come from the surface, so edges stay crisp. */
function solid(radius: (d: T.Vector3) => number, detail: number, stretch: V3 = [1, 1, 1]) {
  const g = new T.IcosahedronGeometry(1, detail), p = g.getAttribute('position'), n = g.getAttribute('normal')
  const d = new T.Vector3(), u = new T.Vector3(), w = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), q = new T.Vector3(), s = new T.Vector3(...stretch)
  const at = (from: T.Vector3, to: T.Vector3) => to.copy(from).normalize().multiplyScalar(radius(q.copy(from).normalize())).multiply(s)
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize()
    u.set(Math.abs(d.y) < .9 ? 0 : 1, Math.abs(d.y) < .9 ? 1 : 0, 0).cross(d).normalize()
    w.crossVectors(d, u)
    at(d, a); at(u.multiplyScalar(.02).add(d), b); at(w.multiplyScalar(.02).add(d), c)
    b.sub(a); c.sub(a); b.cross(c).normalize()
    if (b.dot(d) < 0) b.negate()
    p.setXYZ(i, a.x, a.y, a.z); n.setXYZ(i, b.x, b.y, b.z)
  }
  return g
}
/** Flat faces, each a direction and its distance, meeting in edges as sharp as `edge`. */
const faces = (list: readonly (readonly [number, number, number, number])[], edge: number) => {
  const sides = list.map(([x, y, z, h]) => new T.Vector3(x, y, z).normalize().multiplyScalar(1 / h))
  return (d: T.Vector3) => { let sum = 0; for (const n of sides) { const k = d.dot(n); if (k > 0) sum += k ** edge } return sum ** (-1 / edge) }
}
const waves = (d: T.Vector3, f: number, s: number) =>
  Math.sin(d.x * f + s) * Math.cos(d.y * f * 1.21 + s * 1.7) + .6 * Math.sin(d.z * f * 1.1 + d.x * f * .7 + s * .6)
const cluster = (parts: { g: T.BufferGeometry; at: V3; size: number; turn: V3 }[]) => {
  for (const { g, at, size, turn } of parts) g.rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]).scale(size, size, size).translate(...at)
  const all = mergeGeometries(parts.map(q => q.g))
  parts.forEach(q => q.g.dispose())
  return all
}

const shapes: Record<Kind, () => T.BufferGeometry> = {
  // A small cast ingot.
  Al: () => solid(faces([[0, 1, 0, .4], [0, -1, 0, .44], [1, .3, 0, 1.2], [-1, .3, 0, 1.2], [0, .34, 1, .62], [0, .34, -1, .62]], 34), 30),
  // Soft enough to cut with a knife, so nothing on it is sharp.
  In: () => solid(d => faces([[1, .1, 0, 1.1], [-1, 0, .1, 1.05], [0, 1, .1, .5], [0, -1, 0, .5], [.1, 0, 1, .66], [0, .1, -1, .66]], 9)(d) * (1 + .03 * waves(d, 4, 1)), 26),
  // Grown crystals: octahedra with their corners cut.
  Ir: () => cluster(Array.from({ length: 9 }, (_, i) => {
    const eight: [number, number, number, number][] = []
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) eight.push([x, y, z, .66])
    for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) eight.push([x, y, z, .84])
    const a = i * 2.4, r = i ? .56 : 0
    return { g: solid(faces(eight, 60), 12), at: [Math.cos(a) * r, (rnd(i) - .5) * .8, Math.sin(a) * r] as V3, size: i ? .3 + .26 * rnd(i + 9) : .8, turn: [rnd(i + 3) * 3, rnd(i + 5) * 3, rnd(i + 7) * 3] as V3 }
  })),
  // A water-worn nugget.
  Au: () => solid(d => 1 + .13 * waves(d, 2.3, 4) + .07 * waves(d, 5.2, 2) + .025 * waves(d, 12, 7), 34, [1.2, .82, .78]),
  // It melts in the hand: a fat drop with a flat foot.
  Ga: () => cluster([
    { g: solid(d => (1 + (Math.max(0, -d.y) / .5) ** 14) ** (-1 / 14), 30, [1.05, .78, 1.05]), at: [0, 0, 0], size: 1, turn: [0, 0, 0] },
    { g: solid(() => 1, 14, [1, .8, 1]), at: [1.24, -.26, .3], size: .2, turn: [0, 0, 0] },
    { g: solid(() => 1, 14, [1, .8, 1]), at: [-1.12, -.3, .52], size: .13, turn: [0, 0, 0] },
  ]),
  // A broken piece, already dull where air has reached it.
  Nd: () => solid(d => faces(Array.from({ length: 17 }, (_, i) => {
    const y = 1 - 2 * (i + .5) / 17, a = i * 2.39996 + rnd(i), r = Math.sqrt(1 - y * y)
    return [Math.cos(a) * r, y, Math.sin(a) * r, .72 + .32 * rnd(i + 20)] as const
  }), 40)(d) * (1 + .014 * waves(d, 3.4, 3)), 32, [1.1, .92, .96]),
  // Cut from a rod.
  Li: () => solid(d => (Math.hypot(d.x, d.z) ** 18 / .56 ** 18 + (Math.abs(d.y + .16 * d.x) / 1.08) ** 18) ** (-1 / 18) * (1 + .01 * waves(d, 3.1, 1)), 32),
  // Native copper grows in knobs and branches.
  Cu: () => cluster(Array.from({ length: 17 }, (_, i) => {
    const a = i * 1.9, h = (i / 16 - .5) * 1.7, r = .34 * Math.sin((i / 16) * Math.PI) + .22 * rnd(i + 31)
    return { g: solid(d => 1 + .16 * waves(d, 3.1, i) + .06 * waves(d, 8, i * 2), 10), at: [Math.cos(a) * r + .2 * Math.sin(h * 2), h, Math.sin(a) * r * .8] as V3, size: .27 + .2 * rnd(i + 50), turn: [i, i * 2, 0] as V3 }
  })),
  // Rounded like a bunch of grapes, banded inside.
  malachite: () => solid(d => {
    let top = .8
    for (let i = 0; i < 15; i++) { const y = 1 - 2 * (i + .5) / 15, a = i * 2.39996, r = Math.sqrt(1 - y * y), k = Math.cos(a) * r * d.x + y * d.y + Math.sin(a) * r * d.z; top = Math.max(top, .72 + (.26 + .1 * rnd(i)) * Math.sqrt(Math.max(0, 1 - (Math.abs(1 - k) / .19) ** 1.1))) }
    return top
  }, 34, [1.12, .9, .95]),
}
const looks: Record<Kind, { color: string; rough: number; hue: string }> = {
  Al: { color: '#dfe3e8', rough: .3, hue: '#bfe0ff' }, In: { color: '#e4e6ea', rough: .15, hue: '#a8d8ff' }, Ir: { color: '#f1ece0', rough: .13, hue: '#ffc9a0' },
  Au: { color: '#ffc258', rough: .2, hue: '#ffbd45' }, Ga: { color: '#d3dae4', rough: .035, hue: '#b8f0ff' }, Nd: { color: '#c3bba9', rough: .36, hue: '#ffd08a' },
  Li: { color: '#cfd0d2', rough: .4, hue: '#ff97a4' }, Cu: { color: '#f0905e', rough: .24, hue: '#ff9a5c' }, malachite: { color: '#ffffff', rough: .3, hue: '#52e6a4' },
}
function look(kind: Kind, lit: boolean) {
  const { color, rough } = looks[kind], stone = kind === 'malachite'
  const m = new T.MeshStandardMaterial({ color, roughness: rough, metalness: stone ? 0 : lit ? 1 : .43, envMapIntensity: stone ? .7 : 1.25 })
  if (stone) m.onBeforeCompile = s => {
    s.vertexShader = 'varying vec3 vBand;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBand = position;')
    s.fragmentShader = 'varying vec3 vBand;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec3 b = vBand; float r = length(b) * 9. + sin(b.x * 5. + b.y * 3.) * .55 + sin(b.z * 6. - b.y * 4.) * .45;
      float band = .5 + .5 * sin(r * 6.2832 * .62), fine = .5 + .5 * sin(r * 23.);
      diffuseColor.rgb = mix(mix(vec3(.004, .062, .035), vec3(.012, .19, .10), fine), vec3(.10, .52, .30), smoothstep(.42, .95, band) * (.72 + .28 * fine));`)
  }
  return m
}

type Sample = {
  kind: Kind
  /** Where the atoms leave from: middle, half width and half height, depth. */
  from: [number, number, number, number, number][]
  /** Where the lump hangs beside the part, across and up as the camera first sees it, and its size: wide and upright screens. */
  wide: V3; tall: V3
  start?: number
}
/** Glass is not here: its potassium goes in rather than out. */
export const samples: Partial<Record<PartId, Sample>> = {
  touch: { kind: 'In', from: [[0, 0, 3.1, 6.8, .42]], wide: [6.6, 2, 1.95], tall: [5.4, 2.6, 1.45] },
  screen: { kind: 'Ir', from: [[0, -2.46, 1.5, 1.5, .42]], wide: [6.5, 1.5, 1.9], tall: [5.4, 2.2, 1.45] },
  frame: { kind: 'Al', from: [[-3.3, 0, .1, 6.6, .4], [3.3, 0, .1, 6.6, .4], [0, 7, 3, .1, .4], [0, -7, 3, .1, .4]], wide: [7, -1.7, 1.95], tall: [5.4, -2.2, 1.45] },
  board: { kind: 'Au', from: [[0, 3.22, 2.8, .07, .2]], wide: [4.6, 1.9, .8], tall: [2.2, 3.7, .8], start: .2 },
  chip: { kind: 'Ga', from: [[-2.88, 5.86, .22, .18, .2]], wide: [1.75, 1.5, .44], tall: [1.1, 1.75, .44], start: .2 },
  camera: { kind: 'Nd', from: [[-1.42, 6.98, .3, .06, -1.7], [1.42, 6.98, .3, .06, -1.7]], wide: [3.4, .9, .64], tall: [1.7, 2.3, .64] },
  battery: { kind: 'Li', from: [[0, -1.2, 2.4, 2.4, 1.3]], wide: [5.4, 1.2, 1.35], tall: [2.2, 5.5, 1.2] },
  coil: { kind: 'Cu', from: [[0, -.7, 1.7, 1.7, -.4]], wide: [-4.4, 2.5, 1.15], tall: [3.1, 3.7, 1.1] },
  motor: { kind: 'Nd', from: [[2.22, -5.75, .5, .3, .5]], wide: [1.6, .5, .36], tall: [.7, 1.15, .36] },
  speaker: { kind: 'Nd', from: [[-2.05, -5.72, .55, .45, .3]], wide: [1.95, .25, .42], tall: [.9, 1.7, .4] },
  back: { kind: 'malachite', from: [[0, 0, 3, 6.4, -.6]], wide: [6.7, 1.3, 2], tall: [5.4, 2, 1.55] },
}
/** On the back cover the stone itself turns into the metal in it. */
export const smelted = (drive: number) => ease(.6, .84, drive)

export class Specimens {
  readonly group = new T.Group()
  readonly at = new T.Vector3()
  radius = 0
  /** 0 it is all in the part, 1 it is all out. */
  out = 0
  private lumps = new Map<Kind, T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>>()
  private dust: T.Points<T.BufferGeometry, T.ShaderMaterial>
  private shown: PartId | null = null
  private turn = new T.Quaternion()
  private euler = new T.Euler()
  private side = new T.Vector3()
  private low = new T.Vector3()

  constructor(private lit: boolean) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(ATOMS * 3), 3))
    g.setAttribute('seed', new T.BufferAttribute(Float32Array.from({ length: ATOMS * 3 }, (_, i) => rnd(i)), 3))
    this.dust = new T.Points(g, new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uHead: { value: 0 }, uTo: { value: new T.Vector3() }, uBend: { value: new T.Vector3() }, uWide: { value: 1 }, uTime: { value: 0 }, uHue: { value: new T.Color() }, uTall: { value: 900 }, uOn: { value: 1 } },
      vertexShader: /* glsl */`attribute vec3 seed; uniform float uHead, uWide, uTime, uTall, uOn; uniform vec3 uTo, uBend; varying float vOn;
        void main() {
          float t = fract(seed.x + uTime * .2 * (.7 + .6 * seed.y)), k = t * t * (3. - 2. * t), arc = 4. * k * (1. - k);
          vec3 p = mix(position, uTo + (seed.zxy - .5) * uWide * .9, k) + uBend * arc * (.7 + .6 * seed.z) + (seed.yzx - .5) * uWide * .8 * arc;
          vOn = uOn * pow(sin(3.1416 * t), .7) * (.3 + .7 * seed.z) * smoothstep(uHead, uHead - .1, t);
          vec4 e = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * e;
          gl_PointSize = uWide * (.1 + .16 * seed.y) * projectionMatrix[1][1] * uTall / -e.z;
        }`,
      fragmentShader: 'uniform vec3 uHue; varying float vOn; void main() { float d = length(gl_PointCoord - .5) * 2., c = exp(-d * d * 5.) * vOn; if (c < .004) discard; gl_FragColor = vec4(uHue * c * 1.9 + vec3(pow(clamp(1. - d, 0., 1.), 6.) * vOn * 1.2), 1.); }',
    }))
    this.dust.frustumCulled = false
    this.dust.renderOrder = 8
    this.dust.onBeforeRender = gl => { this.dust.material.uniforms.uTall.value = gl.domElement.height / 2 }
    this.group.add(this.dust)
    this.group.visible = false
  }
  private lump(kind: Kind) {
    let m = this.lumps.get(kind)
    if (!m) {
      m = new T.Mesh(shapes[kind](), look(kind, this.lit))
      m.frustumCulled = false
      this.lumps.set(kind, m)
      this.group.add(m)
    }
    return m
  }
  hide() { this.group.visible = false; this.shown = null; this.out = 0 }
  /** Returns the space it takes up by now, so that the camera makes room as it comes out. */
  update(id: PartId, drive: number, view: { yaw: number; pitch: number; roll: number; centre: T.Vector3 }, tall: boolean, time: number, still: boolean, room: T.Box3) {
    const s = samples[id]
    if (!s) { this.hide(); return }
    const out = this.out = ease(s.start ?? .06, .86, drive)
    this.group.visible = out > 0
    this.turn.setFromEuler(this.euler.set(view.pitch, view.yaw, view.roll, 'YXZ')).invert()
    const [x, y, size] = tall ? s.tall : s.wide
    this.radius = size
    this.at.copy(this.side.set(x, y, size * .6).applyQuaternion(this.turn)).add(view.centre)
    if (this.shown !== id) {
      this.shown = id
      const p = this.dust.geometry.getAttribute('position') as T.BufferAttribute
      for (let i = 0; i < ATOMS; i++) {
        const [cx, cy, w, h, z] = s.from[i % s.from.length]
        p.setXYZ(i, cx + (rnd(i * 3 + 1) * 2 - 1) * w, cy + (rnd(i * 3 + 2) * 2 - 1) * h, z)
      }
      p.needsUpdate = true
    }
    const ore = s.kind === 'malachite', melted = ore ? smelted(drive) : 0
    const u = this.dust.material.uniforms, grown = ease(.36, .92, out)
    u.uHead.value = 1.15 * ease(0, .62, out)
    u.uOn.value = mix(1, .5, ease(.8, 1, out)) + (ore ? .7 * 4 * melted * (1 - melted) : 0)
    u.uTo.value.copy(this.at)
    u.uBend.value.set(0, .16, .34).multiplyScalar(Math.hypot(x, y)).applyQuaternion(this.turn)
    u.uWide.value = size
    u.uTime.value = still ? 1.7 : time
    u.uHue.value.set(looks[melted > .5 ? 'Cu' : s.kind].hue)
    for (const m of this.lumps.values()) m.visible = false
    for (const [kind, share] of [[s.kind, 1 - melted], [ore ? 'Cu' : null, melted]] as const) {
      const scale = size * grown * share
      if (!kind || scale < .004) continue
      const m = this.lump(kind)
      m.visible = true
      m.position.copy(this.at)
      m.scale.setScalar(scale)
      m.quaternion.copy(this.turn).multiply(tilt.setFromEuler(this.euler.set(.32, (still ? .6 : time * .42 + .6) % TAU, .12, 'XYZ')))
    }
    if (out > 0) {
      const near = ease(0, .5, out), reach = size * 1.35 * near
      this.low.copy(view.centre).lerp(this.at, near)
      room.expandByPoint(this.side.copy(this.low).addScalar(reach))
      room.expandByPoint(this.side.copy(this.low).addScalar(-reach))
    }
  }
  dispose() {
    this.group.removeFromParent()
    this.dust.geometry.dispose(); this.dust.material.dispose()
    for (const m of this.lumps.values()) { m.geometry.dispose(); m.material.dispose() }
  }
}
const tilt = new T.Quaternion()
