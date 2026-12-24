import { smooth } from './model'

/** The cloud field is shown in accelerated time, distinct from the
 * near-surface anemometer. Angles are radians in the east/south plane. */
export const coreRate = 0.136
export const outerRate = 0.011
export const innerRadius = 18
export const outerRadius = 252
const falloff = 340
const turn = Math.PI * 2
// Keep fine inner cells from stretching into lines across the eye.
// The slower distant field has much less shear and can live a full turn.
export const renewalAngle = 2.55

/** A material point's angular speed decreases smoothly outside the core. */
export function shearAt(radius: number) {
  const weight = 1 - smooth(0, Math.log(outerRadius / innerRadius), Math.log(Math.max(innerRadius, radius) / innerRadius))
  return weight * Math.sqrt(weight)
}

/** At the edge of the atlas, carry the distant weather past fixed
 * coastlines. Zero slope at outerRadius keeps both velocity fields tangent. */
export function driftAt(radius: number) {
  const d = Math.max(0, radius - outerRadius) / falloff
  return 1 / (1 + d * d)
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
float driftAt(float r) {
  float d = max(0.,r-OUTER)/${falloff.toFixed(1)};
  return 1./(1.+d*d);
}
float shearAt(float r) {
  float weight = 1.-smoothstep(0.,${Math.log(outerRadius / innerRadius).toFixed(8)},log(max(r/${innerRadius.toFixed(1)},1.)));
  return weight*sqrt(weight);
}
float rotationAt(float r) {
  if (r>OUTER) return ${outerRate.toFixed(6)}*driftAt(r);
  return mix(${outerRate.toFixed(6)},${coreRate.toFixed(6)},shearAt(r));
}`
