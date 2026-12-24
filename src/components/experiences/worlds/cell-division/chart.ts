/** The chromosomes laid out in pairs, long ones first, the way a laboratory counts them. */
import { chromosomes } from './genome'
import type { Chain } from './mitosis'

const ROWS = [[0, 1, 2, 3, 4], [5, 6, 7, 8, 9, 10, 11], [12, 13, 14, 15, 16, 17], [18, 19, 20, 21, 22]]
/** Three rows when two sets stand one above the other. */
const LOW = [[0, 1, 2, 3, 4, 5, 6], [7, 8, 9, 10, 11, 12, 13, 14], [15, 16, 17, 18, 19, 20, 21, 22]]
const STEP = 0.5
export type Label = { name: string; x: number; y: number; side: number; count: number }
export type Chart = { at: Float32Array; labels: Label[]; width: number; height: number; order: Float32Array; heads: { x: number; y: number; side: number }[] }
const names = [...new Set(chromosomes.map(c => c.name))]

/**
 * `sides`: 0 for a copy that is still in the undivided cell, -1 or 1 for the daughter it went to.
 * On a tall screen the second daughter goes under the first.
 */
export function chart(chains: Chain[], beads: number, sides: ArrayLike<number>, tall: boolean): Chart {
  const at = new Float32Array(beads * 3), order = new Float32Array(92), labels: Label[] = [], heads: Chart['heads'] = [], split = chains.some((_, i) => sides[i] !== 0), rows = split && tall ? LOW : ROWS, pitch = split ? (tall ? 2.55 : 2.75) : tall ? 4.1 : 4.4
  const arm = (kind: number) => { const c = chains.find(n => n.kind === kind)!; return [c.waist * STEP + 0.35, (c.count - 1 - c.waist) * STEP + 0.35] }
  const tops = rows.map(r => Math.max(...r.map(k => arm(k)[0]))), ends = rows.map(r => Math.max(...r.map(k => arm(k)[1]))), gap = 1.7, height = tops.reduce((s, v, i) => s + v + ends[i] + gap, 0), width = Math.max(...rows.map(r => r.length)) * pitch
  for (const side of split ? [-1, 1] : [0]) {
    const cx = split && !tall ? side * (width / 2 + 1.6) : 0, cy = split && tall ? -side * (height / 2 + 1.5) : 0; let y = cy + height / 2; heads.push({ x: cx, y: cy + height / 2 + 0.6, side })
    rows.forEach((row, r) => {
      const waist = y - tops[r]; row.forEach((kind, k) => {
        const x = cx + (k - (row.length - 1) / 2) * pitch * (rows === LOW ? (row.length === 7 ? 1.12 : 1) : row.length === 5 ? 1.3 : row.length === 6 ? 1.12 : 1), own = chains.map((c, i) => ({ c, i })).filter(({ c, i }) => c.kind === kind && sides[i] === side), sets = split ? own.map(o => [o]) : [0, 1].map(copy => own.filter(({ c }) => c.chromosome % 2 === copy))
        sets.forEach((set, n) => set.forEach(({ c, i }, s) => {
          const px = x + (n - (sets.length - 1) / 2) * (split ? (tall ? 0.84 : 0.92) : tall ? 1.78 : 2.1), lean = split ? 0 : s ? 1 : -1; order[i] = (r + k / 7) / 4
          for (let b = 0; b < c.count; b++) { const j = (c.start + b) * 3, far = b - c.waist; at[j] = px + lean * (0.21 + Math.min(tall ? 0.26 : 0.42, Math.abs(far) * 0.09)); at[j + 1] = waist - far * STEP; at[j + 2] = 0 }
        }))
        labels.push({ name: names[kind], x, y: waist - ends[r] - 0.55, side, count: split ? own.length : own.length / 2 })
      })
      y -= tops[r] + ends[r] + gap
    })
  }
  return { at, labels, order, heads, width: split && !tall ? width * 2 + 3.2 : width, height: split && tall ? height * 2 + 3 : height }
}
