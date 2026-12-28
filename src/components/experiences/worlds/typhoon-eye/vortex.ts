import { smooth } from './model'

/** Accelerated visual motion, separate from the near-surface wind probe.
 * Coordinates are east/south in kilometres. Positive backtraces imply
 * counterclockwise motion on a north-up map, in radians per display second. */
export const coreRate = 0.136
export const outerRate = 0.011
export const innerRadius = 18
export const outerRadius = 252
const falloff = 340
const turn = Math.PI * 2
// A teaching profile, not a measured vertical sounding of Megi. The satellite
// outline anchors both layers at the outer join. Inside the join, slow the
// differential part only, so the same two bounded ages carry every height.
const maxShear = 0.38, upper = 16.5, transition = 280
const layerLoss = (height: number) => maxShear * smooth(0.5, upper, height)
// Keep fine inner cells from stretching into lines across the eye.
// The slower distant field has much less shear and can live a full turn.
export const renewalAngle = 2.55

/** A material point's angular speed decreases smoothly outside the core. */
export function shearAt(radius: number, height = 0) {
  const weight = 1 - smooth(0, Math.log(outerRadius / innerRadius), Math.log(Math.max(innerRadius, radius) / innerRadius))
  return weight * Math.sqrt(weight) * (1 - layerLoss(height))
}

/** Match the inner field in both value and slope at the atlas boundary.
 * Above the outer bands shear builds up again, then the whole field falls
 * off over the distant ocean. Coastlines stay fixed. */
export function driftAt(radius: number, height = 0) {
  const d = Math.max(0, radius - outerRadius) / falloff
  const outer = smooth(outerRadius, outerRadius + transition, radius)
  return (1 - layerLoss(height) * outer) / (1 + d * d)
}

/** Unbounded differential rotation stretches a cloud to a thread. Renew
 * the field before it visibly streaks, blending two ages of the SAME flow.
 * At the boundary the outgoing field has precisely the incoming angle.
 * Neither age ever stops or runs backwards. */
export function vortexPhase(seconds: number) {
  const shear = (seconds * (coreRate - outerRate)) % renewalAngle
  const drift = (seconds * outerRate) % turn
  return {
    drift, shear, blend: smooth(0.12, 0.88, shear / renewalAngle),
    wall: (seconds * coreRate) % turn,
    outerBlend: smooth(0.92, turn - 0.92, drift),
    lift: (seconds * 0.0032) % 1,
  }
}

/** Both the current volume and the reprojection of the previous frame
 * must use this same velocity profile. */
export const vortexGLSL = /* glsl */ `
const float OUTER = ${outerRadius.toFixed(1)}, RENEW = ${renewalAngle.toFixed(6)};
float layerLoss(float h) {
  return ${maxShear.toFixed(3)}*smoothstep(.5,${upper.toFixed(1)},h);
}
float driftAt(float r, float h) {
  float d = max(0.,r-OUTER)/${falloff.toFixed(1)};
  float outer = smoothstep(OUTER,OUTER+${transition.toFixed(1)},r);
  return (1.-layerLoss(h)*outer)/(1.+d*d);
}
float shearAt(float r, float h) {
  float weight = 1.-smoothstep(0.,${Math.log(outerRadius / innerRadius).toFixed(8)},log(max(r/${innerRadius.toFixed(1)},1.)));
  return weight*sqrt(weight)*(1.-layerLoss(h));
}
float rotationAt(float r, float h) {
  if (r>OUTER) return ${outerRate.toFixed(6)}*driftAt(r,h);
  return mix(${outerRate.toFixed(6)},${coreRate.toFixed(6)},shearAt(r,h));
}`
