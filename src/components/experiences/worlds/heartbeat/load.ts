import * as T from 'three'
import type { Route } from './model'

type Line = { p: number[][]; s: number[][]; k: number[][] }
export type Span = [at: number, bytes: number]
export type ValveName = 'mitral' | 'tricuspid' | 'aortic' | 'pulmonary'
export type Wire = { kind: 'atrial' | 'his' | 'branch' | 'purkinje'; from: number; to: number; p: Float32Array; s: Float32Array; k: Float32Array }
type Head = { wires: (Line & { kind: Wire['kind']; from_: number; to: number })[]; routes: Record<string, Line & { r: number[]; marks: [number, number] }>; rings: Record<ValveName, { at: T.Vector3Tuple; axis: T.Vector3Tuple; radius: number }>; apex: T.Vector3Tuple; sinus: T.Vector3Tuple; node: T.Vector3Tuple; centres: Record<'lv' | 'rv' | 'la' | 'ra', T.Vector3Tuple> }
export type Heart = Pick<Head, 'rings' | 'apex' | 'sinus' | 'node' | 'centres'> & { wires: Wire[]; routes: Record<string, Route> }

export async function unpack(data: ArrayBuffer): Promise<ArrayBuffer> {
  const b = new Uint8Array(data, 0, 2)
  // Some servers undo the gzip on the way; then there is nothing left to do.
  return b[0] === 0x1f && b[1] === 0x8b ? new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : data
}
const flat = (l: number[][]) => Float32Array.from(l.flat())
export async function read(data: ArrayBuffer): Promise<Heart> {
  const raw = await unpack(data)
  const size = new DataView(raw).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, size))) as Head
  const routes = Object.fromEntries(Object.entries(head.routes).map(([name, l]): [string, Route] => {
    const at = new Float32Array(l.p.length); for (let i = 1; i < at.length; i++) at[i] = at[i - 1] + Math.hypot(...l.p[i].map((v, c) => v - l.p[i - 1][c]))
    return [name, { p: flat(l.p), s: flat(l.s), k: flat(l.k), r: Float32Array.from(l.r), at, length: at[at.length - 1], inlet: at[l.marks[0]], outlet: at[l.marks[1]] }]
  }))
  return { ...head, routes, wires: head.wires.map(w => ({ kind: w.kind, from: w.from_, to: w.to, p: flat(w.p), s: flat(w.s), k: flat(w.k) })) }
}
export class HeartLoader extends T.Loader<Heart> {
  load(url: string, onLoad: (heart: Heart) => void, onProgress?: (e: ProgressEvent) => void, onError?: (e: unknown) => void) {
    const file = new T.FileLoader(this.manager); file.setResponseType('arraybuffer')
    file.load(url, data => { read(data as ArrayBuffer).then(onLoad).catch(e => onError?.(e)) }, onProgress, onError)
  }
}
