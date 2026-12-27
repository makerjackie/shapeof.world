import { describe, expect, it } from 'vitest'
import { artHeight, artWidth, paintStillLife } from './artwork'
import { planGrid } from './evidence'
import { sampleCache } from './picture'
import { luminanceIndex, patchSampler } from './sampleLight'

describe('public drawing → 14 px teaching patches', () => {
  const colours = new Uint8ClampedArray([
    255, 0, 0, 255,   0, 255, 0, 255,
    0, 0, 255, 255,   255, 255, 255, 255,
  ])
  const mean = luminanceIndex(colours, 2, 2)
  it('integrates exact weights and fractional pixel edges including the last corner', () => {
    expect(mean(0, 0, 1, 1)).toBeCloseTo(255 * .2126, 10)
    expect(mean(1, 0, 2, 1)).toBeCloseTo(255 * .7152, 10)
    expect(mean(0, 1, 1, 2)).toBeCloseTo(255 * .0722, 10)
    expect(mean(1.5, 1.25, 2, 2)).toBeCloseTo(255, 10)
    expect(mean(0, 0, 2, 2)).toBeCloseTo(127.5, 10)
    const expected = 255 * (.25 * .2126 + .75 * .7152 + .125 * .0722 + .375) / 1.5
    expect(mean(.75, 0, 1.75, 1.5)).toBeCloseTo(expected, 10)
  })

  it('weights a partial grey border by area before grouping and honours a centred crop', () => {
    const full = patchSampler(mean, 2, 2, 2, 7, 7, 28, 28)
    expect(full(0, 0)).toBeCloseTo((3 * 127 + 255 * .2126) / 4, 10)
    expect(full(2, 2)).toBeCloseTo((3 * 127 + 255) / 4, 10)
    expect(full(1, 1)).toBeCloseTo(127.5, 10)
    expect(full(0, 3)).toBe(127)
    const centre = patchSampler(mean, 2, 2, 1, 0, 0, 14, 28)
    expect(centre(0, 0)).toBeCloseTo(255 * (.2126 + .7152) / 2, 10)
    expect(centre(1, 0)).toBeCloseTo(255 * (.0722 + 1) / 2, 10)
  })

  it('matches a direct pixel-overlap calculation on the actual drawing at every crop', () => {
    const rgba = new Uint8ClampedArray(4 * artWidth * artHeight)
    paintStillLife(rgba)
    const pixel = (x: number, y: number) => {
      const i = 4 * (y * artWidth + x)
      return rgba.slice(i, i + 4)
    }
    expect([...pixel(710, 122)]).toEqual([249, 201, 130, 255])
    expect([...pixel(302, 264)]).toEqual([255, 246, 228, 255])
    const index = luminanceIndex(rgba, artWidth, artHeight)
    for (let pc = 20; pc <= 100; pc++) {
      const kept = Math.round(artWidth * pc / 100)
      const { width, height } = planGrid(kept, artHeight)
      expect(Math.max(width, height)).toBeLessThan(2048)
      const scale = Math.min(width / kept, height / artHeight)
      const w = Math.round(scale * kept), h = Math.round(scale * artHeight)
      const left = Math.round((width - w) / 2), top = Math.round((height - h) / 2)
      const sample = patchSampler(index, artWidth, artHeight, kept, left, top, w, h)
      const dx = (artWidth - kept) / 2
      for (const [row, col] of [[0, 0], [Math.floor(height / 28), Math.floor(width / 28)], [height / 14 - 1, width / 14 - 1]]) {
        const x0 = (14 * col - left) * kept / w + dx, x1 = x0 + 14 * kept / w
        const y0 = (14 * row - top) * artHeight / h, y1 = y0 + 14 * artHeight / h
        let total = 0
        for (let y = Math.max(0, Math.floor(y0)); y < Math.min(artHeight, y1); y++) {
          for (let x = Math.floor(Math.max(dx, x0)); x < Math.min(dx + kept, x1); x++) {
            const overlapX = Math.min(x + 1, x1, dx + kept) - Math.max(x, x0, dx)
            const overlapY = Math.min(y + 1, y1) - Math.max(y, y0)
            const [r, g, b] = pixel(x, y)
            total += overlapX * overlapY * (.2126 * r + .7152 * g + .0722 * b - 127)
          }
        }
        expect(sample(row, col)).toBeCloseTo(127 + total / ((x1 - x0) * (y1 - y0)), 7)
      }
    }
  })

  it('shares one drawing across repeated reads until the sentence experiment is reset', () => {
    const cache = sampleCache(() => ({
      source: {} as HTMLCanvasElement, width: artWidth, height: artHeight,
    }))
    const first = cache.read()
    expect(cache.read()).toBe(first)
    cache.clear()
    expect(cache.read()).not.toBe(first)
  })

  it('rejects unfilled source buffers', () => {
    expect(() => paintStillLife(colours)).toThrow(RangeError)
    expect(() => luminanceIndex(colours, 3, 2)).toThrow(RangeError)
  })
})
