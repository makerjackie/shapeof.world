/**
 * The neighbours that share the drop: a Volvox colony, a Euglena and three
 * diatoms. Lengths are micrometres. Sizes are measured or typical; how the
 * inside is laid out is drawn after photographs. See SOURCE.md.
 */
import {
  BackSide, BufferAttribute, BufferGeometry, DoubleSide, FrontSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Mesh, Quaternion,
  SphereGeometry, Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { bubbleFragment, bubbleVertex, tint } from './Cell'
import { seeded } from './body'
import { clamp, euglena, volvox, type ResidentId } from './model'
import { glow, type Optics } from './optics'

export type Resident = {
  id: ResidentId
  group: Group
  at: Vector3
  /** Half its thickness: from close by the lens looks at the front, not at the middle. */
  front: number
  /** How the lens turns to see it from its best side. */
  face: Quaternion
  /** Things worth tapping, in its own space. */
  spots: Record<string, Vector3>
  /** `tall` is 1 on an upright phone, where things are better stacked than side by side. */
  update(seconds: number, tall: number): void
}

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0)
const adder = (group: Group) => (geometry: BufferGeometry, material: ReturnType<typeof glow>, order: number) => {
  const mesh = new Mesh(geometry, material)
  mesh.renderOrder = order
  mesh.frustumCulled = false
  group.add(mesh)
  return mesh
}
const instanced = (corners: number[], index: number[], values: Record<string, [number[], number]>) => {
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3))
  geometry.setIndex(index)
  for (const [name, [list, size]] of Object.entries(values)) {
    geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(list), size))
    geometry.instanceCount = list.length / size
  }
  return geometry
}
const square = [[-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3]] as const
const ribbon = (segments: number): [number[], number[]] => {
  const corners: number[] = [], index: number[] = []
  for (let i = 0; i <= segments; i++) {
    corners.push(i / segments, -1, 0, i / segments, 1, 0)
    if (i < segments) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  }
  return [corners, index]
}

/* Volvox */

const cellVertex = /* glsl */ `
  attribute vec3 aPlace; attribute vec4 aLook; // size, brightness, seed, daughter
  uniform float uRadius;
  varying vec2 vAt; varying vec3 vGreen, vLight; varying float vGlow, vSharp, vPixels, vSeed;
  void main() {
    vec4 view = modelViewMatrix * vec4(aPlace, 1.);
    float depth = max(-view.z, .02), behind = (depth - uFocus) / (uScale * uRadius);
    float real = aLook.x * uScale * uPixels / depth, blur = defocus(depth), size = sqrt(real * real + blur * blur + .5);
    vSharp = real / size; vPixels = size; vSeed = aLook.z; vAt = position.xy * 1.35;
    vec2 facing = normalize((normalMatrix * aPlace).xy + 1e-4);
    // Far cells catch the light from the side; it is the young ones that look truly green.
    vLight = mix(sideLight(facing), vec3(.80, 1., .72), .35);
    vGreen = mix(mix(vec3(.30, .92, .12), vec3(.62, .95, .16), fract(aLook.z * 7.)), vec3(.62, 1., .10), aLook.w);
    vGlow = aLook.y * vSharp * vSharp * mix(1.2, .30, smoothstep(-.9, 1.5, behind));
    gl_Position = projectionMatrix * view;
    gl_Position.xy += position.xy * 1.35 * size * 2. / uViewport * gl_Position.w;
    if (vGlow < .004 || depth < .25) gl_Position = vec4(2., 2., 2., 1.);
  }
`
const cellFragment = /* glsl */ `
  varying vec2 vAt; varying vec3 vGreen, vLight; varying float vGlow, vSharp, vPixels, vSeed;
  void main() {
    float r = length(vAt);
    if (r > 1.35) discard;
    float dot_ = exp(-r * r * 2.6), disc = smoothstep(1.08, .84, r) * (.45 + .75 * smoothstep(.45, .95, r));
    // Inside, the green part is a cup that opens outward.
    float grain = noise(vec3(vAt * 3.2, vSeed * 50.)), cup = smoothstep(-.5, .5, r - .2 + .4 * dot(vAt, vec2(cos(vSeed * 40.), sin(vSeed * 40.))));
    vec3 near = vGreen * (.18 + .75 * cup * grain) * smoothstep(1.02, .9, r) + (vGreen * .7 + vLight * .35) * smoothstep(.66, .92, r) * smoothstep(1.05, .97, r) * .9;
    near += vec3(1., .30, .08) * exp(-dot(vAt - vec2(.45, .35), vAt - vec2(.45, .35)) * 40.) * 1.2;
    vec3 far = mix(vLight, vGreen, .55) * mix(disc, dot_ * 1.7, smoothstep(4.5, 1.5, vPixels) + (1. - smoothstep(4.5, 1.5, vPixels)) * smoothstep(.5, .9, vSharp));
    gl_FragColor = vec4(mix(far, near, smoothstep(5., 10., vPixels) * smoothstep(.45, .85, vSharp)) * vGlow, 0.);
  }
`
/** The young colonies: balls of clear jelly that glow at the rim, softer the further they are from focus. */
const youngVertex = /* glsl */ `
  attribute vec3 aPlace; attribute vec2 aSize; // radius, seed
  uniform float uRadius;
  varying vec2 vAt; varying float vSoft, vDim, vSeed, vReach;
  void main() {
    vec4 view = modelViewMatrix * vec4(aPlace, 1.);
    float depth = max(-view.z, .02), real = aSize.x * uScale * uPixels / depth, blur = defocus(depth) * 1.5 + 1.;
    vReach = 1. + blur / real; vSoft = blur / real; vSeed = aSize.y; vAt = position.xy * vReach;
    vDim = mix(1.1, .42, smoothstep(-.7, 1.1, (depth - uFocus) / (uScale * uRadius)));
    gl_Position = projectionMatrix * view;
    gl_Position.xy += position.xy * vReach * real * 2. / uViewport * gl_Position.w;
  }
`
const youngFragment = /* glsl */ `
  varying vec2 vAt; varying float vSoft, vDim, vSeed, vReach;
  void main() {
    float r = length(vAt), body = smoothstep(1. + vSoft, 1. - vSoft * 1.2, r);
    if (body <= 0.) discard;
    float in_ = min(r, 1.), z = sqrt(max(0., 1. - in_ * in_));
    float rim = exp(-sq((1. - in_) / (.075 + vSoft * .9))) * mix(1., .55, clamp(vSoft * 5., 0., 1.));
    float side = .75 + .35 * dot(normalize(vAt + 1e-4), normalize(vec2(-.35, .9)));
    float mist = .72 + .4 * noise(vec3(vAt * 2.1, vSeed * 30.)) + .22 * noise(vec3(vAt * 21., vSeed * 9.));
    vec3 color = mix(vec3(.10, .17, .050), vec3(.20, .33, .035), pow(1. - z, .8)) * mist + vec3(.52, .90, .03) * rim * side * .85;
    gl_FragColor = vec4(color * body * vDim, body * .55 * vDim);
  }
`
/** Fine threads that join each cell to its neighbours. */
const threadVertex = /* glsl */ `
  attribute vec3 aFrom, aTo;
  uniform float uRadius;
  varying float vAcross, vGlow;
  void main() {
    vec4 a = modelViewMatrix * vec4(aFrom, 1.), b = modelViewMatrix * vec4(aTo, 1.), view = mix(a, b, position.x);
    float depth = max(-view.z, .02), real = .32 * uScale * uPixels / depth, blur = defocus(depth), size = sqrt(real * real + blur * blur + .4);
    vec2 side = normalize((b.xy - a.xy).yx * vec2(-1., 1.) + 1e-6);
    vAcross = position.y * 1.6; vGlow = real / size * mix(1., .12, smoothstep(-.9, .9, (depth - uFocus) / (uScale * uRadius)));
    gl_Position = projectionMatrix * view;
    gl_Position.xy += side * position.y * 1.6 * size * 2. / uViewport * gl_Position.w;
  }
`
const threadFragment = /* glsl */ `
  varying float vAcross, vGlow;
  void main() { gl_FragColor = vec4(vec3(.24, .46, .42) * exp(-vAcross * vAcross * 2.2) * vGlow * .85, 0.); }
`
/** Two whips on every cell. Together they roll the ball forward. */
const whipVertex = /* glsl */ `
  attribute vec3 aRoot; attribute vec2 aWhip; // side, seed
  uniform float uClock, uRadius;
  varying float vAcross, vAlong, vGlow;
  vec3 at(float s) {
    vec3 up = normalize(aRoot), back = normalize(vec3(-1., .35 * aRoot.z / uRadius, -.35 * aRoot.y / uRadius)), sweep = normalize(back - up * dot(back, up) + 1e-4), wide = cross(up, sweep);
    float beat = 6.2832 * (uClock - dot(aRoot, vec3(1., .3, .2)) / 150. + aWhip.y * .12);
    float lean = .15 + .75 * sin(beat) - s * .9 * cos(beat - .6);
    return aRoot + up * 2.5 + ${volvox.whip.toFixed(1)} * s * (up * cos(lean) + sweep * sin(lean) + wide * aWhip.x * (.28 + .25 * s));
  }
  void main() {
    vec4 a = modelViewMatrix * vec4(at(position.x), 1.), b = modelViewMatrix * vec4(at(position.x + .05), 1.);
    float depth = max(-a.z, .02), real = .22 * uScale * uPixels / depth, blur = defocus(depth), size = sqrt(real * real + blur * blur + .42);
    vec2 side = normalize((b.xy - a.xy).yx * vec2(-1., 1.) + 1e-6);
    vec3 n = normalize(normalMatrix * aRoot);
    float limb = 1. - abs(dot(n, normalize(-a.xyz)));
    vAcross = position.y * 1.6; vAlong = position.x; vGlow = real / size * (.10 + 1.5 * smoothstep(.62, .97, limb));
    gl_Position = projectionMatrix * a;
    gl_Position.xy += side * position.y * 1.6 * size * 2. / uViewport * gl_Position.w;
  }
`
const whipFragment = /* glsl */ `
  varying float vAcross, vAlong, vGlow;
  void main() { gl_FragColor = vec4(mix(vec3(.60, .90, .70), vec3(.55, .75, 1.), vAlong) * exp(-vAcross * vAcross * 2.2) * vGlow * smoothstep(1., .6, vAlong), 0.); }
`
const gelVertex = /* glsl */ `
  varying vec3 vNormal, vView;
  void main() { vec4 view = modelViewMatrix * vec4(position, 1.); vNormal = normalMatrix * normal; vView = view.xyz; gl_Position = projectionMatrix * view; }
`
const gelFragment = /* glsl */ `
  varying vec3 vNormal, vView;
  void main() {
    vec3 n = normalize(vNormal); float edge = max(1. - abs(dot(n, normalize(-vView))), 0.);
    gl_FragColor = vec4(mix(sideLight(normalize(n.xy + 1e-4)), vec3(.4, .8, .7), .25) * (pow(edge, 6.) * .30 + pow(edge, 1.5) * .022), 0.);
  }
`

/** Points spread evenly over a ball. */
const onBall = (count: number, radius: number, random: () => number, loose: number) => Array.from({ length: count }, (_, i) => {
  const y = 1 - 2 * (i + 0.5) / count, r = Math.sqrt(1 - y * y), a = i * 2.399963
  return new Vector3(r * Math.cos(a), y, r * Math.sin(a)).multiplyScalar(radius).add(new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(loose)).setLength(radius)
})

function createVolvox(shared: Optics, detail: number): Resident {
  const random = seeded(5), group = new Group(), add = adder(group), radius = volvox.length / 2
  const cells = onBall(Math.round(volvox.cells), radius, random, 6)
  const place: number[] = [], look: number[] = []
  for (const cell of cells) { place.push(cell.x, cell.y, cell.z); look.push(2.5 + random() * 0.8, 0.30 + random() ** 2 * 0.75, random(), 0) }
  const daughters: { at: Vector3; size: number }[] = []
  // Young colonies hang in the rear half, away from the front end.
  for (let guard = 0; daughters.length < 7 && guard < 4000; guard++) {
    const size = 36 + random() * 20, at = new Vector3(-random() * 0.95 + 0.18, random() * 2 - 1, random() * 2 - 1).multiplyScalar(radius)
    if (at.length() < radius - size - 12 && daughters.every(other => other.at.distanceTo(at) > other.size + size + 5)) daughters.push({ at, size })
  }
  for (const { at, size } of daughters) for (const cell of onBall(Math.round(size * size * 0.26 * (0.6 + 0.4 * detail)), size, random, 2)) {
    cell.add(at); place.push(cell.x, cell.y, cell.z); look.push(1.5 + random() * 0.4, 0.10 + random() * 0.10, random(), 1)
  }
  const young = instanced([...square[0]], [...square[1]], { aPlace: [daughters.flatMap(({ at }) => [at.x, at.y, at.z]), 3], aSize: [daughters.flatMap(({ size }) => [size, random()]), 2] })
  const r = { value: radius }, clock = { value: 0 }
  add(new SphereGeometry(radius + 5, 72, 48), glow(shared, { vertexShader: gelVertex, fragmentShader: gelFragment }), 7)
  add(young, glow(shared, { vertexShader: youngVertex, fragmentShader: youngFragment, uniforms: { uRadius: r } }), 8)
  const from: number[] = [], to: number[] = []
  cells.forEach((cell, i) => {
    const near = cells.map((other, j) => ({ j, d: other.distanceToSquared(cell) })).sort((a, b) => a.d - b.d).slice(1, 6)
    for (const { j } of near) if (j > i) { from.push(cell.x, cell.y, cell.z); to.push(cells[j]!.x, cells[j]!.y, cells[j]!.z) }
  })
  const [line, lineIndex] = ribbon(1)
  add(instanced(line, lineIndex, { aFrom: [from, 3], aTo: [to, 3] }), glow(shared, { vertexShader: threadVertex, fragmentShader: threadFragment, side: DoubleSide, uniforms: { uRadius: r } }), 8)
  const root: number[] = [], whip: number[] = []
  for (const cell of cells) for (const side of [-1, 1]) { root.push(cell.x, cell.y, cell.z); whip.push(side, random()) }
  const [lash, lashIndex] = ribbon(7)
  add(instanced(lash, lashIndex, { aRoot: [root, 3], aWhip: [whip, 2] }), glow(shared, { vertexShader: whipVertex, fragmentShader: whipFragment, side: DoubleSide, uniforms: { uClock: clock, uRadius: r } }), 9)
  add(instanced([...square[0]], [...square[1]], { aPlace: [place, 3], aLook: [look, 4] }), glow(shared, { vertexShader: cellVertex, fragmentShader: cellFragment, uniforms: { uRadius: r } }), 10)

  const at = new Vector3(), axis = new Vector3(0.9, 0.42, 0.1).normalize(), lay = new Quaternion().setFromUnitVectors(X, axis)
  let turned = 0.6, along = 0
  const biggest = daughters.reduce((best, daughter) => daughter.at.z > best.at.z ? daughter : best, daughters[0]!)
  return {
    id: 'volvox', group, at, front: radius * 0.94, face: new Quaternion(), spots: { daughter: biggest.at.clone(), member: cells[Math.round(cells.length * 0.36)]! },
    update(seconds) {
      turned = (turned + seconds * volvox.turn * Math.PI * 2) % (Math.PI * 2)
      along += seconds * 0.05
      clock.value = (clock.value + seconds * volvox.beat) % 1000
      at.set(-560 + Math.sin(along) * 150, -540 + Math.sin(along * 0.7) * 110, 300 + Math.cos(along) * 120)
      group.position.copy(at)
      group.quaternion.copy(lay).multiply(new Quaternion().setFromAxisAngle(X, turned))
    },
  }
}

/* Euglena */

const spindle = (t: number) => euglena.width / 2 * (1 - (1 - clamp(t / 0.34)) ** 2.3) ** 0.62 * (1 - clamp((t - 0.42) / 0.58) ** 1.65) ** 1.05
/** Living pigment: grainy, and the edge keeps its own colour. */
const pigmentFragment = /* glsl */ `
  varying vec3 vNormal, vView, vLocal, vColor; varying float vKind;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float facing = abs(dot(n, v)), edge = max(1. - facing, 0.);
    float grain = .55 + .55 * noise(vLocal * 2.3) + .35 * noise(vLocal * 6.);
    float key = max(dot(n, normalize(vec3(-.45, .70, .55))), 0.);
    vec3 color = vColor * (.05 + .30 * key) * grain + (vColor * .8 + .10 * sideLight(normalize(n.xy + 1e-4))) * (pow(edge, 3.) * .34 + smoothstep(.70, .93, edge) * .30);
    gl_FragColor = vec4(color, .66);
  }
`
const euglenaPoint = (t: number, turn: number, depth: number, out = new Vector3()) => {
  const r = spindle(t) * depth, bow = 1.5 * Math.sin((t - 0.1) * Math.PI * 1.15)
  return out.set(euglena.length * (0.5 - t), r * Math.cos(turn) + bow, r * Math.sin(turn))
}
function tube(point: (t: number, turn: number, out: Vector3) => Vector3, along: number, around: number) {
  const positions: number[] = [], normals: number[] = [], grid: number[] = [], index: number[] = []
  const p = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3()
  for (let i = 0; i <= along; i++) {
    const t = 0.5 - 0.5 * Math.cos(Math.PI * i / along)
    for (let j = 0; j <= around; j++) {
      const turn = j / around * Math.PI * 2, near = clamp(t, 0.002, 0.998)
      point(t, turn, p); positions.push(p.x, p.y, p.z)
      point(near + 0.0015, turn, a).sub(point(near - 0.0015, turn, b)); point(near, turn + 0.01, c).sub(point(near, turn - 0.01, d))
      a.cross(c).normalize().negate(); normals.push(a.x, a.y, a.z)
      grid.push(t, turn)
      if (i < along && j < around) { const q = i * (around + 1) + j, r = q + around + 1; index.push(q, r, q + 1, r, r + 1, q + 1) }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3))
  geometry.setAttribute('aGrid', new BufferAttribute(new Float32Array(grid), 2))
  geometry.setIndex(index)
  return geometry
}
const skinVertex = /* glsl */ `
  attribute vec2 aGrid;
  varying vec3 vNormal, vView, vLocal; varying vec2 vGrid;
  void main() { vec4 view = modelViewMatrix * vec4(position, 1.); vNormal = normalMatrix * normal; vView = view.xyz; vLocal = position; vGrid = aGrid; gl_Position = projectionMatrix * view; }
`
/** A supple coat of strips that wind round the body. */
const coatFragment = /* glsl */ `
  uniform float uFront;
  varying vec3 vNormal, vView, vLocal; varying vec2 vGrid;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float edge = max(1. - abs(dot(n, v)), 0.);
    vec3 light = mix(sideLight(normalize(n.xy + 1e-4)), vec3(.62, 1., .50), .45);
    vec3 color = light * (pow(edge, 4.5) * .75 + smoothstep(.86, .985, edge) * 1.1) * mix(.4, 1., uFront);
    float strip = vGrid.y * ${(40 / (Math.PI * 2)).toFixed(4)} + vGrid.x * 34.;
    float wide = max(fwidth(strip), 1e-3), line_ = smoothstep(.17 + wide, .17 - wide, abs(fract(strip) - .5)) * smoothstep(.7, .25, wide);
    color += light * line_ * (.045 + .30 * edge * edge) * uFront;
    color += vec3(.012, .050, .020) * (.4 + noise(vLocal * .5)) * uFront;
    gl_FragColor = vec4(color, .16 * uFront);
  }
`
const lashVertex = /* glsl */ `
  uniform float uClock, uRoll;
  varying float vAcross, vAlong, vGlow, vPixels, vSharp;
  vec3 at(float s) {
    vec3 p = vec3(${(euglena.length / 2 - 0.5).toFixed(2)}, .1, 0.);
    float side = uRoll + .7 * sin(6.2832 * uClock);
    vec3 out_ = vec3(0., cos(side), sin(side)), wide = vec3(0., -sin(side), cos(side));
    const int STEPS = 26;
    for (int i = 0; i < STEPS; i++) {
      float q = (float(i) + .5) / float(STEPS);
      float piece = clamp(s * float(STEPS) - float(i), 0., 1.);
      if (piece <= 0.) break;
      // It leaves at the front, bends round and trails beside the body while waves run along it.
      float bend = 2.25 * smoothstep(.04, .42, q) + .85 * sin(6.2832 * (q * 1.7 - uClock)) * smoothstep(.0, .3, q);
      float twist = .55 * cos(6.2832 * (q * 1.7 - uClock)) * smoothstep(.05, .4, q);
      p += (vec3(cos(bend), 0., 0.) + out_ * sin(bend) + wide * twist) * piece * ${(euglena.whip / 26).toFixed(4)};
    }
    return p;
  }
  void main() {
    vec4 a = modelViewMatrix * vec4(at(position.x), 1.), b = modelViewMatrix * vec4(at(min(1., position.x + .04)), 1.), c = modelViewMatrix * vec4(at(max(0., position.x - .04)), 1.);
    float depth = max(-a.z, .02), real = .2 * uScale * uPixels / depth, blur = defocus(depth) * .6, size = sqrt(real * real + blur * blur + .45);
    vec2 side = normalize((b.xy - c.xy).yx * vec2(-1., 1.) + 1e-6);
    vAcross = position.y * 1.6; vAlong = position.x; vSharp = real / size; vPixels = size; vGlow = vSharp;
    gl_Position = projectionMatrix * a;
    gl_Position.xy += side * position.y * 1.6 * size * 2. / uViewport * gl_Position.w;
  }
`
const lashFragment = /* glsl */ `
  varying float vAcross, vAlong, vGlow, vPixels, vSharp;
  void main() {
    float x = abs(vAcross), thread = exp(-x * x * 2.2), rod = smoothstep(1.08, .9, x) * (.42 + .85 * smoothstep(.45, .92, x));
    gl_FragColor = vec4(mix(vec3(.85, 1., .70), vec3(1.1, .92, .55), vAlong) * mix(thread, rod, smoothstep(3., 6., vPixels) * smoothstep(.55, .9, vSharp)) * vGlow * smoothstep(1., .9, vAlong) * 1.05, 0.);
  }
`

function createEuglena(shared: Optics): Resident {
  const random = seeded(12), group = new Group(), body = new Group(), add = adder(body), addOut = adder(group)
  group.add(body)
  const coat = tube((t, turn, out) => euglenaPoint(t, turn, 1, out), 130, 64)
  const inside: BufferGeometry[] = [], clear: BufferGeometry[] = []
  const ball = (at: Vector3, size: [number, number, number], turn: Quaternion) => {
    const geometry = new SphereGeometry(1, 26, 18)
    geometry.scale(...size); geometry.applyQuaternion(turn); geometry.translate(at.x, at.y, at.z)
    return geometry
  }
  const tilt = (amount: number) => new Quaternion().setFromAxisAngle(new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(), amount)
  // Chloroplasts: flat green discs packed under the coat.
  for (let i = 0; i < 34; i++) {
    const t = 0.2 + (i + random() * 0.6) / 34 * 0.6, turn = i * 2.4 + random() * 0.5, at = euglenaPoint(t, turn, 1 - 1.35 / Math.max(2, spindle(t)))
    const small = 0.62 + 0.38 * spindle(t) / (euglena.width / 2)
    inside.push(tint(ball(at, [(2.5 + random() * 0.7) * small, 0.72, (1.7 + random() * 0.4) * small], new Quaternion().setFromAxisAngle(X, turn).multiply(tilt(0.12))), random() < 0.7 ? [0.24, 0.90, 0.10] : [0.46, 0.92, 0.12], 1))
  }
  // Starch-like grains that glitter, the nucleus, the pocket at the front, and the red spot beside it.
  for (let i = 0; i < 26; i++) clear.push(tint(ball(euglenaPoint(0.24 + random() * 0.62, random() * 6.3, random() * 0.6), [0.7 + random() * 0.6, 0.35, 0.5], tilt(random() * 3)), [0.8, 0.95, 1], 0))
  inside.push(tint(ball(euglenaPoint(0.6, 0, 0), [3.0, 2.4, 2.4], new Quaternion()), [0.35, 0.55, 0.75], 1))
  clear.push(tint(ball(euglenaPoint(0.105, 0, 0), [2.3, 1.5, 1.5], new Quaternion()), [0.8, 0.95, 1], 0))
  const spot = euglenaPoint(0.135, 1.1, 0.62)
  for (let i = 0; i < 12; i++) inside.push(tint(ball(spot.clone().add(new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(1.7)), [0.7, 0.55, 0.55], new Quaternion()), [1.35, 0.09, 0.02], 1))
  const clock = { value: 0 }, roll = { value: 0 }
  add(coat, glow(shared, { vertexShader: skinVertex, fragmentShader: coatFragment, side: BackSide, uniforms: { uFront: { value: 0 } } }), 10)
  add(mergeGeometries(inside)!, glow(shared, { vertexShader: bubbleVertex, fragmentShader: pigmentFragment }), 11)
  add(mergeGeometries(clear)!, glow(shared, { vertexShader: bubbleVertex, fragmentShader: bubbleFragment }), 12)
  add(coat, glow(shared, { vertexShader: skinVertex, fragmentShader: coatFragment, side: FrontSide, uniforms: { uFront: { value: 1 } } }), 13)
  const [lash, lashIndex] = ribbon(90)
  const whip = new BufferGeometry()
  whip.setAttribute('position', new BufferAttribute(new Float32Array(lash), 3)); whip.setIndex(lashIndex)
  addOut(whip, glow(shared, { vertexShader: lashVertex, fragmentShader: lashFragment, side: DoubleSide, uniforms: { uClock: clock, uRoll: roll } }), 14)

  const at = new Vector3(), ahead = new Vector3(), face = new Quaternion()
  let along = 0.4, turned = 0
  const path = (s: number, out: Vector3) => out.set(640 + 260 * Math.sin(s), -520 + 70 * Math.sin(s * 2 + 1), 240 + 220 * Math.cos(s))
  const leaf = euglenaPoint(0.5, 1.8, 0.6), spots = { eye: spot.clone(), leaf: leaf.clone(), lash: new Vector3(euglena.length / 2 + 3, 0, 0) }
  return {
    id: 'euglena', group, at, front: 0, face, spots,
    update(seconds) {
      along += euglena.speed * seconds / 250
      turned = (turned + seconds * euglena.roll * Math.PI * 2) % (Math.PI * 2)
      clock.value = (clock.value + seconds * euglena.beat) % 1000
      roll.value = turned
      path(along, at); path(along + 0.01, ahead).sub(at).normalize()
      face.setFromAxisAngle(Y, Math.atan2(-ahead.z, ahead.x)).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.asin(clamp(ahead.y, -1, 1))))
      group.position.copy(at); group.quaternion.copy(face)
      body.quaternion.setFromAxisAngle(X, turned)
      spots.eye.copy(spot).applyQuaternion(body.quaternion); spots.leaf.copy(leaf).applyQuaternion(body.quaternion)
    },
  }
}

/* Diatoms */

/** Glass: bright edges, fine ribs, and the thin colours of a soap film. */
const glassFragment = /* glsl */ `
  uniform float uFront;
  varying vec3 vNormal, vView, vLocal; varying vec2 vGrid; varying float vKind;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float facing = abs(dot(n, v)), edge = max(1. - facing, 0.);
    vec3 light = sideLight(normalize(n.xy + 1e-4));
    vec3 film = .55 + .45 * cos(6.2832 * (facing * 1.25 + vGrid.x * .25 + vec3(.02, .30, .58)));
    float ribs, seam = 0., width_;
    if (vKind < .5) {
      // Navicula: ribs fan out from the middle; a slit runs down the centre of each face.
      float across = vLocal.y, lean = across * abs(across) * .02 * sign(vLocal.x);
      float x = (vLocal.x + lean) / .95; width_ = max(fwidth(x), 1e-3);
      ribs = smoothstep(.22 + width_, .22 - width_, abs(fract(x) - .5)) * smoothstep(.55, .2, width_);
      float gap = smoothstep(.35, .8, abs(across) - .55 * exp(-vLocal.x * vLocal.x * .10));
      ribs *= gap; seam = smoothstep(.20, .06, abs(across)) * smoothstep(.4, 1.2, abs(vLocal.x)) * smoothstep(.45, .75, facing);
    } else if (vKind < 1.5) {
      float x = vGrid.x * 62.; width_ = max(fwidth(x), 1e-3); ribs = smoothstep(.2 + width_, .2 - width_, abs(fract(x) - .5)) * smoothstep(.55, .2, width_) * .8;
    } else {
      // Cyclotella: a drum whose rim is ribbed like a coin.
      float r = length(vLocal.xy), x = atan(vLocal.y, vLocal.x) * 9.5; width_ = max(fwidth(x), 1e-3);
      ribs = smoothstep(.22 + width_, .22 - width_, abs(fract(x) - .5)) * smoothstep(.55, .2, width_) * smoothstep(6.6, 7.4, r);
      ribs += smoothstep(.62, .85, noise(vec3(vLocal.xy * 1.7, 2.))) * smoothstep(6.4, 5.4, r) * .5;
    }
    vec3 color = light * (pow(edge, 3.2) * .50 + smoothstep(.80, .97, edge) * .85) * mix(.45, 1., uFront);
    color += mix(film, vec3(.85, .95, 1.), .35) * ribs * (.13 + .30 * edge) * mix(.4, 1., uFront);
    color += film * (.020 + .05 * edge) + vec3(1., .95, .8) * seam * .42 * uFront;
    color += vec3(1.) * pow(max(dot(reflect(-v, n), normalize(vec3(-.5, .65, .57))), 0.), 40.) * .5 * uFront;
    gl_FragColor = vec4(color, .10 * uFront);
  }
`
const glassVertex = /* glsl */ `
  attribute vec2 aGrid; attribute float aKind;
  varying vec3 vNormal, vView, vLocal; varying vec2 vGrid; varying float vKind;
  void main() { vec4 view = modelViewMatrix * vec4(position, 1.); vNormal = normalMatrix * normal; vView = view.xyz; vLocal = position; vGrid = aGrid; vKind = aKind; gl_Position = projectionMatrix * view; }
`
const kinded = (geometry: BufferGeometry, kind: number) => { geometry.setAttribute('aKind', new BufferAttribute(new Float32Array(geometry.getAttribute('position').count).fill(kind), 1)); return geometry }

function createDiatoms(shared: Optics): Resident {
  const random = seeded(33), group = new Group()
  const glass = [glow(shared, { vertexShader: glassVertex, fragmentShader: glassFragment, side: BackSide, uniforms: { uFront: { value: 0 } } }), glow(shared, { vertexShader: glassVertex, fragmentShader: glassFragment, side: FrontSide, uniforms: { uFront: { value: 1 } } })] as const
  const filling = glow(shared, { vertexShader: bubbleVertex, fragmentShader: bubbleFragment })
  const shell = (geometry: BufferGeometry, contents: BufferGeometry[]) => {
    const one = new Group(), add = adder(one)
    add(geometry, glass[0], 10); add(mergeGeometries(contents)!, filling, 11); add(geometry, glass[1], 13)
    group.add(one)
    return one
  }
  const blob = (at: [number, number, number], size: [number, number, number], color: [number, number, number], kind: number) => {
    const geometry = new SphereGeometry(1, 28, 20); geometry.scale(...size); geometry.translate(...at); return tint(geometry, color, kind)
  }
  const amber: [number, number, number] = [1, 0.60, 0.10]

  // Navicula, the little boat.
  const half = 26, wide = 6.2
  const boat = kinded(tube((t, turn, out) => {
    const x = half * (1 - 2 * t), w = wide * (1 - Math.abs(x / half) ** 2.15) ** 0.82 + 0.02
    return out.set(x, w * Math.cos(turn), Math.sign(Math.sin(turn)) * Math.abs(Math.sin(turn)) ** 0.7 * Math.min(w, 3.6) * 0.95)
  }, 150, 60), 0)
  const navicula = shell(boat, [
    blob([0, 3.3, 0], [18, 1.25, 2.6], amber, 1), blob([0, -3.3, 0], [18, 1.25, 2.6], amber, 1),
    blob([0, 0, 0], [2.4, 2.1, 2], [0.45, 0.6, 0.8], 1), blob([10.5, 0.2, 0.4], [1.7, 1.6, 1.6], [1, 0.9, 0.6], 0), blob([-11, -0.2, -0.3], [1.9, 1.7, 1.7], [1, 0.9, 0.6], 0),
  ])

  // Asterionella, eight needles joined at one end into a star.
  const rod = 58, needles: BufferGeometry[] = [], freight: BufferGeometry[] = []
  for (let i = 0; i < 8; i++) {
    const needle = tube((t, turn, out) => {
      const w = 0.95 + 0.75 * Math.exp(-(((t - 0.02) / 0.035) ** 2)) + 0.5 * Math.exp(-(((t - 0.985) / 0.02) ** 2)), cap = Math.sqrt(Math.max(0, 1 - Math.max(0, (Math.abs(t - 0.5) - 0.485) / 0.015) ** 2))
      return out.set(3.2 + rod * t, w * cap * Math.cos(turn), w * cap * Math.sin(turn))
    }, 70, 16)
    const turn = new Matrix4().makeRotationZ(i / 8 * Math.PI * 2 + 0.1).multiply(new Matrix4().makeRotationY((random() - 0.5) * 0.35))
    needle.applyMatrix4(turn); needles.push(kinded(needle, 1))
    for (const at of [0.3, 0.42, 0.58, 0.7]) { const bit = blob([3 + rod * at, 0, 0], [3.1, 0.62, 0.62], amber, 1); bit.applyMatrix4(turn); freight.push(bit) }
  }
  const star = shell(mergeGeometries(needles)!, freight)

  // Cyclotella, a pillbox.
  const drum = kinded(tube((t, turn, out) => {
    const a = (t - 0.5) * Math.PI, flat = 10
    const r = flat * Math.min(1, Math.cos(a) * 1.9) ** 0.5, z = 3.1 * Math.sign(Math.sin(a)) * Math.min(1, Math.abs(Math.sin(a)) * 1.25) ** 0.8
    return out.set(r * Math.cos(turn), r * Math.sin(turn), -z)
  }, 60, 96), 2)
  const discs = Array.from({ length: 9 }, (_, i) => blob([Math.cos(i * 0.7) * 6.4, Math.sin(i * 0.7) * 6.4, (random() - 0.5) * 2], [1.7, 1.5, 0.8], amber, 1))
  const cyclotella = shell(drum, discs)

  const at = new Vector3(260, -930, 330)
  group.position.copy(at)
  // Side by side on a wide screen, one above the other on a tall one.
  const places = { wide: [[37, -20, 14], [-26, 6, -22], [56, 24, -4]], tall: [[14, -58, 14], [0, 14, -22], [-34, 82, -4]] } as const
  const stacked = new Vector3(), spots = { glass: new Vector3(), star: new Vector3(), drum: new Vector3() }
  let time = 0
  return {
    id: 'diatom', group, at, front: 6, face: new Quaternion(), spots,
    update(seconds, tall) {
      time += seconds
      ;[navicula, star, cyclotella].forEach((one, i) => one.position.fromArray(places.wide[i]!).lerp(stacked.fromArray(places.tall[i]!), tall))
      spots.glass.set(13, 3, 3).applyQuaternion(navicula.quaternion).add(navicula.position); spots.star.copy(star.position); spots.drum.copy(cyclotella.position)
      navicula.rotation.set(Math.sin(time * 0.32) * 0.75 + 0.25, Math.sin(time * 0.21) * 0.25, 0.30 + Math.sin(time * 0.13) * 0.08)
      star.rotation.set(0.35 + Math.sin(time * 0.17) * 0.25, 0.3 + Math.sin(time * 0.12) * 0.3, time * 0.07)
      cyclotella.rotation.set(0.5 + Math.sin(time * 0.24) * 0.5, -0.5 + Math.cos(time * 0.2) * 0.4, time * 0.1)
    },
  }
}

export function createResidents(shared: Optics, detail: number) {
  const all = [createVolvox(shared, detail), createEuglena(shared), createDiatoms(shared)]
  return {
    all, find: (id: ResidentId) => all.find(resident => resident.id === id),
    dispose() { for (const { group } of all) group.traverse(object => { if (object instanceof Mesh) { object.geometry.dispose(); (object.material as ReturnType<typeof glow>).dispose() } }) },
  }
}
