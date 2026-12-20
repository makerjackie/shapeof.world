/**
 * The solar system's own faint light, as one volume around the Sun (heliosphere frame: J2000
 * ecliptic, Sun at the origin, lengths in au), so the decades between the Earth and the stars
 * are never an empty black frame:
 *
 * - the zodiacal cloud: sunlight scattered by interplanetary dust, the smooth cloud of
 *   Kelsall et al. 1998 (COBE/DIRBE), n ∝ R^−1.34 · exp(−β g^γ) with β 4.14, γ 0.942, μ 0.189,
 *   lit ∝ 1/r²; its true surface brightness is far below the Earth's, so it only shows once the
 *   Earth has shrunk to a point and the camera's exposure has risen (示意: brightened);
 * - the Kuiper-belt dust disc, 30–55 au (示意: its brightness);
 * - (the heliosphere is not drawn: its boundary is invisible to the eye, seen only in energetic
 *   neutral atoms by IBEX; a drawn shell read as a disc switching on, C1 review round 2);
 * - the Oort cloud: a flattened inner (Hills) cloud from ~2,000 au and a spherical outer cloud to
 *   ~100,000 au, number density ∝ r^−3.5 (示意: never observed directly).
 *
 * The camera's exposure is a closed-form function of the eye's distance from the Sun (one
 * reference ray of the same model, dustExposure), capped at 30,000 au: past the cap the exposure
 * is fixed, so the Oort cloud keeps its surface brightness and simply shrinks with distance until
 * it merges below 1.5 px. No frame statistic and no s band sets any brightness (a median of rays
 * switched in single frames, C1 review round 2).
 */
import { BufferAttribute, BufferGeometry, CustomBlending, Matrix3, Mesh, OneFactor, Vector2, Vector3, type ShaderMaterial } from 'three'
import { FRAG_END, FRAG_HEAD, worldMaterial } from '../shaders'
import { smoothstep } from '../weights'

const MODEL_GLSL = /* glsl */ `
float zodiacal(vec3 p, float r) {
  float zeta = abs(p.z) / max(r, 1e-6);
  float g = zeta < 0.189 ? zeta * zeta / 0.378 : zeta - 0.0945;
  float n = pow(r, -1.34) * exp(-4.14 * pow(g, 0.942));
  return n * smoothstep(0.03, 0.12, r) / (r * r);
}
float kuiper(vec3 p, float r) {
  float R = length(p.xy);
  float h = p.z / (0.14 * max(R, 1.0));
  float x = (R - 42.0) / 9.0;
  return exp(-x * x - h * h) / (r * r);
}
float sheath(float r) {
  return 1.0 - smoothstep(95.0, 125.0, r);
}
float oort(vec3 p, float r) {
  float flat_ = exp(-pow(p.z / (0.35 * r), 2.0));
  // Schematic extent: a flattened inner cloud from ~2,000 au and a round outer cloud to ~100,000
  // au, drawn with a shallow r^-1.5 fall-off so the extent reads (the comets' own r^-3.5 would
  // be a glow around the Sun, a halo).
  float inner = smoothstep(1500.0, 4000.0, r) * mix(0.25, 1.0, flat_);
  float outer = 1.0 - smoothstep(60000.0, 140000.0, r);
  return pow(r / 2000.0, -1.5) * inner * outer;
}
uniform vec4 uMix; // zodiacal, kuiper, sheath, oort
float emissivity(vec3 p) {
  float r = max(length(p), 1e-4);
  return uMix.x * zodiacal(p, r) + uMix.y * kuiper(p, r) + uMix.z * sheath(r) + uMix.w * oort(p, r);
}
`

/** Relative strengths (art: one light, every part readable at its own scale). */
export const DUST_MIX: [number, number, number, number] = [1, 0.035, 0, 6e-10]

function zodiacal(x: number, y: number, z: number, r: number) {
  const zeta = Math.abs(z) / Math.max(r, 1e-6)
  const g = zeta < 0.189 ? (zeta * zeta) / 0.378 : zeta - 0.0945
  const n = r ** -1.34 * Math.exp(-4.14 * g ** 0.942)
  return (n * smoothstep(0.03, 0.12, r)) / (r * r)
}
function kuiper(x: number, y: number, z: number, r: number) {
  const R = Math.hypot(x, y)
  const h = z / (0.14 * Math.max(R, 1))
  const q = (R - 42) / 9
  return Math.exp(-q * q - h * h) / (r * r)
}
function sheath(r: number) {
  return 1 - smoothstep(95, 125, r)
}
function oort(x: number, y: number, z: number, r: number) {
  const flat = Math.exp(-((z / (0.35 * r)) ** 2))
  const inner = smoothstep(1500, 4000, r) * (0.25 + 0.75 * flat)
  const outer = 1 - smoothstep(60000, 140000, r)
  return (r / 2000) ** -1.5 * inner * outer
}
export function dustEmissivity(x: number, y: number, z: number, mix = DUST_MIX): number {
  const r = Math.max(Math.hypot(x, y, z), 1e-4)
  return mix[0] * zodiacal(x, y, z, r) + mix[1] * kuiper(x, y, z, r) + mix[2] * sheath(r) + mix[3] * oort(x, y, z, r)
}

/** Outer edge of the volume (au). */
export const DUST_EDGE_AU = 140000

/**
 * Brightness along a ray from `eye` (au) in unit direction `d`: ∫ j ds, sampled uniformly in
 * asinh of the distance from the ray's closest approach to the Sun, so every scale from 0.1 au to
 * 10⁵ au gets the same number of samples.
 */
export function dustColumn(eye: readonly number[], d: readonly number[], n = 64, mix = DUST_MIX): number {
  const tc = -(eye[0] * d[0] + eye[1] * d[1] + eye[2] * d[2])
  const cx = eye[0] + d[0] * tc
  const cy = eye[1] + d[1] * tc
  const cz = eye[2] + d[2] * tc
  const b = Math.hypot(cx, cy, cz)
  const e2 = eye[0] ** 2 + eye[1] ** 2 + eye[2] ** 2
  const h = tc * tc - (e2 - DUST_EDGE_AU ** 2)
  if (h <= 0) return 0
  const tExit = tc + Math.sqrt(h)
  const t0 = Math.max(0, tc - Math.sqrt(h))
  if (tExit <= t0) return 0
  const sc = Math.max(b, 0.02)
  const x0 = Math.asinh((t0 - tc) / sc)
  const x1 = Math.asinh((tExit - tc) / sc)
  let sum = 0
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.5) / n) * (x1 - x0)
    const t = tc + sc * Math.sinh(x)
    sum += dustEmissivity(eye[0] + d[0] * t, eye[1] + d[1] * t, eye[2] + d[2] * t, mix) * sc * Math.cosh(x)
  }
  return (sum * (x1 - x0)) / n
}

const EXPO_DIR = (() => {
  const v = [0.3, 0.2, 0.93]
  const n = Math.hypot(v[0], v[1], v[2])
  return [v[0] / n, v[1] / n, v[2] / n]
})()
/** Distance (au) past which the exposure no longer changes. */
export const DUST_EXPOSURE_CAP_AU = 3e4

/**
 * Exposure for an eye `dAu` from the Sun: 1 / the column along one reference ray, from a fixed
 * representative direction (ecliptic latitude ~68°) toward a point 0.25·d off the Sun. A smooth
 * function of d alone (the same at every frame rate, on the way out and back).
 */
export function dustExposure(dAu: number): number {
  const D = Math.min(Math.max(dAu, 0.3), DUST_EXPOSURE_CAP_AU)
  const eye = [EXPO_DIR[0] * D, EXPO_DIR[1] * D, EXPO_DIR[2] * D]
  // A perpendicular offset of 0.25·D in the ecliptic plane's x direction.
  const tx = 0.25 * D - eye[0]
  const ty = -eye[1]
  const tz = -eye[2]
  const l = Math.hypot(tx, ty, tz)
  const c = dustColumn(eye, [tx / l, ty / l, tz / l], 128)
  // Near the Earth's orbit the frame looks away from the Sun through the cloud: lifted there so
  // the zodiacal light reads (a closed form of d: x5 within ~1.5 au, x1 beyond ~15 au; 示意).
  const near = 1 - smoothstep(Math.log10(1.5), Math.log10(15), Math.log10(D))
  return c > 0 ? (1 + 4 * near) / c : 0
}

const VERT = /* glsl */ `
varying vec2 vNdc;
void main() {
  vNdc = position.xy;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`
const FRAG = /* glsl */ `
${FRAG_HEAD}
${MODEL_GLSL}
uniform mat3 uViewToNode;
uniform vec3 uEye;       // au
uniform vec2 uTanHalf;
uniform float uExposure;
uniform float uGain;
varying vec2 vNdc;
const vec3 DUST = vec3(1.0, 0.86, 0.70);
const float DUST_LIN = 0.009; // linear brightness per doubling of 1 + 3x around the frame mean x = 1
void main() {
  vec3 dv = normalize(vec3(vNdc.x * uTanHalf.x, vNdc.y * uTanHalf.y, -1.0));
  vec3 d = normalize(uViewToNode * dv);
  float tc = -dot(uEye, d);
  vec3 c = uEye + d * tc;
  float b = length(c);
  float h = tc * tc - (dot(uEye, uEye) - ${DUST_EDGE_AU.toFixed(1)} * ${DUST_EDGE_AU.toFixed(1)});
  if (h <= 0.0) discard;
  float tExit = tc + sqrt(h);
  float t0 = max(0.0, tc - sqrt(h));
  if (tExit <= t0) discard;
  float sc = max(b, 0.02);
  float x0 = asinh((t0 - tc) / sc);
  float x1 = asinh((tExit - tc) / sc);
  // Per-pixel jitter of the sample positions (no banding from the fixed steps).
  float j = hash12(gl_FragCoord.xy);
  float sum = 0.0;
  const int N = 40;
  for (int i = 0; i < N; i++) {
    float x = x0 + (float(i) + j) / float(N) * (x1 - x0);
    float t = tc + sc * sinh(x);
    sum += emissivity(uEye + d * t) * sc * cosh(x);
  }
  sum *= (x1 - x0) / float(N);
  // Logarithmic response around the frame's mean (x = 1): the cloud's steep fall-off from the
  // Sun reads as a broad disc with a soft edge, never as a burnt-out glow around the Sun.
  float x = uExposure * sum;
  float v = DUST_LIN * log2(1.0 + 3.0 * x);
  v = v / (1.0 + v);
  gl_FragColor = vec4(DUST * v * uGain, 1.0);
  ${FRAG_END}
  // Dither the 8-bit output (after encoding), only where there is light to dither.
  gl_FragColor.rgb = max(gl_FragColor.rgb + (hash12(gl_FragCoord.yx + 17.0) - 0.5) / 255.0 * step(0.002, v * uGain), 0.0);
}
`


export interface DustPass {
  mesh: Mesh
  /** eye in au (node axes), the view→node rotation (column-major 3×3), tan of the half fov, and the gate (0 while the Earth is a disc). */
  update(eyeAu: readonly number[], viewToNode: readonly number[], tanX: number, tanY: number, gate: number): void
  dispose(): void
}

export function dustPass(): DustPass {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  const u = {
    uViewToNode: { value: new Matrix3() },
    uEye: { value: new Vector3() },
    uTanHalf: { value: new Vector2(1, 1) },
    uExposure: { value: 0 },
    uGain: { value: 0 },
    uMix: { value: DUST_MIX },
  }
  const mat: ShaderMaterial = worldMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthWrite: false, depthTest: false })
  mat.blending = CustomBlending
  mat.blendSrc = OneFactor
  mat.blendDst = OneFactor
  const mesh = new Mesh(g, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = -5
  return {
    mesh,
    update(eye, R, tanX, tanY, gate) {
      ;(u.uEye.value as Vector3).set(eye[0], eye[1], eye[2])
      ;(u.uViewToNode.value as Matrix3).set(R[0], R[1], R[2], R[3], R[4], R[5], R[6], R[7], R[8])
      ;(u.uTanHalf.value as Vector2).set(tanX, tanY)
      u.uExposure.value = dustExposure(Math.hypot(eye[0], eye[1], eye[2]))
      u.uGain.value = gate
      mesh.visible = gate > 0.002
    },
    dispose() {
      g.dispose()
      mat.dispose()
    },
  }
}
