/**
 * Vorticella, a bell on a stalk. A ring of cilia around its mouth draws a whirl
 * of water that brings food. Touched, the muscle thread inside the stalk shortens
 * within a few thousandths of a second and winds the stalk up like a spring; it
 * takes seconds to let go again. The clock runs fast or slow to fit.
 *
 * Lengths are micrometres. The stalk is the y axis. Numbers from Ryu, Pepper,
 * Nagai & France 2017; the outline of the bell follows photographs.
 */
import { BackSide, BufferAttribute, BufferGeometry, DoubleSide, FrontSide, Group, Quaternion, SphereGeometry, TorusGeometry, Vector3, type IUniform } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { bubbleFragment, tint } from './Cell'
import { seeded } from './body'
import { mix, smooth, vorticella } from './model'
import { glow, type Optics } from './optics'
import { adder, instanced, ribbon, square, X, type Resident } from './resident'
import { weed } from './Weed'

/** The outline from the stalk to the middle of the mouth, wide open and drawn shut. */
const wideOpen = [[0, 1.9], [2, 3.4], [6, 7.2], [12, 11.4], [20, 14.8], [29, 16.6], [37, 16.6], [42.5, 17.6], [45.6, 19.8], [47, 20.2], [47.4, 18.6], [46.4, 16], [48.6, 13], [50.6, 7.5], [51.4, 0.01]] as const
const shut = [[0, 1.9], [1.5, 4.2], [5, 10], [10, 15], [17, 18.6], [24.5, 19.2], [31, 17], [36, 12.8], [39, 8.8], [40.4, 6.4], [41, 5], [41.2, 4], [41.3, 3], [41.3, 1.6], [41.3, 0.01]] as const
const along = (line: readonly (readonly [number, number])[], s: number) => {
  const at = Math.min(line.length - 1.001, Math.max(0, s * (line.length - 1))), i = Math.floor(at), t = at - i, get = (k: number) => line[Math.min(line.length - 1, Math.max(0, k))]!
  return [0, 1].map(k => { const a = get(i - 1)[k]!, b = get(i)[k]!, c = get(i + 1)[k]!, d = get(i + 2)[k]!; return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3) }) as [number, number]
}
function bell() {
  const rows = 84, around = 56, lists = { position: [] as number[], normal: [] as number[], aShut: [] as number[], aShutOut: [] as number[], aGrid: [] as number[] }, index: number[] = []
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= around; j++) {
    const s = i / rows, a = j / around * Math.PI * 2, c = Math.cos(a), d = Math.sin(a)
    for (const [line, place, out] of [[wideOpen, lists.position, lists.normal], [shut, lists.aShut, lists.aShutOut]] as const) {
      const [y, r] = along(line, s), [y1, r1] = along(line, Math.min(1, s + 0.004)), [y0, r0] = along(line, Math.max(0, s - 0.004)), size = Math.hypot(y1 - y0, r1 - r0) || 1
      place.push(Math.max(0, r) * c, y, Math.max(0, r) * d); out.push((y1 - y0) / size * c, -(r1 - r0) / size, (y1 - y0) / size * d)
    }
    lists.aGrid.push(s, a)
    if (i < rows && j < around) { const p = i * (around + 1) + j, q = p + around + 1; index.push(p, q, p + 1, q, q + 1, p + 1) }
  }
  const geometry = new BufferGeometry()
  for (const [name, list] of Object.entries(lists)) geometry.setAttribute(name, new BufferAttribute(new Float32Array(list), name === 'aGrid' ? 2 : 3))
  geometry.setIndex(index)
  return geometry
}
/** The stalk: straight while it rests, a tight spring when it has snapped. Its length along the thread stays the same. */
const turns = 5
export function stalk(coil: number) {
  const radius = mix(0.75, vorticella.stalk * 0.955 / (Math.PI * 2 * turns), coil)
  return { radius, height: Math.sqrt(vorticella.stalk ** 2 - (Math.PI * 2 * turns * radius) ** 2) }
}

const bellVertex = /* glsl */ `
  attribute vec3 aShut, aShutOut; attribute vec2 aGrid;
  uniform float uShut;
  varying vec3 vNormal, vView, vLocal; varying vec2 vGrid;
  void main() {
    vec4 view = modelViewMatrix * vec4(mix(position, aShut, uShut), 1.);
    vNormal = normalMatrix * mix(normal, aShutOut, uShut); vView = view.xyz; vLocal = position; vGrid = aGrid;
    gl_Position = projectionMatrix * view;
  }
`
const bellFragment = /* glsl */ `
  uniform float uFront;
  varying vec3 vNormal, vView, vLocal; varying vec2 vGrid;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float facing = abs(dot(n, v)), edge = max(1. - facing, 0.);
    vec3 light = mix(sideLight(normalize(n.xy + 1e-4)), vec3(.60, .80, 1.), .30);
    vec3 color = light * (pow(edge, 4.) * .62 + smoothstep(.83, .98, edge) * .95) * mix(.4, 1., uFront);
    // Fine rings all the way round, like threads on a screw.
    float ring = vLocal.y * 1.05, wide = max(fwidth(ring), 1e-3), line_ = smoothstep(.16 + wide, .16 - wide, abs(fract(ring) - .5)) * smoothstep(.6, .2, wide);
    color += light * line_ * (.035 + .16 * edge) * uFront * step(vGrid.x, .66);
    float murk = noise(vLocal * .17) * .6 + noise(vLocal * .45 + 4.) * .4;
    color += vec3(.020, .045, .085) * murk * (.4 + facing) * uFront;
    // The rim of the mouth is thick and shines.
    color += light * exp(-sq((vGrid.x - .645) / .03)) * .38 * mix(.5, 1., uFront);
    gl_FragColor = vec4(color, .20 * uFront);
  }
`
const insideVertex = /* glsl */ `
  attribute vec3 aColor; attribute float aKind;
  uniform float uShut;
  varying vec3 vNormal, vView, vLocal, vColor; varying float vKind;
  void main() {
    vec4 view = modelViewMatrix * vec4(position * vec3(1., mix(1., .80, uShut), 1.), 1.);
    vNormal = normalMatrix * normal; vView = view.xyz; vLocal = position; vColor = aColor; vKind = aKind;
    gl_Position = projectionMatrix * view;
  }
`
const stalkVertex = /* glsl */ `
  attribute vec2 aOn; // along, around
  uniform float uCoil, uHeight, uThick, uInner;
  varying vec3 vNormal, vView; varying float vAlong, vAround;
  vec3 middle(float s) {
    float a = ${(Math.PI * 2 * turns).toFixed(4)} * s, r = uCoil * smoothstep(0., .07, s) * smoothstep(1., .93, s);
    vec3 p = vec3(r * cos(a), uHeight * s, r * sin(a));
    if (uInner > .5) { float b = -s * 34.; p += vec3(cos(b), 0., sin(b)) * .85; } // the muscle winds the other way inside
    return p;
  }
  void main() {
    vec3 p = middle(aOn.x), ahead = normalize(middle(min(1., aOn.x + .004)) - middle(max(0., aOn.x - .004)));
    vec3 side = normalize(cross(ahead, vec3(.31, .12, .94))), other = cross(side, ahead), out_ = side * cos(aOn.y) + other * sin(aOn.y);
    vec4 view = modelViewMatrix * vec4(p + out_ * uThick, 1.);
    vNormal = normalMatrix * out_; vView = view.xyz; vAlong = aOn.x; vAround = aOn.y;
    gl_Position = projectionMatrix * view;
  }
`
const stalkFragment = /* glsl */ `
  uniform float uInner, uFire;
  varying vec3 vNormal, vView; varying float vAlong, vAround;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float edge = max(1. - abs(dot(n, v)), 0.), key = max(dot(n, normalize(vec3(-.45, .70, .55))), 0.);
    if (uInner > .5) {
      // Gold, like everything in this drop that pushes or turns. It flares when it fires.
      vec3 color = vec3(1., .66, .20) * (.16 + .62 * key + uFire * .9) + vec3(1., .85, .5) * pow(edge, 3.) * .3;
      gl_FragColor = vec4(color, .9);
      return;
    }
    vec3 light = mix(sideLight(normalize(n.xy + 1e-4)), vec3(.55, .80, 1.), .4);
    gl_FragColor = vec4(light * (pow(edge, 2.6) * .55 + smoothstep(.7, .96, edge) * .45) + vec3(.012, .03, .05), .12);
  }
`
const hairVertex = /* glsl */ `
  attribute vec3 aHair; // angle, band, seed
  uniform float uClock, uShut, uSmear; // at full speed they beat faster than a screen can show
  varying float vAcross, vAlong, vGlow, vPush;
  vec3 at(float s) {
    float a = aHair.x, inner = 1. - aHair.y;
    vec3 out_ = vec3(cos(a), 0., sin(a)), way = vec3(-sin(a), 0., cos(a)), up = vec3(0., 1., 0.);
    float beat = 6.2832 * (uClock - a / 6.2832 * 9. + aHair.z * .02), push = sin(beat) * (1. - uSmear);
    // The inner circle beats upright and drives the water; the outer one lies flat and strains it.
    float lean = mix(.95, .30, inner) + mix(.10, .28, inner) * cos(beat) * (1. - uSmear), sway = push * mix(.35, .72, inner) - s * .8 * cos(beat - .5) * inner * (1. - uSmear);
    vec3 dir = normalize(up * cos(lean) + out_ * sin(lean) + way * sway);
    vec3 root = mix(mix(out_ * 19.8 + up * 46.8, out_ * 15.6 + up * 47., inner), out_ * 3.6 + up * 40., uShut);
    return root + dir * s * mix(${(vorticella.cilium * 0.66).toFixed(1)}, ${vorticella.cilium.toFixed(1)}, inner) * (1. - uShut * .96) * mix(1., .92, s);
  }
  void main() {
    vec4 a = modelViewMatrix * vec4(at(position.x), 1.), b = modelViewMatrix * vec4(at(position.x + .06), 1.);
    float depth = max(-a.z, .02), real = .17 * uScale * uPixels / depth, blur = defocus(depth) * .7 + uSmear * 1.6 * uScale * uPixels / depth * position.x, size = sqrt(real * real + blur * blur + .45);
    vec2 side = normalize((b.xy - a.xy).yx * vec2(-1., 1.) + 1e-6);
    vPush = smoothstep(-.2, .9, sin(6.2832 * (uClock - aHair.x / 6.2832 * 9.))) * (1. - aHair.y) * (1. - uSmear * .6);
    vAcross = position.y * 1.6; vAlong = position.x; vGlow = real / size * (1. - uShut * .8) * mix(1., .55, smoothstep(0., 40., (depth - uFocus) / uScale));
    gl_Position = projectionMatrix * a;
    gl_Position.xy += side * position.y * 1.6 * size * 2. / uViewport * gl_Position.w;
  }
`
const hairFragment = /* glsl */ `
  varying float vAcross, vAlong, vGlow, vPush;
  void main() { gl_FragColor = vec4(mix(vec3(.42, .68, 1.), vec3(1.25, .88, .42), vPush) * exp(-vAcross * vAcross * 2.2) * vGlow * smoothstep(1., .55, vAlong) * 1.15, 0.); }
`
/** Crumbs carried round by the whirl above the mouth: down through the middle, out over the rim and up again. */
const whirlVertex = /* glsl */ `
  attribute vec4 aRide; // around, how wide the loop, where on it, size
  uniform float uFlow, uShut;
  varying vec2 vAt; varying float vGlow, vWarm;
  vec3 at(float back) {
    float wide = mix(9., 33., aRide.y), t = aRide.z * 6.2832 - (uFlow - back) / wide;
    return vec3(cos(aRide.x) * (38. + wide * cos(t)), 64. + wide * 1.15 * sin(t), sin(aRide.x) * (38. + wide * cos(t)));
  }
  void main() {
    vec4 view = modelViewMatrix * vec4(at(0.), 1.), past = modelViewMatrix * vec4(at(3.2), 1.);
    float depth = max(-view.z, .05), real = aRide.w * uScale * uPixels / depth, blur = defocus(depth), size = sqrt(real * real + blur * blur + .5);
    vec2 trail = (view.xy - past.xy) * uPixels / depth, along = normalize(trail + 1e-5), side = vec2(-along.y, along.x);
    vAt = position.xy; vWarm = step(.7, fract(aRide.w * 37.)); vGlow = real / size * (1. - uShut);
    gl_Position = projectionMatrix * view;
    gl_Position.xy += (along * position.x * (size + length(trail) * .5) * 1.4 + side * position.y * size * 1.4) * 2. / uViewport * gl_Position.w;
  }
`
const whirlFragment = /* glsl */ `
  varying vec2 vAt; varying float vGlow, vWarm;
  void main() { float r = length(vAt); gl_FragColor = vec4(mix(vec3(.36, .66, .95), vec3(1., .78, .42), vWarm) * exp(-r * r * 3.2) * smoothstep(1., .75, r) * vGlow * .85, 0.); }
`

const tubeOn = (rows: number, sides: number) => {
  const on: number[] = [], index: number[] = []
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= sides; j++) {
    on.push(i / rows, j / sides * Math.PI * 2)
    if (i < rows && j < sides) { const p = i * (sides + 1) + j, q = p + sides + 1; index.push(p, p + 1, q, q, p + 1, q + 1) }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('aOn', new BufferAttribute(new Float32Array(on), 2)); geometry.setAttribute('position', new BufferAttribute(new Float32Array(on.length / 2 * 3), 3)); geometry.setIndex(index)
  return geometry
}

export function createVorticella(shared: Optics, detail: number): Resident {
  const random = seeded(23), group = new Group(), at = new Vector3(), clock = { value: 0 }, flow = { value: 0 }, smear = { value: 0 }
  const skin = bell(), sheath = tubeOn(150, 10), thread = tubeOn(190, 6)
  const each = [{ x: 4, z: 6, tall: 0.8, lean: 0.05, late: 0 }, { x: -66, z: -8, tall: 0.44, lean: 0.17, late: 0.006 }, { x: 70, z: -10, tall: 0.6, lean: -0.2, late: 0.0035 }].map(({ x, z, tall, lean, late }, which) => {
    const root = new Group(), head = new Group(), addRoot = adder(root), addHead = adder(head)
    const closed = { value: 0 }, coil = { value: 0.75 }, height = { value: vorticella.stalk }, fire = { value: 0 }
    const parts: BufferGeometry[] = []
    const ball = (place: [number, number, number], size: number, color: [number, number, number], kind: number) => { const geometry = new SphereGeometry(size, 24, 16); geometry.translate(...place); parts.push(tint(geometry, color, kind)) }
    const horseshoe = new TorusGeometry(8.2, 2.1, 12, 48, 4.1); horseshoe.rotateX(1.1); horseshoe.rotateY(which * 2 + 0.6); horseshoe.translate(0, 27, 0); parts.push(tint(horseshoe, [0.42, 0.56, 0.95], 1))
    for (let i = 0; i < 7; i++) { const a = random() * 6.3, y = 12 + random() * 24, r = random() * (y > 18 ? 9.5 : 4); ball([Math.cos(a) * r, y, Math.sin(a) * r], 1.7 + random() * 1.5, ([[1, 0.66, 0.2], [0.6, 0.85, 0.24], [1, 0.48, 0.16]] as [number, number, number][])[i % 3]!, 1) }
    ball([Math.cos(which + 2) * 8, 38, Math.sin(which + 2) * 8], 3.4, [0.7, 0.9, 1], 0)
    const own = { uShut: closed }, rod = { uCoil: coil, uHeight: height, uFire: fire }
    addRoot(sheath, glow(shared, { late: true, vertexShader: stalkVertex, fragmentShader: stalkFragment, side: BackSide, uniforms: { ...rod, uThick: { value: vorticella.thick / 2 }, uInner: { value: 0 } } }), 8)
    addRoot(thread, glow(shared, { late: true, vertexShader: stalkVertex, fragmentShader: stalkFragment, side: FrontSide, depthWrite: true, uniforms: { ...rod, uThick: { value: 0.62 }, uInner: { value: 1 } } }), 8.1)
    addRoot(sheath, glow(shared, { late: true, vertexShader: stalkVertex, fragmentShader: stalkFragment, side: FrontSide, uniforms: { ...rod, uThick: { value: vorticella.thick / 2 }, uInner: { value: 0 } } }), 8.2)
    const hairs: number[] = []
    for (const [count, band] of [[Math.round(130 * (0.6 + 0.4 * detail)), 0], [Math.round(110 * (0.6 + 0.4 * detail)), 1]] as const) for (let i = 0; i < count; i++) hairs.push(i / count * Math.PI * 2, band, random())
    const [strip, stripIndex] = ribbon(8), skinOf = (front: number) => glow(shared, { late: true, vertexShader: bellVertex, fragmentShader: bellFragment, side: front ? FrontSide : BackSide, uniforms: { ...own, uFront: { value: front } } })
    addHead(skin, skinOf(0), 10)
    addHead(mergeGeometries(parts)!, glow(shared, { late: true, vertexShader: insideVertex, fragmentShader: bubbleFragment, uniforms: own }), 11)
    addHead(skin, skinOf(1), 13)
    addHead(instanced(strip, stripIndex, { aHair: [hairs, 3] }), glow(shared, { late: true, vertexShader: hairVertex, fragmentShader: hairFragment, side: DoubleSide, uniforms: { ...own, uClock: clock, uSmear: smear } as Record<string, IUniform> }), 14)
    const rides: number[] = []
    for (let i = 0; i < Math.round((which ? 34 : 80) * detail); i++) rides.push(random() * Math.PI * 2, random(), random(), 0.35 + random() ** 2 * 0.9)
    addHead(instanced([...square[0]], [...square[1]], { aRide: [rides, 4] }), glow(shared, { late: true, vertexShader: whirlVertex, fragmentShader: whirlFragment, uniforms: { ...own, uFlow: flow } }), 15)
    root.position.set(x, Math.sqrt(weed.radius ** 2 - z ** 2) - 1.5, z); root.scale.setScalar(tall < 0.5 ? 0.86 : 1); root.add(head); group.add(root)
    return { root, head, closed, coil, height, fire, tall, lean, late, wound: 0 }
  })
  at.copy(weed.bar.at)
  group.position.copy(at)
  at.y += 70

  // Real seconds since it was touched, or less than zero while nothing happens.
  let spent = -1, waiting = 0, sway = 0, pace = Math.log(vorticella.slow)
  const spots = { whirl: new Vector3(), stalk: new Vector3(), thread: new Vector3(-38, 0, weed.radius) }
  const wound = (time: number) => time < 0 ? 0 : smooth(0, vorticella.snap, time) * (1 - smooth(0.5, 0.5 + vorticella.release, time))
  return {
    id: 'vorticella', late: true, group, at, size: 190, front: 0, face: new Quaternion().setFromAxisAngle(X, -0.2), spots,
    poke() { if (spent < 0 && waiting <= 0) waiting = 0.7 },
    busy: () => spent >= 0 || waiting > 0,
    slow: () => Math.exp(pace),
    update(seconds, tall, shown) {
      at.x = weed.bar.at.x + mix(-14, 9, tall)
      // First the clock slows down, then it snaps; once it has, the clock runs at its true pace while the stalk lets go.
      const goal = waiting > 0 || (spent >= 0 && spent < vorticella.snap * 1.6) ? vorticella.snapSlow : spent >= 0 && spent < 0.4 + vorticella.release ? 1 : vorticella.slow
      pace += (Math.log(goal) - pace) * (1 - Math.exp(-shown * (goal === 1 ? 2.4 : 5)))
      if (waiting > 0) { waiting -= shown; if (waiting <= 0) spent = 0 } else if (spent >= 0) { spent += seconds; if (spent > 0.6 + vorticella.release) spent = -1 }
      smear.value = smooth(0.15, 0.5, vorticella.beat * seconds)
      clock.value = (clock.value + seconds * vorticella.beat) % 1000
      flow.value = (flow.value + seconds * vorticella.current) % 100000
      sway += shown
      each.forEach((one, i) => {
        const now = spent < 0 ? 0 : wound(spent - one.late), { radius, height } = stalk(now)
        one.fire.value = spent < 0 ? 0 : Math.exp(-(((spent - one.late - vorticella.snap * 0.5) / (vorticella.snap * 0.8)) ** 2))
        one.coil.value = radius; one.height.value = height * mix(one.tall, 1, now * 0.6)
        // The bell shuts with the snap and opens again only near the end.
        one.closed.value = spent < 0 ? 0 : smooth(0, vorticella.snap, spent - one.late) * (1 - smooth(0.45 + vorticella.release * 0.45, 0.5 + vorticella.release, spent))
        one.root.rotation.set(Math.sin(sway * 0.5 + i * 2) * 0.03, 0, one.lean * (1 - now * 0.5) + Math.sin(sway * 0.37 + i) * 0.035)
        one.head.position.y = one.height.value
        one.head.rotation.set(0, now * 2.2, Math.sin(sway * 0.45 + i * 1.7) * 0.05 - one.lean * 0.4)
      })
      const first = each[0]!
      spots.whirl.set(mix(20, 6, first.closed.value), mix(47, 40, first.closed.value), 6).applyEuler(first.head.rotation).add(first.head.position).applyEuler(first.root.rotation).add(first.root.position)
      spots.stalk.set(0, first.height.value * 0.5, 2).applyEuler(first.root.rotation).add(first.root.position)
      spots.thread.set(-38, 0, weed.radius)
    },
  }
}
