import { describe, expect, it } from 'vitest'
import { studioPixels } from './studio'

describe('studio panorama', () => {
  it('keeps a uniform sky in linear light and fills every reflection tile', () => {
    const { image, width, height } = studioPixels(Uint8ClampedArray.of(255, 128, 0, 255), 1, 1)
    expect([width, height]).toEqual([384, 512])
    let filled = 0,
      wrong = 0
    for (let p = 0; p < image.length; p += 4) {
      if (!image[p + 3]) continue
      filled++
      if (image[p] !== 255 || image[p + 1] !== 55 || image[p + 2] !== 0 || image[p + 3] !== 255) wrong++
    }
    expect(wrong).toBe(0)
    expect(filled).toBe(6 * (128 ** 2 + 64 ** 2 + 32 ** 2 + 7 * 16 ** 2))
  })

  it('places ceiling and floor on opposite faces and blurs the horizon on rough surfaces', () => {
    const pano = Uint8ClampedArray.of(255, 0, 0, 255, 0, 0, 255, 255)
    const { image, width } = studioPixels(pano, 1, 2)
    const at = (x: number, y: number) => Array.from(image.subarray((y * width + x) * 4, (y * width + x) * 4 + 3))
    expect(at(192, 64)).toEqual([255, 0, 0])
    expect(at(192, 192)).toEqual([0, 0, 255])
    expect(at(64, 64)).toEqual([255, 0, 0])
    const [red, green, blue] = at(6 * 48 + 8, 4 * (128 - 16) + 8)
    expect(red).toBeGreaterThan(64)
    expect(blue).toBeGreaterThan(64)
    expect(green).toBe(0)
    expect(Math.abs(red + blue - 255)).toBeLessThanOrEqual(1)
  })
})
