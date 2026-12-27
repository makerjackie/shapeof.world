import { describe, expect, it } from 'vitest'
import { decodeShareState, encodeShareState } from '~/lib/share-state'
import { publishSetup, readSetup } from './journey'
import { COOL_K, HOT_K, relativeLabel, relativeLight, wavelength } from './thermal'

describe('spark spectrum window', () => {
  it('uses each temperature’s own 700 nm radiance as a reference', () => {
    expect(relativeLight(700, HOT_K)).toBe(1)
    expect(relativeLight(700, COOL_K)).toBe(1)
    // Independent ratios from c₂ = hc/k = 1.438776877 × 10⁷ nm K.
    expect(relativeLight(550, HOT_K)).toBeCloseTo(.14831218, 7)
    expect(relativeLight(550, COOL_K)).toBeCloseTo(.03125602, 7)
    expect(relativeLight(620, HOT_K)).toBeCloseTo(.42037589, 7)
    expect(relativeLight(620, COOL_K)).toBeCloseTo(.20123166, 7)
  })
  it('shows a short-wavelength tail even when the displayed value is very low', () => {
    for (let nm = 400; nm < 700; nm++) {
      const cooler = relativeLight(nm, COOL_K)
      expect(cooler).toBeGreaterThan(0)
      expect(relativeLight(nm, HOT_K)).toBeGreaterThan(cooler)
      expect(relativeLight(nm + 1, COOL_K)).toBeGreaterThan(cooler)
    }
    expect(relativeLabel(relativeLight(400, COOL_K))).toBe('<0.01%')
    expect(relativeLabel(relativeLight(700, COOL_K))).toBe('100%')
  })
  it('shares a bounded position and distinguishes restoring an observation from making one', () => {
    const entry = readSetup({ at:'spectrum', nm:'585.24', seen:'1' },false,true)
    const packed = encodeShareState(publishSetup(entry))
    expect(readSetup(decodeShareState(packed),false,false))
      .toMatchObject({ observation:{ nm:585.2, via:'link' }, paused:true })
    expect(readSetup({ at:'spectrum', nm:'Infinity' },false,false).observation).toEqual({ nm:550, via:'ready' })
    expect(readSetup({ at:'spectrum', nm:'935' },false,false).observation?.nm).toBe(700)
    expect(readSetup({ at:'watch', nm:'620' },false,false).observation).toBeUndefined()
    expect(wavelength(-10)).toBe(400)
  })
})
