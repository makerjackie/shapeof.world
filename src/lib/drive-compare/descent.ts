import {
  CAR, createCar, G, generatorForceN, kineticWh, MAX_BRAKE, ROTORS_KJ_PER_K,
  rotorCoolingKW, stepCar, type CarState,
} from './vehicle'

/**
 * Matched experiments, not vehicle specifications or driving instructions.
 * A negative grade is a fall relative to horizontal run. The stop zone is
 * measured along the road, to the centre of the car. Both rigs have the
 * electric model's loaded mass, reflected rotational inertia and road loads.
 */
export const HILL = {
  from: 136, to: 152, end: 210, grade: -6, speedKmh: 72, massKg: CAR.curbKg + 75,
  soc: .62, near: .98, packC: 26, seconds: 20,
} as const
export const HZ = 90
export const INPUT_HZ = 9
export const SAMPLES = HILL.seconds * INPUT_HZ
const TICKS = HZ / INPUT_HZ
const DT = 1 / HZ
const slope = Math.atan(HILL.grade / 100)
export const initialWh = kineticWh(HILL.massKg, HILL.speedKmh)
export const DEMO_INPUT: readonly number[] = [...Array<number>(3 * INPUT_HZ).fill(0), .42]

const bounded = (n: number, min: number, max: number, fallback: number) =>
  Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback

/** A decision, not a recording of frame positions. Each request is held until changed. */
export const effort = (n: number) => Math.round(bounded(n, 0, 1, 0) * 50) / 50
export const slotAt = (tick: number) => Math.min(SAMPLES - 1, Math.floor(tick / TICKS))

/** The gas rig is in direct fourth, with an ideal clutch. The displayed
 * transmission has a 41:11 final drive and a 383.759 mm rolling radius.
 * Negative mean effective pressure in kPa follows Lee (2009) §3.3.4,
 * eqs. 3.27–28, scaled to the illustrated four cylinders (89 × 100 mm).
 * No throttle, idle fuel, clutch slip transient or extra rotating mass.
 * Brake force is a REQUEST: the pads always make up the remainder.
 */
const finalPerMetre = (41 / 11) / .383759
const litres = Math.PI * .089 ** 2 * .1 * 1000
function overrun(speed: number, brakeN: number) {
  const shaftRpm = speed * finalPerMetre * 30 / Math.PI
  const engaged = brakeN > 0 && shaftRpm >= 800
  const rpm = engaged ? shaftRpm : 0
  const torqueNm = engaged ? (.02 * rpm + 80) * litres / (4 * Math.PI) : 0
  const engineN = Math.min(brakeN, torqueNm * finalPerMetre)
  return { engaged, rpm, engineN, frictionN: brakeN - engineN }
}

export type StopResult = 'rolling' | 'early' | 'parked' | 'late' | 'past' | 'timeout'
export function resultAt(metres: number, speedKmh: number, time: number): StopResult {
  if (speedKmh === 0) return metres < HILL.from ? 'early' : metres > HILL.to ? 'late' : 'parked'
  if (metres >= HILL.end - 1e-8) return 'past'
  return time >= HILL.seconds ? 'timeout' : 'rolling'
}

export type DriveFrame = {
  time: number; metres: number; speedKmh: number; result: StopResult
  pedal: number; brakeN: number; brakeKW: number
  kineticWh: number; gravityWh: number; rollingWh: number; dragWh: number
  conversionWh: number; auxWh: number; recoveredWh: number; consumedWh: number
  frictionWh: number; brakeC: number; regenKW: number; frictionKW: number
  currentA: number; voltage: number; soc: number; packC: number
  conversionKW: number; auxKW: number; limited: boolean
  ice: ReturnType<typeof overrun> & {
    engineWh: number; frictionWh: number; brakeC: number; crankAngle: number
  }
  car: CarState
}
export type DriveRun = { frames: DriveFrame[]; last: DriveFrame; peak: DriveFrame }
export type PackStart = { soc?: number; packC?: number }

/** The same fixed clock is used by hand, by the guide and on a fresh link.
 * Finite differences use work over the actual dx, never power × render dt.
 * A stop is terminal: no creep downhill, no extra energy on a paused frame.
 */
export class Descent {
  private car: CarState
  private engineWh = 0
  private discWh = 0
  private discC = 23
  private crank = 0
  private request = 0
  tick = 0
  result: StopResult = 'rolling'

  constructor({ soc = HILL.soc, packC = HILL.packC }: PackStart = {}) {
    this.car = createCar({
      speedKmh: HILL.speedKmh,
      soc: bounded(soc, 0, 1, HILL.soc),
      packC: bounded(packC, -30, 60, HILL.packC),
    })
    stepCar(this.car, this.command(), 0)
  }

  private command() {
    // Zero is genuine coasting on this rig, unlike the regular lift-off stop.
    return { loadKg: HILL.massKg - CAR.curbKg, grade: HILL.grade, regen: 0, brake: this.request }
  }

  /** One control sample every ten physics steps. The polling rate of the
   * touchscreen, a hidden tab or a 120 Hz screen cannot move the timestamps. */
  sample(value: number) {
    if (this.result !== 'rolling' || this.tick % TICKS !== 0) return
    const next = effort(value)
    if (next === this.request) return
    this.request = next
    stepCar(this.car, this.command(), 0)
  }

  /** Project one fixed decision on a private copy. Keep the old request
   * until the next control sample, including the case where the car stops
   * before that sample arrives. The caller caches this until the next edit. */
  stopIfHeld(value: number) {
    if (this.result !== 'rolling') return
    const preview = new Descent()
    preview.car = { ...this.car }
    preview.tick = this.tick
    preview.request = this.request
    while (preview.result === 'rolling') {
      preview.sample(value)
      preview.step()
    }
    return preview.car.speed === 0 ? preview.car.distance : undefined
  }

  private get brakeN() {
    return this.car.speed > 0 ? HILL.massKg * (MAX_BRAKE * this.request) : 0
  }

  get brakeKW() {
    return this.brakeN * this.car.speed / 1000
  }

  step() {
    if (this.result !== 'rolling') return
    const c = this.car, x = c.distance
    const parts = overrun(c.speed, this.brakeN)
    const left = HILL.end - x
    let dt = DT
    if (left <= c.speed * DT + .5 * c.acceleration * DT ** 2) {
      dt = 2 * left / (c.speed + Math.sqrt(Math.max(0, c.speed ** 2 + 2 * c.acceleration * left)))
    }
    stepCar(c, this.command(), dt)
    const dx = c.distance - x
    this.engineWh += parts.engineN * dx / 3600
    this.discWh += parts.frictionN * dx / 3600
    this.discC += (parts.frictionN * dx / 1000 - dt * rotorCoolingKW(this.discC, dx / dt)) / ROTORS_KJ_PER_K
    if (parts.engaged) this.crank += dx * finalPerMetre
    this.tick++
    this.result = resultAt(c.distance, c.speedKmh, this.tick / HZ)
  }

  view(): DriveFrame {
    const c = this.car, brakeN = this.brakeN
    const unconstrained = Math.min(brakeN, generatorForceN(c.speed))
    const mechanical = c.speed > 0 ? -1000 * c.wheelKW / c.speed : 0
    return {
      time: this.result === 'past' ? c.elapsed : this.tick / HZ,
      metres: c.distance, speedKmh: c.speedKmh, result: this.result,
      pedal: this.request, brakeN, brakeKW: this.brakeKW,
      kineticWh: kineticWh(HILL.massKg, c.speedKmh),
      gravityWh: -HILL.massKg * G * Math.sin(slope) * c.distance / 3600,
      rollingWh: c.rollingWh, dragWh: c.dragWh,
      conversionWh: c.conversionWh, auxWh: c.auxWh,
      recoveredWh: c.recoveredWh, consumedWh: c.consumedWh,
      frictionWh: c.frictionWh, brakeC: c.brakeC, regenKW: c.regenKW, frictionKW: c.frictionKW,
      currentA: c.current, voltage: c.voltage, soc: c.soc, packC: c.packC,
      conversionKW: c.lossKW, auxKW: c.auxKW,
      limited: mechanical + 1e-7 < unconstrained,
      ice: { ...overrun(c.speed, brakeN), engineWh: this.engineWh, frictionWh: this.discWh,
        brakeC: this.discC, crankAngle: this.crank },
      car: { ...c },
    }
  }
}

/** Rebuild a bounded trace from decisions only. For a peak, take the first
 * maximum of REQUESTED wheel power so every pack is probed at the same instant. */
function integrate(input: readonly number[], pack?: PackStart, frames?: DriveFrame[]) {
  const run = new Descent(pack)
  let peak: DriveFrame | undefined
  for (;;) {
    run.sample(input[Math.min(slotAt(run.tick), input.length - 1)] ?? 0)
    const frame = frames ? run.view() : undefined
    if (frame) frames!.push(frame)
    if (!peak || run.brakeKW > peak.brakeKW) peak = frame ?? run.view()
    if (run.result !== 'rolling') return { last: frame ?? run.view(), peak }
    run.step()
  }
}

export function runDescent(input: readonly number[] = DEMO_INPUT, pack?: PackStart): DriveRun {
  const frames: DriveFrame[] = []
  return { ...integrate(input, pack, frames), frames }
}

/** A two-frame probe for the battery microscope. It never allocates a movie. */
export function summarizeDescent(input: readonly number[] = DEMO_INPUT, pack?: PackStart) {
  return integrate(input, pack)
}

export function frameAt(run: DriveRun, seconds: number): DriveFrame {
  const time = bounded(seconds, 0, run.last.time, 0)
  // The final road crossing can land between clock ticks. Preserve it
  // through the share protocol's five-decimal rounding.
  return time >= run.last.time - 5.1e-6 ? run.last : run.frames[Math.round(time * HZ)]
}

/** No residual 'loss' term. These independent totals should agree to roundoff. */
export function balanceWh(f: DriveFrame) {
  const available = initialWh + f.gravityWh
  const road = f.dragWh + f.rollingWh
  const losses = road + f.conversionWh + f.auxWh
  const net = f.recoveredWh - f.consumedWh
  const electricError = available - f.kineticWh - losses - net - f.frictionWh
  const combustionError = available - f.kineticWh - road - f.ice.engineWh - f.ice.frictionWh
  return { available, road, losses, net, electricError, combustionError }
}
