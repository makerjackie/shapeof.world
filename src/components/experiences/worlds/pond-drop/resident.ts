/** What every neighbour of the Paramecium has in common, and the tools they are drawn with. */
import { BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Vector3, type Group, type Quaternion } from 'three'
import { clamp, type ResidentId } from './model'
import type { glow } from './optics'

export type Resident = {
  id: ResidentId
  group: Group
  at: Vector3
  /** Half its thickness: from close by the lens looks at the front, not at the middle. */
  front: number
  /** Half its length, and the parts so thin that nothing is left of them far out of focus. `wide` is half their width. */
  size: number
  fine?: { wide: number; meshes: Mesh[] }
  /** How the lens turns to see it from its best side. */
  face: Quaternion
  /** Things worth tapping, in its own space. */
  spots: Record<string, Vector3>
  /** A part the lens can go right up to: where it is, how the lens turns to see it, and half the width and height to show. All in its own space. */
  inner?: { at: Vector3; turn: Quaternion; half: readonly [number, number]; /** Told how far the lens has come, 0 to 1. */ open(value: number): void }
  /** What it does when it is touched, and whether it is still at it. */
  poke?(): void
  busy?(): boolean
  /** How many times slower than life it has to be shown right now, when that changes. Below 1 it alone runs faster than life. */
  slow?(): number
  /** True for those that only appear on the way in. */
  late?: boolean
  /** `seconds` run as slow as the picture and `shown` as fast as the viewer's own. `tall` is 1 on an upright phone, where things are better stacked than side by side. */
  update(seconds: number, tall: number, shown: number): void
}

export const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0)
export const adder = (group: Group) => (geometry: BufferGeometry, material: ReturnType<typeof glow>, order: number) => {
  const mesh = new Mesh(geometry, material)
  mesh.renderOrder = order
  mesh.frustumCulled = false
  group.add(mesh)
  return mesh
}
export const instanced = (corners: number[], index: number[], values: Record<string, [number[], number]>) => {
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3))
  geometry.setIndex(index)
  for (const [name, [list, size]] of Object.entries(values)) {
    geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(list), size))
    geometry.instanceCount = list.length / size
  }
  return geometry
}
export const square = [[-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3]] as const
export const ribbon = (segments: number): [number[], number[]] => {
  const corners: number[] = [], index: number[] = []
  for (let i = 0; i <= segments; i++) {
    corners.push(i / segments, -1, 0, i / segments, 1, 0)
    if (i < segments) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  }
  return [corners, index]
}
/** A closed surface wrapped around the x axis. `t` runs from one end to the other and `turn` goes around. */
export function tube(point: (t: number, turn: number, out: Vector3) => Vector3, along: number, around: number) {
  const positions: number[] = [], normals: number[] = [], grid: number[] = [], index: number[] = []
  const p = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3()
  for (let i = 0; i <= along; i++) {
    const t = 0.5 - 0.5 * Math.cos(Math.PI * i / along)
    for (let j = 0; j <= around; j++) {
      const turn = j / around * Math.PI * 2, near = clamp(t, 0.002, 0.998)
      point(t, turn, p); positions.push(p.x, p.y, p.z)
      point(near + 0.0015, turn, a).sub(point(near - 0.0015, turn, b)); point(near, turn + 0.01, c).sub(point(near, turn - 0.01, d))
      a.cross(c).normalize().negate(); normals.push(a.x, a.y, a.z)
      grid.push(t, turn)
      if (i < along && j < around) { const q = i * (around + 1) + j, r = q + around + 1; index.push(q, r, q + 1, r, r + 1, q + 1) }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  geometry.setAttribute('aGrid', new BufferAttribute(new Float32Array(grid), 2))
  geometry.setIndex(index)
  return geometry
}
export const skinVertex = /* glsl */ `
  attribute vec2 aGrid;
  varying vec3 vNormal, vView, vLocal; varying vec2 vGrid;
  void main() { vec4 view = modelViewMatrix * vec4(position, 1.); vNormal = normalMatrix * normal; vView = view.xyz; vLocal = position; vGrid = aGrid; gl_Position = projectionMatrix * view; }
`
