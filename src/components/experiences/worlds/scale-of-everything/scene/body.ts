/**
 * The ground patch (quadtree tiles) and the 1.7 m person stand-in.
 *
 * Ground: every tile has its own origin (the engine's sub-frame) and is drawn from a grid
 * in tile-local node units. Procedural detail and the decade rings are computed from
 * `uTileOffM` (tile centre minus the person, metres, doubles on the CPU) plus the tile-local
 * vertex, so fine octaves only ever see small numbers near the person. The surface function
 * is the Earth's own (earth-glsl.ts): same average colour, same octaves at the same place,
 * so the Earth → patch handover shows neither an outline nor a texture island.
 */
import { BufferAttribute, BufferGeometry, CapsuleGeometry, Group, Mesh, PlaneGeometry, SphereGeometry, CylinderGeometry, Vector2, Vector3, Quaternion, Matrix4 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { FrameDraw } from '../engine/frame'
import { getNode } from '../engine/scale-graph'
import { R_EARTH_M } from '../engine/spike-graph'
import { sphereDrop } from '../engine/visibility'
import { EARTH_GLSL } from './earth-glsl'
import { earthFrameUniforms } from './solar'
import { FRAG_END, FRAG_HEAD, FRAG_START, LIT_VERT, worldMaterial } from './shaders'
import type { VisualContext, VisualFactory } from './visual-types'

const GROUND_FRAG = /* glsl */ `
${FRAG_HEAD}
${EARTH_GLSL}
varying vec3 vViewPos;
varying vec3 vViewNormal;
varying vec3 vObjPos;
uniform vec2 uTileOffM;
uniform float uUnitM;
uniform float uRings;
uniform float uEarthRadiusM;
void main() {
  ${FRAG_START}
  vec2 pM = uTileOffM + vObjPos.xy * uUnitM;
  float fw = max(length(fwidth(pM)), 1e-9);
  // The Earth's average colour at this point's direction (low frequency: float precision is ample).
  vec2 g = pM + uPersonM;
  vec3 dir = normalize(uHome * uEarthRadiusM + uHomeEast * g.x + uHomeNorth * g.y);
  vec3 albedo = groundAlbedo(earthAlbedoEnu(dir, g), groundDetail(pM, fw));
  // Same light and air as the Earth sphere (scene/cosmic/earth-imagery.ts).
  vec3 col = eiSurfaceLight(albedo, normalize(vViewNormal), uSunDir);
  // Decade rings around the person: 1 m … 10 km. Thin (≈1 px) and high contrast.
  float d = length(pM);
  float ring = 0.0;
  for (int i = 0; i < 5; i++) {
    float r = pow(10.0, float(i));
    float a = (1.0 - smoothstep(0.5, 1.3, abs(d - r) / fw)) * smoothstep(6.0, 14.0, r / fw);
    ring = max(ring, a);
  }
  col = mix(col, vec3(0.92, 0.88, 0.8), 0.7 * ring * uRings);
  col = eiAerial(col, vViewPos, uSunDir, EI_SUN_E);
  gl_FragColor = vec4(col, 1.0);
  ${FRAG_END}
}
`

const TILE_SEGMENTS = 24

/**
 * One tile on the sphere of radius Rn (node units) tangent at the node origin: vertices on the
 * exact sphere, computed in doubles and stored relative to the tile origin (its centre on the
 * sphere), with radial normals.
 */
function sphereTileGeometry(cx: number, cy: number, cz: number, half: number, Rn: number): BufferGeometry {
  const n = TILE_SEGMENTS + 1
  const pos = new Float32Array(n * n * 3)
  const nor = new Float32Array(n * n * 3)
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = cx - half + (2 * half * i) / TILE_SEGMENTS
      const y = cy - half + (2 * half * j) / TILE_SEGMENTS
      const z = sphereDrop(Rn, x * x + y * y)
      const k = (j * n + i) * 3
      pos[k] = x - cx
      pos[k + 1] = y - cy
      pos[k + 2] = z - cz
      const zc = z + Rn
      const l = Math.hypot(x, y, zc)
      nor[k] = x / l
      nor[k + 1] = y / l
      nor[k + 2] = zc / l
    }
  }
  const idx: number[] = []
  for (let j = 0; j < TILE_SEGMENTS; j++) {
    for (let i = 0; i < TILE_SEGMENTS; i++) {
      const a = j * n + i
      idx.push(a, a + 1, a + n + 1, a, a + n + 1, a + n)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('normal', new BufferAttribute(nor, 3))
  g.setIndex(idx)
  return g
}

const flatTiles = new Map<number, PlaneGeometry>()
function flatTile(half: number): PlaneGeometry {
  let g = flatTiles.get(half)
  if (!g) flatTiles.set(half, (g = new PlaneGeometry(2 * half, 2 * half, TILE_SEGMENTS, TILE_SEGMENTS)))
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
        ...earthFrameUniforms(ctx.graph),
        uTileOffM: { value: off },
        uUnitM: { value: node.unitM },
        uRings: rings,
        uEarthRadiusM: { value: R_EARTH_M },
      },
    })
    const Rn = node.tileSphereM ? node.tileSphereM / node.unitM : 0
    const geom = Rn ? sphereTileGeometry(centre[0], centre[1], centre[2], half, Rn) : flatTile(half)
    const mesh = new Mesh(geom, m)
    return { object: mesh, dispose: () => (m.dispose(), Rn ? geom.dispose() : undefined) }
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
