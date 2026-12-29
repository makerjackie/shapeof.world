import * as T from 'three'
import { loadBuilding } from './night/assets'

type Extra = { build: 'man' | 'woman' | 'staff' | 'elder'; x: number; y: number; z: number; yaw: number; coat: string; work?: number }
let figures: ReturnType<typeof loadBuilding> | null = null
/** The same plaster people as in the building, standing still. They turn up a moment after the room does. */
export function cast(people: Extra[]) {
  const root = new T.Group()
  figures ??= loadBuilding().catch(e => { figures = null; throw e })
  void figures.then(({ shapes }) => { for (const p of people) root.add(stand(shapes[p.build], p)) }).catch(() => {})
  return root
}

const skin = new T.Color('#b9927c'), hair = new T.Color('#4c4743'), dark = new T.Color('#33383b'), cap = new T.Color('#a9a59e'), pale = new T.Color('#e3dfd6')
const turn = (p: T.Vector3, n: T.Vector3, y: number, z: number, a: number) => {
  const c = Math.cos(a), s = Math.sin(a), [py, pz, ny, nz] = [p.y - y, p.z - z, n.y, n.z]
  p.y = y + py * c + pz * s; p.z = z + pz * c - py * s; n.y = ny * c + nz * s; n.z = nz * c - ny * s
}
/** Bends the arms the way the building's own shader does, once. */
function stand(source: T.BufferGeometry, { x, y, z, yaw, coat, work = 0 }: Extra) {
  const { position, limb, bend, normal, part } = source.attributes as Record<string, T.BufferAttribute>
  const n = position.count, at = new Float32Array(n * 3), up = new Float32Array(n * 3), tint = new Float32Array(n * 3)
  const p = new T.Vector3(), q = new T.Vector3(), cloth = new T.Color(coat), legs = cloth.clone().multiplyScalar(.45)
  for (let i = 0; i < n; i++) {
    p.set(position.getX(i) * 4 - 2, position.getY(i) * 4 - 2, position.getZ(i) * 4 - 2); q.set(normal.getX(i), normal.getY(i), normal.getZ(i)).normalize()
    if (limb.getX(i) > 1.5) { turn(p, q, 1.14, -.02, bend.getZ(i) * 1.05 * work); turn(p, q, 1.4, -.01, bend.getY(i) * .5 * work) }
    p.toArray(at, i * 3); q.toArray(up, i * 3); ([cloth, legs, skin, hair, dark, cap, pale][part.getX(i)] ?? cloth).toArray(tint, i * 3)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('normal', new T.BufferAttribute(up, 3)); g.setAttribute('color', new T.BufferAttribute(tint, 3)); g.setIndex(source.index)
  const mesh = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .86, metalness: 0 }))
  mesh.position.set(x, y, z); mesh.rotation.y = yaw; mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
