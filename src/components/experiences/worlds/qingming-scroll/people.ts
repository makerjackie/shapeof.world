import * as T from 'three'
import type { Rig } from './pose'

/** Heads, clothes, hats and animals made beforehand; how they are made is in scripts/qingming-scroll. */
const HOME = '/assets/qingming-scroll/v1-models/'
/** Where a colour comes from: the person's own skin, coat, trousers, trim, sash, hat, hair, shoes; anything else is painted already. */
export const enum Slot { Skin, Coat, Lower, Trim, Sash, Hat, Hair, Shoe, Own = 255 }
export type HeadInfo = { rig: string; skin: [number, number, number]; gray: number; chin: [number, number, number]; eye: number }
/** One mesh at one size. Several people wear it at once. */
export type Shape = { attributes: Record<string, T.BufferAttribute>; index: T.BufferAttribute; tris: number }
export type People = { shapes: Map<string, (Shape | null)[]>; rigs: Record<string, Rig>; heads: Record<string, HeadInfo>; outfits: Record<string, string>; beasts: Record<string, BeastInfo>; faces: T.Texture; cloth: T.Texture }
export type BeastInfo = { rig: Rig; saddle: number; clips: Record<string, { n: number; rate: number; gait: number; rows: string }> }
type Header = { scale: number; streams: Record<string, [number, number, number, number]>; parts: Record<string, number[]>; rigs?: Record<string, Rig>; heads?: Record<string, HeadInfo>; outfits?: Record<string, string>; beasts?: Record<string, BeastInfo> }

async function unpack(url: string): Promise<{ head: Header; shapes: Map<string, (Shape | null)[]> }> {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url} ${r.status}`)
  let buf = await r.arrayBuffer(); const b2 = new Uint8Array(buf, 0, 2)
  if (b2[0] === 0x1f && b2[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const size = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size)).trim()) as Header, body = new Uint8Array(buf, 4 + size)
  // Each stream is stored column by column as steps from the value before; wide ones keep low and high bytes apart.
  const read = (k: string, signed: boolean): { a: Int32Array; w: number } => {
    const [at, n, w, wide] = head.streams[k]!, m = n * w, a = new Int32Array(m), mask = wide ? 0xffff : 0xff, top = wide ? 0x8000 : 0x80
    for (let c = 0, i = 0; c < w; c++) { let v = 0; for (let j = 0; j < n; j++, i++) { v = v + body[at + i]! + (wide ? body[at + m + i]! << 8 : 0) & mask; a[j * w + c] = signed && v & top ? v - mask - 1 : v } }
    return { a, w }
  }
  const pos = read('pos', true).a, nrm = read('nrm', true).a, jnt = read('jnt', false).a, wgt = read('wgt', false).a, uv = read('uv', false).a, col = read('col', false).a, idx = read('idx', false).a, shapes = new Map<string, (Shape | null)[]>()
  for (const [name, r] of Object.entries(head.parts)) {
    const levels: (Shape | null)[] = []
    for (let l = 0; l < r.length; l += 4) {
      const v0 = r[l]!, n = r[l + 1]!, i0 = r[l + 2]!, m = r[l + 3]!; if (!m) { levels.push(null); continue }
      const P = new Float32Array(n * 3), N = new Int8Array(n * 4), K = new Float32Array(n * 4)
      for (let i = 0; i < n; i++) { const q = (v0 + i) * 4, kind = nrm[q + 3]!, k = kind === 15 || kind === 16 ? 65535 : 4096; for (let c = 0; c < 3; c++) { P[i * 3 + c] = pos[q + c]! / head.scale; N[i * 4 + c] = nrm[q + c]! } K[i * 4] = uv[(v0 + i) * 2]! / k; K[i * 4 + 1] = uv[(v0 + i) * 2 + 1]! / k; K[i * 4 + 2] = kind; K[i * 4 + 3] = l === 8 ? 0.5 : pos[q + 3]! / 32000 }
      levels.push({ tris: m / 3, index: new T.BufferAttribute(Uint16Array.from(idx.subarray(i0, i0 + m)), 1), attributes: { position: new T.BufferAttribute(P, 3), normal: new T.BufferAttribute(N, 4, true), aKind: new T.BufferAttribute(K, 4), aTone: new T.BufferAttribute(Uint8Array.from(col.subarray(v0 * 4, (v0 + n) * 4)), 4), aJoint: new T.BufferAttribute(Uint8Array.from(jnt.subarray(v0 * 4, (v0 + n) * 4)), 4), aWeight: new T.BufferAttribute(Uint8Array.from(wgt.subarray(v0 * 4, (v0 + n) * 4)), 4, true) } })
    }
    shapes.set(name, levels)
  }
  return { head, shapes }
}
const sheet = async (url: string) => { const t = await new T.TextureLoader().loadAsync(url); t.flipY = false; t.colorSpace = T.NoColorSpace; t.anisotropy = 8; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; return t }
const again = async <A>(job: () => Promise<A>): Promise<A> => { for (let i = 0; ; i++) try { return await job() } catch (e) { if (i > 2) throw e; await new Promise(r => setTimeout(r, 800 * 2 ** i)) } }
export async function loadPeople(): Promise<People> {
  const [folk, beasts, faces, cloth] = await Promise.all([again(() => unpack(`${HOME}people.bin`)), again(() => unpack(`${HOME}beasts.bin`)), again(() => sheet(`${HOME}faces.webp`)), again(() => sheet(`${HOME}cloth.webp`))])
  return { shapes: new Map([...folk.shapes, ...beasts.shapes]), rigs: folk.head.rigs!, heads: folk.head.heads!, outfits: folk.head.outfits!, beasts: beasts.head.beasts!, faces, cloth }
}
