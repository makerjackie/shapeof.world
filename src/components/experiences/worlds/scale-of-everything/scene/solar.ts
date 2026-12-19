/**
 * The Sun, the Earth, the Moon, α Cen A and the heliosphere hint.
 *
 * Spheres are authored in their node's units with the poles on +z (the scale graph's
 * frames are z-up). Limb rings are thin camera-facing silhouette circles built in the
 * vertex shader from the node origin and k = |column 0| of the model-view matrix: one-pixel
 * lines show jitter best.
 */
import { BufferAttribute, BufferGeometry, Group, LineLoop, Mesh, SphereGeometry, Vector3 } from 'three'
import type { FrameDraw } from '../engine/frame'
import { mat3MulVec } from '../engine/math'
import { relativePlacement } from '../engine/relative'
import { getNode } from '../engine/scale-graph'
import { pointSprite } from './cosmos'
import { FRAG_END, FRAG_HEAD, FRAG_START, LIT_VERT, VERT_HEAD, VERT_TAIL, worldMaterial } from './shaders'
import type { VisualContext, VisualFactory } from './visual-types'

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
void main() {
  ${FRAG_START}
  gl_FragColor = vec4(uColor, 1.0);
  ${FRAG_END}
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
    uniforms: { uRadius: { value: radiusNodeUnits }, uColor: { value: new Vector3(...rgb) } },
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
  if (draw.rep === 'point') return pointSprite(ctx, [1.6, 1.4, 1.1], 3.2)
  const node = getNode(ctx.graph, draw.id)
  const r = node.radiusM / node.unitM
  const g = new Group()
  const m = worldMaterial({ vertexShader: LIT_VERT, fragmentShader: SUN_FRAG })
  g.add(new Mesh(zUpSphere(r, 96, 48), m))
  g.add(limbRing(r * 1.002, [0.95, 0.85, 0.7]))
  return { object: g, dispose: () => m.dispose() }
}

export const starVisual: VisualFactory = (draw: FrameDraw, ctx: VisualContext) => {
  if (draw.rep === 'point') return pointSprite(ctx, [1.3, 1.2, 1.0], 3)
  const node = getNode(ctx.graph, draw.id)
  const m = worldMaterial({ vertexShader: LIT_VERT, fragmentShader: SUN_FRAG })
  const mesh = new Mesh(zUpSphere(node.radiusM / node.unitM, 64, 32), m)
  return { object: mesh, dispose: () => m.dispose() }
}

// ---- Earth: lat/long checker; the ground patch footprint is cut out (the patch draws it) ----
const EARTH_FRAG = /* glsl */ `
${FRAG_HEAD}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
uniform vec3 uUp;
uniform vec3 uEast;
uniform vec3 uNorth;
uniform float uPatchHalf;
uniform float uBigmesh;
uniform vec3 uColA;
uniform vec3 uColB;
float gridLine(float deg, float stepDeg, float fw) {
  float d = abs(fract(deg / stepDeg + 0.5) - 0.5) * stepDeg;
  return 1.0 - smoothstep(0.5, 1.3, d / max(fw, 1e-6));
}
void main() {
  ${FRAG_START}
  if (uBigmesh < 0.5 && dot(vObjPos, uUp) > 0.0 && abs(dot(vObjPos, uEast)) < uPatchHalf && abs(dot(vObjPos, uNorth)) < uPatchHalf) discard;
  vec3 p = normalize(vObjPos);
  float lat = degrees(asin(clamp(p.z, -1.0, 1.0)));
  float lon = degrees(atan(p.y, p.x));
  float cell = mod(floor(lat / 15.0) + floor(lon / 15.0), 2.0);
  vec3 albedo = mix(uColA, uColB, cell);
  vec3 n = normalize(vViewNormal);
  vec3 col = sunShade(albedo, n, 0.02, 0.025);
  float fwLat = fwidth(lat);
  float fwLon = fwidth(lon) * max(0.05, cos(radians(lat)));
  float lines = max(gridLine(lat, 15.0, fwLat), gridLine(lon * max(0.05, cos(radians(lat))), 15.0 * max(0.05, cos(radians(lat))), fwLon));
  float eq = gridLine(lat, 180.0, fwLat);
  col = mix(col, vec3(0.75, 0.72, 0.66), 0.35 * lines + 0.35 * eq);
  gl_FragColor = vec4(col, 1.0);
  ${FRAG_END}
}
`

/** Checker colours (linear). The ground patch uses the colour of the cell it sits in. */
export const EARTH_COL_A: [number, number, number] = [0.045, 0.075, 0.1]
export const EARTH_COL_B: [number, number, number] = [0.13, 0.12, 0.075]

export function earthCellColour(latDeg: number, lonDeg: number): [number, number, number] {
  const cell = (((Math.floor(latDeg / 15) + Math.floor(lonDeg / 15)) % 2) + 2) % 2
  return cell ? EARTH_COL_B : EARTH_COL_A
}

export const earthVisualFactory = (bigmesh: { value: number }): VisualFactory => (draw: FrameDraw, ctx: VisualContext) => {
  const node = getNode(ctx.graph, draw.id)
  const r = node.radiusM / node.unitM
  if (draw.rep === 'point') return pointSprite(ctx, [0.25, 0.3, 0.35], 1.8)
  const ground = getNode(ctx.graph, 'ground')
  // Ground frame axes in Earth axes (doubles): columns of the ground→earth rotation.
  const pl = relativePlacement(ctx.graph, 'earth', 'ground')
  const east = mat3MulVec(pl.rot, [1, 0, 0])
  const north = mat3MulVec(pl.rot, [0, 1, 0])
  const up = mat3MulVec(pl.rot, [0, 0, 1])
  const half = ground.radiusM / Math.SQRT2 / node.unitM
  const m = worldMaterial({
    vertexShader: LIT_VERT,
    fragmentShader: EARTH_FRAG,
    uniforms: {
      uUp: { value: new Vector3(...up) },
      uEast: { value: new Vector3(...east) },
      uNorth: { value: new Vector3(...north) },
      uPatchHalf: { value: half },
      uBigmesh: bigmesh,
      uColA: { value: new Vector3(...EARTH_COL_A) },
      uColB: { value: new Vector3(...EARTH_COL_B) },
    },
  })
  const g = new Group()
  g.add(new Mesh(zUpSphere(r, 256, 128), m))
  g.add(limbRing(r * 1.0005, [0.55, 0.62, 0.7]))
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
export const heliosphereVisual: VisualFactory = (draw: FrameDraw, ctx: VisualContext) => {
  const node = getNode(ctx.graph, draw.id)
  const g = new Group()
  g.add(limbRing(node.radiusM / node.unitM, [0.42, 0.5, 0.6]))
  if (node.hole) g.add(limbRing(node.hole.radiusM / node.unitM, [0.22, 0.27, 0.32]))
  return { object: g }
}
