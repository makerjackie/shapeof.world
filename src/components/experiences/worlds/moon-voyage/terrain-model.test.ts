import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { heightAt, openTile } from './ground'

describe('landing site data', () => {
  const data = () => Uint8Array.from(readFileSync(resolve(import.meta.dirname, 'art/site.bin'))).buffer

  it('can decode the shipped two-metre grid at the historical landing site', async () => {
    const tile = await openTile(data())
    expect(tile.stepX).toBe(2)
    expect(tile.stepY).toBe(2)
    expect(Number.isFinite(heightAt(tile, 0, 0))).toBe(true)
    expect(heightAt(tile, tile.west - 1, tile.north)).toBeUndefined()
  })
  it('rejects an HTML error response before allocating a terrain mesh', async () => {
    await expect(openTile(new TextEncoder().encode('<!doctype html><title>Temporarily unavailable</title>').buffer)).rejects.toThrow('Invalid MOON')
  })
  it('does not turn missing heights into flat ground', async () => {
    const tile = data()
    const header = new DataView(tile)
    header.setUint32(4, header.getUint32(4, true) + 1, true)
    await expect(openTile(tile)).rejects.toThrow('Incomplete MOON')
  })
})
