/** Apollo 11, flight time relative to range zero. See SP-4029, Timeline and Ascent Phase. */
import { clamp, ease, glide, mix } from './math'

export const ignition = -6.4
export const release = 0.3
export const centreStop = 135.2
export const outerStop = 161.63
export const firstSplit = 162.3
export const secondBurn = 164
export const ringDrop = 192.3
export const towerDrop = 197.9
export const secondCentreStop = 460.62
export const secondStop = 548.22
export const secondSplit = 549
export const thirdBurn = 552.2
export const ullageDrop = 561
export const thirdStop = 699.33
export const insertion = 709.33

/** One centre engine and two opposed pairs. The last two offsets illustrate the stagger. */
export const engineStarts = [ignition, ignition + 0.3, ignition + 0.6] as const
export function thrustAt(t: number, group: 0 | 1 | 2) {
  const since = t - engineStarts[group]
  const stop = group === 0 ? centreStop : outerStop
  return (0.23 * ease(0, 0.42, since) + 0.77 * ease(0.35, 4.2, since)) * ease(stop + 0.35, stop, t)
}

/** Nozzle plane above the launcher. Shared by the camera, frost and instruments. */
export const padHeight = (t: number) => Math.max(0, t - release) ** 2
export const padDrift = (t: number) => -Math.min(1.6, Math.max(0, t - 1.7) * 0.2)
export const padSpeed = (t: number) => 2 * Math.max(0, t - release)

/**
 * Seconds, altitude (km), Earth-fixed speed (km/s), geographic position, nose elevation and
 * azimuth (deg). Locations and attitude between events are illustrative. The attitude is
 * relative to the surface, not the inertial flight path angle tabulated by NASA.
 */
const fixes = [
  [0, 0, 0, 28.61, -80.6041, 90, 75],
  [15, padHeight(15) / 1000, padSpeed(15) / 1000, 28.61, -80.604, 89, 75],
  [30, 1.1, 0.093, 28.611, -80.603, 83, 75],
  [66.3, 7.845, 0.3213, 28.615, -80.5853, 65, 75],
  [83, 13.568, 0.504, 28.625, -80.55, 53, 75],
  [centreStop, 44.005, 1.622, 28.736, -80.15, 29, 75.4],
  [outerStop, 66.118, 2.393, 28.863, -79.6908, 22.5, 75.4],
  [firstSplit, 66.726, 2.403, 28.867, -79.6764, 22.4, 75.4],
  [192.3, 92, 2.5, 29.03, -78.93, 17.4, 76.1],
  [320, 151, 3.64, 29.93, -75.1, 7.5, 77.2],
  [secondCentreStop, 180.16, 5.305, 31.12, -69.43, 1, 79.65],
  [secondStop, 187.32, 6.513, 31.88, -64.1983, 0.7, 82.4],
  [secondSplit, 187.38, 6.516, 31.89, -64.1467, 0.66, 82.42],
  [thirdStop, 191.13, 7.388, 32.66, -53.459, 0, 88.41],
] as const

export function ascentAt(t: number) {
  const pad = t <= 15
  return {
    height: pad ? padHeight(t) / 1000 : glide(fixes, t),
    speed: pad ? padSpeed(t) / 1000 : glide(fixes, t, 2),
    lat: glide(fixes, t, 3), lon: glide(fixes, t, 4),
    pitch: pad ? mix(90, 89, ease(13.2, 15, t)) : glide(fixes, t, 5),
    heading: glide(fixes, t, 6),
  }
}

/** Distance opened by the retros, followed by acceleration of the upper stage.
 * The fresh stage initially coasts. Do not send an empty stage through the nozzle above it. */
export function gapAt(t: number, split: number, restart: number, kick: number, acceleration: number) {
  const dt = Math.max(0, t - split)
  const thrust = Math.max(0, t - restart)
  return kick * (dt - 0.24 * (1 - Math.exp(-dt / 0.24))) + acceleration * thrust * thrust / 2
}

export function deploymentAt(t: number) {
  const elapsed = Math.max(0, t - firstSplit)
  const ring = Math.max(0, t - ringDrop)
  const tower = Math.max(0, t - towerDrop)
  const next = Math.max(0, t - secondSplit)
  return {
    first: gapAt(t, firstSplit, secondBurn, 5.1, 6.7),
    tumble: clamp((elapsed - 0.8) / 6) ** 2,
    ring: ring * (1.9 + 4.1 * ring),
    tower: tower * (2 + 42 * tower),
    second: gapAt(t, secondSplit, thirdBurn, 4.4, 5.2),
    tilt: clamp((next - 0.8) / 6) ** 2,
  }
}
