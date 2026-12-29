/** A small workshop: solid shapes placed where they belong and joined by material, so a whole machine takes a handful of draws. */
import { BufferAttribute, BufferGeometry, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Matrix3, Matrix4, Quaternion, Shape, TubeGeometry, Vector2, Vector3, CatmullRomCurve3 } from 'three'

export type Stuff = 'panel' | 'mill' | 'steel' | 'cast' | 'dark' | 'black' | 'ceramic' | 'copper' | 'glass' | 'coat' | 'bowl' | 'amber' | 'screen'
type Point = readonly [number, number, number]
type Flat = readonly (readonly [number, number])[]
/** Which way the tool marks run on a piece: along an axis, around it, or nowhere. */
export type Grain = 'x' | 'y' | 'z' | 'turned' | null
type Piece = { position: Float32Array; normal: Float32Array; grain: Int8Array; streak: Float32Array; index: ArrayLike<number> | null }
/** One shape per material; screws come as one shape and the many places it goes. */
export type Joined = { stuff: Stuff; shape: BufferGeometry; places?: Matrix4[] }
const Y = new Vector3(0, 1, 0)

/** A block whose edges are planed off; the light runs round them as if they were round. */
function block(w: number, h: number, d: number, soft: number) {
  const half = [w / 2, h / 2, d / 2], position = new Float32Array(72), normal = new Float32Array(72), index: number[] = [], id = (a: number, sign: readonly number[]) => (a * 2 + (sign[a]! > 0 ? 1 : 0)) * 4 + (sign[(a + 1) % 3]! > 0 ? 1 : 0) + (sign[(a + 2) % 3]! > 0 ? 2 : 0), all = [-1, 1]
  const at = (i: number) => new Vector3().fromArray(position, i * 3), facing = (i: number) => new Vector3().fromArray(normal, i * 3), tri = (i: number, j: number, k: number) => { const out = at(j).sub(at(i)).cross(at(k).sub(at(i))).dot(facing(i).add(facing(j)).add(facing(k))); if (out > 0) index.push(i, j, k); else index.push(i, k, j) }, quad = (i: number, j: number, k: number, l: number) => { tri(i, j, k); tri(j, l, k) }
  const corners = all.flatMap(x => all.flatMap(y => all.map(z => [x, y, z] as const)))
  for (const sign of corners) for (let a = 0; a < 3; a++) { const i = id(a, sign) * 3; for (let k = 0; k < 3; k++) { position[i + k] = sign[k]! * (half[k]! - (k === a ? 0 : soft)); normal[i + k] = k === a ? sign[k]! : 0 } }
  for (const sign of corners) { tri(id(0, sign), id(1, sign), id(2, sign)); for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, c = (a + 2) % 3, other = [...sign]; other[c] = 1; if (sign[c]! < 0) quad(id(a, sign), id(a, other), id(b, sign), id(b, other)); if (sign[b]! < 0 && sign[c]! < 0) { const p = [...sign], q = [...sign], r = [...sign]; p[b] = 1; q[c] = 1; r[b] = 1; r[c] = 1; quad(id(a, sign), id(a, p), id(a, q), id(a, r)) } } }
  const shape = new BufferGeometry(); shape.setAttribute('position', new BufferAttribute(position, 3)); shape.setAttribute('normal', new BufferAttribute(normal, 3)); shape.setIndex(index); return shape
}

/** Moves every side of an outline of right angles outwards; the outline runs counter-clockwise. */
export const grown = (outline: Flat, by: number): [number, number][] => outline.map(([x, y], i) => {
  const [a, b] = outline[(i + outline.length - 1) % outline.length]!, [c, d] = outline[(i + 1) % outline.length]!, p = Math.hypot(x - a, y - b), q = Math.hypot(c - x, d - y)
  return [x + by * ((y - b) / p + (d - y) / q), y - by * ((x - a) / p + (c - x) / q)]
})
/** The same outline with its corners rounded. */
export const rounded = (outline: Flat, radius: number, parts = 5): [number, number][] => outline.flatMap(([x, y], i) => {
  const [a, b] = outline[(i + outline.length - 1) % outline.length]!, [c, d] = outline[(i + 1) % outline.length]!, p = Math.hypot(x - a, y - b), q = Math.hypot(c - x, d - y), r = Math.min(radius, p * 0.48, q * 0.48)
  const from = [x - (x - a) / p * r, y - (y - b) / p * r] as const, to = [x + (c - x) / q * r, y + (d - y) / q * r] as const
  return Array.from({ length: parts + 1 }, (_, k): [number, number] => { const t = k / parts, u = 1 - t; return [u * u * from[0] + 2 * u * t * x + t * t * to[0], u * u * from[1] + 2 * u * t * y + t * t * to[1]] })
})

/** The casing is seen in silhouette. Keep its lit screen separate and batch the rest under the same paint. */
export function createKit(detail = 1, casing = false) {
  const bins = new Map<Stuff, Piece[]>(), screws = new Map<Stuff, Matrix4[]>(), fine = detail >= 1, sides_ = (n: number) => fine && !casing ? n : Math.max(8, Math.round(n * 0.6))
  const bends = casing ? 3 : 5
  let made = 0
  const add = (stuff: Stuff, shape: BufferGeometry, place?: Matrix4, grain: Grain = null) => {
    if (casing && stuff !== 'screen') stuff = 'dark'
    const plain = shape, position = plain.attributes.position!.array as Float32Array, normal = plain.attributes.normal!.array as Float32Array, n = position.length / 3, marks = new Int8Array(n * 4), streak = new Float32Array(n * 2)
    // No two pieces come out of the workshop quite alike.
    const seed = Math.round(Math.abs(Math.sin(++made * 12.9898) * 43758.5453) % 1 * 254 - 127), turn = place ? new Matrix3().setFromMatrix4(place) : null, g = new Vector3()
    for (let i = 0; i < n; i++) {
      const x = position[i * 3]!, y = position[i * 3 + 1]!, z = position[i * 3 + 2]!
      if (grain === 'turned') { const r = Math.hypot(x, z); g.set(-z, 0, x); if (r > 1e-5) g.divideScalar(r); streak[i * 2] = r; streak[i * 2 + 1] = y }
      else if (grain) { g.set(grain === 'x' ? 1 : 0, grain === 'y' ? 1 : 0, grain === 'z' ? 1 : 0); streak[i * 2] = grain === 'x' ? y : x; streak[i * 2 + 1] = grain === 'z' ? y : z }
      if (grain) { if (turn) g.applyMatrix3(turn).normalize(); marks[i * 4] = g.x * 127; marks[i * 4 + 1] = g.y * 127; marks[i * 4 + 2] = g.z * 127 }
      marks[i * 4 + 3] = seed
    }
    if (place) { plain.attributes.position!.applyMatrix4(place); plain.attributes.normal!.applyNormalMatrix(new Matrix3().getNormalMatrix(place)) }
    const bin = bins.get(stuff), piece = { position, normal, grain: marks, streak, index: shape.index?.array ?? null }; if (bin) bin.push(piece); else bins.set(stuff, [piece])
  }
  const turned = (at: Point, axis: Point | Vector3 = [0, 1, 0], scale: Point = [1, 1, 1]) => new Matrix4().compose(new Vector3(...at), new Quaternion().setFromUnitVectors(Y, axis instanceof Vector3 ? axis.clone().normalize() : new Vector3(...axis).normalize()), new Vector3(...scale))
  const outlined = (outline: Flat, holes: readonly Flat[] = []) => { const shape = new Shape(outline.map(([x, y]) => new Vector2(x, y))); for (const hole of holes) shape.holes.push(new Shape(hole.map(([x, y]) => new Vector2(x, y)))); return shape }
  const kit = {
    add, turned, fine,
    /** A block with softened edges, brushed along its longest side; `spin` turns it in the plane of the light path. */
    box(stuff: Stuff, [x, y, z]: Point, [w, h, d]: Point, soft = 0.012, spin = 0, grain?: Grain) { add(stuff, block(w, h, d, Math.min(soft, w / 2.01, h / 2.01, d / 2.01)), new Matrix4().makeRotationZ(spin).setPosition(x, y, z), grain === undefined ? (w >= h && w >= d ? 'x' : h >= d ? 'y' : 'z') : grain) },
    /** A round bar standing on `at` along `axis`. */
    rod(stuff: Stuff, at: Point, axis: Point | Vector3, length: number, wide: number, narrow = wide, sides = 28) { const shape = new CylinderGeometry(narrow, wide, length, sides_(sides), 1); shape.translate(0, length / 2, 0); add(stuff, shape, turned(at, axis), 'turned') },
    /** From one point to another. */
    strut(stuff: Stuff, a: Point, b: Point, wide: number, sides = 14) { const from = new Vector3(...a), way = new Vector3(...b).sub(from); kit.rod(stuff, a, way, way.length(), wide, wide, sides) },
    /** A profile of [radius, height] turned around an axis. */
    turn(stuff: Stuff, at: Point, axis: Point | Vector3, profile: Flat, sides = 56, scale: Point = [1, 1, 1]) { add(stuff, new LatheGeometry(profile.map(([r, h]) => new Vector2(r, h)), sides_(sides)), turned(at, axis, scale), 'turned') },
    /** A screw with a round head and a hexagon to turn it by. */
    screw(at: Point, axis: Point | Vector3, size: number, stuff: Stuff = 'steel') { if (casing) return; const place = turned(at, axis, [size, size, size]), all = screws.get(stuff); if (all) all.push(place); else screws.set(stuff, [place]) },
    /** A flange: a flat ring with bolts. */
    flange(stuff: Stuff, at: Point, axis: Point | Vector3, wide: number, hole: number, thick = 0.018, bolts = 12) {
      const soft = Math.min(0.004, thick * 0.3); kit.turn(stuff, at, axis, [[hole, 0], [wide - soft, 0], [wide, soft], [wide, thick - soft], [wide - soft, thick], [hole + soft, thick], [hole, thick - soft], [hole, 0]], 48)
      const m = turned(at, axis), r = hole + (wide - hole) * 0.6, size = Math.min(0.009, (wide - hole) * 0.24), way = axis instanceof Vector3 ? axis : new Vector3(...axis)
      for (let i = 0; i < bolts; i++) { const a = i / bolts * Math.PI * 2, p = new Vector3(Math.cos(a) * r, thick, Math.sin(a) * r).applyMatrix4(m); kit.screw([p.x, p.y, p.z], way, size) }
    },
    pipe(stuff: Stuff, points: readonly Point[], wide: number, sides = 10) { const curve = new CatmullRomCurve3(points.map(p => new Vector3(...p)), false, 'catmullrom', 0.35); add(stuff, new TubeGeometry(curve, points.length * (fine && !casing ? 9 : 6), wide, sides_(sides))) },
    /** A straight run with bends of one radius, as pipes are really laid; `ribs` makes it a bellows hose. */
    run(stuff: Stuff, points: readonly Point[], wide: number, bend = 0.06, sides = 12) {
      const p = points.map(q => new Vector3(...q)), way: Vector3[] = [p[0]!.clone()]
      for (let i = 1; i < p.length - 1; i++) { const a = p[i - 1]!.clone().sub(p[i]!), b = p[i + 1]!.clone().sub(p[i]!), r = Math.min(bend, a.length() * 0.45, b.length() * 0.45), from = p[i]!.clone().addScaledVector(a.normalize(), r), to = p[i]!.clone().addScaledVector(b.normalize(), r); for (let k = 0; k <= bends; k++) { const t = k / bends; way.push(from.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p[i]!, 2 * t * (1 - t)).addScaledVector(to, t * t)) } }
      way.push(p.at(-1)!.clone()); const n = sides_(sides), rings: Vector3[][] = [], side = new Vector3(), up = new Vector3(), ahead = new Vector3(); let old = new Vector3(0.31, 0.87, 0.38)
      way.forEach((w, i) => { ahead.copy(way[Math.min(way.length - 1, i + 1)]!).sub(way[Math.max(0, i - 1)]!).normalize(); side.crossVectors(ahead, old).normalize(); up.crossVectors(side, ahead); old = up.clone(); rings.push(Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2; return new Vector3().addScaledVector(side, Math.cos(a)).addScaledVector(up, Math.sin(a)) })) })
      const position: number[] = [], normal: number[] = [], index: number[] = []
      way.forEach((w, i) => rings[i]!.forEach((v, k) => { position.push(w.x + v.x * wide, w.y + v.y * wide, w.z + v.z * wide); normal.push(v.x, v.y, v.z); if (i + 1 < way.length) { const a = i * n + k, b = i * n + (k + 1) % n; index.push(a, a + n, b, b, a + n, b + n) } }))
      const shape = new BufferGeometry(); shape.setAttribute('position', new BufferAttribute(new Float32Array(position), 3)); shape.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3)); shape.setIndex(index); add(stuff, shape)
    },
    /** A flat outline given thickness along z, with holes of any shape. */
    plate(stuff: Stuff, outline: Flat, z: number, thick: number, holes: readonly Flat[] = [], bevel = 0.004, grain: Grain = 'x') { add(stuff, new ExtrudeGeometry(outlined(outline, holes), { depth: thick - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 1 }), new Matrix4().setPosition(0, 0, z + bevel), grain) },
    /** Everything made so far, one material at a time. */
    *join(): Generator<Joined> {
      const joined = (pieces: readonly Piece[]) => {
        const total = pieces.reduce((n, s) => n + s.position.length / 3, 0), corners = pieces.reduce((n, s) => n + (s.index?.length ?? s.position.length / 3), 0), position = new Float32Array(total * 3), normal = new Int16Array(total * 4), grain = new Int8Array(total * 4), streak = new Float32Array(total * 2), index = new Uint32Array(corners); let at = 0, i = 0
        for (const s of pieces) { const n = s.position.length / 3; position.set(s.position, at * 3); grain.set(s.grain, at * 4); streak.set(s.streak, at * 2); for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) normal[(at + v) * 4 + k] = s.normal[v * 3 + k]! * 32767; if (s.index) for (let c = 0; c < s.index.length; c++) index[i++] = s.index[c]! + at; else for (let c = 0; c < n; c++) index[i++] = c + at; at += n }
        const shape = new BufferGeometry(); shape.setAttribute('position', new BufferAttribute(position, 3)); shape.setAttribute('normal', new BufferAttribute(normal, 4, true)); shape.setAttribute('grain', new BufferAttribute(grain, 4, true)); shape.setAttribute('streak', new BufferAttribute(streak, 2)); shape.setIndex(new BufferAttribute(index, 1)); return shape
      }
      for (const [stuff, pieces] of bins) yield { stuff, shape: joined(pieces) }
      bins.clear()
      for (const [stuff, places] of screws) {
        // A round head with a hexagon to turn it by, sunk in.
        const n = fine ? 12 : 7; add(stuff, new LatheGeometry([[1, 0], [1, 0.62], [0.88, 0.8], [0.56, 0.8], [0.5, 0.3], [0, 0.3]].slice(0, fine ? 6 : 3).concat(fine ? [] : [[0, 0.8]]).map(([r, h]) => new Vector2(r, h)), n), undefined, 'turned')
        yield { stuff, shape: joined(bins.get(stuff)!), places }; bins.clear()
      }
    },
  }
  return kit
}
export type Kit = ReturnType<typeof createKit>
