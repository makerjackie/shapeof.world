/**
 * The chloroplasts of Euglena. A young cell has ten: flat, lobed plates that lie
 * just under its coat. One of them opens for the lens. Inside, thin sheets that
 * catch light lie in piles of three, a ball of enzymes sits in the middle, and a
 * cap of stored sugar covers it on either side.
 *
 * Lengths are micrometres. On a plate `u` runs along the cell, `v` around it and
 * `w` outward. How many there are, how much room they take and how the sheets
 * are piled is measured; where each one lies is drawn. See SOURCE.md.
 */
import { BufferAttribute, BufferGeometry, DoubleSide, Group, Matrix4, Quaternion, Vector3 } from 'three'
import { seeded } from './body'
import { clamp, euglena, smooth } from './model'
import { glow, type Optics } from './optics'
import { adder, instanced, square } from './resident'

const outlineAt = (t: number) => euglena.width / 2 * (1 - (1 - clamp(t / 0.34)) ** 2.3) ** 0.62 * (1 - clamp((t - 0.42) / 0.58) ** 1.65) ** 1.05
const outlines = Float64Array.from({ length: 4097 }, (_, i) => outlineAt(i / 4096))
/** Half the width of the cell. It is asked for hundreds of thousands of times while the plates are laid out, so it is looked up, except at the round tips. */
export const spindle = (t: number) => {
  if (!(t > 0.02 && t < 0.98)) return outlineAt(t)
  const at = t * 4096, i = Math.floor(at)
  return outlines[i]! + (outlines[i + 1]! - outlines[i]!) * (at - i)
}
/** A point of the cell: along it, around it, and from the middle line (0) to the coat (1). */
export const euglenaPoint = (t: number, turn: number, depth: number, out = new Vector3()) => {
  const r = spindle(t) * depth, bow = 1.5 * Math.sin((t - 0.1) * Math.PI * 1.15)
  return out.set(euglena.length * (0.5 - t), r * Math.cos(turn) + bow, r * Math.sin(turn))
}

type Plate = { t: number; turn: number; size: number; seed: number }
const thick = 0.55, bulge = 0.24, gap = 0.3
/** The one that opens stands at the widest part, clear of its neighbours. */
export const plates: Plate[] = [
  { t: 0.225, turn: 0.4, size: 2.97, seed: 1 }, { t: 0.24, turn: 2.7, size: 3.08, seed: 2 }, { t: 0.27, turn: 4.7, size: 3.41, seed: 3 },
  { t: 0.40, turn: 1.5, size: 3.96, seed: 4 }, { t: 0.41, turn: 3.65, size: 3.96, seed: 5 }, { t: 0.455, turn: 5.75, size: 3.96, seed: 6 },
  { t: 0.585, turn: 2.45, size: 3.85, seed: 7 }, { t: 0.62, turn: 4.6, size: 3.63, seed: 8 }, { t: 0.635, turn: 0.4, size: 3.63, seed: 9 },
  { t: 0.78, turn: 3.3, size: 2.64, seed: 10 },
]
const opens = plates[3]!

const outline = ({ size, seed }: Plate, angle: number) =>
  size * (1 + 0.17 * Math.sin(angle * 3 + seed * 1.7) + 0.11 * Math.sin(angle * 5 + seed * 2.9) + 0.05 * Math.sin(angle * 9 + seed))
/** Half the thickness at a share of the way out to the rim. */
const half = (share: number) => thick * Math.sqrt(Math.max(0, 1 - share ** 2.8)) + bulge * Math.exp(-((share / 0.3) ** 2))
const around = ({ t }: Plate) => Math.max(1.6, spindle(t) - 0.9)
const onPlate = (plate: Plate, u: number, v: number, w: number, out = new Vector3()) => {
  const t = clamp(plate.t - u / euglena.length, 0.03, 0.97), coat = spindle(t)
  return euglenaPoint(t, plate.turn + v / around(plate), Math.max(0.1, coat - gap - thick + w) / Math.max(0.2, coat), out)
}
/** Share of the cell that its chloroplasts fill. */
export function plastidShare() {
  let cell = 0, green = 0
  for (let i = 0; i < 400; i++) cell += Math.PI * spindle((i + 0.5) / 400) ** 2 * euglena.length / 400
  for (const plate of plates) for (let i = 0; i < 60; i++) for (let j = 0; j < 60; j++) { const share = (i + 0.5) / 60, r = outline(plate, j / 60 * Math.PI * 2); green += 2 * half(share) * 1.2 * 0.88 * r * r * share / 60 * Math.PI * 2 / 60 }
  return green / cell
}
const spread = (plate: Plate, share: number, angle: number) => { const r = outline(plate, angle) * share; return [r * 1.2 * Math.cos(angle), r * 0.88 * Math.sin(angle)] as const }

/** Sheets of points laid out by share and angle; each corner knows its place on the plate. */
function sheets(plate: Plate, list: { height: (share: number) => number; reach: (angle: number) => number; kind: number }[], rings: number, sides: number, up?: number) {
  const place: number[] = [], normal: number[] = [], on: number[] = [], kind: number[] = [], index: number[] = []
  const p = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3()
  for (const { height, reach, kind: which } of list) {
    const at = (share: number, angle: number, out: Vector3) => { const r = share * reach(angle), [u, v] = spread(plate, r, angle); return onPlate(plate, u, v, height(r), out) }
    const first = place.length / 3
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= sides; j++) {
      // Rings crowd towards the rim, where the plate turns over.
      const share = 1 - (1 - i / rings) ** 1.7, angle = j / sides * Math.PI * 2, r = share * reach(angle), [u, v] = spread(plate, r, angle)
      at(share, angle, p); place.push(p.x, p.y, p.z)
      const inner = Math.min(share, 0.996)
      at(inner + 0.004, angle, a).sub(at(Math.max(0, inner - 0.004), angle, b))
      at(Math.max(0.01, inner), angle + 0.02, b).sub(at(Math.max(0.01, inner), angle - 0.02, c))
      if (share < 0.01) { onPlate(plate, 0, 0, 1, a).sub(onPlate(plate, 0, 0, 0, b)).normalize() } else a.cross(b).normalize()
      if (up !== undefined && a.dot(onPlate(plate, u, v, 1, b).sub(onPlate(plate, u, v, 0, c))) * (which < 0 ? -1 : 1) < 0) a.negate()
      normal.push(a.x, a.y, a.z); on.push(u, v, height(r), r); kind.push(which)
      if (i < rings && j < sides) { const q = first + i * (sides + 1) + j, s = q + sides + 1; if (which < 0) index.push(q, q + 1, s, s, q + 1, s + 1); else index.push(q, s, q + 1, s, s + 1, q + 1) }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(place), 3))
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  geometry.setAttribute('aOn', new BufferAttribute(new Float32Array(on), 4))
  geometry.setAttribute('aKind', new BufferAttribute(new Float32Array(kind), 1))
  geometry.setIndex(index)
  return geometry
}

/** Everything in here is cut along one slanted plane, so that the pile of sheets shows like the pages of a book. */
const cut = /* glsl */ `
  uniform float uOpen;
  float cutAt(float w) { return mix(-6., -.15, uOpen) + w * 1.75; }
`
const plateVertex = /* glsl */ `
  attribute vec4 aOn; attribute float aKind;
  varying vec3 vNormal, vView, vLocal; varying vec4 vOn; varying float vKind;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.);
    vNormal = normalMatrix * normal; vView = view.xyz; vLocal = position; vOn = aOn; vKind = aKind;
    gl_Position = projectionMatrix * view;
  }
`
/** From outside: living green, grainy, with the sheets showing through as faint lines and a pale middle. */
const plateFragment = /* glsl */ `
  ${cut}
  uniform float uOpens, uFar;
  varying vec3 vNormal, vView, vLocal; varying vec4 vOn; varying float vKind;
  void main() {
    float beyond = uOpens > .5 ? vOn.y - cutAt(vOn.z) : 1.;
    if (beyond < 0.) discard;
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float facing = abs(dot(n, v)), edge = max(1. - facing, 0.);
    if (dot(n, v) < 0.) n = -n;
    float key = max(dot(n, normalize(vec3(-.45, .70, .55))), 0.), r = vOn.w;
    // The sheets inside lie parallel to the plate and show through as fine lines that follow its outline.
    float cloud = noise(vLocal * 1.3 + 9.), fine = noise(vLocal * 9.) * .6 + noise(vLocal * 21. + 3.) * .4;
    float turns = r * r * 15. + cloud * 2.4 + fine * .5, wide = fwidth(turns), lines_ = smoothstep(.5, .0, abs(fract(turns) - .5)) * smoothstep(.6, .15, wide);
    vec3 color = mix(vec3(.006, .062, .010), vec3(.105, .47, .030), clamp(key * .82 + (fine - .5) * .30 + (cloud - .5) * .35, 0., 1.));
    color *= .93 + .15 * lines_;
    // Light that has soaked through leaves on the far side, a warmer green.
    color += vec3(.20, .46, .015) * sq(1. - key) * (.10 + .22 * cloud);
    // The middle, where the enzymes sit between two caps of stored sugar, is paler and ringed with light.
    float middle = smoothstep(.33, .20, r), ring = exp(-sq((r - .28) / .055));
    color = mix(color, vec3(.33, .60, .26) * (.22 + .60 * key), middle * .60) + vec3(.55, .95, .60) * ring * (.04 + .20 * key);
    color += vec3(.36, 1., .22) * (pow(edge, 3.) * .34 + smoothstep(.80, .98, edge) * .42);
    color += vec3(.85, 1., .85) * pow(max(dot(reflect(-v, n), normalize(vec3(-.45, .70, .55))), 0.), 26.) * .13;
    // Three skins, one inside the other: they show as three bright lines where the plate is cut.
    if (uOpens > .5) {
      float pixel = max(fwidth(beyond), 1e-4), three = 0.;
      for (int i = 0; i < 3; i++) three = max(three, smoothstep(max(.009, pixel * .9), 0., abs(beyond - .012 - float(i) * .034)));
      color = mix(color * mix(1., .45, smoothstep(.16, .0, beyond) * uOpen), vec3(.62, .95, .70), three * uOpen * .85);
    }
    float behind = smoothstep(.15, 1., (-vView.z - uFocus) / max(uScale * 6., 1e-3)) * uFar, beside = uOpens > .5 ? 1. : mix(1., .42, uFar);
    gl_FragColor = vec4(color * mix(1., .10, behind) * beside, uOpens > .5 ? mix(.76, 1., uOpen) : .76);
  }
`

const piles = 11, spacing = 0.098, apart = 0.0179
/** The sheets inside. Piles of three; the topmost one of each pile shows its face, all of them their edges. */
const sheetFragment = /* glsl */ `
  ${cut}
  varying vec3 vNormal, vView, vLocal; varying vec4 vOn; varying float vKind;
  void main() {
    float pile = floor(vKind / 3. + .001), layer = vKind - pile * 3.;
    // The three sheets of a pile end one just behind the other, so their edges show as three lines.
    float beyond = vOn.y - cutAt((pile - ${((piles - 1) / 2).toFixed(1)}) * ${spacing.toFixed(4)}) - (noise(vec3(vOn.x * 1.1, pile * 3.1, 2.)) - .5) * .13 - layer * .026;
    if (beyond < 0. || uOpen < .02) discard;
    // The ball of enzymes pushes the sheets aside; only two piles run through it.
    float ball = length(vOn.xyz / vec3(1.04, .96, .62));
    if (ball < 1.) discard;
    vec3 n = normalize(vNormal), v = normalize(-vView);
    if (dot(n, v) < 0.) n = -n;
    float key = max(dot(n, normalize(vec3(-.45, .70, .55))), 0.), pixel = max(fwidth(beyond), 1e-4);
    // Both kinds of light catchers stand in the sheet as close as cobbles.
    float cobbles = noise(vec3(vOn.xy * 34., pile)) * .55 + noise(vec3(vOn.xy * 71., pile + 5.)) * .45;
    cobbles = mix(.5, cobbles, smoothstep(.040, .010, length(vec2(fwidth(vOn.x), fwidth(vOn.y)))));
    float cloud = noise(vec3(vOn.xy * 1.1, pile * 2.));
    vec3 color = mix(vec3(.004, .055, .010), vec3(.075, .42, .030), clamp(key * .75 + (cobbles - .5) * 1.3 + (cloud - .5) * .4, 0., 1.));
    // Shade under the pile above, light along the cut edge.
    color *= mix(.10, 1., smoothstep(.150, .03, beyond));
    float line_ = smoothstep(max(.009, pixel * 1.3), 0., beyond);
    color = mix(color, mix(vec3(.20, .72, .12), vec3(.62, 1., .45), layer * .5) * (.55 + .45 * cloud), line_);
    // Close to the ball the light it scatters falls on the sheets.
    color += vec3(.20, .22, .05) * smoothstep(1.5, 1., ball) * .35;
    gl_FragColor = vec4(color * smoothstep(.02, .2, uOpen), 1.);
  }
`
/** The ball of enzymes: densely packed grains, with two piles of sheets running through. */
const ballFragment = /* glsl */ `
  ${cut}
  varying vec3 vNormal, vView, vLocal; varying vec4 vOn; varying float vKind;
  void main() {
    if (uOpen < .02) discard;
    vec3 n = normalize(vNormal), v = normalize(-vView);
    float facing = max(dot(n, v), 0.), key = max(dot(n, normalize(vec3(-.45, .70, .55))), 0.), open = smoothstep(.1, .5, uOpen);
    if (vKind < .5) {
      float grain = noise(vLocal * 62.) * .6 + noise(vLocal * 31. + 4.) * .4, rough = noise(vLocal * 6.);
      vec3 color = mix(vec3(.050, .080, .022), vec3(.62, .66, .20), clamp(key * .84 + (grain - .5) * .50 + (rough - .5) * .30, 0., 1.));
      // Two piles of sheets run right through it.
      for (int i = 0; i < 2; i++) { float from = abs(vOn.z - (float(i) * 4. - 2.) * ${spacing.toFixed(4)}); color = mix(color, vec3(.10, .52, .05), smoothstep(.030, .018, from) * .85); }
      color += vec3(.62, .95, .50) * (pow(1. - facing, 2.6) * .45 + smoothstep(.75, .97, 1. - facing) * .25);
      gl_FragColor = vec4(color * open, 1.);
      return;
    }
    // Stored sugar: clear and hard, like a watch glass.
    if (vOn.y < cutAt(vOn.z) * .4 && vOn.z > 0.) discard;
    float edge = 1. - facing;
    float rings = .5 + .5 * cos(length(vOn.xy) * 46.);
    vec3 color = vec3(.20, .32, .50) * (.10 + .55 * key) * (.85 + .25 * rings) + vec3(.62, .84, 1.) * (pow(edge, 2.2) * .60 + smoothstep(.70, .95, edge) * .35) + vec3(1.) * pow(max(dot(reflect(-v, n), normalize(vec3(-.45, .70, .55))), 0.), 34.) * .8;
    gl_FragColor = vec4(color * open, open);
  }
`
/** Sunlight: sparks that fall on the sheets and are taken in. */
const lightVertex = /* glsl */ `
  attribute vec3 aHit, aFrom; attribute float aSeed;
  uniform float uOpen, uClock;
  varying vec2 vAt; varying float vGlow, vHit, vLong;
  void main() {
    float t = fract(uClock * .22 + aSeed), fall = t / .72, hit = step(1., fall), after = (t - .72) / .28;
    vec3 p = aHit + aFrom * max(0., 1. - fall) * 4.6;
    vec4 view = modelViewMatrix * vec4(p, 1.), dir = modelViewMatrix * vec4(aFrom, 0.);
    vec2 along = normalize(dir.xy + 1e-5), side = vec2(-along.y, along.x);
    float unit = uScale;
    vHit = hit; vAt = position.xy; vLong = position.x;
    vec2 size = mix(vec2(.15, .024), vec2(.10 + .16 * after), hit) * unit;
    view.xy += along * position.x * size.x + side * position.y * size.y;
    vGlow = smoothstep(.6, 1., uOpen) * mix(smoothstep(0., .25, fall), sq(1. - after), hit);
    gl_Position = projectionMatrix * view;
    if (vGlow < .004) gl_Position = vec4(2., 2., 2., 1.);
  }
`
const lightFragment = /* glsl */ `
  varying vec2 vAt; varying float vGlow, vHit, vLong;
  void main() {
    float r = length(vAt), spark = exp(-r * r * 4.) * smoothstep(1., .7, r);
    vec3 color = mix(vec3(1.5, 1.15, .45), vec3(.55, 1.5, .30), vHit);
    gl_FragColor = vec4(color * spark * vGlow * mix(1.1, 1.3, vHit), 0.);
  }
`

function ball(plate: Plate) {
  // Kind 0 is the ball itself; kind 1 the two caps, each an outer and an inner skin.
  const place: number[] = [], normal: number[] = [], on: number[] = [], kind: number[] = [], index: number[] = [], p = new Vector3(), q = new Vector3()
  const patch = (which: number, rows: number, sides: number, point: (i: number, j: number) => [number, number, number], flip: number) => {
    const first = place.length / 3
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= sides; j++) {
      const [u, v, w] = point(i / rows, j / sides * Math.PI * 2)
      onPlate(plate, u, v, w, p); place.push(p.x, p.y, p.z)
      const di = i / rows, dj = j / sides * Math.PI * 2, e = 0.004, a = point(Math.min(1, di + e), dj), b = point(Math.max(0, di - e), dj), c = point(Math.max(0.01, Math.min(0.99, di)), dj + e), d = point(Math.max(0.01, Math.min(0.99, di)), dj - e)
      const s = onPlate(plate, ...a, new Vector3()).sub(onPlate(plate, ...b, q)), t = onPlate(plate, ...c, new Vector3()).sub(onPlate(plate, ...d, q))
      s.cross(t).multiplyScalar(flip).normalize(); normal.push(s.x, s.y, s.z); on.push(u, v, w, 0); kind.push(which)
      if (i < rows && j < sides) { const a_ = first + i * (sides + 1) + j, b_ = a_ + sides + 1; index.push(a_, b_, a_ + 1, b_, b_ + 1, a_ + 1) }
    }
  }
  patch(0, 30, 48, (i, j) => { const a = i * Math.PI; return [Math.sin(a) * Math.cos(j) * 0.98, Math.sin(a) * Math.sin(j) * 0.90, Math.cos(a) * 0.57] }, -1)
  for (const side of [1, -1]) for (const [out, flip] of [[0.98, 1], [0.82, -1]] as const)
    patch(1, 14, 48, (i, j) => { const a = i * 0.92; return [Math.sin(a) * Math.cos(j) * 1.42, Math.sin(a) * Math.sin(j) * 1.32, side * (Math.cos(a) * 1.02 - 1.02 + out - (out > 0.9 ? 0.05 * i : -0.05 * i))] }, -flip * side)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(place), 3)); geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3))
  geometry.setAttribute('aOn', new BufferAttribute(new Float32Array(on), 4)); geometry.setAttribute('aKind', new BufferAttribute(new Float32Array(kind), 1)); geometry.setIndex(index)
  return geometry
}

export function createChloroplasts(shared: Optics) {
  const random = seeded(8), group = new Group(), add = adder(group), open = { value: 0 }, clock = { value: 0 }
  const skins = (plate: Plate, rings: number, sides: number) => sheets(plate, [1, -1].map(side => ({ height: (share: number) => side * half(share), reach: () => 1, kind: side })), rings, sides, 1)
  const material = (opens_: number) => glow(shared, { vertexShader: plateVertex, fragmentShader: plateFragment, side: opens_ ? DoubleSide : undefined, depthWrite: true, uniforms: { uOpen: open, uOpens: { value: opens_ }, uFar: open } })
  for (const plate of plates) if (plate !== opens) add(skins(plate, 12, 60), material(0), 11)
  add(skins(opens, 26, 132), material(1), 11)

  const list = Array.from({ length: piles * 3 }, (_, i) => {
    const w = (Math.floor(i / 3) - (piles - 1) / 2) * spacing + (i % 3 - 1) * apart
    // Each sheet ends just inside the skin; those above and below the ball bow around it.
    const reach = (1 - Math.min(0.94, Math.abs(w) / thick) ** 2) ** (1 / 2.8) * 0.965
    return { height: (share: number) => w + Math.sign(w) * bulge * 0.8 * Math.exp(-((share / 0.3) ** 2)) * Math.abs(w) / thick, reach: () => reach, kind: i }
  })
  const inside = [
    add(sheets(opens, list, 9, 60, 1), glow(shared, { vertexShader: plateVertex, fragmentShader: sheetFragment, side: DoubleSide, depthWrite: true, uniforms: { uOpen: open } }), 11.1),
    add(ball(opens), glow(shared, { vertexShader: plateVertex, fragmentShader: ballFragment, side: DoubleSide, depthWrite: true, uniforms: { uOpen: open } }), 11.2),
  ]
  // Light falls in from the upper left, as everywhere in this picture.
  const u = new Vector3(), v = new Vector3(), w = new Vector3(), middle = onPlate(opens, 0, 0, 0)
  onPlate(opens, 0.1, 0, 0, u).sub(onPlate(opens, -0.1, 0, 0, w)).normalize(); onPlate(opens, 0, 0.1, 0, v).sub(onPlate(opens, 0, -0.1, 0, w)).normalize(); onPlate(opens, 0, 0, 0.1, w).sub(onPlate(opens, 0, 0, -0.1, new Vector3())).normalize()
  const hit: number[] = [], from: number[] = [], seed: number[] = []
  for (let i = 0; i < 34; i++) {
    const pile = Math.floor(random() * piles), height = (pile - (piles - 1) / 2) * spacing, place = onPlate(opens, (random() - 0.5) * 6.4, -0.15 + height * 1.75 + 0.03 + random() * 0.1, height + 0.03)
    hit.push(place.x, place.y, place.z); seed.push(random())
    const way = u.clone().multiplyScalar(0.42).addScaledVector(v, 0.18).addScaledVector(w, 0.89).normalize(); from.push(way.x, way.y, way.z)
  }
  inside.push(add(instanced([...square[0]], [...square[1]], { aHit: [hit, 3], aFrom: [from, 3], aSeed: [seed, 1] }), glow(shared, { vertexShader: lightVertex, fragmentShader: lightFragment, uniforms: { uOpen: open, uClock: clock } }), 14))
  for (const mesh of inside) mesh.visible = false

  // The lens looks down on the cut, square to it, with the cell's long axis lying across the picture.
  const lean = 0.62, z = w.clone().multiplyScalar(Math.cos(lean)).addScaledVector(v, -Math.sin(lean)).normalize(), y = v.clone().multiplyScalar(Math.cos(lean)).addScaledVector(w, Math.sin(lean)).normalize(), x = new Vector3().crossVectors(y, z)
  return {
    group, middle, clock,
    turn: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)),
    /** Where the lens rests, and what can be tapped there. */
    focus: onPlate(opens, 0, 0.1, 0.05),
    spots: { sheet: onPlate(opens, -2.5, -0.15, 0.1), enzymes: onPlate(opens, 0, -0.75, 0.35), sugar: onPlate(opens, 0.5, 0.3, 0.9), skins: onPlate(opens, 3.0, 0.76, 0.42) },
    open(value: number) { open.value = smooth(0.35, 1, value); for (const mesh of inside) mesh.visible = value > 0.3 },
  }
}
