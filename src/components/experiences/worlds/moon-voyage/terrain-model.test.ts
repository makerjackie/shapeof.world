import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Texture } from 'three'
import { advanceGround, groundLight, heightAt, layGround, lightTile, openTile, smallCraters } from './ground'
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
    const patch = advanceGround(layGround(tile, groundLight(), map, 2, (x, y, h, out) => out.set(x, h, -y), [1, 1, 1, 1]), Infinity)!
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

describe('building lunar terrain between frames', () => {
  it('can leave a crater field unfinished and resume the same impacts', () => {
    const job = smallCraters(64)
    expect(advanceGround(job, 0)).toBeUndefined()
    const resumed = advanceGround(job, Infinity)!, whole = advanceGround(smallCraters(64), Infinity)!
    expect(resumed.image.data).toEqual(whole.image.data)
    expect(resumed.rise(-0.125, 1.625)).toBe(whole.rise(0.875, 0.625))
    resumed.dispose(); whole.dispose()
  })

  it('keeps the horizon across column breaks and the shadowed side in the shade', () => {
    const heights = new Float32Array(65 * 19)
    for (let row = 0; row < 19; row++) heights[row * 65 + 49] = 32
    const tile = { w: 65, h: 19, stepX: 1, stepY: 1, west: 0, north: 9, heights }
    const job = lightTile(tile, 1, 20, 90)
    expect(advanceGround(job, 0)).toBeUndefined()
    const resumed = advanceGround(job, Infinity)!, whole = advanceGround(lightTile(tile, 1, 20, 90), Infinity)!
    const light = resumed.image.data as Uint8Array
    expect(light[(9 * 65 + 50) * 4 + 2]).toBe(255)
    expect(light[(9 * 65 + 12) * 4 + 2]).toBe(0)
    expect(light).toEqual(whole.image.data)
    resumed.dispose(); whole.dispose()
  })

  it('only publishes complete triangles around cutouts for higher resolution terrain', () => {
    const tile = { w: 34, h: 34, stepX: 1, stepY: 1, west: 0, north: 33, heights: new Float32Array(34 * 34) }
    const map = new Texture()
    const job = layGround(tile, groundLight(), map, 1, (x, y, h, out) => out.set(x, h, -y), [1, 1, 1, 1], { skip: x => x < 12 })
    expect(advanceGround(job, 0)).toBeUndefined()
    const { mesh } = advanceGround(job, Infinity)!
    const index = mesh.geometry.getIndex()!
    expect(index.count).toBe((33 - 12) * 33 * 6)
    expect(Array.from(index.array.slice(0, 6))).toEqual([12, 46, 13, 13, 46, 47])
    expect(index.getX(index.count - 1)).toBe(34 * 34 - 1)
    mesh.geometry.dispose(); mesh.material.dispose(); map.dispose()
  })
})
