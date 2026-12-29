import { describe, expect, it } from 'vitest'
import { SLIDER, sliderAt, voltsAt, beatAt, clockLate, currentOf, DESK, drift, emf, fluxSlope, GRID, HOUSE, hertzOf, LINE, LINE_OHMS, lampCurrent, leastVolts, lineLoss, linkedFlux, loseMachines, MAGNET_FLUX, phases, Rhythm, rimSpeed, ringFlux, shake, spin, UNIT, walkYears, waterFlow, wattsAt } from './model'

describe('a magnet and a coil', () => {
  it('gives nothing while the magnet stands still, however strong it is', () => {
    for (const h of [0, 0.02, 0.05]) expect(Math.abs(emf(h, 0))).toBe(0)
  })
  it('linked flux is the sum over the turns', () => {
    for (const h of [0, 0.013, 0.031, 0.059]) {
      let sum = 0; const n = 4000
      for (let i = 0; i < n; i++) sum += ringFlux(h + ((i + 0.5) / n - 0.5) * DESK.coilLength)
      expect(linkedFlux(h) / (sum / n * DESK.turns)).toBeCloseTo(1, 6)
    }
  })
  it('slope is the derivative of the linked flux', () => {
    for (const h of [0.004, 0.02, 0.045]) expect((linkedFlux(h + 1e-6) - linkedFlux(h - 1e-6)) / 2e-6 / fluxSlope(h)).toBeCloseTo(1, 4)
  })
  it('volts times seconds only depends on where the magnet starts and stops, not on how fast it goes', () => {
    const push = (seconds: number) => { let sum = 0; const n = 20000, dt = seconds / n; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; sum += emf(DESK.high * (1 - t), -DESK.high / seconds) * dt } return sum }
    const change = linkedFlux(DESK.low) - linkedFlux(DESK.high)
    expect(push(0.1) / change).toBeCloseTo(1, 5); expect(push(2) / change).toBeCloseTo(1, 5)
  })
  it('in and out give opposite signs, and twice the speed twice the volts', () => {
    expect(emf(0.03, -0.3)).toBeGreaterThan(0); expect(emf(0.03, 0.3)).toBeCloseTo(-emf(0.03, -0.3), 12); expect(emf(0.03, -0.6)).toBeCloseTo(2 * emf(0.03, -0.3), 12)
  })
  it('a quick push lights the lamp and a slow one does not', () => {
    const peak = (seconds: number) => Math.max(...Array.from({ length: 200 }, (_, i) => Math.abs(emf(DESK.high * i / 199, DESK.high / seconds))))
    expect(lampCurrent(peak(1))).toBe(0); expect(lampCurrent(peak(0.15))).toBeGreaterThan(0.005); expect(lampCurrent(-5)).toBeLessThan(0)
  })
  it('counts a steady hand', () => {
    const r = new Rhythm(); let t = 0
    for (; t < 4; t += 1 / 60) r.push(t, 0.03 + 0.025 * Math.cos(t * 2 * Math.PI * 2.5))
    expect(r.hertz(t)).toBeCloseTo(2.5, 1); expect(r.hertz(t + 2)).toBe(0)
  })
  it('the magnet is an ordinary one', () => { expect(MAGNET_FLUX).toBeGreaterThan(4e-4); expect(MAGNET_FLUX).toBeLessThan(5e-4) })
})

describe('the machine', () => {
  it('75 turns a minute and 40 pairs of poles make 50 beats a second', () => { expect(hertzOf(UNIT.rpm)).toBe(50) })
  it('the rim keeps up with a fast train', () => { expect(rimSpeed(UNIT.rpm)).toBeCloseTo(264.9, 1) })
  it('drinks a swimming pool every few seconds', () => { expect(waterFlow(UNIT.megawatts)).toBeGreaterThan(900); expect(waterFlow(UNIT.megawatts)).toBeLessThan(980) })
  it('three windings always add up to nothing', () => { for (const a of [0, 1, 2.2, 5]) expect(phases(a).reduce((x, y) => x + y)).toBeCloseTo(0, 12) })
  it('settles at full speed and stops again', () => {
    let v = 0; for (let i = 0; i < 1500; i++) v = spin(v, 1, 0.01); expect(v).toBeCloseTo(75, 1); for (let i = 0; i < 3000; i++) v = spin(v, 0, 0.01); expect(v).toBeLessThan(0.01)
  })
})

describe('electrons', () => {
  const kettle = currentOf(1800)
  it('crawl a quarter of a millimetre a second for a kettle', () => { expect(drift(kettle, HOUSE.wire) * 1000).toBeCloseTo(0.241, 3) })
  it('shake over two thousandths of a millimetre, a thirtieth of a hair', () => {
    expect(shake(kettle) * 1e6).toBeCloseTo(2.17, 2); expect(HOUSE.hair / shake(kettle)).toBeGreaterThan(30)
    // Same thing by adding up the motion over half a beat.
    let x = 0; const n = 10000, dt = 0.01 / n; for (let i = 0; i < n; i++) x += Math.SQRT2 * drift(kettle, HOUSE.wire) * Math.sin((i + 0.5) / n * Math.PI) * dt
    expect(x / shake(kettle)).toBeCloseTo(1, 6)
  })
  it('pushed by hand at the real speed, they boil the same kettle', () => { expect(wattsAt(drift(kettle, HOUSE.wire), 1800)).toBeCloseTo(1800, 6) })
  it('need nine centuries from the Three Gorges to Shanghai', () => { expect(walkYears()).toBeGreaterThan(925); expect(walkYears()).toBeLessThan(935) })
})

describe('the long line', () => {
  it('has the resistance of its conductors', () => { expect(LINE_OHMS).toBeCloseTo(20.89, 2); expect(LINE.watts / LINE.volts).toBe(LINE.amperes) })
  it('burns 6 % at its real voltage, and a quarter as much at twice the voltage', () => { expect(lineLoss(1e6)).toBeCloseTo(0.0627, 4); expect(lineLoss(2e6) * 4).toBeCloseTo(lineLoss(1e6), 12) })
  it('delivers nothing below a quarter of a million volts', () => { expect(leastVolts() / 1000).toBeCloseTo(250.3, 1); expect(lineLoss(leastVolts())).toBeCloseTo(1, 12); expect(lineLoss(220)).toBe(1) })
})

describe('the slider of the line', () => {
  it('starts where everything is lost and comes back to the same place', () => { expect(lineLoss(voltsAt(0))).toBeCloseTo(1, 12); expect(voltsAt(1)).toBeCloseTo(SLIDER.high, 3); expect(voltsAt(sliderAt(1e6))).toBeCloseTo(1e6, 3) })
  it('shows a change at every push', () => { for (let k = 0; k < 0.8; k += 0.05) expect(lineLoss(voltsAt(k)) - lineLoss(voltsAt(k + 0.05))).toBeGreaterThan(0.008) })
  it('has most of the town lit half way along', () => { expect(lineLoss(voltsAt(0.5))).toBeCloseTo(0.156, 2) })
})

describe('one beat', () => {
  const run = loseMachines(3000)
  it('holds 50 exactly when nothing happens', () => { expect(loseMachines(0, 20).every(b => b.hz === 50 && b.slip === 0)).toBe(true) })
  it('starts to fall at the rate the turning mass allows', () => { expect((run[1].hz - 50) / 0.05).toBeCloseTo(-50 * 0.03 / (2 * GRID.inertia), 2) })
  it('dips a little, recovers, and the clocks stay behind', () => {
    const low = Math.min(...run.map(b => b.hz)); expect(low).toBeGreaterThan(49.7); expect(low).toBeLessThan(49.85)
    const end = run[run.length - 1]; const off = (t: number) => Math.abs(beatAt(run, t).hz - 50); expect(off(89)).toBeLessThan(off(45) / 2); expect(off(89)).toBeLessThan(0.03); expect(end.extra).toBeCloseTo(3000, -2); expect(clockLate(end.slip)).toBeGreaterThan(0)
  })
  it('does not depend on the step', () => { expect(beatAt(loseMachines(3000, 30, 0.005), 7.33).hz).toBeCloseTo(beatAt(run, 7.33).hz, 5) })
})
