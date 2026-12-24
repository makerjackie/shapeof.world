/** The numbers behind the pictures. Sources and assumptions are in SOURCE.md. */
export const G = 9.81
/** Our airliner on an ordinary day: tonnes, metres, square metres. */
export const PLANE = { tonnes: 280, span: 64, wing: 440 } as const
/** Cruising 11 km up: metres per second, kilograms per cubic metre. */
export const CRUISE = { speed: 250, air: 0.38 } as const
export const SEA_AIR = 1.225

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
function read(table: readonly (readonly [number, number])[], x: number) {
  if (x <= table[0][0]) return table[0][1]
  for (let k = 1; k < table.length; k++) if (x <= table[k][0]) { const [a, p] = table[k - 1], [b, q] = table[k]; return p + ((q - p) * (x - a)) / (b - a) }
  return table[table.length - 1][1]
}

/**
 * Tonnes of air a wing takes hold of each second. A wing with an even downwash acts on as much air as flows through a circle as wide
 * as its span (Prandtl); that circle is a way of counting, not a real pipe of air.
 */
export const airPerSecond = (speed = CRUISE.speed, air: number = CRUISE.air, span = PLANE.span) => (air * speed * Math.PI * span * span) / 4 / 1000
/** How fast that air is sent down, in metres per second, when it carries the whole weight. */
export const downwash = (speed = CRUISE.speed, air: number = CRUISE.air) => (PLANE.tonnes * G) / airPerSecond(speed, air)

/** Lift of the NACA 4412 section, measured in a wind tunnel at Reynolds number 3 million (below zero: 6 million): NACA Report 824, page 141. */
const NACA_4412 = [[-16, -0.63], [-14, -0.73], [-12, -0.79], [-10, -0.68], [-8, -0.46], [-6, -0.26], [-4, -0.03], [-2, 0.17], [0, 0.4], [2, 0.61], [4, 0.82], [6, 1.02], [8, 1.18], [10, 1.33], [12, 1.44], [13.5, 1.52], [14, 1.51], [15, 1.45], [16, 1.4], [18, 1.33], [20, 1.27]] as const
export const wingLift = (degrees: number) => read(NACA_4412, degrees)
export const upsideLift = (degrees: number) => -wingLift(-degrees)
/** Speed of the wind in the tunnel's readings: 250 km/h, about as fast as an airliner lands. */
export const TUNNEL_WIND = 250 / 3.6
/** Kilograms that one square metre of wing holds up in that wind. */
export const kilosPerMetre = (lift: number) => (0.5 * SEA_AIR * TUNNEL_WIND ** 2 * lift) / G
/** Beyond this angle the air no longer follows the wing. */
export const STALL = 15

/**
 * Lift of the other shapes as a share of the wing's, both from our own simulation with the same air and the same angle.
 * Kept as numbers because a live reading shakes. Made by tools; see SOURCE.md.
 */
export const SIM = { angles: [-8, -4, 0, 4, 8, 12, 16, 20], wing: [-0.41, -0.04, 0.45, 1.01, 1.42, 1.5, 1.56, 1.89], plate: [-0.92, -0.51, 0, 0.49, 0.9, 1.38, 1.62, 1.9], bird: [-0.01, 0.52, 1.21, 1.69, 1.87, 1.96, 2.22, 2.19] }
export const simLift = (shape: 'wing' | 'plate' | 'bird', degrees: number) => read(SIM.angles.map((a, k) => [a, SIM[shape][k]] as const), degrees)

/** A flat hand in the wind of a car. Low, broad plates: Torres & Mueller's formula up to where the air lets go, then the push of the wind square on a plate. */
const HAND = { area: 0.0155, along: 2.59 } as const
export const CAR = 100 / 3.6
export function handPush(degrees: number) {
  const a = (Math.abs(degrees) * Math.PI) / 180, s = Math.sin(a), c = Math.cos(a), smooth = (HAND.along * c + Math.PI * s) * s * c, full = 1.12 * c * Math.min(1, a / 0.2)
  // Whichever is smaller, with a soft corner.
  const lift = smooth + full < 1e-6 ? 0 : (smooth * full) / (smooth ** 6 + full ** 6) ** (1 / 6), q = 0.5 * SEA_AIR * CAR ** 2 * HAND.area
  return { /** Grams that the wind would hold up; below zero it presses down. */ up: ((Math.sign(degrees) * q * lift) / G) * 1000, back: ((q * (lift * Math.tan(Math.min(a, 1.5)) + 0.12 + 0.05 * s)) / G) * 1000 }
}

/** Lift coefficient with flaps out: wheels flat on the runway, and nose up. */
const ROLL = 0.7, RAISED = 1.62
/** Tonnes held up by the wings. `nose` runs from 0, flat, to 1, up. */
export const liftTonnes = (kmh: number, nose: number) => (0.5 * SEA_AIR * (kmh / 3.6) ** 2 * PLANE.wing * (ROLL + (RAISED - ROLL) * clamp(nose))) / G / 1000
/** Speed at which the plane leaves the ground with its nose up, km/h. */
export const LIFTOFF = 3.6 * Math.sqrt((2 * PLANE.tonnes * 1000 * G) / (SEA_AIR * PLANE.wing * RAISED))
export const TOP_SPEED = 320

export type Roll = { /** km/h */ speed: number; nose: number; /** Metres above the runway, and metres per second. */ height: number; climb: number; gone: number }
export const parked = (): Roll => ({ speed: 0, nose: 0, height: 0, climb: 0, gone: 0 })
/** One small step of the take-off run. Speeding up is hurried: a real one takes about 40 seconds. */
export function roll(r: Roll, want: { speed: number; nose: boolean }, delta: number): Roll {
  const up = r.height > 0.02, goal = up ? Math.max(want.speed, TOP_SPEED) : want.speed, by = Math.max(-90 * delta, Math.min(75 * delta, goal - r.speed)), speed = Math.max(0, r.speed + by)
  // Below about 130 km/h the tail has too little wind to lift the nose.
  const nose = clamp(r.nose + (want.nose && speed > 130 ? 0.55 : -0.7) * delta), pull = (liftTonnes(speed, nose) / PLANE.tonnes - 1) * G
  let climb = r.climb + (pull - r.climb * 0.42) * delta, height = r.height + climb * delta
  if (height <= 0) { height = 0; climb = 0 }
  return { speed, nose, height, climb, gone: r.gone + (speed / 3.6) * delta }
}
