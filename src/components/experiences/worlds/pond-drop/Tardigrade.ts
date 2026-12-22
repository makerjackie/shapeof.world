/**
 * A water bear, a real animal with legs, claws, a gut and many cells,
 * no longer than the one-celled Paramecium. It walks along the weed. When the
 * pond dries up it pulls in its legs and shrinks to a barrel, and waits.
 *
 * Lengths are micrometres; it walks along +x with its back towards +y. The skin
 * is found where a sum of soft balls and legs ends, worked out when the page opens.
 */
import { BackSide, BufferAttribute, BufferGeometry, CatmullRomCurve3, FrontSide, Group, Matrix4, Quaternion, SphereGeometry, TubeGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { bubbleFragment, tint } from './Cell'
import { seeded } from './body'
import { clamp, mix, smooth, tardigrade } from './model'
import { glow, type Optics } from './optics'
import { net, type Size } from './protein'
import { adder, tube, X, Y, type Resident } from './resident'
import { onLoop, weed } from './Weed'

/** Soft balls along the body, from the snout to the back: x, y and radius. */
const balls = [[103, -8, 8], [83, -1, 18.5], [52, 1, 27.5], [16, 2, 31], [-22, 2, 31.5], [-58, 0, 28], [-84, -4, 18]] as const
type Leg = { hip: Vector3; foot: Vector3; thick: number; thin: number; phase: number }
/** A step runs from the back legs to the front ones; left and right take turns. */
const legs: Leg[] = [1, -1].flatMap(side => [[58, 0], [19, 1 / 3], [-22, 2 / 3], [-76, 0.1]].map(([x, phase], i) => i < 3
  ? { hip: new Vector3(x!, -14, side * 17), foot: new Vector3(x! + 5, -46, side * 17), thick: 11, thin: 6.6, phase: (phase! + (side > 0 ? 0 : 0.5)) % 1 }
  : { hip: new Vector3(x!, -11, side * 10), foot: new Vector3(x! - 23, -41, side * 15), thick: 10.5, thin: 6, phase: (phase! + (side > 0 ? 0 : 0.5)) % 1 }))
const join = (a: number, b: number, soft: number) => { const h = Math.max(soft - Math.abs(a - b), 0) / soft; return Math.min(a, b) - h * h * soft / 4 }

/** Distance to the trunk, less than zero inside. */
function trunk(x: number, y: number, z: number) {
  let far = 1e3
  for (const [bx, by, r] of balls) far = join(far, Math.sqrt((x - bx) ** 2 + ((y - by) * 1.04) ** 2 + (z * 0.98) ** 2) - r, 17)
  return far
}
/** How far along a leg a point is, and how far from its skin. */
function reach({ hip, foot, thick, thin }: Leg, x: number, y: number, z: number) {
  const dx = foot.x - hip.x, dy = foot.y - hip.y, dz = foot.z - hip.z, t = clamp(((x - hip.x) * dx + (y - hip.y) * dy + (z - hip.z) * dz) / (dx * dx + dy * dy + dz * dz))
  return [t, Math.sqrt((x - hip.x - dx * t) ** 2 + (y - hip.y - dy * t) ** 2 + (z - hip.z - dz * t) ** 2) - (thick + (thin - thick) * t)] as const
}
function whole(x: number, y: number, z: number) {
  let far = trunk(x, y, z)
  if (y < 4) for (const leg of legs) if (leg.hip.z * z > -40 && Math.abs(x - leg.hip.x) < 48) far = join(far, reach(leg, x, y, z)[1], 9)
  return far
}
/** Weight on the leg, its place in the step, where its hip is, and its side. */
function walker(x: number, y: number, z: number): [number, number, number, number] {
  let best = legs[0]!, along = 0, near = 1e3
  for (const leg of legs) { const [t, far] = reach(leg, x, y, z); if (far < near) { near = far; best = leg; along = t } }
  return [smooth(0.08, 0.95, along) * smooth(9, 1, near), best.phase, best.hip.x, Math.sign(best.hip.z)]
}

function skin() {
  const step = 2.7, low = [-116, -58, -42] as const, size: Size = [86, 37, 32], inside = new Uint8Array(size[0] * size[1] * size[2])
  // Blocks of five points a side that lie well inside or outside need only one look.
  const block = 5, far = block / 2 * step * Math.sqrt(3) * 1.1
  for (let c = 0; c < size[2]; c += block) for (let b = 0; b < size[1]; b += block) for (let a = 0; a < size[0]; a += block) {
    const centre = whole(low[0] + (a + 2) * step, low[1] + (b + 2) * step, low[2] + (c + 2) * step)
    if (centre > far) continue
    for (let k = c; k < Math.min(c + block, size[2]); k++) for (let j = b; j < Math.min(b + block, size[1]); j++) for (let i = a; i < Math.min(a + block, size[0]); i++)
      inside[i + size[0] * (j + size[1] * k)] = centre < -far || whole(low[0] + i * step, low[1] + j * step, low[2] + k * step) < 0 ? 1 : 0
  }
  const { cells, index } = net(inside, size), points = new Float32Array(cells.length * 3), out = new Float32Array(cells.length * 3), walk = new Float32Array(cells.length * 4)
  cells.forEach((cell, i) => {
    const p = [cell % size[0], Math.floor(cell / size[0]) % size[1], Math.floor(cell / size[0] / size[1])].map((value, k) => low[k]! + (value + 0.5) * step) as [number, number, number], n = [0, 0, 0]
    // From the middle of its box each corner slides to where the skin really is.
    for (let round = 0; round < 3; round++) {
      const far = whole(...p), e = 0.4
      n[0] = whole(p[0] + e, p[1], p[2]) - far; n[1] = whole(p[0], p[1] + e, p[2]) - far; n[2] = whole(p[0], p[1], p[2] + e) - far
      const slope = Math.hypot(n[0], n[1], n[2]) || 1
      for (let k = 0; k < 3; k++) { n[k]! /= slope; p[k]! -= n[k]! * far * e / slope }
    }
    points.set(p, i * 3); out.set(n, i * 3); walk.set(walker(...p), i * 4)
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(points, 3)); geometry.setAttribute('normal', new BufferAttribute(out, 3)); geometry.setAttribute('aWalk', new BufferAttribute(walk, 4)); geometry.setIndex(index)
  return geometry
}

const stance = 0.64
const walkCode = /* glsl */ `
  attribute vec4 aWalk;
  uniform float uStep, uTun, uLook;
  vec3 walk(vec3 p) {
    float t = fract(uStep + aWalk.y), ground = t / ${stance}, air = max(0., (t - ${stance}) / ${(1 - stance).toFixed(2)});
    // On the ground the foot stays where it is while the body moves on; then it swings forward.
    float s = ground < 1. ? .5 - ground : smoothstep(0., 1., air) - .5, w = aWalk.x, live = 1. - uTun;
    vec3 hip = vec3(aWalk.z, -15., aWalk.w * 11.);
    float loose = (1. - w) * live;
    p = mix(p + vec3(w * s * ${(tardigrade.speed * tardigrade.step * stance).toFixed(2)}, w * sin(air * PI) * 9., 0.) * live, hip + (p - hip) * .16, uTun * w);
    p.y += loose * (sin(uStep * 12.566) * .7 + smoothstep(50., 105., p.x) * 4. * sin(uLook * 1.7 + 1.));
    p.z += loose * (sin(uStep * 6.2832) * 1.6 + smoothstep(35., 110., p.x) * 9. * sin(uLook));
    // Drying out it gets half as long, and round at both ends.
    float end = p.x / 110.;
    p.yz *= 1. + uTun * (.30 * end * end - .02);
    p.x *= mix(1., ${(tardigrade.tun / tardigrade.length).toFixed(3)} * (1. - .06 * end * end), uTun);
    p.y -= uTun * 8.;
    p.z += p.x * p.x * ${(0.5 / weed.loop.radius).toFixed(6)};
    return p;
  }
`
const skinVertex = /* glsl */ `
  ${walkCode}
  varying vec3 vNormal, vView, vLocal; varying float vLeg;
  void main() {
    vec4 view = modelViewMatrix * vec4(walk(position), 1.);
    vNormal = normalMatrix * normalize(normal * vec3(mix(1., 1.6, uTun * (1. - aWalk.x)), 1., 1.)); vView = view.xyz; vLocal = position; vLeg = aWalk.x;
    gl_Position = projectionMatrix * view;
  }
`
const skinFragment = /* glsl */ `
  uniform float uFront, uTun;
  varying vec3 vNormal, vView, vLocal; varying float vLeg;
  void main() {
    // Shallow folds across the body; dried up they turn into deep pleats.
    float fold_ = vLocal.x * mix(.30, .42, uTun) + noise(vLocal * .05) * 3., deep = mix(.10, .75, uTun) * (1. - vLeg);
    vec3 n = normalize(vNormal), v = normalize(-vView), across = normalize(cross(n, vec3(0., 0., 1.)) + 1e-4);
    n = normalize(n + normalize(dFdx(vView) * dFdx(vLocal.x) + dFdy(vView) * dFdy(vLocal.x) + 1e-6) * cos(fold_ * 2.) * deep * sign(uFront - .5));
    float facing = abs(dot(n, v)), edge = max(1. - facing, 0.), key = max(dot(n, normalize(vec3(-.45, .70, .55))), 0.);
    vec3 light = mix(sideLight(normalize(n.xy + 1e-4)), vec3(.80, .88, 1.), .30);
    vec3 color = light * (pow(edge, 3.4) * .50 + smoothstep(.80, .97, edge) * .62) * mix(.35, 1., uFront);
    float grain = noise(vLocal * 1.1) * .6 + noise(vLocal * 2.7) * .4;
    color += (vec3(.050, .058, .070) * (.35 + key) + light * .030 * key) * (.55 + grain) * uFront;
    vec3 dry = mix(vec3(.10, .045, .015), vec3(.78, .46, .17), key) * (.45 + .75 * grain) + light * pow(edge, 3.) * .35;
    gl_FragColor = vec4(mix(color, dry * uFront, uTun), mix(.20, .90, uTun) * uFront);
  }
`
const partVertex = /* glsl */ `
  ${walkCode}
  attribute vec3 aColor; attribute float aKind;
  varying vec3 vNormal, vView, vLocal, vColor; varying float vKind;
  void main() {
    vec4 view = modelViewMatrix * vec4(walk(position), 1.);
    vNormal = normalMatrix * normal; vView = view.xyz; vLocal = position; vColor = aColor; vKind = aKind;
    gl_Position = projectionMatrix * view;
  }
`
const clawFragment = /* glsl */ `
  varying vec3 vNormal, vView, vLocal, vColor; varying float vKind;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float edge = max(1. - abs(dot(n, v)), 0.), key = max(dot(n, normalize(vec3(-.45, .70, .55))), 0.);
    gl_FragColor = vec4(vColor * (.12 + .5 * key + pow(edge, 2.) * .55), .8);
  }
`

export function createTardigrade(shared: Optics): Resident {
  const random = seeded(77), group = new Group(), add = adder(group)
  const step = { value: 0 }, tun = { value: 0 }, look = { value: 0 }, uniforms = { uStep: step, uTun: tun, uLook: look }
  /** Everything inside follows the skin; parts of a leg follow that leg. */
  const follow = (geometry: BufferGeometry, leg?: Leg) => {
    const count = geometry.getAttribute('position').count, walk = new Float32Array(count * 4)
    if (leg) for (let i = 0; i < count; i++) walk.set([1, leg.phase, leg.hip.x, Math.sign(leg.hip.z)], i * 4)
    geometry.setAttribute('aWalk', new BufferAttribute(walk, 4))
    return geometry
  }
  const soft: BufferGeometry[] = [], hard: BufferGeometry[] = []
  const ball = (at: Vector3, size: [number, number, number], color: [number, number, number], kind: number, fine = 1) => { const geometry = new SphereGeometry(1, Math.round(18 * fine), Math.round(12 * fine)); geometry.scale(...size); geometry.translate(at.x, at.y, at.z); soft.push(follow(tint(geometry, color, kind))) }
  // Its last meals: green weed on the way through the gut, darker and browner towards the end.
  const gut = tube((t, turn, out) => {
    const size = Math.sqrt(clamp(t * 9) * clamp((1 - t) * 6)) * (12 + 3.5 * Math.sin(Math.PI * t) + 1.5 * Math.sin(t * 31) + 0.9 * Math.sin(turn * 3 + t * 22) + 0.7 * Math.sin(turn * 2 - t * 47))
    return out.set(50 - t * 122, 1 + 2 * Math.sin(t * 13) + Math.cos(turn) * size, 2 * Math.cos(t * 11) + Math.sin(turn) * size)
  }, 90, 40)
  gut.deleteAttribute('aGrid')
  tint(gut, [1, 1, 1], 1)
  const paint = gut.getAttribute('aColor'), along = gut.getAttribute('position')
  for (let i = 0; i < paint.count; i++) { const t = (50 - along.getX(i)) / 122; paint.setXYZ(i, mix(0.26, 0.66, t), mix(0.66, 0.36, t), 0.08) }
  soft.push(follow(gut))
  // Round cells drift loose between gut and skin and carry its stores.
  for (let i = 0, tries = 0; i < 130 && tries < 6000; tries++) {
    const at = new Vector3(-95 + random() * 170, (random() - 0.5) * 62, (random() - 0.5) * 62), size = 1.5 + random() ** 1.6 * 2.5
    if (trunk(at.x, at.y, at.z) > -size - 1.6 || Math.hypot(at.y - 1, at.z) < (at.x < 46 ? 17.5 : 12)) continue
    ball(at, [size, size, size], [0.62, 0.74, 0.92], 0.35 + random() * 0.4, 0.8); i++
  }
  // The throat: a straight tube and a round pump with hard ridges, between two needles.
  ball(new Vector3(60, -1, 0), [10.5, 9.5, 9.5], [0.55, 0.50, 0.72], 0.8, 2)
  const line = (points: Vector3[], thick: number, color: [number, number, number], leg?: Leg) => {
    const curve = new CatmullRomCurve3(points), rows = leg ? 12 : 24, sides = leg ? 6 : 10, geometry = new TubeGeometry(curve, rows, thick, sides), place = geometry.getAttribute('position'), p = new Vector3(), middle = new Vector3()
    // Claws run out to a point.
    if (leg) for (let i = 0; i < place.count; i++) { const t = Math.floor(i / (sides + 1)) / rows; curve.getPointAt(t, middle); p.fromBufferAttribute(place, i).sub(middle).multiplyScalar(1.05 - t).add(middle); place.setXYZ(i, p.x, p.y, p.z) }
    hard.push(follow(tint(geometry, color, 1), leg))
  }
  line([new Vector3(106, -8, 0), new Vector3(90, -6, 0), new Vector3(70, -2, 0)], 1.5, [0.85, 0.95, 1.1])
  for (const side of [1, -1]) {
    line([new Vector3(104, -7, side * 1.8), new Vector3(94, -5, side * 5), new Vector3(84, -2, side * 7.5)], 0.6, [1, 0.95, 0.8])
    for (let i = 0; i < 3; i++) line([new Vector3(66 - i * 4.6, -1, side * 2.4), new Vector3(63 - i * 4.6, -1, side * 2.6)], 0.95, [1, 0.9, 0.8])
    for (let i = 0; i < 7; i++) ball(new Vector3(84 + (random() - 0.5) * 2.2, 8 + (random() - 0.5) * 2.2, side * 12.5 + (random() - 0.5) * 1.6), [1, 1, 0.9], [0.42, 0.05, 0.03], 1, 0.7)
  }
  for (const leg of legs) for (const way of [-1.4, -0.45, 0.45, 1.4]) {
    const down = leg.foot.clone().sub(leg.hip).normalize(), out = new Vector3(Math.sin(way), 0, Math.cos(way) * Math.sign(leg.hip.z) * 0.4), root = leg.foot.clone().addScaledVector(down, leg.thin - 1).addScaledVector(out, 2.6)
    line([root, root.clone().addScaledVector(down, 3).addScaledVector(out, 2.6), root.clone().addScaledVector(down, 7).addScaledVector(out, 3.4), root.clone().addScaledVector(down, 10.5).addScaledVector(out, 1.6)], 0.8, [1, 0.94, 0.8], leg)
  }
  const shell = skin()
  add(shell, glow(shared, { vertexShader: skinVertex, fragmentShader: skinFragment, side: BackSide, late: true, uniforms: { ...uniforms, uFront: { value: 0 } } }), 10)
  add(mergeGeometries(soft)!, glow(shared, { vertexShader: partVertex, fragmentShader: bubbleFragment, late: true, uniforms }), 11)
  add(mergeGeometries(hard)!, glow(shared, { vertexShader: partVertex, fragmentShader: clawFragment, late: true, uniforms }), 12)
  add(shell, glow(shared, { vertexShader: skinVertex, fragmentShader: skinFragment, side: FrontSide, late: true, uniforms: { ...uniforms, uFront: { value: 1 } } }), 13)

  const at = new Vector3(), ahead = new Vector3(), side = new Vector3(), face = new Quaternion(), basis = new Matrix4(), turn = new Quaternion().setFromAxisAngle(Y, 0.42).multiply(new Quaternion().setFromAxisAngle(X, -0.16))
  const home = { needles: new Vector3(90, 0, 6), belly: new Vector3(-8, 4, 14), claws: new Vector3(25, -49, 20), ribbon: new Vector3(-62, -55, weed.radius) }, spots = Object.fromEntries(Object.entries(home).map(([id, place]) => [id, place.clone()]))
  let angle = 1.1, dry = false, dried = 0, pace = 0
  return {
    id: 'tardigrade', group, at, size: 150, front: 20, face, spots, late: true,
    poke() { if (dried <= 0 || dry) dry = !dry },
    busy: () => dry || dried > 0.02,
    slow: () => Math.exp(pace),
    update(seconds, _tall, shown) {
      const goal = dry && dried < 1 ? -Math.log(tardigrade.drying) : !dry && dried > 0 ? -Math.log(tardigrade.waking) : 0
      pace += (goal - pace) * (1 - Math.exp(-shown * 6))
      dried = clamp(dried + shown / (dry ? 6 : -5))
      tun.value = smooth(0, 1, dried)
      // It walks only while it is wet through.
      const go = seconds * (1 - smooth(0, 0.25, dried))
      angle = (angle + go * tardigrade.speed / weed.loop.radius) % (Math.PI * 2)
      step.value = (step.value + go / tardigrade.step) % 1
      look.value = (look.value + go * 1.3) % (Math.PI * 20)
      onLoop(angle, at, ahead); side.crossVectors(ahead, Y)
      group.quaternion.setFromRotationMatrix(basis.makeBasis(ahead, Y, side))
      at.y += 55
      group.position.copy(at)
      face.copy(group.quaternion).multiply(turn)
      spots.belly!.copy(home.belly).multiplyScalar(1 - tun.value * 0.3)
      spots.claws!.copy(home.claws).lerp(new Vector3(12, -30, 24), tun.value)
      spots.needles!.copy(home.needles).lerp(new Vector3(52, -4, 8), tun.value)
    },
  }
}
