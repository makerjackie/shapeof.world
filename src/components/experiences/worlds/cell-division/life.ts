/** What the picture needs to know about one moment. Either read from the recorded division, or straight from a running one. */
import { layout, HALF, type Chain, Mitosis } from './mitosis'
import { body, type Body } from './shape'

export type Moment = {
  time: number; since: number; at: Float32Array; half: number
  /** For each of 92 hooks: ropes held from the left pole and from the right. */
  held: Float32Array
  shape: Body; parts: ArrayLike<number>
}
export type Head = { quantum: number; frames: number; beads: number; times: number[]; halves: number[]; waits: number[]; few: number; tied: number; released: number; last: number; parts: number[] }
export const smooth = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k) }

/** Where the poles are: they part along the wall of the nucleus first, then hold the spindle between them. */
export function poles(time: number, half: number): [number, number, number][] {
  const open = 0.35 + (Math.PI / 2 - 0.35) * smooth(-1080, -60, time), x = Math.sin(open) * half, y = Math.cos(open) * half
  return [[-x, y, 0], [x, y, 0]]
}
export { HALF }

export class Life {
  readonly now: Moment; readonly chains: Chain[] = layout().chains
  private whole: Int16Array; private ties: Uint8Array
  constructor(readonly head: Head, low: Uint8Array, high: Uint8Array, ties: Uint8Array) {
    const count = head.beads * 3, n = head.frames, whole = this.whole = new Int16Array(count * n); let at = 0
    for (let j = 0; j < count; j++) for (let i = 0; i < n; i++, at++) { const z = low[at] | high[at] << 8, d = z >>> 1 ^ -(z & 1), one = i ? whole[(i - 1) * count + j] : 0; whole[i * count + j] = d + (i > 1 ? 2 * one - whole[(i - 2) * count + j] : one) }
    this.ties = ties; this.now = { time: 0, since: -1e6, at: new Float32Array(count), half: HALF, held: new Float32Array(184), shape: body({ apart: 0.1, furrow: 0, neck: 9.4 }), parts: head.parts }
  }
  get first() { return this.head.times[0] }
  get final() { return this.head.times[this.head.frames - 1] }
  /** Everything as it was at that second. */
  seek(time: number) {
    const { head, now, whole, ties } = this, { times, frames, quantum } = head, count = head.beads * 3; let low = 0, high = frames - 1
    while (high - low > 1) { const mid = low + high >> 1; if (times[mid] <= time) low = mid; else high = mid }
    const f = Math.min(1, Math.max(0, (time - times[low]) / (times[high] - times[low]))), a = low * count, b = high * count, near = f < 0.5 ? low : high
    // A smooth curve through four moments, so that nothing jerks from one recorded moment to the next.
    const c0 = Math.max(0, low - 1) * count, c3 = Math.min(frames - 1, high + 1) * count, f2 = f * f, f3 = f2 * f, w0 = (-f3 + 2 * f2 - f) / 2, w1 = (3 * f3 - 5 * f2 + 2) / 2, w2 = (-3 * f3 + 4 * f2 + f) / 2, w3 = (f3 - f2) / 2
    for (let j = 0; j < count; j++) now.at[j] = (whole[c0 + j] * w0 + whole[a + j] * w1 + whole[b + j] * w2 + whole[c3 + j] * w3) * quantum
    for (let j = 0; j < 184; j++) now.held[j] = ties[j * frames + near]
    now.time = time; now.since = time - head.released; now.half = head.halves[low] + (head.halves[high] - head.halves[low]) * f
    now.shape = body(outline(now.since), now.shape.rows as Float32Array<ArrayBuffer>); return now
  }
  /** How many hooks were still empty at that second. */
  waiting(time: number) { const { times, waits } = this.head; let i = times.findIndex(t => t > time); if (i < 0) i = times.length; return waits[Math.max(0, i - 1)] }
}
const outline = Mitosis.outline

export async function readLife(url: string): Promise<Life> {
  const answer = await fetch(url); if (!answer.ok) throw new Error(`${url}: ${answer.status}`)
  let raw = new Uint8Array(await answer.arrayBuffer())
  // Some servers unpack it on the way.
  if (raw[0] === 0x1f && raw[1] === 0x8b) raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  const start = 4 + new DataView(raw.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(raw.subarray(4, start))) as Head, size = head.beads * 3 * head.frames
  return new Life(head, raw.subarray(start, start + size), raw.subarray(start + size, start + size * 2), raw.subarray(start + size * 2))
}
