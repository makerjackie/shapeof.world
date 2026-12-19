import { describe, expect, it } from 'vitest'
import { Controller, PERSON_S, TOUR } from './controller'
import { SPIKE_FOV_Y } from './engine/spike-graph'
import { fieldHeightM, humanLength, LIGHT_YEAR_M, powerOfTen } from './format'
import { SINK, sinkFor } from './scene/sink'

describe('readouts', () => {
  it('formats lengths in human units', () => {
    expect(humanLength(1.3)).toBe('1.3 m')
    expect(humanLength(0.0123)).toBe('1.2 cm')
    expect(humanLength(4.6e-6)).toBe('4.6 µm')
    expect(humanLength(7.3e-12)).toBe('7.3 pm')
    expect(humanLength(1.2e-14)).toBe('12 fm')
    expect(humanLength(1.2e-10)).toBe('0.12 nm')
    expect(humanLength(2.5e4)).toBe('25 km')
    expect(humanLength(7.3e9)).toBe('7.3 million km')
    expect(humanLength(7.3e9, 'zh')).toBe('730 万公里')
    expect(humanLength(0.05 * 1.495978707e11 * 3)).toBe('0.15 au')
    expect(humanLength(3e11)).toBe('2 au')
    expect(humanLength(4.24 * LIGHT_YEAR_M)).toBe('4.2 light years')
    expect(humanLength(2.5e6 * LIGHT_YEAR_M, 'zh')).toBe('250 万光年')
    expect(humanLength(9.3e10 * LIGHT_YEAR_M, 'zh')).toBe('930 亿光年')
  })

  it('gives the field height as a power of ten', () => {
    const h = fieldHeightM(0, SPIKE_FOV_Y)
    expect(h).toBeCloseTo(0.728, 3)
    expect(powerOfTen(h)).toEqual({ mantissa: '10', exponent: '−0.1' })
    expect(powerOfTen(1e21).exponent).toBe('21.0')
  })
})

describe('controller', () => {
  it('never orbits while zooming, and resets the view', () => {
    const c = new Controller(PERSON_S, false)
    c.wheel(1)
    c.drag(100, 50, 900)
    expect(c.yaw).toBe(0)
    for (let i = 0; i < 200; i++) c.step(1 / 60)
    c.drag(100, 50, 900)
    expect(c.yaw).not.toBe(0)
    c.resetView()
    for (let i = 0; i < 300; i++) c.step(1 / 60)
    expect(c.yaw).toBe(0)
    expect(c.pitch).toBe(0)
  })

  it('plays the tour at ≤ 0.8 decades/s and ends back at the person', () => {
    const c = new Controller(PERSON_S, false)
    c.play(TOUR)
    let prev = c.s
    let t = 0
    while (c.playing && t < 400) {
      c.step(1 / 60)
      expect(Math.abs(c.s - prev) * 60).toBeLessThanOrEqual(0.8 + 1e-6)
      prev = c.s
      t += 1 / 60
    }
    expect(c.playing).toBe(false)
    expect(c.s).toBeCloseTo(PERSON_S, 6)
  })

  it('a drag during the tour stops it in place, then orbits', () => {
    const c = new Controller(PERSON_S, false)
    c.play(TOUR)
    for (let i = 0; i < 300; i++) c.step(1 / 60)
    const s = c.s
    c.drag(80, 0, 900)
    expect(c.playing).toBe(false)
    expect(c.s).toBe(s)
    expect(c.yaw).not.toBe(0)
  })

  it('snaps under reduced motion and does not autoplay', () => {
    const c = new Controller(PERSON_S, true)
    c.play()
    expect(c.playing).toBe(false)
    c.flyTo(10)
    c.step(1 / 60)
    expect(c.s).toBe(10)
  })
})

describe('focus sink', () => {
  const at = (s: number) => sinkFor(10 ** s, 900, SPIKE_FOV_Y)

  it('is off and sharp above the skin; each pull ends with the next layer sharp', () => {
    expect(at(-3).active).toBe(false)
    expect(at(-3).layers[0].alpha).toBe(1)
    expect(at(-3.5).layers[0].blurPx).toBeLessThan(0.3)
    SINK.pulls.forEach(([from, to], i) => {
      expect(at(from + 0.01).layers[i].blurPx, `pull ${i} start`).toBeLessThan(0.3)
      expect(at(to - 0.01).layers[i + 1].blurPx, `pull ${i} end`).toBeLessThan(0.3)
      // The layer it left has gone before the next pull starts (or 0.3 decade after the last one).
      const gone = i + 1 < SINK.pulls.length ? SINK.pulls[i + 1][0] : to - 0.3
      expect(at(gone).layers[i].alpha, `pull ${i}: the upper layer has gone`).toBeLessThan(0.002)
    })
  })

  it('always shows recognisable structure: a visible layer blurred by ≤ 12 px (haze ≤ 0.05 decade in all)', () => {
    let haze = 0
    const hazeAt: string[] = []
    for (let s = -3.5; s >= -7; s -= 0.005) {
      const st = at(s)
      const ok = st.layers.some((l, i) => i >= st.top && i <= st.bottom && l.alpha >= 0.3 && l.blurPx <= 12)
      if (!ok) {
        haze += 0.005
        hazeAt.push(`${s.toFixed(3)} [${st.layers.map((l) => `${l.blurPx.toFixed(0)}px/${l.alpha.toFixed(2)}`).join(' ')}]`)
      }
    }
    console.log(`featureless haze: ${haze.toFixed(3)} decade${hazeAt.length ? ' at ' + hazeAt.join(', ') : ''}`)
    expect(haze).toBeLessThanOrEqual(0.05)
  })

  it('changes monotonically with s: a layer that has started to dim never comes back', () => {
    const prev = [1, 1, 1, 1]
    for (let s = -3.5; s >= -7; s -= 0.005) {
      at(s).layers.forEach((l, i) => {
        expect(l.alpha, `layer ${i} at s=${s.toFixed(3)}`).toBeLessThanOrEqual(prev[i] + 1e-12)
        prev[i] = l.alpha
      })
    }
  })
})
