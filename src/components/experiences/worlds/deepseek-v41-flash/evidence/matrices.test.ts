import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { DRAFT, DRAW, ENTRY, FIRST, HEAD, MERGE, VISION, machineModules, stations } from '../pathway'
import { expertParams, modelParams } from './anatomy'
import { matrixRows } from './matrices'
import proof from './matrix-digest.json'
import packed from './shards.json'
import { indexedShard, locateCopy } from './shards'

// Only tests expand the ranges. This also handles nested layer × expert ranges.
function expand(key: string): string[] {
  const match = key.match(/\[(\d+)\.\.(\d+)\]/)
  if (!match) return [key]
  const result: string[] = []
  for (let x = Number(match[1]); x <= Number(match[2]); x++) {
    result.push(...expand(key.replace(match[0], String(x))))
  }
  return result
}

const units = machineModules(true)
const parts = units.flatMap((_, unit) => stations(unit).map((part, index) => ({
  id: unit + '/' + index + ' ' + part.tag,
  parameters: part.parameters,
  rows: matrixRows(unit, index),
})))

describe('Weight inventory by station · logical shapes inferred from the pinned code', () => {
  it('selects one logical matrix and its own scale across all one- and two-index families',()=>{
    for(const row of parts.flatMap(p=>p.rows)){
      const names=expand(row.key)
      const scale=row.scaleKey?expand(row.scaleKey):null
      for(const [i,key] of names.entries()){
        const item=locateCopy(row,i)
        if(item.weight.name!==key||item.scale?.name!==scale?.[i])throw Error('Missing '+key)
      }
    }
    const first=matrixRows(0,2)[0]
    for(const invalid of [NaN,-1,.5,1])expect(()=>locateCopy(first,invalid)).toThrow()
  })
  it('balances every station without billing reused weights twice', () => {
    expect(units).toHaveLength(46)
    expect(parts).toHaveLength(384)
    for (const { id, rows, parameters } of parts) {
      expect(rows.length === 0, id).toBe(parameters === 0)
      expect(rows.reduce((s, row) => s + row.count, 0), id).toBe(parameters)
      for (const { key, shape, copies, count } of rows) {
        expect(shape.length === 1 || shape.length === 2, key).toBe(true)
        expect(shape.every(x => Number.isSafeInteger(x) && x > 0), key).toBe(true)
        expect(copies * shape.reduce((n, x) => n * x, 1), key).toBe(count)
      }
    }
    expect(parts.flatMap(p => p.rows).reduce((n, row) => n + row.count, 0)).toBe(modelParams.total)
  })

  it('reconstructs all 96,085 index names with the same dimensions and metadata exclusions as inventory.py', () => {
    const entries = new Map<string, string>()
    let scales = 0, tensors = 0, count = 0
    function add(name: string, dimensions: string) {
      if (entries.has(name)) throw new Error('Duplicate index name ' + name)
      entries.set(name, dimensions)
    }
    for (const { key, shape, copies, exampleKey, scaleKey } of parts.flatMap(p => p.rows)) {
      const names = expand(key)
      expect(names, key).toHaveLength(copies)
      expect(names[0]).toBe(exampleKey)
      const dimensions = shape.join('x')
      const size = shape.reduce((n, x) => n * x, 1)
      for (const name of names) {
        add(name, dimensions)
        tensors++
        count += size
      }
      if (scaleKey) {
        expect(scaleKey).toBe(key.replace(/\.weight$/, '.scale'))
        for (const name of expand(scaleKey)) {
          add(name, '-')
          scales++
        }
      }
    }
    const hash = createHash('sha256')
    const address = createHash('sha256')
    const bins=Array(packed.files).fill(0)
    for (const name of [...entries.keys()].sort()) {
      hash.update(name + '\t' + entries.get(name) + '\n', 'ascii')
      const {file,id}=indexedShard(name)
      bins[id-1]++
      address.update(name+'\t'+file+'\n','ascii')
    }
    expect(entries.size).toBe(96085)
    expect(address.digest('hex')).toBe(packed.sha256)
    expect(bins).toEqual(packed.counts)
    expect(packed.names).toBe(entries.size)
    expect({ tensors, scales, count, sha256: hash.digest('hex') }).toEqual(proof)
  })

  it('separates memory and mHC learning scales from packed weight metadata', () => {
    const rows = matrixRows(FIRST + 14, 0)
    expect(rows).toHaveLength(8)
    expect(rows[0]).toEqual({
      key: 'layers.14.engram.embed.weight', exampleKey: 'layers.14.engram.embed.weight',
      shape: [384016682, 256], copies: 1, count: 98_308_270_592, scaleKey: 'layers.14.engram.embed.scale',
    })
    expect(rows[1].shape).toEqual([25600, 6144])
    expect(rows.find(r => r.key.endsWith('hc_attn_scale'))).toMatchObject({ shape: [3], count: 3, scaleKey: null })
    expect(matrixRows(FIRST + 1, 0)[0].shape).toEqual([384006168, 256])
    expect(matrixRows(FIRST, 0)).toHaveLength(4)
  })

  it('owns global writes, index queries and grouped projections at the correct layers', () => {
    const full = matrixRows(FIRST + 2, 3)
    expect(full).toHaveLength(7)
    expect(full.some(r => r.key.endsWith('.wgate.weight'))).toBe(true)
    const single = matrixRows(FIRST + 20, 3)
    expect(single).toHaveLength(6)
    expect(single.some(r => r.key.endsWith('.wgate.weight'))).toBe(false)
    expect(matrixRows(FIRST + 24, 3).map(r => r.key)).toEqual([
      'layers.24.attn.indexer.wq_b.weight', 'layers.24.attn.indexer.weights_proj.weight',
    ])
    expect(matrixRows(FIRST + 25, 3)).toEqual([])
    expect(matrixRows(FIRST + 39, 4).map(r => r.shape)).toEqual([[64], [8192, 4096], [5120, 8192]])
    expect(matrixRows(FIRST + 39, 7).reduce((n, row) => n + row.count, 0)).toBe(384 * expertParams)
  })

  it('expands the tower and draft stages while keeping tied reads and independent Markov tables separate', () => {
    expect(matrixRows(VISION, 2)[0]).toMatchObject({
      key: 'vision.blocks.[0..31].attn.wqkv.weight', shape: [3072, 1024], copies: 32,
    })
    expect(matrixRows(VISION, 3).map(r => r.copies)).toEqual([32, 32, 32, 32, 1])
    expect(matrixRows(MERGE, 1).map(r => r.key)).toEqual(['image_start', 'image_newline', 'image_end'])
    expect(matrixRows(ENTRY, 2)[0].key).toBe('embed.weight')
    expect(matrixRows(HEAD, 2)[0].key).toBe('head.weight')
    const stages = matrixRows(DRAFT, 1)
    expect(stages).toHaveLength(26)
    expect(stages.find(r => r.key.endsWith('.experts.[0..127].w2.weight'))).toMatchObject({
      key: 'mtp.[0..2].ffn.experts.[0..127].w2.weight', shape: [5120, 2304], copies: 384,
      exampleKey: 'mtp.0.ffn.experts.0.w2.weight', scaleKey: 'mtp.[0..2].ffn.experts.[0..127].w2.scale',
    })
    expect(matrixRows(DRAFT, 2).map(r => r.shape)).toEqual([[129280, 256], [129280, 256]])
    expect(matrixRows(DRAFT, 3)[0].shape).toEqual([1, 5376])
  })

  it('returns no new weights for shape-only or invalid stations', () => {
    for (const [unit, index] of [[ENTRY, 0], [VISION, 1], [MERGE, 0], [MERGE, 3], [HEAD, 0],
      [DRAW, 1], [DRAFT, 4], [-1, 0], [46, 1], [3, 9], [3.5, 1], [3, NaN]]) {
      expect(matrixRows(unit, index)).toEqual([])
    }
  })
})
