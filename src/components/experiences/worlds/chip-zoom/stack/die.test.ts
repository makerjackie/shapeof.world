import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import die from './data/die/die.json'

const dir = 'src/components/experiences/worlds/chip-zoom/stack/data/die'
const check = (entry: { file: string; bytes: number; sha256: string }) => {
  const bytes = readFileSync(`${dir}/${entry.file}`)
  expect(bytes.length).toBe(entry.bytes)
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(entry.sha256)
}

describe('whole-die mip pyramid', () => {
  it('halves exactly at every level, from the padded 2048 × 3072 grid down to one texel', () => {
    expect(die.levels[0]).toEqual([2048, 3072])
    expect(die.levels.at(-1)).toEqual([1, 1])
    for (let i = 1; i < die.levels.length; i++) {
      const [w, h] = die.levels[i - 1]
      expect(die.levels[i]).toEqual([Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2))])
    }
    // hi is level 0 and lo is level 1 of the same pyramid.
    expect(die.images.hi.size).toEqual(die.levels[0])
    expect(die.images.lo.size).toEqual(die.levels[1])
    expect(die.images.lo.texelUm).toBeCloseTo(2 * die.images.hi.texelUm, 9)
  })
  it('packs levels 2 and below into the tail atlas without overlap, on 16-pixel rows', () => {
    const places = die.tail.places
    expect(places.length).toBe(die.levels.length - die.tail.first)
    places.forEach(([x, y, w, h], i) => {
      expect([w, h]).toEqual(die.levels[die.tail.first + i])
      expect(x + w).toBeLessThanOrEqual(die.tail.size[0])
      expect(y + h).toBeLessThanOrEqual(die.tail.size[1])
      expect(y % 16).toBe(0)
      for (let j = 0; j < i; j++) {
        const [x2, y2, w2, h2] = places[j]
        const apart = x + w <= x2 || x2 + w2 <= x || y + h <= y2 || y2 + h2 <= y
        expect(apart).toBe(true)
      }
    })
  })
  it('ships every level of every map, including the met5 shoulder slopes', () => {
    const maps = [...die.classes, ...die.ridges]
    expect(die.ridges).toEqual(['rx', 'ry'])
    for (const key of maps) {
      check((die.images.hi.files as Record<string, { file: string; bytes: number; sha256: string }>)[key])
      check((die.images.lo.files as Record<string, { file: string; bytes: number; sha256: string }>)[key])
      check((die.tail.files as Record<string, { file: string; bytes: number; sha256: string }>)[key])
    }
  })
  it('takes the big blocks from the layout hierarchy, inside the die', () => {
    const [x0, y0, x1, y1] = die.dieUm
    const boxes = [...die.blocksUm.core, ...die.blocksUm.user, ...die.blocksUm.ram, ...die.blocksUm.housekeeping]
    expect(die.blocksUm.ram.length).toBe(3)
    for (const [a, b, c, d] of boxes) {
      expect(a).toBeGreaterThanOrEqual(x0)
      expect(b).toBeGreaterThanOrEqual(y0)
      expect(c).toBeLessThanOrEqual(x1)
      expect(d).toBeLessThanOrEqual(y1)
    }
    // The user project area of the README: 2.92 × 3.52 mm (the wrapper is drawn a little larger).
    const [ux0, uy0, ux1, uy1] = die.blocksUm.user[0]
    expect(ux1 - ux0).toBeGreaterThan(2920)
    expect(uy1 - uy0).toBeGreaterThan(3520)
  })
})
