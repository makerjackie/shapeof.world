/**
 * The Local Group's smaller galaxies at their true places, for the Milky Way pass: the Large and
 * Small Magellanic Clouds and the Triangulum Galaxy (M33). Each is a few anisotropic Gaussian
 * components (disc, bar, star-forming region) whose line integral along a pixel's ray is exact
 * and cheap; they are far below the detail of the Milky Way model, as they are in the sky.
 *
 * Places (RA, Dec, distance) and discs (position angle of the line of nodes, inclination):
 *   LMC  80.894°, −69.756°, 49.6 kpc (Pietrzyński 2019); PA 150°, i 35° (van der Marel 2001)
 *   SMC  13.187°, −72.829°, 62.4 kpc (Graczyk 2020); deep along the line of sight
 *   M33  23.462°, +30.660°, 840 kpc (Freedman 2001); PA 23°, i 55° (Corbelli & Salucci 2000)
 * Shapes and brightness are schematic (示意).
 */
import type { Vec3 } from '../../engine/math'
import { galacticFromEquatorial, KPC_M, SUN_ABOVE_PLANE_M, SUN_TO_GC_M } from '../../engine/spike-graph'

const DEG = Math.PI / 180

/** Disc axes in galactic coordinates for a disc at (RA, Dec) with position angle and inclination. */
export function diskAxes(raDeg: number, decDeg: number, paDeg: number, incDeg: number): { x: Vec3; y: Vec3; z: Vec3; los: Vec3 } {
  const ra = raDeg * DEG
  const dec = decDeg * DEG
  const pa = paDeg * DEG
  const inc = incDeg * DEG
  const los: Vec3 = [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]
  const east: Vec3 = [-Math.sin(ra), Math.cos(ra), 0]
  const north: Vec3 = [-Math.sin(dec) * Math.cos(ra), -Math.sin(dec) * Math.sin(ra), Math.cos(dec)]
  const major = north.map((n, i) => Math.cos(pa) * n + Math.sin(pa) * east[i]) as Vec3
  const minor = north.map((n, i) => -Math.sin(pa) * n + Math.cos(pa) * east[i]) as Vec3
  // The normal is tilted from the line of sight by the inclination, toward the minor axis.
  const normal = los.map((l, i) => -Math.cos(inc) * l + Math.sin(inc) * minor[i]) as Vec3
  const x = galacticFromEquatorial(major)
  const z = galacticFromEquatorial(normal)
  const y: Vec3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]]
  return { x, y, z, los: galacticFromEquatorial(los) }
}

/** Galactocentric position (kpc, Milky Way frame: Sun at −8.18 kpc on x) of (RA, Dec, d kpc). */
export function galactocentricKpc(raDeg: number, decDeg: number, dKpc: number): Vec3 {
  const ra = raDeg * DEG
  const dec = decDeg * DEG
  const g = galacticFromEquatorial([Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)])
  return [-SUN_TO_GC_M / KPC_M + g[0] * dKpc, g[1] * dKpc, SUN_ABOVE_PLANE_M / KPC_M + g[2] * dKpc]
}

interface Blob {
  c: Vec3
  ax: { x: Vec3; y: Vec3; z: Vec3 }
  sig: Vec3
  amp: number
  rgb: Vec3
}

function blobs(): Blob[] {
  const lmcC = galactocentricKpc(80.894, -69.756, 49.6)
  const lmc = diskAxes(80.894, -69.756, 150, 35)
  const smcC = galactocentricKpc(13.187, -72.829, 62.4)
  const smc = diskAxes(13.187, -72.829, 45, 70)
  const m33C = galactocentricKpc(23.462, 30.66, 840)
  const m33 = diskAxes(23.462, 30.66, 23, 55)
  const offset = (c: Vec3, a: { x: Vec3; y: Vec3 }, u: number, v: number): Vec3 => [c[0] + a.x[0] * u + a.y[0] * v, c[1] + a.x[1] * u + a.y[1] * v, c[2] + a.x[2] * u + a.y[2] * v]
  const young: Vec3 = [0.75, 0.85, 1.0]
  const old: Vec3 = [1.0, 0.85, 0.68]
  return [
    // LMC: disc, off-centre bar, 30 Doradus.
    { c: lmcC, ax: lmc, sig: [2.2, 1.8, 0.35], amp: 0.06, rgb: young },
    { c: offset(lmcC, lmc, 0.5, -0.3), ax: lmc, sig: [1.6, 0.45, 0.3], amp: 0.3, rgb: old },
    { c: offset(lmcC, lmc, 1.4, 1.1), ax: lmc, sig: [0.25, 0.25, 0.2], amp: 0.5, rgb: [1.0, 0.45, 0.55] },
    // SMC: an elongated cloud, deep along the line of sight (the disc axes' z is that depth).
    { c: smcC, ax: smc, sig: [1.3, 0.7, 2.5], amp: 0.06, rgb: young },
    // M33: disc and a small nucleus.
    { c: m33C, ax: m33, sig: [3.0, 3.0, 0.3], amp: 0.08, rgb: young },
    { c: m33C, ax: m33, sig: [0.6, 0.6, 0.4], amp: 0.25, rgb: old },
  ]
}

const v3 = (v: readonly number[]) => `vec3(${v.map((x) => x.toFixed(6)).join(', ')})`

/** GLSL: satelliteLight(e, d): linear radiance of the satellites along the ray (kpc, MW frame). */
export const SATELLITES_GLSL = (() => {
  const terms = blobs()
    .map((b) => `  L += gaussRay(e, d, ${v3(b.c)}, ${v3(b.ax.x)}, ${v3(b.ax.y)}, ${v3(b.ax.z)}, ${v3(b.sig)}) * ${b.amp.toFixed(4)} * ${v3(b.rgb)};`)
    .join('\n')
  return /* glsl */ `
// ∫ exp(−|Σ^(−1/2)(p − c)|²) dt along p = e + t·d (all t): √π/|d'| · exp(−(|q|² − (q·d')²/|d'|²)).
float gaussRay(vec3 e, vec3 d, vec3 c, vec3 ax, vec3 ay, vec3 az, vec3 sig) {
  vec3 q = vec3(dot(e - c, ax), dot(e - c, ay), dot(e - c, az)) / sig;
  vec3 dd = vec3(dot(d, ax), dot(d, ay), dot(d, az)) / sig;
  float dd2 = dot(dd, dd);
  float tq = -dot(q, dd) / dd2; // the ray parameter of closest approach
  // Only what lies ahead of the eye.
  if (tq < 0.0 && dot(q, q) > 9.0) return 0.0;
  float b2 = dot(q, q) - dot(q, dd) * dot(q, dd) / dd2;
  return 1.7724539 / sqrt(dd2) * exp(-b2);
}
vec3 satelliteLight(vec3 e, vec3 d) {
  vec3 L = vec3(0.0);
${terms}
  return L;
}
`
})()
