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
 *   (radius 14.3 Gpc comoving), in galactic axes, faded in as the eye gets outside it.
 *
 * One sky pass from the eye's true place in this frame (doubles → Mpc floats): no swap.
 */
import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, InstancedBufferAttribute, InstancedBufferGeometry, LinearMipmapLinearFilter, Matrix3, Mesh, NoColorSpace, Points, RepeatWrapping, ShaderMaterial, TextureLoader, Vector2, Vector3, type Texture } from 'three'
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

/** Far points: galaxy i (cycled) placed in a random 256 Mpc tile inside the sphere (seeded). */
function farPositions(g: Galaxies, rMpc: number): Float32Array {
  const out = new Float32Array(FAR_POINTS * 3)
  let seed = 20261015
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const half = BOX_MPC / 2
  for (let i = 0; i < FAR_POINTS; i++) {
    let x: number, y: number, z: number
    do {
      x = (rnd() * 2 - 1) * rMpc
      y = (rnd() * 2 - 1) * rMpc
      z = (rnd() * 2 - 1) * rMpc
    } while (x * x + y * y + z * z > rMpc * rMpc)
    const j = (i % g.count) * 3
    out[i * 3] = Math.floor((x + half) / BOX_MPC) * BOX_MPC - half + g.pos[j]
    out[i * 3 + 1] = Math.floor((y + half) / BOX_MPC) * BOX_MPC - half + g.pos[j + 1]
    out[i * 3 + 2] = Math.floor((z + half) / BOX_MPC) * BOX_MPC - half + g.pos[j + 2]
  }
  return out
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

const GAL_VERT = /* glsl */ `
attribute float aLum;
attribute vec3 aOffset;
uniform vec3 uEye;      // Mpc, node (galactic) axes, origin at us
uniform float uK;       // exposure: flux × uK = 1 is full white
uniform float uPxScale;
uniform float uGain;
uniform float uFar;     // 0: the survey around us (true flux); 1: the rest of the observable universe
uniform float uFarB;
uniform float uEyeD;
uniform float uR;
varying vec3 vColor;
varying float vSize;
float h11(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
void main() {
  vec3 p = position + aOffset;
  float r = length(p);
  vec3 rel = p - uEye;
  float d = max(length(rel), 1e-4);
  float survey = exp(-(r / 220.0) * (r / 220.0));
  float b;
  if (uFar < 0.5) {
    b = sqrt(aLum * uK / (d * d)) * survey * smoothstep(1.5, 3.0, r);
  } else {
    // Each far point stands for ~10^5 galaxies; its brightness keeps a merged pixel steady.
    // Dimmed as (0.35 R / D)² once the sphere shrinks on screen, so a pixel stays as bright.
    float q = min(1.0, 0.35 * uR / max(uEyeD, 1.0));
    b = uFarB * q * q * sqrt(aLum / 0.3) * min(uEyeD / d, 4.0) * (1.0 - survey) * (1.0 - smoothstep(0.93 * uR, uR, r));
  }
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
uniform sampler2D uCmb;
uniform mat3 uViewToNode;
uniform vec3 uEye;
uniform vec2 uTanHalf;
uniform float uPxAngle;
uniform float uCmbMix;
uniform float uR;
varying vec2 vNdc;
void main() {
  vec3 dv = normalize(vec3(vNdc.x * uTanHalf.x, vNdc.y * uTanHalf.y, -1.0));
  vec3 d = normalize(uViewToNode * dv);
  float b = dot(uEye, d);
  float c = dot(uEye, uEye) - uR * uR;
  float h = b * b - c;
  if (h < 0.0) discard;
  // From outside, the near side (the surface of last scattering facing us); from inside, the far.
  float tNear = -b - sqrt(h);
  float t = tNear > 0.0 ? tNear : -b + sqrt(h);
  if (t <= 0.0) discard;
  vec3 n = normalize(uEye + d * t);
  vec2 uv = vec2((atan(n.y, n.x) + 3.14159265) / 6.2831853, (asin(clamp(n.z, -1.0, 1.0)) + 1.5707963) / 3.14159265);
  float g = texture2D(uCmb, uv).r;
  // A restrained ramp around a dim mean (art; the pattern is the data).
  vec3 col = mix(vec3(0.07, 0.09, 0.15), vec3(0.24, 0.17, 0.11), smoothstep(0.2, 0.8, g));
  // Antialiased silhouette (the ray's distance from the centre against the sphere, in px).
  float bperp = sqrt(max(dot(uEye, uEye) - b * b, 0.0));
  float edge = clamp((uR - bperp) / max(length(uEye) * uPxAngle, 1e-6), 0.0, 1.0);
  gl_FragColor = vec4(col * uCmbMix * edge, 1.0);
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
 * distance as the eye leaves the Local Group (0.8 → 8 Mpc) and closes as the eye leaves for the
 * edge (out of the sphere, 14 → 23 Gpc), where the CMB takes over. Continuous in the eye's
 * place; 0 at the band start.
 */
export function webWeight(eyeMpc: number): number {
  if (!(eyeMpc > 0)) return 0
  const l = Math.log10(eyeMpc)
  return smoothstep(Math.log10(0.8), Math.log10(8), l) * (1 - smoothstep(Math.log10(14000), Math.log10(23000), l))
}

/** The rest of the observable universe fills in around the survey as the eye leaves (1.2 → 5 Gpc). */
export function farWeight(eyeMpc: number): number {
  if (!(eyeMpc > 0)) return 0
  return smoothstep(Math.log10(1200), Math.log10(5000), Math.log10(eyeMpc))
}

/** Points standing for the galaxies beyond the survey, out to the edge, and their brightness. */
export const FAR_POINTS = 1200000
export const FAR_B = 0.22

/** The CMB sphere's weight from the eye's distance in radii of the observable universe. */
export function cmbWeight(eyeOverR: number): number {
  return smoothstep(0.95, 1.5, eyeOverR)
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
      uFar: { value: 0 },
      uFarB: { value: FAR_B },
      uEyeD: { value: 1 },
      uR: { value: rMpc },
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
  group.add(pts)

  // The rest of the universe: the box's galaxies again, each in a random tile within the sphere.
  const fg = new InstancedBufferGeometry()
  fg.setAttribute('aOffset', new InstancedBufferAttribute(new Float32Array(3), 3))
  fg.instanceCount = 1
  const fm = gm.clone()
  fm.uniforms.uFar.value = 1
  fm.uniforms.uPxScale = ctx.pxScale
  const far = new Points(fg, fm)
  far.frustumCulled = false
  far.renderOrder = 2
  far.visible = false
  group.add(far)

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
      cu.uCmbMix.value = cmbWeight(eyeMpc / rMpc)
      cmb.visible = cu.uCmbMix.value > 0
      if (!filled && galaxies) {
        gg.setAttribute('position', new BufferAttribute(galaxies.pos, 3))
        gg.setAttribute('aLum', new BufferAttribute(galaxies.lum, 1))
        filled = true
        fg.setAttribute('position', new BufferAttribute(farPositions(galaxies, rMpc), 3))
        const fl = new Float32Array(FAR_POINTS)
        for (let i = 0; i < FAR_POINTS; i++) fl[i] = galaxies.lum[i % galaxies.count]
        fg.setAttribute('aLum', new BufferAttribute(fl, 1))
      }
      const t = galaxies ? Math.min(1, (performance.now() - galaxiesAt) / 1000) : 0
      const w = t * t * (3 - 2 * t) * webWeight(eyeMpc)
      const gu = gm.uniforms
      ;(gu.uEye.value as Vector3).set(ex, ey, ez)
      gu.uK.value = webExposure(eyeMpc)
      gu.uGain.value = w
      pts.visible = filled && w > 0
      const fu = fm.uniforms
      ;(fu.uEye.value as Vector3).set(ex, ey, ez)
      fu.uEyeD.value = eyeMpc
      const wf = w * farWeight(eyeMpc)
      fu.uGain.value = wf
      far.visible = filled && wf > 0
    },
    dispose: () => {
      cg.dispose()
      cm.dispose()
      gg.dispose()
      gm.dispose()
      fg.dispose()
      fm.dispose()
    },
  }
}
