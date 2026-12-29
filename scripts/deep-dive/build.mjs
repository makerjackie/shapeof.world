// Regenerate the original model with Node 24: node scripts/deep-dive/build.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { MeshoptEncoder } from 'meshoptimizer/encoder'
import { sections } from './workshop.mjs'
import { fairing } from './fairing.mjs'
import { foredeck } from './foredeck.mjs'
import { bake } from './bake.mjs'
import { SIZE } from '../../src/components/experiences/worlds/deep-dive/model.ts'

const out = new URL('../../src/components/experiences/worlds/deep-dive/art/', import.meta.url)
mkdirSync(out, { recursive: true })
fairing()
foredeck()
const bounds = SIZE.map(() => [Infinity, -Infinity])
for (const { p } of sections.values()) p.forEach((n, k) => {
  const a = bounds[k % 3]
  a[0] = Math.min(a[0], n); a[1] = Math.max(a[1], n)
})
for (const { p } of sections.values()) p.forEach((n, k) => {
  const axis = k % 3, [lo, hi] = bounds[axis]
  // Fit the extremities (the aft shrouds, lift lugs and front rail) without
  // moving the light heads or changing the circular cross sections of the tunnels.
  const side = n < 0 ? -1 : 1, bound = side < 0 ? -lo : hi
  const fixed = [4.5, 4.25, 1.49][axis], limit = SIZE[axis] / (axis === 1 ? 1 : 2)
  if (Math.abs(n) > fixed) p[k] = side * (fixed + (Math.abs(n) - fixed) * (limit - fixed) / (bound - fixed))
})
console.log('Unscaled bounds (m)', bounds)
bake(sections)
await MeshoptEncoder.ready

// Octahedral normals, 0.2 mm positions, material and two baked visibility terms.
// Weld repeated face vertices before optimizing vertex order for the GPU.
function pack({ p, n, i, material, light }) {
  const verts = [], indices = [], known = new Map()
  const remap = material.map((mat, j) => {
    const a = j * 3
    let x = n[a], y = n[a + 1], z = n[a + 2]
    const sum = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1
    x /= sum; y /= sum
    if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]
    const v = Buffer.alloc(12)
    for (let axis = 0; axis < 3; axis++) v.writeInt16LE(Math.round(p[a + axis] * 5000), 2 * axis)
    v.writeInt8(Math.round(x * 127), 6); v.writeInt8(Math.round(y * 127), 7)
    v[8] = mat; v[9] = light[j][0]; v[10] = light[j][1]
    const key = v.toString('hex')
    if (!known.has(key)) { known.set(key, verts.length); verts.push(v) }
    return known.get(key)
  })
  for (let h = 0; h < i.length; h += 3) {
    const a = remap[i[h]], b = remap[i[h + 1]], c = remap[i[h + 2]]
    if (a !== b && b !== c && a !== c) indices.push(a, b, c)
  }
  const src = new Uint32Array(indices)
  const [mapping, count] = MeshoptEncoder.reorderMesh(src, true, true)
  const flat = Buffer.alloc(count * 12)
  for (let v = 0; v < verts.length; v++) if (mapping[v] < count) verts[v].copy(flat, 12 * mapping[v])
  const vertices = MeshoptEncoder.encodeVertexBufferLevel(flat, count, 12, 3)
  const triangles = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(src.buffer), src.length, 4)
  const header = Buffer.alloc(12)
  header.writeUInt32LE(count); header.writeUInt32LE(src.length, 4); header.writeUInt32LE(vertices.length, 8)
  return { bytes: gzipSync(Buffer.concat([header, vertices, triangles]), { level: 9 }), count, faces: src.length / 3 }
}

const boat = { p: [], n: [], i: [], material: [], light: [] }
for (const part of sections.values()) {
  const start = boat.material.length
  for (const index of part.i) boat.i.push(index + start)
  for (const key of ['p', 'n', 'material', 'light']) for (const item of part[key]) boat[key].push(item)
}
const { bytes, count, faces } = pack(boat)
console.log(count, 'vertices', faces, 'triangles', bytes.length, 'bytes')
writeFileSync(new URL('fendouzhe.bin', out), bytes)
