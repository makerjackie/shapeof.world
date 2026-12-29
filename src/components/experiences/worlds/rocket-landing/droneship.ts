/**
 * The droneship, as a generic landing barge: no name, no logos.
 *
 * Ship frame: origin on the deck surface at the target centre, +Y up, +Z toward the bow (east
 * in the launch frame), +X north. Deck 91 x 52 m including both wings, hull 30 m wide ([ASDS]).
 * Blast wall at the stern, the securing robot sheltered behind it until landing ([FAA]: a robot secures
 * the booster), four thruster housings at the hull corners ([FAA]: four thrusters). Heights,
 * the wall, masts and equipment are 示意.
 */

import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { batchHardware, plate } from './hardware'
import { bakeTextures } from './bake'
import { BODY_RADIUS, ENGINE_BAY, footDrop } from './rocket-geometry'
import { DRONESHIP } from './vehicle-spec'

const L = DRONESHIP.length
const W = DRONESHIP.deckWidth
const HW = DRONESHIP.hullWidth
const FREEBOARD = DRONESHIP.freeboard
const WALL_Z = -DRONESHIP.blastWallAft
const WALL_H = DRONESHIP.blastWallHeight

const DECK_BAKE = /* glsl */ `
uniform vec2 sizeM;
uniform float ring;
uniform float wallZ;

float plateHeight(vec2 p) {
  // Plates 2.5 m across the beam and 10 m along the hull, butt-welded: a raised bead about 3 cm
  // wide with a shallow groove each side (it catches a low sun as a thin bright line), and the
  // plates themselves slightly dished between the frames below.
  vec2 g = vec2(abs(fract(p.x / 2.5) - 0.5) * 2.5, abs(fract(p.y / 10.0) - 0.5) * 10.0);
  vec2 e = vec2(1.25 - g.x, 5.0 - g.y);
  float bead = exp(-pow(e.x / 0.014, 2.0)) + exp(-pow(e.y / 0.014, 2.0));
  float groove = exp(-pow((e.x - 0.035) / 0.018, 2.0)) + exp(-pow((e.y - 0.035) / 0.018, 2.0));
  float dish = 0.004 * (1.0 - smoothstep(0.0, 1.25, g.x) * 0.0) * sin(3.14159 * fract(p.x / 2.5)) * sin(3.14159 * fract(p.y / 10.0));
  return 0.0035 * bead - 0.0012 * groove - dish + 0.0008 * (rlFbm2(p * 0.6, 3) - 0.5);
}

void bake(vec2 uv, out vec4 c[3]) {
  vec2 p = (uv - 0.5) * sizeM; // x across, y along the hull (toward the bow)
  float r = length(p);
  // Weathered dark steel, a cool grey (linear about 0.045-0.06): the deck reads grey in the low
  // sun, not the warm brown of plywood.
  vec3 steel = vec3(0.046, 0.05, 0.056) * (0.88 + 0.24 * rlFbm2(p * 0.08, 4));
  // Plate-to-plate tone and weld beads.
  vec2 plate = floor(vec2(p.x / 2.5, p.y / 10.0));
  steel *= 0.9 + 0.2 * rlHash12(plate + 17.0);
  vec2 g = vec2(abs(fract(p.x / 2.5) - 0.5) * 2.5, abs(fract(p.y / 10.0) - 0.5) * 10.0);
  float bead = smoothstep(0.035, 0.0, 1.25 - g.x) + smoothstep(0.035, 0.0, 5.0 - g.y);
  steel = mix(steel, vec3(0.045, 0.043, 0.04), bead * 0.6);
  // Rust blooms near the edges and seams, and runs from the tie-downs.
  float edge = smoothstep(sizeM.x * 0.5 - 4.0, sizeM.x * 0.5, abs(p.x)) + smoothstep(sizeM.y * 0.5 - 4.0, sizeM.y * 0.5, abs(p.y));
  float rust = smoothstep(0.56, 0.8, rlFbm2(p * 0.35 + 3.0, 5)) * (0.25 + 0.75 * clamp(edge + bead * 0.5, 0.0, 1.0));
  steel = mix(steel, vec3(0.07, 0.045, 0.032), rust * 0.6);
  // Target: a large white ring with a thin cross, and a dashed yellow inner ring. No logo.
  float ringLine = smoothstep(0.42, 0.34, abs(r - ring));
  float cross = (smoothstep(0.17, 0.12, abs(p.x)) * step(abs(p.y), ring * 0.9) + smoothstep(0.17, 0.12, abs(p.y)) * step(abs(p.x), ring * 0.9));
  cross *= step(2.0, r);
  float paint = max(ringLine, cross);
  float ang = atan(p.y, p.x);
  float dash = step(0.35, fract(ang * 24.0 / 6.2831853));
  float inner = smoothstep(0.24, 0.18, abs(r - ring * 0.64)) * dash;
  float wear = smoothstep(0.32, 0.7, rlFbm2(p * 1.3 + 9.0, 5));
  paint *= 0.4 + 0.6 * wear;
  // Yellow edge band 0.5 m wide round the deck, and a keep-clear line in front of the blast wall.
  vec2 fromEdge = sizeM * 0.5 - abs(p);
  float stripe = smoothstep(0.62, 0.55, min(fromEdge.x, fromEdge.y)) * smoothstep(0.08, 0.14, min(fromEdge.x, fromEdge.y));
  float band = step(abs(p.y - (wallZ + 3.0)), 0.18) * step(abs(p.x), 15.0);
  vec3 white = vec3(0.6, 0.6, 0.58);
  vec3 yellow = vec3(0.6, 0.4, 0.045);
  vec3 albedo = mix(steel, white, paint);
  albedo = mix(albedo, yellow, max(max(stripe, band), inner) * (0.45 + 0.55 * wear));
  // Burn scars round the target from many landings (radius about 9 m, the reach of the sheet of
  // fire): black soot streaked outward, paint scorched, and a pale ring of salt and heat-dulled
  // steel at its edge.
  float rays = rlFbm2(vec2(ang * 9.0, r * 0.1), 4);
  float reachR = r * (0.8 + 0.42 * rays);
  float burn = smoothstep(10.5, 2.5, reachR) * smoothstep(0.25, 0.6, rlFbm2(p * 0.15 + 1.0, 4) * 0.6 + 0.4);
  albedo = mix(albedo, vec3(0.007, 0.0065, 0.006), burn * 0.92);
  float salt = exp(-pow((reachR - 11.0) / 1.6, 2.0)) * smoothstep(0.4, 0.7, rlFbm2(p * 0.4 + 5.0, 4));
  albedo = mix(albedo, vec3(0.11, 0.105, 0.1), salt * 0.55);
  // Rust runs from the tie-downs and plate corners, drawn out by the water across the deck.
  float runs = smoothstep(0.6, 0.85, rlFbm2(vec2(p.x * 1.6, p.y * 0.12) + 13.0, 4)) * smoothstep(0.55, 0.75, rlFbm2(p * 0.05 + 2.0, 3));
  albedo = mix(albedo, vec3(0.06, 0.04, 0.03), runs * 0.45);
  // Per-plate wear: each plate its own shade and finish (scuffed bright where the robot drives).
  float plateTone = rlHash12(plate + 3.0);
  float scuff = smoothstep(0.62, 0.9, rlFbm2(vec2(p.x * 3.0, p.y * 0.8) + 21.0, 4)) * (1.0 - burn);
  albedo = mix(albedo, vec3(0.055, 0.056, 0.058), scuff * 0.5);
  // The deck dries first in the hot centre. At the sun's grazing angle a
  // smooth film used to leave a continuous white band across the foot shadows.
  // Keep damp mill scale in the scuppers and beads among the cooler plates.
  float pool = rlFbm2(p * 0.12 + 7.0, 5) + 0.1 * edge - 0.13 * burn;
  float wet = smoothstep(0.54, 0.81, pool + 0.26 * (rlFbm2(p * vec2(1.8,.69), 3) - 0.5));
  wet *= mix(.23,.91,smoothstep(7.,19.,r));
  albedo *= 1.0 - 0.4 * wet;
  float rough = mix(0.74 + 0.18 * plateTone, 0.72, paint) + 0.06 * burn - 0.1 * scuff + 0.05 * rust;
  rough = mix(rough, 0.58, wet);
  // Tie-down points every 6 m.
  vec2 td = abs(fract(p / 6.0) - 0.5) * 6.0;
  float tie = smoothstep(0.14, 0.1, length(td - 3.0));
  albedo = mix(albedo, vec3(0.03), tie * step(5.0, r));

  float h0 = plateHeight(p);
  float hx = plateHeight(p + vec2(0.012, 0.0));
  float hy = plateHeight(p + vec2(0.0, 0.012));
  vec3 n = normalize(vec3(-(hx - h0) / 0.012, -(hy - h0) / 0.012, 1.0));
  // Standing water is flatter.
  n = normalize(mix(n, vec3(0.0, 0.0, 1.0), 0.7 * wet));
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

  // Dull painted steel: half the usual specular, so the low sun across the deck is a glare toward
  // the sun, not a warm sheen over the whole deck.
  const deck = keep(
    new T.MeshPhysicalMaterial({
      map: deckAlbedo,
      roughnessMap: deckOrm,
      metalnessMap: deckOrm,
      normalMap: deckNormal,
      roughness: 1,
      metalness: 1,
      specularIntensity: 0.32,
    }),
  )
  const hull = keep(new T.MeshStandardMaterial({ map: hullAlbedo, roughnessMap: hullOrm, roughness: 1, metalness: 0 }))
  const wall = keep(new T.MeshStandardMaterial({ map: wallAlbedo, roughnessMap: wallOrm, roughness: 1, metalness: 0 }))
  const steelGrey = keep(new T.MeshStandardMaterial({ color: '#26282b', roughness: 0.82, metalness: 0.05 }))
  const edgePlate = keep(new T.MeshStandardMaterial({ color: '#16181a', roughness: 0.88, metalness: 0.05 }))
  const darkSteel = keep(new T.MeshStandardMaterial({ color: '#252527', roughness: 0.8, metalness: 0.12 }))
  const container = keep(new T.MeshStandardMaterial({ color: '#2f5873', roughness: 0.78, metalness: 0.05 }))
  const containerWhite = keep(new T.MeshStandardMaterial({ color: '#b9b7ae', roughness: 0.75, metalness: 0.05 }))
  const containerRed = keep(new T.MeshStandardMaterial({ color: '#7d3425', roughness: 0.8, metalness: 0.05 }))
  const containerGreen = keep(new T.MeshStandardMaterial({ color: '#3f5a3b', roughness: 0.8, metalness: 0.05 }))
  const safety = keep(new T.MeshStandardMaterial({ color: '#b98a1a', roughness: 0.65, metalness: 0.05 }))
  const lens = keep(new T.MeshStandardMaterial({ color: '#0b0c0d', roughness: 0.15, metalness: 0.3 }))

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
  // Wing undersides: a deep box girder on each side, flush with the hull side below it.
  const trussParts: Array<T.BufferGeometry> = []
  for (const side of [-1, 1]) {
    trussParts.push(new T.BoxGeometry((W - HW) / 2, 1.4, L - 2).translate(side * (HW / 2 + (W - HW) / 4), -1.3, 0))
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
  add(plate(2.45, 2.6, 6.1), container, -11, 1.3, WALL_Z - 5.5)
  add(plate(2.45, 2.6, 6.1), containerWhite, -8.2, 1.3, WALL_Z - 5.5)
  add(plate(2.45, 2.6, 6.1), containerRed, -11, 3.9, WALL_Z - 5.5)
  add(plate(6.1, 2.6, 2.45), containerGreen, 10.5, 1.3, WALL_Z - 3.2)
  add(plate(6.1, 2.6, 2.45), containerWhite, 10.5, 3.9, WALL_Z - 3.2)
  add(plate(3.2, 2.2, 2.2), steelGrey, 10.2, 1.1, WALL_Z - 7.2)
  add(new T.CylinderGeometry(0.9, 0.9, 4.2, 20).rotateZ(Math.PI / 2), containerWhite, 5.2, 1.0, WALL_Z - 8.5)
  // A schematic tracked hold-down device. In the recovery still the
  // chassis fits under the bells. Four uprights sit outside the nozzle ring
  // and the shoes bear on the skirt. No one is on deck during the burn.
  const robot = new T.Group()
  robot.name = 'hold-down'
  const jawHeight = footDrop(1) + ENGINE_BAY + 0.21
  const part = (geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number) => {
    const m = new T.Mesh(keep(geometry), material)
    m.position.set(x, y, z)
    m.castShadow = m.receiveShadow = true
    robot.add(m)
    return m
  }
  part(plate(3.5, 0.85, 3.6, 0.12), steelGrey, 0, 0.75, 0)
  for (const side of [-1, 1]) {
    const x = side * 1.98
    part(plate(0.62, 0.72, 3.8, 0.23), darkSteel, x, 0.39, 0)
    for (let i = 0; i < 6; i++) {
      const wheel = new T.CylinderGeometry(0.28, 0.28, 0.08, 16).rotateZ(Math.PI / 2)
      part(wheel, steelGrey, x + side * 0.31, 0.37, (i - 2.5) * 0.61)
    }
    for (let i = 0; i < 14; i++) {
      part(plate(0.65, 0.062, 0.15, 0.012), darkSteel, x, 0.031, (i - 6.5) * 0.256)
    }
  }
  part(new T.CylinderGeometry(1.61, 1.69, 0.23, 36), darkSteel, 0, 1.27, 0)
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2
    const radial = (shape: T.BufferGeometry, finish: T.Material, radius: number, y: number) => {
      part(shape, finish, radius * Math.sin(a), y, radius * Math.cos(a)).rotation.y = a
    }
    radial(plate(0.49, 0.22, 1.23), steelGrey, 1.77, 1.12)
    radial(new T.CylinderGeometry(0.132, 0.171, 1.36, 16), darkSteel, 2.13, 1.91)
    radial(new T.CylinderGeometry(0.081, 0.081, jawHeight - 2.57, 12), steelGrey, 2.13, (jawHeight + 2.57) / 2)
    radial(plate(0.47, 0.19, 0.48, 0.046), safety, BODY_RADIUS + 0.24, jawHeight)
    radial(plate(0.53, 0.12, 0.39), safety, 2.13, 1.31)
  }
  batchHardware(robot, new Set(), keep)
  group.add(robot)

  // Thruster housings at the hull corners.
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    // The bow-port one sits inboard, out of the view of the deck-edge camera on the corner mast.
    const x = sx === 1 && sz === 1 ? -3 : sx * HW * 0.36
    const z = sx === 1 && sz === 1 ? 42.3 : sz * L * 0.43
    add(plate(4.2, 1.3, 4.2), steelGrey, x, 0.65, z)
    add(plate(1.2, 0.5, 1.2), darkSteel, x + 1.0, 1.55, z)
  }
  // Thin camera and antenna masts at the stern corners and the bow (no lamp heads).
  for (const [x, z, h] of [[-15.5, WALL_Z - 1.5, 12], [15.5, WALL_Z - 1.5, 9], [19, 44.6, 6], [-17, 44.6, 6]]) {
    add(new T.CylinderGeometry(0.06, 0.09, h, 8), darkSteel, x, h / 2, z)
    add(plate(0.22, 0.2, 0.36), steelGrey, x, h - 0.4, z + 0.18)
    add(new T.CylinderGeometry(0.06, 0.06, 0.05, 10).rotateX(Math.PI / 2), lens, x, h - 0.4, z + 0.37, false)
    add(new T.CylinderGeometry(0.015, 0.015, 1.6, 4), darkSteel, x + 0.15, h + 0.8, z, false)
  }
  // Bollards along the edges.
  const bollards: Array<T.BufferGeometry> = []
  for (let z = -L / 2 + 6; z < L / 2 - 4; z += 9) {
    for (const side of [-1, 1]) bollards.push(new T.CylinderGeometry(0.22, 0.26, 0.7, 10).translate(side * (W / 2 - 1.1), 0.35, z))
  }
  add(mergeGeometries(bollards), darkSteel, 0, 0, 0)
  bollards.forEach((g) => g.dispose())
  // Pipe runs, railings, ladder to the blast-wall catwalk and tie points.
  // They share two finishes, so none of these fittings cost a separate draw.
  const galvanised = keep(new T.MeshStandardMaterial({ color:'#8b8380',metalness:.64,roughness:.49 }))
  const weathered = keep(new T.MeshStandardMaterial({ color:'#534d49',metalness:.32,roughness:.73 }))
  const pipe = (length:number, radius:number, along:'x'|'y'|'z', x:number,y:number,z:number) => {
    const shape = new T.CylinderGeometry(radius,radius,length,8)
    if (along==='x') shape.rotateZ(Math.PI/2)
    if (along==='z') shape.rotateX(Math.PI/2)
    add(shape,galvanised,x,y,z,false)
  }
  const catwalk = WALL_Z+.84
  for (const side of [-1,1]) {
    const edge = side*W/2
    // Smooth continuous rub rails above the vertical web frames.
    add(plate(.12,.15,L-.28),weathered,edge,-1.85,0)
    pipe(L-.3,.083,'z',edge,-.36,0)
    for(let z=-L/2+1.7;z<L/2-1.;z+=2.4) {
      add(plate(.22,1.16,.13),weathered,edge-.063*side,-1.18,z)
    }
    for (const z of [-L/2+3,L/2-3]){
      add(plate(.23,.32,3.7),safety,edge-side*.09,.17,z)
    }
    for(const z of [L/2-4,WALL_Z-4]) {
      for (const y of [.46,.93]) pipe(6.7,.038,'z',edge-side*.38,y,z)
      for(let i=-2;i<=2;i++)pipe(1,.047,'y',edge-side*.38,.5,z+i*1.65)
    }
    // Rounded cable trays climbing the wall to the upper grating.
    for(let i=0;i<3;i++)pipe(6.4,.108,'y',side*(12.42+i*.35),3.26,catwalk)
    pipe(WALL_H+1.1,.044,'y',-8.6+side*.325,(WALL_H+1.1)*.5,catwalk+.114)
  }
  for(let y=.46;y<WALL_H;y+=.334)pipe(.65,.035,'x',-8.6,y,catwalk+.115)
  const lamp = keep(new T.MeshStandardMaterial({color:'#d3baa4',emissive:'#ffb664',emissiveIntensity:1.45}))
  for(const x of [-16.52,-12.68,12.68,16.52]){
    add(plate(.42,.46,.23),darkSteel,x,WALL_H+.38,catwalk)
    add(plate(.34,.325,.065),lamp,x,WALL_H+.38,catwalk+.14,false)
  }
  batchHardware(group, new Set([robot]), keep)

  return {
    group,
    deck,
    setSecured(secured: boolean, heading: number) {
      robot.position.z = secured ? 0 : WALL_Z - 5.6
      robot.rotation.y = secured ? heading : 0
    },
    /** Where the stern camera sits on top of the blast wall (ship frame). */
    wallTop: new T.Vector3(3.2, WALL_H + 1.0, WALL_Z - 0.5),
    freeboard: FREEBOARD,
    dispose() {
      disposables.forEach((item) => item.dispose())
    },
  }
}

export type Droneship = ReturnType<typeof buildDroneship>
