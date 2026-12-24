/** A small workshop: solid shapes placed where they belong and joined by material, so a whole machine takes a handful of draws. */
import { BufferAttribute, BufferGeometry, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Matrix4, Quaternion, Shape, TubeGeometry, Vector2, Vector3, CatmullRomCurve3 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export type Stuff = 'white' | 'steel' | 'dark' | 'cast' | 'copper' | 'glass' | 'coat' | 'black' | 'cut' | 'amber' | 'screen'
type Point = readonly [number, number, number]
const Y = new Vector3(0, 1, 0)

export function createKit() {
  const bins = new Map<Stuff, BufferGeometry[]>()
  const add = (stuff: Stuff, shape: BufferGeometry, place?: Matrix4) => {
    const plain = shape.index ? shape.toNonIndexed() : shape; for (const name of Object.keys(plain.attributes)) if (name !== 'position' && name !== 'normal') plain.deleteAttribute(name)
    if (place) plain.applyMatrix4(place); const bin = bins.get(stuff); if (bin) bin.push(plain); else bins.set(stuff, [plain])
  }
  const turned = (at: Point, axis: Point | Vector3 = [0, 1, 0], scale: Point = [1, 1, 1]) => new Matrix4().compose(new Vector3(...at), new Quaternion().setFromUnitVectors(Y, axis instanceof Vector3 ? axis.clone().normalize() : new Vector3(...axis).normalize()), new Vector3(...scale))
  const kit = {
    add, turned,
    /** A block with softened edges; `spin` turns it in the plane of the light path. */
    box(stuff: Stuff, [x, y, z]: Point, [w, h, d]: Point, soft = 0.012, spin = 0) { add(stuff, new RoundedBoxGeometry(w, h, d, 2, Math.min(soft, w / 2.01, h / 2.01, d / 2.01)), new Matrix4().makeRotationZ(spin).setPosition(x, y, z)) },
    /** A round bar standing on `at` along `axis`. */
    rod(stuff: Stuff, at: Point, axis: Point | Vector3, length: number, wide: number, narrow = wide, sides = 28) { const shape = new CylinderGeometry(narrow, wide, length, sides, 1); shape.translate(0, length / 2, 0); add(stuff, shape, turned(at, axis)) },
    /** From one point to another. */
    strut(stuff: Stuff, a: Point, b: Point, wide: number, sides = 14) { const from = new Vector3(...a), way = new Vector3(...b).sub(from); kit.rod(stuff, a, way, way.length(), wide, wide, sides) },
    /** A profile of [radius, height] turned around an axis; `open` leaves part of the turn away. */
    turn(stuff: Stuff, at: Point, axis: Point | Vector3, profile: readonly (readonly [number, number])[], sides = 56, scale: Point = [1, 1, 1]) { add(stuff, new LatheGeometry(profile.map(([r, h]) => new Vector2(r, h)), sides), turned(at, axis, scale)) },
    /** A flange: a flat ring with bolts. */
    flange(stuff: Stuff, at: Point, axis: Point | Vector3, wide: number, hole: number, thick = 0.018, bolts = 12) {
      kit.turn(stuff, at, axis, [[hole, 0], [wide - 0.002, 0], [wide, 0.002], [wide, thick - 0.002], [wide - 0.002, thick], [hole, thick], [hole, 0]], 48)
      const m = turned(at, axis), r = hole + (wide - hole) * 0.62, size = Math.min(0.007, (wide - hole) * 0.22)
      for (let i = 0; i < bolts; i++) { const a = i / bolts * Math.PI * 2, bolt = new CylinderGeometry(size, size, 0.008, 6); bolt.translate(Math.cos(a) * r, thick + 0.004, Math.sin(a) * r); add('dark', bolt, m) }
    },
    pipe(stuff: Stuff, points: readonly Point[], wide: number, sides = 10) { const curve = new CatmullRomCurve3(points.map(p => new Vector3(...p)), false, 'catmullrom', 0.35); add(stuff, new TubeGeometry(curve, points.length * 9, wide, sides)) },
    /** A flat outline given thickness along z. */
    plate(stuff: Stuff, outline: readonly (readonly [number, number])[], z: number, thick: number, holes: readonly (readonly [x: number, y: number, r: number])[] = [], bevel = 0.004) {
      const shape = new Shape(outline.map(([x, y]) => new Vector2(x, y)))
      for (const [x, y, r] of holes) { const hole = new Shape(); hole.absarc(x, y, r, 0, Math.PI * 2, true); shape.holes.push(hole) }
      add(stuff, new ExtrudeGeometry(shape, { depth: thick, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 36 }), new Matrix4().setPosition(0, 0, z))
    },
    /** One geometry per material. */
    join() {
      return [...bins].map(([stuff, shapes]) => {
        const total = shapes.reduce((n, s) => n + s.attributes.position!.count, 0), position = new Float32Array(total * 3), normal = new Float32Array(total * 3); let at = 0
        for (const s of shapes) { position.set(s.attributes.position!.array, at); normal.set(s.attributes.normal!.array, at); at += s.attributes.position!.count * 3; s.dispose() }
        const joined = new BufferGeometry(); joined.setAttribute('position', new BufferAttribute(position, 3)); joined.setAttribute('normal', new BufferAttribute(normal, 3)); return { stuff, shape: joined }
      })
    },
  }
  return kit
}
export type Kit = ReturnType<typeof createKit>
