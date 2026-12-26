import { describe, expect, it } from 'vitest'
import { DEPTH_BIAS, junctionDepths } from './junctions'

/** A U-shaped vessel. The cut moves upward. The far arm is detached until
 * the plane reaches the arch, 10.5 mm above the heart's centre. */
function fixture() {
  const size = [26, 60, 11], origin = [-5, -40, -5]
  const volume = new Uint8Array(size[0] * size[1] * size[2] * 4)
  const index = (x: number, y: number, z = 5) => x + (y + z * size[1]) * size[0]
  const row = (y: number, value: number) => {
    for (let x = 6; x < 25; ++x) volume[index(x, y) * 4] = value
  }
  for (let y = 4; y <= 50; ++y) volume[index(5, y) * 4] = 255
  for (let y = 32; y <= 50; ++y) volume[index(25, y) * 4] = 255
  row(50, 255)
  const cut = () => {
    const map = junctionDepths(volume, size, origin, 1, [0, 1, 0])
    return (x: number, y: number, z = 5) => {
      const i = index(x, y, z) * 2
      return map[i + 1] ? map[i] - DEPTH_BIAS : null
    }
  }
  return { row, cut, origin }
}

describe('cutaway vessel connections', () => {
  it('keeps the rooted wall visible and hides a floating tip until its bridge is reached', () => {
    const { cut } = fixture()
    const depth = cut()
    expect(depth(5, 32)).toBeNull()
    expect(depth(25, 32)).toBe(11)
    expect(depth(25, 37)).toBe(11)
    expect(depth(25, 32, 3)).toBe(11)
    expect(depth(0, 33)).toBeNull() // The rim halo cannot wrap across a row.
  })

  it('chooses the lower of two bridges and skips submillimetre contact', () => {
    const { row, cut } = fixture()
    row(44, 255)
    row(38, 17)
    expect(cut()(25, 32)).toBe(5)
    row(38, 255)
    expect(cut()(25, 32)).toBe(-1)
  })

  it('leaves the mesh visible if the ventricle lies outside the volume', () => {
    const { origin, cut } = fixture()
    origin[0] += 26
    expect(cut()(25, 32)).toBeNull()
  })
})
