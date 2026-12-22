/**
 * Unpacks the measured proteins. The file only says which points of a fine grid
 * lie inside each protein and where the skin runs within each box of that grid;
 * the triangles and most of the shading follow from that, so they are worked out
 * here instead of being downloaded. `tools/build-motor.mjs` writes the file with
 * these same functions, so both sides always agree.
 */
export type Size = readonly [number, number, number]
export type Protein = {
  name: string
  /** Four numbers a point: place in steps of `quantum` nanometres. */
  at: Int16Array
  /** Four numbers a point: which way it faces, and how open it lies to the light. */
  out: Int8Array
  index: Uint16Array
  /** One slice of the ring that switches. The two lists say how it moves and where it faces afterwards. */
  ring?: boolean
  shift?: Int16Array
  turned?: Int8Array
  /** Where its copies stand: a turn of four numbers and a place of three. */
  faces?: Float32Array
  moves?: Float32Array
}
export type PackedPart = { name: string; size: Size; low: Size; grid: number; ring?: boolean; shift?: boolean; copies?: number }
export type Packed = { slices: number; quantum: number; streams: Record<Stream, number>; parts: PackedPart[] }
export type Stream = 'runs' | 'fine' | 'lean' | 'light' | 'shift' | 'places'

/** Steps across one box of the grid, steps of a lean, steps of light, and the smallest move in nanometres. */
export const steps = { fine: 63, lean: 16, light: 31, shift: 0.02, face: 32767, move: 0.003 }

/** The skin between the points inside and outside: one corner in each box it passes through, in reading order, and the triangles that join them. */
export function net(inside: Uint8Array, [nx, ny, nz]: Size) {
  const row = nx, sheet = nx * ny, box = new Int32Array(inside.length).fill(-1), cells: number[] = [], index: number[] = []
  const corners = Array.from({ length: 8 }, (_, a) => (a & 1) + (a >> 1 & 1) * row + (a >> 2) * sheet)
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const at = x + y * row + z * sheet
    let sum = 0
    for (const corner of corners) sum += inside[at + corner]!
    if (sum > 0 && sum < 8) { box[at] = cells.length; cells.push(at) }
  }
  const ahead = [1, row, sheet], u = [row, sheet, 1], v = [sheet, 1, row]
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) for (let k = 0; k < 3; k++) {
    const at = x + y * row + z * sheet, a = inside[at]!
    if (a === inside[at + ahead[k]!]) continue
    const quad = [box[at]!, box[at - u[k]!]!, box[at - u[k]! - v[k]!]!, box[at - v[k]!]!]
    if (!a) quad.reverse()
    index.push(quad[0]!, quad[1]!, quad[2]!, quad[0]!, quad[2]!, quad[3]!)
  }
  return { cells, index, box }
}

/** Where the skin would run through a box if it cut every edge in half: a first guess, so that only the rest has to be stored. */
export function halfway(inside: Uint8Array, at: number, [nx, ny]: Size) {
  const sum = [0, 0, 0]
  let cuts = 0
  for (let a = 0; a < 8; a++) for (let k = 0; k < 3; k++) {
    if (a >> k & 1) continue
    const b = a | 1 << k, place = (c: number) => at + (c & 1) + (c >> 1 & 1) * nx + (c >> 2) * nx * ny
    if (inside[place(a)] === inside[place(b)]) continue
    for (let i = 0; i < 3; i++) sum[i]! += i === k ? 0.5 : a >> i & 1
    cuts++
  }
  return sum.map(value => Math.round(value / cuts * steps.fine))
}

/** Which way each corner faces, from the triangles around it. Three numbers a corner. */
export function facing(points: ArrayLike<number>, index: ArrayLike<number>) {
  const out = new Float64Array(points.length)
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i]! * 3, b = index[i + 1]! * 3, c = index[i + 2]! * 3
    const ux = points[b]! - points[a]!, uy = points[b + 1]! - points[a + 1]!, uz = points[b + 2]! - points[a + 2]!
    const vx = points[c]! - points[a]!, vy = points[c + 1]! - points[a + 1]!, vz = points[c + 2]! - points[a + 2]!
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    for (const k of [a, b, c]) { out[k]! += x; out[k + 1]! += y; out[k + 2]! += z }
  }
  for (let i = 0; i < out.length; i += 3) {
    const size = Math.hypot(out[i]!, out[i + 1]!, out[i + 2]!) || 1
    for (let k = 0; k < 3; k++) out[i + k]! /= size
  }
  return out
}

/** Two directions across `n`, to say how far the true facing leans away from it. */
export function across(x: number, y: number, z: number) {
  const flat = Math.abs(y) < 0.9, size = flat ? Math.hypot(x, z) : Math.hypot(y, z)
  const a = flat ? [z / size, 0, -x / size] : [0, -z / size, y / size]
  return [a, [y * a[2]! - z * a[1]!, z * a[0]! - x * a[2]!, x * a[1]! - y * a[0]!]] as const
}

/** Corners read before this one in the boxes next to it. Neighbours are alike, so only the difference is stored. */
export function before(box: Int32Array, at: number, [nx, ny]: Size) {
  return [at - 1, at - nx, at - nx * ny].map(place => box[place] ?? -1).filter(corner => corner >= 0)
}

/** Small numbers of either sign as 0, 1, 2, 3 for 0, -1, 1, -2, and so on. */
export const fold = (value: number) => value < 0 ? -value * 2 - 1 : value * 2
export const unfold = (value: number) => value & 1 ? -(value + 1) / 2 : value / 2

export function unpack(raw: Uint8Array): { slices: number; quantum: number; parts: Protein[] } {
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength), start = 4 + view.getUint32(0, true)
  const { slices, quantum, streams, parts } = JSON.parse(new TextDecoder().decode(raw.subarray(4, start))) as Packed
  const place = Object.fromEntries(Object.entries(streams).map(([name, at]) => [name, start + at])) as Record<Stream, number>
  const byte = (stream: Stream) => raw[place[stream]++]!
  /** Numbers of any size: seven bits a byte, and the eighth says that more follow. */
  const long = (stream: Stream) => {
    let value = 0, scale = 1, next: number
    do { next = byte(stream); value += (next & 127) * scale; scale *= 128 } while (next & 128)
    return value
  }
  return {
    slices, quantum,
    parts: parts.map(({ name, size, low, grid, ring, shift: moving, copies }) => {
      // Each row tells only where it differs from the row before it.
      const inside = new Uint8Array(size[0] * size[1] * size[2])
      for (let at = 0, flip = 0; at < inside.length; flip ^= 1) for (let left = long('runs'); left > 0; left--, at++) inside[at] = flip ^ (inside[at - size[0]] ?? 0)
      const { cells, index, box } = net(inside, size), count = cells.length
      const points = new Float64Array(count * 3), at = new Int16Array(count * 4), out = new Int8Array(count * 4)
      cells.forEach((cell, i) => {
        const guess = halfway(inside, cell, size), corner = [cell % size[0], Math.floor(cell / size[0]) % size[1], Math.floor(cell / size[0] / size[1])]
        for (let k = 0; k < 3; k++) points[i * 3 + k] = low[k]! + (corner[k]! + (guess[k]! + unfold(byte('fine'))) / steps.fine) * grid
      })
      const plain = facing(points, index), light = new Int16Array(count)
      const guess = (list: ArrayLike<number>, i: number, width: number, k: number) => {
        const near = before(box, cells[i]!, size)
        return near.length ? Math.round(near.reduce((sum, j) => sum + list[j * width + k]!, 0) / near.length) : 0
      }
      for (let i = 0; i < count; i++) {
        const x = plain[i * 3]!, y = plain[i * 3 + 1]!, z = plain[i * 3 + 2]!, [a, b] = across(x, y, z)
        const s = unfold(byte('lean')) / steps.lean, t = unfold(byte('lean')) / steps.lean
        const lean = [x + a[0]! * s + b[0]! * t, y + a[1]! * s + b[1]! * t, z + a[2]! * s + b[2]! * t], length = Math.hypot(...lean)
        light[i] = guess(light, i, 1, 0) + unfold(byte('light'))
        for (let k = 0; k < 3; k++) { at[i * 4 + k] = Math.round(points[i * 3 + k]! / quantum); out[i * 4 + k] = Math.round(lean[k]! / length * 127) }
        out[i * 4 + 3] = Math.round(light[i]! / steps.light * 127)
      }
      const made: Protein = { name, at, out, index: new Uint16Array(index) }
      if (ring) made.ring = true
      if (moving) {
        const steps_ = new Int16Array(count * 3), shift = new Int16Array(count * 4), turned = new Int8Array(count * 4), after = new Float64Array(count * 3)
        for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) {
          const moved = steps_[i * 3 + k] = guess(steps_, i, 3, k) + unfold(long('shift'))
          shift[i * 4 + k] = Math.round(moved * steps.shift / quantum); after[i * 3 + k] = points[i * 3 + k]! + moved * steps.shift
        }
        facing(after, index).forEach((value, i) => { turned[Math.floor(i / 3) * 4 + i % 3] = Math.round(value * 127) })
        made.shift = shift; made.turned = turned
      }
      if (copies) {
        const number = () => { const low_ = byte('places'); return (low_ | byte('places') << 8) << 16 >> 16 }
        made.faces = new Float32Array(copies * 4); made.moves = new Float32Array(copies * 3)
        for (let i = 0; i < copies; i++) { for (let k = 0; k < 4; k++) made.faces[i * 4 + k] = number() / steps.face; for (let k = 0; k < 3; k++) made.moves[i * 3 + k] = number() * steps.move }
      }
      return made
    }),
  }
}
