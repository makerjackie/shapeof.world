import { describe, expect, it } from 'vitest'
import { createPrinter, drawCircuit, drawLines, fourier, grid, lineWidth, pairs } from './litho'
import type { Machine } from './model'

const print = createPrinter(), mask = new Float32Array(grid * grid)
const lines = (count: number, machine: Machine) => { drawLines(mask, count); const { contrast, wrong } = print(mask, machine, 'poles'); return { contrast, wrong } }
/** The most pairs of lines that still come out. */
const finest = (machine: Machine) => { let best = 0; for (let n = pairs.least; n <= pairs.most; n++) if (lines(n, machine).wrong < 0.2) best = n; return lineWidth(best) }

describe('printing', () => {
  it('goes there and back through the Fourier transform', () => {
    const re = Float32Array.from({ length: 64 }, (_, i) => Math.sin(i * i)), im = new Float32Array(64), was = re.slice()
    fourier(re, im, 8); fourier(re, im, 8, true); re.forEach((x, i) => expect(x / 64).toBeCloseTo(was[i]!, 5))
  })
  it('leaves an open mask evenly bright', () => { mask.fill(1); const { light } = print(mask, 'low', 'ring'); expect(Math.min(...light)).toBeCloseTo(1, 3); expect(Math.max(...light)).toBeCloseTo(1, 3) })
  it('prints about as fine as each machine is said to, and never finer than a quarter of the wavelength over the aperture', () => {
    const duv = finest('duv'), low = finest('low'), high = finest('high')
    expect(duv).toBeGreaterThan(35.7); expect(duv).toBeLessThan(41); expect(low).toBeGreaterThan(10.2); expect(low).toBeLessThan(13.4); expect(high).toBeGreaterThan(6.1); expect(high).toBeLessThan(8.1)
  })
  it('washes out what is too fine', () => { expect(lines(12, 'duv').contrast).toBeLessThan(0.02); expect(lines(12, 'low').contrast).toBeGreaterThan(0.8); expect(lines(20, 'low').contrast).toBeLessThan(0.05); expect(lines(20, 'high').contrast).toBeGreaterThan(0.8) })
  it('draws a circuit about half covered', () => { drawCircuit(mask, 12); const part = mask.reduce((a, b) => a + b, 0) / mask.length; expect(part).toBeGreaterThan(0.35); expect(part).toBeLessThan(0.6) })
})
