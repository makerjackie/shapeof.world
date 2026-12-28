/** Gathers shapes by material, so that a thousand parts are a handful of draws. */
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export class Kit {
  private parts = new Map<T.Material, T.BufferGeometry[]>()
  add(material: T.Material, shape: T.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    const g = shape.index ? shape.toNonIndexed() : shape.clone(); shape.dispose(); for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n)
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz)).setPosition(x, y, z)); const list = this.parts.get(material) ?? []; list.push(g); this.parts.set(material, list); return this
  }
  build(into: T.Object3D, shade = true) { for (const [material, list] of this.parts) { const mesh = new T.Mesh(mergeGeometries(list), material); list.forEach(g => g.dispose()); mesh.castShadow = mesh.receiveShadow = shade; into.add(mesh) } }
}
export const box = (x: number, y: number, z: number, r = .004) => new RoundedBoxGeometry(x, y, z, 3, Math.min(r, x / 2.01, y / 2.01, z / 2.01))
export const rod = (r: number, h: number, n = 20) => new T.CylinderGeometry(r, r, h, n)
