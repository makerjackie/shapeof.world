import * as T from 'three'
import { randomSequence } from './load'

/** Sparse guard hairs break the silhouette of the tabby in the last close-up.
 * The three vertices of a tuft carry the coat colour and baked occlusion of
 * its root. No transparency, alpha sorting or texture maps. */
export function coat(skin: T.Mesh, face: boolean) {
  const g = skin.geometry
  const { position, normal, finish, kind } = g.attributes
  const n = face ? 15600 : 26100
  const xyz = new Float32Array(9 * n),
    normals = new Float32Array(9 * n)
  const colors = new Uint8Array(12 * n),
    types = new Uint8Array(3 * n)
  const p = new T.Vector3(),
    q = new T.Vector3(),
    axis = new T.Vector3(),
    side = new T.Vector3(),
    tip = new T.Vector3()
  const random = randomSequence(face ? 22 : 156)
  const ids = g.index!
  for (let i = 0; i < n; i++) {
    const j = 3 * Math.floor((random() * ids.count) / 3)
    const a = ids.getX(j),
      b = ids.getX(j + 1),
      c = ids.getX(j + 2)
    if (kind.getX(a) !== 15) continue
    const u = Math.sqrt(random()),
      v = random() * u
    p.fromBufferAttribute(position, a)
      .multiplyScalar(1 - u)
      .addScaledVector(q.fromBufferAttribute(position, b), v)
      .addScaledVector(q.fromBufferAttribute(position, c), u - v)
    axis.fromBufferAttribute(normal, a).normalize()
    const length = (0.53 + random() * 0.62) * (face ? 0.0051 : 0.009)
    const wide = length * (0.113 + 0.087 * random())
    tip.set(face ? p.x * 17 : 1.38, p.y > (face ? 0.022 : 0.16) ? 0.741 : -1.18, -0.522 + random() * 0.342)
    tip.addScaledVector(axis, 0.616 - tip.dot(axis)).normalize()
    side.crossVectors(tip, axis).normalize()
    p.addScaledVector(axis, -0.00054)
    q.copy(p)
      .addScaledVector(side, wide)
      .toArray(xyz, i * 9)
    q.copy(p)
      .addScaledVector(side, -wide)
      .toArray(xyz, i * 9 + 3)
    q.copy(p)
      .addScaledVector(tip, length)
      .toArray(xyz, i * 9 + 6)
    const tone = 0.67 + 0.561 * random()
    for (let k = 0; k < 3; k++) {
      const shade = tone * (k === 2 ? 1.214 : 0.829)
      axis.toArray(normals, i * 9 + k * 3)
      colors.set(
        [
          Math.min(255, finish.getX(a) * 255 * shade),
          Math.min(255, finish.getY(a) * 255 * shade),
          Math.min(255, finish.getZ(a) * 255 * shade),
          finish.getW(a) * 255,
        ],
        i * 12 + k * 4,
      )
      types[3 * i + k] = 15
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(xyz, 3))
  geometry.setAttribute('normal', new T.BufferAttribute(normals, 3))
  geometry.setAttribute('kind', new T.BufferAttribute(types, 1))
  geometry.setAttribute('finish', new T.BufferAttribute(colors, 4, true))
  const tufts = new T.Mesh(geometry, skin.material)
  tufts.visible = false
  skin.add(tufts)
  return tufts
}
