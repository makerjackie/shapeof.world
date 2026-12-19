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
import { PLANETS, planetHeliocentric, planetOrbit } from '../../engine/ephemeris'
import { convertPoint } from '../../engine/relative'
import { getNode } from '../../engine/scale-graph'
import { EPOCH_JD } from '../../engine/sun'
import { focalLengthPx } from '../../engine/visibility'
import { FRAG_END, FRAG_HEAD, FRAG_START, VERT_HEAD, VERT_TAIL, worldMaterial } from '../shaders'
import { limbRing } from '../solar'
import type { FrameContext, VisualContext, VisualFactory } from '../visual-types'
import { ringWeight, smoothstep } from '../weights'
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

  const update = (d: FrameDraw, fc: FrameContext) => {
    const f = focalLengthPx(fc.vp)
    const dSunM = fc.distOf('sun') * fc.view.U
    const earthR = fc.pxOf('earth')
    const { eye } = eyeInNode(d)
    const rho = Math.hypot(eye[0], eye[1]) * unit
    const zE = eye[2] * unit
    for (let i = 0; i < orbits.length; i++) {
      const o = orbits[i]
      const w = orbitWeight((f * o.a) / Math.max(dSunM, o.a), (f * o.a) / Math.max(Math.hypot(rho - o.a, zE), 1e-9), o.a / dSunM)
      ;(o.line.material as ShaderMaterial).uniforms.uGain.value = w
      // Orbit 0 is the Earth's; dots are [planets…, earth], orbits are [earth, planets…].
      if (i > 0) dGain[i - 1] = w
      else dGain[PLANETS.length] = w * (1 - smoothstep(1.5, 6, earthR))
    }
    gainAttr.needsUpdate = true
    const circle = (rM: number) => {
      const d = dSunM
      return d > rM ? (f * rM) / Math.sqrt(d * d - rM * rM) : 0
    }
    ;(outer.material as ShaderMaterial).uniforms.uGain.value = 0.8 * ringWeight(circle(node.radiusM))
    if (inner && node.hole) (inner.material as ShaderMaterial).uniforms.uGain.value = 0.8 * ringWeight(circle(node.hole.radiusM))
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
      ;(outer.material as ShaderMaterial).dispose()
      if (inner) (inner.material as ShaderMaterial).dispose()
    },
  }
}
