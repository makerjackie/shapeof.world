/**
 * Bacteriophage T4, a virus that preys on this bacterium. A few stand on its
 * skin on six thin legs. When one is looked at, the sheath of its tail shrinks
 * to less than half, drives the tube inside it through the skin, and the DNA
 * packed in the head runs down into the cell.
 *
 * Sizes are nanometres and measured (Leiman et al. 2010, Rao & Black 2010). How
 * the legs are held and how fast it all goes is drawn. See SOURCE.md.
 */
import { BufferAttribute, BufferGeometry, FrontSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Quaternion, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { bacterium, phage, smooth } from './model'
import { glow, type Optics } from './optics'

const radius = bacterium.width / 2
/** Where they stand: along the body and around it. The first is the one the lens goes to; the last has already done its work. */
const seats = [{ x: 0.36, turn: 0.95, state: 0 }, { x: -0.52, turn: 2.75, state: 1 }, { x: 0.08, turn: -1.05, state: 1 }, { x: 0.66, turn: 3.9, state: 2 }]
const part = { head: 0, plate: 1, sheath: 2, tube: 3, leg: 4, strand: 5 }

const vertex = /* glsl */ `
  attribute vec3 aSeat; attribute vec2 aOn; attribute float aPart; // along, around, state of this one
  uniform float uTwist, uFire, uFlow;
  varying vec3 vNormal, vView, vAt; varying vec2 vOn; varying float vPart, vFull, vPull;
  void main() {
    float mine = step(aSeat.z, .5), spent = step(1.5, aSeat.z), pull = max(mine * uFire, spent), flow = max(mine * uFlow, spent);
    float tail = mix(${phage.sheath.toFixed(1)}, ${phage.short.toFixed(1)}, pull), base = ${phage.plate.toFixed(1)};
    vec3 p = position, n = normal;
    if (aPart < .5) p.y += base + tail + 5.;
    else if (aPart > 1.5 && aPart < 2.5) { p.xz *= mix(1., ${(phage.fat / phage.thin).toFixed(3)}, pull); p.y = base + aOn.x * tail; }
    else if (aPart > 2.5 && aPart < 3.5) p.y += base + tail;
    else if (aPart > 4.5) {
      // The strand of DNA runs out below the tube and curls up inside the cell.
      float s = aOn.x * flow, loose = smoothstep(.0, .5, s);
      p = p * step(.01, flow) + vec3(loose * 26. * sin(s * 23.), -(base * .4 + s * 130.), loose * 26. * cos(s * 17.));
    }
    // The ground under the legs is round.
    if (aPart > 3.5 && aPart < 4.5) p.y -= p.z * p.z / ${(radius * 2000).toFixed(0)}. ;
    float a = aSeat.y + uTwist, c = cos(a), s = sin(a);
    mat3 stand = mat3(1., 0., 0., 0., c, s, 0., -s, c);
    vec4 view = modelViewMatrix * vec4(vec3(aSeat.x, 0., 0.) + stand * (vec3(0., ${radius.toFixed(3)}, 0.) + p * .001), 1.);
    vNormal = normalMatrix * (stand * n); vView = view.xyz; vAt = position; vOn = aOn; vPart = aPart; vFull = 1. - flow; vPull = pull;
    gl_Position = projectionMatrix * view;
  }
`
const fragment = /* glsl */ `
  uniform float uShow;
  varying vec3 vNormal, vView, vAt; varying vec2 vOn; varying float vPart, vFull, vPull;
  void main() {
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float pixel = -vView.z / (uScale * uPixels) * 1000., fine = smoothstep(2.2, .7, pixel); // nanometres a pixel covers
    float edge = max(1. - abs(dot(n, v)), 0.), key = max(dot(n, normalize(vec3(-.45, .70, .55))), 0.);
    vec3 light = mix(sideLight(normalize(n.xy + 1e-4)), vec3(.75, .70, 1.), .5), color;
    if (vPart < .5) {
      // A shell of twenty faces, paved with proteins in sixes; the packed DNA shines through until it has gone.
      vec3 b = vec3(vOn, 1. - vOn.x - vOn.y), g = b * 7., r = floor(g + .5), d = abs(g - r);
      if (d.x > d.y && d.x > d.z) r.x = 7. - r.y - r.z; else if (d.y > d.z) r.y = 7. - r.x - r.z; else r.z = 7. - r.x - r.y;
      float bump = smoothstep(.62, .12, length(g - r)), seam = smoothstep(.055, .0, min(b.x, min(b.y, b.z)));
      color = vec3(.30, .22, .78) * (.10 + .75 * key) * mix(1., .55 + .75 * bump, fine) + light * (pow(edge, 3.) * .4 + seam * .30);
      float inside = vFull * smoothstep(1., .25, edge), coil = .55 + .45 * sin(vAt.y * 1.15 + noise(vAt * .09) * 5.);
      color += vec3(.22, .80, .62) * inside * mix(.30, .18 + .38 * coil, fine);
    } else if (vPart < 1.5) color = vec3(.42, .40, .92) * (.14 + .72 * key) + light * pow(edge, 3.) * .5;
    else if (vPart < 2.5) {
      // Gold, because this is what pushes: rings of six that wind round the tube.
      float ring = sin(vOn.x * ${(23 * Math.PI * 2).toFixed(2)}), wind = sin(vOn.y * 6. + vOn.x * mix(6.9, 13.2, vPull) * 6.);
      color = vec3(1., .60, .18) * (.12 + .82 * key) * mix(1., .62 + .28 * ring + .22 * wind, fine) + vec3(1., .85, .55) * pow(edge, 3.) * .3;
    } else if (vPart < 3.5) color = vec3(.85, .88, 1.) * (.2 + .6 * key + .3 * edge);
    else if (vPart < 4.5) color = vec3(.55, .52, 1.) * (.30 + .7 * key + .35 * edge);
    else { if (vFull > .99) discard; color = vec3(.35, 1.1, .85) * (.4 + .6 * key + .3 * edge); }
    gl_FragColor = vec4(color, .94) * uShow;
  }
`

/** Marks every corner with the part it belongs to. */
const label = (geometry: BufferGeometry, which: number) => geometry.setAttribute('aPart', new BufferAttribute(new Float32Array(geometry.getAttribute('position').count).fill(which), 1))
/** A round body from a line of heights and radii. */
function turned(line: (t: number) => [number, number], rows: number, sides: number, which: number, twist = 0) {
  const place: number[] = [], out: number[] = [], on: number[] = [], index: number[] = []
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= sides; j++) {
    const t = i / rows, a = j / sides * Math.PI * 2, [y, r] = line(t), [y1, r1] = line(Math.min(1, t + 0.01)), [y0, r0] = line(Math.max(0, t - 0.01)), size = Math.hypot(y1 - y0, r1 - r0) || 1
    // The plate at the foot has six corners.
    const wide = twist ? r * (1 + 0.09 * Math.cos(a * 6)) : r
    place.push(wide * Math.cos(a), y, wide * Math.sin(a)); out.push((y1 - y0) / size * Math.cos(a), -(r1 - r0) / size, (y1 - y0) / size * Math.sin(a)); on.push(t, a)
    if (i < rows && j < sides) { const p = i * (sides + 1) + j, q = p + sides + 1; index.push(p, q, p + 1, q, q + 1, p + 1) }
  }
  return finish(place, out, on, index, which)
}
function finish(place: number[], out: number[], on: number[], index: number[], which: number) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(place), 3)); geometry.setAttribute('normal', new BufferAttribute(new Float32Array(out), 3)); geometry.setAttribute('aOn', new BufferAttribute(new Float32Array(on), 2)); geometry.setIndex(index)
  return label(geometry, which)
}
/** The head: twenty faces, stretched along the tail. */
function head() {
  const r = phage.wide / 2 * 0.96, up = r * 1.118, lift = phage.long / 2 - up, corner = (i: number, top: number) => { const a = (i + (top > 0 ? 0 : 0.5)) / 5 * Math.PI * 2; return new Vector3(r * Math.cos(a), top * (up / Math.sqrt(5) + lift), r * Math.sin(a)) }
  const tip = new Vector3(0, up + lift, 0), foot = tip.clone().negate(), place: number[] = [], out: number[] = [], on: number[] = [], index: number[] = [], middle = new Vector3(0, phage.long / 2, 0)
  const face = (a: Vector3, b: Vector3, c: Vector3) => {
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(), order = n.dot(a.clone().add(b).add(c)) < 0 ? [a, c, b] : [a, b, c]
    if (order[1] === c) n.negate()
    order.forEach((p, i) => { place.push(...p.clone().add(middle).toArray()); out.push(...n.toArray()); on.push(i === 0 ? 1 : 0, i === 1 ? 1 : 0); index.push(index.length) })
  }
  for (let i = 0; i < 5; i++) {
    face(tip, corner(i, 1), corner(i + 1, 1)); face(foot, corner(i, -1), corner(i + 1, -1))
    face(corner(i, 1), corner(i + 1, 1), corner(i, -1)); face(corner(i, -1), corner(i + 1, -1), corner(i + 1, 1))
  }
  return finish(place, out, on, index, part.head)
}
/** A thin rod from one point to another. */
function rod(from: Vector3, to: Vector3, thick: number) {
  const geometry = turned(t => [t * from.distanceTo(to), thick], 1, 8, part.leg)
  return geometry.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), to.clone().sub(from).normalize())).translate(from.x, from.y, from.z)
}

export function createPhages(shared: Optics, twist: { value: number }) {
  const pieces = [
    head(),
    turned(t => t < 0.25 ? [phage.long * 0 - 4 + t * 16, 9] : [t * 8 - 2, 9 - t * 3], 6, 20, part.head),
    turned(t => { const y = [0, 3, 12, 20, 27, 28][Math.round(t * 5)]!, r = [14, 25, 26, 21, 13, 0.1][Math.round(t * 5)]!; return [y, r] }, 5, 48, part.plate, 1),
    turned(t => [t * phage.sheath, phage.thin / 2], 46, 28, part.sheath),
    turned(t => [-phage.sheath - 1.5 + t * (phage.sheath + 1), t < 0.04 ? 1.5 + t * 80 : 4.8], 26, 14, part.tube),
  ]
  // The legs are 144 nanometres long with a knee half way.
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.5) / 6 * Math.PI * 2, at = (r: number, y: number, side = 0) => new Vector3(r * Math.cos(a + side), y, r * Math.sin(a + side)), knee = at(82, 66 + (i % 3) * 3, 0.05 * (i % 2 ? 1 : -1)), toe = at(118 + (i * 5) % 9, 1)
    pieces.push(rod(at(23, 19), knee, 2), rod(knee, toe, 1.7))
    for (const [spot, size] of [[knee, 3], [toe, 2.6]] as const) pieces.push(turned(t => [Math.cos(Math.PI * (1 - t)) * size, Math.sin(Math.PI * t) * size + 0.01], 6, 10, part.leg).translate(spot.x, spot.y, spot.z))
  }
  pieces.push(turned(t => [t * 0.01, 1.5], 120, 8, part.strand))
  const one = mergeGeometries(pieces)!, all = new InstancedBufferGeometry()
  for (const name of ['position', 'normal', 'aOn', 'aPart']) all.setAttribute(name, one.getAttribute(name))
  all.setIndex(one.index); all.setAttribute('aSeat', new InstancedBufferAttribute(new Float32Array(seats.flatMap(({ x, turn, state }) => [x, turn, state])), 3)); all.instanceCount = seats.length
  const fire = { value: 0 }, flow = { value: 0 }, show = { value: 1 }
  const mesh = new Mesh(all, glow(shared, { vertexShader: vertex, fragmentShader: fragment, side: FrontSide, depthWrite: true, uniforms: { uTwist: twist, uFire: fire, uFlow: flow, uShow: show } }))
  mesh.renderOrder = 41; mesh.frustumCulled = false
  const spot = new Vector3()
  let spent = 0
  return {
    mesh, show, spot, turn: seats[0]!.turn,
    /** Half way up the one the lens goes to, `lift` micrometres above the skin. */
    place(roll: number, lift: number, out: Vector3) { const a = seats[0]!.turn + roll; return out.set(seats[0]!.x, (radius + lift) * Math.cos(a), (radius + lift) * Math.sin(a)) },
    /** Goes on while the lens is there and starts afresh once it has left. */
    act(seconds: number, there: number) {
      spent = there >= 0.97 ? spent + seconds : there <= 0.01 ? 0 : spent
      fire.value = smooth(1.2, 1.55, spent); flow.value = smooth(1.9, 7, spent)
      this.place(twist.value, 0.2, spot)
    },
  }
}
