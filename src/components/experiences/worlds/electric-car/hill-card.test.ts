import { describe, expect, it } from 'vitest'
import { hillCrop } from './hill-card'

describe('downhill sharing', () => {
  it('uses the lens shift, keeps the crop on screen and preserves the projection', () => {
    for (const [w,h,cx,cy] of [
      [1440,900,.616,.444], [844,390,.622,.38], [390,844,.46,.486],
      [320,568,.482,.502], [2048,2048,.616,.444], [2400,820,.616,.444],
    ]) {
      const {x,y,sw,sh} = hillCrop(w,h,cx,cy)
      expect(sw/sh).toBeCloseTo(1080/600,8)
      expect(x).toBeGreaterThanOrEqual(0)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(x+sw).toBeLessThanOrEqual(w)
      expect(y+sh).toBeLessThanOrEqual(h)
      if (w>1.5*h) expect((cx*w-x)/sw).toBeCloseTo(.5,6)
      expect((cy*h-y)/sh).toBeCloseTo(.45,6)
    }
  })
})
