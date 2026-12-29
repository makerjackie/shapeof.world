import { describe, expect, it } from 'vitest'
import {
  BELL, FACE, HZ, INTERVAL_CENTS, SIDE, STRIKE, STRIKES, SWELL, bosses,
  displacement, envelope, nodes, phaseAt, pointAt, profile, shape, strikeAt,
} from './model'

describe('中层三组八号钟', () => {
  it('uses the original pitch pair, including the deviation from equal temperament', () => {
    expect(HZ).toEqual({ face: 257.7, side: 306.2 })
    expect(INTERVAL_CENTS).toBeCloseTo(298.538, 3)
    expect(Math.round(INTERVAL_CENTS / 100)).toBe(3)
    expect(BELL.totalMm).toBe(750)
  })

  it('has a lenticular mouth with two low tips and a raised centre', () => {
    const tip = profile(Math.PI / 2, 0), lip = profile(0, 0)
    expect(tip.y).toBeLessThan(.001)
    expect(lip.y).toBeCloseTo(.2, 4)
    expect(tip.x * 2).toBeCloseTo(.8, 2)
    expect(lip.z * 2).toBeCloseTo(.6, 3)
    for (let i = 0; i <= 180; i++) {
      const angle = Math.PI * i / 90
      const { x, z } = profile(angle, 0)
      // Untapered chord of the circular arc before the tiny ridge fillet.
      expect(Math.abs(x*x + z*z + (.4**2 - .3**2) * Math.abs(z) / .3 - .4**2)).toBeLessThan(.0007)
      expect(profile(angle, 1).y).toBe(1)
    }
  })

  it('puts 18 separate studs on each face in three rows', () => {
    const studs = bosses()
    expect(studs).toHaveLength(36)
    const rows = [...new Set(studs.map(s => s.height))]
    expect(rows).toHaveLength(3)
    for (const row of rows) for (const sign of [-1, 1]) {
      const group = studs.filter(s => s.height === row && Math.cos(s.angle) * sign > 0)
      expect(group).toHaveLength(6)
      expect(new Set(group.map(s => s.angle)).size).toBe(6)
    }
  })
})

describe('split (2,0) pair on the moving wall', () => {
  it('aligns each strike with an antinode and with a node of the other mode', () => {
    expect(strikeAt(FACE)[0]).toBe(0)
    const side = strikeAt(SIDE)[0] / profile(Math.PI/2, STRIKE.side.height).x
    expect(side).toBeCloseTo(2/3, 1)
    for (const a of STRIKES) {
      const b = a === FACE ? SIDE : FACE
      expect(shape(a, STRIKE[a].angle)).toBeCloseTo(1, 12)
      expect(shape(b, STRIKE[a].angle)).toBeCloseTo(0, 12)
      expect(nodes(a)).toHaveLength(4)
      for (const angle of nodes(a)) {
        expect(shape(a, angle)).toBeCloseTo(0, 12)
        expect(Math.abs(shape(b, angle))).toBeCloseTo(1, 12)
        const h = .12
        const still = pointAt(angle, h)
        const moving = (mode: typeof a) => pointAt(angle, h, mode === FACE ? SWELL : 0, mode === SIDE ? SWELL : 0)
        const travel = (pos: number[]) => Math.hypot(...pos.map((value, i) => value - still[i]))
        expect(travel(moving(a))).toBeLessThan(1e-12)
        expect(travel(moving(b))).toBeCloseTo(SWELL * envelope(h), 10)
      }
    }
  })

  it('changes sign four times round a section, with no horizontal nodal circle', () => {
    for (const mode of STRIKES) {
      const samples = Array.from({ length: 360 }, (_, i) => shape(mode, (i+.5)*Math.PI/180))
      expect(samples.filter((s, i) => s*samples[(i+1)%360] < 0)).toHaveLength(4)
      expect(envelope(1)).toBe(0)
      expect(envelope(0)).toBe(1)
      for (let i = 0; i < 100; i++) expect(envelope(i*.01)).toBeGreaterThan(envelope(i*.01+.01))
    }
  })

  it('preserves the measured pitch ratio when slowed down by 1,000', () => {
    for (const mode of STRIKES) {
      const period = 1000 / HZ[mode]
      expect(phaseAt(mode, period)).toBeCloseTo(2*Math.PI, 12)
      expect(displacement(mode, period*.25)).toBeCloseTo(-SWELL, 12)
      expect(displacement(mode, period*.75)).toBeCloseTo(SWELL, 12)
      expect(displacement(mode, period*3.1)).toBe(0)
    }
  })
})

describe('integrity of the exaggerated cross section', () => {
  it('keeps both walls in angular order even when an end moves inward', () => {
    // Check the entire cycle, including the maxima and the join of the
    // two casting halves. A thin join can fold if offset along its normal.
    let minimumArea = Infinity, minimumWall = Infinity
    for (const mode of STRIKES) for (let j=0; j<16; j++) {
      const d = SWELL*Math.sin(j*Math.PI/8)
      const a = mode===FACE ? d : 0, b = mode===SIDE ? d : 0
      for (const h of [0,.04,.2,.38,.61,.9,1]) {
        let prev = pointAt(0,h,a,b), oldInner = pointAt(0,h,a,b,-BELL.thickness)
        for (let i=1; i<=624; i++) {
          const phi = 2*Math.PI*i/624
          const outer = pointAt(phi,h,a,b), inner = pointAt(phi,h,a,b,-BELL.thickness)
          minimumArea = Math.min(minimumArea, prev[2]*outer[0]-prev[0]*outer[2],
            oldInner[2]*inner[0]-oldInner[0]*inner[2])
          minimumWall = Math.min(minimumWall, Math.hypot(outer[0],outer[2])-Math.hypot(inner[0],inner[2]))
          prev = outer
          oldInner = inner
        }
      }
    }
    expect(minimumArea).toBeGreaterThan(0)
    expect(minimumWall).toBeGreaterThan(BELL.thickness*.96)
  })
})

