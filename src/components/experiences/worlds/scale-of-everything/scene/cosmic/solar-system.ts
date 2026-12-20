/**
 * The solar system around the heliosphere frame (J2000 ecliptic axes, Sun at the origin):
 * the eight planets at their places on the epoch (Standish elements, engine/ephemeris.ts) on
 * their osculating orbits, and the heliosphere's two boundaries as faint silhouettes (示意).
 *
 * Planets are far below a pixel at every scale where their orbits are readable, so each is a
 * small point of its own colour on its orbit line (detail under 1.5 px merges). The Earth's
 * own line passes through the Earth node's actual place.
 *
 * Every weight follows a projected size, continuously (never an s band):
 *   extent = f · a / max(d_sun, a)   the orbit's size on screen (finite when the eye is inside):
 *            it fades in from ~6 to ~24 px;
 *   bend   = f · a / d_line          the radius of curvature on screen of the line's nearest part
 *            (d_line: the eye's distance from the orbit): from ~4,000 to ~60,000 px the line is
 *            a straight stroke through the frame and fades out (near the Earth).
 */
import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, LineLoop, Points, Vector3, type ShaderMaterial } from 'three'
import type { FrameDraw } from '../../engine/frame'
import { moonGeocentric, PLANETS, planetHeliocentric, planetOrbit } from '../../engine/ephemeris'
import { dustPass } from './dust'
import { convertPoint } from '../../engine/relative'
import { getNode, type ScaleGraph } from '../../engine/scale-graph'
import { EPOCH_JD } from '../../engine/sun'
import { focalLengthPx } from '../../engine/visibility'
import { FRAG_END, FRAG_HEAD, FRAG_START, VERT_HEAD, VERT_TAIL, worldMaterial } from '../shaders'
import { limbRing } from '../solar'
import type { FrameContext, VisualContext, VisualFactory } from '../visual-types'
import { mergeWeight, ringWeight, smoothstep, type SizeContext } from '../weights'
import { eyeInNode } from './galaxy'

const LINE_VERT = /* glsl */ `
${VERT_HEAD}
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  ${VERT_TAIL}
}
`
const LINE_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform vec3 uColor;
uniform float uGain;
void main() {
  ${FRAG_START}
  gl_FragColor = vec4(uColor * uGain, 1.0);
  ${FRAG_END}
}
`
const DOT_VERT = /* glsl */ `
${VERT_HEAD}
attribute vec3 aColor;
attribute float aGain;
uniform float uPxScale;
varying vec3 vColor;
void main() {
  vColor = aColor * aGain;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = 3.2 * uPxScale;
  ${VERT_TAIL}
}
`
const DOT_FRAG = /* glsl */ `
${FRAG_HEAD}
varying vec3 vColor;
void main() {
  ${FRAG_START}
  vec2 c = (gl_PointCoord - 0.5) * 3.2;
  float a = exp(-dot(c, c) / (2.0 * 0.6 * 0.6));
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor * a, 1.0);
  ${FRAG_END}
}
`

/** Orbit-line weight from its on-screen extent and the curvature radius (px) of its nearest part. */
export function orbitWeight(extentPx: number, bendPx: number, insideRatio: number): number {
  if (!(extentPx > 0)) return 0
  const appear = smoothstep(Math.log10(6), Math.log10(24), Math.log10(extentPx))
  const straight = smoothstep(Math.log10(4e3), Math.log10(6e4), Math.log10(Math.max(bendPx, 1e-9)))
  // Deep inside an orbit (a / d_sun from 3 to 10) its line is a far arc low along the frame's
  // edge, unrelated to what is centred: it waits until the eye has risen out toward it.
  const inside = smoothstep(Math.log10(3), Math.log10(10), Math.log10(Math.max(insideRatio, 1e-9)))
  return appear * (1 - straight) * (1 - inside)
}

/**
 * Every weight of this visual from projected sizes and the eye's place (heliosphere frame,
 * metres): one entry per orbit (radii as orbitRadii gives them, the Earth's first), the
 * Earth's reflected-light point, and the two heliosphere silhouettes. The orbits wait for the
 * Earth to shrink to a point (its radius from ~40 to ~6 px), so the globe never has lines
 * across it and the node's band start (s = 8) is dark.
 */
export function solarSystemWeights(c: SizeContext, eyeM: readonly number[], radii: readonly number[], radiusM: number, holeRadiusM: number) {
  const f = focalLengthPx(c.vp)
  const dSunM = c.distOf('sun') * c.view.U
  const earthPx = c.pxOf('earth')
  const rho = Math.hypot(eyeM[0], eyeM[1])
  const zE = eyeM[2]
  const gate = Number.isFinite(earthPx) ? 1 - smoothstep(Math.log10(6), Math.log10(40), Math.log10(Math.max(earthPx, 1e-9))) : 0
  // An orbit is drawn once the eye has risen far enough above the Earth to see it as an orbit
  // (its distance from the Earth from 0.08 to 0.4 of the orbit's radius); before that it would be
  // a long straight stroke across the Earth–Moon frames.
  const dEarthM = c.distOf('earth') * c.view.U
  const rise = (a: number) => smoothstep(Math.log10(0.08), Math.log10(0.4), Math.log10(Math.max(dEarthM / a, 1e-12)))
  const orbits = radii.map((a) => gate * rise(a) * orbitWeight((f * a) / Math.max(dSunM, a), (f * a) / Math.max(Math.hypot(rho - a, zE), 1e-9), a / dSunM))
  const circle = (rM: number) => (dSunM > rM ? (f * rM) / Math.sqrt(dSunM * dSunM - rM * rM) : 0)
  // The Moon's orbit around the Earth: readable from ~3 px to a few frames across.
  const moonPx = (f * 3.844e8) / Math.max(dEarthM, 1)
  const moonOrbit = smoothstep(Math.log10(3), Math.log10(15), Math.log10(Math.max(moonPx, 1e-9))) * (1 - smoothstep(Math.log10(1500), Math.log10(4000), Math.log10(Math.max(moonPx, 1e-9))))
  return {
    orbits,
    earthDot: orbits[0] * (1 - smoothstep(1.5, 6, earthPx)),
    moonOrbit,
    outer: 0.8 * ringWeight(circle(radiusM)),
    inner: holeRadiusM > 0 ? 0.8 * ringWeight(circle(holeRadiusM)) : 0,
    /** The dust volume (dust.ts) shows once the Earth has shrunk from a disc to a point. */
    dust: Number.isFinite(earthPx) ? 1 - smoothstep(Math.log10(1.5), Math.log10(10), Math.log10(Math.max(earthPx, 1e-9))) : 0,
  }
}

/** Orbit radii (m): the Earth's (through the Earth node) first, then PLANETS' mean radii. */
export function orbitRadii(graph: ScaleGraph): number[] {
  const node = getNode(graph, 'heliosphere')
  const e = convertPoint(graph, [0, 0, 0], 'earth', 'heliosphere')
  return [Math.hypot(e[0], e[1]) * node.unitM, ...PLANETS.map((p) => meanRadius(planetOrbit(p.id, EPOCH_JD, 256)))]
}
function meanRadius(pts: readonly (readonly number[])[]): number {
  return pts.reduce((s, q) => s + Math.hypot(q[0], q[1], q[2]), 0) / pts.length
}

interface Orbit {
  a: number
  line: LineLoop
}

export const solarSystemVisual: VisualFactory = (draw: FrameDraw, ctx: VisualContext) => {
  const node = getNode(ctx.graph, draw.id)
  const unit = node.unitM
  const g = new Group()
  const orbits: Orbit[] = []
  const lineMat = (rgb: [number, number, number]) =>
    worldMaterial({
      vertexShader: LINE_VERT,
      fragmentShader: LINE_FRAG,
      uniforms: { uColor: { value: new Vector3(...rgb) }, uGain: { value: 0 } },
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
    })
  const addLine = (pts: number[][], rgb: [number, number, number], a: number) => {
    const pos = new Float32Array(pts.length * 3)
    pts.forEach((p, i) => pos.set([p[0] / unit, p[1] / unit, p[2] / unit], i * 3))
    const lg = new BufferGeometry()
    lg.setAttribute('position', new BufferAttribute(pos, 3))
    const line = new LineLoop(lg, lineMat(rgb))
    line.renderOrder = 10
    g.add(line)
    orbits.push({ a, line })
  }

  // The Earth: a circle in the ecliptic through the Earth node's place (its orbit's e = 0.017).
  const earth = convertPoint(ctx.graph, [0, 0, 0], 'earth', draw.id)
  const rE = Math.hypot(earth[0], earth[1])
  const a0 = Math.atan2(earth[1], earth[0])
  const ep: number[][] = []
  for (let i = 0; i < 1024; i++) {
    const t = a0 + (i / 1024) * Math.PI * 2
    ep.push([rE * Math.cos(t) * unit, rE * Math.sin(t) * unit, earth[2] * unit])
  }
  addLine(ep, [0.2, 0.3, 0.42], rE * unit)

  // The other planets: osculating orbits at the epoch, their places on them.
  const dots = PLANETS.length + 1
  const dPos = new Float32Array(dots * 3)
  const dCol = new Float32Array(dots * 3)
  const dGain = new Float32Array(dots)
  PLANETS.forEach((p, i) => {
    const n = p.id === 'mercury' || p.id === 'venus' || p.id === 'mars' ? 768 : 1536
    const pts = planetOrbit(p.id, EPOCH_JD, n)
    const a = pts.reduce((s, q) => s + Math.hypot(q[0], q[1], q[2]), 0) / pts.length
    addLine(pts as unknown as number[][], [p.rgb[0] * 0.26, p.rgb[1] * 0.26, p.rgb[2] * 0.26], a)
    const here = planetHeliocentric(p.id, EPOCH_JD)
    dPos.set([here[0] / unit, here[1] / unit, here[2] / unit], i * 3)
    dCol.set([p.rgb[0] * 1.1, p.rgb[1] * 1.1, p.rgb[2] * 1.1], i * 3)
  })
  // The Earth's reflected-light point (inside the Earth's sphere: hidden once the globe is drawn).
  dPos.set([earth[0], earth[1], earth[2]], PLANETS.length * 3)
  dCol.set([0.45, 0.65, 1.0], PLANETS.length * 3)
  const dg = new BufferGeometry()
  dg.setAttribute('position', new BufferAttribute(dPos, 3))
  dg.setAttribute('aColor', new BufferAttribute(dCol, 3))
  const gainAttr = new BufferAttribute(dGain, 1)
  dg.setAttribute('aGain', gainAttr)
  const dm = worldMaterial({ vertexShader: DOT_VERT, fragmentShader: DOT_FRAG, uniforms: { uPxScale: ctx.pxScale }, additive: true })
  const pts = new Points(dg, dm)
  pts.renderOrder = 11
  pts.frustumCulled = false
  g.add(pts)

  // Heliosphere: the heliopause and the termination shock as faint silhouettes (示意).
  const outer = limbRing(node.radiusM / unit, [0.3, 0.36, 0.44])
  const inner = node.hole ? limbRing(node.hole.radiusM / unit, [0.16, 0.2, 0.24]) : null
  g.add(outer)
  if (inner) g.add(inner)

  // The Moon's orbit around the Earth: its geocentric places over one sidereal month (Meeus,
  // ephemeris.ts) from the epoch, around the Earth node's place, J2000 ecliptic (this frame's axes).
  const mp: number[] = []
  const N_MOON = 512
  for (let i = 0; i < N_MOON; i++) {
    const m = moonGeocentric(EPOCH_JD + (i / N_MOON) * 27.321661)
    mp.push((earth[0] * unit + m[0]) / unit, (earth[1] * unit + m[1]) / unit, (earth[2] * unit + m[2]) / unit)
  }
  const mg = new BufferGeometry()
  mg.setAttribute('position', new BufferAttribute(new Float32Array(mp), 3))
  const moonLine = new LineLoop(mg, lineMat([0.34, 0.36, 0.4]))
  moonLine.renderOrder = 10
  g.add(moonLine)

  // The dust, the heliosheath and the Oort cloud: one volume, drawn first (dust.ts).
  const dust = dustPass()
  g.add(dust.mesh)
  const AU = 1.495978707e11

  const radii = orbitRadii(ctx.graph)
  const update = (d: FrameDraw, fc: FrameContext) => {
    const { eye, viewToNode } = eyeInNode(d)
    const w = solarSystemWeights(fc, [eye[0] * unit, eye[1] * unit, eye[2] * unit], radii, node.radiusM, node.hole?.radiusM ?? 0)
    ;(moonLine.material as ShaderMaterial).uniforms.uGain.value = w.moonOrbit
    const tanY = Math.tan(fc.vp.fovY / 2)
    // The volume merges into the star field as the Oort cloud shrinks below a few px (weights.ts rule).
    const oortPx = (focalLengthPx(fc.vp) * 1e5 * AU) / Math.max(fc.distOf('sun') * fc.view.U, 1)
    dust.update([(eye[0] * unit) / AU, (eye[1] * unit) / AU, (eye[2] * unit) / AU], viewToNode, tanY * (fc.vp.width / fc.vp.height), tanY, w.dust * mergeWeight(oortPx))
    for (let i = 0; i < orbits.length; i++) {
      ;(orbits[i].line.material as ShaderMaterial).uniforms.uGain.value = w.orbits[i]
      // Orbit 0 is the Earth's; dots are [planets…, earth], orbits are [earth, planets…].
      if (i > 0) dGain[i - 1] = w.orbits[i]
    }
    dGain[PLANETS.length] = w.earthDot
    gainAttr.needsUpdate = true
    ;(outer.material as ShaderMaterial).uniforms.uGain.value = w.outer
    if (inner) (inner.material as ShaderMaterial).uniforms.uGain.value = w.inner
  }
  return {
    object: g,
    update,
    dispose: () => {
      for (const o of orbits) {
        o.line.geometry.dispose()
        ;(o.line.material as ShaderMaterial).dispose()
      }
      dg.dispose()
      dm.dispose()
      mg.dispose()
      ;(moonLine.material as ShaderMaterial).dispose()
      dust.dispose()
      ;(outer.material as ShaderMaterial).dispose()
      if (inner) (inner.material as ShaderMaterial).dispose()
    },
  }
}
