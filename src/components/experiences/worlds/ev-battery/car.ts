/**
 * The car round the battery, drawn as glass: nothing but its outline, its windows and its lamps, over the parts that
 * matter. The shape is one smooth surface (a cubic B-spline over a net of points) made up for this world and not taken
 * from any make. Metres; x runs from tail to nose, y is up, z is to the right.
 */
import * as T from 'three'
import { box, Kit, rod } from './kit'
import { contact, ease, type Stuff } from './studio'

type P = [number, number, number]
/** Slices from nose to tail: where, how far the sides are swept back, height of the top, half width and drop of the roof edge, height and half width of the belt line, greatest half width, half width of the sill, underside. */
const SLICES = [
  [2.4, .03, .661, .234, .008, .631, .31, .34, .326, .217], [2.392, .087, .686, .48, .012, .648, .609, .68, .678, .211], [2.33, .27, .735, .55, .016, .7, .78, .89, .8, .19], [2.12, .27, .79, .6, .016, .765, .83, .955, .86, .175],
  [1.86, .12, .84, .62, .014, .815, .84, .965, .87, .17], [1.56, .03, .885, .64, .012, .86, .845, .965, .87, .17], [1.28, 0, .92, .66, .01, .885, .85, .955, .87, .17], [1.04, 0, .99, .68, .016, .905, .852, .948, .87, .17],
  [.74, 0, 1.165, .67, .034, .915, .852, .944, .87, .17], [.42, 0, 1.345, .64, .052, .92, .85, .942, .87, .17], [.08, 0, 1.462, .605, .064, .924, .848, .942, .87, .17], [-.32, 0, 1.502, .59, .066, .93, .845, .944, .87, .17],
  [-.72, 0, 1.482, .58, .064, .94, .84, .95, .87, .17], [-1.1, 0, 1.405, .565, .056, .958, .83, .96, .87, .17], [-1.45, 0, 1.285, .55, .044, .98, .81, .965, .87, .175], [-1.78, -.03, 1.15, .55, .03, .995, .78, .952, .86, .19],
  [-2.06, -.1, 1.05, .58, .018, .985, .76, .925, .84, .23], [-2.26, -.17, 1.012, .6, .012, .945, .74, .885, .8, .29], [-2.33, -.19, .86, .55, .012, .82, .69, .82, .74, .34], [-2.35, -.1, .72, .3, .01, .7, .4, .45, .4, .46],
]
const ACROSS = 13
const NET: P[][] = [
  Array.from({ length: ACROSS + 1 }, (): P => [2.401, .415, 0]),
  ...SLICES.map(([x, sweep, top, edge, drop, belt, glass, wide, sill, floor]): P[] => {
    const at = (y: number, z: number): P => [x - sweep * Math.min(1, z / .94) ** 2, y, z], roof = top - drop, low = Math.max(floor + .02, .26), mid = (belt + low) / 2, e = edge * 1.08
    return [at(top, 0), at(top - drop * .1, edge * .45), at(top - drop * .42, edge * .86), at(roof - drop * .5, e), at(roof + (belt - roof) * .4, e + (glass - e) * .42), at(roof + (belt - roof) * .8, e + (glass - e) * .84),
      at(belt + .004, glass + (wide - glass) * .3), at(belt - .045, wide), at(mid + .06, wide - .004), at(mid - .1, wide - .022), at(low + .02, sill + .02), at(floor + .005, sill - .05), at(floor, sill * .55), at(floor, 0)]
  }),
  Array.from({ length: ACROSS + 1 }, (): P => [-2.35, .6, 0]),
]
const ALONG = NET.length - 1
const cubic = (t: number) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t ** 2 + 4) / 6, (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6, t ** 3 / 6]
/** The point of the net at (i, j). Beyond the middle line it is mirrored; beyond the ends it repeats. */
function knot(i: number, j: number): P { const row = NET[Math.min(ALONG, Math.max(0, i))]; if (j >= 0 && j <= ACROSS) return row[j]; const [x, y, z] = row[j < 0 ? -j : 2 * ACROSS - j]; return [x, y, -z] }
/** The surface at u (0 nose to ALONG tail) and v (0 top to ACROSS underside). */
export function skin(u: number, v: number): P {
  if (u <= 0) return NET[0][0]; if (u >= ALONG) return NET[ALONG][0]
  const i = Math.min(ALONG - 1, Math.floor(u)), j = Math.min(ACROSS - 1, Math.floor(v)), a = cubic(u - i), b = cubic(v - j), out: P = [0, 0, 0]
  for (let m = 0; m < 4; m++) for (let n = 0; n < 4; n++) { const p = knot(i + m - 1, j + n - 1), w = a[m] * b[n]; for (let k = 0; k < 3; k++) out[k] += p[k] * w }
  return out
}
/** Both halves as one mesh. `aAcross` tells the shader which part of the body it is on. */
export function bodyGeometry(along = 150, across = 84) {
  const pos: number[] = [], where: number[] = [], index: number[] = [], w = across + 1
  for (const side of [1, -1]) {
    const base = pos.length / 3
    for (let a = 0; a <= along; a++) for (let c = 0; c <= across; c++) { const v = c / across * ACROSS, p = skin(a / along * ALONG, v); pos.push(p[0], p[1], p[2] * side); where.push(v) }
    for (let a = 0; a < along; a++) for (let c = 0; c < across; c++) { const k = base + a * w + c, q = [k, k + 1, k + w, k + w + 1]; if (side > 0) index.push(q[0], q[2], q[1], q[1], q[2], q[3]); else index.push(q[0], q[1], q[2], q[1], q[3], q[2]) }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aAcross', new T.Float32BufferAttribute(where, 1)); g.setIndex(index); g.computeVertexNormals()
  // The seam along the middle belongs to both halves.
  const n = g.getAttribute('normal') as T.BufferAttribute, half = n.count / 2
  for (let k = 0; k < half; k++) if (Math.abs(pos[k * 3 + 2]) < 1e-5) { const x = n.getX(k) + n.getX(k + half), y = n.getY(k) + n.getY(k + half), l = Math.hypot(x, y) || 1; n.setXYZ(k, x / l, y / l, 0); n.setXYZ(k + half, x / l, y / l, 0) }
  return g
}
const FRONT = 1.5, REAR = -1.42, AXLE = .35, ARCH = .4, TRACK = .79
/** The pack hangs this far above the road, between the axles. */
export const RIDE = .172

const GLASS = /* glsl */`varying vec3 vAt, vLocal, vFace; varying float vAcross; uniform float uBack;
float band(float d, float w) { float f = fwidth(d) + 1e-5, t = max(w, f * .75); return (1. - smoothstep(t - f * .5, t + f * .75, abs(d))) * min(1., (w + f * .3) / t); }
float inside(float d) { float f = fwidth(d) + 1e-5; return smoothstep(-f, f, d); }
void main() {
  vec3 p = vLocal, v = normalize(cameraPosition - vAt), n = normalize(vFace); float z = abs(p.z), a = vAcross;
  vec2 w1 = vec2(p.x - ${FRONT.toFixed(3)}, p.y - ${AXLE.toFixed(3)}), w2 = vec2(p.x - ${REAR.toFixed(3)}, w1.y); float arch = min(length(w1), length(w2)) - ${ARCH.toFixed(3)};
  if (z > .5 && arch < 0. || a > 11.28) discard;
  if (dot(n, v) < 0.) n = -n;
  // Side windows, windscreen, glass roof and rear window; then the joints of the doors and the bonnet.
  float slant = (5.6 - a) * .1, side = min(min(a - 3.32, 5.62 - a), min((.94 - slant * 1.6 - p.x) * 6., (p.x + 1.62 - (5.6 - a) * .2) * 6.));
  float screen = min(2.62 - a, min((1.06 - z * z * .16 - p.x) * 5., (p.x - .07 + z * z * .1) * 5.)), roof = min(2.5 - a, min((-.03 + z * z * .1 - p.x) * 5., (p.x + 1.02) * 5.)), rear = min(2.5 - a, min((-1.12 - p.x) * 5., (p.x + 2.) * 5.));
  float open = max(max(side, screen), max(roof, rear)), pane = inside(open), frame = inside(open + .13) * (1. - pane) + inside(side) * band(p.x + .38, .02);
  float joint = a > 5.6 && a < 10. ? max(band(p.x - .82 - (a - 6.) * .012, .0035), max(band(p.x + .36, .0035), a < 8.4 ? band(p.x + 1.18 - (a - 6.) * .05, .0035) : 0.)) : 0.;
  if (a < 5.02 && p.x > 1.02 && p.x < 2.16) joint = max(joint, max(band(p.x - 1.12 + z * z * .16, .0035), band(p.x - 2.1 + z * z * .2, .0035)));
  joint = max(joint, a < 5.4 && p.x > 1.02 && p.x < 2.16 ? band(a - 5.02, .014) : 0.);
  float nv = clamp(dot(n, v), 0., 1.), rim = pow(1. - nv, 2.6); vec3 r = reflect(-v, n);
  // The long lamp overhead, seen in the skin: the one bright line that makes it glass.
  float lamp = smoothstep(.60, .70, r.y) * (1. - smoothstep(.84, .94, r.y)) * (.35 + .65 * smoothstep(-.2, .7, r.z));
  vec3 c = mix(vec3(.34, .43, .51), vec3(.10, .135, .17), rim); float cover = mix(.15, .06, pane) + .74 * rim;
  cover = max(cover, max(.66 * frame, .58 * joint)); c = mix(c, vec3(.05, .065, .08), clamp(frame + joint, 0., 1.) * .8);
  if (z > .5) { float lip = band(arch - .012, .012); cover = max(cover, .66 * lip); c = mix(c, vec3(.07, .09, .11), lip); }
  c = mix(c, vec3(2.2), lamp * mix(.85, .4, pane)); cover = max(cover, lamp * mix(.4, .14, pane));
  float nose = smoothstep(1.92, 2.08, p.x) * (1. - smoothstep(.85, .91, z)), ly = p.y - .65 + z * z * .017, house = nose * smoothstep(.47, .58, z) * (1. - smoothstep(.045, .057, abs(ly)));
  c = mix(c, vec3(.04, .05, .06), house); cover = max(cover, .7 * house); float glow = max(band(ly - .039, .007) * nose, band(ly + .008, .014) * house * step(.2, fract(z * 15.8))); c = mix(c, vec3(4.), glow); cover = max(cover, glow);
  float tail = (1. - smoothstep(-2.12, -1.91, p.x)) * (1. - smoothstep(.83, .91, z)) * band(p.y - .854 - .037 * z, .016); c = mix(c, vec3(1.5, .02, .03), tail); cover = max(cover, tail);
  gl_FragColor = vec4(c, clamp(cover, 0., 1.) * uBack);
}`

/** A wheel in dark rubber and drawn aluminium: five pairs of tapered spokes on a deep barrel. */
function wheel(kit: Kit, s: Stuff, rubber: T.Material, x: number, side: number, turns: number) {
  const z = TRACK * side, flat = Math.PI / 2, R = AXLE, lathe = (line: number[][]) => new T.LatheGeometry(line.map(([r, h]) => new T.Vector2(r, h * side)), turns)
  const tread = [-.052, 0, .052].flatMap(h => [[R, h - .006], [R - .007, h - .004], [R - .007, h + .004], [R, h + .006]])
  const rings = [[.24, -.096], [.259, -.114], [.319, -.119], [R - .008, -.101], [R, -.08], ...tread, [R, .08], [R - .008, .101], [.319, .119], [.296, .12], [.267, .117], [.24, .096]], barrel = [[.2, -.09], [.246, -.099], [.254, -.103], [.254, .1], [.246, .105], [.236, .086], [.2, -.05]]
  kit.add(rubber, lathe(side > 0 ? rings : rings.reverse()), x, AXLE, z, flat); kit.add(s.frame, lathe(side > 0 ? barrel : barrel.reverse()), x, AXLE, z, flat)
  kit.add(s.plastic, rod(.2, .02, turns), x, AXLE, z + .02 * side, flat); kit.add(s.frame, rod(.062, .034, 30), x, AXLE, z + .094 * side, flat); kit.add(s.plastic, rod(.03, .008, 26), x, AXLE, z + .113 * side, flat)
  for (let k = 0; k < 5; k++) for (const half of [-1, 1]) {
    const shape = new T.Shape(); shape.moveTo(.04, 0); for (const [a, b] of [[.066, .027], [.239, .081], [.245, .047], [.119, .012], [.07, 0]]) shape.lineTo(a, half * b); shape.closePath()
    kit.add(s.frame, new T.ExtrudeGeometry(shape, { depth: .024, bevelEnabled: true, bevelThickness: .002, bevelSize: .002, bevelSegments: 1 }), x, AXLE, z + (side > 0 ? .08 : -.104), 0, 0, k * Math.PI * .4)
  }
}

export class Car {
  readonly group = new T.Group()
  constructor(s: Stuff, light: boolean) {
    const rubber = new T.MeshPhysicalMaterial({ color: new T.Color(.022, .024, .027), roughness: .82, envMap: s.steel.envMap, envMapIntensity: .8 }), kit = new Kit(), turns = light ? 40 : 64
    for (const x of [FRONT, REAR]) {
      for (const side of [-1, 1]) wheel(kit, s, rubber, x, side, turns)
      // A motor on each axle, its gears, and the two shafts that turn the wheels.
      const k = x > 0 ? .84 : 1; kit.add(s.frame, rod(.15 * k, .36, 40), x, AXLE + .01, .1, Math.PI / 2); for (let n = 0; n < 9; n++) kit.add(s.frame, rod(.163 * k, .01, 40), x, AXLE + .01, -.05 + n * .036, Math.PI / 2)
      kit.add(s.frame, box(.28 * k, .3 * k, .16, .05), x + .02, AXLE + .01, -.18); for (const side of [-1, 1]) kit.add(s.steel, rod(.02, .42, 14), x, AXLE, .48 * side, Math.PI / 2); kit.add(s.paint, box(.28, .085, .34, .02), x + .03, AXLE + .19, .02)
    }
    // The orange cables, from the plugs of the battery to the front motor.
    for (const z of [-.17, -.09]) kit.add(s.cable, new T.TubeGeometry(new T.CatmullRomCurve3([[1.2, RIDE + .056], [1.27, RIDE + .06], [1.33, RIDE + .16], [1.36, AXLE + .19], [1.44, AXLE + .2]].map(([x, y]) => new T.Vector3(x, y, z)), false, 'centripetal'), 40, .0125, 12), 0, 0, 0)
    kit.build(this.group, false); for (const m of this.group.children) if ((m as T.Mesh).material === rubber) m.userData.own = rubber
    const look = (side: T.Side, much: number) => new T.ShaderMaterial({ uniforms: { uBack: { value: much } }, fragmentShader: GLASS, side, transparent: true, depthWrite: false, vertexShader: 'attribute float aAcross; varying vec3 vAt, vLocal, vFace; varying float vAcross; void main() { vec4 p = modelMatrix * vec4(position, 1.); vLocal = position; vAt = p.xyz; vFace = mat3(modelMatrix) * normal; vAcross = aAcross; gl_Position = projectionMatrix * viewMatrix * p; }' })
    const body = bodyGeometry(light ? 110 : 170, light ? 60 : 96)
    for (const [side, much, order] of [[T.BackSide, .42, 5], [T.FrontSide, 1, 7]] as const) { const m = new T.Mesh(body, look(side, much)); m.renderOrder = order; m.userData.own = m.material; this.group.add(m) }
    this.group.add(this.seats())
    // It stands on the road: a soft shadow under the body and a dark one where each tyre touches.
    const under = contact(3.7, 1.35, .13, .42); under.position.y = .0012; this.group.add(under); for (const x of [FRONT, REAR]) for (const side of [-1, 1]) { const foot = contact(.12, .2, .045, .75); foot.position.set(x, .0018, TRACK * side); this.group.add(foot) }
  }
  /** Two seats in front and a bench behind, as pale as the body: only to show what the battery lies under. */
  private seats() {
    const cloth = new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec3 vAt, vFace; void main() { vec4 p = modelMatrix * vec4(position, 1.); vAt = p.xyz; vFace = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: 'varying vec3 vAt, vFace; void main() { float rim = pow(1. - abs(dot(normalize(vFace), normalize(cameraPosition - vAt))), 1.7); gl_FragColor = vec4(mix(vec3(.62, .69, .75), vec3(.2, .26, .31), rim), .07 + .5 * rim); }' })
    const kit = new Kit(), seat = (x: number, z: number, wide: number, tall: number) => { kit.add(cloth, box(.5, .15, wide, .06), x, .52, z, 0, 0, .08); kit.add(cloth, box(.14, tall, wide * .94, .06), x - .3, .52 + tall * .46, z, 0, 0, .24) }
    for (const z of [-.37, .37]) { seat(.2, z, .5, .62); kit.add(cloth, box(.08, .16, .25, .035), -.21, 1.17, z, 0, 0, .12) } seat(-.72, 0, 1.26, .56); for (const z of [-.36, .36]) kit.add(cloth, box(.07, .12, .23, .03), -1.13, 1.07, z, 0, 0, .16)
    const group = new T.Group(); kit.build(group, false); group.children.forEach(m => { m.renderOrder = 4; m.userData.own = cloth }); return group
  }
  /** `d` steps into the battery the body has risen this far. It is gone before the first step is over. */
  set(d: number, floor: number) { this.group.position.y = floor + .55 * ease(.04, .5, d) ** 1.4 }
}
