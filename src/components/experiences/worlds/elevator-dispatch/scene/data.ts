import { unzlibSync } from 'three/addons/libs/fflate.module.js'
import buildingUrl from '../assets/building.bin?url'
import peopleUrl from '../assets/people.bin?url'

export type Seat = { f: number; x: number; z: number; face: -1 | 0 | 1; sit: 0 | 1 }
export type BuildingData = {
  quads: number; seats: Seat[]
  position: Float32Array; normal: Int8Array; color: Uint8Array; uv: Uint16Array; kind: Uint8Array; /** colour of the daylight on each face, 128 = 1 */ tint: Uint8Array; index: Uint32Array
  /** quads of the lift car come last */
  car: number
}
export type CharacterData = { sex: 'm' | 'f'; verts: number; hi: number; lo: number; position: Int16Array; normal: Int8Array; color: Uint8Array; skin: Uint8Array; index: Uint16Array; joints: number[] }
export type ClipData = { name: ClipName; sex: 'm' | 'f'; frames: number; fps: number; stride: number; q: Int16Array; root: Int16Array }
export type ClipName = 'walk' | 'stand' | 'phone' | 'fidget' | 'hips' | 'look' | 'sit' | 'weary'
export type PeopleData = { parents: number[]; characters: CharacterData[]; clips: ClipData[] }

async function unpack(url: string) {
  const file = await fetch(url)
  if (!file.ok) throw new Error('Could not load ' + url)
  const raw = unzlibSync(new Uint8Array(await file.arrayBuffer())), buffer = raw.byteOffset || raw.byteLength !== raw.buffer.byteLength ? raw.slice().buffer : raw.buffer
  const size = new DataView(buffer as ArrayBuffer).getUint32(4, true)
  return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(buffer as ArrayBuffer, 8, size))), buffer: buffer as ArrayBuffer, start: 8 + size }
}

export async function loadBuilding(): Promise<BuildingData> {
  const { head, buffer, start } = await unpack(buildingUrl), n: number = head.quads
  const at = new Int16Array(buffer, start, n * 9), box = new Uint16Array(buffer, start + n * 18, n * 4), meta = new Uint8Array(buffer, start + n * 26, n * 9)
  const position = new Float32Array(n * 12), normal = new Int8Array(n * 16), color = new Uint8Array(n * 16), uv = new Uint16Array(n * 8), kind = new Uint8Array(n * 8), tint = new Uint8Array(n * 16), index = new Uint32Array(n * 6)
  const v = (k: number, i: number) => at[k * n + i] / 256, [w, h] = head.size as [number, number]
  let car = n
  for (let i = 0; i < n; i++) {
    const p = [v(0, i), v(1, i), v(2, i)], a = [v(3, i), v(4, i), v(5, i)], b = [v(6, i), v(7, i), v(8, i)]
    const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = Math.hypot(c[0], c[1], c[2]) || 1
    const flip = meta[5 * n + i], x = box[i], y = box[n + i], bw = box[2 * n + i], bh = box[3 * n + i]
    if (meta[4 * n + i] === 10 && car === n) car = i
    for (let k = 0; k < 4; k++) {
      const s = k === 1 || k === 2 ? 1 : 0, t = k > 1 ? 1 : 0, o = i * 4 + k
      for (let d = 0; d < 3; d++) { position[o * 3 + d] = p[d] + a[d] * s + b[d] * t; normal[o * 4 + d] = Math.round(c[d] / len * 127); color[o * 4 + d] = meta[d * n + i]; tint[o * 4 + d] = meta[(6 + d) * n + i] }
      color[o * 4 + 3] = 255
      const tu = flip ? t : s, tv = flip ? s : t
      uv[o * 2] = Math.round((x + bw * tu) / w * 65535); uv[o * 2 + 1] = Math.round((y + bh * tv) / h * 65535)
      kind[o * 2] = meta[3 * n + i]; kind[o * 2 + 1] = meta[4 * n + i]
    }
    index.set([0, 1, 2, 0, 2, 3].map(k => i * 4 + k), i * 6)
  }
  return { quads: n, seats: head.seats, position, normal, color, uv, kind, tint, index, car }
}

export async function loadPeople(): Promise<PeopleData> {
  const { head, buffer, start } = await unpack(peopleUrl)
  const characters = head.chars.map((c: Record<string, number> & { sex: 'm' | 'f'; joints: number[] }): CharacterData => ({
    sex: c.sex, verts: c.verts, hi: c.hi, lo: c.lo, joints: c.joints,
    position: new Int16Array(buffer, start + c.pos, c.verts * 3), normal: new Int8Array(buffer, start + c.nor, c.verts * 2),
    color: new Uint8Array(buffer, start + c.col, c.verts * 4), skin: new Uint8Array(buffer, start + c.skin, c.verts * 4), index: new Uint16Array(buffer, start + c.tri, c.hi + c.lo),
  }))
  const bones: number = head.parents.length
  const clips = head.clips.map((c: { name: ClipName; sex: 'm' | 'f'; frames: number; fps: number; stride: number; q: number; root: number }): ClipData => ({
    ...c, q: new Int16Array(buffer, start + c.q, c.frames * bones * 3), root: new Int16Array(buffer, start + c.root, c.frames * 3),
  }))
  return { parents: head.parents, characters, clips }
}
