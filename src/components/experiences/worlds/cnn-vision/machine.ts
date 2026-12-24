/** The network as things you can see: the sheet, three slabs of maps behind it, and ten keys at the end. */
import * as T from 'three'
import { countSoFar, count, order, ONE, readyThree, readyTwo, SIDE2, SIDE3, think, blankThought, THREE, TWO, type Net } from './model'
import { Board, Cells, lit, plate, solid, type Block } from './pins'
import { scribble, SIDE } from './strokes'

export const HIGH = 10, STEPS = SIDE * SIDE
export type Rgb = readonly [number, number, number]
/** A colour of even brightness (OKLCH), as linear light. */
export function glaze(light: number, strength: number, degrees: number): Rgb {
  const a = strength * Math.cos((degrees * Math.PI) / 180), b = strength * Math.sin((degrees * Math.PI) / 180), l = (light + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (light - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (light - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(v => Math.max(0, v)) as unknown as Rgb
}
/** The colour of an edge, by the direction in which it gets lighter: top edges amber, right edges rose, bottom edges violet, left edges teal. */
export function edgeHue(x: number, y: number) {
  const stops = [178, 78, 18, -72, -182], t = (((Math.atan2(y, x) / (2 * Math.PI)) % 1) + 1) % 1 * 4, i = Math.min(3, Math.floor(t)); return stops[i] + (stops[i + 1] - stops[i]) * (t - i)
}
export const ivory: Rgb = [0.84, 0.77, 0.65], gold = new T.Color(1, 0.6, 0.13)

/** A square of maps, `per` in each row. */
function blocks(maps: number, per: number, side: number): Block[] {
  const step = HIGH / per, pitch = (step * (per === 1 ? 0.97 : 0.93)) / side
  return Array.from({ length: maps }, (_, i) => ({ x: ((i % per) + 0.5) * step - HIGH / 2, y: HIGH / 2 - (Math.floor(i / per) + 0.5) * step, pitch, side }))
}

/** Which way the dark-to-light step runs that each first detector looks for, as a colour. Later detectors take the colour of what feeds them. */
export function hues(net: Net) {
  const one = Array.from({ length: ONE }, (_, k) => { let x = 0, y = 0; for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { const w = net.one.weights[k * 25 + j * 5 + i]; x += w * (i - 2); y += w * (j - 2) } return [x, y] as const })
  const blend = (from: readonly (readonly [number, number])[], weights: Float32Array, each: number) => Array.from({ length: weights.length / (from.length * each) }, (_, o) => { let x = 0, y = 0; from.forEach((v, m) => { const n = Math.hypot(...v) || 1; let w = 0; for (let i = 0; i < each; i++) w += Math.max(0, weights[(o * from.length + m) * each + i]); x += (w * v[0]) / n; y += (w * v[1]) / n }); return [x, y] as const })
  const two = blend(one, net.two.weights, 25), three = blend(two, net.three.weights, 9), first = one.map(([x, y]) => edgeHue(x, y))
  // Neighbours in taste get neighbouring colours, spread out evenly so that the maps can be told apart.
  const spread = (list: readonly (readonly [number, number])[]) => { const turn = list.map(([x, y]) => Math.atan2(y, x)), sorted = [...turn].sort((a, b) => a - b); return turn.map(t => { const a = (sorted.indexOf(t) / list.length) * 2 * Math.PI; return edgeHue(Math.cos(a), Math.sin(a)) }) }
  return [first, spread(two), spread(three)]
}

const GEARS = 10
class Keys {
  readonly group = new T.Group()
  readonly level = new Float32Array(10)
  readonly goal = new Float32Array(10)
  private at = new T.InstancedBufferAttribute(new Float32Array(GEARS * 4), 4)
  private geometry: T.InstancedBufferGeometry
  private material: T.ShaderMaterial
  private digits: T.CanvasTexture
  readonly uniforms: Record<string, T.IUniform>
  constructor() {
    const c = document.createElement('canvas'); c.width = 1280; c.height = 128; const p = c.getContext('2d')!; p.fillStyle = '#fff'; p.font = '600 104px Inter, "SF Pro Display", "Helvetica Neue", Arial, sans-serif'; p.textAlign = 'center'; p.textBaseline = 'alphabetic'
    for (let d = 0; d < 10; d++) p.fillText(String(d), d * 128 + 64, 101)
    this.digits = new T.CanvasTexture(c); this.digits.colorSpace = T.NoColorSpace; this.digits.anisotropy = 8; this.digits.generateMipmaps = true; this.digits.minFilter = T.LinearMipmapLinearFilter
    const body = plate(2.5, 2.05, 3, 0.4), g = this.geometry = new T.InstancedBufferGeometry(); g.index = body.index; g.setAttribute('position', body.attributes.position); g.setAttribute('normal', body.attributes.normal); g.setAttribute('iKey', this.at); g.instanceCount = GEARS; this.at.setUsage(T.DynamicDrawUsage)
    this.material = new T.ShaderMaterial({
      uniforms: this.uniforms = { uDigits: { value: this.digits }, uGold: { value: gold }, uDim: { value: 1 } },
      vertexShader: /* glsl */`attribute vec4 iKey; varying vec3 vNormal, vWorld; varying vec2 vFace; varying float vShare, vDigit; void main() { vShare = iKey.z; vDigit = iKey.w; vFace = position.xy; vec4 w = modelMatrix * vec4(position + vec3(iKey.xy, .3 + 1.9 * iKey.z), 1.); vWorld = w.xyz; vNormal = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */`uniform sampler2D uDigits; uniform vec3 uGold; uniform float uDim; varying vec3 vNormal, vWorld; varying vec2 vFace; varying float vShare, vDigit; ${lit}
void main() {
  vec3 n = normalize(vNormal); vec2 uv = vFace / 2.05 + .5; float ink = texture2D(uDigits, vec2((floor(vDigit + .5) + clamp(uv.x, .03, .97)) / 10., clamp(uv.y, .01, .99))).r * smoothstep(.8, .95, n.z);
  float s = smoothstep(.02, .7, vShare); vec3 low = vec3(.05, .064, .088), body = mix(low, uGold * .85, s), mark = mix(vec3(.42, .46, .52), vec3(.03, .02, .01), smoothstep(.12, .3, vShare));
  vec3 c = shine(mix(body, mark, ink), n, normalize(cameraPosition - vWorld), 1., 1., 1.); c += body * s * (1. - ink) * .9; gl_FragColor = vec4(c * uDim, 1.);
}`,
    })
    const mesh = new T.Mesh(g, this.material); mesh.frustumCulled = false; this.group.add(mesh)
  }
  step(delta: number, now: boolean) {
    const a = this.at.array as Float32Array, k = now ? 1 : 1 - Math.exp(-7 * delta)
    for (let d = 0; d < 10; d++) { this.level[d] += (this.goal[d] - this.level[d]) * k; const i = d === 0 ? 10 : d - 1; a.set([((i % 3) - 1) * 3 + (d === 0 ? 0 : 0), (1.5 - Math.floor(i / 3)) * 2.45, this.level[d], d], d * 4) }
    this.at.needsUpdate = true
  }
  dispose() { this.geometry.dispose(); this.material.dispose(); this.digits.dispose() }
}

/** Straight threads of light, a fixed number of pixels wide. */
class Threads {
  readonly mesh: T.Mesh
  readonly from: T.InstancedBufferAttribute
  readonly to: T.InstancedBufferAttribute
  readonly material: T.ShaderMaterial
  private geometry = new T.InstancedBufferGeometry()
  constructor(n: number) {
    const g = this.geometry; g.setAttribute('position', new T.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n
    this.from = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3); this.to = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.from.setUsage(T.DynamicDrawUsage); this.to.setUsage(T.DynamicDrawUsage); g.setAttribute('iFrom', this.from); g.setAttribute('iTo', this.to)
    this.material = new T.ShaderMaterial({
      uniforms: { uView: { value: new T.Vector2(1, 1) }, uColor: { value: gold }, uPower: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: /* glsl */`attribute vec3 iFrom; attribute vec4 iTo; uniform vec2 uView; varying float vAlong, vAcross, vPower; void main() { vec4 a = projectionMatrix * viewMatrix * vec4(iFrom, 1.), b = projectionMatrix * viewMatrix * vec4(iTo.xyz, 1.); vec2 d = normalize((b.xy / b.w - a.xy / a.w) * uView + 1e-5), n = vec2(-d.y, d.x) / uView; vec4 p = mix(a, b, position.x); p.xy += n * position.y * 3.2 * p.w; vAlong = position.x; vAcross = position.y; vPower = iTo.w; gl_Position = p; }`,
      fragmentShader: /* glsl */`uniform vec3 uColor; uniform float uPower; varying float vAlong, vAcross, vPower; void main() { gl_FragColor = vec4(uColor * exp(-vAcross * vAcross * 5.) * mix(.5, 1.1, vAlong) * (.12 + vPower) * uPower, 1.); }`,
    })
    this.mesh = new T.Mesh(g, this.material); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5
  }
  dispose() { this.geometry.dispose(); this.material.dispose() }
}

export class Machine {
  readonly root = new T.Group()
  readonly cells = new Cells()
  readonly sheet: Board
  readonly maps: readonly [Board, Board, Board]
  readonly keys = new Keys()
  readonly slabs: readonly T.Group[]
  readonly window: T.Mesh
  readonly threads = new Threads(ONE)
  readonly hue: number[][]
  /** What it is thinking about. */
  thought = blankThought()
  readonly shares = new Float32Array(10)
  private sums = new Float32Array(10)
  private full: Float32Array[]
  readonly tint: Rgb[][]
  private parts: { dispose(): void }[] = []
  private steel: T.ShaderMaterial[] = []
  constructor(readonly net: Net) {
    this.hue = hues(net); this.tint = this.hue.map((list, i) => list.map(h => glaze([0.76, 0.75, 0.76][i], [0.145, 0.125, 0.115][i], h)))
    const slab = (g: T.Group, w = HIGH + 0.45, h = HIGH + 0.45) => { const shape = plate(w, h), steel = solid(new T.Color(0.014, 0.018, 0.026), 1.1); this.parts.push(shape, steel); this.steel.push(steel); g.add(new T.Mesh(shape, steel)); this.root.add(g); return g }
    this.sheet = new Board(this.cells, blocks(1, 1, SIDE), 2.5, 0.12)
    this.maps = [new Board(this.cells, blocks(ONE, 3, SIDE), 2.6, 0.9), new Board(this.cells, blocks(TWO, 4, SIDE2), 2, 0.9), new Board(this.cells, blocks(THREE, 6, SIDE3), 1.6, 0.9)]
    this.sheet.speed = 16; this.maps.forEach((b, i) => { b.speed = [13, 10, 8][i] })
    this.slabs = [slab(this.sheet.group), ...this.maps.map(b => slab(b.group)), slab(this.keys.group, 9.4)]
    const w = (5 * HIGH * 0.97) / SIDE, s = new T.Shape(), o = w / 2 + 0.09, i = w / 2; s.moveTo(-o, -o); s.lineTo(o, -o); s.lineTo(o, o); s.lineTo(-o, o); s.lineTo(-o, -o); const hole = new T.Path(); hole.moveTo(-i, -i); hole.lineTo(-i, i); hole.lineTo(i, i); hole.lineTo(i, -i); hole.lineTo(-i, -i); s.holes.push(hole)
    const ring = new T.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: false }), light = new T.MeshBasicMaterial({ color: gold.clone().multiplyScalar(2.1) }); this.window = new T.Mesh(ring, light); this.parts.push(ring, light); this.sheet.group.add(this.window); this.root.add(this.threads.mesh)
    // The tallest pin of a map stands for the strongest answer that detector gives to forty digits of our own.
    this.full = [new Float32Array(ONE), new Float32Array(TWO), new Float32Array(THREE)]
    const t = blankThought(); for (let k = 0; k < 40; k++) { think(net, scribble(k % 10, k), t); [t.one, t.two, t.three].forEach((from, l) => { const n = [784, 196, 49][l]; this.full[l].forEach((m, c) => { let best = m; for (let q = c * n; q < (c + 1) * n; q++) if (from[q] > best) best = from[q]; this.full[l][c] = best }) }) }
    this.full.forEach(list => { const typical = [...list].sort((a, b) => a - b)[list.length >> 1]; list.forEach((v, c) => { list[c] = Math.max(v, typical * 0.35) }) })
    this.maps.forEach((b, l) => { const n = [784, 196, 49][l]; for (let c = 0; c < b.count; c++) b.rgb.set(this.tint[l][Math.floor(c / n)], c * 3) })
  }

  /** How brightly slab `i` is lit. */
  dim(i: number, v: number) { this.steel[i].uniforms.uDim.value = v; (i === 0 ? this.sheet : i < 4 ? this.maps[i - 1] : this.keys).uniforms.uDim.value = v }

  /** Where the middle of cell (x, y) of map `k` stands, in the space of its slab. */
  spot(board: Board, k: number, x: number, y: number, up = 0) { const b = board.blocks[k]; return new T.Vector3(b.x + (x + 0.5 - b.side / 2) * b.pitch, b.y - (y + 0.5 - b.side / 2) * b.pitch, up) }

  /** Shows the thought as far as it has got after `step` small looks. With `pick`, one map of slab `layer` stays bright and the others step back. */
  reveal(ink: Float32Array, step: number, layer = 0, pick = -1) {
    const t = this.thought, { sheet, maps, full, tint } = this
    for (let i = 0; i < STEPS; i++) {
      sheet.goal[i] = ink[i]; const seen = order[i] < step; let r = 0, g = 0, b = 0, all = 0
      if (seen) for (let k = 0; k < ONE; k++) { const a = t.one[k * STEPS + i] / full[0][k]; if (a > 0.02) { const c = tint[0][k], w = a * a; r += c[0] * w; g += c[1] * w; b += c[2] * w; all += w } }
      const m = Math.min(1, all * 1.5), n = all ? 1 / all : 0, lift = seen ? 1.12 : 0.8
      sheet.rgb[i * 3] = (ivory[0] * (1 - m) + r * n * m) * lift; sheet.rgb[i * 3 + 1] = (ivory[1] * (1 - m) + g * n * m) * lift; sheet.rgb[i * 3 + 2] = (ivory[2] * (1 - m) + b * n * m) * lift
    }
    const from = [t.one, t.two, t.three], when = [order, readyTwo, readyThree]
    maps.forEach((board, l) => { const n = when[l].length; for (let i = 0; i < board.count; i++) { const k = Math.floor(i / n); board.goal[i] = when[l][i - k * n] < step ? Math.min(1.1, from[l][i] / full[l][k]) ** 0.85 * (pick >= 0 && l === layer - 1 && k !== pick ? 0.3 : 1) : 0 } })
    if (step >= STEPS) count(this.net, t.top, this.sums, this.shares); else countSoFar(this.net, t, step, this.sums, this.shares)
    this.keys.goal.set(this.shares)
  }

  /** The small window over step `step`, and its nine threads to the slab behind. */
  look(step: number, power: number) {
    const s = Math.max(0, Math.min(STEPS - 1, step)), y = Math.floor(s / SIDE), run = s - y * SIDE, x = y % 2 ? SIDE - 1 - run : run, up = 0.1 + 2.7 * this.sheet.blocks[0].pitch
    this.window.visible = this.threads.mesh.visible = power > 0.01; if (!this.window.visible) return
    const at = this.spot(this.sheet, 0, x, y, up); this.window.position.copy(at); (this.window.material as T.MeshBasicMaterial).color.copy(gold).multiplyScalar(2.1 * power)
    this.root.updateMatrixWorld(); const a = this.sheet.group.localToWorld(at.clone()), cell = Math.floor(y) * SIDE + Math.round(x), inverse = this.root.matrixWorld.clone().invert()
    a.applyMatrix4(inverse)
    for (let k = 0; k < ONE; k++) { const b = this.maps[0].group.localToWorld(this.spot(this.maps[0], k, x, y, 0.2)).applyMatrix4(inverse); this.threads.from.setXYZ(k, a.x, a.y, a.z); this.threads.to.setXYZW(k, b.x, b.y, b.z, Math.min(1, this.thought.one[k * STEPS + cell] / this.full[0][k])) }
    this.threads.from.needsUpdate = this.threads.to.needsUpdate = true; this.threads.material.uniforms.uPower.value = power
    // The patch under the window rises a little and catches its light.
    const { goal, rgb } = this.sheet, u = Math.round(x), v = Math.floor(y)
    for (let j = Math.max(0, v - 2); j <= Math.min(SIDE - 1, v + 2); j++) for (let i = Math.max(0, u - 2); i <= Math.min(SIDE - 1, u + 2); i++) { const c = j * SIDE + i, m = 0.55 * (1 - goal[c]); rgb[c * 3] = rgb[c * 3] * (1 - m) + gold.r * m; rgb[c * 3 + 1] = rgb[c * 3 + 1] * (1 - m) + gold.g * m; rgb[c * 3 + 2] = rgb[c * 3 + 2] * (1 - m) + gold.b * m; goal[c] = 0.16 + 0.9 * goal[c] }
  }

  /** Returns true while anything still moves. */
  step(delta: number, now = false) {
    let busy = this.sheet.step(delta, now); for (const b of this.maps) if (b.step(delta, now)) busy = true
    this.cells.texture.needsUpdate = true; this.keys.step(delta, now); return busy || this.keys.level.some((v, d) => Math.abs(v - this.keys.goal[d]) > 0.001)
  }
  dispose() { this.sheet.dispose(); this.maps.forEach(b => b.dispose()); this.keys.dispose(); this.threads.dispose(); this.cells.texture.dispose(); this.parts.forEach(p => p.dispose()) }
}
