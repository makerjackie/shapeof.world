/**
 * The bacterium: a rod with six rigid corkscrews. Each is turned at its root by
 * its own motor. When all turn the same way they fall into one bundle behind the
 * cell and push it; when they turn back, the bundle flies apart and it tumbles.
 *
 * Lengths are micrometres. The body lies along x with its front at +x.
 */
import {
  BufferAttribute, BufferGeometry, CapsuleGeometry, DataTexture, DoubleSide, FloatType, FrontSide, Group, InstancedBufferAttribute, InstancedBufferGeometry,
  BackSide, Mesh, NearestFilter, Quaternion, RGBAFormat, Vector3, type Side,
} from 'three'
import { spriteVertex } from './Cell'
import { seeded } from './body'
import { bacterium, mix, smooth } from './model'
import { glow, type Optics } from './optics'
import { createPhages } from './Phage'

const radius = bacterium.width / 2, straight = bacterium.length / 2 - radius
/** Where the flagella stand: along the body, and around it. The first carries the motor the lens visits. */
export const roots = [
  { x: -0.18, turn: 0 }, { x: 0.52, turn: 2.2 }, { x: -0.66, turn: 1.25 }, { x: 0.16, turn: 3.5 }, { x: -0.52, turn: 4.3 }, { x: 0.66, turn: 5.3 },
]
const columns = 200, reach = bacterium.flagellum + 0.4
/** Points crowd towards the root, where the lens comes close. */
const alongAt = (k: number) => reach * (k / (columns - 1)) ** 2
const wave = Math.PI * 2 / bacterium.pitch

/** The middle line of one flagellum while they pull together. `s` is the distance from the skin. */
function bundled(root: { x: number; turn: number }, s: number, roll: number, turned: number, out: Vector3) {
  if (s < 0) return out.set(root.x, (radius + s) * Math.cos(root.turn + roll), (radius + s) * Math.sin(root.turn + roll))
  const x = root.x - (s - 0.13 * (1 - Math.exp(-s / 0.13)))
  // Out from the skin, back along the body, and together behind it.
  const besideBody = radius + 0.27 * (1 - Math.exp(-s / 0.27))
  const far = mix(besideBody, 0.028, smooth(-straight * 0.7, -bacterium.length * 0.98, x))
  const swing = 0.19 * smooth(0.22, 1.5, s), angle = wave * x + turned
  return out.set(x, far * Math.cos(root.turn + roll) + swing * Math.cos(angle), far * Math.sin(root.turn + roll) - swing * Math.sin(angle))
}

const splay = [[-0.75, 0.9], [0.55, 0.8], [-0.5, 1.1], [0.1, 1], [-1, 0.55], [0.9, 0.65]] as const
/** The same line when the motors turn back: each goes its own way, in a tighter coil of the other hand. */
function apart(index: number, s: number, roll: number, turned: number, out: Vector3) {
  const root = roots[index]!, [ahead, away] = splay[index]!, turn = root.turn + roll
  const size = Math.hypot(ahead, away), leave = s < 0 ? 0 : s - 0.13 * (1 - Math.exp(-s / 0.13))
  const x = root.x + leave * ahead / size * 0.72, far = radius + Math.min(s, 0.13 * (1 - Math.exp(-Math.max(s, 0) / 0.13))) + leave * away / size * 0.72
  const swing = 0.24 * smooth(0.22, 1.2, s), angle = Math.PI * 2 / 1.15 * s + turned + index
  const cos = Math.cos(turn), sin = Math.sin(turn)
  const u = swing * Math.cos(angle), v = swing * Math.sin(angle), lean = Math.atan2(ahead, away)
  // Two directions square to the way it leaves.
  const up = far - u * Math.sin(lean), side = -v
  return out.set(x + u * Math.cos(lean), up * cos - side * sin, up * sin + side * cos)
}

const a = new Vector3(), b = new Vector3()
export function middleLine(index: number, s: number, roll: number, turned: number, loose: number, out: Vector3) {
  if (loose <= 0) return bundled(roots[index]!, s, roll, turned, out)
  return out.copy(bundled(roots[index]!, s, roll, turned, a)).lerp(apart(index, s, roll, turned, b), loose)
}

const bodyVertex = /* glsl */ `
  uniform float uTwist;
  varying vec3 vNormal, vView, vLocal;
  void main() {
    float c = cos(uTwist), s = sin(uTwist);
    mat3 roll = mat3(1., 0., 0., 0., c, s, 0., -s, c);
    vec4 view = modelViewMatrix * vec4(roll * position, 1.);
    vNormal = normalMatrix * (roll * normal); vView = view.xyz; vLocal = position;
    gl_Position = projectionMatrix * view;
  }
`
const bodyFragment = /* glsl */ `
  uniform float uOpen, uFront;
  varying vec3 vNormal, vView, vLocal;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float facing = abs(dot(n, v)), edge = max(1. - facing, 0.);
    float pixel = -vView.z / (uScale * uPixels); // micrometres
    vec3 light = mix(sideLight(normalize(n.xy + 1e-4)), vec3(.40, 1., .82), .55);
    // Two membranes make a double outline.
    vec3 color = light * (pow(edge, 4.) * .55 + smoothstep(.80, .97, edge) * .95) * mix(.45, 1., uFront);
    float inner = smoothstep(.56, .64, edge) * smoothstep(.76, .68, edge);
    color += light * inner * .16 * uFront;
    // The coiled DNA glows softly in the middle.
    vec3 coil = vLocal * vec3(8., 11., 11.) + 1.3 * noise(vLocal * 9. + 5.);
    float strands = pow(1. - abs(2. * noise(coil + 3.) - 1.), 5.) * .8 + pow(1. - abs(2. * noise(coil * 2.3 + 9.) - 1.), 5.) * .6;
    float core = smoothstep(1.05, .15, length(vLocal / vec3(.92, .34, .34))) ;
    color += vec3(.05, .20, .22) * (.3 + facing * .9) * uFront * .55;
    color += vec3(.18, .62, .60) * strands * core * smoothstep(.35, .95, facing) * uFront * .95;
    // Up close the outer skin is paved with proteins.
    float near = smoothstep(.006, .0012, pixel);
    float bumps = noise(vLocal * 95.) * .55 + noise(vLocal * 210. + 9.) * .45, closer = smoothstep(.0016, .0006, pixel);
    // Closer still, every patch turns out to be knobs a few millionths of a millimetre across.
    if (closer > 0.) bumps = mix(bumps, bumps * .45 + noise(vLocal * 430. + 3.) * .55 * smoothstep(.1, .5, noise(vLocal * 150.)) + .06, closer);
    color += light * near * uFront * (smoothstep(.45, .8, bumps) * .20 + .02) * (.35 + edge);
    float show = 1. - uOpen;
    gl_FragColor = vec4(color * show, mix(.34, .93, near) * uFront * show);
  }
`

/** Ribosomes: lumpy little balls, lit from the upper left. */
export const crumbFragment = /* glsl */ `
  varying vec2 vAt; varying vec3 vColor; varying float vSharp, vPixels, vSeed;
  void main() {
    float r = length(vAt);
    vec3 n = vec3(vAt, sqrt(max(0., 1. - r * r)));
    float lumps = .55 + .9 * noise(n * 2.6 + vSeed * 40.);
    float ball = (.16 + .84 * max(dot(n, normalize(vec3(-.48, .70, .53))), 0.)) * lumps * smoothstep(1.02, .9, r);
    float soft = exp(-r * r * 2.6);
    gl_FragColor = vec4(vColor * mix(soft, ball, smoothstep(3., 9., vPixels) * smoothstep(.5, .9, vSharp)), 0.);
  }
`

/** Fetches one point of the middle lines and the frame that travels along them. */
const lineGlsl = /* glsl */ `
  uniform highp sampler2D uLines;
  void line(int row, int column, out vec3 centre, out vec3 across, out vec3 other) {
    centre = texelFetch(uLines, ivec2(column, row * 3), 0).xyz;
    across = texelFetch(uLines, ivec2(column, row * 3 + 1), 0).xyz;
    other = texelFetch(uLines, ivec2(column, row * 3 + 2), 0).xyz;
  }
`
const tubeVertex = /* glsl */ `
  ${lineGlsl}
  attribute vec3 aRing; attribute float aRow; // column, around, distance
  uniform float uThick, uMotor, uOpen;
  varying vec3 vNormal, vView; varying float vSharp, vAlong, vAround, vPixels, vShow;
  void main() {
    vec3 centre, across, other;
    line(int(aRow), int(aRing.x), centre, across, other);
    vec3 out_ = across * cos(aRing.y) + other * sin(aRing.y);
    vec4 middle = modelViewMatrix * vec4(centre, 1.);
    float depth = max(-middle.z, .02), real = uThick * uScale * uPixels / depth, blur = defocus(depth) * .8;
    float size = sqrt(real * real + blur * blur + 1.3);
    vec4 view = modelViewMatrix * vec4(centre + out_ * uThick * size / real, 1.);
    vNormal = normalMatrix * out_; vView = view.xyz; vSharp = real / size; vPixels = size; vAlong = aRing.z; vAround = aRing.y;
    gl_Position = projectionMatrix * view;
    // The first stretch of the one the lens visits is built from its real proteins. Down there the others would only be in the way.
    vShow = aRow < .5 ? step(uMotor * .040, aRing.z) : 1. - uOpen;
  }
`
const tubeFragment = /* glsl */ `
  uniform float uTurned, uMotor;
  varying vec3 vNormal, vView; varying float vSharp, vAlong, vAround, vPixels, vShow;
  void main() {
    if (vShow < .999 && (uMotor > .5 && vAlong < .0465 || vShow < .01)) discard;
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float facing = max(dot(n, v), 0.);
    vec3 gold = vec3(1.25, .82, .32);
    vec3 thin = gold * (.25 + .9 * facing) * mix(.55, 1., vSharp) * vSharp * 1.5;
    // Close enough, it is a tube laid from eleven strands that wind slowly round it.
    float strands = .5 + .5 * cos((vAround + uTurned) * 11. + vAlong * 170.);
    float beads = .5 + .5 * cos(vAlong * 1208. + vAround + uTurned);
    float key = max(dot(n, normalize(vec3(-.45, .7, .55))), 0.);
    vec3 thick = vec3(.95, .58, .22) * (.16 + key * .8) * (.62 + .38 * strands) * (.8 + .2 * beads) + vec3(.6, .75, 1.) * pow(1. - facing, 3.) * .4;
    float close = smoothstep(5., 16., vPixels) * smoothstep(.7, .95, vSharp);
    vec3 color = mix(thin, thick, close);
    float fade = smoothstep(${(reach).toFixed(2)}, ${(reach - 0.5).toFixed(2)}, vAlong) * vShow * (.25 + .75 * smoothstep(0., .02, vAlong));
    gl_FragColor = vec4(color * fade, mix(vSharp * vSharp * .6, 1., close) * fade);
  }
`

/** The others are simpler: one rod, one ready-made bundle. */
const farBody = /* glsl */ `
  attribute vec3 aFrom; attribute vec4 aFace; attribute float aSeed;
  uniform float uShow;
  varying vec3 vNormal, vView; varying float vGlow;
  vec3 turn(vec4 q, vec3 p) { return p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p); }
  void main() {
    vec4 view = modelViewMatrix * vec4(aFrom, 1.);
    float depth = max(-view.z, .05), blur = defocus(depth) * depth / (uPixels * uScale);
    vec3 n = turn(aFace, normal);
    float real = ${radius.toFixed(3)};
    view = modelViewMatrix * vec4(aFrom + turn(aFace, position) + n * blur * .7, 1.);
    vNormal = normalMatrix * n; vView = view.xyz;
    vGlow = uShow * smoothstep(.9, 2.3, depth) * pow(real / (real + blur), 1.7);
    gl_Position = projectionMatrix * view;
  }
`
const farBodyFragment = /* glsl */ `
  varying vec3 vNormal, vView; varying float vGlow;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float edge = max(1. - abs(dot(n, v)), 0.);
    vec3 light = mix(sideLight(normalize(n.xy + 1e-4)), vec3(.40, 1., .82), .55);
    // Out of focus the outline melts into an even glow.
    vec3 sharp = light * (pow(edge, 3.) * .5 + smoothstep(.72, .96, edge) * .8) + vec3(.03, .13, .14);
    vec3 soft = vec3(.16, .46, .44) * pow(1. - edge, 1.4);
    gl_FragColor = vec4(mix(soft, sharp, smoothstep(.35, .85, vGlow)) * vGlow, 0.);
  }
`
const farTail = /* glsl */ `
  attribute vec3 aFrom; attribute vec4 aFace; attribute float aSeed;
  uniform float uShow, uTurned;
  varying float vAcross, vAlong, vGlow;
  vec3 turn(vec4 q, vec3 p) { return p + 2. * cross(q.xyz, cross(q.xyz, p) + q.w * p); }
  vec3 middle(float s) { float x = -.9 - s * 6.4, swing = .19 * smoothstep(0., .2, s), t = ${wave.toFixed(4)} * x + uTurned + aSeed * 6.; return vec3(x, swing * cos(t), -swing * sin(t)); }
  void main() {
    vec4 here = modelViewMatrix * vec4(aFrom + turn(aFace, middle(position.x)), 1.), next = modelViewMatrix * vec4(aFrom + turn(aFace, middle(position.x + .01)), 1.);
    float depth = max(-here.z, .05), real = .045 * uScale * uPixels / depth, blur = defocus(depth) * .8, size = sqrt(real * real + blur * blur + .5);
    vec2 side = normalize((next.xy - here.xy).yx * vec2(-1., 1.) + 1e-6);
    vAcross = position.y * 1.6; vAlong = position.x; vGlow = uShow * real / size * smoothstep(.9, 2.3, depth) * smoothstep(.06, .22, real / size);
    gl_Position = projectionMatrix * here;
    gl_Position.xy += side * position.y * 1.6 * size * 2. / uViewport * gl_Position.w;
  }
`
const farTailFragment = /* glsl */ `
  varying float vAcross, vAlong, vGlow;
  void main() { gl_FragColor = vec4(vec3(1.2, .78, .32) * exp(-vAcross * vAcross * 2.4) * vGlow * smoothstep(1., .75, vAlong) * .9, 0.); }
`

export function createBacterium(shared: Optics, detail: number) {
  const random = seeded(41)
  const group = new Group()
  group.matrixAutoUpdate = false
  const twist = { value: 0 }, open = { value: 0 }, turned = { value: 0 }, motor = { value: 0 }, gain = { value: 1 }
  const add = (geometry: BufferGeometry, material: ReturnType<typeof glow>, order: number) => {
    const mesh = new Mesh(geometry, material)
    mesh.renderOrder = order
    mesh.frustumCulled = false
    group.add(mesh)
    return mesh
  }
  const rod = new CapsuleGeometry(radius, straight * 2, 28, 144, 40)
  rod.rotateZ(-Math.PI / 2)
  const skin = (side: Side, front: number) => glow(shared, { vertexShader: bodyVertex, fragmentShader: bodyFragment, side, uniforms: { uTwist: twist, uOpen: open, uFront: { value: front } } })

  // Ribosomes and storage grains.
  const place: number[] = [], look: number[] = [], color: number[] = []
  for (let i = 0; i < 700; i++) {
    const x = (random() * 2 - 1) * (straight + radius * 0.8), r = Math.sqrt(random()) * radius * 0.86, t = random() * Math.PI * 2
    const room = Math.abs(x) > straight ? Math.sqrt(Math.max(0, 1 - ((Math.abs(x) - straight) / radius) ** 2)) : 1
    place.push(x, r * room * Math.cos(t), r * room * Math.sin(t))
    look.push(0.011 + random() ** 3 * 0.022, 0, 0.2 + random() ** 2 * 0.8, random())
    color.push(...(random() < 0.8 ? [0.35, 0.9, 0.85] : [1, 0.86, 0.5]))
  }
  const grains = new InstancedBufferGeometry()
  grains.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  grains.setIndex([0, 1, 2, 0, 2, 3])
  grains.setAttribute('aPlace', new InstancedBufferAttribute(new Float32Array(place), 3))
  grains.setAttribute('aLook', new InstancedBufferAttribute(new Float32Array(look), 4))
  grains.setAttribute('aColor', new InstancedBufferAttribute(new Float32Array(color), 3))
  add(rod, skin(BackSide, 0), 34)
  add(grains, glow(shared, { vertexShader: spriteVertex, fragmentShader: crumbFragment, uniforms: { uGain: gain } }), 35)
  add(rod, skin(FrontSide, 1), 40)

  const data = new Float32Array(columns * roots.length * 3 * 4)
  const lines = new DataTexture(data, columns, roots.length * 3, RGBAFormat, FloatType)
  lines.minFilter = lines.magFilter = NearestFilter
  const around = 10, ring: number[] = [], index: number[] = []
  for (let k = 0; k < columns; k++) for (let i = 0; i <= around; i++) {
    ring.push(k, i / around * Math.PI * 2, alongAt(k))
    if (k < columns - 1 && i < around) { const p = k * (around + 1) + i, q = p + around + 1; index.push(p, q, p + 1, q, q + 1, p + 1) }
  }
  const tube = new InstancedBufferGeometry()
  tube.setAttribute('aRing', new BufferAttribute(new Float32Array(ring), 3))
  tube.setAttribute('aRow', new InstancedBufferAttribute(new Float32Array(roots.map((_, i) => i)), 1))
  tube.setIndex(index)
  tube.instanceCount = roots.length
  add(tube, glow(shared, { vertexShader: tubeVertex, fragmentShader: tubeFragment, side: FrontSide, uniforms: { uOpen: open, uLines: { value: lines }, uThick: { value: 0.0103 }, uMotor: motor, uTurned: turned } }), 42)

  const phages = createPhages(shared, twist)
  group.add(phages.mesh)

  const point = new Vector3(), before = new Vector3(), after = new Vector3(), tangent = new Vector3(), across = new Vector3(), other = new Vector3()
  /** Lays out all the middle lines for this moment, each with a frame that does not twist. */
  function bend(roll: number, turn: number, loose: number) {
    roots.forEach((_, row) => {
      // Down at the motor only its own flagellum is drawn.
      if (row > 0 && open.value >= 1) return
      across.set(1, 0, 0)
      for (let k = 0; k < columns; k++) {
        const s = alongAt(k), step = Math.max(0.0008, s * 0.004)
        middleLine(row, s, roll, turn, loose, point)
        middleLine(row, s - step, roll, turn, loose, before)
        middleLine(row, s + step, roll, turn, loose, after)
        tangent.subVectors(after, before).normalize()
        across.addScaledVector(tangent, -across.dot(tangent)).normalize()
        other.crossVectors(across, tangent)
        const at = (row * 3 * columns + k) * 4
        point.toArray(data, at); across.toArray(data, at + columns * 4); other.toArray(data, at + columns * 8)
      }
    })
    lines.needsUpdate = true
    spots.tail.set(mix(-4, -1.9, loose), mix(0, 0.9, loose), 0)
    motorSeat(roll, spots.root, unused)
  }

  // Neighbours in a box that repeats; the water carries them along.
  const count = Math.round(9 * (0.6 + 0.4 * detail)), box = 52
  const others = Array.from({ length: count }, () => ({
    at: new Vector3(random(), random(), random()).multiplyScalar(box), seed: random(),
    face: new Quaternion().setFromAxisAngle(new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(), random() * 6),
  }))
  const from = new InstancedBufferAttribute(new Float32Array(count * 3), 3), face = new InstancedBufferAttribute(new Float32Array(others.flatMap(({ face: q }) => [q.x, q.y, q.z, q.w])), 4), seed = new InstancedBufferAttribute(new Float32Array(others.map(o => o.seed)), 1)
  const show = { value: 0 }
  const small = new CapsuleGeometry(radius, straight * 2, 8, 24)
  small.rotateZ(-Math.PI / 2)
  const farRods = new InstancedBufferGeometry(), farTails = new InstancedBufferGeometry()
  farRods.setIndex(small.index); farRods.setAttribute('position', small.getAttribute('position')); farRods.setAttribute('normal', small.getAttribute('normal'))
  const strip: number[] = [], stripIndex: number[] = []
  for (let i = 0; i <= 70; i++) { strip.push(i / 70, -1, 0, i / 70, 1, 0); if (i < 70) stripIndex.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) }
  farTails.setAttribute('position', new BufferAttribute(new Float32Array(strip), 3)); farTails.setIndex(stripIndex)
  for (const geometry of [farRods, farTails]) { geometry.setAttribute('aFrom', from); geometry.setAttribute('aFace', face); geometry.setAttribute('aSeed', seed); geometry.instanceCount = count }
  const crowd = new Group()
  crowd.matrixAutoUpdate = false
  const rods = new Mesh(farRods, glow(shared, { vertexShader: farBody, fragmentShader: farBodyFragment, side: FrontSide, depthTest: false, uniforms: { uShow: show } }))
  const tails = new Mesh(farTails, glow(shared, { vertexShader: farTail, fragmentShader: farTailFragment, side: DoubleSide, depthTest: false, uniforms: { uShow: show, uTurned: turned } }))
  for (const mesh of [rods, tails]) { mesh.renderOrder = 21; mesh.frustumCulled = false; crowd.add(mesh) }
  const ahead = new Vector3()
  const spots = { tail: new Vector3(-4, 0, 0), shell: new Vector3(0.62, 0.1, radius * 0.9), root: new Vector3(), phage: phages.spot }, unused = new Quaternion()

  return {
    spots, phages, group, crowd, twist, open, motor, show, gain, bend, turned,
    /** Moves the neighbours: `drift` is how far the water has gone by, `seconds` how long they have swum. */
    carry(drift: Vector3, seconds: number) {
      others.forEach(({ at, face: q }, i) => {
        at.addScaledVector(ahead.set(1, 0, 0).applyQuaternion(q), bacterium.speed * seconds)
        from.setXYZ(i, ...(['x', 'y', 'z'] as const).map(k => (((at[k] - drift[k]) / box % 1 + 1.5) % 1 - 0.5) * box) as [number, number, number])
      })
      from.needsUpdate = true
    },
    dispose() {
      lines.dispose()
      for (const mesh of [...group.children, ...crowd.children]) if (mesh instanceof Mesh) { mesh.geometry.dispose(); (mesh.material as ReturnType<typeof glow>).dispose() }
      small.dispose()
    },
  }
}

const forward = new Vector3(1, 0, 0)
/** Where the visited motor sits and which way is out, in the frame that does not roll. */
export function motorSeat(roll: number, place: Vector3, face: Quaternion) {
  const turn = roots[0]!.turn + roll
  place.set(roots[0]!.x, radius * Math.cos(turn), radius * Math.sin(turn))
  face.setFromAxisAngle(forward, turn)
}
