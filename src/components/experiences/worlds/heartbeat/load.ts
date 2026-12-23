import * as T from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import type { Route } from './model'

type Line = { p: number[][]; s: number[][]; k: number[][] }
type Span = [at: number, bytes: number]
type Part = { name: PartName; n: number; i: number; position: Span; normal: Span; squeeze: Span; kick: Span; index: Span; move?: Span }
export type PartName = 'vent' | 'ra' | 'la' | 'aorta' | 'pulm' | 'cava' | 'veins' | 'arteries' | 'cveins' | 'mitral' | 'tricuspid' | 'aortic' | 'pulmonary'
export type ValveName = 'mitral' | 'tricuspid' | 'aortic' | 'pulmonary'
export type Wire = { kind: 'atrial' | 'his' | 'branch' | 'purkinje'; from: number; to: number; p: Float32Array; s: Float32Array; k: Float32Array }
type Head = { parts: Part[]; wires: (Line & { kind: Wire['kind']; from_: number; to: number })[]; routes: Record<string, Line & { r: number[]; marks: [number, number] }>; rings: Record<ValveName, { at: T.Vector3Tuple; axis: T.Vector3Tuple; radius: number }>; apex: T.Vector3Tuple; sinus: T.Vector3Tuple; node: T.Vector3Tuple; centres: Record<'lv' | 'rv' | 'la' | 'ra', T.Vector3Tuple> }
export type Heart = Pick<Head, 'rings' | 'apex' | 'sinus' | 'node' | 'centres'> & { parts: Map<PartName, T.BufferGeometry>; wires: Wire[]; routes: Record<string, Route> }

async function unpack(data: ArrayBuffer): Promise<ArrayBuffer> {
  const b = new Uint8Array(data, 0, 2)
  // Some servers undo the gzip on the way; then there is nothing left to do.
  return b[0] === 0x1f && b[1] === 0x8b ? new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : data
}
const flat = (l: number[][]) => Float32Array.from(l.flat())
export async function read(data: ArrayBuffer): Promise<Heart> {
  const raw = await unpack(data); await MeshoptDecoder.ready
  const size = new DataView(raw).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, size))) as Head, bytes = (s: Span) => new Uint8Array(raw, 4 + size + s[0], s[1])
  const parts: Heart['parts'] = new Map()
  for (const p of head.parts) {
    const g = new T.BufferGeometry(), four = (s: Span) => { const o = new Int16Array(p.n * 4); MeshoptDecoder.decodeVertexBuffer(new Uint8Array(o.buffer), p.n, 8, bytes(s)); return o }
    const three = (o: Int16Array, per: number) => { const v = new Float32Array(p.n * 3); for (let i = 0; i < p.n; i++) for (let c = 0; c < 3; c++) v[i * 3 + c] = o[i * 4 + c] / per; return new T.BufferAttribute(v, 3) }
    const pos = four(p.position), when = new Float32Array(p.n); for (let i = 0; i < p.n; i++) when[i] = pos[i * 4 + 3] / 32
    const n = new Int8Array(p.n * 4); MeshoptDecoder.decodeVertexBuffer(new Uint8Array(n.buffer), p.n, 4, bytes(p.normal), 'OCTAHEDRAL')
    const index = new Uint32Array(p.i); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), p.i, 4, bytes(p.index))
    g.setAttribute('position', three(pos, 256)); g.setAttribute('normal', new T.BufferAttribute(n, 4, true)); g.setAttribute('aSqueeze', three(four(p.squeeze), 64)); g.setAttribute('aKick', three(four(p.kick), 64)); g.setAttribute('aWhen', new T.BufferAttribute(when, 1))
    if (p.move) g.setAttribute('aMove', three(four(p.move), 128))
    g.setIndex(new T.BufferAttribute(index, 1)); g.computeBoundingSphere(); g.boundingSphere!.radius += 20; parts.set(p.name, g)
  }
  const routes = Object.fromEntries(Object.entries(head.routes).map(([name, l]): [string, Route] => {
    const at = new Float32Array(l.p.length); for (let i = 1; i < at.length; i++) at[i] = at[i - 1] + Math.hypot(...l.p[i].map((v, c) => v - l.p[i - 1][c]))
    return [name, { p: flat(l.p), s: flat(l.s), k: flat(l.k), r: Float32Array.from(l.r), at, length: at[at.length - 1], inlet: at[l.marks[0]], outlet: at[l.marks[1]] }]
  }))
  return { ...head, parts, routes, wires: head.wires.map(w => ({ kind: w.kind, from: w.from_, to: w.to, p: flat(w.p), s: flat(w.s), k: flat(w.k) })) }
}
export class HeartLoader extends T.Loader<Heart> {
  load(url: string, onLoad: (heart: Heart) => void, onProgress?: (e: ProgressEvent) => void, onError?: (e: unknown) => void) {
    const file = new T.FileLoader(this.manager); file.setResponseType('arraybuffer')
    file.load(url, data => { read(data as ArrayBuffer).then(onLoad).catch(e => onError?.(e)) }, onProgress, onError)
  }
}
