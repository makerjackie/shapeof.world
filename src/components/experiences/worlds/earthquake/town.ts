/** What stands on the land: the town, villages, woods, a railway with its train, and the listening stations. All of it rides on the moving ground. */
import * as T from 'three'
import { heightAt, type Map, type Thing } from './land'
import { adding } from './stage'
import { HYPO, LAMP, LIT, MOVE, NOISE, PLOT, RAIL_Z, SHADOW, TOWN_R, TOWN_Y, TOWN_Z, world, X0, X1 } from './shade'
import { VP } from './waves'

const uniforms = world as unknown as Record<string, T.IUniform>
export const sway = { uSway: { value: new T.Vector4() } }
const dice = (seed: number) => { let s = seed; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const FOG = 'varying vec3 vW;'

type Block = { x: number; z: number; w: number; d: number; y: number; h: number; whole: number; id: number }
/** Every plot between them gets one or a few buildings. */
function plan(): Block[] {
  const r = dice(41), all: Block[] = [], S = PLOT
  for (let i = -7; i < 7; i++) for (let j = -7; j < 7; j++) {
    const x = (i + 0.5) * S, z = (j + 0.5) * S, far = Math.hypot(x, z * 1.05), park = (() => { const f = (v: number) => v - Math.floor(v); let q = [f((i + 3) * 0.1031), f((j + 3) * 0.1031), f((i + 3) * 0.1031)]; const k = q[0] * (q[1] + 33.33) + q[1] * (q[2] + 33.33) + q[2] * (q[0] + 33.33); q = q.map(v => v + k); return f((q[0] + q[1]) * q[2]) > 0.86 })()
    if (far > TOWN_R - 0.7 - r() * 0.5 || park) continue
    const core = Math.exp(-((far / 3.3) ** 2)), second = 0.6 * Math.exp(-(((x + 3.7) ** 2 + (z - 2.2) ** 2) / 1.6)), tall = Math.max(core, second), id = r()
    if (tall > 0.3 && r() < 0.72) {
      const h = 1.7 + tall * (3.2 + 7.4 * r() ** 1.5), w = 0.46 + r() * 0.22, d = 0.46 + r() * 0.22; all.push({ x, z, w: w + 0.2, d: d + 0.2, y: 0, h: 0.32, whole: h, id })
      if (r() < 0.55) { const k = 0.5 + r() * 0.25; all.push({ x, z, w, d, y: 0.3, h: h * k - 0.3, whole: h, id }, { x, z, w: w * 0.72, d: d * 0.72, y: h * k, h: h * (1 - k), whole: h, id }) } else all.push({ x, z, w, d, y: 0.3, h: h - 0.3, whole: h, id })
      if (h > 5.6) all.push({ x, z, w: 0.05, d: 0.05, y: h, h: 0.75, whole: h, id: -1 })
    } else {
      const n = 1 + Math.floor(r() * 3.4), turn = r() < 0.5
      for (let k = 0; k < n; k++) { const o = ((k + 0.5) / n - 0.5) * 1, h = (0.45 + r() * 0.85) * (1 + tall * 1.8), long = 0.78 + r() * 0.2, thin = Math.min(0.4, 0.8 / n); all.push({ x: x + (turn ? o : 0), z: z + (turn ? 0 : o), w: turn ? thin : long, d: turn ? long : thin, y: 0, h, whole: h, id: r() }) }
    }
  }
  return all
}

const instanced = (base: T.BufferGeometry, count: number, data: Record<string, [Float32Array, number]>) => { const g = new T.InstancedBufferGeometry(); g.index = base.index; for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]); g.instanceCount = count; for (const [k, [a, n]] of Object.entries(data)) g.setAttribute(k, new T.InstancedBufferAttribute(a, n)); return g }

function buildings() {
  const all = plan(), a = new Float32Array(all.length * 4), b = new Float32Array(all.length * 4)
  all.forEach((o, i) => { a.set([o.x, o.y, o.z, o.id], i * 4); b.set([o.w, o.h, o.d, o.whole], i * 4) })
  const g = instanced(new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), all.length, { spot: [a, 4], size: [b, 4] })
  const vertex = /* glsl */`attribute vec4 spot, size; uniform vec4 uSway; varying vec3 vL, vN, vQ, vW; varying vec4 vI; ${MOVE}
void main() {
  vL = position * size.xyz; vN = normal; vI = vec4(size.xyz, spot.w); vec3 base = vec3(uTown + spot.x, ${TOWN_Y.toFixed(2)}, ${TOWN_Z.toFixed(2)} + spot.z); vec3 p = base + vec3(0., spot.y, 0.) + vL; vQ = p; vL.y += spot.y;
  #ifdef STILL
  vW = p;
  #else
  // Tall ones are slow, low ones quick: a tenth of a second for each floor.
  float t = size.w; vec4 w = max(1. - abs(vec4(.6, 1.6, 3.2, 6.) - t) / vec4(1.1, 1.4, 2., 2.8), 0.); if (t < .6) w = vec4(1., 0., 0., 0.); if (t > 6.) w = vec4(0., 0., 0., 1.); float s = dot(w, uSway) / max(dot(w, vec4(1.)), .01), up = (p.y - base.y) / max(t, .1);
  vW = move(base, 1.) + (p - base); vW.xz += vec2(.83, .55) * s * pow(clamp(up, 0., 1.3), 1.25);
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`
  const material = new T.ShaderMaterial({
    uniforms: { ...uniforms, ...sway }, vertexShader: vertex, fragmentShader: /* glsl */`precision highp float; varying vec3 vL, vN, vQ, vW; varying vec4 vI; ${NOISE} ${LIT} ${SHADOW}
void main() {
  bool roof = vN.y > .5; float id = vI.w; vec3 wall = id < .22 ? vec3(.34, .27, .19) : id < .66 ? vec3(.06, .13, .18) : id < .84 ? vec3(.1, .2, .19) : vec3(.3, .13, .075); wall = mix(id < .5 ? vec3(.7, .6, .45) : id < .78 ? vec3(.2, .4, .42) : vec3(.55, .25, .12), wall, smoothstep(.12, .62, uDim)); if (id < 0.) wall = vec3(1.1, .75, .3);
  float sun = max(dot(vN, LAMP), 0.) * shade(vQ + vN * .03); vec3 glow = vec3(0.), a = wall;
  float s = abs(vN.x) > .5 ? vL.z : vL.x, wide = abs(vN.x) > .5 ? vI.z : vI.x;
  if (roof) a = mix(wall * .8, mix(vec3(.08, .27, .34), vec3(.09, .17, .17), smoothstep(.12, .62, uDim)), step(.4, fract(id * 7.3))) * (.8 + .2 * step(.12, abs(vL.x) / vI.x));
  else if (id >= 0. && wide > .12) {
    vec2 g = vec2(s / wide * max(2., floor(wide / .13)), vL.y / .19), c = floor(g), e = abs(fract(g) - .5), w = fwidth(g); float pane = smoothstep(.36 + w.x, .36 - w.x, e.x) * smoothstep(.32 + w.y, .32 - w.y, e.y), far = clamp(max(w.x, w.y) * 1.2 - .5, 0., 1.); pane = mix(pane, .5, far);
    float r = hash1(c + vN.xz * 17. + id * 91.), home = .6 + .28 * fract(id * 13.7), lit = mix(smoothstep(home, home + .04, r), smoothstep(home, home + .1, hash1(floor(c * .5) + vN.xz * 17. + id * 91.)) * .9, far); a = mix(wall, vec3(.07, .1, .13), pane * .8); vec3 warm = mix(vec3(1., .5, .14), vec3(1., .76, .42), step(.84, hash1(c * 1.7 + id))); glow = warm * pane * lit * (.8 + 3.7 * uDim) * (1. + far * .9);
  }
  float low = smoothstep(-.1, .9, vL.y); vec3 c = a * (lamp() * sun + room() * (.45 + .75 * low) * (roof ? 1.1 : .85)) + glow + (a + .04) * vec3(1.5, .62, .18) * exp(-vL.y * 1.5) * (.6 + uDim) * (roof ? .4 : 1.); gl_FragColor = vec4(c, clamp(abs(distance(vW, uEye) - uFocus.x) * uFocus.y - .05, 0., 1.));
}` })
  const flat = new T.ShaderMaterial({ uniforms: { ...uniforms, ...sway }, defines: { STILL: 1 }, vertexShader: vertex, fragmentShader: 'void main() { gl_FragColor = vec4(1.); }' })
  return { mesh: new T.Mesh(g, material), shape: new T.Mesh(g, flat) }
}

/** Trees and houses. Those under the town make way for it. */
function scattered(map: Map, things: Thing[], base: T.BufferGeometry, house: boolean) {
  const a = new Float32Array(things.length * 4), b = new Float32Array(things.length)
  things.forEach((o, i) => { a.set([o.x, heightAt(map, o.x, o.z) - 0.04, o.z, o.size], i * 4); b[i] = o.tint })
  return new T.Mesh(instanced(base, things.length, { spot: [a, 4], tint: [b, 1] }), new T.ShaderMaterial({
    uniforms, vertexShader: /* glsl */`attribute vec4 spot; attribute float tint; varying vec3 vN, vW, vL; varying float vT, vSky; uniform sampler2D uLight; ${MOVE}
void main() { float away = smoothstep(${(TOWN_R + 0.2).toFixed(2)}, ${(TOWN_R + 0.9).toFixed(2)}, distance(spot.xz, vec2(uTown, ${TOWN_Z.toFixed(2)}))); float c = cos(tint * 40.), s = sin(tint * 40.); mat2 m = mat2(c, s, -s, c); vec3 p = position; p.xz = m * p.xz; vN = normal; vN.xz = m * vN.xz; vL = position; vT = tint;
  vec2 l = texture2D(uLight, vec2((spot.x + 42.) / 140., (spot.z + 35.) / 70.)).rg; vSky = max(l.r * l.r * 1.3, .12); vW = move(spot.xyz, spot.x < 0. ? -1. : 1.) + p * spot.w * away; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
    fragmentShader: /* glsl */`precision highp float; varying vec3 vN, vW, vL; varying float vT, vSky; ${NOISE} ${LIT}
void main() { vec3 n = normalize(vN); float sun = max(dot(n, LAMP) * .8 + .2, 0.) * vSky; ${house
    ? 'vec3 a = vL.y > .185 ? vec3(.1, .13, .15) : vec3(.72, .66, .56); vec3 glow = vL.y < .16 && vL.y > .05 && abs(fract(vL.x * 9.) - .5) < .22 ? vec3(1.2, .66, .24) * step(.35, vT) * (.7 + uDim) : vec3(0.); float low = .8;'
    : 'vec3 a = mix(vec3(.022, .1, .085), vec3(.08, .23, .12), vT); a = mix(a, vec3(.5, .12, .035), step(.965, vT)); vec3 glow = vec3(0.); float low = smoothstep(-.1, .75, vL.y);'}
  gl_FragColor = vec4(a * (lamp() * sun * 1.15 + room() * (.3 + .8 * low)) + glow, clamp(abs(distance(vW, uEye) - uFocus.x) * uFocus.y - .05, 0., 1.)); }`,
  }))
}
function cottage() {
  const g = new T.BufferGeometry(), v: number[] = [], w = 0.2, d = 0.13, e = 0.19, r = 0.33, quad = (...c: number[][]) => { for (const k of [0, 1, 2, 0, 2, 3]) v.push(...c[k]) }, o = 0.035
  quad([-w, 0, d], [w, 0, d], [w, e, d], [-w, e, d]); quad([w, 0, -d], [-w, 0, -d], [-w, e, -d], [w, e, -d]); quad([w, 0, d], [w, 0, -d], [w, e, -d], [w, e, d]); quad([-w, 0, -d], [-w, 0, d], [-w, e, d], [-w, e, -d])
  quad([-w - o, e - 0.004, d + o], [w + o, e - 0.004, d + o], [w + o, r, 0], [-w - o, r, 0]); quad([w + o, e - 0.004, -d - o], [-w - o, e - 0.004, -d - o], [-w - o, r, 0], [w + o, r, 0]); v.push(w, e, d, w, e, -d, w, r, 0, -w, e, -d, -w, e, d, -w, r, 0)
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(v), 3)); g.computeVertexNormals(); return g
}

const DECK = 1.02
function railway(map: Map) {
  const v: number[] = [], n: number[] = [], s: number[] = [], face = (c: number[][], m: number[], side: number) => { for (const k of [0, 1, 2, 0, 2, 3]) { v.push(...c[k]); n.push(...m); s.push(side) } }, w = 0.17, z = RAIL_Z
  for (let x = X0; x < X1; x += 0.5) { const e = x + 0.5, k = x < 0 ? -1 : 1, t = DECK, b = DECK - 0.13; face([[x, t, z + w], [e, t, z + w], [e, t, z - w], [x, t, z - w]], [0, 1, 0], k); face([[x, b, z + w], [e, b, z + w], [e, t, z + w], [x, t, z + w]], [0, 0, 1], k); face([[e, b, z - w], [x, b, z - w], [x, t, z - w], [e, t, z - w]], [0, 0, -1], k)
    if (Math.round(x * 2) % 3 === 0) { const g = heightAt(map, x, z) - 0.1, h = 0.05, c = x + 0.25; if (g < b) { face([[c - h, g, z + 0.09], [c + h, g, z + 0.09], [c + h, b, z + 0.09], [c - h, b, z + 0.09]], [0, 0, 1], k); face([[c + h, g, z + 0.09], [c + h, g, z - 0.09], [c + h, b, z - 0.09], [c + h, b, z + 0.09]], [1, 0, 0], k) } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(v), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n), 3)); g.setAttribute('side', new T.BufferAttribute(new Float32Array(s), 1))
  return new T.Mesh(g, new T.ShaderMaterial({ uniforms, vertexShader: /* glsl */`attribute float side; varying vec3 vN, vP; ${FOG} ${MOVE} void main() { vP = position; vN = normal; vW = move(position, side); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, fragmentShader: /* glsl */`precision highp float; varying vec3 vN, vP; ${FOG} ${LIT} void main() { vec3 a = vN.y > .5 ? (abs(abs(vP.z - ${RAIL_Z.toFixed(1)}) - .06) < .018 ? vec3(1.2, .8, .35) : vec3(.3, .25, .2)) : vec3(.62, .54, .42); gl_FragColor = vec4(a * (lamp() * max(dot(vN, LAMP), 0.) + room() * (vN.y > .5 ? 1. : .8)), blur(vW)); }`, side: T.DoubleSide }))
}
const train = { uTrain: { value: -20 } }, CARS = 9, CAR = 0.92
function carriages() {
  const parts: number[] = [], normal: number[] = [], box = new T.BoxGeometry(CAR - 0.06, 0.24, 0.2, 1, 1, 1).toNonIndexed(), p = box.attributes.position, m = box.attributes.normal
  for (let k = 0; k < CARS; k++) for (let i = 0; i < p.count; i++) { let x = p.getX(i); const y = p.getY(i); if ((k === 0 && x > 0) || (k === CARS - 1 && x < 0)) x += Math.sign(x) * (y > 0 ? -0.28 : 0.1); parts.push(x - k * CAR, y + DECK + 0.15, p.getZ(i) + RAIL_Z); normal.push(m.getX(i), m.getY(i), m.getZ(i)) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(parts), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(normal), 3))
  return new T.Mesh(g, new T.ShaderMaterial({ uniforms: { ...uniforms, ...train }, vertexShader: /* glsl */`uniform float uTrain; varying vec3 vN, vP; ${FOG} ${MOVE} void main() { vP = position; vN = normal; vec3 p = position; p.x += uTrain; if (p.x < -41.5 || p.x > 97.5 || uOpen > .5) p.y = -60.; vW = move(p, p.x < 0. ? -1. : 1.); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, fragmentShader: /* glsl */`precision highp float; varying vec3 vN, vP; ${FOG} ${LIT} void main() { float y = vP.y - ${(DECK + 0.15).toFixed(2)}, pane = step(abs(y - .025), .045) * step(.18, fract(vP.x * 5.)) * step(abs(vN.y), .5); vec3 a = y < -.04 && y > -.075 ? vec3(.8, .12, .05) : vec3(.95, .93, .88); a = mix(a, vec3(.05), pane); gl_FragColor = vec4(a * (lamp() * max(dot(vN, LAMP), 0.) + room() * .95) + pane * vec3(1.6, 1., .45) * (.8 + uDim), blur(vW)); }` }))
}

/** Listening stations some 15 km apart. Each lights up when the fast wave reaches it. */
export const POSTS = (() => { const r = dice(5), all: Array<[number, number]> = []; for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) { const x = -36 + i * 15.5 + (j % 2) * 7 + (r() - 0.5) * 5, z = -28 + j * 18 + (r() - 0.5) * 6; if (x < X1 - 3 && x > X0 + 3 && Math.abs(z) < 33 && Math.abs(z - RAIL_Z) > 1 && Math.abs(x) > 2) all.push([x, z]) } return all })()
export const heard = POSTS.map(([x, z]) => Math.hypot(x - HYPO.x, HYPO.y, z - HYPO.z) / VP)
function posts(map: Map) {
  const dry = POSTS.map(([x, z]) => [x, heightAt(map, x, z), z] as const), a = new Float32Array(dry.length * 3); dry.forEach((o, i) => a.set(o, i * 3))
  const ball = new T.IcosahedronGeometry(0.34, 2).translate(0, 1.75, 0), post = new T.CylinderGeometry(0.06, 0.13, 1.5, 6).toNonIndexed().translate(0, 0.75, 0), g = new T.BufferGeometry()
  for (const k of ['position', 'normal']) { const x = ball.attributes[k].array, y = post.attributes[k].array, m = new Float32Array(x.length + y.length); m.set(x); m.set(y, x.length); g.setAttribute(k, new T.BufferAttribute(m, 3)) }
  return new T.Mesh(instanced(g, dry.length, { spot: [a, 3] }), new T.ShaderMaterial({ uniforms, vertexShader: /* glsl */`attribute vec3 spot; varying vec3 vN, vP; varying float vOn; ${FOG} ${MOVE} void main() { vP = position; vN = normal; vOn = uT < 0. ? 0. : clamp((uT - distance(spot, uHypo) / ${VP.toFixed(2)}) * 6., 0., 1.); float gone = smoothstep(${TOWN_R.toFixed(1)}, ${(TOWN_R + 0.8).toFixed(1)}, distance(spot.xz, vec2(uTown, ${TOWN_Z.toFixed(2)}))); vW = move(spot, spot.x < 0. ? -1. : 1.) + position * (1. + .25 * vOn) * gone; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`, fragmentShader: /* glsl */`precision highp float; varying vec3 vN, vP; varying float vOn; ${FOG} ${LIT} void main() { bool top = vP.y > 1.5; vec3 a = top ? vec3(1., .74, .3) : vec3(.75, .7, .6); vec3 c = a * (lamp() * max(dot(normalize(vN), LAMP) * .7 + .3, 0.) + room()); if (top) c += mix(vec3(.12, .08, .02), vec3(4.2, 3., 1.2), vOn) * (.6 + uDim * .5); gl_FragColor = vec4(c, blur(vW)); }` }))
}

/** The call: arcs from the first stations to the town. Radio needs a third of a millisecond for 100 km; it is drawn a thousand times slower. */
export const call = { uCall: { value: -1 }, uShape: { value: 1.6 } }
export function arcs() {
  const N = 44, near = POSTS.map((p, i) => ({ p, t: heard[i] })).sort((a, b) => a.t - b.t).slice(0, 5), v: number[] = [], from: number[] = [], index: number[] = []
  near.forEach(({ p }, k) => { for (let i = 0; i <= N; i++) for (const s of [-1, 1]) { v.push(i / N, s, k); from.push(p[0], 2.6, p[1]) } for (let i = 0; i < N; i++) { const a = (k * (N + 1) + i) * 2; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3) } })
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(v), 3)); g.setAttribute('from', new T.BufferAttribute(new Float32Array(from), 3)); g.setIndex(index)
  const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: { ...uniforms, ...call }, ...adding, side: T.DoubleSide, vertexShader: /* glsl */`attribute vec3 from; uniform float uTown, uShape; varying float vA, vS; vec4 at(float t) { vec3 to = vec3(uTown, 4.6, ${TOWN_Z.toFixed(2)}); vec3 p = mix(from, to, t); p.y += sin(t * 3.14159) * distance(from, to) * .24; return projectionMatrix * viewMatrix * vec4(p, 1.); } void main() { vA = position.x; vS = position.y; vec4 a = at(vA), b = at(vA + .01); vec2 d = normalize((b.xy / b.w - a.xy / a.w) * vec2(uShape, 1.)); a.xy += vec2(-d.y / uShape, d.x) * position.y * .0075 * a.w; gl_Position = a; }`, fragmentShader: /* glsl */`uniform float uCall; varying float vA, vS; void main() { float head = uCall * 1.35; float on = smoothstep(head, head - .02, vA), tail = exp(-max(head - vA, 0.) * 2.4), hold = smoothstep(4.5, 1.2, uCall); float soft = exp(-vS * vS * 5.); gl_FragColor = vec4(vec3(.5, 1., .86) * soft * on * (tail * 5.5 + .6) * hold * step(0., uCall), 0.); }`, depthTest: false }))
  m.frustumCulled = false; m.renderOrder = 5; return m
}

export class Town {
  readonly group = new T.Group()
  readonly overlay = arcs()
  /** Speed of the train in kilometres a second, eased towards what it should be. */
  private pace = 0
  private shapes = new T.Scene()
  private eye = new T.OrthographicCamera(-13, 13, 13, -13, 1, 80)
  private depth: T.WebGLRenderTarget
  private cast = NaN
  constructor(map: Map, light: boolean) {
    const { mesh, shape } = buildings(), tree = new T.IcosahedronGeometry(0.21, 1), q = tree.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i) / 0.21; q.setXYZ(i, q.getX(i) * (1 - y * 0.42), 0.28 + y * 0.32, q.getZ(i) * (1 - y * 0.42)) } tree.computeVertexNormals()
    for (const m of [mesh, scattered(map, light ? map.trees.filter((_, i) => i % 5 < 3) : map.trees, tree, false), scattered(map, map.houses, cottage(), true), railway(map), carriages(), posts(map)]) { m.frustumCulled = false; this.group.add(m) }
    shape.frustumCulled = false; this.shapes.add(shape); const n = light ? 1024 : 2048; this.depth = new T.WebGLRenderTarget(n, n, { depthTexture: new T.DepthTexture(n, n, T.UnsignedIntType), minFilter: T.NearestFilter, magFilter: T.NearestFilter }); world.uShade.value = this.depth.depthTexture
  }
  /** Shadows are only traced again when the town has moved. */
  shadows(gl: T.WebGLRenderer) {
    const x = world.uTown.value; if (x === this.cast) return; this.cast = x
    this.eye.position.set(x, TOWN_Y + 1, TOWN_Z).addScaledVector(LAMP, 40); this.eye.lookAt(x, TOWN_Y + 1, TOWN_Z); this.eye.updateMatrixWorld(); world.uShadeAt.value.multiplyMatrices(this.eye.projectionMatrix, this.eye.matrixWorldInverse)
    gl.setRenderTarget(this.depth); gl.clear(true, true, false); gl.render(this.shapes, this.eye)
  }
  /** Fast trains brake as soon as the alert comes. */
  tick(delta: number, brake: boolean) { this.pace += ((brake ? 0 : 2.6) - this.pace) * Math.min(1, delta * (brake ? 0.42 : 1.2)); const t = train.uTrain; t.value += this.pace * delta; if (t.value > X1 + CARS * CAR + 6) t.value = X0 - 4 }
  dispose() { this.depth.dispose(); this.depth.depthTexture?.dispose() }
}
