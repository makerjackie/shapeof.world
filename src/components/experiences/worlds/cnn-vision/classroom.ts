/** The lesson: forty-eight cards that turn over whenever the machine changes its mind, and the nine small patterns it is learning to look for. */
import * as T from 'three'
import { blankThought, ONE, ranked, think, type Net, type School } from './model'
import { edgeHue, glaze, HIGH } from './machine'
import { Board, Cells, lit, plate, solid } from './pins'
import { scribble, SIDE } from './strokes'

export const CARDS = 48
/** What is written on card `i`. The order looks shuffled but is always the same. */
export const written = Array.from({ length: CARDS }, (_, i) => (i * 7 + Math.floor(i / 10) * 3) % 10)

export class Classroom {
  readonly root = new T.Group()
  readonly cells = new Cells()
  readonly patterns: Board
  readonly guess = new Int8Array(CARDS).fill(-1)
  right = 0
  private sheets = written.map((d, i) => scribble(d, 200 + i * 3))
  private thought = blankThought()
  private turn = new Float32Array(CARDS)
  private shown = new Float32Array(CARDS)
  private rise = new Float32Array(CARDS)
  private place = new T.InstancedBufferAttribute(new Float32Array(CARDS * 4), 4)
  private state = new T.InstancedBufferAttribute(new Float32Array(CARDS * 3), 3)
  private geometry = new T.InstancedBufferGeometry()
  private material: T.ShaderMaterial
  private pictures: T.DataTexture
  private digits: T.CanvasTexture
  private parts: { dispose(): void }[] = []
  private snapshot = -1
  private waiting = 0
  private slab: T.Mesh
  private slabs: T.Group
  /** Half the width and height of the wall of cards, and of the patterns. */
  size = { wall: [5, 4], patterns: [2, 2] }
  constructor(readonly school: School) {
    const data = new Uint8Array(8 * SIDE * 6 * SIDE); this.sheets.forEach((s, i) => { const x = (i % 8) * SIDE, y = Math.floor(i / 8) * SIDE; for (let v = 0; v < SIDE; v++) for (let u = 0; u < SIDE; u++) data[(y + v) * 8 * SIDE + x + u] = Math.round(s[v * SIDE + u] * 255) })
    this.pictures = new T.DataTexture(data, 8 * SIDE, 6 * SIDE, T.RedFormat, T.UnsignedByteType); this.pictures.minFilter = this.pictures.magFilter = T.LinearFilter; this.pictures.unpackAlignment = 1; this.pictures.needsUpdate = true
    const c = document.createElement('canvas'); c.width = 640; c.height = 64; const p = c.getContext('2d')!; p.fillStyle = '#fff'; p.font = '700 54px Inter, "SF Pro Display", "Helvetica Neue", Arial, sans-serif'; p.textAlign = 'center'; for (let d = 0; d < 10; d++) p.fillText(String(d), d * 64 + 32, 51)
    this.digits = new T.CanvasTexture(c); this.digits.colorSpace = T.NoColorSpace; this.digits.generateMipmaps = true; this.digits.minFilter = T.LinearMipmapLinearFilter; this.digits.anisotropy = 4
    const body = plate(0.86, 1.06, 0.1, 0.12), g = this.geometry; body.translate(0, 0, 0.12); g.index = body.index; g.setAttribute('position', body.attributes.position); g.setAttribute('normal', body.attributes.normal); g.setAttribute('iPlace', this.place); g.setAttribute('iState', this.state); g.instanceCount = CARDS; this.state.setUsage(T.DynamicDrawUsage)
    this.material = new T.ShaderMaterial({
      uniforms: { uPictures: { value: this.pictures }, uDigits: { value: this.digits } },
      vertexShader: /* glsl */`attribute vec4 iPlace; attribute vec3 iState; varying vec3 vNormal, vWorld; varying vec2 vFace; varying vec4 vCard;
void main() { float a = iState.y * 6.2831853, c = cos(a), s = sin(a); vec3 p = position - vec3(0., 0., .07), n = normal; p = vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); n = vec3(n.x, c * n.y - s * n.z, s * n.y + c * n.z);
  p.z += .07 + .34 * iState.x + .5 * abs(sin(a * .5)); vFace = position.xy; vCard = vec4(iPlace.zw, iState.xz); vec4 w = modelMatrix * vec4(p + vec3(iPlace.xy, 0.), 1.); vWorld = w.xyz; vNormal = mat3(modelMatrix) * n; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */`uniform sampler2D uPictures, uDigits; varying vec3 vNormal, vWorld; varying vec2 vFace; varying vec4 vCard; ${lit}
void main() {
  vec3 n = normalize(vNormal); float right = vCard.z; vec3 paper = mix(vec3(.23, .20, .19), vec3(.66, .61, .51), right), c = paper;
  float ink = 0., mark = 0.;
  vec2 q = vec2(vFace.x / .84 + .5, (vFace.y - .14) / .84 + .5); q = clamp(q, .02, .98); ink = smoothstep(.2, .75, texture2D(uPictures, (floor(vCard.xy + .5) + vec2(q.x, 1. - q.y)) / vec2(8., 6.)).r);
  vec2 m = vec2(vFace.x / .32 + .5, (vFace.y + .40) / .32 + .5); mark = texture2D(uDigits, vec2((floor(vCard.w + .5) + clamp(m.x, .04, .96)) / 10., clamp(m.y, .01, .99))).r * step(-.5, vCard.w);
  float band = smoothstep(-.262, -.272, vFace.y); vec3 said = mix(vec3(.52, .035, .03), vec3(.03, .30, .12), right);
  c = mix(c, vec3(.022, .02, .026), ink * (1. - band)); c = mix(c, said, band); c = mix(c, vec3(.95), mark * band);
  gl_FragColor = vec4(shine(c, n, normalize(cameraPosition - vWorld), 1., 1., .5) + said * band * .22, 1.);
}`,
    })
    const cards = new T.Mesh(g, this.material); cards.frustumCulled = false; this.root.add(cards); this.parts.push(body)
    const steel = solid(new T.Color(0.014, 0.018, 0.026), 1.1); this.parts.push(steel); this.slab = new T.Mesh(undefined, steel); this.root.add(this.slab)
    const step = HIGH / 3 / 2.3; this.patterns = new Board(this.cells, Array.from({ length: ONE }, () => ({ x: 0, y: 0, pitch: (step * 0.8) / 5, side: 5 })), 1.25, 0.06); this.patterns.speed = 9
    this.slabs = this.patterns.group; const back = plate(step * 0.96, step * 0.96, 0.25, 0.14); this.parts.push(back); for (let i = 0; i < ONE; i++) this.slabs.add(new T.Mesh(back, steel)); this.root.add(this.slabs); this.step9 = step; this.lay(false)
  }
  private step9: number
  /** Eight cards across, with the patterns beside, or below on an upright screen. */
  lay(narrow: boolean) {
    const wide = 8, high = CARDS / wide, gap = 1.05, tier = 1.25, place = this.place.array as Float32Array
    for (let i = 0; i < CARDS; i++) place.set([((i % wide) - (wide - 1) / 2) * gap, ((high - 1) / 2 - Math.floor(i / wide)) * tier, i % 8, Math.floor(i / 8)], i * 4)
    this.place.needsUpdate = true; this.slab.geometry?.dispose(); this.slab.geometry = plate(wide * gap + 0.16, high * tier + 0.16, 0.3, 0.22)
    const s = this.step9, at = (i: number) => narrow ? [(i - 4) * s, 0] : [((i % 3) - 1) * s, (1 - Math.floor(i / 3)) * s]
    const attribute = this.patterns.mesh.geometry.getAttribute('iPlace') as T.InstancedBufferAttribute, pitch = this.patterns.blocks[0].pitch
    for (let i = 0; i < ONE; i++) { const [x, y] = at(i); this.slabs.children[i + 1].position.set(x, y, 0); for (let c = 0; c < 25; c++) attribute.setXYZ(i * 25 + c, x + ((c % 5) - 2) * pitch, y - (Math.floor(c / 5) - 2) * pitch, pitch) }
    attribute.needsUpdate = true
    const k = narrow ? 0.62 : 1; this.slabs.scale.setScalar(k); this.size = { wall: [(wide * gap) / 2 + 0.1, (high * tier) / 2 + 0.1], patterns: narrow ? [4.5 * s * k, 0.5 * s * k] : [1.5 * s, 1.5 * s] }
    this.slabs.position.set(narrow ? 0 : this.size.wall[0] + 0.75 + 1.5 * s, narrow ? -this.size.wall[1] - 0.35 - 0.5 * s * k : 0, 0)
  }
  /** Goes to snapshot `at`, which may lie between two; the cards are asked again one after the other. */
  attend(at: number, delta: number, now: boolean): boolean {
    const { nets } = this.school, i = Math.min(nets.length - 1, Math.floor(at + 1e-6)), next = nets[Math.min(nets.length - 1, i + 1)], t = at - i, p = this.patterns
    for (let k = 0; k < ONE; k++) {
      let most = 0.28, x = 0, y = 0; const w = Array.from({ length: 25 }, (_, c) => { const v = nets[i].one.weights[k * 25 + c] * (1 - t) + next.one.weights[k * 25 + c] * t; most = Math.max(most, Math.abs(v)); x += v * ((c % 5) - 2); y += v * (Math.floor(c / 5) - 2); return v })
      const colour = glaze(0.78, 0.13, edgeHue(x, y)); w.forEach((v, c) => { p.goal[k * 25 + c] = Math.max(0, 0.3 + (0.7 * v) / most); p.rgb.set(v > 0 ? colour.map(q => q * (0.25 + (0.75 * v) / most)) : [0.04, 0.055, 0.09], (k * 25 + c) * 3) })
    }
    let busy = p.step(delta, now); this.cells.texture.needsUpdate = true
    if (i !== this.snapshot) { this.snapshot = i; this.waiting = CARDS }
    for (let n = now ? CARDS : 2; n > 0 && this.waiting > 0; n--) { const c = CARDS - this.waiting--; this.ask(nets[i], c) }
    const state = this.state.array as Float32Array, k = now ? 1 : 1 - Math.exp(-7 * delta)
    for (let c = 0; c < CARDS; c++) {
      this.shown[c] += (this.turn[c] - this.shown[c]) * (now ? 1 : 1 - Math.exp(-6 * delta)); if (this.turn[c] - this.shown[c] < 0.002) this.shown[c] = this.turn[c] = 0
      this.rise[c] += ((this.guess[c] === written[c] ? 1 : 0) - this.rise[c]) * k; state.set([this.rise[c], this.shown[c], this.guess[c]], c * 3)
      if (this.turn[c] || (this.rise[c] > 0.002 && this.rise[c] < 0.998)) busy = true
    }
    this.state.needsUpdate = true; return busy || this.waiting > 0
  }
  private ask(net: Net, c: number) {
    think(net, this.sheets[c], this.thought); const said = ranked(this.thought.shares)[0]
    if (said !== this.guess[c]) { if (this.guess[c] >= 0) this.turn[c] = 1; this.guess[c] = said }
    this.right = this.guess.reduce((n, g, i) => n + (g === written[i] ? 1 : 0), 0)
  }
  dispose() { this.patterns.dispose(); this.cells.texture.dispose(); this.geometry.dispose(); this.material.dispose(); this.pictures.dispose(); this.digits.dispose(); this.slab.geometry.dispose(); this.parts.forEach(p => p.dispose()) }
}
