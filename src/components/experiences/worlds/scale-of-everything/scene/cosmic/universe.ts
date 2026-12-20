/**
 * The universe beyond the Local Group: the cosmic web as galaxies, and the edge of the
 * observable universe (the cosmic microwave background) once the eye is out near it.
 *
 * - Web: 80,000 galaxies in a periodic 256 Mpc box from a Zel'dovich-approximation density
 *   field (tools/cosmic/make_web.py; biased tracers, Schechter luminosities; 示意: realistic
 *   statistics, not the real sky's structures), the box repeated 3 × 3 × 3 around us. Each
 *   galaxy is drawn at its apparent brightness from the eye (flux ∝ L / d²) under one camera
 *   exposure that follows the eye's distance from us, like a flux-limited survey: as the eye
 *   leaves, the galaxies merge below a pixel into the filaments' glow (no texture, no fog).
 *   Their light falls off beyond ~300 Mpc from us (the survey's depth), and the Local Group's
 *   own 1.5 Mpc is left to its nodes.
 * - Edge: the WMAP 9-year ILC map (NASA, public domain) on the sphere of the observable universe
 *   (radius 14.3 Gpc comoving), in galactic axes, seen as the far wall: faint from inside once the
 *   survey has shrunk (1.5 → 8 Gpc), full as the eye leaves the sphere (0.8 → 1.6 R).
 *
 * One sky pass from the eye's true place in this frame (doubles → Mpc floats): no swap.
 */
import { AdditiveBlending, BufferAttribute, BufferGeometry, Data3DTexture, Group, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Matrix3, Mesh, NoColorSpace, Points, RedFormat, RepeatWrapping, ShaderMaterial, TextureLoader, UnsignedByteType, Vector2, Vector3, type Texture } from 'three'
import type { FrameDraw } from '../../engine/frame'
import { getNode } from '../../engine/scale-graph'
import { MPC_M, R_OBSERVABLE_UNIVERSE_M } from '../../engine/spike-graph'
import type { FrameContext, VisualContext, VisualFactory, VisualInstance } from '../visual-types'
import { smoothstep } from '../weights'
import cmbUrl from '../../assets/cosmic/cmb.webp?url'
import galaxiesUrl from '../../assets/cosmic/galaxies.bin?url'
import { eyeInNode } from './galaxy'

const BOX_MPC = 256

interface Galaxies {
  pos: Float32Array
  lum: Float32Array
  count: number
}
let galaxies: Galaxies | null = null
let galaxiesAt = -1
let loading = false
function loadGalaxies() {
  if (loading) return
  loading = true
  fetch(galaxiesUrl)
    .then((r) => r.arrayBuffer())
    .then((buf) => {
      const dv = new DataView(buf)
      const n = dv.getUint32(4, true)
      const pos = new Float32Array(n * 3)
      const lum = new Float32Array(n)
      for (let i = 0; i < n * 3; i++) pos[i] = (dv.getUint16(8 + i * 2, true) / 65535) * BOX_MPC
      const lo = 8 + n * 6
      // uint8 → log-scaled 0.05 … 8 L*.
      for (let i = 0; i < n; i++) lum[i] = 0.05 * Math.pow(8 / 0.05, dv.getUint8(lo + i) / 255)
      galaxies = { pos, lum, count: n }
      galaxiesAt = performance.now()
    })
    .catch(() => {
      loading = false
    })
}

let cmbTex: Texture | null = null
function cmbTexture(): Texture {
  if (!cmbTex) {
    cmbTex = new TextureLoader().load(cmbUrl)
    cmbTex.colorSpace = NoColorSpace
    cmbTex.wrapS = RepeatWrapping
    cmbTex.minFilter = LinearMipmapLinearFilter
  }
  return cmbTex
}

/**
 * The galaxies' density on the box's grid (mean 1), for the glow beyond the points: a 32³ grid
 * (8 Mpc cells, cloud-in-cell) and an 8³ average of it (32 Mpc), stored as √ρ / 3 in bytes.
 */
function webTextures(g: Galaxies): { fine: Data3DTexture; coarse: Data3DTexture } {
  const N = 32
  const rho = new Float32Array(N * N * N)
  const cell = BOX_MPC / N
  let total = 0
  for (let i = 0; i < g.count; i++) {
    const L = g.lum[i]
    total += L
    const fx = g.pos[3 * i] / cell - 0.5
    const fy = g.pos[3 * i + 1] / cell - 0.5
    const fz = g.pos[3 * i + 2] / cell - 0.5
    const x0 = Math.floor(fx)
    const y0 = Math.floor(fy)
    const z0 = Math.floor(fz)
    const ax = fx - x0
    const ay = fy - y0
    const az = fz - z0
    for (let dz = 0; dz < 2; dz++)
      for (let dy = 0; dy < 2; dy++)
        for (let dx = 0; dx < 2; dx++) {
          const w = (dx ? ax : 1 - ax) * (dy ? ay : 1 - ay) * (dz ? az : 1 - az)
          const x = (x0 + dx + N) % N
          const y = (y0 + dy + N) % N
          const z = (z0 + dz + N) % N
          rho[(z * N + y) * N + x] += L * w
        }
  }
  const mean = total / rho.length
  const enc = (v: number) => Math.round(255 * Math.min(1, Math.sqrt(Math.max(v, 0)) / 3))
  const fineData = new Uint8Array(N * N * N)
  for (let i = 0; i < rho.length; i++) fineData[i] = enc(rho[i] / mean)
  const M = 8
  const s = N / M
  const coarseData = new Uint8Array(M * M * M)
  for (let z = 0; z < M; z++)
    for (let y = 0; y < M; y++)
      for (let x = 0; x < M; x++) {
        let sum = 0
        for (let k = 0; k < s; k++) for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) sum += rho[((z * s + k) * N + y * s + j) * N + x * s + i]
        coarseData[(z * M + y) * M + x] = enc(sum / (s * s * s) / mean)
      }
  const make = (data: Uint8Array, n: number) => {
    const t = new Data3DTexture(data, n, n, n)
    t.format = RedFormat
    t.type = UnsignedByteType
    t.minFilter = LinearFilter
    t.magFilter = LinearFilter
    t.wrapS = t.wrapT = t.wrapR = RepeatWrapping
    t.unpackAlignment = 1
    t.needsUpdate = true
    return t
  }
  return { fine: make(fineData, N), coarse: make(coarseData, M) }
}

const GAL_VERT = /* glsl */ `
attribute float aLum;
attribute vec3 aOffset;
uniform vec3 uEye;      // Mpc, node (galactic) axes, origin at us
uniform float uK;       // exposure: flux × uK = 1 is full white
uniform float uPxScale;
uniform float uGain;
varying vec3 vColor;
varying float vSize;
float h11(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
void main() {
  vec3 p = position + aOffset;
  float r = length(p);
  vec3 rel = p - uEye;
  float d = max(length(rel), 1e-4);
  float flux = aLum * uK / (d * d);
  float depth = exp(-(r / 220.0) * (r / 220.0)) * smoothstep(1.5, 3.0, r);
  float b = sqrt(flux) * depth;
  float fade = smoothstep(0.004, 0.02, b);
  // Ellipticals (redder) and spirals (bluer), by a fixed per-galaxy draw.
  vec3 col = mix(vec3(1.0, 0.86, 0.72), vec3(0.78, 0.86, 1.0), step(0.35, h11(position)));
  vColor = col * min(b, 1.0) * fade * uGain;
  vSize = 2.2 + 1.4 * clamp(log2(max(b, 1.0)), 0.0, 3.0);
  if (fade * uGain <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
  } else {
    gl_Position = projectionMatrix * modelViewMatrix * vec4(rel / d * 5.0, 1.0);
    gl_PointSize = vSize * uPxScale;
  }
}
`
const GAL_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vSize;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c) * vSize;
  float a = exp(-r * r / (2.0 * 0.62 * 0.62));
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor * a, 1.0);
  #include <colorspace_fragment>
}
`

const CMB_VERT = /* glsl */ `
varying vec2 vNdc;
void main() {
  vNdc = position.xy;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`
const CMB_FRAG = /* glsl */ `
precision highp sampler3D;
uniform sampler2D uCmb;
uniform sampler3D uWebFine;
uniform sampler3D uWebCoarse;
uniform mat3 uViewToNode;
uniform vec3 uEye;
uniform vec2 uTanHalf;
uniform float uPxAngle;
uniform float uCmbMix;
uniform float uGlow;     // web glow gain (0 before the density field is built)
uniform float uGlowK;    // 1 / (the chord that maps to the glow's reference brightness), per Mpc
uniform float uR;
varying vec2 vNdc;
float jit(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// The galaxies' smoothed density (mean 1) at p (Mpc, origin at us), the box repeated; fw is the
// pixel's footprint (Mpc): structure finer than the pixel averages away, as it does in a survey.
float webDensity(vec3 p, float fw) {
  vec3 uv = p / ${BOX_MPC.toFixed(1)} + 0.5;
  float f = texture(uWebFine, uv).r;
  float c = texture(uWebCoarse, uv).r;
  f = 9.0 * f * f;
  c = 9.0 * c * c;
  float rho = mix(f, c, smoothstep(6.0, 20.0, fw));
  return mix(rho, 1.0, smoothstep(30.0, 90.0, fw));
}
void main() {
  vec3 dv = normalize(vec3(vNdc.x * uTanHalf.x, vNdc.y * uTanHalf.y, -1.0));
  vec3 d = normalize(uViewToNode * dv);
  float b = dot(uEye, d);
  float c = dot(uEye, uEye) - uR * uR;
  float h = b * b - c;
  if (h < 0.0) discard;
  float sq = sqrt(h);
  float tFar = -b + sq;
  if (tFar <= 0.0) discard;
  float tNear = max(-b - sq, 0.0);
  vec3 n = normalize(uEye + d * tFar);
  vec2 uv = vec2((atan(n.y, n.x) + 3.14159265) / 6.2831853, (asin(clamp(n.z, -1.0, 1.0)) + 1.5707963) / 3.14159265);
  float g = texture2D(uCmb, uv).r;
  // A restrained ramp around a dim mean (art; the pattern is the data).
  vec3 col = mix(vec3(0.07, 0.09, 0.15), vec3(0.24, 0.17, 0.11), smoothstep(0.2, 0.8, g)) * uCmbMix;
  // The web beyond the survey's ~300 Mpc (where the galaxy points fade, their depth term), as the
  // light of the galaxies summed along the ray: space-filling out to the wall, never a ball.
  if (uGlow > 0.0) {
    const int N = 40;
    float dt = (tFar - tNear) / float(N);
    float j = jit(gl_FragCoord.xy);
    float sum = 0.0;
    for (int i = 0; i < N; i++) {
      float t = tNear + (float(i) + j) * dt;
      vec3 p = uEye + d * t;
      float r = length(p);
      float far = 1.0 - exp(-(r / 220.0) * (r / 220.0));
      sum += webDensity(p, t * uPxAngle) * far * dt;
    }
    float x = sum * uGlowK;
    vec3 glow = vec3(0.86, 0.86, 0.88) * (0.05 * x / (1.0 + 0.5 * x));
    col += glow * uGlow;
  }
  // Antialiased silhouette (the ray's distance from the centre against the sphere, in px).
  float bperp = sqrt(max(dot(uEye, uEye) - b * b, 0.0));
  float edge = clamp((uR - bperp) / max(length(uEye) * uPxAngle, 1e-6), 0.0, 1.0);
  gl_FragColor = vec4(col * edge, 1.0);
  #include <colorspace_fragment>
}
`

/**
 * Exposure: flux × K = 1 is full white; with x = D / 700 Mpc (D the eye's distance from us),
 * K = GAL_K_REF · 2x^0.9 / (1 + x^2.9). Near us it grows slower than D² (which would keep a
 * galaxy at the eye's own distance equally bright), so the few galaxies in view are lifted; far
 * out it falls as D⁻², which holds the brightness of a pixel where the crowd merges (each pixel
 * sums ∝ D² galaxies of √flux ∝ √K / D) constant instead of burning to white.
 */
export const GAL_K_REF = 9800
export function webExposure(eyeMpc: number): number {
  const x = Math.max(eyeMpc, 1) / 700
  return (GAL_K_REF * 2 * Math.pow(x, 0.9)) / (1 + Math.pow(x, 2.9))
}

/**
 * Brightness of the web from the eye's distance to us (Mpc): it opens over a decade of
 * distance as the eye leaves the Galaxy (0.2 → 3 Mpc; the Local Group itself is left to its nodes) and closes as the eye leaves for the
 * edge (3 → 12 Gpc), where the CMB takes over. Continuous in the eye's place; 0 at the band start.
 */
export function webWeight(eyeMpc: number): number {
  if (!(eyeMpc > 0)) return 0
  const l = Math.log10(eyeMpc)
  return smoothstep(Math.log10(0.2), Math.log10(3), l) * (1 - smoothstep(Math.log10(3000), Math.log10(12000), l))
}

/** The CMB wall's weight from the eye's distance (Mpc) and the sphere's radius (Mpc). */
export function cmbWeight(eyeMpc: number, rMpc: number): number {
  if (!(eyeMpc > 0)) return 0
  const ramp = smoothstep(Math.log10(1500), Math.log10(8000), Math.log10(eyeMpc))
  const inside = 0.18 * ramp * ramp
  return inside + (1 - inside) * smoothstep(0.8, 1.6, eyeMpc / rMpc)
}

export const universeVisual: VisualFactory = (draw: FrameDraw, ctx: VisualContext): VisualInstance | null => {
  if (draw.rep !== 'sky') return null
  const node = getNode(ctx.graph, draw.id)
  const mpcPerUnit = node.unitM / MPC_M
  const rMpc = R_OBSERVABLE_UNIVERSE_M / MPC_M
  loadGalaxies()
  const group = new Group()

  // CMB: a full-screen pass that shades only the sphere's far side (the backdrop).
  const cg = new BufferGeometry()
  cg.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  const cm = new ShaderMaterial({
    vertexShader: CMB_VERT,
    fragmentShader: CMB_FRAG,
    uniforms: {
      uCmb: { value: cmbTexture() },
      uViewToNode: { value: new Matrix3() },
      uEye: { value: new Vector3() },
      uTanHalf: { value: new Vector2(1, 1) },
      uPxAngle: { value: 1e-3 },
      uCmbMix: { value: 0 },
      uWebFine: { value: placeholder3D() },
      uWebCoarse: { value: placeholder3D() },
      uGlow: { value: 0 },
      uGlowK: { value: 1 },
      uR: { value: rMpc },
    },
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: AdditiveBlending,
  })
  const cmb = new Mesh(cg, cm)
  cmb.frustumCulled = false
  cmb.renderOrder = 1
  group.add(cmb)

  // Galaxies: one box, instanced 3 × 3 × 3 around us.
  const gg = new InstancedBufferGeometry()
  const offsets = new Float32Array(27 * 3)
  let k = 0
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let l = -1; l <= 1; l++) offsets.set([i * BOX_MPC - BOX_MPC / 2, j * BOX_MPC - BOX_MPC / 2, l * BOX_MPC - BOX_MPC / 2], 3 * k++)
  gg.setAttribute('aOffset', new InstancedBufferAttribute(offsets, 3))
  gg.instanceCount = 27
  const gm = new ShaderMaterial({
    vertexShader: GAL_VERT,
    fragmentShader: GAL_FRAG,
    uniforms: {
      uEye: { value: new Vector3() },
      uK: { value: 1 },
      uPxScale: ctx.pxScale,
      uGain: { value: 0 },
    },
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: AdditiveBlending,
  })
  const pts = new Points(gg, gm)
  pts.frustumCulled = false
  pts.renderOrder = 2
  pts.visible = false
  let filled = false
  let webTex: { fine: Data3DTexture; coarse: Data3DTexture } | null = null
  group.add(pts)

  return {
    object: group,
    update: (d: FrameDraw, fc: FrameContext) => {
      const { eye, viewToNode } = eyeInNode(d)
      const ex = eye[0] * mpcPerUnit
      const ey = eye[1] * mpcPerUnit
      const ez = eye[2] * mpcPerUnit
      const eyeMpc = Math.hypot(ex, ey, ez)
      const r = viewToNode
      const cu = cm.uniforms
      ;(cu.uEye.value as Vector3).set(ex, ey, ez)
      ;(cu.uViewToNode.value as Matrix3).set(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8])
      const tanY = Math.tan(fc.vp.fovY / 2)
      ;(cu.uTanHalf.value as Vector2).set(tanY * (fc.vp.width / fc.vp.height), tanY)
      cu.uPxAngle.value = (2 * tanY) / fc.vp.height
      cu.uCmbMix.value = cmbWeight(eyeMpc, rMpc)
      // The web glow: beyond the points (their depth term) once the eye is far enough out that the
      // survey has shrunk to a ball (0.3 → 1.5 Gpc), closing with the points into the wall.
      const glowOn = smoothstep(Math.log10(300), Math.log10(1500), Math.log10(Math.max(eyeMpc, 1)))
      cu.uGlow.value = webTex ? glowOn * Math.min(1, (performance.now() - galaxiesAt) / 1000) : 0
      cu.uGlowK.value = 1 / Math.min(2 * rMpc, rMpc + eyeMpc)
      cmb.visible = cu.uCmbMix.value > 0 || cu.uGlow.value > 0
      if (!filled && galaxies) {
        gg.setAttribute('position', new BufferAttribute(galaxies.pos, 3))
        gg.setAttribute('aLum', new BufferAttribute(galaxies.lum, 1))
        filled = true
        webTex = webTextures(galaxies)
        cu.uWebFine.value = webTex.fine
        cu.uWebCoarse.value = webTex.coarse
      }
      const t = galaxies ? Math.min(1, (performance.now() - galaxiesAt) / 1000) : 0
      const w = t * t * (3 - 2 * t) * webWeight(eyeMpc)
      const gu = gm.uniforms
      ;(gu.uEye.value as Vector3).set(ex, ey, ez)
      // Once the eye is outside the tiled box (±384 Mpc) the whole crowd projects into a small
      // disc whose additive sum burned to a white ball at s ≈ 25.5: dim it as the box recedes.
      gu.uK.value = webExposure(eyeMpc) / (1 + Math.pow(eyeMpc / 400, 1.5))
      gu.uGain.value = w
      pts.visible = filled && w > 0
    },
    dispose: () => {
      cg.dispose()
      cm.dispose()
      gg.dispose()
      gm.dispose()
      webTex?.fine.dispose()
      webTex?.coarse.dispose()
    },
  }
}

let placeholder: Data3DTexture | null = null
/** Mean density (ρ = 1) until the galaxies arrive. */
function placeholder3D(): Data3DTexture {
  if (!placeholder) {
    placeholder = new Data3DTexture(new Uint8Array([85]), 1, 1, 1)
    placeholder.format = RedFormat
    placeholder.type = UnsignedByteType
    placeholder.unpackAlignment = 1
    placeholder.needsUpdate = true
  }
  return placeholder
}
