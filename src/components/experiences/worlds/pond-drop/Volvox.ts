/** A Volvox colony: about two thousand cells on a ball of clear jelly, with young colonies inside. */
import { Group, Quaternion, SphereGeometry, Vector3, DoubleSide } from 'three'
import { seeded } from './body'
import { volvox } from './model'
import { glow, type Optics } from './optics'
import { adder, instanced, ribbon, square, X, type Resident } from './resident'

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
    vAcross = position.y * 1.6; vGlow = real / size * smoothstep(.02, .06, real / size) * mix(1., .12, smoothstep(-.9, .9, (depth - uFocus) / (uScale * uRadius)));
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
    vAcross = position.y * 1.6; vAlong = position.x; vGlow = real / size * smoothstep(.02, .06, real / size) * (.10 + 1.5 * smoothstep(.62, .97, limb));
    gl_Position = projectionMatrix * a;
    gl_Position.xy += side * position.y * 1.6 * size * 2. / uViewport * gl_Position.w;
  }
`
const whipFragment = /* glsl */ `
  varying float vAcross, vAlong, vGlow;
  void main() { gl_FragColor = vec4(mix(vec3(.60, .90, .70), vec3(.55, .75, 1.), vAlong) * exp(-vAcross * vAcross * 2.2) * vGlow * smoothstep(1., .6, vAlong), 0.); }
`
const gelVertex = /* glsl */ `
  varying vec3 vNormal, vView; varying float vSoft;
  void main() { vec4 view = modelViewMatrix * vec4(position, 1.); vNormal = normalMatrix * normal; vView = view.xyz; float size = 200. * uScale * uPixels / max(-view.z, .05); vSoft = smoothstep(.02, .3, defocus(max(-view.z, .05)) / size); gl_Position = projectionMatrix * view; }
`
const gelFragment = /* glsl */ `
  varying vec3 vNormal, vView; varying float vSoft;
  void main() {
    vec3 n = normalize(vNormal); float edge = max(1. - abs(dot(n, normalize(-vView))), 0.);
    gl_FragColor = vec4(mix(sideLight(normalize(n.xy + 1e-4)), vec3(.4, .8, .7), .25) * mix(pow(edge, 6.) * .30 + pow(edge, 1.5) * .022, pow(edge, 2.) * smoothstep(1., .62, edge) * .11, vSoft), 0.);
  }
`

/** Points spread evenly over a ball. */
const onBall = (count: number, radius: number, random: () => number, loose: number) => Array.from({ length: count }, (_, i) => {
  const y = 1 - 2 * (i + 0.5) / count, r = Math.sqrt(1 - y * y), a = i * 2.399963
  return new Vector3(r * Math.cos(a), y, r * Math.sin(a)).multiplyScalar(radius).add(new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(loose)).setLength(radius)
})

export function createVolvox(shared: Optics, detail: number): Resident {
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
  // Cells are sorted into boxes first, so that each one only has to be compared with those close by.
  const boxes = new Map<string, number[]>(), box = 26, key = (x: number, y: number, z: number) => `${x},${y},${z}`
  const where = cells.map(({ x, y, z }) => [Math.floor(x / box), Math.floor(y / box), Math.floor(z / box)] as const)
  where.forEach((at, i) => { const name = key(...at), list = boxes.get(name); if (list) list.push(i); else boxes.set(name, [i]) })
  cells.forEach((cell, i) => {
    const [x, y, z] = where[i]!, close: number[] = []
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) close.push(...boxes.get(key(x + a, y + b, z + c)) ?? [])
    const near = close.map(j => ({ j, d: cells[j]!.distanceToSquared(cell) })).sort((a, b) => a.d - b.d).slice(1, 6)
    for (const { j } of near) if (j > i) { from.push(cell.x, cell.y, cell.z); to.push(cells[j]!.x, cells[j]!.y, cells[j]!.z) }
  })
  const [line, lineIndex] = ribbon(1)
  const threads = add(instanced(line, lineIndex, { aFrom: [from, 3], aTo: [to, 3] }), glow(shared, { vertexShader: threadVertex, fragmentShader: threadFragment, side: DoubleSide, uniforms: { uRadius: r } }), 8)
  const root: number[] = [], whip: number[] = []
  for (const cell of cells) for (const side of [-1, 1]) { root.push(cell.x, cell.y, cell.z); whip.push(side, random()) }
  const [lash, lashIndex] = ribbon(7)
  const whips = add(instanced(lash, lashIndex, { aRoot: [root, 3], aWhip: [whip, 2] }), glow(shared, { vertexShader: whipVertex, fragmentShader: whipFragment, side: DoubleSide, uniforms: { uClock: clock, uRadius: r } }), 9)
  add(instanced([...square[0]], [...square[1]], { aPlace: [place, 3], aLook: [look, 4] }), glow(shared, { vertexShader: cellVertex, fragmentShader: cellFragment, uniforms: { uRadius: r } }), 10)

  const at = new Vector3(), axis = new Vector3(0.9, 0.42, 0.1).normalize(), lay = new Quaternion().setFromUnitVectors(X, axis)
  let turned = 0.6, along = 0
  const biggest = daughters.reduce((best, daughter) => daughter.at.z > best.at.z ? daughter : best, daughters[0]!)
  return {
    id: 'volvox', group, at, size: radius + volvox.whip, fine: { wide: 0.32, meshes: [threads, whips] }, front: radius * 0.94, face: new Quaternion(), spots: { daughter: biggest.at.clone(), member: cells[Math.round(cells.length * 0.36)]! },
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
