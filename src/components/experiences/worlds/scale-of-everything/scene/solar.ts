/**
 * The Sun, the Earth, the Moon, α Cen A and the heliosphere hint.
 *
 * Spheres are authored in their node's units with the poles on +z (the scale graph's
 * frames are z-up). Limb rings are thin camera-facing silhouette circles built in the
 * vertex shader from the node origin and k = |column 0| of the model-view matrix: one-pixel
 * lines show jitter best.
 */
import { BufferAttribute, BufferGeometry, Group, LineLoop, Mesh, Points, SphereGeometry, Vector2, Vector3, type ShaderMaterial } from 'three'
import type { FrameDraw } from '../engine/frame'
import { mat3MulVec } from '../engine/math'
import { convertPoint, relativePlacement } from '../engine/relative'
import { getNode, type ScaleGraph } from '../engine/scale-graph'
import { pointSprite } from './cosmos'
import { EARTH_GLSL } from './earth-glsl'
import { earthImageryUniforms } from './cosmic/earth-imagery'
import { FRAG_END, FRAG_HEAD, FRAG_START, LIT_VERT, pointMaterial, VERT_HEAD, VERT_TAIL, worldMaterial } from './shaders'
import type { FrameContext, VisualContext, VisualFactory } from './visual-types'
import { heliosphereWeights } from './weights'

const sphereCache = new Map<string, SphereGeometry>()
function zUpSphere(radius: number, w: number, h: number): SphereGeometry {
  const key = `${radius}/${w}/${h}`
  let g = sphereCache.get(key)
  if (!g) {
    g = new SphereGeometry(radius, w, h)
    g.rotateX(Math.PI / 2)
    sphereCache.set(key, g)
  }
  return g
}

// ---- Limb ring (silhouette circle of a sphere of radius uRadius node units) ----
const RING_VERT = /* glsl */ `
${VERT_HEAD}
attribute float aAngle;
uniform float uRadius;
void main() {
  vec3 c = (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float k = length(modelViewMatrix[0].xyz);
  float R = uRadius * k;
  float d = length(c);
  vec3 w = c / d;
  vec3 up = abs(w.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 u = normalize(cross(up, w));
  vec3 v = cross(w, u);
  float q = clamp(R / d, 0.0, 0.999);
  vec3 centre = c * (1.0 - q * q);
  float rho = R * sqrt(1.0 - q * q);
  vec4 mvPosition = vec4(centre + rho * (cos(aAngle) * u + sin(aAngle) * v), 1.0);
  gl_Position = projectionMatrix * mvPosition;
  // Eye inside the sphere: no silhouette (push the line outside the clip volume).
  if (d <= R * 1.0005) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
  ${VERT_TAIL}
}
`
const RING_FRAG = /* glsl */ `
${FRAG_HEAD}
uniform vec3 uColor;
uniform float uGain;
void main() {
  ${FRAG_START}
  gl_FragColor = vec4(uColor, 1.0);
  ${FRAG_END}
  gl_FragColor.a = uGain;
}
`
let ringGeometry: BufferGeometry | null = null
export function limbRing(radiusNodeUnits: number, rgb: [number, number, number]): LineLoop {
  if (!ringGeometry) {
    const n = 256
    const a = new Float32Array(n)
    for (let i = 0; i < n; i++) a[i] = (i / n) * Math.PI * 2
    ringGeometry = new BufferGeometry()
    ringGeometry.setAttribute('aAngle', new BufferAttribute(a, 1))
    // Dummy positions so three knows the vertex count.
    ringGeometry.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3))
  }
  const m = worldMaterial({
    vertexShader: RING_VERT,
    fragmentShader: RING_FRAG,
    uniforms: { uRadius: { value: radiusNodeUnits }, uColor: { value: new Vector3(...rgb) }, uGain: { value: 1 } },
    transparent: true,
    depthWrite: false,
  })
  const l = new LineLoop(ringGeometry, m)
  l.renderOrder = 10
  return l
}

// ---- Sun ----
const SUN_FRAG = /* glsl */ `
${FRAG_HEAD}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
void main() {
  ${FRAG_START}
  vec3 n = normalize(vViewNormal);
  float mu = clamp(dot(n, normalize(-vViewPos)), 0.0, 1.0);
  // Eddington limb darkening, I(mu)/I(1) = 0.4 + 0.6·mu.
  float limb = 0.4 + 0.6 * mu;
  vec3 p = normalize(vObjPos);
  float gran = 0.94 + 0.06 * vnoise(p.xy * 90.0 + p.z * 37.0);
  gl_FragColor = vec4(vec3(1.0, 0.86, 0.66) * 3.0 * limb * gran, 1.0);
  ${FRAG_END}
}
`

export const sunVisual: VisualFactory = (draw: FrameDraw, ctx: VisualContext) => {
  if (draw.rep === 'point') return pointSprite(ctx, [2.2, 1.7, 1.1], 7, 'sun')
  const node = getNode(ctx.graph, draw.id)
  const r = node.radiusM / node.unitM
  const g = new Group()
  const m = worldMaterial({ vertexShader: LIT_VERT, fragmentShader: SUN_FRAG })
  g.add(new Mesh(zUpSphere(r, 96, 48), m))
  g.add(limbRing(r * 1.002, [0.95, 0.85, 0.7]))
  return { object: g, dispose: () => m.dispose() }
}

export const starVisual: VisualFactory = (draw: FrameDraw, ctx: VisualContext) => {
  if (draw.rep === 'point') return pointSprite(ctx, [1.3, 1.2, 1.0], 3, draw.id)
  const node = getNode(ctx.graph, draw.id)
  const m = worldMaterial({ vertexShader: LIT_VERT, fragmentShader: SUN_FRAG })
  const mesh = new Mesh(zUpSphere(node.radiusM / node.unitM, 64, 32), m)
  return { object: mesh, dispose: () => m.dispose() }
}

// ---- Earth: the shared surface function (earth-glsl.ts); the ground patch footprint is cut out ----
const EARTH_FRAG = /* glsl */ `
${FRAG_HEAD}
${EARTH_GLSL}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
uniform float uPatchHalf;
uniform float uBigmesh;
uniform float uUnitM;
uniform float uRadius;
void main() {
  ${FRAG_START}
  // Patch footprint (98 %: the sphere runs a little under the patch edge, same colour there).
  vec3 rel = vObjPos - uHome * uRadius;
  if (uBigmesh < 0.5 && dot(vObjPos, uHome) > 0.0 && abs(dot(rel, uHomeEast)) < 0.98 * uPatchHalf && abs(dot(rel, uHomeNorth)) < 0.98 * uPatchHalf) discard;
  vec3 dir = normalize(vObjPos);
  vec4 base = earthAlbedo(dir);
  // Tangent-plane metres around HOME, relative to the person (as on the ground patch).
  vec2 pM = vec2(dot(rel, uHomeEast), dot(rel, uHomeNorth)) * uUnitM - uPersonM;
  float fw = max(length(fwidth(pM)), 1e-9);
  float near = smoothstep(0.2, 0.6, dot(dir, uHome));
  vec3 albedo = groundAlbedo(base, groundDetail(pM, fw) * near);
  gl_FragColor = vec4(sunShade(albedo, normalize(vViewNormal), 0.02, 0.025), 1.0);
  ${FRAG_END}
}
`

/** Uniforms of the shared surface function: HOME frame in Earth axes, the person in ground metres. */
export function earthFrameUniforms(graph: ScaleGraph) {
  const pl = relativePlacement(graph, 'earth', 'ground')
  const person = getNode(graph, 'person')
  const ground = getNode(graph, 'ground')
  return {
    // NASA imagery shared by the sphere and the ground patch (scene/cosmic/earth-imagery.ts).
    ...earthImageryUniforms(),
    uHome: { value: new Vector3(...mat3MulVec(pl.rot, [0, 0, 1])) },
    uHomeEast: { value: new Vector3(...mat3MulVec(pl.rot, [1, 0, 0])) },
    uHomeNorth: { value: new Vector3(...mat3MulVec(pl.rot, [0, 1, 0])) },
    uPersonM: { value: new Vector2(person.offset[0] * ground.unitM, person.offset[1] * ground.unitM) },
  }
}

export const earthVisualFactory = (bigmesh: { value: number }): VisualFactory => (draw: FrameDraw, ctx: VisualContext) => {
  const node = getNode(ctx.graph, draw.id)
  const r = node.radiusM / node.unitM
  if (draw.rep === 'point') return pointSprite(ctx, [0.25, 0.3, 0.35], 1.8)
  const ground = getNode(ctx.graph, 'ground')
  const half = ground.radiusM / Math.SQRT2 / node.unitM
  const m = worldMaterial({
    vertexShader: LIT_VERT,
    fragmentShader: EARTH_FRAG,
    uniforms: {
      ...earthFrameUniforms(ctx.graph),
      uPatchHalf: { value: half },
      uBigmesh: bigmesh,
      uUnitM: { value: node.unitM },
      uRadius: { value: r },
    },
  })
  const g = new Group()
  g.add(new Mesh(zUpSphere(r, 384, 192), m))
  g.add(limbRing(r * 1.0005, [0.4, 0.48, 0.58]))
  return { object: g, dispose: () => m.dispose() }
}

const MOON_FRAG = /* glsl */ `
${FRAG_HEAD}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
void main() {
  ${FRAG_START}
  vec3 p = normalize(vObjPos);
  float maria = smoothstep(0.45, 0.7, vnoise(p.xy * 3.0 + p.z * 2.0));
  vec3 albedo = mix(vec3(0.16), vec3(0.09), maria);
  gl_FragColor = vec4(sunShade(albedo, normalize(vViewNormal), 0.0, 0.004), 1.0);
  ${FRAG_END}
}
`

export const moonVisual: VisualFactory = (draw: FrameDraw, ctx: VisualContext) => {
  if (draw.rep === 'point') return pointSprite(ctx, [0.5, 0.5, 0.48], 2)
  const node = getNode(ctx.graph, draw.id)
  const r = node.radiusM / node.unitM
  const m = worldMaterial({ vertexShader: LIT_VERT, fragmentShader: MOON_FRAG })
  const g = new Group()
  g.add(new Mesh(zUpSphere(r, 96, 48), m))
  g.add(limbRing(r * 1.001, [0.5, 0.5, 0.5]))
  return { object: g, dispose: () => m.dispose() }
}

/** Heliosphere hint: two faint silhouette circles (heliopause, termination shock). No shell, no glow. */
const ORBIT_VERT = /* glsl */ `
${VERT_HEAD}
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  ${VERT_TAIL}
}
`

/**
 * The Earth's orbit (a circle in the ecliptic, the heliosphere frame's xy plane, through the
 * Earth's actual position) and a reflected-light marker at the Earth, so the decades between
 * the Earth and the Sun are not empty. The marker sits inside the Earth's sphere, so once the
 * Earth is drawn as a mesh the depth test hides it.
 */
function earthOrbit(ctx: VisualContext, frameId: string): Group {
  const sun = convertPoint(ctx.graph, [0, 0, 0], 'sun', frameId)
  const earth = convertPoint(ctx.graph, [0, 0, 0], 'earth', frameId)
  const r = Math.hypot(earth[0] - sun[0], earth[1] - sun[1])
  const a0 = Math.atan2(earth[1] - sun[1], earth[0] - sun[0])
  const n = 1024
  const pos = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * Math.PI * 2
    pos.set([sun[0] + r * Math.cos(a), sun[1] + r * Math.sin(a), earth[2]], i * 3)
  }
  const lg = new BufferGeometry()
  lg.setAttribute('position', new BufferAttribute(pos, 3))
  const lm = worldMaterial({ vertexShader: ORBIT_VERT, fragmentShader: RING_FRAG, uniforms: { uColor: { value: new Vector3(0.3, 0.36, 0.42) }, uGain: { value: 1 } }, transparent: true, depthWrite: false })
  const pg = new BufferGeometry()
  pg.setAttribute('position', new BufferAttribute(new Float32Array(earth), 3))
  pg.setAttribute('aColor', new BufferAttribute(new Float32Array([0.45, 0.62, 0.85]), 3))
  pg.setAttribute('aSize', new BufferAttribute(new Float32Array([4]), 1))
  const g = new Group()
  g.add(new LineLoop(lg, lm), new Points(pg, pointMaterial(ctx.pxScale)))
  return g
}

export const heliosphereVisual: VisualFactory = (draw: FrameDraw, ctx: VisualContext) => {
  const node = getNode(ctx.graph, draw.id)
  const g = new Group()
  const outer = limbRing(node.radiusM / node.unitM, [0.42, 0.5, 0.6])
  const inner = node.hole ? limbRing(node.hole.radiusM / node.unitM, [0.22, 0.27, 0.32]) : null
  g.add(outer)
  if (inner) g.add(inner)
  const orbit = earthOrbit(ctx, draw.id)
  g.add(orbit)
  const [line, marker] = orbit.children as [LineLoop, Points]
  // Every line here is schematic: its weight follows its projected size (weights.ts), never an s band.
  const update = (_d: FrameDraw, fc: FrameContext) => {
    const w = heliosphereWeights(fc, node.radiusM, node.hole?.radiusM ?? 0)
    ;(outer.material as ShaderMaterial).uniforms.uGain.value = w.outer
    if (inner) (inner.material as ShaderMaterial).uniforms.uGain.value = w.inner
    ;(line.material as ShaderMaterial).uniforms.uGain.value = w.line
    ;(marker.material as ShaderMaterial).uniforms.uGain.value = w.marker
  }
  return {
    object: g,
    update,
    dispose: () =>
      orbit.traverse((o) => {
        if (o instanceof LineLoop || o instanceof Points) {
          o.geometry.dispose()
          ;(o.material as { dispose(): void }).dispose()
        }
      }),
  }
}
