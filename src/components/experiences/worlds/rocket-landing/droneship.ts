/**
 * The droneship, as a generic landing barge: no name, no logos.
 *
 * Ship frame: origin on the deck surface at the target centre, +Y up, +Z toward the bow (east
 * in the launch frame), +X north. Deck 91 x 52 m including both wings, hull 30 m wide ([ASDS]).
 * Blast wall at the stern, the booster-securing robot parked behind it ([FAA]: a robot secures
 * the booster), four thruster housings at the hull corners ([FAA]: four thrusters). Heights,
 * the wall, masts and equipment are 示意.
 */

import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { bakeTextures } from './bake'
import { DRONESHIP } from './vehicle-spec'

const L = DRONESHIP.length
const W = DRONESHIP.deckWidth
const HW = DRONESHIP.hullWidth
const FREEBOARD = DRONESHIP.freeboard
const WALL_Z = -DRONESHIP.blastWallAft
const WALL_H = 5.6

const DECK_BAKE = /* glsl */ `
uniform vec2 sizeM;
uniform float ring;
uniform float wallZ;

float plateHeight(vec2 p) {
  // Plates 2.5 m across the beam and 10 m along the hull, butt-welded.
  vec2 g = vec2(abs(fract(p.x / 2.5) - 0.5) * 2.5, abs(fract(p.y / 10.0) - 0.5) * 10.0);
  float seam = exp(-pow((1.25 - g.x) / 0.02, 2.0)) + exp(-pow((5.0 - g.y) / 0.02, 2.0));
  return 0.002 * seam + 0.0008 * (rlFbm2(p * 0.6, 3) - 0.5);
}

void bake(vec2 uv, out vec4 c[3]) {
  vec2 p = (uv - 0.5) * sizeM; // x across, y along the hull (toward the bow)
  float r = length(p);
  vec3 steel = vec3(0.105, 0.108, 0.112) * (0.92 + 0.16 * rlFbm2(p * 0.08, 4));
  // Plate-to-plate tone and weld beads.
  vec2 plate = floor(vec2(p.x / 2.5, p.y / 10.0));
  steel *= 0.94 + 0.12 * rlHash12(plate + 17.0);
  vec2 g = vec2(abs(fract(p.x / 2.5) - 0.5) * 2.5, abs(fract(p.y / 10.0) - 0.5) * 10.0);
  float bead = smoothstep(0.035, 0.0, 1.25 - g.x) + smoothstep(0.035, 0.0, 5.0 - g.y);
  steel = mix(steel, vec3(0.16, 0.15, 0.14), bead * 0.6);
  // Rust blooms near the edges and seams.
  float edge = smoothstep(sizeM.x * 0.5 - 4.0, sizeM.x * 0.5, abs(p.x)) + smoothstep(sizeM.y * 0.5 - 4.0, sizeM.y * 0.5, abs(p.y));
  float rust = smoothstep(0.58, 0.82, rlFbm2(p * 0.35 + 3.0, 5)) * (0.25 + 0.75 * clamp(edge + bead * 0.5, 0.0, 1.0));
  steel = mix(steel, vec3(0.17, 0.085, 0.045), rust * 0.7);
  // Target: a neutral ring and a cross, worn paint. No logo.
  float paint = 0.0;
  float ringLine = smoothstep(0.32, 0.26, abs(r - ring));
  float ringInner = smoothstep(0.16, 0.11, abs(r - ring * 0.32));
  float cross = (smoothstep(0.2, 0.15, abs(p.x)) * step(abs(p.y), ring * 1.35) + smoothstep(0.2, 0.15, abs(p.y)) * step(abs(p.x), ring * 1.35));
  cross *= step(1.6, r);
  float ticks = 0.0;
  for (int i = 0; i < 4; i++) {
    float rr = ring * (0.55 + 0.25 * float(i));
    ticks += smoothstep(0.12, 0.08, abs(r - rr)) * step(abs(abs(p.x) - abs(p.y)), 0.0) * 0.0;
  }
  paint = max(max(ringLine, ringInner), cross);
  float wear = smoothstep(0.35, 0.7, rlFbm2(p * 1.3 + 9.0, 5));
  paint *= 0.35 + 0.65 * wear;
  // Edge safety stripes and a keep-clear band in front of the blast wall.
  float stripe = smoothstep(0.1, 0.06, abs(abs(p.x) - (sizeM.x * 0.5 - 0.9))) * step(abs(p.y), sizeM.y * 0.5 - 1.0);
  float band = step(abs(p.y - (wallZ + 3.0)), 0.18) * step(abs(p.x), 15.0);
  vec3 white = vec3(0.62, 0.62, 0.6);
  vec3 yellow = vec3(0.55, 0.42, 0.08);
  vec3 albedo = mix(steel, white, paint);
  albedo = mix(albedo, yellow, max(stripe, band) * (0.4 + 0.6 * wear));
  // Soot from earlier landings: dark, radial streaks around the target.
  float ang = atan(p.y, p.x);
  float rays = rlFbm2(vec2(ang * 7.0, r * 0.08), 4);
  float burn = smoothstep(17.0, 2.0, r * (0.75 + 0.5 * rays)) * smoothstep(0.25, 0.6, rlFbm2(p * 0.12 + 1.0, 4) * 0.6 + 0.4);
  albedo = mix(albedo, vec3(0.018, 0.016, 0.015), burn * 0.85);
  // Wet patches: darker and glossy, pooled in the plate dips and toward the edges.
  float wet = smoothstep(0.5, 0.68, rlFbm2(p * 0.07 + 7.0, 5) + 0.15 * edge - 0.1 * burn);
  albedo *= 1.0 - 0.38 * wet;
  float rough = mix(0.72, 0.62, paint) - 0.6 * wet + 0.12 * rust;
  // Tie-down points every 6 m.
  vec2 td = abs(fract(p / 6.0) - 0.5) * 6.0;
  float tie = smoothstep(0.14, 0.1, length(td - 3.0));
  albedo = mix(albedo, vec3(0.03), tie * step(5.0, r));

  float h0 = plateHeight(p);
  float hx = plateHeight(p + vec2(0.03, 0.0));
  float hy = plateHeight(p + vec2(0.0, 0.03));
  vec3 n = normalize(vec3(-(hx - h0) / 0.03, -(hy - h0) / 0.03, 1.0));
  c[0] = vec4(albedo, 1.0);
  c[1] = vec4(1.0, clamp(rough, 0.06, 1.0), 0.0, 1.0);
  c[2] = vec4(n * 0.5 + 0.5, 1.0);
}
`

const HULL_BAKE = /* glsl */ `
void bake(vec2 uv, out vec4 c[2]) {
  vec2 p = uv * vec2(91.0, 11.0);
  // Linear albedo: a near-black hull with dull rust runs and a green-grey waterline band.
  vec3 paint = vec3(0.022, 0.023, 0.026);
  float streak = smoothstep(0.5, 0.82, rlFbm2(vec2(p.x * 1.8, p.y * 0.18), 5));
  float rust = streak * smoothstep(0.0, 6.0, p.y);
  vec3 albedo = mix(paint, vec3(0.055, 0.03, 0.017), rust * 0.6);
  float waterline = smoothstep(3.8, 2.6, p.y);
  albedo = mix(albedo, vec3(0.02, 0.026, 0.02), waterline * 0.7);
  float panel = smoothstep(0.04, 0.0, abs(fract(p.x / 6.0) - 0.5) - 0.495);
  albedo *= 1.0 - panel * 0.25;
  c[0] = vec4(albedo, 1.0);
  c[1] = vec4(1.0, 0.7 - waterline * 0.3, 0.0, 1.0);
}
`

const WALL_BAKE = /* glsl */ `
void bake(vec2 uv, out vec4 c[2]) {
  vec2 p = uv * vec2(34.0, 5.6);
  vec3 paint = vec3(0.09, 0.093, 0.097);
  float soot = smoothstep(0.3, 0.75, rlFbm2(vec2(p.x * 0.4, p.y * 0.9), 5)) * smoothstep(5.6, 0.0, p.y);
  float streak = smoothstep(0.6, 0.85, rlFbm2(vec2(p.x * 3.0, p.y * 0.25) + 4.0, 4));
  vec3 albedo = mix(paint, vec3(0.03, 0.028, 0.026), clamp(soot * 0.9 + streak * 0.3, 0.0, 1.0));
  albedo = mix(albedo, vec3(0.2, 0.1, 0.05), smoothstep(0.7, 0.9, rlFbm2(p * 0.8 + 2.0, 4)) * 0.4);
  c[0] = vec4(albedo, 1.0);
  c[1] = vec4(1.0, 0.65 + soot * 0.2, 0.0, 1.0);
}
`

function boxUV(geometry: T.BoxGeometry, uScale: number, vScale: number) {
  const uv = geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale)
  return geometry
}

export function buildDroneship(renderer: T.WebGLRenderer, quality: 'high' | 'low') {
  const high = quality === 'high'
  const disposables: Array<{ dispose: () => void }> = []
  const keep = <D extends { dispose: () => void }>(item: D) => (disposables.push(item), item)
  const anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy())

  const [deckAlbedo, deckOrm, deckNormal] = bakeTextures(renderer, {
    width: high ? 2048 : 1024,
    height: high ? 3584 : 1792,
    outputs: 3,
    shader: DECK_BAKE,
    uniforms: {
      sizeM: { value: new T.Vector2(W, L) },
      ring: { value: DRONESHIP.targetRadius },
      wallZ: { value: WALL_Z },
    },
    anisotropy,
    colorSpaceSRGB: [true, false, false],
  }).map(keep)
  const [hullAlbedo, hullOrm] = bakeTextures(renderer, {
    width: 1024,
    height: 128,
    outputs: 2,
    shader: HULL_BAKE,
    anisotropy,
    colorSpaceSRGB: [true, false],
  }).map(keep)
  const [wallAlbedo, wallOrm] = bakeTextures(renderer, {
    width: 512,
    height: 128,
    outputs: 2,
    shader: WALL_BAKE,
    anisotropy,
    colorSpaceSRGB: [true, false],
  }).map(keep)

  const deck = keep(
    new T.MeshStandardMaterial({ map: deckAlbedo, roughnessMap: deckOrm, metalnessMap: deckOrm, normalMap: deckNormal, roughness: 1, metalness: 1 }),
  )
  const hull = keep(new T.MeshStandardMaterial({ map: hullAlbedo, roughnessMap: hullOrm, roughness: 1, metalness: 0 }))
  const wall = keep(new T.MeshStandardMaterial({ map: wallAlbedo, roughnessMap: wallOrm, roughness: 1, metalness: 0 }))
  const steelGrey = keep(new T.MeshStandardMaterial({ color: '#2f3134', roughness: 0.7, metalness: 0.05 }))
  const edgePlate = keep(new T.MeshStandardMaterial({ color: '#1e2023', roughness: 0.75, metalness: 0.05 }))
  const darkSteel = keep(new T.MeshStandardMaterial({ color: '#17181a', roughness: 0.65, metalness: 0.15 }))
  const container = keep(new T.MeshStandardMaterial({ color: '#4b545b', roughness: 0.75, metalness: 0.05 }))
  const containerWhite = keep(new T.MeshStandardMaterial({ color: '#8f918d', roughness: 0.7, metalness: 0.05 }))
  const safety = keep(new T.MeshStandardMaterial({ color: '#a37a1c', roughness: 0.6, metalness: 0.05 }))
  const lamp = keep(new T.MeshStandardMaterial({ color: '#f2efe6', emissive: new T.Color(1, 0.95, 0.85), emissiveIntensity: 0.6, roughness: 0.3 }))

  const group = new T.Group()
  group.name = 'droneship'
  const add = (geometry: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0, cast = true) => {
    keep(geometry)
    const m = new T.Mesh(geometry, material)
    m.position.set(x, y, z)
    m.castShadow = cast
    m.receiveShadow = true
    group.add(m)
    return m
  }

  // Deck: one plate with the wings, its top at y = 0. UVs: x across, y along the hull.
  const deckGeom = new T.PlaneGeometry(W, L, 1, 1).rotateX(-Math.PI / 2)
  {
    const pos = deckGeom.getAttribute('position')
    const uv = deckGeom.getAttribute('uv')
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / W + 0.5, pos.getZ(i) / L + 0.5)
  }
  add(deckGeom, deck, 0, 0, 0, false)
  // Deck edge plate thickness, hull and wings.
  add(boxUV(new T.BoxGeometry(W, 0.6, L), 1, 1), edgePlate, 0, -0.31, 0)
  // Hull side frames: vertical stiffeners and a rubbing strake, so the side does not read as a slab.
  const frames: Array<T.BufferGeometry> = []
  for (const side of [-1, 1]) {
    for (let z = -L / 2 + 3; z <= L / 2 - 3; z += 3.2) frames.push(new T.BoxGeometry(0.18, 7.6, 0.22).translate(side * (HW / 2 + 0.09), -4.6, z))
    frames.push(new T.BoxGeometry(0.35, 0.4, L - 1).translate(side * (HW / 2 + 0.17), -2.2, 0))
    // Wing edge face: a row of brackets under the deck edge.
    for (let z = -L / 2 + 2; z <= L / 2 - 2; z += 2.4) frames.push(new T.BoxGeometry(0.12, 0.9, 0.12).translate(side * (W / 2 - 0.3), -1.0, z))
  }
  add(mergeGeometries(frames.map((g) => g.toNonIndexed())), darkSteel, 0, 0, 0)
  frames.forEach((g) => g.dispose())
  const hullBox = boxUV(new T.BoxGeometry(HW, 9.5, L - 0.4), 1, 1)
  // Map the long faces to the hull texture (u along the hull, v up).
  {
    const pos = hullBox.getAttribute('position')
    const uv = hullBox.getAttribute('uv')
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getZ(i) / L + 0.5, (pos.getY(i) + 4.75) / 11)
  }
  add(hullBox, hull, 0, -0.6 - 4.75, 0)
  // Wing undersides: cantilevered trusses from the hull.
  const trussParts: Array<T.BufferGeometry> = []
  for (const side of [-1, 1]) {
    trussParts.push(new T.BoxGeometry((W - HW) / 2, 1.0, L - 2).translate(side * (HW / 2 + (W - HW) / 4), -1.1, 0))
    for (let z = -L / 2 + 4; z <= L / 2 - 4; z += 7.5) {
      const brace = new T.BoxGeometry(0.35, 0.35, Math.hypot((W - HW) / 2 - 1, 2.6))
      brace.rotateY(Math.PI / 2)
      brace.rotateZ(side * Math.atan2(2.6, (W - HW) / 2 - 1))
      brace.translate(side * (HW / 2 + (W - HW) / 4 - 0.5), -2.3, z)
      trussParts.push(brace)
    }
  }
  add(mergeGeometries(trussParts), darkSteel, 0, 0, 0)
  trussParts.forEach((g) => g.dispose())
  // Curb around the deck edge.
  const curb: Array<T.BufferGeometry> = []
  for (const side of [-1, 1]) {
    curb.push(new T.BoxGeometry(0.25, 0.35, L).translate(side * (W / 2 - 0.12), 0.17, 0))
    curb.push(new T.BoxGeometry(W, 0.35, 0.25).translate(0, 0.17, side * (L / 2 - 0.12)))
  }
  add(mergeGeometries(curb), steelGrey, 0, 0, 0)
  curb.forEach((g) => g.dispose())

  // Blast wall at the stern with stiffeners on its forward face, and a walkway on top.
  const wallGeom = new T.BoxGeometry(34, WALL_H, 0.8)
  {
    const pos = wallGeom.getAttribute('position')
    const uv = wallGeom.getAttribute('uv')
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 34 + 0.5, pos.getY(i) / WALL_H + 0.5)
  }
  add(wallGeom, wall, 0, WALL_H / 2, WALL_Z)
  const ribs: Array<T.BufferGeometry> = []
  for (let x = -16; x <= 16; x += 2.6) ribs.push(new T.BoxGeometry(0.22, WALL_H - 0.2, 0.45).translate(x, WALL_H / 2, WALL_Z + 0.6))
  ribs.push(new T.BoxGeometry(34.6, 0.25, 1.5).translate(0, WALL_H + 0.12, WALL_Z - 0.2))
  for (let x = -17; x <= 17; x += 1.7) ribs.push(new T.BoxGeometry(0.06, 1.05, 0.06).translate(x, WALL_H + 0.75, WALL_Z - 0.85))
  ribs.push(new T.BoxGeometry(34.6, 0.06, 0.06).translate(0, WALL_H + 1.25, WALL_Z - 0.85))
  add(mergeGeometries(ribs.map((g) => g.toNonIndexed())), steelGrey, 0, 0, 0)
  ribs.forEach((g) => g.dispose())

  // Behind the wall: equipment containers, a generator, and the securing robot.
  add(new T.BoxGeometry(2.45, 2.6, 6.1), container, -11, 1.3, WALL_Z - 5.5)
  add(new T.BoxGeometry(2.45, 2.6, 6.1), containerWhite, -8.2, 1.3, WALL_Z - 5.5)
  add(new T.BoxGeometry(6.1, 2.6, 2.45), container, 10.5, 1.3, WALL_Z - 3.2)
  add(new T.BoxGeometry(3.2, 2.2, 2.2), steelGrey, 10.2, 1.1, WALL_Z - 7.2)
  add(new T.CylinderGeometry(0.9, 0.9, 4.2, 20).rotateZ(Math.PI / 2), containerWhite, 5.2, 1.0, WALL_Z - 8.5)
  {
    // Robot: low tracked chassis with a lifting frame and four clamp arms (示意).
    const robot = new T.Group()
    robot.position.set(-1.5, 0, WALL_Z - 5.6)
    group.add(robot)
    const part = (geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number) => {
      keep(geometry)
      const m = new T.Mesh(geometry, material)
      m.position.set(x, y, z)
      m.castShadow = true
      m.receiveShadow = true
      robot.add(m)
    }
    part(new T.BoxGeometry(3.4, 0.9, 3.0), steelGrey, 0, 0.95, 0)
    part(new T.BoxGeometry(0.7, 0.8, 3.6), darkSteel, -1.9, 0.42, 0)
    part(new T.BoxGeometry(0.7, 0.8, 3.6), darkSteel, 1.9, 0.42, 0)
    part(new T.BoxGeometry(2.8, 0.35, 2.4), safety, 0, 1.55, 0)
    for (const [x, z] of [[-1.2, 1.1], [1.2, 1.1], [-1.2, -1.1], [1.2, -1.1]]) {
      part(new T.BoxGeometry(0.22, 0.9, 0.22), darkSteel, x, 2.1, z)
      part(new T.BoxGeometry(0.5, 0.18, 0.5), safety, x * 1.12, 2.55, z * 1.12)
    }
  }

  // Thruster housings at the hull corners.
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    add(new T.BoxGeometry(4.2, 1.3, 4.2), steelGrey, sx * HW * 0.36, 0.65, sz * L * 0.43)
    add(new T.BoxGeometry(1.2, 0.5, 1.2), darkSteel, sx * HW * 0.36 + 1.0, 1.55, sz * L * 0.43)
  }
  // Masts with lamps and cameras at the stern corners and one at the bow.
  for (const [x, z, h] of [[-15.5, WALL_Z - 1.5, 11], [15.5, WALL_Z - 1.5, 11], [24.5, 38, 7], [-24.5, 38, 7]]) {
    add(new T.CylinderGeometry(0.13, 0.17, h, 10), darkSteel, x, h / 2, z)
    add(new T.BoxGeometry(0.7, 0.45, 0.4), steelGrey, x, h + 0.1, z + 0.25)
    add(new T.BoxGeometry(0.5, 0.35, 0.12), lamp, x, h - 0.6, z + 0.3, false)
  }
  // Bollards along the edges.
  const bollards: Array<T.BufferGeometry> = []
  for (let z = -L / 2 + 6; z < L / 2 - 4; z += 9) {
    for (const side of [-1, 1]) bollards.push(new T.CylinderGeometry(0.22, 0.26, 0.7, 10).translate(side * (W / 2 - 1.1), 0.35, z))
  }
  add(mergeGeometries(bollards), darkSteel, 0, 0, 0)
  bollards.forEach((g) => g.dispose())

  return {
    group,
    /** Where the stern camera sits on top of the blast wall (ship frame). */
    wallTop: new T.Vector3(3.2, WALL_H + 1.0, WALL_Z - 0.5),
    freeboard: FREEBOARD,
    dispose() {
      disposables.forEach((item) => item.dispose())
    },
  }
}

export type Droneship = ReturnType<typeof buildDroneship>
