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
  mend(parts.get('aorta')!, routes.left_a)
  return { ...head, parts, routes, wires: head.wires.map(w => ({ kind: w.kind, from: w.from_, to: w.to, p: flat(w.p), s: flat(w.s), k: flat(w.k) })) }
}
/**
 * The wall of the aorta is torn where the right atrium leans against it: both shapes claim the same place, and the atrium
 * won. A thin closed patch lies over the tear on the inside and sinks into the wall at its rim. It follows the
 * middle line of the channel, so it moves with the beat.
 */
function mend(g: T.BufferGeometry, r: Route) {
  const middle = r.outlet + 32, half = 13, turn = 2.8, wide = .62, rows = 16, cols = 12, one = (rows + 1) * (cols + 1), old = g.attributes.position.count, N = old + one * 2
  const grown = (name: string, a: Float32Array | Int8Array) => { a.set(g.attributes[name].array); const b = new T.BufferAttribute(a, g.attributes[name].itemSize, g.attributes[name].normalized); g.setAttribute(name, b); return a }
  const P = grown('position', new Float32Array(N * 3)), Q = grown('normal', new Int8Array(N * 4)), S = grown('aSqueeze', new Float32Array(N * 3)), K = grown('aKick', new Float32Array(N * 3)); grown('aWhen', new Float32Array(N)).fill(g.attributes.aWhen.getX(0), old)
  const at = new T.Vector3(), way = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), out = new T.Vector3(), index = Array.from(g.index!.array)
  for (let i = 0; i <= rows; i++) {
    const u = i / rows * 2 - 1, mm = middle + u * half, j = Math.max(1, r.at.findIndex(v => v > mm)), f = (mm - r.at[j - 1]) / (r.at[j] - r.at[j - 1]), mix = (l: Float32Array, c: number) => l[j * 3 - 3 + c] * (1 - f) + l[j * 3 + c] * f, radius = r.r[j - 1] * (1 - f) + r.r[j] * f
    way.set(r.p[j * 3 + 3] - r.p[j * 3 - 6], r.p[j * 3 + 4] - r.p[j * 3 - 5], r.p[j * 3 + 5] - r.p[j * 3 - 4]).normalize(); a.set(1, 0, 0).addScaledVector(way, -way.x).normalize(); b.crossVectors(way, a)
    for (let k = 0; k <= cols; k++) {
      const v = k / cols * 2 - 1, angle = turn - u * .15 + v * wide, rim = Math.min(1, u * u + v * v); out.copy(a).multiplyScalar(Math.cos(angle)).addScaledVector(b, Math.sin(angle))
      for (const outer of [0, 1]) {
        const n = old + outer * one + i * (cols + 1) + k, far = radius + 1.3 + (outer ? .4 : -1.75) * (1 - rim * rim * rim); at.set(mix(r.p, 0), mix(r.p, 1), mix(r.p, 2)).addScaledVector(out, far).toArray(P, n * 3)
        for (let c = 0; c < 3; c++) { S[n * 3 + c] = mix(r.s, c); K[n * 3 + c] = mix(r.k, c); Q[n * 4 + c] = Math.round(out.getComponent(c) * (outer ? 127 : -127)) }
        if (i && k && Math.min(Math.abs(u), Math.abs(u - 2 / rows)) ** 2 + Math.min(Math.abs(v), Math.abs(v - 2 / cols)) ** 2 < 1) { const p = n - cols - 2, q = n - 1, o = n - cols - 1; if (outer) index.push(p, o, q, o, n, q); else index.push(p, q, o, o, q, n) }
      }
    }
  }
  g.setIndex(new T.BufferAttribute(new Uint32Array(index), 1))
}
export class HeartLoader extends T.Loader<Heart> {
  load(url: string, onLoad: (heart: Heart) => void, onProgress?: (e: ProgressEvent) => void, onError?: (e: unknown) => void) {
    const file = new T.FileLoader(this.manager); file.setResponseType('arraybuffer')
    file.load(url, data => { read(data as ArrayBuffer).then(onLoad).catch(e => onError?.(e)) }, onProgress, onError)
  }
}
