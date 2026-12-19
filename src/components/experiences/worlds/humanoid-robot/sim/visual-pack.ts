/**
 * Decoder for assets/g1-visual.bin, written by tools/export_g1_assets.py `visual_pack`:
 * gzip of [u32 header length][header JSON][per mesh: uint16 xyz positions, uint16 indices].
 * Positions are quantised over each mesh's bounding box (lo..hi, metres, mesh file frame).
 * Each mesh hangs under a MuJoCo body at the geom pose written in the XML (pos, quat w x y z).
 */

/** The maker's word mark on the chest. Never decoded, never drawn. */
export const LOGO_MESH = 'logo_link'

export const VISUAL_FORMAT = 'sow-humanoid-visual/1'

export type VisualItem = {
  body: string
  mesh: string
  pos: [number, number, number]
  quat: [number, number, number, number]
  rgba: [number, number, number, number]
  lo: [number, number, number]
  hi: [number, number, number]
  nv: number
  nf: number
  pOff: number
  iOff: number
}

export type VisualMesh = VisualItem & { positions: Float32Array; indices: Uint16Array }

export function isRenderableMesh(mesh: string) {
  return mesh !== LOGO_MESH && !mesh.startsWith(`${LOGO_MESH}.`)
}

function isGzip(bytes: Uint8Array) {
  return bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b
}

/**
 * Static hosts send the file as opaque bytes; a server that adds Content-Encoding: gzip
 * hands the browser already-inflated bytes. Accept both.
 */
export async function inflateIfGzip(bytes: Uint8Array): Promise<Uint8Array> {
  if (!isGzip(bytes)) return bytes
  const stream = new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

export function readVisualHeader(raw: Uint8Array): { format: string; items: Array<VisualItem>; dataOffset: number } {
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
  const headerBytes = view.getUint32(0, true)
  const header = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + headerBytes))) as { format: string; items: Array<VisualItem> }
  if (header.format !== VISUAL_FORMAT) throw new Error(`visual pack: unknown format ${header.format}`)
  return { format: header.format, items: header.items, dataOffset: 4 + headerBytes }
}

/** Decode every renderable mesh. The logo is skipped here as well as at export time. */
export function decodeVisualPack(raw: Uint8Array): Array<VisualMesh> {
  const { items, dataOffset } = readVisualHeader(raw)
  const meshes: Array<VisualMesh> = []
  for (const item of items) {
    if (!isRenderableMesh(item.mesh)) continue
    const base = raw.byteOffset + dataOffset
    // Copy each blob: the header length leaves the payload without 2-byte alignment.
    const q = new Uint16Array(raw.buffer.slice(base + item.pOff, base + item.pOff + item.nv * 6))
    const indices = new Uint16Array(raw.buffer.slice(base + item.iOff, base + item.iOff + item.nf * 6))
    const positions = new Float32Array(item.nv * 3)
    for (let i = 0; i < item.nv; i++) {
      for (let k = 0; k < 3; k++) {
        positions[3 * i + k] = item.lo[k] + (q[3 * i + k] / 65535) * (item.hi[k] - item.lo[k])
      }
    }
    meshes.push({ ...item, positions, indices })
  }
  return meshes
}
