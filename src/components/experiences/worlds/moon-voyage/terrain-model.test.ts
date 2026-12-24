import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Texture } from 'three'
import { groundLight, heightAt, layGround, openTile } from './ground'
import { ejecta, surface } from './rocks'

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

describe('rocks on the approach', () => {
  it('keeps the same obstacles on mobile and desktop while reducing small debris', () => {
    const crater = { x: 366, z: -100, r: 92 }
    const desktop = ejecta(crater, false), phone = ejecta(crater, true)
    expect(phone.length).toBeLessThan(desktop.length)
    expect(phone.filter(s => s.r > 0.75)).toEqual(desktop.filter(s => s.r > 0.75))
    expect(desktop.every(s => s.r <= 0.3 || Math.hypot(s.x, s.z) >= 16)).toBe(true)
  })

  it('grounds blocks on the rendered diagonal, not the omitted height samples', () => {
    const tile = { w: 3, h: 3, stepX: 2, stepY: 2, west: -2, north: 2, heights: new Float32Array([0, 0, 0, 0, 7, 0, 0, 0, 4]) }
    const map = new Texture()
    const patch = layGround(tile, groundLight(), map, 2, (x, y, h, out) => out.set(x, h, -y), [1, 1, 1, 1])
    const { height } = surface(patch, 2)
    expect(height(-1, -1)).toBe(0)
    expect(height(0, 0)).toBe(0)
    expect(height(1, 1)).toBe(2)
    expect(height(-3, 0)).toBeUndefined()
    patch.mesh.geometry.dispose()
    patch.mesh.material.dispose()
    map.dispose()
  })
})
