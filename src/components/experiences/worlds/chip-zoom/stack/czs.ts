/** Decoder for the CZS1 layout files written offline by `tools/build-stack.py`.
 *
 * Every conductor arrives as trapezoids (almost all rectangles) and every
 * standard contact or via as the lower-left corner of a fixed-size square. The
 * browser only undoes delta and varint coding here; nothing is triangulated.
 * Output coordinates are micrometres relative to the file origin.
 */
export type TrapSection = {
  layer: string
  kind: 'trap'
  axis: 'h' | 'v'
  count: number
  /** Per trapezoid: span0, span1, a0, a1, b0, b1 (µm). For axis 'h' the span is y and
   * a/b are the x extents of the bottom (y = span0) and top (y = span1) edges; for 'v'
   * the roles of x and y are exchanged. */
  data: Float32Array
}
export type PostSection = {
  layer: string
  kind: 'post'
  count: number
  /** Square side, µm. */
  size: number
  /** Per post: x, y of the lower-left corner (µm). */
  data: Float32Array
}
export type Section = TrapSection | PostSection
export type StackFile = { unitNm: number; origin: [number, number]; size: [number, number]; sections: Section[] }

type HeaderSection = { layer: string; kind: 'trap' | 'post'; axis?: 'h' | 'v'; size?: number; count: number; offset: number; length: number }
type Header = { schema: number; format: string; unitNm: number; origin: [number, number]; size: [number, number]; sections: HeaderSection[] }

const MAGIC = 0x31535a43 // 'CZS1' read as little-endian u32

/** Accepts the gzip file as shipped or the already-decompressed bytes. */
export async function inflate(bytes: Uint8Array): Promise<Uint8Array> {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes
  if (typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
  }
  const { gunzipSync } = await import('fflate')
  return gunzipSync(bytes)
}

export function decodeStack(bytes: Uint8Array): StackFile {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.byteLength < 8 || view.getUint32(0, true) !== MAGIC) throw new Error('Not a CZS1 layout file')
  const headerLength = view.getUint32(4, true)
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + headerLength))) as Header
  if (header.schema !== 1 || header.format !== 'CZS1') throw new Error('Unsupported layout schema')
  const payload = bytes.subarray(8 + headerLength)
  const unit = header.unitNm / 1000
  const sections = header.sections.map((s): Section => {
    const stream = payload.subarray(s.offset, s.offset + s.length)
    let at = 0
    const next = () => {
      let value = 0, shift = 0, byte = 0
      do {
        byte = stream[at++]
        value += (byte & 0x7f) * 2 ** shift
        shift += 7
      } while (byte & 0x80)
      return value
    }
    const signed = () => { const v = next(); return v % 2 ? -(v + 1) / 2 : v / 2 }
    if (s.kind === 'post') {
      const data = new Float32Array(s.count * 2)
      let y = 0, x = 0
      for (let i = 0; i < s.count; i++) {
        y += next(); x += signed()
        data[i * 2] = x * unit; data[i * 2 + 1] = y * unit
      }
      if (at !== stream.length) throw new Error(`Corrupt ${s.layer} posts`)
      return { layer: s.layer, kind: 'post', count: s.count, size: (s.size ?? 0) * unit, data }
    }
    const data = new Float32Array(s.count * 6)
    let span0 = 0, a0 = 0
    for (let i = 0; i < s.count; i++) {
      span0 += next()
      const span1 = span0 + next()
      a0 += signed()
      const a1 = a0 + next()
      const b0 = a0 + signed()
      const b1 = a1 + signed()
      const o = i * 6
      data[o] = span0 * unit; data[o + 1] = span1 * unit
      data[o + 2] = a0 * unit; data[o + 3] = a1 * unit; data[o + 4] = b0 * unit; data[o + 5] = b1 * unit
    }
    if (at !== stream.length) throw new Error(`Corrupt ${s.layer} trapezoids`)
    return { layer: s.layer, kind: 'trap', axis: s.axis ?? 'h', count: s.count, data }
  })
  return { unitNm: header.unitNm, origin: [header.origin[0] * unit, header.origin[1] * unit], size: [header.size[0] * unit, header.size[1] * unit], sections }
}

export async function loadStack(url: string, signal?: AbortSignal): Promise<StackFile> {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`Layout HTTP ${response.status}`)
  return decodeStack(await inflate(new Uint8Array(await response.arrayBuffer())))
}
