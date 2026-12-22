/**
 * The motor at the root of a flagellum, built from measured protein structures.
 * Gold turns, blue holds still: the shaft and its rings run inside bearings that
 * are fixed in the cell wall. Eleven small stators sit in the inner membrane.
 * Protons falling through them turn them like water wheels, always the same way.
 * They mesh with the rim of the big ring from outside; when a signal protein
 * reshapes the ring, they mesh from inside, and the big ring turns back.
 *
 * Lengths are nanometres. The shaft is the y axis and out of the cell is up.
 * The structures and how they are laid together are described in SOURCE.md.
 */
import { gunzipSync } from 'fflate'
import {
  BufferAttribute, DataTexture, DoubleSide, FloatType, FrontSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, NearestFilter,
  PlaneGeometry, Quaternion, RGBAFormat, Vector3, type BufferGeometry, type IUniform,
} from 'three'
import { seeded } from './body'
import { crumbFragment, middleLine, motorSeat } from './Bacterium'
import { spriteVertex } from './Cell'
import { bacterium, mix, smooth, stators, statorTurn } from './model'
import { glow, type Optics } from './optics'

type Part = { name: string; vertices: number; indices: number; wide: boolean; position: number; normal: number; index: number; shift?: number; turned?: number; ring?: boolean; places?: number[] }
type Header = { slices: number; quantum: number; parts: Part[] }

/** Heights of the three layers of the cell's envelope. */
export const layers = { outer: 20.4, wall: 11.5, inner: -7.2 }

const gold: Record<string, [number, number, number]> = {
  rod: [1, 0.90, 0.68], hook: [1, 0.70, 0.27], collar: [1, 0.80, 0.42], mring: [0.98, 0.72, 0.36], mringOuter: [0.98, 0.72, 0.36],
  shaftB: [1, 0.84, 0.55], shaftE: [1, 0.78, 0.45], shaftF: [1, 0.86, 0.6], shaftC: [1, 0.82, 0.5], gateQ: [0.86, 0.62, 0.42], gateR: [0.86, 0.6, 0.4], gateP: [0.9, 0.66, 0.46],
  fliG: [1, 0.66, 0.16], fliM: [0.95, 0.43, 0.13], fliN1: [0.84, 0.28, 0.12], fliN2: [0.84, 0.28, 0.12], fliN3: [0.76, 0.22, 0.12], fliFend: [1, 0.80, 0.42],
}
const blue: Record<string, [number, number, number]> = { lring: [0.36, 0.60, 0.98], pring: [0.23, 0.42, 0.86] }

/** The same light on every protein: a key from the upper left, a cool fill, and a rim against the dark. */
const shade = /* glsl */ `
  varying vec3 vOut, vView, vColor; varying float vLight, vGlass;
  void main() {
    vec3 n = normalize(vOut), v = normalize(-vView);
    float facing = max(dot(n, v), 0.);
    float key = max(dot(n, normalize(vec3(-.48, .70, .53))), 0.), open = clamp(vLight, 0., 1.);
    vec3 color = vColor * (key * .92 * mix(.35, 1., open) + mix(vec3(.05, .07, .16), vec3(.26, .29, .36), .5 + .5 * n.y) * open);
    color += vColor * vColor * pow(1. - facing, 1.6) * .20 * open; // light that has soaked through
    color += vec3(.45, .68, 1.) * pow(1. - facing, 3.6) * .42 * mix(.2, 1., open);
    color += vec3(1., .95, .85) * pow(max(dot(reflect(-v, n), normalize(vec3(-.48, .70, .53))), 0.), 26.) * .13 * open;
    float far = smoothstep(-.35, 1.25, -vView.z - uFocus);
    color *= mix(1.12, .34, far);
    float glass = mix(1., .10 + .5 * pow(1. - facing, 2.2), vGlass);
    gl_FragColor = vec4(color * mix(1., .55, vGlass) * (vGlass > .01 ? glass * 1.5 : 1.), glass);
  }
`
const head = /* glsl */ `
  attribute vec4 aAt, aOut;
  uniform float uQuantum, uTurn; uniform vec3 uColor;
  varying vec3 vOut, vView, vColor; varying float vLight, vGlass;
  vec3 spin(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); }
  vec3 turn(vec4 q, vec3 p) { return p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p); }
  void finish(vec3 p, vec3 n) {
    vec4 view = modelViewMatrix * vec4(p, 1.);
    vOut = normalMatrix * n; vView = view.xyz;
    gl_Position = projectionMatrix * view;
  }
`
/** Copies of one protein, each with its own place. `uRound` parts turn with the shaft. */
const copies = /* glsl */ `
  ${head}
  attribute vec4 aFace; attribute vec3 aMove;
  uniform float uRound, uSee; uniform vec3 uToEye;
  void main() {
    vec3 p = turn(aFace, aAt.xyz * uQuantum) + aMove, n = turn(aFace, aOut.xyz);
    p = spin(p, uTurn * uRound); n = spin(n, uTurn * uRound);
    vColor = uColor * (.90 + .20 * hash(aMove)); vLight = aOut.w;
    // The bearings turn to glass on the side of the viewer, so the shaft shows.
    vGlass = uSee * smoothstep(-.05, .5, dot(normalize(p.xz + 1e-4), uToEye.xz));
    finish(p, n);
  }
`
/** The hook bends like a drinking straw while every protein in it goes round. */
const bent = /* glsl */ `
  ${head}
  attribute vec4 aFace; attribute vec3 aMove;
  uniform highp sampler2D uCurve;
  void main() {
    vec3 p = spin(turn(aFace, aAt.xyz * uQuantum) + aMove, uTurn), n = spin(turn(aFace, aOut.xyz), uTurn);
    float at = clamp((p.y - 14.) / 1.5, 0., 62.9); int k = int(at); float t = at - float(k);
    vec3 centre = mix(texelFetch(uCurve, ivec2(k, 0), 0).xyz, texelFetch(uCurve, ivec2(k + 1, 0), 0).xyz, t);
    vec3 across = mix(texelFetch(uCurve, ivec2(k, 1), 0).xyz, texelFetch(uCurve, ivec2(k + 1, 1), 0).xyz, t);
    vec3 other = mix(texelFetch(uCurve, ivec2(k, 2), 0).xyz, texelFetch(uCurve, ivec2(k + 1, 2), 0).xyz, t);
    vec3 up = cross(other, across);
    float along = p.y - 14. - at * 1.5;
    vec3 q = centre + across * p.x + other * p.z + up * along;
    vColor = uColor * (.88 + .24 * hash(aMove)); vLight = aOut.w; vGlass = 0.;
    finish(q, across * n.x + other * n.z + up * n.y);
  }
`
/** The switch ring: one slice of thirty-four, in either of its two shapes. */
const ring = /* glsl */ `
  ${head}
  attribute vec4 aShift, aTurned; attribute float aSlice;
  uniform float uShape, uSignal;
  void main() {
    vec3 p = aAt.xyz * uQuantum, n = aOut.xyz;
    if (uSignal > .5) {
      // The signal protein drifts in from below and settles on the ring.
      float late = smoothstep(0., 1., clamp(uShape * 1.9 - hash(vec3(aSlice, 3., 7.)) * .5, 0., 1.));
      p += (1. - late) * vec3(17., -13. - 6. * hash(vec3(aSlice)), 5. * sin(aSlice * 2.4));
      if (late <= .001) p = vec3(0., -9000., 0.);
    } else {
      float eased = smoothstep(.35, .85, uShape);
      p += aShift.xyz * uQuantum * eased; n = normalize(mix(n, aTurned.xyz, eased) + 1e-4);
    }
    float a = aSlice * ${(Math.PI * 2 / 34).toFixed(7)} + uTurn;
    vColor = uColor * (mod(aSlice, 2.) < .5 ? 1.08 : .84); vLight = aOut.w; vGlass = 0.;
    finish(spin(p, a), spin(n, a));
  }
`
/** Stators: small wheels that stay in their places in the membrane. */
const wheel = /* glsl */ `
  ${head}
  attribute float aWheel;
  uniform float uSpins[${stators}], uRadius, uHeight, uSpinning;
  void main() {
    float at = aWheel * ${(Math.PI * 2 / stators).toFixed(7)}, own = mix(-at, uSpins[int(aWheel)], uSpinning);
    vec3 p = spin(aAt.xyz * uQuantum, own), n = spin(aOut.xyz, own);
    // Its five blades differ a little in tone, so the turning shows.
    float blade = floor((atan(-aAt.z, aAt.x) + 3.1416) / 1.2566);
    vColor = uColor * (uSpinning > .5 ? (mod(blade, 5.) < .5 ? 1.5 : .74 + .14 * mod(blade, 2.)) : 1.); vLight = aOut.w; vGlass = 0.;
    p += vec3(cos(at) * uRadius, uHeight, -sin(at) * uRadius);
    finish(p, n);
  }
`

/** Fatty molecules standing side by side in two layers, cut open towards the viewer. */
const lipidVertex = /* glsl */ `
  attribute vec3 aFoot; attribute vec2 aKind; // height sign, seed
  uniform float uMiddle, uHole, uShow, uSpread, uRadius, uGuests; uniform vec3 uToEye;
  varying vec2 vAt; varying float vDim, vSeed;
  void main() {
    float away = length(aFoot.xz), front = dot(aFoot.xz, uToEye.xz);
    float a = atan(-aFoot.z, aFoot.x) / ${(Math.PI * 2 / stators).toFixed(6)};
    float around = (a - floor(a + .5)) * ${(Math.PI * 2 / stators).toFixed(6)};
    float clearing = length(vec2(away * cos(around) - uRadius, away * sin(around)));
    bool gone = away < uHole || front > .8 + 1.2 * sin(aKind.y * 6.28) || (uGuests > .5 && clearing < 3.0);
    vec3 p = vec3(aFoot.x, uMiddle + aKind.x * 1.95 + .22 * sin(aKind.y * 40.), aFoot.z);
    vec4 view = modelViewMatrix * vec4(p, 1.);
    vec3 down = normalize((modelViewMatrix * vec4(0., -aKind.x, 0., 0.)).xyz);
    vec2 axis = down.xy / max(length(down.xy), 1e-3), side = vec2(-axis.y, axis.x);
    float unit = length((modelViewMatrix * vec4(0., 1., 0., 0.)).xyz);
    float lying = length(down.xy);
    vAt = vec2(position.x * .62, position.y < 0. ? -.62 : mix(.62, 2.05, lying));
    view.xy += (side * vAt.x + axis * vAt.y) * unit;
    vSeed = aKind.y;
    vDim = uShow * smoothstep(uSpread, uSpread * .5, away) * mix(1., .30, smoothstep(-.2, 1.2, -view.z - uFocus)) * (.75 + .5 * fract(aKind.y * 17.));
    gl_Position = projectionMatrix * view;
    if (gone || vDim < .004) gl_Position = vec4(2., 2., 2., 1.);
  }
`
const lipidFragment = /* glsl */ `
  uniform vec3 uColor;
  varying vec2 vAt; varying float vDim, vSeed;
  void main() {
    float r = length(vAt) / .52;
    vec3 color; float solid;
    if (r < 1.) {
      vec3 n = vec3(vAt.x / .52, -vAt.y / .52, sqrt(1. - r * r));
      color = uColor * (.08 + .58 * max(dot(n, normalize(vec3(-.48, .70, .53))), 0.)) + vec3(.4, .6, 1.) * pow(r, 5.) * .10; solid = 1.;
    } else {
      float sway = .07 * sin(vAt.y * 5. + vSeed * 30.);
      float tail = min(abs(vAt.x - .20 - sway), abs(vAt.x + .20 - sway * .6));
      solid = smoothstep(.13, .07, tail) * step(.3, vAt.y) * smoothstep(2.05, 1.8, vAt.y);
      color = vec3(.30, .27, .22) * (.55 - .2 * vAt.y / 2.) * solid;
    }
    if (solid * vDim < .01) discard;
    gl_FragColor = vec4(color * vDim, solid * min(1., vDim * 2.));
  }
`

const sheetVertex = /* glsl */ `
  uniform float uMiddle, uEdge; uniform vec3 uToEye;
  varying vec3 vPlace, vView; varying vec2 vAt;
  void main() {
    vec3 right = vec3(uToEye.z, 0., -uToEye.x);
    vec3 p = right * position.x * 1700. + (uEdge > .5 ? vec3(0., position.y * 5.2, 0.) : -uToEye * (position.y + .5) * 520. + vec3(0., 2.4, 0.));
    vPlace = p; vAt = vec2(position.x * 1700., position.y * 5.2);
    // The cell is round, so its skins fall away on both sides of the long axis.
    p.y += uMiddle - sq(max(abs(p.z) - 92., 0.)) / ${(bacterium.width * 1000).toFixed(1)};
    vec4 view = modelViewMatrix * vec4(p, 1.); vView = view.xyz;
    gl_Position = projectionMatrix * view;
  }
`
const sheetFragment = /* glsl */ `
  uniform float uEdge, uNear, uShow; uniform vec3 uColor;
  varying vec3 vPlace, vView; varying vec2 vAt;
  void main() {
    float away = length(vPlace.xz), pixel = max(fwidth(vPlace.x), fwidth(vPlace.z)) + 1e-3;
    float bumps = mix(.5, noise(vec3(vPlace.xz * .8, uEdge)), smoothstep(2.4, .6, pixel)), patches = noise(vec3(vPlace.xz * .045, 3.)) * .5 + noise(vec3(vPlace.xz * .16, 7.)) * .5;
    vec3 color = uColor * (.16 + .20 * bumps + .16 * patches);
    if (uEdge > .5) color = mix(vec3(.17, .15, .12), uColor * .42, smoothstep(1.3, 1.9, abs(vAt.y)));
    float show = uShow * smoothstep(uNear * .55, uNear * .9, away) * smoothstep(840., 420., away) * smoothstep(300., 110., abs(vPlace.z)) * mix(1., .30, smoothstep(-.2, 1.2, -vView.z - uFocus));
    gl_FragColor = vec4(color * show, show);
  }
`

/** The cell wall: long sugar strands tied together, like a loose knit. */
const wallVertex = /* glsl */ `
  varying vec3 vPlace, vView;
  void main() { vec4 view = modelViewMatrix * vec4(position, 1.); vPlace = position; vView = view.xyz; gl_Position = projectionMatrix * view; }
`
const wallFragment = /* glsl */ `
  uniform vec3 uToEye; uniform float uShow, uSpread;
  varying vec3 vPlace, vView;
  void main() {
    vec2 p = vPlace.xz; float away = length(p);
    p += vec2(noise(vec3(p * .16, 1.)), noise(vec3(p * .16, 5.))) * 3.;
    float strand = abs(fract(p.y / 2.6) - .5) * 2.6, row = floor(p.y / 2.6);
    float tie = abs(fract(p.x / 4.4 + hash(vec3(row, 2., 3.))) - .5) * 4.4;
    float w = max(fwidth(p.y), .02);
    float net = max(smoothstep(.42 + w, .42 - w, strand), smoothstep(.26 + w, .26 - w, tie) * .7);
    float cut = smoothstep(1.2, -.6, dot(vPlace.xz, uToEye.xz) - 1.);
    float show = net * cut * uShow * smoothstep(12.1, 12.6, away) * smoothstep(uSpread, uSpread * .5, away) * mix(1., .35, smoothstep(-.2, 1.2, -vView.z - uFocus));
    gl_FragColor = vec4(vec3(.16, .30, .52) * show, show * .8);
  }
`

/** Protons: sparks that fall in through the stators. */
const protonVertex = /* glsl */ `
  attribute vec3 aRide; // stator, share of the way, seed
  uniform float uFlow, uRadius, uHeight, uShow;
  varying vec2 vAt; varying float vGlow;
  void main() {
    float t = fract(aRide.y + uFlow), at = aRide.x * ${(Math.PI * 2 / stators).toFixed(7)};
    float y = mix(17., -11.5, t), inside = smoothstep(8., 4.5, y) * smoothstep(-7., -3., y);
    // They wander in from all around, line up at the channel and scatter below.
    float loose = mix(7., 1.55, smoothstep(13., 5., y)) + 6. * smoothstep(-4., -11., y), turn_ = aRide.z * 6.283 + y * .25;
    vec3 p = vec3(cos(at) * uRadius + cos(turn_) * loose, uHeight + y, -sin(at) * uRadius + sin(turn_) * loose);
    vec4 view = modelViewMatrix * vec4(p, 1.);
    float unit = length((modelViewMatrix * vec4(0., 1., 0., 0.)).xyz), size = mix(.5, .66, inside);
    vAt = position.xy; vGlow = uShow * smoothstep(0., .12, t) * smoothstep(1., .85, t) * mix(1., .4, smoothstep(-.1, 1., -view.z - uFocus));
    view.xy += position.xy * size * unit * 1.9;
    view.z += 4.2 * unit * inside; // shine through the wheel they are passing
    gl_Position = projectionMatrix * view;
  }
`
const protonFragment = /* glsl */ `
  varying vec2 vAt; varying float vGlow;
  void main() { float r = length(vAt); gl_FragColor = vec4((vec3(.55, 1., .95) * exp(-r * r * 9.) * 2.2 + vec3(.10, .55, .60) * exp(-r * r * 3.) * .7) * vGlow * smoothstep(1., .8, r), 0.); }
`

const sprites = () => {
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  return geometry
}

async function load(url: string) {
  const answer = await fetch(url)
  if (!answer.ok) throw new Error(`${url}: ${answer.status}`)
  const bytes = new Uint8Array(await answer.arrayBuffer())
  // Some servers unpack .gz files on the way, others do not.
  const raw = bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes) : bytes
  const file = raw.byteOffset % 4 ? raw.slice() : raw
  const length = new DataView(file.buffer, file.byteOffset).getUint32(0, true)
  const start = file.byteOffset + 4 + length
  return { header: JSON.parse(new TextDecoder().decode(file.subarray(4, 4 + length))) as Header, buffer: file.buffer as ArrayBuffer, start }
}

const curvePoints = 64

export function createMotor(shared: Optics, detail: number) {
  const random = seeded(90)
  const group = new Group()
  group.matrixAutoUpdate = false
  // Sizes in here are nanometres, so this scene keeps its own scale.
  const optics = { ...shared, uScale: { value: 1 } } as Optics
  const turn = { value: 0 }, shape = { value: 0 }, show = { value: 0 }, flow = { value: 0 }, toEye = { value: new Vector3(0, 0, 1) }
  const wheelRadius = { value: 25.4 }, wheelHeight = { value: -9.8 }, spins = { value: new Float32Array(stators) }
  const curveData = new Float32Array(curvePoints * 3 * 4), curve = new DataTexture(curveData, curvePoints, 3, RGBAFormat, FloatType)
  curve.minFilter = curve.magFilter = NearestFilter
  const add = (geometry: BufferGeometry, material: ReturnType<typeof glow>, order: number) => {
    const mesh = new Mesh(geometry, material)
    mesh.renderOrder = order
    mesh.frustumCulled = false
    group.add(mesh)
    return mesh
  }
  const solid = (vertexShader: string, color: readonly number[], uniforms: Record<string, IUniform>, quantum: number) => glow(optics, {
    vertexShader, fragmentShader: shade, side: FrontSide, depthWrite: true, uniforms: { uQuantum: { value: quantum }, uTurn: turn, uColor: { value: new Vector3(...color) }, ...uniforms },
  })

  let gone = false
  const status = { ready: false, failed: false }
  const fetchParts = () => load('/assets/pond-drop/motor.bin.gz').then(({ header, buffer, start }) => {
    if (gone) return
    for (const part of header.parts) {
      const geometry = new InstancedBufferGeometry(), vectors = (at: number) => new BufferAttribute(new Int16Array(buffer, start + at, part.vertices * 4), 4)
      const directions = (at: number) => new BufferAttribute(new Int8Array(buffer, start + at, part.vertices * 4), 4, true)
      geometry.setAttribute('aAt', vectors(part.position))
      geometry.setAttribute('aOut', directions(part.normal))
      geometry.setIndex(new BufferAttribute(part.wide ? new Uint32Array(buffer, start + part.index, part.indices) : new Uint16Array(buffer, start + part.index, part.indices), 1))
      const numbered = (name: string, count: number) => { geometry.setAttribute(name, new InstancedBufferAttribute(Float32Array.from({ length: count }, (_, i) => i), 1)); geometry.instanceCount = count }
      if (part.name === 'motA' || part.name === 'motB') {
        numbered('aWheel', stators)
        const turning = part.name === 'motA'
        add(geometry, solid(wheel, turning ? [0.12, 0.70, 0.60] : [0.55, 0.72, 1], { uSpins: spins, uRadius: wheelRadius, uHeight: wheelHeight, uSpinning: { value: turning ? 1 : 0 } }, header.quantum), 33)
      } else if (part.ring) {
        numbered('aSlice', header.slices)
        const signal = part.name === 'cheY'
        if (part.shift !== undefined && part.turned !== undefined) { geometry.setAttribute('aShift', vectors(part.shift)); geometry.setAttribute('aTurned', directions(part.turned)) }
        add(geometry, solid(ring, signal ? [1, 0.28, 0.42] : gold[part.name]!, { uShape: shape, uSignal: { value: signal ? 1 : 0 } }, header.quantum), 32)
      } else {
        const places = part.places!, count = places.length / 7, face = new Float32Array(count * 4), move = new Float32Array(count * 3)
        for (let i = 0; i < count; i++) { face.set(places.slice(i * 7, i * 7 + 4), i * 4); move.set(places.slice(i * 7 + 4, i * 7 + 7), i * 3) }
        geometry.setAttribute('aFace', new InstancedBufferAttribute(face, 4))
        geometry.setAttribute('aMove', new InstancedBufferAttribute(move, 3))
        geometry.instanceCount = count
        const still = part.name in blue
        if (part.name === 'hook') add(geometry, solid(bent, gold.hook!, { uCurve: { value: curve } }, header.quantum), 32)
        else add(geometry, solid(copies, still ? blue[part.name]! : gold[part.name]!, { uRound: { value: still ? 0 : 1 }, uSee: { value: still ? 1 : 0 }, uToEye: toEye }, header.quantum), still ? 36 : 32)
      }
    }
    status.ready = true
  }).catch(() => { status.failed = true })

  // Membranes. The molecules are drawn a little larger than life, so there are fewer of them.
  const spread = 92
  for (const [middle, hole, color, guests] of [[layers.outer, 9.4, [0.34, 0.55, 0.95], 0], [layers.inner, 11.4, [0.26, 0.44, 0.86], 1]] as const) {
    const foot: number[] = [], kind: number[] = [], step = 1.02 / Math.sqrt(0.55 + 0.45 * detail)
    for (const up of [1, -1]) for (let x = -spread; x < spread; x += step) for (let z = -spread; z < spread; z += step * 0.87) {
      const px = x + (random() - 0.5) * step * 0.7, pz = z + (random() - 0.5) * step * 0.7, away = Math.hypot(px, pz)
      if (away < hole || away > spread || random() < smooth(40, spread, away) * 0.55) continue
      foot.push(px, 0, pz); kind.push(up, random())
    }
    const geometry = sprites()
    geometry.setAttribute('aFoot', new InstancedBufferAttribute(new Float32Array(foot), 3))
    geometry.setAttribute('aKind', new InstancedBufferAttribute(new Float32Array(kind), 2))
    geometry.instanceCount = foot.length / 3
    add(geometry, glow(optics, { vertexShader: lipidVertex, fragmentShader: lipidFragment, side: DoubleSide, depthWrite: true, uniforms: { uMiddle: { value: middle }, uHole: { value: hole }, uShow: show, uSpread: { value: spread }, uRadius: wheelRadius, uGuests: { value: guests }, uToEye: toEye, uColor: { value: new Vector3(...color) } } }), 34)
  }
  // Further out the skins are smooth sheets with a cut edge, which carry on where the single molecules end.
  const sheet = new PlaneGeometry(1, 1, 90, 36), rim = new PlaneGeometry(1, 1, 60, 1)
  for (const [middle, color] of [[layers.outer, [0.34, 0.55, 0.95]], [layers.inner, [0.26, 0.44, 0.86]]] as const) for (const [geometry, edge] of [[sheet, 0], [rim, 1]] as const)
    add(geometry, glow(optics, { vertexShader: sheetVertex, fragmentShader: sheetFragment, side: DoubleSide, uniforms: { uMiddle: { value: middle }, uEdge: { value: edge }, uNear: { value: spread }, uShow: show, uToEye: toEye, uColor: { value: new Vector3(...color) } } }), middle > 0 ? 31 : 30)
  const wall = new PlaneGeometry(spread * 2, spread * 2)
  wall.rotateX(-Math.PI / 2)
  wall.translate(0, layers.wall, 0)
  add(wall, glow(optics, { vertexShader: wallVertex, fragmentShader: wallFragment, side: DoubleSide, uniforms: { uToEye: toEye, uShow: show, uSpread: { value: spread } } }), 35)

  const ride: number[] = []
  for (let i = 0; i < stators; i++) for (let k = 0; k < 9; k++) ride.push(i, (k + random() * 0.7) / 9, random())
  const sparks = sprites()
  sparks.setAttribute('aRide', new InstancedBufferAttribute(new Float32Array(ride), 3))
  sparks.instanceCount = ride.length / 3
  add(sparks, glow(optics, { vertexShader: protonVertex, fragmentShader: protonFragment, uniforms: { uFlow: flow, uRadius: wheelRadius, uHeight: wheelHeight, uShow: show } }), 44)

  // The crowded inside of the cell, and what floats in the gap between the membranes.
  const place: number[] = [], look: number[] = [], tint: number[] = []
  for (let i = 0; i < 1100; i++) {
    const inside = i < 340 || i >= 420, wide = i >= 420, angle = random() * Math.PI * 2, away = wide ? 150 + Math.sqrt(random()) * 560 : (inside ? 34 : 24) + random() * 150
    const y = wide ? -30 - (Math.sin(angle) * away) ** 2 / (bacterium.width * 1000) - random() * 330 : inside ? -16 - random() * 80 : -2 + random() * 11
    place.push(Math.cos(angle) * away, y, Math.sin(angle) * away)
    const large = inside && random() < 0.22
    look.push(large ? 9 + random() * 2 : 1.6 + random() * 2, 0, (large ? 0.045 : 0.10) + random() * 0.07, random())
    tint.push(...(large ? [0.36, 0.62, 0.72] : random() < 0.5 ? [0.2, 0.5, 0.62] : [0.3, 0.42, 0.8]))
  }
  const crowd = sprites(), crowdGain = { value: 0 }
  crowd.setAttribute('aPlace', new InstancedBufferAttribute(new Float32Array(place), 3))
  crowd.setAttribute('aLook', new InstancedBufferAttribute(new Float32Array(look), 4))
  crowd.setAttribute('aColor', new InstancedBufferAttribute(new Float32Array(tint), 3))
  crowd.instanceCount = place.length / 3
  add(crowd, glow(optics, { vertexShader: spriteVertex, fragmentShader: crumbFragment, uniforms: { uGain: crowdGain } }), 45)

  const seat = new Vector3(), face = new Quaternion(), unface = new Quaternion(), point = new Vector3(), before = new Vector3(), after = new Vector3(), tangent = new Vector3(), across = new Vector3(), other = new Vector3()
  const spots = { stator: new Vector3(), ring: new Vector3(), rod: new Vector3(), bearing: new Vector3(), hook: new Vector3(), signal: new Vector3() }
  return {
    spots, group, show, flow, toEye, status,
    /** Starts fetching the proteins; called when the visitor gets near. */
    fetch() { this.fetch = () => {}; void fetchParts() },
    /** `unit` is view units per nanometre. */
    pose({ unit, roll, turned, loose, round, back }: { unit: number; roll: number; turned: number; loose: number; round: number; back: number }) {
      optics.uScale.value = unit
      turn.value = round
      shape.value = back
      crowdGain.value = show.value
      // The stators mesh with the ring: one of their five teeth for each of its thirty-four.
      const inward = smooth(0.35, 0.85, back)
      wheelRadius.value = mix(25.4, 17.6, inward)
      wheelHeight.value = mix(-9.8, -9.0, inward)
      for (let i = 0; i < stators; i++) spins.value[i] = statorTurn(round, i / stators * Math.PI * 2, inward) % (Math.PI * 2)
      motorSeat(roll, seat, face)
      unface.copy(face).invert()
      across.set(1, 0, 0)
      const local = (nanometres: number, out: Vector3) => {
        const s = (nanometres - layers.outer) / 1000
        return middleLine(0, s, roll, turned, loose, out).sub(seat).multiplyScalar(1000).applyQuaternion(unface).setY(out.y + layers.outer)
      }
      for (let k = 0; k < curvePoints; k++) {
        const y = 14 + k * 1.5
        local(y, point); local(y - 0.8, before); local(y + 0.8, after)
        tangent.subVectors(after, before).normalize()
        across.addScaledVector(tangent, -across.dot(tangent)).normalize()
        other.crossVectors(across, tangent)
        point.toArray(curveData, k * 4); across.toArray(curveData, (curvePoints + k) * 4); other.toArray(curveData, (curvePoints * 2 + k) * 4)
      }
      curve.needsUpdate = true
      // Dots keep to the side of the viewer.
      const { x, z } = toEye.value, step = Math.PI * 2 / stators, near = Math.round(Math.atan2(-(z * 0.45 - x * 0.89), x * 0.45 + z * 0.89) / step) * step
      spots.stator.set(Math.cos(near) * wheelRadius.value, wheelHeight.value + 5, -Math.sin(near) * wheelRadius.value)
      spots.ring.set(x * 20 - z * 7, -16, z * 20 + x * 7)
      spots.rod.set(x * 3, 1.5, z * 3)
      spots.bearing.set(x * 6 - z * 11, 16, z * 6 + x * 11)
      spots.signal.set(x * 17 + z * 8, -20, z * 17 - x * 8)
      local(24, spots.hook); spots.hook.x += z * 9; spots.hook.z -= x * 9
    },
    dispose() {
      gone = true
      curve.dispose()
      for (const mesh of group.children) if (mesh instanceof Mesh) { mesh.geometry.dispose(); (mesh.material as ReturnType<typeof glow>).dispose() }
    },
  }
}
