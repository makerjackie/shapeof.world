/**
 * The physics of the world, with no picture in it. Every number here is explained in SOURCE.md.
 * SI units unless a name says otherwise.
 */
export const TAU = Math.PI * 2
export const MAINS_HZ = 50
const E = 1.602176634e-19

// ---------------------------------------------------------------- 1. a magnet and a coil

/** The coil and the magnet on the desk. The wire is drawn thicker than it is; the turns are the ones counted. */
export const DESK = {
  turns: 2400, coilLength: 0.065, coilRadius: 0.0235, magnetLength: 0.05, magnetRadius: 0.0112,
  /** Remanence of an ordinary neodymium magnet, tesla. */
  remanence: 1.2,
  /** Resistance of the coil: 0.25 mm copper wire. */
  ohms: 124,
  /** A white LED filament lets nothing through below this. */
  lampVolts: 2.7, lampOhms: 60,
  /** Middle of the magnet above the middle of the coil, pushed right in and pulled right out, metres. */
  low: 0, high: 0.059,
} as const

/** Magnetic flux of the whole magnet, webers. */
export const MAGNET_FLUX = DESK.remanence * Math.PI * DESK.magnetRadius ** 2

/** Flux of a thin bar magnet through one ring on its axis, `x` metres from the magnet's middle: two poles seen from the ring. */
export function ringFlux(x: number, radius: number = DESK.coilRadius, length: number = DESK.magnetLength) {
  const a = x + length / 2, b = x - length / 2
  return MAGNET_FLUX / 2 * (a / Math.hypot(a, radius) - b / Math.hypot(b, radius))
}
/** Flux linked by all the turns, spread evenly along the coil. */
export function linkedFlux(height: number) {
  // The integral of x / hypot(x, r) is hypot(x, r), so no sum over turns is needed.
  const { turns, coilLength: l, coilRadius: r, magnetLength: m } = DESK, part = (x: number) => Math.hypot(x + m / 2, r) - Math.hypot(x - m / 2, r)
  return turns * MAGNET_FLUX / 2 / l * (part(height + l / 2) - part(height - l / 2))
}
/** How much the linked flux changes per metre moved. */
export function fluxSlope(height: number) {
  const { turns, coilLength: l } = DESK
  return turns / l * (ringFlux(height + l / 2) - ringFlux(height - l / 2))
}
/** Faraday: the voltage is how fast the linked flux changes. Pushing the magnet in counts as positive. */
export const emf = (height: number, speed: number) => fluxSlope(height) * speed
/** Current through whichever lamp faces the right way, amperes, signed. */
export function lampCurrent(volts: number) {
  const over = Math.abs(volts) - DESK.lampVolts
  return over <= 0 ? 0 : Math.sign(volts) * over / (DESK.ohms + DESK.lampOhms)
}

/** Counts how many times a second somebody goes up and down, from the moments the motion turns round. */
export class Rhythm {
  private turns: number[] = []; private far = 0; private going = 0
  constructor(private readonly least = 0.012) {}
  push(time: number, height: number) {
    if (this.going === 0) { if (Math.abs(height - this.far) > this.least || this.turns.length === 0) { this.going = Math.sign(height - this.far) || 0; if (this.turns.length === 0) this.turns.push(time); this.far = height } return }
    if ((height - this.far) * this.going > 0) this.far = height
    else if (Math.abs(height - this.far) > this.least) { this.going *= -1; this.far = height; this.turns.push(time) }
    while (this.turns.length > 2 && time - this.turns[0] > 2.5) this.turns.shift()
  }
  /** Full up-and-downs a second over the last two and a half seconds. */
  hertz(time: number) {
    const t = this.turns.filter(x => time - x < 2.5)
    return t.length < 3 || time - t[t.length - 1] > 1.2 ? 0 : (t.length - 1) / 2 / (t[t.length - 1] - t[0])
  }
}

// ---------------------------------------------------------------- 2. the machine at the Three Gorges

/** Unit 5 of the left bank. */
export const UNIT = {
  polePairs: 40, rpm: 75, megawatts: 700, kilovolts: 20, amperes: 22453, slots: 540, barsPerSlot: 2, barKg: 90,
  bore: 18.8, coreHeight: 2.954, frameDiameter: 20.9, rotorDiameter: 18.738, rotorHeight: 3.639, rotorTonnes: 1780, runnerDiameter: 9.8,
  head: 80.6,
} as const
/** Back-and-forths a second in the wire: magnet pairs going by. */
export const hertzOf = (rpm: number, pairs: number = UNIT.polePairs) => rpm / 60 * pairs
/** Speed of the rotor's rim, km/h. */
export const rimSpeed = (rpm: number, diameter: number = UNIT.rotorDiameter) => Math.PI * diameter * rpm / 60 * 3.6
/** Water a second through the turbine at full power, cubic metres, for a given efficiency of turbine and generator together. */
export const waterFlow = (megawatts: number, efficiency = 0.94) => megawatts * 1e6 / (1000 * 9.81 * UNIT.head * efficiency)
/** The three windings, a third of a beat apart, -1 to 1. `beat` is the electrical angle. */
export const phases = (beat: number) => [Math.sin(beat), Math.sin(beat - TAU / 3), Math.sin(beat - 2 * TAU / 3)] as const
/** The rotor on its way to the speed the open gates allow. The time it takes is shortened. */
export function spin(rpm: number, gate: number, dt: number) {
  const aim = gate < 0.02 ? 0 : UNIT.rpm * Math.min(1, gate) ** 0.5
  const next = aim + (rpm - aim) * Math.exp(-dt / (aim > rpm ? 1.6 : 2.4))
  return Math.abs(next - aim) < 0.5 ? aim : next
}

// ---------------------------------------------------------------- 3. electrons in a wire

/** Conduction electrons in a cubic metre. */
export const ELECTRONS = { copper: 8.47e28, aluminium: 18.1e28 } as const
export const HOUSE = { volts: 220, wire: 2.5e-6, hair: 70e-6 } as const
/** Average speed of the electrons that carry `amperes` through a wire. */
export const drift = (amperes: number, area: number, density: number = ELECTRONS.copper) => amperes / (density * E * area)
/** Effective current of something that turns `watts` into heat or light. */
export const currentOf = (watts: number) => watts / HOUSE.volts
/** From one end of the shaking to the other, metres, for alternating current. */
export const shake = (amperes: number, area: number = HOUSE.wire, hertz: number = MAINS_HZ) => 2 * Math.SQRT2 * drift(amperes, area) / (TAU * hertz)
/** Power in a 220 V appliance of rated `watts` if the electrons in the house wire really moved at `speed`. */
export const wattsAt = (speed: number, watts: number) => watts * (speed / drift(currentOf(watts), HOUSE.wire)) ** 2

// ---------------------------------------------------------------- 4. the long line

/** The direct-current line from the Three Gorges (Yidu) to Shanghai (Huaxin). */
export const LINE = {
  km: 1048.6, watts: 3e9, amperes: 3000, volts: 1e6,
  /** Four ACSR-720/50 conductors a pole: ohms per km of one at 20 °C, and its aluminium. */
  bundle: 4, ohmsPerKm: 0.03984, aluminium: 725.27e-6,
} as const
/** There and back. */
export const LINE_OHMS = 2 * LINE.km * LINE.ohmsPerKm / LINE.bundle
/** Share of the power sent that the line itself turns into heat. 1 means nothing arrives. */
export const lineLoss = (volts: number, watts: number = LINE.watts, ohms: number = LINE_OHMS) => Math.min(1, watts * ohms / volts ** 2)
/** Below this voltage the line cannot carry the power at all. */
export const leastVolts = (watts: number = LINE.watts, ohms: number = LINE_OHMS) => Math.sqrt(watts * ohms)
/**
 * The slider of the line starts at the lowest voltage that can carry this power and ends at 1.6 million volts, in equal
 * ratios. Below the start nothing arrives whatever one does, so every push of it changes what reaches the town.
 */
export const SLIDER = { low: leastVolts(), high: 1.6e6 } as const
export const voltsAt = (slide: number) => SLIDER.low * (SLIDER.high / SLIDER.low) ** Math.min(1, Math.max(0, slide))
export const sliderAt = (volts: number) => Math.min(1, Math.max(0, Math.log(volts / SLIDER.low) / Math.log(SLIDER.high / SLIDER.low)))
/** Years an electron needs from the dam to Shanghai, always walking forward at full load. */
export function walkYears() {
  const speed = drift(LINE.amperes, LINE.bundle * LINE.aluminium, ELECTRONS.aluminium)
  return LINE.km * 1000 / speed / (365.25 * 86400)
}

// ---------------------------------------------------------------- 5. one beat for the whole grid

/**
 * All machines on one grid as a single turning mass (swing equation, droop, slow correction). A teaching model of a
 * 100 GW grid: the constants are ordinary textbook sizes, not those of a real one.
 */
export const GRID = { base: 100_000, inertia: 5, damping: 1, droop: 0.05, governor: 0.25, turbine: 3, correction: 0.4, correctionFrom: 15 } as const
export type Beat = { t: number; hz: number; /** Extra power from the other machines, MW. */ extra: number; /** Beats lost or gained since the start. */ slip: number }
type Vector = [number, number, number, number, number]

export function loseMachines(megawatts: number, seconds = 90, step = 0.01): Beat[] {
  const g = GRID, loss = megawatts / g.base
  const rate = (t: number, v: Vector): Vector => {
    const [x, valve, power, order] = v
    return [(-loss + power - g.damping * x) / (2 * g.inertia), (-x / g.droop + order - valve) / g.governor, (valve - power) / g.turbine, t >= g.correctionFrom ? -g.correction * x : 0, x * MAINS_HZ]
  }
  const add = (a: Vector, b: Vector, k: number) => a.map((n, i) => n + b[i] * k) as Vector
  let v: Vector = [0, 0, 0, 0, 0]; const out: Beat[] = [], every = Math.round(0.05 / step), at = (t: number): Beat => ({ t, hz: MAINS_HZ * (1 + v[0]), extra: v[2] * g.base, slip: v[4] })
  out.push(at(0))
  for (let i = 1; i <= Math.round(seconds / step); i++) {
    const t = (i - 1) * step, a = rate(t, v), b = rate(t + step / 2, add(v, a, step / 2)), c = rate(t + step / 2, add(v, b, step / 2)), d = rate(t + step, add(v, c, step))
    v = v.map((n, k) => n + step / 6 * (a[k] + 2 * b[k] + 2 * c[k] + d[k])) as Vector
    if (i % every === 0) out.push(at(i * step))
  }
  return out
}
export function beatAt(run: readonly Beat[], t: number): Beat {
  const at = Math.max(0, Math.min(run.length - 1.0001, t / 0.05)), i = Math.floor(at), k = at - i, a = run[i], b = run[i + 1]
  return { t, hz: a.hz + (b.hz - a.hz) * k, extra: a.extra + (b.extra - a.extra) * k, slip: a.slip + (b.slip - a.slip) * k }
}
/** Seconds a clock that counts the mains falls behind. */
export const clockLate = (slip: number) => -slip / MAINS_HZ
