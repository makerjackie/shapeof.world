import * as T from 'three'
import { NX, NY, NZ } from './anatomy'
import { sectionZ } from './model'
import { contours } from './contours'

export function shellGeometry(field: Uint8Array, channel: 0 | 2, prepared = contours(field, channel)) {
  const { xyz, indices } = prepared
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(xyz, 3))
  g.setIndex(new T.BufferAttribute(indices, 1))
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

/** A smoothly bent inspection plane, sampled on the same grid as the tooth. */
export function cutGeometry() {
  const g = new T.PlaneGeometry(12, 22.6, 80, 126)
  g.translate(0, -3.2, 0)
  const v = g.getAttribute('position')
  // The same bent vertices are used for picking and shading. Sliding the
  // plane only changes the world transform, so oblique rays also hit it.
  for (let i = 0; i < v.count; i++) v.setZ(i, sectionZ(v.getX(i), v.getY(i), 1))
  g.computeBoundingSphere()
  return g
}

export function volumeTexture(data: Uint8Array) {
  const tex = new T.Data3DTexture(data, NX, NY, NZ)
  tex.format = T.RGBAFormat
  tex.type = T.UnsignedByteType
  tex.minFilter = tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

/** A small, repeatable source of filtered surface grain. No image assets. */
export function patinaTexture() {
  const data = new Uint8Array(256 * 256 * 4)
  let seed = 119823457
  for (let i = 0; i < data.length; i++) {
    seed = (1664525 * seed + 1013904223) >>> 0
    data[i] = seed >>> 24
  }
  const tex = new T.DataTexture(data, 256, 256, T.RGBAFormat)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}
