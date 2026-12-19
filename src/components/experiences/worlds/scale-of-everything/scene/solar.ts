/**
 * The Sun and α Cen A, the limb ring, and the Earth-frame uniforms of the shared surface function
 * (the Earth, the Moon and the solar system are scene/cosmic/).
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
