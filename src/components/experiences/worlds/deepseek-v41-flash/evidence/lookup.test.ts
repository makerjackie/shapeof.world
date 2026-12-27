import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import oracle from './address-cases.json'
import { compressedIds, multipliers, padId, tableSizes } from './addresses'
import { candidateTokens, examples, imageTokenId, lookupRows } from './index'

describe('Engram addressing · exact unsigned row numbers, no weights', () => {
  it('reproduces the Python int64 address reference for all sample prefixes and all first continuations', () => {
    const rows: (readonly number[])[][] = []
    for (const lang of ['zh', 'en'] as const) {
      for (const { ids } of examples[lang]) {
        const paths = [
          ...ids.map((_, i) => ids.slice(0, i + 1)),
          ...candidateTokens[lang].map(({ id }) => [...ids, id]),
        ]
        for (const path of paths) {
          rows.push([lookupRows(path, 1), lookupRows(path, 14)])
        }
      }
    }
    expect(lookupRows(examples.zh[0].ids, 1)).toEqual(oracle.apple)
    expect(lookupRows(examples.en[1].ids, 14)).toEqual(oracle.bank)
    expect(rows.flat(2)).toHaveLength(2352)
    expect(oracle.rows).toBe(2352)
    expect(createHash('sha256').update(JSON.stringify(rows)).digest('hex')).toBe(oracle.sha256)
  })

  it('keeps each head inside its own half-open bucket range', () => {
    for (const layer of [1, 14] as const) {
      const rows = lookupRows(examples.zh[1].ids, layer)
      expect(rows).toHaveLength(24)
      let offset = 0
      for (const [position, size] of tableSizes[layer].entries()) {
        expect(rows[position]).toBeGreaterThanOrEqual(offset)
        offset += size
        expect(rows[position]).toBeLessThan(offset)
      }
      expect(offset).toBe(layer === 1 ? 384006168 : 384016682)
      expect(multipliers[layer].every(Number.isSafeInteger)).toBe(true)
    }
  })

  it('changes only affected orders and pads across an image boundary', () => {
    const [a, b] = examples.zh
    for (const layer of [1, 14] as const) {
      const base = lookupRows(a.ids, layer)
      expect(lookupRows(b.ids, layer)).not.toEqual(base)
      expect(lookupRows(a.ids.slice(-4), layer)).toEqual(base)
      const fourth = lookupRows([b.ids[0], ...a.ids.slice(-3)], layer)
      expect(fourth.slice(0, 16)).toEqual(base.slice(0, 16))
      expect(fourth.slice(16)).not.toEqual(base.slice(16))
      expect(lookupRows([...b.ids, imageTokenId, 19416], layer))
        .toEqual(lookupRows([padId, padId, padId, 19416], layer))
      expect(lookupRows([19416], layer)).toEqual(lookupRows([imageTokenId, 19416], layer))
      expect(lookupRows([19416, imageTokenId], layer)).toEqual([])
      expect(lookupRows([], layer)).toEqual([])
      expect(compressedIds[999999]).toBeUndefined()
      expect(lookupRows([999999, 19416], layer)).toEqual([])
    }
  })
})
