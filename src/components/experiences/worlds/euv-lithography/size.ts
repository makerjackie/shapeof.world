/**
 * How thin is thin: one long way in, from a fingertip to a line 13 nanometres wide. Everything lies on the same chip at
 * its true size, in metres, around the place we fall towards; the picture is kept at one unit and the things grow in it.
 */
import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, Quaternion, ShaderMaterial, TubeGeometry, Vector2, Vector3, type WebGLRenderer } from 'three'
import { clamp, mix, smooth, zoom } from './math'
import { sizes } from './model'
import { hall, noise } from './noise'
import type { Place, Size } from './places'
import { createRidges, printed } from './ridges'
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

export function createSizePlace(detail: number, gl: WebGLRenderer) {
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

  // ---- the fingertip under it: the soft pad up, the joint towards the visitor
  const rows = detail < 1 ? 110 : 170, around = detail < 1 ? 84 : 128, spots: number[] = [], faces: number[] = [], uvs: number[] = [], round = 0.0118
  for (let j = 0, run = 0, before = 0; j <= rows; j++) {
    const s = (j / rows) ** 1.6 * 0.064, t = Math.min(1, s / round), tip = (1 - (1 - t) ** 2.25) ** (1 / 2.05), crease = Math.exp(-(((s - 0.0285) / 0.0042) ** 2)), next = smooth(0.03, 0.044, s)
    const wide = 0.0083 * tip * (1 - 0.05 * smooth(0.014, 0.024, s) + 0.035 * crease + 0.05 * next), up = 0.0062 * tip * (1 - 0.10 * smooth(0.0135, 0.0225, s) - 0.13 * crease + 0.10 * next), low = 0.0058 * tip, middle = -0.0062 - 0.0009 * (1 - t) ** 2 * (t < 1 ? 1 : 0)
    if (j) run += (s - before) * (1 + 0.35 * (1 - t)); before = s
    for (let i = 0; i <= around; i++) {
      // The seam is at the back, where the nail would be.
      const a = i / around * Math.PI * 2 - Math.PI / 2, x = Math.cos(a), y = Math.sin(a), bend = 1 / (Math.abs(x) ** 2.25 + Math.abs(y) ** 2.25) ** (1 / 2.25)
      spots.push(x * bend * wide, middle + y * bend * (y > 0 ? up : low), s - 0.0125); uvs.push((Math.PI / 2 - a) * 0.0074 * tip, run)
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < around; i++) { const a = j * (around + 1) + i; faces.push(a, a + 1, a + around + 1, a + 1, a + around + 2, a + around + 1) }
  const fingerShape = keep(new BufferGeometry()); fingerShape.setAttribute('position', new BufferAttribute(new Float32Array(spots), 3)); fingerShape.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2)); fingerShape.setIndex(faces); fingerShape.computeVertexNormals()
  const ridges = keep(createRidges(gl, detail))
  const skinPaint = keep(new ShaderMaterial({
    vertexShader: passing, side: 2, uniforms: { uRidges: { value: ridges.texture } },
    fragmentShader: /* glsl */ `${surface} uniform sampler2D uRidges; varying vec3 vP, vN, vL; varying vec2 vUv;
      const vec2 sheet = vec2(${printed.wide}, ${printed.long});
      float ridge(vec2 q) { return smoothstep(.16, .80, texture2D(uRidges, vec2(q.x / sheet.x + .5, q.y / sheet.y)).r); }
      void main() {
        vec3 v = normalize(cameraPosition - vP), n = normalize(vN), l = normalize(lamp); if (dot(n, v) < 0.) n = -n; vec3 flat_ = n;
        // Folds at the joint, and the net of fine lines between them.
        float bend = vUv.y - .0305 + 6. * vUv.x * vUv.x + .0005 * (cloud(vec3(vUv * 700., 2.)) - .5), ragged = .55 + .9 * cloud(vec3(vUv * vec2(900., 300.), 7.)), fold = ragged * (.62 * exp(-pow(bend / .00026, 2.)) + .34 * exp(-pow((bend - .0012) / .0002, 2.)) * smoothstep(.0065, .001, abs(vUv.x + .0012)) + .26 * exp(-pow((bend + .0010) / .00018, 2.)) * smoothstep(.0052, .001, abs(vUv.x - .0016)) + .16 * exp(-pow((bend - .0026) / .00018, 2.)) * smoothstep(.005, .001, abs(vUv.x - .002)));
        float pad = smoothstep(-.35, .35, n.y) * smoothstep(.0285, .0235, vUv.y) * smoothstep(.0098, .0082, abs(vUv.x)), e = 4.6e-5, h = ridge(vUv);
        vec2 g = vec2(ridge(vUv + vec2(e, 0.)) - ridge(vUv - vec2(e, 0.)), ridge(vUv + vec2(0., e)) - ridge(vUv - vec2(0., e)));
        vec3 side = normalize(cross(n, vec3(0., 0., 1.))), long_ = cross(side, n); float fine = cloud(vL * 9000.) - .5, net = cloud(vec3(vUv * vec2(2600., 3400.), 4.)) - .5;
        // Sweat comes out of a row of pores along each ridge.
        vec2 pq = vUv / 3.4e-4, pc = floor(pq); float pore = smoothstep(.17, .05, length(fract(pq) - .5 - (vec2(hash(vec3(pc, 1.)), hash(vec3(pc, 2.))) - .5) * .5)) * smoothstep(.8, 1., h) * pad;
        n = normalize(n + (side * g.x - long_ * g.y) * -.17 * pad + (side * net + long_ * fine) * .10 * (1. - .6 * pad) + long_ * fold * (bend > 0. ? -.5 : .5) * .8);
        vec2 under = abs(vL.xz - vec2(.0012, -.0010)) - ${half.toExponential()}; float away = max(under.x, under.y), shadow = mix(.20, 1., smoothstep(-.0010, .0021, away)), press = smoothstep(.0016, .0, away);
        // Light goes into skin and comes out redder a little further on: the shadow line is soft, and softest in red.
        float d = dot(n, l), broad = dot(flat_, l); vec3 soft = clamp(vec3(mix(d, broad, .55), mix(d, broad, .25), mix(d, broad, .15)) * vec3(.62, .76, .82) + vec3(.38, .24, .18), 0., 1.); soft *= soft * vec3(.55, .75, .85) + vec3(.45, .25, .15); soft *= mix(vec3(1., .82, .76), vec3(1.), shadow) * mix(.34, 1., shadow);
        float rim = pow(clamp(1. - dot(flat_, v), 0., 1.), 3.), blush = smoothstep(.0155, .002, vUv.y) + .5 * cloud(vL * 210.) - .2;
        vec3 skin = mix(vec3(.60, .375, .275), vec3(.66, .30, .225), clamp(blush, 0., 1.)); skin *= .93 + .14 * cloud(vL * 900.); skin = mix(skin, vec3(.72, .52, .42), press * .35);
        skin *= mix(vec3(1.), mix(vec3(.80, .64, .58), vec3(1.03), h), pad * .75) * (1. - .30 * pore); skin *= mix(vec3(1.), vec3(.66, .42, .35), clamp(fold, 0., 1.) * .8) * (1. - .10 * exp(-pow(bend / .0028, 2.)));
        vec3 half_ = normalize(l + v), window = normalize(normalize(vec3(-.72, .52, .30)) + v); float wet = mix(.55, .35 + .9 * h, pad) * (1. - pore) * (.75 + .5 * cloud(vL * 420.));
        float shine = (pow(clamp(dot(n, half_), 0., 1.), 26.) * .16 + pow(clamp(dot(n, half_), 0., 1.), 110.) * .16) * shadow + pow(clamp(dot(n, window), 0., 1.), 34.) * .07;
        vec3 c = skin * (soft * .98 + vec3(.030, .026, .034)) + vec3(1., .95, .90) * shine * wet * (1. + 2. * rim) + hall(reflect(-v, flat_)) * (.02 + .22 * rim) * wet + vec3(.62, .13, .06) * rim * .16 * clamp(broad + .7, 0., 1.);
        c *= smoothstep(.060, .030, vUv.y) * .94 + .06; gl_FragColor = vec4(c, 1.);
      }`,
  }))
  const finger = new Mesh(fingerShape, skinPaint); finger.position.y = -thick + 0.00004; finger.rotation.y = -0.42; finger.frustumCulled = false; inside.add(finger)

  // ---- a hair across the chip
  const bow = new CatmullRomCurve3([-7.6, -5.2, -2.4, -0.6, 0, 0.6, 2.4, 5.2, 7.6].map(z => new Vector3((0.086 + z * 0.12 + z * z * 0.012) * 1e-3 + (Math.abs(z) > 5 ? 2e-5 : 0), sizes.hair / 2, z * 1e-3)))
  const hairShape = keep(new TubeGeometry(bow, detail < 1 ? 260 : 420, sizes.hair / 2, 48)), hairPaint = keep(new ShaderMaterial({
    uniforms: { uLong: { value: bow.getLength() } }, vertexShader: passing,
    fragmentShader: /* glsl */ `${surface} uniform float uLong; varying vec3 vP, vN; varying vec2 vUv;
      /* How far a scale's free edge reaches: rounded, a little ragged, none like the next. */
      float edge(vec2 id, float x) { float r = hash(vec3(id.x, mod(id.y, 6.), 3.)); x += .16 * (r - .5); return id.x + 1.02 + .46 * r + .66 * (1. - 4. * x * x) + .13 * (cloud(vec3(x * 7. + r * 40., id)) - .5) + .05 * (cloud(vec3(x * 23., id)) - .5); }
      void main() {
        vec3 v = normalize(cameraPosition - vP), n = normalize(vN), l = normalize(lamp), axis = normalize(vec3(.12, 0., 1.)); vec2 q = vec2(vUv.x * uLong / 6.4e-6, vUv.y * 6.); float px = fwidth(q.x), seen = smoothstep(.42, .07, px);
        // The scales lie on each other like tiles; on top is the one nearest to the root that still reaches this far.
        float top = 9., tone = .5, last = -9.; float row = floor(q.x);
        for (int i = -2; i <= 0; i++) for (int j = -1; j <= 1; j++) { vec2 id = vec2(row + float(i), floor(q.y) + float(j)); float x = fract(q.y) - .5 - float(j) + .5 * (fract(id.x * .5) * 2. - .5), far = edge(id, x) - q.x; if (abs(x) > .78) continue; if (far > 0. && float(i) < top) { top = float(i); tone = hash(vec3(id.x, mod(id.y, 6.), 9.)); last = far; } }
        float gone = 9.; for (int j = -1; j <= 1; j++) { vec2 id = vec2(row + top - 1., floor(q.y) + float(j)); float x = fract(q.y) - .5 - float(j) + .5 * (fract(id.x * .5) * 2. - .5); if (abs(x) <= .78) gone = min(gone, max(0., q.x - edge(id, x))); }
        float lip = smoothstep(.10 + px, .0, last) * seen, step_ = smoothstep(.16 + px, 0., gone) * seen; if (top > 5.) { lip = 0.; step_ = 0.; }
        vec3 rough = vec3(cloud(vec3(q * vec2(1.2, 6.), 1.)), cloud(vec3(q * vec2(1.2, 6.), 5.)), cloud(vec3(q * vec2(1.2, 6.), 9.))) - .5;
        vec3 m = normalize(n + rough * .10 * seen + axis * ((tone - .5) * .10 + .045 - lip * .30) * seen);
        // Light on a hair is a bright band across it, once off the surface and once, warmer, from inside.
        float key = clamp(dot(n, l) * .8 + .2, 0., 1.), rim = pow(clamp(1. - dot(n, v), 0., 1.), 3.); vec3 h = normalize(l + v); h = normalize(h - axis * dot(h, axis)); vec3 mm = normalize(m - axis * dot(m, axis)); float first = pow(clamp(dot(mm, h), 0., 1.), 60.) * (.55 + .9 * tone * seen + .45 * (1. - seen)), second = pow(clamp(dot(n, normalize(h + vec3(.35, 0., 0.))), 0., 1.), 9.);
        vec3 brown = mix(vec3(.040, .019, .011), vec3(.064, .031, .017), tone * seen + .5 * (1. - seen)); vec3 c = brown * (.12 + 1.5 * key * key) + vec3(.42, .20, .085) * second * .16 + vec3(1., .88, .74) * first * .26;
        c += hall(reflect(-v, m)) * (.10 + .55 * rim) + vec3(.55, .25, .10) * rim * .07; c *= 1. - .50 * step_; c += (vec3(1., .80, .60) * (.03 + .16 * key + .5 * first) + hall(reflect(-v, m)) * .2) * lip * .42;
        c *= .30 + .70 * smoothstep(-.9, .2, n.y); gl_FragColor = vec4(c, 1.);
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
    fragmentShader: /* glsl */ `${surface} uniform float uTall; varying vec3 vP, vN, vL;
      void main() { vec3 v = normalize(cameraPosition - vP), n = normalize(vN), l = normalize(lamp), p = vP * uTall * 1e9; float side = clamp(vL.x / ${(sizes.line / 2).toExponential()}, -1., 1.), top = step(.5, n.y);
        // Its edges are rounded, and wander by a nanometre or so.
        n = normalize(n + vec3(sign(side) * pow(abs(side), 5.) * .75 * top, 0., 0.) + (vec3(cloud(p * .30), cloud(p * .30 + 7.), cloud(p * .30 + 13.)) - .5) * .045 + vec3(cloud(vec3(p.z * .16, floor(p.x / 26.), 3.)) - .5, 0., 0.) * .34 * (1. - .7 * top));
        float up = clamp(p.y / 18., 0., 1.), key = clamp(dot(n, l), 0., 1.), rim = pow(clamp(1. - dot(n, v), 0., 1.), 3.); vec3 gold = mix(vec3(.22, .070, .018), vec3(.74, .42, .135), up);
        vec2 b = p.xz - vec2(-88., 6.); float ball = mix(.30, 1., smoothstep(18., 78., length(b - vec2(-26., -26.)))), shine = pow(clamp(dot(n, normalize(l + v)), 0., 1.), 38.);
        vec3 c = gold * (.07 + .95 * key * ball) + vec3(1., .86, .62) * shine * .30 * ball * up + hall(reflect(-v, n)) * (.14 + .7 * rim) * up; gl_FragColor = vec4(c * mix(.75, 1., ball), 1.); }`,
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
      const deep = state.at; center.set(size.upright ? -0.2 * smooth(0.82, 0.88, deep) * smooth(0.99, 0.93, deep) : -0.06 * smooth(0.75, 0.95, deep), 0, 0)
      return { at: center, tall: size.upright ? 1.7 : 1, yaw: mix(0.5, 0.16, smooth(0, 0.35, deep)), pitch: mix(0.98, 0.72, smooth(0.1, 0.9, deep)), x: size.upright ? 0.5 : size.low ? 0.64 : 0.62, y: size.upright ? 0.56 : mix(0.47, 0.56, smooth(0.8, 0.88, deep) * smooth(0.99, 0.94, deep)), fov: 34, pace: 12, turn: [1.4, 0.35, 0.5] as const, near: [0, 0] as const }
    },
    update(delta: number) {
      state.time += delta
      if (state.playing && state.time > 1.2) { const near = Math.min(...stops_.map(s => Math.abs(s - state.at))); state.goal = clamp(state.goal + delta * 0.085 * mix(0.22, 1.25, smooth(0, 0.045, near))); state.at = state.goal; if (state.goal >= 1) state.playing = false }
      else state.at += clamp((state.goal - state.at) * (1 - Math.exp(-delta * 5)), -delta * 0.34, delta * 0.34)
      const tall = zoom(widest, closest, state.at); uTall.value = tall; inside.scale.setScalar(1 / tall)
      const reach = Math.min(half / tall, 9); chip.scale.set(reach, thick / tall, reach); finger.visible = tall > 1.2e-3; hair.visible = tall > 1.1e-5 && tall < 5e-2; cells.visible = tall < 9e-4 && tall > 1.4e-6; bars.visible = tall < 5e-6; for (const one_ of viruses) one_.visible = tall < 1.6e-5
    },
    read(): SizeReport { let step: Step = 'finger'; for (const id of steps) if (state.at > stepAt(id) - 0.06) step = id; return { at: state.at, step, tall: zoom(widest, closest, state.at), playing: state.playing } },
    dispose() { for (const one_ of trash) one_.dispose() },
  }
  return api satisfies Place & Record<string, unknown>
}
export type SizePlace = ReturnType<typeof createSizePlace>
