import { readBoolean, readNumber, readOption, type ShareState } from '~/lib/share-state'
import { tearRadius } from './orbit'

/**
 * An independent, parabolic flyby. This is not the nearly circular orbit
 * used for dragging the star around Sgr A*. Units: R☉, M☉, G = 1.
 */
export const PASS_SUNS = 1e6, LIMIT = tearRadius(PASS_SUNS)
export const FIRST_PASS = 160, CLOSE_PASS = 80
export const RANGE = { min: 60, max: 180 }
export const SIDES = ['near', 'far'] as const
export type Side = typeof SIDES[number]
export type Pass = { radius: number; side?: Side; compared: boolean }

export function readPass(input: Record<string, string>): Pass {
  const radius = Math.round(readNumber(input, 'rp', FIRST_PASS, RANGE))
  const compared = radius !== FIRST_PASS || readBoolean(input, 'tried', false)
  const side = compared || SIDES.some(s => s === input.side) ? readOption(input, 'side', SIDES, 'near') : undefined
  return { radius, side, compared }
}

export function sharePass(pass: Pass): ShareState {
  const state: ShareState = { step: 'pass', rp: pass.radius }
  if (pass.side) state.side = pass.side
  // A user who deliberately restored the original distance has already
  // tried the experiment. Do not force the example on them after reload.
  if (pass.compared && pass.radius === FIRST_PASS) state.tried = true
  return state
}

export function compare(pass: Pass, radius: number): Pass {
  const r = Math.round(Math.max(RANGE.min, Math.min(radius, RANGE.max)))
  return { radius: r, side: pass.side ?? 'near', compared: pass.compared || r !== FIRST_PASS }
}

/**
 * At the tidal radius each parcel keeps the velocity of the centre of mass.
 * Its specific energy is GM(1/r_t − 1/(r_t + x)). The energy sign is enough
 * to distinguish bound / unbound; we never use the peak tide to predict time
 * of return or mass loss. The cut at r_t is a teaching rule, not hydrodynamics.
 */
export function outcome(radius: number, side: Side) {
  const ratio = (FIRST_PASS / radius) ** 3
  if (radius >= LIMIT) return { ratio, fate: 'together' as const }
  const energy = PASS_SUNS * (1 / LIMIT - 1 / (LIMIT + (side === 'near' ? -1 : 1)))
  return { ratio, fate: energy < 0 ? 'bound' as const : 'free' as const }
}

/**
 * Orbit in the plane of the encounter. The Sun's centre is on
 * r = 2 rp / (1 + cos θ). At r_t the radial offset x multiplies angular
 * momentum by k = 1 + x/r_t, so the latus rectum scales as k² and
 * the eccentricity vector becomes k([1,0] + r̂) − r̂.
 * We draw the paths, not equal-time positions along those paths.
 */
export function orbitOf(radius: number) {
  const release = -Math.acos(Math.min(1, 2 * radius / LIMIT - 1))
  const cx = Math.cos(release), cy = Math.sin(release)
  function distance(theta: number, offset = 0) {
    const c = Math.cos(theta)
    const k = 1 + offset / LIMIT
    return 2 * radius * k * k / (1 + (k + (k - 1) * cx) * c + (k - 1) * cy * Math.sin(theta))
  }
  return { release, distance }
}
