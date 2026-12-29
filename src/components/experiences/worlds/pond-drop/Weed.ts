/**
 * The two green threads of the pond. Spirogyra is slippery: a row of glass tubes,
 * each with a green ribbon wound round its wall, which is a chloroplast. The water
 * bear walks along it. Cladophora has no slime, so others can settle on it: small
 * diatoms, and the Vorticella. Its chloroplast is a net spread over the wall.
 * Neither is ever alone: more of the first lies about as a loose tangle, and the
 * second comes down from the leaf and branches.
 * Lengths are micrometres; the sizes are typical ones.
 */
import { BackSide, BufferAttribute, BufferGeometry, CatmullRomCurve3, DoubleSide, FrontSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix4, Quaternion, SphereGeometry, Vector3, type ShaderMaterial } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seeded } from './body'
import { glow, type Optics } from './optics'
import { adder } from './resident'

export const weed = { radius: 17, cell: 88, /** A closed loop of Spirogyra to walk on, and a straight piece of Cladophora to live on. */ loop: { y: 700, radius: 476 }, bar: { at: new Vector3(40, 985, -60), cells: 9 } }

type Spot = readonly [number, number, number]
/** The rest of the tangle: threads that come in from the edge of the drop, run along under the loop for a while and leave again. The water bear walks above them. */
const tangle: readonly (readonly Spot[])[] = [
  [[-1190, 850, -330], [-820, 735, -270], [-545, 655, -60], [-405, 648, 235], [-130, 645, 450], [230, 600, 560], [570, 520, 560], [870, 450, 400]],
  [[1190, 800, 260], [860, 735, 180], [610, 680, -50], [415, 650, -240], [120, 645, -458], [-250, 645, -400], [-480, 600, -90], [-590, 560, 200], [-780, 500, 430], [-1010, 470, 520]],
  [[-1060, 920, -540], [-640, 770, -740], [-100, 690, -820], [420, 735, -740], [900, 870, -450]],
  [[-300, 545, -980], [-190, 580, -680], [-60, 605, -440], [70, 630, -60], [250, 625, 250], [520, 610, 440], [820, 620, 480], [1140, 680, 420]],
  [[-720, 640, -640], [-420, 560, -430], [-90, 515, -130], [170, 540, 190], [120, 560, 500], [-200, 525, 660], [-560, 460, 620], [-800, 380, 430]],
  [[1080, 560, -430], [740, 555, -590], [380, 590, -690], [90, 690, -640], [-150, 740, -560]],
]
/** How the straight piece hangs in the drop: down from the leaf, on past its other end, and out into branches. */
const boughs: readonly { slim: number; line: readonly Spot[] }[] = [
  { slim: 1, line: [[110, 2120, -160], [-190, 1760, -470], [-620, 1390, -580], [-860, 1130, -400], [-730, 1010, -160], [-470, 985, -66], [-356, 985, -60]] },
  { slim: 1, line: [[436, 985, -60], [550, 986, -64], [740, 1020, -140], [900, 1120, -300]] },
  { slim: 0.8, line: [[-262, 978, -72], [-150, 945, -140], [30, 880, -300], [270, 845, -430], [520, 850, -480]] },
  { slim: 0.8, line: [[355, 993, -55], [470, 1040, -20], [620, 1130, 50], [810, 1215, 60]] },
  { slim: 0.8, line: [[-722, 1016, -146], [-650, 1090, -50], [-610, 1220, 40], [-630, 1350, 100]] },
  { slim: 0.8, line: [[-612, 1384, -580], [-390, 1300, -670], [-70, 1265, -720], [220, 1300, -690]] },
  { slim: 0.8, line: [[640, 994, -92], [760, 930, -70], [860, 830, 30], [920, 700, 140]] },
]
const along = (line: readonly Spot[]) => new CatmullRomCurve3(line.map(point => new Vector3(...point)))
/** All of them as lines, to check that they stay in the water and out of the way. */
export const strands = [...tangle, ...boughs.map(({ line }) => line)].map(along)

const place = /* glsl */ `
  attribute vec3 aAt; attribute vec4 aFace, aBend; // how much it curves, seed, how thick and how long against the usual
  vec3 turn(vec4 q, vec3 p) { return p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p); }
  vec3 lay(vec3 p) { p *= aBend.wzz; return aAt + turn(aFace, p - vec3(0., 0., aBend.x * p.x * p.x * .5)); }
  uniform float uAside;
  // Out of focus it only grows fainter; near the plane in focus it is all there. The threads nobody lives on
  // step back once the lens is with somebody, and keep out of the way right in front of it.
  float clear(float depth) {
    float real = 17. * uScale * uPixels / depth, visiting = smoothstep(.0014, .0034, uScale) * uAside;
    return sq(real / (real + defocus(depth) * mix(2.2, 7., visiting))) * smoothstep(.1, .55, uInside) * mix(1., smoothstep(.55, .85, depth / uFocus), uAside);
  }
`
const wallVertex = /* glsl */ `
  ${place}
  varying vec3 vNormal, vView, vLocal; varying float vClear, vSeed;
  void main() {
    vec4 view = modelViewMatrix * vec4(lay(position), 1.);
    vNormal = normalMatrix * turn(aFace, normal); vView = view.xyz; vLocal = position; vSeed = aBend.y; vClear = clear(max(-view.z, .05));
    gl_Position = projectionMatrix * view;
  }
`
const wallFragment = /* glsl */ `
  uniform float uFront;
  varying vec3 vNormal, vView, vLocal; varying float vClear, vSeed;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float edge = max(1. - abs(dot(n, v)), 0.), end = ${(weed.cell / 2).toFixed(1)} - abs(vLocal.x);
    vec3 light = mix(sideLight(normalize(n.xy + 1e-4)), vec3(.62, .95, .85), .45);
    vec3 color = light * (pow(edge, 5.) * .55 + smoothstep(.86, .98, edge) * .60) * mix(.4, 1., uFront);
    // Cross walls between one cell and the next.
    color += light * (smoothstep(1.3, .2, end) * .30 + smoothstep(5., 0., end) * .05) * mix(.6, 1., uFront);
    color += vec3(.010, .035, .025) * uFront * (.5 + noise(vLocal * .16 + vSeed * 9.));
    gl_FragColor = vec4(color, .10 * uFront) * vClear;
  }
`
const bandVertex = /* glsl */ `
  ${place}
  attribute vec2 aOn;
  varying vec3 vNormal, vView, vLocal; varying vec2 vOn; varying float vClear, vSeed;
  void main() {
    float a = aBend.y * 6.2832, c = cos(a), s = sin(a);
    mat3 roll = mat3(1., 0., 0., 0., c, s, 0., -s, c);
    vec4 view = modelViewMatrix * vec4(lay(roll * position), 1.);
    vNormal = normalMatrix * turn(aFace, roll * normal); vView = view.xyz; vLocal = position; vOn = aOn; vSeed = aBend.y; vClear = clear(max(-view.z, .05));
    gl_Position = projectionMatrix * view;
  }
`
const bandFragment = /* glsl */ `
  varying vec3 vNormal, vView, vLocal; varying vec2 vOn; varying float vClear, vSeed;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    if (dot(n, v) < 0.) n = -n;
    float edge = 1. - dot(n, v), key = max(dot(n, normalize(vec3(-.45, .70, .55))), 0.), far = smoothstep(-6., 14., (-vView.z - uFocus) / uScale);
    float grain = noise(vLocal * .9) * .6 + noise(vLocal * 2.3) * .4, rim = smoothstep(.62, .98, abs(vOn.y));
    vec3 color = mix(vec3(.008, .070, .012), vec3(.12, .52, .035), clamp(key * .8 + (grain - .5) * .7, 0., 1.));
    color += vec3(.36, .95, .20) * (rim * .34 + pow(edge, 3.) * .25);
    // Beads of stored starch sit along the middle of the ribbon.
    float bead = fract(vOn.x * 7.5 + vSeed * 3.) - .5, r = length(vec2(bead * 11.5, vOn.y * 5.2));
    color += vec3(.70, .95, .55) * (smoothstep(1.5, .9, r) * .16 + exp(-sq((r - 1.3) / .30)) * .34);
    gl_FragColor = vec4(color * mix(1., .58, far), mix(.72, .5, far)) * vClear;
  }
`
/** The green net of Cladophora: the holes are where the cell shows through, and the knots carry grains of starch. */
const netVertex = wallVertex.replace('lay(position)', 'lay(position * vec3(.955, .90, .90))')
const netFragment = /* glsl */ `
  uniform float uFront;
  varying vec3 vNormal, vView, vLocal; varying float vClear, vSeed;
  vec2 spot(vec2 c) { c.y = mod(c.y, 13.); return vec2(hash(vec3(c, vSeed * 90.)), hash(vec3(c.yx + 7., vSeed * 90.))); }
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    if (uFront < .5) n = -n;
    vec2 p = vec2(vLocal.x / 7.2, atan(vLocal.z, vLocal.y) / 6.28318 * 13.), c = floor(p), f = p - c;
    float a = 9., b = 9.;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec2 o = vec2(i, j); float d = length(o + spot(c + o) * .8 + .1 - f);
      if (d < a) { b = a; a = d; } else b = min(b, d);
    }
    float soft = max(fwidth(a) * 1.4, .02), wide = .17 + .13 * noise(vLocal * .22), net = smoothstep(wide + soft, wide - soft, b - a) * smoothstep(.2, 3., ${(weed.cell / 2).toFixed(1)} - abs(vLocal.x));
    float key = max(dot(n, normalize(vec3(-.45, .70, .55))), 0.), edge = max(1. - abs(dot(n, v)), 0.), grain = noise(vLocal * 1.7) * .6 + noise(vLocal * 4.) * .4;
    vec3 color = mix(vec3(.012, .085, .020), vec3(.13, .46, .06), clamp(key * .8 + (grain - .5) * .8, 0., 1.)) + vec3(.30, .85, .25) * (smoothstep(.0, wide, b - a) * .20 + pow(edge, 3.) * .20);
    float grainAt = smoothstep(.055, .03, b - a) * smoothstep(.62, .74, a);
    color += vec3(.75, 1., .62) * grainAt * .35;
    gl_FragColor = vec4(color * mix(.42, 1., uFront), .78) * net * vClear;
  }
`
/** Little diatoms that live on the wall, golden brown in a shell of glass. */
const crustVertex = /* glsl */ `
  attribute vec3 aTone;
  varying vec3 vNormal, vView, vLocal, vTone; varying float vClear;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.);
    float depth = max(-view.z, .05), real = 17. * uScale * uPixels / depth;
    vNormal = normalMatrix * normal; vView = view.xyz; vLocal = position; vTone = aTone; vClear = sq(real / (real + defocus(depth) * 2.2));
    gl_Position = projectionMatrix * view;
  }
`
const crustFragment = /* glsl */ `
  varying vec3 vNormal, vView, vLocal, vTone; varying float vClear;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float edge = max(1. - abs(dot(n, v)), 0.), key = max(dot(n, normalize(vec3(-.45, .70, .55))), 0.), middle = smoothstep(.12, .30, abs(vTone.x));
    vec3 color = vec3(.55, .30, .06) * (.10 + .6 * key) * mix(.45, 1., middle) * (.7 + .5 * noise(vLocal * 1.6)) + sideLight(normalize(n.xy + 1e-4)) * (pow(edge, 3.) * .40 + smoothstep(.78, .96, edge) * .40);
    gl_FragColor = vec4(color, .75) * vClear;
  }
`

/** Diatoms in the thread's own place, thickest where two cells meet. */
function crust(random: () => number) {
  const { at, cells } = weed.bar, up = new Vector3(0, 1, 0), pieces: BufferGeometry[] = []
  for (let i = 0; i < 74; i++) {
    const cell = Math.floor(random() * cells), joint = random() < 0.45, x = (cell - cells / 2) * weed.cell + (joint ? (random() - 0.5) * 16 : random() * weed.cell), a = random() * Math.PI * 2, long = 3.6 + random() * 4.6, out = new Vector3(0, Math.cos(a), Math.sin(a))
    const ball = new SphereGeometry(1, 20, 12), tone = new Float32Array(ball.getAttribute('position').count * 3), place = ball.getAttribute('position')
    for (let k = 0; k < place.count; k++) { const u = place.getX(k), wide = 1 - 0.35 * u * u; tone[k * 3] = u; place.setXYZ(k, u * long, place.getY(k) * 1.5 * wide, place.getZ(k) * long * 0.27 * wide) }
    ball.setAttribute('aTone', new BufferAttribute(tone, 3)); ball.deleteAttribute('uv'); ball.computeVertexNormals()
    ball.applyQuaternion(new Quaternion().setFromAxisAngle(up, random() * 3.2)); ball.applyQuaternion(new Quaternion().setFromUnitVectors(up, out))
    ball.translate(at.x + x, at.y + out.y * (weed.radius + 0.9), at.z + out.z * (weed.radius + 0.9)); pieces.push(ball)
  }
  return mergeGeometries(pieces)!
}

function wall(along = 22, around = 40) {
  const positions: number[] = [], normals: number[] = [], index: number[] = []
  for (let i = 0; i <= along; i++) for (let j = 0; j <= around; j++) {
    const x = Math.sin((i / along - 0.5) * Math.PI) * weed.cell / 2, a = j / around * Math.PI * 2, waist = 1 - 0.05 * Math.exp(-(((weed.cell / 2 - Math.abs(x)) / 3) ** 2))
    positions.push(x, Math.cos(a) * weed.radius * waist, Math.sin(a) * weed.radius * waist); normals.push(0, Math.cos(a), Math.sin(a))
    if (i < along && j < around) { const p = i * (around + 1) + j, q = p + around + 1; index.push(p, p + 1, q, q, p + 1, q + 1) }
  }
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3)); geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3)); geometry.setIndex(index)
  return geometry
}
function band(along = 168, across = 6) {
  const turns = 2.75, positions: number[] = [], on: number[] = [], index: number[] = []
  for (let i = 0; i <= along; i++) for (let j = 0; j <= across; j++) {
    const u = i / along, v = j / across * 2 - 1, a = u * turns * Math.PI * 2, teeth = 1 + 0.16 * Math.sin(a * 5.3) + 0.12 * Math.sin(a * 11.7 + 1), end = Math.min(1, u * 14, (1 - u) * 14)
    const x = (u - 0.5) * (weed.cell - 17) + v * 5.4 * teeth * end, turn = a - v * 0.13, r = weed.radius - 2.4 - 0.9 * v * v
    positions.push(x, Math.cos(turn) * r, Math.sin(turn) * r); on.push(u * turns, v)
    if (i < along && j < across) { const p = i * (across + 1) + j, q = p + across + 1; index.push(p, q, p + 1, q, q + 1, p + 1) }
  }
  const plain = new BufferGeometry()
  plain.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3)); plain.setIndex(index); plain.computeVertexNormals()
  const geometry = new InstancedBufferGeometry()
  geometry.setAttribute('position', plain.getAttribute('position')); geometry.setAttribute('normal', plain.getAttribute('normal')); geometry.setAttribute('aOn', new BufferAttribute(new Float32Array(on), 2)); geometry.setIndex(index)
  return geometry
}

/** A place on the loop: `angle` around it, with the direction of walking. */
export function onLoop(angle: number, at: Vector3, ahead: Vector3) {
  ahead.set(-Math.sin(angle), 0, -Math.cos(angle))
  return at.set(Math.cos(angle) * weed.loop.radius, weed.loop.y, -Math.sin(angle) * weed.loop.radius)
}

type Cell = { at: Vector3; face: Quaternion; curve: number; slim: number; long: number }
/** Cells end to end along a line, each bent the way the line bends there. */
function cellsAlong(line: CatmullRomCurve3, slim: number): Cell[] {
  const length = line.getLength(), count = Math.round(length / weed.cell), step = 0.25 / count
  return Array.from({ length: count }, (_, i) => {
    const u = (i + 0.5) / count, at = line.getPointAt(u), before = line.getPointAt(u - step), after = line.getPointAt(u + step)
    const ahead = after.clone().sub(before).normalize(), inward = after.add(before).addScaledVector(at, -2), reach = length * step
    inward.addScaledVector(ahead, -inward.dot(ahead))
    const curve = inward.length() / reach ** 2
    const side = curve > 1e-5 ? inward.normalize().negate() : new Vector3(0, 0, 1).addScaledVector(ahead, -ahead.z).normalize()
    return { at, face: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(ahead, new Vector3().crossVectors(side, ahead), side)), curve, slim, long: length / count / weed.cell }
  })
}

export function createWeed(shared: Optics, detail: number) {
  const random = seeded(61), all = new Group(), at = new Vector3(), ahead = new Vector3(), side = new Vector3(), up = new Vector3(0, 1, 0)
  const threads = [
    { count: Math.round(2 * Math.PI * weed.loop.radius / weed.cell), curve: 1 / weed.loop.radius, lay: (i: number, n: number) => onLoop((i + 0.5) / n * Math.PI * 2, at, ahead) },
    { count: weed.bar.cells, curve: 0, lay: (i: number, n: number) => { ahead.set(1, 0, 0); return at.copy(weed.bar.at).addScaledVector(ahead, (i + 0.5 - n / 2) * weed.cell) } },
  ].map(({ count, curve, lay }) => ({
    net: curve === 0, home: true,
    cells: Array.from({ length: count }, (_, i): Cell => {
      lay(i, count); side.crossVectors(ahead, up).normalize()
      return { at: at.clone(), face: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(ahead, up, side)), curve, slim: 1, long: 1 }
    }),
  })).concat(
    tangle.slice(0, detail < 1 ? 4 : undefined).map(line => ({ net: false, home: false, cells: cellsAlong(along(line), 1) })),
    [{ net: true, home: false, cells: boughs.flatMap(({ line, slim }) => cellsAlong(along(line), slim)) }],
  ).map(({ net, home, cells }) => {
    const middle = cells.reduce((sum, cell) => sum.add(cell.at), new Vector3()).divideScalar(cells.length), reach = Math.max(...cells.map(cell => cell.at.distanceTo(middle))) + weed.cell / 2, count = cells.length
    const group = new Group(), add = adder(group), attributes = [['aAt', cells.flatMap(cell => cell.at.toArray()), 3], ['aFace', cells.flatMap(cell => cell.face.toArray()), 4], ['aBend', cells.flatMap(cell => [cell.curve, random(), cell.slim, cell.long]), 4]] as const
    // Nobody goes right up to the others, so they are cut from fewer pieces.
    const own = { uAside: { value: home ? 0 : 1 } }, make = () => home ? wall() : wall(12, 24), glass = make(), ribbon = net ? make() : home ? band() : band(84, 4)
    for (const geometry of [glass, ribbon]) { for (const [name, list, width] of attributes) geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(list), width)); geometry.instanceCount = count }
    add(glass, glow(shared, { vertexShader: wallVertex, fragmentShader: wallFragment, side: BackSide, uniforms: { ...own, uFront: { value: 0 } } }), 7)
    /** Ribbons that fade away in front of somebody. Faded, they must not cut holes in whoever stands behind. */
    let veil: ShaderMaterial | undefined
    if (net) {
      add(ribbon, glow(shared, { vertexShader: netVertex, fragmentShader: netFragment, side: BackSide, uniforms: { ...own, uFront: { value: 0 } } }), 7.05)
      add(ribbon, glow(shared, { vertexShader: netVertex, fragmentShader: netFragment, side: FrontSide, uniforms: { ...own, uFront: { value: 1 } } }), 7.1)
      if (home) add(crust(random), glow(shared, { vertexShader: crustVertex, fragmentShader: crustFragment, side: FrontSide, depthWrite: true, late: true }), 7.3)
    } else {
      const faint = glow(shared, { vertexShader: bandVertex, fragmentShader: bandFragment, side: DoubleSide, depthWrite: true, uniforms: own })
      add(ribbon, faint, 7.1)
      if (!home) veil = faint
    }
    add(glass, glow(shared, { vertexShader: wallVertex, fragmentShader: wallFragment, side: FrontSide, uniforms: { ...own, uFront: { value: 1 } } }), 7.2)
    all.add(group)
    return { group, middle, reach, veil }
  })
  return { group: all, threads }
}
