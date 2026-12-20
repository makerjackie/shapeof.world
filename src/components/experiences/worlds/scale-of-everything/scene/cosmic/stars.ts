/**
 * The stars around the Sun: the HYG database (Hipparcos, Yale Bright Star, Gliese; v4.1,
 * astronexus, CC BY-SA 4.0), ~109,000 stars at their catalogue positions with their own
 * absolute magnitudes and B−V colours (tools/cosmic/make_stars.py → assets/cosmic/hyg-stars.bin).
 *
 * One sky pass at every scale: each star's apparent magnitude is computed per frame from its
 * true distance to the eye (m = M + 5 log10 d − 5), so the night sky, the flight through the
 * nearest stars and their fading as the eye leaves the neighbourhood are one continuous law;
 * nothing is keyed to s, nothing swaps. The camera sits at the origin of the view; the stars
 * are drawn at their directions from the eye (no depth), behind everything else.
 *
 * Star images are soft round spots of a fixed point-spread width (~1 px core) whose size grows
 * slowly with brightness, as in a photograph. Faint stars fade by brightness to nothing, so a
 * star appears or disappears continuously as the eye moves.
 */
import { BufferAttribute, BufferGeometry, Group, Points, Vector3 } from 'three'
import type { FrameDraw } from '../../engine/frame'
import { mat3Mul, mat3MulVec, mat3Transpose, type Mat3, type Vec3 } from '../../engine/math'
import { relativePlacement } from '../../engine/relative'
import { getNode } from '../../engine/scale-graph'
import { focalLengthPx } from '../../engine/visibility'
import { FRAG_END, FRAG_HEAD, FRAG_START, VERT_HEAD, VERT_TAIL, worldMaterial } from '../shaders'
import type { FrameContext, VisualContext, VisualFactory } from '../visual-types'
import { mergeWeight, smoothstep } from '../weights'
import { dustPass } from './dust'
import { eyeInNode, LOAD_BELOW_EARTH_PX } from './galaxy'
import starsUrl from '../../assets/cosmic/hyg-stars.bin?url'

const PC_M = 3.0856775814913673e16

/** Black-body-ish colour for a B−V index (Ballesteros 2012 temperature; a gentle palette). */
export function bvToRgb(bv: number): [number, number, number] {
  const t = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62))
  // Tanner Helland's fit of black-body sRGB, then linearised and normalised to max 1.
  const k = t / 100
  let r: number
  let g: number
  let b: number
  if (k <= 66) {
    r = 255
    g = 99.4708025861 * Math.log(k) - 161.1195681661
    b = k <= 19 ? 0 : 138.5177312231 * Math.log(k - 10) - 305.0447927307
  } else {
    r = 329.698727446 * Math.pow(k - 60, -0.1332047592)
    g = 288.1221695283 * Math.pow(k - 60, -0.0755148492)
    b = 255
  }
  const c = [r, g, b].map((v) => Math.min(1, Math.max(0, v / 255)))
  // Art: keep the hue, soften the saturation (stars look near-white to the eye; colour is a tint).
  const grey = (c[0] + c[1] + c[2]) / 3
  const soft = c.map((v) => grey + (v - grey) * 0.75)
  const lin = soft.map((v) => Math.pow(v, 2.2))
  const m = Math.max(lin[0], lin[1], lin[2])
  return [lin[0] / m, lin[1] / m, lin[2] / m]
}

interface StarData {
  pos: Float32Array
  mag: Float32Array
  col: Float32Array
  count: number
}

let data: StarData | null = null
let loading: Promise<StarData> | null = null
let loadedAt = 0

function parse(buf: ArrayBuffer): StarData {
  const dv = new DataView(buf)
  const n = dv.getUint32(4, true)
  const pos = new Float32Array(n * 3)
  const mag = new Float32Array(n)
  const col = new Float32Array(n * 3)
  let o = 8
  for (let i = 0; i < n; i++, o += 16) {
    pos[i * 3] = dv.getFloat32(o, true)
    pos[i * 3 + 1] = dv.getFloat32(o + 4, true)
    pos[i * 3 + 2] = dv.getFloat32(o + 8, true)
    mag[i] = dv.getInt16(o + 12, true) / 100
    const c = bvToRgb(dv.getInt16(o + 14, true) / 1000)
    col[i * 3] = c[0]
    col[i * 3 + 1] = c[1]
    col[i * 3 + 2] = c[2]
  }
  return { pos, mag, col, count: n }
}

function loadStars(): Promise<StarData> {
  if (!loading) {
    loading = fetch(starsUrl)
      .then((r) => r.arrayBuffer())
      .then((b) => {
        data = parse(b)
        loadedAt = performance.now()
        return data
      })
  }
  return loading
}

/** 0 → 1 over a second after the catalogue arrives. */
function starsMix(): number {
  if (!data) return 0
  const t = Math.min(1, (performance.now() - loadedAt) / 1000)
  return t * t * (3 - 2 * t)
}

const STAR_VERT = /* glsl */ `
${VERT_HEAD}
attribute float aMag;
attribute vec3 aColor;
uniform vec3 uEye;
uniform float uPxScale;
uniform float uMagRef;
uniform float uGain;
varying vec3 vColor;
varying float vCore;
void main() {
  vec3 rel = position - uEye;
  float d = max(length(rel), 1e-7);
  // Apparent magnitude from the true distance (parsecs).
  float m = aMag + 5.0 * log(d) / log(10.0) - 5.0;
  float f = pow(10.0, -0.4 * (m - uMagRef));
  // Display response: a gentle power of the flux (the eye's and the photograph's compression).
  float b = pow(f, 0.5);
  float fade = smoothstep(0.02, 0.06, b);
  // HYG is near-complete only within ~100 pc of the Sun (magnitude-limited beyond): its stars fade
  // with their own distance from the Sun past 70 → 140 pc, so the catalogue's reach never reads
  // as a cluster around the Sun (C1 review round 2); the disc's light (galaxy.ts) takes over.
  fade *= 1.0 - smoothstep(70.0, 140.0, length(position));
  vColor = aColor * min(b, 1.0) * fade * uGain;
  float grow = clamp(log2(max(b, 1.0)), 0.0, 3.0);
  float sizeCss = 2.2 + 1.3 * grow;
  vCore = sizeCss;
  if (fade <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
  } else {
    gl_Position = projectionMatrix * modelViewMatrix * vec4(rel / d * 5.0, 1.0);
    gl_PointSize = sizeCss * uPxScale;
  }
  ${VERT_TAIL}
}
`

const STAR_FRAG = /* glsl */ `
${FRAG_HEAD}
varying vec3 vColor;
varying float vCore;
void main() {
  ${FRAG_START}
  vec2 c = gl_PointCoord - 0.5;
  // Radius in CSS px of the core: a fixed ~0.8 px Gaussian core plus a faint wing for big stars.
  float r = length(c) * vCore;
  float a = exp(-r * r / (2.0 * 0.62 * 0.62)) + 0.08 * exp(-r * r / (2.0 * 1.4 * 1.4)) * step(2.5, vCore);
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor * a, 1.0);
  ${FRAG_END}
}
`

/** Reference magnitude: a star this bright is drawn at full white. */
export const STAR_MAG_REF = 2.0

/**
 * The camera's exposure as the eye leaves the Sun (d in pc): the reference magnitude deepens by
 * 3 magnitudes per decade of distance beyond 1 pc, so the neighbourhood stays populated as the
 * eye pulls out (a fixed eye would lose all but the brightest few at 50 pc); and the catalogue
 * fades as the eye passes ~80 → 300 pc, before its edge (HYG is complete only to ~mag 9 from
 * Earth) could read as a ball, while the Milky Way volume takes the sky.
 */
export function starExposure(dPc: number): { magRef: number; weight: number } {
  const l = Math.log10(Math.max(dPc, 1e-6))
  // The resolved stars give way while the Galaxy's integrated light rises (galaxy.ts
  // galaxyExposure, 60 → 400 pc): they merge into the disc's surface brightness, never into black.
  return { magRef: STAR_MAG_REF + 2.2 * Math.min(Math.max(0, l), 1.3) + 0.8 * Math.max(0, l - 1.3), weight: 1 - smoothstep(Math.log10(120), Math.log10(900), l) }
}

const AU_M = 1.495978707e11

export const starsVisual: VisualFactory = (draw: FrameDraw, ctx: VisualContext) => {
  const node = getNode(ctx.graph, draw.id)
  const pcPerUnit = node.unitM / PC_M
  // The solar system's dust, heliosheath and Oort cloud (dust.ts), in the heliosphere's axes.
  const dust = dustPass()
  const helioRotT = mat3Transpose(relativePlacement(ctx.graph, draw.id, 'heliosphere').rot)
  const sunInNodeM = relativePlacement(ctx.graph, draw.id, 'sun').posM
  const group = new Group()
  const g = new BufferGeometry()
  const m = worldMaterial({
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    uniforms: {
      uEye: { value: new Vector3() },
      uPxScale: ctx.pxScale,
      uMagRef: { value: STAR_MAG_REF },
      uGain: { value: 0 },
    },
    additive: true,
    depthTest: false,
  })
  const pts = new Points(g, m)
  pts.frustumCulled = false
  pts.renderOrder = 5
  let filled = false
  const fill = (s: StarData) => {
    g.setAttribute('position', new BufferAttribute(s.pos, 3))
    g.setAttribute('aMag', new BufferAttribute(s.mag, 1))
    g.setAttribute('aColor', new BufferAttribute(s.col, 3))
    filled = true
  }
  if (data) fill(data)
  group.add(dust.mesh, pts)
  return {
    object: group,
    update: (d: FrameDraw, fc: FrameContext) => {
      {
        const { eye, viewToNode } = eyeInNode(d)
        const eM: Vec3 = [eye[0] * node.unitM - sunInNodeM[0], eye[1] * node.unitM - sunInNodeM[1], eye[2] * node.unitM - sunInNodeM[2]]
        const eh = mat3MulVec(helioRotT, eM)
        const Vh = mat3Mul(helioRotT, viewToNode as Mat3)
        const tanY = Math.tan(fc.vp.fovY / 2)
        const U = fc.view.U
        const earthPx = fc.pxOf('earth')
        // Shown once the Earth has shrunk to a few px (its glare no longer sets the exposure), and
        // merged into the star field as the Oort cloud itself shrinks to a few px. Both follow
        // projected sizes; the brightness is a closed form of the eye's distance (dust.ts).
        const pointEarth = Number.isFinite(earthPx) ? 1 - smoothstep(Math.log10(3), Math.log10(30), Math.log10(Math.max(earthPx, 1e-9))) : 1
        const oortPx = (focalLengthPx(fc.vp) * 1e5 * AU_M) / Math.max(fc.distOf('sun') * U, 1)
        dust.update([eh[0] / AU_M, eh[1] / AU_M, eh[2] / AU_M], Vh, tanY * (fc.vp.width / fc.vp.height), tanY, pointEarth * mergeWeight(oortPx))
      }
      // Fetched once the eye is leaving the Earth (its disc under ~20,000 px, s ≈ 5.9), well before
      // the stars clear its glare (s ≈ 8): the 1.75 MB stays out of the first open.
      if (!data && !(fc.pxOf('earth') > LOAD_BELOW_EARTH_PX)) void loadStars()
      if (!filled && data) fill(data)
      const { eye } = eyeInNode(d)
      ;(m.uniforms.uEye.value as Vector3).set(eye[0] * pcPerUnit, eye[1] * pcPerUnit, eye[2] * pcPerUnit)
      // The camera's exposure: a sunlit Earth filling the frame drowns the faint stars (as in
      // every photograph of it); continuous in the Earth's projected size, nothing keyed to s.
      const glare = 1 - 0.75 * smoothstep(30, 400, fc.pxOf('earth'))
      const ex = starExposure(Math.hypot(eye[0], eye[1], eye[2]) * pcPerUnit)
      m.uniforms.uMagRef.value = ex.magRef
      m.uniforms.uGain.value = starsMix() * glare * ex.weight
    },
    dispose: () => (g.dispose(), m.dispose(), dust.dispose()),
  }
}
