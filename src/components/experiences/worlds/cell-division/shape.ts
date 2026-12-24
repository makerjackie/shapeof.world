/** The outline of the cell: a body turned around the line between the two poles. Its volume never changes, so two daughters come out with half each. */
export const RADIUS = 9.4
export const VOLUME = 4 / 3 * Math.PI * RADIUS ** 3
export const SLICES = 128
export type Outline = {
  /** Half the distance between the middles of the two halves, µm. */
  apart: number
  /** How far the belt has been pulled in, 0 to 1. */
  furrow: number
  /** Radius of the bridge that is left, µm. */
  neck: number
}
export type Body = Outline & { /** Radius of each half. */ lobe: number; /** Half the length of the whole body. */ reach: number; /** Radius at SLICES places from one end to the other. */ rows: Float32Array }

const across = (x: number, lobe: number, { apart, furrow, neck }: Outline) => {
  const far = Math.abs(x)
  if (far >= apart) return Math.sqrt(Math.max(0, lobe * lobe - (far - apart) ** 2))
  const bend = furrow * (1.02 + 0.5 * furrow) * Math.min(1, (lobe / Math.max(apart, 0.01)) ** 2 * 1.35)
  const open = Math.max(0, lobe * lobe - bend * (apart - far) ** 2)
  return Math.min(lobe, (open * open + Math.min(neck, lobe) ** 4) ** 0.25)
}
const volume = (lobe: number, o: Outline) => { const end = o.apart + lobe, n = 160, d = end / n; let sum = 0; for (let i = 0; i < n; i++) sum += across((i + 0.5) * d, lobe, o) ** 2; return sum * d * Math.PI * 2 }

export function body(o: Outline, rows = new Float32Array(SLICES)): Body {
  let low = RADIUS * 0.6, high = RADIUS * 1.05
  for (let i = 0; i < 22; i++) { const mid = (low + high) / 2; if (volume(mid, o) > VOLUME) high = mid; else low = mid }
  const lobe = (low + high) / 2, reach = o.apart + lobe
  for (let i = 0; i < SLICES; i++) rows[i] = across((i / (SLICES - 1) * 2 - 1) * reach, lobe, o)
  return { ...o, lobe, reach, rows }
}
export function radiusAt(b: Body, x: number) { const at = Math.min(SLICES - 1.001, Math.max(0, (x / b.reach + 1) / 2 * (SLICES - 1))), i = Math.floor(at); return b.rows[i] + (b.rows[i + 1] - b.rows[i]) * (at - i) }
