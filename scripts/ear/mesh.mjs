// Offline utilities only. Input scans and adaptation notices are listed in the world's SOURCES.md.
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { createRequire } from 'node:module'
import { MeshoptEncoder } from 'meshoptimizer/encoder'
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js'
import { BufferAttribute, BufferGeometry, Vector3 } from 'three'

export const { MeshBVH } = createRequire(import.meta.resolve('@react-three/drei'))('three-mesh-bvh')
export function load(path) {
  const buf = readFileSync(path)
  const mesh = new PLYLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length))
  mesh.deleteAttribute('color')
  return mesh
}
export const each = (n, fn) => Array.from({ length: n }, (_, i) => fn(i))
export function surface(points, cells) {
  const g = new BufferGeometry()
  const p = new Float32Array(3 * points.length)
  points.forEach((v, i) => v.toArray(p, i * 3))
  g.setAttribute('position', new BufferAttribute(p, 3))
  g.setIndex(Array.isArray(cells) ? cells : new BufferAttribute(cells, 1))
  g.computeVertexNormals()
  return g
}
export function adjacency(points, cells) {
  const list = points.map(() => new Set())
  for (let i = 0; i < cells.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = cells[i + k],
        b = cells[i + ((k + 1) % 3)]
      list[a].add(b)
      list[b].add(a)
    }
  return list.map((a) => [...a])
}
export function relax(points, near, weight, iterations) {
  for (let j = 0; j < iterations; j++) {
    const result = points.map((v, i) => {
      const a = weight(v, i, j)
      if (a === 0 || near[i].length === 0) return v
      const p = new Vector3()
      for (const k of near[i]) p.add(points[k])
      return p.multiplyScalar(a / near[i].length).addScaledVector(v, 1 - a)
    })
    result.forEach((v, i) => {
      points[i] = v
    })
  }
}
export function pack(points, cells, colors, scale = 128) {
  const count = points.length,
    data = new Uint8Array(count * 12),
    coords = new Int16Array(data.buffer)
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < 3; j++) {
      const v = Math.round(points[i].getComponent(j) * scale)
      if (Math.abs(v) > 32767) throw Error('Position outside quantizer')
      coords[6 * i + j] = v
    }
    for (let j = 0; j < 4; j++) data[i * 12 + 8 + j] = Math.round(255 * Math.max(0, Math.min(1, colors[i][j] ?? 0)))
  }
  const vertices = MeshoptEncoder.encodeVertexBuffer(data, count, 12)
  const triangles = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(Uint32Array.from(cells).buffer), cells.length, 4)
  const header = new Uint32Array([count, cells.length, vertices.length])
  return Buffer.concat([Buffer.from(header.buffer), vertices, triangles])
}
export function save(name, buffer) {
  const result = gzipSync(buffer, { level: 9 })
  writeFileSync(new URL('../../src/components/experiences/worlds/ear/art/' + name, import.meta.url), result)
  console.log(name, result.length, 'bytes')
}
await MeshoptEncoder.ready
