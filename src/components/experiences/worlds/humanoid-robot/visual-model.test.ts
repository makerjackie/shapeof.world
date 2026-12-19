import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'

import { decodeVisualPack, isRenderableMesh, LOGO_MESH, readVisualHeader, VISUAL_FORMAT } from './sim/visual-pack'

const assets = resolve(import.meta.dirname, 'assets')
const packed = readFileSync(resolve(assets, 'g1-visual.bin'))
const raw = new Uint8Array(gunzipSync(packed))
const physicsXml = readFileSync(resolve(assets, 'g1_12dof.physics.xml'), 'utf8')
const manifest = JSON.parse(readFileSync(resolve(assets, 'manifest.json'), 'utf8')) as {
  outputs: Array<{ file: string; sha256: string }>
  visual: { trisAfter: number; skipped: Array<string>; meshes: Array<{ mesh: string }> }
}

function syntheticPack(meshes: Array<string>) {
  const items = meshes.map((mesh, i) => ({
    body: 'pelvis', mesh, pos: [0, 0, 0], quat: [1, 0, 0, 0], rgba: [1, 1, 1, 1],
    lo: [0, 0, 0], hi: [1, 1, 1], nv: 3, nf: 1, pOff: i * 24, iOff: i * 24 + 18,
  }))
  const header = new TextEncoder().encode(JSON.stringify({ format: VISUAL_FORMAT, items }))
  const body = new Uint8Array(meshes.length * 24)
  const out = new Uint8Array(4 + header.length + body.length)
  new DataView(out.buffer).setUint32(0, header.length, true)
  out.set(header, 4)
  out.set(body, 4 + header.length)
  return out
}

describe('visual meshes', () => {
  it('never ship or draw the logo_link mesh (the maker word mark)', () => {
    const { items } = readVisualHeader(raw)
    expect(items.some((item) => item.mesh === LOGO_MESH)).toBe(false)
    expect(manifest.visual.skipped).toContain('logo_link')
    expect(manifest.visual.meshes.some((item) => item.mesh === LOGO_MESH)).toBe(false)
    expect(isRenderableMesh('logo_link')).toBe(false)
    expect(isRenderableMesh('head_link')).toBe(true)
    // Even a pack that contained it would not reach the renderer.
    const decoded = decodeVisualPack(syntheticPack(['pelvis', LOGO_MESH, 'head_link']))
    expect(decoded.map((mesh) => mesh.mesh)).toEqual(['pelvis', 'head_link'])
  })

  it('decode to 26 meshes on bodies that exist in the physics model', () => {
    const record = manifest.outputs.find((output) => output.file === 'g1-visual.bin')
    expect(record?.sha256).toBe(createHash('sha256').update(packed).digest('hex'))
    const meshes = decodeVisualPack(raw)
    expect(meshes.length).toBe(26)
    let triangles = 0
    for (const mesh of meshes) {
      expect(physicsXml.includes(`<body name="${mesh.body}"`), mesh.body).toBe(true)
      expect(mesh.positions.length).toBe(mesh.nv * 3)
      expect(mesh.indices.length).toBe(mesh.nf * 3)
      let maxIndex = 0
      for (const index of mesh.indices) maxIndex = Math.max(maxIndex, index)
      expect(maxIndex).toBeLessThan(mesh.nv)
      let outside = 0
      for (let i = 0; i < mesh.positions.length; i++) {
        const k = i % 3
        if (mesh.positions[i] < mesh.lo[k] - 1e-6 || mesh.positions[i] > mesh.hi[k] + 1e-6) outside += 1
      }
      expect(outside, mesh.mesh).toBe(0)
      expect(Math.hypot(...mesh.quat)).toBeCloseTo(1, 4)
      triangles += mesh.nf
    }
    expect(triangles).toBe(manifest.visual.trisAfter)
  })

  it('accept an already inflated payload as well as the gzip file', async () => {
    const { inflateIfGzip } = await import('./sim/visual-pack')
    expect((await inflateIfGzip(raw)).byteLength).toBe(raw.byteLength)
    expect((await inflateIfGzip(new Uint8Array(packed))).byteLength).toBe(raw.byteLength)
  })
})
