/**
 * How thin is thin: one long way in, from a fingertip to a line 13 nanometres wide. Everything lies on the same chip at
 * its true size, in metres, around the place we fall towards; the picture is kept at one unit and the things grow in it.
 */
import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, Quaternion, ShaderMaterial, TubeGeometry, Vector2, Vector3, type PerspectiveCamera } from 'three'
import { clamp, mix, smooth, zoom } from './math'
import { sizes } from './model'
import { hall, noise } from './noise'
import type { Place, Size } from './places'
import { createVirus } from './virus'

export const steps = ['finger', 'hair', 'cell', 'virus', 'line'] as const
export type Step = typeof steps[number]
export type SizeReport = { at: number; step: Step; tall: number; playing: boolean }
/** Height of the picture in metres when each of them is the subject. */
const talls: Record<Step, number> = { finger: 3.6e-2, hair: 2.6e-4, cell: 2.6e-5, virus: 3.6e-7, line: 9.5e-8 }
const widest = talls.finger, closest = talls.line, span = Math.log(widest / closest)
/** Where on the way in a height of the picture is, from 0 at the fingertip to 1 at the line. */
export const wayTo = (tall: number) => Math.log(widest / tall) / span
export const stepAt = (id: Step) => wayTo(talls[id])
export const pitch = sizes.line * 2

const surface = /* glsl */ `${noise}${hall}
  const vec3 lamp = vec3(.45, .78, .44);
  vec3 rainbow(float x) { return clamp(vec3(abs(fract(x) * 6. - 3.) - 1., 2. - abs(fract(x) * 6. - 2.), 2. - abs(fract(x) * 6. - 4.)), 0., 1.); }
`
const passing = /* glsl */ `varying vec3 vP, vN, vL; varying vec2 vUv;
  void main() { mat4 m = modelMatrix;
    #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix;
    #endif
    vec4 p = m * vec4(position, 1.); vP = p.xyz; vL = position; vUv = uv; vN = normalize(mat3(m) * normal); gl_Position = projectionMatrix * viewMatrix * p; }`

export function createSizePlace(detail: number) {
  const group = new Group(), inside = new Group(), trash: { dispose(): void }[] = [], keep = <T extends { dispose(): void }>(one: T) => { trash.push(one); return one }; group.add(inside)
  const uTall = { value: widest }

  // ---- the chip: found along each line of sight, so it stays exact at every size
  const half = sizes.chip / 2, thick = 7e-4
  const chipPaint = keep(new ShaderMaterial({
    uniforms: { uTall }, vertexShader: passing,
    fragmentShader: /* glsl */ `${surface} uniform float uTall; varying vec3 vP, vN;
      float cellHash(vec2 id, float k) { return hash(vec3(mod(id, 997.), k)); }
      /* One size of blocks with streets between them; gone when too small to see. */
      vec3 blocks(vec2 p, float wide, float street, float k, float px, out vec2 id) {
        vec2 q = p / wide; float row = floor(q.y); q.x += cellHash(vec2(row, 3.), k) * .7; id = vec2(floor(q.x), row); float wider = cellHash(floor(id / vec2(2., 1.)), k + 5.); if (wider > .55) { id.x = floor(q.x * .5) * 2.; q.x *= .5; }
        vec2 f = abs(fract(q) - .5); float edge = max(f.x * (wider > .55 ? 2. : 1.) - (wider > .55 ? .5 : 0.), f.y), seen = smoothstep(.45, .12, px / wide);
        return vec3(cellHash(id, k + 1.), mix(1., smoothstep(.5 - street * .5, .5 - street, edge), smoothstep(8e-5, 9e-4, px / wide)), seen);
      }
      void main() {
        vec3 d = normalize(vP - cameraPosition), v = -d, l = normalize(lamp);
        if (abs(vN.y) < .5) { gl_FragColor = vec4(vec3(.05, .05, .065) * (.5 + 1.4 * clamp(dot(normalize(vN), l), 0., 1.)) + hall(reflect(d, normalize(vN))) * .25, 1.); return; }
        vec3 p3 = cameraPosition + d * (-cameraPosition.y / d.y); vec2 p = p3.xz * uTall; if (max(abs(p.x), abs(p.y)) > ${half.toExponential()}) discard;
        float px = length(vec2(length(dFdx(p3.xz)), length(dFdy(p3.xz)))) * uTall;
        vec3 c = vec3(.060, .052, .085); float tone = 1., hue = 0.; vec2 id; float walk = 1.;
        vec3 a = blocks(p + 3.1e-4, 2.3e-3, .03, 1., px, id); tone *= mix(1., mix(.45, 1.5, a.x) * mix(.35, 1., a.y), a.z); hue += a.x * 2.3;
        a = blocks(p + 6.5e-5, 3.1e-4, .05, 2., px, id); tone *= mix(1., mix(.55, 1.45, a.x) * mix(.3, 1., a.y), a.z); hue += a.x * .9 * a.z;
        a = blocks(p + 9.e-6, 4.2e-5, .07, 3., px, id); tone *= mix(1., mix(.6, 1.4, a.x) * mix(.35, 1., a.y), a.z); hue += a.x * .5 * a.z;
        a = blocks(p + 2.1e-6, 5.6e-6, .08, 4., px, id); tone *= mix(1., mix(.65, 1.35, a.x) * mix(.4, 1., a.y), a.z); hue += a.x * .35 * a.z; float array = a.y;
        a = blocks(p + 4.e-7, 7.4e-7, .09, 5., px, id); tone *= mix(1., mix(.72, 1.28, a.x) * mix(.5, 1., a.y), a.z); hue += a.x * .22 * a.z; array *= mix(1., a.y, a.z);
        // The lines themselves, and the colours they make when they are too fine to see.
        float fine = smoothstep(.55, .16, px / ${pitch.toExponential()}); float wave = abs(fract(p.x / ${pitch.toExponential()} + .25) - .5) * 2.; float line = smoothstep(.5 - .1, .5 + .1, wave);
        float field_ = step(max(abs(p.x), abs(p.y)), 1.9e-6); array = max(array, field_);
        vec3 r = reflect(d, vec3(0., 1., 0.)); float sheen = pow(1. - clamp(v.y, 0., 1.), 3.);
        float far = smoothstep(2e-7, 4e-6, uTall); vec3 grating = mix(vec3(.42, .40, .62), rainbow(dot(v.xz, vec2(1.3, .7)) + hue + p3.x * .12 * far), .62) * array;
        c = c * tone + grating * tone * mix(.045, .135, far) * (1. - fine * .7) + hall(r) * (.30 + .5 * sheen) * mix(1., tone, .5);
        // Between the lines it is dark; the raised ones close by are solid things of their own.
        float foot = mix(.35, 1., smoothstep(.62, 1., wave)); c = mix(c, (vec3(.030, .026, .060) + hall(r) * .16) * foot + vec3(.85, .45, .13) * .38 * line * (1. - field_), fine * array);
        c *= 1.05; gl_FragColor = vec4(c, 1.);
      }`,
  }))
  const chipShape = keep(new BoxGeometry(2, 1, 2)); chipShape.translate(0, -0.5, 0); const chip = new Mesh(chipShape, chipPaint); chip.frustumCulled = false; group.add(chip)

  // ---- the fingertip under it
  const rows = 120, around = 96, spots: number[] = [], faces: number[] = [], uvs: number[] = []
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= around; i++) {
    const s = (j / rows) ** 1.5 * 0.062, a = i / around * Math.PI * 2, tip = s < 0.0105 ? Math.sqrt(Math.max(0, 1 - (1 - s / 0.0105) ** 2)) : 1, joint = 1 - 0.05 * Math.exp(-(((s - 0.031) / 0.004) ** 2)) + 0.06 * smooth(0.02, 0.06, s)
    const wide = 0.0088 * tip * joint, high = 0.0069 * tip * joint, x = Math.cos(a), y = Math.sin(a), flat = y > 0 ? 0.9 : 1; spots.push(x * wide * (1 - 0.06 * y), y * high * flat - 0.0069 + 0.0013 * Math.max(0, 1 - s / 0.012) * -1, s - 0.0125); uvs.push(x * wide, s)
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < around; i++) { const a = j * (around + 1) + i; faces.push(a, a + 1, a + around + 1, a + 1, a + around + 2, a + around + 1) }
  const fingerShape = keep(new BufferGeometry()); fingerShape.setAttribute('position', new BufferAttribute(new Float32Array(spots), 3)); fingerShape.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2)); fingerShape.setIndex(faces); fingerShape.computeVertexNormals()
  const skinPaint = keep(new ShaderMaterial({
    vertexShader: passing, side: 2,
    fragmentShader: /* glsl */ `${surface} varying vec3 vP, vN, vL; varying vec2 vUv;
      /* Ridges of a fingerprint: arches at the tip that curl into a loop, half a millimetre apart. */
      float ridge(vec2 q) { vec2 c = q - vec2(.0004, .0118); c += (vec2(cloud(vec3(q * 420., 1.)), cloud(vec3(q * 420., 8.))) - .5) * .0016; float loop = length(c * vec2(1., c.y > 0. ? .42 : .92)) + .10 * c.x; return .5 + .5 * sin(loop / .00047 * 6.2832); }
      void main() {
        vec3 v = normalize(cameraPosition - vP), n = normalize(vN), l = normalize(lamp); if (dot(n, v) < 0.) n = -n; float e = 5.5e-5, h = ridge(vUv), pad = smoothstep(-.1, .55, n.y) * smoothstep(.034, .024, vUv.y);
        vec2 g = vec2(ridge(vUv + vec2(e, 0.)) - h, ridge(vUv + vec2(0., e)) - h); n = normalize(n - vec3(g.x, 0., g.y) * .62 * pad + (vec3(cloud(vL * 3600.), cloud(vL * 3600. + 5.), cloud(vL * 3600. + 11.)) - .5) * .16);
        vec2 under = abs(vL.xz - vec2(.0012, -.0010)) - ${half.toExponential()}; float shadow = mix(.25, 1., smoothstep(-.0006, .0018, max(under.x, under.y)));
        float key = clamp(dot(n, l), 0., 1.) * shadow, wrap = clamp(dot(n, l) * .55 + .45, 0., 1.) * mix(.5, 1., shadow), rim = pow(clamp(1. - dot(n, v), 0., 1.), 2.5);
        vec3 skin = mix(vec3(.50, .235, .150), vec3(.60, .30, .20), cloud(vL * 520.)); skin = mix(skin, vec3(.62, .22, .15), .35 * smoothstep(.016, .0, vUv.y)); skin *= mix(1., .80 + .26 * h, pad);
        float crease = exp(-pow((vUv.y - .031 + .0008 * sin(vUv.x * 500.)) / .00035, 2.)) + .6 * exp(-pow((vUv.y - .0328) / .0003, 2.)); skin *= 1. - .45 * crease * smoothstep(0., .5, n.y);
        vec3 c = skin * (key * .95 + .07) + vec3(.55, .10, .05) * wrap * wrap * .13 + hall(reflect(-v, n)) * (.045 + .22 * rim) + vec3(1., .86, .74) * pow(clamp(dot(reflect(-v, n), l), 0., 1.), 22.) * .20 * shadow;
        c += vec3(.9, .35, .16) * rim * .055; c *= smoothstep(.052, .026, vUv.y) * .92 + .08; gl_FragColor = vec4(c, 1.);
      }`,
  }))
  const finger = new Mesh(fingerShape, skinPaint); finger.position.y = -thick + 0.00004; finger.rotation.y = -0.42; finger.frustumCulled = false; inside.add(finger)

  // ---- a hair across the chip
  const bow = new CatmullRomCurve3([-7.6, -5.2, -2.4, -0.6, 0, 0.6, 2.4, 5.2, 7.6].map(z => new Vector3((0.086 + z * 0.12 + z * z * 0.012) * 1e-3 + (Math.abs(z) > 5 ? 2e-5 : 0), sizes.hair / 2, z * 1e-3)))
  const hairShape = keep(new TubeGeometry(bow, detail < 1 ? 260 : 420, sizes.hair / 2, 48)), hairPaint = keep(new ShaderMaterial({
    uniforms: { uLong: { value: bow.getLength() } }, vertexShader: passing,
    fragmentShader: /* glsl */ `${surface} uniform float uLong; varying vec3 vP, vN; varying vec2 vUv;
      /* Flat scales lying over each other like tiles, their edges a little ragged. */
      float scales(vec2 q) { q.x += (cloud(vec3(q.x * .5, q.y * 1.6, 2.)) - .5) * 1.1 + (cloud(vec3(q * vec2(.4, 5.), 6.)) - .5) * .35; return fract(q.x + .35 * sin(q.y * 1.9)); }
      void main() {
        vec3 v = normalize(cameraPosition - vP), n = normalize(vN), l = normalize(lamp); vec2 q = vec2(vUv.x * uLong / 1.05e-5, vUv.y * 11.); float px = fwidth(q.x), seen = smoothstep(.5, .1, px), s = scales(q), lip = smoothstep(.0, .12, s) * smoothstep(1., .93, s);
        n = normalize(n + (vec3(cloud(vec3(q * 2.2, 1.)), cloud(vec3(q * 2.2, 5.)), cloud(vec3(q * 2.2, 9.))) - .5) * .18 * seen + vec3(0., 0., 1.) * (s - .5) * .30 * seen);
        float key = clamp(dot(n, l), 0., 1.), rim = pow(clamp(1. - dot(n, v), 0., 1.), 2.6); vec3 brown = mix(vec3(.105, .042, .018), vec3(.20, .088, .038), s * seen + .5 * (1. - seen));
        vec3 h = normalize(l + v); float shine = pow(clamp(dot(n, h), 0., 1.), 40.); vec3 c = brown * (.16 + 1.3 * key) * mix(1., .35 + .65 * lip, seen) + vec3(1., .72, .45) * shine * .30 * mix(1., .4 + .6 * lip, seen) + hall(reflect(-v, n)) * (.08 + .5 * rim) + vec3(.8, .34, .12) * rim * .10;
        c *= .35 + .65 * smoothstep(-.9, .2, n.y); gl_FragColor = vec4(c, 1.);
      }`,
  })), hair = new Mesh(hairShape, hairPaint); hair.frustumCulled = false; inside.add(hair)

  // ---- red blood cells
  const cellShape = keep(new LatheGeometry(Array.from({ length: 65 }, (_, i) => { const a = i / 64 * Math.PI, r = Math.sin(a), q = r * r, h = 0.5 * Math.sqrt(Math.max(0, 1 - q)) * (0.207 + 2.003 * q - 1.123 * q * q); return new Vector2(r * sizes.cell / 2, -Math.sign(Math.cos(a)) * h * sizes.cell / 2) }), 72))
  const cellPaint = keep(new ShaderMaterial({
    vertexShader: passing,
    fragmentShader: /* glsl */ `${surface} varying vec3 vP, vN, vL;
      void main() { vec3 v = normalize(cameraPosition - vP), n = normalize(vN), l = normalize(lamp); if (dot(n, v) < 0.) n = -n; vec3 q = vL / ${sizes.cell.toExponential()}; n = normalize(n + (vec3(cloud(q * 30.), cloud(q * 30. + 7.), cloud(q * 30. + 13.)) - .5) * .16);
        float key = clamp(dot(n, l) * .75 + .25, 0., 1.), rim = pow(clamp(1. - dot(n, v), 0., 1.), 2.2), r = length(q.xz) * 2.; vec3 c = mix(vec3(.46, .030, .018), vec3(.60, .055, .030), smoothstep(.2, .8, r)) * (.10 + 1.0 * key * key) + vec3(1., .20, .10) * rim * .20;
        c += vec3(1., .85, .78) * pow(clamp(dot(reflect(-v, n), l), 0., 1.), 34.) * .30 + hall(reflect(-v, n)) * .08; gl_FragColor = vec4(c, 1.); }`,
  }))
  const cells = new InstancedMesh(cellShape, cellPaint, 4), m = new Matrix4(), q = new Quaternion(), one = new Vector3(1, 1, 1)
  ;([[-5.6, 1.3, 1.2, 0.1, 0.05], [-10.6, 1.9, 8.2, 0.42, 0.9], [3.4, 1.35, -10.4, -0.12, 0.1], [9.5, 1.3, 9.8, 0.05, -0.1]] as const).forEach(([x, y, z, a, b], i) => cells.setMatrixAt(i, m.compose(new Vector3(x, y, z).multiplyScalar(1e-6), q.setFromAxisAngle(new Vector3(b, 0, 1).normalize(), a), one))); cells.frustumCulled = false; inside.add(cells)
  // ---- flu viruses
  const viruses = [[-88, 78, 6], [-330, 78, -250], [390, 78, -420], [-560, 78, 470], [820, 78, 330]].map(([x, y, z], i) => { const one_ = createVirus(i ? Math.min(detail, 0.9) : detail); trash.push(one_); one_.group.scale.setScalar(sizes.virus / 2); one_.group.position.set(x!, y!, z!).multiplyScalar(1e-9); one_.group.rotation.set(i * 1.3, i * 2.1, i); inside.add(one_.group); return one_.group })
  // ---- the lines close by, as solid as they stand on the wafer
  const barShape = keep(new BoxGeometry(sizes.line, 1.8e-8, 3.8e-6, 1, 1, 1)), many = 146, barPaint = keep(new ShaderMaterial({
    uniforms: { uTall }, vertexShader: passing,
    fragmentShader: /* glsl */ `${surface} uniform float uTall; varying vec3 vP, vN;
      void main() { vec3 v = normalize(cameraPosition - vP), n = normalize(vN), l = normalize(lamp), p = vP * uTall * 1e9; n = normalize(n + (vec3(cloud(p * .42), cloud(p * .42 + 7.), cloud(p * .42 + 13.)) - .5) * .20 + (vec3(cloud(p * .13), 0., cloud(p * .13 + 13.)) - .5) * .26);
        float up = clamp(p.y / 18., 0., 1.), key = clamp(dot(n, l), 0., 1.), rim = pow(clamp(1. - dot(n, v), 0., 1.), 3.); vec3 gold = mix(vec3(.28, .095, .022), vec3(.84, .45, .13), up);
        vec2 b = p.xz - vec2(-88., 6.); float ball = mix(.30, 1., smoothstep(18., 78., length(b - vec2(-26., -26.)))); 
        vec3 c = gold * (.08 + 1.05 * key * ball) + hall(reflect(-v, n)) * (.08 + .5 * rim) * up; gl_FragColor = vec4(c * mix(.75, 1., ball), 1.); }`,
  }))
  const bars = new InstancedMesh(barShape, barPaint, many); for (let i = 0; i < many; i++) bars.setMatrixAt(i, m.makeTranslation((i - many / 2) * pitch, 0.9e-8, 0)); bars.frustumCulled = false; inside.add(bars)

  // ---- the hall behind the finger
  const wallShape = keep(new BufferGeometry()); wallShape.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
  const wallPaint = keep(new ShaderMaterial({ depthWrite: false, depthTest: false, vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: `${noise} varying vec2 vUv; void main() { vec3 c = mix(vec3(.004, .004, .010), vec3(.050, .026, .018), exp(-dot(vUv - vec2(.35, .1), vUv - vec2(.35, .1)) * 1.1)); gl_FragColor = vec4(c, 1.); }` }))
  const wall = new Mesh(wallShape, wallPaint); wall.frustumCulled = false; wall.renderOrder = -9; group.add(wall)

  const state = { at: 0, goal: 0, playing: true, time: 0 }, center = new Vector3()
  /** Rests a while at each stop on the way in. */
  const stops_ = steps.map(stepAt)
  const api = {
    group, near: 0.02, far: 60, state,
    seek(at: number) { state.at = state.goal = clamp(at); state.playing = false },
    go(id: Step) { state.goal = stepAt(id); state.playing = false },
    play() { if (state.at > 0.995) state.at = state.goal = 0; state.playing = true },
    zoom(by: number) { state.goal = clamp(state.goal + by / span * 2.2); state.playing = false },
    enter() { state.at = state.goal = 0; state.time = 0; state.playing = true },
    shot(size: Size) {
      const tall = zoom(widest, closest, state.at), deep = state.at; center.set(size.upright ? 0 : mix(0, -0.06, smooth(0.75, 0.95, deep)), 0, size.upright ? 0 : 0); void tall
      return { at: center, tall: size.upright ? 1.7 : 1, yaw: mix(0.5, 0.16, smooth(0, 0.35, deep)), pitch: mix(0.98, 0.72, smooth(0.1, 0.9, deep)), x: size.upright ? 0.5 : size.low ? 0.64 : 0.62, y: size.upright ? 0.56 : 0.47, fov: 34, pace: 12, turn: [1.4, 0.35, 0.5] as const, near: [0, 0] as const }
    },
    update(delta: number, _camera: PerspectiveCamera, size: Size) {
      state.time += delta
      if (state.playing && state.time > 1.2) { const near = Math.min(...stops_.map(s => Math.abs(s - state.at))); state.goal = clamp(state.goal + delta * 0.085 * mix(0.22, 1.25, smooth(0, 0.045, near))); state.at = state.goal; if (state.goal >= 1) state.playing = false }
      else state.at += clamp((state.goal - state.at) * (1 - Math.exp(-delta * 5)), -delta * 0.34, delta * 0.34)
      const tall = zoom(widest, closest, state.at); uTall.value = tall; inside.scale.setScalar(1 / tall); void size
      const reach = Math.min(half / tall, 9); chip.scale.set(reach, thick / tall, reach); finger.visible = tall > 1.2e-3; hair.visible = tall > 1.1e-5 && tall < 5e-2; cells.visible = tall < 9e-4 && tall > 1.4e-6; bars.visible = tall < 5e-6; for (const one_ of viruses) one_.visible = tall < 1.6e-5
    },
    read(): SizeReport { let step: Step = 'finger'; for (const id of steps) if (state.at > stepAt(id) - 0.06) step = id; return { at: state.at, step, tall: zoom(widest, closest, state.at), playing: state.playing } },
    dispose() { for (const one_ of trash) one_.dispose() },
  }
  return api satisfies Place & Record<string, unknown>
}
export type SizePlace = ReturnType<typeof createSizePlace>
