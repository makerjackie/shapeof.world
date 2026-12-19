/**
 * The ground patch (quadtree tiles) and the 1.7 m person stand-in.
 *
 * Ground: every tile has its own origin (the engine's sub-frame) and is drawn from a grid
 * in tile-local node units. Procedural detail and the decade rings are computed from
 * `uTileOffM` (tile centre minus the person, metres, doubles on the CPU) plus the tile-local
 * vertex, so fine octaves only ever see small numbers near the person. Each octave is
 * weighted by its projected size: below ~1.5 px it merges into the average colour, which is
 * exactly the Earth's checker colour for this cell — the Earth → patch handover is the same
 * colour at the same place, not a dissolve.
 */
import { BufferGeometry, CapsuleGeometry, Group, Mesh, PlaneGeometry, SphereGeometry, CylinderGeometry, Vector2, Vector3, Quaternion, Matrix4 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { FrameDraw } from '../engine/frame'
import { getNode } from '../engine/scale-graph'
import { GROUND_LAT_DEG, GROUND_LON_DEG } from '../engine/spike-graph'
import { earthCellColour } from './solar'
import { FRAG_END, FRAG_HEAD, FRAG_START, LIT_VERT, worldMaterial } from './shaders'
import type { VisualContext, VisualFactory } from './visual-types'

const GROUND_FRAG = /* glsl */ `
${FRAG_HEAD}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
uniform vec2 uTileOffM;
uniform float uUnitM;
uniform vec3 uBase;
uniform float uRings;
uniform float uPatchHalfM;
float octave(vec2 p, float size, float amp, float fw) {
  // Each octave turned and shifted by its own amount so the value-noise grids never line up.
  float a = fract(size * 0.6180339) * 6.2831853;
  vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * (p / size) + vec2(17.3, 5.1) * fract(size * 0.137);
  return (vnoise(q) - 0.5) * amp * detailWeight(size, fw);
}
void main() {
  ${FRAG_START}
  vec2 pM = uTileOffM + vObjPos.xy * uUnitM;
  float fw = max(length(fwidth(pM)), 1e-9);
  // Field mosaic → plots → patches → tufts → blades (all zero-mean).
  float v = octave(pM, 2300.0, 0.55, fw) + octave(pM, 310.0, 0.45, fw) + octave(pM, 41.0, 0.35, fw)
          + octave(pM, 5.7, 0.3, fw) + octave(pM, 0.8, 0.3, fw) + octave(pM, 0.11, 0.35, fw) + octave(pM, 0.016, 0.35, fw);
  float g = octave(pM + 71.0, 900.0, 0.8, fw) + octave(pM - 13.0, 120.0, 0.6, fw) + octave(pM + 3.1, 1.9, 0.5, fw);
  // Toward the patch edge the texture settles to the Earth's flat cell colour (a spatial blend,
  // the same at every scale), so the patch outline never shows from orbit.
  float edge = 1.0 - smoothstep(0.45, 0.95, max(abs(pM.x), abs(pM.y)) / uPatchHalfM);
  v *= edge;
  g *= edge;
  vec3 tint = vec3(1.0 - 0.25 * g, 1.0 + 0.35 * g, 1.0 - 0.4 * g);
  vec3 albedo = uBase * tint * (1.0 + v);
  vec3 col = sunShade(albedo, normalize(vViewNormal), 0.02, 0.025);
  // Decade rings around the person: 1 m … 10 km. Thin (≈1 px) and high contrast.
  float d = length(pM);
  float ring = 0.0;
  for (int i = 0; i < 5; i++) {
    float r = pow(10.0, float(i));
    float a = (1.0 - smoothstep(0.5, 1.3, abs(d - r) / fw)) * smoothstep(6.0, 14.0, r / fw);
    ring = max(ring, a);
  }
  col = mix(col, vec3(0.92, 0.88, 0.8), 0.7 * ring * uRings);
  gl_FragColor = vec4(col, 1.0);
  ${FRAG_END}
}
`

const tileGeometry = new Map<number, PlaneGeometry>()
function tileGeom(half: number): PlaneGeometry {
  let g = tileGeometry.get(half)
  if (!g) tileGeometry.set(half, (g = new PlaneGeometry(2 * half, 2 * half, 24, 24)))
  return g
}

export interface RingsFlag {
  value: number
}

export function groundVisualFactory(rings: RingsFlag): VisualFactory {
  return (draw: FrameDraw, ctx: VisualContext) => {
    const node = getNode(ctx.graph, draw.id)
    const person = getNode(ctx.graph, 'person')
    const half = draw.tile ? draw.tile.half : node.radiusM / node.unitM / Math.SQRT2
    const centre = draw.tile ? draw.tile.centre : [0, 0, 0]
    const off = new Vector2((centre[0] - person.offset[0]) * node.unitM, (centre[1] - person.offset[1]) * node.unitM)
    const m = worldMaterial({
      vertexShader: LIT_VERT,
      fragmentShader: GROUND_FRAG,
      uniforms: {
        uTileOffM: { value: off },
        uUnitM: { value: node.unitM },
        uBase: { value: new Vector3(...earthCellColour(GROUND_LAT_DEG, GROUND_LON_DEG)) },
        uRings: rings,
        uPatchHalfM: { value: node.radiusM / Math.SQRT2 },
      },
    })
    const mesh = new Mesh(tileGeom(half), m)
    return { object: mesh, dispose: () => m.dispose() }
  }
}

// ---- Person (unit 1 m, z up, origin at the body centre 0.85 m above the ground) ----

const CLOTH_FRAG = /* glsl */ `
${FRAG_HEAD}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
uniform vec3 uAlbedo;
uniform float uWeave;
void main() {
  ${FRAG_START}
  float fw = max(length(fwidth(vObjPos)), 1e-9);
  float w = (vnoise(vObjPos.xy * 900.0 + vObjPos.z * 700.0) - 0.5) * uWeave * detailWeight(0.0011, fw);
  float f = (vnoise(vObjPos.yz * 60.0 + vObjPos.x * 40.0) - 0.5) * 0.12 * detailWeight(0.017, fw);
  vec3 albedo = uAlbedo * (1.0 + w + f);
  vec3 n = normalize(vViewNormal);
  gl_FragColor = vec4(sunShade(albedo, n, 0.35, 0.08), 1.0);
  ${FRAG_END}
}
`

function capsule(a: [number, number, number], b: [number, number, number], r: number): BufferGeometry {
  const A = new Vector3(...a)
  const B = new Vector3(...b)
  const len = A.distanceTo(B)
  const g = new CapsuleGeometry(r, len, 6, 16)
  const dir = B.clone().sub(A).normalize()
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir)
  g.applyMatrix4(new Matrix4().makeRotationFromQuaternion(q))
  const mid = A.clone().add(B).multiplyScalar(0.5)
  g.translate(mid.x, mid.y, mid.z)
  return g
}

function ellipsoid(c: [number, number, number], r: [number, number, number]): BufferGeometry {
  const g = new SphereGeometry(1, 32, 20)
  g.scale(r[0], r[1], r[2])
  g.translate(c[0], c[1], c[2])
  return g
}

function stripUvs(g: BufferGeometry): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g
  for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal') out.deleteAttribute(k)
  return out
}

function merge(parts: BufferGeometry[]): BufferGeometry {
  return mergeGeometries(parts.map(stripUvs), false)!
}

export interface PersonParams {
  /** Wrist of the reaching arm in person units (from the hand node's placement). */
  wrist: [number, number, number]
}

/**
 * A plain figure in a straw sun hat, seen from above: hat, shoulders, one arm reaching to
 * the hand node (the hand itself is that node's own mesh), the other hanging. 示意.
 */
export function personVisualFactory(p: PersonParams): VisualFactory {
  let cache: { skin: BufferGeometry; shirt: BufferGeometry; trousers: BufferGeometry; hat: BufferGeometry } | null = null
  return () => {
    if (!cache) {
      const Z = -0.85 // ground in person units
      const z = (h: number) => Z + h
      const shirt = merge([
        ellipsoid([0, 0, z(1.2)], [0.12, 0.19, 0.27]),
        capsule([0, 0.17, z(1.4)], [0, -0.17, z(1.4)], 0.07),
        capsule([0, 0.19, z(1.42)], [0.1, 0.2, z(1.1)], 0.048),
        capsule([0, -0.19, z(1.42)], [0.02, -0.235, z(1.13)], 0.048),
      ])
      const skin = merge([
        capsule([0.1, 0.2, z(1.1)], p.wrist.map((v, i) => (i === 2 ? v : v)) as [number, number, number], 0.036),
        capsule([0.02, -0.235, z(1.13)], [0.06, -0.25, z(0.88)], 0.036),
        ellipsoid([0.075, -0.255, z(0.8)], [0.045, 0.03, 0.075]),
        capsule([0, 0, z(1.47)], [0, 0, z(1.55)], 0.055),
        ellipsoid([0.01, 0, z(1.6)], [0.1, 0.085, 0.115]),
      ])
      const trousers = merge([
        ellipsoid([0, 0, z(0.92)], [0.12, 0.17, 0.13]),
        capsule([0, 0.085, z(0.9)], [0.02, 0.1, z(0.12)], 0.07),
        capsule([0, -0.085, z(0.9)], [0.02, -0.1, z(0.12)], 0.07),
        ellipsoid([0.06, 0.1, z(0.04)], [0.13, 0.05, 0.04]),
        ellipsoid([0.06, -0.1, z(0.04)], [0.13, 0.05, 0.04]),
      ])
      const brim = new CylinderGeometry(0.17, 0.18, 0.012, 64, 1)
      brim.rotateX(Math.PI / 2)
      brim.translate(0.01, 0, z(1.67))
      const crown = ellipsoid([0.01, 0, z(1.7)], [0.105, 0.1, 0.075])
      const hat = merge([brim, crown])
      cache = { skin, shirt, trousers, hat }
    }
    const mat = (rgb: [number, number, number], weave: number) =>
      worldMaterial({ vertexShader: LIT_VERT, fragmentShader: CLOTH_FRAG, uniforms: { uAlbedo: { value: new Vector3(...rgb) }, uWeave: { value: weave } } })
    const mats = [mat([0.42, 0.24, 0.17], 0.05), mat([0.5, 0.48, 0.42], 0.25), mat([0.06, 0.07, 0.09], 0.2), mat([0.5, 0.38, 0.18], 0.6)]
    const g = new Group()
    g.add(new Mesh(cache.skin, mats[0]), new Mesh(cache.shirt, mats[1]), new Mesh(cache.trousers, mats[2]), new Mesh(cache.hat, mats[3]))
    return { object: g, dispose: () => mats.forEach((m) => m.dispose()) }
  }
}
