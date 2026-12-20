import { describe, expect, it } from 'vitest'
import { readoutName } from './readout'

const base = { label: { zh: 'X', en: 'X' } }
const fieldAt = (s: number) => 2 * Math.tan((20 * Math.PI) / 180) * 10 ** s

describe('readout names what the frame holds', () => {
  it('the heliosphere node is not named over the Earth and Moon or the inner planets', () => {
    // The Moon (384,000 km out) is not yet in a 2.3e8 m frame.
    expect(readoutName('heliosphere', fieldAt(8.5), base).label.zh).toBe('地球')
    expect(readoutName('heliosphere', fieldAt(9.0), base).label.zh).toBe('地球与月球')
    expect(readoutName('heliosphere', fieldAt(11.5), base).label.zh).toBe('内太阳系')
    expect(readoutName('heliosphere', fieldAt(13), base).label.zh).toBe('太阳系')
    // The 120 au shell (240 au across) is in the frame.
    expect(readoutName('heliosphere', fieldAt(14.5), base).label.zh).toBe('日球层')
  })
  it('a 2 nm double helix gets its own stop between the nucleosome and the atom', () => {
    expect(readoutName('atoms', fieldAt(-8.3), base).label.zh).toBe('DNA 双螺旋')
    expect(readoutName('nucleosome', fieldAt(-8.0), base).label.zh).toBe('DNA 双螺旋')
    expect(readoutName('nucleosome', fieldAt(-7.6), base)).toBe(base)
    expect(readoutName('carbon', fieldAt(-9.2), base)).toBe(base)
  })
  it('a generated web is never named as a real structure', () => {
    expect(readoutName('laniakea', fieldAt(25), base).label.zh).toBe('宇宙网')
    expect(readoutName('local-group', fieldAt(24), base).label.zh).toBe('宇宙网')
    expect(readoutName('local-group', fieldAt(22.5), base)).toBe(base)
  })
})
